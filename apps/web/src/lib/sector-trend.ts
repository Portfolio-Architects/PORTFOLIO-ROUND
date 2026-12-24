import { writeMarketPulseCacheRow, type DbClient } from './db.js';
import {
  round2,
  SECTOR_FLOW_SPECS,
  type SectorFlowSpec,
} from './sector-flow-shared.js';
import {
  computeRollingSharePct5d,
  SECTOR_TREND_CACHE_TTL_MS,
  type SectorPerHistorySeries,
  type SectorTrendBenchmark,
  type SectorTrendSeries,
  type SectorTrendSnapshot,
} from './sector-trend-shared.js';
import {
  createEmptyPerHistory,
  readSectorValuationHistory,
} from './sector-valuation-history.js';
import {
  extractYahooDailySeries,
  fetchYahooChartJsonWithFallback,
} from './yahoo-session.js';

export {
  computeRollingSharePct5d,
  SECTOR_TREND_CACHE_TTL_MS,
  type SectorPerHistorySeries,
  type SectorTrendBenchmark,
  type SectorTrendSeries,
  type SectorTrendSnapshot,
};

export const SECTOR_TREND_STALE_SERVE_MAX_MS = 60 * 60 * 1000;
const PARTIAL_CACHE_TTL_MS = 60 * 1000;
const CACHE_ROW_ID = 'sector_trend_v1';
const MIN_COMPLETE_DATES = 20;
const MAX_TREND_DATES = 260;
const FETCH_TIMEOUT_MS = 6_000;
const MAX_TREND_CHART_BYTES = 2 * 1024 * 1024;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface ParsedTrendBar {
  date: string;
  close: number;
  dollarVolume: number;
}

let inflightTrendLoad: Promise<SectorTrendSnapshot> | null = null;

export function parseYahooTrendBars(payload: unknown): ParsedTrendBar[] | null {
  const series = extractYahooDailySeries(payload);
  if (!series) return null;
  return series.bars.map((b) => {
    const dv = b.close * b.vol;
    return {
      date: b.date,
      close: round2(b.close),
      dollarVolume: Number.isFinite(dv) && dv >= 0 ? Math.round(dv) : 0,
    };
  });
}

async function fetchYahooTrendBars(
  symbol: string,
  fetchFn: typeof fetch,
): Promise<ParsedTrendBar[] | null> {
  return fetchYahooChartJsonWithFallback(symbol, '1y', {
    fetchFn,
    timeoutMs: FETCH_TIMEOUT_MS,
    maxBytes: MAX_TREND_CHART_BYTES,
    parse: parseYahooTrendBars,
  });
}

function alignBarsToDates(
  bars: readonly ParsedTrendBar[],
  dates: readonly string[],
): { closes: number[]; dollarVolumes: number[] } | null {
  if (bars.length === 0 || dates.length === 0) return null;
  const byDate = new Map(bars.map((b) => [b.date, b]));
  const firstKnownClose = bars.find((b) => b.close > 0)?.close;
  if (!firstKnownClose) return null;

  const closes = new Array<number>(dates.length);
  const dollarVolumes = new Array<number>(dates.length);
  let lastClose: number | null = null;
  let firstHitIdx = -1;

  for (let i = 0; i < dates.length; i += 1) {
    const bar = byDate.get(dates[i]!);
    if (bar && bar.close > 0) {
      if (firstHitIdx === -1) firstHitIdx = i;
      lastClose = bar.close;
      closes[i] = bar.close;
      dollarVolumes[i] = bar.dollarVolume;
    } else {
      closes[i] = lastClose ?? 0;
      dollarVolumes[i] = 0;
    }
  }

  if (firstHitIdx === -1) return null;
  const backfillClose = closes[firstHitIdx]!;
  for (let i = 0; i < firstHitIdx; i += 1) {
    closes[i] = backfillClose;
  }
  return { closes, dollarVolumes };
}

