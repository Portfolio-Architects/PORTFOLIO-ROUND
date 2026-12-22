import { isSectorCode, type SectorCode } from '@second-order/shared';
import { parseCompanyAliasesJson, type LinkableCompany } from '../company-autolink.js';
import type { DbClient } from '../db.js';

export interface CompanyPeerSummary {
  id: string;
  market: 'US' | 'KR' | 'GLOBAL';
  ticker: string;
  tvSymbol: string;
  nameKo: string;
  sectorCode: SectorCode;
  sharedCount: number;
}

function normalizeSectorCode(raw: unknown): SectorCode {
  const s = typeof raw === 'string' ? raw.trim() : '';
  return isSectorCode(s) ? s : 'other';
}

/**
 * Fetches other briefing IDs sharing at least one company tag or edge with the current briefing.
 * Uses indexed lookups on `briefing_companies` and `issue_company_edges` (zero full `companies` scan).
 */
export async function fetchSharedCompanyIdsByBriefing(
  db: DbClient,
  briefingId: string,
  companyIds: readonly string[],
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  const uniqueIds = Array.from(new Set(companyIds.map((id) => id.trim()).filter(Boolean))).slice(
    0,
    40,
  );
  if (uniqueIds.length === 0) return result;

  const placeholders = uniqueIds.map(() => '?').join(', ');
  const res = await db
    .prepare(`
      SELECT briefing_id, company_id
      FROM briefing_companies
      WHERE company_id IN (${placeholders}) AND briefing_id != ?
      UNION
      SELECT e.briefing_id, e.company_id
      FROM issue_company_edges e
      JOIN issue_nodes i ON i.id = e.issue_id
      WHERE e.company_id IN (${placeholders})
        AND e.briefing_id IS NOT NULL
        AND e.briefing_id != ?
        AND e.hidden_by_admin = 0
        AND i.hidden_by_admin = 0
    `)
    .bind(...uniqueIds, briefingId, ...uniqueIds, briefingId)
    .all<Record<string, unknown>>();

  for (const row of res.results ?? []) {
    const bid = String(row.briefing_id ?? '');
    const cid = String(row.company_id ?? '');
    if (!bid || !cid) continue;
    let list = result.get(bid);
    if (!list) {
      list = [];
      result.set(bid, list);
    }
    if (!list.includes(cid)) list.push(cid);
  }
  return result;
}

/**
 * Fetches listed peer companies co-appearing in the same published briefings as `companyId`.
 * Queries indexed `briefing_companies` / `issue_company_edges` first, then PK-joins `companies`.
 */
export async function fetchPeerCompaniesForBriefings(
  db: DbClient,
  companyId: string,
  briefingIds: readonly string[],
  limit = 8,
): Promise<CompanyPeerSummary[]> {
  const uniqueBriefings = Array.from(
    new Set(briefingIds.map((id) => id.trim()).filter(Boolean)),
  ).slice(0, 30);
  if (uniqueBriefings.length === 0) return [];

  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(16, Math.floor(limit))) : 8;
  const placeholders = uniqueBriefings.map(() => '?').join(', ');
  const res = await db
    .prepare(`
      WITH co_links(briefing_id, company_id) AS (
        SELECT briefing_id, company_id
        FROM briefing_companies
        WHERE briefing_id IN (${placeholders}) AND company_id != ?
        UNION
        SELECT e.briefing_id, e.company_id
        FROM issue_company_edges e
        JOIN issue_nodes i ON i.id = e.issue_id
        WHERE e.briefing_id IN (${placeholders})
          AND e.company_id != ?
          AND e.hidden_by_admin = 0
          AND i.hidden_by_admin = 0
      )
      SELECT c.id, c.market, c.ticker, c.tv_symbol, c.name_ko, c.sector_code,
             COUNT(DISTINCT co.briefing_id) AS shared_count
      FROM co_links co
      JOIN companies c ON c.id = co.company_id
      WHERE c.entity_type = 'listed_stock'
        AND c.is_active = 1
        AND c.ticker IS NOT NULL
        AND c.tv_symbol IS NOT NULL
        AND TRIM(c.ticker) != ''
        AND TRIM(c.tv_symbol) != ''
      GROUP BY c.id
      ORDER BY shared_count DESC, c.id ASC
      LIMIT ?
    `)
    .bind(...uniqueBriefings, companyId, ...uniqueBriefings, companyId, safeLimit)
    .all<Record<string, unknown>>();

  const peers: CompanyPeerSummary[] = [];
  for (const row of res.results ?? []) {
    const market = String(row.market ?? '').toUpperCase();
    const ticker = String(row.ticker ?? '').trim();
    const tvSymbol = String(row.tv_symbol ?? '').trim();
    const nameKo = String(row.name_ko ?? '').trim();
    if ((market !== 'US' && market !== 'KR' && market !== 'GLOBAL') || !ticker || !tvSymbol || !nameKo) {
      continue;
    }
    peers.push({
      id: String(row.id),
      market,
      ticker,
      tvSymbol,
      nameKo,
      sectorCode: normalizeSectorCode(row.sector_code),
      sharedCount: Math.max(1, Number(row.shared_count) || 1),
    });
  }
  return peers;
}

