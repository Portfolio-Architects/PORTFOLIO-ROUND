import { formatKrwMan } from '../../lib/investor-life/birth.js';
import type { AdaptiveStatLabelItem } from '../../lib/investor-life/era-context.js';
import type { TelemetryReactionCode } from '../../lib/investor-life/telemetry-schema.js';
import type { LifeStats, PortfolioAllocation } from '../../lib/investor-life/types.js';

const SESSION_STORAGE_KEY = 'round-investor-life-session-v1';

export function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return 'ssr-session-id';
  try {
    const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const generated = `il_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `il_${Date.now().toString(36)}_fallback`;
  }
}

export function createTelemetryRunId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `ilr_${Date.now().toString(36)}_${rand}`;
}

export const ENDING_REACTION_OPTIONS: ReadonlyArray<{ code: TelemetryReactionCode; label: string }> = [
  { code: 'fun', label: '재밌었다' },
  { code: 'moved', label: '여운이 남았다' },
  { code: 'predictable', label: '뻔했다' },
];

export function formatSignedPct(val: number): string {
  if (!Number.isFinite(val)) return '0.0%';
  const rounded = Math.abs(val) < 0.05 ? 0 : val;
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}%`;
}

export function formatSignedMan(val: number): string {
  if (!Number.isFinite(val) || val === 0) return '0원';
  return `${val > 0 ? '+' : ''}${formatKrwMan(val, { compact: true })}`;
}

export interface TurnDeltaBreakdownPart {
  id: 'choice' | 'market' | 'cashflow';
  label: string;
  valueText: string;
  tone: 'benefit' | 'pressure' | 'neutral';
}

export function buildTurnDeltaBreakdownParts(params: {
  fromYear?: number;
  year?: number;
  toYear: number;
  yearsElapsed: number;
  toAge?: number;
  netWorthDeltaMan: number;
  choiceNetWorthDeltaMan?: number;
  marketCompoundDeltaMan?: number;
  cashflowDeltaMan?: number;
}): TurnDeltaBreakdownPart[] {
  const {
    toYear,
    yearsElapsed,
    toAge,
    netWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan,
    cashflowDeltaMan,
  } = params;
  const fromYear = params.fromYear ?? params.year ?? 0;
  if (yearsElapsed <= 0) return [];
  const choice = choiceNetWorthDeltaMan ?? netWorthDeltaMan;
  const market = marketCompoundDeltaMan ?? 0;
  const cashflow = cashflowDeltaMan ?? netWorthDeltaMan - choice - market;
  if (market === 0 && cashflow === 0) return [];

  const endYear = yearsElapsed > 1 && toYear > fromYear ? toYear - 1 : fromYear;
  const periodLabel =
    yearsElapsed > 1 && toYear > fromYear ? `${fromYear}~${endYear}년` : `${fromYear}년`;
  const marketKindLabel =
    endYear < 1975 || (toAge !== undefined && toAge <= 12) ? '가계 자산' : '투자';
  const toTone = (n: number): 'benefit' | 'pressure' | 'neutral' =>
    n > 0 ? 'benefit' : n < 0 ? 'pressure' : 'neutral';

  const parts: TurnDeltaBreakdownPart[] = [
    {
      id: 'choice',
      label: '선택',
      valueText: formatSignedMan(choice),
      tone: toTone(choice),
    },
  ];
  if (market !== 0) {
    parts.push({
      id: 'market',
      label: `${periodLabel} ${marketKindLabel}`,
      valueText: formatSignedMan(market),
      tone: toTone(market),
    });
  }
  if (cashflow !== 0) {
    parts.push({
      id: 'cashflow',
      label: '생활정산',
      valueText: formatSignedMan(cashflow),
      tone: toTone(cashflow),
    });
  }
  return parts;
}

export function formatTurnDeltaBreakdown(params: {
  fromYear: number;
  toYear: number;
  yearsElapsed: number;
  toAge?: number;
  netWorthDeltaMan: number;
  choiceNetWorthDeltaMan?: number;
  marketCompoundDeltaMan?: number;
  cashflowDeltaMan?: number;
}): string | null {
  const parts = buildTurnDeltaBreakdownParts(params);
  if (parts.length === 0) return null;
  return parts.map((p) => `${p.label} ${p.valueText}`).join(' / ');
}

