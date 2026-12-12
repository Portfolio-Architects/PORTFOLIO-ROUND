import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLocalDotEnv } from '../investor-life-improve/cli.js';
import {
  computeRatchetedBudgets,
  getDefaultBudgetsPath,
  loadEngineeringBudgets,
  resolveRepoRoot,
  saveEngineeringBudgets,
  type BudgetRatchetResult,
} from './budgets.js';
import { bytesToKb } from './collectors/bundle-audit.js';
import type { CollectProdProbeOptions } from './collectors/prod-probe.js';
import type { CollectQualityGatesOptions } from './collectors/quality-gates.js';
import {
  appendSummaryFile,
  formatCiStepSummary,
  isValidEngineeringReport,
  resolveReportCoreLocalScore,
  runCycleCommand,
  type CycleCommandOptions,
  type CycleCommandResult,
} from './cycle.js';
import {
  evaluateAppEngineering,
  getEngineeringReportsDir,
  writeEngineeringReports,
} from './evaluator.js';
import { runAppHardGates } from './hard-gates.js';
import {
  DeterministicAppProposer,
  GeminiWithWorkersAiAppProposer,
  writeAppProposalFiles,
  type AppProposalProposer,
  type ProposeAppImprovementResult,
} from './proposer.js';
import {
  appendAppCycleHistory,
  getDefaultAppTastePath,
  loadAppRsiTaste,
  recordAppFeedback,
  saveAppRsiTaste,
  type AppFeedbackResult,
} from './taste.js';
import {
  APP_DOMAIN_IDS,
  AppDomainIdSchema,
  type AppDomainId,
  type AppHardGateSuiteResult,
  type EngineeringReport,
  type EngineeringScoreBreakdown,
} from './types.js';

export {
  formatCiStepSummary,
  isValidEngineeringReport,
  runCycleCommand,
  type CycleCommandOptions,
  type CycleCommandResult,
};

export interface ReportCommandOptions {
  repoRoot?: string;
  offline?: boolean;
  prodUrl?: string | null;
  qualityOptions?: Omit<CollectQualityGatesOptions, 'repoRoot'>;
  prodOptions?: CollectProdProbeOptions;
  writeReport?: boolean;
  appendHistory?: boolean;
  archiveSnapshot?: boolean;
  summaryFile?: string;
}

export interface ReportCommandResult {
  report: EngineeringReport;
  paths?: {
    jsonPath: string;
    mdPath: string;
    historyPath: string;
    backlogPath?: string;
    archivePath?: string;
  };
}

export async function runReportCommand(
  options: ReportCommandOptions = {},
): Promise<ReportCommandResult> {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const report = await evaluateAppEngineering({
    repoRoot,
    qualityOptions: options.qualityOptions,
    prodOptions: options.prodOptions ?? {
      offline: options.offline ?? false,
      baseUrl: options.prodUrl,
    },
  });

  let paths: ReportCommandResult['paths'];
  if (options.writeReport !== false) {
    paths = writeEngineeringReports(report, {
      repoRoot,
      appendHistory: options.appendHistory ?? true,
      writeBacklog: true,
      archiveSnapshot: options.archiveSnapshot ?? false,
    });
  }

  appendSummaryFile(options.summaryFile, formatCiStepSummary(report));
  return { report, paths };
}

export interface ProposeCommandOptions {
  repoRoot?: string;
  offline?: boolean;
  fresh?: boolean;
  targetDomain?: AppDomainId;
  proposer?: AppProposalProposer;
  writeProposal?: boolean;
  qualityOptions?: Omit<CollectQualityGatesOptions, 'repoRoot'>;
}

export async function runProposeCommand(options: ProposeCommandOptions = {}): Promise<{
  result: ProposeAppImprovementResult;
  report: EngineeringReport;
  paths?: { jsonPath: string; mdPath: string };
}> {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const latestReportPath = path.join(getEngineeringReportsDir(repoRoot), 'latest-report.json');
  let report: EngineeringReport | null = null;

  if (!options.fresh && fs.existsSync(latestReportPath)) {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(latestReportPath, 'utf-8'));
      report = isValidEngineeringReport(parsed) ? parsed : null;
    } catch {
      report = null;
    }
  }
  if (!report) {
    report = await evaluateAppEngineering({
      repoRoot,
      qualityOptions: options.qualityOptions,
      prodOptions: { offline: options.offline ?? true },
    });
  }

  const taste = loadAppRsiTaste(getDefaultAppTastePath(repoRoot));
  const proposer =
    options.proposer ??
    (options.offline ? new DeterministicAppProposer() : new GeminiWithWorkersAiAppProposer());

  const result = await proposer.propose({
    report,
    taste,
    targetDomain: options.targetDomain,
    repoRoot,
  });

  if (options.writeProposal !== false) {
    const paths = writeAppProposalFiles(result, repoRoot);
    return { result, report, paths };
  }
  return { result, report };
}

