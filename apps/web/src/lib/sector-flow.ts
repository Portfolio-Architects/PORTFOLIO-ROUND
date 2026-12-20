import { readResponseJsonBounded } from './bounded-fetch.js';
import type { DbClient } from './db.js';
import {
  finalizeSectorFlowSnapshot,
  formatDollarVolume,
  formatKrwVolumeParts,
  formatReturn,
  formatTradingDateRange,
  formatUsTradingDate,
  round2,
  SECTOR_FLOW_SPECS,
  type FormattedVolumeParts,
  type SectorFlowDirection,
  type SectorFlowItem,
  type SectorFlowPeriod,
  type SectorFlowPeriodMetrics,
  type SectorFlowPeriodSummary,
  type SectorFlowSnapshot,
  type SectorFlowSpec,
  type SectorShareShift,
} from './sector-flow-shared.js';
import {
  hasAnySectorValuation,
  isValidSectorValuationSnapshot,
  isValuationSnapshotFresh,
  loadSectorValuation,
  SECTOR_VALUATION_CACHE_ROW_ID,
  SECTOR_VALUATION_CACHE_TTL_MS,
  type SectorValuationData,
  type SectorValuationSnapshot,
} from './sector-valuation.js';

export {
  finalizeSectorFlowSnapshot,
  formatDollarVolume,
  formatKrwVolumeParts,
  formatTradingDateRange,
  SECTOR_FLOW_SPECS,
  type FormattedVolumeParts,
  type SectorFlowDirection,
  type SectorFlowItem,
  type SectorFlowPeriod,
  type SectorFlowPeriodMetrics,
  type SectorFlowPeriodSummary,
  type SectorFlowSnapshot,
  type SectorFlowSpec,
  type SectorShareShift,
};

export const SECTOR_FLOW_CACHE_TTL_MS = 5 * 60 * 1000;
export const SECTOR_FLOW_STALE_SERVE_MAX_MS = 60 * 60 * 1000;
const CACHE_ROW_ID = 'sector_flow_v5';
const FETCH_TIMEOUT_MS = 5_000;
const MAX_SECTOR_CHART_BYTES = 1024 * 1024;
const MAX_VALID_UNIX_SECONDS = 4_102_444_800; // 2100-01-01T00:00:00Z
const USER_AGENT =
  'Mozilla/5.0 (compatible; RoundEditorialDesk/1.0; +https://roundfolio.net)';

interface DailyBar {
  t: number;
  close: number;
  vol: number;
}

function toFiniteNumber(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : Number.NaN;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return Number.NaN;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : Number.NaN;
  }
  return Number.NaN;
}

