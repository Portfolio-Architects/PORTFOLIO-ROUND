/**
 * Pure TypeScript, zero-dependency markdown & plain-field inline patching engine.
 * Shared between browser islands and Node unit tests (never imports zod).
 *
 * Guarantees:
 * 1. Deterministic block offsets for headings, paragraphs, lists, blockquotes, GFM tables, and ```chart blocks.
 * 2. Character-level plain-text <-> inline-markdown offset mapping that preserves **bold**, ==underline==,
 *    ~~del~~, `code`, and [link](url) without ever leaking unbalanced raw markdown syntax.
 * 3. Context-disambiguated prose matching so repeated phrases never patch the wrong paragraph.
 * 4. Structured editing & serialization for GFM tables and all 5 editorial ```chart types.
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

export interface InlineWrapperSpan {
  kind: 'underline' | 'strong' | 'del' | 'em' | 'code' | 'link';
  openStart: number;
  openEnd: number;
  closeStart: number;
  closeEnd: number;
  plainStart: number;
  plainEnd: number;
}

export interface InlinePlainMap {
  plain: string;
  charRawStart: number[];
  charRawEnd: number[];
  wrappers: InlineWrapperSpan[];
}

export interface TextRangeMatch {
  start: number;
  end: number;
  rawSlice: string;
  plainSlice: string;
}

export interface ProseSelectionInput {
  selectedText: string;
  blockText: string;
  selectionStartInBlock: number;
  selectionEndInBlock: number;
  blockTag?: string;
  beforeBlockText?: string;
  afterBlockText?: string;
  endBlockText?: string;
  selectionEndInEndBlock?: number;
  afterEndBlockText?: string;
}

export interface TableCellSelectionInput {
  tableIndex: number;
  rowIndex: number;
  cellIndex: number;
  selectedText: string;
  startInCell: number;
  endInCell: number;
}

export interface ParsedMarkdownTableCell {
  rawStart: number;
  rawEnd: number;
  rawText: string;
}

export interface ParsedMarkdownTable {
  blockStart: number;
  blockEnd: number;
  headers: ParsedMarkdownTableCell[];
  alignments: string[];
  rows: ParsedMarkdownTableCell[][];
}

export type ChartRoleHint =
  | 'title'
  | 'unit'
  | 'note'
  | 'source'
  | 'bar-label'
  | 'bar-value'
  | 'legend'
  | 'loop-node-title'
  | 'loop-node-desc'
  | 'loop-tag'
  | 'loop-arrow'
  | 'loop-external'
  | 'loop-tab'
  | 'loop-center'
  | 'svg-text'
  | 'unknown';

export interface ChartSelectionInput {
  chartIndex: number;
  selectedText: string;
  roleHint?: ChartRoleHint;
  loopMode?: 'base' | 'alt';
}

export interface ChartSelectionLocateResult {
  matched: boolean;
  chartBlockStart: number;
  chartBlockEnd: number;
  chartBodyStart: number;
  chartBodyEnd: number;
  chartRawBody: string;
  rangeStart?: number;
  rangeEnd?: number;
  rawSlice?: string;
  fallbackToBlockEditor: boolean;
}

export type EditableChartType = 'bar' | 'line' | 'multi-line' | 'log-bar' | 'loop';
export type EditableChartTone = 'primary' | 'muted' | 'teal' | 'watch' | 'pressure';

export interface EditableChartPointRow {
  label: string;
  value: string;
  values?: string[];
  display?: string;
  badge?: string;
  sub?: string;
  tone?: EditableChartTone | '';
  group?: string;
}

export type EditableChartAxis = 'left' | 'right';

export interface EditableChartSeriesRow {
  label: string;
  tone: EditableChartTone;
  axis?: EditableChartAxis;
}

export interface EditableLoopNodeRow {
  title: string;
  desc: string;
  tag: string;
  arrow: string;
  tone: EditableChartTone;
  altDesc: string;
  altTag: string;
  altArrow: string;
  altTone: EditableChartTone | '';
}

export interface EditableChartDraft {
  type: EditableChartType;
  title: string;
  unit: string;
  unitRight: string;
  note: string;
  altNote: string;
  source: string;
  baselineValue: string;
  baselineLabel: string;
  series: EditableChartSeriesRow[];
  points: EditableChartPointRow[];
  modes: [string, string];
  center: string;
  altCenter: string;
  externalLabel: string;
  externalDesc: string;
  externalStatus: string;
  externalAltStatus: string;
  externalArrow?: string;
  externalAltArrow?: string;
  loopNodes: EditableLoopNodeRow[];
}

interface LineSpan {
  start: number;
  end: number; // excludes trailing \r?\n
  nextStart: number; // start of next line (or markdown.length)
  text: string;
}

const VALID_TONES = new Set<EditableChartTone>(['primary', 'muted', 'teal', 'watch', 'pressure']);

function splitLineSpans(markdown: string): LineSpan[] {
  const spans: LineSpan[] = [];
  let pos = 0;
  const len = markdown.length;
  while (pos <= len) {
    const nlIdx = markdown.indexOf('\n', pos);
    if (nlIdx === -1) {
      const end = len;
      const text = markdown.slice(pos, end);
      spans.push({ start: pos, end, nextStart: len, text });
      break;
    }
    const end = nlIdx > pos && markdown[nlIdx - 1] === '\r' ? nlIdx - 1 : nlIdx;
    const text = markdown.slice(pos, end);
    spans.push({ start: pos, end, nextStart: nlIdx + 1, text });
    pos = nlIdx + 1;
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

function isFenceOpenLine(line: string): RegExpExecArray | null {
  return /^```([^\s`]*)[ \t]*$/.exec(line);
}

function isFenceCloseLine(line: string): boolean {
  return /^```[ \t]*$/.test(line);
}

export function normalizePlainForMatch(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits markdown into source-preserving top-level blocks with exact character offsets.
 */
