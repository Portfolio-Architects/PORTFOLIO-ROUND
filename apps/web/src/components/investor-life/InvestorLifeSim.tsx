import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  appendLifeArchiveRecord,
  buildArchiveRecordFromState,
  readLifeArchive,
  type LifeArchiveStorage,
} from '../../lib/investor-life/archive-storage.js';
import {
  BIRTH_TIER_META,
  formatKrwMan,
  REGION_META,
} from '../../lib/investor-life/birth.js';
import { buildCumulativeSummaryRows } from '../../lib/investor-life/cumulative-ledger.js';
import {
  canQuickBuyHome,
  computeNetWorthMan,
  createInitialLifeState,
  getVisibleChoices,
  quickBuyHome,
  quickSellHome,
  resolveChoiceLabel,
  resolveEventDescription,
  resolveEventTitle,
  resolveYearlyChoice,
  startPlayingLife,
  updatePortfolioAllocation,
} from '../../lib/investor-life/engine.js';
import {
  getAdaptiveBirthTierSummary,
  getAdaptiveBucketLabels,
  getAdaptiveCityLabel,
  getAdaptiveHousingLabel,
  getAdaptiveMarketLabels,
  getAdaptivePortfolioPresets,
  getAdaptiveRegionSummary,
  getAdaptiveStatLabels,
  getAdaptiveTraitSummary,
  getEraDisplayName,
  getInvestDepthTier,
} from '../../lib/investor-life/era-context.js';
import {
  buildInvestorLifeShareText,
  downloadInvestorLifeCardPng,
} from '../../lib/investor-life/share-card-canvas.js';
import { deriveLifeStatusProfile } from '../../lib/investor-life/status-axes.js';
import {
  buildResultBeatIfMajor,
  deriveActiveForeshadowing,
  deriveEventMemoryLine,
  detectEventAtmosphere,
  getLifeChapter,
  isNewChapterEntry,
  type ResultBeatPayload,
} from '../../lib/investor-life/story-immersion.js';
import type { InvestorLifeStatsSnapshot } from '../../lib/investor-life/stats.js';
import type { TelemetryReactionCode } from '../../lib/investor-life/telemetry-schema.js';
import type {
  BirthTierId,
  LifeSimState,
  LifeStats,
  PortfolioAllocation,
} from '../../lib/investor-life/types.js';
import { InvestorLifeChart } from './InvestorLifeChart.tsx';

const SESSION_STORAGE_KEY = 'round-investor-life-session-v1';

function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return 'ssr-session-id';
  try {
    const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const generated = `il_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `il_${Date.now().toString(36)}_fallback`;
  }
}

function createTelemetryRunId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `ilr_${Date.now().toString(36)}_${rand}`;
}

const ENDING_REACTION_OPTIONS: ReadonlyArray<{ code: TelemetryReactionCode; label: string }> = [
  { code: 'fun', label: '재밌었다' },
  { code: 'moved', label: '여운이 남았다' },
  { code: 'predictable', label: '뻔했다' },
];

function formatSignedPct(val: number): string {
  if (!Number.isFinite(val)) return '0.0%';
  const rounded = Math.abs(val) < 0.05 ? 0 : val;
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}%`;
}

function formatSignedMan(val: number): string {
  if (!Number.isFinite(val) || val === 0) return '0원';
  return `${val > 0 ? '+' : ''}${formatKrwMan(val, { compact: true })}`;
}

function getStatToneClass(val: number): string {
  if (val < 35) return 'bg-[var(--semantic-pressure)]';
  if (val >= 70) return 'bg-[var(--semantic-benefit)]';
  return 'bg-[var(--ink-primary)]';
}

export interface InvestorLifeSimProps {
  initialStatsByTier: Record<BirthTierId, InvestorLifeStatsSnapshot>;
  shareUrl: string;
  initialSeed?: number | null;
}

const STAT_KEYS: ReadonlyArray<keyof LifeStats> = ['career', 'literacy', 'happiness', 'health'];

const ALLOC_BAR_COLORS: Record<keyof PortfolioAllocation, string> = {
  cashPct: 'var(--strat-direct)',
  krStockPct: 'var(--strat-isa)',
  usStockPct: 'var(--strat-combo)',
  highRiskPct: 'var(--strat-pension)',
};

const ALLOC_KEYS: ReadonlyArray<keyof PortfolioAllocation> = [
  'cashPct',
  'krStockPct',
  'usStockPct',
  'highRiskPct',
];

