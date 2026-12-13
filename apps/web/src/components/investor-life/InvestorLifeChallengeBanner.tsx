import { useMemo } from 'react';
import {
  derivePortraitSpec,
  deriveSeedAvatar,
  sanitizeAvatarCustomization,
} from '../../lib/investor-life/avatar-diorama.js';
import { formatKrwMan } from '../../lib/investor-life/birth.js';
import { LIFE_AXIS_LABELS } from '../../lib/investor-life/era-context.js';
import type { InvestorLifeChallengeShare } from '../../lib/share/share-codec.js';
import { InvestorLifeAvatarPortrait } from './InvestorLifePortraitSvg.tsx';

export interface InvestorLifeChallengeBannerProps {
  challenge: InvestorLifeChallengeShare;
  birthYear: number;
  birthCityLabel: string;
  birthTierShortLabel: string;
}

export function InvestorLifeChallengeBanner({
  challenge,
  birthYear,
  birthCityLabel,
  birthTierShortLabel,
}: InvestorLifeChallengeBannerProps) {
  const axisLabel = LIFE_AXIS_LABELS[challenge.lifeAxis];
  const challengerPortraitSpec = useMemo(() => {
    const avatar = challenge.avatar
      ? sanitizeAvatarCustomization(challenge.avatar)
      : deriveSeedAvatar(challenge.seed);
    return derivePortraitSpec({
      avatar,
      age: challenge.finalAge,
      year: birthYear + challenge.finalAge,
      bioAugmentLevel: challenge.endReason === 'cyber_transcendence' ? 2 : 0,
      lifeAxis: challenge.lifeAxis,
    });
  }, [challenge, birthYear]);

  return (
    <div
      data-testid="il-challenge-banner"
      className="flex flex-col gap-2 border-y border-[var(--border-hairline)] py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-3"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <InvestorLifeAvatarPortrait
          spec={challengerPortraitSpec}
          size={38}
          testId="il-challenge-portrait"
          label="도전장 친구 캐릭터 초상"
          className="h-[36px] w-[36px] sm:h-[40px] sm:w-[40px]"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
            <span className="font-bold text-[var(--accent-ink)]">친구 도전장</span>
            <span className="text-[var(--ink-secondary)]">
              <span className="font-mono-num">{birthYear}</span>년생 {birthCityLabel}{' '}
              {birthTierShortLabel}
            </span>
          </div>
          <p className="mt-0.5 break-keep text-[12.5px] leading-[1.5] text-[var(--ink-primary)] sm:text-[13px]">
            친구 기록 <strong className="font-mono-num">{challenge.finalAge}</strong>
            <strong>세 {axisLabel}</strong>, 최종 순자산{' '}
            <strong className="tabular-num">{formatKrwMan(challenge.finalNetWorthMan)}</strong> (상위{' '}
            <span className="font-mono-num font-bold">{challenge.topPercentile}</span>%)
          </p>
        </div>
      </div>
      <div className="shrink-0 text-[11.5px] font-medium text-[var(--ink-muted)]">
        같은 조건으로 내 선택 비교
      </div>
    </div>
  );
}
