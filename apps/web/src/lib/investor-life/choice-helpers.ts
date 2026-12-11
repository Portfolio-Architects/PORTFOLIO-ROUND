import { nextRandom } from './birth.js';
import { deriveLifeStatusProfile } from './status-axes.js';
import type {
  ChoiceResolveContext,
  EventChoiceEffect,
  LifeSimState,
  LifeStats,
  PortfolioAllocation,
  YearlyMarketData,
} from './types.js';

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function hashChoiceOutcomeSeed(
  seed: number,
  age: number,
  eventId: string,
  choiceId: string,
): number {
  let h = ((seed >>> 0) ^ Math.imul(age + 79, 0x9e3779b1)) >>> 0;
  for (let i = 0; i < eventId.length; i += 1) {
    h = Math.imul(h ^ eventId.charCodeAt(i), 0x85ebca6b) >>> 0;
    h = ((h << 13) | (h >>> 19)) >>> 0;
  }
  h = Math.imul(h ^ 0x5bf03635, 0xc2b2ae35) >>> 0;
  for (let i = 0; i < choiceId.length; i += 1) {
    h = Math.imul(h ^ choiceId.charCodeAt(i), 0x27d4eb2d) >>> 0;
    h = ((h << 15) | (h >>> 17)) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) || 0x9e3779b9;
}

export interface DeterministicOutcomeParams {
  state: LifeSimState;
  eventId: string;
  choiceId: string;
  /** Probability of success in [0.05, 0.95] */
  successProb: number;
  ctx?: ChoiceResolveContext;
  /** Neutral preview effect returned when ctx?.isPreview is true to block bot clairvoyance */
  preview: EventChoiceEffect;
  success: EventChoiceEffect;
  failure: EventChoiceEffect;
}

/**
 * Resolves a high-risk stochastic choice deterministically from (seed, age, eventId, choiceId).
 * - In preview mode (bot scoring), returns the surface intent without leaking the hidden roll.
 * - In audit mode (forceOutcome), forces success or failure so every branch copy is verified.
 */
export function rollDeterministicOutcome(params: DeterministicOutcomeParams): EventChoiceEffect {
  const { state, eventId, choiceId, successProb, ctx, preview, success, failure } = params;
  if (ctx?.forceOutcome === 'success') return success;
  if (ctx?.forceOutcome === 'failure') return failure;
  if (ctx?.isPreview) return preview;

  const prob = clamp(successProb, 0.05, 0.95);
  const hash = hashChoiceOutcomeSeed(state.profile.seed, state.age, eventId, choiceId);
  const { value } = nextRandom(hash);
  return value < prob ? success : failure;
}

export interface SuccessProbCalibration {
  baseProb: number;
  state: LifeSimState;
  market?: YearlyMarketData;
  literacyWeight?: number;
  careerWeight?: number;
  healthWeight?: number;
  tiesWeight?: number;
  creditWeight?: number;
  regimeBonus?: Partial<Record<YearlyMarketData['regime'], number>>;
  minProb?: number;
  maxProb?: number;
}

/**
 * Calibrates a stochastic choice's success probability from player stats, hidden status axes
 * (ties/credit), and market regime without ever leaking the roll into preview scoring.
 */
