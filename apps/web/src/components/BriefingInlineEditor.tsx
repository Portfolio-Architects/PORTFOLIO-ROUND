import { lazy, Suspense, useCallback, useEffect, useState, type ComponentType } from 'react';
import {
  GA4_IGNORE_STORAGE_KEY,
  type CheckpointItem,
  type ContentStatus,
  type EditorialTrack,
  type FollowupLogItem,
  type ThesisStatus,
} from '@second-order/shared/client';
import type { EditLogEntry } from './BriefingEditorAuxSections.tsx';
import type { BriefingEditorModalProps } from './BriefingEditorModal.tsx';
import type { InlineCommentEditorProps } from './InlineCommentEditor.js';

const LazyInlineCommentEditor = lazy(
  (): Promise<{ default: ComponentType<InlineCommentEditorProps> }> =>
    import.meta.env.SSR && import.meta.env.PROD
      ? Promise.resolve({ default: () => null })
      : import('./InlineCommentEditor.js').then((mod) => ({ default: mod.InlineCommentEditor })),
);
const LazyBriefingEditorModal = lazy(
  (): Promise<{ default: ComponentType<BriefingEditorModalProps> }> =>
    import.meta.env.SSR && import.meta.env.PROD
      ? Promise.resolve({ default: () => null })
      : import('./BriefingEditorModal.tsx'),
);

export interface EditableBriefingData {
  slug: string;
  status?: ContentStatus;
  editorialTrack?: EditorialTrack;
  coverImageUrl?: string;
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
  parentBriefingSlug?: string;
}

const QUICK_EDIT_STORAGE_KEY = 'round:quick-edit-enabled';

export function cleanFollowupLogs(logs: readonly FollowupLogItem[]): FollowupLogItem[] {
  return logs
    .map((l) => ({ date: l.date.trim(), tag: l.tag.trim(), note: l.note.trim() }))
    .filter((l) => l.date.length >= 4 && l.note.length > 0);
}

export function cleanCheckpoints(items: readonly CheckpointItem[]): CheckpointItem[] {
  return items
    .map((c) => ({ label: c.label.trim(), status: c.status, note: (c.note ?? '').trim() }))
    .filter((c) => c.label.length > 0);
}

export function reloadWithoutEditParam(): void {
  const u = new URL(window.location.href);
  if (u.searchParams.has('edit')) {
    u.searchParams.delete('edit');
    window.location.replace(u.pathname + u.search + u.hash);
  } else {
    window.location.reload();
  }
}

interface BriefingInlineEditorProps {
  slug: string;
  status?: ContentStatus;
  briefing: EditableBriefingData | null;
  initialAuthenticated: boolean;
  initialLocalDevBypass: boolean;
  initialOpen: boolean;
}

