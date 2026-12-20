import { formatKrwMan, REGION_META } from './birth.js';
import { buildTurnTransitionSummary, recordLedgerStep } from './cumulative-ledger.js';
import { getRegionalHomePriceMan } from './market-timeline-core.js';
import { accumulateHabitFromHubAction } from './stage-reaction.js';
import { deriveLifeStatusProfile } from './status-axes.js';
import { withParticle } from './story-immersion.js';
import type {
  ChronicleEntry,
  LifeFeedEntry,
  LifeSimState,
  LifeStats,
  PortfolioAllocation,
} from './types.js';
import {
  clamp,
  cleanMan,
  computeNetWorthMan,
  normalizeAllocation,
  prependLifeFeed,
  syncCurrentAgeHistoryPoint,
  withUpdatedSnapshots,
} from './engine-core-helpers.js';

const LIQUID_BUCKET_KEYS: ReadonlyArray<keyof Pick<LifeSimState, 'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan'>> = [
  'cashMan',
  'krStockMan',
  'usStockMan',
  'highRiskMan',
];

const BUCKET_ALLOC_KEY: Record<
  'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan',
  keyof PortfolioAllocation
> = {
  cashMan: 'cashPct',
  krStockMan: 'krStockPct',
  usStockMan: 'usStockPct',
  highRiskMan: 'highRiskPct',
};

function apportionInteger(
  total: number,
  weights: ReadonlyArray<{ key: 'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan'; weight: number; cap?: number }>,
): Record<'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan', number> {
  const result: Record<'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan', number> = {
    cashMan: 0,
    krStockMan: 0,
    usStockMan: 0,
    highRiskMan: 0,
  };
  let remainingTarget = Math.max(0, cleanMan(total));
  if (remainingTarget <= 0) return result;

  type Row = {
    key: 'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan';
    weight: number;
    cap: number;
    frac: number;
  };
  let pool: Row[] = weights
    .filter((w) => Number.isFinite(w.weight) && w.weight > 0)
    .map((w) => ({
      key: w.key,
      weight: w.weight,
      cap: w.cap === undefined ? Number.POSITIVE_INFINITY : Math.max(0, cleanMan(w.cap)),
      frac: 0,
    }))
    .filter((r) => r.cap > 0);

  while (remainingTarget > 0 && pool.length > 0) {
    const weightSum = pool.reduce((acc, w) => acc + w.weight, 0);
    if (!Number.isFinite(weightSum) || weightSum <= 0) break;

    let hitCap = false;
    const nextPool: Row[] = [];
    for (const row of pool) {
      const raw = (remainingTarget * row.weight) / weightSum;
      if (raw >= row.cap) {
        result[row.key] = row.cap;
        remainingTarget = cleanMan(remainingTarget - row.cap);
        hitCap = true;
      } else {
        nextPool.push(row);
      }
    }
    if (hitCap) {
      pool = nextPool;
      continue;
    }

    let assigned = 0;
    for (const row of pool) {
      const raw = (remainingTarget * row.weight) / weightSum;
      const base = Math.min(row.cap, Math.floor(raw));
      result[row.key] = base;
      row.frac = raw - base;
      assigned += base;
    }
    let remainder = cleanMan(remainingTarget - assigned);
    if (remainder > 0) {
      const ranked = [...pool].sort((a, b) => b.frac - a.frac || b.weight - a.weight);
      for (const row of ranked) {
        if (remainder <= 0) break;
        if (result[row.key] < row.cap) {
          result[row.key] = cleanMan(result[row.key] + 1);
          remainder = cleanMan(remainder - 1);
        }
      }
    }
    break;
  }
  return result;
}

/**
 * Rebalances liquid buckets in-place to match target allocation with exact integer conservation
 * and zero leakage into 0%-allocated buckets.
 */