export function alignSectorTrendSeries(params: {
  sectorBarsByTicker: ReadonlyMap<string, ParsedTrendBar[]>;
  benchmarkBars: ParsedTrendBar[] | null;
  fetchedAt: string;
  stale: boolean;
}): SectorTrendSnapshot {
  const { sectorBarsByTicker, benchmarkBars, fetchedAt, stale } = params;
  const activeSpecs: Array<{ spec: SectorFlowSpec; bars: ParsedTrendBar[] }> = [];

  for (const spec of SECTOR_FLOW_SPECS) {
    const bars = sectorBarsByTicker.get(spec.ticker);
    if (bars && bars.length >= 2) {
      activeSpecs.push({ spec, bars });
    }
  }

  if (activeSpecs.length === 0) {
    return {
      dates: [],
      series: [],
      benchmark: null,
      fetchedAt,
      stale: true,
    };
  }

  const dateCounts = new Map<string, number>();
  for (const { bars } of activeSpecs) {
    for (const bar of bars) {
      dateCounts.set(bar.date, (dateCounts.get(bar.date) ?? 0) + 1);
    }
  }

  const minSectors = Math.max(1, Math.ceil(activeSpecs.length / 2));
  const dates = Array.from(dateCounts.entries())
    .filter(([, count]) => count >= minSectors)
    .map(([date]) => date)
    .sort((a, b) => a.localeCompare(b))
    .slice(-MAX_TREND_DATES);

  if (dates.length < 2) {
    return {
      dates: [],
      series: [],
      benchmark: null,
      fetchedAt,
      stale: true,
    };
  }

  const alignedEntries: Array<{
    spec: SectorFlowSpec;
    closes: number[];
    dollarVolumes: number[];
  }> = [];

  for (const { spec, bars } of activeSpecs) {
    const aligned = alignBarsToDates(bars, dates);
    if (aligned) {
      alignedEntries.push({ spec, ...aligned });
    }
  }

  const sharesMatrix = computeRollingSharePct5d(alignedEntries.map((e) => e.dollarVolumes));
  const series: SectorTrendSeries[] = alignedEntries.map((entry, idx) => ({
    ticker: entry.spec.ticker,
    label: entry.spec.label,
    colorHex: entry.spec.colorHex,
    sectorCode: entry.spec.sectorCode,
    closes: entry.closes,
    dollarVolumes: entry.dollarVolumes,
    sharePct5d: sharesMatrix[idx] ?? new Array<number>(dates.length).fill(0),
  }));

  let benchmark: SectorTrendBenchmark | null = null;
  if (benchmarkBars && benchmarkBars.length >= 2) {
    const alignedSpy = alignBarsToDates(benchmarkBars, dates);
    if (alignedSpy) {
      benchmark = {
        ticker: 'SPY',
        label: 'S&P 500',
        closes: alignedSpy.closes,
      };
    }
  }

  return {
    dates,
    series,
    benchmark,
    fetchedAt,
    stale,
  };
}

export function isValidSectorTrendSnapshot(value: unknown): value is SectorTrendSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  if (
    !Array.isArray(obj.dates) ||
    !Array.isArray(obj.series) ||
    typeof obj.fetchedAt !== 'string'
  ) {
    return false;
  }
  const n = obj.dates.length;
  if (n < 2) return false;
  if (!obj.dates.every((d) => typeof d === 'string' && ISO_DATE_RE.test(d))) return false;
  if (obj.series.length === 0) return false;

  const validSeries = obj.series.every((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const s = item as SectorTrendSeries;
    if (
      typeof s.ticker !== 'string' ||
      typeof s.label !== 'string' ||
      typeof s.colorHex !== 'string' ||
      typeof s.sectorCode !== 'string' ||
      !Array.isArray(s.closes) ||
      !Array.isArray(s.dollarVolumes) ||
      !Array.isArray(s.sharePct5d) ||
      s.closes.length !== n ||
      s.dollarVolumes.length !== n ||
      s.sharePct5d.length !== n
    ) {
      return false;
    }
    return (
      s.closes.every((c) => typeof c === 'number' && Number.isFinite(c) && c > 0) &&
      s.dollarVolumes.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0) &&
      s.sharePct5d.every((p) => typeof p === 'number' && Number.isFinite(p) && p >= 0)
    );
  });
  if (!validSeries) return false;

  if (obj.benchmark !== null && obj.benchmark !== undefined) {
    if (typeof obj.benchmark !== 'object' || Array.isArray(obj.benchmark)) return false;
    const bm = obj.benchmark as SectorTrendBenchmark;
    if (
      bm.ticker !== 'SPY' ||
      !Array.isArray(bm.closes) ||
      bm.closes.length !== n ||
      !bm.closes.every((c) => typeof c === 'number' && Number.isFinite(c) && c > 0)
    ) {
      return false;
    }
  }

  return true;
}

