import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { buildDomainHealthMatrix, extractEngineeringBottlenecks } from './analysis.js';
import { loadEngineeringBudgets, resolveRepoRoot } from './budgets.js';
import { bytesToKb, collectBundleAudit } from './collectors/bundle-audit.js';
import { collectProdProbe, type CollectProdProbeOptions } from './collectors/prod-probe.js';
import {
  collectQualityGates,
  type CollectQualityGatesOptions,
} from './collectors/quality-gates.js';
import { collectStaticAudit } from './collectors/static-audit.js';
import {
  createHistoryEntry,
  formatEngineeringReportMarkdown,
  formatRsiBacklogMarkdown,
  getEngineeringReportsDir,
  loadEngineeringHistory,
  writeEngineeringReports,
} from './reporter.js';
import type {
  BundleAudit,
  EngineeringAxisScore,
  EngineeringBottleneck,
  EngineeringBudgets,
  EngineeringHistoryEntry,
  EngineeringReport,
  EngineeringReportDelta,
  EngineeringScoreBreakdown,
  ProdProbeAudit,
  QualityGatesAudit,
  StaticAudit,
} from './types.js';

export {
  buildDomainHealthMatrix,
  createHistoryEntry,
  extractEngineeringBottlenecks,
  formatEngineeringReportMarkdown,
  formatRsiBacklogMarkdown,
  getEngineeringReportsDir,
  loadEngineeringHistory,
  writeEngineeringReports,
};

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const rounded = Number(val.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

function readGitMetadata(repoRoot: string): EngineeringReport['git'] {
  const runGit = (args: string[]): string | null => {
    try {
      const res = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf-8', timeout: 5_000 });
      if (res.status !== 0) return null;
      return (res.stdout ?? '').trim() || null;
    } catch {
      return null;
    }
  };
  const branch = runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
  const commitSha = runGit(['rev-parse', '--short', 'HEAD']);
  const statusOut = runGit(['status', '--porcelain']);
  return {
    branch,
    commitSha,
    dirty: Boolean(statusOut && statusOut.length > 0),
  };
}

function scoreBudgetCompliance(observed: number, budget: number, maxPts: number): number {
  if (
    !Number.isFinite(observed) ||
    !Number.isFinite(budget) ||
    !Number.isFinite(maxPts) ||
    budget <= 0 ||
    maxPts <= 0
  ) {
    return 0;
  }
  if (observed <= budget) return maxPts;
  const excessRatio = (observed - budget) / budget;
  return round2(clamp(maxPts * (1 - excessRatio), 0, maxPts));
}

export function computeEngineeringScore(input: {
  budgets: EngineeringBudgets;
  qualityGates: QualityGatesAudit;
  bundle: BundleAudit;
  staticAudit: StaticAudit;
  prodProbe: ProdProbeAudit;
}): EngineeringScoreBreakdown {
  const { budgets, qualityGates, bundle, staticAudit, prodProbe } = input;
  const e2eIncluded = qualityGates.e2e.status !== 'skipped';
  const liveIncluded = prodProbe.mode === 'live';

  const evaluationMode: EngineeringScoreBreakdown['evaluationMode'] =
    e2eIncluded && liveIncluded
      ? 'full'
      : e2eIncluded
        ? 'local_with_e2e'
        : liveIncluded
          ? 'live_no_e2e'
          : 'local_offline';

  // Axis 1: Build & Static Correctness (20 pts)
  let buildStaticScore = 0;
  if (qualityGates.lint.status === 'passed') {
    buildStaticScore += clamp(6 - qualityGates.lint.warningCount * 0.25, 4, 6);
  }
  if (qualityGates.typecheck.status === 'passed') {
    const extraHints = Math.max(
      0,
      qualityGates.typecheck.astroHints - budgets.codeQuality.maxAstroHints,
    );
    buildStaticScore += clamp(7 - extraHints * 0.3, 4.5, 7);
  }
  if (qualityGates.build.status === 'passed') {
    buildStaticScore += 7;
  }
  buildStaticScore = round2(clamp(buildStaticScore, 0, 20));

  // Axis 2: Test & Verification Coverage (18 pts local, 20 pts with E2E)
  const testMax = e2eIncluded ? 20 : 18;
  let testCoreRaw = 0;
  if (qualityGates.unitTests.status === 'passed') {
    testCoreRaw += 14;
  } else if (qualityGates.unitTests.status === 'failed') {
    const total = qualityGates.unitTests.totalTestsPassed + qualityGates.unitTests.totalTestsFailed;
    const ratio = total > 0 ? qualityGates.unitTests.totalTestsPassed / total : 0;
    testCoreRaw += round2(ratio * 8);
  }
  let hygienePts = 4;
  if (staticAudit.codeHygiene.skippedTestCount > budgets.codeQuality.maxSkippedTests) {
    hygienePts -= Math.min(2, staticAudit.codeHygiene.skippedTestCount * 0.5);
  }
  if (staticAudit.codeHygiene.focusedTestCount > 0) {
    hygienePts -= 2;
  }
  if (staticAudit.codeHygiene.totalSuppressions > budgets.codeQuality.maxSuppressionCount) {
    hygienePts -= Math.min(
      2,
      (staticAudit.codeHygiene.totalSuppressions - budgets.codeQuality.maxSuppressionCount) * 0.5,
    );
  }
  testCoreRaw += clamp(hygienePts, 0, 4);
  const testCoreScore = round2(clamp(testCoreRaw, 0, 18));
  let testScore = testCoreScore;
  if (e2eIncluded && qualityGates.e2e.status === 'passed') {
    testScore += 2;
  }
  testScore = round2(clamp(testScore, 0, testMax));

  // Axis 3: Performance & Bundle Efficiency (18 pts offline, 20 pts with live TTFB)
  const perfMax = liveIncluded ? 20 : 18;
  let perfCoreRaw = 0;
  if (bundle.available) {
    const clientJsKb = bytesToKb(bundle.totalClientJsGzipBytes);
    const largestChunkKb = bundle.largestClientChunk
      ? bytesToKb(bundle.largestClientChunk.gzipBytes)
      : 0;
    const cssKb = bytesToKb(bundle.totalClientCssGzipBytes);
    const workerKb = bytesToKb(bundle.totalWorkerGzipBytes);

    perfCoreRaw += scoreBudgetCompliance(clientJsKb, budgets.bundle.maxTotalClientJsGzipKb, 5);
    perfCoreRaw += scoreBudgetCompliance(
      largestChunkKb,
      budgets.bundle.maxSingleClientChunkGzipKb,
      5,
    );
    perfCoreRaw += scoreBudgetCompliance(cssKb, budgets.bundle.maxTotalClientCssGzipKb, 4);
    perfCoreRaw += scoreBudgetCompliance(workerKb, budgets.bundle.maxWorkerBundleGzipKb, 4);
    const dataJsonKb = bytesToKb(bundle.totalClientDataJsonGzipBytes ?? 0);
    const maxDataJsonKb = budgets.bundle.maxTotalClientDataJsonGzipKb;
    if (typeof maxDataJsonKb === 'number' && maxDataJsonKb > 0 && dataJsonKb > maxDataJsonKb) {
      const excessRatio = (dataJsonKb - maxDataJsonKb) / maxDataJsonKb;
      perfCoreRaw -= round2(clamp(excessRatio * 3, 0.25, 3));
    }
  }
  const perfCoreScore = round2(clamp(perfCoreRaw, 0, 18));
  let perfScore = perfCoreScore;
  if (liveIncluded && prodProbe.avgTtfbMs !== null) {
    perfScore += scoreBudgetCompliance(prodProbe.avgTtfbMs, budgets.runtime.maxProdTtfbMs, 2);
  }
  perfScore = round2(clamp(perfScore, 0, perfMax));

  // Axis 4: Security & Infra Hygiene (13 pts offline, 15 pts with live security checks)
  const secMax = liveIncluded ? 15 : 13;
  let secCoreRaw = 0;
  secCoreRaw += clamp(5 - staticAudit.routeInventory.unguardedMutationApis.length * 2.5, 0, 5);
  secCoreRaw += clamp(2 - staticAudit.routeInventory.missingNoStoreMutationApis.length, 0, 2);
  const headerTotal =
    staticAudit.securityHeaders.presentHeaders.length +
    staticAudit.securityHeaders.missingRecommendedHeaders.length;
  const headerRatio =
    headerTotal > 0 ? staticAudit.securityHeaders.presentHeaders.length / headerTotal : 0;
  secCoreRaw += round2(headerRatio * 4);
  if (staticAudit.migrations.monotonic && staticAudit.codeHygiene.rawSetHtmlCount === 0) {
    secCoreRaw += 2;
  } else {
    secCoreRaw += staticAudit.migrations.monotonic ? 1 : 0;
  }
  const workerNodeLeaks = bundle.workerNodeBuiltinLeaks ?? [];
  if (workerNodeLeaks.length > 0) {
    secCoreRaw -= Math.min(4, workerNodeLeaks.length * 2);
  }
  const secCoreScore = round2(clamp(secCoreRaw, 0, 13));
  let secScore = secCoreScore;
  if (liveIncluded) {
    const liveSecTotal = prodProbe.securityChecks.length;
    const liveSecPassed = prodProbe.securityChecks.filter((c) => c.ok).length;
    secScore += liveSecTotal > 0 ? round2((liveSecPassed / liveSecTotal) * 2) : 0;
  }
  secScore = round2(clamp(secScore, 0, secMax));

  // Axis 5: SEO, Accessibility & Editorial Contract (15 pts)
  let seoScore = 0;
  seoScore += clamp(5 - staticAudit.routeInventory.missingSeoPages.length * 1.25, 0, 5);
  const a11yCount =
    staticAudit.a11yAndDesign.imagesMissingAlt.length +
    staticAudit.a11yAndDesign.buttonsMissingType.length +
    staticAudit.a11yAndDesign.unsafeBlankTargets.length;
  seoScore += clamp(4 - a11yCount * 0.5, 0, 4);

  const editorialViolations =
    staticAudit.a11yAndDesign.aiSlopCallouts.length +
    staticAudit.a11yAndDesign.glassmorphismViolations.length +
    staticAudit.a11yAndDesign.monoHangulViolations.length +
    staticAudit.a11yAndDesign.rawMarkdownInGuides.length +
    staticAudit.a11yAndDesign.guideWritingViolations.length;
  seoScore += clamp(4 - editorialViolations * 0.8, 0, 4);

  let codeCleanPts = 2;
  if (staticAudit.codeHygiene.consoleLogInSrcCount > 0) {
    codeCleanPts -= Math.min(1, staticAudit.codeHygiene.consoleLogInSrcCount * 0.25);
  }
  if (staticAudit.codeHygiene.oversizedFiles.length > budgets.codeQuality.maxOversizedFiles) {
    codeCleanPts -= Math.min(
      1,
      (staticAudit.codeHygiene.oversizedFiles.length - budgets.codeQuality.maxOversizedFiles) * 0.2,
    );
  }
  seoScore += clamp(codeCleanPts, 0, 2);
  seoScore = round2(clamp(seoScore, 0, 15));

  // Axis 6: Sub-Domain RSI & Operational Readiness (8 pts offline, 10 pts with live availability)
  const rsiMax = liveIncluded ? 10 : 8;
  let rsiCoreRaw = 0;
  if (staticAudit.editorialSchemasValid) {
    rsiCoreRaw += 3;
  }
  const il = staticAudit.subDomainRsi.investorLife;
  if (il.reportPresent) {
    let ilPts = 1;
    if (il.fitnessScore !== null && il.fitnessScore >= budgets.rsi.minInvestorLifeFitnessScore) {
      ilPts += 1;
    }
    const ilAgeOk =
      budgets.rsi.investorLifeFrozen === true ||
      il.ageDays === null ||
      il.ageDays <= budgets.rsi.maxInvestorLifeReportAgeDays;
    if (il.invariantErrorCount === 0 && ilAgeOk) {
      ilPts += 1;
    }
    rsiCoreRaw += ilPts;
  }
  const writing = staticAudit.subDomainRsi.editorialWriting;
  if (writing.tasteProfilePresent) {
    rsiCoreRaw += writing.needsCompression ? 1 : 2;
  }
  const pipeRsi = staticAudit.subDomainRsi.pipelineRsi;
  if (pipeRsi) {
    if (!pipeRsi.reportPresent) {
      rsiCoreRaw = Math.max(0, rsiCoreRaw - 1);
    } else {
      const minPipeFloor = budgets.rsi.minPipelineHealthScore ?? 85;
      const maxPipeAge = budgets.rsi.maxPipelineReportAgeDays ?? 14;
      const pipeDegraded =
        (pipeRsi.healthScore !== null &&
          (!Number.isFinite(pipeRsi.healthScore) || pipeRsi.healthScore < minPipeFloor)) ||
        (pipeRsi.ageDays !== null &&
          (!Number.isFinite(pipeRsi.ageDays) || pipeRsi.ageDays > maxPipeAge));
      if (pipeDegraded) {
        rsiCoreRaw = Math.max(0, rsiCoreRaw - 1);
      }
    }
  }
  const rsiCoreScore = round2(clamp(rsiCoreRaw, 0, 8));
  let rsiScore = rsiCoreScore;
  if (
    liveIncluded &&
    prodProbe.availabilityPct !== null &&
    Number.isFinite(prodProbe.availabilityPct)
  ) {
    rsiScore += prodProbe.availabilityPct >= budgets.runtime.minProdAvailabilityPct
      ? 2
      : round2((prodProbe.availabilityPct / 100) * 1.5);
  }
  rsiScore = round2(clamp(rsiScore, 0, rsiMax));

  const axes: EngineeringAxisScore[] = [
    {
      id: 'build_static',
      label: '빌드와 정적 검증',
      score: buildStaticScore,
      maxScore: 20,
      summary: `린트 ${qualityGates.lint.status}, 타입체크 ${qualityGates.typecheck.status}(힌트 ${qualityGates.typecheck.astroHints}), 빌드 ${qualityGates.build.status}`,
    },
    {
      id: 'test_verification',
      label: '테스트와 회귀 방어',
      score: testScore,
      maxScore: testMax,
      summary: `단위 테스트 ${qualityGates.unitTests.totalTestsPassed}통과/${qualityGates.unitTests.totalTestsFailed}실패, 억제 주석 ${staticAudit.codeHygiene.totalSuppressions}건, E2E ${qualityGates.e2e.status}`,
    },
    {
      id: 'performance_bundle',
      label: '성능과 번들 효율',
      score: perfScore,
      maxScore: perfMax,
      summary: bundle.available
        ? `클라이언트 JS ${bytesToKb(bundle.totalClientJsGzipBytes)}KB(최대 청크 ${bundle.largestClientChunk ? bytesToKb(bundle.largestClientChunk.gzipBytes) : 0}KB), 워커 ${bytesToKb(bundle.totalWorkerGzipBytes)}KB${(bundle.clientDataJsonCount ?? 0) > 0 ? `, 외부 JSON ${bytesToKb(bundle.totalClientDataJsonGzipBytes ?? 0)}KB` : ''}${liveIncluded && prodProbe.avgTtfbMs !== null ? `, 평균 TTFB ${prodProbe.avgTtfbMs}ms` : ''}`
        : '빌드 결과물(apps/web/dist) 없음',
    },
    {
      id: 'security_infra',
      label: '보안과 인프라 위생',
      score: secScore,
      maxScore: secMax,
      summary: `비보호 변경 API ${staticAudit.routeInventory.unguardedMutationApis.length}건, 전역 보안 헤더 ${staticAudit.securityHeaders.presentHeaders.length}/${headerTotal}종, 마이그레이션 ${staticAudit.migrations.count}건${workerNodeLeaks.length > 0 ? `, 워커 Node 누수 ${workerNodeLeaks.length}건` : ''}`,
    },
    {
      id: 'seo_a11y_editorial',
      label: 'SEO 접근성 디자인 규약',
      score: seoScore,
      maxScore: 15,
      summary: `페이지 SEO 누락 ${staticAudit.routeInventory.missingSeoPages.length}건, 접근성 경고 ${a11yCount}건, 편집 디자인 위반 ${editorialViolations}건`,
    },
    {
      id: 'rsi_operations',
      label: '하위 RSI와 운영 상태',
      score: rsiScore,
      maxScore: rsiMax,
      summary: `인생 시뮬 ${il.fitnessScore ?? 'N/A'}점, 파이프라인 RSI ${pipeRsi?.healthScore ?? 'N/A'}점, 글쓰기 로그 ${writing.choiceLogCount}건${writing.needsCompression ? '(압축 권장)' : ''}, 앱 RSI 규칙 ${staticAudit.subDomainRsi.appRsi.confirmedRuleCount}건`,
    },
  ];

  const rawScore = round2(axes.reduce((s, a) => s + a.score, 0));
  const rawMaxScore = axes.reduce((s, a) => s + a.maxScore, 0);
  const totalScore = rawMaxScore > 0 ? round2((rawScore / rawMaxScore) * 100) : 0;

  const coreRawScore = round2(
    buildStaticScore + testCoreScore + perfCoreScore + secCoreScore + seoScore + rsiCoreScore,
  );
  const coreRawMaxScore = 20 + 18 + 18 + 13 + 15 + 8;
  const coreLocalScore = round2((coreRawScore / coreRawMaxScore) * 100);

  return {
    totalScore,
    coreLocalScore,
    rawScore,
    rawMaxScore,
    evaluationMode,
    axes,
  };
}

export function resolveReportCoreLocalScore(report: EngineeringReport | null): number | null {
  if (!report) return null;
  if (
    typeof report.score?.coreLocalScore === 'number' &&
    Number.isFinite(report.score.coreLocalScore)
  ) {
    return report.score.coreLocalScore;
  }
  if (report.score?.evaluationMode === 'local_offline' && Number.isFinite(report.score.totalScore)) {
    return report.score.totalScore;
  }
  if (
    report.budgets &&
    report.qualityGates &&
    report.bundle &&
    report.staticAudit &&
    report.prodProbe
  ) {
    return computeEngineeringScore({
      budgets: report.budgets,
      qualityGates: report.qualityGates,
      bundle: report.bundle,
      staticAudit: report.staticAudit,
      prodProbe: report.prodProbe,
    }).coreLocalScore;
  }
  return null;
}

export function computeDeltaFromPrevious(
  current: {
    score: EngineeringScoreBreakdown;
    bundle: BundleAudit;
    staticAudit: StaticAudit;
    qualityGates: QualityGatesAudit;
    topBottlenecks: EngineeringBottleneck[];
  },
  history: readonly EngineeringHistoryEntry[],
): EngineeringReportDelta | null {
  if (!Array.isArray(history) || history.length === 0) return null;
  const prev = history[history.length - 1];
  if (!prev) return null;

  const sameModePrev =
    [...history].reverse().find((h) => h.evaluationMode === current.score.evaluationMode) ?? null;
  const ref = sameModePrev ?? prev;
  const modeComparable = ref.evaluationMode === current.score.evaluationMode;

  const curClientJsKb = current.bundle.available
    ? bytesToKb(current.bundle.totalClientJsGzipBytes)
    : null;
  const curWorkerKb = current.bundle.available
    ? bytesToKb(current.bundle.totalWorkerGzipBytes)
    : null;

  const refCoreLocalScore =
    typeof ref.coreLocalScore === 'number' && Number.isFinite(ref.coreLocalScore)
      ? ref.coreLocalScore
      : ref.evaluationMode === 'local_offline'
        ? ref.totalScore
        : null;

  return {
    previousTimestamp: ref.timestamp,
    previousCommitSha: ref.commitSha,
    previousEvaluationMode: ref.evaluationMode,
    modeComparable,
    scoreDelta: modeComparable ? round2(current.score.totalScore - ref.totalScore) : null,
    coreLocalScoreDelta:
      refCoreLocalScore !== null
        ? round2(current.score.coreLocalScore - refCoreLocalScore)
        : null,
    clientJsGzipKbDelta:
      curClientJsKb !== null && ref.clientJsGzipKb !== null
        ? round2(curClientJsKb - ref.clientJsGzipKb)
        : null,
    workerGzipKbDelta:
      curWorkerKb !== null && ref.workerGzipKb !== null
        ? round2(curWorkerKb - ref.workerGzipKb)
        : null,
    suppressionDelta:
      current.staticAudit.codeHygiene.totalSuppressions - ref.totalSuppressions,
    bottleneckDelta: current.topBottlenecks.length - ref.bottleneckCount,
    testsPassedDelta: current.qualityGates.unitTests.totalTestsPassed - ref.testsPassed,
  };
}

export interface EvaluateAppEngineeringOptions {
  repoRoot?: string;
  budgetsOverride?: EngineeringBudgets;
  qualityOptions?: Omit<CollectQualityGatesOptions, 'repoRoot'>;
  prodOptions?: CollectProdProbeOptions;
  distDirOverride?: string;
}

export async function evaluateAppEngineering(
  options: EvaluateAppEngineeringOptions = {},
): Promise<EngineeringReport> {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const budgets =
    options.budgetsOverride ??
    loadEngineeringBudgets(path.join(repoRoot, 'editorial', 'app-engineering-budgets.json'));

  const qualityGates = collectQualityGates({
    repoRoot,
    ...options.qualityOptions,
  });
  const bundle = collectBundleAudit(budgets, {
    repoRoot,
    distDir: options.distDirOverride,
  });
  const staticAudit = collectStaticAudit(budgets, { repoRoot });
  const prodProbe = await collectProdProbe(options.prodOptions);

  const score = computeEngineeringScore({
    budgets,
    qualityGates,
    bundle,
    staticAudit,
    prodProbe,
  });
  const topBottlenecks = extractEngineeringBottlenecks({
    budgets,
    qualityGates,
    bundle,
    staticAudit,
    prodProbe,
  });
  const domainMatrix = buildDomainHealthMatrix({
    budgets,
    qualityGates,
    bundle,
    staticAudit,
    prodProbe,
    bottlenecks: topBottlenecks,
  });

  const history = loadEngineeringHistory(repoRoot);
  const deltaFromPrevious = computeDeltaFromPrevious(
    { score, bundle, staticAudit, qualityGates, topBottlenecks },
    history,
  );

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    git: readGitMetadata(repoRoot),
    budgets,
    score,
    qualityGates,
    bundle,
    staticAudit,
    prodProbe,
    domainMatrix,
    topBottlenecks,
    deltaFromPrevious,
  };
}
