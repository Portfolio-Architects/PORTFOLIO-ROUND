import type { RemoteAnalyticsResult } from '../analytics/cli.js';
import { hasRecentOutreachLog, normalizeGrowthUrlPath } from './dau-objective.js';
import {
  probeMissingBriefingRedirects,
  type MissingUrlRedirectProbe,
} from './prod-growth-probe.js';
import { isEngineARoadmapArticle } from './roadmap-catalog.js';
import type {
  AdsenseMaturationAssessment,
  DauObjectiveAssessment,
  EngineeringGuardSnapshot,
  GrowthBottleneck,
  GrowthLaggingBreakdown,
  GrowthLeadingBreakdown,
  LowCtrCandidate,
  ProdGrowthProbeResult,
  RoadmapArticleSpec,
  StatuteFreshnessWarning,
} from './types.js';

export interface GscMissingLiveUrl {
  url: string;
  path: string;
  impressions: number;
  clicks: number;
  position: number;
  httpStatus?: number | null;
  redirectLocation?: string | null;
}

export interface FindGscExposedMissingUrlsOptions {
  redirectProbes?: ReadonlyMap<string, MissingUrlRedirectProbe>;
  redirectedPaths?: ReadonlySet<string>;
}

export interface ResolvedGscMissingUrls {
  missingUrls: GscMissingLiveUrl[];
  redirectedUrls: GscMissingLiveUrl[];
  redirectProbes: Map<string, MissingUrlRedirectProbe>;
}

function formatElapsedTime(iso: string, nowMs: number): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '경과 미상';
  const diffHours = Math.max(0, (nowMs - ts) / 3_600_000);
  if (diffHours < 1) return `${Math.max(1, Math.round(diffHours * 60))}분 경과`;
  if (diffHours < 48) return `${diffHours.toFixed(1)}시간 경과`;
  return `${(diffHours / 24).toFixed(1)}일 경과`;
}

