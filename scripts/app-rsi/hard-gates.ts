import { runVerifyCommand as runInvestorLifeVerify } from '../investor-life-improve/cli.js';
import { runPipelineVerifyCommand } from '../pipeline-rsi/cli.js';
import { detectBudgetLoosening, resolveRepoRoot } from './budgets.js';
import { resolveReportCoreLocalScore } from './evaluator.js';
import type {
  AppHardGateResult,
  AppHardGateSuiteResult,
  EngineeringReport,
} from './types.js';

export interface RunAppHardGatesOptions {
  report: EngineeringReport;
  baselineReport?: EngineeringReport | null;
  requireE2e?: boolean;
  includeInvestorLifeVerify?: boolean;
  investorLifeRuns?: number;
  includePipelineVerify?: boolean;
  offline?: boolean;
  repoRoot?: string;
}

export async function runAppHardGates(
  options: RunAppHardGatesOptions,
): Promise<AppHardGateSuiteResult> {
  const { report, baselineReport = null } = options;
  const gates: AppHardGateResult[] = [];
  const failureReasons: string[] = [];

  const pushGate = (gate: AppHardGateResult) => {
    gates.push(gate);
    if (!gate.passed && !gate.skipped) {
      failureReasons.push(...gate.details.slice(0, 6));
    }
  };

  // Gate 1: Lint (mandatory — never skippable in verification)
  pushGate({
    name: 'workspace_lint',
    passed: report.qualityGates.lint.status === 'passed',
    details:
      report.qualityGates.lint.status === 'passed'
        ? []
        : report.qualityGates.lint.status === 'skipped'
          ? ['Mandatory lint gate was skipped; run without --skip-lint to verify']
          : [report.qualityGates.lint.errorExcerpt ?? `ESLint status=${report.qualityGates.lint.status}`],
  });

  // Gate 2: Typecheck (mandatory — never skippable in verification)
  const failedTypecheck = report.qualityGates.typecheck.workspaces.filter(
    (w) => w.status !== 'passed',
  );
  pushGate({
    name: 'workspace_typecheck',
    passed: report.qualityGates.typecheck.status === 'passed',
    details:
      report.qualityGates.typecheck.status === 'passed'
        ? []
        : report.qualityGates.typecheck.status === 'skipped'
          ? ['Mandatory typecheck gate was skipped; run without --skip-typecheck to verify']
          : failedTypecheck.map((w) => `${w.label}: ${w.errorExcerpt ?? w.summary}`),
  });

  // Gate 3: Unit tests (mandatory — never skippable in verification)
  const failedTestWs = report.qualityGates.unitTests.workspaces.filter(
    (w) => w.status !== 'passed',
  );
  pushGate({
    name: 'workspace_tests',
    passed: report.qualityGates.unitTests.status === 'passed',
    details:
      report.qualityGates.unitTests.status === 'passed'
        ? []
        : report.qualityGates.unitTests.status === 'skipped'
          ? ['Mandatory unit test gate was skipped; run without --skip-tests to verify']
          : failedTestWs.map(
              (w) =>
                `${w.workspace}: failed=${w.testsFailed} (${w.errorExcerpt ?? `status=${w.status}`})`,
            ),
  });

  // Gate 4: Build (mandatory — never skippable in verification)
  const failedBuild = report.qualityGates.build.workspaces.filter((w) => w.status !== 'passed');
  pushGate({
    name: 'workspace_build',
    passed: report.qualityGates.build.status === 'passed',
    details:
      report.qualityGates.build.status === 'passed'
        ? []
        : report.qualityGates.build.status === 'skipped'
          ? ['Mandatory build gate was skipped; run without --skip-build to verify']
          : failedBuild.map((w) => `${w.label}: ${w.errorExcerpt ?? w.summary}`),
  });

  // Gate 5: Editorial & RSI JSON schemas
  pushGate({
    name: 'editorial_schemas',
    passed: report.staticAudit.editorialSchemasValid,
    details: report.staticAudit.editorialSchemaErrors,
  });

  // Gate 6: App-wide domain invariants (security, migrations, editorial/design contracts)
  const invDetails: string[] = [];
  if (report.staticAudit.routeInventory.unguardedMutationApis.length > 0) {
    invDetails.push(
      `Unguarded mutation APIs: ${report.staticAudit.routeInventory.unguardedMutationApis.join(', ')}`,
    );
  }
  if (report.staticAudit.routeInventory.missingNoStoreMutationApis.length > 0) {
    invDetails.push(
      `Mutation APIs missing no-store: ${report.staticAudit.routeInventory.missingNoStoreMutationApis.join(', ')}`,
    );
  }
  if (!report.staticAudit.migrations.monotonic) {
    invDetails.push(...report.staticAudit.migrations.issues);
  }
  if (report.staticAudit.codeHygiene.rawSetHtmlCount > 0) {
    invDetails.push(`Raw unguarded set:html occurrences: ${report.staticAudit.codeHygiene.rawSetHtmlCount}`);
  }
  const workerNodeLeaks = report.bundle.workerNodeBuiltinLeaks ?? [];
  if (
    report.qualityGates.build.status === 'passed' &&
    (!report.bundle.available || report.bundle.workerChunkCount === 0)
  ) {
    invDetails.push(
      `Worker bundle missing or empty (${report.bundle.distDir}/_worker.js has 0 chunks); cannot verify zero Node-builtin leaks`,
    );
  }
  if (workerNodeLeaks.length > 0) {
    invDetails.push(
      `Worker bundle leaks forbidden Node builtins: ${workerNodeLeaks.slice(0, 5).join(', ')}`,
    );
  }
  if (report.staticAudit.a11yAndDesign.glassmorphismViolations.length > 0) {
    invDetails.push(
      `Glassmorphism backdrop-blur detected: ${report.staticAudit.a11yAndDesign.glassmorphismViolations.join(', ')}`,
    );
  }
  if (report.staticAudit.a11yAndDesign.monoHangulViolations.length > 0) {
    invDetails.push(
      `JetBrains Mono Hangul violation: ${report.staticAudit.a11yAndDesign.monoHangulViolations.join(', ')}`,
    );
  }
  if (report.staticAudit.a11yAndDesign.rawMarkdownInGuides.length > 0) {
    invDetails.push(
      `Leaked raw ** or == markdown in rendered guides: ${report.staticAudit.a11yAndDesign.rawMarkdownInGuides.join(', ')}`,
    );
  }
  if (report.staticAudit.a11yAndDesign.guideWritingViolations.length > 0) {
    invDetails.push(...report.staticAudit.a11yAndDesign.guideWritingViolations.slice(0, 5));
  }
  if (
    baselineReport &&
    report.staticAudit.a11yAndDesign.aiSlopCallouts.length >
      baselineReport.staticAudit.a11yAndDesign.aiSlopCallouts.length
  ) {
    invDetails.push(
      `AI slop callout boxes increased vs baseline: ${baselineReport.staticAudit.a11yAndDesign.aiSlopCallouts.length} -> ${report.staticAudit.a11yAndDesign.aiSlopCallouts.length}`,
    );
  }
  pushGate({
    name: 'domain_invariants',
    passed: invDetails.length === 0,
    details: invDetails,
  });

  // Gate 7: Anti-Goodhart integrity guard
  const agDetails: string[] = [];
  if (report.staticAudit.codeHygiene.focusedTestCount > 0) {
    agDetails.push(
      `Focused test (.only) detected: ${report.staticAudit.codeHygiene.focusedTestCount}`,
    );
  }
  if (
    report.staticAudit.codeHygiene.skippedTestCount > report.budgets.codeQuality.maxSkippedTests
  ) {
    agDetails.push(
      `Skipped tests (${report.staticAudit.codeHygiene.skippedTestCount}) exceed budget (${report.budgets.codeQuality.maxSkippedTests})`,
    );
  }
  if (
    report.staticAudit.codeHygiene.totalSuppressions > report.budgets.codeQuality.maxSuppressionCount
  ) {
    agDetails.push(
      `Type/lint suppressions (${report.staticAudit.codeHygiene.totalSuppressions}) exceed budget (${report.budgets.codeQuality.maxSuppressionCount})`,
    );
  }

  if (baselineReport) {
    agDetails.push(...detectBudgetLoosening(baselineReport.budgets, report.budgets));
    if (
      report.staticAudit.codeHygiene.totalSuppressions >
      baselineReport.staticAudit.codeHygiene.totalSuppressions
    ) {
      agDetails.push(
        `Suppressions increased vs baseline: ${baselineReport.staticAudit.codeHygiene.totalSuppressions} -> ${report.staticAudit.codeHygiene.totalSuppressions}`,
      );
    }
    if (
      report.staticAudit.codeHygiene.skippedTestCount >
      baselineReport.staticAudit.codeHygiene.skippedTestCount
    ) {
      agDetails.push(
        `Skipped tests increased vs baseline: ${baselineReport.staticAudit.codeHygiene.skippedTestCount} -> ${report.staticAudit.codeHygiene.skippedTestCount}`,
      );
    }
    if (
      report.qualityGates.unitTests.status === 'passed' &&
      baselineReport.qualityGates.unitTests.status === 'passed' &&
      report.qualityGates.unitTests.totalTestsPassed <
        baselineReport.qualityGates.unitTests.totalTestsPassed
    ) {
      agDetails.push(
        `Passing unit test count decreased vs baseline: ${baselineReport.qualityGates.unitTests.totalTestsPassed} -> ${report.qualityGates.unitTests.totalTestsPassed}`,
      );
    }
  }
  pushGate({
    name: 'anti_goodhart',
    passed: agDetails.length === 0,
    details: agDetails,
  });

  // Gate 8: Engineering score floor & regression tolerance
  const scoreDetails: string[] = [];
  if (
    !Number.isFinite(report.score.totalScore) ||
    report.score.totalScore < report.budgets.rsi.minEngineeringScore
  ) {
    scoreDetails.push(
      `Engineering score ${report.score.totalScore} is below floor ${report.budgets.rsi.minEngineeringScore}`,
    );
  }
  if (
    report.score.evaluationMode !== 'local_offline' &&
    (!Number.isFinite(report.score.coreLocalScore) ||
      report.score.coreLocalScore < report.budgets.rsi.minEngineeringScore)
  ) {
    scoreDetails.push(
      `Core local score ${report.score.coreLocalScore} is below floor ${report.budgets.rsi.minEngineeringScore}`,
    );
  }
  if (baselineReport) {
    const tolerance = report.budgets.rsi.maxScoreRegressionTolerance;
    if (baselineReport.score.evaluationMode === report.score.evaluationMode) {
      const drop = Number((baselineReport.score.totalScore - report.score.totalScore).toFixed(2));
      if (!Number.isFinite(drop) || drop > tolerance) {
        scoreDetails.push(
          `Engineering score regressed beyond tolerance (${tolerance}): ${baselineReport.score.totalScore} -> ${report.score.totalScore}`,
        );
      }
    } else {
      const baselineCore = resolveReportCoreLocalScore(baselineReport);
      if (baselineCore !== null) {
        const coreDrop = Number((baselineCore - report.score.coreLocalScore).toFixed(2));
        if (!Number.isFinite(coreDrop) || coreDrop > tolerance) {
          scoreDetails.push(
            `Core local score regressed beyond tolerance (${tolerance}) across modes (${baselineReport.score.evaluationMode} -> ${report.score.evaluationMode}): ${baselineCore} -> ${report.score.coreLocalScore}`,
          );
        }
      }
    }
  }
  pushGate({
    name: 'score_floor',
    passed: scoreDetails.length === 0,
    details: scoreDetails,
  });

  // Gate 9: Optional E2E
  if (options.requireE2e || report.qualityGates.e2e.status !== 'skipped') {
    const e2ePassed = report.qualityGates.e2e.status === 'passed';
    const e2eDetails: string[] = [];
    if (!e2ePassed) {
      e2eDetails.push(report.qualityGates.e2e.summary);
      if (
        report.qualityGates.e2e.errorExcerpt &&
        report.qualityGates.e2e.errorExcerpt !== report.qualityGates.e2e.summary
      ) {
        e2eDetails.push(report.qualityGates.e2e.errorExcerpt);
      }
    }
    pushGate({
      name: 'e2e_suite',
      passed: e2ePassed,
      details: e2eDetails,
    });
  } else {
    pushGate({
      name: 'e2e_suite',
      passed: true,
      skipped: true,
      details: ['Skipped (pass --with-e2e to enforce)'],
    });
  }

  // Gate 10: Optional live production probe (enforced whenever prodProbe.mode === 'live')
  if (report.prodProbe.mode === 'live') {
    const prodDetails: string[] = [];
    const failedSecChecks = report.prodProbe.securityChecks.filter((c) => !c.ok);
    for (const c of failedSecChecks) {
      prodDetails.push(
        `Security check failed (${c.name}): expected ${c.expectedStatus}, got ${c.actualStatus ?? 'ERR'}`,
      );
    }
    const avail = report.prodProbe.availabilityPct ?? 0;
    if (!Number.isFinite(avail) || avail < report.budgets.runtime.minProdAvailabilityPct) {
      prodDetails.push(
        `Production availability ${avail}% is below budget ${report.budgets.runtime.minProdAvailabilityPct}%`,
      );
    }
    pushGate({
      name: 'live_prod_probe',
      passed: prodDetails.length === 0,
      details: prodDetails,
    });
  } else {
    pushGate({
      name: 'live_prod_probe',
      passed: true,
      skipped: true,
      details: ['Skipped (offline mode; pass --prod-url to enforce live HTTP & auth checks)'],
    });
  }

  // Gate 11: Optional /investor-life RSI sub-domain bridge
  if (options.includeInvestorLifeVerify) {
    const safeRuns =
      typeof options.investorLifeRuns === 'number' &&
      Number.isFinite(options.investorLifeRuns) &&
      options.investorLifeRuns > 0
        ? Math.floor(options.investorLifeRuns)
        : 1000;
    const ilRes = await runInvestorLifeVerify({
      repoRoot: options.repoRoot ?? resolveRepoRoot(),
      runs: safeRuns,
      offline: options.offline ?? true,
      runShellChecks: false,
    });
    const ilDetails: string[] = ilRes.passed ? [] : [...ilRes.gates.failureReasons];
    if (
      ilRes.currentScore !== null &&
      (!Number.isFinite(ilRes.currentScore) ||
        ilRes.currentScore < report.budgets.rsi.minInvestorLifeFitnessScore)
    ) {
      ilDetails.push(
        `Investor-life fitness score ${ilRes.currentScore} is below floor ${report.budgets.rsi.minInvestorLifeFitnessScore}`,
      );
    }
    pushGate({
      name: 'investor_life_bridge',
      passed: ilRes.passed && ilDetails.length === 0,
      details: ilDetails,
    });
  } else {
    pushGate({
      name: 'investor_life_bridge',
      passed: true,
      skipped: true,
      details: ['Skipped (pass --with-investor-life to run full simulation hard gates)'],
    });
  }

  // Gate 12: Optional packages/pipeline RSI sub-domain bridge
  if (options.includePipelineVerify) {
    const pipeRes = await runPipelineVerifyCommand({
      repoRoot: options.repoRoot ?? resolveRepoRoot(),
      runShellChecks: false,
    });
    const pipeDetails: string[] = pipeRes.passed ? [] : [...pipeRes.gates.failureReasons];
    const minPipeFloor = report.budgets.rsi.minPipelineHealthScore ?? 85;
    if (!Number.isFinite(pipeRes.currentScore) || pipeRes.currentScore < minPipeFloor) {
      pipeDetails.push(
        `Pipeline RSI health score ${pipeRes.currentScore} is below floor ${minPipeFloor}`,
      );
    }
    pushGate({
      name: 'pipeline_rsi_bridge',
      passed: pipeRes.passed && pipeDetails.length === 0,
      details: pipeDetails,
    });
  } else {
    pushGate({
      name: 'pipeline_rsi_bridge',
      passed: true,
      skipped: true,
      details: ['Skipped (pass --with-pipeline to run pipeline RSI hard gates)'],
    });
  }

  return {
    passed: gates.every((g) => g.passed || g.skipped),
    gates,
    failureReasons,
  };
}
