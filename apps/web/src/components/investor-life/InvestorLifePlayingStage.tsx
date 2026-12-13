import { useEffect, useMemo, useState } from 'react';
import { deriveDioramaSceneFromState } from '../../lib/investor-life/avatar-diorama.js';
import { REGION_META } from '../../lib/investor-life/birth.js';
import {
  canQuickBuyHome,
  computeNetWorthMan,
  getVisibleChoices,
  resolveChoiceLabel,
  resolveEventDescription,
  resolveEventTitle,
} from '../../lib/investor-life/engine-core.js';
import {
  getAdaptiveCityLabel,
  getAdaptiveHousingLabel,
  getAdaptiveStatLabels,
  getInvestDepthTier,
} from '../../lib/investor-life/era-context.js';
import {
  buildCuratedHubDeck,
  reconcileFrozenHubDeck,
  type CuratedHubDeck,
  type CuratedHubTile,
} from '../../lib/investor-life/hub-deck.js';
import {
  deriveActiveForeshadowing,
  deriveEventMemoryLine,
  detectEventAtmosphere,
  getLifeChapter,
  type ResultBeatPayload,
} from '../../lib/investor-life/story-immersion.js';
import type {
  LifeSimState,
  LifeStats,
  PortfolioAllocation,
  StageReactionState,
} from '../../lib/investor-life/types.js';
import { InvestorLifeDioramaStage } from './InvestorLifeDioramaSvg.tsx';
import { InvestorLifeDrawer, type DrawerTabId } from './InvestorLifeDrawer.tsx';
import type { HubMoreFocusSection } from './InvestorLifeHubMoreSheet.tsx';
import { InvestorLifeHubPanel } from './InvestorLifeHubPanel.tsx';
import { InvestorLifeHud } from './InvestorLifeHud.tsx';
import {
  InvestorLifeResultBeatCard,
  InvestorLifeTurnFeedbackBar,
} from './InvestorLifeTurnFeedback.tsx';

export interface InvestorLifePlayingStageProps {
  simState: LifeSimState;
  pendingBeat: ResultBeatPayload | null;
  stageReaction: StageReactionState | null;
  isAutoAdvancing: boolean;
  onDismissBeat: () => void;
  onChoose: (choiceId: string) => void;
  onRunHubAction: (actionId: string) => void;
  onSkipRemainingAndAdvance: () => void;
  onFlushAutoAdvance: () => void;
  onApplyPreset: (allocation: PortfolioAllocation, presetLabel?: string) => void;
  onAdjustAllocation: (key: keyof PortfolioAllocation, delta: number) => void;
  onQuickBuyHome: () => void;
  onQuickSellHome: () => void;
  onRestart: () => void;
}

