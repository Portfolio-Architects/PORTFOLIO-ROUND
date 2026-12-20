import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildSecondOrderSystemPrompt,
  MAX_EDITORIAL_RULES_CHARS,
  type OperatorTasteFeedback,
} from '../../packages/pipeline/src/ai/prompts.js';
import {
  DEFAULT_MAX_PROFILE_PROMPT_CHARS,
  EditorialTasteProfileSchema,
  formatTasteProfileForPrompt,
  getTasteProfileAxisStats,
  isWritingTasteAxis,
  selectChoicesForPrompt,
  type EditorialTasteProfile,
} from '../../packages/pipeline/src/ai/taste-profile.js';
import {
  buildLiteRerankPrompt,
  runStage2Prefilter,
} from '../../packages/pipeline/src/filter/prefilter.js';
import { computePipelineScore, extractPipelineBottlenecks } from './analysis.js';
import { PREFILTER_BENCHMARK_CORPUS } from './benchmark-corpus.js';
import {
  runEditLogMinerBenchmarkEvaluation,
  runEditorialStyleBenchmarkEvaluation,
  runGoldenBenchmarkEvaluation,
  runPrefilterBenchmarkEvaluation,
} from './benchmarks.js';
import {
  extractCandidatesFromEditLogs,
  loadEditLogsFromLocalSqlite,
} from './edit-log-miner.js';
import {
  createPipelineHistoryEntry,
  formatPipelineDiagnosisMarkdown,
  loadPipelineHistory,
  writePipelineDiagnosisReports,
} from './reporter.js';
import {
  createDefaultPipelineRsiState,
  getDefaultPipelineStatePath,
  getDefaultTasteProfilePath,
  resolveRepoRoot,
} from './state.js';
import {
  PipelineRsiStateSchema,
  type EditLogRecord,
  type FeedbackLoopMetrics,
  type PipelineDiagnosisReport,
  type PipelineReportDelta,
  type PipelineRsiBudgets,
  type PipelineRsiState,
  type PipelineShellChecksMetrics,
  type TasteWiringMetrics,
} from './types.js';

