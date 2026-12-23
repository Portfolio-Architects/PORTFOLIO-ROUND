import {
  aggregateSectorCounts,
  resolveEditorialTrack,
  type EditorialTrack,
  type EntityType,
  type ImpactDirection,
  type MarketScope,
  type SectorCode,
  type SignalType,
  type ThesisStatus,
} from '@second-order/shared/client';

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

export interface BriefingParentRef {
  id: string;
  slug: string;
  title: string;
  publishedAt: string;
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
  editorialTrack?: EditorialTrack;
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
  parentBriefing?: BriefingParentRef | null;
  followupBriefingCount?: number;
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
  const companies = Array.isArray(item.companies) ? item.companies : [];
  if (market === 'GLOBAL') {
    return item.sectorCode === 'macro_shift' || companies.length === 0;
  }
  return companies.some((c) => c && c.market === market);
}

function itemMatchesPeriod(item: UnifiedFeedItem, period: FeedPeriod, nowMs: number): boolean {
  if (period === 'all') return true;
  const days = period === '7d' ? 7 : 30;
  const pubMs = Date.parse(item.publishedAt);
  if (Number.isNaN(pubMs)) return true;
  return nowMs - pubMs <= days * 24 * 60 * 60 * 1000;
}

export function itemMatchesQuery(item: UnifiedFeedItem, rawQuery: string): boolean {
  const q = typeof rawQuery === 'string' ? rawQuery.trim().toLowerCase() : '';
  if (!q) return true;
  const haystackParts: string[] = [item.title ?? ''];
  if (item.kind === 'briefing') {
    haystackParts.push(
      item.summary ?? '',
      item.excerpt ?? '',
      item.surfaceNews ?? '',
      item.hiddenMechanism ?? '',
      item.secondOrderImpact ?? '',
      item.sourceName ?? '',
      item.issueTitle ?? '',
      item.parentBriefing?.title ?? '',
    );
  } else {
    haystackParts.push(item.summary ?? '');
  }
  const companies = Array.isArray(item.companies) ? item.companies : [];
  for (const c of companies) {
    if (!c) continue;
    haystackParts.push(c.nameKo ?? '', c.nameEn ?? '', c.ticker ?? '', c.tvSymbol ?? '');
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
  const safeItems = Array.isArray(allItems) ? allItems : [];
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const baseFiltered = safeItems.filter(
    (item) =>
      (filter.contentType === 'all' || item.kind === filter.contentType) &&
      itemMatchesSignalType(item, filter.signalType) &&
      itemMatchesThesisStatus(item, filter.thesisStatus) &&
      itemMatchesPeriod(item, filter.period, safeNowMs) &&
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

export const HOME_FEED_PAGE_SIZE = 3;

/**
 * Keeps the unfiltered home feed paired with the US 9-sector SPDR bubble map by prioritizing
 * editorial research (`perspective` + `industry`) over calculator FAQ guides (`tools_faq`).
 * Uses `resolveEditorialTrack` so a `perspective` essay with `sectorCode === 'other'` stays visible
 * while legacy `other` tax guides are cleanly excluded. When any filter or search query is active,
 * all matching items are returned.
 */
export function selectHomeFeedPool<
  T extends { sectorCode: SectorCode; editorialTrack?: EditorialTrack },
>(
  visibleItems: readonly T[],
  options: { hasActiveFilter: boolean },
): readonly T[] {
  const safeItems = Array.isArray(visibleItems) ? visibleItems : [];
  if (options.hasActiveFilter) return safeItems;
  const researchItems = safeItems.filter(
    (item) => resolveEditorialTrack(item.editorialTrack, item.sectorCode) !== 'tools_faq',
  );
  return researchItems.length > 0 ? researchItems : safeItems;
}

export interface HomeFeedWindow<T> {
  items: readonly T[];
  totalCount: number;
  remainingCount: number;
  isCapped: boolean;
  hasMore: boolean;
  nextIncrement: number;
}

export function sliceHomeFeedWindow<T>(
  visibleItems: readonly T[],
  options: {
    hasActiveFilter: boolean;
    visibleLimit: number;
    pageSize?: number;
  },
): HomeFeedWindow<T> {
  const safeItems = Array.isArray(visibleItems) ? visibleItems : [];
  const pageSize =
    typeof options.pageSize === 'number' && Number.isFinite(options.pageSize)
      ? Math.max(1, Math.floor(options.pageSize))
      : HOME_FEED_PAGE_SIZE;
  const totalCount = safeItems.length;

  if (options.hasActiveFilter) {
    return {
      items: safeItems,
      totalCount,
      remainingCount: 0,
      isCapped: false,
      hasMore: false,
      nextIncrement: 0,
    };
  }

  const rawLimit = Number.isFinite(options.visibleLimit)
    ? Math.floor(options.visibleLimit)
    : pageSize;
  const effectiveLimit = Math.max(pageSize, rawLimit);
  const items = safeItems.slice(0, effectiveLimit);
  const remainingCount = Math.max(0, totalCount - items.length);

  return {
    items,
    totalCount,
    remainingCount,
    isCapped: remainingCount > 0,
    hasMore: remainingCount > 0,
    nextIncrement: Math.min(pageSize, remainingCount),
  };
}
