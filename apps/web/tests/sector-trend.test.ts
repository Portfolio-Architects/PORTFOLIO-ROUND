import { describe, expect, it, vi } from 'vitest';
import { createSeededTestD1, LocalSqliteD1 } from '../src/lib/local-sqlite-d1.js';
import { SECTOR_FLOW_SPECS } from '../src/lib/sector-flow-shared.js';
import {
  computeRollingSharePct5d,
  computeTrendChartGeometry,
  formatTrendAxisTick,
  formatTrendValue,
  pickDefaultVisibleTrendTickers,
  SECTOR_PER_HISTORY_MIN_DAYS,
  sliceTrendWindow,
  toggleVisibleTrendTicker,
} from '../src/lib/sector-trend-shared.js';
import {
  alignSectorTrendSeries,
  isValidSectorTrendSnapshot,
  loadSectorTrend,
  parseYahooTrendBars,
  readCachedSectorTrend,
  SECTOR_TREND_CACHE_TTL_MS,
  SECTOR_TREND_STALE_SERVE_MAX_MS,
} from '../src/lib/sector-trend.js';
import {
  readSectorValuationHistory,
  recordSectorValuationHistory,
} from '../src/lib/sector-valuation-history.js';
import {
  finalizeSectorValuationSnapshot,
  formatPeDisplay,
  loadSectorValuation,
  SECTOR_SSGA_PATHS,
} from '../src/lib/sector-valuation.js';
import { GET as sectorTrendGet } from '../src/pages/api/sector-trend.js';
import { fetchYahooChartJsonWithFallback } from '../src/lib/yahoo-session.js';

const ALL_SECTOR_TICKERS = SECTOR_FLOW_SPECS.map((s) => s.ticker);

function buildTradingTimestamps(days: number, startUtcDate = '2026-01-05'): number[] {
  const out: number[] = [];
  let cursor = Date.parse(`${startUtcDate}T21:00:00Z`);
  while (out.length < days) {
    const day = new Date(cursor).getUTCDay();
    if (day !== 0 && day !== 6) {
      out.push(Math.floor(cursor / 1000));
    }
    cursor += 86400 * 1000;
  }
  return out;
}

function buildYahooTrendPayload(params: {
  timestamps: number[];
  startClose: number;
  dailyGrowth: number;
  baseVolume: number;
  skipIndices?: number[];
  overrideLastNull?: boolean;
}) {
  const skipSet = new Set(params.skipIndices ?? []);
  const ts: number[] = [];
  const closes: Array<number | null> = [];
  const volumes: Array<number | null> = [];
  let lastClose = params.startClose;
  let lastVol = params.baseVolume;

  for (let i = 0; i < params.timestamps.length; i += 1) {
    if (skipSet.has(i)) continue;
    const c = Number((params.startClose * Math.pow(1 + params.dailyGrowth, i)).toFixed(2));
    const v = Math.round(params.baseVolume * (1 + ((i % 5) - 2) * 0.04));
    ts.push(params.timestamps[i]!);
    closes.push(c);
    volumes.push(v);
    lastClose = c;
    lastVol = v;
  }

  if (params.overrideLastNull && closes.length > 1) {
    closes[closes.length - 1] = null;
    volumes[volumes.length - 1] = null;
  }

  return {
    chart: {
      result: [
        {
          timestamp: ts,
          meta: {
            regularMarketPrice: lastClose,
            regularMarketVolume: lastVol,
          },
          indicators: {
            quote: [{ close: closes, volume: volumes }],
          },
        },
      ],
      error: null,
    },
  };
}

