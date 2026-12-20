import { readResponseJsonBounded } from './bounded-fetch.js';
import type { DbClient } from './db.js';
import { formatSignedPct, formatStockPrice } from './stock-rsi-geometry.js';

export { formatSignedPct, formatStockPrice };

export type StockChartRange = '1m' | '3m' | '6m' | '1y';

export interface StockChartPoint {
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  rsi14: number | null;
  ma20: number | null;
}

export interface StockChartSnapshot {
  tvSymbol: string;
  yahooSymbol: string;
  currency: string;
  exchangeName: string;
  latestPrice: number;
  latestPriceDisplay: string;
  prevClose: number;
  dailyChangePct: number;
  dailyChangeDisplay: string;
  dailyDirection: 'up' | 'down' | 'flat';
  latestRsi14: number | null;
  high52w?: number;
  high52wDisplay?: string;
  low52w?: number;
  low52wDisplay?: string;
  points: StockChartPoint[];
  fetchedAt: string;
  stale: boolean;
}

export const STOCK_CHART_CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_KEY_PREFIX = 'stock_chart_v1:';
const FETCH_TIMEOUT_MS = 4_500;
const MAX_YAHOO_CHART_BYTES = 1024 * 1024;
const MAX_STORED_POINTS = 260;
const USER_AGENT =
  'Mozilla/5.0 (compatible; RoundEditorialDesk/1.0; +https://roundfolio.net)';

/** Deduplicates concurrent background refreshes per isolate/process for the same symbol. */
const inflightSymbolRefreshes = new Map<string, Promise<StockChartSnapshot | null>>();

const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function round2(n: number): number {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}