export {
  computePipelineScore,
  createPipelineHistoryEntry,
  extractPipelineBottlenecks,
  formatPipelineDiagnosisMarkdown,
  loadPipelineHistory,
  runEditLogMinerBenchmarkEvaluation,
  runEditorialStyleBenchmarkEvaluation,
  runGoldenBenchmarkEvaluation,
  runPrefilterBenchmarkEvaluation,
  writePipelineDiagnosisReports,
};

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const rounded = Number(val.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

export function evaluateTasteWiring(
  repoRoot: string,
  budgets: PipelineRsiBudgets,
): { metrics: TasteWiringMetrics; profile: EditorialTasteProfile | null } {
  const agentsPath = path.join(repoRoot, 'AGENTS.md');
  const agentsMdPresent = fs.existsSync(agentsPath) && fs.statSync(agentsPath).isFile();
  const rawAgents = agentsMdPresent ? fs.readFileSync(agentsPath, 'utf-8').trim() : '';
  const agentsMdChars = rawAgents.length;
  const agentsMdTruncated = agentsMdChars > MAX_EDITORIAL_RULES_CHARS;

  const profilePath = getDefaultTasteProfilePath(repoRoot);
  const tasteProfilePresent = fs.existsSync(profilePath) && fs.statSync(profilePath).isFile();
  let profile: EditorialTasteProfile | null = null;
  let tasteProfileValid = false;

  if (tasteProfilePresent) {
    try {
      const parsed = EditorialTasteProfileSchema.safeParse(
        JSON.parse(fs.readFileSync(profilePath, 'utf-8')),
      );
      if (parsed.success) {
        profile = parsed.data;
        tasteProfileValid = true;
      }
    } catch {
      tasteProfileValid = false;
    }
  }

  let formattedProfileChars = 0;
  let formattedProfileTruncated = false;
  let promptWritingChoiceSharePct = 100;
  let writingOnlyZeroUiLeak = true;
  let confirmedRulesCount = 0;
  let writingRulesCount = 0;
  let activeHypothesesCount = 0;
  let choiceLogCount = 0;
  let writingChoiceCount = 0;
  let nonWritingChoiceCount = 0;

  if (profile) {
    const stats = getTasteProfileAxisStats(profile);
    confirmedRulesCount = stats.totalRules;
    writingRulesCount = stats.writingRules;
    activeHypothesesCount = stats.totalHypotheses;
    choiceLogCount = stats.totalChoices;
    writingChoiceCount = stats.writingChoices;
    nonWritingChoiceCount = stats.nonWritingChoices;

    const unclipped = formatTasteProfileForPrompt(profile, {
      axisScope: 'writing_first',
      maxChars: 100_000,
    });
    formattedProfileChars = unclipped.length;
    formattedProfileTruncated = formattedProfileChars > DEFAULT_MAX_PROFILE_PROMPT_CHARS;

    const selectedDefault = selectChoicesForPrompt(profile.choiceLog, 6, 'writing_first');
    const selectedWritingCount = selectedDefault.filter((c) => isWritingTasteAxis(c.axis)).length;
    promptWritingChoiceSharePct =
      selectedDefault.length > 0
        ? round2((selectedWritingCount / selectedDefault.length) * 100)
        : 100;

    const selectedStrict = selectChoicesForPrompt(profile.choiceLog, 6, 'writing_only');
    const formattedStrict = formatTasteProfileForPrompt(profile, { axisScope: 'writing_only' });
    writingOnlyZeroUiLeak =
      selectedStrict.every((c) => isWritingTasteAxis(c.axis)) &&
      !/-\s*\(ui_[a-z0-9_-]+\)/i.test(formattedStrict) &&
      !/-\s*\[ui_[a-z0-9_-]+\]/i.test(formattedStrict);
  }

  const sampleFeedback: OperatorTasteFeedback = {
    recentPublished: [{ title: '샘플 발행 제목 검증', sectorCode: 'semiconductor_ai' }],
    recentArchived: [{ title: '샘플 폐기 1차 테마', editorNote: '뻔한 1차 테마' }],
    recentEditDiffs: [
      {
        slug: 'sample-edit-slug',
        title: '샘플 수정 글',
        editReason: '상투어 제거',
        diffs: [{ field: 'title', label: '제목', before: '수정 전 표현', after: '수정 후 표현' }],
      },
    ],
  };

  const sampleStage2 = runStage2Prefilter([PREFILTER_BENCHMARK_CORPUS[0]!.item]).passed;
  const stage2Prompt = buildLiteRerankPrompt(sampleStage2, 10, {
    tasteFeedback: sampleFeedback,
    tasteProfile: profile,
  });
  const stage2RerankTasteWired =
    stage2Prompt.includes('샘플 발행 제목 검증') &&
    stage2Prompt.includes('뻔한 1차 테마') &&
    (!profile ||
      (profile.confirmedRules.every((r) => !isWritingTasteAxis(r.axis)) &&
        profile.activeHypotheses.every((h) => !isWritingTasteAxis(h.axis)) &&
        profile.choiceLog.every((c) => !isWritingTasteAxis(c.axis))) ||
      stage2Prompt.includes('운영자 글쓰기 취향 요약'));

  const stage3Prompt = buildSecondOrderSystemPrompt({
    workspaceRoot: repoRoot,
    tasteProfile: profile,
    tasteFeedback: sampleFeedback,
  });
  const stage3SystemPromptTasteWired =
    (!agentsMdPresent || stage3Prompt.includes('AGENTS.md 실시간 연동')) &&
    stage3Prompt.includes('샘플 발행 제목 검증') &&
    stage3Prompt.includes('뻔한 1차 테마') &&
    stage3Prompt.includes('수정 전 표현') &&
    stage3Prompt.includes('수정 후 표현');

  return {
    profile,
    metrics: {
      agentsMdPresent,
      agentsMdChars,
      agentsMdMaxChars: MAX_EDITORIAL_RULES_CHARS,
      agentsMdTruncated,
      tasteProfilePresent,
      tasteProfileValid,
      formattedProfileChars,
      formattedProfileMaxChars: DEFAULT_MAX_PROFILE_PROMPT_CHARS,
      formattedProfileTruncated,
      confirmedRulesCount,
      writingRulesCount,
      activeHypothesesCount,
      choiceLogCount,
      writingChoiceCount,
      nonWritingChoiceCount,
      promptWritingChoiceSharePct,
      writingOnlyZeroUiLeak,
      stage2RerankTasteWired,
      stage3SystemPromptTasteWired,
      needsCompression: choiceLogCount > budgets.maxChoiceLogEntries,
    },
  };
}

const ANSI_ESCAPE_RE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[A-Za-z]`, 'g');

function stripAnsi(input: string): string {
  if (typeof input !== 'string') return '';
  return input.replace(ANSI_ESCAPE_RE, '');
}

function sliceTailUtf16Safe(input: string, maxChars: number): string {
  if (typeof input !== 'string' || !Number.isFinite(maxChars) || maxChars <= 0) return '';
  const limit = Math.floor(maxChars);
  if (input.length <= limit) return input;
  let start = input.length - limit;
  const firstCode = input.charCodeAt(start);
  if (firstCode >= 0xdc00 && firstCode <= 0xdfff) {
    start += 1;
  }
  return input.slice(start);
}

export function runPipelineShellChecks(repoRoot = resolveRepoRoot()): PipelineShellChecksMetrics {
  const start = Date.now();
  const isWin = process.platform === 'win32';
  const childEnv: NodeJS.ProcessEnv = { ...process.env };
  delete childEnv.FORCE_COLOR;
  childEnv.NO_COLOR = '1';
  const exec = (args: string[]) =>
    spawnSync(isWin ? 'cmd.exe' : 'npm', isWin ? ['/c', 'npm', ...args] : args, {
      cwd: repoRoot,
      encoding: 'utf-8',
      timeout: 180_000,
      maxBuffer: 10 * 1024 * 1024,
      env: childEnv,
    });

  const tc = exec(['run', 'typecheck', '--workspace=packages/pipeline']);
  const tcRsi = exec(['run', 'typecheck:pipeline-rsi']);
  const typecheckPassed = tc.status === 0 && tcRsi.status === 0;
  const tests = exec(['test', '--workspace=packages/pipeline']);
  const testOut = stripAnsi(`${tests.stdout ?? ''}\n${tests.stderr ?? ''}`);
  const testLines = testOut.split(/\r\n?|\n/);
  const filesLine = [...testLines].reverse().find((l) => /^\s*Test Files\s+/i.test(l));
  const testsLine = [...testLines].reverse().find((l) => /^\s*Tests\s+/i.test(l));
  const filesFailedMatch = filesLine?.match(/(\d+)\s+failed/i);
  const filesFailed = filesFailedMatch ? Number.parseInt(filesFailedMatch[1] ?? '0', 10) : 0;
  const passedMatch = testsLine?.match(/(\d+)\s+passed/i);
  const failedMatch = testsLine?.match(/(\d+)\s+failed/i);
  const testsPassed = passedMatch ? Number.parseInt(passedMatch[1] ?? '0', 10) : 0;
  const testsFailed = failedMatch ? Number.parseInt(failedMatch[1] ?? '0', 10) : 0;
  const ok =
    typecheckPassed && tests.status === 0 && testsFailed === 0 && filesFailed === 0 && testsPassed > 0;
  const failureOutput =
    tc.status !== 0
      ? stripAnsi(`${tc.stdout ?? ''}\n${tc.stderr ?? ''}`).trim() || tc.error?.message || ''
      : tcRsi.status !== 0
        ? stripAnsi(`${tcRsi.stdout ?? ''}\n${tcRsi.stderr ?? ''}`).trim() ||
          tcRsi.error?.message ||
          ''
        : testOut.trim() || tests.error?.message || '';

  return {
    status: ok ? 'passed' : 'failed',
    typecheckPassed,
    testsPassed,
    testsFailed,
    durationMs: Date.now() - start,
    ...(!ok
      ? {
          errorExcerpt: sliceTailUtf16Safe((failureOutput || 'Shell check failed').trim(), 500),
        }
      : {}),
  };
}

export interface EvaluatePipelineRsiOptions {
  repoRoot?: string;
  sqlitePath?: string;
  editLogsOverride?: readonly EditLogRecord[];
  editLogSourceOverride?: FeedbackLoopMetrics['editLogSource'];
  runShellChecks?: boolean;
  budgetsOverride?: PipelineRsiBudgets;
}

export async function evaluatePipelineRsi(
  options: EvaluatePipelineRsiOptions = {},
): Promise<PipelineDiagnosisReport> {
  const safeOptions: EvaluatePipelineRsiOptions =
    options && typeof options === 'object' ? options : {};
  const repoRoot = safeOptions.repoRoot ?? resolveRepoRoot();
  const statePath = getDefaultPipelineStatePath(repoRoot);

  let state: PipelineRsiState = createDefaultPipelineRsiState();
  let stateSchemaValid = true;
  if (fs.existsSync(statePath)) {
    try {
      const parsed = PipelineRsiStateSchema.safeParse(
        JSON.parse(fs.readFileSync(statePath, 'utf-8')),
      );
      if (parsed.success) {
        state = parsed.data;
      } else {
        stateSchemaValid = false;
      }
    } catch {
      stateSchemaValid = false;
    }
  }
  const budgets = safeOptions.budgetsOverride ?? state.budgets;

  const golden = await runGoldenBenchmarkEvaluation(repoRoot);
  const prefilter = runPrefilterBenchmarkEvaluation();
  const editorialStyle = runEditorialStyleBenchmarkEvaluation();
  const { metrics: tasteWiring, profile } = evaluateTasteWiring(repoRoot, budgets);

  const loadedEditLogs = safeOptions.editLogsOverride
    ? {
        source: safeOptions.editLogSourceOverride ?? ('injected' as const),
        logs: [...safeOptions.editLogsOverride],
      }
    : loadEditLogsFromLocalSqlite({
        sqlitePath: safeOptions.sqlitePath,
        d1StateDir: path.join(
          repoRoot,
          'apps',
          'web',
          '.wrangler',
          'state',
          'v3',
          'd1',
          'miniflare-D1DatabaseObject',
        ),
      });

  const effectiveProfile =
    profile ??
    EditorialTasteProfileSchema.parse({
      version: 1,
      updatedAt: new Date().toISOString().slice(0, 10),
      promotionThreshold: 2,
      confirmedRules: [],
      activeHypotheses: [],
      choiceLog: [],
    });

  const mining = extractCandidatesFromEditLogs(loadedEditLogs.logs, effectiveProfile, state, {
    source: loadedEditLogs.source,
  });
  const minerBench = runEditLogMinerBenchmarkEvaluation(effectiveProfile);

  const feedbackLoop: FeedbackLoopMetrics = {
    editLogSource: loadedEditLogs.source,
    totalLoadedEditLogs: mining.totalLogsScanned,
    pendingEditLogCount: mining.unprocessedLogsCount,
    extractedChoiceCandidateCount: mining.choiceCandidates.length,
    extractedHypothesisCandidateCount: mining.hypothesisCandidates.length,
    promotableHypothesisCount: mining.promotableExistingHypotheses.length,
    promotableHypothesisIds: mining.promotableExistingHypotheses.map((h) => h.id),
    editLogMinerProbeCount: minerBench.probeCount,
    editLogMinerMatchedCount: minerBench.matchedCount,
    editLogMinerRecallPct: minerBench.recallPct,
    editLogMinerFalsePositives: minerBench.falsePositives,
    editLogMinerMissedIds: minerBench.missedIds,
    editLogMinerFalsePositiveIds: minerBench.falsePositiveIds,
    stateSchemaValid,
  };

  const shellChecks: PipelineShellChecksMetrics = safeOptions.runShellChecks
    ? runPipelineShellChecks(repoRoot)
    : {
        status: 'skipped',
        typecheckPassed: null,
        testsPassed: 0,
        testsFailed: 0,
        durationMs: 0,
      };

  const score = computePipelineScore({
    budgets,
    golden,
    prefilter,
    editorialStyle,
    tasteWiring,
    feedbackLoop,
    shellChecks,
  });

  const topBottlenecks = extractPipelineBottlenecks({
    budgets,
    golden,
    prefilter,
    editorialStyle,
    tasteWiring,
    feedbackLoop,
    shellChecks,
  });

  const history = loadPipelineHistory(repoRoot);
  const prev = history[history.length - 1];
  let deltaFromPrevious: PipelineReportDelta | null = null;
  if (prev) {
    const modeComparable = prev.evaluationMode === score.evaluationMode;
    deltaFromPrevious = {
      previousTimestamp: prev.timestamp,
      previousMode: prev.evaluationMode,
      modeComparable,
      scoreDelta: modeComparable ? round2(score.totalScore - prev.totalScore) : null,
      coreInProcessScoreDelta: round2(score.coreInProcessScore - prev.coreInProcessScore),
      bottleneckDelta: topBottlenecks.length - prev.bottleneckCount,
    };
  }

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    budgets,
    score,
    golden,
    prefilter,
    editorialStyle,
    tasteWiring,
    feedbackLoop,
    shellChecks,
    topBottlenecks,
    deltaFromPrevious,
  };
}
