import fs from 'node:fs';
import path from 'node:path';
import {
  saveEditorialTasteProfile,
} from '../../packages/pipeline/src/ai/taste-profile.js';
import {
  applyEditCandidatesToTasteProfile,
  compressTasteProfile,
  extractCandidatesFromEditLogs,
  loadEditLogsFromJsonFile,
  loadEditLogsFromLocalSqlite,
  loadEditLogsFromRemoteD1,
  loadEditLogsFromRemoteIngest,
  promoteTasteHypotheses,
  writeEditCandidatesFiles,
  type ApplyEditCandidatesResult,
  type CompressTasteProfileResult,
  type PromoteHypothesisResult,
  type RemoteD1ExecFn,
} from './edit-log-miner.js';
import {
  evaluatePipelineRsi,
  writePipelineDiagnosisReports,
} from './evaluator.js';
import { runPipelineHardGates } from './hard-gates.js';
import {
  DeterministicPipelineProposer,
  GeminiWithWorkersAiPipelineProposer,
  writePipelineProposalFiles,
  type PipelineProposer,
  type ProposePipelineResult,
} from './proposer.js';
import {
  appendPipelineCycleHistory,
  createDefaultPipelineRsiState,
  getDefaultPipelineStatePath,
  getDefaultTasteProfilePath,
  getPipelineReportsDir,
  loadPipelineRsiState,
  loadTasteProfileStrict,
  resolveRepoRoot,
  savePipelineRsiState,
  writeFileAtomicUtf8,
} from './state.js';
import {
  PipelineRsiBudgetsSchema,
  type EditLogRecord,
  type FeedbackLoopMetrics,
  type PipelineAxisId,
  type PipelineDiagnosisReport,
  type PipelineHardGateSuiteResult,
  type PipelineScoreBreakdown,
} from './types.js';

interface FileSnapshot {
  path: string;
  existed: boolean;
  content: string | null;
}

function captureFileSnapshots(filePaths: readonly string[]): FileSnapshot[] {
  return filePaths.map((filePath) => {
    if (fs.existsSync(filePath)) {
      return {
        path: filePath,
        existed: true,
        content: fs.readFileSync(filePath, 'utf-8'),
      };
    }
    return { path: filePath, existed: false, content: null };
  });
}

function restoreFileSnapshots(snapshots: readonly FileSnapshot[]): void {
  for (const snap of snapshots) {
    if (snap.existed && snap.content !== null) {
      writeFileAtomicUtf8(snap.path, snap.content);
    } else if (!snap.existed && fs.existsSync(snap.path)) {
      fs.rmSync(snap.path, { force: true });
    }
  }
}

const VALID_PIPELINE_EVAL_MODES = new Set(['full_with_shell', 'in_process_fast']);

function sliceUtf16Safe(input: string, maxChars: number): string {
  if (typeof input !== 'string' || !Number.isFinite(maxChars) || maxChars <= 0) return '';
  const limit = Math.floor(maxChars);
  if (input.length <= limit) return input;
  const lastCode = input.charCodeAt(limit - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    return input.slice(0, limit - 1);
  }
  return input.slice(0, limit);
}

