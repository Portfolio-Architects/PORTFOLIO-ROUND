import fs from 'node:fs';
import path from 'node:path';
import { sliceUtf16Safe } from '../../packages/pipeline/src/filter/url-safety.js';
import { resolveRepoRoot, writeFileAtomicUtf8 } from './budgets.js';
import { bytesToKb } from './collectors/bundle-audit.js';
import {
  APP_DOMAIN_LABELS,
  EngineeringHistorySchema,
  type DomainHealthRow,
  type EngineeringAxisId,
  type EngineeringHistoryEntry,
  type EngineeringReport,
  type EngineeringScoreBreakdown,
} from './types.js';

export function getEngineeringReportsDir(repoRoot = resolveRepoRoot()): string {
  return path.join(repoRoot, 'editorial', 'engineering-reports');
}

export function loadEngineeringHistory(repoRoot = resolveRepoRoot()): EngineeringHistoryEntry[] {
  const historyPath = path.join(getEngineeringReportsDir(repoRoot), 'history.json');
  if (!fs.existsSync(historyPath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(historyPath, 'utf-8'));
    const parsed = EngineeringHistorySchema.safeParse(raw);
    if (!parsed.success) return [];
    return parsed.data.entries.map((entry) => ({
      ...entry,
      coreLocalScore:
        typeof entry.coreLocalScore === 'number' && Number.isFinite(entry.coreLocalScore)
          ? entry.coreLocalScore
          : entry.evaluationMode === 'local_offline'
            ? entry.totalScore
            : null,
      axisScores: {
        build_static: entry.axisScores.build_static ?? 0,
        test_verification: entry.axisScores.test_verification ?? 0,
        performance_bundle: entry.axisScores.performance_bundle ?? 0,
        security_infra: entry.axisScores.security_infra ?? 0,
        seo_a11y_editorial: entry.axisScores.seo_a11y_editorial ?? 0,
        rsi_operations: entry.axisScores.rsi_operations ?? 0,
      },
    }));
  } catch {
    return [];
  }
}

export function escapeMdCell(value: string, maxLen = 220): string {
  const safeVal = typeof value === 'string' ? value : String(value ?? '');
  const safeMax = Number.isFinite(maxLen) ? Math.max(2, Math.floor(maxLen)) : 220;
  const flat = safeVal.replace(/\r\n?|\n+/g, ' ').replace(/\s+/g, ' ').trim();
  const clipped =
    flat.length > safeMax ? `${sliceUtf16Safe(flat, safeMax - 1).trimEnd()}…` : flat;
  return clipped.replace(/\|/g, '\\|');
}

function fmtDelta(val: number | null, unit = ''): string {
  if (val === null || !Number.isFinite(val)) return '비교 없음';
  const normalized = val === 0 ? 0 : val;
  const sign = normalized > 0 ? '+' : '';
  return `${sign}${normalized}${unit}`;
}

