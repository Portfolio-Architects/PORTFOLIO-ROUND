import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { OPENING_EVENT_IDS } from '../src/lib/investor-life/birth.js';
import { DEFAULT_INVESTOR_LIFE_TUNING, INVESTOR_LIFE_TUNING } from '../src/lib/investor-life/tuning.js';
import type { InvestorLifeTelemetrySummary } from '../src/lib/queries/investor-life-telemetry.js';
import {
  runApplyLoop,
  runFeedbackCommand,
  runVerifyCommand,
} from '../../../scripts/investor-life-improve/cli.js';
import {
  evaluateSimulationSync,
  FIXED_MILESTONE_IDS,
  formatDiagnosisMarkdown,
} from '../../../scripts/investor-life-improve/evaluator.js';
import { PERSONA_IDS } from '../../../scripts/investor-life-improve/personas.js';
import {
  buildPatchPrompts,
  GeminiWithWorkersAiPatchProposer,
  type PatchProposer,
} from '../../../scripts/investor-life-improve/proposer.js';
import {
  createEmptyTaste,
  formatTasteForPrompt,
  loadInvestorLifeTaste,
  saveInvestorLifeTaste,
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
        'youth_10_new_year_money:buy_first_stock': {
          career: 8,
          literacy: 8,
          happiness: 8,
          health: 8,
        },
        'youth_10_new_year_money:open_savings_book': {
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
      },
    };
    const skewedRun = evaluateSimulationSync({ runs: 70, tuningOverride: skewedTuning });
    const starterSkew = skewedRun.skewedEvents.find(
      (e) => e.eventId === 'youth_10_new_year_money',
    );
    expect(starterSkew).toBeDefined();
    expect(starterSkew!.dominantChoiceId).toBe('buy_first_stock');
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
  }, 30_000);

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
  }, 30_000);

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
    } finally {
      fs.rmSync(tmp.dir, { recursive: true, force: true });
    }
  }, 30_000);
});
