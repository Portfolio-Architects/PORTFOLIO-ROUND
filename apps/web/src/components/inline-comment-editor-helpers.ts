import type React from 'react';
import {
  CHECKPOINT_STATUS_LABELS,
  type CheckpointStatus,
} from '@second-order/shared/client';
import type { EditableBriefingData } from './BriefingInlineEditor.js';
import {
  locateChartSelection,
  locateProseSelection,
  locateTableCellSelection,
} from '../lib/inline-markdown-patch.js';
import type { CapturedSelection, SimpleRect } from '../lib/selection-anchor.js';

export interface LiveTocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface InlinePatchResponse {
  ok?: boolean;
  error?: string;
  bodyHtml?: string;
  toc?: LiveTocItem[];
  updatedAt?: string;
}

export type ActiveEditorSession =
  | {
      mode: 'text';
      selection: CapturedSelection;
      label: string;
      quoteText: string;
      initialValue: string;
      canFormatMarkdown: boolean;
      canDelete: boolean;
      checkpointIndex?: number;
      initialCheckpointStatus?: CheckpointStatus;
      switchableChartIndex?: number;
      switchableTableIndex?: number;
      bodyRange?: { start: number; end: number };
      plainFieldKey?: string;
      plainRange?: { start: number; end: number };
      rect: SimpleRect;
    }
  | {
      mode: 'chart_block';
      chartIndex: number;
      blockStart: number;
      blockEnd: number;
      rawBody: string;
      rect: SimpleRect;
    }
  | {
      mode: 'table_block';
      tableIndex: number;
      blockStart: number;
      blockEnd: number;
      rawTable: string;
      headers: string[];
      alignments: string[];
      rows: string[][];
      rect: SimpleRect;
    };

export interface UndoToastState {
  previous: EditableBriefingData;
  label: string;
  changedFieldKey?: string;
  bodyChanged: boolean;
}

export const CHECKPOINT_STATUS_OPTIONS: ReadonlyArray<{ value: CheckpointStatus; label: string }> = [
  { value: 'ok', label: CHECKPOINT_STATUS_LABELS.ok },
  { value: 'watch', label: CHECKPOINT_STATUS_LABELS.watch },
  { value: 'broken', label: CHECKPOINT_STATUS_LABELS.broken },
];

type SimpleBriefingStringKey =
  | 'title'
  | 'summary'
  | 'sourceName'
  | 'sourceFactSummary'
  | 'surfaceNews'
  | 'hiddenMechanism'
  | 'secondOrderImpact'
  | 'baseScenario'
  | 'counterScenario'
  | 'biasNote'
  | 'editorNote';

const SIMPLE_STRING_KEYS = new Set<string>([
  'title',
  'summary',
  'sourceName',
  'sourceFactSummary',
  'surfaceNews',
  'hiddenMechanism',
  'secondOrderImpact',
  'baseScenario',
  'counterScenario',
  'biasNote',
  'editorNote',
]);

export function checkpointColorVar(status: CheckpointStatus): string {
  if (status === 'ok') return 'var(--semantic-benefit)';
  if (status === 'broken') return 'var(--semantic-pressure)';
  return 'var(--semantic-watch)';
}

export function flashElement(el: Element | null): void {
  if (!el) return;
  el.classList.remove('inline-edit-flash');
  void (el as HTMLElement).offsetWidth;
  el.classList.add('inline-edit-flash');
  window.setTimeout(() => {
    el.classList.remove('inline-edit-flash');
  }, 1300);
}

