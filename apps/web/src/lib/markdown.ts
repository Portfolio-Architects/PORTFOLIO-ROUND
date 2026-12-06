import { Marked } from 'marked';
import { linkCompaniesInHtml, type LinkableCompany } from './company-autolink.js';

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
        const cap = /^\*\*(?=\S)((?:(?!\*\*)[^\n])*?\S)\*\*(?!\*)/.exec(src);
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
        const cap = /^==(?=\S)((?:(?!==)[^\n])*?\S)==(?!=)/.exec(src);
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
}

export type ChartTone = 'primary' | 'muted' | 'teal' | 'watch' | 'pressure';
export type ChartAxis = 'left' | 'right';

export interface ParsedChartSeries {
  label: string;
  tone: ChartTone;
  axis?: ChartAxis;
}

export interface ParsedChartBaseline {
  value: number;
  label?: string;
}

export interface ParsedChartPoint {
  label: string;
  value: number;
  values?: Array<number | null>;
  badge?: string;
  sub?: string;
  display?: string;
  tone?: ChartTone;
  group?: string;
}

export interface ParsedLoopNode {
  title: string;
  desc: string;
  tag?: string;
  arrow?: string;
  tone: ChartTone;
  altDesc?: string;
  altTag?: string;
  altArrow?: string;
  altTone?: ChartTone;
}

export interface ParsedLoopExternal {
  label: string;
  desc: string;
  status?: string;
  altStatus?: string;
  arrow?: string;
  altArrow?: string;
}

export interface ParsedLoopSpec {
  modes?: [string, string];
  center?: string;
  altCenter?: string;
  altNote?: string;
  external?: ParsedLoopExternal;
  nodes: ParsedLoopNode[];
}

export interface ParsedStackedSegment {
  value: number;
  label: string;
  tone: ChartTone;
  display?: string;
}

export interface ParsedStackedColumn {
  label: string;
  segments: ParsedStackedSegment[];
  result?: string;
  tone?: ChartTone;
  sub?: string;
  dashed?: boolean;
}

export interface ParsedChartSpec {
  type: 'bar' | 'line' | 'multi-line' | 'log-bar' | 'loop' | 'stacked-bar';
  title: string;
  unit: string;
  unitRight?: string;
  note?: string;
  source: string;
  series?: ParsedChartSeries[];
  baseline?: ParsedChartBaseline;
  loop?: ParsedLoopSpec;
  stacked?: ParsedStackedColumn[];
  points: ParsedChartPoint[];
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

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return escapeHtmlAttr(value);
}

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

function decodeHtmlAttrEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&colon;/gi, ':')
    .replace(/&sol;/gi, '/')
    .replace(/&bsol;/gi, '\\')
    .replace(/&tab;/gi, '')
    .replace(/&newline;/gi, '')
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec) => safeCodePoint(parseInt(dec, 10)));
}

export function isSafeUrl(rawUrl: string, allowDataImage = false): boolean {
  const decoded = decodeHtmlAttrEntities(rawUrl)
    .replace(/[\p{Cc}\s]+/gu, '')
    .trim();
  if (!decoded) return false;
  if (decoded.startsWith('#')) {
    return true;
  }
  if (decoded.startsWith('/')) {
    return !decoded.startsWith('//') && !decoded.startsWith('/\\');
  }
  const lower = decoded.toLowerCase();
  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    return true;
  }
  if (allowDataImage && /^data:image\/(png|jpeg|webp);base64,/i.test(lower)) {
    return true;
  }
  return false;
}

/**
 * Pure-JS, Cloudflare Workers-compatible strict HTML allowlist sanitizer.
 * Zero DOM/jsdom dependency; strips dangerous elements iteratively, blocks event handlers and unsafe URI schemes.
 */