export function rebalanceBucketsToAllocation(
  buckets: { cashMan: number; krStockMan: number; usStockMan: number; highRiskMan: number },
  allocation: PortfolioAllocation,
): void {
  const totalLiquid = cleanMan(
    buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan,
  );
  if (totalLiquid <= 0) return;

  const next = apportionInteger(
    totalLiquid,
    LIQUID_BUCKET_KEYS.map((key) => ({ key, weight: allocation[BUCKET_ALLOC_KEY[key]] })),
  );
  buckets.cashMan = next.cashMan;
  buckets.krStockMan = next.krStockMan;
  buckets.usStockMan = next.usStockMan;
  buckets.highRiskMan = next.highRiskMan;
}

/**
 * Directs new investable cashflow into underweight target buckets first (cashflow rebalancing)
 * while strictly keeping 0%-allocated buckets untouched and conserving exact integer sum.
 */
export function depositAlignedWithAllocation(
  buckets: { cashMan: number; krStockMan: number; usStockMan: number; highRiskMan: number },
  amount: number,
  allocation: PortfolioAllocation,
): void {
  const deposit = Math.max(0, cleanMan(amount));
  if (deposit <= 0) return;

  const totalAfter = cleanMan(
    buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan + deposit,
  );
  const deficitWeights = LIQUID_BUCKET_KEYS.map((key) => {
    const pct = allocation[BUCKET_ALLOC_KEY[key]];
    if (pct <= 0) return { key, weight: 0 };
    const desired = (totalAfter * pct) / 100;
    return { key, weight: Math.max(0, desired - buckets[key]) };
  });
  const totalDeficit = deficitWeights.reduce((acc, w) => acc + w.weight, 0);
  const weights =
    totalDeficit > 0
      ? deficitWeights
      : LIQUID_BUCKET_KEYS.map((key) => ({ key, weight: allocation[BUCKET_ALLOC_KEY[key]] }));

  const adds = apportionInteger(deposit, weights);
  for (const key of LIQUID_BUCKET_KEYS) {
    buckets[key] = cleanMan(buckets[key] + adds[key]);
  }
}

/**
 * Withdraws annual living/deficit drawdowns from overweight buckets relative to target allocation
 * first so long-horizon drawdowns do not drain cash to 0% while leaving volatile risk assets at 90%+.
 */
export function withdrawAlignedWithAllocation(
  buckets: { cashMan: number; krStockMan: number; usStockMan: number; highRiskMan: number },
  amountNeeded: number,
  allocation: PortfolioAllocation,
): { remainingShortfall: number } {
  const need = Math.max(0, cleanMan(amountNeeded));
  if (need <= 0) return { remainingShortfall: 0 };

  const totalLiquid = cleanMan(
    buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan,
  );
  if (totalLiquid <= need) {
    buckets.cashMan = 0;
    buckets.krStockMan = 0;
    buckets.usStockMan = 0;
    buckets.highRiskMan = 0;
    return { remainingShortfall: cleanMan(need - totalLiquid) };
  }

  const totalAfter = cleanMan(totalLiquid - need);
  const excessWeights = LIQUID_BUCKET_KEYS.map((key) => {
    const bucketVal = Math.max(0, cleanMan(buckets[key]));
    const pct = allocation[BUCKET_ALLOC_KEY[key]];
    const desired = (totalAfter * pct) / 100;
    return { key, weight: Math.max(0, bucketVal - desired), cap: bucketVal };
  });
  const totalExcess = excessWeights.reduce((acc, w) => acc + w.weight, 0);
  const weights =
    totalExcess > 0
      ? excessWeights
      : LIQUID_BUCKET_KEYS.map((key) => ({ key, weight: buckets[key], cap: buckets[key] }));

  const cuts = apportionInteger(need, weights);
  let withdrawn = 0;
  for (const key of LIQUID_BUCKET_KEYS) {
    const take = Math.min(buckets[key], cuts[key]);
    buckets[key] = cleanMan(buckets[key] - take);
    withdrawn = cleanMan(withdrawn + take);
  }
  if (withdrawn < need) {
    return withdrawFromFinancialAssets(buckets, cleanMan(need - withdrawn));
  }
  return { remainingShortfall: 0 };
}

/**
 * Rebalances existing liquid financial assets into the requested 4-asset allocation
 * with zero loss and exact integer sum preservation.
 */
