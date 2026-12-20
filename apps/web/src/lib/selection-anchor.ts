/**
 * Browser selection inspector for drag-to-edit inline commenting.
 * Captures a durable snapshot of the user's text selection (field, block, table cell, or chart role)
 * so tapping a floating Edit chip on mobile never loses the selection anchor.
 */
import type { ChartRoleHint, ProseSelectionInput } from './inline-markdown-patch.js';

export interface SimpleRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface PlainFieldSelection {
  kind: 'plain_field';
  fieldKey: string;
  fieldLabel: string;
  selectedText: string;
  startOffset: number;
  endOffset: number;
  rect: SimpleRect;
}

export interface BodyProseSelection {
  kind: 'body_prose';
  fieldLabel: string;
  selectedText: string;
  proseInput: ProseSelectionInput;
  rect: SimpleRect;
}

export interface BodyTableCellSelection {
  kind: 'body_table_cell';
  fieldLabel: string;
  tableIndex: number;
  rowIndex: number;
  cellIndex: number;
  selectedText: string;
  startInCell: number;
  endInCell: number;
  rect: SimpleRect;
}

export interface BodyChartSelection {
  kind: 'body_chart';
  fieldLabel: string;
  chartIndex: number;
  roleHint: ChartRoleHint;
  loopMode: 'base' | 'alt';
  selectedText: string;
  rect: SimpleRect;
}

export type CapturedSelection =
  | PlainFieldSelection
  | BodyProseSelection
  | BodyTableCellSelection
  | BodyChartSelection;

const PROSE_BLOCK_SELECTOR = 'h1, h2, h3, h4, p, li, blockquote';

function nodeToElement(node: Node | null): Element | null {
  if (!node) return null;
  if (node.nodeType === Node.ELEMENT_NODE) return node as Element;
  return node.parentElement;
}

function getFieldLabel(fieldKey: string): string {
  if (fieldKey === 'title') return '제목';
  if (fieldKey === 'summary') return '부제 · 요약';
  if (fieldKey === 'sourceName') return '출처 이름';
  if (fieldKey === 'sourceFactSummary') return '출처 요약';
  if (fieldKey === 'surfaceNews') return '1단계 표면 뉴스';
  if (fieldKey === 'hiddenMechanism') return '2단계 이면 원인';
  if (fieldKey === 'secondOrderImpact') return '3단계 2차 영향';
  if (fieldKey === 'baseScenario') return '기본 시나리오';
  if (fieldKey === 'counterScenario') return '반대 시나리오';
  if (fieldKey === 'biasNote') return '주의할 점';
  if (fieldKey === 'editorNote') return '에디터 메모';
  if (fieldKey.startsWith('checkpoint:')) {
    const parts = fieldKey.split(':');
    const idx = /^\d+$/.test(parts[1] ?? '') ? Number.parseInt(parts[1]!, 10) : 0;
    const num = idx + 1;
    return parts[2] === 'note' ? `체크포인트 ${num} 메모` : `체크포인트 ${num}`;
  }
  if (fieldKey.startsWith('followup:')) {
    const parts = fieldKey.split(':');
    const idx = /^\d+$/.test(parts[1] ?? '') ? Number.parseInt(parts[1]!, 10) : 0;
    const num = idx + 1;
    if (parts[2] === 'date') return `이어지는 글 ${num} 날짜`;
    if (parts[2] === 'tag') return `이어지는 글 ${num} 태그`;
    return `이어지는 글 ${num}`;
  }
  return '글 수정';
}

function getSafeRangeRect(range: Range): SimpleRect | null {
  const rect = range.getBoundingClientRect();
  if (rect && (rect.width > 0 || rect.height > 0)) {
    return {
      top: rect.top,
      left: rect.left,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    };
  }
  const clientRects = range.getClientRects();
  const first = clientRects.length > 0 ? clientRects[0] : null;
  if (first && (first.width > 0 || first.height > 0)) {
    return {
      top: first.top,
      left: first.left,
      right: first.right,
      bottom: first.bottom,
      width: first.width,
      height: first.height,
    };
  }
  return null;
}

/**
 * Computes the plain-text character offset of `(targetNode, targetOffset)` inside `container`,
 * working reliably across nested inline elements like `<strong>`, `<u>`, `<a>`, and `.usd-krw-term`.
 */
export function computeTextOffsetWithinElement(
  container: Element,
  targetNode: Node,
  targetOffset: number,
): number {
  try {
    const preRange = document.createRange();
    preRange.selectNodeContents(container);
    preRange.setEnd(targetNode, targetOffset);
    return preRange.toString().length;
  } catch {
    return 0;
  }
}

