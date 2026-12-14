import { CAREER_LABELS, REGION_LIST } from './birth.js';
import { buildCumulativeImpactModel } from './cumulative-ledger.js';
import {
  canTriggerHubEvent,
  computeNetWorthMan,
  createInitialLifeState,
  getAvailableHubActions,
  performHubAction,
  quickBuyHome,
  quickSellHome,
  resolveChoiceEffect,
  resolveChoiceLabel,
  resolveEventDescription,
  resolveEventTitle,
  startPlayingLife,
} from './engine.js';
import { HUB_AXIS_LIST, resolveHubAction } from './hub-actions.js';
import {
  buildCuratedHubDeck,
  decorateHubActionTile,
  reconcileFrozenHubDeck,
} from './hub-deck.js';
import { resolveMarketYear } from './market-timeline.js';
import { deriveStageReactionFromHubAction } from './stage-reaction.js';
import {
  deriveActiveForeshadowing,
  deriveEventMemoryLine,
  deriveLifeCast,
  hasHangulBatchim,
  SCHEDULED_FORESHADOW_KEYS,
  type ResultBeatPayload,
} from './story-immersion.js';
import type {
  EndingDefinition,
  EventChoiceEffect,
  LifeEventDefinition,
  LifeSimState,
} from './types.js';

export interface EraAnachronismRule {
  term: RegExp;
  minYear: number;
}

/**
 * Single Source of Truth for Korean/global financial & cultural era anachronism checks.
 * Shared identically by Vitest regression tests and the self-improvement hard gates.
 */
export const ERA_ANACHRONISM_RULES: readonly EraAnachronismRule[] = [
  { term: /신용카드|카드값|카드\s*할부/, minYear: 1980 },
  { term: /건강보험|의료보험/, minYear: 1977 },
  { term: /프랜차이즈/, minYear: 1985 },
  { term: /오피스텔/, minYear: 1986 },
  { term: /전세\s*대출|전세자금대출|주담대/, minYear: 1998 },
  { term: /신용\s*점수|신용\s*등급/, minYear: 1998 },
  { term: /아파트\s*청약|청약\s*통장/, minYear: 1978 },
  { term: /코스피/, minYear: 1975 },
  { term: /모의\s*투자/, minYear: 1975 },
  { term: /KTX/, minYear: 2004 },
  { term: /ISA/, minYear: 2016 },
  { term: /IRP/, minYear: 2012 },
  { term: /퇴직연금|DC형|DB형/, minYear: 2005 },
  { term: /연금저축|개인연금/, minYear: 1994 },
  { term: /코스닥/, minYear: 1996 },
  { term: /ETF/, minYear: 2002 },
  { term: /월배당/, minYear: 2022 },
  { term: /소수점/, minYear: 2020 },
  { term: /TDF/, minYear: 2016 },
  { term: /ELS/, minYear: 2003 },
  { term: /KRX\s*금/, minYear: 2014 },
  { term: /코인|가상자산|암호화폐|비트코인|알트코인/, minYear: 2017 },
  { term: /단톡방|카톡|리딩방|메신저/, minYear: 2011 },
  { term: /스마트폰|모바일\s*앱|주식\s*앱|가계부\s*앱|원격\s*제어\s*앱|앱/, minYear: 2010 },
  { term: /유튜브|쇼츠|팟캐스트/, minYear: 2010 },
  { term: /스마트스토어|배달\s*수수료|주말\s*배달|배달비/, minYear: 2015 },
  { term: /블로그|전자책|온라인/, minYear: 2003 },
  { term: /PC방/, minYear: 1998 },
  { term: /파이썬|코딩/, minYear: 2012 },
  { term: /생성형|챗GPT/, minYear: 2020 },
  { term: /영끌|동학개미|서학개미|빚투/, minYear: 2019 },
  { term: /파이어족|FIRE/, minYear: 2019 },
  { term: /보이스피싱/, minYear: 2006 },
  { term: /밀프렙|워라밸|구독료/, minYear: 2015 },
  { term: /체크카드/, minYear: 2002 },
  { term: /보증보험/, minYear: 2013 },
  { term: /버팀목/, minYear: 2015 },
  { term: /노란우산|주택연금/, minYear: 2007 },
  { term: /기초연금/, minYear: 2014 },
  { term: /균등/, minYear: 2021 },
  { term: /실손/, minYear: 2005 },
  { term: /판교/, minYear: 2010 },
  { term: /혁신도시/, minYear: 2013 },
  { term: /스타트업|데스밸리/, minYear: 2010 },
  { term: /스톡옵션|벤처/, minYear: 1997 },
  { term: /리셀|중고거래/, minYear: 2008 },
  { term: /특성화고|마이스터고|자사고/, minYear: 2010 },
  { term: /수능/, minYear: 1993 },
  { term: /국민연금/, minYear: 1988 },
  { term: /연말정산\s*간소화/, minYear: 2006 },
  { term: /인덱스\s*펀드/, minYear: 2000 },
  { term: /빅테크/, minYear: 2017 },
  { term: /깡통전세/, minYear: 2013 },
  { term: /\bIT\b/, minYear: 1998 },
  { term: /달러\s*예금|미국\s*국채/, minYear: 1998 },
  { term: /해외\s*주식|해외주식/, minYear: 2005 },
  { term: /테마주/, minYear: 1999 },
  { term: /마이너스\s*통장/, minYear: 1994 },
  { term: /전세\s*사기/, minYear: 2022 },
  { term: /파킹통장/, minYear: 2021 },
  { term: /로보어드바이저/, minYear: 2016 },
  { term: /오마카세|호캉스/, minYear: 2016 },
  { term: /토스|카카오뱅크|케이뱅크|당근마켓/, minYear: 2017 },
  { term: /재산\s*분할/, minYear: 1991 },
  { term: /비혼|한부모/, minYear: 1995 },
  { term: /분할연금/, minYear: 1999 },
  { term: /딩크/, minYear: 2000 },
  { term: /졸혼/, minYear: 2015 },
] as const;

export const PRE_2000_FORBIDDEN =
  /ISA|IRP|ETF|TDF|코인|가상자산|단톡방|메신저|스마트폰|앱|유튜브|쇼츠|배달|스마트스토어|온라인|전자책|블로그|팟캐스트|파이썬|코딩|영끌|보이스피싱|리딩방|밀프렙|구독|생성형|서학개미|동학개미|체크카드|보증보험|버팀목|노란우산|KRX|실손|워라밸|파이어족|리셀|판교|혁신도시|주택연금|기초연금|DC형|ELS|소수점|스타트업|균등|특성화고|마이스터고|자사고|연말정산\s*간소화|인덱스\s*펀드/;

export const PRE_2010_FORBIDDEN =
  /ISA|IRP|TDF|코인|가상자산|단톡방|메신저|스마트폰|앱|유튜브|쇼츠|스마트스토어|전자책|팟캐스트|파이썬|코딩|영끌|리딩방|밀프렙|구독|생성형|서학개미|동학개미|보증보험|버팀목|KRX|워라밸|파이어족|리셀|판교|혁신도시|소수점|스타트업|균등|특성화고|마이스터고|자사고|월배당|빅테크/;

/**
 * Single Source of Truth for AGENTS.md forbidden AI clichés and decorative punctuation.
 */
export const FORBIDDEN_AI_PHRASES: readonly string[] = [
  '공식이 깨졌다',
  '신호탄',
  '판도가 바뀌었다',
  '게임의 룰이 달라졌다',
  '계산이 달라졌다',
  '이야기가 달라진다',
  '짚어본다',
  '살펴본다',
  '알아본다',
  '촉발',
  '역설적',
  '부각',
  '심화',
  '협상력 제고',
  '수급 상황',
  '보려고 한다',
  '할 생각이다',
  '결국',
  '요컨대',
  '정리하자면',
  '무엇보다',
  '사실상',
  '나란히 놓고 보면',
  '단단히',
  '너무',
  '이유가 바로 드러난다',
  '남는 장사',
  '뽑아내다',
  '표정은 다르다',
  '갈아치웠다',
  '희비가 엇갈린다',
  '배팅',
] as const;

