/**
 * Block-level markdown source parser with deterministic character offsets.
 */

export type MarkdownBlockKind =
  | 'chart'
  | 'code'
  | 'table'
  | 'heading'
  | 'blockquote'
  | 'list_item'
  | 'hr'
  | 'paragraph';

export interface MarkdownSourceBlock {
  kind: MarkdownBlockKind;
  start: number;
  end: number;
  raw: string;
  /** Content offset inside `markdown` after prefix such as `## `, `- `, `> ` */
  contentStart: number;
  contentEnd: number;
  contentRaw: string;
  headingLevel?: number;
  chartIndex?: number;
  chartBodyStart?: number;
  chartBodyEnd?: number;
  chartRawBody?: string;
  tableIndex?: number;
}

export interface LineSpan {
  start: number;
  end: number; // excludes trailing \r?\n
  nextStart: number; // start of next line (or markdown.length)
  text: string;
}

export function splitLineSpans(markdown: string): LineSpan[] {
  if (typeof markdown !== 'string') return [];
  const spans: LineSpan[] = [];
  let pos = 0;
  const len = markdown.length;
  while (pos <= len) {
    let brIdx = -1;
    for (let i = pos; i < len; i += 1) {
      const ch = markdown[i];
      if (ch === '\n' || ch === '\r') {
        brIdx = i;
        break;
      }
    }
    if (brIdx === -1) {
      const text = markdown.slice(pos, len);
      spans.push({ start: pos, end: len, nextStart: len, text });
      break;
    }
    const nextStart =
      markdown[brIdx] === '\r' && brIdx + 1 < len && markdown[brIdx + 1] === '\n'
        ? brIdx + 2
        : brIdx + 1;
    const text = markdown.slice(pos, brIdx);
    spans.push({ start: pos, end: brIdx, nextStart, text });
    pos = nextStart;
    if (pos === len) break;
  }
  return spans;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  return /^\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(trimmed);
}

function isHrLine(line: string): boolean {
  return /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line);
}

function isHeadingLine(line: string): RegExpExecArray | null {
  return /^([ \t]{0,3})(#{1,6})[ \t]+(.*)$/.exec(line);
}

function isListItemLine(line: string): RegExpExecArray | null {
  return /^([ \t]*(?:[-*+]|\d+[.)])[ \t]+)(.*)$/.exec(line);
}

function isBlockquoteLine(line: string): RegExpExecArray | null {
  return /^([ \t]*>[ \t]?)(.*)$/.exec(line);
}

function isFenceOpenLine(
  line: string,
): { char: '`' | '~'; len: number; lang: string; hasExtra: boolean } | null {
  const m = /^ {0,3}(`{3,}|~{3,})[ \t]*([^\s`~]*)(.*)$/.exec(line);
  if (!m) return null;
  const marker = m[1]!;
  const char = marker[0] as '`' | '~';
  const rest = m[3] ?? '';
  // CommonMark: backtick info strings cannot contain backticks
  if (char === '`' && rest.includes('`')) return null;
  return { char, len: marker.length, lang: (m[2] ?? '').toLowerCase(), hasExtra: rest.trim().length > 0 };
}

function isFenceCloseLine(line: string, char: '`' | '~', minLen: number): boolean {
  const m = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
  return Boolean(m && m[1]![0] === char && m[1]!.length >= minLen);
}