export function parseYahooSectorChart(
  spec: SectorFlowSpec,
  payload: unknown,
  fallbackIso: string,
): SectorFlowItem | null {
  if (!spec || !payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const rawResults = (
    payload as {
      chart?: {
        result?: Array<{
          timestamp?: unknown[];
          meta?: {
            regularMarketPrice?: unknown;
            regularMarketVolume?: unknown;
            regularMarketTime?: unknown;
          };
          indicators?: {
            quote?: Array<{
              close?: unknown[];
              volume?: unknown[];
            }>;
          };
        }>;
      };
    }
  )?.chart?.result;
  const result = Array.isArray(rawResults) ? rawResults[0] : undefined;

  if (!result) return null;
  const meta = result.meta;
  const timestamps = Array.isArray(result.timestamp) ? result.timestamp : [];
  const quote = Array.isArray(result.indicators?.quote) ? result.indicators.quote[0] : undefined;
  const closes = Array.isArray(quote?.close) ? quote.close : [];
  const volumes = Array.isArray(quote?.volume) ? quote.volume : [];
  const rawMarketPrice = toFiniteNumber(meta?.regularMarketPrice);
  const rawMarketVolume = toFiniteNumber(meta?.regularMarketVolume);

  const dedupedByDate = new Map<string, DailyBar>();
  for (let i = 0; i < timestamps.length; i += 1) {
    const t = toFiniteNumber(timestamps[i]);
    const isLatestSlot = i === timestamps.length - 1;
    let close = toFiniteNumber(closes[i]);
    let vol = toFiniteNumber(volumes[i]);
    if (
      isLatestSlot &&
      !(Number.isFinite(close) && close > 0) &&
      Number.isFinite(rawMarketPrice) &&
      rawMarketPrice > 0
    ) {
      close = rawMarketPrice;
    }
    if (
      isLatestSlot &&
      !(Number.isFinite(vol) && vol > 0) &&
      Number.isFinite(rawMarketVolume) &&
      rawMarketVolume > 0
    ) {
      vol = rawMarketVolume;
    }
    if (
      Number.isFinite(t) &&
      t > 0 &&
      t <= MAX_VALID_UNIX_SECONDS &&
      Number.isFinite(close) &&
      close > 0 &&
      Number.isFinite(vol) &&
      vol > 0
    ) {
      const dateKey = formatUsTradingDate(t);
      if (dateKey) {
        dedupedByDate.set(dateKey, { t, close, vol });
      }
    }
  }

  const bars: DailyBar[] = Array.from(dedupedByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, bar]) => bar);

  if (bars.length < 2) return null;

  const latestBar = bars[bars.length - 1]!;
  const latestPrice =
    Number.isFinite(rawMarketPrice) && rawMarketPrice > 0 ? rawMarketPrice : latestBar.close;

  const rawMarketTime = toFiniteNumber(meta?.regularMarketTime);
  const asOf =
    Number.isFinite(rawMarketTime) && rawMarketTime > 0 && rawMarketTime <= MAX_VALID_UNIX_SECONDS
      ? new Date(rawMarketTime * 1000).toISOString()
      : fallbackIso;

  const n = bars.length;
  const prev1Close = bars[n - 2]!.close;
  const prev5Close = bars[Math.max(0, n - 6)]!.close;
  const prev20Close = bars[Math.max(0, n - 21)]!.close;

  const sumDollarVol = (slice: DailyBar[], useLatestPriceOnLast = true) =>
    slice.reduce((acc, b, idx) => {
      const price = useLatestPriceOnLast && idx === slice.length - 1 ? latestPrice : b.close;
      return acc + price * b.vol;
    }, 0);

  const slice1w = bars.slice(Math.max(0, n - 5));
  const slice1m = bars.slice(Math.max(0, n - 20));
  const dv1d = latestPrice * latestBar.vol;
  const dv1w = sumDollarVol(slice1w);
  const dv1m = sumDollarVol(slice1m);
  if (!Number.isFinite(dv1d) || !Number.isFinite(dv1w) || !Number.isFinite(dv1m)) {
    return null;
  }

  // Non-overlapping preceding 20-trading-day baselines for volume activity & share rotation stats
  const baseSlice1d = bars.slice(Math.max(0, n - 21), Math.max(0, n - 1));
  const rawBaseDv1d =
    baseSlice1d.length >= 5 ? sumDollarVol(baseSlice1d, false) / baseSlice1d.length : undefined;
  const baseDv1d =
    rawBaseDv1d !== undefined && Number.isFinite(rawBaseDv1d) && rawBaseDv1d > 0
      ? rawBaseDv1d
      : undefined;

  const start1wIdx = Math.max(0, n - 5);
  const baseSlice1w = bars.slice(Math.max(0, start1wIdx - 20), start1wIdx);
  const rawBaseDv1w =
    baseSlice1w.length >= 5
      ? (sumDollarVol(baseSlice1w, false) / baseSlice1w.length) * slice1w.length
      : undefined;
  const baseDv1w =
    rawBaseDv1w !== undefined && Number.isFinite(rawBaseDv1w) && rawBaseDv1w > 0
      ? rawBaseDv1w
      : undefined;

  const start1mIdx = Math.max(0, n - 20);
  const baseSlice1m = bars.slice(Math.max(0, start1mIdx - 20), start1mIdx);
  const rawBaseDv1m =
    baseSlice1m.length >= 10
      ? (sumDollarVol(baseSlice1m, false) / baseSlice1m.length) * slice1m.length
      : undefined;
  const baseDv1m =
    rawBaseDv1m !== undefined && Number.isFinite(rawBaseDv1m) && rawBaseDv1m > 0
      ? rawBaseDv1m
      : undefined;

  const endDate = formatUsTradingDate(latestBar.t);
  const start1wDate = formatUsTradingDate(slice1w[0]!.t);
  const start1mDate = formatUsTradingDate(slice1m[0]!.t);

  const ret1d = formatReturn(((latestPrice - prev1Close) / prev1Close) * 100);
  const ret1w = formatReturn(((latestPrice - prev5Close) / prev5Close) * 100);
  const ret1m = formatReturn(((latestPrice - prev20Close) / prev20Close) * 100);

  return {
    ticker: spec.ticker,
    label: spec.label,
    colorHex: spec.colorHex,
    sectorCode: spec.sectorCode,
    price: round2(latestPrice),
    priceDisplay: latestPrice.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    asOf,
    periods: {
      '1d': {
        ...ret1d,
        dollarVolume: Math.round(dv1d),
        dollarVolumeDisplay: formatDollarVolume(dv1d),
        sharePct: 0,
        ...(baseDv1d !== undefined ? { baselineDollarVolume: Math.round(baseDv1d) } : {}),
        startDate: endDate,
        endDate,
        dateRangeDisplay: formatTradingDateRange(endDate, endDate),
      },
      '1w': {
        ...ret1w,
        dollarVolume: Math.round(dv1w),
        dollarVolumeDisplay: formatDollarVolume(dv1w),
        sharePct: 0,
        ...(baseDv1w !== undefined ? { baselineDollarVolume: Math.round(baseDv1w) } : {}),
        startDate: start1wDate,
        endDate,
        dateRangeDisplay: formatTradingDateRange(start1wDate, endDate),
      },
      '1m': {
        ...ret1m,
        dollarVolume: Math.round(dv1m),
        dollarVolumeDisplay: formatDollarVolume(dv1m),
        sharePct: 0,
        ...(baseDv1m !== undefined ? { baselineDollarVolume: Math.round(baseDv1m) } : {}),
        startDate: start1mDate,
        endDate,
        dateRangeDisplay: formatTradingDateRange(start1mDate, endDate),
      },
    },
  };
}

