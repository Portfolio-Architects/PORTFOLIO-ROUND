import { listPublishedScenarios } from '../../apps/web/src/lib/scenarios/catalog.js';
import type { RemoteAnalyticsResult } from '../analytics/cli.js';
import {
  buildNaverSearchBreakdown,
  buildOutreachBreakdown,
  computeKoreaHuman7dAvgDau,
  summarizeToolAndShareEvents,
} from '../analytics/ga4-client.js';
import { findExpiredStatuteWatchItems, GROWTH_EXPANSION_BACKLOG } from './roadmap-catalog.js';
import type {
  AdsenseMaturationState,
  DauChannelAttribution,
  DauMilestoneItem,
  DauMilestoneStatus,
  DauObjectiveAssessment,
  GrowthExpansionBacklogItem,
  LowCtrCandidate,
  ProdGrowthProbeResult,
} from './types.js';

export const NORTH_STAR_TARGET_DAU = 100;
export const NORTH_STAR_DEADLINE_DATE = '2027-03-31';

export const LEGACY_CORE_INTERACTIVE_HUBS = [
  '/tools/us-stock-tax',
  '/tools/tax-saving-accounts',
  '/tools/dividend-tax',
  '/investor-life',
] as const;

export const Q1_WAVE1_INTERACTIVE_HUBS = [
  '/tools/us-etf-real-cost',
  '/tools/productive-isa',
  '/tools/dependent-1m-check',
  '/tools/scenarios',
] as const;

export const CORE_INTERACTIVE_HUBS = [
  ...LEGACY_CORE_INTERACTIVE_HUBS,
  ...Q1_WAVE1_INTERACTIVE_HUBS,
] as const;

export const DAU_MILESTONE_LADDER: ReadonlyArray<{
  id: DauMilestoneItem['id'];
  label: string;
  targetDau: number;
  targetDate: string;
}> = [
  {
    id: 'dau_10',
    label: '1월 중순 초기 점화',
    targetDau: 10,
    targetDate: '2027-01-15',
  },
  {
    id: 'dau_30',
    label: '2월 중순 안착과 애드센스 재진입',
    targetDau: 30,
    targetDate: '2027-02-15',
  },
  {
    id: 'dau_60',
    label: '3월 초 롱테일 색인 확산',
    targetDau: 60,
    targetDate: '2027-03-05',
  },
  {
    id: 'dau_100',
    label: '3월 말 DAU 100 돌파 검증',
    targetDau: 100,
    targetDate: '2027-03-31',
  },
] as const;

