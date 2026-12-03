import { describe, expect, it, vi } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  finalizeSectorFlowSnapshot,
  formatDollarVolume,
  formatKrwVolumeParts,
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
            regularMarketVolume: params.latestVol,
            regularMarketTime: 1796161835,
          },
          indicators: {
            quote: [{ close: closes, volume: volumes }],
          },
        },
      ],
    },
  };
}

describe('Sector Flow service (9 S&P Select Sector SPDR dollar volumes, returns, and D1 cache)', () => {
  it('formats USD dollar volume cleanly across M/B tiers and converts to KRW 조/억', () => {
    expect(formatDollarVolume(671_000_000)).toBe('$671M');
    expect(formatDollarVolume(2_760_000_000)).toBe('$2.76B');
    expect(formatDollarVolume(15_240_000_000)).toBe('$15.2B');
    expect(formatDollarVolume(305_400_000_000)).toBe('$305.4B');

    expect(formatKrwVolumeParts(431_000_000, 1320)).toEqual({
      num: '5,689',
      unit: '억',
      text: '5,689억',
    });
    expect(formatKrwVolumeParts(2_270_000_000, 1320)).toEqual({
      num: '3.00',
      unit: '조',
      text: '3.00조',
    });
    expect(formatKrwVolumeParts(10_900_000_000, 1320)).toEqual({
      num: '14.4',
      unit: '조',
      text: '14.4조',
    });
    expect(formatKrwVolumeParts(296_200_000_000, 1320)).toEqual({
      num: '391.0',
      unit: '조',
      text: '391.0조',
    });
  });

  it('computes 1d/1w/1m returns, cumulative dollar volumes, and recovers null latest close', () => {
    const spec = SECTOR_FLOW_SPECS[0]!; // XLK / 기술·반도체
    const payload = buildChartPayload({
      baseClose: 100,
      prev20Close: 100,
      prev5Close: 105,
      prev1Close: 110,
      latestClose: 112.2, // +2.00% 1d, +6.86% 1w, +12.20% 1m
      baseVol: 10_000_000, // $1B/day
      latestVol: 20_000_000, // $2.244B today
    });

    const item = parseYahooSectorChart(spec, payload, '2026-12-02T00:00:00.000Z');
    expect(item).not.toBeNull();
    expect(item!.ticker).toBe('XLK');
    expect(item!.periods['1d']).toMatchObject({
      returnPct: 2,
      returnDisplay: '+2.00%',
      direction: 'up',
      dollarVolume: 2_244_000_000,
      dollarVolumeDisplay: '$2.24B',
    });
    expect(item!.periods['1w']).toMatchObject({
      returnPct: 6.86,
      returnDisplay: '+6.86%',
      direction: 'up',
    });
    expect(item!.periods['1w'].dollarVolume).toBeGreaterThan(item!.periods['1d'].dollarVolume);
    expect(item!.periods['1m'].dollarVolume).toBeGreaterThan(item!.periods['1w'].dollarVolume);
    expect(item!.periods['1d'].dateRangeDisplay).toMatch(/^\d{2}\.\d{2}$/);
    expect(item!.periods['1w'].dateRangeDisplay).toMatch(/^\d{2}\.\d{2}~\d{2}\.\d{2}$/);
    expect(item!.periods['1m'].dateRangeDisplay).toMatch(/^\d{2}\.\d{2}~\d{2}\.\d{2}$/);

    // Latest bar with close: null must substitute meta.regularMarketPrice instead of dropping the bar
    const nullLatestClosePayload = buildChartPayload({
      baseClose: 150,
      prev20Close: 150,
      prev5Close: 155,
      prev1Close: 160,
      latestClose: 164.8, // +3.00% vs 160
      baseVol: 10_000_000,
      latestVol: 15_000_000,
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
      returnPct: 3,
      returnDisplay: '+3.00%',
      direction: 'up',
      dollarVolumeDisplay: '$2.47B',
    });
  });

  it('computes dollar volume share percentages, total dollar volume, and period average returns', () => {
    const items = SECTOR_FLOW_SPECS.slice(0, 3).map((spec, idx) =>
      parseYahooSectorChart(
        spec,
        buildChartPayload({
          baseClose: 100,
          prev20Close: 100,
          prev5Close: 100,
          prev1Close: 100,
          latestClose: idx === 0 ? 103 : idx === 1 ? 99 : 100,
          baseVol: 10_000_000,
          latestVol: idx === 0 ? 20_000_000 : 10_000_000,
        }),
        '2026-12-02T00:00:00.000Z',
      )!,
    );

    const snapshot = finalizeSectorFlowSnapshot(items, '2026-12-02T00:00:00.000Z', false);
    expect(snapshot.summary['1d']).toMatchObject({
      totalDollarVolumeDisplay: '$4.05B',
      upCount: 1,
      downCount: 1,
      flatCount: 1,
      leaderTicker: 'XLK',
      avgReturnDisplay: '+0.67%',
      direction: 'up',
    });
    expect(snapshot.items[0]!.periods['1d'].sharePct).toBeCloseTo(50.86, 1);
  });

  it('caches 9 SPDR snapshots in D1 and falls back to stale cache when upstream fails', async () => {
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
          latestClose: 100 + (idx - 3),
          baseVol: 10_000_000,
          latestVol: 10_000_000 + idx * 2_000_000,
        });
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });

      const t0 = Date.parse('2026-12-02T00:00:00.000Z');
      const live = await loadSectorFlow(db, { fetchFn: fetchMock, nowMs: t0 });
      expect(live.stale).toBe(false);
      expect(live.items).toHaveLength(9);
      expect(live.summary['1d'].leaderTicker).toBe('XLB');

      const persisted = await readCachedSectorFlow(db);
      expect(persisted?.items).toHaveLength(9);

      // Within 5-minute TTL -> served directly from D1 without upstream HTTP
      fetchMock.mockClear();
      const cached = await loadSectorFlow(db, { fetchFn: fetchMock, nowMs: t0 + 120_000 });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(cached.stale).toBe(false);
      expect(cached.items).toHaveLength(9);

      // After TTL, upstream failure falls back to stale D1 snapshot
      const failingFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 503 }));
      const stale = await loadSectorFlow(db, {
        fetchFn: failingFetch,
        nowMs: t0 + 10 * 60_000,
      });
      expect(stale.stale).toBe(true);
      expect(stale.items).toHaveLength(9);
    } finally {
      db.close();
    }
  });
});
