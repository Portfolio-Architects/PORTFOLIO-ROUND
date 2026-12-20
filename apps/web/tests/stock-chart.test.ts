import { describe, expect, it, vi } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  computeSma,
  computeSnapshotRangeExtremes,
  computeWilderRsi,
  formatSignedPct,
  formatStockPrice,
  loadStockChart,
  parseYahooStockChart,
  readCachedStockChart,
  readCachedStockCharts,
  resolveYahooSymbolCandidates,
  type StockChartPoint,
} from '../src/lib/stock-chart.js';
import {
  computeStockRsiGeometry,
  formatAxisDate,
  formatCompactAxisPrice,
  formatVolume,
  rsiTone,
} from '../src/lib/stock-rsi-geometry.js';
import { GET as stockChartGet } from '../src/pages/api/stock-chart.js';

function makeYahooPayload(closes: number[], currency = 'KRW', exchangeName = 'KSC') {
  const startSec = 1740000000;
  const timestamps = closes.map((_, idx) => startSec + idx * 86400);
  const highs = closes.map((c) => c * 1.015);
  const lows = closes.map((c) => c * 0.985);
  const volumes = closes.map((_, idx) => 500_000 + idx * 1_000);
  return {
    chart: {
      result: [
        {
          timestamp: timestamps,
          meta: {
            currency,
            exchangeName,
            exchangeTimezoneName: 'Asia/Seoul',
            regularMarketPrice: closes[closes.length - 1],
            regularMarketVolume: volumes[volumes.length - 1],
          },
          indicators: {
            quote: [{ open: closes, high: highs, low: lows, close: closes, volume: volumes }],
          },
        },
      ],
    },
  };
}

