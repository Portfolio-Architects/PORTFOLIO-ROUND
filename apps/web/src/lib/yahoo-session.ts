import { readResponseJsonBounded, readResponseTextBounded } from './bounded-fetch.js';
import { formatUsTradingDate } from './sector-flow-shared.js';

export const YAHOO_BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export const YAHOO_DESK_USER_AGENT =
  'Mozilla/5.0 (compatible; RoundEditorialDesk/1.0; +https://roundfolio.net)';

export const YAHOO_QUOTE_HOSTS = [
  'https://query2.finance.yahoo.com',
  'https://query1.finance.yahoo.com',
] as const;

export const YAHOO_CHART_HOSTS = [
  'https://query1.finance.yahoo.com',
  'https://query2.finance.yahoo.com',
] as const;

export const MAX_VALID_UNIX_SECONDS = 4_102_444_800; // 2100-01-01T00:00:00Z
const MAX_YAHOO_CRUMB_BYTES = 4 * 1024;

export interface YahooCookieCrumbSession {
  cookie: string;
  crumb: string;
}

export interface YahooDailyBar {
  t: number;
  date: string;
  close: number;
  vol: number;
}

export interface ExtractedYahooDailySeries {
  meta?: {
    regularMarketPrice?: unknown;
    regularMarketVolume?: unknown;
    regularMarketTime?: unknown;
  };
  rawMarketPrice: number;
  bars: YahooDailyBar[];
}

export function toFiniteNumber(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : Number.NaN;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return Number.NaN;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : Number.NaN;
  }
  return Number.NaN;
}

export function extractYahooDailySeries(
  payload: unknown,
  options: { requirePositiveVolume?: boolean } = {},
): ExtractedYahooDailySeries | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const chart = (
    payload as {
      chart?: {
        error?: unknown;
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
  ).chart;

  if (!chart || chart.error) return null;
  const result = Array.isArray(chart.result) ? chart.result[0] : undefined;
  if (!result) return null;

  const meta = result.meta;
  const timestamps = Array.isArray(result.timestamp) ? result.timestamp : [];
  const quote = Array.isArray(result.indicators?.quote) ? result.indicators.quote[0] : undefined;
  const closes = Array.isArray(quote?.close) ? quote.close : [];
  const volumes = Array.isArray(quote?.volume) ? quote.volume : [];
  const rawMarketPrice = toFiniteNumber(meta?.regularMarketPrice);
  const rawMarketVolume = toFiniteNumber(meta?.regularMarketVolume);

  let lastValidTsIdx = -1;
  for (let i = timestamps.length - 1; i >= 0; i -= 1) {
    const t = toFiniteNumber(timestamps[i]);
    if (Number.isFinite(t) && t > 0 && t <= MAX_VALID_UNIX_SECONDS) {
      lastValidTsIdx = i;
      break;
    }
  }

  const requirePosVol = Boolean(options.requirePositiveVolume);
  const deduped = new Map<string, YahooDailyBar>();
  for (let i = 0; i < timestamps.length; i += 1) {
    const t = toFiniteNumber(timestamps[i]);
    if (!Number.isFinite(t) || t <= 0 || t > MAX_VALID_UNIX_SECONDS) continue;

    const isLatestSlot = i === lastValidTsIdx;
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
    if (!Number.isFinite(close) || close <= 0) continue;
    if (requirePosVol && (!Number.isFinite(vol) || vol <= 0)) continue;

    const safeVol = Number.isFinite(vol) && vol >= 0 ? vol : 0;
    const date = formatUsTradingDate(t);
    if (date) {
      deduped.set(date, { t, date, close, vol: safeVol });
    }
  }

  const bars = Array.from(deduped.values()).sort((a, b) => a.date.localeCompare(b.date));
  if (bars.length < 2) return null;
  return { meta, rawMarketPrice, bars };
}

export async function fetchYahooChartJsonWithFallback<T>(
  symbol: string,
  range: string,
  options: {
    fetchFn: typeof fetch;
    timeoutMs: number;
    maxBytes: number;
    parse: (json: unknown) => T | null;
    interval?: '1d' | '1wk';
  },
): Promise<T | null> {
  // Destructure fetchFn so Cloudflare Workers' global fetch never sees `this === options` (Illegal invocation)
  const { fetchFn, timeoutMs, maxBytes, parse, interval = '1d' } = options;
  const encoded = encodeURIComponent(symbol);
  for (const host of YAHOO_CHART_HOSTS) {
    try {
      const res = await fetchFn(
        `${host}/v8/finance/chart/${encoded}?interval=${interval}&range=${range}`,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': YAHOO_DESK_USER_AGENT,
          },
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        continue;
      }
      const json = await readResponseJsonBounded(res, maxBytes);
      if (json === null) continue;
      const parsed = parse(json);
      if (parsed !== null) return parsed;
    } catch {
      // Fall through to mirror host
    }
  }
  return null;
}

export function extractCookiePair(headers: Headers): string | null {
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

export async function fetchYahooCookieAndCrumb(
  fetchFn: typeof fetch,
  timeoutMs: number,
): Promise<YahooCookieCrumbSession | null> {
  let cookie: string | null;
  try {
    const cookieRes = await fetchFn('https://fc.yahoo.com', {
      headers: { 'User-Agent': YAHOO_BROWSER_USER_AGENT },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    cookie = extractCookiePair(cookieRes.headers);
    await cookieRes.body?.cancel().catch(() => {});
  } catch {
    return null;
  }

  if (!cookie) return null;

  for (const host of YAHOO_QUOTE_HOSTS) {
    try {
      const crumbRes = await fetchFn(`${host}/v1/test/getcrumb`, {
        headers: {
          'User-Agent': YAHOO_BROWSER_USER_AGENT,
          Cookie: cookie,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!crumbRes.ok) {
        await crumbRes.body?.cancel().catch(() => {});
        continue;
      }
      const rawText = await readResponseTextBounded(crumbRes, MAX_YAHOO_CRUMB_BYTES);
      const text = rawText ? rawText.trim() : '';
      if (text && !text.startsWith('{') && !text.startsWith('<') && !/[\p{Cc}\s]/u.test(text)) {
        return { cookie, crumb: text };
      }
    } catch {
      // Try mirror host
    }
  }

  return null;
}
