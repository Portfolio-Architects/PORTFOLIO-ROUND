import fs from 'node:fs';
import path from 'node:path';
import {
  computeRatchetedBudgets,
  getDefaultBudgetsPath,
  loadEngineeringBudgets,
  resolveRepoRoot,
  saveEngineeringBudgets,
  writeFileAtomicUtf8,
  type BudgetRatchetResult,
} from './budgets.js';
import type { CollectProdProbeOptions } from './collectors/prod-probe.js';
import type { CollectQualityGatesOptions } from './collectors/quality-gates.js';
import {
  appendSummaryFile,
  formatCiStepSummary,
  isValidEngineeringReport,
  resolveReportCoreLocalScore,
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
import type {
  AppDomainId,
  AppHardGateSuiteResult,
  EngineeringReport,
  EngineeringScoreBreakdown,
} from './types.js';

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

function roundDelta(after: number, before: number): number | null {
  const diff = after - before;
  if (!Number.isFinite(diff)) return null;
  const rounded = Number(diff.toFixed(2));
  return rounded === 0 ? 0 : rounded;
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
    modeComparable && baselineScore !== null ? roundDelta(currentScore, baselineScore) : null;
  const baselineCoreLocalScore = resolveReportCoreLocalScore(baselineReport);
  const currentCoreLocalScore = report.score.coreLocalScore;
  const coreLocalDelta =
    baselineCoreLocalScore !== null
      ? roundDelta(currentCoreLocalScore, baselineCoreLocalScore)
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
    const tastePath = getDefaultAppTastePath(repoRoot);
    const taste = loadAppRsiTaste(tastePath);
    const budgetsExisted = fs.existsSync(budgetsPath);
    const budgetsBackup = budgetsExisted ? fs.readFileSync(budgetsPath, 'utf-8') : null;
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
    try {
      saveEngineeringBudgets(ratchet.nextBudgets, budgetsPath);
      saveAppRsiTaste(updatedTaste, tastePath);
      applied = true;
    } catch (err) {
      if (budgetsExisted && budgetsBackup !== null) {
        writeFileAtomicUtf8(budgetsPath, budgetsBackup);
      } else if (!budgetsExisted && fs.existsSync(budgetsPath)) {
        fs.rmSync(budgetsPath, { force: true });
      }
      throw err;
    }
  }

  return { ...ratchet, applied };
}