export const DECORATIVE_PUNCTUATION = /[—:·'‘’]/;
export const GRADE_RANK_PATTERN = /[SABCD]등급/;

export interface ChoiceTelegraphRule {
  pattern: RegExp;
  reason: string;
}

/**
 * Single Source of Truth preventing outcome-telegraphing textbook labels and self-sabotaging
 * strawman choices (especially critical for stock-savvy Round visitors who see only 1-line labels).
 */
export const CHOICE_TELEGRAPH_TITLE_RULES: readonly ChoiceTelegraphRule[] = [
  { pattern: /보이스피싱|급전\s*사기/, reason: 'scam title spoils trap before decision' },
  { pattern: /노년층을\s*노린|수사기관이라며|명의도용\s*전화/, reason: 'explicit scam-confession title spoils gray-zone dilemma' },
  { pattern: /원금\s*비보장/, reason: 'title pre-warns principal loss before decision' },
  { pattern: /우량\s*기업/, reason: 'hindsight bluechip label in title' },
  { pattern: /불필요한\s*물건/, reason: 'pre-judges choice in title' },
  { pattern: /수면\s*부족의\s*악순환|숨은\s*금융\s*수수료|방치된\s*퇴직연금/, reason: 'textbook chore framing spoils obvious right choice' },
  {
    pattern: /봄바람과\s*함께\s*찾아온|선선한\s*가을\s*저녁의\s*중간\s*점검|조용한\s*연말\s*가계부|첫눈\s*내린\s*겨울\s*저녁/,
    reason: 'generic seasonal stat-vending filler title lacks concrete trade-off',
  },
] as const;

export const CHOICE_TELEGRAPH_LABEL_RULES: readonly ChoiceTelegraphRule[] = [
  { pattern: /우량/, reason: 'bluechip answer-spoiler word in choice label' },
  { pattern: /살아남을/, reason: 'hindsight survival spoiler in choice label' },
  { pattern: /검증된/, reason: 'pre-validated spoiler adjective in choice label' },
  {
    pattern: /알뜰히|실속\s*있는|건전한|깔끔[히하]|차분[히하]|묵묵히|흔들림\s*없이|완벽히/,
    reason: 'moralizing virtuous adverb telegraphs textbook choice',
  },
  {
    pattern: /원칙대로|원칙을\s*지키|금지\s*원칙|선을\s*지키|무조건\s*거절/,
    reason: 'lecturing principle wording telegraphs correct choice',
  },
  {
    pattern:
      /과열\s*대신|과열된\s*집값\s*추격\s*대신|과도한|과한\s*(자산|보험)|비싼\s*(테마|유행)|보여\s*주기\s*소비|불필요한|손실이\s*비대칭/,
    reason: 'pre-judges alternative option as bad inside rival label',
  },
  { pattern: /현실적인|감당\s*가능한/, reason: 'telegraphs sensible adult choice' },
  { pattern: /잊어버리기/, reason: 'self-sabotaging strawman choice' },
  {
    pattern: /기죽기\s*싫어|소외되기\s*싫어|뒤처진\s*기분/,
    reason: 'self-confessing insecurity strawman choice',
  },
  {
    pattern: /핑계로|갈등이\s*싫어|차마\s*거절/,
    reason: 'self-confessing weakness strawman choice',
  },
  {
    pattern: /번거로워|서류가\s*복잡해|아픈\s*데가\s*없으니/,
    reason: 'lazy-excuse strawman choice',
  },
  {
    pattern: /재미없어|무서우니|무섭지만|두려워/,
    reason: 'fear/boredom strawman choice',
  },
  { pattern: /우정을\s*믿고/, reason: 'naive-trust strawman choice' },
  {
    pattern: /매료돼|이번\s*한\s*번만|공짜\s*돈/,
    reason: 'naive-greed strawman choice',
  },
  {
    pattern: /한\s*번뿐|다시\s*안\s*오니|열심히\s*살았으니|고생한\s*보상|인생\s*즐기며/,
    reason: 'self-indulgent caricature strawman choice',
  },
  { pattern: /영혼을\s*끌어모아/, reason: 'caricature leverage strawman wording' },
  {
    pattern: /전부\s*쓰고|전액\s*소비|아낌없이\s*쓰기/,
    reason: 'obvious reckless-spending strawman choice',
  },
  { pattern: /쇼츠와\s*게임/, reason: 'obvious time-waster strawman choice' },
  { pattern: /몰빵하기|추격\s*매수/, reason: 'pejorative investing strawman wording' },
  {
    pattern: /서류\s*확인을\s*줄이고|오해를\s*빨리\s*풀려고/,
    reason: 'scam-trap self-confession wording',
  },
  {
    pattern: /사기라는|깡통전세\s*피하기|위험\s*매물\s*피하기|작전주\s*수법|허위\s*공시/,
    reason: 'explicit scam-spoiler in choice label',
  },
  { pattern: /손절하기|손절\s*청산/, reason: 'pejorative panic-sell framing' },
  { pattern: /대피하기|피신하기/, reason: 'panicky retreat framing for defensive choice' },
  {
    pattern: /불법\s*자문\s*의심|원금\s*손실이\s*싫으니|약관과\s*손실\s*조건이\s*복잡한|입금\s*마감이\s*촉박한|가계약금부터\s*걸기/,
    reason: 'scam or fear confession telegraphs obvious answer',
  },
  {
    pattern: /변동성\s*큰\s*테마주|무리한\s*고배당|손실을\s*빨리\s*메우려고|평단가를\s*낮추겠다며/,
    reason: 'pejorative trap framing telegraphs mistake',
  },
  {
    pattern: /더\s*큰\s*병원비\s*막기|식비와\s*건강\s*동시에\s*챙기기|낭비만\s*쏙\s*빼내기|매달\s*30만\s*원\s*절감|충동\s*지출/,
    reason: 'textbook moralizing benefit baked into choice label',
  },
  {
    pattern: /치료는\s*다음\s*달로\s*미루고|정밀검진은\s*미루고|운동\s*등록은\s*미루고|휴식\s*틈틈이\s*스마트폰|분쟁\s*없이\s*몇\s*달\s*더\s*기다려/,
    reason: 'obvious procrastination or neglect strawman choice',
  },
  {
    pattern: /60개월\s*할부로\s*신형|수입차와\s*취미\s*즐기기/,
    reason: 'caricature lifestyle-splurge strawman choice',
  },
] as const;

export const ERA_AUDIT_SAMPLE_YEARS: readonly number[] = [
  1905, 1919, 1929, 1945, 1950, 1962, 1973, 1975, 1980, 1985, 1987, 1990, 1992, 1995, 1996, 1999,
  2003, 2005, 2009, 2012, 2014, 2015, 2018, 2021, 2024,
] as const;

export const ERA_AUDIT_ALL_HISTORICAL_YEARS: readonly number[] = Array.from(
  { length: 2026 - 1900 + 1 },
  (_, idx) => 1900 + idx,
);

export const WRITING_AUDIT_SAMPLE_YEARS: readonly number[] = [
  1919, 1950, 1970, 1982, 1993, 2006, 2014, 2024, 2040, 2075,
] as const;

export const AUDIT_ALL_FLAGS: readonly string[] = [
  'childhood_shareholder',
  'econ_club',
  'resell_hustler',
  'allowance_ledger',
  'vocational_early_start',
  'top_university',
  'teen_part_time',
  'impulse_spender',
  'married',
  'has_child',
  'single_by_choice',
  'dink_couple',
  'divorced',
  'remarried',
  'cohabiting_partner',
  'twilight_divorce',
  'jolhon_living',
  'spouse_conflict_strained',
  'bought_home',
  'startup_founder',
  'fulltime_trader',
  'survived_imf',
  'yeonkkeul_buyer',
  'us_stock_believer',
  'scam_cautious',
  'scam_victim',
  'dividend_builder',
  'pension_disciplined',
  'job_hopper',
  'public_track',
  'late_awakening',
  'side_hustler',
  'margin_addicted',
  'student_loan',
  'avoided_student_loan',
  'safety_first',
  'no_home_stock_focus',
  'jeonse_tenant',
  'crash_buyer',
  'gangnam_pressure',
  'moved_to_seoul',
  'moved_to_seoul_youth',
  'stayed_hometown',
  'survived_gfc',
  'survived_covid',
  'survived_2022',
  'home_sold_once',
  'paid_off_mortgage',
  'scam_dodged',
  'early_fire_accepted',
  'high_birth_slipped',
  'burnout_warning',
  'health_collapsed',
  'arc_startup_active',
  'arc_startup_bold',
  'arc_startup_lean',
  'arc_startup_scaled',
  'arc_startup_distressed',
  'arc_startup_deal_ready',
  'arc_startup_insolvent',
  'arc_startup_success',
  'arc_startup_fail',
  'arc_realestate_active',
  'arc_re_recon',
  'arc_re_gap',
  'arc_re_held',
  'arc_re_strained',
  'arc_re_reverse_hit',
  'arc_re_dumped',
  'arc_realestate_success',
  'arc_realestate_fail',
  'arc_global_active',
  'arc_global_local',
  'arc_global_expat',
  'arc_global_visa_ok',
  'arc_global_visa_fail',
  'arc_global_settled',
  'arc_global_returning',
  'arc_global_success',
  'arc_global_fail',
  'arc_corporate_active',
  'arc_corp_line',
  'arc_corp_merit',
  'arc_corp_shortlist',
  'arc_corp_sidelined',
  'arc_corp_promoted',
  'arc_corp_laid_off',
  'arc_corporate_success',
  'arc_corporate_fail',
  'arc_leverage_active',
  'arc_lev_concentrated',
  'arc_lev_contrarian',
  'arc_lev_big_gain',
  'arc_lev_halved',
  'arc_lev_contrarian_hit',
  'arc_lev_scarred',
  'arc_lev_mastered',
  'arc_lev_fomo_lost',
  'arc_leverage_success',
  'arc_leverage_fail',
  'arc_family_active',
  'arc_fam_structured',
  'arc_fam_overburdened',
  'arc_fam_balanced',
  'arc_fam_drained',
  'arc_family_success',
  'arc_family_fail',
  'arc_side_active',
  'arc_side_lean',
  'arc_side_shop',
  'arc_side_profitable',
  'arc_side_squeezed',
  'arc_side_established',
  'arc_side_trapped',
  'arc_side_success',
  'arc_side_fail',
  'arc_dividend_active',
  'arc_div_growth',
  'arc_div_yield',
  'arc_div_resilient',
  'arc_div_trap',
  'arc_dividend_success',
  'arc_dividend_fail',
  'arc_pivot_active',
  'arc_pivot_study',
  'arc_pivot_allin',
  'arc_pivot_cleared',
  'arc_pivot_stalled',
  'arc_pivot_success',
  'arc_pivot_fail',
  'arc_value_active',
  'arc_val_deep',
  'arc_val_staged',
  'arc_val_tenbagger',
  'arc_val_trap',
  'arc_value_success',
  'arc_value_fail',
  'all_weather_builder',
  'angel_backer',
  'global_nomad_track',
  'rural_homestead',
  'rental_landlord',
  'freelance_veteran',
  'knowledge_author',
  'debt_rebuilder',
  'survived_korean_war',
  'war_refugee_south',
  'family_care_pillar',
  'bankruptcy_rehab_done',
  'bankrupted',
  'bio_maintenance_unpaid',
  'grandchild_supported',
  'charity_donor',
  'bio_augmented',
  'cyber_organ_implanted',
  'age19_settled',
  'senior_pension_initialized',
] as const;

export interface QualityViolation {
  kind:
    | 'era_anachronism'
    | 'age_copy_mismatch'
    | 'decorative_punctuation'
    | 'forbidden_phrase'
    | 'grade_rank'
    | 'raw_markdown'
    | 'preview_dishonesty'
    | 'choice_telegraphing'
    | 'choice_context_mismatch'
    | 'choice_label_bloat'
    | 'open_ending_inconsistency'
    | 'outcome_text_mismatch'
    | 'ledger_inconsistency'
    | 'story_immersion_mismatch';
  eventId: string;
  field: string;
  year?: number;
  detail: string;
}

export function findForbiddenAiPhrases(text: string): string[] {
  const hits: string[] = [];
  for (const phrase of FORBIDDEN_AI_PHRASES) {
    if (text.includes(phrase)) {
      hits.push(phrase);
    }
  }
  return hits;
}

export function hasDecorativePunctuation(text: string): boolean {
  return DECORATIVE_PUNCTUATION.test(text);
}

/**
 * Exhaustively scans every event across historical years (1975~2021 by default)
 * to ensure zero era anachronisms slip into titles, descriptions, choices, or outcomes.
 */
export function auditEventsEraAnachronisms(
  events: readonly LifeEventDefinition[],
  sampleYears: readonly number[] = ERA_AUDIT_SAMPLE_YEARS,
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const base = startPlayingLife(createInitialLifeState(2026));
  const careers = Object.keys(CAREER_LABELS) as Array<keyof typeof CAREER_LABELS>;
  const housings = ['parents', 'monthly_rent', 'jeonse', 'owner'] as const;
  const regions = REGION_LIST.map((r) => r.id);
  const regimes = ['expansion', 'sideways', 'correction', 'crash', 'rate_shock'] as const;
  const birthTiers = ['middle', 'bottom10', 'top5'] as const;
  const allFlags = [...AUDIT_ALL_FLAGS];
  const marriedNoChildFlags = ['married'];
  const divorcedFlags = ['divorced'];
  const divorcedParentFlags = ['divorced', 'has_child'];
  const singleFlags = ['single_by_choice'];
  const emptyFlags: string[] = [];

  // Precompute market snapshots once across every year we might inspect
  const yearsToPrecompute = new Set<number>(sampleYears);
  for (const yr of ERA_AUDIT_ALL_HISTORICAL_YEARS) yearsToPrecompute.add(yr);
  const marketByYear = new Map<number, ReturnType<typeof resolveMarketYear>['market']>();
  for (const yr of yearsToPrecompute) {
    marketByYear.set(yr, resolveMarketYear(yr, 'sideways', 100 + yr).market);
  }

  // Reusable probe objects to avoid millions of short-lived heap allocations
  const probeProfile = { ...base.profile };
  const probeStatsHigh = { career: 100, literacy: 100, happiness: 100, health: 100 };
  const probeStatsLowHealth = { career: 65, literacy: 65, happiness: 50, health: 25 };
  const probeState: LifeSimState = {
    ...base,
    profile: probeProfile,
    stats: probeStatsHigh,
    flags: allFlags,
    cashMan: 18000,
    krStockMan: 20000,
    usStockMan: 5000,
    highRiskMan: 5000,
    homeValueMan: 0,
    mortgageDebtMan: 0,
    otherDebtMan: 5000,
    annualIncomeMan: 8000,
  };

  const statChoices = [probeStatsHigh, probeStatsLowHealth] as const;
  const flagChoices = [
    allFlags,
    marriedNoChildFlags,
    divorcedFlags,
    divorcedParentFlags,
    singleFlags,
    emptyFlags,
  ] as const;
  const seedChoices = [base.profile.seed, 2027, 2028, 2029, 2030, 100, 101, 102] as const;
  const ALL_DIM_BITS = 0b11111111; // 0:stats, 1:tier, 2:flags, 3:career, 4:housing, 5:region, 6:regime, 7:seed

  for (const ev of events) {
    const isDeclarative = Boolean(ev.declarativeAudit) || ev.id.startsWith('gen_');
    // Declarative events are always checked across EVERY single historical year 1975..2021 (O(1)/yr)
    // so narrow minYear..maxYear windows (e.g. 2000..2001) can never slip between sample years.
    const targetYears = isDeclarative ? ERA_AUDIT_ALL_HISTORICAL_YEARS : sampleYears;

    for (const yr of targetYears) {
      if (yr < 1900 + ev.minAge || yr > 2026 + ev.maxAge) continue;
      if (ev.minYear !== undefined && yr < ev.minYear) continue;
      if (ev.maxYear !== undefined && yr > ev.maxYear) continue;
      if (ev.declarativeAudit?.minYear !== undefined && yr < ev.declarativeAudit.minYear) continue;
      if (ev.declarativeAudit?.maxYear !== undefined && yr > ev.declarativeAudit.maxYear) continue;

      const market = marketByYear.get(yr) ?? resolveMarketYear(yr, 'sideways', 100 + yr).market;
      const minValidAge = Math.max(ev.minAge, yr - 2026);
      const maxValidAge = Math.min(ev.maxAge, yr - 1900);
      if (minValidAge > maxValidAge) continue;
      const candidateAges =
        minValidAge === maxValidAge ? [maxValidAge] : [maxValidAge, minValidAge];

      const findMatchingStateForPredicate = (
        pred: (s: LifeSimState, m: typeof market) => boolean,
      ): LifeSimState | null => {
        for (const age of candidateAges) {
          const birthYear = yr - age;
          if (birthYear < 1900 || birthYear > 2026) continue;

          const probeMarket = { ...market };
          probeProfile.birthYear = birthYear;
          probeState.age = age;
          probeState.year = yr;
          probeState.currentMarket = probeMarket;
          probeState.cashMan = 18000;
          probeState.krStockMan = 20000;
          probeState.usStockMan = 5000;
          probeState.highRiskMan = 5000;
          probeState.otherDebtMan = 5000;

          let foundState: LifeSimState | null = null;
          let leafTouched = 0;
          const trackedProfile = new Proxy(probeProfile, {
            get(target, prop, receiver) {
              if (prop === 'birthTier') leafTouched |= 1 << 1;
              else if (prop === 'birthRegion') leafTouched |= 1 << 5;
              else if (prop === 'seed') leafTouched |= 1 << 7;
              return Reflect.get(target, prop, receiver);
            },
            ownKeys(target) {
              leafTouched |= ALL_DIM_BITS;
              return Reflect.ownKeys(target);
            },
          });
          const trackedMarket = new Proxy(probeMarket, {
            get(target, prop, receiver) {
              if (prop === 'regime') leafTouched |= 1 << 6;
              return Reflect.get(target, prop, receiver);
            },
            ownKeys(target) {
              leafTouched |= ALL_DIM_BITS;
              return Reflect.ownKeys(target);
            },
          });
          const trackedState = new Proxy(probeState, {
            get(target, prop, receiver) {
              if (prop === 'profile') return trackedProfile;
              if (prop === 'currentMarket') return trackedMarket;
              if (prop === 'stats') leafTouched |= 1 << 0;
              else if (prop === 'flags') leafTouched |= 1 << 2;
              else if (prop === 'career') leafTouched |= 1 << 3;
              else if (prop === 'housing' || prop === 'homeValueMan' || prop === 'mortgageDebtMan')
                leafTouched |= 1 << 4;
              else if (prop === 'currentRegion') leafTouched |= 1 << 5;
              return Reflect.get(target, prop, receiver);
            },
            ownKeys(target) {
              leafTouched |= ALL_DIM_BITS;
              return Reflect.ownKeys(target);
            },
          });

          const searchDim = (dim: number): { found: boolean; touched: number } => {
            if (dim === 8) {
              leafTouched = 0;
              if (pred(trackedState, trackedMarket)) {
                foundState = {
                  ...probeState,
                  profile: { ...probeProfile },
                  currentMarket: { ...probeMarket },
                  flags: [...probeState.flags],
                  stats: { ...probeState.stats },
                };
                return { found: true, touched: leafTouched };
              }
              return { found: false, touched: leafTouched };
            }

            let combinedTouched = 0;
            const dimBit = 1 << dim;
            const count =
              dim === 0
                ? statChoices.length
                : dim === 1
                  ? birthTiers.length
                  : dim === 2
                    ? flagChoices.length
                    : dim === 3
                      ? careers.length
                      : dim === 4
                        ? housings.length
                        : dim === 5
                          ? regions.length
                          : dim === 6
                            ? regimes.length
                            : seedChoices.length;

            for (let i = 0; i < count; i += 1) {
              if (dim === 0) {
                probeState.stats = statChoices[i]!;
              } else if (dim === 1) {
                probeProfile.birthTier = birthTiers[i]!;
              } else if (dim === 2) {
                probeState.flags = flagChoices[i]!;
              } else if (dim === 3) {
                probeState.career = careers[i]!;
              } else if (dim === 4) {
                const h = housings[i]!;
                probeState.housing = h;
                probeState.homeValueMan = h === 'owner' ? 60000 : 0;
                probeState.mortgageDebtMan = h === 'owner' ? 12000 : 0;
              } else if (dim === 5) {
                const reg = regions[i]!;
                probeProfile.birthRegion = reg;
                probeState.currentRegion = reg;
              } else if (dim === 6) {
                probeMarket.regime = regimes[i]!;
              } else {
                probeProfile.seed = seedChoices[i]!;
              }

              const res = searchDim(dim + 1);
              combinedTouched |= res.touched;
              if (res.found) return { found: true, touched: combinedTouched };
              if ((res.touched & dimBit) === 0) break;
            }
            return { found: false, touched: combinedTouched };
          };

          searchDim(0);
          if (foundState) return foundState;
        }
        return null;
      };

      const age = maxValidAge;
      const birthYear = yr - age;
      let matchState: LifeSimState | null = null;
      if (ev.declarativeAudit) {
        const meta = ev.declarativeAudit;
        const region = meta.regions?.[0] ?? 'seoul_other';
        const career = meta.careers?.[0] ?? 'sme_office';
        const housing = meta.housing?.[0] ?? 'jeonse';
        const regime = meta.regimes?.[0] ?? 'sideways';
        const m = { ...market, regime };
        const minNw = meta.minNetWorthMan;
        const maxNw = meta.maxNetWorthMan;
        const targetNw =
          minNw !== undefined && maxNw !== undefined
            ? Math.round((minNw + maxNw) / 2)
            : maxNw !== undefined
              ? Math.min(10000, maxNw)
              : minNw !== undefined
                ? Math.max(10000, minNw)
                : 50000;
        const st: LifeSimState = {
          ...base,
          profile: { ...base.profile, birthYear, birthRegion: region },
          age,
          year: yr,
          currentRegion: region,
          career,
          housing,
          currentMarket: m,
          flags: [...(meta.requireFlags ?? [])],
          stats: {
            career: Math.max(85, meta.minStats?.career ?? 85),
            literacy: Math.max(85, meta.minStats?.literacy ?? 85),
            happiness: Math.max(85, meta.minStats?.happiness ?? 85),
            health: Math.max(85, meta.minStats?.health ?? 85),
          },
          cashMan: Math.max(0, targetNw),
          krStockMan: 0,
          usStockMan: 0,
          highRiskMan: 0,
          homeValueMan: housing === 'owner' ? 30000 : 0,
          mortgageDebtMan: housing === 'owner' ? 30000 : 0,
          otherDebtMan: targetNw < 0 ? -targetNw : 0,
          annualIncomeMan: 8000,
        };
        if (!ev.condition || ev.condition(st, m)) {
          matchState = st;
        }
      } else if (!ev.condition) {
        matchState = {
          ...base,
          profile: { ...base.profile, birthYear },
          age,
          year: yr,
          currentMarket: market,
          flags: allFlags,
          stats: { career: 100, literacy: 100, happiness: 100, health: 100 },
          cashMan: 50000,
          krStockMan: 20000,
          usStockMan: 20000,
          highRiskMan: 5000,
          annualIncomeMan: 8000,
        };
      } else {
        matchState = findMatchingStateForPredicate(ev.condition);
      }
      if (!matchState) continue;

      const mkt = matchState.currentMarket;
      const copyParts = [
        resolveEventTitle(ev, matchState, mkt),
        resolveEventDescription(ev, matchState, mkt),
      ];
      for (const ch of ev.choices) {
        let choiceState = matchState;
        let choiceMkt = mkt;
        if (!isDeclarative && ch.condition && !ch.condition(matchState, mkt)) {
          const jointMatch = findMatchingStateForPredicate(
            (s, m) => (!ev.condition || ev.condition(s, m)) && ch.condition!(s, m),
          );
          if (!jointMatch) continue;
          choiceState = jointMatch;
          choiceMkt = jointMatch.currentMarket;
        }
        copyParts.push(resolveChoiceLabel(ch, choiceState, choiceMkt));
        if (ch.detail) {
          copyParts.push(ch.detail);
        }
        if (typeof ch.effect === 'function') {
          const effSuccess = ch.effect(choiceState, choiceMkt, { forceOutcome: 'success' });
          const effFailure = ch.effect(choiceState, choiceMkt, { forceOutcome: 'failure' });
          for (const eff of [effSuccess, effFailure]) {
            if (eff.outcomeText) copyParts.push(eff.outcomeText);
            if (eff.milestoneTag) copyParts.push(eff.milestoneTag);
            if (eff.rippleLabel) copyParts.push(eff.rippleLabel);
            if (eff.setCareerTitle) copyParts.push(eff.setCareerTitle);
          }
        } else {
          const eff = ch.effect;
          if (eff.outcomeText) copyParts.push(eff.outcomeText);
          if (eff.milestoneTag) copyParts.push(eff.milestoneTag);
          if (eff.rippleLabel) copyParts.push(eff.rippleLabel);
          if (eff.setCareerTitle) copyParts.push(eff.setCareerTitle);
        }
      }
      const combined = copyParts.join(' | ');
      for (const rule of ERA_ANACHRONISM_RULES) {
        if (yr < rule.minYear && rule.term.test(combined)) {
          const match = combined.match(rule.term);
          violations.push({
            kind: 'era_anachronism',
            eventId: ev.id,
            field: 'copy',
            year: yr,
            detail: `Anachronism "${match?.[0] ?? rule.term.source}" in ${ev.id} at ${yr} (< ${rule.minYear})`,
          });
        }
      }
    }
  }

  return violations;
}

/**
 * Checks every event's title, description, choices, outcomes, and milestone tags
 * against AGENTS.md forbidden phrases, decorative punctuation, raw markdown, and grade labels.
 */
export function auditEventWritingCompliance(
  events: readonly LifeEventDefinition[],
  sampleYears: readonly number[] = WRITING_AUDIT_SAMPLE_YEARS,
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const sampleState = startPlayingLife(createInitialLifeState(2026));

  const checkText = (
    eventId: string,
    field: string,
    text: string,
    year: number,
    checkDecorative: boolean,
  ) => {
    if (checkDecorative && hasDecorativePunctuation(text)) {
      violations.push({
        kind: 'decorative_punctuation',
        eventId,
        field,
        year,
        detail: `Decorative punctuation in ${eventId}.${field} (${year}): "${text}"`,
      });
    }
    if (text.includes('**') || text.includes('==')) {
      violations.push({
        kind: 'raw_markdown',
        eventId,
        field,
        year,
        detail: `Raw markdown symbol in ${eventId}.${field} (${year}): "${text}"`,
      });
    }
    if (GRADE_RANK_PATTERN.test(text)) {
      violations.push({
        kind: 'grade_rank',
        eventId,
        field,
        year,
        detail: `Grade rank label in ${eventId}.${field} (${year}): "${text}"`,
      });
    }
    for (const phrase of findForbiddenAiPhrases(text)) {
      violations.push({
        kind: 'forbidden_phrase',
        eventId,
        field,
        year,
        detail: `Forbidden AI phrase "${phrase}" in ${eventId}.${field} (${year})`,
      });
    }
  };

  for (const yr of sampleYears) {
    const yrMarket = resolveMarketYear(yr, 'sideways', 2026 + yr).market;
    const yrState = { ...sampleState, year: yr, currentMarket: yrMarket };
    const stressedState: LifeSimState = {
      ...yrState,
      cashMan: 120,
      otherDebtMan: 5000,
      currentMarket: { ...yrMarket, inflationPct: 6.0, loanRatePct: 8.5, regime: 'rate_shock' },
    };
    for (const ev of events) {
      const title = resolveEventTitle(ev, yrState, yrMarket);
      const desc = resolveEventDescription(ev, yrState, yrMarket);
      checkText(ev.id, 'title', title, yr, true);
      checkText(ev.id, 'description', desc, yr, false);

      for (const ch of ev.choices) {
        const label = resolveChoiceLabel(ch, yrState, yrMarket);
        checkText(ev.id, `choice.${ch.id}.label`, label, yr, true);
        checkText(ev.id, `choice.${ch.id}.detail`, ch.detail, yr, false);
        if (ch.unlockLabel) {
          checkText(ev.id, `choice.${ch.id}.unlockLabel`, ch.unlockLabel, yr, true);
        }
        const effectsToCheck =
          typeof ch.effect === 'function'
            ? [
                { tag: 'success', eff: ch.effect(yrState, yrMarket, { forceOutcome: 'success' }) },
                {
                  tag: 'failure',
                  eff: ch.effect(stressedState, stressedState.currentMarket, {
                    forceOutcome: 'failure',
                  }),
                },
              ]
            : [{ tag: 'static', eff: ch.effect }];
        const seenTexts = new Set<string>();
        for (const { tag, eff } of effectsToCheck) {
          if (eff.outcomeText && !seenTexts.has(`o:${eff.outcomeText}`)) {
            seenTexts.add(`o:${eff.outcomeText}`);
            checkText(ev.id, `choice.${ch.id}.${tag}.outcomeText`, eff.outcomeText, yr, false);
          }
          if (eff.milestoneTag && !seenTexts.has(`m:${eff.milestoneTag}`)) {
            seenTexts.add(`m:${eff.milestoneTag}`);
            checkText(ev.id, `choice.${ch.id}.${tag}.milestoneTag`, eff.milestoneTag, yr, true);
          }
          if (eff.setCareerTitle && !seenTexts.has(`c:${eff.setCareerTitle}`)) {
            seenTexts.add(`c:${eff.setCareerTitle}`);
            checkText(ev.id, `choice.${ch.id}.${tag}.setCareerTitle`, eff.setCareerTitle, yr, true);
          }
        }
      }
    }
  }

  return violations;
}

/**
 * Checks event titles and choice labels for outcome-telegraphing adjectives, scam spoilers,
 * and self-sabotaging strawman phrasing that flatten real human dilemmas on an investing site.
 */
export function auditChoiceTelegraphing(
  events: readonly LifeEventDefinition[],
  sampleYears: readonly number[] = [
    1919, 1950, 1970, 1982, 1993, 1997, 2006, 2014, 2020, 2024, 2040, 2075,
  ],
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const sampleState = startPlayingLife(createInitialLifeState(2026));
  const seen = new Set<string>();

  for (const yr of sampleYears) {
    const yrMarket = resolveMarketYear(yr, 'sideways', 2026 + yr).market;
    const yrState = { ...sampleState, year: yr, currentMarket: yrMarket };

    for (const ev of events) {
      const title = resolveEventTitle(ev, yrState, yrMarket);
      for (const rule of CHOICE_TELEGRAPH_TITLE_RULES) {
        if (rule.pattern.test(title)) {
          const key = `${ev.id}|title|${rule.pattern.source}`;
          if (seen.has(key)) continue;
          seen.add(key);
          violations.push({
            kind: 'choice_telegraphing',
            eventId: ev.id,
            field: 'title',
            year: yr,
            detail: `Choice telegraphing (${rule.reason}) in ${ev.id}.title (${yr}): "${title}"`,
          });
        }
      }

      for (const ch of ev.choices) {
        const label = resolveChoiceLabel(ch, yrState, yrMarket);
        for (const rule of CHOICE_TELEGRAPH_LABEL_RULES) {
          if (rule.pattern.test(label)) {
            const key = `${ev.id}|${ch.id}|${rule.pattern.source}`;
            if (seen.has(key)) continue;
            seen.add(key);
            violations.push({
              kind: 'choice_telegraphing',
              eventId: ev.id,
              field: `choice.${ch.id}.label`,
              year: yr,
              detail: `Choice telegraphing (${rule.reason}) in ${ev.id}:${ch.id} (${yr}): "${label}"`,
            });
          }
        }
      }
    }
  }

  return violations;
}

/**
 * Checks all endings' title, summary, narrative, and unlockHint against AGENTS.md rules.
 */
export function auditEndingsWritingCompliance(
  endings: readonly EndingDefinition[],
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const check = (endingId: string, field: string, text: string, checkDecorative: boolean) => {
    if (checkDecorative && hasDecorativePunctuation(text)) {
      violations.push({
        kind: 'decorative_punctuation',
        eventId: endingId,
        field,
        detail: `Decorative punctuation in ending ${endingId}.${field}: "${text}"`,
      });
    }
    if (text.includes('**') || text.includes('==')) {
      violations.push({
        kind: 'raw_markdown',
        eventId: endingId,
        field,
        detail: `Raw markdown symbol in ending ${endingId}.${field}: "${text}"`,
      });
    }
    if (GRADE_RANK_PATTERN.test(text)) {
      violations.push({
        kind: 'grade_rank',
        eventId: endingId,
        field,
        detail: `Grade rank label in ending ${endingId}.${field}: "${text}"`,
      });
    }
    for (const phrase of findForbiddenAiPhrases(text)) {
      violations.push({
        kind: 'forbidden_phrase',
        eventId: endingId,
        field,
        detail: `Forbidden AI phrase "${phrase}" in ending ${endingId}.${field}`,
      });
    }
  };

  for (const ending of endings) {
    check(ending.id, 'title', ending.title, true);
    check(ending.id, 'summary', ending.summary, false);
    check(ending.id, 'narrative', ending.narrative, false);
    check(ending.id, 'unlockHint', ending.unlockHint, true);
  }
  return violations;
}

/**
 * Verifies structural pool invariants across all events (unique IDs, valid ages, 3~5 choices, >=3 unconditional).
 */
export function auditEventPoolIntegrity(events: readonly LifeEventDefinition[]): string[] {
  const errors: string[] = [];
  const idSet = new Set<string>();

  for (const ev of events) {
    if (idSet.has(ev.id)) {
      errors.push(`Duplicate event id: ${ev.id}`);
    }
    idSet.add(ev.id);

    if (ev.minAge < 0 || ev.maxAge > 132 || ev.minAge > ev.maxAge) {
      errors.push(`Invalid age range for ${ev.id}: ${ev.minAge}..${ev.maxAge}`);
    }
    if (ev.minYear !== undefined && ev.maxYear !== undefined && ev.minYear > ev.maxYear) {
      errors.push(`Invalid year range for ${ev.id}: ${ev.minYear}..${ev.maxYear}`);
    }
    if (ev.choices.length < 3 || ev.choices.length > 5) {
      errors.push(`Invalid choice count for ${ev.id}: ${ev.choices.length} (expected 3..5)`);
    }
    const unconditionalCount = ev.choices.filter((c) => !c.condition).length;
    if (unconditionalCount < 3) {
      errors.push(
        `Event ${ev.id} has only ${unconditionalCount} unconditional choices (minimum 3)`,
      );
    }
    const choiceIds = new Set(ev.choices.map((c) => c.id));
    if (choiceIds.size !== ev.choices.length) {
      errors.push(`Duplicate choice id inside ${ev.id}`);
    }
  }

  return errors;
}

function estimateDoubleEntryNetWorthDelta(
  eff: {
    windfallCashMan?: number;
    cashDeltaMan?: number;
    krStockDeltaMan?: number;
    usStockDeltaMan?: number;
    highRiskDeltaMan?: number;
    debtDeltaMan?: number;
    debtForgiveMan?: number;
  },
  probeState: Pick<
    LifeSimState,
    'age' | 'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan' | 'otherDebtMan' | 'mortgageDebtMan'
  >,
): number {
  const buckets = {
    cashMan: probeState.cashMan + Math.max(0, eff.windfallCashMan ?? 0),
    krStockMan: probeState.krStockMan,
    usStockMan: probeState.usStockMan,
    highRiskMan: probeState.highRiskMan,
  };
  let otherDebt = probeState.otherDebtMan;
  let mortgageDebt = probeState.mortgageDebtMan;

  const explicitCashInflow = Math.max(0, eff.cashDeltaMan ?? 0);
  if (explicitCashInflow > 0) {
    buckets.cashMan += explicitCashInflow;
  }

  let actualEquityOutflow = 0;
  const entries: Array<['krStockMan' | 'usStockMan' | 'highRiskMan', number | undefined]> = [
    ['krStockMan', eff.krStockDeltaMan],
    ['usStockMan', eff.usStockDeltaMan],
    ['highRiskMan', eff.highRiskDeltaMan],
  ];
  for (const [k, raw] of entries) {
    if (raw && raw < 0) {
      const sold = Math.min(buckets[k], -raw);
      buckets[k] -= sold;
      actualEquityOutflow += sold;
    }
  }

  const directSwapFunding = Math.max(0, actualEquityOutflow - explicitCashInflow);
  const totalPosEq =
    Math.max(0, eff.krStockDeltaMan ?? 0) +
    Math.max(0, eff.usStockDeltaMan ?? 0) +
    Math.max(0, eff.highRiskDeltaMan ?? 0);
  const explicitDebtFunding = Math.max(0, eff.debtDeltaMan ?? 0);
  const requestedDebtRepay = Math.max(0, -(eff.debtDeltaMan ?? 0));

  const withdraw = (amt: number, allowDebt: boolean): number => {
    let rem = Math.max(0, amt);
    for (const k of ['cashMan', 'krStockMan', 'usStockMan', 'highRiskMan'] as const) {
      if (rem <= 0) break;
      const take = Math.min(buckets[k], rem);
      buckets[k] -= take;
      rem -= take;
    }
    if (rem > 0 && allowDebt) {
      otherDebt += rem;
      return amt;
    }
    return amt - rem;
  };

  let actualDebtRepayCashOutflow = 0;
  let actualEquityCashOutflow = 0;
  if (eff.cashDeltaMan && eff.cashDeltaMan < 0) {
    const requestedOutflow = -eff.cashDeltaMan;
    const debtRepayNeedingCash = Math.max(0, requestedDebtRepay - directSwapFunding);
    const requestedDebtCashPortion = Math.min(requestedOutflow, debtRepayNeedingCash);
    const afterDebtRequest = requestedOutflow - requestedDebtCashPortion;

    const swapLeftForEquity = Math.max(0, directSwapFunding - requestedDebtRepay);
    const equityNeedingCash =
      probeState.age >= 20
        ? Math.max(0, totalPosEq - explicitDebtFunding - swapLeftForEquity)
        : 0;
    const requestedEquityCashPortion = Math.min(afterDebtRequest, equityNeedingCash);
    const mandatoryExpenseOutflow =
      requestedOutflow - requestedDebtCashPortion - requestedEquityCashPortion;

    if (mandatoryExpenseOutflow > 0) {
      withdraw(mandatoryExpenseOutflow, true);
    }
    if (requestedDebtCashPortion > 0) {
      const repayableDebt = otherDebt + mortgageDebt;
      const debtCap = Math.max(0, repayableDebt - Math.min(repayableDebt, directSwapFunding));
      const liquidNow =
        buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan;
      const debtCashTarget = Math.min(requestedDebtCashPortion, debtCap, liquidNow);
      if (debtCashTarget > 0) {
        actualDebtRepayCashOutflow = withdraw(debtCashTarget, false);
      }
    }
    if (requestedEquityCashPortion > 0) {
      actualEquityCashOutflow = withdraw(requestedEquityCashPortion, false);
    }
  }

  let remainingDirectSwap = directSwapFunding;
  if (eff.debtDeltaMan) {
    if (eff.debtDeltaMan > 0) {
      otherDebt += explicitDebtFunding;
    } else {
      const totalDebtBefore = otherDebt + mortgageDebt;
      const capped = Math.min(totalDebtBefore, requestedDebtRepay);
      const fromSwap = Math.min(capped, remainingDirectSwap);
      remainingDirectSwap -= fromSwap;
      const fromExplicitCash = Math.min(capped - fromSwap, actualDebtRepayCashOutflow);
      const remNeed = capped - fromSwap - fromExplicitCash;
      const fromCash = Math.min(buckets.cashMan, remNeed);
      buckets.cashMan -= fromCash;
      let rem = fromSwap + fromExplicitCash + fromCash;
      const rOther = Math.min(otherDebt, rem);
      otherDebt -= rOther;
      rem -= rOther;
      const rMort = Math.min(mortgageDebt, rem);
      mortgageDebt -= rMort;
    }
  }

  if (eff.debtForgiveMan && eff.debtForgiveMan > 0) {
    let forgive = eff.debtForgiveMan;
    const fOther = Math.min(otherDebt, forgive);
    otherDebt -= fOther;
    forgive -= fOther;
    const fMort = Math.min(mortgageDebt, forgive);
    mortgageDebt -= fMort;
  }

  let remainingEqFunding = actualEquityCashOutflow + remainingDirectSwap + explicitDebtFunding;
  for (const [k, raw] of entries) {
    if (!raw || raw <= 0) continue;
    if (probeState.age < 20) {
      buckets[k] += raw;
      continue;
    }
    const direct = Math.min(raw, remainingEqFunding);
    remainingEqFunding -= direct;
    const extra = raw - direct;
    const fromCash = Math.min(buckets.cashMan, extra);
    buckets.cashMan -= fromCash;
    buckets[k] += direct + fromCash;
  }

  const nwBefore =
    probeState.cashMan +
    probeState.krStockMan +
    probeState.usStockMan +
    probeState.highRiskMan -
    probeState.otherDebtMan -
    probeState.mortgageDebtMan;
  const nwAfter =
    buckets.cashMan +
    buckets.krStockMan +
    buckets.usStockMan +
    buckets.highRiskMan -
    otherDebt -
    mortgageDebt;
  return nwAfter - nwBefore;
}

function stripNarrativeKeys(eff: Record<string, unknown>): string {
  const { outcomeText: _o, milestoneTag: _m, scheduleEvent: _s, ...rest } = eff;
  return JSON.stringify(rest);
}

/**
 * Verifies that every choice's preview and actual branches obey strict honesty & double-entry accounting
 * across multiple representative player states (including low-cash and zero-liquid states):
 * - Never promises higher stat gains or hides guaranteed stat penalties in preview
 * - Never inflates inflows or hides guaranteed cash outflows, debt, or living cost increases
 * - Never mints unfunded equity in static, preview, success, or failure branches (age >= 20)
 * - Never pushes a low-cash player into unintended debt on an unleveraged investment choice
 * - Never pays investment profits on zero invested capital or advertises upfront cash windfall on cash bets
 * - Never puts phantom flags in preview that appear in neither outcome
 */
export function auditChoicePreviewHonesty(
  events: readonly LifeEventDefinition[],
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const base = startPlayingLife(createInitialLifeState(2026));
  const probeSetups = [
    {
      tag: 'mid_jeonse',
      age: 35,
      year: 2020,
      regime: 'sideways' as const,
      career: 'tech_it' as const,
      housing: 'jeonse' as const,
      cashMan: 15000,
      krStockMan: 10000,
      usStockMan: 10000,
      highRiskMan: 5000,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 6000,
      flags: [] as string[],
    },
    {
      tag: 'low_cash_rent',
      age: 26,
      year: 2015,
      regime: 'sideways' as const,
      career: 'sme_office' as const,
      housing: 'monthly_rent' as const,
      cashMan: 300,
      krStockMan: 200,
      usStockMan: 200,
      highRiskMan: 100,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 2500,
      annualIncomeMan: 3400,
      flags: [] as string[],
    },
    {
      tag: 'thin_cash_100',
      age: 28,
      year: 2017,
      regime: 'sideways' as const,
      career: 'sme_office' as const,
      housing: 'monthly_rent' as const,
      cashMan: 100,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 3400,
      flags: [] as string[],
    },
    {
      tag: 'zero_liquid',
      age: 32,
      year: 2018,
      regime: 'sideways' as const,
      career: 'sme_office' as const,
      housing: 'monthly_rent' as const,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 4000,
      flags: [] as string[],
    },
    {
      tag: 'owner_rate_shock',
      age: 42,
      year: 2022,
      regime: 'rate_shock' as const,
      career: 'conglomerate' as const,
      housing: 'owner' as const,
      cashMan: 4000,
      krStockMan: 6000,
      usStockMan: 6000,
      highRiskMan: 1500,
      homeValueMan: 70000,
      mortgageDebtMan: 32000,
      otherDebtMan: 3000,
      annualIncomeMan: 8000,
      flags: ['married', 'has_child', 'bought_home'],
    },
    {
      tag: 'late_crash',
      age: 54,
      year: 2008,
      regime: 'crash' as const,
      career: 'startup_founder' as const,
      housing: 'owner' as const,
      cashMan: 35000,
      krStockMan: 20000,
      usStockMan: 20000,
      highRiskMan: 8000,
      homeValueMan: 85000,
      mortgageDebtMan: 8000,
      otherDebtMan: 0,
      annualIncomeMan: 11000,
      flags: ['married', 'startup_founder', 'arc_startup_active', 'arc_startup_scaled'],
    },
    {
      tag: 'historic_1950',
      age: 28,
      year: 1950,
      regime: 'crash' as const,
      career: 'sme_office' as const,
      housing: 'monthly_rent' as const,
      cashMan: 800,
      krStockMan: 200,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 200,
      annualIncomeMan: 2600,
      annualPensionMan: 0,
      bioAugmentLevel: 0,
      bioMaintenanceCostMan: 0,
      flags: [] as string[],
    },
    {
      tag: 'senior_retired_72',
      age: 72,
      year: 2038,
      regime: 'sideways' as const,
      career: 'retired' as const,
      housing: 'owner' as const,
      cashMan: 9000,
      krStockMan: 6000,
      usStockMan: 8000,
      highRiskMan: 0,
      homeValueMan: 55000,
      mortgageDebtMan: 5000,
      otherDebtMan: 0,
      annualIncomeMan: 0,
      annualPensionMan: 1600,
      bioAugmentLevel: 0,
      bioMaintenanceCostMan: 0,
      flags: ['married', 'has_child'],
    },
    {
      tag: 'cyber_bio_95',
      age: 95,
      year: 2072,
      regime: 'expansion' as const,
      career: 'retired' as const,
      housing: 'owner' as const,
      cashMan: 6000,
      krStockMan: 4000,
      usStockMan: 12000,
      highRiskMan: 1000,
      homeValueMan: 60000,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 0,
      annualPensionMan: 1800,
      bioAugmentLevel: 1,
      bioMaintenanceCostMan: 420,
      flags: ['bio_augmented'],
    },
    {
      tag: 'senior_zero_cash_80',
      age: 80,
      year: 2060,
      regime: 'sideways' as const,
      career: 'retired' as const,
      housing: 'monthly_rent' as const,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 0,
      annualPensionMan: 1200,
      bioAugmentLevel: 1,
      bioMaintenanceCostMan: 420,
      flags: ['bio_augmented'],
    },
  ];

  const probes = probeSetups.map((p) => {
    const market = { ...resolveMarketYear(p.year, p.regime, 123).market, regime: p.regime };
    const state: LifeSimState = {
      ...base,
      age: p.age,
      year: p.year,
      career: p.career,
      housing: p.housing,
      currentMarket: market,
      cashMan: p.cashMan,
      krStockMan: p.krStockMan,
      usStockMan: p.usStockMan,
      highRiskMan: p.highRiskMan,
      homeValueMan: p.homeValueMan,
      mortgageDebtMan: p.mortgageDebtMan,
      otherDebtMan: p.otherDebtMan,
      annualIncomeMan: p.annualIncomeMan,
      annualPensionMan:
        'annualPensionMan' in p && p.annualPensionMan !== undefined
          ? p.annualPensionMan
          : base.annualPensionMan,
      bioAugmentLevel:
        'bioAugmentLevel' in p && p.bioAugmentLevel !== undefined
          ? p.bioAugmentLevel
          : base.bioAugmentLevel,
      bioMaintenanceCostMan:
        'bioMaintenanceCostMan' in p && p.bioMaintenanceCostMan !== undefined
          ? p.bioMaintenanceCostMan
          : base.bioMaintenanceCostMan,
      flags: [...p.flags],
      stats: { career: 60, literacy: 60, happiness: 60, health: 65 },
    };
    return { tag: p.tag, state, market };
  });
  const richProbe = probes[0]!;
  const zeroProbe = probes.find((p) => p.tag === 'zero_liquid')!;

  const statKeys = ['career', 'literacy', 'happiness', 'health'] as const;
  const seenKeys = new Set<string>();
  const pushViolation = (eventId: string, field: string, detail: string) => {
    const k = `${eventId}|${field}`;
    if (seenKeys.has(k)) return;
    seenKeys.add(k);
    violations.push({
      kind: 'preview_dishonesty',
      eventId,
      field,
      detail,
    });
  };

  const checkDoubleEntryAccounting = (
    ev: LifeEventDefinition,
    choiceId: string,
    branchTag: 'static' | 'preview' | 'success' | 'failure',
    eff: {
      windfallCashMan?: number;
      cashDeltaMan?: number;
      krStockDeltaMan?: number;
      usStockDeltaMan?: number;
      highRiskDeltaMan?: number;
      debtDeltaMan?: number;
    },
    probeTag: string,
    probeState: LifeSimState,
  ) => {
    if (ev.maxAge < 20) return;

    const posEq =
      Math.max(0, eff.krStockDeltaMan ?? 0) +
      Math.max(0, eff.usStockDeltaMan ?? 0) +
      Math.max(0, eff.highRiskDeltaMan ?? 0);
    if (posEq <= 0) return;

    const actualNegEq =
      Math.min(probeState.krStockMan, Math.max(0, -(eff.krStockDeltaMan ?? 0))) +
      Math.min(probeState.usStockMan, Math.max(0, -(eff.usStockDeltaMan ?? 0))) +
      Math.min(probeState.highRiskMan, Math.max(0, -(eff.highRiskDeltaMan ?? 0)));
    const cashOut = Math.max(0, -(eff.cashDeltaMan ?? 0));
    const cashIn = Math.max(0, eff.cashDeltaMan ?? 0);
    const windfall = Math.max(0, eff.windfallCashMan ?? 0);
    const debtIn = Math.max(0, eff.debtDeltaMan ?? 0);
    const debtRepay = Math.max(0, -(eff.debtDeltaMan ?? 0));
    const directSwap = Math.max(0, actualNegEq - cashIn);
    const explicitRepay = Math.min(
      debtRepay,
      probeState.otherDebtMan + probeState.mortgageDebtMan,
      cashOut + directSwap,
    );
    const explicitPool = Math.max(0, cashOut + directSwap - explicitRepay) + debtIn;
    const unspentWindfall = Math.max(0, windfall - cashOut);
    const maxLegitimateFunding = explicitPool + unspentWindfall;

    if (posEq > maxLegitimateFunding + 1) {
      pushViolation(
        ev.id,
        `choice.${choiceId}.${branchTag}.unfundedEquity`,
        `Double-entry violation in ${ev.id}:${choiceId} (${branchTag}, ${probeTag}) — equity +${posEq} exceeds explicit funding ${maxLegitimateFunding}`,
      );
    }

    if (branchTag !== 'failure') {
      const liquidAvailable =
        probeState.cashMan +
        probeState.krStockMan +
        probeState.usStockMan +
        probeState.highRiskMan -
        actualNegEq +
        windfall +
        cashIn;
      if (cashOut > liquidAvailable + 1) {
        pushViolation(
          ev.id,
          `choice.${choiceId}.${branchTag}.unintendedDebt`,
          `Low-cash debt creation in ${ev.id}:${choiceId} (${branchTag}, ${probeTag}) — cash outflow ${cashOut} exceeds available liquid ${liquidAvailable} on equity buy`,
        );
      }
    }
  };

  for (const ev of events) {
    for (const ch of ev.choices) {
      if (typeof ch.effect !== 'function') {
        for (const { tag, state: probeState } of probes) {
          checkDoubleEntryAccounting(ev, ch.id, 'static', ch.effect, tag, probeState);
        }
        continue;
      }

      // Check cash-funded stochastic bets for upfront preview windfalls and zero-capital profits/debt
      if (ev.maxAge >= 20) {
        const prevRich = ch.effect(richProbe.state, richProbe.market, { isPreview: true });
        const sucRich = ch.effect(richProbe.state, richProbe.market, { forceOutcome: 'success' });
        const failRich = ch.effect(richProbe.state, richProbe.market, { forceOutcome: 'failure' });
        const actualRich = ch.effect(richProbe.state, richProbe.market);
        const prevRichSig = stripNarrativeKeys(prevRich as unknown as Record<string, unknown>);
        const sucRichSig = stripNarrativeKeys(sucRich as unknown as Record<string, unknown>);
        const failRichSig = stripNarrativeKeys(failRich as unknown as Record<string, unknown>);
        const actualRichSig = stripNarrativeKeys(actualRich as unknown as Record<string, unknown>);
        const isStochastic =
          prevRichSig !== sucRichSig &&
          prevRichSig !== failRichSig &&
          actualRichSig !== prevRichSig;

        if (isStochastic) {
          const richPosEq =
            Math.max(0, prevRich.krStockDeltaMan ?? 0) +
            Math.max(0, prevRich.usStockDeltaMan ?? 0) +
            Math.max(0, prevRich.highRiskDeltaMan ?? 0);
          const richNetCashOut = Math.max(
            0,
            -(prevRich.cashDeltaMan ?? 0) - Math.max(0, prevRich.windfallCashMan ?? 0),
          );
          const isCashFundedBet =
            richPosEq > 0 && richNetCashOut > 0 && (prevRich.debtDeltaMan ?? 0) <= 0;

          if (isCashFundedBet) {
            if ((prevRich.windfallCashMan ?? 0) > 0) {
              pushViolation(
                ev.id,
                `choice.${ch.id}.preview.upfrontWindfall`,
                `Preview dishonesty in ${ev.id}:${ch.id} — cash-funded risky bet advertises upfront windfallCashMan=${prevRich.windfallCashMan} in preview`,
              );
            }
            const prevZero = ch.effect(zeroProbe.state, zeroProbe.market, { isPreview: true });
            const sucZero = ch.effect(zeroProbe.state, zeroProbe.market, {
              forceOutcome: 'success',
            });
            const failZero = ch.effect(zeroProbe.state, zeroProbe.market, {
              forceOutcome: 'failure',
            });
            for (const [bTag, effZero] of [
              ['preview', prevZero],
              ['success', sucZero],
              ['failure', failZero],
            ] as const) {
              const zeroPosEq =
                Math.max(0, effZero.krStockDeltaMan ?? 0) +
                Math.max(0, effZero.usStockDeltaMan ?? 0) +
                Math.max(0, effZero.highRiskDeltaMan ?? 0);
              if (
                zeroPosEq > 0 ||
                (effZero.windfallCashMan ?? 0) > 0 ||
                (effZero.cashDeltaMan ?? 0) < 0 ||
                (effZero.debtDeltaMan ?? 0) > 0
              ) {
                pushViolation(
                  ev.id,
                  `choice.${ch.id}.${bTag}.zeroCapitalProfit`,
                  `Zero-capital accounting violation in ${ev.id}:${ch.id} (${bTag}, zero_liquid) — cash=${effZero.cashDeltaMan ?? 0}, wf=${effZero.windfallCashMan ?? 0}, eq=${zeroPosEq}, debt=${effZero.debtDeltaMan ?? 0}`,
                );
              }
            }
          }
        }
      }

      for (const { tag, state: probeState, market } of probes) {
        const prev = ch.effect(probeState, market, { isPreview: true });
        const suc = ch.effect(probeState, market, { forceOutcome: 'success' });
        const fail = ch.effect(probeState, market, { forceOutcome: 'failure' });

        // Always enforce double-entry accounting on all resolved branches (even deterministic choices)
        checkDoubleEntryAccounting(ev, ch.id, 'preview', prev, tag, probeState);
        checkDoubleEntryAccounting(ev, ch.id, 'success', suc, tag, probeState);
        checkDoubleEntryAccounting(ev, ch.id, 'failure', fail, tag, probeState);

        const prevSig = stripNarrativeKeys(prev as unknown as Record<string, unknown>);
        const sucSig = stripNarrativeKeys(suc as unknown as Record<string, unknown>);
        const failSig = stripNarrativeKeys(fail as unknown as Record<string, unknown>);
        if (prevSig === sucSig || prevSig === failSig) continue;

        // Deterministic contextual helpers (resolveContextualInvestEffect / resolveDebtRepayEffect)
        // execute identically in preview and actual play, whereas stochastic choices differ from their
        // forced branches without using hidden state-only preview overrides. Still check strict bounds
        // whenever prev differs from BOTH forced outcomes AND also matches neither deterministic actual branch.
        const actualSample = ch.effect(probeState, market);
        const actualSig = stripNarrativeKeys(actualSample as unknown as Record<string, unknown>);
        // If actual play returns the EXACT same deterministic third branch as preview (e.g. thinCash/lowCash),
        // it is an honest deterministic contextual preview, not a stochastic preview.
        if (actualSig === prevSig && prevSig !== sucSig && prevSig !== failSig) {
          continue;
        }

        for (const k of statKeys) {
          const pVal = prev.statsDelta?.[k] ?? 0;
          const maxVal = Math.max(suc.statsDelta?.[k] ?? 0, fail.statsDelta?.[k] ?? 0);
          if (pVal > maxVal) {
            pushViolation(
              ev.id,
              `choice.${ch.id}.preview.statsDelta.${k}`,
              `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — preview ${k}=${pVal} exceeds max actual ${maxVal}`,
            );
          }
        }

        const numericChecks: Array<{
          field:
            | 'windfallCashMan'
            | 'cashDeltaMan'
            | 'highRiskDeltaMan'
            | 'krStockDeltaMan'
            | 'usStockDeltaMan'
            | 'incomeDeltaMan';
        }> = [
          { field: 'windfallCashMan' },
          { field: 'cashDeltaMan' },
          { field: 'highRiskDeltaMan' },
          { field: 'krStockDeltaMan' },
          { field: 'usStockDeltaMan' },
          { field: 'incomeDeltaMan' },
        ];
        for (const { field } of numericChecks) {
          const pVal = prev[field] ?? 0;
          const maxVal = Math.max(suc[field] ?? 0, fail[field] ?? 0);
          if (pVal > maxVal) {
            pushViolation(
              ev.id,
              `choice.${ch.id}.preview.${field}`,
              `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — preview ${field}=${pVal} exceeds max actual ${maxVal}`,
            );
          }
        }

        const pDebt = prev.debtDeltaMan ?? 0;
        const minDebt = Math.min(suc.debtDeltaMan ?? 0, fail.debtDeltaMan ?? 0);
        if (pDebt < minDebt) {
          pushViolation(
            ev.id,
            `choice.${ch.id}.preview.debtDeltaMan`,
            `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — preview debtDeltaMan=${pDebt} understates min actual ${minDebt}`,
          );
        }

        const pLiving = prev.livingCostDeltaMan ?? 0;
        const minLiving = Math.min(suc.livingCostDeltaMan ?? 0, fail.livingCostDeltaMan ?? 0);
        if (pLiving < minLiving) {
          pushViolation(
            ev.id,
            `choice.${ch.id}.preview.livingCostDeltaMan`,
            `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — preview livingCostDeltaMan=${pLiving} understates min actual ${minLiving}`,
          );
        }

        const pMult = prev.incomeMultiplier ?? 1;
        const maxMult = Math.max(suc.incomeMultiplier ?? 1, fail.incomeMultiplier ?? 1);
        if (pMult > maxMult + 1e-6) {
          pushViolation(
            ev.id,
            `choice.${ch.id}.preview.incomeMultiplier`,
            `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — preview incomeMultiplier=${pMult} exceeds max actual ${maxMult}`,
          );
        }

        const pNet = estimateDoubleEntryNetWorthDelta(prev, probeState);
        const maxNet = Math.max(
          estimateDoubleEntryNetWorthDelta(suc, probeState),
          estimateDoubleEntryNetWorthDelta(fail, probeState),
        );
        if (pNet > maxNet + 1) {
          pushViolation(
            ev.id,
            `choice.${ch.id}.preview.netWorthDelta`,
            `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — preview netWorthDelta=${pNet} exceeds max actual ${maxNet}`,
          );
        }

        for (const fl of prev.addFlags ?? []) {
          const inSuc = (suc.addFlags ?? []).includes(fl);
          const inFail = (fail.addFlags ?? []).includes(fl);
          if (!inSuc && !inFail) {
            pushViolation(
              ev.id,
              `choice.${ch.id}.preview.addFlags.${fl}`,
              `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — phantom flag "${fl}" absent from both outcomes`,
            );
          }
        }
      }
    }
  }

  return violations;
}

const POSITIVE_OR_PRINCIPAL_SAFE_ENDING_IDS: ReadonlySet<string> = new Set([
  'early_fire_quiet',
  'bottom_comeback_compound',
  'childhood_shareholder_50y',
  'fulltime_trader_solitude',
  'arc_startup_exit',
  'arc_contrarian_cycle_master',
  'arc_conviction_tenbagger',
  'multi_cycle_all_weather',
  'angel_network_patron',
  'solo_global_nomad',
  'quiet_millionaire_minimalist',
  'phoenix_debt_comeback',
  'imf_survivor_builder',
  'regional_to_seoul_roots',
  'hometown_compound_freedom',
  'gangnam_own_pace',
  'yeonkkeul_wave_survivor',
  'genz_us_ai_builder',
  'suburb_commuter_pillar',
  'arc_reconstruction_jackpot',
  'arc_global_dollar_settler',
  'arc_corporate_executive',
  'arc_family_shield_balance',
  'arc_solo_business_owner',
  'arc_cashflow_architect',
  'arc_second_act_master',
  'rural_return_homesteader',
  'multi_home_rent_landlord',
  'startup_game_changer',
  'high_birth_steward',
  'scam_proof_defender',
  'three_crash_survivor',
  'dividend_pension_retiree',
  'stock_focus_renter',
  'debt_free_home_peace',
  'career_salary_climber',
  'freelance_craft_veteran',
  'knowledge_creator_author',
  'public_servant_steady',
  'late_bloomer_40s',
  'family_and_time_first',
  'ordinary_salary_billion',
  'inflation_eroded_saver',
  'safety_deposit_citizen',
  'debt_recovery_rebuilder',
]);

/**
 * Verifies deterministic open-ending, 60-ending, and butterfly-report consistency against
 * final net worth, debt, housing, age, endReason, era accuracy, and AGENTS.md writing compliance.
 */
export function auditOpenEndingConsistency(
  endedStates: readonly LifeSimState[],
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  for (const state of endedStates) {
    const res = state.result;
    if (!res) continue;
    const oe = res.openEnding;
    const id = `seed:${state.profile.seed}:${res.finalAge}`;
    const fullText = [oe.title, oe.subtitle, ...oe.paragraphs, oe.legacyLine].join(' ');
    const butterflyText = res.butterflyEffects.map((b) => `${b.habit} ${b.impact}`).join(' ');
    const combinedEndingText = `${fullText} ${butterflyText}`;

    if (oe.title.trim().length < 6 || oe.paragraphs.length < 3 || oe.legacyLine.trim().length < 10) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'structure',
        detail: `Incomplete open ending structure in ${id}: title="${oe.title}"`,
      });
    }
    if (hasDecorativePunctuation(oe.title)) {
      violations.push({
        kind: 'decorative_punctuation',
        eventId: id,
        field: 'openEnding.title',
        detail: `Decorative punctuation in openEnding.title (${id}): "${oe.title}"`,
      });
    }
    if (combinedEndingText.includes('**') || combinedEndingText.includes('==')) {
      violations.push({
        kind: 'raw_markdown',
        eventId: id,
        field: 'openEnding',
        detail: `Raw markdown symbol in openEnding (${id})`,
      });
    }
    if (GRADE_RANK_PATTERN.test(combinedEndingText)) {
      violations.push({
        kind: 'grade_rank',
        eventId: id,
        field: 'openEnding',
        detail: `Grade rank label in openEnding (${id})`,
      });
    }
    for (const phrase of findForbiddenAiPhrases(combinedEndingText)) {
      violations.push({
        kind: 'forbidden_phrase',
        eventId: id,
        field: 'openEnding',
        detail: `Forbidden AI phrase "${phrase}" in openEnding (${id})`,
      });
    }

    // Strict 60-ending & wealth-text truthfulness (zero negative-wealth / debt-free / housing contradictions)
    if (res.finalNetWorthMan < 0) {
      if (oe.wealthBand !== 'debt') {
        violations.push({
          kind: 'open_ending_inconsistency',
          eventId: id,
          field: 'wealthBand',
          detail: `Negative net worth ${res.finalNetWorthMan} classified as ${oe.wealthBand} in ${id}`,
        });
      }
      if (POSITIVE_OR_PRINCIPAL_SAFE_ENDING_IDS.has(res.ending.id)) {
        violations.push({
          kind: 'open_ending_inconsistency',
          eventId: id,
          field: 'endingWealthMismatch',
          detail: `Negative net worth ${res.finalNetWorthMan} assigned incompatible ending ${res.ending.id} in ${id}`,
        });
      }
      if (/자산은\s*남았|넉넉한\s*자산|거액의\s*자산|수십억/.test(fullText)) {
        violations.push({
          kind: 'open_ending_inconsistency',
          eventId: id,
          field: 'wealthProse',
          detail: `Wealth contradiction for negative netWorth ${res.finalNetWorthMan} in ${id}: "${oe.title}"`,
        });
      }
    }
    if (
      res.ending.id === 'debt_free_home_peace' &&
      (state.housing !== 'owner' || state.mortgageDebtMan > 100 || state.otherDebtMan > 100)
    ) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'endingDebtFreeHome',
        detail: `debt_free_home_peace assigned with housing=${state.housing}, mortgage=${state.mortgageDebtMan}, otherDebt=${state.otherDebtMan} in ${id}`,
      });
    }
    if (res.ending.id === 'stock_focus_renter' && state.housing === 'owner') {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'endingRenterMismatch',
        detail: `stock_focus_renter assigned while housing=owner in ${id}`,
      });
    }
    if (
      /빚\s*없는\s*내\s*집을\s*세워/.test(oe.title) &&
      (state.housing !== 'owner' || state.mortgageDebtMan > 100 || state.otherDebtMan > 100)
    ) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'homeRootsDebtProse',
        detail: `Debt-free home title contradicts housing=${state.housing}, mortgage=${state.mortgageDebtMan}, otherDebt=${state.otherDebtMan} in ${id}: "${oe.title}"`,
      });
    }
    if (/(은퇴자|영유아|학생)의\s*자리를\s*지키며/.test(fullText)) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'careerTitleProse',
        detail: `Awkward careerTitle prose in openEnding (${id}): "${fullText}"`,
      });
    }

    // Strict age & endReason truthfulness
    if (res.finalAge < 60 && /예순의\s*은퇴\s*정산|백세\s*너머/.test(fullText)) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'ageProse',
        detail: `Age contradiction for finalAge ${res.finalAge} in ${id}: "${oe.title}"`,
      });
    }
    if (res.endReason === 'retirement_60' && res.finalAge !== 60) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'endReason',
        detail: `retirement_60 ended at age ${res.finalAge} instead of 60 in ${id}`,
      });
    }
    if (res.endReason === 'cyber_transcendence' && (state.bioAugmentLevel < 2 || res.finalAge < 100)) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'endReason',
        detail: `cyber_transcendence triggered at age ${res.finalAge} bio=${state.bioAugmentLevel} in ${id}`,
      });
    }

    // Strict family-status truthfulness (non-parents never receive child-inheritance prose; solo never called 가장)
    const hasChild = state.flags.includes('has_child');
    const hasSpouse = state.flags.includes('married');
    const hasPartner = state.flags.includes('cohabiting_partner');
    const isRemarried = state.flags.includes('remarried');
    const isTwilightDivorced = state.flags.includes('twilight_divorce');
    if (!hasChild && /자녀와\s*가족의\s*다음\s*출발선/.test(fullText)) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'familyProse',
        detail: `Child-legacy contradiction for non-parent in ${id}: "${oe.legacyLine}"`,
      });
    }
    if (!hasSpouse && !hasChild && /든든한\s*가장|가족과\s*웃는\s*가장/.test(oe.title)) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'familyTitle',
        detail: `Householder title contradiction for solo/divorced non-parent in ${id}: "${oe.title}"`,
      });
    }
    if (hasPartner && !hasSpouse && /홀로\s*완주한/.test(oe.title)) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'cohabitTitle',
        detail: `Solo-finish title contradicts cohabiting_partner in ${id}: "${oe.title}"`,
      });
    }
    if (isRemarried && /평생\s*함께한\s*배우자/.test(oe.legacyLine)) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'remarriedLegacy',
        detail: `Lifelong-spouse legacy contradicts remarried trajectory in ${id}: "${oe.legacyLine}"`,
      });
    }
    if (isTwilightDivorced && /두\s*번째\s*가정의\s*온기/.test(oe.title)) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'twilightDivorceTitle',
        detail: `Remarried-warmth title contradicts twilight_divorce in ${id}: "${oe.title}"`,
      });
    }

    // Full historical era accuracy across openEnding & butterflyEffects
    for (const rule of ERA_ANACHRONISM_RULES) {
      if (state.year < rule.minYear && rule.term.test(combinedEndingText)) {
        const match = combinedEndingText.match(rule.term);
        violations.push({
          kind: 'era_anachronism',
          eventId: id,
          field: 'endingEra',
          year: state.year,
          detail: `Ending/butterfly anachronism "${match?.[0] ?? rule.term.source}" in ${id} (${state.year} < ${rule.minYear})`,
        });
      }
    }

    // Dynamic entity particle agreement across openEnding & butterflyEffects
    const endingCast = deriveLifeCast(state.profile);
    const endingEntityNames = [
      state.profile.characterName,
      state.careerTitle,
      endingCast.friend,
      endingCast.mentor,
      endingCast.partner,
      endingCast.partnerTitle,
      ...state.relationships.map((m) => m.name),
    ];
    const endingRoErr = detectKoreanParticleRoMismatch(combinedEndingText);
    if (endingRoErr) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'endingParticleRo',
        detail: `${endingRoErr} in openEnding (${id})`,
      });
    }
    const endingEntityErr = detectNamedEntityParticleMismatch(
      combinedEndingText,
      endingEntityNames,
    );
    if (endingEntityErr) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'endingParticleEntity',
        detail: `${endingEntityErr} in openEnding (${id})`,
      });
    }
  }
  return violations;
}