export function parseMarkdownBlocks(markdown: string): MarkdownSourceBlock[] {
  const src = markdown || '';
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
      const lang = (fenceMatch[1] ?? '').toLowerCase();
      const start = line.start;
      const bodyStart = line.nextStart;
      let j = i + 1;
      let bodyEnd = src.length;
      let end = src.length;
      while (j < lines.length) {
        if (isFenceCloseLine(lines[j]!.text)) {
          bodyEnd = lines[j]!.start;
          end = lines[j]!.end;
          j += 1;
          break;
        }
        j += 1;
      }
      const raw = src.slice(start, end);
      if (lang === 'chart') {
        const rawBody = src.slice(bodyStart, bodyEnd);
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
        const rawBody = src.slice(bodyStart, bodyEnd);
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
        !isBlockquoteLine(lines[j]!.text)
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

/**
 * Builds a character-level map from rendered plain text back to raw inline markdown offsets.
 * Supports editorialMarked extensions: ==underline==, **bold**, ~~del~~, *em*, `code`, [label](url), <br>, and escapes.
 */
export function buildInlinePlainMap(raw: string): InlinePlainMap {
  let plain = '';
  const charRawStart: number[] = [];
  const charRawEnd: number[] = [];
  const wrappers: InlineWrapperSpan[] = [];

  const pushChar = (ch: string, rStart: number, rEnd: number) => {
    plain += ch;
    charRawStart.push(rStart);
    charRawEnd.push(rEnd);
  };

  const scan = (startIdx: number, endIdx: number) => {
    let i = startIdx;
    while (i < endIdx) {
      const slice = raw.slice(i, endIdx);

      // Strip leading blockquote marker after newline inside multi-line blockquote
      if (i > startIdx && raw[i - 1] === '\n') {
        const bqPrefix = /^[ \t]*>[ \t]?/.exec(slice);
        if (bqPrefix) {
          i += bqPrefix[0].length;
          continue;
        }
      }

      // 1. Escaped character (e.g. \|, \*, \\)
      if (raw[i] === '\\' && i + 1 < endIdx && /[\\`*_{}[\]()#+\-.!|~=]/.test(raw[i + 1]!)) {
        pushChar(raw[i + 1]!, i, i + 2);
        i += 2;
        continue;
      }

      // 2. HTML <br> / <br/>
      const brMatch = /^<br\s*\/?>/i.exec(slice);
      if (brMatch) {
        pushChar(' ', i, i + brMatch[0].length);
        i += brMatch[0].length;
        continue;
      }

      // 3. Inline code `...`
      if (raw[i] === '`') {
        const closeIdx = raw.indexOf('`', i + 1);
        if (closeIdx !== -1 && closeIdx < endIdx && !raw.slice(i + 1, closeIdx).includes('\n')) {
          const pStart = plain.length;
          for (let k = i + 1; k < closeIdx; k += 1) {
            pushChar(raw[k]!, k, k + 1);
          }
          const pEnd = plain.length;
          wrappers.push({
            kind: 'code',
            openStart: i,
            openEnd: i + 1,
            closeStart: closeIdx,
            closeEnd: closeIdx + 1,
            plainStart: pStart,
            plainEnd: pEnd,
          });
          i = closeIdx + 1;
          continue;
        }
      }

      // 4. Image ![alt](url) -> skip alt text from rendered textContent
      if (raw[i] === '!' && raw[i + 1] === '[') {
        const imgMatch = /^!\[[^\]]*\]\([^)]*\)/.exec(slice);
        if (imgMatch) {
          i += imgMatch[0].length;
          continue;
        }
      }

      // 5. Link [label](url)
      if (raw[i] === '[') {
        const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)/.exec(slice);
        if (linkMatch) {
          const labelLen = linkMatch[1]!.length;
          const labelStart = i + 1;
          const labelEnd = labelStart + labelLen;
          const fullEnd = i + linkMatch[0].length;
          const pStart = plain.length;
          scan(labelStart, labelEnd);
          const pEnd = plain.length;
          wrappers.push({
            kind: 'link',
            openStart: i,
            openEnd: labelStart,
            closeStart: labelEnd,
            closeEnd: fullEnd,
            plainStart: pStart,
            plainEnd: pEnd,
          });
          i = fullEnd;
          continue;
        }
      }

      // 6. Custom underline ==...== (not ===)
      if (raw[i] === '=' && raw[i + 1] === '=' && raw[i + 2] !== '=') {
        const uMatch = /^==(?=\S)((?:(?!==)[^\n])*?\S)==(?!=)/.exec(slice);
        if (uMatch) {
          const innerStart = i + 2;
          const innerEnd = innerStart + (uMatch[1]?.length ?? 0);
          const fullEnd = i + uMatch[0].length;
          const pStart = plain.length;
          scan(innerStart, innerEnd);
          const pEnd = plain.length;
          wrappers.push({
            kind: 'underline',
            openStart: i,
            openEnd: innerStart,
            closeStart: innerEnd,
            closeEnd: fullEnd,
            plainStart: pStart,
            plainEnd: pEnd,
          });
          i = fullEnd;
          continue;
        }
      }

      // 7. Korean-friendly strong **...** (not ***)
      if (raw[i] === '*' && raw[i + 1] === '*' && raw[i + 2] !== '*') {
        const sMatch = /^\*\*(?=\S)((?:(?!\*\*)[^\n])*?\S)\*\*(?!\*)/.exec(slice);
        if (sMatch) {
          const innerStart = i + 2;
          const innerEnd = innerStart + (sMatch[1]?.length ?? 0);
          const fullEnd = i + sMatch[0].length;
          const pStart = plain.length;
          scan(innerStart, innerEnd);
          const pEnd = plain.length;
          wrappers.push({
            kind: 'strong',
            openStart: i,
            openEnd: innerStart,
            closeStart: innerEnd,
            closeEnd: fullEnd,
            plainStart: pStart,
            plainEnd: pEnd,
          });
          i = fullEnd;
          continue;
        }
      }

      // 8. Double-tilde strikethrough ~~...~~ (not ~~~)
      if (raw[i] === '~' && raw[i + 1] === '~' && raw[i + 2] !== '~') {
        const dMatch = /^~~(?=\S)((?:(?!~~)[\s\S])*?\S)~~(?!~)/.exec(slice);
        if (dMatch) {
          const innerStart = i + 2;
          const innerEnd = innerStart + (dMatch[1]?.length ?? 0);
          const fullEnd = i + dMatch[0].length;
          const pStart = plain.length;
          scan(innerStart, innerEnd);
          const pEnd = plain.length;
          wrappers.push({
            kind: 'del',
            openStart: i,
            openEnd: innerStart,
            closeStart: innerEnd,
            closeEnd: fullEnd,
            plainStart: pStart,
            plainEnd: pEnd,
          });
          i = fullEnd;
          continue;
        }
      }

      // 9. Italic *...* (single asterisk)
      if (raw[i] === '*' && raw[i + 1] !== '*') {
        const emMatch = /^\*(?=\S)((?:(?!\*)[^\n])*?\S)\*(?!\*)/.exec(slice);
        if (emMatch) {
          const innerStart = i + 1;
          const innerEnd = innerStart + (emMatch[1]?.length ?? 0);
          const fullEnd = i + emMatch[0].length;
          const pStart = plain.length;
          scan(innerStart, innerEnd);
          const pEnd = plain.length;
          wrappers.push({
            kind: 'em',
            openStart: i,
            openEnd: innerStart,
            closeStart: innerEnd,
            closeEnd: fullEnd,
            plainStart: pStart,
            plainEnd: pEnd,
          });
          i = fullEnd;
          continue;
        }
      }

      // 10. Newlines inside paragraph/blockquote become space for plain comparison
      if (raw[i] === '\r' && raw[i + 1] === '\n') {
        pushChar(' ', i, i + 2);
        i += 2;
        continue;
      }
      if (raw[i] === '\n') {
        pushChar(' ', i, i + 1);
        i += 1;
        continue;
      }

      pushChar(raw[i]!, i, i + 1);
      i += 1;
    }
  };

  scan(0, raw.length);
  return { plain, charRawStart, charRawEnd, wrappers };
}

