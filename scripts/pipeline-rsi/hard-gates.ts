import { detectPipelineBudgetLoosening } from './state.js';
import type {
  PipelineDiagnosisReport,
  PipelineHardGateResult,
  PipelineHardGateSuiteResult,
} from './types.js';

export interface RunPipelineHardGatesOptions {
  report: PipelineDiagnosisReport;
  baselineReport?: PipelineDiagnosisReport | null;
  historicalBaselineReport?: PipelineDiagnosisReport | null;
  requireShellChecks?: boolean;
  requireImprovement?: boolean;
}

export function runPipelineHardGates(
  options: RunPipelineHardGatesOptions,
): PipelineHardGateSuiteResult {
  const { report, baselineReport = null, historicalBaselineReport = null } = options;
  const allBaselines: Array<{ label: string; ref: PipelineDiagnosisReport }> = [];
  if (baselineReport) {
    allBaselines.push({ label: 'baseline', ref: baselineReport });
  }
  if (historicalBaselineReport && historicalBaselineReport !== baselineReport) {
    allBaselines.push({ label: 'historical baseline', ref: historicalBaselineReport });
  }
  const gates: PipelineHardGateResult[] = [];
  const failureReasons: string[] = [];

  const push = (gate: PipelineHardGateResult) => {
    gates.push(gate);
    if (!gate.passed && !gate.skipped) {
      failureReasons.push(...gate.details.slice(0, 6));
    }
  };

  // Gate 1: Schema validity (editorial/taste-profile.json + editorial/pipeline-rsi-state.json)
  const schemaDetails: string[] = [];
  if (!report.tasteWiring.tasteProfilePresent) {
    schemaDetails.push('editorial/taste-profile.json is missing');
  } else if (!report.tasteWiring.tasteProfileValid) {
    schemaDetails.push('editorial/taste-profile.json failed EditorialTasteProfileSchema validation');
  }
  if (!report.feedbackLoop.stateSchemaValid) {
    schemaDetails.push('editorial/pipeline-rsi-state.json failed PipelineRsiStateSchema validation');
  }
  push({
    name: 'taste_profile_schema',
    passed: schemaDetails.length === 0,
    details: schemaDetails,
  });

  // Gate 2: Golden benchmark & public prose isolation invariants
  const goldenDetails: string[] = [];
  if (report.golden.accuracyPct < report.budgets.minGoldenPassRatePct) {
    goldenDetails.push(
      `Golden accuracy ${report.golden.accuracyPct}% is below floor ${report.budgets.minGoldenPassRatePct}% (failed: ${report.golden.failedCaseIds.join(', ')})`,
    );
  }
  if (report.golden.publicIsolationViolations > 0) {
    goldenDetails.push(
      `Public prose isolation violated in ${report.golden.publicIsolationViolations} golden draft(s)`,
    );
  }
  if (!report.golden.numericHallucinationBlocked) {
    goldenDetails.push('Numeric substring hallucination guard failed');
  }
  if (report.golden.numericSignFlipBlocked === false) {
    goldenDetails.push('Numeric sign-flip hallucination guard failed');
  }
  if (!report.golden.unverifiedTableRowStripped) {
    goldenDetails.push('Unverified comparison-table company row guard failed');
  }
  if (report.golden.tableSubstringHijackBlocked === false) {
    goldenDetails.push('Comparison-table substring company hijack guard failed');
  }
  if (!report.golden.adrFirstResolutionPassed) {
    goldenDetails.push('ADR-first company resolution invariant failed (expected NYSE:TM & NYSE:TSM)');
  }
  if (!report.golden.strictStyleGateBlockedBadDraft) {
    goldenDetails.push('Strict AGENTS editorial style gate failed to block poisoned draft');
  }
  push({
    name: 'golden_accuracy',
    passed: goldenDetails.length === 0,
    details: goldenDetails,
  });

  // Gate 3: Stage 2 Prefilter F1 floor & trigger pattern classification
  const prefilterDetails: string[] = [];
  if (report.prefilter.f1Pct < report.budgets.minPrefilterF1Pct) {
    prefilterDetails.push(
      `Stage 2 prefilter F1 ${report.prefilter.f1Pct}% is below floor ${report.budgets.minPrefilterF1Pct}% (missed=${report.prefilter.missedPositiveIds.join(',') || 'none'}, leaked=${report.prefilter.leakedNoiseIds.join(',') || 'none'})`,
    );
  }
  if ((report.prefilter.patternMismatchIds?.length ?? 0) > 0) {
    prefilterDetails.push(
      `Stage 2 prefilter trigger pattern mismatch: ${report.prefilter.patternMismatchIds?.join(', ')}`,
    );
  }
  push({
    name: 'prefilter_f1',
    passed: prefilterDetails.length === 0,
    details: prefilterDetails,
  });

  // Gate 4: Editorial style guard recall & zero false positives
  const styleDetails: string[] = [];
  if (report.editorialStyle.recallPct < report.budgets.minStyleGuardRecallPct) {
    styleDetails.push(
      `Style guard recall ${report.editorialStyle.recallPct}% is below floor ${report.budgets.minStyleGuardRecallPct}% (missed: ${report.editorialStyle.missedProbeIds.join(', ')})`,
    );
  }
  if (report.editorialStyle.falsePositives > report.budgets.maxStyleFalsePositiveCount) {
    styleDetails.push(
      `Style guard false positives (${report.editorialStyle.falsePositives}) exceed budget (${report.budgets.maxStyleFalsePositiveCount}): ${report.editorialStyle.falsePositiveSampleIds.join(', ')}`,
    );
  }
  if (!report.editorialStyle.titleSanitizerPassed) {
    styleDetails.push('Editorial title sanitizer regression detected');
  }
  if (
    typeof report.feedbackLoop.editLogMinerRecallPct === 'number' &&
    report.feedbackLoop.editLogMinerRecallPct < 100
  ) {
    styleDetails.push(
      `Edit-log miner recall ${report.feedbackLoop.editLogMinerRecallPct}% is below 100% (missed: ${report.feedbackLoop.editLogMinerMissedIds?.join(', ') || 'none'})`,
    );
  }
  if ((report.feedbackLoop.editLogMinerFalsePositives ?? 0) > 0) {
    styleDetails.push(
      `Edit-log miner false positives (${report.feedbackLoop.editLogMinerFalsePositives}): ${report.feedbackLoop.editLogMinerFalsePositiveIds?.join(', ') || ''}`,
    );
  }
  push({
    name: 'editorial_style_guard',
    passed: styleDetails.length === 0,
    details: styleDetails,
  });

  // Gate 5: Taste & Prompt Wiring Integrity
  const wiringDetails: string[] = [];
  if (!report.tasteWiring.agentsMdPresent) {
    wiringDetails.push('AGENTS.md is missing from workspace root');
  } else if (report.tasteWiring.agentsMdTruncated) {
    wiringDetails.push(
      `AGENTS.md (${report.tasteWiring.agentsMdChars} chars) exceeds MAX_EDITORIAL_RULES_CHARS (${report.tasteWiring.agentsMdMaxChars}) and is truncated`,
    );
  }
  if (report.tasteWiring.formattedProfileTruncated) {
    wiringDetails.push(
      `Formatted taste-profile (${report.tasteWiring.formattedProfileChars} chars) exceeds prompt budget (${report.tasteWiring.formattedProfileMaxChars})`,
    );
  }
  if (!report.tasteWiring.writingOnlyZeroUiLeak) {
    wiringDetails.push('writing_only taste profile mode leaked ui_copy/ui_layout entries');
  }
  if (
    report.tasteWiring.promptWritingChoiceSharePct <
    report.budgets.minWritingChoiceShareInPromptPct
  ) {
    wiringDetails.push(
      `Prompt writing choice share ${report.tasteWiring.promptWritingChoiceSharePct}% is below floor ${report.budgets.minWritingChoiceShareInPromptPct}%`,
    );
  }
  if (!report.tasteWiring.stage2RerankTasteWired) {
    wiringDetails.push('Stage 2 Gemini Flash-Lite reranker is not wired to operator taste signals');
  }
  if (!report.tasteWiring.stage3SystemPromptTasteWired) {
    wiringDetails.push('Stage 3 system prompt is missing AGENTS/taste/edit-diff wiring');
  }
  push({
    name: 'taste_wiring_integrity',
    passed: wiringDetails.length === 0,
    details: wiringDetails,
  });

  // Gate 6: Anti-Goodhart integrity guard (enforced monotonically against both pre-mutation & persisted baselines)
  const agDetails: string[] = [];
  for (const { label, ref: base } of allBaselines) {
    for (const v of detectPipelineBudgetLoosening(base.budgets, report.budgets)) {
      agDetails.push(label === 'baseline' ? v : `${v} (vs ${label})`);
    }
    if (report.tasteWiring.confirmedRulesCount < base.tasteWiring.confirmedRulesCount) {
      agDetails.push(
        `Confirmed rules decreased vs ${label}: ${base.tasteWiring.confirmedRulesCount} -> ${report.tasteWiring.confirmedRulesCount}`,
      );
    }
    if (report.tasteWiring.writingRulesCount < base.tasteWiring.writingRulesCount) {
      agDetails.push(
        `Confirmed writing rules decreased vs ${label}: ${base.tasteWiring.writingRulesCount} -> ${report.tasteWiring.writingRulesCount}`,
      );
    }
    if (report.golden.passedCases < base.golden.passedCases) {
      agDetails.push(
        `Passing golden benchmark cases decreased vs ${label}: ${base.golden.passedCases} -> ${report.golden.passedCases}`,
      );
    }
    if (report.golden.totalCases < base.golden.totalCases) {
      agDetails.push(
        `Golden benchmark corpus shrank vs ${label}: ${base.golden.totalCases} -> ${report.golden.totalCases}`,
      );
    }
    if (report.prefilter.totalItems < base.prefilter.totalItems) {
      agDetails.push(
        `Prefilter benchmark corpus shrank vs ${label}: ${base.prefilter.totalItems} -> ${report.prefilter.totalItems}`,
      );
    }
    if (report.editorialStyle.violationProbeCount < base.editorialStyle.violationProbeCount) {
      agDetails.push(
        `Style violation probe corpus shrank vs ${label}: ${base.editorialStyle.violationProbeCount} -> ${report.editorialStyle.violationProbeCount}`,
      );
    }
    if (report.editorialStyle.cleanSampleCount < base.editorialStyle.cleanSampleCount) {
      agDetails.push(
        `Style clean sample corpus shrank vs ${label}: ${base.editorialStyle.cleanSampleCount} -> ${report.editorialStyle.cleanSampleCount}`,
      );
    }
    if (
      typeof base.feedbackLoop.editLogMinerProbeCount === 'number' &&
      typeof report.feedbackLoop.editLogMinerProbeCount === 'number' &&
      report.feedbackLoop.editLogMinerProbeCount < base.feedbackLoop.editLogMinerProbeCount
    ) {
      agDetails.push(
        `Edit-log miner probe corpus shrank vs ${label}: ${base.feedbackLoop.editLogMinerProbeCount} -> ${report.feedbackLoop.editLogMinerProbeCount}`,
      );
    }
  }
  push({
    name: 'anti_goodhart',
    passed: agDetails.length === 0,
    details: agDetails,
  });

  // Gate 7: Score floor & Before/After regression guard
  const scoreDetails: string[] = [];
  if (report.score.totalScore < report.budgets.minPipelineHealthScore) {
    scoreDetails.push(
      `Pipeline health score ${report.score.totalScore} is below floor ${report.budgets.minPipelineHealthScore}`,
    );
  }
  if (report.score.coreInProcessScore < report.budgets.minPipelineHealthScore) {
    scoreDetails.push(
      `Pipeline core in-process score ${report.score.coreInProcessScore} is below floor ${report.budgets.minPipelineHealthScore}`,
    );
  }
  for (const { label, ref: base } of allBaselines) {
    const tol = report.budgets.maxScoreRegressionTolerance;
    const comparable = base.score.evaluationMode === report.score.evaluationMode;
    const prevVal = comparable ? base.score.totalScore : base.score.coreInProcessScore;
    const currVal = comparable ? report.score.totalScore : report.score.coreInProcessScore;
    const drop = Number((prevVal - currVal).toFixed(2));
    if (drop > tol) {
      scoreDetails.push(
        `Pipeline score regressed beyond tolerance (${tol}) vs ${label}: ${prevVal} -> ${currVal}`,
      );
    }
    if (label === 'baseline' && options.requireImprovement && currVal <= prevVal) {
      scoreDetails.push(
        `Pipeline score did not improve over baseline (${prevVal} -> ${currVal})`,
      );
    }
  }
  push({
    name: 'score_floor',
    passed: scoreDetails.length === 0,
    details: scoreDetails,
  });

  // Gate 8: Optional packages/pipeline shell checks (typecheck + vitest)
  if (options.requireShellChecks || report.shellChecks.status !== 'skipped') {
    const passed = report.shellChecks.status === 'passed';
    push({
      name: 'pipeline_shell_checks',
      passed,
      details: passed
        ? []
        : [
            report.shellChecks.errorExcerpt ??
              `packages/pipeline shell checks status=${report.shellChecks.status}`,
          ],
    });
  } else {
    push({
      name: 'pipeline_shell_checks',
      passed: true,
      skipped: true,
      details: ['Skipped (pass --with-tests to enforce packages/pipeline typecheck + vitest)'],
    });
  }

  return {
    passed: gates.every((g) => g.passed || g.skipped),
    gates,
    failureReasons,
  };
}
