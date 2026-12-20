import {
  countReadableChars,
  estimateReadingMinutes,
  extractExcerpt,
  type SectorCode,
} from '@second-order/shared';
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

const encoder = new TextEncoder();
const MAX_DAILY_SUBMISSIONS_PER_IP_PER_TIER = 3;
const DEDUP_RETENTION_DAYS = 7;

let warnedMissingSalt = false;

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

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
  const nowIso = params.nowIso ?? new Date().toISOString();
  const dayKey = nowIso.slice(0, 10);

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

  // Step 2: Atomically reserve daily IP quota (prevents concurrent burst bypass)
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
      await db
        .prepare('DELETE FROM investor_life_submission_dedup WHERE dedup_key = ?')
        .bind(sessionDedupKey)
        .run();
      const snapshot = await fetchInvestorLifeStatsSnapshot(db, submission.birthTier);
      return { accepted: false, reason: 'ip_daily_limit', snapshot };
    }
  }

  // Step 3: Batch upsert anonymous open summary + wealth_band + life_axis buckets
  // Roll back Step 1/2 dedup claims on write failure (e.g. pre-0014 migration or transient DB error)
  // so the user is never permanently locked out of today's submission quota.
  const retired60Inc = submission.endReason === 'retirement_60' ? 1 : 0;
  const cyberLongevityInc =
    submission.endReason === 'cyber_transcendence' || submission.finalAge >= 100 ? 1 : 0;

  try {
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
    try {
      await db
        .prepare('DELETE FROM investor_life_submission_dedup WHERE dedup_key = ?')
        .bind(sessionDedupKey)
        .run();
      if (ipDedupKey) {
        await db
          .prepare(
            `UPDATE investor_life_submission_dedup
             SET hit_count = hit_count - 1
             WHERE dedup_key = ? AND hit_count > 0`,
          )
          .bind(ipDedupKey)
          .run();
        await db
          .prepare(
            'DELETE FROM investor_life_submission_dedup WHERE dedup_key = ? AND hit_count <= 0',
          )
          .bind(ipDedupKey)
          .run();
      }
    } catch {
      // Best-effort rollback; preserve original batch failure
    }
    throw batchErr;
  }

  // Step 4: Prune at most 50 expired dedup records older than 7 days
  try {
    const cutoffIso = new Date(
      Date.parse(nowIso) - DEDUP_RETENTION_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();
    await db
      .prepare(
        `DELETE FROM investor_life_submission_dedup
         WHERE dedup_key IN (
           SELECT dedup_key FROM investor_life_submission_dedup WHERE created_at < ? LIMIT 50
         )`,
      )
      .bind(cutoffIso)
      .run();
  } catch {
    // Non-critical cleanup failure must never break submission
  }

  const snapshot = await fetchInvestorLifeStatsSnapshot(db, submission.birthTier);
  return { accepted: true, reason: 'recorded', snapshot };
}

export interface RelatedInvestorLifeBriefing {
  slug: string;
  title: string;
  excerpt: string;
  sectorCode: SectorCode;
  publishedAt: string;
  readingMinutes: number;
}

export async function fetchRelatedBriefingsForInvestorLife(
  db: DbClient,
  limit = 4,
): Promise<RelatedInvestorLifeBriefing[]> {
  try {
    const safeLimit = Math.max(1, limit);
    const res = await db
      .prepare(`
        SELECT slug, title, summary, sector_code, published_at, body_markdown,
               surface_news, second_order_impact, is_pinned
        FROM briefings
        WHERE status = 'published'
        ORDER BY is_pinned DESC, published_at DESC
        LIMIT 60
      `)
      .all<Record<string, unknown>>();

    const candidates = (res.results ?? []).map((row) => {
      const title = String(row.title ?? '');
      const summary = String(row.summary ?? '');
      const bodyMarkdown = String(row.body_markdown ?? '');
      const surfaceNews = String(row.surface_news ?? '');
      const secondOrderImpact = String(row.second_order_impact ?? '');
      const sectorCode = String(row.sector_code ?? 'other') as SectorCode;
      const publishedAt = String(row.published_at ?? '');
      const chars = countReadableChars(bodyMarkdown || `${surfaceNews} ${secondOrderImpact}`);

      return {
        slug: String(row.slug ?? ''),
        title,
        summary,
        bodyMarkdown,
        excerpt: extractExcerpt(summary, bodyMarkdown, secondOrderImpact || surfaceNews, 120),
        sectorCode,
        publishedAt,
        isPinned: Number(row.is_pinned) === 1,
        readingMinutes: estimateReadingMinutes(chars),
      };
    });

    return rankBriefingsForHub(candidates, 'investor-life', safeLimit).map((item) => ({
      slug: item.slug,
      title: item.title,
      excerpt: item.excerpt,
      sectorCode: item.sectorCode,
      publishedAt: item.publishedAt,
      readingMinutes: item.readingMinutes,
    }));
  } catch {
    return [];
  }
}
