import { z } from 'zod';

export const PIPELINE_AXIS_IDS = [
  'golden_gates',
  'prefilter_signal',
  'editorial_style',
  'taste_wiring',
  'feedback_loop',
  'pipeline_tests',
] as const;

export const PipelineAxisIdSchema = z.enum(PIPELINE_AXIS_IDS);
export type PipelineAxisId = z.infer<typeof PipelineAxisIdSchema>;

export const PIPELINE_AXIS_LABELS: Record<PipelineAxisId, string> = {
  golden_gates: '골든 벤치마크와 3중 하드 게이트',
  prefilter_signal: '2단계 비대칭 압력 프리필터',
  editorial_style: 'AGENTS 문체 감사와 정화',
  taste_wiring: '프롬프트와 취향 프로필 배선',
  feedback_loop: '수정 로그 피드백과 승격 상태',
  pipeline_tests: '파이프라인 타입체크와 단위 테스트',
};

export const PipelineBottleneckSeveritySchema = z.enum(['critical', 'high', 'medium', 'low']);
export type PipelineBottleneckSeverity = z.infer<typeof PipelineBottleneckSeveritySchema>;

export const PipelineRsiBudgetsSchema = z.object({
  minPipelineHealthScore: z.number().min(0).max(100).default(85),
  maxScoreRegressionTolerance: z.number().min(0).max(10).default(1.5),
  minGoldenPassRatePct: z.number().min(0).max(100).default(100),
  minPrefilterF1Pct: z.number().min(0).max(100).default(90),
  minStyleGuardRecallPct: z.number().min(0).max(100).default(90),
  maxStyleFalsePositiveCount: z.number().int().min(0).default(0),
  minWritingChoiceShareInPromptPct: z.number().min(0).max(100).default(60),
  maxChoiceLogEntries: z.number().int().min(5).default(20),
});
export type PipelineRsiBudgets = z.infer<typeof PipelineRsiBudgetsSchema>;

export const PipelineRejectedProposalSchema = z.object({
  id: z.string().trim().min(1),
  axis: z.string().trim().min(1),
  reason: z.string().trim().min(2),
  rejectedAt: z.string().trim().min(4),
  relatedId: z.string().trim().optional(),
});
export type PipelineRejectedProposal = z.infer<typeof PipelineRejectedProposalSchema>;

export const PipelineCycleHistoryEntrySchema = z.object({
  id: z.string().trim().min(1),
  timestamp: z.string().trim().min(4),
  mode: z.enum([
    'diagnose',
    'verify',
    'cycle',
    'ratchet',
    'extract_edits',
    'promote',
    'compress_taste',
  ]),
  beforeScore: z.number().min(0).max(100),
  afterScore: z.number().min(0).max(100),
  delta: z.number(),
  accepted: z.boolean(),
  rolledBack: z.boolean().optional(),
  summary: z.string().trim().min(1),
  gatesPassed: z.boolean().optional(),
});
export type PipelineCycleHistoryEntry = z.infer<typeof PipelineCycleHistoryEntrySchema>;

export const PipelineRsiStateSchema = z.object({
  version: z.number().int().min(1).default(1),
  updatedAt: z.string().trim().min(4),
  budgets: PipelineRsiBudgetsSchema,
  processedEditLogIds: z.array(z.string().trim().min(1)).default([]),
  rejectedProposals: z.array(PipelineRejectedProposalSchema).default([]),
  cycleHistory: z.array(PipelineCycleHistoryEntrySchema).default([]),
});
export type PipelineRsiState = z.infer<typeof PipelineRsiStateSchema>;

export interface PipelineAxisScore {
  id: PipelineAxisId;
  label: string;
  score: number;
  maxScore: number;
  summary: string;
}

export interface PipelineScoreBreakdown {
  totalScore: number;
  coreInProcessScore: number;
  rawScore: number;
  rawMaxScore: number;
  evaluationMode: 'full_with_shell' | 'in_process_fast';
  axes: PipelineAxisScore[];
}

export interface PipelineBottleneck {
  rank: number;
  id: string;
  axis: PipelineAxisId;
  severity: PipelineBottleneckSeverity;
  impactScore: number;
  title: string;
  metric: string;
  evidence: string;
  recommendedAction: string;
  targetFiles: string[];
}

