import { useEffect, useState } from 'react';
import type { ToolGrade } from '../../lib/tools/us-stock-tax.js';
import { getToolGradeTone } from './ToolSharedUi.js';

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

const TONE_VALUE_CLASS: Record<StickyBarTone, string> = {
  default: 'text-[var(--ink-primary)]',
  benefit: 'text-[var(--semantic-benefit)]',
  pressure: 'text-[var(--semantic-pressure)]',
  watch: 'text-[var(--semantic-watch)]',
};

const TONE_DOT_CLASS: Record<StickyBarTone, string> = {
  default: 'bg-[var(--ink-muted)]',
  benefit: 'bg-[var(--semantic-benefit)]',
  pressure: 'bg-[var(--semantic-pressure)]',
  watch: 'bg-[var(--semantic-watch)]',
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

  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
    const target = document.getElementById(targetId);
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setHiddenByResult(entry.isIntersecting || entry.boundingClientRect.top < 0);
      },
      {
        rootMargin: '0px 0px -96px 0px',
        threshold: 0,
      },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  if (hiddenByResult) return null;

  const gradeTone = grade ? getToolGradeTone(grade) : null;

  const handleJump = () => {
    const target = document.getElementById(targetId);
    if (!target) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  return (
    <div
      data-testid="tool-mobile-sticky-bar"
      role="region"
      aria-label="실시간 계산 요약"
      className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] z-30 border-t border-[var(--border-strong)] bg-[var(--surface-content)] lg:hidden"
    >
      <div className="mx-auto flex w-full max-w-[1400px] items-center justify-between gap-2.5 px-3.5 py-2 sm:px-8">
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
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${TONE_DOT_CLASS[tone]}`}
            />
          )}
          <div className="flex min-w-0 flex-1 items-baseline gap-1.5 overflow-hidden">
            <span className="shrink-0 text-[11.5px] font-semibold text-[var(--ink-secondary)]">
              {label}
            </span>
            <span
              data-testid="mobile-sticky-value"
              className={`truncate text-[14.5px] font-extrabold leading-none tracking-[-0.02em] tabular-num ${TONE_VALUE_CLASS[tone]}`}
            >
              {value}
            </span>
            {secondaryText && (
              <span className="hidden truncate text-[11px] font-medium text-[var(--ink-muted)] tabular-num min-[360px]:inline">
                · {secondaryText}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          data-testid="tool-mobile-sticky-jump"
          onClick={handleJump}
          className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center justify-center rounded-[4px] bg-[var(--ink-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90"
        >
          {ctaLabel}
        </button>
      </div>
    </div>
  );
}
