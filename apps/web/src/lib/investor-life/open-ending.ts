import { BIRTH_TIER_META, formatKrwMan, REGION_META } from './birth.js';
import {
  classifyWealthBand,
  getAdaptiveCityLabel,
  getAdaptiveHousingLabel,
  getEraDisplayName,
  getInvestDepthTier,
  LIFE_AXIS_LABELS,
} from './era-context.js';
import { deriveLifeStatusProfile } from './status-axes.js';
import { withParticle } from './story-immersion.js';
import type {
  ComposedLifeEnding,
  LifeAxisId,
  LifeEndReason,
  LifeSimState,
  WealthBandId,
} from './types.js';

export function classifyLifeAxis(
  state: LifeSimState,
  endReason: LifeEndReason,
  netWorthMan: number,
): LifeAxisId {
  if (endReason === 'cyber_transcendence') {
    return 'bio_longevity';
  }

  const hasFlag = (f: string) => state.flags.includes(f);
  const stocksMan = state.krStockMan + state.usStockMan;

  const ruralMinimalPts =
    hasFlag('rural_homestead') &&
    (state.currentRegion === 'rural_town' || state.housing !== 'owner')
      ? 32
      : 0;
  const nomadMinimalPts =
    hasFlag('global_nomad_track') && state.housing !== 'owner' ? 32 : 0;
  const minimalLifestyleFlagPts = Math.max(ruralMinimalPts, nomadMinimalPts);

  const scores: Array<{ axis: LifeAxisId; score: number }> = [
    {
      axis: 'bio_longevity',
      score:
        (state.bioAugmentLevel >= 2 && state.age >= 100
          ? 78
          : state.bioAugmentLevel >= 1 && state.age >= 100
            ? 66
            : state.bioAugmentLevel >= 2 && state.age >= 88
              ? 56
              : 0),
    },
    {
      axis: 'crisis_survivor',
      score:
        (hasFlag('bankruptcy_rehab_done') ? 66 : 0) +
        (hasFlag('survived_korean_war') ? 54 : 0) +
        (hasFlag('health_collapsed') ? 34 : 0) +
        (state.lowestNetWorthMan <= -2500 && netWorthMan >= 10000 ? 48 : 0) +
        (state.crashesSurvived >= 6 ? 26 : 0),
    },
    {
      axis: 'entrepreneur_builder',
      score:
        (state.career === 'startup_founder' || hasFlag('startup_founder') || hasFlag('arc_startup_active')
          ? 44
          : 0) +
        (hasFlag('arc_startup_success') ? 26 : 0) +
        (hasFlag('arc_side_success') ? 46 : hasFlag('arc_side_active') ? 34 : 0) +
        Math.min(
          30,
          (hasFlag('freelance_veteran') ? 16 : 0) +
            (hasFlag('rental_landlord') ? 16 : 0) +
            (hasFlag('side_hustler') ? 10 : 0),
        ),
    },
    {
      axis: 'compound_investor',
      score:
        (state.investDepth >= 64 ? 22 : state.investDepth >= 48 ? 13 : 0) +
        (stocksMan >= 46000 ? 28 : stocksMan >= 24000 ? 16 : 0) +
        (hasFlag('early_fire_accepted') ? 28 : 0) +
        (hasFlag('childhood_shareholder') ? 12 : 0) +
        (hasFlag('arc_value_success') ||
        hasFlag('arc_leverage_success') ||
        hasFlag('arc_dividend_success')
          ? 20
          : 0),
    },
    {
      axis: 'home_roots',
      score:
        (state.housing === 'owner' ? 23 : 0) +
        (state.housing === 'owner'
          ? state.homeOwnedYears >= 20
            ? 26
            : state.homeOwnedYears >= 11
              ? 16
              : 0
          : state.homeOwnedYears >= 20
            ? 15
            : 0) +
        (state.housing === 'owner' && state.homeValueMan >= 48000 && state.homeValueMan >= stocksMan
          ? 15
          : 0) +
        (hasFlag('arc_realestate_success') ? 22 : 0),
    },
    {
      axis: 'career_craft',
      score:
        (state.stats.career >= 78 ? 30 : state.stats.career >= 68 ? 16 : 0) +
        (state.career === 'professional' ||
        state.career === 'public_servant' ||
        state.career === 'freelancer'
          ? 18
          : 0) +
        (hasFlag('arc_corporate_success') || hasFlag('arc_pivot_success') ? 26 : 0) +
        (hasFlag('job_hopper') ? 10 : 0) +
        (hasFlag('public_track') ? 12 : 0),
    },
    {
      axis: 'family_warmth',
      score:
        (hasFlag('married') ? 15 : 0) +
        (hasFlag('has_child') ? 14 : 0) +
        (hasFlag('remarried') && hasFlag('married') ? 4 : 0) +
        (state.stats.happiness >= 90 ? 15 : state.stats.happiness >= 78 ? 8 : 0) +
        (state.investDepth < 32 ? 6 : 0) -
        (hasFlag('twilight_divorce') || (hasFlag('divorced') && !hasFlag('married')) ? 14 : 0),
    },
    {
      axis: 'late_care_giver',
      score:
        (hasFlag('arc_family_success') ? 62 : hasFlag('arc_family_active') ? 54 : 0) +
        (hasFlag('family_care_pillar') ? 47 : 0) +
        (hasFlag('grandchild_supported') ? 36 : 0) +
        (hasFlag('charity_donor') && state.age >= 65 ? 20 : 0),
    },
    {
      axis: 'minimal_freedom',
      score:
        (state.annualLivingCostMan <= 2300 ? 26 : state.annualLivingCostMan <= 2600 ? 15 : 0) +
        minimalLifestyleFlagPts +
        ((state.housing !== 'owner' || state.annualLivingCostMan <= 2500) &&
        ((hasFlag('single_by_choice') && !hasFlag('married')) ||
          (hasFlag('dink_couple') && !hasFlag('has_child')) ||
          hasFlag('cohabiting_partner') ||
          hasFlag('jolhon_living'))
          ? 14
          : 0) +
        (state.allocation.cashPct >= 55 && state.investDepth < 46 ? 16 : 0),
    },
    {
      axis: 'ordinary_steady',
      score:
        45 +
        (state.stats.happiness >= 55 &&
        state.stats.health >= 50 &&
        netWorthMan >= 0 &&
        netWorthMan < 70000
          ? 4
          : 0),
    },
  ];

  scores.sort((a, b) => b.score - a.score);
  return scores[0]?.axis ?? 'ordinary_steady';
}