export function updatePortfolioAllocation(
  state: LifeSimState,
  nextInput: Partial<PortfolioAllocation>,
): LifeSimState {
  const allocation = normalizeAllocation(nextInput, state.allocation);
  const buckets = {
    cashMan: state.cashMan,
    krStockMan: state.krStockMan,
    usStockMan: state.usStockMan,
    highRiskMan: state.highRiskMan,
  };
  rebalanceBucketsToAllocation(buckets, allocation);

  return {
    ...state,
    allocation,
    ...buckets,
  };
}

export function withdrawFromFinancialAssets(
  buckets: { cashMan: number; krStockMan: number; usStockMan: number; highRiskMan: number },
  amountNeeded: number,
): { remainingShortfall: number } {
  let rem = Math.max(0, cleanMan(amountNeeded));
  const order: Array<keyof typeof buckets> = ['cashMan', 'krStockMan', 'usStockMan', 'highRiskMan'];
  for (const key of order) {
    if (rem <= 0) break;
    const take = Math.min(buckets[key], rem);
    buckets[key] = cleanMan(buckets[key] - take);
    rem = cleanMan(rem - take);
  }
  return { remainingShortfall: rem };
}

export function canQuickBuyHome(state: LifeSimState): {
  canBuy: boolean;
  priceMan: number;
  requiredDownMan: number;
  liquidAssetsMan: number;
} {
  const priceMan = getRegionalHomePriceMan(state.currentRegion, state.year);
  const isRetiredCashOnly =
    (state.age >= 60 || state.career === 'retired') && state.annualIncomeMan <= 0;
  const requiredDownMan = isRetiredCashOnly ? priceMan : cleanMan(priceMan * 0.35);
  const liquidAssetsMan = cleanMan(
    state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan,
  );
  const estMortgage = Math.max(0, priceMan - requiredDownMan);
  const estAnnualDebtService = cleanMan(estMortgage * 0.068);
  const regionalBaseLiving = cleanMan(
    state.annualLivingCostMan * REGION_META[state.currentRegion].livingCostMultiplier,
  );
  const estOtherDebtService = cleanMan(state.otherDebtMan * 0.08);
  const affordableMortgageAnnual = Math.max(
    0,
    Math.min(
      state.annualIncomeMan * 0.42,
      (state.annualIncomeMan - regionalBaseLiving * 0.88) * 0.72,
    ) - estOtherDebtService,
  );
  const dsrAffordable = isRetiredCashOnly
    ? state.otherDebtMan === 0 && liquidAssetsMan >= cleanMan(priceMan * 1.15)
    : state.annualIncomeMan > 0
      ? state.otherDebtMan < 5000 && estAnnualDebtService <= affordableMortgageAnnual
      : liquidAssetsMan >= cleanMan(priceMan * 0.55);
  const canBuy =
    state.phase === 'playing' &&
    state.age >= 20 &&
    state.housing !== 'owner' &&
    liquidAssetsMan >= requiredDownMan &&
    dsrAffordable;

  return { canBuy, priceMan, requiredDownMan, liquidAssetsMan };
}

