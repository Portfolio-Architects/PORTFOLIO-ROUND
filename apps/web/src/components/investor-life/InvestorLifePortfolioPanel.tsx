import { formatKrwMan, REGION_META } from '../../lib/investor-life/birth.js';
import {
  getAdaptiveBucketLabels,
  getAdaptiveHousingLabel,
  getAdaptivePortfolioPresets,
  getInvestDepthTier,
} from '../../lib/investor-life/era-context.js';
import type { LifeSimState, PortfolioAllocation } from '../../lib/investor-life/types.js';
import { ALLOC_BAR_COLORS, ALLOC_KEYS } from './investor-life-ui-helpers.js';

export interface BuyHomeInfo {
  canBuy: boolean;
  priceMan: number;
  requiredDownMan: number;
  liquidAssetsMan: number;
}

interface InvestorLifePortfolioPanelProps {
  simState: LifeSimState;
  inMobileSheet: boolean;
  buyHomeInfo: BuyHomeInfo;
  onApplyPreset: (allocation: PortfolioAllocation) => void;
  onAdjustAllocation: (key: keyof PortfolioAllocation, delta: number) => void;
  onQuickBuyHome: () => void;
  onQuickSellHome: () => void;
}

export function AllocationSummaryInline({
  simState,
  includeTestId = true,
}: {
  simState: LifeSimState;
  includeTestId?: boolean;
}) {
  const depthTier = getInvestDepthTier(simState.investDepth);
  const bucketLabels = getAdaptiveBucketLabels(simState.year, depthTier);
  return (
    <span data-testid={includeTestId ? 'il-alloc-summary' : undefined} className="tabular-num">
      {bucketLabels.shortCash} <span className="font-mono-num">{simState.allocation.cashPct}%</span> /{' '}
      {bucketLabels.shortKr} <span className="font-mono-num">{simState.allocation.krStockPct}%</span> /{' '}
      {bucketLabels.shortUs} <span className="font-mono-num">{simState.allocation.usStockPct}%</span> /{' '}
      {bucketLabels.shortHighRisk}{' '}
      <span className="font-mono-num">{simState.allocation.highRiskPct}%</span>
    </span>
  );
}