async function fetchYahooSectorFlow(
  spec: SectorFlowSpec,
  fetchFn: typeof fetch,
  nowIso: string,
): Promise<SectorFlowItem | null> {
  const hosts = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
  const encoded = encodeURIComponent(spec.ticker);

  for (const host of hosts) {
    try {
      const url = `${host}/v8/finance/chart/${encoded}?interval=1d&range=3mo`;
      const res = await fetchFn(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        continue;
      }
      const json = await readResponseJsonBounded(res, MAX_SECTOR_CHART_BYTES);
      if (json === null) continue;
      const parsed = parseYahooSectorChart(spec, json, nowIso);
      if (parsed) return parsed;
    } catch {
      // Fall through to mirror host
    }
  }
  return null;
}

function isValidSectorFlowSnapshot(value: unknown): value is SectorFlowSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  if (!Array.isArray(obj.items) || typeof obj.fetchedAt !== 'string' || !obj.summary) return false;
  const s = obj.summary as Record<string, { totalDollarVolumeDisplay?: unknown }>;
  if (
    typeof s?.['1d']?.totalDollarVolumeDisplay !== 'string' ||
    typeof s?.['1w']?.totalDollarVolumeDisplay !== 'string' ||
    typeof s?.['1m']?.totalDollarVolumeDisplay !== 'string'
  ) {
    return false;
  }
  return obj.items.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const i = item as SectorFlowItem;
    if (
      typeof i.ticker !== 'string' ||
      typeof i.label !== 'string' ||
      typeof i.sectorCode !== 'string' ||
      !Number.isFinite(i.price) ||
      i.price <= 0
    ) {
      return false;
    }
    return (['1d', '1w', '1m'] as const).every((p) => {
      const m = i.periods?.[p];
      return Boolean(
        m &&
          Number.isFinite(m.returnPct) &&
          Number.isFinite(m.dollarVolume) &&
          m.dollarVolume >= 0 &&
          typeof m.dollarVolumeDisplay === 'string' &&
          typeof m.returnDisplay === 'string',
      );
    });
  });
}

const SECTOR_TICKERS: readonly string[] = SECTOR_FLOW_SPECS.map((s) => s.ticker);

export function mergeValuationIntoSectorFlow(
  snapshot: SectorFlowSnapshot,
  valuation: SectorValuationSnapshot | null,
): SectorFlowSnapshot {
  if (!snapshot || !Array.isArray(snapshot.items) || !valuation || !hasAnySectorValuation(valuation)) {
    return snapshot;
  }

  return {
    ...snapshot,
    items: snapshot.items.map((item) => {
      const val = Object.prototype.hasOwnProperty.call(valuation.byTicker, item.ticker)
        ? valuation.byTicker[item.ticker]
        : undefined;
      if (!val) return item;
      const valuationData: SectorValuationData = {
        forwardPe: val.forwardPe,
        forwardPeDisplay: val.forwardPeDisplay,
        trailingPe: val.trailingPe,
        trailingPeDisplay: val.trailingPeDisplay,
        ...(val.asOfDate ? { asOfDate: val.asOfDate, asOfDisplay: val.asOfDisplay } : {}),
      };
      return {
        ...item,
        valuation: valuationData,
      };
    }),
    valuationSummary: valuation.summary,
  };
}

