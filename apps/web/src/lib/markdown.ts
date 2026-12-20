import { Marked } from 'marked';
import { linkCompaniesInHtml, type LinkableCompany } from './company-autolink.js';
import {
  renderChartFallbackHtml,
  renderLogBarChartHtml,
  renderLoopChartHtml,
  renderStackedBarChartHtml,
} from './markdown-chart-extra.js';
import { parseChartBlock } from './markdown-chart-parser.js';
import {
  renderBarChartHtml,
  renderLineChartHtml,
  renderMultiLineChartHtml,
} from './markdown-chart-render.js';
import { escapeHtmlAttr } from './markdown-chart-types.js';

export {
  parseChartBlock,
};
export type {
  ChartAxis,
  ChartTone,
  ParsedChartBaseline,
  ParsedChartPoint,
  ParsedChartSeries,
  ParsedChartSpec,
  ParsedLoopExternal,
  ParsedLoopNode,
  ParsedLoopSpec,
  ParsedStackedColumn,
  ParsedStackedSegment,
} from './markdown-chart-types.js';

/**
 * Custom GFM parser:
 * 1. Requires explicit double tildes (`~~del~~`) for strikethrough so Korean numeric ranges
 *    like `8~12주 ... 20~32주` never turn into `<del>`.
 * 2. Supports `**...**` bold spans even when ending with punctuation right before a Korean particle
 *    (e.g. `**반도체 수출(51.8%)**이`, `**28.24포인트(최대)**로`), which CommonMark's flanking rules
 *    otherwise leave as literal `**...**` asterisks.
 */
const editorialMarked = new Marked({
  gfm: true,
  breaks: true,
  tokenizer: {
    del(src) {
      const cap = /^~~(?=\S)((?:(?!~~)[\s\S])*?\S)~~(?!~)/.exec(src);
      if (cap) {
        return {
          type: 'del',
          raw: cap[0],
          text: cap[1] ?? '',
          tokens: this.lexer.inlineTokens(cap[1] ?? ''),
        };
      }
      return undefined;
    },
  },
  extensions: [
    {
      name: 'koreanStrong',
      level: 'inline',
      start(src: string) {
        return src.indexOf('**');
      },
      tokenizer(src: string) {
        if (src.startsWith('***')) return undefined;
        const cap = /^\*\*(?=\S)((?:(?!\*\*)[^\r\n])*?\S)\*\*(?!\*)/.exec(src);
        if (!cap) return undefined;
        const inner = cap[1] ?? '';
        return {
          type: 'strong',
          raw: cap[0],
          text: inner,
          tokens: this.lexer.inlineTokens(inner),
        };
      },
    },
    {
      name: 'koreanUnderline',
      level: 'inline',
      start(src: string) {
        return src.indexOf('==');
      },
      tokenizer(src: string) {
        if (src.startsWith('===')) return undefined;
        const cap = /^==(?=\S)((?:(?!==)[^\r\n])*?\S)==(?!=)/.exec(src);
        if (!cap) return undefined;
        const inner = cap[1] ?? '';
        return {
          type: 'koreanUnderline',
          raw: cap[0],
          text: inner,
          tokens: this.lexer.inlineTokens(inner),
        };
      },
      renderer(token) {
        const innerHtml = this.parser.parseInline(token.tokens ?? []);
        return `<u>${innerHtml}</u>`;
      },
    },
  ],
});

export interface TocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface RenderedMarkdown {
  html: string;
  toc: TocHeading[];
}

export interface RenderSafeMarkdownOptions {
  linkableCompanies?: readonly LinkableCompany[];
  /**
   * Enables bounded isolate-level memoization strictly for immutable compile-time static guides
   * (ignored when dynamic `linkableCompanies` are supplied).
   */
  cacheStatic?: boolean;
}

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'strong',
  'b',
  'u',
  'em',
  'i',
  'del',
  's',
  'blockquote',
  'ul',
  'ol',
  'li',
  'code',
  'pre',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
]);

