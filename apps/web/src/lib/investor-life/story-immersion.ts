import { OPENING_EVENT_IDS } from './birth.js';
import { getAdaptiveCityLabel } from './era-context.js';
import type {
  BirthProfile,
  LifeEventDefinition,
  LifeSimState,
  YearlyMarketData,
} from './types.js';

export interface LifeCast {
  friend: string;
  /** Friend name with casual Korean vocative 이 appended when ending in a final consonant (e.g. 지연 -> 지연이, 민수 -> 민수) */
  friendCall: string;
  mentor: string;
  partner: string;
  /** Polite partner reference ending in 씨 (gender-neutral, no final consonant) */
  partnerTitle: string;
}

export interface LifeChapterInfo {
  index: number;
  label: string;
  subtitle: string;
}

export type EventAtmosphere = 'crisis' | 'milestone' | 'calm';

export interface ResultBeatPayload {
  eventId?: string;
  year: number;
  age: number;
  fromAge: number;
  toAge: number;
  toYear: number;
  yearsElapsed: number;
  headlineTag: string;
  eventTitle: string;
  choiceLabel: string;
  outcomeText: string;
  netWorthDeltaMan: number;
  choiceNetWorthDeltaMan?: number;
  marketCompoundDeltaMan?: number;
  cashflowDeltaMan?: number;
  incomeDeltaMan?: number;
  livingCostDeltaMan?: number;
  fromYear?: number;
  isSameYearChain?: boolean;
  statDeltas: LifeSimState['lastStatDeltas'];
  tone: 'positive' | 'negative' | 'neutral';
}

const CAST_POOLS = {
  early: {
    friends: ['영호', '철수', '복남', '순자', '영숙', '옥순'],
    mentors: ['김 과장', '박 주임', '이 계장', '최 반장'],
    partners: {
      male: ['성철', '영식', '판수', '기남'],
      female: ['영자', '순이', '정자', '춘자'],
    },
  },
  mid: {
    friends: ['영수', '성호', '미숙', '정희', '광수', '명숙'],
    mentors: ['김 부장', '이 차장', '박 과장', '정 선배'],
    partners: {
      male: ['경호', '재철', '성민', '병호'],
      female: ['정숙', '미경', '은숙', '미선'],
    },
  },
  modern: {
    friends: ['민수', '현우', '지연', '수진', '태훈', '유진'],
    mentors: ['강 선배', '윤 팀장', '서 과장', '한 선배'],
    partners: {
      male: ['준호', '동현', '승우', '민재'],
      female: ['지혜', '수현', '소연', '은지'],
    },
  },
  young: {
    friends: ['서준', '도윤', '지우', '하윤', '시우', '수아'],
    mentors: ['박 선배', '정 팀장', '최 팀장', '임 선배'],
    partners: {
      male: ['예준', '유준', '시현', '이준'],
      female: ['민서', '지민', '서연', '채원'],
    },
  },
} as const;

