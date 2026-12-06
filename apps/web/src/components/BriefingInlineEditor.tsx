import { useCallback, useEffect, useState, type SyntheticEvent } from 'react';
import {
  CHECKPOINT_STATUS_LABELS,
  GA4_IGNORE_STORAGE_KEY,
  THESIS_STATUS_LABELS,
  type CheckpointItem,
  type CheckpointStatus,
  type FollowupLogItem,
  type ThesisStatus,
} from '@second-order/shared/client';
import { InlineCommentEditor } from './InlineCommentEditor.js';

export interface EditableBriefingData {
  slug: string;
  title: string;
  summary: string;
  bodyMarkdown: string;
  sourceName: string;
  sourceUrl: string;
  sourceFactSummary: string;
  surfaceNews: string;
  hiddenMechanism: string;
  secondOrderImpact: string;
  baseScenario: string;
  counterScenario: string;
  confidencePct: number | null;
  biasNote: string;
  editorNote: string;
  thesisStatus: ThesisStatus;
  checkpoints: CheckpointItem[];
  followupLogs: FollowupLogItem[];
}

const CHECKPOINT_STATUS_OPTIONS: Array<{ value: CheckpointStatus; label: string }> = [
  { value: 'ok', label: CHECKPOINT_STATUS_LABELS.ok },
  { value: 'watch', label: CHECKPOINT_STATUS_LABELS.watch },
  { value: 'broken', label: CHECKPOINT_STATUS_LABELS.broken },
];

const QUICK_EDIT_STORAGE_KEY = 'round:quick-edit-enabled';

interface BriefingInlineEditorProps {
  briefing: EditableBriefingData;
  initialAuthenticated: boolean;
  initialLocalDevBypass: boolean;
  initialOpen: boolean;
}

const THESIS_OPTIONS: Array<{ value: ThesisStatus; label: string }> = [
  { value: 'watching', label: THESIS_STATUS_LABELS.watching },
  { value: 'playing_out', label: THESIS_STATUS_LABELS.playing_out },
  { value: 'revised', label: THESIS_STATUS_LABELS.revised },
  { value: 'wrong', label: THESIS_STATUS_LABELS.wrong },
  { value: 'none', label: '표시 안 함' },
];

interface EditLogDiffItem {
  field: string;
  label: string;
  before: string;
  after: string;
}

interface EditLogEntry {
  id: string;
  createdAt: string;
  learnStyle: boolean;
  editReason: string;
  diffs: EditLogDiffItem[];
}

function todayKstIsoDate(): string {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function formatKstShortDateTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso.slice(0, 16);
  const kst = new Date(ms + 9 * 60 * 60 * 1000);
  const month = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(kst.getUTCDate()).padStart(2, '0');
  const hour = String(kst.getUTCHours()).padStart(2, '0');
  const min = String(kst.getUTCMinutes()).padStart(2, '0');
  return `${month}.${day} ${hour}:${min}`;
}

