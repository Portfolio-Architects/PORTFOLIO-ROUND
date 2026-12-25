import { describe, expect, it } from 'vitest';
import { countReadableChars, hasMarkdownTableOrChart } from '@second-order/shared';
import { DEPENDENT_1M_CHECK_GUIDE } from '../src/data/tools/dependent-1m-check-guide.js';
import { FORBIDDEN_AI_PHRASES } from '../src/lib/investor-life/quality-rules.js';
import { renderSafeMarkdown } from '../src/lib/markdown.js';
import {
  ALLOWED_MARGINAL_RATES,
  calculateDependent1mCheck,
  computeChildTaxCreditKrw,
  parseDependent1mCheckQuery,
} from '../src/lib/tools/dependent-1m-check.js';

describe('tools/dependent-1m-check — 2026 NTA 1M dependent income threshold, TLH & exceptions', () => {
  it('flags 100만~250만 tax-free trap band accurately (180만 child gain -> CGT 0, basic+child credit lost)', () => {
    const res = calculateDependent1mCheck({
      relation: 'child',
      childCount: 1,
      gainMan: 180,
      lossMan: 0,
      dividendMan: 0,
      otherIncomeMan: 0,
      marginalRatePct: 26.4,
      medicalMan: 100,
      tuitionMan: 0,
    });
    expect(res.foreignStockNetGainKrw).toBe(1_800_000);
    expect(res.foreignStockCgtKrw).toBe(0);
    expect(res.isDisqualified).toBe(true);
    expect(res.isTaxFreeTrapBand).toBe(true);
    expect(res.lostBasicDeductionTaxKrw).toBe(396_000); // 150만 × 26.4%
    expect(res.lostChildCreditKrw).toBe(250_000); // 1명 25만
    expect(res.totalConfirmedYearEndLossKrw).toBe(646_000);
    expect(res.cgtSavedOver1mBandKrw).toBe(176_000); // 80만 × 22%
    expect(res.netHouseholdImpactKrw).toBe(-470_000);
    expect(res.canFixWithTlh).toBe(true);
    expect(res.additionalTlhNeededKrw).toBe(800_000);
  });

  it('respects exact 100만 boundary and 2,000만 separate-taxed dividend exclusion', () => {
    const safeAt100m = calculateDependent1mCheck({
      relation: 'spouse',
      gainMan: 150,
      lossMan: 50, // net = 100만
      dividendMan: 2_000, // <= 2,000만 separate taxed -> excluded!
      otherIncomeMan: 0,
    });
    expect(safeAt100m.foreignStockNetGainKrw).toBe(1_000_000);
    expect(safeAt100m.dividendSeparateExempt).toBe(true);
    expect(safeAt100m.countedDividendKrw).toBe(0);
    expect(safeAt100m.countedTotalIncomeKrw).toBe(1_000_000);
    expect(safeAt100m.isDisqualified).toBe(false);
    expect(safeAt100m.additionalTlhNeededKrw).toBe(0);

    const overDiv20m = calculateDependent1mCheck({
      relation: 'spouse',
      gainMan: 0,
      lossMan: 0,
      dividendMan: 2_010, // > 2,000만 comprehensive -> fully counted!
      otherIncomeMan: 0,
    });
    expect(overDiv20m.dividendSeparateExempt).toBe(false);
    expect(overDiv20m.countedDividendKrw).toBe(20_100_000);
    expect(overDiv20m.isDisqualified).toBe(true);
    expect(overDiv20m.canFixWithTlh).toBe(false);
    expect(overDiv20m.additionalTlhNeededKrw).toBeNull();
  });

  it('computes child tax credit progression (1: 25만, 2: 55만, 3+: +40만) and all 8 marginal rates', () => {
    expect(computeChildTaxCreditKrw(0)).toBe(0);
    expect(computeChildTaxCreditKrw(1)).toBe(250_000);
    expect(computeChildTaxCreditKrw(2)).toBe(550_000);
    expect(computeChildTaxCreditKrw(3)).toBe(950_000);
    expect(computeChildTaxCreditKrw(4)).toBe(1_350_000);

    const child2Disq = calculateDependent1mCheck({
      relation: 'child',
      childCount: 2,
      gainMan: 250,
      marginalRatePct: 38.5,
    });
    expect(child2Disq.lostChildCreditKrw).toBe(300_000); // 55만 -> 25만
    expect(child2Disq.cgtSavedOver1mBandKrw).toBe(330_000); // max 150만 × 22%

    const child3Disq = calculateDependent1mCheck({
      relation: 'child',
      childCount: 3,
      gainMan: 250,
      marginalRatePct: 38.5,
    });
    expect(child3Disq.lostChildCreditKrw).toBe(400_000); // 95만 -> 55만

    for (const rate of ALLOWED_MARGINAL_RATES) {
      const r = calculateDependent1mCheck({
        relation: 'parent',
        gainMan: 150,
        marginalRatePct: rate,
      });
      expect(r.lostBasicDeductionTaxKrw).toBe(Math.round(1_500_000 * (rate / 100)));
      expect(r.lostChildCreditKrw).toBe(0);
    }

    // Scenario deep-links passing national marginal rates (e.g. bracket=24) map cleanly to local-inclusive rates
    const nationalPairs: ReadonlyArray<readonly [number, number]> = [
      [6, 6.6],
      [15, 16.5],
      [24, 26.4],
      [35, 38.5],
      [38, 41.8],
      [40, 44.0],
      [42, 46.2],
      [45, 49.5],
    ];
    for (const [nat, local] of nationalPairs) {
      const parsed = parseDependent1mCheckQuery(
        new URLSearchParams(`rel=child&child_count=1&gain=180&loss=0&bracket=${nat}`),
      );
      expect(parsed?.marginalRatePct).toBe(nat);
      expect(calculateDependent1mCheck(parsed).input.marginalRatePct).toBe(local);
    }
  });

  it('preserves medical and university tuition (900만 cap × 15%) exceptions even when disqualified', () => {
    const res = calculateDependent1mCheck({
      relation: 'child',
      childCount: 1,
      gainMan: 300,
      medicalMan: 200,
      tuitionMan: 1_200, // exceeds 900만 cap
    });
    expect(res.isDisqualified).toBe(true);
    expect(res.survivingMedicalMaxCreditKrw).toBe(300_000);
    expect(res.survivingTuitionCreditNationalKrw).toBe(1_350_000); // 900만 × 15%
    expect(res.survivingTuitionCreditWithLocalKrw).toBe(1_485_000); // 900만 × 16.5%

    const byId = Object.fromEntries(res.deductionItems.map((item) => [item.id, item.status]));
    expect(byId.basic).toBe('lost');
    expect(byId.child_credit).toBe('lost');
    expect(byId.cards_insurance_k12).toBe('lost');
    expect(byId.medical).toBe('survives');
    expect(byId.university_tuition).toBe('survives');
    expect(parseDependent1mCheckQuery(new URLSearchParams('rel=invalid&gain=-10'))).toBeNull();
  });

  it('passes AGENTS.md writing, markdown rendering, length (>=1,600 chars), table/chart & FAQ checks', () => {
    const charCount = countReadableChars(DEPENDENT_1M_CHECK_GUIDE.fullMarkdown);
    expect(charCount).toBeGreaterThanOrEqual(1600);
    expect(charCount).toBeLessThanOrEqual(3200);
    expect(hasMarkdownTableOrChart(DEPENDENT_1M_CHECK_GUIDE.fullMarkdown).hasTable).toBe(true);
    expect(DEPENDENT_1M_CHECK_GUIDE.faqs).toHaveLength(6);

    const p1 = renderSafeMarkdown(DEPENDENT_1M_CHECK_GUIDE.part1Markdown);
    const p2 = renderSafeMarkdown(DEPENDENT_1M_CHECK_GUIDE.part2Markdown);
    const full = renderSafeMarkdown(DEPENDENT_1M_CHECK_GUIDE.fullMarkdown);
    for (const html of [p1.html, p2.html, full.html]) {
      expect(html).not.toContain('**');
      expect(html).not.toContain('==');
      expect(html).toContain('<strong>');
      expect(html).toContain('<u><strong>');
    }
    expect(p2.html).toContain('data-editorial-chart="bar"');

    expect(DEPENDENT_1M_CHECK_GUIDE.title).not.toMatch(/[—:·'‘’]/);
    expect(DEPENDENT_1M_CHECK_GUIDE.seoTitle).not.toMatch(/[—:·'‘’]/);
    for (const h of [...p1.toc, ...p2.toc]) {
      expect(h.text).not.toMatch(/[—:·'‘’]/);
    }
    for (const faq of DEPENDENT_1M_CHECK_GUIDE.faqs) {
      expect(faq.question).not.toMatch(/[—:·'‘’]/);
      expect(faq.answer.length).toBeGreaterThan(30);
    }

    const allText = [
      DEPENDENT_1M_CHECK_GUIDE.title,
      DEPENDENT_1M_CHECK_GUIDE.seoTitle,
      DEPENDENT_1M_CHECK_GUIDE.subtitle,
      DEPENDENT_1M_CHECK_GUIDE.seoDescription,
      DEPENDENT_1M_CHECK_GUIDE.fullMarkdown,
      ...DEPENDENT_1M_CHECK_GUIDE.faqs.map((f) => `${f.question} ${f.answer}`),
    ].join('\n');
    for (const phrase of FORBIDDEN_AI_PHRASES) {
      expect(allText, `forbidden phrase: ${phrase}`).not.toContain(phrase);
    }
  });
});