function getShortCityName(cityName: string, birthYear: number): string {
  if (birthYear < 1945 && cityName.startsWith('서울')) return '경성';
  const parts = cityName.split(' ');
  if (parts.length >= 2) {
    const first = parts[0]!;
    const second = parts[1]!;
    if (first === '서울') return second.replace(/구$/, '');
    if (['경기', '충남', '충북', '전북', '전남', '경북', '경남', '강원'].includes(first)) {
      return second.replace(/[시군구]$/, '');
    }
    return first;
  }
  return cityName;
}

function getEraPrefix(state: LifeSimState): string {
  const { birthYear, birthCityName } = state.profile;
  const city = getShortCityName(birthCityName, birthYear);
  if (state.flags.includes('survived_korean_war')) return `${city}에서 전쟁을 건너`;
  if (birthYear < 1930) return `${city}에서 격변의 세기를 건너`;
  if (birthYear < 1950) return `${city}에서 전후 세월을 뚫고`;
  if (birthYear < 1965) return `${city}에서 산업화 세월을 밟아`;
  if (state.flags.includes('survived_imf') && birthYear <= 1982) {
    return `${city}에서 외환위기를 넘겨`;
  }
  if (state.flags.includes('moved_to_seoul')) return `${city}에서 상경해`;
  if (birthYear >= 2006) return `${birthYear}년 ${city}에서 자라`;
  return `${birthYear}년생 ${city} 출신으로`;
}

