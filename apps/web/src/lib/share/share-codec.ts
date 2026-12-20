import { resolveStoredAvatarFromState } from '../investor-life/avatar-birth-core.js';
import { sanitizeAvatarCustomization } from '../investor-life/avatar-catalog.js';
import { resolveCountryId } from '../investor-life/diorama-country.js';
import type { LifeSimState } from '../investor-life/types.js';
import {
  clampShareInt,
  cleanShareOrigin,
  formatInvestorLifeChallengeUrl,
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
  if (!state?.result || !state.profile) return null;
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
    avatar: resolveStoredAvatarFromState(state),
  };
}

export function buildInvestorLifeChallengeUrl(
  origin: string,
  input: InvestorLifeChallengeShare | LifeSimState,
): string {
  const base = `${cleanShareOrigin(origin)}/investor-life`;
  if (!input || typeof input !== 'object') return base;
  const challenge = 'kind' in input ? input : buildInvestorLifeChallengeFromState(input);
  if (!challenge) return base;
  return formatInvestorLifeChallengeUrl(
    origin,
    challenge.avatar
      ? { ...challenge, avatar: sanitizeAvatarCustomization(challenge.avatar) }
      : challenge,
  );
}
