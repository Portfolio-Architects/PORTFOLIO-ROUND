import { z } from 'zod';

export const APP_DOMAIN_IDS = [
  'home',
  'research_briefings',
  'tools',
  'investor_life',
  'company_detail',
  'pipeline',
  'infra_security',
  'app_wide',
] as const;

export const AppDomainIdSchema = z.enum(APP_DOMAIN_IDS);
export type AppDomainId = z.infer<typeof AppDomainIdSchema>;

export const APP_DOMAIN_LABELS: Record<AppDomainId, string> = {
  home: '홈과 섹터 버블 맵',
  research_briefings: '리서치 아카이브와 브리핑 상세',
  tools: '절세 계산기와 계좌 시뮬레이터',
  investor_life: '투자 인생 시뮬레이션',
  company_detail: '종목 상세와 연결 지도',
  pipeline: '자동 수집 파이프라인과 글쓰기 규칙',
  infra_security: '인프라 보안과 배포 환경',
  app_wide: '앱 공통 구조와 품질 게이트',
};

export const BottleneckSeveritySchema = z.enum(['critical', 'high', 'medium', 'low']);
export type BottleneckSeverity = z.infer<typeof BottleneckSeveritySchema>;

export const EngineeringAxisIdSchema = z.enum([
  'build_static',
  'test_verification',
  'performance_bundle',
  'security_infra',
  'seo_a11y_editorial',
  'rsi_operations',
]);
export type EngineeringAxisId = z.infer<typeof EngineeringAxisIdSchema>;

export const EngineeringBudgetsSchema = z.object({
  version: z.number().int().min(1).default(1),
  updatedAt: z.string().trim().min(4),
  bundle: z.object({
    maxTotalClientJsGzipKb: z.number().positive(),
    maxSingleClientChunkGzipKb: z.number().positive(),
    maxTotalClientCssGzipKb: z.number().positive(),
    maxTotalClientDataJsonGzipKb: z.number().positive().optional(),
    maxWorkerBundleGzipKb: z.number().positive(),
  }),
  runtime: z.object({
    maxProdTtfbMs: z.number().positive(),
    minProdAvailabilityPct: z.number().min(0).max(100),
  }),
  codeQuality: z.object({
    maxSuppressionCount: z.number().int().min(0),
    maxSkippedTests: z.number().int().min(0),
    maxOversizedFiles: z.number().int().min(0),
    oversizedFileLineThreshold: z.number().int().min(200),
    maxAstroHints: z.number().int().min(0),
  }),
  rsi: z.object({
    minEngineeringScore: z.number().min(0).max(100),
    maxScoreRegressionTolerance: z.number().min(0).max(10),
    maxInvestorLifeReportAgeDays: z.number().int().min(1),
    investorLifeFrozen: z.boolean().optional(),
    maxTasteChoiceLogEntries: z.number().int().min(5),
    minInvestorLifeFitnessScore: z.number().min(0).max(100),
    maxPipelineReportAgeDays: z.number().int().min(1).default(14),
    minPipelineHealthScore: z.number().min(0).max(100).default(85),
  }),
});
export type EngineeringBudgets = z.infer<typeof EngineeringBudgetsSchema>;

export const ConfirmedEngineeringRuleSchema = z.object({
  id: z.string().trim().min(1),
  domain: AppDomainIdSchema,
  axis: z.string().trim().min(1),
  rule: z.string().trim().min(2),
  evidenceCount: z.number().int().min(1).default(1),
  promotedAt: z.string().trim().min(4),
  userConfirmed: z.boolean().optional(),
});

export const ActiveEngineeringHypothesisSchema = z.object({
  id: z.string().trim().min(1),
  domain: AppDomainIdSchema,
  axis: z.string().trim().min(1),
  hypothesis: z.string().trim().min(2),
  evidenceCount: z.number().int().min(1).default(1),
  lastSeen: z.string().trim().min(4),
});

export const RejectedEngineeringExperimentSchema = z.object({
  id: z.string().trim().min(1),
  domain: AppDomainIdSchema,
  axis: z.string().trim().min(1),
  reason: z.string().trim().min(2),
  rejectedAt: z.string().trim().min(4),
  relatedId: z.string().trim().optional(),
});

export const AppCycleHistoryEntrySchema = z.object({
  id: z.string().trim().min(1),
  timestamp: z.string().trim().min(4),
  mode: z.enum(['report', 'diagnose', 'verify', 'ratchet', 'cycle', 'manual_cycle']),
  domain: AppDomainIdSchema,
  beforeScore: z.number().min(0).max(100),
  afterScore: z.number().min(0).max(100),
  delta: z.number(),
  accepted: z.boolean(),
  summary: z.string().trim().min(1),
  commitSha: z.string().trim().optional(),
  gatesPassed: z.boolean().optional(),
});

