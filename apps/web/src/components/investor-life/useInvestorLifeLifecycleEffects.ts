import { useEffect, type Dispatch, type RefObject, type SetStateAction } from 'react';
import {
  trackLifeAbandon,
  trackLifeComplete,
  trackShareEngage,
} from '../../lib/analytics-events.js';
import {
  appendLifeArchiveRecord,
  buildArchiveRecordFromState,
  type LifeArchiveStorage,
} from '../../lib/investor-life/archive-storage.js';
import type { LifeSimState } from '../../lib/investor-life/types.js';
import {
  computeChallengeOutcome,
  type InvestorLifeChallengeShare,
} from '../../lib/share/share-codec.js';

export interface UseInvestorLifeLifecycleEffectsOptions {
  phase: 'birth' | 'playing' | 'ended';
  simState: LifeSimState | null;
  hasPendingBeat: boolean;
  initialChallenge: InvestorLifeChallengeShare | null;
  simStateRef: RefObject<LifeSimState | null>;
  runIdRef: RefObject<string>;
  picksRef: RefObject<Array<{ eventId: string; choiceId: string }>>;
  recordedRunRef: RefObject<string | null>;
  sentTelemetryRef: RefObject<boolean>;
  sentGaAbandonRef: RefObject<boolean>;
  setArchive: Dispatch<SetStateAction<LifeArchiveStorage>>;
}

/**
 * Manages browser-side lifecycle effects for /investor-life:
 * 1) 1-time pagehide abandonment telemetry batch (>= 3 picks) & GA abandon event
 * 2) Immersive full-bleed viewport phase/scroll synchronization on <html>
 * 3) Mobile top anchor & desktop HUD visibility restoration across turns/modes
 * 4) Automatic local archive persistence, completion GA/challenge tracking, and telemetry batching
 */
export function useInvestorLifeLifecycleEffects({
  phase,
  simState,
  hasPendingBeat,
  initialChallenge,
  simStateRef,
  runIdRef,
  picksRef,
  recordedRunRef,
  sentTelemetryRef,
  sentGaAbandonRef,
  setArchive,
}: UseInvestorLifeLifecycleEffectsOptions): void {
  // Send 1-time anonymous abandonment batch if player leaves after >= 3 turns
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPageHide = () => {
      const cur = simStateRef.current;
      if (!cur || cur.phase !== 'playing') return;
      if (!sentGaAbandonRef.current && cur.turnCount >= 1) {
        sentGaAbandonRef.current = true;
        trackLifeAbandon({
          age: cur.age,
          turnCount: cur.turnCount,
          birthTier: cur.profile.birthTier,
          birthYear: cur.profile.birthYear,
        });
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
  }, [picksRef, runIdRef, sentGaAbandonRef, sentTelemetryRef, simStateRef]);

  // Sync immersive game viewport layout attributes on <html> across birth, playing, and ended phases
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isPlaying = phase === 'playing';
    document.documentElement.dataset.ilPhase = phase;
    document.documentElement.dataset.ilPlaying = isPlaying ? 'true' : 'false';
    if (typeof window === 'undefined') return;

    const isMobileViewport = window.innerWidth < 1024;
    if (isMobileViewport) {
      if ((phase === 'playing' || phase === 'birth' || phase === 'ended') && window.scrollY > 0) {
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

  // Keep mobile anchored at top and bring desktop back to HUD if scrolled past it on turn/mode transitions
  const turnCount = simState?.turnCount ?? 0;
  const turnMode = simState?.turnMode ?? 'event';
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
  }, [
    initialChallenge,
    picksRef,
    recordedRunRef,
    runIdRef,
    sentGaAbandonRef,
    sentTelemetryRef,
    setArchive,
    simState,
  ]);
}
