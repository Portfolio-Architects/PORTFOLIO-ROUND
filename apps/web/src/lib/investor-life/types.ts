export type CohortId =
  | 'gen_x_industrial'
  | 'imf_dotcom'
  | 'millennial_yeonkkeul'
  | 'gen_z_ai';

export type RegionId =
  | 'seoul_gangnam'
  | 'seoul_other'
  | 'metro_suburb'
  | 'regional_metro'
  | 'rural_town';

export type BirthTierId = 'top5' | 'upper' | 'middle' | 'lower' | 'bottom10';

export type TraitId =
  | 'number_sense'
  | 'competitive'
  | 'cautious'
  | 'social'
  | 'stamina'
  | 'curious';

export type CareerId =
  | 'student'
  | 'conglomerate'
  | 'tech_it'
  | 'sme_office'
  | 'public_servant'
  | 'professional'
  | 'startup_founder'
  | 'fulltime_trader'
  | 'freelancer'
  | 'retired';

export type HousingStatus = 'parents' | 'monthly_rent' | 'jeonse' | 'owner';

export type MarketRegime = 'expansion' | 'sideways' | 'correction' | 'crash' | 'rate_shock';

export type EndingCategory = 'general' | 'special' | 'hidden';

export type EndingId =
  // Hidden (5)
  | 'early_fire_quiet'
  | 'bottom_comeback_compound'
  | 'childhood_shareholder_50y'
  | 'margin_night_bankrupt'
  | 'fulltime_trader_solitude'
  // Era / Region Special (7)
  | 'imf_survivor_builder'
  | 'regional_to_seoul_roots'
  | 'hometown_compound_freedom'
  | 'gangnam_own_pace'
  | 'yeonkkeul_wave_survivor'
  | 'genz_us_ai_builder'
  | 'suburb_commuter_pillar'
  // General (16)
  | 'health_cost_retirement'
  | 'startup_game_changer'
  | 'high_birth_slipped'
  | 'high_birth_steward'
  | 'scam_proof_defender'
  | 'three_crash_survivor'
  | 'dividend_pension_retiree'
  | 'stock_focus_renter'
  | 'debt_free_home_peace'
  | 'career_salary_climber'
  | 'public_servant_steady'
  | 'late_bloomer_40s'
  | 'family_and_time_first'
  | 'ordinary_salary_billion'
  | 'safety_deposit_citizen'
  | 'steady_ordinary_life';

export interface PortfolioAllocation {
  cashPct: number;
  krStockPct: number;
  usStockPct: number;
  highRiskPct: number;
}

export interface LifeStats {
  career: number;
  literacy: number;
  happiness: number;
  health: number;
}

export interface BirthProfile {
  seed: number;
  birthYear: number;
  cohortId: CohortId;
  cohortLabel: string;
  birthRegion: RegionId;
  birthRegionLabel: string;
  birthCityName: string;
  incomeDecile: number;
  birthTier: BirthTierId;
  birthTierLabel: string;
  birthPercentileLabel: string;
  trait: TraitId;
  traitLabel: string;
  traitSummary: string;
  rarityPct: number;
}

export interface YearlyMarketData {
  year: number;
  isHistorical: boolean;
  regime: MarketRegime;
  eraTag: string;
  kospiPct: number;
  usStockKrwPct: number;
  highRiskPct: number;
  housingPct: number;
  depositRatePct: number;
  loanRatePct: number;
  inflationPct: number;
  headline: string;
}

export type EventCategory = 'youth' | 'career' | 'market' | 'life';

export interface EventChoiceEffect {
  cashDeltaMan?: number;
  krStockDeltaMan?: number;
  usStockDeltaMan?: number;
  highRiskDeltaMan?: number;
  debtDeltaMan?: number;
  incomeDeltaMan?: number;
  incomeMultiplier?: number;
  livingCostDeltaMan?: number;
  statsDelta?: Partial<LifeStats>;
  setCareer?: CareerId;
  setCareerTitle?: string;
  setRegion?: RegionId;
  setHousing?: HousingStatus;
  buyHome?: {
    priceMultiplier?: number;
    ltvRatio?: number;
    isYeonkkeul?: boolean;
  };
  sellHome?: boolean;
  setAllocation?: Partial<PortfolioAllocation>;
  addFlags?: string[];
  removeFlags?: string[];
  addChildhoodHabit?: string;
  incrementScamsDodged?: number;
  triggerEarlyFire?: boolean;
  milestoneTag?: string;
  outcomeText?: string;
}

