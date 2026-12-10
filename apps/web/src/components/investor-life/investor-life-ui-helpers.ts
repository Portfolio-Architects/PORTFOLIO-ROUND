import { formatKrwMan } from '../../lib/investor-life/birth.js';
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

export function formatTurnDeltaBreakdown(params: {
  fromYear: number;
  toYear: number;
  yearsElapsed: number;
  netWorthDeltaMan: number;
  choiceNetWorthDeltaMan?: number;
  marketCompoundDeltaMan?: number;
  cashflowDeltaMan?: number;
}): string | null {
  const {
    fromYear,
    toYear,
    yearsElapsed,
    netWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan,
    cashflowDeltaMan,
  } = params;
  if (yearsElapsed <= 0) return null;
  const choice = choiceNetWorthDeltaMan ?? netWorthDeltaMan;
  const market = marketCompoundDeltaMan ?? 0;
  const cashflow = cashflowDeltaMan ?? netWorthDeltaMan - choice - market;
  if (market === 0 && cashflow === 0) return null;

  const periodLabel =
    yearsElapsed > 1 && toYear > fromYear
      ? `${fromYear}~${toYear - 1}년`
      : `${fromYear}년`;
  const parts: string[] = [`선택 ${formatSignedMan(choice)}`];
  if (market !== 0) {
    parts.push(`${periodLabel} 투자 ${formatSignedMan(market)}`);
  }
  if (cashflow !== 0) {
    parts.push(`생활정산 ${formatSignedMan(cashflow)}`);
  }
  return parts.join(' / ');
}

export function getStatToneClass(val: number): string {
  if (val < 35) return 'bg-[var(--semantic-pressure)]';
  if (val >= 70) return 'bg-[var(--semantic-benefit)]';
  return 'bg-[var(--ink-primary)]';
}

export const STAT_KEYS: ReadonlyArray<keyof LifeStats> = ['career', 'literacy', 'happiness', 'health'];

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
