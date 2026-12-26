import type { MouseEvent } from 'react';
import { formatCompanyTickerBadge, type ResearchTopicId } from '@second-order/shared/client';
import type { ResearchCompanyGroup } from '../lib/research-archive.js';
import { formatKoreanDate } from './FeedCompanyLinks.js';
import { buildResearchHref, itemHref } from './ResearchArchiveCard.tsx';

export interface ResearchCompanyDirectoryProps {
  companyGroups: readonly ResearchCompanyGroup[];
  enableCompanyPages: boolean;
  onTopicLinkClick: (
    event: MouseEvent<HTMLAnchorElement>,
    nextTopic: ResearchTopicId | null,
    scrollTop?: boolean,
  ) => void;
  onCompanyLinkClick: (event: MouseEvent<HTMLAnchorElement>, nextQuery: string) => void;
}

export function ResearchCompanyDirectory({
  companyGroups,
  enableCompanyPages,
  onTopicLinkClick,
  onCompanyLinkClick,
}: ResearchCompanyDirectoryProps) {
  return (
    <section data-testid="research-companies-view" className="space-y-5 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h2 className="font-editorial-serif text-[19px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[21px]">
            종목별 리서치
          </h2>
          <span className="text-xs font-medium text-[var(--ink-muted)]">
            <strong className="font-mono-num font-semibold text-[var(--ink-primary)]">
              {companyGroups.length}
            </strong>
            개 종목
          </span>
        </div>

        <a
          href={buildResearchHref(null, '')}
          onClick={(event) => onTopicLinkClick(event, null)}
          className="inline-flex min-h-[40px] items-center gap-1 rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--ink-primary)]"
        >
          <svg
            className="h-3.5 w-3.5"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M12.5 5l-5 5 5 5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>주제별 모아보기로</span>
        </a>
      </div>

      {companyGroups.length === 0 ? (
        <div className="border-y border-[var(--border-hairline)] py-14 text-left">
          <p className="text-sm leading-[1.65] text-[var(--ink-secondary)]">
            연결된 상장 종목이 아직 없습니다.
          </p>
        </div>
      ) : (
        <div className="round-hairline-grid-2">
          {companyGroups.map((group, idx) => {
            const companyPageHref = `/companies/${group.market.toLowerCase()}/${encodeURIComponent(group.ticker)}`;
            const filterHref = buildResearchHref(null, group.nameKo);
            const tickerBadge = formatCompanyTickerBadge({
              market: group.market,
              ticker: group.ticker,
              tvSymbol: group.tvSymbol,
            });
            const previewItems = group.items.slice(0, 2);
            const remainingCount = Math.max(0, group.count - previewItems.length);
            return (
              <article
                key={group.id}
                data-research-company-card={group.ticker}
                data-grid-col={
                  companyGroups.length > 1 ? (idx % 2 === 0 ? 'left' : 'right') : undefined
                }
                className="round-hairline-cell flex h-full flex-col justify-between px-2 py-5 sm:p-5 md:p-6"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <h3 className="font-editorial-serif text-[17.5px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[18.5px]">
                        <a
                          href={enableCompanyPages ? companyPageHref : filterHref}
                          onClick={
                            enableCompanyPages
                              ? undefined
                              : (event) => onCompanyLinkClick(event, group.nameKo)
                          }
                          className="transition-colors duration-150 hover:text-[var(--accent-ink)]"
                        >
                          {group.nameKo}
                        </a>
                      </h3>
                      <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                        {tickerBadge}
                      </span>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-[var(--ink-muted)]">
                      <strong className="font-mono-num font-semibold text-[var(--ink-primary)]">
                        {group.count}
                      </strong>
                      편
                    </span>
                  </div>

                  <ul className="mt-3 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                    {previewItems.map((item) => (
                      <li key={`${item.kind}:${item.id}`} className="py-2.5 first:pt-2.5 last:pb-0">
                        <a
                          href={itemHref(item)}
                          className="group flex items-start justify-between gap-3"
                        >
                          <span className="min-w-0 flex-1 text-balance break-keep line-clamp-2 text-[13.5px] font-medium leading-[1.55] text-[var(--ink-primary)] transition-colors duration-150 group-hover:text-[var(--accent-ink)]">
                            {item.title}
                          </span>
                          <span className="font-mono-num shrink-0 pt-[2px] text-[11px] leading-[1.55] text-[var(--ink-muted)]">
                            {formatKoreanDate(item.publishedAt)}
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3 text-xs">
                  {remainingCount > 0 ? (
                    <a
                      href={filterHref}
                      onClick={(event) => onCompanyLinkClick(event, group.nameKo)}
                      className="font-semibold text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 transition-colors duration-150 hover:text-[var(--ink-primary)]"
                    >
                      관련 글 {group.count}편 모두 보기
                    </a>
                  ) : (
                    <span />
                  )}
                  {enableCompanyPages && (
                    <a
                      href={companyPageHref}
                      className="inline-flex items-center gap-1 font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 transition-colors duration-150 hover:decoration-current"
                    >
                      <span>주가·RSI 차트</span>
                      <span aria-hidden="true">→</span>
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
