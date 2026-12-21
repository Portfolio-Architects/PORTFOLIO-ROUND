import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { RemoteAnalyticsResult } from '../../../scripts/analytics/cli.js';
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
  selectGrowthBottlenecks,
} from '../../../scripts/growth-rsi/evaluator.js';
import {
  auditBriefingHtml,
  CORE_PUBLIC_ROUTES,
  extractDivInnerHtmlByMarker,
  hasStaticLastmodInSitemap,
  normalizeProdBaseUrl,
} from '../../../scripts/growth-rsi/prod-growth-probe.js';
import {
  formatGrowthConsoleSummary,
  formatGrowthReportMarkdown,
} from '../../../scripts/growth-rsi/reporter.js';
import { EVERGREEN_ROADMAP_CATALOG, pickNextRoadmapTarget } from '../../../scripts/growth-rsi/roadmap-catalog.js';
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
          suspectedBotShare: 0,
          humanLikelySessions: opts.krUsers,
          humanLikelyEngagedRate: 0.5,
          reasonCounts: {
            mobile_desktop_resolution: 0,
            headless_viewport: 0,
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

    const prettyValidXml = `<urlset>
      <url><loc>https://roundfolio.net/</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/investor-life</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools/us-stock-tax</loc>\n  <lastmod>2026-12-20</lastmod></url>
      <url><loc>https://roundfolio.net/tools/tax-saving-accounts</loc>\n  <lastmod>2026-12-20</lastmod></url>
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

    // 5. Roadmap #1 slug without tax hub keywords fails internal_links gate
    const wrongHubRes = validateEditorialDraft({
      ...draft01,
      title: '2026년 은퇴 생활비와 국민연금 수령액 비교',
      summary: '은퇴 생활비와 국민연금 수령액을 계산했다.',
      bodyMarkdown: `## 은퇴 생활비 비교\n\n${'은퇴 이후 국민연금 조기수령과 연기수령 손익분기, 순자산 중앙값, 4% 룰 현금 버킷을 비교하면 노후 현금흐름이 달라진다. '.repeat(30)}`,
    });
    expect(wrongHubRes.ok).toBe(false);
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
    expect(lagging.rawKpis.activeGscPages).toBe(27);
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
  });
});
