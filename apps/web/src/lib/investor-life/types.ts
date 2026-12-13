export type CohortId =
  | 'colonial_dawn'
  | 'war_reconstruct'
  | 'baby_boom_miracle'
  | 'gen_x_industrial'
  | 'imf_dotcom'
  | 'millennial_yeonkkeul'
  | 'gen_z_ai'
  | 'gen_alpha_cyber';

export type EraPhase =
  | 'pre_market_colonial'
  | 'liberation_war'
  | 'industrial_early'
  | 'modern_korea'
  | 'near_future_ai'
  | 'far_future_bio';

export type InvestDepthTier = 'everyday' | 'practical' | 'deep';

export type LifeAxisId =
  | 'ordinary_steady'
  | 'family_warmth'
  | 'home_roots'
  | 'career_craft'
  | 'compound_investor'
  | 'entrepreneur_builder'
  | 'crisis_survivor'
  | 'minimal_freedom'
  | 'late_care_giver'
  | 'bio_longevity';

export type WealthBandId =
  | 'debt'
  | 'under_1eok'
  | '1_to_3eok'
  | '3_to_6eok'
  | '6_to_10eok'
  | 'over_10eok';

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
  | 'infant'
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

export type TurnMode = 'childhood_scene' | 'hub' | 'event';

export type HubAxisId = 'career' | 'assets' | 'relations' | 'growth';

export type RelationshipRole = 'mother' | 'father' | 'friend' | 'mentor' | 'partner' | 'child';

export type RelationshipStatus = 'active' | 'estranged' | 'passed' | 'not_met';

export interface RelationshipMember {
  id: RelationshipRole;
  roleLabel: string;
  name: string;
  closeness: number;
  status: RelationshipStatus;
  metAge: number;
  note: string;
  lastInteractedAge: number | null;
}

export interface LifeFeedEntry {
  id: string;
  age: number;
  year: number;
  kind: 'opening' | 'action' | 'advance' | 'event' | 'relation' | 'milestone';
  title: string;
  text: string;
  netWorthDeltaMan?: number;
  tone?: 'positive' | 'negative' | 'neutral';
}

export interface HubActionView {
  id: string;
  axis: HubAxisId;
  label: string;
  subtitle: string;
  costLabel?: string;
  targetRelationId?: RelationshipRole;
  disabled?: boolean;
  disabledReason?: string;
  alreadyUsed?: boolean;
}

export type AvatarGenderId = 'male' | 'female';

export type AvatarHairId =
  | 'short'
  | 'dandy'
  | 'parted'
  | 'comma'
  | 'pomade'
  | 'two_block'
  | 'curly'
  | 'wolf'
  | 'buzz'
  | 'bob'
  | 'long'
  | 'wavy_long'
  | 'ponytail'
  | 'half_up'
  | 'bun'
  | 'twin_tails'
  | 'braid'
  | 'pixie';

export type AvatarFaceDetailId =
  | 'none'
  | 'blush'
  | 'eyelashes'
  | 'pearl_earrings'
  | 'hoop_earrings'
  | 'hairpin'
  | 'glasses'
  | 'horn_glasses'
  | 'half_rim'
  | 'sunglasses'
  | 'thick_brows'
  | 'stubble'
  | 'mustache'
  | 'beard'
  | 'freckles'
  | 'mole'
  | 'bandaid';

export interface AvatarCustomization {
  gender: AvatarGenderId;
  hair: AvatarHairId;
  faceDetail: AvatarFaceDetailId;
}

export type CountryId = 'kr' | 'us' | 'jp' | 'eu' | 'em';

export interface CountryCapitalProfile {
  id: CountryId;
  label: string;
  currencyCode: string;
  currencySymbol: string;
  housingSystemTag: string;
  defaultAssetLabels: {
    cash: string;
    domesticEquity: string;
    globalEquity: string;
    highRisk: string;
  };
}

export type DioramaAgeStage =
  | 'baby'
  | 'child'
  | 'teen'
  | 'young_adult'
  | 'midlife'
  | 'older_adult'
  | 'senior'
  | 'bio_longevity';

