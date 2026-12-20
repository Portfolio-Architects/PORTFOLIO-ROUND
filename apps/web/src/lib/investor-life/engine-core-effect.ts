import { CAREER_LABELS, REGION_META } from './birth.js';
import { getRegionalHomePriceMan } from './market-timeline-core.js';
import { applyRelationshipDeltas, syncRelationshipsWithState } from './relationships.js';
import { getActiveTuningConfig } from './runtime-config.js';
import { deriveLifeStatusProfile } from './status-axes.js';
import type {
  EventChoiceEffect,
  LifeEventDefinition,
  LifeSimState,
  LifeStats,
  ScheduledArcEvent,
} from './types.js';
import {
  applyScaledStatDelta,
  clamp,
  cleanMan,
  normalizeAllocation,
} from './engine-core-helpers.js';
import {
  rebalanceBucketsToAllocation,
  withdrawFromFinancialAssets,
} from './engine-core-portfolio.js';

export function applyChoiceEffect(
  state: LifeSimState,
  effect: EventChoiceEffect,
  eventCategory: LifeEventDefinition['category'],
): {
  nextState: LifeSimState;
  statDeltas: LifeStats;
} {
  const buckets = {
    cashMan: state.cashMan,
    krStockMan: state.krStockMan,
    usStockMan: state.usStockMan,
    highRiskMan: state.highRiskMan,
  };
  let homeValueMan = state.homeValueMan;
  let mortgageDebtMan = state.mortgageDebtMan;
  let mortgageRatePct = state.mortgageRatePct;
  let otherDebtMan = state.otherDebtMan;
  let housing = effect.setHousing ?? state.housing;
  const currentRegion = effect.setRegion ?? state.currentRegion;
  let career = effect.setCareer ?? state.career;
  let careerTitle =
    effect.setCareerTitle ?? (effect.setCareer ? CAREER_LABELS[effect.setCareer] : state.careerTitle);
  let annualIncomeMan = state.annualIncomeMan;
  let annualLivingCostMan = state.annualLivingCostMan;
  let allocation = state.allocation;

  // Handle home sale first if upgrade event does sellHome + buyHome, or if switching housing away from owner
  const shouldSellExistingHome =
    effect.sellHome ||
    (effect.setHousing !== undefined && effect.setHousing !== 'owner' && !effect.buyHome);
  const soldExistingHome = Boolean(shouldSellExistingHome && homeValueMan > 0);
  if (soldExistingHome) {
    const netSale = cleanMan(homeValueMan * 0.97) - mortgageDebtMan;
    if (netSale >= 0) {
      buckets.cashMan = cleanMan(buckets.cashMan + netSale);
    } else {
      otherDebtMan = cleanMan(otherDebtMan + Math.abs(netSale));
    }
    homeValueMan = 0;
    mortgageDebtMan = 0;
    if (!effect.buyHome) {
      housing = effect.setHousing ?? 'jeonse';
    }
  }

  // Handle home purchase
  if (effect.buyHome) {
    const safePriceMult =
      typeof effect.buyHome.priceMultiplier === 'number' &&
      Number.isFinite(effect.buyHome.priceMultiplier) &&
      effect.buyHome.priceMultiplier > 0
        ? effect.buyHome.priceMultiplier
        : 1;
    const rawPriceMan = cleanMan(
      getRegionalHomePriceMan(currentRegion, state.year) * safePriceMult,
    );
    const targetLtv = clamp(effect.buyHome.ltvRatio ?? 0.55, 0, 0.8);
    const liquidBefore =
      buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan;
    // Non-yeonkkeul home purchases respect realistic Korean DSR (living essentials + existing debt)
    // instead of issuing unaffordable mortgages that trap conservative households in chronic deficits
    let priceMan = rawPriceMan;
    if (!effect.buyHome.isYeonkkeul && targetLtv > 0) {
      const regionalBaseLiving = cleanMan(
        annualLivingCostMan * REGION_META[currentRegion].livingCostMultiplier,
      );
      const affordableMortgageAnnual = Math.max(
        450,
        Math.min(
          annualIncomeMan * 0.42,
          (annualIncomeMan - regionalBaseLiving * 0.88) * 0.72,
        ) - cleanMan(otherDebtMan * 0.08),
      );
      const maxByDown = Math.max(12000, cleanMan(liquidBefore / 0.28));
      const maxByIncome =
        annualIncomeMan > 0
          ? Math.max(12000, cleanMan(liquidBefore + affordableMortgageAnnual / 0.068))
          : rawPriceMan;
      priceMan = Math.min(rawPriceMan, Math.max(12000, Math.min(maxByDown, maxByIncome)));
    }
    const reserveCash =
      targetLtv === 0 ? 0 : !effect.buyHome.isYeonkkeul && liquidBefore >= 1800 ? 350 : 0;
    const downPayment = Math.min(
      cleanMan(priceMan * (1 - targetLtv)),
      Math.max(0, liquidBefore - reserveCash),
    );
    const { remainingShortfall } = withdrawFromFinancialAssets(buckets, downPayment);
    const maxMortgageCap = effect.buyHome.isYeonkkeul
      ? cleanMan(priceMan * 0.82)
      : cleanMan(priceMan * 0.7);
    const rawMortgage = cleanMan(priceMan - downPayment + remainingShortfall);
    const actualMortgage = Math.min(rawMortgage, maxMortgageCap);
    const unfundedGap = Math.max(0, rawMortgage - actualMortgage);
    if (unfundedGap > 0) {
      otherDebtMan = cleanMan(otherDebtMan + unfundedGap);
    }
    homeValueMan = priceMan;
    mortgageDebtMan = actualMortgage;
    const creditAdjustPct = deriveLifeStatusProfile(state).mortgageRateAdjustPct;
    mortgageRatePct = Number(
      clamp(state.currentMarket.loanRatePct + creditAdjustPct, 1.5, 18.0).toFixed(2),
    );
    housing = 'owner';
  }

  // Genuine narrative cash inflows (severance, bonuses, inheritance, business exits) deposit first
  if (effect.windfallCashMan && effect.windfallCashMan > 0) {
    buckets.cashMan = cleanMan(buckets.cashMan + effect.windfallCashMan);
  }

  // Cash & Asset deltas with strict quantitative double-entry accounting:
  // - Zero unfunded equity minting (mandatory expenses/losses NEVER fund equity or debt repayment)
  // - Zero free debt erasure and zero excess cash destruction when repaying beyond actual debt
  // - Zero unintended otherDebtMan overflow for equity purchases (unleveraged or mixed-leveraged)
  // - Explicit negative equity deltas execute before cashDeltaMan < 0 so losses are never cannibalized
  const explicitCashInflow =
    effect.cashDeltaMan && effect.cashDeltaMan > 0 ? cleanMan(effect.cashDeltaMan) : 0;
  if (explicitCashInflow > 0) {
    buckets.cashMan = cleanMan(buckets.cashMan + explicitCashInflow);
  }

  const equityEntries: Array<
    ['krStockMan' | 'usStockMan' | 'highRiskMan', number | undefined]
  > = [
    ['krStockMan', effect.krStockDeltaMan],
    ['usStockMan', effect.usStockDeltaMan],
    ['highRiskMan', effect.highRiskDeltaMan],
  ];

  // Process negative equity deltas first so actual sold/lost equity is measured quantitatively
  let actualEquityOutflow = 0;
  for (const [bucketKey, rawDelta] of equityEntries) {
    if (rawDelta && rawDelta < 0) {
      const actualSold = Math.min(buckets[bucketKey], cleanMan(-rawDelta));
      buckets[bucketKey] = cleanMan(buckets[bucketKey] - actualSold);
      actualEquityOutflow = cleanMan(actualEquityOutflow + actualSold);
    }
  }

  // Equity proceeds that already landed in cashDeltaMan > 0 must not be double-counted as direct swap funding
  const directEquitySwapFunding = Math.max(0, cleanMan(actualEquityOutflow - explicitCashInflow));

  const totalPositiveEquityRequested = cleanMan(
    Math.max(0, effect.krStockDeltaMan ?? 0) +
      Math.max(0, effect.usStockDeltaMan ?? 0) +
      Math.max(0, effect.highRiskDeltaMan ?? 0),
  );
  const explicitDebtFunding =
    effect.debtDeltaMan && effect.debtDeltaMan > 0 ? cleanMan(effect.debtDeltaMan) : 0;
  const requestedDebtRepay =
    effect.debtDeltaMan && effect.debtDeltaMan < 0 ? cleanMan(-effect.debtDeltaMan) : 0;

  let actualDebtRepayCashOutflow = 0;
  let actualEquityCashOutflow = 0;
  if (effect.cashDeltaMan && effect.cashDeltaMan < 0) {
    const requestedOutflow = cleanMan(-effect.cashDeltaMan);

    // Separate cashDeltaMan < 0 into non-overlapping buckets:
    // (1) debt repayment cash, (2) adult equity purchase cash, (3) genuine mandatory expense/loss
    const debtRepayNeedingCash = Math.max(0, cleanMan(requestedDebtRepay - directEquitySwapFunding));
    const requestedDebtCashPortion = Math.min(requestedOutflow, debtRepayNeedingCash);
    const afterDebtRequest = cleanMan(requestedOutflow - requestedDebtCashPortion);

    const swapLeftForEquity = Math.max(0, cleanMan(directEquitySwapFunding - requestedDebtRepay));
    const equityNeedingCash =
      state.age >= 20
        ? Math.max(0, cleanMan(totalPositiveEquityRequested - explicitDebtFunding - swapLeftForEquity))
        : 0;
    const requestedEquityCashPortion = Math.min(afterDebtRequest, equityNeedingCash);

    const mandatoryExpenseOutflow = cleanMan(
      requestedOutflow - requestedDebtCashPortion - requestedEquityCashPortion,
    );

    // 1. Mandatory non-equity expenses/losses may overflow into otherDebtMan and NEVER fund equity/repay
    if (mandatoryExpenseOutflow > 0) {
      const { remainingShortfall } = withdrawFromFinancialAssets(buckets, mandatoryExpenseOutflow);
      if (remainingShortfall > 0) {
        otherDebtMan = cleanMan(otherDebtMan + remainingShortfall);
      }
    }

    // 2. Debt repayment cash is capped at both repayable debt and available liquid assets
    if (requestedDebtCashPortion > 0) {
      const repayableDebt = cleanMan(otherDebtMan + mortgageDebtMan);
      const debtCap = Math.max(
        0,
        cleanMan(repayableDebt - Math.min(repayableDebt, directEquitySwapFunding)),
      );
      const availableLiquid = cleanMan(
        buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan,
      );
      actualDebtRepayCashOutflow = Math.min(requestedDebtCashPortion, debtCap, availableLiquid);
      if (actualDebtRepayCashOutflow > 0) {
        withdrawFromFinancialAssets(buckets, actualDebtRepayCashOutflow);
      }
    }

    // 3. Equity purchase cash is strictly capped at available liquid assets (never creates otherDebtMan)
    if (requestedEquityCashPortion > 0) {
      const availableLiquid = cleanMan(
        buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan,
      );
      actualEquityCashOutflow = Math.min(requestedEquityCashPortion, availableLiquid);
      if (actualEquityCashOutflow > 0) {
        withdrawFromFinancialAssets(buckets, actualEquityCashOutflow);
      }
    }
  }

  // Debt delta (positive adds debt and provides explicit investment funding; negative repays strictly within funds)
  let remainingDirectSwap = directEquitySwapFunding;
  if (effect.debtDeltaMan) {
    if (effect.debtDeltaMan > 0) {
      otherDebtMan = cleanMan(otherDebtMan + explicitDebtFunding);
    } else {
      const totalDebtBefore = cleanMan(otherDebtMan + mortgageDebtMan);
      const cappedRepay = Math.min(totalDebtBefore, requestedDebtRepay);
      const fromSwap = Math.min(cappedRepay, remainingDirectSwap);
      remainingDirectSwap = cleanMan(remainingDirectSwap - fromSwap);
      const fromExplicitCash = Math.min(cleanMan(cappedRepay - fromSwap), actualDebtRepayCashOutflow);
      const remainingNeed = cleanMan(cappedRepay - fromSwap - fromExplicitCash);
      const fromCash = remainingNeed > 0 ? Math.min(buckets.cashMan, remainingNeed) : 0;
      if (fromCash > 0) {
        buckets.cashMan = cleanMan(buckets.cashMan - fromCash);
      }
      const actualRepay = cleanMan(fromSwap + fromExplicitCash + fromCash);
      let rem = actualRepay;
      const repayOther = Math.min(otherDebtMan, rem);
      otherDebtMan = cleanMan(otherDebtMan - repayOther);
      rem = cleanMan(rem - repayOther);
      if (rem > 0 && mortgageDebtMan > 0) {
        const repayMortgage = Math.min(mortgageDebtMan, rem);
        mortgageDebtMan = cleanMan(mortgageDebtMan - repayMortgage);
      }
    }
  }

  // Court-approved debt write-down / restructuring (legitimately reduces debt without cash outflow)
  if (effect.debtForgiveMan && effect.debtForgiveMan > 0) {
    let forgive = cleanMan(effect.debtForgiveMan);
    const forgiveOther = Math.min(otherDebtMan, forgive);
    otherDebtMan = cleanMan(otherDebtMan - forgiveOther);
    forgive = cleanMan(forgive - forgiveOther);
    if (forgive > 0 && mortgageDebtMan > 0) {
      const forgiveMort = Math.min(mortgageDebtMan, forgive);
      mortgageDebtMan = cleanMan(mortgageDebtMan - forgiveMort);
    }
  }

  // Remaining explicit funding budget for positive equity additions (strict quantitative cap)
  let remainingExplicitEquityFunding = cleanMan(
    actualEquityCashOutflow + remainingDirectSwap + explicitDebtFunding,
  );
  for (const [bucketKey, rawDelta] of equityEntries) {
    if (!rawDelta || rawDelta <= 0) continue;
    const requestedAdd = cleanMan(rawDelta);
    if (state.age < 20) {
      buckets[bucketKey] = cleanMan(buckets[bucketKey] + requestedAdd);
      continue;
    }
    const fundedDirectly = Math.min(requestedAdd, remainingExplicitEquityFunding);
    remainingExplicitEquityFunding = cleanMan(remainingExplicitEquityFunding - fundedDirectly);
    const extraNeeded = cleanMan(requestedAdd - fundedDirectly);
    const fromCash = extraNeeded > 0 ? Math.min(buckets.cashMan, extraNeeded) : 0;
    if (fromCash > 0) {
      buckets.cashMan = cleanMan(buckets.cashMan - fromCash);
    }
    const totalAdded = cleanMan(fundedDirectly + fromCash);
    if (totalAdded > 0) {
      buckets[bucketKey] = cleanMan(buckets[bucketKey] + totalAdded);
    }
  }

  // Income & Living cost adjustments (progressive tax/diminishing-return damping above thresholdMan)
  if (effect.incomeDeltaMan) {
    let delta = effect.incomeDeltaMan;
    if (delta > 0 && annualIncomeMan > 0) {
      const damping = getActiveTuningConfig().incomeDamping;
      if (annualIncomeMan >= damping.thresholdMan) {
        delta = cleanMan(delta * damping.ratio);
      } else if (annualIncomeMan + delta > damping.thresholdMan) {
        const under = damping.thresholdMan - annualIncomeMan;
        const over = delta - under;
        delta = cleanMan(under + over * damping.ratio);
      }
    }
    annualIncomeMan = clamp(cleanMan(annualIncomeMan + delta), 0, 16500);
  }
  if (
    effect.incomeMultiplier !== undefined &&
    Number.isFinite(effect.incomeMultiplier) &&
    effect.incomeMultiplier >= 0
  ) {
    const damping = getActiveTuningConfig().incomeDamping;
    if (effect.incomeMultiplier > 1 && annualIncomeMan > 0) {
      const rawNext = cleanMan(annualIncomeMan * effect.incomeMultiplier);
      if (annualIncomeMan >= damping.thresholdMan) {
        const gain = rawNext - annualIncomeMan;
        annualIncomeMan = clamp(cleanMan(annualIncomeMan + gain * damping.ratio), 0, 16500);
      } else if (rawNext > damping.thresholdMan) {
        const over = rawNext - damping.thresholdMan;
        annualIncomeMan = clamp(
          cleanMan(damping.thresholdMan + over * damping.ratio),
          0,
          16500,
        );
      } else {
        annualIncomeMan = clamp(rawNext, 0, 16500);
      }
    } else {
      annualIncomeMan = clamp(cleanMan(annualIncomeMan * effect.incomeMultiplier), 0, 16500);
    }
  }
  if (effect.livingCostDeltaMan) {
    annualLivingCostMan = clamp(cleanMan(annualLivingCostMan + effect.livingCostDeltaMan), 1680, 12000);
  }

  // Allocation update (for adults, immediately rebalances existing liquid buckets into the chosen target)
  if (effect.setAllocation) {
    allocation = normalizeAllocation(effect.setAllocation, allocation);
    if (state.age >= 20) {
      rebalanceBucketsToAllocation(buckets, allocation);
    }
  }

  // Stats deltas (with diminishing returns above 60)
  const prevStats = state.stats;
  const nextStats: LifeStats = {
    career: applyScaledStatDelta(prevStats.career, effect.statsDelta?.career),
    literacy: applyScaledStatDelta(prevStats.literacy, effect.statsDelta?.literacy),
    happiness: applyScaledStatDelta(prevStats.happiness, effect.statsDelta?.happiness),
    health: applyScaledStatDelta(prevStats.health, effect.statsDelta?.health),
  };
  const statDeltas: LifeStats = {
    career: nextStats.career - prevStats.career,
    literacy: nextStats.literacy - prevStats.literacy,
    happiness: nextStats.happiness - prevStats.happiness,
    health: nextStats.health - prevStats.health,
  };

  // Flags & Habits
  const flagSet = new Set(state.flags);
  if (effect.addFlags) {
    for (const f of effect.addFlags) flagSet.add(f);
  }
  if (effect.removeFlags) {
    for (const f of effect.removeFlags) flagSet.delete(f);
  }

  const childhoodHabits = effect.addChildhoodHabit
    ? [...state.childhoodHabits, effect.addChildhoodHabit]
    : state.childhoodHabits;

  let activeArcIds = state.activeArcIds;
  if (effect.startArcId && !activeArcIds.includes(effect.startArcId)) {
    activeArcIds = [...activeArcIds, effect.startArcId];
  }
  let scheduledEvents = state.scheduledEvents;
  if (effect.scheduleEvent) {
    const rawDelay = effect.scheduleEvent.delayYears;
    const safeDelay = Number.isFinite(rawDelay) ? Math.max(1, Math.floor(rawDelay)) : 1;
    const rawWindow = effect.scheduleEvent.windowYears;
    const safeWindow =
      typeof rawWindow === 'number' && Number.isFinite(rawWindow) ? Math.max(1, Math.floor(rawWindow)) : 3;
    const nextTargetAge = state.age + safeDelay;
    const nextMaxAge = nextTargetAge + safeWindow;
    const nextEntry: ScheduledArcEvent = {
      eventId: effect.scheduleEvent.eventId,
      arcId: effect.scheduleEvent.arcId,
      targetAge: nextTargetAge,
      maxAge: nextMaxAge,
    };
    scheduledEvents = [
      ...scheduledEvents.filter((s) => s.eventId !== nextEntry.eventId),
      nextEntry,
    ];
  }

  // Senior pension, reverse mortgage, far-future bio augmentation & adaptive investment depth
  const annualPensionMan = Math.max(
    0,
    cleanMan(state.annualPensionMan + (effect.pensionDeltaMan ?? 0)),
  );
  const bioAugmentLevel = clamp(
    state.bioAugmentLevel + (effect.bioAugmentDelta ?? 0),
    0,
    3,
  );
  const bioMaintenanceCostMan = Math.max(
    0,
    cleanMan(state.bioMaintenanceCostMan + (effect.bioMaintenanceDeltaMan ?? 0)),
  );
  const reverseMortgageActive =
    housing === 'owner' &&
    homeValueMan > 0 &&
    ((!soldExistingHome && state.reverseMortgageActive) || Boolean(effect.enableReverseMortgage));

  let investDepthDelta = effect.investDepthDelta;
  if (investDepthDelta === undefined) {
    if (state.age < 10) {
      investDepthDelta = 0;
    } else if (
      (effect.krStockDeltaMan ?? 0) > 0 ||
      (effect.usStockDeltaMan ?? 0) > 0 ||
      (effect.highRiskDeltaMan ?? 0) > 0 ||
      effect.setCareer === 'fulltime_trader'
    ) {
      investDepthDelta = 5;
    } else if (
      eventCategory === 'market' &&
      ((effect.statsDelta?.literacy ?? 0) >= 3 ||
        (effect.setAllocation &&
          (effect.setAllocation.krStockPct ?? 0) +
            (effect.setAllocation.usStockPct ?? 0) +
            (effect.setAllocation.highRiskPct ?? 0) >=
            55))
    ) {
      investDepthDelta = 4;
    } else if ((effect.statsDelta?.literacy ?? 0) >= 5) {
      investDepthDelta = 3;
    } else if (eventCategory === 'life' && (effect.statsDelta?.happiness ?? 0) >= 4) {
      investDepthDelta = -1;
    } else {
      investDepthDelta = 0;
    }
  }
  const investDepth = clamp(cleanMan(state.investDepth + investDepthDelta), 0, 100);

  // Age 7 student transition & Age 25 adult first-job safety fallback
  if (state.age >= 7 && career === 'infant') {
    career = 'student';
    careerTitle = CAREER_LABELS.student;
  }
  if (state.age >= 25 && (career === 'student' || career === 'infant')) {
    career = 'sme_office';
    careerTitle = CAREER_LABELS.sme_office;
    annualIncomeMan = Math.max(annualIncomeMan, cleanMan(3300 + nextStats.career * 14));
  }

  const nextFlagsList = [...flagSet];
  const updatedRelationships = syncRelationshipsWithState({
    relationships: applyRelationshipDeltas(
      state.relationships ?? [],
      effect.relationshipDeltas,
      state.age,
      nextFlagsList,
    ),
    age: state.age,
    career,
    flags: nextFlagsList,
  });

  return {
    nextState: {
      ...state,
      ...buckets,
      homeValueMan,
      mortgageDebtMan,
      mortgageRatePct,
      otherDebtMan,
      housing,
      currentRegion,
      career,
      careerTitle,
      annualIncomeMan,
      annualLivingCostMan,
      annualPensionMan,
      bioAugmentLevel,
      bioMaintenanceCostMan,
      reverseMortgageActive,
      investDepth,
      allocation,
      stats: nextStats,
      lastStatDeltas: statDeltas,
      flags: nextFlagsList,
      relationships: updatedRelationships,
      scheduledEvents,
      activeArcIds,
      scamsDodged:
        state.scamsDodged +
        (typeof effect.incrementScamsDodged === 'number' &&
        Number.isFinite(effect.incrementScamsDodged) &&
        effect.incrementScamsDodged > 0
          ? Math.floor(effect.incrementScamsDodged)
          : 0),
      childhoodHabits,
    },
    statDeltas,
  };
}
