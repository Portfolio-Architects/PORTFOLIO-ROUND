import {
  isSectorCode,
  type EntityType,
  type ImpactDirection,
  type MarketScope,
  type SectorCode,
  type SignalType,
} from '@second-order/shared';
import { sanitizeExternalHttpUrl, type DbClient } from '../db.js';

function normalizeSectorCode(raw: unknown): SectorCode {
  const s = typeof raw === 'string' ? raw.trim() : '';
  return isSectorCode(s) ? s : 'other';
}

export interface GraphCompanyNode {
  id: string;
  entityType: EntityType;
  market: 'US' | 'KR' | 'GLOBAL';
  ticker: string | null;
  tvSymbol: string | null;
  nameKo: string;
  nameEn: string;
}

export interface GraphEdgeView {
  id: string;
  issueId: string;
  companyId: string;
  impactDirection: ImpactDirection;
  rationale: string;
  briefingId: string | null;
  briefingSlug: string | null;
  briefingTitle: string | null;
  briefingSourceName: string | null;
  briefingSourceUrl: string | null;
  briefingSignalType: SignalType | null;
  briefingPublishedAt: string | null;
  company: GraphCompanyNode;
}

export interface GraphIssueFlow {
  id: string;
  slug: string;
  title: string;
  sectorCode: SectorCode;
  summary: string;
  marketScope: MarketScope;
  edges: GraphEdgeView[];
}

export interface GraphColumnLink {
  companyId: string;
  columnId: string;
  slug: string;
  title: string;
  summary: string;
  sectorCode: SectorCode;
  publishedAt: string;
}

export interface PublicConnectionGraphData {
  issues: GraphIssueFlow[];
  columnsByCompany: Record<string, GraphColumnLink[]>;
}

/**
 * Builds the public bipartite issue <-> company graph.
 * Strictly excludes hidden_by_admin nodes/edges and edges bound ONLY to draft/archived briefings.
 */
export async function fetchPublicConnectionGraph(db: DbClient): Promise<PublicConnectionGraphData> {
  const [edgesRes, columnsRes] = await Promise.all([
    db
      .prepare(`
        SELECT e.id AS edge_id, e.issue_id, e.company_id, e.impact_direction, e.rationale, e.briefing_id,
               i.slug AS issue_slug, i.title AS issue_title, i.sector_code AS issue_sector, i.summary AS issue_summary,
               c.entity_type, c.market, c.ticker, c.tv_symbol, c.name_ko, c.name_en,
               b.slug AS briefing_slug, b.title AS briefing_title, b.source_name, b.source_url,
               b.signal_type, b.published_at AS briefing_published_at
        FROM issue_company_edges e
        JOIN issue_nodes i ON i.id = e.issue_id
        JOIN companies c ON c.id = e.company_id
        LEFT JOIN briefings b ON b.id = e.briefing_id
        WHERE e.hidden_by_admin = 0
          AND i.hidden_by_admin = 0
          AND c.is_active = 1
          AND (
            (e.briefing_id IS NOT NULL AND b.status = 'published')
            OR
            (e.briefing_id IS NULL AND e.is_manual = 1)
          )
        ORDER BY i.updated_at DESC, i.id ASC, CASE e.impact_direction WHEN 'pressure' THEN 1 WHEN 'watch' THEN 2 ELSE 3 END, e.id ASC
      `)
      .all<Record<string, unknown>>(),
    db
      .prepare(`
        SELECT cc.company_id, c.id AS column_id, c.slug, c.title, c.summary, c.sector_code, c.published_at
        FROM column_companies cc
        JOIN columns c ON c.id = cc.column_id
        JOIN companies comp ON comp.id = cc.company_id
        WHERE c.status = 'published'
          AND comp.is_active = 1
        ORDER BY c.published_at DESC, c.id ASC
      `)
      .all<Record<string, unknown>>(),
  ]);

  const issueMap = new Map<string, GraphIssueFlow>();

  for (const row of edgesRes.results ?? []) {
    const issueId = String(row.issue_id);
    if (!issueMap.has(issueId)) {
      issueMap.set(issueId, {
        id: issueId,
        slug: String(row.issue_slug),
        title: String(row.issue_title),
        sectorCode: normalizeSectorCode(row.issue_sector),
        summary: String(row.issue_summary ?? ''),
        marketScope: 'US',
        edges: [],
      });
    }
    const issue = issueMap.get(issueId)!;
    issue.edges.push({
      id: String(row.edge_id),
      issueId,
      companyId: String(row.company_id),
      impactDirection: row.impact_direction as ImpactDirection,
      rationale: String(row.rationale ?? ''),
      briefingId: row.briefing_id ? String(row.briefing_id) : null,
      briefingSlug: row.briefing_slug ? String(row.briefing_slug) : null,
      briefingTitle: row.briefing_title ? String(row.briefing_title) : null,
      briefingSourceName: row.source_name ? String(row.source_name) : null,
      briefingSourceUrl: sanitizeExternalHttpUrl(row.source_url ? String(row.source_url) : null),
      briefingSignalType: row.signal_type ? (row.signal_type as SignalType) : null,
      briefingPublishedAt: row.briefing_published_at ? String(row.briefing_published_at) : null,
      company: {
        id: String(row.company_id),
        entityType: row.entity_type as EntityType,
        market: row.market as 'US' | 'KR' | 'GLOBAL',
        ticker: row.ticker ? String(row.ticker) : null,
        tvSymbol: row.tv_symbol ? String(row.tv_symbol) : null,
        nameKo: String(row.name_ko),
        nameEn: String(row.name_en ?? ''),
      },
    });
  }

  // Derive natural market scope (US-only, KR-only, US_KR cross-border, or GLOBAL) from visible listed stocks
  // (contextual entities always carry market='GLOBAL', so ignore them when listed stocks are present)
  for (const issue of issueMap.values()) {
    const listedEdges = issue.edges.filter((e) => e.company.entityType === 'listed_stock');
    const scopeEdges = listedEdges.length > 0 ? listedEdges : issue.edges;
    const hasUS = scopeEdges.some((e) => e.company.market === 'US');
    const hasKR = scopeEdges.some((e) => e.company.market === 'KR');
    const hasGlobal = scopeEdges.some((e) => e.company.market === 'GLOBAL');
    if (hasUS && hasKR) issue.marketScope = 'US_KR';
    else if (hasGlobal) issue.marketScope = 'GLOBAL';
    else if (hasKR) issue.marketScope = 'KR';
    else issue.marketScope = 'US';
  }

  const columnsByCompany: Record<string, GraphColumnLink[]> = Object.create(null);
  for (const row of columnsRes.results ?? []) {
    const cid = String(row.company_id ?? '');
    if (!cid) continue;
    if (!Object.prototype.hasOwnProperty.call(columnsByCompany, cid)) {
      columnsByCompany[cid] = [];
    }
    columnsByCompany[cid]!.push({
      companyId: cid,
      columnId: String(row.column_id),
      slug: String(row.slug),
      title: String(row.title),
      summary: String(row.summary ?? ''),
      sectorCode: normalizeSectorCode(row.sector_code),
      publishedAt: String(row.published_at ?? ''),
    });
  }

  return {
    issues: Array.from(issueMap.values()),
    columnsByCompany,
  };
}
