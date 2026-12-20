import fs from 'node:fs';
import path from 'node:path';
import {
  compileDeclarativeEvents,
  DeclarativeLifeEventsArraySchema,
  type DeclarativeLifeEvent,
} from '../../apps/web/src/lib/investor-life/generated-events.js';
import {
  parseInvestorLifeTuning,
  type InvestorLifeTuningConfig,
} from '../../apps/web/src/lib/investor-life/tuning.js';
import type { InvestorLifeTelemetrySummary } from '../../apps/web/src/lib/queries/investor-life-telemetry.js';
import {
  evaluateSimulation,
  writeDiagnosisReports,
  type DiagnosisReport,
} from './evaluator.js';
import { runHardGates, runRepoShellHardGate, type HardGateSuiteResult } from './hard-gates.js';
import {
  GeminiWithWorkersAiPatchProposer,
  mergeGeneratedEvents,
  mergeTuningPatch,
  type PatchProposer,
} from './proposer.js';
import {
  appendCycleHistory,
  getDefaultTastePath,
  loadInvestorLifeTaste,
  recordOperatorFeedback,
  resolveRepoRoot,
  saveInvestorLifeTaste,
  writeFileAtomicUtf8,
  type OperatorFeedbackResult,
} from './taste.js';

export interface DeclarativePaths {
  tuningPath: string;
  generatedEventsPath: string;
  tastePath: string;
}

export function getDefaultDeclarativePaths(repoRoot = resolveRepoRoot()): DeclarativePaths {
  return {
    tuningPath: path.join(repoRoot, 'apps', 'web', 'src', 'data', 'investor-life', 'tuning.json'),
    generatedEventsPath: path.join(
      repoRoot,
      'apps',
      'web',
      'src',
      'data',
      'investor-life',
      'generated-events.json',
    ),
    tastePath: getDefaultTastePath(repoRoot),
  };
}