function detectChartRoleHint(el: Element, chartEl: HTMLElement): ChartRoleHint {
  if (el.closest('.editorial-chart-title')) return 'title';
  if (el.closest('.editorial-chart-unit')) return 'unit';
  if (el.closest('.editorial-chart-legend')) return 'legend';
  if (el.closest('.editorial-bar-label')) return 'bar-label';
  if (el.closest('.editorial-bar-value')) return 'bar-value';
  if (el.closest('.editorial-loop-node-title')) return 'loop-node-title';
  if (el.closest('.editorial-loop-node-desc')) return 'loop-node-desc';
  if (el.closest('.editorial-loop-tag')) return 'loop-tag';
  if (el.closest('.editorial-loop-arrow-label')) return 'loop-arrow';
  if (el.closest('.editorial-loop-external')) return 'loop-external';
  if (el.closest('.editorial-loop-tab')) return 'loop-tab';
  if (el.closest('.editorial-loop-center')) return 'loop-center';

  const sourceWrap = el.closest('.editorial-chart-source');
  if (sourceWrap) {
    const txt = (el.textContent ?? '').trim();
    if (txt.startsWith('출처:') || sourceWrap.textContent?.trim().startsWith('출처:')) {
      const span = el.closest('span');
      if (span && span.textContent?.trim().startsWith('출처:')) return 'source';
      if (!span && (sourceWrap.textContent ?? '').trim().startsWith('출처:')) return 'source';
    }
    return 'note';
  }

  if (el.closest('svg') && chartEl.contains(el)) return 'svg-text';
  return 'unknown';
}

function getAllProseBlocks(bodyEl: HTMLElement): HTMLElement[] {
  const result: HTMLElement[] = [];
  const candidates = Array.from(bodyEl.querySelectorAll<HTMLElement>(PROSE_BLOCK_SELECTOR));
  for (const el of candidates) {
    if (el.closest('[data-md-chart-index], [data-md-table-index], [data-inline-editor-ui]')) {
      continue;
    }
    // Avoid double-counting `<p>` inside `<blockquote>` when blockquote itself is included
    if (el.tagName.toLowerCase() === 'p' && el.closest('blockquote')) {
      continue;
    }
    result.push(el);
  }
  return result;
}

function findClosestProseBlock(el: Element | null, bodyEl: HTMLElement): HTMLElement | null {
  if (!el || !bodyEl.contains(el)) return null;
  let curr: Element | null = el.closest(PROSE_BLOCK_SELECTOR);
  if (!curr || !bodyEl.contains(curr)) return null;
  if (curr.tagName.toLowerCase() === 'p') {
    const bq = curr.closest('blockquote');
    if (bq && bodyEl.contains(bq)) curr = bq;
  }
  if (curr.closest('[data-md-chart-index], [data-md-table-index], [data-inline-editor-ui]')) {
    return null;
  }
  return curr as HTMLElement;
}

function getTableRowIndex(cell: HTMLTableCellElement, tableEl: HTMLTableElement): number {
  const row = cell.closest('tr');
  if (!row) return 0;
  const allRows = Array.from(tableEl.querySelectorAll('tr'));
  return Math.max(0, allRows.indexOf(row));
}