export function getPlainFieldValue(briefing: EditableBriefingData, fieldKey: string): string {
  if (fieldKey === 'baseScenario') return briefing.baseScenario || briefing.secondOrderImpact;
  if (SIMPLE_STRING_KEYS.has(fieldKey)) {
    return briefing[fieldKey as SimpleBriefingStringKey];
  }
  if (fieldKey.startsWith('checkpoint:')) {
    const [, idxStr, prop] = fieldKey.split(':');
    const item = briefing.checkpoints[Number(idxStr)];
    if (!item) return '';
    return prop === 'note' ? (item.note ?? '') : item.label;
  }
  if (fieldKey.startsWith('followup:')) {
    const [, idxStr, prop] = fieldKey.split(':');
    const item = briefing.followupLogs[Number(idxStr)];
    if (!item) return '';
    if (prop === 'date') return item.date;
    if (prop === 'tag') return item.tag;
    return item.note;
  }
  return '';
}

export function setPlainFieldValue(
  briefing: EditableBriefingData,
  fieldKey: string,
  nextValue: string,
  nextCheckpointStatus?: CheckpointStatus,
): EditableBriefingData {
  if (SIMPLE_STRING_KEYS.has(fieldKey)) {
    return { ...briefing, [fieldKey as SimpleBriefingStringKey]: nextValue };
  }

  if (fieldKey.startsWith('checkpoint:')) {
    const [, idxStr, prop] = fieldKey.split(':');
    const idx = Number(idxStr);
    return {
      ...briefing,
      checkpoints: briefing.checkpoints.map((cp, i) =>
        i === idx
          ? {
              ...cp,
              label: prop === 'label' ? nextValue : cp.label,
              note: prop === 'note' ? nextValue : cp.note,
              status: nextCheckpointStatus ?? cp.status,
            }
          : cp,
      ),
    };
  }

  if (fieldKey.startsWith('followup:')) {
    const [, idxStr, prop] = fieldKey.split(':');
    const idx = Number(idxStr);
    return {
      ...briefing,
      followupLogs: briefing.followupLogs.map((log, i) =>
        i === idx
          ? {
              ...log,
              date: prop === 'date' ? nextValue : log.date,
              tag: prop === 'tag' ? nextValue : log.tag,
              note: prop === 'note' ? nextValue : log.note,
            }
          : log,
      ),
    };
  }

  return briefing;
}

export function getViewportRectFallback(el: Element | null): SimpleRect {
  if (el) {
    const r = el.getBoundingClientRect();
    return {
      top: r.top,
      left: r.left,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    };
  }
  return { top: 120, left: 40, right: 360, bottom: 160, width: 320, height: 40 };
}

export function getDesktopPopoverStyle(rect: SimpleRect, isBlockMode: boolean): React.CSSProperties {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const width = Math.min(isBlockMode ? 540 : 440, vw - 24);
  const estHeight = isBlockMode ? 420 : 250;
  const left = Math.max(12, Math.min(vw - width - 12, rect.left + rect.width / 2 - width / 2));

  const fitsBelow = rect.bottom + 10 + estHeight <= vh - 16;
  const fitsAbove = rect.top - 10 - estHeight >= 56;
  const top = fitsBelow
    ? rect.bottom + 10
    : fitsAbove
      ? rect.top - estHeight - 10
      : Math.max(58, Math.min(vh - estHeight - 16, (vh - estHeight) / 2));

  return {
    position: 'fixed',
    left: `${Math.round(left)}px`,
    top: `${Math.round(top)}px`,
    width: `${Math.round(width)}px`,
  };
}

export function getDesktopChipStyle(rect: SimpleRect): React.CSSProperties {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const chipW = 84;
  const left = Math.max(12, Math.min(vw - chipW - 12, rect.left + rect.width / 2 - chipW / 2));
  const fitsAbove = rect.top - 42 >= 56;
  const top = fitsAbove ? rect.top - 42 : Math.min(vh - 48, rect.bottom + 8);
  return {
    position: 'fixed',
    left: `${Math.round(left)}px`,
    top: `${Math.round(top)}px`,
  };
}

