import { BIRTH_TIER_META, formatKrwMan, nextRandom } from './birth.js';
import {
  clamp,
  cleanMan,
  type HubActionResolution,
  type HubEventEligibilityFn,
} from './hub-actions-shared.js';
import {
  deriveSecondPartnerTitle,
  getRelationCloseness,
  getRelationshipById,
} from './relationships.js';
import { deriveLifeStatusProfile } from './status-axes.js';
import { withParticle } from './story-immersion.js';
import type { HubActionView, LifeSimState } from './types.js';

export function resolveRelationsOrGrowthHubAction(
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
  const { year, age } = state;
  const friendClose = getRelationCloseness(state.relationships, 'friend');
  const partner = getRelationshipById(state.relationships, 'partner');
  const friend = getRelationshipById(state.relationships, 'friend');
  const mentor = getRelationshipById(state.relationships, 'mentor');
  const child = getRelationshipById(state.relationships, 'child');

  switch (view.id) {
    // =========================================================================
    // AXIS 3: RELATIONSHIPS
    // =========================================================================
    case 'rel_care_mother': {
      const cost = state.cashMan >= 130 ? -70 : 0;
      const nextClose = (getRelationshipById(state.relationships, 'mother')?.closeness ?? 60) + 13;
      return {
        axis: 'relations',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        feedTitle: '어머니와의 시간',
        feedTone: 'positive',
        effect: {
          cashDeltaMan: cost,
          statsDelta: { happiness: 3, health: 1 },
          relationshipDeltas: { mother: 13 },
          addFlags: nextClose >= 85 ? ['family_care_pillar'] : undefined,
          outcomeText: '어머니와 따뜻한 식사를 함께하며 서로의 안부를 챙겼습니다. 마음이 한결 든든해집니다.',
        },
      };
    }

    case 'rel_care_father': {
      const cost = state.cashMan >= 130 ? -70 : 0;
      return {
        axis: 'relations',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        feedTitle: '아버지와의 대화',
        feedTone: 'positive',
        effect: {
          cashDeltaMan: cost,
          statsDelta: { happiness: 3, literacy: 1 },
          relationshipDeltas: { father: 13 },
          outcomeText: '아버지와 오래 이야기를 나누며 세월을 건너온 어른의 조언을 마음에 새겼습니다.',
        },
      };
    }

    case 'rel_hangout_friend': {
      const cost = state.cashMan >= 120 ? -60 : 0;
      const bonusTip = friendClose >= 74 && roll() < 0.35;
      const friendName = friend?.name ?? '친구';
      return {
        axis: 'relations',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        feedTitle: `단짝 ${withParticle(friendName, 'waGwa')} 만남`,
        feedTone: 'positive',
        effect: {
          cashDeltaMan: cost,
          statsDelta: { happiness: 4, career: bonusTip ? 3 : 0, literacy: bonusTip ? 2 : 0 },
          relationshipDeltas: { friend: 13 },
          outcomeText: bonusTip
            ? `단짝 ${withParticle(friendName, 'waGwa')} 밤늦도록 이야기하다가 업계 흐름과 알짜 정보를 얻어 왔습니다.`
            : `단짝 ${withParticle(friendName, 'waGwa')} 속 편히 웃고 떠들며 쌓였던 스트레스를 말끔히 풀었습니다.`,
        },
      };
    }

    case 'rel_meet_mentor': {
      const cost = state.cashMan >= 100 ? -50 : 0;
      const mentorName = mentor?.name ?? (year < 1975 ? '선배' : '멘토');
      return {
        axis: 'relations',
        actionLabel: view.label,
        eventCategory: 'career',
        nextRngState: rng,
        feedTitle: `${mentorName}의 조언`,
        feedTone: 'positive',
        effect: {
          cashDeltaMan: cost,
          statsDelta: { career: 4, literacy: 2, happiness: 1 },
          relationshipDeltas: { mentor: 14 },
          outcomeText:
            year < 1975
              ? `${withParticle(mentorName, 'waGwa')} 일터 고민을 나누며 앞으로 앞길을 어떻게 풀지 뚜렷한 조언을 들었습니다.`
              : `${withParticle(mentorName, 'waGwa')} 일터 고민을 나누며 앞으로 커리어를 어떻게 풀지 뚜렷한 조언을 들었습니다.`,
        },
      };
    }

    case 'rel_find_partner': {
      const cost = state.cashMan >= 150 ? -90 : 0;
      const isFreshAfterDivorce = partner?.status === 'estranged';
      const nextPartnerName = isFreshAfterDivorce
        ? deriveSecondPartnerTitle(state.profile, partner.name)
        : partner?.name ?? '좋은 인연';
      return {
        axis: 'relations',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        activateRelation: {
          id: 'partner',
          initialCloseness: 60,
          roleLabel: '연인',
          name: isFreshAfterDivorce ? nextPartnerName : undefined,
        },
        feedTitle: '새로운 인연 시작',
        feedTone: 'positive',
        effect: {
          cashDeltaMan: cost,
          statsDelta: { happiness: 7 },
          removeFlags: ['single_by_choice'],
          rippleLabel: `${withParticle(nextPartnerName, 'waGwa')} 새로운 인연을 시작함`,
          outcomeText: `마음이 잘 통하는 ${withParticle(nextPartnerName, 'eulReul')} 만나 설레는 만남을 시작했습니다.`,
        },
      };
    }

    case 'rel_date_partner': {
      const cost = state.cashMan >= 180 ? -100 : 0;
      const isMarried = state.flags.includes('married');
      const partnerName = partner?.name ?? (isMarried ? '배우자' : '연인');
      return {
        axis: 'relations',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        feedTitle: isMarried
          ? '부부의 저녁 시간'
          : year < 1960
            ? '연인과 산책 시간'
            : '연인과 데이트',
        feedTone: 'positive',
        effect: {
          cashDeltaMan: cost,
          statsDelta: { happiness: 4, health: 1 },
          relationshipDeltas: { partner: 13 },
          removeFlags: ['spouse_conflict_strained'],
          outcomeText: isMarried
            ? `${withParticle(partnerName, 'waGwa')} 식탁에 마주 앉아 웃으며 서로의 고단함을 다독였습니다.`
            : `${withParticle(partnerName, 'waGwa')} 즐거운 시간을 보내며 서로에 대한 믿음이 한층 깊어졌습니다.`,
        },
      };
    }

    case 'rel_propose_marriage': {
      const weddingEvId = year >= 1975 ? 'life_29_marriage_decision' : 'hist_general_family_wedding';
      const canOpenWeddingCard =
        canTriggerEvent !== undefined
          ? canTriggerEvent(weddingEvId)
          : !state.seenEventIds.includes(weddingEvId) &&
            !state.flags.includes('single_by_choice') &&
            !state.flags.includes('divorced') &&
            ((year >= 1975 && age >= 27 + (Math.abs(state.profile.seed) % 7) && age <= 38) ||
              (year < 1975 && age >= 21 + (Math.abs(state.profile.seed) % 6) && age <= 34));
      if (canOpenWeddingCard) {
        const partnerName = partner?.name ?? '연인';
        return {
          axis: 'relations',
          actionLabel: view.label,
          eventCategory: 'life',
          nextRngState: rng,
          triggerEventId: weddingEvId,
          feedTitle: '결혼 이야기 시작',
          feedTone: 'positive',
          effect: {
            statsDelta: { happiness: 3 },
            relationshipDeltas: { partner: 6 },
            outcomeText: `${withParticle(partnerName, 'waGwa')} 평생을 함께할 결심을 나누고 구체적인 결혼 계획을 세우기 시작했습니다.`,
          },
        };
      }
      const weddingCost = state.cashMan >= 1100 ? -850 : state.cashMan >= 400 ? -250 : 0;
      const spouseIncomeAdd = year < 1975 ? 950 : 1550;
      const spouseName = partner?.name ?? '배우자';
      return {
        axis: 'relations',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        activateRelation: { id: 'partner', initialCloseness: 84, roleLabel: '배우자' },
        feedTitle: '결혼과 새 가정',
        feedTone: 'positive',
        effect: {
          cashDeltaMan: weddingCost,
          incomeDeltaMan: spouseIncomeAdd,
          livingCostDeltaMan: 180,
          statsDelta: { happiness: 10, health: 2, literacy: 2 },
          addFlags: state.flags.includes('divorced') ? ['married', 'remarried'] : ['married'],
          removeFlags: ['single_by_choice'],
          milestoneTag: '결혼과 가계 합치기',
          rippleLabel: `${withParticle(spouseName, 'waGwa')} 결혼해 두 사람의 살림을 합침`,
          outcomeText: `${withParticle(spouseName, 'waGwa')} 백년가약을 맺고 두 사람의 소득과 삶을 하나로 합쳤습니다.`,
        },
      };
    }

    case 'rel_plan_child': {
      const childName = child?.name ?? '아이';
      return {
        axis: 'relations',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        activateRelation: { id: 'child', initialCloseness: 86, roleLabel: '자녀' },
        feedTitle: '새 식구 맞이',
        feedTone: 'positive',
        effect: {
          livingCostDeltaMan: 260,
          cashDeltaMan: state.cashMan >= 450 ? -280 : 0,
          statsDelta: { happiness: 11, health: -2 },
          relationshipDeltas: { partner: 8 },
          addFlags: ['has_child'],
          removeFlags: ['dink_couple'],
          milestoneTag: '자녀 출산',
          rippleLabel: `자녀 ${withParticle(childName, 'eulReul')} 맞이하며 가정의 무게와 기쁨이 커짐`,
          outcomeText: `새 식구 ${childName}의 울음소리가 집안을 채우며 삶의 중심이 새로 쓰였습니다.`,
        },
      };
    }

    case 'rel_care_child': {
      const cost = state.cashMan >= 150 ? -90 : 0;
      const childName = child?.name ?? '아이';
      return {
        axis: 'relations',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        feedTitle: `자녀 ${withParticle(childName, 'waGwa')} 시간`,
        feedTone: 'positive',
        effect: {
          cashDeltaMan: cost,
          statsDelta: { happiness: 4, health: 1 },
          relationshipDeltas: { child: 14 },
          outcomeText: `자녀 ${withParticle(childName, 'waGwa')} 눈을 맞추며 나눈 시간이 어떤 숫자보다 큰 보람으로 남았습니다.`,
        },
      };
    }

    // =========================================================================
    // AXIS 4: GROWTH & CHALLENGES
    // =========================================================================
    case 'growth_exercise_health': {
      const cost = state.cashMan >= 140 ? -70 : 0;
      return {
        axis: 'growth',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        feedTitle: '체력 단련',
        feedTone: 'positive',
        effect: {
          cashDeltaMan: cost,
          statsDelta: { health: 6, happiness: 2 },
          removeFlags: ['burnout_warning'],
          outcomeText: '꾸준히 땀을 흘리고 몸을 돌보며 지치지 않는 체력을 되찾았습니다.',
        },
      };
    }

    case 'growth_study_finance': {
      const cost = state.cashMan >= 110 ? -50 : 0;
      const nextLit = state.stats.literacy + 5;
      return {
        axis: 'growth',
        actionLabel: view.label,
        eventCategory: 'market',
        nextRngState: rng,
        feedTitle: '경제와 시장 공부',
        feedTone: 'positive',
        effect: {
          cashDeltaMan: cost,
          statsDelta: { literacy: 6, career: 1 },
          investDepthDelta: 6,
          addFlags: nextLit >= 62 ? ['scam_cautious', 'all_weather_builder'] : undefined,
          outcomeText:
            year < 1975
              ? '물가와 시세가 움직이는 이치를 익히며 헛된 거래를 가려내는 눈이 밝아졌습니다.'
              : '금리와 기업 실적을 직접 뜯어보며 흔들리는 장세에서도 기준을 잡는 힘이 커졌습니다.',
        },
      };
    }

    case 'growth_skill_cert': {
      const cost = state.cashMan >= 280 ? -220 : state.cashMan >= 90 ? -70 : 0;
      return {
        axis: 'growth',
        actionLabel: view.label,
        eventCategory: 'career',
        nextRngState: rng,
        feedTitle: '역량과 자격 강화',
        feedTone: 'positive',
        effect: {
          cashDeltaMan: cost,
          statsDelta: { career: 6, literacy: 2, health: -2 },
          outcomeText: '퇴근 뒤 시간을 쪼개 새 기술과 자격을 챙기며 몸값의 밑바탕을 넓혔습니다.',
        },
      };
    }

    case 'growth_bold_bet': {
      const stake = Math.min(3500, Math.max(800, cleanMan(state.cashMan * 0.28)));
      const regimeAdj =
        state.currentMarket.regime === 'expansion'
          ? 0.08
          : state.currentMarket.regime === 'crash'
            ? -0.15
            : state.currentMarket.regime === 'rate_shock'
              ? -0.08
              : 0;
      const prob = clamp(
        0.38 +
          (state.stats.literacy - 50) * 0.007 +
          (state.profile.trait === 'number_sense' ? 0.05 : 0) +
          regimeAdj,
        0.2,
        0.66,
      );
      const won = roll() < prob;
      if (won) {
        const profit = cleanMan(stake * (0.35 + roll() * 0.35));
        return {
          axis: 'growth',
          actionLabel: view.label,
          eventCategory: 'market',
          nextRngState: rng,
          feedTitle: '집중 투자 적중',
          feedTone: 'positive',
          effect: {
            windfallCashMan: profit,
            statsDelta: { literacy: 3, happiness: 3 },
            investDepthDelta: 7,
            outcomeText: `면밀히 살핀 투자 승부가 맞아떨어지며 ${formatKrwMan(profit, { compact: true })} 수익을 거뒀습니다.`,
          },
        };
      }
      const loss = cleanMan(stake * (0.42 + roll() * 0.32));
      return {
        axis: 'growth',
        actionLabel: view.label,
        eventCategory: 'market',
        nextRngState: rng,
        feedTitle: '집중 투자 손실',
        feedTone: 'negative',
        effect: {
          cashDeltaMan: -loss,
          statsDelta: { literacy: 2, happiness: -4 },
          investDepthDelta: 5,
          outcomeText: `예상과 반대로 장세가 흘러 ${formatKrwMan(loss, { compact: true })} 손실을 안고 물러났습니다.`,
        },
      };
    }

    case 'growth_bio_clinic': {
      return {
        axis: 'growth',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        feedTitle: `생체 연장 ${state.bioAugmentLevel + 1}단계`,
        feedTone: 'positive',
        effect: {
          cashDeltaMan: -2400,
          bioAugmentDelta: 1,
          bioMaintenanceDeltaMan: 650,
          statsDelta: { health: 12, happiness: 4 },
          milestoneTag: `생체 연장 ${state.bioAugmentLevel + 1}단계`,
          rippleLabel: '미래 바이오 클리닉에서 생체 연장 시술을 받아 수명을 넓힘',
          outcomeText: '생체 재생 시술을 마치고 몸 상태가 눈에 띄게 가벼워졌습니다. 대신 연간 유지비 부담이 늘었습니다.',
        },
      };
    }

    case 'growth_legacy_share': {
      return {
        axis: 'growth',
        actionLabel: view.label,
        eventCategory: 'life',
        nextRngState: rng,
        feedTitle: '기록과 나눔',
        feedTone: 'positive',
        effect: {
          statsDelta: { happiness: 7, literacy: 3 },
          addFlags: ['knowledge_author', 'charity_donor'],
          outcomeText: '살아오며 겪은 시행착오를 글과 나눔으로 풀어내며 깊은 보람을 느꼈습니다.',
        },
      };
    }

    case 'growth_open_arc': {
      const status = deriveLifeStatusProfile(state);
      const rawCandidates: Array<{ eventId: string; arcId: string; fallbackOk: boolean }> = [
        {
          eventId: 'arc_corporate_s1_faction',
          arcId: 'arc_corporate',
          fallbackOk:
            age >= 28 &&
            age <= 40 &&
            (state.career === 'conglomerate' ||
              state.career === 'tech_it' ||
              state.career === 'sme_office') &&
            !state.seenEventIds.includes('arc_corporate_s1_faction') &&
            !state.activeArcIds.includes('arc_corporate'),
        },
        {
          eventId: 'arc_side_s1_seed',
          arcId: 'arc_side_business',
          fallbackOk:
            age >= 28 &&
            age <= 40 &&
            state.career !== 'student' &&
            state.career !== 'startup_founder' &&
            !state.seenEventIds.includes('arc_side_s1_seed') &&
            !state.activeArcIds.includes('arc_side_business'),
        },
        {
          eventId: 'arc_realestate_s1_entry',
          arcId: 'arc_realestate',
          fallbackOk:
            age >= 28 &&
            age <= 44 &&
            !state.seenEventIds.includes('arc_realestate_s1_entry') &&
            !state.activeArcIds.includes('arc_realestate'),
        },
        {
          eventId: 'arc_leverage_s1_temptation',
          arcId: 'arc_leverage',
          fallbackOk:
            age >= 28 &&
            age <= 42 &&
            !state.seenEventIds.includes('arc_leverage_s1_temptation') &&
            !state.activeArcIds.includes('arc_leverage'),
        },
        {
          eventId: 'arc_val_s1_discovery',
          arcId: 'arc_value_conviction',
          fallbackOk:
            age >= 28 &&
            age <= 42 &&
            !state.seenEventIds.includes('arc_val_s1_discovery') &&
            !state.activeArcIds.includes('arc_value_conviction'),
        },
        {
          eventId: 'arc_global_s1_offer',
          arcId: 'arc_global',
          fallbackOk:
            age >= 28 &&
            age <= 36 &&
            state.career !== 'student' &&
            state.stats.career >= 50 &&
            !state.seenEventIds.includes('arc_global_s1_offer') &&
            !state.activeArcIds.includes('arc_global'),
        },
        {
          eventId: 'arc_div_s1_blueprint',
          arcId: 'arc_dividend_income',
          fallbackOk:
            age >= 29 &&
            age <= 42 &&
            state.career !== 'student' &&
            !state.seenEventIds.includes('arc_div_s1_blueprint') &&
            !state.activeArcIds.includes('arc_dividend_income'),
        },
        {
          eventId: 'arc_pivot_s1_crossroad',
          arcId: 'arc_career_pivot',
          fallbackOk:
            age >= 34 &&
            age <= 46 &&
            state.career !== 'student' &&
            state.career !== 'professional' &&
            !state.seenEventIds.includes('arc_pivot_s1_crossroad') &&
            !state.activeArcIds.includes('arc_career_pivot'),
        },
      ];
      const candidates = rawCandidates.filter((c) =>
        canTriggerEvent ? c.fallbackOk && canTriggerEvent(c.eventId) : c.fallbackOk,
      );

      if (candidates.length > 0) {
        const picked = candidates[Math.floor(roll() * candidates.length)]!;
        return {
          axis: 'growth',
          actionLabel: view.label,
          eventCategory: 'career',
          nextRngState: rng,
          triggerEventId: picked.eventId,
          feedTitle: '새 도전 기회 포착',
          feedTone: 'positive',
          effect: {
            statsDelta: { career: 2, literacy: 2 },
            outcomeText: `${BIRTH_TIER_META[state.profile.birthTier].shortLabel} 출발을 넘어설 새로운 장기 도전 기회가 눈앞에 열렸습니다.`,
          },
        };
      }
      return {
        axis: 'growth',
        actionLabel: view.label,
        eventCategory: 'career',
        nextRngState: rng,
        feedTitle: '장기 계획 점검',
        feedTone: 'positive',
        effect: {
          statsDelta: { career: 3, literacy: 3, happiness: status.tiesTone === 'strong' ? 3 : 1 },
          outcomeText: '당장 큰 기회는 없었지만 그동안 쌓은 실력과 자산 계획을 차근히 정비했습니다.',
        },
      };
    }

    default:
      return null;
  }
}
