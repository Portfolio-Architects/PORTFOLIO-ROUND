import {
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
import type {
  BriefingFeedItem,
  ColumnFeedItem,
  FeedCompanyChip,
  UnifiedFeedItem,
} from '../feed-filter.js';

export {
  filterFeedAndReconcileDonut,
  type BriefingFeedItem,
  type BriefingParentRef,
  type ColumnFeedItem,
  type FeedCompanyChip,
  type FeedContentTypeFilter,
  type FeedFilterState,
  type FeedMarketFilter,
  type FeedPeriod,
  type FeedThesisFilter,
  type UnifiedFeedItem,
} from '../feed-filter.js';

export async function fetchUnifiedPublishedFeed(
  db: DbClient,
  options: { includeColumns?: boolean } = {},
): Promise<UnifiedFeedItem[]> {
  const includeColumns = options.includeColumns ?? false;

  const [briefingsRes, edgesRes, taggedRes, columnsRes, colCompaniesRes] = await Promise.all([
    db
      .prepare(`
        SELECT b.id, b.slug, b.title, b.sector_code, b.signal_type,
               COALESCE(b.region_scope, b.market_scope) AS market_scope,
               b.source_name, b.source_url, b.source_fact_summary,
               b.surface_news, b.hidden_mechanism, b.second_order_impact, b.counter_scenario,
               b.non_obvious_score, b.editor_note, b.is_pinned, b.published_at,
               b.summary, b.body_markdown, b.cover_image_url, b.thesis_status,
               b.confidence_pct, b.followup_logs_json, b.parent_briefing_id,
               p.id AS parent_id, p.slug AS parent_slug, p.title AS parent_title,
               p.published_at AS parent_published_at
        FROM briefings b
        LEFT JOIN briefings p
          ON p.id = b.parent_briefing_id AND p.status = 'published'
        WHERE b.status = 'published'
        ORDER BY b.is_pinned DESC, b.published_at DESC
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

  const briefingRows = briefingsRes.results ?? [];
  const followupStatsByParentId = new Map<string, { count: number; latestDate: string | null }>();
  for (const row of briefingRows) {
    const parentId = row.parent_id ? String(row.parent_id) : null;
    if (!parentId) continue;
    const pubDate = String(row.published_at ?? '').slice(0, 10) || null;
    const prev = followupStatsByParentId.get(parentId);
    if (!prev) {
      followupStatsByParentId.set(parentId, { count: 1, latestDate: pubDate });
    } else {
      prev.count += 1;
      if (pubDate && (!prev.latestDate || pubDate > prev.latestDate)) {
        prev.latestDate = pubDate;
      }
    }
  }

  const briefingItems: BriefingFeedItem[] = briefingRows.map((b) => {
    const id = String(b.id);
    const linked = companiesByBriefing.get(id);
    const bodyMarkdown = String(b.body_markdown ?? '');
    const summary = String(b.summary ?? '');
    const secondOrderImpact = String(b.second_order_impact ?? '');
    const surfaceNews = String(b.surface_news ?? '');
    const readableCharCount = countReadableChars(
      bodyMarkdown || `${surfaceNews} ${String(b.hidden_mechanism ?? '')} ${secondOrderImpact}`,
    );
    const { hasTable, hasChart } = hasMarkdownTableOrChart(bodyMarkdown);
    const followupLogs = parseFollowupLogsJson(b.followup_logs_json);
    const linkedFollowups = followupStatsByParentId.get(id);
    const followupBriefingCount = linkedFollowups?.count ?? 0;
    let latestFollowupDate =
      followupLogs.length > 0
        ? followupLogs.reduce<string>(
            (latest, entry) => (entry.date > latest ? entry.date : latest),
            followupLogs[0]!.date,
          )
        : null;
    if (
      linkedFollowups?.latestDate &&
      (!latestFollowupDate || linkedFollowups.latestDate > latestFollowupDate)
    ) {
      latestFollowupDate = linkedFollowups.latestDate;
    }

    const parentBriefing =
      b.parent_id && b.parent_slug && b.parent_title
        ? {
            id: String(b.parent_id),
            slug: String(b.parent_slug),
            title: String(b.parent_title),
            publishedAt: String(b.parent_published_at ?? ''),
          }
        : null;

    return {
      kind: 'briefing',
      id,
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
      followupCount: followupLogs.length + followupBriefingCount,
      latestFollowupDate,
      parentBriefing,
      followupBriefingCount,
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