export function applyBriefingLiveDomUpdate(
  nextBriefing: EditableBriefingData,
  res: InlinePatchResponse,
  meta: { changedFieldKey?: string; bodyChanged: boolean },
  callbacks: {
    onBodyReplaced: (savedScrollY: number) => void;
  },
): void {
  const savedScrollY = window.scrollY;

  if (meta.bodyChanged && typeof res.bodyHtml === 'string') {
    const bodyEl = document.querySelector<HTMLElement>('[data-article-body]');
    if (bodyEl) {
      bodyEl.innerHTML = res.bodyHtml;
      flashElement(bodyEl);
    }
    window.dispatchEvent(
      new CustomEvent('round:briefing-body-updated', {
        detail: { toc: res.toc },
      }),
    );
    callbacks.onBodyReplaced(savedScrollY);
  }

  if (meta.changedFieldKey) {
    const fk = meta.changedFieldKey;
    if (fk === 'baseScenario' || fk === 'counterScenario' || fk === 'biasNote') {
      window.dispatchEvent(
        new CustomEvent('round:briefing-fields-updated', {
          detail: {
            baseScenario: nextBriefing.baseScenario || nextBriefing.secondOrderImpact,
            counterScenario: nextBriefing.counterScenario,
            biasNote: nextBriefing.biasNote,
          },
        }),
      );
      flashElement(document.querySelector(`[data-editable-field="${fk}"]`));
    } else {
      const targetEl = document.querySelector<HTMLElement>(`[data-editable-field="${fk}"]`);
      const nextText = getPlainFieldValue(nextBriefing, fk);
      if (targetEl) {
        targetEl.textContent = nextText;
        flashElement(targetEl);
      }
      if (fk === 'title') {
        const parts = document.title.split(' | ');
        document.title = parts.length > 1 ? `${nextText} | ${parts.slice(1).join(' | ')}` : nextText;
      }
      if (fk.startsWith('checkpoint:')) {
        const idx = Number(fk.split(':')[1]);
        const cp = nextBriefing.checkpoints[idx];
        if (cp) {
          const statusEl = document.querySelector<HTMLElement>(
            `[data-editable-checkpoint-status="${idx}"]`,
          );
          const dotEl = document.querySelector<HTMLElement>(
            `[data-editable-checkpoint-dot="${idx}"]`,
          );
          const color = checkpointColorVar(cp.status);
          if (statusEl) {
            statusEl.textContent = CHECKPOINT_STATUS_LABELS[cp.status];
            statusEl.style.color = color;
          }
          if (dotEl) {
            dotEl.style.backgroundColor = color;
          }
        }
      }
    }
  }

  window.requestAnimationFrame(() => {
    window.scrollTo({ top: savedScrollY, behavior: 'instant' as ScrollBehavior });
  });
}

export type ResolvedSelectionOutcome =
  | {
      kind: 'text_session';
      session: Extract<ActiveEditorSession, { mode: 'text' }>;
      draftText: string;
      learnStyle: boolean;
      checkpointStatus?: CheckpointStatus;
    }
  | { kind: 'open_chart'; chartIndex: number; rect: SimpleRect }
  | { kind: 'open_table'; tableIndex: number; rect: SimpleRect }
  | { kind: 'error'; message: string }
  | { kind: 'noop' };

