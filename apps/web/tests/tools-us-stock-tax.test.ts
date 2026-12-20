import { describe, expect, it } from 'vitest';
import {
  buildReversePlanShareText,
  clampNumber,
} from '../src/lib/tools/us-stock-tax-reverse.js';
import {
  calculatePrecisionUsStockTax,
  calculateReverseSellPlan,
  calculateSimpleUsStockTax,
  classifyUsStockProfileBand,
  computeUsStockDefenseGrade,
  computeUsStockYearEndCutoff,
  DEPENDENT_INCOME_LIMIT_KRW,
  evaluateDependentDeductionWarning,
  formatLifestyleEquivalent,
  SPOUSE_GIFT_10Y_LIMIT_KRW,
  type PrecisionAccountType,
} from '../src/lib/tools/us-stock-tax.js';

describe('1번 계산기: 해외주식 양도소득세·손익통산 엔진', () => {
  describe('간편 모드 (calculateSimpleUsStockTax)', () => {
    it('기본값(수익 1,000만 · 손실 500만 · 전략 OFF)에서 165만 원(D등급)을 계산하고 ①+② ON 시 0원(S등급)으로 승급한다', () => {
      const baseline = calculateSimpleUsStockTax({
        grossGainKrw: 10_000_000,
        harvestableLossKrw: 5_000_000,
        enableTlh: false,
        enableTwoYearSplit: false,
        enableSpouseGift: false,
      });

      expect(baseline.naiveTaxKrw).toBe(1_650_000);
      expect(baseline.finalOptimizedTaxKrw).toBe(1_650_000);
      expect(baseline.taxSavedKrw).toBe(0);
      expect(baseline.defenseRatePct).toBe(0);
      expect(baseline.efficiencyBucket).toBe(0);
      expect(baseline.grade).toBe('D');
      expect(baseline.strategyCode).toBe('none');
      expect(baseline.profileBand).toBe('gain_10m_50m');

      const defended = calculateSimpleUsStockTax({
        grossGainKrw: 10_000_000,
        harvestableLossKrw: 5_000_000,
        enableTlh: true,
        enableTwoYearSplit: true,
        enableSpouseGift: false,
      });

      expect(defended.appliedLossKrw).toBe(5_000_000);
      expect(defended.gainAfterTlhKrw).toBe(5_000_000);
      expect(defended.immediateOptimizedTaxKrw).toBe(0);
      expect(defended.finalOptimizedTaxKrw).toBe(0);
      expect(defended.taxSavedKrw).toBe(1_650_000);
      expect(defended.defenseRatePct).toBe(100);
      expect(defended.grade).toBe('S');
      expect(defended.strategyCode).toBe('tlh_split');
      expect(defended.requiresOneYearHold).toBe(false);
    });

    it('배우자 증여(③) 10년 6억 원 평가액 한도를 초과하면 비례 취득가액 상향만 적용하고 잔여 차익은 과세한다', () => {
      // 평가액 12억 원(차익 4억 원) -> 6억/12억 = 50%만 증여 비과세 취득가액 상향, 잔여 2억 원 중 250만 공제 후 22% 과세
      const res = calculateSimpleUsStockTax({
        grossGainKrw: 400_000_000,
        harvestableLossKrw: 0,
        enableTlh: false,
        enableTwoYearSplit: false,
        enableSpouseGift: true,
        giftMarketValueKrw: 1_200_000_000,
      });

      expect(res.giftLimitExceeded).toBe(true);
      expect(res.giftRatio).toBeCloseTo(SPOUSE_GIFT_10Y_LIMIT_KRW / 1_200_000_000, 6);
      expect(res.giftExemptGainKrw).toBe(200_000_000);
      expect(res.naiveTaxKrw).toBe(Math.round((400_000_000 - 2_500_000) * 0.22));
      expect(res.immediateOptimizedTaxKrw).toBe(res.naiveTaxKrw);
      expect(res.finalOptimizedTaxKrw).toBe(Math.round((200_000_000 - 2_500_000) * 0.22));
      expect(res.spouseGiftAdditionalSavedKrw).toBe(res.naiveTaxKrw - res.finalOptimizedTaxKrw);
      expect(res.requiresOneYearHold).toBe(true);
      expect(res.strategyCode).toBe('spouse_gift_combo');
      expect(res.profileBand).toBe('gain_over_50m');
    });

    it('평가액이 6억 이하이면 배우자 증여로 전액 비과세 취득가액 상향이 적용되고 당해 즉시 절세액과 1년 보유 절세액을 분리 반환한다', () => {
      const res = calculateSimpleUsStockTax({
        grossGainKrw: 30_000_000,
        harvestableLossKrw: 5_000_000,
        enableTlh: true,
        enableTwoYearSplit: true,
        enableSpouseGift: true,
        giftMarketValueKrw: 80_000_000,
      });

      expect(res.giftLimitExceeded).toBe(false);
      expect(res.giftRatio).toBe(1);
      // ①+② 즉시 절세: 3,000만 - 500만(손익통산) - 500만(2년 분할) = 2,000만 * 22% = 440만
      expect(res.immediateOptimizedTaxKrw).toBe(4_400_000);
      // ③ 1년 보유 증여 추가 적용 시 최종 0원
      expect(res.finalOptimizedTaxKrw).toBe(0);
      expect(res.immediateTaxSavedKrw).toBe(res.naiveTaxKrw - 4_400_000);
      expect(res.spouseGiftAdditionalSavedKrw).toBe(4_400_000);
      expect(res.requiresOneYearHold).toBe(true);
    });

    it('차익이 250만 원 이하이거나 음수/NaN 입력에도 안전하게 0원으로 처리하며 strategy none일 때 efficiencyBucket은 0을 유지한다', () => {
      const underCap = calculateSimpleUsStockTax({
        grossGainKrw: 2_000_000,
        harvestableLossKrw: 0,
        enableTlh: false,
        enableTwoYearSplit: false,
        enableSpouseGift: false,
      });
      expect(underCap.naiveTaxKrw).toBe(0);
      expect(underCap.finalOptimizedTaxKrw).toBe(0);
      expect(underCap.grade).toBe('S');
      expect(underCap.strategyCode).toBe('none');
      expect(underCap.efficiencyBucket).toBe(0);

      const badInput = calculateSimpleUsStockTax({
        grossGainKrw: Number.NaN,
        harvestableLossKrw: -500_000,
        enableTlh: true,
        enableTwoYearSplit: false,
        enableSpouseGift: false,
      });
      expect(badInput.grossGainKrw).toBe(0);
      expect(badInput.harvestableLossKrw).toBe(0);
      expect(badInput.finalOptimizedTaxKrw).toBe(0);

      // TLH로 차익이 이미 0원이면 배우자 증여 스위치가 켜져 있어도 실제 전략은 tlh_only여야 함
      const tlhWipesGain = calculateSimpleUsStockTax({
        grossGainKrw: 10_000_000,
        harvestableLossKrw: 10_000_000,
        enableTlh: true,
        enableTwoYearSplit: false,
        enableSpouseGift: true,
      });
      expect(tlhWipesGain.strategyCode).toBe('tlh_only');
      expect(tlhWipesGain.spouseGiftAdditionalSavedKrw).toBe(0);
      expect(tlhWipesGain.requiresOneYearHold).toBe(false);

      // 기본공제 250만 이하(naiveTax = 0)에서는 분할 익절 ON이어도 strategyCode는 none, efficiencyBucket은 0 유지
      const underCapSplit = calculateSimpleUsStockTax({
        grossGainKrw: 2_000_000,
        harvestableLossKrw: 0,
        enableTlh: false,
        enableTwoYearSplit: true,
        enableSpouseGift: false,
      });
      expect(underCapSplit.naiveTaxKrw).toBe(0);
      expect(underCapSplit.strategyCode).toBe('none');
      expect(underCapSplit.efficiencyBucket).toBe(0);
    });
  });

  describe('종목별 정밀 모드 (calculatePrecisionUsStockTax — ASSET 불변식 계승)', () => {
    it('본인 해외계좌와 배우자 해외계좌는 절대 교차 손익통산하지 않으며 각각 250만 원 기본공제를 독립 적용한다', () => {
      // 본인 계좌: +1,000만 원 수익 (손실 없음) -> 세금 (1,000만 - 250만) * 22% = 165만 원
      // 배우자 계좌: -1,000만 원 손실 (수익 없음) -> 세금 0원
      // 교차 통산이 금지되므로 본인 세금은 그대로 165만 원이어야 함!
      const fx = 1_000;
      const res = calculatePrecisionUsStockTax({
        lots: [
          {
            id: 'self-gain',
            ticker: 'NVDA',
            accountType: 'self_overseas',
            buyPrice: 100,
            currentPrice: 200,
            sellShares: 100, // +$10,000 = +1,000만 원
          },
          {
            id: 'spouse-loss',
            ticker: 'INTC',
            accountType: 'spouse_overseas',
            buyPrice: 200,
            currentPrice: 100,
            sellShares: 100, // -$10,000 = -1,000만 원
          },
        ],
        usdKrwRate: fx,
        enableTwoYearSplit: false,
        enableSpouseGift: false,
      });

      expect(res.crossTaxpayerLossOffsetAllowed).toBe(false);
      expect(res.crossTaxpayerLossOffsetKrw).toBe(0);
      expect(res.selfSummary.positiveGainKrw).toBe(10_000_000);
      expect(res.selfSummary.harvestedLossKrw).toBe(0);
      expect(res.selfSummary.finalTaxKrw).toBe(1_650_000);
      expect(res.spouseSummary.harvestedLossKrw).toBe(10_000_000);
      expect(res.spouseSummary.finalTaxKrw).toBe(0);
      expect(res.finalOptimizedTaxKrw).toBe(1_650_000);
      expect(res.taxSavedKrw).toBe(0);
      expect(res.strategyCode).toBe('none');
      expect(res.efficiencyBucket).toBe(0);
    });

    it('국내 주식 계좌(domestic_krw)는 수익이든 손실이든 해외 22% 양도세 합산에서 완전히 분리된다', () => {
      const res = calculatePrecisionUsStockTax({
        lots: [
          {
            id: 'self-us',
            ticker: 'MSFT',
            accountType: 'self_overseas',
            buyPrice: 300,
            currentPrice: 400,
            sellShares: 100, // +$10,000 * 1,400 = +1,400만 원
          },
          {
            id: 'kr-loss',
            ticker: '005930',
            accountType: 'domestic_krw',
            buyPrice: 80_000,
            currentPrice: 50_000,
            sellShares: 500, // -1,500만 원 국내 손실 (해외 양도세와 통산 불가)
          },
          {
            id: 'kr-gain',
            ticker: '000660',
            accountType: 'domestic_krw',
            buyPrice: 100_000,
            currentPrice: 200_000,
            sellShares: 200, // +2,000만 원 국내 수익 (해외 양도세 합산 제외)
          },
        ],
        usdKrwRate: 1_400,
        enableTwoYearSplit: false,
        enableSpouseGift: false,
      });

      expect(res.domesticSummary.positiveGainKrw).toBe(20_000_000);
      expect(res.domesticSummary.harvestedLossKrw).toBe(15_000_000);
      expect(res.domesticSummary.finalTaxKrw).toBe(0);
      // 본인 해외 세금은 국내 손익과 무관하게 (1,400만 - 250만) * 22% = 253만 원
      expect(res.selfSummary.finalTaxKrw).toBe(Math.round((14_000_000 - 2_500_000) * 0.22));
      expect(res.finalOptimizedTaxKrw).toBe(res.selfSummary.finalTaxKrw);
    });

    it('동일 계좌 내 손실 종목은 자동 손익통산하고, 배우자 증여(③)는 본인 해외 계좌에만 적용(배우자 계좌 중복 미적용)한다', () => {
      const fx = 1_000;
      const res = calculatePrecisionUsStockTax({
        lots: [
          {
            id: 'self-win',
            ticker: 'NVDA',
            accountType: 'self_overseas',
            buyPrice: 100,
            currentPrice: 200,
            sellShares: 200, // +2,000만 원 (평가액 4,000만 원)
          },
          {
            id: 'self-lose',
            ticker: 'INTC',
            accountType: 'self_overseas',
            buyPrice: 100,
            currentPrice: 50,
            sellShares: 100, // -500만 원 -> 본인 계좌 내 통산 후 순차익 1,500만 원
          },
          {
            id: 'spouse-win',
            ticker: 'AAPL',
            accountType: 'spouse_overseas',
            buyPrice: 100,
            currentPrice: 200,
            sellShares: 100, // +1,000만 원 -> 배우자 계좌는 증여 ③ 중복 적용 불가!
          },
        ],
        usdKrwRate: fx,
        enableTwoYearSplit: false,
        enableSpouseGift: true,
      });

      // naiveTax: 본인 (2,000만-250만)*22% = 385만 + 배우자 (1,000만-250만)*22% = 165만 => 550만
      expect(res.naiveTaxKrw).toBe(5_500_000);
      // immediateTax (계좌 내 TLH): 본인 (1,500만-250만)*22% = 275만 + 배우자 165만 => 440만
      expect(res.immediateOptimizedTaxKrw).toBe(4_400_000);
      // finalTax (배우자 증여 ③ ON): 본인 0원 + 배우자 165만 유지 => 165만
      expect(res.selfSummary.finalTaxKrw).toBe(0);
      expect(res.selfSummary.deductionAppliedKrw).toBe(0);
      expect(res.spouseSummary.finalTaxKrw).toBe(1_650_000);
      expect(res.finalOptimizedTaxKrw).toBe(1_650_000);
      expect(res.requiresOneYearHold).toBe(true);
      expect(res.strategyCode).toBe('spouse_gift_combo');
    });

    it('정밀 모드에서 수익 종목 평가액이 6억 원을 초과하고 손실 종목이 함께 있으면 수익 종목만 6억 한도 증여 후 잔여 수익과 손실을 통산한다', () => {
      // NVDA: 평가액 12억(수익 +6억) -> 6억 한도 증여(50%)로 +3억 차익 제거, 본인 계좌 잔여 +3억
      // INTC: 손실 -1억 -> 본인 계좌 내 잔여 +3억과 상계 -> 순차익 2억 -> (2억 - 250만) * 22% = 4,345만 원
      const res = calculatePrecisionUsStockTax({
        lots: [
          {
            id: 'nvda-big',
            ticker: 'NVDA',
            accountType: 'self_overseas',
            buyPrice: 500,
            currentPrice: 1_000,
            sellShares: 1_200,
          },
          {
            id: 'intc-loss',
            ticker: 'INTC',
            accountType: 'self_overseas',
            buyPrice: 200,
            currentPrice: 100,
            sellShares: 1_000,
          },
        ],
        usdKrwRate: 1_000,
        enableTwoYearSplit: false,
        enableSpouseGift: true,
      });

      expect(res.giftRatio).toBeCloseTo(0.5, 6);
      expect(res.giftLimitExceeded).toBe(true);
      expect(res.selfSummary.finalTaxKrw).toBe(Math.round((200_000_000 - 2_500_000) * 0.22));
      expect(res.selfSummary.deductionAppliedKrw).toBe(2_500_000);
    });
  });

  describe('연말정산 부양가족(100만 원) 경고 판별 (evaluateDependentDeductionWarning)', () => {
    it('100만 원 이하 none, 100만 초과~250만 이하 tax_free_trap, 250만 초과 over_deduction을 정확히 판별한다', () => {
      expect(evaluateDependentDeductionWarning(0).level).toBe('none');
      expect(evaluateDependentDeductionWarning(DEPENDENT_INCOME_LIMIT_KRW).level).toBe('none');
      expect(evaluateDependentDeductionWarning(-500_000).level).toBe('none');

      const trap = evaluateDependentDeductionWarning(2_400_000);
      expect(trap.level).toBe('tax_free_trap');
      expect(trap.excessOverDependentLimitKrw).toBe(1_400_000);
      expect(trap.marginalTaxSavedOver100mKrw).toBe(Math.round(1_400_000 * 0.22));

      const trapCap = evaluateDependentDeductionWarning(2_500_000);
      expect(trapCap.level).toBe('tax_free_trap');
      expect(trapCap.marginalTaxSavedOver100mKrw).toBe(330_000);

      const over = evaluateDependentDeductionWarning(5_000_000);
      expect(over.level).toBe('over_deduction');
      expect(over.marginalTaxSavedOver100mKrw).toBe(330_000);
    });
  });

  describe('매도 수량 역산 엔진 (calculateReverseSellPlan)', () => {
    it('수익 종목: 250만 원 / 부양가족 100만 원 기준 비과세 매도 주수(정수 내림·소수점 내림)와 보유 수량 캡을 정확히 계산한다', () => {
      // 평단 $100, 현재가 $150, 환율 1,400 -> 주당 차익 +70,000원
      // 250만 / 7만 = 35.714... -> 정수 35주, 소수점 35.71주
      const basic = calculateReverseSellPlan({
        realizedNetPnlKrw: 0,
        limitMode: 'basic_250m',
        buyPriceUsd: 100,
        currentPriceUsd: 150,
        usdKrwRate: 1_400,
      });
      expect(basic.scenario).toBe('profit_within_limit');
      expect(basic.recommendedWholeShares).toBe(35);
      expect(basic.recommendedFractionalShares).toBe(35.71);
      expect(basic.expectedStockPnlKrw).toBe(35 * 70_000);
      expect(basic.projectedTaxKrw).toBe(0);
      expect(basic.dependentWarning.level).toBe('tax_free_trap');

      // 부양가족 100만 원 기준 -> 100만 / 7만 = 14.285... -> 정수 14주, 소수점 14.28주, 경고 none
      const dep = calculateReverseSellPlan({
        realizedNetPnlKrw: 0,
        limitMode: 'dependent_100m',
        buyPriceUsd: 100,
        currentPriceUsd: 150,
        usdKrwRate: 1_400,
      });
      expect(dep.scenario).toBe('profit_within_limit');
      expect(dep.recommendedWholeShares).toBe(14);
      expect(dep.recommendedFractionalShares).toBe(14.28);
      expect(dep.dependentWarning.level).toBe('none');

      // 보유 수량 20주 입력 시 20주로 캡
      const capped = calculateReverseSellPlan({
        realizedNetPnlKrw: 0,
        limitMode: 'basic_250m',
        buyPriceUsd: 100,
        currentPriceUsd: 150,
        usdKrwRate: 1_400,
        ownedShares: 20,
      });
      expect(capped.cappedByOwnedShares).toBe(true);
      expect(capped.recommendedWholeShares).toBe(20);
      expect(capped.recommendedFractionalShares).toBe(20);

      // 기실현 손실 -100만 원이 있으면 250만 한도까지 총 350만 원 차익 매도 가능 -> 50주
      const withPriorLoss = calculateReverseSellPlan({
        realizedNetPnlKrw: -1_000_000,
        limitMode: 'basic_250m',
        buyPriceUsd: 100,
        currentPriceUsd: 150,
        usdKrwRate: 1_400,
      });
      expect(withPriorLoss.remainingAllowanceKrw).toBe(3_500_000);
      expect(withPriorLoss.recommendedWholeShares).toBe(50);

      // 고가주(1주 차익 300만 > 250만 한도)는 정수 0주, 소수점 0.83주 안내
      const highPrice = calculateReverseSellPlan({
        realizedNetPnlKrw: 0,
        limitMode: 'basic_250m',
        buyPriceUsd: 1_000,
        currentPriceUsd: 4_000,
        usdKrwRate: 1_000,
      });
      expect(highPrice.scenario).toBe('profit_within_limit');
      expect(highPrice.recommendedWholeShares).toBe(0);
      expect(highPrice.recommendedFractionalShares).toBe(0.83);
      expect(highPrice.projectedTaxKrw).toBe(0);
    });

    it('손실 종목: 초과 수익 상쇄에 필요한 최소 손절 주수(올림), 보유 수량 부족 시 잔여 세액, 거래비용 비교를 계산한다', () => {
      // 기실현 +600만 (초과분 350만, 기본 세금 77만), 평단 $100 -> 현재가 $70 (-$30 * 1,000 = -30,000원/주)
      // 350만 / 3만 = 116.666... -> 올림 117주 손절 시 세금 0원 (77만 원 전액 절감)
      const fullOffset = calculateReverseSellPlan({
        realizedNetPnlKrw: 6_000_000,
        limitMode: 'basic_250m',
        buyPriceUsd: 100,
        currentPriceUsd: 70,
        usdKrwRate: 1_000,
      });
      expect(fullOffset.scenario).toBe('loss_offset_needed');
      expect(fullOffset.excessGainKrw).toBe(3_500_000);
      expect(fullOffset.recommendedWholeShares).toBe(117);
      expect(fullOffset.projectedTaxKrw).toBe(0);
      expect(fullOffset.estimatedTaxSavedKrw).toBe(770_000);
      expect(fullOffset.estimatedRoundTripCostKrw).toBeGreaterThan(0);
      expect(fullOffset.netBenefitAfterFeeKrw).toBeGreaterThan(0);

      // 보유 수량이 50주뿐이면 150만 원만 상쇄 -> 잔여 순차익 450만 -> 세금 44만 원, 절세 33만 원
      const partial = calculateReverseSellPlan({
        realizedNetPnlKrw: 6_000_000,
        limitMode: 'basic_250m',
        buyPriceUsd: 100,
        currentPriceUsd: 70,
        usdKrwRate: 1_000,
        ownedShares: 50,
      });
      expect(partial.cappedByOwnedShares).toBe(true);
      expect(partial.recommendedWholeShares).toBe(50);
      expect(partial.projectedNetPnlKrw).toBe(4_500_000);
      expect(partial.projectedTaxKrw).toBe(440_000);
      expect(partial.estimatedTaxSavedKrw).toBe(330_000);
    });

    it('이미 한도 초과, 손절 불필요, 평단가=현재가 및 잘못된 입력을 안전하게 분류한다', () => {
      expect(
        calculateReverseSellPlan({
          realizedNetPnlKrw: 3_000_000,
          limitMode: 'basic_250m',
          buyPriceUsd: 100,
          currentPriceUsd: 120,
          usdKrwRate: 1_400,
        }).scenario,
      ).toBe('profit_limit_exceeded');

      expect(
        calculateReverseSellPlan({
          realizedNetPnlKrw: 1_500_000,
          limitMode: 'basic_250m',
          buyPriceUsd: 100,
          currentPriceUsd: 80,
          usdKrwRate: 1_400,
        }).scenario,
      ).toBe('loss_not_needed');

      expect(
        calculateReverseSellPlan({
          realizedNetPnlKrw: 0,
          limitMode: 'basic_250m',
          buyPriceUsd: 100,
          currentPriceUsd: 100,
          usdKrwRate: 1_400,
        }).scenario,
      ).toBe('flat_or_invalid');
    });
  });

  describe('연말 T+1 귀속 마감일 계산 (computeUsStockYearEndCutoff)', () => {
    it('2026년·2027년·2028년 달력과 12월 31일 한국 증시 휴장을 반영해 안전한 마감일을 산출한다', () => {
      // 2026: 12/31(목) KRX 휴장 -> 마지막 국내 영업일 12/30(수) -> 미국 정규장 12/29(화) -> KST 12월 30일(수) 새벽
      const y2026 = computeUsStockYearEndCutoff(2026);
      expect(y2026.taxYear).toBe(2026);
      expect(y2026.safeUsTradeDateIso).toBe('2026-12-29');
      expect(y2026.safeKstDeadlineLabel).toBe('12월 30일(수) 새벽 장 마감 전');
      expect(y2026.nextYearTaxYear).toBe(2027);

      // 2027: 12/31(금) KRX 휴장 -> 마지막 국내 영업일 12/30(목) -> 미국 정규장 12/29(수) -> KST 12월 30일(목) 새벽
      const y2027 = computeUsStockYearEndCutoff(2027);
      expect(y2027.safeUsTradeDateIso).toBe('2027-12-29');
      expect(y2027.safeKstDeadlineLabel).toBe('12월 30일(목) 새벽 장 마감 전');

      // 2028: 12/31(일), 마지막 평일 12/29(금) KRX 휴장 -> 마지막 국내 영업일 12/28(목) -> 미국 정규장 12/27(수) -> KST 12월 28일(목) 새벽
      const y2028 = computeUsStockYearEndCutoff(2028);
      expect(y2028.safeUsTradeDateIso).toBe('2028-12-27');
      expect(y2028.safeKstDeadlineLabel).toBe('12월 28일(목) 새벽 장 마감 전');
    });
  });

  describe('경계값·비유한 입력·소수점 공유 문구 방어 (RSI Cycle 20)', () => {
    it('비유한(NaN/Infinity) 입력에서 등급·프로필 밴드·생활비 환산 문구가 NaN이나 오분류를 내지 않는다', () => {
      expect(classifyUsStockProfileBand(Number.NaN)).toBe('gain_under_10m');
      expect(classifyUsStockProfileBand(-5_000_000)).toBe('gain_under_10m');
      expect(computeUsStockDefenseGrade(Number.NaN, 0)).toEqual({ defenseRatePct: 100, grade: 'S' });
      expect(computeUsStockDefenseGrade(1_000_000, Number.NaN)).toEqual({
        defenseRatePct: 0,
        grade: 'D',
      });
      expect(formatLifestyleEquivalent(Number.NaN)).toBe('아직 줄인 세금이 없습니다');
      expect(formatLifestyleEquivalent(Number.POSITIVE_INFINITY)).toBe('아직 줄인 세금이 없습니다');
    });

    it('정밀 모드에서 기본공제 250만 이하(naiveTax=0)이면 strategyCode는 none, efficiencyBucket은 0을 유지하고 잘못된 계좌 타입도 안전 처리한다', () => {
      const underCap = calculatePrecisionUsStockTax({
        lots: [
          {
            id: 'small-gain',
            ticker: '   ',
            accountType: 'unknown_bucket' as unknown as PrecisionAccountType,
            buyPrice: 100,
            currentPrice: 110,
            sellShares: 100, // +100만 원 (< 250만 공제 -> naiveTax=0)
          },
        ],
        usdKrwRate: 1_000,
        enableTwoYearSplit: true,
        enableSpouseGift: true,
      });
      expect(underCap.naiveTaxKrw).toBe(0);
      expect(underCap.strategyCode).toBe('none');
      expect(underCap.efficiencyBucket).toBe(0);
      expect(underCap.lots[0]?.ticker).toBe('TICKER');
      expect(underCap.lots[0]?.accountType).toBe('self_overseas');
    });

    it('손실 상쇄 역산에서 1주 미만 소수점 보유·상쇄 시 공유 문구가 "최소 0주 팔기" 대신 소수점 수량을 출력한다', () => {
      // 초과 차익 50만 원, 1주당 손실 100만 원 -> 필요 수량 0.5주, 보유 수량 0.75주(충분, 정수 0주)
      const plan = calculateReverseSellPlan({
        realizedNetPnlKrw: 3_000_000,
        limitMode: 'basic_250m',
        buyPriceUsd: 2_000,
        currentPriceUsd: 1_000,
        usdKrwRate: 1_000,
        ownedShares: 0.75,
      });
      expect(plan.scenario).toBe('loss_offset_needed');
      expect(plan.cappedByOwnedShares).toBe(false);
      expect(plan.recommendedWholeShares).toBe(0);
      expect(plan.recommendedFractionalShares).toBe(0.5);

      const text = buildReversePlanShareText({
        plan,
        yearEndCutoff: computeUsStockYearEndCutoff(2026),
        shareUrl: 'https://roundfolio.net/tools/us-stock-tax',
      });
      expect(text).not.toContain('최소 0주 팔기');
      expect(text).toContain('소수점 0.5주 팔기');
    });

    it('소수점 보유 주수가 필요 주수를 충족하지만 정수 주수만으로는 부족할 때(예: 보유 2.5주, 필요 2.2주) 소수점 매도를 안내해 세금 0원을 달성한다 (RSI Cycle 39)', () => {
      // 기실현 +470만 (초과분 220만, 기본 세금 48.4만), 주당 손실 100만 -> 필요 2.2주, 보유 2.5주
      const plan = calculateReverseSellPlan({
        realizedNetPnlKrw: 4_700_000,
        limitMode: 'basic_250m',
        buyPriceUsd: 2_000,
        currentPriceUsd: 1_000,
        usdKrwRate: 1_000,
        ownedShares: 2.5,
      });
      expect(plan.scenario).toBe('loss_offset_needed');
      expect(plan.cappedByOwnedShares).toBe(false);
      expect(plan.recommendedWholeShares).toBe(0);
      expect(plan.recommendedFractionalShares).toBe(2.2);
      expect(plan.projectedNetPnlKrw).toBe(2_500_000);
      expect(plan.projectedTaxKrw).toBe(0);
      expect(plan.estimatedTaxSavedKrw).toBe(484_000);

      const text = buildReversePlanShareText({
        plan,
        yearEndCutoff: computeUsStockYearEndCutoff(2026),
        shareUrl: 'https://roundfolio.net/tools/us-stock-tax',
      });
      expect(text).toContain('소수점 2.2주 팔기');
      expect(text).not.toContain('최소 2주 팔기');
    });

    it('주당 손익이 0.01원 미만인 극미세 가격 차이는 flat_or_invalid로 차단하고 극단 가격·한도 입력에서도 안전한 정수 범위를 유지한다 (RSI Cycle 39)', () => {
      const tinyDiff = calculateReverseSellPlan({
        realizedNetPnlKrw: 0,
        limitMode: 'basic_250m',
        buyPriceUsd: 100,
        currentPriceUsd: 100.00000001,
        usdKrwRate: 1_400,
      });
      expect(tinyDiff.scenario).toBe('flat_or_invalid');

      const hugeProceeds = calculateReverseSellPlan({
        realizedNetPnlKrw: -2_000_000_000,
        limitMode: 'basic_250m',
        buyPriceUsd: 99_999_999.99,
        currentPriceUsd: 100_000_000,
        usdKrwRate: 3_000,
      });
      expect(hugeProceeds.scenario).toBe('profit_within_limit');
      expect(Number.isSafeInteger(hugeProceeds.expectedSellProceedsKrw)).toBe(true);
      expect(Number.isSafeInteger(hugeProceeds.estimatedRoundTripCostKrw)).toBe(true);
      expect(Number.isFinite(hugeProceeds.recommendedFractionalShares)).toBe(true);
    });

    it('정밀 모드 극단 상한 매매 로트에서도 취득가·매도액·손익 원화가 안전한 정수 범위(MAX_SAFE_INTEGER)를 넘지 않는다 (RSI Cycle 57)', () => {
      const res = calculatePrecisionUsStockTax({
        lots: [
          {
            id: 'max-lot',
            ticker: 'BRKA',
            accountType: 'self_overseas',
            buyPrice: 100_000_000,
            currentPrice: 100_000_000,
            sellShares: 10_000_000,
          },
          {
            id: 'max-gain-lot',
            ticker: 'NVDA',
            accountType: 'self_overseas',
            buyPrice: 1,
            currentPrice: 100_000_000,
            sellShares: 10_000_000,
          },
        ],
        usdKrwRate: 3_000,
        enableTwoYearSplit: false,
        enableSpouseGift: false,
      });
      for (const lot of res.lots) {
        expect(Number.isSafeInteger(lot.costBasisKrw)).toBe(true);
        expect(Number.isSafeInteger(lot.sellValueKrw)).toBe(true);
        expect(Number.isSafeInteger(lot.pnlKrw)).toBe(true);
      }
      expect(Number.isFinite(res.finalOptimizedTaxKrw)).toBe(true);
      expect(Number.isFinite(res.naiveTaxKrw)).toBe(true);
    });

    it('소수점 보유 주수가 필요 주수와 2자리 올림 사이일 때도 초과 수익을 완전 상쇄하고, 실효 없는 배우자 증여를 오분류하지 않으며 부양가족 100만 공유 문구를 정확히 생성한다 (RSI Cycle 68)', () => {
      // 초과 수익 200.4만, 주당 손실 100만 -> rawShares = 2.004, rawFrac = 2.01, ownedShares = 2.005 (충분!)
      const narrowFrac = calculateReverseSellPlan({
        realizedNetPnlKrw: 4_504_000,
        limitMode: 'basic_250m',
        buyPriceUsd: 2_000,
        currentPriceUsd: 1_000,
        usdKrwRate: 1_000,
        ownedShares: 2.005,
      });
      expect(narrowFrac.cappedByOwnedShares).toBe(false);
      expect(narrowFrac.recommendedFractionalShares).toBe(2.005);
      expect(narrowFrac.projectedNetPnlKrw).toBeLessThanOrEqual(2_500_000);
      expect(narrowFrac.projectedTaxKrw).toBe(0);

      // 부양가족 100만 원 모드(기실현 200만 -> 세금 0원이지만 100만 기준 초과) 공유 문구
      const depOffset = calculateReverseSellPlan({
        realizedNetPnlKrw: 2_000_000,
        limitMode: 'dependent_100m',
        buyPriceUsd: 200,
        currentPriceUsd: 100,
        usdKrwRate: 1_000,
      });
      expect(depOffset.scenario).toBe('loss_offset_needed');
      const depShare = buildReversePlanShareText({
        plan: depOffset,
        yearEndCutoff: computeUsStockYearEndCutoff(2026),
        shareUrl: 'https://roundfolio.net/tools/us-stock-tax',
      });
      expect(depShare).toContain('부양가족 기준(100만 원) 맞추려면');
      expect(depShare).not.toContain('세금 0원 절약');

      // 간편 모드: 2년 분할(500만 공제)만으로 이미 세금 0원인데 배우자 증여 ON -> split_only (not spouse_gift_combo)
      const splitAlreadyZero = calculateSimpleUsStockTax({
        grossGainKrw: 4_000_000,
        harvestableLossKrw: 0,
        enableTlh: false,
        enableTwoYearSplit: true,
        enableSpouseGift: true,
      });
      expect(splitAlreadyZero.spouseGiftAdditionalSavedKrw).toBe(0);
      expect(splitAlreadyZero.requiresOneYearHold).toBe(false);
      expect(splitAlreadyZero.strategyCode).toBe('split_only');

      // 정밀 모드: 본인 계좌는 이미 250만 이하(0원), 배우자 계좌만 과세인데 배우자 증여 ON -> none (not spouse_gift_combo)
      const precisionNoGiftEffect = calculatePrecisionUsStockTax({
        lots: [
          {
            id: 'self-small',
            ticker: 'AAPL',
            accountType: 'self_overseas',
            buyPrice: 100,
            currentPrice: 120,
            sellShares: 100, // +200만 (비과세)
          },
          {
            id: 'spouse-big',
            ticker: 'NVDA',
            accountType: 'spouse_overseas',
            buyPrice: 100,
            currentPrice: 200,
            sellShares: 100, // +1,000만 (과세 165만)
          },
        ],
        usdKrwRate: 1_000,
        enableTwoYearSplit: false,
        enableSpouseGift: true,
      });
      expect(precisionNoGiftEffect.spouseGiftAdditionalSavedKrw).toBe(0);
      expect(precisionNoGiftEffect.strategyCode).toBe('none');
      expect(precisionNoGiftEffect.efficiencyBucket).toBe(0);

      // Non-array/nullish lots never crash, and -0 never leaks from reverse calculator (Cycle 103)
      const malformedLots = calculatePrecisionUsStockTax({
        lots: [null as unknown as never, { id: '', ticker: '', accountType: 'self_overseas', buyPrice: 10, currentPrice: 10, sellShares: 1 }],
        usdKrwRate: 1_400,
        enableTwoYearSplit: false,
        enableSpouseGift: false,
      });
      expect(malformedLots.lots).toHaveLength(1);
      expect(malformedLots.lots[0]?.id).toBe('lot-1');
      expect(malformedLots.lots[0]?.ticker).toBe('TICKER');
      expect(
        calculatePrecisionUsStockTax({
          lots: null as unknown as never,
          usdKrwRate: 1_400,
          enableTwoYearSplit: false,
          enableSpouseGift: false,
        }).lots,
      ).toEqual([]);

      const negZeroReverse = calculateReverseSellPlan({
        realizedNetPnlKrw: -0,
        limitMode: 'basic_250m',
        buyPriceUsd: 100,
        currentPriceUsd: 100,
        usdKrwRate: 1_400,
      });
      expect(Object.is(negZeroReverse.realizedNetPnlKrw, 0)).toBe(true);
      expect(Object.is(negZeroReverse.projectedNetPnlKrw, 0)).toBe(true);

      const tinyLossReverse = calculateReverseSellPlan({
        realizedNetPnlKrw: 3_000_000,
        limitMode: 'basic_250m',
        buyPriceUsd: 100.01,
        currentPriceUsd: 100,
        usdKrwRate: 1_000,
        ownedShares: 0.001,
      });
      expect(Object.is(tinyLossReverse.expectedStockPnlKrw, 0) || tinyLossReverse.expectedStockPnlKrw < 0).toBe(true);
      expect(Object.is(tinyLossReverse.expectedStockPnlKrw, -0)).toBe(false);

      // RSI Cycle 111: NaN fallback in clampNumber and nullish inputs never throw or emit NaN
      expect(clampNumber(Number.NaN, 10, 100, Number.NaN)).toBe(10);
      expect(calculateSimpleUsStockTax(null as unknown as Parameters<typeof calculateSimpleUsStockTax>[0]).naiveTaxKrw).toBe(0);
      expect(calculatePrecisionUsStockTax(null as unknown as Parameters<typeof calculatePrecisionUsStockTax>[0]).lots).toEqual([]);
      expect(calculateReverseSellPlan(null as unknown as Parameters<typeof calculateReverseSellPlan>[0]).scenario).toBe('flat_or_invalid');
      expect(buildReversePlanShareText(null as unknown as Parameters<typeof buildReversePlanShareText>[0])).toBe('');
    });
  });
});
