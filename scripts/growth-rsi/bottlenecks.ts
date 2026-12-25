import type {
  AdsenseMaturationAssessment,
  EngineeringGuardSnapshot,
  GrowthBottleneck,
  GrowthLaggingBreakdown,
  GrowthLeadingBreakdown,
  ProdGrowthProbeResult,
  RoadmapArticleSpec,
} from './types.js';

export interface GscMissingLiveUrl {
  url: string;
  path: string;
  impressions: number;
  clicks: number;
  position: number;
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

  // P1: Pending editorial drafts waiting for user inline review & publish
  if (prodProbe.draftBriefings.length > 0) {
    const newest = prodProbe.draftBriefings[0]!;
    const previewPath = `/briefings/${encodeURIComponent(newest.slug)}`;
    const elapsed = formatElapsedTime(newest.updatedAt, nowMs);
    bottlenecks.push({
      id: `p1_draft_review_${newest.slug}`,
      priority: 'P1',
      title: `검수 대기 초안 ${prodProbe.draftBriefings.length}편 (${newest.title || newest.slug})`,
      evidence: `${previewPath} · 가독 ${newest.readableCharCount}자 · ${elapsed}`,
      action: `에디터 로그인 상태에서 ${prodProbe.prodUrl}${previewPath} 미리보기·인라인 수정 후 원클릭 발행`,
      previewPath,
    });
  }

  // P2: Below 20-article AdSense milestone
  if (leading.publishedCount < leading.targetPublishedCount) {
    if (nextRoadmapTarget) {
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

  // P3: 20+ published articles reached, wire AdSense approval gates & stop GSC 404 bleed
  if (leading.publishedCount >= leading.targetPublishedCount) {
    const failedGates = leading.adsenseGates.filter((g) => !g.passed);
    if (failedGates.length > 0) {
      bottlenecks.push({
        id: 'p3_adsense_gates_pending',
        priority: 'P3',
        title: `20편 달성 완료 후 애드센스 심사 게이트 ${failedGates.length}건 미배선`,
        evidence: failedGates.map((g) => `${g.label}(${g.detail})`).join(' | '),
        action:
          '운영 D1 site_texts(about.contact_email, ads.adsense_client, ads.ads_txt, ads.review_script_enabled) 반영 후 애드센스 1차 심사 신청',
      });
    }
  }
  if (prodProbe.mode === 'live' && gscMissingLiveUrls.length > 0) {
    const totalImp = gscMissingLiveUrls.reduce((sum, item) => sum + item.impressions, 0);
    const preview = gscMissingLiveUrls
      .slice(0, 3)
      .map((item) => `${item.path} (${item.impressions}회, 순위 ${item.position})`)
      .join(', ');
    bottlenecks.push({
      id: 'p3_gsc_missing_live_urls',
      priority: 'P3',
      title: `GSC 노출 URL 중 실서버 미노출 ${gscMissingLiveUrls.length}건`,
      evidence: `총 ${totalImp}회 노출 (${preview})`,
      action: '재발행 여부 검토 또는 404 복구와 리다이렉트 처리로 검색 유입 이탈 차단',
    });
  }

  // P4: AdSense maturation gate gaps & measured organic CTR / zero-impression optimization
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

  const missingUrlSet = new Set(gscMissingLiveUrls.map((item) => item.url));
  const liveLowCtrCandidates = lagging.lowCtrCandidates.filter((c) => !missingUrlSet.has(c.url));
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
