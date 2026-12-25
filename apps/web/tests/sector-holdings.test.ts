import { describe, expect, it, vi } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { fetchListedCompanyDetail } from '../src/lib/queries/details.js';
import {
  BUBBLE_LENS_CX,
  BUBBLE_LENS_CY,
  BUBBLE_LENS_INNER_RADIUS,
  computeCircularBubbleLayout,
} from '../src/lib/sector-bubble-layout.js';
import { SECTOR_FLOW_SPECS } from '../src/lib/sector-flow-shared.js';
import {
  finalizeSectorHoldingsSnapshot,
  findCuratedSectorHoldingByTicker,
  getSectorHoldingSpecs,
  sanitizeHoldingPe,
  SECTOR_HOLDINGS_BY_SECTOR,
} from '../src/lib/sector-holdings-catalog.js';
import {
  buildRankedHoldingRows,
  computeHoldingMarketCapWeight,
  findHoldingFlowExtremes,
  findHoldingPeExtremes,
  formatBubbleHoldingLabel,
  formatMarketCapDisplay,
  formatMarketCapKrw,
  formatMarketCapUsd,
  normalizeSectorTicker,
  resolveHoldingBubbleTone,
} from '../src/lib/sector-holdings-shared.js';
import {
  fetchYahooHoldingQuoteBatch,
  isValidSectorHoldingsSnapshot,
  loadSectorHoldings,
  parseYahooHoldingChart,
  parseYahooHoldingQuoteBatch,
  readCachedSectorHoldings,
  SECTOR_HOLDINGS_CACHE_TTL_MS,
  SECTOR_HOLDINGS_STALE_SERVE_MAX_MS,
} from '../src/lib/sector-holdings.js';
import * as sectorHoldingsYahoo from '../src/lib/sector-holdings-yahoo.js';
import { GET as sectorHoldingsGet } from '../src/pages/api/sector-holdings.js';
import { GET as stockChartGet } from '../src/pages/api/stock-chart.js';

