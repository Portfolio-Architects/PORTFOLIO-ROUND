import { sha256Hex } from '../auth.js';
import type { DbClient } from '../db.js';
import {
  getInteractiveHubCard,
  groupToolFaqBriefings,
  rankBriefingsForHub,
  rankBriefingsForToolsHub,
  resolveCalculatorFaqRouting,
  scoreBriefingForHub,
  TOOL_FAQ_BUCKETS,
  type CalculatorFaqKey,
  type InteractiveHubId,
  type ToolFaqGroup,
} from '../seo/internal-links.js';
import { resolveBriefingHubDeepLink } from '../tools/tool-deeplink-presets.js';
import {
  buildBaselineRankingSnapshot,
  buildToolRankingSnapshot,
  type RawRankingBucketRow,
  type ToolId,
  type ToolRankingSnapshot,
  type ToolRankingSubmission,
} from '../tools/ranking-stats.js';
import {
  fetchPublishedHubBriefingCandidates,
  normalizeNowIso,
  pruneExpiredDedupRows,
  rollbackDedupClaims,
  toPublicRelatedHubBriefing,
  type RelatedHubBriefing,
} from './dedup-shared.js';

const MAX_DAILY_SUBMISSIONS_PER_IP_PER_TOOL = 3;

let warnedMissingSalt = false;

export async function fetchToolRankingSnapshot(
  db: DbClient,
  toolId: ToolId,
  requestedBand: string,
): Promise<ToolRankingSnapshot> {
  try {
    const res = await db
      .prepare(`
        SELECT profile_band, strategy_code, efficiency_bucket, submission_count
        FROM tool_strategy_buckets
        WHERE tool_id = ?
      `)
      .bind(toolId)
      .all<RawRankingBucketRow>();

    return buildToolRankingSnapshot(toolId, requestedBand, res.results ?? []);
  } catch {
    // Graceful baseline fallback if migration 0010 has not run yet
    return buildBaselineRankingSnapshot(toolId, requestedBand, 0);
  }
}

export async function fetchToolRankingSnapshotsByBands<T extends string>(
  db: DbClient,
  toolId: ToolId,
  bands: readonly T[],
): Promise<Record<T, ToolRankingSnapshot>> {
  const safeBands: readonly T[] = Array.isArray(bands) ? bands : [];
  if (safeBands.length === 0) return {} as Record<T, ToolRankingSnapshot>;
  let rows: RawRankingBucketRow[] | null = null;
  try {
    const res = await db
      .prepare(`
        SELECT profile_band, strategy_code, efficiency_bucket, submission_count
        FROM tool_strategy_buckets
        WHERE tool_id = ?
      `)
      .bind(toolId)
      .all<RawRankingBucketRow>();
    rows = res.results ?? [];
  } catch {
    // Graceful baseline fallback if migration 0010 has not run yet
  }

  const out = {} as Record<T, ToolRankingSnapshot>;
  for (const band of safeBands) {
    out[band] = rows
      ? buildToolRankingSnapshot(toolId, band, rows)
      : buildBaselineRankingSnapshot(toolId, band, 0);
  }
  return out;
}

export interface SubmitToolRankingParams {
  submission: ToolRankingSubmission;
  clientIp: string | null;
  salt: string | null;
  fallbackOrigin?: string;
  isProduction?: boolean;
  nowIso?: string;
}

export interface SubmitToolRankingResult {
  accepted: boolean;
  reason: 'recorded' | 'already_recorded_today' | 'ip_daily_limit';
  snapshot: ToolRankingSnapshot;
}

