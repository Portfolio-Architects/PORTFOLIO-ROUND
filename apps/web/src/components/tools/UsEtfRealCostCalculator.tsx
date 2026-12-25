import { useMemo, useState } from 'react';
import { trackToolOptionSelect } from '../../lib/analytics-events.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import { SALARY_BRACKET_RULES, type SalaryBracket } from '../../lib/tools/tax-saving-accounts.js';
import {
  buildUsEtfRealCostConditionUrl,
  buildUsEtfRealCostShareCardPayload,
  buildUsEtfRealCostSummary,
  calculateUsEtfRealCost,
  normalizeUsEtfRealCostInput,
  US_ETF_INDEX_LIST,
  US_ETF_INDEX_SPECS,
  type UsEtfIndexId,
  type UsEtfProviderId,
  type UsEtfRealCostInput,
} from '../../lib/tools/us-etf-real-cost.js';
import { ToolManField, ToolRangeField, ToolSegButtons } from './Q1ToolFields.js';
import { ToolQuickShareBar } from './ToolQuickShareBar.js';
import {
  resolveShareOrigin,
  ToolPresetNotice,
  useToolOutboundClickTracking,
  useToolShareLifecycle,
} from './ToolSharedUi.js';

interface UsEtfRealCostCalculatorProps {
  initialInput?: Partial<UsEtfRealCostInput> | null;
  shareUrl?: string;
  hasSharedParams?: boolean;
  suppressNotice?: boolean;
}

const DEFAULT_INPUT = normalizeUsEtfRealCostInput();
const INDEX_OPTIONS = US_ETF_INDEX_LIST.map((s) => ({ value: s.id, label: s.shortLabel }));
const SALARY_OPTIONS: ReadonlyArray<{ value: SalaryBracket; label: string }> = [
  { value: 'under_50m', label: SALARY_BRACKET_RULES.under_50m.shortLabel },
  { value: 'band_50m_55m', label: SALARY_BRACKET_RULES.band_50m_55m.shortLabel },
  { value: 'over_55m', label: SALARY_BRACKET_RULES.over_55m.shortLabel },
];

