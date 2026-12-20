/**
 * Server-side editorial company name auto-linker for article HTML.
 *
 * Converts mentions of verified `listed_stock` companies (e.g. 아마존, 알파벳,
 * 마이크로소프트, 메타, 삼성전기, 무라타, 야게오) inside safe rendered prose/tables
 * into internal links (`/companies/{market}/{ticker}`) while strictly avoiding:
 * - Unlisted `contextual_entity` names (which have no `/companies/...` page)
 * - Existing `<a>`, headings (`h1`-`h4`), `<code>`, `<pre>`, `<figure>` charts, `<svg>`
 * - Korean compound-word false positives (`메타버스`, `애플리케이션`, `알파벳순`, `모델`, `릴리즈`, `삼성 계열`)
 * - Case-insensitive acronym collisions (`ms`, `INTEL`, `CAT` inside `CATL`)
 */

import { escapeHtmlAttr } from './markdown-chart-types.js';

export interface LinkableCompany {
  id: string;
  market: 'US' | 'KR' | 'GLOBAL';
  ticker: string;
  tvSymbol: string;
  nameKo: string;
  nameEn?: string;
  aliases?: string[];
  /** Higher priority wins on identical alias collisions (article-tagged = 2, catalog = 1). */
  priority?: number;
}

const VALID_MARKETS = new Set(['US', 'KR', 'GLOBAL']);

/**
 * Terms that are too generic or conglomerate-wide to safely auto-link to a single stock.
 */
const BLOCKED_TERMS = new Set([
  '삼성', // Conglomerate name ("삼성 계열", "삼성 그룹"), not strictly 삼성전자
  '현대', // Ambiguous ("현대 사회", "현대차" vs "현대모비스" vs "HD현대중공업")
  '한화', // Conglomerate name
  '두산', // Conglomerate name
  '효성', // Conglomerate name
  '하나', // Common Korean numeral ("하나")
  '고려', // Common Korean noun ("고려 대상")
]);

/**
 * Short 2-3 character ASCII acronyms that should only link when the company
 * is explicitly tagged on the current article (priority >= 2) to prevent false positives.
 */
const PRIORITY_ONLY_SHORT_ASCII = new Set(['MS', 'TEL']);

/**
 * HTML elements whose descendants must never receive auto-injected company links.
 */
const SKIP_LINK_TAGS = new Set([
  'a',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'code',
  'pre',
  'script',
  'style',
  'svg',
  'figure',
  'figcaption',
  'button',
  'input',
  'textarea',
  'select',
  'option',
  'noscript',
  'template',
]);

const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/**
 * Valid contiguous Korean particle / copula / supply-chain suffix tails directly following
 * a company name with no space (e.g. `아마존은`, `삼성전기가`, `야게오나`, `무라타와`,
 * `애플에서도`, `엔비디아발`, `애플향`, `삼성전기측은`, `메타다`, `애플이다`).
 * Rejects compound nouns like `메타버스`, `애플리케이션`, `알파벳순`, `기아대책`, `메타인지`, `릴리즈`.
 */
const KOREAN_ATTACHED_TAIL_RE = new RegExp(
  '^(?:' +
    '(?:측|향|발|용)(?:은|는|이|가|을|를|의|에|에서|에게|도|만|와|과|로|으로|부터|까지|나|이나|보다|처럼|조차|마저|뿐|이다|다)?' +
    '|에서(?:는|도|만|부터|까지)?' +
    '|에게(?:는|도|만|서|서는|서도)?' +
    '|한테(?:는|도|만|서)?' +
    '|께서(?:는|도|만)?' +
    '|으로부터(?:는|도|만)?' +
    '|로부터(?:는|도|만)?' +
    '|으로(?:는|도|만|써|서|서는|서도|부터|까지)?' +
    '|로(?:는|도|만|써|서|서는|서도|부터|까지)?' +
    '|까지(?:는|도|만|의)?' +
    '|부터(?:는|도|만)?' +
    '|보다(?:는|도|만)?' +
    '|처럼(?:은|도|만)?' +
    '|만큼(?:은|도|만)?' +
    '|대로(?:는|도|만)?' +
    '|마저(?:도|는)?' +
    '|조차(?:도|는)?' +
    '|밖에(?:는)?' +
    '|뿐만|뿐이다|뿐' +
    '|만(?:은|의|이|을|에|에서|으로|으로도|로|로도|도|큼|이라도)?' +
    '|에(?:는|도|만|서|서는|서도|서만|게|게는|게도|다|다가|의)?' +
    '|와(?:는|도|의|만)?' +
    '|과(?:는|도|의|만)?' +
    '|이랑|랑|하고' +
    '|이나마|나마|이라도|라도|이든지|든지|이든가|든가|이나|나' +
    '|이야말로|야말로|이야|야|치고|마냥|커녕' +
    '|은|는|이|가|을|를|의|도|께' +
    '|이다|이라|이란|이라는|이라면|이라고|이라며|이라서|이고|이며|이지만|이었다|이었|이에요|입니다' +
    '|다|라|란|라는|라면|라고|라며|라서|고|며|지만|였다|였|예요|에요' +
  ')$',
);

