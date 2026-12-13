import { useMemo } from 'react';
import { formatKrwMan } from '../../lib/investor-life/birth.js';
import {
  buildCumulativeImpactModel,
  type CumulativeImpactTone,
} from '../../lib/investor-life/cumulative-ledger.js';
import { deriveLifeStatusProfile } from '../../lib/investor-life/status-axes.js';
import type { ChronicleEntry, LifeSimState } from '../../lib/investor-life/types.js';
import {
  buildTurnDeltaBreakdownParts,
  formatSignedMan,
  getBreakdownToneClass,
} from './investor-life-ui-helpers.js';

function getImpactToneClass(tone: CumulativeImpactTone): string {
  if (tone === 'benefit') return 'text-[var(--semantic-benefit)]';
  if (tone === 'pressure') return 'text-[var(--semantic-pressure)]';
  return 'text-[var(--ink-primary)]';
}

export function InvestorLifeCumulativeLedgerPanel({
  simState,
  showStatusAxes = true,
}: {
  simState: LifeSimState;
  showStatusAxes?: boolean;
}) {
  const impact = useMemo(() => buildCumulativeImpactModel(simState), [simState]);
  const lifeStatus = useMemo(() => deriveLifeStatusProfile(simState), [simState]);
  const ripples = simState.ledger.activeRipples;
  const hasStatus = showStatusAxes && lifeStatus.isAdult;
  const hasMoney = impact.moneyMetrics.length > 0;
  const hasStatsOrHighlights = impact.statMetrics.length > 0 || impact.highlights.length > 0;
  const hasRipples = ripples.length > 0;

  if (!hasStatus && !hasMoney && !hasStatsOrHighlights && !hasRipples) {
    return (
      <div data-testid="il-cumulative-ledger">
        <p className="py-3 text-[12.5px] text-[var(--ink-muted)]">
          선택을 이어 가면 자산과 지표 변화가 이곳에 쌓입니다.
        </p>
      </div>
    );
  }

  return (
    <div data-testid="il-cumulative-ledger" className="space-y-3">
      {hasStatus && (
        <dl
          data-testid="il-status-axes"
          className={`grid grid-cols-3 gap-3 ${
            hasMoney || hasStatsOrHighlights || hasRipples
              ? 'border-b border-[var(--border-hairline)] pb-3'
              : ''
          }`}
        >
          <div className="min-w-0" title={lifeStatus.relationshipSummary}>
            <dt className="text-[11px] text-[var(--ink-muted)]">관계</dt>
            <dd className="mt-0.5 break-keep text-[13px] font-bold text-[var(--ink-primary)]">
              {lifeStatus.relationshipLabel}
            </dd>
          </div>
          <div className="min-w-0" title={lifeStatus.creditSummary}>
            <dt className="text-[11px] text-[var(--ink-muted)]">신용</dt>
            <dd
              className={`mt-0.5 break-keep text-[13px] font-bold ${
                lifeStatus.creditTone === 'prime'
                  ? 'text-[var(--semantic-benefit)]'
                  : lifeStatus.creditTone === 'warning' || lifeStatus.creditTone === 'caution'
                    ? 'text-[var(--semantic-pressure)]'
                    : 'text-[var(--ink-primary)]'
              }`}
            >
              {lifeStatus.creditLabel}
            </dd>
          </div>
          <div className="min-w-0" title={lifeStatus.stanceSummary}>
            <dt className="text-[11px] text-[var(--ink-muted)]">자산 성향</dt>
            <dd className="mt-0.5 break-keep text-[13px] font-bold text-[var(--ink-primary)]">
              {lifeStatus.stanceLabel}
            </dd>
          </div>
        </dl>
      )}

      {hasMoney && (
        <dl
          data-testid="il-ledger-money"
          className={`grid grid-cols-2 gap-x-5 gap-y-2.5 sm:flex sm:flex-wrap sm:gap-x-7 ${
            hasStatsOrHighlights || hasRipples ? 'border-b border-[var(--border-hairline)] pb-3' : ''
          }`}
        >
          {impact.moneyMetrics.map((item) => (
            <div key={item.id} className="min-w-0">
              <dt className="text-[11px] text-[var(--ink-muted)]">{item.label}</dt>
              <dd
                className={`mt-0.5 tabular-num text-[14.5px] font-bold leading-snug ${getImpactToneClass(item.tone)}`}
              >
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {hasStatsOrHighlights && (
        <div
          className={`flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1.5 ${
            hasRipples ? 'border-b border-[var(--border-hairline)] pb-3' : ''
          }`}
        >
          {impact.statMetrics.length > 0 && (
            <dl
              data-testid="il-ledger-stats"
              className="flex flex-wrap items-baseline gap-x-4 gap-y-1"
            >
              {impact.statMetrics.map((item) => (
                <div key={item.key} className="flex items-baseline gap-1.5">
                  <dt className="text-[12px] text-[var(--ink-secondary)]">{item.label}</dt>
                  <dd
                    className={`font-mono-num text-[13px] font-bold ${getImpactToneClass(item.tone)}`}
                  >
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {impact.highlights.length > 0 && (
            <div className="flex flex-wrap items-baseline gap-x-3 text-[11.5px] text-[var(--ink-secondary)]">
              {impact.highlights.map((text) => (
                <span key={text}>{text}</span>
              ))}
            </div>
          )}
        </div>
      )}

      {hasRipples && (
        <div data-testid="il-ledger-ripples">
          <div className="mb-1 flex items-baseline justify-between gap-2 text-[11.5px] text-[var(--ink-muted)]">
            <span className="font-semibold">이어지는 흔적</span>
            <span>
              <span className="font-mono-num">{ripples.length}</span>건
            </span>
          </div>
          <ul className="divide-y divide-[var(--border-hairline)] text-[12.5px]">
            {ripples.slice(0, 8).map((r) => (
              <li
                key={`${r.age}-${r.label}`}
                className="flex items-baseline justify-between gap-3 py-1.5"
              >
                <span className="min-w-0 break-keep text-[var(--ink-primary)]">{r.label}</span>
                <span className="shrink-0 text-[11px] text-[var(--ink-muted)]">
                  <span className="font-mono-num">{r.age}</span>세
                  <span className="hidden sm:inline">
                    {' '}
                    (<span className="font-mono-num">{r.year}</span>)
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function InvestorLifeChronicleList({ chronicle }: { chronicle: readonly ChronicleEntry[] }) {
  if (chronicle.length === 0) {
    return (
      <p className="py-6 text-center text-[13px] text-[var(--ink-muted)]">
        아직 기록된 연대기가 없습니다. 첫 선택을 내리면 삶의 궤적이 차곡차곡 쌓입니다.
      </p>
    );
  }

  return (
    <div className="divide-y divide-[var(--border-hairline)]">
      {chronicle.slice(0, 30).map((entry, idx) => {
        const entryBreakdown =
          entry.netWorthDeltaMan !== undefined && (entry.yearsElapsed ?? 1) >= 1
            ? buildTurnDeltaBreakdownParts({
                fromYear: entry.year,
                toYear: entry.year + (entry.yearsElapsed ?? 1),
                yearsElapsed: entry.yearsElapsed ?? 1,
                netWorthDeltaMan: entry.netWorthDeltaMan,
                choiceNetWorthDeltaMan: entry.choiceNetWorthDeltaMan,
                marketCompoundDeltaMan: entry.marketCompoundDeltaMan,
                cashflowDeltaMan: entry.cashflowDeltaMan,
              })
            : [];
        return (
          <div key={`${entry.age}-${entry.eventId}-${idx}`} className="py-2.5 text-[12.5px]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                  {entry.age}
                </span>
                <span className="font-semibold text-[var(--ink-primary)]">세</span>{' '}
                <span className="text-[var(--ink-muted)]">
                  (<span className="font-mono-num">{entry.year}</span>
                  {(entry.yearsElapsed ?? 1) > 1 ? `, +${entry.yearsElapsed}년` : ''})
                </span>{' '}
                <span className="font-semibold text-[var(--ink-primary)]">
                  {entry.choiceLabel}
                </span>
                {entry.milestoneTag && (
                  <span className="ml-2 font-bold text-[var(--accent-ink)]">
                    {entry.milestoneTag}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-baseline gap-1.5 tabular-num">
                {entry.netWorthDeltaMan !== undefined && entry.netWorthDeltaMan !== 0 && (
                  <span
                    className={`text-[11px] font-semibold ${
                      entry.netWorthDeltaMan > 0
                        ? 'text-[var(--semantic-benefit)]'
                        : 'text-[var(--semantic-pressure)]'
                    }`}
                  >
                    {formatSignedMan(entry.netWorthDeltaMan)}
                  </span>
                )}
                <span className="font-semibold text-[var(--ink-secondary)]">
                  {formatKrwMan(entry.netWorthMan, { compact: true })}
                </span>
              </div>
            </div>
            <p className="mt-0.5 break-keep leading-[1.55] text-[var(--ink-secondary)]">
              {entry.outcomeText}
            </p>
            {entry.appearanceNote && (
              <p
                data-testid="il-chronicle-appearance-note"
                className="mt-0.5 break-keep text-[11.5px] font-medium text-[var(--accent-ink)]"
              >
                {entry.appearanceNote}
              </p>
            )}
            {entryBreakdown.length > 0 && (
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 tabular-num text-[11px] text-[var(--ink-muted)]">
                {entryBreakdown.map((part) => (
                  <span key={part.id}>
                    {part.label}{' '}
                    <span className={`font-semibold ${getBreakdownToneClass(part.tone)}`}>
                      {part.valueText}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