export function captureEditableSelection(
  selection: Selection | null,
): CapturedSelection | null {
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;

  const selectedText = selection.toString();
  if (!selectedText.trim()) return null;

  const range = selection.getRangeAt(0);
  const startEl = nodeToElement(range.startContainer);
  const endEl = nodeToElement(range.endContainer);
  if (!startEl || !endEl) return null;

  // Never trigger inside the editor modal, inline popover, or floating triggers
  if (
    startEl.closest('[data-inline-editor-ui], [data-testid="briefing-inline-editor"]') ||
    endEl.closest('[data-inline-editor-ui], [data-testid="briefing-inline-editor"]')
  ) {
    return null;
  }

  const rect = getSafeRangeRect(range);
  if (!rect) return null;

  // 1. Plain editable field (`[data-editable-field]`)
  const startField = startEl.closest<HTMLElement>('[data-editable-field]');
  const endField = endEl.closest<HTMLElement>('[data-editable-field]');
  if (startField && startField === endField) {
    const fieldKey = startField.dataset.editableField ?? '';
    if (!fieldKey) return null;
    const startOffset = computeTextOffsetWithinElement(
      startField,
      range.startContainer,
      range.startOffset,
    );
    const endOffset = computeTextOffsetWithinElement(
      startField,
      range.endContainer,
      range.endOffset,
    );
    if (endOffset <= startOffset) return null;
    return {
      kind: 'plain_field',
      fieldKey,
      fieldLabel: getFieldLabel(fieldKey),
      selectedText,
      startOffset,
      endOffset,
      rect,
    };
  }

  // 2. Article markdown body (`[data-article-body]`)
  const startBody = startEl.closest<HTMLElement>('[data-article-body]');
  const endBody = endEl.closest<HTMLElement>('[data-article-body]');
  if (!startBody || startBody !== endBody) return null;

  // 2a. Inside an editorial chart (`[data-md-chart-index]`)
  const startChart = startEl.closest<HTMLElement>('[data-md-chart-index]');
  const endChart = endEl.closest<HTMLElement>('[data-md-chart-index]');
  if (startChart && startChart === endChart) {
    const rawChartIdx = (startChart.dataset.mdChartIndex ?? '').trim();
    if (!/^\d+$/.test(rawChartIdx)) return null;
    const chartIndex = Number.parseInt(rawChartIdx, 10);
    const roleHint = detectChartRoleHint(startEl, startChart);
    const loopMode = startChart.dataset.loopMode === 'alt' ? 'alt' : 'base';
    return {
      kind: 'body_chart',
      fieldLabel: '차트',
      chartIndex,
      roleHint,
      loopMode,
      selectedText,
      rect,
    };
  }

  // 2b. Inside a GFM table cell (`[data-md-table-index]`)
  const startTableWrap = startEl.closest<HTMLElement>('[data-md-table-index]');
  const endTableWrap = endEl.closest<HTMLElement>('[data-md-table-index]');
  if (startTableWrap && startTableWrap === endTableWrap) {
    const startCell = startEl.closest<HTMLTableCellElement>('th, td');
    const endCell = endEl.closest<HTMLTableCellElement>('th, td');
    const tableEl = startTableWrap.querySelector<HTMLTableElement>('table');
    const rawTableIdx = (startTableWrap.dataset.mdTableIndex ?? '').trim();
    const tableIndex = /^\d+$/.test(rawTableIdx) ? Number.parseInt(rawTableIdx, 10) : -1;
    if (
      !startCell ||
      startCell !== endCell ||
      !tableEl ||
      tableIndex < 0
    ) {
      return null;
    }
    const rowIndex = getTableRowIndex(startCell, tableEl);
    const cellIndex = Math.max(0, startCell.cellIndex);
    const startInCell = computeTextOffsetWithinElement(
      startCell,
      range.startContainer,
      range.startOffset,
    );
    const endInCell = computeTextOffsetWithinElement(
      startCell,
      range.endContainer,
      range.endOffset,
    );
    const rowLabel = rowIndex === 0 ? '헤더' : `${rowIndex}행`;
    return {
      kind: 'body_table_cell',
      fieldLabel: `표 · ${rowLabel} ${cellIndex + 1}열`,
      tableIndex,
      rowIndex,
      cellIndex,
      selectedText,
      startInCell,
      endInCell,
      rect,
    };
  }

  // 2c. Prose block(s) (heading, paragraph, list item, blockquote)
  const startBlock = findClosestProseBlock(startEl, startBody);
  const endBlock = findClosestProseBlock(endEl, startBody);
  if (!startBlock || !endBlock) return null;

  const allBlocks = getAllProseBlocks(startBody);
  const sIdx = allBlocks.indexOf(startBlock);
  const eIdx = allBlocks.indexOf(endBlock);
  if (sIdx === -1 || eIdx === -1 || eIdx < sIdx) return null;

  const blockText = startBlock.textContent ?? '';
  const startOffset = computeTextOffsetWithinElement(
    startBlock,
    range.startContainer,
    range.startOffset,
  );
  const blockTag = startBlock.tagName.toLowerCase();
  const beforeBlockText = sIdx > 0 ? (allBlocks[sIdx - 1]?.textContent ?? '') : undefined;
  const afterBlockText =
    sIdx + 1 < allBlocks.length ? (allBlocks[sIdx + 1]?.textContent ?? '') : undefined;

  if (startBlock === endBlock) {
    const endOffset = computeTextOffsetWithinElement(
      startBlock,
      range.endContainer,
      range.endOffset,
    );
    const label =
      blockTag === 'h2' || blockTag === 'h3'
        ? '소제목'
        : blockTag === 'blockquote'
          ? '인용문'
          : blockTag === 'li'
            ? '목록'
            : '본문';
    return {
      kind: 'body_prose',
      fieldLabel: label,
      selectedText,
      proseInput: {
        selectedText,
        blockText,
        selectionStartInBlock: startOffset,
        selectionEndInBlock: endOffset,
        blockTag,
        beforeBlockText,
        afterBlockText,
      },
      rect,
    };
  }

  const endBlockText = endBlock.textContent ?? '';
  const endOffsetInEnd = computeTextOffsetWithinElement(
    endBlock,
    range.endContainer,
    range.endOffset,
  );
  const afterEndBlockText =
    eIdx + 1 < allBlocks.length ? (allBlocks[eIdx + 1]?.textContent ?? '') : undefined;

  return {
    kind: 'body_prose',
    fieldLabel: '본문',
    selectedText,
    proseInput: {
      selectedText,
      blockText,
      selectionStartInBlock: startOffset,
      selectionEndInBlock: blockText.length,
      blockTag,
      beforeBlockText,
      afterBlockText,
      endBlockText,
      selectionEndInEndBlock: endOffsetInEnd,
      afterEndBlockText,
    },
    rect,
  };
}
