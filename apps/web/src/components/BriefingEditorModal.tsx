import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react';
import type { ContentStatus } from '@second-order/shared/client';
import {
  BriefingEditorAuxSections,
  type BriefingDraftForm,
  type EditLogEntry,
} from './BriefingEditorAuxSections.tsx';
import { BriefingEditorNaverTab } from './BriefingEditorNaverTab.tsx';
import {
  cleanCheckpoints,
  cleanFollowupLogs,
  reloadWithoutEditParam,
  type EditableBriefingData,
} from './BriefingInlineEditor.tsx';
import { EditorSanitizedPreview, fetchEditorPreviewHtml } from './InlineCommentEditorUi.js';

const EMPTY_DRAFT_FORM: BriefingDraftForm = {
  title: '',
  summary: '',
  bodyMarkdown: '',
  editorialTrack: 'industry',
  coverImageUrl: '',
  sourceName: '',
  sourceUrl: '',
  sourceFactSummary: '',
  surfaceNews: '',
  hiddenMechanism: '',
  secondOrderImpact: '',
  baseScenario: '',
  counterScenario: '',
  confidenceInput: '',
  biasNote: '',
  editorNote: '',
  thesisStatus: 'none',
  checkpoints: [],
  followupLogs: [],
  parentBriefingSlug: '',
};

function toDraftForm(b: EditableBriefingData | null): BriefingDraftForm {
  if (!b) return EMPTY_DRAFT_FORM;
  const {
    slug: _s,
    status: _st,
    confidencePct,
    parentBriefingSlug,
    editorialTrack,
    coverImageUrl,
    ...rest
  } = b;
  void _s;
  void _st;
  return {
    ...rest,
    editorialTrack: editorialTrack ?? 'industry',
    coverImageUrl: coverImageUrl ?? '',
    confidenceInput: confidencePct !== null ? String(confidencePct) : '',
    parentBriefingSlug: parentBriefingSlug ?? '',
  };
}

export interface BriefingEditorModalProps {
  slug: string;
  status?: ContentStatus;
  savedBriefing: EditableBriefingData | null;
  briefingLoading?: boolean;
  briefingLoadError?: string;
  initialEditLogs?: EditLogEntry[] | null;
  onRetryLoadBriefing?: () => void;
  authenticated: boolean;
  localDevBypass: boolean;
  onAuthenticatedChange: (authenticated: boolean, localDevBypass?: boolean) => void;
  onClose: () => void;
}