const LEFT_WORD_CHAR_RE = /[A-Za-z0-9_가-힣]/;
const ASCII_WORD_CHAR_RE = /[A-Za-z0-9_]/;
const HANGUL_CHAR_RE = /[가-힣]/;
const PURE_ASCII_TERM_RE = /^[A-Za-z0-9 .&+-]+$/;
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const LONE_SURROGATE_GLOBAL_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildCompanyProfileHref(
  market: 'US' | 'KR' | 'GLOBAL',
  ticker: string,
): string {
  const normalizedMarket = typeof market === 'string' ? market.trim().toUpperCase() : '';
  const safeMarket = VALID_MARKETS.has(normalizedMarket) ? normalizedMarket.toLowerCase() : 'global';
  const safeTicker =
    typeof ticker === 'string' ? ticker.trim().replace(LONE_SURROGATE_GLOBAL_RE, '') : '';
  return `/companies/${safeMarket}/${encodeURIComponent(safeTicker)}`;
}

export function parseCompanyAliasesJson(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  }
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  } catch {
    return [];
  }
}

interface CompiledTerm {
  term: string;
  key: string;
  caseSensitive: boolean;
  isPrimary: boolean;
  nameKo: string;
  tvSymbol: string;
  href: string;
  priority: number;
}

interface CompiledMatcher {
  regex: RegExp;
  exactMap: Map<string, CompiledTerm>;
  lowerMap: Map<string, CompiledTerm>;
}

function shouldAcceptTerm(term: string, isPrimaryName: boolean, priority: number): boolean {
  const trimmed = term.trim();
  if (trimmed.length < 2) return false;
  if (BLOCKED_TERMS.has(trimmed)) return false;

  const isPureAscii = PURE_ASCII_TERM_RE.test(trimmed);
  if (isPureAscii) {
    // Reject overly short generic ASCII tokens unless explicitly tagged as priority
    const upper = trimmed.toUpperCase();
    if (PRIORITY_ONLY_SHORT_ASCII.has(upper) && priority < 2) {
      return false;
    }
    if (trimmed.length < 3 && !isPrimaryName && priority < 2) {
      return false;
    }
  }

  return true;
}

function isCaseSensitiveTerm(term: string): boolean {
  if (!PURE_ASCII_TERM_RE.test(term)) return false;
  // Short uppercase acronyms (<= 4 chars, e.g. TSMC, AWS, AMD, BYD, CATL, ASML, MS, TEL)
  // must match exact case so units like `ms` never collide.
  if (term.length <= 4 && term === term.toUpperCase()) {
    return true;
  }
  return false;
}