/**
 * Aligns a selection range from a DOM string (where whitespace / <br> may slightly differ)
 * to exact indices inside `map.plain`.
 */
function alignRangeToPlainMap(
  mapPlain: string,
  domBlockText: string,
  domStart: number,
  domEnd: number,
  selectedText: string,
): { plainStart: number; plainEnd: number } | null {
  const safeStart = Math.max(0, Math.min(domBlockText.length, domStart));
  const safeEnd = Math.max(safeStart, Math.min(domBlockText.length, domEnd));
  if (safeEnd <= safeStart && !selectedText.trim()) return null;

  // Build normalized string -> original index mapping for both strings
  const buildNorm = (str: string) => {
    let norm = '';
    const origStart: number[] = [];
    const origEnd: number[] = [];
    let i = 0;
    while (i < str.length) {
      if (/[\s\u00a0]/.test(str[i]!)) {
        const wsStart = i;
        while (i < str.length && /[\s\u00a0]/.test(str[i]!)) i += 1;
        if (norm.length > 0 && i < str.length) {
          norm += ' ';
          origStart.push(wsStart);
          origEnd.push(i);
        }
      } else {
        norm += str[i]!;
        origStart.push(i);
        origEnd.push(i + 1);
        i += 1;
      }
    }
    return { norm, origStart, origEnd };
  };

  const domNorm = buildNorm(domBlockText);
  const mapNorm = buildNorm(mapPlain);

  // Fast exact normalized match (common 99% path)
  if (domNorm.norm === mapNorm.norm && domNorm.norm.length > 0) {
    let nStart = domNorm.origStart.findIndex((_, idx) => domNorm.origEnd[idx]! > safeStart);
    if (nStart === -1) nStart = 0;
    let nEnd = domNorm.norm.length;
    for (let idx = domNorm.norm.length - 1; idx >= 0; idx -= 1) {
      if (domNorm.origStart[idx]! < safeEnd) {
        nEnd = idx + 1;
        break;
      }
    }
    if (nEnd > nStart) {
      return {
        plainStart: mapNorm.origStart[nStart]!,
        plainEnd: mapNorm.origEnd[nEnd - 1]!,
      };
    }
  }

  // Fallback: locate normalized `selectedText` closest to the relative offset ratio
  const normSelected = normalizePlainForMatch(selectedText);
  if (!normSelected) return null;

  const targetRatio = domBlockText.length > 0 ? safeStart / domBlockText.length : 0;
  const expectedNormIdx = Math.round(targetRatio * mapNorm.norm.length);

  let bestIdx = -1;
  let bestDist = Infinity;
  let searchFrom = 0;
  while (searchFrom <= mapNorm.norm.length) {
    const found = mapNorm.norm.indexOf(normSelected, searchFrom);
    if (found === -1) break;
    const dist = Math.abs(found - expectedNormIdx);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = found;
    }
    searchFrom = found + 1;
  }

  if (bestIdx === -1) return null;
  const endNormIdx = bestIdx + normSelected.length;
  return {
    plainStart: mapNorm.origStart[bestIdx]!,
    plainEnd: mapNorm.origEnd[endNormIdx - 1]!,
  };
}

/**
 * Maps a plain-text range `[plainStart, plainEnd)` in `rawMarkdown` to a balanced raw markdown range.
 * - Strictly inside a wrapper (`**foo bar**` -> selecting `foo`): keeps wrapper untouched.
 * - Exact wrapper match (`**foo bar**` -> selecting `foo bar`): includes `**...**` so user can edit/remove emphasis.
 * - Partial crossing of wrapper boundary: safely expands to include the full wrapper so unbalanced `**` / `==` never leak.
 */
export function mapPlainRangeToMarkdownRange(
  rawMarkdown: string,
  plainStart: number,
  plainEnd: number,
): TextRangeMatch | null {
  const map = buildInlinePlainMap(rawMarkdown);
  if (map.plain.length === 0) return null;

  let pStart = Math.max(0, Math.min(map.plain.length, plainStart));
  let pEnd = Math.max(pStart, Math.min(map.plain.length, plainEnd));

  // Trim leading/trailing pure whitespace from selection edges unless whole selection is whitespace
  while (pStart < pEnd && /\s/.test(map.plain[pStart]!)) pStart += 1;
  while (pEnd > pStart && /\s/.test(map.plain[pEnd - 1]!)) pEnd -= 1;
  if (pEnd <= pStart) return null;

  let rawStart = map.charRawStart[pStart]!;
  let rawEnd = map.charRawEnd[pEnd - 1]!;

  // Iteratively expand for exact-match wrappers and partially-crossed wrappers to prevent unbalanced syntax
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const w of map.wrappers) {
      if (w.plainEnd <= w.plainStart) continue;

      const completelyOutside = w.plainEnd <= pStart || w.plainStart >= pEnd;
      const partialStrictlyInside =
        w.plainStart <= pStart &&
        pEnd <= w.plainEnd &&
        !(w.plainStart === pStart && w.plainEnd === pEnd);

      // Expand for exact wrapper match, enclosing spans, or partial boundary crossings so syntax stays balanced
      if (!completelyOutside && !partialStrictlyInside) {
        const nextRawStart = Math.min(rawStart, w.openStart);
        const nextRawEnd = Math.max(rawEnd, w.closeEnd);
        const nextPStart = Math.min(pStart, w.plainStart);
        const nextPEnd = Math.max(pEnd, w.plainEnd);
        if (
          nextRawStart !== rawStart ||
          nextRawEnd !== rawEnd ||
          nextPStart !== pStart ||
          nextPEnd !== pEnd
        ) {
          rawStart = nextRawStart;
          rawEnd = nextRawEnd;
          pStart = nextPStart;
          pEnd = nextPEnd;
          expanded = true;
        }
      }
    }
  }

  return {
    start: rawStart,
    end: rawEnd,
    rawSlice: rawMarkdown.slice(rawStart, rawEnd),
    plainSlice: map.plain.slice(pStart, pEnd),
  };
}

function isProseBlockKind(kind: MarkdownBlockKind): boolean {
  return (
    kind === 'paragraph' ||
    kind === 'heading' ||
    kind === 'list_item' ||
    kind === 'blockquote'
  );
}