function getTrajectoryClause(
  state: LifeSimState,
  lifeAxis: LifeAxisId,
  wealthBand: WealthBandId,
): string {
  const hasFlag = (f: string) => state.flags.includes(f);
  const depthTier = getInvestDepthTier(state.investDepth);

  if (wealthBand === 'debt') {
    if (hasFlag('bankruptcy_rehab_done')) return '채무의 바닥을 버텨 내며';
    if (lifeAxis === 'entrepreneur_builder') return '사업의 풍파와 빚을 안고';
    if (lifeAxis === 'family_warmth' || lifeAxis === 'late_care_giver') {
      return '가족의 짐을 짊어지고';
    }
    return '적자 가계의 무게를 견디며';
  }

  switch (lifeAxis) {
    case 'bio_longevity':
      return state.bioAugmentLevel >= 2
        ? '인공장기로 백 년의 벽을 넘어'
        : '바이오 의학으로 시간을 늘려';
    case 'crisis_survivor':
      return hasFlag('bankruptcy_rehab_done')
        ? '빚의 바닥에서 다시 일어서'
        : hasFlag('divorced') && !hasFlag('married')
          ? '이혼과 풍파를 건너 홀로 일어서'
          : '거센 위기들을 몸으로 버텨';
    case 'entrepreneur_builder':
      return hasFlag('arc_startup_success')
        ? '사업의 고비를 뚫고 결실을 거둬'
        : '자기 일의 현장을 지켜 내며';
    case 'compound_investor':
      return hasFlag('early_fire_accepted')
        ? '이른 자립과 복리로 시간을 사며'
        : '오랜 분산과 복리로 자산을 키워';
    case 'home_roots':
      if (state.housing !== 'owner') return '내 집을 일궜던 세월을 품고';
      return state.mortgageDebtMan <= 100 && state.otherDebtMan <= 100
        ? '빚 없는 내 집을 세워'
        : '내 집 한 채에 뿌리를 내려';
    case 'career_craft':
      return '본업 실력과 경력을 갈고닦아';
    case 'family_warmth':
      if (hasFlag('twilight_divorce')) return '황혼의 이혼 뒤 새 삶을 세워';
      if (hasFlag('jolhon_living')) {
        return state.year >= 2015
          ? '졸혼으로 각자의 숨통을 지키며'
          : '노년 별거로 서로의 거리를 지키며';
      }
      if (hasFlag('remarried') && hasFlag('married')) return '두 번째 가정의 온기를 지켜 내며';
      if (hasFlag('dink_couple') && hasFlag('married') && !hasFlag('has_child')) {
        return '둘만의 일상과 여유를 앞세워';
      }
      return '가족과 보낸 시간을 앞세워';
    case 'late_care_giver':
      return '가족 돌봄의 책임을 지켜 내며';
    case 'minimal_freedom':
      if (hasFlag('twilight_divorce')) return '황혼의 홀로서기로 가볍게 정리해';
      if (hasFlag('cohabiting_partner') && !hasFlag('married')) {
        return '동반자와 낮은 고정비를 지켜';
      }
      if (hasFlag('single_by_choice') && !hasFlag('married')) {
        return state.year >= 1995
          ? '비혼의 자유와 낮은 고정비를 지켜'
          : '홀로서기의 자유와 낮은 고정비를 지켜';
      }
      return depthTier === 'everyday'
        ? '소박한 일상과 여유를 지켜'
        : '낮은 고정비로 자기 속도를 지켜';
    case 'ordinary_steady':
      if (hasFlag('twilight_divorce')) return '황혼의 이혼 뒤 일상을 다시 세워';
      if (hasFlag('divorced') && !hasFlag('married')) return '이혼의 고비를 넘어 홀로 일상을 지켜';
      return wealthBand === 'over_10eok' || wealthBand === '6_to_10eok'
        ? '성실한 하루를 차곡차곡 쌓아'
        : '흔들리는 날에도 일상을 지켜';
  }
}

function getClosureNoun(
  state: LifeSimState,
  endReason: LifeEndReason,
  lifeAxis: LifeAxisId,
  wealthBand: WealthBandId,
): string {
  const age = state.age;
  const hasFlag = (f: string) => state.flags.includes(f);
  const hasSpouse = hasFlag('married');
  const hasChild = hasFlag('has_child');

  if (endReason === 'retirement_60') {
    if (wealthBand === 'debt') return '60세에 숨을 고른 생활인';
    if (wealthBand === 'over_10eok') return '60세에 여유를 쥔 은퇴자';
    if (lifeAxis === 'compound_investor') return '60세 은퇴를 연 투자자';
    if (lifeAxis === 'family_warmth') {
      if (hasSpouse && !hasChild && hasFlag('dink_couple')) return '60세에 둘이 웃는 동반자';
      if (hasSpouse || hasChild) return '60세에 가족과 웃는 가장';
      return '60세에 인연을 지켜 낸 생활인';
    }
    if (hasFlag('cohabiting_partner') && !hasSpouse && !hasChild) {
      return '60세에 동반자와 웃는 생활인';
    }
    if (hasFlag('single_by_choice') && !hasSpouse && !hasChild) {
      return state.year >= 1995
        ? '60세에 자립을 마친 비혼 생활인'
        : '60세에 홀로 자립을 마친 생활인';
    }
    return '60세 은퇴를 마친 사람';
  }
  if (endReason === 'cyber_transcendence') {
    return `${age}세에 디지털로 이어진 개척자`;
  }
  if (age < 60) {
    if (endReason === 'crisis_passing') return `${age}세에 멈춘 치열한 기록`;
    return `${age}세에 일찍 닫힌 한 평생`;
  }
  if (age >= 100) {
    return state.bioAugmentLevel >= 1
      ? `${age}년을 산 초장수 세대`
      : `${age}년을 건넌 백 세 어른`;
  }
  if (wealthBand === 'debt') return `${age}세를 버텨 낸 생활인`;
  if (wealthBand === 'over_10eok') return `${age}세를 누린 자산가`;
  if (lifeAxis === 'family_warmth' || lifeAxis === 'late_care_giver') {
    if (hasFlag('remarried') && hasSpouse) return `${age}세에 두 번째 가정을 지킨 사람`;
    if (hasSpouse && !hasChild && hasFlag('dink_couple')) return `${age}세를 함께 건넌 동반자`;
    if (hasSpouse || hasChild) return `${age}세를 채운 든든한 가장`;
    return `${age}세를 따뜻하게 지킨 어른`;
  }
  if (lifeAxis === 'compound_investor') return `${age}년을 완주한 장기 투자자`;
  if (lifeAxis === 'career_craft') return `${age}세를 걸어온 현장 전문가`;
  if (hasFlag('twilight_divorce')) return `${age}세에 홀로 노후를 완주한 사람`;
  if (hasFlag('cohabiting_partner') && !hasSpouse && !hasChild) {
    return `${age}년을 동반자와 건넌 자유인`;
  }
  if (hasFlag('single_by_choice') && !hasSpouse && !hasChild) {
    return `${age}년을 홀로 완주한 자유인`;
  }
  return `${age}년을 살아낸 보통 사람`;
}

