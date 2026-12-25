import { writeMarketPulseCacheRow, type DbClient } from './db.js';
import {
  finalizeSectorHoldingsSnapshot,
  getSectorHoldingSpecs,
  sanitizeHoldingPe,
} from './sector-holdings-catalog.js';
import {
  formatMarketCapUsd,
  normalizeSectorTicker,
  type SectorHoldingItem,
  type SectorHoldingSpec,
  type SectorHoldingsSnapshot,
  type SectorHoldingValuation,
} from './sector-holdings-shared.js';
import {
  buildQuoteOnlyHoldingItem,
  buildValuationData,
  fetchYahooHoldingChartJson,
  fetchYahooHoldingQuoteBatch,
  isQuoteOnlyHoldingItem,
  parseYahooHoldingChart,
  parseYahooHoldingQuoteBatch,
  type YahooHoldingQuoteMeta,
} from './sector-holdings-yahoo.js';

export {
  finalizeSectorHoldingsSnapshot,
  getSectorHoldingSpecs,
  normalizeSectorTicker,
  type SectorHoldingItem,
  type SectorHoldingSpec,
  type SectorHoldingsSnapshot,
  type SectorHoldingValuation,
};

export {
  fetchYahooHoldingQuoteBatch,
  parseYahooHoldingChart,
  parseYahooHoldingQuoteBatch,
  type YahooHoldingQuoteMeta,
};

export const SECTOR_HOLDINGS_CACHE_TTL_MS = 5 * 60 * 1000;
export const SECTOR_HOLDINGS_STALE_SERVE_MAX_MS = 60 * 60 * 1000;
const PARTIAL_CACHE_TTL_MS = 60 * 1000;
const CACHE_KEY_PREFIX = 'sector_holdings_v1:';

const inflightSectorLoads = new Map<string, Promise<SectorHoldingsSnapshot>>();

function buildCacheRowId(sectorTicker: string): string {
  return `${CACHE_KEY_PREFIX}${sectorTicker}`;
}

function isValidDirection(value: unknown): boolean {
  return value === 'up' || value === 'down' || value === 'flat';
}

export function isValidSectorHoldingsSnapshot(value: unknown): value is SectorHoldingsSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  if (
    typeof obj.sectorTicker !== 'string' ||
    !normalizeSectorTicker(obj.sectorTicker) ||
    !Array.isArray(obj.items) ||
    typeof obj.fetchedAt !== 'string' ||
    !obj.summary ||
    typeof obj.summary !== 'object' ||
    Array.isArray(obj.summary) ||
    !obj.valuationSummary ||
    typeof obj.valuationSummary !== 'object' ||
    Array.isArray(obj.valuationSummary)
  ) {
    return false;
  }

  const summary = obj.summary as Record<string, unknown>;
  for (const p of ['1d', '1w', '1m'] as const) {
    const ps = summary[p] as Record<string, unknown> | undefined;
    if (
      !ps ||
      typeof ps !== 'object' ||
      Array.isArray(ps) ||
      typeof ps.avgReturnPct !== 'number' ||
      !Number.isFinite(ps.avgReturnPct) ||
      typeof ps.avgReturnDisplay !== 'string' ||
      !isValidDirection(ps.direction) ||
      typeof ps.upCount !== 'number' ||
      !Number.isFinite(ps.upCount) ||
      ps.upCount < 0 ||
      typeof ps.downCount !== 'number' ||
      !Number.isFinite(ps.downCount) ||
      ps.downCount < 0 ||
      typeof ps.flatCount !== 'number' ||
      !Number.isFinite(ps.flatCount) ||
      ps.flatCount < 0
    ) {
      return false;
    }
  }

  const valSummary = obj.valuationSummary as Record<string, unknown>;
  if (
    typeof valSummary.belowAvgCount !== 'number' ||
    !Number.isFinite(valSummary.belowAvgCount) ||
    valSummary.belowAvgCount < 0 ||
    typeof valSummary.aboveAvgCount !== 'number' ||
    !Number.isFinite(valSummary.aboveAvgCount) ||
    valSummary.aboveAvgCount < 0
  ) {
    return false;
  }

  return obj.items.every((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const i = item as SectorHoldingItem;
    if (
      typeof i.ticker !== 'string' ||
      typeof i.label !== 'string' ||
      typeof i.shortLabel !== 'string' ||
      typeof i.nameEn !== 'string' ||
      typeof i.tvSymbol !== 'string' ||
      typeof i.priceDisplay !== 'string' ||
      !Number.isFinite(i.price) ||
      i.price <= 0 ||
      (i.marketCap !== null && (!Number.isFinite(i.marketCap) || i.marketCap <= 0)) ||
      !Number.isFinite(i.marketCapSharePct) ||
      i.marketCapSharePct < 0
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
          isValidDirection(m.direction) &&
          typeof m.returnDisplay === 'string' &&
          typeof m.dollarVolumeDisplay === 'string',
      );
    });
  });
}

