import { readResponseJsonBounded, readResponseTextBounded } from './bounded-fetch.js';
import type { DbClient } from './db.js';
import { formatPeNumber } from './sector-bubble-layout.js';

export { formatPeNumber };

export interface SectorValuationData {
  forwardPe: number | null;
  forwardPeDisplay: string | null;
  trailingPe: number | null;
  trailingPeDisplay: string | null;
  asOfDate?: string;
  asOfDisplay?: string;
}

export interface SectorValuationItem extends SectorValuationData {
  ticker: string;
}

export interface SectorValuationSummary {
  avgForwardPe: number | null;
  avgForwardPeDisplay: string | null;
  avgTrailingPe: number | null;
  avgTrailingPeDisplay: string | null;
  lowestForwardTicker: string | null;
  highestForwardTicker: string | null;
  belowAvgCount: number;
  aboveAvgCount: number;
  asOfDate?: string;
  asOfDisplay?: string;
}

export interface SectorValuationSnapshot {
  byTicker: Record<string, SectorValuationItem>;
  summary: SectorValuationSummary;
  fetchedAt: string;
  stale: boolean;
}

/**
 * Official State Street (SSGA) US Select Sector SPDR ETF page paths.
 * Each page publishes daily-updated weighted harmonic mean Forward P/E (FY1)
 * under the Fund Characteristics table.
 */
export const SECTOR_SSGA_PATHS: Readonly<Record<string, string>> = {
  XLK: '/us/en/intermediary/etfs/state-street-technology-select-sector-spdr-etf-xlk',
  XLV: '/us/en/intermediary/etfs/state-street-health-care-select-sector-spdr-etf-xlv',
  XLF: '/us/en/intermediary/etfs/state-street-financial-select-sector-spdr-etf-xlf',
  XLE: '/us/en/intermediary/etfs/state-street-energy-select-sector-spdr-etf-xle',
  XLI: '/us/en/intermediary/etfs/state-street-industrial-select-sector-spdr-etf-xli',
  XLY: '/us/en/intermediary/etfs/state-street-consumer-discretionary-select-sector-spdr-etf-xly',
  XLU: '/us/en/intermediary/etfs/state-street-utilities-select-sector-spdr-etf-xlu',
  XLC: '/us/en/intermediary/etfs/state-street-communication-services-select-sector-spdr-etf-xlc',
  XLB: '/us/en/intermediary/etfs/state-street-materials-select-sector-spdr-etf-xlb',
};

export const SECTOR_VALUATION_CACHE_ROW_ID = 'sector_valuation_v1';
export const SECTOR_VALUATION_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const PARTIAL_VALUATION_TTL_MS = 30 * 60 * 1000;
const EMPTY_VALUATION_COOLDOWN_MS = 15 * 60 * 1000;
const FETCH_TIMEOUT_MS = 6_000;
const MAX_SSGA_HTML_BYTES = 2 * 1024 * 1024;
const MAX_YAHOO_CRUMB_BYTES = 4 * 1024;
const MAX_YAHOO_QUOTE_BYTES = 512 * 1024;
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const MONTH_NAME_TO_NUM: Readonly<Record<string, string>> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

function round2(n: number): number {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}

export function sanitizePeValue(raw: unknown): number | null {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  const cleaned = typeof raw === 'string' ? raw.replace(/,/g, '').trim() : raw;
  if (cleaned === '' || cleaned === '-' || cleaned === '--' || cleaned === 'N/A') return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num >= 500) return null;
  return round2(num);
}

export function formatPeDisplay(pe: number | null): string | null {
  const num = formatPeNumber(pe);
  return num === null ? null : `${num}배`;
}

