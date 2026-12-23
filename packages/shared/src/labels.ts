import { SECTOR_CODES, type SectorCode } from './sectors.js';

export type SignalType =
  | 'contrarian'
  | 'bottleneck'
  | 'capex_order'
  | 'regulation_policy';

export type MarketScope = 'US' | 'KR' | 'US_KR' | 'GLOBAL';

export type ThesisStatus = 'watching' | 'playing_out' | 'revised' | 'wrong' | 'none';

export type CheckpointStatus = 'ok' | 'watch' | 'broken';

export type EntityType = 'listed_stock' | 'contextual_entity';

export type CompanyMarket = 'US' | 'KR' | 'GLOBAL';

export type ImpactDirection = 'benefit' | 'pressure' | 'watch';

export type ContentStatus = 'draft' | 'published' | 'archived';

export const EDITORIAL_TRACKS = ['perspective', 'industry', 'tools_faq'] as const;
export type EditorialTrack = (typeof EDITORIAL_TRACKS)[number];

export const EDITORIAL_TRACK_LABELS: Record<EditorialTrack, string> = {
  perspective: '라운드의 시선',
  industry: '산업·기업 추적 노트',
  tools_faq: '계산기 FAQ',
};

export function isEditorialTrack(value: unknown): value is EditorialTrack {
  return typeof value === 'string' && (EDITORIAL_TRACKS as readonly string[]).includes(value);
}

/**
 * Resolves a briefing's canonical editorial track with explicit column precedence.
 * When `rawTrack` is valid, it strictly overrides `sectorCode` (so a `perspective` essay
 * with `sectorCode === 'other'` is never misclassified as `tools_faq`).
 */
export function resolveEditorialTrack(
  rawTrack: unknown,
  sectorCode?: SectorCode | string | null,
): EditorialTrack {
  const trimmed = typeof rawTrack === 'string' ? rawTrack.trim() : '';
  if (isEditorialTrack(trimmed)) return trimmed;
  return sectorCode === 'other' ? 'tools_faq' : 'industry';
}

export type SourceType = 'us_rss' | 'kr_rss' | 'finnhub' | 'sec_edgar' | 'opendart' | 'manual';

export type TriggerPattern =
  | 'cost_pressure'
  | 'supply_bottleneck'
  | 'capex_order'
  | 'regulation_shift'
  | 'none';

export interface CheckpointItem {
  label: string;
  status: CheckpointStatus;
  note: string;
}

export interface FollowupLogItem {
  date: string;
  tag: string;
  note: string;
}

export interface CompanyProfileRow {
  label: string;
  value: string;
}

export interface CompanyProfile {
  oneLiner: string;
  rows: CompanyProfileRow[];
}

export const SIGNAL_TYPE_LABELS: Record<SignalType, string> = {
  contrarian: '역발상',
  bottleneck: '공급 병목',
  capex_order: '설비·수주',
  regulation_policy: '규제·반사이익',
};

export const IMPACT_DIRECTION_LABELS: Record<ImpactDirection, string> = {
  benefit: '수혜',
  pressure: '부담',
  watch: '관찰',
};

export const MARKET_SCOPE_LABELS: Record<MarketScope, string> = {
  US: '미국',
  KR: '한국',
  US_KR: '미국·한국',
  GLOBAL: '거시·글로벌',
};

export const THESIS_STATUS_LABELS: Record<ThesisStatus, string> = {
  watching: '관찰 중',
  playing_out: '적중·진행 중',
  revised: '수정됨',
  wrong: '빗나감(복기)',
  none: '상태 없음',
};

export const CHECKPOINT_STATUS_LABELS: Record<CheckpointStatus, string> = {
  ok: '양호',
  watch: '경계',
  broken: '위험',
};

/**
 * Formats ASCII-only exchange + ticker badge for monospace UI chips
 * (e.g., KR -> 'KRX 009150', US -> 'US AAPL', GLOBAL + 'TSE:6981' -> 'TSE 6981').
 */
export function formatCompanyTickerBadge(company: {
  market: CompanyMarket;
  ticker: string;
  tvSymbol?: string | null;
}): string {
  const ticker = typeof company?.ticker === 'string' ? company.ticker.trim() : '';
  if (company?.market === 'KR') return `KRX ${ticker}`;
  if (company?.market === 'US') return `US ${ticker}`;
  const exchange =
    typeof company?.tvSymbol === 'string' && company.tvSymbol.includes(':')
      ? company.tvSymbol.split(':')[0]?.trim().toUpperCase()
      : '';
  return `${exchange || 'GLOBAL'} ${ticker}`;
}

export function formatListedMarketLabel(company: {
  market: CompanyMarket;
  tvSymbol?: string | null;
}): string {
  if (company?.market === 'KR') return '한국 상장사';
  if (company?.market === 'US') return '미국 상장사';
  const exchange =
    typeof company?.tvSymbol === 'string' && company.tvSymbol.includes(':')
      ? company.tvSymbol.split(':')[0]?.trim().toUpperCase()
      : '';
  switch (exchange) {
    case 'TSE':
    case 'TYO':
      return '일본 상장사';
    case 'TWSE':
    case 'TPEX':
      return '대만 상장사';
    case 'HKEX':
      return '홍콩 상장사';
    case 'SZSE':
    case 'SSE':
      return '중국 상장사';
    case 'EURONEXT':
    case 'EPA':
    case 'XETR':
    case 'XETRA':
    case 'LSE':
      return '유럽 상장사';
    case 'TADAWUL':
      return '사우디 상장사';
    default:
      return '해외 상장사';
  }
}

export function slugify(input: string, fallbackPrefix = 'item'): string {
  const raw = typeof input === 'string' ? input : '';
  const cleaned = raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72)
    .replace(/[\uD800-\uDBFF]$/, '')
    .replace(/-+$/g, '');

  if (cleaned.length >= 2) return cleaned;
  const safePrefix =
    (typeof fallbackPrefix === 'string' ? fallbackPrefix : '')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item';
  return `${safePrefix}-${Date.now().toString(36)}`;
}

export interface SectorCountItem {
  sectorCode: SectorCode;
}

export interface DonutSliceCount {
  sectorCode: SectorCode;
  count: number;
  ratio: number;
}

/**
 * 도넛 차트와 우측 통합 피드가 100% 동일한 항목 목록에서 집계되도록 보장하는 단일 순수 함수.
 */
export function aggregateSectorCounts(items: readonly SectorCountItem[]): {
  total: number;
  bySector: Map<SectorCode, DonutSliceCount>;
} {
  const counts = new Map<SectorCode, number>();
  for (const code of SECTOR_CODES) {
    counts.set(code, 0);
  }
  const safeItems = Array.isArray(items) ? items : [];
  let total = 0;
  for (const item of safeItems) {
    if (!item || typeof item !== 'object') continue;
    const code = SECTOR_CODES.includes(item.sectorCode) ? item.sectorCode : 'other';
    counts.set(code, (counts.get(code) ?? 0) + 1);
    total += 1;
  }
  const bySector = new Map<SectorCode, DonutSliceCount>();
  for (const code of SECTOR_CODES) {
    const count = counts.get(code) ?? 0;
    bySector.set(code, {
      sectorCode: code,
      count,
      ratio: total > 0 ? count / total : 0,
    });
  }
  return { total, bySector };
}
