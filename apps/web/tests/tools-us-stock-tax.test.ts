import { describe, expect, it } from 'vitest';
import {
  calculatePrecisionUsStockTax,
  calculateSimpleUsStockTax,
  SPOUSE_GIFT_10Y_LIMIT_KRW,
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
});
