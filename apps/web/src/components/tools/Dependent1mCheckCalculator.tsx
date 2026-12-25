import { useMemo, useState } from 'react';
import { trackToolOptionSelect } from '../../lib/analytics-events.js';
import {
  buildDependent1mCheckConditionUrl,
  buildDependent1mCheckShareCardPayload,
  buildDependent1mCheckSummary,
  calculateDependent1mCheck,
  DEPENDENT_RELATION_LABELS,
  MARGINAL_TAX_RATE_OPTIONS,
  normalizeDependent1mCheckInput,
  type Dependent1mCheckInput,
  type DependentRelation,
} from '../../lib/tools/dependent-1m-check.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import { DEPENDENT_INCOME_LIMIT_KRW } from '../../lib/tools/us-stock-tax.js';
import { ToolManField, ToolSegButtons } from './Q1ToolFields.js';
import { ToolQuickShareBar } from './ToolQuickShareBar.js';
import {
  resolveShareOrigin,
  ToolPresetNotice,
  useToolOutboundClickTracking,
  useToolShareLifecycle,
} from './ToolSharedUi.js';

interface Dependent1mCheckCalculatorProps {
  initialInput?: Partial<Dependent1mCheckInput> | null;
  shareUrl?: string;
  hasSharedParams?: boolean;
  suppressNotice?: boolean;
}

const DEFAULT_INPUT = normalizeDependent1mCheckInput();

const PRESETS: ReadonlyArray<{ id: string; label: string; input: Partial<Dependent1mCheckInput> }> = [
  {
    id: 'child_180m_trap',
    label: '자녀 수익 180만 함정',
    input: { relation: 'child', childCount: 1, gainMan: 180, lossMan: 0, dividendMan: 0, otherIncomeMan: 0, marginalRatePct: 26.4, medicalMan: 100, tuitionMan: 0 },
  },
  {
    id: 'spouse_div_safe',
    label: '배우자 배당 800만 안전',
    input: { relation: 'spouse', childCount: 1, gainMan: 80, lossMan: 0, dividendMan: 800, otherIncomeMan: 0, marginalRatePct: 26.4, medicalMan: 150, tuitionMan: 0 },
  },
  {
    id: 'uni_child_tuition',
    label: '대학생 자녀 등록금 예외',
    input: { relation: 'child', childCount: 2, gainMan: 240, lossMan: 0, dividendMan: 0, otherIncomeMan: 0, marginalRatePct: 38.5, medicalMan: 80, tuitionMan: 700 },
  },
];

const RELATION_OPTIONS: ReadonlyArray<{ value: DependentRelation; label: string }> = [
  { value: 'child', label: DEPENDENT_RELATION_LABELS.child },
  { value: 'spouse', label: DEPENDENT_RELATION_LABELS.spouse },
  { value: 'parent', label: DEPENDENT_RELATION_LABELS.parent },
];

