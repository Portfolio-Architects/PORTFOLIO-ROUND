import {
  getResearchTopicDefinition,
  getResearchTopicIdForSector,
  INDUSTRY_RESEARCH_TOPICS,
  resolveEditorialTrack,
  type EditorialTrack,
  type ResearchTopicDefinition,
  type ResearchTopicId,
} from '@second-order/shared/client';
import { itemMatchesQuery, type UnifiedFeedItem } from './feed-filter.js';

export interface ResearchTopicTabSummary {
  topic: ResearchTopicDefinition;
  count: number;
}

export interface ResearchTopicShelf {
  topic: ResearchTopicDefinition;
  items: UnifiedFeedItem[];
  totalCount: number;
  hasMore: boolean;
}

export interface ResearchFeaturedCompany {
  id: string;
  nameKo: string;
  ticker: string | null;
  count: number;
}

export interface ResearchMatchedCompany {
  id: string;
  nameKo: string;
  market: 'US' | 'KR' | 'GLOBAL';
  ticker: string;
  tvSymbol: string | null;
  count: number;
}

export type ResearchArchiveViewMode = 'topics' | 'companies';

export interface ResearchCompanyGroup {
  id: string;
  nameKo: string;
  nameEn: string;
  market: 'US' | 'KR' | 'GLOBAL';
  ticker: string;
  tvSymbol: string | null;
  count: number;
  latestPublishedAt: string;
  items: UnifiedFeedItem[];
}

export interface ResearchArchiveView {
  mode: 'shelves' | 'focused' | 'search' | 'companies';
  totalCount: number;
  perspectiveCount: number;
  industryCount: number;
  featuredPerspective: UnifiedFeedItem | null;
  secondaryPerspectives: UnifiedFeedItem[];
  activeTopics: ResearchTopicTabSummary[];
  featuredCompanies: ResearchFeaturedCompany[];
  companyGroups: ResearchCompanyGroup[];
  matchedCompany: ResearchMatchedCompany | null;
  selectedTopicDef: ResearchTopicDefinition | null;
  shelves: ResearchTopicShelf[];
  otherItems: UnifiedFeedItem[];
  focusedItems: UnifiedFeedItem[];
}

export interface ResearchArchiveFilter {
  topic: ResearchTopicId | null;
  query: string;
  view?: ResearchArchiveViewMode;
  shelfLimit?: number;
}

export const DEFAULT_RESEARCH_SHELF_LIMIT = 4;

function getItemEditorialTrack(item: UnifiedFeedItem): EditorialTrack {
  if (item.kind === 'briefing') {
    return resolveEditorialTrack(item.editorialTrack, item.sectorCode);
  }
  return item.sectorCode === 'other' ? 'tools_faq' : 'industry';
}

function extractFeaturedCompanies(
  items: readonly UnifiedFeedItem[],
  limit = 8,
): ResearchFeaturedCompany[] {
  const buckets = new Map<string, { nameKo: string; ticker: string | null; itemIds: Set<string> }>();
  for (const item of items) {
    if (!Array.isArray(item.companies)) continue;
    for (const c of item.companies) {
      if (!c || c.entityType !== 'listed_stock') continue;
      const id = typeof c.id === 'string' ? c.id.trim() : '';
      const nameKo = typeof c.nameKo === 'string' ? c.nameKo.trim() : '';
      if (!id || !nameKo) continue;
      let entry = buckets.get(id);
      if (!entry) {
        entry = {
          nameKo,
          ticker: typeof c.ticker === 'string' && c.ticker.trim() ? c.ticker.trim() : null,
          itemIds: new Set<string>(),
        };
        buckets.set(id, entry);
      }
      entry.itemIds.add(`${item.kind}:${item.id}`);
    }
  }
  return Array.from(buckets.entries())
    .map(([id, entry]) => ({
      id,
      nameKo: entry.nameKo,
      ticker: entry.ticker,
      count: entry.itemIds.size,
    }))
    .filter((entry) => entry.count >= 2)
    .sort((a, b) => b.count - a.count || a.nameKo.localeCompare(b.nameKo))
    .slice(0, limit);
}