function roundDelta(after: number, before: number): number {
  const diff = after - before;
  if (!Number.isFinite(diff)) return 0;
  const rounded = Number(diff.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

function formatAxisDeltas(before: DiagnosisReport, after: DiagnosisReport): string {
  const fmt = (a: number, b: number) => {
    const d = roundDelta(b, a);
    return d >= 0 ? `+${d}` : `${d}`;
  };
  return [
    `dilemma=${fmt(before.fitness.choiceDilemmaScore, after.fitness.choiceDilemmaScore)}`,
    `coverage=${fmt(before.fitness.eventCoverageScore, after.fitness.eventCoverageScore)}`,
    `endings=${fmt(before.fitness.endingDiversityScore, after.fitness.endingDiversityScore)}`,
    `realism=${fmt(before.fitness.economicRealismScore, after.fitness.economicRealismScore)}`,
  ].join(', ');
}

function readJsonFile(filePath: string): unknown {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

function writeJsonFile(filePath: string, data: unknown): void {
  writeFileAtomicUtf8(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

export interface DiagnoseCommandOptions {
  runs?: number;
  offline?: boolean;
  repoRoot?: string;
  liveTelemetryOverride?: InvestorLifeTelemetrySummary | null;
  writeReport?: boolean;
}

export async function runDiagnoseCommand(options: DiagnoseCommandOptions = {}): Promise<{
  report: DiagnosisReport;
  paths?: { jsonPath: string; mdPath: string };
}> {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const decPaths = getDefaultDeclarativePaths(repoRoot);
  const currentTuning = parseInvestorLifeTuning(readJsonFile(decPaths.tuningPath));
  const currentEvents = compileDeclarativeEvents(readJsonFile(decPaths.generatedEventsPath));

  const report = await evaluateSimulation({
    runs: options.runs ?? 5000,
    offline: options.offline ?? false,
    liveTelemetryOverride: options.liveTelemetryOverride,
    tuningOverride: currentTuning,
    generatedEventsOverride: currentEvents,
  });

  if (options.writeReport !== false) {
    const paths = writeDiagnosisReports(report, repoRoot);
    return { report, paths };
  }
  return { report };
}

export interface ApplyRoundTrace {
  round: number;
  rationale: string;
  gatesPassed: boolean;
  beforeScore: number;
  afterScore: number;
  accepted: boolean;
  failureReasons: string[];
}

export interface ApplyLoopOptions {
  rounds?: number;
  runs?: number;
  verifyRuns?: number;
  offline?: boolean;
  runShellChecks?: boolean;
  repoRoot?: string;
  pathsOverride?: Partial<DeclarativePaths>;
  proposer?: PatchProposer;
  liveTelemetryOverride?: InvestorLifeTelemetrySummary | null;
  writeDiagnosisReport?: boolean;
}

export interface ApplyLoopResult {
  accepted: boolean;
  roundsUsed: number;
  beforeScore: number;
  afterScore: number;
  delta: number;
  acceptedRound: number | null;
  rounds: ApplyRoundTrace[];
  finalDiagnosis: DiagnosisReport;
}

/**
 * Autonomous hybrid patch loop (declarative tuning.json + generated-events.json ONLY):
 * 1. Snapshot backup of declarative files
 * 2. Up to N rounds (default 3): propose -> merge -> write -> hard gates -> Before/After score
 * 3. Roll back snapshot immediately on any gate failure or non-improving score, passing exact
 *    failure reasons to the next round
 * 4. Keep winning patch on disk and log cycleHistory into editorial/investor-life-taste.json
 */
export async function runApplyLoop(options: ApplyLoopOptions = {}): Promise<ApplyLoopResult> {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const defaults = getDefaultDeclarativePaths(repoRoot);
  const paths: DeclarativePaths = {
    tuningPath: options.pathsOverride?.tuningPath ?? defaults.tuningPath,
    generatedEventsPath:
      options.pathsOverride?.generatedEventsPath ?? defaults.generatedEventsPath,
    tastePath: options.pathsOverride?.tastePath ?? defaults.tastePath,
  };

  const rawRounds = options.rounds;
  const maxRounds =
    typeof rawRounds === 'number' && Number.isFinite(rawRounds)
      ? Math.max(1, Math.min(5, Math.floor(rawRounds)))
      : 3;
  const rawRuns = options.runs;
  const screenRuns =
    typeof rawRuns === 'number' && Number.isFinite(rawRuns) && rawRuns > 0
      ? Math.floor(rawRuns)
      : 2000;
  const rawVerifyRuns = options.verifyRuns;
  const verifyRuns =
    typeof rawVerifyRuns === 'number' && Number.isFinite(rawVerifyRuns) && rawVerifyRuns > 0
      ? Math.floor(rawVerifyRuns)
      : typeof rawRuns === 'number' && Number.isFinite(rawRuns) && rawRuns > 0
        ? screenRuns
        : 5000;
  const runShellChecks = options.runShellChecks ?? true;
  const proposer = options.proposer ?? new GeminiWithWorkersAiPatchProposer();

  const snapshotTuningRaw = fs.readFileSync(paths.tuningPath, 'utf-8');
  const snapshotEventsRaw = fs.readFileSync(paths.generatedEventsPath, 'utf-8');

  const restoreSnapshot = () => {
    writeFileAtomicUtf8(paths.tuningPath, snapshotTuningRaw);
    writeFileAtomicUtf8(paths.generatedEventsPath, snapshotEventsRaw);
  };

  const baseTuning: InvestorLifeTuningConfig = parseInvestorLifeTuning(
    JSON.parse(snapshotTuningRaw),
  );
  const baseEventsSpec: DeclarativeLifeEvent[] = DeclarativeLifeEventsArraySchema.parse(
    JSON.parse(snapshotEventsRaw),
  );
  const baseCompiledEvents = compileDeclarativeEvents(baseEventsSpec);

  const baselineScreen = await evaluateSimulation({
    runs: screenRuns,
    offline: options.offline ?? false,
    liveTelemetryOverride: options.liveTelemetryOverride,
    tuningOverride: baseTuning,
    generatedEventsOverride: baseCompiledEvents,
  });

  const baselineVerify =
    verifyRuns === screenRuns
      ? baselineScreen
      : await evaluateSimulation({
          runs: verifyRuns,
          offline: options.offline ?? false,
          liveTelemetryOverride: options.liveTelemetryOverride,
          tuningOverride: baseTuning,
          generatedEventsOverride: baseCompiledEvents,
        });

  const taste = loadInvestorLifeTaste(paths.tastePath);
  const previousFailures: string[] = [];
  const rounds: ApplyRoundTrace[] = [];

  let accepted = false;
  let acceptedRound: number | null = null;
  let winningDiagnosis: DiagnosisReport = baselineVerify;
  let winningSummary = '개선 패치 미채택 (원본 스냅샷 복원)';

  try {
    for (let round = 1; round <= maxRounds; round += 1) {
      let proposed;
      try {
        proposed = await proposer.propose({
          round,
          maxRounds,
          diagnosis: baselineScreen,
          currentTuning: baseTuning,
          currentGeneratedEvents: baseEventsSpec,
          taste,
          previousFailures,
          repoRoot,
        });
      } catch (err) {
        const msg = `Round ${round} proposal error: ${err instanceof Error ? err.message : String(err)}`;
        previousFailures.push(msg);
        rounds.push({
          round,
          rationale: '',
          gatesPassed: false,
          beforeScore: baselineVerify.fitness.totalScore,
          afterScore: baselineVerify.fitness.totalScore,
          accepted: false,
          failureReasons: [msg],
        });
        continue;
      }

      let candidateTuning: InvestorLifeTuningConfig;
      let candidateEventsSpec: DeclarativeLifeEvent[];
      try {
        candidateTuning = mergeTuningPatch(baseTuning, proposed.proposal.tuningPatch);
        candidateEventsSpec = mergeGeneratedEvents(baseEventsSpec, proposed.proposal.newEvents);
      } catch (err) {
        const msg = `Round ${round} schema merge error: ${err instanceof Error ? err.message : String(err)}`;
        previousFailures.push(msg);
        rounds.push({
          round,
          rationale: proposed.proposal.rationale,
          gatesPassed: false,
          beforeScore: baselineVerify.fitness.totalScore,
          afterScore: baselineVerify.fitness.totalScore,
          accepted: false,
          failureReasons: [msg],
        });
        continue;
      }

      // Write candidate declarative files for full gate verification
      writeJsonFile(paths.tuningPath, candidateTuning);
      writeJsonFile(paths.generatedEventsPath, candidateEventsSpec);

      // Fast in-process hard gates first (before slower shell checks)
      const fastGates = runHardGates({
        rawTuning: candidateTuning,
        rawGeneratedEvents: candidateEventsSpec,
        runShellChecks: false,
        repoRoot,
      });

      if (!fastGates.passed) {
        restoreSnapshot();
        previousFailures.push(...fastGates.failureReasons);
        rounds.push({
          round,
          rationale: proposed.proposal.rationale,
          gatesPassed: false,
          beforeScore: baselineVerify.fitness.totalScore,
          afterScore: baselineVerify.fitness.totalScore,
          accepted: false,
          failureReasons: fastGates.failureReasons,
        });
        continue;
      }

      const candidateCompiledEvents = compileDeclarativeEvents(candidateEventsSpec);
      const afterScreen = await evaluateSimulation({
        runs: screenRuns,
        offline: options.offline ?? false,
        liveTelemetryOverride: options.liveTelemetryOverride,
        tuningOverride: candidateTuning,
        generatedEventsOverride: candidateCompiledEvents,
      });

      if (
        !Number.isFinite(afterScreen.fitness.totalScore) ||
        afterScreen.fitness.totalScore <= baselineScreen.fitness.totalScore
      ) {
        restoreSnapshot();
        const axisDiff = formatAxisDeltas(baselineScreen, afterScreen);
        const reason = `Screening score did not improve (${baselineScreen.fitness.totalScore} -> ${afterScreen.fitness.totalScore}; ${axisDiff})`;
        previousFailures.push(reason);
        rounds.push({
          round,
          rationale: proposed.proposal.rationale,
          gatesPassed: true,
          beforeScore: baselineScreen.fitness.totalScore,
          afterScore: afterScreen.fitness.totalScore,
          accepted: false,
          failureReasons: [reason],
        });
        continue;
      }

      // Confirm improvement on full verifyRuns set
      const afterVerify =
        verifyRuns === screenRuns
          ? afterScreen
          : await evaluateSimulation({
              runs: verifyRuns,
              offline: options.offline ?? false,
              liveTelemetryOverride: options.liveTelemetryOverride,
              tuningOverride: candidateTuning,
              generatedEventsOverride: candidateCompiledEvents,
            });

      if (
        !Number.isFinite(afterVerify.fitness.totalScore) ||
        afterVerify.fitness.totalScore <= baselineVerify.fitness.totalScore
      ) {
        restoreSnapshot();
        const axisDiff = formatAxisDeltas(baselineVerify, afterVerify);
        const reason = `Verification (${verifyRuns} runs) score did not improve (${baselineVerify.fitness.totalScore} -> ${afterVerify.fitness.totalScore}; ${axisDiff})`;
        previousFailures.push(reason);
        rounds.push({
          round,
          rationale: proposed.proposal.rationale,
          gatesPassed: true,
          beforeScore: baselineVerify.fitness.totalScore,
          afterScore: afterVerify.fitness.totalScore,
          accepted: false,
          failureReasons: [reason],
        });
        continue;
      }

      // Run full shell checks (typecheck + lint + test) on disk candidate before keeping!
      if (runShellChecks) {
        const shellGate = runRepoShellHardGate(repoRoot);
        if (!shellGate.passed) {
          restoreSnapshot();
          previousFailures.push(...shellGate.details);
          rounds.push({
            round,
            rationale: proposed.proposal.rationale,
            gatesPassed: false,
            beforeScore: baselineVerify.fitness.totalScore,
            afterScore: afterVerify.fitness.totalScore,
            accepted: false,
            failureReasons: shellGate.details,
          });
          continue;
        }
      }

      // All hard gates passed AND After > Before -> Keep candidate patch!
      accepted = true;
      acceptedRound = round;
      winningDiagnosis = afterVerify;
      winningSummary = proposed.proposal.rationale;
      rounds.push({
        round,
        rationale: proposed.proposal.rationale,
        gatesPassed: true,
        beforeScore: baselineVerify.fitness.totalScore,
        afterScore: afterVerify.fitness.totalScore,
        accepted: true,
        failureReasons: [],
      });
      break;
    }

    if (!accepted) {
      restoreSnapshot();
    }
  } catch (err) {
    restoreSnapshot();
    throw err;
  }

  const updatedTaste = appendCycleHistory(taste, {
    timestamp: new Date().toISOString(),
    mode: 'apply',
    beforeScore: baselineVerify.fitness.totalScore,
    afterScore: winningDiagnosis.fitness.totalScore,
    accepted,
    summary: winningSummary,
    roundsUsed: rounds.length,
  });
  saveInvestorLifeTaste(updatedTaste, paths.tastePath);

  if (accepted && options.writeDiagnosisReport !== false) {
    writeDiagnosisReports(winningDiagnosis, repoRoot);
  }

  return {
    accepted,
    roundsUsed: rounds.length,
    beforeScore: baselineVerify.fitness.totalScore,
    afterScore: winningDiagnosis.fitness.totalScore,
    delta: roundDelta(winningDiagnosis.fitness.totalScore, baselineVerify.fitness.totalScore),
    acceptedRound,
    rounds,
    finalDiagnosis: winningDiagnosis,
  };
}

export interface VerifyCommandOptions {
  baselinePath?: string;
  runs?: number;
  offline?: boolean;
  runShellChecks?: boolean;
  repoRoot?: string;
  liveTelemetryOverride?: InvestorLifeTelemetrySummary | null;
}

export interface VerifyCommandResult {
  passed: boolean;
  gates: HardGateSuiteResult;
  baselineScore: number | null;
  baselineRuns: number | null;
  evaluatedRuns: number | null;
  currentScore: number | null;
  delta: number | null;
  report: DiagnosisReport | null;
}

export async function runVerifyCommand(
  options: VerifyCommandOptions = {},
): Promise<VerifyCommandResult> {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const decPaths = getDefaultDeclarativePaths(repoRoot);

  const baselinePath =
    options.baselinePath ??
    path.join(repoRoot, 'editorial', 'investor-life-reports', 'latest-diagnosis.json');
  let baselineScore: number | null = null;
  let baselineRuns: number | null = null;
  let baselineIsFile = false;
  try {
    baselineIsFile = fs.statSync(baselinePath).isFile();
  } catch {
    // Baseline file absent or inaccessible
  }
  if (baselineIsFile) {
    try {
      const parsedRaw: unknown = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      const parsed =
        parsedRaw && typeof parsedRaw === 'object' && !Array.isArray(parsedRaw)
          ? (parsedRaw as Partial<DiagnosisReport>)
          : null;
      if (
        typeof parsed?.fitness?.totalScore === 'number' &&
        Number.isFinite(parsed.fitness.totalScore) &&
        parsed.fitness.totalScore >= 0 &&
        parsed.fitness.totalScore <= 100
      ) {
        baselineScore = parsed.fitness.totalScore;
        baselineRuns =
          typeof parsed.runs === 'number' && Number.isFinite(parsed.runs) && parsed.runs > 0
            ? Math.floor(parsed.runs)
            : null;
      }
    } catch {
      baselineScore = null;
    }
  }

  let rawTuning: unknown;
  let rawEvents: unknown;
  try {
    rawTuning = readJsonFile(decPaths.tuningPath);
    rawEvents = readJsonFile(decPaths.generatedEventsPath);
  } catch (err) {
    const msg = `Failed to read declarative JSON: ${err instanceof Error ? err.message : String(err)}`;
    return {
      passed: false,
      gates: {
        passed: false,
        gates: [{ name: 'declarative_schema', passed: false, details: [msg] }],
        failureReasons: [msg],
      },
      baselineScore,
      baselineRuns,
      evaluatedRuns: null,
      currentScore: null,
      delta: null,
      report: null,
    };
  }

  const gates = runHardGates({
    rawTuning,
    rawGeneratedEvents: rawEvents,
    runShellChecks: options.runShellChecks ?? true,
    repoRoot,
  });

  const schemaGatePassed =
    gates.gates.find((g) => g.name === 'declarative_schema')?.passed ?? false;
  if (!schemaGatePassed) {
    return {
      passed: false,
      gates,
      baselineScore,
      baselineRuns,
      evaluatedRuns: null,
      currentScore: null,
      delta: null,
      report: null,
    };
  }

  const tuning = parseInvestorLifeTuning(rawTuning);
  const events = compileDeclarativeEvents(rawEvents);
  const evaluatedRuns =
    typeof options.runs === 'number' && Number.isFinite(options.runs) && options.runs > 0
      ? Math.floor(options.runs)
      : (baselineRuns ?? 5000);
  const report = await evaluateSimulation({
    runs: evaluatedRuns,
    offline: options.offline ?? false,
    liveTelemetryOverride: options.liveTelemetryOverride,
    tuningOverride: tuning,
    generatedEventsOverride: events,
  });

  const currentScore = report.fitness.totalScore;
  const delta = baselineScore !== null ? roundDelta(currentScore, baselineScore) : null;

  return {
    passed: gates.passed,
    gates,
    baselineScore,
    baselineRuns,
    evaluatedRuns,
    currentScore,
    delta,
    report,
  };
}

export interface FeedbackCommandOptions {
  decision: 'accept' | 'reject';
  axis: string;
  note: string;
  id?: string;
  tastePath?: string;
  today?: string;
}

export function runFeedbackCommand(options: FeedbackCommandOptions): OperatorFeedbackResult {
  const tastePath = options.tastePath ?? getDefaultTastePath();
  const taste = loadInvestorLifeTaste(tastePath);
  const result = recordOperatorFeedback(taste, {
    decision: options.decision,
    axis: options.axis,
    note: options.note,
    id: options.id,
    today: options.today,
  });
  saveInvestorLifeTaste(result.updatedTaste, tastePath);
  return result;
}