export default function InvestorLifePlayingStage({
  simState,
  pendingBeat,
  stageReaction,
  isAutoAdvancing,
  onDismissBeat,
  onChoose,
  onRunHubAction,
  onSkipRemainingAndAdvance,
  onFlushAutoAdvance,
  onApplyPreset,
  onAdjustAllocation,
  onQuickBuyHome,
  onQuickSellHome,
  onRestart,
}: InvestorLifePlayingStageProps) {
  const [activeDrawer, setActiveDrawer] = useState<DrawerTabId | 'none'>('none');
  const [chronicleSubTab, setChronicleSubTab] = useState<'log' | 'ledger'>('log');
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [moreSheetFocus, setMoreSheetFocus] = useState<HubMoreFocusSection>('default');
  const [moreSheetFocusKey, setMoreSheetFocusKey] = useState(0);
  const [confirmRestart, setConfirmRestart] = useState(false);

  // Body scroll lock & Escape dismissal while unified drawer is open
  useEffect(() => {
    if (activeDrawer === 'none' || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setActiveDrawer('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeDrawer]);

  useEffect(() => {
    if (!confirmRestart) return;
    const timer = window.setTimeout(() => setConfirmRestart(false), 4000);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setConfirmRestart(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [confirmRestart]);

  const isHubMode = !pendingBeat && simState.turnMode === 'hub' && !simState.currentEvent;

  // Period-frozen 6-tile snapshot so 1st selection never causes tiles to jump before 2nd pick
  const hubEntryKey = isHubMode
    ? `${simState.profile.seed}:${simState.year}:${simState.age}:${simState.seenEventIds.length}`
    : null;
  const [frozenDeckState, setFrozenDeckState] = useState<{
    key: string;
    primaryTiles: CuratedHubTile[];
  } | null>(() =>
    hubEntryKey
      ? { key: hubEntryKey, primaryTiles: buildCuratedHubDeck(simState).primaryTiles }
      : null,
  );

  let activeFrozenPrimary: CuratedHubTile[] | null = null;
  if (hubEntryKey) {
    if (!frozenDeckState || frozenDeckState.key !== hubEntryKey) {
      const freshPrimary = buildCuratedHubDeck(simState).primaryTiles;
      setFrozenDeckState({ key: hubEntryKey, primaryTiles: freshPrimary });
      activeFrozenPrimary = freshPrimary;
    } else {
      activeFrozenPrimary = frozenDeckState.primaryTiles;
    }
  } else if (frozenDeckState !== null) {
    setFrozenDeckState(null);
  }

  const curatedHubDeck = useMemo<CuratedHubDeck | null>(() => {
    if (!isHubMode || !activeFrozenPrimary) return null;
    return reconcileFrozenHubDeck(activeFrozenPrimary, simState);
  }, [isHubMode, activeFrozenPrimary, simState]);

  useEffect(() => {
    if (!isHubMode || isAutoAdvancing) {
      setMoreSheetOpen(false);
    }
  }, [isHubMode, isAutoAdvancing, simState.year, simState.age]);

  // Escape dismissal while inline More Sheet is open
  useEffect(() => {
    if (!moreSheetOpen || activeDrawer !== 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMoreSheetOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreSheetOpen, activeDrawer]);

  const visibleChoices = useMemo(() => {
    if (!simState.currentEvent) return [];
    return getVisibleChoices(simState.currentEvent, simState, simState.currentMarket);
  }, [simState]);

  // Keyboard shortcuts:
  // - pendingBeat: Enter/Space/1 dismisses result beat
  // - hub mode (sheet & drawer closed): Enter/Space flushes auto-advance; 1~6 picks curated tile
  // - event mode (drawer closed): 1~N picks event choice
  useEffect(() => {
    if (activeDrawer !== 'none' || moreSheetOpen) return;
    if (!pendingBeat && !isHubMode && visibleChoices.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (pendingBeat) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === '1') {
          e.preventDefault();
          setConfirmRestart(false);
          onDismissBeat();
        }
        return;
      }
      if (isHubMode) {
        if (isAutoAdvancing) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setConfirmRestart(false);
            onFlushAutoAdvance();
          }
          return;
        }
        const num = Number(e.key);
        if (curatedHubDeck && num >= 1 && num <= curatedHubDeck.primaryTiles.length) {
          const picked = curatedHubDeck.primaryTiles[num - 1];
          if (
            picked &&
            simState.actionsRemaining > 0 &&
            !picked.action.disabled &&
            !picked.action.alreadyUsed
          ) {
            e.preventDefault();
            setConfirmRestart(false);
            onRunHubAction(picked.action.id);
          }
        }
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= visibleChoices.length) {
        const chosen = visibleChoices[num - 1];
        if (chosen) {
          e.preventDefault();
          setConfirmRestart(false);
          onChoose(chosen.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    visibleChoices,
    activeDrawer,
    moreSheetOpen,
    pendingBeat,
    isHubMode,
    isAutoAdvancing,
    curatedHubDeck,
    simState.actionsRemaining,
    onChoose,
    onDismissBeat,
    onFlushAutoAdvance,
    onRunHubAction,
  ]);

  const currentNetWorthMan = computeNetWorthMan(simState);
  const buyHomeInfo = canQuickBuyHome(simState);
  const depthTier = getInvestDepthTier(simState.investDepth);
  const statLabelItems = getAdaptiveStatLabels(depthTier);
  const housingLabel = getAdaptiveHousingLabel(simState.housing, simState.year);
  const lifeChapter = useMemo(() => getLifeChapter(simState.age), [simState.age]);

  const eventAtmosphere = useMemo(
    () =>
      simState.currentEvent
        ? detectEventAtmosphere(simState, simState.currentEvent, simState.currentMarket)
        : 'calm',
    [simState],
  );
  const eventMemoryLine = useMemo(
    () =>
      simState.currentEvent
        ? deriveEventMemoryLine(simState, simState.currentEvent, simState.currentMarket)
        : null,
    [simState],
  );
  const activeForeshadowing = useMemo(() => deriveActiveForeshadowing(simState), [simState]);

  const sceneContextLabel = useMemo(() => {
    const activeAge = pendingBeat ? pendingBeat.age : simState.age;
    const activeYear = pendingBeat ? pendingBeat.year : simState.year;
    if (activeAge === 0) {
      return getAdaptiveCityLabel(simState.profile.birthCityName, activeYear);
    }
    return REGION_META[simState.currentRegion].shortLabel;
  }, [pendingBeat, simState.age, simState.year, simState.profile.birthCityName, simState.currentRegion]);

  const stageDioramaSpec = useMemo(() => {
    if (pendingBeat) {
      return deriveDioramaSceneFromState(simState, {
        atmosphere: pendingBeat.tone === 'negative' ? 'crisis' : 'milestone',
        contextLabel: sceneContextLabel,
        overrideYear: pendingBeat.year,
        overrideAge: pendingBeat.age,
        reaction: stageReaction,
      });
    }
    return deriveDioramaSceneFromState(simState, {
      atmosphere: eventAtmosphere,
      isHub: isHubMode,
      contextLabel: sceneContextLabel,
      reaction: stageReaction,
    });
  }, [pendingBeat, simState, eventAtmosphere, isHubMode, sceneContextLabel, stageReaction]);

  const getStatDisplay = (key: keyof LifeStats): { label: string; shortLabel: string } => {
    const found = statLabelItems.find((item) => item.key === key);
    return found ? { label: found.label, shortLabel: found.shortLabel } : { label: key, shortLabel: key };
  };

  if (!pendingBeat && !isHubMode && !simState.currentEvent) return null;

  const isCrisisStage = pendingBeat
    ? pendingBeat.tone === 'negative'
    : eventAtmosphere === 'crisis';
  const showFeedbackBar = !pendingBeat && !isHubMode && Boolean(simState.lastTransition);

  const handleOpenDrawer = (tab: DrawerTabId) => {
    setConfirmRestart(false);
    const willOpen = activeDrawer !== tab;
    if (willOpen && isAutoAdvancing) {
      onFlushAutoAdvance();
    }
    setActiveDrawer((prev) => (prev === tab ? 'none' : tab));
  };

  const handleOpenMoreSheet = (focus: HubMoreFocusSection = 'default') => {
    setConfirmRestart(false);
    setMoreSheetFocus(focus);
    setMoreSheetFocusKey((k) => k + 1);
    setMoreSheetOpen(true);
  };

  const handleChooseChoice = (choiceId: string) => {
    setConfirmRestart(false);
    onChoose(choiceId);
  };

  const handleRunAction = (actionId: string) => {
    setConfirmRestart(false);
    onRunHubAction(actionId);
  };

  const handleSkipRemaining = () => {
    setConfirmRestart(false);
    onSkipRemainingAndAdvance();
  };

  const handleFlushAdvance = () => {
    setConfirmRestart(false);
    onFlushAutoAdvance();
  };

  const handleDismissPendingBeat = () => {
    setConfirmRestart(false);
    onDismissBeat();
  };

  const handleConfirmRestart = () => {
    setConfirmRestart(false);
    onRestart();
  };

  return (
    <div
      data-testid="il-playing-stage"
      data-il-mode={pendingBeat ? 'beat' : isHubMode ? 'hub' : simState.turnMode}
      className="il-living-root flex h-full w-full flex-col overflow-hidden bg-[var(--il-dio-wall,#F5F1E7)]"
    >
      {/* Ultra-Clean Focused Slim Top HUD Bar */}
      <InvestorLifeHud
        simState={simState}
        currentNetWorthMan={currentNetWorthMan}
        housingLabel={housingLabel}
        activeDrawer={activeDrawer}
        getStatDisplay={getStatDisplay}
        onOpenDrawer={handleOpenDrawer}
      />

      {/* Full-Screen Living Stage Split:
          Wide (>= 1024px): Left-center full living room + Right minimal side panel
          Narrow (< 1024px): Protected ~46-48% upper living room + Bottom minimal dock with internal scroll */}
      <div
        data-il-living-stage
        className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row"
      >
        {/* Unobscured Living Room & Character Stage */}
        <div
          data-testid="il-living-canvas"
          data-il-living-canvas
          onClick={isAutoAdvancing ? handleFlushAdvance : undefined}
          className={`relative shrink-0 overflow-hidden bg-[var(--il-dio-wall,#F5F1E7)] lg:h-full lg:min-w-0 lg:flex-1 ${
            isAutoAdvancing ? 'cursor-pointer' : ''
          }`}
        >
          <InvestorLifeDioramaStage
            spec={stageDioramaSpec}
            variant="living"
            showCaption={false}
          />
        </div>

        {/* Minimal Focused Text / Choice / Hub Panel */}
        <aside
          data-testid="il-side-panel"
          data-il-side-panel
          className={`flex min-h-0 flex-1 flex-col overflow-hidden border-t bg-[var(--surface-content)] lg:h-full lg:w-[392px] lg:flex-none lg:shrink-0 lg:border-t-0 lg:border-l lg:border-[var(--border-hairline)] xl:w-[424px] 2xl:w-[452px] ${
            isCrisisStage
              ? 'border-t-2 border-t-[var(--semantic-pressure)] lg:border-l-2 lg:border-l-[var(--semantic-pressure)]'
              : 'border-t-[var(--border-ink)]'
          }`}
        >
          {showFeedbackBar && simState.lastTransition && (
            <InvestorLifeTurnFeedbackBar transition={simState.lastTransition} />
          )}

          {isHubMode && curatedHubDeck ? (
            <InvestorLifeHubPanel
              simState={simState}
              deck={curatedHubDeck}
              stageReaction={stageReaction}
              isAutoAdvancing={isAutoAdvancing}
              moreSheetOpen={moreSheetOpen}
              moreSheetFocus={moreSheetFocus}
              moreSheetFocusKey={moreSheetFocusKey}
              lifeChapterLabel={lifeChapter.label}
              confirmRestart={confirmRestart}
              onSetConfirmRestart={setConfirmRestart}
              onOpenMoreSheet={handleOpenMoreSheet}
              onCloseMoreSheet={() => setMoreSheetOpen(false)}
              onRunAction={handleRunAction}
              onSkipRemainingAndAdvance={handleSkipRemaining}
              onFlushAutoAdvance={handleFlushAdvance}
              onApplyPreset={onApplyPreset}
              onRestart={handleConfirmRestart}
            />
          ) : (
            <div
              data-testid="il-event-card"
              data-il-atmosphere={
                pendingBeat
                  ? pendingBeat.tone === 'negative'
                    ? 'crisis'
                    : 'milestone'
                  : eventAtmosphere
              }
              className="flex min-h-0 flex-1 flex-col bg-[var(--surface-content)] px-3.5 py-2.5 lg:px-5 lg:py-4"
            >
              {pendingBeat ? (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
                  <InvestorLifeResultBeatCard
                    beat={pendingBeat}
                    getStatDisplay={getStatDisplay}
                    onDismiss={handleDismissPendingBeat}
                  />
                </div>
              ) : (
                simState.currentEvent && (
                  <>
                    {/* Scrollable Prompt + Choices Container (keeps page zero-scroll while protecting 45-50% upper room) */}
                    <div
                      data-il-panel-scroll
                      className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
                    >
                      <div data-il-prompt-body className="shrink-0">
                        <div
                          data-il-card-dateline
                          className="mb-1 flex flex-wrap items-baseline gap-x-2"
                        >
                          <span
                            data-testid="il-card-year"
                            data-il-card-year
                            className={`text-[16px] font-bold leading-none tracking-[-0.025em] lg:text-[20px] ${
                              eventAtmosphere === 'crisis'
                                ? 'text-[var(--semantic-pressure)]'
                                : 'text-[var(--accent-ink)]'
                            }`}
                          >
                            <span className="font-mono-num">{simState.year}</span>년
                          </span>
                          <span
                            data-il-card-era
                            className="text-[11.5px] font-semibold leading-none text-[var(--ink-secondary)] lg:text-[12.5px]"
                          >
                            {simState.currentMarket.eraTag}
                          </span>
                        </div>
                        <h2
                          data-testid="il-event-title"
                          className="font-editorial-serif break-keep text-[15.5px] font-bold leading-[1.3] tracking-[-0.022em] text-[var(--ink-primary)] lg:text-[19px] lg:leading-[1.38]"
                        >
                          {resolveEventTitle(simState.currentEvent, simState, simState.currentMarket)}
                        </h2>
                        <p
                          data-il-event-desc
                          className="mt-1 break-keep text-[12px] leading-[1.48] text-[var(--ink-secondary)] lg:mt-2 lg:text-[13.5px] lg:leading-[1.64]"
                        >
                          {resolveEventDescription(
                            simState.currentEvent,
                            simState,
                            simState.currentMarket,
                          )}
                        </p>
                      </div>

                      <div data-il-choices-block className="mt-2.5 shrink-0 pt-1 lg:mt-4">
                        <div
                          data-il-choices-list
                          data-choice-count={visibleChoices.length}
                          className="flex flex-col border-t border-[var(--border-hairline)]"
                        >
                          {visibleChoices.map((choice, idx) => (
                            <button
                              key={choice.id}
                              type="button"
                              data-testid={`il-choice-${idx}`}
                              data-choice-id={choice.id}
                              onClick={() => handleChooseChoice(choice.id)}
                              className="group flex w-full cursor-pointer items-baseline gap-2.5 rounded-none border-0 border-b border-[var(--border-hairline)] bg-[var(--surface-content)] px-1 py-2 text-left transition-colors duration-150 active:bg-[var(--surface-recessed)] [@media(hover:hover)]:hover:bg-[var(--surface-recessed)]/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-ink)] lg:gap-3 lg:px-1.5 lg:py-2.5"
                            >
                              <span
                                aria-hidden="true"
                                className="w-4 shrink-0 font-mono-num text-[11.5px] font-bold text-[var(--ink-muted)] transition-colors [@media(hover:hover)]:group-hover:text-[var(--accent-ink)] lg:text-[12.5px]"
                              >
                                {idx + 1}
                              </span>
                              <span
                                data-il-choice-label
                                className="min-w-0 flex-1 break-keep text-[12.5px] font-semibold leading-[1.36] text-[var(--ink-primary)] [@media(hover:hover)]:group-hover:text-[var(--accent-ink)] lg:text-[13.5px] lg:font-bold lg:leading-[1.42]"
                              >
                                {resolveChoiceLabel(choice, simState, simState.currentMarket)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Sticky Quiet Footer */}
                    <div
                      data-il-card-footer
                      className="mt-1.5 flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-1.5 text-[10.5px] text-[var(--ink-muted)] lg:mt-2 lg:pt-2 lg:text-[11px]"
                    >
                      <span className="min-w-0 truncate">
                        <span className="mr-1.5 font-semibold text-[var(--ink-secondary)]">
                          {lifeChapter.label}
                        </span>
                        <span className="hidden lg:inline">
                          숫자키 <span className="font-mono-num">1</span>~
                          <span className="font-mono-num">{visibleChoices.length}</span>
                        </span>
                      </span>
                      {confirmRestart ? (
                        <span
                          data-testid="il-restart-confirm-group"
                          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap"
                        >
                          <span className="font-medium text-[var(--ink-secondary)]">
                            다시 시작할까요?
                          </span>
                          <button
                            type="button"
                            data-testid="il-restart-confirm-btn"
                            onClick={handleConfirmRestart}
                            className="cursor-pointer font-bold text-[var(--semantic-pressure)] underline underline-offset-4 hover:opacity-80"
                          >
                            확인
                          </button>
                          <button
                            type="button"
                            data-testid="il-restart-cancel-btn"
                            onClick={() => setConfirmRestart(false)}
                            className="cursor-pointer font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          >
                            취소
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid="il-restart-btn"
                          onClick={() => {
                            if (simState.turnCount >= 1) {
                              setConfirmRestart(true);
                            } else {
                              handleConfirmRestart();
                            }
                          }}
                          className="shrink-0 cursor-pointer whitespace-nowrap font-semibold underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)]"
                        >
                          새 인생 다시 시작
                        </button>
                      )}
                    </div>
                  </>
                )
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Unified On-Demand 3-Tab Drawer (Desktop right overlay / Mobile bottom sheet) */}
      {activeDrawer !== 'none' && (
        <InvestorLifeDrawer
          activeTab={activeDrawer}
          chronicleSubTab={chronicleSubTab}
          simState={simState}
          buyHomeInfo={buyHomeInfo}
          activeForeshadowing={activeForeshadowing}
          eventMemoryLine={eventMemoryLine}
          canJumpToHubRelations={simState.age >= 20 && isHubMode && !isAutoAdvancing}
          onChangeTab={setActiveDrawer}
          onChangeChronicleSubTab={setChronicleSubTab}
          onJumpToHubRelations={() => handleOpenMoreSheet('relations')}
          onClose={() => setActiveDrawer('none')}
          onApplyPreset={onApplyPreset}
          onAdjustAllocation={onAdjustAllocation}
          onQuickBuyHome={onQuickBuyHome}
          onQuickSellHome={onQuickSellHome}
        />
      )}
    </div>
  );
}
