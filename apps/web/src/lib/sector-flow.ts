import type { DbClient } from './db.js';
import {
  formatDollarVolume,
  formatKrwVolumeParts,
  formatReturn,
  formatSignedOneDecimal,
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
const CACHE_ROW_ID = 'sector_flow_v5';
const FETCH_TIMEOUT_MS = 5_000;
const USER_AGENT =
  'Mozilla/5.0 (compatible; RoundEditorialDesk/1.0; +https://roundfolio.net)';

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
      Number.isFinite(close) &&
      close > 0 &&
      Number.isFinite(vol) &&
      vol > 0
    ) {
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

  // Non-overlapping preceding 20-trading-day baselines for volume activity & share rotation stats
  const baseSlice1d = bars.slice(Math.max(0, n - 21), Math.max(0, n - 1));
  const baseDv1d =
    baseSlice1d.length >= 5 ? sumDollarVol(baseSlice1d, false) / baseSlice1d.length : undefined;

  const start1wIdx = Math.max(0, n - 5);
  const baseSlice1w = bars.slice(Math.max(0, start1wIdx - 20), start1wIdx);
  const baseDv1w =
    baseSlice1w.length >= 5
      ? (sumDollarVol(baseSlice1w, false) / baseSlice1w.length) * slice1w.length
      : undefined;

  const start1mIdx = Math.max(0, n - 20);
  const baseSlice1m = bars.slice(Math.max(0, start1mIdx - 20), start1mIdx);
  const baseDv1m =
    baseSlice1m.length >= 10
      ? (sumDollarVol(baseSlice1m, false) / baseSlice1m.length) * slice1m.length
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
    const totalDv = items.reduce((acc, item) => acc + item.periods[period].dollarVolume, 0);
    let upCount = 0;
    let downCount = 0;
    let flatCount = 0;
    let leader: SectorFlowItem | null = null;

    for (const item of items) {
      const m = item.periods[period];
      m.sharePct = totalDv > 0 ? round2((m.dollarVolume / totalDv) * 100) : 0;
      if (m.direction === 'up') upCount += 1;
      else if (m.direction === 'down') downCount += 1;
      else flatCount += 1;

      if (!leader || m.dollarVolume > leader.periods[period].dollarVolume) {
        leader = item;
      }
    }

    const hasBaseline =
      items.length > 0 &&
      totalDv > 0 &&
      items.every(
        (item) =>
          typeof item.periods[period].baselineDollarVolume === 'number' &&
          Number.isFinite(item.periods[period].baselineDollarVolume) &&
          item.periods[period].baselineDollarVolume! > 0,
      );

    let baselineFields: Partial<SectorFlowPeriodSummary> = {};
    if (hasBaseline) {
      const baselineTotalDv = items.reduce(
        (acc, item) => acc + (item.periods[period].baselineDollarVolume ?? 0),
        0,
      );
      if (baselineTotalDv > 0) {
        const vsFmt = formatSignedOneDecimal(
          ((totalDv - baselineTotalDv) / baselineTotalDv) * 100,
          '%',
        );

        let topGainItem: SectorFlowItem | null = null;
        let topGainDelta = 0;
        let topLossItem: SectorFlowItem | null = null;
        let topLossDelta = 0;

        for (const item of items) {
          const m = item.periods[period];
          const currentShare = (m.dollarVolume / totalDv) * 100;
          const baseShare = ((m.baselineDollarVolume ?? 0) / baselineTotalDv) * 100;
          const deltaPp = round2(currentShare - baseShare);
          m.shareDeltaPp = deltaPp;

          if (
            deltaPp > topGainDelta ||
            (deltaPp > 0 &&
              deltaPp === topGainDelta &&
              topGainItem &&
              m.dollarVolume > topGainItem.periods[period].dollarVolume)
          ) {
            topGainItem = item;
            topGainDelta = deltaPp;
          }
          if (
            deltaPp < topLossDelta ||
            (deltaPp < 0 &&
              deltaPp === topLossDelta &&
              topLossItem &&
              m.dollarVolume > topLossItem.periods[period].dollarVolume)
          ) {
            topLossItem = item;
            topLossDelta = deltaPp;
          }
        }

        const gainFmt = topGainItem ? formatSignedOneDecimal(topGainDelta, '%p') : null;
        const lossFmt = topLossItem ? formatSignedOneDecimal(topLossDelta, '%p') : null;

        baselineFields = {
          baselineTotalDollarVolume: Math.round(baselineTotalDv),
          baselineTotalDollarVolumeDisplay: formatDollarVolume(baselineTotalDv),
          volumeVsBaselinePct: vsFmt.value,
          volumeVsBaselineDisplay: vsFmt.display,
          topShareGain:
            topGainItem && gainFmt && gainFmt.value > 0
              ? {
                  ticker: topGainItem.ticker,
                  label: topGainItem.label,
                  colorHex: topGainItem.colorHex,
                  sectorCode: topGainItem.sectorCode,
                  deltaPp: gainFmt.value,
                  deltaDisplay: gainFmt.display,
                }
              : null,
          topShareLoss:
            topLossItem && lossFmt && lossFmt.value < 0
              ? {
                  ticker: topLossItem.ticker,
                  label: topLossItem.label,
                  colorHex: topLossItem.colorHex,
                  sectorCode: topLossItem.sectorCode,
                  deltaPp: lossFmt.value,
                  deltaDisplay: lossFmt.display,
                }
              : null,
        };
      }
    }

    const avgRaw =
      items.length > 0
        ? items.reduce((acc, item) => acc + item.periods[period].returnPct, 0) / items.length
        : 0;
    const avgFmt = formatReturn(avgRaw);

    const refPeriod = items.find((item) => item.periods[period].dateRangeDisplay)?.periods[period];
    summary[period] = {
      totalDollarVolume: Math.round(totalDv),
      totalDollarVolumeDisplay: formatDollarVolume(totalDv),
      ...baselineFields,
      avgReturnPct: avgFmt.returnPct,
      avgReturnDisplay: avgFmt.returnDisplay,
      direction: avgFmt.direction,
      upCount,
      downCount,
      flatCount,
      leaderTicker: leader?.ticker ?? null,
      ...(refPeriod?.startDate ? { startDate: refPeriod.startDate } : {}),
      ...(refPeriod?.endDate ? { endDate: refPeriod.endDate } : {}),
      ...(refPeriod?.dateRangeDisplay ? { dateRangeDisplay: refPeriod.dateRangeDisplay } : {}),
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
  const s = obj.summary as Record<string, { totalDollarVolumeDisplay?: unknown }>;
  if (typeof s?.['1d']?.totalDollarVolumeDisplay !== 'string') return false;
  return obj.items.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const i = item as SectorFlowItem;
    return (
      typeof i.ticker === 'string' &&
      typeof i.label === 'string' &&
      typeof i.sectorCode === 'string' &&
      typeof i.periods?.['1d']?.dollarVolumeDisplay === 'string' &&
      typeof i.periods?.['1w']?.dollarVolumeDisplay === 'string' &&
      typeof i.periods?.['1m']?.dollarVolumeDisplay === 'string'
    );
  });
}