export function UsEtfRealCostCalculator({
  initialInput = null,
  shareUrl = 'https://roundfolio.net/tools/us-etf-real-cost',
  hasSharedParams = false,
  suppressNotice = false,
}: UsEtfRealCostCalculatorProps = {}) {
  const resolved = useMemo(() => normalizeUsEtfRealCostInput(initialInput), [initialInput]);
  const [noticeOpen, setNoticeOpen] = useState<boolean>(Boolean(initialInput && !suppressNotice));
  const [indexId, setIndexId] = useState<UsEtfIndexId>(resolved.indexId);
  const [providerId, setProviderId] = useState<UsEtfProviderId>(resolved.providerId);
  const [salaryBracket, setSalaryBracket] = useState<SalaryBracket>(resolved.salaryBracket);
  const [monthlyMan, setMonthlyMan] = useState<number>(resolved.monthlyMan);
  const [horizonYears, setHorizonYears] = useState<number>(resolved.horizonYears);

  const recordFirstInteract = useToolShareLifecycle({
    toolId: 'us-etf-real-cost',
    surface: 'us_etf_real_cost',
    sharedRefId: hasSharedParams ? 'shared_condition' : null,
  });
  useToolOutboundClickTracking('us-etf-real-cost');

  const result = useMemo(
    () =>
      calculateUsEtfRealCost({
        indexId,
        providerId,
        salaryBracket,
        monthlyMan,
        horizonYears,
      }),
    [indexId, providerId, salaryBracket, monthlyMan, horizonYears],
  );

  const shareOrigin = useMemo(() => resolveShareOrigin(shareUrl), [shareUrl]);
  const conditionUrl = useMemo(
    () => buildUsEtfRealCostConditionUrl(shareOrigin, result.input),
    [shareOrigin, result.input],
  );

  const handleReset = () => {
    setNoticeOpen(false);
    setIndexId(DEFAULT_INPUT.indexId);
    setProviderId(DEFAULT_INPUT.providerId);
    setSalaryBracket(DEFAULT_INPUT.salaryBracket);
    setMonthlyMan(DEFAULT_INPUT.monthlyMan);
    setHorizonYears(DEFAULT_INPUT.horizonYears);
  };

  return (
    <div
      data-testid="us-etf-real-cost-calculator"
      data-q1-tool-root="us-etf-real-cost"
      data-q1-surface="us_etf_real_cost"
      data-q1-has-shared={hasSharedParams ? '1' : '0'}
      className="space-y-5"
    >
      <div data-q1-sync="preset-notice">
        {noticeOpen && (
          <ToolPresetNotice
            onReset={handleReset}
            resetHref="/tools/us-etf-real-cost"
            label={hasSharedParams ? '공유된 조건이 자동 입력됐습니다.' : '선택한 조건이 자동 입력됐습니다.'}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:items-start lg:gap-8">
        <form
          method="GET"
          action="/tools/us-etf-real-cost"
          data-q1-form="1"
          onSubmit={(e) => e.preventDefault()}
          aria-label="국내상장 미국 ETF 실부담비용 입력 조건"
          className="round-anchor-card min-w-0 space-y-5 p-4.5 sm:space-y-6 sm:p-6"
        >
          <input type="hidden" name="index" value={indexId} />
          <input type="hidden" name="provider" value={providerId} />
          <input type="hidden" name="bracket" value={salaryBracket} />

          <fieldset className="space-y-2.5">
            <legend className="text-xs font-bold text-[var(--ink-primary)]">
              비교할 미국 대표 지수
            </legend>
            <div data-q1-sync="etf-index-seg">
              <ToolSegButtons
                options={INDEX_OPTIONS}
                value={indexId}
                testIdPrefix="etf-index-"
                optionAttrs={(opt) => ({
                  'data-q1-set': JSON.stringify({
                    index: opt.value,
                    provider: US_ETF_INDEX_SPECS[opt.value].defaultProvider,
                  }),
                  'data-q1-trigger': 'mode_switch',
                  'data-q1-track-group': 'etf_index',
                  'data-q1-track-value': opt.value,
                })}
                onSelect={(next) => {
                  recordFirstInteract('mode_switch');
                  trackToolOptionSelect({ toolId: 'us-etf-real-cost', optionGroup: 'etf_index', optionValue: next });
                  setIndexId(next);
                  setProviderId(US_ETF_INDEX_SPECS[next].defaultProvider);
                }}
              />
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <legend className="text-xs font-bold text-[var(--ink-primary)]">
                총급여 구간 (계좌별 세후 비교용)
              </legend>
              <span data-q1-sync="etf-bracket-label" className="text-[11px] font-semibold text-[var(--accent-ink)]">
                {SALARY_BRACKET_RULES[salaryBracket].isaTypeLabel}
              </span>
            </div>
            <div data-q1-sync="etf-bracket-seg">
              <ToolSegButtons
                options={SALARY_OPTIONS}
                value={salaryBracket}
                testIdPrefix="etf-bracket-"
                optionAttrs={(opt) => ({
                  'data-q1-set': JSON.stringify({ bracket: opt.value }),
                  'data-q1-trigger': 'salary_bracket',
                })}
                onSelect={(next) => {
                  recordFirstInteract('salary_bracket');
                  setSalaryBracket(next);
                }}
              />
            </div>
          </fieldset>

          <fieldset className="grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] pt-5 sm:grid-cols-2">
            <legend className="sr-only">월 적립액과 투자 기간</legend>
            <div className="space-y-2">
              <ToolRangeField
                id="etf-monthly-slider"
                mirrorField="monthly"
                labelTemplate="월 {val}만 원"
                label="월 투자 금액"
                valueLabel={`월 ${monthlyMan.toLocaleString('ko-KR')}만 원`}
                min={10}
                max={500}
                step={10}
                value={monthlyMan}
                accentValue={true}
                onChange={(v) => {
                  recordFirstInteract('slider');
                  setMonthlyMan(v);
                }}
              />
              <ToolManField
                id="etf-monthly-input"
                name="monthly"
                testId="etf-monthly-input"
                label="월 적립액 직접 입력"
                value={monthlyMan}
                minVal={10}
                maxVal={500}
                allowBlankZero={false}
                onChange={(v) => {
                  recordFirstInteract('input');
                  setMonthlyMan(v);
                }}
              />
            </div>

            <div className="space-y-1.5">
              <ToolRangeField
                id="etf-years-slider"
                name="years"
                labelTemplate="{val}년"
                valueLabelSyncKey="etf-years-label"
                testId="etf-years-slider"
                label="투자 기간"
                valueLabel={`${horizonYears}년 (원금 ${formatKrwKorean(result.totalPrincipalKrw)})`}
                min={3}
                max={30}
                step={1}
                value={horizonYears}
                onChange={(v) => {
                  recordFirstInteract('slider');
                  setHorizonYears(v);
                }}
              />
              <p data-q1-sync="etf-return-note" className="text-[11px] text-[var(--ink-muted)]">
                가정 수익률 주가 {result.indexSpec.annualPriceReturnPct}% · 배당 {result.indexSpec.annualDividendYieldPct}%
              </p>
            </div>
          </fieldset>

          <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">
                운용사별 실부담비용률 비교
              </h2>
              <span className="text-[11px] text-[var(--ink-muted)]">행 클릭 시 계좌 비교에 반영</span>
            </div>

            <div
              data-q1-sync="etf-provider-table"
              tabIndex={0}
              role="region"
              aria-label="운용사별 ETF 실부담비용률 비교표"
              className="overflow-x-auto border-y border-[var(--border-hairline)]"
            >
              <table className="w-full min-w-[440px] border-collapse text-xs">
                <caption className="sr-only">{result.indexSpec.label} 운용사별 실부담비용률과 누적 비용 비교</caption>
                <thead>
                  <tr className="border-b border-[var(--border-strong)] text-left text-[11px] font-semibold text-[var(--ink-muted)]">
                    <th scope="col" className="py-2 pr-2">상품명</th>
                    <th scope="col" className="px-2 py-2 text-right">총보수</th>
                    <th scope="col" className="px-2 py-2 text-right">실부담비용</th>
                    <th scope="col" className="px-2 py-2 text-right">배수</th>
                    <th scope="col" className="py-2 pl-2 text-right">{horizonYears}년 누적 비용</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {result.rows.map((row) => {
                    const isSelected = row.providerId === result.selectedRow.providerId;
                    return (
                      <tr key={row.providerId} className={isSelected ? 'bg-[var(--surface-accent-soft)]' : ''}>
                        <th scope="row" className="py-2.5 pr-2 text-left font-semibold text-[var(--ink-primary)]">
                          <button
                            type="button"
                            data-testid={`etf-provider-${row.providerId}`}
                            data-q1-set={JSON.stringify({ provider: row.providerId })}
                            data-q1-trigger="strategy_select"
                            aria-pressed={isSelected}
                            onClick={() => {
                              recordFirstInteract('strategy_select');
                              setProviderId(row.providerId);
                            }}
                            className="cursor-pointer text-left hover:text-[var(--accent-ink)]"
                          >
                            <span className={isSelected ? 'font-bold text-[var(--accent-ink)]' : ''}>{row.name}</span>
                            {row.rank === 1 && (
                              <span className="ml-1.5 text-[10.5px] font-semibold text-[var(--semantic-benefit)]">최저</span>
                            )}
                          </button>
                        </th>
                        <td className="font-mono-num px-2 py-2.5 text-right text-[var(--ink-secondary)]">
                          {row.surfaceTerPct.toFixed(4)}%
                        </td>
                        <td className="font-mono-num px-2 py-2.5 text-right font-bold text-[var(--ink-primary)]">
                          {row.realCostPct.toFixed(3)}%
                        </td>
                        <td className="font-mono-num px-2 py-2.5 text-right text-[var(--ink-muted)]">
                          {row.realToSurfaceMultiple}배
                        </td>
                        <td className="font-mono-num py-2.5 pl-2 text-right font-semibold text-[var(--ink-primary)]">
                          {formatKrwKorean(row.cumulativeRealFeeDragKrw)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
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

        <aside
          data-testid="us-etf-real-cost-result"
          data-q1-sync="result-aside"
          aria-live="polite"
          className="round-anchor-card min-w-0 space-y-5 p-4.5 sm:space-y-6 sm:p-6"
        >
          <div className="border-b border-[var(--border-ink)] pb-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-[var(--ink-muted)]">
              <span>{result.selectedRow.name} 실부담비용률</span>
              <span className="font-mono-num font-semibold text-[var(--accent-ink)]">
                표면 총보수의 {result.selectedRow.realToSurfaceMultiple}배
              </span>
            </div>
            <div
              data-testid="etf-selected-real-cost"
              className="font-mono-num mt-1.5 text-[28px] font-extrabold leading-[1.2] tracking-[-0.03em] text-[var(--ink-primary)]"
            >
              {result.selectedRow.realCostPct.toFixed(3)}%
            </div>
            <p className="mt-1.5 break-keep text-xs leading-[1.6] text-[var(--ink-secondary)]">
              총보수 <span className="font-mono-num font-semibold">{result.selectedRow.surfaceTerPct.toFixed(4)}%</span> + 기타·매매{' '}
              <span className="font-mono-num font-semibold">{result.selectedRow.hiddenCostPct.toFixed(4)}%p</span> · {horizonYears}년 누적 비용{' '}
              <strong className="font-mono-num text-[var(--ink-primary)]">{formatKrwKorean(result.selectedRow.cumulativeRealFeeDragKrw)}</strong>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 border-b border-[var(--border-hairline)] pb-4 text-xs">
            <div>
              <div className="text-[11px] font-semibold text-[var(--ink-muted)]">운용사 최저 vs 최고 비용 차</div>
              <div data-testid="etf-provider-spread" className="font-mono-num mt-1 text-[17px] font-extrabold text-[var(--ink-primary)]">
                {formatKrwKorean(result.providerSpreadKrw)}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                {result.cheapestRow.brand} vs {result.mostExpensiveRow.brand}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-semibold text-[var(--ink-muted)]">절세계좌 우위 (직투 대비)</div>
              <div data-testid="etf-account-advantage" className="font-mono-num mt-1 text-[17px] font-extrabold text-[var(--semantic-benefit)]">
                +{formatKrwKorean(result.accountAdvantageKrw)}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                운용사 차이의 <span className="font-mono-num font-semibold">{result.accountVsProviderMultiple}</span>배
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-[var(--ink-primary)]">{horizonYears}년 계좌별 세후 실수령액 비교</h3>
            <div
              tabIndex={0}
              role="region"
              aria-label="계좌별 세후 실수령액 비교표"
              className="overflow-x-auto border-y border-[var(--border-hairline)]"
            >
              <table className="w-full min-w-[340px] border-collapse text-xs">
                <caption className="sr-only">직투, 중개형 ISA, 연금저축, 절세 조합의 {horizonYears}년 세후 실수령액</caption>
                <thead>
                  <tr className="border-b border-[var(--border-strong)] text-left text-[11px] font-semibold text-[var(--ink-muted)]">
                    <th scope="col" className="py-2 pr-2">계좌</th>
                    <th scope="col" className="px-2 py-2 text-right">보수</th>
                    <th scope="col" className="px-2 py-2 text-right">세후 실수령</th>
                    <th scope="col" className="py-2 pl-2 text-right">직투 대비</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {result.accounts.map((acc) => (
                    <tr key={acc.code}>
                      <th scope="row" className="py-2.5 pr-2 text-left font-semibold text-[var(--ink-primary)]">
                        <div>{acc.label}</div>
                        <div className="text-[10.5px] font-normal text-[var(--ink-muted)]">{acc.productLabel}</div>
                      </th>
                      <td className="font-mono-num px-2 py-2.5 text-right text-[var(--ink-secondary)]">{acc.costPct.toFixed(3)}%</td>
                      <td className="font-mono-num px-2 py-2.5 text-right font-bold text-[var(--ink-primary)]">{formatKrwKorean(acc.netAfterTaxKrw)}</td>
                      <td
                        className={`font-mono-num py-2.5 pl-2 text-right font-bold ${
                          acc.vsDirectKrw > 0 ? 'text-[var(--semantic-benefit)]' : acc.vsDirectKrw < 0 ? 'text-[var(--semantic-pressure)]' : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {acc.vsDirectKrw > 0 ? `+${formatKrwKorean(acc.vsDirectKrw)}` : acc.vsDirectKrw < 0 ? `-${formatKrwKorean(Math.abs(acc.vsDirectKrw))}` : '기준'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ToolQuickShareBar
            toolId="us-etf-real-cost"
            conditionUrl={conditionUrl}
            summaryText={buildUsEtfRealCostSummary(result, conditionUrl)}
            summaryTitle={`${result.selectedRow.name} 실부담 ${result.selectedRow.realCostPct.toFixed(3)}% | 라운드`}
            cardPayload={buildUsEtfRealCostShareCardPayload(result, conditionUrl)}
            pngFilename={`round-us-etf-${result.input.indexId}-${result.selectedRow.providerId}.png`}
            strategyCode={`${result.input.indexId}_${result.selectedRow.providerId}`}
          />

          <p className="break-keep text-[11px] leading-[1.6] text-[var(--ink-muted)]">
            {result.source} ({result.asOf} 확인) 및 2026년 세법 기준 참고용 지표이며 매매 권유가 아닙니다.
          </p>
        </aside>
      </div>
    </div>
  );
}