function buildLifespanLabel(age: number, endReason: LifeEndReason): string {
  if (endReason === 'retirement_60') return '60세 은퇴 정산';
  if (endReason === 'cyber_transcendence') return `향년 ${age}세 의식 전이`;
  return `향년 ${age}세`;
}

function buildTruthfulSubtitle(
  state: LifeSimState,
  endReason: LifeEndReason,
  netWorthMan: number,
  wealthBand: WealthBandId,
): string {
  const age = state.age;
  const nwText = formatKrwMan(netWorthMan);
  const eraName = getEraDisplayName(state.year);

  if (endReason === 'retirement_60') {
    if (wealthBand === 'debt') {
      return `순자산 ${nwText}의 적자 부담을 안은 채 예순의 정산 시점에서 한 걸음 멈춰 섰습니다.`;
    }
    if (wealthBand === 'under_1eok') {
      return `순자산 ${nwText}으로 넉넉하지는 않지만 예순까지 버텨 내며 은퇴 정산을 마쳤습니다.`;
    }
    if (wealthBand === '1_to_3eok') {
      return `순자산 ${nwText}을 손에 쥐고 예순의 갈림길에서 차분히 은퇴 정산을 선택했습니다.`;
    }
    if (wealthBand === '3_to_6eok') {
      return `순자산 ${nwText}의 든든한 기반을 세우고 예순에 스스로 은퇴 정산을 택했습니다.`;
    }
    return `순자산 ${nwText}의 묵직한 결실을 거두고 예순에 여유 있게 은퇴 정산을 마쳤습니다.`;
  }

  if (endReason === 'cyber_transcendence') {
    return `${eraName}에 인공장기와 의식 전이를 선택해 ${age}년의 육신 기록을 넘어 다음 장으로 이어졌습니다.`;
  }

  if (age < 60) {
    if (wealthBand === 'debt') {
      return `삶의 위기와 부채(${nwText})가 겹친 끝에 ${age}세의 이른 나이로 여정을 멈췄습니다.`;
    }
    return `아직 남은 시간이 많던 ${age}세에 갑작스러운 고비를 넘지 못하고 순자산 ${nwText}을 남긴 채 멈췄습니다.`;
  }

  if (wealthBand === 'debt') {
    return `${age}년의 세월을 끝까지 걸어냈지만 마지막 통장에는 ${nwText}의 부채 흔적이 남았습니다.`;
  }
  if (wealthBand === 'under_1eok') {
    return `큰돈을 모으지는 못했지만 ${nwText}의 소박한 살림으로 ${age}년의 긴 세월을 살아냈습니다.`;
  }
  if (wealthBand === '1_to_3eok') {
    return `${nwText}의 소박하지만 단단한 기반 위에서 ${age}세까지 자신의 속도로 완주했습니다.`;
  }
  if (wealthBand === '3_to_6eok') {
    return `${nwText}의 안정적인 자산과 함께 ${eraName}까지 ${age}년의 생애를 채웠습니다.`;
  }
  if (wealthBand === '6_to_10eok') {
    return `긴 세월의 선택이 모여 ${nwText}의 여유로운 노후와 함께 ${age}세로 평생을 마무리했습니다.`;
  }
  return `출발선의 조건을 넘어 ${nwText}의 묵직한 자산과 이야기를 남기고 ${age}년의 여정을 닫았습니다.`;
}

