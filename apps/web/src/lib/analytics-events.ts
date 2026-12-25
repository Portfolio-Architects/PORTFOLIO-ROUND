import type { BirthTierId, LifeAxisId, LifeEndReason, RegionId, WealthBandId } from './investor-life/types.js';
import type { TelemetryReactionCode } from './investor-life/telemetry-schema.js';
import type { ToolId } from './tools/ranking-stats.js';
import type { ToolGrade } from './tools/us-stock-tax.js';
import type { ReverseLimitMode, ReverseSellScenario } from './tools/us-stock-tax-reverse.js';

/**
 * Must stay identical to `GA4_IGNORE_STORAGE_KEY` in `@second-order/shared`
 * (kept literal here so client calculator/game chunks do not pull shared text tables).
 */
export const CLIENT_GA4_IGNORE_STORAGE_KEY = 'round-ga-ignore';

export type Ga4ParamValue = string | number | boolean;
export type Ga4EventParams = Record<string, Ga4ParamValue | null | undefined>;

export type LifeBirthRollType = 'initial' | 'reroll' | 'restart_playing' | 'play_again';
export type LifeMilestoneKey = 'turn_3' | 'age_20' | 'age_40' | 'age_60' | 'age_80';
export type TopPercentileBand = 'top_10' | 'top_25' | 'top_50' | 'bottom_50';
export type SubmitResultStatus = 'recorded' | 'duplicate' | 'limited' | 'error';
export type ShareMethod =
  | 'copy_text'
  | 'copy_link'
  | 'download_png'
  | 'native_share'
  | 'native_share_image';
export type AnalyticsToolId =
  | ToolId
  | 'dividend-tax'
  | 'us-etf-real-cost'
  | 'productive-isa'
  | 'dependent-1m-check';

export type ShareSurface =
  | 'investor_life'
  | 'us_stock_tax'
  | 'tax_saving_accounts'
  | 'dividend_tax'
  | 'us_etf_real_cost'
  | 'productive_isa'
  | 'dependent_1m_check'
  | 'briefing'
  | 'home';
export type ChallengeOutcome = 'win' | 'tie' | 'loss';
export type ToolInteractTrigger =
  | 'slider'
  | 'input'
  | 'mode_switch'
  | 'strategy_toggle'
  | 'preset'
  | 'salary_bracket'
  | 'withdrawal_mode'
  | 'strategy_select'
  | 'advanced_toggle'
  | 'lot_edit';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

const VALID_GA4_EVENT_NAME_RE = /^[a-z][a-z0-9_]{0,39}$/;
const MAX_GA4_STRING_LEN = 100;

function isLocalOrPreviewHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  return (
    !normalized ||
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.pages.dev')
  );
}

function isOwnerIgnored(): boolean {
  try {
    return window.localStorage.getItem(CLIENT_GA4_IGNORE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function sanitizeEventParams(
  params?: Ga4EventParams,
): Record<string, string | number> | undefined {
  if (!params || typeof params !== 'object' || Array.isArray(params)) return undefined;
  const cleaned: Record<string, string | number> = {};
  let count = 0;
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'boolean') {
      cleaned[key] = value ? 1 : 0;
      count += 1;
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value)) continue;
      cleaned[key] = value === 0 ? 0 : value;
      count += 1;
    } else if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) continue;
      let clipped = trimmed.slice(0, MAX_GA4_STRING_LEN);
      if (
        clipped.length > 0 &&
        clipped.charCodeAt(clipped.length - 1) >= 0xd800 &&
        clipped.charCodeAt(clipped.length - 1) <= 0xdbff
      ) {
        clipped = clipped.slice(0, -1);
      }
      if (!clipped) continue;
      cleaned[key] = clipped;
      count += 1;
    }
  }
  return count > 0 ? cleaned : undefined;
}

/**
 * Safely dispatches a GA4 custom event on production visitor sessions.
 * Respects localhost/pages.dev exclusions, webdriver sessions, and owner `round-ga-ignore`.
 */