export function quickBuyHome(state: LifeSimState): LifeSimState {
  const check = canQuickBuyHome(state);
  if (!check.canBuy) return state;

  const netWorthBefore = computeNetWorthMan(state);
  const buckets = {
    cashMan: state.cashMan,
    krStockMan: state.krStockMan,
    usStockMan: state.usStockMan,
    highRiskMan: state.highRiskMan,
  };
  withdrawFromFinancialAssets(buckets, check.requiredDownMan);
  const mortgageDebtMan = cleanMan(check.priceMan - check.requiredDownMan);
  const flags = state.flags.includes('bought_home')
    ? state.flags
    : [...state.flags, 'bought_home'];

  const creditAdjustPct = deriveLifeStatusProfile(state).mortgageRateAdjustPct;
  const effectiveMortgageRatePct = Number(
    clamp(state.currentMarket.loanRatePct + creditAdjustPct, 1.5, 18.0).toFixed(2),
  );

  const regionShort = REGION_META[state.currentRegion].shortLabel;
  const priceLabel = formatKrwMan(check.priceMan, { compact: true });
  const priceBand = priceLabel.endsWith('만') ? `${priceLabel} 원대` : `${priceLabel}대`;
  const outcomeText = `${regionShort} 자가를 ${priceBand}에 매수했습니다.`;
  const milestoneTag = `${regionShort} 내 집 마련`;
  const rippleLabel = `${regionShort} ${priceBand} 내 집 매수`;
  const zeroStats: LifeStats = { career: 0, literacy: 0, happiness: 0, health: 0 };

  const nextBase: LifeSimState = {
    ...state,
    ...buckets,
    housing: 'owner',
    homeValueMan: check.priceMan,
    mortgageDebtMan,
    mortgageRatePct: effectiveMortgageRatePct,
    flags,
  };
  const netWorthAfter = computeNetWorthMan(nextBase);
  const choiceNetWorthDeltaMan = cleanMan(netWorthAfter - netWorthBefore);

  const nextLedger = recordLedgerStep({
    prevLedger: state.ledger,
    age: state.age,
    year: state.year,
    eventCategory: 'market',
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    incomeDeltaMan: 0,
    livingCostDeltaMan: 0,
    statDeltas: zeroStats,
    rippleLabel,
  });

  const lastTransition = buildTurnTransitionSummary({
    fromAge: state.age,
    toAge: state.age,
    fromYear: state.year,
    toYear: state.year,
    yearsElapsed: 0,
    choiceLabel: `${regionShort} 자가 매수`,
    outcomeText,
    netWorthDeltaMan: choiceNetWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    cashflowDeltaMan: 0,
    incomeDeltaMan: 0,
    livingCostDeltaMan: 0,
    statDeltas: zeroStats,
  });

  const entry: ChronicleEntry = {
    age: state.age,
    year: state.year,
    eventId: 'quick_buy_home',
    eventTitle: '내 집 마련',
    choiceLabel: `${regionShort} 자가 매수`,
    outcomeText,
    netWorthMan: netWorthAfter,
    netWorthDeltaMan: choiceNetWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    cashflowDeltaMan: 0,
    yearsElapsed: 0,
    isMilestone: true,
    milestoneTag,
    rippleLabel,
    statDeltas: zeroStats,
  };

  const feedEntry: LifeFeedEntry = {
    id: `quick_buy_home_${state.age}_${state.chronicle.length + 1}`,
    age: state.age,
    year: state.year,
    kind: 'action',
    title: '내 집 마련',
    text: outcomeText,
    tone: 'positive',
  };

  return withUpdatedSnapshots({
    ...nextBase,
    habitTraces: accumulateHabitFromHubAction(state.habitTraces, 'assets_buy_home'),
    lowestNetWorthMan: Math.min(state.lowestNetWorthMan, netWorthAfter),
    lastStatDeltas: zeroStats,
    lastFeedback: outcomeText,
    lastTransition,
    ledger: nextLedger,
    chronicle: [entry, ...state.chronicle],
    lifeFeed: prependLifeFeed(state.lifeFeed, [feedEntry]),
    netWorthHistory: syncCurrentAgeHistoryPoint(state.netWorthHistory, nextBase, milestoneTag),
  });
}