const SECTOR_TICKERS: readonly string[] = SECTOR_FLOW_SPECS.map((s) => s.ticker);

export function mergeValuationIntoSectorFlow(
  snapshot: SectorFlowSnapshot,
  valuation: SectorValuationSnapshot | null,
): SectorFlowSnapshot {
  if (!valuation || !hasAnySectorValuation(valuation)) {
    return snapshot;
  }

  return {
    ...snapshot,
    items: snapshot.items.map((item) => {
      const val = valuation.byTicker[item.ticker];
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
  const nowMs = options.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMs = options.ttlMs ?? SECTOR_FLOW_CACHE_TTL_MS;
  const valuationTtlMs = options.valuationTtlMs ?? SECTOR_VALUATION_CACHE_TTL_MS;

  const { flow: cached, valuation: cachedValuation } = db
    ? await readCachedSectorBundle(db)
    : { flow: null, valuation: null };

  const isFlowFresh = Boolean(
    cached &&
      cached.items.length === SECTOR_FLOW_SPECS.length &&
      !options.forceRefresh &&
      Number.isFinite(Date.parse(cached.fetchedAt)) &&
      nowMs - Date.parse(cached.fetchedAt) < ttlMs,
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
        }),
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
      if (options.ctx && typeof options.ctx.waitUntil === 'function') {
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
}
