import { describe, expect, it, vi } from 'vitest';
import { readResponseJsonBounded, readResponseTextBounded } from '../src/lib/bounded-fetch.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { SECTOR_FLOW_SPECS } from '../src/lib/sector-flow.js';
import {
  fetchYahooTrailingPeBatch,
  finalizeSectorValuationSnapshot,
  formatPeDisplay,
  hasAnySectorValuation,
  isCompleteValuationSnapshot,
  isValidSectorValuationSnapshot,
  isValuationSnapshotFresh,
  loadSectorValuation,
  parseSsgaAsOfDate,
  parseSsgaFundValuation,
  parseYahooQuoteValuation,
  readCachedSectorValuation,
  sanitizePeValue,
  SECTOR_SSGA_PATHS,
} from '../src/lib/sector-valuation.js';

const ALL_TICKERS = SECTOR_FLOW_SPECS.map((s) => s.ticker);

function buildSsgaHtml(asOfText: string, fy1Value: string): string {
  return `
    <html>
      <body>
        <section data-fundComponent="true">
          <h2 class="comp-title">
            Fund Characteristics
            <span class="date">as of ${asOfText}</span>
          </h2>
          <div class="section-content">
            <table class="tb-keyvalue">
              <tbody>
                <tr>
                  <th class="label" scope="row">
                    Price/Earnings Ratio FY1
                    <div class="info-data"><p>Forecasted one year EPS</p></div>
                  </th>
                  <td class="data">${fy1Value}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </body>
    </html>
  `;
}

