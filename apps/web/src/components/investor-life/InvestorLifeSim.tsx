import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  trackLifeAbandon,
  trackLifeBirthRoll,
  trackLifeComplete,
  trackLifeMilestonesForTurn,
  trackLifePlayStart,
  trackShareEngage,
  trackShareLanding,
  type LifeMilestoneKey,
} from '../../lib/analytics-events.js';
import {
  appendLifeArchiveRecord,
  buildArchiveRecordFromState,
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
} from '../../lib/investor-life/types.js';
import {
  computeChallengeOutcome,
  type InvestorLifeChallengeShare,
} from '../../lib/share/share-codec.js';
import { EpilogueErrorBoundary } from './EpilogueErrorBoundary.tsx';
import { InvestorLifeBirthStage } from './InvestorLifeBirthStage.tsx';
import { createTelemetryRunId } from './investor-life-ui-helpers.js';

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

  const recordedRunRef = useRef<string | null>(null);
  const simStateRef = useRef<LifeSimState | null>(simState);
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

  // Preload epilogue chunk once the player approaches late adulthood
  useEffect(() => {
    if (simState && simState.phase === 'playing' && simState.age >= 50) {
      void loadEpilogueStage().catch(() => {});
    }
  }, [simState]);

  // Send 1-time anonymous abandonment batch if player leaves after >= 3 turns
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPageHide = () => {
      const cur = simStateRef.current;
      if (!cur || cur.phase !== 'playing') return;
      if (!sentGaAbandonRef.current && cur.turnCount >= 1) {
        sentGaAbandonRef.current = true;
        trackLifeAbandon({ age: cur.age, turnCount: cur.turnCount, birthTier: cur.profile.birthTier, birthYear: cur.profile.birthYear });
      }
      if (sentTelemetryRef.current || picksRef.current.length < 3) return;
      sentTelemetryRef.current = true;
      const body = JSON.stringify({
        kind: 'run_batch',
        runId: runIdRef.current,
        outcomeType: 'abandoned',
        finalAge: Math.max(0, Math.min(135, cur.age)),
        picks: picksRef.current.slice(0, 100),
      });
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const queued = navigator.sendBeacon(
          '/api/investor-life/telemetry',
          new Blob([body], { type: 'application/json' }),
        );
        if (queued) return;
      }
      void fetch('/api/investor-life/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {});
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, []);

  // Sync immersive game viewport layout attributes on <html> across birth, playing, and ended phases
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isPlaying = phase === 'playing';
    document.documentElement.dataset.ilPhase = phase;
    document.documentElement.dataset.ilPlaying = isPlaying ? 'true' : 'false';
    if (typeof window === 'undefined') return;

    const isMobileViewport = window.innerWidth < 1024;
    if (isMobileViewport) {
      if ((phase === 'playing' || phase === 'birth') && window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: 'auto' });
        const rafId = window.requestAnimationFrame(() => {
          if (window.scrollY > 0) {
            window.scrollTo({ top: 0, behavior: 'auto' });
          }
        });
        return () => {
          window.cancelAnimationFrame(rafId);
        };
      }
      return;
    }

    if (phase === 'playing') {
      // Desktop playing hides masthead & starts flush under sticky top nav at scrollY = 0
      if (window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: 'auto' });
        const rafId = window.requestAnimationFrame(() => {
          if (window.scrollY > 0) {
            window.scrollTo({ top: 0, behavior: 'auto' });
          }
        });
        return () => window.cancelAnimationFrame(rafId);
      }
      return;
    }

    if ((phase === 'birth' || phase === 'ended') && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [phase]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (typeof document === 'undefined') return;
      delete document.documentElement.dataset.ilPhase;
      delete document.documentElement.dataset.ilPlaying;
    };
  }, []);

  // Keep mobile anchored at top and bring desktop back to HUD if scrolled past it on turn/mode transitions
  const turnCount = simState?.turnCount ?? 0;
  const turnMode = simState?.turnMode ?? 'event';
  const hasPendingBeat = Boolean(pendingBeat);
  useEffect(() => {
    if (phase !== 'playing' || typeof window === 'undefined') {
      return;
    }
    if (window.innerWidth < 1024) {
      if (window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      const rafId = window.requestAnimationFrame(() => {
        if (window.scrollY > 0) {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      });
      return () => window.cancelAnimationFrame(rafId);
    }

    const restoreDesktopHudIfClipped = () => {
      const simSection = document.querySelector<HTMLElement>('[data-il-sim-section]');
      const siteNav = document.querySelector<HTMLElement>('header[data-site-nav]');
      if (!simSection) return;
      const navHeight = siteNav ? siteNav.getBoundingClientRect().height : 52;
      if (simSection.getBoundingClientRect().top < navHeight - 4) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };
    const rafId = window.requestAnimationFrame(restoreDesktopHudIfClipped);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, turnCount, turnMode, hasPendingBeat]);

  // Automatically record completed life into infinite local archive when a run ends
  useEffect(() => {
    if (!simState || simState.phase !== 'ended' || !simState.result) return;
    const runSignature = `${simState.profile.seed}:${simState.result.finalAge}:${simState.result.endReason}:${simState.result.turnCount}`;
    if (recordedRunRef.current === runSignature) return;
    recordedRunRef.current = runSignature;
    sentGaAbandonRef.current = true;
    const { result, profile } = simState;
    const matchedChallenge =
      initialChallenge && profile.seed === initialChallenge.seed ? initialChallenge : null;
    const challengeOutcome = matchedChallenge
      ? computeChallengeOutcome(result.finalNetWorthMan, matchedChallenge.finalNetWorthMan)
      : undefined;
    trackLifeComplete({
      birthTier: profile.birthTier,
      birthYear: profile.birthYear,
      finalAge: result.finalAge,
      turnCount: result.turnCount,
      endReason: result.endReason,
      wealthBand: result.openEnding.wealthBand,
      lifeAxis: result.openEnding.lifeAxis,
      estimatedTopPercentile: result.estimatedTopPercentile,
      ...(matchedChallenge ? { fromChallenge: true, challengeOutcome } : {}),
    });
    if (matchedChallenge && challengeOutcome) {
      trackShareEngage({
        surface: 'investor_life',
        shareKind: 'challenge',
        action: 'complete_challenge',
        challengeOutcome,
      });
    }

    setArchive((prev) => {
      const record = buildArchiveRecordFromState(simState);
      if (!record) return prev;
      return appendLifeArchiveRecord(prev, record).archive;
    });

    if (!sentTelemetryRef.current && picksRef.current.length > 0 && typeof fetch === 'function') {
      sentTelemetryRef.current = true;
      const body = JSON.stringify({
        kind: 'run_batch',
        runId: runIdRef.current,
        outcomeType: 'completed',
        finalAge: Math.max(0, Math.min(135, simState.result.finalAge)),
        picks: picksRef.current.slice(0, 100),
      });
      void fetch('/api/investor-life/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  }, [simState, initialChallenge]);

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
    trackLifeBirthRoll({ rollType, birthTier: fresh.profile.birthTier, birthYear: fresh.profile.birthYear, birthRegion: fresh.profile.birthRegion });
    setBirthPreview(fresh);
    setSimState(null);
    setHasRolled(true);
    setPendingBeat(null);
    setStartingPlay(false);
    setStartError(null);
    prefetchPlayRuntime();
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [birthPreview.profile.openingEventId, hasRolled, prefetchPlayRuntime]);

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
      setSimState(runtime.engine.startPlayingLife(initial));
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
  }, [archive.records.length, effectiveBirthPreview, initialChallenge, initialSeed, startingPlay]);

  const handleRetryEpilogue = useCallback(() => {
    setEpilogueLoader((prev) => ({
      key: prev.key + 1,
      Component: lazy(loadEpilogueStage),
    }));
  }, []);

  const handleChoose = useCallback((choiceId: string) => {
    const prev = simStateRef.current;
    const runtime = getLoadedInvestorLifeRuntime();
    if (!prev || !runtime || prev.phase !== 'playing' || !prev.currentEvent) return;
    const evId = prev.currentEvent.id;
    if (!picksRef.current.some((p) => p.eventId === evId)) {
      picksRef.current.push({ eventId: evId, choiceId });
    }
    const next = runtime.engine.resolveYearlyChoice(prev, choiceId);
    trackLifeMilestonesForTurn(next.turnCount, next.age, next.profile.birthTier, sentMilestonesRef.current);
    if (next.phase === 'ended') {
      void loadEpilogueStage().catch(() => {});
    }
    const beat = runtime.storyImmersion.buildResultBeatIfMajor(prev, next);
    setSimState(next);
    setPendingBeat(beat);
  }, []);

  const handleRunHubAction = useCallback((actionId: string) => {
    const prev = simStateRef.current;
    const runtime = getLoadedInvestorLifeRuntime();
    if (!prev || !runtime || prev.phase !== 'playing' || prev.turnMode !== 'hub') return;
    const next = runtime.engine.performHubAction(prev, actionId);
    if (next === prev) return;
    trackLifeMilestonesForTurn(next.turnCount, next.age, next.profile.birthTier, sentMilestonesRef.current);
    if (next.phase === 'ended') {
      void loadEpilogueStage().catch(() => {});
    }
    setSimState(next);
    setPendingBeat(null);
  }, []);

  const handleAdvanceYears = useCallback((stepYears: number) => {
    const prev = simStateRef.current;
    const runtime = getLoadedInvestorLifeRuntime();
    if (!prev || !runtime || prev.phase !== 'playing' || prev.turnMode !== 'hub') return;
    const next = runtime.engine.advanceLifeYears(prev, stepYears);
    if (next === prev) return;
    trackLifeMilestonesForTurn(next.turnCount, next.age, next.profile.birthTier, sentMilestonesRef.current);
    if (next.phase === 'ended') {
      void loadEpilogueStage().catch(() => {});
    }
    setSimState(next);
    setPendingBeat(null);
  }, []);

  const handleApplyPreset = useCallback((allocation: PortfolioAllocation) => {
    const runtime = getLoadedInvestorLifeRuntime();
    if (!runtime) return;
    setSimState((prev) => (prev ? runtime.engine.updatePortfolioAllocation(prev, allocation) : prev));
  }, []);

  const handleAdjustAllocation = useCallback(
    (key: keyof PortfolioAllocation, delta: number) => {
      const runtime = getLoadedInvestorLifeRuntime();
      if (!runtime) return;
      setSimState((prev) => {
        if (!prev) return prev;
        const current = prev.allocation[key];
        const nextVal = Math.max(0, Math.min(100, current + delta));
        if (nextVal === current) return prev;
        const diff = nextVal - current;

        const others: Array<keyof PortfolioAllocation> = [
          'cashPct',
          'usStockPct',
          'krStockPct',
          'highRiskPct',
        ].filter((k) => k !== key) as Array<keyof PortfolioAllocation>;

        const updated: PortfolioAllocation = { ...prev.allocation, [key]: nextVal };
        let remaining = diff;
        for (const otherKey of others) {
          if (remaining === 0) break;
          if (remaining > 0) {
            const take = Math.min(updated[otherKey], remaining);
            updated[otherKey] -= take;
            remaining -= take;
          } else {
            const add = Math.min(100 - updated[otherKey], -remaining);
            updated[otherKey] += add;
            remaining += add;
          }
        }
        return runtime.engine.updatePortfolioAllocation(prev, updated);
      });
    },
    [],
  );

  const handleQuickBuyHome = useCallback(() => {
    const runtime = getLoadedInvestorLifeRuntime();
    if (!runtime) return;
    setSimState((prev) => (prev ? runtime.engine.quickBuyHome(prev) : prev));
  }, []);

  const handleQuickSellHome = useCallback(() => {
    const runtime = getLoadedInvestorLifeRuntime();
    if (!runtime) return;
    setSimState((prev) => (prev ? runtime.engine.quickSellHome(prev) : prev));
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
            onDismissBeat={() => setPendingBeat(null)}
            onChoose={handleChoose}
            onRunHubAction={handleRunHubAction}
            onAdvanceYears={handleAdvanceYears}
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
