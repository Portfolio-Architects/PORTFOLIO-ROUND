import { BIRTH_TIER_META, CAREER_LABELS, REGION_META } from './birth.js';
import { resolveMarketYear } from './market-timeline-core.js';
import { checkAnnualMortality, MAX_LIFESPAN_AGE } from './mortality.js';
import { settleRelationshipsOneYear, syncRelationshipsWithState } from './relationships.js';
import { deriveLifeStatusProfile } from './status-axes.js';
import type {
  LifeEndReason,
  LifeEventDefinition,
  LifeFeedEntry,
  LifeSimState,
  YearlyMarketData,
} from './types.js';
import {
  applyAppearanceAndSnapshots,
  applySeniorPensionInitialization,
  BANKRUPTCY_NET_WORTH_MAN,
  clamp,
  clampStat,
  cleanMan,
  computeNetWorthMan,
  computeSameTierBaselineMan,
} from './engine-core-helpers.js';
import {
  depositAlignedWithAllocation,
  withdrawAlignedWithAllocation,
} from './engine-core-portfolio.js';
import {
  findUnseenMortalityCrisis,
  hasAnyUnseenMortalityCrisis,
  hasCriticalUnseenEventAt,
  hasDueScheduledEventAt,
} from './engine-core-selection.js';

/**
 * Settles exactly one calendar year of real market returns, income/pension/living costs,
 * housing/debt amortization, aging drift, and 1-time bankruptcy cliff / real bankruptcy trigger.
 */
