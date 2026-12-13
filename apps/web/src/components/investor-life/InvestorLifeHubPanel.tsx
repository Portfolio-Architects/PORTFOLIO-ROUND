import { ACTIONS_PER_PERIOD } from '../../lib/investor-life/engine-core.js';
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
  onSkipRemainingAndAdvance: () => void;
  onFlushAutoAdvance: () => void;
  onApplyPreset: (allocation: PortfolioAllocation, presetLabel?: string) => void;
  onRestart: () => void;
}

function sanitizeReactionLine(text: string): string {
  return text.replace(/[—·:'‘’]/g, ' ').replace(/\s+/g, ' ').trim();
}

const CATEGORY_DOT_CLASS: Readonly<Record<HubTileBadgeKind, string>> = {
  work: 'bg-[var(--il-dio-slate,#5e748b)]',
  money: 'bg-[var(--il-dio-ochre,#c89c5c)]',
  rel: 'bg-[var(--il-dio-coral,#d96b4f)]',
  rest: 'bg-[var(--il-dio-sage,#6e8f7b)]',
};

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
  onSkipRemainingAndAdvance,
  onFlushAutoAdvance,
  onApplyPreset,
  onRestart,
}: InvestorLifeHubPanelProps) {
  const actionsLeft = simState.actionsRemaining;
  const completedCount = Math.max(0, Math.min(ACTIONS_PER_PERIOD, ACTIONS_PER_PERIOD - actionsLeft));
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
      : '이번 시기 할 일 두 가지를 골라 보세요';
  const reactionTone = stageReaction?.tone ?? latestFeed?.tone ?? 'neutral';
  const reactionDetailToneClass =
    reactionTone === 'positive'
      ? 'font-medium text-[var(--il-reaction-positive)]'
      : reactionTone === 'negative'
        ? 'font-medium text-[var(--semantic-pressure)]'
        : 'text-[var(--ink-secondary)]';

  return (
    <div
      data-testid="il-hub-panel"
      data-auto-advancing={isAutoAdvancing ? 'true' : 'false'}
      onClick={isAutoAdvancing && !moreSheetOpen ? onFlushAutoAdvance : undefined}
      className="relative flex min-h-0 flex-1 flex-col bg-[var(--surface-content)] px-3 py-1.5 lg:px-5 lg:py-3.5"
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
          {/* Compact 1-Line Period Header + 2-Dot Progress */}
          <div className="mb-1 flex shrink-0 items-center justify-between gap-2 lg:mb-2">
            <div className="flex min-w-0 items-baseline gap-x-1.5 lg:gap-x-2">
              <span
                data-testid="il-card-year"
                className="shrink-0 text-[15px] font-bold leading-none tracking-[-0.02em] text-[var(--accent-ink)] lg:text-[20px]"
              >
                <span className="font-mono-num">{simState.year}</span>년
              </span>
              <span className="truncate font-editorial-serif text-[13.5px] font-bold leading-none text-[var(--ink-primary)] lg:text-[16.5px]">
                {simState.profile.characterName}의{' '}
                <span className="font-mono-num">{simState.age}</span>세
              </span>
            </div>

            <div
              data-testid="il-actions-remaining"
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold text-[var(--ink-secondary)] lg:text-xs"
            >
              <span aria-hidden="true" className="inline-flex items-center gap-1">
                {Array.from({ length: ACTIONS_PER_PERIOD }, (_, idx) => (
                  <span
                    key={idx}
                    className={`inline-block h-1.5 w-1.5 rounded-[3px] transition-colors ${
                      idx < completedCount
                        ? 'bg-[var(--brand-coral)]'
                        : 'bg-[var(--border-strong)]/65'
                    }`}
                  />
                ))}
              </span>
              <span className={isAutoAdvancing ? 'text-[var(--accent-ink)]' : 'text-[var(--ink-primary)]'}>
                {isAutoAdvancing ? (
                  '다음 시기로 이동 중'
                ) : actionsLeft >= 2 ? (
                  <>
                    <span className="font-mono-num">{actionsLeft}</span>개 선택
                  </>
                ) : actionsLeft === 1 ? (
                  <>
                    <span className="font-mono-num">1</span>개 더 선택
                  </>
                ) : (
                  '선택 완료'
                )}
              </span>
            </div>
          </div>

          {/* Dynamic 1-Line Outcome Summary */}
          <div
            data-testid="il-hub-reaction-line"
            className="mb-1.5 flex shrink-0 items-baseline justify-between gap-2 border-y border-[var(--border-hairline)] py-1 text-[11px] leading-[1.3] lg:mb-2.5 lg:py-1.5 lg:text-[12px]"
          >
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
              <span className="shrink-0 text-[10.5px] font-bold text-[var(--accent-ink)] lg:text-[11px]">
                탭해 바로 넘기기
              </span>
            )}
          </div>

          {/* 2x3 Curated Action Tiles (Zero scroll on mobile 360x640+ and balanced cards on desktop) */}
          <div className="relative flex min-h-0 flex-1 flex-col lg:justify-start">
            <div
              data-testid="il-hub-tile-grid"
              className="grid min-h-0 flex-1 grid-cols-2 grid-rows-3 gap-1.5 lg:flex-none lg:grid-rows-3 lg:gap-2.5"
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
                    onClick={(e) => {
                      e.stopPropagation();
                      onRunAction(act.id);
                    }}
                    className={`group flex min-h-0 w-full flex-col justify-between rounded-sm border px-2 py-1 [@media(min-height:700px)]:py-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-ink)] lg:min-h-[104px] lg:px-3.5 lg:py-3 xl:min-h-[116px] ${
                      isUsed
                        ? 'cursor-default border-[var(--border-hairline)] bg-[var(--surface-recessed)]/40 opacity-55'
                        : isDisabled
                          ? 'cursor-not-allowed border-[var(--border-hairline)] bg-[var(--surface-recessed)]/30 opacity-50'
                          : isHighlighted
                            ? 'cursor-pointer border-[var(--brand-coral)] bg-[var(--surface-recessed)]/55 active:bg-[var(--surface-recessed)] [@media(hover:hover)]:hover:bg-[var(--surface-recessed)]'
                            : 'cursor-pointer border-[var(--border-hairline)] bg-[var(--surface-content)] active:bg-[var(--surface-recessed)] [@media(hover:hover)]:hover:border-[var(--border-strong)] [@media(hover:hover)]:hover:bg-[var(--surface-recessed)]/55'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1 text-[10px] leading-none lg:text-[11px]">
                      <span className="inline-flex min-w-0 items-center gap-1 font-bold text-[var(--ink-muted)]">
                        <span
                          aria-hidden="true"
                          className={`inline-block h-1.5 w-1.5 shrink-0 rounded-[3px] ${CATEGORY_DOT_CLASS[tile.category]}`}
                        />
                        <span className="truncate">{tile.categoryLabel}</span>
                        <span
                          aria-hidden="true"
                          className="hidden font-mono-num text-[10px] font-semibold text-[var(--ink-muted)]/70 lg:inline"
                        >
                          {idx + 1}
                        </span>
                      </span>
                      {tile.shortTag && (
                        <span
                          className={`shrink-0 tabular-num font-bold ${
                            isUsed || isDisabled
                              ? 'text-[var(--ink-muted)]'
                              : isHighlighted || tile.shortTag === '열림'
                                ? 'text-[var(--accent-ink)]'
                                : 'text-[var(--ink-secondary)]'
                          }`}
                        >
                          {tile.shortTag}
                        </span>
                      )}
                    </div>

                    <div className="mt-0.5 min-w-0">
                      <div
                        className={`line-clamp-1 break-keep text-[12px] font-bold leading-[1.24] text-[var(--ink-primary)] lg:line-clamp-2 lg:text-[13.5px] lg:leading-[1.3] ${
                          !isBlocked ? '[@media(hover:hover)]:group-hover:text-[var(--accent-ink)]' : ''
                        }`}
                      >
                        {tile.shortTitle}
                      </div>
                      <p className="mt-0.5 hidden break-keep text-[11px] leading-[1.35] text-[var(--ink-secondary)] lg:line-clamp-2">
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

          {/* Ultra-Slim 1-Line Footer */}
          <div
            data-il-card-footer
            className="mt-1.5 flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-1.5 text-[10.5px] text-[var(--ink-muted)] lg:mt-auto lg:pt-2.5 lg:text-[11px]"
          >
            <div className="min-w-0 truncate">
              {actionsLeft < ACTIONS_PER_PERIOD && !isAutoAdvancing ? (
                <button
                  type="button"
                  data-testid="il-hub-skip-advance"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSkipRemainingAndAdvance();
                  }}
                  className="cursor-pointer font-bold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current"
                >
                  바로 다음 시기로
                </button>
              ) : (
                <span className="truncate">{lifeChapterLabel}</span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2.5 whitespace-nowrap lg:gap-3">
              <button
                type="button"
                data-testid="il-hub-more-toggle"
                disabled={isAutoAdvancing}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenMoreSheet('default');
                }}
                className="cursor-pointer font-bold text-[var(--ink-primary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--accent-ink)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                더 보기
              </button>

              {confirmRestart ? (
                <span
                  data-testid="il-restart-confirm-group"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap"
                >
                  <span className="font-medium text-[var(--ink-secondary)]">다시 시작할까요?</span>
                  <button
                    type="button"
                    data-testid="il-restart-confirm-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRestart();
                    }}
                    className="cursor-pointer font-bold text-[var(--semantic-pressure)] underline underline-offset-4 hover:opacity-80"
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
                    className="cursor-pointer font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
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
                  className="shrink-0 cursor-pointer whitespace-nowrap font-semibold underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)]"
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