function buildLegacyLine(
  state: LifeSimState,
  endReason: LifeEndReason,
  netWorthMan: number,
  wealthBand: WealthBandId,
): string {
  const hasFlag = (f: string) => state.flags.includes(f);
  const hasChild = hasFlag('has_child');
  const hasSpouse = hasFlag('married');
  const hasPartner = hasFlag('cohabiting_partner');
  const hasFamily = hasSpouse || hasChild;
  const hasCharity = hasFlag('charity_donor') || hasFlag('angel_backer');

  if (endReason === 'cyber_transcendence') {
    return netWorthMan > 0
      ? `남긴 자산 ${formatKrwMan(netWorthMan)}은 신탁 기금으로 정리되고 기억의 기록만 디지털 공간에 남았습니다.`
      : '물질적 유산보다 100년 넘게 살아낸 생생한 기억 자체가 다음 세대의 기록으로 남았습니다.';
  }
  if (endReason === 'retirement_60') {
    if (wealthBand === 'debt') {
      return '예순의 정산표에는 아직 갚아야 할 빚이 남아 있어 은퇴 뒤에도 검소한 생활이 이어집니다.';
    }
    if (wealthBand === 'under_1eok') {
      return '통장 잔고는 얇지만 연금과 소일거리를 곁들여 담담하게 예순 이후를 준비합니다.';
    }
    return `예순까지 모은 ${formatKrwMan(netWorthMan)}을 바탕으로 남은 노후의 시간을 직접 설계합니다.`;
  }
  if (wealthBand === 'debt') {
    return hasFamily
      ? '남긴 부채는 한정승인으로 정리되었고 가족들에게는 끝까지 버텨 낸 기억만 남았습니다.'
      : '크지 않은 짐과 부채 기록만 남기고 조용히 생의 장부를 덮었습니다.';
  }
  if (wealthBand === 'under_1eok') {
    if (hasChild) {
      return `소박한 살림(${formatKrwMan(netWorthMan)})이지만 평생 함께 나눈 식탁과 사진첩이 자녀의 기억으로 남았습니다.`;
    }
    if (hasSpouse) {
      return hasFlag('remarried')
        ? `소박한 살림(${formatKrwMan(netWorthMan)})이지만 함께 노후를 나눈 시간과 기억이 배우자 곁에 남았습니다.`
        : `소박한 살림(${formatKrwMan(netWorthMan)})이지만 평생 함께 나눈 시간과 기억이 배우자 곁에 남았습니다.`;
    }
    return '필요한 만큼만 쓰고 남기지 않은 가벼운 삶으로 마지막 인사를 건넸습니다.';
  }
  if (hasCharity) {
    return `남긴 자산 ${formatKrwMan(netWorthMan)} 가운데 일부를 장학과 이웃 나눔으로 환원하며 따뜻한 이름을 남겼습니다.`;
  }
  if (hasChild) {
    return hasFlag('twilight_divorce')
      ? `황혼 이혼 뒤 홀로 지켜 낸 ${formatKrwMan(netWorthMan)}과 삶의 기록이 자녀에게 고스란히 이어졌습니다.`
      : `남긴 ${formatKrwMan(netWorthMan)}의 자산과 삶의 원칙이 자녀와 가족의 다음 출발선으로 이어졌습니다.`;
  }
  if (hasSpouse) {
    if (hasFlag('jolhon_living')) {
      return `서로의 공간을 지키며 모아 둔 ${formatKrwMan(netWorthMan)}의 결실이 배우자와 가까운 가족에게 차분히 정리되었습니다.`;
    }
    if (hasFlag('remarried')) {
      return `남긴 ${formatKrwMan(netWorthMan)}의 결실은 새 가정을 함께 지킨 배우자와 가까운 가족에게 차분히 정리되었습니다.`;
    }
    return `남긴 ${formatKrwMan(netWorthMan)}의 결실은 평생 함께한 배우자와 가까운 가족에게 차분히 정리되었습니다.`;
  }
  if (hasPartner) {
    return `남긴 ${formatKrwMan(netWorthMan)}의 결실은 곁을 지켜 준 동반자와 가까운 이들에게 차분히 전해졌습니다.`;
  }
  if (hasFlag('divorced')) {
    return `이혼 뒤 홀로 다시 일군 ${formatKrwMan(netWorthMan)}의 결실과 기록을 남긴 채 담담히 여정을 마쳤습니다.`;
  }
  return `혼자 힘으로 일군 ${formatKrwMan(netWorthMan)}의 결실과 기록을 남긴 채 담담히 여정을 마쳤습니다.`;
}

