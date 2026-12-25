import {
  IngestEditorialDraftRequestSchema,
  resolveEditorialTrack,
  type AdminBriefingCompanyTag,
  type ContentStatus,
} from '@second-order/shared';
import { runDbBatch, type DbClient, type DbPreparedStatement } from './db.js';
import {
  evaluateEngineAAutoPublishGate,
  type ExistingPublishedBriefingRef,
} from './engine-a-publish-gate.js';

export type EditorialDraftIngestAction =
  | 'inserted'
  | 'updated_draft'
  | 'skipped_existing_draft'
  | 'skipped_published'
  | 'published_engine_a'
  | 'rejected_engine_b_lock'
  | 'rejected_gate_failed';

export interface EditorialDraftIngestResult {
  ok: boolean;
  action: EditorialDraftIngestAction;
  id: string;
  slug: string;
  status: ContentStatus;
  previewPath: string;
  attachedCompanies: number;
  publishedAt?: string | null;
  gateReasons?: string[];
}

export interface IngestEditorialDraftOptions {
  nowDate?: Date | string;
}

const INSERT_DRAFT_SQL = `INSERT INTO briefings (id,slug,status,title,sector_code,editorial_track,signal_type,market_scope,region_scope,source_name,source_url,source_published_at,source_fact_summary,surface_news,hidden_mechanism,second_order_impact,counter_scenario,non_obvious_score,editor_note,is_pinned,created_by,published_at,created_at,updated_at,summary,body_markdown,cover_image_url,thesis_status,confidence_pct,bias_note,base_scenario,checkpoints_json,followup_logs_json,research_pack_json) VALUES (?,?,'draft',?,?,?,?,?,?,?,?,?,?,?,?,?,?,4,?,0,'ai',NULL,?,?,?,?,?,?,?,?,?,?,?,'{}') ON CONFLICT(slug) DO NOTHING`;

const UPDATE_DRAFT_SQL = `UPDATE briefings SET status='draft',published_at=NULL,title=?,sector_code=?,editorial_track=?,signal_type=?,market_scope=?,region_scope=?,source_name=?,source_url=?,source_published_at=?,source_fact_summary=?,surface_news=?,hidden_mechanism=?,second_order_impact=?,counter_scenario=?,editor_note=?,updated_at=?,summary=?,body_markdown=?,cover_image_url=?,thesis_status=?,confidence_pct=?,bias_note=?,base_scenario=?,checkpoints_json=?,followup_logs_json=? WHERE id=? AND status='draft'`;

const INSERT_PUBLISHED_ENGINE_A_SQL = `INSERT INTO briefings (id,slug,status,title,sector_code,editorial_track,signal_type,market_scope,region_scope,source_name,source_url,source_published_at,source_fact_summary,surface_news,hidden_mechanism,second_order_impact,counter_scenario,non_obvious_score,editor_note,is_pinned,created_by,published_at,created_at,updated_at,summary,body_markdown,cover_image_url,thesis_status,confidence_pct,bias_note,base_scenario,checkpoints_json,followup_logs_json,research_pack_json) VALUES (?,?,'published',?,?,?,?,?,?,?,?,?,?,?,?,?,?,4,?,0,'ai',?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(slug) DO NOTHING`;

const PROMOTE_DRAFT_ENGINE_A_SQL = `UPDATE briefings SET status='published',published_at=?,title=?,sector_code=?,editorial_track=?,signal_type=?,market_scope=?,region_scope=?,source_name=?,source_url=?,source_published_at=?,source_fact_summary=?,surface_news=?,hidden_mechanism=?,second_order_impact=?,counter_scenario=?,editor_note=?,updated_at=?,summary=?,body_markdown=?,cover_image_url=?,thesis_status=?,confidence_pct=?,bias_note=?,base_scenario=?,checkpoints_json=?,followup_logs_json=?,research_pack_json=? WHERE id=? AND status='draft'`;

