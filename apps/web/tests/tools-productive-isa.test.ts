import { describe, expect, it } from 'vitest';
import { countReadableChars, hasMarkdownTableOrChart } from '@second-order/shared';
import { PRODUCTIVE_ISA_GUIDE } from '../src/data/tools/productive-isa-guide.js';
import { FORBIDDEN_AI_PHRASES } from '../src/lib/investor-life/quality-rules.js';
import { renderSafeMarkdown } from '../src/lib/markdown.js';
import {
  calculateProductiveIsa,
  parseProductiveIsaQuery,
  PRODUCTIVE_ISA_ANNUAL_CAP_KRW,
  YOUTH_ISA_DEDUCTION_MAX_KRW,
} from '../src/lib/tools/productive-isa.js';

describe('tools/productive-isa — 2027 Productive Finance ISA eligibility, youth deduction & 2-account split', () => {
  it('evaluates youth tier with military age deduction up to 6 years and 7,500만 salary cap', () => {
    const eligibleWithMilitary = calculateProductiveIsa({
      age: 39,
      militaryYears: 5, // effective age 34 -> eligible!
      salaryMan: 7_500,
      finTaxSubject: false,
      annualBudgetMan: 3_000,
      usEtfSharePct: 30,
      dividendYieldPct: 4.5,
      years: 5,
    });
    expect(eligibleWithMilitary.eligibility.tier).toBe('youth');
    expect(eligibleWithMilitary.eligibility.effectiveAge).toBe(34);
    // Domestic target = 2,100만 -> capped at 2,000만 annual cap -> 10% = 200만 max deduction
    expect(eligibleWithMilitary.allocation.annualToProductiveIsaKrw).toBe(PRODUCTIVE_ISA_ANNUAL_CAP_KRW);
    expect(eligibleWithMilitary.annualYouthDeductionBaseKrw).toBe(YOUTH_ISA_DEDUCTION_MAX_KRW);
    expect(eligibleWithMilitary.annualYouthTaxSavingKrw).toBeGreaterThan(300_000);
    expect(eligibleWithMilitary.advantageVsSingleIsaKrw).toBeGreaterThan(0);

    // Over 7,500만 salary -> national_growth (no youth deduction, still eligible for tax-free 2억 cap)
    const overSalary = calculateProductiveIsa({
      age: 30,
      militaryYears: 0,
      salaryMan: 8_000,
      finTaxSubject: false,
      annualBudgetMan: 3_000,
      usEtfSharePct: 40,
      dividendYieldPct: 4.5,
      years: 5,
    });
    expect(overSalary.eligibility.tier).toBe('national_growth');
    expect(overSalary.annualYouthDeductionBaseKrw).toBe(0);
    expect(overSalary.eligibility.existingIsaTaxFreeLimitKrw).toBe(2_000_000);
  });

  it('blocks Productive ISA when subject to financial income comprehensive taxation in last 3 years', () => {
    const blocked = calculateProductiveIsa({
      age: 32,
      salaryMan: 5_000,
      finTaxSubject: true,
      annualBudgetMan: 2_400,
      usEtfSharePct: 50,
    });
    expect(blocked.eligibility.eligibleForProductiveIsa).toBe(false);
    expect(blocked.eligibility.tier).toBe('ineligible');
    expect(blocked.allocation.annualToProductiveIsaKrw).toBe(0);
    expect(blocked.cumulativeYouthTaxSavingKrw).toBe(0);
  });

  it('never allocates US ETF share into Productive ISA (us_pct=100 yields 0 productive allocation)', () => {
    const usOnly = calculateProductiveIsa({
      age: 29,
      salaryMan: 4_800,
      finTaxSubject: false,
      annualBudgetMan: 2_000,
      usEtfSharePct: 100,
      dividendYieldPct: 4.0,
      years: 5,
    });
    expect(usOnly.allocation.annualToProductiveIsaKrw).toBe(0);
    expect(usOnly.allocation.annualToExistingIsaKrw).toBe(20_000_000);
    expect(usOnly.scenarios.dualTrack.netAfterTaxKrw).toBe(
      usOnly.scenarios.existingIsaOnly.netAfterTaxKrw,
    );
    expect(usOnly.caveats.some((c) => c.includes('100%'))).toBe(true);
  });

  it('respects lifetime caps (1억 Existing ISA + 2억 Productive ISA) over long horizons', () => {
    const longRun = calculateProductiveIsa({
      age: 30,
      salaryMan: 5_000,
      finTaxSubject: false,
      annualBudgetMan: 4_000,
      usEtfSharePct: 50,
      dividendYieldPct: 4.0,
      years: 12,
    });
    expect(longRun.allocation.totalExistingIsaPrincipalKrw).toBe(100_000_000);
    expect(longRun.allocation.totalProductiveIsaPrincipalKrw).toBe(200_000_000);
    expect(longRun.scenarios.dualTrack.netAfterTaxKrw).toBeGreaterThan(
      longRun.scenarios.existingIsaOnly.netAfterTaxKrw,
    );
    expect(parseProductiveIsaQuery(new URLSearchParams('age=bad&fin_tax=maybe'))).toBeNull();
  });

  it('passes AGENTS.md writing, markdown rendering, length (>=1,600 chars), table/chart & FAQ checks', () => {
    const charCount = countReadableChars(PRODUCTIVE_ISA_GUIDE.fullMarkdown);
    expect(charCount).toBeGreaterThanOrEqual(1600);
    expect(charCount).toBeLessThanOrEqual(3200);
    expect(hasMarkdownTableOrChart(PRODUCTIVE_ISA_GUIDE.fullMarkdown).hasTable).toBe(true);
    expect(PRODUCTIVE_ISA_GUIDE.faqs).toHaveLength(6);

    const p1 = renderSafeMarkdown(PRODUCTIVE_ISA_GUIDE.part1Markdown);
    const p2 = renderSafeMarkdown(PRODUCTIVE_ISA_GUIDE.part2Markdown);
    const full = renderSafeMarkdown(PRODUCTIVE_ISA_GUIDE.fullMarkdown);
    for (const html of [p1.html, p2.html, full.html]) {
      expect(html).not.toContain('**');
      expect(html).not.toContain('==');
      expect(html).toContain('<strong>');
      expect(html).toContain('<u><strong>');
    }
    expect(p2.html).toContain('data-editorial-chart="bar"');

    expect(PRODUCTIVE_ISA_GUIDE.title).not.toMatch(/[—:·'‘’]/);
    expect(PRODUCTIVE_ISA_GUIDE.seoTitle).not.toMatch(/[—:·'‘’]/);
    for (const h of [...p1.toc, ...p2.toc]) {
      expect(h.text).not.toMatch(/[—:·'‘’]/);
    }
    for (const faq of PRODUCTIVE_ISA_GUIDE.faqs) {
      expect(faq.question).not.toMatch(/[—:·'‘’]/);
      expect(faq.answer.length).toBeGreaterThan(30);
    }

    const allText = [
      PRODUCTIVE_ISA_GUIDE.title,
      PRODUCTIVE_ISA_GUIDE.seoTitle,
      PRODUCTIVE_ISA_GUIDE.subtitle,
      PRODUCTIVE_ISA_GUIDE.seoDescription,
      PRODUCTIVE_ISA_GUIDE.fullMarkdown,
      ...PRODUCTIVE_ISA_GUIDE.faqs.map((f) => `${f.question} ${f.answer}`),
    ].join('\n');
    for (const phrase of FORBIDDEN_AI_PHRASES) {
      expect(allText, `forbidden phrase: ${phrase}`).not.toContain(phrase);
    }
  });
});
