import { useMemo, useState } from 'react';
import { trackToolOptionSelect } from '../../lib/analytics-events.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import {
  buildProductiveIsaConditionUrl,
  buildProductiveIsaShareCardPayload,
  buildProductiveIsaSummary,
  calculateProductiveIsa,
  normalizeProductiveIsaInput,
  type ProductiveIsaInput,
} from '../../lib/tools/productive-isa.js';
import { ToolManField, ToolRangeField } from './Q1ToolFields.js';
import { ToolQuickShareBar } from './ToolQuickShareBar.js';
import {
  resolveShareOrigin,
  ToolPresetNotice,
  ToolSwitchTrack,
  useToolOutboundClickTracking,
  useToolShareLifecycle,
} from './ToolSharedUi.js';

interface ProductiveIsaCalculatorProps {
  initialInput?: Partial<ProductiveIsaInput> | null;
  shareUrl?: string;
  hasSharedParams?: boolean;
  suppressNotice?: boolean;
}

const DEFAULT_INPUT = normalizeProductiveIsaInput();

const PRESETS: ReadonlyArray<{ id: string; label: string; input: Partial<ProductiveIsaInput> }> = [
  {
    id: 'youth_dual',
    label: '청년 직장인 (연 2,400만)',
    input: { age: 30, salaryMan: 5_000, militaryYears: 0, finTaxSubject: false, annualBudgetMan: 2_400, usEtfSharePct: 50, dividendYieldPct: 4.5, years: 5 },
  },
  {
    id: 'worker_40s',
    label: '40대 일반 (연 3,200만)',
    input: { age: 42, salaryMan: 8_500, militaryYears: 0, finTaxSubject: false, annualBudgetMan: 3_200, usEtfSharePct: 60, dividendYieldPct: 4.5, years: 5 },
  },
  {
    id: 'us_heavy',
    label: '미국 ETF 80% 비중',
    input: { age: 35, salaryMan: 6_500, militaryYears: 2, finTaxSubject: false, annualBudgetMan: 2_500, usEtfSharePct: 80, dividendYieldPct: 4.0, years: 5 },
  },
];

