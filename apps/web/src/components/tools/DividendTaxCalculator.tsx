import {
  calculateDividendTax,
  DIVIDEND_PRESETS,
  NHIS_STATUS_LABELS,
  normalizeDividendTaxInput,
  OTHER_INCOME_PRESETS,
  type DividendPresetId,
  type DividendTaxInput,
  type DividendTaxShareSummary,
} from '../../lib/tools/dividend-tax.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import { buildDividendTaxConditionUrl } from '../../lib/tools/url-state.js';
import { DividendTaxResultAside } from './DividendTaxResultAside.js';
import {
  resolveShareOrigin,
  toMan,
  TOOL_NUMERIC_INPUT_CLASS,
  ToolPresetNotice,
  ToolSwitchTrack,
} from './ToolSharedUi.js';

interface DividendTaxCalculatorProps {
  initialInput?: Partial<DividendTaxInput> | null;
  shareUrl?: string;
  initialSharedSummary?: DividendTaxShareSummary | null;
  hasPresetQuery?: boolean;
  hasSharedParams?: boolean;
  suppressNotice?: boolean;
}

const DEFAULT_PRESET = DIVIDEND_PRESETS[2]!;

function findMatchingDividendPreset(input: DividendTaxInput): DividendPresetId | null {
  const match = DIVIDEND_PRESETS.find(
    (p) =>
      p.input.krDividendKrw === input.krDividendKrw &&
      p.input.usDividendKrw === input.usDividendKrw &&
      p.input.interestKrw === input.interestKrw &&
      p.input.krDividendIsGrossUpEligible === input.krDividendIsGrossUpEligible &&
      p.input.otherTaxableIncomeKrw === input.otherTaxableIncomeKrw &&
      p.input.nhisStatus === input.nhisStatus &&
      p.input.otherNonSalaryIncomeKrw === input.otherNonSalaryIncomeKrw &&
      p.input.highPropertyDependent === input.highPropertyDependent,
  );
  return match?.id ?? null;
}

function serializeBenchmarkQuery(summary: DividendTaxShareSummary): string {
  return new URLSearchParams({
    sh: '1',
    b_ins: summary.nhisStatus,
    ct: summary.comprehensiveTaxTriggered ? '1' : '0',
    cl: summary.crossed10mCliff ? '1' : '0',
    ld: summary.losesDependentStatus ? '1' : '0',
    tr: String(Math.round(summary.effectiveTaxRatePct * 10)),
    br: String(Math.round(summary.effectiveTotalBurdenPct * 10)),
    hd: summary.recommendedHighDivSeparate ? '1' : '0',
  }).toString();
}

