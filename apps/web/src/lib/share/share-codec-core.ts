import type { ChallengeOutcome } from '../analytics-events.js';
import type {
  AvatarCustomization,
  CountryId,
  LifeAxisId,
  LifeEndReason,
  WealthBandId,
} from '../investor-life/types.js';
import type { SectorFlowPeriod } from '../sector-flow.js';
import type { AccountPresetId, AccountStrategyCode } from '../tools/tax-saving-accounts.js';
import type { ToolGrade, UsStockStrategyCode } from '../tools/us-stock-tax.js';

export interface InvestorLifeChallengeShare {
  kind: 'investor_life';
  seed: number;
  countryId?: CountryId;
  lifeAxis: LifeAxisId;
  wealthBand: WealthBandId;
  finalAge: number;
  finalNetWorthMan: number;
  topPercentile: number;
  endReason?: LifeEndReason;
  avatar?: AvatarCustomization;
}

export interface UsStockTaxScorecardShare {
  kind: 'us_stock_tax';
  grade: ToolGrade;
  defenseRatePct: number;
  strategyCode: UsStockStrategyCode;
  topPercentile?: number;
}

export interface TaxSavingAccountsScorecardShare {
  kind: 'tax_saving_accounts';
  grade: ToolGrade;
  strategyCode: AccountStrategyCode;
  vsDirectPct: number;
  horizonYears: number;
  presetId?: AccountPresetId;
  topPercentile?: number;
}

export interface BriefingShareRef {
  kind: 'briefing';
  shared: true;
}

export interface HomeSectorFlowShare {
  kind: 'home_sector_flow';
  period: SectorFlowPeriod;
}

export const ACCOUNT_PRESET_SHARE_LABELS: Record<AccountPresetId, string> = {
  sp500: 'S&P500 적립',
  nasdaq100: '나스닥100 적립',
  us_dividend: '미국 배당성장',
};

export const FLOW_PERIOD_LABELS: Record<SectorFlowPeriod, string> = {
  '1d': '1일',
  '1w': '5일',
  '1m': '20일',
};

const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

export function cleanShareOrigin(origin: string): string {
  if (typeof origin !== 'string') return 'https://roundfolio.net';
  const trimmed = origin.trim().replace(/\/+$/, '');
  if (!trimmed || /[\p{Cc}]/u.test(trimmed) || LONE_SURROGATE_RE.test(trimmed)) {
    return 'https://roundfolio.net';
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !parsed.username &&
      !parsed.password &&
      parsed.origin &&
      parsed.origin !== 'null'
    ) {
      return parsed.origin;
    }
  } catch {
    // Reject non-HTTP(S) or malformed origins cleanly
  }
  return 'https://roundfolio.net';
}

export function clampShareInt(val: number, min: number, max: number): number {
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  if (!Number.isFinite(val)) return low === 0 ? 0 : low;
  const clamped = Math.min(high, Math.max(low, Math.round(val)));
  return clamped === 0 ? 0 : clamped;
}

export function formatSignedPct(value: number): string {
  if (!Number.isFinite(value)) return '0%';
  const rounded = Math.round(value);
  if (rounded > 0) return `+${rounded}%`;
  if (rounded < 0) return `${rounded}%`;
  return '0%';
}

export function computeChallengeOutcome(
  myNetWorthMan: number,
  friendNetWorthMan: number,
): ChallengeOutcome {
  if (!Number.isFinite(myNetWorthMan) || !Number.isFinite(friendNetWorthMan)) return 'tie';
  if (myNetWorthMan > friendNetWorthMan) return 'win';
  if (myNetWorthMan < friendNetWorthMan) return 'loss';
  return 'tie';
}

export function buildUsStockTaxShareUrl(
  origin: string,
  share: Omit<UsStockTaxScorecardShare, 'kind'>,
): string {
  const sp = new URLSearchParams({
    sh: '1',
    g: share.grade,
    d: String(clampShareInt(share.defenseRatePct, 0, 100)),
    st: share.strategyCode,
  });
  if (typeof share.topPercentile === 'number' && Number.isFinite(share.topPercentile)) {
    sp.set('tp', String(clampShareInt(share.topPercentile, 1, 99)));
  }
  return `${cleanShareOrigin(origin)}/tools/us-stock-tax?${sp.toString()}`;
}

export function buildTaxSavingAccountsShareUrl(
  origin: string,
  share: Omit<TaxSavingAccountsScorecardShare, 'kind'>,
): string {
  const sp = new URLSearchParams({
    sh: '1',
    g: share.grade,
    st: share.strategyCode,
    adv: String(clampShareInt(share.vsDirectPct, -99, 500)),
    y: String(clampShareInt(share.horizonYears, 3, 30)),
  });
  if (share.presetId) sp.set('pr', share.presetId);
  if (typeof share.topPercentile === 'number' && Number.isFinite(share.topPercentile)) {
    sp.set('tp', String(clampShareInt(share.topPercentile, 1, 99)));
  }
  return `${cleanShareOrigin(origin)}/tools/tax-saving-accounts?${sp.toString()}`;
}

export function buildBriefingShareUrl(origin: string, slug: string): string {
  const trimmed = typeof slug === 'string' ? slug.trim() : '';
  if (
    !trimmed ||
    trimmed === '.' ||
    trimmed === '..' ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    /[\p{Cc}\s]/u.test(trimmed) ||
    LONE_SURROGATE_RE.test(trimmed)
  ) {
    return `${cleanShareOrigin(origin)}/research`;
  }
  return `${cleanShareOrigin(origin)}/briefings/${encodeURIComponent(trimmed)}?sh=1`;
}

export function buildHomeSectorFlowShareUrl(origin: string, period: SectorFlowPeriod): string {
  const safePeriod: SectorFlowPeriod =
    period === '1d' || period === '1w' || period === '1m' ? period : '1d';
  return `${cleanShareOrigin(origin)}/?sh=1&fp=${safePeriod}`;
}

export function formatInvestorLifeChallengeUrl(
  origin: string,
  challenge: InvestorLifeChallengeShare,
): string {
  const base = `${cleanShareOrigin(origin)}/investor-life`;
  const sp = new URLSearchParams({
    seed: String(clampShareInt(challenge.seed, 1, 4_294_967_295)),
    la: challenge.lifeAxis,
    wb: challenge.wealthBand,
    fa: String(clampShareInt(challenge.finalAge, 1, 150)),
    nw: String(clampShareInt(challenge.finalNetWorthMan, -500_000, 50_000_000)),
    tp: String(clampShareInt(challenge.topPercentile, 1, 99)),
  });
  if (challenge.endReason) {
    sp.set('er', challenge.endReason);
  }
  if (challenge.countryId) {
    sp.set('cid', challenge.countryId);
  }
  if (challenge.avatar) {
    sp.set('ag', challenge.avatar.gender);
    sp.set('ah', challenge.avatar.hair);
    sp.set('af', challenge.avatar.faceDetail);
  }
  return `${base}?${sp.toString()}`;
}