export function formatEngineeringReportMarkdown(
  report: EngineeringReport,
  history: readonly EngineeringHistoryEntry[] = [],
): string {
  const modeLabel: Record<EngineeringScoreBreakdown['evaluationMode'], string> = {
    full: '전체 검증(로컬 + E2E + 실서버)',
    local_with_e2e: '로컬 전체(단위 + E2E, 실서버 오프라인)',
    live_no_e2e: '로컬 + 실서버 라이브 프로브(E2E 제외)',
    local_offline: '로컬 오프라인(단위·빌드·번들·정적 감사)',
  };

  const lines: string[] = [
    '# 라운드 앱 전체 엔지니어링 진단 리포트',
    '',
    `생성 시각 ${report.generatedAt} / 커밋 ${report.git.commitSha ?? 'unknown'} (${report.git.branch ?? 'detached'}${report.git.dirty ? ', 작업 중 변경 있음' : ''}) / 모드 ${modeLabel[report.score.evaluationMode]}`,
    '',
  ];

  if (report.deltaFromPrevious) {
    const d = report.deltaFromPrevious;
    const scorePart = d.modeComparable
      ? `종합 점수 ${fmtDelta(d.scoreDelta, '점')}`
      : `종합 점수 비교 생략(직전 모드 ${d.previousEvaluationMode}), 로컬 코어 ${fmtDelta(d.coreLocalScoreDelta, '점')}`;
    const prevDate =
      typeof d.previousTimestamp === 'string' ? d.previousTimestamp.slice(0, 10) : 'unknown';
    lines.push(
      `직전 기록(${d.previousCommitSha ?? 'unknown'}, ${prevDate}) 대비 ${scorePart}, 클라이언트 JS ${fmtDelta(d.clientJsGzipKbDelta, 'KB')}, 워커 번들 ${fmtDelta(d.workerGzipKbDelta, 'KB')}, 병목 ${fmtDelta(d.bottleneckDelta, '건')}.`,
      '',
    );
  }

  lines.push(
    '## 종합 엔지니어링 건강도',
    '',
    '| 항목 | 점수 | 만점 | 핵심 수치 |',
    '| --- | ---: | ---: | --- |',
    `| 종합 점수 | **${report.score.totalScore}** | 100 | 원점수 ${report.score.rawScore}/${report.score.rawMaxScore} 정규화, 로컬 코어 ${report.score.coreLocalScore}점 (목표 하한 ${report.budgets.rsi.minEngineeringScore}점) |`,
  );
  for (const axis of report.score.axes) {
    lines.push(`| ${escapeMdCell(axis.label)} | ${axis.score} | ${axis.maxScore} | ${escapeMdCell(axis.summary)} |`);
  }

  lines.push(
    '',
    '## 도메인별 상태 매트릭스',
    '',
    '| 도메인 | 상태 | 점수 | 열린 이슈 | 주요 현황 |',
    '| --- | --- | ---: | ---: | --- |',
  );
  const statusKorean: Record<DomainHealthRow['status'], string> = {
    healthy: '안정',
    attention: '관찰',
    at_risk: '우선 점검',
  };
  for (const row of report.domainMatrix) {
    lines.push(
      `| ${escapeMdCell(row.label)} | ${statusKorean[row.status]} | ${row.score} | ${row.openIssues}건 | ${escapeMdCell(row.highlights.join(' / '))} |`,
    );
  }

  lines.push('', '## 우선 개선 과제 목록', '');
  if (report.topBottlenecks.length === 0) {
    lines.push('현재 기준선에서 발견된 주요 병목이 없습니다.');
  } else {
    lines.push(
      '| 순위 | 도메인 | 심각도 | 과제 | 계측 근거 | 권장 조치 |',
      '| ---: | --- | --- | --- | --- | --- |',
    );
    for (const b of report.topBottlenecks) {
      lines.push(
        `| ${b.rank} | ${escapeMdCell(APP_DOMAIN_LABELS[b.domain])} | ${b.severity} | ${escapeMdCell(b.title)} | ${escapeMdCell(b.metric)} | ${escapeMdCell(b.recommendedAction)} |`,
      );
    }
  }

  lines.push('', '## 워크스페이스 검증 결과', '');
  lines.push(
    '| 구분 | 상태 | 소요 시간 | 상세 |',
    '| --- | --- | ---: | --- |',
    `| ESLint | ${report.qualityGates.lint.status} | ${(report.qualityGates.lint.durationMs / 1000).toFixed(1)}s | ${escapeMdCell(report.qualityGates.lint.summary)} |`,
    `| Typecheck 전체 | ${report.qualityGates.typecheck.status} | ${(report.qualityGates.typecheck.durationMs / 1000).toFixed(1)}s | Astro 오류 ${report.qualityGates.typecheck.astroErrors}, 경고 ${report.qualityGates.typecheck.astroWarnings}, 힌트 ${report.qualityGates.typecheck.astroHints} |`,
    `| Build 전체 | ${report.qualityGates.build.status} | ${(report.qualityGates.build.durationMs / 1000).toFixed(1)}s | ${escapeMdCell(report.qualityGates.build.workspaces.map((w) => `${w.label}=${w.status}`).join(', '))} |`,
    `| 단위 테스트 | ${report.qualityGates.unitTests.status} | ${(report.qualityGates.unitTests.durationMs / 1000).toFixed(1)}s | 파일 ${report.qualityGates.unitTests.totalFilesPassed}개, 테스트 ${report.qualityGates.unitTests.totalTestsPassed}통과 / ${report.qualityGates.unitTests.totalTestsFailed}실패 / ${report.qualityGates.unitTests.totalTestsSkipped}건너뜀 |`,
    `| Playwright E2E | ${report.qualityGates.e2e.status} | ${(report.qualityGates.e2e.durationMs / 1000).toFixed(1)}s | ${escapeMdCell(report.qualityGates.e2e.summary)} |`,
  );

  lines.push('', '## 번들 크기와 예산', '');
  if (!report.bundle.available) {
    lines.push('`apps/web/dist` 디렉터리가 없어 번들 분석을 건너뛰었습니다.');
  } else {
    lines.push(
      '| 구분 | 원본 크기 | Gzip 크기 | 예산 상한 | 상태 |',
      '| --- | ---: | ---: | ---: | --- |',
      `| 클라이언트 JS 전체 (${report.bundle.clientJsCount}개) | ${bytesToKb(report.bundle.totalClientJsRawBytes)} KB | ${bytesToKb(report.bundle.totalClientJsGzipBytes)} KB | ${report.budgets.bundle.maxTotalClientJsGzipKb} KB | ${bytesToKb(report.bundle.totalClientJsGzipBytes) <= report.budgets.bundle.maxTotalClientJsGzipKb ? '정상' : '초과'} |`,
      `| 단일 최대 JS 청크 | ${report.bundle.largestClientChunk ? bytesToKb(report.bundle.largestClientChunk.rawBytes) : 0} KB | ${report.bundle.largestClientChunk ? bytesToKb(report.bundle.largestClientChunk.gzipBytes) : 0} KB | ${report.budgets.bundle.maxSingleClientChunkGzipKb} KB | ${!report.bundle.largestClientChunk || bytesToKb(report.bundle.largestClientChunk.gzipBytes) <= report.budgets.bundle.maxSingleClientChunkGzipKb ? '정상' : '초과'} |`,
      `| 클라이언트 CSS 전체 (${report.bundle.clientCssCount}개) | ${bytesToKb(report.bundle.totalClientCssRawBytes)} KB | ${bytesToKb(report.bundle.totalClientCssGzipBytes)} KB | ${report.budgets.bundle.maxTotalClientCssGzipKb} KB | ${bytesToKb(report.bundle.totalClientCssGzipBytes) <= report.budgets.bundle.maxTotalClientCssGzipKb ? '정상' : '초과'} |`,
      ...((report.bundle.clientDataJsonCount ?? 0) > 0
        ? [
            `| 외부화 데이터 JSON (${report.bundle.clientDataJsonCount}개, \`_astro/*.json\`) | ${bytesToKb(report.bundle.totalClientDataJsonRawBytes ?? 0)} KB | ${bytesToKb(report.bundle.totalClientDataJsonGzipBytes ?? 0)} KB | ${typeof report.budgets.bundle.maxTotalClientDataJsonGzipKb === 'number' ? `${report.budgets.bundle.maxTotalClientDataJsonGzipKb} KB` : '참고 계측'} | ${typeof report.budgets.bundle.maxTotalClientDataJsonGzipKb === 'number' ? (bytesToKb(report.bundle.totalClientDataJsonGzipBytes ?? 0) <= report.budgets.bundle.maxTotalClientDataJsonGzipKb ? '정상' : '초과') : '분리 캐시'} |`,
          ]
        : []),
      `| Cloudflare Worker 서버 (${report.bundle.workerChunkCount}개) | ${bytesToKb(report.bundle.totalWorkerRawBytes)} KB | ${bytesToKb(report.bundle.totalWorkerGzipBytes)} KB | ${report.budgets.bundle.maxWorkerBundleGzipKb} KB | ${bytesToKb(report.bundle.totalWorkerGzipBytes) <= report.budgets.bundle.maxWorkerBundleGzipKb ? '정상' : '초과'} |`,
    );
    if (report.bundle.topClientJsChunks.length > 0) {
      lines.push(
        '',
        '상위 클라이언트 JS 청크',
        '',
        '| 청크 경로 | 원본 크기 | Gzip 크기 |',
        '| --- | ---: | ---: |',
      );
      for (const chunk of report.bundle.topClientJsChunks.slice(0, 6)) {
        lines.push(
          `| \`${chunk.path}\` | ${bytesToKb(chunk.rawBytes)} KB | ${bytesToKb(chunk.gzipBytes)} KB |`,
        );
      }
    }
  }

  lines.push('', '## 정적 보안 접근성 코드 위생', '');
  lines.push(
    '| 점검 항목 | 수치 | 기준 |',
    '| --- | ---: | --- |',
    `| 공개 페이지 / API 엔드포인트 | ${report.staticAudit.routeInventory.publicPages.length} / ${report.staticAudit.routeInventory.apiEndpoints.length} | 비보호 변경 API ${report.staticAudit.routeInventory.unguardedMutationApis.length}건 |`,
    `| 전역 보안 응답 헤더 (\`_headers\`) | ${report.staticAudit.securityHeaders.presentHeaders.length}/4 | 누락 ${report.staticAudit.securityHeaders.missingRecommendedHeaders.join(', ') || '없음'} |`,
    `| 타입·린트 억제 주석 | ${report.staticAudit.codeHygiene.totalSuppressions}건 | 예산 ${report.budgets.codeQuality.maxSuppressionCount}건 이하 |`,
    `| 건너뛴 / 단독 테스트 | ${report.staticAudit.codeHygiene.skippedTestCount} / ${report.staticAudit.codeHygiene.focusedTestCount} | 0건 필수 |`,
    `| 접근성 정적 경고 (alt, button type, noopener) | ${report.staticAudit.a11yAndDesign.imagesMissingAlt.length + report.staticAudit.a11yAndDesign.buttonsMissingType.length + report.staticAudit.a11yAndDesign.unsafeBlankTargets.length}건 | 0건 목표 |`,
    `| 편집·디자인 규약 위반 | ${report.staticAudit.a11yAndDesign.aiSlopCallouts.length + report.staticAudit.a11yAndDesign.glassmorphismViolations.length + report.staticAudit.a11yAndDesign.monoHangulViolations.length + report.staticAudit.a11yAndDesign.rawMarkdownInGuides.length + report.staticAudit.a11yAndDesign.guideWritingViolations.length}건 | 0건 목표 |`,
    `| ${report.budgets.codeQuality.oversizedFileLineThreshold}줄 초과 소스 파일 | ${report.staticAudit.codeHygiene.oversizedFiles.length}개 | 예산 ${report.budgets.codeQuality.maxOversizedFiles}개 이하 |`,
    `| D1 마이그레이션 순서 | ${report.staticAudit.migrations.count}건 | ${report.staticAudit.migrations.monotonic ? '연속 정상' : report.staticAudit.migrations.issues.join('; ')} |`,
    `| Cloudflare Worker Node 전용 누수 | ${(report.bundle.workerNodeBuiltinLeaks ?? []).length}건 | 0건 필수 |`,
  );

  lines.push('', '## 실서버 라이브 프로브', '');
  if (report.prodProbe.mode === 'offline') {
    lines.push('오프라인 모드로 실행해 실서버 HTTP 프로브는 건너뛰었습니다.');
  } else {
    const secPassed = report.prodProbe.securityChecks.filter((c) => c.ok).length;
    const secTotal = report.prodProbe.securityChecks.length;
    const liveHdrMissing =
      report.prodProbe.securityHeadersMissing.length > 0
        ? report.prodProbe.securityHeadersMissing.join(', ')
        : '없음';
    lines.push(
      `대상 ${report.prodProbe.baseUrl} / 가용률 **${report.prodProbe.availabilityPct ?? 0}%** / 평균 TTFB ${report.prodProbe.avgTtfbMs ?? '-'}ms (최대 ${report.prodProbe.maxTtfbMs ?? '-'}ms) / 사이트맵 URL ${report.prodProbe.sitemapUrlCount ?? '-'}개 / 보안 방어 ${secPassed}/${secTotal} 통과 / 실서버 누락 헤더 ${liveHdrMissing}`,
      '',
      '| 경로 | 상태 코드 | TTFB | 캐시 상태 | 점검 |',
      '| --- | ---: | ---: | --- | --- |',
    );
    for (const r of report.prodProbe.routeChecks) {
      lines.push(
        `| \`${r.path}\` | ${r.actualStatus ?? 'ERR'} | ${r.ttfbMs !== null ? `${r.ttfbMs}ms` : '-'} | ${escapeMdCell(r.cfCacheStatus ?? r.cacheControl ?? '-')} | ${escapeMdCell(r.ok ? '통과' : r.error ?? r.seoIssues.join('; '))} |`,
      );
    }
    if (report.prodProbe.marketDataHealth) {
      const md = report.prodProbe.marketDataHealth;
      const ageText =
        md.sectorFlowAgeHours !== null ? `${md.sectorFlowAgeHours}시간 전` : '미확인';
      const warnText =
        md.warnings.length > 0 ? `경고 ${md.warnings.length}건 (${md.warnings.join('; ')})` : '정상';
      lines.push(
        '',
        `시장 데이터 건강도: 섹터 ${md.sectorFlowItemCount}/${md.sectorFlowExpected}, Forward PER ${md.forwardPeCount}/${md.sectorFlowExpected}, Trailing PER ${md.trailingPeCount}/${md.sectorFlowExpected}, 지표 ${md.marketPulseItemCount}/${md.marketPulseExpected}, 섹터 갱신 ${ageText} — ${warnText}`,
      );
    }
  }

  const il = report.staticAudit.subDomainRsi.investorLife;
  const writing = report.staticAudit.subDomainRsi.editorialWriting;
  const pipeRsi = report.staticAudit.subDomainRsi.pipelineRsi;
  const appRsi = report.staticAudit.subDomainRsi.appRsi;

  lines.push(
    '',
    '## 하위 RSI 연동 상태',
    '',
    '| 루프 | 상태 | 핵심 수치 |',
    '| --- | --- | --- |',
    `| 투자 인생 시뮬레이션 RSI | ${il.reportPresent ? (report.budgets.rsi.investorLifeFrozen ? '동결' : '활성') : '미생성'} | 건강도 ${il.fitnessScore ?? 'N/A'}점, 확정 규칙 ${il.confirmedRuleCount}건, 누적 ${il.cycleCount}사이클, 경과 ${il.ageDays ?? '-'}일${report.budgets.rsi.investorLifeFrozen ? ' (동결 유지)' : ''} |`,
    `| 글쓰기 취향 프로필 RSI | ${writing.tasteProfilePresent ? '활성' : '미생성'} | 확정 규칙 ${writing.confirmedRuleCount}건, 활성 가설 ${writing.activeHypothesisCount}건, 선택 로그 ${writing.choiceLogCount}건${writing.needsCompression ? ' (압축 권장)' : ''} |`,
    `| 글생성 파이프라인 RSI | ${pipeRsi?.reportPresent ? '활성' : '미생성'} | 건강도 ${pipeRsi?.healthScore ?? 'N/A'}점, 골든 ${pipeRsi?.goldenAccuracyPct ?? '-'}%, 문체 ${pipeRsi?.styleRecallPct ?? '-'}%, 미처리 수정 ${pipeRsi?.pendingEditLogCount ?? 0}건, 누적 ${pipeRsi?.cycleCount ?? 0}사이클 |`,
    `| 앱 전체 엔지니어링 RSI | ${appRsi.tastePresent ? '활성' : '초기화 필요'} | 확정 원칙 ${appRsi.confirmedRuleCount}건, 활성 가설 ${appRsi.activeHypothesisCount}건, 반려 ${appRsi.rejectedExperimentCount}건, 누적 ${appRsi.cycleCount}사이클 |`,
  );

  const safeHistory: readonly EngineeringHistoryEntry[] = Array.isArray(history) ? history : [];
  if (safeHistory.length > 0) {
    lines.push(
      '',
      '## 최근 누적 추이',
      '',
      '| 일시 | 커밋 | 모드 | 종합 점수 | 단위 테스트 | 클라이언트 JS Gzip | 워커 Gzip | 병목 수 |',
      '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |',
    );
    for (const entry of safeHistory.slice(-10).reverse()) {
      const tsLabel =
        typeof entry.timestamp === 'string'
          ? entry.timestamp.slice(0, 16).replace('T', ' ')
          : '-';
      lines.push(
        `| ${tsLabel} | ${entry.commitSha ?? '-'} | ${entry.evaluationMode} | ${entry.totalScore} | ${entry.testsPassed} | ${entry.clientJsGzipKb !== null ? `${entry.clientJsGzipKb} KB` : '-'} | ${entry.workerGzipKb !== null ? `${entry.workerGzipKb} KB` : '-'} | ${entry.bottleneckCount} |`,
      );
    }
  }

  lines.push('');
  return lines.join('\n');
}

