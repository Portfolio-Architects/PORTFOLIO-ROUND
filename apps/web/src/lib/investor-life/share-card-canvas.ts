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
import { BIRTH_TIER_META, formatKrwMan, REGION_META } from './birth.js';
import {
  getAdaptiveCityLabel,
  getAdaptiveStatLabels,
  getInvestDepthTier,
} from './era-context.js';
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

  drawRoundBrandHeader(ctx, {
    x: 72,
    y: 60,
    rightX: width - 72,
    sectionLabel: INVESTOR_LIFE_TITLE,
    metaLabel: originText,
    metaColor: '#545049',
    scale: 0.94,
  });

  drawHorizontalRule(ctx, 72, width - 72, 104, '#141413', 1.5);

  // Open ending eyebrow + serif headline
  const eyebrow = `${openEnding.lifespanLabel} / ${openEnding.lifeAxisLabel}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#B84D33';
  ctx.font = `700 13.5px ${sansFont}`;
  ctx.fillText(eyebrow, 72, 130);
  const eyebrowW = ctx.measureText(eyebrow).width;

  ctx.fillStyle = '#706B62';
  ctx.font = `600 13.5px ${sansFont}`;
  ctx.fillText(
    `${state.profile.cohortLabel} / ${REGION_META[state.currentRegion].shortLabel} 정착`,
    72 + eyebrowW + 16,
    130,
  );

  ctx.fillStyle = '#141413';
  setFittedFont(ctx, openEnding.title, 700, 31, 21, serifFont, width - 144);
  ctx.fillText(openEnding.title, 72, 168);

  // Left chart panel (10~60 net worth life curve + same-tier average + milestone pins)
  const chartX = 72;
  const chartY = 188;
  const chartW = 600;
  const chartH = 264;

  drawRoundedRect(ctx, chartX, chartY, chartW, chartH, 14);
  ctx.fillStyle = '#F4F2EB';
  ctx.fill();
  ctx.strokeStyle = '#DCD7CA';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const padL = 56;
  const padR = 24;
  const padT = 38;
  const padB = 42;
  const plotX = chartX + padL;
  const plotY = chartY + padT;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const history = state.netWorthHistory;
  const allVals = history.flatMap((p) => [p.netWorthMan, p.baselineNetWorthMan, 0]);
  const minVal = Math.min(0, ...allVals);
  const maxVal = Math.max(10000, ...allVals);
  const span = Math.max(5000, maxVal - minVal);
  const paddedMin = minVal < 0 ? minVal - span * 0.08 : 0;
  const paddedMax = maxVal + span * 0.1;

  const toX = (idx: number) =>
    plotX + (history.length > 1 ? (idx / (history.length - 1)) * plotW : 0);
  const toY = (val: number) =>
    plotY + ((paddedMax - val) / (paddedMax - paddedMin)) * plotH;

  // Clean rounded horizontal grid ticks (zero awkward negative ticks when player never went negative)
  const midTick = Math.round(((paddedMin + paddedMax) / 2) / 5000) * 5000;
  const topTick = Math.round(maxVal / 5000) * 5000;
  const gridTicks = Array.from(new Set([paddedMin < 0 ? Math.round(paddedMin / 5000) * 5000 : 0, midTick, topTick])).sort(
    (a, b) => a - b,
  );
  ctx.font = `500 11px ${sansFont}`;
  ctx.textAlign = 'right';
  for (const tick of gridTicks) {
    const gy = toY(tick);
    ctx.strokeStyle = '#E0DBD0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotX, gy);
    ctx.lineTo(plotX + plotW, gy);
    ctx.stroke();
    ctx.fillStyle = '#706B62';
    ctx.fillText(formatKrwMan(tick, { compact: true }), plotX - 8, gy + 4);
  }

  // Same-tier baseline dashed line
  ctx.save();
  ctx.strokeStyle = '#9B9488';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  history.forEach((pt, idx) => {
    const x = toX(idx);
    const y = toY(pt.baselineNetWorthMan);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();

  // Player net worth solid line
  ctx.strokeStyle = '#D96B4F';
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  history.forEach((pt, idx) => {
    const x = toX(idx);
    const y = toY(pt.netWorthMan);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Up to 4 evenly spread milestone dots across the full life curve
  const allMilestoneIndices = history
    .map((pt, idx) => (pt.milestoneLabel ? idx : -1))
    .filter((idx) => idx >= 0);
  const milestoneIndices =
    allMilestoneIndices.length <= 4
      ? allMilestoneIndices
      : [0, 1, 2, 3].map(
          (slot) =>
            allMilestoneIndices[
              Math.round((slot * (allMilestoneIndices.length - 1)) / 3)
            ]!,
        );
  for (const idx of milestoneIndices) {
    const pt = history[idx]!;
    const mx = toX(idx);
    const my = toY(pt.netWorthMan);
    ctx.beginPath();
    ctx.arc(mx, my, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#FAF9F5';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mx, my, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#141413';
    ctx.fill();
  }

  // Chart legend
  const legendY = chartY + chartH - 16;
  ctx.strokeStyle = '#D96B4F';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(chartX + 22, legendY);
  ctx.lineTo(chartX + 38, legendY);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#545049';
  ctx.font = `600 12px ${sansFont}`;
  ctx.fillText('내 순자산 곡선', chartX + 46, legendY + 4);

  ctx.save();
  ctx.strokeStyle = '#9B9488';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(chartX + 148, legendY);
  ctx.lineTo(chartX + 166, legendY);
  ctx.stroke();
  ctx.restore();
  ctx.fillText('같은 출발선 평균', chartX + 174, legendY + 4);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#706B62';
  ctx.font = `500 11.5px ${monoFont}`;
  ctx.fillText(`${history[0]?.age ?? 0} -> ${result.finalAge}`, chartX + chartW - 22, legendY + 4);

  // Right metrics column
  const colX = 702;
  const colW = width - 72 - colX;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#706B62';
  ctx.font = `600 14px ${sansFont}`;
  ctx.fillText(`${result.finalAge}세 최종 순자산`, colX, 206);

  const nwText = formatKrwMan(result.finalNetWorthMan);
  ctx.fillStyle = result.finalNetWorthMan >= 0 ? '#141413' : '#C83E4D';
  setFittedFont(ctx, nwText, 700, 40, 26, serifFont, colW);
  ctx.fillText(nwText, colX, 254);

  const peerLine = `같은 출발선 상위 ${result.estimatedTopPercentile}%  최고 ${formatKrwMan(result.peakNetWorthMan, { compact: true })}`;
  ctx.fillStyle = '#B84D33';
  setFittedFont(ctx, peerLine, 600, 14.5, 12, sansFont, colW);
  ctx.fillText(peerLine, colX, 282);

  // 2 compact rows
  const metricRows = [
    { label: '최종 직업', value: state.careerTitle },
    { label: '폭락장 통과 / 사기 차단', value: `${state.crashesSurvived}회 / ${state.scamsDodged}회` },
  ];

  metricRows.forEach((row, idx) => {
    const y = 322 + idx * 34;
    ctx.strokeStyle = '#DCD7CA';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(colX, y - 20);
    ctx.lineTo(colX + colW, y - 20);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#545049';
    ctx.font = `500 13.5px ${sansFont}`;
    ctx.fillText(row.label, colX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#141413';
    ctx.font = `700 14.5px ${sansFont}`;
    ctx.fillText(row.value, colX + colW, y);
  });

  // 4-axis stat bars
  ctx.strokeStyle = '#DCD7CA';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(colX, 374);
  ctx.lineTo(colX + colW, 374);
  ctx.stroke();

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
    ctx.font = `600 12.5px ${sansFont}`;
    ctx.fillText(item.label, sx, 404);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#141413';
    ctx.font = `700 14px ${monoFont}`;
    ctx.fillText(String(item.value), sx + statColW, 404);

    drawRoundedRect(ctx, sx, 414, statColW, 7, 3.5);
    ctx.fillStyle = '#EAE6DB';
    ctx.fill();

    const clampedVal = Math.max(0, Math.min(100, item.value));
    if (clampedVal > 0) {
      const fillW = Math.max(6, (clampedVal / 100) * statColW);
      drawRoundedRect(ctx, sx, 414, fillW, 7, 3.5);
      ctx.fillStyle = getStatBarColor(item.value);
      ctx.fill();
    }
  });

  // Bottom butterfly effect summary
  drawHorizontalRule(ctx, 72, width - 72, 470);

  const butterflySummary = openEnding.legacyLine || openEnding.subtitle;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#141413';
  ctx.font = `500 16px ${sansFont}`;
  const lines = wrapTextToLines(
    (sample) => ctx.measureText(sample).width,
    butterflySummary,
    width - 144,
    2,
  );
  lines.forEach((line, i) => {
    ctx.fillText(line, 72, 500 + i * 24);
  });

  drawEditorialCardFooter(ctx, {
    width,
    padX: 72,
    ruleY: 546,
    textY: 574,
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