function blockMatchesTagHint(block: MarkdownSourceBlock, blockTag?: string): boolean {
  if (!blockTag) return true;
  const tag = blockTag.toLowerCase();
  if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
    return block.kind === 'heading';
  }
  if (tag === 'li') return block.kind === 'list_item';
  if (tag === 'blockquote') return block.kind === 'blockquote';
  if (tag === 'p') return block.kind === 'paragraph' || block.kind === 'blockquote';
  return true;
}

function findBestProseBlockIndex(
  proseBlocks: Array<{ block: MarkdownSourceBlock; normPlain: string }>,
  targetText: string,
  blockTag?: string,
  beforeText?: string,
  afterText?: string,
  minIndex = 0,
): number {
  const normTarget = normalizePlainForMatch(targetText);
  if (!normTarget) return -1;

  const normBefore = beforeText ? normalizePlainForMatch(beforeText) : '';
  const normAfter = afterText ? normalizePlainForMatch(afterText) : '';

  let bestIdx = -1;
  let bestScore = -1;

  for (let i = minIndex; i < proseBlocks.length; i += 1) {
    const entry = proseBlocks[i]!;
    const exact = entry.normPlain === normTarget;
    const partial = !exact && (entry.normPlain.includes(normTarget) || normTarget.includes(entry.normPlain));
    if (!exact && !partial) continue;

    let score = exact ? 100 : 40;
    if (blockMatchesTagHint(entry.block, blockTag)) score += 15;
    if (normBefore && i > 0 && proseBlocks[i - 1]!.normPlain === normBefore) score += 30;
    if (normAfter && i + 1 < proseBlocks.length && proseBlocks[i + 1]!.normPlain === normAfter) {
      score += 30;
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

/**
 * Locates a DOM prose selection (single or cross-block) inside `bodyMarkdown` with context disambiguation.
 */
export function locateProseSelection(
  bodyMarkdown: string,
  input: ProseSelectionInput,
): TextRangeMatch | null {
  const blocks = parseMarkdownBlocks(bodyMarkdown);
  const proseBlocks = blocks
    .filter((b) => isProseBlockKind(b.kind))
    .map((block) => ({
      block,
      normPlain: normalizePlainForMatch(buildInlinePlainMap(block.contentRaw).plain),
    }));

  const startIdx = findBestProseBlockIndex(
    proseBlocks,
    input.blockText,
    input.blockTag,
    input.beforeBlockText,
    input.afterBlockText,
  );
  if (startIdx === -1) return null;

  const startBlock = proseBlocks[startIdx]!.block;
  const startMap = buildInlinePlainMap(startBlock.contentRaw);

  // Multi-block selection spanning startBlock -> endBlock
  if (
    input.endBlockText &&
    normalizePlainForMatch(input.endBlockText) !== normalizePlainForMatch(input.blockText)
  ) {
    const endIdx = findBestProseBlockIndex(
      proseBlocks,
      input.endBlockText,
      undefined,
      undefined,
      input.afterEndBlockText,
      startIdx + 1,
    );
    if (endIdx === -1) return null;
    const endBlock = proseBlocks[endIdx]!.block;
    const endMap = buildInlinePlainMap(endBlock.contentRaw);

    const startAligned = alignRangeToPlainMap(
      startMap.plain,
      input.blockText,
      input.selectionStartInBlock,
      input.blockText.length,
      input.blockText.slice(input.selectionStartInBlock),
    );
    const endAligned = alignRangeToPlainMap(
      endMap.plain,
      input.endBlockText,
      0,
      input.selectionEndInEndBlock ?? input.endBlockText.length,
      input.endBlockText.slice(0, input.selectionEndInEndBlock ?? input.endBlockText.length),
    );
    if (!startAligned || !endAligned) return null;

    const startRange = mapPlainRangeToMarkdownRange(
      startBlock.contentRaw,
      startAligned.plainStart,
      startMap.plain.length,
    );
    const endRange = mapPlainRangeToMarkdownRange(endBlock.contentRaw, 0, endAligned.plainEnd);
    if (!startRange || !endRange) return null;

    const absStart = startBlock.contentStart + startRange.start;
    const absEnd = endBlock.contentStart + endRange.end;
    return {
      start: absStart,
      end: absEnd,
      rawSlice: bodyMarkdown.slice(absStart, absEnd),
      plainSlice: input.selectedText.trim(),
    };
  }

  // Single-block selection
  const aligned = alignRangeToPlainMap(
    startMap.plain,
    input.blockText,
    input.selectionStartInBlock,
    input.selectionEndInBlock,
    input.selectedText,
  );
  if (!aligned) return null;

  const localRange = mapPlainRangeToMarkdownRange(
    startBlock.contentRaw,
    aligned.plainStart,
    aligned.plainEnd,
  );
  if (!localRange) return null;

  const absStart = startBlock.contentStart + localRange.start;
  const absEnd = startBlock.contentStart + localRange.end;
  return {
    start: absStart,
    end: absEnd,
    rawSlice: bodyMarkdown.slice(absStart, absEnd),
    plainSlice: localRange.plainSlice,
  };
}

/**
 * Applies a replacement string at `[start, end)` in `bodyMarkdown`, cleaning up empty block artifacts on deletion.
 */
export function applyMarkdownRangePatch(
  markdown: string,
  start: number,
  end: number,
  replacement: string,
): string {
  const before = markdown.slice(0, start);
  const after = markdown.slice(end);

  if (replacement === '') {
    // Check if removing this leaves an empty heading / list prefix or empty paragraph line
    const lineStart = before.lastIndexOf('\n') + 1;
    const linePrefix = before.slice(lineStart);
    const nextNl = after.indexOf('\n');
    const lineSuffix = nextNl === -1 ? after : after.slice(0, nextNl);

    const remainingLine = `${linePrefix}${lineSuffix}`.trim();
    const isEmptySyntaxOnly =
      remainingLine === '' ||
      /^#{1,6}$/.test(remainingLine) ||
      /^(?:[-*+]|\d+[.)])$/.test(remainingLine) ||
      /^>$/.test(remainingLine);

    if (isEmptySyntaxOnly) {
      const cutAfter = nextNl === -1 ? after.length : nextNl + 1;
      const combined = `${markdown.slice(0, lineStart)}${after.slice(cutAfter)}`;
      return combined.replace(/\n{3,}/g, '\n\n').trim();
    }

    // Collapse double spaces left around deleted phrase
    if (before.endsWith(' ') && after.startsWith(' ')) {
      return `${before}${after.slice(1)}`;
    }
    return `${before}${after}`;
  }

  return `${before}${replacement}${after}`;
}

/**
 * Splits a single GFM table row line into cell spans (respecting escaped `\|`).
 */
function splitTableRowCells(line: string, lineAbsStart: number): ParsedMarkdownTableCell[] {
  const pipePositions: number[] = [];
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === '\\') {
      i += 1;
      continue;
    }
    if (line[i] === '|') {
      pipePositions.push(i);
    }
  }

  const trimmed = line.trim();
  const hasLeadingPipe = trimmed.startsWith('|');
  const hasTrailingPipe = trimmed.endsWith('|') && !trimmed.endsWith('\\|');

  const segments: Array<{ start: number; end: number }> = [];
  if (pipePositions.length === 0) {
    segments.push({ start: 0, end: line.length });
  } else {
    let prev = hasLeadingPipe ? pipePositions[0]! + 1 : 0;
    const startPipeIdx = hasLeadingPipe ? 1 : 0;
    const endPipeIdx = hasTrailingPipe ? pipePositions.length - 1 : pipePositions.length;

    for (let p = startPipeIdx; p < endPipeIdx; p += 1) {
      segments.push({ start: prev, end: pipePositions[p]! });
      prev = pipePositions[p]! + 1;
    }
    if (hasTrailingPipe) {
      segments.push({ start: prev, end: pipePositions[pipePositions.length - 1]! });
    } else if (prev <= line.length) {
      segments.push({ start: prev, end: line.length });
    }
  }

  return segments.map((seg) => {
    const rawSeg = line.slice(seg.start, seg.end);
    const leadingWs = rawSeg.length - rawSeg.trimStart().length;
    const trailingWs = rawSeg.length - rawSeg.trimEnd().length;
    const trimmedLen = Math.max(0, rawSeg.length - leadingWs - trailingWs);
    const contentStart = lineAbsStart + seg.start + leadingWs;
    const contentEnd = contentStart + trimmedLen;
    return {
      rawStart: contentStart,
      rawEnd: contentEnd,
      rawText: rawSeg.trim(),
    };
  });
}