export const AppRsiTasteSchema = z.object({
  version: z.number().int().min(1).default(1),
  updatedAt: z.string().trim().min(4),
  promotionThreshold: z.number().int().min(1).default(2),
  confirmedEngineeringRules: z.array(ConfirmedEngineeringRuleSchema).default([]),
  activeHypotheses: z.array(ActiveEngineeringHypothesisSchema).default([]),
  rejectedExperiments: z.array(RejectedEngineeringExperimentSchema).default([]),
  cycleHistory: z.array(AppCycleHistoryEntrySchema).default([]),
});

export type ConfirmedEngineeringRule = z.infer<typeof ConfirmedEngineeringRuleSchema>;
export type ActiveEngineeringHypothesis = z.infer<typeof ActiveEngineeringHypothesisSchema>;
export type RejectedEngineeringExperiment = z.infer<typeof RejectedEngineeringExperimentSchema>;
export type AppCycleHistoryEntry = z.infer<typeof AppCycleHistoryEntrySchema>;
export type AppRsiTaste = z.infer<typeof AppRsiTasteSchema>;

export interface CommandCheckResult {
  id: string;
  label: string;
  command: string;
  status: 'passed' | 'failed' | 'skipped';
  durationMs: number;
  exitCode: number | null;
  summary: string;
  errorExcerpt?: string;
}

export interface WorkspaceTestStats {
  workspace: string;
  status: 'passed' | 'failed' | 'skipped';
  durationMs: number;
  testFilesPassed: number;
  testFilesFailed: number;
  testsPassed: number;
  testsFailed: number;
  testsSkipped: number;
  errorExcerpt?: string;
}

export interface QualityGatesAudit {
  lint: CommandCheckResult & {
    errorCount: number;
    warningCount: number;
  };
  typecheck: {
    status: 'passed' | 'failed' | 'skipped';
    durationMs: number;
    workspaces: CommandCheckResult[];
    astroErrors: number;
    astroWarnings: number;
    astroHints: number;
    astroHintFiles?: string[];
  };
  build: {
    status: 'passed' | 'failed' | 'skipped';
    durationMs: number;
    workspaces: CommandCheckResult[];
  };
  unitTests: {
    status: 'passed' | 'failed' | 'skipped';
    durationMs: number;
    totalFilesPassed: number;
    totalFilesFailed: number;
    totalTestsPassed: number;
    totalTestsFailed: number;
    totalTestsSkipped: number;
    workspaces: WorkspaceTestStats[];
  };
  e2e: {
    status: 'passed' | 'failed' | 'skipped';
    durationMs: number;
    testsPassed: number;
    testsFailed: number;
    testsSkipped: number;
    summary: string;
    errorExcerpt?: string;
  };
}

export interface BundleFileMetric {
  path: string;
  category: 'client_js' | 'client_css' | 'client_data_json' | 'worker_js' | 'static_asset';
  rawBytes: number;
  gzipBytes: number;
}

export interface BundleAudit {
  available: boolean;
  distDir: string;
  totalClientJsRawBytes: number;
  totalClientJsGzipBytes: number;
  largestClientChunk: BundleFileMetric | null;
  totalClientCssRawBytes: number;
  totalClientCssGzipBytes: number;
  totalClientDataJsonRawBytes?: number;
  totalClientDataJsonGzipBytes?: number;
  clientDataJsonCount?: number;
  topClientDataJsonAssets?: BundleFileMetric[];
  totalWorkerRawBytes: number;
  totalWorkerGzipBytes: number;
  largestWorkerChunk: BundleFileMetric | null;
  totalStaticAssetBytes: number;
  clientJsCount: number;
  clientCssCount: number;
  workerChunkCount: number;
  topClientJsChunks: BundleFileMetric[];
  topWorkerChunks: BundleFileMetric[];
  budgetBreaches: string[];
  workerNodeBuiltinLeaks: string[];
}

export interface ApiEndpointAudit {
  route: string;
  filePath: string;
  methods: string[];
  hasMutation: boolean;
  hasAuthOrOriginGuard: boolean;
  hasNoStoreOnMutation: boolean;
  hasSchemaValidation: boolean;
  issues: string[];
}

export interface PageContractAudit {
  route: string;
  filePath: string;
  usesBaseLayout: boolean;
  hasTitle: boolean;
  hasDescription: boolean;
  hasCanonicalPath: boolean;
  hasJsonLd: boolean;
  hasNoindex?: boolean;
  inSitemap: boolean;
  issues: string[];
}