function toMonthDay(isoDate: string): string {
  if (typeof isoDate !== 'string') return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[1]}.${parts[2]}`;
}

function isValidCalendarDate(yyyy: number, mm: number, dd: number): boolean {
  if (yyyy < 1990 || yyyy > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > 31) return false;
  const dt = new Date(Date.UTC(yyyy, mm - 1, dd));
  return dt.getUTCFullYear() === yyyy && dt.getUTCMonth() === mm - 1 && dt.getUTCDate() === dd;
}

export function parseSsgaAsOfDate(rawDate: string): { iso: string; display: string } | null {
  if (typeof rawDate !== 'string') return null;
  const trimmed = rawDate.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const yyyy = Number(isoMatch[1]);
    const mm = Number(isoMatch[2]);
    const dd = Number(isoMatch[3]);
    if (!isValidCalendarDate(yyyy, mm, dd)) return null;
    const iso = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    return { iso, display: `${isoMatch[2]}.${isoMatch[3]}` };
  }

  const monMatch = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/.exec(trimmed);
  if (!monMatch) return null;
  const monthKey = monMatch[1]!.slice(0, 3).toLowerCase();
  const mm = Object.prototype.hasOwnProperty.call(MONTH_NAME_TO_NUM, monthKey)
    ? MONTH_NAME_TO_NUM[monthKey]
    : undefined;
  if (!mm) return null;
  const dd = monMatch[2]!.padStart(2, '0');
  const yyyy = monMatch[3]!;
  if (!isValidCalendarDate(Number(yyyy), Number(mm), Number(dd))) return null;
  return {
    iso: `${yyyy}-${mm}-${dd}`,
    display: `${mm}.${dd}`,
  };
}

export interface ParsedSsgaValuation {
  forwardPe: number | null;
  asOfDate?: string;
  asOfDisplay?: string;
}

/**
 * Extracts official FY1 Forward P/E and Fund Characteristics as-of date from SSGA ETF HTML.
 * Slices only the Fund Characteristics region to keep parsing lightweight on Cloudflare Workers.
 */
export function parseSsgaFundValuation(html: string): ParsedSsgaValuation {
  if (!html || typeof html !== 'string') return { forwardPe: null };

  const fcIdx = html.indexOf('Fund Characteristics');
  const slice =
    fcIdx !== -1 ? html.slice(fcIdx, Math.min(html.length, fcIdx + 24_000)) : html;

  let asOfDate: string | undefined;
  let asOfDisplay: string | undefined;
  const asOfMatch = /as of\s+([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})/i.exec(
    slice.slice(0, 600),
  );
  if (asOfMatch?.[1]) {
    const parsedDate = parseSsgaAsOfDate(asOfMatch[1]);
    if (parsedDate) {
      asOfDate = parsedDate.iso;
      asOfDisplay = parsedDate.display;
    }
  }

  const peMatch =
    /Price\/Earnings Ratio FY1[\s\S]{0,1600}?<td[^>]*class="[^"]*data[^"]*"[^>]*>([^<]+)<\/td>/i.exec(
      slice,
    );
  const forwardPe = sanitizePeValue(peMatch?.[1] ?? null);

  return {
    forwardPe,
    ...(asOfDate ? { asOfDate, asOfDisplay } : {}),
  };
}

const VALID_YAHOO_SYMBOL_KEY_RE = /^[A-Z0-9._-]{1,20}$/;

export function parseYahooQuoteValuation(payload: unknown): Record<string, number> {
  const resultList = (
    payload as {
      quoteResponse?: {
        result?: Array<{
          symbol?: unknown;
          trailingPE?: unknown;
        }>;
      };
    }
  )?.quoteResponse?.result;

  if (!Array.isArray(resultList)) return {};

  const out: Record<string, number> = {};
  for (const row of resultList) {
    if (!row || typeof row.symbol !== 'string') continue;
    const sym = row.symbol.trim().toUpperCase();
    const pe = sanitizePeValue(row.trailingPE);
    if (
      sym &&
      VALID_YAHOO_SYMBOL_KEY_RE.test(sym) &&
      sym !== '__PROTO__' &&
      sym !== 'CONSTRUCTOR' &&
      sym !== 'PROTOTYPE' &&
      pe !== null
    ) {
      out[sym] = pe;
    }
  }
  return out;
}

async function fetchSsgaForwardPeAll(
  tickers: readonly string[],
  fetchFn: typeof fetch,
): Promise<Record<string, ParsedSsgaValuation>> {
  const out: Record<string, ParsedSsgaValuation> = {};
  const chunkSize = 3;

  for (let i = 0; i < tickers.length; i += chunkSize) {
    const chunk = tickers.slice(i, i + chunkSize);
    const settled = await Promise.all(
      chunk.map(async (ticker) => {
        const path = Object.prototype.hasOwnProperty.call(SECTOR_SSGA_PATHS, ticker)
          ? SECTOR_SSGA_PATHS[ticker]
          : undefined;
        if (!path) return null;
        try {
          const res = await fetchFn(`https://www.ssga.com${path}`, {
            headers: {
              Accept: 'text/html,application/xhtml+xml,*/*',
              'User-Agent': BROWSER_USER_AGENT,
            },
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          });
          if (!res.ok) {
            await res.body?.cancel().catch(() => {});
            return null;
          }
          const html = await readResponseTextBounded(res, MAX_SSGA_HTML_BYTES);
          if (html === null) return null;
          const parsed = parseSsgaFundValuation(html);
          return parsed.forwardPe !== null ? { ticker, parsed } : null;
        } catch {
          return null;
        }
      }),
    );

    for (const entry of settled) {
      if (entry) out[entry.ticker] = entry.parsed;
    }
  }

  return out;
}

