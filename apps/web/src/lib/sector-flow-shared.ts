import type { SectorCode } from '@second-order/shared';
import type { SectorValuationData, SectorValuationSummary } from './sector-valuation.js';

export type SectorFlowPeriod = '1d' | '1w' | '1m';
export type SectorFlowDirection = 'up' | 'down' | 'flat';

export interface SectorFlowPeriodMetrics {
  returnPct: number;
  returnDisplay: string;
  direction: SectorFlowDirection;
  dollarVolume: number;
  dollarVolumeDisplay: string;
  sharePct: number;
  baselineDollarVolume?: number;
  shareDeltaPp?: number;
  startDate?: string;
  endDate?: string;
  dateRangeDisplay?: string;
}

export interface SectorShareShift {
  ticker: string;
  label: string;
  colorHex: string;
  sectorCode: SectorCode;
  deltaPp: number;
  deltaDisplay: string;
}

export interface SectorFlowItem {
  ticker: string;
  label: string;
  colorHex: string;
  sectorCode: SectorCode;
  price: number;
  priceDisplay: string;
  asOf: string;
  periods: Record<SectorFlowPeriod, SectorFlowPeriodMetrics>;
  valuation?: SectorValuationData;
}

export interface SectorFlowPeriodSummary {
  totalDollarVolume: number;
  totalDollarVolumeDisplay: string;
  baselineTotalDollarVolume?: number;
  baselineTotalDollarVolumeDisplay?: string;
  volumeVsBaselinePct?: number;
  volumeVsBaselineDisplay?: string;
  topShareGain?: SectorShareShift | null;
  topShareLoss?: SectorShareShift | null;
  avgReturnPct: number;
  avgReturnDisplay: string;
  direction: SectorFlowDirection;
  upCount: number;
  downCount: number;
  flatCount: number;
  leaderTicker: string | null;
  startDate?: string;
  endDate?: string;
  dateRangeDisplay?: string;
}

export interface SectorFlowSnapshot {
  items: SectorFlowItem[];
  summary: Record<SectorFlowPeriod, SectorFlowPeriodSummary>;
  valuationSummary?: SectorValuationSummary;
  fetchedAt: string;
  stale: boolean;
}

export interface SectorFlowSpec {
  ticker: string;
  label: string;
  colorHex: string;
  sectorCode: SectorCode;
  topHoldings: string;
}

/**
 * 9 institutional US S&P Select Sector SPDR ETFs with balanced daily liquidity ($600M-$3B/day)
 * mapped cleanly to Round's 9 editorial color tokens and report filter sectors.
 * Each ETF follows mutually exclusive S&P 500 GICS sector classifications (0% constituent overlap).
 */
export const SECTOR_FLOW_SPECS: readonly SectorFlowSpec[] = [
  {
    ticker: 'XLK',
    label: '기술·반도체',
    colorHex: '#2B5CE6',
    sectorCode: 'semiconductor_ai',
    topHoldings: '엔비디아 · 애플 · 마이크로소프트',
  },
  {
    ticker: 'XLV',
    label: '바이오·헬스',
    colorHex: '#1E8A7A',
    sectorCode: 'bio_health',
    topHoldings: '일라이 릴리 · 유나이티드헬스 · J&J',
  },
  {
    ticker: 'XLF',
    label: '금융',
    colorHex: '#8C5A3C',
    sectorCode: 'macro_shift',
    topHoldings: '버크셔 해서웨이 · JP모건 · 비자',
  },
  {
    ticker: 'XLE',
    label: '에너지',
    colorHex: '#C87D18',
    sectorCode: 'power_energy',
    topHoldings: '엑슨모빌 · 셰브론 · 코노코필립스',
  },
  {
    ticker: 'XLI',
    label: '산업·방산',
    colorHex: '#475569',
    sectorCode: 'defense_shipbuilding',
    topHoldings: 'GE 에어로스페이스 · 캐터필러 · RTX',
  },
  {
    ticker: 'XLY',
    label: '경기소비',
    colorHex: '#C95248',
    sectorCode: 'consumer_platform',
    topHoldings: '아마존 · 테슬라 · 홈디포',
  },
  {
    ticker: 'XLU',
    label: '전력·유틸',
    colorHex: '#2A8C58',
    sectorCode: 'power_energy',
    topHoldings: '넥스트에라 · 컨스텔레이션 · 듀크 에너지',
  },
  {
    ticker: 'XLC',
    label: '플랫폼·통신',
    colorHex: '#6B58B8',
    sectorCode: 'consumer_platform',
    topHoldings: '메타 · 알파벳(구글) · 넷플릭스',
  },
  {
    ticker: 'XLB',
    label: '소재',
    colorHex: '#8A94A6',
    sectorCode: 'materials_industrial',
    topHoldings: '린데 · 프리포트 맥모란 · 뉴몬트',
  },
];

