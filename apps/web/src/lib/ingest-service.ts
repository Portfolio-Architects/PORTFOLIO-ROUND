import {
  IngestCompaniesRequestSchema,
  IngestDraftsRequestSchema,
  type MarketScope,
  type ResearchPack,
} from '@second-order/shared';
import { runDbBatch, type DbClient, type DbPreparedStatement } from './db.js';

function mapMarketScopeForSql(scope: MarketScope): {
  sqlMarketScope: 'US' | 'KR' | 'US_KR';
  regionScope: MarketScope;
} {
  return {
    sqlMarketScope: scope === 'GLOBAL' ? 'US_KR' : scope,
    regionScope: scope,
  };
}

function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${Date.now().toString(36)}-${hex}`;
}

function sliceUtf16Safe(input: string, maxLen: number): string {
  if (input.length <= maxLen) return input;
  if (maxLen <= 0) return '';
  let cut = maxLen;
  const lastCode = input.charCodeAt(cut - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    cut -= 1;
  }
  return input.slice(0, cut);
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
          sliceUtf16Safe(r.snippet, 1000),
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
    if (edgeCompanyIds.length === 0) {
      skippedExisting++;
      continue;
    }
    const validMap = new Map<string, string>();
    const ID_CHUNK_SIZE = 80;
    for (let offset = 0; offset < edgeCompanyIds.length; offset += ID_CHUNK_SIZE) {
      const idChunk = edgeCompanyIds.slice(offset, offset + ID_CHUNK_SIZE);
      const placeholders = idChunk.map(() => '?').join(', ');
      const validCompaniesRes = await db
        .prepare(`SELECT id, entity_type FROM companies WHERE id IN (${placeholders})`)
        .bind(...idChunk)
        .all<{ id: string; entity_type: string }>();
      for (const r of validCompaniesRes.results ?? []) {
        validMap.set(r.id, r.entity_type);
      }
    }

    const companyIdRemap = new Map<string, string>();
    const missingEdgeIds = edgeCompanyIds.filter((cid) => !validMap.has(cid));
    if (missingEdgeIds.length > 0 && draft.researchPack?.verifiedCompanies?.length) {
      const vcById = new Map(draft.researchPack.verifiedCompanies.map((vc) => [vc.companyId, vc]));
      for (const missingId of missingEdgeIds) {
        const vc = vcById.get(missingId);
        if (
          vc &&
          vc.entityType === 'listed_stock' &&
          vc.ticker &&
          (vc.market === 'US' || vc.market === 'KR' || vc.market === 'GLOBAL')
        ) {
          const foundByTicker = await db
            .prepare('SELECT id, entity_type FROM companies WHERE market = ? AND ticker = ? LIMIT 1')
            .bind(vc.market, vc.ticker.trim().toUpperCase())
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

    const existingIssue = await db
      .prepare('SELECT id FROM issue_nodes WHERE slug = ?')
      .bind(draft.issueNode.slug)
      .first<{ id: string }>();

    const issueId = existingIssue ? existingIssue.id : randomId('iss');
    const writeStmts: DbPreparedStatement[] = [];

    if (!existingIssue) {
      writeStmts.push(
        db
          .prepare(`
            INSERT INTO issue_nodes (id, slug, title, sector_code, summary, is_manual, hidden_by_admin, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)
          `)
          .bind(
            issueId,
            draft.issueNode.slug,
            draft.issueNode.title,
            draft.sectorCode,
            draft.issueNode.summary,
            nowIso,
            nowIso,
          ),
      );
    }

    const editorialTrack = draft.editorialTrack === 'perspective' ? 'perspective' : 'industry';
    writeStmts.push(
      db
        .prepare(`
          INSERT INTO briefings (
            id, slug, status, title, sector_code, editorial_track, signal_type, market_scope, region_scope,
            source_name, source_url, source_published_at, source_fact_summary,
            surface_news, hidden_mechanism, second_order_impact, counter_scenario,
            non_obvious_score, editor_note, is_pinned, created_by, published_at, created_at, updated_at,
            summary, body_markdown, cover_image_url, thesis_status, confidence_pct,
            bias_note, base_scenario, checkpoints_json, followup_logs_json, research_pack_json
          ) VALUES (?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', '', '', '', ?, ?, 0, 'ai', NULL, ?, ?, '', '', '', 'watching', NULL, '', '', '[]', '[]', ?)
        `)
        .bind(
          briefingId,
          draft.slug,
          draft.title,
          draft.sectorCode,
          editorialTrack,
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
        ),
    );

    for (const edge of validEdges) {
      writeStmts.push(
        db
          .prepare(`
            INSERT OR IGNORE INTO issue_company_edges (
              id, issue_id, company_id, briefing_id, impact_direction, rationale,
              is_manual, manual_override, hidden_by_admin, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
          `)
          .bind(
            randomId('edge'),
            issueId,
            edge.companyId,
            briefingId,
            edge.impactDirection,
            edge.rationale,
            nowIso,
            nowIso,
          ),
      );
    }

    // Single atomic D1 batch transaction: briefing, issue_node, and all edges commit together or roll back cleanly
    await runDbBatch(db, writeStmts);
    savedBriefings++;
    upsertedEdges += validEdges.length;
  }

  return { savedBriefings, skippedExisting, upsertedRawItems, upsertedEdges };
}

export async function ingestCompaniesIntoD1(
  db: DbClient,
  rawBody: unknown,
): Promise<{ upserted: number }> {
  const parsed = IngestCompaniesRequestSchema.parse(rawBody);
  const nowIso = new Date().toISOString();

  // Deduplicate intra-batch entries by id and (market, ticker) (last-write-wins) so duplicate
  // ticker entries in one payload neither double-count `upserted` nor leave stale non-canonical ids.
  const dedupedById = new Map<string, (typeof parsed.companies)[number]>();
  const seenMarketTicker = new Map<string, string>();
  for (const company of parsed.companies) {
    const prevSameId = dedupedById.get(company.id);
    if (prevSameId && prevSameId.entityType === 'listed_stock' && prevSameId.ticker) {
      const prevMtKey = `${prevSameId.market}:${prevSameId.ticker.toUpperCase()}`;
      if (seenMarketTicker.get(prevMtKey) === company.id) {
        seenMarketTicker.delete(prevMtKey);
      }
    }
    if (company.entityType === 'listed_stock' && company.ticker) {
      const mtKey = `${company.market}:${company.ticker.toUpperCase()}`;
      const prevId = seenMarketTicker.get(mtKey);
      if (prevId && prevId !== company.id) {
        dedupedById.delete(prevId);
      }
      seenMarketTicker.set(mtKey, company.id);
    }
    dedupedById.set(company.id, company);
  }
  const dedupedCompanies = Array.from(dedupedById.values());

  let upserted = 0;

  // Execute in D1 batches of 50 to stay well within Cloudflare Free Tier 10ms CPU limits
  const CHUNK_SIZE = 50;
  for (let i = 0; i < dedupedCompanies.length; i += CHUNK_SIZE) {
    const chunk = dedupedCompanies.slice(i, i + CHUNK_SIZE);
    const statements = chunk.map((c) => {
      const ticker = c.entityType === 'contextual_entity' ? null : (c.ticker?.trim().toUpperCase() ?? null);
      const tvSymbol = c.entityType === 'contextual_entity' ? null : (c.tvSymbol?.trim().toUpperCase() ?? null);
      const market = c.entityType === 'contextual_entity' ? 'GLOBAL' : c.market;
      return db
        .prepare(`
          INSERT INTO companies (
            id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code, is_active, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            entity_type = excluded.entity_type,
            market = excluded.market,
            ticker = excluded.ticker,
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
