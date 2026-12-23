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

export interface ResearchArchiveView {
  mode: 'shelves' | 'focused' | 'search';
  totalCount: number;
  perspectiveCount: number;
  industryCount: number;
  featuredPerspective: UnifiedFeedItem | null;
  secondaryPerspectives: UnifiedFeedItem[];
  activeTopics: ResearchTopicTabSummary[];
  featuredCompanies: ResearchFeaturedCompany[];
  selectedTopicDef: ResearchTopicDefinition | null;
  shelves: ResearchTopicShelf[];
  otherItems: UnifiedFeedItem[];
  focusedItems: UnifiedFeedItem[];
}

export interface ResearchArchiveFilter {
  topic: ResearchTopicId | null;
  query: string;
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

  const selectedTopicDef = filter.topic
    ? (getResearchTopicDefinition(filter.topic) ?? null)
    : null;

  if (trimmedQuery) {
    const scopePool = selectedTopicDef ? (itemsByTopic.get(selectedTopicDef.id) ?? []) : researchPool;
    const matched = scopePool.filter((item) => itemMatchesQuery(item, trimmedQuery));
    return {
      mode: 'search',
      totalCount: researchPool.length,
      perspectiveCount: perspectiveItems.length,
      industryCount: industryItems.length,
      featuredPerspective,
      secondaryPerspectives,
      activeTopics,
      featuredCompanies,
      selectedTopicDef,
      shelves: [],
      otherItems: [],
      focusedItems: matched,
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
    selectedTopicDef: null,
    shelves,
    otherItems: unmappedItems,
    focusedItems: [],
  };
}