export async function submitAnonymousToolRanking(
  db: DbClient,
  params: SubmitToolRankingParams,
): Promise<SubmitToolRankingResult> {
  const { submission, clientIp } = params;
  const { nowIso, dayKey, nowMs } = normalizeNowIso(params.nowIso);

  let effectiveSalt = (params.salt ?? '').trim();
  if (!effectiveSalt) {
    if (params.isProduction && !warnedMissingSalt) {
      warnedMissingSalt = true;
      console.warn(
        '[tools/ranking] RANKING_HASH_SALT is not configured in production; falling back to daily origin-derived salt.',
      );
    }
    effectiveSalt = `round-fallback-salt:${params.fallbackOrigin ?? 'local'}:${dayKey}`;
  }

  const sessionDedupKey = `sess:${await sha256Hex(
    `${submission.toolId}:${submission.sessionId}:${dayKey}`,
  )}`;

  const existingSession = await db
    .prepare('SELECT dedup_key FROM tool_submission_dedup WHERE dedup_key = ?')
    .bind(sessionDedupKey)
    .first<{ dedup_key: string }>();

  if (existingSession) {
    const snapshot = await fetchToolRankingSnapshot(db, submission.toolId, submission.profileBand);
    return { accepted: false, reason: 'already_recorded_today', snapshot };
  }

  let ipDedupKey: string | null = null;
  const cleanIp = (clientIp ?? '').trim();
  if (cleanIp) {
    ipDedupKey = `ip:${await sha256Hex(
      `${effectiveSalt}:${submission.toolId}:${cleanIp}:${dayKey}`,
    )}`;
    const existingIp = await db
      .prepare('SELECT hit_count FROM tool_submission_dedup WHERE dedup_key = ?')
      .bind(ipDedupKey)
      .first<{ hit_count: number }>();

    if (existingIp && Number(existingIp.hit_count) >= MAX_DAILY_SUBMISSIONS_PER_IP_PER_TOOL) {
      const snapshot = await fetchToolRankingSnapshot(db, submission.toolId, submission.profileBand);
      return { accepted: false, reason: 'ip_daily_limit', snapshot };
    }
  }

  // Step 1: Atomically claim daily session dedup (INSERT OR IGNORE prevents double counting on concurrent clicks)
  const insertSession = await db
    .prepare(
      `INSERT OR IGNORE INTO tool_submission_dedup (dedup_key, tool_id, hit_count, created_at)
       VALUES (?, ?, 1, ?)`,
    )
    .bind(sessionDedupKey, submission.toolId, nowIso)
    .run();

  if ((insertSession.meta?.changes ?? 0) === 0) {
    const snapshot = await fetchToolRankingSnapshot(db, submission.toolId, submission.profileBand);
    return { accepted: false, reason: 'already_recorded_today', snapshot };
  }

  // Step 2 & 3: Reserve daily IP quota and upsert strategy bucket; roll back Step 1/2 claims on any write error
  let ipReserved = false;
  try {
    if (ipDedupKey) {
      const reserveIp = await db
        .prepare(
          `INSERT INTO tool_submission_dedup (dedup_key, tool_id, hit_count, created_at)
           VALUES (?, ?, 1, ?)
           ON CONFLICT(dedup_key) DO UPDATE SET hit_count = hit_count + 1
           WHERE hit_count < ?`,
        )
        .bind(ipDedupKey, submission.toolId, nowIso, MAX_DAILY_SUBMISSIONS_PER_IP_PER_TOOL)
        .run();

      if ((reserveIp.meta?.changes ?? 0) === 0) {
        await rollbackDedupClaims(db, 'tool_submission_dedup', sessionDedupKey, null, false);
        const snapshot = await fetchToolRankingSnapshot(db, submission.toolId, submission.profileBand);
        return { accepted: false, reason: 'ip_daily_limit', snapshot };
      }
      ipReserved = true;
    }

    await db
      .prepare(
        `INSERT INTO tool_strategy_buckets
           (tool_id, profile_band, strategy_code, efficiency_bucket, submission_count, updated_at)
         VALUES (?, ?, ?, ?, 1, ?)
         ON CONFLICT(tool_id, profile_band, strategy_code, efficiency_bucket)
         DO UPDATE SET
           submission_count = submission_count + 1,
           updated_at = excluded.updated_at`,
      )
      .bind(
        submission.toolId,
        submission.profileBand,
        submission.strategyCode,
        submission.efficiencyBucket,
        nowIso,
      )
      .run();
  } catch (writeErr) {
    await rollbackDedupClaims(db, 'tool_submission_dedup', sessionDedupKey, ipDedupKey, ipReserved);
    throw writeErr;
  }

  await pruneExpiredDedupRows(db, 'tool_submission_dedup', nowMs);

  const snapshot = await fetchToolRankingSnapshot(db, submission.toolId, submission.profileBand);
  return { accepted: true, reason: 'recorded', snapshot };
}