export function computeCalibratedSuccessProb(params: SuccessProbCalibration): number {
  const {
    baseProb,
    state,
    market = state.currentMarket,
    literacyWeight = 0,
    careerWeight = 0,
    healthWeight = 0,
    tiesWeight = 0,
    creditWeight = 0,
    regimeBonus,
    minProb = 0.12,
    maxProb = 0.88,
  } = params;

  let prob = baseProb;
  if (literacyWeight !== 0) {
    prob += ((state.stats.literacy - 50) / 50) * 0.14 * literacyWeight;
  }
  if (careerWeight !== 0) {
    prob += ((state.stats.career - 50) / 50) * 0.14 * careerWeight;
  }
  if (healthWeight !== 0) {
    prob += ((state.stats.health - 55) / 45) * 0.12 * healthWeight;
  }
  if (tiesWeight !== 0 || creditWeight !== 0) {
    const profile = deriveLifeStatusProfile(state);
    if (tiesWeight !== 0) {
      prob += ((profile.ties - 55) / 45) * 0.12 * tiesWeight;
    }
    if (creditWeight !== 0) {
      prob += ((profile.credit - 55) / 45) * 0.12 * creditWeight;
    }
  }
  if (regimeBonus) {
    prob += regimeBonus[market.regime] ?? 0;
  }
  return clamp(prob, clamp(minProb, 0.05, 0.95), clamp(maxProb, 0.05, 0.95));
}

export const ZERO_CASH_PASS_TEXT = '여유 현금이 없어 관망했습니다.';
export const ZERO_CASH_DEFER_TEXT =
  '당장 움직일 현금이 부족해 투자를 미루고 비상금부터 챙겼습니다.';

export function zeroCashOr(
  amount: number,
  text: string,
  fallback: string = ZERO_CASH_PASS_TEXT,
): string {
  return amount > 0 ? text : fallback;
}

export interface ContextualInvestParams {
  state: LifeSimState;
  market: YearlyMarketData;
  ctx?: ChoiceResolveContext;
  targetBucket: 'krStockMan' | 'usStockMan' | 'highRiskMan';
  /** Desired investment amount shifted from cashMan */
  amountMan: number;
  /** Minimum cash buffer that should remain or exist before committing */
  minBufferMan?: number;
  /** Whether buying during an overheated expansion carries timing drag */
  chaseRisk?: boolean;
  /** Optional allocation preset applied when context succeeds */
  setAllocation?: Partial<PortfolioAllocation>;
  /** Optional annual pension boost applied only when cash >= 50 is committed */
  pensionDeltaMan?: number;
  statsDelta?: Partial<LifeStats>;
  addFlags?: string[];
  milestoneTag?: string;
  successText: string;
  zeroCashText?: string;
  thinCashText?: string;
  highDebtText?: string;
  overheatedText?: string;
}

/**
 * Context-reading investment helper:
 * - Zero free equity creation (strictly transfers from real cashMan).
 * - Never claims partial investment when cashMan is depleted (< 50만); returns truthful zero-cash deferral.
 * - Penalizes textbook investment choices when cash buffer is thin, high-interest debt is heavy,
 *   or an overheated expansion is chased without sufficient financial literacy.
 */
