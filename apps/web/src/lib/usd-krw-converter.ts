/**
 * Automatic Korean USD amount detection and KRW conversion tooltip helper.
 * Detects expressions like `7,400억 달러`, `-424억 달러`, `1조 8,000억 달러`,
 * `1,950~2,050억 달러`, `5,000억~6,000억 달러`, `400억 달러대` inside article
 * prose/tables, adds a subtle dotted underline, and shows live-rate KRW on
 * hover (desktop), tap (mobile), or keyboard focus.
 */

export const DEFAULT_USD_KRW_RATE = 1350;

export interface ParsedUsdMatch {
  start: number;
  end: number;
  raw: string;
  minUsd: number;
  maxUsd: number | null;
  hasExplicitPlus: boolean;
  isBand: boolean;
}

const UNIT_MULTIPLIER: Record<string, number> = {
  조: 1e12,
  억: 1e8,
  만: 1e4,
};

const NUM_CORE = '(?:\\d{1,3}(?:,\\d{3})*(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';

const USD_EXPR_PATTERN = new RegExp(
  [
    // 1. Compound 조 + 억 (e.g. 1조 8,000억 달러)
    `(?<cJoSign>[+-]?)(?<cJo>${NUM_CORE})\\s*조\\s*(?<cEok>${NUM_CORE})\\s*억\\s*달러(?<cJoBand>대)?`,
    // 2. Compound 억 + 만 (e.g. 486억 1,000만 달러)
    `(?<cEokSign>[+-]?)(?<cEok2>${NUM_CORE})\\s*억\\s*(?<cMan>${NUM_CORE})\\s*만\\s*달러(?<cEokBand>대)?`,
    // 3. Range with unit on both sides (e.g. 5,000억~6,000억 달러)
    `(?<r1Sign>[+-]?)(?<r1Num>${NUM_CORE})\\s*(?<r1Unit>조|억|만)\\s*~\\s*(?<r2Sign>[+-]?)(?<r2Num>${NUM_CORE})\\s*(?<r2Unit>조|억|만)\\s*달러(?<rBothBand>대)?`,
    // 4. Range with shared trailing unit (e.g. 1,950~2,050억 달러, 50~80달러)
    `(?<rs1Sign>[+-]?)(?<rs1Num>${NUM_CORE})\\s*~\\s*(?<rs2Sign>[+-]?)(?<rs2Num>${NUM_CORE})\\s*(?<rsUnit>조|억|만)?\\s*달러(?<rsBand>대)?`,
    // 5. Single amount (e.g. 7,400억 달러, -424억 달러, 2.7조 달러, 400억 달러대, 150달러)
    `(?<sSign>[+-]?)(?<sNum>${NUM_CORE})\\s*(?<sUnit>조|억|만)?\\s*달러(?<sBand>대)?`,
  ].join('|'),
  'g',
);