export function sanitizeHtmlStrict(dirtyHtml: string): string {
  let working = dirtyHtml;
  for (let pass = 0; pass < 5; pass++) {
    const before = working;
    working = working.replace(/<!--[\s\S]*?-->/g, '');
    for (const tag of STRIP_CONTENT_TAGS) {
      const paired = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
      const selfOrOpen = new RegExp(`<\\/?${tag}\\b[^>]*>`, 'gi');
      working = working.replace(paired, '').replace(selfOrOpen, '');
    }
    if (working === before) break;
  }

  return working.replace(/<\/?([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g, (full, rawTag: string, rawAttrs: string) => {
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
      attrPairs.set(attrName, decodeHtmlAttrEntities(rawAttrVal));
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
      if (!isSafeUrl(src, false)) {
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

function formatChartNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (Number.isInteger(value)) return value.toLocaleString('en-US');
  return Number(value.toFixed(2)).toLocaleString('en-US', {
    maximumFractionDigits: 2,
  });
}

const ALLOWED_CHART_TONES = new Set<ChartTone>(['primary', 'muted', 'teal', 'watch', 'pressure']);
const DEFAULT_SERIES_TONES: readonly ChartTone[] = ['primary', 'pressure', 'teal', 'watch'];

function parseNumericToken(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').replace(/%$/, '').trim();
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseSeriesHeader(rawVal: string): ParsedChartSeries[] {
  const entries = rawVal
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .slice(0, 4);

  const parsed: ParsedChartSeries[] = [];
  entries.forEach((entry, idx) => {
    const segs = entry.split('|').map((s) => s.trim());
    const label = (segs[0] ?? '').slice(0, 40);
    if (!label) return;
    let tone: ChartTone = DEFAULT_SERIES_TONES[idx % DEFAULT_SERIES_TONES.length] ?? 'primary';
    let axis: ChartAxis | undefined;
    for (const seg of segs.slice(1)) {
      const eqIdx = seg.indexOf('=');
      if (eqIdx <= 0) continue;
      const k = seg.slice(0, eqIdx).trim().toLowerCase();
      const v = seg.slice(eqIdx + 1).trim().toLowerCase();
      if (k === 'tone' && ALLOWED_CHART_TONES.has(v as ChartTone)) {
        tone = v as ChartTone;
      } else if (k === 'axis' && (v === 'right' || v === 'r')) {
        axis = 'right';
      }
    }
    parsed.push(axis ? { label, tone, axis } : { label, tone });
  });

  return parsed;
}

function parseBaselineHeader(rawVal: string): ParsedChartBaseline | undefined {
  const segs = rawVal.split('|').map((s) => s.trim());
  const val = parseNumericToken(segs[0] ?? '');
  if (val === null) return undefined;
  let label: string | undefined;
  for (const seg of segs.slice(1)) {
    const eqIdx = seg.indexOf('=');
    if (eqIdx <= 0) continue;
    const k = seg.slice(0, eqIdx).trim().toLowerCase();
    const v = seg.slice(eqIdx + 1).trim();
    if (k === 'label' && v) {
      label = v.slice(0, 40);
    }
  }
  return { value: val, label };
}

/**
 * Parses a fenced ```chart block into a validated chart spec.
 * Supports `type: bar | line | multi-line | log-bar | loop | stacked-bar` (declaring `series:` with 2+ items on `type: line` upgrades to `multi-line`).
 * Returns null if the block is malformed or contains zero valid points/nodes.
 */
export function parseChartBlock(rawBody: string): ParsedChartSpec | null {
  const lines = rawBody
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  let type: 'bar' | 'line' | 'multi-line' | 'log-bar' | 'loop' | 'stacked-bar' = 'bar';
  let title = '';
  let unit = '';
  let unitRight = '';
  let note = '';
  let rawNote = '';
  let source = '';
  let series: ParsedChartSeries[] | undefined;
  let baseline: ParsedChartBaseline | undefined;
  let loopModesRaw = '';
  let loopCenterRaw = '';
  let loopExternalRaw = '';
  const rawDataLines: Array<{ label: string; rawVal: string; colonUsed: boolean }> = [];

  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    const pipeIdx = line.indexOf('|');
    const sepIdx = colonIdx > 0 ? colonIdx : pipeIdx > 0 ? pipeIdx : -1;
    if (sepIdx <= 0) continue;

    const rawKey = line.slice(0, sepIdx).trim();
    const rawVal = line.slice(sepIdx + 1).trim();
    const keyLower = rawKey.toLowerCase();

    if (keyLower === 'type') {
      const v = rawVal.toLowerCase();
      if (
        v === 'bar' ||
        v === 'line' ||
        v === 'multi-line' ||
        v === 'log-bar' ||
        v === 'loop' ||
        v === 'stacked-bar'
      ) {
        type = v;
      } else {
        return null;
      }
      continue;
    }
    if (keyLower === 'title') {
      title = rawVal.slice(0, 140);
      continue;
    }
    if (keyLower === 'unit' || keyLower === 'unit_left' || keyLower === 'left_unit') {
      unit = rawVal.slice(0, 32);
      continue;
    }
    if (keyLower === 'unit_right' || keyLower === 'right_unit') {
      unitRight = rawVal.slice(0, 32);
      continue;
    }
    if (keyLower === 'note') {
      rawNote = rawVal.slice(0, 440);
      note = rawVal.slice(0, 220);
      continue;
    }
    if (keyLower === 'source') {
      source = rawVal.slice(0, 180);
      continue;
    }
    if (keyLower === 'series') {
      const parsedSeries = parseSeriesHeader(rawVal);
      if (parsedSeries.length >= 2) {
        series = parsedSeries;
      }
      continue;
    }
    if (keyLower === 'baseline') {
      baseline = parseBaselineHeader(rawVal);
      continue;
    }
    if (keyLower === 'modes') {
      loopModesRaw = rawVal.slice(0, 120);
      continue;
    }
    if (keyLower === 'center') {
      loopCenterRaw = rawVal.slice(0, 100);
      continue;
    }
    if (keyLower === 'external') {
      loopExternalRaw = rawVal.slice(0, 260);
      continue;
    }

    rawDataLines.push({ label: rawKey.slice(0, 80), rawVal, colonUsed: colonIdx > 0 });
  }

  if (type === 'loop') {
    const nodes: ParsedLoopNode[] = [];
    for (const row of rawDataLines) {
      if (!row.colonUsed) continue;
      const segments = row.rawVal.split('|').map((s) => s.trim());
      const desc = (segments[0] ?? '').slice(0, 140);
      if (!row.label || !desc) continue;

      const node: ParsedLoopNode = {
        title: row.label.slice(0, 48),
        desc,
        tone: 'primary',
      };

      for (const seg of segments.slice(1)) {
        const eqIdx = seg.indexOf('=');
        if (eqIdx <= 0) continue;
        const k = seg.slice(0, eqIdx).trim().toLowerCase();
        const v = seg.slice(eqIdx + 1).trim();
        if (!v) continue;
        if (k === 'tag') node.tag = v.slice(0, 28);
        else if (k === 'arrow') node.arrow = v.slice(0, 32);
        else if (k === 'tone' && ALLOWED_CHART_TONES.has(v.toLowerCase() as ChartTone)) {
          node.tone = v.toLowerCase() as ChartTone;
        } else if (k === 'alt_desc') node.altDesc = v.slice(0, 140);
        else if (k === 'alt_tag') node.altTag = v.slice(0, 28);
        else if (k === 'alt_arrow') node.altArrow = v.slice(0, 32);
        else if (k === 'alt_tone' && ALLOWED_CHART_TONES.has(v.toLowerCase() as ChartTone)) {
          node.altTone = v.toLowerCase() as ChartTone;
        }
      }

      nodes.push(node);
      if (nodes.length === 4) break;
    }

    if (nodes.length !== 4) return null;

    let modes: [string, string] | undefined;
    if (loopModesRaw) {
      const parts = loopModesRaw
        .split(/[,|]/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
      if (parts.length >= 2) {
        modes = [parts[0]!.slice(0, 32), parts[1]!.slice(0, 32)];
      }
    }

    let center: string | undefined;
    let altCenter: string | undefined;
    if (loopCenterRaw) {
      const segs = loopCenterRaw.split('|').map((s) => s.trim());
      if (segs[0]) center = segs[0].slice(0, 20);
      for (const seg of segs.slice(1)) {
        const eqIdx = seg.indexOf('=');
        if (eqIdx <= 0) continue;
        const k = seg.slice(0, eqIdx).trim().toLowerCase();
        const v = seg.slice(eqIdx + 1).trim();
        if (k === 'alt' && v) altCenter = v.slice(0, 20);
      }
    }

    let external: ParsedLoopExternal | undefined;
    if (loopExternalRaw) {
      const segs = loopExternalRaw.split('|').map((s) => s.trim());
      const extLabel = (segs[0] ?? '').slice(0, 40);
      const positionalDesc: string[] = [];
      let status: string | undefined;
      let altStatus: string | undefined;
      let arrow: string | undefined;
      let altArrow: string | undefined;
      for (const seg of segs.slice(1)) {
        const eqIdx = seg.indexOf('=');
        if (eqIdx > 0) {
          const k = seg.slice(0, eqIdx).trim().toLowerCase();
          const v = seg.slice(eqIdx + 1).trim();
          if (k === 'status' && v) status = v.slice(0, 36);
          else if (k === 'alt_status' && v) altStatus = v.slice(0, 36);
          else if (k === 'arrow' && v) arrow = v.slice(0, 32);
          else if (k === 'alt_arrow' && v) altArrow = v.slice(0, 32);
        } else if (seg) {
          positionalDesc.push(seg);
        }
      }
      if (extLabel) {
        external = {
          label: extLabel,
          desc: positionalDesc.join(' · ').slice(0, 100),
          status,
          altStatus,
          ...(arrow ? { arrow } : {}),
          ...(altArrow ? { altArrow } : {}),
        };
      }
    }

    let baseNote = note;
    let altNote: string | undefined;
    if (rawNote) {
      const segs = rawNote.split('|').map((s) => s.trim());
      baseNote = (segs[0] ?? '').slice(0, 220);
      for (const seg of segs.slice(1)) {
        const eqIdx = seg.indexOf('=');
        if (eqIdx <= 0) continue;
        const k = seg.slice(0, eqIdx).trim().toLowerCase();
        const v = seg.slice(eqIdx + 1).trim();
        if (k === 'alt' && v) altNote = v.slice(0, 220);
      }
    }

    return {
      type: 'loop',
      title,
      unit: '',
      note: baseNote || undefined,
      source,
      loop: {
        modes,
        center,
        altCenter,
        altNote,
        external,
        nodes,
      },
      points: [],
    };
  }

  if (type === 'stacked-bar') {
    const columns: ParsedStackedColumn[] = [];
    for (const row of rawDataLines) {
      if (!row.colonUsed) continue;
      const parts = row.rawVal.split('|').map((s) => s.trim());
      const segPart = parts[0] ?? '';
      if (!row.label || !segPart) continue;

      const segments: ParsedStackedSegment[] = [];
      for (const rawSeg of segPart.split('+').map((s) => s.trim())) {
        if (!rawSeg) continue;
        const fields = rawSeg.split('/').map((s) => s.trim());
        const num = parseNumericToken(fields[0] ?? '');
        if (num === null || num <= 0) continue;
        const segLabel = (fields[1] ?? '').slice(0, 32);
        const rawTone = (fields[2] ?? 'muted').toLowerCase();
        const segTone: ChartTone = ALLOWED_CHART_TONES.has(rawTone as ChartTone)
          ? (rawTone as ChartTone)
          : 'muted';
        const segDisplay = fields[3] ? fields[3].slice(0, 24) : undefined;
        segments.push({
          value: num,
          label: segLabel,
          tone: segTone,
          ...(segDisplay ? { display: segDisplay } : {}),
        });
      }
      if (segments.length === 0) continue;

      let result: string | undefined;
      let colTone: ChartTone | undefined;
      let sub: string | undefined;
      let dashed = false;
      for (const meta of parts.slice(1)) {
        const eqIdx = meta.indexOf('=');
        if (eqIdx <= 0) continue;
        const k = meta.slice(0, eqIdx).trim().toLowerCase();
        const v = meta.slice(eqIdx + 1).trim();
        if (k === 'result' && v) result = v.slice(0, 32);
        else if (k === 'tone' && ALLOWED_CHART_TONES.has(v.toLowerCase() as ChartTone)) {
          colTone = v.toLowerCase() as ChartTone;
        } else if (k === 'sub' && v) sub = v.slice(0, 48);
        else if (k === 'dashed' && v.toLowerCase() === 'true') dashed = true;
      }

      columns.push({
        label: row.label.slice(0, 36),
        segments,
        ...(result ? { result } : {}),
        ...(colTone ? { tone: colTone } : {}),
        ...(sub ? { sub } : {}),
        ...(dashed ? { dashed } : {}),
      });
    }

    if (columns.length < 2) return null;

    return {
      type: 'stacked-bar',
      title,
      unit,
      note: note || undefined,
      source,
      stacked: columns,
      points: [],
    };
  }

  if (type === 'line' && series && series.length >= 2) {
    type = 'multi-line';
  }

  if (type === 'multi-line') {
    if (!series || series.length < 2) return null;
    const expectedLen = series.length;
    const points: ParsedChartPoint[] = [];

    for (const row of rawDataLines) {
      let valueTokens: string[];
      if (row.rawVal.includes('|')) {
        valueTokens = row.rawVal.split('|').map((t) => t.trim());
      } else {
        const commaTokens = row.rawVal.split(',').map((t) => t.trim());
        const isSimpleCommaList =
          commaTokens.length === expectedLen &&
          commaTokens.every((t) => /^(?:[+-]?\d+(?:\.\d+)?%?|null|-)$/i.test(t));
        if (!isSimpleCommaList) continue;
        valueTokens = commaTokens;
      }

      const parsedVals: Array<number | null> = [];
      for (let i = 0; i < expectedLen; i++) {
        const tok = valueTokens[i] ?? '';
        if (!tok || tok === '-' || tok.toLowerCase() === 'null') {
          parsedVals.push(null);
        } else {
          const num = parseNumericToken(tok);
          parsedVals.push(num);
        }
      }

      const firstValid = parsedVals.find((v): v is number => v !== null);
      if (firstValid === undefined) continue;
      points.push({
        label: row.label,
        value: firstValid,
        values: parsedVals,
      });
    }

    if (points.length === 0) return null;
    const activeSeriesCount = series.filter((_, sIdx) =>
      points.some((p) => (p.values?.[sIdx] ?? null) !== null),
    ).length;
    if (activeSeriesCount < 2) return null;
    if (points.length > 24) points.length = 24;

    return {
      type: 'multi-line',
      title,
      unit,
      ...(unitRight ? { unitRight } : {}),
      note: note || undefined,
      source,
      series,
      baseline,
      points,
    };
  }

  const points: ParsedChartPoint[] = [];
  for (const row of rawDataLines) {
    const segments = row.colonUsed ? row.rawVal.split('|').map((s) => s.trim()) : [row.rawVal];
    const parsedNum = parseNumericToken(segments[0] ?? '');
    if (parsedNum === null) continue;

    const point: ParsedChartPoint = {
      label: row.label,
      value: parsedNum,
    };

    for (const seg of segments.slice(1)) {
      const eqIdx = seg.indexOf('=');
      if (eqIdx <= 0) continue;
      const k = seg.slice(0, eqIdx).trim().toLowerCase();
      const v = seg.slice(eqIdx + 1).trim();
      if (!v) continue;
      if (k === 'badge') point.badge = v.slice(0, 28);
      else if (k === 'sub') point.sub = v.slice(0, 48);
      else if (k === 'display') point.display = v.slice(0, 36);
      else if (k === 'group') point.group = v.slice(0, 40);
      else if (k === 'tone' && ALLOWED_CHART_TONES.has(v.toLowerCase() as ChartTone)) {
        point.tone = v.toLowerCase() as ChartTone;
      }
    }

    points.push(point);
  }

  const validPoints = type === 'log-bar' ? points.filter((p) => p.value > 0) : points;
  if (validPoints.length === 0) return null;
  if (validPoints.length > 24) {
    validPoints.length = 24;
  }

  return { type, title, unit, note: note || undefined, source, baseline, points: validPoints };
}

function renderChartFooterHtml(spec: Pick<ParsedChartSpec, 'note' | 'source'>): string {
  const footerBits: string[] = [];
  if (spec.note) footerBits.push(`<span>${escapeHtmlText(spec.note)}</span>`);
  if (spec.source) footerBits.push(`<span>출처: ${escapeHtmlText(spec.source)}</span>`);
  return footerBits.length > 0
    ? `<div class="editorial-chart-source editorial-chart-footer">${footerBits.join('')}</div>`
    : '';
}

function renderBarChartHtml(spec: ParsedChartSpec): string {
  const values = spec.points.map((p) => p.value);
  const minVal = Math.min(0, ...values);
  const maxVal = Math.max(0, ...values);
  const hasNegative = minVal < 0;
  const span = maxVal - minVal || 1;
  const zeroPct = hasNegative ? ((-minVal) / span) * 100 : 0;

  const rowsHtml = spec.points
    .map((pt) => {
      const isNeg = pt.value < 0;
      const pctWidth = hasNegative
        ? (Math.abs(pt.value) / span) * 100
        : maxVal > 0
          ? (Math.max(0, pt.value) / maxVal) * 100
          : 0;
      const minVisWidth = pt.value === 0 ? 0 : 1.5;
      let leftPct = 0;
      let barWidth = Math.max(minVisWidth, Math.min(100, pctWidth));
      if (hasNegative) {
        if (isNeg) {
          barWidth = Math.min(100, barWidth);
          leftPct = Math.max(0, zeroPct - barWidth);
          barWidth = Math.min(barWidth, 100 - leftPct);
        } else {
          leftPct = Math.min(100, Math.max(0, zeroPct));
          barWidth = Math.min(barWidth, Math.max(0, 100 - leftPct));
        }
      }
      const fillColor = pt.tone
        ? resolveLogBarToneColor(pt.tone)
        : isNeg
          ? 'var(--semantic-pressure)'
          : 'var(--sector-cobalt)';
      const formattedNum = pt.display ? pt.display : formatChartNumber(pt.value);
      const unitHtml = !pt.display && spec.unit ? ` <span>${escapeHtmlText(spec.unit)}</span>` : '';
      const ariaVal = pt.display || `${pt.value}${spec.unit ? ` ${spec.unit}` : ''}`;

      return `<div class="editorial-bar-row">
        <div class="editorial-bar-meta">
          <span class="editorial-bar-label">${escapeHtmlText(pt.label)}</span>
          <span class="editorial-bar-value tabular-num">${pt.display ? renderMixedMonoHtmlText(pt.display) : `<span class="font-mono-num">${formattedNum}</span>${unitHtml}`}</span>
        </div>
        <div class="editorial-bar-track" role="img" aria-label="${escapeHtmlAttr(`${pt.label}: ${ariaVal}`)}">
          ${hasNegative ? `<span class="editorial-bar-zero" style="left:${zeroPct.toFixed(2)}%"></span>` : ''}
          <span class="editorial-bar-fill" style="left:${leftPct.toFixed(2)}%;width:${barWidth.toFixed(2)}%;background-color:${fillColor}"></span>
        </div>
      </div>`;
    })
    .join('');

  return `<figure class="editorial-chart" data-editorial-chart="bar">
    <figcaption class="editorial-chart-header">
      <div class="editorial-chart-title">${escapeHtmlText(spec.title || '데이터 비교 차트')}</div>
      ${spec.unit ? `<span class="editorial-chart-unit">단위: ${escapeHtmlText(spec.unit)}</span>` : ''}
    </figcaption>
    <div class="editorial-bar-list">${rowsHtml}</div>
    ${renderChartFooterHtml(spec)}
  </figure>`;
}

function renderMixedMonoHtmlText(rawText: string): string {
  const parts = rawText.split(/(\d[\d.,~+%-]*)/g);
  return parts
    .filter((part) => part.length > 0)
    .map((part) =>
      /^\d/.test(part)
        ? `<span class="font-mono-num">${escapeHtmlText(part)}</span>`
        : escapeHtmlText(part),
    )
    .join('');
}

function computeNiceAxisBounds(rawMin: number, rawMax: number, desiredTicks = 4): {
  min: number;
  max: number;
  ticks: number[];
} {
  if (rawMin === rawMax) {
    const delta = Math.abs(rawMin) > 0 ? Math.abs(rawMin) * 0.15 : 10;
    const min = Math.floor(rawMin - delta);
    const max = Math.ceil(rawMax + delta);
    return { min, max, ticks: [max, (min + max) / 2, min] };
  }

  const rawSpan = rawMax - rawMin;
  const paddedMin = rawMin >= 0 ? Math.max(0, rawMin - rawSpan * 0.12) : rawMin - rawSpan * 0.12;
  const paddedMax = rawMax + rawSpan * 0.14;
  const approxStep = (paddedMax - paddedMin) / Math.max(2, desiredTicks);
  const magnitude = 10 ** Math.floor(Math.log10(approxStep));
  const norm = approxStep / magnitude;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceNorm * magnitude;

  const min = Math.floor(paddedMin / step) * step;
  const max = Math.ceil(paddedMax / step) * step;
  const ticks: number[] = [];
  for (let t = max; t >= min - step * 0.001; t -= step) {
    ticks.push(Number(t.toFixed(6)));
    if (ticks.length >= 8) break;
  }
  return { min, max, ticks };
}

function computeAlignedAxisBounds(
  rawMin: number,
  rawMax: number,
  intervals = 4,
): { min: number; max: number; ticks: number[] } {
  let lo = rawMin;
  let hi = rawMax;
  if (lo === hi) {
    const delta = Math.abs(lo) > 0 ? Math.abs(lo) * 0.2 : 10;
    lo -= delta;
    hi += delta;
  }

  const rawSpan = hi - lo;
  const paddedMin = lo >= 0 ? Math.max(0, lo - rawSpan * 0.12) : lo - rawSpan * 0.12;
  const paddedMax = hi + rawSpan * 0.08;
  const approxStep = Math.max(1e-9, (paddedMax - paddedMin) / Math.max(2, intervals));
  const magnitude = 10 ** Math.floor(Math.log10(approxStep));
  const niceMultipliers = [1, 2, 2.5, 5, 10, 20, 25, 50];

  let step = approxStep;
  let min = Math.floor(paddedMin / step) * step;
  for (const mult of niceMultipliers) {
    const candStep = mult * magnitude;
    if (candStep < approxStep * 0.999) continue;
    const candMin = Math.floor(paddedMin / candStep) * candStep;
    const candMax = candMin + candStep * intervals;
    if (candMax >= paddedMax - candStep * 0.001) {
      step = candStep;
      min = candMin;
      break;
    }
  }

  const max = min + step * intervals;
  const ticks: number[] = [];
  for (let i = intervals; i >= 0; i -= 1) {
    ticks.push(Number((min + step * i).toFixed(6)));
  }
  return { min, max, ticks };
}

function renderMultiLineChartHtml(spec: ParsedChartSpec): string {
  const seriesList = spec.series ?? [];
  const points = spec.points;
  const rawSeriesMeta = seriesList.map((s) => ({
    label: s.label,
    color: resolveLogBarToneColor(s.tone),
    axis: (s.axis === 'right' ? 'right' : 'left') as ChartAxis,
  }));

  const leftVals: number[] = [];
  const rightVals: number[] = [];
  for (const pt of points) {
    rawSeriesMeta.forEach((meta, sIdx) => {
      const v = pt.values?.[sIdx] ?? null;
      if (v === null) return;
      if (meta.axis === 'right') rightVals.push(v);
      else leftVals.push(v);
    });
  }

  const isDualAxis = leftVals.length > 0 && rightVals.length > 0;
  const seriesMeta = isDualAxis
    ? rawSeriesMeta
    : rawSeriesMeta.map((m) => ({ ...m, axis: 'left' as ChartAxis }));

  const primaryLeftVals = isDualAxis ? leftVals : [...leftVals, ...rightVals];
  if (spec.baseline) {
    primaryLeftVals.push(spec.baseline.value);
  }

  const leftBounds = isDualAxis
    ? computeAlignedAxisBounds(Math.min(...primaryLeftVals), Math.max(...primaryLeftVals), 4)
    : computeNiceAxisBounds(Math.min(...primaryLeftVals), Math.max(...primaryLeftVals), 5);
  const rightBounds = isDualAxis
    ? computeAlignedAxisBounds(Math.min(...rightVals), Math.max(...rightVals), 4)
    : null;

  const { min: leftMin, max: leftMax, ticks: leftTicks } = leftBounds;
  const leftRange = leftMax - leftMin || 1;
  const rightMin = rightBounds?.min ?? 0;
  const rightRange = rightBounds ? rightBounds.max - rightBounds.min || 1 : 1;

  const maxLeftTickChars = Math.max(...leftTicks.map((t) => formatChartNumber(t).length));
  const maxRightTickChars = rightBounds
    ? Math.max(...rightBounds.ticks.map((t) => formatChartNumber(t).length))
    : 0;

  const leftSeriesCount = seriesMeta.filter((m) => m.axis === 'left').length;
  const rightSeriesCount = seriesMeta.filter((m) => m.axis === 'right').length;
  const leftAxisColor =
    isDualAxis && leftSeriesCount === 1
      ? (seriesMeta.find((m) => m.axis === 'left')?.color ?? 'var(--ink-muted)')
      : 'var(--ink-muted)';
  const rightAxisColor =
    isDualAxis && rightSeriesCount === 1
      ? (seriesMeta.find((m) => m.axis === 'right')?.color ?? 'var(--ink-muted)')
      : 'var(--ink-muted)';

  const hasAxisUnits = Boolean(spec.unit || (isDualAxis && spec.unitRight));
  const width = 640;
  const height = hasAxisUnits ? 284 : 276;
  const padLeft = Math.min(92, Math.max(46, Math.ceil(maxLeftTickChars * 7.5 + 14)));
  const padRight = isDualAxis
    ? Math.min(92, Math.max(46, Math.ceil(maxRightTickChars * 7.5 + 14)))
    : 34;
  const padTop = hasAxisUnits ? 36 : 30;
  const padBottom = 40;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yForLeft = (v: number) => padTop + plotH - ((v - leftMin) / leftRange) * plotH;
  const yForRight = (v: number) => padTop + plotH - ((v - rightMin) / rightRange) * plotH;
  const yForSeries = (sIdx: number, v: number) =>
    isDualAxis && seriesMeta[sIdx]?.axis === 'right' ? yForRight(v) : yForLeft(v);
  const xFor = (idx: number) =>
    points.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (points.length - 1)) * plotW;

  const axisUnitsSvg = [
    spec.unit
      ? `<text x="${padLeft}" y="15" text-anchor="start" fill="${leftAxisColor}" font-size="10.5" font-weight="600" data-axis-unit="left">${renderMixedMonoSvgText(spec.unit)}</text>`
      : '',
    isDualAxis && spec.unitRight
      ? `<text x="${width - padRight}" y="15" text-anchor="end" fill="${rightAxisColor}" font-size="10.5" font-weight="600" data-axis-unit="right">${renderMixedMonoSvgText(spec.unitRight)}</text>`
      : '',
  ].join('');

  const gridSvg = leftTicks
    .map((tick, tIdx) => {
      const y = yForLeft(tick).toFixed(1);
      const isBaselineTick = spec.baseline && Math.abs(tick - spec.baseline.value) < 1e-6;
      const rightTickVal = rightBounds?.ticks[tIdx];
      const rightTickSvg =
        isDualAxis && rightTickVal !== undefined
          ? `<text x="${width - padRight + 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="start" fill="${rightAxisColor}" font-size="11" class="font-mono-num" data-y-tick="right">${escapeHtmlText(formatChartNumber(rightTickVal))}</text>`
          : '';
      return `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="${isBaselineTick ? 'var(--border-strong)' : 'var(--border-hairline)'}" stroke-width="1"${isBaselineTick ? ' stroke-dasharray="4 3"' : ''} />
        <text x="${padLeft - 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" fill="${leftAxisColor}" font-size="11" class="font-mono-num"${isDualAxis ? ' data-y-tick="left"' : ''}>${escapeHtmlText(formatChartNumber(tick))}</text>${rightTickSvg}`;
    })
    .join('');

  let baselineSvg = '';
  if (spec.baseline) {
    const by = yForLeft(spec.baseline.value);
    const alreadyDrawnAsTick = leftTicks.some((t) => Math.abs(t - spec.baseline!.value) < 1e-6);
    const lineEl = alreadyDrawnAsTick
      ? ''
      : `<line x1="${padLeft}" y1="${by.toFixed(1)}" x2="${width - padRight}" y2="${by.toFixed(1)}" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="4 3" />`;
    if (spec.baseline.label) {
      const labelY = Math.max(padTop - 8, by - 7);
      // Only move baseline label off the right edge if right-side points sit right in the label's vertical band [labelY-12, by+4]
      const rightEdgePoints = points.slice(Math.max(0, points.length - 2));
      const rightBlocked = rightEdgePoints.some((pt) =>
        (pt.values ?? []).some((v, sIdx) => {
          if (v === null) return false;
          const py = yForSeries(sIdx, v);
          return py >= labelY - 14 && py <= by + 6;
        }),
      );
      const baseLabelX = rightBlocked ? padLeft + 6 : width - padRight;
      const baseLabelAnchor = rightBlocked ? 'start' : 'end';
      const estW = Math.max(54, spec.baseline.label.length * 8.5 + 10);
      const rectX = rightBlocked ? baseLabelX - 3 : baseLabelX - estW + 3;
      const maskEl = `<rect x="${rectX.toFixed(1)}" y="${(labelY - 11).toFixed(1)}" width="${estW.toFixed(1)}" height="14" rx="2" fill="var(--surface-content)" fill-opacity="0.92" />`;
      const labelEl = `<text x="${baseLabelX}" y="${labelY.toFixed(1)}" text-anchor="${baseLabelAnchor}" fill="var(--ink-muted)" font-size="10.5">${renderMixedMonoSvgText(spec.baseline.label)}</text>`;
      baselineSvg = `${lineEl}${maskEl}${labelEl}`;
    } else {
      baselineSvg = lineEl;
    }
  }

  // Draw polylines (breaking cleanly on null values)
  const polylinesSvg = seriesMeta
    .map((meta, sIdx) => {
      const segments: Array<Array<{ x: number; y: number }>> = [];
      let current: Array<{ x: number; y: number }> = [];
      points.forEach((pt, pIdx) => {
        const val = pt.values?.[sIdx] ?? null;
        if (val === null) {
          if (current.length > 0) {
            segments.push(current);
            current = [];
          }
        } else {
          current.push({ x: xFor(pIdx), y: yForSeries(sIdx, val) });
        }
      });
      if (current.length > 0) segments.push(current);

      return segments
        .filter((seg) => seg.length > 1)
        .map(
          (seg) =>
            `<polyline fill="none" stroke="${meta.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${seg.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')}" />`,
        )
        .join('');
    })
    .join('');

  // Find first & last valid index for each series
  const lastValidIdx = seriesMeta.map((_, sIdx) => {
    for (let i = points.length - 1; i >= 0; i--) {
      if ((points[i]?.values?.[sIdx] ?? null) !== null) return i;
    }
    return -1;
  });
  const firstValidIdx = seriesMeta.map((_, sIdx) => {
    for (let i = 0; i < points.length; i++) {
      if ((points[i]?.values?.[sIdx] ?? null) !== null) return i;
    }
    return -1;
  });

  const showAllPointLabels = seriesMeta.length === 2 && points.length <= 9;
  const dotsAndLabelsSvg: string[] = [];

  points.forEach((pt, pIdx) => {
    const cx = xFor(pIdx);
    const activeEntries: Array<{ sIdx: number; val: number; y: number; color: string; isLast: boolean; isFirst: boolean }> = [];
    seriesMeta.forEach((meta, sIdx) => {
      const val = pt.values?.[sIdx] ?? null;
      if (val === null) return;
      const isLast = pIdx === lastValidIdx[sIdx];
      const isFirst = pIdx === firstValidIdx[sIdx];
      const cy = yForSeries(sIdx, val);
      dotsAndLabelsSvg.push(
        isLast
          ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.4" fill="${meta.color}" stroke="var(--surface-content)" stroke-width="1.8" />`
          : `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="var(--surface-content)" stroke="${meta.color}" stroke-width="2.1" />`,
      );
      if (showAllPointLabels || isFirst || isLast) {
        activeEntries.push({ sIdx, val, y: cy, color: meta.color, isLast, isFirst });
      }
    });

    if (activeEntries.length > 0) {
      // Sort top-to-bottom (smaller y = visually higher) so upper line labels go above dot and lower go below
      activeEntries.sort((a, b) => a.y - b.y);
      const placedYs: number[] = [];
      const xAnchor =
        points.length > 1
          ? pIdx === 0
            ? 'start'
            : pIdx === points.length - 1
              ? 'end'
              : 'middle'
          : 'middle';

      activeEntries.forEach((entry, rank) => {
        const preferAbove = activeEntries.length === 1 ? true : rank === 0;
        let labelY = preferAbove ? entry.y - 9 : entry.y + 15;
        labelY = Math.max(hasAxisUnits ? 27 : 14, Math.min(padTop + plotH - 3, labelY));
        for (const prevY of placedYs) {
          if (Math.abs(labelY - prevY) < 14) {
            labelY = Math.min(padTop + plotH - 3, prevY + 14);
          }
        }
        placedYs.push(labelY);
        const textFill = entry.isLast ? entry.color : 'var(--ink-secondary)';
        const fontWeight = entry.isLast ? '700' : '500';
        const fontSize = entry.isLast ? '11.5' : '10.5';
        const valText = formatChartNumber(entry.val);
        const maskW = Math.max(28, valText.length * 6.8 + 6);
        const maskX =
          xAnchor === 'start' ? cx - 2 : xAnchor === 'end' ? cx - maskW + 2 : cx - maskW / 2;
        dotsAndLabelsSvg.push(
          `<rect x="${maskX.toFixed(1)}" y="${(labelY - 10.5).toFixed(1)}" width="${maskW.toFixed(1)}" height="13" rx="2" fill="var(--surface-content)" fill-opacity="0.9" />
          <text x="${cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="${xAnchor}" fill="${textFill}" font-size="${fontSize}" font-weight="${fontWeight}" class="font-mono-num">${escapeHtmlText(valText)}</text>`,
        );
      });
    }

    const showXLabel =
      points.length <= 9 || pIdx === 0 || pIdx === points.length - 1 || pIdx % Math.ceil(points.length / 6) === 0;
    if (showXLabel) {
      const shortLabel = pt.label.slice(0, 12);
      const xAnchor =
        points.length > 1 && shortLabel.length > 4
          ? pIdx === 0
            ? 'start'
            : pIdx === points.length - 1
              ? 'end'
              : 'middle'
          : 'middle';
      dotsAndLabelsSvg.push(
        `<text x="${cx.toFixed(1)}" y="${height - 14}" text-anchor="${xAnchor}" fill="var(--ink-secondary)" font-size="11">${renderMixedMonoSvgText(shortLabel)}</text>`,
      );
    }
  });

  const legendHtml = `<div class="editorial-chart-legend" aria-label="범례">${seriesMeta
    .map((meta) => {
      const axisSuffix = isDualAxis
        ? ` <span class="editorial-chart-axis-tag">(${meta.axis === 'right' ? '우' : '좌'})</span>`
        : '';
      return `<span class="editorial-chart-legend-item"><span class="editorial-chart-legend-swatch" style="background-color:${meta.color}"></span><span>${escapeHtmlText(meta.label)}${axisSuffix}</span></span>`;
    })
    .join('')}</div>`;

  const ariaSummary = points
    .map((pt) => {
      const pairText = seriesMeta
        .map((m, idx) => {
          const v = pt.values?.[idx] ?? null;
          if (v === null) return null;
          const unitStr = isDualAxis
            ? m.axis === 'right'
              ? spec.unitRight
              : spec.unit
            : spec.unit;
          return `${m.label} ${formatChartNumber(v)}${unitStr ? ` ${unitStr}` : ''}`;
        })
        .filter(Boolean)
        .join(' / ');
      return `${pt.label}: ${pairText}`;
    })
    .join(', ');

  return `<figure class="editorial-chart" data-editorial-chart="multi-line"${isDualAxis ? ' data-dual-axis="true"' : ''}>
    <figcaption class="editorial-chart-header">
      <div class="editorial-chart-title">${escapeHtmlText(spec.title || '시계열 비교 차트')}</div>
      ${legendHtml}
    </figcaption>
    <div class="editorial-line-wrap">
      <svg viewBox="0 0 ${width} ${height}" class="editorial-line-svg" role="img" aria-label="${escapeHtmlAttr(`${spec.title || '시계열 비교 차트'}: ${ariaSummary}`)}">
        ${axisUnitsSvg}
        ${gridSvg}
        ${baselineSvg}
        ${polylinesSvg}
        ${dotsAndLabelsSvg.join('')}
      </svg>
    </div>
    ${renderChartFooterHtml(spec)}
  </figure>`;
}

function renderLineChartHtml(spec: ParsedChartSpec): string {
  const vals = spec.points.map((p) => p.value);
  let minVal = Math.min(...vals);
  let maxVal = Math.max(...vals);

  if (minVal === maxVal) {
    const delta = Math.abs(minVal) > 0 ? Math.abs(minVal) * 0.2 : 1;
    minVal -= delta;
    maxVal += delta;
  } else {
    const margin = (maxVal - minVal) * 0.12;
    minVal = minVal >= 0 ? Math.max(0, minVal - margin) : minVal - margin;
    maxVal = maxVal + margin;
  }

  const range = maxVal - minVal || 1;
  const yTicks = [maxVal, minVal + range / 2, minVal];
  const maxTickChars = Math.max(...yTicks.map((t) => formatChartNumber(t).length));

  const width = 600;
  const height = 230;
  const padLeft = Math.min(110, Math.max(56, Math.ceil(maxTickChars * 7.5 + 16)));
  const padRight = 36;
  const padTop = 26;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yFor = (v: number) => padTop + plotH - ((v - minVal) / range) * plotH;
  const xFor = (idx: number) =>
    spec.points.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (spec.points.length - 1)) * plotW;

  const gridSvg = yTicks
    .map((tick) => {
      const y = yFor(tick).toFixed(1);
      return `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="var(--border-hairline)" stroke-width="1" />
        <text x="${padLeft - 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="11" class="font-mono-num">${escapeHtmlText(formatChartNumber(tick))}</text>`;
    })
    .join('');

  const zeroLineSvg =
    minVal < 0 && maxVal > 0
      ? `<line x1="${padLeft}" y1="${yFor(0).toFixed(1)}" x2="${width - padRight}" y2="${yFor(0).toFixed(1)}" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="4 3" />`
      : '';

  const coords = spec.points.map((pt, idx) => ({
    x: xFor(idx),
    y: yFor(pt.value),
    pt,
  }));

  const polylineSvg =
    coords.length > 1
      ? `<polyline fill="none" stroke="var(--sector-cobalt)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')}" />`
      : '';

  const pointsSvg = coords
    .map((c, idx) => {
      const showLabel =
        coords.length <= 8 || idx === 0 || idx === coords.length - 1 || idx % Math.ceil(coords.length / 6) === 0;
      const valLabelY = Math.max(14, c.y - 9);
      const shortLabel = c.pt.label.slice(0, 12);
      const xAnchor =
        coords.length > 1 && shortLabel.length > 4
          ? idx === 0
            ? 'start'
            : idx === coords.length - 1
              ? 'end'
              : 'middle'
          : 'middle';
      return `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="var(--surface-content)" stroke="var(--sector-cobalt)" stroke-width="2.2" />
        ${coords.length <= 10 ? `<text x="${c.x.toFixed(1)}" y="${valLabelY.toFixed(1)}" text-anchor="${xAnchor}" fill="var(--ink-primary)" font-size="11" font-weight="600" class="font-mono-num">${escapeHtmlText(formatChartNumber(c.pt.value))}</text>` : ''}
        ${showLabel ? `<text x="${c.x.toFixed(1)}" y="${height - 14}" text-anchor="${xAnchor}" fill="var(--ink-secondary)" font-size="11">${escapeHtmlText(shortLabel)}</text>` : ''}`;
    })
    .join('');

  const ariaSummary = spec.points
    .map((p) => `${p.label} ${p.value}${spec.unit ? ` ${spec.unit}` : ''}`)
    .join(', ');

  return `<figure class="editorial-chart" data-editorial-chart="line">
    <figcaption class="editorial-chart-header">
      <div class="editorial-chart-title">${escapeHtmlText(spec.title || '추이 선 그래프')}</div>
      ${spec.unit ? `<span class="editorial-chart-unit">단위: ${escapeHtmlText(spec.unit)}</span>` : ''}
    </figcaption>
    <div class="editorial-line-wrap">
      <svg viewBox="0 0 ${width} ${height}" class="editorial-line-svg" role="img" aria-label="${escapeHtmlAttr(`${spec.title || '추이 선 그래프'}: ${ariaSummary}`)}">
        ${gridSvg}
        ${zeroLineSvg}
        ${polylineSvg}
        ${pointsSvg}
      </svg>
    </div>
    ${spec.source ? `<div class="editorial-chart-source">출처: ${escapeHtmlText(spec.source)}</div>` : ''}
  </figure>`;
}

function renderMixedMonoSvgText(rawText: string): string {
  const parts = rawText.split(/(\d[\d.,+%-]*)/g);
  return parts
    .filter((part) => part.length > 0)
    .map((part) =>
      /^\d/.test(part)
        ? `<tspan class="font-mono-num">${escapeHtmlText(part)}</tspan>`
        : escapeHtmlText(part),
    )
    .join('');
}

function formatLogDecadeTickSvg(exp: number): string {
  if (exp === 3) return '<tspan class="font-mono-num">1</tspan>천';
  if (exp === 4) return '<tspan class="font-mono-num">1</tspan>만';
  if (exp === 5) return '<tspan class="font-mono-num">10</tspan>만';
  if (exp === 6) return '<tspan class="font-mono-num">100</tspan>만';
  if (exp === 7) return '<tspan class="font-mono-num">1,000</tspan>만';
  if (exp === 8) return '<tspan class="font-mono-num">1</tspan>억';
  return `<tspan class="font-mono-num">${escapeHtmlText(formatChartNumber(10 ** exp))}</tspan>`;
}

function resolveLogBarToneColor(tone?: ChartTone): string {
  if (tone === 'muted') return 'var(--ink-muted)';
  if (tone === 'teal') return 'var(--semantic-benefit)';
  if (tone === 'pressure') return 'var(--semantic-pressure)';
  if (tone === 'watch') return 'var(--semantic-watch)';
  return 'var(--sector-cobalt)';
}

function renderLogBarChartHtml(spec: ParsedChartSpec): string {
  const points = spec.points.slice(0, 12);
  const vals = points.map((p) => p.value);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);

  const rawMinExp = Math.floor(Math.log10(minVal));
  const minExp = minVal <= 10 ** rawMinExp * 1.05 ? rawMinExp - 1 : rawMinExp;
  const maxExp = Math.max(minExp + 1, Math.ceil(Math.log10(maxVal)));
  const expSpan = maxExp - minExp;

  const hasGroups = points.some((p) => Boolean(p.group));
  const width = 640;
  const height = 278;
  const padLeft = 62;
  const padRight = 22;
  const padTop = hasGroups ? 54 : 38;
  const plotBottom = 228;
  const plotW = width - padLeft - padRight;
  const plotH = plotBottom - padTop;

  const yForLog = (val: number) => {
    const exp = Math.log10(val);
    const ratio = Math.max(0.02, Math.min(1, (exp - minExp) / expSpan));
    return plotBottom - ratio * plotH;
  };

  const gridLinesSvg: string[] = [];
  for (let exp = minExp; exp <= maxExp; exp++) {
    const y = (plotBottom - ((exp - minExp) / expSpan) * plotH).toFixed(1);
    const isBaseline = exp === minExp;
    gridLinesSvg.push(
      `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="${isBaseline ? 'var(--border-strong)' : 'var(--border-hairline)'}" stroke-width="${isBaseline ? '1.2' : '1'}"${isBaseline ? '' : ' stroke-dasharray="3 3"'} />`,
      `<text x="${padLeft - 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="11">${formatLogDecadeTickSvg(exp)}</text>`,
    );
  }

  const slotW = plotW / points.length;
  const barW = Math.min(76, Math.max(28, Math.floor(slotW * 0.42)));

  // Optional group headers and dashed dividers when points declare `group=...`
  const groupSvg: string[] = [];
  if (hasGroups) {
    let runStart = 0;
    while (runStart < points.length) {
      const grp = points[runStart]?.group ?? '';
      let runEnd = runStart;
      while (runEnd + 1 < points.length && (points[runEnd + 1]?.group ?? '') === grp) {
        runEnd++;
      }
      if (runStart > 0 && (grp || points[runStart - 1]?.group)) {
        const divX = (padLeft + runStart * slotW).toFixed(1);
        groupSvg.push(
          `<line x1="${divX}" y1="18" x2="${divX}" y2="${height - 10}" stroke="var(--border-hairline)" stroke-width="1" stroke-dasharray="4 4" />`,
        );
      }
      if (grp) {
        const centerX = (padLeft + ((runStart + runEnd + 1) / 2) * slotW).toFixed(1);
        groupSvg.push(
          `<text x="${centerX}" y="30" text-anchor="middle" fill="var(--ink-muted)" font-size="11" font-weight="600">${escapeHtmlText(grp)}</text>`,
        );
      }
      runStart = runEnd + 1;
    }
  }

  const barsSvg = points
    .map((pt, idx) => {
      const cx = padLeft + (idx + 0.5) * slotW;
      const barX = cx - barW / 2;
      const barTop = yForLog(pt.value);
      const barH = Math.max(6, plotBottom - barTop);
      const fillColor = resolveLogBarToneColor(pt.tone);
      const labelColor = pt.tone === 'muted' ? 'var(--ink-primary)' : fillColor;
      const displayStr = pt.display || formatChartNumber(pt.value);
      const maskW = Math.min(slotW - 10, Math.max(76, displayStr.length * 8.5 + 18));
      const labelY = Math.max(padTop - 4, barTop - 9);
      const maskY = labelY - 13;

      const badgeHtml =
        pt.badge && barH >= 34
          ? `<rect x="${(cx - Math.min(barW - 8, Math.max(46, pt.badge.length * 9 + 14)) / 2).toFixed(1)}" y="${(barTop + 11).toFixed(1)}" width="${Math.min(barW - 8, Math.max(46, pt.badge.length * 9 + 14)).toFixed(1)}" height="18" rx="3" fill="#ffffff" fill-opacity="0.2" />
             <text x="${cx.toFixed(1)}" y="${(barTop + 23.5).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700">${renderMixedMonoSvgText(pt.badge)}</text>`
          : '';

      const subColor = pt.tone === 'primary' ? 'var(--sector-cobalt)' : 'var(--ink-muted)';
      const subHtml = pt.sub
        ? `<text x="${cx.toFixed(1)}" y="264" text-anchor="middle" fill="${subColor}" font-size="11" font-weight="${pt.tone === 'primary' ? '600' : '500'}">${renderMixedMonoSvgText(pt.sub)}</text>`
        : '';

      return `<rect x="${barX.toFixed(1)}" y="${barTop.toFixed(1)}" width="${barW}" height="${barH.toFixed(1)}" rx="2" fill="${fillColor}" />
        <rect x="${(cx - maskW / 2).toFixed(1)}" y="${maskY.toFixed(1)}" width="${maskW.toFixed(1)}" height="18" rx="2" fill="var(--surface-content)" />
        <text x="${cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" fill="${labelColor}" font-size="12" font-weight="700">${renderMixedMonoSvgText(displayStr)}</text>
        ${badgeHtml}
        <text x="${cx.toFixed(1)}" y="248" text-anchor="middle" fill="var(--ink-primary)" font-size="12" font-weight="${pt.tone === 'muted' ? '600' : '700'}">${renderMixedMonoSvgText(pt.label)}</text>
        ${subHtml}`;
    })
    .join('');

  const ariaSummary = points
    .map((p) => `${p.label} ${p.display || formatChartNumber(p.value)}${spec.unit ? ` ${spec.unit}` : ''}`)
    .join(', ');

  const footerBits: string[] = [];
  if (spec.note) footerBits.push(`<span>${escapeHtmlText(spec.note)}</span>`);
  if (spec.source) footerBits.push(`<span>출처: ${escapeHtmlText(spec.source)}</span>`);
  const footerHtml =
    footerBits.length > 0
      ? `<div class="editorial-chart-source editorial-chart-footer">${footerBits.join('')}</div>`
      : '';

  return `<figure class="editorial-chart" data-editorial-chart="log-bar">
    <figcaption class="editorial-chart-header">
      <div class="editorial-chart-title">${escapeHtmlText(spec.title || '로그 스케일 비교 차트')}</div>
    </figcaption>
    <div class="editorial-line-wrap">
      <svg viewBox="0 0 ${width} ${height}" class="editorial-line-svg" role="img" aria-label="${escapeHtmlAttr(`${spec.title || '로그 스케일 비교 차트'}: ${ariaSummary}`)}">
        ${gridLinesSvg.join('')}
        ${groupSvg.join('')}
        ${barsSvg}
      </svg>
    </div>
    ${footerHtml}
  </figure>`;
}

function renderStackedBarChartHtml(spec: ParsedChartSpec): string {
  const columns = spec.stacked ?? [];
  if (columns.length < 2) return '';

  const maxTotal = Math.max(
    1,
    ...columns.map((col) => col.segments.reduce((acc, seg) => acc + seg.value, 0)),
  );

  const unitSuffix = spec.unit ? (spec.unit === '만 원' ? '만' : ` ${spec.unit}`) : '';

  const colsHtml = columns
    .map((col) => {
      const colTotal = col.segments.reduce((acc, seg) => acc + seg.value, 0);
      const barPct = Math.max(18, Math.round((colTotal / maxTotal) * 100));

      const segsHtml = col.segments
        .map((seg, segIdx) => {
          const sharePct = Math.max(14, (seg.value / colTotal) * 100);
          const valText = seg.display || `${formatChartNumber(seg.value)}${unitSuffix}`;
          const subLine =
            col.segments.length === 1 && segIdx === 0 && col.sub
              ? `<span class="editorial-stack-seg-sub">${escapeHtmlText(col.sub)}</span>`
              : '';
          return `<div class="editorial-stack-seg" data-tone="${seg.tone}"${col.dashed ? ' data-dashed="true"' : ''} style="flex: ${sharePct.toFixed(2)} 1 0%;">
            ${seg.label ? `<span class="editorial-stack-seg-label">${escapeHtmlText(seg.label)}</span>` : ''}
            <span class="editorial-stack-seg-val tabular-num">${escapeHtmlText(valText)}</span>
            ${subLine}
          </div>`;
        })
        .join('');

      const resultHtml = col.result
        ? `<div class="editorial-stack-result tabular-num" data-tone="${col.tone ?? 'primary'}">${escapeHtmlText(col.result)}</div>`
        : '';

      return `<div class="editorial-stack-col">
        ${resultHtml}
        <div class="editorial-stack-track">
          <div class="editorial-stack-bar" style="height: ${barPct}%;">
            ${segsHtml}
          </div>
        </div>
        <div class="editorial-stack-label">${escapeHtmlText(col.label)}</div>
      </div>`;
    })
    .join('');

  const footerBits: string[] = [];
  if (spec.note) footerBits.push(`<span>${escapeHtmlText(spec.note)}</span>`);
  if (spec.source) footerBits.push(`<span>출처: ${escapeHtmlText(spec.source)}</span>`);
  const footerHtml =
    footerBits.length > 0
      ? `<div class="editorial-chart-source editorial-chart-footer">${footerBits.join('')}</div>`
      : '';

  return `<figure class="editorial-chart" data-editorial-chart="stacked-bar">
    <figcaption class="editorial-chart-header">
      <div class="editorial-chart-title">${escapeHtmlText(spec.title || '항목 비교 도식')}</div>
    </figcaption>
    <div class="editorial-stack-grid" style="--stack-cols: ${columns.length};">
      ${colsHtml}
    </div>
    ${footerHtml}
  </figure>`;
}

function renderDualLoopSpan(baseText: string, altText?: string): string {
  if (!altText || altText === baseText) {
    return escapeHtmlText(baseText);
  }
  return `<span class="loop-base">${escapeHtmlText(baseText)}</span><span class="loop-alt">${escapeHtmlText(altText)}</span>`;
}

function renderLoopArrowSvg(dir: 'right' | 'down' | 'left' | 'up', dashed = false): string {
  const dashAttr = dashed ? ' stroke-dasharray="2.5 2.5"' : '';
  if (dir === 'right') {
    return `<svg class="editorial-loop-svg-desktop" width="26" height="14" viewBox="0 0 26 14" fill="none" aria-hidden="true"><path d="M2 7H23M23 7L17.5 2.5M23 7L17.5 11.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/></svg>`;
  }
  if (dir === 'left') {
    return `<svg class="editorial-loop-svg-desktop" width="26" height="14" viewBox="0 0 26 14" fill="none" aria-hidden="true"><path d="M24 7H3M3 7L8.5 2.5M3 7L8.5 11.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/></svg>`;
  }
  if (dir === 'up') {
    return `<svg class="editorial-loop-svg-desktop" width="14" height="20" viewBox="0 0 14 20" fill="none" aria-hidden="true"><path d="M7 18V3M7 3L2.8 7.5M7 3L11.2 7.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/></svg>`;
  }
  return `<svg class="editorial-loop-svg-desktop" width="14" height="20" viewBox="0 0 14 20" fill="none" aria-hidden="true"><path d="M7 2V17M7 17L2.8 12.5M7 17L11.2 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/></svg>`;
}

function renderLoopMobileArrowSvg(isReturn = false): string {
  if (isReturn) {
    return `<svg class="editorial-loop-svg-mobile" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.35-3.42M13 2.5v2.7h-2.7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  return `<svg class="editorial-loop-svg-mobile" width="14" height="18" viewBox="0 0 14 18" fill="none" aria-hidden="true"><path d="M7 2V15M7 15L3 11M7 15L11 11" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function renderLoopChartHtml(spec: ParsedChartSpec): string {
  const loop = spec.loop;
  if (!loop || loop.nodes.length !== 4) return renderChartFallbackHtml('');

  const hasModes = Boolean(loop.modes);
  const tabsHtml = loop.modes
    ? `<div class="editorial-loop-tabs" role="tablist" aria-label="시나리오 전환">
        <button type="button" class="editorial-loop-tab" role="tab" aria-selected="true" data-loop-tab="base">${escapeHtmlText(loop.modes[0])}</button>
        <button type="button" class="editorial-loop-tab" role="tab" aria-selected="false" data-loop-tab="alt">${escapeHtmlText(loop.modes[1])}</button>
      </div>`
    : '';

  const hasExternal = Boolean(loop.external);
  const externalHtml = loop.external
    ? `<div class="editorial-loop-external" data-loop-area="ext">
        <div class="editorial-loop-external-head">
          <span class="editorial-loop-external-title">
            <span class="editorial-loop-dot" aria-hidden="true"></span>
            <span class="editorial-loop-external-label">${escapeHtmlText(loop.external.label)}</span>
          </span>
          ${
            loop.external.status
              ? `<span class="editorial-loop-external-status">${renderDualLoopSpan(loop.external.status, loop.external.altStatus)}</span>`
              : ''
          }
        </div>
        ${loop.external.desc ? `<p class="editorial-loop-external-desc">${escapeHtmlText(loop.external.desc)}</p>` : ''}
      </div>
      <div class="editorial-loop-arrow is-external" data-loop-area="aext">
        <span class="editorial-loop-arrow-label">${renderDualLoopSpan(loop.external.arrow || '외부 유입', loop.external.altArrow)}</span>
        <svg class="editorial-loop-svg-external" width="14" height="22" viewBox="0 0 14 22" fill="none" aria-hidden="true">
          <path d="M7 2V18.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-dasharray="2.5 2.5"/>
          <path d="M2.8 14L7 19L11.2 14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>`
    : '';

  const areaConfig: ReadonlyArray<{
    nodeArea: string;
    arrowArea: string;
    desktopDir: 'right' | 'down' | 'left' | 'up';
    dashed?: boolean;
    isReturn?: boolean;
  }> = [
    { nodeArea: 'n1', arrowArea: 'a12', desktopDir: 'right' },
    { nodeArea: 'n2', arrowArea: 'a23', desktopDir: 'down' },
    { nodeArea: 'n3', arrowArea: 'a34', desktopDir: 'left' },
    { nodeArea: 'n4', arrowArea: 'a41', desktopDir: 'up', dashed: true, isReturn: true },
  ];

  const itemsHtml = loop.nodes
    .map((node, idx) => {
      const cfg = areaConfig[idx]!;
      const baseColor = resolveLogBarToneColor(node.tone);
      const altColor = resolveLogBarToneColor(node.altTone ?? node.tone);
      const tagHtml =
        node.tag || node.altTag
          ? `<span class="editorial-loop-tag">${renderDualLoopSpan(node.tag ?? '', node.altTag)}</span>`
          : '';
      const nodeHtml = `<div class="editorial-loop-node" data-loop-area="${cfg.nodeArea}" style="--loop-base-tone:${baseColor};--loop-alt-tone:${altColor}">
        <div class="editorial-loop-node-head">
          <span class="editorial-loop-node-title">${escapeHtmlText(node.title)}</span>
          ${tagHtml}
        </div>
        <p class="editorial-loop-node-desc">${renderDualLoopSpan(node.desc, node.altDesc)}</p>
      </div>`;

      const arrowLabelHtml =
        node.arrow || node.altArrow
          ? `<span class="editorial-loop-arrow-label">${renderDualLoopSpan(node.arrow ?? '', node.altArrow)}</span>`
          : '';
      const arrowHtml = `<div class="editorial-loop-arrow${cfg.isReturn ? ' is-return' : ''}" data-loop-area="${cfg.arrowArea}" style="--loop-base-tone:${cfg.isReturn ? 'var(--ink-muted)' : baseColor};--loop-alt-tone:${altColor}">
        ${arrowLabelHtml}
        ${renderLoopArrowSvg(cfg.desktopDir, Boolean(cfg.dashed))}
        ${renderLoopMobileArrowSvg(Boolean(cfg.isReturn))}
      </div>`;

      return `${nodeHtml}${arrowHtml}`;
    })
    .join('');

  const centerHtml =
    loop.center || loop.altCenter
      ? `<div class="editorial-loop-center" data-loop-area="center" aria-hidden="true">${renderDualLoopSpan(loop.center ?? '순환', loop.altCenter)}</div>`
      : '<div class="editorial-loop-center" data-loop-area="center" aria-hidden="true">순환</div>';

  const footerBits: string[] = [];
  if (spec.note || loop.altNote) {
    footerBits.push(
      `<span class="editorial-loop-summary">${renderDualLoopSpan(spec.note ?? '', loop.altNote)}</span>`,
    );
  }
  if (spec.source) {
    footerBits.push(`<span>출처: ${escapeHtmlText(spec.source)}</span>`);
  }
  const footerHtml =
    footerBits.length > 0
      ? `<div class="editorial-chart-source editorial-chart-footer">${footerBits.join('')}</div>`
      : '';

  return `<figure class="editorial-chart editorial-loop-chart" data-editorial-chart="loop" data-loop-mode="base"${hasModes ? ' data-loop-interactive="true"' : ''}>
    <figcaption class="editorial-chart-header">
      <div class="editorial-chart-title">${escapeHtmlText(spec.title || '순환 흐름도')}</div>
      ${tabsHtml}
    </figcaption>
    <div class="editorial-loop-grid"${hasExternal ? ' data-has-external="true"' : ''}>
      ${externalHtml}
      ${itemsHtml}
      ${centerHtml}
    </div>
    ${footerHtml}
  </figure>`;
}

function renderChartFallbackHtml(rawBody: string): string {
  return `<div class="editorial-chart-fallback" data-editorial-chart="fallback">
    <div class="editorial-chart-fallback-title">차트 블록 형식을 확인할 수 없어 원본 텍스트로 표시합니다</div>
    <pre><code>${escapeHtmlText(rawBody.trim())}</code></pre>
  </div>`;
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
    .replace(/-+$/, '');

  return cleaned || 'section';
}

export function renderSafeMarkdown(
  markdown: string,
  options?: RenderSafeMarkdownOptions,
): RenderedMarkdown {
  const toc: TocHeading[] = [];
  const claimedIds = new Set<string>();

  // Step 1: Extract fenced ```chart blocks BEFORE markdown parsing & strict sanitization
  // using an unpredictable per-call token so untrusted input cannot spoof trusted chart markup.
  const salt = makePerCallTokenSalt();
  const chartSlots = new Map<string, string>();
  let slotIndex = 0;

  const preprocessed = (markdown || '').replace(
    /^```chart[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gim,
    (_full, rawBody: string) => {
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
        : renderChartFallbackHtml(rawBody);
      chartSlots.set(token, attachChartIndexAttr(rendered, chartIndex));
      return `\n\n${token}\n\n`;
    },
  );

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
        inner.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ''),
      )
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
  if (options?.linkableCompanies && options.linkableCompanies.length > 0) {
    finalHtml = linkCompaniesInHtml(finalHtml, options.linkableCompanies);
  }

  // Step 5: Restore trusted server-rendered chart figures (replacer callback prevents $` / $$ substitution!)
  for (const [token, figureHtml] of chartSlots.entries()) {
    const pTokenRegex = new RegExp(`<p>\\s*${token}\\s*</p>`, 'g');
    finalHtml = finalHtml
      .replace(pTokenRegex, () => figureHtml)
      .replaceAll(token, () => figureHtml);
  }

  return { html: finalHtml, toc };
}