function compileCompanyMatcher(companies: readonly LinkableCompany[]): CompiledMatcher | null {
  const byTermKey = new Map<string, CompiledTerm>();

  for (const company of companies) {
    if (!company || !VALID_MARKETS.has(company.market)) continue;
    const ticker = typeof company.ticker === 'string' ? company.ticker.trim() : '';
    const tvSymbol = typeof company.tvSymbol === 'string' ? company.tvSymbol.trim() : '';
    const nameKo = typeof company.nameKo === 'string' ? company.nameKo.trim() : '';
    if (
      !ticker ||
      ticker === '.' ||
      ticker === '..' ||
      /[\p{Cc}\s/\\]/u.test(ticker) ||
      LONE_SURROGATE_RE.test(ticker) ||
      !tvSymbol ||
      !nameKo
    ) {
      continue;
    }

    const href = buildCompanyProfileHref(company.market, ticker);
    const priority =
      typeof company.priority === 'number' && Number.isFinite(company.priority)
        ? company.priority
        : 1;

    const rawCandidates: Array<{ term: string; isPrimary: boolean }> = [
      { term: nameKo, isPrimary: true },
    ];

    const nameEn = typeof company.nameEn === 'string' ? company.nameEn.trim() : '';
    if (nameEn.length >= 3) {
      rawCandidates.push({ term: nameEn, isPrimary: false });
    }

    if (Array.isArray(company.aliases)) {
      for (const alias of company.aliases) {
        if (typeof alias !== 'string') continue;
        const cleaned = alias.trim();
        if (cleaned) {
          rawCandidates.push({ term: cleaned, isPrimary: false });
        }
      }
    }

    for (const candidate of rawCandidates) {
      const term = candidate.term;
      if (!shouldAcceptTerm(term, candidate.isPrimary, priority)) continue;

      const caseSensitive = isCaseSensitiveTerm(term);
      const key = caseSensitive ? `CS:${term}` : `CI:${term.toLowerCase()}`;
      const existing = byTermKey.get(key);
      if (
        !existing ||
        priority > existing.priority ||
        (priority === existing.priority && candidate.isPrimary && !existing.isPrimary)
      ) {
        byTermKey.set(key, {
          term,
          key,
          caseSensitive,
          isPrimary: candidate.isPrimary,
          nameKo,
          tvSymbol,
          href,
          priority,
        });
      }
    }
  }

  if (byTermKey.size === 0) return null;

  // Longest term first guarantees greedy longest-match precedence (e.g. `무라타 제작소` > `무라타`)
  const terms = Array.from(byTermKey.values()).sort((a, b) => {
    if (b.term.length !== a.term.length) return b.term.length - a.term.length;
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.key.localeCompare(b.key);
  });

  const exactMap = new Map<string, CompiledTerm>();
  const lowerMap = new Map<string, CompiledTerm>();
  const uniqueRegexLiterals: string[] = [];
  const seenLower = new Set<string>();

  for (const item of terms) {
    if (item.caseSensitive) {
      exactMap.set(item.term, item);
    } else {
      lowerMap.set(item.term.toLowerCase(), item);
    }
    const dedupKey = item.term.toLowerCase();
    if (!seenLower.has(dedupKey)) {
      seenLower.add(dedupKey);
      uniqueRegexLiterals.push(escapeRegExp(item.term));
    }
  }

  const regex = new RegExp(`(?:${uniqueRegexLiterals.join('|')})`, 'gi');
  return { regex, exactMap, lowerMap };
}

function hasValidBoundaries(text: string, start: number, end: number, matched: string): boolean {
  // Left boundary: must not be glued to a preceding Hangul or ASCII word character
  if (start > 0) {
    const prev = text[start - 1] ?? '';
    if (LEFT_WORD_CHAR_RE.test(prev)) {
      return false;
    }
  }

  if (end >= text.length) return true;

  const next = text[end] ?? '';
  const lastMatchedChar = matched[matched.length - 1] ?? '';

  // Never match mid-ASCII-word (e.g. `CAT` inside `CATL`, `Apple` inside `AppleCare`)
  if (ASCII_WORD_CHAR_RE.test(next)) {
    return false;
  }

  // If followed immediately by Hangul, verify the entire contiguous Hangul tail
  // is a valid Korean particle / copula / supply-chain suffix
  if (HANGUL_CHAR_RE.test(next)) {
    let tailEnd = end;
    while (tailEnd < text.length && HANGUL_CHAR_RE.test(text[tailEnd] ?? '')) {
      tailEnd += 1;
    }
    // If Hangul tail is immediately glued to ASCII letters/digits (rare malformed token), reject
    if (tailEnd < text.length && ASCII_WORD_CHAR_RE.test(text[tailEnd] ?? '')) {
      return false;
    }
    const tail = text.slice(end, tailEnd);
    if (!KOREAN_ATTACHED_TAIL_RE.test(tail)) {
      return false;
    }
  }

  // Additional guard: if a Hangul term is followed by non-Hangul, it's already valid punctuation/space.
  void lastMatchedChar;
  return true;
}

