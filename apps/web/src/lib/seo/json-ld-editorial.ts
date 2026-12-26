import {
  buildOrganizationNode, normalizeJsonLdDate, normalizeOrigin, resolveArticleImageUrl,
  resolveSafeExternalUrl, sanitizeJsonLdStringList, sanitizeJsonLdText, stripUrlFragment,
  toAbsoluteUrl,
} from './json-ld-utils.js';

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface FaqJsonLdItem {
  question: string;
  answer: string;
}

export interface ArticleJsonLdParams {
  siteOrigin: string;
  articleUrl: string;
  headline: string;
  description: string;
  datePublished?: string;
  dateModified?: string;
  brandName: string;
  imageUrl?: string;
  articleSection?: string;
  wordCount?: number;
  sourceUrl?: string;
  sourceName?: string;
  keywords?: readonly string[];
  aboutNames?: readonly string[];
  breadcrumbs: readonly BreadcrumbItem[];
}

export interface ToolsFaqKeywordInput {
  articleSection?: string;
  briefingTitle: string;
  briefingSummary?: string;
  primaryToolTitle?: string;
  secondaryToolTitle?: string;
  hubKeywords?: readonly string[];
  scenarioLabels?: readonly string[];
  aboutNames?: readonly string[];
}

export function buildBreadcrumbListNode(
  siteOrigin: string,
  items: readonly BreadcrumbItem[],
): Record<string, unknown> {
  const origin = normalizeOrigin(siteOrigin);
  const safeItems: readonly BreadcrumbItem[] = Array.isArray(items)
    ? items.filter((item): item is BreadcrumbItem => Boolean(item))
    : [];
  return {
    '@type': 'BreadcrumbList',
    itemListElement: safeItems.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: typeof item.name === 'string' ? item.name : '',
      item: stripUrlFragment(toAbsoluteUrl(origin, item.path)),
    })),
  };
}

export function buildFaqPageNode(faqs: readonly FaqJsonLdItem[]): Record<string, unknown> {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  };
}

export function buildArticleJsonLd(params: ArticleJsonLdParams): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const aboutUrl = `${origin}/about`;
  const resolvedArticleUrl = stripUrlFragment(toAbsoluteUrl(origin, params.articleUrl));
  const resolvedImageUrl = resolveArticleImageUrl(origin, params.imageUrl);
  const isInternalOg = resolvedImageUrl.startsWith(`${origin}/og/`);
  const safeDatePublished = normalizeJsonLdDate(params.datePublished);
  const safeDateModified = normalizeJsonLdDate(params.dateModified);
  const safeSourceUrl = resolveSafeExternalUrl(params.sourceUrl);
  const safeSourceName = sanitizeJsonLdText(params.sourceName, 200);
  const safeKeywords = sanitizeJsonLdStringList(params.keywords, 12, 80);
  const safeAboutNames = sanitizeJsonLdStringList(params.aboutNames, 10, 80);
  const safeBreadcrumbs: readonly BreadcrumbItem[] = Array.isArray(params.breadcrumbs)
    ? params.breadcrumbs.filter((item): item is BreadcrumbItem => Boolean(item))
    : [];

  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: params.headline,
    description: params.description,
    ...(safeDatePublished ? { datePublished: safeDatePublished } : {}),
    ...(safeDateModified ? { dateModified: safeDateModified } : {}),
    inLanguage: 'ko-KR',
    isAccessibleForFree: true,
    publishingPrinciples: aboutUrl,
    correctionsPolicy: aboutUrl,
    author: { '@type': 'Organization', name: params.brandName, url: aboutUrl },
    publisher: buildOrganizationNode({ origin, brandName: params.brandName }),
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': resolvedArticleUrl,
      ...(safeBreadcrumbs.length >= 2 ? { breadcrumb: buildBreadcrumbListNode(origin, safeBreadcrumbs) } : {}),
    },
    image: { '@type': 'ImageObject', url: resolvedImageUrl, ...(isInternalOg ? { width: 1200, height: 630 } : {}) },
    ...(params.articleSection ? { articleSection: params.articleSection } : {}),
    ...(safeKeywords.length > 0 ? { keywords: safeKeywords.join(', ') } : {}),
    ...(safeAboutNames.length > 0 ? { about: safeAboutNames.map((name) => ({ '@type': 'Thing', name })) } : {}),
    ...(typeof params.wordCount === 'number' && Number.isFinite(params.wordCount) && params.wordCount > 0
      ? { wordCount: Math.round(params.wordCount) }
      : {}),
    ...(safeSourceUrl
      ? { citation: { '@type': 'CreativeWork', name: safeSourceName || safeSourceUrl, url: safeSourceUrl } }
      : {}),
  };
}

