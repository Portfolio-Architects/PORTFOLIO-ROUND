import { Fragment, useEffect } from 'react';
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
    <div className="flex shrink-0 items-baseline gap-1.5 text-xs text-[var(--ink-muted)]">
      <span className="font-mono-num">{formatKoreanDate(publishedAt)}</span>
      {readingMinutes !== undefined && (
        <>
          <span aria-hidden="true">·</span>
          <span>
            읽는 시간 <span className="font-mono-num">{readingMinutes}</span>분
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
      className="mb-1.5 flex items-baseline gap-1.5 text-xs leading-[1.45] text-[var(--ink-muted)]"
    >
      <span className="shrink-0 font-medium">이전 글</span>
      <a
        href={`/briefings/${encodeURIComponent(parent.slug)}`}
        className="truncate text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 transition-colors duration-150 hover:text-[var(--accent-ink)] hover:decoration-[var(--accent-ink)]"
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
  onSelectQuery,
}: {
  chip: FeedCompanyChip;
  enableCompanyPages: boolean;
  fallbackPath?: string;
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
        className="font-medium text-[var(--ink-primary)] underline decoration-[var(--border-strong)] decoration-1 underline-offset-[3px] transition-colors duration-150 hover:text-[var(--accent-ink)] hover:decoration-[var(--accent-ink)]"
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
      <span className="ml-0.5 text-[11px] text-[var(--ink-muted)]">(비상장)</span>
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
      className={
        compact
          ? 'flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[12px] leading-[1.6]'
          : 'mt-3.5 flex flex-wrap items-baseline gap-x-5 gap-y-1.5 text-[12.5px] leading-[1.6]'
      }
    >
      {grouped.map((group) => (
        <div key={group.key} className="inline-flex flex-wrap items-baseline gap-y-0.5">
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
                  fallbackPath={fallbackPath}
                  onSelectQuery={onSelectQuery}
                />
              </Fragment>
            ))}
          </span>
        </div>
      ))}
      {hiddenCount > 0 && (
        <span className="text-[11px] font-medium text-[var(--ink-muted)]">+{hiddenCount}</span>
      )}
    </div>
  );
}