export interface SubDomainRsiSnapshot {
  investorLife: {
    reportPresent: boolean;
    generatedAt: string | null;
    ageDays: number | null;
    fitnessScore: number | null;
    bottleneckCount: number;
    invariantErrorCount: number;
    confirmedRuleCount: number;
    cycleCount: number;
  };
  editorialWriting: {
    tasteProfilePresent: boolean;
    updatedAt: string | null;
    confirmedRuleCount: number;
    activeHypothesisCount: number;
    choiceLogCount: number;
    needsCompression: boolean;
  };
  pipelineRsi: {
    reportPresent: boolean;
    generatedAt: string | null;
    ageDays: number | null;
    healthScore: number | null;
    bottleneckCount: number;
    goldenAccuracyPct: number | null;
    styleRecallPct: number | null;
    promptWritingChoiceSharePct: number | null;
    pendingEditLogCount: number;
    cycleCount: number;
  };
  appRsi: {
    tastePresent: boolean;
    updatedAt: string | null;
    confirmedRuleCount: number;
    activeHypothesisCount: number;
    rejectedExperimentCount: number;
    cycleCount: number;
  };
}

export interface StaticAudit {
  routeInventory: {
    publicPages: PageContractAudit[];
    apiEndpoints: ApiEndpointAudit[];
    unguardedMutationApis: string[];
    missingNoStoreMutationApis: string[];
    missingSeoPages: string[];
  };
  securityHeaders: {
    headersFilePresent: boolean;
    hasGlobalSection: boolean;
    presentHeaders: string[];
    missingRecommendedHeaders: string[];
  };
  a11yAndDesign: {
    imagesMissingAlt: string[];
    buttonsMissingType: string[];
    unsafeBlankTargets: string[];
    aiSlopCallouts: string[];
    glassmorphismViolations: string[];
    monoHangulViolations: string[];
    rawMarkdownInGuides: string[];
    guideWritingViolations: string[];
  };
  codeHygiene: {
    sourceFileCount: number;
    tsIgnoreCount: number;
    tsExpectErrorCount: number;
    eslintDisableCount: number;
    totalSuppressions: number;
    skippedTestCount: number;
    focusedTestCount: number;
    todoCount: number;
    consoleLogInSrcCount: number;
    rawSetHtmlCount: number;
    oversizedFiles: Array<{ filePath: string; lines: number }>;
  };
  migrations: {
    count: number;
    monotonic: boolean;
    issues: string[];
  };
  subDomainRsi: SubDomainRsiSnapshot;
  editorialSchemasValid: boolean;
  editorialSchemaErrors: string[];
}

export interface ProdRouteCheck {
  path: string;
  expectedStatus: number;
  actualStatus: number | null;
  ok: boolean;
  ttfbMs: number | null;
  bytes: number;
  cacheControl: string | null;
  cfCacheStatus: string | null;
  seoIssues: string[];
  error?: string;
}

export interface ProdSecurityCheck {
  name: string;
  path: string;
  method: 'GET' | 'POST';
  expectedStatus: number;
  actualStatus: number | null;
  ok: boolean;
  error?: string;
}

export interface ProdMarketDataHealth {
  sectorFlowExpected: number;
  sectorFlowItemCount: number;
  sectorFlowStale: boolean;
  sectorFlowFetchedAt: string | null;
  sectorFlowAgeHours: number | null;
  forwardPeCount: number;
  trailingPeCount: number;
  marketPulseExpected: number;
  marketPulseItemCount: number;
  marketPulseStale: boolean;
  marketPulseFetchedAt: string | null;
  marketPulseAgeHours: number | null;
  warnings: string[];
}

export interface ProdProbeAudit {
  mode: 'live' | 'offline';
  baseUrl: string | null;
  checkedAt: string;
  routeChecks: ProdRouteCheck[];
  securityChecks: ProdSecurityCheck[];
  availabilityPct: number | null;
  avgTtfbMs: number | null;
  maxTtfbMs: number | null;
  securityHeadersPresent: string[];
  securityHeadersMissing: string[];
  sitemapUrlCount: number | null;
  marketDataHealth?: ProdMarketDataHealth | null;
  issues: string[];
}

export interface EngineeringAxisScore {
  id: EngineeringAxisId;
  label: string;
  score: number;
  maxScore: number;
  summary: string;
}

export interface EngineeringScoreBreakdown {
  totalScore: number;
  coreLocalScore: number;
  rawScore: number;
  rawMaxScore: number;
  evaluationMode: 'full' | 'local_with_e2e' | 'local_offline' | 'live_no_e2e';
  axes: EngineeringAxisScore[];
}

export interface DomainHealthRow {
  domain: AppDomainId;
  label: string;
  status: 'healthy' | 'attention' | 'at_risk';
  score: number;
  openIssues: number;
  highlights: string[];
  topIssue: string | null;
}

export interface EngineeringBottleneck {
  rank: number;
  id: string;
  domain: AppDomainId;
  axis: EngineeringAxisId;
  severity: BottleneckSeverity;
  impactScore: number;
  title: string;
  metric: string;
  evidence: string;
  recommendedAction: string;
  targetFiles: string[];
}

