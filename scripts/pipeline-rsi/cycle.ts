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
  loadEditLogsFromRemoteIngest,
  promoteTasteHypotheses,
  writeEditCandidatesFiles,
  type ApplyEditCandidatesResult,
  type CompressTasteProfileResult,
  type PromoteHypothesisResult,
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
      fs.mkdirSync(path.dirname(snap.path), { recursive: true });
      fs.writeFileSync(snap.path, snap.content, 'utf-8');
    } else if (!snap.existed && fs.existsSync(snap.path)) {
      fs.rmSync(snap.path, { force: true });
    }
  }
}

export function isValidPipelineDiagnosisReport(value: unknown): value is PipelineDiagnosisReport {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<PipelineDiagnosisReport>;
  if (
    typeof r.score?.totalScore !== 'number' ||
    !Number.isFinite(r.score.totalScore) ||
    typeof r.score?.coreInProcessScore !== 'number' ||
    !Number.isFinite(r.score.coreInProcessScore)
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
  if (!before) return {};
  const beforeMap = new Map(before.score.axes.map((a) => [a.id, a.score]));
  const deltas: Partial<Record<PipelineAxisId, number>> = {};
  for (const axis of after.score.axes) {
    const prev = beforeMap.get(axis.id);
    if (typeof prev === 'number') {
      deltas[axis.id] = Number((axis.score - prev).toFixed(2));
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
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const baselinePath =
    options.baselinePath ?? path.join(getPipelineReportsDir(repoRoot), 'latest-diagnosis.json');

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
    sqlitePath: options.sqlitePath,
    editLogsOverride: options.editLogsOverride,
    editLogSourceOverride: options.editLogSourceOverride,
    runShellChecks: options.runShellChecks ?? false,
  });

  const gates = runPipelineHardGates({
    report,
    baselineReport,
    requireShellChecks: options.runShellChecks ?? false,
    requireImprovement: options.requireImprovement ?? false,
  });

  const baselineScore = baselineReport?.score.totalScore ?? null;
  const baselineMode = baselineReport?.score.evaluationMode ?? null;
  const modeComparable = baselineMode !== null && baselineMode === report.score.evaluationMode;
  const currentScore = report.score.totalScore;
  const delta =
    modeComparable && baselineScore !== null
      ? Number((currentScore - baselineScore).toFixed(2))
      : null;

  const baselineCoreScore = baselineReport?.score.coreInProcessScore ?? null;
  const currentCoreScore = report.score.coreInProcessScore;
  const coreDelta =
    baselineCoreScore !== null ? Number((currentCoreScore - baselineCoreScore).toFixed(2)) : null;
  const axisDeltas = computeAxisDeltas(baselineReport, report);

  let cycleRecorded = false;
  if (options.recordCycle) {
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
        options.cycleSummary?.trim() ||
        (gates.passed
          ? `파이프라인 RSI 검증 통과 (${beforeVal} -> ${afterVal})`
          : `파이프라인 RSI 검증 실패: ${gates.failureReasons.slice(0, 2).join('; ')}`),
      gatesPassed: gates.passed,
    });
    savePipelineRsiState(updated, statePath);
    cycleRecorded = true;
  }

  if (options.writeReportAlways || (gates.passed && options.writeReportOnPass)) {
    writePipelineDiagnosisReports(report, {
      repoRoot,
      appendHistory: options.appendHistory ?? true,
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
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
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
  const baselineFile = options.baselinePath ?? latestDiagJson;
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
  if (options.editLogsOverride) {
    resolvedLogs = [...options.editLogsOverride];
    resolvedSource = options.editLogSourceOverride ?? 'injected';
  } else if (options.editLogsJsonPath) {
    const loaded = loadEditLogsFromJsonFile(options.editLogsJsonPath);
    resolvedLogs = loaded.logs;
    resolvedSource = loaded.source;
  } else if (options.remoteSiteUrl && options.remoteIngestToken) {
    const loaded = await loadEditLogsFromRemoteIngest({
      siteUrl: options.remoteSiteUrl,
      ingestToken: options.remoteIngestToken,
      fetchFn: options.fetchFn,
    });
    resolvedLogs = loaded.logs;
    resolvedSource = loaded.source;
  }

  try {
    // 1. Baseline diagnosis (Before)
    const baselineReport = await evaluatePipelineRsi({
      repoRoot,
      sqlitePath: options.sqlitePath,
      editLogsOverride: resolvedLogs,
      editLogSourceOverride: resolvedSource,
      runShellChecks: options.runShellChecks ?? false,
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
      options.proposer ??
      (options.offline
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

    if (options.extractEdits && currentTaste) {
      let logsToMine = resolvedLogs;
      let sourceForMine = resolvedSource;
      if (!logsToMine) {
        const localLoaded = loadEditLogsFromLocalSqlite({
          sqlitePath: options.sqlitePath,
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
          promoteReady: options.promoteReady ?? false,
          today: options.today,
        });
        currentTaste = editApplyResult.updatedProfile;
        workingState = editApplyResult.updatedState;
        saveEditorialTasteProfile(currentTaste, tastePath);
        savePipelineRsiState(workingState, statePath);
        mutated = true;
      }
    }

    if (options.promoteReady && currentTaste) {
      const promoted = promoteTasteHypotheses(currentTaste, {
        allReady: true,
        today: options.today,
      });
      if (promoted.promoted.length > 0) {
        promoteResult = promoted;
        currentTaste = promoted.updatedProfile;
        saveEditorialTasteProfile(currentTaste, tastePath);
        mutated = true;
      }
    }

    if (options.compressTaste && currentTaste) {
      const compressed = compressTasteProfile(currentTaste, {
        maxChoices: options.maxCompressedChoices ?? 14,
        today: options.today,
      });
      if (compressed.removedChoices > 0 || compressed.dedupedHypotheses > 0) {
        compressResult = compressed;
        currentTaste = compressed.updatedProfile;
        saveEditorialTasteProfile(currentTaste, tastePath);
        mutated = true;
      }
    }

    if (options.applyHook) {
      await options.applyHook({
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
          sqlitePath: options.sqlitePath,
          editLogsOverride: resolvedLogs,
          editLogSourceOverride: resolvedSource,
          runShellChecks: options.runShellChecks ?? false,
        })
      : baselineReport;

    const gateBaseline = mutated ? baselineReport : (priorBaseline ?? baselineReport);
    const historicalBaseline = mutated && priorBaseline ? priorBaseline : null;
    const gates = runPipelineHardGates({
      report: finalReport,
      baselineReport: gateBaseline,
      historicalBaselineReport: historicalBaseline,
      requireShellChecks: options.runShellChecks ?? false,
      requireImprovement: options.requireImprovement ?? false,
    });

    const modeComparable = gateBaseline.score.evaluationMode === finalReport.score.evaluationMode;
    const beforeScore = modeComparable
      ? gateBaseline.score.totalScore
      : gateBaseline.score.coreInProcessScore;
    const afterScore = modeComparable
      ? finalReport.score.totalScore
      : finalReport.score.coreInProcessScore;
    const delta = modeComparable ? Number((afterScore - beforeScore).toFixed(2)) : null;
    const coreInProcessDelta = Number(
      (finalReport.score.coreInProcessScore - gateBaseline.score.coreInProcessScore).toFixed(2),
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
        summary: options.cycleSummary?.trim() || defaultSummary.slice(0, 260),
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
        appendHistory: options.appendHistory ?? true,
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
