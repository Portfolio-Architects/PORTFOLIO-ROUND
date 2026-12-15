import { formatKrwMan } from '../../lib/investor-life/birth.js';
import type { LifeSimResult, LifeSimState } from '../../lib/investor-life/types.js';
import { stripLeadingAgePrefix } from './investor-life-chart-geometry.js';
import { InvestorLifeCumulativeLedgerPanel } from './InvestorLifeLedgerPanels.tsx';

export interface InvestorLifeEpilogueReviewGridProps {
  simState: LifeSimState;
  result: LifeSimResult;
}

export function InvestorLifeEpilogueReviewGrid({
  simState,
  result,
}: InvestorLifeEpilogueReviewGridProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 md:divide-x md:divide-[var(--border-hairline)]">
      <section data-testid="il-butterfly-report" className="pb-6 md:pr-6 md:pb-0">
        <h3 className="font-editorial-serif border-b border-[var(--border-ink)] pb-2.5 text-[17px] font-bold text-[var(--ink-primary)]">
          선택이 쌓아 올린 궤적
        </h3>
        <div className="mt-3">
          <InvestorLifeCumulativeLedgerPanel simState={simState} showStatusAxes={false} />
        </div>
        {result.butterflyEffects.length > 0 && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[11.5px] text-[var(--ink-secondary)]">
              <span className="font-bold text-[var(--ink-primary)]">선택의 나비효과</span>
              <span className="text-[var(--ink-muted)]">
                <span className="font-mono-num">{Math.min(3, result.butterflyEffects.length)}</span>건
              </span>
            </div>
            <ul className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
              {result.butterflyEffects.slice(0, 3).map((item, idx) => (
                <li
                  key={item.habit}
                  data-il-butterfly-item
                  className="grid grid-cols-[1.5rem_1fr] items-baseline gap-x-2 py-2.5"
                >
                  <span className="font-mono-num text-[11px] font-bold text-[var(--accent-ink)]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <div className="break-keep text-[13px] font-bold text-[var(--ink-primary)]">
                      {item.habit}
                    </div>
                    <p className="mt-0.5 break-keep text-[12.5px] leading-[1.6] text-[var(--ink-secondary)]">
                      {item.impact}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section
        data-testid="il-key-milestones"
        className="border-t border-[var(--border-hairline)] pt-6 md:border-t-0 md:pt-0 md:pl-6"
      >
        <h3 className="font-editorial-serif border-b border-[var(--border-ink)] pb-2.5 text-[17px] font-bold text-[var(--ink-primary)]">
          내 인생을 바꾼 결정적 분기
        </h3>
        {result.keyMilestones.length > 0 ? (
          <ul className="mt-3 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
            {[...result.keyMilestones].reverse().map((m, idx) => (
              <li
                key={`${m.age}-${m.eventId}-${idx}`}
                data-il-milestone-row
                className="grid grid-cols-[3.125rem_1fr] items-baseline gap-x-3 py-2.5"
              >
                <span className="shrink-0 whitespace-nowrap text-xs font-bold text-[var(--accent-ink)]">
                  <span className="font-mono-num text-[13px]">{m.age}</span>세
                </span>
                <div className="min-w-0">
                  <div className="flex items-baseline justify-between gap-2 text-[13px]">
                    <span className="min-w-0 break-keep font-bold text-[var(--ink-primary)]">
                      {stripLeadingAgePrefix(m.milestoneTag || m.eventTitle, m.age)}
                    </span>
                    <span
                      data-il-milestone-nw
                      className={`shrink-0 tabular-num text-xs font-semibold ${
                        m.netWorthMan < 0
                          ? 'text-[var(--semantic-pressure)]'
                          : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      {formatKrwMan(m.netWorthMan, { compact: true })}
                    </span>
                  </div>
                  <p className="mt-0.5 break-keep text-[12.5px] leading-[1.55] text-[var(--ink-secondary)]">
                    {m.outcomeText}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 break-keep text-[13px] leading-[1.6] text-[var(--ink-secondary)]">
            큰 파도보다 해마다 쌓은 작은 선택들이 모여 오늘의 완주를 만들었습니다.
          </p>
        )}
      </section>
    </div>
  );
}
