import { describe, expect, it, vi } from 'vitest';
import { createSeededTestD1, LocalSqliteD1 } from '../src/lib/local-sqlite-d1.js';
import {
  loadMarketPulse,
  MARKET_PULSE_SPECS,
  parseNaverResponse,
  parseYahooChartResponse,
  readCachedMarketPulse,
} from '../src/lib/market-pulse.js';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Market Pulse service (Yahoo primary, Naver fallback, D1 cache)', () => {
  it('parses Yahoo Finance chart payloads accurately including US 10Y bp and flat normalization', () => {
    const fallbackIso = '2026-12-02T00:00:00.000Z';
    const [spSpec, kospiSpec, fxSpec, bondSpec] = MARKET_PULSE_SPECS;

    const sp = parseYahooChartResponse(
      spSpec!,
      {
        chart: {
          result: [
            {
              meta: {
                regularMarketPrice: 7404.2,
                chartPreviousClose: 7344.73,
                regularMarketTime: 1796161835,
              },
            },
          ],
        },
      },
      fallbackIso,
    );
    expect(sp).toMatchObject({
      id: 'sp500',
      label: 'S&P 500',
      valueDisplay: '7,404.20',
      changeDisplay: '+0.81%',
      direction: 'up',
      source: 'yahoo',
    });

    const kospi = parseYahooChartResponse(
      kospiSpec!,
      {
        chart: {
          result: [
            {
              meta: {
                regularMarketPrice: 5221.15,
                chartPreviousClose: 5221.17,
                regularMarketTime: 1796123140,
              },
            },
          ],
        },
      },
      fallbackIso,
    );
    // Tiny -0.00038% rounds to 0.00% -> must normalize to flat '0.00%' (never '-0.00%')
    expect(kospi).toMatchObject({
      id: 'kospi',
      changeDisplay: '0.00%',
      direction: 'flat',
    });

    const fx = parseYahooChartResponse(
      fxSpec!,
      {
        chart: {
          result: [
            {
              meta: {
                regularMarketPrice: 1327.26,
                chartPreviousClose: 1332.5,
                regularMarketTime: 1796169422,
              },
            },
          ],
        },
      },
      fallbackIso,
    );
    expect(fx).toMatchObject({
      id: 'usdkrw',
      label: '원/달러',
      valueDisplay: '1,327.3',
      changeDisplay: '-0.39%',
      direction: 'down',
    });

    const bond = parseYahooChartResponse(
      bondSpec!,
      {
        chart: {
          result: [
            {
              meta: {
                regularMarketPrice: 5.054,
                chartPreviousClose: 4.923,
                regularMarketTime: 1796155195,
              },
            },
          ],
        },
      },
      fallbackIso,
    );
    expect(bond).toMatchObject({
      id: 'us10y',
      label: '미 10년물',
      valueDisplay: '5.05%',
      changeDisplay: '+13bp',
      direction: 'up',
    });
  });

  it('parses Naver Finance fallback responses with direction sign enforcement', () => {
    const fallbackIso = '2026-12-02T00:00:00.000Z';
    const [spSpec, kospiSpec, fxSpec, bondSpec] = MARKET_PULSE_SPECS;

    const sp = parseNaverResponse(
      spSpec!,
      {
        closePrice: '7,404.20',
        compareToPreviousClosePrice: '59.47',
        fluctuationsRatio: '0.81',
        compareToPreviousPrice: { code: '2' },
        localTradedAt: '2026-12-01T16:50:35-05:00',
      },
      fallbackIso,
    );
    expect(sp).toMatchObject({
      id: 'sp500',
      valueDisplay: '7,404.20',
      changeDisplay: '+0.81%',
      direction: 'up',
      source: 'naver',
    });

    const fx = parseNaverResponse(
      fxSpec!,
      {
        result: {
          closePrice: '1,328.00',
          fluctuations: '1.50',
          fluctuationsRatio: '0.11',
          fluctuationsType: { code: '5' },
          localTradedAt: '2026-12-02T08:56:56+09:00',
        },
      },
      fallbackIso,
    );
    expect(fx).toMatchObject({
      id: 'usdkrw',
      valueDisplay: '1,328.0',
      changeDisplay: '-0.11%',
      direction: 'down',
      source: 'naver',
    });

    const bond = parseNaverResponse(
      bondSpec!,
      {
        result: {
          closePrice: '5.0640',
          fluctuations: '0.0300',
          fluctuationsRatio: '0.60',
          fluctuationsType: { code: '5' },
          localTradedAt: '2026-12-01T18:49:59-05:00',
        },
      },
      fallbackIso,
    );
    expect(bond).toMatchObject({
      id: 'us10y',
      valueDisplay: '5.06%',
      changeDisplay: '-3bp',
      direction: 'down',
      source: 'naver',
    });

    const kospiFlat = parseNaverResponse(
      kospiSpec!,
      {
        closePrice: '5,284.58',
        compareToPreviousClosePrice: '0.00',
        fluctuationsRatio: '0.00',
        compareToPreviousPrice: { code: '3' },
      },
      fallbackIso,
    );
    expect(kospiFlat).toMatchObject({
      id: 'kospi',
      changeDisplay: '0.00%',
      direction: 'flat',
    });
  });

  it('persists snapshots in D1, serves cached quotes within TTL, and falls back to Naver & stale D1 on outages', async () => {
    const db = createSeededTestD1();
    try {
      const fetchMock = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        // Simulate Yahoo failing for KOSPI (so Naver fallback must take over)
        if (url.includes('finance.yahoo.com') && url.includes('%5EKS11')) {
          return makeJsonResponse({ error: 'rate limited' }, 429);
        }
        if (url.includes('finance.yahoo.com') && url.includes('%5EGSPC')) {
          return makeJsonResponse({
            chart: { result: [{ meta: { regularMarketPrice: 7404.2, chartPreviousClose: 7344.73, regularMarketTime: 1796161835 } }] },
          });
        }
        if (url.includes('finance.yahoo.com') && url.includes('KRW%3DX')) {
          return makeJsonResponse({
            chart: { result: [{ meta: { regularMarketPrice: 1327.2, chartPreviousClose: 1325.4, regularMarketTime: 1796169422 } }] },
          });
        }
        if (url.includes('finance.yahoo.com') && url.includes('%5ETNX')) {
          return makeJsonResponse({
            chart: { result: [{ meta: { regularMarketPrice: 5.054, chartPreviousClose: 4.923, regularMarketTime: 1796155195 } }] },
          });
        }
        if (url.includes('stock.naver.com') && url.includes('KOSPI')) {
          return makeJsonResponse({
            closePrice: '5,284.58',
            compareToPreviousClosePrice: '63.41',
            fluctuationsRatio: '1.21',
            compareToPreviousPrice: { code: '2' },
            localTradedAt: '2026-12-01T15:30:00+09:00',
          });
        }
        return makeJsonResponse({}, 500);
      });

      const t0 = Date.parse('2026-12-02T00:00:00.000Z');
      const live = await loadMarketPulse(db, { fetchFn: fetchMock, nowMs: t0 });
      expect(live.stale).toBe(false);
      expect(live.items).toHaveLength(4);
      expect(live.items.find((i) => i.id === 'kospi')?.source).toBe('naver');
      expect(live.items.find((i) => i.id === 'sp500')?.source).toBe('yahoo');

      // Verify D1 cache row was persisted
      const saved = await readCachedMarketPulse(db);
      expect(saved?.items).toHaveLength(4);

      // Within 3-minute TTL -> zero upstream fetch calls
      fetchMock.mockClear();
      const cachedHit = await loadMarketPulse(db, {
        fetchFn: fetchMock,
        nowMs: t0 + 60_000,
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(cachedHit.stale).toBe(false);
      expect(cachedHit.items).toHaveLength(4);

      // After TTL expires, if ALL upstreams fail -> returns stale D1 snapshot cleanly
      const failingFetch = vi.fn<typeof fetch>(async () => makeJsonResponse({}, 503));
      const staleFallback = await loadMarketPulse(db, {
        fetchFn: failingFetch,
        nowMs: t0 + 10 * 60_000,
      });
      expect(staleFallback.stale).toBe(true);
      expect(staleFallback.items).toHaveLength(4);
      expect(staleFallback.items[0]?.id).toBe('sp500');
    } finally {
      db.close();
    }
  });

  it('handles unmigrated DB gracefully and returns empty list when both D1 and upstreams are unavailable', async () => {
    const emptyDb = new LocalSqliteD1(':memory:');
    try {
      const failingFetch = vi.fn<typeof fetch>(async () => {
        throw new Error('network down');
      });
      const res = await loadMarketPulse(emptyDb, { fetchFn: failingFetch });
      expect(res.items).toEqual([]);
      expect(res.stale).toBe(true);
    } finally {
      emptyDb.close();
    }
  });
});
