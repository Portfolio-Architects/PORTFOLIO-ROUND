import { useId, useMemo } from 'react';
import type { DioramaSceneSpec } from '../../lib/investor-life/avatar-diorama.js';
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
  showCaption?: boolean;
  className?: string;
  testId?: string;
}

export function InvestorLifeDioramaStage({
  spec,
  variant,
  showCaption = false,
  className = '',
  testId = 'il-diorama-stage',
}: InvestorLifeDioramaStageProps) {
  const rawId = useId();
  const clipId = sanitizeClipId(rawId, 'il-dio');

  const nodes = useMemo(
    () => buildDioramaSvgTree(spec, DIORAMA_CSS_PALETTE, clipId),
    [spec, clipId],
  );

  const companionCount = (spec.hasPartnerInHome ? 1 : 0) + (spec.hasYoungChild ? 1 : 0);
  const habitTotal = getHabitTotalCount(spec.habitTraces);
  const ariaLabel = `${spec.year}년 ${spec.age}세 ${spec.ageStageLabel} ${spec.eraDisplayName} ${spec.housingLabel} 캐릭터와 방 무대`;
  const isLiving = variant === 'living' || variant === 'play' || variant === 'hub';

  return (
    <figure
      data-testid={testId}
      data-il-diorama-stage
      data-il-diorama-variant={variant}
      data-country-id={spec.countryId}
      data-age-stage={spec.ageStage}
      data-era-window={spec.eraWindow}
      data-room-tier={spec.roomTier}
      data-outfit={spec.outfit}
      data-stance={spec.stanceId}
      data-fatigue={spec.fatigue}
      data-strained-room={spec.isStrainedRoom ? 'true' : 'false'}
      data-healthy-room={spec.isHealthyVibrant ? 'true' : 'false'}
      data-avatar-gender={spec.avatar.gender}
      data-avatar-hair={spec.avatar.hair}
      data-avatar-face={spec.avatar.faceDetail}
      data-weather={spec.weather}
      data-companion-count={companionCount}
      data-activity={spec.reaction?.activity ?? 'idle'}
      data-pose={spec.ageStage === 'baby' ? 'stand' : (spec.reaction?.pose ?? 'stand')}
      data-lighting={spec.reaction?.lighting ?? 'default'}
      data-visitor={spec.ageStage === 'baby' ? 'none' : (spec.reaction?.visitor ?? 'none')}
      data-habit-total={habitTotal}
      data-reaction-key={spec.reaction?.reactionKey ?? 'none'}
      className={`${isLiving ? 'h-full w-full' : 'shrink-0'} ${className}`.trim()}
    >
      <div
        data-il-diorama-frame
        className={
          isLiving
            ? 'relative h-full w-full overflow-hidden bg-[var(--il-dio-wall,#F5F1E7)]'
            : variant === 'modal'
              ? 'relative aspect-[3/2] w-full overflow-hidden border border-[var(--border-hairline)] bg-[var(--il-dio-wall,#F5F1E7)]'
              : 'relative aspect-[3/2] w-full overflow-hidden border border-[var(--border-hairline)] bg-[var(--il-dio-wall,#F5F1E7)]'
        }
      >
        <svg
          viewBox={DIORAMA_VIEWBOX}
          role="img"
          aria-label={ariaLabel}
          preserveAspectRatio="xMidYMid meet"
          className="il-diorama-svg block h-full w-full overflow-visible"
        >
          {nodes.map((node, idx) => renderSvgNode(node, `d-${idx}`))}
        </svg>
      </div>
      {showCaption && (
        <figcaption
          data-il-diorama-caption
          className="mt-1 flex items-baseline justify-between gap-2 text-[11px] leading-[1.35] text-[var(--ink-muted)]"
        >
          <span className="min-w-0 truncate">
            <span className="font-mono-num font-semibold text-[var(--ink-secondary)]">
              {spec.year}
            </span>
            <span className="text-[var(--ink-secondary)]">년</span>{' '}
            <span>{spec.eraDisplayName}</span>{' '}
            <span>{spec.ageStageLabel}</span>
          </span>
          <span className="shrink-0 truncate">
            {spec.contextLabel ? `${spec.contextLabel} ${spec.housingLabel}` : spec.housingLabel}
          </span>
        </figcaption>
      )}
    </figure>
  );
}
