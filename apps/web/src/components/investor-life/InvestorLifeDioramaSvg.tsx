import { createElement, useId, useMemo } from 'react';
import type {
  AvatarCustomization,
  AvatarPortraitSpec,
  DioramaSceneSpec,
} from '../../lib/investor-life/avatar-diorama.js';
import {
  buildDioramaSvgTree,
  buildMakerStageSvgTree,
  buildPortraitSvgTree,
  DIORAMA_CSS_PALETTE,
  DIORAMA_VIEWBOX,
  MAKER_STAGE_VIEWBOX,
  PORTRAIT_VIEWBOX,
  type SvgNode,
} from '../../lib/investor-life/diorama-svg-builder.js';

function renderSvgNode(node: SvgNode, key: string): ReturnType<typeof createElement> {
  const props: Record<string, unknown> = { key };
  if (node.attrs) {
    for (const [attrKey, val] of Object.entries(node.attrs)) {
      if (val !== undefined) {
        props[attrKey] = val;
      }
    }
  }
  const children =
    node.children && node.children.length > 0
      ? node.children.map((child, idx) => renderSvgNode(child, `${key}-${idx}`))
      : undefined;
  return createElement(node.tag, props, children);
}

function sanitizeClipId(rawId: string, prefix: string): string {
  return `${prefix}-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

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

export interface InvestorLifeAvatarPortraitProps {
  spec: AvatarPortraitSpec;
  size?: number;
  className?: string;
  testId?: string;
  label?: string;
}

export function InvestorLifeAvatarPortrait({
  spec,
  size = 44,
  className = '',
  testId,
  label,
}: InvestorLifeAvatarPortraitProps) {
  const rawId = useId();
  const clipId = sanitizeClipId(rawId, 'il-port');

  const nodes = useMemo(
    () => buildPortraitSvgTree(spec, DIORAMA_CSS_PALETTE, clipId),
    [spec, clipId],
  );

  return (
    <svg
      data-testid={testId}
      data-avatar-gender={spec.avatar.gender}
      data-avatar-hair={spec.avatar.hair}
      data-avatar-face={spec.avatar.faceDetail}
      data-age-stage={spec.ageStage}
      viewBox={PORTRAIT_VIEWBOX}
      width={size}
      height={size}
      role="img"
      aria-label={label ?? `${spec.age}세 캐릭터 초상`}
      className={`block shrink-0 ${className}`.trim()}
    >
      {nodes.map((node, idx) => renderSvgNode(node, `p-${idx}`))}
    </svg>
  );
}

export interface InvestorLifeMakerPreviewSvgProps {
  avatar: AvatarCustomization;
  className?: string;
}

export function InvestorLifeMakerPreviewSvg({
  avatar,
  className = '',
}: InvestorLifeMakerPreviewSvgProps) {
  const nodes = useMemo(() => buildMakerStageSvgTree(avatar, DIORAMA_CSS_PALETTE), [avatar]);

  return (
    <svg
      data-testid="il-maker-preview-svg"
      data-age-stage="baby"
      data-avatar-gender={avatar.gender}
      viewBox={MAKER_STAGE_VIEWBOX}
      role="img"
      aria-label="0세 아기 미리보기"
      preserveAspectRatio="xMidYMid meet"
      className={`il-diorama-svg block h-full w-full overflow-visible ${className}`.trim()}
    >
      {nodes.map((node, idx) => renderSvgNode(node, `m-${idx}`))}
    </svg>
  );
}