export function resolveContextualInvestEffect(
  params: ContextualInvestParams,
): EventChoiceEffect {
  const {
    state,
    market,
    ctx,
    targetBucket,
    amountMan,
    minBufferMan = 600,
    chaseRisk = false,
    setAllocation,
    pensionDeltaMan,
    statsDelta,
    addFlags,
    milestoneTag,
    successText,
    zeroCashText,
    thinCashText,
    highDebtText,
    overheatedText,
  } = params;

  const bucketField =
    targetBucket === 'krStockMan'
      ? 'krStockDeltaMan'
      : targetBucket === 'usStockMan'
        ? 'usStockDeltaMan'
        : 'highRiskDeltaMan';

  const totalDebt = state.otherDebtMan + state.mortgageDebtMan;
  const thinCash = state.cashMan < Math.max(minBufferMan, amountMan);
  const debtMismatch =
    (state.otherDebtMan >= 2200 && market.loanRatePct >= 5.5) ||
    (totalDebt >= 18000 && market.loanRatePct >= 6.5 && state.stats.literacy < 68);
  const overheated =
    chaseRisk &&
    market.regime === 'expansion' &&
    (market.kospiPct >= 20 || market.usStockKrwPct >= 24) &&
    state.stats.literacy < 64;

  // Quality audit mode forces headwind branch text inspection
  if (ctx?.forceOutcome === 'failure') {
    const partial = state.cashMan < 50 ? 0 : Math.min(state.cashMan, Math.round(amountMan * 0.45));
    return {
      ...(partial > 0
        ? { cashDeltaMan: -partial, [bucketField]: Math.round(partial * 0.9) }
        : {}),
      ...(pensionDeltaMan && partial > 0 ? { pensionDeltaMan } : {}),
      statsDelta: {
        literacy: Math.max(0, (statsDelta?.literacy ?? 3) - 3),
        happiness: Math.min(statsDelta?.happiness ?? 0, -3),
        health: Math.min(statsDelta?.health ?? 0, -2),
      },
      outcomeText:
        state.cashMan < 50
          ? (zeroCashText ?? ZERO_CASH_DEFER_TEXT)
          : (thinCashText ??
            highDebtText ??
            overheatedText ??
            '비상금 여력이 부족하거나 금리 부담이 큰 시점에 매수를 밀어붙여 현금흐름이 빠듯해졌습니다.'),
    };
  }

  if (ctx?.forceOutcome !== 'success') {
    if (state.cashMan < 50) {
      return {
        statsDelta: {
          career: statsDelta?.career ?? 0,
          literacy: Math.max(1, Math.round((statsDelta?.literacy ?? 4) * 0.4)),
          happiness: Math.min(statsDelta?.happiness ?? 0, -2),
          health: Math.min(statsDelta?.health ?? 0, -1),
        },
        outcomeText: zeroCashText ?? ZERO_CASH_DEFER_TEXT,
      };
    }

    if (thinCash) {
      const desiredPartial = Math.max(50, Math.round(amountMan * 0.45));
      const affordable = Math.min(state.cashMan, desiredPartial);
      const friction =
        state.cashMan < 300 && state.cashMan - affordable >= 50
          ? Math.min(60, state.cashMan - affordable)
          : 0;
      return {
        cashDeltaMan: -(affordable + friction),
        [bucketField]: affordable,
        ...(pensionDeltaMan ? { pensionDeltaMan } : {}),
        statsDelta: {
          career: statsDelta?.career ?? 0,
          literacy: Math.max(1, Math.round((statsDelta?.literacy ?? 4) * 0.5)),
          happiness: Math.min(statsDelta?.happiness ?? 0, -3),
          health: Math.min(statsDelta?.health ?? 0, -2),
        },
        ...(addFlags && affordable >= 200 ? { addFlags } : {}),
        outcomeText:
          thinCashText ??
          '비상금 여력이 얇은 상태에서 매수를 강행해 생활 현금이 빠듯해지고 일부만 옮겼습니다.',
      };
    }

    if (debtMismatch) {
      const reduced = Math.min(state.cashMan, Math.round(amountMan * 0.6));
      const interestDrag = Math.min(state.cashMan - reduced, Math.round(reduced * 0.14));
      return {
        cashDeltaMan: -(reduced + Math.max(0, interestDrag)),
        [bucketField]: reduced,
        ...(pensionDeltaMan ? { pensionDeltaMan } : {}),
        statsDelta: {
          career: statsDelta?.career ?? 0,
          literacy: Math.max(1, (statsDelta?.literacy ?? 4) - 2),
          happiness: Math.min(statsDelta?.happiness ?? 0, -3),
          health: Math.min(statsDelta?.health ?? 0, -1),
        },
        ...(setAllocation ? { setAllocation } : {}),
        ...(addFlags ? { addFlags } : {}),
        outcomeText:
          highDebtText ??
          '대출 금리가 높은 해에 부채를 둔 채 주식 매수에 나서 이자 부담이 수익을 갉아먹었습니다.',
      };
    }

    if (overheated) {
      const actual = Math.min(state.cashMan, amountMan);
      const netEquity = Math.round(actual * 0.88);
      return {
        cashDeltaMan: -actual,
        [bucketField]: netEquity,
        ...(pensionDeltaMan ? { pensionDeltaMan } : {}),
        statsDelta: {
          career: statsDelta?.career ?? 0,
          literacy: Math.max(1, (statsDelta?.literacy ?? 4) - 2),
          happiness: Math.min(statsDelta?.happiness ?? 0, -2),
          ...(statsDelta?.health !== undefined && statsDelta.health < 0
            ? { health: statsDelta.health }
            : {}),
        },
        ...(setAllocation ? { setAllocation } : {}),
        ...(addFlags ? { addFlags } : {}),
        outcomeText:
          overheatedText ??
          '과열된 상승장 고점 부근에 뒤늦게 자금을 넣어 단기 변동성과 수수료 손실을 떠안았습니다.',
      };
    }
  }

  const actualInvest = Math.min(state.cashMan, amountMan);
  return {
    cashDeltaMan: -actualInvest,
    [bucketField]: actualInvest,
    ...(setAllocation ? { setAllocation } : {}),
    ...(pensionDeltaMan && state.cashMan >= 50 ? { pensionDeltaMan } : {}),
    statsDelta: {
      ...(statsDelta ?? {}),
    },
    ...(addFlags ? { addFlags } : {}),
    ...(milestoneTag ? { milestoneTag } : {}),
    outcomeText: successText,
  };
}

