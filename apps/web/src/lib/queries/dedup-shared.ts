import {
  countReadableChars,
  estimateReadingMinutes,
  extractExcerpt,
  isSectorCode,
  resolveEditorialTrack,
  type EditorialTrack,
  type SectorCode,
} from '@second-order/shared';
import type { DbClient } from '../db.js';
import type { LinkableBriefingCandidate } from '../seo/internal-links.js';

export type DedupTableName =
  | 'tool_submission_dedup'
  | 'investor_life_submission_dedup'
  | 'investor_life_telemetry_dedup';

const ALLOWED_DEDUP_TABLES: ReadonlySet<string> = new Set<DedupTableName>([
  'tool_submission_dedup',
  'investor_life_submission_dedup',
  'investor_life_telemetry_dedup',
]);

const DEDUP_RETENTION_DAYS = 7;
const MAX_SAFE_DATE_MS = 8.64e15 - 3650 * 24 * 60 * 60 * 1000;

/**
 * Safely parses an optional ISO timestamp, falling back to current UTC time
 * so malformed caller timestamps never throw RangeError or poison daily dedup keys.
 */
export function normalizeNowIso(rawIso?: string): {
  nowIso: string;
  dayKey: string;
  nowMs: number;
} {
  if (typeof rawIso === 'string' && rawIso) {
    const parsed = Date.parse(rawIso);
    if (Number.isFinite(parsed) && Math.abs(parsed) <= MAX_SAFE_DATE_MS) {
      const canonical = new Date(parsed).toISOString();
      return {
        nowIso: canonical,
        dayKey: canonical.slice(0, 10),
        nowMs: parsed,
      };
    }
  }
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  return { nowIso, dayKey: nowIso.slice(0, 10), nowMs };
}

/**
 * Best-effort rollback of Step 1 (session/run dedup) and Step 2 (salted IP quota) claims
 * when a subsequent D1 write fails so transient errors never lock users out for the day.
 */
export async function rollbackDedupClaims(
  db: DbClient,
  table: DedupTableName,
  primaryDedupKey: string,
  ipDedupKey: string | null,
  ipReserved: boolean,
): Promise<void> {
  if (!ALLOWED_DEDUP_TABLES.has(table)) return;
  try {
    await db
      .prepare(`DELETE FROM ${table} WHERE dedup_key = ?`)
      .bind(primaryDedupKey)
      .run();
    if (ipReserved && ipDedupKey) {
      await db
        .prepare(
          `UPDATE ${table}
           SET hit_count = hit_count - 1
           WHERE dedup_key = ? AND hit_count > 0`,
        )
        .bind(ipDedupKey)
        .run();
      await db
        .prepare(`DELETE FROM ${table} WHERE dedup_key = ? AND hit_count <= 0`)
        .bind(ipDedupKey)
        .run();
    }
  } catch {
    // Best-effort rollback; preserve original write error
  }
}

/**
 * Lightweight pruning: removes at most 50 expired dedup records older than retentionDays.
 */
export async function pruneExpiredDedupRows(
  db: DbClient,
  table: DedupTableName,
  nowMs: number,
  retentionDays = DEDUP_RETENTION_DAYS,
): Promise<void> {
  if (!ALLOWED_DEDUP_TABLES.has(table)) return;
  try {
    const safeNowMs =
      Number.isFinite(nowMs) && Math.abs(nowMs) <= MAX_SAFE_DATE_MS ? nowMs : Date.now();
    const safeRetentionDays =
      Number.isFinite(retentionDays) && retentionDays > 0
        ? Math.min(3650, Math.max(1, retentionDays))
        : DEDUP_RETENTION_DAYS;
    const cutoffIso = new Date(safeNowMs - safeRetentionDays * 24 * 60 * 60 * 1000).toISOString();
    await db
      .prepare(
        `DELETE FROM ${table}
         WHERE dedup_key IN (
           SELECT dedup_key FROM ${table} WHERE created_at < ? LIMIT 50
         )`,
      )
      .bind(cutoffIso)
      .run();
  } catch {
    // Non-critical cleanup failure must never break submission
  }
}

export interface RelatedHubBriefing {
  slug: string;
  title: string;
  excerpt: string;
  sectorCode: SectorCode;
  editorialTrack: EditorialTrack;
  publishedAt: string;
  readingMinutes: number;
}

export interface RankedHubBriefingCandidate
  extends Omit<LinkableBriefingCandidate, 'editorialTrack'>, RelatedHubBriefing {}

export async function fetchPublishedHubBriefingCandidates(
  db: DbClient,
): Promise<RankedHubBriefingCandidate[]> {
  const res = await db
    .prepare(`
      SELECT slug, title, summary, sector_code, editorial_track, published_at, body_markdown,
             surface_news, second_order_impact, is_pinned
      FROM briefings
      WHERE status = 'published'
      ORDER BY is_pinned DESC, published_at DESC, slug ASC
      LIMIT 120
    `)
    .all<Record<string, unknown>>();

  return (res.results ?? []).map((row) => {
    const title = String(row.title ?? '');
    const summary = String(row.summary ?? '');
    const bodyMarkdown = String(row.body_markdown ?? '');
    const surfaceNews = String(row.surface_news ?? '');
    const secondOrderImpact = String(row.second_order_impact ?? '');
    const rawSector = String(row.sector_code ?? '').trim();
    const sectorCode: SectorCode = isSectorCode(rawSector) ? rawSector : 'other';
    const editorialTrack = resolveEditorialTrack(row.editorial_track, sectorCode);
    const publishedAt = String(row.published_at ?? '');
    const chars = countReadableChars(bodyMarkdown || `${surfaceNews} ${secondOrderImpact}`);

    return {
      slug: String(row.slug ?? ''),
      title,
      summary,
      bodyMarkdown,
      excerpt: extractExcerpt(summary, bodyMarkdown, secondOrderImpact || surfaceNews, 120),
      sectorCode,
      editorialTrack,
      publishedAt,
      isPinned: Number(row.is_pinned) === 1,
      readingMinutes: estimateReadingMinutes(chars),
    };
  });
}

export function toPublicRelatedHubBriefing(item: RankedHubBriefingCandidate): RelatedHubBriefing {
  return {
    slug: item.slug,
    title: item.title,
    excerpt: item.excerpt,
    sectorCode: item.sectorCode,
    editorialTrack: item.editorialTrack,
    publishedAt: item.publishedAt,
    readingMinutes: item.readingMinutes,
  };
}
