import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CHECKPOINT_STATUS_LABELS,
  type CheckpointStatus,
} from '@second-order/shared/client';
import type { EditableBriefingData } from './BriefingInlineEditor.js';
import { ChartInlineEditor, TableInlineEditor } from './InlineBlockEditors.js';
import {
  applyMarkdownRangePatch,
  locateChartSelection,
  locateProseSelection,
  locateTableCellSelection,
  parseMarkdownBlocks,
  parseMarkdownTableByIndex,
  patchPlainFieldText,
  sanitizeTableCellMarkdown,
} from '../lib/inline-markdown-patch.js';
import {
  captureEditableSelection,
  type CapturedSelection,
  type SimpleRect,
} from '../lib/selection-anchor.js';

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

export interface InlineCommentEditorProps {
  authenticated: boolean;
  enabled: boolean;
  modalOpen: boolean;
  briefing: EditableBriefingData;
  onBriefingSaved: (nextBriefing: EditableBriefingData) => void;
  onAuthExpired: () => void;
}

type ActiveEditorSession =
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

const CHECKPOINT_STATUS_OPTIONS: Array<{ value: CheckpointStatus; label: string }> = [
  { value: 'ok', label: CHECKPOINT_STATUS_LABELS.ok },
  { value: 'watch', label: CHECKPOINT_STATUS_LABELS.watch },
  { value: 'broken', label: CHECKPOINT_STATUS_LABELS.broken },
];

function checkpointColorVar(status: CheckpointStatus): string {
  if (status === 'ok') return 'var(--semantic-benefit)';
  if (status === 'broken') return 'var(--semantic-pressure)';
  return 'var(--semantic-watch)';
}

function flashElement(el: Element | null): void {
  if (!el) return;
  el.classList.remove('inline-edit-flash');
  // Force reflow so rapid consecutive edits replay cleanly
  void (el as HTMLElement).offsetWidth;
  el.classList.add('inline-edit-flash');
  window.setTimeout(() => {
    el.classList.remove('inline-edit-flash');
  }, 1300);
}