function buildFamilyTrajectorySentence(state: LifeSimState): string {
  const hasFlag = (f: string) => state.flags.includes(f);
  if (hasFlag('twilight_divorce')) {
    if (hasFlag('remarried')) {
      return state.year >= 1991
        ? '재혼 뒤에도 황혼에 이혼과 자산 분할을 겪으며 홀로 노후를 다시 세웠습니다.'
        : '재혼 뒤에도 황혼에 이혼과 살림 정리를 겪으며 홀로 노후를 다시 세웠습니다.';
    }
    return state.year >= 1991
      ? '황혼에 이혼과 자산 분할을 겪은 뒤 홀로 노후를 다시 세웠습니다.'
      : '황혼에 이혼과 살림 정리를 겪은 뒤 홀로 노후를 다시 세웠습니다.';
  }
  if (hasFlag('jolhon_living')) {
    return state.year >= 2015
      ? '은퇴 이후에는 혼인을 유지한 채 졸혼으로 각자의 공간을 지키며 노후를 보냈습니다.'
      : '은퇴 이후에는 혼인을 유지한 채 따로 거처를 두고 각자의 노후를 보냈습니다.';
  }
  if (hasFlag('remarried')) {
    return '중년의 이혼을 건너 재혼으로 두 번째 가정을 꾸리며 삶의 균형을 다시 잡았습니다.';
  }
  if (hasFlag('divorced')) {
    if (hasFlag('has_child')) {
      return state.year >= 1995
        ? '이혼과 자산 분할의 고비를 넘긴 뒤 한부모로 아이와 가계를 다시 일으켰습니다.'
        : '이혼의 고비를 넘긴 뒤 홀로 아이를 키우며 가계를 다시 일으켰습니다.';
    }
    return state.year >= 1991
      ? '이혼과 자산 분할의 고비를 넘긴 뒤 혼자 힘으로 생활과 자산을 다시 세웠습니다.'
      : '이혼의 고비를 넘긴 뒤 혼자 힘으로 생활과 자산을 다시 세웠습니다.';
  }
  if (hasFlag('dink_couple') && hasFlag('married') && !hasFlag('has_child')) {
    return state.year >= 2000
      ? '자녀 없이 부부 둘만의 딩크 가계로 저축과 일상의 속도를 맞췄습니다.'
      : '자녀 없이 부부 둘만의 살림으로 저축과 일상의 속도를 맞췄습니다.';
  }
  if (hasFlag('cohabiting_partner') && !hasFlag('married')) {
    return '법적 혼인 대신 마음 맞는 동반자와 생활비를 나누며 유연한 일상을 지켰습니다.';
  }
  if (hasFlag('single_by_choice') && !hasFlag('married')) {
    return state.year >= 1995
      ? '비혼 1인 가구의 길을 택해 가벼운 고정비와 스스로의 리듬을 끝까지 지켰습니다.'
      : '홀로서기 자립의 길을 택해 가벼운 고정비와 스스로의 리듬을 끝까지 지켰습니다.';
  }
  if (hasFlag('married') && hasFlag('has_child')) {
    return '결혼과 육아의 무게를 함께 짊어지며 가정과 자산 사이의 균형을 맞춰 나갔습니다.';
  }
  if (hasFlag('married')) {
    return '반려자와 살림을 합쳐 두 사람의 현금흐름으로 인생의 고비를 건넜습니다.';
  }
  return '';
}

