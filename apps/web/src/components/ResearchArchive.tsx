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

function ResearchCompanyChip({
  chip,
  enableCompanyPages,
  onSelectQuery,
}: {
  chip: FeedCompanyChip;
  enableCompanyPages: boolean;
  onSelectQuery: (term: string) => void;
}) {
  const dirLabel = chip.impactDirection ? IMPACT_DIRECTION_LABELS[chip.impactDirection] : null;

  if (chip.entityType === 'listed_stock' && chip.ticker) {
    const searchTerm = chip.ticker || chip.nameKo;
    const href = enableCompanyPages
      ? `/companies/${chip.market.toLowerCase()}/${encodeURIComponent(chip.ticker)}`
      : `/research?q=${encodeURIComponent(searchTerm)}`;

    return (
      <a
        href={href}
        data-company-chip="listed_stock"
        onClick={(e) => {
          if (!enableCompanyPages) {
            e.preventDefault();
            onSelectQuery(searchTerm);
          }
        }}
        className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1 text-xs font-semibold leading-[1.35] text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--surface-accent-soft)]"
      >
        {chip.impactDirection && (
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: directionDotVar(chip.impactDirection) }}
          />
        )}
        <span className="font-mono-num shrink-0 text-[11px] font-medium text-[var(--ink-muted)]">
          {formatCompanyTickerBadge({
            market: chip.market,
            ticker: chip.ticker,
            tvSymbol: chip.tvSymbol,
          })}
        </span>
        <span className="truncate">{chip.nameKo}</span>
        {dirLabel && (
          <span
            className="shrink-0 text-[11px] font-semibold"
            style={{ color: directionDotVar(chip.impactDirection) }}
          >
            {dirLabel}
          </span>
        )}
      </a>
    );
  }

  return (
    <span
      data-company-chip="contextual_entity"
      title="비상장 참고 주체입니다"
      className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--surface-recessed)] px-2.5 py-1 text-xs font-medium leading-[1.35] text-[var(--ink-secondary)]"
    >
      {chip.impactDirection && (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: directionDotVar(chip.impactDirection) }}
        />
      )}
      <span className="truncate">{chip.nameKo}</span>
      <span className="shrink-0 text-[11px] text-[var(--ink-muted)]">비상장</span>
      {dirLabel && (
        <span
          className="shrink-0 text-[11px] font-semibold"
          style={{ color: directionDotVar(chip.impactDirection) }}
        >
          {dirLabel}
        </span>
      )}
    </span>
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
  const contextColor = compact
    ? (sector?.colorHex ?? 'var(--ink-muted)')
    : (mappedTopic?.colorHex ?? sector?.colorHex ?? 'var(--ink-muted)');

  const visibleChips = compact ? item.companies.slice(0, 3) : item.companies;
  const hiddenChipCount = Math.max(0, item.companies.length - visibleChips.length);

  return (
    <article
      data-research-card={item.slug}
      data-sector-code={item.sectorCode}
      className="flex h-full flex-col justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 transition-colors duration-150 hover:border-[var(--border-strong)] sm:p-5"
    >
      <div>
        {/* Top Meta Line */}
        <div className="mb-2.5 flex items-center justify-between gap-3 text-xs leading-[1.4]">
          <div className="flex min-w-0 items-center gap-2">
            {item.isPinned && (
              <span className="shrink-0 font-bold text-[var(--accent-ink)]">고정</span>
            )}
            {showContextLabel && contextLabel && (
              <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-semibold text-[var(--ink-primary)]">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: contextColor }}
                />
                <span className="truncate">{contextLabel}</span>
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 text-xs text-[var(--ink-muted)]">
            <span className="font-mono-num">{formatKoreanDate(item.publishedAt)}</span>
            {item.kind === 'briefing' && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  약 <span className="font-mono-num">{item.readingMinutes}</span>분
                </span>
              </>
            )}
          </div>
        </div>

        {/* Title + Concise Excerpt + Optional Cover */}
        <div className="flex flex-col gap-3.5 sm:flex-row">
          <div className="min-w-0 flex-1">
            <h3 className="break-keep text-[16px] font-bold leading-[1.42] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[17.5px]">
              <a
                href={href}
                className="transition-colors duration-150 hover:text-[var(--accent-ink)]"
              >
                {item.title}
              </a>
            </h3>
            {excerpt && (
              <p
                className={`mt-2 text-[13.5px] leading-[1.68] tracking-[-0.01em] text-[var(--ink-secondary)] sm:text-[14px] ${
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
                loading="lazy"
                className="h-24 w-full rounded-lg border border-[var(--border-hairline)] object-cover sm:h-20 sm:w-32"
              />
            </a>
          )}
        </div>
      </div>

      {/* Bottom Chips & Action */}
      <div className="mt-4">
        {visibleChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {visibleChips.map((chip) => (
              <ResearchCompanyChip
                key={chip.id}
                chip={chip}
                enableCompanyPages={enableCompanyPages}
                onSelectQuery={onSelectQuery}
              />
            ))}
            {hiddenChipCount > 0 && (
              <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                +{hiddenChipCount}
              </span>
            )}
          </div>
        )}

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
          <a
            href={href}
            className="font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 transition-colors duration-150 hover:decoration-current"
          >
            전문 읽기
          </a>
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
      <header className="pb-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2.5">
          <div>
            <h1 className="text-[22px] font-extrabold leading-[1.3] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[26px]">
              {texts.title}
            </h1>
            {texts.description && (
              <p className="mt-1.5 max-w-[68ch] break-keep text-[13.5px] leading-[1.65] text-[var(--ink-secondary)] sm:text-[14px]">
                {texts.description}
              </p>
            )}
          </div>
          <span className="text-xs font-medium text-[var(--ink-muted)]">
            총 <strong className="font-mono-num font-semibold text-[var(--ink-primary)]">{view.totalCount}</strong>편
          </span>
        </div>

        {/* Topic Switcher Strip (Hides empty 0-post topics automatically) */}
        <nav
          aria-label="리서치 주제 분류"
          className="mt-5 flex items-center gap-2 overflow-x-auto border-b border-[var(--border-hairline)] pb-3.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            data-research-topic="all"
            aria-pressed={selectedTopic === null}
            onClick={() => handleSelectTopic(null)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)] ${
              selectedTopic === null
                ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <span>주제별 모아보기</span>
            <span className="font-mono-num text-[11px] opacity-80">{view.totalCount}</span>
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
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)] ${
                  isActive
                    ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: topic.colorHex }}
                />
                <span>{topic.label}</span>
                <span className="font-mono-num text-[11px] opacity-80">{count}</span>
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
                  <section data-research-shelf={shelf.topic.id} className="space-y-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <span
                          className="h-2.5 w-2.5 shrink-0 self-center rounded-full"
                          style={{ backgroundColor: shelf.topic.colorHex }}
                        />
                        <h2 className="text-[17px] font-extrabold leading-[1.35] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[18px]">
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
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                <section data-research-shelf="other" className="space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
                    <div className="flex items-baseline gap-2.5">
                      <span className="h-2.5 w-2.5 shrink-0 self-center rounded-full bg-[var(--ink-muted)]" />
                      <h2 className="text-[17px] font-extrabold leading-[1.35] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[18px]">
                        기타
                      </h2>
                    </div>
                    <span className="text-xs text-[var(--ink-muted)]">
                      <span className="font-mono-num">{view.otherItems.length}</span>편
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                  <span
                    className="h-2.5 w-2.5 shrink-0 self-center rounded-full"
                    style={{ backgroundColor: view.selectedTopicDef.colorHex }}
                  />
                  <h2 className="text-[18px] font-extrabold leading-[1.35] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[20px]">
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
                <h2 className="text-[17px] font-extrabold leading-[1.35] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[18px]">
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
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
