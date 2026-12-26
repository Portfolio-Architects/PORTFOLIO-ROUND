import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { hasDecorativePunctuation } from '../../../packages/pipeline/src/ai/editorial-style.js';
import { formatHumanReport, type RemoteAnalyticsResult } from '../../../scripts/analytics/cli.js';
import {
  buildGa4TrafficQualityAnalysis, buildNaverSearchBreakdown, buildOutreachBreakdown,
  collectRoundGa4Summary, computeKoreaHuman7dAvgDau, summarizeToolAndShareEvents,
  type Ga4TrafficQualityDiagnostics,
} from '../../../scripts/analytics/ga4-client.js';
import { parseGrowthCliArgs } from '../../../scripts/growth-rsi/cli.js';
import {
  CORE_INTERACTIVE_HUBS, computeDaysRemaining, evaluateDauObjective,
  extractGscQuickWinCandidates, findUnindexedLiveUrls, Q1_WAVE1_INTERACTIVE_HUBS,
} from '../../../scripts/growth-rsi/dau-objective.js';
import { computeLaggingScore, computeLeadingScore, evaluateGrowthRsi, selectGrowthBottlenecks } from '../../../scripts/growth-rsi/evaluator.js';
import {
  createDefaultMaturationState, DEFAULT_TARGET_REVIEW_WINDOW,
  evaluateAdsenseMaturation, loadMaturationState, recordMaturationUpdate,
} from '../../../scripts/growth-rsi/maturation.js';
import {
  ALL_THREADS_CARD_SLUGS, DEADLINE_THREADS_CARD_SLUGS, EVERGREEN_THREADS_CARD_SLUGS,
  formatWeeklyOutreachPackMarkdown, generateWeeklyOutreachPack, JAN_THREADS_CARD_SLUGS,
  Q1_THREADS_CARD_SLUGS, THREADS_CARD_HUB_MAP, validateWeeklyOutreachPack, writeWeeklyOutreachPack,
  type GeneratedWeeklyOutreachPack, type WeeklyOutreachPackWithThreads,
} from '../../../scripts/growth-rsi/outreach-pack.js';
import { PERSONAL_SOCIAL_HANDLE_RE } from '../../../scripts/growth-rsi/outreach-pack-threads.js';
import { CORE_PUBLIC_ROUTES } from '../../../scripts/growth-rsi/prod-growth-probe.js';
import { createGrowthHistoryEntry, formatGrowthConsoleSummary, formatGrowthReportMarkdown } from '../../../scripts/growth-rsi/reporter.js';
import { findExpiredStatuteWatchItems, GROWTH_EXPANSION_BACKLOG, listExpansionBacklogByWave } from '../../../scripts/growth-rsi/roadmap-catalog.js';
import type { EngineeringGuardSnapshot, ProdGrowthProbeResult, WeeklyOutreachPack } from '../../../scripts/growth-rsi/types.js';
import { FORBIDDEN_AI_PHRASES } from '../src/lib/investor-life/quality-rules/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function makeTrafficQuality(overrides: Partial<Ga4TrafficQualityDiagnostics> = {}): Ga4TrafficQualityDiagnostics {
  return {
    totalSessions: 200,
    suspectedBotSessions: 0,
    suspectedBotEngagedSessions: 0,
    suspectedBotShare: 0,
    humanLikelySessions: 200,
    humanLikelyEngagedRate: 0.75,
    reasonCounts: {
      mobile_desktop_resolution: 0, headless_viewport: 0, gtm_probe: 0,
      ga_ignore_probe: 0, missing_client_metadata: 0, non_kr_zero_engagement: 0,
    },
    topAnomalies: [],
    ...overrides,
  };
}

function makePassingGuard(): EngineeringGuardSnapshot {
  return {
    available: true, generatedAt: '2026-12-25T00:00:00Z', ageDays: 0, totalScore: 100,
    clientJsGzipKb: 422.4, workerGzipKb: 630.3, totalSuppressions: 0,
    budgetBreaches: [], passed: true, reasons: [],
  };
}

function makeLiveProbe(overrides: Partial<ProdGrowthProbeResult> = {}): ProdGrowthProbeResult {
  const slugs = Array.from({ length: 22 }, (_, i) => `guide-${i + 1}`);
  return {
    mode: 'live', prodUrl: 'https://roundfolio.net', checkedAt: '2026-12-25T09:00:00Z',
    coreRoutes: CORE_PUBLIC_ROUTES.map((p) => ({ path: p, status: 200, ok: true, hasCanonical: true, hasJsonLd: true })),
    sitemapOk: true, sitemapHasStaticLastmod: true, rssOk: true, rssHasLastBuildDate: true, robotsOk: true,
    aboutHasMailto: true, aboutCoversCoreTools: true, privacyOk: true, hasNaverMeta: true, hasAdsenseMeta: true,
    adsTxtStatus: 200, adminBlocked404: true, ingestBlocked401: true,
    publishedSlugs: slugs,
    publishedAudits: slugs.map((slug) => ({
      slug, url: `https://roundfolio.net/briefings/${slug}`, status: 200, ok: true,
      readableCharCount: 2300, meets1500Chars: true, hasArticleJsonLd: true, hasArticleImage: true,
      hasContextualHubs: true, hasRawMarkdownLeak: false, rawMarkdownMatches: [], publishedAt: '2026-12-01T00:00:00Z',
    })),
    draftBriefings: [], draftStateSource: 'api',
    ...overrides,
  };
}

