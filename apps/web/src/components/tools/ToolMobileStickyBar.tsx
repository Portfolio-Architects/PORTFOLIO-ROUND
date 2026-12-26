import { useEffect, useState } from 'react';
import { cleanBrowserTrackingParams } from '../../lib/tools/url-state.js';
import type { ToolGrade } from '../../lib/tools/us-stock-tax.js';
import { getToolGradeTone, useTransientStatus } from './ToolSharedUi.js';

export type StickyBarTone = 'default' | 'benefit' | 'pressure' | 'watch';

export interface ToolMobileStickyBarProps {
  label: string;
  value: string;
  grade?: ToolGrade;
  secondaryText?: string;
  tone?: StickyBarTone;
  targetId?: string;
  ctaLabel?: string;
}

const SUMMARY_SHARE_SELECTOR =
  '[data-testid="quick-share-summary-btn"], [data-testid^="tool-quick-share-copy-summary-"]';

const TONE_CLASSES: Record<StickyBarTone, readonly [string, string]> = {
  default: ['text-[var(--ink-primary)]', 'bg-[var(--ink-muted)]'],
  benefit: ['text-[var(--semantic-benefit)]', 'bg-[var(--semantic-benefit)]'],
  pressure: ['text-[var(--semantic-pressure)]', 'bg-[var(--semantic-pressure)]'],
  watch: ['text-[var(--semantic-watch)]', 'bg-[var(--semantic-watch)]'],
};

export function ToolMobileStickyBar({
  label,
  value,
  grade,
  secondaryText,
  tone = 'default',
  targetId = 'tool-result-section',
  ctaLabel = '결과 보기',
}: ToolMobileStickyBarProps) {
  const [hiddenByResult, setHiddenByResult] = useState(false);
  const { status: copyStatus, flash: flashCopy } = useTransientStatus<'idle' | 'copied'>('idle', 1800);

  useEffect(() => {
    cleanBrowserTrackingParams();
  }, []);

  useEffect(() => {
    const target = typeof IntersectionObserver !== 'undefined' && document.getElementById(targetId);
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setHiddenByResult(entry.isIntersecting || entry.boundingClientRect.top < 0);
      },
      { rootMargin: '0px 0px -96px 0px', threshold: 0 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  if (hiddenByResult) return null;

  const gradeTone = grade ? getToolGradeTone(grade) : null;
  const [valTone, dotTone] = TONE_CLASSES[tone];

  return (
    <div
      data-testid="tool-mobile-sticky-bar"
      role="region"
      aria-label="실시간 계산 요약"
      className="fixed inset-x-0 bottom-[calc(53px+env(safe-area-inset-bottom,0px))] z-30 border-t border-[var(--border-strong)] bg-[var(--surface-content)] lg:hidden"
    >
      <div className="mx-auto flex w-full max-w-[1400px] items-center justify-between gap-2 px-3 py-2 sm:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {grade && gradeTone ? (
            <span
              data-testid="mobile-sticky-grade"
              data-grade={grade}
              aria-label={`${grade}등급`}
              className="font-mono-num inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold leading-none"
              style={{ backgroundColor: gradeTone.bg, color: gradeTone.fg }}
            >
              {grade}
            </span>
          ) : (
            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dotTone}`} />
          )}
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden sm:flex-row sm:items-baseline sm:gap-1.5">
            <span className="truncate text-[11px] font-semibold leading-tight text-[var(--ink-secondary)]">
              {label}
            </span>
            <span
              data-testid="mobile-sticky-value"
              className={`truncate text-sm font-extrabold leading-tight tracking-[-0.02em] tabular-num ${valTone}`}
            >
              {value}
            </span>
            {secondaryText && (
              <span className="hidden truncate text-[11px] font-medium text-[var(--ink-muted)] tabular-num sm:inline">
                · {secondaryText}
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            data-testid="tool-mobile-sticky-share"
            aria-label="계산 결과 요약 복사"
            onClick={() => {
              const targetBtn = document.querySelector<HTMLButtonElement>(SUMMARY_SHARE_SELECTOR);
              if (!targetBtn) return;
              targetBtn.click();
              flashCopy('copied');
            }}
            className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--accent-border)] hover:text-[var(--accent-ink)]"
          >
            {copyStatus === 'copied' ? '복사됨' : '요약 복사'}
          </button>
          <button
            type="button"
            data-testid="tool-mobile-sticky-jump"
            onClick={() => {
              document.getElementById(targetId)?.scrollIntoView({
                behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
                  ? 'auto'
                  : 'smooth',
                block: 'start',
              });
            }}
            className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-[4px] bg-[var(--ink-primary)] px-2.5 py-1.5 text-xs font-semibold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90"
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
