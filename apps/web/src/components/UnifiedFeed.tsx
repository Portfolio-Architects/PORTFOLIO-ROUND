import { Fragment } from 'react';
import {
  formatCompanyTickerBadge,
  IMPACT_DIRECTION_LABELS,
  type SectorCode,
  type SectorRecord,
} from '@second-order/shared/client';
import type {
  BriefingFeedItem,
  ColumnFeedItem,
  FeedCompanyChip,
  UnifiedFeedItem,
} from '../lib/feed-filter.js';
import { AdSlotInline } from './AdSlotInline.js';

interface UnifiedFeedProps {
  items: readonly UnifiedFeedItem[];
  sectorsByCode: Map<SectorCode, SectorRecord>;
  emptyStateText: string;
  adConfig: {
    enabled: boolean;
    label: string;
    adsenseClient: string;
    slotFeed: string;
  };
  enableCompanyPages: boolean;
  enableMap: boolean;
  highlightLead?: boolean;
  onSelectCompanyQuery?: (term: string) => void;
  onResetFilters?: () => void;
}

function formatKoreanDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

function directionDotVar(direction?: 'benefit' | 'pressure' | 'watch'): string {
  if (direction === 'benefit') return 'var(--semantic-benefit)';
  if (direction === 'pressure') return 'var(--semantic-pressure)';
  return 'var(--semantic-watch)';
}

const DIRECTION_ORDER: Array<'benefit' | 'pressure' | 'watch'> = ['benefit', 'pressure', 'watch'];

function CompanyInlineLink({
  chip,
  enableCompanyPages,
  onSelectCompanyQuery,
}: {
  chip: FeedCompanyChip;
  enableCompanyPages: boolean;
  onSelectCompanyQuery?: (term: string) => void;
}) {
  if (chip.entityType === 'listed_stock' && chip.ticker) {
    const searchTerm = chip.ticker || chip.nameKo;
    const href = enableCompanyPages
      ? `/companies/${chip.market.toLowerCase()}/${encodeURIComponent(chip.ticker)}`
      : `/?q=${encodeURIComponent(searchTerm)}`;
    const tickerBadge = formatCompanyTickerBadge({
      market: chip.market,
      ticker: chip.ticker,
      tvSymbol: chip.tvSymbol,
    });

    return (
      <a
        href={href}
        title={tickerBadge}
        data-company-chip="listed_stock"
        onClick={(e) => {
          if (!enableCompanyPages && onSelectCompanyQuery) {
            e.preventDefault();
            onSelectCompanyQuery(searchTerm);
          }
        }}
        className="font-medium text-[var(--ink-primary)] underline decoration-[var(--border-strong)] decoration-1 underline-offset-[3px] transition-colors duration-150 hover:text-[var(--accent-ink)] hover:decoration-[var(--accent-ink)]"
      >
        {chip.nameKo}
      </a>
    );
  }

  // Contextual entity (unlisted reference): explicitly non-clickable reference tag
  return (
    <span
      data-company-chip="contextual_entity"
      title="비상장 참고 주체입니다"
      className="text-[var(--ink-secondary)]"
    >
      {chip.nameKo}
      <span className="ml-0.5 text-[11px] text-[var(--ink-muted)]">(비상장)</span>
    </span>
  );
}