function makeV2Analytics(): RemoteAnalyticsResult {
  const krOv = {
    activeUsers: 160, sessions: 190, screenPageViews: 390, engagedSessions: 135,
    engagementRate: 0.7105, averageSessionDurationSec: 130, userEngagementDurationSec: 14500,
  };
  return {
    authIdentity: 'test@example.com',
    authKind: 'authorized_user',
    ga4: {
      status: 'ok',
      discoveredProperties: [],
      summary: {
        propertyId: '545224328',
        days: 28,
        startDate: '28daysAgo',
        endDate: 'today',
        overview: { ...krOv, activeUsers: 180, sessions: 210, screenPageViews: 420, engagedSessions: 140 },
        korea: { overview: krOv, avgEngagementPerSessionSec: 76.3, topPages: [] },
        engaged: {
          engagedSessions: 135,
          activeUsers: 160,
          screenPageViews: 390,
          userEngagementDurationSec: 14500,
          avgEngagementPerEngagedSessionSec: 107.4,
          nonKoreaEngagedSessions: 0,
          nonKoreaEngagedCountries: [],
        },
        countries: [],
        trafficQuality: makeTrafficQuality({
          totalSessions: 210,
          suspectedBotSessions: 20,
          suspectedBotShare: 0.0952,
          humanLikelySessions: 190,
          koreaTotalSessions: 190,
          koreaSuspectedBotSessions: 0,
          koreaSuspectedBotShare: 0,
        }),
        daily: [],
        koreaDaily: Array.from({ length: 7 }, (_, i) => ({
          date: `2026-12-${String(19 + i).padStart(2, '0')}`,
          activeUsers: 15,
          sessions: 20,
          screenPageViews: 40,
        })),
        koreaHuman7dAvgDau: 15,
        topPages: [],
        channels: [{ channel: 'Organic Search', sessions: 90, activeUsers: 80, engagedSessions: 70 }],
        sources: [
          { channel: 'Referral', source: 'bridge_blog', medium: 'post', sessions: 16, activeUsers: 14, engagedSessions: 12, userEngagementDurationSec: 1200 },
          { channel: 'Referral', source: 'stock_cafe', medium: 'post', sessions: 10, activeUsers: 9, engagedSessions: 8, userEngagementDurationSec: 800 },
        ],
        koreaReferrers: [
          { pageReferrer: 'https://m.search.naver.com/', landingPage: '/tools/us-etf-real-cost', referrerType: 'external', sessions: 12, activeUsers: 11, engagedSessions: 10, userEngagementDurationSec: 900 },
        ],
        events: [],
        roundCustomEvents: [
          { eventName: 'tool_first_interact', eventCount: 44, totalUsers: 32 },
          { eventName: 'share', eventCount: 8, totalUsers: 7 },
        ],
      },
    },
    gsc: {
      status: 'ok',
      discoveredSites: [],
      summary: {
        siteUrl: 'sc-domain:roundfolio.net',
        days: 28,
        startDate: '2026-11-26',
        endDate: '2026-12-23',
        totals: { clicks: 12, impressions: 420, ctr: 0.0286, position: 11.5 },
        daily: [],
        topQueries: [],
        topPages: [
          { key: 'https://roundfolio.net/tools/us-stock-tax', clicks: 8, impressions: 180, ctr: 0.0444, position: 6.2 },
          { key: 'https://roundfolio.net/tools/us-etf-real-cost', clicks: 1, impressions: 95, ctr: 0.0105, position: 12.4 },
          { key: 'https://roundfolio.net/tools/tax-saving-accounts', clicks: 3, impressions: 90, ctr: 0.0333, position: 9.1 },
        ],
      },
    },
  };
}

