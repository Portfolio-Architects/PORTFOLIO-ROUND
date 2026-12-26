import { useEffect } from 'react';
import { formatCompanyTickerBadge, IMPACT_DIRECTION_LABELS } from '@second-order/shared/client';
import type { FeedCompanyChip } from '../lib/feed-filter.js';

const DIRECTION_ORDER: Array<'benefit' | 'pressure' | 'watch'> = ['benefit', 'pressure', 'watch'];

export function useSearchSyncBridge(query: string, setQuery: (next: string) => void): void {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('round:search-sync', { detail: { query } }));
  }, [query]);

  useEffect(() => {
    const onExternalSearch = (ev: Event) => {
      const detail = (ev as CustomEvent<{ query?: string }>).detail;
      if (detail && typeof detail.query === 'string') {
        setQuery(detail.query.slice(0, 120));
      }
    };
    window.addEventListener('round:search-change', onExternalSearch);
    return () => window.removeEventListener('round:search-change', onExternalSearch);
  }, [setQuery]);
}

export function formatKoreanDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

export function isValidInlineAdConfig(adConfig: {
  enabled: boolean;
  adsenseClient: string;
  slotFeed: string;
}): boolean {
  return (
    adConfig.enabled &&
    /^ca-pub-\d{10,20}$/.test(adConfig.adsenseClient.trim()) &&
    /^\d{6,20}$/.test(adConfig.slotFeed.trim())
  );
}

export function FeedDateReadingMeta({
  publishedAt,
  readingMinutes,
}: {
  publishedAt: string;
  readingMinutes?: number;
}) {
  return (
    <div className="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap text-[11.5px] text-[var(--ink-muted)]">
      <span className="font-mono-num">{formatKoreanDate(publishedAt)}</span>
      {readingMinutes !== undefined && (
        <>
          <span aria-hidden="true">·</span>
          <span aria-label={`읽는 시간 ${readingMinutes}분`}>
            <span className="font-mono-num">{readingMinutes}</span>분
          </span>
        </>
      )}
    </div>
  );
}

export function FeedParentBriefingRow({
  parent,
  dataAttr,
}: {
  parent: { slug: string; title: string };
  dataAttr: 'feed' | 'research';
}) {
  return (
    <div
      {...(dataAttr === 'feed'
        ? { 'data-feed-parent-link': parent.slug }
        : { 'data-research-parent-link': parent.slug })}
      className="flex min-w-0 items-center gap-1.5 text-[11.5px] leading-[1.4] text-[var(--ink-muted)]"
    >
      <span aria-hidden="true" className="shrink-0 text-[var(--border-ink)]">
        ↳
      </span>
      <span className="shrink-0 font-medium">후속</span>
      <a
        href={`/briefings/${encodeURIComponent(parent.slug)}`}
        title={parent.title}
        className="min-w-0 truncate text-[var(--ink-muted)] transition-colors duration-150 hover:text-[var(--accent-ink)] hover:underline hover:underline-offset-4 focus-visible:text-[var(--accent-ink)] focus-visible:underline focus-visible:underline-offset-4"
      >
        {parent.title}
      </a>
    </div>
  );
}

export function FeedCoverThumb({
  href,
  src,
  alt,
  compact = false,
}: {
  href: string;
  src: string;
  alt: string;
  compact?: boolean;
}) {
  return (
    <a href={href} className="block shrink-0 sm:self-start">
      <img
        src={src}
        alt={alt}
        width={compact ? 144 : 160}
        height={compact ? 81 : 90}
        loading="lazy"
        decoding="async"
        className={
          compact
            ? 'aspect-[16/9] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[#F9F8F6] object-cover dark:border-[var(--border-strong)] dark:bg-[var(--surface-recessed)] sm:h-[81px] sm:w-[144px]'
            : 'aspect-[16/9] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[#F9F8F6] object-cover dark:border-[var(--border-strong)] dark:bg-[var(--surface-recessed)] sm:h-[90px] sm:w-[160px]'
        }
      />
    </a>
  );
}