/**
 * Fetches active verified `listed_stock` companies eligible for automatic in-prose linking.
 * Includes all curated Korean/global-named listed stocks plus any listed stocks explicitly
 * attached to the target briefing or column (which receive priority=2 over catalog priority=1).
 * Strictly excludes `contextual_entity` rows that do not have `/companies/...` pages.
 */
export async function fetchLinkableCompanies(
  db: DbClient,
  options: { briefingId?: string; columnId?: string } = {},
): Promise<LinkableCompany[]> {
  try {
    const prioritySelects: string[] = [];
    const priorityParams: unknown[] = [];

    if (options.briefingId) {
      prioritySelects.push(
        'SELECT company_id FROM briefing_companies WHERE briefing_id = ?',
        `SELECT e.company_id
         FROM issue_company_edges e
         JOIN issue_nodes i ON i.id = e.issue_id
         WHERE e.briefing_id = ? AND e.hidden_by_admin = 0 AND i.hidden_by_admin = 0`,
      );
      priorityParams.push(options.briefingId, options.briefingId);
    }

    if (options.columnId) {
      prioritySelects.push('SELECT company_id FROM column_companies WHERE column_id = ?');
      priorityParams.push(options.columnId);
    }

    // Disjoint covering partial-index branches read only ~66 curated rows instead of scanning ~7,700 bulk US rows.
    const catalogUnionSql = `
      SELECT c.id, c.market, c.ticker, c.tv_symbol, c.name_ko, c.name_en, c.aliases_json, 1 AS link_priority
      FROM companies c
      WHERE c.entity_type = 'listed_stock'
        AND c.is_active = 1
        AND c.market IN ('KR', 'GLOBAL')
        AND c.ticker IS NOT NULL
        AND c.tv_symbol IS NOT NULL
        AND TRIM(c.ticker) != ''
        AND TRIM(c.tv_symbol) != ''
      UNION ALL
      SELECT c.id, c.market, c.ticker, c.tv_symbol, c.name_ko, c.name_en, c.aliases_json, 1 AS link_priority
      FROM companies c
      WHERE c.entity_type = 'listed_stock'
        AND c.is_active = 1
        AND c.market = 'US'
        AND c.name_ko != c.name_en
        AND c.ticker IS NOT NULL
        AND c.tv_symbol IS NOT NULL
        AND TRIM(c.ticker) != ''
        AND TRIM(c.tv_symbol) != ''
    `;

    // Single SQL round-trip: computes both inclusion and article-attached priority=2 using indexed lookups only.
    const query =
      prioritySelects.length > 0
        ? `
          WITH priority_ids(company_id) AS (
            ${prioritySelects.join('\n            UNION\n            ')}
          ),
          candidates AS (
            ${catalogUnionSql}
            UNION ALL
            SELECT c.id, c.market, c.ticker, c.tv_symbol, c.name_ko, c.name_en, c.aliases_json, 2 AS link_priority
            FROM priority_ids p
            CROSS JOIN companies c ON c.id = p.company_id
            WHERE c.entity_type = 'listed_stock'
              AND c.is_active = 1
              AND c.ticker IS NOT NULL
              AND c.tv_symbol IS NOT NULL
              AND TRIM(c.ticker) != ''
              AND TRIM(c.tv_symbol) != ''
          )
          SELECT id, market, ticker, tv_symbol, name_ko, name_en, aliases_json,
                 MAX(link_priority) AS link_priority
          FROM candidates
          GROUP BY id
          ORDER BY id ASC
        `
        : `
          SELECT id, market, ticker, tv_symbol, name_ko, name_en, aliases_json, link_priority
          FROM (
            ${catalogUnionSql}
          )
          ORDER BY id ASC
        `;

    const stmt = db.prepare(query);
    const res =
      priorityParams.length > 0
        ? await stmt.bind(...priorityParams).all<Record<string, unknown>>()
        : await stmt.all<Record<string, unknown>>();

    const results: LinkableCompany[] = [];
    for (const row of res.results ?? []) {
      const market = String(row.market ?? '').toUpperCase();
      if (market !== 'US' && market !== 'KR' && market !== 'GLOBAL') continue;
      const ticker = String(row.ticker ?? '').trim();
      const tvSymbol = String(row.tv_symbol ?? '').trim();
      const nameKo = String(row.name_ko ?? '').trim();
      if (!ticker || !tvSymbol || !nameKo) continue;

      results.push({
        id: String(row.id),
        market,
        ticker,
        tvSymbol,
        nameKo,
        nameEn: String(row.name_en ?? '').trim(),
        aliases: parseCompanyAliasesJson(row.aliases_json),
        priority: Number(row.link_priority) === 2 ? 2 : 1,
      });
    }

    return results;
  } catch {
    return [];
  }
}
