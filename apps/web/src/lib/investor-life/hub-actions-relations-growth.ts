import { BIRTH_TIER_META } from './birth.js';
import {
  clamp,
  cleanMan,
  computeLiquidMan,
  createHubResolverContext,
  fmtHubKrw,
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
  const { roll, hubRes } = createHubResolverContext(state, view);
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
      return hubRes('relations', 'life', '어머니와의 시간', {
        cashDeltaMan: cost,
        statsDelta: { happiness: 3, health: 1 },
        relationshipDeltas: { mother: 13 },
        addFlags: nextClose >= 85 ? ['family_care_pillar'] : undefined,
        outcomeText: '어머니와 따뜻한 식사를 함께하며 서로의 안부를 챙겼습니다. 마음이 한결 든든해집니다.',
      });
    }

    case 'rel_care_father': {
      const cost = state.cashMan >= 130 ? -70 : 0;
      return hubRes('relations', 'life', '아버지와의 대화', {
        cashDeltaMan: cost,
        statsDelta: { happiness: 3, literacy: 1 },
        relationshipDeltas: { father: 13 },
        outcomeText: '아버지와 오래 이야기를 나누며 세월을 건너온 어른의 조언을 마음에 새겼습니다.',
      });
    }

    case 'rel_hangout_friend': {
      const cost = state.cashMan >= 120 ? -60 : 0;
      const bonusTip = friendClose >= 74 && roll() < 0.35;
      const friendName = friend?.name ?? '친구';
      return hubRes('relations', 'life', `단짝 ${withParticle(friendName, 'waGwa')} 만남`, {
        cashDeltaMan: cost,
        statsDelta: { happiness: 4, career: bonusTip ? 3 : 0, literacy: bonusTip ? 2 : 0 },
        relationshipDeltas: { friend: 13 },
        outcomeText: bonusTip
          ? `단짝 ${withParticle(friendName, 'waGwa')} 밤늦도록 이야기하다가 업계 흐름과 알짜 정보를 얻어 왔습니다.`
          : `단짝 ${withParticle(friendName, 'waGwa')} 속 편히 웃고 떠들며 쌓였던 스트레스를 말끔히 풀었습니다.`,
      });
    }

    case 'rel_meet_mentor': {
      const cost = state.cashMan >= 100 ? -50 : 0;
      const mentorName = mentor?.name ?? (year < 1975 ? '선배' : '멘토');
      return hubRes('relations', 'career', `${mentorName}의 조언`, {
        cashDeltaMan: cost,
        statsDelta: { career: 4, literacy: 2, happiness: 1 },
        relationshipDeltas: { mentor: 14 },
        outcomeText:
          year < 1975
            ? `${withParticle(mentorName, 'waGwa')} 일터 고민을 나누며 앞으로 앞길을 어떻게 풀지 뚜렷한 조언을 들었습니다.`
            : `${withParticle(mentorName, 'waGwa')} 일터 고민을 나누며 앞으로 커리어를 어떻게 풀지 뚜렷한 조언을 들었습니다.`,
      });
    }

    case 'rel_find_partner': {
      const cost = state.cashMan >= 150 ? -90 : 0;
      const isFreshAfterDivorce = partner?.status === 'estranged';
      const nextPartnerName = isFreshAfterDivorce
        ? deriveSecondPartnerTitle(state.profile, partner.name)
        : partner?.name ?? '좋은 인연';
      return hubRes(
        'relations',
        'life',
        '새로운 인연 시작',
        {
          cashDeltaMan: cost,
          statsDelta: { happiness: 7 },
          removeFlags: ['single_by_choice'],
          rippleLabel: `${withParticle(nextPartnerName, 'waGwa')} 새로운 인연을 시작함`,
          outcomeText: `마음이 잘 통하는 ${withParticle(nextPartnerName, 'eulReul')} 만나 설레는 만남을 시작했습니다.`,
        },
        'positive',
        {
          activateRelation: {
            id: 'partner',
            initialCloseness: 60,
            roleLabel: '연인',
            name: isFreshAfterDivorce ? nextPartnerName : undefined,
          },
        },
      );
    }

    case 'rel_date_partner': {
      const cost = state.cashMan >= 180 ? -100 : 0;
      const isMarried = state.flags.includes('married');
      const partnerName = partner?.name ?? (isMarried ? '배우자' : '연인');
      return hubRes(
        'relations',
        'life',
        isMarried ? '부부의 저녁 시간' : year < 1960 ? '연인과 산책 시간' : '연인과 데이트',
        {
          cashDeltaMan: cost,
          statsDelta: { happiness: 4, health: 1 },
          relationshipDeltas: { partner: 13 },
          removeFlags: ['spouse_conflict_strained'],
          outcomeText: isMarried
            ? `${withParticle(partnerName, 'waGwa')} 식탁에 마주 앉아 웃으며 서로의 고단함을 다독였습니다.`
            : `${withParticle(partnerName, 'waGwa')} 즐거운 시간을 보내며 서로에 대한 믿음이 한층 깊어졌습니다.`,
        },
      );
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
        return hubRes(
          'relations',
          'life',
          '결혼 이야기 시작',
          {
            statsDelta: { happiness: 3 },
            relationshipDeltas: { partner: 6 },
            outcomeText: `${withParticle(partnerName, 'waGwa')} 평생을 함께할 결심을 나누고 구체적인 결혼 계획을 세우기 시작했습니다.`,
          },
          'positive',
          { triggerEventId: weddingEvId },
        );
      }
      const weddingCost = state.cashMan >= 1100 ? -850 : state.cashMan >= 400 ? -250 : 0;
      const spouseIncomeAdd = year < 1975 ? 950 : 1550;
      const spouseName = partner?.name ?? '배우자';
      return hubRes(
        'relations',
        'life',
        '결혼과 새 가정',
        {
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
        'positive',
        { activateRelation: { id: 'partner', initialCloseness: 84, roleLabel: '배우자' } },
      );
    }

    case 'rel_plan_child': {
      const childName = child?.name ?? '아이';
      return hubRes(
        'relations',
        'life',
        '새 식구 맞이',
        {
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
        'positive',
        { activateRelation: { id: 'child', initialCloseness: 86, roleLabel: '자녀' } },
      );
    }

    case 'rel_care_child': {
      const cost = state.cashMan >= 150 ? -90 : 0;
      const childName = child?.name ?? '아이';
      return hubRes('relations', 'life', `자녀 ${withParticle(childName, 'waGwa')} 시간`, {
        cashDeltaMan: cost,
        statsDelta: { happiness: 4, health: 1 },
        relationshipDeltas: { child: 14 },
        outcomeText: `자녀 ${withParticle(childName, 'waGwa')} 눈을 맞추며 나눈 시간이 어떤 숫자보다 큰 보람으로 남았습니다.`,
      });
    }

    // =========================================================================
    // AXIS 4: GROWTH & CHALLENGES
    // =========================================================================
    case 'growth_exercise_health': {
      const cost = state.cashMan >= 140 ? -70 : 0;
      return hubRes('growth', 'life', '체력 단련', {
        cashDeltaMan: cost,
        statsDelta: { health: 6, happiness: 2 },
        removeFlags: ['burnout_warning'],
        outcomeText: '꾸준히 땀을 흘리고 몸을 돌보며 지치지 않는 체력을 되찾았습니다.',
      });
    }

    case 'growth_study_finance': {
      const cost = state.cashMan >= 110 ? -50 : 0;
      const nextLit = state.stats.literacy + 5;
      return hubRes('growth', 'market', '경제와 시장 공부', {
        cashDeltaMan: cost,
        statsDelta: { literacy: 6, career: 1 },
        investDepthDelta: 6,
        addFlags: nextLit >= 62 ? ['scam_cautious', 'all_weather_builder'] : undefined,
        outcomeText:
          year < 1975
            ? '물가와 시세가 움직이는 이치를 익히며 헛된 거래를 가려내는 눈이 밝아졌습니다.'
            : '금리와 기업 실적을 직접 뜯어보며 흔들리는 장세에서도 기준을 잡는 힘이 커졌습니다.',
      });
    }

    case 'growth_skill_cert': {
      const cost = state.cashMan >= 280 ? -220 : state.cashMan >= 90 ? -70 : 0;
      return hubRes('growth', 'career', '역량과 자격 강화', {
        cashDeltaMan: cost,
        statsDelta: { career: 6, literacy: 2, health: -2 },
        outcomeText: '퇴근 뒤 시간을 쪼개 새 기술과 자격을 챙기며 몸값의 밑바탕을 넓혔습니다.',
      });
    }

    case 'growth_bold_bet': {
      const liquid = computeLiquidMan(state);
      const stake = clamp(cleanMan(liquid * 0.4), 800, 15000);
      const regimeAdj =
        state.currentMarket.regime === 'expansion'
          ? 0.09
          : state.currentMarket.regime === 'crash'
            ? -0.15
            : state.currentMarket.regime === 'rate_shock'
              ? -0.08
              : 0;
      const prob = clamp(
        0.4 +
          (state.stats.literacy - 50) * 0.007 +
          (state.profile.trait === 'number_sense' ? 0.05 : 0) +
          regimeAdj,
        0.22,
        0.68,
      );
      const won = roll() < prob;
      if (won) {
        const profit = cleanMan(stake * (0.55 + roll() * 0.6));
        return hubRes('growth', 'market', year < 1975 ? '물량 거래 적중' : '집중 투자 적중', {
          windfallCashMan: profit,
          statsDelta: { literacy: 3, happiness: 4 },
          investDepthDelta: 7,
          outcomeText:
            year < 1975
              ? `눈여겨본 거래 승부가 맞아떨어지며 ${fmtHubKrw(profit)} 수익을 거뒀습니다.`
              : `면밀히 살핀 투자 승부가 맞아떨어지며 ${fmtHubKrw(profit)} 수익을 거뒀습니다.`,
        });
      }
      const loss = Math.min(liquid, cleanMan(stake * (0.45 + roll() * 0.3)));
      return hubRes(
        'growth',
        'market',
        year < 1975 ? '물량 거래 손실' : '집중 투자 손실',
        {
          cashDeltaMan: -loss,
          statsDelta: { literacy: 2, happiness: -4 },
          investDepthDelta: 5,
          outcomeText:
            year < 1975
              ? `예상과 반대로 시세가 흘러 ${fmtHubKrw(loss)} 손실을 안고 물러났습니다.`
              : `예상과 반대로 시황이 흘러 ${fmtHubKrw(loss)} 손실을 안고 물러났습니다.`,
        },
        'negative',
      );
    }

    case 'growth_leverage_bet': {
      const liquid = computeLiquidMan(state);
      const stake = clamp(
        cleanMan(Math.max(liquid * 0.55, state.annualIncomeMan * 0.75, 2500)),
        2500,
        16000,
      );
      const regimeAdj =
        state.currentMarket.regime === 'expansion'
          ? 0.1
          : state.currentMarket.regime === 'correction'
            ? 0.04
            : state.currentMarket.regime === 'rate_shock'
              ? -0.14
              : state.currentMarket.regime === 'crash'
                ? -0.22
                : 0;
      const prob = clamp(
        0.44 +
          (state.stats.literacy - 50) * 0.006 +
          (state.profile.trait === 'number_sense' ? 0.04 : 0) +
          regimeAdj,
        0.18,
        0.7,
      );
      const won = roll() < prob;
      if (won) {
        const profit = cleanMan(stake * (0.7 + roll() * 0.8));
        return hubRes(
          'growth',
          'market',
          year < 1975
            ? '빚내어 매집 대성공'
            : year < 1998
              ? '대출 종목 승부 대성공'
              : '레버리지 승부 대성공',
          {
            windfallCashMan: profit,
            statsDelta: { literacy: 2, happiness: 5, health: -1 },
            investDepthDelta: 8,
            addFlags: ['margin_addicted'],
            milestoneTag:
              profit >= 6000
                ? year < 1975
                  ? '큰 거래 대박'
                  : year < 1998
                    ? '대출 승부 대도약'
                    : '레버리지 대도약'
                : undefined,
            outcomeText:
              year < 1975
                ? `빚을 얹어 들어간 큰 거래가 정확히 맞아떨어지며 ${fmtHubKrw(profit)} 수익을 손에 쥐었습니다.`
                : year < 1998
                  ? `대출을 얹어 들어간 종목 승부가 정확히 맞아떨어지며 ${fmtHubKrw(profit)} 수익으로 자산 체급을 끌어올렸습니다.`
                  : `신용을 얹어 건 승부가 정확히 맞아떨어지며 ${fmtHubKrw(profit)} 수익으로 자산 체급을 끌어올렸습니다.`,
          },
          'positive',
        );
      }
      const debtHit = clamp(cleanMan(stake * (0.75 + roll() * 0.55)), 2500, 7500);
      const cashHit = Math.min(state.cashMan, cleanMan(stake * 0.35));
      return hubRes(
        'growth',
        'market',
        year < 1975
          ? '무리한 매집 손실'
          : year < 1998
            ? '대출 종목 승부 손실'
            : '레버리지 역풍 손실',
        {
          cashDeltaMan: cashHit > 0 ? -cashHit : 0,
          debtDeltaMan: debtHit,
          statsDelta: { literacy: 2, happiness: -5, health: -2 },
          investDepthDelta: 6,
          addFlags: ['margin_addicted'],
          outcomeText:
            year < 1975
              ? `빚을 얹은 거래가 크게 빗나가며 ${fmtHubKrw(debtHit)} 빚이 한꺼번에 불어났습니다.`
              : year < 1998
                ? `대출을 얹은 종목 승부가 크게 빗나가며 ${fmtHubKrw(debtHit)} 부채가 한꺼번에 쌓였습니다.`
                : `레버리지 승부가 반대로 터지며 ${fmtHubKrw(debtHit)} 부채가 한꺼번에 쌓였습니다.`,
        },
        'negative',
      );
    }

    case 'growth_bio_clinic': {
      return hubRes('growth', 'life', `생체 연장 ${state.bioAugmentLevel + 1}단계`, {
        cashDeltaMan: -2400,
        bioAugmentDelta: 1,
        bioMaintenanceDeltaMan: 650,
        statsDelta: { health: 12, happiness: 4 },
        milestoneTag: `생체 연장 ${state.bioAugmentLevel + 1}단계`,
        rippleLabel: '미래 바이오 클리닉에서 생체 연장 시술을 받아 수명을 넓힘',
        outcomeText: '생체 재생 시술을 마치고 몸 상태가 눈에 띄게 가벼워졌습니다. 대신 연간 유지비 부담이 늘었습니다.',
      });
    }

    case 'growth_legacy_share': {
      return hubRes('growth', 'life', '기록과 나눔', {
        statsDelta: { happiness: 7, literacy: 3 },
        addFlags: ['knowledge_author', 'charity_donor'],
        outcomeText: '살아오며 겪은 시행착오를 글과 나눔으로 풀어내며 깊은 보람을 느꼈습니다.',
      });
    }

    case 'growth_open_arc': {
      const status = deriveLifeStatusProfile(state);
      const arcSpecs: ReadonlyArray<[string, string, number, number, boolean]> = [
        ['arc_corporate_s1_faction', 'arc_corporate', 28, 40, state.career === 'conglomerate' || state.career === 'tech_it' || state.career === 'sme_office'],
        ['arc_side_s1_seed', 'arc_side_business', 28, 40, state.career !== 'student' && state.career !== 'startup_founder'],
        ['arc_realestate_s1_entry', 'arc_realestate', 28, 44, true],
        ['arc_leverage_s1_temptation', 'arc_leverage', 28, 42, true],
        ['arc_val_s1_discovery', 'arc_value_conviction', 28, 42, true],
        ['arc_global_s1_offer', 'arc_global', 28, 36, state.career !== 'student' && state.stats.career >= 50],
        ['arc_div_s1_blueprint', 'arc_dividend_income', 29, 42, state.career !== 'student'],
        ['arc_pivot_s1_crossroad', 'arc_career_pivot', 34, 46, state.career !== 'student' && state.career !== 'professional'],
      ];
      const candidates = arcSpecs
        .filter(([evId, arcId, minA, maxA, cond]) =>
          age >= minA &&
          age <= maxA &&
          cond &&
          !state.seenEventIds.includes(evId) &&
          !state.activeArcIds.includes(arcId) &&
          (canTriggerEvent ? canTriggerEvent(evId) : true),
        )
        .map(([eventId]) => eventId);

      if (candidates.length > 0) {
        const picked = candidates[Math.floor(roll() * candidates.length)]!;
        return hubRes(
          'growth',
          'career',
          '새 도전 기회 포착',
          {
            statsDelta: { career: 2, literacy: 2 },
            outcomeText: `${BIRTH_TIER_META[state.profile.birthTier].shortLabel} 출발을 넘어설 새로운 장기 도전 기회가 눈앞에 열렸습니다.`,
          },
          'positive',
          { triggerEventId: picked },
        );
      }
      return hubRes('growth', 'career', '장기 계획 점검', {
        statsDelta: { career: 3, literacy: 3, happiness: status.tiesTone === 'strong' ? 3 : 1 },
        outcomeText: '당장 큰 기회는 없었지만 그동안 쌓은 실력과 자산 계획을 차근히 정비했습니다.',
      });
    }

    default:
      return null;
  }
}
