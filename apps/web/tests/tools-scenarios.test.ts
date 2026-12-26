import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  calculateDividendTax,
  calculateSimpleUsStockTax,
  computeDependentTrapLoss,
  computeFifoVsMovingAverageCase,
  computeIsaMaturity300mTransferCase,
  computePension600Irp300RefundCase,
  computeProductiveIsaAllocation,
  computeUsStockLossHarvestRebuyCase,
  computeUsStockSpouseGift30mCase,
  formatKrwPrecise,
  formatManApprox,
  simulateEtfRealCostAccumulation,
  simulateTaxSavingAccounts,
} from '../src/lib/scenarios/calculations.js';
import {
  computeDividend25mIsaSplitCase,
  computeSalary80mTaxSavingComboCase,
  computeSeniorParentDependentCliffCase,
  computeUsStockMayFiling20mCase,
} from '../src/lib/scenarios/jan2027-calculations.js';
import {
  buildScenarioPageJsonLd,
  getScenarioBySlug,
  getScenarioReadableText,
  getSiblingScenarios,
  listPublishedScenarios,
  listScenariosByCategory,
  SCENARIO_CATEGORIES,
} from '../src/lib/scenarios/catalog.js';
import {
  SCENARIO_MAX_PAIRWISE_JACCARD,
  SCENARIO_MIN_READABLE_CHARS,
  validateScenarioCatalog,
  validateSingleScenario,
} from '../src/lib/scenarios/validator.js';
import { parseDependent1mCheckQuery } from '../src/lib/tools/dependent-1m-check.js';
import { parseDividendTaxQuery } from '../src/lib/tools/dividend-tax.js';
import {
  parseTaxSavingAccountsPresetQuery,
  parseUsStockTaxPresetQuery,
} from '../src/lib/tools/tool-deeplink-presets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const EXPECTED_SCENARIO_MAP: ReadonlyArray<{ slug: string; calculatorHref: string }> = [
  { slug: 'us-stock-tax-gain-5m', calculatorHref: '/tools/us-stock-tax?gain=500&loss=0&split=1' },
  { slug: 'us-stock-tax-gain-10m', calculatorHref: '/tools/us-stock-tax?gain=1000&loss=300&tlh=1' },
  { slug: 'us-stock-tax-gain-30m', calculatorHref: '/tools/us-stock-tax?gain=3000&loss=0&gift=1' },
  { slug: 'us-stock-tax-fifo-vs-moving-average', calculatorHref: '/tools/us-stock-tax?gain=1400&loss=0' },
  {
    slug: 'dependent-1m-child-180m-trap',
    calculatorHref: '/tools/dependent-1m-check?rel=child&child_count=1&gain=180&loss=0&bracket=24',
  },
  {
    slug: 'us-etf-sp500-real-cost-5-providers',
    calculatorHref: '/tools/us-etf-real-cost?index=sp500&monthly=50&years=15',
  },
  {
    slug: 'us-etf-nasdaq100-real-cost-compare',
    calculatorHref: '/tools/us-etf-real-cost?index=nasdaq100&monthly=50&years=15',
  },
  {
    slug: 'us-etf-dividend-dow-isa-vs-pension',
    calculatorHref: '/tools/us-etf-real-cost?index=us_dividend&monthly=50&years=15',
  },
  {
    slug: 'productive-isa-youth-dual-account',
    calculatorHref: '/tools/productive-isa?age=29&salary=5500&annual=2000&us_pct=60',
  },
  {
    slug: 'productive-isa-us-etf-investor-split',
    calculatorHref: '/tools/productive-isa?age=38&salary=7000&annual=2000&us_pct=80',
  },
  {
    slug: 'dividend-tax-10m-nhis-dependent-cliff',
    calculatorHref: '/tools/dividend-tax?kr=600&us=600&int=0&other=0&ins=dependent',
  },
  {
    slug: 'dividend-tax-22m-employee-comprehensive',
    calculatorHref: '/tools/dividend-tax?kr=800&us=1400&int=0&other=5400&ins=employee',
  },
  {
    slug: 'tax-saving-pension-600-irp-300-refund',
    calculatorHref:
      '/tools/tax-saving-accounts?preset=sp500&bracket=band_50m_55m&monthly=80&years=15&strategy=pension_only&withdraw=pension_55',
  },
  {
    slug: 'tax-saving-isa-maturity-300m-transfer',
    calculatorHref:
      '/tools/tax-saving-accounts?preset=sp500&bracket=over_55m&monthly=150&years=15&strategy=combo_optimal&withdraw=pension_55',
  },
  {
    slug: 'us-stock-tax-loss-harvesting-rebuy',
    calculatorHref: '/tools/us-stock-tax?gain=500&loss=250&tlh=1&split=0&gift=0',
  },
  {
    slug: 'us-stock-tax-spouse-gift-30m',
    calculatorHref: '/tools/us-stock-tax?gain=3000&loss=0&tlh=0&split=0&gift=1',
  },
  {
    slug: 'us-stock-tax-may-filing-20m',
    calculatorHref: '/tools/us-stock-tax?gain=2000&loss=0',
  },
  {
    slug: 'tax-saving-salary-80m-combo',
    calculatorHref:
      '/tools/tax-saving-accounts?preset=sp500&bracket=over_55m&monthly=150&years=15&strategy=combo_optimal',
  },
  {
    slug: 'dependent-1m-parents-senior-cliff',
    calculatorHref: '/tools/dependent-1m-check?rel=parent&gain=160&loss=0&bracket=26.4',
  },
  {
    slug: 'dividend-tax-25m-isa-split',
    calculatorHref: '/tools/dividend-tax?kr=1200&us=1300&int=0&other=5400&ins=employee',
  },
];