function linkPlainTextChunk(text: string, matcher: CompiledMatcher): string {
  if (!text) return text;
  matcher.regex.lastIndex = 0;

  let result = '';
  let cursor = 0;
  let m: RegExpExecArray | null;

  while ((m = matcher.regex.exec(text)) !== null) {
    const matched = m[0];
    const start = m.index;
    const end = start + matched.length;

    const compiled = matcher.exactMap.get(matched) ?? matcher.lowerMap.get(matched.toLowerCase());
    if (!compiled || (compiled.caseSensitive && matched !== compiled.term)) {
      matcher.regex.lastIndex = start + 1;
      continue;
    }
    if (!hasValidBoundaries(text, start, end, matched)) {
      matcher.regex.lastIndex = start + 1;
      continue;
    }

    if (start > cursor) {
      result += text.slice(cursor, start);
    }

    const title = `${compiled.nameKo} (${compiled.tvSymbol}) 기업 소개 보기`;
    result +=
      `<a href="${escapeHtmlAttr(compiled.href)}"` +
      ` class="company-inline-link"` +
      ` data-company-inline-link="${escapeHtmlAttr(compiled.tvSymbol)}"` +
      ` title="${escapeHtmlAttr(title)}"` +
      ` draggable="false">${matched}</a>`;

    cursor = end;
  }

  if (cursor === 0) return text;
  if (cursor < text.length) {
    result += text.slice(cursor);
  }
  return result;
}

/**
 * Splits a text node around HTML entities (`&amp;`, `&#39;`, etc.) so entity tokens
 * are never matched or split, while preserving full text context for boundary checks.
 */
function linkTextNodePreservingEntities(text: string, matcher: CompiledMatcher): string {
  if (!text.includes('&')) {
    return linkPlainTextChunk(text, matcher);
  }
  return text.replace(/([^&]+)|(&(?:#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);|&)/gi, (part, plain?: string) => {
    if (plain !== undefined) {
      return linkPlainTextChunk(plain, matcher);
    }
    return part;
  });
}

/**
 * Injects internal `/companies/{market}/{ticker}` links for mentioned listed companies
 * into sanitized editorial HTML while skipping links, headings, code blocks, and charts.
 */
export function linkCompaniesInHtml(
  html: string,
  companies: readonly LinkableCompany[],
): string {
  if (typeof html !== 'string') return '';
  if (!html || !Array.isArray(companies) || companies.length === 0) return html;
  const matcher = compileCompanyMatcher(companies);
  if (!matcher) return html;

  const tokenRe =
    /(<\/?([a-zA-Z][a-zA-Z0-9-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>|<!--[\s\S]*?(?:-->|$))|([^<]+|<)/g;
  let output = '';
  let skipDepth = 0;

  let token: RegExpExecArray | null;
  while ((token = tokenRe.exec(html)) !== null) {
    const tagToken = token[1];
    const tagNameRaw = token[2];
    const textChunk = token[3];

    if (tagToken !== undefined) {
      output += tagToken;
      if (tagNameRaw) {
        const tag = tagNameRaw.toLowerCase();
        if (SKIP_LINK_TAGS.has(tag) && !VOID_HTML_TAGS.has(tag)) {
          const isClosing = tagToken.startsWith('</');
          // In HTML5, `/>` only self-closes foreign elements like <svg/>; non-void HTML tags like <a/> stay open
          const isSelfClosing = tag === 'svg' && tagToken.endsWith('/>');
          if (isClosing) {
            skipDepth = Math.max(0, skipDepth - 1);
          } else if (!isSelfClosing) {
            skipDepth += 1;
          }
        }
      }
      continue;
    }

    if (textChunk !== undefined) {
      output +=
        skipDepth > 0 ? textChunk : linkTextNodePreservingEntities(textChunk, matcher);
    }
  }

  return output;
}