/**
 * Single Source of Truth patterns detecting choice labels that contradict the player's live state
 * (e.g. repaying existing debt when debt=0, selling held stocks when stocks=0, buying a first home
 * when already homeowner, or negotiating salary/promotions when already retired).
 */
export const CHOICE_CONTEXT_MISMATCH_PATTERNS = {
  repayExistingDebt:
    /기존\s*대출.*상환|학자금.*원금부터\s*갚|대출\s*원금.*(상환|갚)|가계\s*대출부터\s*정리|대출\s*상환표를\s*짜|고정금리\s*(대환|갈아타기)|원금.*일부.*(상환|갚)|빚부터\s*갚|빚\s*정리에\s*쏟|더\s*큰\s*빚이\s*쌓이기|명예퇴직금으로\s*(대출|빚)을\s*정리|부채를\s*모두\s*털어|신용대출\s*원금부터\s*털어|대출\s*이자를\s*막고|보유\s*주택\s*대출을\s*줄이고|대출을\s*먼저\s*줄이고|금리인하요구권|대출\s*금리\s*조정|대출\s*이자\s*낮추기/,
  sellHeldStocks:
    /주식\s*매도를\s*멈추|보유\s*(중인\s*)?주식.*매도|무리한\s*고배당을\s*정리|배당\s*성향이\s*무리한\s*종목을\s*정리|고배당\s*종목을\s*정리/,
  buyFirstHome: /내\s*집\s*마련\s*계약금|내\s*이름으로\s*첫\s*집/,
  activeWorkPromotion: /승진과\s*야근|승진\s*욕심|이직\s*기회\s*탐색/,
} as const;

