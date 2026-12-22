import { useEffect, useRef, useState } from 'react';
import {
  trackShareEngage,
  trackShareLanding,
  trackToolFirstInteract,
  type ShareSurface,
  type ToolInteractTrigger,
} from '../../lib/analytics-events.js';
import { cleanShareOrigin } from '../../lib/share/share-codec-core.js';
import type { ToolId } from '../../lib/tools/ranking-stats.js';

export const TOOL_NUMERIC_INPUT_CLASS =
  'font-mono-num w-full rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink-primary)]';

export function resolveShareOrigin(shareUrl: string): string {
  return cleanShareOrigin(shareUrl);
}

export function useTransientStatus<T extends string>(initial: T, resetMs = 2000) {
  const [status, setStatus] = useState<T>(initial);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const flash = (next: T, customMs = resetMs) => {
    setStatus(next);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setStatus(initial), customMs);
  };

  const setImmediate = (next: T) => {
    window.clearTimeout(timerRef.current);
    setStatus(next);
  };

  return { status, flash, setImmediate };
}

export function useToolShareLifecycle(params: {
  toolId: ToolId;
  surface: ShareSurface;
  sharedRefId: string | null;
}): (trigger: ToolInteractTrigger) => void {
  const { toolId, surface, sharedRefId } = params;
  const hasTrackedInteractRef = useRef<boolean>(false);
  const trackedLandingRef = useRef<boolean>(false);

  useEffect(() => {
    if (!sharedRefId || trackedLandingRef.current) return;
    trackedLandingRef.current = true;
    trackShareLanding({
      surface,
      shareKind: 'scorecard',
      sharedRefId,
    });
  }, [surface, sharedRefId]);

  return (trigger: ToolInteractTrigger) => {
    if (hasTrackedInteractRef.current) return;
    hasTrackedInteractRef.current = true;
    trackToolFirstInteract(toolId, trigger, sharedRefId ? { fromShare: true } : undefined);
    if (sharedRefId) {
      trackShareEngage({
        surface,
        shareKind: 'scorecard',
        action: trigger,
      });
    }
  };
}

export function ToolHelpToggleButton({
  label,
  open,
  onToggle,
  className = '',
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={open}
      onClick={onToggle}
      className={`inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border text-[11px] font-bold transition-colors duration-150 ${
        open
          ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
          : 'border-[var(--border-strong)] text-[var(--ink-muted)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
      }${className ? ` ${className}` : ''}`}
    >
      ?
    </button>
  );
}

export function ToolSwitchTrack({ compact = false }: { compact?: boolean }) {
  return (
    <>
      <span
        className={`${compact ? 'h-[20px] w-[36px]' : 'h-[22px] w-[38px]'} rounded-full bg-[var(--border-strong)] transition-colors duration-150 peer-checked:bg-[var(--brand-coral)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent-ink)]`}
      />
      <span
        className={`pointer-events-none absolute top-[2px] left-[2px] ${compact ? 'h-[16px] w-[16px]' : 'h-[18px] w-[18px]'} rounded-full bg-white transition-transform duration-150 peer-checked:translate-x-4`}
      />
    </>
  );
}