export type AppearanceArchetypeId =
  | 'infant_start'
  | 'scholar'
  | 'active'
  | 'social'
  | 'driven'
  | 'creative'
  | 'corporate'
  | 'tech_builder'
  | 'trader_bold'
  | 'freelance_calm'
  | 'steady_worker'
  | 'strained_grit'
  | 'prosperous_elder'
  | 'bio_future';

export interface EvolvedAppearanceState {
  stage: DioramaAgeStage;
  careerKey: CareerId;
  hair: AvatarHairId;
  faceDetail: AvatarFaceDetailId;
  archetype: AppearanceArchetypeId;
  summaryNote?: string;
}

export type DioramaAlbumSlot =
  | 'baby'
  | 'child'
  | 'teen'
  | 'young_adult'
  | 'midlife'
  | 'older_adult'
  | 'senior';

export interface DioramaLifeSnapshot {
  slot: DioramaAlbumSlot;
  age: number;
  year: number;
  countryId?: CountryId;
  avatar?: AvatarCustomization;
  career: CareerId;
  careerTitle: string;
  housing: HousingStatus;
  region: RegionId;
  netWorthMan: number;
  otherDebtMan?: number;
  health: number;
  happiness: number;
  careerStat: number;
  literacyStat?: number;
  investDepth: number;
  bioAugmentLevel: number;
  marketRegime: MarketRegime;
  stanceId?: 'saver' | 'balanced' | 'compound' | 'real_estate' | 'aggressive';
  hasBurnout?: boolean;
  hasPartnerInHome: boolean;
  hasYoungChild: boolean;
  childAge?: number;
  hasAdultChild: boolean;
  hasLivingParent: boolean;
  hasSavingHabit: boolean;
}

export interface BirthProfile {
  seed: number;
  countryId?: CountryId;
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
  characterName: string;
  familyBackdrop: string;
  openingEventId: string;
  avatar?: AvatarCustomization;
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
  /** Court-ordered debt write-down (개인회생/채무조정) that reduces debt without cash minting */
  debtForgiveMan?: number;
  incomeDeltaMan?: number;
  incomeMultiplier?: number;
  livingCostDeltaMan?: number;
  pensionDeltaMan?: number;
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
  /** Early FIRE now transitions career to retired & continues playing through longevity */
  triggerEarlyFire?: boolean;
  /** Adjusts internal investment domain depth (0..100) silently based on player choices */
  investDepthDelta?: number;
  /** Far-future (2056+) artificial organ / longevity augmentation stage delta (clamped 0..3) */
  bioAugmentDelta?: number;
  /** Annual far-future bio-organ maintenance cost delta in 만원 */
  bioMaintenanceDeltaMan?: number;
  /** Age 60 optional retirement settlement trigger */
  triggerOptionalRetirement60?: boolean;
  /** Far-future 115+ digital consciousness transcendence ending trigger */
  triggerCyberTranscendence?: boolean;
  /** Fatal crisis branch failure or voluntary natural closure */
  triggerPassing?: 'natural_passing' | 'health_passing' | 'crisis_passing';
  /** Activates reverse mortgage annual cashflow for senior homeowners */
  enableReverseMortgage?: boolean;
  /** Immediately chains to another event in the SAME calendar year (delayYears = 0) */
  chainNextEventId?: string;
  /** Concise ripple line logged in CumulativeImpactLedger */
  rippleLabel?: string;
  startArcId?: string;
  scheduleEvent?: {
    eventId: string;
    arcId: string;
    delayYears: number;
    windowYears?: number;
  };
  milestoneTag?: string;
  outcomeText?: string;
  relationshipDeltas?: Partial<Record<RelationshipRole, number>>;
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
  minYear?: number;
  maxYear?: number;
  priority?: number;
  selectionWeight?: number;
  minInvestDepth?: number;
  maxInvestDepth?: number;
  depthAffinity?: InvestDepthTier;
  /** True for Stage 2~4 arc chapters that only fire when scheduled by a prior choice */
  isScheduledOnly?: boolean;
  /** True for same-year multi-step inflection follow-up events triggered via chainNextEventId */
  isCrisisSubStep?: boolean;
  /** True for pre-60 fatal health/accident/era survival branch cards triggered by mortality roll */
  isMortalityCrisis?: boolean;
  declarativeAudit?: DeclarativeEventAuditMeta;
  title: string | ((state: LifeSimState, market: YearlyMarketData) => string);
  description: string | ((state: LifeSimState, market: YearlyMarketData) => string);
  condition?: (state: LifeSimState, market: YearlyMarketData) => boolean;
  choices: LifeEventChoice[];
}