export function trackGa4Event(eventName: string, params?: Ga4EventParams): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof eventName !== 'string' || !VALID_GA4_EVENT_NAME_RE.test(eventName)) return false;

  try {
    const hostname = window.location?.hostname ?? '';
    if (isLocalOrPreviewHost(hostname)) return false;
    if (window.navigator?.webdriver === true) return false;
    if (isOwnerIgnored()) return false;
    if (typeof window.gtag !== 'function') return false;

    const cleaned = sanitizeEventParams(params);
    if (cleaned) {
      window.gtag('event', eventName, cleaned);
    } else {
      window.gtag('event', eventName);
    }
    return true;
  } catch {
    return false;
  }
}

export function toBirthDecade(birthYear: number): number {
  if (!Number.isFinite(birthYear)) return 0;
  const decade = Math.floor(birthYear / 10) * 10;
  return decade === 0 ? 0 : decade;
}

export function toTopPercentileBand(topPercentile: number): TopPercentileBand {
  if (!Number.isFinite(topPercentile)) return 'bottom_50';
  if (topPercentile <= 10) return 'top_10';
  if (topPercentile <= 25) return 'top_25';
  if (topPercentile <= 50) return 'top_50';
  return 'bottom_50';
}

const LIFE_AGE_MILESTONES: ReadonlyArray<{ key: Exclude<LifeMilestoneKey, 'turn_3'>; age: number }> = [
  { key: 'age_20', age: 20 },
  { key: 'age_40', age: 40 },
  { key: 'age_60', age: 60 },
  { key: 'age_80', age: 80 },
];

/**
 * Returns newly crossed funnel milestones for a single `/investor-life` turn,
 * mutating `sentMilestones` so each milestone fires at most once per run.
 */
export function collectCrossedLifeMilestones(
  nextTurnCount: number,
  nextAge: number,
  sentMilestones: Set<LifeMilestoneKey>,
): LifeMilestoneKey[] {
  const crossed: LifeMilestoneKey[] = [];
  if (nextTurnCount >= 3 && !sentMilestones.has('turn_3')) {
    sentMilestones.add('turn_3');
    crossed.push('turn_3');
  }
  for (const item of LIFE_AGE_MILESTONES) {
    if (nextAge >= item.age && !sentMilestones.has(item.key)) {
      sentMilestones.add(item.key);
      crossed.push(item.key);
    }
  }
  return crossed;
}

export function trackLifeMilestonesForTurn(
  nextTurnCount: number,
  nextAge: number,
  birthTier: BirthTierId,
  sentMilestones: Set<LifeMilestoneKey>,
): LifeMilestoneKey[] {
  const crossed = collectCrossedLifeMilestones(nextTurnCount, nextAge, sentMilestones);
  for (const milestone of crossed) {
    trackLifeMilestone({ milestone, age: nextAge, turnCount: nextTurnCount, birthTier });
  }
  return crossed;
}

export function trackLifeBirthRoll(params: {
  rollType: LifeBirthRollType;
  birthTier: BirthTierId;
  birthYear: number;
  birthRegion: RegionId;
}): boolean {
  return trackGa4Event('life_birth_roll', {
    roll_type: params.rollType,
    birth_tier: params.birthTier,
    birth_decade: toBirthDecade(params.birthYear),
    birth_region: params.birthRegion,
  });
}

export function trackLifePlayStart(params: {
  birthTier: BirthTierId;
  birthYear: number;
  birthRegion: RegionId;
  isReplay: boolean;
  fromSeed: boolean;
  fromChallenge?: boolean;
}): boolean {
  return trackGa4Event('life_play_start', {
    birth_tier: params.birthTier,
    birth_decade: toBirthDecade(params.birthYear),
    birth_region: params.birthRegion,
    is_replay: params.isReplay,
    from_seed: params.fromSeed,
    from_challenge: params.fromChallenge,
  });
}

export function trackLifeMilestone(params: {
  milestone: LifeMilestoneKey;
  age: number;
  turnCount: number;
  birthTier: BirthTierId;
}): boolean {
  return trackGa4Event('life_milestone', {
    milestone: params.milestone,
    age: Math.max(0, Math.round(params.age)),
    turn_count: Math.max(0, Math.round(params.turnCount)),
    birth_tier: params.birthTier,
  });
}

