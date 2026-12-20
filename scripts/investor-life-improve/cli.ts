import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INVESTOR_LIFE_ENDINGS } from '../../apps/web/src/lib/investor-life/endings.js';
import { redactSecrets } from '../../packages/pipeline/src/filter/url-safety.js';
import {
  getDefaultDeclarativePaths,
  runApplyLoop,
  runDiagnoseCommand,
  runFeedbackCommand,
  runVerifyCommand,
  type ApplyLoopOptions,
  type ApplyLoopResult,
  type ApplyRoundTrace,
  type DeclarativePaths,
  type DiagnoseCommandOptions,
  type FeedbackCommandOptions,
  type VerifyCommandOptions,
  type VerifyCommandResult,
} from './commands.js';
import { resolveRepoRoot } from './taste.js';

export {
  getDefaultDeclarativePaths,
  runApplyLoop,
  runDiagnoseCommand,
  runFeedbackCommand,
  runVerifyCommand,
  type ApplyLoopOptions,
  type ApplyLoopResult,
  type ApplyRoundTrace,
  type DeclarativePaths,
  type DiagnoseCommandOptions,
  type FeedbackCommandOptions,
  type VerifyCommandOptions,
  type VerifyCommandResult,
};

const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const FORBIDDEN_ENV_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function loadLocalDotEnv(repoRoot = resolveRepoRoot()): void {
  if (typeof repoRoot !== 'string' || !repoRoot || repoRoot.includes('\0')) return;
  for (const filename of ['.env.local', '.env']) {
    const envPath = path.join(repoRoot, filename);
    try {
      if (!fs.statSync(envPath).isFile()) continue;
    } catch {
      continue;
    }
    const content = fs.readFileSync(envPath, 'utf-8').replace(/^\uFEFF/, '');
    for (const rawLine of content.split(/\r\n?|\n/)) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const line = trimmed.replace(/^export\s+/, '');
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      if (!ENV_KEY_PATTERN.test(key) || FORBIDDEN_ENV_KEYS.has(key)) continue;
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

function parseArgMap(argv: string[]): { flags: Set<string>; values: Map<string, string> } {
  const flags = new Set<string>();
  const values = new Map<string, string>();
  if (!Array.isArray(argv)) return { flags, values };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (typeof arg !== 'string' || !arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    if (eq > 0) {
      values.set(arg.slice(2, eq), arg.slice(eq + 1));
    } else {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (typeof next === 'string' && !next.startsWith('--')) {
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
  const offlineVal = values.get('offline')?.trim().toLowerCase();
  const offline = flags.has('offline') || offlineVal === 'true' || offlineVal === '1';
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
    const axis = values.get('axis')?.trim();
    const note = values.get('note')?.trim();
    const id = values.get('id')?.trim() || undefined;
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

export function redactInvestorLifeFatalMessage(
  raw: string,
  env: Record<string, string | undefined> = process.env,
): string {
  const safeRaw = typeof raw === 'string' ? raw : String(raw ?? '');
  const safeEnv = env && typeof env === 'object' ? env : {};
  return redactSecrets(safeRaw, [
    safeEnv.GEMINI_API_KEY,
    safeEnv.CLOUDFLARE_WORKERS_AI_TOKEN,
    safeEnv.CLOUDFLARE_API_TOKEN,
    safeEnv.INGEST_API_TOKEN,
    safeEnv.API_SECRET_TOKEN,
  ]);
}

if (isDirectExecution(import.meta.url)) {
  main().catch((err) => {
    const rawMsg = err instanceof Error ? err.stack ?? err.message : String(err);
    console.error('[improve:investor-life] Fatal error:', redactInvestorLifeFatalMessage(rawMsg));
    process.exitCode = 1;
  });
}