export function FeedSourceLink({
  sourceName,
  sourceUrl,
}: {
  sourceName: string;
  sourceUrl: string;
}) {
  return (
    <a
      href={sourceUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="text-[11px] text-[var(--ink-muted)] transition-colors duration-150 hover:text-[var(--ink-primary)] hover:underline"
    >
      출처: {sourceName}
    </a>
  );
}

export function directionDotVar(direction?: 'benefit' | 'pressure' | 'watch'): string {
  if (direction === 'benefit') return 'var(--semantic-benefit)';
  if (direction === 'pressure') return 'var(--semantic-pressure)';
  return 'var(--semantic-watch)';
}

export function CompanyInlineLink({
  chip,
  enableCompanyPages,
  fallbackPath = '/',
  compact = false,
  onSelectQuery,
}: {
  chip: FeedCompanyChip;
  enableCompanyPages: boolean;
  fallbackPath?: string;
  compact?: boolean;
  onSelectQuery?: (term: string) => void;
}) {
  if (chip.entityType === 'listed_stock' && chip.ticker) {
    const searchTerm = chip.ticker || chip.nameKo;
    const href = enableCompanyPages
      ? `/companies/${chip.market.toLowerCase()}/${encodeURIComponent(chip.ticker)}`
      : `${fallbackPath}?q=${encodeURIComponent(searchTerm)}`;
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
          if (!enableCompanyPages && onSelectQuery) {
            e.preventDefault();
            onSelectQuery(searchTerm);
          }
        }}
        className="font-medium text-[var(--ink-primary)] underline decoration-[var(--border-hairline)] decoration-1 underline-offset-[3px] transition-colors duration-150 hover:text-[var(--accent-ink)] hover:decoration-[var(--accent-ink)] focus-visible:text-[var(--accent-ink)] focus-visible:decoration-[var(--accent-ink)]"
      >
        {chip.nameKo}
      </a>
    );
  }

  return (
    <span
      data-company-chip="contextual_entity"
      title="비상장 참고 주체입니다"
      className="text-[var(--ink-secondary)]"
    >
      {chip.nameKo}
      {!compact && <span className="ml-0.5 text-[11px] text-[var(--ink-muted)]">(비상장)</span>}
    </span>
  );
}

export function GroupedCompanyList({
  companies,
  enableCompanyPages,
  fallbackPath = '/',
  hiddenCount = 0,
  compact = false,
  onSelectQuery,
}: {
  companies: readonly FeedCompanyChip[];
  enableCompanyPages: boolean;
  fallbackPath?: string;
  hiddenCount?: number;
  compact?: boolean;
  onSelectQuery?: (term: string) => void;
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
    <div
      data-company-list="1"
      className={
        compact
          ? 'flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[12px] leading-[1.6]'
          : 'mt-3.5 flex flex-wrap items-baseline gap-x-5 gap-y-1.5 text-[12.5px] leading-[1.6]'
      }
    >
      {grouped.map((group) => {
        const [firstChip, ...restChips] = group.items;
        if (!firstChip) return null;
        return (
          <div key={group.key} className="inline-flex flex-wrap items-baseline gap-x-1 gap-y-0.5">
            <span className="inline-flex shrink-0 items-baseline whitespace-nowrap">
              <span
                className={
                  compact
                    ? 'mr-1.5 shrink-0 text-[11px] font-bold'
                    : 'mr-2 shrink-0 text-[11px] font-bold'
                }
                style={{ color: group.colorVar }}
              >
                {group.label}
              </span>
              <CompanyInlineLink
                chip={firstChip}
                enableCompanyPages={enableCompanyPages}
                fallbackPath={fallbackPath}
                compact={compact}
                onSelectQuery={onSelectQuery}
              />
              {restChips.length > 0 && (
                <span aria-hidden="true" className="text-[var(--ink-muted)]">,</span>
              )}
            </span>
            {restChips.map((chip, idx) => (
              <span key={chip.id} className="inline-flex items-baseline whitespace-nowrap">
                <CompanyInlineLink
                  chip={chip}
                  enableCompanyPages={enableCompanyPages}
                  fallbackPath={fallbackPath}
                  compact={compact}
                  onSelectQuery={onSelectQuery}
                />
                {idx < restChips.length - 1 && (
                  <span aria-hidden="true" className="text-[var(--ink-muted)]">,</span>
                )}
              </span>
            ))}
          </div>
        );
      })}
      {hiddenCount > 0 && (
        <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-[var(--ink-muted)]">
          +{hiddenCount}
        </span>
      )}
    </div>
  );
}