export function DividendTaxCalculator({
  initialInput = null,
  shareUrl = 'https://roundfolio.net/tools/dividend-tax',
  initialSharedSummary = null,
  hasPresetQuery = false,
  hasSharedParams = false,
  suppressNotice = false,
}: DividendTaxCalculatorProps = {}) {
  const currentInput = initialInput
    ? normalizeDividendTaxInput({ ...DEFAULT_PRESET.input, ...initialInput })
    : DEFAULT_PRESET.input;
  const activePreset = findMatchingDividendPreset(currentInput);
  const krDivMan = toMan(currentInput.krDividendKrw);
  const usDivMan = toMan(currentInput.usDividendKrw);
  const interestMan = toMan(currentInput.interestKrw);
  const krGrossUp = currentInput.krDividendIsGrossUpEligible;
  const otherTaxableMan = toMan(currentInput.otherTaxableIncomeKrw);
  const nhisStatus = currentInput.nhisStatus;
  const otherNonSalaryMan = toMan(currentInput.otherNonSalaryIncomeKrw);
  const highPropertyDep = currentInput.highPropertyDependent;
  const showAdvanced = otherNonSalaryMan > 0 || highPropertyDep;
  const presetNoticeOpen = Boolean(!suppressNotice && (hasPresetQuery || hasSharedParams) && !initialSharedSummary);

  const result = calculateDividendTax(currentInput);
  const shareOrigin = resolveShareOrigin(shareUrl);
  const conditionUrl = buildDividendTaxConditionUrl(shareOrigin, currentInput);
  const benchQuery = initialSharedSummary ? serializeBenchmarkQuery(initialSharedSummary) : undefined;

  return (
    <div
      data-testid="dividend-tax-calculator"
      data-q1-tool-root="dividend-tax"
      data-q1-surface="dividend_tax"
      data-q1-has-shared={hasSharedParams ? '1' : '0'}
      data-q1-bench-query={benchQuery}
      className="space-y-5"
    >
      {initialSharedSummary && (
        <div
          data-testid="tool-shared-benchmark-banner"
          className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-strong)] pb-3 text-xs text-[var(--ink-secondary)]"
        >
          <span className="break-keep">
            공유된 결과 ({NHIS_STATUS_LABELS[initialSharedSummary.nhisStatus]}) 실효 총부담률{' '}
            <strong className="font-mono-num text-[var(--ink-primary)]">
              {initialSharedSummary.effectiveTotalBurdenPct.toFixed(1)}%
            </strong>
          </span>
          <span data-q1-sync="div-bench-mine" className="font-mono-num font-semibold text-[var(--accent-ink)]">
            내 계산 {result.effectiveTotalBurdenPct.toFixed(1)}%
          </span>
        </div>
      )}
      <div data-q1-sync="preset-notice">
        {presetNoticeOpen && (
          <ToolPresetNotice
            resetHref="/tools/dividend-tax"
            label={hasSharedParams ? '공유된 조건이 자동 입력됐습니다.' : undefined}
          />
        )}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start lg:gap-8">
        {/* Left: Input Workspace */}
        <form
          method="GET"
          action="/tools/dividend-tax"
          data-q1-form="1"
          aria-label="배당소득세 건보료 입력 조건"
          className="round-tool-workspace min-w-0 space-y-5 p-4.5 sm:space-y-6 sm:p-6"
        >
          <input type="hidden" name="ins" defaultValue={nhisStatus} />

          {/* Quick Scenario Presets */}
          <div
            data-q1-sync="div-presets"
            role="group"
            aria-label="배당 시나리오 프리셋"
            className="grid grid-cols-2 gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-1 sm:grid-cols-4"
          >
            {DIVIDEND_PRESETS.map((preset) => {
              const isSelected = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`dividend-preset-${preset.id}`}
                  data-q1-set={JSON.stringify({
                    kr: String(toMan(preset.input.krDividendKrw)),
                    us: String(toMan(preset.input.usDividendKrw)),
                    int: String(toMan(preset.input.interestKrw)),
                    gu: preset.input.krDividendIsGrossUpEligible ? '1' : '0',
                    other: String(toMan(preset.input.otherTaxableIncomeKrw)),
                    ins: preset.input.nhisStatus,
                    ns: String(toMan(preset.input.otherNonSalaryIncomeKrw)),
                    hp: preset.input.highPropertyDependent ? '1' : '0',
                  })}
                  data-q1-trigger="preset"
                  data-q1-track-group="preset"
                  data-q1-track-value={preset.id}
                  aria-pressed={isSelected}
                  className={`min-h-[40px] cursor-pointer truncate rounded-[4px] px-2 py-2 text-center text-xs transition-colors duration-150 sm:min-h-[36px] ${
                    isSelected
                      ? 'bg-[var(--ink-primary)] font-bold text-[var(--surface-content)]'
                      : 'font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Section 1: Annual Financial Income Inputs */}
          <div className="space-y-3.5">
            <div className="flex items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
              <h2 className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">
                연간 세전 금융소득
              </h2>
              <span data-q1-sync="div-total-fin" className="text-xs font-semibold text-[var(--ink-secondary)] tabular-num">
                합계 {formatKrwKorean(result.totalFinancialIncomeKrw)}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              {(
                [
                  ['div-kr-input', 'kr', 'input-kr-dividend', '국내 배당', '15.4%', krDivMan],
                  ['div-us-input', 'us', 'input-us-dividend', '미국 배당', '현지 15%', usDivMan],
                  ['div-int-input', 'int', 'input-interest', '예적금 이자', '15.4%', interestMan],
                ] as const
              ).map(([id, fieldName, testId, label, rate, val]) => (
                <div key={id}>
                  <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-xs font-semibold text-[var(--ink-primary)]">
                    <span>{label}</span>
                    <span className="text-[11px] font-normal text-[var(--ink-muted)]">{rate}</span>
                  </label>
                  <div className="relative">
                    <input
                      id={id}
                      name={fieldName}
                      data-testid={testId}
                      data-q1-numeric="1"
                      data-q1-min="0"
                      data-q1-max="1000000"
                      data-q1-allow-blank="1"
                      type="text"
                      inputMode="numeric"
                      defaultValue={val === 0 ? '' : val.toLocaleString('ko-KR')}
                      placeholder="0"
                      className={`${TOOL_NUMERIC_INPUT_CLASS} pr-12`}
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-[var(--ink-muted)]">
                      만 원
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 pt-1 text-xs sm:min-h-0">
              <span className="text-[var(--ink-secondary)]">
                국내 상장주식 일반 배당 (배당가산율 10% · 배당세액공제 적용)
              </span>
              <span className="relative inline-flex shrink-0 items-center">
                <input
                  type="checkbox"
                  name="gu"
                  value="1"
                  data-q1-trigger="strategy_toggle"
                  defaultChecked={krGrossUp}
                  className="peer sr-only"
                />
                <ToolSwitchTrack compact={true} />
              </span>
            </label>
          </div>

          {/* Section 2: Other Taxable Income */}
          <div className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label
                htmlFor="div-other-taxable"
                className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]"
              >
                타 종합소득 과세표준
              </label>
              <span data-q1-sync="div-marginal-rate" className="text-xs text-[var(--ink-muted)] tabular-num">
                한계세율 {result.marginalNationalRatePct}% 구간
              </span>
            </div>

            <div data-q1-sync="div-other-presets" className="flex flex-wrap gap-1.5">
              {OTHER_INCOME_PRESETS.map((p) => {
                const targetMan = toMan(p.taxableBaseKrw);
                const isSelected = otherTaxableMan === targetMan;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-q1-set={JSON.stringify({ other: String(targetMan) })}
                    data-q1-trigger="salary_bracket"
                    aria-pressed={isSelected}
                    className={`min-h-[36px] cursor-pointer rounded-[4px] border px-2.5 py-1.5 text-xs transition-colors duration-150 sm:min-h-[32px] ${
                      isSelected
                        ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] font-bold text-[var(--surface-content)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <input
                  id="div-other-taxable"
                  name="other"
                  data-testid="input-other-taxable"
                  data-q1-numeric="1"
                  data-q1-min="0"
                  data-q1-max="1000000"
                  data-q1-allow-blank="1"
                  type="text"
                  inputMode="numeric"
                  defaultValue={otherTaxableMan === 0 ? '' : otherTaxableMan.toLocaleString('ko-KR')}
                  placeholder="0"
                  className={`${TOOL_NUMERIC_INPUT_CLASS} pr-12`}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-[var(--ink-muted)]">
                  만 원
                </span>
              </div>
              <span className="shrink-0 text-[11.5px] text-[var(--ink-muted)]">
                공제 후 과세표준 기준
              </span>
            </div>
          </div>

          {/* Section 3: NHIS Status */}
          <div className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">
                건강보험 자격
              </span>
              <span className="text-[11.5px] text-[var(--ink-muted)]">
                2026년 7.19% · 장기요양 13.14%
              </span>
            </div>

            <div
              data-q1-sync="div-nhis-seg"
              role="group"
              aria-label="건강보험 가입 유형"
              className="grid grid-cols-3 gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-1"
            >
              {(['employee', 'dependent', 'local'] as const).map((st) => {
                const isSelected = nhisStatus === st;
                return (
                  <button
                    key={st}
                    type="button"
                    data-testid={`nhis-status-${st}`}
                    data-q1-set={JSON.stringify({ ins: st })}
                    data-q1-trigger="mode_switch"
                    data-q1-track-group="nhis_status"
                    data-q1-track-value={st}
                    aria-pressed={isSelected}
                    className={`min-h-[40px] cursor-pointer rounded-[4px] px-2 py-2 text-center text-xs transition-colors duration-150 sm:min-h-[36px] ${
                      isSelected
                        ? 'bg-[var(--ink-primary)] font-bold text-[var(--surface-content)]'
                        : 'font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {NHIS_STATUS_LABELS[st]}
                  </button>
                );
              })}
            </div>

            {/* Optional Advanced NHIS Conditions (native <details> works with zero JS) */}
            <details open={showAdvanced} className="group">
              <summary className="inline-flex min-h-[36px] cursor-pointer list-none items-center text-xs font-semibold text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)] sm:min-h-0 [&::-webkit-details-marker]:hidden">
                공적연금·임대소득 · 고재산 피부양자 조건 입력
              </summary>

              <div className="mt-3 space-y-3 border-t border-[var(--border-hairline)] pt-3">
                <div>
                  <label
                    htmlFor="div-other-nonsalary"
                    className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]"
                  >
                    금융 외 보수외 소득 (국민연금·임대·사업 등 연 합계)
                  </label>
                  <div className="relative">
                    <input
                      id="div-other-nonsalary"
                      name="ns"
                      data-q1-numeric="1"
                      data-q1-min="0"
                      data-q1-max="1000000"
                      data-q1-allow-blank="1"
                      type="text"
                      inputMode="numeric"
                      defaultValue={otherNonSalaryMan === 0 ? '' : otherNonSalaryMan.toLocaleString('ko-KR')}
                      placeholder="0"
                      className={`${TOOL_NUMERIC_INPUT_CLASS} pr-12`}
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-[var(--ink-muted)]">
                      만 원
                    </span>
                  </div>
                </div>

                <div
                  data-q1-show-when-field="ins"
                  data-q1-show-when-value="dependent"
                  className={nhisStatus === 'dependent' ? '' : 'hidden'}
                >
                  <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 text-xs sm:min-h-0">
                    <span className="text-[var(--ink-secondary)]">
                      재산세 과세표준 5억 4,000만 원 초과~9억 원 이하 (피부양자 소득 기준 1,000만 원 적용)
                    </span>
                    <span className="relative inline-flex shrink-0 items-center">
                      <input
                        type="checkbox"
                        name="hp"
                        value="1"
                        data-testid="toggle-high-property-dependent"
                        data-q1-trigger="strategy_toggle"
                        defaultChecked={highPropertyDep}
                        className="peer sr-only"
                      />
                      <ToolSwitchTrack compact={true} />
                    </span>
                  </label>
                </div>
              </div>
            </details>
          </div>

          <noscript>
            <div className="pt-1">
              <button
                type="submit"
                className="w-full cursor-pointer rounded-[4px] bg-[var(--ink-primary)] px-4 py-2 text-xs font-semibold text-[var(--surface-content)]"
              >
                조건 적용
              </button>
            </div>
          </noscript>
        </form>

        {/* Right: Live Result Summary */}
        <DividendTaxResultAside
          result={result}
          nhisStatus={nhisStatus}
          shareOrigin={shareOrigin}
          conditionUrl={conditionUrl}
        />
      </div>
    </div>
  );
}
