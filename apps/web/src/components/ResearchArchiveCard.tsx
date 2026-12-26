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
  const contextLabel = isPerspective
    ? '라운드의 시선'
    : (sector?.displayLabel ?? mappedTopic?.label);

  const visibleChips = item.companies.slice(0, 3);
  const hiddenChipCount = Math.max(0, item.companies.length - visibleChips.length);
  const parentBriefing = item.kind === 'briefing' ? (item.parentBriefing ?? null) : null;
  const followupBriefingCount =
    item.kind === 'briefing' ? (item.followupBriefingCount ?? 0) : 0;
  const hasRelationRow = Boolean(parentBriefing || followupBriefingCount > 0);
  const hasBottomZone = visibleChips.length > 0 || hasRelationRow;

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
            {contextLabel && (
              <span className="truncate font-semibold text-[var(--accent-ink)]">
                {contextLabel}
              </span>
            )}
          </div>

          <FeedDateReadingMeta
            publishedAt={item.publishedAt}
            readingMinutes={item.kind === 'briefing' ? item.readingMinutes : undefined}
          />
        </div>

        <div className="flex flex-col gap-3.5 sm:flex-row">
          <div className="min-w-0 flex-1">
            <h3 className="font-editorial-serif text-balance break-keep line-clamp-2 text-[17px] font-bold leading-[1.42] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[18.5px]">
              <a
                href={href}
                className="transition-colors duration-150 hover:text-[var(--accent-ink)]"
              >
                {item.title}
              </a>
            </h3>
            {excerpt && (
              <p className="mt-2 line-clamp-2 text-pretty break-normal text-[13.5px] leading-[1.65] tracking-[-0.01em] text-[var(--ink-secondary)] sm:break-keep">
                {excerpt}
              </p>
            )}
          </div>

          {item.coverImageUrl && (
            <FeedCoverThumb href={href} src={item.coverImageUrl} alt={item.title} compact />
          )}
        </div>
      </div>

      {hasBottomZone && (
        <div className="mt-3.5">
          <GroupedCompanyList
            companies={visibleChips}
            hiddenCount={hiddenChipCount}
            enableCompanyPages={enableCompanyPages}
            fallbackPath="/research"
            compact
            onSelectQuery={onSelectQuery}
          />

          {hasRelationRow && (
            <div className="mt-2.5 flex min-w-0 items-center justify-between gap-3 text-[11.5px]">
              {parentBriefing && (
                <FeedParentBriefingRow parent={parentBriefing} dataAttr="research" />
              )}
              {followupBriefingCount > 0 && (
                <a
                  href={`${href}#followup-logs`}
                  className="shrink-0 font-medium text-[var(--ink-muted)] transition-colors duration-150 hover:text-[var(--accent-ink)] hover:underline hover:underline-offset-4"
                >
                  후속 <span className="font-mono-num">{followupBriefingCount}</span>편
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