export function parseMarkdownTableByIndex(
  bodyMarkdown: string,
  tableIndex: number,
): ParsedMarkdownTable | null {
  const blocks = parseMarkdownBlocks(bodyMarkdown);
  const tableBlock = blocks.find((b) => b.kind === 'table' && b.tableIndex === tableIndex);
  if (!tableBlock) return null;

  const lines = splitLineSpans(tableBlock.raw);
  if (lines.length < 2) return null;

  const headers = splitTableRowCells(lines[0]!.text, tableBlock.start + lines[0]!.start);
  const sepCells = splitTableRowCells(lines[1]!.text, tableBlock.start + lines[1]!.start);
  const alignments = sepCells.map((c) => c.rawText || '---');

  const rows: ParsedMarkdownTableCell[][] = [];
  for (let r = 2; r < lines.length; r += 1) {
    if (lines[r]!.text.trim() === '') continue;
    rows.push(splitTableRowCells(lines[r]!.text, tableBlock.start + lines[r]!.start));
  }

  return {
    blockStart: tableBlock.start,
    blockEnd: tableBlock.end,
    headers,
    alignments,
    rows,
  };
}

/**
 * Escapes raw pipes and newlines so table cell edits can never break GFM table syntax.
 */
export function sanitizeTableCellMarkdown(raw: string): string {
  return raw
    .replace(/\r?\n/g, '<br>')
    .replace(/(^|[^\\])\|/g, '$1\\|')
    .trim();
}

export function serializeMarkdownTable(
  headers: string[],
  alignments: string[],
  rows: string[][],
): string {
  const colCount = Math.max(
    headers.length,
    alignments.length,
    ...rows.map((r) => r.length),
    1,
  );
  const padRow = (cells: string[], fallback = '') =>
    Array.from({ length: colCount }, (_, idx) => sanitizeTableCellMarkdown(cells[idx] ?? fallback));

  const headerLine = `| ${padRow(headers).join(' | ')} |`;
  const sepLine = `| ${Array.from({ length: colCount }, (_, idx) => {
    const a = (alignments[idx] ?? '---').trim();
    return /^:?-+:?$/.test(a) ? a : '---';
  }).join(' | ')} |`;
  const bodyLines = rows.map((r) => `| ${padRow(r).join(' | ')} |`);
  return [headerLine, sepLine, ...bodyLines].join('\n');
}

export function locateTableCellSelection(
  bodyMarkdown: string,
  input: TableCellSelectionInput,
): TextRangeMatch | null {
  const parsed = parseMarkdownTableByIndex(bodyMarkdown, input.tableIndex);
  if (!parsed) return null;

  const targetRow = input.rowIndex === 0 ? parsed.headers : parsed.rows[input.rowIndex - 1];
  const cell = targetRow?.[input.cellIndex];
  if (!cell) return null;

  const map = buildInlinePlainMap(cell.rawText);
  if (map.plain.length === 0) {
    return {
      start: cell.rawStart,
      end: cell.rawEnd,
      rawSlice: cell.rawText,
      plainSlice: '',
    };
  }

  const aligned = alignRangeToPlainMap(
    map.plain,
    map.plain,
    input.startInCell,
    input.endInCell,
    input.selectedText,
  );
  if (!aligned) {
    // Fallback to whole cell
    return {
      start: cell.rawStart,
      end: cell.rawEnd,
      rawSlice: cell.rawText,
      plainSlice: map.plain,
    };
  }

  const localRange = mapPlainRangeToMarkdownRange(
    cell.rawText,
    aligned.plainStart,
    aligned.plainEnd,
  );
  if (!localRange) return null;

  const absStart = cell.rawStart + localRange.start;
  const absEnd = cell.rawStart + localRange.end;
  return {
    start: absStart,
    end: absEnd,
    rawSlice: bodyMarkdown.slice(absStart, absEnd),
    plainSlice: localRange.plainSlice,
  };
}

/**
 * Locates a text selection inside a ```chart block (by chartIndex + DOM role hint).
 * Falls back cleanly to block-editor mode when the selection maps to computed SVG axes or is ambiguous.
 */
