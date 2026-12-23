import { useId, useMemo } from 'react';
import {
  isKoreanWarYear,
  type DioramaSceneSpec,
  type DioramaStageLocation,
  type StageHoverPreview,
} from '../../lib/investor-life/avatar-diorama.js';
import { STAGE_LOCATION_ARIA_LABELS } from '../../lib/investor-life/diorama-stage-locations.js';
import {
  buildDioramaSvgTree,
  DIORAMA_CSS_PALETTE,
  DIORAMA_VIEWBOX,
} from '../../lib/investor-life/diorama-svg-builder.js';
import { getHabitTotalCount } from '../../lib/investor-life/habit-traces.js';
import { renderSvgNode, sanitizeClipId } from './InvestorLifePortraitSvg.tsx';

export type DioramaStageVariant = 'living' | 'play' | 'hub' | 'album' | 'modal';

export interface InvestorLifeDioramaStageProps {
  spec: DioramaSceneSpec;
  variant: DioramaStageVariant;
  hoverPreview?: StageHoverPreview | null;
  showCaption?: boolean;
  className?: string;
  testId?: string;
}

const HOVER_VENUE_GLYPH_PATH: Readonly<Record<DioramaStageLocation, string>> = {
  home: 'M 4 12 L 12 5 L 20 12 M 6.5 10.5 V 19 H 17.5 V 10.5',
  school: 'M 3.5 9.5 L 12 5.5 L 20.5 9.5 L 12 13.5 Z M 6.5 11.5 V 16.5 C 9 18.5 15 18.5 17.5 16.5 V 11.5',
  office: 'M 5.5 20 V 5.5 H 14.5 V 20 M 14.5 10.5 H 18.5 V 20 M 8.5 8.5 H 11.5 M 8.5 12 H 11.5 M 8.5 15.5 H 11.5',
  market_floor: 'M 4 18 H 20 M 5 15 L 9.5 11 L 13 13 L 19 6.5 M 15.5 6.5 H 19 V 10',
  cafe_street: 'M 5 11 H 15.5 V 15.5 C 15.5 18 13.5 19.5 10.25 19.5 C 7 19.5 5 18 5 15.5 Z M 15.5 12 H 18 C 19.4 12 19.4 15.5 18 15.5 H 15.5 M 8.5 8.5 Q 7.5 6.5 9 5 M 12 8.5 Q 11 6.5 12.5 5',
  park_gym: 'M 4.5 12 H 19.5 M 6.5 8.5 V 15.5 M 17.5 8.5 V 15.5 M 4.5 10 V 14 M 19.5 10 V 14',
  clinic: 'M 12 5.5 V 18.5 M 5.5 12 H 18.5 M 4.5 4.5 H 19.5 V 19.5 H 4.5 Z',
  airport: 'M 4 15.5 L 20 8.5 L 13.5 13.5 L 15 18.5 L 11.5 14.5 Z',
  contract_office: 'M 8.5 14.5 A 3.5 3.5 0 1 1 8.5 7.5 A 3.5 3.5 0 1 1 8.5 14.5 Z M 12 11 H 20 M 16.5 11 V 14.5 M 19.5 11 V 13.5',
  banquet: 'M 5.5 19.5 V 11 C 5.5 6.8 18.5 6.8 18.5 11 V 19.5 M 9 7.5 L 12 4.5 L 15 7.5',
  bio_lab: 'M 7.5 4.5 C 16.5 8.5 7.5 15.5 16.5 19.5 M 16.5 4.5 C 7.5 8.5 16.5 15.5 7.5 19.5 M 9.5 8.5 H 14.5 M 9.5 15.5 H 14.5',
};

const PRE_1975_MARKET_GLYPH_PATH =
  'M 12 5 V 19 M 6 9 H 18 M 4.5 14 L 6 9 L 7.5 14 Z M 16.5 14 L 18 9 L 19.5 14 Z M 8 19 H 16';