export function quickSellHome(state: LifeSimState): LifeSimState {
  if (state.phase !== 'playing' || state.housing !== 'owner' || !(state.homeValueMan > 0)) {
    return state;
  }
  const netWorthBefore = computeNetWorthMan(state);
  const saleProceeds = cleanMan(state.homeValueMan * 0.97); // ~3% brokerage/tax friction
  const netEquity = saleProceeds - state.mortgageDebtMan;
  const cashMan = netEquity >= 0 ? cleanMan(state.cashMan + netEquity) : state.cashMan;
  const otherDebtMan =
    netEquity < 0 ? cleanMan(state.otherDebtMan + Math.abs(netEquity)) : state.otherDebtMan;

  const flags = state.flags.includes('home_sold_once')
    ? state.flags
    : [...state.flags, 'home_sold_once'];

  const isUnderwater = netEquity < 0;
  const hasMortgage = state.mortgageDebtMan > 0;
  const shortfallLabel = isUnderwater ? formatKrwMan(Math.abs(netEquity), { compact: true }) : '';
  const outcomeText = isUnderwater
    ? `보유 주택을 매도해 대출 일부를 상환하고 남은 차액 ${withParticle(shortfallLabel, 'eulReul')} 부채로 넘겼습니다.`
    : !hasMortgage
      ? '보유 주택을 매도해 전세로 옮기고 현금으로 전환했습니다.'
      : netEquity > 0
        ? '보유 주택을 매도해 주택 대출을 정리하고 남은 금액을 현금으로 전환했습니다.'
        : '보유 주택을 매도해 주택 대출을 모두 정리하고 전세로 옮겼습니다.';
  const rippleLabel = isUnderwater
    ? `보유 주택 매도 뒤 남은 대출 차액 ${shortfallLabel} 정리`
    : !hasMortgage
      ? '보유 주택을 매도해 현금을 확보함'
      : netEquity > 0
        ? '보유 주택을 매도해 주택 대출을 정리하고 현금을 확보함'
        : '보유 주택을 매도해 주택 대출을 정리함';
  const zeroStats: LifeStats = { career: 0, literacy: 0, happiness: 0, health: 0 };

  const nextBase: LifeSimState = {
    ...state,
    housing: 'jeonse',
    homeValueMan: 0,
    mortgageDebtMan: 0,
    reverseMortgageActive: false,
    cashMan,
    otherDebtMan,
    flags,
  };
  const netWorthAfter = computeNetWorthMan(nextBase);
  const choiceNetWorthDeltaMan = cleanMan(netWorthAfter - netWorthBefore);

  const nextLedger = recordLedgerStep({
    prevLedger: state.ledger,
    age: state.age,
    year: state.year,
    eventCategory: 'market',
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    incomeDeltaMan: 0,
    livingCostDeltaMan: 0,
    statDeltas: zeroStats,
    rippleLabel,
  });

  const lastTransition = buildTurnTransitionSummary({
    fromAge: state.age,
    toAge: state.age,
    fromYear: state.year,
    toYear: state.year,
    yearsElapsed: 0,
    choiceLabel: '보유 주택 매도',
    outcomeText,
    netWorthDeltaMan: choiceNetWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    cashflowDeltaMan: 0,
    incomeDeltaMan: 0,
    livingCostDeltaMan: 0,
    statDeltas: zeroStats,
  });

  const entry: ChronicleEntry = {
    age: state.age,
    year: state.year,
    eventId: 'quick_sell_home',
    eventTitle: '주택 매도',
    choiceLabel: '보유 주택 매도',
    outcomeText,
    netWorthMan: netWorthAfter,
    netWorthDeltaMan: choiceNetWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    cashflowDeltaMan: 0,
    yearsElapsed: 0,
    isMilestone: false,
    rippleLabel,
    statDeltas: zeroStats,
  };

  const feedEntry: LifeFeedEntry = {
    id: `quick_sell_home_${state.age}_${state.chronicle.length + 1}`,
    age: state.age,
    year: state.year,
    kind: 'action',
    title: '주택 매도',
    text: outcomeText,
    netWorthDeltaMan: choiceNetWorthDeltaMan !== 0 ? choiceNetWorthDeltaMan : undefined,
    tone: isUnderwater ? 'negative' : 'neutral',
  };

  return withUpdatedSnapshots({
    ...nextBase,
    habitTraces: accumulateHabitFromHubAction(state.habitTraces, 'assets_sell_home'),
    lowestNetWorthMan: Math.min(state.lowestNetWorthMan, netWorthAfter),
    lastStatDeltas: zeroStats,
    lastFeedback: outcomeText,
    lastTransition,
    ledger: nextLedger,
    chronicle: [entry, ...state.chronicle],
    lifeFeed: prependLifeFeed(state.lifeFeed, [feedEntry]),
    netWorthHistory: syncCurrentAgeHistoryPoint(state.netWorthHistory, nextBase),
  });
}
