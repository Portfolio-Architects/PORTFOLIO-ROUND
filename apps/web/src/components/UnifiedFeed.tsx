import { Fragment } from 'react';
import {
  IMPACT_DIRECTION_LABELS,
  MARKET_SCOPE_LABELS,
  THESIS_STATUS_LABELS,
  type SectorCode,
  type SectorRecord,
  type ThesisStatus,
} from '@second-order/shared';
import type {
  BriefingFeedItem,
  ColumnFeedItem,
  FeedCompanyChip,
  UnifiedFeedItem,
} from '../lib/queries/feed.js';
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

function thesisStatusColorVar(status: ThesisStatus): string {
  if (status === 'playing_out') return 'var(--semantic-benefit)';
  if (status === 'wrong') return 'var(--semantic-pressure)';
  if (status === 'revised') return 'var(--sector-cobalt)';
  return 'var(--semantic-watch)';
}

function CompanyChip({
  chip,
  enableCompanyPages,
  onSelectCompanyQuery,
}: {
  chip: FeedCompanyChip;
  enableCompanyPages: boolean;
  onSelectCompanyQuery?: (term: string) => void;
}) {
  const dirLabel = chip.impactDirection ? IMPACT_DIRECTION_LABELS[chip.impactDirection] : null;

  if (
    chip.entityType === 'listed_stock' &&
    chip.ticker &&
    (chip.market === 'US' || chip.market === 'KR')
  ) {
    const searchTerm = chip.ticker || chip.nameKo;
    const href = enableCompanyPages
      ? `/companies/${chip.market.toLowerCase()}/${encodeURIComponent(chip.ticker)}`
      : `/?q=${encodeURIComponent(searchTerm)}`;

    return (
      <a
        href={href}
        data-company-chip="listed_stock"
        onClick={(e) => {
          if (!enableCompanyPages && onSelectCompanyQuery) {
            e.preventDefault();
            onSelectCompanyQuery(searchTerm);
          }
        }}
        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1 text-xs font-semibold leading-[1.35] text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--surface-accent-soft)]"
      >
        {chip.impactDirection && (
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: directionDotVar(chip.impactDirection) }}
          />
        )}
        <span className="font-mono-num text-[11px] font-medium text-[var(--ink-muted)]">
          {chip.market === 'KR' ? 'KRX' : 'US'} {chip.ticker}
        </span>
        <span>{chip.nameKo}</span>
        {dirLabel && (
          <span className="text-[11px] font-medium text-[var(--ink-secondary)]">{dirLabel}</span>
        )}
      </a>
    );
  }

  // Contextual entity (unlisted or non-US/KR reference): explicitly non-clickable reference badge
  return (
    <span
      data-company-chip="contextual_entity"
      title="미국·한국 상장사가 아닌 비상장·해외 참고 주체입니다"
      className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--surface-recessed)] px-2.5 py-1 text-xs font-medium leading-[1.35] text-[var(--ink-secondary)]"
    >
      {chip.impactDirection && (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: directionDotVar(chip.impactDirection) }}
        />
      )}
      <span>{chip.nameKo}</span>
      <span className="text-[11px] text-[var(--ink-muted)]">비상장·해외참고</span>
      {dirLabel && <span className="text-[11px] text-[var(--ink-secondary)]">{dirLabel}</span>}
    </span>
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
  const showThesisBadge = item.thesisStatus !== 'none';
  const statusColor = thesisStatusColorVar(item.thesisStatus);

  return (
    <article
      data-feed-card="briefing"
      data-featured-card={isFeatured ? 'true' : undefined}
      data-sector-code={item.sectorCode}
      data-thesis-status={item.thesisStatus}
      className={
        isFeatured
          ? 'round-anchor-card border-t-[3px] border-t-[var(--brand-coral)] p-5 transition-colors duration-150 hover:border-[var(--border-strong)] hover:border-t-[var(--brand-coral)] sm:p-6'
          : 'rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 transition-colors duration-150 hover:border-[var(--border-strong)] sm:p-5'
      }
    >
      {/* Top Meta Line */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs leading-[1.4]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {(item.isPinned || isFeatured) && (
            <span className="rounded-full border border-[var(--accent-border)] bg-[var(--surface-accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-ink)]">
              {item.isPinned ? '고정' : '최신 리포트'}
            </span>
          )}
          {sector && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: sector.colorHex }}
              />
              {sector.displayLabel}
            </span>
          )}
          {showThesisBadge && (
            <span
              data-thesis-badge={item.thesisStatus}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)]"
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: statusColor }}
              />
              <span>{THESIS_STATUS_LABELS[item.thesisStatus]}</span>
            </span>
          )}
          <span className="text-[var(--ink-muted)]">{MARKET_SCOPE_LABELS[item.marketScope]}</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--ink-muted)]">
          <span className="font-mono-num">{formatKoreanDate(item.publishedAt)}</span>
          <span>
            약 <span className="font-mono-num">{item.readingMinutes}</span>분
          </span>
          {(item.hasTable || item.hasChart) && (
            <span className="rounded bg-[var(--surface-recessed)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)]">
              {item.hasTable && item.hasChart
                ? '비교표·그래프'
                : item.hasTable
                  ? '비교표'
                  : '그래프'}
            </span>
          )}
          {item.followupCount > 0 && (
            <span className="rounded-full bg-[var(--surface-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-ink)]">
              복기 <span className="font-mono-num">{item.followupCount}</span>건
            </span>
          )}
        </div>
      </div>

      {/* Headline + 2~3 Line Concise Summary */}
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="min-w-0 flex-1">
          <h3
            className={
              isFeatured
                ? 'break-keep text-[18.5px] font-extrabold leading-[1.38] tracking-[-0.024em] text-[var(--ink-primary)] sm:text-[21px]'
                : 'break-keep text-[16.5px] font-bold leading-[1.42] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[18px]'
            }
          >
            <a
              href={`/briefings/${item.slug}`}
              className="transition-colors duration-150 hover:text-[var(--accent-ink)]"
            >
              {item.title}
            </a>
          </h3>
          {item.excerpt && (
            <p
              className={
                isFeatured
                  ? 'mt-2.5 line-clamp-3 text-[14px] leading-[1.7] tracking-[-0.01em] text-[var(--ink-secondary)] sm:text-[14.5px]'
                  : 'mt-2 line-clamp-3 text-[13.5px] leading-[1.68] tracking-[-0.01em] text-[var(--ink-secondary)] sm:text-[14px]'
              }
            >
              {item.excerpt}
            </p>
          )}
        </div>
        {item.coverImageUrl && (
          <a href={`/briefings/${item.slug}`} className="shrink-0">
            <img
              src={item.coverImageUrl}
              alt={item.title}
              loading="lazy"
              className={
                isFeatured
                  ? 'h-32 w-full rounded-lg border border-[var(--border-hairline)] object-cover sm:h-28 sm:w-44'
                  : 'h-24 w-full rounded-lg border border-[var(--border-hairline)] object-cover sm:w-36'
              }
            />
          </a>
        )}
      </div>

      {/* Related Companies */}
      {item.companies.length > 0 && (
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
          {item.companies.map((chip) => (
            <CompanyChip
              key={chip.id}
              chip={chip}
              enableCompanyPages={enableCompanyPages}
              onSelectCompanyQuery={onSelectCompanyQuery}
            />
          ))}
        </div>
      )}

      {/* Bottom Action Row */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <a
            href={`/briefings/${item.slug}`}
            className="font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 transition-colors duration-150 hover:decoration-current"
          >
            전문 읽기
          </a>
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
      className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 transition-colors duration-150 hover:border-[var(--border-strong)] sm:p-5"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs leading-[1.4]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {item.isPinned && (
            <span className="rounded-full border border-[var(--accent-border)] bg-[var(--surface-accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-ink)]">
              대표 고정
            </span>
          )}
          <span className="font-semibold text-[var(--semantic-watch)]">에디터 칼럼</span>
          {sector && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: sector.colorHex }}
              />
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
          <h3 className="break-keep text-[16.5px] font-bold leading-[1.42] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[18px]">
            <a
              href={`/columns/${item.slug}`}
              className="transition-colors duration-150 hover:text-[var(--accent-ink)]"
            >
              {item.title}
            </a>
          </h3>
          <p className="mt-2 line-clamp-2 text-[13.5px] leading-[1.68] tracking-[-0.01em] text-[var(--ink-secondary)] sm:text-[14px]">
            {item.summary}
          </p>
        </div>
        {item.coverImageUrl && (
          <a href={`/columns/${item.slug}`} className="shrink-0">
            <img
              src={item.coverImageUrl}
              alt={item.title}
              loading="lazy"
              className="h-24 w-full rounded-lg border border-[var(--border-hairline)] object-cover sm:w-36"
            />
          </a>
        )}
      </div>

      {item.companies.length > 0 && (
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
          {item.companies.map((chip) => (
            <CompanyChip
              key={chip.id}
              chip={chip}
              enableCompanyPages={enableCompanyPages}
              onSelectCompanyQuery={onSelectCompanyQuery}
            />
          ))}
        </div>
      )}

      <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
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
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-content)] px-6 py-12 text-left"
      >
        <p className="text-sm leading-[1.7] text-[var(--ink-secondary)]">{emptyStateText}</p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 rounded-lg border border-[var(--accent-border)] bg-[var(--surface-accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:border-[var(--accent-ink)]"
          >
            필터 초기화
          </button>
        )}
      </div>
    );
  }

  return (
    <div data-testid="unified-feed-list" className="space-y-3.5">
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
