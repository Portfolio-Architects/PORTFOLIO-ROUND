import { describe, expect, it, vi } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  finalizeSectorFlowSnapshot,
  loadSectorFlow,
  parseYahooSectorChart,
  readCachedSectorFlow,
  SECTOR_FLOW_SPECS,
} from '../src/lib/sector-flow.js';

function buildChartPayload(params: {
  baseClose: number;
  latestClose: number;
  prev1Close: number;
  prev5Close: number;
  prev20Close: number;
  baseVol: number;
  latestVol: number;
  regularStart?: number;
  regularEnd?: number;
  regularMarketTime?: number;
}) {
  const n = 30;
  const timestamps: number[] = [];
  const closes: number[] = [];
  const volumes: number[] = [];

  for (let i = 0; i < n; i += 1) {
    timestamps.push(1790000000 + i * 86400);
    closes.push(params.baseClose);
    volumes.push(params.baseVol);
  }
  closes[n - 21] = params.prev20Close;
  closes[n - 6] = params.prev5Close;
  closes[n - 2] = params.prev1Close;
  closes[n - 1] = params.latestClose;
  volumes[n - 1] = params.latestVol;

  return {
    chart: {
      result: [
        {
          timestamp: timestamps,
          meta: {
            regularMarketPrice: params.latestClose,
            regularMarketTime: params.regularMarketTime ?? 1796161835,
            currentTradingPeriod:
              params.regularStart && params.regularEnd
                ? { regular: { start: params.regularStart, end: params.regularEnd } }
                : undefined,
          },
          indicators: {
            quote: [{ close: closes, volume: volumes }],
          },
        },
      ],
    },
  };
}

