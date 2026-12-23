import { useMemo } from 'react';
import {
  derivePortraitSpec,
  deriveSeedAvatar,
  sanitizeAvatarCustomization,
  type AvatarPortraitSpec,
} from '../../lib/investor-life/avatar-diorama.js';
import { formatKrwMan } from '../../lib/investor-life/birth.js';
import { LIFE_AXIS_LABELS } from '../../lib/investor-life/era-context.js';
import type { LifeSimResult } from '../../lib/investor-life/types.js';
import {
  computeChallengeOutcome,
  type InvestorLifeChallengeShare,
} from '../../lib/share/share-codec.js';
import { InvestorLifeAvatarPortrait } from './InvestorLifePortraitSvg.tsx';

export { computeChallengeOutcome };

export interface InvestorLifeChallengeComparisonProps {
  challenge: InvestorLifeChallengeShare;
  myResult: LifeSimResult;
  birthYear?: number;
  myCharacterName?: string;
  myPortraitSpec?: AvatarPortraitSpec;
}

export function InvestorLifeChallengeComparison({
  challenge,
  myResult,
  birthYear,
  myCharacterName,
  myPortraitSpec,
}: InvestorLifeChallengeComparisonProps) {
  const diffMan = myResult.finalNetWorthMan - challenge.finalNetWorthMan;
  const outcome = computeChallengeOutcome(myResult.finalNetWorthMan, challenge.finalNetWorthMan);
  const friendAxisLabel = LIFE_AXIS_LABELS[challenge.lifeAxis];
  const myAxisLabel = myResult.openEnding.lifeAxisLabel;

  const resolvedBirthYear = birthYear ?? myResult.finalYear - myResult.finalAge;
  const friendPortraitSpec = useMemo(() => {
    const avatar = challenge.avatar
      ? sanitizeAvatarCustomization(challenge.avatar)
      : deriveSeedAvatar(challenge.seed);
    return derivePortraitSpec({
      avatar,
      age: challenge.finalAge,
      year: resolvedBirthYear + challenge.finalAge,
      bioAugmentLevel: challenge.endReason === 'cyber_transcendence' ? 2 : 0,
      lifeAxis: challenge.lifeAxis,
      mood: outcome === 'loss' ? 'joy' : 'calm',
    });
  }, [challenge, resolvedBirthYear, outcome]);

  const resolvedMyPortraitSpec = useMemo(() => {
    if (myPortraitSpec) return myPortraitSpec;
    return derivePortraitSpec({
      avatar: deriveSeedAvatar(challenge.seed),
      age: myResult.finalAge,
      year: resolvedBirthYear + myResult.finalAge,
      bioAugmentLevel: myResult.bioAugmentLevel,
      lifeAxis: myResult.openEnding.lifeAxis,
      mood: outcome === 'win' ? 'joy' : 'calm',
    });
  }, [myPortraitSpec, challenge.seed, myResult, resolvedBirthYear, outcome]);

  const friendNw = challenge.finalNetWorthMan;
  const myNw = myResult.finalNetWorthMan;
  const maxPosScale = Math.max(1000, friendNw > 0 ? friendNw : 0, myNw > 0 ? myNw : 0);
  const maxDebtScale = Math.max(1000, friendNw < 0 ? Math.abs(friendNw) : 0, myNw < 0 ? Math.abs(myNw) : 0);
  const computeBarPct = (nw: number): number => {
    if (nw === 0) return 0;
    if (nw > 0) return Math.max(8, Math.round((nw / maxPosScale) * 100));
    const denom = friendNw > 0 || myNw > 0 ? Math.max(maxPosScale, maxDebtScale) : maxDebtScale;
    return Math.max(10, Math.round((Math.abs(nw) / denom) * 100));
  };
  const friendBarPct = computeBarPct(friendNw);
  const myBarPct = computeBarPct(myNw);

  const verdictLine =
    outcome === 'win'
      ? myNw < 0
        ? `친구보다 순자산 손실이 ${formatKrwMan(diffMan)} 적었습니다.`
        : `친구보다 ${formatKrwMan(diffMan)} 더 쌓았습니다.`
      : outcome === 'loss'
        ? friendNw < 0
          ? `친구보다 순자산 손실이 ${formatKrwMan(Math.abs(diffMan))} 더 컸습니다.`
          : `친구보다 ${formatKrwMan(Math.abs(diffMan))} 덜 쌓았습니다.`
        : '친구와 같은 순자산으로 생애를 마쳤습니다.';

  return (
    <div
      data-testid="il-challenge-comparison"
      data-challenge-outcome={outcome}
      className="mt-5 border border-[var(--il-dio-floor-line)] bg-[var(--il-tint-soft)]"
    >
      {/* Top Editorial Verdict Bar */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] px-3 py-2.5 sm:px-4">
        <h3 className="text-xs font-bold text-[var(--accent-ink)]">같은 출발선 친구와 비교</h3>
        <p
          data-testid="il-challenge-verdict"
          className={`break-keep text-[12.5px] font-bold sm:text-[13px] ${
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

      {/* Side-by-Side Illustrated Portrait Matchup */}
      <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)]">
        {/* Friend Column */}
        <div className="flex min-w-0 flex-col gap-2.5 p-3 sm:p-4">
          <div className="flex items-center gap-2.5">
            <InvestorLifeAvatarPortrait
              spec={friendPortraitSpec}
              size={40}
              testId="il-challenge-comp-friend-portrait"
              label="친구 최종 초상"
              className="h-9 w-9 shrink-0 sm:h-10 sm:w-10"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[var(--ink-muted)]">친구 기록</div>
              <div className="mt-0.5 text-[12px] font-semibold text-[var(--ink-secondary)] sm:text-[12.5px]">
                <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                  {challenge.finalAge}
                </span>
                {challenge.endReason === 'bankruptcy' ? '세 파산' : '세 완주'}
              </div>
            </div>
          </div>

          <div className="border-t border-[var(--border-hairline)] pt-2">
            <div className="text-[10.5px] text-[var(--ink-muted)]">최종 순자산</div>
            <div
              className={`mt-0.5 whitespace-nowrap tabular-num text-[13.5px] font-bold tracking-[-0.02em] sm:text-base ${
                challenge.finalNetWorthMan < 0
                  ? 'text-[var(--semantic-pressure)]'
                  : 'text-[var(--ink-secondary)]'
              }`}
            >
              <span className="sm:hidden">
                {formatKrwMan(challenge.finalNetWorthMan, { compact: true })}
              </span>
              <span className="hidden sm:inline">{formatKrwMan(challenge.finalNetWorthMan)}</span>
            </div>
            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-[2px] bg-[var(--il-dio-wall-alt)]">
              <div
                className="h-full rounded-[2px]"
                style={{
                  width: `${friendBarPct}%`,
                  backgroundColor:
                    challenge.finalNetWorthMan < 0
                      ? 'var(--semantic-pressure)'
                      : 'var(--il-dio-ink-soft)',
                }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1 border-t border-[var(--border-hairline)] pt-2 text-[11.5px] sm:text-xs">
            <div className="break-keep font-medium text-[var(--ink-secondary)]">
              {friendAxisLabel}
            </div>
            <div className="text-[var(--ink-muted)]">
              상위 <span className="font-mono-num font-semibold">{challenge.topPercentile}</span>%
            </div>
          </div>
        </div>

        {/* My Column */}
        <div className="flex min-w-0 flex-col gap-2.5 bg-[var(--surface-content)] p-3 sm:p-4">
          <div className="flex items-center gap-2.5">
            <InvestorLifeAvatarPortrait
              spec={resolvedMyPortraitSpec}
              size={40}
              testId="il-challenge-comp-my-portrait"
              label={`${myCharacterName ?? '내 캐릭터'} 최종 초상`}
              className="h-9 w-9 shrink-0 sm:h-10 sm:w-10"
            />
            <div className="min-w-0">
              <div className="truncate text-[11px] font-bold text-[var(--accent-ink)]">
                <span className="sm:hidden">{myCharacterName || '내 기록'}</span>
                <span className="hidden sm:inline">
                  {myCharacterName ? `내 기록 ${myCharacterName}` : '내 기록'}
                </span>
              </div>
              <div className="mt-0.5 text-[12px] font-semibold text-[var(--ink-primary)] sm:text-[12.5px]">
                <span className="font-mono-num font-bold">{myResult.finalAge}</span>
                {myResult.endReason === 'bankruptcy' ? '세 파산' : '세 완주'}
              </div>
            </div>
          </div>

          <div className="border-t border-[var(--border-hairline)] pt-2">
            <div className="text-[10.5px] text-[var(--ink-muted)]">최종 순자산</div>
            <div
              className={`mt-0.5 whitespace-nowrap tabular-num text-[13.5px] font-bold tracking-[-0.02em] sm:text-base ${
                myResult.finalNetWorthMan < 0
                  ? 'text-[var(--semantic-pressure)]'
                  : 'text-[var(--ink-primary)]'
              }`}
            >
              <span className="sm:hidden">
                {formatKrwMan(myResult.finalNetWorthMan, { compact: true })}
              </span>
              <span className="hidden sm:inline">{formatKrwMan(myResult.finalNetWorthMan)}</span>
            </div>
            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-[2px] bg-[var(--il-dio-wall-alt)]">
              <div
                className="h-full rounded-[2px]"
                style={{
                  width: `${myBarPct}%`,
                  backgroundColor:
                    myResult.finalNetWorthMan < 0
                      ? 'var(--semantic-pressure)'
                      : 'var(--accent-ink)',
                }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1 border-t border-[var(--border-hairline)] pt-2 text-[11.5px] sm:text-xs">
            <div className="break-keep font-semibold text-[var(--ink-primary)]">{myAxisLabel}</div>
            <div className="font-bold text-[var(--accent-ink)]">
              상위 <span className="font-mono-num">{myResult.estimatedTopPercentile}</span>%
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