const FAQ_MIN_ANSWER_CHARS = 40;
const FAQ_MAX_ANSWER_CHARS = 360;
const FAQ_MAX_ITEMS = 5;
const FAQ_LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const FAQ_TABLE_SEP_RE = /^\|?[\s:-]+\|[\s|:-]*$/;
const ASCII_KW_RE = /^[A-Za-z0-9+&.%-]+$/;
const PURE_NUM_KW_RE = /^[\d,.\s]+(?:만\s*원?|억\s*원?|원|일|년|개월|계좌|%|배)?$/;

const TOOLS_FAQ_DOMAIN_TERMS: readonly string[] = [
  '해외주식 양도소득세', '미국주식 양도세', '양도소득세', '양도세', '손익통산', '배우자 증여', '이월과세',
  '부양가족', '연말정산', '인적공제', '선입선출', '이동평균', '홈택스', 'T+1',
  '연금저축펀드', '연금저축', '개인형 IRP', 'IRP', '중개형 ISA', '생산적금융 ISA', '청년형 ISA', 'ISA 만기', 'ISA',
  '절세계좌', '세액공제', '과세이연', '외국납부세액공제', '외국납부세액', '퇴직소득세', '국민연금',
  '배당소득세', '금융소득종합과세', '보수외 건보료', '건강보험료', '건보료', '피부양자', '고배당 분리과세', '미국 배당',
  '국내상장 미국 ETF', '미국 ETF', '실부담비용률', '실부담비용', 'S&P500', '나스닥100', '미국배당다우존스', 'SCHD',
];

function stripEditorialMarkdownForFaq(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(FAQ_LONE_SURROGATE_RE, '')
    .replace(/[\p{Cc}]+/gu, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(
      /==\*\*([\s\S]*?)\*\*==|\*\*([\s\S]*?)\*\*|__([\s\S]*?)__|==([\s\S]*?)==|~~([\s\S]*?)~~|`([^`]+)`/g,
      (_m, a?: string, b?: string, c?: string, d?: string, e?: string, f?: string) => a ?? b ?? c ?? d ?? e ?? f ?? '',
    )
    .replace(/(^|\s)_([^_\s][^_]*?)_(?=\s|$|[.,!?;:)\]])/g, '$1$2')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/\*\*|==|~~|`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isEditorialQuestionHeading(heading: string): boolean {
  if (heading.length < 6) return false;
  if (/[?？]$/.test(heading) || /(?:가요|나요|까요|을까|일까|인지)$/.test(heading)) return true;
  if (heading.endsWith('까')) {
    const prev = heading.charCodeAt(heading.length - 2);
    if (prev >= 0xac00 && prev <= 0xd7a3 && (prev - 0xac00) % 28 === 8) return true;
  }
  return false;
}

function clipFaqAnswerCleanly(text: string, maxChars = FAQ_MAX_ANSWER_CHARS): string {
  if (text.length <= maxChars) return text;
  let slice = text.slice(0, maxChars);
  const lastCode = slice.charCodeAt(slice.length - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) slice = slice.slice(0, -1);
  for (let i = slice.length - 1; i >= Math.floor(maxChars * 0.55); i -= 1) {
    const ch = slice[i];
    if (ch === '.' || ch === '?' || ch === '!') {
      const next = text[i + 1];
      if (ch === '.' && next && /\d/.test(next)) continue;
      if (!next || /\s/.test(next)) return slice.slice(0, i + 1).trim();
    }
  }
  const lastSpace = slice.lastIndexOf(' ');
  return (lastSpace >= Math.floor(maxChars * 0.65) ? slice.slice(0, lastSpace) : slice).trim();
}

/**
 * Extracts verified visible Q&A pairs strictly from question-form H2/H3 markdown headings
 * and the clean plain-text prose immediately following each heading (min 40 chars, max 5 items).
 */
export function extractEditorialFaqItemsFromMarkdown(bodyMarkdown: string): FaqJsonLdItem[] {
  if (typeof bodyMarkdown !== 'string' || !bodyMarkdown.trim()) return [];
  const lines = bodyMarkdown.split(/\r?\n/);
  const headings: Array<{ lineIdx: number; level: number; rawTitle: string }> = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i]!.trim();
    if (/^(?:```|~~~)/.test(trimmed)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const match = trimmed.match(/^(#{1,6})\s+(.+?)(?:\s+#+\s*)?$/);
    if (match) headings.push({ lineIdx: i, level: match[1]!.length, rawTitle: match[2]! });
  }

  const items: FaqJsonLdItem[] = [];
  const seenQuestions = new Set<string>();
  for (let hIdx = 0; hIdx < headings.length; hIdx += 1) {
    const current = headings[hIdx]!;
    if (current.level !== 2 && current.level !== 3) continue;
    const question = sanitizeJsonLdText(stripEditorialMarkdownForFaq(current.rawTitle), 200);
    if (!question || !isEditorialQuestionHeading(question)) continue;
    const qKey = question.toLowerCase();
    if (seenQuestions.has(qKey)) continue;

    const endLineIdx = headings[hIdx + 1]?.lineIdx ?? lines.length;
    const paragraphs: string[] = [];
    let collectedChars = 0;
    let buf: string[] = [];
    let sectionFence = false;
    let inTable = false;
    const flush = () => {
      if (buf.length === 0) return;
      const cleaned = stripEditorialMarkdownForFaq(buf.join(' '));
      buf = [];
      if (!cleaned) return;
      paragraphs.push(cleaned);
      collectedChars += cleaned.length + (paragraphs.length > 1 ? 1 : 0);
    };

    for (let i = current.lineIdx + 1; i < endLineIdx; i += 1) {
      const trimmed = lines[i]!.trim();
      if (/^(?:```|~~~)/.test(trimmed)) {
        flush(); sectionFence = !sectionFence; inTable = false;
        if (sectionFence && collectedChars >= FAQ_MIN_ANSWER_CHARS) break;
        continue;
      }
      if (sectionFence) continue;
      if (!trimmed) {
        flush(); inTable = false;
        if (collectedChars >= FAQ_MAX_ANSWER_CHARS) break;
        continue;
      }
      const nextTrimmed = i + 1 < endLineIdx ? lines[i + 1]!.trim() : '';
      const isTable =
        FAQ_TABLE_SEP_RE.test(trimmed) || trimmed.startsWith('|') ||
        (inTable && trimmed.includes('|')) || (trimmed.includes('|') && FAQ_TABLE_SEP_RE.test(nextTrimmed));
      if (isTable) {
        flush(); inTable = true;
        if (collectedChars >= FAQ_MIN_ANSWER_CHARS) break;
        continue;
      }
      inTable = false;
      if (/^(?:[-*_]\s*){3,}$/.test(trimmed) || /^!\[[^\]]*\]\([^)]*\)$/.test(trimmed)) { flush(); continue; }
      const proseLine = trimmed.replace(/^(?:>\s*)+/, '').replace(/^(?:[-*+]|\d+[.)])\s+/, '').trim();
      if (proseLine) buf.push(proseLine);
    }
    flush();

    const answer = sanitizeJsonLdText(clipFaqAnswerCleanly(paragraphs.join(' ')), FAQ_MAX_ANSWER_CHARS);
    if (!answer || answer.length < FAQ_MIN_ANSWER_CHARS) continue;
    seenQuestions.add(qKey);
    items.push({ question, answer });
    if (items.length >= FAQ_MAX_ITEMS) break;
  }
  return items;
}