export function selectGrowthBottlenecks(input: {
  prodProbe: ProdGrowthProbeResult;
  leading: GrowthLeadingBreakdown;
  lagging: GrowthLaggingBreakdown;
  engineeringGuard: EngineeringGuardSnapshot;
  nextRoadmapTarget: RoadmapArticleSpec | null;
  adsenseMaturation?: AdsenseMaturationAssessment;
  gscMissingLiveUrls?: readonly GscMissingLiveUrl[];
  gscRedirectedUrls?: readonly GscMissingLiveUrl[];
  dauObjective?: DauObjectiveAssessment;
  gscQuickWinCandidates?: readonly LowCtrCandidate[];
  unindexedLiveUrls?: readonly string[];
  expiredStatutes?: readonly StatuteFreshnessWarning[];
  requireWeeklyOutreachLog?: boolean;
  nowMs?: number;
}): GrowthBottleneck[] {
  const {
    prodProbe,
    leading,
    lagging,
    engineeringGuard,
    nextRoadmapTarget,
    adsenseMaturation,
    gscMissingLiveUrls = [],
    gscRedirectedUrls = [],
    dauObjective,
  } = input;
  const nowMs = input.nowMs ?? Date.now();
  const bottlenecks: GrowthBottleneck[] = [];

  // P0: Technical, isolation, security, or published content quality regression
  if (prodProbe.mode === 'live') {
    const failedRoutes = prodProbe.coreRoutes.filter((r) => !r.ok);
    if (failedRoutes.length > 0) {
      bottlenecks.push({
        id: 'p0_core_route_down',
        priority: 'P0',
        title: '핵심 공개 경로 가용성 장애',
        evidence: failedRoutes.map((r) => `${r.path}(HTTP ${r.status ?? 'ERR'})`).join(', '),
        action: '장애 경로 원인을 즉시 수정하고 실서버 배포 및 스모크 검증 실행',
        command: 'node scripts/smoke-prod.mjs --url https://roundfolio.net',
      });
    }
    if (!prodProbe.adminBlocked404 || !prodProbe.ingestBlocked401) {
      bottlenecks.push({
        id: 'p0_security_isolation',
        priority: 'P0',
        title: '관리/수집 엔드포인트 보안 격리 회귀',
        evidence: `/admin 404=${prodProbe.adminBlocked404}, /api/ingest/* 401=${prodProbe.ingestBlocked401}`,
        action: 'Cloudflare Pages 라우팅 및 Bearer 토큰 검증 즉시 복구',
      });
    }
    const brokenArticles = prodProbe.publishedAudits.filter(
      (a) => !a.ok || a.hasRawMarkdownLeak || !a.hasArticleJsonLd || !a.hasArticleImage,
    );
    if (brokenArticles.length > 0) {
      bottlenecks.push({
        id: 'p0_published_quality_regression',
        priority: 'P0',
        title: '발행 글 마크다운 누출 또는 Article JSON-LD 누락',
        evidence: brokenArticles
          .slice(0, 3)
          .map(
            (a) =>
              `${a.slug}(leak=${a.rawMarkdownMatches.join('/') || '0'}, ld=${a.hasArticleJsonLd}, img=${a.hasArticleImage})`,
          )
          .join(', '),
        action: '해당 발행 글의 마크다운 구문 또는 JSON-LD 출력을 즉시 수정',
      });
    }
  }
  if (!engineeringGuard.passed) {
    bottlenecks.push({
      id: 'p0_engineering_guard',
      priority: 'P0',
      title: '앱 엔지니어링 회귀 가드 미충족',
      evidence: engineeringGuard.reasons.join(' | '),
      action: '앱 엔지니어링 품질·번들 예산을 복구하고 최신 리포트 재발행',
      command: 'npm run report:engineering -- --prod-url https://roundfolio.net',
    });
  }

  // P1: Track-isolated — ONLY Engine B (industry / perspective / untagged legacy) waits on human inline review
  const engineBDrafts = prodProbe.draftBriefings.filter((d) => d.editorialTrack !== 'tools_faq');
  const engineADrafts = prodProbe.draftBriefings.filter((d) => d.editorialTrack === 'tools_faq');
  if (engineBDrafts.length > 0) {
    const newest = engineBDrafts[0]!;
    const previewPath = `/briefings/${encodeURIComponent(newest.slug)}`;
    const elapsed = formatElapsedTime(newest.updatedAt, nowMs);
    bottlenecks.push({
      id: `p1_draft_review_${newest.slug}`,
      priority: 'P1',
      title: `검수 대기 초안 ${engineBDrafts.length}편 (${newest.title || newest.slug})`,
      evidence: `${previewPath} · 가독 ${newest.readableCharCount}자 · ${elapsed}`,
      action: `에디터 로그인 상태에서 ${prodProbe.prodUrl}${previewPath} 미리보기·인라인 수정 후 원클릭 발행`,
      previewPath,
    });
  }

  // P2: Engine A auto-publish verification queue, statute freshness expiry, or <20 milestone
  if (engineADrafts.length > 0) {
    const firstA = engineADrafts[0]!;
    bottlenecks.push({
      id: `p2_engine_a_autopublish_${firstA.slug}`,
      priority: 'P2',
      title: `엔진 A 자동 발행 검증 대기 ${engineADrafts.length}편 (${firstA.slug})`,
      evidence: `tools_faq 초안 ${engineADrafts.length}편 · 가독 ${firstA.readableCharCount}자 · 공식 출처·고유성 게이트 검증 대상`,
      action: '5중 draft-validator와 공식 출처 게이트 통과 확인 후 엔진 A 자동 발행 경로로 승격',
      command: `npm run rsi:growth -- --validate-draft editorial/growth-reports/drafts/${firstA.slug}.json`,
    });
  }

  const expiredStatutes = input.expiredStatutes ?? dauObjective?.expiredStatutes ?? [];
  if (expiredStatutes.length > 0) {
    const preview = expiredStatutes
      .slice(0, 3)
      .map((s) => `${s.id}(기준일 ${s.asOfDate}, ${s.ageDays}일 경과/${s.maxFreshnessDays}일 한도)`)
      .join(', ');
    bottlenecks.push({
      id: 'p2_statute_freshness_expired',
      priority: 'P2',
      title: `세법과 공시 기준일 만료 경고 ${expiredStatutes.length}건`,
      evidence: preview,
      action: '1차 공식 출처에서 최신 세율과 공시 수치를 재검증하고 asOfDate 및 단위 테스트 갱신',
    });
  }

  if (leading.publishedCount < leading.targetPublishedCount) {
    if (nextRoadmapTarget && isEngineARoadmapArticle(nextRoadmapTarget)) {
      bottlenecks.push({
        id: `p2_roadmap_rank_${nextRoadmapTarget.rank}`,
        priority: 'P2',
        title: `20편 마일스톤 미달 (${leading.publishedCount}/20), 다음 생성 후보 #${nextRoadmapTarget.rank} ${nextRoadmapTarget.code}`,
        evidence: `${nextRoadmapTarget.batch} · 슬러그 ${nextRoadmapTarget.slug} · 키워드 "${nextRoadmapTarget.primaryKeyword}" · 허브 ${nextRoadmapTarget.primaryHub}`,
        action: `로드맵 #${nextRoadmapTarget.rank}(${nextRoadmapTarget.slug}) 초안 작성 → 5중 검수 → D1 draft 적재`,
        command: `npm run rsi:growth -- --validate-draft editorial/growth-reports/drafts/${nextRoadmapTarget.slug}.json`,
      });
    }
    if (prodProbe.mode === 'live' && !prodProbe.aboutHasMailto) {
      bottlenecks.push({
        id: 'p2_pre20_about_email',
        priority: 'P2',
        title: '사전 애드센스 게이트 누락 (/about 운영 문의 이메일 미설정)',
        evidence: 'D1 site_texts.about.contact_email 값이 비어 있어 /about에 mailto 링크 없음',
        action: '사용자 확인 후 운영 D1 site_texts.about.contact_email 반영',
      });
    }
  }

  // P3: AdSense gates, GSC 404 bleed, and weekly outreach pack execution gap
  if (leading.publishedCount >= leading.targetPublishedCount) {
    const failedGates = leading.adsenseGates.filter((g) => !g.passed);
    if (failedGates.length > 0) {
      const onlyCoreSeoFailed =
        failedGates.length === 1 && failedGates[0]?.id === 'core_seo_crawlers';
      bottlenecks.push({
        id: 'p3_adsense_gates_pending',
        priority: 'P3',
        title: onlyCoreSeoFailed
          ? '핵심 공개 경로 SEO와 크롤러 게이트 미충족'
          : `20편 달성 완료 후 애드센스 심사 게이트 ${failedGates.length}건 미배선`,
        evidence: failedGates.map((g) => `${g.label}(${g.detail})`).join(' | '),
        action: onlyCoreSeoFailed
          ? '핵심 공개 경로 200 응답과 canonical, JSON-LD, sitemap lastmod, RSS 반영 후 재배포 검증'
          : '운영 D1 site_texts(about.contact_email, ads.adsense_client, ads.ads_txt, ads.review_script_enabled) 반영 후 애드센스 1차 심사 신청',
      });
    }
  }
  if (prodProbe.mode === 'live' && gscMissingLiveUrls.length > 0) {
    const totalImp = gscMissingLiveUrls.reduce((sum, item) => sum + item.impressions, 0);
    const preview = gscMissingLiveUrls
      .slice(0, 3)
      .map((item) => {
        const statusPrefix = typeof item.httpStatus === 'number' ? `HTTP ${item.httpStatus}, ` : '';
        return `${item.path} (${statusPrefix}${item.impressions}회, 순위 ${item.position})`;
      })
      .join(', ');
    bottlenecks.push({
      id: 'p3_gsc_missing_live_urls',
      priority: 'P3',
      title: `GSC 노출 URL 중 실서버 미노출 ${gscMissingLiveUrls.length}건`,
      evidence: `총 ${totalImp}회 노출 (${preview})`,
      action: '재발행 여부 검토 또는 404 복구와 리다이렉트 처리로 검색 유입 이탈 차단',
    });
  }

  const checkWeeklyOutreach = Boolean(input.requireWeeklyOutreachLog ?? dauObjective);
  if (checkWeeklyOutreach && !hasRecentOutreachLog(adsenseMaturation?.state, nowMs, 7)) {
    const outCh = dauObjective?.channels.externalOutreach;
    const channelNote =
      outCh && outCh.totalSessions !== null
        ? `, 최근 유입 블로그 ${outCh.bridgeBlogSessions ?? 0} / 카페 ${outCh.stockCafeSessions ?? 0} / 스레드 ${outCh.threadsSessions ?? 0}`
        : '';
    const daysNote = dauObjective ? ` (DAU 100 마감 D-${dauObjective.daysRemaining})` : '';
    bottlenecks.push({
      id: 'p3_outreach_pack_missing',
      priority: 'P3',
      title: '주간 바깥작업 실행 기록 미등록',
      evidence: `최근 7일 내 네이버 블로그, 주식 카페, 스레드(Threads) 게시 로그 0건${channelNote}${daysNote}`,
      action:
        '주간 바깥작업 실행팩(네이버 블로그, 주식 카페, 스레드) 게시 후 --record-maturation --share-note로 기록',
      command: 'npm run rsi:growth -- --outreach-pack',
    });
  }

  // P4: AdSense maturation gate gaps & DAU 100 SEO levers (quick-win 6~25, unindexed URLs, low CTR)
  if (
    leading.publishedCount >= leading.targetPublishedCount &&
    adsenseMaturation &&
    adsenseMaturation.verdict === 'NO-GO'
  ) {
    const failedMaturationGates = adsenseMaturation.gates.filter((g) => !g.passed);
    if (failedMaturationGates.length > 0) {
      bottlenecks.push({
        id: 'p4_adsense_maturation_pending',
        priority: 'P4',
        title: `애드센스 심사 숙성 게이트 ${failedMaturationGates.length}건 미달`,
        evidence: failedMaturationGates
          .map((g) => `${g.label} (${g.current} / 기준 ${g.target})`)
          .join(' | '),
        action: '미달 게이트(지속 발행 리듬, 초기 검색 노출과 한국 실유저) 충족 후 애드센스 1차 심사 신청',
      });
    }
  }

  const nonLiveUrlSet = new Set<string>([
    ...gscMissingLiveUrls.map((item) => item.url),
    ...gscRedirectedUrls.map((item) => item.url),
  ]);
  const nonLivePathSet = new Set<string>([
    ...gscMissingLiveUrls.map((item) => item.path),
    ...gscRedirectedUrls.map((item) => item.path),
  ]);
  const isNonLiveGscUrl = (rawUrl: string): boolean =>
    nonLiveUrlSet.has(rawUrl) || nonLivePathSet.has(normalizeGrowthUrlPath(rawUrl));

  const quickWinPages = (input.gscQuickWinCandidates ?? dauObjective?.quickWinPages ?? []).filter(
    (c) => !isNonLiveGscUrl(c.url),
  );
  if (quickWinPages.length > 0) {
    const topQw = quickWinPages[0]!;
    bottlenecks.push({
      id: 'p4_gsc_quick_win_6_25',
      priority: 'P4',
      title: `GSC 순위 6~25위 1페이지 전환 후보 ${quickWinPages.length}건`,
      evidence: `${topQw.url} (노출 ${topQw.impressions}, 클릭 ${topQw.clicks}, CTR ${(topQw.ctr * 100).toFixed(2)}%, 순위 ${topQw.position})`,
      action: '제목과 메타 설명 검색 의도 정렬, FAQ 스키마 및 계산기 내부링크 밀도 보강',
    });
  }

  const unindexedLiveUrls = input.unindexedLiveUrls ?? dauObjective?.unindexedLiveUrls ?? [];
  if (unindexedLiveUrls.length > 0) {
    bottlenecks.push({
      id: 'p4_unindexed_live_urls',
      priority: 'P4',
      title: `구글과 네이버 미색인 라이브 URL ${unindexedLiveUrls.length}건`,
      evidence: unindexedLiveUrls.slice(0, 6).join(', '),
      action: 'GSC URL 검사 색인 요청과 네이버 서치어드바이저 웹페이지 수집 요청 일괄 제출',
    });
  }

  const liveLowCtrCandidates = lagging.lowCtrCandidates.filter((c) => !isNonLiveGscUrl(c.url));
  if (liveLowCtrCandidates.length > 0) {
    const top = liveLowCtrCandidates[0]!;
    bottlenecks.push({
      id: 'p4_low_ctr_optimization',
      priority: 'P4',
      title: `낮은 오가닉 CTR 개선 후보 ${liveLowCtrCandidates.length}건`,
      evidence: `${top.url} (노출 ${top.impressions}, 클릭 ${top.clicks}, CTR ${(top.ctr * 100).toFixed(2)}%, 순위 ${top.position})`,
      action: '제목·메타 설명 검색 의도 정렬 및 구조화 데이터 스니펫 개선',
    });
  }
  if (lagging.zeroImpressionTargets.length > 0) {
    bottlenecks.push({
      id: 'p4_zero_impression_targets',
      priority: 'P4',
      title: `GSC 노출 0건 핵심 허브와 14일+ 발행 글 ${lagging.zeroImpressionTargets.length}건`,
      evidence: lagging.zeroImpressionTargets.slice(0, 5).join(', '),
      action: 'GSC URL 검사 색인 요청 및 연관 에버그린 글 내부링크 강화',
    });
  }

  return bottlenecks;
}