export function InvestorLifeSim({
  initialStatsByTier,
  shareUrl,
  initialSeed = null,
}: InvestorLifeSimProps) {
  const [hasRolled, setHasRolled] = useState<boolean>(initialSeed !== null);
  const [simState, setSimState] = useState<LifeSimState>(() =>
    createInitialLifeState(initialSeed ?? 20260401),
  );
  const [archive, setArchive] = useState<LifeArchiveStorage>({ version: 2, records: [] });
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<'none' | 'assets' | 'chronicle'>('none');
  const [chronicleTab, setChronicleTab] = useState<'ledger' | 'log'>('log');
  const [isDesktop, setIsDesktop] = useState<boolean>(true);

  const [statsByTier, setStatsByTier] =
    useState<Record<BirthTierId, InvestorLifeStatsSnapshot>>(initialStatsByTier);
  const [recordStatus, setRecordStatus] = useState<
    'idle' | 'submitting' | 'recorded' | 'duplicate' | 'limited' | 'error'
  >('idle');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied'>('idle');
  const [pngBusy, setPngBusy] = useState(false);
  const [reactionCode, setReactionCode] = useState<TelemetryReactionCode | null>(null);
  const [reactionBusy, setReactionBusy] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [pendingBeat, setPendingBeat] = useState<ResultBeatPayload | null>(null);

  const recordedRunRef = useRef<string | null>(null);
  const simStateRef = useRef<LifeSimState>(simState);
  const runIdRef = useRef<string>(createTelemetryRunId());
  const picksRef = useRef<Array<{ eventId: string; choiceId: string }>>([]);
  const sentTelemetryRef = useRef<boolean>(false);

  useEffect(() => {
    simStateRef.current = simState;
  }, [simState]);

  useEffect(() => {
    setArchive(readLifeArchive());
  }, []);

  // Send 1-time anonymous abandonment batch if player leaves after >= 3 turns
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPageHide = () => {
      if (sentTelemetryRef.current) return;
      const cur = simStateRef.current;
      if (cur.phase !== 'playing' || picksRef.current.length < 3) return;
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

  // Track lg (1024px) breakpoint so mobile drawers & desktop inline sidebar never duplicate testids
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => {
      setIsDesktop(mq.matches);
      if (mq.matches) {
        setMobileSheet('none');
      }
    };
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  // Sync immersive game viewport layout attributes on <html> across birth, playing, and ended phases
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isPlaying = simState.phase === 'playing';
    document.documentElement.dataset.ilPhase = simState.phase;
    document.documentElement.dataset.ilPlaying = isPlaying ? 'true' : 'false';
    if (!isPlaying) {
      setMobileSheet('none');
    }
    if (typeof window === 'undefined') return;

    const isMobileViewport = window.innerWidth < 1024;
    if (isMobileViewport) {
      if ((simState.phase === 'playing' || simState.phase === 'birth') && window.scrollY > 0) {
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

    if (simState.phase === 'playing') {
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

    if (simState.phase === 'birth' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [simState.phase]);

  useEffect(() => {
    return () => {
      if (typeof document === 'undefined') return;
      delete document.documentElement.dataset.ilPhase;
      delete document.documentElement.dataset.ilPlaying;
    };
  }, []);

  // Keep mobile single-screen play anchored at top across turn transitions (prevents focus/scroll-anchor drift)
  useEffect(() => {
    if (
      simState.phase !== 'playing' ||
      typeof window === 'undefined' ||
      window.innerWidth >= 1024
    ) {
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
  }, [simState.phase, simState.turnCount]);

  // Body scroll lock & Escape dismissal while a mobile bottom sheet is open
  useEffect(() => {
    if (mobileSheet === 'none' || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileSheet('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileSheet]);

  // Automatically record completed life into infinite local archive when a run ends
  useEffect(() => {
    if (simState.phase !== 'ended' || !simState.result) return;
    const runSignature = `${simState.profile.seed}:${simState.result.finalAge}:${simState.result.endReason}:${simState.result.turnCount}`;
    if (recordedRunRef.current === runSignature) return;
    recordedRunRef.current = runSignature;

    setArchive((prev) => {
      const record = buildArchiveRecordFromState(simState);
      if (!record) return prev;
      return appendLifeArchiveRecord(prev, record).archive;
    });

    // Silently dispatch 1-time anonymous completion telemetry batch (zero KRW amounts, zero PII)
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
  }, [simState]);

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

  useEffect(() => {
    setConfirmRestart(false);
  }, [simState.phase, simState.turnCount]);

  const handleRollBirth = useCallback(() => {
    const fresh = createInitialLifeState();
    runIdRef.current = createTelemetryRunId();
    picksRef.current = [];
    sentTelemetryRef.current = false;
    setSimState(fresh);
    setHasRolled(true);
    setPendingBeat(null);
    setConfirmRestart(false);
    setRecordStatus('idle');
    setCopyStatus('idle');
    setReactionCode(null);
    setReactionBusy(false);
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleStartLife = useCallback(() => {
    runIdRef.current = createTelemetryRunId();
    picksRef.current = [];
    sentTelemetryRef.current = false;
    setSimState((prev) => startPlayingLife(prev));
    setPendingBeat(null);
    setConfirmRestart(false);
    setRecordStatus('idle');
    setCopyStatus('idle');
    setReactionCode(null);
    setReactionBusy(false);
    setMobileSheet('none');
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleChoose = useCallback((choiceId: string) => {
    const prev = simStateRef.current;
    if (prev.phase !== 'playing' || !prev.currentEvent) return;
    const evId = prev.currentEvent.id;
    if (!picksRef.current.some((p) => p.eventId === evId)) {
      picksRef.current.push({ eventId: evId, choiceId });
    }
    const next = resolveYearlyChoice(prev, choiceId);
    const beat = buildResultBeatIfMajor(prev, next);
    setSimState(next);
    setPendingBeat(beat);
  }, []);

  const handleAdjustAllocation = useCallback(
    (key: keyof PortfolioAllocation, delta: number) => {
      setSimState((prev) => {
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
        return updatePortfolioAllocation(prev, updated);
      });
    },
    [],
  );

  const visibleChoices = useMemo(() => {
    if (simState.phase !== 'playing' || !simState.currentEvent) return [];
    return getVisibleChoices(simState.currentEvent, simState, simState.currentMarket);
  }, [simState]);

  // Keyboard shortcuts: Enter/Space/1 dismisses a major result beat; 1~5 picks choices on decision cards
  useEffect(() => {
    if (simState.phase !== 'playing' || mobileSheet !== 'none') return;
    if (!pendingBeat && visibleChoices.length === 0) return;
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
          setPendingBeat(null);
        }
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= visibleChoices.length) {
        const chosen = visibleChoices[num - 1];
        if (chosen) {
          e.preventDefault();
          handleChoose(chosen.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [simState.phase, visibleChoices, mobileSheet, pendingBeat, handleChoose]);

  const handleRecordAnonymousStats = useCallback(async () => {
    if (!simState.result || recordStatus === 'submitting') return;
    setRecordStatus('submitting');
    try {
      const res = await fetch('/api/investor-life/stats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birthTier: simState.profile.birthTier,
          finalAge: simState.result.finalAge,
          endReason: simState.result.endReason,
          wealthBand: simState.result.openEnding.wealthBand,
          lifeAxis: simState.result.openEnding.lifeAxis,
          sessionId: getOrCreateSessionId(),
        }),
      });
      const data = (await res.json()) as {
        accepted?: boolean;
        reason?: string;
        snapshot?: InvestorLifeStatsSnapshot;
      };
      if (data.snapshot) {
        setStatsByTier((prev) => ({
          ...prev,
          [simState.profile.birthTier]: data.snapshot!,
        }));
      }
      if (res.status === 201 && data.accepted) {
        setRecordStatus('recorded');
      } else if (res.status === 409) {
        setRecordStatus('duplicate');
      } else if (res.status === 429) {
        setRecordStatus('limited');
      } else {
        setRecordStatus('error');
      }
    } catch {
      setRecordStatus('error');
    }
  }, [simState, recordStatus]);

  const handleCopyShareText = useCallback(async () => {
    const text = buildInvestorLifeShareText({ state: simState, shareUrl });
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      }
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 2400);
    } catch {
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 2400);
    }
  }, [simState, shareUrl]);

  const handleSelectReaction = useCallback(
    async (code: TelemetryReactionCode) => {
      if (!simState.result || reactionCode !== null || reactionBusy) return;
      setReactionCode(code);
      setReactionBusy(true);
      try {
        await fetch('/api/investor-life/telemetry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind: 'reaction',
            runId: runIdRef.current,
            endingId: simState.result.openEnding.lifeAxis,
            reactionCode: code,
          }),
          keepalive: true,
        });
      } catch {
        // Best-effort anonymous reaction feedback
      } finally {
        setReactionBusy(false);
      }
    },
    [simState.result, reactionCode, reactionBusy],
  );

  const handleDownloadPng = useCallback(async () => {
    if (!simState.result || pngBusy) return;
    setPngBusy(true);
    try {
      await downloadInvestorLifeCardPng(
        { state: simState, shareUrl },
        `round-life-${simState.profile.birthYear}-${simState.result.finalAge}y-${simState.result.openEnding.lifeAxis}.png`,
      );
    } finally {
      setPngBusy(false);
    }
  }, [simState, shareUrl, pngBusy]);

  const currentNetWorthMan = computeNetWorthMan(simState);
  const currentRegionMeta = REGION_META[simState.currentRegion];
  const currentTierMeta = BIRTH_TIER_META[simState.profile.birthTier];
  const buyHomeInfo = canQuickBuyHome(simState);
  const activeTierStats = statsByTier[simState.profile.birthTier];

  const depthTier = getInvestDepthTier(simState.investDepth);
  const statLabelItems = getAdaptiveStatLabels(depthTier);
  const bucketLabels = getAdaptiveBucketLabels(simState.year, depthTier);
  const marketLabels = getAdaptiveMarketLabels(simState.year, depthTier);
  const housingLabel = getAdaptiveHousingLabel(simState.housing, simState.year);
  const adaptivePresets = getAdaptivePortfolioPresets(simState.year, depthTier);
  const adaptiveBirthCity = getAdaptiveCityLabel(
    simState.profile.birthCityName,
    simState.profile.birthYear,
  );
  const adaptiveRegionSummary = getAdaptiveRegionSummary(
    simState.profile.birthRegion,
    simState.profile.birthYear,
    currentRegionMeta.summary,
  );
  const adaptiveBirthTierSummary = getAdaptiveBirthTierSummary(
    simState.profile.birthTier,
    simState.profile.birthYear,
    currentTierMeta.summary,
  );
  const adaptiveTraitSummary = getAdaptiveTraitSummary(
    simState.profile.trait,
    simState.profile.birthYear,
    simState.profile.traitSummary,
  );
  const displayedLifeAxes = useMemo(() => {
    const top6 = activeTierStats.lifeAxes.slice(0, 6);
    const myAxis = simState.result?.openEnding.lifeAxis;
    if (!myAxis || top6.some((item) => item.key === myAxis)) {
      return top6;
    }
    const mine = activeTierStats.lifeAxes.find((item) => item.key === myAxis);
    if (!mine) return top6;
    return [...top6.slice(0, 5), mine];
  }, [activeTierStats.lifeAxes, simState.result?.openEnding.lifeAxis]);
  const ledgerRows = useMemo(() => buildCumulativeSummaryRows(simState), [simState]);
  const lifeStatus = useMemo(() => deriveLifeStatusProfile(simState), [simState]);
  const lifeChapter = useMemo(() => getLifeChapter(simState.age), [simState.age]);
  const enteringNewChapter = useMemo(() => isNewChapterEntry(simState), [simState]);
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
  const showFinancialTicker = simState.age >= 15 || depthTier !== 'everyday';

  const getStatDisplay = (key: keyof LifeStats): { label: string; shortLabel: string } => {
    const found = statLabelItems.find((item) => item.key === key);
    return found ? { label: found.label, shortLabel: found.shortLabel } : { label: key, shortLabel: key };
  };

  const getAllocLabel = (key: keyof PortfolioAllocation): string => {
    if (key === 'cashPct') return bucketLabels.cash;
    if (key === 'krStockPct') return bucketLabels.krStock;
    if (key === 'usStockPct') return bucketLabels.usStock;
    return bucketLabels.highRisk;
  };

  const renderAllocationSummary = () => (
    <span data-testid="il-alloc-summary" className="tabular-num">
      {bucketLabels.shortCash} <span className="font-mono-num">{simState.allocation.cashPct}%</span> /{' '}
      {bucketLabels.shortKr} <span className="font-mono-num">{simState.allocation.krStockPct}%</span> /{' '}
      {bucketLabels.shortUs} <span className="font-mono-num">{simState.allocation.usStockPct}%</span> /{' '}
      {bucketLabels.shortHighRisk}{' '}
      <span className="font-mono-num">{simState.allocation.highRiskPct}%</span>
    </span>
  );

  const renderCumulativeLedgerPanel = () => (
    <div data-testid="il-cumulative-ledger" className="space-y-3">
      {lifeStatus.isAdult && (
        <dl
          data-testid="il-status-axes"
          className="grid grid-cols-1 gap-2.5 border-b border-[var(--border-hairline)] pb-3 text-[12px] sm:grid-cols-3"
        >
          <div className="min-w-0">
            <dt className="text-[11px] text-[var(--ink-muted)]">관계</dt>
            <dd className="mt-0.5 break-keep font-bold text-[var(--ink-primary)]">
              {lifeStatus.relationshipLabel}
            </dd>
            <p className="mt-0.5 break-keep text-[11px] leading-[1.45] text-[var(--ink-secondary)]">
              {lifeStatus.relationshipSummary}
            </p>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-[var(--ink-muted)]">신용</dt>
            <dd
              className={`mt-0.5 break-keep font-bold ${
                lifeStatus.creditTone === 'prime'
                  ? 'text-[var(--semantic-benefit)]'
                  : lifeStatus.creditTone === 'warning' || lifeStatus.creditTone === 'caution'
                    ? 'text-[var(--semantic-pressure)]'
                    : 'text-[var(--ink-primary)]'
              }`}
            >
              {lifeStatus.creditLabel}
            </dd>
            <p className="mt-0.5 break-keep text-[11px] leading-[1.45] text-[var(--ink-secondary)]">
              {lifeStatus.creditSummary}
            </p>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-[var(--ink-muted)]">자산 성향</dt>
            <dd className="mt-0.5 break-keep font-bold text-[var(--ink-primary)]">
              {lifeStatus.stanceLabel}
            </dd>
            <p className="mt-0.5 break-keep text-[11px] leading-[1.45] text-[var(--ink-secondary)]">
              {lifeStatus.stanceSummary}
            </p>
          </div>
        </dl>
      )}
      {ledgerRows.length > 0 ? (
        <dl className="grid grid-cols-1 gap-2.5 border-b border-[var(--border-hairline)] pb-3 text-[12px] sm:grid-cols-2">
          {ledgerRows.map((row) => (
            <div key={row.id} className="min-w-0">
              <dt className="text-[11px] text-[var(--ink-muted)]">{row.label}</dt>
              <dd className="mt-0.5 break-keep tabular-num font-bold text-[var(--ink-primary)]">
                {row.value}
              </dd>
              <p className="mt-0.5 break-keep text-[11px] text-[var(--ink-secondary)]">
                {row.subtext}
              </p>
            </div>
          ))}
        </dl>
      ) : (
        <p className="py-3 text-[12.5px] text-[var(--ink-muted)]">
          선택을 이어 가면 자산, 소득, 습관의 누적 효과가 이곳에 쌓입니다.
        </p>
      )}

      {simState.ledger.activeRipples.length > 0 && (
        <div>
          <div className="mb-1.5 text-[11.5px] font-semibold text-[var(--ink-muted)]">
            지금까지 쌓인 결정의 흔적
          </div>
          <ul className="divide-y divide-[var(--border-hairline)] text-[12px]">
            {simState.ledger.activeRipples.slice(0, 8).map((r) => (
              <li key={`${r.age}-${r.label}`} className="flex items-baseline justify-between gap-2 py-1.5">
                <span className="break-keep text-[var(--ink-primary)]">{r.label}</span>
                <span className="shrink-0 text-[11px] text-[var(--ink-muted)]">
                  <span className="font-mono-num">{r.age}</span>세
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  const renderChronicleEntries = () =>
    simState.chronicle.length > 0 ? (
      <div className="divide-y divide-[var(--border-hairline)]">
        {simState.chronicle.slice(0, 30).map((entry, idx) => (
          <div key={`${entry.age}-${entry.eventId}-${idx}`} className="py-2.5 text-[12.5px]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                  {entry.age}
                </span>
                <span className="font-semibold text-[var(--ink-primary)]">세</span>{' '}
                <span className="text-[var(--ink-muted)]">
                  (<span className="font-mono-num">{entry.year}</span>
                  {(entry.yearsElapsed ?? 1) > 1 ? `, +${entry.yearsElapsed}년` : ''})
                </span>{' '}
                <span className="font-semibold text-[var(--ink-primary)]">
                  {entry.choiceLabel}
                </span>
                {entry.milestoneTag && (
                  <span className="ml-2 font-bold text-[var(--accent-ink)]">
                    {entry.milestoneTag}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-baseline gap-1.5 tabular-num">
                {entry.netWorthDeltaMan !== undefined && entry.netWorthDeltaMan !== 0 && (
                  <span
                    className={`text-[11px] font-semibold ${
                      entry.netWorthDeltaMan > 0
                        ? 'text-[var(--semantic-benefit)]'
                        : 'text-[var(--semantic-pressure)]'
                    }`}
                  >
                    {formatSignedMan(entry.netWorthDeltaMan)}
                  </span>
                )}
                <span className="font-semibold text-[var(--ink-secondary)]">
                  {formatKrwMan(entry.netWorthMan, { compact: true })}
                </span>
              </div>
            </div>
            <p className="mt-0.5 break-keep leading-[1.55] text-[var(--ink-secondary)]">
              {entry.outcomeText}
            </p>
          </div>
        ))}
      </div>
    ) : (
      <p className="py-6 text-center text-[13px] text-[var(--ink-muted)]">
        아직 기록된 연대기가 없습니다. 첫 선택을 내리면 삶의 궤적이 차곡차곡 쌓입니다.
      </p>
    );

  const renderPortfolioAndHousingCards = (inMobileSheet: boolean) => (
    <>
      {/* Asset Breakdown Card */}
      <div
        className={
          inMobileSheet
            ? 'space-y-3'
            : 'rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 sm:p-5'
        }
      >
        {!inMobileSheet && (
          <div className="border-b border-[var(--border-hairline)] pb-2.5">
            <h3 className="font-editorial-serif text-[15.5px] font-bold text-[var(--ink-primary)]">
              {depthTier === 'everyday' ? '보유 자산과 저축 배분' : '자산 구성과 배분'}
            </h3>
            {simState.age >= 20 && (
              <p className="mt-1 text-[11px] text-[var(--ink-muted)]">{renderAllocationSummary()}</p>
            )}
          </div>
        )}

        <dl
          className={
            inMobileSheet
              ? 'grid grid-cols-2 gap-x-4 gap-y-1 text-[12px] tabular-num'
              : 'mt-3 space-y-1.5 text-[12.5px] tabular-num'
          }
        >
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--ink-secondary)]">{bucketLabels.cash}</dt>
            <dd className="font-semibold text-[var(--ink-primary)]">
              {formatKrwMan(simState.cashMan, { compact: inMobileSheet })}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--ink-secondary)]">{bucketLabels.krStock}</dt>
            <dd className="font-semibold text-[var(--ink-primary)]">
              {formatKrwMan(simState.krStockMan, { compact: inMobileSheet })}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--ink-secondary)]">{bucketLabels.usStock}</dt>
            <dd className="font-semibold text-[var(--ink-primary)]">
              {formatKrwMan(simState.usStockMan, { compact: inMobileSheet })}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--ink-secondary)]">{bucketLabels.highRisk}</dt>
            <dd className="font-semibold text-[var(--ink-primary)]">
              {formatKrwMan(simState.highRiskMan, { compact: inMobileSheet })}
            </dd>
          </div>
          {simState.homeValueMan > 0 && (
            <div
              className={`flex justify-between gap-2 border-t border-[var(--border-hairline)] pt-1.5 ${
                inMobileSheet ? 'col-span-2' : ''
              }`}
            >
              <dt className="text-[var(--ink-secondary)]">보유 주택 시세</dt>
              <dd className="font-semibold text-[var(--ink-primary)]">
                {formatKrwMan(simState.homeValueMan)}
              </dd>
            </div>
          )}
          {simState.mortgageDebtMan + simState.otherDebtMan > 0 && (
            <div className={`flex justify-between gap-2 ${inMobileSheet ? 'col-span-2' : ''}`}>
              <dt className="text-[var(--ink-secondary)]">총 부채</dt>
              <dd className="font-semibold text-[var(--semantic-pressure)]">
                -{formatKrwMan(simState.mortgageDebtMan + simState.otherDebtMan)}
              </dd>
            </div>
          )}
          {simState.annualPensionMan > 0 && (
            <div className={`flex justify-between gap-2 ${inMobileSheet ? 'col-span-2' : ''}`}>
              <dt className="text-[var(--ink-secondary)]">연간 노후 연금</dt>
              <dd className="font-semibold text-[var(--semantic-benefit)]">
                {formatKrwMan(simState.annualPensionMan)}
              </dd>
            </div>
          )}
          {simState.bioMaintenanceCostMan > 0 && (
            <div className={`flex justify-between gap-2 ${inMobileSheet ? 'col-span-2' : ''}`}>
              <dt className="text-[var(--ink-secondary)]">
                생체 연장 유지비 ({simState.bioAugmentLevel}단계)
              </dt>
              <dd className="font-semibold text-[var(--semantic-pressure)]">
                -{formatKrwMan(simState.bioMaintenanceCostMan)}/년
              </dd>
            </div>
          )}
        </dl>

        {simState.age >= 20 ? (
          <div className="mt-3 border-t border-[var(--border-hairline)] pt-3 lg:mt-4 lg:pt-4">
            <div className="mb-1.5 text-xs font-semibold text-[var(--ink-secondary)] lg:mb-2">
              {depthTier === 'everyday' ? '돈 관리 방식 바로 바꾸기' : '자산 배분 프리셋 적용'}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {adaptivePresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`il-preset-${preset.id}`}
                  onClick={() =>
                    setSimState((prev) => updatePortfolioAllocation(prev, preset.allocation))
                  }
                  className="cursor-pointer rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-recessed)]/70 px-2.5 py-1.5 text-[12px] font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-recessed)]"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Stacked proportion bar */}
            <div className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)] lg:mt-3.5">
              {ALLOC_KEYS.map((key) => (
                <div
                  key={key}
                  style={{
                    width: `${simState.allocation[key]}%`,
                    backgroundColor: ALLOC_BAR_COLORS[key],
                  }}
                />
              ))}
            </div>

            {/* +/-10% 1-click allocators */}
            <div className="mt-2.5 space-y-1.5 lg:mt-3 lg:space-y-2">
              {ALLOC_KEYS.map((key) => {
                const itemLabel = getAllocLabel(key);
                return (
                  <div key={key} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-[var(--ink-secondary)]">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: ALLOC_BAR_COLORS[key] }}
                      />
                      {itemLabel}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`il-alloc-dec-${key}`}
                        aria-label={`${itemLabel} 비중 10% 줄이기`}
                        onClick={() => handleAdjustAllocation(key, -10)}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[var(--border-hairline)] text-xs font-bold text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] lg:h-7 lg:w-7"
                      >
                        -
                      </button>
                      <span
                        data-testid={`il-alloc-${key}`}
                        className="w-9 text-right font-mono-num font-bold text-[var(--ink-primary)]"
                      >
                        {simState.allocation[key]}%
                      </span>
                      <button
                        type="button"
                        data-testid={`il-alloc-inc-${key}`}
                        aria-label={`${itemLabel} 비중 10% 늘리기`}
                        onClick={() => handleAdjustAllocation(key, 10)}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[var(--border-hairline)] text-xs font-bold text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] lg:h-7 lg:w-7"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p
            data-testid="il-age20-notice"
            className="mt-3 border-t border-[var(--border-hairline)] pt-3 text-[12.5px] leading-[1.6] text-[var(--ink-muted)] lg:mt-4"
          >
            성인이 되는 20세부터 자산 배분과 주거 매매 조절이 열립니다.
          </p>
        )}
      </div>

      {/* Quick Regional Housing Action Card (20세 이상) */}
      {simState.age >= 20 && (
        <div
          className={
            inMobileSheet
              ? 'border-t border-[var(--border-hairline)] pt-3'
              : 'rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 sm:p-5'
          }
        >
          <div className="flex items-baseline justify-between border-b border-[var(--border-hairline)] pb-2">
            <h3 className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">
              {currentRegionMeta.shortLabel} 주거 관리
            </h3>
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              {housingLabel}
            </span>
          </div>

          {simState.housing === 'owner' ? (
            <div className="mt-3 space-y-2.5 text-[12.5px] tabular-num">
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">주택 순자산</span>
                <span className="font-bold text-[var(--ink-primary)]">
                  {formatKrwMan(simState.homeValueMan - simState.mortgageDebtMan)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">남은 주택 대출</span>
                <span className="font-semibold text-[var(--ink-primary)]">
                  {formatKrwMan(simState.mortgageDebtMan)}
                </span>
              </div>
              <button
                type="button"
                data-testid="il-quick-sell-home"
                onClick={() => setSimState((prev) => quickSellHome(prev))}
                className="mt-1 w-full cursor-pointer rounded-lg border border-[var(--border-strong)] px-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-recessed)] lg:py-2"
              >
                보유 주택 매도 후 전세 전환
              </button>
            </div>
          ) : (
            <div className="mt-3 space-y-2 text-[12.5px] tabular-num">
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">현재 지역 평균 집값</span>
                <span className="font-bold text-[var(--ink-primary)]">
                  {formatKrwMan(buyHomeInfo.priceMan)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">
                  {buyHomeInfo.requiredDownMan >= buyHomeInfo.priceMan
                    ? '필요 현금 (전액)'
                    : '필요 자기자본 35%'}
                </span>
                <span className="font-semibold text-[var(--ink-primary)]">
                  {formatKrwMan(buyHomeInfo.requiredDownMan)}
                </span>
              </div>
              <button
                type="button"
                data-testid="il-quick-buy-home"
                disabled={!buyHomeInfo.canBuy}
                onClick={() => setSimState((prev) => quickBuyHome(prev))}
                className={`mt-1 w-full rounded-lg px-3 py-2.5 text-xs font-semibold transition-opacity lg:py-2 ${
                  buyHomeInfo.canBuy
                    ? 'cursor-pointer bg-[var(--ink-primary)] text-[var(--surface-content)] hover:opacity-90'
                    : 'cursor-not-allowed bg-[var(--surface-recessed)] text-[var(--ink-muted)]'
                }`}
              >
                {buyHomeInfo.canBuy
                  ? '이 지역 내 집 마련하기'
                  : buyHomeInfo.liquidAssetsMan < buyHomeInfo.requiredDownMan
                    ? '자기자본 부족 (대기)'
                    : '소득과 대출 한도 부족 (대기)'}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );

  const renderArchiveDrawer = () => (
    <div data-il-archive-drawer className="border-t border-[var(--border-hairline)] pt-3.5 sm:pt-5">
      <button
        type="button"
        data-testid="il-archive-toggle"
        onClick={() => setArchiveOpen((v) => !v)}
        aria-expanded={archiveOpen}
        className="flex w-full cursor-pointer items-center justify-between gap-3 py-1 text-left"
      >
        <span className="font-editorial-serif text-[16px] font-bold text-[var(--ink-primary)]">
          내 인생 아카이브
        </span>
        <span className="flex items-center gap-2.5 text-xs text-[var(--ink-secondary)]">
          <span
            data-testid="il-archive-count"
            className="font-bold text-[var(--ink-primary)]"
          >
            <span className="font-mono-num">{archive.records.length}</span>편
          </span>
          <span aria-hidden="true">{archiveOpen ? '접기' : '펼치기'}</span>
        </span>
      </button>

      {archiveOpen && (
        <div data-testid="il-archive-list" className="mt-4 space-y-3">
          {archive.records.length === 0 ? (
            <p className="py-3 text-[13px] text-[var(--ink-muted)]">
              아직 완주한 생애 기록이 없습니다. 한 평생을 마치면 고유한 생애 기록이 이곳에 차곡차곡 쌓입니다.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
              {archive.records.slice(0, 40).map((rec) => (
                <div key={rec.id} data-testid={`il-archive-item-${rec.id}`} className="py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <span className="break-keep text-[14px] font-bold text-[var(--ink-primary)]">
                        {rec.title}
                      </span>
                      <span className="ml-2 text-[11.5px] font-semibold text-[var(--accent-ink)]">
                        {rec.lifeAxisLabel}
                      </span>
                    </div>
                    <span className="shrink-0 tabular-num text-xs font-bold text-[var(--ink-secondary)]">
                      {formatKrwMan(rec.finalNetWorthMan)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[11.5px] text-[var(--ink-muted)]">
                    <span>
                      <span className="font-mono-num">{rec.birthYear}</span>~
                      <span className="font-mono-num">{rec.finalYear}</span> (
                      <span className="font-mono-num">{rec.finalAge}</span>세)
                    </span>
                    <span>{rec.birthCityName}</span>
                    <span>{BIRTH_TIER_META[rec.birthTier]?.shortLabel ?? rec.birthTier}</span>
                    <span>{rec.turnCount}회 선택</span>
                  </div>
                  {rec.legacyLine && (
                    <p className="mt-1 break-keep text-[12.5px] leading-[1.55] text-[var(--ink-secondary)]">
                      {rec.legacyLine}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div data-testid="investor-life-sim" className="space-y-6">
      {/* =================================================================== */}
      {/* STAGE 1: BIRTH ROLL SCREEN                                          */}
      {/* =================================================================== */}
      {simState.phase === 'birth' && (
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

                <div className="flex flex-col gap-2.5 border-y border-[var(--border-hairline)] py-4 text-left sm:grid sm:grid-cols-3 sm:gap-4">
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
                      {simState.profile.birthYear}
                    </span>
                    년생 {adaptiveBirthCity} 출생
                  </h2>
                </div>
                <div className="text-xs font-semibold text-[var(--ink-secondary)]">
                  {getEraDisplayName(simState.profile.birthYear)}
                </div>
              </div>

              <div className="my-auto flex flex-col gap-3.5 sm:gap-5 lg:my-0">
                <div data-il-birth-grid className="grid grid-cols-2 gap-2.5 sm:gap-4">
                  <div data-il-birth-box className="rounded-xl bg-[var(--surface-recessed)] p-3 sm:p-4">
                    <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                      태어난 시대
                    </div>
                    <div className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[16px]">
                      {simState.profile.cohortLabel}
                    </div>
                    <p
                      data-il-birth-desc
                      className="mt-1 break-keep text-[11.5px] leading-[1.5] text-[var(--ink-secondary)] sm:mt-1.5 sm:text-[13px] sm:leading-[1.6]"
                    >
                      <span className="font-mono-num">{simState.profile.birthYear}</span>년 0세로 태어나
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
                      {simState.profile.birthRegionLabel} ({adaptiveBirthCity})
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
                      {simState.profile.birthPercentileLabel} ({currentTierMeta.shortLabel})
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
                      {simState.profile.traitLabel}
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
                            {simState.stats[key]}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)] sm:mt-1.5">
                          <div
                            className={`h-full rounded-full ${getStatToneClass(simState.stats[key])}`}
                            style={{ width: `${simState.stats[key]}%` }}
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
                  onClick={handleStartLife}
                  className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl bg-[var(--ink-primary)] px-6 py-3.5 text-[14.5px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 sm:w-auto"
                >
                  0세부터 살아보기
                </button>
                <button
                  type="button"
                  data-testid="il-reroll-btn"
                  onClick={handleRollBirth}
                  className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-content)] px-5 py-2.5 text-[13.5px] font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--surface-recessed)] sm:w-auto sm:py-3.5 sm:text-[14px]"
                >
                  다른 시대로 다시 태어나기
                </button>
              </div>
            </div>
          )}

          <div data-il-archive-wrap className="mt-4 shrink-0 sm:mt-6 lg:mt-auto lg:pt-6">
            {renderArchiveDrawer()}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* STAGE 2: FULL-LIFE CHRONICLE PLAY (0세 ~ 사망 / 60세 선택 은퇴)      */}
      {/* =================================================================== */}
      {simState.phase === 'playing' && simState.currentEvent && (
        <div
          data-testid="il-playing-stage"
          className="flex flex-col gap-2 lg:block lg:space-y-5"
        >
          {/* Top Compact 2-Row HUD on Mobile / Full Profile Header on Desktop */}
          <div
            data-testid="il-hud"
            className="shrink-0 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] px-3 py-2 lg:p-5"
          >
            {/* Row 1 */}
            <div className="flex items-center justify-between gap-1.5 border-b border-[var(--border-hairline)] pb-1.5 lg:items-baseline lg:gap-2 lg:pb-3.5">
              <div className="flex min-w-0 items-baseline gap-x-1.5 lg:block">
                <div className="flex shrink-0 items-baseline gap-x-1.5 lg:flex-wrap lg:gap-x-2.5 lg:gap-y-1">
                  <span
                    data-testid="il-year-display"
                    className="font-mono-num text-[15.5px] font-bold leading-none tracking-[-0.02em] text-[var(--accent-ink)] lg:text-[22px]"
                  >
                    {simState.year}년
                  </span>
                  <span
                    data-testid="il-age-display"
                    className="font-editorial-serif text-[15.5px] font-bold leading-none text-[var(--ink-primary)] lg:text-[22px]"
                  >
                    <span className="font-mono-num">{simState.age}</span>세
                  </span>
                </div>

                {/* Mobile Bold Net Worth inline in Row 1 */}
                <span
                  data-testid={!isDesktop ? 'il-networth-display' : undefined}
                  className={`truncate tabular-num text-[13.5px] font-bold leading-none lg:hidden ${
                    currentNetWorthMan < 0
                      ? 'text-[var(--semantic-pressure)]'
                      : 'text-[var(--ink-primary)]'
                  }`}
                >
                  {Math.abs(currentNetWorthMan) >= 10000
                    ? formatKrwMan(currentNetWorthMan, { compact: true })
                    : formatKrwMan(currentNetWorthMan)}
                </span>

                {/* Desktop profile subline */}
                <div className="mt-1 hidden flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--ink-secondary)] lg:flex">
                  <span>{currentRegionMeta.shortLabel}</span>
                  <span>{simState.careerTitle}</span>
                  <span>{housingLabel}</span>
                  {lifeStatus.relationshipLabel && <span>{lifeStatus.relationshipLabel}</span>}
                  {lifeStatus.creditLabel && (
                    <span
                      className={
                        lifeStatus.creditTone === 'prime'
                          ? 'font-semibold text-[var(--semantic-benefit)]'
                          : lifeStatus.creditTone === 'warning' || lifeStatus.creditTone === 'caution'
                            ? 'font-semibold text-[var(--semantic-pressure)]'
                            : undefined
                      }
                    >
                      {lifeStatus.creditLabel}
                    </span>
                  )}
                  {lifeStatus.stanceLabel && <span>{lifeStatus.stanceLabel}</span>}
                  <span>{currentTierMeta.shortLabel} 출발</span>
                  {simState.bioAugmentLevel > 0 && (
                    <span className="font-semibold text-[var(--accent-ink)]">
                      생체 연장 {simState.bioAugmentLevel}단계
                    </span>
                  )}
                </div>
              </div>

              {/* Mobile Compact Action Buttons */}
              <div className="flex shrink-0 items-center gap-1 lg:hidden">
                <button
                  type="button"
                  data-testid="il-mobile-panel-toggle"
                  onClick={() => {
                    setIsDesktop(false);
                    setMobileSheet('assets');
                  }}
                  className="cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--surface-recessed)]/70 px-2 py-1 text-[11px] font-semibold leading-tight text-[var(--ink-primary)] transition-colors active:bg-[var(--surface-recessed)]"
                >
                  자산·주거
                </button>
                <button
                  type="button"
                  data-testid="il-mobile-chronicle-toggle"
                  onClick={() => {
                    setIsDesktop(false);
                    setMobileSheet('chronicle');
                  }}
                  className="cursor-pointer rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-[11px] font-semibold leading-tight text-[var(--ink-secondary)] transition-colors active:bg-[var(--surface-recessed)]"
                >
                  누적·연대기
                </button>
              </div>

              {/* Desktop Net Worth, Income, Pension */}
              <div className="hidden items-baseline gap-4 text-right tabular-num lg:flex">
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">현재 순자산</div>
                  <div
                    data-testid={isDesktop ? 'il-networth-display' : undefined}
                    className={`text-[20px] font-bold ${
                      currentNetWorthMan < 0
                        ? 'text-[var(--semantic-pressure)]'
                        : 'text-[var(--ink-primary)]'
                    }`}
                  >
                    {formatKrwMan(currentNetWorthMan)}
                  </div>
                </div>
                {simState.annualIncomeMan > 0 && (
                  <div>
                    <div className="text-[11px] text-[var(--ink-muted)]">연 소득</div>
                    <div className="text-[15px] font-bold text-[var(--ink-primary)]">
                      {formatKrwMan(simState.annualIncomeMan)}
                    </div>
                  </div>
                )}
                {simState.age >= 60 && simState.annualPensionMan > 0 && (
                  <div>
                    <div className="text-[11px] text-[var(--ink-muted)]">노후 연금</div>
                    <div className="text-[15px] font-bold text-[var(--semantic-benefit)]">
                      {formatKrwMan(simState.annualPensionMan)}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Row 2: 1-Row 4-Column Compact Stat Strip with Live Deltas */}
            <div className="mt-1.5 grid grid-cols-4 gap-1.5 lg:mt-3.5 lg:gap-x-4 lg:gap-y-2.5">
              {STAT_KEYS.map((key) => {
                const meta = getStatDisplay(key);
                const val = simState.stats[key];
                const delta = simState.lastStatDeltas[key];
                return (
                  <div key={key} className="min-w-0">
                    <div className="flex items-baseline justify-between gap-0.5 text-[11px] lg:text-xs">
                      <span className="truncate font-semibold text-[var(--ink-secondary)]">
                        <span className="lg:hidden">{meta.shortLabel}</span>
                        <span className="hidden lg:inline">{meta.label}</span>
                      </span>
                      <span className="flex shrink-0 items-baseline gap-0.5 lg:gap-1.5">
                        {delta !== 0 && (
                          <span
                            data-testid={`il-stat-delta-${key}`}
                            className={`font-mono-num text-[10px] font-bold lg:text-[11px] ${
                              delta > 0
                                ? 'text-[var(--semantic-benefit)]'
                                : 'text-[var(--semantic-pressure)]'
                            }`}
                          >
                            {delta > 0 ? `+${delta}` : delta}
                          </span>
                        )}
                        <span
                          data-testid={`il-stat-val-${key}`}
                          className="font-mono-num font-bold text-[var(--ink-primary)]"
                        >
                          {val}
                        </span>
                      </span>
                    </div>
                    <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)] lg:mt-1 lg:h-1.5">
                      <div
                        className={`h-full rounded-full transition-[width] duration-200 ${getStatToneClass(val)}`}
                        style={{ width: `${val}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Mobile concise 1-line profile summary */}
            <div
              data-testid="il-mobile-profile-line"
              className="mt-1 truncate text-[11px] leading-[1.3] text-[var(--ink-secondary)] lg:hidden"
            >
              {currentRegionMeta.shortLabel} / {simState.careerTitle} / {housingLabel}
              {lifeStatus.relationshipLabel ? ` / ${lifeStatus.relationshipLabel}` : ''}
              {lifeStatus.creditLabel && lifeStatus.creditTone !== 'steady'
                ? ` / ${lifeStatus.creditLabel}`
                : ''}
            </div>
          </div>

          {/* Main 2-Column Playing Grid */}
          <div data-il-play-grid className="flex flex-1 flex-col gap-2 lg:grid lg:grid-cols-12 lg:gap-5">
            {/* Left Main Event & Cumulative Chronicle Column */}
            <div data-il-play-col className="flex min-w-0 flex-1 flex-col gap-2 lg:col-span-8 lg:block lg:space-y-5">
              {/* Layer 1: Compact Turn + Auto-Skip Delta Strip (hairline only, zero AI-slop box) */}
              {!pendingBeat && simState.lastTransition && (
                <div
                  data-testid="il-last-feedback"
                  className="shrink-0 border-y border-[var(--border-hairline)] py-1.5 text-[11.5px] leading-[1.4] text-[var(--ink-secondary)] lg:py-2.5 lg:text-[13px] lg:leading-[1.6]"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <p className="min-w-0 flex-1 line-clamp-2 lg:line-clamp-none">
                      <span className="mr-1.5 font-bold text-[var(--ink-primary)]">
                        {simState.lastTransition.yearsElapsed === 0
                          ? `${simState.lastTransition.toAge}세 연속 분기`
                          : `${simState.lastTransition.fromAge}→${simState.lastTransition.toAge}세`}
                      </span>
                      <span className="break-keep">{simState.lastTransition.outcomeText}</span>
                    </p>
                    {simState.lastTransition.netWorthDeltaMan !== 0 && (
                      <span
                        data-testid="il-last-nw-delta"
                        className={`shrink-0 tabular-num font-bold ${
                          simState.lastTransition.netWorthDeltaMan > 0
                            ? 'text-[var(--semantic-benefit)]'
                            : 'text-[var(--semantic-pressure)]'
                        }`}
                      >
                        {formatSignedMan(simState.lastTransition.netWorthDeltaMan)}
                      </span>
                    )}
                  </div>
                  {simState.lastTransition.skippedNote && (
                    <p className="mt-0.5 hidden text-[11.5px] text-[var(--ink-muted)] lg:block">
                      {simState.lastTransition.skippedNote}
                    </p>
                  )}
                </div>
              )}

              {/* Current Decision Card (or 1-Beat Inflection Result Card on Major Milestones) */}
              <div
                data-testid="il-event-card"
                data-il-atmosphere={pendingBeat ? (pendingBeat.tone === 'negative' ? 'crisis' : 'milestone') : eventAtmosphere}
                className={`flex flex-1 flex-col rounded-2xl border bg-[var(--surface-content)] p-3 lg:min-h-[430px] lg:p-6 ${
                  pendingBeat
                    ? pendingBeat.tone === 'negative'
                      ? 'border-[var(--semantic-pressure)]/35 border-t-2 border-t-[var(--semantic-pressure)]'
                      : 'border-[var(--border-strong)] border-t-2 border-t-[var(--ink-primary)]'
                    : eventAtmosphere === 'crisis'
                      ? 'border-[var(--semantic-pressure)]/35 border-t-2 border-t-[var(--semantic-pressure)]'
                      : eventAtmosphere === 'milestone'
                        ? 'border-[var(--border-strong)] border-t-2 border-t-[var(--ink-primary)]'
                        : 'border-[var(--border-hairline)]'
                }`}
              >
                {pendingBeat ? (
                  <div data-testid="il-result-beat" className="flex flex-1 flex-col">
                    <div className="mb-3 shrink-0 border-b border-[var(--border-hairline)] pb-2 lg:mb-5 lg:pb-3">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <span
                          className={`font-mono-num text-[21px] font-bold leading-none tracking-[-0.03em] lg:text-[26px] ${
                            pendingBeat.tone === 'negative'
                              ? 'text-[var(--semantic-pressure)]'
                              : 'text-[var(--accent-ink)]'
                          }`}
                        >
                          {pendingBeat.year}년
                        </span>
                        <span className="text-[12.5px] font-semibold text-[var(--ink-secondary)] lg:text-[14px]">
                          {pendingBeat.age}세 {pendingBeat.headlineTag}
                        </span>
                      </div>
                      <p className="mt-1 break-keep text-[11.5px] text-[var(--ink-muted)] lg:text-[12.5px]">
                        {pendingBeat.choiceLabel}
                      </p>
                    </div>

                    <div className="my-auto py-2 lg:py-4">
                      <p className="font-editorial-serif break-keep text-[16px] font-bold leading-[1.58] text-[var(--ink-primary)] lg:text-[20px] lg:leading-[1.68]">
                        {pendingBeat.outcomeText}
                      </p>

                      {(pendingBeat.netWorthDeltaMan !== 0 ||
                        STAT_KEYS.some((k) => pendingBeat.statDeltas[k] !== 0)) && (
                        <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-[12.5px] tabular-num lg:mt-5 lg:text-[13.5px]">
                          {pendingBeat.netWorthDeltaMan !== 0 && (
                            <span
                              className={`font-bold ${
                                pendingBeat.netWorthDeltaMan > 0
                                  ? 'text-[var(--semantic-benefit)]'
                                  : 'text-[var(--semantic-pressure)]'
                              }`}
                            >
                              순자산 {formatSignedMan(pendingBeat.netWorthDeltaMan)}
                            </span>
                          )}
                          {STAT_KEYS.map((key) => {
                            const delta = pendingBeat.statDeltas[key];
                            if (delta === 0) return null;
                            const meta = getStatDisplay(key);
                            return (
                              <span
                                key={key}
                                className={`font-semibold ${
                                  delta > 0
                                    ? 'text-[var(--semantic-benefit)]'
                                    : 'text-[var(--semantic-pressure)]'
                                }`}
                              >
                                {meta.label} {delta > 0 ? `+${delta}` : delta}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="mt-auto shrink-0 pt-3 lg:pt-5">
                      <button
                        type="button"
                        data-testid="il-result-beat-continue"
                        onClick={() => setPendingBeat(null)}
                        className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl bg-[var(--ink-primary)] px-6 py-3 text-[14px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 lg:w-auto lg:text-[14.5px]"
                      >
                        {pendingBeat.yearsElapsed === 0
                          ? `${pendingBeat.toYear}년 같은 해 다음 분기로`
                          : `${pendingBeat.toYear}년 ${pendingBeat.toAge}세로 이어가기`}
                      </button>
                      <p className="mt-2 hidden text-[11.5px] text-[var(--ink-muted)] lg:block">
                        Enter 또는 숫자키 1로 바로 넘어가기
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                {/* Era / Market Context Line */}
                <div
                  data-il-event-meta
                  className="mb-2 shrink-0 border-b border-[var(--border-hairline)] pb-1.5 lg:mb-4 lg:pb-3"
                >
                  {showFinancialTicker ? (
                    <>
                      <div
                        data-testid="il-market-strip"
                        className="flex items-baseline justify-between gap-1 whitespace-nowrap text-[10.5px] text-[var(--ink-secondary)] sm:text-[11px] lg:flex-wrap lg:justify-start lg:gap-x-3.5 lg:gap-y-1 lg:text-[12px]"
                      >
                        <span>
                          <span className="lg:hidden">{marketLabels.krShort}</span>
                          <span className="hidden lg:inline">{marketLabels.krLabel}</span>{' '}
                          <span
                            className={`font-mono-num font-bold ${
                              simState.currentMarket.kospiPct >= 0
                                ? 'text-[var(--semantic-benefit)]'
                                : 'text-[var(--semantic-pressure)]'
                            }`}
                          >
                            {formatSignedPct(simState.currentMarket.kospiPct)}
                          </span>
                        </span>
                        <span>
                          <span className="lg:hidden">{marketLabels.usShort}</span>
                          <span className="hidden lg:inline">{marketLabels.usLabel}</span>{' '}
                          <span
                            className={`font-mono-num font-bold ${
                              simState.currentMarket.usStockKrwPct >= 0
                                ? 'text-[var(--semantic-benefit)]'
                                : 'text-[var(--semantic-pressure)]'
                            }`}
                          >
                            {formatSignedPct(simState.currentMarket.usStockKrwPct)}
                          </span>
                        </span>
                        <span>
                          {marketLabels.housingLabel}{' '}
                          <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                            {formatSignedPct(simState.currentMarket.housingPct)}
                          </span>
                        </span>
                        <span>
                          <span className="lg:hidden">{marketLabels.rateShort}</span>
                          <span className="hidden lg:inline">{marketLabels.rateLabel}</span>{' '}
                          <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                            {simState.currentMarket.loanRatePct.toFixed(1)}%
                          </span>
                        </span>
                      </div>
                      <p className="mt-1 hidden break-keep text-[12px] text-[var(--ink-muted)] lg:block">
                        {simState.currentMarket.headline}
                      </p>
                    </>
                  ) : (
                    <p
                      data-testid="il-era-headline"
                      className="break-keep text-[11.5px] text-[var(--ink-secondary)] lg:text-[12.5px]"
                    >
                      <span>{simState.currentMarket.headline}</span>
                    </p>
                  )}
                </div>

                <div
                  data-il-prompt-body
                  className="flex flex-1 flex-col justify-center py-1 lg:block lg:flex-none lg:py-0"
                >
                  {enteringNewChapter && (
                    <div
                      data-testid="il-chapter-banner"
                      data-il-chapter-banner
                      className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px] lg:mb-2 lg:text-[12px]"
                    >
                      <span className="font-bold text-[var(--ink-primary)]">
                        {lifeChapter.label}
                      </span>
                      <span className="text-[var(--ink-muted)]">{lifeChapter.subtitle}</span>
                    </div>
                  )}
                  <div
                    data-il-card-dateline
                    className="mb-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 lg:mb-2.5 lg:gap-x-2.5"
                  >
                    <span
                      data-testid="il-card-year"
                      data-il-card-year
                      className={`font-mono-num text-[21px] font-bold leading-none tracking-[-0.03em] lg:text-[26px] ${
                        eventAtmosphere === 'crisis'
                          ? 'text-[var(--semantic-pressure)]'
                          : 'text-[var(--accent-ink)]'
                      }`}
                    >
                      {simState.year}년
                    </span>
                    <span
                      data-il-card-era
                      className="text-[12px] font-semibold leading-none text-[var(--ink-secondary)] lg:text-[13.5px]"
                    >
                      {simState.currentMarket.eraTag}
                    </span>
                  </div>
                  <h2
                    data-testid="il-event-title"
                    className="font-editorial-serif break-keep text-[17px] font-bold leading-[1.28] tracking-[-0.024em] text-[var(--ink-primary)] lg:text-[22px] lg:leading-[1.36]"
                  >
                    {resolveEventTitle(simState.currentEvent, simState, simState.currentMarket)}
                  </h2>
                  <p
                    data-il-event-desc
                    className="mt-1 break-keep text-[12.5px] leading-[1.46] text-[var(--ink-secondary)] lg:mt-2.5 lg:text-[14.5px] lg:leading-[1.72]"
                  >
                    {resolveEventDescription(simState.currentEvent, simState, simState.currentMarket)}
                  </p>
                  {eventMemoryLine && (
                    <p
                      data-testid="il-memory-line"
                      data-il-memory-line
                      className="mt-1.5 break-keep text-[11.5px] leading-[1.42] text-[var(--ink-muted)] lg:mt-2 lg:text-[13px] lg:leading-[1.6]"
                    >
                      {eventMemoryLine}
                    </p>
                  )}
                </div>

                {/* 3~5 Equal-Weight 1-Line Choices (anchored in thumb zone on mobile) */}
                <div data-il-choices-block className="mt-auto shrink-0 pt-2.5 lg:pt-5">
                  <div
                    data-il-choices-list
                    data-choice-count={visibleChoices.length}
                    className={`flex flex-col lg:gap-2.5 ${
                      visibleChoices.length >= 5 ? 'gap-1' : 'gap-1.5'
                    }`}
                  >
                    {visibleChoices.map((choice, idx) => (
                      <button
                        key={choice.id}
                        type="button"
                        data-testid={`il-choice-${idx}`}
                        data-choice-id={choice.id}
                        onClick={() => handleChoose(choice.id)}
                        className={`group flex w-full cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-content)] text-left transition-colors duration-150 active:bg-[var(--surface-recessed)]/80 [@media(hover:hover)]:hover:border-[var(--border-strong)] [@media(hover:hover)]:hover:bg-[var(--surface-recessed)]/70 lg:gap-3 lg:px-4 lg:py-3 ${
                          visibleChoices.length >= 5 ? 'px-2.5 py-1.5' : 'px-3 py-2'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[var(--border-strong)] font-mono-num text-[11px] font-bold text-[var(--ink-secondary)] [@media(hover:hover)]:group-hover:border-[var(--ink-primary)] [@media(hover:hover)]:group-hover:text-[var(--ink-primary)]"
                        >
                          {idx + 1}
                        </span>
                        <span
                          data-il-choice-label
                          className="min-w-0 flex-1 break-keep text-[12.5px] font-semibold leading-[1.34] text-[var(--ink-primary)] [@media(hover:hover)]:group-hover:text-[var(--accent-ink)] lg:text-[14.5px] lg:font-bold lg:leading-[1.42]"
                        >
                          {resolveChoiceLabel(choice, simState, simState.currentMarket)}
                        </span>
                      </button>
                    ))}
                  </div>

                  {activeForeshadowing && (
                    <div
                      data-testid="il-foreshadowing"
                      data-il-foreshadowing
                      className="mt-2 flex items-baseline gap-2 border-t border-[var(--border-hairline)] pt-1.5 text-[11px] leading-[1.35] text-[var(--ink-secondary)] lg:mt-3 lg:pt-2.5 lg:text-[12px]"
                    >
                      <span className="shrink-0 font-semibold text-[var(--accent-ink)]">
                        진행 흐름
                      </span>
                      <span className="min-w-0 truncate">{activeForeshadowing}</span>
                    </div>
                  )}

                  <div
                    data-il-card-footer
                    className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-1.5 text-[11px] text-[var(--ink-muted)] lg:mt-4 lg:border-t-0 lg:pt-0 lg:text-[11.5px]"
                  >
                    <span className="min-w-0 truncate">
                      {!enteringNewChapter && (
                        <span className="mr-1.5 font-semibold text-[var(--ink-secondary)]">
                          {lifeChapter.label}
                        </span>
                      )}
                      <span className="font-mono-num font-semibold">{simState.age}</span>세 (
                      <span className="font-mono-num font-semibold">{simState.turnCount + 1}</span>
                      번째 선택)
                      <span className="hidden lg:inline">
                        {' '}
                        숫자키 <span className="font-mono-num">1</span>~
                        <span className="font-mono-num">{visibleChoices.length}</span> 단축 선택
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
                          onClick={handleRollBirth}
                          className="cursor-pointer font-bold text-[var(--semantic-pressure)] underline underline-offset-4 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)]"
                        >
                          확인
                        </button>
                        <button
                          type="button"
                          data-testid="il-restart-cancel-btn"
                          onClick={() => setConfirmRestart(false)}
                          className="cursor-pointer font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)]"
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
                            handleRollBirth();
                          }
                        }}
                        className="shrink-0 cursor-pointer whitespace-nowrap font-semibold underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)]"
                      >
                        새 인생 다시 시작
                      </button>
                    )}
                  </div>
                </div>
                  </>
                )}
              </div>

              {/* Layer 2: Desktop Inline Cumulative Ledger + Chronicle Panel */}
              {isDesktop && simState.chronicle.length > 0 && (
                <div
                  data-testid="il-chronicle-feed"
                  className="hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 lg:block"
                >
                  <div className="flex items-baseline justify-between border-b border-[var(--border-hairline)] pb-2.5">
                    <div className="flex items-baseline gap-4">
                      <button
                        type="button"
                        onClick={() => setChronicleTab('log')}
                        className={`cursor-pointer font-editorial-serif text-[15.5px] font-bold transition-colors ${
                          chronicleTab === 'log'
                            ? 'text-[var(--ink-primary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-8'
                            : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        살아온 연대기
                      </button>
                      <button
                        type="button"
                        data-testid="il-ledger-tab"
                        onClick={() => setChronicleTab('ledger')}
                        className={`cursor-pointer font-editorial-serif text-[15.5px] font-bold transition-colors ${
                          chronicleTab === 'ledger'
                            ? 'text-[var(--ink-primary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-8'
                            : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        선택 누적 영향
                      </button>
                    </div>
                    <span className="text-xs text-[var(--ink-muted)]">
                      누적 <span className="font-mono-num">{simState.chronicle.length}</span>회 선택
                    </span>
                  </div>
                  <div className="mt-3 max-h-[280px] overflow-y-auto pr-1">
                    {chronicleTab === 'ledger'
                      ? renderCumulativeLedgerPanel()
                      : renderChronicleEntries()}
                  </div>
                </div>
              )}
            </div>

            {/* Desktop Right Quick Portfolio & Housing Sidebar */}
            {isDesktop && (
              <aside
                data-testid="il-quick-panel"
                className="hidden min-w-0 space-y-4 lg:col-span-4 lg:block"
              >
                {renderPortfolioAndHousingCards(false)}
              </aside>
            )}
          </div>

          {/* Mobile Bottom Sheet Modal Drawers (자산·주거 / 누적·연대기) */}
          {mobileSheet !== 'none' && (
            <div
              data-testid={
                mobileSheet === 'assets' ? 'il-mobile-sheet-assets' : 'il-mobile-sheet-chronicle'
              }
              role="dialog"
              aria-modal="true"
              aria-label={mobileSheet === 'assets' ? '자산 배분 및 주거 관리' : '누적 영향과 연대기'}
              className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden"
            >
              <div
                data-testid="il-mobile-sheet-backdrop"
                aria-hidden="true"
                onClick={() => setMobileSheet('none')}
                className="absolute inset-0 bg-black/45"
              />

              <div className="relative z-10 flex max-h-[85dvh] w-full flex-col rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--surface-content)]">
                <div className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-[var(--border-strong)]" />
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-2.5">
                  <div className="min-w-0">
                    {mobileSheet === 'assets' ? (
                      <>
                        <h3 className="font-editorial-serif text-[16px] font-bold text-[var(--ink-primary)]">
                          자산 배분과 주거 관리
                        </h3>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--ink-secondary)]">
                          {simState.age >= 20
                            ? renderAllocationSummary()
                            : '20세부터 자산 배분과 주거 관리가 열립니다'}
                        </p>
                      </>
                    ) : (
                      <div className="flex items-baseline gap-4">
                        <button
                          type="button"
                          onClick={() => setChronicleTab('log')}
                          className={`cursor-pointer font-editorial-serif text-[15px] font-bold ${
                            chronicleTab === 'log'
                              ? 'text-[var(--ink-primary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-4'
                              : 'text-[var(--ink-muted)]'
                          }`}
                        >
                          살아온 연대기
                        </button>
                        <button
                          type="button"
                          data-testid="il-mobile-ledger-tab"
                          onClick={() => setChronicleTab('ledger')}
                          className={`cursor-pointer font-editorial-serif text-[15px] font-bold ${
                            chronicleTab === 'ledger'
                              ? 'text-[var(--ink-primary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-4'
                              : 'text-[var(--ink-muted)]'
                          }`}
                        >
                          누적 영향
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    data-testid="il-mobile-sheet-close"
                    onClick={() => setMobileSheet('none')}
                    className="shrink-0 cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    닫기
                  </button>
                </div>

                <div
                  data-testid={mobileSheet === 'assets' ? 'il-quick-panel' : 'il-chronicle-feed'}
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]"
                >
                  {mobileSheet === 'assets' ? (
                    <div className="space-y-3">{renderPortfolioAndHousingCards(true)}</div>
                  ) : chronicleTab === 'ledger' ? (
                    renderCumulativeLedgerPanel()
                  ) : (
                    renderChronicleEntries()
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* STAGE 3: OPEN ENDING & INFINITE LIFE ARCHIVE REPORT                 */}
      {/* =================================================================== */}
      {simState.phase === 'ended' && simState.result && (
        <div data-testid="il-epilogue-stage" className="flex flex-col gap-6">
          {/* Open Ending Showcase Card */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-8">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-ink)] pb-4">
              <div className="flex flex-wrap items-baseline gap-2.5 text-xs">
                <span
                  data-testid="il-ending-axis"
                  className="font-bold text-[var(--accent-ink)]"
                >
                  {simState.result.openEnding.lifeAxisLabel}
                </span>
                <span className="text-[var(--ink-secondary)]">
                  <span className="font-mono-num">{simState.profile.birthYear}</span>~
                  <span className="font-mono-num">{simState.result.finalYear}</span> (
                  {simState.result.openEnding.lifespanLabel})
                </span>
                <span className="text-[var(--ink-muted)]">
                  총 <span className="font-mono-num">{simState.result.turnCount}</span>회 선택
                </span>
              </div>
              <div className="text-xs text-[var(--ink-secondary)]">
                {adaptiveBirthCity} / {currentTierMeta.shortLabel}
              </div>
            </div>

            <h2
              data-testid="il-ending-title"
              className="font-editorial-serif mt-4 break-keep text-[24px] font-bold leading-[1.32] tracking-[-0.028em] text-[var(--ink-primary)] sm:text-[30px]"
            >
              {simState.result.openEnding.title}
            </h2>
            <p className="mt-2 break-keep text-[15px] font-semibold leading-[1.6] text-[var(--ink-primary)]">
              {simState.result.openEnding.subtitle}
            </p>
            <div className="mt-3 max-w-[70ch] space-y-2.5 text-[14.5px] leading-[1.78] text-[var(--ink-secondary)]">
              {simState.result.openEnding.paragraphs.map((para, i) => (
                <p key={i} className="break-keep">
                  {para}
                </p>
              ))}
            </div>
            <p className="mt-4 border-t border-[var(--border-hairline)] pt-3.5 break-keep text-[13.5px] font-semibold leading-[1.65] text-[var(--ink-primary)]">
              {simState.result.openEnding.legacyLine}
            </p>

            {/* Starting Line vs Arrival Metrics */}
            <div className="mt-5 grid grid-cols-2 gap-4 border-y border-[var(--border-hairline)] py-5 sm:grid-cols-4">
              <div className="tabular-num">
                <div className="text-[11.5px] text-[var(--ink-muted)]">최종 순자산</div>
                <div
                  data-testid="il-final-networth"
                  className={`mt-1 text-[19px] font-bold sm:text-[21px] ${
                    simState.result.finalNetWorthMan < 0
                      ? 'text-[var(--semantic-pressure)]'
                      : 'text-[var(--ink-primary)]'
                  }`}
                >
                  {formatKrwMan(simState.result.finalNetWorthMan)}
                </div>
              </div>
              <div className="tabular-num">
                <div className="text-[11.5px] text-[var(--ink-muted)]">같은 출발선 위치</div>
                <div className="mt-1 text-[19px] font-bold text-[var(--accent-ink)] sm:text-[21px]">
                  상위 <span className="font-mono-num">{simState.result.estimatedTopPercentile}</span>%
                </div>
              </div>
              <div className="tabular-num">
                <div className="text-[11.5px] text-[var(--ink-muted)]">생애 최고 순자산</div>
                <div className="mt-1 text-[17px] font-bold text-[var(--ink-primary)] sm:text-[18px]">
                  {formatKrwMan(simState.result.peakNetWorthMan)}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-[var(--ink-muted)]">정착지 및 직업</div>
                <div className="mt-1 break-keep text-[14px] font-bold text-[var(--ink-primary)]">
                  {currentRegionMeta.shortLabel} {simState.careerTitle}
                </div>
              </div>
            </div>

            {simState.result.openEnding.statusSnapshot && (
              <div
                data-testid="il-ending-status-axes"
                className="grid grid-cols-3 gap-3 border-b border-[var(--border-hairline)] py-3.5"
              >
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">관계</div>
                  <div className="mt-0.5 break-keep text-[13.5px] font-bold text-[var(--ink-primary)]">
                    {simState.result.openEnding.statusSnapshot.relationshipLabel}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">신용</div>
                  <div className="mt-0.5 break-keep text-[13.5px] font-bold text-[var(--ink-primary)]">
                    {simState.result.openEnding.statusSnapshot.creditLabel}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">자산 성향</div>
                  <div className="mt-0.5 break-keep text-[13.5px] font-bold text-[var(--ink-primary)]">
                    {simState.result.openEnding.statusSnapshot.stanceLabel}
                  </div>
                </div>
              </div>
            )}

            <p className="mt-4 break-keep text-[13.5px] leading-[1.68] text-[var(--ink-secondary)]">
              {simState.result.peerComparisonLine}
            </p>

            {/* Final 4-Axis Stats */}
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {STAT_KEYS.map((key) => {
                const meta = getStatDisplay(key);
                return (
                  <div key={key}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-[var(--ink-secondary)]">{meta.label}</span>
                      <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                        {simState.stats[key]}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
                      <div
                        className={`h-full rounded-full ${getStatToneClass(simState.stats[key])}`}
                        style={{ width: `${simState.stats[key]}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Share & Play Again Action Row */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[var(--border-hairline)] pt-5">
              <button
                type="button"
                data-testid="il-play-again-btn"
                onClick={handleRollBirth}
                className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-[var(--ink-primary)] px-5 py-3 text-[13.5px] font-bold text-[var(--surface-content)] transition-opacity hover:opacity-90"
              >
                새로운 인생 태어나기
              </button>
              <button
                type="button"
                data-testid="il-download-png-btn"
                disabled={pngBusy}
                onClick={handleDownloadPng}
                className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-content)] px-4 py-3 text-[13px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-recessed)]"
              >
                {pngBusy ? '카드 생성 중' : 'PNG 인생 카드 저장'}
              </button>
              <button
                type="button"
                data-testid="il-copy-text-btn"
                onClick={handleCopyShareText}
                className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-content)] px-4 py-3 text-[13px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-recessed)]"
              >
                {copyStatus === 'copied' ? '복사됨' : '결과 텍스트 복사'}
              </button>
            </div>

            {/* Minimal 1-Line Hairline Ending Reaction */}
            <div
              data-testid="il-ending-reaction"
              className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--border-hairline)] pt-3.5 text-xs"
            >
              <span className="text-[var(--ink-muted)]">이 인생은 어땠나요</span>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {ENDING_REACTION_OPTIONS.map((opt) => {
                  const selected = reactionCode === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      data-testid={`il-reaction-${opt.code}`}
                      disabled={reactionCode !== null || reactionBusy}
                      aria-pressed={selected}
                      onClick={() => handleSelectReaction(opt.code)}
                      className={`transition-colors ${
                        selected
                          ? 'font-bold text-[var(--accent-ink)] underline underline-offset-4'
                          : reactionCode !== null
                            ? 'cursor-default text-[var(--ink-muted)]'
                            : 'cursor-pointer font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
                {reactionCode !== null && (
                  <span data-testid="il-reaction-feedback" className="text-[var(--ink-muted)]">
                    의견을 남겼습니다
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 0~FinalAge Net Worth SVG Chart */}
          <InvestorLifeChart
            history={simState.netWorthHistory}
            birthTierShortLabel={currentTierMeta.shortLabel}
          />

          {/* Cumulative Impact Ledger & Key Milestones */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <section
              data-testid="il-butterfly-report"
              className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-6"
            >
              <h3 className="font-editorial-serif border-b border-[var(--border-ink)] pb-2.5 text-[17px] font-bold text-[var(--ink-primary)]">
                선택이 쌓아 올린 궤적
              </h3>
              <div className="mt-3">{renderCumulativeLedgerPanel()}</div>
              {simState.result.butterflyEffects.length > 0 && (
                <ul className="mt-3 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] pt-2">
                  {simState.result.butterflyEffects.slice(0, 3).map((item) => (
                    <li key={item.habit} className="py-2.5 last:pb-0">
                      <div className="break-keep text-[13px] font-bold text-[var(--ink-primary)]">
                        {item.habit}
                      </div>
                      <p className="mt-0.5 break-keep text-[12.5px] leading-[1.6] text-[var(--ink-secondary)]">
                        {item.impact}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-6">
              <h3 className="font-editorial-serif border-b border-[var(--border-ink)] pb-2.5 text-[17px] font-bold text-[var(--ink-primary)]">
                내 인생을 바꾼 결정적 분기
              </h3>
              {simState.result.keyMilestones.length > 0 ? (
                <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                  {[...simState.result.keyMilestones].reverse().map((m, idx) => (
                    <li key={`${m.age}-${m.eventId}-${idx}`} className="py-2.5 first:pt-1 last:pb-0">
                      <div className="flex items-baseline justify-between gap-2 text-[13px]">
                        <span className="font-bold text-[var(--ink-primary)]">
                          <span className="font-mono-num">{m.age}</span>세 {m.milestoneTag}
                        </span>
                        <span className="shrink-0 tabular-num text-xs text-[var(--ink-muted)]">
                          {formatKrwMan(m.netWorthMan, { compact: true })}
                        </span>
                      </div>
                      <p className="mt-0.5 break-keep text-[12.5px] leading-[1.55] text-[var(--ink-secondary)]">
                        {m.outcomeText}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 break-keep text-[13px] leading-[1.65] text-[var(--ink-secondary)]">
                  큰 파도보다 해마다 쌓은 작은 선택들이 모여 오늘의 완주를 만들었습니다.
                </p>
              )}
            </section>
          </div>

          {/* Anonymous Same-Birth-Tier Lifespan, Wealth Band & Life Axis Stats + Infinite Archive */}
          <div
            data-testid="il-stats-section"
            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
              <div>
                <h3 className="font-editorial-serif text-[17px] font-bold text-[var(--ink-primary)]">
                  {activeTierStats.birthTierLabel} 출발 참여자 생애 분포
                </h3>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  {activeTierStats.mode === 'live'
                    ? `실제 익명 참여 ${activeTierStats.totalCompletions.toLocaleString('ko-KR')}건 기준`
                    : '통계 시뮬레이션 기준'}
                </p>
              </div>
              <button
                type="button"
                data-testid="il-record-stats-btn"
                disabled={recordStatus === 'submitting' || recordStatus === 'recorded'}
                onClick={handleRecordAnonymousStats}
                className={`cursor-pointer rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  recordStatus === 'recorded'
                    ? 'border-[var(--semantic-benefit)] text-[var(--semantic-benefit)]'
                    : 'border-[var(--border-strong)] text-[var(--ink-primary)] hover:bg-[var(--surface-recessed)]'
                }`}
              >
                {recordStatus === 'submitting'
                  ? '기록 중'
                  : recordStatus === 'recorded'
                    ? '익명 기록 완료'
                    : '내 생애 익명 기록하기'}
              </button>
            </div>

            {recordStatus !== 'idle' && (
              <p
                data-testid="il-record-stats-feedback"
                className="mt-2.5 text-xs text-[var(--ink-secondary)]"
              >
                {recordStatus === 'recorded' &&
                  '순자산 금액 없이 출발 분위, 수명, 자산 구간, 삶의 축만 익명으로 집계했습니다.'}
                {recordStatus === 'duplicate' &&
                  '오늘 같은 출발 분위 기록이 이미 반영되었습니다.'}
                {recordStatus === 'limited' &&
                  '하루 최대 기록 한도에 도달했습니다. 내일 다시 참여할 수 있습니다.'}
                {recordStatus === 'error' &&
                  '잠시 집계 저장소 연결이 원활하지 않습니다. 내 인생 아카이브에는 이미 저장되었습니다.'}
              </p>
            )}

            {/* 3 Lifespan Summary Numbers */}
            <div className="mt-4 grid grid-cols-3 gap-3 border-b border-[var(--border-hairline)] pb-4 tabular-num">
              <div>
                <div className="text-[11px] text-[var(--ink-muted)]">평균 수명</div>
                <div className="mt-0.5 text-[16px] font-bold text-[var(--ink-primary)]">
                  <span className="font-mono-num">{activeTierStats.avgLifespanAge}</span>세
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--ink-muted)]">60세 은퇴 정산</div>
                <div className="mt-0.5 text-[16px] font-bold text-[var(--ink-primary)]">
                  <span className="font-mono-num">{activeTierStats.retired60SharePct}</span>%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--ink-muted)]">100세 이상 장수</div>
                <div className="mt-0.5 text-[16px] font-bold text-[var(--ink-primary)]">
                  <span className="font-mono-num">{activeTierStats.cyberLongevitySharePct}</span>%
                </div>
              </div>
            </div>

            {/* Wealth Band + Life Axis 2-Column Breakdown */}
            <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[var(--ink-secondary)]">최종 자산 구간</div>
                {activeTierStats.wealthBands.map((item) => {
                  const isMine = item.key === simState.result?.openEnding.wealthBand;
                  return (
                    <div key={item.key}>
                      <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                        <span
                          className={
                            isMine
                              ? 'font-bold text-[var(--accent-ink)]'
                              : 'font-medium text-[var(--ink-primary)]'
                          }
                        >
                          {isMine ? `내 구간 ${item.label}` : item.label}
                        </span>
                        <span className="shrink-0 font-mono-num text-xs font-bold text-[var(--ink-secondary)]">
                          {item.sharePct}%
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, item.sharePct)}%`,
                            backgroundColor: isMine ? 'var(--brand-coral)' : 'var(--border-strong)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[var(--ink-secondary)]">삶의 핵심 축</div>
                {displayedLifeAxes.map((item) => {
                  const isMine = item.key === simState.result?.openEnding.lifeAxis;
                  return (
                    <div key={item.key}>
                      <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                        <span
                          className={
                            isMine
                              ? 'font-bold text-[var(--accent-ink)]'
                              : 'font-medium text-[var(--ink-primary)]'
                          }
                        >
                          {isMine ? `내 궤적 ${item.label}` : item.label}
                        </span>
                        <span className="shrink-0 font-mono-num text-xs font-bold text-[var(--ink-secondary)]">
                          {item.sharePct}%
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, item.sharePct)}%`,
                            backgroundColor: isMine ? 'var(--brand-coral)' : 'var(--border-strong)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-6">{renderArchiveDrawer()}</div>
          </div>

          <p className="text-center text-xs text-[var(--ink-muted)]">
            모든 금액은 체감 비교를 위해 현재 구매력 기준으로 환산한 시뮬레이션 수치입니다. 참고용 지표이며 매매 권유가 아닙니다.
          </p>
        </div>
      )}
    </div>
  );
}
