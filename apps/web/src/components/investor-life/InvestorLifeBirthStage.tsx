import type { LifeArchiveStorage } from '../../lib/investor-life/archive-storage.js';
import { BIRTH_TIER_META, REGION_META } from '../../lib/investor-life/birth.js';
import type { BirthPreview } from '../../lib/investor-life/birth-preview.js';
import {
  getAdaptiveBirthTierSummary,
  getAdaptiveCityLabel,
  getAdaptiveRegionSummary,
  getAdaptiveStatLabels,
  getAdaptiveTraitSummary,
  getEraDisplayName,
} from '../../lib/investor-life/era-context.js';
import type { LifeStats } from '../../lib/investor-life/types.js';
import type { InvestorLifeChallengeShare } from '../../lib/share/share-codec.js';
import { InvestorLifeArchiveDrawer } from './InvestorLifeArchiveDrawer.tsx';
import { InvestorLifeChallengeBanner } from './InvestorLifeChallengeBanner.tsx';
import { getStatToneClass, STAT_KEYS } from './investor-life-ui-helpers.js';

export interface InvestorLifeBirthStageProps {
  hasRolled: boolean;
  birthPreview: BirthPreview;
  initialChallenge: InvestorLifeChallengeShare | null;
  startingPlay: boolean;
  startError: string | null;
  archive: LifeArchiveStorage;
  archiveOpen: boolean;
  onToggleArchive: () => void;
  onPrefetchRuntime: () => void;
  onRollBirth: () => void;
  onStartLife: () => void;
}

