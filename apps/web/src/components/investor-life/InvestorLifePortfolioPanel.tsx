import { useEffect, useRef } from 'react';
import { formatKrwMan, REGION_META } from '../../lib/investor-life/birth.js';
import {
  getAdaptiveBucketLabels,
  getAdaptiveHousingLabel,
  getAdaptivePortfolioPresets,
  getInvestDepthTier,
  type AdaptivePreset,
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

export function AllocationSegmentBar({
  allocation,
  testId,
  className,
}: {
  allocation: PortfolioAllocation;
  testId?: string;
  className: string;
}) {
  return (
    <div
      data-testid={testId}
      className={`${className} flex h-1.5 w-full overflow-hidden rounded-[2px] bg-[var(--il-dio-wall-alt)]`}
    >
      {ALLOC_KEYS.map((key) => (
        <div
          key={key}
          style={{
            width: `${allocation[key]}%`,
            backgroundColor: ALLOC_BAR_COLORS[key],
          }}
        />
      ))}
    </div>
  );
}

export function AllocationPresetGrid({
  presets,
  allocation,
  testIdPrefix,
  gridClass,
  buttonClass,
  inactiveBorderClass,
  onSelect,
}: {
  presets: readonly AdaptivePreset[];
  allocation: PortfolioAllocation;
  testIdPrefix: string;
  gridClass: string;
  buttonClass: string;
  inactiveBorderClass: string;
  onSelect: (preset: AdaptivePreset) => void;
}) {
  return (
    <div className={gridClass}>
      {presets.map((preset) => {
        const active = ALLOC_KEYS.every((k) => allocation[k] === preset.allocation[k]);
        return (
          <button
            key={preset.id}
            type="button"
            data-testid={`${testIdPrefix}${preset.id}`}
            aria-pressed={active}
            onClick={() => onSelect(preset)}
            className={`min-h-9 cursor-pointer rounded-[2px] border font-semibold transition-colors lg:min-h-0 ${buttonClass} ${
              active
                ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                : `${inactiveBorderClass} bg-[var(--il-tint-band)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--il-dio-wall-alt)]`
            }`}
          >
            {preset.label}
          </button>
        );
      })}
    </div>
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

  const allocLabelByKey: Record<keyof PortfolioAllocation, string> = {
    cashPct: bucketLabels.cash,
    krStockPct: bucketLabels.krStock,
    usStockPct: bucketLabels.usStock,
    highRiskPct: bucketLabels.highRisk,
  };
  const totalDebtMan = simState.mortgageDebtMan + simState.otherDebtMan;
  const extraHoldingsRows: Array<[string, string, string]> = [];
  if (simState.homeValueMan > 0) {
    extraHoldingsRows.push(['보유 주택 시세', formatKrwMan(simState.homeValueMan), 'text-[var(--ink-primary)]']);
  }
  if (totalDebtMan > 0) {
    extraHoldingsRows.push(['총 부채', `-${formatKrwMan(totalDebtMan)}`, 'text-[var(--semantic-pressure)]']);
  }
  if (simState.annualPensionMan > 0) {
    extraHoldingsRows.push(['연간 노후 연금', formatKrwMan(simState.annualPensionMan), 'text-[var(--semantic-benefit)]']);
  }
  if (simState.bioMaintenanceCostMan > 0) {
    extraHoldingsRows.push([
      `생체 연장 유지비 (${simState.bioAugmentLevel}단계)`,
      `-${formatKrwMan(simState.bioMaintenanceCostMan)}/년`,
      'text-[var(--semantic-pressure)]',
    ]);
  }
  const baseStepCls =
    'flex h-9 w-9 items-center justify-center rounded-[2px] border text-xs font-bold transition-colors disabled:text-[var(--ink-muted)] lg:h-7 lg:w-7';
  const activeStepCls =
    'cursor-pointer border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--il-dio-wall-alt)]';
  const disStepCls =
    'cursor-not-allowed border-[var(--border-hairline)] bg-[var(--il-tint-soft)] text-[var(--ink-muted)]';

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
          {(
            [
              ['cashPct', bucketLabels.cash, simState.cashMan, 'border-r border-b border-[var(--border-hairline)]'],
              ['krStockPct', bucketLabels.krStock, simState.krStockMan, 'border-b border-[var(--border-hairline)]'],
              ['usStockPct', bucketLabels.usStock, simState.usStockMan, 'border-r border-[var(--border-hairline)]'],
              ['highRiskPct', bucketLabels.highRisk, simState.highRiskMan, ''],
            ] as const
          ).map(([key, label, amountMan, borderCls]) => {
            const share = formatActualShare(amountMan);
            return (
              <div
                key={key}
                className={
                  inMobileSheet
                    ? `flex items-baseline justify-between gap-1.5 ${borderCls} px-2.5 py-1.5`
                    : 'flex justify-between gap-2'
                }
              >
                <dt className="flex min-w-0 items-center gap-1.5 text-[var(--ink-secondary)]">
                  <span
                    aria-hidden="true"
                    className="inline-block h-1.5 w-1.5 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: ALLOC_BAR_COLORS[key] }}
                  />
                  <span className="truncate">{label}</span>
                </dt>
                <dd className="shrink-0 font-semibold text-[var(--ink-primary)]">
                  {formatKrwMan(amountMan, { compact: inMobileSheet })}
                  {share && (
                    <span className="pl-1 font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                      {share}
                    </span>
                  )}
                </dd>
              </div>
            );
          })}
          {extraHoldingsRows.map(([label, val, toneCls], idx) => (
            <div
              key={label}
              className={`flex justify-between gap-2 ${
                inMobileSheet
                  ? 'col-span-2 border-t border-[var(--border-hairline)] px-2.5 py-1.5'
                  : idx === 0 && simState.homeValueMan > 0
                    ? 'border-t border-[var(--border-hairline)] pt-1.5'
                    : ''
              }`}
            >
              <dt className="text-[var(--ink-secondary)]">{label}</dt>
              <dd className={`font-semibold ${toneCls}`}>{val}</dd>
            </div>
          ))}
        </dl>

        {simState.age >= 20 ? (
          <div className="mt-3 border-t border-[var(--border-hairline)] pt-3 lg:mt-4 lg:pt-3.5">
            <div className="mb-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
              {depthTier === 'everyday' ? '돈 관리 방식 바로 바꾸기' : '자산 배분 프리셋 적용'}
            </div>
            <AllocationPresetGrid
              presets={adaptivePresets}
              allocation={simState.allocation}
              testIdPrefix="il-preset-"
              gridClass="grid grid-cols-2 gap-1.5"
              buttonClass="px-2.5 py-1.5 text-[12px]"
              inactiveBorderClass="border-[var(--border-hairline)]"
              onSelect={(preset) => onApplyPreset(preset.allocation, preset.label)}
            />

            <AllocationSegmentBar allocation={simState.allocation} className="mt-2.5 lg:mt-3" />

            <div className="mt-2.5 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] lg:mt-3">
              {ALLOC_KEYS.map((key) => {
                const itemLabel = allocLabelByKey[key];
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
                        className={`${baseStepCls} ${val <= 0 ? disStepCls : activeStepCls}`}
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
                        className={`${baseStepCls} ${val >= 100 ? disStepCls : activeStepCls}`}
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
                      className="h-full rounded-[2px] transition-[width] duration-200"
                      style={{
                        width: `${downPaymentPct}%`,
                        backgroundColor:
                          downPaymentPct >= 100
                            ? 'var(--semantic-benefit)'
                            : 'var(--accent-ink)',
                      }}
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
