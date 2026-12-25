import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { RemoteAnalyticsResult } from '../analytics/cli.js';
import { runRemoteAnalytics } from '../analytics/cli.js';
import { selectGrowthBottlenecks, type GscMissingLiveUrl } from './bottlenecks.js';
import { evaluateAdsenseMaturation, loadMaturationState } from './maturation.js';
import { collectProdGrowthProbe, normalizeProdBaseUrl } from './prod-growth-probe.js';
import { EVERGREEN_ROADMAP_CATALOG, pickNextRoadmapTarget } from './roadmap-catalog.js';
import type {
  AdsenseGateItem,
  AdsenseMaturationState,
  BatchProgressItem,
  EngineeringGuardSnapshot,
  GrowthAxisScore,
  GrowthBatch,
  GrowthHistoryEntry,
  GrowthLaggingBreakdown,
  GrowthLeadingBreakdown,
  GrowthReport,
  GrowthReportDelta,
  LowCtrCandidate,
  ProdGrowthProbeResult,
  PublishedBriefingAudit,
} from './types.js';

export { selectGrowthBottlenecks, type GscMissingLiveUrl };

const TARGET_PUBLISHED_COUNT = 20;
const MAX_ENGINEERING_REPORT_AGE_DAYS = 14;
const MIN_ENGINEERING_SCORE = 97;
const DEFAULT_MAX_CLIENT_JS_KB = 460;
const DEFAULT_MAX_WORKER_KB = 690;
const CORE_INTERACTIVE_HUBS = [
  '/tools/us-stock-tax',
  '/tools/tax-saving-accounts',
  '/tools/dividend-tax',
  '/investor-life',
] as const;

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const rounded = Number(val.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

function logScaleScore(value: number, target: number, maxPoints: number): number {
  if (!Number.isFinite(value) || value <= 0 || target <= 0 || maxPoints <= 0) return 0;
  const ratio = Math.min(1, Math.log10(1 + value) / Math.log10(1 + target));
  return round2(clamp(maxPoints * ratio, 0, maxPoints));
}

export function loadEngineeringGuardSnapshot(
  repoRoot: string,
  nowMs = Date.now(),
): EngineeringGuardSnapshot {
  const reportPath = path.join(repoRoot, 'editorial', 'engineering-reports', 'latest-report.json');
  if (!fs.existsSync(reportPath)) {
    return {
      available: false,
      generatedAt: null,
      ageDays: null,
      totalScore: null,
      clientJsGzipKb: null,
      workerGzipKb: null,
      totalSuppressions: null,
      budgetBreaches: [],
      passed: false,
      reasons: ['editorial/engineering-reports/latest-report.json 파일이 없습니다.'],
    };
  }

  try {
    const raw = JSON.parse(fs.readFileSync(reportPath, 'utf-8')) as {
      generatedAt?: string;
      budgets?: {
        bundle?: {
          maxTotalClientJsGzipKb?: number;
          maxWorkerBundleGzipKb?: number;
        };
      };
      score?: { totalScore?: number };
      bundle?: {
        totalClientJsGzipBytes?: number;
        totalWorkerGzipBytes?: number;
        budgetBreaches?: string[];
      };
      staticAudit?: { codeHygiene?: { totalSuppressions?: number } };
    };
    const maxClientJsKb =
      typeof raw.budgets?.bundle?.maxTotalClientJsGzipKb === 'number' &&
      Number.isFinite(raw.budgets.bundle.maxTotalClientJsGzipKb) &&
      raw.budgets.bundle.maxTotalClientJsGzipKb > 0
        ? raw.budgets.bundle.maxTotalClientJsGzipKb
        : DEFAULT_MAX_CLIENT_JS_KB;
    const maxWorkerKb =
      typeof raw.budgets?.bundle?.maxWorkerBundleGzipKb === 'number' &&
      Number.isFinite(raw.budgets.bundle.maxWorkerBundleGzipKb) &&
      raw.budgets.bundle.maxWorkerBundleGzipKb > 0
        ? raw.budgets.bundle.maxWorkerBundleGzipKb
        : DEFAULT_MAX_WORKER_KB;
    const generatedAt = typeof raw.generatedAt === 'string' ? raw.generatedAt : null;
    const parsedTs = generatedAt ? Date.parse(generatedAt) : Number.NaN;
    const ageDays = Number.isFinite(parsedTs)
      ? Math.max(0, round2((nowMs - parsedTs) / 86_400_000))
      : null;
    const totalScore =
      typeof raw.score?.totalScore === 'number' && Number.isFinite(raw.score.totalScore)
        ? raw.score.totalScore
        : null;
    const clientJsGzipKb =
      typeof raw.bundle?.totalClientJsGzipBytes === 'number'
        ? round2(raw.bundle.totalClientJsGzipBytes / 1024)
        : null;
    const workerGzipKb =
      typeof raw.bundle?.totalWorkerGzipBytes === 'number'
        ? round2(raw.bundle.totalWorkerGzipBytes / 1024)
        : null;
    const totalSuppressions =
      typeof raw.staticAudit?.codeHygiene?.totalSuppressions === 'number'
        ? raw.staticAudit.codeHygiene.totalSuppressions
        : null;
    const budgetBreaches = Array.isArray(raw.bundle?.budgetBreaches)
      ? raw.bundle.budgetBreaches.map(String)
      : [];

    const reasons: string[] = [];
    if (totalScore === null || totalScore < MIN_ENGINEERING_SCORE) {
      reasons.push(`app-rsi 점수 ${totalScore ?? 'N/A'} < ${MIN_ENGINEERING_SCORE}`);
    }
    if (clientJsGzipKb === null || clientJsGzipKb > maxClientJsKb) {
      reasons.push(`클라이언트 JS ${clientJsGzipKb ?? 'N/A'}KB > ${maxClientJsKb}KB`);
    }
    if (workerGzipKb === null || workerGzipKb > maxWorkerKb) {
      reasons.push(`워커 번들 ${workerGzipKb ?? 'N/A'}KB > ${maxWorkerKb}KB`);
    }
    if (totalSuppressions === null || totalSuppressions !== 0) {
      reasons.push(`억제 주석 ${totalSuppressions ?? 'N/A'}건`);
    }
    if (ageDays === null || ageDays > MAX_ENGINEERING_REPORT_AGE_DAYS) {
      reasons.push(`엔지니어링 리포트 경과일 ${ageDays ?? 'N/A'}일 > ${MAX_ENGINEERING_REPORT_AGE_DAYS}일`);
    }
    if (budgetBreaches.length > 0) {
      reasons.push(`예산 초과: ${budgetBreaches.join('; ')}`);
    }

    return {
      available: true,
      generatedAt,
      ageDays,
      totalScore,
      clientJsGzipKb,
      workerGzipKb,
      totalSuppressions,
      budgetBreaches,
      passed: reasons.length === 0,
      reasons,
    };
  } catch (err) {
    return {
      available: false,
      generatedAt: null,
      ageDays: null,
      totalScore: null,
      clientJsGzipKb: null,
      workerGzipKb: null,
      totalSuppressions: null,
      budgetBreaches: [],
      passed: false,
      reasons: [`엔지니어링 리포트 파싱 실패: ${err instanceof Error ? err.message : String(err)}`],
    };
  }
}

export function computeLeadingScore(input: {
  prodProbe: ProdGrowthProbeResult;
  engineeringGuard: EngineeringGuardSnapshot;
}): GrowthLeadingBreakdown {
  const { prodProbe, engineeringGuard } = input;
  const publishedSet = new Set(prodProbe.publishedSlugs);
  const draftSet = new Set(prodProbe.draftBriefings.map((d) => d.slug));

  const publishedCount = prodProbe.publishedSlugs.length;
  const draftPendingCount = prodProbe.draftBriefings.length;

  const batchProgress: Record<GrowthBatch, BatchProgressItem> = {
    'Batch 1': { published: 0, draft: 0, total: 0 },
    'Batch 2': { published: 0, draft: 0, total: 0 },
    'Batch 3': { published: 0, draft: 0, total: 0 },
  };
  for (const spec of EVERGREEN_ROADMAP_CATALOG) {
    const bucket = batchProgress[spec.batch];
    bucket.total += 1;
    if (publishedSet.has(spec.slug)) bucket.published += 1;
    else if (draftSet.has(spec.slug)) bucket.draft += 1;
  }

  // Axis 1: Content Volume Progress (40 pts) — Anti-Goodhart: drafts count for 0 pts
  const volumeScore = round2(40 * Math.min(1, publishedCount / TARGET_PUBLISHED_COUNT));

  // Axis 2: Published Content Quality & Density (20 pts)
  let qualityScore = 0;
  let qualitySummary = '발행 브리핑 없음 (0/20)';
  if (prodProbe.publishedAudits.length > 0) {
    const n = prodProbe.publishedAudits.length;
    const densityPass = prodProbe.publishedAudits.filter((a) => a.ok && a.meets1500Chars).length;
    const schemaHubPass = prodProbe.publishedAudits.filter(
      (a) => a.ok && a.hasArticleJsonLd && a.hasArticleImage && a.hasContextualHubs,
    ).length;
    const leakCount = prodProbe.publishedAudits.filter((a) => a.hasRawMarkdownLeak).length;
    const densityPts = (densityPass / n) * 8;
    const schemaHubPts = (schemaHubPass / n) * 6;
    const leakPts = Math.max(0, 6 - leakCount * 2);
    qualityScore = round2(clamp(densityPts + schemaHubPts + leakPts, 0, 20));
    qualitySummary = `1,500자+ ${densityPass}/${n}, Article+허브 ${schemaHubPass}/${n}, 마크다운 누출 ${leakCount}건`;
  }

  // Axis 3: AdSense Readiness Gates (25 pts = 5 x 5 pts)
  // Anti-Goodhart: unset adsense meta / ads.txt stay 0 pts even before 20 articles
  const allCoreSeoOk =
    prodProbe.mode === 'live' &&
    prodProbe.coreRoutes.length > 0 &&
    prodProbe.coreRoutes.every((r) => r.ok && r.hasCanonical && r.hasJsonLd) &&
    prodProbe.robotsOk &&
    prodProbe.sitemapOk &&
    prodProbe.sitemapHasStaticLastmod &&
    prodProbe.rssOk &&
    prodProbe.rssHasLastBuildDate &&
    prodProbe.publishedAudits.every((a) => a.ok && a.hasArticleJsonLd);

  const pre20 = publishedCount < TARGET_PUBLISHED_COUNT;
  const adsenseGates: AdsenseGateItem[] = [
    {
      id: 'core_seo_crawlers',
      label: '핵심 공개 9경로 SEO·sitemap lastmod·rss',
      passed: allCoreSeoOk,
      status: allCoreSeoOk ? 'pass' : 'fail',
      detail: allCoreSeoOk
        ? '핵심 경로·canonical·JSON-LD·sitemap·RSS 정상'
        : prodProbe.mode === 'offline'
          ? '오프라인 모드(미측정)'
          : '일부 핵심 경로 SEO 또는 sitemap/RSS 항목 누락',
    },
    {
      id: 'about_contact_email',
      label: '/about 운영 문의 mailto 이메일',
      passed: prodProbe.aboutHasMailto,
      status: prodProbe.aboutHasMailto ? 'pass' : 'fail',
      detail: prodProbe.aboutHasMailto
        ? '유효한 mailto 링크 확인'
        : 'D1 site_texts.about.contact_email 미설정',
    },
    {
      id: 'privacy_and_naver',
      label: '/privacy 200 + 네이버 인증 메타',
      passed: prodProbe.privacyOk && prodProbe.hasNaverMeta,
      status: prodProbe.privacyOk && prodProbe.hasNaverMeta ? 'pass' : 'fail',
      detail:
        prodProbe.privacyOk && prodProbe.hasNaverMeta
          ? '/privacy 정상 + naver-site-verification 확인'
          : `privacy=${prodProbe.privacyOk ? '200' : 'fail'}, naver=${prodProbe.hasNaverMeta ? 'present' : 'missing'}`,
    },
    {
      id: 'adsense_account_meta',
      label: 'google-adsense-account 메타',
      passed: prodProbe.hasAdsenseMeta,
      status: prodProbe.hasAdsenseMeta ? 'pass' : pre20 ? 'pre_20_pending' : 'fail',
      detail: prodProbe.hasAdsenseMeta
        ? 'google-adsense-account 메타 확인'
        : pre20
          ? '20편 달성 후 D1 ads.adsense_client 설정 예정 (0점 유지)'
          : 'D1 ads.adsense_client 설정 필요',
    },
    {
      id: 'ads_txt_200',
      label: '/ads.txt HTTP 200',
      passed: prodProbe.adsTxtStatus === 200,
      status: prodProbe.adsTxtStatus === 200 ? 'pass' : pre20 ? 'pre_20_pending' : 'fail',
      detail:
        prodProbe.adsTxtStatus === 200
          ? '/ads.txt 200 OK'
          : pre20
            ? `현재 HTTP ${prodProbe.adsTxtStatus ?? 'N/A'}, 20편 달성 후 D1 ads.ads_txt 설정 예정 (0점 유지)`
            : `현재 HTTP ${prodProbe.adsTxtStatus ?? 'N/A'}, D1 ads.ads_txt 설정 필요`,
    },
  ];
  const adsenseScore = adsenseGates.filter((g) => g.passed).length * 5;

  // Axis 4: Technical & Security Regression Guard (15 pts = 8 live + 7 app-rsi)
  let liveGuardPts = 0;
  if (prodProbe.mode === 'live') {
    const routesAvail =
      prodProbe.coreRoutes.length > 0 && prodProbe.coreRoutes.every((r) => r.ok);
    if (routesAvail) liveGuardPts += 4;
    if (prodProbe.adminBlocked404) liveGuardPts += 2;
    if (prodProbe.ingestBlocked401) liveGuardPts += 2;
  }
  const engGuardPts = engineeringGuard.passed ? 7 : 0;
  const technicalScore = round2(clamp(liveGuardPts + engGuardPts, 0, 15));

  const axes: GrowthAxisScore[] = [
    {
      id: 'content_volume',
      label: '콘텐츠 볼륨 진도',
      score: volumeScore,
      maxScore: 40,
      summary: `발행 ${publishedCount}/${TARGET_PUBLISHED_COUNT}편 (초안 대기 ${draftPendingCount}편은 0점)`,
    },
    {
      id: 'content_quality',
      label: '발행 콘텐츠 품질·밀도',
      score: qualityScore,
      maxScore: 20,
      summary: qualitySummary,
    },
    {
      id: 'adsense_readiness',
      label: '애드센스 준비도 게이트',
      score: adsenseScore,
      maxScore: 25,
      summary: `${adsenseGates.filter((g) => g.passed).length}/5 통과`,
    },
    {
      id: 'technical_guard',
      label: '기술·보안 회귀 가드',
      score: technicalScore,
      maxScore: 15,
      summary: `라이브 가드 ${liveGuardPts}/8, app-rsi 가드 ${engGuardPts}/7 (${engineeringGuard.totalScore ?? 'N/A'}점)`,
    },
  ];

  const totalScore = round2(clamp(axes.reduce((sum, a) => sum + a.score, 0), 0, 100));
  return {
    totalScore,
    maxScore: 100,
    publishedCount,
    targetPublishedCount: TARGET_PUBLISHED_COUNT,
    draftPendingCount,
    batchProgress,
    axes,
    adsenseGates,
  };
}

function normalizeUrlToPath(rawUrlOrPath: string): string {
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

export function computeLaggingScore(input: {
  analytics: RemoteAnalyticsResult | null;
  days: number;
  publishedAudits: readonly PublishedBriefingAudit[];
  nowMs?: number;
  unavailableReason?: string;
}): GrowthLaggingBreakdown {
  const { analytics, days, publishedAudits } = input;
  const nowMs = input.nowMs ?? Date.now();
  const emptyRaw = {
    gscImpressions: null,
    gscClicks: null,
    gscCtr: null,
    gscPosition: null,
    activeGscPages: null,
    ga4KoreaUsers: null,
    ga4OrganicEngagedSessions: null,
    ga4CustomEvents: null,
  };

  if (!analytics) {
    return {
      status: 'unavailable',
      days,
      totalScore: null,
      maxScore: 100,
      rawKpis: emptyRaw,
      axes: [],
      lowCtrCandidates: [],
      zeroImpressionTargets: [],
      message: input.unavailableReason ?? 'GSC/GA4 오프라인 또는 자격증명 미설정',
    };
  }

  const gscOk = analytics.gsc.status === 'ok' && Boolean(analytics.gsc.summary);
  const ga4Ok = analytics.ga4.status === 'ok' && Boolean(analytics.ga4.summary);
  if (!gscOk && !ga4Ok) {
    return {
      status: 'unavailable',
      days,
      totalScore: null,
      maxScore: 100,
      rawKpis: emptyRaw,
      axes: [],
      lowCtrCandidates: [],
      zeroImpressionTargets: [],
      message: `GA4=${analytics.ga4.status}, GSC=${analytics.gsc.status}`,
    };
  }

  const gscSummary = gscOk ? analytics.gsc.summary! : null;
  const ga4Summary = ga4Ok ? analytics.ga4.summary! : null;

  const gscImpressions = gscSummary ? gscSummary.totals.impressions : null;
  const gscClicks = gscSummary ? gscSummary.totals.clicks : null;
  const gscCtr = gscSummary ? gscSummary.totals.ctr : null;
  const gscPosition = gscSummary ? gscSummary.totals.position : null;

  const impressionPathSet = new Set<string>();
  const lowCtrCandidates: LowCtrCandidate[] = [];
  const isEarlyStageImpressions = (gscImpressions ?? 0) < 500;
  const minLowCtrImpressions = isEarlyStageImpressions ? 8 : 30;
  const maxLowCtrPosition = isEarlyStageImpressions ? 15 : 20;
  if (gscSummary) {
    for (const row of gscSummary.topPages) {
      const normalizedPath = normalizeUrlToPath(row.key);
      if (!normalizedPath) continue;
      if (row.impressions > 0) impressionPathSet.add(normalizedPath);
      if (
        row.impressions >= minLowCtrImpressions &&
        row.ctr < 0.02 &&
        row.position > 0 &&
        row.position <= maxLowCtrPosition
      ) {
        lowCtrCandidates.push({
          url: row.key,
          impressions: row.impressions,
          clicks: row.clicks,
          ctr: row.ctr,
          position: row.position,
        });
      }
    }
    lowCtrCandidates.sort((a, b) => b.impressions - a.impressions || a.ctr - b.ctr);
  }
  const activeGscPages = gscSummary ? impressionPathSet.size : null;

  const ga4KoreaUsers = ga4Summary ? ga4Summary.korea.overview.activeUsers : null;
  const organicRow = ga4Summary?.channels.find(
    (c) => c.channel.trim().toLowerCase() === 'organic search',
  );
  const ga4OrganicEngagedSessions = ga4Summary ? (organicRow?.engagedSessions ?? 0) : null;
  const ga4CustomEvents = ga4Summary
    ? ga4Summary.roundCustomEvents.reduce((sum, e) => sum + e.eventCount, 0)
    : null;

  const axes: GrowthAxisScore[] = [
    {
      id: 'gsc_impressions',
      label: 'GSC 노출량',
      score: gscImpressions !== null ? logScaleScore(gscImpressions, 1000, 25) : 0,
      maxScore: 25,
      summary: gscImpressions !== null ? `${gscImpressions} / 목표 1,000` : '미측정',
    },
    {
      id: 'gsc_clicks',
      label: 'GSC 클릭량',
      score: gscClicks !== null ? logScaleScore(gscClicks, 50, 20) : 0,
      maxScore: 20,
      summary: gscClicks !== null ? `${gscClicks} / 목표 50` : '미측정',
    },
    {
      id: 'gsc_url_spread',
      label: 'GSC 노출 URL 분산',
      score: activeGscPages !== null ? round2(10 * Math.min(1, activeGscPages / 10)) : 0,
      maxScore: 10,
      summary: activeGscPages !== null ? `${activeGscPages} URL / 목표 10` : '미측정',
    },
    {
      id: 'ga4_korea_users',
      label: 'GA4 한국 실유저',
      score: ga4KoreaUsers !== null ? logScaleScore(ga4KoreaUsers, 100, 20) : 0,
      maxScore: 20,
      summary: ga4KoreaUsers !== null ? `${ga4KoreaUsers}명 / 목표 100명` : '미측정',
    },
    {
      id: 'ga4_organic_engaged',
      label: 'GA4 오가닉 참여 세션',
      score:
        ga4OrganicEngagedSessions !== null
          ? logScaleScore(ga4OrganicEngagedSessions, 50, 15)
          : 0,
      maxScore: 15,
      summary:
        ga4OrganicEngagedSessions !== null
          ? `${ga4OrganicEngagedSessions}세션 / 목표 50세션`
          : '미측정',
    },
    {
      id: 'ga4_custom_events',
      label: 'GA4 도구·공유·인생 이벤트',
      score: ga4CustomEvents !== null ? logScaleScore(ga4CustomEvents, 100, 10) : 0,
      maxScore: 10,
      summary: ga4CustomEvents !== null ? `${ga4CustomEvents}건 / 목표 100건` : '미측정',
    },
  ];

  const zeroImpressionTargets: string[] = [];
  if (gscSummary) {
    for (const hub of CORE_INTERACTIVE_HUBS) {
      if (!impressionPathSet.has(hub)) {
        zeroImpressionTargets.push(hub);
      }
    }
    const fourteenDaysMs = 14 * 86_400_000;
    for (const audit of publishedAudits) {
      if (!audit.publishedAt) continue;
      const pubMs = Date.parse(audit.publishedAt);
      if (!Number.isFinite(pubMs) || nowMs - pubMs < fourteenDaysMs) continue;
      const decodedPath = normalizeUrlToPath(`/briefings/${audit.slug}`);
      const articlePath = `/briefings/${encodeURIComponent(audit.slug)}`;
      if (!impressionPathSet.has(decodedPath) && !impressionPathSet.has(articlePath)) {
        zeroImpressionTargets.push(`/briefings/${audit.slug}`);
      }
    }
  }

  const totalScore = round2(clamp(axes.reduce((sum, a) => sum + a.score, 0), 0, 100));
  return {
    status: gscOk && ga4Ok ? 'ok' : 'partial',
    days,
    totalScore,
    maxScore: 100,
    rawKpis: {
      gscImpressions,
      gscClicks,
      gscCtr,
      gscPosition,
      activeGscPages,
      ga4KoreaUsers,
      ga4OrganicEngagedSessions,
      ga4CustomEvents,
    },
    axes,
    lowCtrCandidates,
    zeroImpressionTargets,
    ...(gscOk && ga4Ok
      ? {}
      : { message: `부분 수집: GA4=${analytics.ga4.status}, GSC=${analytics.gsc.status}` }),
  };
}

function readGitMetadata(repoRoot: string): GrowthReport['git'] {
  const runGit = (args: string[]): string | null => {
    try {
      const res = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf-8', timeout: 5_000 });
      if (res.status !== 0) return null;
      return (res.stdout ?? '').trim() || null;
    } catch {
      return null;
    }
  };
  const statusOut = runGit(['status', '--porcelain']);
  return {
    branch: runGit(['rev-parse', '--abbrev-ref', 'HEAD']),
    commitSha: runGit(['rev-parse', '--short', 'HEAD']),
    dirty: Boolean(statusOut && statusOut.length > 0),
  };
}

export function computeGrowthDelta(
  leading: GrowthLeadingBreakdown,
  lagging: GrowthLaggingBreakdown,
  history: readonly GrowthHistoryEntry[],
): GrowthReportDelta | null {
  if (history.length === 0) return null;
  const prev = history[history.length - 1]!;
  return {
    previousTimestamp: prev.timestamp,
    leadingScoreDelta: round2(leading.totalScore - prev.leadingScore),
    laggingScoreDelta:
      lagging.totalScore !== null && prev.laggingScore !== null
        ? round2(lagging.totalScore - prev.laggingScore)
        : null,
    publishedCountDelta: leading.publishedCount - prev.publishedCount,
    gscImpressionsDelta:
      lagging.rawKpis.gscImpressions !== null && prev.gscImpressions !== null
        ? lagging.rawKpis.gscImpressions - prev.gscImpressions
        : null,
    gscClicksDelta:
      lagging.rawKpis.gscClicks !== null && prev.gscClicks !== null
        ? lagging.rawKpis.gscClicks - prev.gscClicks
        : null,
  };
}

export interface EvaluateGrowthRsiOptions {
  repoRoot: string;
  prodUrl?: string;
  days?: number;
  offline?: boolean;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  history?: readonly GrowthHistoryEntry[];
  prodProbeOverride?: ProdGrowthProbeResult;
  analyticsOverride?: RemoteAnalyticsResult | null;
  maturationStateOverride?: AdsenseMaturationState;
}

export function findGscExposedMissingUrls(
  analytics: RemoteAnalyticsResult | null,
  prodProbe: ProdGrowthProbeResult,
): GscMissingLiveUrl[] {
  if (
    prodProbe.mode !== 'live' ||
    !prodProbe.sitemapOk ||
    !analytics ||
    analytics.gsc.status !== 'ok' ||
    !analytics.gsc.summary
  ) {
    return [];
  }
  const liveBriefingPaths = new Set(
    prodProbe.publishedSlugs.map((slug) => normalizeUrlToPath(`/briefings/${slug}`)),
  );
  const failedCorePaths = new Set(
    prodProbe.coreRoutes.filter((r) => !r.ok).map((r) => normalizeUrlToPath(r.path)),
  );
  const byPath = new Map<string, GscMissingLiveUrl>();
  for (const row of analytics.gsc.summary.topPages) {
    if (!row || row.impressions <= 0) continue;
    const normPath = normalizeUrlToPath(row.key);
    if (!normPath) continue;
    const isMissingBriefing =
      normPath.startsWith('/briefings/') && !liveBriefingPaths.has(normPath);
    const isDownCoreRoute = failedCorePaths.has(normPath);
    if (!isMissingBriefing && !isDownCoreRoute) continue;
    const existing = byPath.get(normPath);
    if (!existing || row.impressions > existing.impressions) {
      byPath.set(normPath, {
        url: row.key,
        path: normPath,
        impressions: row.impressions,
        clicks: row.clicks,
        position: row.position,
      });
    }
  }
  return Array.from(byPath.values()).sort(
    (a, b) => b.impressions - a.impressions || a.position - b.position || a.path.localeCompare(b.path),
  );
}

export async function evaluateGrowthRsi(
  options: EvaluateGrowthRsiOptions,
): Promise<GrowthReport> {
  const prodUrl = normalizeProdBaseUrl(options.prodUrl ?? options.env?.PROD_SITE_URL);
  const days =
    typeof options.days === 'number' && Number.isFinite(options.days)
      ? Math.max(1, Math.min(365, Math.round(options.days)))
      : 28;
  const offline = Boolean(options.offline);
  const env = options.env ?? process.env;
  const nowMs = Date.now();

  const engineeringGuard = loadEngineeringGuardSnapshot(options.repoRoot, nowMs);
  const prodProbe =
    options.prodProbeOverride ??
    (await collectProdGrowthProbe({
      prodUrl,
      offline,
      ingestToken: env.INGEST_API_TOKEN,
      fetchImpl: options.fetchImpl,
    }));

  let analytics: RemoteAnalyticsResult | null = null;
  let analyticsUnavailableReason: string | undefined;
  if (options.analyticsOverride !== undefined) {
    analytics = options.analyticsOverride;
  } else if (offline) {
    analyticsUnavailableReason = '오프라인 모드(--offline): GA4·GSC 호출 생략';
  } else {
    try {
      analytics = await runRemoteAnalytics({
        cli: {
          days,
          checkOnly: false,
          ga4Only: false,
          gscOnly: false,
          json: false,
        },
        repoRoot: options.repoRoot,
        env,
        fetchImpl: options.fetchImpl,
      });
    } catch (err) {
      analyticsUnavailableReason = err instanceof Error ? err.message : String(err);
    }
  }

  const leading = computeLeadingScore({ prodProbe, engineeringGuard });
  const lagging = computeLaggingScore({
    analytics,
    days,
    publishedAudits: prodProbe.publishedAudits,
    nowMs,
    unavailableReason: analyticsUnavailableReason,
  });

  const publishedSet = new Set(prodProbe.publishedSlugs);
  const draftSet = new Set(prodProbe.draftBriefings.map((d) => d.slug));
  const nextRoadmapTarget = pickNextRoadmapTarget(publishedSet, draftSet);

  const maturationState = options.maturationStateOverride ?? loadMaturationState(options.repoRoot);
  const adsenseMaturation = evaluateAdsenseMaturation({
    state: maturationState,
    leading,
    lagging,
    engineeringGuard,
    prodProbe,
  });
  const gscMissingLiveUrls = findGscExposedMissingUrls(analytics, prodProbe);

  const allBottlenecks = selectGrowthBottlenecks({
    prodProbe,
    leading,
    lagging,
    engineeringGuard,
    nextRoadmapTarget,
    adsenseMaturation,
    gscMissingLiveUrls,
    nowMs,
  });
  const topBottlenecks = allBottlenecks.slice(0, 3);
  const deltaFromPrevious = computeGrowthDelta(leading, lagging, options.history ?? []);

  return {
    schemaVersion: 1,
    generatedAt: new Date(nowMs).toISOString(),
    prodUrl,
    days,
    offline,
    git: readGitMetadata(options.repoRoot),
    leading,
    lagging,
    engineeringGuard,
    prodProbe,
    adsenseMaturation,
    topBottlenecks,
    nextAction: topBottlenecks[0] ?? null,
    nextRoadmapTarget,
    deltaFromPrevious,
  };
}
