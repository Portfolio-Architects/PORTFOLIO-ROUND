import { describe, expect, it } from 'vitest';
import { formatTurnDeltaBreakdown } from '../src/components/investor-life/investor-life-ui-helpers.js';
import {
  ALL_LIFE_EVENTS,
  createInitialLifeState,
  getVisibleChoices,
  resolveEventDescription,
  resolveYearlyChoice,
  startPlayingLife,
} from '../src/lib/investor-life/engine.js';
import { resolveMarketYear } from '../src/lib/investor-life/market-timeline.js';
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
      while (state.phase === 'playing' && state.currentEvent) {
        const choices = getVisibleChoices(state.currentEvent, state, state.currentMarket);
        const picked = choices[seed % choices.length]!;
        const next = resolveYearlyChoice(state, picked.id);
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
});