export function locateChartSelection(
  bodyMarkdown: string,
  input: ChartSelectionInput,
): ChartSelectionLocateResult | null {
  const blocks = parseMarkdownBlocks(bodyMarkdown);
  const chartBlock = blocks.find((b) => b.kind === 'chart' && b.chartIndex === input.chartIndex);
  if (
    !chartBlock ||
    chartBlock.chartBodyStart === undefined ||
    chartBlock.chartBodyEnd === undefined ||
    chartBlock.chartRawBody === undefined
  ) {
    return null;
  }

  const baseResult: ChartSelectionLocateResult = {
    matched: false,
    chartBlockStart: chartBlock.start,
    chartBlockEnd: chartBlock.end,
    chartBodyStart: chartBlock.chartBodyStart,
    chartBodyEnd: chartBlock.chartBodyEnd,
    chartRawBody: chartBlock.chartRawBody,
    fallbackToBlockEditor: true,
  };

  let needle = normalizePlainForMatch(input.selectedText);
  if (!needle) return baseResult;

  // Strip rendered UI prefixes (`단위: `, `출처: `) so chart DSL values match cleanly
  if (input.roleHint === 'unit') {
    needle = needle.replace(/^단위:\s*/, '').trim();
  } else if (input.roleHint === 'source') {
    needle = needle.replace(/^출처:\s*/, '').trim();
  }
  if (!needle) return baseResult;

  const body = chartBlock.chartRawBody;
  const bodyAbsStart = chartBlock.chartBodyStart;
  const lines = splitLineSpans(body);

  const findInSegment = (segText: string, segAbsStart: number): { start: number; end: number } | null => {
    const idx = segText.indexOf(needle);
    if (idx !== -1) {
      return { start: segAbsStart + idx, end: segAbsStart + idx + needle.length };
    }
    // Numeric formatting fallback (e.g. rendered `1,250` vs raw `1250`)
    const deComma = needle.replace(/,/g, '');
    if (deComma !== needle) {
      const numIdx = segText.indexOf(deComma);
      if (numIdx !== -1) {
        return { start: segAbsStart + numIdx, end: segAbsStart + numIdx + deComma.length };
      }
    }
    return null;
  };

  const makeMatch = (start: number, end: number): ChartSelectionLocateResult => ({
    ...baseResult,
    matched: true,
    rangeStart: start,
    rangeEnd: end,
    rawSlice: bodyMarkdown.slice(start, end),
    fallbackToBlockEditor: false,
  });

  const hint = input.roleHint ?? 'unknown';
  const isAlt = input.loopMode === 'alt';

  // 1. Metadata header lines (title, unit, source, note, legend/series, modes, center, external)
  const metaKeyForHint: Partial<Record<ChartRoleHint, string>> = {
    title: 'title',
    unit: 'unit',
    source: 'source',
    note: 'note',
    legend: 'series',
    'loop-tab': 'modes',
    'loop-center': 'center',
    'loop-external': 'external',
  };

  const targetMetaKey = metaKeyForHint[hint];
  if (targetMetaKey) {
    for (const ln of lines) {
      const colonIdx = ln.text.indexOf(':');
      if (colonIdx <= 0) continue;
      const key = ln.text.slice(0, colonIdx).trim().toLowerCase();
      if (key !== targetMetaKey) continue;
      const valStart = colonIdx + 1;
      const valText = ln.text.slice(valStart);
      if (targetMetaKey === 'note' && isAlt) {
        const altMatch = /\|\s*alt\s*=\s*(.*)$/i.exec(valText);
        if (altMatch) {
          const altRel = valText.indexOf(altMatch[1]!, altMatch.index);
          const hit = findInSegment(altMatch[1]!, bodyAbsStart + ln.start + valStart + altRel);
          if (hit) return makeMatch(hit.start, hit.end);
        }
      }
      const hit = findInSegment(valText, bodyAbsStart + ln.start + valStart);
      if (hit) return makeMatch(hit.start, hit.end);
    }
  }

  // 2. Data / Loop rows
  const META_KEYS = new Set([
    'type',
    'title',
    'unit',
    'note',
    'source',
    'series',
    'baseline',
    'modes',
    'center',
    'external',
  ]);

  const dataLineHits: Array<{ start: number; end: number; priority: number }> = [];

  for (const ln of lines) {
    const trimmed = ln.text.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const colonIdx = ln.text.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = ln.text.slice(0, colonIdx).trim();
    if (META_KEYS.has(key.toLowerCase())) continue;

    if (hint === 'bar-label' || hint === 'loop-node-title') {
      const hit = findInSegment(ln.text.slice(0, colonIdx), bodyAbsStart + ln.start);
      if (hit) dataLineHits.push({ ...hit, priority: 10 });
      continue;
    }

    const valPart = ln.text.slice(colonIdx + 1);
    const valAbsStart = bodyAbsStart + ln.start + colonIdx + 1;

    if (hint === 'bar-value') {
      // Prefer display= when present, else numeric value before first pipe
      const dispMatch = /display\s*=\s*([^|]+)/i.exec(valPart);
      if (dispMatch) {
        const dispValStart = dispMatch.index + dispMatch[0].indexOf(dispMatch[1]!);
        const hit = findInSegment(dispMatch[1]!, valAbsStart + dispValStart);
        if (hit) {
          dataLineHits.push({ ...hit, priority: 10 });
          continue;
        }
      }
      const firstPipe = valPart.indexOf('|');
      const primaryVal = firstPipe === -1 ? valPart : valPart.slice(0, firstPipe);
      const hit = findInSegment(primaryVal, valAbsStart);
      if (hit) dataLineHits.push({ ...hit, priority: 10 });
      continue;
    }

    if (
      hint === 'loop-node-desc' ||
      hint === 'loop-tag' ||
      hint === 'loop-arrow'
    ) {
      const fieldPattern =
        hint === 'loop-node-desc'
          ? isAlt
            ? /alt_desc\s*=\s*([^|]+)/i
            : null
          : hint === 'loop-tag'
            ? isAlt
              ? /alt_tag\s*=\s*([^|]+)/i
              : /(?:^|\|)\s*tag\s*=\s*([^|]+)/i
            : isAlt
              ? /alt_arrow\s*=\s*([^|]+)/i
              : /(?:^|\|)\s*arrow\s*=\s*([^|]+)/i;

      if (fieldPattern) {
        const m = fieldPattern.exec(valPart);
        if (m && m[1]) {
          const relStart = m.index + m[0].indexOf(m[1]);
          const hit = findInSegment(m[1], valAbsStart + relStart);
          if (hit) {
            dataLineHits.push({ ...hit, priority: 10 });
            continue;
          }
        }
      } else if (hint === 'loop-node-desc' && !isAlt) {
        const firstPipe = valPart.indexOf('|');
        const descPart = firstPipe === -1 ? valPart : valPart.slice(0, firstPipe);
        const hit = findInSegment(descPart, valAbsStart);
        if (hit) {
          dataLineHits.push({ ...hit, priority: 10 });
          continue;
        }
      }
    }

    // Generic fallback search inside line
    const anyHit = findInSegment(ln.text, bodyAbsStart + ln.start);
    if (anyHit) {
      dataLineHits.push({ ...anyHit, priority: 1 });
    }
  }

  if (dataLineHits.length === 1) {
    return makeMatch(dataLineHits[0]!.start, dataLineHits[0]!.end);
  }
  const highPriority = dataLineHits.filter((h) => h.priority >= 10);
  if (highPriority.length === 1) {
    return makeMatch(highPriority[0]!.start, highPriority[0]!.end);
  }

  // Last resort for svg-text or unknown: unique occurrence anywhere in chart body
  if (hint === 'svg-text' || hint === 'unknown') {
    const allMatches: Array<{ start: number; end: number }> = [];
    for (const ln of lines) {
      const hit = findInSegment(ln.text, bodyAbsStart + ln.start);
      if (hit) allMatches.push(hit);
    }
    if (allMatches.length === 1) {
      return makeMatch(allMatches[0]!.start, allMatches[0]!.end);
    }
  }

  return baseResult;
}