function buildStockChartPayload(params: {
  baseClose: number;
  latestClose: number;
  prev1Close: number;
  prev5Close: number;
  prev20Close: number;
  baseVol?: number;
  latestVol?: number;
  totalBars?: number;
}) {
  const n = params.totalBars ?? 30;
  const timestamps: number[] = [];
  const closes: number[] = [];
  const volumes: number[] = [];
  const baseVol = params.baseVol ?? 10_000_000;
  const latestVol = params.latestVol ?? 12_000_000;

  for (let i = 0; i < n; i += 1) {
    timestamps.push(1790000000 + i * 86400);
    closes.push(params.baseClose);
    volumes.push(baseVol);
  }
  if (n >= 21) closes[n - 21] = params.prev20Close;
  if (n >= 6) closes[n - 6] = params.prev5Close;
  if (n >= 2) closes[n - 2] = params.prev1Close;
  closes[n - 1] = params.latestClose;
  volumes[n - 1] = latestVol;

  return {
    chart: {
      result: [
        {
          timestamp: timestamps,
          meta: {
            regularMarketPrice: params.latestClose,
            regularMarketVolume: latestVol,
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

describe('Sector representative holdings catalog, bubble layout, D1 cache, and API', () => {
  it('curates 8-9 mutually exclusive representative US stocks for every SPDR sector with valid symbols and zero overlaps', () => {
    const seenTickers = new Set<string>();
    const seenYahooSymbols = new Set<string>();

    expect(Object.keys(SECTOR_HOLDINGS_BY_SECTOR).sort()).toEqual(
      SECTOR_FLOW_SPECS.map((s) => s.ticker).sort(),
    );

    for (const sector of SECTOR_FLOW_SPECS) {
      const specs = getSectorHoldingSpecs(sector.ticker);
      expect(specs.length, `${sector.ticker} count`).toBeGreaterThanOrEqual(8);
      expect(specs.length, `${sector.ticker} count`).toBeLessThanOrEqual(9);

      for (const spec of specs) {
        expect(seenTickers.has(spec.ticker), `Duplicate ticker ${spec.ticker}`).toBe(false);
        expect(seenYahooSymbols.has(spec.yahooSymbol), `Duplicate yahoo ${spec.yahooSymbol}`).toBe(
          false,
        );
        seenTickers.add(spec.ticker);
        seenYahooSymbols.add(spec.yahooSymbol);

        expect(spec.sectorTicker).toBe(sector.ticker);
        expect(spec.sectorCode).toBe(sector.sectorCode);
        expect(spec.tvSymbol).toMatch(/^(NASDAQ|NYSE):[A-Z0-9.]+$/);
        expect(spec.label.trim().length).toBeGreaterThan(0);
        expect(spec.shortLabel.trim().length).toBeGreaterThan(0);
        expect(spec.nameEn.trim().length).toBeGreaterThan(0);
        expect(spec.approxMarketCapB).toBeGreaterThan(0);
      }
    }

    // Class-share normalization (BRK.B <-> BRK-B)
    expect(findCuratedSectorHoldingByTicker('brk-b')?.ticker).toBe('BRK.B');
    expect(findCuratedSectorHoldingByTicker('BRK.B')?.yahooSymbol).toBe('BRK-B');
    expect(findCuratedSectorHoldingByTicker('nvda')?.tvSymbol).toBe('NASDAQ:NVDA');
    expect(findCuratedSectorHoldingByTicker('NONEXISTENT')).toBeNull();
    expect(normalizeSectorTicker(' xlk ')).toBe('XLK');
    expect(normalizeSectorTicker('SPY')).toBeNull();
  });

  it('packs all 9 sectors constituent bubbles strictly inside the circular lens with zero overlaps in both flow and PER modes', () => {
    for (const sector of SECTOR_FLOW_SPECS) {
      const specs = getSectorHoldingSpecs(sector.ticker);
      const inputs = specs.map((spec) => ({
        id: spec.ticker,
        weight: computeHoldingMarketCapWeight(spec.approxMarketCapB * 1e9, spec.approxMarketCapB),
      }));

      for (const modeOpts of [
        { name: 'flow', opts: { minR: 31, maxR: 54 } },
        { name: 'per', opts: { minR: 33, maxR: 54 } },
      ]) {
        const nodesA = computeCircularBubbleLayout(inputs, modeOpts.opts);
        const nodesB = computeCircularBubbleLayout(inputs, modeOpts.opts);
        expect(nodesA).toEqual(nodesB);
        expect(nodesA).toHaveLength(specs.length);

        for (const node of nodesA) {
          const dist = Math.hypot(node.x - BUBBLE_LENS_CX, node.y - BUBBLE_LENS_CY);
          expect(
            dist + node.r,
            `${sector.ticker} (${modeOpts.name}) ${node.id} exceeded circular lens`,
          ).toBeLessThanOrEqual(BUBBLE_LENS_INNER_RADIUS + 0.5);
          expect(node.r).toBeGreaterThanOrEqual(24);
        }

        for (let i = 0; i < nodesA.length; i += 1) {
          for (let j = i + 1; j < nodesA.length; j += 1) {
            const a = nodesA[i]!;
            const b = nodesA[j]!;
            expect(
              Math.hypot(a.x - b.x, a.y - b.y),
              `${sector.ticker} (${modeOpts.name}) overlap ${a.id}/${b.id}`,
            ).toBeGreaterThanOrEqual(a.r + b.r + 1.5);
          }
        }
      }
    }

    // Mega-cap leader gets strictly larger bubble than smaller peer inside XLK
    const xlkSpecs = getSectorHoldingSpecs('XLK');
    const xlkNodes = computeCircularBubbleLayout(
      xlkSpecs.map((s) => ({
        id: s.ticker,
        weight: computeHoldingMarketCapWeight(s.approxMarketCapB * 1e9, s.approxMarketCapB),
      })),
      { minR: 31, maxR: 54 },
    );
    const nvdaNode = xlkNodes.find((n) => n.id === 'NVDA')!;
    const muNode = xlkNodes.find((n) => n.id === 'MU')!;
    expect(nvdaNode.r).toBeGreaterThan(muNode.r);
  });

  it('formats USD & KRW market caps, period-calibrated heatmap tones, compact labels, and growth-stock PER cleanly', () => {
    expect(formatMarketCapUsd(3_400_000_000_000)).toBe('$3.40T');
    expect(formatMarketCapUsd(450_000_000_000)).toBe('$450B');
    expect(formatMarketCapUsd(45_200_000_000)).toBe('$45.2B');
    expect(formatMarketCapUsd(4_520_000_000)).toBe('$4.52B');
    expect(formatMarketCapUsd(0)).toBeNull();
    expect(formatMarketCapUsd(Number.NaN)).toBeNull();

    expect(formatMarketCapKrw(3_400_000_000_000, 1400)).toBe('4,760조');
    expect(formatMarketCapKrw(320_000_000_000, 1400)).toBe('448조');
    expect(formatMarketCapKrw(32_000_000_000, 1400)).toBe('44.8조');
    expect(formatMarketCapKrw(3_200_000_000, 1400)).toBe('4.48조');
    expect(formatMarketCapKrw(500_000_000, 1400)).toBe('7,000억');
    expect(formatMarketCapKrw(-100, 1400)).toBeNull();

    expect(formatMarketCapDisplay(3_400_000_000_000, 1400)).toBe('4,760조');
    expect(formatMarketCapDisplay(3_400_000_000_000, null)).toBe('$3.40T');

    // Period-calibrated single-stock tone intensity
    expect(resolveHoldingBubbleTone(3.0, 'up', '1d')).toBe('up3');
    expect(resolveHoldingBubbleTone(1.5, 'up', '1d')).toBe('up2');
    expect(resolveHoldingBubbleTone(0.4, 'up', '1d')).toBe('up1');
    expect(resolveHoldingBubbleTone(3.0, 'up', '1w')).toBe('up2');
    expect(resolveHoldingBubbleTone(3.0, 'up', '1m')).toBe('up1');
    expect(resolveHoldingBubbleTone(-11.2, 'down', '1m')).toBe('dn3');
    expect(resolveHoldingBubbleTone(0, 'flat', '1d')).toBe('flat');

    // Bubble label shortening on tight radii
    expect(
      formatBubbleHoldingLabel({ label: '버크셔 해서웨이', shortLabel: '버크셔' }, 44),
    ).toBe('버크셔');
    expect(
      formatBubbleHoldingLabel({ label: '일라이 릴리', shortLabel: '릴리' }, 36),
    ).toBe('릴리');
    expect(
      formatBubbleHoldingLabel({ label: '일라이 릴리', shortLabel: '릴리' }, 48),
    ).toBe('일라이 릴리');

    // Growth-stock PER sanitization
    expect(sanitizeHoldingPe(320.456)).toBe(320.46);
    expect(sanitizeHoldingPe('28.4')).toBe(28.4);
    expect(sanitizeHoldingPe(0)).toBeNull();
    expect(sanitizeHoldingPe(-12)).toBeNull();
    expect(sanitizeHoldingPe(2500)).toBeNull();
    expect(sanitizeHoldingPe(true)).toBeNull();
    expect(sanitizeHoldingPe('N/A')).toBeNull();
  });

  it('parses Yahoo quote batch (including BRK-B -> BRK.B), chart history, rankings, and rejects prototype/boolean poison', () => {
    const xlfSpecs = getSectorHoldingSpecs('XLF');
    const quotes = parseYahooHoldingQuoteBatch(
      {
        quoteResponse: {
          result: [
            {
              symbol: 'BRK-B',
              regularMarketPrice: 468.25,
              regularMarketChangePercent: 1.42,
              regularMarketVolume: 3_500_000,
              regularMarketTime: 1796161835,
              marketCap: 1_010_000_000_000,
              trailingPE: 21.4,
              forwardPE: 20.1,
            },
            {
              symbol: 'JPM',
              regularMarketPrice: 245.5,
              regularMarketChangePercent: -0.85,
              marketCap: 690_000_000_000,
              trailingPE: 13.8,
              forwardPE: 14.2,
            },
            { symbol: '__proto__', marketCap: 999, trailingPE: 10 },
            { symbol: 'V', regularMarketPrice: true, marketCap: true, trailingPE: true },
          ],
        },
      },
      xlfSpecs,
    );

    expect(Object.keys(quotes)).toEqual(['BRK.B', 'JPM', 'V']);
    expect(quotes['BRK.B']).toMatchObject({
      ticker: 'BRK.B',
      price: 468.25,
      marketCap: 1_010_000_000_000,
      trailingPe: 21.4,
      forwardPe: 20.1,
    });
    expect(quotes.V?.price).toBeNull();
    expect(quotes.V?.marketCap).toBeNull();
    expect(quotes.V?.trailingPe).toBeNull();

    const brkSpec = xlfSpecs.find((s) => s.ticker === 'BRK.B')!;
    const jpmSpec = xlfSpecs.find((s) => s.ticker === 'JPM')!;
    const brkItem = parseYahooHoldingChart(
      brkSpec,
      buildStockChartPayload({
        baseClose: 440,
        prev20Close: 440,
        prev5Close: 455,
        prev1Close: 461.7,
        latestClose: 468.25,
      }),
      quotes['BRK.B'],
      '2026-12-23T00:00:00.000Z',
    )!;
    const jpmItem = parseYahooHoldingChart(
      jpmSpec,
      buildStockChartPayload({
        baseClose: 250,
        prev20Close: 250,
        prev5Close: 248,
        prev1Close: 247.6,
        latestClose: 245.5,
      }),
      quotes.JPM,
      '2026-12-23T00:00:00.000Z',
    )!;

    const snap = finalizeSectorHoldingsSnapshot(
      'XLF',
      [brkItem, jpmItem],
      '2026-12-23T00:00:00.000Z',
      false,
    );
    expect(snap.totalMarketCapDisplay).toBe('$1.70T');
    expect(snap.items[0]!.marketCapSharePct).toBeCloseTo(59.41, 1);
    expect(snap.summary['1d']).toMatchObject({
      upCount: 1,
      downCount: 1,
      topGainerTicker: 'BRK.B',
      topLoserTicker: 'JPM',
    });
    expect(snap.valuationSummary).toMatchObject({
      avgTrailingPe: 17.6,
      avgForwardPe: 17.15,
      lowestPeTicker: 'JPM',
      highestPeTicker: 'BRK.B',
      belowAvgCount: 1,
      aboveAvgCount: 1,
    });

    const itemsByTicker = new Map(snap.items.map((i) => [i.ticker, i]));
    const flowRanked = buildRankedHoldingRows({
      sectorTicker: 'XLF',
      itemsByTicker,
      marketPeriod: '1d',
      viewMode: 'flow',
    });
    expect(flowRanked[0]?.ticker).toBe('BRK.B');
    const flowExtremes = findHoldingFlowExtremes(flowRanked, true);
    expect(flowExtremes.topGainer?.ticker).toBe('BRK.B');
    expect(flowExtremes.topLoser?.ticker).toBe('JPM');

    const perRanked = buildRankedHoldingRows({
      sectorTicker: 'XLF',
      itemsByTicker,
      marketPeriod: '1d',
      viewMode: 'per',
    });
    expect(perRanked[0]?.ticker).toBe('BRK.B');
    const peExtremes = findHoldingPeExtremes(perRanked, true);
    expect(peExtremes.lowestPeRow?.ticker).toBe('JPM');
    expect(peExtremes.highestPeRow?.ticker).toBe('BRK.B');
  });

  it('caches on-demand sector holdings in D1, supports SWR waitUntil, preserves stale fallback, and rejects corrupted rows', async () => {
    const db = createSeededTestD1();
    try {
      const xlkSpecs = getSectorHoldingSpecs('XLK');
      const fetchMock = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url === 'https://fc.yahoo.com') {
          return new Response('', {
            status: 404,
            headers: { 'set-cookie': 'A3=ck; Path=/' },
          });
        }
        if (url.includes('/v1/test/getcrumb')) {
          return new Response('valid-crumb', { status: 200 });
        }
        if (url.includes('/v7/finance/quote')) {
          return new Response(
            JSON.stringify({
              quoteResponse: {
                result: xlkSpecs.map((spec, idx) => ({
                  symbol: spec.yahooSymbol,
                  regularMarketPrice: 100 + idx * 10,
                  regularMarketChangePercent: idx % 2 === 0 ? 1.5 : -0.8,
                  marketCap: spec.approxMarketCapB * 1e9,
                  trailingPE: 20 + idx * 3,
                  forwardPE: 18 + idx * 2,
                })),
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        const matchIdx = xlkSpecs.findIndex((s) => url.includes(`/chart/${s.yahooSymbol}?`));
        if (matchIdx !== -1) {
          const price = 100 + matchIdx * 10;
          return new Response(
            JSON.stringify(
              buildStockChartPayload({
                baseClose: price * 0.95,
                prev20Close: price * 0.92,
                prev5Close: price * 0.97,
                prev1Close: matchIdx % 2 === 0 ? price / 1.015 : price / 0.992,
                latestClose: price,
              }),
            ),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response('{}', { status: 404 });
      });

      const t0 = Date.parse('2026-12-23T00:00:00.000Z');
      const live = await loadSectorHoldings(db, 'xlk', { fetchFn: fetchMock, nowMs: t0 });
      expect(live).not.toBeNull();
      expect(live!.stale).toBe(false);
      expect(live!.items).toHaveLength(xlkSpecs.length);
      expect(live!.items.find((i) => i.ticker === 'NVDA')?.marketCap).toBe(3_300_000_000_000);
      expect(live!.items.find((i) => i.ticker === 'NVDA')?.valuation?.trailingPeDisplay).toBe(
        '20.0배',
      );

      // Fresh 5m cache hit -> 0 upstream fetches
      fetchMock.mockClear();
      const cachedHit = await loadSectorHoldings(db, 'XLK', {
        fetchFn: fetchMock,
        nowMs: t0 + 2 * 60_000,
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(cachedHit?.stale).toBe(false);
      expect(cachedHit?.items).toHaveLength(xlkSpecs.length);

      // SWR window (12m old < 60m) with waitUntil returns cached immediately & refreshes in background
      const bgTasks: Promise<unknown>[] = [];
      const fakeCtx = {
        waitUntil: (p: Promise<unknown>) => {
          bgTasks.push(p);
        },
      } as unknown as ExecutionContext;
      const tSwr = t0 + 12 * 60_000;
      const swrSnap = await loadSectorHoldings(db, 'XLK', {
        fetchFn: fetchMock,
        nowMs: tSwr,
        ctx: fakeCtx,
      });
      expect(swrSnap?.stale).toBe(true);
      expect(bgTasks).toHaveLength(1);
      await Promise.all(bgTasks);
      const afterSwr = await readCachedSectorHoldings(db, 'XLK');
      expect(afterSwr?.fetchedAt).toBe(new Date(tSwr).toISOString());

      // Upstream total outage after TTL -> serves stale D1 snapshot and cancels unread !ok bodies
      let cancelledBodies = 0;
      const failingFetch = vi.fn<typeof fetch>(async () => {
        const res = new Response('rate limited', { status: 429 });
        const orig = res.body!.cancel.bind(res.body);
        res.body!.cancel = (reason?: unknown) => {
          cancelledBodies += 1;
          return orig(reason);
        };
        return res;
      });
      const stale = await loadSectorHoldings(db, 'XLK', {
        fetchFn: failingFetch,
        nowMs: tSwr + 20 * 60_000,
      });
      expect(stale?.stale).toBe(true);
      expect(stale?.items).toHaveLength(xlkSpecs.length);
      expect(cancelledBodies).toBeGreaterThan(0);

      // Invalid sector ticker never triggers fetch
      const invalidFetch = vi.fn<typeof fetch>();
      expect(await loadSectorHoldings(db, 'INVALID', { fetchFn: invalidFetch })).toBeNull();
      expect(invalidFetch).not.toHaveBeenCalled();

      // Corrupted cache row is rejected cleanly
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('sector_holdings_v1:XLE', '{"sectorTicker":"XLE","items":[{"ticker":"XOM","price":null}]}', '2026-12-23T00:00:00.000Z')
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json`,
        )
        .run();
      expect(await readCachedSectorHoldings(db, 'XLE')).toBeNull();
    } finally {
      db.close();
    }
  });

  it('validates /api/sector-holdings query params and error headers strictly', async () => {
    const db = createSeededTestD1();
    try {
      const badRes = await sectorHoldingsGet({
        url: new URL('https://roundfolio.net/api/sector-holdings?sector=INVALID'),
        locals: { runtime: { env: { DB: db } } },
      } as unknown as Parameters<typeof sectorHoldingsGet>[0]);
      expect(badRes.status).toBe(400);
      expect(badRes.headers.get('Cache-Control')).toContain('no-store');

      const missingRes = await sectorHoldingsGet({
        url: new URL('https://roundfolio.net/api/sector-holdings'),
        locals: { runtime: { env: { DB: db } } },
      } as unknown as Parameters<typeof sectorHoldingsGet>[0]);
      expect(missingRes.status).toBe(400);

      // Seed fresh XLU cache row -> 200 with public cache headers
      const xluSpecs = getSectorHoldingSpecs('XLU');
      const seeded = finalizeSectorHoldingsSnapshot(
        'XLU',
        xluSpecs.map((spec) =>
          parseYahooHoldingChart(
            spec,
            buildStockChartPayload({
              baseClose: 80,
              prev20Close: 76,
              prev5Close: 79,
              prev1Close: 80,
              latestClose: 82,
            }),
            {
              ticker: spec.ticker,
              price: 82,
              changePct1d: 2.5,
              volume: 5_000_000,
              marketTime: 1796161835,
              marketCap: spec.approxMarketCapB * 1e9,
              trailingPe: 19.5,
              forwardPe: 17.8,
            },
            new Date().toISOString(),
          )!,
        ),
        new Date().toISOString(),
        false,
      );
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('sector_holdings_v1:XLU', ?, ?)`,
        )
        .bind(JSON.stringify(seeded), seeded.fetchedAt)
        .run();

      const okRes = await sectorHoldingsGet({
        url: new URL('https://roundfolio.net/api/sector-holdings?sector=xlu'),
        locals: { runtime: { env: { DB: db } } },
      } as unknown as Parameters<typeof sectorHoldingsGet>[0]);
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get('Cache-Control')).toContain('s-maxage=300');
      const okJson = (await okRes.json()) as { sectorTicker: string; items: unknown[] };
      expect(okJson.sectorTicker).toBe('XLU');
      expect(okJson.items).toHaveLength(xluSpecs.length);

      // Runtime error -> 503 no-store
      const errRes = await sectorHoldingsGet({
        url: new URL('https://roundfolio.net/api/sector-holdings?sector=XLK'),
        locals: {
          runtime: {
            get ctx() {
              throw new Error('ctx failure');
            },
            env: {},
          },
        },
      } as unknown as Parameters<typeof sectorHoldingsGet>[0]);
      expect(errRes.status).toBe(503);
      expect(errRes.headers.get('Cache-Control')).toContain('no-store');
    } finally {
      db.close();
    }
  });

  it('resolves curated S&P 500 stocks on /companies/us/{ticker} while preserving DB rows, Korean enrichment, and deactivated guards', async () => {
    const db = createSeededTestD1();
    try {
      // Curated stock absent from minimal local seed DB resolves cleanly with isPersisted: false
      const aapl = await fetchListedCompanyDetail(db, 'us', 'AAPL');
      expect(aapl).not.toBeNull();
      expect(aapl?.tvSymbol).toBe('NASDAQ:AAPL');
      expect(aapl?.nameKo).toBe('애플');
      expect(aapl?.isPersisted).toBe(false);

      // BRK-B alias resolves to canonical BRK.B
      const brk = await fetchListedCompanyDetail(db, 'us', 'BRK-B');
      expect(brk).not.toBeNull();
      expect(brk?.ticker).toBe('BRK.B');
      expect(brk?.tvSymbol).toBe('NYSE:BRK.B');
      expect(brk?.nameKo).toBe('버크셔 해서웨이');

      // Existing DB company retains briefings and isPersisted: true
      const mu = await fetchListedCompanyDetail(db, 'us', 'MU');
      expect(mu?.isPersisted).toBe(true);
      expect(mu?.nameKo).toBe('마이크론 테크놀로지');
      expect(mu?.briefingTimeline.length).toBeGreaterThanOrEqual(1);

      // English-only SEC-synced DB row gets Korean display enrichment cleanly
      await db
        .prepare(
          `INSERT INTO companies (id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code, is_active)
           VALUES ('us-jpm', 'listed_stock', 'US', 'JPM', 'NYSE:JPM', 'JPMorgan Chase & Co.', 'JPMorgan Chase & Co.', '[]', 'other', 1)`,
        )
        .run();
      const jpm = await fetchListedCompanyDetail(db, 'us', 'JPM');
      expect(jpm?.isPersisted).toBe(true);
      expect(jpm?.nameKo).toBe('JP모건');
      expect(jpm?.sectorCode).toBe('macro_shift');

      // Symmetric dot/hyphen DB lookup (BRK-B stored in DB resolved via /companies/us/BRK.B)
      await db
        .prepare(
          `INSERT INTO companies (id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code, is_active)
           VALUES ('us-brk-b-hyphen', 'listed_stock', 'US', 'BRK-B', 'NYSE:BRK-B', 'Berkshire Hathaway', 'Berkshire Hathaway', '[]', 'other', 1)`,
        )
        .run();
      const brkDotLookup = await fetchListedCompanyDetail(db, 'us', 'BRK.B');
      expect(brkDotLookup?.isPersisted).toBe(true);
      expect(brkDotLookup?.nameKo).toBe('버크셔 해서웨이');
      expect(brkDotLookup?.sectorCode).toBe('macro_shift');

      // Deactivated DB company MUST remain blocked (never resurrected by curated fallback)
      await db.prepare("UPDATE companies SET is_active = 0 WHERE id = 'us-nvda'").run();
      expect(await fetchListedCompanyDetail(db, 'us', 'NVDA')).toBeNull();

      // Unknown / unlisted tickers stay 404
      expect(await fetchListedCompanyDetail(db, 'us', 'FAKE999')).toBeNull();
      expect(await fetchListedCompanyDetail(db, 'us', 'OPENAI')).toBeNull();
    } finally {
      db.close();
    }
  });

  it('allows curated S&P 500 symbols on /api/stock-chart while blocking deactivated DB rows and mismatched exchanges', async () => {
    const db = createSeededTestD1();
    try {
      const locals = {
        runtime: { env: { DB: db as unknown as D1Database } },
      } as App.Locals;

      // Seed a fresh D1 stock chart cache row for curated stock AAPL (absent from minimal seed companies table)
      const nowIso = new Date().toISOString();
      const cachedAapl = {
        tvSymbol: 'NASDAQ:AAPL',
        yahooSymbol: 'AAPL',
        currency: 'USD',
        exchangeName: 'NMS',
        latestPrice: 234.5,
        latestPriceDisplay: '$234.50',
        prevClose: 231.0,
        dailyChangePct: 1.52,
        dailyChangeDisplay: '+1.52%',
        dailyDirection: 'up',
        latestRsi14: 54.2,
        points: [
          { date: '2026-12-22', open: 230, high: 232, low: 229, close: 231, volume: 30_000_000, rsi14: 52.0, ma20: 228 },
          { date: '2026-12-23', open: 232, high: 235, low: 231, close: 234.5, volume: 35_000_000, rsi14: 54.2, ma20: 229 },
        ],
        fetchedAt: nowIso,
        stale: false,
      };
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('stock_chart_v1:NASDAQ:AAPL', ?, ?)`,
        )
        .bind(JSON.stringify(cachedAapl), nowIso)
        .run();

      // Curated stock absent from DB resolves 200 cleanly on /api/stock-chart
      const aaplRes = await stockChartGet({
        locals,
        url: new URL('https://roundfolio.net/api/stock-chart?symbol=NASDAQ:AAPL'),
      } as Parameters<typeof stockChartGet>[0]);
      expect(aaplRes.status).toBe(200);
      const aaplBody = (await aaplRes.json()) as { tvSymbol: string; points: unknown[] };
      expect(aaplBody.tvSymbol).toBe('NASDAQ:AAPL');
      expect(aaplBody.points).toHaveLength(2);

      // Wrong exchange prefix for curated ticker is rejected with 404
      const wrongExRes = await stockChartGet({
        locals,
        url: new URL('https://roundfolio.net/api/stock-chart?symbol=NYSE:AAPL'),
      } as Parameters<typeof stockChartGet>[0]);
      expect(wrongExRes.status).toBe(404);
      expect(wrongExRes.headers.get('Cache-Control')).toContain('no-store');

      // Deactivated DB row for a curated ticker MUST remain 404 (never resurrected)
      await db.prepare("UPDATE companies SET is_active = 0 WHERE id = 'us-nvda'").run();
      const deactivatedRes = await stockChartGet({
        locals,
        url: new URL('https://roundfolio.net/api/stock-chart?symbol=NASDAQ:NVDA'),
      } as Parameters<typeof stockChartGet>[0]);
      expect(deactivatedRes.status).toBe(404);
      expect(deactivatedRes.headers.get('Cache-Control')).toContain('no-store');
    } finally {
      db.close();
    }
  });

  it('hardens intraday bar deduplication, null latest close recovery, quote-only fallback, and nullish helpers', async () => {
    const xlkSpecs = getSectorHoldingSpecs('XLK');
    const nvdaSpec = xlkSpecs.find((s) => s.ticker === 'NVDA')!;

    // Same-day intraday bars deduplicate cleanly and null latest close recovers from regularMarketPrice
    const dec17Close = Math.floor(Date.parse('2026-12-17T21:00:00Z') / 1000);
    const dec18Mid = Math.floor(Date.parse('2026-12-18T16:00:00Z') / 1000);
    const dec18Close = Math.floor(Date.parse('2026-12-18T21:00:00Z') / 1000);
    const parsed = parseYahooHoldingChart(
      nvdaSpec,
      {
        chart: {
          result: [
            {
              timestamp: [dec17Close, dec18Mid, dec18Close, 1e16],
              meta: {
                regularMarketPrice: 110,
                regularMarketVolume: 2_000_000,
                regularMarketTime: 1e16,
              },
              indicators: {
                quote: [
                  {
                    close: [100, 108, null, 999],
                    volume: [1_000_000, 500_000, null, 100],
                  },
                ],
              },
            },
          ],
        },
      },
      undefined,
      '2026-12-18T21:05:00.000Z',
    );
    expect(parsed).not.toBeNull();
    // Out-of-range regularMarketTime falls back to fallbackIso
    expect(parsed?.asOf).toBe('2026-12-18T21:05:00.000Z');
    // 1d return compares Dec 18 (110) vs Dec 17 (100) AND recovers regularMarketVolume (2M) despite trailing corrupt timestamp
    expect(parsed?.periods['1d'].returnPct).toBe(10);
    expect(parsed?.periods['1d'].dollarVolume).toBe(220_000_000);

    // Market-open alignment: quote date (Dec 21) ahead of latest chart bar (Dec 18) compares vs Dec 18 (not Dec 17)
    const dec21Open = Math.floor(Date.parse('2026-12-21T15:00:00Z') / 1000);
    const aheadParsed = parseYahooHoldingChart(
      nvdaSpec,
      {
        chart: {
          result: [
            {
              timestamp: [dec17Close, dec18Close],
              meta: { regularMarketPrice: 108, regularMarketVolume: 1_500_000, regularMarketTime: dec18Close },
              indicators: { quote: [{ close: [100, 108], volume: [1_000_000, 1_500_000] }] },
            },
          ],
        },
      },
      {
        ticker: 'NVDA',
        price: 110.16,
        changePct1d: 2.0,
        volume: 500_000,
        marketTime: dec21Open,
        marketCap: 3_300_000_000_000,
        trailingPe: 45,
        forwardPe: 30,
      },
      '2026-12-21T15:01:00.000Z',
    );
    expect(aheadParsed?.periods['1d'].returnPct).toBe(2);
    expect(aheadParsed?.periods['1d'].endDate).toBe('2026-12-21');

    // Quote-missing (quote 429) snapshot marks stale=true and enforces 60s partial cooldown without storming upstream
    const db = createSeededTestD1();
    try {
      const chartOnlyFetch = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url === 'https://fc.yahoo.com' || url.includes('/v7/finance/quote')) {
          return new Response('blocked', { status: 429 });
        }
        return new Response(
          JSON.stringify(
            buildStockChartPayload({
              baseClose: 100,
              prev20Close: 95,
              prev5Close: 98,
              prev1Close: 100,
              latestClose: 102,
            }),
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      });
      const t0 = Date.parse('2026-12-23T10:00:00.000Z');
      const first = await loadSectorHoldings(db, 'XLB', { fetchFn: chartOnlyFetch, nowMs: t0 });
      expect(first?.items).toHaveLength(8);
      expect(first?.stale).toBe(true);

      chartOnlyFetch.mockClear();
      const withinCooldown = await loadSectorHoldings(db, 'XLB', {
        fetchFn: chartOnlyFetch,
        nowMs: t0 + 20_000,
      });
      expect(chartOnlyFetch).not.toHaveBeenCalled();
      expect(withinCooldown?.stale).toBe(true);
    } finally {
      db.close();
    }

    // Quote-only degraded fallback when chart endpoint fails on cold cache
    const quoteOnlyFetch = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === 'https://fc.yahoo.com') {
        return new Response('', { status: 404, headers: { 'set-cookie': 'A3=ck; Path=/' } });
      }
      if (url.includes('/v1/test/getcrumb')) {
        return new Response('crumb-ok', { status: 200 });
      }
      if (url.includes('/v7/finance/quote')) {
        return new Response(
          JSON.stringify({
            quoteResponse: {
              result: [
                {
                  symbol: 'NVDA',
                  regularMarketPrice: 140.5,
                  regularMarketChangePercent: 3.12,
                  regularMarketVolume: 40_000_000,
                  regularMarketTime: dec18Close,
                  marketCap: 3_450_000_000_000,
                  trailingPE: 45.2,
                  forwardPE: 31.8,
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('chart down', { status: 503 });
    });

    const degraded = await loadSectorHoldings(null, 'XLK', {
      fetchFn: quoteOnlyFetch,
      nowMs: Number.NaN,
      ttlMs: Number.NaN,
    });
    expect(degraded).not.toBeNull();
    expect(degraded!.stale).toBe(true);
    expect(degraded!.items).toHaveLength(1);
    expect(degraded!.items[0]).toMatchObject({
      ticker: 'NVDA',
      price: 140.5,
      priceDisplay: '$140.50',
      marketCapDisplay: '$3.45T',
    });

    // Nullish helper resilience
    expect(finalizeSectorHoldingsSnapshot('XLK', null as unknown as never, '2026-12-23T00:00:00.000Z', true).items).toEqual([]);
    expect(findHoldingFlowExtremes(null as unknown as never, true)).toEqual({
      topGainer: null,
      topLoser: null,
    });
    expect(findHoldingPeExtremes(null as unknown as never, true).maxPrimaryPe).toBe(0);
  });

  it('keeps stale=true and 60s partial cooldown when charts fail (all or partial 503 + quote 200) and upgrades only after full chart recovery', async () => {
    const db = createSeededTestD1();
    try {
      const xlkSpecs = getSectorHoldingSpecs('XLK');
      const dec18Close = Math.floor(Date.parse('2026-12-18T21:00:00Z') / 1000);

      const buildQuotePayload = () =>
        JSON.stringify({
          quoteResponse: {
            result: xlkSpecs.map((spec, idx) => ({
              symbol: spec.yahooSymbol,
              regularMarketPrice: 120 + idx * 10,
              regularMarketChangePercent: 1.5,
              regularMarketVolume: 20_000_000,
              regularMarketTime: dec18Close,
              marketCap: spec.approxMarketCapB * 1e9,
              trailingPE: 24 + idx * 2,
              forwardPE: 20 + idx * 1.5,
            })),
          },
        });

      const makeChartResponse = (price: number) =>
        new Response(
          JSON.stringify(
            buildStockChartPayload({
              baseClose: price * 0.9,
              prev20Close: price * 0.85,
              prev5Close: price * 0.95,
              prev1Close: price / 1.015,
              latestClose: price,
            }),
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );

      // 1) All 9 charts return 503 while quote batch returns 200 for all 9 stocks
      let failChartTickers = new Set(xlkSpecs.map((s) => s.yahooSymbol));
      const controllableFetch = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url === 'https://fc.yahoo.com') {
          return new Response('', { status: 404, headers: { 'set-cookie': 'A3=ck; Path=/' } });
        }
        if (url.includes('/v1/test/getcrumb')) {
          return new Response('crumb-ok', { status: 200 });
        }
        if (url.includes('/v7/finance/quote')) {
          return new Response(buildQuotePayload(), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        const matchIdx = xlkSpecs.findIndex((s) => url.includes(`/chart/${s.yahooSymbol}?`));
        if (matchIdx !== -1) {
          const spec = xlkSpecs[matchIdx]!;
          if (failChartTickers.has(spec.yahooSymbol)) {
            return new Response('chart unavailable', { status: 503 });
          }
          return makeChartResponse(120 + matchIdx * 10);
        }
        return new Response('{}', { status: 404 });
      });

      const nowMs = Date.now();
      const allChartFail = await loadSectorHoldings(db, 'XLK', {
        fetchFn: controllableFetch,
        nowMs,
      });
      expect(allChartFail).not.toBeNull();
      expect(allChartFail!.items).toHaveLength(xlkSpecs.length);
      expect(allChartFail!.stale).toBe(true);

      // Persisted D1 row MUST keep stale=true (never overwritten to false)
      const persistedDegraded = await readCachedSectorHoldings(db, 'XLK');
      expect(persistedDegraded).not.toBeNull();
      expect(persistedDegraded!.stale).toBe(true);
      expect(persistedDegraded!.items).toHaveLength(xlkSpecs.length);

      // Within 60s partial cooldown -> serves cached degraded snapshot with stale=true and 0 upstream fetches
      controllableFetch.mockClear();
      const withinCooldown = await loadSectorHoldings(db, 'XLK', {
        fetchFn: controllableFetch,
        nowMs: nowMs + 20_000,
      });
      expect(controllableFetch).not.toHaveBeenCalled();
      expect(withinCooldown?.stale).toBe(true);

      // /api/sector-holdings MUST NOT promote quote-only D1 cache to s-maxage=300 (and must serve from 60s cooldown without fetching upstream)
      const globalFetchSpy = vi.spyOn(globalThis, 'fetch');
      try {
        const apiDegradedRes = await sectorHoldingsGet({
          url: new URL('https://roundfolio.net/api/sector-holdings?sector=XLK'),
          locals: { runtime: { env: { DB: db } } },
        } as unknown as Parameters<typeof sectorHoldingsGet>[0]);
        expect(globalFetchSpy).not.toHaveBeenCalled();
        expect(apiDegradedRes.status).toBe(200);
        expect(apiDegradedRes.headers.get('Cache-Control')).toContain('s-maxage=60');
        expect(apiDegradedRes.headers.get('Cache-Control')).not.toContain('s-maxage=300');
        const apiDegradedJson = (await apiDegradedRes.json()) as { stale: boolean; items: unknown[] };
        expect(apiDegradedJson.stale).toBe(true);
        expect(apiDegradedJson.items).toHaveLength(xlkSpecs.length);
      } finally {
        globalFetchSpy.mockRestore();
      }

      // After 60s cooldown (still < 5m full TTL), partial recovery (8/9 charts ok, MU still 503) MUST stay stale=true
      failChartTickers = new Set(['MU']);
      controllableFetch.mockClear();
      const partialRecovery = await loadSectorHoldings(db, 'XLK', {
        fetchFn: controllableFetch,
        nowMs: nowMs + 70_000,
      });
      expect(controllableFetch).toHaveBeenCalled();
      expect(partialRecovery?.items).toHaveLength(xlkSpecs.length);
      expect(partialRecovery?.stale).toBe(true);
      expect((await readCachedSectorHoldings(db, 'XLK'))?.stale).toBe(true);

      // After another 60s cooldown, full chart recovery (9/9 charts ok) promotes to stale=false and full 5m TTL
      failChartTickers = new Set();
      controllableFetch.mockClear();
      const fullRecoveryMs = nowMs + 140_000;
      const recovered = await loadSectorHoldings(db, 'XLK', {
        fetchFn: controllableFetch,
        nowMs: fullRecoveryMs,
      });
      expect(controllableFetch).toHaveBeenCalled();
      expect(recovered?.items).toHaveLength(xlkSpecs.length);
      expect(recovered?.stale).toBe(false);
      // Real chart 1w/1m returns are distinct from 1d return
      const nvda = recovered!.items.find((i) => i.ticker === 'NVDA')!;
      expect(nvda.periods['1w'].returnPct).not.toBe(nvda.periods['1d'].returnPct);
      expect(nvda.periods['1m'].returnPct).not.toBe(nvda.periods['1d'].returnPct);

      // 2 minutes after full recovery (> 60s partial TTL, < 5m full TTL) -> fresh cache hit with 0 fetches
      controllableFetch.mockClear();
      const freshHit = await loadSectorHoldings(db, 'XLK', {
        fetchFn: controllableFetch,
        nowMs: fullRecoveryMs + 120_000,
      });
      expect(controllableFetch).not.toHaveBeenCalled();
      expect(freshHit?.stale).toBe(false);

      // 2) Cold cache with single quote-only fallback mixed into 7 valid charts (8/8 total) -> stale=true
      const xleSpecs = getSectorHoldingSpecs('XLE');
      const mixedFetch = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url === 'https://fc.yahoo.com') {
          return new Response('', { status: 404, headers: { 'set-cookie': 'A3=ck; Path=/' } });
        }
        if (url.includes('/v1/test/getcrumb')) {
          return new Response('crumb-ok', { status: 200 });
        }
        if (url.includes('/v7/finance/quote')) {
          return new Response(
            JSON.stringify({
              quoteResponse: {
                result: xleSpecs.map((spec, idx) => ({
                  symbol: spec.yahooSymbol,
                  regularMarketPrice: 80 + idx * 5,
                  regularMarketChangePercent: 0.9,
                  regularMarketVolume: 10_000_000,
                  regularMarketTime: dec18Close,
                  marketCap: spec.approxMarketCapB * 1e9,
                  trailingPE: 14 + idx,
                  forwardPE: 13 + idx,
                })),
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        const matchIdx = xleSpecs.findIndex((s) => url.includes(`/chart/${s.yahooSymbol}?`));
        if (matchIdx !== -1) {
          if (xleSpecs[matchIdx]!.ticker === 'OXY') {
            return new Response('oxy chart 503', { status: 503 });
          }
          return makeChartResponse(80 + matchIdx * 5);
        }
        return new Response('{}', { status: 404 });
      });

      const mixed = await loadSectorHoldings(db, 'XLE', {
        fetchFn: mixedFetch,
        nowMs,
      });
      expect(mixed?.items).toHaveLength(xleSpecs.length);
      expect(mixed?.stale).toBe(true);
      expect((await readCachedSectorHoldings(db, 'XLE'))?.stale).toBe(true);
    } finally {
      db.close();
    }
  });

  it('re-arms 60s cooldown on repeated chart outage via SWR, retains quote enrichment, guards legacy quote-only D1 rows, and avoids single-day summary range on index-0 fallback', async () => {
    const db = createSeededTestD1();
    try {
      const xlkSpecs = getSectorHoldingSpecs('XLK');
      const dec18Close = Math.floor(Date.parse('2026-12-18T21:00:00Z') / 1000);

      let quotePriceOffset = 120;
      let failChartTickers = new Set(xlkSpecs.map((s) => s.yahooSymbol));

      const fetchMock = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url === 'https://fc.yahoo.com') {
          return new Response('', { status: 404, headers: { 'set-cookie': 'A3=ck; Path=/' } });
        }
        if (url.includes('/v1/test/getcrumb')) {
          return new Response('crumb-ok', { status: 200 });
        }
        if (url.includes('/v7/finance/quote')) {
          return new Response(
            JSON.stringify({
              quoteResponse: {
                result: xlkSpecs.map((spec, idx) => ({
                  symbol: spec.yahooSymbol,
                  regularMarketPrice: quotePriceOffset + idx * 10,
                  regularMarketChangePercent: quotePriceOffset === 120 ? 1.5 : 4.2,
                  regularMarketVolume: 20_000_000,
                  regularMarketTime: dec18Close,
                  marketCap: spec.approxMarketCapB * 1e9,
                  trailingPE: 25 + idx,
                  forwardPE: 20 + idx,
                })),
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        const matchIdx = xlkSpecs.findIndex((s) => url.includes(`/chart/${s.yahooSymbol}?`));
        if (matchIdx !== -1) {
          const spec = xlkSpecs[matchIdx]!;
          if (failChartTickers.has(spec.yahooSymbol)) {
            return new Response('chart unavailable', { status: 503 });
          }
          const price = quotePriceOffset + matchIdx * 10;
          return new Response(
            JSON.stringify(
              buildStockChartPayload({
                baseClose: price * 0.9,
                prev20Close: price * 0.85,
                prev5Close: price * 0.95,
                prev1Close: price / 1.015,
                latestClose: price,
              }),
            ),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response('{}', { status: 404 });
      });

      const t0 = Date.parse('2026-12-23T12:00:00.000Z');
      // 1) Initial cold-cache chart 503 + quote 200 -> quote-only stale snapshot saved at t0
      const initial = await loadSectorHoldings(db, 'XLK', { fetchFn: fetchMock, nowMs: t0 });
      expect(initial?.stale).toBe(true);
      expect(initial?.items.find((i) => i.ticker === 'NVDA')?.price).toBe(120);

      // 2) At t0 + 70s with ctx.waitUntil SWR while charts STILL 503 + quote 200 with newer price ($135):
      //    background refresh MUST refresh quote-only items and bump fetchedAt so 60s cooldown is re-armed
      quotePriceOffset = 135;
      fetchMock.mockClear();
      const bgTasks1: Promise<unknown>[] = [];
      const ctx1 = {
        waitUntil: (p: Promise<unknown>) => {
          bgTasks1.push(p);
        },
      } as unknown as ExecutionContext;
      const t1 = t0 + 70_000;
      const swrStillOutage = await loadSectorHoldings(db, 'XLK', {
        fetchFn: fetchMock,
        nowMs: t1,
        ctx: ctx1,
      });
      expect(swrStillOutage?.stale).toBe(true);
      expect(bgTasks1).toHaveLength(1);
      await Promise.all(bgTasks1);

      const persistedAfterOutage = await readCachedSectorHoldings(db, 'XLK');
      expect(persistedAfterOutage?.stale).toBe(true);
      expect(persistedAfterOutage?.fetchedAt).toBe(new Date(t1).toISOString());
      expect(persistedAfterOutage?.items.find((i) => i.ticker === 'NVDA')?.price).toBe(135);

      // 3) 15s later (t1 + 15s < 60s cooldown): MUST hit D1 cooldown with 0 upstream calls and 0 bg tasks
      fetchMock.mockClear();
      const bgTasksCooldown: Promise<unknown>[] = [];
      const ctxCooldown = {
        waitUntil: (p: Promise<unknown>) => {
          bgTasksCooldown.push(p);
        },
      } as unknown as ExecutionContext;
      const cooldownHit = await loadSectorHoldings(db, 'XLK', {
        fetchFn: fetchMock,
        nowMs: t1 + 15_000,
        ctx: ctxCooldown,
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(bgTasksCooldown).toHaveLength(0);
      expect(cooldownHit?.stale).toBe(true);
      expect(cooldownHit?.items.find((i) => i.ticker === 'NVDA')?.price).toBe(135);

      // 4) At t1 + 70s with ctx.waitUntil SWR after charts RECOVER (9/9 ok):
      //    background task promotes D1 row to stale=false; 2m later hits 5m fresh cache with 0 fetches
      failChartTickers = new Set();
      fetchMock.mockClear();
      const bgTasksRecover: Promise<unknown>[] = [];
      const ctxRecover = {
        waitUntil: (p: Promise<unknown>) => {
          bgTasksRecover.push(p);
        },
      } as unknown as ExecutionContext;
      const t2 = t1 + 70_000;
      const swrRecovering = await loadSectorHoldings(db, 'XLK', {
        fetchFn: fetchMock,
        nowMs: t2,
        ctx: ctxRecover,
      });
      expect(swrRecovering?.stale).toBe(true);
      expect(bgTasksRecover).toHaveLength(1);
      await Promise.all(bgTasksRecover);

      const persistedFresh = await readCachedSectorHoldings(db, 'XLK');
      expect(persistedFresh?.stale).toBe(false);
      expect(persistedFresh?.fetchedAt).toBe(new Date(t2).toISOString());

      fetchMock.mockClear();
      const bgTasksFresh: Promise<unknown>[] = [];
      const ctxFresh = {
        waitUntil: (p: Promise<unknown>) => {
          bgTasksFresh.push(p);
        },
      } as unknown as ExecutionContext;
      const freshAfterSwr = await loadSectorHoldings(db, 'XLK', {
        fetchFn: fetchMock,
        nowMs: t2 + 120_000,
        ctx: ctxFresh,
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(bgTasksFresh).toHaveLength(0);
      expect(freshAfterSwr?.stale).toBe(false);
      const nvdaFresh = freshAfterSwr!.items.find((i) => i.ticker === 'NVDA')!;
      expect(nvdaFresh.periods['1w'].returnPct).not.toBe(nvdaFresh.periods['1d'].returnPct);
      expect(nvdaFresh.periods['1m'].returnPct).not.toBe(nvdaFresh.periods['1d'].returnPct);

      // 5) Quote-429 at t0 (all charts 200) -> Quote-200 + Chart-503 at t0 + 70s MUST retain enriched marketCap/PER and re-arm 60s cooldown
      const xlbSpecs = getSectorHoldingSpecs('XLB');
      let xlbQuoteOk = false;
      let xlbChartOk = true;
      const xlbFetch = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url === 'https://fc.yahoo.com') {
          return xlbQuoteOk
            ? new Response('', { status: 404, headers: { 'set-cookie': 'A3=ck; Path=/' } })
            : new Response('blocked', { status: 429 });
        }
        if (url.includes('/v1/test/getcrumb')) {
          return new Response('crumb-ok', { status: 200 });
        }
        if (url.includes('/v7/finance/quote')) {
          return new Response(
            JSON.stringify({
              quoteResponse: {
                result: xlbSpecs.map((spec, idx) => ({
                  symbol: spec.yahooSymbol,
                  regularMarketPrice: 90 + idx * 5,
                  regularMarketChangePercent: 1.1,
                  regularMarketVolume: 8_000_000,
                  regularMarketTime: dec18Close,
                  marketCap: spec.approxMarketCapB * 1e9,
                  trailingPE: 18 + idx,
                  forwardPE: 16 + idx,
                })),
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (!xlbChartOk) {
          return new Response('chart 503', { status: 503 });
        }
        return new Response(
          JSON.stringify(
            buildStockChartPayload({
              baseClose: 85,
              prev20Close: 80,
              prev5Close: 86,
              prev1Close: 89,
              latestClose: 90,
            }),
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      });

      const xlbInitial = await loadSectorHoldings(db, 'XLB', { fetchFn: xlbFetch, nowMs: t0 });
      expect(xlbInitial?.stale).toBe(true);
      expect(xlbInitial?.items.every((i) => i.marketCap === null)).toBe(true);

      xlbQuoteOk = true;
      xlbChartOk = false;
      xlbFetch.mockClear();
      const xlbEnriched = await loadSectorHoldings(db, 'XLB', {
        fetchFn: xlbFetch,
        nowMs: t0 + 70_000,
      });
      expect(xlbEnriched?.stale).toBe(true);
      expect(xlbEnriched?.items.find((i) => i.ticker === 'LIN')?.marketCap).toBe(220_000_000_000);
      expect(xlbEnriched?.items.find((i) => i.ticker === 'LIN')?.valuation?.trailingPe).toBe(18);
      // Enriched D1 row re-arms 60s cooldown
      xlbFetch.mockClear();
      const xlbCooldown = await loadSectorHoldings(db, 'XLB', {
        fetchFn: xlbFetch,
        nowMs: t0 + 85_000,
      });
      expect(xlbFetch).not.toHaveBeenCalled();
      expect(xlbCooldown?.stale).toBe(true);
      expect(xlbCooldown?.items.find((i) => i.ticker === 'LIN')?.marketCap).toBe(220_000_000_000);

      // 6) Legacy pre-fix quote-only D1 row (persisted with stale: false) & missing-stale row MUST both fail-closed to stale=true
      const legacyQuoteOnlyRow = {
        ...initial!,
        sectorTicker: 'XLK',
        fetchedAt: new Date(t0).toISOString(),
        stale: false,
      };
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('sector_holdings_v1:XLK', ?, ?)
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
        )
        .bind(JSON.stringify(legacyQuoteOnlyRow), legacyQuoteOnlyRow.fetchedAt)
        .run();
      const readLegacy = await readCachedSectorHoldings(db, 'XLK');
      expect(readLegacy?.stale).toBe(true);
      // Legacy quote-only row MUST NOT serve as 5m fresh cache at t0 + 70s -> triggers upstream refresh
      failChartTickers = new Set();
      fetchMock.mockClear();
      const refreshedLegacy = await loadSectorHoldings(db, 'XLK', {
        fetchFn: fetchMock,
        nowMs: t0 + 70_000,
      });
      expect(fetchMock).toHaveBeenCalled();
      expect(refreshedLegacy?.stale).toBe(false);

      const missingStaleRow: Record<string, unknown> = { ...persistedFresh! };
      delete missingStaleRow.stale;
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('sector_holdings_v1:XLK', ?, ?)
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
        )
        .bind(JSON.stringify(missingStaleRow), persistedFresh!.fetchedAt)
        .run();
      expect((await readCachedSectorHoldings(db, 'XLK'))?.stale).toBe(true);

      // Outdated constituent ticker set (same length 9, stale=false, but 1 ticker no longer in XLK specs) MUST NOT hit 5m fresh cache
      const outdatedTickerRow = {
        ...persistedFresh!,
        fetchedAt: new Date(t0).toISOString(),
        stale: false,
        items: persistedFresh!.items.map((item, idx) =>
          idx === 0 ? { ...item, ticker: 'INTC' } : item,
        ),
      };
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('sector_holdings_v1:XLK', ?, ?)
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
        )
        .bind(JSON.stringify(outdatedTickerRow), outdatedTickerRow.fetchedAt)
        .run();
      fetchMock.mockClear();
      const outdatedCooldown = await loadSectorHoldings(db, 'XLK', {
        fetchFn: fetchMock,
        nowMs: t0 + 20_000,
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(outdatedCooldown?.stale).toBe(true);
      const outdatedRefreshed = await loadSectorHoldings(db, 'XLK', {
        fetchFn: fetchMock,
        nowMs: t0 + 70_000,
      });
      expect(fetchMock).toHaveBeenCalled();
      expect(outdatedRefreshed?.stale).toBe(false);
      expect(outdatedRefreshed?.items.some((i) => i.ticker === 'NVDA')).toBe(true);

      // 7) Index-0 ticker (NVDA) chart 503 fallback mixed with 8 valid charts MUST still produce multi-day 1w/1m summary dateRangeDisplay
      failChartTickers = new Set(['NVDA']);
      const index0Mixed = await loadSectorHoldings(null, 'XLK', {
        fetchFn: fetchMock,
        nowMs: t0,
      });
      expect(index0Mixed?.stale).toBe(true);
      expect(index0Mixed?.items[0]?.ticker).toBe('NVDA');
      expect(index0Mixed?.summary['1w'].dateRangeDisplay).toContain('~');
      expect(index0Mixed?.summary['1m'].dateRangeDisplay).toContain('~');
    } finally {
      db.close();
    }
  });

  it('preserves sector-holdings public exports and handles Yahoo mirror fallback, stale quote-behind-chart, and invalid snapshot edge cases', async () => {
    // Public export compatibility between sector-holdings.ts and extracted sector-holdings-yahoo.ts
    expect(fetchYahooHoldingQuoteBatch).toBe(sectorHoldingsYahoo.fetchYahooHoldingQuoteBatch);
    expect(parseYahooHoldingQuoteBatch).toBe(sectorHoldingsYahoo.parseYahooHoldingQuoteBatch);
    expect(parseYahooHoldingChart).toBe(sectorHoldingsYahoo.parseYahooHoldingChart);
    expect(SECTOR_HOLDINGS_CACHE_TTL_MS).toBe(5 * 60 * 1000);
    expect(SECTOR_HOLDINGS_STALE_SERVE_MAX_MS).toBe(60 * 60 * 1000);

    const xlkSpecs = getSectorHoldingSpecs('XLK');
    const nvdaSpec = xlkSpecs.find((s) => s.ticker === 'NVDA')!;

    // Empty specs never call upstream fetch
    const emptyFetch = vi.fn<typeof fetch>();
    expect(await fetchYahooHoldingQuoteBatch([], emptyFetch)).toEqual({});
    expect(emptyFetch).not.toHaveBeenCalled();

    // Missing cookie returns empty without hitting crumb/quote endpoints
    const noCookieFetch = vi.fn<typeof fetch>(async () => new Response('', { status: 404 }));
    expect(await fetchYahooHoldingQuoteBatch([nvdaSpec], noCookieFetch)).toEqual({});
    expect(noCookieFetch).toHaveBeenCalledTimes(1);

    // Mirror host fallback: query2 returns HTML crumb + 503 quote, query1 succeeds for both
    const mirrorFetch = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === 'https://fc.yahoo.com') {
        return new Response('', { status: 404, headers: { 'set-cookie': 'A3=ck; Path=/' } });
      }
      if (url === 'https://query2.finance.yahoo.com/v1/test/getcrumb') {
        return new Response('<html>blocked</html>', { status: 200 });
      }
      if (url === 'https://query1.finance.yahoo.com/v1/test/getcrumb') {
        return new Response('mirror-crumb', { status: 200 });
      }
      if (url.startsWith('https://query2.finance.yahoo.com/v7/finance/quote')) {
        return new Response('rate limited', { status: 429 });
      }
      if (url.startsWith('https://query1.finance.yahoo.com/v7/finance/quote')) {
        return new Response(
          JSON.stringify({
            quoteResponse: {
              result: [
                {
                  symbol: 'NVDA',
                  regularMarketPrice: 152.3,
                  regularMarketChangePercent: 2.15,
                  regularMarketVolume: 30_000_000,
                  regularMarketTime: 1796161835,
                  marketCap: 3_700_000_000_000,
                  trailingPE: 48.5,
                  forwardPE: 33.2,
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    });
    const mirrorQuotes = await fetchYahooHoldingQuoteBatch([nvdaSpec], mirrorFetch);
    expect(mirrorQuotes.NVDA).toMatchObject({
      ticker: 'NVDA',
      price: 152.3,
      changePct1d: 2.15,
      marketCap: 3_700_000_000_000,
      trailingPe: 48.5,
      forwardPe: 33.2,
    });

    // Stale quote behind latest chart bar uses chart latest price & timestamp rather than regressing to older quote
    const dec17Close = Math.floor(Date.parse('2026-12-17T21:00:00Z') / 1000);
    const dec18Close = Math.floor(Date.parse('2026-12-18T21:00:00Z') / 1000);
    const behindParsed = parseYahooHoldingChart(
      nvdaSpec,
      {
        chart: {
          result: [
            {
              timestamp: [dec17Close, dec18Close],
              meta: { regularMarketPrice: 120, regularMarketVolume: 2_000_000, regularMarketTime: dec18Close },
              indicators: { quote: [{ close: [100, 120], volume: [1_000_000, 2_000_000] }] },
            },
          ],
        },
      },
      {
        ticker: 'NVDA',
        price: 99,
        changePct1d: -1,
        volume: 500_000,
        marketTime: dec17Close,
        marketCap: 3_500_000_000_000,
        trailingPe: 40,
        forwardPe: 30,
      },
      '2026-12-18T21:05:00.000Z',
    );
    expect(behindParsed?.price).toBe(120);
    expect(behindParsed?.asOf).toBe(new Date(dec18Close * 1000).toISOString());
    expect(behindParsed?.marketCap).toBe(3_500_000_000_000);

    // Malformed / insufficient chart payloads return null cleanly
    expect(parseYahooHoldingChart(nvdaSpec, null, undefined, '2026-12-18T00:00:00.000Z')).toBeNull();
    expect(parseYahooHoldingChart(nvdaSpec, [], undefined, '2026-12-18T00:00:00.000Z')).toBeNull();
    expect(
      parseYahooHoldingChart(nvdaSpec, { chart: { result: [] } }, undefined, '2026-12-18T00:00:00.000Z'),
    ).toBeNull();

    // Snapshot validator rejects malformed/corrupted payloads
    expect(isValidSectorHoldingsSnapshot(null)).toBe(false);
    expect(isValidSectorHoldingsSnapshot([])).toBe(false);
    expect(
      isValidSectorHoldingsSnapshot({
        sectorTicker: 'INVALID',
        items: [],
        fetchedAt: '2026-12-18T00:00:00.000Z',
        summary: {},
        valuationSummary: {},
      }),
    ).toBe(false);
    expect(
      isValidSectorHoldingsSnapshot(
        finalizeSectorHoldingsSnapshot('XLK', [behindParsed!], '2026-12-18T21:05:00.000Z', false),
      ),
    ).toBe(true);
  });

  it('falls back to mirror chart host on HTTP 200 error payloads, guards exported Yahoo builders/parsers, strengthens D1 snapshot validation, and avoids unhandled rejection in inflight dedupe', async () => {
    const xlkSpecs = getSectorHoldingSpecs('XLK');
    const nvdaSpec = xlkSpecs.find((s) => s.ticker === 'NVDA')!;
    const dec17Close = Math.floor(Date.parse('2026-12-17T21:00:00Z') / 1000);
    const dec18Close = Math.floor(Date.parse('2026-12-18T21:00:00Z') / 1000);
    const validChartPayload = {
      chart: {
        result: [
          {
            timestamp: [dec17Close, dec18Close],
            meta: { regularMarketPrice: 120, regularMarketVolume: 2_000_000, regularMarketTime: dec18Close },
            indicators: { quote: [{ close: [100, 120], volume: [1_000_000, 2_000_000] }] },
          },
        ],
      },
    };

    // 1) fetchYahooHoldingChartJson retries query2 when query1 returns HTTP 200 with chart error / empty result
    const chartUrls: string[] = [];
    const chartMirrorFetch = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      chartUrls.push(url);
      if (url.startsWith('https://query1.finance.yahoo.com/')) {
        return new Response(
          JSON.stringify({ chart: { result: null, error: { code: 'Internal Error' } } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify(validChartPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const recoveredJson = await sectorHoldingsYahoo.fetchYahooHoldingChartJson(
      nvdaSpec,
      chartMirrorFetch,
    );
    expect(chartUrls).toHaveLength(2);
    expect(chartUrls[0]).toContain('query1.finance.yahoo.com');
    expect(chartUrls[1]).toContain('query2.finance.yahoo.com');
    expect(
      parseYahooHoldingChart(nvdaSpec, recoveredJson, undefined, '2026-12-18T21:05:00.000Z')?.price,
    ).toBe(120);

    // 2) buildQuoteOnlyHoldingItem guards null/non-positive price, negative volume, out-of-range marketTime, and clones period objects
    expect(
      sectorHoldingsYahoo.buildQuoteOnlyHoldingItem(
        nvdaSpec,
        {
          ticker: 'NVDA',
          price: null,
          changePct1d: 1.5,
          volume: 1000,
          marketTime: dec18Close,
          marketCap: 3_000_000_000_000,
          trailingPe: 35,
          forwardPe: 25,
        },
        '2026-12-18T21:05:00.000Z',
      ),
    ).toBeNull();
    expect(
      sectorHoldingsYahoo.buildQuoteOnlyHoldingItem(
        nvdaSpec,
        {
          ticker: 'NVDA',
          price: -5,
          changePct1d: 1.5,
          volume: 1000,
          marketTime: dec18Close,
          marketCap: 3_000_000_000_000,
          trailingPe: 35,
          forwardPe: 25,
        },
        '2026-12-18T21:05:00.000Z',
      ),
    ).toBeNull();
    const safeQuoteItem = sectorHoldingsYahoo.buildQuoteOnlyHoldingItem(
      nvdaSpec,
      {
        ticker: 'NVDA',
        price: 125.5,
        changePct1d: Number.NaN,
        volume: -500,
        marketTime: 1e16,
        marketCap: -100,
        trailingPe: -5,
        forwardPe: 3000,
      },
      '2026-12-18T21:05:00.000Z',
    );
    expect(safeQuoteItem).not.toBeNull();
    expect(safeQuoteItem!.price).toBe(125.5);
    expect(safeQuoteItem!.asOf).toBe('2026-12-18T21:05:00.000Z');
    expect(safeQuoteItem!.periods['1d'].dollarVolume).toBe(0);
    expect(safeQuoteItem!.marketCap).toBeNull();
    expect(safeQuoteItem!.valuation).toBeUndefined();
    expect(safeQuoteItem!.periods['1d']).not.toBe(safeQuoteItem!.periods['1w']);
    expect(safeQuoteItem!.periods['1w']).not.toBe(safeQuoteItem!.periods['1m']);

    // 3) parseYahooHoldingChart ignores non-positive/NaN quoteMeta price, negative volume, and out-of-range marketTime
    const sanitizedChartItem = parseYahooHoldingChart(
      nvdaSpec,
      validChartPayload,
      {
        ticker: 'NVDA',
        price: 0,
        changePct1d: Number.NaN,
        volume: -1000,
        marketTime: 1e16,
        marketCap: -50,
        trailingPe: -10,
        forwardPe: 3000,
      },
      '2026-12-18T21:05:00.000Z',
    );
    expect(sanitizedChartItem).not.toBeNull();
    expect(sanitizedChartItem!.price).toBe(120);
    expect(sanitizedChartItem!.priceDisplay).toBe('$120.00');
    expect(sanitizedChartItem!.periods['1d'].returnPct).toBe(20);
    expect(sanitizedChartItem!.asOf).toBe(new Date(dec18Close * 1000).toISOString());
    expect(sanitizedChartItem!.marketCap).toBeNull();
    expect(sanitizedChartItem!.valuation).toBeUndefined();

    // 4) buildValuationData sanitizes invalid / out-of-range PE values cleanly
    expect(sectorHoldingsYahoo.buildValuationData(-5, 3000)).toBeUndefined();
    expect(sectorHoldingsYahoo.buildValuationData(-5, 22.456)).toEqual({
      trailingPe: null,
      trailingPeDisplay: null,
      forwardPe: 22.46,
      forwardPeDisplay: '22.5배',
    });

    // 5) isValidSectorHoldingsSnapshot rejects empty summary/valuationSummary and readCachedSectorHoldings rejects cross-sector mismatch
    expect(
      isValidSectorHoldingsSnapshot({
        sectorTicker: 'XLK',
        items: [],
        fetchedAt: '2026-12-18T00:00:00.000Z',
        summary: {},
        valuationSummary: {},
      }),
    ).toBe(false);
    const validSnap = finalizeSectorHoldingsSnapshot(
      'XLK',
      [sanitizedChartItem!],
      '2026-12-18T21:05:00.000Z',
      false,
    );
    expect(isValidSectorHoldingsSnapshot(validSnap)).toBe(true);
    expect(
      isValidSectorHoldingsSnapshot({
        ...validSnap,
        summary: { ...validSnap.summary, '1w': {} },
      }),
    ).toBe(false);
    expect(
      isValidSectorHoldingsSnapshot({
        ...validSnap,
        items: [{ ...validSnap.items[0]!, marketCap: -1 }],
      }),
    ).toBe(false);

    const db = createSeededTestD1();
    try {
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES ('sector_holdings_v1:XLE', ?, ?)
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
        )
        .bind(JSON.stringify(validSnap), validSnap.fetchedAt)
        .run();
      expect(await readCachedSectorHoldings(db, 'XLE')).toBeNull();

      // 6) In-flight deduplication cleanup never leaks unhandledRejection when an inner error rejects
      const unhandled: unknown[] = [];
      const onUnhandled = (reason: unknown) => {
        unhandled.push(reason);
      };
      process.on('unhandledRejection', onUnhandled);
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url === 'https://fc.yahoo.com') {
          return new Response('', { status: 404, headers: { 'set-cookie': 'A3=ck; Path=/' } });
        }
        if (url.includes('/v1/test/getcrumb')) {
          return new Response('crumb-ok', { status: 200 });
        }
        if (url.includes('/v7/finance/quote')) {
          return new Response(
            JSON.stringify({
              quoteResponse: {
                result: [
                  {
                    symbol: 'XOM',
                    regularMarketPrice: 115,
                    regularMarketChangePercent: 1.2,
                    regularMarketVolume: 1_000_000,
                    regularMarketTime: dec18Close,
                    marketCap: 490_000_000_000,
                    trailingPE: 14,
                    forwardPE: 13,
                  },
                ],
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response('chart down', { status: 503 });
      });
      try {
        const failingCtx = {
          waitUntil: () => {
            throw new Error('waitUntil failure');
          },
        } as unknown as ExecutionContext;
        await expect(
          loadSectorHoldings(db, 'XLE', { ctx: failingCtx }),
        ).rejects.toThrow('waitUntil failure');
        await new Promise((resolve) => setTimeout(resolve, 25));
        expect(unhandled).toEqual([]);
      } finally {
        fetchSpy.mockRestore();
        process.off('unhandledRejection', onUnhandled);
      }
    } finally {
      db.close();
    }
  });
});