export interface ContextualDebtRepayParams {
  state: LifeSimState;
  market: YearlyMarketData;
  ctx?: ChoiceResolveContext;
  maxRepayMan: number;
  /** Optional explicit external cash (like a bonus) used to repay debt */
  windfallCashMan?: number;
  statsDelta?: Partial<LifeStats>;
  addFlags?: string[];
  removeFlags?: string[];
  milestoneTag?: string;
  successText: string;
  lowCashText?: string;
  noDebtText?: string;
}

/**
 * Context-reading debt repayment helper:
 * - Never erases debt for free; strictly pays out of actual available cash (plus optional earned windfall).
 * - Rewards debt reduction most during high loan-rate periods.
 */
export function resolveDebtRepayEffect(params: ContextualDebtRepayParams): EventChoiceEffect {
  const {
    state,
    market,
    ctx,
    maxRepayMan,
    windfallCashMan = 0,
    statsDelta,
    addFlags,
    removeFlags,
    milestoneTag,
    successText,
    lowCashText,
    noDebtText,
  } = params;

  const totalDebt = state.otherDebtMan + state.mortgageDebtMan;
  const availableCash = state.cashMan + windfallCashMan;

  if (ctx?.forceOutcome === 'failure') {
    const partial =
      totalDebt > 0 ? Math.min(availableCash, Math.min(totalDebt, maxRepayMan), 200) : 0;
    return {
      ...(partial > 0 ? { cashDeltaMan: -partial, debtDeltaMan: -partial } : {}),
      statsDelta: {
        literacy: Math.max(1, (statsDelta?.literacy ?? 4) - 2),
        happiness: -2,
      },
      outcomeText:
        totalDebt <= 0
          ? (noDebtText ?? '갚을 대출이 없어 지출 구조를 점검하고 비상금을 넉넉히 남겼습니다.')
          : partial > 0
            ? (lowCashText ??
              '당장 꺼낼 현금이 부족해 소액만 상환하고 생활비를 줄여 다음 상환을 준비했습니다.')
            : '당장 꺼낼 현금이 없어 이번엔 원금을 줄이지 못하고 생활비를 줄여 다음 상환을 준비했습니다.',
    };
  }

  if (totalDebt <= 0 && ctx?.forceOutcome !== 'success') {
    return {
      ...(windfallCashMan > 0 ? { windfallCashMan } : {}),
      statsDelta: {
        ...(statsDelta ?? {}),
        literacy: Math.max(2, (statsDelta?.literacy ?? 4) - 1),
      },
      ...(addFlags ? { addFlags } : {}),
      outcomeText:
        noDebtText ?? '갚을 대출이 없어 지출 구조를 점검하고 비상금을 넉넉히 남겼습니다.',
    };
  }

  const targetRepay = Math.min(totalDebt, maxRepayMan);
  const actualRepay = Math.min(availableCash, targetRepay);

  if (actualRepay < Math.min(targetRepay, 300) && ctx?.forceOutcome !== 'success') {
    return {
      ...(windfallCashMan > 0 ? { windfallCashMan } : {}),
      ...(actualRepay > 0 ? { cashDeltaMan: -actualRepay, debtDeltaMan: -actualRepay } : {}),
      livingCostDeltaMan: -80,
      statsDelta: {
        ...(statsDelta ?? {}),
        happiness: -2,
        health: -1,
      },
      outcomeText:
        actualRepay <= 0
          ? '당장 꺼낼 현금이 없어 이번엔 원금을 줄이지 못하고 생활비를 줄여 다음 상환을 준비했습니다.'
          : (lowCashText ??
            '당장 꺼낼 현금이 부족해 소액만 상환하고 생활비를 줄여 다음 상환을 준비했습니다.'),
    };
  }

  const highRateBonus = market.loanRatePct >= 6.0 ? 2 : 0;
  const creditPrimeBonus = deriveLifeStatusProfile(state).credit >= 76 ? 1 : 0;
  return {
    ...(windfallCashMan > 0 ? { windfallCashMan } : {}),
    cashDeltaMan: -actualRepay,
    debtDeltaMan: -actualRepay,
    statsDelta: {
      ...(statsDelta ?? {}),
      literacy: (statsDelta?.literacy ?? 4) + highRateBonus + creditPrimeBonus,
    },
    ...(addFlags ? { addFlags } : {}),
    ...(removeFlags ? { removeFlags } : {}),
    ...(milestoneTag ? { milestoneTag } : {}),
    outcomeText: successText,
  };
}