export async function readCachedSectorHoldings(
  db: DbClient,
  sectorTickerRaw: string,
): Promise<SectorHoldingsSnapshot | null> {
  const sectorTicker = normalizeSectorTicker(sectorTickerRaw);
  if (!sectorTicker) return null;
  try {
    const row = await db
      .prepare('SELECT payload_json, updated_at FROM market_pulse_cache WHERE id = ?')
      .bind(buildCacheRowId(sectorTicker))
      .first<{ payload_json: string; updated_at: string }>();
    if (!row?.payload_json) return null;
    const parsed = JSON.parse(row.payload_json) as unknown;
    if (!isValidSectorHoldingsSnapshot(parsed)) return null;
    if (normalizeSectorTicker(parsed.sectorTicker) !== sectorTicker) return null;
    const hasQuoteOnlyItem = parsed.items.some(isQuoteOnlyHoldingItem);
    const fetchedAt =
      parsed.fetchedAt && Number.isFinite(Date.parse(parsed.fetchedAt))
        ? parsed.fetchedAt
        : row.updated_at;
    return {
      ...parsed,
      fetchedAt,
      stale: parsed.stale !== false || hasQuoteOnlyItem,
    };
  } catch {
    return null;
  }
}

async function writeCachedSectorHoldings(
  db: DbClient,
  sectorTicker: string,
  snapshot: SectorHoldingsSnapshot,
): Promise<void> {
  const payloadJson = JSON.stringify({ ...snapshot, stale: Boolean(snapshot.stale) });
  await writeMarketPulseCacheRow(db, buildCacheRowId(sectorTicker), payloadJson, snapshot.fetchedAt);
}

export interface LoadSectorHoldingsOptions {
  fetchFn?: typeof fetch;
  nowMs?: number;
  ttlMs?: number;
  forceRefresh?: boolean;
  ctx?: ExecutionContext;
}

