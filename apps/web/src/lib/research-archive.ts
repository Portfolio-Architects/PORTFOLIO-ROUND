import {
  getResearchTopicDefinition,
  getResearchTopicIdForSector,
  RESEARCH_TOPICS,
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
 * Builds the view model for the standalone `/research` page (Option B: topic shelves + focused view).
 * - Maps all 9 sector codes deterministically into the 5 public research topics (including `other` -> `guide`).
 * - Hides empty topics (0 posts) from both the tab bar and shelves to prevent thin/empty views.
 * - Caps every topic shelf (including `guide` / 절세·자산관리) to `shelfLimit` (default 4) while keeping
 *   a defensive `otherItems` fallback for any unrecognized sector codes.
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

  const itemsByTopic = new Map<ResearchTopicId, UnifiedFeedItem[]>();
  for (const topic of RESEARCH_TOPICS) {
    itemsByTopic.set(topic.id, []);
  }
  const unmappedItems: UnifiedFeedItem[] = [];

  for (const item of safeItems) {
    const topicId = getResearchTopicIdForSector(item.sectorCode);
    if (topicId) {
      itemsByTopic.get(topicId)?.push(item);
    } else {
      unmappedItems.push(item);
    }
  }

  const activeTopics: ResearchTopicTabSummary[] = RESEARCH_TOPICS.map((topic) => ({
    topic,
    count: itemsByTopic.get(topic.id)?.length ?? 0,
  })).filter((entry) => entry.count > 0);
  const featuredCompanies = extractFeaturedCompanies(safeItems);

  const selectedTopicDef = filter.topic
    ? (getResearchTopicDefinition(filter.topic) ?? null)
    : null;

  if (trimmedQuery) {
    const scopePool = selectedTopicDef ? (itemsByTopic.get(selectedTopicDef.id) ?? []) : safeItems;
    const matched = scopePool.filter((item) => itemMatchesQuery(item, trimmedQuery));
    return {
      mode: 'search',
      totalCount: safeItems.length,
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
      totalCount: safeItems.length,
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
    totalCount: safeItems.length,
    activeTopics,
    featuredCompanies,
    selectedTopicDef: null,
    shelves,
    otherItems: unmappedItems,
    focusedItems: [],
  };
}