async function readCachedTrendRaw(db: DbClient): Promise<SectorTrendSnapshot | null> {
  try {
    const row = await db
      .prepare('SELECT payload_json, updated_at FROM market_pulse_cache WHERE id = ?')
      .bind(CACHE_ROW_ID)
      .first<{ payload_json: string; updated_at: string }>();
    if (!row?.payload_json) return null;
    const parsed = JSON.parse(row.payload_json) as unknown;
    if (!isValidSectorTrendSnapshot(parsed)) return null;
    const fetchedAt =
      parsed.fetchedAt && Number.isFinite(Date.parse(parsed.fetchedAt))
        ? parsed.fetchedAt
        : row.updated_at;
    return {
      dates: parsed.dates,
      series: parsed.series,
      benchmark: parsed.benchmark ?? null,
      fetchedAt,
      stale: parsed.stale !== false,
    };
  } catch {
    return null;
  }
}

function isCompleteTrendSnapshot(cached: SectorTrendSnapshot | null): boolean {
  return Boolean(
    cached &&
      !cached.stale &&
      cached.series.length === SECTOR_FLOW_SPECS.length &&
      cached.dates.length >= MIN_COMPLETE_DATES &&
      cached.benchmark !== null,
  );
}

export async function readCachedSectorTrend(
  db: DbClient | null,
  nowMs = Date.now(),
): Promise<SectorTrendSnapshot | null> {
  if (!db) return null;
  const [cached, perHistory] = await Promise.all([
    readCachedTrendRaw(db),
    readSectorValuationHistory(db),
  ]);
  if (!cached) return null;
  const safeNowMs =
    Number.isFinite(nowMs) && Math.abs(nowMs) <= 8.64e15 ? nowMs : Date.now();
  const ageMs = Number.isFinite(Date.parse(cached.fetchedAt))
    ? safeNowMs - Date.parse(cached.fetchedAt)
    : Number.POSITIVE_INFINITY;
  const isComplete = isCompleteTrendSnapshot(cached);
  const effectiveTtlMs = isComplete ? SECTOR_TREND_CACHE_TTL_MS : PARTIAL_CACHE_TTL_MS;
  const isFresh = ageMs >= 0 && ageMs < effectiveTtlMs;
  return {
    ...cached,
    stale: !isComplete || !isFresh,
    perHistory,
  };
}

async function writeCachedSectorTrend(
  db: DbClient,
  snapshot: SectorTrendSnapshot,
): Promise<void> {
  const payloadJson = JSON.stringify({
    dates: snapshot.dates,
    series: snapshot.series,
    benchmark: snapshot.benchmark,
    fetchedAt: snapshot.fetchedAt,
    stale: Boolean(snapshot.stale),
  });
  await writeMarketPulseCacheRow(db, CACHE_ROW_ID, payloadJson, snapshot.fetchedAt);
}

function seriesToCachedBars(
  dates: readonly string[],
  closes: readonly number[],
  dollarVolumes?: readonly number[],
): ParsedTrendBar[] {
  return dates.map((date, idx) => ({
    date,
    close: closes[idx] ?? 0,
    dollarVolume: dollarVolumes?.[idx] ?? 0,
  }));
}

export interface LoadSectorTrendOptions {
  fetchFn?: typeof fetch;
  nowMs?: number;
  ttlMs?: number;
  forceRefresh?: boolean;
  ctx?: ExecutionContext;
}