export function findGscExposedMissingUrls(
  analytics: RemoteAnalyticsResult | null,
  prodProbe: ProdGrowthProbeResult,
  options?: FindGscExposedMissingUrlsOptions,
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
    prodProbe.publishedSlugs.map((slug) => normalizeGrowthUrlPath(`/briefings/${slug}`)),
  );
  const failedCorePaths = new Set(
    prodProbe.coreRoutes.filter((r) => !r.ok).map((r) => normalizeGrowthUrlPath(r.path)),
  );
  const byPath = new Map<string, GscMissingLiveUrl>();
  for (const row of analytics.gsc.summary.topPages) {
    if (!row || row.impressions <= 0) continue;
    const normPath = normalizeGrowthUrlPath(row.key);
    if (!normPath) continue;
    const isMissingBriefing =
      normPath.startsWith('/briefings/') && !liveBriefingPaths.has(normPath);
    const isDownCoreRoute = failedCorePaths.has(normPath);
    if (!isMissingBriefing && !isDownCoreRoute) continue;
    if (isMissingBriefing) {
      if (options?.redirectedPaths?.has(normPath)) continue;
      if (options?.redirectProbes?.get(normPath)?.isPermanentRedirect) continue;
    }
    const existing = byPath.get(normPath);
    if (!existing || row.impressions > existing.impressions) {
      const probe = isMissingBriefing ? options?.redirectProbes?.get(normPath) : undefined;
      byPath.set(normPath, {
        url: row.key,
        path: normPath,
        impressions: row.impressions,
        clicks: row.clicks,
        position: row.position,
        ...(probe && typeof probe.status === 'number' ? { httpStatus: probe.status } : {}),
      });
    }
  }
  return Array.from(byPath.values()).sort(
    (a, b) => b.impressions - a.impressions || a.position - b.position || a.path.localeCompare(b.path),
  );
}

