import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { LifeArchiveStorage } from '../../lib/investor-life/archive-storage.js';
import { derivePortraitSpec } from '../../lib/investor-life/avatar-birth-core.js';
import {
  deriveSeedAvatar,
  sanitizeAvatarCustomization,
} from '../../lib/investor-life/avatar-catalog.js';
import { BIRTH_TIER_META, formatKrwMan } from '../../lib/investor-life/birth.js';
import { InvestorLifeAvatarPortrait } from './InvestorLifePortraitSvg.tsx';

interface InvestorLifeArchiveDrawerProps {
  archive: LifeArchiveStorage;
  open: boolean;
  onToggle: () => void;
}

const ARCHIVE_PAGE_STEP = 20;

export function InvestorLifeArchiveDrawer({
  archive,
  open,
  onToggle,
}: InvestorLifeArchiveDrawerProps) {
  const listId = useId();
  const [visibleLimit, setVisibleLimit] = useState(ARCHIVE_PAGE_STEP);
  const [showScrollFade, setShowScrollFade] = useState(false);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const focusRevealedIndexRef = useRef<number | null>(null);
  const isProdSsr = import.meta.env.SSR && import.meta.env.PROD;
  const bestNetWorthMan =
    !isProdSsr && archive.records.length > 0
      ? Math.max(...archive.records.map((r) => r.finalNetWorthMan))
      : 0;
  const longestAge =
    !isProdSsr && archive.records.length > 0 ? Math.max(...archive.records.map((r) => r.finalAge)) : 0;
  const displayedRecords = isProdSsr ? [] : archive.records.slice(0, visibleLimit);
  const remainingCount = isProdSsr ? 0 : Math.max(0, archive.records.length - displayedRecords.length);
  const isScrollableArchive = archive.records.length > 6;

  const syncScrollFade = useCallback(() => {
    const el = gridRef.current;
    if (!el || !isScrollableArchive) {
      setShowScrollFade(false);
      return;
    }
    setShowScrollFade(el.scrollHeight - el.clientHeight - el.scrollTop > 4);
  }, [isScrollableArchive]);

  useEffect(() => {
    if (import.meta.env.SSR && import.meta.env.PROD) return;
    if (!open || !isScrollableArchive) {
      setShowScrollFade(false);
      return;
    }
    syncScrollFade();
    const raf = window.requestAnimationFrame(syncScrollFade);
    window.addEventListener('resize', syncScrollFade);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncScrollFade);
    };
  }, [open, isScrollableArchive, displayedRecords.length, syncScrollFade]);

  useEffect(() => {
    if (import.meta.env.SSR && import.meta.env.PROD) return;
    const targetIdx = focusRevealedIndexRef.current;
    if (targetIdx === null || typeof document === 'undefined') return;
    focusRevealedIndexRef.current = null;
    if (remainingCount === 0 && (!document.activeElement || document.activeElement === document.body)) {
      const targetCard = gridRef.current?.children.item(targetIdx) as HTMLElement | null;
      targetCard?.focus({ preventScroll: true });
    }
  }, [displayedRecords.length, remainingCount]);

  return (
    <div data-il-archive-drawer className="border-t border-[var(--border-hairline)] pt-3.5 sm:pt-4">
      <button
        type="button"
        data-testid="il-archive-toggle"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        className="flex min-h-9 w-full cursor-pointer items-center justify-between gap-3 py-1.5 text-left"
      >
        <span className="font-editorial-serif text-[16px] font-bold text-[var(--ink-primary)]">
          내 인생 아카이브
        </span>
        <span className="flex items-center gap-2.5 text-xs text-[var(--ink-secondary)]">
          <span
            data-testid="il-archive-count"
            className="font-bold text-[var(--ink-primary)]"
          >
            <span className="font-mono-num">{archive.records.length}</span>편
          </span>
          <span aria-hidden="true">{open ? '접기' : '펼치기'}</span>
        </span>
      </button>

      {!(import.meta.env.SSR && import.meta.env.PROD) && open && (
        <div id={listId} data-testid="il-archive-list" className="mt-3.5 space-y-3">
          {archive.records.length === 0 ? (
            <p className="border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)] px-3 py-3 text-[13px] text-[var(--ink-muted)]">
              아직 완주한 생애 기록이 없습니다. 한 평생을 마치면 고유한 생애 기록이 이곳에 차곡차곡 쌓입니다.
            </p>
          ) : (
            <>
              {archive.records.length >= 2 && (
                <div
                  data-testid="il-archive-summary"
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)] px-3 py-1.5 text-[11.5px] text-[var(--ink-secondary)]"
                >
                  <span>
                    누적 <strong className="font-mono-num text-[var(--ink-primary)]">{archive.records.length}</strong>편의 생애
                  </span>
                  <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 tabular-num">
                    <span>
                      최고 순자산{' '}
                      <strong
                        className={`font-bold ${
                          bestNetWorthMan < 0
                            ? 'text-[var(--semantic-pressure)]'
                            : 'text-[var(--ink-primary)]'
                        }`}
                      >
                        {formatKrwMan(bestNetWorthMan)}
                      </strong>
                    </span>
                    <span>
                      최장 수명{' '}
                      <strong className="font-mono-num font-bold text-[var(--ink-primary)]">
                        {longestAge}
                      </strong>
                      세
                    </span>
                  </span>
                </div>
              )}

              <div className="relative">
                <div
                  ref={gridRef}
                  onScroll={isScrollableArchive ? syncScrollFade : undefined}
                  data-il-archive-scroll={isScrollableArchive ? '' : undefined}
                  className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3"
                >
                  {displayedRecords.map((rec) => {
                    const avatar = rec.avatar
                      ? sanitizeAvatarCustomization(rec.avatar)
                      : deriveSeedAvatar(rec.seed || rec.id);
                    const portraitSpec = derivePortraitSpec({
                      avatar,
                      age: rec.finalAge,
                      year: rec.finalYear,
                      career: rec.finalCareer,
                      bioAugmentLevel: rec.bioAugmentLevel,
                      lifeAxis: rec.lifeAxis,
                    });

                    return (
                      <article
                        key={rec.id}
                        tabIndex={-1}
                        data-testid={`il-archive-item-${rec.id}`}
                        className="flex min-w-0 gap-3 border border-[var(--il-dio-floor-line)] bg-[var(--il-tint-soft)] p-3 sm:p-4"
                      >
                        <InvestorLifeAvatarPortrait
                          spec={portraitSpec}
                          size={46}
                          testId={`il-archive-portrait-${rec.id}`}
                          label={`${rec.characterName ?? rec.title} 최종 초상`}
                          className="mt-0.5 h-10 w-10 shrink-0"
                        />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <div className="mb-2">
                            <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
                              <div className="flex min-w-0 items-baseline gap-x-1.5 text-[var(--ink-muted)]">
                                {rec.characterName && (
                                  <span className="truncate font-bold text-[var(--ink-primary)]">
                                    {rec.characterName}
                                  </span>
                                )}
                                <span
                                  className={`${rec.characterName ? 'hidden sm:inline' : ''} shrink-0 tabular-num`.trim()}
                                >
                                  <span className="font-mono-num">{rec.birthYear}</span>~
                                  <span className="font-mono-num">{rec.finalYear}</span> (
                                  <span className="font-mono-num">{rec.finalAge}</span>세)
                                </span>
                              </div>
                              <span
                                className={`shrink-0 whitespace-nowrap tabular-num text-[12px] font-bold ${
                                  rec.finalNetWorthMan < 0
                                    ? 'text-[var(--semantic-pressure)]'
                                    : 'text-[var(--ink-primary)]'
                                }`}
                              >
                                <span className="sm:hidden">
                                  {formatKrwMan(rec.finalNetWorthMan, { compact: true })}
                                </span>
                                <span className="hidden sm:inline">
                                  {formatKrwMan(rec.finalNetWorthMan)}
                                </span>
                              </span>
                            </div>

                            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <span className="font-editorial-serif break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:text-sm">
                                {rec.title}
                              </span>
                              <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-[var(--accent-ink)]">
                                {rec.lifeAxisLabel}
                              </span>
                            </div>

                            {rec.legacyLine && (
                              <p className="mt-1.5 line-clamp-2 break-keep text-[12px] leading-[1.55] text-[var(--ink-secondary)]">
                                {rec.legacyLine}
                              </p>
                            )}
                          </div>

                          <div className="mt-auto flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 border-t border-[var(--border-hairline)] pt-1.5 text-[11px] text-[var(--ink-muted)]">
                            {rec.characterName && (
                              <span className="tabular-num sm:hidden">
                                <span className="font-mono-num">{rec.birthYear}</span>~
                                <span className="font-mono-num">{rec.finalYear}</span> (
                                <span className="font-mono-num">{rec.finalAge}</span>세)
                              </span>
                            )}
                            <span>{rec.birthCityName}</span>
                            <span>{BIRTH_TIER_META[rec.birthTier]?.shortLabel ?? rec.birthTier}</span>
                            <span>
                              <span className="font-mono-num">{rec.turnCount}</span>회 선택
                            </span>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
                {showScrollFade && (
                  <div
                    aria-hidden="true"
                    data-testid="il-archive-scroll-fade"
                    data-il-scroll-fade
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-7"
                  />
                )}
              </div>

              {remainingCount > 0 && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    data-testid="il-archive-load-more"
                    onClick={() => {
                      focusRevealedIndexRef.current = displayedRecords.length;
                      setVisibleLimit((prev) => prev + ARCHIVE_PAGE_STEP);
                    }}
                    className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-sm border border-[var(--border-strong)] bg-[var(--surface-content)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--il-dio-wall)]"
                  >
                    <span>
                      이전 기록 더 보기 (남은 <span className="font-mono-num">{remainingCount}</span>편)
                    </span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
