import { CAREER_LABELS, REGION_LIST } from '../birth.js';
import {
  createInitialLifeState,
  resolveChoiceLabel,
  resolveEventDescription,
  resolveEventTitle,
  startPlayingLife,
} from '../engine.js';
import { resolveMarketYear } from '../market-timeline.js';
import type { EndingDefinition, LifeEventDefinition, LifeSimState } from '../types.js';
import {
  AUDIT_ALL_FLAGS,
  CHOICE_TELEGRAPH_LABEL_RULES,
  CHOICE_TELEGRAPH_TITLE_RULES,
  ERA_ANACHRONISM_RULES,
  ERA_AUDIT_ALL_HISTORICAL_YEARS,
  ERA_AUDIT_SAMPLE_YEARS,
  findForbiddenAiPhrases,
  GRADE_RANK_PATTERN,
  hasDecorativePunctuation,
  WRITING_AUDIT_SAMPLE_YEARS,
  type QualityViolation,
} from './constants.js';

export function auditEventsEraAnachronisms(
  events: readonly LifeEventDefinition[],
  sampleYears: readonly number[] = ERA_AUDIT_SAMPLE_YEARS,
): QualityViolation[] {
  if (!Array.isArray(events)) return [];
  const safeSampleYears = Array.isArray(sampleYears)
    ? sampleYears.filter((yr) => typeof yr === 'number' && Number.isFinite(yr))
    : ERA_AUDIT_SAMPLE_YEARS;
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
  const yearsToPrecompute = new Set<number>(safeSampleYears);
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
    if (
      !ev ||
      typeof ev.id !== 'string' ||
      !Array.isArray(ev.choices) ||
      !Number.isFinite(ev.minAge) ||
      !Number.isFinite(ev.maxAge)
    ) {
      continue;
    }
    const isDeclarative = Boolean(ev.declarativeAudit) || ev.id.startsWith('gen_');
    // Declarative events are always checked across EVERY single historical year 1975..2021 (O(1)/yr)
    // so narrow minYear..maxYear windows (e.g. 2000..2001) can never slip between sample years.
    const targetYears = isDeclarative ? ERA_AUDIT_ALL_HISTORICAL_YEARS : safeSampleYears;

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
  if (!Array.isArray(events)) return [];
  const safeSampleYears = Array.isArray(sampleYears)
    ? sampleYears.filter((yr) => typeof yr === 'number' && Number.isFinite(yr))
    : WRITING_AUDIT_SAMPLE_YEARS;
  const violations: QualityViolation[] = [];
  const sampleState = startPlayingLife(createInitialLifeState(2026));

  const checkText = (
    eventId: string,
    field: string,
    text: string,
    year: number,
    checkDecorative: boolean,
  ) => {
    if (typeof text !== 'string' || !text) return;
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

  for (const yr of safeSampleYears) {
    const yrMarket = resolveMarketYear(yr, 'sideways', 2026 + yr).market;
    const yrState = { ...sampleState, year: yr, currentMarket: yrMarket };
    const stressedState: LifeSimState = {
      ...yrState,
      cashMan: 120,
      otherDebtMan: 5000,
      currentMarket: { ...yrMarket, inflationPct: 6.0, loanRatePct: 8.5, regime: 'rate_shock' },
    };
    for (const ev of events) {
      if (!ev || typeof ev.id !== 'string' || !Array.isArray(ev.choices)) continue;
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
  if (!Array.isArray(events)) return [];
  const safeSampleYears = Array.isArray(sampleYears)
    ? sampleYears.filter((yr) => typeof yr === 'number' && Number.isFinite(yr))
    : [1919, 1950, 1970, 1982, 1993, 1997, 2006, 2014, 2020, 2024, 2040, 2075];
  const violations: QualityViolation[] = [];
  const sampleState = startPlayingLife(createInitialLifeState(2026));
  const seen = new Set<string>();

  for (const yr of safeSampleYears) {
    const yrMarket = resolveMarketYear(yr, 'sideways', 2026 + yr).market;
    const yrState = { ...sampleState, year: yr, currentMarket: yrMarket };

    for (const ev of events) {
      if (!ev || typeof ev.id !== 'string' || !Array.isArray(ev.choices)) continue;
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
  if (!Array.isArray(endings)) return [];
  const violations: QualityViolation[] = [];
  const check = (endingId: string, field: string, text: string, checkDecorative: boolean) => {
    if (typeof text !== 'string' || !text) return;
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
    if (!ending || typeof ending.id !== 'string') continue;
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
  if (!Array.isArray(events)) return ['Events list must be an array'];
  const errors: string[] = [];
  const idSet = new Set<string>();

  for (const ev of events) {
    if (!ev || typeof ev !== 'object' || typeof ev.id !== 'string' || ev.id.trim().length === 0) {
      errors.push('Invalid event entry with missing id');
      continue;
    }
    if (idSet.has(ev.id)) {
      errors.push(`Duplicate event id: ${ev.id}`);
    }
    idSet.add(ev.id);

    if (
      typeof ev.minAge !== 'number' ||
      typeof ev.maxAge !== 'number' ||
      !Number.isFinite(ev.minAge) ||
      !Number.isFinite(ev.maxAge) ||
      ev.minAge < 0 ||
      ev.maxAge > 132 ||
      ev.minAge > ev.maxAge
    ) {
      errors.push(`Invalid age range for ${ev.id}: ${ev.minAge}..${ev.maxAge}`);
    }
    if (
      (ev.minYear !== undefined && (typeof ev.minYear !== 'number' || !Number.isFinite(ev.minYear))) ||
      (ev.maxYear !== undefined && (typeof ev.maxYear !== 'number' || !Number.isFinite(ev.maxYear))) ||
      (ev.minYear !== undefined && ev.maxYear !== undefined && ev.minYear > ev.maxYear)
    ) {
      errors.push(`Invalid year range for ${ev.id}: ${ev.minYear}..${ev.maxYear}`);
    }
    if (!Array.isArray(ev.choices) || ev.choices.length < 3 || ev.choices.length > 5) {
      const count = Array.isArray(ev.choices) ? ev.choices.length : 0;
      errors.push(`Invalid choice count for ${ev.id}: ${count} (expected 3..5)`);
      if (!Array.isArray(ev.choices)) continue;
    }
    const choices: readonly LifeEventDefinition['choices'][number][] = ev.choices;
    const unconditionalCount = choices.filter((c) => !c.condition).length;
    if (unconditionalCount < 3) {
      errors.push(
        `Event ${ev.id} has only ${unconditionalCount} unconditional choices (minimum 3)`,
      );
    }
    const choiceIds = new Set(choices.map((c) => c.id));
    if (choiceIds.size !== choices.length) {
      errors.push(`Duplicate choice id inside ${ev.id}`);
    }
  }

  return errors;
}
