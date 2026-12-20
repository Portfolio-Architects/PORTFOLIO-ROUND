import { computeNetWorthYScale } from '../../components/investor-life/investor-life-chart-geometry.js';
import { drawRoundedRect } from '../share/web-share.js';
import { formatKrwMan } from './birth.js';
import type { NetWorthPoint } from './types.js';

function drawFallbackHead(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  hairDy: number,
  isSenior: boolean,
): void {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#FCECE1';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy - hairDy, r, Math.PI, Math.PI * 2);
  ctx.fillStyle = isSenior ? '#CCC6BC' : '#3A322C';
  ctx.fill();
}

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
  } else {
    drawRoundedRect(ctx, cx - 12, footY - 34, 24, 24, 6);
  }
  ctx.fill();
  ctx.stroke();
  drawFallbackHead(ctx, cx, footY - 48, 16, 3, isSenior);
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
  ctx.strokeStyle = '#2C2925';
  ctx.lineWidth = 1.5;
  drawFallbackHead(ctx, x + size / 2, y + size * 0.44, size * 0.24, size * 0.04, isSenior);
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

  const { gridTicks, toX, toY, clampedZeroY, hasPositive, hasDeficit: hasNegative } =
    computeNetWorthYScale(history, {
      plotX,
      plotY,
      plotW,
      plotH,
      style: 'canvas',
    });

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
    ctx.fillStyle = tick < 0 ? '#C83E4D' : '#706B62';
    ctx.fillText(formatKrwMan(tick, { compact: true }), plotX - 8, gy + 3.5);
  }

  const canClip = typeof ctx.rect === 'function' && typeof ctx.clip === 'function';
  const traceSeries = (pick: (pt: NetWorthPoint) => number) => {
    ctx.beginPath();
    history.forEach((pt, idx) => {
      const px = toX(idx);
      const py = toY(pick(pt));
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
  };
  const pickNet = (pt: NetWorthPoint) => pt.netWorthMan;

  // Split positive (coral) & deficit (crimson) area washes cleanly across the 0원 baseline
  if (history.length > 1) {
    const fillBand = (topY: number, bandH: number, g0: string, g1: string, flat: string) => {
      ctx.save();
      if (canClip) {
        ctx.beginPath();
        ctx.rect(plotX, topY, plotW, bandH);
        ctx.clip();
      }
      traceSeries(pickNet);
      ctx.lineTo(toX(history.length - 1), clampedZeroY);
      ctx.lineTo(toX(0), clampedZeroY);
      ctx.closePath();
      if (typeof ctx.createLinearGradient === 'function') {
        const grad = ctx.createLinearGradient(0, topY, 0, topY + bandH);
        grad.addColorStop(0, g0);
        grad.addColorStop(1, g1);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = flat;
      }
      ctx.fill();
      ctx.restore();
    };
    if (hasPositive && clampedZeroY > plotY) {
      fillBand(plotY, clampedZeroY - plotY, 'rgba(217, 107, 79, 0.16)', 'rgba(217, 107, 79, 0.02)', 'rgba(217, 107, 79, 0.1)');
    }
    if (hasNegative && clampedZeroY < plotY + plotH) {
      fillBand(clampedZeroY, plotY + plotH - clampedZeroY, 'rgba(200, 62, 77, 0.02)', 'rgba(200, 62, 77, 0.18)', 'rgba(200, 62, 77, 0.12)');
    }
  }

  // Same-tier baseline dashed line
  ctx.save();
  ctx.strokeStyle = '#9B9488';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([5, 4]);
  traceSeries((pt) => (Number.isFinite(pt.baselineNetWorthMan) ? pt.baselineNetWorthMan : 0));
  ctx.stroke();
  ctx.restore();

  // Player net worth solid line (positive coral above 0원, crimson below 0원 — parity with InvestorLifeChart)
  const tracePlayerLine = () => {
    traceSeries(pickNet);
    ctx.stroke();
  };
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (hasNegative && !hasPositive) {
    ctx.strokeStyle = '#C83E4D';
    tracePlayerLine();
  } else if (hasNegative && canClip && clampedZeroY < plotY + plotH) {
    if (hasPositive && clampedZeroY > plotY) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(plotX - 4, plotY - 4, plotW + 8, clampedZeroY + 0.5 - (plotY - 4));
      ctx.clip();
      ctx.strokeStyle = '#D96B4F';
      tracePlayerLine();
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(plotX - 4, clampedZeroY, plotW + 8, plotY + plotH + 6 - clampedZeroY);
    ctx.clip();
    ctx.strokeStyle = '#C83E4D';
    tracePlayerLine();
    ctx.restore();
  } else {
    ctx.strokeStyle = '#D96B4F';
    tracePlayerLine();
  }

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
  const drawAnchorDot = (dx: number, dy: number, outerR: number, innerR: number, fill: string) => {
    ctx.beginPath();
    ctx.arc(dx, dy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = '#FAF9F5';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(dx, dy, innerR, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  for (const idx of milestoneIndices) {
    drawAnchorDot(toX(idx), toY(history[idx]!.netWorthMan), 5, 3.2, '#141413');
  }

  // Terminal endpoint anchor dot (drawn last so it stays prominent; crimson when finishing in debt)
  if (history.length > 0) {
    const endPt = history[lastIdx]!;
    drawAnchorDot(toX(lastIdx), toY(endPt.netWorthMan), 5.5, 3.8, endPt.netWorthMan < 0 ? '#C83E4D' : '#D96B4F');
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
