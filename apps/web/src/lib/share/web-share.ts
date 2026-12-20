import { copyTextToClipboard } from '../clipboard.js';

export type ShareActionOutcome =
  | 'native_share'
  | 'native_share_image'
  | 'copy_text'
  | 'copy_link'
  | 'download_png'
  | 'cancelled'
  | 'failed';

export function isMobileNativeSharePreferred(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function') return false;
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  return coarsePointer || mobileUa;
}

export async function shareTextOrCopy(options: {
  title: string;
  text: string;
  url: string;
  clipboardText?: string;
  fallbackMethod?: 'copy_text' | 'copy_link';
  forceNative?: boolean;
}): Promise<ShareActionOutcome> {
  const canNative =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    (options.forceNative === true || isMobileNativeSharePreferred());

  if (canNative) {
    try {
      const nativeText =
        options.url && options.text.includes(options.url)
          ? options.text.replace(options.url, '').replace(/\s+$/, '').trim()
          : options.text;
      await navigator.share({
        title: options.title,
        ...(nativeText ? { text: nativeText } : {}),
        url: options.url,
      });
      return 'native_share';
    } catch (err) {
      if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to clipboard when native share rejects for non-cancel reasons
    }
  }

  const copied = await copyTextToClipboard(options.clipboardText ?? options.text);
  if (!copied) return 'failed';
  return options.fallbackMethod ?? 'copy_text';
}

export function dataUrlToPngBlob(dataUrl: string): Blob {
  if (typeof dataUrl !== 'string' || !/^data:image\/png;base64,/i.test(dataUrl)) {
    throw new Error('Invalid PNG data URL.');
  }
  const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'image/png' });
}

export function downloadPngDataUrl(dataUrl: string, filename: string): void {
  let href = dataUrl;
  let blobUrl: string | null = null;
  try {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      blobUrl = URL.createObjectURL(dataUrlToPngBlob(dataUrl));
      href = blobUrl;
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
}

export async function shareImageOrDownload(options: {
  dataUrl: string;
  filename: string;
  title: string;
  text?: string;
  url?: string;
  forceNative?: boolean;
}): Promise<ShareActionOutcome> {
  const useNative =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    typeof File !== 'undefined' &&
    (options.forceNative === true || isMobileNativeSharePreferred());

  if (useNative) {
    try {
      const blob = dataUrlToPngBlob(options.dataUrl);
      const file = new File([blob], options.filename, { type: 'image/png' });
      const shareData: ShareData = {
        files: [file],
        title: options.title,
        ...(options.text ? { text: options.text } : {}),
        ...(options.url ? { url: options.url } : {}),
      };
      if (navigator.canShare(shareData)) {
        await navigator.share(shareData);
        return 'native_share_image';
      }
    } catch (err) {
      if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to direct PNG download
    }
  }

  downloadPngDataUrl(options.dataUrl, options.filename);
  return 'download_png';
}

/* -------------------------------------------------------------------------- */
/* Shared Canvas Editorial Primitives (reused across all share card PNGs)     */
/* -------------------------------------------------------------------------- */

export const CANVAS_SANS_FONT =
  "'Pretendard Variable', 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
export const CANVAS_SERIF_FONT =
  "'Noto Serif KR', 'Pretendard Variable', 'Pretendard', Georgia, serif";
export const CANVAS_MONO_FONT =
  "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

export async function waitForCanvasFonts(timeoutMs = 400): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    const safeMs = Number.isFinite(timeoutMs) ? Math.min(10_000, Math.max(0, timeoutMs)) : 400;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        document.fonts.ready.catch(() => undefined),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, safeMs);
        }),
      ]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return;
  }
  const radius = Number.isFinite(r) ? Math.max(0, Math.min(r, w / 2, h / 2)) : 0;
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

export function setFittedCanvasFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  startSizePx: number,
  minSizePx: number,
  fontFamily: string,
  maxWidth: number,
  step = 2,
): number {
  const safeText = typeof text === 'string' ? text : '';
  const safeStep = Number.isFinite(step) && step > 0 ? step : 2;
  const safeMin = Number.isFinite(minSizePx) && minSizePx > 0 ? minSizePx : 1;
  let sizePx = Number.isFinite(startSizePx) && startSizePx > 0 ? Math.max(startSizePx, safeMin) : safeMin;
  ctx.font = `${weight} ${sizePx}px ${fontFamily}`;
  if (!Number.isFinite(maxWidth) || maxWidth <= 0) return sizePx;
  while (sizePx > safeMin && ctx.measureText(safeText).width > maxWidth) {
    sizePx = Math.max(safeMin, sizePx - safeStep);
    ctx.font = `${weight} ${sizePx}px ${fontFamily}`;
  }
  return sizePx;
}