export interface VerifyCommandOptions {
  repoRoot?: string;
  baselinePath?: string;
  offline?: boolean;
  prodUrl?: string | null;
  requireE2e?: boolean;
  includeInvestorLifeVerify?: boolean;
  investorLifeRuns?: number;
  includePipelineVerify?: boolean;
  qualityOptions?: Omit<CollectQualityGatesOptions, 'repoRoot'>;
  prodOptions?: CollectProdProbeOptions;
  recordCycle?: boolean;
  cycleDomain?: AppDomainId;
  cycleSummary?: string;
  writeReportOnPass?: boolean;
  writeReportAlways?: boolean;
  appendHistory?: boolean;
  summaryFile?: string;
}

export interface VerifyCommandResult {
  passed: boolean;
  gates: AppHardGateSuiteResult;
  baselineScore: number | null;
  baselineMode: EngineeringScoreBreakdown['evaluationMode'] | null;
  modeComparable: boolean;
  currentScore: number;
  delta: number | null;
  baselineCoreLocalScore: number | null;
  currentCoreLocalScore: number;
  coreLocalDelta: number | null;
  report: EngineeringReport;
  cycleRecorded: boolean;
}

export async function runVerifyCommand(
  options: VerifyCommandOptions = {},
): Promise<VerifyCommandResult> {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const baselinePath =
    options.baselinePath ?? path.join(getEngineeringReportsDir(repoRoot), 'latest-report.json');

  let baselineReport: EngineeringReport | null = null;
  if (fs.existsSync(baselinePath)) {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      if (isValidEngineeringReport(parsed)) {
        baselineReport = parsed;
      }
    } catch {
      baselineReport = null;
    }
  }

  const report = await evaluateAppEngineering({
    repoRoot,
    qualityOptions: {
      ...options.qualityOptions,
      runE2e: options.requireE2e ?? options.qualityOptions?.runE2e ?? false,
    },
    prodOptions: options.prodOptions ?? {
      offline: options.offline ?? false,
      baseUrl: options.prodUrl,
    },
  });

  const gates = await runAppHardGates({
    report,
    baselineReport,
    requireE2e: options.requireE2e,
    includeInvestorLifeVerify: options.includeInvestorLifeVerify,
    investorLifeRuns: options.investorLifeRuns,
    includePipelineVerify: options.includePipelineVerify,
    offline: options.offline,
    repoRoot,
  });

  const baselineScore = baselineReport?.score.totalScore ?? null;
  const baselineMode = baselineReport?.score.evaluationMode ?? null;
  const modeComparable =
    baselineMode !== null && baselineMode === report.score.evaluationMode;
  const currentScore = report.score.totalScore;
  const delta =
    modeComparable && baselineScore !== null
      ? Number((currentScore - baselineScore).toFixed(2))
      : null;
  const baselineCoreLocalScore = resolveReportCoreLocalScore(baselineReport);
  const currentCoreLocalScore = report.score.coreLocalScore;
  const coreLocalDelta =
    baselineCoreLocalScore !== null
      ? Number((currentCoreLocalScore - baselineCoreLocalScore).toFixed(2))
      : null;

  let cycleRecorded = false;
  if (options.recordCycle) {
    const tastePath = getDefaultAppTastePath(repoRoot);
    const taste = loadAppRsiTaste(tastePath);
    const cycleBeforeScore = modeComparable && baselineScore !== null
      ? baselineScore
      : (baselineCoreLocalScore ?? currentCoreLocalScore);
    const cycleAfterScore = modeComparable ? currentScore : currentCoreLocalScore;
    const updated = appendAppCycleHistory(taste, {
      timestamp: report.generatedAt,
      mode: 'verify',
      domain: options.cycleDomain ?? report.topBottlenecks[0]?.domain ?? 'app_wide',
      beforeScore: cycleBeforeScore,
      afterScore: cycleAfterScore,
      accepted: gates.passed,
      summary:
        options.cycleSummary?.trim() ||
        (gates.passed
          ? `앱 단위 RSI 검증 통과 (${cycleBeforeScore} -> ${cycleAfterScore})`
          : `앱 단위 RSI 검증 실패: ${gates.failureReasons.slice(0, 2).join('; ')}`),
      commitSha: report.git.commitSha ?? undefined,
      gatesPassed: gates.passed,
    });
    saveAppRsiTaste(updated, tastePath);
    report.staticAudit.subDomainRsi.appRsi = {
      tastePresent: true,
      updatedAt: updated.updatedAt,
      confirmedRuleCount: updated.confirmedEngineeringRules.length,
      activeHypothesisCount: updated.activeHypotheses.length,
      rejectedExperimentCount: updated.rejectedExperiments.length,
      cycleCount: updated.cycleHistory.length,
    };
    cycleRecorded = true;
  }

  if (options.writeReportAlways || (gates.passed && options.writeReportOnPass)) {
    writeEngineeringReports(report, {
      repoRoot,
      appendHistory: options.appendHistory ?? true,
      writeBacklog: true,
    });
  }

  appendSummaryFile(options.summaryFile, formatCiStepSummary(report, gates));

  return {
    passed: gates.passed,
    gates,
    baselineScore,
    baselineMode,
    modeComparable,
    currentScore,
    delta,
    baselineCoreLocalScore,
    currentCoreLocalScore,
    coreLocalDelta,
    report,
    cycleRecorded,
  };
}

