export interface OrphanTightenOptions {
  /** Maximum visible characters on the last line treated as a dangling orphan (default: 5). */
  maxOrphanChars?: number;
  /** Starting letter-spacing to test (in em, slightly tighter than base -0.01em). */
  startLetterSpacingEm?: number;
  /** Minimum (tightest) letter-spacing allowed to preserve legibility (default: -0.048em). */
  minLetterSpacingEm?: number;
  /** Step size in em for progressive tightening (default: -0.004em). */
  stepEm?: number;
}

export const DEFAULT_ORPHAN_OPTIONS: Required<OrphanTightenOptions> = {
  maxOrphanChars: 5,
  startLetterSpacingEm: -0.014,
  minLetterSpacingEm: -0.048,
  stepEm: -0.004,
};

/**
 * Pure helper exported for unit tests: computes the candidate em steps to probe.
 */
export function buildLetterSpacingSteps(options: OrphanTightenOptions = {}): number[] {
  const { startLetterSpacingEm, minLetterSpacingEm, stepEm } = {
    ...DEFAULT_ORPHAN_OPTIONS,
    ...options,
  };
  if (
    !Number.isFinite(startLetterSpacingEm) ||
    !Number.isFinite(minLetterSpacingEm) ||
    !Number.isFinite(stepEm) ||
    stepEm >= -0.0001 ||
    startLetterSpacingEm < minLetterSpacingEm
  ) {
    return [];
  }
  const steps: number[] = [];
  for (
    let val = startLetterSpacingEm;
    val >= minLetterSpacingEm - 0.0005 && steps.length < 100;
    val += stepEm
  ) {
    const rawClamped = Math.max(minLetterSpacingEm, Number(val.toFixed(4)));
    const clamped = rawClamped === 0 ? 0 : rawClamped;
    if (steps.length === 0 || steps[steps.length - 1] !== clamped) {
      steps.push(clamped);
    }
    if (clamped <= minLetterSpacingEm) break;
  }
  const rawFinalMin = Number(minLetterSpacingEm.toFixed(4));
  const finalMin = rawFinalMin === 0 ? 0 : rawFinalMin;
  if (steps.length > 0 && steps[steps.length - 1]! > finalMin) {
    steps.push(finalMin);
  }
  return steps;
}

const TRAILING_PUNCT_RE = /^[.,!?…·"'”’)\]]$/;

/**
 * Pure helper exported for unit tests: counts meaningful visible characters on the final line,
 * ignoring whitespace and punctuation so "내용이었다." counts as 5 Korean chars, not 6.
 */
export function countOrphanContentChars(text: string): number {
  if (typeof text !== 'string') return 0;
  let content = 0;
  let visible = 0;
  for (const ch of text) {
    if (/\s/.test(ch)) continue;
    visible++;
    if (!TRAILING_PUNCT_RE.test(ch)) {
      content++;
    }
  }
  if (visible === 0) return 0;
  return content > 0 ? content : 1;
}

interface TextCursor {
  node: Text;
  start: number;
  end: number;
  ch: string;
}

function getCharTop(range: Range, cursor: TextCursor): number | null {
  range.setStart(cursor.node, cursor.start);
  range.setEnd(cursor.node, cursor.end);
  const rects = range.getClientRects();
  for (let i = rects.length - 1; i >= 0; i--) {
    const r = rects[i];
    if (r && r.width > 0 && r.height > 0) {
      return r.top;
    }
  }
  return null;
}

/**
 * Measures how many visible (non-whitespace) characters sit alone on the final rendered line
 * of a multi-line block element. Returns null for single-line blocks or unmeasurable nodes.
 */
export function measureLastLineVisibleChars(
  el: HTMLElement,
  maxScanChars = DEFAULT_ORPHAN_OPTIONS.maxOrphanChars,
): number | null {
  if (typeof document === 'undefined' || !el.isConnected) return null;

  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    const textNode = current as Text;
    if (textNode.data.length > 0 && !textNode.parentElement?.closest('code, pre, svg, table, figure')) {
      textNodes.push(textNode);
    }
    current = walker.nextNode();
  }

  if (textNodes.length === 0) return null;

  // Locate first visible character (surrogate-pair safe) to verify paragraph wraps onto 2+ lines
  let firstCursor: TextCursor | null = null;
  for (const node of textNodes) {
    const data = node.data;
    for (let i = 0; i < data.length; i++) {
      const code = data.charCodeAt(i);
      const nextCode = i + 1 < data.length ? data.charCodeAt(i + 1) : 0;
      const isSurrogatePair =
        code >= 0xd800 && code <= 0xdbff && nextCode >= 0xdc00 && nextCode <= 0xdfff;
      const end = isSurrogatePair ? i + 2 : i + 1;
      const ch = data.slice(i, end);
      if (!/\s/.test(ch)) {
        firstCursor = { node, start: i, end, ch };
        break;
      }
      if (isSurrogatePair) i++;
    }
    if (firstCursor) break;
  }
  if (!firstCursor) return null;

  // Collect trailing visible characters backward (extra buffer for trailing punctuation)
  const safeMaxScan =
    Number.isFinite(maxScanChars) && maxScanChars >= 1
      ? Math.min(50, Math.floor(maxScanChars))
      : DEFAULT_ORPHAN_OPTIONS.maxOrphanChars;
  const trailing: TextCursor[] = [];
  const limit = safeMaxScan + 6;
  for (let nIdx = textNodes.length - 1; nIdx >= 0 && trailing.length < limit; nIdx--) {
    const node = textNodes[nIdx]!;
    const data = node.data;
    for (let i = data.length - 1; i >= 0 && trailing.length < limit; i--) {
      const code = data.charCodeAt(i);
      const prevCode = i > 0 ? data.charCodeAt(i - 1) : 0;
      const isSurrogatePair =
        code >= 0xdc00 && code <= 0xdfff && prevCode >= 0xd800 && prevCode <= 0xdbff;
      const start = isSurrogatePair ? i - 1 : i;
      const end = i + 1;
      const ch = data.slice(start, end);
      if (!/\s/.test(ch)) {
        trailing.push({ node, start, end, ch });
      }
      if (isSurrogatePair) i--;
    }
  }
  if (trailing.length === 0) return null;

  const range = document.createRange();
  const firstTop = getCharTop(range, firstCursor);
  const lastCursor = trailing[0]!;
  const lastTop = getCharTop(range, lastCursor);
  if (firstTop === null || lastTop === null) return null;

  // Single-line paragraph -> no orphan possible
  if (lastTop - firstTop < 4) return null;

  const lastLineChars: string[] = [lastCursor.ch];
  for (let i = 1; i < trailing.length; i++) {
    const cursor = trailing[i]!;
    const top = getCharTop(range, cursor);
    if (top === null) continue;
    if (Math.abs(top - lastTop) <= 4) {
      lastLineChars.push(cursor.ch);
      const contentCount = countOrphanContentChars(lastLineChars.join(''));
      if (contentCount > safeMaxScan) return contentCount;
    } else {
      break;
    }
  }

  return countOrphanContentChars(lastLineChars.join(''));
}

