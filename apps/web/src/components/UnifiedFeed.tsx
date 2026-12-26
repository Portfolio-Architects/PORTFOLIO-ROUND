import { Fragment } from 'react';
import type { SectorCode, SectorRecord } from '@second-order/shared/client';
import type { FeedCompanyChip, UnifiedFeedItem } from '../lib/feed-filter.js';
import { AdSlotInline } from './AdSlotInline.js';
import {
  FeedCoverThumb,
  FeedDateReadingMeta,
  FeedParentBriefingRow,
  formatKoreanDate,
  GroupedCompanyList,
  isValidInlineAdConfig,
} from './FeedCompanyLinks.js';

interface UnifiedFeedProps {
  items: readonly UnifiedFeedItem[];
  sectorsByCode: Map<SectorCode, SectorRecord>;
  emptyStateText: string;
  emptySectorLabel?: string | null;
  fallbackItems?: readonly UnifiedFeedItem[];
  adConfig: {
    enabled: boolean;
    label: string;
    adsenseClient: string;
    slotFeed: string;
  };
  enableCompanyPages: boolean;
  enableMap: boolean;
  highlightLead?: boolean;
  layout?: 'list' | 'grid';
  onSelectCompanyQuery?: (term: string) => void;
  onResetFilters?: () => void;
}

const COMPANY_DIRECTION_BUCKETS = ['benefit', 'pressure', 'watch', 'other'] as const;

function selectVisibleCompanies(
  companies: readonly FeedCompanyChip[],
  maxCount: number,
): { visible: readonly FeedCompanyChip[]; hiddenCount: number } {
  if (companies.length <= maxCount) {
    return { visible: companies, hiddenCount: 0 };
  }
  const buckets: FeedCompanyChip[][] = COMPANY_DIRECTION_BUCKETS.map((dir) =>
    dir === 'other'
      ? companies.filter(
          (c) =>
            c.impactDirection !== 'benefit' &&
            c.impactDirection !== 'pressure' &&
            c.impactDirection !== 'watch',
        )
      : companies.filter((c) => c.impactDirection === dir),
  ).filter((b) => b.length > 0);

  const picked: FeedCompanyChip[] = [];
  for (let round = 0; picked.length < maxCount; round += 1) {
    let added = false;
    for (const bucket of buckets) {
      const chip = bucket[round];
      if (chip && picked.length < maxCount) {
        picked.push(chip);
        added = true;
      }
    }
    if (!added) break;
  }

  if (!picked.some((c) => c.entityType === 'contextual_entity')) {
    const contextual = companies.find((c) => c.entityType === 'contextual_entity');
    if (contextual && picked.length > 0) {
      picked[picked.length - 1] = contextual;
    }
  }

  return {
    visible: picked,
    hiddenCount: Math.max(0, companies.length - picked.length),
  };
}

function resolveGridCardClass(
  isGridLayout: boolean,
  gridSpan?: 'full',
  colSide?: 'left' | 'right',
): string {
  if (!isGridLayout || gridSpan === 'full' || !colSide) {
    return 'py-6 first:pt-5';
  }
  const sidePad = colSide === 'left' ? 'md:pr-6 lg:pr-7' : 'md:pl-6 lg:pl-7';
  return `flex h-full flex-col justify-between py-6 ${sidePad}`;
}

