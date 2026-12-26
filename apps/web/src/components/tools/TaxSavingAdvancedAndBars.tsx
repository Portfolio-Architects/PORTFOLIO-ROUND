import type { Dispatch, SetStateAction } from 'react';
import {
  trackToolOptionSelect,
  type ToolInteractTrigger,
} from '../../lib/analytics-events.js';
import type {
  AccountPresetId,
  AccountStrategyCode,
  StrategySimulationResult,
  TaxSavingAccountsInput,
  WithdrawalMode,
} from '../../lib/tools/tax-saving-accounts.js';
import {
  commitNumericDraft,
  parseNumericDraft,
  sanitizeNumericDraft,
} from '../../lib/tools/numeric-input.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import { STRATEGY_COLORS } from './TaxSavingStrategyGapChart.js';
import { TOOL_NUMERIC_INPUT_CLASS, ToolSwitchTrack } from './ToolSharedUi.js';

interface TaxSavingAdvancedAndBarsProps {
  showAdvanced: boolean;
  setShowAdvanced: Dispatch<SetStateAction<boolean>>;
  annualPriceReturnPct: number;
  setAnnualPriceReturnPct: Dispatch<SetStateAction<number>>;
  priceReturnDraft: string;
  setPriceReturnDraft: Dispatch<SetStateAction<string>>;
  annualDividendYieldPct: number;
  setAnnualDividendYieldPct: Dispatch<SetStateAction<number>>;
  dividendYieldDraft: string;
  setDividendYieldDraft: Dispatch<SetStateAction<string>>;
  withdrawalMode: WithdrawalMode;
  setWithdrawalMode: Dispatch<SetStateAction<WithdrawalMode>>;
  reinvestTaxCredit: boolean;
  setReinvestTaxCredit: Dispatch<SetStateAction<boolean>>;
  enableIsaToPensionTransfer: boolean;
  setEnableIsaToPensionTransfer: Dispatch<SetStateAction<boolean>>;
  setActivePreset: Dispatch<SetStateAction<AccountPresetId | null>>;
  orderedStrategies: readonly StrategySimulationResult[];
  selectedStrategy: AccountStrategyCode;
  setSelectedStrategy: Dispatch<SetStateAction<AccountStrategyCode>>;
  maxNet: number;
  onFirstInteract: (trigger: ToolInteractTrigger) => void;
  onRecordNextCompletion: (overrides: Partial<TaxSavingAccountsInput>) => void;
}