/**
 * Tightens letter-spacing subtly when a paragraph ends with a short orphan (1~5 visible chars).
 * Rolls back to default spacing if the orphan cannot be pulled up within the safe legibility cap.
 */
export function tightenParagraphOrphan(
  el: HTMLElement,
  options: OrphanTightenOptions = {},
): boolean {
  const cfg = { ...DEFAULT_ORPHAN_OPTIONS, ...options };

  // Reset prior inline adjustment so resize/reflow always recalculates from clean baseline
  el.style.letterSpacing = '';
  delete el.dataset.orphanTightened;

  if (el.querySelector('br, code, pre, img, svg, table')) return false;
  const baseRect = el.getBoundingClientRect();
  if (baseRect.width < 160 || baseRect.height < 24) return false;

  const lastLineCount = measureLastLineVisibleChars(el, cfg.maxOrphanChars);
  if (lastLineCount === null || lastLineCount < 1 || lastLineCount > cfg.maxOrphanChars) {
    return false;
  }

  const baseHeight = baseRect.height;
  const steps = buildLetterSpacingSteps(cfg);

  for (const em of steps) {
    el.style.letterSpacing = `${em.toFixed(3)}em`;
    const nextHeight = el.getBoundingClientRect().height;
    if (nextHeight < baseHeight - 4) {
      const afterCount = measureLastLineVisibleChars(el, cfg.maxOrphanChars);
      if (afterCount === null || afterCount > cfg.maxOrphanChars) {
        el.dataset.orphanTightened = `${em.toFixed(3)}em`;
        return true;
      }
    }
  }

  // Could not eliminate orphan safely -> restore untouched default letter-spacing
  el.style.letterSpacing = '';
  return false;
}

export function tightenAllEditorialOrphans(
  root: Pick<ParentNode, 'querySelectorAll'> = document,
  options: OrphanTightenOptions = {},
): number {
  const targets = root.querySelectorAll<HTMLElement>(
    '.editorial-prose p, .editorial-prose li, [data-orphan-tighten]',
  );
  let tightened = 0;
  for (const el of targets) {
    if (el.closest('table, figure')) continue;
    if (tightenParagraphOrphan(el, options)) {
      tightened++;
    }
  }
  return tightened;
}

let orphanTightenCleanup: (() => void) | null = null;

export function initEditorialOrphanTightening(options: OrphanTightenOptions = {}): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (orphanTightenCleanup) {
    orphanTightenCleanup();
    orphanTightenCleanup = null;
  }

  const hasTargets = () =>
    Boolean(document.querySelector('.editorial-prose p, .editorial-prose li, [data-orphan-tighten]'));
  if (!hasTargets()) return;

  let rafId = 0;
  let lastWidth = window.innerWidth;
  let disposed = false;

  const scheduleRun = () => {
    if (disposed) return;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (!disposed) tightenAllEditorialOrphans(document, options);
    });
  };

  scheduleRun();

  if (document.fonts && typeof document.fonts.ready?.then === 'function') {
    document.fonts.ready.then(scheduleRun).catch(() => {});
  }

  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  const onWidthChange = () => {
    const nextWidth = window.innerWidth;
    if (Math.abs(nextWidth - lastWidth) < 2) return;
    lastWidth = nextWidth;
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(scheduleRun, 120);
  };

  window.addEventListener('resize', onWidthChange, { passive: true });
  orphanTightenCleanup = () => {
    disposed = true;
    window.removeEventListener('resize', onWidthChange);
    if (rafId) cancelAnimationFrame(rafId);
    if (resizeTimer) clearTimeout(resizeTimer);
  };
}