async function readCachedSectorBundle(db: DbClient): Promise<{
  flow: SectorFlowSnapshot | null;
  valuation: SectorValuationSnapshot | null;
}> {
  try {
    const res = await db
      .prepare('SELECT id, payload_json, updated_at FROM market_pulse_cache WHERE id IN (?, ?)')
      .bind(CACHE_ROW_ID, SECTOR_VALUATION_CACHE_ROW_ID)
      .all<{ id: string; payload_json: string; updated_at: string }>();

    let flow: SectorFlowSnapshot | null = null;
    let valuation: SectorValuationSnapshot | null = null;

    for (const row of res.results ?? []) {
      if (!row?.payload_json) continue;
      try {
        const parsed = JSON.parse(row.payload_json) as unknown;
        if (row.id === CACHE_ROW_ID && isValidSectorFlowSnapshot(parsed)) {
          flow = {
            ...parsed,
            fetchedAt: parsed.fetchedAt || row.updated_at,
            stale: false,
          };
        } else if (
          row.id === SECTOR_VALUATION_CACHE_ROW_ID &&
          isValidSectorValuationSnapshot(parsed)
        ) {
          valuation = {
            ...parsed,
            fetchedAt: parsed.fetchedAt || row.updated_at,
            stale: false,
          };
        }
      } catch {
        // Ignore malformed cache row
      }
    }

    return { flow, valuation };
  } catch {
    return { flow: null, valuation: null };
  }
}

export async function readCachedSectorFlow(db: DbClient): Promise<SectorFlowSnapshot | null> {
  const { flow, valuation } = await readCachedSectorBundle(db);
  if (!flow) return null;
  return mergeValuationIntoSectorFlow(flow, valuation);
}

async function writeCachedSectorFlow(db: DbClient, snapshot: SectorFlowSnapshot): Promise<void> {
  const payloadJson = JSON.stringify({
    items: snapshot.items.map(({ valuation: _v, ...rest }) => rest),
    summary: snapshot.summary,
    fetchedAt: snapshot.fetchedAt,
    stale: false,
  });
  try {
    await db
      .prepare(
        `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
      )
      .bind(CACHE_ROW_ID, payloadJson, snapshot.fetchedAt)
      .run();
  } catch {
    try {
      await db.exec(
        `CREATE TABLE IF NOT EXISTS market_pulse_cache (
          id TEXT PRIMARY KEY,
          payload_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );`,
      );
      await db
        .prepare(
          `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
        )
        .bind(CACHE_ROW_ID, payloadJson, snapshot.fetchedAt)
        .run();
    } catch {
      // Never break response when D1 write fails
    }
  }
}

export interface LoadSectorFlowOptions {
  fetchFn?: typeof fetch;
  nowMs?: number;
  ttlMs?: number;
  valuationTtlMs?: number;
  forceRefresh?: boolean;
  ctx?: ExecutionContext;
}