export interface LifeEventChoice {
  id: string;
  label: string | ((state: LifeSimState, market: YearlyMarketData) => string);
  detail: string;
  unlockLabel?: string;
  isSpecial?: boolean;
  condition?: (state: LifeSimState, market: YearlyMarketData) => boolean;
  effect:
    | EventChoiceEffect
    | ((state: LifeSimState, market: YearlyMarketData) => EventChoiceEffect);
}

export interface DeclarativeEventAuditMeta {
  minYear?: number;
  maxYear?: number;
  regions?: RegionId[];
  careers?: CareerId[];
  housing?: HousingStatus[];
  regimes?: MarketRegime[];
  requireFlags?: string[];
  forbidFlags?: string[];
  minStats?: Partial<LifeStats>;
  minNetWorthMan?: number;
  maxNetWorthMan?: number;
}

export interface LifeEventDefinition {
  id: string;
  category: EventCategory;
  minAge: number;
  maxAge: number;
  priority?: number;
  selectionWeight?: number;
  declarativeAudit?: DeclarativeEventAuditMeta;
  title: string | ((state: LifeSimState, market: YearlyMarketData) => string);
  description: string | ((state: LifeSimState, market: YearlyMarketData) => string);
  condition?: (state: LifeSimState, market: YearlyMarketData) => boolean;
  choices: LifeEventChoice[];
}

export interface ChronicleEntry {
  age: number;
  year: number;
  eventId: string;
  eventTitle: string;
  choiceLabel: string;
  outcomeText: string;
  netWorthMan: number;
  isMilestone: boolean;
  milestoneTag?: string;
  statDeltas: LifeStats;
}

export interface NetWorthPoint {
  age: number;
  year: number;
  netWorthMan: number;
  financialAssetsMan: number;
  homeEquityMan: number;
  baselineNetWorthMan: number;
  regime: MarketRegime;
  milestoneLabel?: string;
}

export type LifeEndReason = 'retirement_60' | 'early_fire' | 'bankruptcy' | 'health_crisis';

export interface EndingDefinition {
  id: EndingId;
  category: EndingCategory;
  categoryLabel: string;
  title: string;
  summary: string;
  narrative: string;
  unlockHint: string;
}

export interface ButterflyImpact {
  habit: string;
  impact: string;
}

export interface LifeSimResult {
  ending: EndingDefinition;
  endReason: LifeEndReason;
  finalAge: number;
  finalYear: number;
  finalNetWorthMan: number;
  peakNetWorthMan: number;
  finalFinancialAssetsMan: number;
  finalHomeEquityMan: number;
  finalDebtMan: number;
  sameTierBaselineMan: number;
  estimatedTopPercentile: number;
  peerComparisonLine: string;
  butterflyEffects: ButterflyImpact[];
  keyMilestones: ChronicleEntry[];
}

export interface LifeSimState {
  profile: BirthProfile;
  rngState: number;
  phase: 'birth' | 'playing' | 'ended';
  age: number;
  year: number;
  currentRegion: RegionId;
  career: CareerId;
  careerTitle: string;
  housing: HousingStatus;
  stats: LifeStats;
  lastStatDeltas: LifeStats;
  cashMan: number;
  krStockMan: number;
  usStockMan: number;
  highRiskMan: number;
  homeValueMan: number;
  mortgageDebtMan: number;
  mortgageRatePct: number;
  otherDebtMan: number;
  annualIncomeMan: number;
  annualLivingCostMan: number;
  allocation: PortfolioAllocation;
  flags: string[];
  seenEventIds: string[];
  crashesSurvived: number;
  scamsDodged: number;
  homeOwnedYears: number;
  childhoodHabits: string[];
  currentMarket: YearlyMarketData;
  currentEvent: LifeEventDefinition | null;
  lastFeedback: string | null;
  chronicle: ChronicleEntry[];
  netWorthHistory: NetWorthPoint[];
  endReason: LifeEndReason | null;
  result: LifeSimResult | null;
}
