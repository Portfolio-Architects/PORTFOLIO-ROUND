import type { StockChartSnapshot } from './stock-chart.js';

interface StockChartClientStore {
  snapshots: Map<string, StockChartSnapshot>;
  inflight: Map<string, Promise<StockChartSnapshot | null>>;
}

declare global {
  interface Window {
    __roundStockChartStore?: StockChartClientStore;
  }
}

function getStore(): StockChartClientStore | null {
  if (typeof window === 'undefined') return null;
  if (!window.__roundStockChartStore) {
    window.__roundStockChartStore = {
      snapshots: new Map(),
      inflight: new Map(),
    };
  }
  return window.__roundStockChartStore;
}

const MAX_CLIENT_CHART_CACHE_ENTRIES = 64;

function normalizeSymbol(tvSymbol: string): string {
  return typeof tvSymbol === 'string' ? tvSymbol.trim().toUpperCase() : '';
}

function writeSnapshot(
  store: StockChartClientStore,
  key: string,
  snapshot: StockChartSnapshot,
): boolean {
  const existing = store.snapshots.get(key);
  // Never overwrite a fresh snapshot with a stale one
  if (existing && !existing.stale && snapshot.stale) return false;
  if (!existing && store.snapshots.size >= MAX_CLIENT_CHART_CACHE_ENTRIES) {
    const oldestKey = store.snapshots.keys().next().value;
    if (oldestKey !== undefined) store.snapshots.delete(oldestKey);
  }
  store.snapshots.set(key, snapshot);
  return true;
}

export function getClientCachedStockChart(tvSymbol: string): StockChartSnapshot | null {
  const store = getStore();
  if (!store) return null;
  return store.snapshots.get(normalizeSymbol(tvSymbol)) ?? null;
}

export function seedClientStockChartCache(snapshot: StockChartSnapshot | null | undefined): void {
  if (!snapshot || !Array.isArray(snapshot.points) || snapshot.points.length < 2) return;
  const key = typeof snapshot.tvSymbol === 'string' ? normalizeSymbol(snapshot.tvSymbol) : '';
  if (!key) return;
  const store = getStore();
  if (!store) return;
  writeSnapshot(store, key, snapshot);
}

/**
 * Fetches `/api/stock-chart` with client-side in-memory caching and in-flight deduplication
 * shared across islands (e.g. ScenarioFlipCard, StockRsiChart, and `<details>` hover prefetch).
 */
export async function fetchClientStockChart(
  tvSymbol: string,
  options: { refresh?: boolean } = {},
): Promise<StockChartSnapshot | null> {
  const key = normalizeSymbol(tvSymbol);
  if (!key) return null;

  const store = getStore();
  const refresh = Boolean(options.refresh);

  if (!refresh && store) {
    const cached = store.snapshots.get(key);
    if (cached) return cached;
  }

  const inflightKey = `${key}:${refresh ? 'refresh' : 'fast'}`;
  if (store) {
    const pending = store.inflight.get(inflightKey);
    if (pending) return pending;
  }

  const query = refresh
    ? `/api/stock-chart?symbol=${encodeURIComponent(key)}&refresh=1`
    : `/api/stock-chart?symbol=${encodeURIComponent(key)}`;

  const promise = fetch(query, {
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        return null;
      }
      const data = (await res.json()) as StockChartSnapshot;
      if (
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data) ||
        !Array.isArray(data.points) ||
        data.points.length < 2
      ) {
        return null;
      }
      if (store) {
        writeSnapshot(store, key, data);
      }
      return data;
    })
    .catch(() => null)
    .finally(() => {
      if (store && store.inflight.get(inflightKey) === promise) {
        store.inflight.delete(inflightKey);
      }
    });

  if (store) {
    store.inflight.set(inflightKey, promise);
  }
  return promise;
}

/**
 * Fire-and-forget hover/focus prefetch for collapsed stock chart disclosures.
 * Warms both HTTP cache and shared in-memory snapshot store before the island hydrates.
 */
export function prefetchStockChart(tvSymbol: string): void {
  const key = normalizeSymbol(tvSymbol);
  if (!key) return;
  const store = getStore();
  if (!store) return;
  if (store.snapshots.has(key)) return;
  void fetchClientStockChart(key, { refresh: false });
}
