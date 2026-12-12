import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import {
  SPOUSE_GIFT_10Y_LIMIT_KRW,
  US_STOCK_BASIC_DEDUCTION_KRW,
  type SimpleUsStockTaxResult,
} from '../../lib/tools/us-stock-tax.js';

export type SimpleHelpKey = 'tlh' | 'split' | 'gift';

const QUICK_GAIN_PRESETS: readonly { man: number; label: string }[] = [
  { man: 500, label: '500만' },
  { man: 1_000, label: '1,000만' },
  { man: 3_000, label: '3,000만' },
  { man: 5_000, label: '5,000만' },
  { man: 10_000, label: '1억' },
];

export interface UsStockTaxSimpleFlowProps {
  grossGainMan: number;
  grossGainDraft: string;
  onSlideGrossGain: (nextMan: number) => void;
  onSelectQuickGain: (nextMan: number) => void;
  onChangeGrossGainDraft: (rawValue: string) => void;
  onBlurGrossGainDraft: () => void;
  harvestableLossMan: number;
  harvestableLossDraft: string;
  onSlideLoss: (nextMan: number) => void;
  onChangeLossDraft: (rawValue: string) => void;
  onBlurLossDraft: () => void;
  enableTlh: boolean;
  enableTwoYearSplit: boolean;
  enableSpouseGift: boolean;
  onToggleTlh: (checked: boolean) => void;
  onToggleTwoYearSplit: (checked: boolean) => void;
  onToggleSpouseGift: (checked: boolean) => void;
  onResetStrategies: () => void;
  openHelpKey: SimpleHelpKey | null;
  onToggleHelp: (key: SimpleHelpKey) => void;
  effectiveGiftMarketMan: number;
  defaultGiftMarketMan: number;
  giftMarketDraft: string | null;
  showGiftValueEditor: boolean;
  onToggleGiftValueEditor: () => void;
  onChangeGiftMarketDraft: (rawValue: string) => void;
  onBlurGiftMarketDraft: () => void;
  simpleResult: SimpleUsStockTaxResult;
  switchDeltas: {
    tlh: number;
    split: number;
    gift: number;
  };
}

function StepNumber({ num }: { num: 1 | 2 | 3 }) {
  return (
    <span className="font-mono-num inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ink-primary)] text-[11px] font-bold leading-none text-[var(--surface-content)]">
      {num}
    </span>
  );
}

