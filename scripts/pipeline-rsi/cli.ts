import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRootEnv } from '../../packages/pipeline/src/env.js';
import { saveEditorialTasteProfile } from '../../packages/pipeline/src/ai/taste-profile.js';
import {
  isValidPipelineDiagnosisReport,
  runPipelineCycleCommand,
  runPipelineVerifyCommand,
  type PipelineCycleOptions,
  type PipelineCycleResult,
  type PipelineVerifyOptions,
  type PipelineVerifyResult,
} from './cycle.js';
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
import {
  DeterministicPipelineProposer,
  GeminiWithWorkersAiPipelineProposer,
  writePipelineProposalFiles,
  type PipelineProposer,
  type ProposePipelineResult,
} from './proposer.js';
import {
  appendPipelineCycleHistory,
  computeRatchetedPipelineBudgets,
  createDefaultPipelineRsiState,
  getDefaultPipelineStatePath,
  getDefaultTasteProfilePath,
  getPipelineReportsDir,
  loadPipelineRsiState,
  loadTasteProfileStrict,
  persistPipelineFeedback,
  recordPipelineFeedback,
  resolveRepoRoot,
  savePipelineRsiState,
  type PipelineBudgetRatchetResult,
  type PipelineFeedbackResult,
} from './state.js';
import type {
  EditLogMiningResult,
  EditLogRecord,
  FeedbackLoopMetrics,
  PipelineDiagnosisReport,
} from './types.js';

export {
  isValidPipelineDiagnosisReport,
  runPipelineCycleCommand,
  runPipelineVerifyCommand,
  type PipelineCycleOptions,
  type PipelineCycleResult,
  type PipelineVerifyOptions,
  type PipelineVerifyResult,
};

export interface PipelineDiagnoseCommandOptions {
  repoRoot?: string;
  sqlitePath?: string;
  editLogsOverride?: readonly EditLogRecord[];
  editLogSourceOverride?: FeedbackLoopMetrics['editLogSource'];
  runShellChecks?: boolean;
  writeReport?: boolean;
  appendHistory?: boolean;
}

export async function runPipelineDiagnoseCommand(
  options: PipelineDiagnoseCommandOptions = {},
): Promise<{
  report: PipelineDiagnosisReport;
  paths?: { jsonPath: string; mdPath: string; historyPath: string };
}> {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const report = await evaluatePipelineRsi({
    repoRoot,
    sqlitePath: options.sqlitePath,
    editLogsOverride: options.editLogsOverride,
    editLogSourceOverride: options.editLogSourceOverride,
    runShellChecks: options.runShellChecks ?? false,
  });

  if (options.writeReport !== false) {
    const paths = writePipelineDiagnosisReports(report, {
      repoRoot,
      appendHistory: options.appendHistory ?? true,
    });
    return { report, paths };
  }
  return { report };
}

export interface PipelineProposeCommandOptions {
  repoRoot?: string;
  offline?: boolean;
  fresh?: boolean;
  sqlitePath?: string;
  proposer?: PipelineProposer;
  writeProposal?: boolean;
}

