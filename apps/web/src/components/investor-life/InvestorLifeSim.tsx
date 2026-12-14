import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  trackLifeBirthRoll,
  trackLifeMilestonesForTurn,
  trackLifePlayStart,
  trackShareEngage,
  trackShareLanding,
  type LifeMilestoneKey,
} from '../../lib/analytics-events.js';
import {
  MAX_RECENT_OPENINGS,
  readLifeArchive,
  readRecentOpeningIds,
  writeRecentOpeningIds,
  type LifeArchiveStorage,
} from '../../lib/investor-life/archive-storage.js';
import {
  DEFAULT_AVATAR_CUSTOMIZATION,
  deriveSeedAvatar,
  sanitizeAvatarCustomization,
  sanitizeCustomCharacterName,
  UNIFORM_BABY_FACE,
  UNIFORM_BABY_HAIR,
  type AvatarCustomization,
} from '../../lib/investor-life/avatar-diorama.js';
import { deriveCharacterName } from '../../lib/investor-life/birth.js';
import {
  createBirthPreview,
  createFreshBirthPreview,
  type BirthPreview,
} from '../../lib/investor-life/birth-preview.js';
import {
  ensureInvestorLifeRuntimeLoaded,
  getLoadedInvestorLifeRuntime,
} from '../../lib/investor-life/client-runtime.js';
import type { InvestorLifeStatsSnapshot } from '../../lib/investor-life/stats.js';
import type { ResultBeatPayload } from '../../lib/investor-life/story-immersion.js';
import type {
  BirthTierId,
  LifeSimState,
  PortfolioAllocation,
  StageReactionState,
} from '../../lib/investor-life/types.js';
import type { InvestorLifeChallengeShare } from '../../lib/share/share-codec.js';
import { EpilogueErrorBoundary } from './EpilogueErrorBoundary.tsx';
import { InvestorLifeBirthStage } from './InvestorLifeBirthStage.tsx';
import {
  computeAdjustedAllocation,
  createTelemetryRunId,
} from './investor-life-ui-helpers.js';
import { useInvestorLifeLifecycleEffects } from './useInvestorLifeLifecycleEffects.js';

import type { ComponentType } from 'react';
import type { InvestorLifeEpilogueStageProps } from './InvestorLifeEpilogueStage.tsx';

const loadEpilogueStage = (): Promise<{
  default: ComponentType<InvestorLifeEpilogueStageProps>;
}> =>
  import.meta.env.SSR && import.meta.env.PROD
    ? Promise.resolve({ default: () => null })
    : import('./InvestorLifeEpilogueStage.tsx');

export interface InvestorLifeSimProps {
  initialStatsByTier: Record<BirthTierId, InvestorLifeStatsSnapshot>;
  shareUrl: string;
  initialSeed?: number | null;
  initialChallenge?: InvestorLifeChallengeShare | null;
}