export function detectChoiceContextMismatch(
  label: string,
  state: Pick<
    LifeSimState,
    'otherDebtMan' | 'mortgageDebtMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan' | 'housing' | 'career'
  >,
): string | null {
  const totalDebt = state.otherDebtMan + state.mortgageDebtMan;
  const totalStocks = state.krStockMan + state.usStockMan + state.highRiskMan;
  if (totalDebt <= 0 && CHOICE_CONTEXT_MISMATCH_PATTERNS.repayExistingDebt.test(label)) {
    return 'zero_debt_repay_label';
  }
  if (totalStocks <= 0 && CHOICE_CONTEXT_MISMATCH_PATTERNS.sellHeldStocks.test(label)) {
    return 'zero_stock_sell_label';
  }
  if (state.housing === 'owner' && CHOICE_CONTEXT_MISMATCH_PATTERNS.buyFirstHome.test(label)) {
    return 'already_owner_first_home_label';
  }
  if (state.career === 'retired' && CHOICE_CONTEXT_MISMATCH_PATTERNS.activeWorkPromotion.test(label)) {
    return 'retired_work_promotion_label';
  }
  return null;
}

/**
 * Probes every event and choice across edge states (zero debt, zero stocks, existing homeowner,
 * retired career, and zero cash) to guarantee labels stay coherent with live state and zero-cash
 * contextual investment choices never falsely claim partial equity purchases.
 */
export function auditChoiceContextHonesty(
  events: readonly LifeEventDefinition[],
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const base = startPlayingLife(createInitialLifeState(2026));
  const seen = new Set<string>();

  const push = (eventId: string, field: string, detail: string) => {
    const key = `${eventId}|${field}`;
    if (seen.has(key)) return;
    seen.add(key);
    violations.push({
      kind: 'choice_context_mismatch',
      eventId,
      field,
      detail,
    });
  };

  for (const ev of events) {
    const probeAge = Math.min(ev.maxAge, Math.max(ev.minAge, 35));
    const probeYear = Math.min(ev.maxYear ?? 2024, Math.max(ev.minYear ?? 2024, 2024));
    const market = resolveMarketYear(probeYear, 'sideways', 400 + probeYear).market;
    const commonBase: LifeSimState = {
      ...base,
      age: probeAge,
      year: probeYear,
      currentMarket: market,
      stats: { career: 65, literacy: 65, happiness: 65, health: 65 },
      flags: ['married', 'has_child', 'arc_startup_active', 'arc_family_active', 'arc_dividend_active'],
      cashMan: 6000,
      krStockMan: 4000,
      usStockMan: 4000,
      highRiskMan: 500,
      annualIncomeMan: 6000,
    };

    const edgeProbes: Array<{ tag: string; state: LifeSimState }> = [
      {
        tag: 'zero_debt',
        state: { ...commonBase, otherDebtMan: 0, mortgageDebtMan: 0 },
      },
      {
        tag: 'zero_stock',
        state: { ...commonBase, krStockMan: 0, usStockMan: 0, highRiskMan: 0 },
      },
      {
        tag: 'owner_housing',
        state: {
          ...commonBase,
          housing: 'owner',
          homeValueMan: 50000,
          mortgageDebtMan: 12000,
          cashMan: 15000,
        },
      },
      {
        tag: 'owner_zero_debt',
        state: {
          ...commonBase,
          housing: 'owner',
          homeValueMan: 50000,
          mortgageDebtMan: 0,
          otherDebtMan: 0,
          cashMan: 15000,
        },
      },
      {
        tag: 'retired_career',
        state: { ...commonBase, career: 'retired', annualIncomeMan: 0 },
      },
      {
        tag: 'zero_cash',
        state: { ...commonBase, cashMan: 0, krStockMan: 0, usStockMan: 0, highRiskMan: 0 },
      },
    ];

    for (const { tag, state: probeState } of edgeProbes) {
      if (ev.condition && !ev.condition(probeState, market)) continue;
      for (const ch of ev.choices) {
        if (ch.condition && !ch.condition(probeState, market)) continue;
        const label = resolveChoiceLabel(ch, probeState, market);
        const mismatch = detectChoiceContextMismatch(label, probeState);
        if (mismatch) {
          push(
            ev.id,
            `choice.${ch.id}.${mismatch}`,
            `Context mismatch (${mismatch}, probe=${tag}) in ${ev.id}:${ch.id}: "${label}"`,
          );
        }
        if (tag === 'zero_cash' && typeof ch.effect === 'function') {
          const eff = ch.effect(probeState, market);
          const posEq =
            Math.max(0, eff.krStockDeltaMan ?? 0) +
            Math.max(0, eff.usStockDeltaMan ?? 0) +
            Math.max(0, eff.highRiskDeltaMan ?? 0);
          if (posEq === 0 && eff.outcomeText && /일부만\s*옮겼습니다/.test(eff.outcomeText)) {
            push(
              ev.id,
              `choice.${ch.id}.zero_cash_false_invest`,
              `Zero-cash invest contradiction in ${ev.id}:${ch.id} — moved 0 equity but outcomeText claims partial transfer`,
            );
          }
        }
      }
    }
  }

  return violations;
}

/**
 * Enforces mobile 1-screen choice ergonomics (max label length <= maxChars across sample years)
 * so 3~5 choice cards stay scannable without wrapping into 3+ lines on 390px viewports.
 */
export function auditChoiceLabelErgonomics(
  events: readonly LifeEventDefinition[],
  maxChars = 36,
  sampleYears: readonly number[] = WRITING_AUDIT_SAMPLE_YEARS,
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const base = startPlayingLife(createInitialLifeState(2026));
  const seen = new Set<string>();

  for (const yr of sampleYears) {
    const market = resolveMarketYear(yr, 'sideways', 2026 + yr).market;
    const states: LifeSimState[] = [
      {
        ...base,
        year: yr,
        currentMarket: market,
        flags: ['married', 'has_child'],
        housing: 'jeonse',
        otherDebtMan: 2000,
        krStockMan: 2000,
      },
      {
        ...base,
        year: yr,
        currentMarket: market,
        flags: [],
        housing: 'owner',
        otherDebtMan: 0,
        mortgageDebtMan: 0,
        krStockMan: 0,
        usStockMan: 0,
        highRiskMan: 0,
      },
    ];
    for (const st of states) {
      for (const ev of events) {
        for (const ch of ev.choices) {
          const label = resolveChoiceLabel(ch, st, market);
          if (label.length > maxChars) {
            const key = `${ev.id}|${ch.id}|${label}`;
            if (seen.has(key)) continue;
            seen.add(key);
            violations.push({
              kind: 'choice_label_bloat',
              eventId: ev.id,
              field: `choice.${ch.id}.label`,
              year: yr,
              detail: `Choice label exceeds ${maxChars} chars (${label.length}) in ${ev.id}:${ch.id} (${yr}): "${label}"`,
            });
          }
        }
      }
    }
  }

  return violations;
}

export type HumanDilemmaIssueKind =
  | 'pareto_dominated'
  | 'unviable_trap'
  | 'unanimous_winner';

export interface HumanDilemmaIssue {
  eventId: string;
  category: LifeEventDefinition['category'];
  minAge: number;
  maxAge: number;
  title: string;
  kind: HumanDilemmaIssueKind;
  choiceId: string;
  rivalChoiceId?: string;
  choiceLabel: string;
  gapOrMargin: number;
  detail: string;
}

function humanNetWealthMan(eff: EventChoiceEffect): number {
  return (
    (eff.windfallCashMan ?? 0) +
    (eff.cashDeltaMan ?? 0) +
    (eff.krStockDeltaMan ?? 0) +
    (eff.usStockDeltaMan ?? 0) +
    (eff.highRiskDeltaMan ?? 0) -
    (eff.debtDeltaMan ?? 0)
  );
}

function hasHumanStructuralPivot(eff: EventChoiceEffect): boolean {
  return Boolean(
    eff.setCareer ||
      eff.setHousing ||
      eff.setRegion ||
      eff.buyHome ||
      eff.sellHome ||
      eff.startArcId ||
      eff.triggerEarlyFire ||
      eff.triggerOptionalRetirement60 ||
      eff.triggerCyberTranscendence ||
      eff.bioAugmentDelta ||
      eff.enableReverseMortgage ||
      eff.triggerPassing ||
      eff.scheduleEvent ||
      eff.chainNextEventId,
  );
}

function scoreHumanAdultLenses(eff: EventChoiceEffect): {
  prudent: number;
  balanced: number;
  ambitious: number;
} {
  const nw = humanNetWealthMan(eff);
  const hr = eff.highRiskDeltaMan ?? 0;
  const eq = (eff.krStockDeltaMan ?? 0) + (eff.usStockDeltaMan ?? 0);
  const debt = eff.debtDeltaMan ?? 0;
  const inc = eff.incomeDeltaMan ?? 0;
  const mult = eff.incomeMultiplier ?? 1;
  const lc = eff.livingCostDeltaMan ?? 0;
  const pen = eff.pensionDeltaMan ?? 0;
  const st = eff.statsDelta ?? {};
  const c = st.career ?? 0;
  const l = st.literacy ?? 0;
  const ha = st.happiness ?? 0;
  const he = st.health ?? 0;
  const buyHome = eff.buyHome;

  const allocEquityPct = eff.setAllocation
    ? (eff.setAllocation.krStockPct ?? 0) +
      (eff.setAllocation.usStockPct ?? 0) +
      (eff.setAllocation.highRiskPct ?? 0)
    : null;

  const prudent =
    (nw - hr * 0.25) / 350 +
    eq / 600 +
    inc / 160 +
    (mult - 1) * 40 -
    lc / 140 +
    pen / 180 +
    l * 2.2 +
    c * 1.9 +
    he * 1.4 +
    ha * 1.1 +
    (debt > 0 && hr > 0 ? -3 : 0) +
    (buyHome ? (buyHome.isYeonkkeul ? -2 : 6) : 0) +
    (allocEquityPct !== null ? (allocEquityPct - 50) * 0.05 : 0);

  const balanced =
    (nw - hr * 0.4) / 400 +
    inc / 220 +
    (mult - 1) * 28 -
    lc / 130 +
    pen / 150 +
    ha * 2.5 +
    he * 2.4 +
    c * 1.2 +
    l * 1.1 +
    (buyHome ? (buyHome.isYeonkkeul ? -4 : 7) : 0) +
    (allocEquityPct !== null ? (50 - allocEquityPct) * 0.06 : 0);

  const ambitious =
    (nw + hr * 0.35 + eq * 0.25) / 350 +
    inc / 120 +
    (mult - 1) * 52 -
    lc / 180 +
    pen / 240 +
    c * 2.8 +
    l * 1.7 +
    ha * 0.7 +
    he * 0.8 +
    (buyHome ? 2 : 0) +
    (allocEquityPct !== null ? (allocEquityPct - 50) * 0.08 : 0);

  return { prudent, balanced, ambitious };
}

/**
 * Common-sense human dilemma audit (independent of bot personas.ts):
 * Evaluates all non-scheduled events across three realistic adult decision lenses
 * (prudent wealth builder, balanced work-life adult, ambitious climber) with zero random noise
 * and zero artificial gambler bonuses. Flags:
 * 1) Strict Pareto dominance (even best-case branch of B is strictly worse than A on every axis)
 * 2) Unviable cartoon traps (choice trails best by >= 22 pts across ALL three human lenses)
 * 3) Unanimous obvious winners (same #1 wins by >= 8.5 pts across ALL three human lenses)
 */
export function auditHumanCommonSenseDilemma(
  events: readonly LifeEventDefinition[],
): HumanDilemmaIssue[] {
  const issues: HumanDilemmaIssue[] = [];
  const base = startPlayingLife(createInitialLifeState(2026));

  for (const ev of events) {
    if (ev.isScheduledOnly) continue;
    const uncond = ev.choices.filter((c) => !c.condition && !c.isSpecial);
    if (uncond.length < 2) continue;

    const age = Math.min(ev.maxAge, Math.max(ev.minAge, 34));
    const year = Math.min(ev.maxYear ?? 2026, Math.max(ev.minYear ?? 2020, 2022));
    const market = resolveMarketYear(year, 'sideways', 2026 + year).market;
    const probe: LifeSimState = {
      ...base,
      age,
      year,
      currentMarket: market,
      career: age >= 61 ? 'retired' : age < 20 ? 'student' : 'sme_office',
      housing: 'jeonse',
      cashMan: 3500,
      krStockMan: 2500,
      usStockMan: 3500,
      otherDebtMan: 1500,
      mortgageDebtMan: 0,
      stats: { career: 58, literacy: 60, happiness: 58, health: 60 },
    };
    const title = resolveEventTitle(ev, probe, market);

    const rows = uncond.map((ch) => {
      const prev = resolveChoiceEffect(ev.id, ch, probe, market, { isPreview: true });
      const suc = resolveChoiceEffect(ev.id, ch, probe, market, { forceOutcome: 'success' });
      const fail = resolveChoiceEffect(ev.id, ch, probe, market, { forceOutcome: 'failure' });
      const isStochastic =
        humanNetWealthMan(suc) !== humanNetWealthMan(fail) ||
        JSON.stringify(suc.statsDelta ?? {}) !== JSON.stringify(fail.statsDelta ?? {});

      const sPrev = scoreHumanAdultLenses(prev);
      const sSuc = scoreHumanAdultLenses(suc);
      const sFail = scoreHumanAdultLenses(fail);

      const scores = isStochastic
        ? {
            prudent: sSuc.prudent * 0.5 + sFail.prudent * 0.5,
            balanced: sSuc.balanced * 0.45 + sFail.balanced * 0.55,
            ambitious: sSuc.ambitious * 0.68 + sFail.ambitious * 0.32,
          }
        : sPrev;

      return {
        id: ch.id,
        label: resolveChoiceLabel(ch, probe, market),
        eff: prev,
        suc,
        isStochastic,
        scores,
        pivot: hasHumanStructuralPivot(prev) || hasHumanStructuralPivot(suc),
        hasAllocOrInvest: Boolean(
          prev.setAllocation ||
            (prev.krStockDeltaMan ?? 0) !== 0 ||
            (prev.usStockDeltaMan ?? 0) !== 0 ||
            (prev.highRiskDeltaMan ?? 0) !== 0 ||
            (suc.highRiskDeltaMan ?? 0) !== 0,
        ),
      };
    });

    // 1. Strict Pareto dominance (ignoring risk-return allocation shifts & structural life pivots)
    const paretoFlagged = new Set<string>();
    for (let i = 0; i < rows.length; i += 1) {
      for (let j = 0; j < rows.length; j += 1) {
        if (i === j) continue;
        const a = rows[i]!;
        const b = rows[j]!;
        if (paretoFlagged.has(b.id)) continue;
        if (a.pivot || b.pivot) continue;
        if (b.hasAllocOrInvest && !a.hasAllocOrInvest) continue;
        const bBest = b.isStochastic ? b.suc : b.eff;
        const aSt = a.eff.statsDelta ?? {};
        const bSt = bBest.statsDelta ?? {};
        const aVec = [
          humanNetWealthMan(a.eff),
          a.eff.incomeDeltaMan ?? 0,
          -(a.eff.livingCostDeltaMan ?? 0),
          a.eff.pensionDeltaMan ?? 0,
          aSt.career ?? 0,
          aSt.literacy ?? 0,
          aSt.happiness ?? 0,
          aSt.health ?? 0,
        ];
        const bVec = [
          humanNetWealthMan(bBest),
          bBest.incomeDeltaMan ?? 0,
          -(bBest.livingCostDeltaMan ?? 0),
          bBest.pensionDeltaMan ?? 0,
          bSt.career ?? 0,
          bSt.literacy ?? 0,
          bSt.happiness ?? 0,
          bSt.health ?? 0,
        ];
        const geAll = aVec.every((v, idx) => v >= bVec[idx]!);
        const gtOne = aVec.some((v, idx) => v > bVec[idx]!);
        if (geAll && gtOne) {
          paretoFlagged.add(b.id);
          issues.push({
            eventId: ev.id,
            category: ev.category,
            minAge: ev.minAge,
            maxAge: ev.maxAge,
            title,
            kind: 'pareto_dominated',
            choiceId: b.id,
            rivalChoiceId: a.id,
            choiceLabel: b.label,
            gapOrMargin: 0,
            detail: `${a.id} 선택지가 모든 지표에서 ${b.id} 선택지를 일방 지배함`,
          });
        }
      }
    }

    // 2. Unviable cartoon traps (minGap >= 22 across all 3 human adult lenses)
    const maxP = Math.max(...rows.map((r) => r.scores.prudent));
    const maxB = Math.max(...rows.map((r) => r.scores.balanced));
    const maxA = Math.max(...rows.map((r) => r.scores.ambitious));
    for (const r of rows) {
      if (r.pivot || paretoFlagged.has(r.id)) continue;
      const minGap = Math.min(
        maxP - r.scores.prudent,
        maxB - r.scores.balanced,
        maxA - r.scores.ambitious,
      );
      if (minGap >= 22) {
        issues.push({
          eventId: ev.id,
          category: ev.category,
          minAge: ev.minAge,
          maxAge: ev.maxAge,
          title,
          kind: 'unviable_trap',
          choiceId: r.id,
          choiceLabel: r.label,
          gapOrMargin: Number(minGap.toFixed(1)),
          detail: `3종 합리적 성인 기준 모두에서 최선 대비 ${minGap.toFixed(1)}점 이상 밀리는 함정 선택지`,
        });
      }
    }

    // 3. Unanimous obvious winner across all 3 human adult lenses (minMargin >= 8.5)
    const topP = [...rows].sort((x, y) => y.scores.prudent - x.scores.prudent);
    const topB = [...rows].sort((x, y) => y.scores.balanced - x.scores.balanced);
    const topA = [...rows].sort((x, y) => y.scores.ambitious - x.scores.ambitious);
    if (topP[0]!.id === topB[0]!.id && topB[0]!.id === topA[0]!.id) {
      const minMargin = Math.min(
        topP[0]!.scores.prudent - topP[1]!.scores.prudent,
        topB[0]!.scores.balanced - topB[1]!.scores.balanced,
        topA[0]!.scores.ambitious - topA[1]!.scores.ambitious,
      );
      if (minMargin >= 8.5) {
        issues.push({
          eventId: ev.id,
          category: ev.category,
          minAge: ev.minAge,
          maxAge: ev.maxAge,
          title,
          kind: 'unanimous_winner',
          choiceId: topP[0]!.id,
          choiceLabel: topP[0]!.label,
          gapOrMargin: Number(minMargin.toFixed(1)),
          detail: `3종 합리적 성인 기준 모두가 ${topP[0]!.id}를 최소 +${minMargin.toFixed(1)}점 차 단독 정답으로 선택`,
        });
      }
    }
  }

  return issues;
}

const NATIVE_DECADE_BASE_MAP: Readonly<Record<string, number>> = {
  서른: 30,
  마흔: 40,
  쉰: 50,
  예순: 60,
  일흔: 70,
  여든: 80,
  아흔: 90,
  구순: 90,
  팔십: 80,
};

const EXACT_YOUNG_AGE_PATTERNS: ReadonlyArray<{ pattern: RegExp; expectedAge: number; label: string }> = [
  { pattern: /(?:^|\s)여덟\s*살(?![\s,]*아홉)/, expectedAge: 8, label: '여덟 살' },
  { pattern: /(?:^|\s)(?<!여덟\s)아홉\s*살/, expectedAge: 9, label: '아홉 살' },
  { pattern: /(?:^|\s)열\s*살(?!\s*(?:주주|무렵|전후|시절|때|설날에))/, expectedAge: 10, label: '열 살' },
  { pattern: /(?:^|\s)열한\s*살/, expectedAge: 11, label: '열한 살' },
  { pattern: /(?:^|\s)열두\s*살/, expectedAge: 12, label: '열두 살' },
  { pattern: /(?:^|\s)열세\s*살/, expectedAge: 13, label: '열세 살' },
  { pattern: /(?:^|\s)열네\s*살|(?:^|\s)열넷(?=\s|,|$)/, expectedAge: 14, label: '열넷' },
  { pattern: /(?:^|\s)열다섯(?:\s*살)?(?=\s|,|$)/, expectedAge: 15, label: '열다섯' },
  { pattern: /(?:^|\s)열여섯(?:\s*살)?(?=\s|,|$)/, expectedAge: 16, label: '열여섯' },
  { pattern: /(?:^|\s)열일곱(?:\s*살)?(?=\s|,|$)/, expectedAge: 17, label: '열일곱' },
  { pattern: /(?:^|\s)열여덟(?:\s*살)?(?!\s*(?:전후|무렵))(?=\s|,|$)/, expectedAge: 18, label: '열여덟' },
  { pattern: /(?:^|\s)열아홉(?:\s*살)?(?=\s|,|$)/, expectedAge: 19, label: '열아홉' },
  {
    pattern: /(?:^|\s)스무\s*살(?!\s*(?:앞둔|을\s*코앞|처럼|시절|기분|첫\s*(?:여행|계좌)|성인))/,
    expectedAge: 20,
    label: '스무 살',
  },
  { pattern: /(?:^|\s)스물한\s*살/, expectedAge: 21, label: '스물한 살' },
  { pattern: /(?:^|\s)스물두\s*살/, expectedAge: 22, label: '스물두 살' },
  { pattern: /(?:^|\s)쉰아홉(?=\s|,|$)/, expectedAge: 59, label: '쉰아홉' },
];

const CAREER_TITLE_HARDCODED_AGE_PATTERN =
  /(?:[1-9]0대|[0-9]{1,3}세|스무|스물|서른|마흔|쉰|예순|일흔|여든|아흔|구순)/;

const AGE_COPY_FAST_HINT =
  /(?:[0-9]0대|[0-9]{1,3}세|100년|여덟|아홉|열\s*살|열[한두세네넷다여일아]|스무|스물|서른|마흔|쉰|예순|일흔|여든|아흔|구순|팔십|백\s*(?:세|살|십)|한\s*세기)/;

