import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import type { RemoteAnalyticsResult } from '../../../scripts/analytics/cli.js';
import {
  buildOutreachBreakdown,
  classifyOutreachChannelFromSource,
} from '../../../scripts/analytics/ga4-traffic-quality.js';
import { hasDecorativePunctuation } from '../../../packages/pipeline/src/ai/editorial-style.js';
import {
  findLocalWranglerSqliteFile,
  parseGrowthCliArgs,
  pushValidatedDraft,
} from '../../../scripts/growth-rsi/cli.js';
import { validateEditorialDraft } from '../../../scripts/growth-rsi/draft-validator.js';
import {
  computeLaggingScore,
  computeLeadingScore,
  evaluateGrowthRsi,
  findGscExposedMissingUrls,
  resolveGscExposedMissingUrls,
  selectGrowthBottlenecks,
} from '../../../scripts/growth-rsi/evaluator.js';
import {
  createDefaultMaturationState,
  evaluateAdsenseMaturation,
  loadMaturationState,
  recordMaturationUpdate,
} from '../../../scripts/growth-rsi/maturation.js';
import {
  auditBriefingHtml,
  collectProdGrowthProbe,
  CORE_PUBLIC_ROUTES,
  decodeCloudflareEmailHex,
  extractDivInnerHtmlByMarker,
  hasAboutContactEmailInHtml,
  hasAboutCoreToolsCoverage,
  hasStaticLastmodInSitemap,
  hasValidCanonicalLink,
  hasValidJsonLdScript,
  normalizeProdBaseUrl,
  probeMissingBriefingRedirects,
  Q1_WAVE1_PUBLIC_ROUTES,
  REPRESENTATIVE_SCENARIO_ROUTE,
  validatePermanentRedirectLocation,
} from '../../../scripts/growth-rsi/prod-growth-probe.js';
import {
  evaluateDauObjective,
  hasRecentOutreachLog,
} from '../../../scripts/growth-rsi/dau-objective.js';
import {
  createGrowthHistoryEntry,
  formatGrowthConsoleSummary,
  formatGrowthReportMarkdown,
} from '../../../scripts/growth-rsi/reporter.js';
import {
  EVERGREEN_ROADMAP_CATALOG,
  isEngineARoadmapArticle,
  pickNextRoadmapTarget,
} from '../../../scripts/growth-rsi/roadmap-catalog.js';
import type {
  EngineeringGuardSnapshot,
  GrowthReport,
  ProdGrowthProbeResult,
  PublishedBriefingAudit,
} from '../../../scripts/growth-rsi/types.js';
import { LocalSqliteD1 } from '../src/lib/local-sqlite-d1.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const DRAFT_01_PATH = path.join(
  REPO_ROOT,
  'editorial',
  'growth-reports',
  'drafts',
  'us-stock-dependent-1m-deduction-minor-gift.json',
);

function makePassingEngineeringGuard(): EngineeringGuardSnapshot {
  return {
    available: true,
    generatedAt: new Date().toISOString(),
    ageDays: 0.1,
    totalScore: 100,
    clientJsGzipKb: 419.5,
    workerGzipKb: 624.0,
    totalSuppressions: 0,
    budgetBreaches: [],
    passed: true,
    reasons: [],
  };
}

