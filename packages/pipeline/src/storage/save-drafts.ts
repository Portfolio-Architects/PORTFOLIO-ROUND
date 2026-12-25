import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { BriefingDraftPayload, TriggerPattern } from '@second-order/shared';
import type { OperatorTasteFeedback } from '../ai/prompts.js';
import type { RawCollectedItem } from '../collectors/types.js';
import { readResponseTextBounded } from '../filter/robots.js';
import { normalizeIngestSiteUrl, redactSecrets, sliceUtf16Safe } from '../filter/url-safety.js';
import type { MasterCompanySeed } from '../master/contextual-seeds.js';
import { pushCompaniesToIngestApi } from '../master/sync-companies.js';

const MAX_INGEST_STATE_BYTES = 4 * 1024 * 1024;
const MAX_INGEST_ERR_BYTES = 4096;
const NON_PRINTABLE_TOKEN_RE = /[^\x21-\x7e]/;

function shortHash(input: string, len = 10): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, len);
}

export interface RawItemAuditRecord {
  item: RawCollectedItem;
  filterStatus: 'collected' | 'filtered_out' | 'passed' | 'drafted';
  triggerPattern: TriggerPattern;
}

export interface SaveDraftsResult {
  savedBriefings: number;
  skippedExisting: number;
  upsertedRawItems: number;
  upsertedEdges: number;
}

/**
 * Persists Stage-4 verified drafts directly into local SQLite/D1.
 * ALWAYS enforces status = 'draft' and published_at = NULL.
 * NEVER stores full article body text in raw_items.
 */