export function getBreakdownToneClass(tone: TurnDeltaBreakdownPart['tone']): string {
  if (tone === 'benefit') return 'text-[var(--semantic-benefit)]';
  if (tone === 'pressure') return 'text-[var(--semantic-pressure)]';
  return 'text-[var(--ink-secondary)]';
}

export function getDeltaToneClass(val: number, invertSign = false): string {
  const positive = invertSign ? val < 0 : val > 0;
  return positive ? 'text-[var(--semantic-benefit)]' : 'text-[var(--semantic-pressure)]';
}

export function compactBreakdownLabel(label: string): string {
  return label
    .replace(/^(\d{2})(\d{2})~(\d{2})(\d{2})년 (투자|가계 자산)$/, '$2~$4년 $5')
    .replace(/^(\d{2})(\d{2})년 가계 자산$/, '$2년 가계 자산');
}

export function getStatToneClass(val: number): string {
  if (val < 35) return 'bg-[var(--semantic-pressure)]';
  if (val >= 70) return 'bg-[var(--semantic-benefit)]';
  return 'bg-[var(--ink-primary)]';
}

export const STAT_KEYS: ReadonlyArray<keyof LifeStats> = ['career', 'literacy', 'happiness', 'health'];

export function getStatDisplayByKey(
  items: readonly AdaptiveStatLabelItem[],
  key: keyof LifeStats,
): { label: string; shortLabel: string } {
  const found = items.find((item) => item.key === key);
  return found ? { label: found.label, shortLabel: found.shortLabel } : { label: key, shortLabel: key };
}

export const ALLOC_BAR_COLORS: Record<keyof PortfolioAllocation, string> = {
  cashPct: 'var(--strat-direct)',
  krStockPct: 'var(--strat-isa)',
  usStockPct: 'var(--strat-combo)',
  highRiskPct: 'var(--strat-pension)',
};

export const ALLOC_KEYS: ReadonlyArray<keyof PortfolioAllocation> = [
  'cashPct',
  'krStockPct',
  'usStockPct',
  'highRiskPct',
];

const ALLOC_ADJUST_ORDER: ReadonlyArray<keyof PortfolioAllocation> = [
  'cashPct',
  'usStockPct',
  'krStockPct',
  'highRiskPct',
];

/**
 * Pure portfolio allocation adjuster keeping the 4 weights within [0, 100] and summing to 100.
 * Returns null if the target weight is already at the clamped boundary (no-op).
 */
export function computeAdjustedAllocation(
  allocation: PortfolioAllocation,
  key: keyof PortfolioAllocation,
  delta: number,
): PortfolioAllocation | null {
  const current = allocation[key];
  const nextVal = Math.max(0, Math.min(100, current + delta));
  if (nextVal === current) return null;

  const updated: PortfolioAllocation = { ...allocation, [key]: nextVal };
  let remaining = nextVal - current;
  for (const otherKey of ALLOC_ADJUST_ORDER) {
    if (otherKey === key || remaining === 0) continue;
    if (remaining > 0) {
      const take = Math.min(updated[otherKey], remaining);
      updated[otherKey] -= take;
      remaining -= take;
    } else {
      const add = Math.min(100 - updated[otherKey], -remaining);
      updated[otherKey] += add;
      remaining += add;
    }
  }
  return updated;
}

const DIALOG_FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary:not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])';

export function getDialogFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(DIALOG_FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null,
  );
}

export function trapDialogFocusKeyDown(container: HTMLElement | null, e: KeyboardEvent): void {
  if (e.key !== 'Tab' || !container) return;
  const focusables = getDialogFocusableElements(container);
  if (focusables.length === 0) {
    e.preventDefault();
    return;
  }
  const first = focusables[0]!;
  const last = focusables[focusables.length - 1]!;
  const active = document.activeElement as HTMLElement | null;
  if (!active || !container.contains(active)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus({ preventScroll: true });
    return;
  }
  if (
    e.shiftKey &&
    (active === first || Boolean(active.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING))
  ) {
    e.preventDefault();
    last.focus({ preventScroll: true });
  } else if (
    !e.shiftKey &&
    (active === last || Boolean(last.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING))
  ) {
    e.preventDefault();
    first.focus({ preventScroll: true });
  }
}
