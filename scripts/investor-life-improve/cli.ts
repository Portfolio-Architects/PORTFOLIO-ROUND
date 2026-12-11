import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INVESTOR_LIFE_ENDINGS } from '../../apps/web/src/lib/investor-life/endings.js';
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
  type OperatorFeedbackResult,
} from './taste.js';

const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function loadLocalDotEnv(repoRoot = resolveRepoRoot()): void {
  for (const filename of ['.env.local', '.env']) {
    const envPath = path.join(repoRoot, filename);
    if (!fs.existsSync(envPath)) continue;
    const content = fs.readFileSync(envPath, 'utf-8').replace(/^\uFEFF/, '');
    for (const rawLine of content.split(/\r?\n/)) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const line = trimmed.replace(/^export\s+/, '');
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      if (!ENV_KEY_PATTERN.test(key)) continue;
      if (process.env[key] !== undefined && process.env[key] !== '') continue;
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
        (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
      ) {
        val = val.slice(1, -1);
      } else {
        const commentIdx = val.search(/\s+#/);
        if (commentIdx >= 0) val = val.slice(0, commentIdx).trimEnd();
      }
      if (val !== '' || process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}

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

function formatAxisDeltas(before: DiagnosisReport, after: DiagnosisReport): string {
  const fmt = (a: number, b: number) => {
    const d = Number((b - a).toFixed(2));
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
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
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

  const maxRounds = Math.max(1, Math.min(5, options.rounds ?? 3));
  const screenRuns = options.runs ?? 2000;
  const verifyRuns = options.verifyRuns ?? (options.runs !== undefined ? options.runs : 5000);
  const runShellChecks = options.runShellChecks ?? true;
  const proposer = options.proposer ?? new GeminiWithWorkersAiPatchProposer();

  const snapshotTuningRaw = fs.readFileSync(paths.tuningPath, 'utf-8');
  const snapshotEventsRaw = fs.readFileSync(paths.generatedEventsPath, 'utf-8');

  const restoreSnapshot = () => {
    fs.writeFileSync(paths.tuningPath, snapshotTuningRaw, 'utf-8');
    fs.writeFileSync(paths.generatedEventsPath, snapshotEventsRaw, 'utf-8');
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

      if (afterScreen.fitness.totalScore <= baselineScreen.fitness.totalScore) {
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

      if (afterVerify.fitness.totalScore <= baselineVerify.fitness.totalScore) {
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
    delta: Number((winningDiagnosis.fitness.totalScore - baselineVerify.fitness.totalScore).toFixed(2)),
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
  if (fs.existsSync(baselinePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(baselinePath, 'utf-8')) as DiagnosisReport;
      if (typeof parsed?.fitness?.totalScore === 'number') {
        baselineScore = parsed.fitness.totalScore;
        baselineRuns = typeof parsed.runs === 'number' ? parsed.runs : null;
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
  const evaluatedRuns = options.runs ?? baselineRuns ?? 5000;
  const report = await evaluateSimulation({
    runs: evaluatedRuns,
    offline: options.offline ?? false,
    liveTelemetryOverride: options.liveTelemetryOverride,
    tuningOverride: tuning,
    generatedEventsOverride: events,
  });

  const currentScore = report.fitness.totalScore;
  const delta = baselineScore !== null ? Number((currentScore - baselineScore).toFixed(2)) : null;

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

function parseArgMap(argv: string[]): { flags: Set<string>; values: Map<string, string> } {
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
      if (next && !next.startsWith('--')) {
        values.set(key, next);
        i += 1;
      } else {
        flags.add(key);
      }
    }
  }
  return { flags, values };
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

async function main(): Promise<void> {
  loadLocalDotEnv();
  const { flags, values } = parseArgMap(process.argv.slice(2));
  const offline = flags.has('offline') || values.get('offline') === 'true';
  const rawRuns = values.get('runs') ? Number(values.get('runs')) : undefined;
  const runsArg =
    rawRuns !== undefined && Number.isFinite(rawRuns) && rawRuns > 0 ? Math.floor(rawRuns) : undefined;

  if (flags.has('diagnose') || values.has('diagnose')) {
    const { report, paths } = await runDiagnoseCommand({
      runs: runsArg ?? 5000,
      offline,
    });
    console.log(
      `[diagnose] Fitness Score: ${report.fitness.totalScore}/100 (runs=${report.runs}, mode=${report.liveTelemetryMode}, skewed=${report.metrics.skewedEventCount}, deadChoices=${report.metrics.deadChoiceEventCount}, condAlerts=${report.metrics.conditionalChoiceAlertCount}, jsd=${report.metrics.avgChoicePersonaJsd}, lowJsd=${report.metrics.lowJsdEventCount}, metaErr=${report.metrics.outcomeConsistencyErrorCount}/${report.metrics.ledgerConsistencyErrorCount}/${report.metrics.storyImmersionErrorCount}, zeroExposure=${report.metrics.zeroExposureEventCount}, reachedEndings=${report.metrics.reachedEndingsCount}/${INVESTOR_LIFE_ENDINGS.length})`,
    );
    if (paths) {
      console.log(`[diagnose] Written: ${paths.mdPath}`);
      console.log(`[diagnose] Written: ${paths.jsonPath}`);
    }
    return;
  }

  if (flags.has('apply') || values.has('apply')) {
    const rawRounds = values.get('rounds') ? Number(values.get('rounds')) : 3;
    const rounds = Number.isFinite(rawRounds) && rawRounds > 0 ? Math.floor(rawRounds) : 3;
    const skipShell = flags.has('skip-shell-gates');
    const res = await runApplyLoop({
      rounds,
      runs: runsArg ?? 2000,
      verifyRuns: runsArg ?? 5000,
      offline,
      runShellChecks: !skipShell,
    });
    console.log(
      `[apply] accepted=${res.accepted} rounds=${res.roundsUsed} before=${res.beforeScore} after=${res.afterScore} delta=${res.delta >= 0 ? `+${res.delta}` : res.delta}`,
    );
    for (const r of res.rounds) {
      console.log(
        `  round ${r.round}: gates=${r.gatesPassed} score=${r.beforeScore}->${r.afterScore} accepted=${r.accepted}${r.failureReasons.length > 0 ? ` reasons=${r.failureReasons.join(' | ')}` : ''}`,
      );
    }
    return;
  }

  if (flags.has('verify') || values.has('verify')) {
    const baselinePath = values.get('baseline');
    const skipShell = flags.has('skip-shell-gates');
    const res = await runVerifyCommand({
      baselinePath,
      runs: runsArg,
      offline,
      runShellChecks: !skipShell,
    });
    const scorePart = res.currentScore !== null ? `current=${res.currentScore}` : 'current=N/A';
    const basePart =
      res.baselineScore !== null && res.delta !== null
        ? ` baseline=${res.baselineScore} delta=${res.delta >= 0 ? `+${res.delta}` : res.delta}`
        : '';
    console.log(`[verify] passed=${res.passed} ${scorePart}${basePart}`);
    if (
      res.baselineRuns !== null &&
      res.evaluatedRuns !== null &&
      res.baselineRuns !== res.evaluatedRuns
    ) {
      console.warn(
        `[verify] Warning: evaluated ${res.evaluatedRuns} runs vs baseline ${res.baselineRuns} runs; omit --runs for apples-to-apples delta.`,
      );
    }
    for (const g of res.gates.gates) {
      console.log(`  gate ${g.name}: ${g.passed ? 'PASS' : 'FAIL'}`);
      for (const d of g.details.slice(0, 5)) {
        console.log(`    - ${d}`);
      }
    }
    if (!res.passed) {
      process.exitCode = 1;
    }
    return;
  }

  if (flags.has('feedback') || values.has('feedback')) {
    const decision = values.get('decision');
    const axis = values.get('axis');
    const note = values.get('note');
    const id = values.get('id');
    if ((decision !== 'accept' && decision !== 'reject') || !axis || !note) {
      console.error(
        'Usage: npm run improve:investor-life -- --feedback --decision=<accept|reject> --axis=<axis> --note="<note>" [--id=<id>]',
      );
      process.exitCode = 1;
      return;
    }
    const res = runFeedbackCommand({ decision, axis, note, id });
    console.log(`[feedback] action=${res.action} id=${res.entryId}`);
    return;
  }

  console.log(
    [
      'Usage: npm run improve:investor-life -- <command> [options]',
      '  --diagnose [--runs=5000] [--offline]',
      '  --apply [--rounds=3] [--runs=2000] [--offline]',
      '  --verify [--baseline=editorial/investor-life-reports/latest-diagnosis.json] [--offline]',
      '  --feedback --decision=<accept|reject> --axis=<axis> --note="<note>" [--id=<id>]',
    ].join('\n'),
  );
}

if (isDirectExecution(import.meta.url)) {
  main().catch((err) => {
    console.error('[improve:investor-life] Fatal error:', err);
    process.exitCode = 1;
  });
}