function detectAgeCopyMismatchInText(
  text: string,
  age: number,
  fieldKind: 'title' | 'description' | 'label' | 'detail' | 'outcome' | 'milestone' | 'ripple' | 'careerTitle',
): string | null {
  if (!text) return null;

  if (fieldKind === 'careerTitle') {
    const m = text.match(CAREER_TITLE_HARDCODED_AGE_PATTERN);
    if (m) {
      return `Persistent careerTitle hardcodes age token "${m[0]}" ("${text}")`;
    }
    return null;
  }

  if (!AGE_COPY_FAST_HINT.test(text)) return null;

  // 1. Native Korean decade sub-bands: 서른/마흔/쉰/예순/일흔/여든/아흔 + 초반/중반/후반
  for (const m of text.matchAll(/(서른|마흔|쉰|예순|일흔|여든|아흔)\s*(초반|중반|후반)/g)) {
    const base = NATIVE_DECADE_BASE_MAP[m[1]!]!;
    const sub = m[2]!;
    const min = sub === '초반' ? base : sub === '중반' ? base + 4 : base + 7;
    const max = sub === '초반' ? base + 3 : sub === '중반' ? base + 6 : base + 9;
    if (age < min || age > max) {
      return `"${m[0]}" does not match live age ${age} (expected ${min}..${max})`;
    }
  }

  // 2. Digit decade sub-bands: 20대 초반, 40대 중반, 60대 초반 (skip future/past projections)
  if (fieldKind !== 'detail') {
    for (const m of text.matchAll(
      /([1-9])0대\s*(초반|중반|후반)(?!\s*(?:까지|이후|출발|충격|관심사|소득|준비|맞|열|시절|때|의\s*관심사))/g,
    )) {
      const base = Number(m[1]) * 10;
      const sub = m[2]!;
      const min =
        sub === '초반' ? base : sub === '중반' ? base + 4 : base === 10 ? 16 : base + 7;
      const max = sub === '초반' ? base + 3 : sub === '중반' ? base + 6 : base + 9;
      if (age < min || age > max) {
        return `"${m[0]}" does not match live age ${age} (expected ${min}..${max})`;
      }
    }
  }

  // 3. Approaching age ("50대 앞둔", "마흔 앞둔", "여든을 앞두고", "60세 은퇴를 앞둔")
  for (const m of text.matchAll(
    /([2-9])0대\s*(?:을|를)?\s*(?:앞둔|앞두고)|([2-9]0)세(?:\s*은퇴)?(?:을|를)?\s*(?:앞둔|앞두고)|(스무\s*살|마흔|쉰|예순|일흔|여든|아흔|구순)(?:을|를)?\s*(?:앞둔|앞두고|코앞에)/g,
  )) {
    let target = 0;
    if (m[1]) target = Number(m[1]) * 10;
    else if (m[2]) target = Number(m[2]);
    else if (m[3]) {
      target = m[3].startsWith('스무') ? 20 : (NATIVE_DECADE_BASE_MAP[m[3]] ?? 0);
    }
    if (target > 0 && (age >= target || age < target - 6)) {
      return `"${m[0]}" does not match live age ${age} (expected ${target - 6}..${target - 1})`;
    }
  }

  // 4. Past / over age ("일흔 너머", "구순 너머", "마흔 넘겨", "마흔을 넘기며", "115세 너머", "팔십을 훌쩍 넘기고")
  for (const m of text.matchAll(
    /(마흔|쉰|예순|일흔|여든|아흔|구순|팔십)(?:을|를)?\s*(훌쩍\s*)?(?:넘어|너머|넘겨|넘기고|넘기며)/g,
  )) {
    const base = NATIVE_DECADE_BASE_MAP[m[1]!]!;
    const isHuljjeok = Boolean(m[2]);
    const isStrictOver = /넘겨|넘기고|넘기며/.test(m[0]);
    const min = isHuljjeok ? base + 3 : isStrictOver ? base + 1 : base;
    const max = base + 9;
    if (age < min || age > max) {
      return `"${m[0]}" does not match live age ${age} (expected ${min}..${max})`;
    }
  }

  // 5. Centenarian / 115+ claims (excluding future-goal phrasing like "100세 너머로 늘려", "100세 시대", "120세 너머의 도전")
  const over115 = text.match(/115세\s*너머/);
  if (over115 && age < 115) {
    return `"${over115[0]}" does not match live age ${age} (expected >= 115)`;
  }
  const over110Huljjeok = text.match(/백십\s*년을\s*훌쩍/);
  if (over110Huljjeok && age < 113) {
    return `"${over110Huljjeok[0]}" does not match live age ${age} (expected >= 113)`;
  }
  const near100 = text.match(/백\s*(?:세|살)\s*가까이/);
  if (near100 && age < 93) {
    return `"${near100[0]}" does not match live age ${age} (expected >= 93)`;
  }
  const over100 = text.match(
    /백\s*살이\s*넘어도|백\s*세를\s*넘긴|백\s*세\s*너머(?!로\s*늘려|의\s*시간을\s*열어)|한\s*세기를\s*(?:훌쩍\s*넘긴|건넌)|한\s*세기\s*넘는|한\s*세기의\s*(?:기억|추억)|지난\s*100년의/,
  );
  if (over100 && age < 95) {
    return `"${over100[0]}" does not match live age ${age} (expected >= 95)`;
  }

  // 6. Explicit range claims ("80~90대에도", "팔십 년", "열 살 무렵", "열여덟 전후", "마흔 무렵")
  if (/80~90대에도/.test(text) && (age < 80 || age > 99)) {
    return `"80~90대에도" does not match live age ${age} (expected 80..99)`;
  }
  if (/지나온\s*팔십\s*년/.test(text) && (age < 80 || age > 89)) {
    return `"지나온 팔십 년" does not match live age ${age} (expected 80..89)`;
  }
  if (/열\s*살\s*무렵/.test(text) && (age < 9 || age > 11)) {
    return `"열 살 무렵" does not match live age ${age} (expected 9..11)`;
  }
  if (/열여덟\s*전후/.test(text) && (age < 17 || age > 19)) {
    return `"열여덟 전후" does not match live age ${age} (expected 17..19)`;
  }
  if (/마흔\s*무렵/.test(text) && (age < 38 || age > 43)) {
    return `"마흔 무렵" does not match live age ${age} (expected 38..43)`;
  }

  // 7. Exact age / standalone decade in title, milestone, and label
  if (fieldKind === 'title' || fieldKind === 'milestone') {
    const leadDigitAge = text.match(/^([0-9]{1,3})세(?:\s|,)(?!\s*(?:은퇴를\s*앞둔|은퇴\s*완주|너머|이후|시대|전))/);
    if (leadDigitAge) {
      const expected = Number(leadDigitAge[1]);
      if (age !== expected) {
        return `Title/milestone "${leadDigitAge[0].trim()}" does not match live age ${age}`;
      }
    }
    for (const rule of EXACT_YOUNG_AGE_PATTERNS) {
      if (rule.pattern.test(text) && age !== rule.expectedAge) {
        return `"${rule.label}" does not match live age ${age} (expected ${rule.expectedAge})`;
      }
    }
    for (const m of text.matchAll(
      /(?<!~)([2-9])0대(?!\s*(?:초반|중반|후반|앞둔|이후|까지|시절|경험|부터|맞춘|전|초|중|말))/g,
    )) {
      const decade = Number(m[1]) * 10;
      if (Math.floor(age / 10) * 10 !== decade) {
        return `"${m[0]}" does not match live age ${age} (expected ${decade}..${decade + 9})`;
      }
    }
  }

  if (fieldKind === 'title' || fieldKind === 'milestone' || fieldKind === 'label') {
    for (const m of text.matchAll(/(마흔|예순|일흔|여든|아흔)(?:의|에)(?!\s*(?:도전|기억|이후|전후))/g)) {
      const base = NATIVE_DECADE_BASE_MAP[m[1]!]!;
      if (age < base || age > base + 9) {
        return `"${m[0]}" does not match live age ${age} (expected ${base}..${base + 9})`;
      }
    }
  }

  // 8. Choice label future-age thresholds already passed
  if (fieldKind === 'label') {
    if (/55세까지\s*묶이는/.test(text) && age >= 55) {
      return `"55세까지 묶이는" is invalid at age ${age} (>= 55)`;
    }
    if (/예순\s*이후에도\s*일할/.test(text) && age >= 60) {
      return `"예순 이후에도 일할" is invalid at age ${age} (>= 60)`;
    }
  }

  // 9. Age-0 infant realism guard: newborn/first-birthday scenes must not imply solo school-age actions
  if (age === 0 && fieldKind === 'label') {
    const nonInfantAction = text.match(
      /그림책만\s*파고들|공터로\s*나가|마음껏\s*뛰놀|나가\s*뛰어놀|손님\s*흥정\s*지켜|방긋\s*손\s*흔들|조립\s*블록을\s*높이|놀이터\s*모래밭|도서관에서\s*빌려|밥\s*한\s*그릇|장난감을\s*정리|어린이집\s*또래|운동장을\s*누비|숲\s*체험|퍼즐과\s*그림\s*카드|지구본\s*앞에서|지도\s*펼쳐\s*보기/,
    );
    if (nonInfantAction) {
      return `Non-infant action "${nonInfantAction[0]}" is unrealistic at age 0`;
    }
  }

  return null;
}

/**
 * Exhaustively verifies that every event's rendered copy (title, description, choices, outcomes,
 * milestones, ripples, and persistent careerTitle) stays consistent with live `state.age` across
 * the entire `[minAge, maxAge]` range and any scheduled reachable age window.
 */
export function auditEventAgeCopyConsistency(
  events: readonly LifeEventDefinition[],
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const base = startPlayingLife(createInitialLifeState(2026));
  const flagSets: readonly string[][] = [[], [...AUDIT_ALL_FLAGS]];
  const eraBoundaries = [1940, 1970, 1990, 2004, 2011, 2024, 2070];
  const marketCache = new Map<number, ReturnType<typeof resolveMarketYear>['market']>();
  const getCachedMarket = (yr: number) => {
    let m = marketCache.get(yr);
    if (!m) {
      m = resolveMarketYear(yr, 'sideways', 200 + yr).market;
      marketCache.set(yr, m);
    }
    return m;
  };

  // Collect reachable scheduled ages for events triggered via scheduleEvent
  const scheduledRanges = new Map<string, { minAge: number; maxAge: number }>();
  for (const ev of events) {
    const sampleYr = Math.min(ev.maxYear ?? 2024, Math.max(ev.minYear ?? 2020, 2020));
    const market = getCachedMarket(sampleYr);
    for (const ch of ev.choices) {
      const effects =
        typeof ch.effect === 'function'
          ? [
              ch.effect({ ...base, age: ev.minAge, year: sampleYr, currentMarket: market }, market, {
                forceOutcome: 'success',
              }),
              ch.effect({ ...base, age: ev.minAge, year: sampleYr, currentMarket: market }, market, {
                forceOutcome: 'failure',
              }),
            ]
          : [ch.effect];
      for (const eff of effects) {
        if (!eff.scheduleEvent) continue;
        const s = eff.scheduleEvent;
        const tMin = ev.minAge + s.delayYears;
        const tMax = ev.maxAge + s.delayYears + (s.windowYears ?? 8);
        const prev = scheduledRanges.get(s.eventId);
        if (!prev) {
          scheduledRanges.set(s.eventId, { minAge: tMin, maxAge: tMax });
        } else {
          prev.minAge = Math.min(prev.minAge, tMin);
          prev.maxAge = Math.max(prev.maxAge, tMax);
        }
      }
    }
  }

  const seen = new Set<string>();
  const record = (eventId: string, field: string, age: number, reason: string) => {
    const key = `${eventId}|${field}|${reason.replace(/age \d+/, 'age X')}`;
    if (seen.has(key)) return;
    seen.add(key);
    violations.push({
      kind: 'age_copy_mismatch',
      eventId,
      field,
      detail: `Age mismatch in ${eventId}.${field} at age ${age}: ${reason}`,
    });
  };

  for (const ev of events) {
    const minYr = ev.minYear ?? 1900;
    const maxYr = ev.maxYear ?? 2160;
    const candidateYears = Array.from(
      new Set([
        Math.min(maxYr, Math.max(minYr, 2024)),
        ...eraBoundaries.filter((y) => y >= minYr && y <= maxYr),
      ]),
    );
    const markets = candidateYears.map((yr) => getCachedMarket(yr));

    const schedRange = scheduledRanges.get(ev.id);
    const minCheckAge = schedRange ? Math.min(ev.minAge, schedRange.minAge) : ev.minAge;
    const maxCheckAge = schedRange ? Math.max(ev.maxAge, schedRange.maxAge) : ev.maxAge;

    for (let age = minCheckAge; age <= maxCheckAge; age += 1) {
      // Respect explicit upper/lower age guards inside ev.condition when checking scheduled spillover
      const isOutsideDeclaredBounds = age < ev.minAge || age > ev.maxAge;
      const checkedPerAge = new Set<string>();
      const checkField = (
        field: string,
        text: string | undefined,
        fieldKind: 'title' | 'description' | 'label' | 'detail' | 'outcome' | 'milestone' | 'ripple' | 'careerTitle',
      ) => {
        if (!text) return;
        const dedupKey = `${fieldKind}|${text}`;
        if (checkedPerAge.has(dedupKey)) return;
        checkedPerAge.add(dedupKey);
        const err = detectAgeCopyMismatchInText(text, age, fieldKind);
        if (err) record(ev.id, field, age, err);
      };

      const hasDynamicCopy =
        typeof ev.title === 'function' ||
        typeof ev.description === 'function' ||
        ev.choices.some(
          (ch) => typeof ch.label === 'function' || typeof ch.effect === 'function',
        );

      // Check static fields once per age when inside declared bounds
      if (!isOutsideDeclaredBounds) {
        if (typeof ev.title === 'string') checkField('title', ev.title, 'title');
        if (typeof ev.description === 'string') checkField('description', ev.description, 'description');
        for (const ch of ev.choices) {
          if (typeof ch.label === 'string') checkField(`choice.${ch.id}.label`, ch.label, 'label');
          checkField(`choice.${ch.id}.detail`, ch.detail, 'detail');
          if (typeof ch.effect !== 'function') {
            checkField(`choice.${ch.id}.static.outcomeText`, ch.effect.outcomeText, 'outcome');
            checkField(`choice.${ch.id}.static.milestoneTag`, ch.effect.milestoneTag, 'milestone');
            checkField(`choice.${ch.id}.static.rippleLabel`, ch.effect.rippleLabel, 'ripple');
            checkField(`choice.${ch.id}.static.setCareerTitle`, ch.effect.setCareerTitle, 'careerTitle');
          }
        }
        if (!hasDynamicCopy) continue;
      }

      const marketsToRun = hasDynamicCopy || isOutsideDeclaredBounds ? markets : [markets[0]!];
      const flagsToRun = hasDynamicCopy || isOutsideDeclaredBounds ? flagSets : [flagSets[0]!];

      for (const market of marketsToRun) {
        for (const flags of flagsToRun) {
          const st: LifeSimState = {
            ...base,
            age,
            year: market.year,
            currentMarket: market,
            flags,
            cashMan: 12000,
            krStockMan: 4000,
            usStockMan: 4000,
          };
          if (isOutsideDeclaredBounds && ev.condition && !ev.condition(st, market)) {
            continue;
          }

          if (isOutsideDeclaredBounds || typeof ev.title === 'function') {
            checkField('title', resolveEventTitle(ev, st, market), 'title');
          }
          if (isOutsideDeclaredBounds || typeof ev.description === 'function') {
            checkField('description', resolveEventDescription(ev, st, market), 'description');
          }

          for (const ch of ev.choices) {
            if (isOutsideDeclaredBounds || typeof ch.label === 'function') {
              checkField(`choice.${ch.id}.label`, resolveChoiceLabel(ch, st, market), 'label');
            }
            if (isOutsideDeclaredBounds) {
              checkField(`choice.${ch.id}.detail`, ch.detail, 'detail');
            }

            if (typeof ch.effect === 'function') {
              const effs = [
                { tag: 'success', eff: ch.effect(st, market, { forceOutcome: 'success' }) },
                { tag: 'failure', eff: ch.effect(st, market, { forceOutcome: 'failure' }) },
              ];
              for (const { tag, eff } of effs) {
                checkField(`choice.${ch.id}.${tag}.outcomeText`, eff.outcomeText, 'outcome');
                checkField(`choice.${ch.id}.${tag}.milestoneTag`, eff.milestoneTag, 'milestone');
                checkField(`choice.${ch.id}.${tag}.rippleLabel`, eff.rippleLabel, 'ripple');
                checkField(`choice.${ch.id}.${tag}.setCareerTitle`, eff.setCareerTitle, 'careerTitle');
              }
            } else if (isOutsideDeclaredBounds) {
              checkField(`choice.${ch.id}.static.outcomeText`, ch.effect.outcomeText, 'outcome');
              checkField(`choice.${ch.id}.static.milestoneTag`, ch.effect.milestoneTag, 'milestone');
              checkField(`choice.${ch.id}.static.rippleLabel`, ch.effect.rippleLabel, 'ripple');
              checkField(`choice.${ch.id}.static.setCareerTitle`, ch.effect.setCareerTitle, 'careerTitle');
            }
          }
        }
      }
    }
  }

  return violations;
}

const VALID_RO_COMPOUND_SUFFIXES =
  /(?:경로|통로|판로|항로|선로|진로|근로|행로|순환로|테헤란로|중앙로|삼성로|간선로|광로)$/;

/**
 * Detects broken Korean instrumental/directional particle attachment (`으로`/`로`),
 * including attached postpositions (`로는`/`로도`/`로서`/`로써`/`로부터`/`로까지`),
 * e.g. `직장인로`, `과장로서`, `투자자으로`, `길으로`.
 */
export function detectKoreanParticleRoMismatch(text: string): string | null {
  if (!text) return null;
  for (const m of text.matchAll(
    /(?<![가-힣])([가-힣]+?)(으로|로)(?=(?:는|도|만|서|써|부터|까지)?(?:\s|$|[,.!?]))/g,
  )) {
    const stem = m[1]!;
    const part = m[2]!;
    const full = m[0];
    const code = stem.charCodeAt(stem.length - 1);
    if (code < 0xac00 || code > 0xd7a3) continue;
    const jong = (code - 0xac00) % 28;
    if (part === '으로' && (jong === 0 || jong === 8)) {
      return `Invalid Korean particle "${full}" (expected "${stem}로")`;
    }
    if (
      part === '로' &&
      stem.length >= 2 &&
      jong !== 0 &&
      jong !== 8 &&
      !VALID_RO_COMPOUND_SUFFIXES.test(full)
    ) {
      return `Invalid Korean particle "${full}" (expected "${stem}으로")`;
    }
  }
  return null;
}

const OUTCOME_ZERO_DEBT_REPAY_RE =
  /(?:대출\s*(?:원금)?을?\s*(?:줄였|갚았|상환|청산|털어|정리|덜었)|빚을?\s*(?:줄였|갚았|털어|정리|청산|덜었)|남은\s*빚을\s*(?:정리|갚|줄))/;
const OUTCOME_ZERO_DEBT_NEGATION_RE =
  /(?:학자금|대출\s*없이|대출을\s*내지|빚\s*없이|빚을\s*지지|남은\s*대출|갚을\s*대출이\s*없|없어|안\s*지|피했|막았|대출\s*상환\s*(?:계획|부담))/;
const OUTCOME_ZERO_REPAY_CLAIM_RE =
  /(?:소액만\s*상환|일부\s*상환|원금은?\s*조금만\s*줄이|대출\s*원금을?\s*(?:줄였|갚았|상환|청산|털어|정리|덜었))/;
const OUTCOME_ZERO_REPAY_NEGATION_RE =
  /(?:못하고|미뤘|못했|계획을\s*세웠|상환\s*부담|줄이지\s*못)/;
const OUTCOME_FULL_DEBT_CLEAR_RE =
  /(?:빚을?\s*(?:모두|완전히)\s*(?:정리|털어|갚았|청산)|은퇴\s*전날\s*빚을\s*정리하고\s*나니\s*어깨\s*위의\s*짐이\s*완전히|학자금\s*빚을\s*빠르게\s*정리하자)/;
const OUTCOME_ZERO_STOCK_SELL_RE =
  /(?:보유\s*(?:중인\s*)?(?:주식|종목|배당주)을?\s*(?:팔|매도|정리|청산)|주식을\s*(?:전량|일부|모두)?\s*(?:매도|팔아|처분|정리|청산)|꿈의\s*주식을\s*정리|아픈\s*손절을\s*실행|기존\s*물량을\s*끝까지\s*지켜)/;
const OUTCOME_ZERO_STOCK_NEGATION_RE = /(?:없어|않았|못했|대신|비워\s*둔)/;
const OUTCOME_ZERO_CASH_BUY_RE =
  /(?:일부만\s*옮겼|소액만\s*옮겼|분할\s*매수|추가\s*매수\s*자금|종잣돈을\s*넣어|현금을\s*투입|광고가\s*한창일\s*때\s*들어가|떨어지는\s*칼날을\s*잡았|주식을\s*(?:샀|매수|담았)|지분을?\s*담았|지분에\s*조금씩\s*돈을\s*실었|일부를?\s*분할해\s*담았|비중을\s*늘렸|자금을\s*나누었|기술주에\s*힘을\s*실었|나눠\s*담은\s*지수가|기업에\s*먼저\s*투자했|헬스케어에\s*투자했)/;
const OUTCOME_ZERO_CASH_NEGATION_RE = /(?:미루|보류|포기|없어|없었|부족해|않았|못했|대신|관망)/;
const OUTCOME_ALREADY_OWNER_RE =
  /(?:첫\s*집을?\s*(?:장만|마련)|내\s*집을?\s*처음\s*(?:장만|마련)|무주택을\s*벗어)/;
const OUTCOME_SIGN_GAIN_RE =
  /(?:큰\s*수익|차익을\s*실현|원금을\s*지켰|자산이\s*크게\s*불|목돈을\s*손에\s*쥐)/;
const OUTCOME_SIGN_GAIN_CAVEAT_RE = /(?:손실|줄었|깎였|비용|부담|대출|세금|반납|값)/;
const OUTCOME_SIGN_LOSS_RE =
  /(?:전액\s*손실|원금\s*(?:대부분|절반|모두)을?\s*(?:날렸|잃었)|막대한\s*빚을\s*졌)/;
const OUTCOME_SIGN_LOSS_CAVEAT_RE = /(?:만회|회복|보상|보험|합의금|매각|청산|건졌|남겼)/;

/**
 * Single Source of Truth checker verifying a resolved turn's `outcomeText` against
 * the pre-choice player state and actual `EventChoiceEffect` deltas.
 */
export function detectOutcomeContextMismatch(
  outcomeText: string,
  eff: EventChoiceEffect,
  stateBefore: Pick<
    LifeSimState,
    | 'age'
    | 'cashMan'
    | 'krStockMan'
    | 'usStockMan'
    | 'highRiskMan'
    | 'otherDebtMan'
    | 'mortgageDebtMan'
    | 'housing'
    | 'career'
    | 'annualIncomeMan'
  >,
): string | null {
  const trimmed = outcomeText.trim();
  if (trimmed.length < 8) return 'outcome_too_short';
  if (trimmed.length > 165) return 'outcome_too_long';

  const totalDebtBefore = stateBefore.otherDebtMan + stateBefore.mortgageDebtMan;
  const totalStocksBefore =
    stateBefore.krStockMan + stateBefore.usStockMan + stateBefore.highRiskMan;
  const totalLiquidBefore = stateBefore.cashMan + totalStocksBefore;
  const posEqReq =
    Math.max(0, eff.krStockDeltaMan ?? 0) +
    Math.max(0, eff.usStockDeltaMan ?? 0) +
    Math.max(0, eff.highRiskDeltaMan ?? 0);

  if (
    totalDebtBefore <= 0 &&
    (eff.debtDeltaMan ?? 0) === 0 &&
    (eff.debtForgiveMan ?? 0) <= 0 &&
    !eff.buyHome &&
    OUTCOME_ZERO_DEBT_REPAY_RE.test(trimmed) &&
    !OUTCOME_ZERO_DEBT_NEGATION_RE.test(trimmed)
  ) {
    return 'zero_debt_repay_outcome';
  }

  if (
    totalDebtBefore > 0 &&
    (eff.debtDeltaMan ?? 0) === 0 &&
    (eff.debtForgiveMan ?? 0) <= 0 &&
    !eff.buyHome &&
    !eff.sellHome &&
    OUTCOME_ZERO_REPAY_CLAIM_RE.test(trimmed) &&
    !OUTCOME_ZERO_REPAY_NEGATION_RE.test(trimmed)
  ) {
    return 'zero_repay_debt_outcome';
  }

  if (
    totalDebtBefore > 100 &&
    (eff.debtDeltaMan ?? 0) <= 0 &&
    (eff.debtForgiveMan ?? 0) <= 0 &&
    totalDebtBefore + (eff.debtDeltaMan ?? 0) > 100 &&
    OUTCOME_FULL_DEBT_CLEAR_RE.test(trimmed)
  ) {
    return 'unpaid_debt_full_payoff_outcome';
  }

  if (
    totalStocksBefore <= 0 &&
    (eff.krStockDeltaMan ?? 0) >= 0 &&
    (eff.usStockDeltaMan ?? 0) >= 0 &&
    (eff.highRiskDeltaMan ?? 0) >= 0 &&
    OUTCOME_ZERO_STOCK_SELL_RE.test(trimmed) &&
    !OUTCOME_ZERO_STOCK_NEGATION_RE.test(trimmed)
  ) {
    return 'zero_stock_sell_outcome';
  }

  if (
    stateBefore.age >= 20 &&
    totalLiquidBefore <= 0 &&
    posEqReq === 0 &&
    (eff.debtDeltaMan ?? 0) <= 0 &&
    (eff.windfallCashMan ?? 0) <= 0 &&
    (eff.cashDeltaMan ?? 0) >= 0 &&
    !eff.buyHome &&
    !eff.sellHome &&
    OUTCOME_ZERO_CASH_BUY_RE.test(trimmed) &&
    !OUTCOME_ZERO_CASH_NEGATION_RE.test(trimmed)
  ) {
    return 'zero_cash_false_invest_outcome';
  }

  if (
    stateBefore.age >= 20 &&
    totalLiquidBefore <= 0 &&
    (eff.pensionDeltaMan ?? 0) > 0 &&
    (eff.cashDeltaMan ?? 0) >= 0 &&
    /(?:현금이\s*부족해|투자를\s*미루|여유\s*현금이\s*없어|관망했)/.test(trimmed)
  ) {
    return 'zero_cash_free_pension_outcome';
  }

  if (
    stateBefore.housing === 'owner' &&
    !eff.buyHome &&
    !eff.sellHome &&
    OUTCOME_ALREADY_OWNER_RE.test(trimmed)
  ) {
    return 'already_owner_first_home_outcome';
  }

  const nwDelta = estimateDoubleEntryNetWorthDelta(eff, stateBefore);
  if (
    !eff.buyHome &&
    nwDelta <= -1500 &&
    OUTCOME_SIGN_GAIN_RE.test(trimmed) &&
    !OUTCOME_SIGN_GAIN_CAVEAT_RE.test(trimmed)
  ) {
    return 'sign_contradiction_gain_on_loss';
  }
  if (
    nwDelta >= 1500 &&
    OUTCOME_SIGN_LOSS_RE.test(trimmed) &&
    !OUTCOME_SIGN_LOSS_CAVEAT_RE.test(trimmed)
  ) {
    return 'sign_contradiction_loss_on_gain';
  }

  return null;
}

/**
 * Exhaustive meta-audit of `outcomeText` truthfulness & editorial compliance across all events:
 * - Zero decorative punctuation, forbidden AI phrases, raw markdown, grade ranks, or Korean `으로/로` errors
 * - Zero factual contradictions against live state (`zero_debt`, `zero_stock`, `zero_cash`, `owner`, `partial_debt_zero_cash`)
 * - Zero asymmetric zero-liquid failure guards (choices that guard zero-capital `success` text must also guard `failure` text)
 */
