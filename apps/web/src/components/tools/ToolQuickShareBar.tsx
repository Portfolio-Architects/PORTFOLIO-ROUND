import type { AnalyticsToolId } from '../../lib/analytics-events.js';
import {
  runQuickShareFromButton,
  type QuickShareKind,
} from '../../lib/tools/quick-share-runner.js';
import type { ShareCardPayload } from '../../lib/tools/share-card-canvas.js';

export interface ToolQuickShareBarProps {
  toolId: AnalyticsToolId;
  conditionUrl: string;
  summaryText: string;
  summaryTitle: string;
  cardPayload: ShareCardPayload;
  pngFilename: string;
  strategyCode?: string;
  compact?: boolean;
  hint?: string;
}

const SECONDARY_BTN_CLASS =
  'cursor-pointer rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--surface-accent-soft)] hover:text-[var(--accent-ink)]';

export function ToolQuickShareBar({
  toolId,
  conditionUrl,
  summaryText,
  summaryTitle,
  cardPayload,
  pngFilename,
  strategyCode = 'condition_share',
  compact = false,
  hint = '입력 조건이 담긴 링크와 요약 텍스트를 블로그·카페에 바로 붙여넣을 수 있습니다.',
}: ToolQuickShareBarProps) {
  const trigger = (btn: HTMLButtonElement, kind: QuickShareKind) => {
    void runQuickShareFromButton(btn.closest<HTMLElement>('[data-q1-share-bar="1"]'), btn, kind);
  };

  return (
    <div
      data-testid={`tool-quick-share-bar-${toolId}`}
      data-q1-share-bar="1"
      data-tool-id={toolId}
      data-share-url={conditionUrl}
      data-share-summary={summaryText}
      data-share-title={summaryTitle}
      data-png-filename={pngFilename}
      data-strategy-code={strategyCode}
      data-card-payload={JSON.stringify(cardPayload)}
      className={compact ? 'space-y-2 border-t border-[var(--border-hairline)] pt-3.5' : 'space-y-2 border-t border-[var(--border-hairline)] pt-4'}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <button
          type="button"
          data-testid="quick-share-link-btn"
          onClick={(e) => trigger(e.currentTarget, 'link')}
          className={SECONDARY_BTN_CLASS}
        >
          조건 링크 복사
        </button>
        <button
          type="button"
          data-testid="quick-share-summary-btn"
          onClick={(e) => trigger(e.currentTarget, 'summary')}
          className="cursor-pointer rounded-[4px] bg-[var(--ink-primary)] px-3 py-2 text-xs font-semibold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90"
        >
          결과 요약 복사
        </button>
        <button
          type="button"
          data-testid="quick-share-png-btn"
          data-png-status="idle"
          onClick={(e) => trigger(e.currentTarget, 'png')}
          className={SECONDARY_BTN_CLASS}
        >
          결과 카드 저장(PNG)
        </button>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
        <span className="break-keep">{hint}</span>
        <span
          role="status"
          aria-live="polite"
          data-q1-live-status="1"
          className="font-semibold text-[var(--accent-ink)]"
        />
      </div>
    </div>
  );
}
