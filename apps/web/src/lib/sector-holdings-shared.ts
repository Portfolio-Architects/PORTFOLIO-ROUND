import type { SectorCode } from '@second-order/shared/client';
import type { SectorBubbleToneLevel } from './sector-bubble-layout.js';
import {
  formatDollarVolume,
  SECTOR_FLOW_SPECS,
  type SectorFlowDirection,
  type SectorFlowPeriod,
} from './sector-flow-shared.js';

export interface SectorHoldingSpec {
  ticker: string;
  yahooSymbol: string;
  tvSymbol: string;
  label: string;
  shortLabel: string;
  legendLabel?: string;
  nameEn: string;
  sectorTicker: string;
  sectorCode: SectorCode;
  /** Approximate reference market cap (USD billions) used solely for layout sizing while live quotes load. */
  approxMarketCapB: number;
}

export interface SectorHoldingPeriodMetrics {
  returnPct: number;
  returnDisplay: string;
  direction: SectorFlowDirection;
  dollarVolume: number;
  dollarVolumeDisplay: string;
  startDate?: string;
  endDate?: string;
  dateRangeDisplay?: string;
}

export interface SectorHoldingValuation {
  trailingPe: number | null;
  trailingPeDisplay: string | null;
  forwardPe: number | null;
  forwardPeDisplay: string | null;
}

export interface SectorHoldingItem {
  ticker: string;
  label: string;
  shortLabel: string;
  legendLabel?: string;
  nameEn: string;
  tvSymbol: string;
  price: number;
  priceDisplay: string;
  asOf: string;
  marketCap: number | null;
  marketCapDisplay: string | null;
  marketCapSharePct: number;
  periods: Record<SectorFlowPeriod, SectorHoldingPeriodMetrics>;
  valuation?: SectorHoldingValuation;
}

export interface SectorHoldingsPeriodSummary {
  avgReturnPct: number;
  avgReturnDisplay: string;
  direction: SectorFlowDirection;
  upCount: number;
  downCount: number;
  flatCount: number;
  topGainerTicker: string | null;
  topLoserTicker: string | null;
  startDate?: string;
  endDate?: string;
  dateRangeDisplay?: string;
}

export interface SectorHoldingsValuationSummary {
  avgTrailingPe: number | null;
  avgTrailingPeDisplay: string | null;
  avgForwardPe: number | null;
  avgForwardPeDisplay: string | null;
  lowestPeTicker: string | null;
  highestPeTicker: string | null;
  belowAvgCount: number;
  aboveAvgCount: number;
}

export interface SectorHoldingsSnapshot {
  sectorTicker: string;
  sectorLabel: string;
  sectorCode: SectorCode;
  items: SectorHoldingItem[];
  summary: Record<SectorFlowPeriod, SectorHoldingsPeriodSummary>;
  valuationSummary: SectorHoldingsValuationSummary;
  totalMarketCap: number;
  totalMarketCapDisplay: string;
  fetchedAt: string;
  stale: boolean;
}

export interface RankedSectorHoldingRow {
  ticker: string;
  label: string;
  shortLabel: string;
  legendLabel: string;
  nameEn: string;
  tvSymbol: string;
  sectorTicker: string;
  sectorCode: SectorCode;
  sortOrder: number;
  approxMarketCapB: number;
  item: SectorHoldingItem | null;
  metrics: SectorHoldingPeriodMetrics | null;
  valuation: SectorHoldingValuation | null;
  marketCap: number | null;
  marketCapSharePct: number;
}

const VALID_SECTOR_TICKER_SET = new Set<string>(SECTOR_FLOW_SPECS.map((s) => s.ticker));

export function normalizeSectorTicker(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  return VALID_SECTOR_TICKER_SET.has(upper) ? upper : null;
}

export function isValidSectorTicker(raw: unknown): boolean {
  return normalizeSectorTicker(raw) !== null;
}

export function formatMarketCapUsd(usd: number | null | undefined): string | null {
  if (typeof usd !== 'number' || !Number.isFinite(usd) || usd <= 0) return null;
  if (usd >= 1e13) return `$${(usd / 1e12).toFixed(1)}T`;
  if (usd >= 1e12) return `$${(usd / 1e12).toFixed(2)}T`;
  if (usd >= 1e11) {
    const b = Math.round(usd / 1e9);
    return b >= 1000 ? `$${(b / 1000).toFixed(2)}T` : `$${b}B`;
  }
  if (usd >= 1e10) return `$${(usd / 1e9).toFixed(1)}B`;
  if (usd >= 1e9) return `$${(usd / 1e9).toFixed(2)}B`;
  return formatDollarVolume(usd);
}