describe('Sector Trend 1Y series, 5d rolling share, PER history accumulation, and /api/sector-trend', () => {
  it('computes 5-day rolling dollar-volume share summing to 100% daily while neutralizing holiday volume drops', () => {
    // 3 sectors across 8 days; day 4 is a half-day with 50% lower total volume across the board; day 6 has a 1-day spike in sector 0
    const volumes = [
      [500, 500, 500, 500, 250, 500, 1500, 500],
      [300, 300, 300, 300, 150, 300, 300, 300],
      [200, 200, 200, 200, 100, 200, 200, 200],
    ];
    const shares = computeRollingSharePct5d(volumes);
    expect(shares).toHaveLength(3);

    for (let d = 0; d < 8; d += 1) {
      const sum = shares[0]![d]! + shares[1]![d]! + shares[2]![d]!;
      expect(sum).toBeCloseTo(100, 1);
    }

    // Half-day (day 4) keeps exact steady-state 50% / 30% / 20%
    expect(shares[0]![4]).toBe(50);
    expect(shares[1]![4]).toBe(30);
    expect(shares[2]![4]).toBe(20);

    // Single-day spike on day 6 (raw share 75%) is smoothed by 5-day MA to (50*4 + 75)/5 = 55%
    expect(shares[0]![6]).toBe(55);

    // Edge cases: empty / zero-volume / negative / NaN
    expect(computeRollingSharePct5d([])).toEqual([]);
    const withZeroDay = computeRollingSharePct5d([
      [100, 0, Number.NaN, -50, 100],
      [100, 0, 0, 0, 300],
    ]);
    // Day 0: 50/50; Days 1..3 have 0 total -> carry only valid days in 5-day window (still 50/50); Day 4: avg(50, 25)=37.5 / avg(50, 75)=62.5
    expect(withZeroDay[0]![0]).toBe(50);
    expect(withZeroDay[0]![2]).toBe(50);
    expect(withZeroDay[0]![4]).toBe(37.5);
    expect(withZeroDay[1]![4]).toBe(62.5);
  });

  it('parses Yahoo 1Y daily & 5Y weekly bars, merges duplicate mid-week trailing bar, and slices 1m/3m/1y/3y/5y windows', () => {
    const timestamps = buildTradingTimestamps(260);
    const errorPayload = {
      chart: { result: null, error: { code: 'Not Found', description: 'bad ticker' } },
    };
    expect(parseYahooTrendBars(errorPayload)).toBeNull();
    expect(parseYahooTrendBars(null)).toBeNull();

    // Latest bar null recovery from meta.regularMarketPrice & regularMarketVolume
    const recoveredPayload = buildYahooTrendPayload({
      timestamps: timestamps.slice(0, 10),
      startClose: 100,
      dailyGrowth: 0.01,
      baseVolume: 1_000_000,
      overrideLastNull: true,
    });
    const recoveredBars = parseYahooTrendBars(recoveredPayload);
    expect(recoveredBars).toHaveLength(10);
    expect(recoveredBars![9]!.close).toBeGreaterThan(108);
    expect(recoveredBars![9]!.dollarVolume).toBeGreaterThan(0);

    // Build 9 sectors + SPY with a 1-day missing bar in XLE (should carry-forward close & set dv=0)
    const barsMap = new Map<string, ReturnType<typeof parseYahooTrendBars> & object>();
    SECTOR_FLOW_SPECS.forEach((spec, idx) => {
      const payload = buildYahooTrendPayload({
        timestamps,
        startClose: 50 + idx * 20,
        dailyGrowth: idx === 0 ? 0.0015 : idx === 3 ? -0.0006 : 0.0004 * (idx % 4),
        baseVolume: (10 - idx) * 2_000_000,
        skipIndices: spec.ticker === 'XLE' ? [200] : [],
      });
      const parsed = parseYahooTrendBars(payload)!;
      barsMap.set(spec.ticker, parsed);
    });
    const spyBars = parseYahooTrendBars(
      buildYahooTrendPayload({
        timestamps,
        startClose: 500,
        dailyGrowth: 0.0005,
        baseVolume: 40_000_000,
      }),
    )!;

    const snapshot = alignSectorTrendSeries({
      sectorBarsByTicker: barsMap,
      benchmarkBars: spyBars,
      fetchedAt: '2026-12-23T00:00:00.000Z',
      stale: false,
    });

    expect(snapshot.dates).toHaveLength(260);
    expect(snapshot.series).toHaveLength(9);
    expect(snapshot.benchmark?.ticker).toBe('SPY');
    expect(snapshot.benchmark?.closes).toHaveLength(260);
    expect(isValidSectorTrendSnapshot(snapshot)).toBe(true);

    // Missing day 200 in XLE carried forward close from day 199 and set dollarVolume to 0
    const xle = snapshot.series.find((s) => s.ticker === 'XLE')!;
    expect(xle.closes[200]).toBe(xle.closes[199]);
    expect(xle.dollarVolumes[200]).toBe(0);

    // Slice daily windows: 1m (22), 3m (63), 1y (252)
    for (const [range, expectedLen] of [
      ['1m', 22],
      ['3m', 63],
      ['1y', 252],
    ] as const) {
      const win = sliceTrendWindow(snapshot, range, 'return');
      expect(win.dates).toHaveLength(expectedLen);
      expect(win.benchmarkValues).toHaveLength(expectedLen);
      // Baseline day (index 0) is strictly 0% for all sectors and S&P 500
      expect(win.benchmarkValues![0]).toBe(0);
      for (const line of win.lines) {
        expect(line.values[0]).toBe(0);
      }
      // XLK has highest daily growth -> strictly positive cumulative return
      const xlkLine = win.lines.find((l) => l.ticker === 'XLK')!;
      expect(xlkLine.latestValue!).toBeGreaterThan(0);
      // XLE has negative growth -> strictly negative cumulative return
      const xleLine = win.lines.find((l) => l.ticker === 'XLE')!;
      expect(xleLine.latestValue!).toBeLessThan(0);
    }

    // Weekly 5Y bars: Yahoo trailing mid-week duplicate bar merges into current week, preserving weekly volume
    const weeklyTs: number[] = [];
    let wkCursor = Date.parse('2021-12-20T05:00:00Z');
    for (let i = 0; i < 262; i += 1) {
      weeklyTs.push(Math.floor(wkCursor / 1000));
      wkCursor += 7 * 86_400_000;
    }
    const lastMonSec = weeklyTs[weeklyTs.length - 1]!;
    weeklyTs.push(lastMonSec + 2 * 86_400 + 16 * 3600); // Wednesday trailing bar in same week
    const weeklyPayload = buildYahooTrendPayload({
      timestamps: weeklyTs,
      startClose: 100,
      dailyGrowth: 0.003,
      baseVolume: 20_000_000,
    });
    // Simulate smaller 1-day volume on the duplicate trailing bar
    weeklyPayload.chart.result[0]!.indicators.quote[0]!.volume[weeklyTs.length - 1] = 4_000_000;
    const weeklyParsed = parseYahooTrendBars(weeklyPayload, '1wk')!;
    expect(weeklyParsed).toHaveLength(262);
    expect(weeklyParsed[261]!.dollarVolume).toBeGreaterThan(weeklyParsed[261]!.close * 10_000_000);

    const weeklyMap = new Map(ALL_SECTOR_TICKERS.map((t) => [t, weeklyParsed]));
    const weeklySnap = alignSectorTrendSeries({
      sectorBarsByTicker: weeklyMap,
      benchmarkBars: weeklyParsed,
      fetchedAt: '2026-12-23T00:00:00.000Z',
      stale: false,
      interval: '1wk',
      maxDates: 270,
      shareWindow: 1,
    });
    expect(weeklySnap.interval).toBe('1wk');
    const win3y = sliceTrendWindow(weeklySnap, '3y', 'return');
    const win5y = sliceTrendWindow(weeklySnap, '5y', 'return');
    expect(win3y.dates).toHaveLength(157);
    expect(win5y.dates).toHaveLength(262);
    expect(win5y.dateRangeDisplay).toMatch(/^21\.12\.20~26\./);
    const geom5y = computeTrendChartGeometry({
      windowData: win5y,
      visibleTickers: ['XLK', 'XLF'],
      width: 560,
      height: 280,
    });
    expect(geom5y!.xTicks[0]!.label).toBe('21.12');

    // Default visible selection & max-5 toggle cap
    const retWin = sliceTrendWindow(snapshot, '3m', 'return');
    const defaultRet = pickDefaultVisibleTrendTickers(retWin, 'return');
    expect(defaultRet.length).toBeGreaterThanOrEqual(3);
    expect(defaultRet.length).toBeLessThanOrEqual(4);
    expect(defaultRet).toContain('XLK'); // top gainer + #1 dollar volume
    expect(defaultRet).toContain('XLE'); // worst loser

    const shareWin = sliceTrendWindow(snapshot, '3m', 'flow_share');
    expect(shareWin.benchmarkValues).toBeNull();
    const defaultShare = pickDefaultVisibleTrendTickers(shareWin, 'flow_share');
    expect(defaultShare).toHaveLength(4);

    // Toggle logic: keeps minimum 1, caps at 5, protects focusedTicker on eviction
    expect(toggleVisibleTrendTicker(['XLK'], 'XLK', null, 5)).toEqual(['XLK']);
    const five = ['XLK', 'XLV', 'XLF', 'XLE', 'XLI'];
    const afterSixth = toggleVisibleTrendTicker(five, 'XLU', 'XLK', 5);
    expect(afterSixth).toHaveLength(5);
    expect(afterSixth).toContain('XLK'); // focused ticker protected from eviction
    expect(afterSixth).not.toContain('XLV'); // oldest non-focused evicted
    expect(afterSixth).toContain('XLU');

    // Geometry generation
    const geom = computeTrendChartGeometry({
      windowData: retWin,
      visibleTickers: defaultRet,
      width: 560,
      height: 280,
    });
    expect(geom).not.toBeNull();
    expect(geom!.zeroY).not.toBeNull();
    expect(geom!.benchmarkPath).toMatch(/^M/);
    expect(Object.keys(geom!.seriesPaths)).toHaveLength(defaultRet.length);
    expect(geom!.yTicks.length).toBeGreaterThanOrEqual(3);
    expect(geom!.xTicks.length).toBeGreaterThanOrEqual(4);
    expect(geom!.padLeft).toBe(46);
    expect(geom!.padRight).toBe(46);

    const mobileGeom = computeTrendChartGeometry({
      windowData: retWin,
      visibleTickers: defaultRet,
      width: 340,
      height: 224,
    });
    expect(mobileGeom!.padLeft).toBe(40);
    expect(mobileGeom!.padRight).toBe(40);

    // Layered 9-sector view: passing backgroundTickers plots all 9 lines cleanly
    const bgTickers = ALL_SECTOR_TICKERS.filter((t) => !defaultRet.includes(t));
    const layeredGeom = computeTrendChartGeometry({
      windowData: retWin,
      visibleTickers: defaultRet,
      backgroundTickers: bgTickers,
      width: 560,
      height: 280,
    });
    expect(Object.keys(layeredGeom!.seriesPaths)).toHaveLength(9);

    const shareGeom = computeTrendChartGeometry({
      windowData: shareWin,
      visibleTickers: defaultShare,
      width: 560,
      height: 280,
    });
    expect(shareGeom!.minVal).toBeGreaterThanOrEqual(0);
    expect(shareGeom!.zeroY).toBeNull();
    expect(formatTrendValue(12.34, 'return')).toBe('+12.3%');
    expect(formatTrendValue(-4.56, 'return')).toBe('-4.6%');
    expect(formatTrendValue(16.89, 'flow_share')).toBe('16.9%');
    expect(formatTrendValue(24.16, 'per')).toBe('24.2배');
    expect(formatTrendAxisTick(0, 'return')).toBe('0%');
    expect(formatTrendAxisTick(20, 'per')).toBe('20배');
  });

  it('persists daily PER history idempotently in D1 (0018), preserves partial nulls via COALESCE, and unlocks PER tab at 5 trading days', async () => {
    const db = createSeededTestD1();
    try {
      const makeSnap = (
        asOfDate: string,
        overrides: Partial<Record<string, { trl: number | null; fwd: number | null }>> = {},
      ) => {
        const byTicker = Object.fromEntries(
          ALL_SECTOR_TICKERS.map((ticker, idx) => {
            const ov = overrides[ticker];
            const trl = ov !== undefined ? ov.trl : 15 + idx * 1.5;
            const fwd = ov !== undefined ? ov.fwd : 13 + idx * 1.2;
            return [
              ticker,
              {
                ticker,
                trailingPe: trl,
                trailingPeDisplay: formatPeDisplay(trl),
                forwardPe: fwd,
                forwardPeDisplay: formatPeDisplay(fwd),
                asOfDate,
                asOfDisplay: asOfDate.slice(5).replace('-', '.'),
              },
            ];
          }),
        );
        return finalizeSectorValuationSnapshot(
          ALL_SECTOR_TICKERS,
          byTicker,
          `${asOfDate}T21:00:00.000Z`,
          false,
        );
      };

      // Day 1: full capture, then re-record Day 1 with Yahoo TTM null -> COALESCE must keep original TTM!
      const written1 = await recordSectorValuationHistory(db, makeSnap('2026-12-15'));
      expect(written1).toBe(9);
      await recordSectorValuationHistory(
        db,
        makeSnap('2026-12-15', { XLK: { trl: null, fwd: 14.4 } }),
      );

      const afterDay1 = await readSectorValuationHistory(db);
      expect(afterDay1.dates).toEqual(['2026-12-15']);
      expect(afterDay1.ready).toBe(false);
      expect(afterDay1.minDatesForTab).toBe(SECTOR_PER_HISTORY_MIN_DAYS);
      expect(afterDay1.byTicker.XLK?.trailingPe).toEqual([15]); // preserved by COALESCE
      expect(afterDay1.byTicker.XLK?.forwardPe).toEqual([14.4]); // updated

      // Days 2..4 -> still ready: false
      for (const date of ['2026-12-16', '2026-12-17', '2026-12-18']) {
        await recordSectorValuationHistory(db, makeSnap(date));
      }
      const afterDay4 = await readSectorValuationHistory(db);
      expect(afterDay4.dates).toHaveLength(4);
      expect(afterDay4.ready).toBe(false);

      // Day 5 -> ready flips to true automatically!
      await recordSectorValuationHistory(db, makeSnap('2026-12-21'));
      const afterDay5 = await readSectorValuationHistory(db);
      expect(afterDay5.dates).toHaveLength(5);
      expect(afterDay5.ready).toBe(true);
      expect(afterDay5.dates).toEqual([
        '2026-12-15',
        '2026-12-16',
        '2026-12-17',
        '2026-12-18',
        '2026-12-21',
      ]);

      // Verify loadSectorValuation automatically records into sector_valuation_history
      const valFetch = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        for (const [ticker, path] of Object.entries(SECTOR_SSGA_PATHS)) {
          if (url.includes(path)) {
            return new Response(
              `<div>Fund Characteristics as of Dec 22 2026 <table><tr><th>Price/Earnings Ratio FY1</th><td class="data">${ticker === 'XLK' ? '19.1' : '16.2'}</td></tr></table></div>`,
              { status: 200 },
            );
          }
        }
        if (url === 'https://fc.yahoo.com') {
          return new Response('', { status: 404, headers: { 'set-cookie': 'A3=ck; Path=/' } });
        }
        if (url.includes('/v1/test/getcrumb')) return new Response('crumb-ok', { status: 200 });
        if (url.includes('/v7/finance/quote')) {
          return new Response(
            JSON.stringify({
              quoteResponse: {
                result: ALL_SECTOR_TICKERS.map((symbol) => ({ symbol, trailingPE: 22.4 })),
              },
            }),
            { status: 200 },
          );
        }
        return new Response('not found', { status: 404 });
      });

      await loadSectorValuation(db, ALL_SECTOR_TICKERS, {
        fetchFn: valFetch,
        nowMs: Date.parse('2026-12-22T22:00:00.000Z'),
        forceRefresh: true,
      });
      const afterAuto = await readSectorValuationHistory(db);
      expect(afterAuto.dates).toContain('2026-12-22');
      expect(afterAuto.byTicker.XLK?.forwardPe.at(-1)).toBe(19.1);
      expect(afterAuto.byTicker.XLK?.trailingPe.at(-1)).toBe(22.4);

      // Slice PER window and pick default visible lines (top 2 + bottom 2, even when latest PER values tie)
      const perWin = sliceTrendWindow(
        {
          dates: ['2026-12-15', '2026-12-22'],
          series: [],
          benchmark: null,
          perHistory: afterAuto,
          fetchedAt: '2026-12-22T22:00:00.000Z',
          stale: false,
        },
        '3m',
        'per',
      );
      expect(perWin.dates).toHaveLength(6);
      expect(pickDefaultVisibleTrendTickers(perWin, 'per')).toHaveLength(4);

      // Distinct latest PER values select exact top-2 highest (XLB, XLC) and bottom-2 lowest (XLK, XLV)
      const distinctPerWin = sliceTrendWindow(
        {
          dates: ['2026-12-15', '2026-12-21'],
          series: [],
          benchmark: null,
          perHistory: afterDay5,
          fetchedAt: '2026-12-21T22:00:00.000Z',
          stale: false,
        },
        '3m',
        'per',
      );
      expect(pickDefaultVisibleTrendTickers(distinctPerWin, 'per')).toEqual([
        'XLB',
        'XLC',
        'XLK',
        'XLV',
      ]);
    } finally {
      db.close();
    }

    // Unmigrated DB gracefully handles read (empty, ready=false) and auto-creates table on write
    const bareDb = new LocalSqliteD1(':memory:');
    try {
      const empty = await readSectorValuationHistory(bareDb);
      expect(empty.ready).toBe(false);
      expect(empty.dates).toEqual([]);

      const snap = finalizeSectorValuationSnapshot(
        ['XLK'],
        {
          XLK: {
            ticker: 'XLK',
            trailingPe: 25.1,
            trailingPeDisplay: '25.1배',
            forwardPe: 19.8,
            forwardPeDisplay: '19.8배',
            asOfDate: '2026-12-23',
            asOfDisplay: '12.23',
          },
        },
        '2026-12-23T00:00:00.000Z',
        false,
      );
      expect(await recordSectorValuationHistory(bareDb, snap)).toBe(1);
      const afterWrite = await readSectorValuationHistory(bareDb);
      expect(afterWrite.dates).toEqual(['2026-12-23']);
      expect(afterWrite.byTicker.XLK?.trailingPe).toEqual([25.1]);
    } finally {
      bareDb.close();
    }
  });

  it('handles Yahoo query1->query2 fallback (HTTP 500 & 200 error), 15m TTL, 60m SWR, 60s partial cooldown, and /api/sector-trend headers', async () => {
    const db = createSeededTestD1();
    try {
      const timestamps = buildTradingTimestamps(70);
      let cancelledBodies = 0;
      const trackCancel = (res: Response): Response => {
        const orig = res.body!.cancel.bind(res.body);
        res.body!.cancel = (reason?: unknown) => {
          cancelledBodies += 1;
          return orig(reason);
        };
        return res;
      };

      const fetchMock = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        // Simulate query1 failing with HTTP 500 for XLK and HTTP 200 error JSON for SPY -> must fall back to query2
        if (url.includes('query1.finance.yahoo.com') && url.includes('/XLK?')) {
          return trackCancel(new Response('server error', { status: 500 }));
        }
        if (url.includes('query1.finance.yahoo.com') && url.includes('/SPY?')) {
          return new Response(
            JSON.stringify({ chart: { result: null, error: { code: 'RateLimit' } } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        const matched = [...ALL_SECTOR_TICKERS, 'SPY'].find((sym) => url.includes(`/${sym}?`));
        if (!matched) return new Response('not found', { status: 404 });
        const idx = matched === 'SPY' ? 9 : ALL_SECTOR_TICKERS.indexOf(matched);
        return new Response(
          JSON.stringify(
            buildYahooTrendPayload({
              timestamps,
              startClose: 100 + idx * 10,
              dailyGrowth: 0.001 * (idx - 3),
              baseVolume: (12 - idx) * 1_000_000,
            }),
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      });

      const t0 = Date.parse('2026-12-23T12:00:00.000Z');
      const live = await loadSectorTrend(db, { fetchFn: fetchMock, nowMs: t0 });
      expect(live.stale).toBe(false);
      expect(live.series).toHaveLength(9);
      expect(live.benchmark?.ticker).toBe('SPY');
      expect(live.dates).toHaveLength(70);
      expect(cancelledBodies).toBe(1);
      expect(live.perHistory?.ready).toBe(false);

      // Fresh cache hit within 15m TTL -> zero upstream requests
      fetchMock.mockClear();
      const cachedHit = await loadSectorTrend(db, {
        fetchFn: fetchMock,
        nowMs: t0 + 10 * 60_000,
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(cachedHit.stale).toBe(false);
      expect(cachedHit.series).toHaveLength(9);

      // readCachedSectorTrend returns warm D1 snapshot + perHistory dynamically and marks expired cache stale
      const ssrFresh = await readCachedSectorTrend(db, t0 + 5 * 60_000);
      expect(ssrFresh?.series).toHaveLength(9);
      expect(ssrFresh?.perHistory).toBeDefined();
      expect(ssrFresh?.stale).toBe(false);
      const ssrExpired = await readCachedSectorTrend(db, t0 + SECTOR_TREND_CACHE_TTL_MS + 60_000);
      expect(ssrExpired?.stale).toBe(true);

      // SWR window (25m old < 60m) with ctx.waitUntil returns warm cache immediately and refreshes in background
      const bgTasks: Promise<unknown>[] = [];
      const fakeCtx = {
        waitUntil: (p: Promise<unknown>) => {
          bgTasks.push(p);
        },
      } as unknown as ExecutionContext;
      const tSwr = t0 + SECTOR_TREND_CACHE_TTL_MS + 10 * 60_000;
      const swrSnap = await loadSectorTrend(db, {
        fetchFn: fetchMock,
        nowMs: tSwr,
        ctx: fakeCtx,
      });
      expect(swrSnap.stale).toBe(true);
      expect(bgTasks).toHaveLength(1);
      await Promise.all(bgTasks);
      const afterSwr = await readCachedSectorTrend(db);
      expect(afterSwr?.fetchedAt).toBe(new Date(tSwr).toISOString());

      // /api/sector-trend serves fresh D1 cache with public s-maxage=600 (zero live network)
      const nowIso = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('sector_trend_v1', ?, ?)
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
        )
        .bind(JSON.stringify({ ...live, fetchedAt: nowIso, stale: false }), nowIso)
        .run();

      const okRes = await sectorTrendGet({
        locals: { runtime: { env: { DB: db } } },
        url: new URL('https://roundfolio.net/api/sector-trend'),
      } as unknown as Parameters<typeof sectorTrendGet>[0]);
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get('Cache-Control')).toContain('s-maxage=600');
      const okJson = (await okRes.json()) as { series: unknown[]; benchmark: { ticker: string } };
      expect(okJson.series).toHaveLength(9);
      expect(okJson.benchmark.ticker).toBe('SPY');

      // /api/sector-trend?span=5y serves separate sector_trend_5y_v1 weekly cache cleanly
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('sector_trend_5y_v1', ?, ?)
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
        )
        .bind(JSON.stringify({ ...live, interval: '1wk', fetchedAt: nowIso, stale: false }), nowIso)
        .run();
      const longRes = await sectorTrendGet({
        locals: { runtime: { env: { DB: db } } },
        url: new URL('https://roundfolio.net/api/sector-trend?span=5y'),
      } as unknown as Parameters<typeof sectorTrendGet>[0]);
      expect(longRes.status).toBe(200);
      expect(longRes.headers.get('Cache-Control')).toContain('s-maxage=600');
      const longJson = (await longRes.json()) as { interval?: string; series: unknown[] };
      expect(longJson.interval).toBe('1wk');
      expect(longJson.series).toHaveLength(9);

      // Stale partial cache (missing SPY) enforces 60s partial cooldown
      const partialFetch = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes('/SPY?')) return new Response('down', { status: 503 });
        const matched = ALL_SECTOR_TICKERS.find((sym) => url.includes(`/${sym}?`));
        if (!matched) return new Response('404', { status: 404 });
        return new Response(
          JSON.stringify(
            buildYahooTrendPayload({
              timestamps,
              startClose: 100,
              dailyGrowth: 0.001,
              baseVolume: 5_000_000,
            }),
          ),
          { status: 200 },
        );
      });
      await db.prepare("DELETE FROM market_pulse_cache WHERE id = 'sector_trend_v1'").run();
      const tPartial = tSwr + SECTOR_TREND_STALE_SERVE_MAX_MS + 60_000;
      const partialSnap = await loadSectorTrend(db, { fetchFn: partialFetch, nowMs: tPartial });
      expect(partialSnap.stale).toBe(true);
      expect(partialSnap.benchmark).toBeNull();

      partialFetch.mockClear();
      const withinPartialCooldown = await loadSectorTrend(db, {
        fetchFn: partialFetch,
        nowMs: tPartial + 30_000,
      });
      expect(partialFetch).not.toHaveBeenCalled();
      expect(withinPartialCooldown.stale).toBe(true);

      // Stale API response returns s-maxage=60
      const nowPartialIso = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('sector_trend_v1', ?, ?)
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
        )
        .bind(JSON.stringify({ ...partialSnap, fetchedAt: nowPartialIso, stale: true }), nowPartialIso)
        .run();
      const staleApiRes = await sectorTrendGet({
        locals: { runtime: { env: { DB: db } } },
      } as unknown as Parameters<typeof sectorTrendGet>[0]);
      expect(staleApiRes.status).toBe(200);
      expect(staleApiRes.headers.get('Cache-Control')).toContain('s-maxage=60');

      // Corrupted D1 cache row is ignored cleanly
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('sector_trend_v1', '{"dates":["bad"],"series":[]}', ?)
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
        )
        .bind(nowIso)
        .run();
      expect(await readCachedSectorTrend(db)).toBeNull();

      // Empty upstream response returns 200 no-store
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>(async () => new Response('down', { status: 503 })),
      );
      try {
        const emptyApiRes = await sectorTrendGet({
          locals: { runtime: { env: { DB: db } } },
        } as unknown as Parameters<typeof sectorTrendGet>[0]);
        expect(emptyApiRes.status).toBe(200);
        expect(emptyApiRes.headers.get('Cache-Control')).toContain('no-store');
      } finally {
        vi.unstubAllGlobals();
      }

      // Runtime failure -> 503 no-store
      const errRes = await sectorTrendGet({
        locals: {
          runtime: {
            get ctx() {
              throw new Error('ctx boom');
            },
            env: {},
          },
        },
      } as unknown as Parameters<typeof sectorTrendGet>[0]);
      expect(errRes.status).toBe(503);
      expect(errRes.headers.get('Cache-Control')).toContain('no-store');
    } finally {
      db.close();
    }
  });

  it('prevents stale cached asOfDate poisoning and weekend fake trading dates in PER history, and renders sparse/cross-year PER paths cleanly', async () => {
    const db = createSeededTestD1();
    try {
      const makeValFetch = (opts: {
        ssgaDate?: string | null;
        ssgaFwd?: number;
        yahooTrl?: number | null;
      }) =>
        vi.fn<typeof fetch>(async (input) => {
          const url = String(input);
          for (const path of Object.values(SECTOR_SSGA_PATHS)) {
            if (url.includes(path)) {
              if (!opts.ssgaDate || opts.ssgaFwd === undefined) {
                return new Response('blocked', { status: 403 });
              }
              return new Response(
                `<div>Fund Characteristics as of ${opts.ssgaDate} <table><tr><th>Price/Earnings Ratio FY1</th><td class="data">${opts.ssgaFwd}</td></tr></table></div>`,
                { status: 200 },
              );
            }
          }
          if (url === 'https://fc.yahoo.com') {
            return new Response('', { status: 404, headers: { 'set-cookie': 'A3=ck; Path=/' } });
          }
          if (url.includes('/v1/test/getcrumb')) return new Response('crumb-ok', { status: 200 });
          if (url.includes('/v7/finance/quote')) {
            if (opts.yahooTrl === null || opts.yahooTrl === undefined) {
              return new Response('down', { status: 503 });
            }
            return new Response(
              JSON.stringify({
                quoteResponse: {
                  result: ALL_SECTOR_TICKERS.map((symbol) => ({ symbol, trailingPE: opts.yahooTrl })),
                },
              }),
              { status: 200 },
            );
          }
          return new Response('not found', { status: 404 });
        });

      // Day 1 (Tue Dec 22): SSGA + Yahoo both fresh
      await loadSectorValuation(db, ALL_SECTOR_TICKERS, {
        fetchFn: makeValFetch({ ssgaDate: '2026-12-22', ssgaFwd: 18.5, yahooTrl: 22.0 }),
        nowMs: Date.parse('2026-12-22T22:00:00.000Z'),
        forceRefresh: true,
      });

      // Day 2 (Wed Dec 23): SSGA blocked (403) while Yahoo fresh (23.4) -> must record under 2026-12-23, NOT overwrite 2026-12-22
      await loadSectorValuation(db, ALL_SECTOR_TICKERS, {
        fetchFn: makeValFetch({ ssgaDate: null, yahooTrl: 23.4 }),
        nowMs: Date.parse('2026-12-23T22:00:00.000Z'),
        forceRefresh: true,
      });

      const afterDay2 = await readSectorValuationHistory(db);
      expect(afterDay2.dates).toEqual(['2026-12-22', '2026-12-23']);
      expect(afterDay2.byTicker.XLK?.trailingPe).toEqual([22, 23.4]);
      expect(afterDay2.byTicker.XLK?.forwardPe).toEqual([18.5, null]);

      // Day 3 (Thu Dec 24): SSGA lags by 1 day (2026-12-23, fwd 19.2) while Yahoo fresh (24.1) -> backfills Dec 23 fwd + adds Dec 24 trl
      await loadSectorValuation(db, ALL_SECTOR_TICKERS, {
        fetchFn: makeValFetch({ ssgaDate: '2026-12-23', ssgaFwd: 19.2, yahooTrl: 24.1 }),
        nowMs: Date.parse('2026-12-24T22:00:00.000Z'),
        forceRefresh: true,
      });

      const afterDay3 = await readSectorValuationHistory(db);
      expect(afterDay3.dates).toEqual(['2026-12-22', '2026-12-23', '2026-12-24']);
      expect(afterDay3.byTicker.XLK?.trailingPe).toEqual([22, 23.4, 24.1]);
      expect(afterDay3.byTicker.XLK?.forwardPe).toEqual([18.5, 19.2, null]);

      // Weekend visits (Sat Dec 26 & Sun Dec 27 NY time) without SSGA date snap to Friday Dec 25 (no fake Sat/Sun rows)
      await loadSectorValuation(db, ALL_SECTOR_TICKERS, {
        fetchFn: makeValFetch({ ssgaDate: null, yahooTrl: 24.5 }),
        nowMs: Date.parse('2026-12-26T18:00:00.000Z'),
        forceRefresh: true,
      });
      await loadSectorValuation(db, ALL_SECTOR_TICKERS, {
        fetchFn: makeValFetch({ ssgaDate: null, yahooTrl: 24.6 }),
        nowMs: Date.parse('2026-12-27T18:00:00.000Z'),
        forceRefresh: true,
      });

      const afterWeekend = await readSectorValuationHistory(db);
      expect(afterWeekend.dates).toEqual(['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']);
      expect(afterWeekend.ready).toBe(false); // 4 weekday dates, NOT falsely unlocked to 5 by Sat+Sun
      expect(afterWeekend.byTicker.XLK?.trailingPe.at(-1)).toBe(24.6);
    } finally {
      db.close();
    }

    // Sparse PER series with isolated valid points emits visible L commands & cross-year 6-day 1y series keeps MM.DD ticks
    const crossYearDates = [
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-04',
      '2027-01-05',
      '2027-01-06',
    ];
    const sparsePerWin = sliceTrendWindow(
      {
        dates: crossYearDates,
        series: [],
        benchmark: null,
        perHistory: {
          dates: crossYearDates,
          minDatesForTab: 5,
          ready: true,
          byTicker: {
            XLK: {
              trailingPe: [22.1, null, 22.5, null, 23.0, null],
              forwardPe: [18.0, 18.1, 18.2, 18.3, 18.4, 18.5],
            },
          },
        },
        fetchedAt: '2027-01-06T21:00:00.000Z',
        stale: false,
      },
      '1y',
      'per',
    );

    const geom = computeTrendChartGeometry({
      windowData: sparsePerWin,
      visibleTickers: ['XLK'],
      width: 560,
      height: 280,
    });
    expect(geom).not.toBeNull();
    // Every isolated point gets an explicit L command so SVG stroke-linecap="round" paints a dot
    expect(geom!.seriesPaths.XLK).toMatch(/^M[\d.]+ [\d.]+ L[\d.]+ [\d.]+ M/);
    // Short cross-year series uses MM.DD labels rather than duplicate YY.MM labels
    expect(geom!.xTicks[0]?.label).toBe('12.29');
    expect(geom!.xTicks[geom!.xTicks.length - 1]?.label).toBe('01.06');
  });

  it('invokes fetchFn unbound in fetchYahooChartJsonWithFallback so Cloudflare workerd never throws Illegal invocation', async () => {
    const timestamps = buildTradingTimestamps(5, '2026-10-01');
    const payload = buildYahooTrendPayload({
      timestamps,
      startClose: 100,
      dailyGrowth: 0.01,
      baseVolume: 1_000_000,
    });
    const strictWorkerdFetch = async function (
      this: unknown,
    ): Promise<Response> {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError('Illegal invocation');
      }
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    } as unknown as typeof fetch;

    const bars = await fetchYahooChartJsonWithFallback('XLK', '1y', {
      fetchFn: strictWorkerdFetch,
      timeoutMs: 3000,
      maxBytes: 1024 * 1024,
      parse: parseYahooTrendBars,
    });
    expect(bars).not.toBeNull();
    expect(bars!.length).toBe(5);
  });
});