function extractCompanyGroups(items: readonly UnifiedFeedItem[]): ResearchCompanyGroup[] {
  const buckets = new Map<
    string,
    {
      nameKo: string;
      nameEn: string;
      market: 'US' | 'KR' | 'GLOBAL';
      ticker: string;
      tvSymbol: string | null;
      itemMap: Map<string, UnifiedFeedItem>;
    }
  >();

  for (const item of items) {
    if (!Array.isArray(item.companies)) continue;
    const itemKey = `${item.kind}:${item.id}`;
    for (const c of item.companies) {
      if (!c || c.entityType !== 'listed_stock') continue;
      const id = typeof c.id === 'string' ? c.id.trim() : '';
      const nameKo = typeof c.nameKo === 'string' ? c.nameKo.trim() : '';
      const ticker = typeof c.ticker === 'string' ? c.ticker.trim() : '';
      if (!id || !nameKo || !ticker) continue;
      let entry = buckets.get(id);
      if (!entry) {
        entry = {
          nameKo,
          nameEn: typeof c.nameEn === 'string' ? c.nameEn.trim() : '',
          market: c.market,
          ticker,
          tvSymbol: typeof c.tvSymbol === 'string' && c.tvSymbol.trim() ? c.tvSymbol.trim() : null,
          itemMap: new Map<string, UnifiedFeedItem>(),
        };
        buckets.set(id, entry);
      }
      if (!entry.itemMap.has(itemKey)) {
        entry.itemMap.set(itemKey, item);
      }
    }
  }

  return Array.from(buckets.entries())
    .map(([id, entry]) => {
      const groupedItems = Array.from(entry.itemMap.values()).sort((a, b) =>
        (b.publishedAt || '').localeCompare(a.publishedAt || ''),
      );
      return {
        id,
        nameKo: entry.nameKo,
        nameEn: entry.nameEn,
        market: entry.market,
        ticker: entry.ticker,
        tvSymbol: entry.tvSymbol,
        count: groupedItems.length,
        latestPublishedAt: groupedItems[0]?.publishedAt ?? '',
        items: groupedItems,
      };
    })
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.latestPublishedAt.localeCompare(a.latestPublishedAt) ||
        a.nameKo.localeCompare(b.nameKo),
    );
}

function resolveMatchedCompany(
  items: readonly UnifiedFeedItem[],
  rawQuery: string,
): ResearchMatchedCompany | null {
  const normalized = rawQuery.trim().toLowerCase();
  if (!normalized) return null;

  const buckets = new Map<
    string,
    {
      nameKo: string;
      nameEn: string;
      market: 'US' | 'KR' | 'GLOBAL';
      ticker: string;
      tvSymbol: string | null;
      itemIds: Set<string>;
    }
  >();

  for (const item of items) {
    if (!Array.isArray(item.companies)) continue;
    for (const c of item.companies) {
      if (!c || c.entityType !== 'listed_stock') continue;
      const id = typeof c.id === 'string' ? c.id.trim() : '';
      const nameKo = typeof c.nameKo === 'string' ? c.nameKo.trim() : '';
      const ticker = typeof c.ticker === 'string' ? c.ticker.trim() : '';
      if (!id || !nameKo || !ticker) continue;
      let entry = buckets.get(id);
      if (!entry) {
        entry = {
          nameKo,
          nameEn: typeof c.nameEn === 'string' ? c.nameEn.trim() : '',
          market: c.market,
          ticker,
          tvSymbol: typeof c.tvSymbol === 'string' && c.tvSymbol.trim() ? c.tvSymbol.trim() : null,
          itemIds: new Set<string>(),
        };
        buckets.set(id, entry);
      }
      entry.itemIds.add(`${item.kind}:${item.id}`);
    }
  }

  let best: ResearchMatchedCompany | null = null;
  for (const [id, entry] of buckets.entries()) {
    const candidates = [entry.nameKo, entry.nameEn, entry.ticker, entry.tvSymbol ?? '']
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean);
    if (!candidates.includes(normalized)) continue;

    const count = entry.itemIds.size;
    if (
      !best ||
      count > best.count ||
      (count === best.count && entry.nameKo.localeCompare(best.nameKo) < 0)
    ) {
      best = {
        id,
        nameKo: entry.nameKo,
        market: entry.market,
        ticker: entry.ticker,
        tvSymbol: entry.tvSymbol,
        count,
      };
    }
  }

  return best;
}

/**
 * Builds the 2-tier magazine view model for `/research` (Option B):
 * - Excludes `tools_faq` calculator guides (which now live under `/tools#tools-faq`).
 * - Top tier (`라운드의 시선`): `perspective` essays (`featuredPerspective` + `secondaryPerspectives`).
 *   Automatically collapses to empty when 0 published `perspective` posts exist.
 * - Bottom tier (`산업·기업 추적 노트`): `industry` briefings grouped into the 4 market sectors
 *   (`economy`, `tech`, `industry`, `consumer`) with standard shelf capping and company quick-filters.
 */