export async function loadSectorHoldings(
  db: DbClient | null,
  sectorTickerRaw: string,
  options: LoadSectorHoldingsOptions = {},
): Promise<SectorHoldingsSnapshot | null> {
  const sectorTicker = normalizeSectorTicker(sectorTickerRaw);
  if (!sectorTicker) return null;
  const specs = getSectorHoldingSpecs(sectorTicker);
  if (specs.length === 0) return null;

  const fetchFn = options.fetchFn ?? fetch;
  const nowMs =
    options.nowMs !== undefined && Number.isFinite(options.nowMs) && Math.abs(options.nowMs) <= 8.64e15
      ? options.nowMs
      : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMs =
    options.ttlMs !== undefined && Number.isFinite(options.ttlMs) && options.ttlMs > 0
      ? options.ttlMs
      : SECTOR_HOLDINGS_CACHE_TTL_MS;

  const cached = db ? await readCachedSectorHoldings(db, sectorTicker) : null;
  const cachedAgeMs =
    cached && Number.isFinite(Date.parse(cached.fetchedAt))
      ? nowMs - Date.parse(cached.fetchedAt)
      : Number.POSITIVE_INFINITY;

  const specTickers = new Set(specs.map((s) => s.ticker));
  const hasCompleteCache = Boolean(
    cached &&
      !cached.stale &&
      cached.items.length === specs.length &&
      new Set(cached.items.map((i) => i.ticker)).size === specs.length &&
      cached.items.every((i) => specTickers.has(i.ticker)) &&
      cached.items.some((i) => i.marketCap !== null || i.valuation !== undefined),
  );
  const effectiveTtlMs = hasCompleteCache ? ttlMs : Math.min(ttlMs, PARTIAL_CACHE_TTL_MS);
  if (
    cached &&
    cached.items.length > 0 &&
    !options.forceRefresh &&
    cachedAgeMs >= 0 &&
    cachedAgeMs < effectiveTtlMs
  ) {
    return { ...cached, stale: !hasCompleteCache };
  }

  const refreshLiveHoldings = async (awaitDbWrite: boolean): Promise<SectorHoldingsSnapshot> => {
    const cachedByTicker = new Map<string, SectorHoldingItem>(
      (cached?.items ?? []).map((item) => [item.ticker, item]),
    );

    // Fetch v7 quote batch (marketCap + TTM/FWD PER) in parallel with per-stock v8 charts (1d/5d/20d returns)
    const quotePromise = fetchYahooHoldingQuoteBatch(specs, fetchFn).catch(
      (): Record<string, YahooHoldingQuoteMeta> => ({}),
    );
    const chartJsonPromise = Promise.all(
      specs.map(async (spec) => ({
        spec,
        json: await fetchYahooHoldingChartJson(spec, fetchFn),
      })),
    );

    const [quoteByTicker, chartResults] = await Promise.all([quotePromise, chartJsonPromise]);

    const items: SectorHoldingItem[] = [];
    let chartFreshCount = 0;
    let quoteFallbackCount = 0;
    let quoteEnrichedCount = 0;

    for (const { spec, json } of chartResults) {
      const quoteMeta = Object.prototype.hasOwnProperty.call(quoteByTicker, spec.ticker)
        ? quoteByTicker[spec.ticker]
        : undefined;
      const fallback = cachedByTicker.get(spec.ticker);

      const parsed =
        json !== null
          ? parseYahooHoldingChart(spec, json, quoteMeta, nowIso, fallback)
          : null;

      if (parsed) {
        items.push(parsed);
        chartFreshCount += 1;
        continue;
      }

      // Preserve chart-backed cached item (genuine 1w/1m history) and enrich with fresh marketCap/PER
      if (fallback && !isQuoteOnlyHoldingItem(fallback)) {
        const freshCap =
          typeof quoteMeta?.marketCap === 'number' &&
          Number.isFinite(quoteMeta.marketCap) &&
          quoteMeta.marketCap > 0
            ? Math.round(quoteMeta.marketCap)
            : null;
        const freshTrl = sanitizeHoldingPe(quoteMeta?.trailingPe ?? null);
        const freshFwd = sanitizeHoldingPe(quoteMeta?.forwardPe ?? null);
        const nextCap = freshCap ?? fallback.marketCap;
        const nextTrl = freshTrl ?? sanitizeHoldingPe(fallback.valuation?.trailingPe ?? null);
        const nextFwd = freshFwd ?? sanitizeHoldingPe(fallback.valuation?.forwardPe ?? null);
        const nextVal = buildValuationData(nextTrl, nextFwd);
        if (freshCap !== null || freshTrl !== null || freshFwd !== null) {
          quoteEnrichedCount += 1;
        }
        items.push({
          ...fallback,
          marketCap: nextCap,
          marketCapDisplay: formatMarketCapUsd(nextCap),
          ...(nextVal ? { valuation: nextVal } : {}),
        });
        continue;
      }

      // Quote-only degraded fallback when chart failed and no chart-backed D1 cache exists
      const quoteOnlyItem = quoteMeta
        ? buildQuoteOnlyHoldingItem(spec, quoteMeta, nowIso, fallback)
        : null;
      if (quoteOnlyItem) {
        items.push(quoteOnlyItem);
        quoteFallbackCount += 1;
        continue;
      }

      // Retain prior quote-only cached item if quote batch also failed for this ticker
      if (fallback) {
        items.push(fallback);
      }
    }

    if (chartFreshCount > 0 || quoteFallbackCount > 0 || quoteEnrichedCount > 0) {
      const hasAnyQuoteMeta = items.some(
        (item) => item.marketCap !== null || item.valuation !== undefined,
      );
      const isIncompleteOrFallback =
        chartFreshCount < specs.length || quoteFallbackCount > 0 || !hasAnyQuoteMeta;
      const snapshot = finalizeSectorHoldingsSnapshot(
        sectorTicker,
        items,
        nowIso,
        isIncompleteOrFallback,
      );
      if (db) {
        const writePromise = writeCachedSectorHoldings(db, sectorTicker, snapshot);
        if (!awaitDbWrite && options.ctx && typeof options.ctx.waitUntil === 'function') {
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

    return finalizeSectorHoldingsSnapshot(sectorTicker, [], nowIso, true);
  };

  const dedupeKey = fetchFn === fetch && !options.forceRefresh ? sectorTicker : null;
  const runDeduped = (awaitDbWrite: boolean): Promise<SectorHoldingsSnapshot> => {
    if (dedupeKey) {
      const existing = inflightSectorLoads.get(dedupeKey);
      if (existing) return existing;
    }
    const run = refreshLiveHoldings(awaitDbWrite);
    if (dedupeKey) {
      inflightSectorLoads.set(dedupeKey, run);
      const cleanup = () => {
        if (inflightSectorLoads.get(dedupeKey) === run) {
          inflightSectorLoads.delete(dedupeKey);
        }
      };
      void run.then(cleanup, cleanup);
    }
    return run;
  };

  // Serve warm D1 snapshot immediately while refreshing in background within 60m SWR window
  if (
    cached &&
    cached.items.length > 0 &&
    !options.forceRefresh &&
    cachedAgeMs >= 0 &&
    cachedAgeMs < SECTOR_HOLDINGS_STALE_SERVE_MAX_MS &&
    options.ctx &&
    typeof options.ctx.waitUntil === 'function'
  ) {
    options.ctx.waitUntil(runDeduped(true).catch(() => undefined));
    return { ...cached, stale: true };
  }

  return runDeduped(false);
}
