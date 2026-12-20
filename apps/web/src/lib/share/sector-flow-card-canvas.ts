import type { SectorFlowDirection, SectorFlowPeriod } from '../sector-flow.js';
import { FLOW_PERIOD_LABELS } from './share-codec-core.js';
import {
  CANVAS_MONO_FONT,
  CANVAS_SANS_FONT,
  createEditorialCardCanvas,
  drawEditorialCardFooter,
  drawHorizontalRule,
  drawRoundBrandHeader,
  drawRoundedRect,
  setFittedCanvasFont,
} from './web-share.js';

export interface SectorFlowCardRow {
  ticker: string;
  label: string;
  returnPct: number;
  returnDisplay: string;
  direction: SectorFlowDirection;
  sharePct: number;
}

export interface SectorFlowCardPayload {
  period: SectorFlowPeriod;
  dateRangeDisplay?: string;
  upCount: number;
  downCount: number;
  rows: readonly SectorFlowCardRow[];
}

function directionColorHex(direction: SectorFlowDirection): string {
  if (direction === 'up') return '#C83E4D';
  if (direction === 'down') return '#2B5CE6';
  return '#706B62';
}

export async function renderSectorFlowCardPngDataUrl(
  payload: SectorFlowCardPayload,
): Promise<string> {
  const size = 1080;
  const padX = 80;
  const innerW = size - padX * 2;
  const periodLabel = Object.prototype.hasOwnProperty.call(FLOW_PERIOD_LABELS, payload.period)
    ? FLOW_PERIOD_LABELS[payload.period]
    : FLOW_PERIOD_LABELS['1d'];
  const headerMeta = payload.dateRangeDisplay
    ? `${periodLabel} · ${payload.dateRangeDisplay}`
    : `${periodLabel} 기준`;

  const { canvas, ctx } = await createEditorialCardCanvas({
    width: size,
    height: size,
  });

  drawRoundBrandHeader(ctx, {
    x: padX,
    y: 74,
    rightX: size - padX,
    sectionLabel: '미국 섹터 자금 흐름',
    metaLabel: headerMeta,
    metaColor: '#B84D33',
    scale: 1.08,
  });
  drawHorizontalRule(ctx, padX, size - padX, 130, '#141413', 1.5);

  const safePct = (n: number) => (Number.isFinite(n) ? n : 0);
  const tickerOf = (row: SectorFlowCardRow) => (typeof row.ticker === 'string' ? row.ticker : '');
  const validRows: readonly SectorFlowCardRow[] = Array.isArray(payload?.rows)
    ? payload.rows.filter((r): r is SectorFlowCardRow => Boolean(r))
    : [];
  const sorted = [...validRows].sort(
    (a, b) => safePct(b.returnPct) - safePct(a.returnPct) || tickerOf(a).localeCompare(tickerOf(b)),
  );
  const bestUp = sorted.find((r) => safePct(r.returnPct) > 0) ?? null;
  const worstDown =
    validRows
      .filter((r) => safePct(r.returnPct) < 0)
      .sort(
        (a, b) =>
          safePct(a.returnPct) - safePct(b.returnPct) || tickerOf(a).localeCompare(tickerOf(b)),
      )[0] ?? null;
  const leastDown = !bestUp ? (sorted[0] ?? null) : null;

  const summaryTop = 160;
  const colW = innerW / 3;
  const summaryItems = [
    bestUp
      ? {
          heading: '상승 1위',
          main: bestUp.label,
          sub: `${bestUp.ticker}  ${bestUp.returnDisplay}`,
          subColor: directionColorHex(bestUp.direction),
        }
      : leastDown
        ? {
            heading: '낙폭 최소',
            main: leastDown.label,
            sub: `${leastDown.ticker}  ${leastDown.returnDisplay}`,
            subColor: directionColorHex(leastDown.direction),
          }
        : {
            heading: '상승 1위',
            main: '--',
            sub: '--',
            subColor: '#706B62',
          },
    worstDown
      ? {
          heading: '하락 1위',
          main: worstDown.label,
          sub: `${worstDown.ticker}  ${worstDown.returnDisplay}`,
          subColor: directionColorHex(worstDown.direction),
        }
      : {
          heading: '하락 1위',
          main: '없음',
          sub: '전 섹터 강세',
          subColor: '#706B62',
        },
    {
      heading: '섹터 등락 수',
      main: `상승 ${Math.max(0, Math.round(safePct(payload.upCount)))} · 하락 ${Math.max(0, Math.round(safePct(payload.downCount)))}`,
      sub: `총 ${sorted.length}개 미국 섹터 ETF`,
      subColor: '#545049',
    },
  ];

  summaryItems.forEach((cell, idx) => {
    const cx = padX + idx * colW;
    if (idx > 0) {
      ctx.strokeStyle = '#DCD7CA';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, summaryTop + 4);
      ctx.lineTo(cx, summaryTop + 90);
      ctx.stroke();
    }
    const textX = idx > 0 ? cx + 22 : cx;
    const availW = colW - (idx > 0 ? 32 : 16);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#706B62';
    ctx.font = `600 17px ${CANVAS_SANS_FONT}`;
    ctx.fillText(cell.heading, textX, summaryTop + 22);

    ctx.fillStyle = '#141413';
    setFittedCanvasFont(ctx, cell.main, 800, 28, 20, CANVAS_SANS_FONT, availW);
    ctx.fillText(cell.main, textX, summaryTop + 58, availW);

    ctx.fillStyle = cell.subColor;
    setFittedCanvasFont(ctx, cell.sub, 700, 19, 15, CANVAS_MONO_FONT, availW);
    ctx.fillText(cell.sub, textX, summaryTop + 86, availW);
  });

  drawHorizontalRule(ctx, padX, size - padX, 274);

  const listTop = 310;
  const rowH = 68;
  let maxAbsReturn = 1;
  for (const r of sorted) {
    const abs = Math.abs(safePct(r.returnPct));
    if (abs > maxAbsReturn) maxAbsReturn = abs;
  }
  const barTrackX = padX + 236;
  const zeroX = barTrackX + 210;
  const halfTrackW = 202;

  const visibleRows = sorted.slice(0, 9);
  ctx.strokeStyle = '#C9C3B6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(zeroX, listTop - 10);
  ctx.lineTo(zeroX, listTop + Math.max(1, visibleRows.length) * rowH - 18);
  ctx.stroke();

  visibleRows.forEach((row, idx) => {
    const y = listTop + idx * rowH;
    const midY = y + 26;
    if (idx > 0) drawHorizontalRule(ctx, padX, size - padX, y - 6, '#ECE8DF', 1);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#141413';
    ctx.font = `700 22px ${CANVAS_SANS_FONT}`;
    ctx.fillText(row.label, padX, midY + 4);
    ctx.fillStyle = '#706B62';
    ctx.font = `600 15px ${CANVAS_MONO_FONT}`;
    ctx.fillText(row.ticker, padX, midY + 25);

    const retPct = safePct(row.returnPct);
    const barW = Math.max(6, Math.round(Math.min(1, Math.abs(retPct) / maxAbsReturn) * halfTrackW));
    const barX = retPct > 0 ? zeroX : retPct < 0 ? zeroX - barW : zeroX - 3;
    drawRoundedRect(ctx, barX, midY - 9, barW, 22, 6);
    ctx.fillStyle = directionColorHex(row.direction);
    ctx.fill();

    ctx.textAlign = 'right';
    ctx.fillStyle = directionColorHex(row.direction);
    ctx.font = `700 24px ${CANVAS_MONO_FONT}`;
    ctx.fillText(row.returnDisplay, size - padX, midY + 4);
    ctx.fillStyle = '#706B62';
    ctx.font = `500 15px ${CANVAS_SANS_FONT}`;
    ctx.fillText(`거래 비중 ${Math.max(0, safePct(row.sharePct)).toFixed(1)}%`, size - padX, midY + 25);
  });

  drawEditorialCardFooter(ctx, {
    width: size,
    padX,
    ruleY: size - 108,
    textY: size - 72,
    leftText: '참고용 지표이며 매매 권유가 아닙니다',
    domainText: 'roundfolio.net',
    leftSize: 17,
    rightSize: 19,
  });

  return canvas.toDataURL('image/png');
}