export function resolveSelectionOutcome(
  current: EditableBriefingData,
  sel: CapturedSelection,
): ResolvedSelectionOutcome {
  if (sel.kind === 'plain_field') {
    const fullVal = getPlainFieldValue(current, sel.fieldKey);
    let start = Math.max(0, Math.min(fullVal.length, sel.startOffset));
    let end = Math.max(start, Math.min(fullVal.length, sel.endOffset));
    let slice = fullVal.slice(start, end);

    if (slice.trim() !== sel.selectedText.trim()) {
      const foundIdx = fullVal.indexOf(sel.selectedText.trim());
      if (foundIdx !== -1) {
        start = foundIdx;
        end = foundIdx + sel.selectedText.trim().length;
        slice = fullVal.slice(start, end);
      }
    }

    let cpIdx: number | undefined;
    let cpStatus: CheckpointStatus | undefined;
    if (sel.fieldKey.startsWith('checkpoint:')) {
      const parsedIdx = Number(sel.fieldKey.split(':')[1]);
      if (Number.isInteger(parsedIdx) && current.checkpoints[parsedIdx]) {
        cpIdx = parsedIdx;
        cpStatus = current.checkpoints[parsedIdx]!.status;
      }
    }

    return {
      kind: 'text_session',
      draftText: slice,
      learnStyle: !sel.fieldKey.startsWith('followup:') && !sel.fieldKey.startsWith('checkpoint:'),
      checkpointStatus: cpStatus,
      session: {
        mode: 'text',
        selection: sel,
        label: sel.fieldLabel,
        quoteText: slice,
        initialValue: slice,
        canFormatMarkdown: false,
        canDelete: sel.fieldKey !== 'title' || slice.length < fullVal.trim().length,
        checkpointIndex: cpIdx,
        initialCheckpointStatus: cpStatus,
        plainFieldKey: sel.fieldKey,
        plainRange: { start, end },
        rect: sel.rect,
      },
    };
  }

  if (sel.kind === 'body_chart') {
    const located = locateChartSelection(current.bodyMarkdown, {
      chartIndex: sel.chartIndex,
      selectedText: sel.selectedText,
      roleHint: sel.roleHint,
      loopMode: sel.loopMode,
    });
    if (!located) return { kind: 'noop' };
    if (located.fallbackToBlockEditor || located.rangeStart === undefined || located.rangeEnd === undefined) {
      return { kind: 'open_chart', chartIndex: sel.chartIndex, rect: sel.rect };
    }
    const initialSlice = located.rawSlice ?? sel.selectedText.trim();
    return {
      kind: 'text_session',
      draftText: initialSlice,
      learnStyle: false,
      session: {
        mode: 'text',
        selection: sel,
        label: sel.fieldLabel,
        quoteText: initialSlice,
        initialValue: initialSlice,
        canFormatMarkdown: false,
        canDelete: false,
        switchableChartIndex: sel.chartIndex,
        bodyRange: { start: located.rangeStart, end: located.rangeEnd },
        rect: sel.rect,
      },
    };
  }

  if (sel.kind === 'body_table_cell') {
    const located = locateTableCellSelection(current.bodyMarkdown, {
      tableIndex: sel.tableIndex,
      rowIndex: sel.rowIndex,
      cellIndex: sel.cellIndex,
      selectedText: sel.selectedText,
      startInCell: sel.startInCell,
      endInCell: sel.endInCell,
    });
    if (!located) {
      return { kind: 'open_table', tableIndex: sel.tableIndex, rect: sel.rect };
    }
    return {
      kind: 'text_session',
      draftText: located.rawSlice,
      learnStyle: false,
      session: {
        mode: 'text',
        selection: sel,
        label: sel.fieldLabel,
        quoteText: located.plainSlice || sel.selectedText.trim(),
        initialValue: located.rawSlice,
        canFormatMarkdown: true,
        canDelete: true,
        switchableTableIndex: sel.tableIndex,
        bodyRange: { start: located.start, end: located.end },
        rect: sel.rect,
      },
    };
  }

  const located = locateProseSelection(current.bodyMarkdown, sel.proseInput);
  if (!located) {
    return {
      kind: 'error',
      message:
        '선택한 본문 위치를 원본 마크다운에서 찾지 못했습니다. 문단 안에서 다시 선택하거나 전체 수정을 이용해 주세요.',
    };
  }
  return {
    kind: 'text_session',
    draftText: located.rawSlice,
    learnStyle: true,
    session: {
      mode: 'text',
      selection: sel,
      label: sel.fieldLabel,
      quoteText: located.plainSlice || sel.selectedText.trim(),
      initialValue: located.rawSlice,
      canFormatMarkdown: true,
      canDelete: true,
      bodyRange: { start: located.start, end: located.end },
      rect: sel.rect,
    },
  };
}