export function auditOutcomeTextConsistency(
  events: readonly LifeEventDefinition[],
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const base = startPlayingLife(createInitialLifeState(2026));
  const seen = new Set<string>();

  const push = (
    kind: QualityViolation['kind'],
    eventId: string,
    field: string,
    detail: string,
    year?: number,
  ) => {
    const key = `${kind}|${eventId}|${field}`;
    if (seen.has(key)) return;
    seen.add(key);
    violations.push({ kind, eventId, field, ...(year !== undefined ? { year } : {}), detail });
  };

  const arcActiveFlags = AUDIT_ALL_FLAGS.filter((f) => f.startsWith('arc_') && f.endsWith('_active'));
  const outcomeProbeCareers = Object.keys(CAREER_LABELS) as Array<keyof typeof CAREER_LABELS>;
  const outcomeProbeRegions = REGION_LIST.map((r) => r.id);
  const outcomeProbeHousings = ['jeonse', 'monthly_rent', 'owner', 'parents'] as const;
  const outcomeProbeRegimes = ['sideways', 'crash', 'expansion', 'correction', 'rate_shock'] as const;
  const outcomeProbeYears = [1950, 1965, 1986, 1997, 2000, 2005, 2008, 2013, 2017, 2020, 2021, 2022, 2024, 2070, 2090, 2115];
  const outcomeProbeFlagSets: readonly string[][] = [
    ['married', 'has_child', 'student_loan', 'margin_addicted', 'vocational_early_start', 'moved_to_seoul', 'stayed_hometown', ...arcActiveFlags],
    ['married', 'student_loan', ...arcActiveFlags],
    ['divorced', 'has_child'],
    ['single_by_choice'],
    ['childhood_shareholder', 'teen_part_time', 'student_loan', 'startup_founder', 'fulltime_trader', 'high_birth_slipped', 'vocational_early_start', 'margin_addicted'],
    [],
  ];
  const outcomeProbeWealths = [
    { cashMan: 10000, krStockMan: 5000, usStockMan: 5000, highRiskMan: 3000, otherDebtMan: 2000, birthTier: 'middle' as const },
    { cashMan: 60000, krStockMan: 35000, usStockMan: 35000, highRiskMan: 25000, otherDebtMan: 6000, birthTier: 'top5' as const },
    { cashMan: 14000, krStockMan: 6000, usStockMan: 1000, highRiskMan: 4000, otherDebtMan: 3000, birthTier: 'bottom10' as const },
  ] as const;
  const outcomeProbeSeeds = [base.profile.seed, 2027, 2028, 2029, 100, 101] as const;

  const findMatchingOutcomeProbe = (
    ev: LifeEventDefinition,
  ): { commonBase: LifeSimState; market: LifeSimState['currentMarket']; probeYear: number } => {
    const defaultAge = Math.min(ev.maxAge, Math.max(ev.minAge, 35));
    const defaultYear = Math.min(ev.maxYear ?? 2024, Math.max(ev.minYear ?? 2020, 2022));
    const defaultMarket = resolveMarketYear(defaultYear, 'sideways', 400 + defaultYear).market;
    const defaultBase: LifeSimState = {
      ...base,
      profile: {
        ...base.profile,
        birthYear: Math.max(1900, Math.min(2026, defaultYear - defaultAge)),
      },
      age: defaultAge,
      year: defaultYear,
      career: defaultAge < 20 ? 'student' : defaultAge >= 61 ? 'retired' : 'sme_office',
      housing: defaultAge < 20 ? 'parents' : 'jeonse',
      currentMarket: defaultMarket,
      stats: { career: 65, literacy: 65, happiness: 65, health: 65 },
      flags: [...outcomeProbeFlagSets[0]!],
      cashMan: 10000,
      krStockMan: 5000,
      usStockMan: 5000,
      highRiskMan: 3000,
      otherDebtMan: 2000,
      mortgageDebtMan: 0,
      annualIncomeMan: 6000,
    };
    if (!ev.condition || ev.condition(defaultBase, defaultMarket)) {
      return { commonBase: defaultBase, market: defaultMarket, probeYear: defaultYear };
    }

    const candidateYears = outcomeProbeYears.filter(
      (y) =>
        (ev.minYear === undefined || y >= ev.minYear) &&
        (ev.maxYear === undefined || y <= ev.maxYear),
    );
    if (candidateYears.length === 0) candidateYears.push(defaultYear);
    const candidateAges = ev.maxAge === defaultAge ? [defaultAge] : [ev.maxAge, defaultAge];

    // Fast path 1: try each candidate year/regime/career/region/housing/flag/wealth independently (catches ~95% in <1ms)
    for (const yr of candidateYears) {
      const m = resolveMarketYear(yr, 'sideways', 400 + yr).market;
      const stYr = {
        ...defaultBase,
        profile: { ...defaultBase.profile, birthYear: Math.max(1900, Math.min(2026, yr - defaultAge)) },
        year: yr,
        bioAugmentLevel: yr >= 2060 ? 2 : 0,
        currentMarket: m,
      };
      if (ev.condition(stYr, m)) return { commonBase: stYr, market: m, probeYear: yr };
    }
    for (const regime of outcomeProbeRegimes) {
      const m = { ...resolveMarketYear(defaultYear, regime, 400 + defaultYear).market, regime };
      const stReg = { ...defaultBase, currentMarket: m };
      if (ev.condition(stReg, m)) return { commonBase: stReg, market: m, probeYear: defaultYear };
    }
    for (const career of outcomeProbeCareers) {
      const stC = { ...defaultBase, career };
      if (ev.condition(stC, defaultMarket)) return { commonBase: stC, market: defaultMarket, probeYear: defaultYear };
    }
    for (const region of outcomeProbeRegions) {
      const stR = { ...defaultBase, profile: { ...defaultBase.profile, birthRegion: region }, currentRegion: region };
      if (ev.condition(stR, defaultMarket)) return { commonBase: stR, market: defaultMarket, probeYear: defaultYear };
    }
    for (const housing of outcomeProbeHousings) {
      const stH = {
        ...defaultBase,
        housing,
        homeValueMan: housing === 'owner' ? 60000 : 0,
        mortgageDebtMan: housing === 'owner' ? 12000 : 0,
      };
      if (ev.condition(stH, defaultMarket)) return { commonBase: stH, market: defaultMarket, probeYear: defaultYear };
    }
    for (const flags of outcomeProbeFlagSets) {
      for (const age of candidateAges) {
        for (const seed of outcomeProbeSeeds) {
          const stF = {
            ...defaultBase,
            profile: { ...defaultBase.profile, seed, birthYear: Math.max(1900, Math.min(2026, defaultYear - age)) },
            age,
            flags,
            stats: { career: 65, literacy: 65, happiness: 50, health: 25 },
          };
          if (ev.condition(stF, defaultMarket)) return { commonBase: stF, market: defaultMarket, probeYear: defaultYear };
        }
      }
    }
    for (const wp of outcomeProbeWealths) {
      const stW = {
        ...defaultBase,
        profile: { ...defaultBase.profile, birthTier: wp.birthTier },
        cashMan: wp.cashMan,
        krStockMan: wp.krStockMan,
        usStockMan: wp.usStockMan,
        highRiskMan: wp.highRiskMan,
        otherDebtMan: wp.otherDebtMan,
      };
      if (ev.condition(stW, defaultMarket)) return { commonBase: stW, market: defaultMarket, probeYear: defaultYear };
    }

    for (const yr of candidateYears) {
      for (const age of candidateAges) {
        const birthYear = Math.max(1900, Math.min(2026, yr - age));
        for (const regime of outcomeProbeRegimes) {
          const market = { ...resolveMarketYear(yr, regime, 400 + yr).market, regime };
          for (const wp of outcomeProbeWealths) {
            for (const region of outcomeProbeRegions) {
              for (const career of outcomeProbeCareers) {
                for (const housing of outcomeProbeHousings) {
                  for (const flags of outcomeProbeFlagSets) {
                    for (const seed of outcomeProbeSeeds) {
                      const st: LifeSimState = {
                        ...base,
                        profile: {
                          ...base.profile,
                          seed,
                          birthYear,
                          birthRegion: region,
                          birthTier: wp.birthTier,
                        },
                        age,
                        year: yr,
                        currentRegion: region,
                        career,
                        housing,
                        currentMarket: market,
                        flags,
                        bioAugmentLevel: yr >= 2060 ? 2 : 0,
                        stats: { career: 65, literacy: 65, happiness: 50, health: 25 },
                        cashMan: wp.cashMan,
                        krStockMan: wp.krStockMan,
                        usStockMan: wp.usStockMan,
                        highRiskMan: wp.highRiskMan,
                        homeValueMan: housing === 'owner' ? 60000 : 0,
                        mortgageDebtMan: housing === 'owner' ? 12000 : 0,
                        otherDebtMan: wp.otherDebtMan,
                        annualIncomeMan: 6000,
                      };
                      if (ev.condition(st, market)) {
                        return { commonBase: st, market, probeYear: yr };
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
    return { commonBase: defaultBase, market: defaultMarket, probeYear: defaultYear };
  };

  for (const ev of events) {
    const { commonBase, market, probeYear } = findMatchingOutcomeProbe(ev);

    const edgeProbes: Array<{ tag: string; state: LifeSimState }> = [
      { tag: 'rich', state: commonBase },
      { tag: 'zero_debt', state: { ...commonBase, otherDebtMan: 0, mortgageDebtMan: 0 } },
      {
        tag: 'zero_stock',
        state: { ...commonBase, krStockMan: 0, usStockMan: 0, highRiskMan: 0 },
      },
      {
        tag: 'zero_cash',
        state: { ...commonBase, cashMan: 0, krStockMan: 0, usStockMan: 0, highRiskMan: 0 },
      },
      {
        tag: 'partial_debt_zero_cash',
        state: {
          ...commonBase,
          cashMan: 0,
          krStockMan: 0,
          usStockMan: 0,
          highRiskMan: 0,
          otherDebtMan: 5000,
          mortgageDebtMan: 0,
        },
      },
      {
        tag: 'owner',
        state: {
          ...commonBase,
          housing: 'owner',
          homeValueMan: 50000,
          mortgageDebtMan: 12000,
          cashMan: 15000,
        },
      },
    ];

    for (const ch of ev.choices) {
      // 1. Asymmetric zero-liquid failure guard check for function choices
      if (typeof ch.effect === 'function' && ev.maxAge >= 20) {
        const richSt = edgeProbes[0]!.state;
        const zeroSt = edgeProbes[3]!.state;
        const sRich = ch.effect(richSt, market, { forceOutcome: 'success' });
        const sZero = ch.effect(zeroSt, market, { forceOutcome: 'success' });
        const fRich = ch.effect(richSt, market, { forceOutcome: 'failure' });
        const fZero = ch.effect(zeroSt, market, { forceOutcome: 'failure' });
        const zeroFailMoved =
          Math.abs(fZero.cashDeltaMan ?? 0) +
          Math.abs(fZero.krStockDeltaMan ?? 0) +
          Math.abs(fZero.usStockDeltaMan ?? 0) +
          Math.abs(fZero.highRiskDeltaMan ?? 0) +
          Math.abs(fZero.debtDeltaMan ?? 0);
        if (
          sRich.outcomeText &&
          sZero.outcomeText &&
          fRich.outcomeText &&
          fZero.outcomeText &&
          sRich.outcomeText !== sZero.outcomeText &&
          fRich.outcomeText === fZero.outcomeText &&
          zeroFailMoved === 0
        ) {
          push(
            'outcome_text_mismatch',
            ev.id,
            `choice.${ch.id}.asymmetric_zero_liquid_failure`,
            `Asymmetric zero-liquid failure outcomeText in ${ev.id}:${ch.id} — success guards 0-cash ("${sZero.outcomeText}") but failure ignores 0-cash ("${fZero.outcomeText}")`,
            probeYear,
          );
        }
      }

      // 2. Per-probe outcomeText truthfulness & writing checks
      for (const { tag, state: probeState } of edgeProbes) {
        if (ev.condition && !ev.condition(probeState, market)) continue;
        if (ch.condition && !ch.condition(probeState, market)) continue;

        const branches =
          typeof ch.effect === 'function'
            ? (() => {
                const actualEff = ch.effect(probeState, market);
                const sucEff = ch.effect(probeState, market, { forceOutcome: 'success' });
                const failEff = ch.effect(probeState, market, { forceOutcome: 'failure' });
                const actualSig = stripNarrativeKeys(actualEff as unknown as Record<string, unknown>);
                const sucSig = stripNarrativeKeys(sucEff as unknown as Record<string, unknown>);
                const failSig = stripNarrativeKeys(failEff as unknown as Record<string, unknown>);
                const isSuccessReachable = actualSig === sucSig || actualSig === failSig;
                return [
                  { branch: 'actual' as const, eff: actualEff, checkContext: true },
                  { branch: 'success' as const, eff: sucEff, checkContext: isSuccessReachable },
                  { branch: 'failure' as const, eff: failEff, checkContext: true },
                ];
              })()
            : [{ branch: 'static' as const, eff: ch.effect, checkContext: true }];

        for (const { branch, eff, checkContext } of branches) {
          const txt = eff.outcomeText;
          if (!txt) {
            push(
              'outcome_text_mismatch',
              ev.id,
              `choice.${ch.id}.${branch}.missing`,
              `Missing outcomeText in ${ev.id}:${ch.id} (${branch}, ${tag})`,
              probeYear,
            );
            continue;
          }
          if (hasDecorativePunctuation(txt)) {
            push(
              'decorative_punctuation',
              ev.id,
              `choice.${ch.id}.${branch}.outcomeText`,
              `Decorative punctuation in ${ev.id}:${ch.id}.outcomeText (${branch}): "${txt}"`,
              probeYear,
            );
          }
          if (txt.includes('**') || txt.includes('==')) {
            push(
              'raw_markdown',
              ev.id,
              `choice.${ch.id}.${branch}.markdown`,
              `Raw markdown in ${ev.id}:${ch.id}.outcomeText (${branch}): "${txt}"`,
              probeYear,
            );
          }
          if (GRADE_RANK_PATTERN.test(txt)) {
            push(
              'grade_rank',
              ev.id,
              `choice.${ch.id}.${branch}.grade`,
              `Grade rank in ${ev.id}:${ch.id}.outcomeText (${branch}): "${txt}"`,
              probeYear,
            );
          }
          for (const bad of findForbiddenAiPhrases(txt)) {
            push(
              'forbidden_phrase',
              ev.id,
              `choice.${ch.id}.${branch}.forbidden.${bad}`,
              `Forbidden AI phrase "${bad}" in ${ev.id}:${ch.id}.outcomeText (${branch}): "${txt}"`,
              probeYear,
            );
          }
          const particleErr = detectKoreanParticleRoMismatch(txt);
          if (particleErr) {
            push(
              'outcome_text_mismatch',
              ev.id,
              `choice.${ch.id}.${branch}.particle`,
              `${particleErr} in ${ev.id}:${ch.id}.outcomeText (${branch}): "${txt}"`,
              probeYear,
            );
          }
          if (checkContext) {
            const mismatch = detectOutcomeContextMismatch(txt, eff, probeState);
            if (mismatch) {
              push(
                'outcome_text_mismatch',
                ev.id,
                `choice.${ch.id}.${mismatch}`,
                `Outcome mismatch (${mismatch}, probe=${tag}, branch=${branch}) in ${ev.id}:${ch.id}: "${txt}"`,
                probeYear,
              );
            }
          }
        }
      }
    }
  }

  return violations;
}

const POSITIVE_BEAT_HEADLINE_RE = /(?:큰\s*자산\s*도약|시장\s*복리\s*도약)/;
const NEGATIVE_BEAT_HEADLINE_RE = /(?:큰\s*자산\s*충격|장세\s*자산\s*충격)/;

/**
 * Verifies per-turn cumulative ledger conservation, transition breakdown identity,
 * skippedNote truthfulness, activeRipples editorial/era accuracy, and ResultBeat tone-headline consistency.
 */
export function auditTurnLedgerAndBeatConsistency(
  prevState: LifeSimState,
  nextState: LifeSimState,
  beat: ResultBeatPayload | null,
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const tr = nextState.lastTransition;
  const entry = nextState.chronicle[0];
  const turnId = `seed:${prevState.profile.seed}:${prevState.age}->${nextState.age}`;

  if (!tr || !entry) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'lastTransition',
      detail: `Missing lastTransition or chronicle entry after turn ${turnId}`,
    });
    return violations;
  }

  const prevNw = computeNetWorthMan(prevState);
  const nextNw = computeNetWorthMan(nextState);
  const expectedNetDelta = nextNw - prevNw;
  const breakdownSum =
    (tr.choiceNetWorthDeltaMan ?? 0) +
    (tr.marketCompoundDeltaMan ?? 0) +
    (tr.cashflowDeltaMan ?? 0);

  if (tr.netWorthDeltaMan !== expectedNetDelta) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'netWorthDeltaMan',
      detail: `Transition netWorthDeltaMan=${tr.netWorthDeltaMan} != actual ${expectedNetDelta} in ${turnId}`,
    });
  }
  if (breakdownSum !== tr.netWorthDeltaMan) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'breakdownSum',
      detail: `Breakdown sum (${breakdownSum}) != netWorthDeltaMan (${tr.netWorthDeltaMan}) in ${turnId}`,
    });
  }
  if (tr.yearsElapsed !== nextState.age - prevState.age || tr.toYear - tr.fromYear !== tr.yearsElapsed) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'yearsElapsed',
      detail: `yearsElapsed=${tr.yearsElapsed} disagrees with age ${prevState.age}->${nextState.age} or year ${tr.fromYear}->${tr.toYear} in ${turnId}`,
    });
  }

  if (tr.skippedNote) {
    if (tr.skippedNote.includes('연금과 노후 생활비') && tr.fromAge < 60) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'skippedNote.prematureSenior',
        year: tr.fromYear,
        detail: `Premature senior-pension skippedNote at fromAge=${tr.fromAge} (${turnId}): "${tr.skippedNote}"`,
      });
    }
    if (tr.skippedNote.includes('연금과 노후 생활비') && tr.fromYear < 1988) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'skippedNote.pre1988Pension',
        year: tr.fromYear,
        detail: `Pre-1988 pension skippedNote at year=${tr.fromYear} (${turnId}): "${tr.skippedNote}"`,
      });
    }
    if (nextState.career === 'retired' && tr.fromAge < 60 && tr.skippedNote.includes('저축과 복리를')) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'skippedNote.earlyRetiredSaving',
        year: tr.fromYear,
        detail: `Early-retired turn claimed active saving in skippedNote (${turnId}): "${tr.skippedNote}"`,
      });
    }
    if (hasDecorativePunctuation(tr.skippedNote) || findForbiddenAiPhrases(tr.skippedNote).length > 0) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'skippedNote.writing',
        detail: `Writing violation in skippedNote (${turnId}): "${tr.skippedNote}"`,
      });
    }
  }

  // Ledger step delta conservation vs previous ledger
  const expectedChoiceCash = prevState.ledger.choiceCashFlowMan + (entry.choiceNetWorthDeltaMan ?? 0);
  const expectedMktGain = prevState.ledger.marketCompoundGainMan + (entry.marketCompoundDeltaMan ?? 0);
  if (nextState.ledger.choiceCashFlowMan !== expectedChoiceCash) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'ledger.choiceCashFlowMan',
      detail: `ledger.choiceCashFlowMan=${nextState.ledger.choiceCashFlowMan} != expected ${expectedChoiceCash} in ${turnId}`,
    });
  }
  if (nextState.ledger.marketCompoundGainMan !== expectedMktGain) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'ledger.marketCompoundGainMan',
      detail: `ledger.marketCompoundGainMan=${nextState.ledger.marketCompoundGainMan} != expected ${expectedMktGain} in ${turnId}`,
    });
  }
  for (const statKey of ['career', 'literacy', 'happiness', 'health'] as const) {
    const expStat = prevState.ledger.choiceStatTotals[statKey] + tr.statDeltas[statKey];
    if (nextState.ledger.choiceStatTotals[statKey] !== expStat) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: `ledger.choiceStatTotals.${statKey}`,
        detail: `ledger.choiceStatTotals.${statKey}=${nextState.ledger.choiceStatTotals[statKey]} != expected ${expStat} in ${turnId}`,
      });
    }
  }

  // Active ripples integrity
  const ripples = nextState.ledger.activeRipples;
  if (ripples.length > 12) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'ledger.activeRipples.length',
      detail: `activeRipples exceeded cap 12 (${ripples.length}) in ${turnId}`,
    });
  }
  const rippleLabels = new Set<string>();
  for (const r of ripples) {
    if (rippleLabels.has(r.label)) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'ledger.activeRipples.duplicate',
        detail: `Duplicate ripple label "${r.label}" in ${turnId}`,
      });
    }
    rippleLabels.add(r.label);
    if (hasDecorativePunctuation(r.label) || findForbiddenAiPhrases(r.label).length > 0) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'ledger.activeRipples.writing',
        detail: `Writing violation in ripple "${r.label}" (${turnId})`,
      });
    }
    for (const rule of ERA_ANACHRONISM_RULES) {
      if (r.year < rule.minYear && rule.term.test(r.label)) {
        violations.push({
          kind: 'era_anachronism',
          eventId: turnId,
          field: 'ledger.activeRipples.era',
          year: r.year,
          detail: `Ripple anachronism "${r.label}" at ${r.year} (< ${rule.minYear}) in ${turnId}`,
        });
      }
    }
  }

  // Result Beat consistency
  if (beat) {
    if (beat.tone === 'negative' && POSITIVE_BEAT_HEADLINE_RE.test(beat.headlineTag)) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: turnId,
        field: 'resultBeat.toneHeadline',
        detail: `ResultBeat tone=negative conflicts with positive headline "${beat.headlineTag}" in ${turnId}`,
      });
    }
    if (beat.tone === 'positive' && NEGATIVE_BEAT_HEADLINE_RE.test(beat.headlineTag)) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: turnId,
        field: 'resultBeat.toneHeadline',
        detail: `ResultBeat tone=positive conflicts with negative headline "${beat.headlineTag}" in ${turnId}`,
      });
    }
    const cDelta = beat.choiceNetWorthDeltaMan ?? beat.netWorthDeltaMan;
    if (
      (beat.tone === 'positive' && beat.netWorthDeltaMan <= -4500) ||
      (beat.tone === 'negative' && beat.netWorthDeltaMan >= 4500)
    ) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: turnId,
        field: 'resultBeat.severeNetWorthToneConflict',
        detail: `ResultBeat tone=${beat.tone} conflicts with netWorthDelta=${beat.netWorthDeltaMan} (choice=${cDelta}) in ${turnId}`,
      });
    }
    if (
      (beat.netWorthDeltaMan <= -4500 && POSITIVE_BEAT_HEADLINE_RE.test(beat.headlineTag)) ||
      (beat.netWorthDeltaMan >= 4500 && NEGATIVE_BEAT_HEADLINE_RE.test(beat.headlineTag))
    ) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: turnId,
        field: 'resultBeat.severeNetWorthHeadlineConflict',
        detail: `ResultBeat headline "${beat.headlineTag}" conflicts with netWorthDelta=${beat.netWorthDeltaMan} (choice=${cDelta}) in ${turnId}`,
      });
    }
    if (
      !entry.milestoneTag &&
      Math.abs(cDelta) < 500 &&
      (beat.headlineTag === '큰 자산 도약' || beat.headlineTag === '큰 자산 충격')
    ) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: turnId,
        field: 'resultBeat.zeroChoiceSwingHeadline',
        detail: `ResultBeat uses choice-swing headline "${beat.headlineTag}" when choiceDelta=${cDelta} (passive swing=${beat.netWorthDeltaMan}) in ${turnId}`,
      });
    }
    if (
      hasDecorativePunctuation(beat.headlineTag) ||
      findForbiddenAiPhrases(`${beat.headlineTag} ${beat.outcomeText}`).length > 0
    ) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: turnId,
        field: 'resultBeat.writing',
        detail: `Writing violation in ResultBeat (${turnId}): "${beat.headlineTag}"`,
      });
    }
  }

  return violations;
}

/**
 * Verifies cumulative ledger model invariants across ended states (full chronicle conservation
 * and buildCumulativeImpactModel editorial/tone compliance).
 */
export function auditCumulativeLedgerConsistency(
  endedStates: readonly LifeSimState[],
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  for (const state of endedStates) {
    const id = `seed:${state.profile.seed}:${state.age}`;
    let sumChoice = 0;
    let sumMarket = 0;
    const sumStats = { career: 0, literacy: 0, happiness: 0, health: 0 };
    for (const entry of state.chronicle) {
      sumChoice += entry.choiceNetWorthDeltaMan ?? 0;
      sumMarket += entry.marketCompoundDeltaMan ?? 0;
      if (entry.statDeltas) {
        sumStats.career += entry.statDeltas.career;
        sumStats.literacy += entry.statDeltas.literacy;
        sumStats.happiness += entry.statDeltas.happiness;
        sumStats.health += entry.statDeltas.health;
      }
    }
    if (state.ledger.choiceCashFlowMan !== sumChoice) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: id,
        field: 'finalLedger.choiceCashFlowMan',
        detail: `Final ledger choiceCashFlowMan=${state.ledger.choiceCashFlowMan} != chronicle sum ${sumChoice} in ${id}`,
      });
    }
    if (state.ledger.marketCompoundGainMan !== sumMarket) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: id,
        field: 'finalLedger.marketCompoundGainMan',
        detail: `Final ledger marketCompoundGainMan=${state.ledger.marketCompoundGainMan} != chronicle sum ${sumMarket} in ${id}`,
      });
    }
    for (const k of ['career', 'literacy', 'happiness', 'health'] as const) {
      if (state.ledger.choiceStatTotals[k] !== sumStats[k]) {
        violations.push({
          kind: 'ledger_inconsistency',
          eventId: id,
          field: `finalLedger.choiceStatTotals.${k}`,
          detail: `Final ledger choiceStatTotals.${k}=${state.ledger.choiceStatTotals[k]} != chronicle sum ${sumStats[k]} in ${id}`,
        });
      }
    }

    const model = buildCumulativeImpactModel(state);
    for (const m of model.moneyMetrics) {
      if (m.value === '0원') {
        violations.push({
          kind: 'ledger_inconsistency',
          eventId: id,
          field: `impactModel.${m.id}`,
          detail: `Zero-value money metric "${m.label}" leaked into buildCumulativeImpactModel in ${id}`,
        });
      }
      if (
        hasDecorativePunctuation(m.label) ||
        m.label.includes('/') ||
        findForbiddenAiPhrases(m.label).length > 0
      ) {
        violations.push({
          kind: 'ledger_inconsistency',
          eventId: id,
          field: `impactModel.${m.id}.writing`,
          detail: `Editorial violation in impactModel label "${m.label}" in ${id}`,
        });
      }
      if (m.id === 'living_cost') {
        const expectedTone = state.ledger.choiceLivingCostDeltaMan > 0 ? 'pressure' : 'benefit';
        if (m.tone !== expectedTone) {
          violations.push({
            kind: 'ledger_inconsistency',
            eventId: id,
            field: 'impactModel.living_cost.tone',
            detail: `living_cost tone=${m.tone} != expected ${expectedTone} for delta=${state.ledger.choiceLivingCostDeltaMan} in ${id}`,
          });
        }
      }
    }
    for (const text of [...model.statMetrics.map((s) => s.label), ...model.highlights]) {
      if (hasDecorativePunctuation(text) || text.includes('/') || findForbiddenAiPhrases(text).length > 0) {
        violations.push({
          kind: 'ledger_inconsistency',
          eventId: id,
          field: 'impactModel.writing',
          detail: `Editorial violation in impactModel text "${text}" in ${id}`,
        });
      }
    }
  }
  return violations;
}