function buildNarrativeParagraphs(
  state: LifeSimState,
  endReason: LifeEndReason,
  netWorthMan: number,
  wealthBand: WealthBandId,
  lifeAxis: LifeAxisId,
): string[] {
  const cityLabel = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
  const tierShort = BIRTH_TIER_META[state.profile.birthTier].shortLabel;
  const habitText =
    state.childhoodHabits[0] ??
    state.ledger.activeRipples[state.ledger.activeRipples.length - 1]?.label ??
    '어린 시절의 소소한 일상 선택들이 성격을 빚어냈습니다';

  // Paragraph 1: Origin & Youth roots
  const charSubject = state.profile.characterName
    ? `${withParticle(state.profile.characterName, 'eunNeun')} `
    : '';
  const p1 = `${state.profile.birthYear}년 ${cityLabel}의 ${tierShort} 가정에서 ${charSubject}${state.profile.traitLabel} 기질로 태어났습니다. ${habitText.endsWith('다') ? `${habitText}.` : `${habitText}에서 시작된 태도가 평생의 선택 기준이 되었습니다.`}`;

  // Paragraph 2: Adult life, crises, everyday vs investor depth
  const depthTier = getInvestDepthTier(state.investDepth);
  const regionShort = REGION_META[state.currentRegion].shortLabel;
  const housingLabel = getAdaptiveHousingLabel(state.housing, state.year);
  const depthSentence =
    depthTier === 'everyday'
      ? '복잡한 시세판보다 일상과 가족, 당장의 살림을 챙기는 평범한 선택을 주로 이어 갔습니다.'
      : depthTier === 'practical'
        ? '본업과 생활의 균형을 맞추면서도 중요한 고비마다 저축과 자산 관리를 챙겼습니다.'
        : '투자 공부를 깊게 파고들며 경기 순환과 자산 배분으로 긴 시간의 복리를 시험했습니다.';
  const steadyPlaceSentence =
    state.career === 'retired'
      ? `${regionShort}의 ${housingLabel}에서 은퇴 이후의 일상을 단정하게 꾸리며 세월을 쌓았습니다.`
      : state.career === 'infant' || state.career === 'student'
        ? `${regionShort}의 ${housingLabel}에서 배움과 일상의 시간을 차근차근 쌓아 올렸습니다.`
        : `${regionShort}의 ${housingLabel}에서 ${state.careerTitle}의 자리를 지키며 꾸준히 세월을 쌓았습니다.`;
  const crisisSentence =
    state.crashesSurvived >= 2
      ? `살아가는 동안 ${state.crashesSurvived}차례의 큰 경제 충격을 정면으로 건너며 버티는 힘을 길렀습니다.`
      : state.flags.includes('survived_korean_war')
        ? '전쟁과 피난의 거친 세월을 살아남은 기억이 평생의 기준이 되었습니다.'
        : steadyPlaceSentence;
  const familySentence = buildFamilyTrajectorySentence(state);
  const statusProfile = deriveLifeStatusProfile(state);
  const statusSentence =
    state.age >= 25 && statusProfile.creditLabel && statusProfile.stanceLabel
      ? statusProfile.creditTone === 'prime'
        ? `${statusProfile.stanceLabel} 기조로 살림을 꾸리며 평생 ${statusProfile.creditLabel} 상태를 지켜 냈습니다.`
        : statusProfile.creditTone === 'warning' || statusProfile.creditTone === 'caution'
          ? `${statusProfile.stanceLabel} 선택을 이어 가는 동안 ${statusProfile.creditLabel} 부담과 씨름한 시기가 남았습니다.`
          : statusProfile.tiesTone === 'strong'
            ? `${statusProfile.stanceLabel} 흐름 속에서 주변과 가족의 신뢰를 두텁게 쌓아 올렸습니다.`
            : ''
      : '';
  const activeBonds = (state.relationships ?? []).filter(
    (m) => m.status === 'active' && m.closeness >= 72 && (m.id === 'partner' || m.id === 'friend' || m.id === 'mentor' || m.id === 'child'),
  );
  const strongestBond = [...activeBonds].sort((a, b) => b.closeness - a.closeness)[0];
  const bondSentence =
    state.age >= 25 && strongestBond
      ? `${strongestBond.roleLabel} ${withParticle(strongestBond.name, 'waGwa')} 나눈 깊은 신뢰가 긴 세월의 큰 힘이 되었습니다.`
      : '';
  const p2 = [depthSentence, familySentence, bondSentence, statusSentence, crisisSentence]
    .filter(Boolean)
    .join(' ');

  // Paragraph 3: Final chapter & truthful state (zero contradiction)
  let p3: string;
  if (endReason === 'retirement_60') {
    p3 =
      wealthBand === 'debt' || wealthBand === 'under_1eok'
        ? `60세의 문턱에서 최종 순자산 ${formatKrwMan(netWorthMan)}과 건강 ${state.stats.health}점, 행복 ${state.stats.happiness}점을 받아 들고 숨을 고르기로 했습니다.`
        : `60세 은퇴 갈림길에서 최종 순자산 ${formatKrwMan(netWorthMan)}과 건강 ${state.stats.health}점, 행복 ${state.stats.happiness}점으로 한 단락을 정리했습니다.`;
  } else if (endReason === 'cyber_transcendence') {
    p3 = `${state.year}년 ${state.age}세에 육신의 한계를 넘어 디지털 의식 전이를 택했습니다. ${LIFE_AXIS_LABELS[lifeAxis]}의 궤적을 끝까지 밀어붙인 드문 마무리입니다.`;
  } else if (state.age < 60) {
    p3 = `예기치 못한 고비가 일찍 찾아와 ${state.year}년 ${state.age}세로 기록이 멈췄습니다. 짧은 세월이었지만 ${state.turnCount}번의 선택마다 고민의 흔적이 고스란히 남아 있습니다.`;
  } else if (state.bioAugmentLevel >= 1) {
    p3 = `2056년 이후 열린 바이오 시술로 몸을 보수하며 ${state.year}년 ${state.age}세까지 긴 세월을 건넜습니다. 유지비와 건강의 균형을 저울질하며 유한한 생의 끝을 스스로 마주했습니다.`;
  } else if (wealthBand === 'debt') {
    p3 = `${state.year}년 ${state.age}세로 긴 삶을 닫는 순간까지 재무적 여유는 넉넉하지 못했지만, ${state.turnCount}번의 크고 작은 결정 속에 한 사람의 치열한 시간이 담겼습니다.`;
  } else {
    p3 = `${state.year}년 ${state.age}세에 이르러 순자산 ${formatKrwMan(netWorthMan)}, 행복 ${state.stats.happiness}점, 건강 ${state.stats.health}점으로 ${LIFE_AXIS_LABELS[lifeAxis]}의 한 평생을 차분히 마무리했습니다.`;
  }

  return [p1, p2, p3];
}

