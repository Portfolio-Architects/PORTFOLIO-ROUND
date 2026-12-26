import { Fragment, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import {
  formatCompanyTickerBadge,
  isResearchTopicId,
  type ResearchTopicId,
  type SectorCode,
  type SectorRecord,
} from '@second-order/shared/client';
import type { UnifiedFeedItem } from '../lib/feed-filter.js';
import {
  buildResearchArchiveView,
  type ResearchArchiveViewMode,
} from '../lib/research-archive.js';
import { AdSlotInline } from './AdSlotInline.js';
import { isValidInlineAdConfig, useSearchSyncBridge } from './FeedCompanyLinks.js';
import { buildResearchHref, ResearchArchiveCard } from './ResearchArchiveCard.tsx';
import { ResearchCompanyDirectory } from './ResearchCompanyDirectory.tsx';
import { ResearchPerspectivesSection } from './ResearchPerspectivesSection.tsx';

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
  initialView?: ResearchArchiveViewMode;
}

function isPlainLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return !(
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  );
}

const TOPIC_TAB_BASE =
  'inline-flex min-h-[40px] shrink-0 items-center gap-1.5 border-b-2 py-2 text-[13px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)]';
const TOPIC_TAB_ACTIVE = 'border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]';
const TOPIC_TAB_IDLE =
  'border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]';

