import type { CheckpointItem } from '@second-order/shared/client';
import { stripEditorialMarkdown } from '../share/briefing-card-canvas.js';

export type NaverLinkTarget =
  | 'article'
  | 'us-stock-tax'
  | 'tax-saving-accounts'
  | 'dividend-tax'
  | 'us-etf-real-cost'
  | 'productive-isa'
  | 'dependent-1m-check'
  | 'scenarios';

export interface NaverEntryInput {
  slug: string;
  title: string;
  summary?: string;
  bodyMarkdown?: string;
  sourceName?: string;
  surfaceNews?: string;
  hiddenMechanism?: string;
  secondOrderImpact?: string;
  baseScenario?: string;
  counterScenario?: string;
  checkpoints?: readonly CheckpointItem[];
  siteOrigin?: string;
  linkTarget?: NaverLinkTarget;
}

export interface NaverEntryKit {
  naverTitle: string;
  bodyText: string;
  tags: string[];
  linkUrl: string;
  linkTarget: NaverLinkTarget;
  suggestedLinkTarget: NaverLinkTarget;
  proseCharCount: number;
  paragraphCount: number;
  urlCount: number;
  hasRawMarkdown: boolean;
  lengthStatus: 'too_short' | 'ideal' | 'too_long';
}

const TARGET_URL_PATHS: Record<Exclude<NaverLinkTarget, 'article'>, { path: string; label: string }> =
  {
    'us-stock-tax': {
      path: '/tools/us-stock-tax',
      label: '해외주식 양도소득세 계산기',
    },
    'tax-saving-accounts': {
      path: '/tools/tax-saving-accounts',
      label: '연금저축 ISA 비교 계산기',
    },
    'dividend-tax': {
      path: '/tools/dividend-tax',
      label: '배당소득세 건보료 계산기',
    },
    'us-etf-real-cost': {
      path: '/tools/us-etf-real-cost',
      label: '국내상장 미국 ETF 실부담비용 비교기',
    },
    'productive-isa': {
      path: '/tools/productive-isa',
      label: '2027 생산적금융 ISA 비교기',
    },
    'dependent-1m-check': {
      path: '/tools/dependent-1m-check',
      label: '연말정산 부양가족 100만 판정기',
    },
    scenarios: {
      path: '/tools/scenarios',
      label: '상황별 투자 세금 계산 시나리오',
    },
  };

const CLEAN_TAG_STOPWORDS = new Set([
  '하는',
  '있는',
  '없는',
  '되는',
  '까지',
  '에서',
  '으로',
  '보다',
  '기준',
  '비교',
  '정리',
  '이유',
  '차이',
  '얼마',
  '어디',
  '누가',
  '먼저',
  '벌까',
  '지킬까',
  '버틸까',
  '시간',
  '마감',
  '핵심',
  '부분',
  '변수',
]);

function normalizeOrigin(raw?: string): string {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(trimmed)) return trimmed;
  return 'https://roundfolio.net';
}

function cleanPlainSentence(raw: string): string {
  return stripEditorialMarkdown(raw)
    .replace(/\s+/g, ' ')
    .trim();
}