export async function resolveGscExposedMissingUrls(options: {
  analytics: RemoteAnalyticsResult | null;
  prodProbe: ProdGrowthProbeResult;
  prodUrl?: string;
  offline?: boolean;
  fetchImpl?: typeof fetch;
  maxCandidates?: number;
  timeoutMs?: number;
}): Promise<ResolvedGscMissingUrls> {
  const candidates = findGscExposedMissingUrls(options.analytics, options.prodProbe);
  if (candidates.length === 0 || options.offline || options.prodProbe.mode !== 'live') {
    return { missingUrls: candidates, redirectedUrls: [], redirectProbes: new Map() };
  }
  const briefingPaths = candidates.filter((c) => c.path.startsWith('/briefings/')).map((c) => c.path);
  if (briefingPaths.length === 0) {
    return { missingUrls: candidates, redirectedUrls: [], redirectProbes: new Map() };
  }
  const redirectProbes = await probeMissingBriefingRedirects({
    prodUrl: options.prodUrl ?? options.prodProbe.prodUrl,
    paths: briefingPaths,
    offline: options.offline,
    fetchImpl: options.fetchImpl,
    maxCandidates: options.maxCandidates,
    timeoutMs: options.timeoutMs,
  });
  const missingUrls: GscMissingLiveUrl[] = [];
  const redirectedUrls: GscMissingLiveUrl[] = [];
  for (const item of candidates) {
    const probe = item.path.startsWith('/briefings/') ? redirectProbes.get(item.path) : undefined;
    if (probe?.isPermanentRedirect) {
      redirectedUrls.push({
        ...item,
        ...(typeof probe.status === 'number' ? { httpStatus: probe.status } : {}),
        ...(probe.redirectLocation ? { redirectLocation: probe.redirectLocation } : {}),
      });
    } else {
      missingUrls.push({
        ...item,
        ...(probe && typeof probe.status === 'number' ? { httpStatus: probe.status } : {}),
      });
    }
  }
  return { missingUrls, redirectedUrls, redirectProbes };
}
