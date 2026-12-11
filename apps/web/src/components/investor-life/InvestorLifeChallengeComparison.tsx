import { formatKrwMan } from '../../lib/investor-life/birth.js';
import { LIFE_AXIS_LABELS } from '../../lib/investor-life/era-context.js';
import type { LifeSimResult } from '../../lib/investor-life/types.js';
import {
  computeChallengeOutcome,
  type InvestorLifeChallengeShare,
} from '../../lib/share/share-codec.js';

export { computeChallengeOutcome };

export interface InvestorLifeChallengeComparisonProps {
  challenge: InvestorLifeChallengeShare;
  myResult: LifeSimResult;
}

export function InvestorLifeChallengeComparison({
  challenge,
  myResult,
}: InvestorLifeChallengeComparisonProps) {
  const diffMan = myResult.finalNetWorthMan - challenge.finalNetWorthMan;
  const outcome = computeChallengeOutcome(myResult.finalNetWorthMan, challenge.finalNetWorthMan);
  const friendAxisLabel = LIFE_AXIS_LABELS[challenge.lifeAxis];
  const myAxisLabel = myResult.openEnding.lifeAxisLabel;

  const verdictLine =
    outcome === 'win'
      ? `친구보다 ${formatKrwMan(diffMan)} 더 쌓았습니다.`
      : outcome === 'loss'
        ? `친구보다 ${formatKrwMan(Math.abs(diffMan))} 덜 쌓았습니다.`
        : '친구와 같은 순자산으로 생애를 마쳤습니다.';

  return (
    <div
      data-testid="il-challenge-comparison"
      data-challenge-outcome={outcome}
      className="mt-5 border-t border-[var(--border-ink)] pt-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xs font-bold text-[var(--accent-ink)]">같은 출발선 친구와 비교</h3>
        <p
          data-testid="il-challenge-verdict"
          className={`break-keep text-[13px] font-bold ${
            outcome === 'win'
              ? 'text-[var(--semantic-benefit)]'
              : outcome === 'loss'
                ? 'text-[var(--ink-primary)]'
                : 'text-[var(--ink-secondary)]'
          }`}
        >
          {verdictLine}
        </p>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--ink-muted)]">
              <th className="py-2 pr-3 font-semibold">구분</th>
              <th className="py-2 px-3 font-semibold">친구 기록</th>
              <th className="py-2 pl-3 font-semibold text-[var(--ink-primary)]">내 기록</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            <tr>
              <td className="py-2.5 pr-3 text-[var(--ink-secondary)]">최종 순자산</td>
              <td className="tabular-num py-2.5 px-3 font-semibold text-[var(--ink-secondary)]">
                {formatKrwMan(challenge.finalNetWorthMan)}
              </td>
              <td className="tabular-num py-2.5 pl-3 font-bold text-[var(--ink-primary)]">
                {formatKrwMan(myResult.finalNetWorthMan)}
              </td>
            </tr>
            <tr>
              <td className="py-2.5 pr-3 text-[var(--ink-secondary)]">최종 나이와 삶의 축</td>
              <td className="break-keep py-2.5 px-3 text-[var(--ink-secondary)]">
                <span className="font-mono-num font-semibold">{challenge.finalAge}</span>세 ·{' '}
                {friendAxisLabel}
              </td>
              <td className="break-keep py-2.5 pl-3 font-semibold text-[var(--ink-primary)]">
                <span className="font-mono-num font-bold">{myResult.finalAge}</span>세 ·{' '}
                {myAxisLabel}
              </td>
            </tr>
            <tr>
              <td className="py-2.5 pr-3 text-[var(--ink-secondary)]">같은 출발선 위치</td>
              <td className="py-2.5 px-3 text-[var(--ink-secondary)]">
                상위 <span className="font-mono-num font-semibold">{challenge.topPercentile}</span>%
              </td>
              <td className="py-2.5 pl-3 font-bold text-[var(--accent-ink)]">
                상위 <span className="font-mono-num">{myResult.estimatedTopPercentile}</span>%
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
