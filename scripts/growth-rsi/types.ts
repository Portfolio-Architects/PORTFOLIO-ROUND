import type { SectorCode } from '@second-order/shared';

export type GrowthBatch = 'Batch 1' | 'Batch 2' | 'Batch 3';

export type RoadmapPrimaryHub =
  | '/tools/us-stock-tax'
  | '/tools/tax-saving-accounts'
  | '/tools/dividend-tax'
  | '/tools/us-etf-real-cost'
  | '/tools/productive-isa'
  | '/tools/dependent-1m-check'
  | '/tools/scenarios'
  | '/investor-life'
  | '/research';

export type EditorialTrack = 'industry' | 'perspective' | 'tools_faq';

export type GrowthExpansionCategory =
  | 'calculator'
  | 'scenario_cluster'
  | 'seasonal_keyword'
  | 'statute_freshness';

export type GrowthExpansionWave = 'Q1_WAVE_1' | 'Q1_WAVE_2' | 'ONGOING';

export interface GrowthExpansionBacklogItem {
  id: string;
  wave: GrowthExpansionWave;
  category: GrowthExpansionCategory;
  title: string;
  targetPath: string;
  primaryHub: RoadmapPrimaryHub;
  keywords: readonly string[];
  asOfDate: string;
  maxFreshnessDays: number;
  officialSource: string;
  seasonalWindow?: string;
}

export interface StatuteFreshnessWarning {
  id: string;
  title: string;
  targetPath: string;
  asOfDate: string;
  ageDays: number;
  maxFreshnessDays: number;
  officialSource: string;
}

export interface RoadmapArticleSpec {
  rank: number;
  code: string;
  batch: GrowthBatch;
  slug: string;
  sectorCode: SectorCode;
  primaryHub: RoadmapPrimaryHub;
  primaryKeyword: string;
  requiresCompanySync: boolean;
}

export interface CoreRouteProbe {
  path: string;
  status: number | null;
  ok: boolean;
  hasCanonical: boolean;
  hasJsonLd: boolean;
}

export interface PublishedBriefingAudit {
  slug: string;
  url: string;
  status: number | null;
  ok: boolean;
  readableCharCount: number;
  meets1500Chars: boolean;
  hasArticleJsonLd: boolean;
  hasArticleImage: boolean;
  hasContextualHubs: boolean;
  hasRawMarkdownLeak: boolean;
  rawMarkdownMatches: string[];
  publishedAt: string | null;
}

export interface DraftBriefingSummary {
  slug: string;
  title: string;
  sectorCode: string;
  readableCharCount: number;
  updatedAt: string;
  editorialTrack?: EditorialTrack;
}

export interface ProdGrowthProbeResult {
  mode: 'live' | 'offline';
  prodUrl: string;
  checkedAt: string;
  coreRoutes: CoreRouteProbe[];
  sitemapOk: boolean;
  sitemapHasStaticLastmod: boolean;
  rssOk: boolean;
  rssHasLastBuildDate: boolean;
  robotsOk: boolean;
  aboutHasMailto: boolean;
  aboutCoversCoreTools: boolean;
  privacyOk: boolean;
  hasNaverMeta: boolean;
  hasAdsenseMeta: boolean;
  adsTxtStatus: number | null;
  adminBlocked404: boolean;
  ingestBlocked401: boolean;
  publishedSlugs: string[];
  publishedAudits: PublishedBriefingAudit[];
  draftBriefings: DraftBriefingSummary[];
  draftStateSource: 'api' | 'unavailable' | 'offline';
}

export interface EngineeringGuardSnapshot {
  available: boolean;
  generatedAt: string | null;
  ageDays: number | null;
  totalScore: number | null;
  clientJsGzipKb: number | null;
  workerGzipKb: number | null;
  totalSuppressions: number | null;
  budgetBreaches: string[];
  passed: boolean;
  reasons: string[];
}

export interface GrowthAxisScore {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  summary: string;
}

export interface AdsenseGateItem {
  id: string;
  label: string;
  passed: boolean;
  status: 'pass' | 'fail' | 'pre_20_pending';
  detail: string;
}

export interface BatchProgressItem {
  published: number;
  draft: number;
  total: number;
}

