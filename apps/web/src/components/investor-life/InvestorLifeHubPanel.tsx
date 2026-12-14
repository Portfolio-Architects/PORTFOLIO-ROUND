import { useEffect, useRef } from 'react';
import type {
  CuratedHubDeck,
  HubTileBadgeKind,
} from '../../lib/investor-life/hub-deck.js';
import type {
  LifeSimState,
  PortfolioAllocation,
  StageReactionState,
} from '../../lib/investor-life/types.js';
import {
  InvestorLifeHubMoreSheet,
  type HubMoreFocusSection,
} from './InvestorLifeHubMoreSheet.tsx';

export interface InvestorLifeHubPanelProps {
  simState: LifeSimState;
  deck: CuratedHubDeck;
  stageReaction: StageReactionState | null;
  isAutoAdvancing: boolean;
  moreSheetOpen: boolean;
  moreSheetFocus: HubMoreFocusSection;
  moreSheetFocusKey: number;
  lifeChapterLabel: string;
  confirmRestart: boolean;
  onSetConfirmRestart: (val: boolean) => void;
  onOpenMoreSheet: (focus?: HubMoreFocusSection) => void;
  onCloseMoreSheet: () => void;
  onRunAction: (actionId: string) => void;
  onHoverAction?: (actionId: string | null, source?: 'pointer' | 'focus') => void;
  onFlushAutoAdvance: () => void;
  onApplyPreset: (allocation: PortfolioAllocation, presetLabel?: string) => void;
  onRestart: () => void;
}

