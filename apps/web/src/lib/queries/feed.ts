import {
  aggregateSectorCounts,
  countReadableChars,
  estimateReadingMinutes,
  extractExcerpt,
  hasMarkdownTableOrChart,
  parseFollowupLogsJson,
  type EntityType,
  type ImpactDirection,
  type MarketScope,
  type SectorCode,
  type SignalType,
  type ThesisStatus,
} from '@second-order/shared';
import type { DbClient } from '../db.js';

export type FeedPeriod = '7d' | '30d' | 'all';
export type FeedContentTypeFilter = 'all' | 'briefing' | 'column';
export type FeedMarketFilter = 'ALL' | 'US' | 'KR' | 'GLOBAL';
export type FeedThesisFilter = ThesisStatus | 'all';

export interface FeedCompanyChip {
  id: string;
  entityType: EntityType;
  market: 'US' | 'KR' | 'GLOBAL';
  ticker: string | null;
  tvSymbol: string | null;
  nameKo: string;
  nameEn: string;
  impactDirection?: ImpactDirection;
  rationale?: string;
}

export interface BriefingFeedItem {
  kind: 'briefing';
  id: string;
  slug: string;
  title: string;
  summary: string;
  excerpt: string;
  coverImageUrl: string;
  sectorCode: SectorCode;
  signalType: SignalType;
  marketScope: MarketScope;
  thesisStatus: ThesisStatus;
  confidencePct: number | null;
  readableCharCount: number;
  readingMinutes: number;
  hasTable: boolean;
  hasChart: boolean;
  followupCount: number;
  latestFollowupDate: string | null;
  sourceName: string;
  sourceUrl: string;
  sourceFactSummary: string;
  surfaceNews: string;
  hiddenMechanism: string;
  secondOrderImpact: string;
  counterScenario: string;
  nonObviousScore: number;
  editorNote: string;
  isPinned: boolean;
  publishedAt: string;
  issueSlug: string | null;
  issueTitle: string | null;
  companies: FeedCompanyChip[];
}

export interface ColumnFeedItem {
  kind: 'column';
  id: string;
  slug: string;
  title: string;
  summary: string;
  coverImageUrl: string;
  sectorCode: SectorCode;
  isPinned: boolean;
  publishedAt: string;
  companies: FeedCompanyChip[];
}

export type UnifiedFeedItem = BriefingFeedItem | ColumnFeedItem;