export function InvestorLifePortfolioPanel({
  simState,
  inMobileSheet,
  buyHomeInfo,
  onApplyPreset,
  onAdjustAllocation,
  onQuickBuyHome,
  onQuickSellHome,
}: InvestorLifePortfolioPanelProps) {
  const depthTier = getInvestDepthTier(simState.investDepth);
  const bucketLabels = getAdaptiveBucketLabels(simState.year, depthTier);
  const adaptivePresets = getAdaptivePortfolioPresets(simState.year, depthTier);
  const housingLabel = getAdaptiveHousingLabel(simState.housing, simState.year);
  const currentRegionMeta = REGION_META[simState.currentRegion];
  const totalLiquidMan =
    simState.cashMan + simState.krStockMan + simState.usStockMan + simState.highRiskMan;
  const formatActualShare = (amountMan: number): string | null => {
    if (simState.age < 20 || totalLiquidMan <= 0) return null;
    return `${Math.round((amountMan / totalLiquidMan) * 100)}%`;
  };

  const getAllocLabel = (key: keyof PortfolioAllocation): string => {
    if (key === 'cashPct') return bucketLabels.cash;
    if (key === 'krStockPct') return bucketLabels.krStock;
    if (key === 'usStockPct') return bucketLabels.usStock;
    return bucketLabels.highRisk;
  };

  return (
    <>
      <div
        className={
          inMobileSheet
            ? 'space-y-3'
            : 'rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 sm:p-5'
        }
      >
        {!inMobileSheet && (
          <div className="border-b border-[var(--border-hairline)] pb-2.5">
            <h3 className="font-editorial-serif text-[15.5px] font-bold text-[var(--ink-primary)]">
              {depthTier === 'everyday' ? '보유 자산과 저축 배분' : '자산 구성과 배분'}
            </h3>
            {simState.age >= 20 && (
              <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                목표 <AllocationSummaryInline simState={simState} />
              </p>
            )}
          </div>
        )}

        <dl
          className={
            inMobileSheet
              ? 'grid grid-cols-2 gap-x-4 gap-y-1 text-[12px] tabular-num'
              : 'mt-3 space-y-1.5 text-[12.5px] tabular-num'
          }
        >
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--ink-secondary)]">{bucketLabels.cash}</dt>
            <dd className="font-semibold text-[var(--ink-primary)]">
              {formatKrwMan(simState.cashMan, { compact: inMobileSheet })}
              {formatActualShare(simState.cashMan) && (
                <span className="ml-1 font-mono-num text-[11px] font-normal text-[var(--ink-muted)]">
                  {formatActualShare(simState.cashMan)}
                </span>
              )}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--ink-secondary)]">{bucketLabels.krStock}</dt>
            <dd className="font-semibold text-[var(--ink-primary)]">
              {formatKrwMan(simState.krStockMan, { compact: inMobileSheet })}
              {formatActualShare(simState.krStockMan) && (
                <span className="ml-1 font-mono-num text-[11px] font-normal text-[var(--ink-muted)]">
                  {formatActualShare(simState.krStockMan)}
                </span>
              )}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--ink-secondary)]">{bucketLabels.usStock}</dt>
            <dd className="font-semibold text-[var(--ink-primary)]">
              {formatKrwMan(simState.usStockMan, { compact: inMobileSheet })}
              {formatActualShare(simState.usStockMan) && (
                <span className="ml-1 font-mono-num text-[11px] font-normal text-[var(--ink-muted)]">
                  {formatActualShare(simState.usStockMan)}
                </span>
              )}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--ink-secondary)]">{bucketLabels.highRisk}</dt>
            <dd className="font-semibold text-[var(--ink-primary)]">
              {formatKrwMan(simState.highRiskMan, { compact: inMobileSheet })}
              {formatActualShare(simState.highRiskMan) && (
                <span className="ml-1 font-mono-num text-[11px] font-normal text-[var(--ink-muted)]">
                  {formatActualShare(simState.highRiskMan)}
                </span>
              )}
            </dd>
          </div>
          {simState.homeValueMan > 0 && (
            <div
              className={`flex justify-between gap-2 border-t border-[var(--border-hairline)] pt-1.5 ${
                inMobileSheet ? 'col-span-2' : ''
              }`}
            >
              <dt className="text-[var(--ink-secondary)]">보유 주택 시세</dt>
              <dd className="font-semibold text-[var(--ink-primary)]">
                {formatKrwMan(simState.homeValueMan)}
              </dd>
            </div>
          )}
          {simState.mortgageDebtMan + simState.otherDebtMan > 0 && (
            <div className={`flex justify-between gap-2 ${inMobileSheet ? 'col-span-2' : ''}`}>
              <dt className="text-[var(--ink-secondary)]">총 부채</dt>
              <dd className="font-semibold text-[var(--semantic-pressure)]">
                -{formatKrwMan(simState.mortgageDebtMan + simState.otherDebtMan)}
              </dd>
            </div>
          )}
          {simState.annualPensionMan > 0 && (
            <div className={`flex justify-between gap-2 ${inMobileSheet ? 'col-span-2' : ''}`}>
              <dt className="text-[var(--ink-secondary)]">연간 노후 연금</dt>
              <dd className="font-semibold text-[var(--semantic-benefit)]">
                {formatKrwMan(simState.annualPensionMan)}
              </dd>
            </div>
          )}
          {simState.bioMaintenanceCostMan > 0 && (
            <div className={`flex justify-between gap-2 ${inMobileSheet ? 'col-span-2' : ''}`}>
              <dt className="text-[var(--ink-secondary)]">
                생체 연장 유지비 ({simState.bioAugmentLevel}단계)
              </dt>
              <dd className="font-semibold text-[var(--semantic-pressure)]">
                -{formatKrwMan(simState.bioMaintenanceCostMan)}/년
              </dd>
            </div>
          )}
        </dl>

        {simState.age >= 20 ? (
          <div className="mt-3 border-t border-[var(--border-hairline)] pt-3 lg:mt-4 lg:pt-4">
            <div className="mb-1.5 text-xs font-semibold text-[var(--ink-secondary)] lg:mb-2">
              {depthTier === 'everyday' ? '돈 관리 방식 바로 바꾸기' : '자산 배분 프리셋 적용'}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {adaptivePresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`il-preset-${preset.id}`}
                  onClick={() => onApplyPreset(preset.allocation)}
                  className="cursor-pointer rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-recessed)]/70 px-2.5 py-1.5 text-[12px] font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-recessed)]"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)] lg:mt-3.5">
              {ALLOC_KEYS.map((key) => (
                <div
                  key={key}
                  style={{
                    width: `${simState.allocation[key]}%`,
                    backgroundColor: ALLOC_BAR_COLORS[key],
                  }}
                />
              ))}
            </div>

            <div className="mt-2.5 space-y-1.5 lg:mt-3 lg:space-y-2">
              {ALLOC_KEYS.map((key) => {
                const itemLabel = getAllocLabel(key);
                return (
                  <div key={key} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-[var(--ink-secondary)]">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: ALLOC_BAR_COLORS[key] }}
                      />
                      {itemLabel}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`il-alloc-dec-${key}`}
                        aria-label={`${itemLabel} 비중 10% 줄이기`}
                        onClick={() => onAdjustAllocation(key, -10)}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[var(--border-hairline)] text-xs font-bold text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] lg:h-7 lg:w-7"
                      >
                        -
                      </button>
                      <span
                        data-testid={`il-alloc-${key}`}
                        className="w-9 text-right font-mono-num font-bold text-[var(--ink-primary)]"
                      >
                        {simState.allocation[key]}%
                      </span>
                      <button
                        type="button"
                        data-testid={`il-alloc-inc-${key}`}
                        aria-label={`${itemLabel} 비중 10% 늘리기`}
                        onClick={() => onAdjustAllocation(key, 10)}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[var(--border-hairline)] text-xs font-bold text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] lg:h-7 lg:w-7"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p
            data-testid="il-age20-notice"
            className="mt-3 border-t border-[var(--border-hairline)] pt-3 text-[12.5px] leading-[1.6] text-[var(--ink-muted)] lg:mt-4"
          >
            성인이 되는 20세부터 자산 배분과 주거 매매 조절이 열립니다.
          </p>
        )}
      </div>

      {simState.age >= 20 && (
        <div
          className={
            inMobileSheet
              ? 'border-t border-[var(--border-hairline)] pt-3'
              : 'rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 sm:p-5'
          }
        >
          <div className="flex items-baseline justify-between border-b border-[var(--border-hairline)] pb-2">
            <h3 className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">
              {currentRegionMeta.shortLabel} 주거 관리
            </h3>
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              {housingLabel}
            </span>
          </div>

          {simState.housing === 'owner' ? (
            <div className="mt-3 space-y-2.5 text-[12.5px] tabular-num">
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">주택 순자산</span>
                <span className="font-bold text-[var(--ink-primary)]">
                  {formatKrwMan(simState.homeValueMan - simState.mortgageDebtMan)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">남은 주택 대출</span>
                <span className="font-semibold text-[var(--ink-primary)]">
                  {formatKrwMan(simState.mortgageDebtMan)}
                </span>
              </div>
              <button
                type="button"
                data-testid="il-quick-sell-home"
                onClick={onQuickSellHome}
                className="mt-1 w-full cursor-pointer rounded-lg border border-[var(--border-strong)] px-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-recessed)] lg:py-2"
              >
                보유 주택 매도 후 전세 전환
              </button>
            </div>
          ) : (
            <div className="mt-3 space-y-2 text-[12.5px] tabular-num">
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">현재 지역 평균 집값</span>
                <span className="font-bold text-[var(--ink-primary)]">
                  {formatKrwMan(buyHomeInfo.priceMan)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">
                  {buyHomeInfo.requiredDownMan >= buyHomeInfo.priceMan
                    ? '필요 현금 (전액)'
                    : '필요 자기자본 35%'}
                </span>
                <span className="font-semibold text-[var(--ink-primary)]">
                  {formatKrwMan(buyHomeInfo.requiredDownMan)}
                </span>
              </div>
              <button
                type="button"
                data-testid="il-quick-buy-home"
                disabled={!buyHomeInfo.canBuy}
                onClick={onQuickBuyHome}
                className={`mt-1 w-full rounded-lg px-3 py-2.5 text-xs font-semibold transition-opacity lg:py-2 ${
                  buyHomeInfo.canBuy
                    ? 'cursor-pointer bg-[var(--ink-primary)] text-[var(--surface-content)] hover:opacity-90'
                    : 'cursor-not-allowed bg-[var(--surface-recessed)] text-[var(--ink-muted)]'
                }`}
              >
                {buyHomeInfo.canBuy
                  ? '이 지역 내 집 마련하기'
                  : buyHomeInfo.liquidAssetsMan < buyHomeInfo.requiredDownMan
                    ? '자기자본 부족 (대기)'
                    : '소득과 대출 한도 부족 (대기)'}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
