import { readResponseJsonBounded } from './bounded-fetch.js';
import type { DbClient } from './db.js';

export type MarketPulseId =
  | 'sp500'
  | 'nasdaq'
  | 'kospi'
  | 'usdkrw'
  | 'us10y'
  | 'dxy'
  | 'wti'
  | 'gold'
  | 'btc'
  | 'vix';
export type MarketPulseDirection = 'up' | 'down' | 'flat';
export type MarketPulseSource = 'yahoo' | 'naver';

export interface MarketPulseItem {
  id: MarketPulseId;
  label: string;
  value: number;
  change: number;
  changePct: number;
  valueDisplay: string;
  changeDisplay: string;
  direction: MarketPulseDirection;
  asOf: string;
  source: MarketPulseSource;
}

export interface MarketPulseSnapshot {
  items: MarketPulseItem[];
  fetchedAt: string;
  stale: boolean;
}

interface IndicatorSpec {
  id: MarketPulseId;
  label: string;
  yahooSymbol: string;
  naverUrl?: string;
  naverKind?: 'index' | 'marketIndex';
  unit: 'points' | 'krw' | 'yield' | 'usd' | 'usd_int';
}

export const MARKET_PULSE_SPECS: readonly IndicatorSpec[] = [
  {
    id: 'sp500',
    label: 'S&P 500',
    yahooSymbol: '^GSPC',
    naverUrl: 'https://api.stock.naver.com/index/.INX/basic',
    naverKind: 'index',
    unit: 'points',
  },
  {
    id: 'nasdaq',
    label: '나스닥',
    yahooSymbol: '^IXIC',
    naverUrl: 'https://api.stock.naver.com/index/.IXIC/basic',
    naverKind: 'index',
    unit: 'points',
  },
  {
    id: 'kospi',
    label: 'KOSPI',
    yahooSymbol: '^KS11',
    naverUrl: 'https://m.stock.naver.com/api/index/KOSPI/basic',
    naverKind: 'index',
    unit: 'points',
  },
  {
    id: 'usdkrw',
    label: '원/달러',
    yahooSymbol: 'KRW=X',
    naverUrl:
      'https://m.stock.naver.com/front-api/marketIndex/productDetail?category=exchange&reutersCode=FX_USDKRW',
    naverKind: 'marketIndex',
    unit: 'krw',
  },
  {
    id: 'us10y',
    label: '미 10년물',
    yahooSymbol: '^TNX',
    naverUrl:
      'https://m.stock.naver.com/front-api/marketIndex/productDetail?category=bond&reutersCode=US10YT=RR',
    naverKind: 'marketIndex',
    unit: 'yield',
  },
  {
    id: 'dxy',
    label: '달러인덱스',
    yahooSymbol: 'DX-Y.NYB',
    naverUrl:
      'https://m.stock.naver.com/front-api/marketIndex/productDetail?category=exchange&reutersCode=.DXY',
    naverKind: 'marketIndex',
    unit: 'points',
  },
  {
    id: 'wti',
    label: 'WTI 유가',
    yahooSymbol: 'CL=F',
    naverUrl:
      'https://m.stock.naver.com/front-api/marketIndex/productDetail?category=energy&reutersCode=CLcv1',
    naverKind: 'marketIndex',
    unit: 'usd',
  },
  {
    id: 'gold',
    label: '금',
    yahooSymbol: 'GC=F',
    naverUrl:
      'https://m.stock.naver.com/front-api/marketIndex/productDetail?category=metals&reutersCode=GCcv1',
    naverKind: 'marketIndex',
    unit: 'usd',
  },
  {
    id: 'btc',
    label: '비트코인',
    yahooSymbol: 'BTC-USD',
    unit: 'usd_int',
  },
  {
    id: 'vix',
    label: 'VIX',
    yahooSymbol: '^VIX',
    unit: 'points',
  },
];

export const MARKET_PULSE_CACHE_TTL_MS = 3 * 60 * 1000;
export const MARKET_PULSE_STALE_SERVE_MAX_MS = 60 * 60 * 1000;
const CACHE_ROW_ID = 'default';
const FETCH_TIMEOUT_MS = 4_500;
const MAX_QUOTE_JSON_BYTES = 512 * 1024;
const USER_AGENT =
  'Mozilla/5.0 (compatible; RoundEditorialDesk/1.0; +https://roundfolio.net)';

const MAX_VALID_UNIX_SECONDS = 4_102_444_800; // 2100-01-01T00:00:00Z

