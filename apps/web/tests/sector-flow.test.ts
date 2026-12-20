import { describe, expect, it, vi } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  formatReturn,
  formatSignedOneDecimal,
  formatTradingDateRange,
  formatUsTradingDate,
  round1,
  round2,
} from '../src/lib/sector-flow-shared.js';
import {
  finalizeSectorFlowSnapshot,
  formatDollarVolume,
  formatKrwVolumeParts,
  loadSectorFlow,
  parseYahooSectorChart,
  readCachedSectorFlow,
  SECTOR_FLOW_SPECS,
} from '../src/lib/sector-flow.js';
import { SECTOR_SSGA_PATHS } from '../src/lib/sector-valuation.js';
import { GET as sectorFlowGet } from '../src/pages/api/sector-flow.js';

function buildChartPayload(params: {
  baseClose: number;
  latestClose: number;
  prev1Close: number;
  prev5Close: number;
  prev20Close: number;
  baseVol: number;
  latestVol: number;
  totalBars?: number;
  recent5Vol?: number;
  recent20Vol?: number;
}) {
  const n = params.totalBars ?? 30;
  const timestamps: number[] = [];
  const closes: number[] = [];
  const volumes: number[] = [];

  for (let i = 0; i < n; i += 1) {
    timestamps.push(1790000000 + i * 86400);
    closes.push(params.baseClose);
    volumes.push(params.baseVol);
  }
  if (params.recent20Vol !== undefined) {
    for (let i = Math.max(0, n - 20); i < n; i += 1) {
      volumes[i] = params.recent20Vol;
    }
  }
  if (params.recent5Vol !== undefined) {
    for (let i = Math.max(0, n - 5); i < n; i += 1) {
      volumes[i] = params.recent5Vol;
    }
  }
  if (n >= 21) closes[n - 21] = params.prev20Close;
  if (n >= 6) closes[n - 6] = params.prev5Close;
  if (n >= 2) closes[n - 2] = params.prev1Close;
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

  it('computes 20d baseline volume deltas and top share gain/loss shifts across 1d, 1w, and 1m', () => {
    // 3 sectors with 45 trading days (clean non-overlapping 20d baselines for 1d, 1w, and 1m)
    // Baseline daily volumes: XLK=$2B, XLV=$2B, XLF=$2B -> total baseline=$6B/day (33.33% each)
    // 1d actual: XLK=$3B (+16.67%p gain), XLV=$2B (0%p), XLF=$1B (-16.67%p loss) -> total=$6B (0.0%)
    // 1w actual (5d): XLK=$3B/d, XLV=$1.5B/d, XLF=$1.5B/d -> wait, let's vary totals too:
    // Make 1d total = $5.4B (-10.0% vs $6B baseline): XLK=$2.7B (50%), XLV=$1.8B (33.33%), XLF=$0.9B (16.67%)
    const specs = SECTOR_FLOW_SPECS.slice(0, 3);
    const items = [
      parseYahooSectorChart(
        specs[0]!, // XLK: share jumps 33.33% -> 50% on 1d (+16.7%p)
        buildChartPayload({
          totalBars: 45,
          baseClose: 100,
          prev20Close: 100,
          prev5Close: 100,
          prev1Close: 100,
          latestClose: 100,
          baseVol: 20_000_000, // $2B/d
          recent20Vol: 25_000_000, // $2.5B/d for 1m
          recent5Vol: 24_000_000, // $2.4B/d for 1w
          latestVol: 27_000_000, // $2.7B for 1d
        }),
        '2026-12-05T00:00:00.000Z',
      )!,
      parseYahooSectorChart(
        specs[1]!, // XLV: steady
        buildChartPayload({
          totalBars: 45,
          baseClose: 100,
          prev20Close: 100,
          prev5Close: 100,
          prev1Close: 100,
          latestClose: 100,
          baseVol: 20_000_000, // $2B/d
          recent20Vol: 20_000_000,
          recent5Vol: 20_000_000,
          latestVol: 18_000_000, // $1.8B for 1d
        }),
        '2026-12-05T00:00:00.000Z',
      )!,
      parseYahooSectorChart(
        specs[2]!, // XLF: drops sharply
        buildChartPayload({
          totalBars: 45,
          baseClose: 100,
          prev20Close: 100,
          prev5Close: 100,
          prev1Close: 100,
          latestClose: 100,
          baseVol: 20_000_000, // $2B/d
          recent20Vol: 15_000_000, // $1.5B/d for 1m
          recent5Vol: 16_000_000, // $1.6B/d for 1w
          latestVol: 9_000_000, // $0.9B for 1d
        }),
        '2026-12-05T00:00:00.000Z',
      )!,
    ];

    const snapshot = finalizeSectorFlowSnapshot(items, '2026-12-05T00:00:00.000Z', false);

    // 1m: current 20d total = (25*15 + 24*4 + 27 + 20*19 + 18 + 15*15 + 16*4 + 9) * 100M
    // Verify 1m baseline is strictly the preceding 20 bars ($2B * 20 * 3 = $120B)
    expect(snapshot.summary['1m'].baselineTotalDollarVolume).toBe(120_000_000_000);
    expect(snapshot.summary['1m'].topShareGain).toMatchObject({
      ticker: 'XLK',
      label: '기술·반도체',
      sectorCode: 'semiconductor_ai',
    });
    expect(snapshot.summary['1m'].topShareGain!.deltaPp).toBeGreaterThan(0);
    expect(snapshot.summary['1m'].topShareLoss).toMatchObject({
      ticker: 'XLF',
      label: '금융',
      sectorCode: 'macro_shift',
    });
    expect(snapshot.summary['1m'].topShareLoss!.deltaPp).toBeLessThan(0);

    // 1d: top gain must be XLK, top loss must be XLF, volume vs 20d avg must be negative
    expect(snapshot.summary['1d'].baselineTotalDollarVolume).toBeGreaterThan(5_400_000_000);
    expect(snapshot.summary['1d'].volumeVsBaselinePct).toBeLessThan(0);
    expect(snapshot.summary['1d'].volumeVsBaselineDisplay).toMatch(/^-\d+\.\d%$/);
    expect(snapshot.summary['1d'].topShareGain).toMatchObject({
      ticker: 'XLK',
      deltaDisplay: expect.stringMatching(/^\+\d+\.\d%p$/),
    });
    expect(snapshot.summary['1d'].topShareLoss).toMatchObject({
      ticker: 'XLF',
      deltaDisplay: expect.stringMatching(/^-\d+\.\d%p$/),
    });

    // 1w: non-overlapping preceding 20d scaled to 5d
    expect(snapshot.summary['1w'].baselineTotalDollarVolume).toBeGreaterThan(0);
    expect(snapshot.summary['1w'].volumeVsBaselineDisplay).toBeDefined();
    expect(snapshot.summary['1w'].topShareGain?.ticker).toBe('XLK');
    expect(snapshot.summary['1w'].topShareLoss?.ticker).toBe('XLF');
  });

  it('normalizes zero baseline delta and omits share shifts when all sectors are unchanged or history is too short', () => {
    const specs = SECTOR_FLOW_SPECS.slice(0, 3);
    const flatItems = specs.map((spec) =>
      parseYahooSectorChart(
        spec,
        buildChartPayload({
          totalBars: 45,
          baseClose: 100,
          prev20Close: 100,
          prev5Close: 100,
          prev1Close: 100,
          latestClose: 100,
          baseVol: 10_000_000,
          latestVol: 10_000_000,
        }),
        '2026-12-05T00:00:00.000Z',
      )!,
    );
    const flatSnap = finalizeSectorFlowSnapshot(flatItems, '2026-12-05T00:00:00.000Z', false);
    expect(flatSnap.summary['1d'].volumeVsBaselineDisplay).toBe('0.0%');
    expect(flatSnap.summary['1d'].topShareGain).toBeNull();
    expect(flatSnap.summary['1d'].topShareLoss).toBeNull();

    // Short 4-bar history -> insufficient baseline window -> baseline fields omitted cleanly
    const shortItems = specs.map((spec) =>
      parseYahooSectorChart(
        spec,
        buildChartPayload({
          totalBars: 4,
          baseClose: 100,
          prev20Close: 100,
          prev5Close: 100,
          prev1Close: 100,
          latestClose: 101,
          baseVol: 10_000_000,
          latestVol: 12_000_000,
        }),
        '2026-12-05T00:00:00.000Z',
      )!,
    );
    const shortSnap = finalizeSectorFlowSnapshot(shortItems, '2026-12-05T00:00:00.000Z', false);
    expect(shortSnap.summary['1d'].baselineTotalDollarVolume).toBeUndefined();
    expect(shortSnap.summary['1d'].volumeVsBaselineDisplay).toBeUndefined();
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

  it('merges 6h valuation cache into sector flow snapshots without refetching valuation during 5m price refreshes', async () => {
    const db = createSeededTestD1();
    try {
      let valuationCalls = 0;
      const fetchMock = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        const chartIdx = SECTOR_FLOW_SPECS.findIndex((s) => url.includes(`/chart/${s.ticker}?`));
        if (chartIdx !== -1) {
          return new Response(
            JSON.stringify(
              buildChartPayload({
                baseClose: 100,
                prev20Close: 100,
                prev5Close: 100,
                prev1Close: 100,
                latestClose: 102,
                baseVol: 10_000_000,
                latestVol: 12_000_000,
              }),
            ),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        for (const [idx, spec] of SECTOR_FLOW_SPECS.entries()) {
          const path = SECTOR_SSGA_PATHS[spec.ticker];
          if (path && url.includes(path)) {
            valuationCalls += 1;
            const pe = (12 + idx * 1.5).toFixed(2);
            return new Response(
              `<h2>Fund Characteristics <span>as of Dec 16 2026</span></h2><tr><th>Price/Earnings Ratio FY1</th><td class="data">${pe}</td></tr>`,
              { status: 200, headers: { 'Content-Type': 'text/html' } },
            );
          }
        }
        if (url === 'https://fc.yahoo.com') {
          valuationCalls += 1;
          return new Response('', { status: 404, headers: { 'set-cookie': 'A3=ck; Path=/' } });
        }
        if (url.includes('/v1/test/getcrumb')) {
          return new Response('crumb-ok', { status: 200 });
        }
        if (url.includes('/v7/finance/quote')) {
          return new Response(
            JSON.stringify({
              quoteResponse: {
                result: SECTOR_FLOW_SPECS.map((spec, idx) => ({
                  symbol: spec.ticker,
                  trailingPE: 15 + idx * 2,
                })),
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response('{}', { status: 404 });
      });

      const t0 = Date.parse('2026-12-18T00:00:00.000Z');
      const live = await loadSectorFlow(db, { fetchFn: fetchMock, nowMs: t0 });
      expect(live.valuationSummary).toMatchObject({
        lowestForwardTicker: 'XLK',
        highestForwardTicker: 'XLB',
        asOfDisplay: '12.16',
      });
      expect(live.items.find((i) => i.ticker === 'XLK')?.valuation).toMatchObject({
        forwardPe: 12,
        forwardPeDisplay: '12.0배',
        trailingPe: 15,
        trailingPeDisplay: '15.0배',
      });

      // Single-query SSR read merges cached valuation too
      const ssrRead = await readCachedSectorFlow(db);
      expect(ssrRead?.valuationSummary?.asOfDisplay).toBe('12.16');
      expect(ssrRead?.items.find((i) => i.ticker === 'XLK')?.valuation?.forwardPeDisplay).toBe(
        '12.0배',
      );

      // After 10 minutes: price cache expires (5m TTL), but valuation cache (6h TTL) stays fresh -> 0 valuation fetches
      valuationCalls = 0;
      const refreshed = await loadSectorFlow(db, {
        fetchFn: fetchMock,
        nowMs: t0 + 10 * 60_000,
      });
      expect(valuationCalls).toBe(0);
      expect(refreshed.valuationSummary?.lowestForwardTicker).toBe('XLK');
      expect(refreshed.items.find((i) => i.ticker === 'XLK')?.valuation?.trailingPeDisplay).toBe(
        '15.0배',
      );

      // With ExecutionContext.waitUntil, warm expired cache (12m old, <60m SWR window) returns immediately
      // and refreshes Yahoo Finance + D1 cache asynchronously in background
      let liveSwrFetches = 0;
      const swrFetchMock = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes('v8/finance/chart')) {
          liveSwrFetches += 1;
          return new Response(
            JSON.stringify(
              buildChartPayload({
                baseClose: 110,
                prev20Close: 110,
                prev5Close: 112,
                prev1Close: 113,
                latestClose: 115,
                baseVol: 10_000_000,
                latestVol: 12_000_000,
              }),
            ),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response('{}', { status: 404 });
      });
      const bgTasks: Promise<unknown>[] = [];
      const fakeCtx = {
        waitUntil: (p: Promise<unknown>) => {
          bgTasks.push(p);
        },
      } as unknown as ExecutionContext;
      const tSwr = t0 + 22 * 60_000;
      const swrResp = await loadSectorFlow(db, {
        fetchFn: swrFetchMock,
        nowMs: tSwr,
        ctx: fakeCtx,
      });
      expect(swrResp.stale).toBe(true);
      expect(swrResp.items).toHaveLength(SECTOR_FLOW_SPECS.length);
      expect(bgTasks.length).toBe(1);
      await Promise.all(bgTasks);
      expect(liveSwrFetches).toBe(SECTOR_FLOW_SPECS.length);
      const afterBg = await readCachedSectorFlow(db);
      expect(afterBg?.fetchedAt).toBe(new Date(tSwr).toISOString());
    } finally {
      db.close();
    }
  });

  it('ignores out-of-range Unix timestamps in parseYahooSectorChart without throwing RangeError (RSI Cycle 24)', () => {
    const fallbackIso = '2026-12-20T00:00:00.000Z';
    const parsed = parseYahooSectorChart(
      SECTOR_FLOW_SPECS[0]!,
      {
        chart: {
          result: [
            {
              timestamp: [1796000000, 1796086400, 1e16],
              meta: {
                regularMarketPrice: 230,
                regularMarketVolume: 1_000_000,
                regularMarketTime: 1e16,
              },
              indicators: {
                quote: [
                  {
                    close: [220, 230, 235],
                    volume: [900_000, 1_000_000, 1_100_000],
                  },
                ],
              },
            },
          ],
        },
      },
      fallbackIso,
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.asOf).toBe(fallbackIso);
  });

  it('rejects future-dated sector flow cache skew and cancels !ok Yahoo bodies (RSI Cycle 46)', async () => {
    const db = createSeededTestD1();
    try {
      const futureMs = Date.parse('2026-12-25T00:00:00.000Z');
      const nowMs = Date.parse('2026-12-20T00:00:00.000Z');
      const okFetch = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes('/v8/finance/chart/')) {
          return new Response(
            JSON.stringify(
              buildChartPayload({
                baseClose: 100,
                prev20Close: 100,
                prev5Close: 100,
                prev1Close: 100,
                latestClose: 101,
                baseVol: 10_000_000,
                latestVol: 12_000_000,
              }),
            ),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response('{}', { status: 404 });
      });
      await loadSectorFlow(db, { fetchFn: okFetch, nowMs: futureMs });

      let cancelledCount = 0;
      const errFetch = vi.fn<typeof fetch>(async () => {
        const res = new Response('rate limited', { status: 429 });
        const orig = res.body!.cancel.bind(res.body);
        res.body!.cancel = (reason?: unknown) => {
          cancelledCount += 1;
          return orig(reason);
        };
        return res;
      });
      const res = await loadSectorFlow(db, { fetchFn: errFetch, nowMs });
      expect(errFetch).toHaveBeenCalled();
      expect(cancelledCount).toBeGreaterThan(0);
      expect(res.stale).toBe(true);
    } finally {
      db.close();
    }
  });

  it('returns 503 no-store JSON from /api/sector-flow when an unexpected runtime error occurs (RSI Cycle 47)', async () => {
    const badLocals = {
      runtime: {
        get ctx() {
          throw new Error('runtime ctx broken');
        },
        env: {},
      },
    } as unknown as App.Locals;
    const res = await sectorFlowGet({ locals: badLocals } as Parameters<typeof sectorFlowGet>[0]);
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(res.headers.get('CDN-Cache-Control')).toBe('no-store');
  });

  it('guards non-finite returns/dates, isolates NaN items in finalizeSectorFlowSnapshot, and bounds Yahoo responses (RSI Cycle 58)', async () => {
    expect(formatUsTradingDate(Number.NaN)).toBe('');
    expect(formatUsTradingDate(-1)).toBe('');
    expect(formatSignedOneDecimal(Number.POSITIVE_INFINITY, '%')).toEqual({
      value: 0,
      display: '0.0%',
    });
    expect(formatReturn(Number.POSITIVE_INFINITY)).toEqual({
      returnPct: 0,
      returnDisplay: '0.00%',
      direction: 'flat',
    });

    const goodItem = parseYahooSectorChart(
      SECTOR_FLOW_SPECS[0]!,
      buildChartPayload({
        baseClose: 100,
        prev20Close: 100,
        prev5Close: 100,
        prev1Close: 100,
        latestClose: 102,
        baseVol: 10_000_000,
        latestVol: 10_000_000,
      }),
      '2026-12-20T00:00:00.000Z',
    )!;
    const poisonedItem = structuredClone(goodItem);
    poisonedItem.ticker = 'XLV';
    poisonedItem.periods['1d'].dollarVolume = Number.NaN;
    poisonedItem.periods['1d'].returnPct = Number.NaN;

    const finalized = finalizeSectorFlowSnapshot(
      [goodItem, poisonedItem],
      '2026-12-20T00:00:00.000Z',
      false,
    );
    expect(finalized.summary['1d'].totalDollarVolume).toBe(goodItem.periods['1d'].dollarVolume);
    expect(finalized.summary['1d'].avgReturnPct).toBe(2);

    const hugeFetch = vi.fn<typeof fetch>(async () =>
      new Response('{}', {
        status: 200,
        headers: { 'Content-Length': String(5 * 1024 * 1024) },
      }),
    );
    const snap = await loadSectorFlow(null, {
      fetchFn: hugeFetch,
      nowMs: Number.NaN,
      ttlMs: Number.NaN,
    });
    expect(snap.items).toEqual([]);
    expect(snap.stale).toBe(true);
  });

  it('deduplicates same-trading-day intraday Yahoo bars so 1d return and volume are never distorted (RSI Cycle 73)', () => {
    // Two timestamps on 2026-12-18 (morning & close) following 2026-12-17 close=100
    const dec17Close = Math.floor(Date.parse('2026-12-17T21:00:00Z') / 1000);
    const dec18Mid = Math.floor(Date.parse('2026-12-18T16:00:00Z') / 1000);
    const dec18Close = Math.floor(Date.parse('2026-12-18T21:00:00Z') / 1000);

    const parsed = parseYahooSectorChart(
      SECTOR_FLOW_SPECS[0]!,
      {
        chart: {
          result: [
            {
              timestamp: [dec17Close, dec18Mid, dec18Close],
              meta: { regularMarketPrice: 105, regularMarketTime: dec18Close },
              indicators: {
                quote: [
                  {
                    close: [100, 104.5, 105],
                    volume: [1_000_000, 500_000, 1_200_000],
                  },
                ],
              },
            },
          ],
        },
      },
      '2026-12-18T21:05:00.000Z',
    );
    expect(parsed).not.toBeNull();
    // 1d return must compare Dec 18 (105) vs Dec 17 (100) = +5.00%, NOT vs Dec 18 intraday (104.5)
    expect(parsed?.periods['1d'].returnPct).toBe(5);
    expect(parsed?.periods['1d'].returnDisplay).toBe('+5.00%');
    // 1w dollar volume must sum Dec 17 + Dec 18 once (100*1M + 105*1.2M = 226M), NOT double-count Dec 18
    expect(parsed?.periods['1w'].dollarVolume).toBe(226_000_000);
  });

  it('rejects corrupted numeric sector flow cache rows and out-of-range finite nowMs (RSI Cycle 80)', async () => {
    const db = createSeededTestD1();
    try {
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('sector_flow_v5', ?, '2026-12-20T00:00:00.000Z')
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json`,
        )
        .bind(
          JSON.stringify({
            items: [
              {
                ticker: 'XLK',
                label: '기술·반도체',
                sectorCode: 'semiconductor_ai',
                price: null,
                periods: {
                  '1d': { returnPct: null, dollarVolume: 100, dollarVolumeDisplay: '$100', returnDisplay: '0%' },
                  '1w': { returnPct: 1, dollarVolume: 100, dollarVolumeDisplay: '$100', returnDisplay: '+1%' },
                  '1m': { returnPct: 2, dollarVolume: 100, dollarVolumeDisplay: '$100', returnDisplay: '+2%' },
                },
              },
            ],
            summary: {
              '1d': { totalDollarVolumeDisplay: '$100' },
              '1w': { totalDollarVolumeDisplay: '$100' },
              '1m': { totalDollarVolumeDisplay: '$100' },
            },
            fetchedAt: '2026-12-20T00:00:00.000Z',
            stale: false,
          }),
        )
        .run();
      expect(await readCachedSectorFlow(db)).toBeNull();
    } finally {
      db.close();
    }

    const overflowNow = await loadSectorFlow(null, {
      fetchFn: vi.fn<typeof fetch>(async () => new Response('{}', { status: 503 })),
      nowMs: 1e20,
    });
    expect(overflowNow.stale).toBe(true);
    expect(Number.isFinite(Date.parse(overflowNow.fetchedAt))).toBe(true);

    // RSI Cycle 92: reject boolean coercion & Infinity dollar volume in parseYahooSectorChart
    const boolSectorItem = parseYahooSectorChart(
      SECTOR_FLOW_SPECS[0]!,
      {
        chart: {
          result: [
            {
              timestamp: [1796000000, 1796086400],
              meta: { regularMarketPrice: true, regularMarketVolume: true },
              indicators: { quote: [{ close: [true, true], volume: [true, true] }] },
            },
          ],
        },
      },
      '2026-12-20T00:00:00.000Z',
    );
    expect(boolSectorItem).toBeNull();

    const overflowDvItem = parseYahooSectorChart(
      SECTOR_FLOW_SPECS[0]!,
      {
        chart: {
          result: [
            {
              timestamp: [1796000000, 1796086400],
              indicators: { quote: [{ close: [1e200, 1e200], volume: [1e200, 1e200] }] },
            },
          ],
        },
      },
      '2026-12-20T00:00:00.000Z',
    );
    expect(overflowDvItem).toBeNull();

    // RSI Cycle 108: -0 rounding, dollar-volume carry-over boundaries, negative×negative KRW guard,
    // non-string date range, non-array finalizeSectorFlowSnapshot, and non-array Yahoo chart.result
    expect(Object.is(round1(-0.01), 0)).toBe(true);
    expect(Object.is(round2(-0.001), 0)).toBe(true);
    expect(formatDollarVolume(999.9)).toBe('$1K');
    expect(formatDollarVolume(999_999.9)).toBe('$1M');
    expect(formatDollarVolume(999_999_999.9)).toBe('$1.00B');
    expect(formatKrwVolumeParts(-100, -1350)).toEqual({ num: '0', unit: '원', text: '0원' });
    expect(formatTradingDateRange(null as unknown as string, null as unknown as string)).toBe('');
    expect(
      finalizeSectorFlowSnapshot(null as unknown as [], '2026-12-20T00:00:00.000Z', false).items,
    ).toEqual([]);
    expect(
      parseYahooSectorChart(
        SECTOR_FLOW_SPECS[0]!,
        { chart: { result: 'not-an-array' } },
        '2026-12-20T00:00:00.000Z',
      ),
    ).toBeNull();
  });
});
