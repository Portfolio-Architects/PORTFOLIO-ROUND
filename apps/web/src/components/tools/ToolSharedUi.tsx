import { useEffect, useRef, useState } from 'react';
import {
  trackShareEngage,
  trackShareLanding,
  trackToolBriefingClick,
  trackToolFirstInteract,
  trackToolNextClick,
  type AnalyticsToolId,
  type ShareSurface,
  type ToolInteractTrigger,
} from '../../lib/analytics-events.js';
import { cleanShareOrigin } from '../../lib/share/share-codec-core.js';
import {
  shareImageOrDownload,
  shareTextOrCopy,
  type ShareActionOutcome,
} from '../../lib/share/web-share.js';

export const TOOL_NUMERIC_INPUT_CLASS =
  'font-mono-num w-full rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink-primary)]';

export function resolveShareOrigin(shareUrl: string): string {
  return cleanShareOrigin(shareUrl);
}

export function toMan(krw: number): number {
  return Math.round(krw / 10_000);
}

export function parseManInput(raw: string, maxMan = 1_000_000): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(maxMan, Math.round(num));
}

export async function runToolShareText(
  options: Parameters<typeof shareTextOrCopy>[0],
): Promise<ShareActionOutcome> {
  if (import.meta.env.SSR && import.meta.env.PROD) return 'failed';
  return shareTextOrCopy(options);
}

export async function runToolShareImage(
  options: Parameters<typeof shareImageOrDownload>[0],
): Promise<ShareActionOutcome> {
  if (import.meta.env.SSR && import.meta.env.PROD) return 'failed';
  return shareImageOrDownload(options);
}

const TOOL_PATH_TO_ID: Readonly<Record<string, AnalyticsToolId>> = {
  '/tools/us-stock-tax': 'us-stock-tax',
  '/tools/tax-saving-accounts': 'tax-saving-accounts',
  '/tools/dividend-tax': 'dividend-tax',
  '/tools/us-etf-real-cost': 'us-etf-real-cost',
  '/tools/productive-isa': 'productive-isa',
  '/tools/dependent-1m-check': 'dependent-1m-check',
};

const VALID_TOOL_IDS = new Set<AnalyticsToolId>(Object.values(TOOL_PATH_TO_ID));

export function bindToolOutboundClickTracking(toolId: AnalyticsToolId): () => void {
  const onOutboundClick = (ev: MouseEvent) => {
    const targetEl = ev.target as Element | null;
    const nextAnchor = targetEl?.closest<HTMLAnchorElement>(
      'a[data-tool-next-from][data-tool-next-to]',
    );
    if (nextAnchor) {
      const from = nextAnchor.dataset.toolNextFrom;
      const to = nextAnchor.dataset.toolNextTo as AnalyticsToolId | undefined;
      if (from === toolId && to && VALID_TOOL_IDS.has(to)) {
        trackToolNextClick(from, to);
      }
      return;
    }

    const briefingLink = targetEl?.closest<HTMLAnchorElement>('a[data-tool-briefing-target]');
    if (briefingLink) {
      const targetType = briefingLink.getAttribute('data-tool-briefing-target');
      if (targetType === 'faq_briefing' || targetType === 'investor_life' || targetType === 'research') {
        trackToolBriefingClick({
          toolId,
          targetType,
          targetHref: briefingLink.getAttribute('href') || '',
        });
      }
      return;
    }

    const guideAnchor = targetEl?.closest<HTMLAnchorElement>('#tool-guide a[href]');
    if (!guideAnchor) return;
    const href = guideAnchor.getAttribute('href') || '';
    const cleanPath = href.split(/[?#]/)[0] ?? '';
    const linkedTool = TOOL_PATH_TO_ID[cleanPath];
    if (linkedTool && linkedTool !== toolId) {
      trackToolNextClick(toolId, linkedTool);
    } else if (cleanPath.startsWith('/briefings/')) {
      trackToolBriefingClick({ toolId, targetType: 'faq_briefing', targetHref: href });
    } else if (cleanPath === '/investor-life') {
      trackToolBriefingClick({ toolId, targetType: 'investor_life', targetHref: href });
    }
  };
  document.addEventListener('click', onOutboundClick);
  return () => document.removeEventListener('click', onOutboundClick);
}

export function useToolOutboundClickTracking(toolId: AnalyticsToolId, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    return bindToolOutboundClickTracking(toolId);
  }, [toolId, enabled]);
}

export function ToolPresetNotice({
  onReset,
  resetHref,
  label = '글에서 본 조건이 자동 입력됐습니다.',
}: {
  onReset: () => void;
  resetHref?: string;
  label?: string;
}) {
  return (
    <div
      data-testid="tool-preset-notice"
      role="status"
      className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5 text-xs text-[var(--ink-secondary)]"
    >
      <span>{label}</span>
      {resetHref ? (
        <a
          href={resetHref}
          data-q1-reset="1"
          className="cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current"
        >
          초기화
        </a>
      ) : (
        <button
          type="button"
          onClick={onReset}
          className="cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current"
        >
          초기화
        </button>
      )}
    </div>
  );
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
  toolId: AnalyticsToolId;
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