function safeUnixSecondsToIso(unixSeconds: number | null, fallbackIso: string): string {
  if (unixSeconds === null || !Number.isFinite(unixSeconds)) return fallbackIso;
  if (unixSeconds <= 0 || unixSeconds > MAX_VALID_UNIX_SECONDS) return fallbackIso;
  const d = new Date(unixSeconds * 1000);
  return Number.isFinite(d.getTime()) ? d.toISOString() : fallbackIso;
}

function formatDecimal(value: number, fractionDigits: number): string {
  const factor = 10 ** fractionDigits;
  const rounded = Math.round(value * factor) / factor;
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

export function buildMarketPulseItem(params: {
  spec: IndicatorSpec;
  value: number;
  change: number;
  changePct: number;
  asOf: string;
  source: MarketPulseSource;
}): MarketPulseItem {
  const { spec, asOf, source } = params;
  const rawValue = Number.isFinite(params.value) ? params.value : 0;
  const value = Object.is(rawValue, -0) ? 0 : rawValue;
  const rawChange = Number.isFinite(params.change) ? params.change : 0;
  const change = Object.is(rawChange, -0) ? 0 : rawChange;
  const rawChangePct = Number.isFinite(params.changePct) ? params.changePct : 0;
  const changePct = Object.is(rawChangePct, -0) ? 0 : rawChangePct;

  if (spec.unit === 'yield') {
    const bp = Math.round(change * 100);
    const direction: MarketPulseDirection = bp > 0 ? 'up' : bp < 0 ? 'down' : 'flat';
    const changeDisplay = bp > 0 ? `+${bp}bp` : bp < 0 ? `${bp}bp` : '0bp';
    const roundedYield = Math.round(value * 100) / 100;
    const safeYield = Object.is(roundedYield, -0) ? 0 : roundedYield;
    return {
      id: spec.id,
      label: spec.label,
      value,
      change,
      changePct,
      valueDisplay: `${safeYield.toFixed(2)}%`,
      changeDisplay,
      direction,
      asOf,
      source,
    };
  }

  const rawRoundedPct = Math.round(changePct * 100) / 100;
  const roundedPct = Object.is(rawRoundedPct, -0) ? 0 : rawRoundedPct;
  const direction: MarketPulseDirection =
    roundedPct > 0 ? 'up' : roundedPct < 0 ? 'down' : 'flat';
  const absPct = Math.abs(roundedPct).toFixed(2);
  const changeDisplay =
    direction === 'up' ? `+${absPct}%` : direction === 'down' ? `-${absPct}%` : '0.00%';

  const sign = value < 0 ? '-' : '';
  const absValue = Math.abs(value);
  const usdDigits = absValue >= 1000 ? 1 : 2;
  const usdRounded = Math.round(absValue * 10 ** usdDigits) / 10 ** usdDigits;
  const valueDisplay =
    spec.unit === 'krw'
      ? formatDecimal(value, 1)
      : spec.unit === 'usd_int'
        ? `${Math.round(absValue) === 0 ? '' : sign}$${formatDecimal(Math.round(absValue), 0)}`
        : spec.unit === 'usd'
          ? `${usdRounded === 0 ? '' : sign}$${formatDecimal(usdRounded, usdDigits)}`
          : formatDecimal(value, 2);

  return {
    id: spec.id,
    label: spec.label,
    value,
    change,
    changePct: roundedPct,
    valueDisplay,
    changeDisplay,
    direction,
    asOf,
    source,
  };
}

function parseLocaleNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/,/g, '').replace(/%/g, '').trim();
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function applyNaverDirectionSign(value: number, directionCode: unknown): number {
  const code = String(directionCode ?? '');
  let signed = value;
  if (code === '4' || code === '5') signed = -Math.abs(value);
  else if (code === '1' || code === '2') signed = Math.abs(value);
  else if (code === '3') signed = 0;
  return Object.is(signed, -0) ? 0 : signed;
}

export function parseYahooChartResponse(
  spec: IndicatorSpec,
  payload: unknown,
  fallbackIso: string,
): MarketPulseItem | null {
  if (!spec || !payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const rawResults = (
    payload as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: unknown;
            chartPreviousClose?: unknown;
            previousClose?: unknown;
            regularMarketTime?: unknown;
          };
        }>;
      };
    }
  )?.chart?.result;
  const result = Array.isArray(rawResults) ? rawResults[0] : undefined;

  const meta = result?.meta;
  if (!meta) return null;

  const price = parseLocaleNumber(meta.regularMarketPrice);
  const prevClose =
    parseLocaleNumber(meta.previousClose) ?? parseLocaleNumber(meta.chartPreviousClose);

  if (price === null || prevClose === null || prevClose <= 0) return null;
  if (spec.unit !== 'yield' && price <= 0) return null;

  const change = price - prevClose;
  const changePct = (change / prevClose) * 100;
  const marketTime = parseLocaleNumber(meta.regularMarketTime);
  const asOf = safeUnixSecondsToIso(marketTime, fallbackIso);

  return buildMarketPulseItem({
    spec,
    value: price,
    change,
    changePct,
    asOf,
    source: 'yahoo',
  });
}

