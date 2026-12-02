import type { SectorCode } from '@second-order/shared';
import type { DbClient } from './db.js';

export type SectorFlowPeriod = '1d' | '1w' | '1m';
export type SectorFlowDirection = 'up' | 'down' | 'flat';

export interface SectorFlowPeriodMetrics {
  returnPct: number;
  returnDisplay: string;
  direction: SectorFlowDirection;
  rvol: number;
  rvolDisplay: string;
  sharePct: number;
}

export interface SectorFlowItem {
  sectorCode: SectorCode;
  ticker: string;
  price: number;
  priceDisplay: string;
  asOf: string;
  periods: Record<SectorFlowPeriod, SectorFlowPeriodMetrics>;
}

export interface SectorFlowPeriodSummary {
  avgReturnPct: number;
  avgReturnDisplay: string;
  direction: SectorFlowDirection;
  upCount: number;
  downCount: number;
  flatCount: number;
  leaderSectorCode: SectorCode | null;
}

export interface SectorFlowSnapshot {
  items: SectorFlowItem[];
  summary: Record<SectorFlowPeriod, SectorFlowPeriodSummary>;
  fetchedAt: string;
  stale: boolean;
}

export interface SectorFlowSpec {
  sectorCode: SectorCode;
  ticker: string;
}

export const SECTOR_FLOW_SPECS: readonly SectorFlowSpec[] = [
  { sectorCode: 'semiconductor_ai', ticker: 'SMH' },
  { sectorCode: 'power_energy', ticker: 'XLU' },
  { sectorCode: 'bio_health', ticker: 'XLV' },
  { sectorCode: 'defense_shipbuilding', ticker: 'ITA' },
  { sectorCode: 'mobility_battery', ticker: 'LIT' },
  { sectorCode: 'consumer_platform', ticker: 'XLY' },
  { sectorCode: 'materials_industrial', ticker: 'XLI' },
  { sectorCode: 'macro_shift', ticker: 'GLD' },
];

export const SECTOR_FLOW_CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_ROW_ID = 'sector_flow';
const FETCH_TIMEOUT_MS = 5_000;
const USER_AGENT =
  'Mozilla/5.0 (compatible; RoundEditorialDesk/1.0; +https://portfolio-trade.pages.dev)';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatReturn(rawPct: number): {
  returnPct: number;
  returnDisplay: string;
  direction: SectorFlowDirection;
} {
  const rounded = round2(rawPct);
  if (rounded > 0) {
    return { returnPct: rounded, returnDisplay: `+${rounded.toFixed(2)}%`, direction: 'up' };
  }
  if (rounded < 0) {
    return {
      returnPct: rounded,
      returnDisplay: `-${Math.abs(rounded).toFixed(2)}%`,
      direction: 'down',
    };
  }
  return { returnPct: 0, returnDisplay: '0.00%', direction: 'flat' };
}

function clampRvol(raw: number): { rvol: number; rvolDisplay: string } {
  const safe = Number.isFinite(raw) && raw > 0 ? Math.max(0.05, Math.min(9.99, raw)) : 1;
  const rounded = round2(safe);
  return { rvol: rounded, rvolDisplay: `${rounded.toFixed(2)}x` };
}

function average(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((acc, v) => acc + v, 0) / nums.length;
}

interface DailyBar {
  t: number;
  close: number;
  vol: number;
}

