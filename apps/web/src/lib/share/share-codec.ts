import {
  resolveCountryId,
  resolveEffectiveAvatar,
  sanitizeAvatarCustomization,
} from '../investor-life/avatar-diorama.js';
import type { LifeSimState } from '../investor-life/types.js';
import {
  clampShareInt,
  cleanShareOrigin,
  type InvestorLifeChallengeShare,
} from './share-codec-core.js';

export {
  ACCOUNT_PRESET_SHARE_LABELS,
  buildBriefingShareUrl,
  buildHomeSectorFlowShareUrl,
  buildTaxSavingAccountsShareUrl,
  buildUsStockTaxShareUrl,
  cleanShareOrigin,
  computeChallengeOutcome,
  FLOW_PERIOD_LABELS,
  formatSignedPct,
  type BriefingShareRef,
  type HomeSectorFlowShare,
  type InvestorLifeChallengeShare,
  type TaxSavingAccountsScorecardShare,
  type UsStockTaxScorecardShare,
} from './share-codec-core.js';

export function buildInvestorLifeChallengeFromState(
  state: LifeSimState,
): InvestorLifeChallengeShare | null {
  if (!state.result) return null;
  return {
    kind: 'investor_life',
    seed: clampShareInt(state.profile.seed, 1, 4_294_967_295),
    countryId: resolveCountryId(state.profile.countryId),
    lifeAxis: state.result.openEnding.lifeAxis,
    wealthBand: state.result.openEnding.wealthBand,
    finalAge: clampShareInt(state.result.finalAge, 1, 150),
    finalNetWorthMan: clampShareInt(state.result.finalNetWorthMan, -500_000, 50_000_000),
    topPercentile: clampShareInt(state.result.estimatedTopPercentile, 1, 99),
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
    const cleanAvatar = sanitizeAvatarCustomization(challenge.avatar);
    sp.set('ag', cleanAvatar.gender);
    sp.set('ah', cleanAvatar.hair);
    sp.set('af', cleanAvatar.faceDetail);
  }
  return `${base}?${sp.toString()}`;
}