export interface GoldenBenchmarkMetrics {
  totalCases: number;
  passedCases: number;
  accuracyPct: number;
  publicIsolationViolations: number;
  numericHallucinationBlocked: boolean;
  numericSignFlipBlocked?: boolean;
  unverifiedTableRowStripped: boolean;
  tableSubstringHijackBlocked?: boolean;
  adrFirstResolutionPassed: boolean;
  strictStyleGateBlockedBadDraft: boolean;
  failedCaseIds: string[];
}

export interface PrefilterBenchmarkMetrics {
  totalItems: number;
  truePositives: number;
  falsePositives: number;
  trueNegatives: number;
  falseNegatives: number;
  precisionPct: number;
  recallPct: number;
  f1Pct: number;
  patternCheckedCount?: number;
  patternMatchedCount?: number;
  patternAccuracyPct?: number;
  patternMismatchIds?: string[];
  missedPositiveIds: string[];
  leakedNoiseIds: string[];
}

export interface EditorialStyleBenchmarkMetrics {
  violationProbeCount: number;
  detectedViolationProbes: number;
  recallPct: number;
  cleanSampleCount: number;
  falsePositives: number;
  missedProbeIds: string[];
  falsePositiveSampleIds: string[];
  titleSanitizerPassed: boolean;
}

export interface TasteWiringMetrics {
  agentsMdPresent: boolean;
  agentsMdChars: number;
  agentsMdMaxChars: number;
  agentsMdTruncated: boolean;
  tasteProfilePresent: boolean;
  tasteProfileValid: boolean;
  formattedProfileChars: number;
  formattedProfileMaxChars: number;
  formattedProfileTruncated: boolean;
  confirmedRulesCount: number;
  writingRulesCount: number;
  activeHypothesesCount: number;
  choiceLogCount: number;
  writingChoiceCount: number;
  nonWritingChoiceCount: number;
  promptWritingChoiceSharePct: number;
  writingOnlyZeroUiLeak: boolean;
  stage2RerankTasteWired: boolean;
  stage3SystemPromptTasteWired: boolean;
  needsCompression: boolean;
}

export interface FeedbackLoopMetrics {
  editLogSource: 'local_sqlite' | 'remote_api' | 'remote_d1' | 'json_file' | 'injected' | 'none';
  totalLoadedEditLogs: number;
  pendingEditLogCount: number;
  extractedChoiceCandidateCount: number;
  extractedHypothesisCandidateCount: number;
  promotableHypothesisCount: number;
  promotableHypothesisIds: string[];
  editLogMinerProbeCount?: number;
  editLogMinerMatchedCount?: number;
  editLogMinerRecallPct?: number;
  editLogMinerFalsePositives?: number;
  editLogMinerMissedIds?: string[];
  editLogMinerFalsePositiveIds?: string[];
  stateSchemaValid: boolean;
}

export interface PipelineShellChecksMetrics {
  status: 'passed' | 'failed' | 'skipped';
  typecheckPassed: boolean | null;
  testsPassed: number;
  testsFailed: number;
  durationMs: number;
  errorExcerpt?: string;
}

export interface PipelineReportDelta {
  previousTimestamp: string;
  previousMode: PipelineScoreBreakdown['evaluationMode'];
  modeComparable: boolean;
  scoreDelta: number | null;
  coreInProcessScoreDelta: number;
  bottleneckDelta: number;
}

export interface PipelineDiagnosisReport {
  schemaVersion: number;
  generatedAt: string;
  budgets: PipelineRsiBudgets;
  score: PipelineScoreBreakdown;
  golden: GoldenBenchmarkMetrics;
  prefilter: PrefilterBenchmarkMetrics;
  editorialStyle: EditorialStyleBenchmarkMetrics;
  tasteWiring: TasteWiringMetrics;
  feedbackLoop: FeedbackLoopMetrics;
  shellChecks: PipelineShellChecksMetrics;
  topBottlenecks: PipelineBottleneck[];
  deltaFromPrevious: PipelineReportDelta | null;
}

