import { useMemo, useState } from 'react';
import { REGION_META } from '../../lib/investor-life/birth.js';
import {
  ACTIONS_PER_PERIOD,
  getAllowedTimeSteps,
  getAvailableHubActions,
  getDefaultTimeStepYears,
  HUB_AXIS_LIST,
} from '../../lib/investor-life/engine-core.js';
import {
  getAdaptiveMarketLabels,
  getAdaptivePortfolioPresets,
  getInvestDepthTier,
} from '../../lib/investor-life/era-context.js';
import { resolvePlayingSceneArt } from '../../lib/investor-life/scene-art.js';
import type {
  HubAxisId,
  LifeSimState,
  PortfolioAllocation,
} from '../../lib/investor-life/types.js';
import { formatSignedPct } from './investor-life-ui-helpers.js';
import { InvestorLifeLifeFeed } from './InvestorLifeLifeFeed.tsx';
import { AllocationSummaryInline } from './InvestorLifePortfolioPanel.tsx';
import { InvestorLifeRelationsPanel } from './InvestorLifeRelationsPanel.tsx';
import { InvestorLifeScenePlate } from './InvestorLifeScenePlate.tsx';

export interface InvestorLifeHubPanelProps {
  simState: LifeSimState;
  activeAxis: HubAxisId;
  activeForeshadowing: string | null;
  lifeChapterLabel: string;
  enteringNewChapter: boolean;
  lifeChapterSubtitle: string;
  confirmRestart: boolean;
  onSetConfirmRestart: (val: boolean) => void;
  onChangeAxis: (axis: HubAxisId) => void;
  onRunAction: (actionId: string) => void;
  onAdvanceYears: (years: number) => void;
  onApplyPreset: (allocation: PortfolioAllocation) => void;
  onRestart: () => void;
}

