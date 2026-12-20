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
import { bytesToKb } from './collectors/bundle-audit.js';
import type { CollectProdProbeOptions } from './collectors/prod-probe.js';
import type { CollectQualityGatesOptions } from './collectors/quality-gates.js';
import {
  evaluateAppEngineering,
  getEngineeringReportsDir,
  resolveReportCoreLocalScore,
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
import { escapeMdCell } from './reporter.js';
import {
  appendAppCycleHistory,
  createEmptyAppTaste,
  getDefaultAppTastePath,
  loadAppRsiTaste,
  saveAppRsiTaste,
} from './taste.js';
import {
  EngineeringBudgetsSchema,
  type AppDomainId,
  type AppHardGateSuiteResult,
  type EngineeringReport,
} from './types.js';

const VALID_EVALUATION_MODES = new Set([
  'full',
  'local_with_e2e',
  'local_offline',
  'live_no_e2e',
]);

function sliceUtf16Safe(input: string, maxChars: number): string {
  if (typeof input !== 'string') return '';
  if (!Number.isFinite(maxChars) || maxChars <= 0) return '';
  const limit = Math.floor(maxChars);
  if (input.length <= limit) return input;
  const lastCode = input.charCodeAt(limit - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    return input.slice(0, limit - 1);
  }
  return input.slice(0, limit);
}

function roundDeltaZero(after: number, before: number): number {
  const diff = after - before;
  if (!Number.isFinite(diff)) return 0;
  const rounded = Number(diff.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

export function isValidEngineeringReport(value: unknown): value is EngineeringReport {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const r = value as Partial<EngineeringReport>;
  if (
    typeof r.score?.totalScore !== 'number' ||
    !Number.isFinite(r.score.totalScore) ||
    typeof r.score.evaluationMode !== 'string' ||
    !VALID_EVALUATION_MODES.has(r.score.evaluationMode) ||
    !Array.isArray(r.score.axes) ||
    (r.score.coreLocalScore !== undefined &&
      (typeof r.score.coreLocalScore !== 'number' || !Number.isFinite(r.score.coreLocalScore)))
  ) {
    return false;
  }
  if (!r.git || typeof r.git !== 'object' || Array.isArray(r.git)) return false;
  if (!r.prodProbe || typeof r.prodProbe !== 'object' || Array.isArray(r.prodProbe)) return false;
  if (!EngineeringBudgetsSchema.safeParse(r.budgets).success) return false;
  if (
    !r.qualityGates?.lint ||
    !r.qualityGates?.typecheck ||
    !r.qualityGates?.build ||
    !r.qualityGates?.unitTests
  ) {
    return false;
  }
  if (!r.staticAudit?.codeHygiene || !r.staticAudit?.a11yAndDesign || !r.staticAudit?.routeInventory) {
    return false;
  }
  if (!r.bundle || typeof r.bundle.available !== 'boolean') return false;
  if (!Array.isArray(r.topBottlenecks) || !Array.isArray(r.domainMatrix)) return false;
  return true;
}

export { resolveReportCoreLocalScore };

export function formatCiStepSummary(
  report: EngineeringReport,
  gates?: AppHardGateSuiteResult,
): string {
  const lines: string[] = [
    '### 라운드 앱 전체 엔지니어링 리포트',
    '',
    `- **종합 건강도:** \`${report.score.totalScore}/100\` (로컬 코어 \`${report.score.coreLocalScore}/100\`, 모드 \`${report.score.evaluationMode}\`, 기준 하한 \`${report.budgets.rsi.minEngineeringScore}\`)`,
    `- **커밋:** \`${report.git.commitSha ?? 'unknown'}\` (${report.git.branch ?? 'detached'})`,
    `- **단위 테스트:** ${report.qualityGates.unitTests.totalTestsPassed}통과 / ${report.qualityGates.unitTests.totalTestsFailed}실패 (E2E \`${report.qualityGates.e2e.status}\`)`,
  ];

  if (report.bundle.available) {
    const dataJsonPart =
      (report.bundle.clientDataJsonCount ?? 0) > 0
        ? `, 외부 JSON \`${bytesToKb(report.bundle.totalClientDataJsonGzipBytes ?? 0)} KB\``
        : '';
    lines.push(
      `- **번들 Gzip:** 클라이언트 JS \`${bytesToKb(report.bundle.totalClientJsGzipBytes)} KB\` (최대 청크 \`${report.bundle.largestClientChunk ? bytesToKb(report.bundle.largestClientChunk.gzipBytes) : 0} KB\`), 워커 \`${bytesToKb(report.bundle.totalWorkerGzipBytes)} KB\`${dataJsonPart}`,
    );
  }
  if (report.prodProbe.mode === 'live') {
    lines.push(
      `- **실서버 프로브:** 가용률 \`${report.prodProbe.availabilityPct ?? 0}%\`, 평균 TTFB \`${report.prodProbe.avgTtfbMs ?? '-'}ms\``,
    );
  }

  if (gates) {
    lines.push(
      `- **하드 게이트:** ${gates.passed ? 'PASS' : 'FAIL'}`,
      '',
      '| 게이트 | 결과 | 상세 |',
      '| --- | --- | --- |',
      ...gates.gates.map(
        (g) =>
          `| \`${g.name}\` | ${g.skipped ? 'SKIP' : g.passed ? 'PASS' : 'FAIL'} | ${escapeMdCell(g.details[0] ?? '-', 180)} |`,
      ),
    );
  }

  if (report.topBottlenecks.length > 0) {
    lines.push(
      '',
      '| 순위 | 도메인 | 심각도 | 과제 | 계측 |',
      '| ---: | --- | --- | --- | --- |',
      ...report.topBottlenecks
        .slice(0, 6)
        .map(
          (b) =>
            `| ${b.rank} | \`${b.domain}\` | ${b.severity} | ${escapeMdCell(b.title)} | ${escapeMdCell(b.metric)} |`,
        ),
    );
  }

  lines.push('');
  return lines.join('\n');
}

export function appendSummaryFile(summaryPath: string | undefined, markdown: string): void {
  const trimmed = typeof summaryPath === 'string' ? summaryPath.trim() : '';
  if (!trimmed || trimmed.includes('\0')) return;
  fs.mkdirSync(path.dirname(trimmed), { recursive: true });
  fs.appendFileSync(trimmed, `${markdown}\n`, 'utf-8');
}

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

export interface CycleReportPaths {
  jsonPath: string;
  mdPath: string;
  historyPath: string;
  backlogPath?: string;
  archivePath?: string;
}

export interface CycleCommandOptions {
  repoRoot?: string;
  baselinePath?: string;
  offline?: boolean;
  prodUrl?: string | null;
  targetDomain?: AppDomainId;
  autoRatchet?: boolean;
  requireE2e?: boolean;
  includeInvestorLifeVerify?: boolean;
  investorLifeRuns?: number;
  includePipelineVerify?: boolean;
  proposer?: AppProposalProposer;
  qualityOptions?: Omit<CollectQualityGatesOptions, 'repoRoot'>;
  prodOptions?: CollectProdProbeOptions;
  postQualityOptions?: Omit<CollectQualityGatesOptions, 'repoRoot'>;
  postProdOptions?: CollectProdProbeOptions;
  applyHook?: (context: {
    repoRoot: string;
    baselineReport: EngineeringReport;
    proposalResult: ProposeAppImprovementResult;
  }) => Promise<void> | void;
  cycleSummary?: string;
  appendHistory?: boolean;
  archiveSnapshot?: boolean;
  summaryFile?: string;
  today?: string;
}

export interface CycleCommandResult {
  passed: boolean;
  rolledBack: boolean;
  gates: AppHardGateSuiteResult;
  baselineReport: EngineeringReport;
  finalReport: EngineeringReport;
  proposal: ProposeAppImprovementResult;
  ratchet: (BudgetRatchetResult & { applied: boolean }) | null;
  beforeScore: number;
  afterScore: number;
  delta: number | null;
  coreLocalDelta: number;
  cycleRecorded: boolean;
  reportPaths?: CycleReportPaths;
  proposalPaths?: { jsonPath: string; mdPath: string };
}

/**
 * Closed-loop snapshot-and-rollback-guarded App-RSI cycle:
 * 1. Snapshot mutable editorial/ state files
 * 2. Run baseline diagnosis
 * 3. Generate improvement proposal (latest-proposal.{md,json})
 * 4. Optional safe budget ratcheting (--auto-ratchet) & optional applyHook
 * 5. Full hard-gate verification (with optional --with-e2e and --with-investor-life)
 * 6. On any gate failure or exception: automatic snapshot rollback of mutated editorial/ files
 * 7. Record cycle in editorial/app-rsi-taste.json
 * 8. On pass: update latest-report.{md,json}, rsi-backlog.md, and history.json
 */
export async function runCycleCommand(
  options: CycleCommandOptions = {},
): Promise<CycleCommandResult> {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const budgetsPath = getDefaultBudgetsPath(repoRoot);
  const tastePath = getDefaultAppTastePath(repoRoot);
  const reportsDir = getEngineeringReportsDir(repoRoot);
  const latestReportJsonPath = path.join(reportsDir, 'latest-report.json');
  const latestReportMdPath = path.join(reportsDir, 'latest-report.md');
  const backlogPath = path.join(reportsDir, 'rsi-backlog.md');
  const historyPath = path.join(reportsDir, 'history.json');
  const latestProposalJsonPath = path.join(reportsDir, 'latest-proposal.json');
  const latestProposalMdPath = path.join(reportsDir, 'latest-proposal.md');

  const stateSnapshots = captureFileSnapshots([
    budgetsPath,
    latestReportJsonPath,
    latestReportMdPath,
    backlogPath,
    historyPath,
    latestProposalJsonPath,
    latestProposalMdPath,
  ]);
  const tasteSnapshots = captureFileSnapshots([tastePath]);

  let priorBaselineReport: EngineeringReport | null = null;
  const baselineFilePath = options.baselinePath ?? latestReportJsonPath;
  if (fs.existsSync(baselineFilePath)) {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(baselineFilePath, 'utf-8'));
      if (isValidEngineeringReport(parsed)) {
        priorBaselineReport = parsed;
      }
    } catch {
      priorBaselineReport = null;
    }
  }
  let initialTaste: ReturnType<typeof createEmptyAppTaste>;
  try {
    initialTaste = loadAppRsiTaste(tastePath);
  } catch {
    initialTaste = createEmptyAppTaste();
  }

  try {
    // 1. Baseline diagnosis
    const baselineReport = await evaluateAppEngineering({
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

    // 2. Proposal generation
    const proposer =
      options.proposer ??
      (options.offline ? new DeterministicAppProposer() : new GeminiWithWorkersAiAppProposer());
    const proposal = await proposer.propose({
      report: baselineReport,
      taste: initialTaste,
      targetDomain: options.targetDomain,
      repoRoot,
    });
    const proposalPaths = writeAppProposalFiles(proposal, repoRoot);

    // 3. Optional safe budget ratcheting & optional applyHook
    let mutatedState = false;
    let ratchet: (BudgetRatchetResult & { applied: boolean }) | null = null;
    if (options.autoRatchet) {
      const currentBudgets = loadEngineeringBudgets(budgetsPath);
      const computed = computeRatchetedBudgets(currentBudgets, baselineReport, options.today);
      if (computed.changed) {
        saveEngineeringBudgets(computed.nextBudgets, budgetsPath);
        ratchet = { ...computed, applied: true };
        mutatedState = true;
      } else {
        ratchet = { ...computed, applied: false };
      }
    }

    if (options.applyHook) {
      await options.applyHook({
        repoRoot,
        baselineReport,
        proposalResult: proposal,
      });
      mutatedState = true;
    }

    // 4. Post-mutation re-evaluation (when mutated or explicit post options supplied) & hard gates
    const finalReport =
      mutatedState || options.postQualityOptions || options.postProdOptions
        ? await evaluateAppEngineering({
            repoRoot,
            qualityOptions: {
              ...(options.postQualityOptions ?? options.qualityOptions),
              runE2e:
                options.requireE2e ??
                options.postQualityOptions?.runE2e ??
                options.qualityOptions?.runE2e ??
                false,
            },
            prodOptions: options.postProdOptions ??
              options.prodOptions ?? {
                offline: options.offline ?? false,
                baseUrl: options.prodUrl,
              },
          })
        : baselineReport;

    const gateBaseline = priorBaselineReport ?? baselineReport;
    const gates = await runAppHardGates({
      report: finalReport,
      baselineReport: gateBaseline,
      requireE2e: options.requireE2e,
      includeInvestorLifeVerify: options.includeInvestorLifeVerify,
      investorLifeRuns: options.investorLifeRuns,
      includePipelineVerify: options.includePipelineVerify,
      offline: options.offline,
      repoRoot,
    });

    const modeComparable = gateBaseline.score.evaluationMode === finalReport.score.evaluationMode;
    const beforeScore = modeComparable
      ? gateBaseline.score.totalScore
      : (resolveReportCoreLocalScore(gateBaseline) ?? baselineReport.score.coreLocalScore);
    const afterScore = modeComparable
      ? finalReport.score.totalScore
      : finalReport.score.coreLocalScore;
    const delta = modeComparable ? roundDeltaZero(afterScore, beforeScore) : null;
    const baseCore = resolveReportCoreLocalScore(gateBaseline) ?? baselineReport.score.coreLocalScore;
    const coreLocalDelta = roundDeltaZero(finalReport.score.coreLocalScore, baseCore);
    const domain = options.targetDomain ?? proposal.proposal.targetDomain;

    // 5. Rollback ALL mutated editorial/ state files (including taste) if any hard gate failed
    let rolledBack = false;
    if (!gates.passed) {
      restoreFileSnapshots(stateSnapshots);
      restoreFileSnapshots(tasteSnapshots);
      rolledBack = true;
      if (ratchet?.applied) {
        ratchet = { ...ratchet, applied: false };
      }
    }

    // 6. Record cycle in editorial/app-rsi-taste.json (skip cleanly without overwriting if pre-existing JSON was corrupt)
    let cycleRecorded = false;
    let updatedTaste = initialTaste;
    try {
      const currentTaste = loadAppRsiTaste(tastePath);
      const ratchetSuffix =
        gates.passed && ratchet?.applied
          ? ` / 예산 ${ratchet.changes.length}건 자동 강화`
          : '';
      const defaultSummary = gates.passed
        ? `앱 RSI 사이클 통과 (${beforeScore} -> ${afterScore}${ratchetSuffix}): ${proposal.proposal.cycleGoal}`
        : `앱 RSI 사이클 실패 및 롤백: ${gates.failureReasons.slice(0, 2).join('; ')}`;

      updatedTaste = appendAppCycleHistory(currentTaste, {
        timestamp: finalReport.generatedAt,
        mode: 'cycle',
        domain,
        beforeScore,
        afterScore,
        accepted: gates.passed,
        summary: options.cycleSummary?.trim() || sliceUtf16Safe(defaultSummary, 260),
        commitSha: finalReport.git.commitSha ?? undefined,
        gatesPassed: gates.passed,
      });
      saveAppRsiTaste(updatedTaste, tastePath);
      cycleRecorded = true;
    } catch {
      cycleRecorded = false;
    }

    // 7. Update engineering reports only when all hard gates pass
    let reportPaths: CycleReportPaths | undefined;
    if (gates.passed) {
      finalReport.staticAudit.subDomainRsi.appRsi = {
        tastePresent: true,
        updatedAt: updatedTaste.updatedAt,
        confirmedRuleCount: updatedTaste.confirmedEngineeringRules.length,
        activeHypothesisCount: updatedTaste.activeHypotheses.length,
        rejectedExperimentCount: updatedTaste.rejectedExperiments.length,
        cycleCount: updatedTaste.cycleHistory.length,
      };
      reportPaths = writeEngineeringReports(finalReport, {
        repoRoot,
        appendHistory: options.appendHistory ?? true,
        writeBacklog: true,
        archiveSnapshot: options.archiveSnapshot ?? false,
      });
    }

    appendSummaryFile(options.summaryFile, formatCiStepSummary(finalReport, gates));

    return {
      passed: gates.passed,
      rolledBack,
      gates,
      baselineReport,
      finalReport,
      proposal,
      ratchet,
      beforeScore,
      afterScore,
      delta,
      coreLocalDelta,
      cycleRecorded,
      reportPaths,
      proposalPaths: gates.passed ? proposalPaths : undefined,
    };
  } catch (err) {
    restoreFileSnapshots(stateSnapshots);
    restoreFileSnapshots(tasteSnapshots);
    throw err;
  }
}
