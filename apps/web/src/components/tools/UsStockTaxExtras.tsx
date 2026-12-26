import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import {
  US_STOCK_STRATEGY_LABELS,
  type ToolGrade,
  type UsStockStrategyCode,
  type UsStockYearEndCutoff,
} from '../../lib/tools/us-stock-tax.js';
import { ToolHelpToggleButton } from './ToolSharedUi.js';

export type UsTaxInputMode = 'simple' | 'precision' | 'reverse';
export type UsTaxQuickScenarioId =
  | 'zero_tax_shares'
  | 'dependent_100m'
  | 'tlh_split'
  | 'spouse_gift_30m';

export const INPUT_MODE_TABS: ReadonlyArray<{ value: UsTaxInputMode; testId: string; label: string }> = [
  { value: 'simple', testId: 'mode-simple-btn', label: '간편 계산' },
  { value: 'precision', testId: 'mode-precision-btn', label: '세부 입력' },
  { value: 'reverse', testId: 'mode-reverse-btn', label: '매도 수량 계산' },
];

export const US_TAX_QUICK_SCENARIOS: ReadonlyArray<{ id: UsTaxQuickScenarioId; label: string }> = [
  { id: 'zero_tax_shares', label: '세금 0원 매도 주수' },
  { id: 'dependent_100m', label: '부양가족 100만 원' },
  { id: 'tlh_split', label: '손익통산 · 분할 익절' },
  { id: 'spouse_gift_30m', label: '배우자 증여 3,000만' },
];

export const US_TAX_SIMPLE_SCENARIO_CONFIGS: Readonly<
  Record<
    'tlh_split' | 'spouse_gift_30m',
    { gainMan: number; lossMan: number; tlh: boolean; split: boolean; gift: boolean }
  >
> = {
  tlh_split: { gainMan: 1_000, lossMan: 500, tlh: true, split: true, gift: false },
  spouse_gift_30m: { gainMan: 3_000, lossMan: 0, tlh: false, split: false, gift: true },
};

export function buildUsStockTaxPanelPresentation(active: {
  naiveTaxKrw: number;
  finalOptimizedTaxKrw: number;
  taxSavedKrw: number;
  defenseRatePct: number;
  lifestyleEquivalent: string;
  strategyCode: UsStockStrategyCode;
  grade: ToolGrade;
}) {
  const gradeCaption =
    active.naiveTaxKrw === 0
      ? '연간 기본공제 250만 원 이하 구간이라 예상 양도세가 없습니다.'
      : active.taxSavedKrw === 0
        ? '절세 스위치를 켜서 올해 양도세를 얼마나 줄일 수 있는지 확인해 보세요.'
        : `기존 예상 세금의 ${active.defenseRatePct}%를 방어했습니다. (${active.lifestyleEquivalent})`;

  const shareMetrics = [
    { label: '전략 미적용 예상 세금', value: formatKrwKorean(active.naiveTaxKrw) },
    { label: '최종 예상 양도세', value: formatKrwKorean(active.finalOptimizedTaxKrw) },
    { label: '세금 방어율', value: `${active.defenseRatePct}%` },
  ];

  const privacySafeMetrics = [
    { label: '선택 절세 전략', value: US_STOCK_STRATEGY_LABELS[active.strategyCode] },
    { label: '세금 방어율', value: `${active.defenseRatePct}%` },
    { label: '절세 등급', value: `${active.grade}등급` },
  ];

  return { gradeCaption, shareMetrics, privacySafeMetrics };
}