function ensureSentenceEnding(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (/[.!?]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

function extractHighlightsAndHeadings(bodyMarkdown: string): {
  headings: string[];
  highlights: string[];
  firstCleanParagraph: string;
} {
  const headings: string[] = [];
  const highlights: string[] = [];
  let firstCleanParagraph = '';

  const noCharts = bodyMarkdown.replace(/```[\s\S]*?```/g, '\n');
  const lines = noCharts.split(/\r\n?|\n/);

  for (const match of noCharts.matchAll(/==\*\*([^*\r\n]+?)\*\*==/g)) {
    const cleaned = cleanPlainSentence(match[1] ?? '');
    if (cleaned.length >= 16) highlights.push(cleaned);
  }

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const hMatch = trimmed.match(/^#{2,3}\s+(.+)$/);
    if (hMatch) {
      const cleanHeading = cleanPlainSentence(hMatch[1] ?? '');
      if (cleanHeading) headings.push(cleanHeading);
      continue;
    }
    if (trimmed.startsWith('|') || /^[-*+]\s/.test(trimmed)) continue;
    if (!firstCleanParagraph) {
      const cleanPara = cleanPlainSentence(trimmed);
      if (cleanPara.length >= 40) {
        firstCleanParagraph = cleanPara;
      }
    }
  }

  return { headings, highlights, firstCleanParagraph };
}

export function detectSuggestedNaverLinkTarget(
  title: string,
  summary: string,
  bodyMarkdown: string,
): NaverLinkTarget {
  const haystack = `${title} ${summary} ${bodyMarkdown.slice(0, 1200)}`.toLowerCase();
  if (
    haystack.includes('부양가족 100') ||
    (haystack.includes('부양가족') &&
      (haystack.includes('연말정산') ||
        haystack.includes('인적공제') ||
        haystack.includes('해외주식') ||
        haystack.includes('미국주식')))
  ) {
    return 'dependent-1m-check';
  }
  if (
    haystack.includes('생산적금융') ||
    (haystack.includes('청년형') && haystack.includes('isa'))
  ) {
    return 'productive-isa';
  }
  if (
    haystack.includes('실부담비용') ||
    (haystack.includes('총보수') && haystack.includes('etf'))
  ) {
    return 'us-etf-real-cost';
  }
  if (
    haystack.includes('금융소득종합과세') ||
    (haystack.includes('배당') && (haystack.includes('건보료') || haystack.includes('건강보험료')))
  ) {
    return 'dividend-tax';
  }
  if (
    haystack.includes('irp') ||
    haystack.includes('연금저축') ||
    (haystack.includes('isa') && haystack.includes('세액공제'))
  ) {
    return 'tax-saving-accounts';
  }
  if (
    haystack.includes('양도소득세') ||
    haystack.includes('양도세') ||
    haystack.includes('손익통산')
  ) {
    return 'us-stock-tax';
  }
  if (
    haystack.includes('계산 시나리오') ||
    (haystack.includes('시나리오') && haystack.includes('세금'))
  ) {
    return 'scenarios';
  }
  return 'article';
}

export function buildNonDuplicateNaverTitle(rawTitle: string): string {
  const clean = cleanPlainSentence(rawTitle)
    .replace(/[—–·•:'‘’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '핵심 숫자와 체크포인트 메모';

  // Shift phrasing cleanly so Naver blog entry never duplicates Round's exact canonical <title>
  if (clean.endsWith('?')) {
    return `${clean.slice(0, -1).trim()} 핵심 숫자 체크`;
  }
  if (clean.length <= 36) {
    return `${clean} 핵심 포인트 메모`;
  }
  return `${clean} 한눈에 보기`;
}

export function extractNaverTags(
  title: string,
  headings: readonly string[],
  linkTarget: NaverLinkTarget,
): string[] {
  const seedText = `${title} ${headings.join(' ')}`;
  const rawTokens = seedText.match(/[A-Za-z0-9가-힣]{2,14}/g) ?? [];
  const tags: string[] = [];
  const seen = new Set<string>();

  const pushTag = (raw: string) => {
    const cleaned = raw.replace(/[^A-Za-z0-9가-힣]/g, '');
    if (cleaned.length < 2 || cleaned.length > 14) return;
    if (/^\d+$/.test(cleaned)) return;
    if (CLEAN_TAG_STOPWORDS.has(cleaned)) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    tags.push(cleaned);
  };

  for (const tok of rawTokens) {
    pushTag(tok);
    if (tags.length >= 6) break;
  }

  if (linkTarget === 'us-stock-tax') pushTag('해외주식양도세');
  else if (linkTarget === 'tax-saving-accounts') pushTag('연금저축ISA');
  else if (linkTarget === 'dividend-tax') pushTag('배당소득세');
  else if (linkTarget === 'us-etf-real-cost') pushTag('미국ETF실부담비용');
  else if (linkTarget === 'productive-isa') pushTag('생산적금융ISA');
  else if (linkTarget === 'dependent-1m-check') pushTag('부양가족100만원');
  else if (linkTarget === 'scenarios') pushTag('주식절세시나리오');

  pushTag('라운드리서치');
  return tags.slice(0, 7);
}

function buildTargetUrl(siteOrigin: string | undefined, slug: string, linkTarget: NaverLinkTarget): string {
  const origin = normalizeOrigin(siteOrigin);
  if (linkTarget !== 'article') {
    return `${origin}${TARGET_URL_PATHS[linkTarget].path}`;
  }
  const safeSlug = encodeURIComponent((slug ?? '').trim());
  return safeSlug ? `${origin}/briefings/${safeSlug}` : `${origin}/research`;
}

function clipAtSentenceBoundary(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const slice = text.slice(0, maxChars);
  const lastPeriod = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('다.'));
  if (lastPeriod >= Math.floor(maxChars * 0.6)) {
    const cut = slice.charAt(lastPeriod) === '다' ? lastPeriod + 2 : lastPeriod + 1;
    return slice.slice(0, cut).trim();
  }
  return `${slice.trim()}...`;
}

/**
 * Generates a non-duplicate 3-paragraph (target ~600-850 chars) Naver Blog entry draft
 * plus a single canonical bottom link and clean tags, adhering strictly to
 * `docs/intent/round-identity-realignment.md` (no verbatim copy-paste, no link spam).
 */
export function buildNaverEntryKit(input: NaverEntryInput): NaverEntryKit {
  const title = cleanPlainSentence(input.title || '');
  const summary = cleanPlainSentence(input.summary || '');
  const bodyMarkdown = typeof input.bodyMarkdown === 'string' ? input.bodyMarkdown : '';
  const sourceName = cleanPlainSentence(input.sourceName || '');
  const surfaceNews = cleanPlainSentence(input.surfaceNews || '');
  const hiddenMechanism = cleanPlainSentence(input.hiddenMechanism || '');
  const secondOrderImpact = cleanPlainSentence(input.secondOrderImpact || '');
  const baseScenario = cleanPlainSentence(input.baseScenario || '');
  const counterScenario = cleanPlainSentence(input.counterScenario || '');
  const checkpoints = Array.isArray(input.checkpoints) ? input.checkpoints : [];

  const { headings, highlights, firstCleanParagraph } = extractHighlightsAndHeadings(bodyMarkdown);
  const suggestedLinkTarget = detectSuggestedNaverLinkTarget(title, summary, bodyMarkdown);
  const linkTarget = input.linkTarget ?? 'article';
  const linkUrl = buildTargetUrl(input.siteOrigin, input.slug, linkTarget);

  // Paragraph 1: Core event & context (distinct synthesis from summary/surface/mechanism)
  const p1Parts: string[] = [];
  if (surfaceNews) {
    p1Parts.push(ensureSentenceEnding(surfaceNews));
  } else if (summary) {
    p1Parts.push(ensureSentenceEnding(summary));
  } else if (firstCleanParagraph) {
    p1Parts.push(ensureSentenceEnding(firstCleanParagraph));
  }
  if (hiddenMechanism && !p1Parts.join(' ').includes(hiddenMechanism.slice(0, 24))) {
    p1Parts.push(ensureSentenceEnding(hiddenMechanism));
  } else if (highlights[0] && !p1Parts.join(' ').includes(highlights[0].slice(0, 24))) {
    p1Parts.push(ensureSentenceEnding(highlights[0]));
  }
  const paragraph1 = clipAtSentenceBoundary(p1Parts.join(' '), 280);

  // Paragraph 2: Key numerical comparison & second-order / core takeaways
  const p2Parts: string[] = [];
  if (secondOrderImpact) {
    p2Parts.push(ensureSentenceEnding(secondOrderImpact));
  } else if (highlights.length >= 2) {
    p2Parts.push(ensureSentenceEnding(highlights[1]!));
  } else if (highlights.length === 1 && !paragraph1.includes(highlights[0]!.slice(0, 20))) {
    p2Parts.push(ensureSentenceEnding(highlights[0]!));
  }

  const extraHighlight = highlights.find(
    (h) =>
      !paragraph1.includes(h.slice(0, 20)) &&
      !p2Parts.join(' ').includes(h.slice(0, 20)),
  );
  if (extraHighlight) {
    p2Parts.push(ensureSentenceEnding(extraHighlight));
  }
  if (baseScenario && !p2Parts.join(' ').includes(baseScenario.slice(0, 20))) {
    p2Parts.push(ensureSentenceEnding(baseScenario));
  } else if (headings.length >= 2 && p2Parts.join(' ').length < 150) {
    p2Parts.push(`핵심 쟁점은 ${headings.slice(0, 3).join(', ')} 세 가지 축으로 갈린다.`);
  }
  const paragraph2 = clipAtSentenceBoundary(p2Parts.join(' '), 300);

  // Paragraph 3: Counter-scenario / checkpoints + single bottom link (no link spam!)
  const p3Parts: string[] = [];
  if (counterScenario) {
    p3Parts.push(ensureSentenceEnding(counterScenario));
  }
  const cpLabels = checkpoints
    .map((cp) => cleanPlainSentence(cp.label || ''))
    .filter(Boolean)
    .slice(0, 3);
  if (cpLabels.length > 0) {
    p3Parts.push(`앞으로 챙겨볼 점검 항목은 ${cpLabels.join(', ')} 세 가지다.`);
  }
  if (sourceName) {
    p3Parts.push(`정리 수치는 ${sourceName} 기준으로 대조했다.`);
  }

  const ctaLine =
    linkTarget === 'article'
      ? `전체 비교표와 그래프는 라운드 원문에서 확인할 수 있습니다.`
      : linkTarget === 'scenarios'
        ? `상황별 비교표와 계산 결과는 라운드 ${TARGET_URL_PATHS[linkTarget].label}에서 확인할 수 있습니다.`
        : `본인 숫자로 바로 계산해 보려면 라운드 ${TARGET_URL_PATHS[linkTarget].label}에서 확인할 수 있습니다.`;
  p3Parts.push(ctaLine);

  const paragraph3 = clipAtSentenceBoundary(p3Parts.join(' '), 280);
  const paragraphs = [paragraph1, paragraph2, paragraph3].filter((p) => p.length > 0);
  const proseOnly = paragraphs.join('\n\n');
  const bodyText = `${proseOnly}\n${linkUrl}`;

  const proseCharCount = proseOnly.replace(/\s+/g, '').length;
  const urlCount = (bodyText.match(/https?:\/\/\S+/g) ?? []).length;
  const hasRawMarkdown = /\*\*|==|~~/.test(bodyText);
  const lengthStatus =
    proseCharCount < 350 ? 'too_short' : proseCharCount > 1050 ? 'too_long' : 'ideal';

  return {
    naverTitle: buildNonDuplicateNaverTitle(title),
    bodyText,
    tags: extractNaverTags(title, headings, linkTarget),
    linkUrl,
    linkTarget,
    suggestedLinkTarget,
    proseCharCount,
    paragraphCount: paragraphs.length,
    urlCount,
    hasRawMarkdown,
    lengthStatus,
  };
}