/**
 * Parses raw ```chart body into an editable structured draft for all 5 chart types.
 */
export function parseChartBlockForEditor(rawBody: string): EditableChartDraft {
  const draft: EditableChartDraft = {
    type: 'bar',
    title: '',
    unit: '',
    unitRight: '',
    note: '',
    altNote: '',
    source: '',
    baselineValue: '',
    baselineLabel: '',
    series: [],
    points: [],
    modes: ['기본 흐름', '전환 시'],
    center: '',
    altCenter: '',
    externalLabel: '',
    externalDesc: '',
    externalStatus: '',
    externalAltStatus: '',
    loopNodes: [],
  };

  const lines = (rawBody || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const dataRows: Array<{ label: string; rawVal: string }> = [];

  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim();
    const keyLower = key.toLowerCase();

    if (keyLower === 'type') {
      const t = val.toLowerCase();
      if (t === 'bar' || t === 'line' || t === 'multi-line' || t === 'log-bar' || t === 'loop') {
        draft.type = t;
      }
      continue;
    }
    if (keyLower === 'title') {
      draft.title = val;
      continue;
    }
    if (keyLower === 'unit' || keyLower === 'unit_left' || keyLower === 'left_unit') {
      draft.unit = val;
      continue;
    }
    if (keyLower === 'unit_right' || keyLower === 'right_unit') {
      draft.unitRight = val;
      continue;
    }
    if (keyLower === 'source') {
      draft.source = val;
      continue;
    }
    if (keyLower === 'note') {
      const segs = val.split('|').map((s) => s.trim());
      draft.note = segs[0] ?? '';
      for (const seg of segs.slice(1)) {
        const eq = seg.indexOf('=');
        if (eq > 0 && seg.slice(0, eq).trim().toLowerCase() === 'alt') {
          draft.altNote = seg.slice(eq + 1).trim();
        }
      }
      continue;
    }
    if (keyLower === 'baseline') {
      const segs = val.split('|').map((s) => s.trim());
      draft.baselineValue = segs[0] ?? '';
      for (const seg of segs.slice(1)) {
        const eq = seg.indexOf('=');
        if (eq > 0 && seg.slice(0, eq).trim().toLowerCase() === 'label') {
          draft.baselineLabel = seg.slice(eq + 1).trim();
        }
      }
      continue;
    }
    if (keyLower === 'series') {
      const defaultTones: EditableChartTone[] = ['primary', 'pressure', 'teal', 'watch'];
      draft.series = val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
        .map((entry, idx) => {
          const segs = entry.split('|').map((p) => p.trim());
          let tone: EditableChartTone = defaultTones[idx % defaultTones.length]!;
          let axis: EditableChartAxis = 'left';
          for (const seg of segs.slice(1)) {
            const eq = seg.indexOf('=');
            if (eq <= 0) continue;
            const k = seg.slice(0, eq).trim().toLowerCase();
            const v = seg.slice(eq + 1).trim().toLowerCase();
            if (k === 'tone') {
              const cand = v as EditableChartTone;
              if (VALID_TONES.has(cand)) tone = cand;
            } else if (k === 'axis' && (v === 'right' || v === 'r')) {
              axis = 'right';
            }
          }
          return { label: segs[0] ?? '', tone, axis };
        });
      continue;
    }
    if (keyLower === 'modes') {
      const parts = val
        .split(/[,|]/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length >= 2) {
        draft.modes = [parts[0]!, parts[1]!];
      }
      continue;
    }
    if (keyLower === 'center') {
      const segs = val.split('|').map((s) => s.trim());
      draft.center = segs[0] ?? '';
      for (const seg of segs.slice(1)) {
        const eq = seg.indexOf('=');
        if (eq > 0 && seg.slice(0, eq).trim().toLowerCase() === 'alt') {
          draft.altCenter = seg.slice(eq + 1).trim();
        }
      }
      continue;
    }
    if (keyLower === 'external') {
      const segs = val.split('|').map((s) => s.trim());
      draft.externalLabel = segs[0] ?? '';
      const descParts: string[] = [];
      for (const seg of segs.slice(1)) {
        const eq = seg.indexOf('=');
        if (eq > 0) {
          const k = seg.slice(0, eq).trim().toLowerCase();
          const v = seg.slice(eq + 1).trim();
          if (k === 'status') draft.externalStatus = v;
          else if (k === 'alt_status') draft.externalAltStatus = v;
          else if (k === 'arrow') draft.externalArrow = v;
          else if (k === 'alt_arrow') draft.externalAltArrow = v;
        } else if (seg) {
          descParts.push(seg);
        }
      }
      draft.externalDesc = descParts.join(' · ');
      continue;
    }

    dataRows.push({ label: key, rawVal: val });
  }

  if (draft.type === 'line' && draft.series.length >= 2) {
    draft.type = 'multi-line';
  }

  if (draft.type === 'loop') {
    draft.loopNodes = dataRows.slice(0, 4).map((row) => {
      const segs = row.rawVal.split('|').map((s) => s.trim());
      const node: EditableLoopNodeRow = {
        title: row.label,
        desc: segs[0] ?? '',
        tag: '',
        arrow: '',
        tone: 'primary',
        altDesc: '',
        altTag: '',
        altArrow: '',
        altTone: '',
      };
      for (const seg of segs.slice(1)) {
        const eq = seg.indexOf('=');
        if (eq <= 0) continue;
        const k = seg.slice(0, eq).trim().toLowerCase();
        const v = seg.slice(eq + 1).trim();
        if (k === 'tag') node.tag = v;
        else if (k === 'arrow') node.arrow = v;
        else if (k === 'tone' && VALID_TONES.has(v.toLowerCase() as EditableChartTone)) {
          node.tone = v.toLowerCase() as EditableChartTone;
        } else if (k === 'alt_desc') node.altDesc = v;
        else if (k === 'alt_tag') node.altTag = v;
        else if (k === 'alt_arrow') node.altArrow = v;
        else if (k === 'alt_tone' && VALID_TONES.has(v.toLowerCase() as EditableChartTone)) {
          node.altTone = v.toLowerCase() as EditableChartTone;
        }
      }
      return node;
    });
  } else if (draft.type === 'multi-line') {
    const seriesLen = Math.max(2, draft.series.length);
    draft.points = dataRows.map((row) => {
      const tokens = row.rawVal.includes('|')
        ? row.rawVal.split('|').map((t) => t.trim())
        : row.rawVal.split(',').map((t) => t.trim());
      return {
        label: row.label,
        value: tokens[0] ?? '',
        values: Array.from({ length: seriesLen }, (_, idx) => tokens[idx] ?? '-'),
      };
    });
  } else {
    draft.points = dataRows.map((row) => {
      const segs = row.rawVal.split('|').map((s) => s.trim());
      const pt: EditableChartPointRow = {
        label: row.label,
        value: segs[0] ?? '',
        display: '',
        badge: '',
        sub: '',
        tone: '',
        group: '',
      };
      for (const seg of segs.slice(1)) {
        const eq = seg.indexOf('=');
        if (eq <= 0) continue;
        const k = seg.slice(0, eq).trim().toLowerCase();
        const v = seg.slice(eq + 1).trim();
        if (k === 'display') pt.display = v;
        else if (k === 'badge') pt.badge = v;
        else if (k === 'sub') pt.sub = v;
        else if (k === 'group') pt.group = v;
        else if (k === 'tone' && VALID_TONES.has(v.toLowerCase() as EditableChartTone)) {
          pt.tone = v.toLowerCase() as EditableChartTone;
        }
      }
      return pt;
    });
  }

  return draft;
}