function extractCookiePair(headers: Headers): string | null {
  const isSafeCookiePair = (pair: string): boolean =>
    pair.includes('=') && !/[\r\n\p{Cc}]/u.test(pair);
  const withGetSetCookie = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof withGetSetCookie.getSetCookie === 'function') {
    const list = withGetSetCookie.getSetCookie();
    const pairs = list
      .map((raw) => raw.split(';')[0]?.trim() ?? '')
      .filter(isSafeCookiePair);
    if (pairs.length > 0) return pairs.join('; ');
  }

  const raw = headers.get('set-cookie');
  if (!raw) return null;
  const first = raw.split(';')[0]?.trim() ?? '';
  return isSafeCookiePair(first) ? first : null;
}

export async function fetchYahooTrailingPeBatch(
  tickers: readonly string[],
  fetchFn: typeof fetch,
): Promise<Record<string, number>> {
  if (!Array.isArray(tickers) || tickers.length === 0) return {};

  let cookie: string | null;
  try {
    const cookieRes = await fetchFn('https://fc.yahoo.com', {
      headers: { 'User-Agent': BROWSER_USER_AGENT },
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    cookie = extractCookiePair(cookieRes.headers);
    await cookieRes.body?.cancel().catch(() => {});
  } catch {
    return {};
  }

  if (!cookie) return {};

  const hosts = ['https://query2.finance.yahoo.com', 'https://query1.finance.yahoo.com'];
  let crumb: string | null = null;
  for (const host of hosts) {
    try {
      const crumbRes = await fetchFn(`${host}/v1/test/getcrumb`, {
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Cookie: cookie,
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!crumbRes.ok) {
        await crumbRes.body?.cancel().catch(() => {});
        continue;
      }
      const rawText = await readResponseTextBounded(crumbRes, MAX_YAHOO_CRUMB_BYTES);
      const text = rawText ? rawText.trim() : '';
      if (text && !text.startsWith('{') && !text.startsWith('<') && !/[\p{Cc}\s]/u.test(text)) {
        crumb = text;
        break;
      }
    } catch {
      // Try mirror host
    }
  }

  if (!crumb) return {};

  const symbolsParam = encodeURIComponent(tickers.join(','));
  const crumbParam = encodeURIComponent(crumb);

  for (const host of hosts) {
    try {
      const quoteRes = await fetchFn(
        `${host}/v7/finance/quote?symbols=${symbolsParam}&crumb=${crumbParam}`,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': BROWSER_USER_AGENT,
            Cookie: cookie,
          },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        },
      );
      if (!quoteRes.ok) {
        await quoteRes.body?.cancel().catch(() => {});
        continue;
      }
      const json = await readResponseJsonBounded(quoteRes, MAX_YAHOO_QUOTE_BYTES);
      if (json === null) continue;
      const parsed = parseYahooQuoteValuation(json);
      if (Object.keys(parsed).length > 0) return parsed;
    } catch {
      // Try mirror host
    }
  }

  return {};
}

export function finalizeSectorValuationSnapshot(
  tickers: readonly string[],
  byTickerInput: Readonly<Record<string, SectorValuationItem>>,
  fetchedAt: string,
  stale: boolean,
): SectorValuationSnapshot {
  const byTicker: Record<string, SectorValuationItem> = {};
  const forwardEntries: Array<{ ticker: string; pe: number }> = [];
  const trailingEntries: Array<{ ticker: string; pe: number }> = [];
  let latestAsOfDate: string | undefined;
  const safeTickers = Array.isArray(tickers) ? tickers : [];
  const safeInput =
    byTickerInput && typeof byTickerInput === 'object' && !Array.isArray(byTickerInput)
      ? byTickerInput
      : {};

  for (const ticker of safeTickers) {
    if (typeof ticker !== 'string' || !ticker) continue;
    const raw = Object.prototype.hasOwnProperty.call(safeInput, ticker)
      ? safeInput[ticker]
      : undefined;
    const forwardPe = sanitizePeValue(raw?.forwardPe ?? null);
    const trailingPe = sanitizePeValue(raw?.trailingPe ?? null);
    const parsedAsOf =
      typeof raw?.asOfDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.asOfDate)
        ? parseSsgaAsOfDate(raw.asOfDate)
        : null;
    const asOfDate = parsedAsOf?.iso;
    const rawAsOfDisplay = typeof raw?.asOfDisplay === 'string' ? raw.asOfDisplay.trim() : '';
    const asOfDisplay = asOfDate ? rawAsOfDisplay || parsedAsOf?.display || toMonthDay(asOfDate) : undefined;

    if (forwardPe === null && trailingPe === null) continue;

    byTicker[ticker] = {
      ticker,
      forwardPe,
      forwardPeDisplay: formatPeDisplay(forwardPe),
      trailingPe,
      trailingPeDisplay: formatPeDisplay(trailingPe),
      ...(asOfDate ? { asOfDate, asOfDisplay } : {}),
    };

    if (forwardPe !== null) forwardEntries.push({ ticker, pe: forwardPe });
    if (trailingPe !== null) trailingEntries.push({ ticker, pe: trailingPe });
    if (asOfDate && (!latestAsOfDate || asOfDate > latestAsOfDate)) {
      latestAsOfDate = asOfDate;
    }
  }

  const avgForwardPe =
    forwardEntries.length > 0
      ? round2(forwardEntries.reduce((acc, e) => acc + e.pe, 0) / forwardEntries.length)
      : null;
  const avgTrailingPe =
    trailingEntries.length > 0
      ? round2(trailingEntries.reduce((acc, e) => acc + e.pe, 0) / trailingEntries.length)
      : null;

  const primaryEntries = forwardEntries.length > 0 ? forwardEntries : trailingEntries;
  const primaryAvg = forwardEntries.length > 0 ? avgForwardPe : avgTrailingPe;

  let lowestEntry: { ticker: string; pe: number } | null = null;
  let highestEntry: { ticker: string; pe: number } | null = null;
  let belowAvgCount = 0;
  let aboveAvgCount = 0;

  for (const entry of primaryEntries) {
    if (
      !lowestEntry ||
      entry.pe < lowestEntry.pe ||
      (entry.pe === lowestEntry.pe && entry.ticker.localeCompare(lowestEntry.ticker) < 0)
    ) {
      lowestEntry = entry;
    }
    if (
      !highestEntry ||
      entry.pe > highestEntry.pe ||
      (entry.pe === highestEntry.pe && entry.ticker.localeCompare(highestEntry.ticker) < 0)
    ) {
      highestEntry = entry;
    }
    if (primaryAvg !== null) {
      if (entry.pe < primaryAvg) belowAvgCount += 1;
      else aboveAvgCount += 1;
    }
  }

  return {
    byTicker,
    summary: {
      avgForwardPe,
      avgForwardPeDisplay: formatPeDisplay(avgForwardPe),
      avgTrailingPe,
      avgTrailingPeDisplay: formatPeDisplay(avgTrailingPe),
      lowestForwardTicker: lowestEntry?.ticker ?? null,
      highestForwardTicker: highestEntry?.ticker ?? null,
      belowAvgCount,
      aboveAvgCount,
      ...(latestAsOfDate
        ? { asOfDate: latestAsOfDate, asOfDisplay: toMonthDay(latestAsOfDate) }
        : {}),
    },
    fetchedAt,
    stale,
  };
}

