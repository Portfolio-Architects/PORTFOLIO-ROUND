export type TrackedEditField =
  | 'title'
  | 'summary'
  | 'bodyMarkdown'
  | 'sourceFactSummary'
  | 'surfaceNews'
  | 'hiddenMechanism'
  | 'secondOrderImpact'
  | 'baseScenario'
  | 'counterScenario'
  | 'biasNote'
  | 'editorNote';

export interface BriefingEditableSnapshot {
  title: string;
  summary: string;
  bodyMarkdown: string;
  sourceFactSummary: string;
  surfaceNews?: string;
  hiddenMechanism?: string;
  secondOrderImpact?: string;
  baseScenario: string;
  counterScenario: string;
  biasNote: string;
  editorNote: string;
}

export interface BriefingEditDiffPair {
  field: TrackedEditField;
  label: string;
  before: string;
  after: string;
}

export interface ExtractedBriefingEditDiff {
  changedFields: TrackedEditField[];
  diffs: BriefingEditDiffPair[];
}

const SHORT_FIELDS: ReadonlyArray<{ key: Exclude<TrackedEditField, 'bodyMarkdown'>; label: string }> = [
  { key: 'title', label: '제목' },
  { key: 'summary', label: '부제' },
  { key: 'surfaceNews', label: '1단계 표면 뉴스' },
  { key: 'hiddenMechanism', label: '2단계 이면 원인' },
  { key: 'secondOrderImpact', label: '3단계 2차 영향' },
  { key: 'baseScenario', label: '기본 시나리오' },
  { key: 'counterScenario', label: '반대 시나리오' },
  { key: 'biasNote', label: '주의할 점' },
  { key: 'editorNote', label: '에디터 메모' },
  { key: 'sourceFactSummary', label: '출처 요약' },
];

const MAX_DIFF_PAIRS = 10;
const MAX_EXCERPT_CHARS = 220;

function normalizeText(raw: string): string {
  return raw.replace(/\r\n/g, '\n').trim();
}

function collapseWhitespace(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function truncateExcerpt(raw: string, maxChars = MAX_EXCERPT_CHARS): string {
  const clean = collapseWhitespace(raw);
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`;
}

/**
 * Strips fenced ```chart / code blocks and GFM table blocks from markdown prose
 * so chart data tweaks don't pollute writing-style diff logs.
 */
function extractProseParagraphs(markdown: string): string[] {
  const withoutFences = normalizeText(markdown).replace(/```[\s\S]*?```/g, '\n\n');
  return withoutFences
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => {
      if (!block) return false;
      // Skip pure markdown tables (every line contains a pipe)
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length >= 2 && lines.every((l) => l.includes('|'))) {
        return false;
      }
      return true;
    });
}

function splitIntoSentences(paragraph: string): string[] {
  const clean = collapseWhitespace(paragraph);
  if (!clean) return [];
  const parts = clean
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [clean];
}

function trimCommonBookends(
  beforeItems: readonly string[],
  afterItems: readonly string[],
): { beforeMid: string[]; afterMid: string[] } {
  let start = 0;
  while (
    start < beforeItems.length &&
    start < afterItems.length &&
    collapseWhitespace(beforeItems[start]!) === collapseWhitespace(afterItems[start]!)
  ) {
    start += 1;
  }

  let endBefore = beforeItems.length - 1;
  let endAfter = afterItems.length - 1;
  while (
    endBefore >= start &&
    endAfter >= start &&
    collapseWhitespace(beforeItems[endBefore]!) === collapseWhitespace(afterItems[endAfter]!)
  ) {
    endBefore -= 1;
    endAfter -= 1;
  }

  return {
    beforeMid: beforeItems.slice(start, endBefore + 1),
    afterMid: afterItems.slice(start, endAfter + 1),
  };
}