export function normalizePlainForMatch(text: string): string {
  if (typeof text !== 'string') return '';
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits markdown into source-preserving top-level blocks with exact character offsets.
 */
export function parseMarkdownBlocks(markdown: string): MarkdownSourceBlock[] {
  const src = typeof markdown === 'string' ? markdown : '';
  if (!src) return [];

  const lines = splitLineSpans(src);
  const blocks: MarkdownSourceBlock[] = [];
  let chartIndex = 0;
  let tableIndex = 0;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;

    if (line.text.trim() === '') {
      i += 1;
      continue;
    }

    // 1. Fenced code / ```chart block
    const fenceMatch = isFenceOpenLine(line.text);
    if (fenceMatch) {
      const lang = fenceMatch.lang;
      const start = line.start;
      const bodyStart = line.nextStart;
      let j = i + 1;
      let bodyEnd = src.length;
      let end = src.length;
      let closed = false;
      while (j < lines.length) {
        if (isFenceCloseLine(lines[j]!.text, fenceMatch.char, fenceMatch.len)) {
          bodyEnd = lines[j]!.start;
          end = lines[j]!.end;
          closed = true;
          j += 1;
          break;
        }
        j += 1;
      }
      const raw = src.slice(start, end);
      const rawBody = src.slice(bodyStart, bodyEnd);
      if (
        closed &&
        fenceMatch.char === '`' &&
        fenceMatch.len === 3 &&
        lang === 'chart' &&
        !fenceMatch.hasExtra
      ) {
        blocks.push({
          kind: 'chart',
          start,
          end,
          raw,
          contentStart: bodyStart,
          contentEnd: bodyEnd,
          contentRaw: rawBody,
          chartIndex: chartIndex++,
          chartBodyStart: bodyStart,
          chartBodyEnd: bodyEnd,
          chartRawBody: rawBody,
        });
      } else {
        blocks.push({
          kind: 'code',
          start,
          end,
          raw,
          contentStart: bodyStart,
          contentEnd: bodyEnd,
          contentRaw: rawBody,
        });
      }
      i = j;
      continue;
    }

    // 2. GFM Table (header row with `|` followed by separator row)
    if (
      line.text.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1]!.text)
    ) {
      const start = line.start;
      let j = i + 2;
      while (j < lines.length && lines[j]!.text.trim() !== '' && lines[j]!.text.includes('|')) {
        j += 1;
      }
      const end = lines[j - 1]!.end;
      const raw = src.slice(start, end);
      blocks.push({
        kind: 'table',
        start,
        end,
        raw,
        contentStart: start,
        contentEnd: end,
        contentRaw: raw,
        tableIndex: tableIndex++,
      });
      i = j;
      continue;
    }

    // 3. ATX Heading
    const headingMatch = isHeadingLine(line.text);
    if (headingMatch) {
      const prefixLen = line.text.length - (headingMatch[3] ?? '').length;
      const contentStart = line.start + prefixLen;
      const contentEnd = line.end;
      blocks.push({
        kind: 'heading',
        start: line.start,
        end: line.end,
        raw: line.text,
        contentStart,
        contentEnd,
        contentRaw: src.slice(contentStart, contentEnd),
        headingLevel: (headingMatch[2] ?? '#').length,
      });
      i += 1;
      continue;
    }

    // 4. Horizontal rule
    if (isHrLine(line.text)) {
      blocks.push({
        kind: 'hr',
        start: line.start,
        end: line.end,
        raw: line.text,
        contentStart: line.start,
        contentEnd: line.end,
        contentRaw: line.text,
      });
      i += 1;
      continue;
    }

    // 5. Blockquote
    const bqMatch = isBlockquoteLine(line.text);
    if (bqMatch) {
      const start = line.start;
      const firstPrefixLen = (bqMatch[1] ?? '').length;
      let j = i + 1;
      while (j < lines.length && isBlockquoteLine(lines[j]!.text)) {
        j += 1;
      }
      const end = lines[j - 1]!.end;
      const raw = src.slice(start, end);
      blocks.push({
        kind: 'blockquote',
        start,
        end,
        raw,
        contentStart: start + firstPrefixLen,
        contentEnd: end,
        contentRaw: src.slice(start + firstPrefixLen, end),
      });
      i = j;
      continue;
    }

    // 6. List item (each item is its own block so DOM <li> maps 1:1)
    const listMatch = isListItemLine(line.text);
    if (listMatch) {
      const start = line.start;
      const prefixLen = (listMatch[1] ?? '').length;
      let j = i + 1;
      while (
        j < lines.length &&
        lines[j]!.text.trim() !== '' &&
        !isListItemLine(lines[j]!.text) &&
        !isFenceOpenLine(lines[j]!.text) &&
        !isHeadingLine(lines[j]!.text) &&
        !isHrLine(lines[j]!.text) &&
        !isBlockquoteLine(lines[j]!.text) &&
        !(
          lines[j]!.text.includes('|') &&
          j + 1 < lines.length &&
          isTableSeparatorLine(lines[j + 1]!.text)
        )
      ) {
        j += 1;
      }
      const end = lines[j - 1]!.end;
      const raw = src.slice(start, end);
      blocks.push({
        kind: 'list_item',
        start,
        end,
        raw,
        contentStart: start + prefixLen,
        contentEnd: end,
        contentRaw: src.slice(start + prefixLen, end),
      });
      i = j;
      continue;
    }

    // 7. Paragraph
    const start = line.start;
    let j = i + 1;
    while (
      j < lines.length &&
      lines[j]!.text.trim() !== '' &&
      !isFenceOpenLine(lines[j]!.text) &&
      !isHeadingLine(lines[j]!.text) &&
      !isHrLine(lines[j]!.text) &&
      !isBlockquoteLine(lines[j]!.text) &&
      !isListItemLine(lines[j]!.text) &&
      !(
        lines[j]!.text.includes('|') &&
        j + 1 < lines.length &&
        isTableSeparatorLine(lines[j + 1]!.text)
      )
    ) {
      j += 1;
    }
    const end = lines[j - 1]!.end;
    const raw = src.slice(start, end);
    blocks.push({
      kind: 'paragraph',
      start,
      end,
      raw,
      contentStart: start,
      contentEnd: end,
      contentRaw: raw,
    });
    i = j;
  }

  return blocks;
}