export function isValidSectorValuationSnapshot(value: unknown): value is SectorValuationSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  if (!obj.byTicker || typeof obj.byTicker !== 'object' || Array.isArray(obj.byTicker)) return false;
  if (!obj.summary || typeof obj.summary !== 'object' || Array.isArray(obj.summary)) return false;
  if (typeof obj.fetchedAt !== 'string') return false;
  return true;
}

export function hasAnySectorValuation(snapshot: SectorValuationSnapshot | null | undefined): boolean {
  return Boolean(
    snapshot?.byTicker &&
      typeof snapshot.byTicker === 'object' &&
      !Array.isArray(snapshot.byTicker) &&
      Object.keys(snapshot.byTicker).length > 0,
  );
}

export function isCompleteValuationSnapshot(
  snapshot: SectorValuationSnapshot,
  tickers: readonly string[],
): boolean {
  if (!snapshot?.byTicker || !Array.isArray(tickers) || tickers.length === 0) return false;
  return tickers.every((ticker) => {
    const entry = Object.prototype.hasOwnProperty.call(snapshot.byTicker, ticker)
      ? snapshot.byTicker[ticker]
      : undefined;
    return Boolean(entry && entry.forwardPe !== null && entry.trailingPe !== null);
  });
}

export function isValuationSnapshotFresh(
  snapshot: SectorValuationSnapshot,
  tickers: readonly string[],
  nowMs: number,
  ttlMs = SECTOR_VALUATION_CACHE_TTL_MS,
): boolean {
  if (!snapshot || typeof snapshot.fetchedAt !== 'string' || !Number.isFinite(nowMs)) {
    return false;
  }
  const safeTtlMs = Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : SECTOR_VALUATION_CACHE_TTL_MS;
  const cachedMs = Date.parse(snapshot.fetchedAt);
  const ageMs = nowMs - cachedMs;
  if (!Number.isFinite(ageMs) || ageMs < 0) return false;
  if (!hasAnySectorValuation(snapshot)) {
    return ageMs < Math.min(safeTtlMs, EMPTY_VALUATION_COOLDOWN_MS);
  }
  const effectiveTtl = isCompleteValuationSnapshot(snapshot, tickers)
    ? safeTtlMs
    : Math.min(safeTtlMs, PARTIAL_VALUATION_TTL_MS);
  return ageMs < effectiveTtl;
}

