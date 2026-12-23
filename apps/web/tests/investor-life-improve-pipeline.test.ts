import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { OPENING_EVENT_IDS } from '../src/lib/investor-life/birth.js';
import { createInitialLifeState, startPlayingLife } from '../src/lib/investor-life/engine.js';
import {
  auditChoiceContextHonesty,
  auditChoiceLabelErgonomics,
  auditChoicePreviewHonesty,
  auditChoiceTelegraphing,
  auditCumulativeLedgerConsistency,
  auditEndingsWritingCompliance,
  auditEventAgeCopyConsistency,
  auditEventPoolIntegrity,
  auditEventsEraAnachronisms,
  auditEventWritingCompliance,
  auditHumanCommonSenseDilemma,
  auditOpenEndingConsistency,
  auditOutcomeTextConsistency,
  auditStoryImmersionConsistency,
  auditTurnLedgerAndBeatConsistency,
  detectChoiceContextMismatch,
  detectKoreanParticleRoMismatch,
  detectNamedEntityParticleMismatch,
  detectOutcomeContextMismatch,
  findForbiddenAiPhrases,
  hasDecorativePunctuation,
} from '../src/lib/investor-life/quality-rules.js';
import {
  estimateDoubleEntryNetWorthDelta,
  stripNarrativeKeys,
} from '../src/lib/investor-life/quality-rules/choice-preview.js';
import { buildHubAuditProbeStates } from '../src/lib/investor-life/quality-rules/hub-audit-probes.js';
import type { LifeEventDefinition, LifeSimState } from '../src/lib/investor-life/types.js';
import { DEFAULT_INVESTOR_LIFE_TUNING, INVESTOR_LIFE_TUNING } from '../src/lib/investor-life/tuning.js';
import type { InvestorLifeTelemetrySummary } from '../src/lib/queries/investor-life-telemetry.js';
import {
  loadLocalDotEnv,
  redactInvestorLifeFatalMessage,
  runApplyLoop,
  runFeedbackCommand,
  runVerifyCommand,
} from '../../../scripts/investor-life-improve/cli.js';
import {
  evaluateSimulationSync,
  fetchRemoteLiveTelemetry,
  FIXED_MILESTONE_IDS,
  formatDiagnosisMarkdown,
} from '../../../scripts/investor-life-improve/evaluator.js';
import {
  median,
  normalizedShannonEntropy,
  round2,
  shannonEntropyBits,
} from '../../../scripts/investor-life-improve/evaluator-types.js';
import { runHardGates } from '../../../scripts/investor-life-improve/hard-gates.js';
import { PERSONA_IDS } from '../../../scripts/investor-life-improve/personas.js';
import {
  buildPatchPrompts,
  extractJsonString,
  GeminiWithWorkersAiPatchProposer,
  mergeGeneratedEvents,
  type PatchProposer,
} from '../../../scripts/investor-life-improve/proposer.js';
import {
  appendCycleHistory,
  createEmptyTaste,
  formatTasteForPrompt,
  loadInvestorLifeTaste,
  recordOperatorFeedback,
  saveInvestorLifeTaste,
  writeFileAtomicUtf8,
} from '../../../scripts/investor-life-improve/taste.js';

function createTempWorkspaceFiles(): {
  dir: string;
  tuningPath: string;
  generatedEventsPath: string;
  tastePath: string;
} {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'investor-life-improve-test-'));
  const tuningPath = path.join(dir, 'tuning.json');
  const generatedEventsPath = path.join(dir, 'generated-events.json');
  const tastePath = path.join(dir, 'investor-life-taste.json');
  fs.writeFileSync(
    tuningPath,
    `${JSON.stringify(DEFAULT_INVESTOR_LIFE_TUNING, null, 2)}\n`,
    'utf-8',
  );
  fs.writeFileSync(generatedEventsPath, '[]\n', 'utf-8');
  saveInvestorLifeTaste(createEmptyTaste('2026-12-07'), tastePath);
  return { dir, tuningPath, generatedEventsPath, tastePath };
}

