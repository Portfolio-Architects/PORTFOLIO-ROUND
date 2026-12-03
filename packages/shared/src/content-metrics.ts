export const ADSENSE_MIN_WARN_CHARS = 1200;
export const ADSENSE_RECOMMENDED_MIN_CHARS = 1500;
export const ADSENSE_RECOMMENDED_MAX_CHARS = 2500;
export const ADSENSE_TARGET_POST_COUNT = 20;

/**
 * 마크다운 문법 기호(#, *, _, |, 코드펜스, URL 등)를 제거하고
 * 실제 독자가 읽는 텍스트의 공백 포함 글자수를 계산한다.
 */
export function stripMarkdownToReadableText(markdown: string): string {
  if (!markdown) return '';

  let text = markdown;

  // 1. Remove fenced code blocks (including ```chart blocks so chart syntax doesn't inflate prose length)
  text = text.replace(/```[\s\S]*?```/g, ' ');

  // 2. Replace markdown images ![alt](url) -> alt text (if any)
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');

  // 3. Replace markdown links [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

  // 4. Remove bare URLs
  text = text.replace(/https?:\/\/\S+/gi, ' ');

  // 5. Remove table separator rows like | --- | ---: |
  text = text.replace(/^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/gm, ' ');

  // 6. Strip HTML tags
  text = text.replace(/<[^>]+>/g, ' ');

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
  if (!markdown) return { hasTable: false, hasChart: false };
  const hasChart = /```chart\b[\s\S]*?```/i.test(markdown);
  // GFM table requires a header pipe row followed by a separator row of pipes and dashes
  const hasTable =
    /^\s*\|?.+\|.+\n\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/m.test(markdown);
  return { hasTable, hasChart };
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
  const cleanSummary = summary.trim();
  if (cleanSummary) {
    return cleanSummary.length > maxChars
      ? `${cleanSummary.slice(0, maxChars - 1).trimEnd()}…`
      : cleanSummary;
  }

  const fromBody = stripMarkdownToReadableText(bodyMarkdown);
  const candidate = fromBody || fallbackText.trim();
  if (!candidate) return '';
  return candidate.length > maxChars
    ? `${candidate.slice(0, maxChars - 1).trimEnd()}…`
    : candidate;
}