export async function runPipelineProposeCommand(
  options: PipelineProposeCommandOptions = {},
): Promise<{
  result: ProposePipelineResult;
  report: PipelineDiagnosisReport;
  paths?: { jsonPath: string; mdPath: string };
}> {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const latestDiagPath = path.join(getPipelineReportsDir(repoRoot), 'latest-diagnosis.json');
  let report: PipelineDiagnosisReport | null = null;

  if (!options.fresh && fs.existsSync(latestDiagPath)) {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(latestDiagPath, 'utf-8'));
      report = isValidPipelineDiagnosisReport(parsed) ? parsed : null;
    } catch {
      report = null;
    }
  }
  if (!report) {
    report = await evaluatePipelineRsi({
      repoRoot,
      sqlitePath: options.sqlitePath,
      runShellChecks: false,
    });
  }

  const tastePath = getDefaultTasteProfilePath(repoRoot);
  let tasteProfile: ReturnType<typeof loadTasteProfileStrict> | null = null;
  if (fs.existsSync(tastePath)) {
    try {
      tasteProfile = loadTasteProfileStrict(tastePath);
    } catch {
      tasteProfile = null;
    }
  }
  let state: ReturnType<typeof createDefaultPipelineRsiState>;
  try {
    state = loadPipelineRsiState(getDefaultPipelineStatePath(repoRoot));
  } catch {
    state = createDefaultPipelineRsiState();
  }
  const proposer =
    options.proposer ??
    (options.offline
      ? new DeterministicPipelineProposer()
      : new GeminiWithWorkersAiPipelineProposer());

  const result = await proposer.propose({
    report,
    tasteProfile,
    state,
    repoRoot,
  });

  if (options.writeProposal !== false) {
    const paths = writePipelineProposalFiles(result, repoRoot);
    return { result, report, paths };
  }
  return { result, report };
}

function readLatestRecordedScore(repoRoot: string): number {
  const latestDiagPath = path.join(getPipelineReportsDir(repoRoot), 'latest-diagnosis.json');
  if (!fs.existsSync(latestDiagPath)) return 0;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(latestDiagPath, 'utf-8'));
    return isValidPipelineDiagnosisReport(parsed) ? parsed.score.totalScore : 0;
  } catch {
    return 0;
  }
}

export interface PipelineExtractEditsCommandOptions {
  repoRoot?: string;
  sourceMode?: 'local' | 'remote' | 'file' | 'injected';
  sqlitePath?: string;
  inputJsonPath?: string;
  siteUrl?: string;
  ingestToken?: string;
  fetchFn?: typeof fetch;
  editLogsOverride?: readonly EditLogRecord[];
  includeProcessed?: boolean;
  apply?: boolean;
  promoteReady?: boolean;
  writeReport?: boolean;
  today?: string;
}