function roundDelta(afterVal: number, beforeVal: number): number {
  const diff = afterVal - beforeVal;
  if (!Number.isFinite(diff)) return 0;
  const rounded = Number(diff.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

export function isValidPipelineDiagnosisReport(value: unknown): value is PipelineDiagnosisReport {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const r = value as Partial<PipelineDiagnosisReport>;
  if (
    typeof r.score?.totalScore !== 'number' ||
    !Number.isFinite(r.score.totalScore) ||
    typeof r.score?.coreInProcessScore !== 'number' ||
    !Number.isFinite(r.score.coreInProcessScore) ||
    typeof r.score?.evaluationMode !== 'string' ||
    !VALID_PIPELINE_EVAL_MODES.has(r.score.evaluationMode) ||
    !Array.isArray(r.score.axes)
  ) {
    return false;
  }
  if (!PipelineRsiBudgetsSchema.safeParse(r.budgets).success) return false;
  if (!r.golden || !r.prefilter || !r.editorialStyle || !r.tasteWiring || !r.feedbackLoop) {
    return false;
  }
  if (!Array.isArray(r.topBottlenecks)) return false;
  return true;
}

export function computeAxisDeltas(
  before: PipelineDiagnosisReport | null,
  after: PipelineDiagnosisReport,
): Partial<Record<PipelineAxisId, number>> {
  if (
    !before ||
    !Array.isArray(before.score?.axes) ||
    !after ||
    !Array.isArray(after.score?.axes)
  ) {
    return {};
  }
  const beforeMap = new Map(
    before.score.axes
      .filter((a) => Boolean(a && typeof a === 'object'))
      .map((a) => [a.id, a.score] as const),
  );
  const deltas: Partial<Record<PipelineAxisId, number>> = {};
  for (const axis of after.score.axes) {
    if (!axis || typeof axis !== 'object') continue;
    const prev = beforeMap.get(axis.id);
    if (typeof prev === 'number' && Number.isFinite(prev) && Number.isFinite(axis.score)) {
      deltas[axis.id] = roundDelta(axis.score, prev);
    }
  }
  return deltas;
}

export interface PipelineVerifyOptions {
  repoRoot?: string;
  baselinePath?: string;
  sqlitePath?: string;
  editLogsOverride?: readonly EditLogRecord[];
  editLogSourceOverride?: FeedbackLoopMetrics['editLogSource'];
  runShellChecks?: boolean;
  requireImprovement?: boolean;
  recordCycle?: boolean;
  cycleSummary?: string;
  writeReportOnPass?: boolean;
  writeReportAlways?: boolean;
  appendHistory?: boolean;
}

export interface PipelineVerifyResult {
  passed: boolean;
  gates: PipelineHardGateSuiteResult;
  baselineScore: number | null;
  baselineMode: PipelineScoreBreakdown['evaluationMode'] | null;
  modeComparable: boolean;
  currentScore: number;
  delta: number | null;
  baselineCoreScore: number | null;
  currentCoreScore: number;
  coreDelta: number | null;
  axisDeltas: Partial<Record<PipelineAxisId, number>>;
  report: PipelineDiagnosisReport;
  cycleRecorded: boolean;
}

export async function runPipelineVerifyCommand(
  options: PipelineVerifyOptions = {},
): Promise<PipelineVerifyResult> {
  const safeOptions: PipelineVerifyOptions = options && typeof options === 'object' ? options : {};
  const repoRoot = safeOptions.repoRoot ?? resolveRepoRoot();
  const baselinePath =
    safeOptions.baselinePath ?? path.join(getPipelineReportsDir(repoRoot), 'latest-diagnosis.json');

  let baselineReport: PipelineDiagnosisReport | null = null;
  if (fs.existsSync(baselinePath)) {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      if (isValidPipelineDiagnosisReport(parsed)) {
        baselineReport = parsed;
      }
    } catch {
      baselineReport = null;
    }
  }

  const report = await evaluatePipelineRsi({
    repoRoot,
    sqlitePath: safeOptions.sqlitePath,
    editLogsOverride: safeOptions.editLogsOverride,
    editLogSourceOverride: safeOptions.editLogSourceOverride,
    runShellChecks: safeOptions.runShellChecks ?? false,
  });

  const gates = runPipelineHardGates({
    report,
    baselineReport,
    requireShellChecks: safeOptions.runShellChecks ?? false,
    requireImprovement: safeOptions.requireImprovement ?? false,
  });

  const baselineScore = baselineReport?.score.totalScore ?? null;
  const baselineMode = baselineReport?.score.evaluationMode ?? null;
  const modeComparable = baselineMode !== null && baselineMode === report.score.evaluationMode;
  const currentScore = report.score.totalScore;
  const delta =
    modeComparable && baselineScore !== null ? roundDelta(currentScore, baselineScore) : null;

  const baselineCoreScore = baselineReport?.score.coreInProcessScore ?? null;
  const currentCoreScore = report.score.coreInProcessScore;
  const coreDelta =
    baselineCoreScore !== null ? roundDelta(currentCoreScore, baselineCoreScore) : null;
  const axisDeltas = computeAxisDeltas(baselineReport, report);

  let cycleRecorded = false;
  if (safeOptions.recordCycle) {
    const statePath = getDefaultPipelineStatePath(repoRoot);
    const state = loadPipelineRsiState(statePath);
    const beforeVal =
      modeComparable && baselineScore !== null
        ? baselineScore
        : (baselineCoreScore ?? currentCoreScore);
    const afterVal = modeComparable ? currentScore : currentCoreScore;
    const updated = appendPipelineCycleHistory(state, {
      timestamp: report.generatedAt,
      mode: 'verify',
      beforeScore: beforeVal,
      afterScore: afterVal,
      accepted: gates.passed,
      rolledBack: false,
      summary:
        safeOptions.cycleSummary?.trim() ||
        (gates.passed
          ? `파이프라인 RSI 검증 통과 (${beforeVal} -> ${afterVal})`
          : `파이프라인 RSI 검증 실패: ${gates.failureReasons.slice(0, 2).join('; ')}`),
      gatesPassed: gates.passed,
    });
    savePipelineRsiState(updated, statePath);
    cycleRecorded = true;
  }

  if (safeOptions.writeReportAlways || (gates.passed && safeOptions.writeReportOnPass)) {
    writePipelineDiagnosisReports(report, {
      repoRoot,
      appendHistory: safeOptions.appendHistory ?? true,
    });
  }

  return {
    passed: gates.passed,
    gates,
    baselineScore,
    baselineMode,
    modeComparable,
    currentScore,
    delta,
    baselineCoreScore,
    currentCoreScore,
    coreDelta,
    axisDeltas,
    report,
    cycleRecorded,
  };
}

export interface PipelineCycleOptions {
  repoRoot?: string;
  baselinePath?: string;
  offline?: boolean;
  sqlitePath?: string;
  editLogsJsonPath?: string;
  editLogsOverride?: readonly EditLogRecord[];
  editLogSourceOverride?: FeedbackLoopMetrics['editLogSource'];
  remoteSiteUrl?: string;
  remoteIngestToken?: string;
  fetchFn?: typeof fetch;
  remoteD1?: boolean;
  d1DatabaseName?: string;
  d1Limit?: number;
  d1ExecFn?: RemoteD1ExecFn;
  extractEdits?: boolean;
  promoteReady?: boolean;
  compressTaste?: boolean;
  maxCompressedChoices?: number;
  runShellChecks?: boolean;
  requireImprovement?: boolean;
  proposer?: PipelineProposer;
  applyHook?: (context: {
    repoRoot: string;
    baselineReport: PipelineDiagnosisReport;
    proposalResult: ProposePipelineResult;
  }) => Promise<void> | void;
  cycleSummary?: string;
  appendHistory?: boolean;
  today?: string;
}

export interface PipelineCycleResult {
  passed: boolean;
  rolledBack: boolean;
  gates: PipelineHardGateSuiteResult;
  baselineReport: PipelineDiagnosisReport;
  finalReport: PipelineDiagnosisReport;
  proposal: ProposePipelineResult;
  beforeScore: number;
  afterScore: number;
  delta: number | null;
  coreInProcessDelta: number;
  axisDeltas: Partial<Record<PipelineAxisId, number>>;
  editApplyResult: ApplyEditCandidatesResult | null;
  promoteResult: PromoteHypothesisResult | null;
  compressResult: CompressTasteProfileResult | null;
  cycleRecorded: boolean;
  reportPaths?: { jsonPath: string; mdPath: string; historyPath: string };
  proposalPaths?: { jsonPath: string; mdPath: string };
}

/**
 * Closed-loop snapshot-and-rollback-guarded Pipeline RSI cycle:
 * 1. Snapshot mutable editorial/ files (taste-profile.json, pipeline-rsi-state.json, reports)
 * 2. Run baseline diagnosis (Before)
 * 3. Generate improvement proposal (latest-proposal.{md,json})
 * 4. Optional safe mutations: --extract-edits, --promote, --compress-taste, and/or applyHook
 * 5. Post-mutation re-evaluation (After) + Before/After delta + Hard Gates
 * 6. On ANY hard-gate failure, regression, or thrown exception: atomic byte-for-byte rollback!
 * 7. Record cycle outcome in editorial/pipeline-rsi-state.json
 * 8. On pass: persist updated latest-diagnosis.{md,json} & history.json
 */
export async function runPipelineCycleCommand(
  options: PipelineCycleOptions = {},
): Promise<PipelineCycleResult> {
  const safeOptions: PipelineCycleOptions = options && typeof options === 'object' ? options : {};
  const repoRoot = safeOptions.repoRoot ?? resolveRepoRoot();
  const tastePath = getDefaultTasteProfilePath(repoRoot);
  const statePath = getDefaultPipelineStatePath(repoRoot);
  const reportsDir = getPipelineReportsDir(repoRoot);
  const latestDiagJson = path.join(reportsDir, 'latest-diagnosis.json');
  const latestDiagMd = path.join(reportsDir, 'latest-diagnosis.md');
  const historyJson = path.join(reportsDir, 'history.json');
  const latestPropJson = path.join(reportsDir, 'latest-proposal.json');
  const latestPropMd = path.join(reportsDir, 'latest-proposal.md');
  const latestEditJson = path.join(reportsDir, 'latest-edit-candidates.json');
  const latestEditMd = path.join(reportsDir, 'latest-edit-candidates.md');

  const mutableSnapshots = captureFileSnapshots([
    tastePath,
    latestDiagJson,
    latestDiagMd,
    historyJson,
    latestPropJson,
    latestPropMd,
    latestEditJson,
    latestEditMd,
  ]);
  const stateSnapshots = captureFileSnapshots([statePath]);

  let priorBaseline: PipelineDiagnosisReport | null = null;
  const baselineFile = safeOptions.baselinePath ?? latestDiagJson;
  if (fs.existsSync(baselineFile)) {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(baselineFile, 'utf-8'));
      if (isValidPipelineDiagnosisReport(parsed)) {
        priorBaseline = parsed;
      }
    } catch {
      priorBaseline = null;
    }
  }

  let resolvedLogs: EditLogRecord[] | undefined;
  let resolvedSource: FeedbackLoopMetrics['editLogSource'] | undefined;
  if (safeOptions.editLogsOverride) {
    resolvedLogs = [...safeOptions.editLogsOverride];
    resolvedSource = safeOptions.editLogSourceOverride ?? 'injected';
  } else if (safeOptions.editLogsJsonPath) {
    const loaded = loadEditLogsFromJsonFile(safeOptions.editLogsJsonPath);
    resolvedLogs = loaded.logs;
    resolvedSource = loaded.source;
  } else if (safeOptions.remoteD1) {
    const loaded = loadEditLogsFromRemoteD1({
      databaseName: safeOptions.d1DatabaseName,
      limit: safeOptions.d1Limit,
      repoRoot,
      execFn: safeOptions.d1ExecFn,
    });
    resolvedLogs = loaded.logs;
    resolvedSource = loaded.source;
  } else if (safeOptions.remoteSiteUrl && safeOptions.remoteIngestToken) {
    const loaded = await loadEditLogsFromRemoteIngest({
      siteUrl: safeOptions.remoteSiteUrl,
      ingestToken: safeOptions.remoteIngestToken,
      fetchFn: safeOptions.fetchFn,
    });
    resolvedLogs = loaded.logs;
    resolvedSource = loaded.source;
  }

  try {
    // 1. Baseline diagnosis (Before)
    const baselineReport = await evaluatePipelineRsi({
      repoRoot,
      sqlitePath: safeOptions.sqlitePath,
      editLogsOverride: resolvedLogs,
      editLogSourceOverride: resolvedSource,
      runShellChecks: safeOptions.runShellChecks ?? false,
    });

    // 2. Propose (gracefully tolerate corrupted taste/state JSON so hard gates report schema failure cleanly)
    let initialState: ReturnType<typeof createDefaultPipelineRsiState>;
    try {
      initialState = loadPipelineRsiState(statePath);
    } catch {
      initialState = createDefaultPipelineRsiState();
    }
    let currentTaste: ReturnType<typeof loadTasteProfileStrict> | null = null;
    if (fs.existsSync(tastePath)) {
      try {
        currentTaste = loadTasteProfileStrict(tastePath);
      } catch {
        currentTaste = null;
      }
    }
    const proposer =
      safeOptions.proposer ??
      (safeOptions.offline
        ? new DeterministicPipelineProposer()
        : new GeminiWithWorkersAiPipelineProposer());
    const proposal = await proposer.propose({
      report: baselineReport,
      tasteProfile: currentTaste,
      state: initialState,
      repoRoot,
    });
    const proposalPaths = writePipelineProposalFiles(proposal, repoRoot);

    // 3. Optional safe mutations
    let mutated = false;
    let editApplyResult: ApplyEditCandidatesResult | null = null;
    let promoteResult: PromoteHypothesisResult | null = null;
    let compressResult: CompressTasteProfileResult | null = null;
    let workingState = initialState;

    if (safeOptions.extractEdits && currentTaste) {
      let logsToMine = resolvedLogs;
      let sourceForMine = resolvedSource;
      if (!logsToMine) {
        const localLoaded = loadEditLogsFromLocalSqlite({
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
        logsToMine = localLoaded.logs;
        sourceForMine = localLoaded.source;
      }
      const mining = extractCandidatesFromEditLogs(logsToMine, currentTaste, workingState, {
        source: sourceForMine ?? 'none',
      });
      writeEditCandidatesFiles(mining, repoRoot);
      if (mining.unprocessedLogsCount > 0) {
        editApplyResult = applyEditCandidatesToTasteProfile(currentTaste, workingState, mining, {
          promoteReady: safeOptions.promoteReady ?? false,
          today: safeOptions.today,
        });
        currentTaste = editApplyResult.updatedProfile;
        workingState = editApplyResult.updatedState;
        saveEditorialTasteProfile(currentTaste, tastePath);
        savePipelineRsiState(workingState, statePath);
        mutated = true;
      }
    }

    if (safeOptions.promoteReady && currentTaste) {
      const promoted = promoteTasteHypotheses(currentTaste, {
        allReady: true,
        today: safeOptions.today,
      });
      if (promoted.promoted.length > 0) {
        promoteResult = promoted;
        currentTaste = promoted.updatedProfile;
        saveEditorialTasteProfile(currentTaste, tastePath);
        mutated = true;
      }
    }

    if (safeOptions.compressTaste && currentTaste) {
      const compressed = compressTasteProfile(currentTaste, {
        maxChoices: safeOptions.maxCompressedChoices ?? 14,
        today: safeOptions.today,
      });
      if (compressed.removedChoices > 0 || compressed.dedupedHypotheses > 0) {
        compressResult = compressed;
        currentTaste = compressed.updatedProfile;
        saveEditorialTasteProfile(currentTaste, tastePath);
        mutated = true;
      }
    }

    if (safeOptions.applyHook) {
      await safeOptions.applyHook({
        repoRoot,
        baselineReport,
        proposalResult: proposal,
      });
      mutated = true;
    }

    // 4. Post-mutation diagnosis (After) & Hard Gates
    const finalReport = mutated
      ? await evaluatePipelineRsi({
          repoRoot,
          sqlitePath: safeOptions.sqlitePath,
          editLogsOverride: resolvedLogs,
          editLogSourceOverride: resolvedSource,
          runShellChecks: safeOptions.runShellChecks ?? false,
        })
      : baselineReport;

    const gateBaseline = mutated ? baselineReport : (priorBaseline ?? baselineReport);
    const historicalBaseline = mutated && priorBaseline ? priorBaseline : null;
    const gates = runPipelineHardGates({
      report: finalReport,
      baselineReport: gateBaseline,
      historicalBaselineReport: historicalBaseline,
      requireShellChecks: safeOptions.runShellChecks ?? false,
      requireImprovement: safeOptions.requireImprovement ?? false,
    });

    const modeComparable = gateBaseline.score.evaluationMode === finalReport.score.evaluationMode;
    const beforeScore = modeComparable
      ? gateBaseline.score.totalScore
      : gateBaseline.score.coreInProcessScore;
    const afterScore = modeComparable
      ? finalReport.score.totalScore
      : finalReport.score.coreInProcessScore;
    const delta = modeComparable ? roundDelta(afterScore, beforeScore) : null;
    const coreInProcessDelta = roundDelta(
      finalReport.score.coreInProcessScore,
      gateBaseline.score.coreInProcessScore,
    );
    const axisDeltas = computeAxisDeltas(gateBaseline, finalReport);

    // 5. Rollback ALL mutated files byte-for-byte on any gate failure
    let rolledBack = false;
    if (!gates.passed) {
      restoreFileSnapshots(mutableSnapshots);
      restoreFileSnapshots(stateSnapshots);
      rolledBack = true;
    }

    // 6. Record cycle in editorial/pipeline-rsi-state.json (skip recording without overwriting if pre-existing state JSON was corrupt)
    let cycleRecorded = false;
    try {
      const stateAfterRollback = loadPipelineRsiState(statePath);
      const defaultSummary = gates.passed
        ? `파이프라인 RSI 사이클 통과 (${beforeScore} -> ${afterScore}): ${proposal.proposal.cycleGoal}`
        : `파이프라인 RSI 사이클 실패 및 롤백: ${gates.failureReasons.slice(0, 2).join('; ')}`;
      const nextState = appendPipelineCycleHistory(stateAfterRollback, {
        timestamp: finalReport.generatedAt,
        mode: 'cycle',
        beforeScore,
        afterScore,
        accepted: gates.passed,
        rolledBack,
        summary: safeOptions.cycleSummary?.trim() || sliceUtf16Safe(defaultSummary, 260),
        gatesPassed: gates.passed,
      });
      savePipelineRsiState(nextState, statePath);
      cycleRecorded = true;
    } catch {
      cycleRecorded = false;
    }

    // 7. Persist diagnosis reports only on pass
    let reportPaths: { jsonPath: string; mdPath: string; historyPath: string } | undefined;
    if (gates.passed) {
      reportPaths = writePipelineDiagnosisReports(finalReport, {
        repoRoot,
        appendHistory: safeOptions.appendHistory ?? true,
      });
    }

    return {
      passed: gates.passed,
      rolledBack,
      gates,
      baselineReport,
      finalReport,
      proposal,
      beforeScore,
      afterScore,
      delta,
      coreInProcessDelta,
      axisDeltas,
      editApplyResult: gates.passed ? editApplyResult : null,
      promoteResult: gates.passed ? promoteResult : null,
      compressResult: gates.passed ? compressResult : null,
      cycleRecorded,
      reportPaths,
      proposalPaths: gates.passed ? proposalPaths : undefined,
    };
  } catch (err) {
    restoreFileSnapshots(mutableSnapshots);
    restoreFileSnapshots(stateSnapshots);
    throw err;
  }
}
