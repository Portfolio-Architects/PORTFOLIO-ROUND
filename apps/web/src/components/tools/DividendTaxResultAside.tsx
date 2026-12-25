import {
  buildDividendTaxShareText,
  buildDividendTaxShareUrl,
  FINANCIAL_INCOME_THRESHOLD_KRW,
  NHIS_FINANCIAL_CLIFF_KRW,
  NHIS_STATUS_LABELS,
  type DividendTaxResult,
  type NhisStatus,
} from '../../lib/tools/dividend-tax.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import {
  buildDividendTaxConditionSummary,
  buildDividendTaxShareCardPayload,
} from '../../lib/tools/url-state.js';
import { ToolQuickShareBar } from './ToolQuickShareBar.js';

interface DividendTaxResultAsideProps {
  result: DividendTaxResult;
  nhisStatus: NhisStatus;
  shareOrigin: string;
  conditionUrl: string;
}

export function DividendTaxResultAside({
  result,
  nhisStatus,
  shareOrigin,
  conditionUrl,
}: DividendTaxResultAsideProps) {
  const privacyShareUrl = buildDividendTaxShareUrl(shareOrigin, result);
  const privacyShareText = buildDividendTaxShareText(result, privacyShareUrl, { includeUrl: true });
  const privacyShareTitle = `배당소득세 건보료 실효 부담률 ${result.effectiveTotalBurdenPct.toFixed(1)}% | 라운드`;

  const gauge20mPct = Math.min(
    100,
    Math.round((result.totalFinancialIncomeKrw / FINANCIAL_INCOME_THRESHOLD_KRW) * 100),
  );
  const nhisLimitKrw = result.nhisImpact.thresholdKrw;
  const nhisBarPct =
    nhisLimitKrw > 0
      ? Math.min(100, Math.round((result.nhisImpact.countedTotalIncomeKrw / nhisLimitKrw) * 100))
      : 0;

  return (
    <aside
      id="tool-result-section"
      data-testid="dividend-tax-result"
      data-q1-sync="result-aside"
      aria-live="polite"
      className="round-anchor-card min-w-0 space-y-5 p-4.5 sm:space-y-6 sm:p-6 lg:sticky lg:top-20"
    >
      <p
        role="alert"
        data-q1-sync-status="1"
        className="hidden border-b border-[var(--border-hairline)] pb-2 text-xs font-semibold text-[var(--semantic-pressure)]"
      />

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
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--border-hairline)]">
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
                  : '직장인 보수외 건보료 기준 (연 2,000만 원)'}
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
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--border-hairline)]">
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

      {/* Actions: 1-Click Condition Share Bar (Link + Cafe/Blog Summary + PNG Card) + Privacy-Safe Summary */}
      <ToolQuickShareBar
        toolId="dividend-tax"
        conditionUrl={conditionUrl}
        summaryText={buildDividendTaxConditionSummary(result, conditionUrl)}
        summaryTitle={privacyShareTitle}
        cardPayload={buildDividendTaxShareCardPayload(result, conditionUrl)}
        pngFilename={`round-dividend-tax-${nhisStatus}.png`}
        strategyCode={nhisStatus}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-[var(--ink-muted)]">
        <span>금액을 숨기고 실효 부담률만 공유하려면</span>
        <button
          type="button"
          data-testid="copy-dividend-summary"
          data-q1-copy-text={privacyShareText}
          data-q1-copy-title={privacyShareTitle}
          data-q1-copy-url={privacyShareUrl}
          data-q1-copy-fallback="금액 숨긴 요약 복사"
          className="cursor-pointer font-semibold text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)]"
        >
          금액 숨긴 요약 복사
        </button>
      </div>

      <p className="break-keep text-[11px] leading-[1.6] text-[var(--ink-muted)]">
        2026년 소득세법(배당가산율 10%)과 건강보험료율(7.19% · 장기요양 13.14%) 기준 참고용 추정치입니다. 실제 신고 시 지방소득세 정산 및 개별 소득·세액공제, 지역가입자 재산보험료에 따라 차이가 날 수 있습니다.
      </p>
    </aside>
  );
}