export interface FeedbackCommandOptions {
  decision: 'accept' | 'reject';
  domain: AppDomainId;
  axis: string;
  note: string;
  id?: string;
  tastePath?: string;
  today?: string;
}

export function runFeedbackCommand(options: FeedbackCommandOptions): AppFeedbackResult {
  const tastePath = options.tastePath ?? getDefaultAppTastePath();
  const taste = loadAppRsiTaste(tastePath);
  const res = recordAppFeedback(taste, {
    decision: options.decision,
    domain: options.domain,
    axis: options.axis,
    note: options.note,
    id: options.id,
    today: options.today,
  });
  saveAppRsiTaste(res.updatedTaste, tastePath);
  return res;
}

export interface RatchetCommandOptions {
  repoRoot?: string;
  apply?: boolean;
  reportOverride?: EngineeringReport;
  today?: string;
}

export function runRatchetCommand(options: RatchetCommandOptions = {}): BudgetRatchetResult & {
  applied: boolean;
} {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const budgetsPath = getDefaultBudgetsPath(repoRoot);
  const currentBudgets = loadEngineeringBudgets(budgetsPath);

  let report = options.reportOverride ?? null;
  if (!report) {
    const latestPath = path.join(getEngineeringReportsDir(repoRoot), 'latest-report.json');
    if (!fs.existsSync(latestPath)) {
      throw new Error(
        `No engineering report found at ${latestPath}. Run "npm run report:engineering" first.`,
      );
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(fs.readFileSync(latestPath, 'utf-8'));
    } catch (err) {
      throw new Error(
        `Corrupted engineering report JSON at ${latestPath}: ${err instanceof Error ? err.message : String(err)}`,
        { cause: err },
      );
    }
    if (!isValidEngineeringReport(parsed)) {
      throw new Error(
        `Invalid engineering report schema at ${latestPath}. Run "npm run report:engineering" to regenerate.`,
      );
    }
    report = parsed;
  }

  const ratchet = computeRatchetedBudgets(currentBudgets, report, options.today);
  let applied = false;

  if (options.apply && ratchet.changed) {
    saveEngineeringBudgets(ratchet.nextBudgets, budgetsPath);
    const tastePath = getDefaultAppTastePath(repoRoot);
    const taste = loadAppRsiTaste(tastePath);
    const updatedTaste = appendAppCycleHistory(taste, {
      timestamp: new Date().toISOString(),
      mode: 'ratchet',
      domain: 'app_wide',
      beforeScore: report.score.totalScore,
      afterScore: report.score.totalScore,
      accepted: true,
      summary: `예산 기준선 자동 강화 (${ratchet.changes.map((c) => `${c.field}: ${c.before ?? 'uncapped'}->${c.after}`).join(', ')})`,
      commitSha: report.git.commitSha ?? undefined,
      gatesPassed: true,
    });
    saveAppRsiTaste(updatedTaste, tastePath);
    applied = true;
  }

  return { ...ratchet, applied };
}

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

export function hasBoolFlag(
  flags: ReadonlySet<string>,
  values: ReadonlyMap<string, string>,
  name: string,
): boolean {
  if (flags.has(name)) return true;
  const val = values.get(name);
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
  if (!raw) return undefined;
  const parsed = AppDomainIdSchema.safeParse(raw);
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
    if ((decision !== 'accept' && decision !== 'reject') || !domain || !axis || !note) {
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

if (isDirectExecution(import.meta.url)) {
  main().catch((err) => {
    console.error('[rsi:app] Fatal error:', err);
    process.exitCode = 1;
  });
}
