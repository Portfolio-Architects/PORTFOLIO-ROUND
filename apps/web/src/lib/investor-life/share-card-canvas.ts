import { INVESTOR_LIFE_TITLE } from '../../data/investor-life/archive-guide.js';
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
}

export function buildInvestorLifeShareText(payload: InvestorLifeSharePayload): string {
  const { state, shareUrl } = payload;
  const result = state.result;
  if (!result) return shareUrl;

  const cityLabel = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
  const statLabelItems = getAdaptiveStatLabels(getInvestDepthTier(state.investDepth));
  const openEnding = result.openEnding;
  const startLine = `${state.profile.birthYear}년생 ${cityLabel} ${state.profile.birthPercentileLabel}`;
  const spanLine = `${state.profile.birthYear}~${result.finalYear} (${openEnding.lifespanLabel})`;
  const firstButterfly = result.butterflyEffects[0]?.habit ?? '';
  const statSummary = statLabelItems.map((s) => `${s.label} ${state.stats[s.key]}`).join(' / ');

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
  lines.push(`직접 태어나보기 ${shareUrl}`);
  return lines.join('\n');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function setFittedFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  startSizePx: number,
  minSizePx: number,
  fontFamily: string,
  maxWidth: number,
): number {
  let sizePx = startSizePx;
  ctx.font = `${weight} ${sizePx}px ${fontFamily}`;
  while (sizePx > minSizePx && ctx.measureText(text).width > maxWidth) {
    sizePx -= 1;
    ctx.font = `${weight} ${sizePx}px ${fontFamily}`;
  }
  return sizePx;
}

export function wrapTextToLines(
  measureWidth: (text: string) => number,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || maxLines <= 0) return [];

  const lines: string[] = [];
  let current = '';
  let truncated = false;

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i]!;
    const candidate = current ? `${current} ${word}` : word;
    if (measureWidth(candidate) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (lines.length === maxLines - 1) {
      if (!current) current = word;
      truncated = true;
      break;
    }

    if (current) {
      lines.push(current);
      current = word;
    } else {
      lines.push(word);
      current = '';
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (truncated && lines.length > 0) {
    const lastIdx = lines.length - 1;
    let last = lines[lastIdx]!;
    while (last.length > 2 && measureWidth(`${last}…`) > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[lastIdx] = `${last.replace(/[.,\s]+$/, '')}…`;
  }

  return lines;
}

function getStatBarColor(value: number): string {
  if (value < 35) return '#C83E4D';
  if (value >= 70) return '#1F8A5B';
  return '#141413';
}

export async function renderInvestorLifeCardPngDataUrl(
  payload: InvestorLifeSharePayload,
): Promise<string> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas rendering is only available in the browser.');
  }
  const { state } = payload;
  const result = state.result;
  if (!result) {
    throw new Error('Simulation result is required to render the share card.');
  }

  if (document.fonts && document.fonts.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => setTimeout(resolve, 400)),
    ]);
  }

  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context is unavailable.');
  }

  const sansFont =
    "'Pretendard Variable', 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
  const serifFont = "'Noto Serif KR', 'Pretendard Variable', 'Pretendard', Georgia, serif";
  const monoFont = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

  // Warm parchment background (#F4F2EB)
  ctx.fillStyle = '#F4F2EB';
  ctx.fillRect(0, 0, width, height);

  // Inner editorial sheet (#FAF9F5)
  drawRoundedRect(ctx, 32, 32, width - 64, height - 64, 20);
  ctx.fillStyle = '#FAF9F5';
  ctx.fill();
  ctx.strokeStyle = '#DCD7CA';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top coral hairline bar
  ctx.fillStyle = '#D96B4F';
  drawRoundedRect(ctx, 32, 32, width - 64, 8, 4);
  ctx.fill();

  // Brand mark + header
  ctx.save();
  ctx.translate(72, 60);
  ctx.beginPath();
  ctx.arc(16, 16, 11.5, 0.72, Math.PI * 2 - 0.55);
  ctx.strokeStyle = '#D96B4F';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(26, 14.5, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = '#141413';
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#141413';
  ctx.font = `700 22px ${serifFont}`;
  ctx.fillText('라운드', 114, 84);

  const cityLabel = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
  const statLabelItems = getAdaptiveStatLabels(getInvestDepthTier(state.investDepth));
  const openEnding = result.openEnding;

  ctx.fillStyle = '#706B62';
  ctx.font = `500 16px ${sansFont}`;
  ctx.fillText(INVESTOR_LIFE_TITLE, 188, 83);

  const originText = `${state.profile.birthYear}~${result.finalYear}  ${cityLabel}  ${BIRTH_TIER_META[state.profile.birthTier].shortLabel}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#545049';
  ctx.font = `600 15px ${sansFont}`;
  ctx.fillText(originText, width - 72, 83);

  // Header divider
  ctx.strokeStyle = '#DCD7CA';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, 104);
  ctx.lineTo(width - 72, 104);
  ctx.stroke();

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
  ctx.strokeStyle = '#DCD7CA';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, 470);
  ctx.lineTo(width - 72, 470);
  ctx.stroke();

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

  // Footer
  ctx.fillStyle = '#706B62';
  ctx.font = `500 13px ${sansFont}`;
  ctx.textAlign = 'left';
  ctx.fillText(
    '통계 기반 가상 생애 시뮬레이션 결과입니다. 참고용 지표이며 매매 권유가 아닙니다.',
    72,
    574,
  );

  ctx.fillStyle = '#141413';
  ctx.font = `700 15.5px ${monoFont}`;
  ctx.textAlign = 'right';
  ctx.fillText('roundfolio.net/investor-life', width - 72, 574);

  return canvas.toDataURL('image/png');
}

export async function downloadInvestorLifeCardPng(
  payload: InvestorLifeSharePayload,
  filename: string,
): Promise<string> {
  const dataUrl = await renderInvestorLifeCardPngDataUrl(payload);
  let href = dataUrl;
  let blobUrl: string | null = null;
  try {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx > 0) {
        const binary = atob(dataUrl.slice(commaIdx + 1));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        blobUrl = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
        href = blobUrl;
      }
    }
  } catch {
    blobUrl = null;
    href = dataUrl;
  }

  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (blobUrl) {
    setTimeout(() => URL.revokeObjectURL(blobUrl!), 5_000);
  }
  return dataUrl;
}