export function normalizeGrowthUrlPath(rawUrlOrPath: string): string {
  const trimmed = rawUrlOrPath.trim();
  if (!trimmed) return '';
  let pathname: string;
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      pathname = new URL(trimmed).pathname;
    } else {
      pathname = trimmed.split(/[?#]/, 1)[0] ?? '';
    }
  } catch {
    pathname = trimmed.split(/[?#]/, 1)[0] ?? '';
  }
  if (!pathname) return '';
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    // Keep raw pathname when percent-encoding is malformed
  }
  return pathname.replace(/\/+$/, '') || '/';
}

export function computeDaysRemaining(
  asOfDate: string,
  deadlineDate = NORTH_STAR_DEADLINE_DATE,
): number {
  const fromMs = Date.parse(`${asOfDate}T00:00:00Z`);
  const toMs = Date.parse(`${deadlineDate}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return 0;
  return Math.max(0, Math.ceil((toMs - fromMs) / 86_400_000));
}

export function extractGscQuickWinCandidates(
  analytics: RemoteAnalyticsResult | null,
  excludedUrls?: ReadonlySet<string>,
): LowCtrCandidate[] {
  if (!analytics || analytics.gsc.status !== 'ok' || !analytics.gsc.summary) return [];
  const results: LowCtrCandidate[] = [];
  for (const row of analytics.gsc.summary.topPages) {
    if (!row || !row.key) continue;
    if (excludedUrls?.has(row.key)) continue;
    if (row.impressions >= 5 && row.position >= 6 && row.position <= 25 && row.ctr < 0.05) {
      results.push({
        url: row.key,
        impressions: row.impressions,
        clicks: row.clicks,
        ctr: row.ctr,
        position: row.position,
      });
    }
  }
  return results.sort(
    (a, b) => b.impressions - a.impressions || a.position - b.position || a.url.localeCompare(b.url),
  );
}

export function findUnindexedLiveUrls(
  analytics: RemoteAnalyticsResult | null,
  prodProbe: ProdGrowthProbeResult,
): string[] {
  if (prodProbe.mode !== 'live' || !analytics || analytics.gsc.status !== 'ok' || !analytics.gsc.summary) {
    return [];
  }
  const activePathSet = new Set<string>();
  for (const row of analytics.gsc.summary.topPages) {
    if (row && row.impressions > 0) {
      const norm = normalizeGrowthUrlPath(row.key);
      if (norm) activePathSet.add(norm);
    }
  }

  const unindexed: string[] = [];
  const okRouteSet = new Set(prodProbe.coreRoutes.filter((r) => r.ok).map((r) => r.path));
  for (const hub of CORE_INTERACTIVE_HUBS) {
    if (okRouteSet.has(hub) && !activePathSet.has(hub)) {
      unindexed.push(hub);
    }
  }
  if (okRouteSet.has('/tools/scenarios')) {
    for (const scenario of listPublishedScenarios()) {
      const scenarioPath = normalizeGrowthUrlPath(scenario.canonicalPath);
      if (scenarioPath && !activePathSet.has(scenarioPath)) {
        unindexed.push(scenarioPath);
      }
    }
  }
  for (const slug of prodProbe.publishedSlugs) {
    const p = normalizeGrowthUrlPath(`/briefings/${slug}`);
    if (p && !activePathSet.has(p)) {
      unindexed.push(p);
    }
  }
  return unindexed;
}

export function hasRecentOutreachLog(
  state: AdsenseMaturationState | undefined,
  nowMs: number,
  windowDays = 7,
): boolean {
  if (!state) return false;
  const combined = [...(state.outreachPackLogs ?? []), ...state.naturalShareLogs];
  const cutoffMs = nowMs - windowDays * 86_400_000;
  for (const entry of combined) {
    const match = /^(\d{4}-\d{2}-\d{2})\b/.exec(entry.trim());
    if (!match) continue;
    const ts = Date.parse(`${match[1]}T00:00:00Z`);
    if (Number.isFinite(ts) && ts >= cutoffMs && ts <= nowMs + 86_400_000) {
      return true;
    }
  }
  return false;
}

function round1(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const rounded = Number(val.toFixed(1));
  return rounded === 0 ? 0 : rounded;
}

export function evaluateDauObjective(input: {
  analytics: RemoteAnalyticsResult | null;
  prodProbe: ProdGrowthProbeResult;
  maturationState: AdsenseMaturationState;
  excludedQuickWinUrls?: ReadonlySet<string>;
  backlogItems?: readonly GrowthExpansionBacklogItem[];
  nowMs?: number;
}): DauObjectiveAssessment {
  const nowMs = input.nowMs ?? Date.now();
  const asOfDate = new Date(nowMs).toISOString().slice(0, 10);
  const daysRemaining = computeDaysRemaining(asOfDate, NORTH_STAR_DEADLINE_DATE);

  const ga4Summary =
    input.analytics?.ga4.status === 'ok' ? (input.analytics.ga4.summary ?? null) : null;
  const gscSummary =
    input.analytics?.gsc.status === 'ok' ? (input.analytics.gsc.summary ?? null) : null;

  const currentDau: number | null = ga4Summary
    ? typeof ga4Summary.koreaHuman7dAvgDau === 'number' && Number.isFinite(ga4Summary.koreaHuman7dAvgDau)
      ? ga4Summary.koreaHuman7dAvgDau
      : computeKoreaHuman7dAvgDau({
          koreaDaily: ga4Summary.koreaDaily,
          koreaOverview: ga4Summary.korea.overview,
          days: ga4Summary.days,
          trafficQuality: ga4Summary.trafficQuality,
        })
    : null;

  const progressPct =
    currentDau !== null
      ? round1(Math.min(100, Math.max(0, (currentDau / NORTH_STAR_TARGET_DAU) * 100)))
      : 0;
  const gapToTarget =
    currentDau !== null ? Number(Math.max(0, NORTH_STAR_TARGET_DAU - currentDau).toFixed(2)) : null;

  let foundActive = false;
  const milestones: DauMilestoneItem[] = DAU_MILESTONE_LADDER.map((step) => {
    let status: DauMilestoneStatus;
    if (currentDau === null) {
      status = 'unavailable';
    } else if (currentDau >= step.targetDau) {
      status = 'achieved';
    } else if (asOfDate > step.targetDate) {
      status = 'missed';
    } else if (!foundActive) {
      foundActive = true;
      status = 'active';
    } else {
      status = 'upcoming';
    }
    return {
      ...step,
      status,
      gap:
        currentDau !== null ? Number(Math.max(0, step.targetDau - currentDau).toFixed(2)) : null,
    };
  });

  const currentMilestone =
    milestones.find((m) => m.status === 'active') ??
    milestones.find((m) => m.status === 'missed') ??
    milestones.find((m) => m.status === 'unavailable' && asOfDate <= m.targetDate) ??
    milestones[milestones.length - 1]!;

  const naverBreakdown = ga4Summary
    ? (ga4Summary.naverSearchBreakdown ??
      buildNaverSearchBreakdown(ga4Summary.koreaReferrers, ga4Summary.sources))
    : null;
  const outreachBreakdown = ga4Summary
    ? (ga4Summary.outreachBreakdown ??
      buildOutreachBreakdown(ga4Summary.koreaReferrers, ga4Summary.sources))
    : null;
  const eventSummary = ga4Summary
    ? {
        tool:
          ga4Summary.toolInteractionEvents ??
          summarizeToolAndShareEvents(ga4Summary.roundCustomEvents).toolInteractionEvents,
        share:
          ga4Summary.shareEvents ??
          summarizeToolAndShareEvents(ga4Summary.roundCustomEvents).shareEvents,
      }
    : null;

  const pageOneUrls = gscSummary
    ? gscSummary.topPages.filter((p) => p.impressions > 0 && p.position > 0 && p.position <= 10).length
    : null;
  const strikingDistanceUrls = gscSummary
    ? gscSummary.topPages.filter((p) => p.impressions > 0 && p.position >= 6 && p.position <= 25).length
    : null;

  const okCorePaths = new Set(input.prodProbe.coreRoutes.filter((r) => r.ok).map((r) => r.path));
  const liveHubCount = CORE_INTERACTIVE_HUBS.filter((hub) => okCorePaths.has(hub)).length;

  const channels: DauChannelAttribution = {
    googleSearch: {
      impressions: gscSummary ? gscSummary.totals.impressions : null,
      clicks: gscSummary ? gscSummary.totals.clicks : null,
      ctr: gscSummary ? gscSummary.totals.ctr : null,
      pageOneUrls,
      strikingDistanceUrls,
    },
    naverSearch: {
      sessions: naverBreakdown ? naverBreakdown.sessions : null,
      activeUsers: naverBreakdown ? naverBreakdown.activeUsers : null,
      engagedSessions: naverBreakdown ? naverBreakdown.engagedSessions : null,
      pcSessions: naverBreakdown ? naverBreakdown.pcSearch.sessions : null,
      mobileSessions: naverBreakdown ? naverBreakdown.mobileSearch.sessions : null,
    },
    externalOutreach: {
      bridgeBlogSessions: outreachBreakdown ? outreachBreakdown.bridge_blog.sessions : null,
      stockCafeSessions: outreachBreakdown ? outreachBreakdown.stock_cafe.sessions : null,
      threadsSessions: outreachBreakdown ? (outreachBreakdown.threads?.sessions ?? 0) : null,
      otherExternalSessions: outreachBreakdown ? outreachBreakdown.other_external.sessions : null,
      totalSessions: outreachBreakdown ? outreachBreakdown.total.sessions : null,
      totalEngagedSessions: outreachBreakdown ? outreachBreakdown.total.engagedSessions : null,
      loggedPacksCount: input.maturationState.outreachPackLogs?.length ?? 0,
      loggedSharesCount: input.maturationState.naturalShareLogs.length,
    },
    toolAndShare: {
      toolEvents: eventSummary ? eventSummary.tool.totalEvents : null,
      shareEvents: eventSummary ? eventSummary.share.totalEvents : null,
      totalCustomEvents: ga4Summary
        ? ga4Summary.roundCustomEvents.reduce((sum, e) => sum + e.eventCount, 0)
        : null,
      liveHubCount,
      targetHubCount: CORE_INTERACTIVE_HUBS.length,
    },
  };

  const quickWinPages = extractGscQuickWinCandidates(input.analytics, input.excludedQuickWinUrls);
  const unindexedLiveUrls = findUnindexedLiveUrls(input.analytics, input.prodProbe);
  const expiredStatutes = findExpiredStatuteWatchItems(
    input.backlogItems ?? GROWTH_EXPANSION_BACKLOG,
    nowMs,
  );

  return {
    targetDau: NORTH_STAR_TARGET_DAU,
    deadlineDate: NORTH_STAR_DEADLINE_DATE,
    asOfDate,
    daysRemaining,
    currentKoreaHuman7dAvgDau: currentDau,
    progressPct,
    gapToTarget,
    status:
      currentDau === null
        ? 'unavailable'
        : currentDau >= NORTH_STAR_TARGET_DAU
          ? 'achieved'
          : 'in_progress',
    milestones,
    currentMilestone,
    channels,
    quickWinPages,
    unindexedLiveUrls,
    expiredStatutes,
  };
}
