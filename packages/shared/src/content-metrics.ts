export const ADSENSE_MIN_WARN_CHARS = 1200;
export const ADSENSE_RECOMMENDED_MIN_CHARS = 1500;
export const ADSENSE_RECOMMENDED_MAX_CHARS = 2500;
export const ADSENSE_TARGET_POST_COUNT = 20;

function scanMarkdownOutsideFences(markdown: string): {
  textOutsideFences: string;
  hasChart: boolean;
} {
  const lines = markdown.split(/\r\n|\r|\n/);
  const outside: string[] = [];
  let fenceChar: '`' | '~' | null = null;
  let fenceLen = 0;
  let inChartFence = false;
  let hasChart = false;

  for (const line of lines) {
    if (fenceChar === null) {
      const open = line.match(/^[ \t]{0,3}(`{3,}|~{3,})([^\r\n]*)$/);
      if (open) {
        const marker = open[1]!;
        const info = open[2] ?? '';
        // CommonMark: backtick fence info strings cannot contain backticks
        if (marker[0] !== '`' || !info.includes('`')) {
          fenceChar = marker[0] as '`' | '~';
          fenceLen = marker.length;
          inChartFence =
            fenceChar === '`' && fenceLen === 3 && /^[ \t]*chart[ \t]*$/i.test(info);
          continue;
        }
      }
      outside.push(line);
      continue;
    }

    const closeRe = fenceChar === '`' ? /^[ \t]{0,3}(`{3,})[ \t]*$/ : /^[ \t]{0,3}(~{3,})[ \t]*$/;
    const close = line.match(closeRe);
    if (close && close[1]!.length >= fenceLen) {
      if (inChartFence) hasChart = true;
      fenceChar = null;
      fenceLen = 0;
      inChartFence = false;
    }
  }

  return { textOutsideFences: outside.join('\n'), hasChart };
}

/**
 * 마크다운 문법 기호(#, *, _, |, 코드펜스, URL 등)를 제거하고
 * 실제 독자가 읽는 텍스트의 공백 포함 글자수를 계산한다.
 */
export function stripMarkdownToReadableText(markdown: string): string {
  if (typeof markdown !== 'string' || !markdown) return '';

  // 1. Remove CommonMark fenced code blocks (respecting nested outer fences and trailing unclosed fences)
  let text = scanMarkdownOutsideFences(markdown).textOutsideFences;

  // 2. Replace markdown images ![alt](url) -> alt text (if any)
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');

  // 3. Replace markdown links [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

  // 4. Remove bare URLs
  text = text.replace(/https?:\/\/\S+/gi, ' ');

  // 5. Remove table separator rows like | --- | ---: |
  text = text.replace(/^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/gm, ' ');

  // 6. Strip HTML comments, script/style blocks (including unclosed), and HTML tags (quote-aware)
  text = text
    .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?(?:<\/script\b[^>]*>|$)/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?(?:<\/style\b[^>]*>|$)/gi, ' ')
    .replace(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g, ' ');

  // 7. Strip headings, blockquote markers, list markers, emphasis/underline, inline code ticks, pipes, horizontal rules
  text = text
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s{0,3}(?:[-*+]|\d+\.)\s+/gm, '')
    .replace(/^\s*(?:[-*_]){3,}\s*$/gm, ' ')
    .replace(/==/g, '')
    .replace(/[`*_~|]/g, ' ');

  // 8. Collapse whitespace/newlines into single spaces
  return text.replace(/\s+/g, ' ').trim();
}

export function countReadableChars(markdown: string): number {
  return stripMarkdownToReadableText(markdown).length;
}

/**
 * 한국어 리서치 글 기준 분당 ~500자 추정 읽기 시간 (최소 1분).
 */
export function estimateReadingMinutes(readableCharCount: number): number {
  if (!Number.isFinite(readableCharCount) || readableCharCount <= 0) return 1;
  return Math.max(1, Math.round(readableCharCount / 500));
}

/**
 * 본문에 GFM 비교 표 또는 ```chart 인라인 그래프가 포함되어 있는지 판별한다.
 */
export function hasMarkdownTableOrChart(markdown: string): {
  hasTable: boolean;
  hasChart: boolean;
} {
  if (typeof markdown !== 'string' || !markdown) return { hasTable: false, hasChart: false };
  const { textOutsideFences, hasChart } = scanMarkdownOutsideFences(markdown);
  // GFM table requires a header pipe row followed by a separator row of pipes and dashes (outside code fences)
  const hasTable =
    /^\s*\|?.+\|.+\r?\n\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/m.test(textOutsideFences);
  return { hasTable, hasChart };
}

function truncateExcerpt(text: string, limit: number): string {
  if (text.length <= limit) return text;
  let cut = limit - 1;
  if (cut > 0) {
    const lastCode = text.charCodeAt(cut - 1);
    if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
      cut -= 1;
    }
  }
  return `${text.slice(0, cut).trimEnd()}…`;
}

/**
 * 피드 카드용 2~3줄 발췌문 생성 (summary 우선, 미입력 시 본문 앞부분 자동 발췌).
 */
export function extractExcerpt(
  summary: string,
  bodyMarkdown: string,
  fallbackText = '',
  maxChars = 175,
): string {
  const limit = Number.isFinite(maxChars) ? Math.max(2, Math.floor(maxChars)) : 175;
  const cleanSummary = (typeof summary === 'string' ? summary : '').replace(/[ \t\r\n]+/g, ' ').trim();
  if (cleanSummary) {
    return truncateExcerpt(cleanSummary, limit);
  }

  const fromBody = stripMarkdownToReadableText(bodyMarkdown);
  const cleanFallback = (typeof fallbackText === 'string' ? fallbackText : '')
    .replace(/[ \t\r\n]+/g, ' ')
    .trim();
  const candidate = fromBody || cleanFallback;
  if (!candidate) return '';
  return truncateExcerpt(candidate, limit);
}
