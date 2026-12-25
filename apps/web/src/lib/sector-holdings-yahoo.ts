import { readResponseJsonBounded } from './bounded-fetch.js';
import {
  formatDollarVolume,
  formatReturn,
  formatTradingDateRange,
  formatUsTradingDate,
  round2,
} from './sector-flow-shared.js';
import {
  formatHoldingPeDisplay,
  formatHoldingPrice,
  sanitizeHoldingPe,
} from './sector-holdings-catalog.js';
import {
  formatMarketCapUsd,
  type SectorHoldingItem,
  type SectorHoldingSpec,
  type SectorHoldingValuation,
} from './sector-holdings-shared.js';
import {
  extractYahooDailySeries,
  fetchYahooChartJsonWithFallback,
  fetchYahooCookieAndCrumb,
  MAX_VALID_UNIX_SECONDS,
  toFiniteNumber,
  YAHOO_BROWSER_USER_AGENT,
  YAHOO_QUOTE_HOSTS,
  type YahooDailyBar,
} from './yahoo-session.js';

const FETCH_TIMEOUT_MS = 5_000;
const MAX_HOLDING_CHART_BYTES = 1024 * 1024;
const MAX_YAHOO_QUOTE_BYTES = 512 * 1024;

export interface YahooHoldingQuoteMeta {
  ticker: string;
  price: number | null;
  changePct1d: number | null;
  volume: number | null;
  marketTime: number | null;
  marketCap: number | null;
  trailingPe: number | null;
  forwardPe: number | null;
}

