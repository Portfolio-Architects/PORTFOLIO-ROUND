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
          className="flex w-full cursor-pointer items-center justify-between gap-2 py-1 text-left"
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
              <div className="space-y-1">
                <label
                  htmlFor="price-return-input"
                  className="text-[11.5px] font-semibold text-[var(--ink-secondary)]"
                >
                  연 예상 주가상승률 (%)
                </label>
                <input
                  id="price-return-input"
                  data-testid="price-return-input"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={priceReturnDraft}
                  onChange={(e) => {
                    const cleaned = sanitizeNumericDraft(e.target.value, { allowDecimal: true });
                    if (cleaned === null) return;
                    setPriceReturnDraft(cleaned);
                    setActivePreset(null);
                    const parsed = parseNumericDraft(cleaned);
                    if (parsed === null) return;
                    const nextReturn = Math.min(20, Math.max(0, parsed));
                    onFirstInteract('input');
                    setAnnualPriceReturnPct(nextReturn);
                    onRecordNextCompletion({ annualPriceReturnPct: nextReturn });
                  }}
                  onBlur={() => {
                    const wasIncomplete = parseNumericDraft(priceReturnDraft) === null;
                    const committed = commitNumericDraft(priceReturnDraft, {
                      min: 0,
                      max: 20,
                      fallback: 0,
                      decimals: 1,
                    });
                    setAnnualPriceReturnPct(committed.value);
                    setPriceReturnDraft(committed.text);
                    if (wasIncomplete) {
                      onRecordNextCompletion({ annualPriceReturnPct: committed.value });
                    }
                  }}
                  className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink-primary)]"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="dividend-yield-input"
                  className="text-[11.5px] font-semibold text-[var(--ink-secondary)]"
                >
                  연 배당률 (% · 미국 15% 선차감)
                </label>
                <input
                  id="dividend-yield-input"
                  data-testid="dividend-yield-input"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={dividendYieldDraft}
                  onChange={(e) => {
                    const cleaned = sanitizeNumericDraft(e.target.value, { allowDecimal: true });
                    if (cleaned === null) return;
                    setDividendYieldDraft(cleaned);
                    setActivePreset(null);
                    const parsed = parseNumericDraft(cleaned);
                    if (parsed === null) return;
                    const nextYield = Math.min(10, Math.max(0, parsed));
                    onFirstInteract('input');
                    setAnnualDividendYieldPct(nextYield);
                    onRecordNextCompletion({ annualDividendYieldPct: nextYield });
                  }}
                  onBlur={() => {
                    const wasIncomplete = parseNumericDraft(dividendYieldDraft) === null;
                    const committed = commitNumericDraft(dividendYieldDraft, {
                      min: 0,
                      max: 10,
                      fallback: 0,
                      decimals: 1,
                    });
                    setAnnualDividendYieldPct(committed.value);
                    setDividendYieldDraft(committed.text);
                    if (wasIncomplete) {
                      onRecordNextCompletion({ annualDividendYieldPct: committed.value });
                    }
                  }}
                  className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink-primary)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--ink-primary)]">수령 방식</span>
              <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-0.5">
                <button
                  type="button"
                  data-testid="withdrawal-pension-55"
                  aria-pressed={withdrawalMode === 'pension_55'}
                  onClick={() => {
                    if (withdrawalMode !== 'pension_55') {
                      onFirstInteract('withdrawal_mode');
                      trackToolOptionSelect({
                        toolId: 'tax-saving-accounts',
                        optionGroup: 'withdrawal_mode',
                        optionValue: 'pension_55',
                      });
                    }
                    setWithdrawalMode('pension_55');
                    onRecordNextCompletion({ withdrawalMode: 'pension_55' });
                  }}
                  className={`cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                    withdrawalMode === 'pension_55'
                      ? 'bg-[var(--ink-primary)] text-[var(--surface-content)]'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  만 55세 연금 (5.5%)
                </button>
                <button
                  type="button"
                  data-testid="withdrawal-early-cancel"
                  aria-pressed={withdrawalMode === 'early_cancel'}
                  onClick={() => {
                    if (withdrawalMode !== 'early_cancel') {
                      onFirstInteract('withdrawal_mode');
                      trackToolOptionSelect({
                        toolId: 'tax-saving-accounts',
                        optionGroup: 'withdrawal_mode',
                        optionValue: 'early_cancel',
                      });
                    }
                    setWithdrawalMode('early_cancel');
                    onRecordNextCompletion({ withdrawalMode: 'early_cancel' });
                  }}
                  className={`cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                    withdrawalMode === 'early_cancel'
                      ? 'bg-[var(--semantic-pressure)] text-white'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  중도 해지 (16.5%)
                </button>
              </div>
            </div>

            <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
              <label className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)]">
                <span>세액공제 환급금 재투자</span>
                <span className="relative inline-flex shrink-0 items-center">
                  <input
                    type="checkbox"
                    role="switch"
                    data-testid="toggle-reinvest-credit"
                    checked={reinvestTaxCredit}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      onFirstInteract('strategy_toggle');
                      trackToolOptionSelect({
                        toolId: 'tax-saving-accounts',
                        optionGroup: 'tax_rule_switch',
                        optionValue: 'reinvest_credit',
                        enabled: checked,
                      });
                      setReinvestTaxCredit(checked);
                      onRecordNextCompletion({ reinvestTaxCredit: checked });
                    }}
                    className="peer sr-only"
                  />
                  <span className="h-[20px] w-[36px] rounded-full bg-[var(--border-strong)] transition-colors duration-150 peer-checked:bg-[var(--brand-coral)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent-ink)]" />
                  <span className="pointer-events-none absolute top-[2px] left-[2px] h-[16px] w-[16px] rounded-full bg-white transition-transform duration-150 peer-checked:translate-x-4" />
                </span>
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)]">
                <span>ISA 3년 만기 연금저축 이전 (최대 300만 추가 공제)</span>
                <span className="relative inline-flex shrink-0 items-center">
                  <input
                    type="checkbox"
                    role="switch"
                    data-testid="toggle-isa-transfer"
                    checked={enableIsaToPensionTransfer}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      onFirstInteract('strategy_toggle');
                      trackToolOptionSelect({
                        toolId: 'tax-saving-accounts',
                        optionGroup: 'tax_rule_switch',
                        optionValue: 'isa_transfer',
                        enabled: checked,
                      });
                      setEnableIsaToPensionTransfer(checked);
                      onRecordNextCompletion({ enableIsaToPensionTransfer: checked });
                    }}
                    className="peer sr-only"
                  />
                  <span className="h-[20px] w-[36px] rounded-full bg-[var(--border-strong)] transition-colors duration-150 peer-checked:bg-[var(--brand-coral)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent-ink)]" />
                  <span className="pointer-events-none absolute top-[2px] left-[2px] h-[16px] w-[16px] rounded-full bg-white transition-transform duration-150 peer-checked:translate-x-4" />
                </span>
              </label>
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
                className={`w-full rounded-xl border p-3.5 text-left transition-colors duration-150 ${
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

                <div className="mt-2 h-[7px] w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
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