describe('Sector Flow service (8-sector ETF RVOL, returns, and D1 cache)', () => {
  it('computes 1d/1w/1m returns, RVOL, and intraday session pacing accurately', () => {
    const spec = SECTOR_FLOW_SPECS[0]!; // semiconductor_ai / SMH
    const payload = buildChartPayload({
      baseClose: 100,
      prev20Close: 100,
      prev5Close: 105,
      prev1Close: 110,
      latestClose: 112.2, // +2.00% 1d, +6.86% 1w, +12.20% 1m
      baseVol: 1_000_000,
      latestVol: 2_000_000, // 2.00x 1d RVOL
    });

    const item = parseYahooSectorChart(spec, payload, '2026-12-02T00:00:00.000Z');
    expect(item).not.toBeNull();
    expect(item!.periods['1d']).toMatchObject({
      returnPct: 2,
      returnDisplay: '+2.00%',
      direction: 'up',
      rvol: 2,
      rvolDisplay: '2.00x',
    });
    expect(item!.periods['1w']).toMatchObject({
      returnPct: 6.86,
      returnDisplay: '+6.86%',
      direction: 'up',
    });
    expect(item!.periods['1m']).toMatchObject({
      returnPct: 12.2,
      returnDisplay: '+12.20%',
      direction: 'up',
    });

    // Intraday pacing at halfway through trading session (elapsed = 0.5) doubles paced volume
    const intradayPayload = buildChartPayload({
      baseClose: 100,
      prev20Close: 100,
      prev5Close: 100,
      prev1Close: 100,
      latestClose: 99.5,
      baseVol: 1_000_000,
      latestVol: 750_000, // at 50% of session -> paced 1.50M -> 1.50x RVOL
      regularStart: 1000,
      regularEnd: 2000,
      regularMarketTime: 1500,
    });
    const intraday = parseYahooSectorChart(spec, intradayPayload, '2026-12-02T00:00:00.000Z');
    expect(intraday!.periods['1d']).toMatchObject({
      returnDisplay: '-0.50%',
      direction: 'down',
      rvol: 1.5,
      rvolDisplay: '1.50x',
    });

    // Latest bar with close: null (common on Yahoo 3mo chart right after market close)
    // must substitute meta.regularMarketPrice instead of dropping the bar and computing a 2-day return
    const nullLatestClosePayload = buildChartPayload({
      baseClose: 400,
      prev20Close: 400,
      prev5Close: 420,
      prev1Close: 449.22,
      latestClose: 467.13,
      baseVol: 10_000_000,
      latestVol: 9_495_166,
    });
    const quoteCloses = nullLatestClosePayload.chart.result[0]!.indicators.quote[0]!.close as Array<
      number | null
    >;
    quoteCloses[quoteCloses.length - 1] = null;
    const recovered = parseYahooSectorChart(
      spec,
      nullLatestClosePayload,
      '2026-12-02T00:00:00.000Z',
    );
    expect(recovered!.periods['1d']).toMatchObject({
      returnPct: 3.99,
      returnDisplay: '+3.99%',
      direction: 'up',
      rvol: 0.95,
      rvolDisplay: '0.95x',
    });
  });

  it('computes RVOL share percentages, period average returns, up/down counts, and leader', () => {
    const items = SECTOR_FLOW_SPECS.slice(0, 3).map((spec, idx) =>
      parseYahooSectorChart(
        spec,
        buildChartPayload({
          baseClose: 100,
          prev20Close: 100,
          prev5Close: 100,
          prev1Close: 100,
          latestClose: idx === 0 ? 103 : idx === 1 ? 99 : 100,
          baseVol: 1_000_000,
          latestVol: idx === 0 ? 2_000_000 : 1_000_000,
        }),
        '2026-12-02T00:00:00.000Z',
      )!,
    );

    const snapshot = finalizeSectorFlowSnapshot(items, '2026-12-02T00:00:00.000Z', false);
    expect(snapshot.summary['1d']).toMatchObject({
      upCount: 1,
      downCount: 1,
      flatCount: 1,
      leaderSectorCode: 'semiconductor_ai',
      avgReturnDisplay: '+0.67%',
      direction: 'up',
    });
    // RVOLs are 2, 1, 1 -> shares 50%, 25%, 25%
    expect(snapshot.items[0]!.periods['1d'].sharePct).toBe(50);
    expect(snapshot.items[1]!.periods['1d'].sharePct).toBe(25);
    expect(snapshot.items[2]!.periods['1d'].sharePct).toBe(25);
  });

  it('caches snapshots in D1 market_pulse_cache and falls back to stale cache when upstream fails', async () => {
    const db = createSeededTestD1();
    try {
      const fetchMock = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        const idx = SECTOR_FLOW_SPECS.findIndex((s) => url.includes(`/chart/${s.ticker}?`));
        if (idx === -1) return new Response('{}', { status: 404 });
        const payload = buildChartPayload({
          baseClose: 100,
          prev20Close: 100,
          prev5Close: 100,
          prev1Close: 100,
          latestClose: 100 + (idx - 2),
          baseVol: 1_000_000,
          latestVol: 1_000_000 + idx * 200_000,
        });
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });

      const t0 = Date.parse('2026-12-02T00:00:00.000Z');
      const live = await loadSectorFlow(db, { fetchFn: fetchMock, nowMs: t0 });
      expect(live.stale).toBe(false);
      expect(live.items).toHaveLength(8);
      expect(live.summary['1d'].leaderSectorCode).toBe('macro_shift');

      const persisted = await readCachedSectorFlow(db);
      expect(persisted?.items).toHaveLength(8);

      // Within 5-minute TTL -> served directly from D1 without upstream HTTP
      fetchMock.mockClear();
      const cached = await loadSectorFlow(db, { fetchFn: fetchMock, nowMs: t0 + 120_000 });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(cached.stale).toBe(false);
      expect(cached.items).toHaveLength(8);

      // After TTL, upstream failure falls back to stale D1 snapshot
      const failingFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 503 }));
      const stale = await loadSectorFlow(db, {
        fetchFn: failingFetch,
        nowMs: t0 + 10 * 60_000,
      });
      expect(stale.stale).toBe(true);
      expect(stale.items).toHaveLength(8);
    } finally {
      db.close();
    }
  });
});
