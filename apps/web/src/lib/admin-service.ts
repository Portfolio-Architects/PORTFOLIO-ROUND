import {
  ADSENSE_RECOMMENDED_MIN_CHARS,
  ADSENSE_TARGET_POST_COUNT,
  AdminBriefingMutationSchema,
  AdminColumnMutationSchema,
  countReadableChars,
  getSiteTextDefinition,
  hasMarkdownTableOrChart,
  IngestCompaniesRequestSchema,
  IngestDraftsRequestSchema,
  isFeatureEnabled,
  isKnownSiteTextKey,
  isSectorCode,
  slugify,
  type AdminBriefingMutation,
  type AdminColumnMutation,
  type ImpactDirection,
  type MarketScope,
  type ResearchPack,
  type ResolvedSiteTexts,
  type SectorCode,
} from '@second-order/shared';
import { runDbBatch, type DbClient } from './db.js';
import { isSafeEmail } from './markdown.js';

function mapMarketScopeForSql(scope: MarketScope): {
  sqlMarketScope: 'US' | 'KR' | 'US_KR';
  regionScope: MarketScope;
} {
  return {
    sqlMarketScope: scope === 'GLOBAL' ? 'US_KR' : scope,
    regionScope: scope,
  };
}

export const MAX_UPLOAD_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
export const R2_FREE_QUOTA_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB

