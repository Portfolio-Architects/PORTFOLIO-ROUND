import { describe, expect, it } from 'vitest';
import {
  alignNormalizedSeries,
  alignPostPublishSeries,
  buildNicePercentAxis,
  formatReturnPct,
  selectComparisonStocks,
} from '../src/lib/scenario-comparison.js';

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
});
