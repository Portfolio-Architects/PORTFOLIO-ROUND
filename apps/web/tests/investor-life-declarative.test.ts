import { describe, expect, it } from 'vitest';
import {
  ALL_LIFE_EVENTS,
  applyScaledStatDelta,
  createInitialLifeState,
  resolveChoiceEffect,
  startPlayingLife,
  withInvestorLifeRuntimeConfig,
} from '../src/lib/investor-life/engine.js';
import {
  compileDeclarativeEvents,
  DeclarativeLifeEventsArraySchema,
  GENERATED_LIFE_EVENTS,
  type DeclarativeLifeEvent,
} from '../src/lib/investor-life/generated-events.js';
import {
  auditEventAgeCopyConsistency,
  auditEventPoolIntegrity,
  auditEventsEraAnachronisms,
  auditEventWritingCompliance,
} from '../src/lib/investor-life/quality-rules.js';
import {
  DEFAULT_INVESTOR_LIFE_TUNING,
  INVESTOR_LIFE_TUNING,
  InvestorLifeTuningSchema,
} from '../src/lib/investor-life/tuning.js';
import { runHardGates } from '../../../scripts/investor-life-improve/hard-gates.js';

function makeValidDeclarativeEvent(
  overrides: Partial<DeclarativeLifeEvent> = {},
): DeclarativeLifeEvent {
  return {
    id: 'gen_midlife_health_checkup',
    category: 'life',
    minAge: 38,
    maxAge: 48,
    minYear: 1995,
    maxYear: 2055,
    priority: 54,
    weight: 1.2,
    conditions: {
      careers: ['conglomerate', 'sme_office', 'tech_it', 'public_servant'],
    },
    title: '마흔 언저리 종합검진 결과표',
    description:
      '건강검진 결과표에 혈압과 간 수치 주의 표시가 찍혔습니다. 야근과 회식을 줄일지 업무에 더 집중할지 갈림길에 섰습니다.',
    choices: [
      {
        id: 'cut_overtime_exercise',
        label: '야근을 줄이고 주 세 번 운동 루틴 시작하기',
        detail: '체력을 회복하는 대신 단기 승진 속도는 한 박자 쉬어 갑니다.',
        effect: {
          statsDelta: { health: 9, happiness: 4, career: -2 },
          outcomeText: '퇴근 후 걷기와 수면 시간을 되찾으며 체력 지표가 안정되었습니다.',
        },
      },
      {
        id: 'keep_pushing_project',
        label: '핵심 프로젝트를 끝낸 뒤 쉬기로 미루기',
        detail: '소득 역량과 보너스를 챙기지만 피로가 누적됩니다.',
        effect: {
          cashDeltaMan: 600,
          statsDelta: { career: 6, health: -6 },
          outcomeText: '성과 보너스를 챙겼지만 만성 피로가 어깨에 오래 남았습니다.',
        },
      },
      {
        id: 'balance_diet_checkup',
        label: '식단을 조절하며 정밀 검사와 약물 관리 병행하기',
        detail: '지출이 늘어나지만 일과 건강 균형을 맞춥니다.',
        effect: {
          cashDeltaMan: -300,
          statsDelta: { health: 5, literacy: 2 },
          outcomeText: '정기 검사와 식단 조절로 큰 무리 없이 직장 생활을 이어 갔습니다.',
        },
      },
    ],
    ...overrides,
  };
}