function GroupedCompanyList({
  companies,
  enableCompanyPages,
  onSelectCompanyQuery,
}: {
  companies: readonly FeedCompanyChip[];
  enableCompanyPages: boolean;
  onSelectCompanyQuery?: (term: string) => void;
}) {
  if (companies.length === 0) return null;

  const grouped: Array<{
    key: string;
    label: string;
    colorVar: string;
    items: FeedCompanyChip[];
  }> = [];

  for (const dir of DIRECTION_ORDER) {
    const matches = companies.filter((c) => c.impactDirection === dir);
    if (matches.length > 0) {
      grouped.push({
        key: dir,
        label: IMPACT_DIRECTION_LABELS[dir],
        colorVar: directionDotVar(dir),
        items: matches,
      });
    }
  }

  const ungrouped = companies.filter((c) => !c.impactDirection);
  if (ungrouped.length > 0) {
    grouped.push({
      key: 'other',
      label: '관련',
      colorVar: 'var(--ink-muted)',
      items: ungrouped,
    });
  }

  return (
    <div className="mt-3.5 flex flex-wrap items-baseline gap-x-5 gap-y-1.5 text-[12.5px] leading-[1.6]">
      {grouped.map((group) => (
        <div key={group.key} className="inline-flex flex-wrap items-baseline gap-y-0.5">
          <span
            className="mr-2 shrink-0 text-[11px] font-bold"
            style={{ color: group.colorVar }}
          >
            {group.label}
          </span>
          <span className="inline-flex flex-wrap items-baseline">
            {group.items.map((chip, idx) => (
              <Fragment key={chip.id}>
                {idx > 0 && (
                  <span aria-hidden="true" className="mr-1.5 text-[var(--ink-muted)]">
                    ,
                  </span>
                )}
                <CompanyInlineLink
                  chip={chip}
                  enableCompanyPages={enableCompanyPages}
                  onSelectCompanyQuery={onSelectCompanyQuery}
                />
              </Fragment>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

function ReportCard({
  item,
  sector,
  enableCompanyPages,
  enableMap,
  isFeatured = false,
  onSelectCompanyQuery,
}: {
  item: BriefingFeedItem;
  sector?: SectorRecord;
  enableCompanyPages: boolean;
  enableMap: boolean;
  isFeatured?: boolean;
  onSelectCompanyQuery?: (term: string) => void;
}) {
  return (
    <article
      data-feed-card="briefing"
      data-featured-card={isFeatured ? 'true' : undefined}
      data-sector-code={item.sectorCode}
      data-thesis-status={item.thesisStatus}
      className="py-6 first:pt-5"
    >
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

        <div className="flex shrink-0 items-baseline gap-1.5 text-xs text-[var(--ink-muted)]">
          <span className="font-mono-num">{formatKoreanDate(item.publishedAt)}</span>
          <span aria-hidden="true">·</span>
          <span>
            읽는 시간 <span className="font-mono-num">{item.readingMinutes}</span>분
          </span>
        </div>
      </div>

      {/* Parent Briefing Breadcrumb (Quiet single-line editorial context for linked follow-up notes) */}
      {item.parentBriefing && (
        <div
          data-feed-parent-link={item.parentBriefing.slug}
          className="mb-1.5 flex items-baseline gap-1.5 text-xs leading-[1.45] text-[var(--ink-muted)]"
        >
          <span className="shrink-0 font-medium">이전 글</span>
          <a
            href={`/briefings/${item.parentBriefing.slug}`}
            className="truncate text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 transition-colors duration-150 hover:text-[var(--accent-ink)] hover:decoration-[var(--accent-ink)]"
          >
            {item.parentBriefing.title}
          </a>
        </div>
      )}

      {/* Headline + 2~3 Line Concise Summary */}
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="min-w-0 flex-1">
          <h3 className="font-editorial-serif break-keep text-[18.5px] font-bold leading-[1.38] tracking-[-0.028em] text-[var(--ink-primary)] sm:text-[21px]">
            <a
              href={`/briefings/${item.slug}`}
              className="transition-colors duration-150 hover:text-[var(--accent-ink)]"
            >
              {item.title}
            </a>
          </h3>
          {item.excerpt && (
            <p className="mt-2.5 line-clamp-3 break-keep text-[13.5px] leading-[1.72] tracking-[-0.01em] text-[var(--ink-secondary)] sm:text-[14px]">
              {item.excerpt}
            </p>
          )}
        </div>
        {item.coverImageUrl && (
          <a href={`/briefings/${item.slug}`} className="shrink-0">
            <img
              src={item.coverImageUrl}
              alt={item.title}
              width={144}
              height={96}
              loading="lazy"
              className="h-24 w-full rounded-lg object-cover sm:w-36"
            />
          </a>
        )}
      </div>

      {/* Related Companies (Role-grouped inline editorial list) */}
      <GroupedCompanyList
        companies={item.companies}
        enableCompanyPages={enableCompanyPages}
        onSelectCompanyQuery={onSelectCompanyQuery}
      />

      {/* Quiet Editorial Action Row */}
      <div className="mt-3.5 flex flex-wrap items-baseline justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-baseline gap-4">
          <a
            href={`/briefings/${item.slug}`}
            className="font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 transition-colors duration-150 hover:decoration-current"
          >
            전문 읽기
          </a>
          {(item.followupBriefingCount ?? 0) > 0 && (
            <a
              href={`/briefings/${item.slug}#followup-logs`}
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
          <a
            href={item.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-[var(--ink-muted)] transition-colors duration-150 hover:text-[var(--ink-primary)] hover:underline"
          >
            출처: {item.sourceName}
          </a>
        )}
      </div>
    </article>
  );
}

function ColumnCard({
  item,
  sector,
  enableCompanyPages,
  onSelectCompanyQuery,
}: {
  item: ColumnFeedItem;
  sector?: SectorRecord;
  enableCompanyPages: boolean;
  onSelectCompanyQuery?: (term: string) => void;
}) {
  return (
    <article
      data-feed-card="column"
      data-sector-code={item.sectorCode}
      className="py-6 first:pt-5"
    >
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
          <h3 className="font-editorial-serif break-keep text-[18.5px] font-bold leading-[1.38] tracking-[-0.028em] text-[var(--ink-primary)] sm:text-[21px]">
            <a
              href={`/columns/${item.slug}`}
              className="transition-colors duration-150 hover:text-[var(--accent-ink)]"
            >
              {item.title}
            </a>
          </h3>
          <p className="mt-2.5 line-clamp-2 break-keep text-[13.5px] leading-[1.72] tracking-[-0.01em] text-[var(--ink-secondary)] sm:text-[14px]">
            {item.summary}
          </p>
        </div>
        {item.coverImageUrl && (
          <a href={`/columns/${item.slug}`} className="shrink-0">
            <img
              src={item.coverImageUrl}
              alt={item.title}
              width={144}
              height={96}
              loading="lazy"
              className="h-24 w-full rounded-lg object-cover sm:w-36"
            />
          </a>
        )}
      </div>

      <GroupedCompanyList
        companies={item.companies}
        enableCompanyPages={enableCompanyPages}
        onSelectCompanyQuery={onSelectCompanyQuery}
      />

      <div className="mt-3.5">
        <a
          href={`/columns/${item.slug}`}
          className="text-xs font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current"
        >
          칼럼 전문 읽기
        </a>
      </div>
    </article>
  );
}

export function UnifiedFeed({
  items,
  sectorsByCode,
  emptyStateText,
  adConfig,
  enableCompanyPages,
  enableMap,
  highlightLead = false,
  onSelectCompanyQuery,
  onResetFilters,
}: UnifiedFeedProps) {
  const canRenderInlineAd =
    adConfig.enabled &&
    /^ca-pub-\d{10,20}$/.test(adConfig.adsenseClient.trim()) &&
    /^\d{6,20}$/.test(adConfig.slotFeed.trim());

  if (items.length === 0) {
    return (
      <div
        data-testid="feed-empty-state"
        className="border-b border-[var(--border-hairline)] py-12 text-left"
      >
        <p className="text-sm leading-[1.7] text-[var(--ink-secondary)]">{emptyStateText}</p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 cursor-pointer rounded-lg bg-[var(--surface-recessed)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--border-hairline)]"
          >
            필터 초기화
          </button>
        )}
      </div>
    );
  }

  return (
    <div data-testid="unified-feed-list" className="divide-y divide-[var(--border-hairline)]">
      {items.map((item, idx) => (
        <Fragment key={`${item.kind}-${item.id}`}>
          {item.kind === 'briefing' ? (
            <ReportCard
              item={item}
              sector={sectorsByCode.get(item.sectorCode)}
              enableCompanyPages={enableCompanyPages}
              enableMap={enableMap}
              isFeatured={idx === 0 && (highlightLead || item.isPinned)}
              onSelectCompanyQuery={onSelectCompanyQuery}
            />
          ) : (
            <ColumnCard
              item={item}
              sector={sectorsByCode.get(item.sectorCode)}
              enableCompanyPages={enableCompanyPages}
              onSelectCompanyQuery={onSelectCompanyQuery}
            />
          )}
          {/* Non-intrusive inline ad every 3 items (renders NOTHING unless enabled + valid client & slot) */}
          {canRenderInlineAd && (idx + 1) % 3 === 0 && idx < items.length - 1 && (
            <div className="py-1">
              <AdSlotInline
                enabled={adConfig.enabled}
                label={adConfig.label}
                adsenseClient={adConfig.adsenseClient}
                slotId={adConfig.slotFeed}
              />
            </div>
          )}
        </Fragment>
      ))}
    </div>
  );
}
