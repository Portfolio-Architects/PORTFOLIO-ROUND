import { CAREER_LABELS, formatKrwMan, nextRandom, REGION_META } from './birth.js';
import {
  canAffordHomeHub,
  clamp,
  cleanMan,
  computeDebtRepayPlan,
  computePensionPlanSpec,
  nextPromotedTitle,
  type HubActionResolution,
  type HubEventEligibilityFn,
} from './hub-actions-shared.js';
import { getRelationCloseness, getRelationshipById } from './relationships.js';
import { withParticle } from './story-immersion.js';
import type { CareerId, HubActionView, LifeSimState } from './types.js';

export function resolveCareerOrAssetsHubAction(
  state: LifeSimState,
  view: HubActionView,
  canTriggerEvent?: HubEventEligibilityFn,
): HubActionResolution | null {
  let rng = state.rngState;
  const roll = (): number => {
    const step = nextRandom(rng);
    rng = step.nextState;
    return step.value;
  };
  const { year, age, career } = state;
  const mentorClose = getRelationCloseness(state.relationships, 'mentor');
  const mentor = getRelationshipById(state.relationships, 'mentor');

  switch (view.id) {
    // =========================================================================
    // AXIS 1: CAREER
    // =========================================================================
    case 'career_work_hard': {
      if (career === 'student' || career === 'infant') {
        return {
          axis: 'career',
          actionLabel: view.label,
          eventCategory: 'career',
          nextRngState: rng,
          feedTitle: '학업 집중',
          feedTone: 'positive',
          effect: {
            statsDelta: { career: 5, literacy: 2, health: -2 },
            outcomeText: '밤늦게까지 공부에 몰두하며 사회에 나갈 실력을 차곡차곡 쌓았습니다.',
          },
        };
      }
      if (career === 'retired') {
        return {
          axis: 'career',
          actionLabel: view.label,
          eventCategory: 'career',
          nextRngState: rng,
          feedTitle: '노년 자문 활동',
          feedTone: 'positive',
          effect: {
            windfallCashMan: 270,
            statsDelta: { career: 2, happiness: 4, health: -2 },
            outcomeText: '오랜 경험을 나눈 보람과 함께 알찬 활동비를 손에 쥐었습니다.',
          },
        };
      }
      const prob = clamp(
        0.34 +
          (state.stats.career - 50) * 0.008 +
          (mentorClose >= 68 ? 0.1 : 0) +
          (state.profile.trait === 'competitive' ? 0.08 : 0),
        0.2,
        0.78,
      );
      const bigHit = roll() < prob;
      if (career === 'startup_founder' || career === 'freelancer') {
        const bonus = bigHit ? 320 : 120;
        const incomeAdd = bigHit && state.annualIncomeMan < 9500 ? 120 : 0;
        return {
          axis: 'career',
          actionLabel: view.label,
          eventCategory: 'career',
          nextRngState: rng,
          feedTitle: bigHit ? '매출 돌파' : '현장 영업',
          feedTone: 'positive',
          effect: {
            windfallCashMan: bonus,
            incomeDeltaMan: incomeAdd,
            statsDelta: { career: bigHit ? 4 : 2, health: -3, happiness: bigHit ? 1 : -1 },
            outcomeText: bigHit
              ? `발로 뛴 영업이 대형 계약으로 이어지며 ${formatKrwMan(bonus, { compact: true })} 추가 수익을 올렸습니다.`
              : `꾸준히 거래처를 챙기며 ${formatKrwMan(bonus, { compact: true })} 매출을 보탰습니다.`,
          },
        };
      }
      const bonus = bigHit ? (state.annualIncomeMan < 6500 ? 240 : 90) : 0;
      return {
        axis: 'career',
        actionLabel: view.label,
        eventCategory: 'career',
        nextRngState: rng,
        feedTitle: bigHit ? '핵심 성과 인정' : '성실한 업무',
        feedTone: 'positive',
        effect: {
          windfallCashMan: bonus,
          statsDelta: { career: bigHit ? 4 : 2, health: -3, happiness: bigHit ? 1 : -1 },
          relationshipDeltas: mentor ? { mentor: bigHit ? 5 : 2 } : undefined,
          outcomeText: bigHit
            ? year < 1975
              ? `맡은 일을 제때 끝내 상여금 ${withParticle(formatKrwMan(bonus, { compact: true }), 'waGwa')} 높은 평가를 받았습니다.`
              : `맡은 과제를 제때 끝내 성과급 ${withParticle(formatKrwMan(bonus, { compact: true }), 'waGwa')} 높은 평가를 받았습니다.`
            : '야근이 이어져 몸은 피곤하지만 현장에서 실력을 차곡차곡 쌓았습니다.',
        },
      };
    }

    case 'career_first_job': {
      const strong = state.stats.career >= 46;
      const nextCareer: CareerId = strong
        ? year >= 1998 && (state.profile.trait === 'curious' || state.stats.literacy >= 48)
          ? 'tech_it'
          : 'conglomerate'
        : state.profile.trait === 'cautious'
          ? 'public_servant'
          : 'sme_office';
      const startIncome =
        nextCareer === 'conglomerate' || nextCareer === 'tech_it'
          ? 3900
          : nextCareer === 'public_servant'
            ? 3450
            : 3250;
      const title =
        year < 1975
          ? nextCareer === 'public_servant'
            ? '관청 서기'
            : '상사 신입 사원'
          : CAREER_LABELS[nextCareer];
      return {
        axis: 'career',
        actionLabel: view.label,
        eventCategory: 'career',
        nextRngState: rng,
        activateRelation: { id: 'mentor', initialCloseness: 60 },
        feedTitle: '첫 직장 입사',
        feedTone: 'positive',
        effect: {
          setCareer: nextCareer,
          setCareerTitle: title,
          incomeDeltaMan: Math.max(0, startIncome - state.annualIncomeMan),
          statsDelta: { career: 5, happiness: 5, health: -2 },
          addFlags: nextCareer === 'public_servant' ? ['public_track'] : undefined,
          milestoneTag: `${title} 첫 출근`,
          rippleLabel: `${title} 자리로 사회생활 첫발을 내디딤`,
          outcomeText: `${title} 자리로 첫 출근을 시작하며 연 ${formatKrwMan(startIncome, { compact: true })} 급여를 받게 되었습니다.`,
        },
      };
    }

    case 'career_negotiate_raise': {
      const marketBoost =
        state.currentMarket.regime === 'expansion'
          ? 0.08
          : state.currentMarket.regime === 'crash'
            ? -0.14
            : 0;
      const prob = clamp(
        0.32 +
          (state.stats.career - 50) * 0.01 +
          (mentorClose >= 70 ? 0.14 : mentorClose >= 55 ? 0.05 : 0) +
          (state.profile.trait === 'competitive' ? 0.06 : 0) +
          marketBoost,
        0.18,
        0.82,
      );
      const won = roll() < prob;
      const isIndependent = career === 'startup_founder' || career === 'freelancer';
      if (won) {
        const nextTitle = isIndependent
          ? state.careerTitle
          : nextPromotedTitle(career, state.careerTitle, year);
        const raiseMult =
          state.annualIncomeMan < 6200
            ? 1.046
            : state.annualIncomeMan < 8000
              ? 1.015
              : 1.004;
        return {
          axis: 'career',
          actionLabel: view.label,
          eventCategory: 'career',
          nextRngState: rng,
          feedTitle: isIndependent ? '단가 인상 성사' : '협상과 승진 성사',
          feedTone: 'positive',
          effect: {
            incomeMultiplier: raiseMult,
            setCareerTitle: isIndependent ? undefined : nextTitle,
            statsDelta: { career: 3, happiness: 3 },
            relationshipDeltas: mentor ? { mentor: 4 } : undefined,
            rippleLabel: isIndependent
              ? '거래처 단가 인상과 사업 수익성 개선 성사'
              : `${nextTitle} 승진과 보상 인상 성사`,
            outcomeText: isIndependent
              ? '그동안 쌓은 신뢰를 바탕으로 거래처 단가를 올리며 사업 수익성을 끌어올렸습니다.'
              : year < 1975
                ? `그동안 쌓은 실적을 인정받아 ${nextTitle} 직책과 함께 급여를 끌어올렸습니다.`
                : `그동안 쌓은 실적을 인정받아 ${nextTitle} 직책과 함께 연봉을 끌어올렸습니다.`,
          },
        };
      }
      return {
        axis: 'career',
        actionLabel: view.label,
        eventCategory: 'career',
        nextRngState: rng,
        feedTitle: '협상 보류',
        feedTone: 'negative',
        effect: {
          statsDelta: { career: 1, happiness: -2 },
          outcomeText: isIndependent
            ? '거래처 사정으로 단가 인상이 다음 해로 미뤄졌습니다. 아쉬움을 삼키고 경쟁력을 더 키우기로 했습니다.'
            : '회사가 사정을 들며 인상을 다음 해로 미뤘습니다. 아쉬움을 삼키고 실력을 더 쌓기로 했습니다.',
        },
      };
    }

    case 'career_pivot_corporate': {
      const prob = clamp(
        0.38 +
          (state.stats.career - 48) * 0.011 +
          (mentorClose >= 68 ? 0.1 : 0) +
          (state.stats.literacy >= 60 ? 0.06 : 0),
        0.22,
        0.84,
      );
      const won = roll() < prob;
      if (won) {
        const targetCareer: CareerId =
          state.stats.career >= 78 && state.stats.literacy >= 64
            ? 'professional'
            : year >= 1998 && state.stats.literacy >= 52
              ? 'tech_it'
              : 'conglomerate';
        const targetTitle =
          year < 1975
            ? targetCareer === 'professional'
              ? '전문 기술인'
              : '대형 상사 과장'
            : CAREER_LABELS[targetCareer];
        const rawLift =
          state.annualIncomeMan < 9500
            ? state.annualIncomeMan * 0.08
            : state.annualIncomeMan * 0.04;
        const liftMan = Math.min(950, Math.max(250, cleanMan(rawLift)));
        return {
          axis: 'career',
          actionLabel: view.label,
          eventCategory: 'career',
          nextRngState: rng,
          activateRelation: { id: 'mentor', initialCloseness: 60 },
          feedTitle: '이직 성공',
          feedTone: 'positive',
          effect: {
            setCareer: targetCareer,
            setCareerTitle: targetTitle,
            incomeDeltaMan: liftMan,
            statsDelta: { career: 4, happiness: 3, health: -2 },
            addFlags: ['job_hopper'],
            milestoneTag: `${targetTitle} 이직`,
            rippleLabel: `${targetTitle} 자리로 옮기며 소득 수준을 끌어올림`,
            outcomeText: `더 넓은 무대인 ${targetTitle} 자리로 옮겨 연 소득을 ${formatKrwMan(liftMan, { compact: true })} 높였습니다.`,
          },
        };
      }
      return {
        axis: 'career',
        actionLabel: view.label,
        eventCategory: 'career',
        nextRngState: rng,
        feedTitle: '이직 면접 고배',
        feedTone: 'negative',
        effect: {
          statsDelta: { career: 2, happiness: -2, health: -1 },
          outcomeText: '최종 면접에서 아쉽게 고배를 마셨지만 시장에서 내 경력의 값을 직접 확인했습니다.',
        },
      };
    }

    case 'career_pivot_independent': {
      const canIgniteStartupArc =
        career !== 'startup_founder' &&
        career !== 'freelancer' &&
        career !== 'retired' &&
        career !== 'student' &&
        year >= 1975 &&
        age >= 26 &&
        age <= 36 &&
        state.stats.career >= 52 &&
        state.cashMan >= 1200 &&
        state.activeArcIds.length < 2 &&
        !state.activeArcIds.includes('arc_startup') &&
        !state.seenEventIds.includes('arc_startup_s1_founding') &&
        (canTriggerEvent ? canTriggerEvent('arc_startup_s1_founding') : true);

      if (canIgniteStartupArc) {
        return {
          axis: 'career',
          actionLabel: view.label,
          eventCategory: 'career',
          nextRngState: rng,
          triggerEventId: 'arc_startup_s1_founding',
          feedTitle: '창업 논의 시작',
          feedTone: 'neutral',
          effect: {
            statsDelta: { career: 2 },
            outcomeText: '독립 사업을 알아보다 뜻이 맞는 동료들과 본격적인 창업 테이블에 마주 앉았습니다.',
          },
        };
      }

      if (career === 'startup_founder') {
        const won = roll() < clamp(0.45 + (state.stats.career - 50) * 0.009, 0.25, 0.78);
        return {
          axis: 'career',
          actionLabel: view.label,
          eventCategory: 'career',
          nextRngState: rng,
          feedTitle: won ? '사업 기반 확장' : '운영비 점검',
          feedTone: won ? 'positive' : 'neutral',
          effect: won
            ? {
                windfallCashMan: 680,
                incomeDeltaMan: 260,
                statsDelta: { career: 3, happiness: 2, health: -2 },
                outcomeText: '핵심 거래선이 늘어나며 회사 현금흐름이 한층 안정되었습니다.',
              }
            : {
                statsDelta: { literacy: 2, health: -2 },
                outcomeText: '고정비와 거래 조건을 손보며 다음 분기 버틸 여력을 다졌습니다.',
              },
        };
      }

      const nextTitle = year < 1980 ? '독립 가게 사장' : '독립 프리랜서';
      const baseIncome = Math.max(2900, cleanMan(state.annualIncomeMan * 0.92 + state.stats.career * 14));
      return {
        axis: 'career',
        actionLabel: view.label,
        eventCategory: 'career',
        nextRngState: rng,
        feedTitle: '독립 전환',
        feedTone: 'positive',
        effect: {
          setCareer: 'freelancer',
          setCareerTitle: nextTitle,
          incomeDeltaMan: baseIncome - state.annualIncomeMan,
          cashDeltaMan: state.cashMan >= 600 ? -450 : 0,
          statsDelta: { career: 4, happiness: 5, health: -2 },
          addFlags: ['freelance_veteran'],
          milestoneTag: `${nextTitle} 독립`,
          rippleLabel: `조직을 나와 ${nextTitle} 일로 홀로서기 시작`,
          outcomeText: `월급 울타리를 벗어나 ${withParticle(nextTitle, 'euroRo')} 내 이름의 일을 시작했습니다.`,
        },
      };
    }

    case 'career_side_hustle': {
      const earn = cleanMan(135 + state.stats.career * 1.7 + roll() * 85);
      return {
        axis: 'career',
        actionLabel: view.label,
        eventCategory: 'career',
        nextRngState: rng,
        feedTitle: '부업 수익 확보',
        feedTone: 'positive',
        effect: {
          windfallCashMan: earn,
          statsDelta: { career: 2, literacy: 1, health: -3 },
          addFlags: ['side_hustler'],
          outcomeText: `틈틈이 부업 일감을 챙겨 ${formatKrwMan(earn, { compact: true })} 추가 현금을 모았습니다.`,
        },
      };
    }

    case 'career_rest': {
      const cost =
        career === 'student' || career === 'infant' || career === 'retired'
          ? 0
          : state.cashMan >= 220
            ? -180
            : 0;
      return {
        axis: 'career',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        feedTitle: '재충전 휴식',
        feedTone: 'positive',
        effect: {
          cashDeltaMan: cost,
          statsDelta: { health: 6, happiness: 5 },
          removeFlags: ['burnout_warning'],
          outcomeText: '잠시 일을 내려놓고 푹 쉬어 가며 바닥나던 체력과 기분을 되살렸습니다.',
        },
      };
    }

    case 'career_retire_now': {
      return {
        axis: 'career',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        feedTitle: '은퇴 생활 전환',
        feedTone: 'positive',
        effect: {
          setCareer: 'retired',
          setCareerTitle: CAREER_LABELS.retired,
          incomeMultiplier: 0,
          statsDelta: { happiness: 6, health: 5 },
          milestoneTag: `${age}세 은퇴`,
          rippleLabel: `${age}세에 현역을 내려놓고 은퇴 생활 시작`,
          outcomeText: '오랜 직장 생활을 정리하고 이제부터는 건강과 자산 관리에 집중하기로 했습니다.',
        },
      };
    }

    // =========================================================================
    // AXIS 2: ASSETS & HOUSING
    // =========================================================================
    case 'assets_repay_debt': {
      const debtPlan = computeDebtRepayPlan(state);
      const repayAmt = debtPlan.repayAmt;
      const sourceText = debtPlan.usesInvestments ? '보유 자산으로' : '보유 현금으로';
      return {
        axis: 'assets',
        actionLabel: view.label,
        eventCategory: 'market',
        nextRngState: rng,
        feedTitle: '부채 상환',
        feedTone: 'positive',
        effect: {
          cashDeltaMan: -repayAmt,
          debtDeltaMan: -repayAmt,
          statsDelta: { literacy: 2, happiness: 3 },
          addFlags: ['debt_rebuilder'],
          rippleLabel: `${sourceText} ${formatKrwMan(repayAmt, { compact: true })} 빚을 앞당겨 상환함`,
          outcomeText: `${sourceText} 대출 원금 ${withParticle(formatKrwMan(repayAmt, { compact: true }), 'eulReul')} 먼저 갚아 이자 부담과 마음의 짐을 덜었습니다.`,
        },
      };
    }

    case 'assets_buy_home': {
      const homeCheck = canAffordHomeHub(state);
      const isRetiredCashOnly = homeCheck.requiredDownMan >= homeCheck.priceMan;
      const priceLabel = formatKrwMan(homeCheck.priceMan, { compact: true });
      const priceBand = priceLabel.endsWith('만') ? `${priceLabel} 원대` : `${priceLabel}대`;
      return {
        axis: 'assets',
        actionLabel: view.label,
        eventCategory: 'market',
        nextRngState: rng,
        feedTitle: '내 집 마련',
        feedTone: 'positive',
        effect: {
          buyHome: { priceMultiplier: 1, ltvRatio: isRetiredCashOnly ? 0 : 0.65 },
          addFlags: ['bought_home'],
          statsDelta: { happiness: 6, literacy: 2 },
          milestoneTag: `${REGION_META[state.currentRegion].shortLabel} 내 집 마련`,
          rippleLabel: `${REGION_META[state.currentRegion].shortLabel} ${priceBand} 내 집 매수`,
          outcomeText: isRetiredCashOnly
            ? `${REGION_META[state.currentRegion].shortLabel}에 대출 없이 현금으로 내 이름의 집을 마련했습니다.`
            : `${REGION_META[state.currentRegion].shortLabel}에 내 이름의 집을 마련하며 생활의 뿌리를 내렸습니다.`,
        },
      };
    }

    case 'assets_sell_home': {
      const saleProceeds = cleanMan(state.homeValueMan * 0.97);
      const netEquity = saleProceeds - state.mortgageDebtMan;
      const isUnderwater = netEquity < 0;
      const hasMortgage = state.mortgageDebtMan > 0;
      const shortfallLabel = isUnderwater ? formatKrwMan(Math.abs(netEquity), { compact: true }) : '';
      const outcomeText = isUnderwater
        ? `보유하던 집을 팔아 대출 일부를 갚고 남은 차액 ${withParticle(shortfallLabel, 'eulReul')} 부채로 남긴 채 전세로 옮겼습니다.`
        : !hasMortgage
          ? '보유하던 집을 팔아 전세로 옮기고 유동 자금을 확보했습니다.'
          : netEquity > 0
            ? '보유하던 집을 팔아 주택 대출을 정리하고 전세로 옮겨 유동 자금을 확보했습니다.'
            : '보유하던 집을 팔아 주택 대출을 모두 정리하고 전세로 옮겼습니다.';
      const rippleLabel = isUnderwater
        ? `보유 주택 매도 뒤 남은 대출 차액 ${shortfallLabel} 정리`
        : !hasMortgage
          ? '보유 주택을 매도해 현금을 확보함'
          : netEquity > 0
            ? '보유 주택을 매도해 주택 대출을 정리하고 현금을 확보함'
            : '보유 주택을 매도해 주택 대출을 정리함';
      return {
        axis: 'assets',
        actionLabel: view.label,
        eventCategory: 'market',
        nextRngState: rng,
        feedTitle: '주택 매도',
        feedTone: isUnderwater ? 'negative' : 'neutral',
        effect: {
          sellHome: true,
          setHousing: 'jeonse',
          addFlags: ['home_sold_once'],
          statsDelta: { literacy: 2 },
          rippleLabel,
          outcomeText,
        },
      };
    }

    case 'assets_move_independent': {
      const cost = state.cashMan >= 300 ? -220 : 0;
      return {
        axis: 'assets',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        feedTitle: '독립 주거 시작',
        feedTone: 'positive',
        effect: {
          setHousing: 'monthly_rent',
          cashDeltaMan: cost,
          statsDelta: { happiness: 5, career: 2 },
          rippleLabel: '부모님 댁에서 독립해 스스로 살림을 시작함',
          outcomeText: '작은 방이지만 내 힘으로 살림을 꾸리기 시작하며 어른이 된 실감이 찾아왔습니다.',
        },
      };
    }

    case 'assets_upgrade_jeonse': {
      return {
        axis: 'assets',
        actionLabel: view.label,
        eventCategory: 'market',
        nextRngState: rng,
        feedTitle: '전세 전환',
        feedTone: 'positive',
        effect: {
          setHousing: 'jeonse',
          livingCostDeltaMan: -100,
          statsDelta: { happiness: 3, literacy: 2 },
          outcomeText: '모아 둔 종잣돈으로 전세로 옮기며 매달 빠져나가던 월세 부담을 줄였습니다.',
        },
      };
    }

    case 'assets_move_seoul': {
      const cost = state.cashMan >= 450 ? -350 : 0;
      const sellingHome = state.housing === 'owner';
      const saleNetEquity = sellingHome
        ? cleanMan(state.homeValueMan * 0.97) - state.mortgageDebtMan
        : 0;
      const isUnderwater = sellingHome && saleNetEquity < 0;
      const shortfallLabel = isUnderwater ? formatKrwMan(Math.abs(saleNetEquity), { compact: true }) : '';
      return {
        axis: 'assets',
        actionLabel: view.label,
        eventCategory: 'career',
        nextRngState: rng,
        feedTitle: '서울 상경',
        feedTone: isUnderwater ? 'neutral' : 'positive',
        effect: {
          sellHome: sellingHome ? true : undefined,
          setRegion: 'seoul_other',
          setHousing: sellingHome
            ? 'jeonse'
            : state.housing === 'parents'
              ? 'monthly_rent'
              : state.housing,
          cashDeltaMan: cost,
          incomeDeltaMan: career === 'student' || career === 'retired' ? 0 : 440,
          statsDelta: { career: 4, health: -2, happiness: 2 },
          addFlags: sellingHome ? ['moved_to_seoul', 'home_sold_once'] : ['moved_to_seoul'],
          milestoneTag: '서울 상경 도전',
          rippleLabel: '고향을 떠나 서울로 옮겨 더 큰 일자리 무대에 도전함',
          outcomeText: sellingHome
            ? isUnderwater
              ? `고향 집을 정리하며 남은 대출 차액 ${withParticle(shortfallLabel, 'eulReul')} 부채로 남긴 채 서울로 올라와 새 기회에 도전했습니다.`
              : '고향 집을 정리하고 전세로 서울에 올라와 더 넓은 일자리와 기회를 잡았습니다.'
            : '생활비는 빡빡해졌지만 더 넓은 일자리와 기회를 찾아 서울에 자리를 잡았습니다.',
        },
      };
    }

    case 'assets_move_rural': {
      const sellingHome = state.housing === 'owner';
      const saleNetEquity = sellingHome
        ? cleanMan(state.homeValueMan * 0.97) - state.mortgageDebtMan
        : 0;
      const isUnderwater = sellingHome && saleNetEquity < 0;
      const shortfallLabel = isUnderwater ? formatKrwMan(Math.abs(saleNetEquity), { compact: true }) : '';
      return {
        axis: 'assets',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        feedTitle: '지방 정착',
        feedTone: isUnderwater ? 'neutral' : 'positive',
        effect: {
          sellHome: sellingHome ? true : undefined,
          setRegion: 'rural_town',
          setHousing: sellingHome
            ? 'jeonse'
            : state.housing === 'parents'
              ? 'monthly_rent'
              : state.housing,
          livingCostDeltaMan: -260,
          statsDelta: { health: 6, happiness: 6 },
          addFlags: sellingHome ? ['rural_homestead', 'home_sold_once'] : ['rural_homestead'],
          milestoneTag: '지방 여유 정착',
          rippleLabel: '복잡한 도심을 떠나 지방 중소도시로 옮겨 고정비를 낮춤',
          outcomeText: sellingHome
            ? isUnderwater
              ? `도심 집을 정리하며 남은 대출 차액 ${withParticle(shortfallLabel, 'eulReul')} 부채로 남긴 채 지방 중소도시로 내려와 고정비를 낮췄습니다.`
              : saleNetEquity > 0
                ? '도심 집을 정리해 유동 자금을 확보하고 지방 중소도시로 내려와 한결 여유로운 일상을 되찾았습니다.'
                : '도심 집을 정리하고 지방 중소도시로 내려와 고정비 부담을 낮추며 일상을 새로 꾸렸습니다.'
            : '주거비와 생활비 부담을 크게 덜어 내며 한결 여유로운 일상을 되찾았습니다.',
        },
      };
    }

    case 'assets_trim_budget': {
      return {
        axis: 'assets',
        actionLabel: view.label,
        eventCategory: 'market',
        nextRngState: rng,
        feedTitle: '생활비 절감',
        feedTone: 'positive',
        effect: {
          livingCostDeltaMan: -160,
          statsDelta: { literacy: 3, happiness: -1 },
          addFlags: ['allowance_ledger'],
          outcomeText: '새는 고정 지출을 정리해 해마다 남는 저축 여력을 넓혔습니다.',
        },
      };
    }

    case 'assets_reverse_mortgage': {
      return {
        axis: 'assets',
        actionLabel: view.label,
        eventCategory: 'market',
        nextRngState: rng,
        feedTitle: '주택연금 가입',
        feedTone: 'positive',
        effect: {
          enableReverseMortgage: true,
          statsDelta: { happiness: 5, literacy: 3 },
          milestoneTag: '주택연금 개시',
          rippleLabel: '보유 주택을 활용해 안정적인 노후 생활비 흐름을 열음',
          outcomeText: '살던 집을 지키면서도 매년 생활비가 들어오도록 노후 안전장치를 세웠습니다.',
        },
      };
    }

    case 'assets_pension_plan': {
      const pensionSpec = computePensionPlanSpec(state);
      const cost = -pensionSpec.costMan;
      const pensionAdd = pensionSpec.pensionAddMan;
      return {
        axis: 'assets',
        actionLabel: view.label,
        eventCategory: 'market',
        nextRngState: rng,
        feedTitle: year < 1988 ? '노후 저축 분리' : '노후 연금 보강',
        feedTone: 'positive',
        effect: {
          cashDeltaMan: cost,
          pensionDeltaMan: pensionAdd,
          investDepthDelta: 4,
          statsDelta: { literacy: 3, happiness: 2 },
          addFlags: ['pension_disciplined', 'dividend_builder'],
          outcomeText:
            year < 1988
              ? '노후를 대비해 따로 떼어 둔 장기 저축이 훗날 생활 기반을 든든히 받쳐 줍니다.'
              : `노후 연금과 배당 현금흐름을 미리 보강해 은퇴 뒤 연간 ${formatKrwMan(pensionAdd, { compact: true })} 여력을 더했습니다.`,
        },
      };
    }

    default:
      return null;
  }
}