export function parseNaverResponse(
  spec: IndicatorSpec,
  payload: unknown,
  fallbackIso: string,
): MarketPulseItem | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const root = payload as Record<string, unknown>;
  const obj =
    spec.naverKind === 'marketIndex'
      ? root.result && typeof root.result === 'object' && !Array.isArray(root.result)
        ? (root.result as Record<string, unknown>)
        : null
      : root;
  if (!obj) return null;

  const price = parseLocaleNumber(obj.closePrice) ?? parseLocaleNumber(obj.calcPrice);
  if (price === null || (spec.unit !== 'yield' && price <= 0)) return null;

  const rawDirCode =
    (obj.fluctuationsType as { code?: unknown } | undefined)?.code ??
    (obj.compareToPreviousPrice as { code?: unknown } | undefined)?.code;

  const rawChange =
    parseLocaleNumber(obj.fluctuations) ?? parseLocaleNumber(obj.compareToPreviousClosePrice);
  const rawPct = parseLocaleNumber(obj.fluctuationsRatio);

  if (rawChange === null && rawPct === null) return null;

  const signedPct = rawPct !== null ? applyNaverDirectionSign(rawPct, rawDirCode) : null;
  if (rawChange === null && signedPct !== null && 1 + signedPct / 100 <= 0) {
    return null;
  }

  const change =
    rawChange !== null
      ? applyNaverDirectionSign(rawChange, rawDirCode)
      : signedPct !== null
        ? price - price / (1 + signedPct / 100)
        : 0;

  const changePct =
    signedPct !== null
      ? signedPct
      : price - change > 0
        ? (change / (price - change)) * 100
        : 0;

  if (!Number.isFinite(change) || !Number.isFinite(changePct)) return null;

  const localTradedAt = typeof obj.localTradedAt === 'string' ? obj.localTradedAt : '';
  const parsedTime = localTradedAt ? Date.parse(localTradedAt) : NaN;
  const asOf =
    Number.isFinite(parsedTime) &&
    parsedTime > 0 &&
    parsedTime <= MAX_VALID_UNIX_SECONDS * 1000
      ? new Date(parsedTime).toISOString()
      : fallbackIso;

  return buildMarketPulseItem({
    spec,
    value: price,
    change,
    changePct,
    asOf,
    source: 'naver',
  });
}

async function fetchYahooQuote(
  spec: IndicatorSpec,
  fetchFn: typeof fetch,
  nowIso: string,
): Promise<MarketPulseItem | null> {
  const encoded = encodeURIComponent(spec.yahooSymbol);
  const hosts = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];

  for (const host of hosts) {
    try {
      const url = `${host}/v8/finance/chart/${encoded}?interval=1d&range=1d`;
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
      const json = await readResponseJsonBounded(res, MAX_QUOTE_JSON_BYTES);
      if (json === null) continue;
      const parsed = parseYahooChartResponse(spec, json, nowIso);
      if (parsed) return parsed;
    } catch {
      // Fall through to mirror host / secondary provider
    }
  }
  return null;
}