export function InvestorLifeDioramaStage({
  spec,
  variant,
  hoverPreview = null,
  showCaption = false,
  className = '',
  testId = 'il-diorama-stage',
}: InvestorLifeDioramaStageProps) {
  const rawId = useId();
  const clipId = sanitizeClipId(rawId, 'il-dio');
  const isLiving = variant === 'living' || variant === 'play' || variant === 'hub';

  // Archival album & modal cuts strictly preserve the calm evolving home base
  const effectiveSpec = useMemo<DioramaSceneSpec>(() => {
    if (isLiving) return spec;
    return {
      ...spec,
      location: 'home',
      fx: 'none',
      camera: 'wide',
      reaction: null,
    };
  }, [isLiving, spec]);

  const nodes = useMemo(
    () => buildDioramaSvgTree(effectiveSpec, DIORAMA_CSS_PALETTE, clipId),
    [effectiveSpec, clipId],
  );

  const activeHover = isLiving ? hoverPreview : null;
  const isPreStock = effectiveSpec.year < 1975;
  const effectiveFx =
    isPreStock && effectiveSpec.fx === 'chart_surge'
      ? 'focus_sparks'
      : isPreStock && effectiveSpec.fx === 'chart_crash'
        ? 'storm_flash'
        : effectiveSpec.fx;
  const rawPose = effectiveSpec.ageStage === 'baby' ? 'stand' : (effectiveSpec.reaction?.pose ?? 'stand');
  const effectivePose = isPreStock && rawPose === 'chart_check' ? 'desk_work' : rawPose;
  const rawLighting = effectiveSpec.reaction?.lighting ?? 'default';
  const effectiveLighting = isPreStock && rawLighting === 'screen_glow' ? 'cozy_lamp' : rawLighting;
  const hoverGlyphPath = activeHover
    ? isPreStock && activeHover.location === 'market_floor'
      ? PRE_1975_MARKET_GLYPH_PATH
      : HOVER_VENUE_GLYPH_PATH[activeHover.location]
    : '';
  const companionCount = (effectiveSpec.hasPartnerInHome ? 1 : 0) + (effectiveSpec.hasYoungChild ? 1 : 0);
  const habitTotal = getHabitTotalCount(effectiveSpec.habitTraces);
  const locationAria = STAGE_LOCATION_ARIA_LABELS[effectiveSpec.location];
  const ariaLabel =
    effectiveSpec.location === 'home'
      ? `${effectiveSpec.year}년 ${effectiveSpec.age}세 ${effectiveSpec.ageStageLabel} ${effectiveSpec.eraDisplayName} ${effectiveSpec.housingLabel} 캐릭터와 방 무대`
      : `${effectiveSpec.year}년 ${effectiveSpec.age}세 ${effectiveSpec.ageStageLabel} ${effectiveSpec.eraDisplayName} ${locationAria}`;

  const svgElement = (
    <svg
      viewBox={DIORAMA_VIEWBOX}
      role="img"
      aria-label={ariaLabel}
      preserveAspectRatio="xMidYMid meet"
      className="il-diorama-svg block h-full w-full overflow-visible"
    >
      {nodes.map((node, idx) => renderSvgNode(node, `d-${idx}`))}
    </svg>
  );

  return (
    <figure
      data-testid={testId}
      data-il-diorama-stage
      data-il-diorama-variant={variant}
      data-country-id={effectiveSpec.countryId}
      data-age-stage={effectiveSpec.ageStage}
      data-era-window={effectiveSpec.eraWindow}
      data-room-tier={effectiveSpec.roomTier}
      data-stage-location={effectiveSpec.location}
      data-stage-era-tier={effectiveSpec.eraTier}
      data-stage-fx={effectiveFx}
      data-stage-camera={effectiveSpec.camera}
      data-scene-cut-key={effectiveSpec.sceneCutKey}
      data-hover-location={activeHover?.location ?? 'none'}
      data-hover-lighting={activeHover?.lighting ?? 'none'}
      data-outfit={effectiveSpec.outfit}
      data-stance={effectiveSpec.stanceId}
      data-fatigue={effectiveSpec.fatigue}
      data-strained-room={effectiveSpec.isStrainedRoom ? 'true' : 'false'}
      data-healthy-room={effectiveSpec.isHealthyVibrant ? 'true' : 'false'}
      data-window-region={effectiveSpec.windowRegion}
      data-financial-mood={effectiveSpec.financialMood}
      data-avatar-gender={effectiveSpec.avatar.gender}
      data-avatar-hair={effectiveSpec.avatar.hair}
      data-avatar-face={effectiveSpec.avatar.faceDetail}
      data-weather={effectiveSpec.weather}
      data-wartime={isKoreanWarYear(effectiveSpec.year) ? 'true' : 'false'}
      data-market-regime={effectiveSpec.marketRegime ?? 'sideways'}
      data-companion-count={companionCount}
      data-activity={effectiveSpec.reaction?.activity ?? 'idle'}
      data-pose={effectivePose}
      data-lighting={effectiveLighting}
      data-visitor={effectiveSpec.ageStage === 'baby' ? 'none' : (effectiveSpec.reaction?.visitor ?? 'none')}
      data-habit-total={habitTotal}
      data-reaction-key={effectiveSpec.reaction?.reactionKey ?? 'none'}
      className={`${isLiving ? 'h-full w-full' : 'shrink-0'} ${className}`.trim()}
    >
      <div
        data-il-diorama-frame
        className={
          isLiving
            ? 'relative h-full w-full overflow-hidden bg-[var(--il-dio-wall)]'
            : 'relative w-full overflow-hidden border border-[var(--border-hairline)] bg-[var(--il-dio-wall)]'
        }
        style={isLiving ? undefined : { aspectRatio: '3 / 2' }}
      >
        {isLiving ? (
          <div
            key={effectiveSpec.sceneCutKey}
            data-il-camera-rig={effectiveSpec.camera}
            data-il-scene-cut={effectiveSpec.location}
            className="il-stage-rig h-full w-full"
          >
            {svgElement}
          </div>
        ) : (
          svgElement
        )}

        {activeHover && (
          <div
            aria-hidden="true"
            data-il-hover-veil={activeHover.lighting}
            data-il-hover-venue={activeHover.location}
            className="pointer-events-none absolute inset-0"
          >
            <svg
              viewBox="0 0 24 24"
              width="24"
              height="24"
              data-il-hover-cue-icon={activeHover.location}
              className="absolute top-3 left-3"
              style={{ color: 'var(--il-dio-ink)', opacity: 0.45 }}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={hoverGlyphPath} />
            </svg>
          </div>
        )}
      </div>
      {showCaption && (
        <figcaption
          data-il-diorama-caption
          className="mt-1 flex items-baseline justify-between gap-2 text-[11px] leading-[1.35] text-[var(--ink-muted)]"
        >
          <span className="min-w-0 truncate">
            <span className="font-mono-num font-semibold text-[var(--ink-secondary)]">
              {effectiveSpec.year}
            </span>
            <span className="text-[var(--ink-secondary)]">년</span>{' '}
            <span>{effectiveSpec.eraDisplayName}</span>{' '}
            <span>{effectiveSpec.ageStageLabel}</span>
          </span>
          <span className="shrink-0 truncate">
            {effectiveSpec.contextLabel
              ? `${effectiveSpec.contextLabel} ${effectiveSpec.housingLabel}`
              : effectiveSpec.housingLabel}
          </span>
        </figcaption>
      )}
    </figure>
  );
}