export function settleOneCalendarYear(
  curState: LifeSimState,
  market: YearlyMarketData,
): {
  nextState: LifeSimState;
  marketCompoundDeltaMan: number;
  netWorthMan: number;
  financialAssetsMan: number;
  homeEquityMan: number;
  triggeredBankruptcy: boolean;
} {
  const buckets = {
    cashMan: curState.cashMan,
    krStockMan: curState.krStockMan,
    usStockMan: curState.usStockMan,
    highRiskMan: curState.highRiskMan,
  };
  let homeValueMan = curState.homeValueMan;
  let mortgageDebtMan = curState.mortgageDebtMan;
  let otherDebtMan = curState.otherDebtMan;
  let annualIncomeMan = curState.annualIncomeMan;
  let annualPensionMan = curState.annualPensionMan;
  let bioMaintenanceCostMan = curState.bioMaintenanceCostMan;
  let mortgageRatePct = curState.mortgageRatePct;
  let career = curState.career;
  let careerTitle = curState.careerTitle;
  const nextStats = { ...curState.stats };
  let homeOwnedYears = curState.homeOwnedYears;
  const nextFlags = [...curState.flags];
  let pendingBankruptcyRehab = curState.pendingBankruptcyRehab;

  // Age 19 -> 20 adult transition: realistic parental support or student tuition debt (fires once)
  if (curState.age === 19 && !nextFlags.includes('age19_settled')) {
    nextFlags.push('age19_settled');
    const support = BIRTH_TIER_META[curState.profile.birthTier].age20SupportMan;
    if (support > 0) {
      const gifted = Math.round(support * 0.9);
      const giftKr = cleanMan(gifted * 0.2);
      const giftUs = cleanMan(gifted * 0.25);
      const giftCash = Math.max(0, gifted - giftKr - giftUs);
      buckets.cashMan = cleanMan(buckets.cashMan + giftCash);
      buckets.krStockMan = cleanMan(buckets.krStockMan + giftKr);
      buckets.usStockMan = cleanMan(buckets.usStockMan + giftUs);
    }
    const isVocational = nextFlags.includes('vocational_early_start');
    const avoidedLoan = nextFlags.includes('avoided_student_loan');
    const alreadyTookLoan = nextFlags.includes('student_loan');
    const workedSelfSupport = nextFlags.includes('teen_part_time');
    if (!isVocational && !avoidedLoan && curState.profile.birthTier === 'lower') {
      const addDebt = alreadyTookLoan ? 350 : workedSelfSupport ? 750 : 1200;
      otherDebtMan = cleanMan(otherDebtMan + addDebt);
      if (!nextFlags.includes('student_loan')) nextFlags.push('student_loan');
    } else if (!isVocational && !avoidedLoan && curState.profile.birthTier === 'bottom10') {
      const addDebt = alreadyTookLoan ? 750 : workedSelfSupport ? 1150 : 1750;
      otherDebtMan = cleanMan(otherDebtMan + addDebt);
      if (!nextFlags.includes('student_loan')) nextFlags.push('student_loan');
    }
  }

  // Age 60 pension initialization: guarantees base national pension is never cancelled by small
  // pre-60 personal pension add-ons, and always credits the pension_disciplined habit bonus once.
  const pensionInit = applySeniorPensionInitialization({
    age: curState.age,
    year: market.year,
    career,
    birthTier: curState.profile.birthTier,
    annualPensionMan,
    flags: nextFlags,
  });
  annualPensionMan = pensionInit.annualPensionMan;
  nextFlags.length = 0;
  nextFlags.push(...pensionInit.flags);

  // True real purchasing-power market return rates (subtracting inflation & realistic retail fee/tax friction)
  const effectiveInflation = clamp(market.inflationPct, 0.5, 13.5);
  const cashRealPct = clamp(market.depositRatePct * 0.846 - effectiveInflation, -3.8, 3.8);
  const krRealPct = clamp(market.kospiPct - effectiveInflation - 0.95, -55, 58);
  const usRealPct = clamp(market.usStockKrwPct - effectiveInflation - 1.3, -45, 48);
  const highRiskRealPct = clamp(market.highRiskPct - effectiveInflation - 2.0, -75, 85);
  const regionHousingTilt =
    curState.currentRegion === 'seoul_gangnam'
      ? 0.7
      : curState.currentRegion === 'seoul_other'
        ? 0.4
        : curState.currentRegion === 'rural_town'
          ? -0.5
          : 0;
  const housingRealPct = clamp(
    market.housingPct - effectiveInflation * 0.84 + regionHousingTilt - 0.25,
    -15,
    14,
  );

  // Gently drift working-age liquid holdings 45% toward target allocation each calendar year
  // (preserves senior cash buffers while letting 3-card Hub allocation shifts compound visibly)
  if (curState.age >= 20 && curState.age < 60) {
    const totalLiquid =
      buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan;
    if (totalLiquid >= 500) {
      const drift = 0.45;
      const targetKr = cleanMan((totalLiquid * curState.allocation.krStockPct) / 100);
      const targetUs = cleanMan((totalLiquid * curState.allocation.usStockPct) / 100);
      const targetHr = cleanMan((totalLiquid * curState.allocation.highRiskPct) / 100);
      const nextKr = Math.max(0, cleanMan(buckets.krStockMan + (targetKr - buckets.krStockMan) * drift));
      const nextUs = Math.max(0, cleanMan(buckets.usStockMan + (targetUs - buckets.usStockMan) * drift));
      const nextHr = Math.max(0, cleanMan(buckets.highRiskMan + (targetHr - buckets.highRiskMan) * drift));
      const nonCash = nextKr + nextUs + nextHr;
      if (nonCash <= totalLiquid) {
        buckets.krStockMan = nextKr;
        buckets.usStockMan = nextUs;
        buckets.highRiskMan = nextHr;
        buckets.cashMan = cleanMan(totalLiquid - nonCash);
      }
    }
  }

  const assetsBeforeReturns =
    buckets.cashMan +
    buckets.krStockMan +
    buckets.usStockMan +
    buckets.highRiskMan +
    homeValueMan;

  buckets.cashMan = Math.max(0, cleanMan(buckets.cashMan * (1 + cashRealPct / 100)));
  buckets.krStockMan = Math.max(0, cleanMan(buckets.krStockMan * (1 + krRealPct / 100)));
  buckets.usStockMan = Math.max(0, cleanMan(buckets.usStockMan * (1 + usRealPct / 100)));
  buckets.highRiskMan = Math.max(0, cleanMan(buckets.highRiskMan * (1 + highRiskRealPct / 100)));

  const creditAdjustPct = deriveLifeStatusProfile(curState).mortgageRateAdjustPct;

  if (curState.housing === 'owner' && homeValueMan > 0) {
    homeValueMan = Math.max(5000, cleanMan(homeValueMan * (1 + housingRealPct / 100)));
    homeOwnedYears += 1;
    const targetLoanRatePct = clamp(market.loanRatePct + creditAdjustPct, 1.5, 18.0);
    mortgageRatePct = Number((mortgageRatePct * 0.55 + targetLoanRatePct * 0.45).toFixed(2));
  }

  const assetsAfterReturns =
    buckets.cashMan +
    buckets.krStockMan +
    buckets.usStockMan +
    buckets.highRiskMan +
    homeValueMan;
  const marketCompoundDeltaMan = cleanMan(assetsAfterReturns - assetsBeforeReturns);

  if (curState.age < 10) {
    // Early childhood (0..9): tiny piggy-bank / family gift growth
    const earlyGift =
      curState.profile.birthTier === 'top5'
        ? 14
        : curState.profile.birthTier === 'upper'
          ? 8
          : curState.profile.birthTier === 'middle'
            ? 4
            : 2;
    buckets.cashMan = cleanMan(buckets.cashMan + earlyGift);
  } else if (curState.age < 20) {
    // Youth (10..19): small yearly pocket money accumulation
    const pocketSave =
      curState.profile.birthTier === 'top5'
        ? 45
        : curState.profile.birthTier === 'upper'
          ? 28
          : curState.profile.birthTier === 'middle'
            ? 15
            : 8;
    buckets.cashMan = cleanMan(buckets.cashMan + pocketSave);
  } else if (curState.age < 60) {
    // Adult cashflow settlement (20..59)
    const regionMeta = REGION_META[curState.currentRegion];

    if (
      annualIncomeMan > 0 &&
      career !== 'student' &&
      career !== 'infant' &&
      career !== 'fulltime_trader' &&
      career !== 'retired'
    ) {
      const careerBoost = (nextStats.career - 52) * 0.00018;
      const ageGrowth =
        curState.age < 41 ? 0.0045 + careerBoost : curState.age < 50 ? -0.002 : -0.027;
      annualIncomeMan = clamp(cleanMan(annualIncomeMan * (1 + ageGrowth)), 1800, 17000);
    }

    let housingCost = 0;
    let mortgagePrincipalPay = 0;
    const isSingleHousehold =
      !nextFlags.includes('married') && !nextFlags.includes('has_child');

    if (curState.housing === 'monthly_rent') {
      housingCost =
        career === 'student'
          ? cleanMan(regionMeta.rentAnnualMan * 0.36)
          : isSingleHousehold
            ? cleanMan(regionMeta.rentAnnualMan * 0.78)
            : regionMeta.rentAnnualMan;
    } else if (curState.housing === 'jeonse') {
      housingCost = cleanMan(
        regionMeta.jeonseDepositMan *
          (Math.max(2.0, market.loanRatePct) / 100) *
          (career === 'student' ? 0.3 : isSingleHousehold ? 0.33 : 0.45),
      );
    } else if (curState.housing === 'owner') {
      const realMortgageRatePct = clamp(mortgageRatePct - effectiveInflation * 0.55, 1.5, 6.8);
      const interest = cleanMan(mortgageDebtMan * (realMortgageRatePct / 100));
      mortgagePrincipalPay =
        mortgageDebtMan > 0
          ? Math.min(mortgageDebtMan, Math.max(400, cleanMan(mortgageDebtMan * 0.034)))
          : 0;
      const upkeepTax = cleanMan(homeValueMan * 0.0075);
      housingCost = interest + mortgagePrincipalPay + upkeepTax;
    }

    const realOtherRatePct =
      career === 'student' && curState.age < 24 && otherDebtMan <= 3500
        ? clamp(market.loanRatePct * 0.4 - effectiveInflation * 0.5, 0.5, 2.5)
        : clamp(market.loanRatePct + 1.5 + creditAdjustPct - effectiveInflation * 0.5, 2.5, 11.5);
    const otherInterest = cleanMan(otherDebtMan * (realOtherRatePct / 100));

    const regionalBaseLiving = cleanMan(
      curState.annualLivingCostMan * regionMeta.livingCostMultiplier,
    );
    const effectiveBaseLiving =
      career === 'student'
        ? cleanMan(regionalBaseLiving * (curState.housing === 'parents' ? 0.22 : 0.28))
        : curState.housing === 'parents'
          ? cleanMan(regionalBaseLiving * 0.85)
          : isSingleHousehold &&
              (curState.housing === 'monthly_rent' || curState.housing === 'jeonse')
            ? cleanMan(regionalBaseLiving * 0.86)
            : regionalBaseLiving;

    const preSupportMargin = Math.max(
      0,
      annualIncomeMan - effectiveBaseLiving - housingCost - otherInterest,
    );
    const familySupportOutflow =
      curState.age >= 24 && career !== 'student' && career !== 'retired' && preSupportMargin > 0
        ? curState.profile.birthTier === 'bottom10'
          ? Math.min(preSupportMargin, cleanMan(Math.max(400, annualIncomeMan * 0.19)))
          : curState.profile.birthTier === 'lower'
            ? Math.min(preSupportMargin, cleanMan(Math.max(240, annualIncomeMan * 0.145)))
            : 0
        : 0;

    const netDiscretionary = Math.max(
      0,
      annualIncomeMan - effectiveBaseLiving - housingCost - otherInterest - familySupportOutflow,
    );
    const incomeLifestyleAdd = cleanMan(netDiscretionary * 0.735);
    const livingBase = effectiveBaseLiving + incomeLifestyleAdd;

    const totalOutflow = livingBase + familySupportOutflow + housingCost + otherInterest;
    const annualSurplus = annualIncomeMan - totalOutflow;

    if (mortgagePrincipalPay > 0) {
      mortgageDebtMan = Math.max(0, cleanMan(mortgageDebtMan - mortgagePrincipalPay));
    }

    if (annualSurplus >= 0) {
      let investable = annualSurplus;
      if (otherDebtMan > 0 && investable > 0) {
        const payOther = Math.min(otherDebtMan, cleanMan(investable * 0.5));
        otherDebtMan = cleanMan(otherDebtMan - payOther);
        investable = cleanMan(investable - payOther);
      }
      if (mortgageDebtMan > 0 && investable > 0) {
        const prepayShare = curState.age >= 44 ? 0.45 : 0.2;
        const payMort = Math.min(mortgageDebtMan, cleanMan(investable * prepayShare));
        mortgageDebtMan = cleanMan(mortgageDebtMan - payMort);
        investable = cleanMan(investable - payMort);
      }
      if (investable > 0) {
        depositAlignedWithAllocation(buckets, investable, curState.allocation);
      }
    } else {
      const { remainingShortfall } = withdrawAlignedWithAllocation(
        buckets,
        -annualSurplus,
        curState.allocation,
      );
      if (remainingShortfall > 0) {
        otherDebtMan = cleanMan(otherDebtMan + remainingShortfall);
      }
    }

    if (curState.age >= 36 && curState.age % 3 === 0 && nextStats.health > 32) {
      nextStats.health = clampStat(nextStats.health - 1);
    }
    if (
      curState.currentRegion === 'metro_suburb' &&
      curState.age % 2 === 0 &&
      career !== 'student' &&
      career !== 'fulltime_trader' &&
      career !== 'retired'
    ) {
      nextStats.health = clampStat(nextStats.health - 1);
    }
  } else {
    // Senior & Far-Future Longevity cashflow settlement (60..132)
    const regionMeta = REGION_META[curState.currentRegion];
    const autoRetireAge = curState.bioAugmentLevel >= 1 ? 85 : 72;
    if (career !== 'retired' && curState.age >= autoRetireAge) {
      career = 'retired';
      careerTitle = CAREER_LABELS.retired;
      annualIncomeMan = 0;
    } else if (career !== 'retired' && annualIncomeMan > 0) {
      annualIncomeMan = Math.max(1200, cleanMan(annualIncomeMan * 0.95));
    }

    const activeWage = career === 'retired' ? 0 : annualIncomeMan;
    const currentFinancialMan =
      buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan;
    // Korea Basic Pension (기초연금, 2014+) & prior senior welfare allowance (1998+) for low-asset retirees
    const basicPensionAdd =
      curState.age >= 65 &&
      market.year >= 2014 &&
      activeWage === 0 &&
      annualPensionMan < 1200 &&
      currentFinancialMan < 12000
        ? 380
        : curState.age >= 65 &&
            market.year >= 1998 &&
            activeWage === 0 &&
            annualPensionMan < 900 &&
            currentFinancialMan < 6000
          ? 240
          : 0;
    const maxReverseMortgageDebt = cleanMan(homeValueMan * 0.85);
    const reverseMortgageHeadroom = Math.max(0, maxReverseMortgageDebt - mortgageDebtMan);
    const reverseMortgagePayout =
      curState.reverseMortgageActive && reverseMortgageHeadroom > 0
        ? Math.min(reverseMortgageHeadroom, cleanMan(homeValueMan * 0.028))
        : 0;
    if (reverseMortgagePayout > 0) {
      mortgageDebtMan = cleanMan(mortgageDebtMan + reverseMortgagePayout);
    }
    // Korean statutory reverse mortgage (주택연금) is non-recourse: debt cannot exceed home value after a crash
    if (curState.reverseMortgageActive && mortgageDebtMan > homeValueMan) {
      mortgageDebtMan = homeValueMan;
    }

    const totalSeniorInflow =
      annualPensionMan + basicPensionAdd + activeWage + reverseMortgagePayout;

    let housingCost = 0;
    let mortgagePrincipalPay = 0;
    if (curState.housing === 'monthly_rent') {
      housingCost = cleanMan(regionMeta.rentAnnualMan * 0.72);
    } else if (curState.housing === 'jeonse') {
      housingCost = cleanMan(
        regionMeta.jeonseDepositMan * (Math.max(2.0, market.loanRatePct) / 100) * 0.32,
      );
    } else if (curState.housing === 'owner') {
      const upkeepTax = cleanMan(homeValueMan * 0.0075);
      if (curState.reverseMortgageActive) {
        housingCost = upkeepTax;
      } else {
        const realMortgageRatePct = clamp(mortgageRatePct - effectiveInflation * 0.55, 1.5, 6.8);
        const interest = cleanMan(mortgageDebtMan * (realMortgageRatePct / 100));
        mortgagePrincipalPay =
          mortgageDebtMan > 0
            ? Math.min(mortgageDebtMan, Math.max(300, cleanMan(mortgageDebtMan * 0.04)))
            : 0;
        housingCost = interest + mortgagePrincipalPay + upkeepTax;
      }
    }

    // Retirees holding high-interest unsecured debt alongside idle excess cash above a 1,500만 emergency buffer
    // retire expensive otherDebtMan before paying another year of deadweight interest.
    if (otherDebtMan > 0 && buckets.cashMan > 1500) {
      const idleDebtPay = Math.min(otherDebtMan, cleanMan(buckets.cashMan - 1500));
      buckets.cashMan = cleanMan(buckets.cashMan - idleDebtPay);
      otherDebtMan = cleanMan(otherDebtMan - idleDebtPay);
    }

    const realOtherRatePct = clamp(market.loanRatePct + 1.2 - effectiveInflation * 0.5, 2.5, 9.5);
    const otherInterest = cleanMan(otherDebtMan * (realOtherRatePct / 100));

    // Bio-augmentation maintenance cost escalates gently in extreme old age (95+)
    if (curState.bioAugmentLevel >= 1 && curState.age >= 95 && bioMaintenanceCostMan > 0) {
      bioMaintenanceCostMan = Math.min(18000, cleanMan(bioMaintenanceCostMan * 1.04));
    }

    const rawMedicalCareAdd =
      curState.age >= 80
        ? nextStats.health < 45
          ? 340
          : 150
        : nextStats.health < 40
          ? 200
          : 60;
    // Health insurance out-of-pocket cap (본인부담상한제) protects low-asset retirees from runaway medical bills
    const medicalCareAdd =
      currentFinancialMan < 3000 && activeWage === 0
        ? Math.min(rawMedicalCareAdd, 120)
        : rawMedicalCareAdd;
    const ageLivingFactor =
      curState.age >= 85 ? 0.66 : curState.age >= 75 ? 0.75 : 0.84;
    const liquidityTightenFactor =
      currentFinancialMan < 2500
        ? 0.72
        : currentFinancialMan < 6000
          ? 0.86
          : 1.0;
    const baseSeniorLiving = cleanMan(
      curState.annualLivingCostMan *
        regionMeta.livingCostMultiplier *
        ageLivingFactor *
        liquidityTightenFactor,
    );
    const seniorWealthLifestyleAdd =
      currentFinancialMan > 10000
        ? cleanMan(Math.min(14000, (currentFinancialMan - 10000) * 0.042))
        : 0;
    const totalOutflow =
      baseSeniorLiving +
      seniorWealthLifestyleAdd +
      medicalCareAdd +
      housingCost +
      otherInterest +
      bioMaintenanceCostMan;
    const seniorSurplus = totalSeniorInflow - totalOutflow;

    const unpaidIdx = nextFlags.indexOf('bio_maintenance_unpaid');
    const canClearUnpaidBio = curState.bioAugmentLevel === 0 || bioMaintenanceCostMan > 180;
    if (seniorSurplus >= 0) {
      if (mortgagePrincipalPay > 0) {
        mortgageDebtMan = Math.max(0, cleanMan(mortgageDebtMan - mortgagePrincipalPay));
      }
      if (unpaidIdx !== -1 && canClearUnpaidBio) nextFlags.splice(unpaidIdx, 1);
      if (curState.bioAugmentLevel >= 1 && bioMaintenanceCostMan === 0 && unpaidIdx === -1) {
        nextFlags.push('bio_maintenance_unpaid');
      }
      let investable = seniorSurplus;
      if (otherDebtMan > 0 && investable > 0) {
        const payOther = Math.min(otherDebtMan, cleanMan(investable * 0.6));
        otherDebtMan = cleanMan(otherDebtMan - payOther);
        investable = cleanMan(investable - payOther);
      }
      if (investable > 0) {
        depositAlignedWithAllocation(buckets, investable, curState.allocation);
      }
    } else {
      let { remainingShortfall } = withdrawAlignedWithAllocation(
        buckets,
        -seniorSurplus,
        curState.allocation,
      );
      // Only reduce mortgageDebtMan by the portion of mortgagePrincipalPay actually funded by income or liquid assets
      // (prevents underwater/cash-zero seniors from receiving free mortgage principal forgiveness).
      if (mortgagePrincipalPay > 0) {
        const paidPrincipal = Math.max(0, cleanMan(mortgagePrincipalPay - remainingShortfall));
        const unpaidPrincipal = cleanMan(mortgagePrincipalPay - paidPrincipal);
        if (paidPrincipal > 0) {
          mortgageDebtMan = Math.max(0, cleanMan(mortgageDebtMan - paidPrincipal));
        }
        if (unpaidPrincipal > 0) {
          remainingShortfall = Math.max(0, cleanMan(remainingShortfall - unpaidPrincipal));
        }
      }
      // Senior homeowners tap home equity up to 85% LTV (reverse mortgage / downsizing) so price dips don't create negative equity
      const maxTapDebt = cleanMan(homeValueMan * 0.85);
      if (remainingShortfall > 0 && curState.housing === 'owner' && maxTapDebt > mortgageDebtMan) {
        const equityTap = Math.min(remainingShortfall, cleanMan(maxTapDebt - mortgageDebtMan));
        mortgageDebtMan = cleanMan(mortgageDebtMan + equityTap);
        remainingShortfall = cleanMan(remainingShortfall - equityTap);
      }
      if (remainingShortfall > 0) {
        // Retirees with depleted assets are cushioned by basic pension, health-insurance cap, and public care
        // rather than receiving unrealistic multi-thousand-man unsecured bank loans at ages 80-100.
        if (bioMaintenanceCostMan > 0) {
          if (unpaidIdx === -1) {
            nextFlags.push('bio_maintenance_unpaid');
            bioMaintenanceCostMan = Math.min(bioMaintenanceCostMan, 180);
          } else {
            bioMaintenanceCostMan = 0;
          }
        } else if (curState.bioAugmentLevel >= 1 && unpaidIdx === -1) {
          nextFlags.push('bio_maintenance_unpaid');
        }
      } else if (unpaidIdx !== -1 && canClearUnpaidBio) {
        nextFlags.splice(unpaidIdx, 1);
      } else if (curState.bioAugmentLevel >= 1 && bioMaintenanceCostMan === 0 && unpaidIdx === -1) {
        nextFlags.push('bio_maintenance_unpaid');
      }
    }

    // Gentle biological aging health drift (softened by far-future bio augmentation)
    if (curState.age >= 100) {
      const drop = curState.bioAugmentLevel >= 2 ? 1 : 2;
      nextStats.health = Math.max(5, clampStat(nextStats.health - drop));
    } else if (curState.age >= 80 && curState.age % 2 === 0) {
      const drop = curState.bioAugmentLevel >= 1 ? 1 : 2;
      nextStats.health = Math.max(8, clampStat(nextStats.health - drop));
    } else if (
      curState.age >= 60 &&
      curState.age % (curState.bioAugmentLevel >= 1 ? 3 : 2) === 0
    ) {
      nextStats.health = Math.max(12, clampStat(nextStats.health - 1));
    }
  }

  const nextAge = curState.age + 1;
  const nextYear = curState.profile.birthYear + nextAge;
  if (nextAge >= 7 && career === 'infant') {
    career = 'student';
    careerTitle = CAREER_LABELS.student;
  }

  const netWorthMan = computeNetWorthMan({
    ...buckets,
    homeValueMan,
    mortgageDebtMan,
    otherDebtMan,
  });
  const financialAssetsMan = cleanMan(
    buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan,
  );
  const homeEquityMan = cleanMan(homeValueMan - mortgageDebtMan);

  // One-time cliff survival chance at <= -5,000만; falling back below threshold triggers real bankruptcy game-over
  const alreadyUsedCliff = curState.seenEventIds.includes('crisis_bankruptcy_rehab');
  let triggeredBankruptcy = false;
  if (curState.age >= 20 && netWorthMan <= BANKRUPTCY_NET_WORTH_MAN) {
    if (!alreadyUsedCliff) {
      pendingBankruptcyRehab = true;
    } else {
      triggeredBankruptcy = true;
      pendingBankruptcyRehab = false;
      if (!nextFlags.includes('bankrupted')) {
        nextFlags.push('bankrupted');
      }
    }
  }

  const isCrashYear =
    market.regime === 'crash' ||
    market.year === 1929 ||
    market.year === 1950 ||
    market.year === 1997 ||
    market.year === 2000 ||
    market.year === 2008 ||
    market.year === 2022;
  const crashesSurvived =
    curState.age >= 20 && isCrashYear ? curState.crashesSurvived + 1 : curState.crashesSurvived;

  const nextState: LifeSimState = {
    ...curState,
    ...buckets,
    homeValueMan,
    mortgageDebtMan,
    mortgageRatePct,
    otherDebtMan,
    annualIncomeMan,
    annualPensionMan,
    bioMaintenanceCostMan,
    career,
    careerTitle,
    stats: nextStats,
    flags: nextFlags,
    age: nextAge,
    year: nextYear,
    lowestNetWorthMan: Math.min(curState.lowestNetWorthMan, netWorthMan),
    crashesSurvived,
    homeOwnedYears,
    pendingBankruptcyRehab,
  };

  return {
    nextState,
    marketCompoundDeltaMan,
    netWorthMan,
    financialAssetsMan,
    homeEquityMan,
    triggeredBankruptcy,
  };
}