async function fetchNaverQuote(
  spec: IndicatorSpec,
  fetchFn: typeof fetch,
  nowIso: string,
): Promise<MarketPulseItem | null> {
  if (!spec.naverUrl) return null;
  try {
    const res = await fetchFn(spec.naverUrl, {
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    const json = await readResponseJsonBounded(res, MAX_QUOTE_JSON_BYTES);
    if (json === null) return null;
    return parseNaverResponse(spec, json, nowIso);
  } catch {
    return null;
  }
}

function isValidSnapshot(value: unknown): value is MarketPulseSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  if (!Array.isArray(obj.items) || typeof obj.fetchedAt !== 'string') return false;
  return obj.items.every((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const i = item as MarketPulseItem;
    return (
      typeof i.id === 'string' &&
      typeof i.label === 'string' &&
      typeof i.value === 'number' &&
      Number.isFinite(i.value) &&
      typeof i.change === 'number' &&
      Number.isFinite(i.change) &&
      typeof i.changePct === 'number' &&
      Number.isFinite(i.changePct) &&
      (i.direction === 'up' || i.direction === 'down' || i.direction === 'flat') &&
      typeof i.valueDisplay === 'string' &&
      typeof i.changeDisplay === 'string'
    );
  });
}

export async function readCachedMarketPulse(db: DbClient): Promise<MarketPulseSnapshot | null> {
  try {
    const row = await db
      .prepare('SELECT payload_json, updated_at FROM market_pulse_cache WHERE id = ?')
      .bind(CACHE_ROW_ID)
      .first<{ payload_json: string; updated_at: string }>();
    if (!row?.payload_json) return null;
    const parsed = JSON.parse(row.payload_json) as unknown;
    if (!isValidSnapshot(parsed)) return null;
    return {
      items: parsed.items,
      fetchedAt: parsed.fetchedAt || row.updated_at,
      stale: false,
    };
  } catch {
    return null;
  }
}

async function writeCachedMarketPulse(db: DbClient, snapshot: MarketPulseSnapshot): Promise<void> {
  const payloadJson = JSON.stringify({
    items: snapshot.items,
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
    // Lazily ensure table exists if code shipped ahead of migration 0006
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

export interface LoadMarketPulseOptions {
  fetchFn?: typeof fetch;
  nowMs?: number;
  ttlMs?: number;
  forceRefresh?: boolean;
  ctx?: ExecutionContext;
}

export async function loadMarketPulse(
  db: DbClient | null,
  options: LoadMarketPulseOptions = {},
): Promise<MarketPulseSnapshot> {
  const fetchFn = options.fetchFn ?? fetch;
  const nowMs =
    options.nowMs !== undefined && Number.isFinite(options.nowMs) && Math.abs(options.nowMs) <= 8.64e15
      ? options.nowMs
      : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMs =
    options.ttlMs !== undefined && Number.isFinite(options.ttlMs) && options.ttlMs > 0
      ? options.ttlMs
      : MARKET_PULSE_CACHE_TTL_MS;

  const cached = db ? await readCachedMarketPulse(db) : null;
  const cachedAgeMs =
    cached && Number.isFinite(Date.parse(cached.fetchedAt))
      ? nowMs - Date.parse(cached.fetchedAt)
      : Number.POSITIVE_INFINITY;
  if (
    cached &&
    cached.items.length === MARKET_PULSE_SPECS.length &&
    !options.forceRefresh &&
    cachedAgeMs >= 0 &&
    cachedAgeMs < ttlMs
  ) {
    return { ...cached, stale: false };
  }

  const refreshLiveMarketPulse = async (awaitDbWrite: boolean): Promise<MarketPulseSnapshot> => {
    const cachedById = new Map<MarketPulseId, MarketPulseItem>(
      (cached?.items ?? []).map((item) => [item.id, item]),
    );

    const liveResults = await Promise.all(
      MARKET_PULSE_SPECS.map(async (spec) => {
        const yahooItem = await fetchYahooQuote(spec, fetchFn, nowIso);
        if (yahooItem) return { item: yahooItem, fresh: true };
        const naverItem = await fetchNaverQuote(spec, fetchFn, nowIso);
        if (naverItem) return { item: naverItem, fresh: true };
        const fallback = cachedById.get(spec.id);
        if (fallback) return { item: fallback, fresh: false };
        return null;
      }),
    );

    const items: MarketPulseItem[] = [];
    let freshCount = 0;
    for (const entry of liveResults) {
      if (!entry) continue;
      items.push(entry.item);
      if (entry.fresh) freshCount += 1;
    }

    if (freshCount > 0) {
      const snapshot: MarketPulseSnapshot = {
        items,
        fetchedAt: nowIso,
        stale: freshCount < MARKET_PULSE_SPECS.length,
      };
      if (db) {
        const writePromise = writeCachedMarketPulse(db, snapshot);
        if (!awaitDbWrite && options.ctx && typeof options.ctx.waitUntil === 'function') {
          options.ctx.waitUntil(writePromise);
        } else {
          await writePromise;
        }
      }
      return snapshot;
    }

    if (cached && cached.items.length > 0) {
      return {
        ...cached,
        stale: true,
      };
    }

    return {
      items: [],
      fetchedAt: nowIso,
      stale: true,
    };
  };

  // Serve warm D1 snapshot immediately while refreshing Yahoo+Naver quotes in background
  if (
    cached &&
    cached.items.length === MARKET_PULSE_SPECS.length &&
    !options.forceRefresh &&
    cachedAgeMs >= 0 &&
    cachedAgeMs < MARKET_PULSE_STALE_SERVE_MAX_MS &&
    options.ctx &&
    typeof options.ctx.waitUntil === 'function'
  ) {
    options.ctx.waitUntil(refreshLiveMarketPulse(true).catch(() => undefined));
    return { ...cached, stale: true };
  }

  return refreshLiveMarketPulse(false);
}
