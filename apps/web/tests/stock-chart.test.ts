import { describe, expect, it, vi } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  computeSma,
  computeWilderRsi,
  formatStockPrice,
  loadStockChart,
  parseYahooStockChart,
  readCachedStockChart,
  resolveYahooSymbolCandidates,
} from '../src/lib/stock-chart.js';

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
});
