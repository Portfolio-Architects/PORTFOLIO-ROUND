import {
  countReadableChars,
  estimateReadingMinutes,
  extractExcerpt,
  type SectorCode,
} from '@second-order/shared';
import type { DbClient } from '../db.js';
import {
  rankBriefingsForHub,
  rankBriefingsForToolsHub,
  type LinkableBriefingCandidate,
} from '../seo/internal-links.js';
import {
  buildBaselineRankingSnapshot,
  buildToolRankingSnapshot,
  type RawRankingBucketRow,
  type ToolId,
  type ToolRankingSnapshot,
  type ToolRankingSubmission,
} from '../tools/ranking-stats.js';

const encoder = new TextEncoder();
const MAX_DAILY_SUBMISSIONS_PER_IP_PER_TOOL = 3;
const DEDUP_RETENTION_DAYS = 7;

let warnedMissingSalt = false;

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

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
  for (const band of bands) {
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
  const nowIso = params.nowIso ?? new Date().toISOString();
  const dayKey = nowIso.slice(0, 10);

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

  // Step 2: Atomically reserve daily IP quota (WHERE hit_count < max prevents concurrent burst bypass)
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
      // Roll back unused session dedup key so IP-limited user is not permanently locked out if network changes
      await db
        .prepare('DELETE FROM tool_submission_dedup WHERE dedup_key = ?')
        .bind(sessionDedupKey)
        .run();
      const snapshot = await fetchToolRankingSnapshot(db, submission.toolId, submission.profileBand);
      return { accepted: false, reason: 'ip_daily_limit', snapshot };
    }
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

  // Lightweight pruning: delete at most 50 expired dedup records older than 7 days
  try {
    const cutoffIso = new Date(
      Date.parse(nowIso) - DEDUP_RETENTION_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();
    await db
      .prepare(
        `DELETE FROM tool_submission_dedup
         WHERE dedup_key IN (
           SELECT dedup_key FROM tool_submission_dedup WHERE created_at < ? LIMIT 50
         )`,
      )
      .bind(cutoffIso)
      .run();
  } catch {
    // Non-critical cleanup failure should never break submission
  }

  const snapshot = await fetchToolRankingSnapshot(db, submission.toolId, submission.profileBand);
  return { accepted: true, reason: 'recorded', snapshot };
}

export interface RelatedToolBriefing {
  slug: string;
  title: string;
  excerpt: string;
  sectorCode: SectorCode;
  publishedAt: string;
  readingMinutes: number;
}

interface RankedToolBriefingCandidate extends RelatedToolBriefing, LinkableBriefingCandidate {}

async function fetchPublishedToolBriefingCandidates(
  db: DbClient,
): Promise<RankedToolBriefingCandidate[]> {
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

  return (res.results ?? []).map((row) => {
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
}

function toPublicRelatedToolBriefing(item: RankedToolBriefingCandidate): RelatedToolBriefing {
  return {
    slug: item.slug,
    title: item.title,
    excerpt: item.excerpt,
    sectorCode: item.sectorCode,
    publishedAt: item.publishedAt,
    readingMinutes: item.readingMinutes,
  };
}

export async function fetchRelatedBriefingsForTool(
  db: DbClient,
  toolId: ToolId,
  limit = 4,
): Promise<RelatedToolBriefing[]> {
  try {
    const safeLimit = Math.max(1, limit);
    const candidates = await fetchPublishedToolBriefingCandidates(db);
    return rankBriefingsForHub(candidates, toolId, safeLimit).map(toPublicRelatedToolBriefing);
  } catch {
    return [];
  }
}

export async function fetchRelatedBriefingsForToolsHub(
  db: DbClient,
  limit = 6,
): Promise<RelatedToolBriefing[]> {
  try {
    const safeLimit = Math.max(1, limit);
    const candidates = await fetchPublishedToolBriefingCandidates(db);
    return rankBriefingsForToolsHub(candidates, safeLimit).map(toPublicRelatedToolBriefing);
  } catch {
    return [];
  }
}
