import { INVESTOR_LIFE_TITLE } from '../../data/investor-life/archive-guide.js';
import {
  CANVAS_MONO_FONT,
  CANVAS_SANS_FONT,
  CANVAS_SERIF_FONT,
  createEditorialCardCanvas,
  downloadPngDataUrl,
  drawEditorialCardFooter,
  drawHorizontalRule,
  drawRoundBrandHeader,
  drawRoundedRect,
  setFittedCanvasFont,
  wrapCanvasTextLines,
} from '../share/web-share.js';
import {
  deriveDioramaSceneFromState,
  deriveFatigueLevel,
  deriveMoodKind,
  derivePortraitSpec,
  getAlbumSlotDisplayLabel,
  resolveEffectiveAvatar,
  resolveEpilogueAlbumSnapshots,
  selectShareCardAlbumSnapshots,
} from './avatar-diorama.js';
import { BIRTH_TIER_META, formatKrwMan, REGION_META } from './birth.js';
import {
  buildDioramaSvgTree,
  buildPortraitSvgTree,
  DIORAMA_LIGHT_PALETTE,
  PORTRAIT_VIEWBOX,
  serializeSvgTreeToString,
} from './diorama-svg-builder.js';
import {
  getAdaptiveCityLabel,
  getAdaptiveStatLabels,
  getInvestDepthTier,
} from './era-context.js';
import {
  drawFallbackDiorama,
  drawFallbackPortrait,
  drawShareCardNetWorthChart,
} from './share-card-chart-canvas.js';
import type { LifeSimState } from './types.js';

export interface InvestorLifeSharePayload {
  state: LifeSimState;
  shareUrl: string;
  isChallengeLink?: boolean;
  includeUrl?: boolean;
}

export function buildInvestorLifeShareText(payload: InvestorLifeSharePayload): string {
  const { state, shareUrl } = payload;
  const result = state.result;
  if (!result) return shareUrl;

  const cityLabel = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
  const statLabelItems = getAdaptiveStatLabels(getInvestDepthTier(state.investDepth));
  const openEnding = result.openEnding;
  const startLine = `${state.profile.characterName ? `${state.profile.characterName} ` : ''}${state.profile.birthYear}년생 ${cityLabel} ${state.profile.birthPercentileLabel}`;
  const spanLine = `${state.profile.birthYear}~${result.finalYear} (${openEnding.lifespanLabel})`;
  const firstButterfly = result.butterflyEffects[0]?.habit ?? '';
  const statSummary = statLabelItems.map((s) => `${s.label} ${state.stats[s.key]}`).join(' / ');
  const isChallenge = payload.isChallengeLink || shareUrl.includes('seed=');

  const lines = [
    `[라운드 ${INVESTOR_LIFE_TITLE}]`,
    `출발선 ${startLine}`,
    `생애 기록 ${spanLine} ${openEnding.title}`,
    `최종 순자산 ${formatKrwMan(result.finalNetWorthMan)} (같은 출발선 상위 ${result.estimatedTopPercentile}%)`,
    `삶의 지표 ${statSummary}`,
  ];
  if (firstButterfly) {
    lines.push(`어릴 때 분기 ${firstButterfly}`);
  }
  const cta = isChallenge ? '같은 출발선으로 도전하기' : '직접 태어나보기';
  lines.push(payload.includeUrl === false ? cta : `${cta} ${shareUrl}`);
  return lines.join('\n');
}

export const wrapTextToLines = wrapCanvasTextLines;

function setFittedFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  startSizePx: number,
  minSizePx: number,
  fontFamily: string,
  maxWidth: number,
): number {
  return setFittedCanvasFont(ctx, text, weight, startSizePx, minSizePx, fontFamily, maxWidth, 1);
}

function getStatBarColor(value: number): string {
  if (value < 35) return '#C83E4D';
  if (value >= 70) return '#1F8A5B';
  return '#141413';
}

function loadSvgDataImage(svgMarkup: string, timeoutMs = 1200): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const done = (img: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };
    const timer = window.setTimeout(() => done(null), timeoutMs);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => done(img.naturalWidth > 0 ? img : null))
          .catch(() => done(img.naturalWidth > 0 ? img : null));
      } else {
        done(img.naturalWidth > 0 ? img : null);
      }
    };
    img.onerror = () => done(null);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  });
}

