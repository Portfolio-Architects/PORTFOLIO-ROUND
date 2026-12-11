import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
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
  readLifeArchive,
  type LifeArchiveStorage,
} from '../../lib/investor-life/archive-storage.js';
import { BIRTH_TIER_META, REGION_META } from '../../lib/investor-life/birth.js';
import { createBirthPreview, type BirthPreview } from '../../lib/investor-life/birth-preview.js';
import {
  ensureInvestorLifeRuntimeLoaded,
  getLoadedInvestorLifeRuntime,
} from '../../lib/investor-life/client-runtime.js';
import {
  getAdaptiveBirthTierSummary,
  getAdaptiveCityLabel,
  getAdaptiveRegionSummary,
  getAdaptiveStatLabels,
  getAdaptiveTraitSummary,
  getEraDisplayName,
} from '../../lib/investor-life/era-context.js';
import type { InvestorLifeStatsSnapshot } from '../../lib/investor-life/stats.js';
import type { ResultBeatPayload } from '../../lib/investor-life/story-immersion.js';
import type {
  BirthTierId,
  LifeSimState,
  LifeStats,
  PortfolioAllocation,
} from '../../lib/investor-life/types.js';
import {
  computeChallengeOutcome,
  type InvestorLifeChallengeShare,
} from '../../lib/share/share-codec.js';
import { EpilogueErrorBoundary } from './EpilogueErrorBoundary.tsx';
import { InvestorLifeArchiveDrawer } from './InvestorLifeArchiveDrawer.tsx';
import { InvestorLifeChallengeBanner } from './InvestorLifeChallengeBanner.tsx';
import {
  createTelemetryRunId,
  getStatToneClass,
  STAT_KEYS,
} from './investor-life-ui-helpers.js';