describe('Programmatic utility scenarios catalog & automated anti-doorway quality gate', () => {
  it('publishes all 20 required high-intent scenarios across 5 categories with exact slugs and pre-filled calculator deep-links', () => {
    const scenarios = listPublishedScenarios();
    expect(scenarios).toHaveLength(20);
    expect(SCENARIO_CATEGORIES).toHaveLength(5);

    const taxSavingCategory = SCENARIO_CATEGORIES.find((cat) => cat.id === 'tax_saving_accounts');
    expect(taxSavingCategory).toMatchObject({
      id: 'tax_saving_accounts',
      label: '연금저축 IRP ISA 세액공제 전략',
      shortLabel: '절세계좌 세액공제',
      primaryToolHref: '/tools/tax-saving-accounts',
      primaryToolLabel: '절세계좌 조합 시뮬레이터',
    });

    const actualPairs = scenarios.map((s) => ({
      slug: s.slug,
      calculatorHref: s.calculatorHref,
    }));
    expect(actualPairs).toEqual(EXPECTED_SCENARIO_MAP);

    for (const expected of EXPECTED_SCENARIO_MAP) {
      const found = getScenarioBySlug(expected.slug);
      expect(found).not.toBeNull();
      expect(found?.canonicalPath).toBe(`/tools/scenarios/${expected.slug}`);
      expect(getSiblingScenarios(found!).length).toBeGreaterThanOrEqual(2);
    }

    expect(getScenarioBySlug('non-existent-scenario-slug')).toBeNull();
    expect(getScenarioBySlug('')).toBeNull();

    const groupedTotal = SCENARIO_CATEGORIES.reduce(
      (sum, cat) => sum + listScenariosByCategory(cat.id).length,
      0,
    );
    expect(groupedTotal).toBe(20);
    expect(listScenariosByCategory('tax_saving_accounts')).toHaveLength(3);
    expect(listScenariosByCategory('us_stock_tax')).toHaveLength(6);
    expect(listScenariosByCategory('acquisition_dependent')).toHaveLength(3);
    expect(listScenariosByCategory('productive_isa_dividend')).toHaveLength(5);
    expect(listScenariosByCategory('us_etf_cost')).toHaveLength(3);
  });

  it('passes every density, uniqueness (<0.45 Jaccard), official-source, structure, and AGENTS.md writing rule', () => {
    const scenarios = listPublishedScenarios();
    const audit = validateScenarioCatalog(scenarios);

    expect(audit.issues).toEqual([]);
    expect(audit.ok).toBe(true);
    expect(audit.scenarioCount).toBe(20);
    expect(audit.maxPairwiseJaccard).toBeLessThan(SCENARIO_MAX_PAIRWISE_JACCARD);

    const jan2027Slugs = new Set([
      'us-stock-tax-may-filing-20m',
      'tax-saving-salary-80m-combo',
      'dependent-1m-parents-senior-cliff',
      'dividend-tax-25m-isa-split',
    ]);
    for (const s of scenarios) {
      const text = getScenarioReadableText(s);
      expect(text.length, s.slug).toBeGreaterThanOrEqual(SCENARIO_MIN_READABLE_CHARS);
      if (jan2027Slugs.has(s.slug)) {
        expect(text.length, `${s.slug} >= 1400 chars`).toBeGreaterThanOrEqual(1_400);
        expect(text, `${s.slug} no unverified broker cutoff minutes`).not.toMatch(/09:50|05:50|16:50/);
      }
    }
  });

  it('mechanically catches doorway duplication, unapproved sources, thin copy, forbidden AI phrases, and decorative titles', () => {
    const valid = getScenarioBySlug('us-stock-tax-gain-5m')!;

    // 1. Doorway duplicate pair triggers pairwise_similarity >= 0.45
    const doorwayClone = {
      ...valid,
      slug: 'us-stock-tax-gain-5m-clone',
      canonicalPath: '/tools/scenarios/us-stock-tax-gain-5m-clone',
    };
    const dupAudit = validateScenarioCatalog([valid, doorwayClone]);
    expect(dupAudit.ok).toBe(false);
    expect(dupAudit.issues.some((i) => i.rule === 'pairwise_similarity')).toBe(true);

    // 2. Substring-spoofed official source domain must fail
    const badSource = {
      ...valid,
      officialSources: [
        {
          name: '위장 출처',
          url: 'https://nts.go.kr.evil-blog.com/tax',
          note: '승인되지 않은 위장 도메인',
        },
      ],
    };
    expect(validateSingleScenario(badSource).some((i) => i.rule === 'official_source')).toBe(true);

    // 3. Forbidden AI phrase + raw markdown + decorative punctuation
    const badStyle = {
      ...valid,
      title: '해외주식 양도세 — 지금 벌어지는 일',
      summary: '결국 **원시 마크다운**이 노출되고 공식이 깨졌다.',
    };
    const styleIssues = validateSingleScenario(badStyle);
    expect(styleIssues.some((i) => i.rule === 'decorative_punctuation')).toBe(true);
    expect(styleIssues.some((i) => i.rule === 'raw_markdown')).toBe(true);
    expect(styleIssues.some((i) => i.rule === 'forbidden_ai_phrase')).toBe(true);
  });

  it('keeps all scenario numbers 100% deterministically aligned with tax and investment calculation engines', () => {
    // Scenario 1: 500만 원 -> 55만 원 vs 2년 분할 0원
    const s1 = getScenarioBySlug('us-stock-tax-gain-5m')!;
    const c1 = calculateSimpleUsStockTax({
      grossGainKrw: 5_000_000,
      harvestableLossKrw: 0,
      enableTlh: false,
      enableTwoYearSplit: true,
      enableSpouseGift: false,
    });
    expect(c1.naiveTaxKrw).toBe(550_000);
    expect(c1.finalOptimizedTaxKrw).toBe(0);
    expect(s1.keyMetrics[0]?.value).toBe('55만 원');
    expect(s1.keyMetrics[1]?.value).toBe('0원');

    // Scenario 2: 1,000만 원 -> 165만 원, 손실 300만 통산 -> 99만 원 (66만 절감)
    const s2 = getScenarioBySlug('us-stock-tax-gain-10m')!;
    const c2 = calculateSimpleUsStockTax({
      grossGainKrw: 10_000_000,
      harvestableLossKrw: 3_000_000,
      enableTlh: true,
      enableTwoYearSplit: false,
      enableSpouseGift: false,
    });
    expect(c2.naiveTaxKrw).toBe(1_650_000);
    expect(c2.finalOptimizedTaxKrw).toBe(990_000);
    expect(c2.taxSavedKrw).toBe(660_000);
    expect(s2.keyMetrics[0]?.value).toBe('165만 원');
    expect(s2.keyMetrics[1]?.value).toBe('99만 원');

    // Scenario 3: 3,000만 원 -> 605만 원, 배우자 증여 -> 0원
    const s3 = getScenarioBySlug('us-stock-tax-gain-30m')!;
    const c3 = calculateSimpleUsStockTax({
      grossGainKrw: 30_000_000,
      harvestableLossKrw: 0,
      enableTlh: false,
      enableTwoYearSplit: false,
      enableSpouseGift: true,
      giftMarketValueKrw: 75_000_000,
    });
    expect(c3.naiveTaxKrw).toBe(6_050_000);
    expect(c3.finalOptimizedTaxKrw).toBe(0);
    expect(s3.keyMetrics[0]?.value).toBe('605만 원');
    expect(s3.keyMetrics[1]?.value).toBe('0원');

    // Scenario 4: FIFO 253만 vs Moving Average 99만 (diff 154만, full 300 shares = 407만)
    const s4 = getScenarioBySlug('us-stock-tax-fifo-vs-moving-average')!;
    const c4 = computeFifoVsMovingAverageCase({
      usdKrwRate: 1_400,
      tranches: [
        { priceUsd: 100, shares: 100 },
        { priceUsd: 150, shares: 100 },
        { priceUsd: 200, shares: 100 },
      ],
      sellPriceUsd: 200,
      sellShares: 100,
    });
    expect(c4.fifoPartialTaxKrw).toBe(2_530_000);
    expect(c4.movingAvgPartialTaxKrw).toBe(990_000);
    expect(c4.partialYearTaxDiffKrw).toBe(1_540_000);
    expect(c4.fullSaleTaxKrw).toBe(4_070_000);
    expect(s4.keyMetrics[0]?.value).toBe('253만 원');
    expect(s4.keyMetrics[1]?.value).toBe('99만 원');
    expect(s4.keyMetrics[2]?.value).toBe('154만 원');

    // Scenario 5: Child 180만 trap -> CGT 0, saved 17.6만 vs parent 26.4% loss 39.6만 + 27.5만 = 67.1만 (net -49.5만)
    const s5 = getScenarioBySlug('dependent-1m-child-180m-trap')!;
    const c5 = computeDependentTrapLoss({
      realizedGainKrw: 1_800_000,
      harvestableLossKrw: 0,
      parentMarginalNationalRatePct: 24,
      childCount: 1,
    });
    expect(c5.cgtPayableKrw).toBe(0);
    expect(c5.marginalCgtSavedOver1mKrw).toBe(176_000);
    expect(c5.basicDeductionTaxLossKrw).toBe(396_000);
    expect(c5.childCreditTaxLossKrw).toBe(250_000);
    expect(c5.totalMinYearEndLossKrw).toBe(646_000);
    expect(c5.netHouseholdLossKrw).toBe(470_000);
    expect(s5.keyMetrics[1]?.value).toBe('64만 6,000원');
    expect(s5.keyMetrics[2]?.value).toBe('47만 원');
    // 2 children losing 1 child loses marginal 55만 - 25만 = 30만 (not full 55만)
    const c5TwoChildren = computeDependentTrapLoss({
      realizedGainKrw: 1_800_000,
      harvestableLossKrw: 0,
      parentMarginalNationalRatePct: 24,
      childCount: 2,
    });
    expect(c5TwoChildren.childCreditTaxLossKrw).toBe(300_000);

    // Scenarios 6 & 7: ETF real cost accumulation monotonicity (lower fee -> higher net balance)
    const aceSp = simulateEtfRealCostAccumulation({
      monthlyContributionKrw: 500_000,
      horizonYears: 15,
      grossAnnualReturnPct: 8.8,
      annualExpenseRatioPct: 0.085,
    });
    const solSp = simulateEtfRealCostAccumulation({
      monthlyContributionKrw: 500_000,
      horizonYears: 15,
      grossAnnualReturnPct: 8.8,
      annualExpenseRatioPct: 0.141,
    });
    expect(aceSp.totalPrincipalKrw).toBe(90_000_000);
    expect(aceSp.netEndingBalanceKrw).toBeGreaterThan(solSp.netEndingBalanceKrw);

    // Scenario 8: US Dividend Dow ISA vs Pension matches simulateTaxSavingAccounts
    const s8 = getScenarioBySlug('us-etf-dividend-dow-isa-vs-pension')!;
    const c8 = simulateTaxSavingAccounts({
      salaryBracket: 'over_55m',
      monthlyContributionKrw: 500_000,
      horizonYears: 15,
      annualPriceReturnPct: 4.5,
      annualDividendYieldPct: 3.5,
      withdrawalMode: 'pension_55',
      reinvestTaxCredit: true,
      enableIsaToPensionTransfer: true,
      selectedStrategy: 'combo_optimal',
    });
    expect(s8.keyMetrics[0]?.value).toBe(formatManApprox(c8.strategies.combo_optimal.netAfterTaxKrw));

    // Scenario 9: Youth 29y Productive ISA dual-account math
    const c9 = computeProductiveIsaAllocation({
      annualInvestKrw: 20_000_000,
      usTargetPct: 60,
      isYouthEligible: true,
      marginalCombinedTaxRatePct: 16.5,
      domesticDividendYieldPct: 4.5,
    });
    expect(c9.existingIsaUsAllocationKrw).toBe(12_000_000);
    expect(c9.productiveIsaDomesticAllocationKrw).toBe(8_000_000);
    expect(c9.youthIncomeDeductionKrw).toBe(800_000);
    expect(c9.annualIncomeDeductionRefundKrw).toBe(132_000);
    expect(c9.maxYouthIncomeDeductionKrw).toBe(2_000_000);
    expect(c9.maxYouthAnnualRefundKrw).toBe(330_000);

    // Scenario 11 & 12: Dividend tax & NHIS match calculateDividendTax identically
    const s11 = getScenarioBySlug('dividend-tax-10m-nhis-dependent-cliff')!;
    const c11HighProp = calculateDividendTax({
      krDividendKrw: 6_000_000,
      usDividendKrw: 6_000_000,
      interestKrw: 0,
      otherTaxableIncomeKrw: 0,
      nhisStatus: 'dependent',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: true,
    });
    expect(c11HighProp.nhisImpact.losesDependentStatus).toBe(true);
    expect(s11.keyMetrics[1]?.value).toBe(`연 ${formatKrwPrecise(c11HighProp.nhisImpact.annualTotalNhisKrw)}`);

    const s12 = getScenarioBySlug('dividend-tax-22m-employee-comprehensive')!;
    const c12 = calculateDividendTax({
      krDividendKrw: 8_000_000,
      usDividendKrw: 14_000_000,
      interestKrw: 0,
      otherTaxableIncomeKrw: 54_000_000,
      nhisStatus: 'employee',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });
    expect(c12.comprehensiveTaxTriggered).toBe(true);
    expect(s12.keyMetrics[0]?.value).toBe(formatKrwPrecise(c12.additionalTotalTaxKrw));
    expect(s12.keyMetrics[1]?.value).toBe(formatKrwPrecise(c12.nhisImpact.annualTotalNhisKrw));

    // Scenario 13: Pension 600만 + IRP 300만 (16.5% = 148.5만 vs 13.2% = 118.8만 vs early cancel 16.5%)
    const s13 = getScenarioBySlug('tax-saving-pension-600-irp-300-refund')!;
    const c13 = computePension600Irp300RefundCase();
    expect(c13.fullRefundUnder55mKrw).toBe(1_485_000);
    expect(c13.fullRefundOver55mKrw).toBe(1_188_000);
    expect(c13.earlyCancelTaxOnPrincipalKrw).toBe(1_485_000);
    expect(c13.over55mEarlyCancelNetPrincipalLossKrw).toBe(297_000);
    expect(c13.simOver55mPension55NetKrw).toBeGreaterThan(c13.simOver55mEarlyCancelNetKrw);
    expect(s13.keyMetrics[0]?.value).toBe('148만 5,000원');
    expect(s13.keyMetrics[1]?.value).toBe('118만 8,000원');
    expect(s13.keyMetrics[2]?.value).toBe('148만 5,000원');
    expect(parseTaxSavingAccountsPresetQuery(new URL(s13.calculatorHref, 'https://roundfolio.net').searchParams)).toEqual({
      presetId: 'sp500',
      salaryBracket: 'band_50m_55m',
      monthlyMan: 80,
      horizonYears: 15,
      selectedStrategy: 'pension_only',
      withdrawalMode: 'pension_55',
    });

    // Scenario 14: ISA 3-year maturity 3,000만 transfer -> 300만 credit base & 3-year cycle advantage
    const s14 = getScenarioBySlug('tax-saving-isa-maturity-300m-transfer')!;
    const c14 = computeIsaMaturity300mTransferCase();
    expect(c14.additionalCreditBaseKrw).toBe(3_000_000);
    expect(c14.nonCreditedTransferPrincipalKrw).toBe(27_000_000);
    expect(c14.extraRefundUnder55mKrw).toBe(495_000);
    expect(c14.extraRefundOver55mKrw).toBe(396_000);
    expect(c14.combinedRefundUnder55mKrw).toBe(1_980_000);
    expect(c14.simComboWithTransferNetKrw).toBeGreaterThan(c14.simComboWithoutTransferNetKrw);
    expect(s14.keyMetrics[0]?.value).toBe('300만 원');
    expect(s14.keyMetrics[2]?.value).toBe(formatManApprox(c14.simComboWithTransferNetKrw));
    expect(parseTaxSavingAccountsPresetQuery(new URL(s14.calculatorHref, 'https://roundfolio.net').searchParams)).toEqual({
      presetId: 'sp500',
      salaryBracket: 'over_55m',
      monthlyMan: 150,
      horizonYears: 15,
      selectedStrategy: 'combo_optimal',
      withdrawalMode: 'pension_55',
    });

    // Scenario 15: US Stock TLH rebuy (gain 500만 / loss 250만 -> 0원, 55만 saved, 52만 net after 0.3% fee)
    const s15 = getScenarioBySlug('us-stock-tax-loss-harvesting-rebuy')!;
    const c15 = computeUsStockLossHarvestRebuyCase();
    expect(c15.baselineTaxKrw).toBe(550_000);
    expect(c15.harvestedTaxKrw).toBe(0);
    expect(c15.taxSavedKrw).toBe(550_000);
    expect(c15.estimatedRoundTripFeeKrw).toBe(30_000);
    expect(c15.netCashDefenseKrw).toBe(520_000);
    expect(s15.keyMetrics[0]?.value).toBe('55만 원');
    expect(s15.keyMetrics[1]?.value).toBe('0원');
    expect(s15.keyMetrics[2]?.value).toBe('52만 원');
    expect(parseUsStockTaxPresetQuery(new URL(s15.calculatorHref, 'https://roundfolio.net').searchParams)).toEqual({
      grossGainMan: 500,
      harvestableLossMan: 250,
      enableTlh: true,
      enableTwoYearSplit: false,
      enableSpouseGift: false,
    });

    // Scenario 16: US Stock Spouse Gift 30m (solo 605만 vs 1y hold 0원 vs <1y carryover 605만 vs >6억 77만)
    const s16 = getScenarioBySlug('us-stock-tax-spouse-gift-30m')!;
    const c16 = computeUsStockSpouseGift30mCase();
    expect(c16.soloSellTaxKrw).toBe(6_050_000);
    expect(c16.afterOneYearGiftTaxKrw).toBe(0);
    expect(c16.earlySellCarryoverTaxKrw).toBe(6_050_000);
    expect(c16.overLimitRemainingTaxKrw).toBe(770_000);
    expect(s16.keyMetrics[0]?.value).toBe('605만 원');
    expect(s16.keyMetrics[1]?.value).toBe('0원');
    expect(s16.keyMetrics[2]?.value).toBe('605만 원');
    expect(parseUsStockTaxPresetQuery(new URL(s16.calculatorHref, 'https://roundfolio.net').searchParams)).toEqual({
      grossGainMan: 3000,
      harvestableLossMan: 0,
      enableTlh: false,
      enableTwoYearSplit: false,
      enableSpouseGift: true,
    });

    // Scenario 17: US Stock May Filing 20m ((2000-250)*22% = 385만, non-filing 20% = 77만, daily 0.022%)
    const s17 = getScenarioBySlug('us-stock-tax-may-filing-20m')!;
    const c17 = computeUsStockMayFiling20mCase();
    expect(c17.taxableBaseKrw).toBe(17_500_000);
    expect(c17.nationalTaxKrw).toBe(3_500_000);
    expect(c17.localTaxKrw).toBe(350_000);
    expect(c17.totalTaxKrw).toBe(3_850_000);
    expect(c17.isInstallmentEligible).toBe(false);
    expect(c17.nonFilingPenaltyFullKrw).toBe(770_000);
    expect(c17.late1mFilingPenaltyKrw).toBe(385_000);
    expect(c17.late1mPaymentDelayKrw).toBe(25_410);
    expect(c17.late1mTotalPayableKrw).toBe(4_260_410);
    expect(c17.late3mFilingPenaltyKrw).toBe(539_000);
    expect(c17.late1yPaymentDelayKrw).toBe(309_155);
    expect(c17.late1yTotalPayableKrw).toBe(4_929_155);
    expect(s17.keyMetrics[0]?.value).toBe('385만 원');
    expect(s17.keyMetrics[1]?.value).toBe('426만 410원');
    expect(s17.keyMetrics[2]?.value).toBe('492만 9,155원');
    expect(parseUsStockTaxPresetQuery(new URL(s17.calculatorHref, 'https://roundfolio.net').searchParams)).toEqual({
      grossGainMan: 2000,
      harvestableLossMan: 0,
    });

    // Scenario 18: Salary 80m (>55m 13.2%) Pension 600 + IRP 300 + ISA 900 combo (refund 118.8만 & 15y parity)
    const s18 = getScenarioBySlug('tax-saving-salary-80m-combo')!;
    const c18 = computeSalary80mTaxSavingComboCase();
    expect(c18.totalPrincipalKrw).toBe(270_000_000);
    expect(c18.pensionSavingsAnnualRefundKrw).toBe(792_000);
    expect(c18.irpAnnualRefundKrw).toBe(396_000);
    expect(c18.annualRefundKrw).toBe(1_188_000);
    expect(c18.isaAnnualKrw).toBe(9_000_000);
    expect(c18.comboOptimalNetKrw).toBeGreaterThan(c18.directOnlyNetKrw);
    expect(c18.comboOptimalNetKrw).toBeGreaterThan(c18.comboNoReinvestNetKrw);
    expect(s18.keyMetrics[0]?.value).toBe('118만 8,000원');
    expect(s18.keyMetrics[1]?.value).toBe(formatManApprox(c18.comboOptimalNetKrw));
    expect(parseTaxSavingAccountsPresetQuery(new URL(s18.calculatorHref, 'https://roundfolio.net').searchParams)).toEqual({
      presetId: 'sp500',
      salaryBracket: 'over_55m',
      monthlyMan: 150,
      horizonYears: 15,
      selectedStrategy: 'combo_optimal',
    });

    // Scenario 19: Age 70+ senior parent (150만 basic + 100만 senior = 250만) gain 160만 cliff
    const s19 = getScenarioBySlug('dependent-1m-parents-senior-cliff')!;
    const c19 = computeSeniorParentDependentCliffCase();
    expect(c19.parentCgtPayableKrw).toBe(0);
    expect(c19.exceedsDependentLimit).toBe(true);
    expect(c19.requiredLossHarvestKrw).toBe(600_000);
    expect(c19.marginalCgtSavedOver1mKrw).toBe(132_000);
    expect(c19.combinedDeductionBaseKrw).toBe(2_500_000);
    expect(c19.rate165.totalExtraTaxKrw).toBe(412_500);
    expect(c19.rate264.totalExtraTaxKrw).toBe(660_000);
    expect(c19.rate264.netHouseholdLossKrw).toBe(528_000);
    expect(c19.rate385.totalExtraTaxKrw).toBe(962_500);
    expect(s19.keyMetrics[0]?.value).toBe('250만 원');
    expect(s19.keyMetrics[1]?.value).toBe('66만 원');
    expect(s19.keyMetrics[2]?.value).toBe('60만 원');
    const c19Fixed = computeSeniorParentDependentCliffCase({ realizedGainKrw: 1_600_000, harvestableLossKrw: 600_000 });
    expect(c19Fixed.exceedsDependentLimit).toBe(false);
    expect(c19Fixed.rate264.totalExtraTaxKrw).toBe(0);
    expect(parseDependent1mCheckQuery(new URL(s19.calculatorHref, 'https://roundfolio.net').searchParams)).toEqual({
      relation: 'parent',
      gainMan: 160,
      lossMan: 0,
      marginalRatePct: 26.4,
    });

    // Scenario 20: Annual dividend 25m (KR 12m + US 13m) all-general vs ISA split
    const s20 = getScenarioBySlug('dividend-tax-25m-isa-split')!;
    const c20 = computeDividend25mIsaSplitCase();
    expect(c20.totalDividendKrw).toBe(25_000_000);
    expect(c20.employeeAllGeneral.comprehensiveTaxTriggered).toBe(true);
    expect(c20.employeeAllGeneral.excessOver20mKrw).toBe(5_000_000);
    expect(c20.fullSplitIsaTaxKrw).toBe(990_000);
    expect(c20.fullSplitTotalBurdenKrw).toBe(2_940_000);
    expect(c20.fullSplitAnnualSavingsKrw).toBe(c20.employeeAllGeneral.isaEstimatedAnnualSavingsKrw);
    expect(c20.fullSplitAnnualSavingsKrw).toBeGreaterThan(1_000_000);
    expect(c20.dependentAllGeneral.nhisImpact.losesDependentStatus).toBe(true);
    expect(c20.dependentAfterDomesticIsa.nhisImpact.losesDependentStatus).toBe(false);
    expect(s20.keyMetrics[0]?.value).toBe(formatKrwPrecise(c20.employeeAllGeneral.totalBurdenKrw));
    expect(s20.keyMetrics[1]?.value).toBe(formatKrwPrecise(c20.fullSplitAnnualSavingsKrw));
    expect(parseDividendTaxQuery(new URL(s20.calculatorHref, 'https://roundfolio.net').searchParams)).toEqual({
      krDividendKrw: 12_000_000,
      usDividendKrw: 13_000_000,
      interestKrw: 0,
      otherTaxableIncomeKrw: 54_000_000,
      nhisStatus: 'employee',
    });
  });

  it('builds WebPage + FAQPage + BreadcrumbList JSON-LD synced 1:1 with visible FAQs', () => {
    const scenario = getScenarioBySlug('dividend-tax-22m-employee-comprehensive')!;
    const ld = buildScenarioPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      scenario,
      brandName: '라운드',
    }) as { '@context': string; '@graph': Array<Record<string, unknown>> };

    expect(ld['@context']).toBe('https://schema.org');
    const types = ld['@graph'].map((node) => node['@type']);
    expect(types).toEqual(['WebPage', 'FAQPage', 'BreadcrumbList']);

    const faqNode = ld['@graph'][1] as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faqNode.mainEntity).toHaveLength(scenario.faqs.length);
    for (let i = 0; i < scenario.faqs.length; i += 1) {
      expect(faqNode.mainEntity[i]?.name).toBe(scenario.faqs[i]?.question);
      expect(faqNode.mainEntity[i]?.acceptedAnswer.text).toBe(scenario.faqs[i]?.answer);
    }
  });

  it('enforces 0 KB client JS, BaseLayout SEO contract, semantic table, 404 guard, and GEMINI.md UI rules on scenario Astro pages', () => {
    const indexSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/pages/tools/scenarios/index.astro'),
      'utf-8',
    );
    const slugSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/pages/tools/scenarios/[slug].astro'),
      'utf-8',
    );

    for (const [name, src] of [
      ['index.astro', indexSrc],
      ['[slug].astro', slugSrc],
    ] as const) {
      // 0 KB client JS: zero <script> tags and zero client:* island directives
      expect(src, `${name} must ship 0 KB client JS`).not.toMatch(/<script\b/i);
      expect(src, `${name} must not hydrate React islands`).not.toMatch(/\bclient:/);

      // BaseLayout SEO contract
      expect(src).toContain('<BaseLayout');
      expect(src).toMatch(/\btitle=/);
      expect(src).toMatch(/\bdescription=/);
      expect(src).toMatch(/\bcanonicalPath=/);
      expect(src).toMatch(/\bjsonLd=/);

      // GEMINI.md & static-audit UI bans
      expect(src).not.toContain('rounded-2xl');
      expect(src).not.toMatch(/\bbackdrop-blur/);
      expect(src).not.toMatch(/\bborder-l-\[3px\]|\bborder-l-4\b/);
      expect(src).not.toMatch(/\bfont-mono(?!-num)\b/);
      expect(src).not.toMatch(/set:html/);
    }

    // Detail page specifics: proper 404, semantic table, noopener external links, native <details> FAQ
    expect(slugSrc).toContain('Astro.response.status = 404');
    expect(slugSrc).toContain("Astro.response.headers.set('X-Robots-Tag', 'noindex, nofollow')");
    expect(slugSrc).toContain('<table');
    expect(slugSrc).toContain('<thead');
    expect(slugSrc).toContain('<tbody');
    expect(slugSrc).toContain('scope="col"');
    expect(slugSrc).toContain('scope="row"');
    expect(slugSrc).toContain('rel="noopener noreferrer"');
    expect(slugSrc).toContain('<details');
  });
});
