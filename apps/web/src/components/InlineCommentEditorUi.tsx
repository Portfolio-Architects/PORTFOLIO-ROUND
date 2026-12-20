export const INLINE_EDIT_TABS_TABLE = [
  { key: 'grid', label: '셀 편집' },
  { key: 'raw', label: '원문' },
] as const;

export const INLINE_COMPACT_INPUT_CLASS =
  'rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] sm:text-xs';

export const INLINE_SELECT_CLASS =
  'rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-1.5 py-1 text-xs text-[var(--ink-secondary)]';

export const INLINE_LABEL_CLASS =
  'mb-1 block text-[11px] font-semibold text-[var(--ink-secondary)]';

export const INLINE_RAW_TEXTAREA_CLASS =
  'font-mono-num w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] p-2.5 text-[16px] leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-xs';

export async function fetchEditorPreviewHtml(payload: {
  slug?: string;
  bodyMarkdown: string;
}): Promise<string> {
  try {
    const res = await fetch('/api/editor/briefing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as { html?: string };
      return data.html ?? '';
    }
    return '<p class="text-xs text-[var(--semantic-pressure)]">미리보기를 불러오지 못했습니다.</p>';
  } catch {
    return '<p class="text-xs text-[var(--semantic-pressure)]">미리보기 요청에 실패했습니다.</p>';
  }
}

export function EditorSanitizedPreview({
  loading,
  previewHtml,
  loadingLabel = '미리보기 불러오는 중...',
}: {
  loading: boolean;
  previewHtml: string;
  loadingLabel?: string;
}) {
  return loading ? (
    <p className="text-xs text-[var(--ink-muted)]">{loadingLabel}</p>
  ) : (
    <div className="editorial-prose" dangerouslySetInnerHTML={{ __html: previewHtml }} />
  );
}

export function InlineEditorTabsHeader<T extends string>({
  title,
  tabs,
  activeTab,
  onSelectTab,
  onCancel,
}: {
  title: string;
  tabs: ReadonlyArray<{ key: T; label: string }>;
  activeTab: T;
  onSelectTab: (next: T) => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
      <div className="flex items-center gap-2">
        <span className="text-xs font-bold text-[var(--ink-primary)]">{title}</span>
        <div
          role="tablist"
          className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5"
        >
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={activeTab === t.key}
              onClick={() => onSelectTab(t.key)}
              className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                activeTab === t.key
                  ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
      >
        닫기
      </button>
    </div>
  );
}

export function InlineEditFooter({
  learnStyle,
  editReason,
  saving,
  onLearnChange,
  onReasonChange,
  onCancel,
  onApply,
}: {
  learnStyle: boolean;
  editReason: string;
  saving: boolean;
  onLearnChange: (next: boolean) => void;
  onReasonChange: (next: string) => void;
  onCancel: () => void;
  onApply: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
      <div className="flex items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)] select-none">
          <input
            type="checkbox"
            checked={learnStyle}
            onChange={(e) => onLearnChange(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--brand-coral)]"
          />
          <span>문체 학습</span>
        </label>
        <input
          type="text"
          maxLength={120}
          value={editReason}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder="메모 (선택)"
          className="w-28 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-ink)] focus:outline-none sm:w-36 sm:text-[11px]"
        />
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          취소
        </button>
        <button
          type="button"
          data-testid="inline-comment-apply"
          disabled={saving}
          onClick={onApply}
          className="rounded-lg bg-[var(--brand-coral)] px-3 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {saving ? '저장 중...' : '적용'}
        </button>
      </div>
    </div>
  );
}
