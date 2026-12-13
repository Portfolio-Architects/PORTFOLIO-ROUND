import type React from 'react';
import type { CheckpointStatus } from '@second-order/shared/client';
import { ChartInlineEditor, TableInlineEditor } from './InlineBlockEditors.js';
import {
  CHECKPOINT_STATUS_OPTIONS,
  getDesktopChipStyle,
  getDesktopPopoverStyle,
  type ActiveEditorSession,
  type UndoToastState,
} from './inline-comment-editor-helpers.js';
import type { CapturedSelection, SimpleRect } from '../lib/selection-anchor.js';

export interface InlineCommentPopoverViewProps {
  active: boolean;
  isMobileLayout: boolean;
  visualVp: { top: number; height: number };
  captured: CapturedSelection | null;
  session: ActiveEditorSession | null;
  draftText: string;
  checkpointStatus: CheckpointStatus;
  learnStyle: boolean;
  editReason: string;
  saving: boolean;
  error: string;
  undoToast: UndoToastState | null;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  actions: {
    openText: (sel: CapturedSelection) => void;
    openChart: (chartIndex: number, rect: SimpleRect) => void;
    openTable: (tableIndex: number, rect: SimpleRect) => void;
    close: () => void;
    setDraft: (next: string) => void;
    setStatus: (status: CheckpointStatus) => void;
    setLearn: (next: boolean) => void;
    setReason: (next: string) => void;
    wrap: (openToken: string, closeToken: string) => void;
    applyText: () => void;
    applyChart: (rawBody: string, learnStyle: boolean, editReason: string) => Promise<void>;
    applyTable: (tableMd: string, learnStyle: boolean, editReason: string) => Promise<void>;
    undo: () => void;
  };
}

export function InlineCommentPopoverView(p: InlineCommentPopoverViewProps) {
  const { active, isMobileLayout, visualVp, captured, session, draftText, checkpointStatus, learnStyle, editReason, saving, error, undoToast, textareaRef, actions: a } = p;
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
              onClick={() => a.openText(captured)}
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
              onClick={() => a.openText(captured)}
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
              a.close();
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
                onCancel={a.close}
                onApply={a.applyChart}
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
                onCancel={a.close}
                onApply={a.applyTable}
              />
            )}

            {session.mode === 'text' && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[var(--ink-primary)]">
                      {session.label}
                    </span>
                    {session.switchableChartIndex !== undefined && (
                      <button
                        type="button"
                        onClick={() =>
                          a.openChart(session.switchableChartIndex!, session.rect)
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
                          a.openTable(session.switchableTableIndex!, session.rect)
                        }
                        className="text-[11px] font-semibold text-[var(--accent-ink)] hover:underline"
                      >
                        표 전체 편집
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={a.close}
                    className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    닫기
                  </button>
                </div>

                <div className="border-l-2 border-[var(--brand-coral)] pl-2.5 text-xs leading-[1.55] text-[var(--ink-muted)] line-clamp-2">
                  {session.quoteText}
                </div>

                {error && (
                  <p className="text-xs font-semibold text-[var(--semantic-pressure)]">{error}</p>
                )}

                <textarea
                  ref={textareaRef}
                  data-testid="inline-comment-input"
                  rows={2}
                  value={draftText}
                  onChange={(e) => {
                    a.setDraft(e.target.value);
                    const ta = e.currentTarget;
                    ta.style.height = 'auto';
                    ta.style.height = `${Math.min(220, Math.max(68, ta.scrollHeight))}px`;
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      a.applyText();
                    }
                  }}
                  placeholder="바꿀 문장을 입력하세요 (비우면 선택한 문구 삭제)"
                  aria-label="바꿀 문장 입력"
                  className="w-full resize-none rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 py-2 text-[16px] leading-[1.65] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-[13.5px]"
                />

                {(session.canFormatMarkdown ||
                  session.canDelete ||
                  session.checkpointIndex !== undefined) && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {session.canFormatMarkdown && (
                        <>
                          <button
                            type="button"
                            onClick={() => a.wrap('**', '**')}
                            className="rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] font-bold text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                          >
                            굵게
                          </button>
                          <button
                            type="button"
                            onClick={() => a.wrap('==**', '**==')}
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
                              onClick={() => a.setStatus(opt.value)}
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
                          a.setDraft('');
                          textareaRef.current?.focus();
                        }}
                        className="text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--semantic-pressure)]"
                      >
                        문구 비우기
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
                  <div className="flex items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)] select-none">
                      <input
                        type="checkbox"
                        checked={learnStyle}
                        onChange={(e) => a.setLearn(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--brand-coral)]"
                      />
                      <span>문체 학습</span>
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={editReason}
                      onChange={(e) => a.setReason(e.target.value)}
                      placeholder="메모 (선택)"
                      className="w-28 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-ink)] focus:outline-none sm:w-36 sm:text-[11px]"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={a.close}
                      className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      data-testid="inline-comment-apply"
                      disabled={saving}
                      onClick={a.applyText}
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
            onClick={a.undo}
            className="font-bold text-[var(--brand-coral)] underline underline-offset-2 hover:opacity-90 disabled:opacity-50"
          >
            되돌리기
          </button>
        </div>
      )}
    </>
  );
}