function makePublishedAudit(
  slug: string,
  overrides: Partial<PublishedBriefingAudit> = {},
): PublishedBriefingAudit {
  return {
    slug,
    url: `https://roundfolio.net/briefings/${slug}`,
    status: 200,
    ok: true,
    readableCharCount: 2200,
    meets1500Chars: true,
    hasArticleJsonLd: true,
    hasArticleImage: true,
    hasContextualHubs: true,
    hasRawMarkdownLeak: false,
    rawMarkdownMatches: [],
    publishedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

function makeProdProbe(overrides: Partial<ProdGrowthProbeResult> = {}): ProdGrowthProbeResult {
  return {
    mode: 'live',
    prodUrl: 'https://roundfolio.net',
    checkedAt: '2026-12-21T08:00:00Z',
    coreRoutes: CORE_PUBLIC_ROUTES.map((p) => ({
      path: p,
      status: 200,
      ok: true,
      hasCanonical: true,
      hasJsonLd: true,
    })),
    sitemapOk: true,
    sitemapHasStaticLastmod: true,
    rssOk: true,
    rssHasLastBuildDate: true,
    robotsOk: true,
    aboutHasMailto: false,
    aboutCoversCoreTools: false,
    privacyOk: true,
    hasNaverMeta: true,
    hasAdsenseMeta: false,
    adsTxtStatus: 404,
    adminBlocked404: true,
    ingestBlocked401: true,
    publishedSlugs: ['p1', 'p2', 'p3', 'p4', 'p5'],
    publishedAudits: ['p1', 'p2', 'p3', 'p4', 'p5'].map((s) => makePublishedAudit(s)),
    draftBriefings: [],
    draftStateSource: 'api',
    ...overrides,
  };
}

function makeAnalytics(opts: {
  impressions: number;
  clicks: number;
  activePages: Array<{ key: string; impressions: number; clicks: number; ctr: number; position: number }>;
  krUsers: number;
  organicEngaged: number;
  customEvents: number;
}): RemoteAnalyticsResult {
  return {
    authIdentity: 'test@example.com',
    authKind: 'authorized_user',
    ga4: {
      status: 'ok',
      discoveredProperties: [],
      summary: {
        propertyId: '12345',
        days: 28,
        startDate: '2026-11-23',
        endDate: '2026-12-21',
        overview: {
          activeUsers: opts.krUsers,
          sessions: opts.krUsers,
          screenPageViews: opts.krUsers * 2,
          engagedSessions: opts.organicEngaged,
          engagementRate: 0.5,
          averageSessionDurationSec: 60,
          userEngagementDurationSec: 60,
        },
        korea: {
          overview: {
            activeUsers: opts.krUsers,
            sessions: opts.krUsers,
            screenPageViews: opts.krUsers * 2,
            engagedSessions: opts.organicEngaged,
            engagementRate: 0.5,
            averageSessionDurationSec: 60,
            userEngagementDurationSec: 60,
          },
          avgEngagementPerSessionSec: 60,
          topPages: [],
        },
        engaged: {
          engagedSessions: opts.organicEngaged,
          activeUsers: opts.krUsers,
          screenPageViews: opts.krUsers * 2,
          userEngagementDurationSec: 60,
          avgEngagementPerEngagedSessionSec: 60,
          nonKoreaEngagedSessions: 0,
          nonKoreaEngagedCountries: [],
        },
        countries: [],
        trafficQuality: {
          totalSessions: opts.krUsers,
          suspectedBotSessions: 0,
          suspectedBotEngagedSessions: 0,
          suspectedBotShare: 0,
          humanLikelySessions: opts.krUsers,
          humanLikelyEngagedRate: 0.5,
          reasonCounts: {
            mobile_desktop_resolution: 0,
            headless_viewport: 0,
            gtm_probe: 0,
            ga_ignore_probe: 0,
            missing_client_metadata: 0,
            non_kr_zero_engagement: 0,
          },
          topAnomalies: [],
        },
        daily: [],
        topPages: [],
        channels: [
          {
            channel: 'Organic Search',
            sessions: opts.organicEngaged,
            activeUsers: opts.krUsers,
            engagedSessions: opts.organicEngaged,
          },
        ],
        events: [],
        roundCustomEvents: [
          { eventName: 'tool_calc_run', eventCount: opts.customEvents, totalUsers: opts.krUsers },
        ],
      },
    },
    gsc: {
      status: 'ok',
      discoveredSites: [],
      summary: {
        siteUrl: 'sc-domain:roundfolio.net',
        days: 28,
        startDate: '2026-11-21',
        endDate: '2026-12-19',
        totals: {
          impressions: opts.impressions,
          clicks: opts.clicks,
          ctr: opts.impressions > 0 ? opts.clicks / opts.impressions : 0,
          position: 12.4,
        },
        daily: [],
        topQueries: [],
        topPages: opts.activePages,
      },
    },
  };
}

describe('Growth Objective RSI two-tier scoring, bottlenecks & 5-layer draft validator', () => {
  it('enforces Anti-Goodhart rules on Layer 1 leading score (drafts=0 pts, unset pre-20 AdSense gates=0 pts)', () => {
    // 0 published, 5 drafts pending -> volume MUST be 0, quality MUST be 0
    const zeroPubProbe = makeProdProbe({
      publishedSlugs: [],
      publishedAudits: [],
      draftBriefings: [
        {
          slug: EVERGREEN_ROADMAP_CATALOG[0]!.slug,
          title: '초안 1',
          sectorCode: 'other',
          readableCharCount: 2400,
          updatedAt: '2026-12-21T07:00:00Z',
        },
      ],
    });
    const zeroPubLeading = computeLeadingScore({
      prodProbe: zeroPubProbe,
      engineeringGuard: makePassingEngineeringGuard(),
    });
    expect(zeroPubLeading.axes.find((a) => a.id === 'content_volume')?.score).toBe(0);
    expect(zeroPubLeading.axes.find((a) => a.id === 'content_quality')?.score).toBe(0);
    expect(zeroPubLeading.draftPendingCount).toBe(1);
    expect(zeroPubLeading.batchProgress['Batch 1'].draft).toBe(1);
    expect(zeroPubLeading.batchProgress['Batch 1'].published).toBe(0);

    // 5 published, about mailto missing, adsense/ads.txt pending -> 10 + 20 + 10 + 15 = 55
    const fivePubLeading = computeLeadingScore({
      prodProbe: makeProdProbe(),
      engineeringGuard: makePassingEngineeringGuard(),
    });
    expect(fivePubLeading.axes.find((a) => a.id === 'content_volume')?.score).toBe(10);
    expect(fivePubLeading.axes.find((a) => a.id === 'content_quality')?.score).toBe(20);
    expect(fivePubLeading.axes.find((a) => a.id === 'adsense_readiness')?.score).toBe(10);
    expect(fivePubLeading.axes.find((a) => a.id === 'technical_guard')?.score).toBe(15);
    expect(fivePubLeading.totalScore).toBe(55);
    expect(
      fivePubLeading.adsenseGates.find((g) => g.id === 'adsense_account_meta')?.status,
    ).toBe('pre_20_pending');
    expect(fivePubLeading.adsenseGates.find((g) => g.id === 'ads_txt_200')?.status).toBe(
      'pre_20_pending',
    );

    // Raw markdown leak deducts 2 pts per leaky article
    const leakyLeading = computeLeadingScore({
      prodProbe: makeProdProbe({
        publishedAudits: [
          makePublishedAudit('p1', { hasRawMarkdownLeak: true, rawMarkdownMatches: ['**'] }),
          makePublishedAudit('p2'),
        ],
      }),
      engineeringGuard: makePassingEngineeringGuard(),
    });
    expect(leakyLeading.axes.find((a) => a.id === 'content_quality')?.score).toBe(18);
  });

  it('computes Layer 2 lagging log-scale scores cleanly and isolates offline unavailable status', () => {
    const offlineLag = computeLaggingScore({
      analytics: null,
      days: 28,
      publishedAudits: [],
    });
    expect(offlineLag.status).toBe('unavailable');
    expect(offlineLag.totalScore).toBeNull();

    // Target saturation -> 100
    const saturated = computeLaggingScore({
      analytics: makeAnalytics({
        impressions: 2000,
        clicks: 80,
        activePages: Array.from({ length: 12 }, (_, i) => ({
          key: `https://roundfolio.net/page-${i}`,
          impressions: 50,
          clicks: 5,
          ctr: 0.1,
          position: 5,
        })),
        krUsers: 150,
        organicEngaged: 60,
        customEvents: 200,
      }),
      days: 28,
      publishedAudits: [],
    });
    expect(saturated.status).toBe('ok');
    expect(saturated.totalScore).toBe(100);

    // Baseline early metrics + low-CTR & zero-impression P4 detection
    const early = computeLaggingScore({
      analytics: makeAnalytics({
        impressions: 33,
        clicks: 1,
        activePages: [
          {
            key: 'https://roundfolio.net/tools/us-stock-tax',
            impressions: 35,
            clicks: 0,
            ctr: 0,
            position: 11.2,
          },
        ],
        krUsers: 3,
        organicEngaged: 2,
        customEvents: 10,
      }),
      days: 28,
      publishedAudits: [makePublishedAudit('old-post', { publishedAt: '2026-11-01T00:00:00Z' })],
      nowMs: Date.parse('2026-12-21T08:00:00Z'),
    });
    expect(early.status).toBe('ok');
    expect(early.totalScore).toBeGreaterThan(0);
    expect(early.totalScore).toBeLessThan(40);
    expect(early.lowCtrCandidates).toHaveLength(1);
    expect(early.zeroImpressionTargets).toContain('/tools/tax-saving-accounts');
    expect(early.zeroImpressionTargets).toContain('/tools/dividend-tax');
    expect(early.zeroImpressionTargets).toContain('/investor-life');
    expect(early.zeroImpressionTargets).toContain('/briefings/old-post');
  });

  it('orders deterministic bottlenecks strictly P0 -> P1 -> P2 -> P3 -> P4', () => {
    const guardOk = makePassingEngineeringGuard();
    const emptyLag = computeLaggingScore({ analytics: null, days: 28, publishedAudits: [] });

    // P0 wins over P1 when engineering guard fails
    const p0Probe = makeProdProbe({
      draftBriefings: [
        {
          slug: EVERGREEN_ROADMAP_CATALOG[0]!.slug,
          title: '초안 1',
          sectorCode: 'other',
          readableCharCount: 2400,
          updatedAt: '2026-12-21T07:00:00Z',
        },
      ],
    });
    const failedGuard: EngineeringGuardSnapshot = {
      ...guardOk,
      passed: false,
      totalScore: 92,
      reasons: ['app-rsi 점수 92 < 97'],
    };
    const p0List = selectGrowthBottlenecks({
      prodProbe: p0Probe,
      leading: computeLeadingScore({ prodProbe: p0Probe, engineeringGuard: failedGuard }),
      lagging: emptyLag,
      engineeringGuard: failedGuard,
      nextRoadmapTarget: EVERGREEN_ROADMAP_CATALOG[1]!,
    });
    expect(p0List[0]?.priority).toBe('P0');
    expect(p0List[1]?.priority).toBe('P1');

    // P1 wins when no P0 and draft is pending
    const p1List = selectGrowthBottlenecks({
      prodProbe: p0Probe,
      leading: computeLeadingScore({ prodProbe: p0Probe, engineeringGuard: guardOk }),
      lagging: emptyLag,
      engineeringGuard: guardOk,
      nextRoadmapTarget: EVERGREEN_ROADMAP_CATALOG[1]!,
    });
    expect(p1List[0]?.priority).toBe('P1');
    expect(p1List[0]?.previewPath).toBe(`/briefings/${EVERGREEN_ROADMAP_CATALOG[0]!.slug}`);

    // P2 wins when no drafts pending and < 20 published
    const p2Probe = makeProdProbe();
    const nextTarget = pickNextRoadmapTarget(new Set(p2Probe.publishedSlugs), new Set());
    expect(nextTarget?.rank).toBe(1);
    const p2List = selectGrowthBottlenecks({
      prodProbe: p2Probe,
      leading: computeLeadingScore({ prodProbe: p2Probe, engineeringGuard: guardOk }),
      lagging: emptyLag,
      engineeringGuard: guardOk,
      nextRoadmapTarget: nextTarget,
    });
    expect(p2List[0]?.priority).toBe('P2');
    expect(p2List.some((b) => b.id === 'p2_pre20_about_email')).toBe(true);

    // P3 wins when >= 20 published and adsense gates still unset
    const twentySlugs = EVERGREEN_ROADMAP_CATALOG.map((item) => item.slug);
    const p3Probe = makeProdProbe({
      publishedSlugs: twentySlugs,
      publishedAudits: twentySlugs.map((s) => makePublishedAudit(s)),
      aboutHasMailto: true,
      hasAdsenseMeta: false,
      adsTxtStatus: 404,
    });
    const p3List = selectGrowthBottlenecks({
      prodProbe: p3Probe,
      leading: computeLeadingScore({ prodProbe: p3Probe, engineeringGuard: guardOk }),
      lagging: emptyLag,
      engineeringGuard: guardOk,
      nextRoadmapTarget: null,
    });
    expect(p3List[0]?.priority).toBe('P3');

    // P4 wins when >= 20 published and all AdSense gates passed
    const p4Probe = makeProdProbe({
      publishedSlugs: twentySlugs,
      publishedAudits: twentySlugs.map((s) => makePublishedAudit(s)),
      aboutHasMailto: true,
      hasAdsenseMeta: true,
      adsTxtStatus: 200,
    });
    const p4Lag = computeLaggingScore({
      analytics: makeAnalytics({
        impressions: 50,
        clicks: 0,
        activePages: [
          {
            key: 'https://roundfolio.net/tools/us-stock-tax',
            impressions: 50,
            clicks: 0,
            ctr: 0,
            position: 9.5,
          },
        ],
        krUsers: 10,
        organicEngaged: 5,
        customEvents: 15,
      }),
      days: 28,
      publishedAudits: [],
    });
    const p4List = selectGrowthBottlenecks({
      prodProbe: p4Probe,
      leading: computeLeadingScore({ prodProbe: p4Probe, engineeringGuard: guardOk }),
      lagging: p4Lag,
      engineeringGuard: guardOk,
      nextRoadmapTarget: null,
    });
    expect(p4List[0]?.priority).toBe('P4');
  });

  it('extracts nested prose divs accurately and audits rendered briefing HTML', () => {
    expect(normalizeProdBaseUrl('')).toBe('https://roundfolio.net');
    expect(normalizeProdBaseUrl('   ')).toBe('https://roundfolio.net');
    expect(normalizeProdBaseUrl('https://roundfolio.net///')).toBe('https://roundfolio.net');

    // Sitemap lastmod check must anchor host root `/` (no false positive on trailing slash) & allow whitespace
    const missingHomeXml = `<urlset>
      <url><loc>https://roundfolio.net/briefings/foo/</loc><lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/investor-life</loc><lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools</loc><lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools/us-stock-tax</loc><lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools/tax-saving-accounts</loc><lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/research</loc><lastmod>2026-12-20</lastmod></url>
    </urlset>`;
    expect(hasStaticLastmodInSitemap(missingHomeXml)).toBe(false);

    const missingDividendXml = `<urlset>
      <url><loc>https://roundfolio.net/</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/investor-life</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools/us-stock-tax</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools/tax-saving-accounts</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/research</loc>\n  <lastmod>2026-12-20</lastmod></url>
    </urlset>`;
    expect(hasStaticLastmodInSitemap(missingDividendXml)).toBe(false);

    const missingQ1Wave1Xml = `<urlset>
      <url><loc>https://roundfolio.net/</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/investor-life</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools/us-stock-tax</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools/tax-saving-accounts</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools/dividend-tax</loc>\n  <lastmod>2026-12-22</lastmod></url>
      <url><loc>https://roundfolio.net/research</loc>\n  <lastmod>2026-12-20</lastmod></url>
    </urlset>`;
    expect(hasStaticLastmodInSitemap(missingQ1Wave1Xml)).toBe(false);

    const prettyValidXml = `<urlset>
      <url><loc>https://roundfolio.net/</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/investor-life</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools/us-stock-tax</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools/tax-saving-accounts</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools/dividend-tax</loc>\n  <lastmod>2026-12-22</lastmod></url>
      <url><loc>https://roundfolio.net/tools/us-etf-real-cost</loc>\n  <lastmod>2026-12-25</lastmod></url>
      <url><loc>https://roundfolio.net/tools/productive-isa</loc>\n  <lastmod>2026-12-25</lastmod></url>
      <url><loc>https://roundfolio.net/tools/dependent-1m-check</loc>\n  <lastmod>2026-12-25</lastmod></url>
      <url><loc>https://roundfolio.net/tools/scenarios</loc>\n  <lastmod>2026-12-25</lastmod></url>
      <url><loc>https://roundfolio.net/research</loc>\n  <lastmod>2026-12-20</lastmod></url>
    </urlset>`;
    expect(hasStaticLastmodInSitemap(prettyValidXml)).toBe(true);

    const html = `<!doctype html><html><head>
      <script type="application/ld+json">{"@graph":[{"@type":"Article","datePublished":"2026-12-01","image":{"url":"https://roundfolio.net/og/other.png"}}]}</script>
    </head><body>
      <div data-testid="briefing-prose-body" class="editorial-prose">
        <div class="table-wrap"><table><tr><td>표 셀 내용</td></tr></table></div>
        <figure data-editorial-chart="bar"><div>차트 텍스트 제외</div></figure>
        <p>${'가나다라마바사아자차 '.repeat(180)}</p>
      </div>
      <section data-testid="briefing-contextual-hubs"></section>
    </body></html>`;
    const inner = extractDivInnerHtmlByMarker(html, 'data-testid="briefing-prose-body"');
    expect(inner).toContain('가나다라마바사아자차');
    const audited = auditBriefingHtml('sample-slug', 'https://roundfolio.net/briefings/sample-slug', 200, html);
    expect(audited.ok).toBe(true);
    expect(audited.meets1500Chars).toBe(true);
    expect(audited.hasArticleJsonLd).toBe(true);
    expect(audited.hasArticleImage).toBe(true);
    expect(audited.hasContextualHubs).toBe(true);
    expect(audited.hasRawMarkdownLeak).toBe(false);
    expect(audited.publishedAt).toBe('2026-12-01');
  });

  it('validates Roadmap #1 draft cleanly and rejects density, style, chart DSL, raw markdown, and hub mismatches', () => {
    const draft01 = JSON.parse(fs.readFileSync(DRAFT_01_PATH, 'utf-8')) as Record<string, unknown>;
    const passRes = validateEditorialDraft(draft01);
    expect(passRes.ok, JSON.stringify(passRes.issues)).toBe(true);
    expect(passRes.readableCharCount).toBeGreaterThanOrEqual(2200);
    expect(passRes.readableCharCount).toBeLessThanOrEqual(2600);
    expect(passRes.tableCount).toBe(2);
    expect(passRes.chartCount).toBe(1);
    expect(passRes.highSeverityStyleCount).toBe(0);
    expect(passRes.expectedHub).toBe('/tools/dependent-1m-check');
    expect(passRes.matchedHubs).toContain('/tools/dependent-1m-check');
    expect(passRes.matchedHubs).toContain('/tools/us-stock-tax');

    // 1. Short body (< 1,500 chars) rejected
    const shortRes = validateEditorialDraft({
      ...draft01,
      bodyMarkdown: '짧은 본문 테스트입니다. '.repeat(45),
    });
    expect(shortRes.ok).toBe(false);
    expect(shortRes.issues.some((i) => i.gate === 'density')).toBe(true);

    // 2. Forbidden AI title punctuation & body cliche rejected
    const badStyleRes = validateEditorialDraft({
      ...draft01,
      title: "자녀 해외주식 — '부양가족' 공제 탈락의 구조",
      bodyMarkdown: `${String(draft01.bodyMarkdown)}\n\n결국 공식이 깨졌다. 앞으로 지켜보려고 한다.`,
    });
    expect(badStyleRes.ok).toBe(false);
    expect(badStyleRes.issues.some((i) => i.gate === 'style')).toBe(true);

    // 3. Broken chart DSL rejected
    const brokenChartRes = validateEditorialDraft({
      ...draft01,
      bodyMarkdown: `${String(draft01.bodyMarkdown)}\n\n\`\`\`chart\ntype: unknown-chart\nA: 10\n\`\`\``,
    });
    expect(brokenChartRes.ok).toBe(false);
    expect(brokenChartRes.issues.some((i) => i.gate === 'markdown_chart')).toBe(true);

    // 4. Raw `**` markdown leak in rendered prose rejected
    const rawMdRes = validateEditorialDraft({
      ...draft01,
      bodyMarkdown: `${String(draft01.bodyMarkdown)}\n\n닫히지 않은 **볼드 문장이다.`,
    });
    expect(rawMdRes.ok).toBe(false);
    expect(rawMdRes.issues.some((i) => i.gate === 'markdown_chart')).toBe(true);

    // 5. Roadmap #4 slug (/investor-life) with tax-only keywords fails content-based internal_links gate even with curated preset
    const wrongHubRes = validateEditorialDraft({
      ...draft01,
      slug: 'korea-household-net-worth-2026-mean-vs-median',
    });
    expect(wrongHubRes.ok).toBe(false);
    expect(wrongHubRes.expectedHub).toBe('/investor-life');
    expect(wrongHubRes.issues.some((i) => i.gate === 'internal_links')).toBe(true);

    // 6. Duplicate H1 heading in bodyMarkdown & raw markdown inside checkpoints rejected
    const h1BodyRes = validateEditorialDraft({
      ...draft01,
      bodyMarkdown: `# 중복 H1 제목\n\n${String(draft01.bodyMarkdown)}\n\n- 연말 결제일 기준 차익이 100만 원 이하인지`,
    });
    expect(h1BodyRes.ok).toBe(false);
    expect(h1BodyRes.issues.some((i) => i.gate === 'style' && i.message.includes('H1'))).toBe(true);
    expect(h1BodyRes.issues.some((i) => i.gate === 'style' && i.message.includes('미완결'))).toBe(true);
    expect(h1BodyRes.issues.every((i) => !i.message.includes('—'))).toBe(true);

    const leakyCheckpointRes = validateEditorialDraft({
      ...draft01,
      checkpoints: [{ label: '**원시 마크다운** 체크포인트', status: 'watch', note: '확인' }],
    });
    expect(leakyCheckpointRes.ok).toBe(false);
    expect(leakyCheckpointRes.issues.some((i) => i.gate === 'style')).toBe(true);
  });

  it('pushes validated Roadmap #1 draft to local SQLite as draft and enforces overwrite & published protections', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'round-growth-rsi-'));
    const sqlitePath = path.join(tmpDir, 'test-local.sqlite');
    const migrationsDir = path.join(REPO_ROOT, 'apps', 'web', 'migrations');
    const db = new LocalSqliteD1(sqlitePath);
    try {
      for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
        db.raw.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf-8'));
      }
      db.close();

      // Verify CLI arg parsing
      const parsedArgs = parseGrowthCliArgs([
        '--push-draft',
        DRAFT_01_PATH,
        '--target=local',
        '--overwrite-draft',
        '--days',
        '14',
      ]);
      expect(parsedArgs).toMatchObject({
        pushDraftPath: DRAFT_01_PATH,
        target: 'local',
        overwriteDraft: true,
        days: 14,
      });
      expect(() => parseGrowthCliArgs(['--push-draft', DRAFT_01_PATH, '--target=prod'])).toThrow(
        /Invalid --target/,
      );
      expect(() => parseGrowthCliArgs(['--validate-draft'])).toThrow(/Missing required value/);
      expect(() => parseGrowthCliArgs(['--push-draft'])).toThrow(/Missing required value/);

      const first = await pushValidatedDraft({
        repoRoot: REPO_ROOT,
        draftPath: DRAFT_01_PATH,
        target: 'local',
        overwriteDraft: false,
        sqlitePath,
      });
      expect(first.ok).toBe(true);
      expect(first.payload?.action).toBe('inserted');
      expect(first.payload?.status).toBe('draft');

      const second = await pushValidatedDraft({
        repoRoot: REPO_ROOT,
        draftPath: DRAFT_01_PATH,
        target: 'local',
        overwriteDraft: true,
        sqlitePath,
      });
      expect(second.ok).toBe(true);
      expect(second.payload?.action).toBe('updated_draft');

      // Mark published and confirm 409 conflict blocks overwrite
      const dbCheck = new LocalSqliteD1(sqlitePath);
      dbCheck.raw.exec(
        "UPDATE briefings SET status = 'published', published_at = '2026-12-21T00:00:00Z' WHERE slug = 'us-stock-dependent-1m-deduction-minor-gift'",
      );
      dbCheck.close();

      const blocked = await pushValidatedDraft({
        repoRoot: REPO_ROOT,
        draftPath: DRAFT_01_PATH,
        target: 'local',
        overwriteDraft: true,
        sqlitePath,
      });
      expect(blocked.ok).toBe(false);
      expect(blocked.statusCode).toBe(409);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('deduplicates >20 GSC URLs, enforces AGENTS.md clean headings across P0-P4, escapes table cells, and ignores metadata.sqlite', () => {
    const guardOk = makePassingEngineeringGuard();
    const twentyFiveSlugs = Array.from({ length: 25 }, (_, i) => `evergreen-post-${i + 1}`);
    const twentyFiveAudits = twentyFiveSlugs.map((slug) =>
      makePublishedAudit(slug, { publishedAt: '2026-11-01T00:00:00Z' }),
    );
    const activePages = [
      { key: 'https://roundfolio.net/tools/us-stock-tax', impressions: 40, clicks: 3, ctr: 0.075, position: 6 },
      { key: 'http://roundfolio.net/tools/us-stock-tax/', impressions: 5, clicks: 0, ctr: 0, position: 8 },
      { key: 'https://roundfolio.net/tools/us-stock-tax?ref=share', impressions: 3, clicks: 0, ctr: 0, position: 9 },
      { key: '', impressions: 9, clicks: 0, ctr: 0, position: 10 },
      { key: 'https://roundfolio.net/tools/tax-saving-accounts', impressions: 25, clicks: 2, ctr: 0.08, position: 7 },
      { key: 'https://roundfolio.net/tools/dividend-tax', impressions: 18, clicks: 1, ctr: 0.0556, position: 8 },
      { key: 'https://roundfolio.net/investor-life', impressions: 15, clicks: 1, ctr: 0.0667, position: 9 },
      ...twentyFiveSlugs.slice(0, 24).map((slug, idx) => ({
        key: `https://roundfolio.net/briefings/${slug}`,
        impressions: 20 + idx,
        clicks: 1,
        ctr: 0.05,
        position: 8,
      })),
    ];

    const lagging = computeLaggingScore({
      analytics: makeAnalytics({
        impressions: 900,
        clicks: 40,
        activePages,
        krUsers: 30,
        organicEngaged: 20,
        customEvents: 50,
      }),
      days: 28,
      publishedAudits: twentyFiveAudits,
      nowMs: Date.parse('2026-12-21T08:00:00Z'),
    });
    expect(lagging.rawKpis.activeGscPages).toBe(28);
    expect(lagging.zeroImpressionTargets).toEqual(['/briefings/evergreen-post-25']);

    // Check P0/P1/P2/P3/P4 reports emit zero em-dashes and zero AGENTS.md decorative punctuation in headings
    const scenarios = [
      {
        probe: makeProdProbe({
          aboutHasMailto: false,
          hasAdsenseMeta: false,
          adsTxtStatus: 404,
          draftBriefings: [
            {
              slug: 'sample-draft-p1',
              title: '자녀 해외주식 세금 비교 | 2026년 기준',
              sectorCode: 'other',
              readableCharCount: 2300,
              updatedAt: '2026-12-21T08:00:00Z',
            },
          ],
        }),
        nextTarget: EVERGREEN_ROADMAP_CATALOG[0]!,
      },
      {
        probe: makeProdProbe({
          publishedSlugs: twentyFiveSlugs,
          publishedAudits: twentyFiveAudits,
          aboutHasMailto: false,
          hasAdsenseMeta: false,
          adsTxtStatus: 404,
        }),
        nextTarget: null,
      },
    ];

    for (const scenario of scenarios) {
      const leading = computeLeadingScore({ prodProbe: scenario.probe, engineeringGuard: guardOk });
      const allBottlenecks = selectGrowthBottlenecks({
        prodProbe: scenario.probe,
        leading,
        lagging,
        engineeringGuard: guardOk,
        nextRoadmapTarget: scenario.nextTarget,
      });
      for (const b of allBottlenecks) {
        expect(hasDecorativePunctuation(b.title), `Bottleneck title failed AGENTS.md: ${b.title}`).toBe(false);
      }
      const topBottlenecks = allBottlenecks.slice(0, 3);
      const adsenseMaturation = evaluateAdsenseMaturation({
        state: createDefaultMaturationState(),
        leading,
        lagging,
        engineeringGuard: guardOk,
        prodProbe: scenario.probe,
      });
      const report: GrowthReport = {
        schemaVersion: 1,
        generatedAt: '2026-12-21T09:00:00.000Z',
        prodUrl: 'https://roundfolio.net',
        days: 28,
        offline: false,
        git: { branch: 'main', commitSha: '9615f6c', dirty: false },
        leading,
        lagging,
        engineeringGuard: guardOk,
        prodProbe: scenario.probe,
        adsenseMaturation,
        topBottlenecks,
        nextAction: topBottlenecks[0] ?? null,
        nextRoadmapTarget: scenario.nextTarget,
        deltaFromPrevious: null,
      };
      const md = formatGrowthReportMarkdown(report);
      const consoleSummary = formatGrowthConsoleSummary(report);
      expect(md).not.toContain('—');
      expect(consoleSummary).not.toContain('—');
      for (const line of md.split(/\r?\n/)) {
        const hm = line.match(/^#{1,6}\s+(.+)$/);
        if (hm) {
          expect(hasDecorativePunctuation(hm[1]!), `Heading failed AGENTS.md check: ${hm[1]}`).toBe(false);
        }
      }
      if (scenario.probe.draftBriefings.length > 0) {
        expect(md).toContain('자녀 해외주식 세금 비교 \\| 2026년 기준');
      }
    }

    // Local Wrangler D1 discovery must skip newer metadata.sqlite and pick DB with briefings table
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'round-growth-d1-'));
    try {
      const d1Dir = path.join(tmpRoot, 'apps', 'web', '.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject');
      fs.mkdirSync(d1Dir, { recursive: true });
      const realDbPath = path.join(d1Dir, 'real-d1.sqlite');
      const realDb = new LocalSqliteD1(realDbPath);
      realDb.raw.exec('CREATE TABLE briefings (id TEXT PRIMARY KEY)');
      realDb.close();
      const metaPath = path.join(d1Dir, 'metadata.sqlite');
      const metaDb = new LocalSqliteD1(metaPath);
      metaDb.raw.exec('CREATE TABLE _mf_meta (k TEXT PRIMARY KEY)');
      metaDb.close();
      const newer = new Date(Date.now() + 10_000);
      fs.utimesSync(metaPath, newer, newer);
      expect(findLocalWranglerSqliteFile(tmpRoot)).toBe(realDbPath);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }

    // Contact email detection must handle both plain mailto: and Cloudflare Email Obfuscation
    expect(decodeCloudflareEmailHex('204f5053604558414d504c450e434f4d')).toBe('ops@example.com');
    expect(hasAboutContactEmailInHtml('<a href="mailto:ops@example.com">ops@example.com</a>')).toBe(true);
    expect(
      hasAboutContactEmailInHtml(
        '<a href="/cdn-cgi/l/email-protection#204f5053604558414d504c450e434f4d"><span class="__cf_email__" data-cfemail="204f5053604558414d504c450e434f4d">[email&#160;protected]</span></a>',
      ),
    ).toBe(true);
    expect(hasAboutContactEmailInHtml('<span data-cfemail="deadbeef">not-an-email</span>')).toBe(false);
    expect(hasAboutContactEmailInHtml('<p>추후 안내되는 공식 이메일 채널</p>')).toBe(false);
  });

  it('evaluates 4-gate AdSense Go/No-Go maturation criteria, /about prose scope, and CLI recording', () => {
    // 1. /about core tools probe must inspect editorial-prose body, not global nav links
    const navOnlyAboutHtml = `<html><body>
      <header><nav><a href="/tools/us-stock-tax">계산기</a><a href="/investor-life">투자 인생</a></nav></header>
      <article><div class="editorial-prose"><p>밸류체인 리서치만 안내하는 기존 소개글입니다.</p></div></article>
    </body></html>`;
    expect(hasAboutCoreToolsCoverage(navOnlyAboutHtml)).toBe(false);

    const updatedAboutHtml = `<html><body>
      <header><nav><a href="/tools">도구</a></nav></header>
      <article><div class="editorial-prose">
        <p><a href="/tools/us-stock-tax">해외주식 양도소득세 계산기</a>와 <a href="/investor-life">투자 인생 시뮬레이션</a>을 운영합니다.</p>
      </div></article>
    </body></html>`;
    expect(hasAboutCoreToolsCoverage(updatedAboutHtml)).toBe(true);

    const guardOk = makePassingEngineeringGuard();
    const baseSlugs = Array.from({ length: 25 }, (_, i) => `base-post-${i + 1}`);
    const baseAudits = baseSlugs.map((slug) =>
      makePublishedAudit(slug, { publishedAt: '2026-12-20T09:00:00Z' }),
    );
    const fullLayer1Probe = makeProdProbe({
      aboutHasMailto: true,
      aboutCoversCoreTools: true,
      hasAdsenseMeta: true,
      adsTxtStatus: 200,
      publishedSlugs: baseSlugs,
      publishedAudits: baseAudits,
    });
    const fullLeading = computeLeadingScore({ prodProbe: fullLayer1Probe, engineeringGuard: guardOk });
    expect(fullLeading.totalScore).toBe(100);

    const earlyLag = computeLaggingScore({
      analytics: makeAnalytics({
        impressions: 35,
        clicks: 1,
        activePages: Array.from({ length: 10 }, (_, i) => ({
          key: `https://roundfolio.net/p-${i}`,
          impressions: 3,
          clicks: 0,
          ctr: 0,
          position: 15,
        })),
        krUsers: 3,
        organicEngaged: 2,
        customEvents: 8,
      }),
      days: 28,
      publishedAudits: baseAudits,
    });

    // 2. Baseline state right after trust audit: 1/4 NO-GO (only gate_trust_and_layer1 passes)
    const stateDay1 = {
      ...createDefaultMaturationState(),
      siteQueryIndexedUrls: 10,
      siteQueryCheckedAt: '2026-12-21',
      trustAudit: { aboutUpdated: true, missingSourceUrlsFilled: true },
    };
    const day1Eval = evaluateAdsenseMaturation({
      state: stateDay1,
      leading: fullLeading,
      lagging: earlyLag,
      engineeringGuard: guardOk,
      prodProbe: fullLayer1Probe,
    });
    expect(day1Eval.verdict).toBe('NO-GO');
    expect(day1Eval.passedCount).toBe(1);
    expect(day1Eval.gates.find((g) => g.id === 'gate_trust_and_layer1')?.passed).toBe(true);
    expect(day1Eval.gates.find((g) => g.id === 'gate_google_indexed')?.passed).toBe(false);
    expect(day1Eval.gates.find((g) => g.id === 'gate_sustained_cadence')?.passed).toBe(false);
    expect(day1Eval.gates.find((g) => g.id === 'gate_early_traction')?.passed).toBe(false);

    // 3. Anti-Goodhart cadence check: 4 new articles dumped on ONE single day fails >=3 distinct dates
    const sameDayNewSlugs = ['new-1', 'new-2', 'new-3', 'new-4'];
    const sameDayProbe = makeProdProbe({
      aboutHasMailto: true,
      aboutCoversCoreTools: true,
      hasAdsenseMeta: true,
      adsTxtStatus: 200,
      publishedSlugs: [...baseSlugs, ...sameDayNewSlugs],
      publishedAudits: [
        ...baseAudits,
        ...sameDayNewSlugs.map((slug) => makePublishedAudit(slug, { publishedAt: '2026-12-22T09:00:00Z' })),
      ],
    });
    const sameDayEval = evaluateAdsenseMaturation({
      state: stateDay1,
      leading: computeLeadingScore({ prodProbe: sameDayProbe, engineeringGuard: guardOk }),
      lagging: earlyLag,
      engineeringGuard: guardOk,
      prodProbe: sameDayProbe,
    });
    expect(sameDayEval.gates.find((g) => g.id === 'gate_sustained_cadence')?.passed).toBe(false);

    // 4. All 4 gates met -> GO (4/4)
    const spreadNewAudits = [
      makePublishedAudit('new-1', { publishedAt: '2026-12-22T09:00:00Z' }),
      makePublishedAudit('new-2', { publishedAt: '2026-12-25T09:00:00Z' }),
      makePublishedAudit('new-3', { publishedAt: '2026-12-29T09:00:00Z' }),
      makePublishedAudit('new-4', { publishedAt: '2027-01-02T09:00:00Z' }),
    ];
    const goProbe = makeProdProbe({
      aboutHasMailto: true,
      aboutCoversCoreTools: true,
      hasAdsenseMeta: true,
      adsTxtStatus: 200,
      publishedSlugs: [...baseSlugs, 'new-1', 'new-2', 'new-3', 'new-4'],
      publishedAudits: [...baseAudits, ...spreadNewAudits],
    });
    const goLag = computeLaggingScore({
      analytics: makeAnalytics({
        impressions: 145,
        clicks: 6,
        activePages: Array.from({ length: 18 }, (_, i) => ({
          key: `https://roundfolio.net/briefings/p-${i}`,
          impressions: 8,
          clicks: 0,
          ctr: 0,
          position: 12,
        })),
        krUsers: 24,
        organicEngaged: 14,
        customEvents: 30,
      }),
      days: 28,
      publishedAudits: goProbe.publishedAudits,
    });
    const goEval = evaluateAdsenseMaturation({
      state: { ...stateDay1, siteQueryIndexedUrls: 22, siteQueryCheckedAt: '2027-01-04' },
      leading: computeLeadingScore({ prodProbe: goProbe, engineeringGuard: guardOk }),
      lagging: goLag,
      engineeringGuard: guardOk,
      prodProbe: goProbe,
    });
    expect(goEval.verdict).toBe('GO');
    expect(goEval.passedCount).toBe(4);

    // 5. CLI flag parsing + state persistence in temp dir
    const parsedMat = parseGrowthCliArgs([
      '--record-maturation',
      '--indexed-urls',
      '22',
      '--gsc-batch',
      'day1',
      '--naver-submitted',
      '--share-note',
      '지인 카톡방 양도세 계산기 공유',
      '--about-updated',
      '--sources-filled',
    ]);
    expect(parsedMat).toMatchObject({
      recordMaturation: true,
      indexedUrls: 22,
      gscBatch: 'day1',
      naverSubmitted: true,
      shareNote: '지인 카톡방 양도세 계산기 공유',
      aboutUpdated: true,
      sourcesFilled: true,
    });
    expect(() => parseGrowthCliArgs(['--record-maturation', '--indexed-urls', 'abc'])).toThrow(
      /Invalid --indexed-urls/,
    );
    expect(() => parseGrowthCliArgs(['--record-maturation', '--indexed-urls', '-3'])).toThrow(
      /Invalid --indexed-urls/,
    );

    const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'round-maturation-'));
    try {
      const firstRec = recordMaturationUpdate(tmpRepo, {
        indexedUrls: 22,
        gscBatch: 'day1',
        naverSubmitted: true,
        shareNote: '양도세 계산기 공유',
        aboutUpdated: true,
        sourcesFilled: true,
        nowDate: '2026-12-21',
      });
      expect(firstRec.state.siteQueryIndexedUrls).toBe(22);
      expect(firstRec.state.siteQueryCheckedAt).toBe('2026-12-21');
      expect(firstRec.state.naverSubmittedAt).toBe('2026-12-21');
      expect(firstRec.state.gscSubmittedBatches).toEqual(['2026-12-21: day1']);
      expect(firstRec.state.naturalShareLogs).toEqual(['2026-12-21: 양도세 계산기 공유']);
      expect(firstRec.state.trustAudit).toEqual({
        aboutUpdated: true,
        missingSourceUrlsFilled: true,
      });

      // Repeat identical batch should not duplicate
      recordMaturationUpdate(tmpRepo, { gscBatch: 'day1', nowDate: '2026-12-21' });
      const reloaded = loadMaturationState(tmpRepo);
      expect(reloaded.gscSubmittedBatches).toEqual(['2026-12-21: day1']);
    } finally {
      fs.rmSync(tmpRepo, { recursive: true, force: true });
    }
  });

  it('calibrates early-stage low-CTR thresholds and surfaces GSC 404 URLs and NO-GO AdSense maturation gates', () => {
    const guardOk = makePassingEngineeringGuard();
    const liveSlugs = Array.from({ length: 22 }, (_, i) => `live-post-${i + 1}`);
    const probe = makeProdProbe({
      publishedSlugs: liveSlugs,
      publishedAudits: liveSlugs.map((slug) =>
        makePublishedAudit(slug, { publishedAt: '2026-12-20T09:00:00Z' }),
      ),
      aboutHasMailto: true,
      aboutCoversCoreTools: true,
      hasAdsenseMeta: true,
      adsTxtStatus: 200,
    });

    // Early-stage (<500 total impressions): flags imp >= 8, ctr < 0.02, pos <= 15
    const earlyAnalytics = makeAnalytics({
      impressions: 91,
      clicks: 1,
      activePages: [
        {
          key: 'https://roundfolio.net/briefings/live-post-1',
          impressions: 14,
          clicks: 0,
          ctr: 0,
          position: 5.86,
        },
        {
          key: 'https://roundfolio.net/briefings/deleted-404-slug',
          impressions: 11,
          clicks: 0,
          ctr: 0,
          position: 6.0,
        },
        {
          key: 'https://roundfolio.net/tools/us-stock-tax',
          impressions: 16,
          clicks: 0,
          ctr: 0,
          position: 27.56, // pos > 15 -> not flagged in early-stage
        },
        {
          key: 'https://roundfolio.net/tools/tax-saving-accounts',
          impressions: 4,
          clicks: 0,
          ctr: 0,
          position: 10.0, // imp < 8 -> not flagged
        },
        {
          key: 'https://roundfolio.net/investor-life',
          impressions: 1,
          clicks: 0,
          ctr: 0,
          position: 65,
        },
      ],
      krUsers: 6,
      organicEngaged: 0,
      customEvents: 18,
    });
    const earlyLag = computeLaggingScore({
      analytics: earlyAnalytics,
      days: 28,
      publishedAudits: probe.publishedAudits,
    });
    expect(earlyLag.lowCtrCandidates.map((c) => c.url)).toEqual([
      'https://roundfolio.net/briefings/live-post-1',
      'https://roundfolio.net/briefings/deleted-404-slug',
    ]);
    expect(earlyLag.zeroImpressionTargets).toContain('/tools/dividend-tax');

    // Mature site (>=500 total impressions): requires imp >= 30 (imp 14 at pos 5.86 is NOT flagged)
    const matureLag = computeLaggingScore({
      analytics: makeAnalytics({
        impressions: 600,
        clicks: 25,
        activePages: [
          {
            key: 'https://roundfolio.net/briefings/live-post-1',
            impressions: 14,
            clicks: 0,
            ctr: 0,
            position: 5.86,
          },
          {
            key: 'https://roundfolio.net/briefings/live-post-2',
            impressions: 35,
            clicks: 0,
            ctr: 0,
            position: 18.5,
          },
        ],
        krUsers: 40,
        organicEngaged: 25,
        customEvents: 60,
      }),
      days: 28,
      publishedAudits: probe.publishedAudits,
    });
    expect(matureLag.lowCtrCandidates.map((c) => c.url)).toEqual([
      'https://roundfolio.net/briefings/live-post-2',
    ]);

    // Cross-reference GSC exposed 404 briefings against live sitemap slugs
    const missingLive = findGscExposedMissingUrls(earlyAnalytics, probe);
    expect(missingLive).toEqual([
      {
        url: 'https://roundfolio.net/briefings/deleted-404-slug',
        path: '/briefings/deleted-404-slug',
        impressions: 11,
        clicks: 0,
        position: 6.0,
      },
    ]);

    const leading = computeLeadingScore({ prodProbe: probe, engineeringGuard: guardOk });
    const maturation = evaluateAdsenseMaturation({
      state: {
        ...createDefaultMaturationState(),
        siteQueryIndexedUrls: 10,
        trustAudit: { aboutUpdated: true, missingSourceUrlsFilled: true },
      },
      leading,
      lagging: earlyLag,
      engineeringGuard: guardOk,
      prodProbe: probe,
    });
    expect(maturation.verdict).toBe('NO-GO');

    const bottlenecks = selectGrowthBottlenecks({
      prodProbe: probe,
      leading,
      lagging: earlyLag,
      engineeringGuard: guardOk,
      nextRoadmapTarget: null,
      adsenseMaturation: maturation,
      gscMissingLiveUrls: missingLive,
    });

    expect(bottlenecks.map((b) => b.id)).toEqual([
      'p3_gsc_missing_live_urls',
      'p4_adsense_maturation_pending',
      'p4_low_ctr_optimization',
      'p4_zero_impression_targets',
    ]);
    // p4_low_ctr_optimization must exclude the 404 URL already surfaced in p3_gsc_missing_live_urls
    expect(bottlenecks[2]?.title).toContain('1건');
    expect(bottlenecks[2]?.evidence).toContain('live-post-1');
    for (const b of bottlenecks) {
      expect(hasDecorativePunctuation(b.title), `AGENTS.md violation in ${b.title}`).toBe(false);
    }
  });

  it('skips Engine B (/research, D*) entries in pickNextRoadmapTarget and P2 roadmap bottlenecks', () => {
    const engineAItems = EVERGREEN_ROADMAP_CATALOG.filter((item) => isEngineARoadmapArticle(item));
    const engineBItems = EVERGREEN_ROADMAP_CATALOG.filter((item) => !isEngineARoadmapArticle(item));

    expect(engineAItems).toHaveLength(15);
    expect(engineBItems.map((item) => item.code)).toEqual(['D1', 'D2', 'D3', 'D4', 'D5']);
    expect(engineBItems.every((item) => item.primaryHub === '/research')).toBe(true);

    // When #1..#6 are published, #7 D1 (/research) MUST be skipped in favor of #8 A3
    const firstSixSlugs = new Set(EVERGREEN_ROADMAP_CATALOG.slice(0, 6).map((item) => item.slug));
    const afterSix = pickNextRoadmapTarget(firstSixSlugs, new Set());
    expect(afterSix?.rank).toBe(8);
    expect(afterSix?.code).toBe('A3');
    expect(afterSix?.primaryHub).not.toBe('/research');

    // Explicit opt-in still finds #7 D1 when requested
    const optInEngineB = pickNextRoadmapTarget(firstSixSlugs, new Set(), { includeEngineB: true });
    expect(optInEngineB?.rank).toBe(7);
    expect(optInEngineB?.code).toBe('D1');

    // When all 15 Engine A entries are published (and all 5 D1..D5 are archived/unpublished), return null
    const allEngineASlugs = new Set(engineAItems.map((item) => item.slug));
    expect(pickNextRoadmapTarget(allEngineASlugs, new Set())).toBeNull();

    // If one Engine A entry is in drafts and the rest are published, also return null
    const fourteenEngineASlugs = new Set(engineAItems.slice(0, 14).map((item) => item.slug));
    const draftEngineASlugs = new Set([engineAItems[14]!.slug]);
    expect(pickNextRoadmapTarget(fourteenEngineASlugs, draftEngineASlugs)).toBeNull();

    // Defense-in-depth: selectGrowthBottlenecks never emits a P2 generation task for Engine B targets
    const d1Spec = engineBItems[0]!;
    const guardOk = makePassingEngineeringGuard();
    const underTwentyProbe = makeProdProbe();
    const emptyLag = computeLaggingScore({ analytics: null, days: 28, publishedAudits: [] });
    const bottlenecks = selectGrowthBottlenecks({
      prodProbe: underTwentyProbe,
      leading: computeLeadingScore({ prodProbe: underTwentyProbe, engineeringGuard: guardOk }),
      lagging: emptyLag,
      engineeringGuard: guardOk,
      nextRoadmapTarget: d1Spec,
    });
    expect(bottlenecks.some((b) => b.id.startsWith('p2_roadmap_rank_'))).toBe(false);
  });

  it('distinguishes live 301/308 archived briefing redirects from genuine 404 bleed and stays network-free offline', async () => {
    // 1. Permanent redirect target validation (same-origin non-self only)
    expect(
      validatePermanentRedirectLocation(
        '/research?topic=tech',
        'https://roundfolio.net/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap',
        'https://roundfolio.net',
        '/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap',
      ),
    ).toBe('/research?topic=tech');
    expect(
      validatePermanentRedirectLocation(
        'https://roundfolio.net/research?topic=industry',
        'https://roundfolio.net/briefings/korea-defense-backlog-us-navy-mro-comparison',
        'https://roundfolio.net',
        '/briefings/korea-defense-backlog-us-navy-mro-comparison',
      ),
    ).toBe('/research?topic=industry');
    expect(
      validatePermanentRedirectLocation(
        '//evil.example/phish',
        'https://roundfolio.net/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap',
        'https://roundfolio.net',
        '/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap',
      ),
    ).toBeNull();
    expect(
      validatePermanentRedirectLocation(
        '/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap/',
        'https://roundfolio.net/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap',
        'https://roundfolio.net',
        '/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap',
      ),
    ).toBeNull();

    // 2. Offline mode makes zero network calls
    let offlineCalls = 0;
    const offlineFetch: typeof fetch = async () => {
      offlineCalls += 1;
      return new Response(null, { status: 404 });
    };
    const offlineResult = await probeMissingBriefingRedirects({
      prodUrl: 'https://roundfolio.net',
      paths: ['/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap'],
      offline: true,
      fetchImpl: offlineFetch,
    });
    expect(offlineResult.size).toBe(0);
    expect(offlineCalls).toBe(0);

    // 3. Live redirect probe checks 301/308, HEAD->GET fallback on 405, 302 non-permanent, 404/410/500, and maxCandidates cap
    const seenMethods: string[] = [];
    const mockRedirectFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = (init?.method ?? 'GET').toUpperCase();
      expect(init?.redirect).toBe('manual');
      seenMethods.push(`${method} ${new URL(url).pathname}`);
      if (url.endsWith('/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap')) {
        return new Response(null, { status: 301, headers: { Location: '/research?topic=tech' } });
      }
      if (url.endsWith('/briefings/eli-lilly-vs-novo-nordisk-glp1-oral-pill-race')) {
        if (method === 'HEAD') {
          return new Response(null, { status: 405 });
        }
        return new Response(null, { status: 308, headers: { Location: '/research?topic=consumer' } });
      }
      if (url.endsWith('/briefings/temp-302-slug')) {
        return new Response(null, { status: 302, headers: { Location: '/research' } });
      }
      if (url.endsWith('/briefings/true-404-slug')) {
        return new Response(null, { status: 404 });
      }
      return new Response(null, { status: 500 });
    };

    const probeMap = await probeMissingBriefingRedirects({
      prodUrl: 'https://roundfolio.net',
      paths: [
        '/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap',
        '/briefings/eli-lilly-vs-novo-nordisk-glp1-oral-pill-race',
        '/briefings/temp-302-slug',
        '/briefings/true-404-slug',
        '/briefings/extra-capped-slug',
      ],
      maxCandidates: 4,
      fetchImpl: mockRedirectFetch,
    });
    expect(probeMap.size).toBe(4);
    expect(probeMap.has('/briefings/extra-capped-slug')).toBe(false);
    expect(probeMap.get('/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap')).toMatchObject({
      status: 301,
      isPermanentRedirect: true,
      redirectLocation: '/research?topic=tech',
    });
    expect(probeMap.get('/briefings/eli-lilly-vs-novo-nordisk-glp1-oral-pill-race')).toMatchObject({
      status: 308,
      isPermanentRedirect: true,
      redirectLocation: '/research?topic=consumer',
    });
    expect(seenMethods).toContain('HEAD /briefings/eli-lilly-vs-novo-nordisk-glp1-oral-pill-race');
    expect(seenMethods).toContain('GET /briefings/eli-lilly-vs-novo-nordisk-glp1-oral-pill-race');
    expect(probeMap.get('/briefings/temp-302-slug')?.isPermanentRedirect).toBe(false);
    expect(probeMap.get('/briefings/true-404-slug')).toMatchObject({
      status: 404,
      isPermanentRedirect: false,
      redirectLocation: null,
    });

    // 4. End-to-end: archived 301 slugs are excluded from p3_gsc_missing_live_urls & P4 quick-win/low-CTR, while true 404 stays flagged
    const allEngineASlugs = EVERGREEN_ROADMAP_CATALOG.filter((item) => isEngineARoadmapArticle(item)).map(
      (item) => item.slug,
    );
    const liveSlugs = [...allEngineASlugs, 'extra-live-1', 'extra-live-2', 'extra-live-3', 'extra-live-4', 'extra-live-5'];
    const liveProbe = makeProdProbe({
      publishedSlugs: liveSlugs,
      publishedAudits: liveSlugs.map((slug) => makePublishedAudit(slug)),
      aboutHasMailto: true,
      aboutCoversCoreTools: true,
      hasAdsenseMeta: true,
      adsTxtStatus: 200,
    });

    const mixedAnalytics = makeAnalytics({
      impressions: 90,
      clicks: 1,
      activePages: [
        {
          key: 'https://roundfolio.net/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap',
          impressions: 24,
          clicks: 0,
          ctr: 0,
          position: 8.5,
        },
        {
          key: 'https://roundfolio.net/briefings/eli-lilly-vs-novo-nordisk-glp1-oral-pill-race',
          impressions: 16,
          clicks: 0,
          ctr: 0,
          position: 9.2,
        },
        {
          key: 'https://roundfolio.net/briefings/true-404-slug',
          impressions: 12,
          clicks: 0,
          ctr: 0,
          position: 11.0,
        },
        {
          key: `https://roundfolio.net/briefings/${allEngineASlugs[0]!}`,
          impressions: 18,
          clicks: 0,
          ctr: 0,
          position: 10.5,
        },
      ],
      krUsers: 12,
      organicEngaged: 4,
      customEvents: 20,
    });

    const resolvedMixed = await resolveGscExposedMissingUrls({
      analytics: mixedAnalytics,
      prodProbe: liveProbe,
      fetchImpl: mockRedirectFetch,
    });
    expect(resolvedMixed.redirectedUrls.map((u) => u.path)).toEqual([
      '/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap',
      '/briefings/eli-lilly-vs-novo-nordisk-glp1-oral-pill-race',
    ]);
    expect(resolvedMixed.missingUrls).toEqual([
      {
        url: 'https://roundfolio.net/briefings/true-404-slug',
        path: '/briefings/true-404-slug',
        impressions: 12,
        clicks: 0,
        position: 11.0,
        httpStatus: 404,
      },
    ]);
    expect(findGscExposedMissingUrls(mixedAnalytics, liveProbe, { redirectProbes: resolvedMixed.redirectProbes })).toEqual(
      resolvedMixed.missingUrls,
    );

    const mixedReport = await evaluateGrowthRsi({
      repoRoot: REPO_ROOT,
      prodProbeOverride: liveProbe,
      analyticsOverride: mixedAnalytics,
      maturationStateOverride: {
        ...createDefaultMaturationState(),
        outreachPackLogs: ['2026-12-25: w01'],
      },
      fetchImpl: mockRedirectFetch,
      nowMs: Date.parse('2026-12-25T09:00:00Z'),
    });
    expect(mixedReport.nextRoadmapTarget).toBeNull();
    const p3Mixed = mixedReport.topBottlenecks.find((b) => b.id === 'p3_gsc_missing_live_urls');
    expect(p3Mixed?.title).toBe('GSC 노출 URL 중 실서버 미노출 1건');
    expect(p3Mixed?.evidence).toContain('/briefings/true-404-slug (HTTP 404, 12회, 순위 11)');
    expect(p3Mixed?.evidence).not.toContain('tsmc-asml');
    expect(mixedReport.dauObjective?.quickWinPages.map((p) => p.url)).toEqual([
      `https://roundfolio.net/briefings/${allEngineASlugs[0]!}`,
    ]);

    // 5. When ALL non-published GSC briefings return 301/308, p3_gsc_missing_live_urls MUST NOT trigger
    const redirectedOnlyAnalytics = makeAnalytics({
      impressions: 60,
      clicks: 1,
      activePages: [
        {
          key: 'https://roundfolio.net/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap',
          impressions: 24,
          clicks: 0,
          ctr: 0,
          position: 8.5,
        },
        {
          key: 'https://roundfolio.net/briefings/eli-lilly-vs-novo-nordisk-glp1-oral-pill-race',
          impressions: 16,
          clicks: 0,
          ctr: 0,
          position: 9.2,
        },
        {
          key: `https://roundfolio.net/briefings/${allEngineASlugs[0]!}`,
          impressions: 18,
          clicks: 0,
          ctr: 0,
          position: 10.5,
        },
      ],
      krUsers: 12,
      organicEngaged: 4,
      customEvents: 20,
    });
    const redirectedOnlyReport = await evaluateGrowthRsi({
      repoRoot: REPO_ROOT,
      prodProbeOverride: liveProbe,
      analyticsOverride: redirectedOnlyAnalytics,
      maturationStateOverride: {
        ...createDefaultMaturationState(),
        outreachPackLogs: ['2026-12-25: w01'],
      },
      fetchImpl: mockRedirectFetch,
      nowMs: Date.parse('2026-12-25T09:00:00Z'),
    });
    expect(redirectedOnlyReport.nextRoadmapTarget).toBeNull();
    expect(redirectedOnlyReport.topBottlenecks.some((b) => b.id === 'p3_gsc_missing_live_urls')).toBe(false);
    expect(redirectedOnlyReport.dauObjective?.quickWinPages.map((p) => p.url)).toEqual([
      `https://roundfolio.net/briefings/${allEngineASlugs[0]!}`,
    ]);
    for (const b of redirectedOnlyReport.topBottlenecks) {
      expect(hasDecorativePunctuation(b.title), `AGENTS.md violation in ${b.title}`).toBe(false);
    }
  });

  it('surfaces first-class Threads outreach attribution in DAU objective, reporter, bottlenecks, and repo maturation-state.json', async () => {
    const guardOk = makePassingEngineeringGuard();
    const liveSlugs = Array.from({ length: 25 }, (_, i) => `threads-guide-${i + 1}`);
    const liveProbe = makeProdProbe({
      publishedSlugs: liveSlugs,
      publishedAudits: liveSlugs.map((slug) => makePublishedAudit(slug)),
      aboutHasMailto: true,
      aboutCoversCoreTools: true,
      hasAdsenseMeta: true,
      adsTxtStatus: 200,
    });

    const analytics = makeAnalytics({
      impressions: 140,
      clicks: 8,
      activePages: [
        {
          key: 'https://roundfolio.net/tools/us-stock-tax',
          impressions: 120,
          clicks: 8,
          ctr: 0.0667,
          position: 7.4,
        },
      ],
      krUsers: 28,
      organicEngaged: 19,
      customEvents: 35,
    });
    analytics.ga4.summary!.koreaDaily = Array.from({ length: 7 }, (_, i) => ({
      date: `2026-12-${String(20 + i).padStart(2, '0')}`,
      activeUsers: 12,
      sessions: 16,
      screenPageViews: 32,
    }));
    analytics.ga4.summary!.koreaHuman7dAvgDau = 12;
    analytics.ga4.summary!.sources = [
      {
        channel: 'Organic Social',
        source: 'threads',
        medium: 'social',
        sessions: 9,
        activeUsers: 8,
        engagedSessions: 7,
        userEngagementDurationSec: 640,
      },
      {
        channel: 'Organic Social',
        source: 'barcelona',
        medium: 'social',
        sessions: 2,
        activeUsers: 2,
        engagedSessions: 2,
        userEngagementDurationSec: 180,
      },
      {
        channel: 'Referral',
        source: 'bridge_blog',
        medium: 'post',
        sessions: 5,
        activeUsers: 4,
        engagedSessions: 4,
        userEngagementDurationSec: 420,
      },
      {
        channel: 'Referral',
        source: 'stock_cafe',
        medium: 'post',
        sessions: 4,
        activeUsers: 4,
        engagedSessions: 3,
        userEngagementDurationSec: 310,
      },
    ];
    analytics.ga4.summary!.koreaReferrers = [
      {
        pageReferrer: 'https://l.threads.net/',
        landingPage: '/tools/us-stock-tax',
        referrerType: 'external',
        sessions: 6,
        activeUsers: 5,
        engagedSessions: 5,
        userEngagementDurationSec: 450,
      },
      {
        pageReferrer: 'https://www.threads.com/t/us-stock-tax',
        landingPage: '/tools/us-stock-tax',
        referrerType: 'external',
        sessions: 2,
        activeUsers: 2,
        engagedSessions: 2,
        userEngagementDurationSec: 160,
      },
      {
        pageReferrer: 'https://t.co/tax',
        landingPage: '/tools/us-stock-tax',
        referrerType: 'external',
        sessions: 1,
        activeUsers: 1,
        engagedSessions: 1,
        userEngagementDurationSec: 75,
      },
    ];

    const emptyMatState = createDefaultMaturationState();
    const dauObj = evaluateDauObjective({
      analytics,
      prodProbe: liveProbe,
      maturationState: emptyMatState,
      nowMs: Date.parse('2026-12-26T09:00:00Z'),
    });
    expect(dauObj.channels.externalOutreach.bridgeBlogSessions).toBe(5);
    expect(dauObj.channels.externalOutreach.stockCafeSessions).toBe(4);
    expect(dauObj.channels.externalOutreach.threadsSessions).toBe(11);
    expect(dauObj.channels.externalOutreach.otherExternalSessions).toBe(1);
    expect(dauObj.channels.externalOutreach.totalSessions).toBe(21);
    expect(dauObj.channels.externalOutreach.totalEngagedSessions).toBe(17);

    // Bottleneck mentions Threads alongside Naver Blog & Cafe when no outreach log exists
    const leading = computeLeadingScore({ prodProbe: liveProbe, engineeringGuard: guardOk });
    const lagging = computeLaggingScore({
      analytics,
      days: 28,
      publishedAudits: liveProbe.publishedAudits,
      nowMs: Date.parse('2026-12-26T09:00:00Z'),
    });
    const emptyBottlenecks = selectGrowthBottlenecks({
      prodProbe: liveProbe,
      leading,
      lagging,
      engineeringGuard: guardOk,
      nextRoadmapTarget: null,
      adsenseMaturation: evaluateAdsenseMaturation({
        state: emptyMatState,
        leading,
        lagging,
        engineeringGuard: guardOk,
        prodProbe: liveProbe,
      }),
      dauObjective: dauObj,
      nowMs: Date.parse('2026-12-26T09:00:00Z'),
    });
    const outreachBn = emptyBottlenecks.find((b) => b.id === 'p3_outreach_pack_missing');
    expect(outreachBn).toBeDefined();
    expect(outreachBn?.evidence).toContain('네이버 블로그');
    expect(outreachBn?.evidence).toContain('주식 카페');
    expect(outreachBn?.evidence).toContain('스레드(Threads)');
    expect(outreachBn?.evidence).toContain('스레드 11');
    expect(outreachBn?.action).toContain('스레드');
    expect(hasDecorativePunctuation(outreachBn?.title ?? '')).toBe(false);

    // Repo maturation-state.json records 2026-12-26 organic Threads post cleanly without personal handles
    const repoMat = loadMaturationState(REPO_ROOT);
    expect(repoMat.schemaVersion).toBe(1);
    expect(
      repoMat.naturalShareLogs.some(
        (entry) =>
          entry.startsWith('2026-12-26:') &&
          entry.includes('threads') &&
          entry.includes('https://roundfolio.net/tools/us-stock-tax'),
      ),
    ).toBe(true);
    for (const entry of [...repoMat.naturalShareLogs, ...(repoMat.outreachPackLogs ?? [])]) {
      expect(/@[a-z0-9._-]+/i.test(entry), `Personal handle leaked in maturation log: ${entry}`).toBe(
        false,
      );
    }
    expect(hasRecentOutreachLog(repoMat, Date.parse('2026-12-26T12:00:00Z'), 7)).toBe(true);

    // Full report using repo maturation-state clears p3_outreach_pack_missing and surfaces Threads in MD, console & history
    const report = await evaluateGrowthRsi({
      repoRoot: REPO_ROOT,
      prodProbeOverride: liveProbe,
      analyticsOverride: analytics,
      nowMs: Date.parse('2026-12-26T12:00:00Z'),
    });
    expect(report.topBottlenecks.some((b) => b.id === 'p3_outreach_pack_missing')).toBe(false);
    expect(report.dauObjective?.channels.externalOutreach.threadsSessions).toBe(11);
    expect(report.dauObjective?.channels.externalOutreach.loggedSharesCount).toBeGreaterThanOrEqual(1);

    const historyEntry = createGrowthHistoryEntry(report);
    expect(historyEntry.threadsSessions).toBe(11);
    expect(historyEntry.outreachSessions).toBe(21);

    const md = formatGrowthReportMarkdown(report);
    const consoleText = formatGrowthConsoleSummary(report);
    expect(md).toContain('외부 유입 (네이버 블로그, 카페, Threads)');
    expect(md).toContain('스레드 11');
    expect(md).not.toContain('—');
    expect(consoleText).toContain('Outreach 21 sess (blog 5 / cafe 4 / threads 11)');
    expect(consoleText).not.toContain('—');
    for (const line of md.split(/\r?\n/)) {
      const hm = /^#{1,6}\s+(.+)$/.exec(line);
      if (hm) {
        expect(hasDecorativePunctuation(hm[1]!), `Heading failed AGENTS.md: ${hm[1]}`).toBe(false);
      }
    }
  });

  it('preserves real Threads referrer engagement in evaluateDauObjective when source bucket has more zero-engaged preview hits', () => {
    const liveProbe = makeProdProbe();
    const analytics = makeAnalytics({
      impressions: 80,
      clicks: 2,
      activePages: [
        {
          key: 'https://roundfolio.net/tools/us-stock-tax',
          impressions: 80,
          clicks: 2,
          ctr: 0.025,
          position: 9.1,
        },
      ],
      krUsers: 6,
      organicEngaged: 2,
      customEvents: 5,
    });
    analytics.ga4.summary!.sources = [
      {
        channel: 'Unassigned',
        source: 'threads',
        medium: 'comment',
        sessions: 4,
        activeUsers: 4,
        engagedSessions: 0,
        userEngagementDurationSec: 0,
      },
      {
        channel: 'Organic Social',
        source: 'm.facebook.com',
        medium: 'referral',
        sessions: 2,
        activeUsers: 2,
        engagedSessions: 0,
        userEngagementDurationSec: 0,
      },
    ];
    analytics.ga4.summary!.koreaReferrers = [
      {
        pageReferrer: 'https://l.threads.com/',
        landingPage:
          '/tools/us-stock-tax?gain=500&loss=250&tlh=1&split=0&gift=0&logging_media_id=406046955&logging_media_author_id=987654321&ranking_info_token=GCA3YjExampleToken',
        referrerType: 'external',
        sessions: 3,
        activeUsers: 3,
        engagedSessions: 1,
        userEngagementDurationSec: 43,
      },
    ];

    const dauObj = evaluateDauObjective({
      analytics,
      prodProbe: liveProbe,
      maturationState: createDefaultMaturationState(),
      nowMs: Date.parse('2026-12-26T10:00:00Z'),
    });
    expect(dauObj.channels.externalOutreach.threadsSessions).toBe(4);
    expect(dauObj.channels.externalOutreach.otherExternalSessions).toBe(2);
    expect(dauObj.channels.externalOutreach.totalSessions).toBe(6);
    expect(dauObj.channels.externalOutreach.totalEngagedSessions).toBe(1);
  });

  it('attributes ig_text_post* Threads permalink clicks in buildOutreachBreakdown and evaluateDauObjective without over-attributing generic Facebook or Instagram', () => {
    expect(classifyOutreachChannelFromSource('ig_text_post_permalink')).toBe('threads');
    expect(classifyOutreachChannelFromSource('ig_text_post_feed')).toBe('threads');
    expect(classifyOutreachChannelFromSource('instagram')).toBeNull();
    expect(classifyOutreachChannelFromSource('m.facebook.com')).toBeNull();

    const sources = [
      {
        channel: 'Unassigned',
        source: 'threads',
        medium: 'comment',
        sessions: 5,
        activeUsers: 5,
        engagedSessions: 0,
        userEngagementDurationSec: 0,
      },
      {
        channel: 'Unassigned',
        source: 'ig_text_post_permalink',
        medium: 'comment',
        sessions: 2,
        activeUsers: 2,
        engagedSessions: 2,
        userEngagementDurationSec: 45,
      },
      {
        channel: 'Organic Social',
        source: 'm.facebook.com',
        medium: 'referral',
        sessions: 2,
        activeUsers: 2,
        engagedSessions: 0,
        userEngagementDurationSec: 0,
      },
    ];
    const koreaReferrers = [
      {
        pageReferrer: 'https://l.threads.com/',
        landingPage: '/tools/us-stock-tax?gain=500&loss=250&tlh=1&split=0&gift=0',
        referrerType: 'external' as const,
        sessions: 4,
        activeUsers: 4,
        engagedSessions: 1,
        userEngagementDurationSec: 43,
      },
    ];

    const breakdown = buildOutreachBreakdown(koreaReferrers, sources);
    expect(breakdown.threads).toEqual({
      sessions: 7,
      activeUsers: 7,
      engagedSessions: 2,
      userEngagementDurationSec: 45,
    });
    expect(breakdown.other_external).toEqual({
      sessions: 2,
      activeUsers: 2,
      engagedSessions: 0,
      userEngagementDurationSec: 0,
    });
    expect(breakdown.total).toEqual({
      sessions: 9,
      activeUsers: 9,
      engagedSessions: 2,
      userEngagementDurationSec: 45,
    });

    const analytics = makeAnalytics({
      impressions: 80,
      clicks: 2,
      activePages: [
        {
          key: 'https://roundfolio.net/tools/us-stock-tax',
          impressions: 80,
          clicks: 2,
          ctr: 0.025,
          position: 9.1,
        },
      ],
      krUsers: 9,
      organicEngaged: 2,
      customEvents: 5,
    });
    analytics.ga4.summary!.sources = sources;
    analytics.ga4.summary!.koreaReferrers = koreaReferrers;

    const dauObj = evaluateDauObjective({
      analytics,
      prodProbe: makeProdProbe(),
      maturationState: createDefaultMaturationState(),
      nowMs: Date.parse('2026-12-26T11:30:00Z'),
    });
    expect(dauObj.channels.externalOutreach.threadsSessions).toBe(7);
    expect(dauObj.channels.externalOutreach.otherExternalSessions).toBe(2);
    expect(dauObj.channels.externalOutreach.totalSessions).toBe(9);
    expect(dauObj.channels.externalOutreach.totalEngagedSessions).toBe(2);
  });

  it('verifies smoke-prod.mjs and prod-growth-probe cover all 6 calculators, /tools/scenarios, and representative scenario detail with strict canonical and JSON-LD checks', async () => {
    const expectedCalculatorsAndScenarios = [
      '/tools/us-stock-tax',
      '/tools/tax-saving-accounts',
      '/tools/dividend-tax',
      '/tools/us-etf-real-cost',
      '/tools/productive-isa',
      '/tools/dependent-1m-check',
      '/tools/scenarios',
      '/tools/scenarios/us-stock-tax-gain-5m',
    ] as const;

    // 1. Static contract check on scripts/smoke-prod.mjs (all 6 calculators + scenario hub + detail + 10 checks preserved)
    const smokeScriptPath = path.join(REPO_ROOT, 'scripts', 'smoke-prod.mjs');
    const smokeSrc = fs.readFileSync(smokeScriptPath, 'utf-8');
    const coreSeoBlock = smokeSrc.match(/const CORE_SEO_ROUTES = \[([\s\S]*?)\];/)?.[1] ?? '';
    const sitemapRoutesBlock =
      smokeSrc.match(/const SITEMAP_REQUIRED_LASTMOD_ROUTES = \[([\s\S]*?)\];/)?.[1] ?? '';
    for (const route of expectedCalculatorsAndScenarios) {
      expect(coreSeoBlock, `CORE_SEO_ROUTES missing ${route}`).toContain(`'${route}'`);
      expect(sitemapRoutesBlock, `SITEMAP_REQUIRED_LASTMOD_ROUTES missing ${route}`).toContain(
        `'${route}'`,
      );
    }
    const checkCalls = smokeSrc.match(/\bawait check\(/g) ?? [];
    expect(checkCalls).toHaveLength(10);

    // 2. prod-growth-probe exports and strict canonical / JSON-LD helpers
    expect(REPRESENTATIVE_SCENARIO_ROUTE).toBe('/tools/scenarios/us-stock-tax-gain-5m');
    expect(Q1_WAVE1_PUBLIC_ROUTES).toContain('/tools/scenarios');
    for (const route of expectedCalculatorsAndScenarios) {
      expect(CORE_PUBLIC_ROUTES).toContain(route);
    }
    expect(
      hasValidCanonicalLink(
        '<link rel="canonical" href="https://roundfolio.net/tools/scenarios/us-stock-tax-gain-5m" />',
        '/tools/scenarios/us-stock-tax-gain-5m',
      ),
    ).toBe(true);
    expect(
      hasValidCanonicalLink(
        '<link rel="canonical" href="https://roundfolio.net/tools/scenarios" />',
        '/tools/scenarios/us-stock-tax-gain-5m',
      ),
    ).toBe(false);
    expect(hasValidCanonicalLink('<link rel="canonical" href="" />', '/tools/scenarios')).toBe(false);
    expect(
      hasValidJsonLdScript(
        '<script type="application/ld+json">{"@context":"https://schema.org","@type":"CollectionPage"}</script>',
      ),
    ).toBe(true);
    expect(hasValidJsonLdScript('<script type="application/ld+json">{broken</script>')).toBe(false);
    expect(hasValidJsonLdScript('<script type="application/ld+json">{}</script>')).toBe(false);

    // 3. Deterministic in-memory collectProdGrowthProbe covers /tools/scenarios + representative scenario detail
    const renderHtml = (origin: string, routePath: string, opts?: { broken?: boolean }): string => {
      if (opts?.broken && routePath === '/tools/scenarios/us-stock-tax-gain-5m') {
        return `<!doctype html><html><head><link rel="canonical" href="${origin}/tools/scenarios" /><script type="application/ld+json">{bad-json</script></head><body>broken</body></html>`;
      }
      const canonical = routePath === '/' ? `${origin}/` : `${origin}${routePath}`;
      const extraBody = routePath === '/' ? '<div class="signature-donut"></div>' : '';
      return `<!doctype html><html><head><link rel="canonical" href="${canonical}" /><script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","url":"${canonical}"}</script></head><body>${extraBody}</body></html>`;
    };
    const buildSitemapXml = (origin: string): string => {
      const locs = [
        '/',
        '/investor-life',
        '/tools',
        ...expectedCalculatorsAndScenarios,
        '/research',
      ];
      return `<?xml version="1.0" encoding="UTF-8"?><urlset>${locs
        .map((p) => `<url><loc>${origin}${p}</loc><lastmod>2026-12-26T00:00:00.000Z</lastmod></url>`)
        .join('')}</urlset>`;
    };

    const runMockProbe = (brokenScenario: boolean) => {
      const origin = 'https://roundfolio.net';
      const mockFetch: typeof fetch = async (input) => {
        const pathname = new URL(typeof input === 'string' ? input : input.toString()).pathname;
        if (pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { status: 200 });
        if (pathname === '/sitemap.xml') {
          return new Response(buildSitemapXml(origin), { status: 200 });
        }
        if (pathname === '/rss.xml') {
          return new Response('<rss><channel><lastBuildDate>Sat, 26 Dec 2026 00:00:00 GMT</lastBuildDate></channel></rss>', { status: 200 });
        }
        if (pathname === '/ads.txt' || pathname === '/admin') return new Response('Not Found', { status: 404 });
        if (pathname.startsWith('/api/ingest/')) {
          return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });
        }
        return new Response(renderHtml(origin, pathname, { broken: brokenScenario }), {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      };
      return collectProdGrowthProbe({ prodUrl: origin, fetchImpl: mockFetch });
    };

    const healthyProbe = await runMockProbe(false);
    expect(healthyProbe.sitemapHasStaticLastmod).toBe(true);
    for (const route of expectedCalculatorsAndScenarios) {
      const found = healthyProbe.coreRoutes.find((r) => r.path === route);
      expect(found, `prod-growth-probe missing route ${route}`).toMatchObject({
        path: route,
        status: 200,
        ok: true,
        hasCanonical: true,
        hasJsonLd: true,
      });
    }

    const brokenProbe = await runMockProbe(true);
    const brokenScenarioRoute = brokenProbe.coreRoutes.find(
      (r) => r.path === '/tools/scenarios/us-stock-tax-gain-5m',
    );
    expect(brokenScenarioRoute).toMatchObject({
      path: '/tools/scenarios/us-stock-tax-gain-5m',
      status: 200,
      ok: true,
      hasCanonical: false,
      hasJsonLd: false,
    });

    // 4. Local loopback execution of scripts/smoke-prod.mjs (zero external DNS!)
    const execFileAsync = promisify(execFile);
    let breakScenarioInServer = false;
    const requestedPaths = new Set<string>();
    const server = http.createServer((req, res) => {
      const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
      requestedPaths.add(pathname);
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const origin = `http://127.0.0.1:${port}`;

      if (pathname === '/robots.txt') {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('User-agent: *\nAllow: /\n');
        return;
      }
      if (pathname === '/sitemap.xml') {
        res.writeHead(200, { 'Content-Type': 'application/xml' });
        res.end(buildSitemapXml(origin));
        return;
      }
      if (pathname === '/rss.xml') {
        res.writeHead(200, { 'Content-Type': 'application/rss+xml' });
        res.end('<rss><channel><lastBuildDate>Sat, 26 Dec 2026 00:00:00 GMT</lastBuildDate></channel></rss>');
        return;
      }
      if (pathname === '/api/sector-flow') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            fetchedAt: new Date().toISOString(),
            stale: false,
            items: Array.from({ length: 9 }, (_, i) => ({
              code: `s${i}`,
              valuation: { forwardPe: 20, trailingPe: 24 },
            })),
          }),
        );
        return;
      }
      if (pathname === '/api/market-pulse') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            fetchedAt: new Date().toISOString(),
            stale: false,
            items: Array.from({ length: 10 }, (_, i) => ({ id: `m${i}` })),
          }),
        );
        return;
      }
      if (pathname.startsWith('/api/ingest/')) {
        res.writeHead(401, { 'Cache-Control': 'no-store' });
        res.end('Unauthorized');
        return;
      }
      if (
        pathname === '/companies/global/openai' ||
        pathname.startsWith('/admin') ||
        pathname.startsWith('/api/admin') ||
        pathname === '/ads.txt'
      ) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      if (breakScenarioInServer && pathname === '/tools/scenarios') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><html><head><script type="application/ld+json">{"@type":"CollectionPage"}</script></head><body>no canonical</body></html>');
        return;
      }
      if (breakScenarioInServer && pathname === '/tools/scenarios/us-stock-tax-gain-5m') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          `<!doctype html><html><head><link rel="canonical" href="${origin}/tools/scenarios/us-stock-tax-gain-5m" /><script type="application/ld+json">{bad-json</script></head><body>bad ld</body></html>`,
        );
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderHtml(origin, pathname));
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      const passRun = await execFileAsync(process.execPath, [smokeScriptPath, '--url', baseUrl], {
        cwd: REPO_ROOT,
      });
      expect(passRun.stdout).toContain('11 core SEO routes verified (200 + canonical + JSON-LD)');
      expect(passRun.stdout).toContain('Smoke summary: 10/10 passed.');
      for (const route of expectedCalculatorsAndScenarios) {
        expect(requestedPaths.has(route), `smoke-prod.mjs did not request ${route}`).toBe(true);
      }

      breakScenarioInServer = true;
      let failedStdout = '';
      let failedStderr = '';
      let failedCode: number | string | null = null;
      try {
        await execFileAsync(process.execPath, [smokeScriptPath, '--url', baseUrl], {
          cwd: REPO_ROOT,
        });
      } catch (err: unknown) {
        const execErr = err as { code?: number | string; stdout?: string; stderr?: string };
        failedCode = execErr.code ?? null;
        failedStdout = execErr.stdout ?? '';
        failedStderr = execErr.stderr ?? '';
      }
      expect(failedCode).toBe(1);
      expect(failedStdout).toContain('Smoke summary: 9/10 passed.');
      expect(failedStderr).toContain('/tools/scenarios missing valid <link rel="canonical">');
      expect(failedStderr).toContain('/tools/scenarios/us-stock-tax-gain-5m missing valid JSON-LD');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