export function UsStockTaxModeBar({
  mode,
  activeQuickScenario,
  onSelectMode,
  onSelectQuickScenario,
}: {
  mode: UsTaxInputMode;
  activeQuickScenario: UsTaxQuickScenarioId | null;
  onSelectMode: (nextMode: UsTaxInputMode) => void;
  onSelectQuickScenario: (scenarioId: UsTaxQuickScenarioId) => void;
}) {
  return (
    <div className="space-y-2.5 border-b border-[var(--border-hairline)] pb-4">
      <div className="inline-flex flex-wrap rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5">
        {INPUT_MODE_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            data-testid={tab.testId}
            aria-pressed={mode === tab.value}
            onClick={() => onSelectMode(tab.value)}
            className={`min-h-[38px] cursor-pointer rounded-[6px] px-3 py-2 text-xs font-semibold transition-colors duration-150 sm:min-h-[34px] sm:py-1.5 ${
              mode === tab.value
                ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        role="group"
        aria-label="대표 절세 시나리오"
        data-testid="us-stock-tax-quick-scenarios"
        className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-xs"
      >
        {US_TAX_QUICK_SCENARIOS.map((sc) => {
          const isActive = activeQuickScenario === sc.id;
          return (
            <button
              key={sc.id}
              type="button"
              data-testid={`quick-scenario-${sc.id}`}
              aria-pressed={isActive}
              onClick={() => onSelectQuickScenario(sc.id)}
              className={`inline-flex min-h-[36px] cursor-pointer items-center transition-colors duration-150 sm:min-h-[28px] ${
                isActive
                  ? 'font-bold text-[var(--accent-ink)]'
                  : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span
                className={`border-b pb-0.5 ${
                  isActive ? 'border-[var(--accent-ink)]' : 'border-transparent hover:border-[var(--border-strong)]'
                }`}
              >
                {sc.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function UsStockTaxNoticesAndFooter({
  isReverseMode,
  showDependentTrap,
  marginalTaxSavedOver100mKrw,
  dependentHelpOpen,
  onToggleDependentHelp,
  onJumpReverseDependent,
  requiresOneYearHold,
  immediateTaxSavedKrw,
  spouseGiftAdditionalSavedKrw,
  yearEndCutoff,
}: {
  isReverseMode: boolean;
  showDependentTrap: boolean;
  marginalTaxSavedOver100mKrw: number;
  dependentHelpOpen: boolean;
  onToggleDependentHelp: () => void;
  onJumpReverseDependent: () => void;
  requiresOneYearHold: boolean;
  immediateTaxSavedKrw: number;
  spouseGiftAdditionalSavedKrw: number;
  yearEndCutoff: UsStockYearEndCutoff;
}) {
  return (
    <>
      {!isReverseMode && (
        <>
          {showDependentTrap && (
            <div
              data-testid="dependent-deduction-warning"
              className="space-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-xs leading-[1.6] text-[var(--ink-secondary)]"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="break-keep">
                  <strong className="text-[var(--semantic-pressure)]">배우자·자녀 계좌 주의</strong> ·
                  양도세는 <span className="tabular-num">0</span>원이지만 수익이{' '}
                  <strong className="text-[var(--ink-primary)] tabular-num">100만 원</strong>을 넘으면
                  연말정산 부양가족 공제에서 빠집니다.{' '}
                  <button
                    type="button"
                    data-testid="jump-reverse-dependent-btn"
                    onClick={onJumpReverseDependent}
                    className="cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-3 hover:decoration-current"
                  >
                    100만 원 맞춤 주수 계산하기
                  </button>
                </p>
                <ToolHelpToggleButton
                  label="배우자·자녀 100만 원 기준 설명 보기"
                  open={dependentHelpOpen}
                  onToggle={onToggleDependentHelp}
                  className="mt-0.5"
                />
              </div>
              {dependentHelpOpen && (
                <p className="break-keep text-[11.5px] leading-[1.6] text-[var(--ink-muted)] tabular-num">
                  기본공제 250만 원을 빼기 전 수익이 100만 원을 넘으면 연말정산 기본공제(150만 원)와
                  자녀세액공제·해당 가족 카드·보험료 공제가 함께 빠집니다. 100만~250만 구간에서 추가로
                  아끼는 양도세는 최대 {formatKrwKorean(marginalTaxSavedOver100mKrw)}
                  이므로 부양가족 계좌라면 100만 원 이하로 파는 편이 안전합니다.
                </p>
              )}
            </div>
          )}

          {requiresOneYearHold && (
            <div
              data-testid="spouse-gift-breakdown"
              className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 text-xs text-[var(--ink-secondary)] tabular-num"
            >
              <span>
                당해 연말 즉시 절세:{' '}
                <strong className="text-[var(--ink-primary)]">
                  {formatKrwKorean(immediateTaxSavedKrw)}
                </strong>
              </span>
              <span>
                배우자 증여(1년 보유 필요) 추가 절세:{' '}
                <strong className="text-[var(--accent-ink)]">
                  {formatKrwKorean(spouseGiftAdditionalSavedKrw)}
                </strong>
              </span>
            </div>
          )}
        </>
      )}

      <div className="border-t border-[var(--border-hairline)] pt-3 text-[11.5px] leading-[1.6] text-[var(--ink-muted)]">
        <p data-testid="year-end-cutoff-note" className="break-keep text-[var(--ink-secondary)] tabular-num">
          <strong className="text-[var(--ink-primary)]">
            {yearEndCutoff.taxYear}년 세금 반영 마지막 매도일:
          </strong>{' '}
          한국시간{' '}
          <strong className="text-[var(--ink-primary)]">{yearEndCutoff.safeKstDeadlineLabel}</strong>
          까지 (12월 31일 한국 휴장 반영 · 증권사 공지 확인)
        </p>
      </div>
    </>
  );
}
