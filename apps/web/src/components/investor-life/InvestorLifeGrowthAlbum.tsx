import { useEffect, useMemo, useRef, useState } from 'react';
import {
  deriveDioramaSceneFromSnapshot,
  getAlbumSlotDisplayLabel,
  resolveEpilogueAlbumSnapshots,
} from '../../lib/investor-life/avatar-diorama.js';
import { formatKrwMan, REGION_META } from '../../lib/investor-life/birth.js';
import type { LifeSimState } from '../../lib/investor-life/types.js';
import {
  getDialogFocusableElements,
  trapDialogFocusKeyDown,
} from './investor-life-ui-helpers.js';
import { InvestorLifeDioramaStage } from './InvestorLifeDioramaSvg.tsx';

export interface InvestorLifeGrowthAlbumProps {
  simState: LifeSimState;
}

export function InvestorLifeGrowthAlbum({ simState }: InvestorLifeGrowthAlbumProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const isModalOpen = selectedIndex !== null;

  const albumItems = useMemo(() => {
    const snapshots = resolveEpilogueAlbumSnapshots(simState);
    return snapshots.map((snapshot, idx) => ({
      snapshot,
      slotLabel: getAlbumSlotDisplayLabel(snapshot),
      spec: deriveDioramaSceneFromSnapshot({
        snapshot,
        seed: simState.profile.seed,
        avatar: snapshot.avatar ?? simState.profile.avatar,
        contextLabel: REGION_META[snapshot.region].shortLabel,
        isEpilogue: idx === snapshots.length - 1,
      }),
    }));
  }, [simState]);

  const activeItem =
    selectedIndex !== null && selectedIndex >= 0 && selectedIndex < albumItems.length
      ? albumItems[selectedIndex]!
      : null;

  useEffect(() => {
    if (!isModalOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    const prevFocused = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    const closeBtn = modalRef.current?.querySelector<HTMLElement>('[data-testid="il-album-modal-close"]');
    const firstFocusable = getDialogFocusableElements(modalRef.current)[0];
    (closeBtn ?? firstFocusable)?.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        trapDialogFocusKeyDown(modalRef.current, e);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedIndex(null);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev === null ? null : (prev - 1 + albumItems.length) % albumItems.length,
        );
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev === null ? null : (prev + 1) % albumItems.length));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setSelectedIndex(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setSelectedIndex(albumItems.length - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      if (prevFocused && prevFocused.isConnected) {
        prevFocused.focus({ preventScroll: true });
      }
    };
  }, [isModalOpen, albumItems.length]);

  if (albumItems.length === 0) return null;

  const gridClass =
    albumItems.length === 1
      ? 'grid-cols-1 max-w-sm'
      : albumItems.length === 2
        ? 'grid-cols-2'
        : albumItems.length === 3
          ? 'grid-cols-2 md:grid-cols-3'
          : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4';

  return (
    <section data-testid="il-growth-album" aria-label="한 평생 성장 앨범">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-ink)] pb-2.5">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h3 className="font-editorial-serif text-[17px] font-bold text-[var(--ink-primary)]">
            한 평생 성장 앨범
          </h3>
          <span className="text-[11.5px] text-[var(--ink-muted)]">
            누르면 크게 볼 수 있습니다
          </span>
        </div>
        <div className="text-xs text-[var(--ink-muted)]">
          <span className="font-semibold text-[var(--ink-secondary)]">
            {simState.profile.characterName}
          </span>{' '}
          <span className="font-mono-num">{simState.profile.birthYear}</span>~
          <span className="font-mono-num">{simState.result?.finalYear ?? simState.year}</span>
        </div>
      </div>

      <div className={`mt-3.5 grid gap-3 sm:gap-4 ${gridClass}`}>
        {albumItems.map(({ snapshot, slotLabel, spec }, idx) => (
          <button
            key={`${snapshot.slot}-${snapshot.age}`}
            type="button"
            data-testid={`il-album-cut-${snapshot.slot}`}
            data-album-age-stage={spec.ageStage}
            data-album-era={spec.eraWindow}
            data-album-hair={spec.avatar.hair}
            data-album-face={spec.avatar.faceDetail}
            aria-label={`${slotLabel} ${snapshot.age}세 장면 크게 보기`}
            onClick={() => setSelectedIndex(idx)}
            className="group flex min-w-0 cursor-pointer flex-col border border-[var(--il-dio-floor-line)] bg-[var(--surface-content)] p-2 pb-2.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--il-dio-wall)]"
          >
            <InvestorLifeDioramaStage
              spec={spec}
              variant="album"
              showCaption={false}
              testId={`il-album-diorama-${snapshot.slot}`}
            />
            <div className="mt-2 flex items-baseline justify-between gap-1 px-0.5 text-[11px] sm:text-[11.5px]">
              <span className="whitespace-nowrap font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent-ink)]">
                {slotLabel}{' '}
                <span className="font-mono-num text-[var(--accent-ink)]">{snapshot.age}</span>세
              </span>
              <span className="shrink-0 font-mono-num text-[10.5px] text-[var(--ink-muted)] sm:text-[11px]">
                {snapshot.year}
              </span>
            </div>
            <div className="mt-0.5 truncate px-0.5 text-[11px] text-[var(--ink-secondary)]">
              {spec.housingLabel ? `${snapshot.careerTitle} / ${spec.housingLabel}` : snapshot.careerTitle}
            </div>
          </button>
        ))}
      </div>

      {/* Click-to-Enlarge Album Modal */}
      {activeItem && selectedIndex !== null && (
        <div
          ref={modalRef}
          data-testid="il-album-modal"
          data-album-modal-slot={activeItem.snapshot.slot}
          role="dialog"
          aria-modal="true"
          aria-label={`${activeItem.slotLabel} ${activeItem.snapshot.age}세 성장 앨범 크게 보기`}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
        >
          <div
            data-testid="il-album-modal-backdrop"
            aria-hidden="true"
            onClick={() => setSelectedIndex(null)}
            className="absolute inset-0 bg-black/45"
          />

          <div
            data-il-album-sheet
            className="relative z-10 flex w-full max-w-3xl flex-col border-t-2 border-t-[var(--border-ink)] border-x border-b border-[var(--il-dio-floor-line)] bg-[var(--surface-content)]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--il-dio-floor-line)] bg-[var(--il-dio-wall)] px-4 py-2.5 sm:px-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 text-[14px] font-bold text-[var(--ink-primary)] sm:text-base">
                  <span className="font-editorial-serif">{activeItem.slotLabel}</span>
                  <span>
                    <span className="font-mono-num text-[var(--accent-ink)]">
                      {activeItem.snapshot.age}
                    </span>
                    세
                  </span>
                  <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                    <span className="font-mono-num">{activeItem.snapshot.year}</span>년{' '}
                    {activeItem.spec.eraDisplayName}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono-num text-xs text-[var(--ink-muted)]">
                  {selectedIndex + 1}/{albumItems.length}
                </span>
                <button
                  type="button"
                  data-testid="il-album-modal-close"
                  onClick={() => setSelectedIndex(null)}
                  className="inline-flex min-h-9 min-w-11 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--il-dio-wall-alt)] sm:min-h-0 sm:min-w-0 sm:px-2.5 sm:py-1"
                >
                  닫기
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
              <div data-il-album-stage className="mx-auto w-full">
                <InvestorLifeDioramaStage
                  spec={activeItem.spec}
                  variant="modal"
                  showCaption={false}
                  testId="il-album-modal-diorama"
                />
              </div>

              <div className="mt-3 grid grid-cols-2 border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)] text-xs sm:grid-cols-4">
                <div className="border-r border-b border-[var(--border-hairline)] px-2.5 py-2 sm:border-b-0 sm:px-3.5 sm:py-2.5">
                  <div className="text-[10.5px] text-[var(--ink-muted)] sm:text-[11px]">시기</div>
                  <div className="mt-0.5 font-bold text-[var(--ink-primary)]">
                    <span className="font-mono-num">{activeItem.snapshot.year}</span>년{' '}
                    <span className="font-mono-num">{activeItem.snapshot.age}</span>세
                  </div>
                </div>
                <div className="border-b border-[var(--border-hairline)] px-2.5 py-2 sm:border-r sm:border-b-0 sm:px-3.5 sm:py-2.5">
                  <div className="text-[10.5px] text-[var(--ink-muted)] sm:text-[11px]">직업</div>
                  <div className="mt-0.5 truncate font-bold text-[var(--ink-primary)]">
                    {activeItem.snapshot.careerTitle}
                  </div>
                </div>
                <div className="border-r border-[var(--border-hairline)] px-2.5 py-2 sm:px-3.5 sm:py-2.5">
                  <div className="text-[10.5px] text-[var(--ink-muted)] sm:text-[11px]">거주</div>
                  <div className="mt-0.5 truncate font-bold text-[var(--ink-primary)]">
                    {REGION_META[activeItem.snapshot.region].shortLabel} {activeItem.spec.housingLabel}
                  </div>
                </div>
                <div className="px-2.5 py-2 sm:px-3.5 sm:py-2.5">
                  <div className="text-[10.5px] text-[var(--ink-muted)] sm:text-[11px]">당시 순자산</div>
                  <div
                    data-il-album-modal-nw
                    className={`mt-0.5 tabular-num font-bold ${
                      activeItem.snapshot.netWorthMan < 0
                        ? 'text-[var(--semantic-pressure)]'
                        : 'text-[var(--ink-primary)]'
                    }`}
                  >
                    {formatKrwMan(activeItem.snapshot.netWorthMan)}
                  </div>
                </div>
              </div>
            </div>

            {albumItems.length > 1 && (
              <div className="flex items-center justify-between gap-1.5 border-t border-[var(--border-hairline)] bg-[var(--il-tint-soft)] px-2.5 py-2 sm:gap-2 sm:px-5 sm:py-2.5">
                <button
                  type="button"
                  data-testid="il-album-modal-prev"
                  aria-label="이전 시절"
                  onClick={() =>
                    setSelectedIndex((prev) =>
                      prev === null ? 0 : (prev - 1 + albumItems.length) % albumItems.length,
                    )
                  }
                  className="inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--il-dio-wall-alt)] sm:min-h-0"
                >
                  <span>
                    이전<span className="hidden sm:inline"> 시절</span>
                  </span>
                </button>

                <nav
                  aria-label="성장 앨범 시절 바로가기"
                  data-testid="il-album-modal-timeline"
                  className="flex min-w-0 flex-1 items-center justify-center sm:gap-1"
                >
                  {albumItems.map((item, idx) => {
                    const isCurrent = idx === selectedIndex;
                    return (
                      <button
                        key={`${item.snapshot.slot}-${item.snapshot.age}`}
                        type="button"
                        data-testid={`il-album-modal-jump-${item.snapshot.slot}`}
                        aria-current={isCurrent ? 'step' : undefined}
                        aria-label={`${item.slotLabel} ${item.snapshot.age}세 보기`}
                        onClick={() => setSelectedIndex(idx)}
                        className="inline-flex min-h-8 max-w-8.5 flex-1 cursor-pointer items-center justify-center rounded-[2px] border-transparent px-0 text-[11px] transition-colors"
                      >
                        <span className="hidden sm:inline">
                          <span className="font-mono-num">{item.snapshot.age}</span>세
                        </span>
                        <span
                          aria-hidden="true"
                          className={`block h-1.5 rounded-[2px] sm:hidden ${
                            isCurrent ? 'w-3.5 bg-[var(--brand-coral)]' : 'w-1.5'
                          }`}
                          style={isCurrent ? undefined : { backgroundColor: 'var(--il-dio-ink-soft)' }}
                        />
                      </button>
                    );
                  })}
                </nav>

                <button
                  type="button"
                  data-testid="il-album-modal-next"
                  aria-label="다음 시절"
                  onClick={() =>
                    setSelectedIndex((prev) =>
                      prev === null ? 0 : (prev + 1) % albumItems.length,
                    )
                  }
                  className="inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--il-dio-wall-alt)] sm:min-h-0"
                >
                  <span>
                    다음<span className="hidden sm:inline"> 시절</span>
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
