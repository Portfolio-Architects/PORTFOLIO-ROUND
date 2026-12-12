import { lazy, Suspense, useCallback, useEffect, useState, type ComponentType } from 'react';
import {
  GA4_IGNORE_STORAGE_KEY,
  type CheckpointItem,
  type FollowupLogItem,
  type ThesisStatus,
} from '@second-order/shared/client';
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

interface BriefingInlineEditorProps {
  briefing: EditableBriefingData;
  initialAuthenticated: boolean;
  initialLocalDevBypass: boolean;
  initialOpen: boolean;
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
  const [hydrated, setHydrated] = useState(false);
  const [quickEditEnabled, setQuickEditEnabled] = useState(true);
  const [savedBriefing, setSavedBriefing] = useState<EditableBriefingData>(briefing);

  // Mount browser-only lazy editor portals strictly after hydration so SSR (which stubs
  // them to () => null for Worker bundle slimness) never triggers React #418 on ?edit=1.
  useEffect(() => {
    setHydrated(true);
  }, []);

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

      {hydrated && authenticated && (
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
            savedBriefing={savedBriefing}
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