const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${Date.now().toString(36)}-${hex}`;
}

export function detectImageMagicMime(bytes: Uint8Array): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (bytes.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // WebP: RIFF .... WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateImageUploadBuffer(
  bytes: Uint8Array,
  declaredMime: string,
): { valid: true; contentType: 'image/png' | 'image/jpeg' | 'image/webp'; ext: string } | { valid: false; error: string } {
  if (bytes.byteLength === 0) {
    return { valid: false, error: '빈 파일은 업로드할 수 없습니다.' };
  }
  if (bytes.byteLength > MAX_UPLOAD_IMAGE_BYTES) {
    return { valid: false, error: '이미지 크기는 장당 최대 2MB 이하만 허용됩니다.' };
  }
  if (!ALLOWED_IMAGE_MIME.has(declaredMime.toLowerCase())) {
    return { valid: false, error: 'PNG, JPG, WebP 이미지 형식만 업로드할 수 있습니다.' };
  }
  const detected = detectImageMagicMime(bytes);
  if (!detected) {
    return { valid: false, error: '유효한 PNG/JPG/WebP 이미지 파일 시그니처가 아닙니다.' };
  }
  const ext = detected === 'image/png' ? 'png' : detected === 'image/webp' ? 'webp' : 'jpg';
  return { valid: true, contentType: detected, ext };
}

async function clearAllPinnedItems(
  db: DbClient,
  except?: { table: 'briefings' | 'columns'; id: string },
): Promise<void> {
  if (except?.table === 'briefings') {
    await db.prepare('UPDATE briefings SET is_pinned = 0 WHERE is_pinned = 1 AND id != ?').bind(except.id).run();
    await db.prepare('UPDATE columns SET is_pinned = 0 WHERE is_pinned = 1').run();
  } else if (except?.table === 'columns') {
    await db.prepare('UPDATE briefings SET is_pinned = 0 WHERE is_pinned = 1').run();
    await db.prepare('UPDATE columns SET is_pinned = 0 WHERE is_pinned = 1 AND id != ?').bind(except.id).run();
  } else {
    await db.prepare('UPDATE briefings SET is_pinned = 0 WHERE is_pinned = 1').run();
    await db.prepare('UPDATE columns SET is_pinned = 0 WHERE is_pinned = 1').run();
  }
}

async function assertCompaniesExist(db: DbClient, companyIds: readonly string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(companyIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;
  const placeholders = uniqueIds.map(() => '?').join(', ');
  const res = await db
    .prepare(`SELECT id FROM companies WHERE id IN (${placeholders})`)
    .bind(...uniqueIds)
    .all<{ id: string }>();
  const found = new Set((res.results ?? []).map((r) => r.id));
  const missing = uniqueIds.filter((id) => !found.has(id));
  if (missing.length > 0) {
    throw new Error(`존재하지 않는 기업 ID가 포함되어 있습니다: ${missing.join(', ')}`);
  }
}

export async function createAdminBriefing(
  db: DbClient,
  rawBody: unknown,
): Promise<{ id: string; slug: string; status: string; companyIds: string[] }> {
  const input: AdminBriefingMutation = AdminBriefingMutationSchema.parse(rawBody);
  const edgeCompanyIds = (input.edges ?? []).map((e) => e.companyId);
  const tagCompanyIds = (input.companyTags ?? []).map((t) => t.companyId);
  const allCompanyIds = Array.from(new Set([...edgeCompanyIds, ...tagCompanyIds]));
  await assertCompaniesExist(db, allCompanyIds);

  const id = randomId('brf');
  const slug = `${slugify(input.title, 'briefing')}-${id.slice(-5)}`;
  const status = input.status ?? 'draft';
  const nowIso = new Date().toISOString();
  const publishedAt = status === 'published' ? nowIso : null;
  const { sqlMarketScope, regionScope } = mapMarketScopeForSql(input.marketScope);

  if (input.isPinned) {
    await clearAllPinnedItems(db);
  }

  await db
    .prepare(`
      INSERT INTO briefings (
        id, slug, status, title, sector_code, signal_type, market_scope, region_scope,
        source_name, source_url, source_published_at, source_fact_summary,
        surface_news, hidden_mechanism, second_order_impact, counter_scenario,
        non_obvious_score, editor_note, is_pinned, created_by, published_at, created_at, updated_at,
        summary, body_markdown, cover_image_url, thesis_status, confidence_pct,
        bias_note, base_scenario, checkpoints_json, followup_logs_json, research_pack_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'editor', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}')
    `)
    .bind(
      id,
      slug,
      status,
      input.title,
      input.sectorCode,
      input.signalType,
      sqlMarketScope,
      regionScope,
      input.sourceName,
      input.sourceUrl,
      input.sourcePublishedAt || (input.sourceUrl ? nowIso : ''),
      input.sourceFactSummary,
      input.surfaceNews,
      input.hiddenMechanism,
      input.secondOrderImpact,
      input.counterScenario,
      input.nonObviousScore,
      input.editorNote,
      input.isPinned ? 1 : 0,
      publishedAt,
      nowIso,
      nowIso,
      input.summary,
      input.bodyMarkdown,
      input.coverImageUrl,
      input.thesisStatus,
      input.confidencePct,
      input.biasNote,
      input.baseScenario,
      JSON.stringify(input.checkpoints),
      JSON.stringify(input.followupLogs),
    )
    .run();

  if (input.companyTags && input.companyTags.length > 0) {
    const dedupTags = new Map<string, ImpactDirection>();
    for (const tag of input.companyTags) {
      dedupTags.set(tag.companyId, tag.impactDirection);
    }
    for (const [companyId, impactDirection] of dedupTags.entries()) {
      await db
        .prepare(
          'INSERT OR REPLACE INTO briefing_companies (briefing_id, company_id, impact_direction) VALUES (?, ?, ?)',
        )
        .bind(id, companyId, impactDirection)
        .run();
    }
  }

  if (input.edges && input.edges.length > 0) {
    const issueTitle = input.issueTitle?.trim() || input.title;
    const issueSlug = slugify(issueTitle, 'issue');
    const existingIssue = await db
      .prepare('SELECT id FROM issue_nodes WHERE slug = ?')
      .bind(issueSlug)
      .first<{ id: string }>();

    let issueId: string;
    if (existingIssue) {
      issueId = existingIssue.id;
    } else {
      issueId = randomId('iss');
      await db
        .prepare(`
          INSERT INTO issue_nodes (id, slug, title, sector_code, summary, is_manual, hidden_by_admin)
          VALUES (?, ?, ?, ?, ?, 1, 0)
        `)
        .bind(
          issueId,
          issueSlug,
          issueTitle,
          input.sectorCode,
          input.issueSummary?.trim() || input.hiddenMechanism || input.summary,
        )
        .run();
    }

    for (const edge of input.edges) {
      await db
        .prepare(`
          INSERT INTO issue_company_edges (
            id, issue_id, company_id, briefing_id, impact_direction, rationale,
            is_manual, manual_override, hidden_by_admin
          ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0)
        `)
        .bind(randomId('edge'), issueId, edge.companyId, id, edge.impactDirection, edge.rationale)
        .run();
    }
  }

  return { id, slug, status, companyIds: allCompanyIds };
}

/**
 * Updates an existing briefing (draft/published/archived).
 * CRITICAL INVARIANT: Never overwrites or deletes issue_company_edges where manual_override = 1!
 */
export async function updateAdminBriefing(
  db: DbClient,
  id: string,
  rawBody: unknown,
): Promise<{ id: string; slug: string; status: string; companyIds: string[] } | null> {
  const existing = await db
    .prepare('SELECT id, slug, status, published_at FROM briefings WHERE id = ?')
    .bind(id)
    .first<{ id: string; slug: string; status: string; published_at: string | null }>();

  if (!existing) return null;

  const input: AdminBriefingMutation = AdminBriefingMutationSchema.parse(rawBody);
  const checkCompanyIds = [
    ...(input.edges ?? []).map((e) => e.companyId),
    ...(input.companyTags ?? []).map((t) => t.companyId),
  ];
  if (checkCompanyIds.length > 0) {
    await assertCompaniesExist(db, checkCompanyIds);
  }

  const nextStatus = input.status ?? existing.status;
  const nowIso = new Date().toISOString();
  const nextPublishedAt =
    nextStatus === 'published' ? existing.published_at || nowIso : existing.published_at;
  const { sqlMarketScope, regionScope } = mapMarketScopeForSql(input.marketScope);

  const [priorEdgesRes, priorTagsRes] = await Promise.all([
    db
      .prepare('SELECT company_id, issue_id FROM issue_company_edges WHERE briefing_id = ?')
      .bind(id)
      .all<{ company_id: string; issue_id: string }>(),
    db
      .prepare('SELECT company_id FROM briefing_companies WHERE briefing_id = ?')
      .bind(id)
      .all<{ company_id: string }>(),
  ]);

  const affectedCompanyIds = new Set<string>([
    ...(priorEdgesRes.results ?? []).map((r) => r.company_id),
    ...(priorTagsRes.results ?? []).map((r) => r.company_id),
  ]);

  if (input.isPinned) {
    await clearAllPinnedItems(db, { table: 'briefings', id });
  }

  await db
    .prepare(`
      UPDATE briefings SET
        title = ?, sector_code = ?, signal_type = ?, market_scope = ?, region_scope = ?,
        source_name = ?, source_url = ?, source_fact_summary = ?,
        surface_news = ?, hidden_mechanism = ?, second_order_impact = ?,
        counter_scenario = ?, non_obvious_score = ?, editor_note = ?,
        summary = ?, body_markdown = ?, cover_image_url = ?,
        thesis_status = ?, confidence_pct = ?, bias_note = ?,
        base_scenario = ?, checkpoints_json = ?, followup_logs_json = ?,
        is_pinned = ?, status = ?, published_at = ?, updated_at = ?
      WHERE id = ?
    `)
    .bind(
      input.title,
      input.sectorCode,
      input.signalType,
      sqlMarketScope,
      regionScope,
      input.sourceName,
      input.sourceUrl,
      input.sourceFactSummary,
      input.surfaceNews,
      input.hiddenMechanism,
      input.secondOrderImpact,
      input.counterScenario,
      input.nonObviousScore,
      input.editorNote,
      input.summary,
      input.bodyMarkdown,
      input.coverImageUrl,
      input.thesisStatus,
      input.confidencePct,
      input.biasNote,
      input.baseScenario,
      JSON.stringify(input.checkpoints),
      JSON.stringify(input.followupLogs),
      input.isPinned ? 1 : 0,
      nextStatus,
      nextPublishedAt,
      nowIso,
      id,
    )
    .run();

  if (input.companyTags !== undefined) {
    await db.prepare('DELETE FROM briefing_companies WHERE briefing_id = ?').bind(id).run();
    const dedupTags = new Map<string, ImpactDirection>();
    for (const tag of input.companyTags) {
      dedupTags.set(tag.companyId, tag.impactDirection);
      affectedCompanyIds.add(tag.companyId);
    }
    for (const [companyId, impactDirection] of dedupTags.entries()) {
      await db
        .prepare(
          'INSERT OR REPLACE INTO briefing_companies (briefing_id, company_id, impact_direction) VALUES (?, ?, ?)',
        )
        .bind(id, companyId, impactDirection)
        .run();
    }
  }

  const linkedIssueId = priorEdgesRes.results?.[0]?.issue_id;
  if (linkedIssueId && input.issueTitle) {
    const nextSummary = input.issueSummary?.trim() ? input.issueSummary.trim() : null;
    await db
      .prepare(`
        UPDATE issue_nodes
        SET title = ?, summary = COALESCE(?, summary), sector_code = ?, updated_at = ?
        WHERE id = ?
      `)
      .bind(input.issueTitle, nextSummary, input.sectorCode, nowIso, linkedIssueId)
      .run();
  }

  if (input.edges !== undefined) {
    let issueId = linkedIssueId;
    if (!issueId && input.edges.length > 0) {
      const issueTitle = input.issueTitle?.trim() || input.title;
      const issueSlug = slugify(issueTitle, 'issue');
      const existingIssue = await db
        .prepare('SELECT id FROM issue_nodes WHERE slug = ?')
        .bind(issueSlug)
        .first<{ id: string }>();
      if (existingIssue) {
        issueId = existingIssue.id;
      } else {
        issueId = randomId('iss');
        await db
          .prepare(`
            INSERT INTO issue_nodes (id, slug, title, sector_code, summary, is_manual, hidden_by_admin)
            VALUES (?, ?, ?, ?, ?, 0, 0)
          `)
          .bind(
            issueId,
            issueSlug,
            issueTitle,
            input.sectorCode,
            input.issueSummary?.trim() || input.hiddenMechanism || input.summary,
          )
          .run();
      }
    }

    const protectedEdgesRes = await db
      .prepare('SELECT company_id FROM issue_company_edges WHERE briefing_id = ? AND manual_override = 1')
      .bind(id)
      .all<{ company_id: string }>();
    const protectedCompanyIds = new Set((protectedEdgesRes.results ?? []).map((r) => r.company_id));

    await db
      .prepare('DELETE FROM issue_company_edges WHERE briefing_id = ? AND manual_override = 0')
      .bind(id)
      .run();

    if (issueId) {
      for (const edge of input.edges) {
        affectedCompanyIds.add(edge.companyId);
        if (protectedCompanyIds.has(edge.companyId)) {
          continue;
        }
        await db
          .prepare(`
            INSERT INTO issue_company_edges (
              id, issue_id, company_id, briefing_id, impact_direction, rationale,
              is_manual, manual_override, hidden_by_admin, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
          `)
          .bind(
            randomId('edge'),
            issueId,
            edge.companyId,
            id,
            edge.impactDirection,
            edge.rationale,
            nowIso,
            nowIso,
          )
          .run();
      }
    }
  }

  return { id, slug: existing.slug, status: nextStatus, companyIds: Array.from(affectedCompanyIds) };
}

export async function createAdminColumn(
  db: DbClient,
  rawBody: unknown,
): Promise<{ id: string; slug: string; status: string; companyIds: string[] }> {
  const input: AdminColumnMutation = AdminColumnMutationSchema.parse(rawBody);
  const uniqueCompanyIds = Array.from(new Set(input.companyIds));
  await assertCompaniesExist(db, uniqueCompanyIds);

  const id = randomId('col');
  let slug = input.slug?.trim()
    ? slugify(input.slug, 'column')
    : `${slugify(input.title, 'column')}-${id.slice(-4)}`;

  // Auto-deduplicate explicit/generated slug if it already exists in columns
  const dupSlug = await db
    .prepare('SELECT id FROM columns WHERE slug = ?')
    .bind(slug)
    .first<{ id: string }>();
  if (dupSlug) {
    slug = `${slug.slice(0, 140)}-${id.slice(-5)}`;
  }

  const nowIso = new Date().toISOString();
  const publishedAt = input.status === 'published' ? nowIso : null;

  if (input.isPinned) {
    await clearAllPinnedItems(db);
  }

  await db
    .prepare(`
      INSERT INTO columns (
        id, slug, status, title, summary, body_markdown, cover_image_url,
        sector_code, is_pinned, published_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .bind(
      id,
      slug,
      input.status,
      input.title,
      input.summary,
      input.bodyMarkdown,
      input.coverImageUrl,
      input.sectorCode,
      input.isPinned ? 1 : 0,
      publishedAt,
      nowIso,
      nowIso,
    )
    .run();

  for (const companyId of uniqueCompanyIds) {
    await db
      .prepare('INSERT OR IGNORE INTO column_companies (column_id, company_id) VALUES (?, ?)')
      .bind(id, companyId)
      .run();
  }

  return { id, slug, status: input.status, companyIds: uniqueCompanyIds };
}

export async function updateAdminColumn(
  db: DbClient,
  id: string,
  rawBody: unknown,
): Promise<{ id: string; slug: string; status: string; companyIds: string[] } | null> {
  const existing = await db
    .prepare('SELECT id, slug, status, published_at FROM columns WHERE id = ?')
    .bind(id)
    .first<{ id: string; slug: string; status: string; published_at: string | null }>();
  if (!existing) return null;

  const input: AdminColumnMutation = AdminColumnMutationSchema.parse(rawBody);
  const uniqueCompanyIds = Array.from(new Set(input.companyIds));
  await assertCompaniesExist(db, uniqueCompanyIds);

  const prevTagsRes = await db
    .prepare('SELECT company_id FROM column_companies WHERE column_id = ?')
    .bind(id)
    .all<{ company_id: string }>();
  const affectedCompanyIds = new Set<string>([
    ...(prevTagsRes.results ?? []).map((r) => r.company_id),
    ...uniqueCompanyIds,
  ]);

  const nowIso = new Date().toISOString();
  const publishedAt = input.status === 'published' ? existing.published_at || nowIso : existing.published_at;

  if (input.isPinned) {
    await clearAllPinnedItems(db, { table: 'columns', id });
  }

  await db
    .prepare(`
      UPDATE columns SET
        title = ?, summary = ?, body_markdown = ?, cover_image_url = ?,
        sector_code = ?, status = ?, is_pinned = ?, published_at = ?, updated_at = ?
      WHERE id = ?
    `)
    .bind(
      input.title,
      input.summary,
      input.bodyMarkdown,
      input.coverImageUrl,
      input.sectorCode,
      input.status,
      input.isPinned ? 1 : 0,
      publishedAt,
      nowIso,
      id,
    )
    .run();

  await db.prepare('DELETE FROM column_companies WHERE column_id = ?').bind(id).run();
  for (const companyId of uniqueCompanyIds) {
    await db
      .prepare('INSERT OR IGNORE INTO column_companies (column_id, company_id) VALUES (?, ?)')
      .bind(id, companyId)
      .run();
  }

  return { id, slug: existing.slug, status: input.status, companyIds: Array.from(affectedCompanyIds) };
}

export async function updateGraphEdgeWithOverride(
  db: DbClient,
  edgeId: string,
  patch: {
    impactDirection?: ImpactDirection;
    rationale?: string;
    hiddenByAdmin?: boolean;
  },
): Promise<boolean> {
  const existing = await db
    .prepare('SELECT id, impact_direction, rationale, hidden_by_admin FROM issue_company_edges WHERE id = ?')
    .bind(edgeId)
    .first<{ id: string; impact_direction: string; rationale: string; hidden_by_admin: number }>();
  if (!existing) return false;

  const nowIso = new Date().toISOString();
  await db
    .prepare(`
      UPDATE issue_company_edges
      SET impact_direction = ?, rationale = ?, hidden_by_admin = ?, manual_override = 1, updated_at = ?
      WHERE id = ?
    `)
    .bind(
      patch.impactDirection ?? existing.impact_direction,
      patch.rationale ?? existing.rationale,
      patch.hiddenByAdmin !== undefined ? (patch.hiddenByAdmin ? 1 : 0) : existing.hidden_by_admin,
      nowIso,
      edgeId,
    )
    .run();
  return true;
}

export async function createManualGraphEdge(
  db: DbClient,
  input: {
    issueId?: string;
    newIssueTitle?: string;
    newIssueSummary?: string;
    newIssueSector?: SectorCode;
    companyId: string;
    impactDirection: ImpactDirection;
    rationale: string;
  },
): Promise<{ edgeId: string; issueId: string; companyId: string }> {
  await assertCompaniesExist(db, [input.companyId]);
  if (!input.rationale?.trim() || input.rationale.trim().length < 2) {
    throw new Error('연결 근거 설명을 입력해야 합니다.');
  }

  const nowIso = new Date().toISOString();
  let issueId = input.issueId?.trim() ?? '';

  if (!issueId) {
    if (!input.newIssueTitle?.trim()) {
      throw new Error('issueId or newIssueTitle is required');
    }
    const sector = input.newIssueSector && isSectorCode(input.newIssueSector) ? input.newIssueSector : 'other';
    const slug = `${slugify(input.newIssueTitle, 'issue')}-${Date.now().toString(36).slice(-4)}`;
    issueId = randomId('iss');
    await db
      .prepare(`
        INSERT INTO issue_nodes (id, slug, title, sector_code, summary, is_manual, hidden_by_admin, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?)
      `)
      .bind(issueId, slug, input.newIssueTitle.trim(), sector, input.newIssueSummary?.trim() ?? '', nowIso, nowIso)
      .run();
  }

  const edgeId = randomId('edge');
  await db
    .prepare(`
      INSERT INTO issue_company_edges (
        id, issue_id, company_id, briefing_id, impact_direction, rationale,
        is_manual, manual_override, hidden_by_admin, created_at, updated_at
      ) VALUES (?, ?, ?, NULL, ?, ?, 1, 1, 0, ?, ?)
    `)
    .bind(edgeId, issueId, input.companyId, input.impactDirection, input.rationale.trim(), nowIso, nowIso)
    .run();

  return { edgeId, issueId, companyId: input.companyId };
}

export async function updateSiteTextsAndSectors(
  db: DbClient,
  payload: {
    texts?: Record<string, string | null>;
    sectors?: Record<string, string | null>;
  },
): Promise<{ updatedTexts: number; updatedSectors: number }> {
  const nowIso = new Date().toISOString();
  let updatedTexts = 0;
  let updatedSectors = 0;

  if (payload.texts) {
    for (const [key, val] of Object.entries(payload.texts)) {
      if (!isKnownSiteTextKey(key)) continue;
      const def = getSiteTextDefinition(key);
      if (!def) continue;
      const customVal = val === null || val === '' ? null : val;
      await db
        .prepare(`
          INSERT INTO site_texts (key, tab_group, label, default_value, custom_value, value_type, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            custom_value = excluded.custom_value,
            updated_at = excluded.updated_at
        `)
        .bind(key, def.tabGroup, def.label, def.defaultValue, customVal, def.valueType, nowIso)
        .run();
      updatedTexts++;
    }
  }

  if (payload.sectors) {
    for (const [code, label] of Object.entries(payload.sectors)) {
      if (!isSectorCode(code)) continue;
      const customLabel = label === null || label.trim() === '' ? null : label.trim();
      await db
        .prepare('UPDATE sectors SET custom_label = ? WHERE code = ?')
        .bind(customLabel, code)
        .run();
      updatedSectors++;
    }
  }

  return { updatedTexts, updatedSectors };
}

export async function ingestDraftsIntoD1(
  db: DbClient,
  rawBody: unknown,
): Promise<{ savedBriefings: number; skippedExisting: number; upsertedRawItems: number; upsertedEdges: number }> {
  const parsed = IngestDraftsRequestSchema.parse(rawBody);
  const nowIso = new Date().toISOString();

  let savedBriefings = 0;
  let skippedExisting = 0;
  let upsertedRawItems = 0;
  let upsertedEdges = 0;

  // Batch raw_items upserts in chunks of 50 for Cloudflare D1 free-tier CPU safety
  const RAW_CHUNK = 50;
  for (let i = 0; i < parsed.rawItems.length; i += RAW_CHUNK) {
    const chunk = parsed.rawItems.slice(i, i + RAW_CHUNK);
    const stmts = chunk.map((r) =>
      db
        .prepare(`
          INSERT INTO raw_items (id, url_hash, source_type, source_name, url, title, snippet, published_at, filter_status, trigger_pattern)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(url_hash) DO UPDATE SET
            filter_status = excluded.filter_status,
            trigger_pattern = excluded.trigger_pattern
        `)
        .bind(
          r.id,
          r.urlHash,
          r.sourceType,
          r.sourceName,
          r.url,
          r.title,
          r.snippet.slice(0, 1000),
          r.publishedAt,
          r.filterStatus,
          r.triggerPattern,
        ),
    );
    await runDbBatch(db, stmts);
    upsertedRawItems += chunk.length;
  }

  for (const draft of parsed.drafts) {
    // Idempotency by BOTH slug and source_url (protects against non-deterministic AI title changes on repeat runs!)
    const existing = await db
      .prepare('SELECT id FROM briefings WHERE slug = ? OR source_url = ? LIMIT 1')
      .bind(draft.slug, draft.sourceUrl)
      .first<{ id: string }>();

    if (existing) {
      skippedExisting++;
      continue;
    }

    // Verify referenced companies exist in D1 BEFORE inserting briefing so we never create orphan 0-edge drafts.
    // If a pre-existing row occupies (market, ticker) under a non-canonical id (from ingestCompaniesIntoD1 conflict),
    // resolve via researchPack.verifiedCompanies (market, ticker) and remap both edges & verifiedCompanies cleanly.
    const edgeCompanyIds = Array.from(new Set(draft.edges.map((e) => e.companyId)));
    const placeholders = edgeCompanyIds.map(() => '?').join(', ');
    const validCompaniesRes = await db
      .prepare(`SELECT id, entity_type FROM companies WHERE id IN (${placeholders})`)
      .bind(...edgeCompanyIds)
      .all<{ id: string; entity_type: string }>();
    const validMap = new Map((validCompaniesRes.results ?? []).map((r) => [r.id, r.entity_type]));

    const companyIdRemap = new Map<string, string>();
    const missingEdgeIds = edgeCompanyIds.filter((cid) => !validMap.has(cid));
    if (missingEdgeIds.length > 0 && draft.researchPack?.verifiedCompanies?.length) {
      const vcById = new Map(draft.researchPack.verifiedCompanies.map((vc) => [vc.companyId, vc]));
      for (const missingId of missingEdgeIds) {
        const vc = vcById.get(missingId);
        if (vc && vc.entityType === 'listed_stock' && vc.ticker && (vc.market === 'US' || vc.market === 'KR')) {
          const foundByTicker = await db
            .prepare('SELECT id, entity_type FROM companies WHERE market = ? AND UPPER(ticker) = UPPER(?) LIMIT 1')
            .bind(vc.market, vc.ticker)
            .first<{ id: string; entity_type: string }>();
          if (foundByTicker) {
            companyIdRemap.set(missingId, foundByTicker.id);
            validMap.set(foundByTicker.id, foundByTicker.entity_type);
          }
        }
      }
    }

    const seenEdgeCompanies = new Set<string>();
    const validEdges: Array<{
      companyId: string;
      entityType: string;
      impactDirection: (typeof draft.edges)[number]['impactDirection'];
      rationale: string;
    }> = [];
    for (const e of draft.edges) {
      const resolvedId = companyIdRemap.get(e.companyId) ?? e.companyId;
      if (!validMap.has(resolvedId) || seenEdgeCompanies.has(resolvedId)) continue;
      seenEdgeCompanies.add(resolvedId);
      validEdges.push({
        companyId: resolvedId,
        entityType: validMap.get(resolvedId)!,
        impactDirection: e.impactDirection,
        rationale: e.rationale,
      });
    }
    const hasListed = validEdges.some((e) => e.entityType === 'listed_stock');
    if (validEdges.length === 0 || !hasListed) {
      skippedExisting++;
      continue;
    }

    const briefingId = randomId('brf');
    const { sqlMarketScope, regionScope } = mapMarketScopeForSql(draft.marketScope);

    // CRITICAL ISOLATION INVARIANT (Pivot Section 4 #3):
    // Store all AI-generated summaries, numbers, comparison table drafts, and questions STRICTLY inside research_pack_json,
    // and force every public-rendered prose column to '' so unedited AI text can never be accidentally published.
    const baseResearchPack: ResearchPack = draft.researchPack ?? {
      sourceReadMode: 'snippet_only',
      sourceFactSummary: draft.sourceFactSummary ?? '',
      factBullets: [],
      draftCausalSummary: {
        surfaceNews: draft.surfaceNews ?? '',
        hiddenMechanism: draft.hiddenMechanism ?? '',
        secondOrderImpact: draft.secondOrderImpact ?? '',
        counterScenario: draft.counterScenario ?? '',
      },
      extractedNumbers: [],
      biasQuestions: [],
      checkpointCandidates: [],
      titleSuggestions: [],
      verifiedCompanies: [],
    };
    const isolatedResearchPack: ResearchPack = {
      ...baseResearchPack,
      verifiedCompanies: (baseResearchPack.verifiedCompanies ?? [])
        .map((vc) => ({
          ...vc,
          companyId: companyIdRemap.get(vc.companyId) ?? vc.companyId,
        }))
        .filter((vc) => seenEdgeCompanies.has(vc.companyId)),
    };

    await db
      .prepare(`
        INSERT INTO briefings (
          id, slug, status, title, sector_code, signal_type, market_scope, region_scope,
          source_name, source_url, source_published_at, source_fact_summary,
          surface_news, hidden_mechanism, second_order_impact, counter_scenario,
          non_obvious_score, editor_note, is_pinned, created_by, published_at, created_at, updated_at,
          summary, body_markdown, cover_image_url, thesis_status, confidence_pct,
          bias_note, base_scenario, checkpoints_json, followup_logs_json, research_pack_json
        ) VALUES (?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, '', '', '', '', '', ?, ?, 0, 'ai', NULL, ?, ?, '', '', '', 'watching', NULL, '', '', '[]', '[]', ?)
      `)
      .bind(
        briefingId,
        draft.slug,
        draft.title,
        draft.sectorCode,
        draft.signalType,
        sqlMarketScope,
        regionScope,
        draft.sourceName,
        draft.sourceUrl,
        draft.sourcePublishedAt,
        draft.nonObviousScore,
        draft.editorNote ?? '',
        nowIso,
        nowIso,
        JSON.stringify(isolatedResearchPack),
      )
      .run();
    savedBriefings++;

    const existingIssue = await db
      .prepare('SELECT id FROM issue_nodes WHERE slug = ?')
      .bind(draft.issueNode.slug)
      .first<{ id: string }>();

    let issueId: string;
    if (existingIssue) {
      issueId = existingIssue.id;
    } else {
      issueId = randomId('iss');
      await db
        .prepare(`
          INSERT INTO issue_nodes (id, slug, title, sector_code, summary, is_manual, hidden_by_admin, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)
        `)
        .bind(issueId, draft.issueNode.slug, draft.issueNode.title, draft.sectorCode, draft.issueNode.summary, nowIso, nowIso)
        .run();
    }

    for (const edge of validEdges) {
      await db
        .prepare(`
          INSERT OR IGNORE INTO issue_company_edges (
            id, issue_id, company_id, briefing_id, impact_direction, rationale,
            is_manual, manual_override, hidden_by_admin, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
        `)
        .bind(randomId('edge'), issueId, edge.companyId, briefingId, edge.impactDirection, edge.rationale, nowIso, nowIso)
        .run();
      upsertedEdges++;
    }
  }

  return { savedBriefings, skippedExisting, upsertedRawItems, upsertedEdges };
}

export async function ingestCompaniesIntoD1(
  db: DbClient,
  rawBody: unknown,
): Promise<{ upserted: number }> {
  const parsed = IngestCompaniesRequestSchema.parse(rawBody);
  const nowIso = new Date().toISOString();
  let upserted = 0;

  // Execute in D1 batches of 50 to stay well within Cloudflare Free Tier 10ms CPU limits
  const CHUNK_SIZE = 50;
  for (let i = 0; i < parsed.companies.length; i += CHUNK_SIZE) {
    const chunk = parsed.companies.slice(i, i + CHUNK_SIZE);
    const statements = chunk.map((c) => {
      const ticker = c.entityType === 'contextual_entity' ? null : c.ticker;
      const tvSymbol = c.entityType === 'contextual_entity' ? null : c.tvSymbol;
      const market = c.entityType === 'contextual_entity' ? 'GLOBAL' : c.market;
      return db
        .prepare(`
          INSERT INTO companies (
            id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code, is_active, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name_ko = excluded.name_ko,
            name_en = excluded.name_en,
            tv_symbol = excluded.tv_symbol,
            aliases_json = excluded.aliases_json,
            sector_code = excluded.sector_code,
            is_active = excluded.is_active,
            updated_at = excluded.updated_at
          ON CONFLICT(market, ticker) WHERE ticker IS NOT NULL DO UPDATE SET
            name_ko = excluded.name_ko,
            name_en = excluded.name_en,
            tv_symbol = excluded.tv_symbol,
            aliases_json = excluded.aliases_json,
            sector_code = excluded.sector_code,
            is_active = excluded.is_active,
            updated_at = excluded.updated_at
        `)
        .bind(
          c.id,
          c.entityType,
          market,
          ticker,
          tvSymbol,
          c.nameKo,
          c.nameEn,
          JSON.stringify(c.aliases),
          c.sectorCode,
          c.isActive ? 1 : 0,
          nowIso,
        );
    });
    await runDbBatch(db, statements);
    upserted += chunk.length;
  }

  return { upserted };
}

export interface AdSenseReadinessSnapshot {
  publishedCount: number;
  qualifiedLongFormCount: number;
  targetPostCount: number;
  withVisualsCount: number;
  thinPagesHidden: boolean;
  enabledThinPages: string[];
  infra: {
    hasAboutBody: boolean;
    hasContactEmail: boolean;
    hasDisclaimer: boolean;
    hasAdsenseClient: boolean;
  };
}

export async function computeAdSenseReadiness(
  db: DbClient,
  texts: ResolvedSiteTexts,
): Promise<AdSenseReadinessSnapshot> {
  const pubRes = await db
    .prepare("SELECT body_markdown FROM briefings WHERE status = 'published'")
    .all<{ body_markdown: string }>();

  const rows = pubRes.results ?? [];
  let qualifiedLongFormCount = 0;
  let withVisualsCount = 0;

  for (const r of rows) {
    const md = String(r.body_markdown ?? '');
    if (countReadableChars(md) >= ADSENSE_RECOMMENDED_MIN_CHARS) {
      qualifiedLongFormCount++;
    }
    const { hasTable, hasChart } = hasMarkdownTableOrChart(md);
    if (hasTable || hasChart) {
      withVisualsCount++;
    }
  }

  const enabledThinPages: string[] = [];
  if (isFeatureEnabled(texts, 'features.enable_map')) enabledThinPages.push('연결 지도(/map)');
  if (isFeatureEnabled(texts, 'features.enable_company_pages')) {
    enabledThinPages.push('종목 차트(/companies)');
  }
  if (isFeatureEnabled(texts, 'features.enable_columns_tab')) {
    enabledThinPages.push('별도 칼럼(/columns)');
  }

  return {
    publishedCount: rows.length,
    qualifiedLongFormCount,
    targetPostCount: ADSENSE_TARGET_POST_COUNT,
    withVisualsCount,
    thinPagesHidden: enabledThinPages.length === 0,
    enabledThinPages,
    infra: {
      hasAboutBody: texts['about.body_markdown'].trim().length >= 50,
      hasContactEmail: isSafeEmail((texts['about.contact_email'] ?? '').trim()),
      hasDisclaimer: texts['legal.disclaimer'].trim().length >= 20,
      hasAdsenseClient: /^ca-pub-\d{10,20}$/.test((texts['ads.adsense_client'] ?? '').trim()),
    },
  };
}