export interface PipelineHistoryEntry {
  id: string;
  timestamp: string;
  evaluationMode: PipelineScoreBreakdown['evaluationMode'];
  totalScore: number;
  coreInProcessScore: number;
  goldenAccuracyPct: number;
  prefilterF1Pct: number;
  styleRecallPct: number;
  promptWritingChoiceSharePct: number;
  pendingEditLogCount: number;
  bottleneckCount: number;
}

export const PipelineHistorySchema = z.object({
  version: z.number().int().min(1).default(1),
  entries: z.array(
    z.object({
      id: z.string(),
      timestamp: z.string(),
      evaluationMode: z.enum(['full_with_shell', 'in_process_fast']),
      totalScore: z.number(),
      coreInProcessScore: z.number(),
      goldenAccuracyPct: z.number(),
      prefilterF1Pct: z.number(),
      styleRecallPct: z.number(),
      promptWritingChoiceSharePct: z.number(),
      pendingEditLogCount: z.number().int(),
      bottleneckCount: z.number().int(),
    }),
  ),
});

export interface PipelineHardGateResult {
  name:
    | 'taste_profile_schema'
    | 'golden_accuracy'
    | 'prefilter_f1'
    | 'editorial_style_guard'
    | 'taste_wiring_integrity'
    | 'anti_goodhart'
    | 'score_floor'
    | 'pipeline_shell_checks';
  passed: boolean;
  skipped?: boolean;
  details: string[];
}

export interface PipelineHardGateSuiteResult {
  passed: boolean;
  gates: PipelineHardGateResult[];
  failureReasons: string[];
}

export const PipelineImprovementStepSchema = z
  .object({
    step: z.number().int().min(1).max(10),
    action: z.string().trim().min(5).max(300),
    targetFiles: z.array(z.string().trim().min(1)).min(1).max(12),
    verification: z.string().trim().min(3).max(200),
  })
  .strict();

export const PipelineImprovementProposalSchema = z
  .object({
    cycleGoal: z.string().trim().min(5).max(200),
    targetAxes: z.array(PipelineAxisIdSchema).min(1).max(4),
    bottleneckIds: z.array(z.string().trim().min(1)).min(1).max(6),
    rationale: z.string().trim().min(10).max(800),
    expectedMetricDeltas: z.array(z.string().trim().min(3).max(200)).min(1).max(6),
    steps: z.array(PipelineImprovementStepSchema).min(1).max(6),
    tasteActions: z.array(z.string().trim().min(3).max(240)).max(6).default([]),
    rollbackPlan: z.string().trim().min(5).max(400),
    antiRegressionChecks: z.array(z.string().trim().min(3).max(200)).min(1).max(8),
  })
  .strict();

export type PipelineImprovementProposal = z.infer<typeof PipelineImprovementProposalSchema>;

export interface EditDiffEntry {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface EditLogRecord {
  id: string;
  slug: string;
  title: string;
  editReason?: string;
  createdAt: string;
  diffs: EditDiffEntry[];
}

export interface ExtractedChoiceCandidate {
  id: string;
  sourceEditLogId: string;
  date: string;
  topic: string;
  axis: string;
  patternKey: string;
  chosen: string;
  rejected: string[];
  editedFrom: string;
  userFeedback?: string;
  inferredReason: string;
}

export interface ExtractedHypothesisCandidate {
  id: string;
  axis: string;
  patternKey: string;
  action: 'reinforce_rule' | 'increment_hypothesis' | 'promote_new_rule' | 'new_hypothesis';
  matchedRuleId?: string;
  matchedHypothesisId?: string;
  statement: string;
  newEvidenceCount: number;
  projectedEvidenceCount: number;
  readyForPromotion: boolean;
  sampleEditLogIds: string[];
  sampleBeforeAfter: Array<{ before: string; after: string }>;
}

export interface EditLogMiningResult {
  source: FeedbackLoopMetrics['editLogSource'];
  totalLogsScanned: number;
  unprocessedLogsCount: number;
  unprocessedLogIds: string[];
  choiceCandidates: ExtractedChoiceCandidate[];
  hypothesisCandidates: ExtractedHypothesisCandidate[];
  promotableExistingHypotheses: Array<{
    id: string;
    axis: string;
    hypothesis: string;
    evidenceCount: number;
    lastSeen: string;
  }>;
}
