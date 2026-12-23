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
      className="relative flex min-h-0 flex-1 flex-col bg-transparent px-3 py-2 md:px-5 md:py-2.5 lg:px-5 lg:py-3"
    >
      <div data-il-tablet-col className="flex min-h-0 flex-1 flex-col">
        {/* Compact Unified Period Header + Market Pulse (Inline 1-Row on Desktop, Clean 2-Row on Mobile/Tablet) */}
        <div className="mb-1 flex shrink-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1 lg:mb-1.5 lg:flex-nowrap lg:gap-x-3">
          <div className="order-1 flex min-w-0 items-baseline gap-x-1.5 md:gap-2 lg:shrink-0">
            <span
              data-testid="il-card-year"
              className="shrink-0 text-[14.5px] font-bold leading-none tracking-[-0.02em] text-[var(--accent-ink)] md:text-base lg:text-lg"
            >
              <span className="font-mono-num">{simState.year}</span>년
            </span>
            <span className="truncate font-editorial-serif text-[13px] font-bold leading-none text-[var(--ink-primary)] lg:text-[15px]">
              {simState.profile.characterName}의{' '}
              <span className="font-mono-num">{simState.age}</span>세
            </span>
          </div>

          <div
            data-testid="il-actions-remaining"
            className="order-2 flex shrink-0 items-center whitespace-nowrap text-[11px] font-semibold text-[var(--ink-secondary)] lg:order-3 lg:text-xs"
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

          {/* 1-Line Market Pulse Strip + Bankruptcy Proximity Warning */}
          <div
            data-testid="il-hub-market-strip"
            className="order-3 flex min-w-0 basis-full items-baseline justify-between gap-2 border-t border-[var(--il-glass-border)] pt-1 text-[11px] leading-tight lg:order-2 lg:flex-1 lg:basis-auto lg:border-t-0 lg:border-l lg:pt-0 lg:pl-3 lg:text-xs"
          >
            <div className="flex min-w-0 items-baseline gap-x-2 truncate">
              <span className={`shrink-0 font-bold ${pulseRegimeToneClass}`}>
                {marketPulse.regimeLabel}
              </span>
              <span className="truncate border-l border-[var(--il-glass-border)] pl-2 text-[var(--ink-secondary)]">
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
        </div>

        {/* Dynamic 1-Line Hairline Stage Whisper + Auto-Advance Progress */}
        <div
          data-testid="il-hub-reaction-line"
          className="relative mb-1.5 flex shrink-0 items-baseline justify-between gap-2 overflow-hidden border-y border-[var(--il-glass-border)] bg-[var(--il-glass-band-bg)] px-2.5 py-1 text-[11px] leading-snug md:mb-2 md:py-1.5 md:text-xs"
        >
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
          {isAutoAdvancing && (
            <span
              aria-hidden="true"
              className="il-auto-advance-bar pointer-events-none absolute right-0 bottom-0 left-0 h-0.5 origin-left bg-[var(--brand-coral)]"
            />
          )}
        </div>

        {/* 3-Card Risk-Reward Grid: Horizontal 3-Column on Tablet/Desktop, Compact Vertical Stack on Mobile */}
        <div data-il-hub-grid-wrap className="relative flex min-h-0 flex-1 flex-col md:flex-none">
          <div
            data-testid="il-hub-tile-grid"
            onMouseLeave={() => onHoverAction?.(null)}
            className="grid min-h-0 flex-1 grid-cols-1 grid-rows-3 gap-1 md:flex-none md:grid-cols-3 md:grid-rows-1 md:gap-2.5"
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
                  className={`group flex min-h-0 w-full flex-col justify-between gap-0.5 rounded-lg border px-2.5 py-1.5 text-left transition-colors duration-150 md:gap-1.5 md:px-3 md:py-2.5 ${
                    isUsed
                      ? 'cursor-default border-[var(--il-glass-border)] bg-[var(--il-glass-band-bg)]'
                      : isDisabled
                        ? 'cursor-not-allowed border-[var(--il-glass-border)] bg-[var(--il-glass-band-bg)]'
                        : isHighlighted
                          ? 'cursor-pointer border-[var(--accent-border)] bg-[var(--il-glass-accent-bg)] active:bg-[var(--il-glass-accent-hover)] hover:border-[var(--brand-coral)] hover:bg-[var(--il-glass-accent-hover)]'
                          : 'cursor-pointer border-[var(--il-glass-border)] bg-[var(--il-glass-card-bg)] active:bg-[var(--il-glass-card-hover)] hover:border-[var(--border-strong)] hover:bg-[var(--il-glass-card-hover)]'
                  }`}
                >
                  <div className="flex w-full items-baseline justify-between gap-1.5 text-[10.5px] leading-none md:text-[11px]">
                    <span className="inline-flex min-w-0 items-baseline gap-1.5">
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
                    <span className="inline-flex shrink-0 items-baseline gap-1.5">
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
                      className={`line-clamp-1 break-keep text-[12.5px] font-bold leading-tight md:text-[14px] md:leading-snug ${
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
                      className={`mt-0.5 line-clamp-1 break-keep text-[10.5px] leading-snug md:mt-1 md:line-clamp-2 md:text-[11.5px] ${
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

      {/* Ultra-Slim 1-Line Footer */}
      <div
        data-il-card-footer
        className="mt-1.5 flex shrink-0 items-center justify-between gap-2 border-t border-[var(--il-glass-border)] pt-1.5 text-[10.5px] text-[var(--ink-muted)] lg:mt-2 lg:pt-1.5 lg:text-xs"
      >
        <div className="min-w-0 truncate">
          <span className="mr-1.5 font-semibold text-[var(--ink-secondary)]">{lifeChapterLabel}</span>
          <span className="hidden lg:inline">
            숫자키 <span className="font-mono-num">1</span>~<span className="font-mono-num">3</span>
          </span>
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