export interface GrowthLeadingBreakdown {
  totalScore: number;
  maxScore: number;
  publishedCount: number;
  targetPublishedCount: number;
  draftPendingCount: number;
  batchProgress: Record<GrowthBatch, BatchProgressItem>;
  axes: GrowthAxisScore[];
  adsenseGates: AdsenseGateItem[];
}

export interface LowCtrCandidate {
  url: string;
  impressions: number;
  clicks: number;
  ctr: number;
  position: number;
}

export interface GrowthLaggingRawKpis {
  gscImpressions: number | null;
  gscClicks: number | null;
  gscCtr: number | null;
  gscPosition: number | null;
  activeGscPages: number | null;
  ga4KoreaUsers: number | null;
  ga4OrganicEngagedSessions: number | null;
  ga4CustomEvents: number | null;
}

export interface GrowthLaggingBreakdown {
  status: 'ok' | 'partial' | 'unavailable';
  days: number;
  totalScore: number | null;
  maxScore: number;
  rawKpis: GrowthLaggingRawKpis;
  axes: GrowthAxisScore[];
  lowCtrCandidates: LowCtrCandidate[];
  zeroImpressionTargets: string[];
  message?: string;
}

export type GrowthBottleneckPriority = 'P0' | 'P1' | 'P2' | 'P3' | 'P4';

export interface GrowthBottleneck {
  id: string;
  priority: GrowthBottleneckPriority;
  title: string;
  evidence: string;
  action: string;
  command?: string;
  previewPath?: string;
}

export interface GrowthHistoryEntry {
  timestamp: string;
  commitSha: string | null;
  leadingScore: number;
  laggingScore: number | null;
  publishedCount: number;
  draftPendingCount: number;
  gscImpressions: number | null;
  gscClicks: number | null;
  ga4KoreaUsers: number | null;
  topBottleneckId: string | null;
  topBottleneckPriority: GrowthBottleneckPriority | null;
  dau7dAvg?: number | null;
  naverSearchSessions?: number | null;
  outreachSessions?: number | null;
  threadsSessions?: number | null;
  toolInteractionEvents?: number | null;
  shareEvents?: number | null;
}

export interface GrowthReportDelta {
  previousTimestamp: string;
  leadingScoreDelta: number;
  laggingScoreDelta: number | null;
  publishedCountDelta: number;
  gscImpressionsDelta: number | null;
  gscClicksDelta: number | null;
}

export interface AdsenseMaturationTrustAudit {
  aboutUpdated: boolean;
  missingSourceUrlsFilled: boolean;
}

export interface AdsenseMaturationState {
  schemaVersion: 1;
  baselineDate: string;
  baselinePublishedCount: number;
  targetReviewWindow: string;
  siteQueryIndexedUrls: number;
  siteQueryCheckedAt: string | null;
  gscSubmittedBatches: string[];
  naverSubmittedAt: string | null;
  naturalShareLogs: string[];
  outreachPackLogs?: string[];
  reviewWindowDeferredReason?: string;
  trustAudit: AdsenseMaturationTrustAudit;
}

export interface AdsenseMaturationGate {
  id:
    | 'gate_google_indexed'
    | 'gate_sustained_cadence'
    | 'gate_trust_and_layer1'
    | 'gate_early_traction';
  label: string;
  passed: boolean;
  current: string;
  target: string;
}

export interface AdsenseMaturationAssessment {
  verdict: 'GO' | 'NO-GO';
  passedCount: number;
  totalCount: 4;
  targetReviewWindow: string;
  gates: AdsenseMaturationGate[];
  state: AdsenseMaturationState;
}

export type DauMilestoneStatus = 'achieved' | 'active' | 'missed' | 'upcoming' | 'unavailable';

export interface DauMilestoneItem {
  id: 'dau_10' | 'dau_30' | 'dau_60' | 'dau_100';
  label: string;
  targetDau: number;
  targetDate: string;
  status: DauMilestoneStatus;
  gap: number | null;
}

export interface DauChannelAttribution {
  googleSearch: {
    impressions: number | null;
    clicks: number | null;
    ctr: number | null;
    pageOneUrls: number | null;
    strikingDistanceUrls: number | null;
  };
  naverSearch: {
    sessions: number | null;
    activeUsers: number | null;
    engagedSessions: number | null;
    pcSessions: number | null;
    mobileSessions: number | null;
  };
  externalOutreach: {
    bridgeBlogSessions: number | null;
    stockCafeSessions: number | null;
    threadsSessions: number | null;
    otherExternalSessions: number | null;
    totalSessions: number | null;
    totalEngagedSessions: number | null;
    loggedPacksCount: number;
    loggedSharesCount: number;
  };
  toolAndShare: {
    toolEvents: number | null;
    shareEvents: number | null;
    totalCustomEvents: number | null;
    liveHubCount: number;
    targetHubCount: number;
  };
}

