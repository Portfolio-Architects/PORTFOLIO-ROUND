import type { SectorCode } from '@second-order/shared';
import type { DbClient } from './db.js';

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

export const SECTOR_FLOW_CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_ROW_ID = 'sector_flow_v5';
const FETCH_TIMEOUT_MS = 5_000;
const USER_AGENT =
  'Mozilla/5.0 (compatible; RoundEditorialDesk/1.0; +https://roundfolio.net)';

const US_MARKET_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function formatUsTradingDate(unixSeconds: number): string {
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

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatSignedOneDecimal(raw: number, suffix: string): { value: number; display: string } {
  const rounded = round1(raw);
  if (rounded > 0) return { value: rounded, display: `+${rounded.toFixed(1)}${suffix}` };
  if (rounded < 0) return { value: rounded, display: `-${Math.abs(rounded).toFixed(1)}${suffix}` };
  return { value: 0, display: `0.0${suffix}` };
}

function formatReturn(rawPct: number): {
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

interface DailyBar {
  t: number;
  close: number;
  vol: number;
}

export function parseYahooSectorChart(
  spec: SectorFlowSpec,
  payload: unknown,
  fallbackIso: string,
): SectorFlowItem | null {
  const result = (
    payload as {
      chart?: {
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
  )?.chart?.result?.[0];

  if (!result) return null;
  const meta = result.meta;
  const timestamps = Array.isArray(result.timestamp) ? result.timestamp : [];
  const quote = result.indicators?.quote?.[0];
  const closes = Array.isArray(quote?.close) ? quote.close : [];
  const volumes = Array.isArray(quote?.volume) ? quote.volume : [];
  const rawMarketPrice = Number(meta?.regularMarketPrice);
  const rawMarketVolume = Number(meta?.regularMarketVolume);

  const bars: DailyBar[] = [];
  for (let i = 0; i < timestamps.length; i += 1) {
    const t = Number(timestamps[i]);
    const isLatestSlot = i === timestamps.length - 1;
    let close = Number(closes[i]);
    let vol = Number(volumes[i]);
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
    if (
      Number.isFinite(t) &&
      Number.isFinite(close) &&
      close > 0 &&
      Number.isFinite(vol) &&
      vol > 0
    ) {
      bars.push({ t, close, vol });
    }
  }

  if (bars.length < 2) return null;

  const latestBar = bars[bars.length - 1]!;
  const latestPrice =
    Number.isFinite(rawMarketPrice) && rawMarketPrice > 0 ? rawMarketPrice : latestBar.close;

  const rawMarketTime = Number(meta?.regularMarketTime);
  const asOf =
    Number.isFinite(rawMarketTime) && rawMarketTime > 0
      ? new Date(rawMarketTime * 1000).toISOString()
      : fallbackIso;

  const n = bars.length;
  const prev1Close = bars[n - 2]!.close;
  const prev5Close = bars[Math.max(0, n - 6)]!.close;
  const prev20Close = bars[Math.max(0, n - 21)]!.close;

  const sumDollarVol = (slice: DailyBar[], useLatestPriceOnLast = true) =>
    slice.reduce((acc, b, idx) => {
      const price = useLatestPriceOnLast && idx === slice.length - 1 ? latestPrice : b.close;
      return acc + price * b.vol;
    }, 0);

  const slice1w = bars.slice(Math.max(0, n - 5));
  const slice1m = bars.slice(Math.max(0, n - 20));
  const dv1d = latestPrice * latestBar.vol;
  const dv1w = sumDollarVol(slice1w);
  const dv1m = sumDollarVol(slice1m);

  // Non-overlapping preceding 20-trading-day baselines for volume activity & share rotation stats
  const baseSlice1d = bars.slice(Math.max(0, n - 21), Math.max(0, n - 1));
  const baseDv1d =
    baseSlice1d.length >= 5 ? sumDollarVol(baseSlice1d, false) / baseSlice1d.length : undefined;

  const start1wIdx = Math.max(0, n - 5);
  const baseSlice1w = bars.slice(Math.max(0, start1wIdx - 20), start1wIdx);
  const baseDv1w =
    baseSlice1w.length >= 5
      ? (sumDollarVol(baseSlice1w, false) / baseSlice1w.length) * slice1w.length
      : undefined;

  const start1mIdx = Math.max(0, n - 20);
  const baseSlice1m = bars.slice(Math.max(0, start1mIdx - 20), start1mIdx);
  const baseDv1m =
    baseSlice1m.length >= 10
      ? (sumDollarVol(baseSlice1m, false) / baseSlice1m.length) * slice1m.length
      : undefined;

  const endDate = formatUsTradingDate(latestBar.t);
  const start1wDate = formatUsTradingDate(slice1w[0]!.t);
  const start1mDate = formatUsTradingDate(slice1m[0]!.t);

  const ret1d = formatReturn(((latestPrice - prev1Close) / prev1Close) * 100);
  const ret1w = formatReturn(((latestPrice - prev5Close) / prev5Close) * 100);
  const ret1m = formatReturn(((latestPrice - prev20Close) / prev20Close) * 100);

  return {
    ticker: spec.ticker,
    label: spec.label,
    colorHex: spec.colorHex,
    sectorCode: spec.sectorCode,
    price: round2(latestPrice),
    priceDisplay: latestPrice.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    asOf,
    periods: {
      '1d': {
        ...ret1d,
        dollarVolume: Math.round(dv1d),
        dollarVolumeDisplay: formatDollarVolume(dv1d),
        sharePct: 0,
        ...(baseDv1d !== undefined ? { baselineDollarVolume: Math.round(baseDv1d) } : {}),
        startDate: endDate,
        endDate,
        dateRangeDisplay: formatTradingDateRange(endDate, endDate),
      },
      '1w': {
        ...ret1w,
        dollarVolume: Math.round(dv1w),
        dollarVolumeDisplay: formatDollarVolume(dv1w),
        sharePct: 0,
        ...(baseDv1w !== undefined ? { baselineDollarVolume: Math.round(baseDv1w) } : {}),
        startDate: start1wDate,
        endDate,
        dateRangeDisplay: formatTradingDateRange(start1wDate, endDate),
      },
      '1m': {
        ...ret1m,
        dollarVolume: Math.round(dv1m),
        dollarVolumeDisplay: formatDollarVolume(dv1m),
        sharePct: 0,
        ...(baseDv1m !== undefined ? { baselineDollarVolume: Math.round(baseDv1m) } : {}),
        startDate: start1mDate,
        endDate,
        dateRangeDisplay: formatTradingDateRange(start1mDate, endDate),
      },
    },
  };
}

export function finalizeSectorFlowSnapshot(
  rawItems: SectorFlowItem[],
  fetchedAt: string,
  stale: boolean,
): SectorFlowSnapshot {
  const items = rawItems.map((item) => ({
    ...item,
    periods: {
      '1d': { ...item.periods['1d'] },
      '1w': { ...item.periods['1w'] },
      '1m': { ...item.periods['1m'] },
    },
  }));

  const periods: SectorFlowPeriod[] = ['1d', '1w', '1m'];
  const summary = {} as Record<SectorFlowPeriod, SectorFlowPeriodSummary>;

  for (const period of periods) {
    const totalDv = items.reduce((acc, item) => acc + item.periods[period].dollarVolume, 0);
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

      if (!leader || m.dollarVolume > leader.periods[period].dollarVolume) {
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

    const avgRaw =
      items.length > 0
        ? items.reduce((acc, item) => acc + item.periods[period].returnPct, 0) / items.length
        : 0;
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

async function fetchYahooSectorFlow(
  spec: SectorFlowSpec,
  fetchFn: typeof fetch,
  nowIso: string,
): Promise<SectorFlowItem | null> {
  const hosts = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
  const encoded = encodeURIComponent(spec.ticker);

  for (const host of hosts) {
    try {
      const url = `${host}/v8/finance/chart/${encoded}?interval=1d&range=3mo`;
      const res = await fetchFn(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as unknown;
      const parsed = parseYahooSectorChart(spec, json, nowIso);
      if (parsed) return parsed;
    } catch {
      // Fall through to mirror host
    }
  }
  return null;
}

function isValidSectorFlowSnapshot(value: unknown): value is SectorFlowSnapshot {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (!Array.isArray(obj.items) || typeof obj.fetchedAt !== 'string' || !obj.summary) return false;
  const s = obj.summary as Record<string, { totalDollarVolumeDisplay?: unknown }>;
  if (typeof s?.['1d']?.totalDollarVolumeDisplay !== 'string') return false;
  return obj.items.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const i = item as SectorFlowItem;
    return (
      typeof i.ticker === 'string' &&
      typeof i.label === 'string' &&
      typeof i.sectorCode === 'string' &&
      typeof i.periods?.['1d']?.dollarVolumeDisplay === 'string' &&
      typeof i.periods?.['1w']?.dollarVolumeDisplay === 'string' &&
      typeof i.periods?.['1m']?.dollarVolumeDisplay === 'string'
    );
  });
}

export async function readCachedSectorFlow(db: DbClient): Promise<SectorFlowSnapshot | null> {
  try {
    const row = await db
      .prepare('SELECT payload_json, updated_at FROM market_pulse_cache WHERE id = ?')
      .bind(CACHE_ROW_ID)
      .first<{ payload_json: string; updated_at: string }>();
    if (!row?.payload_json) return null;
    const parsed = JSON.parse(row.payload_json) as unknown;
    if (!isValidSectorFlowSnapshot(parsed)) return null;
    return {
      ...parsed,
      fetchedAt: parsed.fetchedAt || row.updated_at,
      stale: false,
    };
  } catch {
    return null;
  }
}

async function writeCachedSectorFlow(db: DbClient, snapshot: SectorFlowSnapshot): Promise<void> {
  const payloadJson = JSON.stringify({
    items: snapshot.items,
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
      .bind(CACHE_ROW_ID, payloadJson, snapshot.fetchedAt)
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
        .bind(CACHE_ROW_ID, payloadJson, snapshot.fetchedAt)
        .run();
    } catch {
      // Never break response when D1 write fails
    }
  }
}

export interface LoadSectorFlowOptions {
  fetchFn?: typeof fetch;
  nowMs?: number;
  ttlMs?: number;
  forceRefresh?: boolean;
  ctx?: ExecutionContext;
}

export async function loadSectorFlow(
  db: DbClient | null,
  options: LoadSectorFlowOptions = {},
): Promise<SectorFlowSnapshot> {
  const fetchFn = options.fetchFn ?? fetch;
  const nowMs = options.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMs = options.ttlMs ?? SECTOR_FLOW_CACHE_TTL_MS;

  const cached = db ? await readCachedSectorFlow(db) : null;
  if (cached && cached.items.length === SECTOR_FLOW_SPECS.length && !options.forceRefresh) {
    const cachedMs = Date.parse(cached.fetchedAt);
    if (Number.isFinite(cachedMs) && nowMs - cachedMs < ttlMs) {
      return { ...cached, stale: false };
    }
  }

  const cachedByTicker = new Map<string, SectorFlowItem>(
    (cached?.items ?? []).map((item) => [item.ticker, item]),
  );

  const liveResults = await Promise.all(
    SECTOR_FLOW_SPECS.map(async (spec) => {
      const liveItem = await fetchYahooSectorFlow(spec, fetchFn, nowIso);
      if (liveItem) return { item: liveItem, fresh: true };
      const fallback = cachedByTicker.get(spec.ticker);
      if (fallback) return { item: fallback, fresh: false };
      return null;
    }),
  );

  const items: SectorFlowItem[] = [];
  let freshCount = 0;
  for (const entry of liveResults) {
    if (!entry) continue;
    items.push(entry.item);
    if (entry.fresh) freshCount += 1;
  }

  if (freshCount > 0) {
    const snapshot = finalizeSectorFlowSnapshot(
      items,
      nowIso,
      freshCount < SECTOR_FLOW_SPECS.length,
    );
    if (db) {
      const writePromise = writeCachedSectorFlow(db, snapshot);
      if (options.ctx && typeof options.ctx.waitUntil === 'function') {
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

  return finalizeSectorFlowSnapshot([], nowIso, true);
}