export function formatRsiBacklogMarkdown(report: EngineeringReport): string {
  const lines: string[] = [
    '# 앱 단위 RSI 개선 백로그',
    '',
    `기준 리포트 ${report.generatedAt} / 현재 종합 점수 **${report.score.totalScore}/100** / 커밋 ${report.git.commitSha ?? 'unknown'}`,
    '',
  ];

  if (report.topBottlenecks.length === 0) {
    lines.push(
      '현재 계측 기준에서 즉시 해소해야 할 병목이 없습니다.',
      '',
    );
    return lines.join('\n');
  }

  for (const b of report.topBottlenecks) {
    lines.push(
      `## ${b.rank}. ${b.title}`,
      '',
      `- 도메인: ${APP_DOMAIN_LABELS[b.domain]} (\`${b.domain}\`)`,
      `- 심각도: ${b.severity} (영향도 ${b.impactScore})`,
      `- 현재 지표: ${b.metric}`,
      ...(b.evidence && b.evidence !== b.metric ? [`- 근거: ${b.evidence}`] : []),
      `- 개선 방향: ${b.recommendedAction}`,
      `- 대상 파일: ${b.targetFiles.map((f) => `\`${f}\``).join(', ')}`,
      '',
    );
  }

  return lines.join('\n');
}

export function createHistoryEntry(report: EngineeringReport): EngineeringHistoryEntry {
  const axisScores = Object.fromEntries(
    report.score.axes.map((a) => [a.id, a.score]),
  ) as Record<EngineeringAxisId, number>;

  const safeGeneratedAt =
    typeof report.generatedAt === 'string' && report.generatedAt.trim()
      ? report.generatedAt
      : new Date().toISOString();

  return {
    id: `eng-${safeGeneratedAt.replace(/[^0-9]/g, '').slice(0, 14) || '0'}`,
    timestamp: safeGeneratedAt,
    commitSha: report.git.commitSha,
    branch: report.git.branch,
    evaluationMode: report.score.evaluationMode,
    totalScore: report.score.totalScore,
    coreLocalScore: report.score.coreLocalScore,
    axisScores,
    testsPassed: report.qualityGates.unitTests.totalTestsPassed,
    testsFailed: report.qualityGates.unitTests.totalTestsFailed,
    e2eStatus: report.qualityGates.e2e.status,
    clientJsGzipKb: report.bundle.available
      ? bytesToKb(report.bundle.totalClientJsGzipBytes)
      : null,
    largestClientChunkGzipKb:
      report.bundle.available && report.bundle.largestClientChunk
        ? bytesToKb(report.bundle.largestClientChunk.gzipBytes)
        : null,
    clientDataJsonGzipKb: report.bundle.available
      ? bytesToKb(report.bundle.totalClientDataJsonGzipBytes ?? 0)
      : null,
    workerGzipKb: report.bundle.available ? bytesToKb(report.bundle.totalWorkerGzipBytes) : null,
    totalSuppressions: report.staticAudit.codeHygiene.totalSuppressions,
    bottleneckCount: report.topBottlenecks.length,
    prodAvailabilityPct: report.prodProbe.availabilityPct,
    prodAvgTtfbMs: report.prodProbe.avgTtfbMs,
  };
}

export function writeEngineeringReports(
  report: EngineeringReport,
  options: {
    repoRoot?: string;
    appendHistory?: boolean;
    writeBacklog?: boolean;
    archiveSnapshot?: boolean;
  } = {},
): {
  jsonPath: string;
  mdPath: string;
  historyPath: string;
  backlogPath?: string;
  archivePath?: string;
} {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const dir = getEngineeringReportsDir(repoRoot);
  fs.mkdirSync(dir, { recursive: true });

  const historyPath = path.join(dir, 'history.json');
  const existingHistory = loadEngineeringHistory(repoRoot);
  const nextHistory =
    options.appendHistory === false
      ? existingHistory
      : [...existingHistory, createHistoryEntry(report)].slice(-90);

  if (options.appendHistory !== false) {
    writeFileAtomicUtf8(
      historyPath,
      `${JSON.stringify({ version: 1, entries: nextHistory }, null, 2)}\n`,
    );
  }

  const jsonPath = path.join(dir, 'latest-report.json');
  const mdPath = path.join(dir, 'latest-report.md');
  writeFileAtomicUtf8(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
  writeFileAtomicUtf8(mdPath, formatEngineeringReportMarkdown(report, nextHistory));

  let backlogPath: string | undefined;
  if (options.writeBacklog !== false) {
    backlogPath = path.join(dir, 'rsi-backlog.md');
    writeFileAtomicUtf8(backlogPath, formatRsiBacklogMarkdown(report));
  }

  let archivePath: string | undefined;
  if (options.archiveSnapshot) {
    const snapDir = path.join(dir, 'snapshots');
    fs.mkdirSync(snapDir, { recursive: true });
    const stamp = report.generatedAt.replace(/[:.]/g, '-').slice(0, 19);
    archivePath = path.join(snapDir, `${stamp}-${report.git.commitSha ?? 'local'}.json`);
    writeFileAtomicUtf8(archivePath, `${JSON.stringify(report, null, 2)}\n`);
  }

  return { jsonPath, mdPath, historyPath, backlogPath, archivePath };
}
