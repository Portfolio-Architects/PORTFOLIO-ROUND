import {
  createInitialLifeState,
  resolveChoiceLabel,
  startPlayingLife,
} from '../engine.js';
import { resolveMarketYear } from '../market-timeline.js';
import { deriveLifeCast } from '../story-immersion.js';
import type { LifeEventDefinition, LifeSimState } from '../types.js';
import {
  ERA_ANACHRONISM_RULES,
  findForbiddenAiPhrases,
  GRADE_RANK_PATTERN,
  hasDecorativePunctuation,
  WRITING_AUDIT_SAMPLE_YEARS,
  type QualityViolation,
} from './constants.js';
import { detectNamedEntityParticleMismatch } from './immersion.js';
import { detectKoreanParticleRoMismatch } from './outcome.js';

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
  if (!Array.isArray(endedStates)) return [];
  const violations: QualityViolation[] = [];
  for (const state of endedStates) {
    if (!state) continue;
    const res = state.result;
    if (!res) continue;
    const oe = res.openEnding;
    const id = `seed:${state.profile?.seed ?? 'unknown'}:${res.finalAge}`;
    if (!oe || typeof oe !== 'object') {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'structure',
        detail: `Missing openEnding payload in ${id}`,
      });
      continue;
    }
    if (!Number.isFinite(res.finalNetWorthMan)) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'finalNetWorthMan',
        detail: `Non-finite finalNetWorthMan=${res.finalNetWorthMan} in ${id}`,
      });
    }
    if (!Number.isFinite(res.finalAge)) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'finalAge',
        detail: `Non-finite finalAge=${res.finalAge} in ${id}`,
      });
    }
    const oeTitle = typeof oe.title === 'string' ? oe.title : '';
    const oeSubtitle = typeof oe.subtitle === 'string' ? oe.subtitle : '';
    const oeParagraphs = Array.isArray(oe.paragraphs)
      ? (oe.paragraphs as readonly unknown[]).filter((p): p is string => typeof p === 'string')
      : [];
    const oeLegacy = typeof oe.legacyLine === 'string' ? oe.legacyLine : '';
    const fullText = [oeTitle, oeSubtitle, ...oeParagraphs, oeLegacy].join(' ');
    const butterflyText = Array.isArray(res.butterflyEffects)
      ? (res.butterflyEffects as readonly { habit?: string; impact?: string }[])
          .map((b) => `${b?.habit ?? ''} ${b?.impact ?? ''}`)
          .join(' ')
      : '';
    const combinedEndingText = `${fullText} ${butterflyText}`;

    if (oeTitle.trim().length < 6 || oeParagraphs.length < 3 || oeLegacy.trim().length < 10) {
      violations.push({
        kind: 'open_ending_inconsistency',
        eventId: id,
        field: 'structure',
        detail: `Incomplete open ending structure in ${id}: title="${oeTitle}"`,
      });
    }
    if (hasDecorativePunctuation(oeTitle)) {
      violations.push({
        kind: 'decorative_punctuation',
        eventId: id,
        field: 'openEnding.title',
        detail: `Decorative punctuation in openEnding.title (${id}): "${oeTitle}"`,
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
    const safeFlags = Array.isArray(state.flags) ? state.flags : [];
    const hasChild = safeFlags.includes('has_child');
    const hasSpouse = safeFlags.includes('married');
    const hasPartner = safeFlags.includes('cohabiting_partner');
    const isRemarried = safeFlags.includes('remarried');
    const isTwilightDivorced = safeFlags.includes('twilight_divorce');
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
      ...(Array.isArray(state.relationships)
        ? (state.relationships as readonly { name: string }[]).map((m) => m.name)
        : []),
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
  if (typeof label !== 'string' || !label || !state || typeof state !== 'object') return null;
  const safeNum = (n: number) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
  const totalDebt = safeNum(state.otherDebtMan) + safeNum(state.mortgageDebtMan);
  const totalStocks = safeNum(state.krStockMan) + safeNum(state.usStockMan) + safeNum(state.highRiskMan);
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
  if (!Array.isArray(events)) return [];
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
    if (!ev || typeof ev.id !== 'string' || !Array.isArray(ev.choices)) continue;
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
  if (!Array.isArray(events)) return [];
  const safeMaxChars =
    typeof maxChars === 'number' && Number.isFinite(maxChars) && maxChars >= 1 ? maxChars : 36;
  const years = Array.isArray(sampleYears)
    ? sampleYears.filter((yr) => typeof yr === 'number' && Number.isFinite(yr))
    : WRITING_AUDIT_SAMPLE_YEARS;
  const violations: QualityViolation[] = [];
  const base = startPlayingLife(createInitialLifeState(2026));
  const seen = new Set<string>();

  for (const yr of years) {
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
        if (!ev || typeof ev.id !== 'string' || !Array.isArray(ev.choices)) continue;
        for (const ch of ev.choices) {
          const label = resolveChoiceLabel(ch, st, market);
          if (label.length > safeMaxChars) {
            const key = `${ev.id}|${ch.id}|${label}`;
            if (seen.has(key)) continue;
            seen.add(key);
            violations.push({
              kind: 'choice_label_bloat',
              eventId: ev.id,
              field: `choice.${ch.id}.label`,
              year: yr,
              detail: `Choice label exceeds ${safeMaxChars} chars (${label.length}) in ${ev.id}:${ch.id} (${yr}): "${label}"`,
            });
          }
        }
      }
    }
  }

  return violations;
}