export type RelatedToolBriefing = RelatedHubBriefing;

export async function fetchRelatedBriefingsForTool(
  db: DbClient,
  toolId: InteractiveHubId,
  limit = 4,
): Promise<RelatedToolBriefing[]> {
  try {
    const candidates = await fetchPublishedHubBriefingCandidates(db);
    return rankBriefingsForHub(candidates, toolId, limit).map(toPublicRelatedHubBriefing);
  } catch {
    return [];
  }
}

export async function fetchRelatedBriefingsForToolsHub(
  db: DbClient,
  limit = 6,
): Promise<RelatedToolBriefing[]> {
  try {
    const candidates = await fetchPublishedHubBriefingCandidates(db);
    return rankBriefingsForToolsHub(candidates, limit).map(toPublicRelatedHubBriefing);
  } catch {
    return [];
  }
}

export async function fetchToolFaqGroupsForHub(
  db: DbClient,
): Promise<ToolFaqGroup<RelatedToolBriefing>[]> {
  try {
    const candidates = await fetchPublishedHubBriefingCandidates(db);
    return groupToolFaqBriefings(candidates).map((group) => ({
      bucket: group.bucket,
      items: group.items.map(toPublicRelatedHubBriefing),
    }));
  } catch {
    return TOOL_FAQ_BUCKETS.map((bucket) => ({ bucket, items: [] }));
  }
}

export async function fetchToolFaqBriefingsForCalculator(
  db: DbClient,
  calculatorKey: CalculatorFaqKey,
  limit = 8,
): Promise<RelatedToolBriefing[]> {
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 8;
  const { primaryBucket, targetHub } = resolveCalculatorFaqRouting(calculatorKey);
  try {
    const candidates = await fetchPublishedHubBriefingCandidates(db);
    const groups = groupToolFaqBriefings(candidates);
    const primaryGroup = groups.find((g) => g.bucket.id === primaryBucket);
    const primarySlugs = new Set((primaryGroup?.items ?? []).map((item) => item.slug.trim()));
    const targetHubCard = getInteractiveHubCard(targetHub);
    const allFaqItems = groups.flatMap((g) => g.items);

    const eligible = allFaqItems
      .map((item) => {
        const slug = item.slug.trim();
        const inPrimaryBucket = primarySlugs.has(slug);
        const hubScore = scoreBriefingForHub(item, targetHub);
        const isCuratedForHub =
          resolveBriefingHubDeepLink(slug, targetHubCard).presetSummary !== null;
        return {
          item,
          inPrimaryBucket,
          relevanceScore: hubScore + (isCuratedForHub ? 8 : 0),
          include: inPrimaryBucket || isCuratedForHub || hubScore >= 8,
        };
      })
      .filter((entry) => entry.include);

    if (eligible.length > 0) {
      eligible.sort((a, b) => {
        if (a.relevanceScore !== b.relevanceScore) return b.relevanceScore - a.relevanceScore;
        if (a.inPrimaryBucket !== b.inPrimaryBucket) return a.inPrimaryBucket ? -1 : 1;
        const aPin = a.item.isPinned ? 1 : 0;
        const bPin = b.item.isPinned ? 1 : 0;
        if (aPin !== bPin) return bPin - aPin;
        const pubCmp = b.item.publishedAt.localeCompare(a.item.publishedAt);
        return pubCmp !== 0 ? pubCmp : a.item.slug.localeCompare(b.item.slug);
      });
      return eligible.slice(0, safeLimit).map((entry) => toPublicRelatedHubBriefing(entry.item));
    }

    return rankBriefingsForHub(candidates, targetHub, safeLimit).map(toPublicRelatedHubBriefing);
  } catch {
    return [];
  }
}
