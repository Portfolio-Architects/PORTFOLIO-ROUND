import { useEffect, useMemo, useState } from 'react';
import {
  trackGa4Event,
  trackToolBriefingClick,
  trackToolNextClick,
  trackToolOptionSelect,
} from '../../lib/analytics-events.js';
import {
  buildDividendTaxShareText,
  buildDividendTaxShareUrl,
  calculateDividendTax,
  DIVIDEND_PRESETS,
  FINANCIAL_INCOME_THRESHOLD_KRW,
  NHIS_FINANCIAL_CLIFF_KRW,
  NHIS_STATUS_LABELS,
  normalizeDividendTaxInput,
  OTHER_INCOME_PRESETS,
  type DividendPresetId,
  type DividendTaxInput,
  type DividendTaxShareSummary,
  type NhisStatus,
} from '../../lib/tools/dividend-tax.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import {
  resolveShareOrigin,
  TOOL_NUMERIC_INPUT_CLASS,
  ToolSwitchTrack,
  useToolShareLifecycle,
  useTransientStatus,
} from './ToolSharedUi.js';

interface DividendTaxCalculatorProps {
  initialInput?: Partial<DividendTaxInput> | null;
  shareUrl?: string;
  initialSharedSummary?: DividendTaxShareSummary | null;
  hasPresetQuery?: boolean;
  hasSharedParams?: boolean;
}

const DEFAULT_PRESET = DIVIDEND_PRESETS[2]!;

function toMan(krw: number): number {
  return Math.round(krw / 10_000);
}

function parseManInput(raw: string, maxMan = 1_000_000): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(maxMan, Math.round(num));
}