const VOID_TAGS = new Set(['br', 'hr', 'img']);
const STRIP_CONTENT_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
  'template',
]);
const RAW_TEXT_STRIP_TAGS = new Set(['script', 'style']);

function safeCodePoint(num: number): string {
  if (!Number.isFinite(num) || num <= 0 || num > 0x10ffff || (num >= 0xd800 && num <= 0xdfff)) {
    return '';
  }
  try {
    return String.fromCodePoint(num);
  } catch {
    return '';
  }
}

const CASE_INSENSITIVE_HTML_ENTITIES = new Map<string, string>([
  ['amp', '&'],
  ['quot', '"'],
  ['apos', "'"],
  ['lt', '<'],
  ['gt', '>'],
  ['nbsp', ' '],
  ['copy', '©'],
  ['reg', '®'],
  ['trade', '™'],
]);

const CASE_SENSITIVE_HTML_ENTITIES = new Map<string, string>([
  ['mdash', '—'],
  ['ndash', '–'],
  ['hellip', '…'],
  ['middot', '·'],
  ['bull', '•'],
  ['lsquo', '‘'],
  ['rsquo', '’'],
  ['ldquo', '“'],
  ['rdquo', '”'],
  ['laquo', '«'],
  ['raquo', '»'],
  ['rarr', '→'],
  ['larr', '←'],
  ['harr', '↔'],
  ['rArr', '⇒'],
  ['lArr', '⇐'],
  ['hArr', '⇔'],
  ['times', '×'],
  ['divide', '÷'],
  ['plusmn', '±'],
  ['minus', '−'],
  ['deg', '°'],
  ['le', '≤'],
  ['ge', '≥'],
  ['ne', '≠'],
  ['approx', '≈'],
  ['euro', '€'],
  ['yen', '¥'],
  ['pound', '£'],
  ['cent', '¢'],
  ['sect', '§'],
  ['para', '¶'],
  ['sup2', '²'],
  ['sup3', '³'],
  ['frac12', '½'],
  ['frac14', '¼'],
  ['frac34', '¾'],
]);

/**
 * Single-pass HTML entity decoder for plain text extraction (e.g., TOC headings & slug generation).
 * Uses Maps (immune to Object.prototype keys like `&constructor;`) and single-pass replacement so
 * literal escaped entities like `&amp;quot;` decode once to `&quot;` rather than double-decoding.
 */
export function decodeHtmlEntities(value: string): string {
  if (typeof value !== 'string' || !value) return '';
  return value.replace(
    /&(?:#x([0-9a-f]+)|#(\d+)|([a-z][a-z0-9]*));/gi,
    (match, hex?: string, dec?: string, named?: string) => {
      if (hex !== undefined) {
        const decoded = safeCodePoint(parseInt(hex, 16));
        return decoded || match;
      }
      if (dec !== undefined) {
        const decoded = safeCodePoint(parseInt(dec, 10));
        return decoded || match;
      }
      if (named !== undefined) {
        const mapped =
          CASE_SENSITIVE_HTML_ENTITIES.get(named) ??
          CASE_INSENSITIVE_HTML_ENTITIES.get(named.toLowerCase());
        if (mapped !== undefined) return mapped;
      }
      return match;
    },
  );
}

/**
 * Validates that a contact email is strictly safe to place inside a `mailto:` href
 * (blocks URI parameter/header injection via `?`, `&`, `#`, commas, semicolons, quotes, or whitespace).
 */
export function isSafeEmail(rawEmail: string): boolean {
  if (typeof rawEmail !== 'string') return false;
  const email = rawEmail.trim();
  if (email.length < 6 || email.length > 254 || email !== rawEmail) return false;

  const atIdx = email.indexOf('@');
  if (atIdx <= 0 || atIdx !== email.lastIndexOf('@')) return false;

  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx + 1);
  if (local.length > 64 || domain.length < 4 || domain.length > 253) return false;

  if (!/^[A-Za-z0-9._+-]+$/.test(local)) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;

  const labels = domain.split('.');
  if (labels.length < 2) return false;
  for (const label of labels) {
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label)) {
      return false;
    }
  }
  const tld = labels[labels.length - 1] ?? '';
  if (!/^(?:[A-Za-z]{2,63}|xn--[A-Za-z0-9-]{2,59})$/i.test(tld)) {
    return false;
  }

  return true;
}

