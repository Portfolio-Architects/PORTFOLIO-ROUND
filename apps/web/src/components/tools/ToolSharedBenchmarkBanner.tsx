import { useState } from 'react';
import {
  ACCOUNT_PRESET_SHARE_LABELS,
  formatSignedPct,
  type TaxSavingAccountsScorecardShare,
  type UsStockTaxScorecardShare,
} from '../../lib/share/share-codec-core.js';
import type { ToolGrade } from '../../lib/tools/us-stock-tax.js';

export type ToolSharedBenchmarkBannerProps =
  | {
      kind: 'us_stock_tax';
      benchmark: UsStockTaxScorecardShare;
      strategyLabel: string;
      myGrade: ToolGrade;
      myDefenseRatePct: number;
    }
  | {
      kind: 'tax_saving_accounts';
      benchmark: TaxSavingAccountsScorecardShare;
      strategyLabel: string;
      myGrade: ToolGrade;
      myVsDirectPct: number;
    };

export function ToolSharedBenchmarkBanner(props: ToolSharedBenchmarkBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div
      data-testid="tool-shared-benchmark-banner"
      className="flex flex-col gap-2 border-y border-[var(--border-ink)] py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
    >
      <div className="min-w-0 space-y-1">
        {props.kind === 'us_stock_tax' ? (
          <>
            <p className="break-keep text-[13px] leading-[1.55] text-[var(--ink-primary)]">
              <strong className="text-[var(--accent-ink)]">공유된 절세 성적표</strong> ·{' '}
              <strong>
                <span className="font-mono-num">{props.benchmark.grade}</span>등급
              </strong>{' '}
              · 세금 방어율{' '}
              <strong className="font-mono-num">{props.benchmark.defenseRatePct}%</strong> (
              {props.strategyLabel}
              {props.benchmark.topPercentile ? (
                <>
                  {' '}
                  · 상위 <span className="font-mono-num">{props.benchmark.topPercentile}</span>%
                </>
              ) : null}
              )
            </p>
            <p
              data-testid="tool-shared-benchmark-live"
              className="break-keep text-xs text-[var(--ink-secondary)]"
            >
              내 현재 결과{' '}
              <strong className="text-[var(--ink-primary)]">
                <span className="font-mono-num">{props.myGrade}</span>등급 · 방어율{' '}
                <span className="font-mono-num">{props.myDefenseRatePct}%</span>
              </strong>
              {' · '}원금과 금액 없이 비율만 비교합니다
            </p>
          </>
        ) : (
          <>
            <p className="break-keep text-[13px] leading-[1.55] text-[var(--ink-primary)]">
              <strong className="text-[var(--accent-ink)]">공유된 시뮬레이션</strong> ·{' '}
              <strong>
                <span className="font-mono-num">{props.benchmark.grade}</span>등급
              </strong>{' '}
              · {props.strategyLabel} 직투 대비 세후{' '}
              <strong className="font-mono-num">
                {formatSignedPct(props.benchmark.vsDirectPct)}
              </strong>{' '}
              (
              {props.benchmark.presetId
                ? `${ACCOUNT_PRESET_SHARE_LABELS[props.benchmark.presetId]} · `
                : ''}
              <span className="font-mono-num">{props.benchmark.horizonYears}</span>년
              {props.benchmark.topPercentile ? (
                <>
                  {' '}
                  · 상위 <span className="font-mono-num">{props.benchmark.topPercentile}</span>%
                </>
              ) : null}
              )
            </p>
            <p
              data-testid="tool-shared-benchmark-live"
              className="break-keep text-xs text-[var(--ink-secondary)]"
            >
              내 현재 결과{' '}
              <strong className="text-[var(--ink-primary)]">
                <span className="font-mono-num">{props.myGrade}</span>등급 · 직투 대비 세후{' '}
                <span className="font-mono-num">{formatSignedPct(props.myVsDirectPct)}</span>
              </strong>
              {' · '}월 투자금과 원금 없이 효율만 비교합니다
            </p>
          </>
        )}
      </div>

      <button
        type="button"
        data-testid="dismiss-shared-benchmark-btn"
        onClick={() => setDismissed(true)}
        className="w-fit shrink-0 cursor-pointer text-xs font-medium text-[var(--ink-muted)] underline decoration-[var(--border-strong)] underline-offset-4 transition-colors duration-150 hover:text-[var(--ink-primary)]"
      >
        닫기
      </button>
    </div>
  );
}
