import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deriveDioramaSceneFromState } from '../../lib/investor-life/avatar-diorama.js';
import { REGION_META } from '../../lib/investor-life/birth.js';
import {
  deriveHoverPreviewForHubAction,
  deriveStageLocationForEvent,
  resolveEventEntryStageParams,
} from '../../lib/investor-life/diorama-stage-locations.js';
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
  ScrollMoreFadeHint,
  useScrollMoreHint,
} from './InvestorLifeTurnFeedback.tsx';

export interface InvestorLifePlayingStageProps {
  simState: LifeSimState;
  pendingBeat: ResultBeatPayload | null;
  stageReaction: StageReactionState | null;
  isAutoAdvancing: boolean;
  onDismissBeat: () => void;
  onChoose: (choiceId: string) => void;
  onRunHubAction: (actionId: string) => void;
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
  const [hoveredHubActionId, setHoveredHubActionId] = useState<string | null>(null);
  const eventScrollRef = useRef<HTMLDivElement | null>(null);
  const stageRootRef = useRef<HTMLDivElement | null>(null);
  const prevConfirmRestartRef = useRef(false);
  const prevAutoAdvancingRef = useRef(isAutoAdvancing);
  const prevPendingBeatRef = useRef(Boolean(pendingBeat));
  const suppressFocusHoverRef = useRef(false);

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
    const wasConfirming = prevConfirmRestartRef.current;
    prevConfirmRestartRef.current = confirmRestart;
    if (typeof document === 'undefined') return;
    if (!wasConfirming && confirmRestart) {
      stageRootRef.current
        ?.querySelector<HTMLElement>('[data-testid="il-restart-cancel-btn"]')
        ?.focus({ preventScroll: true });
    } else if (wasConfirming && !confirmRestart) {
      if (!document.activeElement || document.activeElement === document.body) {
        stageRootRef.current
          ?.querySelector<HTMLElement>('[data-testid="il-restart-btn"]')
          ?.focus({ preventScroll: true });
      }
    }
  }, [confirmRestart]);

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

  // Period-frozen 6-tile snapshot so clicking a one-time tile stays '완료' cleanly during auto-advance
  const hubEntryKey = isHubMode
    ? `${simState.profile.seed}:${simState.year}:${simState.age}:${simState.seenEventIds.length}:${simState.hubPeriodsCompleted ?? 0}`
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
    const wasAuto = prevAutoAdvancingRef.current;
    const wasBeat = prevPendingBeatRef.current;
    prevAutoAdvancingRef.current = isAutoAdvancing;
    prevPendingBeatRef.current = Boolean(pendingBeat);
    if (
      typeof document === 'undefined' ||
      activeDrawer !== 'none' ||
      moreSheetOpen ||
      pendingBeat ||
      isAutoAdvancing
    ) {
      return;
    }
    if ((wasAuto && !isAutoAdvancing) || (wasBeat && !pendingBeat)) {
      const active = document.activeElement as HTMLElement | null;
      const focusDropped =
        !active ||
        active === document.body ||
        (stageRootRef.current?.contains(active) &&
          active instanceof HTMLButtonElement &&
          active.disabled);
      if (focusDropped) {
        const nextTarget = isHubMode
          ? stageRootRef.current?.querySelector<HTMLElement>(
              '[data-testid="il-hub-tile-grid"] button:not([disabled])',
            )
          : stageRootRef.current?.querySelector<HTMLElement>('[data-testid="il-choice-0"]');
        suppressFocusHoverRef.current = true;
        nextTarget?.focus({ preventScroll: true });
        suppressFocusHoverRef.current = false;
      }
    }
  }, [isAutoAdvancing, pendingBeat, activeDrawer, moreSheetOpen, isHubMode]);

  useEffect(() => {
    if (!isHubMode || isAutoAdvancing || activeDrawer !== 'none') {
      if (!isHubMode || isAutoAdvancing) setMoreSheetOpen(false);
      setHoveredHubActionId(null);
    }
  }, [isHubMode, isAutoAdvancing, activeDrawer, simState.year, simState.age]);

  const handleHubHoverAction = useCallback((actionId: string | null, source?: 'pointer' | 'focus') => {
    if (source === 'focus' && suppressFocusHoverRef.current) return;
    setHoveredHubActionId(actionId);
  }, []);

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

  const hasMoreChoicesBelow = useScrollMoreHint(
    eventScrollRef,
    `${pendingBeat ? 'beat' : isHubMode ? 'hub' : 'event'}:${simState.currentEvent?.id ?? 'none'}:${simState.year}:${visibleChoices.length}:${Boolean(simState.lastTransition)}`,
  );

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
      const interactiveTarget = target?.closest<HTMLElement>(
        'button:not([disabled]), a[href], summary, [role="button"]:not([aria-disabled="true"]), [role="tab"]',
      );
      const isOtherInteractive =
        Boolean(interactiveTarget) &&
        interactiveTarget?.dataset.testid !== 'il-result-beat-continue' &&
        interactiveTarget?.dataset.testid !== 'il-hub-advance-skip-overlay';
      if (pendingBeat) {
        if (e.key === '1' || ((e.key === 'Enter' || e.key === ' ') && !isOtherInteractive)) {
          e.preventDefault();
          setConfirmRestart(false);
          onDismissBeat();
        }
        return;
      }
      if (isHubMode) {
        if (isAutoAdvancing) {
          if ((e.key === 'Enter' || e.key === ' ') && !isOtherInteractive) {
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

  const hoverPreview = useMemo(() => {
    if (!isHubMode || isAutoAdvancing || moreSheetOpen || activeDrawer !== 'none' || !hoveredHubActionId) return null;
    return deriveHoverPreviewForHubAction(hoveredHubActionId, simState);
  }, [isHubMode, isAutoAdvancing, moreSheetOpen, activeDrawer, hoveredHubActionId, simState]);

  const stageDioramaSpec = useMemo(() => {
    if (pendingBeat) {
      const beatLoc = stageReaction?.location ?? 'home';
      return deriveDioramaSceneFromState(simState, {
        atmosphere: pendingBeat.tone === 'negative' ? 'crisis' : 'milestone',
        contextLabel: sceneContextLabel,
        overrideYear: pendingBeat.year,
        overrideAge: pendingBeat.age,
        reaction: stageReaction,
        location: beatLoc,
        sceneCutKey: `beat:${beatLoc}:${stageReaction?.reactionKey ?? `${pendingBeat.year}-${pendingBeat.age}`}`,
      });
    }
    if (!isHubMode && simState.currentEvent) {
      const eventLoc = deriveStageLocationForEvent(simState.currentEvent, simState);
      const entry = resolveEventEntryStageParams({
        eventLocation: eventLoc,
        atmosphere: eventAtmosphere,
        stageReaction,
      });
      return deriveDioramaSceneFromState(simState, {
        atmosphere: eventAtmosphere,
        isHub: false,
        contextLabel: sceneContextLabel,
        reaction: entry.reaction,
        location: eventLoc,
        fx: entry.fx,
        camera: entry.camera,
        sceneCutKey: `ev:${eventLoc}:${simState.currentEvent.id}:${stageReaction?.reactionKey ?? `t${simState.turnCount}`}`,
      });
    }
    const groundAtHomeForIdleHub =
      isHubMode &&
      !isAutoAdvancing &&
      Boolean(stageReaction?.reactionKey.startsWith('ev-'));
    const hubLoc = groundAtHomeForIdleHub ? 'home' : (stageReaction?.location ?? 'home');
    return deriveDioramaSceneFromState(simState, {
      atmosphere: eventAtmosphere,
      isHub: isHubMode,
      contextLabel: sceneContextLabel,
      reaction: stageReaction,
      location: hubLoc,
      sceneCutKey: `hub:${hubLoc}:${stageReaction?.reactionKey ?? `${simState.year}-${simState.age}-${simState.hubPeriodsCompleted ?? 0}`}`,
    });
  }, [pendingBeat, simState, eventAtmosphere, isHubMode, isAutoAdvancing, sceneContextLabel, stageReaction]);

  const getStatDisplay = (key: keyof LifeStats): { label: string; shortLabel: string } => {
    const found = statLabelItems.find((item) => item.key === key);
    return found ? { label: found.label, shortLabel: found.shortLabel } : { label: key, shortLabel: key };
  };

  if (!pendingBeat && !isHubMode && !simState.currentEvent) return null;

  const isCrisisStage = pendingBeat
    ? pendingBeat.tone === 'negative'
    : eventAtmosphere === 'crisis';
  const isMilestoneStage = pendingBeat
    ? pendingBeat.tone !== 'negative'
    : !isHubMode && eventAtmosphere === 'milestone';
  const stageTone: 'crisis' | 'milestone' | 'calm' = isCrisisStage
    ? 'crisis'
    : isMilestoneStage
      ? 'milestone'
      : 'calm';
  const isCrisisEvent = eventAtmosphere === 'crisis';
  const isMilestoneEvent = eventAtmosphere === 'milestone';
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
      ref={stageRootRef}
      data-testid="il-playing-stage"
      data-il-mode={pendingBeat ? 'beat' : isHubMode ? 'hub' : simState.turnMode}
      className="il-living-root flex h-full w-full flex-col overflow-hidden bg-[var(--il-dio-wall)]"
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
          className={`relative shrink-0 overflow-hidden bg-[var(--il-dio-wall)] lg:h-full lg:min-w-0 lg:flex-1 ${
            isAutoAdvancing ? 'cursor-pointer' : ''
          }`}
        >
          <InvestorLifeDioramaStage
            spec={stageDioramaSpec}
            variant="living"
            hoverPreview={hoverPreview}
            showCaption={false}
          />
        </div>

        {/* Minimal Focused Text / Choice / Hub Panel */}
        <aside
          data-testid="il-side-panel"
          data-il-side-panel
          data-il-stage-tone={stageTone}
          className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--surface-content)] lg:h-full lg:flex-none lg:shrink-0"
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
              onHoverAction={handleHubHoverAction}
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
              className="flex min-h-0 flex-1 flex-col bg-[var(--surface-content)] px-3.5 py-2.5 md:px-7 md:py-4 lg:px-6 lg:py-5"
            >
              {pendingBeat ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <InvestorLifeResultBeatCard
                    beat={pendingBeat}
                    getStatDisplay={getStatDisplay}
                    onDismiss={handleDismissPendingBeat}
                  />
                </div>
              ) : (
                simState.currentEvent && (
                  <>
                    {/* Scrollable Prompt + Choices Container (keeps page zero-scroll on mobile & eye-level balanced on desktop) */}
                    <div className="relative flex min-h-0 flex-1 flex-col">
                      <div
                        ref={eventScrollRef}
                        data-il-panel-scroll
                        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
                      >
                        <div data-il-story-flow className="shrink-0 md:mx-auto md:my-auto md:w-full md:max-w-[624px] md:py-1 lg:mx-0 lg:max-w-none lg:py-2">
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
                              className="mb-1 flex flex-wrap items-baseline gap-x-2 md:mb-1.5"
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
                              className="mt-1 break-keep text-[12px] leading-normal text-[var(--ink-secondary)] md:mt-2 md:text-sm md:leading-relaxed lg:mt-2.5"
                            >
                              {resolveEventDescription(
                                simState.currentEvent,
                                simState,
                                simState.currentMarket,
                              )}
                            </p>
                          </div>

                          <div data-il-choices-block className="mt-2.5 shrink-0 pt-1 md:mt-4 lg:mt-5">
                            <div
                              data-il-choices-list
                              data-choice-count={visibleChoices.length}
                              className={`flex flex-col border-t ${
                                isCrisisEvent
                                  ? 'border-[var(--semantic-pressure)]'
                                  : isMilestoneEvent
                                    ? 'border-[var(--accent-border)]'
                                    : 'border-[var(--border-hairline)]'
                              }`}
                            >
                              {visibleChoices.map((choice, idx) => (
                                <button
                                  key={choice.id}
                                  type="button"
                                  data-testid={`il-choice-${idx}`}
                                  data-choice-id={choice.id}
                                  onClick={() => handleChooseChoice(choice.id)}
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
                                  <span
                                    data-il-choice-label
                                    className="min-w-0 flex-1 self-baseline break-keep text-[12.5px] font-semibold leading-snug text-[var(--ink-primary)] transition-colors md:text-sm md:font-bold"
                                  >
                                    {resolveChoiceLabel(choice, simState, simState.currentMarket)}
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
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                      <ScrollMoreFadeHint visible={hasMoreChoicesBelow} />
                    </div>

                    {/* Sticky Quiet Footer */}
                    <div
                      data-il-card-footer
                      className="mt-1.5 flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-1.5 text-[10.5px] text-[var(--ink-muted)] lg:mt-2 lg:pt-2 lg:text-xs"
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
                          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap"
                        >
                          <span className="font-medium text-[var(--ink-secondary)]">
                            다시 시작할까요?
                          </span>
                          <button
                            type="button"
                            data-testid="il-restart-confirm-btn"
                            onClick={handleConfirmRestart}
                            className="-my-1.5 inline-flex min-h-9 cursor-pointer items-center rounded-[2px] px-2 py-1 font-bold text-[var(--semantic-pressure)] underline underline-offset-4 hover:bg-[var(--il-dio-wall)] lg:my-0 lg:min-h-0 lg:px-1.5 lg:py-0.5"
                          >
                            확인
                          </button>
                          <button
                            type="button"
                            data-testid="il-restart-cancel-btn"
                            onClick={() => setConfirmRestart(false)}
                            className="-my-1.5 inline-flex min-h-9 cursor-pointer items-center rounded-[2px] px-2 py-1 font-semibold text-[var(--ink-secondary)] hover:bg-[var(--il-dio-wall)] hover:text-[var(--ink-primary)] lg:my-0 lg:min-h-0 lg:px-1.5 lg:py-0.5"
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
                          className="-my-1.5 inline-flex min-h-9 shrink-0 cursor-pointer items-center whitespace-nowrap px-1 py-1.5 font-semibold underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)] lg:my-0 lg:min-h-0 lg:px-0 lg:py-0"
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