/**
 * Serializes a structured chart draft back into clean ```chart DSL lines (body only, without fences).
 */
export function serializeChartBlockFromEditor(draft: EditableChartDraft): string {
  const out: string[] = [];
  out.push(`type: ${draft.type}`);
  if (draft.title.trim()) out.push(`title: ${draft.title.trim()}`);
  if (draft.type !== 'loop' && draft.unit.trim()) out.push(`unit: ${draft.unit.trim()}`);
  if (draft.type === 'multi-line' && draft.unitRight.trim()) {
    out.push(`unit_right: ${draft.unitRight.trim()}`);
  }

  if (draft.type === 'multi-line' && draft.series.length >= 2) {
    const seriesStr = draft.series
      .map((s) => `${s.label.trim()} | tone=${s.tone}${s.axis === 'right' ? ' | axis=right' : ''}`)
      .join(', ');
    out.push(`series: ${seriesStr}`);
  }

  if (draft.baselineValue.trim()) {
    const bLine = draft.baselineLabel.trim()
      ? `${draft.baselineValue.trim()} | label=${draft.baselineLabel.trim()}`
      : draft.baselineValue.trim();
    out.push(`baseline: ${bLine}`);
  }

  if (draft.type === 'loop') {
    if (draft.center.trim() || draft.altCenter.trim()) {
      const cLine = draft.altCenter.trim()
        ? `${draft.center.trim() || '순환'} | alt=${draft.altCenter.trim()}`
        : draft.center.trim();
      out.push(`center: ${cLine}`);
    }
    if (draft.modes[0].trim() && draft.modes[1].trim()) {
      out.push(`modes: ${draft.modes[0].trim()}, ${draft.modes[1].trim()}`);
    }
    if (draft.externalLabel.trim()) {
      const extParts = [draft.externalLabel.trim()];
      if (draft.externalDesc.trim()) extParts.push(draft.externalDesc.trim());
      if (draft.externalStatus.trim()) extParts.push(`status=${draft.externalStatus.trim()}`);
      if (draft.externalAltStatus.trim()) {
        extParts.push(`alt_status=${draft.externalAltStatus.trim()}`);
      }
      if (draft.externalArrow?.trim()) extParts.push(`arrow=${draft.externalArrow.trim()}`);
      if (draft.externalAltArrow?.trim()) {
        extParts.push(`alt_arrow=${draft.externalAltArrow.trim()}`);
      }
      out.push(`external: ${extParts.join(' | ')}`);
    }
    for (const node of draft.loopNodes) {
      if (!node.title.trim() || !node.desc.trim()) continue;
      const parts = [node.desc.trim()];
      if (node.tag.trim()) parts.push(`tag=${node.tag.trim()}`);
      if (node.tone) parts.push(`tone=${node.tone}`);
      if (node.arrow.trim()) parts.push(`arrow=${node.arrow.trim()}`);
      if (node.altTag.trim()) parts.push(`alt_tag=${node.altTag.trim()}`);
      if (node.altDesc.trim()) parts.push(`alt_desc=${node.altDesc.trim()}`);
      if (node.altArrow.trim()) parts.push(`alt_arrow=${node.altArrow.trim()}`);
      if (node.altTone) parts.push(`alt_tone=${node.altTone}`);
      out.push(`${node.title.trim()}: ${parts.join(' | ')}`);
    }
  } else if (draft.type === 'multi-line') {
    for (const pt of draft.points) {
      if (!pt.label.trim()) continue;
      const vals = (pt.values ?? [pt.value]).map((v) => v.trim() || '-');
      out.push(`${pt.label.trim()}: ${vals.join(' | ')}`);
    }
  } else {
    for (const pt of draft.points) {
      if (!pt.label.trim() || !pt.value.trim()) continue;
      const parts = [pt.value.trim()];
      if (pt.badge?.trim()) parts.push(`badge=${pt.badge.trim()}`);
      if (pt.sub?.trim()) parts.push(`sub=${pt.sub.trim()}`);
      if (pt.display?.trim()) parts.push(`display=${pt.display.trim()}`);
      if (pt.tone) parts.push(`tone=${pt.tone}`);
      if (pt.group?.trim()) parts.push(`group=${pt.group.trim()}`);
      out.push(`${pt.label.trim()}: ${parts.join(' | ')}`);
    }
  }

  if (draft.note.trim() || draft.altNote.trim()) {
    const noteLine =
      draft.type === 'loop' && draft.altNote.trim()
        ? `${draft.note.trim()} | alt=${draft.altNote.trim()}`
        : draft.note.trim();
    if (noteLine) out.push(`note: ${noteLine}`);
  }
  if (draft.source.trim()) out.push(`source: ${draft.source.trim()}`);

  return out.join('\n');
}

/**
 * Replaces a selected range inside a plain text field (title, summary, scenario, checkpoint, followup, etc.).
 */
export function patchPlainFieldText(
  sourceText: string,
  startOffset: number,
  endOffset: number,
  replacement: string,
): string {
  const safeStart = Math.max(0, Math.min(sourceText.length, startOffset));
  const safeEnd = Math.max(safeStart, Math.min(sourceText.length, endOffset));
  const before = sourceText.slice(0, safeStart);
  const after = sourceText.slice(safeEnd);

  if (replacement === '') {
    if (before.endsWith(' ') && after.startsWith(' ')) {
      return `${before}${after.slice(1)}`.trim();
    }
    return `${before}${after}`.trim();
  }
  return `${before}${replacement}${after}`;
}