export async function runPipelineExtractEditsCommand(
  options: PipelineExtractEditsCommandOptions = {},
): Promise<{
  mining: EditLogMiningResult;
  applied: ApplyEditCandidatesResult | null;
  paths?: { jsonPath: string; mdPath: string };
}> {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const tastePath = getDefaultTasteProfilePath(repoRoot);
  const statePath = getDefaultPipelineStatePath(repoRoot);
  const profile = loadTasteProfileStrict(tastePath);
  const state = loadPipelineRsiState(statePath);

  let loaded: { source: FeedbackLoopMetrics['editLogSource']; logs: EditLogRecord[] };
  if (options.editLogsOverride) {
    loaded = { source: 'injected', logs: [...options.editLogsOverride] };
  } else if (options.inputJsonPath) {
    loaded = loadEditLogsFromJsonFile(options.inputJsonPath);
  } else if (options.sourceMode === 'remote') {
    const siteUrl = options.siteUrl ?? process.env.PROD_SITE_URL?.trim() ?? '';
    const ingestToken = options.ingestToken ?? process.env.INGEST_API_TOKEN?.trim() ?? '';
    if (!siteUrl || !ingestToken) {
      throw new Error('PROD_SITE_URL and INGEST_API_TOKEN are required with --remote');
    }
    loaded = await loadEditLogsFromRemoteIngest({
      siteUrl,
      ingestToken,
      fetchFn: options.fetchFn,
    });
  } else {
    loaded = loadEditLogsFromLocalSqlite({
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
  }

  const mining = extractCandidatesFromEditLogs(loaded.logs, profile, state, {
    source: loaded.source,
    includeProcessed: options.includeProcessed ?? false,
  });

  let applied: ApplyEditCandidatesResult | null = null;
  if (options.apply) {
    if (mining.unprocessedLogsCount === 0) {
      applied = {
        updatedProfile: profile,
        updatedState: state,
        addedChoices: 0,
        reinforcedRules: [],
        addedHypotheses: [],
        incrementedHypotheses: [],
        promotedRules: [],
        markedProcessedLogIds: [],
      };
    } else {
      const tasteExisted = fs.existsSync(tastePath);
      const stateExisted = fs.existsSync(statePath);
      const tasteBackup = tasteExisted ? fs.readFileSync(tastePath, 'utf-8') : null;
      const stateBackup = stateExisted ? fs.readFileSync(statePath, 'utf-8') : null;
      try {
        applied = applyEditCandidatesToTasteProfile(profile, state, mining, {
          promoteReady: options.promoteReady ?? false,
          today: options.today,
        });
        const refScore = readLatestRecordedScore(repoRoot);
        const nextState = appendPipelineCycleHistory(applied.updatedState, {
          timestamp: new Date().toISOString(),
          mode: 'extract_edits',
          beforeScore: refScore,
          afterScore: refScore,
          accepted: true,
          summary: `수정 로그 추출 반영 (선택 +${applied.addedChoices}, 규칙 강화 ${applied.reinforcedRules.length}, 신규 가설 +${applied.addedHypotheses.length}, 승격 ${applied.promotedRules.length})`,
        });
        saveEditorialTasteProfile(applied.updatedProfile, tastePath);
        savePipelineRsiState(nextState, statePath);
        applied.updatedState = nextState;
      } catch (err) {
        if (tasteExisted && tasteBackup !== null) {
          fs.writeFileSync(tastePath, tasteBackup, 'utf-8');
        } else if (!tasteExisted && fs.existsSync(tastePath)) {
          fs.rmSync(tastePath, { force: true });
        }
        if (stateExisted && stateBackup !== null) {
          fs.writeFileSync(statePath, stateBackup, 'utf-8');
        } else if (!stateExisted && fs.existsSync(statePath)) {
          fs.rmSync(statePath, { force: true });
        }
        throw err;
      }
    }
  }

  const paths = options.writeReport !== false ? writeEditCandidatesFiles(mining, repoRoot) : undefined;
  return { mining, applied, paths };
}

export function runPipelinePromoteCommand(options: {
  repoRoot?: string;
  id?: string;
  allReady?: boolean;
  userConfirmed?: boolean;
  today?: string;
}): PromoteHypothesisResult {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const tastePath = getDefaultTasteProfilePath(repoRoot);
  const statePath = getDefaultPipelineStatePath(repoRoot);
  const profile = loadTasteProfileStrict(tastePath);
  const res = promoteTasteHypotheses(profile, {
    id: options.id,
    allReady: options.allReady,
    userConfirmed: options.userConfirmed ?? Boolean(options.id),
    today: options.today,
  });
  if (res.promoted.length > 0) {
    saveEditorialTasteProfile(res.updatedProfile, tastePath);
    const state = loadPipelineRsiState(statePath);
    const refScore = readLatestRecordedScore(repoRoot);
    const nextState = appendPipelineCycleHistory(state, {
      timestamp: new Date().toISOString(),
      mode: 'promote',
      beforeScore: refScore,
      afterScore: refScore,
      accepted: true,
      summary: `글쓰기 가설 승격 (${res.promoted.map((r) => r.id).join(', ')})`,
    });
    savePipelineRsiState(nextState, statePath);
  }
  return res;
}

export function runPipelineCompressTasteCommand(options: {
  repoRoot?: string;
  maxChoices?: number;
  apply?: boolean;
  today?: string;
}): CompressTasteProfileResult & { applied: boolean } {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const tastePath = getDefaultTasteProfilePath(repoRoot);
  const statePath = getDefaultPipelineStatePath(repoRoot);
  const profile = loadTasteProfileStrict(tastePath);
  const res = compressTasteProfile(profile, {
    maxChoices: options.maxChoices,
    today: options.today,
  });

  let applied = false;
  if (options.apply && (res.removedChoices > 0 || res.dedupedHypotheses > 0)) {
    saveEditorialTasteProfile(res.updatedProfile, tastePath);
    const state = loadPipelineRsiState(statePath);
    const refScore = readLatestRecordedScore(repoRoot);
    const nextState = appendPipelineCycleHistory(state, {
      timestamp: new Date().toISOString(),
      mode: 'compress_taste',
      beforeScore: refScore,
      afterScore: refScore,
      accepted: true,
      summary: `taste-profile 압축 (선택 로그 -${res.removedChoices}건, 중복 가설 -${res.dedupedHypotheses}건)`,
    });
    savePipelineRsiState(nextState, statePath);
    applied = true;
  }

  return { ...res, applied };
}

export function runPipelineFeedbackCommand(options: {
  repoRoot?: string;
  decision: 'accept' | 'reject';
  axis: string;
  note: string;
  id?: string;
  today?: string;
}): PipelineFeedbackResult {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const tastePath = getDefaultTasteProfilePath(repoRoot);
  const statePath = getDefaultPipelineStatePath(repoRoot);
  const profile = loadTasteProfileStrict(tastePath);
  const state = loadPipelineRsiState(statePath);
  const res = recordPipelineFeedback(profile, state, {
    decision: options.decision,
    axis: options.axis,
    note: options.note,
    id: options.id,
    today: options.today,
  });
  persistPipelineFeedback(res, { repoRoot, tasteProfilePath: tastePath, statePath });
  return res;
}

export function runPipelineRatchetCommand(options: {
  repoRoot?: string;
  apply?: boolean;
  reportOverride?: PipelineDiagnosisReport;
  today?: string;
} = {}): PipelineBudgetRatchetResult & { applied: boolean } {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const statePath = getDefaultPipelineStatePath(repoRoot);
  const state = loadPipelineRsiState(statePath);

  let report = options.reportOverride ?? null;
  if (!report) {
    const latestPath = path.join(getPipelineReportsDir(repoRoot), 'latest-diagnosis.json');
    if (!fs.existsSync(latestPath)) {
      throw new Error(
        `No pipeline diagnosis report found at ${latestPath}. Run "npm run rsi:pipeline -- --diagnose" first.`,
      );
    }
    const parsed: unknown = JSON.parse(fs.readFileSync(latestPath, 'utf-8'));
    if (!isValidPipelineDiagnosisReport(parsed)) {
      throw new Error(`Invalid pipeline diagnosis report schema at ${latestPath}.`);
    }
    report = parsed;
  }

  const ratchet = computeRatchetedPipelineBudgets(state.budgets, report);
  let applied = false;
  if (options.apply && ratchet.changed) {
    const updatedState = appendPipelineCycleHistory(
      {
        ...state,
        budgets: ratchet.nextBudgets,
      },
      {
        timestamp: options.today ? `${options.today}T00:00:00.000Z` : new Date().toISOString(),
        mode: 'ratchet',
        beforeScore: report.score.totalScore,
        afterScore: report.score.totalScore,
        accepted: true,
        summary: `파이프라인 예산 단조 강화 (${ratchet.changes.map((c) => `${c.field}: ${c.before}->${c.after}`).join(', ')})`,
        gatesPassed: true,
      },
    );
    savePipelineRsiState(updatedState, statePath);
    applied = true;
  }

  return { ...ratchet, applied };
}

const VALUE_OPTIONS = new Set([
  'baseline',
  'db',
  'input',
  'id',
  'axis',
  'note',
  'decision',
  'summary',
  'max-choices',
  'site-url',
]);

export function parsePipelineRsiArgs(argv: readonly string[]): {
  flags: Set<string>;
  values: Map<string, string>;
} {
  const flags = new Set<string>();
  const values = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (!arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    if (eq > 0) {
      values.set(arg.slice(2, eq), arg.slice(eq + 1));
    } else {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (VALUE_OPTIONS.has(key)) {
        if (next !== undefined && (key === 'note' || key === 'summary' || !next.startsWith('--'))) {
          values.set(key, next);
          i += 1;
        }
      } else if (next === 'true' || next === 'false' || next === '1' || next === '0') {
        values.set(key, next);
        i += 1;
      } else {
        flags.add(key);
      }
    }
  }
  return { flags, values };
}

function hasBool(flags: ReadonlySet<string>, values: ReadonlyMap<string, string>, key: string): boolean {
  if (flags.has(key)) return true;
  const val = values.get(key);
  return val === 'true' || val === '1';
}

function safeRealpath(p: string): string {
  const resolved = path.resolve(p);
  try {
    return fs.realpathSync(resolved);
  } catch {
    return resolved;
  }
}

function isDirectExecution(importMetaUrl: string, argv1 = process.argv[1]): boolean {
  if (!argv1) return false;
  try {
    const resolvedArg = safeRealpath(argv1).toLowerCase();
    const resolvedMeta = safeRealpath(fileURLToPath(importMetaUrl)).toLowerCase();
    if (resolvedArg === resolvedMeta) return true;
    return resolvedArg === resolvedMeta.replace(/\.[cm]?[jt]s$/i, '');
  } catch {
    return false;
  }
}

function parseMaxChoicesOption(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 4) {
    throw new Error(`Invalid --max-choices "${raw}". Must be an integer >= 4.`);
  }
  return parsed;
}

async function main(): Promise<void> {
  loadRootEnv();
  const { flags, values } = parsePipelineRsiArgs(process.argv.slice(2));
  const bool = (k: string) => hasBool(flags, values, k);
  const offline = bool('offline');
  const runShellChecks = bool('with-tests') && !bool('skip-tests');
  const sqlitePath = values.get('db');
  const inputJsonPath = values.get('input');

  if (bool('diagnose')) {
    const loadedFromFile = inputJsonPath ? loadEditLogsFromJsonFile(inputJsonPath) : null;
    const { report, paths } = await runPipelineDiagnoseCommand({
      sqlitePath,
      editLogsOverride: loadedFromFile?.logs,
      editLogSourceOverride: loadedFromFile?.source,
      runShellChecks,
      appendHistory: !bool('no-history'),
    });
    console.log(
      `[pipeline-rsi:diagnose] score=${report.score.totalScore}/100 (core=${report.score.coreInProcessScore}, mode=${report.score.evaluationMode}, golden=${report.golden.accuracyPct}%, prefilterF1=${report.prefilter.f1Pct}%, styleRecall=${report.editorialStyle.recallPct}%, writingShare=${report.tasteWiring.promptWritingChoiceSharePct}%, pendingEdits=${report.feedbackLoop.pendingEditLogCount}, bottlenecks=${report.topBottlenecks.length})`,
    );
    if (paths) {
      console.log(`[pipeline-rsi:diagnose] Written: ${paths.mdPath}`);
      console.log(`[pipeline-rsi:diagnose] Written: ${paths.jsonPath}`);
    }
    return;
  }

  if (bool('propose')) {
    const { result, paths } = await runPipelineProposeCommand({
      offline,
      fresh: bool('fresh'),
      sqlitePath,
    });
    console.log(
      `[pipeline-rsi:propose] provider=${result.provider} goal="${result.proposal.cycleGoal}"`,
    );
    if (paths) {
      console.log(`[pipeline-rsi:propose] Written: ${paths.mdPath}`);
      console.log(`[pipeline-rsi:propose] Written: ${paths.jsonPath}`);
    }
    return;
  }

  if (bool('verify')) {
    const loadedFromFile = inputJsonPath ? loadEditLogsFromJsonFile(inputJsonPath) : null;
    const res = await runPipelineVerifyCommand({
      baselinePath: values.get('baseline'),
      sqlitePath,
      editLogsOverride: loadedFromFile?.logs,
      editLogSourceOverride: loadedFromFile?.source,
      runShellChecks,
      requireImprovement: bool('require-improvement'),
      recordCycle: bool('record-cycle'),
      cycleSummary: values.get('summary'),
      writeReportOnPass: bool('update-report'),
      writeReportAlways: bool('write-report'),
      appendHistory: !bool('no-history'),
    });
    const coreDeltaStr =
      res.coreDelta !== null ? (res.coreDelta >= 0 ? `+${res.coreDelta}` : `${res.coreDelta}`) : 'N/A';
    const basePart =
      res.baselineScore !== null
        ? ` baseline=${res.baselineScore} delta=${res.delta !== null ? (res.delta >= 0 ? `+${res.delta}` : res.delta) : `core:${coreDeltaStr}`}`
        : '';
    console.log(
      `[pipeline-rsi:verify] passed=${res.passed} current=${res.currentScore}/100${basePart} mode=${res.report.score.evaluationMode}`,
    );
    for (const g of res.gates.gates) {
      console.log(`  gate ${g.name}: ${g.skipped ? 'SKIP' : g.passed ? 'PASS' : 'FAIL'}`);
      for (const d of g.details.slice(0, 4)) console.log(`    - ${d}`);
    }
    if (!res.passed) process.exitCode = 1;
    return;
  }

  if (bool('cycle')) {
    const isRemote = bool('remote');
    const remoteSiteUrl = isRemote
      ? (values.get('site-url')?.trim() || process.env.PROD_SITE_URL?.trim() || '')
      : undefined;
    const remoteIngestToken = isRemote ? (process.env.INGEST_API_TOKEN?.trim() || '') : undefined;
    if (isRemote && (!remoteSiteUrl || !remoteIngestToken)) {
      throw new Error('PROD_SITE_URL (or --site-url) and INGEST_API_TOKEN are required with --remote');
    }
    const maxCompressedChoices = parseMaxChoicesOption(values.get('max-choices'));
    const res = await runPipelineCycleCommand({
      baselinePath: values.get('baseline'),
      offline,
      sqlitePath,
      editLogsJsonPath: inputJsonPath,
      remoteSiteUrl,
      remoteIngestToken,
      extractEdits: bool('extract-edits'),
      promoteReady: bool('promote'),
      compressTaste: bool('compress-taste'),
      maxCompressedChoices,
      runShellChecks,
      requireImprovement: bool('require-improvement'),
      cycleSummary: values.get('summary'),
      appendHistory: !bool('no-history'),
    });
    console.log(
      `[pipeline-rsi:cycle] passed=${res.passed} rolledBack=${res.rolledBack} before=${res.beforeScore} after=${res.afterScore} coreDelta=${res.coreInProcessDelta >= 0 ? `+${res.coreInProcessDelta}` : res.coreInProcessDelta}`,
    );
    for (const g of res.gates.gates) {
      console.log(`  gate ${g.name}: ${g.skipped ? 'SKIP' : g.passed ? 'PASS' : 'FAIL'}`);
      for (const d of g.details.slice(0, 4)) console.log(`    - ${d}`);
    }
    if (!res.passed) process.exitCode = 1;
    return;
  }

  if (bool('extract-edits')) {
    const sourceMode = inputJsonPath ? 'file' : bool('remote') ? 'remote' : 'local';
    const { mining, applied, paths } = await runPipelineExtractEditsCommand({
      sourceMode,
      sqlitePath,
      inputJsonPath,
      siteUrl: values.get('site-url'),
      includeProcessed: bool('include-processed'),
      apply: bool('apply'),
      promoteReady: bool('promote'),
    });
    console.log(
      `[pipeline-rsi:extract-edits] source=${mining.source} scanned=${mining.totalLogsScanned} unprocessed=${mining.unprocessedLogsCount} choiceCandidates=${mining.choiceCandidates.length} hypothesisCandidates=${mining.hypothesisCandidates.length} promotableExisting=${mining.promotableExistingHypotheses.length}`,
    );
    if (applied) {
      console.log(
        `[pipeline-rsi:extract-edits] applied: +${applied.addedChoices} choices, +${applied.addedHypotheses.length} hypotheses, reinforced=${applied.reinforcedRules.length}, promoted=${applied.promotedRules.length}`,
      );
    }
    if (paths) {
      console.log(`[pipeline-rsi:extract-edits] Written: ${paths.mdPath}`);
      console.log(`[pipeline-rsi:extract-edits] Written: ${paths.jsonPath}`);
    }
    return;
  }

  if (bool('promote')) {
    const id = values.get('id');
    const allReady = bool('all-ready');
    if (!id && !allReady) {
      console.error('Usage: npm run rsi:pipeline -- --promote (--id=<hyp-id> | --all-ready)');
      process.exitCode = 1;
      return;
    }
    const res = runPipelinePromoteCommand({ id, allReady });
    if (id && res.promoted.length === 0) {
      console.error(`[pipeline-rsi:promote] Active hypothesis not found: ${id}`);
      process.exitCode = 1;
      return;
    }
    console.log(
      `[pipeline-rsi:promote] promoted=${res.promoted.length}${res.promoted.length > 0 ? ` (${res.promoted.map((r) => r.id).join(', ')})` : ''}`,
    );
    return;
  }

  if (bool('compress-taste')) {
    const maxChoices = parseMaxChoicesOption(values.get('max-choices'));
    const res = runPipelineCompressTasteCommand({
      maxChoices,
      apply: bool('apply'),
    });
    console.log(
      `[pipeline-rsi:compress-taste] applied=${res.applied} removedChoices=${res.removedChoices} dedupedHypotheses=${res.dedupedHypotheses} remainingChoices=${res.updatedProfile.choiceLog.length}`,
    );
    return;
  }

  if (bool('feedback')) {
    const decision = values.get('decision');
    const axis = values.get('axis');
    const note = values.get('note');
    const id = values.get('id');
    if ((decision !== 'accept' && decision !== 'reject') || !axis || !note) {
      console.error(
        'Usage: npm run rsi:pipeline -- --feedback --decision=<accept|reject> --axis=<axis> --note="<note>" [--id=<id>]',
      );
      process.exitCode = 1;
      return;
    }
    const res = runPipelineFeedbackCommand({ decision, axis, note, id });
    console.log(`[pipeline-rsi:feedback] action=${res.action} id=${res.entryId}`);
    return;
  }

  if (bool('ratchet')) {
    const res = runPipelineRatchetCommand({ apply: bool('apply') });
    if (!res.changed) {
      console.log('[pipeline-rsi:ratchet] No tighter budget opportunities found.');
      return;
    }
    console.log(
      `[pipeline-rsi:ratchet] ${res.applied ? 'Applied' : 'Proposed'} ${res.changes.length} tighter budget(s):`,
    );
    for (const c of res.changes) {
      console.log(`  - ${c.field}: ${c.before} -> ${c.after} (observed=${c.observed})`);
    }
    return;
  }

  console.log(
    [
      'Usage: npm run rsi:pipeline -- <command> [options]',
      '  --diagnose [--db=<sqlite>] [--input=<json>] [--with-tests] [--no-history]',
      '  --propose [--offline] [--fresh] [--db=<sqlite>]',
      '  --verify [--baseline=<path>] [--db=<sqlite>] [--input=<json>] [--with-tests] [--record-cycle] [--update-report] [--summary="..."]',
      '  --cycle [--offline] [--db=<sqlite>] [--input=<json>] [--remote] [--extract-edits] [--promote] [--compress-taste] [--max-choices=14] [--with-tests] [--summary="..."]',
      '  --extract-edits [--local|--remote|--input=<json>] [--db=<sqlite>] [--apply] [--promote] [--include-processed]',
      '  --promote (--id=<hyp-id> | --all-ready)',
      '  --compress-taste [--apply] [--max-choices=14]',
      '  --feedback --decision=<accept|reject> --axis=<axis> --note="<note>" [--id=<id>]',
      '  --ratchet [--apply]',
    ].join('\n'),
  );
}

if (isDirectExecution(import.meta.url)) {
  main().catch((err) => {
    console.error('[rsi:pipeline] Fatal error:', err);
    process.exitCode = 1;
  });
}
