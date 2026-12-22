import { bytesToKb } from './collectors/bundle-audit.js';
import {
  APP_DOMAIN_LABELS,
  type AppDomainId,
  type BundleAudit,
  type DomainHealthRow,
  type EngineeringBottleneck,
  type EngineeringBudgets,
  type ProdProbeAudit,
  type QualityGatesAudit,
  type StaticAudit,
} from './types.js';

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const rounded = Number(val.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

function inferDomainFromPaths(paths: readonly string[]): AppDomainId {
  const joined = paths.join(' ');
  if (/briefings|research|columns/i.test(joined)) return 'research_briefings';
  if (/tools|us-stock-tax|tax-saving/i.test(joined)) return 'tools';
  if (/investor-life/i.test(joined)) return 'investor_life';
  if (/companies|ConnectionFlowMap|map\.astro/i.test(joined)) return 'company_detail';
  if (/HomeDashboard|SignatureDonut|MarketPulse|index\.astro/i.test(joined)) return 'home';
  return 'app_wide';
}

function inferWorkerLeakSourceTargets(leaks: readonly string[]): string[] {
  const targets = new Set<string>();
  for (const entry of leaks.slice(0, 8)) {
    const chunkRel = entry.replace(/:\d+\s*\(.*$/, '').trim();
    const pageMatch = chunkRel.match(/^_worker\.js\/pages\/(.+?)\.astro\.m?js$/);
    if (pageMatch?.[1]) {
      const routeRel = pageMatch[1];
      if (routeRel.startsWith('api/') || routeRel.endsWith('.xml')) {
        targets.add(`apps/web/src/pages/${routeRel}.ts`);
      } else {
        targets.add(`apps/web/src/pages/${routeRel}.astro`);
      }
    } else if (chunkRel) {
      targets.add('apps/web/astro.config.mjs');
    }
  }
  return targets.size > 0 ? [...targets] : ['apps/web/astro.config.mjs'];
}

export function extractEngineeringBottlenecks(input: {
  budgets: EngineeringBudgets;
  qualityGates: QualityGatesAudit;
  bundle: BundleAudit;
  staticAudit: StaticAudit;
  prodProbe: ProdProbeAudit;
}): EngineeringBottleneck[] {
  const { budgets, qualityGates, bundle, staticAudit, prodProbe } = input;
  const items: Array<Omit<EngineeringBottleneck, 'rank'>> = [];

  if (qualityGates.lint.status === 'failed') {
    items.push({
      id: 'gate_lint_failed',
      domain: 'app_wide',
      axis: 'build_static',
      severity: 'critical',
      impactScore: 98,
      title: 'ESLint 정적 검사 실패',
      metric: `오류 ${qualityGates.lint.errorCount}건`,
      evidence: qualityGates.lint.errorExcerpt ?? qualityGates.lint.summary,
      recommendedAction: 'npm run lint 오류를 우선 해소해 정적 기준선을 복구한다.',
      targetFiles: ['eslint.config.mjs'],
    });
  }

  if (qualityGates.typecheck.status === 'failed') {
    const failedWs = qualityGates.typecheck.workspaces
      .filter((w) => w.status === 'failed')
      .map((w) => w.label);
    items.push({
      id: 'gate_typecheck_failed',
      domain: 'app_wide',
      axis: 'build_static',
      severity: 'critical',
      impactScore: 97,
      title: '워크스페이스 타입체크 실패',
      metric: `실패 워크스페이스 ${failedWs.join(', ')}`,
      evidence: failedWs.join(', '),
      recommendedAction: '실패한 워크스페이스의 TypeScript와 Astro 타입 오류를 수정한다.',
      targetFiles: failedWs.map((w) => `${w}/tsconfig.json`),
    });
  }

  if (qualityGates.build.status === 'failed') {
    const failedWs = qualityGates.build.workspaces
      .filter((w) => w.status === 'failed')
      .map((w) => w.label);
    items.push({
      id: 'gate_build_failed',
      domain: 'infra_security',
      axis: 'build_static',
      severity: 'critical',
      impactScore: 96,
      title: '프로덕션 빌드 실패',
      metric: `실패 워크스페이스 ${failedWs.join(', ')}`,
      evidence: failedWs.join(', '),
      recommendedAction: '의존 순서(shared -> pipeline -> web)에 따라 빌드 오류를 수정한다.',
      targetFiles: failedWs.map((w) => `${w}/package.json`),
    });
  }

  if (qualityGates.unitTests.status === 'failed') {
    const failedWorkspaces = qualityGates.unitTests.workspaces
      .filter((w) => w.status === 'failed')
      .map((w) => w.workspace);
    items.push({
      id: 'gate_unit_tests_failed',
      domain: 'app_wide',
      axis: 'test_verification',
      severity: 'critical',
      impactScore: 95,
      title: '단위 테스트 스위트 실패',
      metric:
        qualityGates.unitTests.totalTestsFailed > 0
          ? `실패 ${qualityGates.unitTests.totalTestsFailed}건`
          : `워크스페이스 실행 오류 (${failedWorkspaces.join(', ')})`,
      evidence: failedWorkspaces.join(', '),
      recommendedAction: '테스트를 약화하지 않고 실패 원인을 찾아 구현 결함을 고친다.',
      targetFiles: ['apps/web/tests', 'packages/pipeline/tests', 'packages/shared/tests'],
    });
  }

  if (qualityGates.e2e.status === 'failed') {
    items.push({
      id: 'gate_e2e_failed',
      domain: 'home',
      axis: 'test_verification',
      severity: 'high',
      impactScore: 88,
      title: 'Playwright E2E 브라우저 검증 실패',
      metric:
        qualityGates.e2e.testsFailed > 0
          ? `실패 ${qualityGates.e2e.testsFailed}건 / 통과 ${qualityGates.e2e.testsPassed}건`
          : qualityGates.e2e.summary,
      evidence: qualityGates.e2e.errorExcerpt ?? qualityGates.e2e.summary,
      recommendedAction: '실패한 E2E 시나리오의 트레이스를 확인하고 회귀를 수정한다.',
      targetFiles: [
        'apps/web/e2e/public-flow.spec.ts',
        'apps/web/e2e/tools-flow.spec.ts',
        'apps/web/e2e/investor-life-flow.spec.ts',
      ],
    });
  }

  if (staticAudit.routeInventory.unguardedMutationApis.length > 0) {
    const fileByRoute = new Map(
      staticAudit.routeInventory.apiEndpoints.map((e) => [e.route, e.filePath]),
    );
    items.push({
      id: 'sec_unguarded_mutation_api',
      domain: 'infra_security',
      axis: 'security_infra',
      severity: 'critical',
      impactScore: 94,
      title: '인증 또는 동일 출처 검증이 없는 변경 API 존재',
      metric: `${staticAudit.routeInventory.unguardedMutationApis.length}건`,
      evidence: staticAudit.routeInventory.unguardedMutationApis.join(', '),
      recommendedAction:
        '모든 POST/PATCH/DELETE 핸들러에 Bearer 인증 또는 isSameOriginMutation 검사를 추가한다.',
      targetFiles: staticAudit.routeInventory.unguardedMutationApis.map(
        (r) => fileByRoute.get(r) ?? `apps/web/src/pages${r}.ts`,
      ),
    });
  }

  if (staticAudit.securityHeaders.missingRecommendedHeaders.length > 0) {
    items.push({
      id: 'sec_missing_global_headers',
      domain: 'infra_security',
      axis: 'security_infra',
      severity: 'high',
      impactScore: 78,
      title: 'Cloudflare Pages 전역 보안 응답 헤더 누락',
      metric: `누락 ${staticAudit.securityHeaders.missingRecommendedHeaders.length}종`,
      evidence: staticAudit.securityHeaders.missingRecommendedHeaders.join(', '),
      recommendedAction:
        'apps/web/public/_headers에 /* 전역 섹션을 추가해 X-Content-Type-Options, Referrer-Policy, Permissions-Policy, X-Frame-Options 헤더를 설정한다.',
      targetFiles: ['apps/web/public/_headers'],
    });
  }

  const workerNodeLeaks = bundle.workerNodeBuiltinLeaks ?? [];
  if (bundle.available && workerNodeLeaks.length > 0) {
    items.push({
      id: 'infra_worker_node_builtin_leak',
      domain: 'infra_security',
      axis: 'security_infra',
      severity: 'critical',
      impactScore: 95,
      title: 'Cloudflare Worker 번들에 Node 전용 파일시스템 또는 SQLite 모듈 유입',
      metric: `${workerNodeLeaks.length}건`,
      evidence: workerNodeLeaks.slice(0, 5).join('; '),
      recommendedAction:
        'Worker 라우트와 공용 스키마가 node:fs, node:sqlite, readFileSync를 포함한 모듈을 import하지 않도록 순수 런타임 모듈로 분리한다.',
      targetFiles: inferWorkerLeakSourceTargets(workerNodeLeaks),
    });
  }

  if (bundle.available && bundle.budgetBreaches.length > 0) {
    for (const breach of bundle.budgetBreaches) {
      const isInvestorLifeChunk = /InvestorLifeSim|engine_/i.test(breach);
      const isDataJson = /Externalized client data JSON/i.test(breach);
      const isWorker = /Worker server bundle/i.test(breach);
      items.push({
        id: isInvestorLifeChunk
          ? 'perf_investor_life_bundle_oversized'
          : isDataJson
            ? 'perf_client_data_json_oversized'
            : isWorker
              ? 'perf_worker_bundle_oversized'
              : 'perf_client_bundle_oversized',
        domain: isInvestorLifeChunk || isDataJson ? 'investor_life' : 'infra_security',
        axis: 'performance_bundle',
        severity: isInvestorLifeChunk || isDataJson || isWorker ? 'high' : 'medium',
        impactScore: isInvestorLifeChunk ? 82 : isDataJson ? 76 : 74,
        title: isInvestorLifeChunk
          ? '투자 인생 시뮬레이션 클라이언트 번들 예산 초과'
          : isDataJson
            ? '외부화 클라이언트 데이터 JSON 예산 초과'
            : isWorker
              ? 'Cloudflare Worker 서버 번들 크기 예산 초과'
              : '클라이언트 번들 크기 예산 초과',
        metric: breach,
        evidence: breach,
        recommendedAction: isInvestorLifeChunk
          ? '투자 인생 이벤트 데이터 풀과 차트·아카이브 UI를 동적 import로 지연 분할해 초기 하이드레이션 JS를 줄인다.'
          : isDataJson
            ? '외부화된 _astro/*.json 자산의 중복 문자열을 줄이거나 지연 로딩 단위로 분할해 데이터 JSON 예산을 맞춘다.'
            : '큰 의존성과 페이지 전용 코드를 지연 로딩으로 분리해 초기 전송량을 줄인다.',
        targetFiles: isInvestorLifeChunk
          ? [
              'apps/web/src/components/investor-life/InvestorLifeSim.tsx',
              'apps/web/src/lib/investor-life/engine.ts',
            ]
          : isDataJson
            ? ['scripts/investor-life-event-copy-plugin.mjs', 'apps/web/astro.config.mjs']
            : ['apps/web/astro.config.mjs'],
      });
    }
  } else if (!bundle.available) {
    items.push({
      id: 'perf_dist_missing',
      domain: 'infra_security',
      axis: 'performance_bundle',
      severity: 'medium',
      impactScore: 65,
      title: '웹 빌드 산출물 부재로 번들 계측 불가',
      metric: 'apps/web/dist 없음',
      evidence: 'apps/web/dist 디렉터리가 없어 클라이언트와 워커 번들 크기를 측정하지 못했다.',
      recommendedAction: 'npm run build를 실행한 뒤 엔지니어링 리포트를 다시 생성한다.',
      targetFiles: ['apps/web/package.json'],
    });
  }

  if (staticAudit.a11yAndDesign.buttonsMissingType.length > 0) {
    const files = [
      ...new Set(
        staticAudit.a11yAndDesign.buttonsMissingType
          .slice(0, 5)
          .map((loc) => loc.replace(/:\d+$/, '')),
      ),
    ];
    items.push({
      id: 'a11y_buttons_missing_type',
      domain: inferDomainFromPaths(files),
      axis: 'seo_a11y_editorial',
      severity: 'medium',
      impactScore: 58,
      title: 'type 속성이 빠진 button 요소 발견',
      metric: `${staticAudit.a11yAndDesign.buttonsMissingType.length}건`,
      evidence: staticAudit.a11yAndDesign.buttonsMissingType.slice(0, 5).join(', '),
      recommendedAction:
        '폼 내부 의도치 않은 제출을 막기 위해 모든 button 요소에 type="button" 또는 type="submit"을 명시한다.',
      targetFiles: files,
    });
  }

  if (staticAudit.a11yAndDesign.imagesMissingAlt.length > 0) {
    const files = [
      ...new Set(
        staticAudit.a11yAndDesign.imagesMissingAlt
          .slice(0, 5)
          .map((loc) => loc.replace(/:\d+$/, '')),
      ),
    ];
    items.push({
      id: 'a11y_images_missing_alt',
      domain: inferDomainFromPaths(files),
      axis: 'seo_a11y_editorial',
      severity: 'medium',
      impactScore: 62,
      title: 'alt 속성이 누락된 img 요소 발견',
      metric: `${staticAudit.a11yAndDesign.imagesMissingAlt.length}건`,
      evidence: staticAudit.a11yAndDesign.imagesMissingAlt.slice(0, 5).join(', '),
      recommendedAction: '모든 이미지에 의미 있는 alt 텍스트 또는 장식 이미지용 alt=""를 명시한다.',
      targetFiles: files,
    });
  }

  if (staticAudit.a11yAndDesign.unsafeBlankTargets.length > 0) {
    const files = [
      ...new Set(
        staticAudit.a11yAndDesign.unsafeBlankTargets
          .slice(0, 5)
          .map((loc) => loc.replace(/:\d+$/, '')),
      ),
    ];
    items.push({
      id: 'sec_unsafe_blank_links',
      domain: inferDomainFromPaths(files),
      axis: 'seo_a11y_editorial',
      severity: 'medium',
      impactScore: 60,
      title: 'noopener가 누락된 새 탭 링크 발견',
      metric: `${staticAudit.a11yAndDesign.unsafeBlankTargets.length}건`,
      evidence: staticAudit.a11yAndDesign.unsafeBlankTargets.slice(0, 5).join(', '),
      recommendedAction: 'target="_blank" 링크에 rel="noopener noreferrer"를 추가한다.',
      targetFiles: files,
    });
  }

  const editorialLocs = [
    ...staticAudit.a11yAndDesign.aiSlopCallouts,
    ...staticAudit.a11yAndDesign.glassmorphismViolations,
    ...staticAudit.a11yAndDesign.monoHangulViolations,
    ...staticAudit.a11yAndDesign.rawMarkdownInGuides,
    ...staticAudit.a11yAndDesign.guideWritingViolations,
  ];
  const editorialIssues = [
    ...staticAudit.a11yAndDesign.aiSlopCallouts.map((v) => `AI 슬롭 콜아웃 ${v}`),
    ...staticAudit.a11yAndDesign.glassmorphismViolations.map((v) => `글래스모피즘 ${v}`),
    ...staticAudit.a11yAndDesign.monoHangulViolations.map((v) => `한글 모노스페이스 ${v}`),
    ...staticAudit.a11yAndDesign.rawMarkdownInGuides.map((v) => `가이드 원시 마크다운 ${v}`),
    ...staticAudit.a11yAndDesign.guideWritingViolations,
  ];
  if (editorialIssues.length > 0) {
    const targetFiles = [
      ...new Set(
        editorialLocs
          .slice(0, 5)
          .map((loc) => loc.replace(/:\d+$/, '').split(':')[0]!.trim())
          .filter(Boolean),
      ),
    ];
    items.push({
      id: 'editorial_design_contract_violation',
      domain: inferDomainFromPaths(targetFiles),
      axis: 'seo_a11y_editorial',
      severity: 'medium',
      impactScore: 68,
      title: 'Warm Editorial 디자인 또는 AGENTS 글쓰기 규약 위반',
      metric: `${editorialIssues.length}건`,
      evidence: editorialIssues.slice(0, 5).join('; '),
      recommendedAction:
        'GEMINI.md 최소 요소 규칙(border-l-[3px] 콜아웃 금지)과 AGENTS.md 금지 표현·원시 마크다운 규칙에 맞게 수정한다.',
      targetFiles: targetFiles.length > 0 ? targetFiles : ['GEMINI.md', 'AGENTS.md'],
    });
  }

  if (staticAudit.subDomainRsi.editorialWriting.needsCompression) {
    items.push({
      id: 'rsi_taste_profile_compression_needed',
      domain: 'pipeline',
      axis: 'rsi_operations',
      severity: 'low',
      impactScore: 46,
      title: '글쓰기 취향 프로필 choiceLog 압축 시점 도달',
      metric: `${staticAudit.subDomainRsi.editorialWriting.choiceLogCount}건 (권장 상한 ${budgets.rsi.maxTasteChoiceLogEntries}건)`,
      evidence: `editorial/taste-profile.json에 choiceLog ${staticAudit.subDomainRsi.editorialWriting.choiceLogCount}건이 누적되어 프롬프트 절단 위험이 커졌다.`,
      recommendedAction:
        'npm run rsi:pipeline -- --compress-taste --apply 로 승격이 끝난 구형 choiceLog와 중복 가설을 압축한다.',
      targetFiles: ['editorial/taste-profile.json', 'AGENTS.md'],
    });
  }

  const pipeRsi = staticAudit.subDomainRsi.pipelineRsi;
  if (pipeRsi && !pipeRsi.reportPresent) {
    items.push({
      id: 'rsi_pipeline_report_missing',
      domain: 'pipeline',
      axis: 'rsi_operations',
      severity: 'low',
      impactScore: 40,
      title: '글생성 파이프라인 RSI 진단 리포트 미생성',
      metric: 'latest-diagnosis.json 없음',
      evidence: 'editorial/pipeline-reports/latest-diagnosis.json 파일이 없어 파이프라인 건강도를 추적할 수 없다.',
      recommendedAction: 'npm run rsi:pipeline -- --cycle --offline 로 초기 파이프라인 진단을 생성한다.',
      targetFiles: ['editorial/pipeline-reports/latest-diagnosis.json'],
    });
  } else if (pipeRsi?.reportPresent) {
    const minPipeFloor = budgets.rsi.minPipelineHealthScore ?? 85;
    const maxPipeAge = budgets.rsi.maxPipelineReportAgeDays ?? 14;
    if (
      pipeRsi.healthScore !== null &&
      (!Number.isFinite(pipeRsi.healthScore) || pipeRsi.healthScore < minPipeFloor)
    ) {
      items.push({
        id: 'rsi_pipeline_health_below_budget',
        domain: 'pipeline',
        axis: 'rsi_operations',
        severity: 'high',
        impactScore: 80,
        title: '글생성 파이프라인 RSI 건강도 기준 미달',
        metric: `${pipeRsi.healthScore}/100 (기준 ${minPipeFloor}점 이상, 병목 ${pipeRsi.bottleneckCount}건)`,
        evidence: `골든 ${pipeRsi.goldenAccuracyPct ?? 'N/A'}%, 문체 탐지 ${pipeRsi.styleRecallPct ?? 'N/A'}%, 글쓰기 축 비중 ${pipeRsi.promptWritingChoiceSharePct ?? 'N/A'}%`,
        recommendedAction:
          'npm run rsi:pipeline -- --diagnose 로 파이프라인 병목을 확인하고 회귀를 수정한다.',
        targetFiles: [
          'packages/pipeline/src/ai/gates.ts',
          'packages/pipeline/src/ai/prompts.ts',
          'editorial/taste-profile.json',
        ],
      });
    }
    if (
      pipeRsi.ageDays !== null &&
      (!Number.isFinite(pipeRsi.ageDays) || pipeRsi.ageDays > maxPipeAge)
    ) {
      items.push({
        id: 'rsi_pipeline_report_stale',
        domain: 'pipeline',
        axis: 'rsi_operations',
        severity: 'low',
        impactScore: 42,
        title: '글생성 파이프라인 RSI 진단 리포트 경과일 초과',
        metric: `경과 ${pipeRsi.ageDays}일 (기준 ${maxPipeAge}일 이하)`,
        evidence: `마지막 진단 시각 ${pipeRsi.generatedAt ?? 'unknown'}`,
        recommendedAction: 'npm run rsi:pipeline -- --cycle --offline 로 최신 파이프라인 진단을 갱신한다.',
        targetFiles: ['editorial/pipeline-reports/latest-diagnosis.json'],
      });
    }
    if (pipeRsi.pendingEditLogCount > 0) {
      items.push({
        id: 'rsi_pipeline_pending_edit_logs',
        domain: 'pipeline',
        axis: 'rsi_operations',
        severity: 'low',
        impactScore: 44,
        title: '미추출 briefing_edit_logs 운영자 수정 기록 대기 중',
        metric: `미처리 ${pipeRsi.pendingEditLogCount}건`,
        evidence: '운영자가 발행 글을 직접 수정한 기록이 editorial/taste-profile.json 에 아직 추출되지 않았다.',
        recommendedAction:
          'npm run rsi:pipeline -- --extract-edits --local --apply 로 수정 로그 후보를 추출·반영한다.',
        targetFiles: ['editorial/taste-profile.json', 'editorial/pipeline-rsi-state.json'],
      });
    }
  }

  if (staticAudit.codeHygiene.oversizedFiles.length > budgets.codeQuality.maxOversizedFiles) {
    const topFiles = staticAudit.codeHygiene.oversizedFiles.slice(0, 4);
    items.push({
      id: 'code_oversized_source_files',
      domain: 'app_wide',
      axis: 'seo_a11y_editorial',
      severity: 'low',
      impactScore: 44,
      title: '장대 소스 파일 수 예산 초과',
      metric: `${staticAudit.codeHygiene.oversizedFiles.length}개 (기준 ${budgets.codeQuality.oversizedFileLineThreshold}줄 초과, 예산 ${budgets.codeQuality.maxOversizedFiles}개)`,
      evidence: topFiles.map((f) => `${f.filePath} (${f.lines}줄)`).join(', '),
      recommendedAction: '책임이 겹치는 장대 컴포넌트와 쿼리 모듈을 도메인 단위로 점진 분할한다.',
      targetFiles: topFiles.map((f) => f.filePath),
    });
  }

  if (qualityGates.typecheck.astroHints > 0) {
    const hintFiles =
      qualityGates.typecheck.astroHintFiles && qualityGates.typecheck.astroHintFiles.length > 0
        ? qualityGates.typecheck.astroHintFiles
        : ['apps/web/tsconfig.json'];
    items.push({
      id: 'typecheck_deprecated_astro_hints',
      domain: 'app_wide',
      axis: 'build_static',
      severity: 'low',
      impactScore: 34,
      title: 'Astro 검사에서 구식 웹 API 힌트 감지',
      metric: `${qualityGates.typecheck.astroHints}건`,
      evidence:
        qualityGates.typecheck.astroHintFiles && qualityGates.typecheck.astroHintFiles.length > 0
          ? `astro check 힌트 발생 파일: ${qualityGates.typecheck.astroHintFiles.join(', ')}`
          : `astro check에서 경고 힌트 ${qualityGates.typecheck.astroHints}건이 감지됐다.`,
      recommendedAction:
        '최신 브라우저 API 분기와 타입 안전한 폴백으로 정리해 astro check 힌트를 0건으로 줄인다.',
      targetFiles: hintFiles.slice(0, 8),
    });
  }

  if (!staticAudit.editorialSchemasValid) {
    items.push({
      id: 'rsi_editorial_schema_invalid',
      domain: 'app_wide',
      axis: 'rsi_operations',
      severity: 'high',
      impactScore: 86,
      title: 'editorial RSI 설정 파일 스키마 오류',
      metric: `${staticAudit.editorialSchemaErrors.length}건`,
      evidence: staticAudit.editorialSchemaErrors.join('; '),
      recommendedAction: '손상된 editorial JSON 파일을 스키마 규격에 맞게 복구한다.',
      targetFiles: [
        'editorial/app-engineering-budgets.json',
        'editorial/app-rsi-taste.json',
        'editorial/investor-life-taste.json',
        'editorial/pipeline-rsi-state.json',
        'editorial/taste-profile.json',
      ],
    });
  }

  if (prodProbe.mode === 'live' && prodProbe.issues.length > 0) {
    items.push({
      id: 'prod_live_probe_issues',
      domain: 'infra_security',
      axis: 'rsi_operations',
      severity:
        prodProbe.availabilityPct !== null &&
        (!Number.isFinite(prodProbe.availabilityPct) || prodProbe.availabilityPct < 90)
          ? 'critical'
          : 'high',
      impactScore: 90,
      title: '실서버 라이브 프로브 이상 감지',
      metric: `가용률 ${prodProbe.availabilityPct ?? 0}%, 이슈 ${prodProbe.issues.length}건`,
      evidence: prodProbe.issues.slice(0, 4).join('; '),
      recommendedAction: '실서버 응답 상태 코드, 캐시, SEO 태그와 401/404 방어를 즉시 점검한다.',
      targetFiles: ['apps/web/src/middleware.ts', 'apps/web/public/_headers'],
    });
  }

  if (
    prodProbe.mode === 'live' &&
    prodProbe.marketDataHealth &&
    prodProbe.marketDataHealth.warnings.length > 0
  ) {
    const md = prodProbe.marketDataHealth;
    items.push({
      id: 'prod_market_data_degraded',
      domain: 'home',
      axis: 'rsi_operations',
      severity: 'medium',
      impactScore: 66,
      title: '실서버 홈 시장 데이터 신선도 또는 PER 누락 경고',
      metric: `섹터 ${md.sectorFlowItemCount}/${md.sectorFlowExpected}, FWD PER ${md.forwardPeCount}/${md.sectorFlowExpected}, TTM PER ${md.trailingPeCount}/${md.sectorFlowExpected}, 경고 ${md.warnings.length}건`,
      evidence: md.warnings.slice(0, 4).join('; '),
      recommendedAction:
        'Yahoo Finance 차트·Quote 응답과 SSGA ETF HTML 파싱 규칙이 차단되거나 변경됐는지 점검한다.',
      targetFiles: [
        'apps/web/src/lib/sector-flow.ts',
        'apps/web/src/lib/sector-valuation.ts',
        'apps/web/src/lib/market-pulse.ts',
      ],
    });
  }

  items.sort((a, b) => b.impactScore - a.impactScore || a.id.localeCompare(b.id));
  return items.slice(0, 12).map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

export function buildDomainHealthMatrix(input: {
  budgets: EngineeringBudgets;
  qualityGates: QualityGatesAudit;
  bundle: BundleAudit;
  staticAudit: StaticAudit;
  prodProbe: ProdProbeAudit;
  bottlenecks: EngineeringBottleneck[];
}): DomainHealthRow[] {
  const { budgets, qualityGates, bundle, staticAudit, prodProbe, bottlenecks } = input;
  const domains: AppDomainId[] = [
    'home',
    'research_briefings',
    'tools',
    'investor_life',
    'company_detail',
    'pipeline',
    'infra_security',
  ];

  const byDomain = new Map<AppDomainId, EngineeringBottleneck[]>();
  for (const d of domains) byDomain.set(d, []);
  for (const b of bottlenecks) {
    const list = byDomain.get(b.domain);
    if (list) list.push(b);
  }

  const pageByRoute = new Map(staticAudit.routeInventory.publicPages.map((p) => [p.route, p]));
  const liveByPath = new Map(prodProbe.routeChecks.map((r) => [r.path, r]));

  return domains.map((domain) => {
    const domainBottlenecks = byDomain.get(domain) ?? [];
    let score = 100;
    const highlights: string[] = [];

    for (const b of domainBottlenecks) {
      if (b.severity === 'critical') score -= 35;
      else if (b.severity === 'high') score -= 18;
      else if (b.severity === 'medium') score -= 10;
      else score -= 5;
    }

    if (domain === 'home') {
      const homePage = pageByRoute.get('/');
      highlights.push(`홈 페이지 SEO 규약 ${homePage?.issues.length === 0 ? '정상' : '점검 필요'}`);
      const liveHome = liveByPath.get('/');
      if (liveHome) {
        highlights.push(
          `실서버 / HTTP ${liveHome.actualStatus ?? 'ERR'} (${liveHome.ttfbMs ?? '-'}ms)`,
        );
      }
      if (qualityGates.unitTests.status === 'passed') {
        highlights.push('버블 맵·시세 스트립 단위 테스트 통과');
      }
    } else if (domain === 'research_briefings') {
      const researchPage = pageByRoute.get('/research');
      const briefingPage = pageByRoute.get('/briefings/[slug]');
      highlights.push(
        `아카이브·상세 페이지 ${researchPage?.issues.length === 0 && briefingPage?.issues.length === 0 ? '정상' : '점검 필요'}`,
      );
      const unguardedEditorApis = staticAudit.routeInventory.unguardedMutationApis.filter((r) =>
        r.startsWith('/api/editor/'),
      );
      highlights.push(
        unguardedEditorApis.length === 0
          ? `API 엔드포인트 ${staticAudit.routeInventory.apiEndpoints.length}개 중 편집 API 보호됨`
          : `비보호 편집 API ${unguardedEditorApis.length}건 (${unguardedEditorApis.join(', ')})`,
      );
    } else if (domain === 'tools') {
      const toolsRoutes = ['/tools', '/tools/us-stock-tax', '/tools/tax-saving-accounts'];
      const okCount = toolsRoutes.filter((r) => pageByRoute.get(r)?.issues.length === 0).length;
      highlights.push(`계산기 라우트 SEO ${okCount}/${toolsRoutes.length} 정상`);
      highlights.push(
        `가이드 원시 마크다운 ${staticAudit.a11yAndDesign.rawMarkdownInGuides.length}건`,
      );
    } else if (domain === 'investor_life') {
      const il = staticAudit.subDomainRsi.investorLife;
      highlights.push(
        il.reportPresent
          ? `시뮬 건강도 ${il.fitnessScore ?? 'N/A'}/100 (병목 ${il.bottleneckCount}건, 누적 ${il.cycleCount}사이클)`
          : '최신 시뮬 진단 리포트 없음',
      );
      if (
        bundle.available &&
        bundle.largestClientChunk &&
        /InvestorLifeSim/i.test(bundle.largestClientChunk.path)
      ) {
        highlights.push(
          `클라이언트 청크 ${bytesToKb(bundle.largestClientChunk.gzipBytes)}KB gzip (예산 ${budgets.bundle.maxSingleClientChunkGzipKb}KB)`,
        );
      }
    } else if (domain === 'company_detail') {
      const companyPage = pageByRoute.get('/companies/[market]/[ticker]');
      const mapPage = pageByRoute.get('/map');
      highlights.push(`종목 상세·연결 지도 라우트 등록 ${companyPage && mapPage ? '정상' : '누락'}`);
      highlights.push(
        companyPage?.hasNoindex
          ? '종목 상세 noindex 정책 확인됨'
          : '종목 상세 noindex 설정 확인 필요',
      );
    } else if (domain === 'pipeline') {
      const pipeTests = qualityGates.unitTests.workspaces.find(
        (w) => w.workspace === 'packages/pipeline',
      );
      const w = staticAudit.subDomainRsi.editorialWriting;
      const p = staticAudit.subDomainRsi.pipelineRsi;
      highlights.push(
        pipeTests
          ? `파이프라인 테스트 ${pipeTests.testsPassed}통과/${pipeTests.testsFailed}실패`
          : '파이프라인 테스트 미실행',
      );
      highlights.push(
        `글쓰기 규칙 ${w.confirmedRuleCount}건, 선택 로그 ${w.choiceLogCount}건${w.needsCompression ? ' (압축 권장)' : ''}`,
      );
      if (p?.reportPresent) {
        highlights.push(
          `파이프라인 RSI ${p.healthScore ?? 'N/A'}/100 (병목 ${p.bottleneckCount}건, 누적 ${p.cycleCount}사이클)`,
        );
      }
    } else if (domain === 'infra_security') {
      highlights.push(
        `전역 보안 헤더 ${staticAudit.securityHeaders.presentHeaders.length}/4종, 마이그레이션 ${staticAudit.migrations.count}건`,
      );
      if (bundle.available) {
        const leakCount = (bundle.workerNodeBuiltinLeaks ?? []).length;
        highlights.push(
          `워커 번들 ${bytesToKb(bundle.totalWorkerGzipBytes)}KB gzip / 클라이언트 JS ${bytesToKb(bundle.totalClientJsGzipBytes)}KB gzip${leakCount > 0 ? ` / 워커 Node 누수 ${leakCount}건` : ''}`,
        );
      }
    }

    const clamped = round2(clamp(score, 0, 100));
    const status: DomainHealthRow['status'] =
      clamped >= 88 ? 'healthy' : clamped >= 70 ? 'attention' : 'at_risk';

    return {
      domain,
      label: APP_DOMAIN_LABELS[domain],
      status,
      score: clamped,
      openIssues: domainBottlenecks.length,
      highlights,
      topIssue: domainBottlenecks[0]?.title ?? null,
    };
  });
}