export function drawRoundBrandHeader(
  ctx: CanvasRenderingContext2D,
  options: {
    x: number;
    y: number;
    rightX: number;
    sectionLabel: string;
    metaLabel?: string;
    metaColor?: string;
    scale?: number;
  },
): void {
  const scale = options.scale ?? 1;
  ctx.save();
  ctx.translate(options.x, options.y);
  ctx.scale(scale, scale);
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

  const baselineY = options.y + Math.round(24 * scale);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#141413';
  ctx.font = `700 ${Math.round(24 * scale)}px ${CANVAS_SERIF_FONT}`;
  ctx.fillText('라운드', options.x + Math.round(44 * scale), baselineY);

  ctx.fillStyle = '#545049';
  ctx.font = `600 ${Math.round(17 * scale)}px ${CANVAS_SANS_FONT}`;
  ctx.fillText(options.sectionLabel, options.x + Math.round(126 * scale), baselineY - 1);

  if (options.metaLabel) {
    ctx.textAlign = 'right';
    ctx.fillStyle = options.metaColor ?? '#706B62';
    ctx.font = `600 ${Math.round(16 * scale)}px ${CANVAS_SANS_FONT}`;
    ctx.fillText(options.metaLabel, options.rightX, baselineY - 1);
  }
}

export function drawHorizontalRule(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  color = '#DCD7CA',
  lineWidth = 1.5,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
}

export async function createEditorialCardCanvas(options: {
  width: number;
  height: number;
  sheetHex?: string;
}): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas rendering is only available in the browser.');
  }
  await waitForCanvasFonts(400);
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context is unavailable.');
  }

  // Full-bleed warm editorial paper surface (no top accent stripe or double-nested box)
  ctx.fillStyle = options.sheetHex ?? '#FAF9F5';
  ctx.fillRect(0, 0, options.width, options.height);

  return { canvas, ctx };
}

export function drawEditorialCardFooter(
  ctx: CanvasRenderingContext2D,
  options: {
    width: number;
    padX: number;
    ruleY: number;
    textY: number;
    leftText: string;
    domainText: string;
    leftSize?: number;
    rightSize?: number;
  },
): void {
  drawHorizontalRule(ctx, options.padX, options.width - options.padX, options.ruleY, '#DCD7CA', 1.5);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#706B62';
  ctx.font = `500 ${options.leftSize ?? 18}px ${CANVAS_SANS_FONT}`;
  ctx.fillText(options.leftText, options.padX, options.textY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#141413';
  ctx.font = `700 ${options.rightSize ?? 20}px ${CANVAS_MONO_FONT}`;
  ctx.fillText(options.domainText, options.width - options.padX, options.textY);
}

export function wrapCanvasTextLines(
  measureWidth: (text: string) => number,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  if (typeof text !== 'string' || typeof measureWidth !== 'function') return [];
  const cleaned = text.replace(/\s+/g, ' ').trim();
  const safeMaxLines = Number.isFinite(maxLines) ? Math.floor(maxLines) : 0;
  if (!cleaned || safeMaxLines <= 0 || !Number.isFinite(maxWidth) || maxWidth <= 0) return [];
  const rawWords = cleaned.split(' ');
  const words: string[] = [];
  for (const word of rawWords) {
    if (measureWidth(word) <= maxWidth) {
      words.push(word);
      continue;
    }
    let slice = '';
    for (const ch of word) {
      if (slice && measureWidth(slice + ch) > maxWidth) {
        words.push(slice);
        slice = ch;
      } else {
        slice += ch;
      }
    }
    if (slice) words.push(slice);
  }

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

    if (lines.length === safeMaxLines - 1) {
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

  if (current && lines.length < safeMaxLines) {
    lines.push(current);
  }

  if (truncated && lines.length > 0) {
    const lastIdx = lines.length - 1;
    let last = lines[lastIdx]!;
    while (last.length > 2 && measureWidth(`${last}…`) > maxWidth) {
      last = last.slice(0, -1);
      const tailCode = last.charCodeAt(last.length - 1);
      if (tailCode >= 0xd800 && tailCode <= 0xdbff) {
        last = last.slice(0, -1);
      }
    }
    lines[lastIdx] = `${last.replace(/[.,\s]+$/, '')}…`;
  }

  return lines;
}
