import { drawRoundedRect } from '../share/web-share.js';
import { formatKrwMan } from './birth.js';
import type { NetWorthPoint } from './types.js';

export function drawFallbackDiorama(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isSenior: boolean,
  isFemale = false,
): void {
  ctx.save();
  const floorY = y + Math.round(h * 0.72);
  ctx.fillStyle = '#F5F1E7';
  ctx.fillRect(x, y, w, floorY - y);
  ctx.fillStyle = '#E5DCC8';
  ctx.fillRect(x, floorY, w, y + h - floorY);
  ctx.strokeStyle = '#2C2925';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, floorY);
  ctx.lineTo(x + w, floorY);
  ctx.stroke();

  const winW = Math.round(w * 0.34);
  const winH = Math.round(h * 0.42);
  const winX = x + Math.round((w - winW) / 2);
  const winY = y + 12;
  ctx.fillStyle = isSenior ? '#F2DCCB' : '#DCE6EC';
  ctx.fillRect(winX, winY, winW, winH);
  ctx.strokeStyle = '#2C2925';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(winX, winY, winW, winH);

  const cx = x + w / 2;
  const footY = floorY + 18;
  ctx.fillStyle = isSenior ? '#EFE1C4' : '#5E748B';
  if (isFemale) {
    ctx.beginPath();
    ctx.moveTo(cx - 10, footY - 34);
    ctx.lineTo(cx - 15, footY - 10);
    ctx.lineTo(cx + 15, footY - 10);
    ctx.lineTo(cx + 10, footY - 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    drawRoundedRect(ctx, cx - 12, footY - 34, 24, 24, 6);
    ctx.fill();
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(cx, footY - 48, 16, 0, Math.PI * 2);
  ctx.fillStyle = '#FCECE1';
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, footY - 51, 16, Math.PI, Math.PI * 2);
  ctx.fillStyle = isSenior ? '#CCC6BC' : '#3A322C';
  ctx.fill();
  ctx.restore();
}

export function drawFallbackPortrait(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  isSenior: boolean,
): void {
  ctx.save();
  ctx.fillStyle = '#EFE8D8';
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = '#DCD7CA';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, size, size);
  const cx = x + size / 2;
  const cy = y + size * 0.44;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.24, 0, Math.PI * 2);
  ctx.fillStyle = '#FCECE1';
  ctx.fill();
  ctx.strokeStyle = '#2C2925';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.04, size * 0.24, Math.PI, Math.PI * 2);
  ctx.fillStyle = isSenior ? '#CCC6BC' : '#3A322C';
  ctx.fill();
  ctx.restore();
}