export function TaxSavingAdvancedAndBars({
  showAdvanced,
  setShowAdvanced,
  annualPriceReturnPct,
  setAnnualPriceReturnPct,
  priceReturnDraft,
  setPriceReturnDraft,
  annualDividendYieldPct,
  setAnnualDividendYieldPct,
  dividendYieldDraft,
  setDividendYieldDraft,
  withdrawalMode,
  setWithdrawalMode,
  reinvestTaxCredit,
  setReinvestTaxCredit,
  enableIsaToPensionTransfer,
  setEnableIsaToPensionTransfer,
  setActivePreset,
  orderedStrategies,
  selectedStrategy,
  setSelectedStrategy,
  maxNet,
  onFirstInteract,
  onRecordNextCompletion,
}: TaxSavingAdvancedAndBarsProps) {
  return (
    <>
      {/* 5. Collapsible Advanced Conditions (Returns, Withdrawal Mode & Tax-Rule Switches) */}
      <div className="border-t border-[var(--border-hairline)] pt-3.5">
        <button
          type="button"
          data-testid="toggle-advanced-settings"
          aria-expanded={showAdvanced}
          onClick={() => {
            const nextOpen = !showAdvanced;
            setShowAdvanced(nextOpen);
            if (nextOpen) {
              onFirstInteract('advanced_toggle');
              trackToolOptionSelect({
                toolId: 'tax-saving-accounts',
                optionGroup: 'advanced',
                optionValue: 'open',
              });
            }
          }}
          className="flex min-h-[40px] w-full cursor-pointer items-center justify-between gap-2 py-1 text-left sm:min-h-[32px]"
        >
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="shrink-0 text-xs font-bold text-[var(--ink-primary)]">세부 조건</span>
            <span className="truncate text-[11.5px] text-[var(--ink-muted)] tabular-num">
              주가 {annualPriceReturnPct}% · 배당 {annualDividendYieldPct}% ·{' '}
              <span
                className={
                  withdrawalMode === 'early_cancel'
                    ? 'font-semibold text-[var(--semantic-pressure)]'
                    : ''
                }
              >
                {withdrawalMode === 'early_cancel' ? '중도 해지 16.5%' : '55세 연금 수령'}
              </span>
            </span>
          </div>
          <span className="shrink-0 text-xs font-semibold text-[var(--accent-ink)]">
            {showAdvanced ? '접기' : '변경'}
          </span>
        </button>

        {showAdvanced && (
          <div
            data-testid="advanced-settings-panel"
            className="mt-3.5 space-y-4 border-t border-[var(--border-hairline)] pt-4"
          >
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  {
                    id: 'price-return-input',
                    label: '연 예상 주가상승률 (%)',
                    max: 20,
                    draft: priceReturnDraft,
                    setDraft: setPriceReturnDraft,
                    setValue: setAnnualPriceReturnPct,
                    overrideKey: 'annualPriceReturnPct' as const,
                  },
                  {
                    id: 'dividend-yield-input',
                    label: '연 배당률 (% · 미국 15% 선차감)',
                    max: 10,
                    draft: dividendYieldDraft,
                    setDraft: setDividendYieldDraft,
                    setValue: setAnnualDividendYieldPct,
                    overrideKey: 'annualDividendYieldPct' as const,
                  },
                ] as const
              ).map((field) => (
                <div key={field.id} className="space-y-1">
                  <label
                    htmlFor={field.id}
                    className="text-[11.5px] font-semibold text-[var(--ink-secondary)]"
                  >
                    {field.label}
                  </label>
                  <input
                    id={field.id}
                    data-testid={field.id}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={field.draft}
                    onChange={(e) => {
                      const cleaned = sanitizeNumericDraft(e.target.value, { allowDecimal: true });
                      if (cleaned === null) return;
                      field.setDraft(cleaned);
                      setActivePreset(null);
                      const parsed = parseNumericDraft(cleaned);
                      if (parsed === null) return;
                      const nextVal = Math.min(field.max, Math.max(0, parsed));
                      onFirstInteract('input');
                      field.setValue(nextVal);
                      onRecordNextCompletion({ [field.overrideKey]: nextVal });
                    }}
                    onBlur={() => {
                      const wasIncomplete = parseNumericDraft(field.draft) === null;
                      const committed = commitNumericDraft(field.draft, {
                        min: 0,
                        max: field.max,
                        fallback: 0,
                        decimals: 1,
                      });
                      field.setValue(committed.value);
                      field.setDraft(committed.text);
                      if (wasIncomplete) {
                        onRecordNextCompletion({ [field.overrideKey]: committed.value });
                      }
                    }}
                    className={TOOL_NUMERIC_INPUT_CLASS}
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--ink-primary)]">수령 방식</span>
              <div className="inline-flex rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-0.5">
                {(
                  [
                    {
                      mode: 'pension_55' as const,
                      testId: 'withdrawal-pension-55',
                      label: '만 55세 연금 (5.5%)',
                      activeClass: 'bg-[var(--ink-primary)] text-[var(--surface-content)]',
                    },
                    {
                      mode: 'early_cancel' as const,
                      testId: 'withdrawal-early-cancel',
                      label: '중도 해지 (16.5%)',
                      activeClass: 'bg-[var(--semantic-pressure)] text-white',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.mode}
                    type="button"
                    data-testid={opt.testId}
                    aria-pressed={withdrawalMode === opt.mode}
                    onClick={() => {
                      if (withdrawalMode !== opt.mode) {
                        onFirstInteract('withdrawal_mode');
                        trackToolOptionSelect({
                          toolId: 'tax-saving-accounts',
                          optionGroup: 'withdrawal_mode',
                          optionValue: opt.mode,
                        });
                      }
                      setWithdrawalMode(opt.mode);
                      onRecordNextCompletion({ withdrawalMode: opt.mode });
                    }}
                    className={`min-h-[36px] cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-semibold transition-colors duration-150 sm:min-h-[30px] ${
                      withdrawalMode === opt.mode ? opt.activeClass : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
              {(
                [
                  {
                    label: '세액공제 환급금 재투자',
                    testId: 'toggle-reinvest-credit',
                    optionValue: 'reinvest_credit',
                    checked: reinvestTaxCredit,
                    setChecked: setReinvestTaxCredit,
                    overrideKey: 'reinvestTaxCredit' as const,
                  },
                  {
                    label: 'ISA 3년 만기 연금저축 이전 (최대 300만 추가 공제)',
                    testId: 'toggle-isa-transfer',
                    optionValue: 'isa_transfer',
                    checked: enableIsaToPensionTransfer,
                    setChecked: setEnableIsaToPensionTransfer,
                    overrideKey: 'enableIsaToPensionTransfer' as const,
                  },
                ] as const
              ).map((sw) => (
                <label
                  key={sw.testId}
                  className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)] sm:min-h-0"
                >
                  <span>{sw.label}</span>
                  <span className="relative inline-flex shrink-0 items-center">
                    <input
                      type="checkbox"
                      role="switch"
                      data-testid={sw.testId}
                      checked={sw.checked}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        onFirstInteract('strategy_toggle');
                        trackToolOptionSelect({
                          toolId: 'tax-saving-accounts',
                          optionGroup: 'tax_rule_switch',
                          optionValue: sw.optionValue,
                          enabled: checked,
                        });
                        sw.setChecked(checked);
                        onRecordNextCompletion({ [sw.overrideKey]: checked });
                      }}
                      className="peer sr-only"
                    />
                    <ToolSwitchTrack compact />
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 4-Strategy After-Tax Comparison Bars (Click to Select Strategy) */}
      <div className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
            4가지 계좌 전략 세후 실수령액 비교
          </h3>
          <span className="text-[11.5px] text-[var(--ink-muted)]">
            전략 선택 시 위 VS 비교와 그래프 기준이 바뀝니다
          </span>
        </div>

        <div className="space-y-2.5">
          {orderedStrategies.map((item, rankIdx) => {
            const isSelected = item.strategyCode === selectedStrategy;
            const widthPct = Math.max(8, Math.round((item.netAfterTaxKrw / maxNet) * 100));
            return (
              <button
                key={item.strategyCode}
                type="button"
                data-testid={`strategy-row-${item.strategyCode}`}
                data-rank={rankIdx + 1}
                aria-pressed={isSelected}
                onClick={() => {
                  if (selectedStrategy !== item.strategyCode) {
                    onFirstInteract('strategy_select');
                    trackToolOptionSelect({
                      toolId: 'tax-saving-accounts',
                      optionGroup: 'strategy',
                      optionValue: item.strategyCode,
                    });
                  }
                  setSelectedStrategy(item.strategyCode);
                  onRecordNextCompletion({ selectedStrategy: item.strategyCode });
                }}
                className={`w-full cursor-pointer rounded-[6px] border p-3.5 text-left transition-colors duration-150 ${
                  isSelected
                    ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="tabular-num text-xs font-bold text-[var(--ink-muted)]">
                      #{rankIdx + 1}
                    </span>
                    <span className="text-[13px] font-bold text-[var(--ink-primary)]">
                      {item.label}
                    </span>
                  </div>
                  <div className="text-right tabular-num">
                    <span
                      data-testid={`strategy-net-${item.strategyCode}`}
                      className="text-[15px] font-extrabold text-[var(--ink-primary)]"
                    >
                      {formatKrwKorean(item.netAfterTaxKrw)}
                    </span>
                  </div>
                </div>

                <div className="mt-2 h-[7px] w-full overflow-hidden rounded-full bg-[var(--border-hairline)]">
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: STRATEGY_COLORS[item.strategyCode],
                    }}
                  />
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] text-[var(--ink-secondary)] tabular-num">
                  <span>
                    {item.strategyCode === 'direct_only'
                      ? '비교 기준선'
                      : item.vsDirectAdvantageKrw === 0
                        ? '직투와 동일'
                        : `직투 대비 ${item.vsDirectAdvantageKrw > 0 ? '+' : ''}${formatKrwKorean(item.vsDirectAdvantageKrw)}`}
                  </span>
                  <span>
                    세액공제 {formatKrwKorean(item.cumulativeTaxCreditRefundKrw)} · 총 세금{' '}
                    {formatKrwKorean(item.totalTaxPaidKrw)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