export function UsStockTaxSimpleFlow({
  grossGainMan,
  grossGainDraft,
  onSlideGrossGain,
  onSelectQuickGain,
  onChangeGrossGainDraft,
  onBlurGrossGainDraft,
  harvestableLossMan,
  harvestableLossDraft,
  onSlideLoss,
  onChangeLossDraft,
  onBlurLossDraft,
  enableTlh,
  enableTwoYearSplit,
  enableSpouseGift,
  onToggleTlh,
  onToggleTwoYearSplit,
  onToggleSpouseGift,
  onResetStrategies,
  openHelpKey,
  onToggleHelp,
  effectiveGiftMarketMan,
  defaultGiftMarketMan,
  giftMarketDraft,
  showGiftValueEditor,
  onToggleGiftValueEditor,
  onChangeGiftMarketDraft,
  onBlurGiftMarketDraft,
  simpleResult,
  switchDeltas,
}: UsStockTaxSimpleFlowProps) {
  const grossGainKrw = grossGainMan * 10_000;
  const deductionAppliedKrw = Math.min(grossGainKrw, US_STOCK_BASIC_DEDUCTION_KRW);
  const taxableBaseKrw = Math.max(0, grossGainKrw - US_STOCK_BASIC_DEDUCTION_KRW);
  const hasAnyStrategyOn = enableTlh || enableTwoYearSplit || enableSpouseGift;
  const remainingTaxPct =
    simpleResult.naiveTaxKrw <= 0
      ? 0
      : Math.max(
          0,
          Math.min(100, Math.round((simpleResult.finalOptimizedTaxKrw / simpleResult.naiveTaxKrw) * 100)),
        );
  const isTaxZeroCleared = simpleResult.naiveTaxKrw > 0 && simpleResult.finalOptimizedTaxKrw === 0;

  return (
    <div className="space-y-6">
      {/* Step 1: Expected Realized Gain Input */}
      <section data-testid="simple-step-gain" aria-label="1단계 올해 매도 차익" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <StepNumber num={1} />
            <label
              htmlFor="simple-gain-input"
              className="text-[14px] font-bold text-[var(--ink-primary)]"
            >
              올해 매도 차익
            </label>
          </div>
          <span className="text-[15px] font-extrabold text-[var(--accent-ink)] tabular-num">
            {formatKrwKorean(grossGainKrw)}
          </span>
        </div>

        <input
          id="simple-gain-slider"
          data-testid="simple-gain-slider"
          type="range"
          min={0}
          max={20_000}
          step={50}
          value={Math.min(20_000, grossGainMan)}
          onChange={(e) => onSlideGrossGain(Number(e.target.value))}
          className="w-full accent-[var(--brand-coral)]"
        />

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_GAIN_PRESETS.map((preset) => {
              const isSelected = grossGainMan === preset.man;
              return (
                <button
                  key={preset.man}
                  type="button"
                  data-testid={`quick-gain-${preset.man}`}
                  onClick={() => onSelectQuickGain(preset.man)}
                  className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11.5px] font-semibold tabular-num transition-colors duration-150 ${
                    isSelected
                      ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)] text-[var(--accent-ink)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <input
              id="simple-gain-input"
              data-testid="simple-gain-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={grossGainDraft}
              onChange={(e) => onChangeGrossGainDraft(e.target.value)}
              onBlur={onBlurGrossGainDraft}
              className="font-mono-num w-28 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:w-32"
            />
            <span className="shrink-0 text-xs font-medium text-[var(--ink-secondary)]">만 원</span>
          </div>
        </div>
      </section>

      {/* Step 2: Base Tax Receipt (Gain - 250만 Basic Deduction x 22%) */}
      <section
        data-testid="simple-step-base-tax"
        aria-label="2단계 기본 양도세 계산"
        className="space-y-3 border-t border-[var(--border-hairline)] pt-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <StepNumber num={2} />
            <h2 className="text-[14px] font-bold text-[var(--ink-primary)]">기본 양도세 계산</h2>
          </div>
          <span
            data-testid="tax-rule-basis"
            className="tabular-num text-[11.5px] font-medium text-[var(--ink-muted)]"
          >
            연 250만 원 공제 후 22% 적용
          </span>
        </div>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4">
          <dl className="space-y-2 text-[13px] tabular-num">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-[var(--ink-secondary)]">올해 매도 차익</dt>
              <dd className="font-semibold text-[var(--ink-primary)]">
                {formatKrwKorean(grossGainKrw)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-[var(--ink-secondary)]">연간 기본공제</dt>
              <dd className="font-semibold text-[var(--semantic-benefit)]">
                {deductionAppliedKrw > 0 ? `−${formatKrwKorean(deductionAppliedKrw)}` : '0원'}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-[var(--ink-secondary)]">과세 대상 차익 (× 22%)</dt>
              <dd className="font-semibold text-[var(--ink-primary)]">
                {formatKrwKorean(taxableBaseKrw)}
              </dd>
            </div>
          </dl>

          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
            <span className="text-[13px] font-bold text-[var(--ink-primary)]">
              지금 그대로 팔면 내야 할 양도세
            </span>
            <span
              data-testid="us-tax-naive"
              className={`tabular-num text-[19px] font-extrabold leading-none ${
                simpleResult.taxSavedKrw > 0
                  ? 'text-[var(--ink-muted)] line-through'
                  : 'text-[var(--ink-primary)]'
              }`}
            >
              {formatKrwKorean(simpleResult.naiveTaxKrw)}
            </span>
          </div>

          {simpleResult.naiveTaxKrw === 0 && (
            <p className="mt-2 break-keep text-xs leading-[1.55] text-[var(--semantic-benefit)]">
              연간 기본공제 250만 원 이하 구간이라 지금 팔아도 낼 양도세가 없습니다.
            </p>
          )}
        </div>
      </section>

      {/* Step 3: Interactive Tax-Defense Gauge & Strategy Switches */}
      <section
        data-testid="simple-step-defense"
        aria-label="3단계 절세 방법으로 세금 깎아 보기"
        className="space-y-3.5 border-t border-[var(--border-hairline)] pt-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <StepNumber num={3} />
            <h2 className="text-[14px] font-bold text-[var(--ink-primary)]">
              절세 방법으로 세금 깎아 보기
            </h2>
          </div>
          {hasAnyStrategyOn ? (
            <button
              type="button"
              onClick={onResetStrategies}
              className="cursor-pointer text-[11.5px] font-medium text-[var(--ink-muted)] transition-colors duration-150 hover:text-[var(--ink-primary)]"
            >
              모두 끄기
            </button>
          ) : (
            <span className="text-[11.5px] text-[var(--ink-muted)]">
              켜면 남은 세금이 바로 줄어듭니다
            </span>
          )}
        </div>

        {/* Game-like Remaining Tax Gauge Bar */}
        <div
          data-testid="tax-defense-gauge"
          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-[11.5px] font-semibold text-[var(--ink-muted)]">
                {simpleResult.requiresOneYearHold
                  ? '남은 예상 양도세 (1년 보유 포함)'
                  : '남은 예상 양도세'}
              </div>
              <div
                data-testid="us-tax-final"
                className={`mt-1 tabular-num text-[21px] font-extrabold leading-none ${
                  simpleResult.finalOptimizedTaxKrw === 0
                    ? 'text-[var(--semantic-benefit)]'
                    : 'text-[var(--ink-primary)]'
                }`}
              >
                {formatKrwKorean(simpleResult.finalOptimizedTaxKrw)}
              </div>
            </div>

            <div className="text-right">
              <div className="text-[11.5px] font-semibold text-[var(--semantic-benefit)]">
                줄인 세금
              </div>
              <div className="mt-1 flex items-baseline justify-end gap-1.5 tabular-num">
                <span
                  data-testid="us-tax-saved"
                  className="text-[17px] font-extrabold leading-none text-[var(--semantic-benefit)]"
                >
                  {formatKrwKorean(simpleResult.taxSavedKrw)}
                </span>
                {simpleResult.naiveTaxKrw > 0 && simpleResult.taxSavedKrw > 0 && (
                  <span className="text-xs font-bold text-[var(--semantic-benefit)]">
                    ({simpleResult.defenseRatePct}%)
                  </span>
                )}
              </div>
            </div>
          </div>

          {simpleResult.naiveTaxKrw > 0 ? (
            <div className="mt-3.5 space-y-1.5">
              <div
                role="progressbar"
                aria-label="남은 예상 양도세 비율"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={remainingTaxPct}
                className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--semantic-benefit)]/18"
              >
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{
                    width: `${remainingTaxPct}%`,
                    backgroundColor: 'var(--brand-coral)',
                  }}
                />
              </div>
              <p className="break-keep text-[11.5px] leading-[1.5] text-[var(--ink-secondary)] tabular-num">
                {isTaxZeroCleared ? (
                  <span className="font-semibold text-[var(--semantic-benefit)]">
                    올해 예상 양도세 0원 달성 · {simpleResult.lifestyleEquivalent}
                  </span>
                ) : simpleResult.taxSavedKrw > 0 ? (
                  <>
                    기존 세금의{' '}
                    <strong className="text-[var(--semantic-benefit)]">
                      {simpleResult.defenseRatePct}%
                    </strong>{' '}
                    방어 · {simpleResult.lifestyleEquivalent}
                  </>
                ) : (
                  <>
                    아래 절세 스위치를 켜서 {formatKrwKorean(simpleResult.naiveTaxKrw)}에서 줄여
                    보세요.
                  </>
                )}
              </p>
            </div>
          ) : (
            <p className="mt-2.5 break-keep text-xs text-[var(--ink-muted)]">
              기본공제만으로 올해 양도세가 0원이라 추가 절세 없이도 비과세입니다.
            </p>
          )}
        </div>

        {/* 3 Strategy Switches */}
        <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
          {/* Switch 1: Intra-account TLH with inline loss slider when enabled */}
          <div>
            <div className="flex items-center justify-between gap-2.5 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="switch-tlh-input"
                    className="cursor-pointer truncate text-[13.5px] font-bold text-[var(--ink-primary)]"
                  >
                    손실 종목 같이 팔기
                  </label>
                  <button
                    type="button"
                    aria-label="손실 종목 같이 팔기 설명 보기"
                    aria-expanded={openHelpKey === 'tlh'}
                    onClick={() => onToggleHelp('tlh')}
                    className={`inline-flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full border text-[10px] font-bold transition-colors duration-150 ${
                      openHelpKey === 'tlh'
                        ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                        : 'border-[var(--border-strong)] text-[var(--ink-muted)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    ?
                  </button>
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-[var(--ink-muted)] tabular-num">
                  {enableTlh
                    ? '아래에서 보유 손실 금액을 맞춰 보세요'
                    : `보유 평가손실 ${formatKrwKorean(harvestableLossMan * 10_000)} 기준`}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <span
                  data-testid="delta-tlh"
                  className={`tabular-num text-xs ${
                    enableTlh && switchDeltas.tlh > 0
                      ? 'font-bold text-[var(--semantic-benefit)]'
                      : switchDeltas.tlh > 0
                        ? 'font-semibold text-[var(--ink-secondary)]'
                        : 'font-medium text-[var(--ink-muted)]'
                  }`}
                >
                  {switchDeltas.tlh > 0
                    ? `−${formatKrwKorean(switchDeltas.tlh)}`
                    : enableTlh
                      ? '적용 중'
                      : harvestableLossMan === 0
                        ? '손실 없음'
                        : '추가 절세 없음'}
                </span>

                <label
                  data-testid="toggle-tlh"
                  className="relative inline-flex cursor-pointer items-center"
                >
                  <input
                    id="switch-tlh-input"
                    type="checkbox"
                    role="switch"
                    aria-label="손실 종목 같이 팔기"
                    checked={enableTlh}
                    onChange={(e) => onToggleTlh(e.target.checked)}
                    className="peer sr-only"
                  />
                  <span className="h-[22px] w-[38px] rounded-full bg-[var(--border-strong)] transition-colors duration-150 peer-checked:bg-[var(--brand-coral)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent-ink)]" />
                  <span className="pointer-events-none absolute top-[2px] left-[2px] h-[18px] w-[18px] rounded-full bg-white transition-transform duration-150 peer-checked:translate-x-4" />
                </label>
              </div>
            </div>

            {openHelpKey === 'tlh' && (
              <p className="pb-2.5 break-keep text-xs leading-[1.6] text-[var(--ink-secondary)]">
                손실 난 종목을 올해 결제 마감일 전에 팔아 차익과 상계(손익통산)합니다. 필요하면
                매도 직후 다시 살 수 있습니다.
              </p>
            )}

            {enableTlh && (
              <div
                data-testid="tlh-loss-editor"
                className="mb-3 space-y-2 rounded-lg bg-[var(--surface-canvas)] p-3"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="simple-loss-input"
                    className="text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    보유 중인 평가손실 금액
                  </label>
                  <span className="text-xs font-bold text-[var(--sector-cobalt)] tabular-num">
                    {formatKrwKorean(harvestableLossMan * 10_000)}
                  </span>
                </div>
                <input
                  id="simple-loss-slider"
                  data-testid="simple-loss-slider"
                  type="range"
                  min={0}
                  max={10_000}
                  step={50}
                  value={Math.min(10_000, harvestableLossMan)}
                  onChange={(e) => onSlideLoss(Number(e.target.value))}
                  className="w-full accent-[var(--sector-cobalt)]"
                />
                <div className="flex items-center justify-end gap-2">
                  <input
                    id="simple-loss-input"
                    data-testid="simple-loss-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={harvestableLossDraft}
                    onChange={(e) => onChangeLossDraft(e.target.value)}
                    onBlur={onBlurLossDraft}
                    className="font-mono-num w-28 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:w-32"
                  />
                  <span className="shrink-0 text-xs font-medium text-[var(--ink-secondary)]">
                    만 원
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Switch 2: Two-year split sale */}
          <div>
            <div className="flex items-center justify-between gap-2.5 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="switch-split-input"
                    className="cursor-pointer truncate text-[13.5px] font-bold text-[var(--ink-primary)]"
                  >
                    12월·1월 나눠 팔기
                  </label>
                  <button
                    type="button"
                    aria-label="12월·1월 나눠 팔기 설명 보기"
                    aria-expanded={openHelpKey === 'split'}
                    onClick={() => onToggleHelp('split')}
                    className={`inline-flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full border text-[10px] font-bold transition-colors duration-150 ${
                      openHelpKey === 'split'
                        ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                        : 'border-[var(--border-strong)] text-[var(--ink-muted)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    ?
                  </button>
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
                  내년 매도 계획 없을 때 2년치 공제 활용
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <span
                  data-testid="delta-two-year-split"
                  className={`tabular-num text-xs ${
                    enableTwoYearSplit && switchDeltas.split > 0
                      ? 'font-bold text-[var(--semantic-benefit)]'
                      : switchDeltas.split > 0
                        ? 'font-semibold text-[var(--ink-secondary)]'
                        : 'font-medium text-[var(--ink-muted)]'
                  }`}
                >
                  {switchDeltas.split > 0
                    ? `−${formatKrwKorean(switchDeltas.split)}`
                    : enableTwoYearSplit
                      ? '적용 중'
                      : '추가 절세 없음'}
                </span>

                <label
                  data-testid="toggle-two-year-split"
                  className="relative inline-flex cursor-pointer items-center"
                >
                  <input
                    id="switch-split-input"
                    type="checkbox"
                    role="switch"
                    aria-label="12월·1월 나눠 팔기"
                    checked={enableTwoYearSplit}
                    onChange={(e) => onToggleTwoYearSplit(e.target.checked)}
                    className="peer sr-only"
                  />
                  <span className="h-[22px] w-[38px] rounded-full bg-[var(--border-strong)] transition-colors duration-150 peer-checked:bg-[var(--brand-coral)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent-ink)]" />
                  <span className="pointer-events-none absolute top-[2px] left-[2px] h-[18px] w-[18px] rounded-full bg-white transition-transform duration-150 peer-checked:translate-x-4" />
                </label>
              </div>
            </div>

            {openHelpKey === 'split' && (
              <p className="pb-3 break-keep text-xs leading-[1.6] text-[var(--ink-secondary)]">
                수익 매도를 올해 12월과 내년 1월 결제분으로 나눠 기본공제{' '}
                <span className="tabular-num">250</span>만 원을 두 해치(최대{' '}
                <span className="tabular-num">500</span>만 원) 씁니다. 다만 내년 공제를 미리 당겨
                쓰는 방식이라 내년에도 <span className="tabular-num">250</span>만 원 이상 차익을 낼
                계획이면 총 세금은 같고 납부 시점만 1년 미뤄집니다.
              </p>
            )}
          </div>

          {/* Switch 3: Spouse gift (1-year hold required under 2025 amendment) */}
          <div>
            <div className="flex items-center justify-between gap-2.5 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="switch-gift-input"
                    className="cursor-pointer truncate text-[13.5px] font-bold text-[var(--ink-primary)]"
                  >
                    배우자 증여 후 매도
                  </label>
                  <button
                    type="button"
                    aria-label="배우자 증여 후 매도 설명 보기"
                    aria-expanded={openHelpKey === 'gift'}
                    onClick={() => onToggleHelp('gift')}
                    className={`inline-flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full border text-[10px] font-bold transition-colors duration-150 ${
                      openHelpKey === 'gift'
                        ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                        : 'border-[var(--border-strong)] text-[var(--ink-muted)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    ?
                  </button>
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
                  증여 후 1년 보유 필요 · 10년 6억 공제
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <span
                  data-testid="delta-spouse-gift"
                  className={`tabular-num text-xs ${
                    enableSpouseGift && switchDeltas.gift > 0
                      ? 'font-bold text-[var(--semantic-benefit)]'
                      : switchDeltas.gift > 0
                        ? 'font-semibold text-[var(--ink-secondary)]'
                        : 'font-medium text-[var(--ink-muted)]'
                  }`}
                >
                  {switchDeltas.gift > 0
                    ? `−${formatKrwKorean(switchDeltas.gift)}`
                    : enableSpouseGift
                      ? '적용 중'
                      : '추가 절세 없음'}
                </span>

                <label
                  data-testid="toggle-spouse-gift"
                  className="relative inline-flex cursor-pointer items-center"
                >
                  <input
                    id="switch-gift-input"
                    type="checkbox"
                    role="switch"
                    aria-label="배우자 증여 후 매도"
                    checked={enableSpouseGift}
                    onChange={(e) => onToggleSpouseGift(e.target.checked)}
                    className="peer sr-only"
                  />
                  <span className="h-[22px] w-[38px] rounded-full bg-[var(--border-strong)] transition-colors duration-150 peer-checked:bg-[var(--brand-coral)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent-ink)]" />
                  <span className="pointer-events-none absolute top-[2px] left-[2px] h-[18px] w-[18px] rounded-full bg-white transition-transform duration-150 peer-checked:translate-x-4" />
                </label>
              </div>
            </div>

            {openHelpKey === 'gift' && (
              <p className="pb-2.5 break-keep text-xs leading-[1.6] text-[var(--ink-secondary)]">
                부부 사이는 <span className="tabular-num">10</span>년간{' '}
                <span className="tabular-num">6</span>억 원까지 증여세가 없습니다. 주식을 배우자에게
                증여하면 매수가가 증여 시점 가격으로 새로 잡혀 그동안 쌓인 수익의 양도세가
                사라집니다. 단, 증여 후{' '}
                <strong className="text-[var(--ink-primary)]">1년 이상 보유한 뒤 매도</strong>해야
                인정됩니다.
              </p>
            )}

            {enableSpouseGift && (
              <div className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--ink-secondary)]">
                  <span className="tabular-num">
                    증여 평가액{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {formatKrwKorean(effectiveGiftMarketMan * 10_000)}
                    </strong>
                    {simpleResult.giftLimitExceeded
                      ? ` · 6억 한도 초과 (${Math.round(simpleResult.giftRatio * 100)}% 반영)`
                      : ' 기준'}
                  </span>
                  <button
                    type="button"
                    data-testid="toggle-gift-value-editor"
                    aria-expanded={showGiftValueEditor}
                    onClick={onToggleGiftValueEditor}
                    className="cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-3 hover:decoration-current"
                  >
                    {showGiftValueEditor ? '접기' : '평가액 수정'}
                  </button>
                </div>

                {showGiftValueEditor && (
                  <div className="mt-2.5 space-y-1.5 rounded-lg bg-[var(--surface-canvas)] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="gift-market-value-input"
                        className="text-xs font-semibold text-[var(--ink-primary)]"
                      >
                        증여할 주식 평가액 (원금 + 수익)
                      </label>
                      <span className="tabular-num text-[11.5px] font-semibold text-[var(--ink-secondary)]">
                        비과세 반영{' '}
                        <span className="text-[var(--accent-ink)]">
                          {Math.round(simpleResult.giftRatio * 100)}%
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        id="gift-market-value-input"
                        data-testid="gift-market-value-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={giftMarketDraft ?? String(defaultGiftMarketMan)}
                        onChange={(e) => onChangeGiftMarketDraft(e.target.value)}
                        onBlur={onBlurGiftMarketDraft}
                        className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                      />
                      <span className="shrink-0 text-xs text-[var(--ink-secondary)]">만 원</span>
                    </div>
                    <p className="break-keep text-[11px] leading-[1.55] text-[var(--ink-muted)]">
                      {simpleResult.giftLimitExceeded
                        ? `평가액이 10년 증여세 면제 한도(${formatKrwKorean(SPOUSE_GIFT_10Y_LIMIT_KRW)})를 초과해 한도 비율만큼만 반영했습니다.`
                        : '기본값은 차익의 2.5배로 자동 추정합니다. 실제 보유 평가액을 알고 있으면 수정하세요.'}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
