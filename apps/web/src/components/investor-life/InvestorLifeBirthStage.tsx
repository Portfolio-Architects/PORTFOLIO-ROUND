import { useMemo, useState } from 'react';
import type { LifeArchiveStorage } from '../../lib/investor-life/archive-storage.js';
import {
  derivePortraitSpec,
  type AvatarCustomization,
} from '../../lib/investor-life/avatar-diorama.js';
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
import { resolveBirthPreviewSceneArt } from '../../lib/investor-life/scene-art.js';
import type { LifeStats } from '../../lib/investor-life/types.js';
import type { InvestorLifeChallengeShare } from '../../lib/share/share-codec.js';
import { InvestorLifeArchiveDrawer } from './InvestorLifeArchiveDrawer.tsx';
import { InvestorLifeAvatarMaker, type AvatarUpdater } from './InvestorLifeAvatarMaker.tsx';
import { InvestorLifeChallengeBanner } from './InvestorLifeChallengeBanner.tsx';
import { InvestorLifeAvatarPortrait } from './InvestorLifePortraitSvg.tsx';
import { getStatToneClass, STAT_KEYS } from './investor-life-ui-helpers.js';
import { InvestorLifeScenePlate } from './InvestorLifeScenePlate.tsx';

export interface InvestorLifeBirthStageProps {
  hasRolled: boolean;
  birthPreview: BirthPreview;
  autoNameHint: string;
  avatar: AvatarCustomization;
  customName: string;
  initialChallenge: InvestorLifeChallengeShare | null;
  startingPlay: boolean;
  startError: string | null;
  archive: LifeArchiveStorage;
  archiveOpen: boolean;
  onChangeAvatar: (next: AvatarUpdater) => void;
  onChangeCustomName: (next: string) => void;
  onToggleArchive: () => void;
  onPrefetchRuntime: () => void;
  onRollBirth: () => void;
  onStartLife: () => void;
}