export function hasHangulBatchim(word: string): boolean {
  const trimmed = word.trim();
  if (!trimmed) return false;
  const code = trimmed.charCodeAt(trimmed.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
}

export function withParticle(
  word: string,
  kind: 'iGa' | 'eunNeun' | 'eulReul' | 'waGwa' | 'euroRo',
): string {
  const trimmed = word.trim();
  if (!trimmed) return word;
  const code = trimmed.charCodeAt(trimmed.length - 1);
  const isHangul = code >= 0xac00 && code <= 0xd7a3;
  const jong = isHangul ? (code - 0xac00) % 28 : 0;
  const batchim = jong !== 0;
  if (kind === 'iGa') return `${word}${batchim ? '이' : '가'}`;
  if (kind === 'eunNeun') return `${word}${batchim ? '은' : '는'}`;
  if (kind === 'eulReul') return `${word}${batchim ? '을' : '를'}`;
  if (kind === 'euroRo') return `${word}${batchim && jong !== 8 ? '으로' : '로'}`;
  return `${word}${batchim ? '과' : '와'}`;
}

function hashUint(seed: number, salt: number): number {
  let x = (seed ^ salt) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

/**
 * Deterministically derives era-authentic recurring characters (childhood friend,
 * workplace mentor, and spouse/partner) from birth profile seed & birth year.
 */
export function deriveLifeCast(
  profile: Pick<BirthProfile, 'seed' | 'birthYear' | 'avatar'>,
): LifeCast {
  const pool =
    profile.birthYear < 1950
      ? CAST_POOLS.early
      : profile.birthYear < 1975
        ? CAST_POOLS.mid
        : profile.birthYear < 1995
          ? CAST_POOLS.modern
          : CAST_POOLS.young;

  const friend: string = pool.friends[hashUint(profile.seed, 0x11a7) % pool.friends.length]!;
  const mentor: string = pool.mentors[hashUint(profile.seed, 0x29c3) % pool.mentors.length]!;
  const partnerPool: readonly string[] =
    profile.avatar?.gender === 'male'
      ? pool.partners.female
      : profile.avatar?.gender === 'female'
        ? pool.partners.male
        : [...pool.partners.female, ...pool.partners.male];
  const partner: string = partnerPool[hashUint(profile.seed, 0x43f1) % partnerPool.length]!;

  const friendCall = hasHangulBatchim(friend) ? `${friend}이` : friend;
  return {
    friend,
    friendCall,
    mentor,
    partner,
    partnerTitle: `${partner} 씨`,
  };
}

export const LIFE_CHAPTERS: readonly LifeChapterInfo[] = [
  { index: 1, label: '제1장 유년과 성장', subtitle: '세상을 처음 배우며 바탕을 다지는 시절' },
  { index: 2, label: '제2장 사회 초년', subtitle: '첫 월급과 종잣돈으로 길을 여는 시절' },
  { index: 3, label: '제3장 가정과 전성기', subtitle: '일과 가족, 자산의 무게가 커지는 시절' },
  { index: 4, label: '제4장 노후의 문턱', subtitle: '쌓아 온 삶을 정리하고 다음 장을 준비하는 시절' },
  { index: 5, label: '제5장 백세의 시간', subtitle: '은퇴 이후의 현금흐름과 건강을 지키는 시절' },
] as const;

export function getLifeChapter(age: number): LifeChapterInfo {
  if (age < 20) return LIFE_CHAPTERS[0]!;
  if (age < 30) return LIFE_CHAPTERS[1]!;
  if (age < 50) return LIFE_CHAPTERS[2]!;
  if (age <= 60) return LIFE_CHAPTERS[3]!;
  return LIFE_CHAPTERS[4]!;
}

export function isNewChapterEntry(state: LifeSimState): boolean {
  if (state.turnCount === 0) return true;
  const prevAge = state.lastTransition?.fromAge;
  if (prevAge === undefined) return false;
  return getLifeChapter(prevAge).index !== getLifeChapter(state.age).index;
}

const CRISIS_EVENT_ID_PATTERN =
  /(?:crash|imf|gfc|war|margin_call|bankruptcy|layoff|hospitalization|divorce|shock|death_valley|burnout|slump|reverse_crisis|whipsaw|reckoning|drawdown|hardship|ailment)/;

const MILESTONE_EVENT_ID_SET = new Set<string>([
  ...OPENING_EVENT_IDS,
  'career_23_first_job_branch',
  'life_29_marriage_decision',
  'market_fire_10eok_offer',
  'life_60_retirement_crossroad',
  'arc_startup_s4_settlement',
  'arc_realestate_s3_climax',
  'arc_global_s4_verdict',
  'arc_corporate_s4_landing',
  'arc_leverage_s4_aftermath',
  'arc_family_s3_closure',
  'arc_side_s4_harvest',
  'arc_div_s3_paycheck',
  'arc_pivot_s3_second_act',
  'arc_val_s3_verdict',
]);

export function detectEventAtmosphere(
  state: LifeSimState,
  event: LifeEventDefinition,
  market: YearlyMarketData,
): EventAtmosphere {
  if (
    event.isCrisisSubStep ||
    event.isMortalityCrisis ||
    CRISIS_EVENT_ID_PATTERN.test(event.id) ||
    (market.regime === 'crash' && event.category === 'market')
  ) {
    return 'crisis';
  }
  if (MILESTONE_EVENT_ID_SET.has(event.id)) {
    return 'milestone';
  }
  if (
    state.otherDebtMan >= 4000 &&
    state.cashMan < 500 &&
    event.category === 'market'
  ) {
    return 'crisis';
  }
  return 'calm';
}

const SCHEDULED_FORESHADOW_MAP: Record<string, (year: number) => string | null> = {
  arc_startup_s2_crunch: (y) => (y < 2010 ? '신설 사업체 자금 고비 다가옴' : '창업 3년 차 자금 시험대 다가옴'),
  arc_startup_s3_inflection: () => '사업 확장과 매각 갈림길 다가옴',
  arc_startup_s4_settlement: () => '창업 최종 결산 앞두고 있음',
  arc_realestate_s2_shock: () => '보유 주택 금리 변동 시험대 다가옴',
  arc_realestate_s3_climax: () => '부동산 보유와 매도 최종 결산 다가옴',
  arc_global_s2_visa: () => '해외 체류 신분과 정착 분기 다가옴',
  arc_global_s3_roots: () => '해외 정착과 귀국 갈림길 다가옴',
  arc_global_s4_verdict: () => '해외 경력 최종 결산 앞두고 있음',
  arc_corporate_s2_reorg: () => '회사 조직 개편과 승진 심사 다가옴',
  arc_corporate_s3_vetting: () => '핵심 보직 인사 검증 앞두고 있음',
  arc_corporate_s4_landing: () => '임원 커리어 최종 갈림길 다가옴',
  arc_leverage_s2_whipsaw: () => '집중 투자 변동성 시험대 다가옴',
  arc_leverage_s3_reckoning: () => '고위험 집중 투자 분수령 다가옴',
  arc_leverage_s4_aftermath: () => '집중 투자 최종 청산 앞두고 있음',
  arc_family_s2_strain: () => '가족 돌봄 비용과 시간 부담 누적 중',
  arc_family_s3_closure: () => '가족 돌봄 장기 정리 시점 다가옴',
  arc_side_s2_conflict: () => '본업과 부업 병행 한계 다가옴',
  arc_side_s3_independence: () => '부업 독립 전환 갈림길 다가옴',
  arc_side_s4_harvest: () => '부업 사업화 최종 결산 앞두고 있음',
  arc_div_s2_yield_trap: () => '배당 자산 옥석 가리기 시점 다가옴',
  arc_div_s3_paycheck: () => '배당 현금흐름 완성 점검 다가옴',
  arc_pivot_s2_exam_wall: () => '직무 전환 자격 시험 고비 다가옴',
  arc_pivot_s3_second_act: () => '새 커리어 안착 최종 판가름 다가옴',
  arc_val_s2_drawdown: () => '장기 보유 기업 주가 시험대 다가옴',
  arc_val_s3_verdict: () => '장기 가치투자 최종 성적표 다가옴',
  life_32_childbirth_choice: () => '자녀 계획과 가계 설계 갈림길 다가옴',
  hist_family_childbirth_choice: (y) =>
    y <= 1974 ? '자녀 계획과 가계 살림 갈림길 다가옴' : null,
  life_46_remarriage_rebuild_crossroad: () => '이혼 후 홀로서기와 재혼 분기 다가옴',
  youth_17_mock_investing: (y) =>
    y < 1975 ? '경제 동아리 결산 시점 다가옴' : '모의 투자 결산 시점 다가옴',
};

export const SCHEDULED_FORESHADOW_KEYS: readonly string[] = Object.keys(SCHEDULED_FORESHADOW_MAP);

/**
 * Returns a single concise foreshadowing line for active multi-chapter arcs or pending recovery flows.
 */
export function deriveActiveForeshadowing(state: LifeSimState): string | null {
  if (state.pendingBankruptcyRehab) {
    return '채무조정과 재기 절차 진행 중';
  }
  if (state.scheduledEvents.length > 0) {
    const sorted = [...state.scheduledEvents].sort((a, b) => a.targetAge - b.targetAge);
    for (const entry of sorted) {
      if (state.currentEvent && state.currentEvent.id === entry.eventId) continue;
      if (entry.maxAge < state.age || state.seenEventIds.includes(entry.eventId)) continue;
      const resolver = SCHEDULED_FORESHADOW_MAP[entry.eventId];
      if (resolver) {
        const base = resolver(state.year);
        if (!base) continue;
        const yearsLeft = Math.max(1, entry.targetAge - state.age);
        return yearsLeft <= 2 ? `${base} (곧 분기)` : base;
      }
    }
  }
  return null;
}

/**
 * Generates a natural, era-safe 1-sentence memory callback connecting the player's
 * lived history (hometown, recurring cast, past crashes, career moves, or family)
 * to the current event. Returns null when no strong contextual tie exists so it stays fresh.
 */
export function deriveEventMemoryLine(
  state: LifeSimState,
  event: LifeEventDefinition,
  market: YearlyMarketData,
): string | null {
  const id = event.id;
  if (id.startsWith('opening_0_')) return null;

  const cast = deriveLifeCast(state.profile);
  const livePartnerName =
    state.relationships?.find((m) => m.id === 'partner' && m.status === 'active')?.name ??
    cast.partnerTitle;
  const birthCity = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
  const hasFlag = (f: string) => state.flags.includes(f);

  // 1. Recurring childhood friend callbacks (events where description does not already name another speaker)
  if (id === 'life_33_class_reunion_compare') {
    return `어릴 적 ${birthCity} 시절부터 알고 지낸 단짝 ${withParticle(cast.friendCall, 'iGa')} 먼저 말을 꺼냈습니다.`;
  }
  if (id === 'market_scam_unlisted_coin' && (hasFlag('scam_cautious') || state.scamsDodged > 0)) {
    return '예전에도 솔깃한 제안을 한 발 물러서 살폈던 경험이 먼저 떠오릅니다.';
  }
  if (id === 'life_31_friend_money_borrow' || id === 'arc_startup_s1_founding') {
    const tenure = state.age >= 38 ? '수십 년' : '오랜 세월';
    return `${birthCity} 시절부터 ${tenure} 인연을 이어 온 사이라 계산기만으로 쉽게 끊기 어렵습니다.`;
  }

  // 2. Workplace mentor callbacks
  if (
    state.career !== 'retired' &&
    (id === 'career_27_salary_negotiation' ||
      id === 'career_29_headhunter_scout' ||
      id === 'arc_corporate_s1_faction')
  ) {
    if (hasFlag('moved_to_seoul')) {
      return `${birthCity}에서 상경해 자리 잡은 뒤로 호흡을 맞춰 온 ${withParticle(cast.mentor, 'iGa')} 이번 결정을 유심히 지켜보고 있습니다.`;
    }
    return `일터에서 오랫동안 호흡을 맞춰 온 ${withParticle(cast.mentor, 'iGa')} 조용히 의중을 물어 왔습니다.`;
  }
  if (state.career !== 'retired' && id === 'career_31_mentor_ceo_talk') {
    return hasFlag('job_hopper')
      ? '여러 일터를 거치며 쌓은 평판 덕분에 찾아온 자리입니다.'
      : '한자리에서 꾸준히 쌓아 온 신뢰가 큰 기회로 돌아왔습니다.';
  }

  // 3. Spouse / family callbacks
  if (hasFlag('married') && id === 'senior_65_twilight_divorce_jolhon') {
    return `배우자 ${withParticle(livePartnerName, 'waGwa')} 긴 세월을 돌아보며 남은 노년의 거리를 진지하게 마주합니다.`;
  }
  if (hasFlag('married') && id === 'life_55_child_wedding_help') {
    return `배우자 ${withParticle(livePartnerName, 'waGwa')} 자녀의 새 출발을 응원하면서도 노후 여력을 함께 계산해 봅니다.`;
  }
  if (
    hasFlag('married') &&
    (id === 'life_32_childbirth_choice' ||
      id === 'life_37_child_education_cost' ||
      id === 'life_44_family_quality_time' ||
      id === 'life_48_child_univ_tuition')
  ) {
    const planWord = state.year < 1950 ? '살림과 앞으로의 계획을' : '가계부와 앞으로의 계획을';
    return `배우자 ${withParticle(livePartnerName, 'waGwa')} 식탁에 마주 앉아 ${planWord} 함께 펼쳐 놓았습니다.`;
  }
  if (id === 'life_40_midlife_divorce_crossroad') {
    return `${birthCity}에서 시작해 함께 살림을 꾸려 온 세월이 머릿속을 스쳐 지나갑니다.`;
  }

  // 4. Hometown / regional roots callbacks
  if (id === 'career_24_regional_vs_seoul_job' || id === 'life_32_hometown_return_talk') {
    return `${birthCity}에서 보낸 세월과 앞으로의 생활비를 머릿속으로 저울질해 봅니다.`;
  }

  // 5. Scheduled multi-chapter arc follow-up callbacks (precede generic market regime lines so market-category arcs keep their own progression memory)
  if (event.isScheduledOnly && id.startsWith('arc_')) {
    const arcPrefix = id.match(/^(arc_[a-z]+_)/)?.[1];
    const prevArcEntry = arcPrefix
      ? state.chronicle.find(
          (entry) =>
            entry.eventId.startsWith(arcPrefix) &&
            entry.eventId !== id &&
            entry.age < state.age,
        )
      : undefined;
    if (prevArcEntry) {
      return `${prevArcEntry.age}세에 내린 결정이 몇 해의 시간을 건너 본격적인 시험대에 올랐습니다.`;
    }
    return '몇 해 전 선택해 둔 흐름이 이제 본격적인 결과로 돌아올 차례입니다.';
  }

  // 6. Market crash / investing history callbacks
  if (
    event.category === 'market' &&
    (market.regime === 'crash' ||
      market.regime === 'correction' ||
      market.regime === 'rate_shock')
  ) {
    if (state.crashesSurvived >= 2) {
      return `이미 큰 하락장을 ${state.crashesSurvived}번 건너온 기억이 흔들리는 장세 앞에서 다시 떠오릅니다.`;
    }
    if (hasFlag('childhood_shareholder') && state.age >= 22) {
      return state.profile.birthYear + 10 >= 1975
        ? '열 살 세뱃돈으로 처음 주식 1주를 사던 날의 기억이 아직도 남아 있습니다.'
        : '열 살 설날 세뱃돈을 처음 따로 모아 두던 날의 기억이 아직도 남아 있습니다.';
    }
    if (state.lowestNetWorthMan <= -2000 && state.age >= 26) {
      return '한때 마이너스 순자산으로 빚에 쫓기던 시절의 기억이 경계심을 깨웁니다.';
    }
  }

  // 7. Retirement / senior crossroads callbacks
  if (id === 'life_60_retirement_crossroad') {
    const hasCurrentSpouse =
      hasFlag('married') && !hasFlag('twilight_divorce') && !hasFlag('jolhon_living');
    const partnerClause = hasCurrentSpouse ? `배우자 ${withParticle(livePartnerName, 'waGwa')} ` : '';
    if (state.career === 'retired' || /은퇴/.test(state.careerTitle)) {
      return `${birthCity}에서 시작해 ${partnerClause}일찍이 일터를 내려놓고 예순 해의 갈림길에 섰습니다.`;
    }
    return `${birthCity}에서 시작해 ${partnerClause}${withParticle(state.careerTitle, 'euroRo')} 달려온 예순 해의 갈림길입니다.`;
  }
  if (id === 'senior_85_longevity_budget') {
    return `오랜 세월 알고 지낸 ${withParticle(cast.friendCall, 'waGwa')} 안부를 나누던 무렵 찾아온 고민입니다.`;
  }

  // 8. Early adulthood childhood-habit callback on first job or first bonus
  if (
    (id === 'career_23_first_job_branch' || id === 'career_25_first_bonus') &&
    state.childhoodHabits.length > 0
  ) {
    return '어린 시절부터 몸에 밴 습관이 사회 초년의 첫 선택 앞에서도 고개를 듭니다.';
  }

  return null;
}

const BEAT_TRIGGER_EVENT_PREFIXES = [
  'arc_startup_s4_',
  'arc_realestate_s3_',
  'arc_global_s4_',
  'arc_corporate_s4_',
  'arc_leverage_s4_',
  'arc_family_s3_',
  'arc_side_s4_',
  'arc_div_s3_',
  'arc_pivot_s3_',
  'arc_val_s3_',
  'crisis_',
];

const BEAT_TRIGGER_EVENT_IDS = new Set<string>([
  'career_23_first_job_branch',
  'life_29_marriage_decision',
  'life_40_midlife_divorce_crossroad',
  'life_40_critical_hospitalization',
  'life_60_retirement_crossroad',
  'market_margin_call_crisis',
  'market_fire_10eok_offer',
  'senior_65_twilight_divorce_jolhon',
  'cyber_2056_longevity_clinic',
]);

/**
 * Decides whether the just-completed turn warrants a brief interactive "result beat"
 * pause so players actually feel major inflection outcomes instead of immediately
 * jumping to the next card. Fires roughly 5~8 times across a full 50-turn life.
 */
export function buildResultBeatIfMajor(
  prevState: LifeSimState,
  nextState: LifeSimState,
): ResultBeatPayload | null {
  if (nextState.phase !== 'playing' || !nextState.lastTransition) return null;
  const latestEntry = nextState.chronicle[0];
  if (!latestEntry) return null;

  const tr = nextState.lastTransition;
  const prevEvId = latestEntry.eventId;
  if (prevEvId.startsWith('hub_') || prevEvId === 'time_advance') return null;

  const isSameYearCrisis =
    tr.yearsElapsed === 0 && nextState.turnMode === 'event' && nextState.currentEvent !== null;
  const isMajorEvent =
    BEAT_TRIGGER_EVENT_IDS.has(prevEvId) ||
    BEAT_TRIGGER_EVENT_PREFIXES.some((p) => prevEvId.startsWith(p));
  const choiceDelta = tr.choiceNetWorthDeltaMan ?? tr.netWorthDeltaMan;
  const isBigNetWorthSwing =
    prevState.age >= 20 &&
    (Math.abs(choiceDelta) >= 4500 || Math.abs(tr.netWorthDeltaMan) >= 14000);
  const isBioUpgrade = nextState.bioAugmentLevel > prevState.bioAugmentLevel;
  const isHomeChange = prevState.housing !== 'owner' && nextState.housing === 'owner';

  if (
    !isSameYearCrisis &&
    !isMajorEvent &&
    !isBigNetWorthSwing &&
    !isBioUpgrade &&
    !isHomeChange
  ) {
    return null;
  }

  const statSum =
    tr.statDeltas.career +
    tr.statDeltas.literacy +
    tr.statDeltas.happiness +
    tr.statDeltas.health;
  const marketDelta = tr.marketCompoundDeltaMan ?? 0;
  const nwDelta = tr.netWorthDeltaMan;
  const tone: ResultBeatPayload['tone'] =
    nwDelta <= -4500
      ? choiceDelta >= 2500
        ? 'neutral'
        : 'negative'
      : nwDelta >= 4500
        ? choiceDelta <= -2500 || statSum <= -6
          ? 'neutral'
          : 'positive'
        : choiceDelta <= -2500
          ? 'negative'
          : choiceDelta >= 2500
            ? 'positive'
            : statSum <= -6 && choiceDelta <= 0
              ? 'negative'
              : statSum >= 8 && choiceDelta >= 0
                ? 'positive'
                : 'neutral';

  const fallbackHeadlineTag = isSameYearCrisis
    ? '긴급 연속 분기'
    : isHomeChange
      ? '내 집 마련'
      : isBioUpgrade
        ? '생체 연장 전환'
        : tone === 'negative'
          ? choiceDelta <= -2500 && nwDelta < 0
            ? '큰 자산 충격'
            : marketDelta <= -4000 && nwDelta < 0
              ? '장세 자산 충격'
              : '거친 전환점'
          : tone === 'positive'
            ? choiceDelta >= 2500 && nwDelta > 0
              ? '큰 자산 도약'
              : marketDelta >= 4000 && nwDelta > 0
                ? '시장 복리 도약'
                : '인생 전환점'
            : '인생 전환점';

  return {
    eventId: prevEvId,
    year: latestEntry.year,
    age: latestEntry.age,
    fromAge: tr.fromAge,
    toAge: tr.toAge,
    fromYear: tr.fromYear,
    toYear: tr.toYear,
    yearsElapsed: tr.yearsElapsed,
    headlineTag: latestEntry.milestoneTag ?? fallbackHeadlineTag,
    eventTitle: latestEntry.eventTitle,
    choiceLabel: tr.choiceLabel,
    outcomeText: tr.outcomeText,
    netWorthDeltaMan: tr.netWorthDeltaMan,
    choiceNetWorthDeltaMan: tr.choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: tr.marketCompoundDeltaMan,
    cashflowDeltaMan: tr.cashflowDeltaMan,
    incomeDeltaMan: tr.incomeDeltaMan,
    livingCostDeltaMan: tr.livingCostDeltaMan,
    isSameYearChain: isSameYearCrisis,
    statDeltas: tr.statDeltas,
    tone,
  };
}
