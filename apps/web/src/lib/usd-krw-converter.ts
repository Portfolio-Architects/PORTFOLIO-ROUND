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
    // 1. Compound 조 + 억: groups 1..4
    `([+-]?)(${NUM_CORE})\\s*조\\s*(${NUM_CORE})\\s*억\\s*달러(대)?`,
    // 2. Compound 억 + 만: groups 5..8
    `([+-]?)(${NUM_CORE})\\s*억\\s*(${NUM_CORE})\\s*만\\s*달러(대)?`,
    // 3. Range with unit on both sides: groups 9..15
    `([+-]?)(${NUM_CORE})\\s*(조|억|만)\\s*~\\s*([+-]?)(${NUM_CORE})\\s*(조|억|만)\\s*달러(대)?`,
    // 4. Range with shared trailing unit: groups 16..21
    `([+-]?)(${NUM_CORE})\\s*~\\s*([+-]?)(${NUM_CORE})\\s*(조|억|만)?\\s*달러(대)?`,
    // 5. Single amount: groups 22..25
    `([+-]?)(${NUM_CORE})\\s*(조|억|만)?\\s*달러(대)?`,
  ].join('|'),
  'g',
);

const FOLLOWING_KRW_ANCHOR_RE =
  /^\s*\(\s*(?:약\s*)?[+-]?[\d,.]+\s*(?:~\s*[+-]?[\d,.]+\s*)?(?:경|조|억|만)?\s*(?:[\d,.]+\s*(?:조|억|만)\s*)?원/;

const FOLLOWING_FX_DEF_RE = /^\s*(?:=|당)/;

const parseNum = (raw: string | undefined): number => (raw ? Number(raw.replace(/,/g, '')) : NaN);
const applySign = (sign: string | undefined, value: number): number => (sign === '-' ? -value : value);
const fmtNum = (n: number, opts?: Intl.NumberFormatOptions) => n.toLocaleString('en-US', opts);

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

    if (start > 0 && /[\d.,]/.test(text[start - 1] ?? '')) continue;

    const after = text.slice(end) + (end === text.length ? safeTrailing : '');
    if (FOLLOWING_KRW_ANCHOR_RE.test(after)) continue;

    let minUsd = NaN;
    let maxUsd: number | null = null;
    let sign: string | undefined;
    let band: string | undefined;

    if (m[2] && m[3]) {
      sign = m[1];
      minUsd = applySign(sign, parseNum(m[2]) * 1e12 + parseNum(m[3]) * 1e8);
      band = m[4];
    } else if (m[6] && m[7]) {
      sign = m[5];
      minUsd = applySign(sign, parseNum(m[6]) * 1e8 + parseNum(m[7]) * 1e4);
      band = m[8];
    } else if (m[10] && m[13] && m[11] && m[14]) {
      sign = m[9];
      minUsd = applySign(sign, parseNum(m[10]) * (UNIT_MULTIPLIER[m[11]] ?? 1));
      maxUsd = applySign(m[12], parseNum(m[13]) * (UNIT_MULTIPLIER[m[14]] ?? 1));
      band = m[15];
    } else if (m[17] && m[19]) {
      const mult = m[20] ? (UNIT_MULTIPLIER[m[20]] ?? 1) : 1;
      sign = m[16];
      minUsd = applySign(sign, parseNum(m[17]) * mult);
      maxUsd = applySign(m[18], parseNum(m[19]) * mult);
      band = m[21];
    } else if (m[23]) {
      const mult = m[24] ? (UNIT_MULTIPLIER[m[24]] ?? 1) : 1;
      sign = m[22];
      minUsd = applySign(sign, parseNum(m[23]) * mult);
      band = m[25];
    }

    if (!Number.isFinite(minUsd) || minUsd === 0) continue;
    if (maxUsd !== null && !Number.isFinite(maxUsd)) continue;

    // Skip literal exchange-rate definitions like `1달러 = 1,320원` or `1달러당 1,320원`
    if (maxUsd === null && Math.abs(minUsd) === 1 && FOLLOWING_FX_DEF_RE.test(after)) continue;

    matches.push({
      start,
      end,
      raw,
      minUsd,
      maxUsd,
      hasExplicitPlus: sign === '+',
      isBand: Boolean(band),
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
  const num = Number(fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed);
  return Number.isInteger(num)
    ? fmtNum(num)
    : fmtNum(num, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function formatKrwParts(krwValue: number, explicitPlus = false): FormattedKrwUnit {
  if (!Number.isFinite(krwValue)) return { numText: '0', unit: '' };
  const sign = krwValue < 0 ? '-' : explicitPlus ? '+' : '';
  const abs = Math.abs(krwValue);

  if (abs >= 1e13) return { numText: `${sign}${fmtNum(Math.round(abs / 1e12))}`, unit: '조' };
  if (abs >= 1e12) return { numText: `${sign}${formatOneDecimalTrimmed(abs / 1e12)}`, unit: '조' };
  if (abs >= 1e11) {
    const eok = Math.round(abs / 1e9) * 10;
    return eok >= 10000 ? { numText: `${sign}1`, unit: '조' } : { numText: `${sign}${fmtNum(eok)}`, unit: '억' };
  }
  if (abs >= 1e9) return { numText: `${sign}${fmtNum(Math.round(abs / 1e8))}`, unit: '억' };
  if (abs >= 1e8) return { numText: `${sign}${formatOneDecimalTrimmed(abs / 1e8)}`, unit: '억' };
  if (abs >= 1e7) {
    const man = Math.round(abs / 1e5) * 10;
    return man >= 10000 ? { numText: `${sign}1`, unit: '억' } : { numText: `${sign}${fmtNum(man)}`, unit: '만' };
  }
  if (abs >= 1e4) return { numText: `${sign}${fmtNum(Math.round(abs / 1e4))}`, unit: '만' };

  const won = abs >= 1000 ? Math.round(abs / 100) * 100 : Math.round(abs);
  if (won === 0) return { numText: '0', unit: '' };
  if (won >= 10000) return { numText: `${sign}1`, unit: '만' };
  return { numText: `${sign}${fmtNum(won)}`, unit: '' };
}

export function formatKrwAmount(krwValue: number, explicitPlus = false, isBand = false): string {
  const { numText, unit } = formatKrwParts(krwValue, explicitPlus);
  return `약 ${numText}${unit ? `${unit} 원` : '원'}${isBand ? '대' : ''}`;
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
  const wonSuffix = high.unit ? `${high.unit} 원` : '원';
  return `약 ${low.numText}${low.unit === high.unit ? '' : low.unit}~${high.numText}${wonSuffix}${match.isBand ? '대' : ''}`;
}

export function formatExchangeRateMeta(usdKrwRate: number): string {
  const safeRate = Number.isFinite(usdKrwRate) && usdKrwRate > 0 ? usdKrwRate : DEFAULT_USD_KRW_RATE;
  return `1달러 = ${fmtNum(Math.round(safeRate))}원 기준`;
}

const SKIP_ANCESTOR_SELECTOR =
  'a,button,code,pre,script,style,svg,figure,h1,h2,h3,h4,u,input,textarea,select,[data-usd-krw-ignore],[data-usd-krw-term],[data-briefing-editor]';

const BLOCK_BOUNDARY_RE = /^(?:P|DIV|TD|TH|LI|BLOCKQUOTE|SECTION|ARTICLE|HEADER|FOOTER|TR)$/;

function peekFollowingInlineText(textNode: Text): string {
  let curr: Node | null = textNode;
  while (curr) {
    for (let sibling = curr.nextSibling; sibling; sibling = sibling.nextSibling) {
      if (sibling.nodeType === Node.TEXT_NODE) {
        if (sibling.nodeValue) return sibling.nodeValue;
      } else if (sibling.nodeType === Node.ELEMENT_NODE) {
        const el = sibling as Element;
        if (BLOCK_BOUNDARY_RE.test(el.tagName)) return '';
        if (el.textContent) return el.textContent;
      }
    }
    const parent: HTMLElement | null = curr.parentElement;
    if (!parent || BLOCK_BOUNDARY_RE.test(parent.tagName)) break;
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
  for (const [cls, attr] of [
    ['usd-krw-popover-value font-mono-num', 'popoverValue'],
    ['usd-krw-popover-rate font-mono-num', 'popoverRate'],
  ] as const) {
    const child = document.createElement('div');
    child.className = cls;
    child.dataset[attr] = '';
    el.appendChild(child);
  }
  document.body.appendChild(el);
  return el;
}

const usdKrwRuntime = {
  currentRate: DEFAULT_USD_KRW_RATE,
  hasServerRate: false,
  rateFetchStarted: false,
  globalBound: false,
  activeTerm: null as HTMLElement | null,
  pinnedByClick: false,
  hideTimer: undefined as number | undefined,
  terms: new Set<HTMLElement>(),
};

const clearHideTimer = () => {
  if (usdKrwRuntime.hideTimer) {
    window.clearTimeout(usdKrwRuntime.hideTimer);
    usdKrwRuntime.hideTimer = undefined;
  }
};

const deactivateTerm = (term: HTMLElement | null) => {
  if (!term) return;
  term.setAttribute('aria-expanded', 'false');
  term.removeAttribute('aria-describedby');
  delete term.dataset.active;
};

const hasTextSelection = () => Boolean(window.getSelection?.()?.toString().trim());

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

  for (const existing of usdKrwRuntime.terms) {
    if (!existing.isConnected) usdKrwRuntime.terms.delete(existing);
  }
  if (usdKrwRuntime.activeTerm && !usdKrwRuntime.activeTerm.isConnected) {
    clearHideTimer();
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
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const tn = node as Text;
      if (tn.nodeValue?.includes('달러') && tn.parentElement && !tn.parentElement.closest(SKIP_ANCESTOR_SELECTOR)) {
        textNodes.push(tn);
      }
    }

    for (const textNode of textNodes) {
      const text = textNode.nodeValue ?? '';
      const matches = findKoreanUsdMatches(text, peekFollowingInlineText(textNode));
      if (matches.length === 0) continue;

      const frag = document.createDocumentFragment();
      let cursor = 0;
      for (const match of matches) {
        if (match.start > cursor) frag.appendChild(document.createTextNode(text.slice(cursor, match.start)));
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
        span.setAttribute(
          'aria-label',
          `${match.raw}, 원화 환산 ${formatUsdMatchToKrw(match, usdKrwRuntime.currentRate)}`,
        );
        frag.appendChild(span);
        newTerms.push(span);
        usdKrwRuntime.terms.add(span);
        cursor = match.end;
      }
      if (cursor < text.length) frag.appendChild(document.createTextNode(text.slice(cursor)));
      textNode.parentNode?.replaceChild(frag, textNode);
    }
  }

  if (newTerms.length === 0) return;

  const popover = getOrCreatePopover();
  const valueEl = popover.querySelector<HTMLElement>('[data-popover-value]');
  const rateEl = popover.querySelector<HTMLElement>('[data-popover-rate]');

  const readMatch = (term: HTMLElement) => ({
    minUsd: Number(term.dataset.minUsd),
    maxUsd: term.dataset.maxUsd ? Number(term.dataset.maxUsd) : null,
    hasExplicitPlus: term.dataset.explicitPlus === '1',
    isBand: term.dataset.isBand === '1',
  });

  const renderPopoverContent = (term: HTMLElement) => {
    const krwText = formatUsdMatchToKrw(readMatch(term), usdKrwRuntime.currentRate);
    if (valueEl) valueEl.textContent = krwText;
    if (rateEl) rateEl.textContent = formatExchangeRateMeta(usdKrwRuntime.currentRate);
    term.setAttribute('aria-label', `${term.textContent ?? ''}, 원화 환산 ${krwText}`);
  };

  const positionPopover = (term: HTMLElement) => {
    const rect = term.getBoundingClientRect();
    const popRect = popover.getBoundingClientRect();
    const popW = popRect.width || 160;
    const popH = popRect.height || 52;
    const fitsAbove = rect.top - popH - 8 >= 12;
    popover.style.left = `${Math.round(Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left + rect.width / 2 - popW / 2)))}px`;
    popover.style.top = `${Math.round(fitsAbove ? rect.top - popH - 8 : Math.max(12, Math.min(window.innerHeight - popH - 12, rect.bottom + 8)))}px`;
    popover.dataset.placement = fitsAbove ? 'top' : 'bottom';
  };

  const closePopover = () => {
    clearHideTimer();
    deactivateTerm(usdKrwRuntime.activeTerm);
    usdKrwRuntime.activeTerm = null;
    usdKrwRuntime.pinnedByClick = false;
    popover.dataset.open = 'false';
    popover.setAttribute('aria-hidden', 'true');
  };

  const openPopover = (term: HTMLElement, pinned: boolean) => {
    clearHideTimer();
    if (usdKrwRuntime.activeTerm && usdKrwRuntime.activeTerm !== term) deactivateTerm(usdKrwRuntime.activeTerm);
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

  const togglePin = (term: HTMLElement) => {
    if (usdKrwRuntime.activeTerm === term && usdKrwRuntime.pinnedByClick) closePopover();
    else openPopover(term, true);
  };

  for (const term of newTerms) {
    term.addEventListener('pointerenter', (ev) => {
      if (ev.pointerType !== 'mouse' || hasTextSelection()) return;
      if (usdKrwRuntime.pinnedByClick && usdKrwRuntime.activeTerm && usdKrwRuntime.activeTerm !== term) return;
      openPopover(term, false);
    });
    term.addEventListener('pointerleave', (ev) => {
      if (ev.pointerType !== 'mouse' || usdKrwRuntime.pinnedByClick) return;
      clearHideTimer();
      usdKrwRuntime.hideTimer = window.setTimeout(() => {
        if (!usdKrwRuntime.pinnedByClick) closePopover();
      }, 90);
    });
    term.addEventListener('focus', () => {
      if (!hasTextSelection()) openPopover(term, false);
    });
    term.addEventListener('blur', () => {
      if (!usdKrwRuntime.pinnedByClick) closePopover();
    });
    term.addEventListener('click', (ev) => {
      if (hasTextSelection()) return;
      ev.stopPropagation();
      togglePin(term);
    });
    term.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        togglePin(term);
      } else if (ev.key === 'Escape') {
        closePopover();
      }
    });
  }

  if (!usdKrwRuntime.globalBound) {
    usdKrwRuntime.globalBound = true;
    document.addEventListener('click', (ev) => {
      const target = ev.target as Node | null;
      if (usdKrwRuntime.activeTerm && !(target && (usdKrwRuntime.activeTerm.contains(target) || popover.contains(target)))) {
        closePopover();
      }
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && usdKrwRuntime.activeTerm) closePopover();
    });
    window.addEventListener('scroll', () => { if (usdKrwRuntime.activeTerm) closePopover(); }, { passive: true });
    window.addEventListener('resize', () => { if (usdKrwRuntime.activeTerm) positionPopover(usdKrwRuntime.activeTerm); }, { passive: true });
  }

  if (!usdKrwRuntime.hasServerRate && !usdKrwRuntime.rateFetchStarted && typeof fetch === 'function') {
    usdKrwRuntime.rateFetchStarted = true;
    fetch('/api/market-pulse')
      .then((res) => (res.ok ? res.json() : (void res.body?.cancel().catch(() => {}), null)))
      .then((raw: unknown) => {
        const data = raw as { items?: Array<{ id?: string; value?: number }> } | null;
        const fx = Array.isArray(data?.items) ? data.items.find((i) => i?.id === 'usdkrw')?.value : undefined;
        if (typeof fx === 'number' && Number.isFinite(fx) && fx > 500 && fx < 5000) {
          usdKrwRuntime.currentRate = fx;
          for (const term of usdKrwRuntime.terms) {
            if (!term.isConnected) continue;
            term.setAttribute('aria-label', `${term.textContent ?? ''}, 원화 환산 ${formatUsdMatchToKrw(readMatch(term), fx)}`);
          }
          if (usdKrwRuntime.activeTerm?.isConnected) {
            renderPopoverContent(usdKrwRuntime.activeTerm);
            positionPopover(usdKrwRuntime.activeTerm);
          }
        }
      })
      .catch(() => {});
  }
}
