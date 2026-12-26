import type { MarketPulseDirection, MarketPulseItem } from './market-pulse.js';

export function formatKstTimestamp(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isFinite(ms)
    ? `${new Date(ms + 324e5).toISOString().slice(5, 16).replace('-', '.').replace('T', ' ')} KST`
    : '';
}

export function directionKoLabel(direction: MarketPulseDirection): string {
  return direction === 'up' ? '상승' : direction === 'down' ? '하락' : '보합';
}

export function directionTextClass(direction: MarketPulseDirection): string {
  return direction === 'up'
    ? 'text-[var(--semantic-pressure)]'
    : direction === 'down'
      ? 'text-[var(--sector-cobalt)]'
      : 'text-[var(--ink-muted)]';
}

export function buildItemTooltip(item: MarketPulseItem, fetchedAt: string, stale: boolean): string {
  const t = formatKstTimestamp(item.asOf || fetchedAt);
  const s = stale ? '최근 저장 시세' : '지연 시세';
  return t ? `${item.label} · ${t} 기준 (${s})` : `${item.label} (${s})`;
}

export function splitMarketPulseItems(items: readonly MarketPulseItem[]): {
  fxItem: MarketPulseItem | null;
  tickerItems: MarketPulseItem[];
} {
  const fxItem = items.find((i) => i.id === 'usdkrw') ?? items[2] ?? null;
  return { fxItem, tickerItems: items.filter((i) => i.id !== fxItem?.id) };
}
