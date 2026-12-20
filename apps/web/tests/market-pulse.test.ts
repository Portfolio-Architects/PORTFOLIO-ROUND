import { describe, expect, it, vi } from 'vitest';
import { createSeededTestD1, LocalSqliteD1 } from '../src/lib/local-sqlite-d1.js';
import {
  buildMarketPulseItem,
  loadMarketPulse,
  MARKET_PULSE_SPECS,
  parseNaverResponse,
  parseYahooChartResponse,
  readCachedMarketPulse,
  type MarketPulseId,
} from '../src/lib/market-pulse.js';
import { GET as marketPulseGet } from '../src/pages/api/market-pulse.js';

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

  it('serves stale D1 snapshot immediately while refreshing in background via ctx.waitUntil', async () => {
    const db = createSeededTestD1();
    try {
      const makeYahooFetch = (sp500Price: number) =>
        vi.fn<typeof fetch>(async (input) => {
          const url = String(input);
          const price = url.includes('%5EGSPC') ? sp500Price : 100;
          return makeJsonResponse({
            chart: {
              result: [
                {
                  meta: {
                    regularMarketPrice: price,
                    chartPreviousClose: 99,
                    regularMarketTime: 1796161835,
                  },
                },
              ],
            },
          });
        });

      const t0 = Date.parse('2026-12-02T00:00:00.000Z');
      const seed = await loadMarketPulse(db, { fetchFn: makeYahooFetch(7400), nowMs: t0 });
      expect(seed.stale).toBe(false);
      expect(seed.items).toHaveLength(10);

      // 10 minutes later (past 3-min TTL, within 60-min SWR window):
      // request must return cached snapshot immediately without awaiting slow upstream
      let releaseUpstream!: () => void;
      const upstreamGate = new Promise<void>((resolve) => {
        releaseUpstream = resolve;
      });
      const slowFetch = vi.fn<typeof fetch>(async (input) => {
        await upstreamGate;
        return makeYahooFetch(7550)(input);
      });
      const pendingBg: Promise<unknown>[] = [];
      const mockCtx = {
        waitUntil: (promise: Promise<unknown>) => {
          pendingBg.push(promise);
        },
      } as unknown as ExecutionContext;

      const swrRes = await loadMarketPulse(db, {
        fetchFn: slowFetch,
        nowMs: t0 + 10 * 60_000,
        ctx: mockCtx,
      });

      expect(swrRes.stale).toBe(true);
      expect(swrRes.items.find((i) => i.id === 'sp500')?.value).toBe(7400);
      expect(pendingBg).toHaveLength(1);

      // Complete background refresh and verify D1 cache now serves the updated value
      releaseUpstream();
      await Promise.all(pendingBg);

      const freshHit = await loadMarketPulse(db, {
        fetchFn: vi.fn<typeof fetch>(async () => makeJsonResponse({}, 500)),
        nowMs: t0 + 11 * 60_000,
      });
      expect(freshHit.stale).toBe(false);
      expect(freshHit.items.find((i) => i.id === 'sp500')?.value).toBe(7550);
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

  it('rejects zero/negative non-yield prices, overflow timestamps, and Naver -100% division-by-zero cleanly (RSI Cycle 24)', () => {
    const fallbackIso = '2026-12-20T00:00:00.000Z';

    // Outage zero price on non-yield index rejected
    expect(
      parseYahooChartResponse(
        specById('sp500'),
        { chart: { result: [{ meta: { regularMarketPrice: 0, chartPreviousClose: 7000 } }] } },
        fallbackIso,
      ),
    ).toBeNull();

    // Millisecond / overflow regularMarketTime falls back cleanly instead of throwing RangeError
    const overflowTime = parseYahooChartResponse(
      specById('sp500'),
      {
        chart: {
          result: [
            {
              meta: {
                regularMarketPrice: 7100,
                chartPreviousClose: 7000,
                regularMarketTime: 1e16,
              },
            },
          ],
        },
      },
      fallbackIso,
    );
    expect(overflowTime).not.toBeNull();
    expect(overflowTime?.asOf).toBe(fallbackIso);

    // Naver -100% fluctuationsRatio without rawChange must not divide by zero into Infinity
    expect(
      parseNaverResponse(
        specById('kospi'),
        {
          closePrice: '2500',
          fluctuationsRatio: '100',
          fluctuationsType: { code: '5' },
        },
        fallbackIso,
      ),
    ).toBeNull();
  });

  it('normalizes non-finite buildMarketPulseItem inputs, cancels !ok bodies, and rejects future-dated cache skew (RSI Cycle 46)', async () => {
    const safeItem = buildMarketPulseItem({
      spec: specById('sp500'),
      value: Number.NaN,
      change: Number.POSITIVE_INFINITY,
      changePct: Number.NaN,
      asOf: '2026-12-20T00:00:00.000Z',
      source: 'yahoo',
    });
    expect(safeItem.valueDisplay).toBe('0.00');
    expect(safeItem.changeDisplay).toBe('0.00%');
    expect(safeItem.direction).toBe('flat');

    const db = createSeededTestD1();
    try {
      const futureMs = Date.parse('2026-12-25T00:00:00.000Z');
      const nowMs = Date.parse('2026-12-20T00:00:00.000Z');
      const okFetch = vi.fn<typeof fetch>(async () =>
        makeJsonResponse({
          chart: {
            result: [{ meta: { regularMarketPrice: 100, chartPreviousClose: 99, regularMarketTime: 1796161835 } }],
          },
        }),
      );
      await loadMarketPulse(db, { fetchFn: okFetch, nowMs: futureMs });

      let cancelledCount = 0;
      const failingFetch = vi.fn<typeof fetch>(async () => {
        const res = makeJsonResponse({ error: 'rate limited' }, 429);
        const orig = res.body!.cancel.bind(res.body);
        res.body!.cancel = (reason?: unknown) => {
          cancelledCount += 1;
          return orig(reason);
        };
        return res;
      });
      // Because cached fetchedAt is in the future relative to nowMs, it must NOT be treated as fresh
      const refreshed = await loadMarketPulse(db, { fetchFn: failingFetch, nowMs });
      expect(failingFetch).toHaveBeenCalled();
      expect(cancelledCount).toBeGreaterThan(0);
      expect(refreshed.stale).toBe(true);
    } finally {
      db.close();
    }
  });

  it('returns 503 no-store JSON from /api/market-pulse when an unexpected runtime error occurs (RSI Cycle 47)', async () => {
    const badLocals = {
      runtime: {
        get ctx() {
          throw new Error('runtime ctx broken');
        },
        env: {},
      },
    } as unknown as App.Locals;
    const res = await marketPulseGet({ locals: badLocals } as Parameters<typeof marketPulseGet>[0]);
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(res.headers.get('CDN-Cache-Control')).toBe('no-store');
  });

  it('fixes negative USD/zero-yield formatting, Naver zero-yield parsing, bounded response reads, and NaN clock/TTL guards (RSI Cycle 58)', async () => {
    const negWti = buildMarketPulseItem({
      spec: specById('wti'),
      value: -5.25,
      change: -1,
      changePct: -10,
      asOf: '2026-12-20T00:00:00.000Z',
      source: 'yahoo',
    });
    expect(negWti.valueDisplay).toBe('-$5.25');

    const tinyNegYield = buildMarketPulseItem({
      spec: specById('us10y'),
      value: -0.001,
      change: 0,
      changePct: 0,
      asOf: '2026-12-20T00:00:00.000Z',
      source: 'yahoo',
    });
    expect(tinyNegYield.valueDisplay).toBe('0.00%');

    const naverZeroYield = parseNaverResponse(
      specById('us10y'),
      {
        result: {
          closePrice: '0.00',
          fluctuations: '0.00',
          fluctuationsRatio: '0.00',
          fluctuationsType: { code: '3' },
        },
      },
      '2026-12-20T00:00:00.000Z',
    );
    expect(naverZeroYield).not.toBeNull();
    expect(naverZeroYield!.valueDisplay).toBe('0.00%');

    // Oversized Content-Length > 512 KiB is rejected without buffering, and NaN nowMs/ttlMs never throw
    let cancelled = 0;
    const hugeFetch = vi.fn<typeof fetch>(async () => {
      const res = new Response('{"chart":{}}', {
        status: 200,
        headers: { 'Content-Length': String(2 * 1024 * 1024) },
      });
      const orig = res.body!.cancel.bind(res.body);
      res.body!.cancel = (reason?: unknown) => {
        cancelled += 1;
        return orig(reason);
      };
      return res;
    });
    const snap = await loadMarketPulse(null, {
      fetchFn: hugeFetch,
      nowMs: Number.NaN,
      ttlMs: Number.NaN,
    });
    expect(snap.items).toEqual([]);
    expect(snap.stale).toBe(true);
    expect(cancelled).toBeGreaterThan(0);
  });

  it('bounds far-future Naver localTradedAt and rejects cached market pulse rows with invalid direction/change (RSI Cycle 73)', async () => {
    const fallbackIso = '2026-12-20T00:00:00.000Z';
    const farFuture = parseNaverResponse(
      specById('kospi'),
      {
        closePrice: '5,200.00',
        compareToPreviousClosePrice: '10.00',
        fluctuationsRatio: '0.20',
        compareToPreviousPrice: { code: '2' },
        localTradedAt: '2500-01-01T00:00:00Z',
      },
      fallbackIso,
    );
    expect(farFuture?.asOf).toBe(fallbackIso);

    const db = createSeededTestD1();
    try {
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('default', ?, '2026-12-20T00:00:00.000Z')
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json`,
        )
        .bind(
          JSON.stringify({
            items: [
              {
                id: 'sp500',
                label: 'S&P 500',
                value: 7000,
                change: null,
                changePct: 0.5,
                valueDisplay: '7,000.00',
                changeDisplay: '+0.50%',
                direction: 'sideways',
              },
            ],
            fetchedAt: fallbackIso,
          }),
        )
        .run();
      expect(await readCachedMarketPulse(db)).toBeNull();
    } finally {
      db.close();
    }

    // Out-of-range finite nowMs (1e20) falls back to Date.now() instead of throwing RangeError (RSI Cycle 80)
    const overflowNow = await loadMarketPulse(null, {
      fetchFn: vi.fn<typeof fetch>(async () => new Response('{}', { status: 503 })),
      nowMs: 1e20,
    });
    expect(overflowNow.stale).toBe(true);
    expect(Number.isFinite(Date.parse(overflowNow.fetchedAt))).toBe(true);

    // RSI Cycle 92: normalize -0 changePct and reject array/primitive payloads in parseNaverResponse
    const nearZero = buildMarketPulseItem({
      spec: specById('sp500'),
      value: 7000,
      change: -0.01,
      changePct: -0.001,
      asOf: fallbackIso,
      source: 'yahoo',
    });
    expect(Object.is(nearZero.changePct, 0)).toBe(true);
    expect(parseNaverResponse(specById('kospi'), ['not-an-object'], fallbackIso)).toBeNull();
    expect(parseNaverResponse(specById('dxy'), { result: ['not-an-object'] }, fallbackIso)).toBeNull();

    // RSI Cycle 108: near-zero negative values never emit "-0.0", "-0.00", or "-$0.00";
    // -0 change & Naver direction code 5 with 0.00 normalize cleanly; non-array Yahoo chart.result returns null
    const tinyNegKrw = buildMarketPulseItem({
      spec: specById('usdkrw'),
      value: -0.01,
      change: -0,
      changePct: -0,
      asOf: fallbackIso,
      source: 'yahoo',
    });
    expect(tinyNegKrw.valueDisplay).toBe('0.0');
    expect(Object.is(tinyNegKrw.change, 0)).toBe(true);

    const tinyNegUsd = buildMarketPulseItem({
      spec: specById('wti'),
      value: -0.001,
      change: 0,
      changePct: 0,
      asOf: fallbackIso,
      source: 'yahoo',
    });
    expect(tinyNegUsd.valueDisplay).toBe('$0.00');

    const tinyNegPts = buildMarketPulseItem({
      spec: specById('sp500'),
      value: -0.001,
      change: 0,
      changePct: 0,
      asOf: fallbackIso,
      source: 'yahoo',
    });
    expect(tinyNegPts.valueDisplay).toBe('0.00');

    const naverZeroDown = parseNaverResponse(
      specById('kospi'),
      {
        closePrice: '2,500.00',
        compareToPreviousClosePrice: '0.00',
        fluctuationsRatio: '0.00',
        compareToPreviousPrice: { code: '5' },
      },
      fallbackIso,
    );
    expect(naverZeroDown).not.toBeNull();
    expect(Object.is(naverZeroDown!.change, 0)).toBe(true);
    expect(Object.is(naverZeroDown!.changePct, 0)).toBe(true);

    expect(
      parseYahooChartResponse(
        specById('sp500'),
        { chart: { result: { '0': { meta: { regularMarketPrice: 5000, previousClose: 4990 } } } } },
        fallbackIso,
      ),
    ).toBeNull();
  });
});
