import {
  getResearchTopicForSector,
  resolveEditorialTrack,
  type ResearchTopicDefinition,
  type ResearchTopicId,
  type SectorRecord,
} from '@second-order/shared/client';
import type { UnifiedFeedItem } from '../lib/feed-filter.js';
import type { ResearchArchiveViewMode } from '../lib/research-archive.js';
import {
  FeedCoverThumb,
  FeedDateReadingMeta,
  FeedParentBriefingRow,
  FeedSourceLink,
  GroupedCompanyList,
} from './FeedCompanyLinks.js';

export function itemHref(item: UnifiedFeedItem): string {
  const encoded = encodeURIComponent(item.slug);
  return item.kind === 'column' ? `/columns/${encoded}` : `/briefings/${encoded}`;
}

export function buildResearchHref(
  topic: ResearchTopicId | null,
  rawQuery: string,
  viewMode: ResearchArchiveViewMode = 'topics',
): string {
  const params = new URLSearchParams();
  const trimmed = typeof rawQuery === 'string' ? rawQuery.trim() : '';
  if (viewMode === 'companies' && !topic && !trimmed) {
    params.set('view', 'companies');
  } else {
    if (topic) params.set('topic', topic);
    if (trimmed) params.set('q', trimmed);
  }
  const qs = params.toString();
  return qs ? `/research?${qs}` : '/research';
}

export function itemExcerpt(item: UnifiedFeedItem): string {
  return item.kind === 'briefing' ? item.excerpt : item.summary;
}

export interface ResearchArchiveCardProps {
  item: UnifiedFeedItem;
  sector?: SectorRecord;
  shelfTopic?: ResearchTopicDefinition | null;
  compact: boolean;
  enableCompanyPages: boolean;
  colSide?: 'left' | 'right';
  onSelectQuery: (term: string) => void;
}

export function ResearchArchiveCard({
  item,
  sector,
  shelfTopic,
  compact,
  enableCompanyPages,
  colSide,
  onSelectQuery,
}: ResearchArchiveCardProps) {
  const href = itemHref(item);
  const excerpt = itemExcerpt(item);
  const isPerspective =
    item.kind === 'briefing' &&
    resolveEditorialTrack(item.editorialTrack, item.sectorCode) === 'perspective';
  const mappedTopic = shelfTopic ?? getResearchTopicForSector(item.sectorCode);

  // In a shelf that bundles multiple sectors (e.g. 산업·에너지, 소비·바이오), show the specific
  // sub-sector label for real signal; skip redundant repetition on 1:1 shelves (경제·환율, AI·반도체).
  const showContextLabel = isPerspective
    ? true
    : compact
      ? Boolean(shelfTopic && shelfTopic.sectorCodes.length > 1 && sector)
      : Boolean(mappedTopic || sector);
  const contextLabel = isPerspective
    ? '라운드의 시선'
    : compact
      ? sector?.displayLabel
      : (mappedTopic?.label ?? sector?.displayLabel);

  const visibleChips = compact ? item.companies.slice(0, 3) : item.companies;
  const hiddenChipCount = Math.max(0, item.companies.length - visibleChips.length);

  return (
    <article
      data-research-card={item.slug}
      data-sector-code={item.sectorCode}
      data-grid-col={colSide}
      className="round-hairline-cell flex h-full flex-col justify-between px-2 py-5 sm:p-5 md:p-6"
    >
      <div>
        <div className="mb-2 flex items-baseline justify-between gap-3 text-xs leading-[1.4]">
          <div className="flex min-w-0 items-baseline gap-2">
            {item.isPinned && (
              <span className="shrink-0 text-[11px] font-bold text-[var(--ink-primary)]">고정</span>
            )}
            {showContextLabel && contextLabel && (
              <span className="truncate font-semibold text-[var(--accent-ink)]">
                {contextLabel}
              </span>
            )}
            {item.kind === 'briefing' && item.parentBriefing && (
              <span className="shrink-0 font-medium text-[var(--ink-secondary)]">
                이어지는 글
              </span>
            )}
          </div>

          <FeedDateReadingMeta
            publishedAt={item.publishedAt}
            readingMinutes={item.kind === 'briefing' ? item.readingMinutes : undefined}
          />
        </div>

        {item.kind === 'briefing' && item.parentBriefing && (
          <FeedParentBriefingRow parent={item.parentBriefing} dataAttr="research" />
        )}

        <div className="flex flex-col gap-3.5 sm:flex-row">
          <div className="min-w-0 flex-1">
            <h3 className="font-editorial-serif break-keep text-[17.5px] font-bold leading-[1.4] tracking-[-0.026em] text-[var(--ink-primary)] sm:text-[19px]">
              <a
                href={href}
                className="transition-colors duration-150 hover:text-[var(--accent-ink)]"
              >
                {item.title}
              </a>
            </h3>
            {excerpt && (
              <p
                className={`mt-2 break-keep text-[13.5px] leading-[1.7] tracking-[-0.01em] text-[var(--ink-secondary)] sm:text-[14px] ${
                  compact ? 'line-clamp-2' : 'line-clamp-3'
                }`}
              >
                {excerpt}
              </p>
            )}
          </div>

          {item.coverImageUrl && (
            <FeedCoverThumb href={href} src={item.coverImageUrl} alt={item.title} compact />
          )}
        </div>
      </div>

      <div className="mt-3.5">
        <GroupedCompanyList
          companies={visibleChips}
          hiddenCount={hiddenChipCount}
          enableCompanyPages={enableCompanyPages}
          fallbackPath="/research"
          compact
          onSelectQuery={onSelectQuery}
        />

        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-baseline gap-3.5">
            <a
              href={href}
              className="font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 transition-colors duration-150 hover:decoration-current"
            >
              전문 읽기
            </a>
            {item.kind === 'briefing' && (item.followupBriefingCount ?? 0) > 0 && (
              <a
                href={`${href}#followup-logs`}
                className="font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--accent-ink)] hover:underline"
              >
                이어지는 글 <span className="font-mono-num">{item.followupBriefingCount}</span>편
              </a>
            )}
          </div>
          {!compact && item.kind === 'briefing' && item.sourceName && item.sourceUrl && (
            <FeedSourceLink sourceName={item.sourceName} sourceUrl={item.sourceUrl} />
          )}
        </div>
      </div>
    </article>
  );
}