function sanitizeReactionLine(text: string): string {
  return text.replace(/[—·:'‘’]/g, ' ').replace(/\s+/g, ' ').trim();
}

const CATEGORY_DOT_COLOR: Readonly<Record<HubTileBadgeKind, string>> = {
  work: 'var(--il-dio-slate)',
  money: 'var(--il-dio-ochre)',
  rel: 'var(--il-dio-coral)',
  rest: 'var(--il-dio-sage)',
};

function getHubTagToneClass(
  shortTag: string,
  isHighlighted: boolean,
  isUsed: boolean,
  isDisabled: boolean,
): string {
  if (isUsed || isDisabled) return 'text-[var(--ink-muted)]';
  if (shortTag === '현금 +' || shortTag === '부채 감소') return 'text-[var(--semantic-benefit)]';
  if (isHighlighted || shortTag === '열림') return 'text-[var(--accent-ink)]';
  if (shortTag === '무비용') return 'text-[var(--ink-muted)]';
  return 'text-[var(--ink-secondary)]';
}

export function InvestorLifeHubPanel({
  simState,
  deck,
  stageReaction,
  isAutoAdvancing,
  moreSheetOpen,
  moreSheetFocus,
  moreSheetFocusKey,
  lifeChapterLabel,
  confirmRestart,
  onSetConfirmRestart,
  onOpenMoreSheet,
  onCloseMoreSheet,
  onRunAction,
  onHoverAction,
  onFlushAutoAdvance,
  onApplyPreset,
  onRestart,
}: InvestorLifeHubPanelProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const moreToggleRef = useRef<HTMLButtonElement | null>(null);
  const prevMoreSheetOpenRef = useRef(moreSheetOpen);
  const prevActionsLeftRef = useRef(simState.actionsRemaining);
  const pendingHubFocusRecoveryRef = useRef(false);

  useEffect(() => {
    const wasOpen = prevMoreSheetOpenRef.current;
    prevMoreSheetOpenRef.current = moreSheetOpen;
    if (
      wasOpen &&
      !moreSheetOpen &&
      !isAutoAdvancing &&
      typeof document !== 'undefined' &&
      !document.querySelector('[data-testid="il-drawer"]') &&
      (!document.activeElement || document.activeElement === document.body)
    ) {
      moreToggleRef.current?.focus({ preventScroll: true });
    }
  }, [moreSheetOpen, isAutoAdvancing]);

  useEffect(() => {
    const prevLeft = prevActionsLeftRef.current;
    prevActionsLeftRef.current = simState.actionsRemaining;
    const shouldRecover =
      pendingHubFocusRecoveryRef.current || simState.actionsRemaining < prevLeft;
    pendingHubFocusRecoveryRef.current = false;
    if (
      !shouldRecover ||
      moreSheetOpen ||
      typeof document === 'undefined' ||
      document.querySelector('[data-testid="il-drawer"]')
    ) {
      return;
    }
    const active = document.activeElement as HTMLElement | null;
    const focusDropped =
      !active ||
      active === document.body ||
      (panelRef.current?.contains(active) &&
        active instanceof HTMLButtonElement &&
        active.disabled);
    if (!focusDropped) return;
    if (isAutoAdvancing) {
      panelRef.current
        ?.querySelector<HTMLElement>('[data-testid="il-hub-advance-skip-overlay"]')
        ?.focus({ preventScroll: true });
      return;
    }
    const nextEnabledTile = panelRef.current?.querySelector<HTMLElement>(
      '[data-testid="il-hub-tile-grid"] button:not([disabled])',
    );
    nextEnabledTile?.focus({ preventScroll: true });
  }, [simState.actionsRemaining, isAutoAdvancing, moreSheetOpen]);

  useEffect(() => {
    if (isAutoAdvancing || moreSheetOpen) {
      onHoverAction?.(null);
    }
  }, [isAutoAdvancing, moreSheetOpen, onHoverAction]);

  const actionsLeft = simState.actionsRemaining;
  const latestFeed = simState.lifeFeed[0];

  const reactionTitle = stageReaction
    ? stageReaction.summaryTitle
    : latestFeed
      ? sanitizeReactionLine(
          latestFeed.title.replace(new RegExp(`^${latestFeed.age}세\\s+`), '').trim() ||
            latestFeed.title,
        )
      : '';
  const reactionDetail = stageReaction
    ? stageReaction.summaryDetail
    : latestFeed
      ? sanitizeReactionLine(latestFeed.text)
      : '이번 시기 핵심 활동 하나를 골라 보세요';
  const reactionTone = stageReaction?.tone ?? latestFeed?.tone ?? 'neutral';
  const reactionDetailToneClass =
    reactionTone === 'positive'
      ? 'font-medium text-[var(--il-reaction-positive)]'
      : reactionTone === 'negative'
        ? 'font-medium text-[var(--semantic-pressure)]'
        : 'text-[var(--ink-secondary)]';
  const reactionAccentBarClass =
    reactionTone === 'positive'
      ? 'bg-[var(--semantic-benefit)]'
      : reactionTone === 'negative'
        ? 'bg-[var(--semantic-pressure)]'
        : 'bg-[var(--accent-border)]';

  return (
    <div
      ref={panelRef}
      data-testid="il-hub-panel"
      data-auto-advancing={isAutoAdvancing ? 'true' : 'false'}
      onClick={isAutoAdvancing && !moreSheetOpen ? onFlushAutoAdvance : undefined}
      className="relative flex min-h-0 flex-1 flex-col bg-[var(--surface-content)] px-3 py-1.5 md:px-6 md:py-3.5 lg:py-4"
    >
      {moreSheetOpen ? (
        <InvestorLifeHubMoreSheet
          simState={simState}
          overflowActions={deck.overflowActions}
          relationActions={deck.relationActions}
          focusSection={moreSheetFocus}
          focusRequestKey={moreSheetFocusKey}
          onRunAction={onRunAction}
          onApplyPreset={onApplyPreset}
          onClose={onCloseMoreSheet}
        />
      ) : (
        <>
          <div className="flex min-h-0 flex-1 flex-col md:mx-auto md:my-auto md:w-full md:max-w-[624px] md:flex-none lg:mx-0 lg:max-w-none">
            {/* Compact 1-Line Period Header + Single Focused Action Cue */}
            <div className="mb-1 flex shrink-0 items-center justify-between gap-2 md:mb-2 lg:mb-2.5">
              <div className="flex min-w-0 items-baseline gap-x-1.5 md:gap-x-2">
                <span
                  data-testid="il-card-year"
                  className="shrink-0 text-[15px] font-bold leading-none tracking-[-0.02em] text-[var(--accent-ink)] md:text-lg lg:text-xl"
                >
                  <span className="font-mono-num">{simState.year}</span>년
                </span>
                <span className="truncate font-editorial-serif text-[13.5px] font-bold leading-none text-[var(--ink-primary)] md:text-base lg:text-base">
                  {simState.profile.characterName}의{' '}
                  <span className="font-mono-num">{simState.age}</span>세
                </span>
              </div>

              <div
                data-testid="il-actions-remaining"
                className="flex shrink-0 items-center whitespace-nowrap text-[11px] font-semibold text-[var(--ink-secondary)] lg:text-xs"
              >
                <span className={isAutoAdvancing ? 'text-[var(--accent-ink)]' : 'text-[var(--ink-primary)]'}>
                  {isAutoAdvancing ? (
                    '다음 시기로 이동 중'
                  ) : actionsLeft > 0 ? (
                    <>
                      <span className="font-mono-num">{actionsLeft}</span>회 선택
                    </>
                  ) : (
                    '선택 완료'
                  )}
                </span>
              </div>
            </div>

            {/* Dynamic 1-Line Warm Paper Stage Whisper + Semantic Tick + Auto-Advance Progress */}
            <div
              data-testid="il-hub-reaction-line"
              className="relative mb-1.5 flex shrink-0 items-stretch gap-2 overflow-hidden border-y border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] px-2 py-1 text-[11px] leading-snug md:mb-2.5 md:gap-2.5 md:px-3 md:py-1.5 md:text-xs lg:mb-3 lg:py-2"
            >
              <span
                aria-hidden="true"
                className={`w-0.5 shrink-0 self-stretch rounded-[2px] ${reactionAccentBarClass}`}
              />
              <div className="flex min-w-0 flex-1 items-baseline justify-between gap-2">
                <div className="min-w-0 flex-1 truncate">
                  {reactionTitle && (
                    <span className="mr-1.5 font-bold text-[var(--ink-primary)]">
                      {reactionTitle}
                    </span>
                  )}
                  <span className={`tabular-num ${reactionDetailToneClass}`}>
                    {reactionDetail}
                  </span>
                </div>
                {isAutoAdvancing && (
                  <span className="shrink-0 text-[10.5px] font-bold text-[var(--accent-ink)] lg:text-xs">
                    탭해 바로 넘기기
                  </span>
                )}
              </div>
              {isAutoAdvancing && (
                <span
                  aria-hidden="true"
                  className="il-auto-advance-bar pointer-events-none absolute right-0 bottom-0 left-0 h-0.5 origin-left bg-[var(--brand-coral)]"
                />
              )}
            </div>

            {/* 2x3 Curated Life Action Cards (Stage-harmonized warm paper tiles, crisp top-down typography) */}
            <div className="relative flex min-h-0 flex-1 flex-col md:flex-none">
              <div
                data-testid="il-hub-tile-grid"
                onMouseLeave={() => onHoverAction?.(null)}
                className="grid min-h-0 flex-1 grid-cols-2 grid-rows-3 gap-1.5 md:flex-none md:gap-2.5"
              >
                {deck.primaryTiles.map((tile, idx) => {
                  const act = tile.action;
                  const isUsed = Boolean(act.alreadyUsed);
                  const isDisabled = Boolean(act.disabled);
                  const isBlocked = isAutoAdvancing || actionsLeft <= 0 || isDisabled || isUsed;
                  const isHighlighted = tile.highlighted && !isUsed && !isDisabled;

                  return (
                    <button
                      key={act.id}
                      type="button"
                      data-testid={`il-hub-action-${act.id}`}
                      data-hub-tile-slot={idx + 1}
                      data-hub-highlighted={isHighlighted ? 'true' : 'false'}
                      disabled={isBlocked}
                      title={isUsed ? tile.shortSub : (act.disabledReason ?? act.subtitle)}
                      onMouseEnter={!isBlocked ? () => onHoverAction?.(act.id, 'pointer') : undefined}
                      onMouseLeave={() => onHoverAction?.(null, 'pointer')}
                      onFocus={!isBlocked ? () => onHoverAction?.(act.id, 'focus') : undefined}
                      onBlur={() => onHoverAction?.(null, 'focus')}
                      onClick={(e) => {
                        e.stopPropagation();
                        onHoverAction?.(null, 'pointer');
                        pendingHubFocusRecoveryRef.current = true;
                        onRunAction(act.id);
                      }}
                      className={`group flex min-h-0 w-full flex-col justify-center gap-1 rounded-[2px] border px-2.5 py-1.5 text-left transition-colors duration-150 md:min-h-[92px] md:justify-start md:gap-1.5 md:px-3.5 md:py-2.5 lg:min-h-[102px] xl:min-h-[110px] ${
                        isUsed
                          ? 'cursor-default border-[var(--border-hairline)] bg-[var(--il-tint-soft)]'
                          : isDisabled
                            ? 'cursor-not-allowed border-[var(--border-hairline)] bg-[var(--il-tint-soft)]'
                            : isHighlighted
                              ? 'cursor-pointer border-[var(--accent-border)] border-t-2 border-t-[var(--brand-coral)] bg-[var(--il-accent-tint)] active:bg-[var(--il-dio-wall-alt)] hover:border-[var(--brand-coral)] hover:bg-[var(--il-accent-hover)]'
                              : 'cursor-pointer border-[var(--il-dio-floor-line)] bg-[var(--il-tint-soft)] active:bg-[var(--il-dio-wall-alt)] hover:border-[var(--border-strong)] hover:bg-[var(--il-dio-wall)]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1 text-[10px] leading-none md:text-[11px]">
                        <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-[var(--ink-muted)]">
                          <span
                            aria-hidden="true"
                            className="inline-block h-1.5 w-1.5 shrink-0 rounded-[2px]"
                            style={{
                              backgroundColor: isUsed || isDisabled
                                ? 'var(--border-strong)'
                                : CATEGORY_DOT_COLOR[tile.category],
                            }}
                          />
                          <span className="truncate">{tile.categoryLabel}</span>
                        </span>
                        {tile.shortTag && (
                          <span
                            className={`shrink-0 tabular-num font-bold ${getHubTagToneClass(
                              tile.shortTag,
                              isHighlighted,
                              isUsed,
                              isDisabled,
                            )}`}
                          >
                            {tile.shortTag}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div
                          className={`line-clamp-1 break-keep text-[12.5px] font-bold leading-tight md:line-clamp-2 md:text-sm md:leading-snug ${
                            isUsed
                              ? 'text-[var(--ink-muted)] line-through decoration-[var(--border-strong)]'
                              : isDisabled
                                ? 'text-[var(--ink-muted)]'
                                : 'text-[var(--ink-primary)]'
                          } ${!isBlocked ? 'group-hover:text-[var(--accent-ink)]' : ''}`}
                        >
                          {tile.shortTitle}
                        </div>
                        <p
                          data-il-hub-tile-sub
                          className={`mt-0.5 hidden break-keep text-[10.5px] leading-snug md:mt-1 md:line-clamp-2 md:text-xs ${
                            isUsed || isDisabled ? 'text-[var(--ink-muted)]' : 'text-[var(--ink-secondary)]'
                          }`}
                        >
                          {!isUsed && act.disabled && act.disabledReason ? act.disabledReason : tile.shortSub}
                        </p>
                      </div>

                      <span
                        aria-hidden="true"
                        data-il-hub-shortcut
                        className={`mt-auto hidden w-full text-right font-mono-num text-[10px] font-semibold leading-none lg:block ${
                          isBlocked
                            ? 'text-[var(--ink-muted)]'
                            : 'text-[var(--ink-muted)] group-hover:text-[var(--accent-ink)]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    </button>
                  );
                })}
              </div>

              {isAutoAdvancing && (
                <button
                  type="button"
                  data-testid="il-hub-advance-skip-overlay"
                  aria-label="바로 다음 시기로 넘어가기"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFlushAutoAdvance();
                  }}
                  className="absolute inset-0 z-10 cursor-pointer bg-transparent"
                />
              )}
            </div>
          </div>

          {/* Ultra-Slim 1-Line Footer */}
          <div
            data-il-card-footer
            className="mt-1.5 flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-1.5 text-[10.5px] text-[var(--ink-muted)] lg:mt-3 lg:pt-2.5 lg:text-xs"
          >
            <div className="min-w-0 truncate">
              <span className="truncate">{lifeChapterLabel}</span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap lg:gap-3">
              {!confirmRestart && (
                <button
                  ref={moreToggleRef}
                  type="button"
                  data-testid="il-hub-more-toggle"
                  aria-haspopup="dialog"
                  aria-expanded={moreSheetOpen}
                  disabled={isAutoAdvancing}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenMoreSheet('default');
                  }}
                  className="-my-1.5 inline-flex min-h-9 min-w-11 cursor-pointer items-center justify-center px-1.5 py-1.5 font-bold text-[var(--ink-primary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--accent-ink)] disabled:cursor-not-allowed disabled:text-[var(--ink-muted)] lg:my-0 lg:min-h-0 lg:min-w-0 lg:px-0 lg:py-0"
                >
                  더 보기
                </button>
              )}

              {confirmRestart ? (
                <span
                  data-testid="il-restart-confirm-group"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap"
                >
                  <span className="font-medium text-[var(--ink-secondary)]">다시 시작할까요?</span>
                  <button
                    type="button"
                    data-testid="il-restart-confirm-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRestart();
                    }}
                    className="-my-1.5 inline-flex min-h-9 cursor-pointer items-center rounded-[2px] px-2 py-1 font-bold text-[var(--semantic-pressure)] underline underline-offset-4 hover:bg-[var(--il-dio-wall)] lg:my-0 lg:min-h-0 lg:px-1.5 lg:py-0.5"
                  >
                    확인
                  </button>
                  <button
                    type="button"
                    data-testid="il-restart-cancel-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSetConfirmRestart(false);
                    }}
                    className="-my-1.5 inline-flex min-h-9 cursor-pointer items-center rounded-[2px] px-2 py-1 font-semibold text-[var(--ink-secondary)] hover:bg-[var(--il-dio-wall)] hover:text-[var(--ink-primary)] lg:my-0 lg:min-h-0 lg:px-1.5 lg:py-0.5"
                  >
                    취소
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="il-restart-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (simState.turnCount >= 1) {
                      onSetConfirmRestart(true);
                    } else {
                      onRestart();
                    }
                  }}
                  className="-my-1.5 inline-flex min-h-9 shrink-0 cursor-pointer items-center whitespace-nowrap px-1 py-1.5 font-semibold underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)] lg:my-0 lg:min-h-0 lg:px-0 lg:py-0"
                >
                  새 인생 다시 시작
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