export function drawShareCardNetWorthChart(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    w: number;
    h: number;
    history: readonly NetWorthPoint[];
    finalAge: number;
    sansFont: string;
    monoFont: string;
  },
): void {
  const { x: chartX, y: chartY, w: chartW, h: chartH, history, finalAge, sansFont, monoFont } =
    params;

  ctx.fillStyle = '#F4F2EB';
  ctx.fillRect(chartX, chartY, chartW, chartH);
  ctx.strokeStyle = '#DCD7CA';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(chartX, chartY, chartW, chartH);

  const padL = 58;
  const padR = 20;
  const padT = 14;
  const padB = 34;
  const plotX = chartX + padL;
  const plotY = chartY + padT;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const allVals = history.flatMap((pt) => [pt.netWorthMan, pt.baselineNetWorthMan, 0]);
  const minVal = Math.min(0, ...allVals);
  const maxVal = Math.max(10000, ...allVals);
  const topTick = Math.round(maxVal / 5000) * 5000;
  const baseTick =
    minVal < -1000
      ? minVal <= -5000
        ? Math.round(minVal / 5000) * 5000
        : Math.round(minVal / 1000) * 1000
      : 0;
  const span = Math.max(5000, maxVal - minVal);
  const paddedMin = minVal < 0 ? Math.min(minVal - span * 0.08, baseTick) : 0;
  const paddedMax = Math.max(maxVal + span * 0.1, topTick);

  const toX = (idx: number) =>
    plotX + (history.length > 1 ? (idx / (history.length - 1)) * plotW : 0);
  const toY = (val: number) => plotY + ((paddedMax - val) / (paddedMax - paddedMin)) * plotH;

  const rawTickCandidates =
    minVal < -1000
      ? [0, baseTick, topTick]
      : [0, topTick, Math.round(topTick / 2 / 5000) * 5000];
  const keptTicks: number[] = [];
  for (const cand of rawTickCandidates) {
    if (keptTicks.includes(cand)) continue;
    const cy = toY(cand);
    const minGapPx = cand < 0 ? 12 : 18;
    if (cand === 0 || keptTicks.every((k) => Math.abs(toY(k) - cy) >= minGapPx)) {
      keptTicks.push(cand);
    }
  }
  const gridTicks = keptTicks.sort((a, b) => a - b);

  ctx.font = `500 10.5px ${sansFont}`;
  ctx.textAlign = 'right';
  for (const tick of gridTicks) {
    const gy = toY(tick);
    ctx.strokeStyle = tick === 0 ? '#C5BFB1' : '#E0DBD0';
    ctx.lineWidth = tick === 0 ? 1.25 : 1;
    ctx.beginPath();
    ctx.moveTo(plotX, gy);
    ctx.lineTo(plotX + plotW, gy);
    ctx.stroke();
    ctx.fillStyle = '#706B62';
    ctx.fillText(formatKrwMan(tick, { compact: true }), plotX - 8, gy + 3.5);
  }

  // Split positive (coral) & deficit (crimson) area washes cleanly across the 0원 baseline
  if (history.length > 1) {
    const clampedZeroY = Math.min(plotY + plotH, Math.max(plotY, toY(0)));
    const traceAreaPolygon = () => {
      ctx.beginPath();
      history.forEach((pt, idx) => {
        const px = toX(idx);
        const py = toY(pt.netWorthMan);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.lineTo(toX(history.length - 1), clampedZeroY);
      ctx.lineTo(toX(0), clampedZeroY);
      ctx.closePath();
    };
    const canClip = typeof ctx.rect === 'function' && typeof ctx.clip === 'function';
    const hasPositive = history.some((pt) => pt.netWorthMan > 0);
    const hasNegative = history.some((pt) => pt.netWorthMan < 0);

    if (hasPositive && clampedZeroY > plotY) {
      ctx.save();
      if (canClip) {
        ctx.beginPath();
        ctx.rect(plotX, plotY, plotW, clampedZeroY - plotY);
        ctx.clip();
      }
      traceAreaPolygon();
      if (typeof ctx.createLinearGradient === 'function') {
        const posGrad = ctx.createLinearGradient(0, plotY, 0, clampedZeroY);
        posGrad.addColorStop(0, 'rgba(217, 107, 79, 0.16)');
        posGrad.addColorStop(1, 'rgba(217, 107, 79, 0.02)');
        ctx.fillStyle = posGrad;
      } else {
        ctx.fillStyle = 'rgba(217, 107, 79, 0.1)';
      }
      ctx.fill();
      ctx.restore();
    }

    if (hasNegative && clampedZeroY < plotY + plotH) {
      ctx.save();
      if (canClip) {
        ctx.beginPath();
        ctx.rect(plotX, clampedZeroY, plotW, plotY + plotH - clampedZeroY);
        ctx.clip();
      }
      traceAreaPolygon();
      if (typeof ctx.createLinearGradient === 'function') {
        const negGrad = ctx.createLinearGradient(0, clampedZeroY, 0, plotY + plotH);
        negGrad.addColorStop(0, 'rgba(200, 62, 77, 0.02)');
        negGrad.addColorStop(1, 'rgba(200, 62, 77, 0.18)');
        ctx.fillStyle = negGrad;
      } else {
        ctx.fillStyle = 'rgba(200, 62, 77, 0.12)';
      }
      ctx.fill();
      ctx.restore();
    }
  }

  // Same-tier baseline dashed line
  ctx.save();
  ctx.strokeStyle = '#9B9488';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  history.forEach((pt, idx) => {
    const px = toX(idx);
    const py = toY(pt.baselineNetWorthMan);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();

  // Player net worth solid line
  ctx.strokeStyle = '#D96B4F';
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  history.forEach((pt, idx) => {
    const px = toX(idx);
    const py = toY(pt.netWorthMan);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Up to 4 evenly spread interior milestone dots (drawn before terminal anchor)
  const lastIdx = history.length - 1;
  const allMilestoneIndices = history
    .map((pt, idx) => (pt.milestoneLabel && idx !== lastIdx ? idx : -1))
    .filter((idx) => idx >= 0);
  const milestoneIndices =
    allMilestoneIndices.length <= 4
      ? allMilestoneIndices
      : [0, 1, 2, 3].map(
          (slot) =>
            allMilestoneIndices[Math.round((slot * (allMilestoneIndices.length - 1)) / 3)]!,
        );
  for (const idx of milestoneIndices) {
    const pt = history[idx]!;
    const mx = toX(idx);
    const my = toY(pt.netWorthMan);
    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#FAF9F5';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#141413';
    ctx.fill();
  }

  // Terminal endpoint anchor dot (drawn last so it stays prominent; crimson when finishing in debt)
  if (history.length > 0) {
    const endX = toX(lastIdx);
    const endPt = history[lastIdx]!;
    const endY = toY(endPt.netWorthMan);
    ctx.beginPath();
    ctx.arc(endX, endY, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FAF9F5';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(endX, endY, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = endPt.netWorthMan < 0 ? '#C83E4D' : '#D96B4F';
    ctx.fill();
  }

  // Chart legend
  const legendY = chartY + chartH - 11;
  ctx.strokeStyle = '#D96B4F';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(chartX + 18, legendY);
  ctx.lineTo(chartX + 34, legendY);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#545049';
  ctx.font = `600 11.5px ${sansFont}`;
  ctx.fillText('내 순자산 곡선', chartX + 42, legendY + 4);

  ctx.save();
  ctx.strokeStyle = '#9B9488';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(chartX + 140, legendY);
  ctx.lineTo(chartX + 158, legendY);
  ctx.stroke();
  ctx.restore();
  ctx.fillText('같은 출발선 평균', chartX + 166, legendY + 4);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#706B62';
  ctx.font = `500 11px ${monoFont}`;
  ctx.fillText(`${history[0]?.age ?? 0} -> ${finalAge}`, chartX + chartW - 18, legendY + 4);
}
