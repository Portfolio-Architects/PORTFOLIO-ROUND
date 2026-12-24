import type { SectorCode } from '@second-order/shared/client';
import {
  formatPeNumber,
  type SectorBubbleToneLevel,
} from './sector-bubble-layout.js';
import {
  formatDollarVolume,
  formatReturn,
  round2,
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

interface RawHoldingSeed {
  ticker: string;
  yahooSymbol?: string;
  exchange: 'NASDAQ' | 'NYSE';
  label: string;
  shortLabel?: string;
  legendLabel?: string;
  nameEn: string;
  approxMarketCapB: number;
}

function buildSectorHoldingSpecs(
  sectorTicker: string,
  sectorCode: SectorCode,
  seeds: readonly RawHoldingSeed[],
): readonly SectorHoldingSpec[] {
  return seeds.map((s) => ({
    ticker: s.ticker,
    yahooSymbol: s.yahooSymbol ?? s.ticker.replace(/\./g, '-'),
    tvSymbol: `${s.exchange}:${s.ticker}`,
    label: s.label,
    shortLabel: s.shortLabel ?? s.label,
    ...(s.legendLabel ? { legendLabel: s.legendLabel } : {}),
    nameEn: s.nameEn,
    sectorTicker,
    sectorCode,
    approxMarketCapB: s.approxMarketCapB,
  }));
}

/**
 * Curated 8-9 representative S&P 500 constituents for each of the 9 Select Sector SPDR ETFs
 * (77 unique US large-caps, zero overlap across GICS sectors).
 */
export const SECTOR_HOLDINGS_BY_SECTOR: Readonly<Record<string, readonly SectorHoldingSpec[]>> = {
  XLK: buildSectorHoldingSpecs('XLK', 'semiconductor_ai', [
    { ticker: 'NVDA', exchange: 'NASDAQ', label: '엔비디아', nameEn: 'NVIDIA', approxMarketCapB: 3300 },
    { ticker: 'AAPL', exchange: 'NASDAQ', label: '애플', nameEn: 'Apple', approxMarketCapB: 3400 },
    { ticker: 'MSFT', exchange: 'NASDAQ', label: '마이크로소프트', shortLabel: 'MS', nameEn: 'Microsoft', approxMarketCapB: 3100 },
    { ticker: 'AVGO', exchange: 'NASDAQ', label: '브로드컴', nameEn: 'Broadcom', approxMarketCapB: 1000 },
    { ticker: 'ORCL', exchange: 'NYSE', label: '오라클', nameEn: 'Oracle', approxMarketCapB: 450 },
    { ticker: 'PLTR', exchange: 'NASDAQ', label: '팔란티어', nameEn: 'Palantir Technologies', approxMarketCapB: 250 },
    { ticker: 'CRM', exchange: 'NYSE', label: '세일즈포스', nameEn: 'Salesforce', approxMarketCapB: 270 },
    { ticker: 'AMD', exchange: 'NASDAQ', label: 'AMD', nameEn: 'Advanced Micro Devices', approxMarketCapB: 210 },
    { ticker: 'MU', exchange: 'NASDAQ', label: '마이크론', nameEn: 'Micron Technology', approxMarketCapB: 120 },
  ]),
  XLV: buildSectorHoldingSpecs('XLV', 'bio_health', [
    { ticker: 'LLY', exchange: 'NYSE', label: '일라이 릴리', shortLabel: '릴리', nameEn: 'Eli Lilly', approxMarketCapB: 750 },
    { ticker: 'JNJ', exchange: 'NYSE', label: '존슨앤존슨', shortLabel: 'J&J', nameEn: 'Johnson & Johnson', approxMarketCapB: 380 },
    { ticker: 'ABBV', exchange: 'NYSE', label: '애브비', nameEn: 'AbbVie', approxMarketCapB: 330 },
    { ticker: 'UNH', exchange: 'NYSE', label: '유나이티드헬스', shortLabel: 'UNH', nameEn: 'UnitedHealth Group', approxMarketCapB: 450 },
    { ticker: 'ABT', exchange: 'NYSE', label: '애보트', nameEn: 'Abbott Laboratories', approxMarketCapB: 220 },
    { ticker: 'MRK', exchange: 'NYSE', label: '머크', nameEn: 'Merck & Co.', approxMarketCapB: 230 },
    { ticker: 'TMO', exchange: 'NYSE', label: '써모피셔', nameEn: 'Thermo Fisher Scientific', approxMarketCapB: 190 },
    { ticker: 'ISRG', exchange: 'NASDAQ', label: '인튜이티브', nameEn: 'Intuitive Surgical', approxMarketCapB: 190 },
    { ticker: 'AMGN', exchange: 'NASDAQ', label: '암젠', nameEn: 'Amgen', approxMarketCapB: 160 },
  ]),
  XLF: buildSectorHoldingSpecs('XLF', 'macro_shift', [
    {
      ticker: 'BRK.B',
      yahooSymbol: 'BRK-B',
      exchange: 'NYSE',
      label: '버크셔 해서웨이',
      shortLabel: '버크셔',
      legendLabel: '버크셔',
      nameEn: 'Berkshire Hathaway',
      approxMarketCapB: 1050,
    },
    { ticker: 'JPM', exchange: 'NYSE', label: 'JP모건', nameEn: 'JPMorgan Chase', approxMarketCapB: 720 },
    { ticker: 'V', exchange: 'NYSE', label: '비자', nameEn: 'Visa', approxMarketCapB: 650 },
    { ticker: 'MA', exchange: 'NYSE', label: '마스터카드', shortLabel: '마스터', nameEn: 'Mastercard', approxMarketCapB: 500 },
    {
      ticker: 'BAC',
      exchange: 'NYSE',
      label: '뱅크오브아메리카',
      shortLabel: 'BoA',
      legendLabel: 'BoA',
      nameEn: 'Bank of America',
      approxMarketCapB: 340,
    },
    { ticker: 'WFC', exchange: 'NYSE', label: '웰스파고', nameEn: 'Wells Fargo', approxMarketCapB: 240 },
    { ticker: 'GS', exchange: 'NYSE', label: '골드만삭스', shortLabel: '골드만', nameEn: 'Goldman Sachs', approxMarketCapB: 190 },
    { ticker: 'MS', exchange: 'NYSE', label: '모건스탠리', shortLabel: '모건', nameEn: 'Morgan Stanley', approxMarketCapB: 210 },
    { ticker: 'BLK', exchange: 'NYSE', label: '블랙록', nameEn: 'BlackRock', approxMarketCapB: 155 },
  ]),
  XLE: buildSectorHoldingSpecs('XLE', 'power_energy', [
    { ticker: 'XOM', exchange: 'NYSE', label: '엑슨모빌', nameEn: 'Exxon Mobil', approxMarketCapB: 490 },
    { ticker: 'CVX', exchange: 'NYSE', label: '셰브론', nameEn: 'Chevron', approxMarketCapB: 280 },
    { ticker: 'COP', exchange: 'NYSE', label: '코노코필립스', shortLabel: '코노코', nameEn: 'ConocoPhillips', approxMarketCapB: 130 },
    { ticker: 'WMB', exchange: 'NYSE', label: '윌리엄스', nameEn: 'Williams Companies', approxMarketCapB: 70 },
    { ticker: 'EOG', exchange: 'NYSE', label: 'EOG리소스', shortLabel: 'EOG', nameEn: 'EOG Resources', approxMarketCapB: 70 },
    { ticker: 'SLB', exchange: 'NYSE', label: 'SLB', nameEn: 'SLB', approxMarketCapB: 60 },
    { ticker: 'KMI', exchange: 'NYSE', label: '킨더모건', nameEn: 'Kinder Morgan', approxMarketCapB: 60 },
    { ticker: 'OXY', exchange: 'NYSE', label: '옥시덴탈', nameEn: 'Occidental Petroleum', approxMarketCapB: 48 },
  ]),
  XLI: buildSectorHoldingSpecs('XLI', 'defense_shipbuilding', [
    {
      ticker: 'GE',
      exchange: 'NYSE',
      label: 'GE 에어로스페이스',
      shortLabel: 'GE에어로',
      legendLabel: 'GE 에어로',
      nameEn: 'GE Aerospace',
      approxMarketCapB: 220,
    },
    { ticker: 'CAT', exchange: 'NYSE', label: '캐터필러', nameEn: 'Caterpillar', approxMarketCapB: 175 },
    { ticker: 'RTX', exchange: 'NYSE', label: 'RTX', nameEn: 'RTX Corporation', approxMarketCapB: 175 },
    { ticker: 'UBER', exchange: 'NYSE', label: '우버', nameEn: 'Uber Technologies', approxMarketCapB: 165 },
    { ticker: 'GEV', exchange: 'NYSE', label: 'GE 버노바', nameEn: 'GE Vernova', approxMarketCapB: 110 },
    { ticker: 'ETN', exchange: 'NYSE', label: '이튼', nameEn: 'Eaton Corporation', approxMarketCapB: 125 },
    { ticker: 'BA', exchange: 'NYSE', label: '보잉', nameEn: 'Boeing', approxMarketCapB: 135 },
    { ticker: 'LMT', exchange: 'NYSE', label: '록히드 마틴', shortLabel: '록히드', nameEn: 'Lockheed Martin', approxMarketCapB: 115 },
    { ticker: 'HON', exchange: 'NASDAQ', label: '하니웰', nameEn: 'Honeywell International', approxMarketCapB: 140 },
  ]),
  XLY: buildSectorHoldingSpecs('XLY', 'consumer_platform', [
    { ticker: 'AMZN', exchange: 'NASDAQ', label: '아마존', nameEn: 'Amazon.com', approxMarketCapB: 2300 },
    { ticker: 'TSLA', exchange: 'NASDAQ', label: '테슬라', nameEn: 'Tesla', approxMarketCapB: 1100 },
    { ticker: 'HD', exchange: 'NYSE', label: '홈디포', nameEn: 'Home Depot', approxMarketCapB: 380 },
    { ticker: 'MCD', exchange: 'NYSE', label: '맥도날드', nameEn: "McDonald's", approxMarketCapB: 215 },
    { ticker: 'BKNG', exchange: 'NASDAQ', label: '부킹홀딩스', shortLabel: '부킹', nameEn: 'Booking Holdings', approxMarketCapB: 170 },
    { ticker: 'TJX', exchange: 'NYSE', label: 'TJX', nameEn: 'TJX Companies', approxMarketCapB: 140 },
    { ticker: 'LOW', exchange: 'NYSE', label: '로우스', nameEn: "Lowe's Companies", approxMarketCapB: 135 },
    { ticker: 'SBUX', exchange: 'NASDAQ', label: '스타벅스', nameEn: 'Starbucks', approxMarketCapB: 105 },
    { ticker: 'NKE', exchange: 'NYSE', label: '나이키', nameEn: 'Nike', approxMarketCapB: 100 },
  ]),
  XLU: buildSectorHoldingSpecs('XLU', 'power_energy', [
    { ticker: 'NEE', exchange: 'NYSE', label: '넥스트에라', nameEn: 'NextEra Energy', approxMarketCapB: 150 },
    { ticker: 'CEG', exchange: 'NASDAQ', label: '컨스텔레이션', shortLabel: 'CEG', nameEn: 'Constellation Energy', approxMarketCapB: 90 },
    { ticker: 'SO', exchange: 'NYSE', label: '서던컴퍼니', shortLabel: '서던', nameEn: 'Southern Company', approxMarketCapB: 95 },
    { ticker: 'DUK', exchange: 'NYSE', label: '듀크 에너지', shortLabel: '듀크', nameEn: 'Duke Energy', approxMarketCapB: 90 },
    { ticker: 'VST', exchange: 'NYSE', label: '비스트라', nameEn: 'Vistra Corp', approxMarketCapB: 50 },
    { ticker: 'AEP', exchange: 'NASDAQ', label: 'AEP', nameEn: 'American Electric Power', approxMarketCapB: 55 },
    { ticker: 'SRE', exchange: 'NYSE', label: '셈프라', nameEn: 'Sempra', approxMarketCapB: 50 },
    { ticker: 'D', exchange: 'NYSE', label: '도미니언', nameEn: 'Dominion Energy', approxMarketCapB: 48 },
  ]),
  XLC: buildSectorHoldingSpecs('XLC', 'consumer_platform', [
    { ticker: 'GOOGL', exchange: 'NASDAQ', label: '알파벳', nameEn: 'Alphabet', approxMarketCapB: 2250 },
    { ticker: 'META', exchange: 'NASDAQ', label: '메타', nameEn: 'Meta Platforms', approxMarketCapB: 1650 },
    { ticker: 'NFLX', exchange: 'NASDAQ', label: '넷플릭스', nameEn: 'Netflix', approxMarketCapB: 420 },
    { ticker: 'TMUS', exchange: 'NASDAQ', label: 'T모바일', nameEn: 'T-Mobile US', approxMarketCapB: 260 },
    { ticker: 'DIS', exchange: 'NYSE', label: '디즈니', nameEn: 'Walt Disney', approxMarketCapB: 190 },
    { ticker: 'T', exchange: 'NYSE', label: 'AT&T', nameEn: 'AT&T', approxMarketCapB: 190 },
    { ticker: 'VZ', exchange: 'NYSE', label: '버라이즌', nameEn: 'Verizon Communications', approxMarketCapB: 180 },
    { ticker: 'CMCSA', exchange: 'NASDAQ', label: '컴캐스트', nameEn: 'Comcast', approxMarketCapB: 140 },
  ]),
  XLB: buildSectorHoldingSpecs('XLB', 'materials_industrial', [
    { ticker: 'LIN', exchange: 'NASDAQ', label: '린데', nameEn: 'Linde', approxMarketCapB: 220 },
    { ticker: 'SHW', exchange: 'NYSE', label: '셔윈윌리엄스', shortLabel: '셔윈', nameEn: 'Sherwin-Williams', approxMarketCapB: 90 },
    { ticker: 'NEM', exchange: 'NYSE', label: '뉴몬트', nameEn: 'Newmont', approxMarketCapB: 55 },
    { ticker: 'ECL', exchange: 'NYSE', label: '이콜랩', nameEn: 'Ecolab', approxMarketCapB: 72 },
    { ticker: 'APD', exchange: 'NYSE', label: '에어프로덕츠', shortLabel: 'APD', nameEn: 'Air Products', approxMarketCapB: 66 },
    {
      ticker: 'FCX',
      exchange: 'NYSE',
      label: '프리포트 맥모란',
      shortLabel: '프리포트',
      legendLabel: '프리포트',
      nameEn: 'Freeport-McMoRan',
      approxMarketCapB: 60,
    },
    { ticker: 'CTVA', exchange: 'NYSE', label: '코르테바', nameEn: 'Corteva', approxMarketCapB: 45 },
    { ticker: 'NUE', exchange: 'NYSE', label: '뉴코', nameEn: 'Nucor', approxMarketCapB: 32 },
  ]),
};

const ALL_HOLDING_SPECS: readonly SectorHoldingSpec[] = Object.values(
  SECTOR_HOLDINGS_BY_SECTOR,
).flat();

const HOLDING_BY_TICKER = new Map<string, SectorHoldingSpec>();
for (const spec of ALL_HOLDING_SPECS) {
  HOLDING_BY_TICKER.set(spec.ticker.toUpperCase(), spec);
  HOLDING_BY_TICKER.set(spec.yahooSymbol.toUpperCase(), spec);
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

export function getSectorHoldingSpecs(sectorTicker: string): readonly SectorHoldingSpec[] {
  const normalized = normalizeSectorTicker(sectorTicker);
  if (!normalized) return [];
  return SECTOR_HOLDINGS_BY_SECTOR[normalized] ?? [];
}

export function findCuratedSectorHoldingByTicker(tickerRaw: string): SectorHoldingSpec | null {
  if (typeof tickerRaw !== 'string') return null;
  const upper = tickerRaw.trim().toUpperCase();
  if (!upper) return null;
  return HOLDING_BY_TICKER.get(upper) ?? HOLDING_BY_TICKER.get(upper.replace(/-/g, '.')) ?? null;
}

export function sanitizeHoldingPe(raw: unknown): number | null {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  const cleaned = typeof raw === 'string' ? raw.replace(/,/g, '').trim() : raw;
  if (cleaned === '' || cleaned === '-' || cleaned === '--' || cleaned === 'N/A') return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num >= 2000) return null;
  return round2(num);
}

export function formatHoldingPeDisplay(pe: number | null): string | null {
  const num = formatPeNumber(pe);
  return num === null ? null : `${num}배`;
}

export function formatHoldingPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return '--';
  return `$${price.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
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
  const krw = formatMarketCapKrw(usd, usdKrwRate);
  if (krw) return krw;
  return formatMarketCapUsd(usd);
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

export function finalizeSectorHoldingsSnapshot(
  sectorTickerRaw: string,
  rawItems: readonly SectorHoldingItem[],
  fetchedAt: string,
  stale: boolean,
): SectorHoldingsSnapshot {
  const sectorTicker = normalizeSectorTicker(sectorTickerRaw) ?? 'XLK';
  const sectorSpec = SECTOR_FLOW_SPECS.find((s) => s.ticker === sectorTicker) ?? SECTOR_FLOW_SPECS[0]!;

  const items = Array.isArray(rawItems)
    ? rawItems
        .filter((item) => Boolean(item && item.periods?.['1d'] && item.periods?.['1w'] && item.periods?.['1m']))
        .map((item) => ({
          ...item,
          periods: {
            '1d': { ...item.periods['1d'] },
            '1w': { ...item.periods['1w'] },
            '1m': { ...item.periods['1m'] },
          },
          ...(item.valuation ? { valuation: { ...item.valuation } } : {}),
        }))
    : [];

  let totalMarketCap = 0;
  for (const item of items) {
    if (typeof item.marketCap === 'number' && Number.isFinite(item.marketCap) && item.marketCap > 0) {
      totalMarketCap += item.marketCap;
    }
  }
  for (const item of items) {
    item.marketCapSharePct =
      totalMarketCap > 0 &&
      typeof item.marketCap === 'number' &&
      Number.isFinite(item.marketCap) &&
      item.marketCap > 0
        ? round2((item.marketCap / totalMarketCap) * 100)
        : 0;
  }

  const periods: SectorFlowPeriod[] = ['1d', '1w', '1m'];
  const summary = {} as Record<SectorFlowPeriod, SectorHoldingsPeriodSummary>;

  for (const period of periods) {
    let upCount = 0;
    let downCount = 0;
    let flatCount = 0;
    let returnSum = 0;
    let validReturnCount = 0;
    let bestUp: SectorHoldingItem | null = null;
    let worstDown: SectorHoldingItem | null = null;

    for (const item of items) {
      const m = item.periods[period];
      if (m.direction === 'up') upCount += 1;
      else if (m.direction === 'down') downCount += 1;
      else flatCount += 1;

      if (Number.isFinite(m.returnPct)) {
        returnSum += m.returnPct;
        validReturnCount += 1;
        if (
          m.returnPct > 0 &&
          (!bestUp ||
            m.returnPct > bestUp.periods[period].returnPct ||
            (m.returnPct === bestUp.periods[period].returnPct &&
              item.ticker.localeCompare(bestUp.ticker) < 0))
        ) {
          bestUp = item;
        }
        if (
          m.returnPct < 0 &&
          (!worstDown ||
            m.returnPct < worstDown.periods[period].returnPct ||
            (m.returnPct === worstDown.periods[period].returnPct &&
              item.ticker.localeCompare(worstDown.ticker) < 0))
        ) {
          worstDown = item;
        }
      }
    }

    const avgFmt = formatReturn(validReturnCount > 0 ? returnSum / validReturnCount : 0);
    const refPeriod =
      (period !== '1d'
        ? items.find(
            (item) =>
              item.periods[period].dateRangeDisplay &&
              item.periods[period].startDate &&
              item.periods[period].endDate &&
              item.periods[period].startDate !== item.periods[period].endDate,
          )
        : undefined
      )?.periods[period] ?? items.find((item) => item.periods[period].dateRangeDisplay)?.periods[period];
    summary[period] = {
      avgReturnPct: avgFmt.returnPct,
      avgReturnDisplay: avgFmt.returnDisplay,
      direction: avgFmt.direction,
      upCount,
      downCount,
      flatCount,
      topGainerTicker: bestUp?.ticker ?? null,
      topLoserTicker: worstDown?.ticker ?? null,
      ...(refPeriod?.startDate ? { startDate: refPeriod.startDate } : {}),
      ...(refPeriod?.endDate ? { endDate: refPeriod.endDate } : {}),
      ...(refPeriod?.dateRangeDisplay ? { dateRangeDisplay: refPeriod.dateRangeDisplay } : {}),
    };
  }

  const trailingEntries: Array<{ ticker: string; pe: number }> = [];
  const forwardEntries: Array<{ ticker: string; pe: number }> = [];
  const primaryEntries: Array<{ ticker: string; pe: number }> = [];

  for (const item of items) {
    const trl = sanitizeHoldingPe(item.valuation?.trailingPe ?? null);
    const fwd = sanitizeHoldingPe(item.valuation?.forwardPe ?? null);
    if (trl !== null) trailingEntries.push({ ticker: item.ticker, pe: trl });
    if (fwd !== null) forwardEntries.push({ ticker: item.ticker, pe: fwd });
    const primary = trl ?? fwd;
    if (primary !== null) primaryEntries.push({ ticker: item.ticker, pe: primary });
  }

  const avgTrailingPe =
    trailingEntries.length > 0
      ? round2(trailingEntries.reduce((acc, e) => acc + e.pe, 0) / trailingEntries.length)
      : null;
  const avgForwardPe =
    forwardEntries.length > 0
      ? round2(forwardEntries.reduce((acc, e) => acc + e.pe, 0) / forwardEntries.length)
      : null;
  const primaryAvg = avgTrailingPe ?? avgForwardPe;

  let lowest: { ticker: string; pe: number } | null = null;
  let highest: { ticker: string; pe: number } | null = null;
  let belowAvgCount = 0;
  let aboveAvgCount = 0;

  for (const entry of primaryEntries) {
    if (
      !lowest ||
      entry.pe < lowest.pe ||
      (entry.pe === lowest.pe && entry.ticker.localeCompare(lowest.ticker) < 0)
    ) {
      lowest = entry;
    }
    if (
      !highest ||
      entry.pe > highest.pe ||
      (entry.pe === highest.pe && entry.ticker.localeCompare(highest.ticker) < 0)
    ) {
      highest = entry;
    }
    if (primaryAvg !== null) {
      if (entry.pe < primaryAvg) belowAvgCount += 1;
      else aboveAvgCount += 1;
    }
  }

  return {
    sectorTicker: sectorSpec.ticker,
    sectorLabel: sectorSpec.label,
    sectorCode: sectorSpec.sectorCode,
    items,
    summary,
    valuationSummary: {
      avgTrailingPe,
      avgTrailingPeDisplay: formatHoldingPeDisplay(avgTrailingPe),
      avgForwardPe,
      avgForwardPeDisplay: formatHoldingPeDisplay(avgForwardPe),
      lowestPeTicker: lowest?.ticker ?? null,
      highestPeTicker: highest?.ticker ?? null,
      belowAvgCount,
      aboveAvgCount,
    },
    totalMarketCap: Math.round(totalMarketCap),
    totalMarketCapDisplay: formatMarketCapUsd(totalMarketCap) ?? '$0',
    fetchedAt,
    stale,
  };
}

export function buildRankedHoldingRows(params: {
  sectorTicker: string;
  itemsByTicker: ReadonlyMap<string, SectorHoldingItem>;
  marketPeriod: SectorFlowPeriod;
  viewMode: 'flow' | 'per';
}): RankedSectorHoldingRow[] {
  const { sectorTicker, itemsByTicker, marketPeriod, viewMode } = params;
  const specs = getSectorHoldingSpecs(sectorTicker);
  const rows: RankedSectorHoldingRow[] = specs.map((spec, idx) => {
    const item = itemsByTicker.get(spec.ticker) ?? null;
    return {
      ticker: spec.ticker,
      label: spec.label,
      shortLabel: spec.shortLabel,
      legendLabel: spec.legendLabel ?? spec.label,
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
  });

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
