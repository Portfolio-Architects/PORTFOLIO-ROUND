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
          className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)]"
        >
          <div className="min-w-0 px-2.5 py-2 first:pl-2.5" title={lifeStatus.relationshipSummary}>
            <dt className="text-[10.5px] text-[var(--ink-muted)]">관계</dt>
            <dd className="mt-0.5 break-keep text-[12.5px] font-bold text-[var(--ink-primary)]">
              {lifeStatus.relationshipLabel}
            </dd>
          </div>
          <div className="min-w-0 px-2.5 py-2" title={lifeStatus.creditSummary}>
            <dt className="text-[10.5px] text-[var(--ink-muted)]">신용</dt>
            <dd
              className={`mt-0.5 break-keep text-[12.5px] font-bold ${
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
          <div className="min-w-0 px-2.5 py-2" title={lifeStatus.stanceSummary}>
            <dt className="text-[10.5px] text-[var(--ink-muted)]">자산 성향</dt>
            <dd className="mt-0.5 break-keep text-[12.5px] font-bold text-[var(--ink-primary)]">
              {lifeStatus.stanceLabel}
            </dd>
          </div>
        </dl>
      )}

      {hasMoney && (
        <dl
          data-testid="il-ledger-money"
          className="grid grid-cols-2 border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)]"
        >
          {impact.moneyMetrics.map((item, idx) => {
            const isLeftCol = idx % 2 === 0;
            const isSecondRow = idx >= 2;
            const isOddLast =
              impact.moneyMetrics.length % 2 === 1 && idx === impact.moneyMetrics.length - 1;
            return (
              <div
                key={item.id}
                className={`min-w-0 px-2.5 py-2 ${
                  isOddLast
                    ? 'col-span-2 flex items-baseline justify-between gap-3'
                    : isLeftCol
                      ? 'border-r border-[var(--border-hairline)]'
                      : ''
                } ${isSecondRow ? 'border-t border-[var(--border-hairline)]' : ''}`}
              >
                <dt className="text-[10.5px] text-[var(--ink-muted)]">{item.label}</dt>
                <dd
                  className={`${isOddLast ? '' : 'mt-0.5'} tabular-num text-[14px] font-bold leading-snug ${getImpactToneClass(item.tone)}`}
                >
                  {item.value}
                </dd>
              </div>
            );
          })}
        </dl>
      )}

      {hasStatsOrHighlights && (
        <div
          className={`flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5 ${
            hasRipples ? 'border-b border-[var(--border-hairline)] pb-2.5' : ''
          }`}
        >
          {impact.statMetrics.length > 0 && (
            <dl
              data-testid="il-ledger-stats"
              className={`grid w-full gap-x-4 gap-y-1 sm:flex sm:w-auto sm:flex-wrap sm:items-baseline sm:gap-x-3.5 ${
                impact.statMetrics.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
              }`}
            >
              {impact.statMetrics.map((item, idx) => {
                const isOddLastStat =
                  impact.statMetrics.length > 1 &&
                  impact.statMetrics.length % 2 === 1 &&
                  idx === impact.statMetrics.length - 1;
                return (
                  <div
                    key={item.key}
                    className={`flex items-baseline justify-between gap-1.5 sm:justify-start ${
                      isOddLastStat
                        ? 'col-span-2 border-t border-[var(--border-hairline)] pt-1 sm:col-span-1 sm:border-t-0 sm:pt-0'
                        : ''
                    } ${
                      idx > 0 ? 'sm:border-l sm:border-[var(--il-dio-floor-line)] sm:pl-3.5' : ''
                    }`}
                  >
                    <dt className="text-[11.5px] text-[var(--ink-secondary)]">{item.label}</dt>
                    <dd
                      className={`font-mono-num text-[12.5px] font-bold ${getImpactToneClass(item.tone)}`}
                    >
                      {item.value}
                    </dd>
                  </div>
                );
              })}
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
          <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[11.5px] text-[var(--ink-secondary)]">
            <span className="font-bold text-[var(--ink-primary)]">이어지는 흔적</span>
            <span className="text-[var(--ink-muted)]">
              <span className="font-mono-num">{ripples.length}</span>건
            </span>
          </div>
          <ul className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)] px-2.5 text-[12.5px]">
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
      <p className="border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)] px-3 py-5 text-center text-[13px] text-[var(--ink-muted)]">
        아직 기록된 연대기가 없습니다. 첫 선택을 내리면 삶의 궤적이 차곡차곡 쌓입니다.
      </p>
    );
  }

  return (
    <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
      {chronicle.slice(0, 30).map((entry, idx) => {
        const entryBreakdown =
          entry.netWorthDeltaMan !== undefined && (entry.yearsElapsed ?? 1) >= 1
            ? buildTurnDeltaBreakdownParts({
                fromYear: entry.year,
                toYear: entry.year + (entry.yearsElapsed ?? 1),
                yearsElapsed: entry.yearsElapsed ?? 1,
                toAge: entry.age + (entry.yearsElapsed ?? 1),
                netWorthDeltaMan: entry.netWorthDeltaMan,
                choiceNetWorthDeltaMan: entry.choiceNetWorthDeltaMan,
                marketCompoundDeltaMan: entry.marketCompoundDeltaMan,
                cashflowDeltaMan: entry.cashflowDeltaMan,
              })
            : [];
        return (
          <div
            key={`${entry.age}-${entry.eventId}-${idx}`}
            className={`border-l-2 px-2.5 py-2.5 text-[12.5px] ${
              entry.milestoneTag
                ? 'border-l-[var(--brand-coral)] bg-[var(--il-tint-band)]'
                : 'border-l-transparent'
            }`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <div className="min-w-0 flex-1 break-keep">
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
              <div className="flex shrink-0 items-baseline gap-1.5 text-right tabular-num">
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
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-num text-[11px] text-[var(--ink-muted)]">
                {entryBreakdown.map((part, partIdx) => (
                  <span
                    key={part.id}
                    className={
                      partIdx > 0 ? 'border-l border-[var(--il-dio-floor-line)] pl-2' : undefined
                    }
                  >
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
