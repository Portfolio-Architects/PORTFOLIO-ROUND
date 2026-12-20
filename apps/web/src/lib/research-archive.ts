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

export interface ResearchArchiveView {
  mode: 'shelves' | 'focused' | 'search';
  totalCount: number;
  activeTopics: ResearchTopicTabSummary[];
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
  const shelfLimit = Math.max(1, filter.shelfLimit ?? DEFAULT_RESEARCH_SHELF_LIMIT);
  const trimmedQuery = filter.query.trim();

  const itemsByTopic = new Map<ResearchTopicId, UnifiedFeedItem[]>();
  for (const topic of RESEARCH_TOPICS) {
    itemsByTopic.set(topic.id, []);
  }
  const unmappedItems: UnifiedFeedItem[] = [];

  for (const item of allItems) {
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

  const selectedTopicDef = filter.topic
    ? (getResearchTopicDefinition(filter.topic) ?? null)
    : null;

  if (trimmedQuery) {
    const scopePool = filter.topic ? (itemsByTopic.get(filter.topic) ?? []) : allItems;
    const matched = scopePool.filter((item) => itemMatchesQuery(item, trimmedQuery));
    return {
      mode: 'search',
      totalCount: allItems.length,
      activeTopics,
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
      totalCount: allItems.length,
      activeTopics,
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
    totalCount: allItems.length,
    activeTopics,
    selectedTopicDef: null,
    shelves,
    otherItems: unmappedItems,
    focusedItems: [],
  };
}