export function DividendTaxCalculator({
  initialInput = null,
  shareUrl = 'https://roundfolio.net/tools/dividend-tax',
  initialSharedSummary = null,
  hasPresetQuery = false,
  hasSharedParams = false,
}: DividendTaxCalculatorProps = {}) {
  const resolvedInitial = useMemo(
    () => (initialInput ? normalizeDividendTaxInput({ ...DEFAULT_PRESET.input, ...initialInput }) : DEFAULT_PRESET.input),
    [initialInput],
  );
  const isExplicitShare = Boolean(initialSharedSummary || hasSharedParams);
  const [presetNoticeOpen, setPresetNoticeOpen] = useState<boolean>(Boolean(hasPresetQuery && !isExplicitShare));
  const [activePreset, setActivePreset] = useState<DividendPresetId | null>(
    hasPresetQuery || isExplicitShare ? null : DEFAULT_PRESET.id,
  );
  const [krDivMan, setKrDivMan] = useState<number>(toMan(resolvedInitial.krDividendKrw));
  const [usDivMan, setUsDivMan] = useState<number>(toMan(resolvedInitial.usDividendKrw));
  const [interestMan, setInterestMan] = useState<number>(toMan(resolvedInitial.interestKrw));
  const [krGrossUp, setKrGrossUp] = useState<boolean>(resolvedInitial.krDividendIsGrossUpEligible);
  const [otherTaxableMan, setOtherTaxableMan] = useState<number>(toMan(resolvedInitial.otherTaxableIncomeKrw));
  const [nhisStatus, setNhisStatus] = useState<NhisStatus>(resolvedInitial.nhisStatus);
  const [otherNonSalaryMan, setOtherNonSalaryMan] = useState<number>(toMan(resolvedInitial.otherNonSalaryIncomeKrw));
  const [highPropertyDep, setHighPropertyDep] = useState<boolean>(resolvedInitial.highPropertyDependent);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(
    resolvedInitial.otherNonSalaryIncomeKrw > 0 || resolvedInitial.highPropertyDependent,
  );

  const copySummaryStatus = useTransientStatus<'idle' | 'copied' | 'shared' | 'error'>('idle');
  const copyLinkStatus = useTransientStatus<'idle' | 'copied' | 'shared' | 'error'>('idle');

  const recordFirstInteract = useToolShareLifecycle({
    toolId: 'dividend-tax',
    surface: 'dividend_tax',
    sharedRefId: initialSharedSummary
      ? `${initialSharedSummary.nhisStatus}_${initialSharedSummary.comprehensiveTaxTriggered ? 'comp' : 'sep'}`
      : hasSharedParams
        ? 'shared_query'
        : null,
  });

  useEffect(() => {
    const onNextClick = (ev: MouseEvent) => {
      const targetEl = ev.target as Element | null;
      const anchor = targetEl?.closest<HTMLAnchorElement>('a[data-tool-next-from][data-tool-next-to]');
      if (anchor) {
        const from = anchor.dataset.toolNextFrom;
        const to = anchor.dataset.toolNextTo;
        if (from === 'dividend-tax' && (to === 'us-stock-tax' || to === 'tax-saving-accounts')) {
          trackToolNextClick('dividend-tax', to);
        }
        return;
      }
      const briefingLink = targetEl?.closest<HTMLAnchorElement>('a[data-tool-briefing-target]');
      if (!briefingLink) return;
      const targetType = briefingLink.getAttribute('data-tool-briefing-target');
      if (targetType === 'faq_briefing' || targetType === 'investor_life' || targetType === 'research') {
        trackToolBriefingClick({
          toolId: 'dividend-tax',
          targetType,
          targetHref: briefingLink.getAttribute('href') || '',
        });
      }
    };
    document.addEventListener('click', onNextClick);
    return () => document.removeEventListener('click', onNextClick);
  }, []);

  const currentInput: DividendTaxInput = useMemo(
    () => ({
      krDividendKrw: krDivMan * 10_000,
      usDividendKrw: usDivMan * 10_000,
      interestKrw: interestMan * 10_000,
      krDividendIsGrossUpEligible: krGrossUp,
      otherTaxableIncomeKrw: otherTaxableMan * 10_000,
      nhisStatus,
      otherNonSalaryIncomeKrw: otherNonSalaryMan * 10_000,
      highPropertyDependent: highPropertyDep,
    }),
    [krDivMan, usDivMan, interestMan, krGrossUp, otherTaxableMan, nhisStatus, otherNonSalaryMan, highPropertyDep],
  );

  const result = useMemo(() => calculateDividendTax(currentInput), [currentInput]);
  const shareOrigin = useMemo(() => resolveShareOrigin(shareUrl), [shareUrl]);

  const applyPreset = (presetId: DividendPresetId) => {
    const preset = DIVIDEND_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    recordFirstInteract('preset');
    trackToolOptionSelect({ toolId: 'dividend-tax', optionGroup: 'preset', optionValue: presetId });
    setPresetNoticeOpen(false);
    setActivePreset(preset.id);
    setKrDivMan(toMan(preset.input.krDividendKrw));
    setUsDivMan(toMan(preset.input.usDividendKrw));
    setInterestMan(toMan(preset.input.interestKrw));
    setKrGrossUp(preset.input.krDividendIsGrossUpEligible);
    setOtherTaxableMan(toMan(preset.input.otherTaxableIncomeKrw));
    setNhisStatus(preset.input.nhisStatus);
    setOtherNonSalaryMan(toMan(preset.input.otherNonSalaryIncomeKrw));
    setHighPropertyDep(preset.input.highPropertyDependent);
  };

  const handleCopySummary = async () => {
    const privacyUrl = buildDividendTaxShareUrl(shareOrigin, result);
    const clipboardText = buildDividendTaxShareText(result, privacyUrl, { includeUrl: true });
    const nativeText = buildDividendTaxShareText(result, privacyUrl, { includeUrl: false });
    try {
      const { shareTextOrCopy } = await import('../../lib/share/web-share.js');
      const outcome = await shareTextOrCopy({
        title: `배당소득세 건보료 실효 부담률 ${result.effectiveTotalBurdenPct.toFixed(1)}% | 라운드`,
        text: nativeText,
        url: privacyUrl,
        clipboardText,
        fallbackMethod: 'copy_text',
      });
      if (outcome === 'cancelled') return;
      if (outcome === 'failed') { copySummaryStatus.flash('error'); return; }
      copySummaryStatus.flash(outcome === 'native_share' ? 'shared' : 'copied');
      trackGa4Event('share', { method: outcome, content_type: 'tool_result', item_id: 'dividend-tax', has_challenge_link: true });
    } catch { copySummaryStatus.flash('error'); }
  };

  const handleCopyLink = async () => {
    const url = buildDividendTaxShareUrl(shareOrigin, result);
    try {
      const { shareTextOrCopy } = await import('../../lib/share/web-share.js');
      const outcome = await shareTextOrCopy({
        title: `배당소득세 건보료 계산기 | 라운드`,
        text: buildDividendTaxShareText(result, url, { includeUrl: false }),
        url,
        clipboardText: url,
        fallbackMethod: 'copy_link',
      });
      if (outcome === 'cancelled') return;
      if (outcome === 'failed') { copyLinkStatus.flash('error'); return; }
      copyLinkStatus.flash(outcome === 'native_share' ? 'shared' : 'copied');
      trackGa4Event('share', { method: outcome, content_type: 'tool_result', item_id: 'dividend-tax', has_challenge_link: true });
    } catch { copyLinkStatus.flash('error'); }
  };

  const gauge20mPct = Math.min(100, Math.round((result.totalFinancialIncomeKrw / FINANCIAL_INCOME_THRESHOLD_KRW) * 100));
  const nhisLimitKrw = result.nhisImpact.thresholdKrw;
  const nhisBarPct = nhisLimitKrw > 0 ? Math.min(100, Math.round((result.nhisImpact.countedTotalIncomeKrw / nhisLimitKrw) * 100)) : 0;

  return (
    <div data-testid="dividend-tax-calculator" className="space-y-5">
      {initialSharedSummary && (
        <div
          data-testid="tool-shared-benchmark-banner"
          className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-strong)] pb-3 text-xs text-[var(--ink-secondary)]"
        >
          <span className="break-keep">
            공유된 결과 ({NHIS_STATUS_LABELS[initialSharedSummary.nhisStatus]}) 실효 총부담률{' '}
            <strong className="font-mono-num text-[var(--ink-primary)]">{initialSharedSummary.effectiveTotalBurdenPct.toFixed(1)}%</strong>
          </span>
          <span className="font-mono-num font-semibold text-[var(--accent-ink)]">
            내 계산 {result.effectiveTotalBurdenPct.toFixed(1)}%
          </span>
        </div>
      )}
      {presetNoticeOpen && !initialSharedSummary && (
        <div
          data-testid="tool-preset-notice"
          role="status"
          className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5 text-xs text-[var(--ink-secondary)]"
        >
          <span>글에서 본 조건이 자동 입력됐습니다.</span>
          <button
            type="button"
            onClick={() => applyPreset(DEFAULT_PRESET.id)}
            className="cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current"
          >
            초기화
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start lg:gap-8">
        {/* Left: Input Workspace */}
        <div className="round-anchor-card min-w-0 space-y-5 p-4.5 sm:space-y-6 sm:p-6">
          {/* Quick Scenario Presets */}
          <div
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
                  aria-pressed={isSelected}
                  onClick={() => applyPreset(preset.id)}
                  className={`cursor-pointer truncate rounded-[4px] px-2 py-2 text-center text-xs transition-colors duration-150 ${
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
              <span className="text-xs font-semibold text-[var(--ink-secondary)] tabular-num">
                합계 {formatKrwKorean(result.totalFinancialIncomeKrw)}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              {(
                [
                  ['div-kr-input', 'input-kr-dividend', '국내 배당', '15.4%', krDivMan, setKrDivMan],
                  ['div-us-input', 'input-us-dividend', '미국 배당', '현지 15%', usDivMan, setUsDivMan],
                  ['div-int-input', 'input-interest', '예적금 이자', '15.4%', interestMan, setInterestMan],
                ] as const
              ).map(([id, testId, label, rate, val, setter]) => (
                <div key={id}>
                  <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-xs font-semibold text-[var(--ink-primary)]">
                    <span>{label}</span>
                    <span className="text-[11px] font-normal text-[var(--ink-muted)]">{rate}</span>
                  </label>
                  <div className="relative">
                    <input
                      id={id}
                      data-testid={testId}
                      type="text"
                      inputMode="numeric"
                      value={val === 0 ? '' : val.toLocaleString('ko-KR')}
                      placeholder="0"
                      onChange={(e) => {
                        recordFirstInteract('input');
                        setActivePreset(null);
                        setter(parseManInput(e.target.value));
                      }}
                      className={`${TOOL_NUMERIC_INPUT_CLASS} pr-11`}
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-[var(--ink-muted)]">
                      만 원
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 pt-1 text-xs">
              <span className="text-[var(--ink-secondary)]">
                국내 상장주식 일반 배당 (배당가산율 10% · 배당세액공제 적용)
              </span>
              <span className="relative inline-flex shrink-0 items-center">
                <input
                  type="checkbox"
                  checked={krGrossUp}
                  onChange={(e) => {
                    recordFirstInteract('strategy_toggle');
                    setActivePreset(null);
                    setKrGrossUp(e.target.checked);
                  }}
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
              <span className="text-xs text-[var(--ink-muted)] tabular-num">
                한계세율 {result.marginalNationalRatePct}% 구간
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {OTHER_INCOME_PRESETS.map((p) => {
                const targetMan = toMan(p.taxableBaseKrw);
                const isSelected = otherTaxableMan === targetMan;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      recordFirstInteract('salary_bracket');
                      setActivePreset(null);
                      setOtherTaxableMan(targetMan);
                    }}
                    className={`cursor-pointer rounded-[4px] border px-2.5 py-1.5 text-xs transition-colors duration-150 ${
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
                  data-testid="input-other-taxable"
                  type="text"
                  inputMode="numeric"
                  value={otherTaxableMan === 0 ? '' : otherTaxableMan.toLocaleString('ko-KR')}
                  placeholder="0"
                  onChange={(e) => {
                    recordFirstInteract('input');
                    setActivePreset(null);
                    setOtherTaxableMan(parseManInput(e.target.value));
                  }}
                  className={`${TOOL_NUMERIC_INPUT_CLASS} pr-11`}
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
                    aria-pressed={isSelected}
                    onClick={() => {
                      recordFirstInteract('mode_switch');
                      trackToolOptionSelect({
                        toolId: 'dividend-tax',
                        optionGroup: 'nhis_status',
                        optionValue: st,
                      });
                      setActivePreset(null);
                      setNhisStatus(st);
                    }}
                    className={`cursor-pointer rounded-[4px] px-2 py-2 text-center text-xs transition-colors duration-150 ${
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

            {/* Optional Advanced NHIS Conditions */}
            <div>
              <button
                type="button"
                aria-expanded={showAdvanced}
                onClick={() => {
                  recordFirstInteract('advanced_toggle');
                  setShowAdvanced((v) => !v);
                }}
                className="cursor-pointer text-xs font-semibold text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)]"
              >
                {showAdvanced ? '건보료 세부 조건 접기' : '공적연금·임대소득 · 고재산 피부양자 조건 입력'}
              </button>

              {showAdvanced && (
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
                        type="text"
                        inputMode="numeric"
                        value={
                          otherNonSalaryMan === 0 ? '' : otherNonSalaryMan.toLocaleString('ko-KR')
                        }
                        placeholder="0"
                        onChange={(e) => {
                          recordFirstInteract('input');
                          setActivePreset(null);
                          setOtherNonSalaryMan(parseManInput(e.target.value));
                        }}
                        className={`${TOOL_NUMERIC_INPUT_CLASS} pr-11`}
                      />
                      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-[var(--ink-muted)]">
                        만 원
                      </span>
                    </div>
                  </div>

                  {nhisStatus === 'dependent' && (
                    <label className="flex cursor-pointer items-center justify-between gap-3 text-xs">
                      <span className="text-[var(--ink-secondary)]">
                        재산세 과세표준 5억 4,000만 원 초과~9억 원 이하 (피부양자 소득 기준 1,000만 원 적용)
                      </span>
                      <span className="relative inline-flex shrink-0 items-center">
                        <input
                          type="checkbox"
                          data-testid="toggle-high-property-dependent"
                          checked={highPropertyDep}
                          onChange={(e) => {
                            recordFirstInteract('strategy_toggle');
                            setActivePreset(null);
                            setHighPropertyDep(e.target.checked);
                          }}
                          className="peer sr-only"
                        />
                        <ToolSwitchTrack compact={true} />
                      </span>
                    </label>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Live Result Summary */}
        <div
          data-testid="dividend-tax-result"
          aria-live="polite"
          className="round-anchor-card min-w-0 space-y-5 p-4.5 sm:space-y-6 sm:p-6"
        >
          {/* Headline Monthly Net */}
          <div className="border-b border-[var(--border-ink)] pb-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-[var(--ink-muted)]">
              <span>세금과 추가 건보료 제외 실수령액</span>
              <span className="tabular-num font-semibold text-[var(--ink-secondary)]">
                총 실효 부담 {result.effectiveTotalBurdenPct}%
              </span>
            </div>
            <div
              data-testid="result-monthly-net"
              className="mt-1.5 text-[26px] font-extrabold leading-[1.2] tracking-[-0.03em] text-[var(--ink-primary)] tabular-num sm:text-[30px]"
            >
              월 {formatKrwKorean(result.monthlyNetAfterAllKrw)}
            </div>
            <div className="mt-1 text-xs text-[var(--ink-secondary)] tabular-num">
              연간 세후 {formatKrwKorean(result.annualNetAfterAllKrw)} · 세금{' '}
              {formatKrwKorean(result.totalTaxKrw)} + 추가 건보료{' '}
              {formatKrwKorean(result.nhisImpact.annualTotalNhisKrw)}
            </div>
          </div>

          {/* Threshold Gauges: 20M Comprehensive + NHIS Limit */}
          <div className="space-y-3.5">
            <div>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--ink-primary)]">
                  금융소득종합과세 기준 (연 2,000만 원)
                </span>
                <span
                  data-testid="status-comprehensive"
                  className={`font-bold tabular-num ${
                    result.comprehensiveTaxTriggered
                      ? 'text-[var(--semantic-pressure)]'
                      : 'text-[var(--semantic-benefit)]'
                  }`}
                >
                  {result.comprehensiveTaxTriggered
                    ? `${formatKrwKorean(result.excessOver20mKrw)} 초과`
                    : `${formatKrwKorean(result.headroomTo20mKrw)} 여유`}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${gauge20mPct}%`,
                    backgroundColor: result.comprehensiveTaxTriggered
                      ? 'var(--semantic-pressure)'
                      : 'var(--semantic-benefit)',
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--ink-primary)]">
                  {nhisStatus === 'dependent'
                    ? `피부양자 유지 기준 (연 ${formatKrwKorean(nhisLimitKrw)})`
                    : nhisStatus === 'local'
                      ? `지역가입자 건보료 절벽 (연 ${formatKrwKorean(NHIS_FINANCIAL_CLIFF_KRW)})`
                      : `직장인 보수외 건보료 기준 (연 2,000만 원)`}
                </span>
                <span
                  data-testid="status-nhis"
                  className={`font-bold tabular-num ${
                    result.nhisImpact.losesDependentStatus || result.nhisImpact.annualTotalNhisKrw > 0
                      ? 'text-[var(--semantic-pressure)]'
                      : 'text-[var(--semantic-benefit)]'
                  }`}
                >
                  {result.nhisImpact.losesDependentStatus
                    ? '피부양자 탈락 위험'
                    : result.nhisImpact.annualTotalNhisKrw > 0
                      ? `연 +${formatKrwKorean(result.nhisImpact.annualTotalNhisKrw)}`
                      : `${formatKrwKorean(result.nhisImpact.headroomToThresholdKrw)} 여유`}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${nhisBarPct}%`,
                    backgroundColor:
                      result.nhisImpact.losesDependentStatus ||
                      result.nhisImpact.annualTotalNhisKrw > 0
                        ? 'var(--semantic-pressure)'
                        : 'var(--semantic-benefit)',
                  }}
                />
              </div>
              {result.nhisImpact.losesDependentStatus && (
                <p className="mt-1.5 break-keep text-[11.5px] leading-[1.55] text-[var(--semantic-pressure)]">
                  지역가입자 전환 시 소득분 건보료만 연 {formatKrwKorean(result.nhisImpact.annualTotalNhisKrw)}
                  (월 {formatKrwKorean(result.nhisImpact.monthlyTotalNhisKrw)}) 추정되며, 보유 주택·재산에 따른 재산보험료가 별도 추가됩니다.
                </p>
              )}
              {nhisStatus === 'local' && !result.nhisImpact.crossed10mCliff && result.totalFinancialIncomeKrw > 0 && (
                <p className="mt-1.5 break-keep text-[11.5px] leading-[1.55] text-[var(--ink-secondary)]">
                  연 1,000만 원 이하라 건보료 미반영 구간입니다. {formatKrwKorean(result.headroomTo10mCliffKrw)}을 더 넘기면 전체 금융소득에 8.13%가 한꺼번에 부과됩니다.
                </p>
              )}
            </div>
          </div>

          {/* Breakdown Table */}
          <div className="border-t border-[var(--border-hairline)] pt-4">
            <h3 className="text-xs font-bold text-[var(--ink-primary)]">항목별 세금과 건보료 분해</h3>
            <dl className="mt-2.5 divide-y divide-[var(--border-hairline)] text-xs tabular-num">
              <div className="flex items-baseline justify-between py-2">
                <dt className="text-[var(--ink-secondary)]">국내 원천징수 (15.4%)</dt>
                <dd className="font-semibold text-[var(--ink-primary)]">
                  {formatKrwKorean(result.domesticWithheldTotalKrw)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between py-2">
                <dt className="text-[var(--ink-secondary)]">미국 배당 현지 원천징수 (15%)</dt>
                <dd className="font-semibold text-[var(--ink-primary)]">
                  {formatKrwKorean(result.usWithheldTaxKrw)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between py-2">
                <dt className="text-[var(--ink-secondary)]">
                  5월 종합소득세 추가분
                  {result.usedComparisonRule === 'withholding_floor_calc2' && ' (비교과세)'}
                </dt>
                <dd
                  data-testid="result-additional-tax"
                  className={`font-bold ${
                    result.additionalTotalTaxKrw > 0
                      ? 'text-[var(--semantic-pressure)]'
                      : 'text-[var(--ink-primary)]'
                  }`}
                >
                  +{formatKrwKorean(result.additionalTotalTaxKrw)}
                </dd>
              </div>
              {result.comprehensiveTaxTriggered &&
                (result.dividendTaxCreditKrw > 0 || result.foreignTaxCreditKrw > 0) && (
                  <div className="flex items-baseline justify-between py-2 text-[11.5px] text-[var(--ink-muted)]">
                    <dt>적용된 세액공제 (배당 · 외국납부)</dt>
                    <dd>
                      -{formatKrwKorean(result.dividendTaxCreditKrw + result.foreignTaxCreditKrw)}
                    </dd>
                  </div>
                )}
              <div className="flex items-baseline justify-between py-2">
                <dt className="text-[var(--ink-secondary)]">
                  2026 추가 건보료 + 장기요양 ({NHIS_STATUS_LABELS[nhisStatus]})
                </dt>
                <dd
                  data-testid="result-additional-nhis"
                  className={`font-bold ${
                    result.nhisImpact.annualTotalNhisKrw > 0
                      ? 'text-[var(--semantic-pressure)]'
                      : 'text-[var(--ink-primary)]'
                  }`}
                >
                  +{formatKrwKorean(result.nhisImpact.annualTotalNhisKrw)}
                </dd>
              </div>
            </dl>
          </div>

          {/* 2026 High-Dividend Separate Taxation Comparison */}
          {result.highDividendComparison.applicable && (
            <div
              data-testid="high-dividend-comparison"
              className="border-t border-[var(--border-hairline)] pt-4 text-xs"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-bold text-[var(--ink-primary)]">
                  2026 고배당기업 분리과세 특례 비교
                </span>
                <span
                  className={`font-bold tabular-num ${
                    result.highDividendComparison.savingsVsComprehensiveKrw > 0
                      ? 'text-[var(--semantic-benefit)]'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {result.highDividendComparison.savingsVsComprehensiveKrw > 0
                    ? `특례 선택 시 연 ${formatKrwKorean(result.highDividendComparison.savingsVsComprehensiveKrw)} 절감`
                    : result.highDividendComparison.savingsVsComprehensiveKrw < 0
                      ? `일반 종합과세가 연 ${formatKrwKorean(Math.abs(result.highDividendComparison.savingsVsComprehensiveKrw))} 유리`
                      : '일반 종합과세와 동일'}
                </span>
              </div>
              <p className="mt-1 break-keep text-[11.5px] leading-[1.55] text-[var(--ink-muted)]">
                국내 배당 전액이 2026년 고배당 상장기업 요건을 충족할 때 기준입니다. 미국 배당과 일반 ETF는 특례 비대상입니다.
              </p>
            </div>
          )}

          {/* ISA Shelter Savings Comparison */}
          {result.isaEstimatedAnnualSavingsKrw > 0 && (
            <div className="border-t border-[var(--border-hairline)] pt-4 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-bold text-[var(--ink-primary)]">
                  중개형 ISA로 국내 이자·배당 이전 시
                </span>
                <span className="font-bold text-[var(--semantic-benefit)] tabular-num">
                  연 최대 {formatKrwKorean(result.isaEstimatedAnnualSavingsKrw)} 절감 추정
                </span>
              </div>
              <p className="mt-1 break-keep text-[11.5px] leading-[1.55] text-[var(--ink-secondary)]">
                ISA 수익은 2,000만 원 종합과세와 건보료 합산에서 제외됩니다.{' '}
                <a
                  href="/tools/tax-saving-accounts"
                  data-tool-next-from="dividend-tax"
                  data-tool-next-to="tax-saving-accounts"
                  className="font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current"
                >
                  연금저축 ISA 비교 계산기에서 확인
                </a>
              </p>
            </div>
          )}

          {/* Actions: Privacy-Safe Share Summary & Link */}
          <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="copy-dividend-summary"
                onClick={handleCopySummary}
                className="cursor-pointer rounded-[4px] bg-[var(--ink-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90"
              >
                {copySummaryStatus.status === 'shared'
                  ? '공유 완료'
                  : copySummaryStatus.status === 'copied'
                    ? '요약 복사됨'
                    : copySummaryStatus.status === 'error'
                      ? '복사 실패'
                      : '결과 공유하기'}
              </button>
              <button
                type="button"
                data-testid="copy-dividend-link"
                onClick={handleCopyLink}
                className="cursor-pointer rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--ink-primary)]"
              >
                {copyLinkStatus.status === 'shared'
                  ? '공유 완료'
                  : copyLinkStatus.status === 'copied'
                    ? '링크 복사됨'
                    : copyLinkStatus.status === 'error'
                      ? '복사 실패'
                      : '공유 링크 복사'}
              </button>
            </div>
            <p className="text-[11px] text-[var(--ink-muted)]">
              공유 링크와 요약에는 실제 배당금과 연봉 금액이 포함되지 않습니다.
            </p>
          </div>

          <p className="break-keep text-[11px] leading-[1.6] text-[var(--ink-muted)]">
            2026년 소득세법(배당가산율 10%)과 건강보험료율(7.19% · 장기요양 13.14%) 기준 참고용 추정치입니다. 실제 신고 시 지방소득세 정산 및 개별 소득·세액공제, 지역가입자 재산보험료에 따라 차이가 날 수 있습니다.
          </p>
        </div>
      </div>
    </div>
  );
}