export function InvestorLifeBirthStage({
  hasRolled,
  birthPreview,
  autoNameHint,
  avatar,
  customName,
  initialChallenge,
  startingPlay,
  startError,
  archive,
  archiveOpen,
  onChangeAvatar,
  onChangeCustomName,
  onToggleArchive,
  onPrefetchRuntime,
  onRollBirth,
  onStartLife,
}: InvestorLifeBirthStageProps) {
  const [editingRolledAvatar, setEditingRolledAvatar] = useState(false);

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

  const birthEraArt = resolveBirthPreviewSceneArt(profile.birthYear, adaptiveBirthCity);
  const newbornPortraitSpec = useMemo(
    () =>
      derivePortraitSpec({
        avatar,
        age: 0,
        year: profile.birthYear,
        career: 'infant',
        mood: 'joy',
      }),
    [avatar, profile.birthYear],
  );

  const getStatDisplay = (key: keyof LifeStats): { label: string; shortLabel: string } => {
    const found = statLabelItems.find((item) => item.key === key);
    return found
      ? { label: found.label, shortLabel: found.shortLabel }
      : { label: key, shortLabel: key };
  };

  return (
    <div
      data-testid="il-birth-stage"
      className="il-folio-sheet flex flex-col border-t-2 border-t-[var(--border-ink)] border-x border-b border-[var(--border-hairline)] bg-[var(--surface-content)] px-4 py-4 sm:px-8 sm:py-6"
    >
      {!hasRolled ? (
        <div className="mx-auto flex w-full max-w-[780px] flex-1 flex-col justify-between gap-3 py-0.5 text-center sm:justify-center sm:gap-4 sm:py-1">
          <div className="mt-2 mb-auto space-y-3 sm:my-0 sm:space-y-4">
            <div className="space-y-1 sm:space-y-1.5">
              <div className="text-xs font-semibold text-[var(--accent-ink)] lg:hidden">
                투자 인생 시뮬레이션
              </div>
              <h2
                data-il-entry-heading
                className="font-editorial-serif break-keep text-[20px] font-bold leading-[1.3] tracking-[-0.028em] text-[var(--ink-primary)] [text-wrap:balance] sm:text-[25px]"
              >
                이번 생은 몇 년도, 어느 동네에서 시작될까요
              </h2>
              <p
                data-il-entry-subtitle
                className="mx-auto max-w-[50ch] break-keep text-[12.5px] leading-[1.58] text-[var(--ink-secondary)] [text-wrap:balance] sm:text-[14px] sm:leading-[1.68]"
              >
                성별과 이름만 정하고 0세로 태어나 보세요. 어떤 삶을 선택하느냐에 따라 모습과 집이 함께 변합니다.
              </p>
            </div>

            {/* 5-Second Quick Character Maker */}
            <InvestorLifeAvatarMaker
              avatar={avatar}
              customName={customName}
              mode="entry"
              onChangeAvatar={onChangeAvatar}
              onChangeCustomName={onChangeCustomName}
            />

            <div
              data-il-birth-preview
              className="mx-auto grid max-w-[660px] grid-cols-3 divide-x divide-[var(--border-hairline)] border-b border-[var(--border-hairline)] pb-2.5 text-left sm:pb-3"
            >
              <div className="pr-2.5 sm:pr-4">
                <div className="text-[11px] text-[var(--ink-muted)] sm:text-[11.5px]">태어난 해</div>
                <div className="mt-0.5 text-[13px] font-bold text-[var(--ink-secondary)] sm:text-[14px]">
                  <span className="font-mono-num tracking-[0.06em]">????</span>년
                </div>
              </div>
              <div className="px-2.5 sm:px-4">
                <div className="text-[11px] text-[var(--ink-muted)] sm:text-[11.5px]">출생지</div>
                <div className="mt-0.5 text-[13px] font-bold text-[var(--ink-secondary)] sm:text-[14px]">
                  비공개
                </div>
              </div>
              <div className="pl-2.5 sm:pl-4">
                <div className="text-[11px] text-[var(--ink-muted)] sm:text-[11.5px]">가정 형편</div>
                <div className="mt-0.5 text-[13px] font-bold text-[var(--ink-secondary)] sm:text-[14px]">
                  탄생 후 확인
                </div>
              </div>
            </div>

            <div className="pt-0.5">
              <button
                type="button"
                data-testid="il-birth-btn"
                onPointerEnter={onPrefetchRuntime}
                onFocus={onPrefetchRuntime}
                onClick={onRollBirth}
                className="inline-flex w-full cursor-pointer items-center justify-center rounded-sm bg-[var(--ink-primary)] px-7 py-3 text-[14.5px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 sm:w-auto sm:py-3.5 sm:text-[15px]"
              >
                대한민국에서 태어나기
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div data-testid="il-birth-card" className="flex flex-1 flex-col gap-3 sm:gap-4">
          <div
            data-il-birth-header
            className="flex shrink-0 items-center justify-between gap-2.5 border-b border-[var(--border-ink)] pb-2.5 sm:pb-3.5"
          >
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
              <InvestorLifeAvatarPortrait
                spec={newbornPortraitSpec}
                size={46}
                testId="il-birth-portrait"
                label={`${profile.characterName} 출생 초상`}
                className="h-[40px] w-[40px] sm:h-[48px] sm:w-[48px]"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 text-xs font-semibold">
                  <span className="text-[var(--accent-ink)]">출생 기록</span>
                  <span data-testid="il-birth-name" className="text-[var(--ink-primary)]">
                    {profile.characterName}
                  </span>
                </div>
                <h2 className="font-editorial-serif mt-0.5 break-keep text-[19px] font-bold leading-[1.28] text-[var(--ink-primary)] sm:mt-1 sm:text-[24px] sm:leading-[1.32]">
                  <span data-testid="il-birth-year" className="font-mono-num">
                    {profile.birthYear}
                  </span>
                  년생 {adaptiveBirthCity} 출생
                </h2>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                {getEraDisplayName(profile.birthYear)}
              </span>
              <button
                type="button"
                data-testid="il-birth-edit-avatar-toggle"
                aria-expanded={editingRolledAvatar}
                onClick={() => setEditingRolledAvatar((v) => !v)}
                className="cursor-pointer text-[11px] font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current"
              >
                {editingRolledAvatar ? '편집 닫기' : '성별 이름 변경'}
              </button>
            </div>
          </div>

          {editingRolledAvatar && (
            <InvestorLifeAvatarMaker
              avatar={avatar}
              customName={customName}
              autoNameHint={autoNameHint}
              mode="inline"
              onChangeAvatar={onChangeAvatar}
              onChangeCustomName={onChangeCustomName}
            />
          )}

          {/* Commemorative Birth Era Watercolor Illustration */}
          <InvestorLifeScenePlate art={birthEraArt} variant="birth" priority={true} />

          {isChallengeBirth && initialChallenge && (
            <InvestorLifeChallengeBanner
              challenge={initialChallenge}
              birthYear={profile.birthYear}
              birthCityLabel={adaptiveBirthCity}
              birthTierShortLabel={currentTierMeta.shortLabel}
            />
          )}

          {/* 2x2 Hairline Editorial Birth Ledger (Zero Shaded Rounded Boxes) */}
          <div className="my-auto flex flex-col gap-3 sm:gap-4 lg:my-0">
            <div
              data-il-birth-grid
              className="grid grid-cols-2 border-y border-[var(--border-hairline)]"
            >
              <div
                data-il-birth-box
                className="border-r border-b border-[var(--border-hairline)] py-2.5 pr-3 sm:py-3.5 sm:pr-5"
              >
                <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                  태어난 시대
                </div>
                <div className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[15.5px]">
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

              <div
                data-il-birth-box
                className="border-b border-[var(--border-hairline)] py-2.5 pl-3 sm:py-3.5 sm:pl-5"
              >
                <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                  출생 권역
                </div>
                <div
                  data-testid="il-birth-region"
                  className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[15.5px]"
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

              <div
                data-il-birth-box
                className="border-r border-[var(--border-hairline)] py-2.5 pr-3 sm:py-3.5 sm:pr-5"
              >
                <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                  가정 형편
                </div>
                <div
                  data-testid="il-birth-tier"
                  className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[15.5px]"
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

              <div data-il-birth-box className="py-2.5 pl-3 sm:py-3.5 sm:pl-5">
                <div className="text-[11px] font-semibold text-[var(--ink-muted)] sm:text-[11.5px]">
                  타고난 기질
                </div>
                <div className="mt-0.5 break-keep text-[13.5px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:mt-1 sm:text-[15.5px]">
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
              className="grid grid-cols-4 gap-2 pt-0.5 sm:gap-0 sm:divide-x sm:divide-[var(--border-hairline)]"
            >
              {STAT_KEYS.map((key, idx) => {
                const meta = getStatDisplay(key);
                return (
                  <div
                    key={key}
                    className={`min-w-0 ${idx === 0 ? 'sm:pr-4' : idx === STAT_KEYS.length - 1 ? 'sm:pl-4' : 'sm:px-4'}`}
                  >
                    <div className="flex items-baseline justify-between gap-0.5 text-[11px] sm:text-xs">
                      <span className="truncate font-semibold text-[var(--ink-secondary)]">
                        <span className="sm:hidden">{meta.shortLabel}</span>
                        <span className="hidden sm:inline">{meta.label}</span>
                      </span>
                      <span className="font-mono-num shrink-0 font-bold text-[var(--ink-primary)]">
                        {birthPreview.stats[key]}
                      </span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden bg-[var(--surface-recessed)] sm:mt-1.5 sm:h-[5px]">
                      <div
                        className={`h-full ${getStatToneClass(birthPreview.stats[key])}`}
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
              className="inline-flex w-full cursor-pointer items-center justify-center rounded-sm bg-[var(--ink-primary)] px-6 py-3 text-[14.5px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 disabled:opacity-60 sm:w-auto sm:py-3.5"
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
              className="inline-flex w-full cursor-pointer items-center justify-center rounded-sm border border-[var(--border-strong)] bg-[var(--surface-content)] px-5 py-2.5 text-[13.5px] font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--surface-recessed)] sm:w-auto sm:py-3.5 sm:text-[14px]"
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

      <div data-il-archive-wrap className="mt-3.5 shrink-0 sm:mt-5 lg:mt-auto lg:pt-5">
        <InvestorLifeArchiveDrawer
          archive={archive}
          open={archiveOpen}
          onToggle={onToggleArchive}
        />
      </div>
    </div>
  );
}
