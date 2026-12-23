import { useEffect, useRef } from 'react';
import {
  buildHubMarketPulseLine,
  type CuratedHubDeck,
} from '../../lib/investor-life/hub-deck.js';
import { sanitizeLineText } from '../../lib/investor-life/stage-reaction.js';
import type {
  HubCardRole,
  LifeSimState,
  StageReactionState,
} from '../../lib/investor-life/types.js';
import { InvestorLifeRestartControl } from './InvestorLifeEventPanel.tsx';

export interface InvestorLifeHubPanelProps {
  simState: LifeSimState;
  deck: CuratedHubDeck;
  stageReaction: StageReactionState | null;
  isAutoAdvancing: boolean;
  lifeChapterLabel: string;
  confirmRestart: boolean;
  onSetConfirmRestart: (val: boolean) => void;
  onRunAction: (actionId: string) => void;
  onHoverAction?: (actionId: string | null, source?: 'pointer' | 'focus') => void;
  onFlushAutoAdvance: () => void;
  onRestart: () => void;
}

const ROLE_BORDER_COLOR: Readonly<Record<HubCardRole, string>> = {
  attack: 'var(--semantic-pressure)',
  steady: 'var(--accent-ink)',
  defense: 'var(--semantic-benefit)',
};

const ROLE_TEXT_CLASS: Readonly<Record<HubCardRole, string>> = {
  attack: 'text-[var(--semantic-pressure)]',
  steady: 'text-[var(--accent-ink)]',
  defense: 'text-[var(--semantic-benefit)]',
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
  lifeChapterLabel,
  confirmRestart,
  onSetConfirmRestart,
  onRunAction,
  onHoverAction,
  onFlushAutoAdvance,
  onRestart,
}: InvestorLifeHubPanelProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const prevActionsLeftRef = useRef(simState.actionsRemaining);
  const pendingHubFocusRecoveryRef = useRef(false);

  useEffect(() => {
    const prevLeft = prevActionsLeftRef.current;
    prevActionsLeftRef.current = simState.actionsRemaining;
    const shouldRecover =
      pendingHubFocusRecoveryRef.current || simState.actionsRemaining < prevLeft;
    pendingHubFocusRecoveryRef.current = false;
    if (
      !shouldRecover ||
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
  }, [simState.actionsRemaining, isAutoAdvancing]);

  useEffect(() => {
    if (isAutoAdvancing) {
      onHoverAction?.(null);
    }
  }, [isAutoAdvancing, onHoverAction]);

  const actionsLeft = simState.actionsRemaining;
  const latestFeed = simState.lifeFeed[0];
  const marketPulse = buildHubMarketPulseLine(simState);

  const reactionTitle = stageReaction
    ? stageReaction.summaryTitle
    : latestFeed
      ? sanitizeLineText(
          latestFeed.title.replace(new RegExp(`^${latestFeed.age}세\\s+`), '').trim() ||
            latestFeed.title,
        )
      : '';
  const reactionDetail = stageReaction
    ? stageReaction.summaryDetail
    : latestFeed
      ? sanitizeLineText(latestFeed.text)
      : '공격과 축적, 방어 중 이번 시기의 방향을 고릅니다';
  const reactionTone = stageReaction?.tone ?? latestFeed?.tone ?? 'neutral';
  const reactionDetailToneClass =
    reactionTone === 'positive'
      ? 'font-medium'
      : reactionTone === 'negative'
        ? 'font-medium text-[var(--semantic-pressure)]'
        : 'text-[var(--ink-secondary)]';
  const reactionAccentBarClass =
    reactionTone === 'positive'
      ? 'bg-[var(--semantic-benefit)]'
      : reactionTone === 'negative'
        ? 'bg-[var(--semantic-pressure)]'
        : 'bg-[var(--accent-border)]';
  const pulseRegimeToneClass =
    marketPulse.tone === 'pressure'
      ? 'text-[var(--semantic-pressure)]'
      : marketPulse.tone === 'benefit'
        ? 'text-[var(--semantic-benefit)]'
        : 'text-[var(--ink-primary)]';

  return (
    <div
      ref={panelRef}
      data-testid="il-hub-panel"
      data-auto-advancing={isAutoAdvancing ? 'true' : 'false'}
      onClick={isAutoAdvancing ? onFlushAutoAdvance : undefined}
      className="relative flex min-h-0 flex-1 flex-col bg-[var(--surface-content)] px-3 py-1.5 md:px-6 md:py-3 lg:py-4"
    >
      <div data-il-tablet-col className="flex min-h-0 flex-1 flex-col">
        {/* Compact 1-Line Period Header + Action Cue */}
        <div className="mb-1 flex shrink-0 items-center justify-between gap-2 md:mb-2">
          <div className="flex min-w-0 items-baseline gap-x-1.5 md:gap-2">
            <span
              data-testid="il-card-year"
              className="shrink-0 text-[15px] font-bold leading-none tracking-[-0.02em] text-[var(--accent-ink)] md:text-lg lg:text-xl"
            >
              <span className="font-mono-num">{simState.year}</span>년
            </span>
            <span className="truncate font-editorial-serif text-[13.5px] font-bold leading-none text-[var(--ink-primary)] lg:text-base">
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

        {/* 1-Line Market Pulse Strip + Bankruptcy Proximity Warning */}
        <div
          data-testid="il-hub-market-strip"
          className="mb-1 flex shrink-0 items-baseline justify-between gap-2 border-t border-[var(--il-dio-floor-line)] pt-1 text-[11px] leading-tight md:mb-1.5 md:pt-1.5 md:text-xs"
        >
          <div className="flex min-w-0 items-baseline gap-x-2 truncate">
            <span className={`shrink-0 font-bold ${pulseRegimeToneClass}`}>
              {marketPulse.regimeLabel}
            </span>
            <span className="truncate border-l border-[var(--il-dio-floor-line)] pl-2 text-[var(--ink-secondary)]">
              {marketPulse.rateLabel}{' '}
              <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                {marketPulse.rateValue}
              </span>{' '}
              {marketPulse.housingLabel}{' '}
              <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                {marketPulse.housingValue}
              </span>
            </span>
          </div>
          {marketPulse.dangerWarning && (
            <span
              data-testid="il-bankruptcy-warning"
              className="shrink-0 whitespace-nowrap font-bold text-[var(--semantic-pressure)]"
            >
              {marketPulse.dangerWarning}
            </span>
          )}
        </div>

        {/* Dynamic 1-Line Warm Paper Stage Whisper + Semantic Tick + Auto-Advance Progress */}
        <div
          data-testid="il-hub-reaction-line"
          className="relative mb-1.5 flex shrink-0 items-stretch gap-2 overflow-hidden border-y border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] px-2 py-1 text-[11px] leading-snug md:mb-2.5 md:gap-2.5 md:px-3 md:py-2 md:text-xs"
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
              <span
                className={`tabular-num ${reactionDetailToneClass}`}
                style={
                  reactionTone === 'positive'
                    ? { color: 'var(--il-reaction-positive)' }
                    : undefined
                }
              >
                {reactionDetail}
              </span>
            </div>
            {isAutoAdvancing && (
              <span className="shrink-0 text-[10.5px] font-bold text-[var(--accent-ink)] lg:text-xs">
                <span className="sm:hidden">탭 넘기기</span>
                <span className="hidden sm:inline">탭해 바로 넘기기</span>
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

        {/* 3-Card Risk-Reward Vertical Stack (Attack / Steady / Defense) */}
        <div className="relative flex min-h-0 flex-1 flex-col md:flex-none">
          <div
            data-testid="il-hub-tile-grid"
            onMouseLeave={() => onHoverAction?.(null)}
            className="grid min-h-0 flex-1 grid-cols-1 grid-rows-3 gap-1.5 md:flex-none md:gap-2.5"
          >
            {deck.primaryTiles.map((tile, idx) => {
              const act = tile.action;
              const isUsed = Boolean(act.alreadyUsed);
              const isDisabled = Boolean(act.disabled);
              const isBlocked = isAutoAdvancing || actionsLeft <= 0 || isDisabled || isUsed;
              const isHighlighted = tile.highlighted && !isUsed && !isDisabled;
              const isBankruptcyRisk = tile.riskHint === '파산 주의';

              return (
                <button
                  key={act.id}
                  type="button"
                  data-testid={`il-hub-action-${act.id}`}
                  data-hub-tile-slot={idx + 1}
                  data-hub-role={tile.role}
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
                  style={{
                    borderLeftColor:
                      isUsed || isDisabled
                        ? 'var(--border-strong)'
                        : ROLE_BORDER_COLOR[tile.role],
                  }}
                  className={`group flex min-h-0 w-full flex-col justify-center gap-0.5 rounded-[2px] border border-l-2 px-2.5 py-1.5 text-left transition-colors duration-150 md:gap-1.5 md:px-3.5 md:py-3 ${
                    isUsed
                      ? 'cursor-default border-[var(--border-hairline)] bg-[var(--il-tint-soft)]'
                      : isDisabled
                        ? 'cursor-not-allowed border-[var(--border-hairline)] bg-[var(--il-tint-soft)]'
                        : isHighlighted
                          ? 'cursor-pointer border-[var(--accent-border)] bg-[var(--il-accent-tint)] active:bg-[var(--il-dio-wall-alt)] hover:border-[var(--brand-coral)] hover:bg-[var(--il-accent-hover)]'
                          : 'cursor-pointer border-[var(--il-dio-floor-line)] bg-[var(--il-tint-soft)] active:bg-[var(--il-dio-wall-alt)] hover:border-[var(--border-strong)] hover:bg-[var(--il-dio-wall)]'
                  }`}
                >
                  <div className="flex w-full items-baseline justify-between gap-2 text-[10.5px] leading-none md:text-[11.5px]">
                    <span className="inline-flex min-w-0 items-baseline gap-2">
                      <span
                        className={`shrink-0 font-bold ${
                          isUsed || isDisabled
                            ? 'text-[var(--ink-muted)]'
                            : ROLE_TEXT_CLASS[tile.role]
                        }`}
                      >
                        {tile.roleLabel}
                      </span>
                      <span
                        data-il-hub-risk-hint
                        className={`truncate font-semibold ${
                          isUsed || isDisabled
                            ? 'text-[var(--ink-muted)]'
                            : isBankruptcyRisk
                              ? 'text-[var(--semantic-pressure)]'
                              : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        {tile.riskHint}
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-baseline gap-2">
                      {tile.shortTag && (
                        <span
                          className={`tabular-num font-bold ${getHubTagToneClass(
                            tile.shortTag,
                            isHighlighted,
                            isUsed,
                            isDisabled,
                          )}`}
                        >
                          {tile.shortTag}
                        </span>
                      )}
                      <span
                        aria-hidden="true"
                        data-il-hub-shortcut
                        className={`hidden font-mono-num text-[10.5px] font-semibold leading-none lg:inline ${
                          isBlocked
                            ? 'text-[var(--ink-muted)]'
                            : 'text-[var(--ink-muted)] group-hover:text-[var(--accent-ink)]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div
                      className={`line-clamp-1 break-keep text-[13px] font-bold leading-tight md:text-[15px] md:leading-snug ${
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
                      className={`mt-0.5 line-clamp-1 break-keep text-[11px] leading-snug md:mt-1 md:line-clamp-2 md:text-xs ${
                        isUsed || isDisabled ? 'text-[var(--ink-muted)]' : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      {!isUsed && act.disabled && act.disabledReason ? act.disabledReason : tile.shortSub}
                    </p>
                  </div>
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

      {/* Ultra-Slim 1-Line Footer (No More Sheet) */}
      <div
        data-il-card-footer
        className="mt-1.5 flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-1.5 text-[10.5px] text-[var(--ink-muted)] lg:mt-3 lg:pt-2.5 lg:text-xs"
      >
        <div className="min-w-0 truncate">
          <span className="truncate">{lifeChapterLabel}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap lg:gap-3">
          <InvestorLifeRestartControl
            turnCount={simState.turnCount}
            confirmRestart={confirmRestart}
            stopPropagation
            onSetConfirmRestart={onSetConfirmRestart}
            onRestart={onRestart}
          />
        </div>
      </div>
    </div>
  );
}
