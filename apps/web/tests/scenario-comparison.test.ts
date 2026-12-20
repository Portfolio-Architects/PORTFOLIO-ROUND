import { describe, expect, it } from 'vitest';
import {
  alignNormalizedSeries,
  alignPostPublishSeries,
  buildNicePercentAxis,
  formatReturnPct,
  selectComparisonStocks,
} from '../src/lib/scenario-comparison.js';
import {
  computeChallengeOutcome,
  formatSignedPct,
} from '../src/lib/share/share-codec-core.js';

describe('scenario-comparison utilities', () => {
  it('prioritizes pairing benefit and pressure listed stocks up to maxCount', () => {
    const selected = selectComparisonStocks(
      [
        { tvSymbol: 'KRX:009150', nameKo: '삼성전기', impactDirection: 'benefit', entityType: 'listed_stock' },
        { tvSymbol: 'TSE:6981', nameKo: '무라타 제작소', impactDirection: 'benefit', entityType: 'listed_stock' },
        { tvSymbol: 'NASDAQ:AAPL', nameKo: '애플', impactDirection: 'pressure', entityType: 'listed_stock' },
        { tvSymbol: 'KRX:001820', nameKo: '삼화콘덴서', impactDirection: 'watch', entityType: 'listed_stock' },
        { tvSymbol: '', nameKo: '비상장사', impactDirection: 'benefit', entityType: 'contextual_entity' },
      ],
      3,
    );

    expect(selected.map((s) => s.tvSymbol)).toEqual(['KRX:009150', 'TSE:6981', 'NASDAQ:AAPL']);
    expect(selected.map((s) => s.impactDirection)).toEqual(['benefit', 'benefit', 'pressure']);
  });

  it('aligns cross-market trading calendars with forward-fill and common 0.0% start', () => {
    const chart = alignNormalizedSeries(
      [
        {
          tvSymbol: 'KRX:009150',
          nameKo: '삼성전기',
          impactDirection: 'benefit',
          points: [
            { date: '2026-11-01', close: 100 },
            { date: '2026-11-03', close: 120 },
            { date: '2026-11-05', close: 150 },
          ],
        },
        {
          tvSymbol: 'NASDAQ:AAPL',
          nameKo: '애플',
          impactDirection: 'pressure',
          points: [
            { date: '2026-11-02', close: 200 },
            { date: '2026-11-04', close: 210 },
          ],
        },
      ],
      '1m',
    );

    expect(chart).not.toBeNull();
    // Earliest date where BOTH have a close at/before date is 2026-11-02
    expect(chart!.dates).toEqual(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05']);
    // Both start at exact 0.0%
    expect(chart!.series[0]!.returns).toEqual([0, 20, 20, 50]);
    expect(chart!.series[1]!.returns).toEqual([0, 0, 5, 5]);
    expect(chart!.series[0]!.dashed).toBe(false);
    expect(chart!.series[1]!.dashed).toBe(true);
    expect(chart!.yTicks).toContain(0);
  });

  it('avoids oversized empty space below zero when one stock surges strongly', () => {
    const axis = buildNicePercentAxis(-12, 700);
    expect(axis.yTicks).toContain(0);
    expect(axis.axisMin).toBeGreaterThan(-60);
    expect(axis.axisMax).toBeGreaterThanOrEqual(700);
    expect(formatReturnPct(368.04)).toBe('+368.0%');
    expect(formatReturnPct(-17.82)).toBe('-17.8%');
  });

  it('tracks returns strictly from publishedDate onward (including weekend anchor forward-fill)', () => {
    const chart = alignPostPublishSeries(
      [
        {
          tvSymbol: 'KRX:009150',
          nameKo: '삼성전기',
          impactDirection: 'benefit',
          points: [
            { date: '2026-11-30', close: 915000 },
            { date: '2026-12-01', close: 941000 },
            { date: '2026-12-02', close: 995000 },
            { date: '2026-12-03', close: 1060000 },
          ],
        },
        {
          tvSymbol: 'NASDAQ:AAPL',
          nameKo: '애플',
          impactDirection: 'pressure',
          points: [
            { date: '2026-11-30', close: 354 },
            { date: '2026-12-01', close: 351.19 },
            { date: '2026-12-02', close: 350.95 },
          ],
        },
      ],
      '2026-12-01',
    );

    expect(chart).not.toBeNull();
    expect(chart!.anchoredAtPublish).toBe(true);
    expect(chart!.dates).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    // 2026-12-01 baseline is exact 0%, 12-03 is +12.6% for SEMCO, -0.1% for AAPL
    expect(chart!.series[0]!.returns).toEqual([0, 5.7, 12.6]);
    expect(chart!.series[1]!.returns).toEqual([0, -0.1, -0.1]);
  });

  it('handles day-0 publication cleanly when no subsequent trading day has closed yet', () => {
    const chart = alignPostPublishSeries(
      [
        {
          tvSymbol: 'KRX:009150',
          nameKo: '삼성전기',
          impactDirection: 'benefit',
          points: [
            { date: '2026-12-02', close: 995000 },
            { date: '2026-12-03', close: 1060000 },
          ],
        },
        {
          tvSymbol: 'NASDAQ:AAPL',
          nameKo: '애플',
          impactDirection: 'pressure',
          points: [
            { date: '2026-12-01', close: 351.19 },
            { date: '2026-12-02', close: 350.95 },
          ],
        },
      ],
      '2026-12-03',
    );

    expect(chart).not.toBeNull();
    expect(chart!.dates).toEqual(['2026-12-03']);
    expect(chart!.series[0]!.returns).toEqual([0]);
    expect(chart!.series[1]!.returns).toEqual([0]);
  });

  it('caps extreme percent axis ticks and guards non-finite share formatting (RSI Cycle 37)', () => {
    const extremeAxis = buildNicePercentAxis(-50, 25_000);
    expect(extremeAxis.yTicks.length).toBeLessThanOrEqual(8);
    expect(extremeAxis.yTicks).toContain(0);
    expect(extremeAxis.axisMax).toBeGreaterThanOrEqual(25_000);

    expect(formatSignedPct(Number.POSITIVE_INFINITY)).toBe('0%');
    expect(formatSignedPct(Number.NEGATIVE_INFINITY)).toBe('0%');
    expect(formatSignedPct(Number.NaN)).toBe('0%');
    expect(computeChallengeOutcome(Number.NaN, 10000)).toBe('tie');
    expect(computeChallengeOutcome(10000, Number.POSITIVE_INFINITY)).toBe('tie');
  });

  it('guards maxCount <= 0 / NaN in selectComparisonStocks and unexpected runtime range or invalid date in alignNormalizedSeries (RSI Cycle 50)', () => {
    const sample = [
      { tvSymbol: 'KRX:009150', nameKo: '삼성전기', impactDirection: 'benefit' as const, entityType: 'listed_stock' },
      { tvSymbol: 'NASDAQ:AAPL', nameKo: '애플', impactDirection: 'pressure' as const, entityType: 'listed_stock' },
      { tvSymbol: 'KRX:001820', nameKo: '삼화콘덴서', impactDirection: 'watch' as const, entityType: 'listed_stock' },
    ];
    expect(selectComparisonStocks(sample, 0)).toEqual([]);
    expect(selectComparisonStocks(sample, -3)).toEqual([]);
    expect(selectComparisonStocks(sample, Number.NaN)).toHaveLength(3);

    const chart = alignNormalizedSeries(
      [
        {
          tvSymbol: 'KRX:009150',
          nameKo: '삼성전기',
          impactDirection: 'benefit',
          points: [
            { date: '2026-11-01', close: 100 },
            { date: '2026-11-05', close: 110 },
          ],
        },
        {
          tvSymbol: 'NASDAQ:AAPL',
          nameKo: '애플',
          impactDirection: 'pressure',
          points: [
            { date: '2026-11-01', close: 200 },
            { date: '2026-11-05', close: 190 },
          ],
        },
      ],
      'invalid_range' as unknown as '3m',
    );
    expect(chart).not.toBeNull();
    expect(chart!.dates).toEqual(['2026-11-01', '2026-11-05']);

    // Extreme finite spans must never hang buildNicePercentAxis or overflow pct to Infinity (RSI Cycle 61)
    const extremeAxis = buildNicePercentAxis(-1e308, 1e308);
    expect(Number.isFinite(extremeAxis.axisMin)).toBe(true);
    expect(Number.isFinite(extremeAxis.axisMax)).toBe(true);
    expect(extremeAxis.yTicks.length).toBeGreaterThanOrEqual(1);
    expect(extremeAxis.yTicks.includes(0)).toBe(true);

    const overflowChart = alignNormalizedSeries(
      [
        {
          tvSymbol: 'KRX:009150',
          nameKo: '삼성전기',
          impactDirection: 'benefit',
          points: [
            { date: '2026-11-01', close: 1e-308 },
            { date: '2026-11-05', close: 1e308 },
          ],
        },
        {
          tvSymbol: 'NASDAQ:AAPL',
          nameKo: '애플',
          impactDirection: 'pressure',
          points: [
            { date: '2026-11-01', close: 100 },
            { date: '2026-11-05', close: 105 },
          ],
        },
      ],
      '3m',
    );
    expect(overflowChart).not.toBeNull();
    expect(overflowChart!.series.every((s) => s.returns.every((r) => Number.isFinite(r)))).toBe(
      true,
    );

    // Malformed non-ISO dates are filtered out instead of sorting past YYYY-MM-DD and poisoning cutoffDate (RSI Cycle 80)
    const noisyDateChart = alignNormalizedSeries(
      [
        {
          tvSymbol: 'KRX:000660',
          nameKo: 'SK하이닉스',
          impactDirection: 'benefit',
          points: [
            { date: '2026-11-01', close: 100 },
            { date: '2026-11-05', close: 110 },
            { date: 'invalid-date', close: 999 },
          ],
        },
        {
          tvSymbol: 'NASDAQ:AAPL',
          nameKo: '애플',
          impactDirection: 'pressure',
          points: [
            { date: '2026-11-01', close: 200 },
            { date: '2026-11-05', close: 190 },
          ],
        },
      ],
      '3m',
    );
    expect(noisyDateChart).not.toBeNull();
    expect(noisyDateChart!.dates).toEqual(['2026-11-01', '2026-11-05']);

    // Cycle 105: -0 return normalization and non-array/nullish runtime guards
    expect(selectComparisonStocks(null as unknown as never)).toEqual([]);
    expect(alignNormalizedSeries(null as unknown as never, '3m')).toBeNull();
    const tinyDrop = alignPostPublishSeries(
      [
        null as unknown as never,
        {
          tvSymbol: 'NASDAQ:NVDA',
          nameKo: '엔비디아',
          points: [
            { date: '2026-11-01', close: 10000 },
            { date: '2026-11-02', close: 9999 }, // -0.01% -> rounds to 0, never -0
          ],
        },
        {
          tvSymbol: 'NASDAQ:AMD',
          nameKo: 'AMD',
          points: [
            { date: '2026-11-01', close: 10000 },
            { date: '2026-11-02', close: 10000 },
          ],
        },
      ],
      12345 as unknown as string,
    );
    expect(tinyDrop).not.toBeNull();
    expect(Object.is(tinyDrop!.series[0]!.latestReturnPct, 0)).toBe(true);
    expect(Object.is(tinyDrop!.series[0]!.returns[1], 0)).toBe(true);
  });
});
