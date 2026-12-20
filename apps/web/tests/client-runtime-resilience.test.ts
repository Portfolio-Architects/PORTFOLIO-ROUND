import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LEGACY_CODEX_STORAGE_KEY_V1,
  readLifeArchive,
} from '../src/lib/investor-life/archive-storage.js';
import type { StockChartSnapshot } from '../src/lib/stock-chart.js';
import {
  fetchClientStockChart,
  getClientCachedStockChart,
  prefetchStockChart,
  seedClientStockChartCache,
} from '../src/lib/stock-chart-client-cache.js';
import {
  computeStockRsiGeometry,
  formatAxisDate,
  formatCompactAxisPrice,
  formatDisplayDate,
  formatStockPrice,
} from '../src/lib/stock-rsi-geometry.js';
import { resolveShareOrigin } from '../src/components/tools/ToolSharedUi.js';
import {
  getOrCreateToolSessionId,
  readToolProgress,
  recordToolCompletion,
  TOOL_PROGRESS_EVENT,
} from '../src/lib/tools/tool-progress.js';

function makeSnapshot(tvSymbol: string, stale: boolean, price: number): StockChartSnapshot {
  return {
    tvSymbol,
    yahooSymbol: tvSymbol,
    currency: 'USD',
    exchangeName: 'NMS',
    latestPrice: price,
    prevClose: price - 1,
    latestPriceDisplay: `$${price}`,
    dailyChangePct: 1.2,
    dailyChangeDisplay: '+1.2%',
    dailyDirection: 'up',
    latestRsi14: 55,
    points: [
      { date: '2026-12-01', open: price - 1, high: price + 1, low: price - 2, close: price - 1, volume: 100, ma20: null, rsi14: null },
      { date: '2026-12-02', open: price - 1, high: price + 1, low: price - 1, close: price, volume: 120, ma20: null, rsi14: 55 },
    ],
    fetchedAt: '2026-12-02T00:00:00.000Z',
    stale,
  };
}

describe('Client runtime cache & storage quota resilience (RSI Cycle 22)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetchClientStockChart never overwrites a fresh snapshot with a stale fallback and bounds cache size at 64', async () => {
    const fakeWindow: { __roundStockChartStore?: unknown } = {};
    vi.stubGlobal('window', fakeWindow);

    const freshSnap = makeSnapshot('NASDAQ:NVDA', false, 150);
    seedClientStockChartCache(freshSnap);
    expect(getClientCachedStockChart('NASDAQ:NVDA')?.latestPrice).toBe(150);

    // Refresh returns stale fallback -> must NOT overwrite fresh cached snapshot
    const staleSnap = makeSnapshot('NASDAQ:NVDA', true, 140);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(staleSnap), { status: 200 })),
    );
    await fetchClientStockChart('NASDAQ:NVDA', { refresh: true });
    expect(getClientCachedStockChart('NASDAQ:NVDA')?.latestPrice).toBe(150);
    expect(getClientCachedStockChart('NASDAQ:NVDA')?.stale).toBe(false);

    // Seed 70 distinct symbols -> oldest evicted, total stays bounded at 64
    for (let i = 0; i < 70; i += 1) {
      seedClientStockChartCache(makeSnapshot(`NYSE:SYM${i}`, false, 100 + i));
    }
    expect(getClientCachedStockChart('NYSE:SYM69')).not.toBeNull();
    expect(getClientCachedStockChart('NASDAQ:NVDA')).toBeNull();

    // Blank tvSymbol snapshots are ignored cleanly without inserting an empty key (RSI Cycle 61)
    seedClientStockChartCache(makeSnapshot('   ', false, 99));
    expect(getClientCachedStockChart('')).toBeNull();
  });

  it('readLifeArchive preserves migrated v1 records even when localStorage.setItem throws QuotaExceededError', () => {
    const v1Raw = JSON.stringify({
      unlocked: {
        early_fire_quiet: { count: 2, bestNetWorthMan: 120_000, firstUnlockedAt: '2026-01-01T00:00:00.000Z' },
      },
    });
    const readonlyStorage = {
      getItem: (key: string) => (key === LEGACY_CODEX_STORAGE_KEY_V1 ? v1Raw : null),
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const archive = readLifeArchive(readonlyStorage);
    expect(archive.version).toBe(2);
    expect(archive.records).toHaveLength(1);
    expect(archive.records[0]?.id).toBe('v1_early_fire_quiet');
    expect(archive.records[0]?.migratedFromV1).toBe(true);
  });

  it('tool-progress keeps stable sessionId, retains completion in memory, and dispatches event when localStorage throws', () => {
    const dispatched: string[] = [];
    const fakeWindow = {
      localStorage: {
        getItem: () => {
          throw new Error('SecurityError');
        },
        setItem: () => {
          throw new Error('QuotaExceededError');
        },
      },
      crypto: {
        getRandomValues: (arr: Uint8Array) => {
          for (let i = 0; i < arr.length; i += 1) arr[i] = (i + 7) & 0xff;
          return arr;
        },
      },
      dispatchEvent: (ev: Event) => {
        dispatched.push(ev.type);
        return true;
      },
    };
    vi.stubGlobal('window', fakeWindow);

    const id1 = getOrCreateToolSessionId();
    const id2 = getOrCreateToolSessionId();
    expect(id1).toMatch(/^[A-Za-z0-9_-]{8,80}$/);
    expect(id2).toBe(id1);

    const updated = recordToolCompletion('us-stock-tax', 'A');
    expect(updated['us-stock-tax']?.bestGrade).toBe('A');
    expect(dispatched).toContain(TOOL_PROGRESS_EVENT);
    expect(readToolProgress()['us-stock-tax']?.bestGrade).toBe('A');

    // resolveShareOrigin rejects credential-embedded / javascript URLs (RSI Cycle 72)
    expect(resolveShareOrigin('https://roundfolio.net/tools/us-stock-tax')).toBe(
      'https://roundfolio.net',
    );
    expect(resolveShareOrigin('https://user:secret@roundfolio.net/tools')).toBe(
      'https://roundfolio.net',
    );
    expect(resolveShareOrigin('javascript:alert(1)')).toBe('https://roundfolio.net');

    // Cycle 105: non-string guards on stock-chart cache & stock-rsi geometry formatters
    expect(getClientCachedStockChart(null as unknown as string)).toBeNull();
    expect(() => prefetchStockChart(undefined as unknown as string)).not.toThrow();
    expect(formatStockPrice(12.34, 123 as unknown as string)).toBe('$12.34');
    expect(formatCompactAxisPrice(12.34, null as unknown as string)).toBe('12.34');
    expect(formatDisplayDate(null as unknown as string)).toBe('');
    expect(formatAxisDate(undefined as unknown as string, '1m')).toBe('');
    expect(
      computeStockRsiGeometry({
        visiblePoints: null as unknown as never,
        padLeft: 10,
        padTop: 10,
        plotWidth: 200,
        priceHeight: 100,
        rsiTop: 120,
        rsiHeight: 40,
        svgWidth: 300,
        range: '1m',
      }),
    ).toBeNull();
  });
});