export default function BriefingEditorModal({
  slug,
  status,
  savedBriefing,
  briefingLoading = false,
  briefingLoadError = '',
  initialEditLogs = null,
  onRetryLoadBriefing,
  authenticated,
  localDevBypass,
  onAuthenticatedChange,
  onClose,
}: BriefingEditorModalProps) {
  const [tab, setTab] = useState<'write' | 'preview' | 'naver'>('write');
  const [modalViewport, setModalViewport] = useState<{ top: number; height: number } | null>(null);

  // Unlock form state
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Editable draft state
  const [draft, setDraft] = useState<BriefingDraftForm>(() => toDraftForm(savedBriefing));
  const patchDraft = useCallback((patch: Partial<BriefingDraftForm>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  }, []);

  // Edit learning log state
  const [learnStyle, setLearnStyle] = useState(true);
  const [editReason, setEditReason] = useState('');
  const [editLogs, setEditLogs] = useState<EditLogEntry[]>(() => initialEditLogs ?? []);
  const [editLogsLoading, setEditLogsLoading] = useState(false);

  // Preview & save state
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const previewSeqRef = useRef(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Resync draft if savedBriefing updated via quick-edit or loaded after unlock
  useEffect(() => {
    if (savedBriefing) {
      setDraft(toDraftForm(savedBriefing));
    }
  }, [savedBriefing]);

  useEffect(() => {
    if (Array.isArray(initialEditLogs)) {
      setEditLogs(initialEditLogs);
    }
  }, [initialEditLogs]);

  const parsedConfidence =
    draft.confidenceInput.trim() === ''
      ? null
      : Number.isFinite(Number(draft.confidenceInput))
        ? Math.max(0, Math.min(100, Math.round(Number(draft.confidenceInput))))
        : null;

  const isDirty = savedBriefing
    ? draft.title !== savedBriefing.title ||
      draft.summary !== savedBriefing.summary ||
      draft.bodyMarkdown !== savedBriefing.bodyMarkdown ||
      draft.editorialTrack !== (savedBriefing.editorialTrack ?? 'industry') ||
      draft.coverImageUrl.trim() !== (savedBriefing.coverImageUrl ?? '') ||
      draft.sourceName !== savedBriefing.sourceName ||
      draft.sourceUrl !== savedBriefing.sourceUrl ||
      draft.sourceFactSummary !== savedBriefing.sourceFactSummary ||
      draft.surfaceNews !== savedBriefing.surfaceNews ||
      draft.hiddenMechanism !== savedBriefing.hiddenMechanism ||
      draft.secondOrderImpact !== savedBriefing.secondOrderImpact ||
      draft.baseScenario !== savedBriefing.baseScenario ||
      draft.counterScenario !== savedBriefing.counterScenario ||
      parsedConfidence !== savedBriefing.confidencePct ||
      draft.biasNote !== savedBriefing.biasNote ||
      draft.editorNote !== savedBriefing.editorNote ||
      draft.thesisStatus !== savedBriefing.thesisStatus ||
      JSON.stringify(draft.checkpoints) !== JSON.stringify(savedBriefing.checkpoints) ||
      JSON.stringify(draft.followupLogs) !== JSON.stringify(savedBriefing.followupLogs) ||
      draft.parentBriefingSlug.trim() !== (savedBriefing.parentBriefingSlug ?? '')
    : false;

  // Track visualViewport height while full modal is open so mobile virtual keyboard never hides bottom fields
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) return;
    const sync = () => {
      setModalViewport({ top: vv.offsetTop, height: vv.height });
    };
    sync();
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
    };
  }, []);

  // Lock background page scroll while modal is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const closeEditor = useCallback(() => {
    if (isDirty && !window.confirm('저장하지 않은 수정 내용이 있습니다. 닫을까요?')) {
      return;
    }
    setSaveError('');
    setAuthError('');
    const url = new URL(window.location.href);
    if (url.searchParams.has('edit')) {
      url.searchParams.delete('edit');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
    onClose();
  }, [isDirty, onClose]);

  const isDraft = (savedBriefing?.status ?? status) === 'draft';
  const primarySaveCls =
    'rounded-lg bg-[var(--brand-coral)] px-3.5 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50';

  const handleSave = useCallback(async (targetStatus?: 'draft' | 'published') => {
    if (saving || !savedBriefing) return;
    if (targetStatus === 'published' && !window.confirm('수정 내용을 저장하고 공개 발행할까요?')) {
      return;
    }
    setSaving(true);
    setSaveError('');
    setSaveSuccess(false);
    try {
      const cleanedLogs = cleanFollowupLogs(draft.followupLogs);
      const cleanedCheckpoints = cleanCheckpoints(draft.checkpoints);

      const { confidenceInput: _ci, ...draftFields } = draft;
      void _ci;
      const res = await fetch('/api/editor/briefing', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          slug: savedBriefing.slug,
          ...draftFields,
          confidencePct: parsedConfidence,
          checkpoints: cleanedCheckpoints,
          followupLogs: cleanedLogs,
          parentBriefingSlug: draft.parentBriefingSlug.trim(),
          learnStyle,
          editReason,
          ...(targetStatus ? { targetStatus } : {}),
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          onAuthenticatedChange(false);
        }
        setSaveError(payload.error || '저장에 실패했습니다.');
        return;
      }

      setSaveSuccess(true);
      reloadWithoutEditParam();
    } catch {
      setSaveError('네트워크 오류가 발생했습니다. 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  }, [
    draft,
    editReason,
    learnStyle,
    onAuthenticatedChange,
    parsedConfidence,
    savedBriefing,
    saving,
  ]);

  // Modal keyboard shortcuts: Ctrl/Cmd+S saves, Esc closes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (authenticated && savedBriefing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closeEditor();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authenticated, closeEditor, handleSave, savedBriefing]);

  // Fetch recent edit/style-learning logs whenever SSR-preloaded authenticated modal opens
  useEffect(() => {
    if (!authenticated || !savedBriefing || initialEditLogs !== null) return;
    const controller = new AbortController();
    setEditLogsLoading(true);
    fetch(`/api/editor/briefing?slug=${encodeURIComponent(slug)}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? (res.json() as Promise<{ logs?: EditLogEntry[] }>) : null))
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data?.logs)) {
          setEditLogs(data.logs);
        }
      })
      .catch(() => {
        // Ignore abort/network errors for non-blocking log viewer
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setEditLogsLoading(false);
        }
      });
    return () => controller.abort();
  }, [authenticated, initialEditLogs, savedBriefing, slug]);

  const handleUnlock = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (authLoading) return;
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/editor/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ password }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        authenticated?: boolean;
        localDevBypass?: boolean;
        error?: string;
      };
      if (!res.ok || !payload.authenticated) {
        setAuthError(payload.error || '인증에 실패했습니다.');
        return;
      }
      onAuthenticatedChange(true, Boolean(payload.localDevBypass));
      setPassword('');
    } catch {
      setAuthError('인증 요청 중 오류가 발생했습니다.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/editor/session', { method: 'DELETE' });
    } catch {
      // ignore
    }
    onAuthenticatedChange(false);
    onClose();
  };

  const handleOpenPreview = async () => {
    const seq = ++previewSeqRef.current;
    setTab('preview');
    setPreviewLoading(true);
    const html = await fetchEditorPreviewHtml({
      slug: savedBriefing?.slug ?? slug,
      bodyMarkdown: draft.bodyMarkdown,
    });
    if (previewSeqRef.current !== seq) return;
    setPreviewHtml(html);
    setPreviewLoading(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="글 인라인 편집"
      data-testid="briefing-inline-editor"
      style={
        modalViewport
          ? {
              top: `${Math.round(modalViewport.top)}px`,
              height: `${Math.round(modalViewport.height)}px`,
              bottom: 'auto',
            }
          : undefined
      }
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] sm:p-6"
    >
      {!authenticated ? (
        <div className="w-full max-w-sm rounded-xl border border-[var(--border-strong)] bg-[var(--surface-content)] p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[var(--ink-primary)]">편집 모드 열기</h2>
            <button
              type="button"
              onClick={closeEditor}
              className="rounded-md border border-[var(--border-hairline)] px-2 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              닫기
            </button>
          </div>
          <p className="mt-2 text-xs leading-[1.6] text-[var(--ink-secondary)]">
            관리자 비밀번호를 입력하면 이 페이지에서 본문과 요약을 바로 수정해 저장할 수 있습니다.
          </p>
          <form onSubmit={handleUnlock} className="mt-4 space-y-3">
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              enterKeyHint="done"
              autoFocus
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="관리자 비밀번호 입력"
              aria-label="관리자 비밀번호"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 py-2 text-[16px] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-sm"
            />
            {authError && (
              <p className="text-xs font-medium text-[var(--semantic-pressure)]">{authError}</p>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-lg bg-[var(--ink-primary)] px-4 py-2.5 text-xs font-bold text-[var(--surface-content)] transition-opacity disabled:opacity-50 sm:py-2"
            >
              {authLoading ? '확인 중...' : '편집 모드 잠금 해제'}
            </button>
          </form>
        </div>
      ) : !savedBriefing ? (
        <div className="w-full max-w-sm rounded-xl border border-[var(--border-strong)] bg-[var(--surface-content)] p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[var(--ink-primary)]">글 수정</h2>
            <button
              type="button"
              onClick={closeEditor}
              className="rounded-md border border-[var(--border-hairline)] px-2 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              닫기
            </button>
          </div>
          {briefingLoadError ? (
            <div className="mt-3 space-y-3">
              <p className="text-xs font-medium text-[var(--semantic-pressure)]">{briefingLoadError}</p>
              <div className="flex items-center gap-2">
                {onRetryLoadBriefing && (
                  <button
                    type="button"
                    onClick={onRetryLoadBriefing}
                    className="rounded-lg bg-[var(--ink-primary)] px-3.5 py-2 text-xs font-bold text-[var(--surface-content)]"
                  >
                    다시 불러오기
                  </button>
                )}
                {!localDevBypass && (
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="rounded-lg border border-[var(--border-hairline)] px-3 py-2 text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    로그아웃
                  </button>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs leading-[1.6] text-[var(--ink-secondary)]">
              {briefingLoading ? '편집 원문을 불러오는 중...' : '편집 원문을 준비하고 있습니다...'}
            </p>
          )}
        </div>
      ) : (
        <div className="flex h-[92%] max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface-canvas)] sm:h-[92vh] sm:max-h-full">
          {/* Top Editor Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--surface-content)] px-4 py-3 sm:px-5">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-extrabold text-[var(--ink-primary)]">글 수정</h2>
              <div
                role="tablist"
                className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'write'}
                  onClick={() => setTab('write')}
                  className={`rounded-[6px] px-2.5 py-1 text-xs font-semibold ${
                    tab === 'write'
                      ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  작성
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'preview'}
                  onClick={() => void handleOpenPreview()}
                  className={`rounded-[6px] px-2.5 py-1 text-xs font-semibold ${
                    tab === 'preview'
                      ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  미리보기
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="inline-edit-tab-naver"
                  aria-selected={tab === 'naver'}
                  onClick={() => setTab('naver')}
                  className={`rounded-[6px] px-2.5 py-1 text-xs font-semibold ${
                    tab === 'naver'
                      ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  네이버 요약
                </button>
              </div>
              {isDirty && (
                <span className="text-[11px] font-semibold text-[var(--accent-ink)]">수정됨</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!localDevBypass && (
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  로그아웃
                </button>
              )}
              <button
                type="button"
                onClick={closeEditor}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                취소
              </button>
              <button
                type="button"
                data-testid="inline-edit-save"
                disabled={saving}
                onClick={() => void handleSave()}
                className={
                  isDraft
                    ? 'rounded-lg border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-opacity hover:border-[var(--accent-ink)] disabled:opacity-50'
                    : primarySaveCls
                }
              >
                {saving ? '저장 중...' : saveSuccess ? '저장됨' : isDraft ? '초안 저장' : '저장'}
              </button>
              {isDraft && (
                <button
                  type="button"
                  data-testid="inline-edit-publish"
                  disabled={saving}
                  onClick={() => void handleSave('published')}
                  className={primarySaveCls}
                >
                  {saving ? '처리 중...' : '저장 후 발행'}
                </button>
              )}
            </div>
          </div>

          {saveError && (
            <div className="border-b border-[var(--border-hairline)] bg-[var(--surface-accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--semantic-pressure)] sm:px-5">
              {saveError}
            </div>
          )}

          {/* Scrollable Editor / Preview Content */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
            {tab === 'write' ? (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="edit-briefing-title"
                    className="mb-1 block text-xs font-bold text-[var(--ink-secondary)]"
                  >
                    제목
                  </label>
                  <input
                    id="edit-briefing-title"
                    type="text"
                    value={draft.title}
                    onChange={(e) => patchDraft({ title: e.target.value })}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-2 text-[16px] font-bold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-briefing-summary"
                    className="mb-1 block text-xs font-bold text-[var(--ink-secondary)]"
                  >
                    부제 · 요약
                  </label>
                  <textarea
                    id="edit-briefing-summary"
                    rows={2}
                    value={draft.summary}
                    onChange={(e) => patchDraft({ summary: e.target.value })}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-2 text-[16px] leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-briefing-body"
                    className="mb-1 block text-xs font-bold text-[var(--ink-secondary)]"
                  >
                    본문 마크다운
                  </label>
                  <textarea
                    id="edit-briefing-body"
                    rows={16}
                    value={draft.bodyMarkdown}
                    onChange={(e) => patchDraft({ bodyMarkdown: e.target.value })}
                    className="min-h-[260px] w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-content)] px-3.5 py-2.5 text-[16px] leading-[1.75] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:min-h-[320px] sm:text-[13.5px]"
                  />
                </div>

                <BriefingEditorAuxSections
                  draft={draft}
                  onPatchDraft={patchDraft}
                  editLogs={editLogs}
                  editLogsLoading={editLogsLoading}
                />
              </div>
            ) : tab === 'preview' ? (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-7">
                <h1 className="text-[22px] font-extrabold leading-[1.35] text-[var(--ink-primary)] sm:text-[26px]">
                  {draft.title}
                </h1>
                {draft.summary && (
                  <p className="mt-2.5 text-[15px] leading-[1.7] text-[var(--ink-secondary)]">
                    {draft.summary}
                  </p>
                )}
                <hr className="my-5 border-[var(--border-hairline)]" />
                <EditorSanitizedPreview loading={previewLoading} previewHtml={previewHtml} />
              </div>
            ) : (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-6">
                <BriefingEditorNaverTab slug={slug} draft={draft} />
              </div>
            )}
          </div>

          {/* Compact Style-Learning Log Strip */}
          <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] bg-[var(--surface-content)] px-4 py-2.5 sm:flex-row sm:items-center sm:gap-3 sm:px-5">
            <label
              htmlFor="edit-briefing-learn-style"
              className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ink-secondary)] select-none"
            >
              <input
                id="edit-briefing-learn-style"
                data-testid="inline-edit-learn-style"
                type="checkbox"
                checked={learnStyle}
                onChange={(e) => setLearnStyle(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--brand-coral)]"
              />
              <span>문체 학습 반영</span>
            </label>
            <label htmlFor="edit-briefing-reason" className="sr-only">
              수정 메모 (선택)
            </label>
            <input
              id="edit-briefing-reason"
              data-testid="inline-edit-reason"
              type="text"
              maxLength={200}
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="수정 메모 (선택 · 예: 상투어 제거, 문장 짧게 분리)"
              className="min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-[16px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-xs"
            />
          </div>
        </div>
      )}
    </div>
  );
}