function extractBodyDiffPairs(beforeMarkdown: string, afterMarkdown: string, limit: number): BriefingEditDiffPair[] {
  if (limit <= 0) return [];
  const beforeParas = extractProseParagraphs(beforeMarkdown);
  const afterParas = extractProseParagraphs(afterMarkdown);
  const { beforeMid, afterMid } = trimCommonBookends(beforeParas, afterParas);

  if (beforeMid.length === 0 && afterMid.length === 0) {
    return [];
  }

  const pairs: BriefingEditDiffPair[] = [];
  const pairedCount = Math.min(beforeMid.length, afterMid.length);

  for (let i = 0; i < pairedCount && pairs.length < limit; i += 1) {
    const bPara = beforeMid[i]!;
    const aPara = afterMid[i]!;
    if (collapseWhitespace(bPara) === collapseWhitespace(aPara)) continue;

    // Drill down to sentence-level diff when both paragraphs are multi-sentence prose
    const bSentences = splitIntoSentences(bPara);
    const aSentences = splitIntoSentences(aPara);
    if (bSentences.length > 1 || aSentences.length > 1) {
      const { beforeMid: bSentMid, afterMid: aSentMid } = trimCommonBookends(
        bSentences,
        aSentences,
      );
      if (bSentMid.length > 0 || aSentMid.length > 0) {
        const beforeText = bSentMid.length > 0 ? truncateExcerpt(bSentMid.join(' ')) : '(새로 추가)';
        const afterText = aSentMid.length > 0 ? truncateExcerpt(aSentMid.join(' ')) : '(삭제됨)';
        if (beforeText !== afterText) {
          pairs.push({
            field: 'bodyMarkdown',
            label: '본문',
            before: beforeText,
            after: afterText,
          });
        }
        continue;
      }
    }

    pairs.push({
      field: 'bodyMarkdown',
      label: '본문',
      before: truncateExcerpt(bPara),
      after: truncateExcerpt(aPara),
    });
  }

  // Record extra deleted paragraphs
  for (let i = pairedCount; i < beforeMid.length && pairs.length < limit; i += 1) {
    pairs.push({
      field: 'bodyMarkdown',
      label: '본문',
      before: truncateExcerpt(beforeMid[i]!),
      after: '(삭제됨)',
    });
  }

  // Record extra added paragraphs
  for (let i = pairedCount; i < afterMid.length && pairs.length < limit; i += 1) {
    pairs.push({
      field: 'bodyMarkdown',
      label: '본문',
      before: '(새로 추가)',
      after: truncateExcerpt(afterMid[i]!),
    });
  }

  return pairs;
}

/**
 * Extracts concise, prompt-friendly Before -> After edit pairs between two briefing versions.
 * Prioritizes title/summary edits first, then changed body sentences, then scenario/note fields.
 */
export function extractBriefingEditDiffs(
  before: BriefingEditableSnapshot,
  after: BriefingEditableSnapshot,
): ExtractedBriefingEditDiff {
  const changedFields: TrackedEditField[] = [];
  const diffs: BriefingEditDiffPair[] = [];

  // 1. High-priority headline fields first (title, summary)
  for (const spec of SHORT_FIELDS.slice(0, 2)) {
    const prev = normalizeText(before[spec.key] ?? '');
    const next = normalizeText(after[spec.key] ?? '');
    if (prev !== next) {
      changedFields.push(spec.key);
      if (diffs.length < MAX_DIFF_PAIRS) {
        diffs.push({
          field: spec.key,
          label: spec.label,
          before: prev ? truncateExcerpt(prev) : '(비어 있음)',
          after: next ? truncateExcerpt(next) : '(삭제됨)',
        });
      }
    }
  }

  // 2. Body markdown prose changes
  const prevBody = normalizeText(before.bodyMarkdown);
  const nextBody = normalizeText(after.bodyMarkdown);
  if (prevBody !== nextBody) {
    changedFields.push('bodyMarkdown');
    const bodyPairs = extractBodyDiffPairs(prevBody, nextBody, MAX_DIFF_PAIRS - diffs.length);
    diffs.push(...bodyPairs);
  }

  // 3. Secondary editorial fields (3-step summary, scenarios, biasNote, editorNote, sourceFactSummary)
  for (const spec of SHORT_FIELDS.slice(2)) {
    const prev = normalizeText(before[spec.key] ?? '');
    const next = normalizeText(after[spec.key] ?? '');
    if (prev !== next) {
      changedFields.push(spec.key);
      if (diffs.length < MAX_DIFF_PAIRS) {
        diffs.push({
          field: spec.key,
          label: spec.label,
          before: prev ? truncateExcerpt(prev) : '(비어 있음)',
          after: next ? truncateExcerpt(next) : '(삭제됨)',
        });
      }
    }
  }

  return { changedFields, diffs };
}