export function saveDraftsToLocalSqlite(
  db: DatabaseSync,
  drafts: readonly BriefingDraftPayload[],
  rawItems: readonly RawItemAuditRecord[] = [],
  companiesToEnsure: readonly MasterCompanySeed[] = [],
): SaveDraftsResult {
  const safeDrafts: readonly BriefingDraftPayload[] = Array.isArray(drafts) ? drafts : [];
  const safeRawItems: readonly RawItemAuditRecord[] = Array.isArray(rawItems) ? rawItems : [];
  const safeCompanies: readonly MasterCompanySeed[] = Array.isArray(companiesToEnsure)
    ? companiesToEnsure
    : [];
  let savedBriefings = 0;
  let skippedExisting = 0;
  let upsertedRawItems = 0;
  let upsertedEdges = 0;

  db.exec('BEGIN');
  try {
    // 1. Upsert raw_items metadata (strictly no article body column!)
    const insertRaw = db.prepare(`
      INSERT INTO raw_items (id, url_hash, source_type, source_name, url, title, snippet, published_at, filter_status, trigger_pattern)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(url_hash) DO UPDATE SET
        filter_status = excluded.filter_status,
        trigger_pattern = excluded.trigger_pattern
    `);
    for (const r of safeRawItems) {
      if (!r || !r.item || typeof r.item !== 'object') continue;
      insertRaw.run(
        r.item.id,
        r.item.urlHash,
        r.item.sourceType,
        r.item.sourceName,
        r.item.url,
        r.item.title,
        sliceUtf16Safe(r.item.snippet, 1000),
        r.item.publishedAt,
        r.filterStatus,
        r.triggerPattern,
      );
      upsertedRawItems++;
    }

    // 2. Ensure any newly discovered contextual entities or synced listed companies exist in companies.
    //    If an existing row already occupies (market, ticker) under a non-canonical id, preserve that id
    //    and remap outgoing edges so FK constraints remain valid.
    const findCompanyByMarketTicker = db.prepare(
      'SELECT id FROM companies WHERE market = ? AND ticker = ? LIMIT 1',
    );
    const insertCompany = db.prepare(`
      INSERT OR IGNORE INTO companies (id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const companyIdRemap = new Map<string, string>();
    for (const c of safeCompanies) {
      if (!c || typeof c !== 'object') continue;
      const isCtx = c.entityType === 'contextual_entity';
      if (!isCtx && c.ticker) {
        const existingByTicker = findCompanyByMarketTicker.get(c.market, c.ticker) as
          | { id: string }
          | undefined;
        if (existingByTicker) {
          if (existingByTicker.id !== c.id) {
            companyIdRemap.set(c.id, existingByTicker.id);
          }
          continue;
        }
      }
      insertCompany.run(
        c.id,
        c.entityType,
        isCtx ? 'GLOBAL' : c.market,
        isCtx ? null : c.ticker,
        isCtx ? null : c.tvSymbol,
        c.nameKo,
        c.nameEn,
        JSON.stringify(c.aliases),
        c.sectorCode,
      );
    }

    // 3. Insert verified drafts strictly as status = 'draft' (idempotent by BOTH slug and source_url!)
    const findExistingBriefing = db.prepare(
      'SELECT id FROM briefings WHERE slug = ? OR source_url = ? LIMIT 1',
    );
    const findCompanyById = db.prepare('SELECT id, entity_type FROM companies WHERE id = ? LIMIT 1');
    const insertBriefing = db.prepare(`
      INSERT INTO briefings (
        id, slug, status, title, sector_code, editorial_track, signal_type, market_scope, region_scope,
        source_name, source_url, source_published_at, source_fact_summary,
        surface_news, hidden_mechanism, second_order_impact, counter_scenario,
        non_obvious_score, editor_note, is_pinned, created_by, published_at,
        summary, body_markdown, cover_image_url, thesis_status, confidence_pct,
        bias_note, base_scenario, checkpoints_json, followup_logs_json, research_pack_json
      ) VALUES (?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', '', '', '', ?, ?, 0, 'ai', NULL, '', '', '', 'watching', NULL, '', '', '[]', '[]', ?)
    `);

    const findIssueBySlug = db.prepare('SELECT id FROM issue_nodes WHERE slug = ?');
    const insertIssue = db.prepare(`
      INSERT INTO issue_nodes (id, slug, title, sector_code, summary, is_manual, hidden_by_admin)
      VALUES (?, ?, ?, ?, ?, 0, 0)
    `);

    const insertEdge = db.prepare(`
      INSERT OR IGNORE INTO issue_company_edges (
        id, issue_id, company_id, briefing_id, impact_direction, rationale,
        is_manual, manual_override, hidden_by_admin
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0)
    `);

    for (const draft of safeDrafts) {
      if (!draft || typeof draft !== 'object') continue;
      const existing = findExistingBriefing.get(draft.slug, draft.sourceUrl) as
        | { id: string }
        | undefined;
      if (existing) {
        skippedExisting++;
        continue;
      }

      // Verify referenced companies exist in SQLite BEFORE inserting briefing so we never fail FK
      // constraints or leave orphan 0-edge drafts (matching /api/ingest/drafts invariants).
      const validEdges: Array<{
        companyId: string;
        impactDirection: BriefingDraftPayload['edges'][number]['impactDirection'];
        rationale: string;
        entityType: string;
      }> = [];
      const seenEdgeCompanies = new Set<string>();
      const rawEdges: readonly BriefingDraftPayload['edges'][number][] = Array.isArray(draft.edges)
        ? draft.edges
        : [];
      for (const edge of rawEdges) {
        if (!edge || typeof edge !== 'object') continue;
        const resolvedCompanyId = companyIdRemap.get(edge.companyId) ?? edge.companyId;
        if (seenEdgeCompanies.has(resolvedCompanyId)) continue;
        const compRow = findCompanyById.get(resolvedCompanyId) as
          | { id: string; entity_type: string }
          | undefined;
        if (!compRow) continue;
        seenEdgeCompanies.add(resolvedCompanyId);
        validEdges.push({
          companyId: compRow.id,
          impactDirection: edge.impactDirection,
          rationale: edge.rationale,
          entityType: compRow.entity_type,
        });
      }
      const hasListed = validEdges.some((e) => e.entityType === 'listed_stock');
      if (validEdges.length === 0 || !hasListed) {
        skippedExisting++;
        continue;
      }

      const briefingId = `brf-${shortHash(`${draft.slug}:${draft.sourceUrl}`, 12)}`;
      const sqlMarketScope = draft.marketScope === 'GLOBAL' ? 'US_KR' : draft.marketScope;
      const baseResearchPack = draft.researchPack ?? {
        sourceReadMode: 'snippet_only' as const,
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
      // Remap verifiedCompanies[].companyId identically to validEdges so admin 1-click company tagging never hits FK errors
      const isolatedResearchPack = {
        ...baseResearchPack,
        verifiedCompanies: (baseResearchPack.verifiedCompanies ?? [])
          .map((vc) => ({
            ...vc,
            companyId: companyIdRemap.get(vc.companyId) ?? vc.companyId,
          }))
          .filter((vc) => seenEdgeCompanies.has(vc.companyId)),
      };
      const editorialTrack = draft.editorialTrack === 'perspective' ? 'perspective' : 'industry';
      insertBriefing.run(
        briefingId,
        draft.slug,
        draft.title,
        draft.sectorCode,
        editorialTrack,
        draft.signalType,
        sqlMarketScope,
        draft.marketScope,
        draft.sourceName,
        draft.sourceUrl,
        draft.sourcePublishedAt,
        draft.nonObviousScore,
        draft.editorNote ?? '',
        JSON.stringify(isolatedResearchPack),
      );
      savedBriefings++;

      let issueId: string;
      const existingIssue = findIssueBySlug.get(draft.issueNode.slug) as { id: string } | undefined;
      if (existingIssue) {
        issueId = existingIssue.id;
      } else {
        // Collision-free deterministic ID derived from full issue slug hash
        issueId = `iss-${shortHash(draft.issueNode.slug, 12)}`;
        insertIssue.run(
          issueId,
          draft.issueNode.slug,
          draft.issueNode.title,
          draft.sectorCode,
          draft.issueNode.summary,
        );
      }

      for (const edge of validEdges) {
        const edgeId = `edge-${shortHash(`${briefingId}:${issueId}:${edge.companyId}`, 14)}`;
        const edgeRes = insertEdge.run(
          edgeId,
          issueId,
          edge.companyId,
          briefingId,
          edge.impactDirection,
          edge.rationale,
        );
        if (Number(edgeRes.changes ?? 0) > 0) {
          upsertedEdges++;
        }
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Preserve original transaction error
    }
    throw err;
  }

  return { savedBriefings, skippedExisting, upsertedRawItems, upsertedEdges };
}

export interface RemoteIngestState {
  urlHashes: Set<string>;
  tasteFeedback: OperatorTasteFeedback;
}

export async function fetchIngestState(
  siteUrl: string,
  ingestToken: string,
  fetchFn: typeof fetch = fetch,
  options: { throwOnError?: boolean } = {},
): Promise<RemoteIngestState> {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const empty: RemoteIngestState = {
    urlHashes: new Set(),
    tasteFeedback: { recentPublished: [], recentArchived: [], recentEditDiffs: [] },
  };
  let secretTokenForRedaction = '';
  try {
    const baseUrl = normalizeIngestSiteUrl(siteUrl);
    const trimmedToken = typeof ingestToken === 'string' ? ingestToken.trim() : '';
    if (!trimmedToken || NON_PRINTABLE_TOKEN_RE.test(trimmedToken)) {
      throw new Error('Invalid ingest API token');
    }
    secretTokenForRedaction = trimmedToken;
    const endpoint = `${baseUrl}/api/ingest/state`;
    const res = await fetchFn(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${trimmedToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      if (safeOptions.throwOnError) {
        const body = await readResponseTextBounded(res, MAX_INGEST_ERR_BYTES).catch(() => '');
        const safeBody = sliceUtf16Safe(redactSecrets(body, [trimmedToken]), 200);
        throw new Error(
          `GET ${endpoint} failed (HTTP ${res.status}): ${safeBody || res.statusText}`,
        );
      }
      await res.body?.cancel().catch(() => {});
      return empty;
    }
    const rawJson = await readResponseTextBounded(res, MAX_INGEST_STATE_BYTES);
    const parsedState: unknown = JSON.parse(rawJson);
    if (!parsedState || typeof parsedState !== 'object' || Array.isArray(parsedState)) {
      throw new Error('GET /api/ingest/state returned malformed JSON payload');
    }
    const json = parsedState as {
      urlHashes?: unknown;
      recentPublished?: unknown;
      recentArchived?: unknown;
      recentEditDiffs?: unknown;
    };
    const urlHashes = Array.isArray(json.urlHashes)
      ? new Set(json.urlHashes.filter((h): h is string => typeof h === 'string'))
      : new Set<string>();
    const recentPublished = Array.isArray(json.recentPublished)
      ? json.recentPublished
          .filter(
            (r): r is { title: string; sectorCode?: string } =>
              Boolean(r) && typeof r === 'object' && typeof (r as { title?: unknown }).title === 'string',
          )
          .map((r) => ({
            title: r.title,
            sectorCode: typeof r.sectorCode === 'string' ? r.sectorCode : undefined,
          }))
      : [];
    const recentArchived = Array.isArray(json.recentArchived)
      ? json.recentArchived
          .filter(
            (r): r is { title: string; editorNote?: string } =>
              Boolean(r) && typeof r === 'object' && typeof (r as { title?: unknown }).title === 'string',
          )
          .map((r) => ({
            title: r.title,
            editorNote: typeof r.editorNote === 'string' ? r.editorNote : undefined,
          }))
      : [];
    const recentEditDiffs = Array.isArray(json.recentEditDiffs)
      ? json.recentEditDiffs
          .filter(
            (r): r is {
              id?: string;
              slug: string;
              title?: string;
              editReason?: string;
              createdAt?: string;
              diffs?: unknown;
            } =>
              Boolean(r) &&
              typeof r === 'object' &&
              typeof (r as { slug?: unknown }).slug === 'string' &&
              Array.isArray((r as { diffs?: unknown }).diffs),
          )
          .map((r) => {
            const diffs = (r.diffs as unknown[]).filter(
              (d): d is { field: string; label: string; before: string; after: string } =>
                Boolean(d) &&
                typeof d === 'object' &&
                typeof (d as { field?: unknown }).field === 'string' &&
                typeof (d as { label?: unknown }).label === 'string' &&
                typeof (d as { before?: unknown }).before === 'string' &&
                typeof (d as { after?: unknown }).after === 'string',
            );
            return {
              ...(typeof r.id === 'string' && r.id.trim() ? { id: r.id.trim() } : {}),
              slug: r.slug,
              title: typeof r.title === 'string' && r.title.trim() ? r.title : r.slug,
              editReason: typeof r.editReason === 'string' && r.editReason.trim() ? r.editReason : undefined,
              createdAt: typeof r.createdAt === 'string' ? r.createdAt : undefined,
              diffs,
            };
          })
          .filter((entry) => entry.diffs.length > 0)
      : [];

    return {
      urlHashes,
      tasteFeedback: { recentPublished, recentArchived, recentEditDiffs },
    };
  } catch (err) {
    if (safeOptions.throwOnError) {
      const rawErrMsg = err instanceof Error ? err.message : String(err);
      const safeErrMsg = redactSecrets(rawErrMsg, [secretTokenForRedaction]);
      throw safeErrMsg === rawErrMsg ? err : new Error(safeErrMsg, { cause: err });
    }
    return empty;
  }
}

export async function fetchExistingRawUrlHashes(
  siteUrl: string,
  ingestToken: string,
  fetchFn: typeof fetch = fetch,
): Promise<Set<string>> {
  const state = await fetchIngestState(siteUrl, ingestToken, fetchFn);
  return state.urlHashes;
}

function isRetryableIngestStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function isRetryableNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === 'TimeoutError' || err.name === 'AbortError' || err instanceof TypeError;
}

const RAW_ITEM_AUDIT_PRIORITY: Record<RawItemAuditRecord['filterStatus'], number> = {
  drafted: 0,
  passed: 1,
  collected: 2,
  filtered_out: 3,
};

function selectPriorityRawItems(
  rawItems: readonly RawItemAuditRecord[],
  maxCount = 500,
): RawItemAuditRecord[] {
  const valid = rawItems.filter((r): r is RawItemAuditRecord => Boolean(r && r.item && typeof r.item === 'object'));
  if (valid.length <= maxCount) return [...valid];
  return [...valid]
    .sort(
      (a, b) =>
        (RAW_ITEM_AUDIT_PRIORITY[a.filterStatus] ?? 9) -
          (RAW_ITEM_AUDIT_PRIORITY[b.filterStatus] ?? 9) ||
        String(b.item.publishedAt ?? '').localeCompare(String(a.item.publishedAt ?? '')) ||
        String(a.item.urlHash ?? '').localeCompare(String(b.item.urlHash ?? '')),
    )
    .slice(0, maxCount);
}

function normalizeSaveDraftsResult(raw: unknown): SaveDraftsResult {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const toNonNegInt = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
  return {
    savedBriefings: toNonNegInt(obj.savedBriefings),
    skippedExisting: toNonNegInt(obj.skippedExisting),
    upsertedRawItems: toNonNegInt(obj.upsertedRawItems),
    upsertedEdges: toNonNegInt(obj.upsertedEdges),
  };
}

export async function pushDraftsToIngestApi(
  siteUrl: string,
  ingestToken: string,
  drafts: readonly BriefingDraftPayload[],
  rawItems: readonly RawItemAuditRecord[] = [],
  companiesToEnsure: readonly MasterCompanySeed[] = [],
  fetchFn: typeof fetch = fetch,
  options: { retryDelayMs?: number } = {},
): Promise<SaveDraftsResult> {
  const baseUrl = normalizeIngestSiteUrl(siteUrl);
  const trimmedToken = typeof ingestToken === 'string' ? ingestToken.trim() : '';
  if (!trimmedToken || NON_PRINTABLE_TOKEN_RE.test(trimmedToken)) {
    throw new Error('Invalid ingest API token');
  }
  const safeDrafts: readonly BriefingDraftPayload[] = Array.isArray(drafts) ? drafts : [];
  const safeRawItems: readonly RawItemAuditRecord[] = Array.isArray(rawItems) ? rawItems : [];
  const safeCompanies: readonly MasterCompanySeed[] = Array.isArray(companiesToEnsure)
    ? companiesToEnsure
    : [];
  const safeOptions = options && typeof options === 'object' ? options : {};
  const rawRetryDelay = safeOptions.retryDelayMs;
  const retryDelayMs =
    typeof rawRetryDelay === 'number' && Number.isFinite(rawRetryDelay) && rawRetryDelay >= 0
      ? Math.min(30_000, Math.floor(rawRetryDelay))
      : 400;
  if (safeCompanies.length > 0) {
    await pushCompaniesToIngestApi(safeCompanies, baseUrl, trimmedToken, fetchFn, {
      retryDelayMs,
    });
  }

  if (safeDrafts.length === 0 && safeRawItems.length === 0) {
    return { savedBriefings: 0, skippedExisting: 0, upsertedRawItems: 0, upsertedEdges: 0 };
  }

  const endpoint = `${baseUrl}/api/ingest/drafts`;
  const prioritizedRawItems = selectPriorityRawItems(safeRawItems, 500);
  const payloadBody = JSON.stringify({
    drafts: safeDrafts,
    rawItems: prioritizedRawItems.map((r) => ({
      id: r.item.id,
      urlHash: r.item.urlHash,
      sourceType: r.item.sourceType,
      sourceName: r.item.sourceName,
      url: r.item.url,
      title: r.item.title,
      snippet: sliceUtf16Safe(r.item.snippet, 1000),
      publishedAt: r.item.publishedAt,
      filterStatus: r.filterStatus,
      triggerPattern: r.triggerPattern,
    })),
  });

  // Endpoint is idempotent by (slug, source_url) & url_hash; retry once on transient 5xx/429/network error.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${trimmedToken}`,
        },
        body: payloadBody,
        signal: AbortSignal.timeout(25_000),
      });

      if (res.ok) {
        const rawJson = await readResponseTextBounded(res, MAX_INGEST_STATE_BYTES);
        return normalizeSaveDraftsResult(JSON.parse(rawJson));
      }

      const body = await readResponseTextBounded(res, MAX_INGEST_ERR_BYTES).catch(() => '');
      if (attempt === 0 && isRetryableIngestStatus(res.status)) {
        if (retryDelayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
        }
        continue;
      }
      throw new Error(
        `POST /api/ingest/drafts failed (HTTP ${res.status}): ${sliceUtf16Safe(redactSecrets(body, [trimmedToken]), 300)}`,
      );
    } catch (err) {
      if (attempt === 0 && isRetryableNetworkError(err)) {
        if (retryDelayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
        }
        continue;
      }
      const rawErrMsg = err instanceof Error ? err.message : String(err);
      const safeErrMsg = redactSecrets(rawErrMsg, [trimmedToken]);
      throw safeErrMsg === rawErrMsg ? err : new Error(safeErrMsg, { cause: err });
    }
  }

  throw new Error('POST /api/ingest/drafts failed after retry');
}
