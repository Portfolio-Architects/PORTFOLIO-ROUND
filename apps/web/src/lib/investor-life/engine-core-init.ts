import { createInitialEvolvedAppearance } from './avatar-diorama.js';
import { BIRTH_TIER_META, CAREER_LABELS, generateBirthProfile } from './birth.js';
import { computeBirthInitialStats } from './birth-preview.js';
import { createEmptyLedger } from './cumulative-ledger.js';
import { getAdaptiveCityLabel } from './era-birth-helpers.js';
import { resolveMarketYear } from './market-timeline-core.js';
import { createInitialRelationships } from './relationships.js';
import { createEmptyHabitTraces } from './stage-reaction.js';
import type { BirthProfile, LifeFeedEntry, LifeSimState, LifeStats } from './types.js';
import {
  cleanMan,
  computeSameTierBaselineMan,
  DEFAULT_ALLOCATION,
  withUpdatedSnapshots,
} from './engine-core-helpers.js';
import { selectNextEvent } from './engine-core-selection.js';

export function createInitialLifeState(seed?: number): LifeSimState {
  const { profile, nextRngState } = generateBirthProfile(seed);
  return buildLifeStateFromProfile(profile, nextRngState, 'birth');
}

export function buildLifeStateFromProfile(
  profile: BirthProfile,
  rngInput: number,
  phase: 'birth' | 'playing' = 'playing',
): LifeSimState {
  const tierMeta = BIRTH_TIER_META[profile.birthTier];

  const stats: LifeStats = computeBirthInitialStats(profile);

  const startAge = 0;
  const startYear = profile.birthYear;
  const { market, nextRngState: rngAfterMarket } = resolveMarketYear(
    startYear,
    'sideways',
    rngInput,
  );

  const initialCash = cleanMan(tierMeta.initialCashMan * 0.45);
  const baseLiving = cleanMan(2560 + tierMeta.baselineAnnualLivingDelta);
  const initialRelationships = createInitialRelationships(profile);
  const birthCityLabel = getAdaptiveCityLabel(profile.birthCityName, profile.birthYear);
  const initialFeed: LifeFeedEntry[] = [
    {
      id: `birth_0_${profile.seed}`,
      age: startAge,
      year: startYear,
      kind: 'opening',
      title: `${startYear}년 ${profile.characterName} 출생`,
      text: `${birthCityLabel}에서 삶이 시작됩니다. ${profile.familyBackdrop}`,
      tone: 'neutral',
    },
  ];

  const baseState: LifeSimState = {
    profile,
    rngState: rngAfterMarket,
    phase,
    turnMode: 'childhood_scene',
    childhoodScenesDone: 0,
    actionsRemaining: 0,
    usedActionIdsThisPeriod: [],
    recentHubActionIds: [],
    hubPeriodsCompleted: 0,
    cyclesSinceLastEvent: 0,
    relationships: initialRelationships,
    lifeFeed: initialFeed,
    age: startAge,
    year: startYear,
    turnCount: 0,
    currentRegion: profile.birthRegion,
    career: 'infant',
    careerTitle: CAREER_LABELS.infant,
    housing: 'parents',
    stats,
    lastStatDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
    investDepth: 0,
    bioAugmentLevel: 0,
    bioMaintenanceCostMan: 0,
    annualPensionMan: 0,
    reverseMortgageActive: false,
    pendingBankruptcyRehab: false,
    cashMan: initialCash,
    krStockMan: 0,
    usStockMan: 0,
    highRiskMan: 0,
    homeValueMan: 0,
    mortgageDebtMan: 0,
    mortgageRatePct: market.loanRatePct,
    otherDebtMan: 0,
    annualIncomeMan: 0,
    annualLivingCostMan: baseLiving,
    allocation: { ...DEFAULT_ALLOCATION },
    flags: [],
    seenEventIds: [],
    scheduledEvents: [],
    activeArcIds: [],
    lowestNetWorthMan: initialCash,
    crashesSurvived: 0,
    scamsDodged: 0,
    homeOwnedYears: 0,
    childhoodHabits: [],
    habitTraces: createEmptyHabitTraces(),
    currentMarket: market,
    currentEvent: null,
    lastFeedback: null,
    lastTransition: null,
    ledger: createEmptyLedger(),
    chronicle: [],
    netWorthHistory: [
      {
        age: startAge,
        year: startYear,
        netWorthMan: initialCash,
        financialAssetsMan: initialCash,
        homeEquityMan: 0,
        baselineNetWorthMan: computeSameTierBaselineMan(profile.birthTier, startAge),
        regime: market.regime,
      },
    ],
    evolvedAppearance: createInitialEvolvedAppearance('infant'),
    endReason: null,
    result: null,
  };

  const { event, nextRngState } = selectNextEvent(baseState, market, rngAfterMarket);
  return withUpdatedSnapshots({
    ...baseState,
    rngState: nextRngState,
    currentEvent: event,
  });
}

export function startPlayingLife(state: LifeSimState): LifeSimState {
  if (state.phase === 'playing') return state;
  return {
    ...state,
    phase: 'playing',
  };
}