export interface EngineeringReportDelta {
  previousTimestamp: string;
  previousCommitSha: string | null;
  previousEvaluationMode: EngineeringScoreBreakdown['evaluationMode'];
  modeComparable: boolean;
  scoreDelta: number | null;
  coreLocalScoreDelta: number | null;
  clientJsGzipKbDelta: number | null;
  workerGzipKbDelta: number | null;
  suppressionDelta: number;
  bottleneckDelta: number;
  testsPassedDelta: number;
}

export interface EngineeringReport {
  schemaVersion: number;
  generatedAt: string;
  git: {
    branch: string | null;
    commitSha: string | null;
    dirty: boolean;
  };
  budgets: EngineeringBudgets;
  score: EngineeringScoreBreakdown;
  qualityGates: QualityGatesAudit;
  bundle: BundleAudit;
  staticAudit: StaticAudit;
  prodProbe: ProdProbeAudit;
  domainMatrix: DomainHealthRow[];
  topBottlenecks: EngineeringBottleneck[];
  deltaFromPrevious: EngineeringReportDelta | null;
}

export interface EngineeringHistoryEntry {
  id: string;
  timestamp: string;
  commitSha: string | null;
  branch: string | null;
  evaluationMode: EngineeringScoreBreakdown['evaluationMode'];
  totalScore: number;
  coreLocalScore: number | null;
  axisScores: Record<EngineeringAxisId, number>;
  testsPassed: number;
  testsFailed: number;
  e2eStatus: QualityGatesAudit['e2e']['status'];
  clientJsGzipKb: number | null;
  largestClientChunkGzipKb: number | null;
  clientDataJsonGzipKb?: number | null;
  workerGzipKb: number | null;
  totalSuppressions: number;
  bottleneckCount: number;
  prodAvailabilityPct: number | null;
  prodAvgTtfbMs: number | null;
}

export const EngineeringHistorySchema = z.object({
  version: z.number().int().min(1).default(1),
  entries: z.array(
    z.object({
      id: z.string(),
      timestamp: z.string(),
      commitSha: z.string().nullable(),
      branch: z.string().nullable(),
      evaluationMode: z.enum(['full', 'local_with_e2e', 'local_offline', 'live_no_e2e']),
      totalScore: z.number(),
      coreLocalScore: z.number().nullable().optional(),
      axisScores: z.record(z.string(), z.number()),
      testsPassed: z.number().int(),
      testsFailed: z.number().int(),
      e2eStatus: z.enum(['passed', 'failed', 'skipped']),
      clientJsGzipKb: z.number().nullable(),
      largestClientChunkGzipKb: z.number().nullable(),
      clientDataJsonGzipKb: z.number().nullable().optional(),
      workerGzipKb: z.number().nullable(),
      totalSuppressions: z.number().int(),
      bottleneckCount: z.number().int(),
      prodAvailabilityPct: z.number().nullable(),
      prodAvgTtfbMs: z.number().nullable(),
    }),
  ),
});

export const AppImprovementStepSchema = z
  .object({
    step: z.number().int().min(1).max(10),
    action: z.string().trim().min(5).max(300),
    targetFiles: z.array(z.string().trim().min(1)).min(1).max(12),
    verification: z.string().trim().min(3).max(200),
  })
  .strict();

export const AppImprovementProposalSchema = z
  .object({
    cycleGoal: z.string().trim().min(5).max(200),
    targetDomain: AppDomainIdSchema,
    targetAxes: z.array(EngineeringAxisIdSchema).min(1).max(4),
    bottleneckIds: z.array(z.string().trim().min(1)).min(1).max(6),
    rationale: z.string().trim().min(10).max(800),
    expectedMetricDeltas: z.array(z.string().trim().min(3).max(200)).min(1).max(6),
    steps: z.array(AppImprovementStepSchema).min(1).max(6),
    rollbackPlan: z.string().trim().min(5).max(400),
    antiRegressionChecks: z.array(z.string().trim().min(3).max(200)).min(1).max(8),
  })
  .strict();

export type AppImprovementProposal = z.infer<typeof AppImprovementProposalSchema>;

export interface AppHardGateResult {
  name:
    | 'workspace_lint'
    | 'workspace_typecheck'
    | 'workspace_tests'
    | 'workspace_build'
    | 'editorial_schemas'
    | 'domain_invariants'
    | 'anti_goodhart'
    | 'score_floor'
    | 'e2e_suite'
    | 'live_prod_probe'
    | 'investor_life_bridge'
    | 'pipeline_rsi_bridge';
  passed: boolean;
  skipped?: boolean;
  details: string[];
}

export interface AppHardGateSuiteResult {
  passed: boolean;
  gates: AppHardGateResult[];
  failureReasons: string[];
}