function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return `${prefix}-${Date.now().toString(36)}-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

function extractCanonicalKeyFromResearchPack(rawJson: string | null | undefined): string | null {
  if (typeof rawJson !== 'string' || !rawJson.trim()) return null;
  try {
    const parsed = JSON.parse(rawJson) as { engineA?: { canonicalKey?: unknown } } | null;
    const candidate = parsed?.engineA?.canonicalKey;
    return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
  } catch {
    return null;
  }
}

async function loadExistingPublishedRefs(db: DbClient): Promise<ExistingPublishedBriefingRef[]> {
  const res = await db
    .prepare(
      `SELECT slug, title, body_markdown, research_pack_json
       FROM briefings
       WHERE status = 'published'
       ORDER BY COALESCE(published_at, updated_at) DESC
       LIMIT 200`,
    )
    .all<{
      slug: string;
      title: string;
      body_markdown: string;
      research_pack_json: string | null;
    }>();

  return (res.results ?? []).map((row) => ({
    slug: row.slug,
    title: row.title ?? '',
    bodyMarkdown: row.body_markdown ?? '',
    canonicalKey: extractCanonicalKeyFromResearchPack(row.research_pack_json),
  }));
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
 * Ingests an evergreen editorial draft into D1.
 * - Default (`autoPublish: false`): stores strictly as `status = 'draft'`, `published_at = NULL`.
 * - `autoPublish: true`: Engine B (`industry` / `perspective`) is hard-locked and rejected (403);
 *   Engine A (`tools_faq`) is published only after passing `evaluateEngineAAutoPublishGate`.
 * - Never overwrites `published` or `archived` briefings (returns `skipped_published`).
 */
export async function ingestEditorialDraftIntoD1(
  db: DbClient,
  rawBody: unknown,
  options: IngestEditorialDraftOptions = {},
): Promise<EditorialDraftIngestResult> {
  const p = IngestEditorialDraftRequestSchema.parse(rawBody);
  const previewPath = `/briefings/${encodeURIComponent(p.slug)}`;
  const resolvedTrack = resolveEditorialTrack(p.editorialTrack, p.sectorCode);

  // Hard security boundary: Engine B (`industry` / `perspective`) can never auto-publish.
  if (p.autoPublish && resolvedTrack !== 'tools_faq') {
    const blockedGate = evaluateEngineAAutoPublishGate(p, [], { nowDate: options.nowDate });
    return {
      ok: false,
      action: 'rejected_engine_b_lock',
      id: '',
      slug: p.slug,
      status: 'draft',
      previewPath,
      attachedCompanies: 0,
      gateReasons: blockedGate.reasons,
    };
  }

  const existing = await db
    .prepare('SELECT id, status, editorial_track, sector_code FROM briefings WHERE slug = ? LIMIT 1')
    .bind(p.slug)
    .first<{
      id: string;
      status: ContentStatus;
      editorial_track: string | null;
      sector_code: string | null;
    }>();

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

  if (existing && p.autoPublish) {
    const existingTrack = resolveEditorialTrack(existing.editorial_track, existing.sector_code);
    if (existingTrack !== 'tools_faq') {
      return {
        ok: false,
        action: 'rejected_engine_b_lock',
        id: existing.id,
        slug: p.slug,
        status: existing.status,
        previewPath,
        attachedCompanies: 0,
        gateReasons: [
          `기존 저장된 Engine B 초안(${existingTrack})은 autoPublish로 승격할 수 없습니다.`,
        ],
      };
    }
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

  const nowIso = new Date().toISOString();
  const sqlMarketScope = p.marketScope === 'GLOBAL' ? 'US_KR' : p.marketScope;
  const targetId = existing ? existing.id : randomId('brf');

  if (p.autoPublish) {
    const existingPublished = await loadExistingPublishedRefs(db);
    const gate = evaluateEngineAAutoPublishGate(p, existingPublished, {
      nowDate: options.nowDate ?? nowIso,
    });
    if (!gate.ok) {
      return {
        ok: false,
        action: gate.engineBLocked ? 'rejected_engine_b_lock' : 'rejected_gate_failed',
        id: existing?.id ?? '',
        slug: p.slug,
        status: existing?.status ?? 'draft',
        previewPath,
        attachedCompanies: 0,
        gateReasons: gate.reasons,
      };
    }

    const validTags = await resolveValidCompanyTags(db, p.companyTags);
    const primaryOfficial = p.officialSources[0];
    const effectiveSourceName = p.sourceName || primaryOfficial?.name || '';
    const effectiveSourceUrl = p.sourceUrl || primaryOfficial?.url || '';
    const effectiveSourcePublishedAt = p.sourcePublishedAt || gate.metrics.asOfDate || '';
    const researchPackJson = JSON.stringify({
      engineA: {
        autoPublishedAt: nowIso,
        asOfDate: gate.metrics.asOfDate,
        canonicalKey: p.canonicalKey || p.slug,
        officialSources: p.officialSources,
        verifiedOfficialSources: gate.metrics.verifiedOfficialSources,
      },
    });

    const commonFields = [
      p.title,
      p.sectorCode,
      resolvedTrack,
      p.signalType,
      sqlMarketScope,
      p.marketScope,
      effectiveSourceName,
      effectiveSourceUrl,
      effectiveSourcePublishedAt,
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
      researchPackJson,
    ] as const;

    const stmts: DbPreparedStatement[] = [];
    if (existing) {
      stmts.push(
        db
          .prepare(
            "DELETE FROM briefing_companies WHERE briefing_id = ? AND EXISTS (SELECT 1 FROM briefings WHERE id = ? AND status = 'draft')",
          )
          .bind(targetId, targetId),
        db
          .prepare(PROMOTE_DRAFT_ENGINE_A_SQL)
          .bind(nowIso, ...commonFields, nowIso, ...tailFields, targetId),
      );
      for (const tag of validTags) {
        stmts.push(
          db
            .prepare(
              "INSERT OR IGNORE INTO briefing_companies (briefing_id, company_id, impact_direction) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM briefings WHERE id = ? AND status = 'published' AND published_at = ?)",
            )
            .bind(targetId, tag.companyId, tag.impactDirection, targetId, nowIso),
        );
      }
    } else {
      stmts.push(
        db
          .prepare(INSERT_PUBLISHED_ENGINE_A_SQL)
          .bind(targetId, p.slug, ...commonFields, nowIso, nowIso, nowIso, ...tailFields),
      );
      for (const tag of validTags) {
        stmts.push(
          db
            .prepare(
              "INSERT OR IGNORE INTO briefing_companies (briefing_id, company_id, impact_direction) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM briefings WHERE id = ? AND status = 'published' AND published_at = ?)",
            )
            .bind(targetId, tag.companyId, tag.impactDirection, targetId, nowIso),
        );
      }
    }

    await runDbBatch(db, stmts);

    const after = await db
      .prepare('SELECT id, status, published_at FROM briefings WHERE slug = ? LIMIT 1')
      .bind(p.slug)
      .first<{ id: string; status: ContentStatus; published_at: string | null }>();
    if (!after) {
      throw new Error(`Failed to persist Engine A briefing for slug "${p.slug}"`);
    }
    if (!existing && after.id !== targetId) {
      return after.status === 'draft'
        ? {
            ok: true,
            action: 'skipped_existing_draft',
            id: after.id,
            slug: p.slug,
            status: 'draft',
            previewPath,
            attachedCompanies: 0,
          }
        : {
            ok: false,
            action: 'skipped_published',
            id: after.id,
            slug: p.slug,
            status: after.status,
            previewPath,
            attachedCompanies: 0,
          };
    }
    if (after.status !== 'published' || after.published_at !== nowIso) {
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

    return {
      ok: true,
      action: 'published_engine_a',
      id: after.id,
      slug: p.slug,
      status: 'published',
      publishedAt: nowIso,
      previewPath,
      attachedCompanies: validTags.length,
    };
  }

  // Default draft-only ingest path (100% preserved semantics)
  const validTags = await resolveValidCompanyTags(db, p.companyTags);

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