export interface SafeDefenseParams {
  state: LifeSimState;
  market: YearlyMarketData;
  ctx?: ChoiceResolveContext;
  setAllocation?: Partial<PortfolioAllocation>;
  statsDelta?: Partial<LifeStats>;
  addFlags?: string[];
  milestoneTag?: string;
  calmText: string;
  inflationErosionText?: string;
}

/**
 * Context-reading safe/deposit defense choice:
 * - Never prints free cash.
 * - Protects health/happiness during crashes/rate shocks, but exposes purchasing-power erosion
 *   when inflation is high (>= 4.5%).
 */
export function resolveSafeDefenseEffect(params: SafeDefenseParams): EventChoiceEffect {
  const {
    market,
    ctx,
    setAllocation,
    statsDelta,
    addFlags,
    milestoneTag,
    calmText,
    inflationErosionText,
  } = params;

  const highInflation = market.inflationPct >= 4.5 && market.regime !== 'crash';

  if (ctx?.forceOutcome === 'failure' || (highInflation && ctx?.forceOutcome !== 'success')) {
    return {
      ...(setAllocation ? { setAllocation } : {}),
      statsDelta: {
        ...(statsDelta ?? {}),
        literacy: Math.max(0, (statsDelta?.literacy ?? 3) - 2),
        happiness: Math.max(0, (statsDelta?.happiness ?? 3) - 1),
      },
      ...(addFlags ? { addFlags } : {}),
      ...(milestoneTag ? { milestoneTag } : {}),
      outcomeText:
        inflationErosionText ??
        '예금으로 원금 변동은 막았지만 높은 물가 탓에 실질 구매력이 서서히 깎였습니다.',
    };
  }

  return {
    ...(setAllocation ? { setAllocation } : {}),
    statsDelta: {
      ...(statsDelta ?? {}),
    },
    ...(addFlags ? { addFlags } : {}),
    ...(milestoneTag ? { milestoneTag } : {}),
    outcomeText: calmText,
  };
}
