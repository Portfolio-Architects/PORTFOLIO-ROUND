import { describe, expect, it } from 'vitest';
import {
  buildTurnDeltaBreakdownParts,
  formatTurnDeltaBreakdown,
} from '../src/components/investor-life/investor-life-ui-helpers.js';
import {
  advanceLifeYears,
  ALL_LIFE_EVENTS,
  createInitialLifeState,
  getAvailableHubActions,
  getDefaultTimeStepYears,
  getVisibleChoices,
  performHubAction,
  resolveEventDescription,
  resolveYearlyChoice,
  startPlayingLife,
} from '../src/lib/investor-life/engine.js';
import { resolveMarketYear } from '../src/lib/investor-life/market-timeline.js';
import { auditStoryImmersionConsistency } from '../src/lib/investor-life/quality-rules.js';
import {
  buildResultBeatIfMajor,
  deriveActiveForeshadowing,
  deriveEventMemoryLine,
  deriveLifeCast,
  detectEventAtmosphere,
  getLifeChapter,
  hasHangulBatchim,
  isNewChapterEntry,
  LIFE_CHAPTERS,
  withParticle,
} from '../src/lib/investor-life/story-immersion.js';
import type { LifeSimState } from '../src/lib/investor-life/types.js';

describe('스토리 몰입 5대 장치 (반복 인물, 기억 콜백, 결과 호흡, 5개 장·위기 톤, 물밑 복선)', () => {
  it('시대별 반복 등장 인물(단짝·멘토·배우자)이 결정적으로 생성되고 조사 처리와 핵심 사건 서사에 일관 반영된다', () => {
    expect(hasHangulBatchim('민수')).toBe(false);
    expect(hasHangulBatchim('지연')).toBe(true);
    expect(withParticle('민수', 'iGa')).toBe('민수가');
    expect(withParticle('지연이', 'iGa')).toBe('지연이가');
    expect(withParticle('김 부장', 'iGa')).toBe('김 부장이');
    expect(withParticle('강 선배', 'iGa')).toBe('강 선배가');

    const eras = [1925, 1962, 1988, 2008];
    for (const birthYear of eras) {
      for (let seed = 101; seed <= 125; seed += 1) {
        const castA = deriveLifeCast({ seed, birthYear });
        const castB = deriveLifeCast({ seed, birthYear });
        expect(castA).toEqual(castB);
        expect(castA.friend).not.toBe(castA.partner);
        expect(castA.partnerTitle.endsWith('씨')).toBe(true);
      }
    }

    const base = startPlayingLife(createInitialLifeState(20261210));
    const cast = deriveLifeCast(base.profile);
    const market = resolveMarketYear(2020, 'sideways', 42).market;

    const friendEvents = [
      'youth_8_neighborhood_friends',
      'life_31_friend_money_borrow',
      'arc_startup_s1_founding',
      'senior_74_scam_call_defense',
    ];
    for (const id of friendEvents) {
      const ev = ALL_LIFE_EVENTS.find((e) => e.id === id)!;
      const desc = resolveEventDescription(ev, base, market);
      expect(desc, `${id} should mention recurring friend`).toContain(cast.friend);
    }

    const marriageEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_29_marriage_decision')!;
    expect(resolveEventDescription(marriageEv, base, market)).toContain(cast.partnerTitle);

    const divorceEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_40_midlife_divorce_crossroad')!;
    expect(resolveEventDescription(divorceEv, base, market)).toContain(cast.partnerTitle);

    const mentorEv = ALL_LIFE_EVENTS.find((e) => e.id === 'career_31_mentor_ceo_talk')!;
    expect(resolveEventDescription(mentorEv, base, market)).toContain(cast.mentor);
  });

  it('기억 콜백이 고향·배우자·하락장 생존·연작 아크를 자연스럽게 회수하고 AGENTS.md 금지 기호를 쓰지 않는다', () => {
    const base = startPlayingLife(createInitialLifeState(90909));
    const cast = deriveLifeCast(base.profile);
    const crashMarket = resolveMarketYear(2022, 'crash', 99).market;
    const calmMarket = resolveMarketYear(2023, 'sideways', 99).market;

    const reunionEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_33_class_reunion_compare')!;
    const reunionLine = deriveEventMemoryLine(base, reunionEv, calmMarket);
    expect(reunionLine).toContain(cast.friend);

    const marriedState: LifeSimState = {
      ...base,
      age: 35,
      year: 2023,
      flags: ['married', 'has_child', 'childhood_shareholder'],
      crashesSurvived: 3,
      career: 'conglomerate',
      careerTitle: '대기업 과장',
    };
    const childEduEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_37_child_education_cost')!;
    const spouseLine = deriveEventMemoryLine(marriedState, childEduEv, calmMarket);
    expect(spouseLine).toContain(cast.partnerTitle);

    const crashEv = ALL_LIFE_EVENTS.find((e) => e.id === 'market_regime_correction_test')!;
    const crashLine = deriveEventMemoryLine(marriedState, crashEv, crashMarket);
    expect(crashLine).toContain('3번');

    const retEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_60_retirement_crossroad')!;
    const retLine = deriveEventMemoryLine({ ...marriedState, age: 60 }, retEv, calmMarket);
    expect(retLine).toContain(cast.partnerTitle);
    expect(retLine).toContain('대기업 과장');

    for (const line of [reunionLine, spouseLine, crashLine, retLine]) {
      expect(line).not.toBeNull();
      expect(line!).not.toMatch(/[—·:']/);
    }
  });

  it('생애 5개 장 전환, 위기·전환점 분위기, 연작 아크 물밑 복선이 정확히 작동한다', () => {
    expect(LIFE_CHAPTERS).toHaveLength(5);
    expect(getLifeChapter(0).index).toBe(1);
    expect(getLifeChapter(19).index).toBe(1);
    expect(getLifeChapter(20).index).toBe(2);
    expect(getLifeChapter(30).index).toBe(3);
    expect(getLifeChapter(50).index).toBe(4);
    expect(getLifeChapter(61).index).toBe(5);

    const base = startPlayingLife(createInitialLifeState(777));
    expect(isNewChapterEntry(base)).toBe(true);
    const crossedTo20: LifeSimState = {
      ...base,
      age: 20,
      turnCount: 8,
      lastTransition: {
        fromAge: 19,
        toAge: 20,
        fromYear: 2010,
        toYear: 2011,
        yearsElapsed: 1,
        choiceLabel: '선택',
        outcomeText: '결과',
        netWorthDeltaMan: 0,
        incomeDeltaMan: 0,
        livingCostDeltaMan: 0,
        statDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
      },
    };
    expect(isNewChapterEntry(crossedTo20)).toBe(true);
    expect(isNewChapterEntry({ ...crossedTo20, age: 22, lastTransition: { ...crossedTo20.lastTransition!, fromAge: 21, toAge: 22 } })).toBe(
      false,
    );

    const marginEv = ALL_LIFE_EVENTS.find((e) => e.id === 'market_margin_call_crisis')!;
    const marriageEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_29_marriage_decision')!;
    const calmMarket = resolveMarketYear(2020, 'sideways', 10).market;
    expect(detectEventAtmosphere(base, marginEv, calmMarket)).toBe('crisis');
    expect(detectEventAtmosphere(base, marriageEv, calmMarket)).toBe('milestone');

    const withArc: LifeSimState = {
      ...base,
      age: 30,
      year: 2020,
      scheduledEvents: [
        {
          eventId: 'arc_startup_s2_crunch',
          arcId: 'arc_startup',
          targetAge: 31,
          maxAge: 36,
        },
      ],
    };
    const foreshadow = deriveActiveForeshadowing(withArc);
    expect(foreshadow).toContain('창업 3년 차 자금 시험대 다가옴');
    expect(foreshadow).toContain('곧 분기');

    // Never foreshadow the event already displayed on screen
    const crunchEv = ALL_LIFE_EVENTS.find((e) => e.id === 'arc_startup_s2_crunch')!;
    expect(deriveActiveForeshadowing({ ...withArc, currentEvent: crunchEv })).toBeNull();
  });

  it('큰 전환점 결과 호흡(buildResultBeatIfMajor)이 매 턴 과다 발동하지 않고 핵심 마일스톤과 위기에만 절제되어 작동한다', () => {
    let totalBeats = 0;
    let totalTurns = 0;
    const runs = 15;

    for (let seed = 1001; seed < 1001 + runs; seed += 1) {
      let state = startPlayingLife(createInitialLifeState(seed));
      let guard = 0;
      while (state.phase === 'playing' && guard < 180) {
        let next: typeof state;
        if (state.currentEvent) {
          const choices = getVisibleChoices(state.currentEvent, state, state.currentMarket);
          const picked = choices[(seed + guard) % choices.length]!;
          next = resolveYearlyChoice(state, picked.id);
        } else if (state.turnMode === 'hub') {
          const playable = getAvailableHubActions(state).filter((a) => !a.disabled && !a.alreadyUsed);
          if (state.actionsRemaining > 0 && playable.length > 0 && guard % 2 === 0) {
            next = performHubAction(state, playable[(seed + guard) % playable.length]!.id);
          } else {
            next = advanceLifeYears(state, getDefaultTimeStepYears(state.age));
          }
        } else {
          break;
        }
        const beat = buildResultBeatIfMajor(state, next);
        if (beat) {
          totalBeats += 1;
          expect(beat.outcomeText.length).toBeGreaterThan(5);
          expect(beat.headlineTag.length).toBeGreaterThan(1);
          expect(beat.age).toBe(state.age);
          expect(beat.year).toBe(state.year);
          expect(beat.choiceNetWorthDeltaMan).toBeDefined();
        }
        totalTurns += 1;
        state = next;
        guard += 1;
      }
    }

    const beatsPerRun = totalBeats / runs;
    const beatRate = totalBeats / Math.max(1, totalTurns);
    expect(beatsPerRun).toBeGreaterThanOrEqual(2);
    expect(beatsPerRun).toBeLessThanOrEqual(16);
    expect(beatRate).toBeLessThan(0.32);

    // Breakdown formatter clearly separates 0-won choices from multi-year market/cashflow without decorative punctuation
    const formatted = formatTurnDeltaBreakdown({
      fromYear: 2061,
      toYear: 2064,
      yearsElapsed: 3,
      netWorthDeltaMan: -25000,
      choiceNetWorthDeltaMan: 0,
      marketCompoundDeltaMan: -19000,
      cashflowDeltaMan: -6000,
    });
    expect(formatted).toBe('선택 0원 / 2061~2063년 투자 -1.9억 / 생활정산 -6,000만');
    expect(
      formatTurnDeltaBreakdown({
        fromYear: 2024,
        toYear: 2024,
        yearsElapsed: 0,
        netWorthDeltaMan: -1500,
        choiceNetWorthDeltaMan: -1500,
        marketCompoundDeltaMan: 0,
        cashflowDeltaMan: 0,
      }),
    ).toBeNull();
  });

  it('Cycle 10 서사 몰입 정합성: 으로/로 조사, 비모순 화자·연령·시대 콜백, 톤-헤드라인 일치, 구조화 분해 부품을 보장한다', () => {
    // 1. Korean 으로/로 particle helper (batchim -> 으로, no batchim or ㄹ batchim -> 로)
    expect(withParticle('대기업 과장', 'euroRo')).toBe('대기업 과장으로');
    expect(withParticle('공기업 직원', 'euroRo')).toBe('공기업 직원으로');
    expect(withParticle('독립 프리랜서', 'euroRo')).toBe('독립 프리랜서로');
    expect(withParticle('자산가', 'euroRo')).toBe('자산가로');
    expect(withParticle('개발자', 'euroRo')).toBe('개발자로');
    expect(withParticle('건물', 'euroRo')).toBe('건물로');

    const base = startPlayingLife(createInitialLifeState(20261211));
    const calmMarket = resolveMarketYear(2023, 'sideways', 42).market;

    // 2. life_60_retirement_crossroad uses correct particle & handles retired cleanly
    const retEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_60_retirement_crossroad')!;
    const retLineCong = deriveEventMemoryLine(
      { ...base, age: 60, year: 2023, career: 'conglomerate', careerTitle: '대기업 과장', flags: ['married'] },
      retEv,
      calmMarket,
    );
    expect(retLineCong).toContain('대기업 과장으로');
    expect(retLineCong).not.toContain('과장로');

    const retLineRetired = deriveEventMemoryLine(
      { ...base, age: 60, year: 2023, career: 'retired', careerTitle: '조기 은퇴자', flags: [] },
      retEv,
      calmMarket,
    );
    expect(retLineRetired).not.toContain('은퇴자로 달려온');

    // 3. market_scam_unlisted_coin does NOT contradict '대학 선배' description with childhood friend
    const unlistedEv = ALL_LIFE_EVENTS.find((e) => e.id === 'market_scam_unlisted_coin')!;
    const unlistedMem = deriveEventMemoryLine(
      { ...base, age: 35, year: 2023, flags: ['scam_cautious'], scamsDodged: 1 },
      unlistedEv,
      calmMarket,
    );
    expect(unlistedMem ?? '').not.toMatch(/단짝\s+\S+[이가]\s+먼저\s+말을\s+꺼냈/);

    // 4. Expired or already-seen scheduled events never leak into active foreshadowing
    expect(
      deriveActiveForeshadowing({
        ...base,
        age: 42,
        scheduledEvents: [{ eventId: 'arc_startup_s2_crunch', arcId: 'arc_startup', targetAge: 34, maxAge: 38 }],
      }),
    ).toBeNull();
    expect(
      deriveActiveForeshadowing({
        ...base,
        age: 34,
        seenEventIds: ['arc_startup_s2_crunch'],
        scheduledEvents: [{ eventId: 'arc_startup_s2_crunch', arcId: 'arc_startup', targetAge: 35, maxAge: 38 }],
      }),
    ).toBeNull();

    expect(
      deriveActiveForeshadowing({
        ...base,
        age: 15,
        year: 2020,
        scheduledEvents: [{ eventId: 'youth_17_mock_investing', arcId: 'youth', targetAge: 17, maxAge: 18 }],
      }),
    ).toBe('모의 투자 결산 시점 다가옴 (곧 분기)');

    expect(
      deriveActiveForeshadowing({
        ...base,
        age: 15,
        year: 1965,
        scheduledEvents: [{ eventId: 'youth_17_mock_investing', arcId: 'youth', targetAge: 17, maxAge: 18 }],
      }),
    ).toBe('경제 동아리 결산 시점 다가옴 (곧 분기)');

    expect(
      deriveActiveForeshadowing({
        ...base,
        age: 24,
        year: 1965,
        scheduledEvents: [{ eventId: 'hist_family_childbirth_choice', arcId: 'family_cycle', targetAge: 26, maxAge: 32 }],
      }),
    ).toBe('자녀 계획과 가계 살림 갈림길 다가옴 (곧 분기)');

    expect(
      deriveActiveForeshadowing({
        ...base,
        age: 30,
        year: 1976,
        scheduledEvents: [{ eventId: 'hist_family_childbirth_choice', arcId: 'family_cycle', targetAge: 28, maxAge: 32 }],
      }),
    ).toBeNull();

    // 4b. Arc follow-up memory callbacks use the same arc's prior chronicle age and never leak childhood activeRipples
    const arcCrunchEv = ALL_LIFE_EVENTS.find((e) => e.id === 'arc_startup_s2_crunch')!;
    const arcWithChronicle: LifeSimState = {
      ...base,
      age: 42,
      year: 2023,
      ledger: {
        ...base.ledger,
        activeRipples: [
          { age: 38, year: 2019, label: '다른 투자 선택', category: 'finance' },
          { age: 10, year: 1991, label: '열 살 세뱃돈 습관', category: 'habit' },
        ],
      },
      chronicle: [
        {
          age: 40,
          year: 2021,
          yearsElapsed: 1,
          eventId: 'arc_div_s1_blueprint',
          eventTitle: '배당 설계',
          choiceLabel: '선택',
          outcomeText: '진행했습니다.',
          netWorthMan: 8000,
          netWorthDeltaMan: 0,
          isMilestone: false,
          statDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
        },
        {
          age: 39,
          year: 2020,
          yearsElapsed: 1,
          eventId: 'arc_startup_s1_founding',
          eventTitle: '창업 시작',
          choiceLabel: '선택',
          outcomeText: '창업했습니다.',
          netWorthMan: 7000,
          netWorthDeltaMan: 0,
          isMilestone: true,
          statDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
        },
        {
          age: 10,
          year: 1991,
          yearsElapsed: 1,
          eventId: 'youth_10_sebaetdon_stock',
          eventTitle: '세뱃돈',
          choiceLabel: '선택',
          outcomeText: '모았습니다.',
          netWorthMan: 10,
          netWorthDeltaMan: 10,
          isMilestone: false,
          statDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
        },
      ],
    };
    const arcMem = deriveEventMemoryLine(arcWithChronicle, arcCrunchEv, calmMarket);
    expect(arcMem).toBe('39세에 내린 결정이 몇 해의 시간을 건너 본격적인 시험대에 올랐습니다.');
    expect(arcMem).not.toContain('10세');
    expect(arcMem).not.toContain('40세');

    // Multi-stage & crash-market arc callback must pick immediately preceding stage (s2=39 over s1=35) even for market-category arcs
    const arcValDrawdownEv = ALL_LIFE_EVENTS.find((e) => e.id === 'arc_val_s3_verdict')!;
    const crashMarket = { ...resolveMarketYear(2022, 'crash', 622).market, regime: 'crash' as const };
    const multiStageMarketArcState: LifeSimState = {
      ...arcWithChronicle,
      age: 43,
      year: 2022,
      flags: ['childhood_shareholder'],
      crashesSurvived: 2,
      lowestNetWorthMan: -3000,
      chronicle: [
        arcWithChronicle.chronicle[0]!,
        { ...arcWithChronicle.chronicle[1]!, age: 39, eventId: 'arc_val_s2_drawdown' },
        { ...arcWithChronicle.chronicle[1]!, age: 35, eventId: 'arc_val_s1_discovery' },
        arcWithChronicle.chronicle[2]!,
      ],
    };
    const multiStageMem = deriveEventMemoryLine(multiStageMarketArcState, arcValDrawdownEv, crashMarket);
    expect(multiStageMem).toBe('39세에 내린 결정이 몇 해의 시간을 건너 본격적인 시험대에 올랐습니다.');
    expect(multiStageMem).not.toContain('35세');
    expect(multiStageMem).not.toContain('10세');

    const arcWithoutSameArc: LifeSimState = {
      ...arcWithChronicle,
      chronicle: arcWithChronicle.chronicle.filter((c) => !c.eventId.startsWith('arc_startup_')),
    };
    expect(deriveEventMemoryLine(arcWithoutSameArc, arcCrunchEv, calmMarket)).toBe(
      '몇 해 전 선택해 둔 흐름이 이제 본격적인 결과로 돌아올 차례입니다.',
    );

    expect(auditStoryImmersionConsistency(ALL_LIFE_EVENTS)).toEqual([]);

    // 5. buildResultBeatIfMajor aligns passive market swing headline & tone without claiming choice swing
    const prevState: LifeSimState = {
      ...base,
      age: 42,
      year: 2020,
      cashMan: 3000,
      usStockMan: 15000,
    };
    const nextState: LifeSimState = {
      ...prevState,
      age: 45,
      year: 2023,
      usStockMan: 31000,
      chronicle: [
        {
          age: 42,
          year: 2020,
          yearsElapsed: 3,
          eventId: 'market_general_auto_rebalance_year',
          eventTitle: '연초 자산 배분 정기 점검의 날',
          choiceLabel: '균형 배분 유지',
          outcomeText: '흐트러진 비중을 맞췄습니다.',
          netWorthMan: 34000,
          netWorthDeltaMan: 16000,
          choiceNetWorthDeltaMan: 0,
          marketCompoundDeltaMan: 15500,
          cashflowDeltaMan: 500,
          isMilestone: false,
          statDeltas: { career: 0, literacy: 4, happiness: 0, health: 0 },
        },
      ],
      lastTransition: {
        fromAge: 42,
        toAge: 45,
        fromYear: 2020,
        toYear: 2023,
        yearsElapsed: 3,
        choiceLabel: '균형 배분 유지',
        outcomeText: '흐트러진 비중을 맞췄습니다.',
        netWorthDeltaMan: 16000,
        choiceNetWorthDeltaMan: 0,
        marketCompoundDeltaMan: 15500,
        cashflowDeltaMan: 500,
        incomeDeltaMan: 400,
        livingCostDeltaMan: -100,
        statDeltas: { career: 0, literacy: 4, happiness: 0, health: 0 },
      },
    };
    const passiveBeat = buildResultBeatIfMajor(prevState, nextState);
    expect(passiveBeat).not.toBeNull();
    expect(passiveBeat!.tone).toBe('positive');
    expect(passiveBeat!.headlineTag).toBe('시장 복리 도약');
    expect(passiveBeat!.incomeDeltaMan).toBe(400);
    expect(passiveBeat!.livingCostDeltaMan).toBe(-100);

    // 5b. Severe passive crash with positive statSum must NEVER emit positive tone
    const crashNextState: LifeSimState = {
      ...nextState,
      usStockMan: 1000,
      chronicle: [
        {
          ...nextState.chronicle[0]!,
          eventId: 'arc_corporate_s4_landing',
          netWorthMan: 4000,
          netWorthDeltaMan: -14000,
          choiceNetWorthDeltaMan: 0,
          marketCompoundDeltaMan: -14500,
          cashflowDeltaMan: 500,
          statDeltas: { career: 0, literacy: 2, happiness: 5, health: 5 },
        },
      ],
      lastTransition: {
        ...nextState.lastTransition!,
        netWorthDeltaMan: -14000,
        choiceNetWorthDeltaMan: 0,
        marketCompoundDeltaMan: -14500,
        cashflowDeltaMan: 500,
        statDeltas: { career: 0, literacy: 2, happiness: 5, health: 5 },
      },
    };
    const crashBeat = buildResultBeatIfMajor(prevState, crashNextState);
    expect(crashBeat).not.toBeNull();
    expect(crashBeat!.tone).toBe('negative');
    expect(crashBeat!.headlineTag).toBe('장세 자산 충격');

    // 5c. Opposing large choiceDelta vs netWorthDeltaMan must NEVER emit contradicting tone or choice-swing headline
    const opposingLossState: LifeSimState = {
      ...nextState,
      chronicle: [
        {
          ...nextState.chronicle[0]!,
          netWorthDeltaMan: -20400,
          choiceNetWorthDeltaMan: 3800,
          marketCompoundDeltaMan: -24200,
          cashflowDeltaMan: 0,
        },
      ],
      lastTransition: {
        ...nextState.lastTransition!,
        netWorthDeltaMan: -20400,
        choiceNetWorthDeltaMan: 3800,
        marketCompoundDeltaMan: -24200,
        cashflowDeltaMan: 0,
      },
    };
    const opposingLossBeat = buildResultBeatIfMajor(prevState, opposingLossState);
    expect(opposingLossBeat).not.toBeNull();
    expect(opposingLossBeat!.tone).toBe('neutral');
    expect(opposingLossBeat!.headlineTag).toBe('인생 전환점');

    const opposingGainState: LifeSimState = {
      ...nextState,
      chronicle: [
        {
          ...nextState.chronicle[0]!,
          netWorthDeltaMan: 18200,
          choiceNetWorthDeltaMan: -3200,
          marketCompoundDeltaMan: 21400,
          cashflowDeltaMan: 0,
        },
      ],
      lastTransition: {
        ...nextState.lastTransition!,
        netWorthDeltaMan: 18200,
        choiceNetWorthDeltaMan: -3200,
        marketCompoundDeltaMan: 21400,
        cashflowDeltaMan: 0,
      },
    };
    const opposingGainBeat = buildResultBeatIfMajor(prevState, opposingGainState);
    expect(opposingGainBeat).not.toBeNull();
    expect(opposingGainBeat!.tone).toBe('neutral');
    expect(opposingGainBeat!.headlineTag).toBe('인생 전환점');

    // 6. Structured breakdown parts carry semantic tones while keeping formatTurnDeltaBreakdown identical
    const parts = buildTurnDeltaBreakdownParts({
      fromYear: 2061,
      toYear: 2064,
      yearsElapsed: 3,
      netWorthDeltaMan: -25000,
      choiceNetWorthDeltaMan: 0,
      marketCompoundDeltaMan: -19000,
      cashflowDeltaMan: -6000,
    });
    expect(parts).toEqual([
      { id: 'choice', label: '선택', valueText: '0원', tone: 'neutral' },
      { id: 'market', label: '2061~2063년 투자', valueText: '-1.9억', tone: 'pressure' },
      { id: 'cashflow', label: '생활정산', valueText: '-6,000만', tone: 'pressure' },
    ]);
  });
});