export function InvestorLifeHubPanel({
  simState,
  activeAxis,
  activeForeshadowing,
  lifeChapterLabel,
  enteringNewChapter,
  lifeChapterSubtitle,
  confirmRestart,
  onSetConfirmRestart,
  onChangeAxis,
  onRunAction,
  onAdvanceYears,
  onApplyPreset,
  onRestart,
}: InvestorLifeHubPanelProps) {
  const allowedSteps = getAllowedTimeSteps(simState.age);
  const defaultStep = getDefaultTimeStepYears(simState.age);
  const agePaceBand = simState.age < 50 ? 'adult' : simState.age < 75 ? 'senior' : 'longevity';
  const [stepSelection, setStepSelection] = useState<{ band: string; step: number }>({
    band: agePaceBand,
    step: defaultStep,
  });
  const selectedStep =
    stepSelection.band === agePaceBand && allowedSteps.includes(stepSelection.step)
      ? stepSelection.step
      : defaultStep;

  const depthTier = getInvestDepthTier(simState.investDepth);
  const marketLabels = getAdaptiveMarketLabels(simState.year, depthTier);
  const adaptivePresets = getAdaptivePortfolioPresets(simState.year, depthTier);
  const currentRegionMeta = REGION_META[simState.currentRegion];

  const hubSceneArt = useMemo(
    () =>
      resolvePlayingSceneArt({
        year: simState.year,
        age: simState.age,
        mode: 'hub',
        marketRegime: simState.currentMarket.regime,
        contextLabel: currentRegionMeta.shortLabel,
      }),
    [simState.year, simState.age, simState.currentMarket.regime, currentRegionMeta.shortLabel],
  );

  const axisActions = useMemo(
    () => getAvailableHubActions(simState, activeAxis),
    [simState, activeAxis],
  );
  const relationActions = useMemo(
    () => getAvailableHubActions(simState, 'relations'),
    [simState],
  );

  const actionsLeft = simState.actionsRemaining;

  return (
    <div
      data-testid="il-hub-panel"
      className="flex min-h-0 flex-1 flex-col bg-[var(--surface-content)] px-3 py-2.5 lg:min-h-[460px] lg:px-6 lg:py-4"
    >
      {/* Era Panorama Illustration Plate (evolves across decades as time advances) */}
      <InvestorLifeScenePlate
        art={hubSceneArt}
        variant="hub"
        priority={true}
        className="mb-2 lg:mb-2.5"
      />

      {/* Top Market Context Strip */}
      <div
        data-il-event-meta
        className="mb-2 shrink-0 border-y border-[var(--border-hairline)] py-1.5 lg:mb-3 lg:py-2"
      >
        <div
          data-testid="il-market-strip"
          className="flex items-baseline justify-between gap-1 whitespace-nowrap text-[10.5px] text-[var(--ink-secondary)] sm:text-[11px] lg:flex-wrap lg:justify-start lg:gap-x-3.5 lg:gap-y-1 lg:text-[12px]"
        >
          <span>
            <span className="lg:hidden">{marketLabels.krShort}</span>
            <span className="hidden lg:inline">{marketLabels.krLabel}</span>{' '}
            <span
              className={`font-mono-num font-bold ${
                simState.currentMarket.kospiPct >= 0
                  ? 'text-[var(--semantic-benefit)]'
                  : 'text-[var(--semantic-pressure)]'
              }`}
            >
              {formatSignedPct(simState.currentMarket.kospiPct)}
            </span>
          </span>
          <span>
            <span className="lg:hidden">{marketLabels.usShort}</span>
            <span className="hidden lg:inline">{marketLabels.usLabel}</span>{' '}
            <span
              className={`font-mono-num font-bold ${
                simState.currentMarket.usStockKrwPct >= 0
                  ? 'text-[var(--semantic-benefit)]'
                  : 'text-[var(--semantic-pressure)]'
              }`}
            >
              {formatSignedPct(simState.currentMarket.usStockKrwPct)}
            </span>
          </span>
          <span>
            {marketLabels.housingLabel}{' '}
            <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
              {formatSignedPct(simState.currentMarket.housingPct)}
            </span>
          </span>
          <span>
            <span className="lg:hidden">{marketLabels.rateShort}</span>
            <span className="hidden lg:inline">{marketLabels.rateLabel}</span>{' '}
            <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
              {simState.currentMarket.loanRatePct.toFixed(1)}%
            </span>
          </span>
        </div>
        <p
          data-il-hub-headline
          className="mt-1 hidden break-keep text-[12px] text-[var(--ink-muted)] lg:block"
        >
          {simState.currentMarket.headline}
        </p>
      </div>

      {/* Period Header + Action Counter */}
      <div className="mb-2 flex shrink-0 items-baseline justify-between gap-2 lg:mb-2.5">
        <div className="min-w-0">
          {enteringNewChapter && (
            <div
              data-testid="il-chapter-banner"
              className="mb-0.5 flex flex-wrap items-baseline gap-x-2 text-[11px] lg:text-[12px]"
            >
              <span className="font-bold text-[var(--ink-primary)]">{lifeChapterLabel}</span>
              <span className="hidden text-[var(--ink-muted)] sm:inline">{lifeChapterSubtitle}</span>
            </div>
          )}
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span
              data-testid="il-card-year"
              className="text-[19px] font-bold leading-none tracking-[-0.03em] text-[var(--accent-ink)] lg:text-[23px]"
            >
              <span className="font-mono-num">{simState.year}</span>년
            </span>
            <span className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)] lg:text-[18px]">
              {simState.profile.characterName}의 <span className="font-mono-num">{simState.age}</span>세
            </span>
            <span className="hidden text-xs font-semibold text-[var(--ink-muted)] sm:inline">
              {simState.currentMarket.eraTag}
            </span>
          </div>
        </div>

        <div
          data-testid="il-actions-remaining"
          className="flex shrink-0 items-center gap-1.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] lg:text-xs"
        >
          <span>남은 행동</span>
          <span className="font-mono-num font-bold text-[var(--ink-primary)]">
            {actionsLeft}/{ACTIONS_PER_PERIOD}
          </span>
        </div>
      </div>

      {/* Live Life Feed (Latest 1 entry on mobile & short desktop, 2 on standard desktop) */}
      <div data-il-hub-feed className="mb-2 shrink-0 lg:mb-2.5">
        <InvestorLifeLifeFeed entries={simState.lifeFeed} maxItems={2} />
      </div>

      {/* 4-Axis Hairline Tab Bar */}
      <div
        role="tablist"
        aria-label="성인 활동 영역"
        className="grid shrink-0 grid-cols-4 border-b border-[var(--border-hairline)]"
      >
        {HUB_AXIS_LIST.map((axis) => {
          const isActive = activeAxis === axis.id;
          return (
            <button
              key={axis.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`il-hub-tab-${axis.id}`}
              onClick={() => onChangeAxis(axis.id)}
              className={`cursor-pointer border-b-2 px-1 py-2 text-center text-[12px] font-bold transition-colors lg:text-[13.5px] ${
                isActive
                  ? 'border-[var(--brand-coral)] text-[var(--ink-primary)]'
                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {axis.label}
            </button>
          );
        })}
      </div>

      {/* Active Axis Content (Editorial Hairline Action Rows) */}
      <div data-il-hub-body className="min-h-0 flex-1 overflow-y-auto py-1 lg:flex-initial lg:py-1.5">
        {activeAxis === 'relations' ? (
          <InvestorLifeRelationsPanel
            mode="hub"
            relationships={simState.relationships}
            relationActions={relationActions}
            actionsRemaining={actionsLeft}
            onRunAction={onRunAction}
          />
        ) : (
          <div>
            <div className="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)]">
              {axisActions.map((act) => {
                const isBlocked = actionsLeft <= 0 || Boolean(act.disabled) || Boolean(act.alreadyUsed);
                return (
                  <button
                    key={act.id}
                    type="button"
                    data-testid={`il-hub-action-${act.id}`}
                    disabled={isBlocked}
                    onClick={() => onRunAction(act.id)}
                    className="group flex w-full cursor-pointer items-center justify-between gap-2.5 bg-transparent px-1 py-2 text-left transition-colors duration-150 hover:bg-[var(--surface-recessed)]/65 disabled:cursor-not-allowed disabled:opacity-50 lg:px-2 lg:py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="break-keep text-[12.5px] font-bold leading-[1.34] text-[var(--ink-primary)] group-hover:text-[var(--accent-ink)] lg:text-[14px]">
                        {act.label}
                      </div>
                      <p className="mt-0.5 line-clamp-1 break-keep text-[11px] leading-[1.4] text-[var(--ink-secondary)] lg:text-[12px]">
                        {act.disabled && act.disabledReason ? act.disabledReason : act.subtitle}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold text-[var(--ink-muted)]">
                      {act.alreadyUsed
                        ? '완료'
                        : act.disabled
                          ? '대기'
                          : act.costLabel ?? '실행'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Inline Frictionless Portfolio Preset Strip inside Assets Tab (0 action cost) */}
            {activeAxis === 'assets' && (
              <div className="mt-2.5 pt-1">
                <div className="flex flex-wrap items-baseline justify-between gap-1 text-[11px] text-[var(--ink-secondary)]">
                  <span className="font-semibold">자산 배분 바로 바꾸기 (행동 소모 없음)</span>
                  <span className="text-[10.5px] text-[var(--ink-muted)]">
                    <AllocationSummaryInline simState={simState} includeTestId={false} />
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                  {adaptivePresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`il-hub-preset-${preset.id}`}
                      onClick={() => onApplyPreset(preset.allocation)}
                      className="cursor-pointer rounded-sm border border-[var(--border-hairline)] bg-[var(--surface-recessed)]/55 px-1.5 py-1.5 text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-recessed)]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Time-Advance Control Bar */}
      <div
        data-il-time-bar
        className="mt-auto shrink-0 border-t border-[var(--border-hairline)] pt-2.5 lg:mt-2.5 lg:pt-3"
      >
        {activeForeshadowing && (
          <div
            data-testid="il-foreshadowing"
            className="mb-2 flex items-baseline gap-2 text-[11px] leading-[1.35] text-[var(--ink-secondary)] lg:text-[12px]"
          >
            <span className="shrink-0 font-semibold text-[var(--accent-ink)]">진행 흐름</span>
            <span className="min-w-0 truncate">{activeForeshadowing}</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="시간 넘기기 간격"
            className="inline-flex shrink-0 rounded-sm border border-[var(--border-strong)] bg-[var(--surface-recessed)]/60 p-0.5"
          >
            {allowedSteps.map((step) => {
              const active = selectedStep === step;
              return (
                <button
                  key={step}
                  type="button"
                  data-testid={`il-step-opt-${step}`}
                  onClick={() => setStepSelection({ band: agePaceBand, step })}
                  className={`cursor-pointer rounded-xs px-2.5 py-2 text-[12px] font-bold transition-colors lg:px-3 lg:text-[12.5px] ${
                    active
                      ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span className="font-mono-num">{step}</span>년
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="il-advance-time-btn"
            onClick={() => onAdvanceYears(selectedStep)}
            className="inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center rounded-sm bg-[var(--ink-primary)] px-4 py-2.5 text-[13.5px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 lg:py-3 lg:text-[14.5px]"
          >
            {actionsLeft === 0 ? '다음 시기로 넘기기' : '시간 넘기기'} (+
            <span className="font-mono-num">{selectedStep}</span>년)
          </button>
        </div>

        <div
          data-il-card-footer
          className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)] lg:text-[11.5px]"
        >
          <span className="min-w-0 truncate">
            <span className="mr-1.5 font-semibold text-[var(--ink-secondary)]">
              {lifeChapterLabel}
            </span>
            <span>중요한 해에는 자동으로 멈춥니다</span>
          </span>
          {confirmRestart ? (
            <span
              data-testid="il-restart-confirm-group"
              className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap"
            >
              <span className="font-medium text-[var(--ink-secondary)]">다시 시작할까요?</span>
              <button
                type="button"
                data-testid="il-restart-confirm-btn"
                onClick={onRestart}
                className="cursor-pointer font-bold text-[var(--semantic-pressure)] underline underline-offset-4 hover:opacity-80"
              >
                확인
              </button>
              <button
                type="button"
                data-testid="il-restart-cancel-btn"
                onClick={() => onSetConfirmRestart(false)}
                className="cursor-pointer font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                취소
              </button>
            </span>
          ) : (
            <button
              type="button"
              data-testid="il-restart-btn"
              onClick={() => {
                if (simState.turnCount >= 1) {
                  onSetConfirmRestart(true);
                } else {
                  onRestart();
                }
              }}
              className="shrink-0 cursor-pointer whitespace-nowrap font-semibold underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)]"
            >
              새 인생 다시 시작
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
