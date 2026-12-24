import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeCircularBubbleLayout } from '../lib/sector-bubble-layout.js';
import type { SectorFlowPeriod } from '../lib/sector-flow-shared.js';
import {
  buildRankedHoldingRows,
  computeHoldingMarketCapWeight,
  findHoldingFlowExtremes,
  findHoldingPeExtremes,
  getSectorHoldingSpecs,
  type SectorHoldingItem,
  type SectorHoldingsSnapshot,
} from '../lib/sector-holdings-shared.js';

const CLIENT_HOLDINGS_CACHE_TTL_MS = 5 * 60 * 1000;
const IS_PROD_SSR = Boolean(import.meta.env.SSR && import.meta.env.PROD);

interface CachedClientHoldings {
  snapshot: SectorHoldingsSnapshot;
  storedAtMs: number;
}

export interface UseSectorHoldingsDrilldownParams {
  drilledSectorTicker: string | null;
  marketPeriod: SectorFlowPeriod;
  viewMode: 'flow' | 'per';
  onExitDrilldown: () => void;
}

export function useSectorHoldingsDrilldown({
  drilledSectorTicker,
  marketPeriod,
  viewMode,
  onExitDrilldown,
}: UseSectorHoldingsDrilldownParams) {
  const [holdingsBySector, setHoldingsBySector] = useState<
    Record<string, CachedClientHoldings>
  >({});
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [hoveredHoldingTicker, setHoveredHoldingTicker] = useState<string | null>(null);
  const [selectedHoldingTicker, setSelectedHoldingTicker] = useState<string | null>(null);

  const cacheRef = useRef<Map<string, CachedClientHoldings>>(new Map());
  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const mountedRef = useRef(true);
  const allowPointerHoverRef = useRef(true);

  useEffect(() => {
    if (IS_PROD_SSR) return;
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  // Ignore synthetic pointerenter right after drilldown mounts under a stationary cursor
  useEffect(() => {
    if (IS_PROD_SSR) return;
    if (!drilledSectorTicker) {
      allowPointerHoverRef.current = true;
      return;
    }
    allowPointerHoverRef.current = false;
    let armed = false;
    const rafId = window.requestAnimationFrame(() => {
      armed = true;
    });
    const onPointerMove = (ev: PointerEvent) => {
      if (!armed || ev.pointerType !== 'mouse') return;
      allowPointerHoverRef.current = true;
      window.removeEventListener('pointermove', onPointerMove);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [drilledSectorTicker]);

  const fetchSectorHoldings = useCallback(
    async (sectorTicker: string, force = false) => {
      if (IS_PROD_SSR) return;
      const specs = getSectorHoldingSpecs(sectorTicker);
      if (specs.length === 0) return;

      const cached = cacheRef.current.get(sectorTicker);
      const isFresh = Boolean(
        cached &&
          !force &&
          !cached.snapshot.stale &&
          cached.snapshot.items.length === specs.length &&
          Date.now() - cached.storedAtMs < CLIENT_HOLDINGS_CACHE_TTL_MS,
      );
      if (isFresh) {
        abortRef.current?.abort();
        abortRef.current = null;
        requestSeqRef.current += 1;
        setStatus('ready');
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const reqSeq = requestSeqRef.current + 1;
      requestSeqRef.current = reqSeq;

      setStatus(cached ? 'ready' : 'loading');

      try {
        const res = await fetch(
          `/api/sector-holdings?sector=${encodeURIComponent(sectorTicker)}`,
          {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
          },
        );
        if (!mountedRef.current || requestSeqRef.current !== reqSeq) return;
        if (!res.ok) {
          setStatus(cached ? 'ready' : 'error');
          return;
        }
        const data = (await res.json()) as SectorHoldingsSnapshot;
        if (!mountedRef.current || requestSeqRef.current !== reqSeq) return;

        if (data && Array.isArray(data.items) && data.items.length > 0) {
          const entry: CachedClientHoldings = { snapshot: data, storedAtMs: Date.now() };
          cacheRef.current.set(sectorTicker, entry);
          setHoldingsBySector((prev) => ({ ...prev, [sectorTicker]: entry }));
          setStatus('ready');
        } else {
          setStatus(cached ? 'ready' : 'error');
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        if (!mountedRef.current || requestSeqRef.current !== reqSeq) return;
        setStatus(cached ? 'ready' : 'error');
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [],
  );

  // Reset stock selection and trigger on-demand fetch when drilled sector changes
  useEffect(() => {
    if (IS_PROD_SSR) return;
    setHoveredHoldingTicker(null);
    setSelectedHoldingTicker(null);
    if (!drilledSectorTicker) {
      abortRef.current?.abort();
      abortRef.current = null;
      requestSeqRef.current += 1;
      setStatus('idle');
      return;
    }
    void fetchSectorHoldings(drilledSectorTicker, false);
  }, [drilledSectorTicker, fetchSectorHoldings]);

  // Escape exits drilldown back to 9-sector view (unless PER popover, dialog, or input is active)
  useEffect(() => {
    if (IS_PROD_SSR) return;
    if (!drilledSectorTicker) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || ev.defaultPrevented) return;
      if (document.querySelector('[data-testid="per-term-popover"], [role="dialog"]')) return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable)
      ) {
        return;
      }
      onExitDrilldown();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drilledSectorTicker, onExitDrilldown]);

  const currentSnapshot = drilledSectorTicker
    ? holdingsBySector[drilledSectorTicker]?.snapshot ?? null
    : null;

  const itemsByTicker = useMemo(
    () =>
      new Map<string, SectorHoldingItem>(
        (currentSnapshot?.items ?? []).map((item) => [item.ticker, item]),
      ),
    [currentSnapshot],
  );

  const rankedHoldingRows = useMemo(() => {
    if (!drilledSectorTicker) return [];
    return buildRankedHoldingRows({
      sectorTicker: drilledSectorTicker,
      itemsByTicker,
      marketPeriod,
      viewMode,
    });
  }, [drilledSectorTicker, itemsByTicker, marketPeriod, viewMode]);

  const hasLiveHoldings = Boolean(currentSnapshot && currentSnapshot.items.length > 0);
  const hasHoldingValuation = useMemo(
    () =>
      rankedHoldingRows.some(
        (row) =>
          (row.valuation?.trailingPe !== null && row.valuation?.trailingPe !== undefined) ||
          (row.valuation?.forwardPe !== null && row.valuation?.forwardPe !== undefined),
      ),
    [rankedHoldingRows],
  );

  const holdingValuationSummary = currentSnapshot?.valuationSummary ?? null;
  const primaryHoldingValuationAvg =
    holdingValuationSummary?.avgTrailingPe ?? holdingValuationSummary?.avgForwardPe ?? null;

  const { topGainer: holdingTopGainer, topLoser: holdingTopLoser } = useMemo(
    () => findHoldingFlowExtremes(rankedHoldingRows, hasLiveHoldings),
    [hasLiveHoldings, rankedHoldingRows],
  );

  const {
    lowestPeRow: holdingLowestPeRow,
    highestPeRow: holdingHighestPeRow,
    maxPrimaryPe: holdingMaxPrimaryPe,
  } = useMemo(
    () => findHoldingPeExtremes(rankedHoldingRows, hasHoldingValuation),
    [hasHoldingValuation, rankedHoldingRows],
  );

  // Market-cap weighted circular bubble packing (mildly lifted floor in PER mode so FWD sub-label fits crisply)
  const holdingBubbleLayout = useMemo(() => {
    if (rankedHoldingRows.length === 0) return new Map();
    const inputs = rankedHoldingRows.map((row) => ({
      id: row.ticker,
      weight: computeHoldingMarketCapWeight(row.marketCap, row.approxMarketCapB),
    }));
    const nodes = computeCircularBubbleLayout(
      inputs,
      viewMode === 'per' ? { minR: 33, maxR: 54 } : { minR: 31, maxR: 54 },
    );
    return new Map(nodes.map((node) => [node.id, node]));
  }, [rankedHoldingRows, viewMode]);

  const activeHoldingTicker = hoveredHoldingTicker ?? selectedHoldingTicker;
  const activeHoldingRow = activeHoldingTicker
    ? rankedHoldingRows.find((r) => r.ticker === activeHoldingTicker) ?? null
    : null;

  const handleHoverHolding = useCallback(
    (ticker: string | null, source: 'pointer' | 'focus' = 'pointer') => {
      if (ticker !== null && source === 'pointer' && !allowPointerHoverRef.current) return;
      setHoveredHoldingTicker((prev) => (prev === ticker ? prev : ticker));
    },
    [],
  );

  const toggleHolding = useCallback((ticker: string) => {
    setHoveredHoldingTicker(null);
    setSelectedHoldingTicker((prev) => (prev === ticker ? null : ticker));
  }, []);

  const retryLoad = useCallback(() => {
    if (drilledSectorTicker) {
      void fetchSectorHoldings(drilledSectorTicker, true);
    }
  }, [drilledSectorTicker, fetchSectorHoldings]);

  return {
    snapshot: currentSnapshot,
    status,
    rankedHoldingRows,
    hasLiveHoldings,
    hasHoldingValuation,
    holdingValuationSummary,
    primaryHoldingValuationAvg,
    holdingTopGainer,
    holdingTopLoser,
    holdingLowestPeRow,
    holdingHighestPeRow,
    holdingMaxPrimaryPe,
    holdingBubbleLayout,
    hoveredHoldingTicker,
    selectedHoldingTicker,
    activeHoldingRow,
    setHoveredHoldingTicker: handleHoverHolding,
    toggleHolding,
    retryLoad,
  };
}
