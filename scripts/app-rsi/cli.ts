import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLocalDotEnv } from '../investor-life-improve/cli.js';
import { bytesToKb } from './collectors/bundle-audit.js';
import type { CollectQualityGatesOptions } from './collectors/quality-gates.js';
import {
  runFeedbackCommand,
  runProposeCommand,
  runRatchetCommand,
  runReportCommand,
  runVerifyCommand,
  type FeedbackCommandOptions,
  type ProposeCommandOptions,
  type RatchetCommandOptions,
  type ReportCommandOptions,
  type ReportCommandResult,
  type VerifyCommandOptions,
  type VerifyCommandResult,
} from './commands.js';
import {
  formatCiStepSummary,
  isValidEngineeringReport,
  runCycleCommand,
  type CycleCommandOptions,
  type CycleCommandResult,
} from './cycle.js';
import {
  APP_DOMAIN_IDS,
  AppDomainIdSchema,
  type AppDomainId,
} from './types.js';

export {
  formatCiStepSummary,
  isValidEngineeringReport,
  runCycleCommand,
  runFeedbackCommand,
  runProposeCommand,
  runRatchetCommand,
  runReportCommand,
  runVerifyCommand,
  type CycleCommandOptions,
  type CycleCommandResult,
  type FeedbackCommandOptions,
  type ProposeCommandOptions,
  type RatchetCommandOptions,
  type ReportCommandOptions,
  type ReportCommandResult,
  type VerifyCommandOptions,
  type VerifyCommandResult,
};

const VALUE_OPTIONS = new Set([
  'prod-url',
  'baseline',
  'domain',
  'axis',
  'note',
  'id',
  'decision',
  'summary',
  'summary-file',
]);