function toPositiveFiniteOrNull(raw: unknown): number | null {
  const n = toFiniteNumber(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function toNonNegativeFiniteOrZero(raw: unknown): number {
  const n = toFiniteNumber(raw);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function toValidUnixSecondsOrNull(raw: unknown): number | null {
  const n = toFiniteNumber(raw);
  return Number.isFinite(n) && n > 0 && n <= MAX_VALID_UNIX_SECONDS ? n : null;
}

export function buildValuationData(
  trailingPe: number | null,
  forwardPe: number | null,
): SectorHoldingValuation | undefined {
  const cleanTrailingPe = sanitizeHoldingPe(trailingPe);
  const cleanForwardPe = sanitizeHoldingPe(forwardPe);
  if (cleanTrailingPe === null && cleanForwardPe === null) return undefined;
  return {
    trailingPe: cleanTrailingPe,
    trailingPeDisplay: formatHoldingPeDisplay(cleanTrailingPe),
    forwardPe: cleanForwardPe,
    forwardPeDisplay: formatHoldingPeDisplay(cleanForwardPe),
  };
}

export function parseYahooHoldingQuoteBatch(
  payload: unknown,
  specs: readonly SectorHoldingSpec[],
): Record<string, YahooHoldingQuoteMeta> {
  const resultList = (
    payload as {
      quoteResponse?: {
        result?: Array<{
          symbol?: unknown;
          regularMarketPrice?: unknown;
          regularMarketChangePercent?: unknown;
          regularMarketVolume?: unknown;
          regularMarketTime?: unknown;
          marketCap?: unknown;
          trailingPE?: unknown;
          forwardPE?: unknown;
        }>;
      };
    }
  )?.quoteResponse?.result;

  if (!Array.isArray(resultList) || !Array.isArray(specs) || specs.length === 0) return {};

  const yahooToCanonical = new Map<string, string>();
  for (const spec of specs) {
    if (!spec || typeof spec.yahooSymbol !== 'string' || typeof spec.ticker !== 'string') continue;
    yahooToCanonical.set(spec.yahooSymbol.toUpperCase(), spec.ticker);
    yahooToCanonical.set(spec.ticker.toUpperCase(), spec.ticker);
  }

  const out: Record<string, YahooHoldingQuoteMeta> = {};
  for (const row of resultList) {
    if (!row || typeof row.symbol !== 'string') continue;
    const rawSym = row.symbol.trim().toUpperCase();
    const canonical = yahooToCanonical.get(rawSym);
    const upperCanonical = canonical?.toUpperCase();
    if (
      !canonical ||
      !upperCanonical ||
      upperCanonical === '__PROTO__' ||
      upperCanonical === 'CONSTRUCTOR' ||
      upperCanonical === 'PROTOTYPE'
    ) {
      continue;
    }

    const changePctRaw = toFiniteNumber(row.regularMarketChangePercent);
    const marketCapRaw = toPositiveFiniteOrNull(row.marketCap);

    out[canonical] = {
      ticker: canonical,
      price: toPositiveFiniteOrNull(row.regularMarketPrice),
      changePct1d: Number.isFinite(changePctRaw) ? round2(changePctRaw) : null,
      volume: toPositiveFiniteOrNull(row.regularMarketVolume),
      marketTime: toValidUnixSecondsOrNull(row.regularMarketTime),
      marketCap: marketCapRaw !== null ? Math.round(marketCapRaw) : null,
      trailingPe: sanitizeHoldingPe(row.trailingPE),
      forwardPe: sanitizeHoldingPe(row.forwardPE),
    };
  }
  return out;
}

export async function fetchYahooHoldingQuoteBatch(
  specs: readonly SectorHoldingSpec[],
  fetchFn: typeof fetch,
): Promise<Record<string, YahooHoldingQuoteMeta>> {
  if (!Array.isArray(specs) || specs.length === 0) return {};

  const session = await fetchYahooCookieAndCrumb(fetchFn, FETCH_TIMEOUT_MS);
  if (!session) return {};

  const symbolsParam = encodeURIComponent(specs.map((s) => s.yahooSymbol).join(','));
  const crumbParam = encodeURIComponent(session.crumb);

  for (const host of YAHOO_QUOTE_HOSTS) {
    try {
      const quoteRes = await fetchFn(
        `${host}/v7/finance/quote?symbols=${symbolsParam}&crumb=${crumbParam}`,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': YAHOO_BROWSER_USER_AGENT,
            Cookie: session.cookie,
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
      const parsed = parseYahooHoldingQuoteBatch(json, specs);
      if (Object.keys(parsed).length > 0) return parsed;
    } catch {
      // Try mirror host
    }
  }

  return {};
}

export function parseYahooHoldingChart(
  spec: SectorHoldingSpec,
  payload: unknown,
  quoteMeta: YahooHoldingQuoteMeta | undefined,
  fallbackIso: string,
  cachedFallback?: SectorHoldingItem,
): SectorHoldingItem | null {
  if (!spec) return null;
  const series = extractYahooDailySeries(payload);
  if (!series) return null;

  const { meta, rawMarketPrice, bars } = series;

  const latestBar = bars[bars.length - 1]!;
  const barDate = formatUsTradingDate(latestBar.t);
  const quotePrice = toPositiveFiniteOrNull(quoteMeta?.price);
  const quoteMarketTime = toValidUnixSecondsOrNull(quoteMeta?.marketTime);
  const quoteChangePct1d = toFiniteNumber(quoteMeta?.changePct1d);
  const quoteDate = quoteMarketTime ? formatUsTradingDate(quoteMarketTime) : '';
  const quoteAheadOfChart = Boolean(quoteDate && barDate && quoteDate > barDate && quotePrice !== null);
  const quoteBehindChart = Boolean(quoteDate && barDate && quoteDate < barDate);

  const chartLatestPrice =
    Number.isFinite(rawMarketPrice) && rawMarketPrice > 0 ? rawMarketPrice : latestBar.close;
  const latestPrice = quoteBehindChart ? chartLatestPrice : (quotePrice ?? chartLatestPrice);

  const chartMarketTime = toValidUnixSecondsOrNull(meta?.regularMarketTime);
  const resolvedMarketTime = quoteBehindChart ? chartMarketTime : (quoteMarketTime ?? chartMarketTime);
  const asOf =
    resolvedMarketTime !== null ? new Date(resolvedMarketTime * 1000).toISOString() : fallbackIso;

  const n = bars.length;
  const prev1Close = quoteAheadOfChart ? bars[n - 1]!.close : bars[n - 2]!.close;
  const prev5Close = bars[Math.max(0, n - (quoteAheadOfChart ? 5 : 6))]!.close;
  const prev20Close = bars[Math.max(0, n - (quoteAheadOfChart ? 20 : 21))]!.close;

  const sumDollarVol = (slice: YahooDailyBar[], replaceLastPrice: boolean) =>
    slice.reduce((acc, b, idx) => {
      const price = replaceLastPrice && idx === slice.length - 1 ? latestPrice : b.close;
      return acc + price * b.vol;
    }, 0);

  const slice1w = bars.slice(Math.max(0, n - (quoteAheadOfChart ? 4 : 5)));
  const slice1m = bars.slice(Math.max(0, n - (quoteAheadOfChart ? 19 : 20)));
  const liveDayVol = quoteAheadOfChart ? toNonNegativeFiniteOrZero(quoteMeta?.volume) : latestBar.vol;
  const dv1d = latestPrice * liveDayVol;
  const dv1w = quoteAheadOfChart ? sumDollarVol(slice1w, false) + dv1d : sumDollarVol(slice1w, true);
  const dv1m = quoteAheadOfChart ? sumDollarVol(slice1m, false) + dv1d : sumDollarVol(slice1m, true);
  if (!Number.isFinite(dv1d) || !Number.isFinite(dv1w) || !Number.isFinite(dv1m)) {
    return null;
  }

  const endDate = quoteAheadOfChart ? quoteDate : barDate;
  const start1wDate = formatUsTradingDate(slice1w[0]!.t);
  const start1mDate = formatUsTradingDate(slice1m[0]!.t);

  const ret1d =
    quoteAheadOfChart && Number.isFinite(quoteChangePct1d)
      ? formatReturn(quoteChangePct1d)
      : formatReturn(((latestPrice - prev1Close) / prev1Close) * 100);
  const ret1w = formatReturn(((latestPrice - prev5Close) / prev5Close) * 100);
  const ret1m = formatReturn(((latestPrice - prev20Close) / prev20Close) * 100);

  const quoteMarketCap = toPositiveFiniteOrNull(quoteMeta?.marketCap);
  const fallbackMarketCap = toPositiveFiniteOrNull(cachedFallback?.marketCap);
  const marketCap =
    quoteMarketCap !== null
      ? Math.round(quoteMarketCap)
      : fallbackMarketCap !== null
        ? Math.round(fallbackMarketCap)
        : null;
  const trailingPe =
    sanitizeHoldingPe(quoteMeta?.trailingPe) ??
    sanitizeHoldingPe(cachedFallback?.valuation?.trailingPe) ??
    null;
  const forwardPe =
    sanitizeHoldingPe(quoteMeta?.forwardPe) ??
    sanitizeHoldingPe(cachedFallback?.valuation?.forwardPe) ??
    null;
  const valuation = buildValuationData(trailingPe, forwardPe);

  return {
    ticker: spec.ticker,
    label: spec.label,
    shortLabel: spec.shortLabel,
    nameEn: spec.nameEn,
    tvSymbol: spec.tvSymbol,
    price: round2(latestPrice),
    priceDisplay: formatHoldingPrice(latestPrice),
    asOf,
    marketCap,
    marketCapDisplay: formatMarketCapUsd(marketCap),
    marketCapSharePct: 0,
    periods: {
      '1d': {
        ...ret1d,
        dollarVolume: Math.round(dv1d),
        dollarVolumeDisplay: formatDollarVolume(dv1d),
        startDate: endDate,
        endDate,
        dateRangeDisplay: formatTradingDateRange(endDate, endDate),
      },
      '1w': {
        ...ret1w,
        dollarVolume: Math.round(dv1w),
        dollarVolumeDisplay: formatDollarVolume(dv1w),
        startDate: start1wDate,
        endDate,
        dateRangeDisplay: formatTradingDateRange(start1wDate, endDate),
      },
      '1m': {
        ...ret1m,
        dollarVolume: Math.round(dv1m),
        dollarVolumeDisplay: formatDollarVolume(dv1m),
        startDate: start1mDate,
        endDate,
        dateRangeDisplay: formatTradingDateRange(start1mDate, endDate),
      },
    },
    ...(valuation ? { valuation } : {}),
  };
}

export async function fetchYahooHoldingChartJson(
  spec: SectorHoldingSpec,
  fetchFn: typeof fetch,
): Promise<unknown | null> {
  return fetchYahooChartJsonWithFallback(spec.yahooSymbol, '3mo', {
    fetchFn,
    timeoutMs: FETCH_TIMEOUT_MS,
    maxBytes: MAX_HOLDING_CHART_BYTES,
    parse: (json) => (extractYahooDailySeries(json) !== null ? json : null),
  });
}

export function isQuoteOnlyHoldingItem(item: SectorHoldingItem): boolean {
  const w = item.periods?.['1w'];
  const m = item.periods?.['1m'];
  const hasMultiDay1w = Boolean(w?.startDate && w?.endDate && w.startDate !== w.endDate);
  const hasMultiDay1m = Boolean(m?.startDate && m?.endDate && m.startDate !== m.endDate);
  return !hasMultiDay1w && !hasMultiDay1m;
}

export function buildQuoteOnlyHoldingItem(
  spec: SectorHoldingSpec,
  quoteMeta: YahooHoldingQuoteMeta,
  nowIso: string,
  fallback?: SectorHoldingItem,
): SectorHoldingItem | null {
  if (!spec || !quoteMeta) return null;
  const price = toPositiveFiniteOrNull(quoteMeta.price);
  if (price === null) return null;

  const ret1d = formatReturn(
    quoteMeta.changePct1d !== null && Number.isFinite(quoteMeta.changePct1d)
      ? quoteMeta.changePct1d
      : 0,
  );
  const safeVol = toNonNegativeFiniteOrZero(quoteMeta.volume);
  const rawDv1d = price * safeVol;
  const dv1d = Number.isFinite(rawDv1d) && rawDv1d >= 0 ? rawDv1d : 0;

  const quoteMarketCap = toPositiveFiniteOrNull(quoteMeta.marketCap);
  const fallbackMarketCap = toPositiveFiniteOrNull(fallback?.marketCap);
  const marketCap =
    quoteMarketCap !== null
      ? Math.round(quoteMarketCap)
      : fallbackMarketCap !== null
        ? Math.round(fallbackMarketCap)
        : null;
  const trailingPe =
    sanitizeHoldingPe(quoteMeta.trailingPe) ??
    sanitizeHoldingPe(fallback?.valuation?.trailingPe) ??
    null;
  const forwardPe =
    sanitizeHoldingPe(quoteMeta.forwardPe) ??
    sanitizeHoldingPe(fallback?.valuation?.forwardPe) ??
    null;
  const val = buildValuationData(trailingPe, forwardPe);

  const validMarketTime = toValidUnixSecondsOrNull(quoteMeta.marketTime);
  const asOf =
    validMarketTime !== null ? new Date(validMarketTime * 1000).toISOString() : nowIso;
  const endDate = validMarketTime !== null ? formatUsTradingDate(validMarketTime) : '';
  const periodBase = {
    ...ret1d,
    dollarVolume: Math.round(dv1d),
    dollarVolumeDisplay: formatDollarVolume(dv1d),
    ...(endDate
      ? {
          startDate: endDate,
          endDate,
          dateRangeDisplay: formatTradingDateRange(endDate, endDate),
        }
      : {}),
  };
  return {
    ticker: spec.ticker,
    label: spec.label,
    shortLabel: spec.shortLabel,
    nameEn: spec.nameEn,
    tvSymbol: spec.tvSymbol,
    price: round2(price),
    priceDisplay: formatHoldingPrice(price),
    asOf,
    marketCap,
    marketCapDisplay: formatMarketCapUsd(marketCap),
    marketCapSharePct: 0,
    periods: {
      '1d': { ...periodBase },
      '1w': { ...periodBase },
      '1m': { ...periodBase },
    },
    ...(val ? { valuation: val } : {}),
  };
}