const loadEpilogueStage = () => import('./InvestorLifeEpilogueStage.tsx');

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

  const phase: 'birth' | 'playing' | 'ended' = simState?.phase ?? 'birth';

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
  }, []);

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
      const alignDesktopPlay = () => {
        const simSection = document.querySelector<HTMLElement>('[data-il-sim-section]');
        const playStage = document.querySelector<HTMLElement>('[data-testid="il-playing-stage"]');
        const siteNav = document.querySelector<HTMLElement>('header[data-site-nav]');
        if (!simSection || !playStage) return;
        const navHeight = siteNav ? siteNav.getBoundingClientRect().height : 48;
        const playBottomAtTop = window.scrollY + playStage.getBoundingClientRect().bottom;
        if (window.scrollY > 0 || playBottomAtTop > window.innerHeight - 12) {
          const targetY = Math.max(
            0,
            Math.round(window.scrollY + simSection.getBoundingClientRect().top - navHeight - 16),
          );
          if (Math.abs(window.scrollY - targetY) > 1) {
            window.scrollTo({ top: targetY, behavior: 'auto' });
          }
        }
      };
      alignDesktopPlay();
      const rafId = window.requestAnimationFrame(alignDesktopPlay);
      return () => {
        window.cancelAnimationFrame(rafId);
      };
    }

    if (phase === 'birth' && window.scrollY > 0) {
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

  // Keep mobile single-screen play anchored at top across turn transitions
  const turnCount = simState?.turnCount ?? 0;
  useEffect(() => {
    if (phase !== 'playing' || typeof window === 'undefined' || window.innerWidth >= 1024) {
      return;
    }
    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    const rafId = window.requestAnimationFrame(() => {
      if (window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, turnCount]);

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
    const fresh = createBirthPreview();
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
  }, [hasRolled, prefetchPlayRuntime]);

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
      const initial = runtime.engine.buildLifeStateFromProfile(
        birthPreview.profile,
        birthPreview.nextRngState,
        'birth',
      );
      setSimState(runtime.engine.startPlayingLife(initial));
      setPendingBeat(null);
      const isChallengeStart = Boolean(
        initialChallenge && birthPreview.profile.seed === initialChallenge.seed,
      );
      trackLifePlayStart({
        birthTier: birthPreview.profile.birthTier,
        birthYear: birthPreview.profile.birthYear,
        birthRegion: birthPreview.profile.birthRegion,
        isReplay: archive.records.length > 0,
        fromSeed: initialSeed !== null && birthPreview.profile.seed === initialSeed,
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
  }, [archive.records.length, birthPreview, initialChallenge, initialSeed, startingPlay]);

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

  const profile = birthPreview.profile;
  const isChallengeBirth = Boolean(initialChallenge && profile.seed === initialChallenge.seed);
  const currentRegionMeta = REGION_META[profile.birthRegion];
  const currentTierMeta = BIRTH_TIER_META[profile.birthTier];
  const statLabelItems = getAdaptiveStatLabels('everyday');
  const adaptiveBirthCity = getAdaptiveCityLabel(profile.birthCityName, profile.birthYear);
  const adaptiveRegionSummary = getAdaptiveRegionSummary(
    profile.birthRegion,
    profile.birthYear,
    currentRegionMeta.summary,
  );
  const adaptiveBirthTierSummary = getAdaptiveBirthTierSummary(
    profile.birthTier,
    profile.birthYear,
    currentTierMeta.summary,
  );
  const adaptiveTraitSummary = getAdaptiveTraitSummary(
    profile.trait,
    profile.birthYear,
    profile.traitSummary,
  );

  const getStatDisplay = (key: keyof LifeStats): { label: string; shortLabel: string } => {
    const found = statLabelItems.find((item) => item.key === key);
    return found ? { label: found.label, shortLabel: found.shortLabel } : { label: key, shortLabel: key };
  };

  return (
    <div data-testid="investor-life-sim" className="space-y-6">
      {/* STAGE 1: BIRTH ROLL SCREEN (Zero heavy engine/event bundle required) */}
      {phase === 'birth' && (
        <div
          data-testid="il-birth-stage"
          className="flex flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 sm:p-8"
        >
          {!hasRolled ? (
            <div className="mx-auto flex w-full max-w-[64ch] flex-1 flex-col justify-between gap-6 py-2 text-center sm:justify-center sm:gap-7 sm:py-4">
              <div className="my-auto space-y-5 sm:my-0 sm:space-y-6">
                <div className="space-y-2.5 sm:space-y-3">
                  <div className="text-xs font-semibold text-[var(--accent-ink)] lg:hidden">
                    투자 인생 시뮬레이션
                  </div>
                  <h2 className="font-editorial-serif break-keep text-[23px] font-bold leading-[1.35] tracking-[-0.028em] text-[var(--ink-primary)] [text-wrap:balance] sm:text-[28px]">
                    이번 생은 몇 년도, 어느 동네에서 시작될까요
                  </h2>
                  <p className="mx-auto max-w-[44ch] break-keep text-[14px] leading-[1.72] text-[var(--ink-secondary)] [text-wrap:balance] sm:text-[14.5px] sm:leading-[1.75]">
                    태어날 해와 동네, 집안 형편은 고를 수 없습니다. 출발선은 정해져 나오지만 그다음 선택은 온전히 내 몫입니다.
                  </p>
                </div>

                <div
                  data-il-birth-preview
                  className="flex flex-col gap-2.5 border-y border-[var(--border-hairline)] py-4 text-left sm:grid sm:grid-cols-3 sm:gap-4"
                >
                  <div className="flex items-baseline justify-between gap-3 sm:block">
                    <div className="text-[12px] text-[var(--ink-muted)] sm:text-[11.5px]">태어난 해</div>
                    <div className="text-[14px] font-bold text-[var(--ink-secondary)] sm:mt-0.5">
                      <span className="font-mono-num tracking-[0.06em]">????</span>년
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 sm:block">
                    <div className="text-[12px] text-[var(--ink-muted)] sm:text-[11.5px]">출생지</div>
                    <div className="text-[14px] font-bold text-[var(--ink-secondary)] sm:mt-0.5">
                      비공개
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 sm:block">
                    <div className="text-[12px] text-[var(--ink-muted)] sm:text-[11.5px]">가정 형편</div>
                    <div className="text-[14px] font-bold text-[var(--ink-secondary)] sm:mt-0.5">
                      탄생 후 확인
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  data-testid="il-birth-btn"
                  onPointerEnter={prefetchPlayRuntime}
                  onFocus={prefetchPlayRuntime}
                  onClick={handleRollBirth}
                  className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl bg-[var(--ink-primary)] px-7 py-3.5 text-[15px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 sm:w-auto"
                >
                  대한민국에서 태어나기
                </button>
              </div>
            </div>
          ) : (
            <div data-testid="il-birth-card" className="flex flex-1 flex-col gap-4 sm:gap-6">
              <div
                data-il-birth-header
                className="flex shrink-0 flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-ink)] pb-3 sm:pb-4"
              >
                <div>
                  <div className="text-xs font-semibold text-[var(--accent-ink)]">출생 기록</div>
                  <h2 className="font-editorial-serif mt-0.5 break-keep text-[20px] font-bold leading-[1.32] text-[var(--ink-primary)] sm:mt-1 sm:text-[26px] sm:leading-[1.35]">
                    <span data-testid="il-birth-year" className="font-mono-num">
                      {profile.birthYear}
                    </span>
                    년생 {adaptiveBirthCity} 출생
                  </h2>
                </div>
                <div className="text-xs font-semibold text-[var(--ink-secondary)]">
                  {getEraDisplayName(profile.birthYear)}
                </div>
              </div>

              {isChallengeBirth && initialChallenge && (
                <InvestorLifeChallengeBanner
                  challenge={initialChallenge}
                  birthYear={profile.birthYear}
                  birthCityLabel={adaptiveBirthCity}
                  birthTierShortLabel={currentTierMeta.shortLabel}
                />
              )}

              <div className="my-auto flex flex-col gap-3.5 sm:gap-5 lg:my-0">
                <div data-il-birth-grid className="grid grid-cols-2 gap-2.5 sm:gap-4">
                  <div data-il-birth-box className="rounded-xl bg-[var(--surface-recessed)] p-3 sm:p-4">
                    <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                      태어난 시대
                    </div>
                    <div className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[16px]">
                      {profile.cohortLabel}
                    </div>
                    <p
                      data-il-birth-desc
                      className="mt-1 break-keep text-[11.5px] leading-[1.5] text-[var(--ink-secondary)] sm:mt-1.5 sm:text-[13px] sm:leading-[1.6]"
                    >
                      <span className="font-mono-num">{profile.birthYear}</span>년 0세로 태어나
                      시대의 파도와 선택을 건너며 한 평생을 살아갑니다.
                    </p>
                  </div>

                  <div data-il-birth-box className="rounded-xl bg-[var(--surface-recessed)] p-3 sm:p-4">
                    <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                      출생 권역
                    </div>
                    <div
                      data-testid="il-birth-region"
                      className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[16px]"
                    >
                      {profile.birthRegionLabel} ({adaptiveBirthCity})
                    </div>
                    <p
                      data-il-birth-desc
                      className="mt-1 break-keep text-[11.5px] leading-[1.5] text-[var(--ink-secondary)] sm:mt-1.5 sm:text-[13px] sm:leading-[1.6]"
                    >
                      {adaptiveRegionSummary}
                    </p>
                  </div>

                  <div data-il-birth-box className="rounded-xl bg-[var(--surface-recessed)] p-3 sm:p-4">
                    <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                      가정 형편
                    </div>
                    <div
                      data-testid="il-birth-tier"
                      className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[16px]"
                    >
                      {profile.birthPercentileLabel} ({currentTierMeta.shortLabel})
                    </div>
                    <p
                      data-il-birth-desc
                      className="mt-1 break-keep text-[11.5px] leading-[1.5] text-[var(--ink-secondary)] sm:mt-1.5 sm:text-[13px] sm:leading-[1.6]"
                    >
                      {adaptiveBirthTierSummary}
                    </p>
                  </div>

                  <div data-il-birth-box className="rounded-xl bg-[var(--surface-recessed)] p-3 sm:p-4">
                    <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                      타고난 기질
                    </div>
                    <div className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[16px]">
                      {profile.traitLabel}
                    </div>
                    <p
                      data-il-birth-desc
                      className="mt-1 break-keep text-[11.5px] leading-[1.5] text-[var(--ink-secondary)] sm:mt-1.5 sm:text-[13px] sm:leading-[1.6]"
                    >
                      {adaptiveTraitSummary}
                    </p>
                  </div>
                </div>

                {/* Initial 4-axis preview */}
                <div
                  data-il-birth-stats
                  className="grid grid-cols-4 gap-2 border-t border-[var(--border-hairline)] pt-3 sm:gap-4 sm:pt-4"
                >
                  {STAT_KEYS.map((key) => {
                    const meta = getStatDisplay(key);
                    return (
                      <div key={key} className="min-w-0">
                        <div className="flex items-baseline justify-between gap-0.5 text-[11px] sm:text-xs">
                          <span className="truncate font-semibold text-[var(--ink-secondary)]">
                            <span className="sm:hidden">{meta.shortLabel}</span>
                            <span className="hidden sm:inline">{meta.label}</span>
                          </span>
                          <span className="font-mono-num shrink-0 font-bold text-[var(--ink-primary)]">
                            {birthPreview.stats[key]}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)] sm:mt-1.5">
                          <div
                            className={`h-full rounded-full ${getStatToneClass(birthPreview.stats[key])}`}
                            style={{ width: `${birthPreview.stats[key]}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div
                data-il-birth-actions
                className="mt-auto flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 lg:mt-0"
              >
                <button
                  type="button"
                  data-testid="il-start-life-btn"
                  disabled={startingPlay}
                  onClick={() => void handleStartLife()}
                  className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl bg-[var(--ink-primary)] px-6 py-3.5 text-[14.5px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 disabled:opacity-60 sm:w-auto"
                >
                  {startingPlay
                    ? '인생 준비 중'
                    : isChallengeBirth
                      ? '같은 조건으로 도전하기'
                      : '0세부터 살아보기'}
                </button>
                <button
                  type="button"
                  data-testid="il-reroll-btn"
                  onClick={handleRollBirth}
                  className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-content)] px-5 py-2.5 text-[13.5px] font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--surface-recessed)] sm:w-auto sm:py-3.5 sm:text-[14px]"
                >
                  {isChallengeBirth ? '다른 출발선으로 시작' : '다른 시대로 다시 태어나기'}
                </button>
              </div>
              {startError && (
                <p
                  role="alert"
                  data-testid="il-start-error"
                  className="break-keep text-xs font-medium text-[var(--semantic-pressure)]"
                >
                  {startError}
                </p>
              )}
            </div>
          )}

          <div data-il-archive-wrap className="mt-4 shrink-0 sm:mt-6 lg:mt-auto lg:pt-6">
            <InvestorLifeArchiveDrawer
              archive={archive}
              open={archiveOpen}
              onToggle={() => setArchiveOpen((v) => !v)}
            />
          </div>
        </div>
      )}

      {/* STAGE 2: LAZY-LOADED PLAYING STAGE */}
      {simState && simState.phase === 'playing' && simState.currentEvent && (() => {
        const PlayingStage = getLoadedInvestorLifeRuntime()?.PlayingStage;
        if (!PlayingStage) return null;
        return (
          <PlayingStage
            simState={simState}
            pendingBeat={pendingBeat}
            onDismissBeat={() => setPendingBeat(null)}
            onChoose={handleChoose}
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
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-6 text-center text-sm text-[var(--ink-secondary)]">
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