export function formatMarketCapKrw(
  usd: number | null | undefined,
  usdKrwRate: number | null | undefined,
): string | null {
  if (
    typeof usd !== 'number' ||
    !Number.isFinite(usd) ||
    usd <= 0 ||
    typeof usdKrwRate !== 'number' ||
    !Number.isFinite(usdKrwRate) ||
    usdKrwRate <= 0
  ) {
    return null;
  }
  const krw = usd * usdKrwRate;
  if (!Number.isFinite(krw) || krw <= 0) return null;
  if (krw >= 1e14) {
    return `${Math.round(krw / 1e12).toLocaleString('en-US')}조`;
  }
  if (krw >= 1e13) {
    const t = Number((krw / 1e12).toFixed(1));
    return t >= 100 ? `${Math.round(t).toLocaleString('en-US')}조` : `${t.toFixed(1)}조`;
  }
  if (krw >= 1e12) {
    const t = Number((krw / 1e12).toFixed(2));
    return t >= 10 ? `${t.toFixed(1)}조` : `${t.toFixed(2)}조`;
  }
  if (krw >= 1e8) {
    return `${Math.round(krw / 1e8).toLocaleString('en-US')}억`;
  }
  return `${Math.max(1, Math.round(krw / 1e4)).toLocaleString('en-US')}만`;
}

export function formatMarketCapDisplay(
  usd: number | null | undefined,
  usdKrwRate: number | null | undefined,
): string | null {
  return formatMarketCapKrw(usd, usdKrwRate) ?? formatMarketCapUsd(usd);
}

/**
 * Perceptually scaled market-cap weight (`cap^0.55`) so mega-cap leaders dominate visually
 * while smaller constituents inside the same sector remain spacious and readable.
 */
export function computeHoldingMarketCapWeight(
  marketCapUsd: number | null | undefined,
  approxMarketCapB: number,
): number {
  const liveValid = typeof marketCapUsd === 'number' && Number.isFinite(marketCapUsd) && marketCapUsd > 0;
  const fallbackUsd =
    Number.isFinite(approxMarketCapB) && approxMarketCapB > 0 ? approxMarketCapB * 1e9 : 50e9;
  const effectiveUsd = liveValid ? marketCapUsd : fallbackUsd;
  return Math.pow(effectiveUsd / 1e9, 0.55);
}

/**
 * Period-aware 7-step red/cobalt heatmap intensity for individual equities
 * (calibrated to higher single-stock volatility across 1d / 5d / 20d windows).
 */
export function resolveHoldingBubbleTone(
  returnPct: number,
  direction: SectorFlowDirection,
  period: SectorFlowPeriod = '1d',
): SectorBubbleToneLevel {
  if (direction === 'flat' || !Number.isFinite(returnPct) || Math.abs(returnPct) < 0.005) {
    return 'flat';
  }
  const abs = Math.abs(returnPct);
  const strongThreshold = period === '1d' ? 2.5 : period === '1w' ? 5.0 : 10.0;
  const midThreshold = period === '1d' ? 1.0 : period === '1w' ? 2.0 : 4.0;
  if (direction === 'up') {
    if (abs >= strongThreshold) return 'up3';
    if (abs >= midThreshold) return 'up2';
    return 'up1';
  }
  if (abs >= strongThreshold) return 'dn3';
  if (abs >= midThreshold) return 'dn2';
  return 'dn1';
}

export function formatBubbleHoldingLabel(
  spec: { label: string; shortLabel: string },
  r: number,
): string {
  if (!spec) return '';
  if (spec.shortLabel && spec.shortLabel !== spec.label) {
    if (r < 42 || (spec.label.length >= 7 && r < 52)) {
      return spec.shortLabel;
    }
  }
  return spec.label;
}