describe('인생 시뮬레이션 선언형 튜닝(tuning.json)·선언형 사건(generated-events.json) 및 품질 하드 게이트 검증', () => {
  it('기본 tuning.json과 generated-events.json이 유효하며 기존 스탯 체감·풀 무결성·마일스톤 우선순위를 보존한다', () => {
    expect(InvestorLifeTuningSchema.safeParse(INVESTOR_LIFE_TUNING).success).toBe(true);
    expect(DEFAULT_INVESTOR_LIFE_TUNING.statScaling).toEqual({
      under60Factor: 0.7,
      band60_69Factor: 0.5,
      band70_77Factor: 0.28,
      band78_84Factor: 0.18,
      band85_91MinRawDelta: 7,
      band92PlusMinRawDelta: 10,
    });
    expect(DEFAULT_INVESTOR_LIFE_TUNING.incomeDamping).toEqual({ thresholdMan: 9000, ratio: 0.55 });
    expect(Array.isArray(GENERATED_LIFE_EVENTS)).toBe(true);
    expect(auditEventPoolIntegrity(ALL_LIFE_EVENTS)).toEqual([]);

    // Choice stat overrides take effect cleanly via runtime override without mutating default
    const state = startPlayingLife(createInitialLifeState(2026));
    const ev = state.currentEvent!;
    const ch = ev.choices[0]!;
    const baseEff = resolveChoiceEffect(ev.id, ch, state, state.currentMarket);

    withInvestorLifeRuntimeConfig(
      {
        tuning: {
          ...INVESTOR_LIFE_TUNING,
          choiceStatOverrides: {
            [`${ev.id}:${ch.id}`]: { happiness: 5, health: -2 },
          },
        },
      },
      () => {
        const overridden = resolveChoiceEffect(ev.id, ch, state, state.currentMarket);
        expect(overridden.statsDelta?.happiness).toBe((baseEff.statsDelta?.happiness ?? 0) + 5);
        expect(overridden.statsDelta?.health).toBe((baseEff.statsDelta?.health ?? 0) - 2);
      },
    );

    // Custom stat scaling override alters applyScaledStatDelta cleanly and restores after scope
    const beforeOverride = applyScaledStatDelta(50, 10);
    withInvestorLifeRuntimeConfig(
      {
        tuning: {
          ...DEFAULT_INVESTOR_LIFE_TUNING,
          statScaling: {
            ...DEFAULT_INVESTOR_LIFE_TUNING.statScaling,
            under60Factor: 0.5,
          },
        },
      },
      () => {
        expect(applyScaledStatDelta(50, 10)).toBe(55);
      },
    );
    expect(applyScaledStatDelta(50, 10)).toBe(beforeOverride);

    // Critical milestone events (priority >= 88) cannot be crushed out of their turn by low weight override
    const probeProfile = createInitialLifeState(424242).profile;
    withInvestorLifeRuntimeConfig(
      {
        tuning: {
          ...DEFAULT_INVESTOR_LIFE_TUNING,
          eventWeightOverrides: { [probeProfile.openingEventId]: 0.25 },
        },
      },
      () => {
        const started = startPlayingLife(createInitialLifeState(424242));
        expect(started.age).toBe(0);
        expect(started.currentEvent?.id).toBe(probeProfile.openingEventId);
        expect(started.currentEvent?.id.startsWith('opening_0_')).toBe(true);
      },
    );
  });

  it('잘못된 tuning.json(단조성 위반·범위 초과·미등록 키)과 잘못된 선언형 사건을 Zod 및 하드 게이트가 차단한다', () => {
    const nonMonotonic = InvestorLifeTuningSchema.safeParse({
      ...DEFAULT_INVESTOR_LIFE_TUNING,
      statScaling: {
        ...DEFAULT_INVESTOR_LIFE_TUNING.statScaling,
        under60Factor: 0.45,
        band60_69Factor: 0.65,
      },
    });
    expect(nonMonotonic.success).toBe(false);

    // Boundary non-monotonicity: 84 -> 85 gain jumps from 0 to 1 when 4 * 0.08 rounds to 0
    const boundaryNonMonotonic = InvestorLifeTuningSchema.safeParse({
      ...DEFAULT_INVESTOR_LIFE_TUNING,
      statScaling: {
        ...DEFAULT_INVESTOR_LIFE_TUNING.statScaling,
        band78_84Factor: 0.08,
        band85_91MinRawDelta: 4,
        band92PlusMinRawDelta: 6,
      },
    });
    expect(boundaryNonMonotonic.success).toBe(false);

    // Contradictory declarative conditions (minNetWorthMan > maxNetWorthMan & flag overlap)
    const contradictoryNw = DeclarativeLifeEventsArraySchema.safeParse([
      makeValidDeclarativeEvent({
        id: 'gen_bad_nw_range',
        conditions: { minNetWorthMan: 50000, maxNetWorthMan: 10000 },
      }),
    ]);
    expect(contradictoryNw.success).toBe(false);

    const overlappingFlags = DeclarativeLifeEventsArraySchema.safeParse([
      makeValidDeclarativeEvent({
        id: 'gen_bad_flag_overlap',
        conditions: { requireFlags: ['married'], forbidFlags: ['married'] },
      }),
    ]);
    expect(overlappingFlags.success).toBe(false);

    const outOfRangeWeight = InvestorLifeTuningSchema.safeParse({
      ...INVESTOR_LIFE_TUNING,
      eventWeightOverrides: { youth_10_new_year_money: 8.5 },
    });
    expect(outOfRangeWeight.success).toBe(false);

    const unknownOverrideGate = runHardGates({
      rawTuning: {
        ...INVESTOR_LIFE_TUNING,
        eventWeightOverrides: { nonexistent_event_xyz: 1.5 },
      },
      rawGeneratedEvents: [],
      runShellChecks: false,
    });
    expect(unknownOverrideGate.passed).toBe(false);
    expect(unknownOverrideGate.failureReasons.join(' ')).toContain('nonexistent_event_xyz');

    const badPrefixEvent = DeclarativeLifeEventsArraySchema.safeParse([
      makeValidDeclarativeEvent({ id: 'invalid_no_gen_prefix' }),
    ]);
    expect(badPrefixEvent.success).toBe(false);

    const tooFewUnconditional = DeclarativeLifeEventsArraySchema.safeParse([
      makeValidDeclarativeEvent({
        choices: [
          ...makeValidDeclarativeEvent().choices.slice(0, 2),
          {
            ...makeValidDeclarativeEvent().choices[2]!,
            condition: { minStats: { literacy: 70 } },
          },
        ],
      }),
    ]);
    expect(tooFewUnconditional.success).toBe(false);
  });

  it('정상 선언형 사건은 컴파일·하드 게이트를 통과하고, 시대착오·AGENTS.md 금지어·장식기호 사건은 정확히 차단된다', () => {
    const goodEvent = makeValidDeclarativeEvent();
    const compiledGood = compileDeclarativeEvents([goodEvent]);
    expect(compiledGood).toHaveLength(1);
    expect(auditEventsEraAnachronisms(compiledGood)).toEqual([]);
    expect(auditEventWritingCompliance(compiledGood)).toEqual([]);

    const goodGate = runHardGates({
      rawTuning: INVESTOR_LIFE_TUNING,
      rawGeneratedEvents: [goodEvent],
      runShellChecks: false,
    });
    expect(goodGate.passed, goodGate.failureReasons.join(' | ')).toBe(true);
    expect(goodGate.gates.find((g) => g.name === 'preview_honesty')?.passed).toBe(true);

    // Era anachronism: ISA / 코인 allowed at 1985 -> blocked by shared quality-rules & hard gates
    const anachronisticEvent = makeValidDeclarativeEvent({
      id: 'gen_bad_era_isa_coin',
      minAge: 20,
      maxAge: 45,
      minYear: 1985,
      title: '중개형 ISA와 코인 투자 고민',
      description: '1980년대에도 스마트폰 앱으로 코인을 매수할지 고민합니다.',
    });
    const eraViolations = auditEventsEraAnachronisms(compileDeclarativeEvents([anachronisticEvent]));
    expect(eraViolations.length).toBeGreaterThan(0);

    const eraGate = runHardGates({
      rawTuning: INVESTOR_LIFE_TUNING,
      rawGeneratedEvents: [anachronisticEvent],
      runShellChecks: false,
    });
    expect(eraGate.passed).toBe(false);
    expect(eraGate.gates.find((g) => g.name === 'era_anachronisms')?.passed).toBe(false);

    // Regression: era anachronisms must NOT bypass via forbidFlags, maxNetWorthMan, minStats>85,
    // narrow minYear..maxYear gaps (2000..2001), choice.detail, or conditional choices
    const bypassCases: DeclarativeLifeEvent[] = [
      makeValidDeclarativeEvent({
        id: 'gen_bypass_forbid_flags',
        minAge: 20,
        maxAge: 45,
        minYear: 1985,
        conditions: { forbidFlags: ['bought_home'] },
        title: '중개형 ISA와 비트코인 투자',
      }),
      makeValidDeclarativeEvent({
        id: 'gen_bypass_max_nw',
        minAge: 20,
        maxAge: 45,
        minYear: 1985,
        conditions: { maxNetWorthMan: 30000 },
        title: '중개형 ISA와 비트코인 투자',
      }),
      makeValidDeclarativeEvent({
        id: 'gen_bypass_high_stats',
        minAge: 20,
        maxAge: 45,
        minYear: 1985,
        conditions: { minStats: { literacy: 92 } },
        title: '중개형 ISA와 비트코인 투자',
      }),
      makeValidDeclarativeEvent({
        id: 'gen_bypass_year_gap',
        minAge: 20,
        maxAge: 45,
        minYear: 2000,
        maxYear: 2001,
        title: '비트코인 ETF 매수 고민',
      }),
      makeValidDeclarativeEvent({
        id: 'gen_bypass_choice_detail',
        minAge: 20,
        maxAge: 45,
        minYear: 1985,
        choices: [
          {
            ...makeValidDeclarativeEvent().choices[0]!,
            detail: '스마트폰 앱으로 코인을 매수합니다.',
          },
          ...makeValidDeclarativeEvent().choices.slice(1),
        ],
      }),
      makeValidDeclarativeEvent({
        id: 'gen_bypass_cond_choice',
        minAge: 20,
        maxAge: 45,
        minYear: 1985,
        choices: [
          ...makeValidDeclarativeEvent().choices,
          {
            id: 'secret_isa_opt',
            label: '중개형 ISA 계좌로 절세하기',
            detail: '비과세 혜택을 챙깁니다.',
            condition: { requireFlags: ['custom_unlisted_flag'] },
            effect: { outcomeText: '절세 계좌로 세금을 줄였습니다.' },
          },
        ],
      }),
    ];

    for (const bypassEv of bypassCases) {
      const violations = auditEventsEraAnachronisms(compileDeclarativeEvents([bypassEv]));
      expect(violations.length, `${bypassEv.id} must NOT bypass era anachronism audit`).toBeGreaterThan(0);
    }

    // AGENTS.md forbidden phrase & decorative punctuation -> blocked by shared quality-rules & hard gates
    const slopEvent = makeValidDeclarativeEvent({
      id: 'gen_bad_agents_slop',
      title: '마흔의 기로 — 공식이 깨졌다',
      description: '결국 게임의 룰이 달라졌다. 이 선택은 신호탄이 될지 모릅니다.',
    });
    const writingViolations = auditEventWritingCompliance(compileDeclarativeEvents([slopEvent]));
    expect(writingViolations.some((v) => v.kind === 'decorative_punctuation')).toBe(true);
    expect(writingViolations.some((v) => v.kind === 'forbidden_phrase')).toBe(true);

    const slopGate = runHardGates({
      rawTuning: INVESTOR_LIFE_TUNING,
      rawGeneratedEvents: [slopEvent],
      runShellChecks: false,
    });
    expect(slopGate.passed).toBe(false);
    expect(slopGate.gates.find((g) => g.name === 'writing_compliance')?.passed).toBe(false);

    // Age-copy mismatch in declarative event -> blocked by shared quality-rules & hard gates
    const ageMismatchEvent = makeValidDeclarativeEvent({
      id: 'gen_bad_age_copy',
      minAge: 72,
      maxAge: 94,
      title: '일흔 중반, 거동과 노후 돌봄 거처 결정',
    });
    expect(auditEventAgeCopyConsistency(compileDeclarativeEvents([ageMismatchEvent])).length).toBeGreaterThan(0);
    const ageGate = runHardGates({
      rawTuning: INVESTOR_LIFE_TUNING,
      rawGeneratedEvents: [ageMismatchEvent],
      runShellChecks: false,
    });
    expect(ageGate.passed).toBe(false);
    expect(ageGate.gates.find((g) => g.name === 'writing_compliance')?.passed).toBe(false);
  }, 20_000);
});