export function buildResearchArchiveView(
  allItems: readonly UnifiedFeedItem[],
  filter: ResearchArchiveFilter,
): ResearchArchiveView {
  const safeItems = Array.isArray(allItems)
    ? allItems.filter((item): item is UnifiedFeedItem => Boolean(item && typeof item === 'object'))
    : [];
  const shelfLimit =
    typeof filter.shelfLimit === 'number' && Number.isFinite(filter.shelfLimit)
      ? Math.max(1, Math.floor(filter.shelfLimit))
      : DEFAULT_RESEARCH_SHELF_LIMIT;
  const trimmedQuery = typeof filter.query === 'string' ? filter.query.trim() : '';

  const perspectiveItems: UnifiedFeedItem[] = [];
  const industryItems: UnifiedFeedItem[] = [];

  for (const item of safeItems) {
    const track = getItemEditorialTrack(item);
    if (track === 'tools_faq') continue;
    if (track === 'perspective') {
      perspectiveItems.push(item);
    } else {
      industryItems.push(item);
    }
  }

  const researchPool = [...perspectiveItems, ...industryItems];
  const featuredPerspective = perspectiveItems[0] ?? null;
  const secondaryPerspectives = perspectiveItems.slice(1);

  const itemsByTopic = new Map<ResearchTopicId, UnifiedFeedItem[]>();
  for (const topic of INDUSTRY_RESEARCH_TOPICS) {
    itemsByTopic.set(topic.id, []);
  }
  const unmappedItems: UnifiedFeedItem[] = [];

  for (const item of industryItems) {
    const topicId = getResearchTopicIdForSector(item.sectorCode);
    if (topicId) {
      itemsByTopic.get(topicId)?.push(item);
    } else {
      unmappedItems.push(item);
    }
  }

  const activeTopics: ResearchTopicTabSummary[] = INDUSTRY_RESEARCH_TOPICS.map((topic) => ({
    topic,
    count: itemsByTopic.get(topic.id)?.length ?? 0,
  })).filter((entry) => entry.count > 0);
  const featuredCompanies = extractFeaturedCompanies(researchPool);
  const companyGroups = extractCompanyGroups(researchPool);

  const selectedTopicDef = filter.topic
    ? (getResearchTopicDefinition(filter.topic) ?? null)
    : null;
  const viewMode: ResearchArchiveViewMode = filter.view === 'companies' ? 'companies' : 'topics';

  if (trimmedQuery) {
    const scopePool = selectedTopicDef ? (itemsByTopic.get(selectedTopicDef.id) ?? []) : researchPool;
    const matched = scopePool.filter((item) => itemMatchesQuery(item, trimmedQuery));
    const matchedCompany = resolveMatchedCompany(researchPool, trimmedQuery);
    return {
      mode: 'search',
      totalCount: researchPool.length,
      perspectiveCount: perspectiveItems.length,
      industryCount: industryItems.length,
      featuredPerspective,
      secondaryPerspectives,
      activeTopics,
      featuredCompanies,
      companyGroups,
      matchedCompany,
      selectedTopicDef,
      shelves: [],
      otherItems: [],
      focusedItems: matched,
    };
  }

  if (viewMode === 'companies') {
    return {
      mode: 'companies',
      totalCount: researchPool.length,
      perspectiveCount: perspectiveItems.length,
      industryCount: industryItems.length,
      featuredPerspective,
      secondaryPerspectives,
      activeTopics,
      featuredCompanies,
      companyGroups,
      matchedCompany: null,
      selectedTopicDef: null,
      shelves: [],
      otherItems: [],
      focusedItems: [],
    };
  }

  if (filter.topic && selectedTopicDef) {
    const topicItems = itemsByTopic.get(filter.topic) ?? [];
    return {
      mode: 'focused',
      totalCount: researchPool.length,
      perspectiveCount: perspectiveItems.length,
      industryCount: industryItems.length,
      featuredPerspective,
      secondaryPerspectives,
      activeTopics,
      featuredCompanies,
      companyGroups,
      matchedCompany: null,
      selectedTopicDef,
      shelves: [],
      otherItems: [],
      focusedItems: topicItems,
    };
  }

  const shelves: ResearchTopicShelf[] = activeTopics.map(({ topic }) => {
    const topicItems = itemsByTopic.get(topic.id) ?? [];
    return {
      topic,
      items: topicItems.slice(0, shelfLimit),
      totalCount: topicItems.length,
      hasMore: topicItems.length > shelfLimit,
    };
  });

  return {
    mode: 'shelves',
    totalCount: researchPool.length,
    perspectiveCount: perspectiveItems.length,
    industryCount: industryItems.length,
    featuredPerspective,
    secondaryPerspectives,
    activeTopics,
    featuredCompanies,
    companyGroups,
    matchedCompany: null,
    selectedTopicDef: null,
    shelves,
    otherItems: unmappedItems,
    focusedItems: [],
  };
}
