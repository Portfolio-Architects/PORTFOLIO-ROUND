import {
  CANVAS_SANS_FONT,
  createEditorialCardCanvas,
  drawEditorialCardFooter,
  drawHorizontalRule,
  drawRoundBrandHeader,
  setFittedCanvasFont,
} from '../share/web-share.js';
import { formatKrwKorean } from './format-krw.js';
import type { ToolGrade } from './us-stock-tax.js';

export { formatKrwKorean };

export interface ShareCardMetric {
  label: string;
  value: string;
}

export interface ShareCardPayload {
  toolTitle: string;
  grade: ToolGrade;
  headlineLabel: string;
  headlineValue: string;
  strategyLabel: string;
  topPercentile: number;
  rankingModeLabel: string;
  metrics: readonly ShareCardMetric[];
  shareUrl: string;
}

function clampTopPercentile(topPercentile: number): number {
  return Number.isFinite(topPercentile)
    ? Math.min(99, Math.max(1, Math.round(topPercentile)))
    : 50;
}

export function buildKakaoShareText(
  payload: ShareCardPayload,
  options?: { includeUrl?: boolean },
): string {
  if (!payload) return '';
  const safeTopPct = clampTopPercentile(payload.topPercentile);
  const lines = [
    `[라운드 ${payload.toolTitle}] 절세 성적표 ${payload.grade}등급`,
    `${payload.headlineLabel}: ${payload.headlineValue} (상위 ${safeTopPct}%)`,
    `선택 전략: ${payload.strategyLabel}`,
  ];
  if (options?.includeUrl !== false) {
    lines.push(`직접 계산해 보기: ${payload.shareUrl}`);
  }
  return lines.join('\n');
}

function getGradeAccentHex(grade: ToolGrade): { bg: string; fg: string } {
  switch (grade) {
    case 'S':
      return { bg: '#1F8A5B', fg: '#FFFFFF' };
    case 'A':
      return { bg: '#2B5CE6', fg: '#FFFFFF' };
    case 'B':
      return { bg: '#D96B4F', fg: '#FFFFFF' };
    case 'C':
      return { bg: '#B66E12', fg: '#FFFFFF' };
    default:
      return { bg: '#57534E', fg: '#FFFFFF' };
  }
}

export async function renderResultCardPngDataUrl(payload: ShareCardPayload): Promise<string> {
  const size = 1080;
  const sansFont = CANVAS_SANS_FONT;
  const gradeTone = getGradeAccentHex(payload.grade);

  const { canvas, ctx } = await createEditorialCardCanvas({
    width: size,
    height: size,
    sheetHex: '#FAF9F5',
  });

  // Brand Mark + Section Label via shared editorial header
  drawRoundBrandHeader(ctx, {
    x: 124,
    y: 132,
    rightX: size - 124,
    sectionLabel: payload.toolTitle,
    scale: 1.35,
  });

  drawHorizontalRule(ctx, 124, size - 124, 212, '#141413', 2);

  // Grade Badge Circle
  ctx.fillStyle = gradeTone.bg;
  ctx.beginPath();
  ctx.arc(204, 336, 72, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = gradeTone.fg;
  ctx.font = `800 76px ${sansFont}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(payload.grade, 204, 338);

  // Headline Metric beside Grade Badge
  const headlineMaxW = size - 124 - 312;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#57534E';
  setFittedCanvasFont(ctx, payload.headlineLabel, 600, 26, 20, sansFont, headlineMaxW);
  ctx.fillText(payload.headlineLabel, 312, 302, headlineMaxW);

  ctx.fillStyle = '#1F1E1C';
  setFittedCanvasFont(ctx, payload.headlineValue, 800, 62, 36, sansFont, headlineMaxW);
  ctx.fillText(payload.headlineValue, 312, 376, headlineMaxW);

  const subLineText = `${payload.rankingModeLabel} 상위 ${clampTopPercentile(payload.topPercentile)}% · ${payload.strategyLabel}`;
  ctx.fillStyle = '#B84D33';
  setFittedCanvasFont(ctx, subLineText, 700, 26, 18, sansFont, headlineMaxW);
  ctx.fillText(subLineText, 312, 424, headlineMaxW);

  // Editorial Hairline Metrics Rows (no rounded box)
  drawHorizontalRule(ctx, 124, size - 124, 496, '#141413', 1.5);

  const visibleMetrics: readonly ShareCardMetric[] = Array.isArray(payload.metrics)
    ? payload.metrics.filter((m): m is ShareCardMetric => Boolean(m)).slice(0, 3)
    : [];
  visibleMetrics.forEach((metric, index) => {
    const rowTop = 524 + index * 104;
    if (index > 0) {
      drawHorizontalRule(ctx, 124, size - 124, rowTop - 22, '#DCD7CA', 1.5);
    }
    ctx.fillStyle = '#57534E';
    setFittedCanvasFont(ctx, metric.label, 600, 26, 20, sansFont, 360);
    ctx.textAlign = 'left';
    ctx.fillText(metric.label, 124, rowTop + 36, 360);

    ctx.fillStyle = '#1F1E1C';
    setFittedCanvasFont(ctx, metric.value, 800, 32, 22, sansFont, 420);
    ctx.textAlign = 'right';
    ctx.fillText(metric.value, size - 124, rowTop + 38, 420);
  });

  drawEditorialCardFooter(ctx, {
    width: size,
    padX: 124,
    ruleY: 856,
    textY: 902,
    leftText: '2026년 한국 세법 기준 추정 시뮬레이션 · 참고용 지표',
    domainText: 'roundfolio.net/tools',
    leftSize: 21,
    rightSize: 22,
  });

  return canvas.toDataURL('image/png');
}
