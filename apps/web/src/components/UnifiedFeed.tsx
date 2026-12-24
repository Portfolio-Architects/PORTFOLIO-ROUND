import { Fragment } from 'react';
import type { SectorCode, SectorRecord } from '@second-order/shared/client';
import type {
  BriefingFeedItem,
  ColumnFeedItem,
  UnifiedFeedItem,
} from '../lib/feed-filter.js';
import { AdSlotInline } from './AdSlotInline.js';
import {
  FeedCoverThumb,
  FeedDateReadingMeta,
  FeedParentBriefingRow,
  FeedSourceLink,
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

function ReportCard({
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
  item: BriefingFeedItem;
  sector?: SectorRecord;
  enableCompanyPages: boolean;
  enableMap: boolean;
  isFeatured?: boolean;
  isGridLayout?: boolean;
  gridSpan?: 'full';
  colSide?: 'left' | 'right';
  onSelectCompanyQuery?: (term: string) => void;
}) {
  const briefingHref = `/briefings/${encodeURIComponent(item.slug)}`;
  const isCompactGridCell = isGridLayout && gridSpan !== 'full' && Boolean(colSide);
  return (
    <article
      data-feed-card="briefing"
      data-featured-card={isFeatured ? 'true' : undefined}
      data-sector-code={item.sectorCode}
      data-thesis-status={item.thesisStatus}
      data-grid-span={gridSpan}
      data-grid-col={colSide}
      className={resolveGridCardClass(isGridLayout, gridSpan, colSide)}
    >
      <div>
      {/* Top Meta Line: Sector (left) + Published Date (right) */}
      <div className="mb-2.5 flex items-baseline justify-between gap-3 text-xs leading-[1.4]">
        <div className="flex min-w-0 items-baseline gap-2.5">
          {item.isPinned && (
            <span className="shrink-0 text-[11px] font-bold text-[var(--ink-primary)]">
              고정
            </span>
          )}
          {sector && (
            <span className="truncate font-semibold text-[var(--accent-ink)]">
              {sector.displayLabel}
            </span>
          )}
          {item.parentBriefing && (
            <>
              <span aria-hidden="true" className="text-[var(--border-strong)]">
                ·
              </span>
              <span className="shrink-0 font-medium text-[var(--ink-secondary)]">
                이어지는 글
              </span>
            </>
          )}
        </div>

        <FeedDateReadingMeta publishedAt={item.publishedAt} readingMinutes={item.readingMinutes} />
      </div>

      {/* Parent Briefing Breadcrumb (Quiet single-line editorial context for linked follow-up notes) */}
      {item.parentBriefing && <FeedParentBriefingRow parent={item.parentBriefing} dataAttr="feed" />}

      {/* Headline + 2~3 Line Concise Summary */}
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="min-w-0 flex-1">
          <h3
            className={`font-editorial-serif break-keep font-bold leading-[1.38] tracking-[-0.028em] text-[var(--ink-primary)] ${
              isCompactGridCell ? 'text-[18px] sm:text-[19.5px]' : 'text-[18.5px] sm:text-[21px]'
            }`}
          >
            <a
              href={briefingHref}
              className="transition-colors duration-150 hover:text-[var(--accent-ink)]"
            >
              {item.title}
            </a>
          </h3>
          {item.excerpt && (
            <p className="mt-2.5 max-w-[72ch] line-clamp-3 break-keep text-[13.5px] leading-[1.72] tracking-[-0.01em] text-[var(--ink-secondary)] sm:text-[14px]">
              {item.excerpt}
            </p>
          )}
        </div>
        {item.coverImageUrl && (
          <FeedCoverThumb
            href={briefingHref}
            src={item.coverImageUrl}
            alt={item.title}
            compact={isCompactGridCell}
          />
        )}
      </div>
      </div>

      <div className={isCompactGridCell ? 'mt-3.5' : undefined}>
      {/* Related Companies (Role-grouped inline editorial list) */}
      <GroupedCompanyList
        companies={item.companies}
        enableCompanyPages={enableCompanyPages}
        compact={isCompactGridCell}
        onSelectQuery={onSelectCompanyQuery}
      />

      {/* Quiet Editorial Action Row */}
      <div className="mt-3.5 flex flex-wrap items-baseline justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-baseline gap-4">
          <a
            href={briefingHref}
            className="font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 transition-colors duration-150 hover:decoration-current"
          >
            전문 읽기
          </a>
          {(item.followupBriefingCount ?? 0) > 0 && (
            <a
              href={`${briefingHref}#followup-logs`}
              data-feed-followup-count={item.followupBriefingCount}
              className="font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--accent-ink)] hover:underline"
            >
              이어지는 글 <span className="font-mono-num">{item.followupBriefingCount}</span>편
            </a>
          )}
          {enableMap && item.issueSlug && (
            <a
              href={`/map?issue=${encodeURIComponent(item.issueSlug)}`}
              className="font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--ink-primary)] hover:underline"
            >
              연결 지도 열기
            </a>
          )}
        </div>
        {item.sourceName && item.sourceUrl && (
          <FeedSourceLink sourceName={item.sourceName} sourceUrl={item.sourceUrl} />
        )}
      </div>
      </div>
    </article>
  );
}

function ColumnCard({
  item,
  sector,
  enableCompanyPages,
  isGridLayout = false,
  gridSpan,
  colSide,
  onSelectCompanyQuery,
}: {
  item: ColumnFeedItem;
  sector?: SectorRecord;
  enableCompanyPages: boolean;
  isGridLayout?: boolean;
  gridSpan?: 'full';
  colSide?: 'left' | 'right';
  onSelectCompanyQuery?: (term: string) => void;
}) {
  const columnHref = `/columns/${encodeURIComponent(item.slug)}`;
  const isCompactGridCell = isGridLayout && gridSpan !== 'full' && Boolean(colSide);
  return (
    <article
      data-feed-card="column"
      data-sector-code={item.sectorCode}
      data-grid-span={gridSpan}
      data-grid-col={colSide}
      className={resolveGridCardClass(isGridLayout, gridSpan, colSide)}
    >
      <div>
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs leading-[1.4]">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          {item.isPinned && (
            <span className="text-[11px] font-bold text-[var(--ink-primary)]">
              고정
            </span>
          )}
          <span className="font-semibold text-[var(--semantic-watch)]">에디터 칼럼</span>
          {sector && (
            <span className="font-semibold text-[var(--accent-ink)]">
              {sector.displayLabel}
            </span>
          )}
        </div>
        <span className="font-mono-num text-xs text-[var(--ink-muted)]">
          {formatKoreanDate(item.publishedAt)}
        </span>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="min-w-0 flex-1">
          <h3
            className={`font-editorial-serif break-keep font-bold leading-[1.38] tracking-[-0.028em] text-[var(--ink-primary)] ${
              isCompactGridCell ? 'text-[18px] sm:text-[19.5px]' : 'text-[18.5px] sm:text-[21px]'
            }`}
          >
            <a
              href={columnHref}
              className="transition-colors duration-150 hover:text-[var(--accent-ink)]"
            >
              {item.title}
            </a>
          </h3>
          <p className="mt-2.5 max-w-[72ch] line-clamp-2 break-keep text-[13.5px] leading-[1.72] tracking-[-0.01em] text-[var(--ink-secondary)] sm:text-[14px]">
            {item.summary}
          </p>
        </div>
        {item.coverImageUrl && (
          <FeedCoverThumb
            href={columnHref}
            src={item.coverImageUrl}
            alt={item.title}
            compact={isCompactGridCell}
          />
        )}
      </div>
      </div>

      <div className={isCompactGridCell ? 'mt-3.5' : undefined}>
      <GroupedCompanyList
        companies={item.companies}
        enableCompanyPages={enableCompanyPages}
        compact={isCompactGridCell}
        onSelectQuery={onSelectCompanyQuery}
      />

      <div className="mt-3.5">
        <a
          href={columnHref}
          className="text-xs font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current"
        >
          칼럼 전문 읽기
        </a>
      </div>
      </div>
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
            {item.kind === 'briefing' ? (
              <ReportCard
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
            ) : (
              <ColumnCard
                item={item}
                sector={sectorsByCode.get(item.sectorCode)}
                enableCompanyPages={enableCompanyPages}
                isGridLayout={isGridLayout}
                gridSpan={gridSpan}
                colSide={colSide}
                onSelectCompanyQuery={onSelectCompanyQuery}
              />
            )}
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