export function BriefingInlineEditor({
  briefing,
  initialAuthenticated,
  initialLocalDevBypass,
  initialOpen,
}: BriefingInlineEditorProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [localDevBypass, setLocalDevBypass] = useState(initialLocalDevBypass);
  const [open, setOpen] = useState(initialOpen);
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [quickEditEnabled, setQuickEditEnabled] = useState(true);
  const [savedBriefing, setSavedBriefing] = useState<EditableBriefingData>(briefing);
  const [modalViewport, setModalViewport] = useState<{ top: number; height: number } | null>(null);

  // Unlock form state
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Editable draft state
  const [title, setTitle] = useState(briefing.title);
  const [summary, setSummary] = useState(briefing.summary);
  const [bodyMarkdown, setBodyMarkdown] = useState(briefing.bodyMarkdown);
  const [sourceName, setSourceName] = useState(briefing.sourceName);
  const [sourceUrl, setSourceUrl] = useState(briefing.sourceUrl);
  const [sourceFactSummary, setSourceFactSummary] = useState(briefing.sourceFactSummary);
  const [surfaceNews, setSurfaceNews] = useState(briefing.surfaceNews);
  const [hiddenMechanism, setHiddenMechanism] = useState(briefing.hiddenMechanism);
  const [secondOrderImpact, setSecondOrderImpact] = useState(briefing.secondOrderImpact);
  const [baseScenario, setBaseScenario] = useState(briefing.baseScenario);
  const [counterScenario, setCounterScenario] = useState(briefing.counterScenario);
  const [confidenceInput, setConfidenceInput] = useState(
    briefing.confidencePct !== null ? String(briefing.confidencePct) : '',
  );
  const [biasNote, setBiasNote] = useState(briefing.biasNote);
  const [editorNote, setEditorNote] = useState(briefing.editorNote);
  const [thesisStatus, setThesisStatus] = useState<ThesisStatus>(briefing.thesisStatus);
  const [checkpoints, setCheckpoints] = useState<CheckpointItem[]>(briefing.checkpoints);
  const [followupLogs, setFollowupLogs] = useState<FollowupLogItem[]>(briefing.followupLogs);

  // Edit learning log state
  const [learnStyle, setLearnStyle] = useState(true);
  const [editReason, setEditReason] = useState('');
  const [editLogs, setEditLogs] = useState<EditLogEntry[]>([]);
  const [editLogsLoading, setEditLogsLoading] = useState(false);

  // Preview & save state
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);

  const parsedConfidence =
    confidenceInput.trim() === ''
      ? null
      : Number.isFinite(Number(confidenceInput))
        ? Math.max(0, Math.min(100, Math.round(Number(confidenceInput))))
        : null;

  const isDirty =
    title !== savedBriefing.title ||
    summary !== savedBriefing.summary ||
    bodyMarkdown !== savedBriefing.bodyMarkdown ||
    sourceName !== savedBriefing.sourceName ||
    sourceUrl !== savedBriefing.sourceUrl ||
    sourceFactSummary !== savedBriefing.sourceFactSummary ||
    surfaceNews !== savedBriefing.surfaceNews ||
    hiddenMechanism !== savedBriefing.hiddenMechanism ||
    secondOrderImpact !== savedBriefing.secondOrderImpact ||
    baseScenario !== savedBriefing.baseScenario ||
    counterScenario !== savedBriefing.counterScenario ||
    parsedConfidence !== savedBriefing.confidencePct ||
    biasNote !== savedBriefing.biasNote ||
    editorNote !== savedBriefing.editorNote ||
    thesisStatus !== savedBriefing.thesisStatus ||
    JSON.stringify(checkpoints) !== JSON.stringify(savedBriefing.checkpoints) ||
    JSON.stringify(followupLogs) !== JSON.stringify(savedBriefing.followupLogs);

  // Automatically mark owner devices to skip GA4 once authenticated in production
  useEffect(() => {
    if (!authenticated || localDevBypass) return;
    try {
      window.localStorage.setItem(GA4_IGNORE_STORAGE_KEY, '1');
    } catch {
      // ignore storage restrictions
    }
  }, [authenticated, localDevBypass]);

  // Restore saved quick-edit toggle preference on client mount
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(QUICK_EDIT_STORAGE_KEY);
      if (saved === '0') setQuickEditEnabled(false);
    } catch {
      // ignore storage access errors
    }
  }, []);

  const toggleQuickEdit = () => {
    setQuickEditEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(QUICK_EDIT_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Sync modal state whenever an inline drag edit saves
  const handleInlineBriefingSaved = useCallback((next: EditableBriefingData) => {
    setSavedBriefing(next);
    setTitle(next.title);
    setSummary(next.summary);
    setBodyMarkdown(next.bodyMarkdown);
    setSourceName(next.sourceName);
    setSourceUrl(next.sourceUrl);
    setSourceFactSummary(next.sourceFactSummary);
    setSurfaceNews(next.surfaceNews);
    setHiddenMechanism(next.hiddenMechanism);
    setSecondOrderImpact(next.secondOrderImpact);
    setBaseScenario(next.baseScenario);
    setCounterScenario(next.counterScenario);
    setConfidenceInput(next.confidencePct !== null ? String(next.confidencePct) : '');
    setBiasNote(next.biasNote);
    setEditorNote(next.editorNote);
    setThesisStatus(next.thesisStatus);
    setCheckpoints(next.checkpoints);
    setFollowupLogs(next.followupLogs);
  }, []);

  // Track visualViewport height while full modal is open so mobile virtual keyboard never hides bottom fields
  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      setModalViewport(null);
      return;
    }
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
  }, [open]);

  const closeEditor = useCallback(() => {
    if (isDirty && !window.confirm('저장하지 않은 수정 내용이 있습니다. 닫을까요?')) {
      return;
    }
    setOpen(false);
    setSaveError('');
    setAuthError('');
    const url = new URL(window.location.href);
    if (url.searchParams.has('edit')) {
      url.searchParams.delete('edit');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }, [isDirty]);

  const handleSave = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    setSaveError('');
    setSaveSuccess(false);
    try {
      const cleanedLogs = followupLogs
        .map((item) => ({
          date: item.date.trim(),
          tag: item.tag.trim(),
          note: item.note.trim(),
        }))
        .filter((item) => item.date.length >= 4 && item.note.length > 0);

      const cleanedCheckpoints = checkpoints
        .map((cp) => ({
          label: cp.label.trim(),
          status: cp.status,
          note: (cp.note ?? '').trim(),
        }))
        .filter((cp) => cp.label.length > 0);

      const res = await fetch('/api/editor/briefing', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          slug: savedBriefing.slug,
          title,
          summary,
          bodyMarkdown,
          sourceName,
          sourceUrl,
          sourceFactSummary,
          surfaceNews,
          hiddenMechanism,
          secondOrderImpact,
          baseScenario,
          counterScenario,
          confidencePct: parsedConfidence,
          biasNote,
          editorNote,
          thesisStatus,
          checkpoints: cleanedCheckpoints,
          followupLogs: cleanedLogs,
          learnStyle,
          editReason,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          setAuthenticated(false);
        }
        setSaveError(payload.error || '저장에 실패했습니다.');
        return;
      }

      setSaveSuccess(true);
      const nextUrl = new URL(window.location.href);
      if (nextUrl.searchParams.has('edit')) {
        nextUrl.searchParams.delete('edit');
        window.location.replace(nextUrl.pathname + nextUrl.search + nextUrl.hash);
      } else {
        window.location.reload();
      }
    } catch {
      setSaveError('네트워크 오류가 발생했습니다. 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  }, [
    baseScenario,
    biasNote,
    bodyMarkdown,
    checkpoints,
    counterScenario,
    editReason,
    editorNote,
    followupLogs,
    hiddenMechanism,
    learnStyle,
    parsedConfidence,
    savedBriefing.slug,
    saving,
    secondOrderImpact,
    sourceFactSummary,
    sourceName,
    sourceUrl,
    summary,
    surfaceNews,
    thesisStatus,
    title,
  ]);

  // Global keyboard shortcuts: Ctrl/Cmd+Shift+E opens editor, Ctrl/Cmd+S saves, Esc closes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setOpen((prev) => !prev);
        return;
      }
      if (open && authenticated && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
        return;
      }
      if (open && e.key === 'Escape') {
        e.preventDefault();
        closeEditor();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authenticated, closeEditor, handleSave, open]);

  // Mobile/PWA secret 5-tap unlock trigger on [data-editor-unlock-trigger] (published date / footer copyright)
  useEffect(() => {
    const REQUIRED_TAPS = 5;
    const TAP_WINDOW_MS = 1500;
    let tapCount = 0;
    let lastTapAt = 0;

    const onDocumentClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest('[data-editor-unlock-trigger]')) {
        tapCount = 0;
        return;
      }
      const now = Date.now();
      if (now - lastTapAt > TAP_WINDOW_MS) {
        tapCount = 1;
      } else {
        tapCount += 1;
      }
      lastTapAt = now;
      if (tapCount >= REQUIRED_TAPS) {
        tapCount = 0;
        lastTapAt = 0;
        setOpen(true);
      }
    };

    const onOpenEvent = () => setOpen(true);

    document.addEventListener('click', onDocumentClick);
    window.addEventListener('round:open-editor', onOpenEvent);
    return () => {
      document.removeEventListener('click', onDocumentClick);
      window.removeEventListener('round:open-editor', onOpenEvent);
    };
  }, []);

  // Lock background page scroll while modal is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Fetch recent edit/style-learning logs for this article whenever editor modal opens
  useEffect(() => {
    if (!open || !authenticated) return;
    const controller = new AbortController();
    setEditLogsLoading(true);
    fetch(`/api/editor/briefing?slug=${encodeURIComponent(briefing.slug)}`, {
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
  }, [authenticated, briefing.slug, open]);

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
      setAuthenticated(true);
      setLocalDevBypass(Boolean(payload.localDevBypass));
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
    setAuthenticated(false);
    setOpen(false);
  };

  const handleOpenPreview = async () => {
    setTab('preview');
    setPreviewLoading(true);
    try {
      const res = await fetch('/api/editor/briefing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ slug: savedBriefing.slug, bodyMarkdown }),
      });
      if (res.ok) {
        const data = (await res.json()) as { html?: string };
        setPreviewHtml(data.html ?? '');
      }
    } catch {
      setPreviewHtml('<p>미리보기를 불러오지 못했습니다.</p>');
    } finally {
      setPreviewLoading(false);
    }
  };

  const addCheckpointRow = () => {
    setCheckpoints((prev) => [...prev, { label: '', status: 'watch', note: '' }]);
  };

  const updateCheckpointRow = (
    idx: number,
    field: keyof CheckpointItem,
    value: string,
  ) => {
    setCheckpoints((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)),
    );
  };

  const removeCheckpointRow = (idx: number) => {
    setCheckpoints((prev) => prev.filter((_, i) => i !== idx));
  };

  const addFollowupRow = () => {
    setFollowupLogs((prev) => [...prev, { date: todayKstIsoDate(), tag: '후속 확인', note: '' }]);
  };

  const updateFollowupRow = (idx: number, field: keyof FollowupLogItem, value: string) => {
    setFollowupLogs((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)),
    );
  };

  const removeFollowupRow = (idx: number) => {
    setFollowupLogs((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <>
      {authenticated && (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            data-testid="quick-edit-toggle"
            aria-pressed={quickEditEnabled}
            onClick={toggleQuickEdit}
            title="본문 텍스트를 드래그해 바로 수정"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 ${
              quickEditEnabled
                ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)] text-[var(--accent-ink)]'
                : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                quickEditEnabled ? 'bg-[var(--brand-coral)]' : 'bg-[var(--border-strong)]'
              }`}
            />
            <span>빠른 수정</span>
          </button>

          <button
            type="button"
            data-testid="inline-edit-trigger"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] transition-colors duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--surface-accent-soft)] hover:text-[var(--accent-ink)]"
          >
            <svg
              className="h-3.5 w-3.5 shrink-0"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path
                d="M13.5 3.5l3 3L7 16H4v-3l9.5-9.5z"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>글 수정</span>
          </button>
        </div>
      )}

      <InlineCommentEditor
        authenticated={authenticated}
        enabled={quickEditEnabled}
        modalOpen={open}
        briefing={savedBriefing}
        onBriefingSaved={handleInlineBriefingSaved}
        onAuthExpired={() => setAuthenticated(false)}
      />

      {open && (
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
                <h2 className="text-base font-extrabold text-[var(--ink-primary)]">
                  편집 모드 열기
                </h2>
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
                  </div>
                  {isDirty && (
                    <span className="text-[11px] font-semibold text-[var(--accent-ink)]">
                      수정됨
                    </span>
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
                    className="rounded-lg bg-[var(--brand-coral)] px-3.5 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {saving ? '저장 중...' : saveSuccess ? '저장됨' : '저장'}
                  </button>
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
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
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
                        value={summary}
                        onChange={(e) => setSummary(e.target.value)}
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
                        value={bodyMarkdown}
                        onChange={(e) => setBodyMarkdown(e.target.value)}
                        className="min-h-[260px] w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-content)] px-3.5 py-2.5 text-[16px] leading-[1.75] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:min-h-[320px] sm:text-[13.5px]"
                      />
                    </div>

                    {/* Collapsible Auxiliary Sections */}
                    <details className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] p-3.5">
                      <summary className="cursor-pointer text-xs font-bold text-[var(--ink-primary)]">
                        출처 · 시나리오 · 주의할 점 · 에디터 메모 · 후속 업데이트
                      </summary>
                      <div className="mt-4 space-y-3.5">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                              출처 이름
                            </label>
                            <input
                              type="text"
                              value={sourceName}
                              onChange={(e) => setSourceName(e.target.value)}
                              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                              출처 URL
                            </label>
                            <input
                              type="url"
                              value={sourceUrl}
                              onChange={(e) => setSourceUrl(e.target.value)}
                              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                            출처 1줄 요약
                          </label>
                          <textarea
                            rows={2}
                            value={sourceFactSummary}
                            onChange={(e) => setSourceFactSummary(e.target.value)}
                            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                              기본 시나리오
                            </label>
                            <textarea
                              rows={3}
                              value={baseScenario}
                              onChange={(e) => setBaseScenario(e.target.value)}
                              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                              반대 시나리오
                            </label>
                            <textarea
                              rows={3}
                              value={counterScenario}
                              onChange={(e) => setCounterScenario(e.target.value)}
                              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                              주의할 점
                            </label>
                            <textarea
                              rows={2}
                              value={biasNote}
                              onChange={(e) => setBiasNote(e.target.value)}
                              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                              에디터 메모 (비우면 숨김)
                            </label>
                            <textarea
                              rows={2}
                              value={editorNote}
                              onChange={(e) => setEditorNote(e.target.value)}
                              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                              가설 상태
                            </label>
                            <select
                              value={thesisStatus}
                              onChange={(e) => setThesisStatus(e.target.value as ThesisStatus)}
                              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                            >
                              {THESIS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                              기본 시나리오 비중 (%, 비우면 분기 도식 표시)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={confidenceInput}
                              onChange={(e) => setConfidenceInput(e.target.value)}
                              placeholder="예: 65"
                              className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                              체크포인트
                            </span>
                            <button
                              type="button"
                              onClick={addCheckpointRow}
                              className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-ink)]"
                            >
                              + 항목 추가
                            </button>
                          </div>
                          <div className="space-y-2">
                            {checkpoints.map((cp, idx) => (
                              <div
                                key={idx}
                                className="flex flex-col gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-2.5 sm:flex-row sm:items-center"
                              >
                                <select
                                  value={cp.status}
                                  onChange={(e) => updateCheckpointRow(idx, 'status', e.target.value)}
                                  className="w-24 shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs font-semibold text-[var(--ink-primary)]"
                                >
                                  {CHECKPOINT_STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={cp.label}
                                  onChange={(e) => updateCheckpointRow(idx, 'label', e.target.value)}
                                  placeholder="체크포인트 항목"
                                  className="min-w-0 flex-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs text-[var(--ink-primary)]"
                                />
                                <input
                                  type="text"
                                  value={cp.note ?? ''}
                                  onChange={(e) => updateCheckpointRow(idx, 'note', e.target.value)}
                                  placeholder="보조 설명 (선택)"
                                  className="min-w-0 flex-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs text-[var(--ink-secondary)]"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeCheckpointRow(idx)}
                                  className="shrink-0 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--semantic-pressure)]"
                                >
                                  삭제
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                              사후 검증 · 후속 업데이트 기록
                            </span>
                            <button
                              type="button"
                              onClick={addFollowupRow}
                              className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-ink)]"
                            >
                              + 기록 추가
                            </button>
                          </div>
                          <div className="space-y-2">
                            {followupLogs.map((log, idx) => (
                              <div
                                key={idx}
                                className="flex flex-col gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-2.5 sm:flex-row sm:items-center"
                              >
                                <input
                                  type="text"
                                  value={log.date}
                                  onChange={(e) => updateFollowupRow(idx, 'date', e.target.value)}
                                  placeholder="YYYY-MM-DD"
                                  className="font-mono-num w-28 shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs text-[var(--ink-primary)]"
                                />
                                <input
                                  type="text"
                                  value={log.tag}
                                  onChange={(e) => updateFollowupRow(idx, 'tag', e.target.value)}
                                  placeholder="태그"
                                  className="w-28 shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs text-[var(--ink-primary)]"
                                />
                                <input
                                  type="text"
                                  value={log.note}
                                  onChange={(e) => updateFollowupRow(idx, 'note', e.target.value)}
                                  placeholder="후속 확인 내용"
                                  className="min-w-0 flex-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs text-[var(--ink-primary)]"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeFollowupRow(idx)}
                                  className="shrink-0 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--semantic-pressure)]"
                                >
                                  삭제
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </details>

                    {/* Collapsible Recent Style-Learning Edit Logs */}
                    <details
                      data-testid="inline-edit-logs"
                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] p-3.5"
                    >
                      <summary className="cursor-pointer text-xs font-bold text-[var(--ink-primary)]">
                        {(() => {
                          const learnCount = editLogs.filter((entry) => entry.learnStyle).length;
                          if (editLogsLoading && editLogs.length === 0) {
                            return '학습 기록 불러오는 중...';
                          }
                          if (editLogs.length > learnCount) {
                            return `학습 기록 ${learnCount}건 · 전체 수정 ${editLogs.length}건`;
                          }
                          return `학습 기록 ${learnCount}건`;
                        })()}
                      </summary>
                      <div className="mt-3 border-t border-[var(--border-hairline)] pt-3">
                        {editLogs.length === 0 ? (
                          <p className="text-xs text-[var(--ink-muted)]">
                            아직 기록된 수정 내역이 없습니다. 글을 수정해 저장하면 바뀐 문장이 여기에 기록됩니다.
                          </p>
                        ) : (
                          <ul className="divide-y divide-[var(--border-hairline)]">
                            {editLogs.map((entry) => (
                              <li key={entry.id} className="py-2.5 first:pt-0 last:pb-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                                  <span className="font-mono-num font-semibold text-[var(--ink-muted)]">
                                    {formatKstShortDateTime(entry.createdAt)}
                                  </span>
                                  {entry.editReason && (
                                    <span className="font-medium text-[var(--ink-secondary)]">
                                      {entry.editReason}
                                    </span>
                                  )}
                                  {!entry.learnStyle && (
                                    <span className="text-[var(--ink-muted)]">학습 제외</span>
                                  )}
                                </div>
                                <ul className="mt-1.5 space-y-1.5 text-xs leading-[1.55]">
                                  {entry.diffs.map((diff, dIdx) => (
                                    <li key={dIdx} className="break-keep">
                                      <span className="mr-1.5 font-semibold text-[var(--ink-secondary)]">
                                        {diff.label}
                                      </span>
                                      <span className="text-[var(--ink-muted)] line-through">
                                        {diff.before}
                                      </span>
                                      <span className="mx-1 text-[var(--ink-muted)]">→</span>
                                      <span className="text-[var(--ink-primary)]">
                                        {diff.after}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </details>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-7">
                    <h1 className="text-[22px] font-extrabold leading-[1.35] text-[var(--ink-primary)] sm:text-[26px]">
                      {title}
                    </h1>
                    {summary && (
                      <p className="mt-2.5 text-[15px] leading-[1.7] text-[var(--ink-secondary)]">
                        {summary}
                      </p>
                    )}
                    <hr className="my-5 border-[var(--border-hairline)]" />
                    {previewLoading ? (
                      <p className="text-xs text-[var(--ink-muted)]">미리보기 불러오는 중...</p>
                    ) : (
                      <div
                        className="editorial-prose"
                        dangerouslySetInnerHTML={{ __html: previewHtml }}
                      />
                    )}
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
      )}
    </>
  );
}