export async function readCachedSectorValuationRaw(
  db: DbClient,
): Promise<SectorValuationSnapshot | null> {
  try {
    const row = await db
      .prepare('SELECT payload_json, updated_at FROM market_pulse_cache WHERE id = ?')
      .bind(SECTOR_VALUATION_CACHE_ROW_ID)
      .first<{ payload_json: string; updated_at: string }>();
    if (!row?.payload_json) return null;
    const parsed = JSON.parse(row.payload_json) as unknown;
    if (!isValidSectorValuationSnapshot(parsed)) return null;
    return {
      ...parsed,
      fetchedAt: parsed.fetchedAt || row.updated_at,
      stale: false,
    };
  } catch {
    return null;
  }
}

export async function readCachedSectorValuation(
  db: DbClient,
): Promise<SectorValuationSnapshot | null> {
  const raw = await readCachedSectorValuationRaw(db);
  return hasAnySectorValuation(raw) ? raw : null;
}

export async function writeCachedSectorValuation(
  db: DbClient,
  snapshot: SectorValuationSnapshot,
): Promise<void> {
  const payloadJson = JSON.stringify({
    byTicker: snapshot.byTicker,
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
      .bind(SECTOR_VALUATION_CACHE_ROW_ID, payloadJson, snapshot.fetchedAt)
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
        .bind(SECTOR_VALUATION_CACHE_ROW_ID, payloadJson, snapshot.fetchedAt)
        .run();
    } catch {
      // Never break response when D1 write fails
    }
  }
}

export interface LoadSectorValuationOptions {
  fetchFn?: typeof fetch;
  nowMs?: number;
  ttlMs?: number;
  forceRefresh?: boolean;
  existingCache?: SectorValuationSnapshot | null;
  ctx?: ExecutionContext;
}

