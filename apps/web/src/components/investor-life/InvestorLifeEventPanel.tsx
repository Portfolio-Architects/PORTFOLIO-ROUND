import type { RefObject } from 'react';
import {
  deriveChoiceRiskTag,
  type EventChoiceRiskTone,
} from '../../lib/investor-life/choice-tags.js';
import {
  resolveChoiceLabel,
  resolveEventDescription,
  resolveEventTitle,
} from '../../lib/investor-life/engine-core.js';
import type { EventAtmosphere, ResultBeatPayload } from '../../lib/investor-life/story-immersion.js';
import type { LifeEventChoice, LifeSimState, LifeStats } from '../../lib/investor-life/types.js';
import {
  InvestorLifeResultBeatCard,
  ScrollMoreFadeHint,
} from './InvestorLifeTurnFeedback.tsx';

export interface InvestorLifeRestartControlProps {
  turnCount: number;
  confirmRestart: boolean;
  stopPropagation?: boolean;
  onSetConfirmRestart: (val: boolean) => void;
  onRestart: () => void;
}

export function InvestorLifeRestartControl({
  turnCount,
  confirmRestart,
  stopPropagation = false,
  onSetConfirmRestart,
  onRestart,
}: InvestorLifeRestartControlProps) {
  const stop = (e: React.MouseEvent) => {
    if (stopPropagation) e.stopPropagation();
  };

  if (confirmRestart) {
    return (
      <span
        data-testid="il-restart-confirm-group"
        onClick={stop}
        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap"
      >
        <span className="font-medium text-[var(--ink-secondary)]">다시 시작할까요?</span>
        <button
          type="button"
          data-testid="il-restart-confirm-btn"
          onClick={(e) => {
            stop(e);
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
            stop(e);
            onSetConfirmRestart(false);
          }}
          className="-my-1.5 inline-flex min-h-9 cursor-pointer items-center rounded-[2px] px-2 py-1 font-semibold text-[var(--ink-secondary)] hover:bg-[var(--il-dio-wall)] hover:text-[var(--ink-primary)] lg:my-0 lg:min-h-0 lg:px-1.5 lg:py-0.5"
        >
          취소
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      data-testid="il-restart-btn"
      onClick={(e) => {
        stop(e);
        if (turnCount >= 1) {
          onSetConfirmRestart(true);
        } else {
          onRestart();
        }
      }}
      className="-my-1.5 inline-flex min-h-9 shrink-0 cursor-pointer items-center whitespace-nowrap px-1 py-1.5 font-semibold underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)] lg:my-0 lg:min-h-0 lg:px-0 lg:py-0"
    >
      새 인생 다시 시작
    </button>
  );
}

const CHOICE_RISK_TONE_CLASS: Readonly<Record<EventChoiceRiskTone, string>> = {
  risk: 'font-bold text-[var(--semantic-pressure)]',
  growth: 'font-bold text-[var(--accent-ink)]',
  defense: 'font-bold text-[var(--semantic-benefit)]',
  neutral: 'font-semibold text-[var(--ink-muted)]',
};

export interface InvestorLifeEventPanelProps {
  simState: LifeSimState;
  pendingBeat: ResultBeatPayload | null;
  eventAtmosphere: EventAtmosphere;
  visibleChoices: readonly LifeEventChoice[];
  hasMoreChoicesBelow: boolean;
  eventScrollRef: RefObject<HTMLDivElement | null>;
  lifeChapterLabel: string;
  confirmRestart: boolean;
  getStatDisplay: (key: keyof LifeStats) => { label: string; shortLabel: string };
  onSetConfirmRestart: (val: boolean) => void;
  onChoose: (choiceId: string) => void;
  onDismissBeat: () => void;
  onRestart: () => void;
}

export function InvestorLifeEventPanel({
  simState,
  pendingBeat,
  eventAtmosphere,
  visibleChoices,
  hasMoreChoicesBelow,
  eventScrollRef,
  lifeChapterLabel,
  confirmRestart,
  getStatDisplay,
  onSetConfirmRestart,
  onChoose,
  onDismissBeat,
  onRestart,
}: InvestorLifeEventPanelProps) {
  const isCrisisEvent = eventAtmosphere === 'crisis';
  const isMilestoneEvent = eventAtmosphere === 'milestone';

  return (
    <div
      data-testid="il-event-card"
      data-il-atmosphere={
        pendingBeat
          ? pendingBeat.tone === 'negative'
            ? 'crisis'
            : 'milestone'
          : eventAtmosphere
      }
      className="flex min-h-0 flex-1 flex-col bg-[var(--surface-content)] px-3.5 py-2.5 md:px-7 md:py-4 lg:px-6 lg:py-5"
    >
      {pendingBeat ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <InvestorLifeResultBeatCard
            beat={pendingBeat}
            getStatDisplay={getStatDisplay}
            onDismiss={onDismissBeat}
          />
        </div>
      ) : (
        simState.currentEvent && (
          <>
            <div className="relative flex min-h-0 flex-1 flex-col">
              <div
                ref={eventScrollRef}
                data-il-panel-scroll
                className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
              >
                <div
                  data-il-story-flow
                  data-il-tablet-col
                  className="shrink-0 md:py-2 lg:py-2"
                >
                  <div data-il-prompt-body className="shrink-0">
                    {(isCrisisEvent || isMilestoneEvent) && (
                      <div
                        aria-hidden="true"
                        data-il-atmosphere-rule={eventAtmosphere}
                        className={`mb-1.5 hidden h-0.5 w-7 sm:block md:mb-2 lg:mb-2.5 ${
                          isCrisisEvent
                            ? 'bg-[var(--semantic-pressure)]'
                            : 'bg-[var(--brand-coral)]'
                        }`}
                      />
                    )}
                    <div
                      data-il-card-dateline
                      className="mb-1 flex flex-wrap items-baseline gap-x-2 md:mb-2"
                    >
                      <span
                        data-testid="il-card-year"
                        data-il-card-year
                        className={`text-[16px] font-bold leading-none tracking-[-0.02em] md:text-lg lg:text-xl ${
                          isCrisisEvent
                            ? 'text-[var(--semantic-pressure)]'
                            : isMilestoneEvent
                              ? 'text-[var(--accent-ink)]'
                              : 'text-[var(--ink-primary)]'
                        }`}
                      >
                        <span className="font-mono-num">{simState.year}</span>년
                      </span>
                      <span
                        data-il-card-era
                        className={`text-[11.5px] leading-none md:text-xs ${
                          isCrisisEvent
                            ? 'font-bold text-[var(--semantic-pressure)]'
                            : isMilestoneEvent
                              ? 'font-semibold text-[var(--accent-ink)]'
                              : 'font-medium text-[var(--ink-secondary)]'
                        }`}
                      >
                        {simState.currentMarket.eraTag}
                      </span>
                    </div>
                    <h2
                      data-testid="il-event-title"
                      className="font-editorial-serif break-keep text-[15.5px] font-bold leading-snug tracking-[-0.02em] text-[var(--ink-primary)] md:text-lg lg:text-xl"
                    >
                      {resolveEventTitle(simState.currentEvent, simState, simState.currentMarket)}
                    </h2>
                    <p
                      data-il-event-desc
                      className="mt-1 break-keep text-[12px] leading-normal text-[var(--ink-secondary)] md:mt-2 md:text-sm md:leading-relaxed lg:mt-3"
                    >
                      {resolveEventDescription(
                        simState.currentEvent,
                        simState,
                        simState.currentMarket,
                      )}
                    </p>
                  </div>

                  <div data-il-choices-block className="mt-2.5 shrink-0 pt-1 md:mt-4 lg:mt-4">
                    <div
                      data-il-choices-list
                      data-choice-count={visibleChoices.length}
                      className={`flex flex-col border-t ${
                        isCrisisEvent
                          ? ''
                          : isMilestoneEvent
                            ? 'border-[var(--accent-border)]'
                            : 'border-[var(--border-hairline)]'
                      }`}
                      style={
                        isCrisisEvent
                          ? { borderColor: 'var(--semantic-pressure)' }
                          : undefined
                      }
                    >
                      {visibleChoices.map((choice, idx) => {
                        const riskTag = deriveChoiceRiskTag(
                          simState.currentEvent!,
                          choice,
                          simState,
                          simState.currentMarket,
                        );
                        return (
                          <button
                            key={choice.id}
                            type="button"
                            data-testid={`il-choice-${idx}`}
                            data-choice-id={choice.id}
                            onClick={() => onChoose(choice.id)}
                            className="group flex w-full cursor-pointer items-stretch gap-2 rounded-none border-0 border-b border-[var(--border-hairline)] bg-[var(--surface-content)] px-1 py-2.5 text-left transition-colors duration-150 active:bg-[var(--il-dio-wall-alt)] hover:bg-[var(--il-dio-wall)] md:gap-2.5 md:px-1.5 lg:py-3"
                          >
                            <span
                              aria-hidden="true"
                              data-il-choice-nib
                              className="w-0.5 shrink-0 self-stretch rounded-[2px] bg-transparent transition-colors duration-150"
                            />
                            <span
                              aria-hidden="true"
                              data-il-choice-idx
                              className="w-4 shrink-0 self-baseline font-mono-num text-[11.5px] font-bold text-[var(--ink-muted)] transition-colors md:text-xs"
                            >
                              {idx + 1}
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5 self-baseline">
                              <span
                                data-il-choice-label
                                className="break-keep text-[12.5px] font-semibold leading-snug text-[var(--ink-primary)] transition-colors md:text-sm md:font-bold"
                              >
                                {resolveChoiceLabel(choice, simState, simState.currentMarket)}
                              </span>
                              <span
                                data-il-choice-risk-tag={riskTag.tone}
                                className={`text-[10.5px] leading-none md:text-[11.5px] ${CHOICE_RISK_TONE_CLASS[riskTag.tone]}`}
                              >
                                {riskTag.label}
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              data-il-choice-chev
                              className={`hidden shrink-0 self-center pr-0.5 text-[13px] font-semibold opacity-0 transition-transform duration-150 lg:inline ${
                                isCrisisEvent
                                  ? 'text-[var(--semantic-pressure)]'
                                  : 'text-[var(--accent-ink)]'
                              }`}
                            >
                              ›
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
              <ScrollMoreFadeHint visible={hasMoreChoicesBelow} />
            </div>

            <div
              data-il-card-footer
              className="mt-1.5 flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-1.5 text-[10.5px] text-[var(--ink-muted)] lg:mt-2 lg:pt-2 lg:text-xs"
            >
              <span className="min-w-0 truncate">
                <span className="mr-1.5 font-semibold text-[var(--ink-secondary)]">
                  {lifeChapterLabel}
                </span>
                <span className="hidden lg:inline">
                  숫자키 <span className="font-mono-num">1</span>~
                  <span className="font-mono-num">{visibleChoices.length}</span>
                </span>
              </span>
              <InvestorLifeRestartControl
                turnCount={simState.turnCount}
                confirmRestart={confirmRestart}
                onSetConfirmRestart={onSetConfirmRestart}
                onRestart={onRestart}
              />
            </div>
          </>
        )
      )}
    </div>
  );
}