export function ProductiveIsaCalculator({
  initialInput = null,
  shareUrl = 'https://roundfolio.net/tools/productive-isa',
  hasSharedParams = false,
  suppressNotice = false,
}: ProductiveIsaCalculatorProps = {}) {
  const resolved = useMemo(() => normalizeProductiveIsaInput(initialInput), [initialInput]);
  const [noticeOpen, setNoticeOpen] = useState<boolean>(Boolean(initialInput && !suppressNotice));
  const [age, setAge] = useState<number>(resolved.age);
  const [salaryMan, setSalaryMan] = useState<number>(resolved.salaryMan);
  const [militaryYears, setMilitaryYears] = useState<number>(resolved.militaryYears);
  const [finTaxSubject, setFinTaxSubject] = useState<boolean>(resolved.finTaxSubject);
  const [annualBudgetMan, setAnnualBudgetMan] = useState<number>(resolved.annualBudgetMan);
  const [usEtfSharePct, setUsEtfSharePct] = useState<number>(resolved.usEtfSharePct);
  const [dividendYieldPct, setDividendYieldPct] = useState<number>(resolved.dividendYieldPct);
  const [years, setYears] = useState<number>(resolved.years);

  const recordFirstInteract = useToolShareLifecycle({
    toolId: 'productive-isa',
    surface: 'productive_isa',
    sharedRefId: hasSharedParams ? 'shared_condition' : null,
  });
  useToolOutboundClickTracking('productive-isa');

  const result = useMemo(
    () =>
      calculateProductiveIsa({
        age,
        salaryMan,
        militaryYears,
        finTaxSubject,
        annualBudgetMan,
        usEtfSharePct,
        dividendYieldPct,
        years,
      }),
    [age, salaryMan, militaryYears, finTaxSubject, annualBudgetMan, usEtfSharePct, dividendYieldPct, years],
  );

  const shareOrigin = useMemo(() => resolveShareOrigin(shareUrl), [shareUrl]);
  const conditionUrl = useMemo(
    () => buildProductiveIsaConditionUrl(shareOrigin, result.input),
    [shareOrigin, result.input],
  );

  const applyInput = (next: Partial<ProductiveIsaInput>) => {
    const norm = normalizeProductiveIsaInput(next);
    setAge(norm.age);
    setSalaryMan(norm.salaryMan);
    setMilitaryYears(norm.militaryYears);
    setFinTaxSubject(norm.finTaxSubject);
    setAnnualBudgetMan(norm.annualBudgetMan);
    setUsEtfSharePct(norm.usEtfSharePct);
    setDividendYieldPct(norm.dividendYieldPct);
    setYears(norm.years);
  };

  return (
    <div
      data-testid="productive-isa-calculator"
      data-q1-tool-root="productive-isa"
      data-q1-surface="productive_isa"
      data-q1-has-shared={hasSharedParams ? '1' : '0'}
      className="space-y-5"
    >
      <div data-q1-sync="preset-notice">
        {noticeOpen && (
          <ToolPresetNotice
            onReset={() => {
              setNoticeOpen(false);
              applyInput(DEFAULT_INPUT);
            }}
            resetHref="/tools/productive-isa"
            label={hasSharedParams ? '공유된 조건이 자동 입력됐습니다.' : '선택한 조건이 자동 입력됐습니다.'}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start lg:gap-8">
        <form
          method="GET"
          action="/tools/productive-isa"
          data-q1-form="1"
          onSubmit={(e) => e.preventDefault()}
          aria-label="2027 생산적금융 ISA 가입 자격 및 배분 조건"
          className="round-anchor-card min-w-0 space-y-5 p-4.5 sm:space-y-6 sm:p-6"
        >
          <div role="group" aria-label="대표 시나리오 프리셋" className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            {PRESETS.map((p) => {
              const norm = normalizeProductiveIsaInput(p.input);
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`pisa-preset-${p.id}`}
                  data-q1-set={JSON.stringify({
                    age: String(norm.age),
                    salary: String(norm.salaryMan),
                    military: String(norm.militaryYears),
                    fin_tax: norm.finTaxSubject ? '1' : '0',
                    annual: String(norm.annualBudgetMan),
                    us_pct: String(norm.usEtfSharePct),
                    yield: String(norm.dividendYieldPct),
                    years: String(norm.years),
                  })}
                  data-q1-trigger="preset"
                  data-q1-track-group="preset"
                  data-q1-track-value={p.id}
                  onClick={() => {
                    recordFirstInteract('preset');
                    trackToolOptionSelect({ toolId: 'productive-isa', optionGroup: 'preset', optionValue: p.id });
                    setNoticeOpen(false);
                    applyInput(p.input);
                  }}
                  className="cursor-pointer rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--accent-border)] hover:text-[var(--accent-ink)]"
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <fieldset className="space-y-3.5 border-t border-[var(--border-hairline)] pt-4">
            <legend className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">가입 자격 조건</legend>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <ToolManField id="pisa-age" name="age" testId="pisa-age-input" label="만 나이" value={age} unit="세" minVal={15} maxVal={80} allowBlankZero={false} onChange={(v) => { recordFirstInteract('input'); setAge(v); }} />
              <ToolManField id="pisa-military" name="military" testId="pisa-military-input" label="병역 차감 (최대 6년)" value={militaryYears} unit="년" maxVal={6} allowBlankZero={false} onChange={(v) => { recordFirstInteract('input'); setMilitaryYears(v); }} />
              <ToolManField id="pisa-salary" name="salary" testId="pisa-salary-input" label="총급여 (연)" value={salaryMan} maxVal={30_000} onChange={(v) => { recordFirstInteract('input'); setSalaryMan(v); }} />
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 pt-1 text-xs">
              <span className="text-[var(--ink-secondary)]">
                직전 3개년 중 금융소득종합과세 대상 (연 이자·배당 2,000만 초과)
              </span>
              <span className="relative inline-flex shrink-0 items-center">
                <input
                  type="checkbox"
                  name="fin_tax"
                  value="1"
                  data-testid="pisa-fintax-toggle"
                  data-q1-trigger="strategy_toggle"
                  checked={finTaxSubject}
                  onChange={(e) => {
                    recordFirstInteract('strategy_toggle');
                    setFinTaxSubject(e.target.checked);
                  }}
                  className="peer sr-only"
                />
                <ToolSwitchTrack compact={true} />
              </span>
            </label>
          </fieldset>

          <fieldset className="space-y-4 border-t border-[var(--border-hairline)] pt-5">
            <legend className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">자금 배분 및 수익 가정</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ToolRangeField id="pisa-annual" name="annual" labelTemplate="연 {val}만 원" testId="pisa-annual-slider" label="연간 투자 예산" valueLabel={`연 ${annualBudgetMan.toLocaleString('ko-KR')}만 원`} min={200} max={5000} step={100} value={Math.min(5000, Math.max(200, annualBudgetMan))} accentValue={true} onChange={(v) => { recordFirstInteract('slider'); setAnnualBudgetMan(v); }} />
              <ToolRangeField id="pisa-uspct" name="us_pct" labelTemplate="미국 {val}% · 국내 {inv100}%" testId="pisa-uspct-slider" label="미국 ETF 목표 비중" valueLabel={`미국 ${usEtfSharePct}% · 국내 ${100 - usEtfSharePct}%`} min={0} max={100} step={5} value={usEtfSharePct} onChange={(v) => { recordFirstInteract('slider'); setUsEtfSharePct(v); }} />
              <ToolRangeField id="pisa-yield" name="yield" labelTemplate="연 {val1}%" testId="pisa-yield-slider" label="국내 배당·분배율 가정" valueLabel={`연 ${dividendYieldPct.toFixed(1)}%`} min={1} max={8} step={0.5} value={dividendYieldPct} onChange={(v) => { recordFirstInteract('slider'); setDividendYieldPct(v); }} />
              <ToolRangeField id="pisa-years" name="years" labelTemplate="{val}년" testId="pisa-years-slider" label="투자 기간" valueLabel={`${years}년`} min={3} max={15} step={1} value={years} onChange={(v) => { recordFirstInteract('slider'); setYears(v); }} />
            </div>
          </fieldset>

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

        <aside
          data-testid="productive-isa-result"
          data-q1-sync="result-aside"
          aria-live="polite"
          className="round-anchor-card min-w-0 space-y-5 p-4.5 sm:space-y-6 sm:p-6"
        >
          <div className="border-b border-[var(--border-ink)] pb-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span
                data-testid="pisa-tier-label"
                className={`font-bold ${result.eligibility.eligibleForProductiveIsa ? 'text-[var(--semantic-benefit)]' : 'text-[var(--semantic-pressure)]'}`}
              >
                {result.eligibility.tierLabel}
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">기존 ISA {result.eligibility.existingIsaTypeLabel}</span>
            </div>
            <div data-testid="pisa-advantage-value" className="mt-1.5 break-keep text-[22px] font-extrabold leading-[1.25] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[24px]">
              {result.eligibility.eligibleForProductiveIsa
                ? `기존 ISA 단독 대비 +${formatKrwKorean(Math.max(0, result.advantageVsSingleIsaKrw))}`
                : '생산적금융 ISA 가입 제한'}
            </div>
            <p className="mt-1.5 break-keep text-xs leading-[1.6] text-[var(--ink-secondary)]">{result.eligibility.reason}</p>
          </div>

          <div className="space-y-2.5 border-b border-[var(--border-hairline)] pb-4 text-xs">
            <h2 className="font-bold text-[var(--ink-primary)]">연간 2계좌 최적 배분</h2>
            <dl className="grid grid-cols-3 gap-2 text-center">
              {(
                [
                  ['기존 중개형 ISA', result.allocation.annualToExistingIsaKrw, 'text-[var(--ink-primary)]'],
                  ['생산적금융 ISA', result.allocation.annualToProductiveIsaKrw, 'text-[var(--accent-ink)]'],
                  ['일반 계좌 초과분', result.allocation.annualToGeneralKrw, 'text-[var(--ink-secondary)]'],
                ] as const
              ).map(([label, amount, cls]) => (
                <div key={label} className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-2.5">
                  <dt className="text-[11px] text-[var(--ink-muted)]">{label}</dt>
                  <dd className={`font-mono-num mt-1 font-bold ${cls}`}>{formatKrwKorean(amount)}</dd>
                </div>
              ))}
            </dl>
            {result.eligibility.tier === 'youth' && (
              <p className="text-[11.5px] text-[var(--ink-secondary)]">
                청년형 소득공제 적용: 연 <strong className="font-mono-num text-[var(--ink-primary)]">{formatKrwKorean(result.annualYouthDeductionBaseKrw)}</strong> 공제 × 추정 한계세율{' '}
                <span className="font-mono-num">{result.eligibility.marginalRateWithLocalPct}%</span> = 연{' '}
                <strong className="font-mono-num text-[var(--semantic-benefit)]">{formatKrwKorean(result.annualYouthTaxSavingKrw)}</strong> 절세
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-[var(--ink-primary)]">{years}년 운용 방식별 세후 실수령액 비교</h3>
            <div tabIndex={0} role="region" aria-label="ISA 운용 방식별 세후 비교표" className="overflow-x-auto border-y border-[var(--border-hairline)]">
              <table className="w-full min-w-[340px] border-collapse text-xs">
                <caption className="sr-only">2계좌 투트랙, 기존 중개형 ISA 단독, 일반 과세 계좌의 {years}년 세후 비교</caption>
                <thead>
                  <tr className="border-b border-[var(--border-strong)] text-left text-[11px] font-semibold text-[var(--ink-muted)]">
                    <th scope="col" className="py-2 pr-2">운용 방식</th>
                    <th scope="col" className="px-2 py-2 text-right">세금</th>
                    <th scope="col" className="px-2 py-2 text-right">세후 실수령</th>
                    <th scope="col" className="py-2 pl-2 text-right">일반 대비</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {result.orderedScenarios.map((sc) => (
                    <tr key={sc.code}>
                      <th scope="row" className="py-2.5 pr-2 text-left font-semibold text-[var(--ink-primary)]">{sc.label}</th>
                      <td className="font-mono-num px-2 py-2.5 text-right text-[var(--ink-secondary)]">{formatKrwKorean(sc.totalTaxPaidKrw)}</td>
                      <td className="font-mono-num px-2 py-2.5 text-right font-bold text-[var(--ink-primary)]">{formatKrwKorean(sc.netAfterTaxKrw)}</td>
                      <td className={`font-mono-num py-2.5 pl-2 text-right font-bold ${sc.vsGeneralKrw > 0 ? 'text-[var(--semantic-benefit)]' : 'text-[var(--ink-muted)]'}`}>
                        {sc.vsGeneralKrw > 0 ? `+${formatKrwKorean(sc.vsGeneralKrw)}` : '기준'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {result.caveats.length > 0 && (
            <ul className="space-y-1 text-[11.5px] leading-[1.55] text-[var(--ink-secondary)]">
              {result.caveats.map((note) => (
                <li key={note} className="break-keep">• {note}</li>
              ))}
            </ul>
          )}

          <ToolQuickShareBar
            toolId="productive-isa"
            conditionUrl={conditionUrl}
            summaryText={buildProductiveIsaSummary(result, conditionUrl)}
            summaryTitle={`${result.eligibility.tierLabel} 2계좌 배분 비교 | 라운드`}
            cardPayload={buildProductiveIsaShareCardPayload(result, conditionUrl)}
            pngFilename={`round-productive-isa-${result.eligibility.tier}.png`}
            strategyCode={result.eligibility.tier}
          />

          <p className="break-keep text-[11px] leading-[1.6] text-[var(--ink-muted)]">
            {result.source} 기준 참고용 추정치이며 매매 권유가 아닙니다.
          </p>
        </aside>
      </div>
    </div>
  );
}