const FOLLOWING_KRW_ANCHOR_RE =
  /^\s*\(\s*(?:약\s*)?[+-]?[\d,.]+\s*(?:~\s*[+-]?[\d,.]+\s*)?(?:경|조|억|만)?\s*(?:[\d,.]+\s*(?:조|억|만)\s*)?원/;

const FOLLOWING_FX_DEF_RE = /^\s*(?:=|당)/;

function parseNum(raw: string | undefined): number {
  if (!raw) return NaN;
  return Number(raw.replace(/,/g, ''));
}

function applySign(sign: string | undefined, value: number): number {
  return sign === '-' ? -value : value;
}

function isWordBoundaryBefore(text: string, index: number): boolean {
  if (index <= 0) return true;
  const prev = text[index - 1] ?? '';
  return !/[\d.,]/.test(prev);
}

/**
 * Finds all convertible Korean USD expressions in `text`.
 * Pass `trailingContext` (e.g. text immediately following a `<strong>` tag)
 * so an explicit KRW anchor like `<strong>7,400억 달러</strong>(약 980조 원)` is skipped.
 */
export function findKoreanUsdMatches(text: string, trailingContext = ''): ParsedUsdMatch[] {
  if (typeof text !== 'string' || !text.includes('달러')) return [];
  const safeTrailing = typeof trailingContext === 'string' ? trailingContext : '';

  const matches: ParsedUsdMatch[] = [];
  USD_EXPR_PATTERN.lastIndex = 0;

  let m: RegExpExecArray | null;
  while ((m = USD_EXPR_PATTERN.exec(text)) !== null) {
    const start = m.index;
    const raw = m[0];
    const end = start + raw.length;

    if (!isWordBoundaryBefore(text, start)) continue;

    const after = text.slice(end) + (end === text.length ? safeTrailing : '');
    if (FOLLOWING_KRW_ANCHOR_RE.test(after)) continue;

    const g = m.groups ?? {};
    let minUsd = NaN;
    let maxUsd: number | null = null;
    let hasExplicitPlus = false;
    let isBand = false;

    if (g.cJo && g.cEok) {
      const val = parseNum(g.cJo) * 1e12 + parseNum(g.cEok) * 1e8;
      minUsd = applySign(g.cJoSign, val);
      hasExplicitPlus = g.cJoSign === '+';
      isBand = Boolean(g.cJoBand);
    } else if (g.cEok2 && g.cMan) {
      const val = parseNum(g.cEok2) * 1e8 + parseNum(g.cMan) * 1e4;
      minUsd = applySign(g.cEokSign, val);
      hasExplicitPlus = g.cEokSign === '+';
      isBand = Boolean(g.cEokBand);
    } else if (g.r1Num && g.r2Num && g.r1Unit && g.r2Unit) {
      const mult1 = UNIT_MULTIPLIER[g.r1Unit] ?? 1;
      const mult2 = UNIT_MULTIPLIER[g.r2Unit] ?? 1;
      minUsd = applySign(g.r1Sign, parseNum(g.r1Num) * mult1);
      maxUsd = applySign(g.r2Sign, parseNum(g.r2Num) * mult2);
      hasExplicitPlus = g.r1Sign === '+';
      isBand = Boolean(g.rBothBand);
    } else if (g.rs1Num && g.rs2Num) {
      const mult = g.rsUnit ? (UNIT_MULTIPLIER[g.rsUnit] ?? 1) : 1;
      minUsd = applySign(g.rs1Sign, parseNum(g.rs1Num) * mult);
      maxUsd = applySign(g.rs2Sign, parseNum(g.rs2Num) * mult);
      hasExplicitPlus = g.rs1Sign === '+';
      isBand = Boolean(g.rsBand);
    } else if (g.sNum) {
      const mult = g.sUnit ? (UNIT_MULTIPLIER[g.sUnit] ?? 1) : 1;
      minUsd = applySign(g.sSign, parseNum(g.sNum) * mult);
      hasExplicitPlus = g.sSign === '+';
      isBand = Boolean(g.sBand);
    }

    if (!Number.isFinite(minUsd) || minUsd === 0) continue;
    if (maxUsd !== null && !Number.isFinite(maxUsd)) continue;

    // Skip literal exchange-rate definitions like `1달러 = 1,320원` or `1달러당 1,320원`
    if (maxUsd === null && Math.abs(minUsd) === 1 && FOLLOWING_FX_DEF_RE.test(after)) {
      continue;
    }

    matches.push({
      start,
      end,
      raw,
      minUsd,
      maxUsd,
      hasExplicitPlus,
      isBand,
    });
  }

  return matches;
}

interface FormattedKrwUnit {
  numText: string;
  unit: '' | '만' | '억' | '조';
}

function formatOneDecimalTrimmed(value: number): string {
  const fixed = value.toFixed(1);
  const trimmed = fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed;
  const num = Number(trimmed);
  return Number.isInteger(num)
    ? num.toLocaleString('en-US')
    : num.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function formatKrwParts(krwValue: number, explicitPlus = false): FormattedKrwUnit {
  if (!Number.isFinite(krwValue)) return { numText: '0', unit: '' };
  const sign = krwValue < 0 ? '-' : explicitPlus ? '+' : '';
  const abs = Math.abs(krwValue);

  if (abs >= 1e13) {
    // >= 10조: integer 조 (e.g. 979조, 56조, 2,381조)
    const jo = Math.round(abs / 1e12);
    return { numText: `${sign}${jo.toLocaleString('en-US')}`, unit: '조' };
  }

  if (abs >= 1e12) {
    // 1조 ~ 10조: 1 decimal 조 (e.g. 2.8조, 4조)
    const jo = abs / 1e12;
    return { numText: `${sign}${formatOneDecimalTrimmed(jo)}`, unit: '조' };
  }

  if (abs >= 1e11) {
    // 1,000억 ~ 1조: round to nearest 10억 (e.g. 6,610억, 1,320억)
    const eok = Math.round(abs / 1e9) * 10;
    if (eok >= 10000) {
      return { numText: `${sign}1`, unit: '조' };
    }
    return { numText: `${sign}${eok.toLocaleString('en-US')}`, unit: '억' };
  }

  if (abs >= 1e9) {
    // 10억 ~ 1,000억: integer 억 (e.g. 132억, 13억)
    const eok = Math.round(abs / 1e8);
    return { numText: `${sign}${eok.toLocaleString('en-US')}`, unit: '억' };
  }

  if (abs >= 1e8) {
    // 1억 ~ 10억: 1 decimal 억 (e.g. 1.3억)
    const eok = abs / 1e8;
    return { numText: `${sign}${formatOneDecimalTrimmed(eok)}`, unit: '억' };
  }

  if (abs >= 1e7) {
    // 1,000만 ~ 1억: round to nearest 10만 (e.g. 1,320만)
    const man = Math.round(abs / 1e5) * 10;
    if (man >= 10000) {
      return { numText: `${sign}1`, unit: '억' };
    }
    return { numText: `${sign}${man.toLocaleString('en-US')}`, unit: '만' };
  }

  if (abs >= 1e4) {
    // 1만 ~ 1,000만: integer 만 (e.g. 13만)
    const man = Math.round(abs / 1e4);
    return { numText: `${sign}${man.toLocaleString('en-US')}`, unit: '만' };
  }

  // < 1만: round to nearest 100원 when >= 1,000원 (carry 10,000원 -> 1만 원)
  const won = abs >= 1000 ? Math.round(abs / 100) * 100 : Math.round(abs);
  if (won === 0) {
    return { numText: '0', unit: '' };
  }
  if (won >= 10000) {
    return { numText: `${sign}1`, unit: '만' };
  }
  return { numText: `${sign}${won.toLocaleString('en-US')}`, unit: '' };
}

export function formatKrwAmount(krwValue: number, explicitPlus = false, isBand = false): string {
  const { numText, unit } = formatKrwParts(krwValue, explicitPlus);
  const wonSuffix = unit ? `${unit} 원` : '원';
  return `약 ${numText}${wonSuffix}${isBand ? '대' : ''}`;
}

export function formatUsdMatchToKrw(
  match: Pick<ParsedUsdMatch, 'minUsd' | 'maxUsd' | 'hasExplicitPlus' | 'isBand'>,
  usdKrwRate: number,
): string {
  if (!match) return formatKrwAmount(0);
  const safeRate = Number.isFinite(usdKrwRate) && usdKrwRate > 0 ? usdKrwRate : DEFAULT_USD_KRW_RATE;

  if (match.maxUsd === null) {
    return formatKrwAmount(match.minUsd * safeRate, match.hasExplicitPlus, match.isBand);
  }

  const low = formatKrwParts(match.minUsd * safeRate, match.hasExplicitPlus);
  const high = formatKrwParts(match.maxUsd * safeRate, false);
  const bandSuffix = match.isBand ? '대' : '';

  if (low.unit === high.unit) {
    const wonSuffix = high.unit ? `${high.unit} 원` : '원';
    return `약 ${low.numText}~${high.numText}${wonSuffix}${bandSuffix}`;
  }

  const wonSuffix = high.unit ? `${high.unit} 원` : '원';
  return `약 ${low.numText}${low.unit}~${high.numText}${wonSuffix}${bandSuffix}`;
}

export function formatExchangeRateMeta(usdKrwRate: number): string {
  const safeRate = Number.isFinite(usdKrwRate) && usdKrwRate > 0 ? usdKrwRate : DEFAULT_USD_KRW_RATE;
  return `1달러 = ${Math.round(safeRate).toLocaleString('en-US')}원 기준`;
}

const SKIP_ANCESTOR_SELECTOR = [
  'a',
  'button',
  'code',
  'pre',
  'script',
  'style',
  'svg',
  'figure',
  'h1',
  'h2',
  'h3',
  'h4',
  'u',
  'input',
  'textarea',
  'select',
  '[data-usd-krw-ignore]',
  '[data-usd-krw-term]',
  '[data-briefing-editor]',
].join(',');

const BLOCK_BOUNDARY_TAGS = new Set([
  'P',
  'DIV',
  'TD',
  'TH',
  'LI',
  'BLOCKQUOTE',
  'SECTION',
  'ARTICLE',
  'HEADER',
  'FOOTER',
  'TR',
]);

function peekFollowingInlineText(textNode: Text): string {
  let curr: Node | null = textNode;
  while (curr) {
    let sibling = curr.nextSibling;
    while (sibling) {
      if (sibling.nodeType === Node.TEXT_NODE) {
        const val = sibling.nodeValue ?? '';
        if (val.length > 0) return val;
      } else if (sibling.nodeType === Node.ELEMENT_NODE) {
        const el = sibling as Element;
        if (BLOCK_BOUNDARY_TAGS.has(el.tagName)) return '';
        const text = el.textContent ?? '';
        if (text.length > 0) return text;
      }
      sibling = sibling.nextSibling;
    }
    const parent: HTMLElement | null = curr.parentElement;
    if (!parent || BLOCK_BOUNDARY_TAGS.has(parent.tagName)) break;
    curr = parent;
  }
  return '';
}

function getOrCreatePopover(): HTMLDivElement {
  let el = document.getElementById('usd-krw-popover') as HTMLDivElement | null;
  if (el) return el;

  el = document.createElement('div');
  el.id = 'usd-krw-popover';
  el.className = 'usd-krw-popover';
  el.setAttribute('role', 'tooltip');
  el.setAttribute('aria-hidden', 'true');
  el.dataset.open = 'false';

  const valueEl = document.createElement('div');
  valueEl.className = 'usd-krw-popover-value font-mono-num';
  valueEl.dataset.popoverValue = '';

  const rateEl = document.createElement('div');
  rateEl.className = 'usd-krw-popover-rate font-mono-num';
  rateEl.dataset.popoverRate = '';

  el.appendChild(valueEl);
  el.appendChild(rateEl);
  document.body.appendChild(el);
  return el;
}

interface UsdKrwRuntimeState {
  currentRate: number;
  hasServerRate: boolean;
  rateFetchStarted: boolean;
  globalBound: boolean;
  activeTerm: HTMLElement | null;
  pinnedByClick: boolean;
  hideTimer: number | undefined;
  terms: Set<HTMLElement>;
}

const usdKrwRuntime: UsdKrwRuntimeState = {
  currentRate: DEFAULT_USD_KRW_RATE,
  hasServerRate: false,
  rateFetchStarted: false,
  globalBound: false,
  activeTerm: null,
  pinnedByClick: false,
  hideTimer: undefined,
  terms: new Set<HTMLElement>(),
};

/**
 * Enhances all Korean USD expressions inside `[data-usd-krw-scope]` containers
 * with subtle dotted underlines and a floating KRW conversion popover.
 * Idempotent: safe to call repeatedly after inline DOM updates without duplicating listeners.
 */
export function initUsdKrwTooltips(rootSelector = '[data-usd-krw-scope]'): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const scopes = Array.from(document.querySelectorAll<HTMLElement>(rootSelector));
  if (scopes.length === 0) return;

  for (const scope of scopes) {
    const rawRate = Number(scope.dataset.usdkrw);
    if (Number.isFinite(rawRate) && rawRate > 500 && rawRate < 5000) {
      usdKrwRuntime.currentRate = rawRate;
      usdKrwRuntime.hasServerRate = true;
      break;
    }
  }

  // Prune detached terms left behind by prior inline body replacements
  for (const existing of Array.from(usdKrwRuntime.terms)) {
    if (!existing.isConnected) {
      usdKrwRuntime.terms.delete(existing);
    }
  }
  if (usdKrwRuntime.activeTerm && !usdKrwRuntime.activeTerm.isConnected) {
    if (usdKrwRuntime.hideTimer) {
      window.clearTimeout(usdKrwRuntime.hideTimer);
      usdKrwRuntime.hideTimer = undefined;
    }
    usdKrwRuntime.activeTerm = null;
    usdKrwRuntime.pinnedByClick = false;
    const stalePopover = document.getElementById('usd-krw-popover');
    if (stalePopover) {
      stalePopover.dataset.open = 'false';
      stalePopover.setAttribute('aria-hidden', 'true');
    }
  }

  const newTerms: HTMLElement[] = [];

  for (const scope of scopes) {
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];

    let node = walker.nextNode();
    while (node) {
      const textNode = node as Text;
      const value = textNode.nodeValue ?? '';
      if (value.includes('달러')) {
        const parentEl = textNode.parentElement;
        if (parentEl && !parentEl.closest(SKIP_ANCESTOR_SELECTOR)) {
          textNodes.push(textNode);
        }
      }
      node = walker.nextNode();
    }

    for (const textNode of textNodes) {
      const text = textNode.nodeValue ?? '';
      const trailing = peekFollowingInlineText(textNode);
      const matches = findKoreanUsdMatches(text, trailing);
      if (matches.length === 0) continue;

      const frag = document.createDocumentFragment();
      let cursor = 0;

      for (const match of matches) {
        if (match.start > cursor) {
          frag.appendChild(document.createTextNode(text.slice(cursor, match.start)));
        }

        const span = document.createElement('span');
        span.className = 'usd-krw-term';
        span.setAttribute('role', 'button');
        span.setAttribute('tabindex', '0');
        span.setAttribute('aria-expanded', 'false');
        span.dataset.usdKrwTerm = 'true';
        span.dataset.minUsd = String(match.minUsd);
        if (match.maxUsd !== null) span.dataset.maxUsd = String(match.maxUsd);
        if (match.hasExplicitPlus) span.dataset.explicitPlus = '1';
        if (match.isBand) span.dataset.isBand = '1';
        span.textContent = match.raw;

        const krwLabel = formatUsdMatchToKrw(match, usdKrwRuntime.currentRate);
        span.setAttribute('aria-label', `${match.raw}, 원화 환산 ${krwLabel}`);

        frag.appendChild(span);
        newTerms.push(span);
        usdKrwRuntime.terms.add(span);
        cursor = match.end;
      }

      if (cursor < text.length) {
        frag.appendChild(document.createTextNode(text.slice(cursor)));
      }

      textNode.parentNode?.replaceChild(frag, textNode);
    }
  }

  if (newTerms.length === 0) return;

  const popover = getOrCreatePopover();
  const valueEl = popover.querySelector<HTMLElement>('[data-popover-value]');
  const rateEl = popover.querySelector<HTMLElement>('[data-popover-rate]');

  const readMatchFromTerm = (term: HTMLElement) => ({
    minUsd: Number(term.dataset.minUsd),
    maxUsd: term.dataset.maxUsd ? Number(term.dataset.maxUsd) : null,
    hasExplicitPlus: term.dataset.explicitPlus === '1',
    isBand: term.dataset.isBand === '1',
  });

  const renderPopoverContent = (term: HTMLElement) => {
    const match = readMatchFromTerm(term);
    const krwText = formatUsdMatchToKrw(match, usdKrwRuntime.currentRate);
    if (valueEl) valueEl.textContent = krwText;
    if (rateEl) rateEl.textContent = formatExchangeRateMeta(usdKrwRuntime.currentRate);
    term.setAttribute('aria-label', `${term.textContent ?? ''}, 원화 환산 ${krwText}`);
  };

  const positionPopover = (term: HTMLElement) => {
    const rect = term.getBoundingClientRect();
    const gap = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const popRect = popover.getBoundingClientRect();
    const popW = popRect.width || 160;
    const popH = popRect.height || 52;

    const centeredLeft = rect.left + rect.width / 2 - popW / 2;
    const clampedLeft = Math.max(12, Math.min(vw - popW - 12, centeredLeft));

    const fitsAbove = rect.top - popH - gap >= 12;
    const top = fitsAbove
      ? rect.top - popH - gap
      : Math.max(12, Math.min(vh - popH - 12, rect.bottom + gap));

    popover.style.left = `${Math.round(clampedLeft)}px`;
    popover.style.top = `${Math.round(top)}px`;
    popover.dataset.placement = fitsAbove ? 'top' : 'bottom';
  };

  const closePopover = () => {
    if (usdKrwRuntime.hideTimer) {
      window.clearTimeout(usdKrwRuntime.hideTimer);
      usdKrwRuntime.hideTimer = undefined;
    }
    if (usdKrwRuntime.activeTerm) {
      usdKrwRuntime.activeTerm.setAttribute('aria-expanded', 'false');
      usdKrwRuntime.activeTerm.removeAttribute('aria-describedby');
      delete usdKrwRuntime.activeTerm.dataset.active;
      usdKrwRuntime.activeTerm = null;
    }
    usdKrwRuntime.pinnedByClick = false;
    popover.dataset.open = 'false';
    popover.setAttribute('aria-hidden', 'true');
  };

  const openPopover = (term: HTMLElement, pinned: boolean) => {
    if (usdKrwRuntime.hideTimer) {
      window.clearTimeout(usdKrwRuntime.hideTimer);
      usdKrwRuntime.hideTimer = undefined;
    }
    if (usdKrwRuntime.activeTerm && usdKrwRuntime.activeTerm !== term) {
      usdKrwRuntime.activeTerm.setAttribute('aria-expanded', 'false');
      usdKrwRuntime.activeTerm.removeAttribute('aria-describedby');
      delete usdKrwRuntime.activeTerm.dataset.active;
    }
    usdKrwRuntime.activeTerm = term;
    usdKrwRuntime.pinnedByClick = pinned;
    term.setAttribute('aria-expanded', 'true');
    term.setAttribute('aria-describedby', popover.id);
    term.dataset.active = 'true';

    renderPopoverContent(term);
    popover.dataset.open = 'true';
    popover.setAttribute('aria-hidden', 'false');
    positionPopover(term);
  };

  for (const term of newTerms) {
    term.addEventListener('pointerenter', (ev) => {
      if (ev.pointerType !== 'mouse') return;
      if (window.getSelection?.()?.toString().trim()) return;
      if (usdKrwRuntime.pinnedByClick && usdKrwRuntime.activeTerm && usdKrwRuntime.activeTerm !== term) {
        return;
      }
      openPopover(term, false);
    });

    term.addEventListener('pointerleave', (ev) => {
      if (ev.pointerType !== 'mouse') return;
      if (usdKrwRuntime.pinnedByClick) return;
      if (usdKrwRuntime.hideTimer) window.clearTimeout(usdKrwRuntime.hideTimer);
      usdKrwRuntime.hideTimer = window.setTimeout(() => {
        if (!usdKrwRuntime.pinnedByClick) closePopover();
      }, 90);
    });

    term.addEventListener('focus', () => {
      if (window.getSelection?.()?.toString().trim()) return;
      openPopover(term, false);
    });

    term.addEventListener('blur', () => {
      if (!usdKrwRuntime.pinnedByClick) closePopover();
    });

    term.addEventListener('click', (ev) => {
      // Allow drag-to-edit selection over USD terms without hijacking click
      if (window.getSelection?.()?.toString().trim()) return;
      ev.stopPropagation();
      if (usdKrwRuntime.activeTerm === term && usdKrwRuntime.pinnedByClick) {
        closePopover();
      } else {
        openPopover(term, true);
      }
    });

    term.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        if (usdKrwRuntime.activeTerm === term && usdKrwRuntime.pinnedByClick) {
          closePopover();
        } else {
          openPopover(term, true);
        }
      } else if (ev.key === 'Escape') {
        closePopover();
      }
    });
  }

  if (!usdKrwRuntime.globalBound) {
    usdKrwRuntime.globalBound = true;

    document.addEventListener('click', (ev) => {
      if (!usdKrwRuntime.activeTerm) return;
      const target = ev.target as Node | null;
      if (target && (usdKrwRuntime.activeTerm.contains(target) || popover.contains(target))) return;
      closePopover();
    });

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && usdKrwRuntime.activeTerm) {
        closePopover();
      }
    });

    window.addEventListener(
      'scroll',
      () => {
        if (usdKrwRuntime.activeTerm) closePopover();
      },
      { passive: true },
    );

    window.addEventListener(
      'resize',
      () => {
        if (usdKrwRuntime.activeTerm) positionPopover(usdKrwRuntime.activeTerm);
      },
      { passive: true },
    );
  }

  // If SSR cache didn't have usdkrw yet, lazily fetch live rate once in background
  if (!usdKrwRuntime.hasServerRate && !usdKrwRuntime.rateFetchStarted && typeof fetch === 'function') {
    usdKrwRuntime.rateFetchStarted = true;
    fetch('/api/market-pulse')
      .then((res) => {
        if (!res.ok) {
          void res.body?.cancel().catch(() => {});
          return null;
        }
        return res.json();
      })
      .then((raw: unknown) => {
        const data = raw as { items?: Array<{ id?: string; value?: number }> } | null;
        const fx = Array.isArray(data?.items)
          ? data.items.find((item) => item?.id === 'usdkrw')?.value
          : undefined;
        if (typeof fx === 'number' && Number.isFinite(fx) && fx > 500 && fx < 5000) {
          usdKrwRuntime.currentRate = fx;
          for (const term of usdKrwRuntime.terms) {
            if (!term.isConnected) continue;
            const krwText = formatUsdMatchToKrw(readMatchFromTerm(term), usdKrwRuntime.currentRate);
            term.setAttribute('aria-label', `${term.textContent ?? ''}, 원화 환산 ${krwText}`);
          }
          if (usdKrwRuntime.activeTerm && usdKrwRuntime.activeTerm.isConnected) {
            renderPopoverContent(usdKrwRuntime.activeTerm);
            positionPopover(usdKrwRuntime.activeTerm);
          }
        }
      })
      .catch(() => {
        // Keep DEFAULT_USD_KRW_RATE silently
      });
  }
}