export async function fetchUnifiedPublishedFeed(
  db: DbClient,
  options: { includeColumns?: boolean } = {},
): Promise<UnifiedFeedItem[]> {
  const includeColumns = options.includeColumns ?? false;

  const [briefingsRes, edgesRes, taggedRes, columnsRes, colCompaniesRes] = await Promise.all([
    db
      .prepare(`
        SELECT id, slug, title, sector_code, signal_type,
               COALESCE(region_scope, market_scope) AS market_scope,
               source_name, source_url, source_fact_summary,
               surface_news, hidden_mechanism, second_order_impact, counter_scenario,
               non_obvious_score, editor_note, is_pinned, published_at,
               summary, body_markdown, cover_image_url, thesis_status,
               confidence_pct, followup_logs_json
        FROM briefings
        WHERE status = 'published'
        ORDER BY is_pinned DESC, published_at DESC
      `)
      .all<Record<string, unknown>>(),
    db
      .prepare(`
        SELECT e.briefing_id, e.impact_direction, e.rationale,
               i.slug AS issue_slug, i.title AS issue_title,
               c.id AS company_id, c.entity_type, c.market, c.ticker, c.tv_symbol, c.name_ko, c.name_en
        FROM issue_company_edges e
        JOIN issue_nodes i ON i.id = e.issue_id
        JOIN companies c ON c.id = e.company_id
        WHERE e.briefing_id IS NOT NULL
          AND e.hidden_by_admin = 0
          AND i.hidden_by_admin = 0
        ORDER BY CASE e.impact_direction WHEN 'benefit' THEN 1 WHEN 'pressure' THEN 2 ELSE 3 END
      `)
      .all<Record<string, unknown>>(),
    db
      .prepare(`
        SELECT bc.briefing_id, bc.impact_direction,
               c.id AS company_id, c.entity_type, c.market, c.ticker, c.tv_symbol, c.name_ko, c.name_en
        FROM briefing_companies bc
        JOIN companies c ON c.id = bc.company_id
        ORDER BY CASE bc.impact_direction WHEN 'benefit' THEN 1 WHEN 'pressure' THEN 2 ELSE 3 END
      `)
      .all<Record<string, unknown>>(),
    includeColumns
      ? db
          .prepare(`
            SELECT id, slug, title, summary, cover_image_url, sector_code, is_pinned, published_at
            FROM columns
            WHERE status = 'published'
            ORDER BY is_pinned DESC, published_at DESC
          `)
          .all<Record<string, unknown>>()
      : Promise.resolve({ results: [] as Record<string, unknown>[] }),
    includeColumns
      ? db
          .prepare(`
            SELECT cc.column_id,
                   c.id AS company_id, c.entity_type, c.market, c.ticker, c.tv_symbol, c.name_ko, c.name_en
            FROM column_companies cc
            JOIN companies c ON c.id = cc.company_id
          `)
          .all<Record<string, unknown>>()
      : Promise.resolve({ results: [] as Record<string, unknown>[] }),
  ]);

  const companiesByBriefing = new Map<
    string,
    { issueSlug: string | null; issueTitle: string | null; companies: Map<string, FeedCompanyChip> }
  >();

  const ensureBucket = (bid: string) => {
    let bucket = companiesByBriefing.get(bid);
    if (!bucket) {
      bucket = { issueSlug: null, issueTitle: null, companies: new Map() };
      companiesByBriefing.set(bid, bucket);
    }
    return bucket;
  };

  for (const row of taggedRes.results ?? []) {
    const bid = String(row.briefing_id);
    const cid = String(row.company_id);
    const bucket = ensureBucket(bid);
    bucket.companies.set(cid, {
      id: cid,
      entityType: row.entity_type as EntityType,
      market: row.market as 'US' | 'KR' | 'GLOBAL',
      ticker: row.ticker ? String(row.ticker) : null,
      tvSymbol: row.tv_symbol ? String(row.tv_symbol) : null,
      nameKo: String(row.name_ko),
      nameEn: String(row.name_en ?? ''),
      impactDirection: row.impact_direction as ImpactDirection,
    });
  }

  for (const row of edgesRes.results ?? []) {
    const bid = String(row.briefing_id);
    const cid = String(row.company_id);
    const bucket = ensureBucket(bid);
    if (!bucket.issueSlug && row.issue_slug) {
      bucket.issueSlug = String(row.issue_slug);
      bucket.issueTitle = row.issue_title ? String(row.issue_title) : null;
    }
    if (!bucket.companies.has(cid)) {
      bucket.companies.set(cid, {
        id: cid,
        entityType: row.entity_type as EntityType,
        market: row.market as 'US' | 'KR' | 'GLOBAL',
        ticker: row.ticker ? String(row.ticker) : null,
        tvSymbol: row.tv_symbol ? String(row.tv_symbol) : null,
        nameKo: String(row.name_ko),
        nameEn: String(row.name_en ?? ''),
        impactDirection: row.impact_direction as ImpactDirection,
        rationale: String(row.rationale ?? ''),
      });
    } else {
      const existing = bucket.companies.get(cid)!;
      if (!existing.rationale && row.rationale) {
        existing.rationale = String(row.rationale);
      }
    }
  }

  const companiesByColumn = new Map<string, FeedCompanyChip[]>();
  for (const row of colCompaniesRes.results ?? []) {
    const cid = String(row.column_id);
    if (!companiesByColumn.has(cid)) companiesByColumn.set(cid, []);
    companiesByColumn.get(cid)!.push({
      id: String(row.company_id),
      entityType: row.entity_type as EntityType,
      market: row.market as 'US' | 'KR' | 'GLOBAL',
      ticker: row.ticker ? String(row.ticker) : null,
      tvSymbol: row.tv_symbol ? String(row.tv_symbol) : null,
      nameKo: String(row.name_ko),
      nameEn: String(row.name_en ?? ''),
    });
  }

  const briefingItems: BriefingFeedItem[] = (briefingsRes.results ?? []).map((b) => {
    const linked = companiesByBriefing.get(String(b.id));
    const bodyMarkdown = String(b.body_markdown ?? '');
    const summary = String(b.summary ?? '');
    const secondOrderImpact = String(b.second_order_impact ?? '');
    const surfaceNews = String(b.surface_news ?? '');
    const readableCharCount = countReadableChars(
      bodyMarkdown || `${surfaceNews} ${String(b.hidden_mechanism ?? '')} ${secondOrderImpact}`,
    );
    const { hasTable, hasChart } = hasMarkdownTableOrChart(bodyMarkdown);
    const followupLogs = parseFollowupLogsJson(b.followup_logs_json);
    const latestFollowupDate =
      followupLogs.length > 0
        ? followupLogs.reduce<string>(
            (latest, entry) => (entry.date > latest ? entry.date : latest),
            followupLogs[0]!.date,
          )
        : null;

    return {
      kind: 'briefing',
      id: String(b.id),
      slug: String(b.slug),
      title: String(b.title),
      summary,
      excerpt: extractExcerpt(summary, bodyMarkdown, secondOrderImpact || surfaceNews, 175),
      coverImageUrl: String(b.cover_image_url ?? ''),
      sectorCode: b.sector_code as SectorCode,
      signalType: b.signal_type as SignalType,
      marketScope: (b.market_scope as MarketScope) || 'US_KR',
      thesisStatus: (b.thesis_status as ThesisStatus) || 'watching',
      confidencePct:
        b.confidence_pct !== null && b.confidence_pct !== undefined
          ? Number(b.confidence_pct)
          : null,
      readableCharCount,
      readingMinutes: estimateReadingMinutes(readableCharCount),
      hasTable,
      hasChart,
      followupCount: followupLogs.length,
      latestFollowupDate,
      sourceName: String(b.source_name ?? ''),
      sourceUrl: String(b.source_url ?? ''),
      sourceFactSummary: String(b.source_fact_summary ?? ''),
      surfaceNews,
      hiddenMechanism: String(b.hidden_mechanism ?? ''),
      secondOrderImpact,
      counterScenario: String(b.counter_scenario ?? ''),
      nonObviousScore: Number(b.non_obvious_score ?? 4),
      editorNote: String(b.editor_note ?? ''),
      isPinned: Number(b.is_pinned) === 1,
      publishedAt: String(b.published_at ?? ''),
      issueSlug: linked?.issueSlug ?? null,
      issueTitle: linked?.issueTitle ?? null,
      companies: linked ? Array.from(linked.companies.values()) : [],
    };
  });

  const columnItems: ColumnFeedItem[] = (columnsRes.results ?? []).map((c) => ({
    kind: 'column',
    id: String(c.id),
    slug: String(c.slug),
    title: String(c.title),
    summary: String(c.summary),
    coverImageUrl: String(c.cover_image_url ?? ''),
    sectorCode: c.sector_code as SectorCode,
    isPinned: Number(c.is_pinned) === 1,
    publishedAt: String(c.published_at ?? ''),
    companies: companiesByColumn.get(String(c.id)) ?? [],
  }));

  const combined: UnifiedFeedItem[] = [...briefingItems, ...columnItems];
  combined.sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return b.publishedAt.localeCompare(a.publishedAt);
  });

  return combined;
}