export interface DauObjectiveAssessment {
  targetDau: number;
  deadlineDate: string;
  asOfDate: string;
  daysRemaining: number;
  currentKoreaHuman7dAvgDau: number | null;
  progressPct: number;
  gapToTarget: number | null;
  status: 'achieved' | 'in_progress' | 'unavailable';
  milestones: DauMilestoneItem[];
  currentMilestone: DauMilestoneItem;
  channels: DauChannelAttribution;
  quickWinPages: LowCtrCandidate[];
  unindexedLiveUrls: string[];
  expiredStatutes: StatuteFreshnessWarning[];
}

export interface GrowthReport {
  schemaVersion: 1;
  generatedAt: string;
  prodUrl: string;
  days: number;
  offline: boolean;
  git: {
    branch: string | null;
    commitSha: string | null;
    dirty: boolean;
  };
  leading: GrowthLeadingBreakdown;
  lagging: GrowthLaggingBreakdown;
  dauObjective?: DauObjectiveAssessment;
  engineeringGuard: EngineeringGuardSnapshot;
  prodProbe: ProdGrowthProbeResult;
  adsenseMaturation: AdsenseMaturationAssessment;
  topBottlenecks: GrowthBottleneck[];
  nextAction: GrowthBottleneck | null;
  nextRoadmapTarget: RoadmapArticleSpec | null;
  deltaFromPrevious: GrowthReportDelta | null;
}

export interface OutreachComplianceItem {
  id: string;
  label: string;
  detail: string;
  required: true;
}

export interface BridgeBlogDraft {
  id: string;
  slug: string;
  hubPath: RoadmapPrimaryHub;
  title: string;
  targetKeywords: readonly string[];
  asOfDate: string;
  officialSource: string;
  utmUrl: string;
  ctaLabel: string;
  bodyMarkdown: string;
}

export interface StockCafeTrackAPack {
  title: string;
  targetQuestions: readonly string[];
  presetSummary: string;
  utmUrl: string;
  bodyMarkdown: string;
}

export interface StockCafeTrackBPack {
  title: string;
  targetQuestions: readonly string[];
  searchKeywords: readonly string[];
  bodyMarkdown: string;
}

export interface StockCafeTopicPack {
  id: string;
  slug: string;
  topicLabel: string;
  hubPath: RoadmapPrimaryHub;
  asOfDate: string;
  officialSource: string;
  trackALinkAllowed: StockCafeTrackAPack;
  trackBNoLink: StockCafeTrackBPack;
}

export interface OutreachFeedbackLoopPlan {
  recordMaturationCommands: readonly string[];
  ga4CheckCommands: readonly string[];
  metricsToReview: readonly string[];
  nextWeekOptimizationRule: string;
}

export interface WeeklyOutreachPack {
  schemaVersion: 1;
  weekNumber: number;
  weekCode: string;
  generatedDate: string;
  prodUrl: string;
  targetDeadline: string;
  northStarTargetDau: number;
  complianceChecklist: readonly OutreachComplianceItem[];
  excludedChannels: readonly string[];
  bridgeBlogDrafts: readonly BridgeBlogDraft[];
  stockCafePacks: readonly StockCafeTopicPack[];
  feedbackLoop: OutreachFeedbackLoopPlan;
}

export interface OutreachPackValidationResult {
  ok: boolean;
  errors: string[];
}

export interface DraftValidationIssue {
  gate: 'schema' | 'density' | 'style' | 'markdown_chart' | 'internal_links';
  severity: 'error' | 'warning';
  message: string;
  detail?: string;
}

export interface DraftValidationResult {
  ok: boolean;
  slug: string;
  title: string;
  readableCharCount: number;
  chartCount: number;
  tableCount: number;
  matchedHubs: string[];
  expectedHub: string | null;
  stylePenalty: number;
  highSeverityStyleCount: number;
  issues: DraftValidationIssue[];
}