export function ResearchArchive({
  initialItems,
  sectors,
  texts,
  adConfig,
  enableCompanyPages,
  initialTopic,
  initialQuery,
  initialView = 'topics',
}: ResearchArchiveProps) {
  const [selectedTopic, setSelectedTopic] = useState<ResearchTopicId | null>(initialTopic);
  const [query, setQuery] = useState<string>(initialQuery);
  const [viewMode, setViewMode] = useState<ResearchArchiveViewMode>(initialView);
  const sectionRef = useRef<HTMLDivElement | null>(null);

  const sectorsByCode = useMemo(
    () => new Map<SectorCode, SectorRecord>(sectors.map((s) => [s.code, s])),
    [sectors],
  );

  // Sync URL query params (?topic=...&q=... or ?view=companies) cleanly without full page reload
  useEffect(() => {
    const params = new URLSearchParams();
    if (viewMode === 'companies' && !selectedTopic && !query.trim()) {
      params.set('view', 'companies');
    } else {
      if (selectedTopic) params.set('topic', selectedTopic);
      if (query.trim()) params.set('q', query.trim());
    }

    const qs = params.toString();
    const hash = window.location.hash;
    const nextUrl = qs
      ? `${window.location.pathname}?${qs}${hash}`
      : `${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, [selectedTopic, query, viewMode]);

  // Keep desktop header search & mobile quick search drawer synced with archive query
  useSearchSyncBridge(query, setQuery);

  useEffect(() => {
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const rawTopic = sp.get('topic');
      setSelectedTopic(rawTopic && isResearchTopicId(rawTopic) ? rawTopic : null);
      setQuery((sp.get('q') ?? '').slice(0, 120));
      setViewMode(sp.get('view') === 'companies' ? 'companies' : 'topics');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const view = useMemo(
    () =>
      buildResearchArchiveView(initialItems, {
        topic: selectedTopic,
        query,
        view: viewMode,
      }),
    [initialItems, selectedTopic, query, viewMode],
  );

  const canRenderInlineAd = isValidInlineAdConfig(adConfig);

  const handleSelectTopic = (nextTopic: ResearchTopicId | null, scrollTop = false) => {
    setViewMode('topics');
    setSelectedTopic(nextTopic);
    if (scrollTop && sectionRef.current && typeof sectionRef.current.scrollIntoView === 'function') {
      sectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleTopicLinkClick = (
    event: MouseEvent<HTMLAnchorElement>,
    nextTopic: ResearchTopicId | null,
    scrollTop = false,
  ) => {
    if (!isPlainLeftClick(event)) return;
    event.preventDefault();
    handleSelectTopic(nextTopic, scrollTop);
  };

  const handleCompanyViewLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainLeftClick(event)) return;
    event.preventDefault();
    setViewMode('companies');
    setSelectedTopic(null);
    setQuery('');
  };

  const handleReset = () => {
    setViewMode('topics');
    setSelectedTopic(null);
    setQuery('');
  };

  const handleCompanyLinkClick = (event: MouseEvent<HTMLAnchorElement>, nextQuery: string) => {
    if (!isPlainLeftClick(event)) return;
    event.preventDefault();
    setViewMode('topics');
    setSelectedTopic(null);
    setQuery(nextQuery);
  };

  return (
    <div ref={sectionRef} data-research-section className="mx-auto w-full max-w-[1280px] min-w-0">
      {/* Tier 1: Round Perspectives (Magazine Hero + Secondary 2-Col Grid; auto-hidden when 0 published) */}
      {view.mode === 'shelves' && view.featuredPerspective && (
        <ResearchPerspectivesSection
          featuredPerspective={view.featuredPerspective}
          secondaryPerspectives={view.secondaryPerspectives}
          perspectiveCount={view.perspectiveCount}
          sectorsByCode={sectorsByCode}
          enableCompanyPages={enableCompanyPages}
          onSelectQuery={(term) => setQuery(term)}
        />
      )}

      {/* Tier 2: Industry & Company Tracking Notes (4-Sector Filter & Shelves) */}
      <div data-testid="industry-research-section">
        {view.mode === 'shelves' && view.featuredPerspective && (
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h2 className="font-editorial-serif text-[18px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[19px]">
                산업·기업 추적 노트
              </h2>
              <span className="hidden text-xs text-[var(--ink-muted)] sm:inline sm:text-[13px]">
                섹터별 밸류체인과 숫자 착시 점검
              </span>
            </div>
          </div>
        )}

        <header className="pb-2">
          <div className="flex items-end justify-between gap-2 border-b border-[var(--border-ink)] sm:gap-4">
            <nav
              aria-label="리서치 주제 분류"
              className="flex min-w-0 flex-1 items-center gap-4 overflow-x-auto pr-6 [mask-image:linear-gradient(to_right,#000_0,#000_calc(100%-24px),transparent_100%)] [scrollbar-width:none] sm:gap-5 lg:pr-0 lg:[mask-image:none] [&::-webkit-scrollbar]:hidden"
            >
              <a
                href={buildResearchHref(null, query)}
                data-research-topic="all"
                aria-current={
                  selectedTopic === null && view.mode !== 'companies' ? 'page' : undefined
                }
                onClick={(event) => handleTopicLinkClick(event, null)}
                className={`${TOPIC_TAB_BASE} ${
                  selectedTopic === null && view.mode !== 'companies'
                    ? TOPIC_TAB_ACTIVE
                    : TOPIC_TAB_IDLE
                }`}
              >
                <span>주제별 모아보기</span>
                <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                  {view.industryCount}
                </span>
              </a>

              {view.companyGroups.length > 0 && (
                <>
                  <a
                    href={buildResearchHref(null, '', 'companies')}
                    data-research-view="companies"
                    aria-current={view.mode === 'companies' ? 'page' : undefined}
                    onClick={handleCompanyViewLinkClick}
                    className={`${TOPIC_TAB_BASE} ${
                      view.mode === 'companies' ? TOPIC_TAB_ACTIVE : TOPIC_TAB_IDLE
                    }`}
                  >
                    <span>종목별</span>
                    <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                      {view.companyGroups.length}
                    </span>
                  </a>
                  {view.activeTopics.length > 0 && (
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-px shrink-0 bg-[var(--border-hairline)]"
                    />
                  )}
                </>
              )}

              {view.activeTopics.map(({ topic, count }) => {
                const isActive = view.mode !== 'companies' && selectedTopic === topic.id;
                return (
                  <a
                    key={topic.id}
                    href={buildResearchHref(topic.id, query)}
                    data-research-topic={topic.id}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={(event) => handleTopicLinkClick(event, topic.id)}
                    className={`${TOPIC_TAB_BASE} ${isActive ? TOPIC_TAB_ACTIVE : TOPIC_TAB_IDLE}`}
                  >
                    <span>{topic.label}</span>
                    <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                      {count}
                    </span>
                  </a>
                );
              })}
            </nav>
            <span className="hidden sm:inline-flex min-h-[40px] shrink-0 items-center text-xs font-medium text-[var(--ink-muted)]">
              총{' '}
              <strong className="font-mono-num font-semibold text-[var(--ink-primary)]">
                {view.totalCount}
              </strong>
              편
            </span>
          </div>

          {view.mode !== 'companies' && view.featuredCompanies.length > 0 && (
            <div
              data-testid="research-company-quick-filters"
              className="flex flex-nowrap items-center gap-x-2.5 gap-y-0.5 overflow-x-auto border-b border-[var(--border-hairline)] py-1 pr-5 text-xs [mask-image:linear-gradient(to_right,#000_0,#000_calc(100%-20px),transparent_100%)] [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:pr-0 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden"
            >
              <span className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap pr-1 font-semibold text-[var(--ink-muted)]">
                주요 종목
              </span>
              {view.featuredCompanies.map((comp) => {
                const isActive = query.trim().toLowerCase() === comp.nameKo.toLowerCase();
                const nextQuery = isActive ? '' : comp.nameKo;
                return (
                  <a
                    key={comp.id}
                    href={buildResearchHref(selectedTopic, nextQuery)}
                    data-research-company={comp.nameKo}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={(event) => handleCompanyLinkClick(event, nextQuery)}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap px-1 transition-colors duration-150 ${
                      isActive
                        ? 'font-bold text-[var(--accent-ink)] underline decoration-[var(--accent-ink)] underline-offset-4'
                        : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <span>{comp.nameKo}</span>
                    <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                      {comp.count}
                    </span>
                  </a>
                );
              })}
            </div>
          )}
        </header>

        {/* Mode 1: Shelves View (Default Curated Topic Library) */}
        {view.mode === 'shelves' && (
          <>
            {view.shelves.length === 0 && view.otherItems.length === 0 ? (
              <div className="border-b border-[var(--border-hairline)] py-14 text-left">
                <p className="text-sm leading-[1.65] text-[var(--ink-secondary)]">
                  {texts.emptyState}
                </p>
              </div>
            ) : (
              <div className="space-y-10 pt-2">
                {view.shelves.map((shelf, idx) => (
                  <Fragment key={shelf.topic.id}>
                    <section data-research-shelf={shelf.topic.id}>
                      <div className="flex items-baseline justify-between gap-2 border-b border-[var(--border-strong)] pb-2.5">
                        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
                          <h2 className="font-editorial-serif text-[18px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[19px]">
                            {shelf.topic.label}
                          </h2>
                          <span className="hidden text-xs text-[var(--ink-muted)] sm:inline sm:text-[13px]">
                            {shelf.topic.description}
                          </span>
                        </div>
                        <a
                          href={buildResearchHref(shelf.topic.id, '')}
                          data-shelf-more={shelf.topic.id}
                          onClick={(event) => handleTopicLinkClick(event, shelf.topic.id, true)}
                          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:underline"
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
                        </a>
                      </div>

                      <div className="round-hairline-grid-2" data-flush-top="true">
                        {shelf.items.map((item, itemIdx) => (
                          <ResearchArchiveCard
                            key={`${item.kind}:${item.id}`}
                            item={item}
                            sector={sectorsByCode.get(item.sectorCode)}
                            shelfTopic={shelf.topic}
                            compact={true}
                            enableCompanyPages={enableCompanyPages}
                            colSide={
                              shelf.items.length > 1
                                ? itemIdx % 2 === 0
                                  ? 'left'
                                  : 'right'
                                : undefined
                            }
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
                  <section data-research-shelf="other">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-strong)] pb-2.5">
                      <h2 className="font-editorial-serif text-[18px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[19px]">
                        기타
                      </h2>
                      <span className="text-xs text-[var(--ink-muted)]">
                        <span className="font-mono-num">{view.otherItems.length}</span>편
                      </span>
                    </div>

                    <div className="round-hairline-grid-2" data-flush-top="true">
                      {view.otherItems.map((item, itemIdx) => (
                        <ResearchArchiveCard
                          key={`${item.kind}:${item.id}`}
                          item={item}
                          sector={sectorsByCode.get(item.sectorCode)}
                          shelfTopic={null}
                          compact={true}
                          enableCompanyPages={enableCompanyPages}
                          colSide={
                            view.otherItems.length > 1
                              ? itemIdx % 2 === 0
                                ? 'left'
                                : 'right'
                              : undefined
                          }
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

        {/* Mode 2: Company Directory View (/research?view=companies) */}
        {view.mode === 'companies' && (
          <ResearchCompanyDirectory
            companyGroups={view.companyGroups}
            enableCompanyPages={enableCompanyPages}
            onTopicLinkClick={handleTopicLinkClick}
            onCompanyLinkClick={handleCompanyLinkClick}
          />
        )}

        {/* Mode 3 & 4: Focused Topic View or Live Search Results */}
        {(view.mode === 'focused' || view.mode === 'search') && (
          <section data-research-focused={selectedTopic ?? 'search'} className="space-y-5 pt-2">
            <div
              data-testid="research-active-filters"
              className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  {view.selectedTopicDef ? (
                    <>
                      <h2 className="font-editorial-serif text-[19px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[21px]">
                        {view.selectedTopicDef.label}
                      </h2>
                      {!query.trim() && (
                        <span className="hidden text-xs text-[var(--ink-muted)] sm:inline sm:text-[13px]">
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

                {view.selectedTopicDef && query.trim() && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-secondary)]">
                    <span className="font-medium text-[var(--ink-muted)]">적용 조건</span>
                    <span className="font-semibold text-[var(--ink-primary)]">
                      {view.selectedTopicDef.label}
                    </span>
                    <span aria-hidden="true" className="text-[var(--ink-muted)]">
                      ·
                    </span>
                    <span className="font-semibold text-[var(--accent-ink)]">
                      &ldquo;{query.trim()}&rdquo;
                    </span>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs">
                {selectedTopic && query.trim() && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="inline-flex min-h-[40px] cursor-pointer items-center px-2 font-semibold text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--ink-primary)] hover:underline"
                  >
                    검색어만 지우기
                  </button>
                )}
                {query.trim() ? (
                  <button
                    type="button"
                    data-testid="research-filter-reset"
                    onClick={handleReset}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-content)] px-3.5 font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--ink-primary)]"
                  >
                    <span>필터 초기화</span>
                  </button>
                ) : (
                  <a
                    href={buildResearchHref(null, '')}
                    data-testid="research-filter-reset"
                    onClick={(event) => handleTopicLinkClick(event, null)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-content)] px-3.5 font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--ink-primary)]"
                  >
                    <span>필터 초기화</span>
                  </a>
                )}
              </div>
            </div>

            {enableCompanyPages && view.matchedCompany && (
              <div
                data-testid="research-matched-company-link"
                className="flex flex-wrap items-baseline justify-between gap-2 border-y border-[var(--border-hairline)] py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    {view.matchedCompany.nameKo}
                  </span>
                  <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                    {formatCompanyTickerBadge({
                      market: view.matchedCompany.market,
                      ticker: view.matchedCompany.ticker,
                      tvSymbol: view.matchedCompany.tvSymbol,
                    })}
                  </span>
                </div>
                <a
                  href={`/companies/${view.matchedCompany.market.toLowerCase()}/${encodeURIComponent(view.matchedCompany.ticker)}`}
                  className="inline-flex min-h-[36px] items-center gap-1 font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 transition-colors duration-150 hover:decoration-current"
                >
                  <span>주가·RSI 차트 및 기업 페이지 보기</span>
                  <span aria-hidden="true">→</span>
                </a>
              </div>
            )}

            {view.focusedItems.length === 0 ? (
              <div className="border-y border-[var(--border-hairline)] py-14 text-left">
                <p className="text-sm leading-[1.65] text-[var(--ink-secondary)]">
                  {texts.emptyState}
                </p>
                <button
                  type="button"
                  onClick={handleReset}
                  className="mt-4 inline-flex min-h-[40px] cursor-pointer items-center rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-content)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--ink-primary)]"
                >
                  필터 초기화하고 전체 보기
                </button>
              </div>
            ) : (
              <div className="round-hairline-grid-2">
                {view.focusedItems.map((item, idx) => (
                  <Fragment key={`${item.kind}:${item.id}`}>
                    <ResearchArchiveCard
                      item={item}
                      sector={sectorsByCode.get(item.sectorCode)}
                      shelfTopic={null}
                      compact={false}
                      enableCompanyPages={enableCompanyPages}
                      colSide={
                        view.focusedItems.length > 1 ? (idx % 2 === 0 ? 'left' : 'right') : undefined
                      }
                      onSelectQuery={(term) => setQuery(term)}
                    />
                    {canRenderInlineAd &&
                      (idx + 1) % 4 === 0 &&
                      idx < view.focusedItems.length - 1 && (
                        <div data-grid-span="full" className="py-1">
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
    </div>
  );
}
