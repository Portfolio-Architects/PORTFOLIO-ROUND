import { useMemo } from 'react';
import { formatKrwMan } from '../../lib/investor-life/birth.js';
import { buildCumulativeSummaryRows } from '../../lib/investor-life/cumulative-ledger.js';
import { deriveLifeStatusProfile } from '../../lib/investor-life/status-axes.js';
import type { ChronicleEntry, LifeSimState } from '../../lib/investor-life/types.js';
import { formatSignedMan } from './investor-life-ui-helpers.js';

export function InvestorLifeCumulativeLedgerPanel({ simState }: { simState: LifeSimState }) {
  const ledgerRows = useMemo(() => buildCumulativeSummaryRows(simState), [simState]);
  const lifeStatus = useMemo(() => deriveLifeStatusProfile(simState), [simState]);

  return (
    <div data-testid="il-cumulative-ledger" className="space-y-3">
      {lifeStatus.isAdult && (
        <dl
          data-testid="il-status-axes"
          className="grid grid-cols-1 gap-2.5 border-b border-[var(--border-hairline)] pb-3 text-[12px] sm:grid-cols-3"
        >
          <div className="min-w-0">
            <dt className="text-[11px] text-[var(--ink-muted)]">관계</dt>
            <dd className="mt-0.5 break-keep font-bold text-[var(--ink-primary)]">
              {lifeStatus.relationshipLabel}
            </dd>
            <p className="mt-0.5 break-keep text-[11px] leading-[1.45] text-[var(--ink-secondary)]">
              {lifeStatus.relationshipSummary}
            </p>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-[var(--ink-muted)]">신용</dt>
            <dd
              className={`mt-0.5 break-keep font-bold ${
                lifeStatus.creditTone === 'prime'
                  ? 'text-[var(--semantic-benefit)]'
                  : lifeStatus.creditTone === 'warning' || lifeStatus.creditTone === 'caution'
                    ? 'text-[var(--semantic-pressure)]'
                    : 'text-[var(--ink-primary)]'
              }`}
            >
              {lifeStatus.creditLabel}
            </dd>
            <p className="mt-0.5 break-keep text-[11px] leading-[1.45] text-[var(--ink-secondary)]">
              {lifeStatus.creditSummary}
            </p>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-[var(--ink-muted)]">자산 성향</dt>
            <dd className="mt-0.5 break-keep font-bold text-[var(--ink-primary)]">
              {lifeStatus.stanceLabel}
            </dd>
            <p className="mt-0.5 break-keep text-[11px] leading-[1.45] text-[var(--ink-secondary)]">
              {lifeStatus.stanceSummary}
            </p>
          </div>
        </dl>
      )}
      {ledgerRows.length > 0 ? (
        <dl className="grid grid-cols-1 gap-2.5 border-b border-[var(--border-hairline)] pb-3 text-[12px] sm:grid-cols-2">
          {ledgerRows.map((row) => (
            <div key={row.id} className="min-w-0">
              <dt className="text-[11px] text-[var(--ink-muted)]">{row.label}</dt>
              <dd className="mt-0.5 break-keep tabular-num font-bold text-[var(--ink-primary)]">
                {row.value}
              </dd>
              <p className="mt-0.5 break-keep text-[11px] text-[var(--ink-secondary)]">
                {row.subtext}
              </p>
            </div>
          ))}
        </dl>
      ) : (
        <p className="py-3 text-[12.5px] text-[var(--ink-muted)]">
          선택을 이어 가면 자산, 소득, 습관의 누적 효과가 이곳에 쌓입니다.
        </p>
      )}

      {simState.ledger.activeRipples.length > 0 && (
        <div>
          <div className="mb-1.5 text-[11.5px] font-semibold text-[var(--ink-muted)]">
            지금까지 쌓인 결정의 흔적
          </div>
          <ul className="divide-y divide-[var(--border-hairline)] text-[12px]">
            {simState.ledger.activeRipples.slice(0, 8).map((r) => (
              <li key={`${r.age}-${r.label}`} className="flex items-baseline justify-between gap-2 py-1.5">
                <span className="break-keep text-[var(--ink-primary)]">{r.label}</span>
                <span className="shrink-0 text-[11px] text-[var(--ink-muted)]">
                  <span className="font-mono-num">{r.age}</span>세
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
      {chronicle.slice(0, 30).map((entry, idx) => (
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
        </div>
      ))}
    </div>
  );
}