function FeedCard({
  item,
  sector,
  enableCompanyPages,
  enableMap,
  isFeatured = false,
  isGridLayout = false,
  gridSpan,
  colSide,
  onSelectCompanyQuery,
}: {
  item: UnifiedFeedItem;
  sector?: SectorRecord;
  enableCompanyPages: boolean;
  enableMap: boolean;
  isFeatured?: boolean;
  isGridLayout?: boolean;
  gridSpan?: 'full';
  colSide?: 'left' | 'right';
  onSelectCompanyQuery?: (term: string) => void;
}) {
  const isBriefing = item.kind === 'briefing';
  const href = isBriefing
    ? `/briefings/${encodeURIComponent(item.slug)}`
    : `/columns/${encodeURIComponent(item.slug)}`;
  const excerpt = isBriefing ? item.excerpt : item.summary;
  const isCompactGridCell = isGridLayout && gridSpan !== 'full' && Boolean(colSide);
  const { visible: visibleCompanies, hiddenCount: hiddenCompanyCount } = selectVisibleCompanies(
    item.companies,
    isCompactGridCell ? 3 : 4,
  );
  const parentBriefing = isBriefing ? item.parentBriefing : undefined;
  const followupCount = isBriefing ? (item.followupBriefingCount ?? 0) : 0;
  const mapIssueSlug = isBriefing && enableMap && item.issueSlug ? item.issueSlug : null;
  const hasContextRow = Boolean(parentBriefing || followupCount > 0 || mapIssueSlug);
  const hasBottomZone = visibleCompanies.length > 0 || hasContextRow;

  return (
    <article
      data-feed-card={item.kind}
      data-featured-card={isBriefing && isFeatured ? 'true' : undefined}
      data-sector-code={item.sectorCode}
      data-thesis-status={isBriefing ? item.thesisStatus : undefined}
      data-grid-span={gridSpan}
      data-grid-col={colSide}
      className={resolveGridCardClass(isGridLayout, gridSpan, colSide)}
    >
      <div>
        {/* Layer 1: Top Meta — 1 crisp line (Pinned/Sector left, Date · Reading time right) */}
        <div className="mb-2 flex items-baseline justify-between gap-3 text-xs leading-[1.4]">
          <div className="flex min-w-0 items-baseline gap-2">
            {item.isPinned && (
              <span className="shrink-0 text-[11px] font-bold text-[var(--ink-primary)]">
                고정
              </span>
            )}
            {!isBriefing && (
              <span className="shrink-0 font-semibold text-[var(--semantic-watch)]">에디터 칼럼</span>
            )}
            {sector && (
              <span className="truncate font-semibold text-[var(--accent-ink)]">
                {sector.displayLabel}
              </span>
            )}
          </div>

          {isBriefing ? (
            <FeedDateReadingMeta
              publishedAt={item.publishedAt}
              readingMinutes={item.readingMinutes}
            />
          ) : (
            <span className="font-mono-num shrink-0 whitespace-nowrap text-[11.5px] text-[var(--ink-muted)]">
              {formatKoreanDate(item.publishedAt)}
            </span>
          )}
        </div>

        {/* Layer 2 & 3: Balanced 2-Line Headline + Calm 2-Line Excerpt */}
        <div className="group flex flex-col gap-4 sm:flex-row">
          <div className="min-w-0 flex-1">
            <h3
              className={`font-editorial-serif text-balance break-keep line-clamp-2 font-bold leading-[1.4] tracking-[-0.026em] text-[var(--ink-primary)] ${
                isCompactGridCell ? 'text-[17.5px] sm:text-[19px]' : 'text-[18.5px] sm:text-[21px]'
              }`}
            >
              <a
                href={href}
                className="transition-colors duration-150 hover:text-[var(--accent-ink)] group-hover:text-[var(--accent-ink)]"
              >
                {item.title}
              </a>
            </h3>
            {excerpt && (
              <p className="mt-2 max-w-[66ch] line-clamp-2 text-pretty break-normal text-[13.5px] leading-[1.65] tracking-[-0.01em] text-[var(--ink-secondary)] sm:break-keep">
                {excerpt}
              </p>
            )}
          </div>
          {item.coverImageUrl && (
            <FeedCoverThumb
              href={href}
              src={item.coverImageUrl}
              alt={item.title}
              compact={isCompactGridCell}
            />
          )}
        </div>
      </div>

      {/* Layer 4: Capped Company Strip + Whisper-Quiet Contextual Footer (omitted when empty) */}
      {hasBottomZone && (
        <div className="mt-3.5">
          <GroupedCompanyList
            companies={visibleCompanies}
            hiddenCount={hiddenCompanyCount}
            enableCompanyPages={enableCompanyPages}
            compact={true}
            onSelectQuery={onSelectCompanyQuery}
          />
          {hasContextRow && (
            <div
              className={`${
                visibleCompanies.length > 0 ? 'mt-2.5 ' : ''
              }flex min-w-0 items-center justify-between gap-3 text-[11.5px]`}
            >
              {parentBriefing && (
                <div className="min-w-0 flex-1">
                  <FeedParentBriefingRow parent={parentBriefing} dataAttr="feed" />
                </div>
              )}
              {(followupCount > 0 || mapIssueSlug) && (
                <div className="flex shrink-0 items-center gap-3">
                  {followupCount > 0 && (
                    <a
                      href={`${href}#followup-logs`}
                      data-feed-followup-count={followupCount}
                      className="shrink-0 font-medium text-[var(--ink-muted)] transition-colors duration-150 hover:text-[var(--accent-ink)] hover:underline hover:underline-offset-4"
                    >
                      후속 <span className="font-mono-num">{followupCount}</span>편
                    </a>
                  )}
                  {mapIssueSlug && (
                    <a
                      href={`/map?issue=${encodeURIComponent(mapIssueSlug)}`}
                      className="shrink-0 font-medium text-[var(--ink-muted)] transition-colors duration-150 hover:text-[var(--accent-ink)] hover:underline hover:underline-offset-4"
                    >
                      연결 지도
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export function UnifiedFeed({
  items,
  sectorsByCode,
  emptyStateText,
  emptySectorLabel = null,
  fallbackItems = [],
  adConfig,
  enableCompanyPages,
  enableMap,
  highlightLead = false,
  layout = 'list',
  onSelectCompanyQuery,
  onResetFilters,
}: UnifiedFeedProps) {
  const canRenderInlineAd = isValidInlineAdConfig(adConfig);
  const isGridLayout = layout === 'grid';
  const useFullLead = isGridLayout && highlightLead && items.length >= 2;

  if (items.length === 0) {
    return (
      <div
        data-testid="feed-empty-state"
        className="border-b border-[var(--border-hairline)] py-10 text-left"
      >
        <p className="text-sm leading-[1.7] text-[var(--ink-secondary)]">
          {emptySectorLabel ? `${emptySectorLabel} 섹터는 첫 리포트를 준비 중입니다.` : emptyStateText}
        </p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 cursor-pointer rounded-lg bg-[var(--surface-recessed)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--border-hairline)]"
          >
            필터 초기화
          </button>
        )}
        {fallbackItems.length > 0 && (
          <div
            data-testid="feed-empty-fallback"
            className="mt-7 border-t border-[var(--border-hairline)] pt-5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-xs font-bold text-[var(--ink-primary)]">최근 밸류체인 리포트</h2>
              <a
                href="/research"
                className="text-xs font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current"
              >
                리서치 전체 보기
              </a>
            </div>
            <ul className="mt-2.5 divide-y divide-[var(--border-hairline)]">
              {fallbackItems.map((fb) => {
                const fbHref =
                  fb.kind === 'column'
                    ? `/columns/${encodeURIComponent(fb.slug)}`
                    : `/briefings/${encodeURIComponent(fb.slug)}`;
                return (
                  <li key={`${fb.kind}-${fb.id}`} className="py-2.5">
                    <a
                      href={fbHref}
                      className="group flex items-baseline justify-between gap-3 text-[13.5px] leading-[1.5]"
                    >
                      <span className="font-editorial-serif break-keep font-bold text-[var(--ink-primary)] transition-colors duration-150 group-hover:text-[var(--accent-ink)]">
                        {fb.title}
                      </span>
                      <span className="font-mono-num shrink-0 text-[11px] text-[var(--ink-muted)]">
                        {formatKoreanDate(fb.publishedAt)}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="unified-feed-list"
      data-feed-layout={layout}
      data-flush-top={isGridLayout ? 'true' : undefined}
      className={isGridLayout ? 'round-hairline-grid-2' : 'divide-y divide-[var(--border-hairline)]'}
    >
      {items.map((item, idx) => {
        const isFullSpan =
          (useFullLead && idx === 0) || (useFullLead && items.length === 2 && idx === 1);
        const pairIdx = useFullLead ? idx - 1 : idx;
        const colSide: 'left' | 'right' | undefined =
          isGridLayout && !isFullSpan && items.length > 1
            ? pairIdx % 2 === 0
              ? 'left'
              : 'right'
            : undefined;
        const gridSpan: 'full' | undefined = isFullSpan ? 'full' : undefined;
        const shouldRenderAd =
          canRenderInlineAd &&
          idx < items.length - 1 &&
          (isGridLayout
            ? useFullLead
              ? idx >= 2 && (idx - 2) % 4 === 0
              : (idx + 1) % 4 === 0
            : (idx + 1) % 3 === 0);

        return (
          <Fragment key={`${item.kind}-${item.id}`}>
            <FeedCard
              item={item}
              sector={sectorsByCode.get(item.sectorCode)}
              enableCompanyPages={enableCompanyPages}
              enableMap={enableMap}
              isFeatured={idx === 0 && (highlightLead || item.isPinned)}
              isGridLayout={isGridLayout}
              gridSpan={gridSpan}
              colSide={colSide}
              onSelectCompanyQuery={onSelectCompanyQuery}
            />
            {/* Non-intrusive inline ad (renders NOTHING unless enabled + valid client & slot) */}
            {shouldRenderAd && (
              <div data-grid-span={isGridLayout ? 'full' : undefined} className="py-1">
                <AdSlotInline
                  enabled={adConfig.enabled}
                  label={adConfig.label}
                  adsenseClient={adConfig.adsenseClient}
                  slotId={adConfig.slotFeed}
                />
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