export interface CalendarYearLoopResult {
  workingState: LifeSimState;
  workingMarket: YearlyMarketData;
  nextHistory: LifeSimState['netWorthHistory'];
  totalMarketCompoundDeltaMan: number;
  yearsElapsed: number;
  endReason: LifeEndReason | null;
  forcedMortalityCrisisEvent: LifeEventDefinition | null;
  stoppedForCriticalEvent: boolean;
  relationFeedEntries: LifeFeedEntry[];
  latestAppearanceNote?: string;
}

/**
 * Shared annual settlement loop used by both childhood multi-year transitions
 * and adult Hub time advancement so market settlement, relationship aging,
 * appearance snapshots, and mortality checks remain single-sourced and bit-identical.
 */
export function runCalendarYearsLoop(params: {
  initialState: LifeSimState;
  initialMarket: YearlyMarketData;
  steps: number;
  firstStepMilestoneTag?: string;
  stopAtAge20?: boolean;
  stopOnCriticalEvent?: boolean;
  stopOnBankruptcyArcOrAge60?: boolean;
}): CalendarYearLoopResult {
  let workingState: LifeSimState = params.initialState;
  let workingMarket = params.initialMarket;
  let workingRng = params.initialState.rngState;
  const nextHistory = [...params.initialState.netWorthHistory];
  let totalMarketCompoundDeltaMan = 0;
  let yearsElapsed = 0;
  let endReason: LifeEndReason | null = null;
  let forcedMortalityCrisisEvent: LifeEventDefinition | null = null;
  let stoppedForCriticalEvent = false;
  const relationFeedEntries: LifeFeedEntry[] = [];
  let latestAppearanceNote: string | undefined;

  for (let stepIdx = 0; stepIdx < params.steps; stepIdx += 1) {
    const settled = settleOneCalendarYear(workingState, workingMarket);
    workingState = settled.nextState;
    totalMarketCompoundDeltaMan = cleanMan(
      totalMarketCompoundDeltaMan + settled.marketCompoundDeltaMan,
    );
    yearsElapsed += 1;

    const relStep = settleRelationshipsOneYear({
      relationships: workingState.relationships,
      age: workingState.age - 1,
      year: workingState.year - 1,
      flags: workingState.flags,
      rngState: workingRng,
    });
    workingRng = relStep.rngState;
    if (relStep.feedEntries.length > 0) relationFeedEntries.push(...relStep.feedEntries);
    workingState = {
      ...workingState,
      relationships: syncRelationshipsWithState({
        relationships: relStep.relationships,
        age: workingState.age,
        career: workingState.career,
        flags: workingState.flags,
      }),
    };

    nextHistory.push({
      age: workingState.age,
      year: workingState.year,
      netWorthMan: settled.netWorthMan,
      financialAssetsMan: settled.financialAssetsMan,
      homeEquityMan: settled.homeEquityMan,
      baselineNetWorthMan: computeSameTierBaselineMan(
        workingState.profile.birthTier,
        workingState.age,
      ),
      regime: workingMarket.regime,
      ...(stepIdx === 0 && params.firstStepMilestoneTag
        ? { milestoneLabel: params.firstStepMilestoneTag }
        : {}),
    });

    const { market: nextMarket, nextRngState: rngAfterMarket } = resolveMarketYear(
      workingState.year,
      workingMarket.regime,
      workingRng,
    );
    workingMarket = nextMarket;
    workingRng = rngAfterMarket;
    workingState = {
      ...workingState,
      currentMarket: workingMarket,
      rngState: workingRng,
    };

    const evoStep = applyAppearanceAndSnapshots(workingState);
    workingState = evoStep.state;
    if (evoStep.appearanceNote) {
      latestAppearanceNote = evoStep.appearanceNote;
    }

    if (settled.triggeredBankruptcy) {
      endReason = 'bankruptcy';
      break;
    }

    const hasUnseenCrisis =
      workingState.age < 60 && hasAnyUnseenMortalityCrisis(workingState, workingMarket);
    const mortality = checkAnnualMortality(
      workingState,
      workingState.year,
      workingRng,
      hasUnseenCrisis,
    );
    workingRng = mortality.nextRngState;
    workingState = { ...workingState, rngState: workingRng };

    if (mortality.outcome === 'natural_passing' || mortality.outcome === 'health_passing') {
      endReason = mortality.outcome;
      break;
    }
    if (mortality.outcome === 'trigger_crisis_card') {
      const picked = findUnseenMortalityCrisis(workingState, workingMarket, workingRng);
      workingRng = picked.nextRngState;
      workingState = { ...workingState, rngState: workingRng };
      if (picked.event) {
        forcedMortalityCrisisEvent = picked.event;
        break;
      }
      if (workingState.stats.health <= 0) {
        endReason = 'health_passing';
        break;
      }
    }

    if (params.stopAtAge20) {
      if (workingState.age >= 20) break;
      continue;
    }

    if (workingState.age >= MAX_LIFESPAN_AGE) {
      endReason = 'natural_passing';
      break;
    }

    if (
      params.stopOnCriticalEvent &&
      (workingState.pendingBankruptcyRehab || hasCriticalUnseenEventAt(workingState, workingMarket))
    ) {
      stoppedForCriticalEvent = true;
      break;
    }

    if (
      params.stopOnBankruptcyArcOrAge60 &&
      (workingState.pendingBankruptcyRehab ||
        hasDueScheduledEventAt(workingState, workingMarket) ||
        (workingState.age === 60 &&
          !workingState.seenEventIds.includes('life_60_retirement_crossroad')))
    ) {
      stoppedForCriticalEvent = true;
      break;
    }
  }

  return {
    workingState,
    workingMarket,
    nextHistory,
    totalMarketCompoundDeltaMan,
    yearsElapsed,
    endReason,
    forcedMortalityCrisisEvent,
    stoppedForCriticalEvent,
    relationFeedEntries,
    latestAppearanceNote,
  };
}