export async function loadSectorValuation(
  db: DbClient | null,
  tickers: readonly string[],
  options: LoadSectorValuationOptions = {},
): Promise<SectorValuationSnapshot | null> {
  if (!Array.isArray(tickers) || tickers.length === 0) return null;
  const fetchFn = options.fetchFn ?? fetch;
  const nowMs =
    options.nowMs !== undefined && Number.isFinite(options.nowMs) && Math.abs(options.nowMs) <= 8.64e15
      ? options.nowMs
      : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMs =
    options.ttlMs !== undefined && Number.isFinite(options.ttlMs) && options.ttlMs > 0
      ? options.ttlMs
      : SECTOR_VALUATION_CACHE_TTL_MS;

  const cached =
    options.existingCache !== undefined
      ? options.existingCache
      : db
        ? await readCachedSectorValuationRaw(db)
        : null;

  if (cached && !options.forceRefresh && isValuationSnapshotFresh(cached, tickers, nowMs, ttlMs)) {
    return hasAnySectorValuation(cached) ? { ...cached, stale: false } : null;
  }

  const [ssgaResult, yahooResult] = await Promise.allSettled([
    fetchSsgaForwardPeAll(tickers, fetchFn),
    fetchYahooTrailingPeBatch(tickers, fetchFn),
  ]);

  const liveForward = ssgaResult.status === 'fulfilled' ? ssgaResult.value : {};
  const liveTrailing = yahooResult.status === 'fulfilled' ? yahooResult.value : {};

  let freshForwardCount = 0;
  let freshTrailingCount = 0;
  const mergedByTicker: Record<string, SectorValuationItem> = {};

  for (const ticker of tickers) {
    const prev =
      cached && Object.prototype.hasOwnProperty.call(cached.byTicker, ticker)
        ? cached.byTicker[ticker]
        : undefined;
    const ssga = Object.prototype.hasOwnProperty.call(liveForward, ticker)
      ? liveForward[ticker]
      : undefined;
    const yahooPe = Object.prototype.hasOwnProperty.call(liveTrailing, ticker)
      ? liveTrailing[ticker]
      : undefined;

    const forwardPe = ssga?.forwardPe ?? prev?.forwardPe ?? null;
    const trailingPe = yahooPe ?? prev?.trailingPe ?? null;
    const asOfDate = ssga?.asOfDate ?? prev?.asOfDate;
    const asOfDisplay = ssga?.asOfDisplay ?? prev?.asOfDisplay;

    if (ssga?.forwardPe !== undefined && ssga.forwardPe !== null) freshForwardCount += 1;
    if (yahooPe !== undefined) freshTrailingCount += 1;

    if (forwardPe !== null || trailingPe !== null) {
      mergedByTicker[ticker] = {
        ticker,
        forwardPe,
        forwardPeDisplay: formatPeDisplay(forwardPe),
        trailingPe,
        trailingPeDisplay: formatPeDisplay(trailingPe),
        ...(asOfDate ? { asOfDate, asOfDisplay } : {}),
      };
    }
  }

  if (freshForwardCount > 0 || freshTrailingCount > 0) {
    const isStale = freshForwardCount < tickers.length || freshTrailingCount < tickers.length;
    const snapshot = finalizeSectorValuationSnapshot(tickers, mergedByTicker, nowIso, isStale);
    if (db) {
      const writePromise = writeCachedSectorValuation(db, snapshot);
      if (options.ctx && typeof options.ctx.waitUntil === 'function') {
        options.ctx.waitUntil(writePromise);
      } else {
        await writePromise;
      }
    }
    return snapshot;
  }

  if (cached && hasAnySectorValuation(cached)) {
    return { ...cached, stale: true };
  }

  // Record a short-lived empty cooldown snapshot in D1 so repeated requests do not hammer failing upstreams
  const emptyCooldown = finalizeSectorValuationSnapshot(tickers, {}, nowIso, true);
  if (db) {
    const writePromise = writeCachedSectorValuation(db, emptyCooldown);
    if (options.ctx && typeof options.ctx.waitUntil === 'function') {
      options.ctx.waitUntil(writePromise);
    } else {
      await writePromise;
    }
  }

  return null;
}