export function InvestorLifeBirthStage({
  hasRolled,
  birthPreview,
  initialChallenge,
  startingPlay,
  startError,
  archive,
  archiveOpen,
  onToggleArchive,
  onPrefetchRuntime,
  onRollBirth,
  onStartLife,
}: InvestorLifeBirthStageProps) {
  const profile = birthPreview.profile;
  const isChallengeBirth = Boolean(initialChallenge && profile.seed === initialChallenge.seed);
  const currentRegionMeta = REGION_META[profile.birthRegion];
  const currentTierMeta = BIRTH_TIER_META[profile.birthTier];
  const statLabelItems = getAdaptiveStatLabels('everyday');
  const adaptiveBirthCity = getAdaptiveCityLabel(profile.birthCityName, profile.birthYear);
  const adaptiveRegionSummary = getAdaptiveRegionSummary(
    profile.birthRegion,
    profile.birthYear,
    currentRegionMeta.summary,
  );
  const adaptiveBirthTierSummary = getAdaptiveBirthTierSummary(
    profile.birthTier,
    profile.birthYear,
    currentTierMeta.summary,
  );
  const adaptiveTraitSummary = getAdaptiveTraitSummary(
    profile.trait,
    profile.birthYear,
    profile.traitSummary,
  );

  const getStatDisplay = (key: keyof LifeStats): { label: string; shortLabel: string } => {
    const found = statLabelItems.find((item) => item.key === key);
    return found ? { label: found.label, shortLabel: found.shortLabel } : { label: key, shortLabel: key };
  };

  return (
    <div
      data-testid="il-birth-stage"
      className="flex flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 sm:p-8"
    >
      {!hasRolled ? (
        <div className="mx-auto flex w-full max-w-[64ch] flex-1 flex-col justify-between gap-6 py-2 text-center sm:justify-center sm:gap-7 sm:py-4">
          <div className="my-auto space-y-5 sm:my-0 sm:space-y-6">
            <div className="space-y-2.5 sm:space-y-3">
              <div className="text-xs font-semibold text-[var(--accent-ink)] lg:hidden">
                투자 인생 시뮬레이션
              </div>
              <h2 className="font-editorial-serif break-keep text-[23px] font-bold leading-[1.35] tracking-[-0.028em] text-[var(--ink-primary)] [text-wrap:balance] sm:text-[28px]">
                이번 생은 몇 년도, 어느 동네에서 시작될까요
              </h2>
              <p className="mx-auto max-w-[44ch] break-keep text-[14px] leading-[1.72] text-[var(--ink-secondary)] [text-wrap:balance] sm:text-[14.5px] sm:leading-[1.75]">
                태어날 해와 동네, 집안 형편은 고를 수 없습니다. 출발선은 정해져 나오지만 그다음 선택은 온전히 내 몫입니다.
              </p>
            </div>

            <div
              data-il-birth-preview
              className="flex flex-col gap-2.5 border-y border-[var(--border-hairline)] py-4 text-left sm:grid sm:grid-cols-3 sm:gap-4"
            >
              <div className="flex items-baseline justify-between gap-3 sm:block">
                <div className="text-[12px] text-[var(--ink-muted)] sm:text-[11.5px]">태어난 해</div>
                <div className="text-[14px] font-bold text-[var(--ink-secondary)] sm:mt-0.5">
                  <span className="font-mono-num tracking-[0.06em]">????</span>년
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-3 sm:block">
                <div className="text-[12px] text-[var(--ink-muted)] sm:text-[11.5px]">출생지</div>
                <div className="text-[14px] font-bold text-[var(--ink-secondary)] sm:mt-0.5">
                  비공개
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-3 sm:block">
                <div className="text-[12px] text-[var(--ink-muted)] sm:text-[11.5px]">가정 형편</div>
                <div className="text-[14px] font-bold text-[var(--ink-secondary)] sm:mt-0.5">
                  탄생 후 확인
                </div>
              </div>
            </div>
          </div>

          <div className="pt-1">
            <button
              type="button"
              data-testid="il-birth-btn"
              onPointerEnter={onPrefetchRuntime}
              onFocus={onPrefetchRuntime}
              onClick={onRollBirth}
              className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl bg-[var(--ink-primary)] px-7 py-3.5 text-[15px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 sm:w-auto"
            >
              대한민국에서 태어나기
            </button>
          </div>
        </div>
      ) : (
        <div data-testid="il-birth-card" className="flex flex-1 flex-col gap-4 sm:gap-6">
          <div
            data-il-birth-header
            className="flex shrink-0 flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-ink)] pb-3 sm:pb-4"
          >
            <div>
              <div className="flex flex-wrap items-baseline gap-x-2 text-xs font-semibold">
                <span className="text-[var(--accent-ink)]">출생 기록</span>
                <span data-testid="il-birth-name" className="text-[var(--ink-primary)]">
                  {profile.characterName}
                </span>
              </div>
              <h2 className="font-editorial-serif mt-0.5 break-keep text-[20px] font-bold leading-[1.32] text-[var(--ink-primary)] sm:mt-1 sm:text-[26px] sm:leading-[1.35]">
                <span data-testid="il-birth-year" className="font-mono-num">
                  {profile.birthYear}
                </span>
                년생 {adaptiveBirthCity} 출생
              </h2>
            </div>
            <div className="text-xs font-semibold text-[var(--ink-secondary)]">
              {getEraDisplayName(profile.birthYear)}
            </div>
          </div>

          {isChallengeBirth && initialChallenge && (
            <InvestorLifeChallengeBanner
              challenge={initialChallenge}
              birthYear={profile.birthYear}
              birthCityLabel={adaptiveBirthCity}
              birthTierShortLabel={currentTierMeta.shortLabel}
            />
          )}

          <div className="my-auto flex flex-col gap-3.5 sm:gap-5 lg:my-0">
            <div data-il-birth-grid className="grid grid-cols-2 gap-2.5 sm:gap-4">
              <div data-il-birth-box className="rounded-xl bg-[var(--surface-recessed)] p-3 sm:p-4">
                <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                  태어난 시대
                </div>
                <div className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[16px]">
                  {profile.cohortLabel}
                </div>
                <p
                  data-il-birth-desc
                  data-testid="il-birth-backdrop"
                  className="mt-1 break-keep text-[11.5px] leading-[1.5] text-[var(--ink-secondary)] sm:mt-1.5 sm:text-[13px] sm:leading-[1.6]"
                >
                  {profile.familyBackdrop}
                </p>
              </div>

              <div data-il-birth-box className="rounded-xl bg-[var(--surface-recessed)] p-3 sm:p-4">
                <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                  출생 권역
                </div>
                <div
                  data-testid="il-birth-region"
                  className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[16px]"
                >
                  {profile.birthRegionLabel} ({adaptiveBirthCity})
                </div>
                <p
                  data-il-birth-desc
                  className="mt-1 break-keep text-[11.5px] leading-[1.5] text-[var(--ink-secondary)] sm:mt-1.5 sm:text-[13px] sm:leading-[1.6]"
                >
                  {adaptiveRegionSummary}
                </p>
              </div>

              <div data-il-birth-box className="rounded-xl bg-[var(--surface-recessed)] p-3 sm:p-4">
                <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                  가정 형편
                </div>
                <div
                  data-testid="il-birth-tier"
                  className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[16px]"
                >
                  {profile.birthPercentileLabel} ({currentTierMeta.shortLabel})
                </div>
                <p
                  data-il-birth-desc
                  className="mt-1 break-keep text-[11.5px] leading-[1.5] text-[var(--ink-secondary)] sm:mt-1.5 sm:text-[13px] sm:leading-[1.6]"
                >
                  {adaptiveBirthTierSummary}
                </p>
              </div>

              <div data-il-birth-box className="rounded-xl bg-[var(--surface-recessed)] p-3 sm:p-4">
                <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                  타고난 기질
                </div>
                <div className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[16px]">
                  {profile.traitLabel}
                </div>
                <p
                  data-il-birth-desc
                  className="mt-1 break-keep text-[11.5px] leading-[1.5] text-[var(--ink-secondary)] sm:mt-1.5 sm:text-[13px] sm:leading-[1.6]"
                >
                  {adaptiveTraitSummary}
                </p>
              </div>
            </div>

            {/* Initial 4-axis preview */}
            <div
              data-il-birth-stats
              className="grid grid-cols-4 gap-2 border-t border-[var(--border-hairline)] pt-3 sm:gap-4 sm:pt-4"
            >
              {STAT_KEYS.map((key) => {
                const meta = getStatDisplay(key);
                return (
                  <div key={key} className="min-w-0">
                    <div className="flex items-baseline justify-between gap-0.5 text-[11px] sm:text-xs">
                      <span className="truncate font-semibold text-[var(--ink-secondary)]">
                        <span className="sm:hidden">{meta.shortLabel}</span>
                        <span className="hidden sm:inline">{meta.label}</span>
                      </span>
                      <span className="font-mono-num shrink-0 font-bold text-[var(--ink-primary)]">
                        {birthPreview.stats[key]}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)] sm:mt-1.5">
                      <div
                        className={`h-full rounded-full ${getStatToneClass(birthPreview.stats[key])}`}
                        style={{ width: `${birthPreview.stats[key]}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            data-il-birth-actions
            className="mt-auto flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 lg:mt-0"
          >
            <button
              type="button"
              data-testid="il-start-life-btn"
              disabled={startingPlay}
              onClick={onStartLife}
              className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl bg-[var(--ink-primary)] px-6 py-3.5 text-[14.5px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 disabled:opacity-60 sm:w-auto"
            >
              {startingPlay
                ? '인생 준비 중'
                : isChallengeBirth
                  ? '같은 조건으로 도전하기'
                  : '0세부터 살아보기'}
            </button>
            <button
              type="button"
              data-testid="il-reroll-btn"
              onClick={onRollBirth}
              className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-content)] px-5 py-2.5 text-[13.5px] font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--surface-recessed)] sm:w-auto sm:py-3.5 sm:text-[14px]"
            >
              {isChallengeBirth ? '다른 출발선으로 시작' : '다른 시대로 다시 태어나기'}
            </button>
          </div>
          {startError && (
            <p
              role="alert"
              data-testid="il-start-error"
              className="break-keep text-xs font-medium text-[var(--semantic-pressure)]"
            >
              {startError}
            </p>
          )}
        </div>
      )}

      <div data-il-archive-wrap className="mt-4 shrink-0 sm:mt-6 lg:mt-auto lg:pt-6">
        <InvestorLifeArchiveDrawer
          archive={archive}
          open={archiveOpen}
          onToggle={onToggleArchive}
        />
      </div>
    </div>
  );
}