export function buildRankedHoldingRows(params: {
  sectorTicker: string;
  itemsByTicker: ReadonlyMap<string, SectorHoldingItem>;
  marketPeriod: SectorFlowPeriod;
  viewMode: 'flow' | 'per';
  specs?: readonly SectorHoldingSpec[];
}): RankedSectorHoldingRow[] {
  const { sectorTicker, itemsByTicker, marketPeriod, viewMode, specs } = params;
  const normalized = normalizeSectorTicker(sectorTicker);
  if (!normalized) return [];
  const sectorSpec = SECTOR_FLOW_SPECS.find((s) => s.ticker === normalized);
  const fallbackSectorCode: SectorCode = sectorSpec?.sectorCode ?? 'other';

  const rows: RankedSectorHoldingRow[] =
    specs && specs.length > 0
      ? specs.map((spec, idx) => {
          const item = itemsByTicker.get(spec.ticker) ?? null;
          return {
            ticker: spec.ticker,
            label: spec.label,
            shortLabel: spec.shortLabel,
            legendLabel: item?.legendLabel ?? spec.legendLabel ?? spec.label,
            nameEn: spec.nameEn,
            tvSymbol: spec.tvSymbol,
            sectorTicker: spec.sectorTicker,
            sectorCode: spec.sectorCode,
            sortOrder: idx,
            approxMarketCapB: spec.approxMarketCapB,
            item,
            metrics: item?.periods[marketPeriod] ?? null,
            valuation: item?.valuation ?? null,
            marketCap: item?.marketCap ?? null,
            marketCapSharePct: item?.marketCapSharePct ?? 0,
          };
        })
      : Array.from(itemsByTicker.values()).map((item, idx) => ({
          ticker: item.ticker,
          label: item.label,
          shortLabel: item.shortLabel || item.label,
          legendLabel: item.legendLabel ?? item.label,
          nameEn: item.nameEn,
          tvSymbol: item.tvSymbol,
          sectorTicker: normalized,
          sectorCode: fallbackSectorCode,
          sortOrder: idx,
          approxMarketCapB:
            typeof item.marketCap === 'number' && Number.isFinite(item.marketCap) && item.marketCap > 0
              ? item.marketCap / 1e9
              : 50,
          item,
          metrics: item.periods[marketPeriod] ?? null,
          valuation: item.valuation ?? null,
          marketCap: item.marketCap ?? null,
          marketCapSharePct: item.marketCapSharePct ?? 0,
        }));

  const resolvePrimaryPe = (val: SectorHoldingValuation | null): number | null => {
    if (!val) return null;
    if (typeof val.trailingPe === 'number' && Number.isFinite(val.trailingPe) && val.trailingPe > 0) {
      return val.trailingPe;
    }
    if (typeof val.forwardPe === 'number' && Number.isFinite(val.forwardPe) && val.forwardPe > 0) {
      return val.forwardPe;
    }
    return null;
  };

  if (viewMode === 'per') {
    const hasAnyPe = rows.some((r) => resolvePrimaryPe(r.valuation) !== null);
    if (hasAnyPe) {
      rows.sort((a, b) => {
        const aPe = resolvePrimaryPe(a.valuation) ?? -1;
        const bPe = resolvePrimaryPe(b.valuation) ?? -1;
        if (bPe !== aPe) return bPe - aPe;
        return a.sortOrder - b.sortOrder;
      });
      return rows;
    }
  }

  rows.sort((a, b) => {
    const aCap =
      typeof a.marketCap === 'number' && Number.isFinite(a.marketCap) && a.marketCap > 0
        ? a.marketCap
        : a.approxMarketCapB * 1e9;
    const bCap =
      typeof b.marketCap === 'number' && Number.isFinite(b.marketCap) && b.marketCap > 0
        ? b.marketCap
        : b.approxMarketCapB * 1e9;
    if (bCap !== aCap) return bCap - aCap;
    return a.sortOrder - b.sortOrder;
  });

  return rows;
}

export function findHoldingFlowExtremes(
  rankedRows: readonly RankedSectorHoldingRow[],
  hasLiveHoldings: boolean,
): { topGainer: RankedSectorHoldingRow | null; topLoser: RankedSectorHoldingRow | null } {
  if (!hasLiveHoldings || !Array.isArray(rankedRows)) {
    return { topGainer: null, topLoser: null };
  }
  let bestUp: RankedSectorHoldingRow | null = null;
  let worstDown: RankedSectorHoldingRow | null = null;
  for (const row of rankedRows) {
    if (!row?.metrics || !Number.isFinite(row.metrics.returnPct)) continue;
    if (row.metrics.returnPct > 0 && (!bestUp || row.metrics.returnPct > bestUp.metrics!.returnPct)) {
      bestUp = row;
    }
    if (
      row.metrics.returnPct < 0 &&
      (!worstDown || row.metrics.returnPct < worstDown.metrics!.returnPct)
    ) {
      worstDown = row;
    }
  }
  return { topGainer: bestUp, topLoser: worstDown };
}

export function findHoldingPeExtremes(
  rankedRows: readonly RankedSectorHoldingRow[],
  hasValuation: boolean,
): {
  lowestPeRow: RankedSectorHoldingRow | null;
  highestPeRow: RankedSectorHoldingRow | null;
  maxPrimaryPe: number;
} {
  if (!hasValuation || !Array.isArray(rankedRows)) {
    return { lowestPeRow: null, highestPeRow: null, maxPrimaryPe: 0 };
  }
  let lowest: RankedSectorHoldingRow | null = null;
  let highest: RankedSectorHoldingRow | null = null;
  let lowVal = Infinity;
  let highVal = -Infinity;

  for (const row of rankedRows) {
    if (!row) continue;
    const trl = row.valuation?.trailingPe;
    const fwd = row.valuation?.forwardPe;
    const pe =
      typeof trl === 'number' && Number.isFinite(trl) && trl > 0
        ? trl
        : typeof fwd === 'number' && Number.isFinite(fwd) && fwd > 0
          ? fwd
          : null;
    if (pe === null) continue;
    if (pe < lowVal) {
      lowVal = pe;
      lowest = row;
    }
    if (pe > highVal) {
      highVal = pe;
      highest = row;
    }
  }

  return {
    lowestPeRow: lowest,
    highestPeRow: highest,
    maxPrimaryPe: Number.isFinite(highVal) && highVal > 0 ? highVal : 0,
  };
}