describe('Sector Valuation service (SSGA Forward PER + Yahoo Trailing PER + D1 cache)', () => {
  it('sanitizes and formats PER numbers while rejecting negative, zero, extreme, or placeholder values', () => {
    expect(sanitizePeValue('18.18')).toBe(18.18);
    expect(sanitizePeValue(9.994)).toBe(9.99);
    expect(sanitizePeValue('-')).toBeNull();
    expect(sanitizePeValue('N/A')).toBeNull();
    expect(sanitizePeValue(-5)).toBeNull();
    expect(sanitizePeValue(0)).toBeNull();
    expect(sanitizePeValue(999)).toBeNull();

    expect(formatPeDisplay(18.18)).toBe('18.2배');
    expect(formatPeDisplay(9.99)).toBe('10.0배');
    expect(formatPeDisplay(null)).toBeNull();
  });

  it('parses SSGA Fund Characteristics as-of date and FY1 Forward PER cleanly', () => {
    expect(parseSsgaAsOfDate('Dec 16 2026')).toEqual({ iso: '2026-12-16', display: '12.16' });
    expect(parseSsgaAsOfDate('Jan 5, 2027')).toEqual({ iso: '2027-01-05', display: '01.05' });
    expect(parseSsgaAsOfDate('2026-12-16')).toEqual({ iso: '2026-12-16', display: '12.16' });
    expect(parseSsgaAsOfDate('Feb 31, 2026')).toBeNull();
    expect(parseSsgaAsOfDate('2026-99-99')).toBeNull();

    const parsed = parseSsgaFundValuation(buildSsgaHtml('Dec 16 2026', '18.18'));
    expect(parsed).toEqual({
      forwardPe: 18.18,
      asOfDate: '2026-12-16',
      asOfDisplay: '12.16',
    });

    const missing = parseSsgaFundValuation(buildSsgaHtml('Dec 16 2026', '-'));
    expect(missing.forwardPe).toBeNull();
    expect(missing.asOfDisplay).toBe('12.16');
  });

  it('parses Yahoo v7 batch quote trailingPE payload and ignores invalid entries', () => {
    const parsed = parseYahooQuoteValuation({
      quoteResponse: {
        result: [
          { symbol: 'XLK', trailingPE: 25.46273 },
          { symbol: 'XLE', trailingPE: 12.93649 },
          { symbol: 'XLF', trailingPE: null },
          { symbol: 'XLB', trailingPE: -4.2 },
        ],
      },
    });
    expect(parsed).toEqual({
      XLK: 25.46,
      XLE: 12.94,
    });
  });

  it('computes 9-sector forward/trailing averages, min/max tickers, and below/above average counts', () => {
    const forwardMap: Record<string, number> = {
      XLK: 18.18,
      XLV: 20.96,
      XLF: 14.65,
      XLE: 9.99,
      XLI: 22.91,
      XLY: 22.5,
      XLU: 17.49,
      XLC: 14.0,
      XLB: 16.3,
    };
    const trailingMap: Record<string, number> = {
      XLK: 25.46,
      XLV: 30.41,
      XLF: 15.41,
      XLE: 12.94,
      XLI: 25.81,
      XLY: 24.12,
      XLU: 17.77,
      XLC: 16.06,
      XLB: 21.96,
    };

    const rawByTicker = Object.fromEntries(
      ALL_TICKERS.map((ticker) => [
        ticker,
        {
          ticker,
          forwardPe: forwardMap[ticker]!,
          forwardPeDisplay: formatPeDisplay(forwardMap[ticker]!),
          trailingPe: trailingMap[ticker]!,
          trailingPeDisplay: formatPeDisplay(trailingMap[ticker]!),
          asOfDate: '2026-12-16',
          asOfDisplay: '12.16',
        },
      ]),
    );

    const snapshot = finalizeSectorValuationSnapshot(
      ALL_TICKERS,
      rawByTicker,
      '2026-12-18T00:00:00.000Z',
      false,
    );

    expect(snapshot.summary).toMatchObject({
      avgForwardPe: 17.44,
      avgForwardPeDisplay: '17.4배',
      avgTrailingPe: 21.1,
      avgTrailingPeDisplay: '21.1배',
      lowestForwardTicker: 'XLE',
      highestForwardTicker: 'XLI',
      belowAvgCount: 4,
      aboveAvgCount: 5,
      asOfDate: '2026-12-16',
      asOfDisplay: '12.16',
    });
  });

  it('caches complete 9-sector valuation in D1 for 6h and preserves per-field fallback when one upstream fails', async () => {
    const db = createSeededTestD1();
    try {
      const forwardMap: Record<string, number> = {
        XLK: 18.18,
        XLV: 20.96,
        XLF: 14.65,
        XLE: 9.99,
        XLI: 22.91,
        XLY: 22.5,
        XLU: 17.49,
        XLC: 14.0,
        XLB: 16.3,
      };
      const trailingMap: Record<string, number> = {
        XLK: 25.46,
        XLV: 30.41,
        XLF: 15.41,
        XLE: 12.94,
        XLI: 25.81,
        XLY: 24.12,
        XLU: 17.77,
        XLC: 16.06,
        XLB: 21.96,
      };

      const fetchMock = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        for (const [ticker, path] of Object.entries(SECTOR_SSGA_PATHS)) {
          if (url.includes(path)) {
            return new Response(buildSsgaHtml('Dec 16 2026', String(forwardMap[ticker])), {
              status: 200,
              headers: { 'Content-Type': 'text/html' },
            });
          }
        }
        if (url === 'https://fc.yahoo.com') {
          return new Response('', {
            status: 404,
            headers: { 'set-cookie': 'A3=testcookie; Path=/; Domain=.yahoo.com' },
          });
        }
        if (url.includes('/v1/test/getcrumb')) {
          return new Response('test-crumb-123', { status: 200 });
        }
        if (url.includes('/v7/finance/quote')) {
          return new Response(
            JSON.stringify({
              quoteResponse: {
                result: ALL_TICKERS.map((symbol) => ({
                  symbol,
                  trailingPE: trailingMap[symbol],
                })),
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response('not found', { status: 404 });
      });

      const t0 = Date.parse('2026-12-18T00:00:00.000Z');
      const live = await loadSectorValuation(db, ALL_TICKERS, { fetchFn: fetchMock, nowMs: t0 });
      expect(live).not.toBeNull();
      expect(live!.stale).toBe(false);
      expect(live!.byTicker.XLK).toMatchObject({
        forwardPe: 18.18,
        forwardPeDisplay: '18.2배',
        trailingPe: 25.46,
        trailingPeDisplay: '25.5배',
      });
      expect(live!.summary.lowestForwardTicker).toBe('XLE');
      expect(live!.summary.highestForwardTicker).toBe('XLI');

      const persisted = await readCachedSectorValuation(db);
      expect(persisted?.byTicker.XLE?.forwardPeDisplay).toBe('10.0배');

      // Within 6-hour TTL -> served directly from D1 with zero HTTP calls
      fetchMock.mockClear();
      const cachedHit = await loadSectorValuation(db, ALL_TICKERS, {
        fetchFn: fetchMock,
        nowMs: t0 + 2 * 60 * 60 * 1000,
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(cachedHit?.stale).toBe(false);
      expect(cachedHit?.byTicker.XLK?.trailingPeDisplay).toBe('25.5배');

      // After 6-hour TTL: SSGA updates forward PE, Yahoo fails -> new forward PE + preserved cached trailing PE
      const partialFetch = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        for (const [ticker, path] of Object.entries(SECTOR_SSGA_PATHS)) {
          if (url.includes(path)) {
            const bumped = ticker === 'XLK' ? 19.5 : forwardMap[ticker]!;
            return new Response(buildSsgaHtml('Dec 17 2026', String(bumped)), { status: 200 });
          }
        }
        return new Response('rate limited', { status: 429 });
      });

      const merged = await loadSectorValuation(db, ALL_TICKERS, {
        fetchFn: partialFetch,
        nowMs: t0 + 7 * 60 * 60 * 1000,
      });
      expect(merged).not.toBeNull();
      expect(merged!.stale).toBe(true);
      expect(merged!.byTicker.XLK?.forwardPe).toBe(19.5);
      expect(merged!.byTicker.XLK?.forwardPeDisplay).toBe('19.5배');
      // Cached trailing PE preserved seamlessly
      expect(merged!.byTicker.XLK?.trailingPe).toBe(25.46);
      expect(merged!.summary.asOfDisplay).toBe('12.17');
    } finally {
      db.close();
    }
  });

  it('rejects future-dated cache skew, array summary, empty tickers, and cancels unread Yahoo bodies (RSI Cycle 46)', async () => {
    expect(
      isValidSectorValuationSnapshot({
        byTicker: {},
        summary: [],
        fetchedAt: '2026-12-20T00:00:00.000Z',
        stale: false,
      }),
    ).toBe(false);

    const futureSnap = finalizeSectorValuationSnapshot(
      ['XLK'],
      {
        XLK: {
          ticker: 'XLK',
          forwardPe: 20,
          forwardPeDisplay: '20.0배',
          trailingPe: 25,
          trailingPeDisplay: '25.0배',
        },
      },
      '2026-12-21T00:00:00.000Z',
      false,
    );
    expect(
      isValuationSnapshotFresh(futureSnap, ['XLK'], Date.parse('2026-12-20T00:00:00.000Z')),
    ).toBe(false);

    const spyFetch = vi.fn<typeof fetch>();
    expect(await loadSectorValuation(null, [], { fetchFn: spyFetch })).toBeNull();
    expect(spyFetch).not.toHaveBeenCalled();

    let cancelledBodies = 0;
    const trackCancel = (res: Response): Response => {
      const orig = res.body!.cancel.bind(res.body);
      res.body!.cancel = (reason?: unknown) => {
        cancelledBodies += 1;
        return orig(reason);
      };
      return res;
    };

    const yahooFetch = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === 'https://fc.yahoo.com') {
        return trackCancel(
          new Response('<html>redirect</html>', {
            status: 404,
            headers: { 'set-cookie': 'A3=abc; Path=/' },
          }),
        );
      }
      if (url.includes('/v1/test/getcrumb')) {
        return trackCancel(new Response('denied', { status: 429 }));
      }
      return trackCancel(new Response('err', { status: 500 }));
    });
    expect(await fetchYahooTrailingPeBatch(['XLK'], yahooFetch)).toEqual({});
    // cookieRes (1) + both query2/query1 crumbRes (2) must all be cancelled
    expect(cancelledBodies).toBe(3);
  });

  it('enforces bounded upstream reads on SSGA/Yahoo valuation and tolerates NaN nowMs/ttlMs (RSI Cycle 58)', async () => {
    // Direct bounded reader tests: invalid maxBytes, Content-Length overflow, and chunked stream overflow
    expect(await readResponseTextBounded(new Response('ok'), 0)).toBeNull();
    expect(await readResponseTextBounded(new Response('ok'), Number.NaN)).toBeNull();
    expect(
      await readResponseTextBounded(
        new Response('hello', { headers: { 'Content-Length': '9999' } }),
        10,
      ),
    ).toBeNull();
    expect(await readResponseJsonBounded(new Response('{"a":1}'), 100)).toEqual({ a: 1 });
    expect(await readResponseJsonBounded(new Response('not-json'), 100)).toBeNull();

    // Oversized >4 KiB Yahoo crumb is rejected safely
    const hugeCrumbFetch = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === 'https://fc.yahoo.com') {
        return new Response('', {
          status: 404,
          headers: { 'set-cookie': 'A3=abc; Path=/' },
        });
      }
      if (url.includes('/v1/test/getcrumb')) {
        return new Response('x'.repeat(8192), { status: 200 });
      }
      return new Response('err', { status: 500 });
    });
    expect(await fetchYahooTrailingPeBatch(['XLK'], hugeCrumbFetch)).toEqual({});

    // loadSectorValuation tolerates NaN nowMs / ttlMs without throwing RangeError
    const emptyVal = await loadSectorValuation(null, ['XLK'], {
      fetchFn: vi.fn<typeof fetch>(async () => new Response('fail', { status: 503 })),
      nowMs: Number.NaN,
      ttlMs: Number.NaN,
    });
    expect(emptyVal).toBeNull();

    // Prototype keys (e.g. toString/constructor) and malformed asOfDate are ignored cleanly (RSI Cycle 73)
    expect(parseSsgaAsOfDate('toString 15, 2026')).toBeNull();
    const protoSnap = finalizeSectorValuationSnapshot(
      ['toString', 'XLK'],
      {
        XLK: {
          ticker: 'XLK',
          forwardPe: 22.5,
          forwardPeDisplay: '22.5배',
          trailingPe: 27.1,
          trailingPeDisplay: '27.1배',
          asOfDate: 'invalid-date',
        },
      },
      '2026-12-20T00:00:00.000Z',
      false,
    );
    expect(Object.prototype.hasOwnProperty.call(protoSnap.byTicker, 'toString')).toBe(false);
    expect(Object.keys(protoSnap.byTicker)).toEqual(['XLK']);
    expect(protoSnap.byTicker.XLK?.asOfDate).toBeUndefined();
    expect(protoSnap.summary.asOfDate).toBeUndefined();

    // Rejects whitespace/control-char Yahoo crumbs and handles out-of-range finite nowMs (RSI Cycle 80)
    const badCrumbFetch = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === 'https://fc.yahoo.com') {
        return new Response('', {
          status: 404,
          headers: { 'set-cookie': 'A3=abc; Path=/' },
        });
      }
      if (url.includes('/v1/test/getcrumb')) {
        return new Response('crumb with\tcontrol', { status: 200 });
      }
      return new Response('should-not-call-quote', { status: 500 });
    });
    expect(await fetchYahooTrailingPeBatch(['XLK'], badCrumbFetch)).toEqual({});
    expect(badCrumbFetch.mock.calls.some(([u]) => String(u).includes('/v7/finance/quote'))).toBe(false);

    const overflowVal = await loadSectorValuation(null, ['XLK'], {
      fetchFn: vi.fn<typeof fetch>(async () => new Response('fail', { status: 503 })),
      nowMs: 1e20,
    });
    expect(overflowVal).toBeNull();

    // RSI Cycle 92: reject boolean/array coercion in sanitizePeValue, invalid calendar asOfDate,
    // prototype keys in parseYahooQuoteValuation, and enforce deterministic ticker tie-breaking
    expect(sanitizePeValue(true)).toBeNull();
    expect(sanitizePeValue([18])).toBeNull();
    expect(parseSsgaAsOfDate(123 as unknown as string)).toBeNull();
    expect(isValidSectorValuationSnapshot([])).toBe(false);

    const parsedQuote = parseYahooQuoteValuation({
      quoteResponse: {
        result: [
          { symbol: '__proto__', trailingPE: 18 },
          { symbol: 'bad symbol', trailingPE: 18 },
          { symbol: 'XLK', trailingPE: true },
          { symbol: 'XLF', trailingPE: 14.5 },
        ],
      },
    });
    expect(Object.keys(parsedQuote)).toEqual(['XLF']);

    const tiedA = finalizeSectorValuationSnapshot(
      ['XLK', 'XLF'],
      {
        XLK: {
          ticker: 'XLK',
          forwardPe: 15,
          forwardPeDisplay: '15.0배',
          trailingPe: null,
          trailingPeDisplay: null,
          asOfDate: '2026-02-31',
        },
        XLF: {
          ticker: 'XLF',
          forwardPe: 15,
          forwardPeDisplay: '15.0배',
          trailingPe: null,
          trailingPeDisplay: null,
          asOfDate: '2026-12-15',
        },
      },
      '2026-12-20T00:00:00.000Z',
      false,
    );
    const tiedB = finalizeSectorValuationSnapshot(
      ['XLF', 'XLK'],
      tiedA.byTicker,
      '2026-12-20T00:00:00.000Z',
      false,
    );
    expect(tiedA.byTicker.XLK?.asOfDate).toBeUndefined();
    expect(tiedA.summary.asOfDate).toBe('2026-12-15');
    expect(tiedA.summary.lowestForwardTicker).toBe('XLF');
    expect(tiedA.summary.highestForwardTicker).toBe('XLF');
    expect(tiedB.summary.lowestForwardTicker).toBe('XLF');
    expect(tiedB.summary.highestForwardTicker).toBe('XLF');

    // RSI Cycle 108: non-array tickers, nullish byTickerInput, non-string asOfDisplay, and nullish helpers
    const safeEmpty = finalizeSectorValuationSnapshot(
      null as unknown as string[],
      null as unknown as Record<string, never>,
      '2026-12-20T00:00:00.000Z',
      false,
    );
    expect(safeEmpty.byTicker).toEqual({});
    const nonStrDisplay = finalizeSectorValuationSnapshot(
      ['XLK'],
      {
        XLK: {
          ticker: 'XLK',
          forwardPe: 20,
          forwardPeDisplay: '20.0배',
          trailingPe: null,
          trailingPeDisplay: null,
          asOfDate: '2026-12-15',
          asOfDisplay: 1215 as unknown as string,
        },
      },
      '2026-12-20T00:00:00.000Z',
      false,
    );
    expect(nonStrDisplay.byTicker.XLK?.asOfDisplay).toBe('12.15');
    expect(hasAnySectorValuation({ byTicker: null } as unknown as Parameters<typeof hasAnySectorValuation>[0])).toBe(false);
    expect(isCompleteValuationSnapshot({ byTicker: {} } as unknown as Parameters<typeof isCompleteValuationSnapshot>[0], [])).toBe(false);
    expect(isValuationSnapshotFresh(null as unknown as Parameters<typeof isValuationSnapshotFresh>[0], ['XLK'], Date.now())).toBe(false);
  });
});
