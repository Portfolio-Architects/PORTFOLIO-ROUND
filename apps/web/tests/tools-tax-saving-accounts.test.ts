import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StrategyGapChart } from '../src/components/tools/TaxSavingStrategyGapChart.tsx';
import {
  ACCOUNT_PRESETS,
  simulateTaxSavingAccounts,
  type TaxSavingAccountsInput,
} from '../src/lib/tools/tax-saving-accounts.js';

function makeBaseInput(overrides: Partial<TaxSavingAccountsInput> = {}): TaxSavingAccountsInput {
  return {
    salaryBracket: 'under_50m',
    monthlyContributionKrw: 1_000_000,
    horizonYears: 15,
    annualPriceReturnPct: 7.5,
    annualDividendYieldPct: 1.3,
    withdrawalMode: 'pension_55',
    reinvestTaxCredit: true,
    enableIsaToPensionTransfer: true,
    selectedStrategy: 'combo_optimal',
    ...overrides,
  };
}

describe('2번 계산기: 연금저축·ISA vs 미국 직투 세후 시뮬레이터 (2026 세법)', () => {
  it('총급여 3구간(5,000만 이하 / 5,000만~5,500만 / 5,500만 초과)의 연금 세액공제율과 ISA 비과세 한도 차이를 정확히 반영한다', () => {
    const under50 = simulateTaxSavingAccounts(makeBaseInput({ salaryBracket: 'under_50m' }));
    const mid50to55 = simulateTaxSavingAccounts(makeBaseInput({ salaryBracket: 'band_50m_55m' }));
    const over55 = simulateTaxSavingAccounts(makeBaseInput({ salaryBracket: 'over_55m' }));

    expect(under50.pensionCreditRatePct).toBe(16.5);
    expect(under50.isaTaxFreeLimitKrw).toBe(4_000_000);

    expect(mid50to55.pensionCreditRatePct).toBe(16.5);
    expect(mid50to55.isaTaxFreeLimitKrw).toBe(2_000_000);

    expect(over55.pensionCreditRatePct).toBe(13.2);
    expect(over55.isaTaxFreeLimitKrw).toBe(2_000_000);

    // ISA 단독: 서민형(400만)인 5,000만 이하가 5,000~5,500만보다 세후 실수령액이 높고, 5,000~5,500만과 5,500만 초과는 동일(일반형 200만)
    expect(under50.strategies.isa_only.netAfterTaxKrw).toBeGreaterThan(
      mid50to55.strategies.isa_only.netAfterTaxKrw,
    );
    expect(mid50to55.strategies.isa_only.netAfterTaxKrw).toBe(
      over55.strategies.isa_only.netAfterTaxKrw,
    );

    // 연금 단독: 5,000만 이하와 5,000~5,500만은 둘 다 16.5%로 동일하며, 5,500만 초과(13.2%)보다 높음
    expect(under50.strategies.pension_only.netAfterTaxKrw).toBe(
      mid50to55.strategies.pension_only.netAfterTaxKrw,
    );
    expect(mid50to55.strategies.pension_only.netAfterTaxKrw).toBeGreaterThan(
      over55.strategies.pension_only.netAfterTaxKrw,
    );
  });

  it('2025년 개정 외국납부세액 선환급 폐지를 반영해 ISA·연금 계좌도 미국 배당 15% 원천징수가 선차감된다', () => {
    const dividendHeavy = simulateTaxSavingAccounts(
      makeBaseInput({
        monthlyContributionKrw: 2_000_000,
        annualPriceReturnPct: 4.5,
        annualDividendYieldPct: 3.5,
      }),
    );

    // 모든 4전략에서 미국 배당 원천징수세(> 0)가 발생해야 함
    expect(dividendHeavy.strategies.direct_only.usDividendWithholdingPaidKrw).toBeGreaterThan(0);
    expect(dividendHeavy.strategies.isa_only.usDividendWithholdingPaidKrw).toBeGreaterThan(0);
    expect(dividendHeavy.strategies.pension_only.usDividendWithholdingPaidKrw).toBeGreaterThan(0);
    expect(dividendHeavy.strategies.combo_optimal.usDividendWithholdingPaidKrw).toBeGreaterThan(0);

    // 배당 0%로 바꾸면 미국 배당 원천세는 0원
    const zeroDiv = simulateTaxSavingAccounts(
      makeBaseInput({
        annualPriceReturnPct: 8.0,
        annualDividendYieldPct: 0,
      }),
    );
    expect(zeroDiv.strategies.isa_only.usDividendWithholdingPaidKrw).toBe(0);
    expect(zeroDiv.strategies.pension_only.usDividendWithholdingPaidKrw).toBe(0);
  });

  it('2026년 7월 시행 연금계좌 외국납부세액 크레딧 상계를 반영해 해외 배당 비중이 클수록 인출 시 국내 세금이 줄어든다', () => {
    // 같은 총수익률 8.0%에서 배당 0% vs 배당 3.5%(가격 4.5%) 비교:
    // 배당 비중이 있는 연금계좌는 미국 15% 원천징수 후 인출 시 5.5% 국내 연금소득세에서 배당 몫이 크레딧 상계된다.
    const priceOnly = simulateTaxSavingAccounts(
      makeBaseInput({
        monthlyContributionKrw: 500_000,
        horizonYears: 15,
        annualPriceReturnPct: 8.0,
        annualDividendYieldPct: 0,
        withdrawalMode: 'pension_55',
        reinvestTaxCredit: false,
      }),
    );
    const dividendHeavy = simulateTaxSavingAccounts(
      makeBaseInput({
        monthlyContributionKrw: 500_000,
        horizonYears: 15,
        annualPriceReturnPct: 4.5,
        annualDividendYieldPct: 3.5,
        withdrawalMode: 'pension_55',
        reinvestTaxCredit: false,
      }),
    );

    // 1) 미국 원천징수세는 선차감(복리 재원 감소) 유지, 2) 국내 연금소득세는 크레딧 상계로 확연히 감소
    expect(dividendHeavy.strategies.pension_only.usDividendWithholdingPaidKrw).toBeGreaterThan(0);
    expect(dividendHeavy.strategies.pension_only.domesticTaxPaidKrw).toBeLessThan(
      priceOnly.strategies.pension_only.domesticTaxPaidKrw,
    );
    // 연금 인출 시 국내세금은 크레딧 상계 후에도 0원 이상이며 음수가 될 수 없다
    expect(dividendHeavy.strategies.pension_only.domesticTaxPaidKrw).toBeGreaterThanOrEqual(0);
    // 연도별 마지막 시점 netAfterTaxKrw와 최종 netAfterTaxKrw가 정확히 일치해야 함
    expect(
      dividendHeavy.strategies.pension_only.yearlyCurve[
        dividendHeavy.strategies.pension_only.yearlyCurve.length - 1
      ]?.netAfterTaxKrw,
    ).toBe(dividendHeavy.strategies.pension_only.netAfterTaxKrw);

    // 중도 해지(16.5%)는 연금 수령 크레딧을 반영하지 않는 보수적 모델로 유지되어 페널티 경고가 선명하다
    const earlyDividendHeavy = simulateTaxSavingAccounts(
      makeBaseInput({
        monthlyContributionKrw: 500_000,
        horizonYears: 15,
        annualPriceReturnPct: 4.5,
        annualDividendYieldPct: 3.5,
        withdrawalMode: 'early_cancel',
        reinvestTaxCredit: false,
      }),
    );
    expect(dividendHeavy.strategies.pension_only.domesticTaxPaidKrw).toBeLessThan(
      earlyDividendHeavy.strategies.pension_only.domesticTaxPaidKrw,
    );
    expect(dividendHeavy.strategies.pension_only.netAfterTaxKrw).toBeGreaterThan(
      earlyDividendHeavy.strategies.pension_only.netAfterTaxKrw,
    );

    // 같은 배당률에서도 연금 수령(pension_55)의 국내 세금은 소득세법 제129조 제8항·시행령 제189조의2 제4항
    // 기준 공제적립액(간접투자외국법인세액 14% 한도 × 55%)만큼 직접 차감되어야 한다
    const grossTaxableApprox =
      dividendHeavy.strategies.pension_only.grossEndingBalanceKrw -
      dividendHeavy.strategies.pension_only.cumulativeTaxCreditRefundKrw;
    const grossPensionTaxApprox = grossTaxableApprox * 0.055;
    const expectedStatutoryCredit =
      dividendHeavy.strategies.pension_only.usDividendWithholdingPaidKrw * (0.14 / 0.15) * 0.55;
    expect(dividendHeavy.strategies.pension_only.domesticTaxPaidKrw).toBeLessThan(
      Math.round(grossPensionTaxApprox),
    );
    expect(
      Math.abs(
        dividendHeavy.strategies.pension_only.domesticTaxPaidKrw -
          Math.max(0, grossPensionTaxApprox - expectedStatutoryCredit),
      ),
    ).toBeLessThanOrEqual(5);
  });

  it('만 55세 연금 수령 시 절세 조합이 직투 대비 크게 앞서지만, 중도 해지(16.5%) 토글 시 연금 페널티로 ISA 우위 역전이 발생한다', () => {
    const normal = simulateTaxSavingAccounts(
      makeBaseInput({
        salaryBracket: 'over_55m',
        monthlyContributionKrw: 1_000_000,
        horizonYears: 15,
        withdrawalMode: 'pension_55',
        enableIsaToPensionTransfer: true,
      }),
    );

    expect(normal.strategies.combo_optimal.netAfterTaxKrw).toBeGreaterThan(
      normal.strategies.direct_only.netAfterTaxKrw,
    );
    expect(normal.strategies.pension_only.netAfterTaxKrw).toBeGreaterThan(
      normal.strategies.direct_only.netAfterTaxKrw,
    );
    expect(normal.strategies.combo_optimal.isaTransferCreditRefundKrw).toBeGreaterThan(0);
    expect(normal.grade).toBe('S');

    // 15년 장기에도 중도 해지 시 연금 단독은 3,000만 원 이상 페널티를 받지만 ISA 단독은 영향 없음
    const earlyCancel15y = simulateTaxSavingAccounts(
      makeBaseInput({
        salaryBracket: 'over_55m',
        monthlyContributionKrw: 1_000_000,
        horizonYears: 15,
        withdrawalMode: 'early_cancel',
        enableIsaToPensionTransfer: true,
      }),
    );
    expect(earlyCancel15y.strategies.isa_only.netAfterTaxKrw).toBe(
      normal.strategies.isa_only.netAfterTaxKrw,
    );
    expect(
      normal.strategies.pension_only.netAfterTaxKrw -
        earlyCancel15y.strategies.pension_only.netAfterTaxKrw,
    ).toBeGreaterThan(30_000_000);

    // 중기 9년 중도 해지(환급금 재투자 포함) 및 15년 환급금 미재투자 중도 해지에서는 ISA 단독이 1위로 역전
    const earlyCancel9y = simulateTaxSavingAccounts(
      makeBaseInput({
        salaryBracket: 'over_55m',
        monthlyContributionKrw: 1_000_000,
        horizonYears: 9,
        withdrawalMode: 'early_cancel',
        enableIsaToPensionTransfer: true,
      }),
    );
    expect(earlyCancel9y.bestStrategy.strategyCode).toBe('isa_only');
    expect(earlyCancel9y.strategies.isa_only.netAfterTaxKrw).toBeGreaterThan(
      earlyCancel9y.strategies.combo_optimal.netAfterTaxKrw,
    );

    const earlyCancelNoReinvest = simulateTaxSavingAccounts(
      makeBaseInput({
        salaryBracket: 'over_55m',
        monthlyContributionKrw: 1_000_000,
        horizonYears: 15,
        withdrawalMode: 'early_cancel',
        reinvestTaxCredit: false,
      }),
    );
    expect(earlyCancelNoReinvest.bestStrategy.strategyCode).toBe('isa_only');
    expect(earlyCancelNoReinvest.strategies.direct_only.netAfterTaxKrw).toBeGreaterThan(
      earlyCancelNoReinvest.strategies.pension_only.netAfterTaxKrw,
    );
  });

  it('ISA 만기 연금저축 이전 토글 ON/OFF에 따라 추가 세액공제 환급과 연금 수령 시 세후 우위가 정확히 달라진다', () => {
    const withTransfer = simulateTaxSavingAccounts(
      makeBaseInput({
        monthlyContributionKrw: 1_500_000,
        horizonYears: 15,
        enableIsaToPensionTransfer: true,
      }),
    );
    const withoutTransfer = simulateTaxSavingAccounts(
      makeBaseInput({
        monthlyContributionKrw: 1_500_000,
        horizonYears: 15,
        enableIsaToPensionTransfer: false,
      }),
    );

    expect(withTransfer.strategies.combo_optimal.isaTransferCreditRefundKrw).toBeGreaterThan(0);
    expect(withoutTransfer.strategies.combo_optimal.isaTransferCreditRefundKrw).toBe(0);
    expect(withTransfer.strategies.combo_optimal.netAfterTaxKrw).toBeGreaterThan(
      withoutTransfer.strategies.combo_optimal.netAfterTaxKrw,
    );

    // 3년 최소 투자 기간에서도 만 55세 연금 수령 모드이면 3년 만기 ISA 연금 이전이 정상 작동해야 함
    const horizon3WithTransfer = simulateTaxSavingAccounts(
      makeBaseInput({
        monthlyContributionKrw: 1_500_000,
        horizonYears: 3,
        withdrawalMode: 'pension_55',
        enableIsaToPensionTransfer: true,
      }),
    );
    const horizon3WithoutTransfer = simulateTaxSavingAccounts(
      makeBaseInput({
        monthlyContributionKrw: 1_500_000,
        horizonYears: 3,
        withdrawalMode: 'pension_55',
        enableIsaToPensionTransfer: false,
      }),
    );
    expect(horizon3WithTransfer.strategies.combo_optimal.isaTransferCreditRefundKrw).toBeGreaterThan(
      0,
    );
    expect(horizon3WithTransfer.strategies.combo_optimal.netAfterTaxKrw).toBeGreaterThan(
      horizon3WithoutTransfer.strategies.combo_optimal.netAfterTaxKrw,
    );
  });

  it('같은 과세연도 안의 ISA 이월 매도와 연말 청산이 직투 기본공제 250만 원을 이중 공제하지 않는다', () => {
    // 월 250만(연 3,000만) 5년 투자 시 4~5년차에 연초 직투->ISA 이월과 연말 직투 청산이 같은 해에 발생
    const res = simulateTaxSavingAccounts(
      makeBaseInput({
        monthlyContributionKrw: 2_500_000,
        horizonYears: 5,
        annualPriceReturnPct: 12,
        annualDividendYieldPct: 0,
        selectedStrategy: 'isa_only',
      }),
    );
    const isaRes = res.strategies.isa_only;
    // 연도별 마지막 시점 netAfterTaxKrw와 최종 netAfterTaxKrw가 정확히 일치해야 함
    expect(isaRes.yearlyCurve[isaRes.yearlyCurve.length - 1]?.netAfterTaxKrw).toBe(
      isaRes.netAfterTaxKrw,
    );
    // 최종 국내 세금이 양수이며 직투 기본공제 이중 적용 없이 정산되어야 함
    expect(isaRes.domesticTaxPaidKrw).toBeGreaterThan(0);
  });

  it('3종 프리셋 모두 연도별 곡선 길이와 납입원금 합계가 정확하고 범위 밖 입력을 안전하게 클램핑한다', () => {
    for (const preset of ACCOUNT_PRESETS) {
      const res = simulateTaxSavingAccounts(
        makeBaseInput({
          monthlyContributionKrw: preset.monthlyContributionKrw,
          annualPriceReturnPct: preset.annualPriceReturnPct,
          annualDividendYieldPct: preset.annualDividendYieldPct,
          horizonYears: preset.horizonYears,
        }),
      );
      expect(res.strategies.combo_optimal.yearlyCurve).toHaveLength(preset.horizonYears);
      expect(res.strategies.direct_only.totalPrincipalKrw).toBe(
        preset.monthlyContributionKrw * 12 * preset.horizonYears,
      );
      expect(res.efficiencyScore).toBeGreaterThanOrEqual(0);
      expect(res.efficiencyScore).toBeLessThanOrEqual(100);
    }

    const clamped = simulateTaxSavingAccounts(
      makeBaseInput({
        monthlyContributionKrw: -100,
        horizonYears: 99,
        annualPriceReturnPct: 500,
        annualDividendYieldPct: -5,
      }),
    );
    expect(clamped.input.monthlyContributionKrw).toBe(100_000);
    expect(clamped.input.horizonYears).toBe(30);
    expect(clamped.input.annualPriceReturnPct).toBe(20);
    expect(clamped.input.annualDividendYieldPct).toBe(0);
  });

  it('잘못된 런타임 열거형 입력과 극단 경계(0%/0% · 20%/10% · 3년/30년)에서도 크래시·NaN 없이 항등식을 지킨다', () => {
    const corrupted = simulateTaxSavingAccounts(
      makeBaseInput({
        salaryBracket: 'invalid_bracket' as unknown as TaxSavingAccountsInput['salaryBracket'],
        withdrawalMode: 'bad_mode' as unknown as TaxSavingAccountsInput['withdrawalMode'],
        selectedStrategy: 'unknown_strategy' as unknown as TaxSavingAccountsInput['selectedStrategy'],
        monthlyContributionKrw: Number.NaN,
        horizonYears: Number.POSITIVE_INFINITY,
        annualPriceReturnPct: Number.NaN,
        annualDividendYieldPct: Number.NEGATIVE_INFINITY,
      }),
    );
    expect(corrupted.input.salaryBracket).toBe('under_50m');
    expect(corrupted.input.withdrawalMode).toBe('pension_55');
    expect(corrupted.input.selectedStrategy).toBe('combo_optimal');
    expect(Number.isFinite(corrupted.selectedResult.netAfterTaxKrw)).toBe(true);

    const extremes = [
      { monthlyContributionKrw: 100_000, horizonYears: 3, annualPriceReturnPct: 0, annualDividendYieldPct: 0, withdrawalMode: 'early_cancel' as const },
      { monthlyContributionKrw: 5_000_000, horizonYears: 30, annualPriceReturnPct: 20, annualDividendYieldPct: 10, withdrawalMode: 'pension_55' as const },
    ];
    for (const cfg of extremes) {
      const res = simulateTaxSavingAccounts(makeBaseInput(cfg));
      for (const s of Object.values(res.strategies)) {
        expect(Number.isFinite(s.netAfterTaxKrw)).toBe(true);
        expect(Number.isFinite(s.totalTaxPaidKrw)).toBe(true);
        expect(s.totalTaxPaidKrw).toBe(s.domesticTaxPaidKrw + s.usDividendWithholdingPaidKrw);
        expect(s.yearlyCurve).toHaveLength(cfg.horizonYears);
        expect(s.yearlyCurve[s.yearlyCurve.length - 1]?.netAfterTaxKrw).toBe(s.netAfterTaxKrw);
        expect(s.vsDirectAdvantageKrw).toBe(s.netAfterTaxKrw - res.strategies.direct_only.netAfterTaxKrw);
      }
    }
  });

  it('StrategyGapChart가 1년차·NaN 기간 및 비유한 수익 곡선에서도 NaN 좌표나 가짜 2년차 눈금을 만들지 않는다 (RSI Cycle 50)', () => {
    const base = simulateTaxSavingAccounts(makeBaseInput({ horizonYears: 3 }));
    const oneYearStrategies = Object.fromEntries(
      Object.entries(base.strategies).map(([k, v]) => [
        k,
        {
          ...v,
          yearlyCurve: [{ year: 1, cumulativePrincipalKrw: 6_000_000, netAfterTaxKrw: k === 'combo_optimal' ? Number.NaN : 6_200_000 }],
        },
      ]),
    ) as typeof base.strategies;

    const htmlOneYear = renderToStaticMarkup(
      React.createElement(StrategyGapChart, {
        strategies: oneYearStrategies,
        horizonYears: 1,
        selectedStrategy: 'combo_optimal',
      }),
    );
    expect(htmlOneYear).toContain('1년차');
    expect(htmlOneYear).not.toContain('2년차');
    expect(htmlOneYear).not.toContain('NaN');

    const htmlNanHorizon = renderToStaticMarkup(
      React.createElement(StrategyGapChart, {
        strategies: oneYearStrategies,
        horizonYears: Number.NaN,
        selectedStrategy: 'direct_only',
      }),
    );
    expect(htmlNanHorizon).not.toContain('NaN');

    // RSI Cycle 111: nullish input falls back cleanly without throwing or producing -0/NaN
    const nullInputRes = simulateTaxSavingAccounts(null as unknown as Parameters<typeof simulateTaxSavingAccounts>[0]);
    expect(nullInputRes.profileBand).toBe('under_50m');
    expect(nullInputRes.strategyCode).toBe('combo_optimal');
    expect(Number.isFinite(nullInputRes.selectedResult.netAfterTaxKrw)).toBe(true);
  });
});