export function parseYahooSectorChart(
  spec: SectorFlowSpec,
  payload: unknown,
  fallbackIso: string,
): SectorFlowItem | null {
  const result = (
    payload as {
      chart?: {
        result?: Array<{
          timestamp?: unknown[];
          meta?: {
            regularMarketPrice?: unknown;
            regularMarketVolume?: unknown;
            regularMarketTime?: unknown;
            currentTradingPeriod?: {
              regular?: { start?: unknown; end?: unknown };
            };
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
  )?.chart?.result?.[0];

  if (!result) return null;
  const meta = result.meta;
  const timestamps = Array.isArray(result.timestamp) ? result.timestamp : [];
  const quote = result.indicators?.quote?.[0];
  const closes = Array.isArray(quote?.close) ? quote.close : [];
  const volumes = Array.isArray(quote?.volume) ? quote.volume : [];
  const rawMarketPrice = Number(meta?.regularMarketPrice);
  const rawMarketVolume = Number(meta?.regularMarketVolume);

  const bars: DailyBar[] = [];
  for (let i = 0; i < timestamps.length; i += 1) {
    const t = Number(timestamps[i]);
    const isLatestSlot = i === timestamps.length - 1;
    let close = Number(closes[i]);
    let vol = Number(volumes[i]);
    if (isLatestSlot && !(Number.isFinite(close) && close > 0) && Number.isFinite(rawMarketPrice) && rawMarketPrice > 0) {
      close = rawMarketPrice;
    }
    if (isLatestSlot && !(Number.isFinite(vol) && vol > 0) && Number.isFinite(rawMarketVolume) && rawMarketVolume > 0) {
      vol = rawMarketVolume;
    }
    if (Number.isFinite(t) && Number.isFinite(close) && close > 0 && Number.isFinite(vol) && vol > 0) {
      bars.push({ t, close, vol });
    }
  }

  if (bars.length < 2) return null;

  const latestBar = bars[bars.length - 1]!;
  const latestPrice =
    Number.isFinite(rawMarketPrice) && rawMarketPrice > 0 ? rawMarketPrice : latestBar.close;

  const rawMarketTime = Number(meta?.regularMarketTime);
  const asOf =
    Number.isFinite(rawMarketTime) && rawMarketTime > 0
      ? new Date(rawMarketTime * 1000).toISOString()
      : fallbackIso;

  // Pro-rate intraday session volume so 1D RVOL remains accurate during live US market hours
  let pacedLatestVol = latestBar.vol;
  const regStart = Number(meta?.currentTradingPeriod?.regular?.start);
  const regEnd = Number(meta?.currentTradingPeriod?.regular?.end);
  if (
    Number.isFinite(rawMarketTime) &&
    Number.isFinite(regStart) &&
    Number.isFinite(regEnd) &&
    regEnd > regStart &&
    rawMarketTime >= regStart &&
    rawMarketTime < regEnd
  ) {
    const elapsedFraction = Math.max(0.15, Math.min(1, (rawMarketTime - regStart) / (regEnd - regStart)));
    pacedLatestVol = latestBar.vol / elapsedFraction;
  }

  const n = bars.length;
  const prev1Close = bars[n - 2]!.close;
  const prev5Close = bars[Math.max(0, n - 6)]!.close;
  const prev20Close = bars[Math.max(0, n - 21)]!.close;

  const prev20VolSlice = bars.slice(Math.max(0, n - 21), n - 1).map((b) => b.vol);
  const avgVol20Baseline = average(prev20VolSlice) || latestBar.vol;
  const avgVol60Baseline = average(bars.map((b) => b.vol)) || latestBar.vol;
  const avgVol5Recent = average(
    bars.slice(Math.max(0, n - 5)).map((b, idx, arr) =>
      idx === arr.length - 1 ? pacedLatestVol : b.vol,
    ),
  );
  const avgVol20Recent = average(
    bars.slice(Math.max(0, n - 20)).map((b, idx, arr) =>
      idx === arr.length - 1 ? pacedLatestVol : b.vol,
    ),
  );

  const ret1d = formatReturn(((latestPrice - prev1Close) / prev1Close) * 100);
  const ret1w = formatReturn(((latestPrice - prev5Close) / prev5Close) * 100);
  const ret1m = formatReturn(((latestPrice - prev20Close) / prev20Close) * 100);

  const rvol1d = clampRvol(pacedLatestVol / avgVol20Baseline);
  const rvol1w = clampRvol(avgVol5Recent / avgVol60Baseline);
  const rvol1m = clampRvol(avgVol20Recent / avgVol60Baseline);

  return {
    sectorCode: spec.sectorCode,
    ticker: spec.ticker,
    price: round2(latestPrice),
    priceDisplay: latestPrice.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    asOf,
    periods: {
      '1d': { ...ret1d, ...rvol1d, sharePct: 0 },
      '1w': { ...ret1w, ...rvol1w, sharePct: 0 },
      '1m': { ...ret1m, ...rvol1m, sharePct: 0 },
    },
  };
}

export function finalizeSectorFlowSnapshot(
  rawItems: SectorFlowItem[],
  fetchedAt: string,
  stale: boolean,
): SectorFlowSnapshot {
  const items = rawItems.map((item) => ({
    ...item,
    periods: {
      '1d': { ...item.periods['1d'] },
      '1w': { ...item.periods['1w'] },
      '1m': { ...item.periods['1m'] },
    },
  }));

  const periods: SectorFlowPeriod[] = ['1d', '1w', '1m'];
  const summary = {} as Record<SectorFlowPeriod, SectorFlowPeriodSummary>;

  for (const period of periods) {
    const totalRvol = items.reduce((acc, item) => acc + item.periods[period].rvol, 0);
    let upCount = 0;
    let downCount = 0;
    let flatCount = 0;
    let leader: SectorFlowItem | null = null;

    for (const item of items) {
      const m = item.periods[period];
      m.sharePct = totalRvol > 0 ? round2((m.rvol / totalRvol) * 100) : 0;
      if (m.direction === 'up') upCount += 1;
      else if (m.direction === 'down') downCount += 1;
      else flatCount += 1;

      if (!leader || m.rvol > leader.periods[period].rvol) {
        leader = item;
      }
    }

    const avgRaw =
      items.length > 0
        ? items.reduce((acc, item) => acc + item.periods[period].returnPct, 0) / items.length
        : 0;
    const avgFmt = formatReturn(avgRaw);

    summary[period] = {
      avgReturnPct: avgFmt.returnPct,
      avgReturnDisplay: avgFmt.returnDisplay,
      direction: avgFmt.direction,
      upCount,
      downCount,
      flatCount,
      leaderSectorCode: leader?.sectorCode ?? null,
    };
  }

  return {
    items,
    summary,
    fetchedAt,
    stale,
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
      if (!res.ok) continue;
      const json = (await res.json()) as unknown;
      const parsed = parseYahooSectorChart(spec, json, nowIso);
      if (parsed) return parsed;
    } catch {
      // Fall through to mirror host
    }
  }
  return null;
}

function isValidSectorFlowSnapshot(value: unknown): value is SectorFlowSnapshot {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (!Array.isArray(obj.items) || typeof obj.fetchedAt !== 'string' || !obj.summary) return false;
  return obj.items.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const i = item as SectorFlowItem;
    return (
      typeof i.sectorCode === 'string' &&
      typeof i.ticker === 'string' &&
      Boolean(i.periods?.['1d']) &&
      Boolean(i.periods?.['1w']) &&
      Boolean(i.periods?.['1m'])
    );
  });
}

export async function readCachedSectorFlow(db: DbClient): Promise<SectorFlowSnapshot | null> {
  try {
    const row = await db
      .prepare('SELECT payload_json, updated_at FROM market_pulse_cache WHERE id = ?')
      .bind(CACHE_ROW_ID)
      .first<{ payload_json: string; updated_at: string }>();
    if (!row?.payload_json) return null;
    const parsed = JSON.parse(row.payload_json) as unknown;
    if (!isValidSectorFlowSnapshot(parsed)) return null;
    return {
      ...parsed,
      fetchedAt: parsed.fetchedAt || row.updated_at,
      stale: false,
    };
  } catch {
    return null;
  }
}

async function writeCachedSectorFlow(db: DbClient, snapshot: SectorFlowSnapshot): Promise<void> {
  const payloadJson = JSON.stringify({
    items: snapshot.items,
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
  forceRefresh?: boolean;
  ctx?: ExecutionContext;
}

export async function loadSectorFlow(
  db: DbClient | null,
  options: LoadSectorFlowOptions = {},
): Promise<SectorFlowSnapshot> {
  const fetchFn = options.fetchFn ?? fetch;
  const nowMs = options.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMs = options.ttlMs ?? SECTOR_FLOW_CACHE_TTL_MS;

  const cached = db ? await readCachedSectorFlow(db) : null;
  if (cached && cached.items.length === SECTOR_FLOW_SPECS.length && !options.forceRefresh) {
    const cachedMs = Date.parse(cached.fetchedAt);
    if (Number.isFinite(cachedMs) && nowMs - cachedMs < ttlMs) {
      return { ...cached, stale: false };
    }
  }

  const cachedBySector = new Map<SectorCode, SectorFlowItem>(
    (cached?.items ?? []).map((item) => [item.sectorCode, item]),
  );

  const liveResults = await Promise.all(
    SECTOR_FLOW_SPECS.map(async (spec) => {
      const liveItem = await fetchYahooSectorFlow(spec, fetchFn, nowIso);
      if (liveItem) return { item: liveItem, fresh: true };
      const fallback = cachedBySector.get(spec.sectorCode);
      if (fallback) return { item: fallback, fresh: false };
      return null;
    }),
  );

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
      if (options.ctx && typeof options.ctx.waitUntil === 'function') {
        options.ctx.waitUntil(writePromise);
      } else {
        await writePromise;
      }
    }
    return snapshot;
  }

  if (cached && cached.items.length > 0) {
    return { ...cached, stale: true };
  }

  return finalizeSectorFlowSnapshot([], nowIso, true);
}
