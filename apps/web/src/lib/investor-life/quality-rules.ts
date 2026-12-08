import { CAREER_LABELS, REGION_LIST } from './birth.js';
import {
  createInitialLifeState,
  resolveChoiceLabel,
  resolveEventDescription,
  resolveEventTitle,
  startPlayingLife,
} from './engine.js';
import { resolveMarketYear } from './market-timeline.js';
import type { EndingDefinition, LifeEventDefinition, LifeSimState } from './types.js';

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
  { pattern: /원금\s*비보장/, reason: 'title pre-warns principal loss before decision' },
  { pattern: /우량\s*기업/, reason: 'hindsight bluechip label in title' },
  { pattern: /불필요한\s*물건/, reason: 'pre-judges choice in title' },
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
    | 'decorative_punctuation'
    | 'forbidden_phrase'
    | 'grade_rank'
    | 'raw_markdown'
    | 'preview_dishonesty'
    | 'choice_telegraphing'
    | 'open_ending_inconsistency';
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
  }
  return violations;
}
