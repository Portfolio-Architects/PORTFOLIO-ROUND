import { describe, expect, it } from 'vitest';
import { countReadableChars, hasMarkdownTableOrChart } from '@second-order/shared';
import { US_ETF_REAL_COST_GUIDE } from '../src/data/tools/us-etf-real-cost-guide.js';
import { FORBIDDEN_AI_PHRASES } from '../src/lib/investor-life/quality-rules.js';
import { renderSafeMarkdown } from '../src/lib/markdown.js';
import {
  calculateUsEtfRealCost,
  parseUsEtfRealCostQuery,
  US_ETF_INDEX_SPECS,
} from '../src/lib/tools/us-etf-real-cost.js';

describe('tools/us-etf-real-cost — 2026 KOFIA dataset, fee drag & account after-tax math', () => {
  it('matches all 14 verified 2026 unhedged ETF surface TER and real expense ratios exactly', () => {
    const sp = Object.fromEntries(
      US_ETF_INDEX_SPECS.sp500.products.map((p) => [p.providerId, [p.surfaceTerPct, p.realCostPct]]),
    );
    expect(sp).toEqual({
      ace: [0.0047, 0.085],
      tiger: [0.0068, 0.095],
      rise: [0.0047, 0.097],
      kodex: [0.0062, 0.108],
      sol: [0.05, 0.141],
    });

    const ndx = Object.fromEntries(
      US_ETF_INDEX_SPECS.nasdaq100.products.map((p) => [p.providerId, [p.surfaceTerPct, p.realCostPct]]),
    );
    expect(ndx).toEqual({
      ace: [0.0062, 0.127],
      rise: [0.0062, 0.128],
      tiger: [0.0068, 0.142],
      sol: [0.05, 0.184],
      kodex: [0.0062, 0.185],
    });

    const div = Object.fromEntries(
      US_ETF_INDEX_SPECS.us_dividend.products.map((p) => [p.providerId, [p.surfaceTerPct, p.realCostPct]]),
    );
    expect(div).toEqual({
      tiger: [0.01, 0.108],
      ace: [0.01, 0.146],
      sol: [0.01, 0.165],
      kodex: [0.0099, 0.175],
    });
  });

  it('orders providers ascending by real expense ratio and computes monotonic cumulative fee drag', () => {
    for (const indexId of ['sp500', 'nasdaq100', 'us_dividend'] as const) {
      const res = calculateUsEtfRealCost({
        indexId,
        monthlyMan: 50,
        horizonYears: 15,
        salaryBracket: 'under_50m',
      });
      expect(res.asOf).toBe('2026-12-25');
      expect(res.totalPrincipalKrw).toBe(90_000_000);
      expect(res.rows[0]!.gapVsCheapestKrw).toBe(0);

      for (let i = 1; i < res.rows.length; i += 1) {
        expect(res.rows[i]!.realCostPct).toBeGreaterThanOrEqual(res.rows[i - 1]!.realCostPct);
        expect(res.rows[i]!.cumulativeRealFeeDragKrw).toBeGreaterThanOrEqual(
          res.rows[i - 1]!.cumulativeRealFeeDragKrw,
        );
      }

      // Tax-saving combo must outperform direct investing even after deducting KR ETF real expense ratio
      expect(res.accountAdvantageKrw).toBeGreaterThan(res.providerSpreadKrw);
      expect(res.accountVsProviderMultiple).toBeGreaterThan(2);
    }
  });

  it('reflects exact realCostPct differences between providers inside ISA/Pension accounts (no 0.1% rounding loss)', () => {
    const ace = calculateUsEtfRealCost({
      indexId: 'sp500',
      monthlyMan: 50,
      horizonYears: 15,
      salaryBracket: 'under_50m',
      providerId: 'ace',
    });
    const sol = calculateUsEtfRealCost({
      indexId: 'sp500',
      monthlyMan: 50,
      horizonYears: 15,
      salaryBracket: 'under_50m',
      providerId: 'sol',
    });
    const aceIsa = ace.accounts.find((a) => a.code === 'isa')!;
    const solIsa = sol.accounts.find((a) => a.code === 'isa')!;
    expect(aceIsa.netAfterTaxKrw).toBeGreaterThan(solIsa.netAfterTaxKrw);
    expect(ace.selectedRow.realToSurfaceMultiple).toBeCloseTo(18.1, 1);
  });

  it('gracefully clamps out-of-range inputs and falls back when provider does not exist in selected index', () => {
    const res = calculateUsEtfRealCost({
      indexId: 'us_dividend',
      providerId: 'rise', // RISE is not in the 4-provider US dividend Dow Jones table
      monthlyMan: 9999,
      horizonYears: 99,
    });
    expect(res.selectedRow.providerId).toBe('tiger');
    expect(res.input.monthlyMan).toBe(500);
    expect(res.input.horizonYears).toBe(30);
    expect(parseUsEtfRealCostQuery(new URLSearchParams('index=invalid&monthly=-5'))).toBeNull();
  });

  it('passes AGENTS.md writing, markdown rendering, length (>=1,600 chars), table/chart & FAQ checks', () => {
    const charCount = countReadableChars(US_ETF_REAL_COST_GUIDE.fullMarkdown);
    expect(charCount).toBeGreaterThanOrEqual(1600);
    expect(charCount).toBeLessThanOrEqual(3200);
    expect(hasMarkdownTableOrChart(US_ETF_REAL_COST_GUIDE.fullMarkdown).hasTable).toBe(true);
    expect(US_ETF_REAL_COST_GUIDE.faqs).toHaveLength(6);

    const p1 = renderSafeMarkdown(US_ETF_REAL_COST_GUIDE.part1Markdown);
    const p2 = renderSafeMarkdown(US_ETF_REAL_COST_GUIDE.part2Markdown);
    const full = renderSafeMarkdown(US_ETF_REAL_COST_GUIDE.fullMarkdown);
    for (const html of [p1.html, p2.html, full.html]) {
      expect(html).not.toContain('**');
      expect(html).not.toContain('==');
      expect(html).toContain('<strong>');
      expect(html).toContain('<u><strong>');
    }
    expect(p2.html).toContain('data-editorial-chart="bar"');

    expect(US_ETF_REAL_COST_GUIDE.title).not.toMatch(/[—:·'‘’]/);
    expect(US_ETF_REAL_COST_GUIDE.seoTitle).not.toMatch(/[—:·'‘’]/);
    for (const h of [...p1.toc, ...p2.toc]) {
      expect(h.text).not.toMatch(/[—:·'‘’]/);
    }
    for (const faq of US_ETF_REAL_COST_GUIDE.faqs) {
      expect(faq.question).not.toMatch(/[—:·'‘’]/);
      expect(faq.answer.length).toBeGreaterThan(30);
    }

    const allText = [
      US_ETF_REAL_COST_GUIDE.title,
      US_ETF_REAL_COST_GUIDE.seoTitle,
      US_ETF_REAL_COST_GUIDE.subtitle,
      US_ETF_REAL_COST_GUIDE.seoDescription,
      US_ETF_REAL_COST_GUIDE.fullMarkdown,
      ...US_ETF_REAL_COST_GUIDE.faqs.map((f) => `${f.question} ${f.answer}`),
    ].join('\n');
    for (const phrase of FORBIDDEN_AI_PHRASES) {
      expect(allText, `forbidden phrase: ${phrase}`).not.toContain(phrase);
    }
  });
});
