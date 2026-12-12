import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatCompanyTickerBadge,
  getResearchTopicForSector,
  IMPACT_DIRECTION_LABELS,
  isResearchTopicId,
  type ResearchTopicDefinition,
  type ResearchTopicId,
  type SectorCode,
  type SectorRecord,
} from '@second-order/shared/client';
import type { FeedCompanyChip, UnifiedFeedItem } from '../lib/feed-filter.js';
import { buildResearchArchiveView } from '../lib/research-archive.js';
import { AdSlotInline } from './AdSlotInline.js';

interface ResearchArchiveProps {
  initialItems: UnifiedFeedItem[];
  sectors: SectorRecord[];
  texts: {
    title: string;
    description: string;
    emptyState: string;
  };
  adConfig: {
    enabled: boolean;
    label: string;
    adsenseClient: string;
    slotFeed: string;
  };
  enableCompanyPages: boolean;
  initialTopic: ResearchTopicId | null;
  initialQuery: string;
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

function itemHref(item: UnifiedFeedItem): string {
  return item.kind === 'column' ? `/columns/${item.slug}` : `/briefings/${item.slug}`;
}

function itemExcerpt(item: UnifiedFeedItem): string {
  return item.kind === 'briefing' ? item.excerpt : item.summary;
}

const RESEARCH_DIRECTION_ORDER: Array<'benefit' | 'pressure' | 'watch'> = [
  'benefit',
  'pressure',
  'watch',
];

function ResearchCompanyInlineLink({
  chip,
  enableCompanyPages,
  onSelectQuery,
}: {
  chip: FeedCompanyChip;
  enableCompanyPages: boolean;
  onSelectQuery: (term: string) => void;
}) {
  if (chip.entityType === 'listed_stock' && chip.ticker) {
    const searchTerm = chip.ticker || chip.nameKo;
    const href = enableCompanyPages
      ? `/companies/${chip.market.toLowerCase()}/${encodeURIComponent(chip.ticker)}`
      : `/research?q=${encodeURIComponent(searchTerm)}`;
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
          if (!enableCompanyPages) {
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

function ResearchGroupedCompanies({
  companies,
  hiddenCount,
  enableCompanyPages,
  onSelectQuery,
}: {
  companies: readonly FeedCompanyChip[];
  hiddenCount: number;
  enableCompanyPages: boolean;
  onSelectQuery: (term: string) => void;
}) {
  if (companies.length === 0) return null;

  const grouped: Array<{
    key: string;
    label: string;
    colorVar: string;
    items: FeedCompanyChip[];
  }> = [];

  for (const dir of RESEARCH_DIRECTION_ORDER) {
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
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[12px] leading-[1.6]">
      {grouped.map((group) => (
        <div key={group.key} className="inline-flex flex-wrap items-baseline gap-y-0.5">
          <span
            className="mr-1.5 shrink-0 text-[11px] font-bold"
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
                <ResearchCompanyInlineLink
                  chip={chip}
                  enableCompanyPages={enableCompanyPages}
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

function ResearchCard({
  item,
  sector,
  shelfTopic,
  compact,
  enableCompanyPages,
  onSelectQuery,
}: {
  item: UnifiedFeedItem;
  sector?: SectorRecord;
  shelfTopic?: ResearchTopicDefinition | null;
  compact: boolean;
  enableCompanyPages: boolean;
  onSelectQuery: (term: string) => void;
}) {
  const href = itemHref(item);
  const excerpt = itemExcerpt(item);
  const mappedTopic = shelfTopic ?? getResearchTopicForSector(item.sectorCode);

  // In a shelf that bundles multiple sectors (e.g. 산업·에너지, 소비·바이오), show the specific
  // sub-sector label for real signal; skip redundant repetition on 1:1 shelves (경제·환율, AI·반도체).
  const showContextLabel = compact
    ? Boolean(shelfTopic && shelfTopic.sectorCodes.length > 1 && sector)
    : Boolean(mappedTopic || sector);
  const contextLabel = compact
    ? sector?.displayLabel
    : (mappedTopic?.label ?? sector?.displayLabel);

  const visibleChips = compact ? item.companies.slice(0, 3) : item.companies;
  const hiddenChipCount = Math.max(0, item.companies.length - visibleChips.length);

  return (
    <article
      data-research-card={item.slug}
      data-sector-code={item.sectorCode}
      className="flex h-full flex-col justify-between border-b border-[var(--border-hairline)] py-5"
    >
      <div>
        {/* Top Meta Line */}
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

          <div className="flex shrink-0 items-baseline gap-1.5 text-xs text-[var(--ink-muted)]">
            <span className="font-mono-num">{formatKoreanDate(item.publishedAt)}</span>
            {item.kind === 'briefing' && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  읽는 시간 <span className="font-mono-num">{item.readingMinutes}</span>분
                </span>
              </>
            )}
          </div>
        </div>

        {/* Parent Briefing Link (Quiet single-line editorial context for linked follow-up notes) */}
        {item.kind === 'briefing' && item.parentBriefing && (
          <div
            data-research-parent-link={item.parentBriefing.slug}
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

        {/* Title + Concise Excerpt + Optional Cover */}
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
            <a href={href} className="shrink-0">
              <img
                src={item.coverImageUrl}
                alt={item.title}
                width={128}
                height={80}
                loading="lazy"
                className="h-24 w-full rounded-lg object-cover sm:h-20 sm:w-32"
              />
            </a>
          )}
        </div>
      </div>

      {/* Bottom Grouped Companies & Action */}
      <div className="mt-3.5">
        <ResearchGroupedCompanies
          companies={visibleChips}
          hiddenCount={hiddenChipCount}
          enableCompanyPages={enableCompanyPages}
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
                href={`/briefings/${item.slug}#followup-logs`}
                className="font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--accent-ink)] hover:underline"
              >
                이어지는 글 <span className="font-mono-num">{item.followupBriefingCount}</span>편
              </a>
            )}
          </div>
          {!compact && item.kind === 'briefing' && item.sourceName && item.sourceUrl && (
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
      </div>
    </article>
  );
}

export function ResearchArchive({
  initialItems,
  sectors,
  texts,
  adConfig,
  enableCompanyPages,
  initialTopic,
  initialQuery,
}: ResearchArchiveProps) {
  const [selectedTopic, setSelectedTopic] = useState<ResearchTopicId | null>(initialTopic);
  const [query, setQuery] = useState<string>(initialQuery);
  const sectionRef = useRef<HTMLDivElement | null>(null);

  const sectorsByCode = useMemo(
    () => new Map<SectorCode, SectorRecord>(sectors.map((s) => [s.code, s])),
    [sectors],
  );

  // Sync URL query params (?topic=...&q=...) cleanly without full page reload
  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedTopic) params.set('topic', selectedTopic);
    if (query.trim()) params.set('q', query.trim());

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [selectedTopic, query]);

  // Keep desktop header search & mobile quick search drawer synced with archive query
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('round:search-sync', { detail: { query } }));
  }, [query]);

  useEffect(() => {
    const onExternalSearch = (ev: Event) => {
      const detail = (ev as CustomEvent<{ query?: string }>).detail;
      if (detail && typeof detail.query === 'string') {
        setQuery(detail.query);
      }
    };
    window.addEventListener('round:search-change', onExternalSearch);
    return () => window.removeEventListener('round:search-change', onExternalSearch);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const rawTopic = sp.get('topic');
      setSelectedTopic(rawTopic && isResearchTopicId(rawTopic) ? rawTopic : null);
      setQuery(sp.get('q') ?? '');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const view = useMemo(
    () =>
      buildResearchArchiveView(initialItems, {
        topic: selectedTopic,
        query,
      }),
    [initialItems, selectedTopic, query],
  );

  const canRenderInlineAd =
    adConfig.enabled &&
    /^ca-pub-\d{10,20}$/.test(adConfig.adsenseClient.trim()) &&
    /^\d{6,20}$/.test(adConfig.slotFeed.trim());

  const handleSelectTopic = (nextTopic: ResearchTopicId | null, scrollTop = false) => {
    setSelectedTopic(nextTopic);
    if (scrollTop && sectionRef.current && typeof sectionRef.current.scrollIntoView === 'function') {
      sectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleReset = () => {
    setSelectedTopic(null);
    setQuery('');
  };

  return (
    <div ref={sectionRef} data-research-section className="mx-auto w-full max-w-[1200px] min-w-0">
      {/* Page Header */}
      <header className="pb-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2.5">
          <div>
            <h1 className="font-editorial-serif text-[23px] font-bold leading-[1.3] tracking-[-0.028em] text-[var(--ink-primary)] sm:text-[28px]">
              {texts.title}
            </h1>
            {texts.description && (
              <p className="mt-1.5 max-w-[68ch] break-keep text-[13.5px] leading-[1.68] text-[var(--ink-secondary)] sm:text-[14px]">
                {texts.description}
              </p>
            )}
          </div>
          <span className="text-xs font-medium text-[var(--ink-muted)]">
            총 <strong className="font-mono-num font-semibold text-[var(--ink-primary)]">{view.totalCount}</strong>편
          </span>
        </div>

        {/* Topic Switcher Strip (Editorial underline tabs, hides empty 0-post topics automatically) */}
        <nav
          aria-label="리서치 주제 분류"
          className="mt-5 flex items-center gap-5 overflow-x-auto border-b border-[var(--border-ink)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            data-research-topic="all"
            aria-pressed={selectedTopic === null}
            onClick={() => handleSelectTopic(null)}
            className={`inline-flex shrink-0 cursor-pointer items-baseline gap-1.5 border-b-2 pb-3 text-[13px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)] ${
              selectedTopic === null
                ? 'border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]'
                : 'border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <span>주제별 모아보기</span>
            <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">{view.totalCount}</span>
          </button>

          {view.activeTopics.map(({ topic, count }) => {
            const isActive = selectedTopic === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                data-research-topic={topic.id}
                aria-pressed={isActive}
                onClick={() => handleSelectTopic(topic.id)}
                className={`inline-flex shrink-0 cursor-pointer items-baseline gap-1.5 border-b-2 pb-3 text-[13px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)] ${
                  isActive
                    ? 'border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]'
                    : 'border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span>{topic.label}</span>
                <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">{count}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Mode 1: Shelves View (Default Curated 4-Topic Library) */}
      {view.mode === 'shelves' && (
        <>
          {view.shelves.length === 0 && view.otherItems.length === 0 ? (
            <div className="border-b border-[var(--border-hairline)] py-14 text-left">
              <p className="text-sm leading-[1.65] text-[var(--ink-secondary)]">{texts.emptyState}</p>
            </div>
          ) : (
            <div className="space-y-10 pt-2">
              {view.shelves.map((shelf, idx) => (
                <Fragment key={shelf.topic.id}>
                  <section data-research-shelf={shelf.topic.id} className="space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-ink)] pb-2.5">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <h2 className="font-editorial-serif text-[18px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[19px]">
                          {shelf.topic.label}
                        </h2>
                        <span className="text-xs text-[var(--ink-muted)] sm:text-[13px]">
                          {shelf.topic.description}
                        </span>
                      </div>
                      <button
                        type="button"
                        data-shelf-more={shelf.topic.id}
                        onClick={() => handleSelectTopic(shelf.topic.id, true)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:underline"
                      >
                        <span>
                          전체 <span className="font-mono-num">{shelf.totalCount}</span>편
                        </span>
                        <svg
                          className="h-3.5 w-3.5"
                          viewBox="0 0 20 20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          aria-hidden="true"
                        >
                          <path
                            d="M7.5 5l5 5-5 5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
                      {shelf.items.map((item) => (
                        <ResearchCard
                          key={`${item.kind}:${item.id}`}
                          item={item}
                          sector={sectorsByCode.get(item.sectorCode)}
                          shelfTopic={shelf.topic}
                          compact={true}
                          enableCompanyPages={enableCompanyPages}
                          onSelectQuery={(term) => setQuery(term)}
                        />
                      ))}
                    </div>
                  </section>

                  {idx === 1 && view.shelves.length >= 2 && canRenderInlineAd && (
                    <AdSlotInline
                      enabled={adConfig.enabled}
                      label={adConfig.label}
                      adsenseClient={adConfig.adsenseClient}
                      slotId={adConfig.slotFeed}
                    />
                  )}
                </Fragment>
              ))}

              {view.otherItems.length > 0 && (
                <section data-research-shelf="other" className="space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-ink)] pb-2.5">
                    <h2 className="font-editorial-serif text-[18px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[19px]">
                      기타
                    </h2>
                    <span className="text-xs text-[var(--ink-muted)]">
                      <span className="font-mono-num">{view.otherItems.length}</span>편
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
                    {view.otherItems.map((item) => (
                      <ResearchCard
                        key={`${item.kind}:${item.id}`}
                        item={item}
                        sector={sectorsByCode.get(item.sectorCode)}
                        shelfTopic={null}
                        compact={true}
                        enableCompanyPages={enableCompanyPages}
                        onSelectQuery={(term) => setQuery(term)}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}

      {/* Mode 2 & 3: Focused Topic View or Live Search Results */}
      {view.mode !== 'shelves' && (
        <section data-research-focused={selectedTopic ?? 'search'} className="space-y-5 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              {view.selectedTopicDef ? (
                <>
                  <h2 className="font-editorial-serif text-[19px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[21px]">
                    {view.selectedTopicDef.label}
                  </h2>
                  {query.trim() ? (
                    <span className="text-xs font-medium text-[var(--ink-secondary)] sm:text-[13px]">
                      &ldquo;{query.trim()}&rdquo; 검색
                    </span>
                  ) : (
                    <span className="text-xs text-[var(--ink-muted)] sm:text-[13px]">
                      {view.selectedTopicDef.description}
                    </span>
                  )}
                </>
              ) : (
                <h2 className="font-editorial-serif text-[18px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[20px]">
                  &ldquo;{query.trim()}&rdquo; 검색 결과
                </h2>
              )}
              <span className="text-xs font-medium text-[var(--ink-muted)]">
                <strong
                  data-testid="research-visible-count"
                  className="font-mono-num font-semibold text-[var(--ink-primary)]"
                >
                  {view.focusedItems.length}
                </strong>
                편
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              {query.trim() && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="font-semibold text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--ink-primary)] hover:underline"
                >
                  검색어 지우기 ×
                </button>
              )}
              {selectedTopic && (
                <button
                  type="button"
                  onClick={() => handleSelectTopic(null)}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:underline"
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
                </button>
              )}
            </div>
          </div>

          {view.focusedItems.length === 0 ? (
            <div className="border-y border-[var(--border-hairline)] py-14 text-left">
              <p className="text-sm leading-[1.65] text-[var(--ink-secondary)]">{texts.emptyState}</p>
              <button
                type="button"
                onClick={handleReset}
                className="mt-4 inline-flex items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-content)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--ink-primary)]"
              >
                주제별 모아보기로 돌아가기
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              {view.focusedItems.map((item, idx) => (
                <Fragment key={`${item.kind}:${item.id}`}>
                  <ResearchCard
                    item={item}
                    sector={sectorsByCode.get(item.sectorCode)}
                    shelfTopic={null}
                    compact={false}
                    enableCompanyPages={enableCompanyPages}
                    onSelectQuery={(term) => setQuery(term)}
                  />
                  {canRenderInlineAd && (idx + 1) % 4 === 0 && idx < view.focusedItems.length - 1 && (
                    <div className="md:col-span-2">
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
          )}
        </section>
      )}
    </div>
  );
}
