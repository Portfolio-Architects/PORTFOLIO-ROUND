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
  if (typeof text !== 'string' || text.length === 0) return [];
  const hits: string[] = [];
  for (const phrase of FORBIDDEN_AI_PHRASES) {
    if (text.includes(phrase)) {
      hits.push(phrase);
    }
  }
  return hits;
}

export function hasDecorativePunctuation(text: string): boolean {
  if (typeof text !== 'string' || text.length === 0) return false;
  return DECORATIVE_PUNCTUATION.test(text);
}

/**
 * Exhaustively scans every event across historical years (1975~2021 by default)
 * to ensure zero era anachronisms slip into titles, descriptions, choices, or outcomes.
 */
