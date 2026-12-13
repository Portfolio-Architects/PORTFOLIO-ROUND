import { useCallback, useEffect, useRef, useState } from 'react';
import type { CheckpointStatus } from '@second-order/shared/client';
import type { EditableBriefingData } from './BriefingInlineEditor.js';
import {
  applyBriefingLiveDomUpdate,
  getPlainFieldValue,
  getViewportRectFallback,
  resolveSelectionOutcome,
  setPlainFieldValue,
  type ActiveEditorSession,
  type InlinePatchResponse,
  type LiveTocItem,
  type UndoToastState,
} from './inline-comment-editor-helpers.js';
import { InlineCommentPopoverView } from './InlineCommentPopoverView.js';
import {
  applyMarkdownRangePatch,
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

export type { InlinePatchResponse, LiveTocItem };

export interface InlineCommentEditorProps {
  authenticated: boolean;
  enabled: boolean;
  modalOpen: boolean;
  briefing: EditableBriefingData;
  onBriefingSaved: (nextBriefing: EditableBriefingData) => void;
  onAuthExpired: () => void;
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
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);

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

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!active) {
      setCaptured(null);
      setSession(null);
      setError('');
    }
  }, [active]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncViewport = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      setIsMobileLayout(window.innerWidth < 640 || coarse);
      const vv = window.visualViewport;
      setVisualVp(vv ? { top: vv.offsetTop, height: vv.height } : { top: 0, height: window.innerHeight });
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

  useEffect(() => {
    if (!active) return;

    let timer: number | undefined;
    const inspectSelection = () => {
      if (sessionRef.current) return;
      setCaptured(captureEditableSelection(window.getSelection()));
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
      if (!sessionRef.current) {
        const sel = window.getSelection();
        setCaptured(!sel || sel.isCollapsed ? null : captureEditableSelection(sel));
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

  useEffect(() => {
    if (!active) return;
    const bodyEl = document.querySelector<HTMLElement>('[data-article-body]');
    if (!bodyEl) return;

    const cleanups: Array<() => void> = [];

    for (const chartEl of Array.from(bodyEl.querySelectorAll<HTMLElement>('[data-md-chart-index]'))) {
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

    for (const tableEl of Array.from(bodyEl.querySelectorAll<HTMLElement>('[data-md-table-index]'))) {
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
      setError('');
      setEditReason('');
      const outcome = resolveSelectionOutcome(briefingRef.current, sel);
      if (outcome.kind === 'noop') return;
      if (outcome.kind === 'error') {
        setError(outcome.message);
        return;
      }
      if (outcome.kind === 'open_chart') {
        openChartBlockEditor(outcome.chartIndex, outcome.rect);
        return;
      }
      if (outcome.kind === 'open_table') {
        openTableBlockEditor(outcome.tableIndex, outcome.rect);
        return;
      }
      if (outcome.checkpointStatus) {
        setCheckpointStatus(outcome.checkpointStatus);
      }
      setDraftText(outcome.draftText);
      setLearnStyle(outcome.learnStyle);
      setCaptured(null);
      setSession(outcome.session);
    },
    [openChartBlockEditor, openTableBlockEditor],
  );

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
        applyBriefingLiveDomUpdate(
          committed,
          payload,
          { changedFieldKey: options.changedFieldKey, bodyChanged: options.bodyChanged },
          {
            onBodyReplaced: (savedScrollY) => {
              pendingScrollYRef.current = savedScrollY;
              setBodyVersion((v) => v + 1);
            },
          },
        );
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
    [onAuthExpired, onBriefingSaved, saving],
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

  return (
    <InlineCommentPopoverView
      active={active}
      isMobileLayout={isMobileLayout}
      visualVp={visualVp}
      captured={captured}
      session={session}
      draftText={draftText}
      checkpointStatus={checkpointStatus}
      learnStyle={learnStyle}
      editReason={editReason}
      saving={saving}
      error={error}
      undoToast={undoToast}
      textareaRef={textareaRef}
      actions={{
        openText: openTextSessionFromSelection,
        openChart: openChartBlockEditor,
        openTable: openTableBlockEditor,
        close: () => {
          setSession(null);
          setError('');
        },
        setDraft: setDraftText,
        setStatus: setCheckpointStatus,
        setLearn: setLearnStyle,
        setReason: setEditReason,
        wrap: toggleWrapSyntax,
        applyText: () => void handleApplyTextSession(),
        applyChart: handleApplyChartBlock,
        applyTable: handleApplyTableBlock,
        undo: () => void handleUndo(),
      }}
    />
  );
}