export interface FeedFilterState {
  period: FeedPeriod;
  contentType: FeedContentTypeFilter;
  market: FeedMarketFilter;
  sector: SectorCode | null;
  signalType?: SignalType | 'all';
  thesisStatus?: FeedThesisFilter;
  query: string;
}

function itemMatchesSignalType(item: UnifiedFeedItem, signalType?: SignalType | 'all'): boolean {
  if (!signalType || signalType === 'all') return true;
  if (item.kind !== 'briefing') return false;
  return item.signalType === signalType;
}

function itemMatchesThesisStatus(
  item: UnifiedFeedItem,
  thesisStatus?: FeedThesisFilter,
): boolean {
  if (!thesisStatus || thesisStatus === 'all') return true;
  if (item.kind !== 'briefing') return false;
  return item.thesisStatus === thesisStatus;
}

function itemMatchesMarket(item: UnifiedFeedItem, market: FeedMarketFilter): boolean {
  if (market === 'ALL') return true;
  if (item.kind === 'briefing') {
    if (market === 'GLOBAL') {
      return item.marketScope === 'GLOBAL' || item.sectorCode === 'macro_shift';
    }
    if (item.marketScope === 'US_KR') return true;
    return item.marketScope === market;
  }
  if (market === 'GLOBAL') {
    return item.sectorCode === 'macro_shift' || item.companies.length === 0;
  }
  return item.companies.some((c) => c.market === market);
}

function itemMatchesPeriod(item: UnifiedFeedItem, period: FeedPeriod, nowMs: number): boolean {
  if (period === 'all') return true;
  const days = period === '7d' ? 7 : 30;
  const pubMs = Date.parse(item.publishedAt);
  if (Number.isNaN(pubMs)) return true;
  return nowMs - pubMs <= days * 24 * 60 * 60 * 1000;
}

function itemMatchesQuery(item: UnifiedFeedItem, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const haystackParts: string[] = [item.title];
  if (item.kind === 'briefing') {
    haystackParts.push(
      item.summary,
      item.excerpt,
      item.surfaceNews,
      item.hiddenMechanism,
      item.secondOrderImpact,
      item.sourceName,
      item.issueTitle ?? '',
    );
  } else {
    haystackParts.push(item.summary);
  }
  for (const c of item.companies) {
    haystackParts.push(c.nameKo, c.nameEn, c.ticker ?? '', c.tvSymbol ?? '');
  }
  return haystackParts.join(' ').toLowerCase().includes(q);
}

/**
 * Single source of truth reconciling left Signature Donut counts & right Unified Feed items.
 * Donut counts are computed on `baseFiltered` (period + contentType + market + thesisStatus + query).
 * Right list applies `sector` on top of `baseFiltered`, guaranteeing slice count === visible list count.
 */
export function filterFeedAndReconcileDonut(
  allItems: readonly UnifiedFeedItem[],
  filter: FeedFilterState,
  nowMs = Date.now(),
) {
  const baseFiltered = allItems.filter(
    (item) =>
      (filter.contentType === 'all' || item.kind === filter.contentType) &&
      itemMatchesSignalType(item, filter.signalType) &&
      itemMatchesThesisStatus(item, filter.thesisStatus) &&
      itemMatchesPeriod(item, filter.period, nowMs) &&
      itemMatchesMarket(item, filter.market) &&
      itemMatchesQuery(item, filter.query),
  );

  const donut = aggregateSectorCounts(baseFiltered);
  const visibleItems = filter.sector
    ? baseFiltered.filter((item) => item.sectorCode === filter.sector)
    : baseFiltered;

  return {
    baseFiltered,
    visibleItems,
    donut,
  };
}
