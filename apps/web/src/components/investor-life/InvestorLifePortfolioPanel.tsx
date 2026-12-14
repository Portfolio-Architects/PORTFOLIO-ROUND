import { useEffect, useRef } from 'react';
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
  onApplyPreset: (allocation: PortfolioAllocation, presetLabel?: string) => void;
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
  const sectionRef = useRef<HTMLElement | null>(null);
  const housingHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const prevHousingRef = useRef(simState.housing);

  useEffect(() => {
    const prevHousing = prevHousingRef.current;
    prevHousingRef.current = simState.housing;
    if (typeof document === 'undefined' || prevHousing === simState.housing) return;
    const active = document.activeElement as HTMLElement | null;
    const focusLost =
      !active ||
      active === document.body ||
      (active instanceof HTMLButtonElement && active.disabled);
    if (focusLost) {
      const nextBtn = sectionRef.current?.querySelector<HTMLElement>(
        simState.housing === 'owner'
          ? '[data-testid="il-quick-sell-home"]'
          : '[data-testid="il-quick-buy-home"]:not([disabled])',
      );
      (nextBtn ?? housingHeadingRef.current)?.focus({ preventScroll: true });
    }
  }, [simState.housing]);

  const handleStepAllocation = (key: keyof PortfolioAllocation, delta: number) => {
    const current = simState.allocation[key];
    const nextVal = Math.max(0, Math.min(100, current + delta));
    onAdjustAllocation(key, delta);
    if (
      typeof document !== 'undefined' &&
      ((delta < 0 && nextVal <= 0) || (delta > 0 && nextVal >= 100))
    ) {
      const siblingTestId = delta < 0 ? `il-alloc-inc-${key}` : `il-alloc-dec-${key}`;
      window.requestAnimationFrame(() => {
        const sibling = document.querySelector<HTMLElement>(`[data-testid="${siblingTestId}"]`);
        sibling?.focus({ preventScroll: true });
      });
    }
  };

  const depthTier = getInvestDepthTier(simState.investDepth);
  const bucketLabels = getAdaptiveBucketLabels(simState.year, depthTier);
  const adaptivePresets = getAdaptivePortfolioPresets(simState.year, depthTier);
  const housingLabel = getAdaptiveHousingLabel(simState.housing, simState.year);
  const currentRegionMeta = REGION_META[simState.currentRegion];
  const totalLiquidMan =
    Math.max(0, simState.cashMan) +
    Math.max(0, simState.krStockMan) +
    Math.max(0, simState.usStockMan) +
    Math.max(0, simState.highRiskMan);
  const homeEquityMan = simState.homeValueMan - simState.mortgageDebtMan;
  const downPaymentPct =
    buyHomeInfo.requiredDownMan > 0
      ? Math.max(
          0,
          Math.min(100, Math.round((buyHomeInfo.liquidAssetsMan / buyHomeInfo.requiredDownMan) * 100)),
        )
      : 100;
  const formatActualShare = (amountMan: number): string | null => {
    if (simState.age < 20 || totalLiquidMan <= 0) return null;
    return `${Math.round((Math.max(0, amountMan) / totalLiquidMan) * 100)}%`;
  };

  const getAllocLabel = (key: keyof PortfolioAllocation): string => {
    if (key === 'cashPct') return bucketLabels.cash;
    if (key === 'krStockPct') return bucketLabels.krStock;
    if (key === 'usStockPct') return bucketLabels.usStock;
    return bucketLabels.highRisk;
  };

  const isPresetActive = (target: PortfolioAllocation): boolean =>
    simState.allocation.cashPct === target.cashPct &&
    simState.allocation.krStockPct === target.krStockPct &&
    simState.allocation.usStockPct === target.usStockPct &&
    simState.allocation.highRiskPct === target.highRiskPct;

  return (
    <>
      <section className={inMobileSheet ? 'space-y-3' : 'px-5 py-4'}>
        {!inMobileSheet && (
          <div className="border-b border-[var(--border-hairline)] pb-2">
            <h3 className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">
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
          data-il-holdings-grid={inMobileSheet ? '' : undefined}
          className={
            inMobileSheet
              ? 'grid grid-cols-2 border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)] text-[12px] tabular-num'
              : 'mt-3 space-y-1.5 text-[12.5px] tabular-num'
          }
        >
          <div
            className={
              inMobileSheet
                ? 'flex items-baseline justify-between gap-1.5 border-r border-b border-[var(--border-hairline)] px-2.5 py-1.5'
                : 'flex justify-between gap-2'
            }
          >
            <dt className="flex min-w-0 items-center gap-1.5 text-[var(--ink-secondary)]">
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-[2px]"
                style={{ backgroundColor: ALLOC_BAR_COLORS.cashPct }}
              />
              <span className="truncate">{bucketLabels.cash}</span>
            </dt>
            <dd className="shrink-0 font-semibold text-[var(--ink-primary)]">
              {formatKrwMan(simState.cashMan, { compact: inMobileSheet })}
              {formatActualShare(simState.cashMan) && (
                <span className="ml-1 font-mono-num text-[10.5px] font-normal text-[var(--ink-muted)]">
                  {formatActualShare(simState.cashMan)}
                </span>
              )}
            </dd>
          </div>
          <div
            className={
              inMobileSheet
                ? 'flex items-baseline justify-between gap-1.5 border-b border-[var(--border-hairline)] px-2.5 py-1.5'
                : 'flex justify-between gap-2'
            }
          >
            <dt className="flex min-w-0 items-center gap-1.5 text-[var(--ink-secondary)]">
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-[2px]"
                style={{ backgroundColor: ALLOC_BAR_COLORS.krStockPct }}
              />
              <span className="truncate">{bucketLabels.krStock}</span>
            </dt>
            <dd className="shrink-0 font-semibold text-[var(--ink-primary)]">
              {formatKrwMan(simState.krStockMan, { compact: inMobileSheet })}
              {formatActualShare(simState.krStockMan) && (
                <span className="ml-1 font-mono-num text-[10.5px] font-normal text-[var(--ink-muted)]">
                  {formatActualShare(simState.krStockMan)}
                </span>
              )}
            </dd>
          </div>
          <div
            className={
              inMobileSheet
                ? 'flex items-baseline justify-between gap-1.5 border-r border-[var(--border-hairline)] px-2.5 py-1.5'
                : 'flex justify-between gap-2'
            }
          >
            <dt className="flex min-w-0 items-center gap-1.5 text-[var(--ink-secondary)]">
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-[2px]"
                style={{ backgroundColor: ALLOC_BAR_COLORS.usStockPct }}
              />
              <span className="truncate">{bucketLabels.usStock}</span>
            </dt>
            <dd className="shrink-0 font-semibold text-[var(--ink-primary)]">
              {formatKrwMan(simState.usStockMan, { compact: inMobileSheet })}
              {formatActualShare(simState.usStockMan) && (
                <span className="ml-1 font-mono-num text-[10.5px] font-normal text-[var(--ink-muted)]">
                  {formatActualShare(simState.usStockMan)}
                </span>
              )}
            </dd>
          </div>
          <div
            className={
              inMobileSheet
                ? 'flex items-baseline justify-between gap-1.5 px-2.5 py-1.5'
                : 'flex justify-between gap-2'
            }
          >
            <dt className="flex min-w-0 items-center gap-1.5 text-[var(--ink-secondary)]">
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-[2px]"
                style={{ backgroundColor: ALLOC_BAR_COLORS.highRiskPct }}
              />
              <span className="truncate">{bucketLabels.highRisk}</span>
            </dt>
            <dd className="shrink-0 font-semibold text-[var(--ink-primary)]">
              {formatKrwMan(simState.highRiskMan, { compact: inMobileSheet })}
              {formatActualShare(simState.highRiskMan) && (
                <span className="ml-1 font-mono-num text-[10.5px] font-normal text-[var(--ink-muted)]">
                  {formatActualShare(simState.highRiskMan)}
                </span>
              )}
            </dd>
          </div>
          {simState.homeValueMan > 0 && (
            <div
              className={`flex justify-between gap-2 border-t border-[var(--border-hairline)] ${
                inMobileSheet ? 'col-span-2 px-2.5 py-1.5' : 'pt-1.5'
              }`}
            >
              <dt className="text-[var(--ink-secondary)]">보유 주택 시세</dt>
              <dd className="font-semibold text-[var(--ink-primary)]">
                {formatKrwMan(simState.homeValueMan)}
              </dd>
            </div>
          )}
          {simState.mortgageDebtMan + simState.otherDebtMan > 0 && (
            <div
              className={`flex justify-between gap-2 ${
                inMobileSheet ? 'col-span-2 border-t border-[var(--border-hairline)] px-2.5 py-1.5' : ''
              }`}
            >
              <dt className="text-[var(--ink-secondary)]">총 부채</dt>
              <dd className="font-semibold text-[var(--semantic-pressure)]">
                -{formatKrwMan(simState.mortgageDebtMan + simState.otherDebtMan)}
              </dd>
            </div>
          )}
          {simState.annualPensionMan > 0 && (
            <div
              className={`flex justify-between gap-2 ${
                inMobileSheet ? 'col-span-2 border-t border-[var(--border-hairline)] px-2.5 py-1.5' : ''
              }`}
            >
              <dt className="text-[var(--ink-secondary)]">연간 노후 연금</dt>
              <dd className="font-semibold text-[var(--semantic-benefit)]">
                {formatKrwMan(simState.annualPensionMan)}
              </dd>
            </div>
          )}
          {simState.bioMaintenanceCostMan > 0 && (
            <div
              className={`flex justify-between gap-2 ${
                inMobileSheet ? 'col-span-2 border-t border-[var(--border-hairline)] px-2.5 py-1.5' : ''
              }`}
            >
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
          <div className="mt-3 border-t border-[var(--border-hairline)] pt-3 lg:mt-4 lg:pt-3.5">
            <div className="mb-1.5 text-xs font-semibold text-[var(--ink-secondary)] lg:mb-2">
              {depthTier === 'everyday' ? '돈 관리 방식 바로 바꾸기' : '자산 배분 프리셋 적용'}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {adaptivePresets.map((preset) => {
                const active = isPresetActive(preset.allocation);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`il-preset-${preset.id}`}
                    aria-pressed={active}
                    onClick={() => onApplyPreset(preset.allocation, preset.label)}
                    className={`min-h-9 cursor-pointer rounded-[2px] border px-2.5 py-1.5 text-[12px] font-semibold transition-colors lg:min-h-0 ${
                      active
                        ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                        : 'border-[var(--border-hairline)] bg-[var(--il-tint-band)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--il-dio-wall-alt)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 flex h-1.5 w-full overflow-hidden rounded-[2px] bg-[var(--il-dio-wall-alt)] lg:mt-3.5">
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

            <div className="mt-2.5 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] lg:mt-3">
              {ALLOC_KEYS.map((key) => {
                const itemLabel = getAllocLabel(key);
                const val = simState.allocation[key];
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 py-1.5 text-xs"
                  >
                    <span className="flex items-center gap-1.5 font-medium text-[var(--ink-secondary)]">
                      <span
                        className="inline-block h-2 w-2 rounded-[2px]"
                        style={{ backgroundColor: ALLOC_BAR_COLORS[key] }}
                      />
                      {itemLabel}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`il-alloc-dec-${key}`}
                        aria-label={`${itemLabel} 비중 10% 줄이기`}
                        disabled={val <= 0}
                        onClick={() => handleStepAllocation(key, -10)}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] text-xs font-bold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--il-dio-wall-alt)] disabled:cursor-not-allowed disabled:border-[var(--border-hairline)] disabled:bg-[var(--il-tint-soft)] disabled:text-[var(--ink-muted)] lg:h-7 lg:w-7"
                      >
                        -
                      </button>
                      <span
                        data-testid={`il-alloc-${key}`}
                        className="w-9 text-right font-mono-num font-bold text-[var(--ink-primary)]"
                      >
                        {val}%
                      </span>
                      <button
                        type="button"
                        data-testid={`il-alloc-inc-${key}`}
                        aria-label={`${itemLabel} 비중 10% 늘리기`}
                        disabled={val >= 100}
                        onClick={() => handleStepAllocation(key, 10)}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] text-xs font-bold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--il-dio-wall-alt)] disabled:cursor-not-allowed disabled:border-[var(--border-hairline)] disabled:bg-[var(--il-tint-soft)] disabled:text-[var(--ink-muted)] lg:h-7 lg:w-7"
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
            className="mt-3 border-t border-[var(--border-hairline)] pt-3 text-[12px] leading-[1.6] text-[var(--ink-muted)] lg:mt-4"
          >
            성인이 되는 20세부터 자산 배분과 주거 매매 조절이 열립니다.
          </p>
        )}
      </section>

      {simState.age >= 20 && (
        <section
          ref={sectionRef}
          className={inMobileSheet ? 'border-t border-[var(--border-hairline)] pt-3.5' : 'px-5 py-4'}
        >
          <div className="flex items-baseline justify-between gap-2 pb-2">
            <h3
              ref={housingHeadingRef}
              tabIndex={-1}
              data-testid="il-housing-heading"
              className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]"
            >
              {currentRegionMeta.shortLabel} 주거 관리
            </h3>
            <span className="text-xs font-semibold text-[var(--accent-ink)]">
              {housingLabel}
            </span>
          </div>

          {simState.housing === 'owner' ? (
            <div className="space-y-2.5 text-[12.5px] tabular-num">
              <dl className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)]">
                <div className="flex justify-between gap-2 px-2.5 py-1.5">
                  <dt className="text-[var(--ink-secondary)]">주택 순자산</dt>
                  <dd
                    className={`font-bold ${
                      homeEquityMan < 0
                        ? 'text-[var(--semantic-pressure)]'
                        : 'text-[var(--ink-primary)]'
                    }`}
                  >
                    {formatKrwMan(homeEquityMan)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 px-2.5 py-1.5">
                  <dt className="text-[var(--ink-secondary)]">남은 주택 대출</dt>
                  <dd className="font-semibold text-[var(--ink-primary)]">
                    {formatKrwMan(simState.mortgageDebtMan)}
                  </dd>
                </div>
              </dl>
              <button
                key="quick-sell-home"
                type="button"
                data-testid="il-quick-sell-home"
                onClick={onQuickSellHome}
                className="w-full cursor-pointer rounded-[2px] border border-[var(--border-strong)] bg-[var(--il-tint-band)] px-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--il-dio-wall-alt)] lg:py-2"
              >
                보유 주택 매도 후 전세 전환
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 text-[12.5px] tabular-num">
              <dl className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)]">
                <div className="flex justify-between gap-2 px-2.5 py-1.5">
                  <dt className="text-[var(--ink-secondary)]">현재 지역 평균 집값</dt>
                  <dd className="font-bold text-[var(--ink-primary)]">
                    {formatKrwMan(buyHomeInfo.priceMan)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 px-2.5 py-1.5">
                  <dt className="text-[var(--ink-secondary)]">
                    {buyHomeInfo.requiredDownMan >= buyHomeInfo.priceMan
                      ? '필요 현금 (전액)'
                      : '필요 자기자본 35%'}
                  </dt>
                  <dd className="font-semibold text-[var(--ink-primary)]">
                    {formatKrwMan(buyHomeInfo.requiredDownMan)}
                  </dd>
                </div>
                <div className="px-2.5 py-2">
                  <div className="flex items-baseline justify-between gap-2 text-[11px]">
                    <span className="text-[var(--ink-secondary)]">자기자본 준비율</span>
                    <span className="font-semibold text-[var(--ink-primary)]">
                      {formatKrwMan(buyHomeInfo.liquidAssetsMan, { compact: true })}{' '}
                      <span className="font-mono-num text-[var(--ink-muted)]">
                        ({downPaymentPct}%)
                      </span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-[2px] bg-[var(--il-dio-wall-alt)]">
                    <div
                      className={`h-full rounded-[2px] transition-[width] duration-200 ${
                        downPaymentPct >= 100
                          ? 'bg-[var(--semantic-benefit)]'
                          : 'bg-[var(--accent-ink)]'
                      }`}
                      style={{ width: `${downPaymentPct}%` }}
                    />
                  </div>
                </div>
              </dl>
              <button
                key="quick-buy-home"
                type="button"
                data-testid="il-quick-buy-home"
                disabled={!buyHomeInfo.canBuy}
                onClick={onQuickBuyHome}
                className={`w-full rounded-[2px] px-3 py-2.5 text-xs font-semibold transition-opacity lg:py-2 ${
                  buyHomeInfo.canBuy
                    ? 'cursor-pointer bg-[var(--ink-primary)] text-[var(--surface-content)] hover:opacity-90'
                    : 'cursor-not-allowed border border-[var(--border-hairline)] bg-[var(--il-tint-soft)] text-[var(--ink-muted)]'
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
        </section>
      )}
    </>
  );
}