export function parseArgMap(argv: string[]): { flags: Set<string>; values: Map<string, string> } {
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

export function hasBoolFlag(
  flags: ReadonlySet<string>,
  values: ReadonlyMap<string, string>,
  name: string,
): boolean {
  if (typeof name !== 'string' || !name) return false;
  if (flags && typeof flags.has === 'function' && flags.has(name)) return true;
  const val = values && typeof values.get === 'function' ? values.get(name) : undefined;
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

function parseDomainArg(raw: string | undefined): AppDomainId | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  const parsed = AppDomainIdSchema.safeParse(trimmed);
  if (!parsed.success) {
    throw new Error(`Invalid --domain "${raw}". Allowed: ${APP_DOMAIN_IDS.join(', ')}`);
  }
  return parsed.data;
}

async function main(): Promise<void> {
  loadLocalDotEnv();
  const { flags, values } = parseArgMap(process.argv.slice(2));
  const bool = (name: string) => hasBoolFlag(flags, values, name);
  const offline = bool('offline');
  const prodUrl = values.get('prod-url') ?? (offline ? null : process.env.PROD_SITE_URL ?? null);
  const withE2e = bool('with-e2e') || bool('e2e');
  const skipLint = bool('skip-lint');
  const skipTypecheck = bool('skip-typecheck');
  const skipBuild = bool('skip-build');
  const skipTests = bool('skip-tests');
  const summaryFile = values.get('summary-file');

  const qualityOptions: Omit<CollectQualityGatesOptions, 'repoRoot'> = {
    skipLint,
    skipTypecheck,
    skipBuild,
    skipTests,
    runE2e: withE2e,
  };

  if (bool('report') || bool('diagnose')) {
    const { report, paths } = await runReportCommand({
      offline,
      prodUrl,
      qualityOptions,
      archiveSnapshot: bool('archive'),
      appendHistory: !bool('no-history'),
      summaryFile,
    });
    console.log(
      `[app-rsi] Score: ${report.score.totalScore}/100 (mode=${report.score.evaluationMode}, raw=${report.score.rawScore}/${report.score.rawMaxScore}, tests=${report.qualityGates.unitTests.totalTestsPassed} pass/${report.qualityGates.unitTests.totalTestsFailed} fail, bottlenecks=${report.topBottlenecks.length})`,
    );
    if (report.bundle.available) {
      const dataJsonPart =
        (report.bundle.clientDataJsonCount ?? 0) > 0
          ? `, dataJSON=${bytesToKb(report.bundle.totalClientDataJsonGzipBytes ?? 0)}KB`
          : '';
      console.log(
        `[app-rsi] Bundle gzip: clientJS=${bytesToKb(report.bundle.totalClientJsGzipBytes)}KB (maxChunk=${report.bundle.largestClientChunk ? bytesToKb(report.bundle.largestClientChunk.gzipBytes) : 0}KB), CSS=${bytesToKb(report.bundle.totalClientCssGzipBytes)}KB${dataJsonPart}, worker=${bytesToKb(report.bundle.totalWorkerGzipBytes)}KB`,
      );
    }
    if (report.topBottlenecks.length > 0) {
      console.log('[app-rsi] Top bottlenecks:');
      for (const b of report.topBottlenecks.slice(0, 5)) {
        console.log(`  ${b.rank}. [${b.severity}/${b.domain}] ${b.title} — ${b.metric}`);
      }
    }
    if (paths) {
      console.log(`[app-rsi] Written: ${paths.mdPath}`);
      console.log(`[app-rsi] Written: ${paths.jsonPath}`);
      console.log(`[app-rsi] History: ${paths.historyPath}`);
      if (paths.backlogPath) console.log(`[app-rsi] Backlog: ${paths.backlogPath}`);
    }
    return;
  }

  if (bool('propose')) {
    const targetDomain = parseDomainArg(values.get('domain'));
    const { result, paths } = await runProposeCommand({
      offline,
      fresh: bool('fresh'),
      targetDomain,
      qualityOptions,
    });
    console.log(
      `[app-rsi:propose] provider=${result.provider} domain=${result.proposal.targetDomain} goal="${result.proposal.cycleGoal}"`,
    );
    if (paths) {
      console.log(`[app-rsi:propose] Written: ${paths.mdPath}`);
      console.log(`[app-rsi:propose] Written: ${paths.jsonPath}`);
    }
    return;
  }

  if (bool('verify')) {
    const baselinePath = values.get('baseline');
    const cycleDomain = parseDomainArg(values.get('domain'));
    const res = await runVerifyCommand({
      baselinePath,
      offline,
      prodUrl,
      requireE2e: withE2e,
      includeInvestorLifeVerify: bool('with-investor-life'),
      includePipelineVerify: bool('with-pipeline'),
      qualityOptions,
      recordCycle: bool('record-cycle'),
      cycleDomain,
      cycleSummary: values.get('summary'),
      writeReportOnPass: bool('update-report'),
      writeReportAlways: bool('write-report'),
      appendHistory: !bool('no-history'),
      summaryFile,
    });
    const basePart =
      res.modeComparable && res.baselineScore !== null && res.delta !== null
        ? ` baseline=${res.baselineScore} delta=${res.delta >= 0 ? `+${res.delta}` : res.delta}`
        : res.baselineMode !== null
          ? ` baseline=${res.baselineScore}(${res.baselineMode}) coreLocal=${res.currentCoreLocalScore}(coreDelta=${res.coreLocalDelta !== null ? (res.coreLocalDelta >= 0 ? `+${res.coreLocalDelta}` : res.coreLocalDelta) : 'N/A'})`
          : '';
    console.log(
      `[app-rsi:verify] passed=${res.passed} current=${res.currentScore}/100${basePart} mode=${res.report.score.evaluationMode}`,
    );
    if (res.baselineMode !== null && !res.modeComparable) {
      console.warn(
        `[app-rsi:verify] Note: baseline mode (${res.baselineMode}) differs from current mode (${res.report.score.evaluationMode}); enforced cross-mode regression tolerance on coreLocalScore (${res.baselineCoreLocalScore ?? 'N/A'} -> ${res.currentCoreLocalScore}).`,
      );
    }
    for (const g of res.gates.gates) {
      const label = g.skipped ? 'SKIP' : g.passed ? 'PASS' : 'FAIL';
      console.log(`  gate ${g.name}: ${label}`);
      for (const d of g.details.slice(0, 4)) {
        console.log(`    - ${d}`);
      }
    }
    if (!res.passed) {
      process.exitCode = 1;
    }
    return;
  }

  if (bool('feedback')) {
    const decision = values.get('decision');
    const domain = parseDomainArg(values.get('domain'));
    const axis = values.get('axis');
    const note = values.get('note');
    const id = values.get('id');
    if (
      (decision !== 'accept' && decision !== 'reject') ||
      !domain ||
      !axis?.trim() ||
      !note?.trim()
    ) {
      console.error(
        `Usage: npm run rsi:app -- --feedback --decision=<accept|reject> --domain=<${APP_DOMAIN_IDS.join('|')}> --axis=<axis> --note="<note>" [--id=<id>]`,
      );
      process.exitCode = 1;
      return;
    }
    const res = runFeedbackCommand({ decision, domain, axis, note, id });
    console.log(`[app-rsi:feedback] action=${res.action} id=${res.entryId}`);
    return;
  }

  if (bool('ratchet')) {
    const res = runRatchetCommand({ apply: bool('apply') });
    if (!res.changed) {
      console.log('[app-rsi:ratchet] No tighter budget opportunities found.');
      return;
    }
    console.log(
      `[app-rsi:ratchet] ${res.applied ? 'Applied' : 'Proposed'} ${res.changes.length} tighter budget(s):`,
    );
    for (const c of res.changes) {
      console.log(`  - ${c.field}: ${c.before ?? 'uncapped'} -> ${c.after} (observed=${c.observed})`);
    }
    return;
  }

  if (bool('cycle')) {
    const targetDomain = parseDomainArg(values.get('domain'));
    const res = await runCycleCommand({
      baselinePath: values.get('baseline'),
      offline,
      prodUrl,
      targetDomain,
      autoRatchet: bool('auto-ratchet'),
      requireE2e: withE2e,
      includeInvestorLifeVerify: bool('with-investor-life'),
      includePipelineVerify: bool('with-pipeline'),
      qualityOptions,
      cycleSummary: values.get('summary'),
      appendHistory: !bool('no-history'),
      archiveSnapshot: bool('archive'),
      summaryFile,
    });
    console.log(
      `[app-rsi:cycle] passed=${res.passed} rolledBack=${res.rolledBack} score=${res.finalReport.score.totalScore}/100 coreLocal=${res.finalReport.score.coreLocalScore}/100 mode=${res.finalReport.score.evaluationMode} domain=${res.proposal.proposal.targetDomain}`,
    );
    if (res.ratchet) {
      console.log(
        `[app-rsi:cycle] auto-ratchet: ${res.ratchet.applied ? `applied ${res.ratchet.changes.length} change(s)` : res.ratchet.changed ? 'rolled back' : 'no tighter budgets'}`,
      );
    }
    for (const g of res.gates.gates) {
      const label = g.skipped ? 'SKIP' : g.passed ? 'PASS' : 'FAIL';
      console.log(`  gate ${g.name}: ${label}`);
      for (const d of g.details.slice(0, 4)) {
        console.log(`    - ${d}`);
      }
    }
    if (res.proposalPaths) {
      console.log(`[app-rsi:cycle] Proposal: ${res.proposalPaths.mdPath}`);
    }
    if (res.reportPaths) {
      console.log(`[app-rsi:cycle] Updated report: ${res.reportPaths.mdPath}`);
      console.log(`[app-rsi:cycle] Updated backlog: ${res.reportPaths.backlogPath}`);
    }
    if (!res.passed) {
      process.exitCode = 1;
    }
    return;
  }

  console.log(
    [
      'Usage: npm run rsi:app -- <command> [options]',
      '  --report [--offline] [--prod-url=https://roundfolio.net] [--with-e2e] [--archive] [--summary-file=<path>]',
      '  --diagnose [--offline] [--prod-url=https://roundfolio.net] [--with-e2e]',
      '  --propose [--offline] [--fresh] [--domain=<domain>]',
      '  --verify [--baseline=editorial/engineering-reports/latest-report.json] [--offline] [--with-e2e] [--with-investor-life] [--with-pipeline] [--record-cycle --domain=<domain> --summary="..."] [--update-report] [--summary-file=<path>]',
      '  --cycle [--offline] [--prod-url=https://roundfolio.net] [--domain=<domain>] [--auto-ratchet] [--with-e2e] [--with-investor-life] [--with-pipeline] [--archive] [--no-history] [--summary="..."] [--summary-file=<path>]',
      '  --feedback --decision=<accept|reject> --domain=<domain> --axis=<axis> --note="<note>" [--id=<id>]',
      '  --ratchet [--apply]',
    ].join('\n'),
  );
}

export function redactFatalCliMessage(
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
    console.error('[rsi:app] Fatal error:', redactFatalCliMessage(raw));
    process.exitCode = 1;
  });
}