export async function renderInvestorLifeCardPngDataUrl(
  payload: InvestorLifeSharePayload,
): Promise<string> {
  const { state } = payload;
  const result = state.result;
  if (!result) {
    throw new Error('Simulation result is required to render the share card.');
  }

  const width = 1200;
  const height = 630;
  const { canvas, ctx } = await createEditorialCardCanvas({
    width,
    height,
  });

  const sansFont = CANVAS_SANS_FONT;
  const serifFont = CANVAS_SERIF_FONT;
  const monoFont = CANVAS_MONO_FONT;

  const cityLabel = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
  const statLabelItems = getAdaptiveStatLabels(getInvestDepthTier(state.investDepth));
  const openEnding = result.openEnding;
  const originText = `${state.profile.characterName ? `${state.profile.characterName}  ` : ''}${state.profile.birthYear}~${result.finalYear}  ${cityLabel}  ${BIRTH_TIER_META[state.profile.birthTier].shortLabel}`;

  // Prepare final diorama & evolution portraits in parallel
  const avatar = resolveEffectiveAvatar(state);
  const finalDioramaSpec = deriveDioramaSceneFromState(state, {
    isEpilogue: true,
    overrideAge: result.finalAge,
    overrideYear: result.finalYear,
  });
  const dioramaSvg = serializeSvgTreeToString({
    viewBox: '0 46 720 422',
    width: 580,
    height: 186,
    nodes: buildDioramaSvgTree(finalDioramaSpec, DIORAMA_LIGHT_PALETTE, 'png-dio-win'),
    preserveAspectRatio: 'xMidYMid meet',
  });

  const albumSnapshots = selectShareCardAlbumSnapshots(resolveEpilogueAlbumSnapshots(state));
  const portraitSvgs = albumSnapshots.map((snap, idx) => {
    const mood = deriveMoodKind({
      happiness: snap.happiness,
      health: snap.health,
      careerStat: snap.careerStat,
      investDepth: snap.investDepth,
      marketRegime: snap.age <= 4 ? undefined : snap.marketRegime,
    });
    const fatigue = deriveFatigueLevel({
      health: snap.health,
      happiness: snap.happiness,
      hasBurnout: snap.hasBurnout,
      otherDebtMan: snap.otherDebtMan,
      mood,
    });
    const portSpec = derivePortraitSpec({
      avatar: snap.avatar ?? avatar,
      age: snap.age,
      year: snap.year,
      career: snap.career,
      bioAugmentLevel: snap.bioAugmentLevel,
      mood,
      fatigue,
    });
    return serializeSvgTreeToString({
      viewBox: PORTRAIT_VIEWBOX,
      width: 120,
      height: 120,
      nodes: buildPortraitSvgTree(portSpec, DIORAMA_LIGHT_PALETTE, `png-port-${idx}`),
    });
  });

  const [dioramaImg, ...portraitImgs] = await Promise.all([
    loadSvgDataImage(dioramaSvg),
    ...portraitSvgs.map((svg) => loadSvgDataImage(svg)),
  ]);

  // Brand header & fitted right-aligned origin meta (zero collision on 10-char name + long city)
  drawRoundBrandHeader(ctx, {
    x: 72,
    y: 44,
    rightX: width - 72,
    sectionLabel: INVESTOR_LIFE_TITLE,
    scale: 0.92,
  });
  ctx.textAlign = 'right';
  ctx.fillStyle = '#545049';
  setFittedFont(ctx, originText, 600, 14.5, 11, sansFont, width - 144 - 280);
  ctx.fillText(originText, width - 72, 65);

  drawHorizontalRule(ctx, 72, width - 72, 86, '#141413', 1.5);

  const drawVRule = (vx: number, y1: number, y2: number) => {
    ctx.strokeStyle = '#DCD7CA';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(vx, y1);
    ctx.lineTo(vx, y2);
    ctx.stroke();
  };
  const tryDrawImage = (img: HTMLImageElement | null | undefined, dx: number, dy: number, dw: number, dh: number) => {
    if (!img) return false;
    try {
      ctx.drawImage(img, dx, dy, dw, dh);
      return true;
    } catch {
      return false;
    }
  };

  // Open ending eyebrow + hairline divider + fitted cohort/settlement meta
  const eyebrow = `${openEnding.lifespanLabel} / ${openEnding.lifeAxisLabel}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#B84D33';
  ctx.font = `700 13px ${sansFont}`;
  ctx.fillText(eyebrow, 72, 110);
  const eyebrowW = ctx.measureText(eyebrow).width;
  const metaDividerX = 72 + eyebrowW + 12;
  drawVRule(metaDividerX, 99, 111);

  const settlementText = `${state.profile.cohortLabel}  ${REGION_META[state.currentRegion].shortLabel} 정착`;
  ctx.fillStyle = '#706B62';
  setFittedFont(ctx, settlementText, 600, 13, 10.5, sansFont, width - 72 - (metaDividerX + 12));
  ctx.fillText(settlementText, metaDividerX + 12, 110);

  ctx.fillStyle = '#141413';
  setFittedFont(ctx, openEnding.title, 700, 29, 20, serifFont, width - 144);
  ctx.fillText(openEnding.title, 72, 146);

  // Left Top: Final Evolved Hand-Drawn SVG Diorama Plate
  const leftX = 72;
  const leftW = 580;
  const dioY = 162;
  const dioH = 186;

  ctx.save();
  ctx.fillStyle = '#F5F1E7';
  ctx.fillRect(leftX, dioY, leftW, dioH);
  if (!tryDrawImage(dioramaImg, leftX, dioY, leftW, dioH)) {
    drawFallbackDiorama(
      ctx,
      leftX,
      dioY,
      leftW,
      dioH,
      result.finalAge >= 60,
      avatar.gender === 'female',
    );
  }
  ctx.strokeStyle = '#DCD7CA';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(leftX, dioY, leftW, dioH);
  ctx.restore();

  // Left Bottom: Compact Net Worth Life Curve
  drawShareCardNetWorthChart(ctx, {
    x: leftX,
    y: 358,
    w: leftW,
    h: 116,
    history: state.netWorthHistory,
    finalAge: result.finalAge,
    sansFont,
    monoFont,
  });

  // Right metrics & character evolution column
  const colX = 682;
  const colW = width - 72 - colX;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#706B62';
  ctx.font = `600 13.5px ${sansFont}`;
  ctx.fillText(`${result.finalAge}세 최종 순자산`, colX, 180);

  const nwText = formatKrwMan(result.finalNetWorthMan);
  ctx.fillStyle = result.finalNetWorthMan >= 0 ? '#141413' : '#C83E4D';
  setFittedFont(ctx, nwText, 700, 36, 24, serifFont, colW);
  ctx.fillText(nwText, colX, 224);

  const peerTopText = `같은 출발선 상위 ${result.estimatedTopPercentile}%`;
  const peerPeakText = `최고 ${formatKrwMan(result.peakNetWorthMan, { compact: true })}`;
  ctx.font = `600 13.5px ${sansFont}`;
  const peerTopW = ctx.measureText(peerTopText).width;
  const peerPeakW = ctx.measureText(peerPeakText).width;
  if (peerTopW + 20 + peerPeakW <= colW) {
    ctx.fillStyle = '#B84D33';
    ctx.fillText(peerTopText, colX, 250);
    drawVRule(colX + peerTopW + 10, 239, 251);
    ctx.fillStyle = '#545049';
    ctx.fillText(peerPeakText, colX + peerTopW + 20, 250);
  } else {
    const peerLine = `${peerTopText}  ${peerPeakText}`;
    ctx.fillStyle = '#B84D33';
    setFittedFont(ctx, peerLine, 600, 13.5, 11.5, sansFont, colW);
    ctx.fillText(peerLine, colX, 250);
  }

  // Evolution Portrait Strip (유년 -> 청년 -> 중년 -> 최종)
  drawHorizontalRule(ctx, colX, colX + colW, 266, '#DCD7CA', 1);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#706B62';
  ctx.font = `600 11.5px ${sansFont}`;
  ctx.fillText('성장 앨범', colX, 286);

  const portCount = Math.max(1, albumSnapshots.length);
  const portSize = 60;
  const stripInset =
    portCount === 3 ? 28 : portCount === 2 ? 72 : portCount === 1 ? Math.floor((colW - portSize) / 2) : 0;
  const usableStripW = colW - stripInset * 2;
  const portGap = portCount > 1 ? Math.floor((usableStripW - portSize * portCount) / (portCount - 1)) : 0;
  const stripStartX = colX + stripInset;
  const portY = 294;

  albumSnapshots.forEach((snap, idx) => {
    const px = stripStartX + idx * (portSize + portGap);
    if (!tryDrawImage(portraitImgs[idx], px, portY, portSize, portSize)) {
      drawFallbackPortrait(ctx, px, portY, portSize, snap.age >= 60);
    }
    const caption = `${getAlbumSlotDisplayLabel(snap)} ${snap.age}세`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#545049';
    setFittedFont(ctx, caption, 600, 11, 9.5, sansFont, portSize + 14);
    const halfCapW = ctx.measureText(caption).width / 2;
    const labelCenterX = Math.max(colX + halfCapW, Math.min(colX + colW - halfCapW, px + portSize / 2));
    ctx.fillText(caption, labelCenterX, portY + portSize + 15);
  });

  // Compact career & survival row (hairline separated so career title and crash count stay distinct)
  drawHorizontalRule(ctx, colX, colX + colW, 382, '#DCD7CA', 1);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#545049';
  ctx.font = `500 13px ${sansFont}`;
  ctx.fillText('최종 직업', colX, 405);

  const crashText = `폭락 ${state.crashesSurvived}회`;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#545049';
  ctx.font = `600 12.5px ${sansFont}`;
  const crashW = ctx.measureText(crashText).width;
  ctx.fillText(crashText, colX + colW, 405);

  const careerDividerX = colX + colW - crashW - 10;
  drawVRule(careerDividerX, 394, 406);

  ctx.fillStyle = '#141413';
  setFittedFont(ctx, state.careerTitle, 700, 13.5, 11, sansFont, colW - 84 - crashW - 20);
  ctx.fillText(state.careerTitle, careerDividerX - 10, 405);

  // 4-axis stat bars
  drawHorizontalRule(ctx, colX, colX + colW, 420, '#DCD7CA', 1);

  const statItems = statLabelItems.map((s) => ({
    label: s.label,
    value: state.stats[s.key],
  }));
  const statGap = 14;
  const statColW = (colW - statGap * 3) / 4;

  statItems.forEach((item, idx) => {
    const sx = colX + idx * (statColW + statGap);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#545049';
    ctx.font = `600 12px ${sansFont}`;
    ctx.fillText(item.label, sx, 444);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#141413';
    ctx.font = `700 13.5px ${monoFont}`;
    ctx.fillText(String(item.value), sx + statColW, 444);

    drawRoundedRect(ctx, sx, 454, statColW, 7, 3.5);
    ctx.fillStyle = '#EAE6DB';
    ctx.fill();

    const clampedVal = Math.max(0, Math.min(100, item.value));
    if (clampedVal > 0) {
      const fillW = Math.max(6, (clampedVal / 100) * statColW);
      drawRoundedRect(ctx, sx, 454, fillW, 7, 3.5);
      ctx.fillStyle = getStatBarColor(item.value);
      ctx.fill();
    }
  });

  // Bottom butterfly / legacy summary
  drawHorizontalRule(ctx, 72, width - 72, 486);

  const butterflySummary = openEnding.legacyLine || openEnding.subtitle;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#141413';
  ctx.font = `500 15.5px ${sansFont}`;
  const lines = wrapTextToLines(
    (sample) => ctx.measureText(sample).width,
    butterflySummary,
    width - 144,
    2,
  );
  lines.forEach((line, i) => {
    ctx.fillText(line, 72, 514 + i * 22);
  });

  drawEditorialCardFooter(ctx, {
    width,
    padX: 72,
    ruleY: 554,
    textY: 582,
    leftText: '통계 기반 가상 생애 시뮬레이션 결과입니다. 참고용 지표이며 매매 권유가 아닙니다.',
    domainText: 'roundfolio.net/investor-life',
    leftSize: 13,
    rightSize: 15.5,
  });

  return canvas.toDataURL('image/png');
}

export async function downloadInvestorLifeCardPng(
  payload: InvestorLifeSharePayload,
  filename: string,
): Promise<string> {
  const dataUrl = await renderInvestorLifeCardPngDataUrl(payload);
  downloadPngDataUrl(dataUrl, filename);
  return dataUrl;
}