function round1(n: number): number {
  const r = Math.round(n * 10) / 10;
  return Object.is(r, -0) ? 0 : r;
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

export function resolveYahooSymbolCandidates(tvSymbol: string): string[] {
  if (typeof tvSymbol !== 'string') return [];
  const cleaned = tvSymbol.trim().toUpperCase();
  const colonIdx = cleaned.indexOf(':');
  if (colonIdx <= 0) return [];
  const exchange = cleaned.slice(0, colonIdx);
  const ticker = cleaned.slice(colonIdx + 1);
  if (
    !/^[A-Z0-9_-]{1,20}$/.test(exchange) ||
    !ticker ||
    ticker.length > 32 ||
    ticker === '.' ||
    ticker === '..' ||
    /[\p{Cc}\s/\\?#%]/u.test(ticker) ||
    LONE_SURROGATE_RE.test(ticker)
  ) {
    return [];
  }

  if (exchange === 'KRX') {
    return [`${ticker}.KS`, `${ticker}.KQ`];
  }
  if (exchange === 'KOSDAQ') {
    return [`${ticker}.KQ`, `${ticker}.KS`];
  }
  if (
    exchange === 'NASDAQ' ||
    exchange === 'NYSE' ||
    exchange === 'AMEX' ||
    exchange === 'NYSE_ARCA' ||
    exchange === 'ARCA'
  ) {
    return [ticker.replace(/\./g, '-')];
  }
  if (exchange === 'TSE' || exchange === 'TYO') {
    return [`${ticker}.T`];
  }
  if (exchange === 'TWSE') {
    return [`${ticker}.TW`, `${ticker}.TWO`];
  }
  if (exchange === 'TPEX') {
    return [`${ticker}.TWO`, `${ticker}.TW`];
  }
  if (exchange === 'HKEX') {
    const padded = /^\d+$/.test(ticker) ? ticker.padStart(4, '0') : ticker;
    return [`${padded}.HK`];
  }
  if (exchange === 'SZSE') {
    return [`${ticker}.SZ`];
  }
  if (exchange === 'SSE') {
    return [`${ticker}.SS`];
  }
  if (exchange === 'EURONEXT') {
    return [`${ticker}.PA`, `${ticker}.AS`];
  }
  if (exchange === 'TADAWUL') {
    return [`${ticker}.SR`];
  }
  if (exchange === 'LSE') {
    return [`${ticker}.L`];
  }
  if (exchange === 'XETR' || exchange === 'XETRA') {
    return [`${ticker}.DE`];
  }

  return [ticker];
}

function rsiFromAverages(avgGain: number, avgLoss: number): number {
  if (!Number.isFinite(avgGain) || !Number.isFinite(avgLoss)) return 50;
  const gain = Math.max(0, avgGain);
  const loss = Math.max(0, avgLoss);
  if (gain === 0 && loss === 0) return 50;
  if (loss === 0) return 100;
  if (gain === 0) return 0;
  return Math.min(100, Math.max(0, round1(100 - 100 / (1 + gain / loss))));
}

/**
 * Computes Wilder's RSI(period) series aligned 1:1 with closes[].
 * Indices before `period` return null.
 */
export function computeWilderRsi(closes: readonly number[], period = 14): Array<number | null> {
  if (!Array.isArray(closes)) return [];
  const out: Array<number | null> = new Array(closes.length).fill(null);
  if (!Number.isInteger(period) || period < 1 || closes.length <= period) return out;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i += 1) {
    const curr = closes[i]!;
    const prev = closes[i - 1]!;
    const diff = Number.isFinite(curr) && Number.isFinite(prev) ? curr - prev : 0;
    if (diff > 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = rsiFromAverages(avgGain, avgLoss);

  for (let i = period + 1; i < closes.length; i += 1) {
    const curr = closes[i]!;
    const prev = closes[i - 1]!;
    const diff = Number.isFinite(curr) && Number.isFinite(prev) ? curr - prev : 0;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = rsiFromAverages(avgGain, avgLoss);
  }

  return out;
}

export function computeSma(closes: readonly number[], period = 20): Array<number | null> {
  if (!Array.isArray(closes)) return [];
  const out: Array<number | null> = new Array(closes.length).fill(null);
  if (!Number.isInteger(period) || period < 1 || closes.length < period) return out;

  let sum = 0;
  let invalidCount = 0;
  for (let i = 0; i < closes.length; i += 1) {
    const val = closes[i]!;
    if (Number.isFinite(val)) {
      sum += val;
    } else {
      invalidCount += 1;
    }
    if (i >= period) {
      const evicted = closes[i - period]!;
      if (Number.isFinite(evicted)) {
        sum -= evicted;
      } else {
        invalidCount -= 1;
      }
    }
    if (i >= period - 1) {
      out[i] = invalidCount === 0 && Number.isFinite(sum) ? round2(sum / period) : null;
    }
  }
  return out;
}

const MAX_VALID_UNIX_SECONDS = 4_102_444_800; // 2100-01-01T00:00:00Z

function formatDateInTimezone(unixSeconds: number, timeZone?: string): string | null {
  if (!Number.isFinite(unixSeconds) || unixSeconds <= 0 || unixSeconds > MAX_VALID_UNIX_SECONDS) {
    return null;
  }
  const date = new Date(unixSeconds * 1000);
  if (!Number.isFinite(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function parseYahooStockChart(
  tvSymbol: string,
  yahooSymbol: string,
  payload: unknown,
  fetchedAtIso: string,
): StockChartSnapshot | null {
  if (
    typeof tvSymbol !== 'string' ||
    !tvSymbol.trim() ||
    typeof yahooSymbol !== 'string' ||
    !yahooSymbol.trim() ||
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    return null;
  }
  const rawResults = (
    payload as {
      chart?: {
        result?: Array<{
          timestamp?: unknown[];
          meta?: {
            currency?: string;
            exchangeName?: string;
            exchangeTimezoneName?: string;
            regularMarketPrice?: unknown;
            regularMarketVolume?: unknown;
            chartPreviousClose?: unknown;
          };
          indicators?: {
            quote?: Array<{
              open?: unknown[];
              high?: unknown[];
              low?: unknown[];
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
  const opens = Array.isArray(quote?.open) ? quote.open : [];
  const highs = Array.isArray(quote?.high) ? quote.high : [];
  const lows = Array.isArray(quote?.low) ? quote.low : [];
  const closes = Array.isArray(quote?.close) ? quote.close : [];
  const volumes = Array.isArray(quote?.volume) ? quote.volume : [];

  const tz = typeof meta?.exchangeTimezoneName === 'string' ? meta.exchangeTimezoneName.trim() : undefined;
  const rawMarketPrice = toFiniteNumber(meta?.regularMarketPrice);
  const rawMarketVolume = toFiniteNumber(meta?.regularMarketVolume);

  const dedupedByDate = new Map<
    string,
    { open: number; high: number; low: number; close: number; volume: number }
  >();

  for (let i = 0; i < timestamps.length; i += 1) {
    const t = toFiniteNumber(timestamps[i]);
    if (!Number.isFinite(t) || t <= 0 || t > MAX_VALID_UNIX_SECONDS) continue;
    const isLatest = i === timestamps.length - 1;
    let close = toFiniteNumber(closes[i]);
    if (
      isLatest &&
      !(Number.isFinite(close) && close > 0) &&
      Number.isFinite(rawMarketPrice) &&
      rawMarketPrice > 0
    ) {
      close = rawMarketPrice;
    }
    if (!Number.isFinite(close) || close <= 0) continue;

    const openRaw = toFiniteNumber(opens[i]);
    const highRaw = toFiniteNumber(highs[i]);
    const lowRaw = toFiniteNumber(lows[i]);
    let vol = toFiniteNumber(volumes[i]);
    if (
      isLatest &&
      !(Number.isFinite(vol) && vol > 0) &&
      Number.isFinite(rawMarketVolume) &&
      rawMarketVolume > 0
    ) {
      vol = rawMarketVolume;
    }

    const open = Number.isFinite(openRaw) && openRaw > 0 ? openRaw : close;
    const high = Number.isFinite(highRaw) && highRaw > 0 ? Math.max(highRaw, open, close) : Math.max(open, close);
    const low = Number.isFinite(lowRaw) && lowRaw > 0 ? Math.min(lowRaw, open, close) : Math.min(open, close);
    const volume = Number.isFinite(vol) && vol >= 0 ? Math.round(vol) : 0;

    const date = formatDateInTimezone(t, tz);
    if (!date) continue;
    dedupedByDate.set(date, {
      open: round2(open),
      high: round2(high),
      low: round2(low),
      close: round2(close),
      volume,
    });
  }

  const orderedEntries = Array.from(dedupedByDate.entries()).sort(([a], [b]) => a.localeCompare(b));
  if (orderedEntries.length < 2) return null;

  const closeSeries = orderedEntries.map(([, bar]) => bar.close);
  const rsiSeries = computeWilderRsi(closeSeries, 14);
  const ma20Series = computeSma(closeSeries, 20);

  const allPoints: StockChartPoint[] = orderedEntries.map(([date, bar], idx) => ({
    date,
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
    volume: bar.volume,
    rsi14: rsiSeries[idx] ?? null,
    ma20: ma20Series[idx] ?? null,
  }));

  const points = allPoints.slice(-MAX_STORED_POINTS);
  const latest = points[points.length - 1]!;
  const prev = points[points.length - 2]!;
  const rawCurrency = typeof meta?.currency === 'string' ? meta.currency.trim() : '';
  const currency = (rawCurrency || 'USD').toUpperCase();
  const rawExchange = typeof meta?.exchangeName === 'string' ? meta.exchangeName.trim() : '';
  const exchangeName = rawExchange || tvSymbol.split(':')[0] || '';
  const changePctRaw = prev.close > 0 ? ((latest.close - prev.close) / prev.close) * 100 : 0;
  const formattedChange = formatSignedPct(changePctRaw);

  let high52w = latest.high;
  let low52w = latest.low;
  for (const p of points) {
    if (p.high > high52w) high52w = p.high;
    if (p.low < low52w) low52w = p.low;
  }

  return {
    tvSymbol: tvSymbol.trim().toUpperCase(),
    yahooSymbol,
    currency,
    exchangeName,
    latestPrice: latest.close,
    latestPriceDisplay: formatStockPrice(latest.close, currency),
    prevClose: prev.close,
    dailyChangePct: formattedChange.pct,
    dailyChangeDisplay: formattedChange.display,
    dailyDirection: formattedChange.direction,
    latestRsi14: latest.rsi14,
    high52w: round2(high52w),
    high52wDisplay: formatStockPrice(high52w, currency),
    low52w: round2(low52w),
    low52wDisplay: formatStockPrice(low52w, currency),
    points,
    fetchedAt: fetchedAtIso,
    stale: false,
  };
}

function cacheRowId(tvSymbol: string): string {
  return `${CACHE_KEY_PREFIX}${tvSymbol.trim().toUpperCase()}`;
}

export function computeSnapshotRangeExtremes(snapshot: StockChartSnapshot): {
  high52wDisplay: string;
  low52wDisplay: string;
} {
  if (!snapshot) return { high52wDisplay: '--', low52wDisplay: '--' };
  if (snapshot.high52wDisplay && snapshot.low52wDisplay) {
    return {
      high52wDisplay: snapshot.high52wDisplay,
      low52wDisplay: snapshot.low52wDisplay,
    };
  }
  let high = -Infinity;
  let low = Infinity;
  for (const p of Array.isArray(snapshot.points) ? snapshot.points : []) {
    if (!p) continue;
    if (Number.isFinite(p.high) && p.high > high) high = p.high;
    if (Number.isFinite(p.low) && p.low < low) low = p.low;
  }
  return {
    high52wDisplay: Number.isFinite(high) ? formatStockPrice(high, snapshot.currency) : '--',
    low52wDisplay: Number.isFinite(low) ? formatStockPrice(low, snapshot.currency) : '--',
  };
}

function parseCachedRow(
  row: { payload_json?: string; updated_at?: string } | null | undefined,
  nowMs: number,
): StockChartSnapshot | null {
  if (!row?.payload_json || !row.updated_at) return null;
  try {
    const parsed = JSON.parse(row.payload_json) as StockChartSnapshot;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      typeof parsed.tvSymbol !== 'string' ||
      !parsed.tvSymbol.trim() ||
      typeof parsed.currency !== 'string' ||
      !Number.isFinite(parsed.latestPrice) ||
      !Array.isArray(parsed.points) ||
      parsed.points.length < 2 ||
      !parsed.points.every((p) => p && typeof p.date === 'string' && Number.isFinite(p.close))
    ) {
      return null;
    }

    const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
    const ageMs = safeNowMs - Date.parse(row.updated_at);
    return {
      ...parsed,
      fetchedAt: row.updated_at,
      stale: !Number.isFinite(ageMs) || ageMs < 0 || ageMs > STOCK_CHART_CACHE_TTL_MS,
    };
  } catch {
    return null;
  }
}

export async function readCachedStockChart(
  db: DbClient,
  tvSymbol: string,
  nowMs = Date.now(),
): Promise<StockChartSnapshot | null> {
  if (typeof tvSymbol !== 'string' || !tvSymbol.trim()) return null;
  try {
    const row = await db
      .prepare('SELECT payload_json, updated_at FROM market_pulse_cache WHERE id = ?')
      .bind(cacheRowId(tvSymbol))
      .first<{ payload_json: string; updated_at: string }>();

    return parseCachedRow(row, nowMs);
  } catch {
    return null;
  }
}

/**
 * Reads multiple cached stock chart snapshots from D1 in a single batched IN (...) query.
 * Keys in the returned Map are normalized uppercase `tvSymbol` strings (e.g. `KRX:000660`).
 */
export async function readCachedStockCharts(
  db: DbClient,
  tvSymbols: readonly string[],
  nowMs = Date.now(),
): Promise<Map<string, StockChartSnapshot>> {
  const result = new Map<string, StockChartSnapshot>();
  if (!Array.isArray(tvSymbols) || tvSymbols.length === 0) return result;
  const normalized = Array.from(
    new Set(
      tvSymbols
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s.length > 0),
    ),
  );
  if (normalized.length === 0) return result;

  try {
    const ids = normalized.map((s) => cacheRowId(s));
    const chunkSize = 80;
    for (let offset = 0; offset < ids.length; offset += chunkSize) {
      const chunk = ids.slice(offset, offset + chunkSize);
      const placeholders = chunk.map(() => '?').join(', ');
      const queryRes = await db
        .prepare(`SELECT id, payload_json, updated_at FROM market_pulse_cache WHERE id IN (${placeholders})`)
        .bind(...chunk)
        .all<{ id: string; payload_json: string; updated_at: string }>();

      for (const row of queryRes.results ?? []) {
        const snap = parseCachedRow(row, nowMs);
        if (!snap) continue;
        const symFromId = row.id.startsWith(CACHE_KEY_PREFIX)
          ? row.id.slice(CACHE_KEY_PREFIX.length).toUpperCase()
          : snap.tvSymbol.toUpperCase();
        result.set(symFromId, snap);
      }
    }
  } catch {
    // Non-fatal fallback
  }

  return result;
}

async function writeCachedStockChart(
  db: DbClient,
  tvSymbol: string,
  snapshot: StockChartSnapshot,
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`,
      )
      .bind(cacheRowId(tvSymbol), JSON.stringify(snapshot), snapshot.fetchedAt)
      .run();
  } catch {
    // Non-fatal if cache table is unavailable in constrained environments
  }
}

async function fetchYahooCandidate(
  tvSymbol: string,
  yahooSymbol: string,
  fetchedAtIso: string,
  fetchImpl: typeof fetch,
): Promise<StockChartSnapshot | null> {
  const hosts = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
  const encoded = encodeURIComponent(yahooSymbol);

  for (const host of hosts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const url = `${host}/v8/finance/chart/${encoded}?interval=1d&range=2y`;
      const res = await fetchImpl(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        // Retry mirror host only on rate-limit or server outage, not on 404 symbol miss
        if (res.status === 429 || res.status >= 500) {
          continue;
        }
        return null;
      }
      const payload = await readResponseJsonBounded(res, MAX_YAHOO_CHART_BYTES);
      if (payload === null) continue;
      return parseYahooStockChart(tvSymbol, yahooSymbol, payload, fetchedAtIso);
    } catch {
      // Fall through to mirror host on transient network/abort failure
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function orderCandidatesWithHint(
  tvSymbol: string,
  preferredYahooSymbol?: string | null,
): string[] {
  const base = resolveYahooSymbolCandidates(tvSymbol);
  const hint = typeof preferredYahooSymbol === 'string' ? preferredYahooSymbol.trim() : '';
  if (!hint || !base.includes(hint)) return base;
  return [hint, ...base.filter((c) => c !== hint)];
}

async function fetchAndCacheFreshStockChart(
  db: DbClient,
  tvSymbol: string,
  options: {
    preferredYahooSymbol?: string | null;
    fetchImpl: typeof fetch;
    nowMs: number;
  },
): Promise<StockChartSnapshot | null> {
  const normalizedSymbol = tvSymbol.trim().toUpperCase();
  const dedupeKey = options.fetchImpl === fetch ? normalizedSymbol : null;
  if (dedupeKey) {
    const existing = inflightSymbolRefreshes.get(dedupeKey);
    if (existing) return existing;
  }

  const run = (async (): Promise<StockChartSnapshot | null> => {
    const safeNowMs =
      Number.isFinite(options.nowMs) && Math.abs(options.nowMs) <= 8.64e15
        ? options.nowMs
        : Date.now();
    const fetchedAtIso = new Date(safeNowMs).toISOString();
    const candidates = orderCandidatesWithHint(normalizedSymbol, options.preferredYahooSymbol);

    for (const candidate of candidates) {
      const fresh = await fetchYahooCandidate(
        normalizedSymbol,
        candidate,
        fetchedAtIso,
        options.fetchImpl,
      );
      if (fresh) {
        await writeCachedStockChart(db, normalizedSymbol, fresh);
        return fresh;
      }
    }
    return null;
  })();

  if (dedupeKey) {
    inflightSymbolRefreshes.set(dedupeKey, run);
    void run.finally(() => {
      if (inflightSymbolRefreshes.get(dedupeKey) === run) {
        inflightSymbolRefreshes.delete(dedupeKey);
      }
    });
  }

  return run;
}

export interface LoadStockChartOptions {
  forceRefresh?: boolean;
  /**
   * When true and a cached snapshot exists in D1 (even if stale), returns it immediately
   * without blocking on Yahoo Finance and refreshes D1 in the background via `waitUntil`.
   */
  staleWhileRevalidate?: boolean;
  /** Pre-read D1 cache row to avoid a duplicate DB lookup when caller already queried in parallel. */
  preloadedCache?: StockChartSnapshot | null;
  waitUntil?: (promise: Promise<unknown>) => void;
  fetchImpl?: typeof fetch;
  nowMs?: number;
}

export async function loadStockChart(
  db: DbClient,
  tvSymbol: string,
  options: LoadStockChartOptions = {},
): Promise<StockChartSnapshot | null> {
  if (typeof tvSymbol !== 'string' || !tvSymbol.trim()) return null;
  const nowMs =
    options.nowMs !== undefined && Number.isFinite(options.nowMs) && Math.abs(options.nowMs) <= 8.64e15
      ? options.nowMs
      : Date.now();
  const cached =
    options.preloadedCache !== undefined
      ? options.preloadedCache
      : await readCachedStockChart(db, tvSymbol, nowMs);

  if (!options.forceRefresh && cached) {
    const ageMs = nowMs - Date.parse(cached.fetchedAt);
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < STOCK_CHART_CACHE_TTL_MS) {
      return { ...cached, stale: false };
    }

    if (options.staleWhileRevalidate) {
      const fetchImpl = options.fetchImpl ?? fetch;
      const bgRefresh = fetchAndCacheFreshStockChart(db, tvSymbol, {
        preferredYahooSymbol: cached.yahooSymbol,
        fetchImpl,
        nowMs,
      }).catch(() => null);
      if (options.waitUntil) {
        options.waitUntil(bgRefresh);
      } else {
        void bgRefresh;
      }
      return { ...cached, stale: true };
    }
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const fresh = await fetchAndCacheFreshStockChart(db, tvSymbol, {
    preferredYahooSymbol: cached?.yahooSymbol,
    fetchImpl,
    nowMs,
  });
  if (fresh) {
    return fresh;
  }

  if (cached) {
    return { ...cached, stale: true };
  }
  return null;
}
