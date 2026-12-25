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
import type {
  ShareActionOutcome,
  shareImageOrDownload,
  shareTextOrCopy,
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
  const mod = await import('../../lib/share/web-share.js');
  return mod.shareTextOrCopy(options);
}

export async function runToolShareImage(
  options: Parameters<typeof shareImageOrDownload>[0],
): Promise<ShareActionOutcome> {
  if (import.meta.env.SSR && import.meta.env.PROD) return 'failed';
  const mod = await import('../../lib/share/web-share.js');
  return mod.shareImageOrDownload(options);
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

export function useToolOutboundClickTracking(toolId: AnalyticsToolId, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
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
  }, [toolId, enabled]);
}

export function ToolPresetNotice({
  onReset,
  label = '글에서 본 조건이 자동 입력됐습니다.',
}: {
  onReset: () => void;
  label?: string;
}) {
  return (
    <div
      data-testid="tool-preset-notice"
      role="status"
      className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5 text-xs text-[var(--ink-secondary)]"
    >
      <span>{label}</span>
      <button
        type="button"
        onClick={onReset}
        className="cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current"
      >
        초기화
      </button>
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

export function ToolManField({
  id,
  testId,
  label,
  value,
  onChange,
  unit = '만 원',
  maxVal = 100_000,
  minVal = 0,
  allowBlankZero = true,
}: {
  id: string;
  testId?: string;
  label: string;
  value: number;
  onChange: (next: number) => void;
  unit?: string;
  maxVal?: number;
  minVal?: number;
  allowBlankZero?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          data-testid={testId}
          type="text"
          inputMode="numeric"
          value={allowBlankZero && value === 0 ? '' : value.toLocaleString('ko-KR')}
          placeholder="0"
          onChange={(e) => {
            const parsed = parseManInput(e.target.value, maxVal);
            onChange(minVal > 0 ? Math.max(minVal, parsed || minVal) : parsed);
          }}
          className={`${TOOL_NUMERIC_INPUT_CLASS} ${unit.length > 2 ? 'pr-11' : 'pr-9'}`}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-[var(--ink-muted)]">
          {unit}
        </span>
      </div>
    </div>
  );
}

export function ToolRangeField({
  id,
  testId,
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
  accentValue = false,
}: {
  id: string;
  testId?: string;
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (next: number) => void;
  accentValue?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-xs font-bold text-[var(--ink-primary)]">
          {label}
        </label>
        <span
          className={`font-mono-num text-xs font-semibold ${
            accentValue ? 'text-[var(--accent-ink)]' : 'text-[var(--ink-primary)]'
          }`}
        >
          {valueLabel}
        </span>
      </div>
      <input
        id={id}
        data-testid={testId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--brand-coral)]"
      />
    </div>
  );
}

export function ToolSegButtons<T extends string>({
  options,
  value,
  onSelect,
  testIdPrefix,
  ariaLabel,
}: {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onSelect: (next: T) => void;
  testIdPrefix: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="grid grid-cols-3 gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-1"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            data-testid={`${testIdPrefix}${opt.value}`}
            aria-pressed={active}
            onClick={() => onSelect(opt.value)}
            className={`cursor-pointer truncate rounded-[4px] px-2 py-2 text-center text-xs transition-colors duration-150 ${
              active
                ? 'bg-[var(--ink-primary)] font-bold text-[var(--surface-content)]'
                : 'font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
