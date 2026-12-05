import { describe, expect, it, vi } from 'vitest';
import { createSeededTestD1, LocalSqliteD1 } from '../src/lib/local-sqlite-d1.js';
import {
  loadMarketPulse,
  MARKET_PULSE_SPECS,
  parseNaverResponse,
  parseYahooChartResponse,
  readCachedMarketPulse,
  type MarketPulseId,
} from '../src/lib/market-pulse.js';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function specById(id: MarketPulseId) {
  const spec = MARKET_PULSE_SPECS.find((s) => s.id === id);
  if (!spec) throw new Error(`Missing spec: ${id}`);
  return spec;
}

describe('Market Pulse service (Yahoo primary, Naver fallback, D1 cache, 10 global indicators)', () => {
  it('defines 10 indicators in display order including DXY and BTC', () => {
    expect(MARKET_PULSE_SPECS.map((spec) => spec.id)).toEqual([
      'sp500',
      'nasdaq',
      'kospi',
      'usdkrw',
      'us10y',
      'dxy',
      'wti',
      'gold',
      'btc',
      'vix',
    ]);
  });

  it('parses Yahoo Finance chart payloads accurately including US 10Y bp, DXY, USD commodities, BTC integer USD, VIX, and flat normalization', () => {
    const fallbackIso = '2026-12-02T00:00:00.000Z';

    const sp = parseYahooChartResponse(
      specById('sp500'),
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
      specById('kospi'),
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
      specById('usdkrw'),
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
      specById('us10y'),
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

    const wti = parseYahooChartResponse(
      specById('wti'),
      {
        chart: {
          result: [
            {
              meta: {
                regularMarketPrice: 86.85,
                chartPreviousClose: 86.99,
                regularMarketTime: 1796161835,
              },
            },
          ],
        },
      },
      fallbackIso,
    );
    expect(wti).toMatchObject({
      id: 'wti',
      label: 'WTI 유가',
      valueDisplay: '$86.85',
      changeDisplay: '-0.16%',
      direction: 'down',
    });

    const gold = parseYahooChartResponse(
      specById('gold'),
      {
        chart: {
          result: [
            {
              meta: {
                regularMarketPrice: 3692.7,
                chartPreviousClose: 3679.5,
                regularMarketTime: 1796161835,
              },
            },
          ],
        },
      },
      fallbackIso,
    );
    expect(gold).toMatchObject({
      id: 'gold',
      label: '금',
      valueDisplay: '$3,692.7',
      changeDisplay: '+0.36%',
      direction: 'up',
    });

    const dxy = parseYahooChartResponse(
      specById('dxy'),
      {
        chart: {
          result: [
            {
              meta: {
                regularMarketPrice: 104.945,
                chartPreviousClose: 104.898,
                regularMarketTime: 1796421599,
              },
            },
          ],
        },
      },
      fallbackIso,
    );
    expect(dxy).toMatchObject({
      id: 'dxy',
      label: '달러인덱스',
      valueDisplay: '104.95',
      changeDisplay: '+0.04%',
      direction: 'up',
      source: 'yahoo',
    });

    const btc = parseYahooChartResponse(
      specById('btc'),
      {
        chart: {
          result: [
            {
              meta: {
                regularMarketPrice: 44970.46,
                chartPreviousClose: 45419.41,
                regularMarketTime: 1796455635,
              },
            },
          ],
        },
      },
      fallbackIso,
    );
    expect(btc).toMatchObject({
      id: 'btc',
      label: '비트코인',
      valueDisplay: '$44,970',
      changeDisplay: '-0.99%',
      direction: 'down',
      source: 'yahoo',
    });

    const vix = parseYahooChartResponse(
      specById('vix'),
      {
        chart: {
          result: [
            {
              meta: {
                regularMarketPrice: 18.38,
                chartPreviousClose: 19.26,
                regularMarketTime: 1796161835,
              },
            },
          ],
        },
      },
      fallbackIso,
    );
    expect(vix).toMatchObject({
      id: 'vix',
      label: 'VIX',
      valueDisplay: '18.38',
      changeDisplay: '-4.57%',
      direction: 'down',
    });
  });

  it('parses Naver Finance fallback responses with direction sign enforcement', () => {
    const fallbackIso = '2026-12-02T00:00:00.000Z';

    const sp = parseNaverResponse(
      specById('sp500'),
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
      specById('usdkrw'),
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
      specById('us10y'),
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

    const dxyNaver = parseNaverResponse(
      specById('dxy'),
      {
        result: {
          closePrice: '104.90',
          fluctuations: '-0.14',
          fluctuationsRatio: '-0.13',
          fluctuationsType: { code: '5' },
          localTradedAt: '2026-12-04T18:10:00-05:00',
        },
      },
      fallbackIso,
    );
    expect(dxyNaver).toMatchObject({
      id: 'dxy',
      label: '달러인덱스',
      valueDisplay: '104.90',
      changeDisplay: '-0.13%',
      direction: 'down',
      source: 'naver',
    });

    const kospiFlat = parseNaverResponse(
      specById('kospi'),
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

  it('persists 10-indicator snapshots in D1, serves cached quotes within TTL, and falls back to Naver & stale D1 on outages', async () => {
    const db = createSeededTestD1();
    try {
      const yahooPrices: Record<string, { price: number; prev: number }> = {
        '%5EGSPC': { price: 7404.2, prev: 7344.73 },
        '%5EIXIC': { price: 24689.01, prev: 24800.05 },
        'KRW%3DX': { price: 1327.2, prev: 1325.4 },
        '%5ETNX': { price: 5.054, prev: 4.923 },
        'DX-Y.NYB': { price: 104.945, prev: 104.898 },
        'CL%3DF': { price: 86.85, prev: 86.99 },
        'GC%3DF': { price: 3692.7, prev: 3679.5 },
        'BTC-USD': { price: 44970.46, prev: 45419.41 },
        '%5EVIX': { price: 18.38, prev: 19.26 },
      };

      const fetchMock = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        // Simulate Yahoo failing for KOSPI (so Naver fallback must take over)
        if (url.includes('finance.yahoo.com') && url.includes('%5EKS11')) {
          return makeJsonResponse({ error: 'rate limited' }, 429);
        }
        if (url.includes('finance.yahoo.com')) {
          for (const [token, vals] of Object.entries(yahooPrices)) {
            if (url.includes(token)) {
              return makeJsonResponse({
                chart: {
                  result: [
                    {
                      meta: {
                        regularMarketPrice: vals.price,
                        chartPreviousClose: vals.prev,
                        regularMarketTime: 1796161835,
                      },
                    },
                  ],
                },
              });
            }
          }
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
      expect(live.items).toHaveLength(10);
      expect(live.items.find((i) => i.id === 'kospi')?.source).toBe('naver');
      expect(live.items.find((i) => i.id === 'sp500')?.source).toBe('yahoo');
      expect(live.items.find((i) => i.id === 'dxy')?.valueDisplay).toBe('104.95');
      expect(live.items.find((i) => i.id === 'wti')?.valueDisplay).toBe('$86.85');
      expect(live.items.find((i) => i.id === 'gold')?.valueDisplay).toBe('$3,692.7');
      expect(live.items.find((i) => i.id === 'btc')?.valueDisplay).toBe('$44,970');
      expect(live.items.find((i) => i.id === 'vix')?.valueDisplay).toBe('18.38');

      // Verify D1 cache row was persisted
      const saved = await readCachedMarketPulse(db);
      expect(saved?.items).toHaveLength(10);

      // Within 3-minute TTL -> zero upstream fetch calls
      fetchMock.mockClear();
      const cachedHit = await loadMarketPulse(db, {
        fetchFn: fetchMock,
        nowMs: t0 + 60_000,
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(cachedHit.stale).toBe(false);
      expect(cachedHit.items).toHaveLength(10);

      // After TTL expires, if ALL upstreams fail -> returns stale D1 snapshot cleanly
      const failingFetch = vi.fn<typeof fetch>(async () => makeJsonResponse({}, 503));
      const staleFallback = await loadMarketPulse(db, {
        fetchFn: failingFetch,
        nowMs: t0 + 10 * 60_000,
      });
      expect(staleFallback.stale).toBe(true);
      expect(staleFallback.items).toHaveLength(10);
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
