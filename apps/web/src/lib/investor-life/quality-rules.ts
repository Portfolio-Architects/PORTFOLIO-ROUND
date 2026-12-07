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
  { term: /영끌|동학개미|서학개미/, minYear: 2019 },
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

export const ERA_AUDIT_SAMPLE_YEARS: readonly number[] = [
  1975, 1980, 1985, 1987, 1990, 1992, 1995, 1996, 1999, 2003, 2005, 2009, 2012, 2014, 2015, 2018,
  2021,
] as const;

export const ERA_AUDIT_ALL_HISTORICAL_YEARS: readonly number[] = Array.from(
  { length: 2021 - 1975 + 1 },
  (_, idx) => 1975 + idx,
);

export const WRITING_AUDIT_SAMPLE_YEARS: readonly number[] = [
  1982, 1993, 2006, 2014, 2024,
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
] as const;

export interface QualityViolation {
  kind: 'era_anachronism' | 'decorative_punctuation' | 'forbidden_phrase' | 'grade_rank' | 'raw_markdown';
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

  for (const ev of events) {
    const isDeclarative = Boolean(ev.declarativeAudit) || ev.id.startsWith('gen_');
    // Declarative events are always checked across EVERY single historical year 1975..2021 (O(1)/yr)
    // so narrow minYear..maxYear windows (e.g. 2000..2001) can never slip between sample years.
    const targetYears = isDeclarative ? ERA_AUDIT_ALL_HISTORICAL_YEARS : sampleYears;

    for (const yr of targetYears) {
      if (yr < 1965 + ev.minAge || yr > 2005 + ev.maxAge) continue;
      if (ev.declarativeAudit?.minYear !== undefined && yr < ev.declarativeAudit.minYear) continue;
      if (ev.declarativeAudit?.maxYear !== undefined && yr > ev.declarativeAudit.maxYear) continue;

      const market = marketByYear.get(yr) ?? resolveMarketYear(yr, 'sideways', 100 + yr).market;
      const age = Math.min(ev.maxAge, Math.max(ev.minAge, yr - 1965));
      const birthYear = yr - age;
      if (birthYear < 1965 || birthYear > 2005) continue;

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

        outer: for (const stats of [probeStatsHigh, probeStatsLowHealth]) {
          probeState.stats = stats;
          for (const tier of birthTiers) {
            probeProfile.birthTier = tier;
            for (const flags of [allFlags, marriedNoChildFlags, emptyFlags]) {
              probeState.flags = flags;
              for (const career of careers) {
                probeState.career = career;
                for (const housing of housings) {
                  probeState.housing = housing;
                  probeState.homeValueMan = housing === 'owner' ? 60000 : 0;
                  probeState.mortgageDebtMan = housing === 'owner' ? 12000 : 0;
                  for (const region of regions) {
                    probeProfile.birthRegion = region;
                    probeState.currentRegion = region;
                    for (const regime of regimes) {
                      probeMarket.regime = regime;
                      if (ev.condition(probeState, probeMarket)) {
                        matchState = {
                          ...probeState,
                          profile: { ...probeProfile },
                          currentMarket: { ...probeMarket },
                          flags: [...flags],
                          stats: { ...stats },
                        };
                        break outer;
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
      if (!matchState) continue;

      const mkt = matchState.currentMarket;
      const copyParts = [
        resolveEventTitle(ev, matchState, mkt),
        resolveEventDescription(ev, matchState, mkt),
      ];
      for (const ch of ev.choices) {
        if (!isDeclarative && ch.condition && !ch.condition(matchState, mkt)) continue;
        copyParts.push(resolveChoiceLabel(ch, matchState, mkt));
        if (isDeclarative && ch.detail) {
          copyParts.push(ch.detail);
        }
        if (typeof ch.effect === 'function') {
          const effSuccess = ch.effect(matchState, mkt, { forceOutcome: 'success' });
          const effFailure = ch.effect(matchState, mkt, { forceOutcome: 'failure' });
          for (const eff of [effSuccess, effFailure]) {
            if (eff.outcomeText) copyParts.push(eff.outcomeText);
            if (eff.milestoneTag) copyParts.push(eff.milestoneTag);
            if (eff.setCareerTitle) copyParts.push(eff.setCareerTitle);
          }
        } else {
          const eff = ch.effect;
          if (eff.outcomeText) copyParts.push(eff.outcomeText);
          if (eff.milestoneTag) copyParts.push(eff.milestoneTag);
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

    if (ev.minAge < 10 || ev.maxAge > 59 || ev.minAge > ev.maxAge) {
      errors.push(`Invalid age range for ${ev.id}: ${ev.minAge}..${ev.maxAge}`);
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
