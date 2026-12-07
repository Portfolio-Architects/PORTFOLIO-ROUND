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
  // Hidden (13)
  | 'early_fire_quiet'
  | 'bottom_comeback_compound'
  | 'childhood_shareholder_50y'
  | 'margin_night_bankrupt'
  | 'fulltime_trader_solitude'
  | 'arc_startup_exit'
  | 'arc_contrarian_cycle_master'
  | 'quiet_millionaire_minimalist'
  | 'phoenix_debt_comeback'
  | 'arc_conviction_tenbagger'
  | 'multi_cycle_all_weather'
  | 'angel_network_patron'
  | 'solo_global_nomad'
  // Era / Region / Arc Special (16)
  | 'imf_survivor_builder'
  | 'regional_to_seoul_roots'
  | 'hometown_compound_freedom'
  | 'gangnam_own_pace'
  | 'yeonkkeul_wave_survivor'
  | 'genz_us_ai_builder'
  | 'suburb_commuter_pillar'
  | 'arc_reconstruction_jackpot'
  | 'arc_global_dollar_settler'
  | 'arc_corporate_executive'
  | 'arc_family_shield_balance'
  | 'arc_solo_business_owner'
  | 'arc_cashflow_architect'
  | 'arc_second_act_master'
  | 'rural_return_homesteader'
  | 'multi_home_rent_landlord'
  // General (31)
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
  | 'steady_ordinary_life'
  | 'arc_startup_debt_closure'
  | 'arc_jeonse_trap_wipeout'
  | 'arc_returnee_restart'
  | 'arc_midlife_layoff_pivot'
  | 'arc_fomo_burnout_scar'
  | 'arc_family_burden_thin_retire'
  | 'arc_self_employed_squeeze'
  | 'arc_yield_trap_erosion'
  | 'arc_pivot_sunk_cost'
  | 'arc_value_trap_lesson'
  | 'freelance_craft_veteran'
  | 'knowledge_creator_author'
  | 'debt_recovery_rebuilder'
  | 'thin_retirement_working_60s'
  | 'inflation_eroded_saver';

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

export interface ScheduledArcEvent {
  eventId: string;
  arcId: string;
  targetAge: number;
  maxAge: number;
}

export interface ChoiceResolveContext {
  /** When true, stochastic bets return neutral surface preview without peeking at RNG roll */
  isPreview?: boolean;
  /** Quality-audit only: force deterministic outcome branch so both success & failure copy are audited */
  forceOutcome?: 'success' | 'failure';
}

export interface EventChoiceEffect {
  cashDeltaMan?: number;
  /** Explicit external cash inflow (bonus, severance, exit payout, inheritance) */
  windfallCashMan?: number;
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
  startArcId?: string;
  scheduleEvent?: {
    eventId: string;
    arcId: string;
    delayYears: number;
    windowYears?: number;
  };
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
    | ((
        state: LifeSimState,
        market: YearlyMarketData,
        ctx?: ChoiceResolveContext,
      ) => EventChoiceEffect);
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
  /** True for Stage 2~4 arc chapters that only fire when scheduled by a prior choice */
  isScheduledOnly?: boolean;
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
  scheduledEvents: ScheduledArcEvent[];
  activeArcIds: string[];
  lowestNetWorthMan: number;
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
