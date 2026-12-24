import { Fragment, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import {
  formatCompanyTickerBadge,
  getResearchTopicForSector,
  isResearchTopicId,
  resolveEditorialTrack,
  type ResearchTopicDefinition,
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
import {
  FeedCoverThumb,
  FeedDateReadingMeta,
  FeedParentBriefingRow,
  FeedSourceLink,
  formatKoreanDate,
  GroupedCompanyList,
  isValidInlineAdConfig,
  useSearchSyncBridge,
} from './FeedCompanyLinks.js';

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

function itemHref(item: UnifiedFeedItem): string {
  const encoded = encodeURIComponent(item.slug);
  return item.kind === 'column' ? `/columns/${encoded}` : `/briefings/${encoded}`;
}

function buildResearchHref(
  topic: ResearchTopicId | null,
  rawQuery: string,
  viewMode: ResearchArchiveViewMode = 'topics',
): string {
  const params = new URLSearchParams();
  const trimmed = typeof rawQuery === 'string' ? rawQuery.trim() : '';
  if (viewMode === 'companies' && !topic && !trimmed) {
    params.set('view', 'companies');
  } else {
    if (topic) params.set('topic', topic);
    if (trimmed) params.set('q', trimmed);
  }
  const qs = params.toString();
  return qs ? `/research?${qs}` : '/research';
}

function itemExcerpt(item: UnifiedFeedItem): string {
  return item.kind === 'briefing' ? item.excerpt : item.summary;
}

function ResearchCard({
  item,
  sector,
  shelfTopic,
  compact,
  enableCompanyPages,
  colSide,
  onSelectQuery,
}: {
  item: UnifiedFeedItem;
  sector?: SectorRecord;
  shelfTopic?: ResearchTopicDefinition | null;
  compact: boolean;
  enableCompanyPages: boolean;
  colSide?: 'left' | 'right';
  onSelectQuery: (term: string) => void;
}) {
  const href = itemHref(item);
  const excerpt = itemExcerpt(item);
  const isPerspective =
    item.kind === 'briefing' &&
    resolveEditorialTrack(item.editorialTrack, item.sectorCode) === 'perspective';
  const mappedTopic = shelfTopic ?? getResearchTopicForSector(item.sectorCode);

  // In a shelf that bundles multiple sectors (e.g. 산업·에너지, 소비·바이오), show the specific
  // sub-sector label for real signal; skip redundant repetition on 1:1 shelves (경제·환율, AI·반도체).
  const showContextLabel = isPerspective
    ? true
    : compact
      ? Boolean(shelfTopic && shelfTopic.sectorCodes.length > 1 && sector)
      : Boolean(mappedTopic || sector);
  const contextLabel = isPerspective
    ? '라운드의 시선'
    : compact
      ? sector?.displayLabel
      : (mappedTopic?.label ?? sector?.displayLabel);

  const visibleChips = compact ? item.companies.slice(0, 3) : item.companies;
  const hiddenChipCount = Math.max(0, item.companies.length - visibleChips.length);

  return (
    <article
      data-research-card={item.slug}
      data-sector-code={item.sectorCode}
      data-grid-col={colSide}
      className="round-hairline-cell flex h-full flex-col justify-between px-2 py-5 sm:p-5 md:p-6"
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

          <FeedDateReadingMeta
            publishedAt={item.publishedAt}
            readingMinutes={item.kind === 'briefing' ? item.readingMinutes : undefined}
          />
        </div>

        {/* Parent Briefing Link (Quiet single-line editorial context for linked follow-up notes) */}
        {item.kind === 'briefing' && item.parentBriefing && (
          <FeedParentBriefingRow parent={item.parentBriefing} dataAttr="research" />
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
            <FeedCoverThumb href={href} src={item.coverImageUrl} alt={item.title} compact />
          )}
        </div>
      </div>

      {/* Bottom Grouped Companies & Action */}
      <div className="mt-3.5">
        <GroupedCompanyList
          companies={visibleChips}
          hiddenCount={hiddenChipCount}
          enableCompanyPages={enableCompanyPages}
          fallbackPath="/research"
          compact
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
                href={`${href}#followup-logs`}
                className="font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--accent-ink)] hover:underline"
              >
                이어지는 글 <span className="font-mono-num">{item.followupBriefingCount}</span>편
              </a>
            )}
          </div>
          {!compact && item.kind === 'briefing' && item.sourceName && item.sourceUrl && (
            <FeedSourceLink sourceName={item.sourceName} sourceUrl={item.sourceUrl} />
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
    const nextUrl = qs ? `${window.location.pathname}?${qs}${hash}` : `${window.location.pathname}${hash}`;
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

  const handleSelectCompanyView = () => {
    setViewMode('companies');
    setSelectedTopic(null);
    setQuery('');
  };

  const handleTopicLinkClick = (
    event: MouseEvent<HTMLAnchorElement>,
    nextTopic: ResearchTopicId | null,
    scrollTop = false,
  ) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    handleSelectTopic(nextTopic, scrollTop);
  };

  const handleCompanyViewLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    handleSelectCompanyView();
  };

  const handleReset = () => {
    setViewMode('topics');
    setSelectedTopic(null);
    setQuery('');
  };

  const handleCompanyLinkClick = (event: MouseEvent<HTMLAnchorElement>, nextQuery: string) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    setViewMode('topics');
    setSelectedTopic(null);
    setQuery(nextQuery);
  };

  return (
    <div ref={sectionRef} data-research-section className="mx-auto w-full max-w-[1200px] min-w-0">
      {/* Tier 1: Round Perspectives (Magazine Hero + Secondary 2-Col Grid; auto-hidden when 0 published) */}
      {view.mode === 'shelves' && view.featuredPerspective && (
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
                {view.perspectiveCount}
              </strong>
              편
            </span>
          </div>

          {(() => {
            const lead = view.featuredPerspective!;
            const leadHref = itemHref(lead);
            const leadExcerpt = itemExcerpt(lead);
            return (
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
                    className="block overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[#F9F8F6] transition-opacity duration-150 hover:opacity-95"
                  >
                    <img
                      src={lead.coverImageUrl}
                      alt={lead.title}
                      loading="eager"
                      className="aspect-[16/9] w-full object-cover"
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
            );
          })()}

          {view.secondaryPerspectives.length > 0 && (
            <div className="round-hairline-grid-2" data-flush-top="true">
              {view.secondaryPerspectives.map((item, idx) => (
                <ResearchCard
                  key={`${item.kind}:${item.id}`}
                  item={item}
                  sector={sectorsByCode.get(item.sectorCode)}
                  shelfTopic={null}
                  compact={true}
                  enableCompanyPages={enableCompanyPages}
                  colSide={view.secondaryPerspectives.length > 1 ? (idx % 2 === 0 ? 'left' : 'right') : undefined}
                  onSelectQuery={(term) => setQuery(term)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tier 2: Industry & Company Tracking Notes (4-Sector Filter & Shelves) */}
      <div data-testid="industry-research-section">
        {view.mode === 'shelves' && view.featuredPerspective && (
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h2 className="font-editorial-serif text-[18px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[19px]">
                산업·기업 추적 노트
              </h2>
              <span className="text-xs text-[var(--ink-muted)] sm:text-[13px]">
                섹터별 밸류체인과 숫자 착시 점검
              </span>
            </div>
          </div>
        )}

      {/* Topic Switcher Strip & Count (Page title & description live in unified BaseLayout masthead) */}
      <header className="pb-2">
        <div className="flex items-end justify-between gap-2 border-b border-[var(--border-ink)] sm:gap-4">
          <nav
            aria-label="리서치 주제 분류"
            className="flex min-w-0 items-center gap-4 overflow-x-auto pr-6 [mask-image:linear-gradient(to_right,#000_0,#000_calc(100%-24px),transparent_100%)] [scrollbar-width:none] sm:gap-5 lg:pr-0 lg:[mask-image:none] [&::-webkit-scrollbar]:hidden"
          >
            <a
              href={buildResearchHref(null, query)}
              data-research-topic="all"
              aria-current={selectedTopic === null && view.mode !== 'companies' ? 'page' : undefined}
              onClick={(event) => handleTopicLinkClick(event, null)}
              className={`inline-flex shrink-0 items-baseline gap-1.5 border-b-2 pb-3 text-[13px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)] ${
                selectedTopic === null && view.mode !== 'companies'
                  ? 'border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]'
                  : 'border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span>주제별 모아보기</span>
              <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">{view.industryCount}</span>
            </a>

            {view.companyGroups.length > 0 && (
              <>
                <a
                  href={buildResearchHref(null, '', 'companies')}
                  data-research-view="companies"
                  aria-current={view.mode === 'companies' ? 'page' : undefined}
                  onClick={handleCompanyViewLinkClick}
                  className={`inline-flex shrink-0 items-baseline gap-1.5 border-b-2 pb-3 text-[13px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)] ${
                    view.mode === 'companies'
                      ? 'border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]'
                      : 'border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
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
                    className="mb-3 h-3.5 w-px shrink-0 bg-[var(--border-hairline)]"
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
                  className={`inline-flex shrink-0 items-baseline gap-1.5 border-b-2 pb-3 text-[13px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)] ${
                    isActive
                      ? 'border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]'
                      : 'border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span>{topic.label}</span>
                  <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">{count}</span>
                </a>
              );
            })}
          </nav>
          <span className="shrink-0 pb-3 text-xs font-medium text-[var(--ink-muted)]">
            총 <strong className="font-mono-num font-semibold text-[var(--ink-primary)]">{view.totalCount}</strong>편
          </span>
        </div>

        {view.mode !== 'companies' && view.featuredCompanies.length > 0 && (
          <div
            data-testid="research-company-quick-filters"
            className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1.5 border-b border-[var(--border-hairline)] py-2.5 text-xs"
          >
            <span className="shrink-0 font-semibold text-[var(--ink-muted)]">주요 종목</span>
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
                  className={`inline-flex items-baseline gap-1 transition-colors duration-150 ${
                    isActive
                      ? 'font-bold text-[var(--accent-ink)] underline decoration-[var(--accent-ink)] underline-offset-4'
                      : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span>{comp.nameKo}</span>
                  <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">{comp.count}</span>
                </a>
              );
            })}
          </div>
        )}
      </header>

      {/* Mode 1: Shelves View (Default Curated 5-Topic Library) */}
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
                  <section data-research-shelf={shelf.topic.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-strong)] pb-2.5">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <h2 className="font-editorial-serif text-[18px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[19px]">
                          {shelf.topic.label}
                        </h2>
                        <span className="text-xs text-[var(--ink-muted)] sm:text-[13px]">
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
                        <ResearchCard
                          key={`${item.kind}:${item.id}`}
                          item={item}
                          sector={sectorsByCode.get(item.sectorCode)}
                          shelfTopic={shelf.topic}
                          compact={true}
                          enableCompanyPages={enableCompanyPages}
                          colSide={shelf.items.length > 1 ? (itemIdx % 2 === 0 ? 'left' : 'right') : undefined}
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
                      <ResearchCard
                        key={`${item.kind}:${item.id}`}
                        item={item}
                        sector={sectorsByCode.get(item.sectorCode)}
                        shelfTopic={null}
                        compact={true}
                        enableCompanyPages={enableCompanyPages}
                        colSide={view.otherItems.length > 1 ? (itemIdx % 2 === 0 ? 'left' : 'right') : undefined}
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
        <section data-testid="research-companies-view" className="space-y-5 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h2 className="font-editorial-serif text-[19px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[21px]">
                종목별 리서치
              </h2>
              <span className="text-xs font-medium text-[var(--ink-muted)]">
                <strong className="font-mono-num font-semibold text-[var(--ink-primary)]">
                  {view.companyGroups.length}
                </strong>
                개 종목
              </span>
            </div>

            <a
              href={buildResearchHref(null, '')}
              onClick={(event) => handleTopicLinkClick(event, null)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:underline"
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

          {view.companyGroups.length === 0 ? (
            <div className="border-y border-[var(--border-hairline)] py-14 text-left">
              <p className="text-sm leading-[1.65] text-[var(--ink-secondary)]">
                연결된 상장 종목이 아직 없습니다.
              </p>
            </div>
          ) : (
            <div className="round-hairline-grid-2">
              {view.companyGroups.map((group, idx) => {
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
                    data-grid-col={view.companyGroups.length > 1 ? (idx % 2 === 0 ? 'left' : 'right') : undefined}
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
                                  : (event) => handleCompanyLinkClick(event, group.nameKo)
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
                              className="group flex items-baseline justify-between gap-3"
                            >
                              <span className="min-w-0 break-keep text-[13.5px] font-medium leading-[1.55] text-[var(--ink-primary)] transition-colors duration-150 group-hover:text-[var(--accent-ink)]">
                                {item.title}
                              </span>
                              <span className="font-mono-num shrink-0 text-[11px] text-[var(--ink-muted)]">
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
                          onClick={(event) => handleCompanyLinkClick(event, group.nameKo)}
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
      )}

      {/* Mode 3 & 4: Focused Topic View or Live Search Results */}
      {(view.mode === 'focused' || view.mode === 'search') && (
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
                <a
                  href={buildResearchHref(null, query)}
                  onClick={(event) => handleTopicLinkClick(event, null)}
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
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 transition-colors duration-150 hover:decoration-current"
              >
                <span>주가·RSI 차트 및 기업 페이지 보기</span>
                <span aria-hidden="true">→</span>
              </a>
            </div>
          )}

          {view.focusedItems.length === 0 ? (
            <div className="border-y border-[var(--border-hairline)] py-14 text-left">
              <p className="text-sm leading-[1.65] text-[var(--ink-secondary)]">{texts.emptyState}</p>
              <button
                type="button"
                onClick={handleReset}
                className="mt-4 inline-flex items-center rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-content)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--ink-primary)]"
              >
                주제별 모아보기로 돌아가기
              </button>
            </div>
          ) : (
            <div className="round-hairline-grid-2">
              {view.focusedItems.map((item, idx) => (
                <Fragment key={`${item.kind}:${item.id}`}>
                  <ResearchCard
                    item={item}
                    sector={sectorsByCode.get(item.sectorCode)}
                    shelfTopic={null}
                    compact={false}
                    enableCompanyPages={enableCompanyPages}
                    colSide={view.focusedItems.length > 1 ? (idx % 2 === 0 ? 'left' : 'right') : undefined}
                    onSelectQuery={(term) => setQuery(term)}
                  />
                  {canRenderInlineAd && (idx + 1) % 4 === 0 && idx < view.focusedItems.length - 1 && (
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