const NON_FRIEND_SPEAKER_DESC_RE = /(?:대학\s*선배|은행\s*PB|증권사\s*직원|재무이사)/;

/**
 * Exhaustive meta-audit of story immersion devices (`deriveLifeCast`, `deriveEventMemoryLine`,
 * and `deriveActiveForeshadowing`) across all events, birth eras, career titles, and scheduled arcs:
 * - Zero AGENTS.md forbidden phrases, decorative punctuation, raw markdown, or grade ranks
 * - Zero era anachronisms (including pre-1975 `주식 1주` memory callbacks and foreshadowing)
 * - Zero Korean `으로/로` particle errors across batchim and non-batchim career titles
 * - Zero `수십 년` age exaggeration at age < 35, zero retired workplace/career prose bugs,
 *   and zero speaker contradictions between `event.description` and `deriveEventMemoryLine`
 */
export function auditStoryImmersionConsistency(
  events: readonly LifeEventDefinition[],
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const seen = new Set<string>();
  const push = (
    kind: QualityViolation['kind'],
    eventId: string,
    field: string,
    detail: string,
    year?: number,
  ) => {
    const key = `${kind}|${eventId}|${field}`;
    if (seen.has(key)) return;
    seen.add(key);
    violations.push({ kind, eventId, field, ...(year !== undefined ? { year } : {}), detail });
  };

  // 1. Recurring cast determinism, distinctness, and Korean vocative hygiene
  for (const birthYear of [1925, 1962, 1988, 2008]) {
    for (let seed = 101; seed <= 125; seed += 1) {
      const cast = deriveLifeCast({ seed, birthYear });
      if (cast.friend === cast.partner) {
        push(
          'story_immersion_mismatch',
          `cast:${birthYear}:${seed}`,
          'deriveLifeCast.collision',
          `Cast friend and partner share identical name "${cast.friend}"`,
        );
      }
      const expectedCall = hasHangulBatchim(cast.friend) ? `${cast.friend}이` : cast.friend;
      if (cast.friendCall !== expectedCall) {
        push(
          'story_immersion_mismatch',
          `cast:${birthYear}:${seed}`,
          'deriveLifeCast.friendCall',
          `Unexpected friendCall "${cast.friendCall}" for "${cast.friend}"`,
        );
      }
      for (const token of [cast.friend, cast.friendCall, cast.mentor, cast.partner, cast.partnerTitle]) {
        if (hasDecorativePunctuation(token) || findForbiddenAiPhrases(token).length > 0) {
          push(
            'story_immersion_mismatch',
            `cast:${birthYear}:${seed}`,
            'deriveLifeCast.writing',
            `Editorial violation in cast token "${token}"`,
          );
        }
      }
    }
  }

  // 2. Memory line consistency across all events x diverse states & career titles
  const base = startPlayingLife(createInitialLifeState(20261210));
  const careerTitleProbes: ReadonlyArray<{ career: LifeSimState['career']; title: string }> = [
    { career: 'conglomerate', title: '대기업 과장' },
    { career: 'public_servant', title: '공기업 직원' },
    { career: 'sme_office', title: '경력직 직장인' },
    { career: 'freelancer', title: '독립 프리랜서' },
    { career: 'startup_founder', title: '자영업 사장님' },
    { career: 'retired', title: '조기 은퇴자' },
  ];

  const probeYearPairs: ReadonlyArray<{ birthYear: number; year: number; regime: 'sideways' | 'crash' }> = [
    { birthYear: 1920, year: 1955, regime: 'crash' },
    { birthYear: 1960, year: 1995, regime: 'sideways' },
    { birthYear: 1986, year: 2022, regime: 'crash' },
    { birthYear: 2005, year: 2065, regime: 'sideways' },
  ];

  for (const ev of events) {
    for (const { birthYear, year, regime } of probeYearPairs) {
      if (ev.minYear !== undefined && year < ev.minYear) continue;
      if (ev.maxYear !== undefined && year > ev.maxYear) continue;
      const age = Math.min(ev.maxAge, Math.max(ev.minAge, year - birthYear));
      const market = { ...resolveMarketYear(year, regime, 300 + year).market, regime };

      const statesToProbe: LifeSimState[] =
        ev.id === 'life_60_retirement_crossroad'
          ? careerTitleProbes.map((cp) => ({
              ...base,
              profile: { ...base.profile, birthYear: year - 60 },
              age: 60,
              year,
              career: cp.career,
              careerTitle: cp.title,
              currentMarket: market,
              flags: ['married', 'has_child', 'moved_to_seoul'],
            }))
          : [
              {
                ...base,
                profile: { ...base.profile, birthYear: year - age },
                age,
                year,
                career: age >= 61 ? 'retired' : 'conglomerate',
                careerTitle: age >= 61 ? '은퇴자' : '대기업 과장',
                currentMarket: market,
                flags: ['married', 'has_child', 'moved_to_seoul', 'childhood_shareholder', 'scam_cautious'],
                crashesSurvived: 0,
                lowestNetWorthMan: -3000,
                childhoodHabits: ['allowance_ledger'],
              },
              {
                ...base,
                profile: { ...base.profile, birthYear: year - ev.minAge },
                age: ev.minAge,
                year,
                career: 'sme_office',
                careerTitle: '직장인',
                currentMarket: market,
                flags: ['married'],
                crashesSurvived: 2,
                childhoodHabits: ['allowance_ledger'],
              },
              {
                ...base,
                profile: { ...base.profile, birthYear: year - age },
                age,
                year,
                career: 'retired',
                careerTitle: '조기 은퇴자',
                currentMarket: market,
                flags: [],
                crashesSurvived: 0,
              },
            ];

      for (const st of statesToProbe) {
        const mem = deriveEventMemoryLine(st, ev, market);
        if (!mem) continue;
        if (hasDecorativePunctuation(mem)) {
          push(
            'decorative_punctuation',
            ev.id,
            'memoryLine.punct',
            `Decorative punctuation in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        if (mem.includes('**') || mem.includes('==')) {
          push(
            'raw_markdown',
            ev.id,
            'memoryLine.markdown',
            `Raw markdown in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        if (GRADE_RANK_PATTERN.test(mem)) {
          push(
            'grade_rank',
            ev.id,
            'memoryLine.grade',
            `Grade rank in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        for (const bad of findForbiddenAiPhrases(mem)) {
          push(
            'forbidden_phrase',
            ev.id,
            `memoryLine.forbidden.${bad}`,
            `Forbidden AI phrase "${bad}" in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        for (const rule of ERA_ANACHRONISM_RULES) {
          if (st.year < rule.minYear && rule.term.test(mem)) {
            push(
              'era_anachronism',
              ev.id,
              `memoryLine.era.${rule.minYear}`,
              `MemoryLine anachronism at ${st.year} (< ${rule.minYear}) for ${ev.id}: "${mem}"`,
              st.year,
            );
          }
        }
        if (mem.includes('주식 1주') && st.profile.birthYear + 10 < 1975) {
          push(
            'era_anachronism',
            ev.id,
            'memoryLine.childhoodStock1975',
            `Childhood stock-1-share memoryLine used for birthYear=${st.profile.birthYear} (${ev.id}): "${mem}"`,
            st.year,
          );
        }
        const particleErr = detectKoreanParticleRoMismatch(mem);
        if (particleErr) {
          push(
            'story_immersion_mismatch',
            ev.id,
            'memoryLine.particle',
            `${particleErr} in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        const memCast = deriveLifeCast(st.profile);
        const memEntityErr = detectNamedEntityParticleMismatch(mem, [
          st.profile.characterName,
          st.careerTitle,
          memCast.friend,
          memCast.mentor,
          memCast.partner,
          memCast.partnerTitle,
          ...st.relationships.map((m) => m.name),
        ]);
        if (memEntityErr) {
          push(
            'story_immersion_mismatch',
            ev.id,
            'memoryLine.entityParticle',
            `${memEntityErr} in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        if (/수십\s*년/.test(mem) && st.age < 35) {
          push(
            'story_immersion_mismatch',
            ev.id,
            'memoryLine.ageExaggeration',
            `Exaggerated "수십 년" tenure at age ${st.age} in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        if (st.career === 'retired' && /(?:은퇴자로\s*달려온|일터에서\s*오랫동안)/.test(mem)) {
          push(
            'story_immersion_mismatch',
            ev.id,
            'memoryLine.retiredProse',
            `Retired-state prose bug in memoryLine for ${ev.id}: "${mem}"`,
            st.year,
          );
        }
        const desc = resolveEventDescription(ev, st, market);
        if (NON_FRIEND_SPEAKER_DESC_RE.test(desc) && /단짝\s+\S+[이가]\s+먼저\s+말을\s+꺼냈/.test(mem)) {
          push(
            'story_immersion_mismatch',
            ev.id,
            'memoryLine.speakerConflict',
            `Speaker contradiction between description and memoryLine for ${ev.id}: desc="${desc}" vs mem="${mem}"`,
            st.year,
          );
        }
      }
    }
  }

  // 2b. Arc follow-up memory callbacks must reference the same arc's immediately preceding chronicle age
  //     (even under crash/volatile markets), never leaking an earlier stage, another arc, or childhood activeRipples (age 10).
  for (const ev of events) {
    if (!ev.isScheduledOnly || !ev.id.startsWith('arc_')) continue;
    const arcPrefix = ev.id.match(/^(arc_[a-z]+_)/)?.[1];
    if (!arcPrefix) continue;
    const otherArcId = arcPrefix === 'arc_startup_' ? 'arc_div_s1_blueprint' : 'arc_startup_s1_founding';
    const probeAge = Math.min(ev.maxAge, Math.max(ev.minAge, 38));
    const prevArcAge = Math.max(23, probeAge - 3);
    const earlierArcAge = Math.max(20, prevArcAge - 3);
    const otherArcAge = Math.max(21, probeAge - 1);
    const probeYear = Math.max(ev.minYear ?? 1995, 2020);
    const makeChronicleEntry = (eventId: string, age: number) => ({
      age,
      year: probeYear - (probeAge - age),
      yearsElapsed: 1,
      eventId,
      eventTitle: '이전 기록',
      choiceLabel: '선택',
      outcomeText: '진행했습니다.',
      netWorthMan: 5000,
      netWorthDeltaMan: 0,
      isMilestone: false,
      statDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
    });

    for (const regime of ['sideways', 'crash'] as const) {
      const probeMarket = { ...resolveMarketYear(probeYear, regime, 400 + probeYear).market, regime };
      const sharedArcBase: LifeSimState = {
        ...base,
        profile: { ...base.profile, birthYear: probeYear - probeAge },
        age: probeAge,
        year: probeYear,
        career: 'sme_office',
        careerTitle: '직장인',
        currentMarket: probeMarket,
        flags: regime === 'crash' ? ['childhood_shareholder'] : [],
        crashesSurvived: regime === 'crash' ? 2 : 0,
        lowestNetWorthMan: regime === 'crash' ? -3000 : 0,
        ledger: {
          ...base.ledger,
          activeRipples: [
            { age: otherArcAge, year: probeYear - (probeAge - otherArcAge), label: '다른 흐름 흔적', category: 'finance' },
            { age: 10, year: probeYear - (probeAge - 10), label: '열 살 세뱃돈 습관', category: 'habit' },
          ],
        },
      };

      const withSameArcChronicle: LifeSimState = {
        ...sharedArcBase,
        chronicle: [
          makeChronicleEntry(otherArcId, otherArcAge),
          makeChronicleEntry(`${arcPrefix}s2_probe`, prevArcAge),
          makeChronicleEntry(`${arcPrefix}s1_probe`, earlierArcAge),
          makeChronicleEntry('youth_10_sebaetdon_stock', 10),
        ],
      };
      const memWithArc = deriveEventMemoryLine(withSameArcChronicle, ev, probeMarket);
      if (!memWithArc || !memWithArc.includes(`${prevArcAge}세`)) {
        push(
          'story_immersion_mismatch',
          ev.id,
          `memoryLine.arcChronicleAge.${regime}`,
          `Arc follow-up ${ev.id} (${regime}) failed to reference immediately preceding same-arc age ${prevArcAge}세: "${memWithArc ?? 'null'}"`,
          probeYear,
        );
      }
      if (
        memWithArc &&
        (memWithArc.includes('10세') ||
          memWithArc.includes(`${otherArcAge}세`) ||
          (earlierArcAge !== prevArcAge && memWithArc.includes(`${earlierArcAge}세`)))
      ) {
        push(
          'story_immersion_mismatch',
          ev.id,
          `memoryLine.arcUnrelatedAgeLeak.${regime}`,
          `Arc follow-up ${ev.id} (${regime}) leaked earlier/childhood/other-arc age: "${memWithArc}"`,
          probeYear,
        );
      }

      const withoutSameArcChronicle: LifeSimState = {
        ...sharedArcBase,
        chronicle: [
          makeChronicleEntry(otherArcId, otherArcAge),
          makeChronicleEntry('youth_10_sebaetdon_stock', 10),
        ],
      };
      const memFallback = deriveEventMemoryLine(withoutSameArcChronicle, ev, probeMarket);
      if (memFallback && /(?:10세|\d+세에\s*내린\s*결정)/.test(memFallback)) {
        push(
          'story_immersion_mismatch',
          ev.id,
          `memoryLine.arcFallbackRippleLeak.${regime}`,
          `Arc follow-up ${ev.id} (${regime}) leaked unrelated activeRipples/chronicle age without same-arc history: "${memFallback}"`,
          probeYear,
        );
      }
    }
  }

  // 3. Active foreshadowing audit across ALL scheduled event IDs (isScheduledOnly + SCHEDULED_FORESHADOW_KEYS + all scheduleEvent targets)
  const evById = new Map<string, LifeEventDefinition>();
  const scheduledIds = new Set<string>(SCHEDULED_FORESHADOW_KEYS);
  const schedProbeMarkets = [1965, 2020].map((yr) => ({
    year: yr,
    market: { ...resolveMarketYear(yr, 'sideways', 500 + yr).market, regime: 'sideways' as const },
  }));
  for (const ev of events) {
    evById.set(ev.id, ev);
    if (ev.isScheduledOnly) scheduledIds.add(ev.id);
    for (const ch of ev.choices) {
      if (typeof ch.effect === 'function') {
        for (const { year: yr, market } of schedProbeMarkets) {
          const probeSt: LifeSimState = {
            ...base,
            age: Math.min(ev.maxAge, Math.max(ev.minAge, 30)),
            year: yr,
            currentMarket: market,
            cashMan: 15000,
            krStockMan: 10000,
            usStockMan: 10000,
            flags: ['married', 'has_child'],
          };
          for (const forceOutcome of ['success', 'failure'] as const) {
            const eff = ch.effect(probeSt, market, { forceOutcome });
            if (eff.scheduleEvent?.eventId) scheduledIds.add(eff.scheduleEvent.eventId);
          }
        }
      } else if (ch.effect.scheduleEvent?.eventId) {
        scheduledIds.add(ch.effect.scheduleEvent.eventId);
      }
    }
  }
  for (const schedId of scheduledIds) {
    const evDef = evById.get(schedId);
    if (!evDef) {
      push(
        'story_immersion_mismatch',
        schedId,
        'foreshadow.orphanKey',
        `Foreshadowing target ${schedId} does not exist in ALL_LIFE_EVENTS`,
      );
      continue;
    }
    for (const yr of [1960, 1974, 1995, 2015, 2024]) {
      const st: LifeSimState = {
        ...base,
        age: 34,
        year: yr,
        currentEvent: null,
        seenEventIds: [],
        scheduledEvents: [{ eventId: schedId, arcId: 'arc_test', targetAge: 35, maxAge: 40 }],
      };
      const fore = deriveActiveForeshadowing(st);
      if (evDef.maxYear !== undefined && yr > evDef.maxYear) {
        if (fore !== null) {
          push(
            'story_immersion_mismatch',
            schedId,
            'foreshadow.maxYearLeak',
            `Foreshadowing leaked past maxYear (${evDef.maxYear}) at ${yr} for ${schedId}: "${fore}"`,
            yr,
          );
        }
        continue;
      }
      if (!fore) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.missing',
          `Scheduled event ${schedId} has no foreshadowing entry in SCHEDULED_FORESHADOW_MAP`,
          yr,
        );
        continue;
      }
      if (hasDecorativePunctuation(fore) || findForbiddenAiPhrases(fore).length > 0) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.writing',
          `Writing violation in foreshadowing for ${schedId}: "${fore}"`,
          yr,
        );
      }
      if (fore.includes('**') || fore.includes('==') || GRADE_RANK_PATTERN.test(fore)) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.format',
          `Raw markdown or grade rank in foreshadowing for ${schedId}: "${fore}"`,
          yr,
        );
      }
      const foreParticleErr = detectKoreanParticleRoMismatch(fore);
      if (foreParticleErr) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.particle',
          `${foreParticleErr} in foreshadowing for ${schedId}: "${fore}"`,
          yr,
        );
      }
      for (const rule of ERA_ANACHRONISM_RULES) {
        if (yr < rule.minYear && rule.term.test(fore)) {
          push(
            'era_anachronism',
            schedId,
            `foreshadow.era.${rule.minYear}`,
            `Foreshadowing anachronism at ${yr} (< ${rule.minYear}) for ${schedId}: "${fore}"`,
            yr,
          );
        }
      }
      // Must never foreshadow an already-expired, already-seen, or currently-displayed event
      const expired = deriveActiveForeshadowing({
        ...st,
        age: 45,
      });
      if (expired !== null) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.expiredLeak',
          `Foreshadowing leaked expired scheduled event ${schedId}: "${expired}"`,
          yr,
        );
      }
      const alreadySeen = deriveActiveForeshadowing({
        ...st,
        seenEventIds: [schedId],
      });
      if (alreadySeen !== null) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.seenLeak',
          `Foreshadowing leaked already-seen scheduled event ${schedId}: "${alreadySeen}"`,
          yr,
        );
      }
      const whileCurrent = deriveActiveForeshadowing({
        ...st,
        currentEvent: evDef,
      });
      if (whileCurrent !== null) {
        push(
          'story_immersion_mismatch',
          schedId,
          'foreshadow.currentLeak',
          `Foreshadowing leaked currently-displayed scheduled event ${schedId}: "${whileCurrent}"`,
          yr,
        );
      }
    }
  }

  return violations;
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Verifies that Korean postpositions immediately attached to dynamic entity names or titles
 * (`와/과`, `을/를`, `이/가`, `은/는`, `으로/로`) match the final Hangul syllable's batchim.
 */
export function detectNamedEntityParticleMismatch(
  text: string,
  entityNames: readonly string[],
): string | null {
  if (!text || entityNames.length === 0) return null;
  const uniqueNames = Array.from(
    new Set(entityNames.map((n) => n.trim()).filter((n) => n.length >= 2)),
  ).sort((a, b) => b.length - a.length);

  for (const name of uniqueNames) {
    if (!text.includes(name)) continue;
    const lastCode = name.charCodeAt(name.length - 1);
    if (lastCode < 0xac00 || lastCode > 0xd7a3) continue;
    const jong = (lastCode - 0xac00) % 28;
    const hasBatchim = jong !== 0;
    const isRieul = jong === 8;
    const escaped = escapeRegExp(name);

    const waGwaRe = new RegExp(
      `(?<![가-힣])${escaped}(와|과)(?=(?:의|는|도|만)?(?:\\s|$|[,.!?]))`,
      'g',
    );
    for (const m of text.matchAll(waGwaRe)) {
      const part = m[1]!;
      if (hasBatchim && part === '와') {
        return `Invalid Korean particle "${name}와" (expected "${name}과")`;
      }
      if (!hasBatchim && part === '과') {
        return `Invalid Korean particle "${name}과" (expected "${name}와")`;
      }
    }

    const basicRe = new RegExp(
      `(?<![가-힣])${escaped}(을|를|이|가|은|는)(?=\\s|$|[,.!?])`,
      'g',
    );
    for (const m of text.matchAll(basicRe)) {
      const part = m[1]!;
      if (hasBatchim && (part === '를' || part === '가' || part === '는')) {
        const expected = part === '를' ? '을' : part === '가' ? '이' : '은';
        return `Invalid Korean particle "${name}${part}" (expected "${name}${expected}")`;
      }
      if (!hasBatchim && (part === '을' || part === '이' || part === '은')) {
        const expected = part === '을' ? '를' : part === '이' ? '가' : '는';
        return `Invalid Korean particle "${name}${part}" (expected "${name}${expected}")`;
      }
    }

    const euroRoRe = new RegExp(
      `(?<![가-힣])${escaped}(으로|로)(?=(?:는|도|만|서|써|부터|까지)?(?:\\s|$|[,.!?]))`,
      'g',
    );
    for (const m of text.matchAll(euroRoRe)) {
      const part = m[1]!;
      if (part === '으로' && (!hasBatchim || isRieul)) {
        return `Invalid Korean particle "${name}으로" (expected "${name}로")`;
      }
      if (part === '로' && hasBatchim && !isRieul) {
        return `Invalid Korean particle "${name}로" (expected "${name}으로")`;
      }
    }
  }
  return null;
}

/**
 * Audits every adult 4-axis Hub action (label, subtitle, feedTitle, outcomeText, rippleLabel)
 * across historical and future years (1920..2070) and diverse character states for:
 * - Era anachronisms (ERA_ANACHRONISM_RULES)
 * - AGENTS.md forbidden phrases & decorative punctuation
 * - Raw markdown (** / ==) and S~D grade ranks
 * - Korean particle agreement (`와/과`, `을/를`, `이/가`, `은/는`, `으로/로`) for batchim & non-batchim names/titles
 */
export const HUB_ACTION_CATALOG_IDS = [
  'career_work_hard',
  'career_first_job',
  'career_negotiate_raise',
  'career_pivot_corporate',
  'career_pivot_independent',
  'career_side_hustle',
  'career_rest',
  'career_retire_now',
  'assets_repay_debt',
  'assets_sell_home',
  'assets_buy_home',
  'assets_move_independent',
  'assets_upgrade_jeonse',
  'assets_move_seoul',
  'assets_move_rural',
  'assets_trim_budget',
  'assets_reverse_mortgage',
  'assets_pension_plan',
  'rel_date_partner',
  'rel_propose_marriage',
  'rel_plan_child',
  'rel_find_partner',
  'rel_care_child',
  'rel_hangout_friend',
  'rel_meet_mentor',
  'rel_care_mother',
  'rel_care_father',
  'growth_exercise_health',
  'growth_study_finance',
  'growth_skill_cert',
  'growth_bold_bet',
  'growth_bio_clinic',
  'growth_legacy_share',
  'growth_open_arc',
] as const;

export function auditHubActionsQuality(): QualityViolation[] {
  const violations: QualityViolation[] = [];
  const enabledCatalogIds = new Set<string>();
  const seenDecoratedTileSigs = new Set<string>();
  const probeYears = [1920, 1952, 1968, 1982, 1995, 2005, 2014, 2025, 2045, 2070];
  const base = startPlayingLife(createInitialLifeState(20261211));

  const checkText = (
    id: string,
    field: string,
    text: string,
    year: number,
    entityNames: readonly string[] = [],
  ) => {
    if (!text) return;
    if (hasDecorativePunctuation(text)) {
      violations.push({
        kind: 'decorative_punctuation',
        eventId: id,
        field,
        year,
        detail: `Decorative punctuation in hub ${id}.${field}: "${text}"`,
      });
    }
    if (text.includes('**') || text.includes('==')) {
      violations.push({
        kind: 'raw_markdown',
        eventId: id,
        field,
        year,
        detail: `Raw markdown in hub ${id}.${field}: "${text}"`,
      });
    }
    if (GRADE_RANK_PATTERN.test(text)) {
      violations.push({
        kind: 'grade_rank',
        eventId: id,
        field,
        year,
        detail: `Grade rank in hub ${id}.${field}: "${text}"`,
      });
    }
    for (const bad of findForbiddenAiPhrases(text)) {
      violations.push({
        kind: 'forbidden_phrase',
        eventId: id,
        field,
        year,
        detail: `Forbidden AI phrase "${bad}" in hub ${id}.${field}: "${text}"`,
      });
    }
    for (const rule of ERA_ANACHRONISM_RULES) {
      if (year < rule.minYear && rule.term.test(text)) {
        violations.push({
          kind: 'era_anachronism',
          eventId: id,
          field,
          year,
          detail: `Anachronism at ${year} (< ${rule.minYear}) in hub ${id}.${field}: "${text}"`,
        });
      }
    }
    if (year < 1960 && /데이트/.test(text)) {
      violations.push({
        kind: 'era_anachronism',
        eventId: id,
        field,
        year,
        detail: `Hub era anachronism at ${year} (< 1960) in hub ${id}.${field}: "${text}"`,
      });
    }
    if (year < 1975 && /연봉|멘토|커리어|성과급/.test(text)) {
      violations.push({
        kind: 'era_anachronism',
        eventId: id,
        field,
        year,
        detail: `Hub era anachronism at ${year} (< 1975) in hub ${id}.${field}: "${text}"`,
      });
    }
    if (year < 1988 && /연금/.test(text)) {
      violations.push({
        kind: 'era_anachronism',
        eventId: id,
        field,
        year,
        detail: `Hub era anachronism at ${year} (< 1988) in hub ${id}.${field}: "${text}"`,
      });
    }
    const roMismatch = detectKoreanParticleRoMismatch(text);
    if (roMismatch) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: id,
        field,
        year,
        detail: `${roMismatch} in hub ${id}.${field}: "${text}"`,
      });
    }
    const entityMismatch = detectNamedEntityParticleMismatch(text, entityNames);
    if (entityMismatch) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: id,
        field,
        year,
        detail: `${entityMismatch} in hub ${id}.${field}: "${text}"`,
      });
    }
  };

  const makeNamedRelationships = (
    variant: 'batchim' | 'no_batchim',
    partnerRole: '연인' | '배우자',
  ) => {
    const names =
      variant === 'batchim'
        ? { friend: '지연', mentor: '윤 팀장', partner: '수현', child: '서현' }
        : { friend: '민수', mentor: '강 선배', partner: '지혜 씨', child: '지호' };
    return base.relationships.map((m) => ({
      ...m,
      status: 'active' as const,
      closeness: 76,
      roleLabel: m.id === 'partner' ? partnerRole : m.roleLabel,
      name:
        m.id === 'friend'
          ? names.friend
          : m.id === 'mentor'
            ? names.mentor
            : m.id === 'partner'
              ? names.partner
              : m.id === 'child'
                ? names.child
                : m.name,
    }));
  };

  for (const axis of HUB_AXIS_LIST) {
    checkText(`axis_${axis.id}`, 'label', axis.label, 1900);
    checkText(`axis_${axis.id}`, 'summary', axis.summary, 1900);
  }

  for (const year of probeYears) {
    const market = resolveMarketYear(year, 'sideways', year * 31).market;
    const probeStates: LifeSimState[] = [
      {
        ...base,
        turnMode: 'hub',
        actionsRemaining: 2,
        age: 22,
        year,
        career: 'student',
        careerTitle: '학생',
        housing: 'parents',
        currentRegion: 'rural_town',
        cashMan: 3000,
        otherDebtMan: 1200,
        currentMarket: market,
      },
      {
        ...base,
        turnMode: 'hub',
        actionsRemaining: 2,
        age: 34,
        year,
        career: 'conglomerate',
        careerTitle: '대기업 대리',
        housing: 'monthly_rent',
        currentRegion: 'seoul_other',
        cashMan: 25000,
        annualIncomeMan: 7500,
        otherDebtMan: 2000,
        stats: { career: 62, literacy: 62, happiness: 64, health: 68 },
        flags: ['married'],
        relationships: makeNamedRelationships('batchim', '배우자'),
        currentMarket: market,
      },
      {
        ...base,
        turnMode: 'hub',
        actionsRemaining: 2,
        age: 29,
        year,
        career: 'conglomerate',
        careerTitle: '대기업 대리',
        housing: 'monthly_rent',
        currentRegion: 'seoul_other',
        cashMan: 18000,
        annualIncomeMan: 6500,
        otherDebtMan: 500,
        stats: { career: 62, literacy: 62, happiness: 64, health: 68 },
        flags: [],
        relationships: makeNamedRelationships('no_batchim', '연인'),
        currentMarket: market,
      },
      {
        ...base,
        turnMode: 'hub',
        actionsRemaining: 2,
        age: 29,
        year,
        career: 'conglomerate',
        careerTitle: '대기업 대리',
        housing: 'monthly_rent',
        currentRegion: 'seoul_other',
        cashMan: 18000,
        annualIncomeMan: 6500,
        otherDebtMan: 500,
        stats: { career: 62, literacy: 62, happiness: 64, health: 68 },
        flags: [],
        seenEventIds: [...base.seenEventIds, 'life_29_marriage_decision', 'hist_general_family_wedding'],
        relationships: makeNamedRelationships('batchim', '연인'),
        currentMarket: market,
      },
      {
        ...base,
        turnMode: 'hub',
        actionsRemaining: 2,
        age: 64,
        year,
        career: 'retired',
        careerTitle: '은퇴',
        housing: 'owner',
        homeValueMan: 45000,
        currentRegion: 'seoul_other',
        cashMan: 12000,
        annualPensionMan: 1200,
        stats: { career: 65, literacy: 65, happiness: 65, health: 60 },
        flags: ['married', 'has_child'],
        relationships: makeNamedRelationships('no_batchim', '배우자'),
        currentMarket: market,
      },
      {
        ...base,
        turnMode: 'hub',
        actionsRemaining: 2,
        age: 42,
        year,
        career: 'sme_office',
        careerTitle: '중견기업 과장',
        housing: 'monthly_rent',
        currentRegion: 'seoul_other',
        cashMan: 0,
        usStockMan: 6000,
        otherDebtMan: 3000,
        annualIncomeMan: 6200,
        stats: { career: 62, literacy: 62, happiness: 52, health: 64 },
        flags: ['divorced'],
        relationships: base.relationships.map((m) =>
          m.id === 'partner'
            ? { ...m, status: 'estranged', roleLabel: '전 배우자', closeness: 20 }
            : { ...m, status: 'active', closeness: 70 },
        ),
        currentMarket: market,
      },
      {
        ...base,
        turnMode: 'hub',
        actionsRemaining: 2,
        age: 65,
        year,
        career: 'retired',
        careerTitle: '은퇴',
        housing: 'jeonse',
        currentRegion: 'seoul_other',
        cashMan: 95000,
        annualIncomeMan: 0,
        annualPensionMan: 1100,
        otherDebtMan: 0,
        stats: { career: 60, literacy: 65, happiness: 65, health: 65 },
        flags: ['senior_pension_initialized'],
        currentMarket: market,
      },
      {
        ...base,
        turnMode: 'hub',
        actionsRemaining: 2,
        age: 48,
        year,
        career: 'conglomerate',
        careerTitle: '부서 부장',
        housing: 'owner',
        homeValueMan: 80000,
        mortgageDebtMan: 15000,
        currentRegion: 'seoul_gangnam',
        cashMan: 3000,
        annualIncomeMan: 8500,
        stats: { career: 70, literacy: 65, happiness: 60, health: 62 },
        flags: ['married'],
        currentMarket: market,
      },
      {
        ...base,
        turnMode: 'hub',
        actionsRemaining: 2,
        age: 35,
        year,
        career: 'startup_founder',
        careerTitle: year < 1980 ? '독립 가게 사장' : year < 2010 ? '사업체 대표' : '스타트업 대표',
        housing: 'jeonse',
        currentRegion: 'seoul_other',
        cashMan: 4500,
        annualIncomeMan: 7200,
        otherDebtMan: 0,
        stats: { career: 68, literacy: 66, happiness: 62, health: 64 },
        flags: [],
        relationships: makeNamedRelationships('batchim', '연인').map((m) =>
          m.id === 'partner' ? { ...m, status: 'not_met', closeness: 0 } : m,
        ),
        currentMarket: market,
      },
      {
        ...base,
        turnMode: 'hub',
        actionsRemaining: 2,
        age: 56,
        year,
        career: 'conglomerate',
        careerTitle: '대기업 부장',
        housing: 'owner',
        homeValueMan: 45000,
        mortgageDebtMan: 0,
        otherDebtMan: 0,
        currentRegion: 'seoul_other',
        cashMan: 14000,
        annualIncomeMan: 9200,
        stats: { career: 74, literacy: 68, happiness: 66, health: 62 },
        flags: ['married', 'has_child'],
        relationships: makeNamedRelationships('batchim', '배우자').map((m) =>
          m.id === 'child' ? { ...m, metAge: 28 } : m,
        ),
        currentMarket: market,
      },
      {
        ...base,
        turnMode: 'hub',
        actionsRemaining: 2,
        age: 44,
        year,
        career: 'sme_office',
        careerTitle: '중견기업 차장',
        housing: 'owner',
        homeValueMan: 20000,
        mortgageDebtMan: 25000,
        otherDebtMan: 0,
        currentRegion: 'seoul_gangnam',
        cashMan: 500,
        annualIncomeMan: 6200,
        stats: { career: 60, literacy: 58, happiness: 52, health: 58 },
        flags: ['married'],
        relationships: makeNamedRelationships('no_batchim', '배우자'),
        currentMarket: market,
      },
      {
        ...base,
        turnMode: 'hub',
        actionsRemaining: 2,
        age: 62,
        year,
        career: 'retired',
        careerTitle: '은퇴',
        housing: 'jeonse',
        currentRegion: 'seoul_other',
        cashMan: 0,
        usStockMan: 5000,
        otherDebtMan: 0,
        annualIncomeMan: 0,
        annualPensionMan: 1200,
        stats: { career: 64, literacy: 66, happiness: 62, health: 60 },
        flags: ['senior_pension_initialized'],
        relationships: makeNamedRelationships('batchim', '배우자'),
        currentMarket: market,
      },
      ...(year >= 2056
        ? [
            {
              ...base,
              turnMode: 'hub' as const,
              actionsRemaining: 2,
              age: 66,
              year,
              career: 'retired' as const,
              careerTitle: '은퇴',
              housing: 'jeonse' as const,
              currentRegion: 'seoul_other' as const,
              cashMan: 4000,
              krStockMan: 0,
              usStockMan: 0,
              highRiskMan: 0,
              otherDebtMan: 0,
              annualIncomeMan: 0,
              annualPensionMan: 600,
              bioAugmentLevel: 0,
              stats: { career: 64, literacy: 66, happiness: 62, health: 64 },
              flags: ['senior_pension_initialized'],
              relationships: makeNamedRelationships('no_batchim', '배우자'),
              currentMarket: market,
            },
          ]
        : []),
      ...(year === 2025
        ? [
            {
              ...base,
              turnMode: 'hub' as const,
              actionsRemaining: 2,
              age: 35,
              year,
              career: 'sme_office' as const,
              careerTitle: '중견기업 대리',
              housing: 'monthly_rent' as const,
              currentRegion: 'seoul_other' as const,
              cashMan: 200,
              krStockMan: 0,
              usStockMan: 0,
              highRiskMan: 0,
              otherDebtMan: 0,
              annualIncomeMan: 4500,
              annualPensionMan: 0,
              stats: { career: 58, literacy: 58, happiness: 60, health: 66 },
              flags: [],
              relationships: makeNamedRelationships('batchim', '연인'),
              currentMarket: market,
            },
          ]
        : []),
    ];

    const stochasticHubActionIds = new Set([
      'career_work_hard',
      'career_negotiate_raise',
      'career_pivot_corporate',
      'career_pivot_independent',
      'rel_hangout_friend',
      'growth_bold_bet',
    ]);
    const stochasticRngProbes = [11, 137, 997, 4099] as const;

    for (const st of probeStates) {
      const views = getAvailableHubActions(st);
      const deck = buildCuratedHubDeck(st);
      const primaryTileIds = new Set<string>();
      if (deck.primaryTiles.length > 6) {
        violations.push({
          kind: 'choice_label_bloat',
          eventId: 'hub_deck',
          field: 'primaryTiles.length',
          year,
          detail: `buildCuratedHubDeck returned ${deck.primaryTiles.length} primary tiles (> 6) at age ${st.age}/${year}`,
        });
      }
      for (const tile of deck.primaryTiles) {
        if (tile.action.disabled) {
          violations.push({
            kind: 'preview_dishonesty',
            eventId: tile.action.id,
            field: 'hub_deck.disabled_in_primary',
            year,
            detail: `buildCuratedHubDeck exposed disabled action "${tile.action.id}" in primaryTiles at age ${st.age}/${year}`,
          });
        }
        if (primaryTileIds.has(tile.action.id)) {
          violations.push({
            kind: 'preview_dishonesty',
            eventId: tile.action.id,
            field: 'hub_deck.duplicate_primary',
            year,
            detail: `buildCuratedHubDeck duplicated action "${tile.action.id}" in primaryTiles at age ${st.age}/${year}`,
          });
        }
        primaryTileIds.add(tile.action.id);
      }
      const canTrig = (eventId: string) => canTriggerHubEvent(st, eventId);
      const baseEntityNames = [
        st.profile.characterName,
        st.careerTitle,
        ...st.relationships.map((m) => m.name),
      ];
      for (const view of views) {
        checkText(view.id, 'label', view.label, year, baseEntityNames);
        checkText(view.id, 'subtitle', view.subtitle, year, baseEntityNames);
        const regimeVariants: readonly LifeSimState[] = [
          st,
          { ...st, currentMarket: { ...st.currentMarket, regime: 'crash', housingPct: -6 } },
          { ...st, currentMarket: { ...st.currentMarket, regime: 'expansion', housingPct: 9 } },
          {
            ...st,
            currentMarket: {
              ...st.currentMarket,
              regime: 'rate_shock',
              loanRatePct: 10.5,
              inflationPct: 7.5,
            },
          },
        ];
        for (const variantSt of regimeVariants) {
          const decoratedTile = decorateHubActionTile(view, variantSt);
          const tileSig = `${view.id}|${year}|${variantSt.age}|${decoratedTile.shortTitle}|${decoratedTile.shortSub}|${decoratedTile.shortTag}`;
          if (seenDecoratedTileSigs.has(tileSig)) continue;
          seenDecoratedTileSigs.add(tileSig);
          checkText(view.id, 'tile.shortTitle', decoratedTile.shortTitle, year, baseEntityNames);
          checkText(view.id, 'tile.shortSub', decoratedTile.shortSub, year, baseEntityNames);
          checkText(view.id, 'tile.shortTag', decoratedTile.shortTag, year, baseEntityNames);
          if (decoratedTile.shortTitle.length > 14) {
            violations.push({
              kind: 'choice_label_bloat',
              eventId: view.id,
              field: 'tile.shortTitle',
              year,
              detail: `Hub tile shortTitle exceeds 14 chars (${decoratedTile.shortTitle.length}): "${decoratedTile.shortTitle}"`,
            });
          }
          if (
            (decoratedTile.shortTitle.includes('30대') && (variantSt.age < 30 || variantSt.age >= 40)) ||
            (decoratedTile.shortTitle.includes('중년') && variantSt.age < 40) ||
            (decoratedTile.shortTitle.includes('노년') && variantSt.age < 55)
          ) {
            violations.push({
              kind: 'preview_dishonesty',
              eventId: view.id,
              field: 'tile.shortTitle.age_band',
              year,
              detail: `Hub tile age band mismatch at age ${variantSt.age}: "${decoratedTile.shortTitle}"`,
            });
          }
          if (
            year < 1975 &&
            (/폭락장|장세|소식을 끄고/.test(decoratedTile.shortTitle) ||
              /폭락장|장세|소식을 끄고/.test(decoratedTile.shortSub))
          ) {
            violations.push({
              kind: 'era_anachronism',
              eventId: view.id,
              field: 'tile.era',
              year,
              detail: `Pre-1975 market slang anachronism in hub tile (${year}): "${decoratedTile.shortTitle}" / "${decoratedTile.shortSub}"`,
            });
          }
        }
        if (view.disabled) continue;
        enabledCatalogIds.add(view.id);
        const rngSeeds = stochasticHubActionIds.has(view.id)
          ? stochasticRngProbes
          : ([st.rngState] as const);
        for (let seedIdx = 0; seedIdx < rngSeeds.length; seedIdx += 1) {
          const probeRng = rngSeeds[seedIdx]!;
          const probeSt = probeRng === st.rngState ? st : { ...st, rngState: probeRng };
          const res = resolveHubAction(probeSt, view.id, canTrig);
          if (!res) continue;
          const afterExec = performHubAction(probeSt, view.id);
          if (afterExec === probeSt) {
            violations.push({
              kind: 'outcome_text_mismatch',
              eventId: view.id,
              field: 'performHubAction',
              year,
              detail: `Enabled hub action ${view.id} silently no-oped in performHubAction at age ${probeSt.age}/${year}`,
            });
          } else {
            const allocSum =
              afterExec.allocation.cashPct +
              afterExec.allocation.krStockPct +
              afterExec.allocation.usStockPct +
              afterExec.allocation.highRiskPct;
            const nwAfter = computeNetWorthMan(afterExec);
            if (
              allocSum !== 100 ||
              afterExec.cashMan < 0 ||
              afterExec.krStockMan < 0 ||
              afterExec.usStockMan < 0 ||
              afterExec.highRiskMan < 0 ||
              !Number.isFinite(nwAfter)
            ) {
              violations.push({
                kind: 'preview_dishonesty',
                eventId: view.id,
                field: 'invariants',
                year,
                detail: `Hub action ${view.id} broke state invariants (cash=${afterExec.cashMan}, alloc=${allocSum}, nw=${nwAfter}) at age ${probeSt.age}/${year}`,
              });
            }
            const allowsDebtIncrease =
              view.id === 'assets_buy_home' ||
              Boolean(
                res.effect.sellHome &&
                  Math.round(probeSt.homeValueMan * 0.97) < probeSt.mortgageDebtMan,
              );
            if (
              !allowsDebtIncrease &&
              (afterExec.otherDebtMan > probeSt.otherDebtMan ||
                afterExec.mortgageDebtMan > probeSt.mortgageDebtMan)
            ) {
              violations.push({
                kind: 'preview_dishonesty',
                eventId: view.id,
                field: 'unintended_debt',
                year,
                detail: `Hub action ${view.id} created unintended debt (otherDebt ${probeSt.otherDebtMan}->${afterExec.otherDebtMan}, mortgage ${probeSt.mortgageDebtMan}->${afterExec.mortgageDebtMan}) at cashMan=${probeSt.cashMan}, age ${probeSt.age}/${year}`,
              });
            }
            if (seedIdx === 0) {
              const rx = deriveStageReactionFromHubAction(probeSt, afterExec, view.id, 1);
              const rxEntityNames = [
                ...baseEntityNames,
                ...(res.effect.setCareerTitle ? [res.effect.setCareerTitle] : []),
                ...(res.activateRelation?.name ? [res.activateRelation.name] : []),
              ];
              if (!rx.summaryTitle || !rx.summaryDetail) {
                violations.push({
                  kind: 'outcome_text_mismatch',
                  eventId: view.id,
                  field: 'stageReaction.summary',
                  year,
                  detail: `deriveStageReactionFromHubAction returned empty summary for ${view.id} at age ${probeSt.age}/${year}`,
                });
              } else {
                checkText(view.id, 'reaction.summaryTitle', rx.summaryTitle, year, rxEntityNames);
                checkText(view.id, 'reaction.summaryDetail', rx.summaryDetail, year, rxEntityNames);
              }
              const beforePrimary = deck.primaryTiles.find((t) => t.action.id === view.id);
              if (beforePrimary && afterExec.turnMode === 'hub') {
                const reconciled = reconcileFrozenHubDeck(deck.primaryTiles, afterExec);
                const afterPrimary = reconciled.primaryTiles.find((t) => t.action.id === view.id);
                if (
                  reconciled.primaryTiles.length !== deck.primaryTiles.length ||
                  !afterPrimary ||
                  !afterPrimary.action.alreadyUsed ||
                  afterPrimary.action.disabled ||
                  Boolean(afterPrimary.action.disabledReason) ||
                  afterPrimary.shortTitle !== beforePrimary.shortTitle ||
                  (view.id === 'growth_bio_clinic' && afterPrimary.action.label !== view.label) ||
                  afterPrimary.shortTag !== '완료' ||
                  afterPrimary.highlighted
                ) {
                  violations.push({
                    kind: 'outcome_text_mismatch',
                    eventId: view.id,
                    field: 'hub_deck.reconcile',
                    year,
                    detail: `reconcileFrozenHubDeck mutated completed tile ${view.id} ("${beforePrimary.shortTitle}" -> "${afterPrimary?.shortTitle ?? 'missing'}", tag="${afterPrimary?.shortTag ?? ''}", disabled=${String(afterPrimary?.action.disabled)}, reason="${afterPrimary?.action.disabledReason ?? ''}") at age ${probeSt.age}/${year}`,
                  });
                }
              } else if (
                afterExec.turnMode === 'hub' &&
                (view.id === 'growth_bio_clinic' ||
                  view.id === 'assets_pension_plan' ||
                  view.id === 'growth_bold_bet' ||
                  view.id === 'assets_repay_debt')
              ) {
                const afterView = getAvailableHubActions(afterExec).find((a) => a.id === view.id);
                if (
                  afterView &&
                  (!afterView.alreadyUsed ||
                    afterView.disabled ||
                    Boolean(afterView.disabledReason) ||
                    (view.id === 'growth_bio_clinic' && afterView.label !== view.label))
                ) {
                  violations.push({
                    kind: 'outcome_text_mismatch',
                    eventId: view.id,
                    field: 'hub_view.completed_state',
                    year,
                    detail: `Completed hub action ${view.id} degraded in getAvailableHubActions (alreadyUsed=${String(afterView.alreadyUsed)}, disabled=${String(afterView.disabled)}, reason="${afterView.disabledReason ?? ''}", label="${afterView.label}") at age ${probeSt.age}/${year}`,
                  });
                }
              }
            }
          }
          const resolvedEntityNames = [
            ...baseEntityNames,
            ...(res.effect.setCareerTitle ? [res.effect.setCareerTitle] : []),
            ...(res.activateRelation?.name ? [res.activateRelation.name] : []),
          ];
          checkText(view.id, 'feedTitle', res.feedTitle, year, resolvedEntityNames);
          if (res.effect.outcomeText) {
            checkText(view.id, 'outcomeText', res.effect.outcomeText, year, resolvedEntityNames);
            const outcomeMismatch = detectOutcomeContextMismatch(
              res.effect.outcomeText,
              res.effect,
              probeSt,
            );
            if (outcomeMismatch) {
              violations.push({
                kind: 'outcome_text_mismatch',
                eventId: view.id,
                field: `outcomeContext.${outcomeMismatch}`,
                year,
                detail: `Hub action ${view.id} outcome mismatch (${outcomeMismatch}) at age ${probeSt.age}/${year}: "${res.effect.outcomeText}"`,
              });
            }
          }
          if (res.effect.rippleLabel) {
            checkText(view.id, 'rippleLabel', res.effect.rippleLabel, year, resolvedEntityNames);
          }
          if (res.effect.milestoneTag) {
            checkText(view.id, 'milestoneTag', res.effect.milestoneTag, year, resolvedEntityNames);
          }
          // Every triggerEventId returned by a Hub action must point to a real eligible event
          if (res.triggerEventId && !canTrig(res.triggerEventId)) {
            violations.push({
              kind: 'outcome_text_mismatch',
              eventId: view.id,
              field: 'triggerEventId',
              year,
              detail: `Hub action ${view.id} returned ineligible/missing triggerEventId "${res.triggerEventId}" at age ${probeSt.age}/${year}`,
            });
          }
          // Numeric costLabel (-N만) must honestly match actual cashDeltaMan, and deterministic cash costs must not hide
          const actualCost =
            res.effect.cashDeltaMan && res.effect.cashDeltaMan < 0
              ? Math.round(-res.effect.cashDeltaMan)
              : 0;
          const costMatch = view.costLabel?.match(/^-([\d,]+)만$/);
          if (costMatch) {
            const displayedCost = Number.parseInt(costMatch[1]!.replace(/,/g, ''), 10);
            if (displayedCost !== actualCost) {
              violations.push({
                kind: 'preview_dishonesty',
                eventId: view.id,
                field: 'costLabel',
                year,
                detail: `Hub action ${view.id} displayed costLabel "${view.costLabel}" but deducted ${actualCost}만 at cashMan=${probeSt.cashMan}`,
              });
            }
          } else if (
            actualCost > 0 &&
            view.id !== 'assets_repay_debt' &&
            view.id !== 'growth_bold_bet'
          ) {
            violations.push({
              kind: 'preview_dishonesty',
              eventId: view.id,
              field: 'costLabel',
              year,
              detail: `Hub action ${view.id} deducted ${actualCost}만 without a numeric costLabel (got "${view.costLabel ?? ''}")`,
            });
          }
        }
        // Divorced rel_find_partner must keep partner active after full performHubAction sync
        if (view.id === 'rel_find_partner' && st.flags.includes('divorced')) {
          const afterFind = performHubAction(st, 'rel_find_partner');
          const nextPartner = afterFind.relationships.find((m) => m.id === 'partner');
          if (!nextPartner || nextPartner.status !== 'active') {
            violations.push({
              kind: 'outcome_text_mismatch',
              eventId: view.id,
              field: 'relationships',
              year,
              detail: `Hub action rel_find_partner failed to keep partner active for divorced player (status=${nextPartner?.status})`,
            });
          }
        }
      }

      // Audit sidebar quickBuyHome / quickSellHome truthfulness, particles, and era compliance
      if (st.housing !== 'owner') {
        const bought = quickBuyHome(st);
        if (bought !== st && bought.lastFeedback) {
          checkText('quick_buy_home', 'outcomeText', bought.lastFeedback, year, baseEntityNames);
          if (bought.chronicle[0]?.rippleLabel) {
            checkText(
              'quick_buy_home',
              'rippleLabel',
              bought.chronicle[0].rippleLabel,
              year,
              baseEntityNames,
            );
          }
        }
      } else if (st.homeValueMan > 0) {
        const sold = quickSellHome(st);
        if (sold !== st && sold.lastFeedback) {
          checkText('quick_sell_home', 'outcomeText', sold.lastFeedback, year, baseEntityNames);
          if (sold.chronicle[0]?.rippleLabel) {
            checkText(
              'quick_sell_home',
              'rippleLabel',
              sold.chronicle[0].rippleLabel,
              year,
              baseEntityNames,
            );
          }
          const sellMismatch = detectOutcomeContextMismatch(
            sold.lastFeedback,
            { sellHome: true, setHousing: 'jeonse' },
            st,
          );
          if (sellMismatch) {
            violations.push({
              kind: 'outcome_text_mismatch',
              eventId: 'quick_sell_home',
              field: `outcomeContext.${sellMismatch}`,
              year,
              detail: `quickSellHome outcome mismatch (${sellMismatch}) at mortgage=${st.mortgageDebtMan}, home=${st.homeValueMan}: "${sold.lastFeedback}"`,
            });
          }
        }
      }
    }
  }

  for (const catalogId of HUB_ACTION_CATALOG_IDS) {
    if (!enabledCatalogIds.has(catalogId)) {
      violations.push({
        kind: 'outcome_text_mismatch',
        eventId: catalogId,
        field: 'catalog_reachability',
        year: 2025,
        detail: `Hub action catalog entry "${catalogId}" was never enabled across audit probe states`,
      });
    }
  }

  return violations;
}