export function trackLifeAbandon(params: {
  age: number;
  turnCount: number;
  birthTier: BirthTierId;
  birthYear: number;
}): boolean {
  return trackGa4Event('life_abandon', {
    age: Math.max(0, Math.round(params.age)),
    turn_count: Math.max(0, Math.round(params.turnCount)),
    birth_tier: params.birthTier,
    birth_decade: toBirthDecade(params.birthYear),
    transport_type: 'beacon',
  });
}

export function trackLifeComplete(params: {
  birthTier: BirthTierId;
  birthYear: number;
  finalAge: number;
  turnCount: number;
  endReason: LifeEndReason;
  wealthBand: WealthBandId;
  lifeAxis: LifeAxisId;
  estimatedTopPercentile: number;
  fromChallenge?: boolean;
  challengeOutcome?: ChallengeOutcome;
}): boolean {
  return trackGa4Event('life_complete', {
    birth_tier: params.birthTier,
    birth_decade: toBirthDecade(params.birthYear),
    final_age: Math.max(0, Math.round(params.finalAge)),
    turn_count: Math.max(0, Math.round(params.turnCount)),
    end_reason: params.endReason,
    wealth_band: params.wealthBand,
    life_axis: params.lifeAxis,
    top_percentile_band: toTopPercentileBand(params.estimatedTopPercentile),
    from_challenge: params.fromChallenge,
    challenge_outcome: params.challengeOutcome,
  });
}

export function trackLifeEndingReaction(params: {
  reactionCode: TelemetryReactionCode;
  lifeAxis: LifeAxisId;
  endReason: LifeEndReason;
}): boolean {
  return trackGa4Event('life_ending_reaction', {
    reaction_code: params.reactionCode,
    life_axis: params.lifeAxis,
    end_reason: params.endReason,
  });
}

export function trackLifeStatsSubmit(params: {
  birthTier: BirthTierId;
  lifeAxis: LifeAxisId;
  wealthBand: WealthBandId;
  status: SubmitResultStatus;
}): boolean {
  return trackGa4Event('life_stats_submit', {
    birth_tier: params.birthTier,
    life_axis: params.lifeAxis,
    wealth_band: params.wealthBand,
    status: params.status,
  });
}

export function trackLifeShare(params: {
  method: ShareMethod;
  lifeAxis: LifeAxisId;
  birthTier: BirthTierId;
  wealthBand: WealthBandId;
  hasChallengeLink?: boolean;
}): boolean {
  return trackGa4Event('share', {
    method: params.method,
    content_type: 'investor_life',
    item_id: params.lifeAxis,
    birth_tier: params.birthTier,
    wealth_band: params.wealthBand,
    has_challenge_link: params.hasChallengeLink,
  });
}

export function trackToolFirstInteract(
  toolId: AnalyticsToolId,
  trigger: ToolInteractTrigger,
  options?: { fromShare?: boolean },
): boolean {
  return trackGa4Event('tool_first_interact', {
    tool_id: toolId,
    trigger,
    from_share: options?.fromShare,
  });
}

export function trackToolOptionSelect(params: {
  toolId: AnalyticsToolId;
  optionGroup: string;
  optionValue: string;
  enabled?: boolean;
  mode?: 'simple' | 'precision' | 'reverse';
}): boolean {
  return trackGa4Event('tool_option_select', {
    tool_id: params.toolId,
    option_group: params.optionGroup,
    option_value: params.optionValue,
    enabled: params.enabled,
    mode: params.mode,
  });
}

export function trackToolRankingSubmit(params: {
  toolId: ToolId;
  grade: ToolGrade;
  strategyCode: string;
  profileBand: string;
  status: SubmitResultStatus;
}): boolean {
  return trackGa4Event('tool_ranking_submit', {
    tool_id: params.toolId,
    grade: params.grade,
    strategy_code: params.strategyCode,
    profile_band: params.profileBand,
    status: params.status,
  });
}