export function Dependent1mCheckCalculator({
  initialInput = null,
  shareUrl = 'https://roundfolio.net/tools/dependent-1m-check',
  hasSharedParams = false,
  suppressNotice = false,
}: Dependent1mCheckCalculatorProps = {}) {
  const resolved = useMemo(() => normalizeDependent1mCheckInput(initialInput), [initialInput]);
  const [noticeOpen, setNoticeOpen] = useState<boolean>(Boolean(initialInput && !suppressNotice));
  const [relation, setRelation] = useState<DependentRelation>(resolved.relation);
  const [childCount, setChildCount] = useState<number>(resolved.childCount);
  const [gainMan, setGainMan] = useState<number>(resolved.gainMan);
  const [lossMan, setLossMan] = useState<number>(resolved.lossMan);
  const [dividendMan, setDividendMan] = useState<number>(resolved.dividendMan);
  const [otherIncomeMan, setOtherIncomeMan] = useState<number>(resolved.otherIncomeMan);
  const [marginalRatePct, setMarginalRatePct] = useState<number>(resolved.marginalRatePct);
  const [medicalMan, setMedicalMan] = useState<number>(resolved.medicalMan);
  const [tuitionMan, setTuitionMan] = useState<number>(resolved.tuitionMan);

  const recordFirstInteract = useToolShareLifecycle({
    toolId: 'dependent-1m-check',
    surface: 'dependent_1m_check',
    sharedRefId: hasSharedParams ? 'shared_condition' : null,
  });
  useToolOutboundClickTracking('dependent-1m-check');

  const result = useMemo(
    () =>
      calculateDependent1mCheck({
        relation,
        childCount,
        gainMan,
        lossMan,
        dividendMan,
        otherIncomeMan,
        marginalRatePct,
        medicalMan,
        tuitionMan,
      }),
    [relation, childCount, gainMan, lossMan, dividendMan, otherIncomeMan, marginalRatePct, medicalMan, tuitionMan],
  );

  const shareOrigin = useMemo(() => resolveShareOrigin(shareUrl), [shareUrl]);
  const conditionUrl = useMemo(
    () => buildDependent1mCheckConditionUrl(shareOrigin, result.input),
    [shareOrigin, result.input],
  );

  const applyInput = (next: Partial<Dependent1mCheckInput>) => {
    const norm = normalizeDependent1mCheckInput(next);
    setRelation(norm.relation);
    setChildCount(norm.childCount);
    setGainMan(norm.gainMan);
    setLossMan(norm.lossMan);
    setDividendMan(norm.dividendMan);
    setOtherIncomeMan(norm.otherIncomeMan);
    setMarginalRatePct(norm.marginalRatePct);
    setMedicalMan(norm.medicalMan);
    setTuitionMan(norm.tuitionMan);
  };

  const gaugePct = Math.min(100, Math.round((result.countedTotalIncomeKrw / DEPENDENT_INCOME_LIMIT_KRW) * 100));

  return (
    <div
      data-testid="dependent-1m-check-calculator"
      data-q1-tool-root="dependent-1m-check"
      data-q1-surface="dependent_1m_check"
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
            resetHref="/tools/dependent-1m-check"
            label={hasSharedParams ? '공유된 조건이 자동 입력됐습니다.' : '선택한 조건이 자동 입력됐습니다.'}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start lg:gap-8">
        <form
          method="GET"
          action="/tools/dependent-1m-check"
          data-q1-form="1"
          onSubmit={(e) => e.preventDefault()}
          aria-label="연말정산 부양가족 100만 원 소득 판정 입력"
          className="round-anchor-card min-w-0 space-y-5 p-4.5 sm:space-y-6 sm:p-6"
        >
          <input type="hidden" name="rel" value={relation} />

          <div role="group" aria-label="대표 판정 시나리오" className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            {PRESETS.map((p) => {
              const norm = normalizeDependent1mCheckInput(p.input);
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`dep-preset-${p.id}`}
                  data-q1-set={JSON.stringify({
                    rel: norm.relation,
                    child_count: String(norm.childCount),
                    gain: String(norm.gainMan),
                    loss: String(norm.lossMan),
                    div: String(norm.dividendMan),
                    other: String(norm.otherIncomeMan),
                    bracket: String(norm.marginalRatePct),
                    medical: String(norm.medicalMan),
                    tuition: String(norm.tuitionMan),
                  })}
                  data-q1-trigger="preset"
                  data-q1-track-group="preset"
                  data-q1-track-value={p.id}
                  onClick={() => {
                    recordFirstInteract('preset');
                    trackToolOptionSelect({ toolId: 'dependent-1m-check', optionGroup: 'preset', optionValue: p.id });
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

          <fieldset className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
            <legend className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">부양가족 관계와 본인 세율</legend>
            <div data-q1-sync="dep-rel-seg">
              <ToolSegButtons
                options={RELATION_OPTIONS}
                value={relation}
                testIdPrefix="dep-rel-"
                optionAttrs={(opt) => ({
                  'data-q1-set': JSON.stringify({ rel: opt.value }),
                  'data-q1-trigger': 'mode_switch',
                })}
                onSelect={(next) => {
                  recordFirstInteract('mode_switch');
                  setRelation(next);
                }}
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div
                data-q1-show-when-field="rel"
                data-q1-show-when-value="child"
                className={relation === 'child' ? '' : 'hidden'}
              >
                <label htmlFor="dep-child-count" className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]">
                  공제 대상 자녀 수 (만 8~20세)
                </label>
                <select
                  id="dep-child-count"
                  name="child_count"
                  data-testid="dep-child-count"
                  value={childCount}
                  onChange={(e) => {
                    recordFirstInteract('input');
                    setChildCount(Number(e.target.value));
                  }}
                  className="w-full rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-sm font-semibold text-[var(--ink-primary)]"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>{n}명</option>
                  ))}
                </select>
              </div>

              <div
                data-q1-span-when-not-field="rel"
                data-q1-span-when-not-value="child"
                className={relation === 'child' ? '' : 'sm:col-span-2'}
              >
                <label htmlFor="dep-bracket" className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]">
                  본인 한계세율 (지방소득세 포함)
                </label>
                <select
                  id="dep-bracket"
                  name="bracket"
                  data-testid="dep-bracket-select"
                  data-q1-trigger="salary_bracket"
                  value={marginalRatePct}
                  onChange={(e) => {
                    recordFirstInteract('salary_bracket');
                    setMarginalRatePct(Number(e.target.value));
                  }}
                  className="w-full rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-sm font-semibold text-[var(--ink-primary)]"
                >
                  {MARGINAL_TAX_RATE_OPTIONS.map((opt) => (
                    <option key={opt.ratePct} value={opt.ratePct}>
                      {opt.label} ({opt.baseRangeLabel})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
            <legend className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">부양가족 연간 소득 (결제일 기준)</legend>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <ToolManField id="dep-gain" name="gain" testId="dep-gain-input" label="해외주식 양도차익" value={gainMan} maxVal={50_000} onChange={(v) => { recordFirstInteract('input'); setGainMan(v); }} />
              <ToolManField id="dep-loss" name="loss" testId="dep-loss-input" label="해외주식 양도손실" value={lossMan} maxVal={50_000} onChange={(v) => { recordFirstInteract('input'); setLossMan(v); }} />
              <ToolManField id="dep-div" name="div" testId="dep-div-input" label="이자·배당 금융소득" value={dividendMan} maxVal={20_000} onChange={(v) => { recordFirstInteract('input'); setDividendMan(v); }} />
              <ToolManField id="dep-other" name="other" testId="dep-other-input" label="기타 종합소득금액" value={otherIncomeMan} maxVal={20_000} onChange={(v) => { recordFirstInteract('input'); setOtherIncomeMan(v); }} />
            </div>
            <p className="text-[11px] text-[var(--ink-muted)]">
              이자·배당 합계 2,000만 원 이하는 분리과세 종결로 100만 원 판정에서 자동 제외됩니다.
            </p>
          </fieldset>

          <fieldset className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
            <legend className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">탈락 시에도 남는 예외 공제 (선택)</legend>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <ToolManField id="dep-medical" name="medical" testId="dep-medical-input" label="해당 가족 의료비 지출" value={medicalMan} maxVal={10_000} onChange={(v) => { recordFirstInteract('input'); setMedicalMan(v); }} />
              <ToolManField id="dep-tuition" name="tuition" testId="dep-tuition-input" label="대학생 등록금 (연 900만 한도)" value={tuitionMan} maxVal={5_000} onChange={(v) => { recordFirstInteract('input'); setTuitionMan(v); }} />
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
          data-testid="dependent-1m-check-result"
          data-q1-sync="result-aside"
          aria-live="polite"
          className="round-anchor-card min-w-0 space-y-5 p-4.5 sm:space-y-6 sm:p-6"
        >
          <div className="border-b border-[var(--border-ink)] pb-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span className="text-[var(--ink-muted)]">부양가족 연간 소득금액 (100만 기준)</span>
              <span className="font-mono-num font-bold text-[var(--ink-primary)]">{formatKrwKorean(result.countedTotalIncomeKrw)}</span>
            </div>
            <div
              data-testid="dep-verdict-headline"
              className={`mt-1.5 break-keep text-[21px] font-extrabold leading-[1.28] tracking-[-0.025em] sm:text-[23px] ${
                result.isDisqualified ? 'text-[var(--semantic-pressure)]' : 'text-[var(--semantic-benefit)]'
              }`}
            >
              {result.verdictHeadline}
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${gaugePct}%`,
                  backgroundColor: result.isDisqualified ? 'var(--semantic-pressure)' : 'var(--semantic-benefit)',
                }}
              />
            </div>
            <p className="mt-2 break-keep text-xs leading-[1.6] text-[var(--ink-secondary)]">{result.actionSummary}</p>
          </div>

          {result.isDisqualified && (
            <div className="space-y-2.5 border-b border-[var(--border-hairline)] pb-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">연말정산 확정 세부담 증가</div>
                  <div data-testid="dep-confirmed-loss" className="font-mono-num mt-0.5 text-[18px] font-extrabold text-[var(--semantic-pressure)]">
                    +{formatKrwKorean(result.totalConfirmedYearEndLossKrw)}
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    기본공제 {formatKrwKorean(result.lostBasicDeductionTaxKrw)}
                    {result.lostChildCreditKrw > 0 ? ` + 자녀 ${formatKrwKorean(result.lostChildCreditKrw)}` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-[var(--ink-muted)]">100만~250만 양도세 절세</div>
                  <div className="font-mono-num mt-0.5 text-[18px] font-extrabold text-[var(--ink-primary)]">
                    {formatKrwKorean(result.cgtSavedOver1mBandKrw)}
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    가구 순영향{' '}
                    <span className="font-mono-num font-semibold">
                      {result.netHouseholdImpactKrw >= 0
                        ? `+${formatKrwKorean(result.netHouseholdImpactKrw)}`
                        : `-${formatKrwKorean(Math.abs(result.netHouseholdImpactKrw))}`}
                    </span>
                  </div>
                </div>
              </div>

              {result.canFixWithTlh && result.additionalTlhNeededKrw !== null && (
                <div data-testid="dep-tlh-recovery" className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    추가 손익통산 필요액:{' '}
                    <strong className="font-mono-num text-[var(--accent-ink)]">{formatKrwKorean(result.additionalTlhNeededKrw)}</strong>
                  </span>
                  <a
                    href="/tools/us-stock-tax?mode=reverse&limit=dependent_100m"
                    data-tool-next-from="dependent-1m-check"
                    data-tool-next-to="us-stock-tax"
                    className="font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current"
                  >
                    100만 맞춤 매도 주수 계산
                  </a>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2.5">
            <h2 className="text-xs font-bold text-[var(--ink-primary)]">연말정산 공제 항목별 유지와 탈락 판정</h2>
            <div tabIndex={0} role="region" aria-label="연말정산 공제 항목별 판정표" className="overflow-x-auto border-y border-[var(--border-hairline)]">
              <table className="w-full min-w-[320px] border-collapse text-xs">
                <caption className="sr-only">부양가족 100만 원 판정에 따른 공제 항목별 탈락 여부와 예외 기준</caption>
                <thead>
                  <tr className="border-b border-[var(--border-strong)] text-left text-[11px] font-semibold text-[var(--ink-muted)]">
                    <th scope="col" className="py-2 pr-2">공제 항목</th>
                    <th scope="col" className="px-2 py-2">판정</th>
                    <th scope="col" className="py-2 pl-2">세부 기준</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {result.deductionItems.map((item) => (
                    <tr key={item.id}>
                      <th scope="row" className="py-2.5 pr-2 text-left font-semibold text-[var(--ink-primary)]">{item.label}</th>
                      <td className="px-2 py-2.5 whitespace-nowrap font-bold">
                        <span className={item.status === 'lost' ? 'text-[var(--semantic-pressure)]' : 'text-[var(--semantic-benefit)]'}>
                          {item.status === 'lost' ? '탈락' : item.status === 'survives' ? '예외 유지' : '유지'}
                        </span>
                      </td>
                      <td className="break-keep py-2.5 pl-2 text-[11.5px] leading-[1.5] text-[var(--ink-secondary)]">{item.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ToolQuickShareBar
            toolId="dependent-1m-check"
            conditionUrl={conditionUrl}
            summaryText={buildDependent1mCheckSummary(result, conditionUrl)}
            summaryTitle={`${result.verdictHeadline} | 라운드`}
            cardPayload={buildDependent1mCheckShareCardPayload(result, conditionUrl)}
            pngFilename={`round-dependent-1m-${result.input.relation}-${result.isDisqualified ? 'out' : 'ok'}.png`}
            strategyCode={`${result.input.relation}_${result.isDisqualified ? 'disqualified' : 'eligible'}`}
          />

          <p className="break-keep text-[11px] leading-[1.6] text-[var(--ink-muted)]">
            {result.source} 기준 참고용 지표이며 개별 공제 요건은 국세청 홈택스 간소화 자료로 최종 확인하세요.
          </p>
        </aside>
      </div>
    </div>
  );
}
