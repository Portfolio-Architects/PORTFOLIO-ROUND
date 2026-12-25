import { describe, expect, it } from 'vitest';
import {
  buildDividendTaxPresetUrl,
  buildDividendTaxShareOgMeta,
  buildDividendTaxShareText,
  buildDividendTaxShareUrl,
  calculateDividendTax,
  calculateHighDividendSeparateTax,
  calculateProgressiveIncomeTax,
  DIVIDEND_PRESETS,
  EFFECTIVE_NHIS_RATE_2026,
  INCOME_TAX_BRACKETS_2026,
  parseDividendTaxQuery,
  parseDividendTaxShare,
} from '../src/lib/tools/dividend-tax.js';

describe('2026 배당소득세 · 금융소득종합과세 · 건보료 계산 엔진', () => {
  it('소득세법 제55조 누진세율표가 8개 전 구간 경계에서 연속적으로 계산된다', () => {
    expect(calculateProgressiveIncomeTax(0)).toBe(0);
    expect(calculateProgressiveIncomeTax(-5_000_000)).toBe(0);
    expect(calculateProgressiveIncomeTax(14_000_000)).toBe(840_000);
    expect(calculateProgressiveIncomeTax(50_000_000)).toBe(6_240_000);
    expect(calculateProgressiveIncomeTax(88_000_000)).toBe(15_360_000);
    expect(calculateProgressiveIncomeTax(150_000_000)).toBe(37_060_000);
    expect(calculateProgressiveIncomeTax(300_000_000)).toBe(94_060_000);
    expect(calculateProgressiveIncomeTax(500_000_000)).toBe(174_060_000);
    expect(calculateProgressiveIncomeTax(1_000_000_000)).toBe(384_060_000);

    // Every finite bracket boundary matches rate * base - deduction exactly
    for (const bracket of INCOME_TAX_BRACKETS_2026) {
      if (!Number.isFinite(bracket.upperKrw)) continue;
      const expected = Math.round(bracket.upperKrw * bracket.rate - bracket.deductionKrw);
      expect(calculateProgressiveIncomeTax(bracket.upperKrw)).toBe(expected);
    }
  });

  it('금융소득 2,000만 원 이하에서는 분리과세로 종결되어 추가 종합소득세가 0원이다', () => {
    const res = calculateDividendTax({
      krDividendKrw: 10_000_000,
      usDividendKrw: 8_000_000,
      interestKrw: 2_000_000,
      krDividendIsGrossUpEligible: true,
      otherTaxableIncomeKrw: 90_000_000,
      nhisStatus: 'employee',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });

    expect(res.totalFinancialIncomeKrw).toBe(20_000_000);
    expect(res.comprehensiveTaxTriggered).toBe(false);
    expect(res.headroomTo20mKrw).toBe(0);
    expect(res.additionalTotalTaxKrw).toBe(0);
    // Domestic 12M * 15.4% = 1,848,000 + US 8M * 15% = 1,200,000 -> 3,048,000
    expect(res.domesticWithheldTotalKrw).toBe(1_848_000);
    expect(res.usWithheldTaxKrw).toBe(1_200_000);
    expect(res.totalTaxKrw).toBe(3_048_000);
    // Employee: counted financial 20M <= 20M threshold -> extra NHIS 0
    expect(res.nhisImpact.annualTotalNhisKrw).toBe(0);
  });

  it('타 종합소득이 0원이고 국내 배당 3,000만 원이면 비교과세 제2호가 적용되어 추가 종소세가 0원이다', () => {
    const res = calculateDividendTax({
      krDividendKrw: 30_000_000,
      usDividendKrw: 0,
      interestKrw: 0,
      krDividendIsGrossUpEligible: true,
      otherTaxableIncomeKrw: 0,
      nhisStatus: 'dependent',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });

    expect(res.comprehensiveTaxTriggered).toBe(true);
    expect(res.usedComparisonRule).toBe('withholding_floor_calc2');
    expect(res.dividendTaxCreditKrw).toBe(0);
    expect(res.additionalTotalTaxKrw).toBe(0);
    expect(res.totalTaxKrw).toBe(4_620_000);
    // Dependent loses status above 20M and pays local income premium on entire 30M
    expect(res.nhisImpact.losesDependentStatus).toBe(true);
    expect(res.nhisImpact.annualTotalNhisKrw).toBeGreaterThan(2_400_000);
  });

  it('국내 배당 2,000만 원 초과 + 24% 과표 구간에서 배당가산(Gross-up 10%)과 배당세액공제가 정확히 작동한다', () => {
    const withGrossUp = calculateDividendTax({
      krDividendKrw: 30_000_000,
      usDividendKrw: 0,
      interestKrw: 0,
      krDividendIsGrossUpEligible: true,
      otherTaxableIncomeKrw: 60_000_000,
      nhisStatus: 'employee',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });
    const withoutGrossUp = calculateDividendTax({
      krDividendKrw: 30_000_000,
      usDividendKrw: 0,
      interestKrw: 0,
      krDividendIsGrossUpEligible: false,
      otherTaxableIncomeKrw: 60_000_000,
      nhisStatus: 'employee',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });

    expect(withGrossUp.grossUpBaseKrw).toBe(10_000_000);
    expect(withGrossUp.grossUpAmountKrw).toBe(1_000_000);
    expect(withGrossUp.dividendTaxCreditKrw).toBe(1_000_000);
    // Excess 10M + 1M gross-up at 24% = 2.64M - 1M credit - 1.4M withheld = 240,000 national
    expect(withGrossUp.additionalNationalTaxKrw).toBe(240_000);
    expect(withGrossUp.additionalLocalTaxKrw).toBe(24_000);
    // Without gross-up: 10M * 24% - 1.4M = 1,000,000 national
    expect(withoutGrossUp.additionalNationalTaxKrw).toBe(1_000_000);
    expect(withGrossUp.totalTaxKrw).toBeLessThan(withoutGrossUp.totalTaxKrw);
  });

  it('미국 배당은 Gross-up이 미적용되고 외국납부세액공제 한도 내에서 국내 추가 세액을 차감한다', () => {
    const res = calculateDividendTax({
      krDividendKrw: 0,
      usDividendKrw: 30_000_000,
      interestKrw: 0,
      krDividendIsGrossUpEligible: true,
      otherTaxableIncomeKrw: 50_000_000,
      nhisStatus: 'employee',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });

    expect(res.grossUpAmountKrw).toBe(0);
    expect(res.dividendTaxCreditKrw).toBe(0);
    expect(res.usWithheldTaxKrw).toBe(4_500_000);
    expect(res.foreignTaxCreditKrw).toBeGreaterThan(0);
    expect(res.foreignTaxCreditKrw).toBeLessThanOrEqual(res.usWithheldTaxKrw);
    expect(res.additionalNationalTaxKrw).toBeGreaterThan(0);
  });

  it('2026년 고배당기업 분리과세 특례가 고세율(38%+) 구간에서는 유리하고 저세율(15%) 구간에서는 종합과세가 유리함을 판정한다', () => {
    const highBracket = calculateDividendTax({
      krDividendKrw: 50_000_000,
      usDividendKrw: 0,
      interestKrw: 0,
      krDividendIsGrossUpEligible: true,
      otherTaxableIncomeKrw: 160_000_000,
      nhisStatus: 'employee',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });
    expect(highBracket.highDividendComparison.applicable).toBe(true);
    expect(highBracket.highDividendComparison.recommendedMode).toBe('high_dividend_separate');
    expect(highBracket.highDividendComparison.savingsVsComprehensiveKrw).toBeGreaterThan(0);

    const zeroOther = calculateDividendTax({
      krDividendKrw: 50_000_000,
      usDividendKrw: 0,
      interestKrw: 0,
      krDividendIsGrossUpEligible: true,
      otherTaxableIncomeKrw: 0,
      nhisStatus: 'employee',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });
    // Zero other income -> comparison floor 14% applies, whereas high-div separate charges 20% above 20M
    expect(zeroOther.highDividendComparison.recommendedMode).toBe('comprehensive');
    expect(zeroOther.highDividendComparison.savingsVsComprehensiveKrw).toBeLessThan(0);

    // Special separate tax brackets check: 20M * 14% + 10M * 20% = 4.8M national + 480k local = 5.28M
    const spec30m = calculateHighDividendSeparateTax(30_000_000);
    expect(spec30m.nationalTaxKrw).toBe(4_800_000);
    expect(spec30m.totalTaxKrw).toBe(5_280_000);
  });

  it('2026년 건보료율(7.19% + 장기요양 13.14%) 기준 직장·피부양자·지역가입자 1,000만 원 절벽을 정확히 계산한다', () => {
    // 1. Local subscriber: 10M exact -> 0 KRW; 10.01M -> full 10.01M taxed (~814k KRW cliff)
    const localAt10m = calculateDividendTax({
      krDividendKrw: 10_000_000,
      usDividendKrw: 0,
      interestKrw: 0,
      krDividendIsGrossUpEligible: true,
      otherTaxableIncomeKrw: 0,
      nhisStatus: 'local',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });
    const localOver10m = calculateDividendTax({
      krDividendKrw: 10_010_000,
      usDividendKrw: 0,
      interestKrw: 0,
      krDividendIsGrossUpEligible: true,
      otherTaxableIncomeKrw: 0,
      nhisStatus: 'local',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });
    expect(localAt10m.nhisImpact.crossed10mCliff).toBe(false);
    expect(localAt10m.nhisImpact.annualTotalNhisKrw).toBe(0);
    expect(localOver10m.nhisImpact.crossed10mCliff).toBe(true);
    expect(localOver10m.nhisImpact.annualTotalNhisKrw).toBeCloseTo(
      10_010_000 * EFFECTIVE_NHIS_RATE_2026,
      -2,
    );

    // 2. Dependent with high property (>5.4억~9억): loses status above 10M
    const depHighProp = calculateDividendTax({
      krDividendKrw: 11_000_000,
      usDividendKrw: 0,
      interestKrw: 0,
      krDividendIsGrossUpEligible: true,
      otherTaxableIncomeKrw: 0,
      nhisStatus: 'dependent',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: true,
    });
    expect(depHighProp.nhisImpact.thresholdKrw).toBe(10_000_000);
    expect(depHighProp.nhisImpact.losesDependentStatus).toBe(true);
    expect(depHighProp.nhisImpact.annualTotalNhisKrw).toBeGreaterThan(850_000);

    // 3. Employee: 30M financial income -> excess 10M * 7.19% * 1.1314 (~813k KRW)
    const emp30m = calculateDividendTax({
      krDividendKrw: 30_000_000,
      usDividendKrw: 0,
      interestKrw: 0,
      krDividendIsGrossUpEligible: true,
      otherTaxableIncomeKrw: 54_000_000,
      nhisStatus: 'employee',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });
    expect(emp30m.nhisImpact.excessOverThresholdKrw).toBe(10_000_000);
    expect(emp30m.nhisImpact.annualTotalNhisKrw).toBeCloseTo(
      10_000_000 * EFFECTIVE_NHIS_RATE_2026,
      -2,
    );
  });

  it('모든 프리셋, ISA 절감액 추정, 프리셋/프라이버시 공유 URL 직렬화 및 비정상 입력 방어를 안전하게 처리한다', () => {
    const krwAmountRe = /\d[\d,]*\s*(?:억\s*\d[\d,]*\s*만\s*원|억\s*원|만\s*원|만원|억원|원)/;
    for (const preset of DIVIDEND_PRESETS) {
      const res = calculateDividendTax(preset.input);
      expect(Number.isFinite(res.monthlyNetAfterAllKrw)).toBe(true);
      expect(res.annualNetAfterAllKrw).toBeGreaterThanOrEqual(0);
      expect(res.isaEstimatedAnnualSavingsKrw).toBeGreaterThanOrEqual(0);

      // 1. Internal briefing preset URL roundtrip (without sh=1 -> never miscounted as share_landing)
      const presetUrl = new URL(buildDividendTaxPresetUrl('https://roundfolio.net', preset.input));
      expect(presetUrl.searchParams.get('sh')).toBeNull();
      expect(parseDividendTaxShare(presetUrl.searchParams)).toBeNull();
      const parsed = parseDividendTaxQuery(presetUrl.searchParams);
      expect(parsed).not.toBeNull();
      expect(parsed?.krDividendKrw).toBe(preset.input.krDividendKrw);
      expect(parsed?.usDividendKrw).toBe(preset.input.usDividendKrw);
      expect(parsed?.nhisStatus).toBe(preset.input.nhisStatus);

      // 2. User share URL & text & OG are strictly privacy-safe (sh=1, zero KRW amounts)
      const shareUrlStr = buildDividendTaxShareUrl('https://roundfolio.net', res);
      const shareUrl = new URL(shareUrlStr);
      expect(shareUrl.searchParams.get('sh')).toBe('1');
      expect(shareUrl.searchParams.get('kr')).toBeNull();
      expect(shareUrl.searchParams.get('us')).toBeNull();
      expect(shareUrl.searchParams.get('other')).toBeNull();
      const parsedShare = parseDividendTaxShare(shareUrl.searchParams);
      expect(parsedShare).toEqual({
        kind: 'dividend_tax',
        nhisStatus: res.input.nhisStatus,
        comprehensiveTaxTriggered: res.comprehensiveTaxTriggered,
        crossed10mCliff: res.nhisImpact.crossed10mCliff,
        losesDependentStatus: res.nhisImpact.losesDependentStatus,
        effectiveTaxRatePct: res.effectiveTaxRatePct,
        effectiveTotalBurdenPct: res.effectiveTotalBurdenPct,
        recommendedHighDivSeparate:
          res.highDividendComparison.applicable &&
          res.highDividendComparison.recommendedMode === 'high_dividend_separate',
      });

      const shareText = buildDividendTaxShareText(res, shareUrlStr);
      expect(shareText).not.toMatch(krwAmountRe);
      expect(shareText).toContain(shareUrlStr);

      const shareOg = buildDividendTaxShareOgMeta('https://roundfolio.net', parsedShare!);
      expect(shareOg.ogTitle).not.toMatch(krwAmountRe);
      expect(shareOg.ogDescription).not.toMatch(krwAmountRe);
      expect(shareOg.ogImage).toBe('/og/tools-dividend-tax.png');
      expect(shareOg.ogUrl).toContain('sh=1');
    }

    // Malformed / NaN / negative inputs fail closed cleanly
    const bad = calculateDividendTax({
      krDividendKrw: Number.NaN,
      usDividendKrw: -1_000_000,
      interestKrw: Number.POSITIVE_INFINITY,
      otherTaxableIncomeKrw: -500,
      nhisStatus: 'invalid' as never,
    });
    expect(bad.totalFinancialIncomeKrw).toBe(0);
    expect(bad.totalBurdenKrw).toBe(0);
    expect(bad.nhisImpact.status).toBe('employee');

    expect(parseDividendTaxQuery(new URLSearchParams(''))).toBeNull();
    expect(parseDividendTaxQuery(new URLSearchParams('kr=-50&ins=xss'))).toBeNull();
    expect(parseDividendTaxShare(new URLSearchParams(''))).toBeNull();
    expect(parseDividendTaxShare(new URLSearchParams('sh=1&ins=xss&ct=1&cl=0&ld=0&tr=150&br=200&hd=0'))).toBeNull();
    expect(parseDividendTaxShare(new URLSearchParams('sh=1&ins=employee&ct=1&cl=0&ld=0&tr=9999&br=200&hd=0'))).toBeNull();
  });
});