function renderEditorToolbar(opts: {
  quickEditEnabled: boolean;
  isDraft: boolean;
  publishing: boolean;
  onToggleQuickEdit?: () => void;
  onOpenModal?: () => void;
  onPublishDraft?: () => void;
}) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        data-testid="quick-edit-toggle"
        aria-pressed={opts.quickEditEnabled}
        onClick={opts.onToggleQuickEdit}
        title="본문 텍스트를 드래그해 바로 수정"
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 ${
          opts.quickEditEnabled
            ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)] text-[var(--accent-ink)]'
            : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${
            opts.quickEditEnabled ? 'bg-[var(--brand-coral)]' : 'bg-[var(--border-strong)]'
          }`}
        />
        <span>빠른 수정</span>
      </button>

      <button
        type="button"
        data-testid="inline-edit-trigger"
        onClick={opts.onOpenModal}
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

      {opts.isDraft && (
        <button
          type="button"
          data-testid="inline-publish-btn"
          disabled={opts.publishing}
          onClick={opts.onPublishDraft}
          className="rounded-lg bg-[var(--brand-coral)] px-3 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {opts.publishing ? '발행 중...' : '발행'}
        </button>
      )}
    </div>
  );
}

function BriefingInlineEditorSsr({
  status,
  briefing,
  initialAuthenticated,
}: BriefingInlineEditorProps) {
  if (!initialAuthenticated) return null;
  return renderEditorToolbar({
    quickEditEnabled: true,
    isDraft: (briefing?.status ?? status) === 'draft',
    publishing: false,
  });
}

function BriefingInlineEditorClient({
  slug,
  status,
  briefing,
  initialAuthenticated,
  initialLocalDevBypass,
  initialOpen,
}: BriefingInlineEditorProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [localDevBypass, setLocalDevBypass] = useState(initialLocalDevBypass);
  const [open, setOpen] = useState(initialOpen);
  const [hydrated, setHydrated] = useState(false);
  const [quickEditEnabled, setQuickEditEnabled] = useState(true);
  const [savedBriefing, setSavedBriefing] = useState<EditableBriefingData | null>(briefing);
  const [fetchedEditLogs, setFetchedEditLogs] = useState<EditLogEntry[] | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingLoadError, setBriefingLoadError] = useState('');
  const [briefingFetchNonce, setBriefingFetchNonce] = useState(0);
  const [publishing, setPublishing] = useState(false);

  // Mount browser-only lazy editor portals strictly after hydration so SSR (which stubs
  // them to () => null for Worker bundle slimness) never triggers React #418 on ?edit=1.
  useEffect(() => {
    setHydrated(true);
  }, []);

  // Load full editable briefing payload from authenticated API only after unlock
  // so anonymous public HTML never duplicates raw bodyMarkdown in serialized island props.
  useEffect(() => {
    if (!authenticated || savedBriefing) return;
    const controller = new AbortController();
    setBriefingLoading(true);
    setBriefingLoadError('');
    fetch(
      `/api/editor/briefing?slug=${encodeURIComponent(slug)}&includeBriefing=1`,
      {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      },
    )
      .then(async (res) => {
        const payload = (await res.json().catch(() => ({}))) as {
          briefing?: EditableBriefingData;
          logs?: EditLogEntry[];
          error?: string;
        };
        if (controller.signal.aborted) return;
        if (res.status === 401) {
          setAuthenticated(false);
          return;
        }
        if (!res.ok || !payload.briefing) {
          setBriefingLoadError(payload.error || '편집 원문을 불러오지 못했습니다.');
          return;
        }
        setSavedBriefing(payload.briefing);
        if (Array.isArray(payload.logs)) {
          setFetchedEditLogs(payload.logs);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setBriefingLoadError('네트워크 오류로 편집 원문을 불러오지 못했습니다.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setBriefingLoading(false);
        }
      });
    return () => controller.abort();
  }, [authenticated, briefingFetchNonce, savedBriefing, slug]);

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

  const handleInlineBriefingSaved = useCallback((next: EditableBriefingData) => {
    setSavedBriefing(next);
  }, []);

  const handleAuthenticatedChange = useCallback((nextAuth: boolean, nextLocalBypass?: boolean) => {
    setAuthenticated(nextAuth);
    if (!nextAuth) {
      setSavedBriefing(null);
      setFetchedEditLogs(null);
      setBriefingLoadError('');
    }
    if (nextLocalBypass !== undefined) {
      setLocalDevBypass(nextLocalBypass);
    }
  }, []);

  // Global keyboard shortcut: Ctrl/Cmd+Shift+E toggles editor modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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

  const handlePublishDraft = async () => {
    if (publishing || !savedBriefing || !window.confirm('이 초안을 공개 발행할까요?')) return;
    setPublishing(true);
    try {
      const b = savedBriefing;
      const res = await fetch('/api/editor/briefing', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          ...b,
          checkpoints: cleanCheckpoints(b.checkpoints),
          followupLogs: cleanFollowupLogs(b.followupLogs),
          parentBriefingSlug: (b.parentBriefingSlug ?? '').trim(),
          targetStatus: 'published',
          learnStyle: false,
        }),
      });
      if (res.ok) {
        reloadWithoutEditParam();
        return;
      }
      if (res.status === 401) setAuthenticated(false);
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      window.alert(err.error || '발행에 실패했습니다.');
    } catch {
      window.alert('네트워크 오류가 발생했습니다.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <>
      {authenticated &&
        savedBriefing &&
        renderEditorToolbar({
          quickEditEnabled,
          isDraft: (savedBriefing.status ?? status) === 'draft',
          publishing,
          onToggleQuickEdit: toggleQuickEdit,
          onOpenModal: () => setOpen(true),
          onPublishDraft: () => void handlePublishDraft(),
        })}

      {hydrated && authenticated && savedBriefing && (
        <Suspense fallback={null}>
          <LazyInlineCommentEditor
            authenticated={authenticated}
            enabled={quickEditEnabled}
            modalOpen={open}
            briefing={savedBriefing}
            onBriefingSaved={handleInlineBriefingSaved}
            onAuthExpired={() => setAuthenticated(false)}
          />
        </Suspense>
      )}

      {hydrated && open && (
        <Suspense fallback={null}>
          <LazyBriefingEditorModal
            slug={slug}
            status={savedBriefing?.status ?? status}
            savedBriefing={savedBriefing}
            briefingLoading={briefingLoading}
            briefingLoadError={briefingLoadError}
            initialEditLogs={fetchedEditLogs}
            onRetryLoadBriefing={() => setBriefingFetchNonce((n) => n + 1)}
            authenticated={authenticated}
            localDevBypass={localDevBypass}
            onAuthenticatedChange={handleAuthenticatedChange}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}

export const BriefingInlineEditor: ComponentType<BriefingInlineEditorProps> =
  import.meta.env.SSR && import.meta.env.PROD
    ? BriefingInlineEditorSsr
    : BriefingInlineEditorClient;
