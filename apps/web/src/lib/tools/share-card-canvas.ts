import type { ToolGrade } from './us-stock-tax.js';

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

export function formatKrwKorean(amount: number): string {
  if (!Number.isFinite(amount)) return '0원';
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  if (abs === 0) return '0원';
  if (abs >= 10_000) {
    const totalMan = Math.round(abs / 10_000);
    if (totalMan >= 10_000) {
      const eok = Math.floor(totalMan / 10_000);
      const man = totalMan % 10_000;
      return man > 0
        ? `${sign}${eok.toLocaleString('ko-KR')}억 ${man.toLocaleString('ko-KR')}만 원`
        : `${sign}${eok.toLocaleString('ko-KR')}억 원`;
    }
    return `${sign}${totalMan.toLocaleString('ko-KR')}만 원`;
  }
  return `${sign}${abs.toLocaleString('ko-KR')}원`;
}

export function buildKakaoShareText(payload: ShareCardPayload): string {
  return [
    `[라운드 ${payload.toolTitle}] 절세 성적표 ${payload.grade}등급`,
    `${payload.headlineLabel}: ${payload.headlineValue} (상위 ${payload.topPercentile}%)`,
    `선택 전략: ${payload.strategyLabel}`,
    `직접 계산해 보기: ${payload.shareUrl}`,
  ].join('\n');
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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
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
    sizePx -= 2;
    ctx.font = `${weight} ${sizePx}px ${fontFamily}`;
  }
  return sizePx;
}

export async function renderResultCardPngDataUrl(payload: ShareCardPayload): Promise<string> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas rendering is only available in the browser.');
  }

  // Wait briefly for web fonts (Pretendard) without hanging offline
  if (document.fonts && document.fonts.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => setTimeout(resolve, 400)),
    ]);
  }

  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context is unavailable.');
  }

  const sansFont = "'Pretendard Variable', 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
  const gradeTone = getGradeAccentHex(payload.grade);

  // Warm Ivory Editorial Canvas Background (#F9F8F6)
  ctx.fillStyle = '#F9F8F6';
  ctx.fillRect(0, 0, size, size);

  // Outer Elevated Card (#FFFFFF with #E8E4DE hairline)
  drawRoundedRect(ctx, 64, 64, size - 128, size - 128, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E8E4DE';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top Coral Editorial Accent Bar
  ctx.fillStyle = '#D96B4F';
  drawRoundedRect(ctx, 64, 64, size - 128, 12, 6);
  ctx.fill();

  // Brand Mark (Round Open Circle + Dot) + Brand Label
  ctx.save();
  ctx.translate(128, 134);
  ctx.beginPath();
  ctx.arc(22, 22, 16, 0.72, Math.PI * 2 - 0.55);
  ctx.strokeStyle = '#D96B4F';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(36, 20, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#1F1E1C';
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#1F1E1C';
  ctx.font = `800 32px ${sansFont}`;
  ctx.fillText('라운드', 190, 167);

  ctx.fillStyle = '#78716C';
  const titleMaxW = size - 124 - 305;
  setFittedFont(ctx, payload.toolTitle, 500, 24, 18, sansFont, titleMaxW);
  ctx.fillText(payload.toolTitle, 305, 166, titleMaxW);

  // Hairline divider
  ctx.strokeStyle = '#E8E4DE';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(124, 212);
  ctx.lineTo(size - 124, 212);
  ctx.stroke();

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

  // Headline Metric beside Grade Badge (auto-shrunk to prevent right-edge clipping on extreme values)
  const headlineMaxW = size - 124 - 312;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#57534E';
  setFittedFont(ctx, payload.headlineLabel, 600, 26, 20, sansFont, headlineMaxW);
  ctx.fillText(payload.headlineLabel, 312, 302, headlineMaxW);

  ctx.fillStyle = '#1F1E1C';
  setFittedFont(ctx, payload.headlineValue, 800, 62, 36, sansFont, headlineMaxW);
  ctx.fillText(payload.headlineValue, 312, 376, headlineMaxW);

  const subLineText = `${payload.rankingModeLabel} 상위 ${payload.topPercentile}% · ${payload.strategyLabel}`;
  ctx.fillStyle = '#B84D33';
  setFittedFont(ctx, subLineText, 700, 26, 18, sansFont, headlineMaxW);
  ctx.fillText(subLineText, 312, 424, headlineMaxW);

  // Structured Metrics Box
  drawRoundedRect(ctx, 124, 480, size - 248, 340, 20);
  ctx.fillStyle = '#F9F8F6';
  ctx.fill();
  ctx.strokeStyle = '#E8E4DE';
  ctx.lineWidth = 2;
  ctx.stroke();

  const visibleMetrics = payload.metrics.slice(0, 3);
  visibleMetrics.forEach((metric, index) => {
    const rowTop = 516 + index * 102;
    if (index > 0) {
      ctx.strokeStyle = '#E8E4DE';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(160, rowTop - 16);
      ctx.lineTo(size - 160, rowTop - 16);
      ctx.stroke();
    }
    ctx.fillStyle = '#57534E';
    setFittedFont(ctx, metric.label, 600, 26, 20, sansFont, 340);
    ctx.textAlign = 'left';
    ctx.fillText(metric.label, 164, rowTop + 42, 340);

    ctx.fillStyle = '#1F1E1C';
    setFittedFont(ctx, metric.value, 800, 32, 22, sansFont, 390);
    ctx.textAlign = 'right';
    ctx.fillText(metric.value, size - 164, rowTop + 44, 390);
  });

  // Footer Watermark & 2026 Disclaimer
  ctx.textAlign = 'left';
  ctx.fillStyle = '#78716C';
  ctx.font = `500 21px ${sansFont}`;
  ctx.fillText('2026년 한국 세법 기준 추정 시뮬레이션 · 참고용 지표', 124, 902);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#1F1E1C';
  ctx.font = `700 24px ${sansFont}`;
  ctx.fillText('roundfolio.net/tools', size - 124, 902);

  return canvas.toDataURL('image/png');
}

export async function downloadResultCardPng(
  payload: ShareCardPayload,
  filename: string,
): Promise<string> {
  const dataUrl = await renderResultCardPngDataUrl(payload);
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
