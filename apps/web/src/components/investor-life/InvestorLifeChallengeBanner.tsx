import { useMemo } from 'react';
import { derivePortraitSpec } from '../../lib/investor-life/avatar-birth-core.js';
import {
  deriveSeedAvatar,
  sanitizeAvatarCustomization,
} from '../../lib/investor-life/avatar-catalog.js';
import { formatKrwMan } from '../../lib/investor-life/birth.js';
import { LIFE_AXIS_LABELS } from '../../lib/investor-life/era-birth-helpers.js';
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

  const isDeficitChallenge = challenge.finalNetWorthMan < 0;
  const targetNetWorthToneCls = isDeficitChallenge
    ? 'text-[var(--semantic-pressure)]'
    : 'text-[var(--ink-primary)]';

  return (
    <div
      data-testid="il-challenge-banner"
      className="flex items-stretch gap-2.5 border border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] px-2.5 py-2 sm:gap-3.5 sm:px-4 sm:py-3"
    >
      <span
        aria-hidden="true"
        className="w-0.5 shrink-0 self-stretch rounded-[2px] bg-[var(--brand-coral)]"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <InvestorLifeAvatarPortrait
            spec={challengerPortraitSpec}
            size={38}
            testId="il-challenge-portrait"
            label="도전장 친구 캐릭터 초상"
            className="h-9 w-9 shrink-0 sm:h-10 sm:w-10"
          />
          <div className="min-w-0">
            <div className="flex items-baseline gap-x-1.5 text-xs sm:gap-x-2">
              <span className="shrink-0 font-bold text-[var(--accent-ink)]">친구 도전장</span>
              <span className="min-w-0 truncate text-[11px] text-[var(--ink-secondary)] sm:text-xs">
                <span className="font-mono-num">{birthYear}</span>년생 {birthCityLabel}{' '}
                {birthTierShortLabel}
              </span>
            </div>
            <p className="mt-0.5 break-keep text-[11.5px] leading-[1.4] text-[var(--ink-primary)] sm:text-[13.5px] sm:leading-normal">
              <span className="font-editorial-serif font-bold">
                <span className="font-mono-num">{challenge.finalAge}</span>세 {axisLabel}
              </span>
              <span className="sm:hidden">
                , 순자산{' '}
                <strong className={`tabular-num whitespace-nowrap ${targetNetWorthToneCls}`}>
                  {formatKrwMan(challenge.finalNetWorthMan, { compact: true })}
                </strong>{' '}
                <span className="whitespace-nowrap">
                  (상위 <span className="font-mono-num font-bold">{challenge.topPercentile}</span>%)
                </span>
              </span>
            </p>
          </div>
        </div>
        <div className="shrink-0 sm:border-l sm:border-[var(--il-dio-floor-line)] sm:pl-4 sm:text-right">
          <div className="hidden sm:block">
            <div className="text-[10.5px] font-medium text-[var(--ink-muted)]">친구 목표 순자산</div>
            <div className="mt-0.5 flex items-baseline justify-end gap-1.5 tabular-num">
              <strong
                data-testid="il-challenge-target-nw"
                className={`whitespace-nowrap text-[14.5px] font-bold tracking-[-0.02em] ${targetNetWorthToneCls}`}
              >
                {formatKrwMan(challenge.finalNetWorthMan)}
              </strong>
              <span className="whitespace-nowrap text-[11.5px] font-semibold text-[var(--accent-ink)]">
                상위 <span className="font-mono-num">{challenge.topPercentile}</span>%
              </span>
            </div>
          </div>
          <div
            data-il-challenge-sub
            className="text-[11px] font-medium text-[var(--ink-muted)] sm:hidden"
          >
            같은 조건으로 내 선택 비교
          </div>
        </div>
      </div>
    </div>
  );
}
