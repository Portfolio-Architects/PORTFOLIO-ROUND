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
const CACHE_ROW_ID = 'default';
const FETCH_TIMEOUT_MS = 4_500;
const USER_AGENT =
  'Mozilla/5.0 (compatible; RoundEditorialDesk/1.0; +https://roundfolio.net)';

function formatDecimal(value: number, fractionDigits: number): string {
  return value.toLocaleString('en-US', {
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
  const { spec, value, change, changePct, asOf, source } = params;

  if (spec.unit === 'yield') {
    const bp = Math.round(change * 100);
    const direction: MarketPulseDirection = bp > 0 ? 'up' : bp < 0 ? 'down' : 'flat';
    const changeDisplay = bp > 0 ? `+${bp}bp` : bp < 0 ? `${bp}bp` : '0bp';
    return {
      id: spec.id,
      label: spec.label,
      value,
      change,
      changePct,
      valueDisplay: `${value.toFixed(2)}%`,
      changeDisplay,
      direction,
      asOf,
      source,
    };
  }

  const roundedPct = Math.round(changePct * 100) / 100;
  const direction: MarketPulseDirection =
    roundedPct > 0 ? 'up' : roundedPct < 0 ? 'down' : 'flat';
  const absPct = Math.abs(roundedPct).toFixed(2);
  const changeDisplay =
    direction === 'up' ? `+${absPct}%` : direction === 'down' ? `-${absPct}%` : '0.00%';

  const valueDisplay =
    spec.unit === 'krw'
      ? formatDecimal(value, 1)
      : spec.unit === 'usd_int'
        ? `$${formatDecimal(Math.round(value), 0)}`
        : spec.unit === 'usd'
          ? `$${formatDecimal(value, value >= 1000 ? 1 : 2)}`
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
  if (code === '4' || code === '5') return -Math.abs(value);
  if (code === '1' || code === '2') return Math.abs(value);
  if (code === '3') return 0;
  return value;
}

export function parseYahooChartResponse(
  spec: IndicatorSpec,
  payload: unknown,
  fallbackIso: string,
): MarketPulseItem | null {
  const result = (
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
  )?.chart?.result?.[0];

  const meta = result?.meta;
  if (!meta) return null;

  const price = parseLocaleNumber(meta.regularMarketPrice);
  const prevClose =
    parseLocaleNumber(meta.previousClose) ?? parseLocaleNumber(meta.chartPreviousClose);

  if (price === null || prevClose === null || prevClose <= 0) return null;

  const change = price - prevClose;
  const changePct = (change / prevClose) * 100;
  const marketTime = parseLocaleNumber(meta.regularMarketTime);
  const asOf =
    marketTime !== null && marketTime > 0
      ? new Date(marketTime * 1000).toISOString()
      : fallbackIso;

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
  const root = payload as Record<string, unknown> | null;
  if (!root) return null;
  const obj =
    spec.naverKind === 'marketIndex'
      ? ((root.result as Record<string, unknown> | undefined) ?? null)
      : root;
  if (!obj) return null;

  const price = parseLocaleNumber(obj.closePrice) ?? parseLocaleNumber(obj.calcPrice);
  if (price === null || price <= 0) return null;

  const rawDirCode =
    (obj.fluctuationsType as { code?: unknown } | undefined)?.code ??
    (obj.compareToPreviousPrice as { code?: unknown } | undefined)?.code;

  const rawChange =
    parseLocaleNumber(obj.fluctuations) ?? parseLocaleNumber(obj.compareToPreviousClosePrice);
  const rawPct = parseLocaleNumber(obj.fluctuationsRatio);

  if (rawChange === null && rawPct === null) return null;

  const change =
    rawChange !== null
      ? applyNaverDirectionSign(rawChange, rawDirCode)
      : rawPct !== null
        ? price - price / (1 + applyNaverDirectionSign(rawPct, rawDirCode) / 100)
        : 0;

  const changePct =
    rawPct !== null
      ? applyNaverDirectionSign(rawPct, rawDirCode)
      : price - change > 0
        ? (change / (price - change)) * 100
        : 0;

  const localTradedAt = typeof obj.localTradedAt === 'string' ? obj.localTradedAt : '';
  const parsedTime = localTradedAt ? Date.parse(localTradedAt) : NaN;
  const asOf = Number.isFinite(parsedTime) ? new Date(parsedTime).toISOString() : fallbackIso;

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
      if (!res.ok) continue;
      const json = (await res.json()) as unknown;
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
    if (!res.ok) return null;
    const json = (await res.json()) as unknown;
    return parseNaverResponse(spec, json, nowIso);
  } catch {
    return null;
  }
}

function isValidSnapshot(value: unknown): value is MarketPulseSnapshot {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (!Array.isArray(obj.items) || typeof obj.fetchedAt !== 'string') return false;
  return obj.items.every(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof (item as MarketPulseItem).id === 'string' &&
      typeof (item as MarketPulseItem).label === 'string' &&
      typeof (item as MarketPulseItem).valueDisplay === 'string' &&
      typeof (item as MarketPulseItem).changeDisplay === 'string',
  );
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
  const nowMs = options.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMs = options.ttlMs ?? MARKET_PULSE_CACHE_TTL_MS;

  const cached = db ? await readCachedMarketPulse(db) : null;
  if (cached && cached.items.length === MARKET_PULSE_SPECS.length && !options.forceRefresh) {
    const cachedMs = Date.parse(cached.fetchedAt);
    if (Number.isFinite(cachedMs) && nowMs - cachedMs < ttlMs) {
      return { ...cached, stale: false };
    }
  }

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
      if (options.ctx && typeof options.ctx.waitUntil === 'function') {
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
}
