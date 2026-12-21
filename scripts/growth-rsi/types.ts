import type { SectorCode } from '@second-order/shared';

export type GrowthBatch = 'Batch 1' | 'Batch 2' | 'Batch 3';

export type RoadmapPrimaryHub =
  | '/tools/us-stock-tax'
  | '/tools/tax-saving-accounts'
  | '/investor-life'
  | '/research';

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
  engineeringGuard: EngineeringGuardSnapshot;
  prodProbe: ProdGrowthProbeResult;
  adsenseMaturation: AdsenseMaturationAssessment;
  topBottlenecks: GrowthBottleneck[];
  nextAction: GrowthBottleneck | null;
  nextRoadmapTarget: RoadmapArticleSpec | null;
  deltaFromPrevious: GrowthReportDelta | null;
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
