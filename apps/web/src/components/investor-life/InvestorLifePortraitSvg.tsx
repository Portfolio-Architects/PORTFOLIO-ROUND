import { createElement, useId, useMemo } from 'react';
import type {
  AvatarCustomization,
  AvatarPortraitSpec,
} from '../../lib/investor-life/avatar-diorama.js';
import {
  buildMakerStageSvgTree,
  buildPortraitSvgTree,
  MAKER_STAGE_VIEWBOX,
  PORTRAIT_VIEWBOX,
} from '../../lib/investor-life/diorama-portrait-svg.js';
import {
  DIORAMA_CSS_PALETTE,
  type SvgNode,
} from '../../lib/investor-life/diorama-svg-primitives.js';

export function resolveSvgNodeReactKey(node: SvgNode, baseKey: string): string {
  const reactionKey = node.attrs?.['data-il-reaction-key'];
  const lightingKey = node.attrs?.['data-il-lighting-layer'];
  const fxKey = node.attrs?.['data-il-fx-key'];
  if (fxKey !== undefined) {
    return `${baseKey}-fx-${String(fxKey)}`;
  }
  if (reactionKey !== undefined && lightingKey !== undefined) {
    return `${baseKey}-${String(reactionKey)}-${String(lightingKey)}`;
  }
  if (reactionKey !== undefined) {
    return `${baseKey}-${String(reactionKey)}`;
  }
  if (lightingKey !== undefined) {
    return `${baseKey}-light-${String(lightingKey)}`;
  }
  return baseKey;
}

export function renderSvgNode(node: SvgNode, key: string): ReturnType<typeof createElement> {
  const reactKey = resolveSvgNodeReactKey(node, key);
  const props: Record<string, unknown> = { key: reactKey };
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

export function sanitizeClipId(rawId: string, prefix: string): string {
  return `${prefix}-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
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
  const rawId = useId();
  const prefix = sanitizeClipId(rawId, 'il-maker');
  const nodes = useMemo(
    () => buildMakerStageSvgTree(avatar, DIORAMA_CSS_PALETTE, prefix),
    [avatar, prefix],
  );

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
