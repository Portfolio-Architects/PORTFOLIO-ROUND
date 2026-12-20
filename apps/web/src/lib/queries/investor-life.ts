import { sha256Hex } from '../auth.js';
import { type DbClient, runDbBatch } from '../db.js';
import {
  buildBaselineInvestorLifeStats,
  buildInvestorLifeStatsSnapshot,
  type InvestorLifeStatsSnapshot,
  type RawOpenBucketRow,
  type RawOpenSummaryRow,
} from '../investor-life/stats.js';
import type { InvestorLifeStatsSubmission } from '../investor-life/stats-schema.js';
import type { BirthTierId } from '../investor-life/types.js';
import { rankBriefingsForHub } from '../seo/internal-links.js';
import {
  fetchPublishedHubBriefingCandidates,
  normalizeNowIso,
  pruneExpiredDedupRows,
  rollbackDedupClaims,
  toPublicRelatedHubBriefing,
  type RelatedHubBriefing,
} from './dedup-shared.js';

const MAX_DAILY_SUBMISSIONS_PER_IP_PER_TIER = 3;

let warnedMissingSalt = false;

export async function fetchInvestorLifeStatsSnapshot(
  db: DbClient,
  birthTier: BirthTierId,
): Promise<InvestorLifeStatsSnapshot> {
  try {
    const [summary, bucketsRes] = await Promise.all([
      db
        .prepare(`
          SELECT birth_tier, total_runs, lifespan_age_sum, retired_60_count, cyber_longevity_count
          FROM investor_life_open_summary
          WHERE birth_tier = ?
        `)
        .bind(birthTier)
        .first<RawOpenSummaryRow>(),
      db
        .prepare(`
          SELECT dimension, bucket_key, run_count
          FROM investor_life_open_buckets
          WHERE birth_tier = ?
        `)
        .bind(birthTier)
        .all<RawOpenBucketRow>(),
    ]);

    return buildInvestorLifeStatsSnapshot(birthTier, summary ?? null, bucketsRes.results ?? []);
  } catch {
    // Graceful baseline fallback if migration 0014 has not run yet
    return buildBaselineInvestorLifeStats(birthTier, 0);
  }
}

export async function fetchInvestorLifeStatsSnapshotsByTiers(
  db: DbClient,
  tiers: readonly BirthTierId[],
): Promise<Record<BirthTierId, InvestorLifeStatsSnapshot>> {
  const safeTiers: readonly BirthTierId[] = Array.isArray(tiers) ? tiers : [];
  if (safeTiers.length === 0) return {} as Record<BirthTierId, InvestorLifeStatsSnapshot>;
  const summariesByTier = new Map<BirthTierId, RawOpenSummaryRow>();
  const bucketsByTier = new Map<BirthTierId, RawOpenBucketRow[]>();
  let loaded = false;

  try {
    const [summariesRes, bucketsRes] = await Promise.all([
      db
        .prepare(`
          SELECT birth_tier, total_runs, lifespan_age_sum, retired_60_count, cyber_longevity_count
          FROM investor_life_open_summary
        `)
        .all<RawOpenSummaryRow>(),
      db
        .prepare(`
          SELECT birth_tier, dimension, bucket_key, run_count
          FROM investor_life_open_buckets
        `)
        .all<RawOpenBucketRow & { birth_tier: BirthTierId }>(),
    ]);

    for (const row of summariesRes.results ?? []) {
      summariesByTier.set(row.birth_tier as BirthTierId, row);
    }
    for (const row of bucketsRes.results ?? []) {
      const tier = row.birth_tier;
      let list = bucketsByTier.get(tier);
      if (!list) {
        list = [];
        bucketsByTier.set(tier, list);
      }
      list.push({
        dimension: row.dimension,
        bucket_key: row.bucket_key,
        run_count: row.run_count,
      });
    }
    loaded = true;
  } catch {
    // Graceful baseline fallback if migration 0014 has not run yet
  }

  const out = {} as Record<BirthTierId, InvestorLifeStatsSnapshot>;
  for (const tier of safeTiers) {
    out[tier] = loaded
      ? buildInvestorLifeStatsSnapshot(
          tier,
          summariesByTier.get(tier) ?? null,
          bucketsByTier.get(tier) ?? [],
        )
      : buildBaselineInvestorLifeStats(tier, 0);
  }
  return out;
}