export function trackToolShare(params: {
  toolId: AnalyticsToolId;
  method: ShareMethod;
  grade: ToolGrade;
  strategyCode: string;
  hasChallengeLink?: boolean;
}): boolean {
  return trackGa4Event('share', {
    method: params.method,
    content_type: 'tool_result',
    item_id: params.toolId,
    grade: params.grade,
    strategy_code: params.strategyCode,
    has_challenge_link: params.hasChallengeLink,
  });
}

export function trackBriefingShare(params: {
  slug: string;
  sectorCode: string;
  method: ShareMethod;
}): boolean {
  return trackGa4Event('share', {
    method: params.method,
    content_type: 'briefing_summary',
    item_id: params.slug,
    sector_code: params.sectorCode,
  });
}

export function trackHomeSectorShare(params: {
  period: string;
  leaderTicker?: string | null;
  method: ShareMethod;
}): boolean {
  return trackGa4Event('share', {
    method: params.method,
    content_type: 'home_sector_flow',
    item_id: params.period,
    leader_ticker: params.leaderTicker ?? undefined,
  });
}

export function trackShareLanding(params: {
  surface: ShareSurface;
  shareKind: string;
  sharedRefId?: string;
}): boolean {
  return trackGa4Event('share_landing', {
    surface: params.surface,
    share_kind: params.shareKind,
    shared_ref_id: params.sharedRefId,
  });
}

export function trackShareEngage(params: {
  surface: ShareSurface;
  shareKind: string;
  action: string;
  challengeOutcome?: ChallengeOutcome;
  useBeacon?: boolean;
}): boolean {
  return trackGa4Event('share_engage', {
    surface: params.surface,
    share_kind: params.shareKind,
    action: params.action,
    challenge_outcome: params.challengeOutcome,
    ...(params.useBeacon ? { transport_type: 'beacon' } : {}),
  });
}

export function trackToolReverseShare(params: {
  limitMode: ReverseLimitMode;
  scenario: ReverseSellScenario;
}): boolean {
  return trackGa4Event('share', {
    method: 'copy_text',
    content_type: 'tool_reverse_plan',
    item_id: 'us-stock-tax',
    limit_mode: params.limitMode,
    scenario: params.scenario,
  });
}

export function trackToolNextClick(fromToolId: AnalyticsToolId, toToolId: AnalyticsToolId): boolean {
  return trackGa4Event('tool_next_click', {
    from_tool_id: fromToolId,
    to_tool_id: toToolId,
  });
}

export type BriefingReadDepthPct = 50 | 90;
export type BriefingBridgeTargetType = 'tool' | 'related' | 'followup';
export type ToolBriefingTargetType = 'faq_briefing' | 'investor_life' | 'research';

function sanitizeAnalyticsHref(raw: string): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).pathname || '/';
    } catch {
      return '';
    }
  }
  const qIdx = trimmed.indexOf('?');
  return (qIdx >= 0 ? trimmed.slice(0, qIdx) : trimmed).trim();
}

export function trackBriefingReadDepth(params: {
  slug: string;
  depthPct: BriefingReadDepthPct;
  track?: string;
}): boolean {
  return trackGa4Event('briefing_read_depth', {
    slug: params.slug,
    depth_pct: params.depthPct,
    track: params.track,
  });
}

export function trackBriefingBridgeClick(params: {
  slug: string;
  targetType: BriefingBridgeTargetType;
  targetHref: string;
}): boolean {
  return trackGa4Event('briefing_bridge_click', {
    slug: params.slug,
    target_type: params.targetType,
    target_href: sanitizeAnalyticsHref(params.targetHref),
  });
}

export function trackToolBriefingClick(params: {
  toolId: AnalyticsToolId;
  targetType: ToolBriefingTargetType;
  targetHref: string;
}): boolean {
  return trackGa4Event('tool_briefing_click', {
    tool_id: params.toolId,
    target_type: params.targetType,
    target_href: sanitizeAnalyticsHref(params.targetHref),
  });
}