export function InvestorLifeSim({
  initialStatsByTier,
  shareUrl,
  initialSeed = null,
  initialChallenge = null,
}: InvestorLifeSimProps) {
  const [hasRolled, setHasRolled] = useState<boolean>(initialSeed !== null);
  const [birthPreview, setBirthPreview] = useState<BirthPreview>(() =>
    createBirthPreview(initialSeed ?? 20260401),
  );
  const [avatarDraft, setAvatarDraft] = useState<AvatarCustomization>(() =>
    initialSeed !== null
      ? {
          gender: deriveSeedAvatar(initialSeed).gender,
          hair: UNIFORM_BABY_HAIR,
          faceDetail: UNIFORM_BABY_FACE,
        }
      : { ...DEFAULT_AVATAR_CUSTOMIZATION },
  );
  const [customNameDraft, setCustomNameDraft] = useState<string>('');
  const [simState, setSimState] = useState<LifeSimState | null>(null);
  const [startingPlay, setStartingPlay] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [epilogueLoader, setEpilogueLoader] = useState(() => ({
    key: 0,
    Component: lazy(loadEpilogueStage),
  }));
  const [archive, setArchive] = useState<LifeArchiveStorage>({ version: 2, records: [] });
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [statsByTier, setStatsByTier] =
    useState<Record<BirthTierId, InvestorLifeStatsSnapshot>>(initialStatsByTier);
  const [pendingBeat, setPendingBeat] = useState<ResultBeatPayload | null>(null);
  const [stageReaction, setStageReaction] = useState<StageReactionState | null>(null);
  const [isAutoAdvancing, setIsAutoAdvancing] = useState<boolean>(false);

  const recordedRunRef = useRef<string | null>(null);
  const simStateRef = useRef<LifeSimState | null>(simState);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const isAutoAdvancingRef = useRef<boolean>(false);
  const stageReactionSeqRef = useRef<number>(0);
  const runIdRef = useRef<string>(createTelemetryRunId());
  const picksRef = useRef<Array<{ eventId: string; choiceId: string }>>([]);
  const sentTelemetryRef = useRef<boolean>(false);
  const sentGaAbandonRef = useRef<boolean>(false);
  const sentMilestonesRef = useRef<Set<LifeMilestoneKey>>(new Set());
  const startRequestIdRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(true);
  const trackedLandingRef = useRef<boolean>(false);
  const trackedStartEngageRef = useRef<boolean>(false);
  const recentOpeningIdsRef = useRef<string[]>([]);
  const initialOpeningIdRef = useRef<string>(birthPreview.profile.openingEventId);
  const epiloguePrefetchedRef = useRef<boolean>(false);

  const phase: 'birth' | 'playing' | 'ended' = simState?.phase ?? 'birth';

  const resolvedAutoName = useMemo<string>(() => {
    const cleanedAvatar = sanitizeAvatarCustomization(avatarDraft);
    return deriveCharacterName(
      birthPreview.profile.seed,
      birthPreview.profile.birthYear,
      cleanedAvatar.gender,
    );
  }, [birthPreview.profile.seed, birthPreview.profile.birthYear, avatarDraft]);

  const effectiveBirthPreview = useMemo<BirthPreview>(() => {
    const cleanedCustomName = sanitizeCustomCharacterName(customNameDraft);
    const cleanedAvatar = sanitizeAvatarCustomization(avatarDraft);
    return {
      ...birthPreview,
      profile: {
        ...birthPreview.profile,
        characterName: cleanedCustomName || resolvedAutoName,
        avatar: cleanedAvatar,
      },
    };
  }, [birthPreview, avatarDraft, customNameDraft, resolvedAutoName]);

  useEffect(() => {
    if (!initialChallenge || trackedLandingRef.current) return;
    trackedLandingRef.current = true;
    trackShareLanding({
      surface: 'investor_life',
      shareKind: 'challenge',
      sharedRefId: initialChallenge.lifeAxis,
    });
  }, [initialChallenge]);

  const prefetchPlayRuntime = useCallback(() => {
    void ensureInvestorLifeRuntimeLoaded().catch(() => {});
  }, []);

  useEffect(() => {
    simStateRef.current = simState;
  }, [simState]);

  useEffect(() => {
    setArchive(readLifeArchive());
    const stored = readRecentOpeningIds();
    if (initialSeed !== null) {
      const seededOpening = initialOpeningIdRef.current;
      recentOpeningIdsRef.current = [
        seededOpening,
        ...stored.filter((id) => id !== seededOpening),
      ].slice(0, MAX_RECENT_OPENINGS);
    } else {
      recentOpeningIdsRef.current = stored;
    }
  }, [initialSeed]);

  // Preload engine & playing stage immediately when arriving with a rolled seed
  useEffect(() => {
    if (hasRolled) {
      prefetchPlayRuntime();
    }
  }, [hasRolled, prefetchPlayRuntime]);

  // Preload epilogue chunk once per run when the player approaches late adulthood
  useEffect(() => {
    if (simState && simState.phase === 'playing' && simState.age >= 50 && !epiloguePrefetchedRef.current) {
      epiloguePrefetchedRef.current = true;
      void loadEpilogueStage().catch(() => {});
    }
  }, [simState]);

  const clearAutoAdvanceTimer = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(autoAdvanceTimerRef.current);
    }
    autoAdvanceTimerRef.current = null;
    isAutoAdvancingRef.current = false;
    setIsAutoAdvancing(false);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (autoAdvanceTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
      isAutoAdvancingRef.current = false;
      if (typeof document === 'undefined') return;
      delete document.documentElement.dataset.ilPhase;
      delete document.documentElement.dataset.ilPlaying;
    };
  }, []);

  useEffect(() => {
    if (phase !== 'playing') {
      clearAutoAdvanceTimer();
    }
  }, [phase, clearAutoAdvanceTimer]);

  useInvestorLifeLifecycleEffects({
    phase,
    simState,
    hasPendingBeat: Boolean(pendingBeat),
    initialChallenge,
    simStateRef,
    runIdRef,
    picksRef,
    recordedRunRef,
    sentTelemetryRef,
    sentGaAbandonRef,
    setArchive,
  });

  const handleRollBirth = useCallback(() => {
    const prevPhase = simStateRef.current?.phase;
    const rollType = prevPhase === 'playing' ? 'restart_playing' : prevPhase === 'ended' ? 'play_again' : hasRolled ? 'reroll' : 'initial';
    // Avoid every recently started opening, plus the currently visible preview opening on rerolls
    const avoidIds = hasRolled
      ? [
          birthPreview.profile.openingEventId,
          ...recentOpeningIdsRef.current.filter((id) => id !== birthPreview.profile.openingEventId),
        ]
      : [...recentOpeningIdsRef.current];
    const fresh = createFreshBirthPreview(avoidIds);
    startRequestIdRef.current += 1;
    runIdRef.current = createTelemetryRunId();
    picksRef.current = [];
    sentTelemetryRef.current = false;
    sentGaAbandonRef.current = false;
    sentMilestonesRef.current.clear();
    epiloguePrefetchedRef.current = false;
    trackLifeBirthRoll({ rollType, birthTier: fresh.profile.birthTier, birthYear: fresh.profile.birthYear, birthRegion: fresh.profile.birthRegion });
    clearAutoAdvanceTimer();
    setBirthPreview(fresh);
    setSimState(null);
    setHasRolled(true);
    setPendingBeat(null);
    setStageReaction(null);
    setStartingPlay(false);
    setStartError(null);
    prefetchPlayRuntime();
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [birthPreview.profile.openingEventId, clearAutoAdvanceTimer, hasRolled, prefetchPlayRuntime]);

  const handleStartLife = useCallback(async () => {
    if (startingPlay) return;
    const reqId = ++startRequestIdRef.current;
    setStartingPlay(true);
    setStartError(null);
    runIdRef.current = createTelemetryRunId();
    picksRef.current = [];
    sentTelemetryRef.current = false;
    sentGaAbandonRef.current = false;
    sentMilestonesRef.current.clear();
    try {
      const runtime = await ensureInvestorLifeRuntimeLoaded();
      if (!isMountedRef.current || startRequestIdRef.current !== reqId) {
        return;
      }
      const activeProfile = effectiveBirthPreview.profile;
      const nextRecent = [
        activeProfile.openingEventId,
        ...recentOpeningIdsRef.current.filter((id) => id !== activeProfile.openingEventId),
      ].slice(0, MAX_RECENT_OPENINGS);
      recentOpeningIdsRef.current = nextRecent;
      writeRecentOpeningIds(nextRecent);
      const initial = runtime.engine.buildLifeStateFromProfile(
        activeProfile,
        effectiveBirthPreview.nextRngState,
        'birth',
      );
      clearAutoAdvanceTimer();
      const started = runtime.engine.startPlayingLife(initial);
      simStateRef.current = started;
      setSimState(started);
      setStageReaction(null);
      setPendingBeat(null);
      const isChallengeStart = Boolean(
        initialChallenge && activeProfile.seed === initialChallenge.seed,
      );
      trackLifePlayStart({
        birthTier: activeProfile.birthTier,
        birthYear: activeProfile.birthYear,
        birthRegion: activeProfile.birthRegion,
        isReplay: archive.records.length > 0,
        fromSeed: initialSeed !== null && activeProfile.seed === initialSeed,
        ...(isChallengeStart ? { fromChallenge: true } : {}),
      });
      if (isChallengeStart && !trackedStartEngageRef.current) {
        trackedStartEngageRef.current = true;
        trackShareEngage({
          surface: 'investor_life',
          shareKind: 'challenge',
          action: 'start_challenge',
        });
      }
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    } catch {
      if (!isMountedRef.current || startRequestIdRef.current !== reqId) {
        return;
      }
      setStartError('시뮬레이션 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      if (isMountedRef.current && startRequestIdRef.current === reqId) {
        setStartingPlay(false);
      }
    }
  }, [
    archive.records.length,
    clearAutoAdvanceTimer,
    effectiveBirthPreview,
    initialChallenge,
    initialSeed,
    startingPlay,
  ]);

  const handleRetryEpilogue = useCallback(() => {
    setEpilogueLoader((prev) => ({
      key: prev.key + 1,
      Component: lazy(loadEpilogueStage),
    }));
  }, []);

  const executeAdvanceDefaultYears = useCallback(() => {
    clearAutoAdvanceTimer();
    const prev = simStateRef.current;
    const runtime = getLoadedInvestorLifeRuntime();
    if (!prev || !runtime || prev.phase !== 'playing' || prev.turnMode !== 'hub') return;
    const stepYears = runtime.engine.getDefaultTimeStepYears(prev.age);
    const next = runtime.engine.advanceLifeYears(prev, stepYears);
    if (next === prev) return;
    simStateRef.current = next;
    trackLifeMilestonesForTurn(next.turnCount, next.age, next.profile.birthTier, sentMilestonesRef.current);
    if (next.phase === 'ended') {
      void loadEpilogueStage().catch(() => {});
    }
    setSimState(next);
    setStageReaction(null);
    setPendingBeat(null);
  }, [clearAutoAdvanceTimer]);

  const handleChoose = useCallback(
    (choiceId: string) => {
      clearAutoAdvanceTimer();
      const prev = simStateRef.current;
      const runtime = getLoadedInvestorLifeRuntime();
      if (!prev || !runtime || prev.phase !== 'playing' || !prev.currentEvent) return;
      const evId = prev.currentEvent.id;
      if (!picksRef.current.some((p) => p.eventId === evId)) {
        picksRef.current.push({ eventId: evId, choiceId });
      }
      const next = runtime.engine.resolveYearlyChoice(prev, choiceId);
      simStateRef.current = next;
      const reaction = runtime.stageReaction.deriveStageReactionFromEventChoice(
        prev,
        next,
        ++stageReactionSeqRef.current,
      );
      trackLifeMilestonesForTurn(next.turnCount, next.age, next.profile.birthTier, sentMilestonesRef.current);
      if (next.phase === 'ended') {
        void loadEpilogueStage().catch(() => {});
      }
      const beat = runtime.storyImmersion.buildResultBeatIfMajor(prev, next);
      setSimState(next);
      setStageReaction(reaction);
      setPendingBeat(beat);
    },
    [clearAutoAdvanceTimer],
  );

  const handleRunHubAction = useCallback(
    (actionId: string) => {
      if (isAutoAdvancingRef.current) return;
      const prev = simStateRef.current;
      const runtime = getLoadedInvestorLifeRuntime();
      if (!prev || !runtime || prev.phase !== 'playing' || prev.turnMode !== 'hub') return;
      const next = runtime.engine.performHubAction(prev, actionId);
      if (next === prev) return;
      simStateRef.current = next;
      const reaction = runtime.stageReaction.deriveStageReactionFromHubAction(
        prev,
        next,
        actionId,
        ++stageReactionSeqRef.current,
      );
      trackLifeMilestonesForTurn(next.turnCount, next.age, next.profile.birthTier, sentMilestonesRef.current);
      if (next.phase === 'ended') {
        void loadEpilogueStage().catch(() => {});
      }
      setSimState(next);
      setStageReaction(reaction);
      setPendingBeat(null);

      // Branch guard: if action ended life or opened an event card, never schedule advanceLifeYears
      if (next.phase !== 'playing' || next.turnMode !== 'hub') {
        clearAutoAdvanceTimer();
        return;
      }

      if (next.actionsRemaining <= 0 && typeof window !== 'undefined') {
        const reducedMotion =
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const delayMs = reducedMotion ? 450 : 1150;
        isAutoAdvancingRef.current = true;
        setIsAutoAdvancing(true);
        const expectedTurnCount = next.turnCount;
        const expectedAge = next.age;
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          autoAdvanceTimerRef.current = null;
          const cur = simStateRef.current;
          if (
            !cur ||
            cur.phase !== 'playing' ||
            cur.turnMode !== 'hub' ||
            cur.turnCount !== expectedTurnCount ||
            cur.age !== expectedAge
          ) {
            isAutoAdvancingRef.current = false;
            setIsAutoAdvancing(false);
            return;
          }
          executeAdvanceDefaultYears();
        }, delayMs);
      }
    },
    [clearAutoAdvanceTimer, executeAdvanceDefaultYears],
  );

  const handleFlushAutoAdvance = useCallback(() => {
    if (!isAutoAdvancingRef.current) return;
    executeAdvanceDefaultYears();
  }, [executeAdvanceDefaultYears]);

  const handleApplyPreset = useCallback(
    (allocation: PortfolioAllocation, presetLabel?: string) => {
      const runtime = getLoadedInvestorLifeRuntime();
      const prev = simStateRef.current;
      if (!runtime || !prev) return;
      const next = runtime.engine.updatePortfolioAllocation(prev, allocation);
      simStateRef.current = next;
      setSimState(next);
      if (prev.phase === 'playing') {
        setStageReaction(
          runtime.stageReaction.deriveStageReactionFromPortfolioPreset(
            prev,
            next,
            presetLabel,
            ++stageReactionSeqRef.current,
          ),
        );
      }
    },
    [],
  );

  const handleAdjustAllocation = useCallback(
    (key: keyof PortfolioAllocation, delta: number) => {
      const runtime = getLoadedInvestorLifeRuntime();
      const prev = simStateRef.current;
      if (!runtime || !prev) return;
      const updated = computeAdjustedAllocation(prev.allocation, key, delta);
      if (!updated) return;
      const next = runtime.engine.updatePortfolioAllocation(prev, updated);
      simStateRef.current = next;
      setSimState(next);
      if (prev.phase === 'playing') {
        setStageReaction(
          runtime.stageReaction.deriveStageReactionFromPortfolioPreset(
            prev,
            next,
            undefined,
            ++stageReactionSeqRef.current,
          ),
        );
      }
    },
    [],
  );

  const handleQuickBuyHome = useCallback(() => {
    const runtime = getLoadedInvestorLifeRuntime();
    const prev = simStateRef.current;
    if (!runtime || !prev) return;
    const next = runtime.engine.quickBuyHome(prev);
    if (next === prev) return;
    simStateRef.current = next;
    setSimState(next);
    setStageReaction(
      runtime.stageReaction.deriveStageReactionFromHubAction(
        prev,
        next,
        'assets_buy_home',
        ++stageReactionSeqRef.current,
      ),
    );
  }, []);

  const handleQuickSellHome = useCallback(() => {
    const runtime = getLoadedInvestorLifeRuntime();
    const prev = simStateRef.current;
    if (!runtime || !prev) return;
    const next = runtime.engine.quickSellHome(prev);
    if (next === prev) return;
    simStateRef.current = next;
    setSimState(next);
    setStageReaction(
      runtime.stageReaction.deriveStageReactionFromHubAction(
        prev,
        next,
        'assets_sell_home',
        ++stageReactionSeqRef.current,
      ),
    );
  }, []);

  const handleUpdateTierStats = useCallback(
    (tier: BirthTierId, snapshot: InvestorLifeStatsSnapshot) => {
      setStatsByTier((prev) => ({
        ...prev,
        [tier]: snapshot,
      }));
    },
    [],
  );

  return (
    <div data-testid="investor-life-sim" className="space-y-6">
      {/* STAGE 1: BIRTH ROLL SCREEN (Zero heavy engine/event bundle required) */}
      {phase === 'birth' && (
        <InvestorLifeBirthStage
          hasRolled={hasRolled}
          birthPreview={effectiveBirthPreview}
          autoNameHint={resolvedAutoName}
          avatar={avatarDraft}
          customName={customNameDraft}
          initialChallenge={initialChallenge}
          startingPlay={startingPlay}
          startError={startError}
          archive={archive}
          archiveOpen={archiveOpen}
          onChangeAvatar={setAvatarDraft}
          onChangeCustomName={setCustomNameDraft}
          onToggleArchive={() => setArchiveOpen((v) => !v)}
          onPrefetchRuntime={prefetchPlayRuntime}
          onRollBirth={handleRollBirth}
          onStartLife={() => void handleStartLife()}
        />
      )}

      {/* STAGE 2: LAZY-LOADED PLAYING STAGE (Childhood scenes + Adult Active Hub + Pop-in Crossroad Cards) */}
      {simState && simState.phase === 'playing' && (() => {
        const PlayingStage = getLoadedInvestorLifeRuntime()?.PlayingStage;
        if (!PlayingStage) return null;
        return (
          <PlayingStage
            simState={simState}
            pendingBeat={pendingBeat}
            stageReaction={stageReaction}
            isAutoAdvancing={isAutoAdvancing}
            onDismissBeat={() => {
              setPendingBeat(null);
              setStageReaction(null);
            }}
            onChoose={handleChoose}
            onRunHubAction={handleRunHubAction}
            onFlushAutoAdvance={handleFlushAutoAdvance}
            onApplyPreset={handleApplyPreset}
            onAdjustAllocation={handleAdjustAllocation}
            onQuickBuyHome={handleQuickBuyHome}
            onQuickSellHome={handleQuickSellHome}
            onRestart={handleRollBirth}
          />
        );
      })()}

      {/* STAGE 3: LAZY-LOADED EPILOGUE & OPEN ENDING STAGE */}
      {simState && simState.phase === 'ended' && simState.result && (
        <EpilogueErrorBoundary
          key={epilogueLoader.key}
          onRetry={handleRetryEpilogue}
          onPlayAgain={handleRollBirth}
        >
          <Suspense
            fallback={
              <div className="border-t-2 border-t-[var(--border-ink)] border-x border-b border-[var(--border-hairline)] bg-[var(--surface-content)] p-6 text-center text-sm text-[var(--ink-secondary)]">
                생애 결산 보고서를 정리하는 중입니다
              </div>
            }
          >
            <epilogueLoader.Component
              simState={simState}
              shareUrl={shareUrl}
              runId={runIdRef.current}
              activeChallenge={
                initialChallenge && simState.profile.seed === initialChallenge.seed
                  ? initialChallenge
                  : null
              }
              activeTierStats={statsByTier[simState.profile.birthTier]}
              archive={archive}
              archiveOpen={archiveOpen}
              onToggleArchive={() => setArchiveOpen((v) => !v)}
              onUpdateTierStats={handleUpdateTierStats}
              onPlayAgain={handleRollBirth}
            />
          </Suspense>
        </EpilogueErrorBoundary>
      )}
    </div>
  );
}