export interface SubmitInvestorLifeRunParams {
  submission: InvestorLifeStatsSubmission;
  clientIp: string | null;
  salt: string | null;
  fallbackOrigin?: string;
  isProduction?: boolean;
  nowIso?: string;
}

export interface SubmitInvestorLifeRunResult {
  accepted: boolean;
  reason: 'recorded' | 'already_recorded_today' | 'ip_daily_limit';
  snapshot: InvestorLifeStatsSnapshot;
}

export async function submitAnonymousInvestorLifeRun(
  db: DbClient,
  params: SubmitInvestorLifeRunParams,
): Promise<SubmitInvestorLifeRunResult> {
  const { submission, clientIp } = params;
  const { nowIso, dayKey, nowMs } = normalizeNowIso(params.nowIso);

  let effectiveSalt = (params.salt ?? '').trim();
  if (!effectiveSalt) {
    if (params.isProduction && !warnedMissingSalt) {
      warnedMissingSalt = true;
      console.warn(
        '[investor-life/stats] RANKING_HASH_SALT is not configured in production; falling back to daily origin-derived salt.',
      );
    }
    effectiveSalt = `round-investor-life-salt:${params.fallbackOrigin ?? 'local'}:${dayKey}`;
  }

  const sessionDedupKey = `sess:${await sha256Hex(
    `${submission.birthTier}:${submission.sessionId}:${dayKey}`,
  )}`;

  const existingSession = await db
    .prepare('SELECT dedup_key FROM investor_life_submission_dedup WHERE dedup_key = ?')
    .bind(sessionDedupKey)
    .first<{ dedup_key: string }>();

  if (existingSession) {
    const snapshot = await fetchInvestorLifeStatsSnapshot(db, submission.birthTier);
    return { accepted: false, reason: 'already_recorded_today', snapshot };
  }

  let ipDedupKey: string | null = null;
  const cleanIp = (clientIp ?? '').trim();
  if (cleanIp) {
    ipDedupKey = `ip:${await sha256Hex(
      `${effectiveSalt}:${submission.birthTier}:${cleanIp}:${dayKey}`,
    )}`;
    const existingIp = await db
      .prepare('SELECT hit_count FROM investor_life_submission_dedup WHERE dedup_key = ?')
      .bind(ipDedupKey)
      .first<{ hit_count: number }>();

    if (existingIp && Number(existingIp.hit_count) >= MAX_DAILY_SUBMISSIONS_PER_IP_PER_TIER) {
      const snapshot = await fetchInvestorLifeStatsSnapshot(db, submission.birthTier);
      return { accepted: false, reason: 'ip_daily_limit', snapshot };
    }
  }

  // Step 1: Atomically claim daily session dedup key
  const insertSession = await db
    .prepare(
      `INSERT OR IGNORE INTO investor_life_submission_dedup (dedup_key, birth_tier, hit_count, created_at)
       VALUES (?, ?, 1, ?)`,
    )
    .bind(sessionDedupKey, submission.birthTier, nowIso)
    .run();

  if ((insertSession.meta?.changes ?? 0) === 0) {
    const snapshot = await fetchInvestorLifeStatsSnapshot(db, submission.birthTier);
    return { accepted: false, reason: 'already_recorded_today', snapshot };
  }

  // Step 2 & 3: Reserve daily IP quota and batch upsert summary/buckets; roll back Step 1/2 claims on any write error
  const retired60Inc = submission.endReason === 'retirement_60' ? 1 : 0;
  const cyberLongevityInc =
    submission.endReason === 'cyber_transcendence' || submission.finalAge >= 100 ? 1 : 0;
  let ipReserved = false;

  try {
    if (ipDedupKey) {
      const reserveIp = await db
        .prepare(
          `INSERT INTO investor_life_submission_dedup (dedup_key, birth_tier, hit_count, created_at)
           VALUES (?, ?, 1, ?)
           ON CONFLICT(dedup_key) DO UPDATE SET hit_count = hit_count + 1
           WHERE hit_count < ?`,
        )
        .bind(ipDedupKey, submission.birthTier, nowIso, MAX_DAILY_SUBMISSIONS_PER_IP_PER_TIER)
        .run();

      if ((reserveIp.meta?.changes ?? 0) === 0) {
        await rollbackDedupClaims(db, 'investor_life_submission_dedup', sessionDedupKey, null, false);
        const snapshot = await fetchInvestorLifeStatsSnapshot(db, submission.birthTier);
        return { accepted: false, reason: 'ip_daily_limit', snapshot };
      }
      ipReserved = true;
    }

    await runDbBatch(db, [
      db
        .prepare(
          `INSERT INTO investor_life_open_summary
             (birth_tier, total_runs, lifespan_age_sum, retired_60_count, cyber_longevity_count, updated_at)
           VALUES (?, 1, ?, ?, ?, ?)
           ON CONFLICT(birth_tier)
           DO UPDATE SET
             total_runs = total_runs + 1,
             lifespan_age_sum = lifespan_age_sum + excluded.lifespan_age_sum,
             retired_60_count = retired_60_count + excluded.retired_60_count,
             cyber_longevity_count = cyber_longevity_count + excluded.cyber_longevity_count,
             updated_at = excluded.updated_at`,
        )
        .bind(submission.birthTier, submission.finalAge, retired60Inc, cyberLongevityInc, nowIso),
      db
        .prepare(
          `INSERT INTO investor_life_open_buckets
             (birth_tier, dimension, bucket_key, run_count, updated_at)
           VALUES (?, 'wealth_band', ?, 1, ?)
           ON CONFLICT(birth_tier, dimension, bucket_key)
           DO UPDATE SET
             run_count = run_count + 1,
             updated_at = excluded.updated_at`,
        )
        .bind(submission.birthTier, submission.wealthBand, nowIso),
      db
        .prepare(
          `INSERT INTO investor_life_open_buckets
             (birth_tier, dimension, bucket_key, run_count, updated_at)
           VALUES (?, 'life_axis', ?, 1, ?)
           ON CONFLICT(birth_tier, dimension, bucket_key)
           DO UPDATE SET
             run_count = run_count + 1,
             updated_at = excluded.updated_at`,
        )
        .bind(submission.birthTier, submission.lifeAxis, nowIso),
    ]);
  } catch (batchErr) {
    await rollbackDedupClaims(
      db,
      'investor_life_submission_dedup',
      sessionDedupKey,
      ipDedupKey,
      ipReserved,
    );
    throw batchErr;
  }

  await pruneExpiredDedupRows(db, 'investor_life_submission_dedup', nowMs);

  const snapshot = await fetchInvestorLifeStatsSnapshot(db, submission.birthTier);
  return { accepted: true, reason: 'recorded', snapshot };
}

export type RelatedInvestorLifeBriefing = RelatedHubBriefing;

export async function fetchRelatedBriefingsForInvestorLife(
  db: DbClient,
  limit = 4,
): Promise<RelatedInvestorLifeBriefing[]> {
  try {
    const candidates = await fetchPublishedHubBriefingCandidates(db);
    return rankBriefingsForHub(candidates, 'investor-life', limit).map(toPublicRelatedHubBriefing);
  } catch {
    return [];
  }
}
