import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRootEnv } from '../../packages/pipeline/src/env.js';
import {
  runPipelineCompressTasteCommand,
  runPipelineDiagnoseCommand,
  runPipelineExtractEditsCommand,
  runPipelineFeedbackCommand,
  runPipelinePromoteCommand,
  runPipelineProposeCommand,
  runPipelineRatchetCommand,
  type PipelineDiagnoseCommandOptions,
  type PipelineExtractEditsCommandOptions,
  type PipelineProposeCommandOptions,
} from './commands.js';
import {
  isValidPipelineDiagnosisReport,
  runPipelineCycleCommand,
  runPipelineVerifyCommand,
  type PipelineCycleOptions,
  type PipelineCycleResult,
  type PipelineVerifyOptions,
  type PipelineVerifyResult,
} from './cycle.js';
import { loadEditLogsFromJsonFile, loadEditLogsFromRemoteD1 } from './edit-log-miner.js';

export {
  isValidPipelineDiagnosisReport,
  runPipelineCompressTasteCommand,
  runPipelineCycleCommand,
  runPipelineDiagnoseCommand,
  runPipelineExtractEditsCommand,
  runPipelineFeedbackCommand,
  runPipelinePromoteCommand,
  runPipelineProposeCommand,
  runPipelineRatchetCommand,
  runPipelineVerifyCommand,
  type PipelineCycleOptions,
  type PipelineCycleResult,
  type PipelineDiagnoseCommandOptions,
  type PipelineExtractEditsCommandOptions,
  type PipelineProposeCommandOptions,
  type PipelineVerifyOptions,
  type PipelineVerifyResult,
};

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
  'd1-name',
]);

export function parsePipelineRsiArgs(argv: readonly string[]): {
  flags: Set<string>;
  values: Map<string, string>;
} {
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
      if (VALUE_OPTIONS.has(key)) {
        if (
          typeof next === 'string' &&
          (key === 'note' || key === 'summary' || !next.startsWith('--'))
        ) {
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
  const trimmed = raw.trim();
  const parsed = trimmed ? Number(trimmed) : Number.NaN;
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
  const useRemoteD1 = bool('remote-d1');
  const d1DatabaseName = values.get('d1-name');

  const resolveExplicitLogs = () => {
    if (inputJsonPath) return loadEditLogsFromJsonFile(inputJsonPath);
    if (useRemoteD1) return loadEditLogsFromRemoteD1({ databaseName: d1DatabaseName });
    return null;
  };

  if (bool('diagnose')) {
    const loadedOverride = resolveExplicitLogs();
    const { report, paths } = await runPipelineDiagnoseCommand({
      sqlitePath,
      editLogsOverride: loadedOverride?.logs,
      editLogSourceOverride: loadedOverride?.source,
      runShellChecks,
      writeReport: !bool('no-write'),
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
    const loadedOverride = resolveExplicitLogs();
    const res = await runPipelineVerifyCommand({
      baselinePath: values.get('baseline'),
      sqlitePath,
      editLogsOverride: loadedOverride?.logs,
      editLogSourceOverride: loadedOverride?.source,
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
      remoteD1: useRemoteD1,
      d1DatabaseName,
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
    const sourceMode = inputJsonPath
      ? 'file'
      : useRemoteD1
        ? 'remote_d1'
        : bool('remote')
          ? 'remote'
          : 'local';
    const { mining, applied, paths } = await runPipelineExtractEditsCommand({
      sourceMode,
      sqlitePath,
      inputJsonPath,
      siteUrl: values.get('site-url'),
      d1DatabaseName,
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
    if ((decision !== 'accept' && decision !== 'reject') || !axis?.trim() || !note?.trim()) {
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
      '  --diagnose [--db=<sqlite>] [--input=<json>] [--remote-d1] [--d1-name=<name>] [--with-tests] [--no-write] [--no-history]',
      '  --propose [--offline] [--fresh] [--db=<sqlite>]',
      '  --verify [--baseline=<path>] [--db=<sqlite>] [--input=<json>] [--remote-d1] [--d1-name=<name>] [--with-tests] [--record-cycle] [--update-report] [--summary="..."]',
      '  --cycle [--offline] [--db=<sqlite>] [--input=<json>] [--remote|--remote-d1] [--d1-name=<name>] [--extract-edits] [--promote] [--compress-taste] [--max-choices=14] [--with-tests] [--summary="..."]',
      '  --extract-edits [--local|--remote|--remote-d1|--input=<json>] [--db=<sqlite>] [--d1-name=<name>] [--apply] [--promote] [--include-processed]',
      '  --promote (--id=<hyp-id> | --all-ready)',
      '  --compress-taste [--apply] [--max-choices=14]',
      '  --feedback --decision=<accept|reject> --axis=<axis> --note="<note>" [--id=<id>]',
      '  --ratchet [--apply]',
    ].join('\n'),
  );
}

export function redactPipelineFatalCliMessage(
  raw: string,
  env: Record<string, string | undefined> = process.env,
): string {
  const safeRaw = typeof raw === 'string' ? raw : String(raw ?? '');
  const safeEnv = env && typeof env === 'object' ? env : {};
  let out = safeRaw
    .replace(/(key=)[^&\s"'`]+/gi, '$1***')
    .replace(/(x-goog-api-key\s*:\s*)[^\s"',;]+/gi, '$1***')
    .replace(/(Authorization:\s*Bearer\s+)[^\s"'`]+/gi, '$1***')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1***');
  for (const envName of [
    'GEMINI_API_KEY',
    'CLOUDFLARE_API_TOKEN',
    'CLOUDFLARE_WORKERS_AI_TOKEN',
    'INGEST_API_TOKEN',
    'API_SECRET_TOKEN',
    'EDITOR_PASSCODE',
    'DART_API_KEY',
    'OPENDART_API_KEY',
    'FINNHUB_API_KEY',
  ]) {
    const rawSecret = safeEnv[envName];
    const secret = typeof rawSecret === 'string' ? rawSecret.trim() : '';
    if (secret && secret.length >= 6) {
      out = out.split(secret).join('***');
      try {
        const encoded = encodeURIComponent(secret);
        if (encoded !== secret) out = out.split(encoded).join('***');
      } catch {
        // Ignore lone-surrogate URIError while keeping raw secret redacted
      }
    }
  }
  return out;
}

if (isDirectExecution(import.meta.url)) {
  main().catch((err) => {
    const raw = err instanceof Error ? (err.stack ?? err.message) : String(err);
    console.error('[rsi:pipeline] Fatal error:', redactPipelineFatalCliMessage(raw));
    process.exitCode = 1;
  });
}