describe('Stock Price & RSI(14) chart service', () => {
  it('resolves Yahoo Finance symbol candidates across KR/US/Global exchanges', () => {
    expect(resolveYahooSymbolCandidates('KRX:009150')).toEqual(['009150.KS', '009150.KQ']);
    expect(resolveYahooSymbolCandidates('KOSDAQ:052710')).toEqual(['052710.KQ', '052710.KS']);
    expect(resolveYahooSymbolCandidates('NASDAQ:AAPL')).toEqual(['AAPL']);
    expect(resolveYahooSymbolCandidates('NYSE:BRK.B')).toEqual(['BRK-B']);
    expect(resolveYahooSymbolCandidates('TSE:6981')).toEqual(['6981.T']);
    expect(resolveYahooSymbolCandidates('TWSE:2327')).toEqual(['2327.TW', '2327.TWO']);
    expect(resolveYahooSymbolCandidates('HKEX:700')).toEqual(['0700.HK']);
    expect(resolveYahooSymbolCandidates('HKEX:1211')).toEqual(['1211.HK']);
    expect(resolveYahooSymbolCandidates('SZSE:300750')).toEqual(['300750.SZ']);
    expect(resolveYahooSymbolCandidates('EURONEXT:AIR')).toEqual(['AIR.PA', 'AIR.AS']);
    expect(resolveYahooSymbolCandidates('TADAWUL:2222')).toEqual(['2222.SR']);
  });

  it('computes Wilder RSI(14) and SMA(20) accurately', () => {
    const rising = Array.from({ length: 25 }, (_, i) => 100 + i * 2);
    const rsiUp = computeWilderRsi(rising, 14);
    expect(rsiUp[13]).toBeNull();
    expect(rsiUp[14]).toBe(100);
    expect(rsiUp[24]).toBe(100);

    const falling = Array.from({ length: 25 }, (_, i) => 200 - i * 2);
    const rsiDown = computeWilderRsi(falling, 14);
    expect(rsiDown[14]).toBe(0);
    expect(rsiDown[24]).toBe(0);

    const oscillating = Array.from({ length: 30 }, (_, i) => 100 + (i % 2 === 0 ? 0 : 4));
    const rsiMid = computeWilderRsi(oscillating, 14);
    expect(rsiMid[29]).not.toBeNull();
    expect(rsiMid[29]!).toBeGreaterThan(40);
    expect(rsiMid[29]!).toBeLessThan(60);

    const sma = computeSma(rising, 20);
    expect(sma[18]).toBeNull();
    expect(sma[19]).toBe(119); // mean of 100, 102, ..., 138
  });

  it('formats stock prices per currency and parses Yahoo payloads cleanly', () => {
    expect(formatStockPrice(148500, 'KRW')).toBe('₩148,500');
    expect(formatStockPrice(234.56, 'USD')).toBe('$234.56');
    expect(formatStockPrice(2645, 'JPY')).toBe('¥2,645');
    expect(formatStockPrice(512, 'TWD')).toBe('NT$512');

    const closes = Array.from({ length: 40 }, (_, i) => 140_000 + i * 250);
    const snapshot = parseYahooStockChart(
      'KRX:009150',
      '009150.KS',
      makeYahooPayload(closes, 'KRW', 'KSC'),
      '2026-12-03T05:00:00.000Z',
    );
    expect(snapshot).not.toBeNull();
    expect(snapshot!.tvSymbol).toBe('KRX:009150');
    expect(snapshot!.yahooSymbol).toBe('009150.KS');
    expect(snapshot!.latestPriceDisplay).toBe('₩149,750');
    expect(snapshot!.dailyDirection).toBe('up');
    expect(snapshot!.latestRsi14).toBe(100);
    expect(snapshot!.points[39]!.ma20).not.toBeNull();
  });

  it('falls back from .KS to .KQ for KOSDAQ stocks and caches snapshot in D1', async () => {
    const db = createSeededTestD1();
    try {
      const closes = Array.from({ length: 30 }, (_, i) => 10_000 + i * 100);
      const fetchMock = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes('052710.KS')) {
          return new Response('{}', { status: 404 });
        }
        if (url.includes('052710.KQ')) {
          return new Response(JSON.stringify(makeYahooPayload(closes, 'KRW', 'KOE')), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response('{}', { status: 404 });
      });

      const fresh = await loadStockChart(db, 'KRX:052710', {
        fetchImpl: fetchMock,
        nowMs: Date.parse('2026-12-03T05:00:00.000Z'),
      });
      expect(fresh).not.toBeNull();
      expect(fresh!.yahooSymbol).toBe('052710.KQ');
      expect(fresh!.stale).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(2);

      // Cached read within TTL hits D1 without calling fetch again
      const cachedHit = await loadStockChart(db, 'KRX:052710', {
        fetchImpl: fetchMock,
        nowMs: Date.parse('2026-12-03T05:05:00.000Z'),
      });
      expect(cachedHit).not.toBeNull();
      expect(cachedHit!.yahooSymbol).toBe('052710.KQ');
      expect(fetchMock).toHaveBeenCalledTimes(2);

      // Stale fallback when upstream fails later
      const failFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 500 }));
      const staleHit = await loadStockChart(db, 'KRX:052710', {
        fetchImpl: failFetch,
        nowMs: Date.parse('2026-12-03T06:00:00.000Z'),
      });
      expect(staleHit).not.toBeNull();
      expect(staleHit!.stale).toBe(true);
      expect(await readCachedStockChart(db, 'KRX:052710')).not.toBeNull();
    } finally {
      db.close();
    }
  });

  it('serves stale cache immediately with SWR + waitUntil, prioritizes known yahooSymbol, and supports batch cache reads', async () => {
    const db = createSeededTestD1();
    try {
      const initialCloses = Array.from({ length: 30 }, (_, i) => 10_000 + i * 100);
      const updatedCloses = Array.from({ length: 30 }, (_, i) => 20_000 + i * 100);
      const initialTs = Date.parse('2026-12-03T05:00:00.000Z');
      const staleTs = Date.parse('2026-12-03T06:00:00.000Z');

      // Seed KOSDAQ stock (discovers 052710.KQ) and a US stock
      const seedFetch = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes('052710.KS')) return new Response('{}', { status: 404 });
        if (url.includes('052710.KQ')) {
          return new Response(JSON.stringify(makeYahooPayload(initialCloses, 'KRW', 'KOE')), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('AMZN')) {
          return new Response(JSON.stringify(makeYahooPayload(initialCloses, 'USD', 'NMS')), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response('{}', { status: 404 });
      });

      await loadStockChart(db, 'KRX:052710', { fetchImpl: seedFetch, nowMs: initialTs });
      await loadStockChart(db, 'NASDAQ:AMZN', { fetchImpl: seedFetch, nowMs: initialTs });

      // Batch cache read fetches both symbols in one query
      const batch = await readCachedStockCharts(db, ['KRX:052710', 'NASDAQ:AMZN', 'NYSE:MISSING'], initialTs + 60_000);
      expect(batch.size).toBe(2);
      expect(batch.get('KRX:052710')?.yahooSymbol).toBe('052710.KQ');
      expect(batch.get('KRX:052710')?.stale).toBe(false);
      expect(batch.get('NASDAQ:AMZN')?.currency).toBe('USD');

      // Stale-while-revalidate returns cached snapshot immediately while refreshing via waitUntil
      // AND tries the previously known working yahooSymbol (052710.KQ) FIRST (only 1 fetch call!)
      let resolveSlowYahoo!: (res: Response) => void;
      const slowRefreshFetch = vi.fn<typeof fetch>(
        () =>
          new Promise<Response>((resolve) => {
            resolveSlowYahoo = resolve;
          }),
      );
      const pendingBg: Promise<unknown>[] = [];

      const swrHit = await loadStockChart(db, 'KRX:052710', {
        staleWhileRevalidate: true,
        waitUntil: (p) => pendingBg.push(p),
        fetchImpl: slowRefreshFetch,
        nowMs: staleTs,
      });

      // Returned immediately before Yahoo resolves!
      expect(swrHit).not.toBeNull();
      expect(swrHit!.stale).toBe(true);
      expect(swrHit!.latestPrice).toBe(initialCloses[initialCloses.length - 1]);
      expect(pendingBg).toHaveLength(1);
      expect(slowRefreshFetch).toHaveBeenCalledTimes(1);
      expect(String(slowRefreshFetch.mock.calls[0]?.[0])).toContain('052710.KQ');

      // Complete background refresh and confirm D1 now holds the updated snapshot
      resolveSlowYahoo(
        new Response(JSON.stringify(makeYahooPayload(updatedCloses, 'KRW', 'KOE')), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      await Promise.all(pendingBg);

      const afterBg = await readCachedStockChart(db, 'KRX:052710', staleTs + 1_000);
      expect(afterBg).not.toBeNull();
      expect(afterBg!.stale).toBe(false);
      expect(afterBg!.latestPrice).toBe(updatedCloses[updatedCloses.length - 1]);
      expect(slowRefreshFetch).toHaveBeenCalledTimes(1);
    } finally {
      db.close();
    }
  });

  it('computes SVG price/MA20/RSI paths with null-gap segmentation and formats chart labels', () => {
    const points: StockChartPoint[] = [
      { date: '2026-01-02', open: 99, high: 102, low: 98, close: 100, volume: 1_500_000, ma20: null, rsi14: null },
      { date: '2026-01-03', open: 100, high: 106, low: 99, close: 105, volume: 2_000_000, ma20: 101, rsi14: 62 },
      { date: '2026-01-04', open: 105, high: 108, low: 103, close: 104, volume: 900_000, ma20: null, rsi14: 58 },
      { date: '2026-01-05', open: 104, high: 112, low: 103, close: 110, volume: 3_100_000, ma20: 104, rsi14: 74 },
    ];
    const geom = computeStockRsiGeometry({
      visiblePoints: points,
      padLeft: 8,
      padTop: 14,
      plotWidth: 600,
      priceHeight: 200,
      rsiTop: 238,
      rsiHeight: 90,
      svgWidth: 720,
      range: '6m',
    });
    expect(geom).not.toBeNull();
    expect(geom!.pricePath.startsWith('M8.0,')).toBe(true);
    expect(geom!.areaPath.endsWith('Z')).toBe(true);
    // MA20 has a null gap at index 2 so it must emit two separate M commands
    expect(geom!.maPath.match(/\bM/g)).toHaveLength(2);
    // RSI starts at index 1 and stays continuous -> one M command and two L commands
    expect(geom!.rsiPath.match(/\bM/g)).toHaveLength(1);
    expect(geom!.rsiPath.match(/\bL/g)).toHaveLength(2);
    expect(geom!.priceTicks).toHaveLength(4);
    expect(geom!.dateTicks[0]?.label).toBe('01.02');
    expect(formatAxisDate('2026-01-02', '1y')).toBe('26.01');
    expect(formatCompactAxisPrice(74500.6, 'KRW')).toBe('74,501');
    expect(formatCompactAxisPrice(42.5, 'USD')).toBe('42.50');
    expect(formatVolume(1_250_000_000)).toBe('1.25B');
    expect(formatVolume(3_400_000)).toBe('3.40M');
    expect(rsiTone(72).label).toBe('과매수');
    expect(rsiTone(28).label).toBe('과매도');
    expect(rsiTone(null).label).toBe('-');
    // Non-finite RSI/price values never emit NaN labels or SVG coordinates (RSI Cycle 37)
    expect(rsiTone(Number.NaN).label).toBe('-');
    expect(formatCompactAxisPrice(Number.NaN, 'USD')).toBe('-');
    expect(formatCompactAxisPrice(Number.POSITIVE_INFINITY, 'KRW')).toBe('-');

    const badGeom = computeStockRsiGeometry({
      visiblePoints: [
        { date: '2026-01-02', open: 99, high: 102, low: 98, close: 100, volume: 100, ma20: Number.NaN, rsi14: Number.NaN },
        { date: '2026-01-03', open: 100, high: 105, low: 99, close: Number.NaN, volume: 100, ma20: 101, rsi14: 60 },
        { date: '2026-01-04', open: 105, high: 108, low: 103, close: 106, volume: 100, ma20: 102, rsi14: 64 },
      ],
      padLeft: 8,
      padTop: 14,
      plotWidth: 600,
      priceHeight: 200,
      rsiTop: 238,
      rsiHeight: 90,
      svgWidth: 720,
      range: '6m',
    });
    expect(badGeom).not.toBeNull();
    expect(badGeom!.pricePath).not.toContain('NaN');
    expect(badGeom!.areaPath).not.toContain('NaN');
    expect(badGeom!.maPath).not.toContain('NaN');
    expect(badGeom!.rsiPath).not.toContain('NaN');
  });

  it('sets no-store cache headers on /api/stock-chart 400 and 404 error responses', async () => {
    const db = createSeededTestD1();
    try {
      const locals = {
        runtime: { env: { DB: db as unknown as D1Database } },
      } as App.Locals;

      const badRes = await stockChartGet({
        locals,
        url: new URL('https://roundfolio.net/api/stock-chart?symbol=bad$$'),
      } as Parameters<typeof stockChartGet>[0]);
      expect(badRes.status).toBe(400);
      expect(badRes.headers.get('Cache-Control')).toContain('no-store');
      expect(badRes.headers.get('CDN-Cache-Control')).toBe('no-store');

      // Single-dot ticker rejected at API boundary (RSI Cycle 110)
      const dotRes = await stockChartGet({
        locals,
        url: new URL('https://roundfolio.net/api/stock-chart?symbol=NASDAQ:.'),
      } as Parameters<typeof stockChartGet>[0]);
      expect(dotRes.status).toBe(400);
      expect(dotRes.headers.get('Cache-Control')).toContain('no-store');

      const missingRes = await stockChartGet({
        locals,
        url: new URL('https://roundfolio.net/api/stock-chart?symbol=NASDAQ:UNKNOWN999'),
      } as Parameters<typeof stockChartGet>[0]);
      expect(missingRes.status).toBe(404);
      expect(missingRes.headers.get('Cache-Control')).toContain('no-store');
      expect(missingRes.headers.get('CDN-Cache-Control')).toBe('no-store');

      // Throwing D1 returns 503 no-store instead of unhandled 500 (RSI Cycle 25)
      const brokenLocals = {
        runtime: {
          env: {
            DB: {
              prepare() {
                throw new Error('D1 connection lost');
              },
            } as unknown as D1Database,
          },
        },
      } as App.Locals;
      const errRes = await stockChartGet({
        locals: brokenLocals,
        url: new URL('https://roundfolio.net/api/stock-chart?symbol=NASDAQ:AAPL'),
      } as Parameters<typeof stockChartGet>[0]);
      expect(errRes.status).toBe(503);
      expect(errRes.headers.get('Cache-Control')).toContain('no-store');
      expect(errRes.headers.get('CDN-Cache-Control')).toBe('no-store');
    } finally {
      db.close();
    }
  });

  it('skips overflow timestamps in parseYahooStockChart and normalizes non-finite formatSignedPct (RSI Cycle 24)', () => {
    expect(formatSignedPct(Number.NaN)).toEqual({ pct: 0, display: '0.00%', direction: 'flat' });

    const snap = parseYahooStockChart(
      'NASDAQ:AAPL',
      'AAPL',
      {
        chart: {
          result: [
            {
              timestamp: [1796000000, 1796086400, 1e16],
              meta: { currency: 'USD', exchangeName: 'NMS', exchangeTimezoneName: 'America/New_York' },
              indicators: {
                quote: [
                  {
                    open: [220, 225, 230],
                    high: [225, 230, 235],
                    low: [218, 224, 228],
                    close: [224, 229, 232],
                    volume: [1000, 1200, 1400],
                  },
                ],
              },
            },
          ],
        },
      },
      '2026-12-20T00:00:00.000Z',
    );
    expect(snap).not.toBeNull();
    expect(snap?.points).toHaveLength(2);
  });

  it('guards computeWilderRsi/computeSma edge cases, flat RSI=50, chunked batch reads, and !ok body cancel (RSI Cycle 46)', async () => {
    // Flat series -> neutral RSI 50 (never false 100 overbought)
    const flat = new Array<number>(20).fill(100);
    const flatRsi = computeWilderRsi(flat, 14);
    expect(flatRsi[14]).toBe(50);
    expect(flatRsi[19]).toBe(50);

    // Invalid periods return all nulls cleanly
    expect(computeWilderRsi(flat, 0).every((v) => v === null)).toBe(true);
    expect(computeWilderRsi(flat, -3).every((v) => v === null)).toBe(true);
    expect(computeWilderRsi(flat, Number.NaN).every((v) => v === null)).toBe(true);
    expect(computeSma(flat, 0).every((v) => v === null)).toBe(true);
    expect(computeSma(flat, 1.5).every((v) => v === null)).toBe(true);
    expect(computeSma(flat, Number.NaN).every((v) => v === null)).toBe(true);

    // Non-finite element in SMA only nulls windows containing it, then recovers cleanly
    const smaSeries = [10, 20, Number.NaN, 30, 40, 50];
    const sma3 = computeSma(smaSeries, 3);
    expect(sma3).toEqual([null, null, null, null, null, 40]);

    // Non-finite element in Wilder RSI does not poison remaining values with NaN
    const noisy = Array.from({ length: 20 }, (_, i) => (i === 5 ? Number.NaN : 100 + i));
    const noisyRsi = computeWilderRsi(noisy, 14);
    expect(Number.isFinite(noisyRsi[19]!)).toBe(true);

    // Cancels !res.ok response bodies and chunks >80 symbols in readCachedStockCharts
    const db = createSeededTestD1();
    try {
      let cancelCount = 0;
      const errFetch = vi.fn<typeof fetch>(async () => {
        const res = new Response('rate limited', { status: 429 });
        const origCancel = res.body!.cancel.bind(res.body);
        res.body!.cancel = (reason?: unknown) => {
          cancelCount += 1;
          return origCancel(reason);
        };
        return res;
      });
      expect(await loadStockChart(db, 'NASDAQ:AAPL', { fetchImpl: errFetch })).toBeNull();
      // Both query1 and query2 mirror 429 responses must have unread bodies cancelled
      expect(cancelCount).toBe(2);

      const okCloses = Array.from({ length: 25 }, (_, i) => 100 + i);
      const seedFetch = vi.fn<typeof fetch>(
        async () =>
          new Response(JSON.stringify(makeYahooPayload(okCloses, 'USD', 'NMS')), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
      );
      const t0 = Date.parse('2026-12-20T00:00:00.000Z');
      await loadStockChart(db, 'NASDAQ:TEST001', { fetchImpl: seedFetch, nowMs: t0 });
      await loadStockChart(db, 'NASDAQ:TEST100', { fetchImpl: seedFetch, nowMs: t0 });

      const manySymbols = Array.from({ length: 105 }, (_, idx) => `NASDAQ:TEST${String(idx + 1).padStart(3, '0')}`);
      const batch = await readCachedStockCharts(db, manySymbols, t0 + 1_000);
      expect(batch.size).toBe(2);
      expect(batch.has('NASDAQ:TEST001')).toBe(true);
      expect(batch.has('NASDAQ:TEST100')).toBe(true);
    } finally {
      db.close();
    }
  });

  it('supports NYSE_ARCA symbols, negative price formatting, query2 failover on 429, bounded 1 MiB JSON reads, and NaN nowMs guards (RSI Cycle 58)', async () => {
    expect(resolveYahooSymbolCandidates('NYSE_ARCA:XLK')).toEqual(['XLK']);
    expect(resolveYahooSymbolCandidates('ARCA:BRK.B')).toEqual(['BRK-B']);
    expect(formatStockPrice(-50, 'USD')).toBe('-$50.00');
    expect(formatStockPrice(-1000, 'KRW')).toBe('-₩1,000');
    expect(formatStockPrice(-0.001, 'USD')).toBe('$0.00');
    expect(formatStockPrice(-0, 'JPY')).toBe('¥0');

    const extremes = computeSnapshotRangeExtremes({
      tvSymbol: 'NASDAQ:AAPL',
      yahooSymbol: 'AAPL',
      currency: 'USD',
      exchangeName: 'NMS',
      latestPrice: 110,
      latestPriceDisplay: '$110.00',
      prevClose: 100,
      dailyChangePct: 10,
      dailyChangeDisplay: '+10.00%',
      dailyDirection: 'up',
      latestRsi14: 55,
      points: [
        { date: '2026-01-01', open: 100, high: Number.POSITIVE_INFINITY, low: Number.NaN, close: 100, volume: 10, rsi14: null, ma20: null },
        { date: '2026-01-02', open: 100, high: 120, low: 95, close: 110, volume: 10, rsi14: null, ma20: null },
      ],
      fetchedAt: '2026-12-20T00:00:00.000Z',
      stale: false,
    });
    expect(extremes).toEqual({ high52wDisplay: '$120.00', low52wDisplay: '$95.00' });

    const db = createSeededTestD1();
    try {
      expect(await loadStockChart(db, '   ')).toBeNull();

      // query1 429 -> automatic mirror failover to query2 200 (also tolerating NaN nowMs)
      const closes = Array.from({ length: 25 }, (_, i) => 100 + i);
      const mirrorFetch = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.startsWith('https://query1.finance.yahoo.com')) {
          return new Response('rate limited', { status: 429 });
        }
        return new Response(JSON.stringify(makeYahooPayload(closes, 'USD', 'NMS')), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });
      const failoverSnap = await loadStockChart(db, 'NASDAQ:MSFT', {
        fetchImpl: mirrorFetch,
        nowMs: Number.NaN,
      });
      expect(failoverSnap).not.toBeNull();
      expect(failoverSnap!.tvSymbol).toBe('NASDAQ:MSFT');
      expect(mirrorFetch).toHaveBeenCalledTimes(2);

      // Oversized >1 MiB stream is cancelled and rejected safely before reading all chunks
      let streamCancelled = false;
      let chunksPulled = 0;
      const hugeFetch = vi.fn<typeof fetch>(async () =>
        new Response(
          new ReadableStream({
            pull(controller) {
              chunksPulled += 1;
              controller.enqueue(new Uint8Array(600 * 1024));
            },
            cancel() {
              streamCancelled = true;
            },
          }),
          { status: 200 },
        ),
      );
      expect(await loadStockChart(db, 'NASDAQ:HUGE', { fetchImpl: hugeFetch })).toBeNull();
      expect(streamCancelled).toBe(true);
      expect(chunksPulled).toBeLessThanOrEqual(6);
    } finally {
      db.close();
    }
  });

  it('normalizes negative & -0 compact axis prices and guards extreme price span overflow in computeStockRsiGeometry (RSI Cycle 66)', () => {
    expect(formatCompactAxisPrice(-0, 'KRW')).toBe('0');
    expect(formatCompactAxisPrice(-0.1, 'KRW')).toBe('0');
    expect(formatCompactAxisPrice(-123.45, 'USD')).toBe('-123.5');
    expect(formatCompactAxisPrice(-12.34, 'USD')).toBe('-12.34');

    const extremePts: StockChartPoint[] = [
      { date: '2026-01-01', open: -1e308, high: 0, low: -1e308, close: -1e308, volume: 100, rsi14: 20, ma20: null },
      { date: '2026-01-02', open: 1e308, high: 1e308, low: 0, close: 1e308, volume: 100, rsi14: 80, ma20: 1e308 },
    ];
    const geo = computeStockRsiGeometry({
      visiblePoints: extremePts,
      padLeft: 12,
      padTop: 12,
      plotWidth: 600,
      priceHeight: 160,
      rsiTop: 190,
      rsiHeight: 60,
      svgWidth: 720,
      range: '1m',
    });
    expect(geo).not.toBeNull();
    expect(geo!.pricePath).not.toContain('NaN');
    expect(geo!.areaPath).not.toContain('NaN');
    expect(geo!.priceTicks.every((t) => Number.isFinite(t.y) && Number.isFinite(t.val))).toBe(true);
  });

  it('resolves XETRA alias, handles non-string Yahoo meta fields, and validates cached stock rows strictly (RSI Cycle 73)', async () => {
    expect(resolveYahooSymbolCandidates('XETRA:SAP')).toEqual(['SAP.DE']);
    expect(resolveYahooSymbolCandidates('XETR:SAP')).toEqual(['SAP.DE']);

    const snap = parseYahooStockChart(
      'NASDAQ:AAPL',
      'AAPL',
      {
        chart: {
          result: [
            {
              timestamp: [1796000000, 1796086400],
              meta: { currency: 12345, exchangeName: null, exchangeTimezoneName: 'America/New_York' },
              indicators: {
                quote: [
                  {
                    open: [220, 225],
                    high: [225, 230],
                    low: [218, 224],
                    close: [224, 229],
                    volume: [1000, 1200],
                  },
                ],
              },
            },
          ],
        },
      },
      '2026-12-20T00:00:00.000Z',
    );
    expect(snap).not.toBeNull();
    expect(snap?.currency).toBe('USD');
    expect(snap?.exchangeName).toBe('NASDAQ');

    const db = createSeededTestD1();
    try {
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('stock_chart_v1:NASDAQ:BAD', ?, '2026-12-20T00:00:00.000Z')`,
        )
        .bind(JSON.stringify({ tvSymbol: '', currency: 'USD', latestPrice: null, points: [{ date: '2026-12-01', close: 10 }, { date: '2026-12-02', close: 11 }] }))
        .run();
      expect(await readCachedStockChart(db, 'NASDAQ:BAD', Number.NaN)).toBeNull();

      // Out-of-range finite nowMs (1e20) does not throw RangeError in loadStockChart (RSI Cycle 80)
      const overflowRes = await loadStockChart(db, 'NASDAQ:AAPL', {
        nowMs: 1e20,
        fetchImpl: vi.fn<typeof fetch>(async () => new Response('{}', { status: 503 })),
      });
      expect(overflowRes).toBeNull();

      // Near-zero negative TWD/USD prices never emit "-NT$0.0" or "-0.00" and invalid layout dims return null (RSI Cycle 81)
      expect(formatStockPrice(-0.01, 'TWD')).toBe('NT$0.0');
      expect(formatCompactAxisPrice(-0.001, 'USD')).toBe('0.00');
      expect(
        computeStockRsiGeometry({
          visiblePoints: [
            { date: '2026-12-01', open: 10, high: 11, low: 9, close: 10, volume: 100, ma20: null, rsi14: null },
            { date: '2026-12-02', open: 10, high: 12, low: 10, close: 11, volume: 100, ma20: null, rsi14: null },
          ],
          padLeft: 8,
          padTop: 12,
          plotWidth: Number.NaN,
          priceHeight: 160,
          rsiTop: 190,
          rsiHeight: 60,
          svgWidth: 720,
          range: '1m',
        }),
      ).toBeNull();

      // RSI Cycle 92: reject boolean coercion in Yahoo bars, non-string tvSymbol, and cross-symbol preferredYahooSymbol cache hints
      expect(resolveYahooSymbolCandidates(123 as unknown as string)).toEqual([]);
      expect(await readCachedStockChart(db, 123 as unknown as string)).toBeNull();
      expect(await loadStockChart(db, 123 as unknown as string)).toBeNull();

      const boolBarsSnap = parseYahooStockChart(
        'NASDAQ:AAPL',
        'AAPL',
        {
          chart: {
            result: [
              {
                timestamp: [1796000000, 1796086400],
                meta: { currency: 'USD', exchangeName: 'NASDAQ' },
                indicators: {
                  quote: [{ open: [true, true], high: [true, true], low: [true, true], close: [true, true], volume: [true, true] }],
                },
              },
            ],
          },
        },
        '2026-12-20T00:00:00.000Z',
      );
      expect(boolBarsSnap).toBeNull();

      const requestedUrls: string[] = [];
      await loadStockChart(db, 'NASDAQ:AAPL', {
        forceRefresh: true,
        preloadedCache: {
          tvSymbol: 'NASDAQ:AAPL',
          yahooSymbol: '../evil-injected',
          currency: 'USD',
          exchangeName: 'NASDAQ',
          latestPrice: 200,
          latestPriceDisplay: '$200.00',
          prevClose: 198,
          dailyChangePct: 1,
          dailyChangeDisplay: '+1.00%',
          dailyDirection: 'up',
          latestRsi14: 50,
          points: [
            { date: '2026-12-01', open: 198, high: 199, low: 197, close: 198, volume: 100, rsi14: null, ma20: null },
            { date: '2026-12-02', open: 198, high: 201, low: 198, close: 200, volume: 120, rsi14: null, ma20: null },
          ],
          fetchedAt: '2026-12-01T00:00:00.000Z',
          stale: true,
        },
        fetchImpl: vi.fn<typeof fetch>(async (input) => {
          requestedUrls.push(String(input));
          return new Response('{}', { status: 404 });
        }),
      });
      expect(requestedUrls.some((u) => u.includes('evil-injected'))).toBe(false);
      expect(requestedUrls.some((u) => u.includes('/chart/AAPL?'))).toBe(true);
    } finally {
      db.close();
    }
  });

  it('sets no-store cache headers on /api/stock-chart?refresh=1 manual refresh requests (RSI Cycle 94)', async () => {
    const db = createSeededTestD1();
    const origFetch = globalThis.fetch;
    try {
      const freshIso = new Date().toISOString();
      await db
        .prepare(
          `INSERT OR REPLACE INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES (?, ?, ?)`,
        )
        .bind(
          'stock_chart_v1:NASDAQ:NVDA',
          JSON.stringify({
            tvSymbol: 'NASDAQ:NVDA',
            yahooSymbol: 'NVDA',
            currency: 'USD',
            exchangeName: 'NASDAQ',
            latestPrice: 135,
            latestPriceDisplay: '$135.00',
            prevClose: 130,
            dailyChangePct: 3.85,
            dailyChangeDisplay: '+3.85%',
            dailyDirection: 'up',
            latestRsi14: 58.2,
            points: [
              { date: '2026-12-18', open: 129, high: 131, low: 128, close: 130, volume: 1000, rsi14: null, ma20: null },
              { date: '2026-12-19', open: 131, high: 136, low: 130, close: 135, volume: 1200, rsi14: 58.2, ma20: null },
            ],
            fetchedAt: freshIso,
            stale: false,
          }),
          freshIso,
        )
        .run();

      const locals = { runtime: { env: { DB: db as unknown as D1Database } } } as App.Locals;
      const normalRes = await stockChartGet({
        locals,
        url: new URL('https://roundfolio.net/api/stock-chart?symbol=NASDAQ:NVDA'),
      } as Parameters<typeof stockChartGet>[0]);
      expect(normalRes.status).toBe(200);
      expect(normalRes.headers.get('Cache-Control')).not.toContain('no-store');

      globalThis.fetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 404 }));
      const refreshRes = await stockChartGet({
        locals,
        url: new URL('https://roundfolio.net/api/stock-chart?symbol=NASDAQ:NVDA&refresh=1'),
      } as Parameters<typeof stockChartGet>[0]);
      expect(refreshRes.status).toBe(200);
      expect(refreshRes.headers.get('Cache-Control')).toContain('no-store');
      expect(refreshRes.headers.get('CDN-Cache-Control')).toBe('no-store');

      // RSI Cycle 108: reject traversal/control/surrogate symbols, non-array closes, SMA overflow, and nullish snapshot inputs
      expect(resolveYahooSymbolCandidates('NASDAQ:../evil')).toEqual([]);
      expect(resolveYahooSymbolCandidates('NASDAQ:AA\uD800PL')).toEqual([]);
      expect(resolveYahooSymbolCandidates('NASDAQ:AA?x=1')).toEqual([]);
      expect(resolveYahooSymbolCandidates('BAD EX:AAPL')).toEqual([]);
      expect(computeWilderRsi(null as unknown as number[])).toEqual([]);
      expect(computeSma(null as unknown as number[])).toEqual([]);
      expect(computeSma([1e308, 1e308], 2)).toEqual([null, null]);
      expect(parseYahooStockChart(null as unknown as string, 'AAPL', {}, freshIso)).toBeNull();
      expect(parseYahooStockChart('NASDAQ:AAPL', 'AAPL', { chart: { result: 'bad' } }, freshIso)).toBeNull();
      expect(computeSnapshotRangeExtremes(null as unknown as Parameters<typeof computeSnapshotRangeExtremes>[0])).toEqual({
        high52wDisplay: '--',
        low52wDisplay: '--',
      });
      expect((await readCachedStockCharts(db, null as unknown as string[])).size).toBe(0);
    } finally {
      globalThis.fetch = origFetch;
      db.close();
    }
  });
});