export async function loadSectorFlow(
  db: DbClient | null,
  options: LoadSectorFlowOptions = {},
): Promise<SectorFlowSnapshot> {
  const fetchFn = options.fetchFn ?? fetch;
  const nowMs =
    options.nowMs !== undefined && Number.isFinite(options.nowMs) && Math.abs(options.nowMs) <= 8.64e15
      ? options.nowMs
      : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMs =
    options.ttlMs !== undefined && Number.isFinite(options.ttlMs) && options.ttlMs > 0
      ? options.ttlMs
      : SECTOR_FLOW_CACHE_TTL_MS;
  const valuationTtlMs =
    options.valuationTtlMs !== undefined &&
    Number.isFinite(options.valuationTtlMs) &&
    options.valuationTtlMs > 0
      ? options.valuationTtlMs
      : SECTOR_VALUATION_CACHE_TTL_MS;

  const { flow: cached, valuation: cachedValuation } = db
    ? await readCachedSectorBundle(db)
    : { flow: null, valuation: null };

  const cachedAgeMs =
    cached && Number.isFinite(Date.parse(cached.fetchedAt))
      ? nowMs - Date.parse(cached.fetchedAt)
      : Number.POSITIVE_INFINITY;

  const isFlowFresh = Boolean(
    cached &&
      cached.items.length === SECTOR_FLOW_SPECS.length &&
      !options.forceRefresh &&
      cachedAgeMs >= 0 &&
      cachedAgeMs < ttlMs,
  );

  const isValFresh = Boolean(
    cachedValuation &&
      !options.forceRefresh &&
      isValuationSnapshotFresh(cachedValuation, SECTOR_TICKERS, nowMs, valuationTtlMs),
  );

  if (isFlowFresh && cached) {
    if (isValFresh) {
      return mergeValuationIntoSectorFlow({ ...cached, stale: false }, cachedValuation);
    }

    if (
      hasAnySectorValuation(cachedValuation) &&
      options.ctx &&
      typeof options.ctx.waitUntil === 'function' &&
      !options.forceRefresh
    ) {
      options.ctx.waitUntil(
        loadSectorValuation(db, SECTOR_TICKERS, {
          fetchFn,
          nowMs,
          ttlMs: valuationTtlMs,
          existingCache: cachedValuation,
          ctx: options.ctx,
        }).catch(() => undefined),
      );
      return mergeValuationIntoSectorFlow({ ...cached, stale: false }, cachedValuation);
    }

    const latestValuation = await loadSectorValuation(db, SECTOR_TICKERS, {
      fetchFn,
      nowMs,
      ttlMs: valuationTtlMs,
      forceRefresh: options.forceRefresh,
      existingCache: cachedValuation,
      ctx: options.ctx,
    });
    return mergeValuationIntoSectorFlow({ ...cached, stale: false }, latestValuation);
  }

  const refreshLiveSectorFlow = async (awaitDbWrite: boolean): Promise<SectorFlowSnapshot> => {
    const cachedByTicker = new Map<string, SectorFlowItem>(
      (cached?.items ?? []).map((item) => [item.ticker, item]),
    );

    const valuationPromise: Promise<SectorValuationSnapshot | null> = isValFresh
      ? Promise.resolve(cachedValuation)
      : loadSectorValuation(db, SECTOR_TICKERS, {
          fetchFn,
          nowMs,
          ttlMs: valuationTtlMs,
          forceRefresh: options.forceRefresh,
          existingCache: cachedValuation,
          ctx: options.ctx,
        });

    const [liveResults, latestValuation] = await Promise.all([
      Promise.all(
        SECTOR_FLOW_SPECS.map(async (spec) => {
          const liveItem = await fetchYahooSectorFlow(spec, fetchFn, nowIso);
          if (liveItem) return { item: liveItem, fresh: true };
          const fallback = cachedByTicker.get(spec.ticker);
          if (fallback) return { item: fallback, fresh: false };
          return null;
        }),
      ),
      valuationPromise,
    ]);

    const items: SectorFlowItem[] = [];
    let freshCount = 0;
    for (const entry of liveResults) {
      if (!entry) continue;
      items.push(entry.item);
      if (entry.fresh) freshCount += 1;
    }

    if (freshCount > 0) {
      const snapshot = finalizeSectorFlowSnapshot(
        items,
        nowIso,
        freshCount < SECTOR_FLOW_SPECS.length,
      );
      if (db) {
        const writePromise = writeCachedSectorFlow(db, snapshot);
        if (!awaitDbWrite && options.ctx && typeof options.ctx.waitUntil === 'function') {
          options.ctx.waitUntil(writePromise);
        } else {
          await writePromise;
        }
      }
      return mergeValuationIntoSectorFlow(snapshot, latestValuation);
    }

    if (cached && cached.items.length > 0) {
      return mergeValuationIntoSectorFlow({ ...cached, stale: true }, latestValuation);
    }

    return mergeValuationIntoSectorFlow(finalizeSectorFlowSnapshot([], nowIso, true), latestValuation);
  };

  // Serve warm D1 snapshot immediately while refreshing Yahoo Finance + valuation in background
  if (
    cached &&
    cached.items.length === SECTOR_FLOW_SPECS.length &&
    !options.forceRefresh &&
    cachedAgeMs >= 0 &&
    cachedAgeMs < SECTOR_FLOW_STALE_SERVE_MAX_MS &&
    options.ctx &&
    typeof options.ctx.waitUntil === 'function'
  ) {
    options.ctx.waitUntil(refreshLiveSectorFlow(true).catch(() => undefined));
    return mergeValuationIntoSectorFlow({ ...cached, stale: true }, cachedValuation);
  }

  return refreshLiveSectorFlow(false);
}