export async function loadSectorTrend(
  db: DbClient | null,
  options: LoadSectorTrendOptions = {},
): Promise<SectorTrendSnapshot> {
  const fetchFn = options.fetchFn ?? fetch;
  const nowMs =
    options.nowMs !== undefined && Number.isFinite(options.nowMs) && Math.abs(options.nowMs) <= 8.64e15
      ? options.nowMs
      : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMs =
    options.ttlMs !== undefined && Number.isFinite(options.ttlMs) && options.ttlMs > 0
      ? options.ttlMs
      : SECTOR_TREND_CACHE_TTL_MS;

  const [cached, perHistory] = db
    ? await Promise.all([readCachedTrendRaw(db), readSectorValuationHistory(db)])
    : [null, createEmptyPerHistory()];

  const cachedAgeMs =
    cached && Number.isFinite(Date.parse(cached.fetchedAt))
      ? nowMs - Date.parse(cached.fetchedAt)
      : Number.POSITIVE_INFINITY;

  const isCompleteCache = isCompleteTrendSnapshot(cached);
  const effectiveTtlMs = isCompleteCache ? ttlMs : Math.min(ttlMs, PARTIAL_CACHE_TTL_MS);

  if (
    cached &&
    cached.series.length > 0 &&
    !options.forceRefresh &&
    cachedAgeMs >= 0 &&
    cachedAgeMs < effectiveTtlMs
  ) {
    return {
      ...cached,
      stale: !isCompleteCache,
      perHistory,
    };
  }

  const refreshLiveTrend = async (awaitDbWrite: boolean): Promise<SectorTrendSnapshot> => {
    const cachedSeriesByTicker = new Map(
      (cached?.series ?? []).map((s) => [
        s.ticker,
        seriesToCachedBars(cached!.dates, s.closes, s.dollarVolumes),
      ]),
    );
    const cachedSpyBars =
      cached?.benchmark && cached.dates.length > 0
        ? seriesToCachedBars(cached.dates, cached.benchmark.closes)
        : null;

    const [sectorResults, liveSpyBars] = await Promise.all([
      Promise.all(
        SECTOR_FLOW_SPECS.map(async (spec) => ({
          ticker: spec.ticker,
          bars: await fetchYahooTrendBars(spec.ticker, fetchFn),
        })),
      ),
      fetchYahooTrendBars('SPY', fetchFn),
    ]);

    const mergedBars = new Map<string, ParsedTrendBar[]>();
    let freshSectorCount = 0;

    for (const entry of sectorResults) {
      if (entry.bars && entry.bars.length >= 2) {
        mergedBars.set(entry.ticker, entry.bars);
        freshSectorCount += 1;
      } else {
        const fb = cachedSeriesByTicker.get(entry.ticker);
        if (fb && fb.length >= 2) {
          mergedBars.set(entry.ticker, fb);
        }
      }
    }

    const resolvedSpyBars = liveSpyBars ?? cachedSpyBars;
    const isStale =
      freshSectorCount < SECTOR_FLOW_SPECS.length ||
      liveSpyBars === null;

    if (freshSectorCount > 0) {
      const aligned = alignSectorTrendSeries({
        sectorBarsByTicker: mergedBars,
        benchmarkBars: resolvedSpyBars,
        fetchedAt: nowIso,
        stale: isStale || mergedBars.size < SECTOR_FLOW_SPECS.length,
      });

      const finalSnapshot: SectorTrendSnapshot = {
        ...aligned,
        stale: aligned.stale || aligned.dates.length < MIN_COMPLETE_DATES,
      };

      if (db && finalSnapshot.dates.length >= 2 && finalSnapshot.series.length > 0) {
        const writePromise = writeCachedSectorTrend(db, finalSnapshot);
        if (!awaitDbWrite && options.ctx && typeof options.ctx.waitUntil === 'function') {
          options.ctx.waitUntil(writePromise);
        } else {
          await writePromise;
        }
      }

      return {
        ...finalSnapshot,
        perHistory,
      };
    }

    if (cached && cached.series.length > 0) {
      return {
        ...cached,
        stale: true,
        perHistory,
      };
    }

    return {
      dates: [],
      series: [],
      benchmark: null,
      perHistory,
      fetchedAt: nowIso,
      stale: true,
    };
  };

  const canDedupe = fetchFn === fetch && !options.forceRefresh;
  const runDeduped = (awaitDbWrite: boolean): Promise<SectorTrendSnapshot> => {
    if (canDedupe && inflightTrendLoad) return inflightTrendLoad;
    const run = refreshLiveTrend(awaitDbWrite);
    if (canDedupe) {
      inflightTrendLoad = run;
      const cleanup = () => {
        if (inflightTrendLoad === run) inflightTrendLoad = null;
      };
      void run.then(cleanup, cleanup);
    }
    return run;
  };

  if (
    cached &&
    cached.series.length > 0 &&
    !options.forceRefresh &&
    cachedAgeMs >= 0 &&
    cachedAgeMs < SECTOR_TREND_STALE_SERVE_MAX_MS &&
    options.ctx &&
    typeof options.ctx.waitUntil === 'function'
  ) {
    options.ctx.waitUntil(runDeduped(true).catch(() => undefined));
    return {
      ...cached,
      stale: true,
      perHistory,
    };
  }

  return runDeduped(false);
}
