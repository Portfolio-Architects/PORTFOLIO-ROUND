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
  if (!Number.isFinite(unixSeconds) || unixSeconds <= 0 || unixSeconds > 4_102_444_800) {
    return '';
  }
  return US_MARKET_DATE_FMT.format(new Date(unixSeconds * 1000));
}

function toMonthDay(isoDate: string): string {
  if (typeof isoDate !== 'string') return '';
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
  const r = Math.round(n * 10) / 10;
  return Object.is(r, -0) ? 0 : r;
}

export function round2(n: number): number {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}

export function formatSignedOneDecimal(
  raw: number,
  suffix: string,
): { value: number; display: string } {
  if (!Number.isFinite(raw)) return { value: 0, display: `0.0${suffix}` };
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
  if (!Number.isFinite(rawPct)) {
    return { returnPct: 0, returnDisplay: '0.00%', direction: 'flat' };
  }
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
  if (usd >= 1e6) {
    const m = Math.round(usd / 1e6);
    return m >= 1000 ? `$${(m / 1000).toFixed(2)}B` : `$${m}M`;
  }
  if (usd >= 1e3) {
    const k = Math.round(usd / 1e3);
    return k >= 1000 ? `$${Math.round(k / 1000)}M` : `$${k}K`;
  }
  const d = Math.round(usd);
  return d >= 1000 ? '$1K' : `$${d}`;
}

export interface FormattedVolumeParts {
  num: string;
  unit: string;
  text: string;
}

export function formatKrwVolumeParts(usd: number, usdKrwRate: number): FormattedVolumeParts {
  if (!Number.isFinite(usd) || !Number.isFinite(usdKrwRate) || usd <= 0 || usdKrwRate <= 0) {
    return { num: '0', unit: '원', text: '0원' };
  }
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

export function finalizeSectorFlowSnapshot(
  rawItems: SectorFlowItem[],
  fetchedAt: string,
  stale: boolean,
): SectorFlowSnapshot {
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
        }))
    : [];

  const periods: SectorFlowPeriod[] = ['1d', '1w', '1m'];
  const summary = {} as Record<SectorFlowPeriod, SectorFlowPeriodSummary>;

  for (const period of periods) {
    const totalDv = items.reduce((acc, item) => {
      const dv = item.periods[period].dollarVolume;
      return acc + (Number.isFinite(dv) && dv > 0 ? dv : 0);
    }, 0);
    let upCount = 0;
    let downCount = 0;
    let flatCount = 0;
    let leader: SectorFlowItem | null = null;

    for (const item of items) {
      const m = item.periods[period];
      m.sharePct = totalDv > 0 ? round2((m.dollarVolume / totalDv) * 100) : 0;
      if (m.direction === 'up') upCount += 1;
      else if (m.direction === 'down') downCount += 1;
      else flatCount += 1;

      if (
        !leader ||
        m.dollarVolume > leader.periods[period].dollarVolume ||
        (m.dollarVolume === leader.periods[period].dollarVolume &&
          item.ticker.localeCompare(leader.ticker) < 0)
      ) {
        leader = item;
      }
    }

    const hasBaseline =
      items.length > 0 &&
      totalDv > 0 &&
      items.every(
        (item) =>
          typeof item.periods[period].baselineDollarVolume === 'number' &&
          Number.isFinite(item.periods[period].baselineDollarVolume) &&
          item.periods[period].baselineDollarVolume! > 0,
      );

    let baselineFields: Partial<SectorFlowPeriodSummary> = {};
    if (hasBaseline) {
      const baselineTotalDv = items.reduce(
        (acc, item) => acc + (item.periods[period].baselineDollarVolume ?? 0),
        0,
      );
      if (baselineTotalDv > 0) {
        const vsFmt = formatSignedOneDecimal(
          ((totalDv - baselineTotalDv) / baselineTotalDv) * 100,
          '%',
        );

        let topGainItem: SectorFlowItem | null = null;
        let topGainDelta = 0;
        let topLossItem: SectorFlowItem | null = null;
        let topLossDelta = 0;

        for (const item of items) {
          const m = item.periods[period];
          const currentShare = (m.dollarVolume / totalDv) * 100;
          const baseShare = ((m.baselineDollarVolume ?? 0) / baselineTotalDv) * 100;
          const deltaPp = round2(currentShare - baseShare);
          m.shareDeltaPp = deltaPp;

          if (
            deltaPp > topGainDelta ||
            (deltaPp > 0 &&
              deltaPp === topGainDelta &&
              topGainItem &&
              m.dollarVolume > topGainItem.periods[period].dollarVolume)
          ) {
            topGainItem = item;
            topGainDelta = deltaPp;
          }
          if (
            deltaPp < topLossDelta ||
            (deltaPp < 0 &&
              deltaPp === topLossDelta &&
              topLossItem &&
              m.dollarVolume > topLossItem.periods[period].dollarVolume)
          ) {
            topLossItem = item;
            topLossDelta = deltaPp;
          }
        }

        const gainFmt = topGainItem ? formatSignedOneDecimal(topGainDelta, '%p') : null;
        const lossFmt = topLossItem ? formatSignedOneDecimal(topLossDelta, '%p') : null;

        baselineFields = {
          baselineTotalDollarVolume: Math.round(baselineTotalDv),
          baselineTotalDollarVolumeDisplay: formatDollarVolume(baselineTotalDv),
          volumeVsBaselinePct: vsFmt.value,
          volumeVsBaselineDisplay: vsFmt.display,
          topShareGain:
            topGainItem && gainFmt && gainFmt.value > 0
              ? {
                  ticker: topGainItem.ticker,
                  label: topGainItem.label,
                  colorHex: topGainItem.colorHex,
                  sectorCode: topGainItem.sectorCode,
                  deltaPp: gainFmt.value,
                  deltaDisplay: gainFmt.display,
                }
              : null,
          topShareLoss:
            topLossItem && lossFmt && lossFmt.value < 0
              ? {
                  ticker: topLossItem.ticker,
                  label: topLossItem.label,
                  colorHex: topLossItem.colorHex,
                  sectorCode: topLossItem.sectorCode,
                  deltaPp: lossFmt.value,
                  deltaDisplay: lossFmt.display,
                }
              : null,
        };
      }
    }

    let validReturnCount = 0;
    let returnSum = 0;
    for (const item of items) {
      const r = item.periods[period].returnPct;
      if (Number.isFinite(r)) {
        returnSum += r;
        validReturnCount += 1;
      }
    }
    const avgRaw = validReturnCount > 0 ? returnSum / validReturnCount : 0;
    const avgFmt = formatReturn(avgRaw);

    const refPeriod = items.find((item) => item.periods[period].dateRangeDisplay)?.periods[period];
    summary[period] = {
      totalDollarVolume: Math.round(totalDv),
      totalDollarVolumeDisplay: formatDollarVolume(totalDv),
      ...baselineFields,
      avgReturnPct: avgFmt.returnPct,
      avgReturnDisplay: avgFmt.returnDisplay,
      direction: avgFmt.direction,
      upCount,
      downCount,
      flatCount,
      leaderTicker: leader?.ticker ?? null,
      ...(refPeriod?.startDate ? { startDate: refPeriod.startDate } : {}),
      ...(refPeriod?.endDate ? { endDate: refPeriod.endDate } : {}),
      ...(refPeriod?.dateRangeDisplay ? { dateRangeDisplay: refPeriod.dateRangeDisplay } : {}),
    };
  }

  return {
    items,
    summary,
    fetchedAt,
    stale,
  };
}