export interface CumulativeRipple {
  age: number;
  year: number;
  label: string;
  category: 'habit' | 'career' | 'finance' | 'family' | 'health' | 'era';
}

export interface CumulativeImpactLedger {
  choiceCashFlowMan: number;
  choiceIncomeDeltaMan: number;
  choiceLivingCostDeltaMan: number;
  marketCompoundGainMan: number;
  choiceStatTotals: LifeStats;
  activeRipples: CumulativeRipple[];
}

export interface TurnTransitionSummary {
  fromAge: number;
  toAge: number;
  fromYear: number;
  toYear: number;
  yearsElapsed: number;
  choiceLabel: string;
  outcomeText: string;
  netWorthDeltaMan: number;
  /** Immediate net-worth impact of the chosen card before annual compounding/cashflow */
  choiceNetWorthDeltaMan?: number;
  /** Real market/housing compounding gain or loss across settled calendar years */
  marketCompoundDeltaMan?: number;
  /** Net living/income/pension/debt/support cashflow across settled calendar years */
  cashflowDeltaMan?: number;
  incomeDeltaMan: number;
  livingCostDeltaMan: number;
  statDeltas: LifeStats;
  skippedNote?: string;
}

export interface ComposedLifeStatusSnapshot {
  relationshipLabel: string | null;
  creditLabel: string | null;
  stanceLabel: string | null;
  ties: number;
  credit: number;
}

export interface ComposedLifeEnding {
  signature: string;
  title: string;
  subtitle: string;
  paragraphs: string[];
  legacyLine: string;
  lifespanLabel: string;
  lifeAxis: LifeAxisId;
  lifeAxisLabel: string;
  wealthBand: WealthBandId;
  tags: string[];
  statusSnapshot?: ComposedLifeStatusSnapshot;
}

export interface ChronicleEntry {
  age: number;
  year: number;
  toAge?: number;
  toYear?: number;
  yearsElapsed?: number;
  eventId: string;
  eventTitle: string;
  choiceLabel: string;
  outcomeText: string;
  netWorthMan: number;
  netWorthDeltaMan?: number;
  choiceNetWorthDeltaMan?: number;
  marketCompoundDeltaMan?: number;
  cashflowDeltaMan?: number;
  rippleLabel?: string;
  appearanceNote?: string;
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

export type LifeEndReason =
  | 'natural_passing'
  | 'health_passing'
  | 'crisis_passing'
  | 'cyber_transcendence'
  | 'retirement_60';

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
  openEnding: ComposedLifeEnding;
  endReason: LifeEndReason;
  finalAge: number;
  finalYear: number;
  turnCount: number;
  investDepth: number;
  bioAugmentLevel: number;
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
  ledger: CumulativeImpactLedger;
}

export interface LifeSimState {
  profile: BirthProfile;
  rngState: number;
  phase: 'birth' | 'playing' | 'ended';
  turnMode: TurnMode;
  childhoodScenesDone: number;
  actionsRemaining: number;
  usedActionIdsThisPeriod: string[];
  cyclesSinceLastEvent: number;
  relationships: RelationshipMember[];
  lifeFeed: LifeFeedEntry[];
  age: number;
  year: number;
  turnCount: number;
  investDepth: number;
  bioAugmentLevel: number;
  bioMaintenanceCostMan: number;
  annualPensionMan: number;
  reverseMortgageActive: boolean;
  pendingBankruptcyRehab: boolean;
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
  ledger: CumulativeImpactLedger;
  lastTransition: TurnTransitionSummary | null;
  currentMarket: YearlyMarketData;
  currentEvent: LifeEventDefinition | null;
  lastFeedback: string | null;
  chronicle: ChronicleEntry[];
  netWorthHistory: NetWorthPoint[];
  evolvedAppearance?: EvolvedAppearanceState;
  lifeSnapshots?: DioramaLifeSnapshot[];
  endReason: LifeEndReason | null;
  result: LifeSimResult | null;
}
