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

import {
  normalizePlainForMatch,
  parseMarkdownBlocks,
  splitLineSpans,
  type MarkdownBlockKind,
  type MarkdownSourceBlock,
} from './inline-markdown-blocks.js';
import {
  alignRangeToPlainMap,
  buildInlinePlainMap,
  mapPlainRangeToMarkdownRange,
  type TextRangeMatch,
} from './inline-markdown-inline-map.js';

export {
  normalizePlainForMatch,
  parseMarkdownBlocks,
  type MarkdownBlockKind,
  type MarkdownSourceBlock,
} from './inline-markdown-blocks.js';
export {
  buildInlinePlainMap,
  mapPlainRangeToMarkdownRange,
  type InlinePlainMap,
  type InlineWrapperSpan,
  type TextRangeMatch,
} from './inline-markdown-inline-map.js';
export {
  locateChartSelection,
  parseChartBlockForEditor,
  serializeChartBlockFromEditor,
  type ChartRoleHint,
  type ChartSelectionInput,
  type ChartSelectionLocateResult,
  type EditableChartAxis,
  type EditableChartDraft,
  type EditableChartPointRow,
  type EditableChartSeriesRow,
  type EditableChartTone,
  type EditableChartType,
  type EditableLoopNodeRow,
} from './inline-markdown-chart.js';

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
  const safeMd = typeof markdown === 'string' ? markdown : '';
  const safeReplacement = typeof replacement === 'string' ? replacement : '';
  const safeStart = Math.max(
    0,
    Math.min(safeMd.length, Number.isFinite(start) ? Math.floor(start) : 0),
  );
  const safeEnd = Math.max(
    safeStart,
    Math.min(safeMd.length, Number.isFinite(end) ? Math.floor(end) : safeStart),
  );
  const before = safeMd.slice(0, safeStart);
  const after = safeMd.slice(safeEnd);

  if (safeReplacement === '') {
    const lineStart = Math.max(before.lastIndexOf('\n'), before.lastIndexOf('\r')) + 1;
    const linePrefix = before.slice(lineStart);
    const nextLf = after.indexOf('\n');
    const nextCr = after.indexOf('\r');
    const nextBr =
      nextLf === -1 ? nextCr : nextCr === -1 ? nextLf : Math.min(nextLf, nextCr);
    const lineSuffix = nextBr === -1 ? after : after.slice(0, nextBr);

    const remainingLine = `${linePrefix}${lineSuffix}`.trim();
    const isEmptySyntaxOnly =
      remainingLine === '' ||
      /^#{1,6}$/.test(remainingLine) ||
      /^(?:[-*+]|\d+[.)])$/.test(remainingLine) ||
      /^>$/.test(remainingLine);

    if (isEmptySyntaxOnly) {
      const cutAfter =
        nextBr === -1
          ? after.length
          : after[nextBr] === '\r' && after[nextBr + 1] === '\n'
            ? nextBr + 2
            : nextBr + 1;
      const combined = `${safeMd.slice(0, lineStart)}${after.slice(cutAfter)}`;
      return combined.replace(/(?:\r\n|\r|\n){3,}/g, '\n\n').trim();
    }

    if (before.endsWith(' ') && after.startsWith(' ')) {
      return `${before}${after.slice(1)}`;
    }
    return `${before}${after}`;
  }

  return `${before}${safeReplacement}${after}`;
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

  const firstNonWsIdx = line.length - line.trimStart().length;
  const lastNonWsIdx = line.trimEnd().length - 1;
  const hasLeadingPipe = pipePositions.length > 0 && pipePositions[0] === firstNonWsIdx;
  const hasTrailingPipe =
    pipePositions.length > (hasLeadingPipe ? 1 : 0) &&
    pipePositions[pipePositions.length - 1] === lastNonWsIdx;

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
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n|\r|\n/g, '<br>')
    .replace(/(\\*)(\|)/g, (_m, slashes: string, pipe: string) =>
      slashes.length % 2 === 0 ? `${slashes}\\${pipe}` : `${slashes}${pipe}`,
    )
    .trim();
}

export function serializeMarkdownTable(
  headers: string[],
  alignments: string[],
  rows: string[][],
): string {
  const safeHeaders = Array.isArray(headers) ? headers : [];
  const safeAlignments = Array.isArray(alignments) ? alignments : [];
  const safeRows = Array.isArray(rows) ? rows.filter((r): r is string[] => Array.isArray(r)) : [];
  let colCount = Math.max(safeHeaders.length, safeAlignments.length, 1);
  for (const r of safeRows) {
    if (r.length > colCount) colCount = r.length;
  }
  const padRow = (cells: string[], fallback = '') =>
    Array.from({ length: colCount }, (_, idx) => sanitizeTableCellMarkdown(cells[idx] ?? fallback));

  const headerLine = `| ${padRow(safeHeaders).join(' | ')} |`;
  const sepLine = `| ${Array.from({ length: colCount }, (_, idx) => {
    const rawAlign = safeAlignments[idx];
    const a = (typeof rawAlign === 'string' ? rawAlign : '---').trim();
    return /^:?-+:?$/.test(a) ? a : '---';
  }).join(' | ')} |`;
  const bodyLines = safeRows.map((r) => `| ${padRow(r).join(' | ')} |`);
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
 * Replaces a selected range inside a plain text field (title, summary, scenario, checkpoint, followup, etc.).
 */
export function patchPlainFieldText(
  sourceText: string,
  startOffset: number,
  endOffset: number,
  replacement: string,
): string {
  const safeSrc = typeof sourceText === 'string' ? sourceText : '';
  const safeReplacement = typeof replacement === 'string' ? replacement : '';
  const safeStart = Math.max(
    0,
    Math.min(safeSrc.length, Number.isFinite(startOffset) ? Math.floor(startOffset) : 0),
  );
  const safeEnd = Math.max(
    safeStart,
    Math.min(safeSrc.length, Number.isFinite(endOffset) ? Math.floor(endOffset) : safeStart),
  );
  const before = safeSrc.slice(0, safeStart);
  const after = safeSrc.slice(safeEnd);

  if (safeReplacement === '') {
    if (before.endsWith(' ') && after.startsWith(' ')) {
      return `${before}${after.slice(1)}`.trim();
    }
    return `${before}${after}`.trim();
  }
  return `${before}${safeReplacement}${after}`;
}
