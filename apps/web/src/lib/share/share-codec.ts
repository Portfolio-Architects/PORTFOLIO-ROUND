import type { ChallengeOutcome } from '../analytics-events.js';
import {
  resolveCountryId,
  resolveEffectiveAvatar,
  sanitizeAvatarCustomization,
} from '../investor-life/avatar-diorama.js';
import type {
  AvatarCustomization,
  CountryId,
  LifeAxisId,
  LifeEndReason,
  LifeSimState,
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

export function cleanShareOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, Math.round(val)));
}

export function formatSignedPct(value: number): string {
  const rounded = Math.round(value);
  if (rounded > 0) return `+${rounded}%`;
  if (rounded < 0) return `${rounded}%`;
  return '0%';
}

export function computeChallengeOutcome(
  myNetWorthMan: number,
  friendNetWorthMan: number,
): ChallengeOutcome {
  if (myNetWorthMan > friendNetWorthMan) return 'win';
  if (myNetWorthMan < friendNetWorthMan) return 'loss';
  return 'tie';
}

export function buildInvestorLifeChallengeFromState(
  state: LifeSimState,
): InvestorLifeChallengeShare | null {
  if (!state.result) return null;
  return {
    kind: 'investor_life',
    seed: clampInt(state.profile.seed, 1, 4_294_967_295),
    countryId: resolveCountryId(state.profile.countryId),
    lifeAxis: state.result.openEnding.lifeAxis,
    wealthBand: state.result.openEnding.wealthBand,
    finalAge: clampInt(state.result.finalAge, 1, 150),
    finalNetWorthMan: clampInt(state.result.finalNetWorthMan, -500_000, 50_000_000),
    topPercentile: clampInt(state.result.estimatedTopPercentile, 1, 99),
    endReason: state.result.endReason,
    avatar: resolveEffectiveAvatar(state),
  };
}

export function buildInvestorLifeChallengeUrl(
  origin: string,
  input: InvestorLifeChallengeShare | LifeSimState,
): string {
  const base = `${cleanShareOrigin(origin)}/investor-life`;
  const challenge = 'kind' in input ? input : buildInvestorLifeChallengeFromState(input);
  if (!challenge) return base;

  const sp = new URLSearchParams({
    seed: String(clampInt(challenge.seed, 1, 4_294_967_295)),
    la: challenge.lifeAxis,
    wb: challenge.wealthBand,
    fa: String(clampInt(challenge.finalAge, 1, 150)),
    nw: String(clampInt(challenge.finalNetWorthMan, -500_000, 50_000_000)),
    tp: String(clampInt(challenge.topPercentile, 1, 99)),
  });
  if (challenge.endReason) {
    sp.set('er', challenge.endReason);
  }
  if (challenge.countryId) {
    sp.set('cid', challenge.countryId);
  }
  if (challenge.avatar) {
    const cleanAvatar = sanitizeAvatarCustomization(challenge.avatar);
    sp.set('ag', cleanAvatar.gender);
    sp.set('ah', cleanAvatar.hair);
    sp.set('af', cleanAvatar.faceDetail);
  }
  return `${base}?${sp.toString()}`;
}

export function buildUsStockTaxShareUrl(
  origin: string,
  share: Omit<UsStockTaxScorecardShare, 'kind'>,
): string {
  const sp = new URLSearchParams({
    sh: '1',
    g: share.grade,
    d: String(clampInt(share.defenseRatePct, 0, 100)),
    st: share.strategyCode,
  });
  if (typeof share.topPercentile === 'number' && Number.isFinite(share.topPercentile)) {
    sp.set('tp', String(clampInt(share.topPercentile, 1, 99)));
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
    adv: String(clampInt(share.vsDirectPct, -99, 500)),
    y: String(clampInt(share.horizonYears, 3, 30)),
  });
  if (share.presetId) sp.set('pr', share.presetId);
  if (typeof share.topPercentile === 'number' && Number.isFinite(share.topPercentile)) {
    sp.set('tp', String(clampInt(share.topPercentile, 1, 99)));
  }
  return `${cleanShareOrigin(origin)}/tools/tax-saving-accounts?${sp.toString()}`;
}

export function buildBriefingShareUrl(origin: string, slug: string): string {
  return `${cleanShareOrigin(origin)}/briefings/${encodeURIComponent(slug)}?sh=1`;
}

export function buildHomeSectorFlowShareUrl(origin: string, period: SectorFlowPeriod): string {
  const safePeriod: SectorFlowPeriod =
    period === '1d' || period === '1w' || period === '1m' ? period : '1d';
  return `${cleanShareOrigin(origin)}/?sh=1&fp=${safePeriod}`;
}
