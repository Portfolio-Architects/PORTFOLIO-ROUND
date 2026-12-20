import { describe, expect, it, vi } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { SECTOR_FLOW_SPECS } from '../src/lib/sector-flow.js';
import {
  finalizeSectorValuationSnapshot,
  formatPeDisplay,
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
});