function hashSignature(raw: string): string {
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36);
}

export function composeOpenLifeEnding(
  state: LifeSimState,
  endReason: LifeEndReason,
): ComposedLifeEnding {
  const financialAssetsMan =
    state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
  const homeEquityMan = state.homeValueMan - state.mortgageDebtMan;
  const netWorthMan = financialAssetsMan + homeEquityMan - state.otherDebtMan;

  const wealthBand: WealthBandId = classifyWealthBand(netWorthMan);
  const lifeAxis: LifeAxisId = classifyLifeAxis(state, endReason, netWorthMan);
  const lifeAxisLabel = LIFE_AXIS_LABELS[lifeAxis];
  const lifespanLabel = buildLifespanLabel(state.age, endReason);

  const prefix = getEraPrefix(state);
  const trajectory = getTrajectoryClause(state, lifeAxis, wealthBand);
  const closure = getClosureNoun(state, endReason, lifeAxis, wealthBand);
  const title = `${prefix} ${trajectory} ${closure}`.replace(/\s+/g, ' ').trim();

  const subtitle = buildTruthfulSubtitle(state, endReason, netWorthMan, wealthBand);
  const paragraphs = buildNarrativeParagraphs(state, endReason, netWorthMan, wealthBand, lifeAxis);
  const legacyLine = buildLegacyLine(state, endReason, netWorthMan, wealthBand);

  const depthTier = getInvestDepthTier(state.investDepth);
  const depthTag =
    depthTier === 'everyday'
      ? '일상 중심 경로'
      : depthTier === 'practical'
        ? '생활 균형 경로'
        : '투자 심화 경로';

  const tags = [
    `${Math.floor(state.profile.birthYear / 10) * 10}년대생`,
    lifeAxisLabel,
    depthTag,
    lifespanLabel,
  ];

  const hasFlag = (f: string) => state.flags.includes(f);
  const familyKey = hasFlag('twilight_divorce')
    ? 'twilight_divorce'
    : hasFlag('jolhon_living')
      ? 'jolhon'
      : hasFlag('remarried')
        ? 'remarried'
        : hasFlag('divorced')
          ? 'divorced'
          : hasFlag('dink_couple') && hasFlag('married')
            ? 'dink'
            : hasFlag('cohabiting_partner') && !hasFlag('married')
              ? 'cohabit'
              : hasFlag('single_by_choice') && !hasFlag('married')
                ? 'single'
                : hasFlag('married') && hasFlag('has_child')
                  ? 'married_child'
                  : hasFlag('married')
                    ? 'married'
                    : 'solo';

  const sigInput = [
    state.profile.cohortId,
    state.profile.birthRegion,
    lifeAxis,
    wealthBand,
    endReason,
    Math.floor(state.age / 5) * 5,
    state.bioAugmentLevel,
    depthTier,
    familyKey,
    title,
  ].join('|');

  const statusProfile = deriveLifeStatusProfile(state);

  return {
    signature: `ol_${hashSignature(sigInput)}`,
    title,
    subtitle,
    paragraphs,
    legacyLine,
    lifespanLabel,
    lifeAxis,
    lifeAxisLabel,
    wealthBand,
    tags,
    ...(statusProfile.isAdult
      ? {
          statusSnapshot: {
            relationshipLabel: statusProfile.relationshipLabel,
            creditLabel: statusProfile.creditLabel,
            stanceLabel: statusProfile.stanceLabel,
            ties: statusProfile.ties,
            credit: statusProfile.credit,
          },
        }
      : {}),
  };
}