export function buildFaqPageJsonLd(
  faqs: readonly FaqJsonLdItem[],
  minItems = 2,
): Record<string, unknown> | null {
  if (!Array.isArray(faqs)) return null;
  const threshold = Number.isFinite(minItems) ? Math.max(1, Math.floor(minItems)) : 2;
  const seen = new Set<string>();
  const validFaqs: FaqJsonLdItem[] = [];
  for (const faq of faqs) {
    if (!faq) continue;
    const question = sanitizeJsonLdText(faq.question, 200);
    const answer = sanitizeJsonLdText(faq.answer, 500);
    if (!question || !answer || seen.has(question.toLowerCase())) continue;
    seen.add(question.toLowerCase());
    validFaqs.push({ question, answer });
    if (validFaqs.length >= FAQ_MAX_ITEMS) break;
  }
  if (validFaqs.length < threshold) return null;
  return { '@context': 'https://schema.org', ...buildFaqPageNode(validFaqs) };
}

function matchesDomainKeywordInText(haystackLower: string, term: string): boolean {
  if (!haystackLower || !term) return false;
  const lower = term.toLowerCase();
  return ASCII_KW_RE.test(term)
    ? new RegExp(`(?<![A-Za-z0-9])${lower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`).test(haystackLower)
    : haystackLower.includes(lower);
}

/**
 * Builds deduplicated, domain-rich `Article.keywords` (<= 12 items) for Engine A `tools_faq`
 * briefings using matched calculator title, scenario labels, and clean tax/account terms.
 */
export function buildToolsFaqArticleKeywords(input: ToolsFaqKeywordInput): string[] {
  const titleLower = (typeof input?.briefingTitle === 'string' ? input.briefingTitle : '').toLowerCase();
  const summaryLower = (typeof input?.briefingSummary === 'string' ? input.briefingSummary : '').toLowerCase();
  const candidates = sanitizeJsonLdStringList(
    [...TOOLS_FAQ_DOMAIN_TERMS, ...(input?.hubKeywords ?? [])].filter(
      (term) => typeof term === 'string' && !PURE_NUM_KW_RE.test(term.trim()),
    ),
    80,
    40,
  );
  return sanitizeJsonLdStringList(
    [
      input?.primaryToolTitle ?? '',
      ...(input?.scenarioLabels ?? []),
      ...candidates.filter((t) => matchesDomainKeywordInText(titleLower, t)),
      ...candidates.filter((t) => matchesDomainKeywordInText(summaryLower, t)),
      input?.secondaryToolTitle ?? '',
      ...(input?.aboutNames ?? []),
      input?.articleSection ?? '',
    ],
    12,
    80,
  );
}
