import { useEffect, useMemo, useRef, useState } from 'react';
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
  const wasRolledRef = useRef(hasRolled);
  const prevStartErrorActiveRef = useRef<boolean>(Boolean(startError && !startingPlay));
  const startLifeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const prevRolled = wasRolledRef.current;
    wasRolledRef.current = hasRolled;
    if (!prevRolled && hasRolled) {
      startLifeBtnRef.current?.focus({ preventScroll: true });
    }
  }, [hasRolled]);

  useEffect(() => {
    const wasErrorActive = prevStartErrorActiveRef.current;
    const isErrorActive = Boolean(startError && !startingPlay);
    prevStartErrorActiveRef.current = isErrorActive;
    if (
      !wasErrorActive &&
      isErrorActive &&
      typeof document !== 'undefined' &&
      (!document.activeElement || document.activeElement === document.body)
    ) {
      startLifeBtnRef.current?.focus({ preventScroll: true });
    }
  }, [startError, startingPlay]);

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
        <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col justify-center gap-3 py-0.5 text-center sm:gap-4 sm:py-1">
          <div className="space-y-3 sm:space-y-4">
            <div className="space-y-1 sm:space-y-1.5">
              <h2
                data-il-entry-heading
                className="font-editorial-serif break-keep text-[19px] font-bold leading-[1.3] tracking-[-0.02em] text-[var(--ink-primary)] [text-wrap:balance] sm:text-2xl"
              >
                이번 생은 몇 년도, 어느 동네에서 시작될까요
              </h2>
              <p
                data-il-entry-subtitle
                className="mx-auto max-w-md break-keep text-[12px] leading-relaxed text-[var(--ink-secondary)] [text-wrap:balance] sm:text-sm"
              >
                성별과 이름만 정하고 0세로 태어나면 선택에 따라 모습과 방 풍경이 함께 자랍니다.
              </p>
            </div>

            {/* Unified Panoramic Sunlit Nursery Room + Studio Controls + Mystery Starting Ledger */}
            <div>
              <InvestorLifeAvatarMaker
                avatar={avatar}
                customName={customName}
                mode="entry"
                onChangeAvatar={onChangeAvatar}
                onChangeCustomName={onChangeCustomName}
              />

              <div
                data-il-birth-preview
                className="mx-auto grid w-full max-w-[760px] grid-cols-3 divide-x divide-[var(--border-hairline)] border-x border-b border-[var(--il-dio-floor-line)] bg-[var(--il-tint-soft)] py-2 text-left sm:py-2.5"
              >
                <div className="px-2.5 sm:px-5">
                  <div className="text-[10.5px] text-[var(--ink-muted)] sm:text-[11px]">태어난 해</div>
                  <div className="mt-0.5 text-[12.5px] font-bold text-[var(--ink-primary)] sm:text-[13.5px]">
                    <span className="font-mono-num tracking-[0.06em]">????</span>년
                  </div>
                </div>
                <div className="px-2.5 sm:px-5">
                  <div className="text-[10.5px] text-[var(--ink-muted)] sm:text-[11px]">출생지</div>
                  <div className="mt-0.5 text-[12.5px] font-bold text-[var(--ink-primary)] sm:text-[13.5px]">
                    무작위 배정
                  </div>
                </div>
                <div className="px-2.5 sm:px-5">
                  <div className="text-[10.5px] text-[var(--ink-muted)] sm:text-[11px]">가정 형편</div>
                  <div className="mt-0.5 text-[12.5px] font-bold text-[var(--ink-primary)] sm:text-[13.5px]">
                    탄생 후 공개
                  </div>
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
                className="inline-flex w-full cursor-pointer items-center justify-center rounded-sm bg-[var(--ink-primary)] px-8 py-3 text-[14.5px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 sm:w-auto sm:py-3.5 sm:text-base"
              >
                대한민국에서 태어나기
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div data-testid="il-birth-card" className="flex flex-1 flex-col gap-3 sm:gap-4 lg:justify-center">
          <div
            data-il-birth-header
            className="flex shrink-0 items-center gap-2.5 border-b border-[var(--border-ink)] pb-2.5 sm:gap-3.5 sm:pb-3.5"
          >
            <InvestorLifeAvatarPortrait
              spec={newbornPortraitSpec}
              size={48}
              testId="il-birth-portrait"
              label={`${profile.characterName} 출생 초상`}
              className="h-10 w-10 shrink-0 sm:h-12 sm:w-12"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <div className="flex min-w-0 items-baseline gap-x-1.5 sm:gap-x-2">
                  <span className="shrink-0 text-[var(--accent-ink)]">출생 화첩</span>
                  <span data-testid="il-birth-name" className="truncate text-[var(--ink-primary)]">
                    {profile.characterName}
                  </span>
                  <span className="truncate text-[11px] font-medium text-[var(--ink-muted)] sm:text-xs sm:text-[var(--ink-secondary)]">
                    {getEraDisplayName(profile.birthYear)}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="il-birth-edit-avatar-toggle"
                  aria-expanded={editingRolledAvatar}
                  aria-controls={editingRolledAvatar ? 'il-avatar-maker-inline-panel' : undefined}
                  onClick={() => setEditingRolledAvatar((v) => !v)}
                  className="-my-2 inline-flex min-h-9 shrink-0 cursor-pointer items-center px-1 py-1.5 text-[11px] font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current sm:my-0 sm:min-h-0 sm:px-0 sm:py-0 sm:text-xs"
                >
                  {editingRolledAvatar ? '편집 닫기' : '성별 이름 변경'}
                </button>
              </div>
              <h2 className="font-editorial-serif mt-0.5 break-keep text-[15.5px] font-bold leading-[1.3] tracking-[-0.02em] text-[var(--ink-primary)] sm:mt-1 sm:text-[23px] sm:leading-[1.3]">
                <span data-testid="il-birth-year" className="font-mono-num">
                  {profile.birthYear}
                </span>
                년생 {adaptiveBirthCity} 출생
              </h2>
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

          {isChallengeBirth && initialChallenge && (
            <InvestorLifeChallengeBanner
              challenge={initialChallenge}
              birthYear={profile.birthYear}
              birthCityLabel={adaptiveBirthCity}
              birthTierShortLabel={currentTierMeta.shortLabel}
            />
          )}

          {/* Responsive Illustrated Birth Folio Spread:
              Mobile (< 1024px): Plate -> 2x2 Condition Grid -> 4-Axis Hair-Meters -> CTAs
              Desktop (>= 1024px): 2-Column Spread (Left 7-col Natural-Ratio Plate + Stats + CTAs | Right 5-col Warm Paper Birth Ledger) */}
          <div
            data-il-birth-spread
            className="flex flex-1 flex-col gap-3 sm:gap-4 lg:grid lg:flex-none lg:grid-cols-12 lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-6 lg:gap-y-4"
          >
            {/* Commemorative Birth Era Watercolor Illustration */}
            <div className="min-w-0 lg:col-span-7 lg:col-start-1 lg:row-start-1">
              <InvestorLifeScenePlate art={birthEraArt} variant="birth" priority={true} />
            </div>

            {/* Warm Tinted Editorial Birth Condition Ledger */}
            <div
              data-il-birth-grid
              className="grid grid-cols-2 border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)] lg:col-span-5 lg:col-start-8 lg:row-span-3 lg:row-start-1 lg:grid-cols-1 lg:border lg:border-[var(--il-dio-floor-line)] lg:bg-[var(--il-dio-wall)]"
            >
              {[
                {
                  label: '태어난 시대',
                  value: profile.cohortLabel,
                  desc: profile.familyBackdrop,
                  descTestId: 'il-birth-backdrop',
                  cellClass: 'border-r border-b border-[var(--border-hairline)] lg:border-r-0',
                },
                {
                  label: '출생 권역',
                  value: `${profile.birthRegionLabel} (${adaptiveBirthCity})`,
                  valueTestId: 'il-birth-region',
                  desc: adaptiveRegionSummary,
                  cellClass: 'border-b border-[var(--border-hairline)]',
                },
                {
                  label: '가정 형편',
                  value: `${profile.birthPercentileLabel} (${currentTierMeta.shortLabel})`,
                  valueTestId: 'il-birth-tier',
                  desc: adaptiveBirthTierSummary,
                  cellClass: 'border-r border-[var(--border-hairline)] lg:border-r-0 lg:border-b',
                },
                {
                  label: '타고난 기질',
                  value: profile.traitLabel,
                  desc: adaptiveTraitSummary,
                  cellClass: '',
                },
              ].map((cell) => (
                <div
                  key={cell.label}
                  data-il-birth-box
                  className={`${cell.cellClass} px-2 py-2 sm:px-4 sm:py-3.5 lg:px-4 lg:py-3`.trim()}
                >
                  <div className="text-[10.5px] font-semibold text-[var(--ink-muted)] sm:text-[11px]">
                    {cell.label}
                  </div>
                  <div
                    data-testid={cell.valueTestId}
                    className="mt-0.5 break-keep text-[12.5px] font-bold leading-[1.3] text-[var(--ink-primary)] sm:mt-1 sm:text-sm"
                  >
                    {cell.value}
                  </div>
                  <p
                    data-il-birth-desc
                    data-testid={cell.descTestId}
                    className="mt-1 break-keep text-[11px] leading-snug text-[var(--ink-secondary)] sm:mt-1.5 sm:text-xs sm:leading-relaxed"
                  >
                    {cell.desc}
                  </p>
                </div>
              ))}
            </div>

            {/* Initial 4-axis calm hair-meters */}
            <div
              data-il-birth-stats
              className="grid grid-cols-4 gap-2.5 pt-0.5 sm:gap-0 sm:divide-x sm:divide-[var(--border-hairline)] lg:col-span-7 lg:col-start-1 lg:row-start-2 lg:border-t lg:border-[var(--border-hairline)] lg:pt-3.5"
            >
              {STAT_KEYS.map((key, idx) => {
                const meta = getStatDisplay(key);
                return (
                  <div
                    key={key}
                    className={`min-w-0 ${idx === 0 ? 'sm:pr-3.5' : idx === STAT_KEYS.length - 1 ? 'sm:pl-3.5' : 'sm:px-3.5'}`}
                  >
                    <div className="flex items-baseline justify-between gap-1 text-[11px] sm:text-xs">
                      <span className="truncate font-semibold text-[var(--ink-secondary)]">
                        <span className="sm:hidden">{meta.shortLabel}</span>
                        <span className="hidden sm:inline">{meta.label}</span>
                      </span>
                      <span className="font-mono-num shrink-0 font-bold text-[var(--ink-primary)]">
                        {birthPreview.stats[key]}
                      </span>
                    </div>
                    <div className="mt-1 h-[3px] w-full overflow-hidden rounded-[2px] bg-[var(--il-dio-wall-alt)] sm:mt-1.5 sm:h-1">
                      <div
                        className={`h-full rounded-[2px] ${getStatToneClass(birthPreview.stats[key])}`}
                        style={{ width: `${birthPreview.stats[key]}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              data-il-birth-actions
              className="mt-auto flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 lg:col-span-7 lg:col-start-1 lg:row-start-3 lg:mt-0 lg:self-start lg:pt-0.5"
            >
              <button
                ref={startLifeBtnRef}
                type="button"
                data-testid="il-start-life-btn"
                disabled={startingPlay}
                onClick={onStartLife}
                className="inline-flex w-full cursor-pointer items-center justify-center rounded-sm bg-[var(--ink-primary)] px-7 py-3 text-[14.5px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 disabled:opacity-60 sm:w-auto sm:py-3.5"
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
                className="inline-flex w-full cursor-pointer items-center justify-center rounded-sm border border-[var(--border-strong)] bg-[var(--surface-content)] px-5 py-2.5 text-[13.5px] font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--il-dio-wall)] sm:w-auto sm:py-3.5 sm:text-sm"
              >
                {isChallengeBirth ? '다른 출발선으로 시작' : '다른 시대로 다시 태어나기'}
              </button>
              {startError && (
                <div
                  role="alert"
                  data-testid="il-start-error"
                  className="flex w-full items-stretch gap-2.5 border-y border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] px-3 py-2 text-left text-xs leading-snug"
                >
                  <span
                    aria-hidden="true"
                    className="w-0.5 shrink-0 self-stretch rounded-[2px] bg-[var(--semantic-pressure)]"
                  />
                  <span className="break-keep font-semibold text-[var(--semantic-pressure)]">
                    {startError}
                  </span>
                </div>
              )}
            </div>
          </div>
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
