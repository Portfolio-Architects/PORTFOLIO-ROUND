import type { SectorCode, SectorRecord } from '@second-order/shared/client';
import type { UnifiedFeedItem } from '../lib/feed-filter.js';
import { FeedDateReadingMeta } from './FeedCompanyLinks.js';
import { itemExcerpt, itemHref, ResearchArchiveCard } from './ResearchArchiveCard.tsx';

export interface ResearchPerspectivesSectionProps {
  featuredPerspective: UnifiedFeedItem;
  secondaryPerspectives: readonly UnifiedFeedItem[];
  perspectiveCount: number;
  sectorsByCode: ReadonlyMap<SectorCode, SectorRecord>;
  enableCompanyPages: boolean;
  onSelectQuery: (term: string) => void;
}

export function ResearchPerspectivesSection({
  featuredPerspective: lead,
  secondaryPerspectives,
  perspectiveCount,
  sectorsByCode,
  enableCompanyPages,
  onSelectQuery,
}: ResearchPerspectivesSectionProps) {
  const leadHref = itemHref(lead);
  const leadExcerpt = itemExcerpt(lead);

  return (
    <section
      id="round-perspectives"
      data-testid="round-perspectives-section"
      aria-label="라운드의 시선"
      className="mb-10"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-ink)] pb-2.5">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h2 className="font-editorial-serif text-[19px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[21px]">
            라운드의 시선
          </h2>
          <span className="text-xs text-[var(--ink-muted)] sm:text-[13px]">
            뉴스와 숫자 너머 힘의 이동을 읽는 관점 노트
          </span>
        </div>
        <span className="text-xs font-medium text-[var(--ink-muted)]">
          <strong className="font-mono-num font-semibold text-[var(--ink-primary)]">
            {perspectiveCount}
          </strong>
          편
        </span>
      </div>

      <article
        data-research-card={lead.slug}
        data-editorial-track="perspective"
        className={`border-b border-[var(--border-hairline)] py-6 ${
          lead.coverImageUrl
            ? 'grid grid-cols-1 items-center gap-6 md:grid-cols-[1.08fr_1fr] md:gap-8'
            : 'block'
        }`}
      >
        {lead.coverImageUrl && (
          <a
            href={leadHref}
            className="block overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[#F9F8F6] transition-opacity duration-150 hover:opacity-95 dark:border-[var(--border-strong)] dark:bg-[var(--surface-recessed)]"
          >
            <img
              src={lead.coverImageUrl}
              alt={lead.title}
              width={1200}
              height={675}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              className="aspect-[16/9] w-full object-cover dark:brightness-[0.94]"
            />
          </a>
        )}
        <div className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between gap-3 text-xs leading-[1.4]">
            <span className="font-semibold text-[var(--accent-ink)]">라운드의 시선</span>
            <FeedDateReadingMeta
              publishedAt={lead.publishedAt}
              readingMinutes={lead.kind === 'briefing' ? lead.readingMinutes : undefined}
            />
          </div>
          <h3 className="font-editorial-serif break-keep text-[21px] font-bold leading-[1.35] tracking-[-0.028em] text-[var(--ink-primary)] sm:text-[24px]">
            <a
              href={leadHref}
              className="transition-colors duration-150 hover:text-[var(--accent-ink)]"
            >
              {lead.title}
            </a>
          </h3>
          {leadExcerpt && (
            <p className="mt-2.5 line-clamp-3 break-keep text-[14px] leading-[1.75] text-[var(--ink-secondary)] sm:text-[14.5px]">
              {leadExcerpt}
            </p>
          )}
          <div className="mt-4">
            <a
              href={leadHref}
              className="text-xs font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 transition-colors duration-150 hover:decoration-current"
            >
              전문 읽기
            </a>
          </div>
        </div>
      </article>

      {secondaryPerspectives.length > 0 && (
        <div className="round-hairline-grid-2" data-flush-top="true">
          {secondaryPerspectives.map((item, idx) => (
            <ResearchArchiveCard
              key={`${item.kind}:${item.id}`}
              item={item}
              sector={sectorsByCode.get(item.sectorCode)}
              shelfTopic={null}
              compact={true}
              enableCompanyPages={enableCompanyPages}
              colSide={
                secondaryPerspectives.length > 1 ? (idx % 2 === 0 ? 'left' : 'right') : undefined
              }
              onSelectQuery={onSelectQuery}
            />
          ))}
        </div>
      )}
    </section>
  );
}