describe('GA4 v2 attribution, 7d rolling Korea DAU, growth-rsi v2 & weekly outreach pack', () => {
  it('computes bot-filtered 7-day rolling Korea human DAU without counting raw bot traffic', () => {
    const dauSparse = computeKoreaHuman7dAvgDau({
      koreaDaily: [
        { date: '2026-12-10', activeUsers: 100, sessions: 120, screenPageViews: 200 },
        { date: '2026-12-22', activeUsers: 14, sessions: 18, screenPageViews: 30 },
        { date: '2026-12-25', activeUsers: 21, sessions: 25, screenPageViews: 45 },
      ],
      days: 28,
      trafficQuality: makeTrafficQuality({
        suspectedBotSessions: 150,
        suspectedBotShare: 0.75,
        humanLikelySessions: 50,
        koreaTotalSessions: 50,
        koreaSuspectedBotSessions: 0,
        koreaSuspectedBotShare: 0,
      }),
    });
    expect(dauSparse).toBe(5);

    const krBotAnalysis = buildGa4TrafficQualityAnalysis(
      { activeUsers: 50, sessions: 50, screenPageViews: 60, engagedSessions: 20, engagementRate: 0.4, averageSessionDurationSec: 40, userEngagementDurationSec: 1200 },
      [
        { country: 'South Korea', deviceCategory: 'desktop', operatingSystem: 'Windows', browser: 'Chrome', screenResolution: '1920x1080', language: 'Korean', activeUsers: 20, sessions: 20, engagedSessions: 20, screenPageViews: 30, userEngagementDurationSec: 1180 },
        { country: 'South Korea', deviceCategory: 'desktop', operatingSystem: 'Linux', browser: 'Chrome', screenResolution: '1600x1200', language: 'Korean', activeUsers: 30, sessions: 30, engagedSessions: 0, screenPageViews: 30, userEngagementDurationSec: 20 },
      ],
    );
    expect(krBotAnalysis.trafficQuality.koreaTotalSessions).toBe(50);
    expect(krBotAnalysis.trafficQuality.koreaSuspectedBotSessions).toBe(30);
    expect(krBotAnalysis.trafficQuality.koreaSuspectedBotShare).toBe(0.6);

    const dauWithKrBots = computeKoreaHuman7dAvgDau({
      koreaDaily: Array.from({ length: 7 }, (_, i) => ({
        date: `2026-12-${String(19 + i).padStart(2, '0')}`,
        activeUsers: 50,
        sessions: 50,
        screenPageViews: 60,
      })),
      days: 28,
      trafficQuality: krBotAnalysis.trafficQuality,
    });
    expect(dauWithKrBots).toBe(20);

    const dauAllBots = computeKoreaHuman7dAvgDau({
      koreaDaily: [{ date: '2026-12-25', activeUsers: 500, sessions: 500, screenPageViews: 500 }],
      days: 7,
      trafficQuality: makeTrafficQuality({ totalSessions: 500, suspectedBotSessions: 500, suspectedBotShare: 1, humanLikelySessions: 0 }),
    });
    expect(dauAllBots).toBe(0);
  });

  it('classifies Naver PC/Mobile search, outreach channels (bridge_blog/stock_cafe/other_external), and tool/share events end-to-end', async () => {
    const referrers = [
      { pageReferrer: 'https://search.naver.com/search.naver?query=etf', landingPage: '/tools/us-etf-real-cost', referrerType: 'external' as const, sessions: 12, activeUsers: 10, engagedSessions: 9, userEngagementDurationSec: 900 },
      { pageReferrer: 'https://m.search.naver.com/search.naver?query=isa', landingPage: '/tools/productive-isa', referrerType: 'external' as const, sessions: 18, activeUsers: 16, engagedSessions: 14, userEngagementDurationSec: 1400 },
      { pageReferrer: 'https://search.naver.com.evil.example/', landingPage: '/', referrerType: 'external' as const, sessions: 3, activeUsers: 3, engagedSessions: 1, userEngagementDurationSec: 30 },
      { pageReferrer: 'https://m.blog.naver.com/myblog/123', landingPage: '/tools/us-etf-real-cost', referrerType: 'external' as const, sessions: 8, activeUsers: 7, engagedSessions: 6, userEngagementDurationSec: 600 },
      { pageReferrer: 'https://cafe.naver.com/stockcafe/999', landingPage: '/tools/dependent-1m-check', referrerType: 'external' as const, sessions: 11, activeUsers: 9, engagedSessions: 8, userEngagementDurationSec: 800 },
      { pageReferrer: 'https://www.google.co.kr/', landingPage: '/tools/us-stock-tax', referrerType: 'external' as const, sessions: 25, activeUsers: 22, engagedSessions: 20, userEngagementDurationSec: 1800 },
      { pageReferrer: 'https://roundfolio.net/tools', landingPage: '/tools/us-stock-tax', referrerType: 'internal' as const, sessions: 10, activeUsers: 8, engagedSessions: 8, userEngagementDurationSec: 500 },
    ];
    const sources = [
      { channel: 'Organic Search', source: 'naver', medium: 'organic', sessions: 30, activeUsers: 26, engagedSessions: 23, userEngagementDurationSec: 2300 },
      { channel: 'Referral', source: 'bridge_blog', medium: 'post', sessions: 14, activeUsers: 12, engagedSessions: 11, userEngagementDurationSec: 1100 },
      { channel: 'Referral', source: 'myblog.tistory.com', medium: 'referral', sessions: 4, activeUsers: 4, engagedSessions: 3, userEngagementDurationSec: 300 },
      { channel: 'Referral', source: 'stock_cafe', medium: 'post', sessions: 9, activeUsers: 8, engagedSessions: 7, userEngagementDurationSec: 700 },
    ];

    const naver = buildNaverSearchBreakdown(referrers, sources);
    expect(naver.pcSearch.sessions).toBe(12);
    expect(naver.mobileSearch.sessions).toBe(18);
    expect(naver.sessions).toBe(30);
    expect(naver.matchedReferrers).toEqual(['m.search.naver.com', 'search.naver.com']);
    expect(buildNaverSearchBreakdown([], sources).sessions).toBe(30);

    const outreach = buildOutreachBreakdown(referrers, sources);
    expect(outreach.bridge_blog.sessions).toBe(18);
    expect(outreach.stock_cafe.sessions).toBe(11);
    expect(outreach.other_external.sessions).toBe(3);
    expect(outreach.total.sessions).toBe(32);

    const eventSummary = summarizeToolAndShareEvents([
      { eventName: 'tool_first_interact', eventCount: 25, totalUsers: 18 },
      { eventName: 'tool_option_select', eventCount: 40, totalUsers: 15 },
      { eventName: 'share', eventCount: 7, totalUsers: 6 },
      { eventName: 'share_landing', eventCount: 12, totalUsers: 10 },
      { eventName: 'life_play_start', eventCount: 9, totalUsers: 8 },
    ]);
    expect(eventSummary.toolInteractionEvents.totalEvents).toBe(65);
    expect(eventSummary.shareEvents.totalEvents).toBe(19);

    const summary = await collectRoundGa4Summary({
      accessToken: 'tok',
      propertyId: '545224328',
      days: 7,
      fetchImpl: async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          dimensions?: Array<{ name: string }>;
          dimensionFilter?: { filter?: { stringFilter?: { value?: string } } };
        };
        const dims = (body.dimensions ?? []).map((d) => d.name);
        const isKr = body.dimensionFilter?.filter?.stringFilter?.value === 'South Korea';
        if (dims.length === 1 && dims[0] === 'date' && isKr) {
          return makeJsonResponse({
            rows: Array.from({ length: 7 }, (_, i) => ({
              dimensionValues: [{ value: `202612${String(19 + i).padStart(2, '0')}` }],
              metricValues: [{ value: '14' }, { value: '18' }, { value: '36' }],
            })),
          });
        }
        if (dims.includes('pageReferrer') && isKr) {
          return makeJsonResponse({
            rows: [
              { dimensionValues: [{ value: 'https://m.search.naver.com/search.naver?q=etf' }, { value: '/tools/us-etf-real-cost' }], metricValues: [{ value: '15' }, { value: '13' }, { value: '12' }, { value: '1100' }] },
              { dimensionValues: [{ value: 'https://cafe.naver.com/stock/1' }, { value: '/tools/productive-isa' }], metricValues: [{ value: '6' }, { value: '5' }, { value: '5' }, { value: '450' }] },
            ],
          });
        }
        if (dims.includes('sessionSource')) {
          return makeJsonResponse({
            rows: [{ dimensionValues: [{ value: 'Referral' }, { value: 'bridge_blog' }, { value: 'post' }], metricValues: [{ value: '9' }, { value: '8' }, { value: '7' }, { value: '700' }] }],
          });
        }
        if (dims.length === 1 && dims[0] === 'eventName') {
          return makeJsonResponse({
            rows: [
              { dimensionValues: [{ value: 'tool_first_interact' }], metricValues: [{ value: '20' }, { value: '14' }] },
              { dimensionValues: [{ value: 'share' }], metricValues: [{ value: '5' }, { value: '4' }] },
            ],
          });
        }
        return makeJsonResponse({ rows: [] });
      },
    });
    expect(summary.koreaDaily).toHaveLength(7);
    expect(summary.koreaHuman7dAvgDau).toBe(14);
    expect(summary.naverSearchBreakdown?.mobileSearch.sessions).toBe(15);
    expect(summary.outreachBreakdown?.bridge_blog.sessions).toBe(9);
    expect(summary.outreachBreakdown?.stock_cafe.sessions).toBe(6);
    expect(summary.toolInteractionEvents?.totalEvents).toBe(20);
    expect(summary.shareEvents?.totalEvents).toBe(5);

    const human = formatHumanReport({
      authIdentity: 'test@example.com',
      authKind: 'authorized_user',
      ga4: { status: 'ok', discoveredProperties: [], summary },
      gsc: { status: 'skipped', discoveredSites: [] },
    });
    expect(human).toContain('South Korea 7d Human DAU: 14/day');
    expect(human).toContain('Naver Search: 15 sessions');
    expect(human).toContain('External Outreach: Total 15 sessions');
    expect(human).toContain('Tool & Share Summary: Tool Events 20');
  });

  it('evaluates DAU 100 objective, isolates Engine B P1 vs Engine A P2 drafts, surfaces DAU 100 bottlenecks, and supports deferred AdSense window', async () => {
    expect(computeDaysRemaining('2026-12-25', '2027-03-31')).toBe(96);
    for (const hub of ['/tools/dividend-tax', ...Q1_WAVE1_INTERACTIVE_HUBS]) {
      expect(CORE_INTERACTIVE_HUBS).toContain(hub);
      expect(CORE_PUBLIC_ROUTES).toContain(hub);
    }
    expect(listExpansionBacklogByWave('Q1_WAVE_1').length).toBeGreaterThanOrEqual(6);
    expect(listExpansionBacklogByWave('Q1_WAVE_2').length).toBeGreaterThanOrEqual(4);
    expect(GROWTH_EXPANSION_BACKLOG.some((b) => b.category === 'statute_freshness')).toBe(true);

    const expiredLater = findExpiredStatuteWatchItems(
      GROWTH_EXPANSION_BACKLOG,
      Date.parse('2027-04-01T00:00:00Z'),
    );
    expect(expiredLater.some((w) => w.id === 'watch-productive-isa-decree')).toBe(true);
    expect(expiredLater.some((w) => w.id === 'watch-kofia-etf-real-expense')).toBe(true);

    const analytics = makeV2Analytics();
    const probeWithEngineADraft = makeLiveProbe({
      draftBriefings: [
        {
          slug: 'auto-tools-faq-draft',
          title: '국내상장 미국 ETF 실부담비용 비교',
          sectorCode: 'other',
          readableCharCount: 2100,
          updatedAt: '2026-12-25T07:00:00Z',
          editorialTrack: 'tools_faq',
        },
      ],
    });
    const guard = makePassingGuard();
    const matState = createDefaultMaturationState();
    expect(matState.targetReviewWindow).toBe(DEFAULT_TARGET_REVIEW_WINDOW);
    expect(DEFAULT_TARGET_REVIEW_WINDOW).toBe('2027-02-15..2027-02-28');

    const leading = computeLeadingScore({ prodProbe: probeWithEngineADraft, engineeringGuard: guard });
    const lagging = computeLaggingScore({
      analytics,
      days: 28,
      publishedAudits: probeWithEngineADraft.publishedAudits,
      liveCoreRoutes: probeWithEngineADraft.coreRoutes,
      nowMs: Date.parse('2026-12-25T09:00:00Z'),
    });
    expect(lagging.zeroImpressionTargets).toContain('/tools/productive-isa');
    expect(lagging.zeroImpressionTargets).toContain('/tools/dependent-1m-check');

    const dauObj = evaluateDauObjective({
      analytics,
      prodProbe: probeWithEngineADraft,
      maturationState: matState,
      nowMs: Date.parse('2026-12-25T09:00:00Z'),
    });
    expect(dauObj.currentKoreaHuman7dAvgDau).toBe(15);
    expect(dauObj.daysRemaining).toBe(96);
    expect(dauObj.milestones.find((m) => m.id === 'dau_10')?.status).toBe('achieved');
    expect(dauObj.currentMilestone.id).toBe('dau_30');
    expect(dauObj.channels.naverSearch.sessions).toBe(12);
    expect(dauObj.channels.externalOutreach.bridgeBlogSessions).toBe(16);
    expect(dauObj.channels.externalOutreach.stockCafeSessions).toBe(10);
    expect(dauObj.channels.toolAndShare.toolEvents).toBe(44);
    expect(dauObj.channels.toolAndShare.shareEvents).toBe(8);
    expect(extractGscQuickWinCandidates(analytics).length).toBeGreaterThanOrEqual(2);
    const unindexed = findUnindexedLiveUrls(analytics, probeWithEngineADraft);
    expect(unindexed).toContain('/tools/productive-isa');
    expect(unindexed).toContain('/tools/scenarios/us-stock-tax-gain-10m');

    const probeScenariosDown = makeLiveProbe({
      coreRoutes: CORE_PUBLIC_ROUTES.map((p) => ({
        path: p,
        status: p === '/tools/scenarios' ? 404 : 200,
        ok: p !== '/tools/scenarios',
        hasCanonical: p !== '/tools/scenarios',
        hasJsonLd: p !== '/tools/scenarios',
      })),
    });
    expect(findUnindexedLiveUrls(analytics, probeScenariosDown)).not.toContain(
      '/tools/scenarios/us-stock-tax-gain-10m',
    );
    const coreSeoOnlyBottlenecks = selectGrowthBottlenecks({
      prodProbe: probeScenariosDown,
      leading: computeLeadingScore({ prodProbe: probeScenariosDown, engineeringGuard: guard }),
      lagging,
      engineeringGuard: guard,
      nextRoadmapTarget: null,
    });
    const p3CoreSeo = coreSeoOnlyBottlenecks.find((b) => b.id === 'p3_adsense_gates_pending');
    expect(p3CoreSeo?.title).toBe('핵심 공개 경로 SEO와 크롤러 게이트 미충족');
    expect(p3CoreSeo?.action).not.toContain('site_texts');
    expect(hasDecorativePunctuation(p3CoreSeo?.title ?? '')).toBe(false);

    const maturation = evaluateAdsenseMaturation({
      state: matState,
      leading,
      lagging,
      engineeringGuard: guard,
      prodProbe: probeWithEngineADraft,
    });

    const bottlenecks = selectGrowthBottlenecks({
      prodProbe: probeWithEngineADraft,
      leading,
      lagging,
      engineeringGuard: guard,
      nextRoadmapTarget: null,
      adsenseMaturation: maturation,
      dauObjective: dauObj,
      expiredStatutes: expiredLater,
      nowMs: Date.parse('2026-12-25T09:00:00Z'),
    });
    expect(bottlenecks.some((b) => b.priority === 'P1')).toBe(false);
    expect(bottlenecks.some((b) => b.id === 'p2_engine_a_autopublish_auto-tools-faq-draft')).toBe(true);
    expect(bottlenecks.some((b) => b.id === 'p2_statute_freshness_expired')).toBe(true);
    expect(bottlenecks.some((b) => b.id === 'p3_outreach_pack_missing')).toBe(true);
    expect(bottlenecks.some((b) => b.id === 'p4_gsc_quick_win_6_25')).toBe(true);
    expect(bottlenecks.some((b) => b.id === 'p4_unindexed_live_urls')).toBe(true);
    for (const b of bottlenecks) {
      expect(hasDecorativePunctuation(b.title), `Bad bottleneck title: ${b.title}`).toBe(false);
    }

    const probeWithEngineBDraft = makeLiveProbe({
      draftBriefings: [
        {
          slug: 'engine-b-industry-note',
          title: '변압기 수주잔고 비교',
          sectorCode: 'power_energy',
          readableCharCount: 2400,
          updatedAt: '2026-12-25T07:00:00Z',
          editorialTrack: 'industry',
        },
      ],
    });
    const engineBBottlenecks = selectGrowthBottlenecks({
      prodProbe: probeWithEngineBDraft,
      leading,
      lagging,
      engineeringGuard: guard,
      nextRoadmapTarget: null,
      adsenseMaturation: maturation,
      dauObjective: dauObj,
      nowMs: Date.parse('2026-12-25T09:00:00Z'),
    });
    expect(engineBBottlenecks[0]?.priority).toBe('P1');
    expect(engineBBottlenecks[0]?.id).toBe('p1_draft_review_engine-b-industry-note');

    const report = await evaluateGrowthRsi({
      repoRoot: REPO_ROOT,
      prodProbeOverride: probeWithEngineADraft,
      analyticsOverride: analytics,
      maturationStateOverride: { ...matState, outreachPackLogs: ['2026-12-25: w01_bridge_blog'] },
      nowMs: Date.parse('2026-12-25T09:00:00Z'),
    });
    expect(report.dauObjective?.currentKoreaHuman7dAvgDau).toBe(15);
    expect(report.topBottlenecks.some((b) => b.id === 'p3_outreach_pack_missing')).toBe(false);

    const historyEntry = createGrowthHistoryEntry(report);
    expect(historyEntry.dau7dAvg).toBe(15);
    expect(historyEntry.naverSearchSessions).toBe(12);
    expect(historyEntry.outreachSessions).toBe(26);

    const md = formatGrowthReportMarkdown(report);
    const consoleText = formatGrowthConsoleSummary(report);
    expect(md).toContain('DAU 100 북극성 대시보드');
    expect(md).toContain('4채널 유입 분해');
    expect(md).not.toContain('—');
    expect(consoleText).toContain('North Star DAU 100:');
    expect(consoleText).not.toContain('—');
    for (const line of md.split(/\r?\n/)) {
      const hm = /^#{1,6}\s+(.+)$/.exec(line);
      if (hm) expect(hasDecorativePunctuation(hm[1]!), `Heading decorative punctuation: ${hm[1]}`).toBe(false);
    }

    const repoMat = loadMaturationState(REPO_ROOT);
    expect(repoMat.targetReviewWindow).toBe('2027-02-15..2027-02-28');
    expect(repoMat.reviewWindowDeferredReason).toBeTruthy();

    const tmpMatRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'round-mat-v2-'));
    try {
      const rec = recordMaturationUpdate(tmpMatRepo, {
        outreachPackLog: 'w01_bridge_blog',
        shareNote: 'w01 블로그 3편 게시',
        nowDate: '2026-12-25',
      });
      expect(rec.state.outreachPackLogs).toEqual(['2026-12-25: w01_bridge_blog']);
      expect(rec.state.naturalShareLogs).toEqual(['2026-12-25: w01 블로그 3편 게시']);
    } finally {
      fs.rmSync(tmpMatRepo, { recursive: true, force: true });
    }
  });

  it('generates, validates, and persists Week 1 outreach execution pack with strict Track B zero-URL and AGENTS.md compliance', () => {
    const parsedCli = parseGrowthCliArgs([
      '--outreach-pack',
      '--week',
      '2',
      '--date=2027-01-01',
      '--out',
      '/tmp/outreach-test',
      '--outreach-log=w02_done',
    ]);
    expect(parsedCli).toMatchObject({
      outreachPack: true,
      week: 2,
      date: '2027-01-01',
      outPath: '/tmp/outreach-test',
      outreachLog: 'w02_done',
    });
    expect(() => parseGrowthCliArgs(['--outreach-pack', '--week', '0'])).toThrow(/Invalid --week/);
    expect(() => parseGrowthCliArgs(['--outreach-pack', '--date', 'not-a-date'])).toThrow(/Invalid --date/);

    const pack = generateWeeklyOutreachPack({
      weekNumber: 1,
      generatedDate: '2026-12-25',
      prodUrl: 'https://roundfolio.net',
    });
    const validation = validateWeeklyOutreachPack(pack);
    expect(validation.ok, validation.errors.join('\n')).toBe(true);
    expect(pack.bridgeBlogDrafts.map((d) => d.hubPath)).toEqual([
      '/tools/us-etf-real-cost',
      '/tools/productive-isa',
      '/tools/dependent-1m-check',
    ]);
    expect(pack.stockCafePacks).toHaveLength(3);

    const poisonedPack: WeeklyOutreachPack = {
      ...pack,
      stockCafePacks: pack.stockCafePacks.map((topic, idx) =>
        idx === 0
          ? {
              ...topic,
              trackBNoLink: {
                ...topic.trackBNoLink,
                bodyMarkdown: `${topic.trackBNoLink.bodyMarkdown}\nhttps://roundfolio.net/tools/us-etf-real-cost`,
              },
            }
          : topic,
      ),
    };
    const poisonedCheck = validateWeeklyOutreachPack(poisonedPack);
    expect(poisonedCheck.ok).toBe(false);
    expect(poisonedCheck.errors.some((e) => e.includes('외부 링크 제한 트랙'))).toBe(true);

    const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'round-outreach-pack-'));
    try {
      const written = writeWeeklyOutreachPack({
        repoRoot: REPO_ROOT,
        weekNumber: 1,
        generatedDate: '2026-12-25',
        prodUrl: 'https://roundfolio.net',
        outPath: tmpOut,
      });
      expect(fs.existsSync(written.mdPath)).toBe(true);
      expect(fs.existsSync(written.jsonPath)).toBe(true);
      const md = formatWeeklyOutreachPackMarkdown(written.pack);
      expect(md).not.toContain('—');
      for (const line of md.split(/\r?\n/)) {
        const hm = /^#{1,6}\s+(.+)$/.exec(line);
        if (hm) expect(hasDecorativePunctuation(hm[1]!), `Outreach heading violated AGENTS.md: ${hm[1]}`).toBe(false);
      }
      for (const phrase of FORBIDDEN_AI_PHRASES) {
        expect(md.includes(phrase), `Outreach MD leaked forbidden AI phrase: ${phrase}`).toBe(false);
      }
    } finally {
      fs.rmSync(tmpOut, { recursive: true, force: true });
    }

    const week1MdPath = path.join(REPO_ROOT, 'editorial', 'growth-reports', 'outreach', 'week-01-pack.md');
    const week1JsonPath = path.join(REPO_ROOT, 'editorial', 'growth-reports', 'outreach', 'week-01-pack.json');
    expect(fs.existsSync(week1MdPath)).toBe(true);
    expect(fs.existsSync(week1JsonPath)).toBe(true);
    const committedPack = JSON.parse(fs.readFileSync(week1JsonPath, 'utf-8')) as WeeklyOutreachPack;
    expect(validateWeeklyOutreachPack(committedPack).ok).toBe(false);
    const committedVal = validateWeeklyOutreachPack(committedPack, { allowLegacyWithoutThreads: true });
    expect(committedVal.ok, committedVal.errors.join('\n')).toBe(true);
    expect(pack.bridgeBlogDrafts).toEqual(committedPack.bridgeBlogDrafts);
    expect(pack.stockCafePacks).toEqual(committedPack.stockCafePacks);
    expect(pack.excludedChannels).toEqual(committedPack.excludedChannels);
    expect(pack.complianceChecklist.map((c) => c.id)).toEqual(committedPack.complianceChecklist.map((c) => c.id));
    expect(pack.threadsPacks).toHaveLength(2);
  });

  it('rotates Week 2..6+ outreach packs with W04 deadline, W05 Jan & W06 Q1 scenario hubs/UTMs, strict AGENTS.md + Track B zero-URL compliance, persisted W02..W06 artifacts, and <=790-line files', () => {
    const mk = (weekNumber: number, generatedDate = '2026-12-26') =>
      generateWeeklyOutreachPack({ weekNumber, generatedDate, prodUrl: 'https://roundfolio.net' });
    const [w1, w2, w3, w4, w5, w6, w7, w8] = [mk(1, '2026-12-25'), mk(2), mk(3), mk(4), mk(5), mk(6), mk(7), mk(8)] as const;

    expect(w2.weekCode).toBe('w02');
    expect(w2.complianceChecklist).toHaveLength(5);
    expect(w2.excludedChannels).toEqual(['블라인드 (Blind)', '직장·공무원 인증 게시판', '소속 기관 내부망 및 업무 메신저']);
    expect(w2.bridgeBlogDrafts.map((d) => d.hubPath)).toEqual(['/tools/us-stock-tax', '/tools/dividend-tax', '/tools/tax-saving-accounts']);
    expect(w2.bridgeBlogDrafts.map((d) => d.hubPath)).not.toEqual(w1.bridgeBlogDrafts.map((d) => d.hubPath));
    expect(w2.bridgeBlogDrafts.map((d) => new URL(d.utmUrl).searchParams.get('utm_campaign'))).toEqual(['w02_us_stock_tax_250m', 'w02_dividend_tax_nhis', 'w02_pension_irp_isa']);
    expect(w1.bridgeBlogDrafts.every((d) => d.utmUrl.includes('utm_campaign=w01_'))).toBe(true);
    expect(w2.bridgeBlogDrafts[0]?.utmUrl).toContain('mode=reverse&limit=basic_250m&intent=profit_cap&realized=0');
    expect(w2.bridgeBlogDrafts[1]?.utmUrl).toContain('kr=600&us=1600&int=0&other=0&ins=dependent');
    expect(w2.bridgeBlogDrafts[2]?.utmUrl).toContain('preset=sp500&monthly=50&years=15&strategy=combo_optimal');
    expect(w2.stockCafePacks.map((c) => new URL(c.trackALinkAllowed.utmUrl).searchParams.get('utm_source'))).toEqual(['stock_cafe', 'stock_cafe', 'stock_cafe']);
    expect(w3.bridgeBlogDrafts.map((d) => new URL(d.utmUrl).pathname)).toEqual([
      '/tools/scenarios/us-stock-tax-fifo-vs-moving-average',
      '/tools/scenarios/us-etf-sp500-real-cost-5-providers',
      '/tools/scenarios/productive-isa-youth-dual-account',
    ]);
    expect(w4.bridgeBlogDrafts.map((d) => d.slug)).toEqual([...DEADLINE_THREADS_CARD_SLUGS]);
    expect(w4.stockCafePacks.map((c) => c.slug)).toEqual([...DEADLINE_THREADS_CARD_SLUGS]);
    const priorSlugs = new Set([...w1.bridgeBlogDrafts, ...w2.bridgeBlogDrafts, ...w3.bridgeBlogDrafts].map((d) => d.slug));
    expect(w4.bridgeBlogDrafts.every((d) => !priorSlugs.has(d.slug))).toBe(true);
    expect(w4.bridgeBlogDrafts[0]?.utmUrl).toContain('gain=500&loss=250&tlh=1&split=0&gift=0');
    expect(w4.bridgeBlogDrafts[1]?.utmUrl).toContain('preset=sp500&bracket=under_50m&monthly=80&years=15&strategy=pension_only');
    expect(w4.bridgeBlogDrafts[2]?.utmUrl).toContain('rel=spouse&gain=150&loss=0&bracket=26.4');
    expect(w4.bridgeBlogDrafts[3]?.utmUrl).toContain('kr=800&us=1000&int=400&other=5400&ins=employee');
    expect(w5.weekCode).toBe('w05');
    expect(w5.bridgeBlogDrafts.map((d) => d.slug)).toEqual([...JAN_THREADS_CARD_SLUGS]);
    expect(w5.stockCafePacks.map((c) => c.slug)).toEqual([...JAN_THREADS_CARD_SLUGS]);
    expect(w5.bridgeBlogDrafts.map((d) => new URL(d.utmUrl).pathname)).toEqual([
      '/tools/scenarios/dependent-1m-child-180m-trap',
      '/tools/scenarios/tax-saving-pension-600-irp-300-refund',
      '/tools/scenarios/us-stock-tax-gain-10m',
      '/tools/scenarios/us-etf-sp500-real-cost-5-providers',
    ]);
    expect(w6.weekCode).toBe('w06');
    expect(w6.bridgeBlogDrafts.map((d) => d.slug)).toEqual([...Q1_THREADS_CARD_SLUGS]);
    expect(w6.stockCafePacks.map((c) => c.slug)).toEqual([...Q1_THREADS_CARD_SLUGS]);
    expect(w6.bridgeBlogDrafts.map((d) => new URL(d.utmUrl).pathname)).toEqual([
      '/tools/scenarios/us-stock-tax-may-filing-20m',
      '/tools/scenarios/tax-saving-salary-80m-combo',
      '/tools/scenarios/dependent-1m-parents-senior-cliff',
      '/tools/scenarios/dividend-tax-25m-isa-split',
    ]);
    expect(w7.bridgeBlogDrafts.map((d) => d.hubPath)).toEqual(w1.bridgeBlogDrafts.map((d) => d.hubPath));
    expect(w8.bridgeBlogDrafts.map((d) => d.hubPath)).toEqual(w2.bridgeBlogDrafts.map((d) => d.hubPath));

    for (const candidate of [w2, w3, w4, w5, w6]) {
      const res = validateWeeklyOutreachPack(candidate);
      expect(res.ok, `${candidate.weekCode}: ${res.errors.join('\n')}`).toBe(true);
      const md = formatWeeklyOutreachPackMarkdown(candidate);
      expect(md).toContain('## 4. 채널 3. 쓰레드 2부작 실행팩');
      expect(md).not.toContain('—');
      expect(PERSONAL_SOCIAL_HANDLE_RE.test(md), `${candidate.weekCode} personal handle`).toBe(false);
      expect(/(?:\)|%)\*\*[가-힣]/.test(md), `${candidate.weekCode} raw ** near Hangul particle`).toBe(false);
      for (const line of md.split(/\r?\n/)) {
        const hm = /^#{1,6}\s+(.+)$/.exec(line);
        if (hm) expect(hasDecorativePunctuation(hm[1]!), `${candidate.weekCode} bad heading: ${hm[1]}`).toBe(false);
      }
      for (const phrase of FORBIDDEN_AI_PHRASES) expect(md.includes(phrase), `${candidate.weekCode} forbidden phrase: ${phrase}`).toBe(false);
      for (const cafe of candidate.stockCafePacks) {
        for (const field of [cafe.trackBNoLink.title, cafe.trackBNoLink.bodyMarkdown, ...cafe.trackBNoLink.searchKeywords]) {
          expect(/(?:https?:\/\/|roundfolio\.net|\bwww\.)/i.test(field), `${candidate.weekCode} Track B URL leak`).toBe(false);
        }
      }
    }

    const w3Persisted = mk(3, '2027-01-02');
    for (const [fileBase, expected, slugs] of [
      ['week-02-pack', w2, ['01-us-stock-tax-250m', '02-tax-saving-accounts-900m']],
      ['week-03-pack', w3Persisted, ['03-dividend-tax-nhis-cliff', '05-productive-isa-2027']],
      ['week-04-pack', w4, [...DEADLINE_THREADS_CARD_SLUGS]],
      ['week-05-pack', w5, [...JAN_THREADS_CARD_SLUGS]],
      ['week-06-pack', w6, [...Q1_THREADS_CARD_SLUGS]],
    ] as const) {
      const mdPath = path.join(REPO_ROOT, 'editorial', 'growth-reports', 'outreach', `${fileBase}.md`);
      const jsonPath = path.join(REPO_ROOT, 'editorial', 'growth-reports', 'outreach', `${fileBase}.json`);
      expect(fs.existsSync(mdPath) && fs.existsSync(jsonPath), fileBase).toBe(true);
      const committed = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as GeneratedWeeklyOutreachPack;
      expect(committed).toEqual(expected);
      expect(committed.threadsPacks.map((t) => t.slug)).toEqual([...slugs]);
      expect(validateWeeklyOutreachPack(committed).ok).toBe(true);
      expect(fs.readFileSync(mdPath, 'utf-8')).toBe(formatWeeklyOutreachPackMarkdown(committed));
    }

    const lineCountOf = (relPath: string): number =>
      fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf-8').split(/\r?\n/).length;
    for (const rel of [
      'scripts/growth-rsi/outreach-pack.ts',
      'scripts/growth-rsi/outreach-pack-rotations.ts',
      'scripts/growth-rsi/outreach-pack-threads.ts',
      'scripts/growth-rsi/outreach-pack-week06.ts',
      'scripts/threads-card-specs.mjs',
      'apps/web/tests/growth-rsi-v2-outreach.test.ts',
    ]) expect(lineCountOf(rel), rel).toBeLessThanOrEqual(790);
    expect(lineCountOf('scripts/growth-rsi/outreach-pack-week06.ts')).toBeLessThanOrEqual(260);
  });

  it('covers all 18 Threads cards (6 evergreen + 4 deadline + 4 jan + 4 q1) across 6-week rotation with URL-free Post 1/2, utm_medium=social Reply 2/2, AGENTS.md style, and README sync', () => {
    const gen = (weekNumber: number) =>
      generateWeeklyOutreachPack({ weekNumber, generatedDate: '2026-12-26', prodUrl: 'https://roundfolio.net' });
    const [w1, w2, w3, w4, w5, w6, w7] = [gen(1), gen(2), gen(3), gen(4), gen(5), gen(6), gen(7)] as const;
    const cycleItems = [...w1.threadsPacks, ...w2.threadsPacks, ...w3.threadsPacks, ...w4.threadsPacks, ...w5.threadsPacks, ...w6.threadsPacks];
    expect([w1, w2, w3, w4, w5, w6].map((p) => p.threadsPacks.length)).toEqual([2, 2, 2, 4, 4, 4]);
    expect([...cycleItems.map((t) => t.slug)].sort()).toEqual([...ALL_THREADS_CARD_SLUGS].sort());
    expect(w4.threadsPacks.map((t) => t.slug)).toEqual([...DEADLINE_THREADS_CARD_SLUGS]);
    expect(w5.threadsPacks.map((t) => t.slug)).toEqual([...JAN_THREADS_CARD_SLUGS]);
    expect(w6.threadsPacks.map((t) => t.slug)).toEqual([...Q1_THREADS_CARD_SLUGS]);
    expect(w6.threadsPacks.map((t) => t.post2Reply.utmUrl)).toEqual([
      'https://roundfolio.net/tools/us-stock-tax?gain=2000&loss=0&utm_source=threads&utm_medium=social&utm_campaign=w06_q1-may-filing-20m',
      'https://roundfolio.net/tools/tax-saving-accounts?preset=sp500&bracket=over_55m&monthly=150&years=15&strategy=combo_optimal&utm_source=threads&utm_medium=social&utm_campaign=w06_q1-salary-80m-combo',
      'https://roundfolio.net/tools/dependent-1m-check?rel=parent&gain=160&loss=0&bracket=26.4&utm_source=threads&utm_medium=social&utm_campaign=w06_q1-parents-senior-100m',
      'https://roundfolio.net/tools/dividend-tax?kr=1200&us=1300&int=0&other=5400&ins=employee&utm_source=threads&utm_medium=social&utm_campaign=w06_q1-dividend-25m-isa',
    ]);
    expect(w7.threadsPacks.map((t) => t.slug)).toEqual(w1.threadsPacks.map((t) => t.slug));
    expect(w2.bridgeBlogDrafts.every((d) => new URL(d.utmUrl).searchParams.get('utm_medium') === 'post')).toBe(true);

    for (const pack of [w1, w2, w3, w4, w5, w6]) {
      for (const item of pack.threadsPacks) {
        expect(item.hubPath).toBe(THREADS_CARD_HUB_MAP[item.slug]);
        expect(item.post1Main.attachedCards.aspect4x3Path).toBe(`editorial/growth-reports/threads/cards/${item.slug}-4x3.png`);
        expect(item.post1Main.attachedCards.aspect4x5Path).toBe(`editorial/growth-reports/threads/cards/${item.slug}-4x5.png`);
        expect(/(?:https?:\/\/|\bwww\.|roundfolio\.net)/i.test(item.post1Main.bodyText)).toBe(false);
        expect(item.post1Main.bodyText.length).toBeLessThanOrEqual(500);
        const u = new URL(item.post2Reply.utmUrl);
        expect(u.hostname).toBe('roundfolio.net');
        expect(u.pathname).toBe(item.hubPath);
        expect(u.searchParams.get('utm_source')).toBe('threads');
        expect(u.searchParams.get('utm_medium')).toBe('social');
        expect(u.searchParams.get('utm_campaign')).toBe(`${pack.weekCode}_${item.slug}`);
        expect([...u.searchParams.keys()].some((k) => !k.startsWith('utm_'))).toBe(true);
        expect(item.post2Reply.replyText).toContain(item.post2Reply.utmUrl);
        expect(item.post2Reply.replyText.length).toBeLessThanOrEqual(500);
      }
    }

    const poisonFirst = (patch: (t: GeneratedWeeklyOutreachPack['threadsPacks'][number]) => GeneratedWeeklyOutreachPack['threadsPacks'][number]): WeeklyOutreachPackWithThreads => ({
      ...w2,
      threadsPacks: [patch(w2.threadsPacks[0]!), w2.threadsPacks[1]!],
    });
    expect(validateWeeklyOutreachPack(poisonFirst((t) => ({ ...t, post1Main: { ...t.post1Main, bodyText: `${t.post1Main.bodyText}\nhttps://roundfolio.net/tools/us-stock-tax` } }))).ok).toBe(false);
    expect(validateWeeklyOutreachPack(poisonFirst((t) => ({ ...t, post1Main: { ...t.post1Main, bodyText: `${t.post1Main.bodyText}\nroundfolio.net` } }))).ok).toBe(false);
    expect(validateWeeklyOutreachPack(poisonFirst((t) => ({ ...t, post2Reply: { ...t.post2Reply, utmUrl: t.post2Reply.utmUrl.replace('utm_source=threads', 'utm_source=blog') } }))).ok).toBe(false);
    for (const badMed of ['post', 'comment']) expect(validateWeeklyOutreachPack(poisonFirst((t) => ({ ...t, post2Reply: { ...t.post2Reply, utmUrl: t.post2Reply.utmUrl.replace('utm_medium=social', `utm_medium=${badMed}`) } }))).ok).toBe(false);
    expect(validateWeeklyOutreachPack(poisonFirst((t) => ({ ...t, post1Main: { ...t.post1Main, attachedCards: { ...t.post1Main.attachedCards, aspect4x3Path: 'wrong/card.png' } } }))).ok).toBe(false);
    expect(validateWeeklyOutreachPack(poisonFirst((t) => ({ ...t, post1Main: { ...t.post1Main, bodyText: `${t.post1Main.bodyText}\n결국 게임의 룰이 달라졌다` } }))).ok).toBe(false);
    expect(validateWeeklyOutreachPack(poisonFirst((t) => ({ ...t, post1Main: { ...t.post1Main, bodyText: `${t.post1Main.bodyText}\n(22%)**이 적용된다` } }))).ok).toBe(false);
    expect(validateWeeklyOutreachPack(poisonFirst((t) => ({ ...t, post1Main: { ...t.post1Main, bodyText: `${t.post1Main.bodyText}\n@personal_handle` } }))).ok).toBe(false);
    expect(validateWeeklyOutreachPack({ ...w2, complianceChecklist: w2.complianceChecklist.filter((c) => c.id !== 'no_civil_servant_identity') }).ok).toBe(false);

    const threadsDir = path.join(REPO_ROOT, 'editorial', 'growth-reports', 'threads');
    const readme = fs.readFileSync(path.join(threadsDir, 'README.md'), 'utf-8');
    const cardRefs = [...new Set(readme.match(/[a-z0-9-]+\.png\b/gi) ?? [])];
    expect(cardRefs).toHaveLength(36);
    const assertCardsExist = (slugs: readonly string[]) => {
      for (const slug of slugs) {
        expect(fs.existsSync(path.join(threadsDir, 'cards', `${slug}-4x5.png`)), slug).toBe(true);
        expect(fs.existsSync(path.join(threadsDir, 'cards', `${slug}-4x3.png`)), slug).toBe(true);
      }
    };
    assertCardsExist(EVERGREEN_THREADS_CARD_SLUGS);
    const cardsOnDisk = fs.readdirSync(path.join(threadsDir, 'cards'));
    for (const [pfx, slugs] of [
      ['deadline-', DEADLINE_THREADS_CARD_SLUGS],
      ['jan-', JAN_THREADS_CARD_SLUGS],
      ['q1-', Q1_THREADS_CARD_SLUGS],
    ] as const) if (cardsOnDisk.some((f) => f.startsWith(pfx) && f.endsWith('.png'))) assertCardsExist(slugs);
    for (const item of cycleItems) {
      expect(readme).toContain(`${item.slug}-4x5.png`);
      expect(readme).toContain(`${item.slug}-4x3.png`);
      expect(readme).toContain(item.post2Reply.utmUrl);
    }
    expect(readme.includes('npm run threads:cards') && readme.includes('--only q1') && readme.includes('--only jan') && readme.includes('utm_medium=social') && readme.includes('Unassigned')).toBe(true);
    expect(PERSONAL_SOCIAL_HANDLE_RE.test(readme)).toBe(false);
    expect(readme.includes('—') || FORBIDDEN_AI_PHRASES.some((p) => readme.includes(p))).toBe(false);
    for (const m of readme.matchAll(/^#{1,6}\s+(.+)$/gm)) expect(hasDecorativePunctuation(m[1]!), m[1]).toBe(false);
  });
});