const ATTR_NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  colon: ':',
  sol: '/',
  bsol: '\\',
  tab: '',
  newline: '',
};

function decodeHtmlAttrEntities(value: string): string {
  return value.replace(
    /&(?:#x([0-9a-f]+);?|#(\d+);?|(amp|quot|apos|lt|gt|colon|sol|bsol|tab|newline);)/gi,
    (match, hex?: string, dec?: string, named?: string) => {
      if (hex !== undefined) return safeCodePoint(parseInt(hex, 16));
      if (dec !== undefined) return safeCodePoint(parseInt(dec, 10));
      if (named !== undefined) {
        const mapped = ATTR_NAMED_ENTITIES[named.toLowerCase()];
        if (mapped !== undefined) return mapped;
      }
      return match;
    },
  );
}

const URL_CONTROL_CHAR_RE = /\p{Cc}/u;
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const LONE_SURROGATE_GLOBAL_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const ENCODED_PATH_TRAVERSAL_RE = /%(?:2e|2f|5c|00)/i;
const MAX_SAFE_URL_LENGTH = 2048;

export function isSafeUrl(rawUrl: string, allowDataImage = false): boolean {
  if (typeof rawUrl !== 'string') return false;
  let decodedRaw = rawUrl;
  for (let i = 0; i < 3; i += 1) {
    const next = decodeHtmlAttrEntities(decodedRaw);
    if (next === decodedRaw) break;
    decodedRaw = next;
  }
  decodedRaw = decodedRaw.trim();
  if (!decodedRaw || URL_CONTROL_CHAR_RE.test(decodedRaw) || LONE_SURROGATE_RE.test(decodedRaw)) {
    return false;
  }
  const decoded = decodedRaw.replace(/[\p{Cc}\s]+/gu, '').trim();
  if (!decoded) return false;
  if (decoded.startsWith('#')) {
    return decoded.length <= MAX_SAFE_URL_LENGTH;
  }
  if (decoded.startsWith('/')) {
    if (decoded !== decodedRaw || decoded.length > MAX_SAFE_URL_LENGTH) return false;
    const pathnamePart = decoded.split(/[?#]/, 1)[0] ?? '';
    return (
      !decoded.startsWith('//') &&
      !decoded.includes('\\') &&
      !/(?:^|\/)\.\.(?:\/|$)/.test(pathnamePart) &&
      !ENCODED_PATH_TRAVERSAL_RE.test(pathnamePart)
    );
  }
  const lower = decoded.toLowerCase();
  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    if (decoded !== decodedRaw || decoded.length > MAX_SAFE_URL_LENGTH) return false;
    try {
      const parsed = new URL(decoded);
      return (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        Boolean(parsed.hostname) &&
        !parsed.username &&
        !parsed.password
      );
    } catch {
      return false;
    }
  }
  if (allowDataImage && /^data:image\/(png|jpeg|webp);base64,/i.test(lower)) {
    if (decoded !== decodedRaw) return false;
    const commaIdx = decodedRaw.indexOf(',');
    const payload = commaIdx >= 0 ? decodedRaw.slice(commaIdx + 1) : '';
    return (
      payload.length > 0 &&
      payload.length % 4 !== 1 &&
      /^[A-Za-z0-9+/]+={0,2}$/.test(payload)
    );
  }
  return false;
}

const HTML_TAG_ATTRS_PATTERN = `(?:[^>"']|"[^"]*"|'[^']*')*`;

/**
 * Pure-JS, Cloudflare Workers-compatible strict HTML allowlist sanitizer.
 * Zero DOM/jsdom dependency; strips dangerous elements iteratively, blocks event handlers and unsafe URI schemes.
 */
export function sanitizeHtmlStrict(dirtyHtml: string): string {
  if (typeof dirtyHtml !== 'string' || !dirtyHtml) return '';
  let working = dirtyHtml;
  for (let pass = 0; pass < 5; pass++) {
    const before = working;
    working = working.replace(/<!--[\s\S]*?-->/g, '').replace(/<!--/g, '');
    for (const tag of STRIP_CONTENT_TAGS) {
      const paired = new RegExp(
        `<${tag}\\b${HTML_TAG_ATTRS_PATTERN}>[\\s\\S]*?<\\/${tag}[^>]*>`,
        'gi',
      );
      const selfOrOpen = new RegExp(`<\\/?${tag}\\b${HTML_TAG_ATTRS_PATTERN}>`, 'gi');
      working = working.replace(paired, '');
      if (RAW_TEXT_STRIP_TAGS.has(tag)) {
        const selfClosing = new RegExp(`<${tag}\\b${HTML_TAG_ATTRS_PATTERN}\\/>`, 'gi');
        const unclosed = new RegExp(`<${tag}\\b${HTML_TAG_ATTRS_PATTERN}>[\\s\\S]*$`, 'gi');
        working = working.replace(selfClosing, '').replace(unclosed, '');
      }
      working = working.replace(selfOrOpen, '');
    }
    if (working === before) break;
  }

  return working.replace(
    /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g,
    (full, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    const isClosing = full.startsWith('</');

    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }
    if (isClosing) {
      return VOID_TAGS.has(tag) ? '' : `</${tag}>`;
    }

    const attrPairs = new Map<string, string>();
    const attrRegex = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let m: RegExpExecArray | null;
    while ((m = attrRegex.exec(rawAttrs)) !== null) {
      const attrName = (m[1] ?? '').toLowerCase();
      const rawAttrVal = m[2] ?? m[3] ?? m[4] ?? '';
      if (!attrName || attrName.startsWith('on')) continue;
      if (!attrPairs.has(attrName)) {
        attrPairs.set(attrName, decodeHtmlAttrEntities(rawAttrVal));
      }
    }

    const safeAttrs: string[] = [];

    if (tag === 'h2' || tag === 'h3') {
      const id = attrPairs.get('id');
      if (id && /^[a-z0-9가-힣_-]+$/i.test(id)) {
        safeAttrs.push(`id="${escapeHtmlAttr(id)}"`);
      }
    } else if (tag === 'a') {
      const href = (attrPairs.get('href') ?? '').trim();
      if (isSafeUrl(href, false)) {
        safeAttrs.push(`href="${escapeHtmlAttr(href)}"`);
        const lowerHref = href.toLowerCase();
        if (lowerHref.startsWith('http://') || lowerHref.startsWith('https://')) {
          safeAttrs.push('target="_blank"');
          safeAttrs.push('rel="noopener noreferrer"');
        }
      }
    } else if (tag === 'img') {
      const src = (attrPairs.get('src') ?? '').trim();
      const isBareRootOrHash =
        src.startsWith('#') || (src.startsWith('/') && (src.split(/[?#]/, 1)[0] ?? '') === '/');
      if (!isSafeUrl(src, false) || isBareRootOrHash) {
        return '';
      }
      safeAttrs.push(`src="${escapeHtmlAttr(src)}"`);
      const alt = attrPairs.get('alt') ?? '';
      safeAttrs.push(`alt="${escapeHtmlAttr(alt)}"`);
      safeAttrs.push('loading="lazy"');
    }

    const attrStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
    return VOID_TAGS.has(tag) ? `<${tag}${attrStr} />` : `<${tag}${attrStr}>`;
  });
}

function makePerCallTokenSalt(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function wrapResponsiveTables(html: string): string {
  let tableIndex = 0;
  return html.replace(/<table>([\s\S]*?)<\/table>/gi, (_, inner: string) => {
    const idx = tableIndex++;
    const enhancedInner = inner.replace(
      /<td>([^<]*)<\/td>/gi,
      (fullTd: string, cellText: string) => {
        const trimmed = cellText.trim();
        if (/^[+-]?\d[\d.,]*(?:\s*(?:%|%p|bp|x|kW|MW|GW|pt))?$/i.test(trimmed)) {
          return `<td class="font-mono-num">${cellText}</td>`;
        }
        return fullTd;
      },
    );
    return `<div class="editorial-table-wrap" data-md-table-index="${idx}"><table>${enhancedInner}</table></div>`;
  });
}

function attachChartIndexAttr(chartHtml: string, chartIndex: number): string {
  return chartHtml.replace(/^<(figure|div)\b/, `<$1 data-md-chart-index="${chartIndex}"`);
}

function headingSlug(plainText: string): string {
  const cleaned = plainText
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72)
    .replace(/[\uD800-\uDBFF]$/, '')
    .replace(/-+$/, '');

  return cleaned || 'section';
}

const STATIC_MARKDOWN_CACHE_LIMIT = 32;
const staticMarkdownCache = new Map<string, RenderedMarkdown>();

function parseOpeningFence(line: string): { char: '`' | '~'; length: number; info: string } | null {
  const m = /^ {0,3}(`{3,}|~{3,})([^\r\n]*)$/.exec(line);
  if (!m) return null;
  const marker = m[1]!;
  const char = marker[0] as '`' | '~';
  const info = m[2] ?? '';
  if (char === '`' && info.includes('`')) return null;
  return { char, length: marker.length, info };
}

function isMatchingClosingFence(line: string, open: { char: '`' | '~'; length: number }): boolean {
  const m = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
  if (!m) return false;
  const marker = m[1]!;
  return marker[0] === open.char && marker.length >= open.length;
}

/**
 * Extracts top-level ```chart fenced blocks while respecting CommonMark outer fences
 * (so ```chart examples inside ````markdown or ~~~ code blocks are preserved verbatim).
 */
function extractTopLevelChartFences(
  markdown: string,
  onChartBlock: (rawBody: string) => string,
): string {
  const lines = markdown.split(/\r\n?|\n/);
  const out: string[] = [];
  let activeFence: { char: '`' | '~'; length: number } | null = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (activeFence) {
      out.push(line);
      if (isMatchingClosingFence(line, activeFence)) {
        activeFence = null;
      }
      continue;
    }

    const open = parseOpeningFence(line);
    if (!open) {
      out.push(line);
      continue;
    }

    if (open.char === '`' && open.length === 3 && /^[ \t]*chart[ \t]*$/i.test(open.info)) {
      let closeIdx = -1;
      for (let j = i + 1; j < lines.length; j += 1) {
        if (isMatchingClosingFence(lines[j]!, open)) {
          closeIdx = j;
          break;
        }
      }
      if (closeIdx !== -1) {
        const rawBody = lines.slice(i + 1, closeIdx).join('\n');
        out.push('', onChartBlock(rawBody), '');
        i = closeIdx;
        continue;
      }
    }

    activeFence = { char: open.char, length: open.length };
    out.push(line);
  }

  return out.join('\n');
}

export function renderSafeMarkdown(
  markdown: string,
  options?: RenderSafeMarkdownOptions,
): RenderedMarkdown {
  const normalizedInput = typeof markdown === 'string' ? markdown : '';
  const linkableCompanies = Array.isArray(options?.linkableCompanies)
    ? options.linkableCompanies
    : undefined;
  const canUseStaticCache =
    options?.cacheStatic === true && (!linkableCompanies || linkableCompanies.length === 0);
  if (canUseStaticCache) {
    const cached = staticMarkdownCache.get(normalizedInput);
    if (cached) return cached;
  }

  const toc: TocHeading[] = [];
  const claimedIds = new Set<string>();

  // Step 1: Extract fenced ```chart blocks BEFORE markdown parsing & strict sanitization
  // using an unpredictable per-call token so untrusted input cannot spoof trusted chart markup.
  const salt = makePerCallTokenSalt();
  const chartSlots = new Map<string, string>();
  let slotIndex = 0;

  const preprocessed = extractTopLevelChartFences(normalizedInput, (rawBody) => {
    const chartIndex = slotIndex++;
    const token = `EDCHARTTOKEN${salt}S${chartIndex}E`;
    const parsed = parseChartBlock(rawBody);
    const rendered = parsed
      ? parsed.type === 'loop'
        ? renderLoopChartHtml(parsed)
        : parsed.type === 'stacked-bar'
          ? renderStackedBarChartHtml(parsed)
          : parsed.type === 'multi-line'
            ? renderMultiLineChartHtml(parsed)
            : parsed.type === 'line'
              ? renderLineChartHtml(parsed)
              : parsed.type === 'log-bar'
                ? renderLogBarChartHtml(parsed)
                : renderBarChartHtml(parsed)
      : '';
    const safeFigure = rendered || renderChartFallbackHtml(rawBody);
    chartSlots.set(token, attachChartIndexAttr(safeFigure, chartIndex));
    return token;
  });

  // Step 2: Standard GFM parse (double-tilde-only strikethrough) + strict XSS allowlist sanitizer
  const rawHtml = editorialMarked.parse(preprocessed, {
    async: false,
  }) as string;

  const sanitized = sanitizeHtmlStrict(rawHtml);

  // Step 3: Inject deterministic, globally unique IDs into <h2> and <h3> for TOC navigation
  const withTocIds = sanitized.replace(
    /<(h[23])(?:\s+[^>]*)?>([\s\S]*?)<\/\1>/gi,
    (_, tag: string, inner: string) => {
      const normalizedTag = tag.toLowerCase();
      const level = normalizedTag === 'h2' ? 2 : 3;
      const plainText = decodeHtmlEntities(
        inner
          .replace(/<br\s*\/?>/gi, ' ')
          .replace(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g, ''),
      )
        .replace(LONE_SURROGATE_GLOBAL_RE, '')
        .replace(/[\p{Cc}]+/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (!plainText) {
        return `<${normalizedTag}>${inner}</${normalizedTag}>`;
      }

      const baseId = headingSlug(plainText);
      let finalId = baseId;
      let suffix = 2;
      while (claimedIds.has(finalId)) {
        finalId = `${baseId}-${suffix++}`;
      }
      claimedIds.add(finalId);
      toc.push({ id: finalId, text: plainText, level });
      return `<${normalizedTag} id="${escapeHtmlAttr(finalId)}">${inner}</${normalizedTag}>`;
    },
  );

  // Step 4: Wrap GFM tables in responsive horizontal-scroll containers
  let finalHtml = wrapResponsiveTables(withTocIds);

  // Step 4.5: Auto-link verified listed company mentions inside safe prose/tables
  // (runs BEFORE restoring chart figures so chart labels/SVGs are never touched)
  if (linkableCompanies && linkableCompanies.length > 0) {
    finalHtml = linkCompaniesInHtml(finalHtml, linkableCompanies);
  }

  // Step 5: Restore trusted server-rendered chart figures (replacer callback prevents $` / $$ substitution!)
  for (const [token, figureHtml] of chartSlots.entries()) {
    const pTokenRegex = new RegExp(`<p>\\s*${token}\\s*</p>`, 'g');
    finalHtml = finalHtml
      .replace(pTokenRegex, () => figureHtml)
      .replaceAll(token, () => figureHtml);
  }

  const rendered: RenderedMarkdown = canUseStaticCache
    ? Object.freeze({
        html: finalHtml,
        toc: Object.freeze(toc.map((entry) => Object.freeze({ ...entry }))) as TocHeading[],
      })
    : { html: finalHtml, toc };
  if (canUseStaticCache) {
    if (staticMarkdownCache.size >= STATIC_MARKDOWN_CACHE_LIMIT) {
      const oldest = staticMarkdownCache.keys().next().value;
      if (oldest !== undefined) staticMarkdownCache.delete(oldest);
    }
    staticMarkdownCache.set(normalizedInput, rendered);
  }
  return rendered;
}