describe('인생 시뮬레이션 재귀적 자기개선 파이프라인 (봇·채점기·자율 롤백 루프·취향 승격)', () => {
  it('7종 페르소나 봇 시뮬레이션이 100% 결정적으로 재현되고 가짜 딜레마 주입 및 실유저 텔레메트리 병합에 정확히 반응한다', () => {
    const runA = evaluateSimulationSync({ runs: 70 });
    const runB = evaluateSimulationSync({ runs: 70 });

    expect(PERSONA_IDS).toHaveLength(7);
    expect(runA.fitness).toEqual(runB.fitness);
    expect(runA.metrics).toEqual(runB.metrics);
    expect(runA.endingDistribution).toEqual(runB.endingDistribution);
    expect(runA.endingDistribution).toHaveLength(60);
    expect(runA.eventPoolSize).toBeGreaterThanOrEqual(300);
    expect(runA.metrics.avgTurns).toBeGreaterThan(20);
    expect(runA.metrics.openEndingConsistencyErrors).toBe(0);
    expect(runA.metrics.uniqueOpenEndingTitles).toBeGreaterThan(10);
    expect(runA.metrics.arcEntryRatePct).toBeGreaterThan(0);
    expect(runA.metrics.avgChoicePersonaJsd).toBeGreaterThan(0);
    expect(runA.metrics.conditionalChoiceAlertCount).toBeGreaterThanOrEqual(0);
    for (const openingId of OPENING_EVENT_IDS) {
      expect(FIXED_MILESTONE_IDS.has(openingId)).toBe(true);
    }
    expect(FIXED_MILESTONE_IDS.has('life_60_retirement_crossroad')).toBe(true);
    expect(runA.metrics.maxNonMilestoneExposurePct).toBeGreaterThan(0);
    expect(runA.metrics.maxNonMilestoneExposurePct).toBeLessThan(70);
    expect(runA.metrics.avgLifespanAll).toBeGreaterThan(78);
    // runs: 70 yields only ~6 non-retired future-cohort (birthYear > 2005) runs, so a single early
    // mortality roll creates ±7y sampling noise; verify cohort lifespan monotonicity on runs: 700.
    const cohortLifespanRun = evaluateSimulationSync({ runs: 700 });
    expect(cohortLifespanRun.metrics.avgLifespanAll).toBeGreaterThan(78);
    expect(cohortLifespanRun.metrics.avgLifespanPre1965).toBeLessThan(
      cohortLifespanRun.metrics.avgLifespanModern,
    );
    expect(cohortLifespanRun.metrics.avgLifespanModern).toBeLessThan(
      cohortLifespanRun.metrics.avgLifespanFuture,
    );
    expect(runA.arcBalanceSummary).toHaveLength(10);
    expect(runA.metrics.middleMedianNetWorthMan).toBeGreaterThan(0);
    expect(Number.isFinite(runA.metrics.over10EokRatePct)).toBe(true);
    expect(Number.isFinite(runA.metrics.safetyFamilyBankruptcyRatePct)).toBe(true);
    expect(runA.metrics.debtWealthBandRatePct).toBeGreaterThanOrEqual(0);
    expect(runA.metrics.debtWealthBandRatePct).toBeLessThanOrEqual(100);
    expect(runA.metrics.seniorOnsetDebtCount).toBeGreaterThanOrEqual(0);
    expect(runA.metrics.lifeAxisMaxSharePct).toBeGreaterThan(0);
    expect(runA.metrics.lifeAxisMinSharePct).toBeGreaterThanOrEqual(0);
    expect(runA.metrics.lifeAxisNormalizedEntropy).toBeGreaterThan(0);
    expect(runA.metrics.lowEntropyEventCount).toBe(runA.lowEntropyEvents.length);
    expect(runA.metrics.lowJsdEventCount).toBe(runA.lowJsdEvents.length);
    expect(runA.metrics.choiceContextMismatchCount).toBe(0);
    expect(runA.metrics.obviousDilemmaEventCount).toBe(0);
    expect(runA.metrics.outcomeConsistencyErrorCount).toBe(0);
    expect(runA.metrics.ledgerConsistencyErrorCount).toBe(0);
    expect(runA.metrics.storyImmersionErrorCount).toBe(0);
    expect(runA.obviousDilemmaEvents).toEqual([]);
    const markdown = formatDiagnosisMarkdown(runA);
    expect(markdown).toContain('# 투자 인생 시뮬레이션 진단 리포트');
    expect(markdown).toContain('노후 적자 요약');
    expect(markdown).toContain('저엔트로피 사건 상위 목록');
    expect(markdown).toContain('전략 분화 저하 사건 상위 목록');
    expect(markdown).toContain('인간 상식 기준 뻔한 딜레마 진단');
    expect(markdown).toContain('결과 문구·누적 장부·서사 몰입 메타 감사');
    expect(markdown).toContain('상식뻔함 0건');
    expect(markdown).toContain('10개 삶의 축 분포');
    expect(markdown).toContain('평균 진행 스텝');
    expect(markdown).not.toContain('목표 45~55회');
    expect(runA.fitness.totalScore).toBeGreaterThan(40);
    expect(runA.fitness.totalScore).toBeLessThanOrEqual(100);
    expect(runA.metrics.invariantErrorCount).toBe(0);
    expect(runA.fitness.liveEngagementIncluded).toBe(false);
    expect(runA.liveTelemetryMode).toBe('bot_only');

    // Injecting severe fake-dilemma skew on age-10 common childhood event drops choiceDilemmaScore
    const skewedTuning = {
      ...DEFAULT_INVESTOR_LIFE_TUNING,
      choiceStatOverrides: {
        'youth_10_new_year_money:open_savings_book': {
          career: 8,
          literacy: 8,
          happiness: 8,
          health: 8,
        },
        'youth_10_new_year_money:buy_first_stock': {
          career: -8,
          literacy: -8,
          happiness: -8,
          health: -8,
        },
        'youth_10_new_year_money:buy_game_console': {
          career: -8,
          literacy: -8,
          happiness: -8,
          health: -8,
        },
        'youth_10_new_year_money:split_half_save_enjoy': {
          career: -8,
          literacy: -8,
          happiness: -8,
          health: -8,
        },
        'youth_10_new_year_money:split_us_etf_genz': {
          career: -8,
          literacy: -8,
          happiness: -8,
          health: -8,
        },
      },
    };
    const skewedRun = evaluateSimulationSync({ runs: 70, tuningOverride: skewedTuning });
    const starterSkew = skewedRun.skewedEvents.find(
      (e) => e.eventId === 'youth_10_new_year_money',
    );
    expect(starterSkew).toBeDefined();
    expect(starterSkew!.dominantChoiceId).toBe('open_savings_book');
    expect(starterSkew!.dominantSharePct).toBeGreaterThanOrEqual(82);
    expect(skewedRun.metrics.deadChoiceEventCount).toBeGreaterThanOrEqual(1);
    expect(
      skewedRun.deadChoiceEvents.some((e) => e.eventId === 'youth_10_new_year_money'),
    ).toBe(true);
    expect(skewedRun.metrics.obviousDilemmaEventCount).toBeGreaterThanOrEqual(1);
    expect(
      skewedRun.obviousDilemmaEvents.some((e) => e.eventId === 'youth_10_new_year_money'),
    ).toBe(true);
    expect(skewedRun.fitness.choiceDilemmaScore).toBeLessThanOrEqual(
      runA.fitness.choiceDilemmaScore,
    );

    // Merging live telemetry (N=100 >= 20) activates humanEngagementScore & liveWeight = 0.2
    const liveTelemetry: InvestorLifeTelemetrySummary = {
      generatedAt: '2026-12-07T09:00:00.000Z',
      choices: [
        {
          eventId: 'youth_10_new_year_money',
          totalPicks: 100,
          choices: [
            { choiceId: 'buy_first_stock', pickCount: 95, sharePct: 95 },
            { choiceId: 'open_savings_book', pickCount: 3, sharePct: 3 },
            { choiceId: 'buy_game_console', pickCount: 2, sharePct: 2 },
          ],
        },
      ],
      funnel: {
        totalRuns: 100,
        completedRuns: 62,
        abandonedRuns: 38,
        completionRatePct: 62,
        buckets: [
          { ageBucket: '0-9', completed: 0, abandoned: 1 },
          { ageBucket: '10-19', completed: 0, abandoned: 4 },
          { ageBucket: '20-29', completed: 0, abandoned: 6 },
          { ageBucket: '30-39', completed: 0, abandoned: 18 },
          { ageBucket: '40-49', completed: 0, abandoned: 5 },
          { ageBucket: '50-59', completed: 2, abandoned: 4 },
          { ageBucket: '60-69', completed: 15, abandoned: 0 },
          { ageBucket: '70-79', completed: 18, abandoned: 0 },
          { ageBucket: '80-89', completed: 19, abandoned: 0 },
          { ageBucket: '90-99', completed: 6, abandoned: 0 },
          { ageBucket: '100+', completed: 2, abandoned: 0 },
        ],
      },
      reactions: {
        totalVotes: 40,
        byCode: { fun: 22, moved: 12, predictable: 6 },
        byEnding: [
          { endingId: 'steady_ordinary_life', fun: 2, moved: 1, predictable: 5, total: 8 },
        ],
      },
    };

    const blended = evaluateSimulationSync({ runs: 70, liveTelemetry });
    expect(blended.liveTelemetryMode).toBe('blended');
    expect(blended.fitness.liveEngagementIncluded).toBe(true);
    expect(blended.fitness.liveWeight).toBe(0.2);
    expect(blended.fitness.humanEngagementScore).not.toBeNull();
    expect(blended.metrics.liveCompletionRatePct).toBe(62);
    expect(blended.metrics.livePeakDropBucket).toBe('30-39');
    expect(blended.metrics.livePositiveReactionRatePct).toBe(85);
  }, 45_000);

  it('--apply 3라운드 자율 루프가 게이트 실패·점수 하락 시 자동 롤백하고 이전 실패 사유를 전달해 개선 패치를 채택한다', async () => {
    const tmp = createTempWorkspaceFiles();
    try {
      const seenFailuresPerRound: string[][] = [];
      const mockProposer: PatchProposer = {
        async propose(ctx) {
          seenFailuresPerRound.push([...ctx.previousFailures]);

          if (ctx.round === 1) {
            // Round 1: Forbidden AGENTS.md phrase + anachronism -> must fail hard gate & rollback
            return {
              provider: 'mock',
              fallbackUsed: false,
              proposal: {
                rationale: '1라운드 실패 테스트용 시대착오 사건 제안',
                targetAxes: ['event_coverage'],
                newEvents: [
                  {
                    id: 'gen_round1_bad_era',
                    category: 'market',
                    minAge: 20,
                    maxAge: 40,
                    minYear: 1985,
                    priority: 55,
                    weight: 1,
                    title: '비트코인 급등 — 공식이 깨졌다',
                    description: '1985년에 스마트폰 앱으로 코인 투자를 고민합니다.',
                    choices: [
                      {
                        id: 'opt_a',
                        label: '일부 매수하기',
                        detail: '소액만 참여합니다.',
                        effect: { statsDelta: { literacy: 2 }, outcomeText: '소액 참여로 경험만 쌓았습니다.' },
                      },
                      {
                        id: 'opt_b',
                        label: '지켜보기',
                        detail: '관망합니다.',
                        effect: { statsDelta: { happiness: 1 }, outcomeText: '관망하며 현금을 지켰습니다.' },
                      },
                      {
                        id: 'opt_c',
                        label: '예금 유지하기',
                        detail: '원금을 지킵니다.',
                        effect: { statsDelta: { health: 1 }, outcomeText: '원금을 지키며 안정을 택했습니다.' },
                      },
                    ],
                  },
                ],
              },
            };
          }

          if (ctx.round === 2) {
            // Round 2: Valid schema, passes hard gates, but makes NO improvement -> must reject & rollback
            return {
              provider: 'mock',
              fallbackUsed: false,
              proposal: {
                rationale: '2라운드 무개선 패치 테스트',
                targetAxes: ['choice_dilemma'],
                tuningPatch: {},
                newEvents: [],
              },
            };
          }

          // Round 3: Apply proven curated weight balance overrides to recover blind-spot coverage
          return {
            provider: 'mock',
            fallbackUsed: false,
            proposal: {
              rationale: '3라운드 미노출 사각 사건 가중치 균형 조정으로 노출 커버리지 및 종합 건강도 개선',
              targetAxes: ['event_coverage', 'choice_dilemma'],
              tuningPatch: {
                statScaling: { ...INVESTOR_LIFE_TUNING.statScaling },
                incomeDamping: { ...INVESTOR_LIFE_TUNING.incomeDamping },
                eventWeightOverrides: { ...INVESTOR_LIFE_TUNING.eventWeightOverrides },
                choiceStatOverrides: {},
              },
              newEvents: [],
            },
          };
        },
      };

      const res = await runApplyLoop({
        rounds: 3,
        runs: 240,
        verifyRuns: 240,
        offline: true,
        runShellChecks: false,
        writeDiagnosisReport: false,
        pathsOverride: {
          tuningPath: tmp.tuningPath,
          generatedEventsPath: tmp.generatedEventsPath,
          tastePath: tmp.tastePath,
        },
        proposer: mockProposer,
      });

      expect(res.accepted).toBe(true);
      expect(res.acceptedRound).toBe(3);
      expect(res.roundsUsed).toBe(3);
      expect(res.afterScore).toBeGreaterThan(res.beforeScore);
      expect(res.rounds[0]?.gatesPassed).toBe(false);
      expect(res.rounds[1]?.gatesPassed).toBe(true);
      expect(res.rounds[1]?.accepted).toBe(false);
      expect(res.rounds[2]?.accepted).toBe(true);

      // Verify failure reasons flowed from Round 1 -> Round 2 -> Round 3
      expect(seenFailuresPerRound[0]).toEqual([]);
      expect(seenFailuresPerRound[1]?.length).toBeGreaterThan(0);
      expect(seenFailuresPerRound[2]?.some((r) => r.includes('did not improve'))).toBe(true);

      // Winning patch persisted to tuning.json and bad Round-1 event was rolled back
      const savedEvents = JSON.parse(fs.readFileSync(tmp.generatedEventsPath, 'utf-8')) as unknown[];
      expect(savedEvents).toEqual([]);
      const savedTuning = JSON.parse(fs.readFileSync(tmp.tuningPath, 'utf-8')) as {
        eventWeightOverrides: Record<string, number>;
      };
      expect(Object.keys(savedTuning.eventWeightOverrides).length).toBeGreaterThan(0);

      // Cycle history recorded in taste JSON
      const updatedTaste = loadInvestorLifeTaste(tmp.tastePath);
      expect(updatedTaste.cycleHistory).toHaveLength(1);
      expect(updatedTaste.cycleHistory[0]?.accepted).toBe(true);
      expect(updatedTaste.cycleHistory[0]?.delta).toBeGreaterThan(0);

      // Also test full rollback when every round fails
      const snapshotBeforeFail = fs.readFileSync(tmp.tuningPath, 'utf-8');
      const alwaysFailProposer: PatchProposer = {
        async propose() {
          return {
            provider: 'mock',
            fallbackUsed: false,
            proposal: {
              rationale: '유효하지만 개선 없는 패치',
              targetAxes: ['balance'],
              tuningPatch: { eventWeightOverrides: { youth_10_new_year_money: 1 } },
              newEvents: [],
            },
          };
        },
      };
      const failRes = await runApplyLoop({
        rounds: 2,
        runs: 48,
        verifyRuns: 48,
        offline: true,
        runShellChecks: false,
        writeDiagnosisReport: false,
        pathsOverride: {
          tuningPath: tmp.tuningPath,
          generatedEventsPath: tmp.generatedEventsPath,
          tastePath: tmp.tastePath,
        },
        proposer: alwaysFailProposer,
      });
      expect(failRes.accepted).toBe(false);
      expect(fs.readFileSync(tmp.tuningPath, 'utf-8')).toBe(snapshotBeforeFail);
    } finally {
      fs.rmSync(tmp.dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('--feedback이 1회 승인 시 가설 기록, 2회 승인 시 확정 설계 원칙 자동 승격 및 반려 이력 기록을 정확히 수행한다', () => {
    const tmp = createTempWorkspaceFiles();
    try {
      const first = runFeedbackCommand({
        decision: 'accept',
        axis: 'choice_dilemma',
        note: '중반부 이직과 휴식 선택지 보상을 비슷한 체감으로 유지한다',
        tastePath: tmp.tastePath,
        today: '2026-12-07',
      });
      expect(first.action).toBe('hypothesis_recorded');
      expect(first.updatedTaste.activeHypotheses).toHaveLength(1);
      expect(first.updatedTaste.confirmedDesignRules).toHaveLength(0);

      const second = runFeedbackCommand({
        decision: 'accept',
        axis: 'choice_dilemma',
        note: '중반부 이직과 휴식 선택지 보상을 비슷한 체감으로 유지한다',
        tastePath: tmp.tastePath,
        today: '2026-12-08',
      });
      expect(second.action).toBe('promoted');
      expect(second.updatedTaste.activeHypotheses).toHaveLength(0);
      expect(second.updatedTaste.confirmedDesignRules).toHaveLength(1);
      expect(second.updatedTaste.confirmedDesignRules[0]?.evidenceCount).toBe(2);
      expect(second.updatedTaste.confirmedDesignRules[0]?.userConfirmed).toBe(true);

      const rejected = runFeedbackCommand({
        decision: 'reject',
        axis: 'ending_balance',
        note: '파산 조건을 완화하면 긴장감이 떨어져 반려',
        id: 'exp-loose-bankruptcy',
        tastePath: tmp.tastePath,
        today: '2026-12-08',
      });
      expect(rejected.action).toBe('rejected_recorded');
      expect(rejected.updatedTaste.rejectedExperiments).toHaveLength(1);

      // Second distinct rule promoted on the SAME axis must get a unique ID (no duplicate IDs)
      runFeedbackCommand({
        decision: 'accept',
        axis: 'choice_dilemma',
        note: '초반 세뱃돈 선택지의 위험과 안정 보상을 균형 있게 유지한다',
        tastePath: tmp.tastePath,
        today: '2026-12-09',
      });
      const promotedSecond = runFeedbackCommand({
        decision: 'accept',
        axis: 'choice_dilemma',
        note: '초반 세뱃돈 선택지의 위험과 안정 보상을 균형 있게 유지한다',
        tastePath: tmp.tastePath,
        today: '2026-12-10',
      });
      expect(promotedSecond.action).toBe('promoted');
      const ruleIds = promotedSecond.updatedTaste.confirmedDesignRules.map((r) => r.id);
      expect(new Set(ruleIds).size).toBe(ruleIds.length);

      // Rejecting an axis without specifying --id drops any matching activeHypothesis on that axis
      runFeedbackCommand({
        decision: 'accept',
        axis: 'youth_pacing',
        note: '임시 가설',
        tastePath: tmp.tastePath,
        today: '2026-12-10',
      });
      const rejectedAxis = runFeedbackCommand({
        decision: 'reject',
        axis: 'youth_pacing',
        note: '테스트 후 방향 철회',
        tastePath: tmp.tastePath,
        today: '2026-12-10',
      });
      expect(
        rejectedAxis.updatedTaste.activeHypotheses.some((h) => h.axis === 'youth_pacing'),
      ).toBe(false);

      const promptSummary = formatTasteForPrompt(loadInvestorLifeTaste(tmp.tastePath));
      expect(promptSummary).toContain('중반부 이직과 휴식 선택지 보상을 비슷한 체감으로 유지한다');
      expect(promptSummary).toContain('파산 조건을 완화하면 긴장감이 떨어져 반려');
    } finally {
      fs.rmSync(tmp.dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('Gemini 429 쿼터 초과 시 Cloudflare Workers AI로 자동 폴백하고 --verify가 기준선 대비 변화를 산출한다', async () => {
    const calledUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      calledUrls.push(url);
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response('rate limit', { status: 429 });
      }
      return new Response(
        JSON.stringify({
          result: {
            response: JSON.stringify({
              rationale: 'Workers AI 폴백 패치 제안',
              targetAxes: ['choice_dilemma'],
              tuningPatch: {
                eventWeightOverrides: { youth_school_festival_booth: 2.0 },
              },
              newEvents: [],
            }),
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const proposer = new GeminiWithWorkersAiPatchProposer({
      geminiApiKey: 'fake-gemini-key',
      cloudflareAccountId: 'fake-cf-acc',
      cloudflareWorkersAiToken: 'fake-cf-token',
      fetchFn: mockFetch,
    });

    const diag = evaluateSimulationSync({ runs: 36 });
    const prompts = buildPatchPrompts({
      round: 1,
      maxRounds: 3,
      diagnosis: diag,
      currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
      currentGeneratedEvents: [],
      taste: createEmptyTaste('2026-12-07'),
      previousFailures: [],
    });
    expect(prompts.userPrompt).toContain('"statScaling"');
    expect(prompts.userPrompt).toContain('"incomeDamping"');
    expect(prompts.userPrompt).toContain('"topDeadChoiceEvents"');
    expect(prompts.userPrompt).toContain('"conditionalChoiceAlerts"');
    expect(prompts.userPrompt).toContain('"arcBalanceSummary"');
    expect(prompts.userPrompt).toContain('"conditions"');
    expect(prompts.userPrompt).toContain('"outcomeText"');
    expect(prompts.userPrompt).toContain('0..132');
    expect(prompts.userPrompt).toContain('1900..2160');
    expect(prompts.userPrompt).toContain('"debtWealthBandRatePct"');
    expect(prompts.userPrompt).toContain('"lifeAxisMaxSharePct"');
    expect(prompts.userPrompt).toContain('"topLowEntropyEvents"');

    const res = await proposer.propose({
      round: 1,
      maxRounds: 3,
      diagnosis: diag,
      currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
      currentGeneratedEvents: [],
      taste: createEmptyTaste('2026-12-07'),
      previousFailures: [],
    });

    expect(res.provider).toBe('workers_ai');
    expect(res.fallbackUsed).toBe(true);
    expect(calledUrls).toHaveLength(2);
    expect(calledUrls[0]).toContain('generativelanguage.googleapis.com');
    expect(calledUrls[1]).toContain('api.cloudflare.com/client/v4/accounts/fake-cf-acc/ai/run/');

    // Gemini 2.5 Flash thinking part + JSON answer part must extract the non-thought JSON cleanly
    const thinkingGeminiProposer = new GeminiWithWorkersAiPatchProposer({
      geminiApiKey: 'fake-gemini-key',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    { thought: true, text: 'Let me think carefully about the JSON {not valid}...' },
                    {
                      text: JSON.stringify({
                        rationale: 'Thinking 응답 파싱 테스트',
                        targetAxes: ['event_coverage'],
                        tuningPatch: { eventWeightOverrides: { youth_school_festival_booth: 1.8 } },
                        newEvents: [],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    });
    const thinkRes = await thinkingGeminiProposer.propose({
      round: 1,
      maxRounds: 3,
      diagnosis: diag,
      currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
      currentGeneratedEvents: [],
      taste: createEmptyTaste('2026-12-07'),
      previousFailures: [],
    });
    expect(thinkRes.provider).toBe('gemini');
    expect(thinkRes.proposal.rationale).toBe('Thinking 응답 파싱 테스트');

    // Network/timeout failure on Gemini also falls back cleanly to Workers AI
    const netFallbackProposer = new GeminiWithWorkersAiPatchProposer({
      geminiApiKey: 'fake-gemini-key',
      cloudflareAccountId: 'fake-cf-acc',
      cloudflareWorkersAiToken: 'fake-cf-token',
      fetchFn: async (input) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (url.includes('generativelanguage.googleapis.com')) {
          throw new TypeError('fetch failed');
        }
        return new Response(
          JSON.stringify({
            result: {
              response: JSON.stringify({
                rationale: '네트워크 오류 폴백',
                targetAxes: ['event_coverage'],
                tuningPatch: {},
                newEvents: [],
              }),
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    });
    const netFallbackRes = await netFallbackProposer.propose({
      round: 1,
      maxRounds: 3,
      diagnosis: diag,
      currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
      currentGeneratedEvents: [],
      taste: createEmptyTaste('2026-12-07'),
      previousFailures: [],
    });
    expect(netFallbackRes.provider).toBe('workers_ai');
    expect(netFallbackRes.fallbackUsed).toBe(true);

    // Verify command compares against a baseline diagnosis JSON and validates all in-process hard gates
    const tmp = createTempWorkspaceFiles();
    try {
      const baselinePath = path.join(tmp.dir, 'baseline.json');
      fs.writeFileSync(baselinePath, JSON.stringify(diag), 'utf-8');
      const verify = await runVerifyCommand({
        baselinePath,
        runs: 36,
        offline: true,
        runShellChecks: false,
      });
      expect(verify.passed).toBe(true);
      expect(verify.baselineScore).toBe(diag.fitness.totalScore);
      expect(verify.currentScore).toBe(diag.fitness.totalScore);
      expect(verify.delta).toBe(0);

      // Verify command returns structured passed=false (never crashes) when declarative JSON is invalid
      const badRoot = path.join(tmp.dir, 'bad-repo');
      const badDataDir = path.join(badRoot, 'apps', 'web', 'src', 'data', 'investor-life');
      fs.mkdirSync(badDataDir, { recursive: true });
      fs.writeFileSync(path.join(badDataDir, 'tuning.json'), JSON.stringify({ version: 1, bad: true }), 'utf-8');
      fs.writeFileSync(path.join(badDataDir, 'generated-events.json'), '[]', 'utf-8');
      const badVerify = await runVerifyCommand({
        repoRoot: badRoot,
        runs: 24,
        offline: true,
        runShellChecks: false,
      });
      expect(badVerify.passed).toBe(false);
      expect(badVerify.currentScore).toBeNull();
      expect(badVerify.gates.failureReasons.length).toBeGreaterThan(0);

      // RSI Cycle 55: balanced-brace JSON extraction ignores trailing {prose},
      // fetchRemoteLiveTelemetry rejects non-http(s) siteUrl without leaking token,
      // NaN timeoutMs falls back safely, and atomic save leaves zero .tmp files
      const extracted = extractJsonString(
        'Here is the patch: {"rationale":"ok","a":"{inner}"} trailing note {not json}',
      );
      expect(JSON.parse(extracted)).toEqual({ rationale: 'ok', a: '{inner}' });

      let fetchCalled = false;
      const blocked = await fetchRemoteLiveTelemetry({
        siteUrl: 'file:///etc/passwd',
        ingestToken: 'secret-token',
        fetchFn: async () => {
          fetchCalled = true;
          return new Response('{}', { status: 200 });
        },
      });
      expect(blocked).toBeNull();
      expect(fetchCalled).toBe(false);

      const nanTimeoutProposer = new GeminiWithWorkersAiPatchProposer({
        geminiApiKey: 'fake-key',
        timeoutMs: Number.NaN,
        fetchFn: async () =>
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          rationale: 'NaN 타임아웃 가드 테스트',
                          targetAxes: ['event_coverage'],
                          tuningPatch: {},
                          newEvents: [],
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      });
      const nanTimeoutRes = await nanTimeoutProposer.propose({
        round: 1,
        maxRounds: 1,
        diagnosis: diag,
        currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
        currentGeneratedEvents: [],
        taste: createEmptyTaste('2026-12-07'),
        previousFailures: [],
      });
      expect(nanTimeoutRes.proposal.rationale).toBe('NaN 타임아웃 가드 테스트');

      const strayTemps = fs.readdirSync(tmp.dir).filter((f) => f.endsWith('.tmp'));
      expect(strayTemps).toEqual([]);

      // Rejecting with a customId that already exists in confirmedDesignRules allocates a unique rej-* ID (RSI Cycle 70)
      let t = createEmptyTaste('2026-12-20');
      t = {
        ...t,
        confirmedDesignRules: [
          {
            id: 'rule-shared-id',
            axis: 'choice_dilemma',
            rule: '기존 확정 규칙',
            evidenceCount: 2,
            promotedAt: '2026-12-19',
          },
        ],
      };
      const rejRes = recordOperatorFeedback(t, {
        decision: 'reject',
        axis: 'choice_dilemma',
        note: '반려 사유',
        id: 'rule-shared-id',
        today: '2026-12-20',
      });
      expect(rejRes.entryId).not.toBe('rule-shared-id');
      expect(rejRes.entryId.startsWith('rej-')).toBe(true);

      // appendCycleHistory stays collision-free at 40-item cap and guards non-finite delta
      let histTaste = createEmptyTaste('2026-12-20');
      const ts = '2026-12-20T12:00:00.000Z';
      for (let i = 0; i < 42; i += 1) {
        histTaste = appendCycleHistory(histTaste, {
          timestamp: ts,
          mode: 'verify',
          beforeScore: i === 41 ? Number.NaN : 97,
          afterScore: 98,
          accepted: true,
          summary: `run-${i}`,
        });
      }
      expect(histTaste.cycleHistory).toHaveLength(40);
      expect(new Set(histTaste.cycleHistory.map((c) => c.id)).size).toBe(40);
      expect(histTaste.cycleHistory[histTaste.cycleHistory.length - 1]?.delta).toBe(0);

      // RSI Cycle 77: extractJsonString skips leading {note} prose + keeps embedded fences,
      // proposer validates Workers AI model & redacts reflected secrets,
      // scoped --id accept/reject preserves sibling hypotheses on the same axis,
      // and loadLocalDotEnv rejects prototype-pollution keys
      const proseAndFence =
        'Note {ignore me} before JSON:\n{"rationale":"ok","note":"```md\\nhi\\n```"}\ntrailing {ignored}';
      expect(JSON.parse(extractJsonString(proseAndFence))).toEqual({
        rationale: 'ok',
        note: '```md\nhi\n```',
      });

      const badModelProposer = new GeminiWithWorkersAiPatchProposer({
        geminiApiKey: '',
        cloudflareAccountId: 'acc',
        cloudflareWorkersAiToken: 'cf-secret-token-777',
        cloudflareWorkersAiModel: '@cf/meta/%2e%2e/bad',
        fetchFn: async () => new Response('{}', { status: 200 }),
      });
      await expect(
        badModelProposer.propose({
          round: 1,
          maxRounds: 1,
          diagnosis: diag,
          currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
          currentGeneratedEvents: [],
          taste: createEmptyTaste('2026-12-21'),
          previousFailures: [],
        }),
      ).rejects.toThrow(/Invalid Cloudflare Workers AI model identifier/);

      const secretLeakProposer = new GeminiWithWorkersAiPatchProposer({
        geminiApiKey: 'AIza-secret-gemini-777',
        fetchFn: async () =>
          new Response('denied for AIza-secret-gemini-777', { status: 400 }),
      });
      try {
        await secretLeakProposer.propose({
          round: 1,
          maxRounds: 1,
          diagnosis: diag,
          currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
          currentGeneratedEvents: [],
          taste: createEmptyTaste('2026-12-21'),
          previousFailures: [],
        });
        expect.unreachable('secretLeakProposer should have rejected');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        expect(msg).not.toContain('AIza-secret-gemini-777');
        expect(msg).toContain('[REDACTED]');
      }

      // Scoped --id accept/reject must target only the matching hypothesis, leaving siblings intact
      let scopedTaste = createEmptyTaste('2026-12-21');
      scopedTaste = recordOperatorFeedback(scopedTaste, {
        decision: 'accept',
        axis: 'choice_dilemma',
        id: 'hyp-a',
        note: '가설 A 유지',
        today: '2026-12-21',
      }).updatedTaste;
      scopedTaste = recordOperatorFeedback(scopedTaste, {
        decision: 'accept',
        axis: 'choice_dilemma',
        id: 'hyp-b',
        note: '가설 B 승격 대상',
        today: '2026-12-21',
      }).updatedTaste;
      expect(scopedTaste.activeHypotheses.map((h) => h.id)).toEqual(['hyp-a', 'hyp-b']);

      // Accepting hyp-b must promote hyp-b and leave hyp-a untouched
      const promotedB = recordOperatorFeedback(scopedTaste, {
        decision: 'accept',
        axis: 'choice_dilemma',
        id: 'hyp-b',
        note: '가설 B 승격 대상',
        today: '2026-12-21',
      });
      expect(promotedB.action).toBe('promoted');
      expect(promotedB.updatedTaste.activeHypotheses.map((h) => h.id)).toEqual(['hyp-a']);

      // Adding hyp-c and rejecting hyp-c by id must NOT drop hyp-a on the same axis
      const withC = recordOperatorFeedback(promotedB.updatedTaste, {
        decision: 'accept',
        axis: 'choice_dilemma',
        id: 'hyp-c',
        note: '가설 C 반려 대상',
        today: '2026-12-21',
      }).updatedTaste;
      const rejectedC = recordOperatorFeedback(withC, {
        decision: 'reject',
        axis: 'choice_dilemma',
        id: 'hyp-c',
        note: 'C 방향 철회',
        today: '2026-12-21',
      });
      expect(rejectedC.updatedTaste.activeHypotheses.map((h) => h.id)).toEqual(['hyp-a']);

      // loadLocalDotEnv rejects __proto__/constructor/prototype keys
      const envDir = fs.mkdtempSync(path.join(os.tmpdir(), 'investor-life-env-test-'));
      try {
        fs.writeFileSync(path.join(envDir, '.env'), '__proto__=bad\nconstructor=bad\n', 'utf-8');
        loadLocalDotEnv(envDir);
        expect(Object.prototype.hasOwnProperty.call(process.env, '__proto__')).toBe(false);
        expect(Object.prototype.hasOwnProperty.call(process.env, 'constructor')).toBe(false);
      } finally {
        fs.rmSync(envDir, { recursive: true, force: true });
      }

      // RSI Cycle 88: GeminiWithWorkersAiPatchProposer rejects `..` Gemini model traversal before fetching
      let traversalCalled = false;
      const badGeminiModelProposer = new GeminiWithWorkersAiPatchProposer({
        geminiApiKey: 'AIza-secret-gemini-888',
        geminiModel: '../models/evil',
        fetchFn: async () => {
          traversalCalled = true;
          return new Response('{}', { status: 200 });
        },
      });
      await expect(
        badGeminiModelProposer.propose({
          round: 1,
          maxRounds: 1,
          diagnosis: diag,
          currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
          currentGeneratedEvents: [],
          taste: createEmptyTaste('2026-12-21'),
          previousFailures: [],
        }),
      ).rejects.toThrow(/Invalid Gemini model identifier/);
      expect(traversalCalled).toBe(false);

      // RSI Cycle 91: NaN/Infinity math guards, credential/header-injection & malformed payload guards
      // in fetchRemoteLiveTelemetry, 3-segment choiceStatOverrides rejection, and out-of-range baseline rejection
      expect(round2(Number.NaN)).toBe(0);
      expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
      expect(median([Number.NaN, 100, 300, Number.POSITIVE_INFINITY])).toBe(200);
      expect(median([Number.NaN])).toBe(0);
      expect(shannonEntropyBits([Number.NaN, 0.5, 0.5])).toBeCloseTo(1, 5);

      let badTelemetryFetched = false;
      const credTelemetry = await fetchRemoteLiveTelemetry({
        siteUrl: 'https://user:pass@roundfolio.net',
        ingestToken: 'valid-token',
        fetchFn: async () => {
          badTelemetryFetched = true;
          return new Response('{}', { status: 200 });
        },
      });
      expect(credTelemetry).toBeNull();
      const crlfTokenTelemetry = await fetchRemoteLiveTelemetry({
        siteUrl: 'https://roundfolio.net',
        ingestToken: 'bad\r\ntoken',
        fetchFn: async () => {
          badTelemetryFetched = true;
          return new Response('{}', { status: 200 });
        },
      });
      expect(crlfTokenTelemetry).toBeNull();
      expect(badTelemetryFetched).toBe(false);

      const partialTelemetry = await fetchRemoteLiveTelemetry({
        siteUrl: 'https://roundfolio.net',
        ingestToken: 'valid-token',
        fetchFn: async () =>
          new Response(JSON.stringify({ funnel: {}, reactions: {} }), { status: 200 }),
      });
      expect(partialTelemetry).toBeNull();

      const lockedRes = new Response('{"funnel":{"buckets":[]},"reactions":{"byCode":{},"byEnding":[]},"choices":[]}', {
        status: 200,
      });
      lockedRes.body?.getReader();
      const lockedTelemetry = await fetchRemoteLiveTelemetry({
        siteUrl: 'https://roundfolio.net',
        ingestToken: 'valid-token',
        fetchFn: async () => lockedRes,
      });
      expect(lockedTelemetry).toBeNull();

      const badThreePartOverride = runHardGates({
        rawTuning: {
          ...DEFAULT_INVESTOR_LIFE_TUNING,
          choiceStatOverrides: {
            'open_20_first_crossroad:college:extra': { career: 1 },
          },
        },
        rawGeneratedEvents: [],
        runShellChecks: false,
      });
      expect(badThreePartOverride.passed).toBe(false);
      expect(
        badThreePartOverride.failureReasons.some((r) => r.includes('choiceStatOverrides')),
      ).toBe(true);

      const unknownChoiceOverride = runHardGates({
        rawTuning: {
          ...DEFAULT_INVESTOR_LIFE_TUNING,
          choiceStatOverrides: {
            'nonexistent_event_id:fake_choice': { career: 1 },
          },
        },
        rawGeneratedEvents: [],
        runShellChecks: false,
      });
      expect(unknownChoiceOverride.passed).toBe(false);
      expect(
        unknownChoiceOverride.failureReasons.some((r) =>
          r.includes('choiceStatOverrides references unknown'),
        ),
      ).toBe(true);

      const badBaselinePath = path.join(tmp.dir, 'bad-baseline.json');
      fs.writeFileSync(
        badBaselinePath,
        JSON.stringify({ fitness: { totalScore: 999 }, runs: 100 }),
        'utf-8',
      );
      const verifyBadBase = await runVerifyCommand({
        baselinePath: badBaselinePath,
        runs: 24,
        offline: true,
        runShellChecks: false,
      });
      expect(verifyBadBase.baselineScore).toBeNull();
    } finally {
      fs.rmSync(tmp.dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('hardens investor-life proposer, fatal CLI redaction, telemetry URL/stream guards, markdown table escaping, and directory/timestamp guards (Cycle 100)', async () => {
    const tmp = createTempWorkspaceFiles();
    try {
      const diag = evaluateSimulationSync({ runs: 24 });

      // 1. Proposer lone-surrogate secret redaction, CRLF credential rejection, Workers AI network redaction, null JSON, locked stream
      const loneGemKey = 'il-gem-\uD800-100';
      const loneGemProposer = new GeminiWithWorkersAiPatchProposer({
        geminiApiKey: loneGemKey,
        fetchFn: async () => {
          throw new Error(`network ${loneGemKey} x-goog-api-key: hdr_secret_100`);
        },
      });
      try {
        await loneGemProposer.propose({
          round: 1,
          maxRounds: 1,
          diagnosis: diag,
          currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
          currentGeneratedEvents: [],
          taste: createEmptyTaste('2026-12-21'),
          previousFailures: [],
        });
        expect.unreachable('should reject');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        expect(msg).not.toContain(loneGemKey);
        expect(msg).not.toContain('hdr_secret_100');
      }

      const crlfGem = new GeminiWithWorkersAiPatchProposer({
        geminiApiKey: 'key\r\nbad',
        fetchFn: async () => new Response('{}', { status: 200 }),
      });
      await expect(
        crlfGem.propose({
          round: 1,
          maxRounds: 1,
          diagnosis: diag,
          currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
          currentGeneratedEvents: [],
          taste: createEmptyTaste('2026-12-21'),
          previousFailures: [],
        }),
      ).rejects.toThrow(/Invalid Gemini API key/);

      const cfNet = new GeminiWithWorkersAiPatchProposer({
        geminiApiKey: '',
        cloudflareAccountId: 'acct-il-100',
        cloudflareWorkersAiToken: 'cf_il+tok/100',
        fetchFn: async () => {
          throw new Error('reset cf_il+tok/100 cf_il%2Btok%2F100');
        },
      });
      try {
        await cfNet.propose({
          round: 1,
          maxRounds: 1,
          diagnosis: diag,
          currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
          currentGeneratedEvents: [],
          taste: createEmptyTaste('2026-12-21'),
          previousFailures: [],
        });
        expect.unreachable('should reject');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        expect(msg).not.toContain('cf_il+tok/100');
        expect(msg).not.toContain('cf_il%2Btok%2F100');
      }

      const cfNull = new GeminiWithWorkersAiPatchProposer({
        geminiApiKey: '',
        cloudflareAccountId: 'acct-il-100',
        cloudflareWorkersAiToken: 'cf-null-100',
        fetchFn: async () => new Response('null', { status: 200 }),
      });
      await expect(
        cfNull.propose({
          round: 1,
          maxRounds: 1,
          diagnosis: diag,
          currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
          currentGeneratedEvents: [],
          taste: createEmptyTaste('2026-12-21'),
          previousFailures: [],
        }),
      ).rejects.toThrow(/empty response payload/);

      const lockedRes = new Response('{"result":{"response":"{}"}}', { status: 200 });
      const reader = lockedRes.body!.getReader();
      try {
        const lockedProposer = new GeminiWithWorkersAiPatchProposer({
          geminiApiKey: '',
          cloudflareAccountId: 'acct-il-100',
          cloudflareWorkersAiToken: 'cf-lock-100',
          fetchFn: async () => lockedRes,
        });
        await expect(
          lockedProposer.propose({
            round: 1,
            maxRounds: 1,
            diagnosis: diag,
            currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
            currentGeneratedEvents: [],
            taste: createEmptyTaste('2026-12-21'),
            previousFailures: [],
          }),
        ).rejects.toThrow(/already locked/);
      } finally {
        reader.releaseLock();
      }

      // 2. loadLocalDotEnv supports standalone CR & redactInvestorLifeFatalMessage redacts env secrets safely
      const crEnvDir = path.join(tmp.dir, 'cr-env');
      fs.mkdirSync(crEnvDir, { recursive: true });
      fs.writeFileSync(path.join(crEnvDir, '.env'), 'IL_TEST_CR_KEY_100=ok_cr_val\rIL_TEST_CR_KEY_100_B=second', 'utf-8');
      delete process.env.IL_TEST_CR_KEY_100;
      delete process.env.IL_TEST_CR_KEY_100_B;
      try {
        loadLocalDotEnv(crEnvDir);
        expect(process.env.IL_TEST_CR_KEY_100).toBe('ok_cr_val');
        expect(process.env.IL_TEST_CR_KEY_100_B).toBe('second');
      } finally {
        delete process.env.IL_TEST_CR_KEY_100;
        delete process.env.IL_TEST_CR_KEY_100_B;
      }

      const redactedFatal = redactInvestorLifeFatalMessage(
        'fail cf_tok_100_xyz gem_\uD800_100',
        {
          CLOUDFLARE_WORKERS_AI_TOKEN: 'cf_tok_100_xyz',
          GEMINI_API_KEY: 'gem_\uD800_100',
        },
      );
      expect(redactedFatal).not.toContain('cf_tok_100_xyz');
      expect(redactedFatal).not.toContain('gem_\uD800_100');
      expect(redactInvestorLifeFatalMessage(null as unknown as string)).toBe('');

      // 3. fetchRemoteLiveTelemetry rejects lone-surrogate URL/token cleanly before fetch
      let fetchedBad = false;
      const surrTel = await fetchRemoteLiveTelemetry({
        siteUrl: 'https://roundfolio.net/\uD800',
        ingestToken: 'valid-tok',
        fetchFn: async () => {
          fetchedBad = true;
          return new Response('{}', { status: 200 });
        },
      });
      expect(surrTel).toBeNull();
      expect(fetchedBad).toBe(false);

      // 4. formatDiagnosisMarkdown escapes pipes/newlines in bottlenecks
      const mdWithPipe = formatDiagnosisMarkdown({
        ...diag,
        topBottlenecks: [
          {
            rank: 1,
            axis: 'choice_dilemma',
            severity: 80,
            targetId: 'ev|1',
            summary: '줄1\r줄2|파이프',
            suggestedDirection: '조정|확인\n다음줄',
          },
        ],
      });
      expect(mdWithPipe).toContain('줄1 줄2\\|파이프');
      expect(mdWithPipe).toContain('조정\\|확인 다음줄');

      // 5. writeFileAtomicUtf8 NUL guard, appendCycleHistory malformed timestamp fallback, directory baselinePath guard
      expect(() => writeFileAtomicUtf8(`${tmp.dir}\0bad.json`, '{}')).toThrow(/Invalid file path/);
      const fbTaste = recordOperatorFeedback(createEmptyTaste('2026-12-21'), {
        decision: 'accept',
        axis: 'choice_dilemma',
        note: '공백 today 폴백 확인',
        today: '   ',
      });
      expect(fbTaste.updatedTaste.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const histTaste = appendCycleHistory(fbTaste.updatedTaste, {
        timestamp: 'bad',
        mode: 'verify',
        beforeScore: 98,
        afterScore: 98,
        accepted: true,
        summary: 'malformed ts',
      });
      expect(histTaste.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);

      const verifyDirBaseline = await runVerifyCommand({
        baselinePath: tmp.dir,
        runs: 24,
        offline: true,
        runShellChecks: false,
      });
      expect(verifyDirBaseline.baselineScore).toBeNull();
    } finally {
      fs.rmSync(tmp.dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('Cycle 115: investor-life-improve 전 모듈이 -0·NaN·nullish·오염된 원격 텔레메트리·비배열 Gemini parts를 크래시 없이 방어한다', async () => {
    // 1. evaluator-types.ts: -0 normalization, non-array guards, p > 1 entropy guard
    expect(Object.is(round2(-0.0001), -0)).toBe(false);
    expect(round2(-0.0001)).toBe(0);
    expect(median(null as unknown as number[])).toBe(0);
    expect(Object.is(median([-0, -0]), -0)).toBe(false);
    expect(shannonEntropyBits(null as unknown as number[])).toBe(0);
    expect(shannonEntropyBits([2.5, 0.5])).toBeCloseTo(0.5, 5);
    expect(normalizedShannonEntropy([0.5, 0.5], Number.NaN)).toBe(1);

    // 2. telemetry-remote.ts: rejects non-numeric funnel/reaction payloads & handles undefined options
    expect(await fetchRemoteLiveTelemetry(undefined)).toBeNull();
    const badNumbersTelemetry = await fetchRemoteLiveTelemetry({
      siteUrl: 'https://roundfolio.net',
      ingestToken: 'valid-tok-115',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            funnel: { totalRuns: 'oops', completedRuns: 10, abandonedRuns: 5, buckets: [] },
            reactions: { totalVotes: 12, byCode: { fun: 3, moved: 2 }, byEnding: [] },
            choices: [],
          }),
          { status: 200 },
        ),
    });
    expect(badNumbersTelemetry).toBeNull();

    // 3. evaluator.ts + evaluator-scoring.ts + evaluator-bottlenecks.ts: poisoned liveTelemetry override never yields NaN
    const poisonedLive = {
      funnel: {
        totalRuns: 50,
        completedRuns: Number.NaN,
        abandonedRuns: Number.POSITIVE_INFINITY,
        completionRatePct: Number.NaN,
        buckets: [null, { ageBucket: '30-39', abandoned: Number.NaN }],
      },
      reactions: {
        totalVotes: 20,
        byCode: { fun: Number.NaN, moved: Number.POSITIVE_INFINITY, predictable: 0 },
        byEnding: [null, { endingId: 'steady_ordinary_life', total: 10, predictable: Number.NaN }],
      },
      choices: [],
    } as unknown as InvestorLifeTelemetrySummary;
    const poisonedReport = evaluateSimulationSync({ runs: 24, liveTelemetry: poisonedLive });
    expect(Number.isFinite(poisonedReport.fitness.totalScore)).toBe(true);
    expect(Number.isFinite(poisonedReport.fitness.humanEngagementScore ?? 0)).toBe(true);
    expect(Number.isFinite(poisonedReport.metrics.livePositiveReactionRatePct ?? 0)).toBe(true);

    // 4. taste.ts: nullish guards & -0 delta normalization
    const fbNull = recordOperatorFeedback(null as unknown as ReturnType<typeof createEmptyTaste>, {
      decision: 'accept',
      axis: null as unknown as string,
      note: '안전 가드 115',
    });
    expect(fbNull.action).toBe('hypothesis_recorded');
    const negZeroHist = appendCycleHistory(
      { ...createEmptyTaste('2026-12-21'), cycleHistory: null as unknown as [] },
      {
        timestamp: null as unknown as string,
        mode: 'verify',
        beforeScore: 98,
        afterScore: 97.9999,
        accepted: true,
        summary: 'neg zero delta',
      },
    );
    expect(Object.is(negZeroHist.cycleHistory[0]?.delta, -0)).toBe(false);
    expect(negZeroHist.cycleHistory[0]?.delta).toBe(0);
    expect(formatTasteForPrompt(null as unknown as ReturnType<typeof createEmptyTaste>)).toBe('');

    // 5. cli.ts: redactInvestorLifeFatalMessage with null env
    expect(
      redactInvestorLifeFatalMessage(
        'Authorization: Bearer secret_token_115',
        null as unknown as Record<string, string>,
      ),
    ).toContain('Bearer ***');

    // 6. proposer.ts: mergeGeneratedEvents non-array guard & Gemini non-array parts guard
    expect(mergeGeneratedEvents(null as unknown as [], null as unknown as [])).toEqual([]);
    const weirdPartsProposer = new GeminiWithWorkersAiPatchProposer({
      geminiApiKey: 'fake-key-115',
      fetchFn: async () =>
        new Response(
          JSON.stringify({ candidates: [{ content: { parts: { notAnArray: true } } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    });
    await expect(
      weirdPartsProposer.propose({
        round: 1,
        maxRounds: 1,
        diagnosis: poisonedReport,
        currentTuning: DEFAULT_INVESTOR_LIFE_TUNING,
        currentGeneratedEvents: [],
        taste: createEmptyTaste('2026-12-21'),
        previousFailures: [],
      }),
    ).rejects.not.toThrow(/parts\.filter is not a function/);
  }, 60_000);

  it('Cycle 121: investor-life quality-rules 전 모듈이 NaN 우회·-0·비배열·nullish 입력을 엄격히 차단한다', () => {
    const baseState = startPlayingLife(createInitialLifeState(20261221));

    // 1. constants.ts & immersion.ts & outcome.ts: nullish / non-string / non-array safety
    expect(findForbiddenAiPhrases(null as unknown as string)).toEqual([]);
    expect(hasDecorativePunctuation(undefined as unknown as string)).toBe(false);
    expect(detectKoreanParticleRoMismatch(null as unknown as string)).toBeNull();
    expect(detectNamedEntityParticleMismatch(null as unknown as string, ['지연'])).toBeNull();
    expect(
      detectNamedEntityParticleMismatch(
        '지연와 함께 점심을 먹었습니다.',
        [null as unknown as string, '지연'],
      ),
    ).toContain('지연와');
    expect(auditStoryImmersionConsistency(null as unknown as LifeEventDefinition[])).toEqual([]);
    expect(auditOutcomeTextConsistency(null as unknown as LifeEventDefinition[])).toEqual([]);
    expect(
      detectOutcomeContextMismatch(
        null as unknown as string,
        {},
        baseState,
      ),
    ).toBe('outcome_too_short');
    expect(
      detectOutcomeContextMismatch(
        '정상적인 길이의 결과 문구입니다.',
        { cashDeltaMan: Number.NaN },
        baseState,
      ),
    ).toBe('non_finite_net_worth_delta');

    // 2. choice-preview.ts: NaN detection (no silent 0 or NaN > maxVal bypass) & -0 normalization
    expect(
      estimateDoubleEntryNetWorthDelta(
        null as unknown as Record<string, number>,
        null as unknown as LifeSimState,
      ),
    ).toBe(0);
    expect(
      Number.isNaN(estimateDoubleEntryNetWorthDelta({ cashDeltaMan: Number.NaN }, baseState)),
    ).toBe(true);
    expect(
      Number.isNaN(estimateDoubleEntryNetWorthDelta({ krStockDeltaMan: Number.NaN }, baseState)),
    ).toBe(true);
    expect(
      Object.is(estimateDoubleEntryNetWorthDelta({ cashDeltaMan: -0 }, baseState), -0),
    ).toBe(false);
    expect(stripNarrativeKeys(null as unknown as Record<string, unknown>)).toBe('{}');
    expect(auditChoicePreviewHonesty(null as unknown as LifeEventDefinition[])).toEqual([]);

    const nanPreviewEvent: LifeEventDefinition = {
      id: 'cycle121_nan_preview',
      minAge: 30,
      maxAge: 40,
      category: 'market',
      title: '테스트 선택지',
      description: '수치 무결성을 검증하는 테스트 사건입니다.',
      choices: [
        {
          id: 'nan_static',
          label: '정적 비유한 선택',
          detail: '상세',
          effect: { cashDeltaMan: Number.NaN, outcomeText: '비유한 수치가 포함된 결과 문구입니다.' },
        },
        {
          id: 'nan_stochastic',
          label: '확률 비유한 선택',
          detail: '상세',
          effect: (_st, _m, opts) => {
            if (opts?.isPreview) {
              return {
                statsDelta: { career: Number.NaN },
                debtDeltaMan: Number.NaN,
                livingCostDeltaMan: Number.NaN,
                incomeMultiplier: Number.NaN,
                outcomeText: '미리보기 결과 문구입니다.',
              };
            }
            if (opts?.forceOutcome === 'success') {
              return { statsDelta: { career: 2 }, outcomeText: '성공 결과 문구입니다.' };
            }
            return { statsDelta: { career: -2 }, outcomeText: '실패 결과 문구입니다.' };
          },
        },
        {
          id: 'safe_choice',
          label: '안전한 선택',
          detail: '상세',
          effect: { statsDelta: { health: 1 }, outcomeText: '안전한 선택을 마쳤습니다.' },
        },
      ],
    };
    const previewViolations = auditChoicePreviewHonesty([nanPreviewEvent]);
    expect(
      previewViolations.some((v) => v.field === 'choice.nan_static.static.nonFiniteDelta'),
    ).toBe(true);
    expect(
      previewViolations.some((v) => v.field === 'choice.nan_stochastic.preview.statsDelta.career'),
    ).toBe(true);
    expect(
      previewViolations.some((v) => v.field === 'choice.nan_stochastic.preview.debtDeltaMan'),
    ).toBe(true);
    expect(
      previewViolations.some((v) => v.field === 'choice.nan_stochastic.preview.livingCostDeltaMan'),
    ).toBe(true);
    expect(
      previewViolations.some((v) => v.field === 'choice.nan_stochastic.preview.incomeMultiplier'),
    ).toBe(true);

    // 3. dilemma.ts & ledger.ts: nullish / NaN safety
    expect(auditHumanCommonSenseDilemma(null as unknown as LifeEventDefinition[])).toEqual([]);
    expect(auditHumanCommonSenseDilemma([nanPreviewEvent])).toEqual([]);
    const missingLedgerViolations = auditTurnLedgerAndBeatConsistency(
      null as unknown as LifeSimState,
      null as unknown as LifeSimState,
      null,
    );
    expect(missingLedgerViolations.some((v) => v.field === 'state')).toBe(true);
    const nanBeatState: LifeSimState = {
      ...baseState,
      lastTransition: {
        fromAge: baseState.age,
        toAge: baseState.age,
        fromYear: baseState.year,
        toYear: baseState.year,
        yearsElapsed: 0,
        choiceLabel: '선택',
        outcomeText: '진행했습니다.',
        netWorthDeltaMan: 0,
        choiceNetWorthDeltaMan: 0,
        marketCompoundDeltaMan: 0,
        cashflowDeltaMan: 0,
        incomeDeltaMan: 0,
        livingCostDeltaMan: 0,
        statDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
      },
      chronicle: [
        {
          age: baseState.age,
          year: baseState.year,
          yearsElapsed: 0,
          eventId: 'test',
          eventTitle: '테스트',
          choiceLabel: '선택',
          outcomeText: '진행했습니다.',
          netWorthMan: 0,
          netWorthDeltaMan: 0,
          choiceNetWorthDeltaMan: 0,
          marketCompoundDeltaMan: 0,
          isMilestone: false,
          statDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
        },
      ],
    };
    const nanBeatViolations = auditTurnLedgerAndBeatConsistency(baseState, nanBeatState, {
      tone: 'neutral',
      headlineTag: '한 걸음 정리',
      outcomeText: '진행했습니다.',
      netWorthDeltaMan: Number.NaN,
      statDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
    } as unknown as Parameters<typeof auditTurnLedgerAndBeatConsistency>[2]);
    expect(nanBeatViolations.some((v) => v.field === 'resultBeat.nonFiniteDelta')).toBe(true);
    expect(auditCumulativeLedgerConsistency(null as unknown as LifeSimState[])).toEqual([]);

    // 4. endings-context.ts: NaN finalNetWorthMan/finalAge & NaN maxChars ergonomics bypass closed
    expect(detectChoiceContextMismatch(null as unknown as string, null as unknown as LifeSimState)).toBeNull();
    expect(
      detectChoiceContextMismatch('기존 대출 원금부터 갚기', {
        otherDebtMan: Number.NaN,
        mortgageDebtMan: 0,
        krStockMan: 0,
        usStockMan: 0,
        highRiskMan: 0,
        housing: 'jeonse',
        career: 'sme_office',
      }),
    ).toBe('zero_debt_repay_label');
    expect(auditChoiceContextHonesty(null as unknown as LifeEventDefinition[])).toEqual([]);
    expect(auditOpenEndingConsistency(null as unknown as LifeSimState[])).toEqual([]);
    const nanEndingViolations = auditOpenEndingConsistency([
      {
        ...baseState,
        result: {
          finalAge: Number.NaN,
          finalNetWorthMan: Number.NaN,
          endReason: 'natural',
          ending: { id: 'steady_ordinary_life', title: '평범한 완주', summary: '요약', narrative: '서사', unlockHint: '조건', rarity: 'common' },
          openEnding: {
            title: '충분한 길이의 엔딩 제목',
            subtitle: '부제',
            paragraphs: ['첫 문단입니다.', '둘째 문단입니다.', '셋째 문단입니다.'],
            legacyLine: '충분한 길이의 마지막 한 줄입니다.',
            wealthBand: 'middle',
          },
          butterflyEffects: [],
        } as unknown as LifeSimState['result'],
      },
    ]);
    expect(nanEndingViolations.some((v) => v.field === 'finalNetWorthMan')).toBe(true);
    expect(nanEndingViolations.some((v) => v.field === 'finalAge')).toBe(true);

    const longLabelEvent: LifeEventDefinition = {
      ...nanPreviewEvent,
      id: 'cycle121_long_label',
      choices: [
        {
          id: 'too_long',
          label: '이 선택지 라벨은 서른여섯 글자를 훨씬 넘겨서 모바일 한 화면을 깨뜨리는 문장입니다',
          detail: '상세',
          effect: { outcomeText: '충분한 길이의 결과 문구입니다.' },
        },
        nanPreviewEvent.choices[2]!,
        { ...nanPreviewEvent.choices[2]!, id: 'safe_choice_2' },
      ],
    };
    const ergoViolations = auditChoiceLabelErgonomics([longLabelEvent], Number.NaN, [2024]);
    expect(ergoViolations.some((v) => v.kind === 'choice_label_bloat')).toBe(true);

    // 5. writing.ts & age-consistency.ts & hub-audit-probes.ts: NaN age/year pool integrity & NaN delayYears
    expect(auditEventPoolIntegrity(null as unknown as LifeEventDefinition[])).toEqual([
      'Events list must be an array',
    ]);
    const nanRangeErrors = auditEventPoolIntegrity([
      {
        ...longLabelEvent,
        id: 'cycle121_nan_range',
        minAge: Number.NaN,
        maxAge: Number.NaN,
        minYear: Number.NaN,
        maxYear: 2020,
      },
    ]);
    expect(nanRangeErrors.some((e) => e.includes('Invalid age range'))).toBe(true);
    expect(nanRangeErrors.some((e) => e.includes('Invalid year range'))).toBe(true);
    expect(auditEventsEraAnachronisms(null as unknown as LifeEventDefinition[])).toEqual([]);
    expect(auditEventWritingCompliance(null as unknown as LifeEventDefinition[])).toEqual([]);
    expect(auditChoiceTelegraphing(null as unknown as LifeEventDefinition[])).toEqual([]);
    expect(auditEndingsWritingCompliance(null as unknown as [])).toEqual([]);
    expect(auditEventAgeCopyConsistency(null as unknown as LifeEventDefinition[])).toEqual([]);

    const nanDelayAgeMismatchEvent: LifeEventDefinition = {
      id: 'cycle121_nan_delay_age',
      minAge: 25,
      maxAge: 25,
      category: 'career',
      title: '마흔의 선택 시작',
      description: '나이 불일치가 숨어 있는 사건입니다.',
      choices: [
        {
          id: 'c1',
          label: '선택 1',
          detail: '상세',
          effect: {
            outcomeText: '충분한 길이의 결과 문구입니다.',
            scheduleEvent: { eventId: 'cycle121_nan_delay_age', arcId: 'arc_test', delayYears: Number.NaN },
          },
        },
        { id: 'c2', label: '선택 2', detail: '상세', effect: { outcomeText: '충분한 길이의 결과 문구입니다.' } },
        { id: 'c3', label: '선택 3', detail: '상세', effect: { outcomeText: '충분한 길이의 결과 문구입니다.' } },
      ],
    };
    const ageViolations = auditEventAgeCopyConsistency([nanDelayAgeMismatchEvent]);
    expect(ageViolations.some((v) => v.kind === 'age_copy_mismatch')).toBe(true);

    expect(
      buildHubAuditProbeStates(
        null as unknown as LifeSimState,
        Number.NaN,
        null as unknown as LifeSimState['currentMarket'],
      ),
    ).toEqual([]);
  });
});