const US_MARKET_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function formatUsTradingDate(unixSeconds: number): string {
  return US_MARKET_DATE_FMT.format(new Date(unixSeconds * 1000));
}

function toMonthDay(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[1]}.${parts[2]}`;
}

export function formatTradingDateRange(startDate: string, endDate: string): string {
  const startMd = toMonthDay(startDate);
  const endMd = toMonthDay(endDate);
  return startDate === endDate ? endMd : `${startMd}~${endMd}`;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatSignedOneDecimal(
  raw: number,
  suffix: string,
): { value: number; display: string } {
  const rounded = round1(raw);
  if (rounded > 0) return { value: rounded, display: `+${rounded.toFixed(1)}${suffix}` };
  if (rounded < 0) return { value: rounded, display: `-${Math.abs(rounded).toFixed(1)}${suffix}` };
  return { value: 0, display: `0.0${suffix}` };
}

export function formatReturn(rawPct: number): {
  returnPct: number;
  returnDisplay: string;
  direction: SectorFlowDirection;
} {
  const rounded = round2(rawPct);
  if (rounded > 0) {
    return { returnPct: rounded, returnDisplay: `+${rounded.toFixed(2)}%`, direction: 'up' };
  }
  if (rounded < 0) {
    return {
      returnPct: rounded,
      returnDisplay: `-${Math.abs(rounded).toFixed(2)}%`,
      direction: 'down',
    };
  }
  return { returnPct: 0, returnDisplay: '0.00%', direction: 'flat' };
}

export function formatDollarVolume(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return '$0';
  if (usd >= 1e10) return `$${(usd / 1e9).toFixed(1)}B`;
  if (usd >= 1e9) return `$${(usd / 1e9).toFixed(2)}B`;
  if (usd >= 1e6) return `$${Math.round(usd / 1e6)}M`;
  if (usd >= 1e3) return `$${Math.round(usd / 1e3)}K`;
  return `$${Math.round(usd)}`;
}

export interface FormattedVolumeParts {
  num: string;
  unit: string;
  text: string;
}

export function formatKrwVolumeParts(usd: number, usdKrwRate: number): FormattedVolumeParts {
  const krw = usd * usdKrwRate;
  if (!Number.isFinite(krw) || krw <= 0) {
    return { num: '0', unit: '원', text: '0원' };
  }
  if (krw >= 1e13) {
    const num = (krw / 1e12).toFixed(1);
    return { num, unit: '조', text: `${num}조` };
  }
  if (krw >= 1e12) {
    const num = (krw / 1e12).toFixed(2);
    return { num, unit: '조', text: `${num}조` };
  }
  if (krw >= 1e8) {
    const num = Math.round(krw / 1e8).toLocaleString('en-US');
    return { num, unit: '억', text: `${num}억` };
  }
  const num = Math.max(1, Math.round(krw / 1e4)).toLocaleString('en-US');
  return { num, unit: '만', text: `${num}만` };
}