function getPlainFieldValue(briefing: EditableBriefingData, fieldKey: string): string {
  if (fieldKey === 'title') return briefing.title;
  if (fieldKey === 'summary') return briefing.summary;
  if (fieldKey === 'sourceName') return briefing.sourceName;
  if (fieldKey === 'sourceFactSummary') return briefing.sourceFactSummary;
  if (fieldKey === 'surfaceNews') return briefing.surfaceNews;
  if (fieldKey === 'hiddenMechanism') return briefing.hiddenMechanism;
  if (fieldKey === 'secondOrderImpact') return briefing.secondOrderImpact;
  if (fieldKey === 'baseScenario') return briefing.baseScenario || briefing.secondOrderImpact;
  if (fieldKey === 'counterScenario') return briefing.counterScenario;
  if (fieldKey === 'biasNote') return briefing.biasNote;
  if (fieldKey === 'editorNote') return briefing.editorNote;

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

function setPlainFieldValue(
  briefing: EditableBriefingData,
  fieldKey: string,
  nextValue: string,
  nextCheckpointStatus?: CheckpointStatus,
): EditableBriefingData {
  if (fieldKey === 'title') return { ...briefing, title: nextValue };
  if (fieldKey === 'summary') return { ...briefing, summary: nextValue };
  if (fieldKey === 'sourceName') return { ...briefing, sourceName: nextValue };
  if (fieldKey === 'sourceFactSummary') return { ...briefing, sourceFactSummary: nextValue };
  if (fieldKey === 'surfaceNews') return { ...briefing, surfaceNews: nextValue };
  if (fieldKey === 'hiddenMechanism') return { ...briefing, hiddenMechanism: nextValue };
  if (fieldKey === 'secondOrderImpact') return { ...briefing, secondOrderImpact: nextValue };
  if (fieldKey === 'baseScenario') return { ...briefing, baseScenario: nextValue };
  if (fieldKey === 'counterScenario') return { ...briefing, counterScenario: nextValue };
  if (fieldKey === 'biasNote') return { ...briefing, biasNote: nextValue };
  if (fieldKey === 'editorNote') return { ...briefing, editorNote: nextValue };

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

function getViewportRectFallback(el: Element | null): SimpleRect {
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

export function InlineCommentEditor({
  authenticated,
  enabled,
  modalOpen,
  briefing,
  onBriefingSaved,
  onAuthExpired,
}: InlineCommentEditorProps) {
  const active = authenticated && enabled && !modalOpen;

  const [captured, setCaptured] = useState<CapturedSelection | null>(null);
  const [session, setSession] = useState<ActiveEditorSession | null>(null);
  const [draftText, setDraftText] = useState('');
  const [checkpointStatus, setCheckpointStatus] = useState<CheckpointStatus>('watch');
  const [learnStyle, setLearnStyle] = useState(true);
  const [editReason, setEditReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [bodyVersion, setBodyVersion] = useState(0);
  const [undoToast, setUndoToast] = useState<{
    previous: EditableBriefingData;
    label: string;
    changedFieldKey?: string;
    bodyChanged: boolean;
  } | null>(null);

  const [isMobileLayout, setIsMobileLayout] = useState(false);
  const [visualVp, setVisualVp] = useState<{ top: number; height: number }>({
    top: 0,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const briefingRef = useRef(briefing);
  briefingRef.current = briefing;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const undoTimerRef = useRef<number | undefined>(undefined);
  const pendingScrollYRef = useRef<number | null>(null);

  // Clear state when quick edit is turned off or full modal opens
  useEffect(() => {
    if (!active) {
      setCaptured(null);
      setSession(null);
      setError('');
    }
  }, [active]);

  // Track responsive layout & mobile visualViewport (virtual keyboard safe positioning)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncViewport = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      setIsMobileLayout(window.innerWidth < 640 || coarse);
      const vv = window.visualViewport;
      if (vv) {
        setVisualVp({ top: vv.offsetTop, height: vv.height });
      } else {
        setVisualVp({ top: 0, height: window.innerHeight });
      }
    };
    syncViewport();
    window.addEventListener('resize', syncViewport, { passive: true });
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('scroll', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('scroll', syncViewport);
    };
  }, []);

  // Unified desktop & mobile selection watcher
  useEffect(() => {
    if (!active) return;

    let timer: number | undefined;
    const inspectSelection = () => {
      if (sessionRef.current) return;
      const sel = window.getSelection();
      const next = captureEditableSelection(sel);
      setCaptured(next);
    };

    const scheduleInspect = (delay = 120) => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(inspectSelection, delay);
    };

    const onSelectionChange = () => scheduleInspect(130);
    const onPointerUp = (ev: PointerEvent) => {
      const target = ev.target as Element | null;
      if (target?.closest('[data-inline-editor-ui]')) return;
      scheduleInspect(30);
    };
    const onKeyUp = () => scheduleInspect(60);
    const onScroll = () => {
      // Keep mobile floating chip stable; refresh desktop chip rect or hide if selection collapsed
      if (!sessionRef.current) {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) {
          setCaptured(null);
        } else {
          setCaptured(captureEditableSelection(sel));
        }
      }
    };

    document.addEventListener('selectionchange', onSelectionChange);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      if (timer) window.clearTimeout(timer);
      document.removeEventListener('selectionchange', onSelectionChange);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('scroll', onScroll);
    };
  }, [active]);

  const openChartBlockEditor = useCallback((chartIndex: number, rect: SimpleRect) => {
    const blocks = parseMarkdownBlocks(briefingRef.current.bodyMarkdown);
    const chartBlock = blocks.find((b) => b.kind === 'chart' && b.chartIndex === chartIndex);
    if (!chartBlock || chartBlock.chartRawBody === undefined) return;
    setCaptured(null);
    setError('');
    setSession({
      mode: 'chart_block',
      chartIndex,
      blockStart: chartBlock.start,
      blockEnd: chartBlock.end,
      rawBody: chartBlock.chartRawBody,
      rect,
    });
  }, []);

  const openTableBlockEditor = useCallback((tableIndex: number, rect: SimpleRect) => {
    const parsed = parseMarkdownTableByIndex(briefingRef.current.bodyMarkdown, tableIndex);
    if (!parsed) return;
    setCaptured(null);
    setError('');
    setSession({
      mode: 'table_block',
      tableIndex,
      blockStart: parsed.blockStart,
      blockEnd: parsed.blockEnd,
      rawTable: briefingRef.current.bodyMarkdown.slice(parsed.blockStart, parsed.blockEnd),
      headers: parsed.headers.map((h) => h.rawText),
      alignments: parsed.alignments,
      rows: parsed.rows.map((r) => r.map((c) => c.rawText)),
      rect,
    });
  }, []);

  // Inject quiet edit triggers on editorial charts & tables ONLY when authenticated & quick edit enabled
  useEffect(() => {
    if (!active) return;
    const bodyEl = document.querySelector<HTMLElement>('[data-article-body]');
    if (!bodyEl) return;

    const cleanups: Array<() => void> = [];

    // 1. Chart triggers inside `.editorial-chart-header` (or top of fallback)
    const chartEls = Array.from(bodyEl.querySelectorAll<HTMLElement>('[data-md-chart-index]'));
    for (const chartEl of chartEls) {
      const idx = Number(chartEl.dataset.mdChartIndex);
      if (!Number.isInteger(idx)) continue;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inline-block-edit-btn';
      btn.dataset.inlineEditorUi = 'true';
      btn.dataset.testid = `inline-chart-edit-btn-${idx}`;
      btn.textContent = '차트 수정';
      const onClick = (ev: MouseEvent) => {
        ev.preventDefault();
        ev.stopPropagation();
        openChartBlockEditor(idx, getViewportRectFallback(chartEl));
      };
      btn.addEventListener('click', onClick);

      const header = chartEl.querySelector<HTMLElement>('.editorial-chart-header');
      if (header) {
        header.appendChild(btn);
      } else {
        chartEl.insertBefore(btn, chartEl.firstChild);
      }
      cleanups.push(() => {
        btn.removeEventListener('click', onClick);
        btn.remove();
      });
    }

    // 2. Table triggers right above each `.editorial-table-wrap` (never obscures table cells or horizontal scroll)
    const tableEls = Array.from(bodyEl.querySelectorAll<HTMLElement>('[data-md-table-index]'));
    for (const tableEl of tableEls) {
      const idx = Number(tableEl.dataset.mdTableIndex);
      if (!Number.isInteger(idx)) continue;

      const bar = document.createElement('div');
      bar.className = 'inline-table-edit-bar';
      bar.dataset.inlineEditorUi = 'true';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inline-block-edit-btn';
      btn.dataset.inlineEditorUi = 'true';
      btn.dataset.testid = `inline-table-edit-btn-${idx}`;
      btn.textContent = '표 수정';
      const onClick = (ev: MouseEvent) => {
        ev.preventDefault();
        ev.stopPropagation();
        openTableBlockEditor(idx, getViewportRectFallback(tableEl));
      };
      btn.addEventListener('click', onClick);
      bar.appendChild(btn);
      tableEl.parentNode?.insertBefore(bar, tableEl);

      cleanups.push(() => {
        btn.removeEventListener('click', onClick);
        bar.remove();
      });
    }

    // Restore exact scroll position after table/chart edit triggers finish re-attaching
    if (pendingScrollYRef.current !== null) {
      const targetY = pendingScrollYRef.current;
      pendingScrollYRef.current = null;
      window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
      });
    }

    return () => {
      for (const fn of cleanups) fn();
    };
  }, [active, bodyVersion, openChartBlockEditor, openTableBlockEditor]);

  const openTextSessionFromSelection = useCallback(
    (sel: CapturedSelection) => {
      const current = briefingRef.current;
      setError('');
      setEditReason('');

      if (sel.kind === 'plain_field') {
        const fullVal = getPlainFieldValue(current, sel.fieldKey);
        const safeStart = Math.max(0, Math.min(fullVal.length, sel.startOffset));
        const safeEnd = Math.max(safeStart, Math.min(fullVal.length, sel.endOffset));
        let start = safeStart;
        let end = safeEnd;
        let slice = fullVal.slice(start, end);

        // Fallback if DOM whitespace slightly shifted offsets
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
            setCheckpointStatus(cpStatus);
          }
        }

        setDraftText(slice);
        setLearnStyle(!sel.fieldKey.startsWith('followup:') && !sel.fieldKey.startsWith('checkpoint:'));
        setCaptured(null);
        setSession({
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
        });
        return;
      }

      if (sel.kind === 'body_chart') {
        const located = locateChartSelection(current.bodyMarkdown, {
          chartIndex: sel.chartIndex,
          selectedText: sel.selectedText,
          roleHint: sel.roleHint,
          loopMode: sel.loopMode,
        });
        if (!located) return;

        if (located.fallbackToBlockEditor || located.rangeStart === undefined || located.rangeEnd === undefined) {
          openChartBlockEditor(sel.chartIndex, sel.rect);
          return;
        }

        const initialSlice = located.rawSlice ?? sel.selectedText.trim();
        setDraftText(initialSlice);
        setLearnStyle(false);
        setCaptured(null);
        setSession({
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
        });
        return;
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
          openTableBlockEditor(sel.tableIndex, sel.rect);
          return;
        }
        setDraftText(located.rawSlice);
        setLearnStyle(false);
        setCaptured(null);
        setSession({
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
        });
        return;
      }

      // body_prose
      const located = locateProseSelection(current.bodyMarkdown, sel.proseInput);
      if (!located) {
        setError('선택한 본문 위치를 원본 마크다운에서 찾지 못했습니다. 문단 안에서 다시 선택하거나 전체 수정을 이용해 주세요.');
        return;
      }
      setDraftText(located.rawSlice);
      setLearnStyle(true);
      setCaptured(null);
      setSession({
        mode: 'text',
        selection: sel,
        label: sel.fieldLabel,
        quoteText: located.plainSlice || sel.selectedText.trim(),
        initialValue: located.rawSlice,
        canFormatMarkdown: true,
        canDelete: true,
        bodyRange: { start: located.start, end: located.end },
        rect: sel.rect,
      });
    },
    [openChartBlockEditor, openTableBlockEditor],
  );

  // Focus & auto-size textarea when text session opens (without jumping page scroll)
  useEffect(() => {
    if (session?.mode !== 'text') return;
    const id = window.requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (ta) {
        ta.focus({ preventScroll: true });
        ta.setSelectionRange(ta.value.length, ta.value.length);
        ta.style.height = 'auto';
        ta.style.height = `${Math.min(220, Math.max(68, ta.scrollHeight))}px`;
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [session]);

  // Close inline popover on Escape
  useEffect(() => {
    if (!session) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        setSession(null);
        setError('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session]);

  const applyLiveDomUpdate = useCallback(
    (
      nextBriefing: EditableBriefingData,
      res: InlinePatchResponse,
      meta: { changedFieldKey?: string; bodyChanged: boolean },
    ) => {
      const savedScrollY = window.scrollY;

      if (meta.bodyChanged && typeof res.bodyHtml === 'string') {
        pendingScrollYRef.current = savedScrollY;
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
        setBodyVersion((v) => v + 1);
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
          const targetEl = document.querySelector(`[data-editable-field="${fk}"]`);
          flashElement(targetEl);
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
    },
    [],
  );

  const persistBriefingPatch = useCallback(
    async (
      nextBriefing: EditableBriefingData,
      options: {
        learnStyle: boolean;
        editReason: string;
        label: string;
        changedFieldKey?: string;
        bodyChanged: boolean;
        recordUndo: boolean;
      },
    ): Promise<boolean> => {
      if (saving) return false;
      const previous = briefingRef.current;
      setSaving(true);
      setError('');

      try {
        const cleanedLogs = nextBriefing.followupLogs
          .map((item) => ({
            date: item.date.trim(),
            tag: item.tag.trim(),
            note: item.note.trim(),
          }))
          .filter((item) => item.date.length >= 4 && item.note.length > 0);

        const res = await fetch('/api/editor/briefing', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            slug: nextBriefing.slug,
            title: nextBriefing.title,
            summary: nextBriefing.summary,
            bodyMarkdown: nextBriefing.bodyMarkdown,
            sourceName: nextBriefing.sourceName,
            sourceUrl: nextBriefing.sourceUrl,
            sourceFactSummary: nextBriefing.sourceFactSummary,
            surfaceNews: nextBriefing.surfaceNews,
            hiddenMechanism: nextBriefing.hiddenMechanism,
            secondOrderImpact: nextBriefing.secondOrderImpact,
            baseScenario: nextBriefing.baseScenario,
            counterScenario: nextBriefing.counterScenario,
            confidencePct: nextBriefing.confidencePct,
            biasNote: nextBriefing.biasNote,
            editorNote: nextBriefing.editorNote,
            thesisStatus: nextBriefing.thesisStatus,
            checkpoints: nextBriefing.checkpoints,
            followupLogs: cleanedLogs,
            learnStyle: options.learnStyle,
            editReason: options.editReason,
          }),
        });

        const payload = (await res.json().catch(() => ({}))) as InlinePatchResponse;
        if (!res.ok) {
          if (res.status === 401) {
            onAuthExpired();
            setSession(null);
          }
          setError(payload.error || '저장에 실패했습니다.');
          return false;
        }

        const committed: EditableBriefingData = {
          ...nextBriefing,
          followupLogs: cleanedLogs,
        };
        onBriefingSaved(committed);
        applyLiveDomUpdate(committed, payload, {
          changedFieldKey: options.changedFieldKey,
          bodyChanged: options.bodyChanged,
        });
        window.getSelection()?.removeAllRanges();
        setSession(null);
        setCaptured(null);

        if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
        if (options.recordUndo) {
          setUndoToast({
            previous,
            label: `${options.label} 저장됨`,
            changedFieldKey: options.changedFieldKey,
            bodyChanged: options.bodyChanged,
          });
          undoTimerRef.current = window.setTimeout(() => {
            setUndoToast(null);
          }, 5500);
        } else {
          setUndoToast(null);
        }
        return true;
      } catch {
        setError('네트워크 오류가 발생했습니다. 다시 시도해 주세요.');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [applyLiveDomUpdate, onAuthExpired, onBriefingSaved, saving],
  );

  const handleApplyTextSession = async () => {
    if (!session || session.mode !== 'text') return;
    const current = briefingRef.current;

    if (session.plainFieldKey && session.plainRange) {
      const source = getPlainFieldValue(current, session.plainFieldKey);
      const nextFieldVal = patchPlainFieldText(
        source,
        session.plainRange.start,
        session.plainRange.end,
        draftText,
      );
      if (session.plainFieldKey === 'title' && !nextFieldVal.trim()) {
        setError('제목은 비워둘 수 없습니다.');
        return;
      }
      if (
        nextFieldVal === source &&
        (session.checkpointIndex === undefined ||
          checkpointStatus === session.initialCheckpointStatus)
      ) {
        setSession(null);
        return;
      }
      const nextBriefing = setPlainFieldValue(
        current,
        session.plainFieldKey,
        nextFieldVal,
        session.checkpointIndex !== undefined ? checkpointStatus : undefined,
      );
      await persistBriefingPatch(nextBriefing, {
        learnStyle,
        editReason,
        label: session.label,
        changedFieldKey: session.plainFieldKey,
        bodyChanged: false,
        recordUndo: true,
      });
      return;
    }

    if (session.bodyRange) {
      const replacement =
        session.selection.kind === 'body_table_cell'
          ? sanitizeTableCellMarkdown(draftText)
          : draftText;

      if (replacement === session.initialValue) {
        setSession(null);
        return;
      }

      const nextBody = applyMarkdownRangePatch(
        current.bodyMarkdown,
        session.bodyRange.start,
        session.bodyRange.end,
        replacement,
      );
      if (!nextBody.trim()) {
        setError('본문 전체를 비울 수 없습니다.');
        return;
      }

      await persistBriefingPatch(
        { ...current, bodyMarkdown: nextBody },
        {
          learnStyle,
          editReason,
          label: session.label,
          bodyChanged: true,
          recordUndo: true,
        },
      );
    }
  };

  const handleApplyChartBlock = async (
    nextRawBody: string,
    nextLearnStyle: boolean,
    nextEditReason: string,
  ) => {
    if (!session || session.mode !== 'chart_block') return;
    if (!nextRawBody.trim()) {
      setError('차트 내용이 비어 있습니다.');
      return;
    }
    const current = briefingRef.current;
    const replacement = `\`\`\`chart\n${nextRawBody.trim()}\n\`\`\``;
    const nextBody = applyMarkdownRangePatch(
      current.bodyMarkdown,
      session.blockStart,
      session.blockEnd,
      replacement,
    );
    await persistBriefingPatch(
      { ...current, bodyMarkdown: nextBody },
      {
        learnStyle: nextLearnStyle,
        editReason: nextEditReason,
        label: '차트',
        bodyChanged: true,
        recordUndo: true,
      },
    );
  };

  const handleApplyTableBlock = async (
    nextTableMarkdown: string,
    nextLearnStyle: boolean,
    nextEditReason: string,
  ) => {
    if (!session || session.mode !== 'table_block') return;
    if (!nextTableMarkdown.trim()) {
      setError('표 내용이 비어 있습니다.');
      return;
    }
    const current = briefingRef.current;
    const nextBody = applyMarkdownRangePatch(
      current.bodyMarkdown,
      session.blockStart,
      session.blockEnd,
      nextTableMarkdown.trim(),
    );
    await persistBriefingPatch(
      { ...current, bodyMarkdown: nextBody },
      {
        learnStyle: nextLearnStyle,
        editReason: nextEditReason,
        label: '표',
        bodyChanged: true,
        recordUndo: true,
      },
    );
  };

  const handleUndo = async () => {
    if (!undoToast || saving) return;
    const snapshot = undoToast;
    await persistBriefingPatch(snapshot.previous, {
      learnStyle: false,
      editReason: '직전 인라인 수정 되돌리기',
      label: '되돌리기',
      changedFieldKey: snapshot.changedFieldKey,
      bodyChanged: snapshot.bodyChanged,
      recordUndo: false,
    });
  };

  const toggleWrapSyntax = (openToken: string, closeToken: string) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    const hasSubSelection = end > start;
    const targetStart = hasSubSelection ? start : 0;
    const targetEnd = hasSubSelection ? end : draftText.length;
    const slice = draftText.slice(targetStart, targetEnd);
    if (!slice.trim()) return;

    const alreadyWrapped = slice.startsWith(openToken) && slice.endsWith(closeToken);
    const nextSlice = alreadyWrapped
      ? slice.slice(openToken.length, slice.length - closeToken.length)
      : `${openToken}${slice}${closeToken}`;

    const nextText = `${draftText.slice(0, targetStart)}${nextSlice}${draftText.slice(targetEnd)}`;
    setDraftText(nextText);
    window.requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(targetStart, targetStart + nextSlice.length);
    });
  };

  if (!active && !undoToast) return null;

  // Compute desktop popover coordinates
  const getDesktopPopoverStyle = (rect: SimpleRect, isBlockMode: boolean): React.CSSProperties => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const width = Math.min(isBlockMode ? 540 : 440, vw - 24);
    const estHeight = isBlockMode ? 420 : 250;
    const left = Math.max(12, Math.min(vw - width - 12, rect.left + rect.width / 2 - width / 2));

    const fitsBelow = rect.bottom + 10 + estHeight <= vh - 16;
    const fitsAbove = rect.top - 10 - estHeight >= 56;
    let top: number;
    if (fitsBelow) {
      top = rect.bottom + 10;
    } else if (fitsAbove) {
      top = rect.top - estHeight - 10;
    } else {
      top = Math.max(58, Math.min(vh - estHeight - 16, (vh - estHeight) / 2));
    }

    return {
      position: 'fixed',
      left: `${Math.round(left)}px`,
      top: `${Math.round(top)}px`,
      width: `${Math.round(width)}px`,
    };
  };

  const getDesktopChipStyle = (rect: SimpleRect): React.CSSProperties => {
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
  };

  return (
    <>
      {/* 1. Floating Selection Action Chip (Same trigger rule on PC & Mobile; mobile avoids OS menu) */}
      {active && captured && !session && (
        isMobileLayout ? (
          <div
            data-inline-editor-ui="true"
            data-testid="inline-comment-trigger-bar"
            className="fixed inset-x-3 z-[65] flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-content)] px-3.5 py-2.5"
            style={{
              bottom: 'calc(64px + env(safe-area-inset-bottom, 0px))',
            }}
          >
            <div className="min-w-0 flex-1 border-l-2 border-[var(--brand-coral)] pl-2.5">
              <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                {captured.fieldLabel}
              </div>
              <div className="truncate text-xs font-medium text-[var(--ink-primary)]">
                {captured.selectedText.trim()}
              </div>
            </div>
            <button
              type="button"
              data-testid="inline-comment-trigger"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => openTextSessionFromSelection(captured)}
              className="shrink-0 rounded-lg bg-[var(--brand-coral)] px-3.5 py-1.5 text-xs font-bold text-white"
            >
              수정
            </button>
          </div>
        ) : (
          <div
            data-inline-editor-ui="true"
            style={getDesktopChipStyle(captured.rect)}
            className="z-[65]"
          >
            <button
              type="button"
              data-testid="inline-comment-trigger"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => openTextSessionFromSelection(captured)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--ink-primary)] px-3 py-1.5 text-xs font-bold text-[var(--surface-content)] transition-opacity hover:opacity-90"
            >
              <svg
                className="h-3.5 w-3.5 shrink-0"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                aria-hidden="true"
              >
                <path
                  d="M13.5 3.5l3 3L7 16H4v-3l9.5-9.5z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>수정</span>
            </button>
          </div>
        )
      )}

      {/* 2. Quote-Style Inline Comment Edit Card (Desktop anchored popover / Mobile keyboard-pinned sheet) */}
      {active && session && (
        <div
          data-inline-editor-ui="true"
          className={
            isMobileLayout
              ? 'fixed inset-x-0 z-[70] flex items-end bg-black/30 p-2'
              : 'fixed inset-0 z-[70] bg-transparent'
          }
          style={
            isMobileLayout
              ? {
                  top: `${Math.round(visualVp.top)}px`,
                  height: `${Math.round(visualVp.height)}px`,
                }
              : undefined
          }
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) {
              setSession(null);
              setError('');
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="인라인 문구 수정"
            data-testid="inline-comment-popover"
            style={
              isMobileLayout
                ? undefined
                : getDesktopPopoverStyle(session.rect, session.mode !== 'text')
            }
            className={
              isMobileLayout
                ? 'w-full max-h-[85%] overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--surface-content)] p-3.5'
                : 'rounded-xl border border-[var(--border-strong)] bg-[var(--surface-content)] p-4'
            }
          >
            {session.mode === 'chart_block' && (
              <ChartInlineEditor
                initialRawBody={session.rawBody}
                saving={saving}
                error={error}
                onCancel={() => {
                  setSession(null);
                  setError('');
                }}
                onApply={handleApplyChartBlock}
              />
            )}

            {session.mode === 'table_block' && (
              <TableInlineEditor
                initialRawTable={session.rawTable}
                initialHeaders={session.headers}
                initialAlignments={session.alignments}
                initialRows={session.rows}
                saving={saving}
                error={error}
                onCancel={() => {
                  setSession(null);
                  setError('');
                }}
                onApply={handleApplyTableBlock}
              />
            )}

            {session.mode === 'text' && (
              <div className="flex flex-col gap-3">
                {/* Header */}
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[var(--ink-primary)]">
                      {session.label}
                    </span>
                    {session.switchableChartIndex !== undefined && (
                      <button
                        type="button"
                        onClick={() =>
                          openChartBlockEditor(session.switchableChartIndex!, session.rect)
                        }
                        className="text-[11px] font-semibold text-[var(--accent-ink)] hover:underline"
                      >
                        차트 전체 편집
                      </button>
                    )}
                    {session.switchableTableIndex !== undefined && (
                      <button
                        type="button"
                        onClick={() =>
                          openTableBlockEditor(session.switchableTableIndex!, session.rect)
                        }
                        className="text-[11px] font-semibold text-[var(--accent-ink)] hover:underline"
                      >
                        표 전체 편집
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSession(null);
                      setError('');
                    }}
                    className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    닫기
                  </button>
                </div>

                {/* Quoted Original Text (clean coral hairline, no nested gray box) */}
                <div className="border-l-2 border-[var(--brand-coral)] pl-2.5 text-xs leading-[1.55] text-[var(--ink-muted)] line-clamp-2">
                  {session.quoteText}
                </div>

                {error && (
                  <p className="text-xs font-semibold text-[var(--semantic-pressure)]">{error}</p>
                )}

                {/* Direct Replacement Textarea */}
                <textarea
                  ref={textareaRef}
                  data-testid="inline-comment-input"
                  rows={2}
                  value={draftText}
                  onChange={(e) => {
                    setDraftText(e.target.value);
                    const ta = e.currentTarget;
                    ta.style.height = 'auto';
                    ta.style.height = `${Math.min(220, Math.max(68, ta.scrollHeight))}px`;
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void handleApplyTextSession();
                    }
                  }}
                  placeholder="바꿀 문장을 입력하세요 (비우면 선택한 문구 삭제)"
                  aria-label="바꿀 문장 입력"
                  className="w-full resize-none rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 py-2 text-[16px] leading-[1.65] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-[13.5px]"
                />

                {/* Optional Inline Formatting / Checkpoint Status Controls */}
                {(session.canFormatMarkdown ||
                  session.canDelete ||
                  session.checkpointIndex !== undefined) && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {session.canFormatMarkdown && (
                        <>
                          <button
                            type="button"
                            onClick={() => toggleWrapSyntax('**', '**')}
                            className="rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] font-bold text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                          >
                            굵게
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleWrapSyntax('==**', '**==')}
                            className="rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-2 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                          >
                            밑줄
                          </button>
                        </>
                      )}
                      {session.checkpointIndex !== undefined && (
                        <div className="flex items-center gap-1">
                          {CHECKPOINT_STATUS_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setCheckpointStatus(opt.value)}
                              className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                checkpointStatus === opt.value
                                  ? 'border-[var(--accent-ink)] bg-[var(--surface-accent-soft)] text-[var(--accent-ink)]'
                                  : 'border-[var(--border-hairline)] text-[var(--ink-secondary)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {session.canDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftText('');
                          textareaRef.current?.focus();
                        }}
                        className="text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--semantic-pressure)]"
                      >
                        문구 비우기
                      </button>
                    )}
                  </div>
                )}

                {/* Compact Footer Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
                  <div className="flex items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)] select-none">
                      <input
                        type="checkbox"
                        checked={learnStyle}
                        onChange={(e) => setLearnStyle(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--brand-coral)]"
                      />
                      <span>문체 학습</span>
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={editReason}
                      onChange={(e) => setEditReason(e.target.value)}
                      placeholder="메모 (선택)"
                      className="w-28 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-ink)] focus:outline-none sm:w-36 sm:text-[11px]"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSession(null);
                        setError('');
                      }}
                      className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      data-testid="inline-comment-apply"
                      disabled={saving}
                      onClick={() => void handleApplyTextSession()}
                      className="rounded-lg bg-[var(--brand-coral)] px-3 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {saving ? '저장 중...' : '적용'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. Post-Save Confirmation & 1-Step Undo Toast */}
      {undoToast && (
        <div
          data-inline-editor-ui="true"
          data-testid="inline-comment-toast"
          role="status"
          aria-live="polite"
          className="fixed right-4 z-[65] flex items-center gap-3 rounded-lg border border-[var(--border-strong)] bg-[var(--ink-primary)] px-3.5 py-2 text-xs font-medium text-[var(--surface-content)]"
          style={{
            bottom: isMobileLayout
              ? 'calc(64px + env(safe-area-inset-bottom, 0px))'
              : '20px',
          }}
        >
          <span>{undoToast.label}</span>
          <button
            type="button"
            data-testid="inline-comment-undo"
            disabled={saving}
            onClick={() => void handleUndo()}
            className="font-bold text-[var(--brand-coral)] underline underline-offset-2 hover:opacity-90 disabled:opacity-50"
          >
            되돌리기
          </button>
        </div>
      )}
    </>
  );
}
