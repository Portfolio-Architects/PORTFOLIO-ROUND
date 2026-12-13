import type { ComponentType } from 'react';
import type { InvestorLifePlayingStageProps } from '../../components/investor-life/InvestorLifePlayingStage.tsx';
import { ensureEventCopyLoaded } from './event-copy-runtime.js';
import {
  hasHistoricalMarketTimeline,
  registerHistoricalMarketTimeline,
} from './market-timeline-core.js';
import type { YearlyMarketData } from './types.js';

export type InvestorLifeEngineCore = (typeof import('./play-runtime-entry.js'))['engine'];
export type InvestorLifeStageReaction = (typeof import('./play-runtime-entry.js'))['stageReaction'];
export type InvestorLifeStoryImmersion = (typeof import('./play-runtime-entry.js'))['storyImmersion'];

export interface InvestorLifeClientRuntime {
  engine: InvestorLifeEngineCore;
  stageReaction: InvestorLifeStageReaction;
  storyImmersion: InvestorLifeStoryImmersion;
  PlayingStage: ComponentType<InvestorLifePlayingStageProps>;
}

let cachedRuntime: InvestorLifeClientRuntime | null = null;
let loadPromise: Promise<InvestorLifeClientRuntime> | null = null;
let timelineLoadPromise: Promise<void> | null = null;

async function fetchHistoricalMarketTimeline(): Promise<void> {
  if (hasHistoricalMarketTimeline() || typeof fetch !== 'function') return;
  if (timelineLoadPromise) return timelineLoadPromise;

  timelineLoadPromise = (async () => {
    try {
      const res = await fetch('/data/investor-life/market-timeline.json', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const data = (await res.json()) as Record<string, YearlyMarketData>;
      registerHistoricalMarketTimeline(data);
    } catch {
      // Graceful Markov fallback in market-timeline-core if static data fetch fails offline
    } finally {
      timelineLoadPromise = null;
    }
  })();

  return timelineLoadPromise;
}

export function getLoadedInvestorLifeRuntime(): InvestorLifeClientRuntime | null {
  return cachedRuntime;
}

/**
 * Lazily loads the split InvestorLife playing UI + engine core, 2 balanced event-pool chunks,
 * and the static 1900~2026 market-timeline JSON dataset in parallel on first interaction.
 * If an earlier background prefetch missed market-timeline.json due to a transient error,
 * subsequent calls automatically retry loading the historical dataset before starting a run.
 */
export async function ensureInvestorLifeRuntimeLoaded(): Promise<InvestorLifeClientRuntime> {
  // Never bundle browser-only play runtime or 335-event packs into the Cloudflare Worker SSR bundle.
  if (import.meta.env.SSR && import.meta.env.PROD) {
    throw new Error('Investor-Life interactive runtime is browser-only');
  }
  if (cachedRuntime) {
    if (!hasHistoricalMarketTimeline()) {
      await fetchHistoricalMarketTimeline();
    }
    return cachedRuntime;
  }
  const joinedExisting = loadPromise !== null;
  if (!loadPromise) {
    loadPromise = (async () => {
      try {
        // Run market-timeline, play-runtime-entry, and event-copy fetches concurrently, and
        // chain event-pack imports strictly after event-copy resolves so neither market-timeline
        // nor play-runtime-entry unnecessarily stalls event-pack downloads.
        const timelinePromise = fetchHistoricalMarketTimeline();
        const playEntryPromise = import('./play-runtime-entry.js');
        const packsPromise = ensureEventCopyLoaded().then(() =>
          Promise.all([import('./event-pack-early.js'), import('./event-pack-life.js')]),
        );
        const [, playEntry, [earlyPack, lifePack]] = await Promise.all([
          timelinePromise,
          playEntryPromise,
          packsPromise,
        ]);
        if (!playEntry.engine.hasRegisteredLifeEvents()) {
          const baseEvents = [
            ...earlyPack.YOUTH_EVENTS,
            ...earlyPack.HISTORIC_ERA_EVENTS,
            ...earlyPack.TAGGED_CAREER_EVENTS,
            ...lifePack.TAGGED_MARKET_EVENTS,
            ...lifePack.TAGGED_LIFE_EVENTS,
            ...lifePack.TAGGED_ARC_EVENTS,
            ...earlyPack.CRISIS_CHAIN_EVENTS,
            ...lifePack.SENIOR_FUTURE_EVENTS,
          ];
          playEntry.engine.registerLifeEventPools(baseEvents, earlyPack.GENERATED_LIFE_EVENTS);
        }
        cachedRuntime = {
          engine: playEntry.engine,
          stageReaction: playEntry.stageReaction,
          storyImmersion: playEntry.storyImmersion,
          PlayingStage: playEntry.InvestorLifePlayingStage,
        };
        return cachedRuntime;
      } catch (err) {
        loadPromise = null;
        throw err;
      }
    })();
  }
  const runtime = await loadPromise;
  if (joinedExisting && !hasHistoricalMarketTimeline()) {
    await fetchHistoricalMarketTimeline();
  }
  return runtime;
}
