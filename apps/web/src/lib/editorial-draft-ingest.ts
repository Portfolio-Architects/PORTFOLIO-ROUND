import {
  IngestEditorialDraftRequestSchema,
  resolveEditorialTrack,
  type AdminBriefingCompanyTag,
  type ContentStatus,
} from '@second-order/shared';
import { runDbBatch, type DbClient, type DbPreparedStatement } from './db.js';

export type EditorialDraftIngestAction =
  | 'inserted'
  | 'updated_draft'
  | 'skipped_existing_draft'
  | 'skipped_published';

export interface EditorialDraftIngestResult {
  ok: boolean;
  action: EditorialDraftIngestAction;
  id: string;
  slug: string;
  status: ContentStatus;
  previewPath: string;
  attachedCompanies: number;
}

const INSERT_DRAFT_SQL = `INSERT INTO briefings (id,slug,status,title,sector_code,editorial_track,signal_type,market_scope,region_scope,source_name,source_url,source_published_at,source_fact_summary,surface_news,hidden_mechanism,second_order_impact,counter_scenario,non_obvious_score,editor_note,is_pinned,created_by,published_at,created_at,updated_at,summary,body_markdown,cover_image_url,thesis_status,confidence_pct,bias_note,base_scenario,checkpoints_json,followup_logs_json,research_pack_json) VALUES (?,?,'draft',?,?,?,?,?,?,?,?,?,?,?,?,?,?,4,?,0,'ai',NULL,?,?,?,?,?,?,?,?,?,?,?,'{}') ON CONFLICT(slug) DO NOTHING`;

const UPDATE_DRAFT_SQL = `UPDATE briefings SET status='draft',published_at=NULL,title=?,sector_code=?,editorial_track=?,signal_type=?,market_scope=?,region_scope=?,source_name=?,source_url=?,source_published_at=?,source_fact_summary=?,surface_news=?,hidden_mechanism=?,second_order_impact=?,counter_scenario=?,editor_note=?,updated_at=?,summary=?,body_markdown=?,cover_image_url=?,thesis_status=?,confidence_pct=?,bias_note=?,base_scenario=?,checkpoints_json=?,followup_logs_json=? WHERE id=? AND status='draft'`;

function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return `${prefix}-${Date.now().toString(36)}-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

async function resolveValidCompanyTags(
  db: DbClient,
  companyTags: readonly AdminBriefingCompanyTag[],
): Promise<AdminBriefingCompanyTag[]> {
  if (companyTags.length === 0) return [];
  const deduped = new Map<string, AdminBriefingCompanyTag>();
  for (const tag of companyTags) {
    if (!deduped.has(tag.companyId)) deduped.set(tag.companyId, tag);
  }
  const ids = Array.from(deduped.keys());
  const res = await db
    .prepare(`SELECT id FROM companies WHERE id IN (${ids.map(() => '?').join(',')}) AND is_active=1`)
    .bind(...ids)
    .all<{ id: string }>();
  const validIds = new Set((res.results ?? []).map((r) => r.id));
  return ids.filter((id) => validIds.has(id)).map((id) => deduped.get(id)!);
}

/**
 * Ingests an evergreen editorial draft strictly as `status = 'draft'`, `published_at = NULL`.
 * Never modifies or overwrites `published` or `archived` briefings, and permits 0 company tags
 * for `other` personal-finance/tax guides.
 */
export async function ingestEditorialDraftIntoD1(
  db: DbClient,
  rawBody: unknown,
): Promise<EditorialDraftIngestResult> {
  const p = IngestEditorialDraftRequestSchema.parse(rawBody);
  const previewPath = `/briefings/${encodeURIComponent(p.slug)}`;

  const existing = await db
    .prepare('SELECT id, status FROM briefings WHERE slug = ? LIMIT 1')
    .bind(p.slug)
    .first<{ id: string; status: ContentStatus }>();

  if (existing && (existing.status === 'published' || existing.status === 'archived')) {
    return {
      ok: false,
      action: 'skipped_published',
      id: existing.id,
      slug: p.slug,
      status: existing.status,
      previewPath,
      attachedCompanies: 0,
    };
  }

  if (existing && !p.overwriteDraft) {
    return {
      ok: true,
      action: 'skipped_existing_draft',
      id: existing.id,
      slug: p.slug,
      status: 'draft',
      previewPath,
      attachedCompanies: 0,
    };
  }

  const validTags = await resolveValidCompanyTags(db, p.companyTags);
  const targetId = existing ? existing.id : randomId('brf');
  const sqlMarketScope = p.marketScope === 'GLOBAL' ? 'US_KR' : p.marketScope;
  const resolvedTrack = resolveEditorialTrack(p.editorialTrack, p.sectorCode);
  const nowIso = new Date().toISOString();

  const commonFields = [
    p.title,
    p.sectorCode,
    resolvedTrack,
    p.signalType,
    sqlMarketScope,
    p.marketScope,
    p.sourceName,
    p.sourceUrl,
    p.sourcePublishedAt,
    p.sourceFactSummary,
    p.surfaceNews,
    p.hiddenMechanism,
    p.secondOrderImpact,
    p.counterScenario,
    p.editorNote,
  ] as const;
  const tailFields = [
    p.summary,
    p.bodyMarkdown,
    p.coverImageUrl,
    p.thesisStatus,
    p.confidencePct,
    p.biasNote,
    p.baseScenario,
    JSON.stringify(p.checkpoints),
    JSON.stringify(p.followupLogs),
  ] as const;

  const stmts: DbPreparedStatement[] = [
    existing
      ? db.prepare(UPDATE_DRAFT_SQL).bind(...commonFields, nowIso, ...tailFields, targetId)
      : db.prepare(INSERT_DRAFT_SQL).bind(targetId, p.slug, ...commonFields, nowIso, nowIso, ...tailFields),
  ];

  if (existing) {
    stmts.push(
      db
        .prepare(
          "DELETE FROM briefing_companies WHERE briefing_id = ? AND EXISTS (SELECT 1 FROM briefings WHERE id = ? AND status = 'draft')",
        )
        .bind(targetId, targetId),
    );
  }
  for (const tag of validTags) {
    stmts.push(
      db
        .prepare(
          "INSERT OR IGNORE INTO briefing_companies (briefing_id, company_id, impact_direction) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM briefings WHERE id = ? AND status = 'draft')",
        )
        .bind(targetId, tag.companyId, tag.impactDirection, targetId),
    );
  }

  await runDbBatch(db, stmts);

  const after = await db
    .prepare('SELECT id, status FROM briefings WHERE slug = ? LIMIT 1')
    .bind(p.slug)
    .first<{ id: string; status: ContentStatus }>();
  if (!after) {
    throw new Error(`Failed to persist editorial draft for slug "${p.slug}"`);
  }
  if (after.status !== 'draft') {
    return {
      ok: false,
      action: 'skipped_published',
      id: after.id,
      slug: p.slug,
      status: after.status,
      previewPath,
      attachedCompanies: 0,
    };
  }
  if (!existing && after.id !== targetId) {
    return {
      ok: true,
      action: 'skipped_existing_draft',
      id: after.id,
      slug: p.slug,
      status: 'draft',
      previewPath,
      attachedCompanies: 0,
    };
  }

  return {
    ok: true,
    action: existing ? 'updated_draft' : 'inserted',
    id: after.id,
    slug: p.slug,
    status: 'draft',
    previewPath,
    attachedCompanies: validTags.length,
  };
}
