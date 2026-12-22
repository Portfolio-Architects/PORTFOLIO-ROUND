import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeRatchetedBudgets,
  DEFAULT_ENGINEERING_BUDGETS,
  detectBudgetLoosening,
  resolveRepoRoot,
  saveEngineeringBudgets,
} from '../../../scripts/app-rsi/budgets.js';
import {
  formatCiStepSummary,
  hasBoolFlag,
  isValidEngineeringReport,
  parseArgMap,
  redactFatalCliMessage,
  runCycleCommand,
  runFeedbackCommand,
  runProposeCommand,
  runRatchetCommand,
  runReportCommand,
  runVerifyCommand,
} from '../../../scripts/app-rsi/cli.js';
import { appendSummaryFile } from '../../../scripts/app-rsi/cycle.js';
import {
  bytesToKb,
  collectBundleAudit,
  detectWorkerNodeBuiltinLeaks,
} from '../../../scripts/app-rsi/collectors/bundle-audit.js';
import {
  collectProdProbe,
  evaluateProdMarketDataHealth,
} from '../../../scripts/app-rsi/collectors/prod-probe.js';
import {
  collectQualityGates,
  extractAstroHintFiles,
  parseAstroCheckSummary,
  parseEslintSummary,
  parsePlaywrightSummary,
  parseVitestSummary,
  stripAnsi,
  type CommandRunner,
} from '../../../scripts/app-rsi/collectors/quality-gates.js';
import {
  collectStaticAudit,
  extractOpeningTags,
  extractRealComments,
  extractSetHtmlAttributes,
  extractTsStringLiterals,
  isSafeAstroSetHtmlExpr,
  stripJsCommentsAndStrings,
} from '../../../scripts/app-rsi/collectors/static-audit.js';
import { skipJsStringOrComment, splitAstroFile } from '../../../scripts/app-rsi/collectors/astro-lexer.js';
import {
  blankRangesPreservingNewlines,
  stripTsxComments,
} from '../../../scripts/app-rsi/collectors/source-lexer.js';
import {
  computeDeltaFromPrevious,
  computeEngineeringScore,
  createHistoryEntry,
  evaluateAppEngineering,
  extractEngineeringBottlenecks,
  formatEngineeringReportMarkdown,
  loadEngineeringHistory,
  resolveReportCoreLocalScore,
} from '../../../scripts/app-rsi/evaluator.js';
import { runAppHardGates } from '../../../scripts/app-rsi/hard-gates.js';
import {
  buildAppProposalPrompts,
  DeterministicAppProposer,
  GeminiWithWorkersAiAppProposer,
} from '../../../scripts/app-rsi/proposer.js';
import { escapeMdCell } from '../../../scripts/app-rsi/reporter.js';
import {
  appendAppCycleHistory,
  createEmptyAppTaste,
  formatAppTasteForPrompt,
  loadAppRsiTaste,
  recordAppFeedback,
  saveAppRsiTaste,
} from '../../../scripts/app-rsi/taste.js';
import type {
  EngineeringBudgets,
  EngineeringHistoryEntry,
  EngineeringReport,
} from '../../../scripts/app-rsi/types.js';

function createPassingCommandRunner(): CommandRunner {
  return (command, args) => {
    const joined = `${command} ${args.join(' ')}`;
    if (joined.includes('lint')) {
      return { exitCode: 0, stdout: '', stderr: '', durationMs: 420 };
    }
    if (joined.includes('typecheck') && joined.includes('apps/web')) {
      return {
        exitCode: 0,
        stdout: 'Result (162 files):\n- 0 errors\n- 0 warnings\n- 2 hints\n',
        stderr: '',
        durationMs: 1200,
      };
    }
    if (joined.includes('typecheck')) {
      return { exitCode: 0, stdout: '', stderr: '', durationMs: 300 };
    }
    if (joined.includes('build')) {
      return { exitCode: 0, stdout: 'Built successfully', stderr: '', durationMs: 900 };
    }
    if (joined.includes('test:e2e')) {
      return {
        exitCode: 0,
        stdout: '  12 passed (15.2s)\n',
        stderr: '',
        durationMs: 2500,
      };
    }
    if (joined.includes('test')) {
      return {
        exitCode: 0,
        stdout: ' Test Files  4 passed (4)\n      Tests  25 passed (25)\n',
        stderr: '',
        durationMs: 650,
      };
    }
    return { exitCode: 0, stdout: '', stderr: '', durationMs: 100 };
  };
}

function createSyntheticCleanRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-rsi-clean-'));
  const write = (rel: string, content: string) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf-8');
  };

  write(
    'apps/web/src/pages/index.astro',
    `---\nimport BaseLayout from '../layouts/BaseLayout.astro';\n---\n<BaseLayout description="홈 설명" texts={texts}><main><h1>홈</h1><button type="button" onClick={() => 2 > 1}>열기</button></main></BaseLayout>\n`,
  );
  write(
    'apps/web/src/pages/about.astro',
    `---\nimport BaseLayout from '../layouts/BaseLayout.astro';\n---\n<BaseLayout title="안내" description="안내 설명" canonicalPath="/about" texts={texts}><main><h1>안내</h1></main></BaseLayout>\n`,
  );
  write(
    'apps/web/src/pages/sitemap.xml.ts',
    `const entries = [{ loc: \`\${siteOrigin}/\` }, { loc: \`\${siteOrigin}/about\` }];\n`,
  );
  write(
    'apps/web/src/pages/api/sample.ts',
    `import { isSameOriginMutation } from '../../lib/editor-auth.js';\nimport { setNoStoreHeaders } from '../../lib/db.js';\nexport const POST = async ({ request, url, locals }) => { const headers = new Headers(); setNoStoreHeaders(headers); if (!isSameOriginMutation(request, url, locals)) return new Response('', { status: 403 }); schema.safeParse({}); return new Response('ok'); };\n`,
  );
  write(
    'apps/web/public/_headers',
    [
      '/*',
      '  X-Content-Type-Options: nosniff',
      '  Referrer-Policy: strict-origin-when-cross-origin',
      '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
      '  X-Frame-Options: SAMEORIGIN',
      '',
    ].join('\n'),
  );
  write('apps/web/migrations/0001_initial.sql', 'CREATE TABLE t1 (id TEXT);\n');
  write('apps/web/migrations/0002_second.sql', 'CREATE TABLE t2 (id TEXT);\n');
  write('apps/web/dist/_astro/main.js', 'export const a = 1;'.repeat(400));
  write('apps/web/dist/_astro/style.css', 'body{color:#141413;}'.repeat(120));
  write('apps/web/dist/_worker.js/index.mjs', 'export default { fetch() {} };'.repeat(400));
  write(
    'editorial/investor-life-reports/latest-diagnosis.json',
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      fitness: { totalScore: 97.5 },
      topBottlenecks: [],
      metrics: { invariantErrorCount: 0 },
    }),
  );
  write(
    'editorial/investor-life-taste.json',
    JSON.stringify({
      version: 1,
      updatedAt: '2026-12-10',
      promotionThreshold: 2,
      confirmedDesignRules: [],
      activeHypotheses: [],
      rejectedExperiments: [],
      cycleHistory: [],
    }),
  );
  write(
    'editorial/taste-profile.json',
    JSON.stringify({
      version: 1,
      updatedAt: '2026-12-10',
      promotionThreshold: 2,
      confirmedRules: [],
      activeHypotheses: [],
      choiceLog: [],
    }),
  );
  saveEngineeringBudgets(DEFAULT_ENGINEERING_BUDGETS, path.join(dir, 'editorial/app-engineering-budgets.json'));
  saveAppRsiTaste(createEmptyAppTaste('2026-12-10'), path.join(dir, 'editorial/app-rsi-taste.json'));
  return dir;
}

describe('앱 전체 엔지니어링 리포트 및 앱 단위 RSI 통합 파이프라인', () => {
  it('품질 게이트 파서가 ANSI 색상·ESLint·Astro check·Vitest·Playwright 출력과 엣지 케이스를 정확히 파싱한다', () => {
    const esc = String.fromCharCode(27);
    expect(stripAnsi(`${esc}[32mPASS${esc}[0m`)).toBe('PASS');

    expect(parseEslintSummary('✖ 5 problems (2 errors, 3 warnings)', 1)).toEqual({
      errorCount: 2,
      warningCount: 3,
    });
    expect(parseEslintSummary('', 0)).toEqual({ errorCount: 0, warningCount: 0 });
    expect(parseEslintSummary('unexpected crash', 1)).toEqual({ errorCount: 1, warningCount: 0 });

    expect(
      parseAstroCheckSummary('Result (162 files):\n- 0 errors\n- 1 warning\n- 6 hints\n'),
    ).toEqual({ errors: 0, warnings: 1, hints: 6 });

    expect(
      parseVitestSummary(
        `${esc}[32m Test Files  37 passed (37)${esc}[0m\n      Tests  1 failed | 175 passed | 2 skipped (178)\n`,
      ),
    ).toEqual({
      testFilesPassed: 37,
      testFilesFailed: 0,
      testsPassed: 175,
      testsFailed: 1,
      testsSkipped: 2,
    });
    expect(parseVitestSummary('')).toEqual({
      testFilesPassed: 0,
      testFilesFailed: 0,
      testsPassed: 0,
      testsFailed: 0,
      testsSkipped: 0,
    });

    expect(parsePlaywrightSummary('  1 failed\n  18 passed (21.4s)\n  2 skipped\n')).toEqual({
      testsPassed: 18,
      testsFailed: 1,
      testsSkipped: 2,
    });

    const callOrder: string[] = [];
    const baseRunner = createPassingCommandRunner();
    const gates = collectQualityGates({
      runner: (cmd, args, cwd, timeoutMs) => {
        callOrder.push(`${cmd} ${args.join(' ')}`);
        return baseRunner(cmd, args, cwd, timeoutMs);
      },
      runE2e: true,
    });
    expect(gates.lint.status).toBe('passed');
    expect(gates.typecheck.status).toBe('passed');
    expect(gates.typecheck.astroHints).toBe(2);
    expect(gates.build.status).toBe('passed');
    expect(gates.unitTests.status).toBe('passed');
    expect(gates.unitTests.totalTestsPassed).toBe(75);
    expect(gates.e2e.status).toBe('passed');
    expect(gates.e2e.testsPassed).toBe(12);
    // Fresh CI checkouts have no packages/shared/dist yet, so shared build must precede downstream typechecks
    const sharedBuildIdx = callOrder.findIndex((c) => c.includes('build --workspace=packages/shared'));
    const pipelineTypecheckIdx = callOrder.findIndex((c) => c.includes('typecheck --workspace=packages/pipeline'));
    const webTypecheckIdx = callOrder.findIndex((c) => c.includes('typecheck --workspace=apps/web'));
    const appRsiTypecheckIdx = callOrder.findIndex((c) => c.includes('typecheck:app-rsi'));
    const pipelineRsiTypecheckIdx = callOrder.findIndex((c) => c.includes('typecheck:pipeline-rsi'));
    expect(sharedBuildIdx).toBeGreaterThanOrEqual(0);
    expect(sharedBuildIdx).toBeLessThan(pipelineTypecheckIdx);
    expect(sharedBuildIdx).toBeLessThan(webTypecheckIdx);
    expect(sharedBuildIdx).toBeLessThan(appRsiTypecheckIdx);
    expect(sharedBuildIdx).toBeLessThan(pipelineRsiTypecheckIdx);
  });

  it('번들 감사가 실제 gzip 크기를 계측하고 dist 부재와 예산 초과를 정확히 탐지한다', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-rsi-bundle-'));
    try {
      const missing = collectBundleAudit(DEFAULT_ENGINEERING_BUDGETS, {
        repoRoot: tmpDir,
        distDir: path.join(tmpDir, 'does-not-exist'),
      });
      expect(missing.available).toBe(false);
      expect(missing.budgetBreaches.length).toBeGreaterThan(0);

      const distDir = path.join(tmpDir, 'apps', 'web', 'dist');
      fs.mkdirSync(path.join(distDir, '_astro'), { recursive: true });
      fs.mkdirSync(path.join(distDir, '_worker.js', 'chunks'), { recursive: true });
      // Generate high-entropy incompressible content so gzip exceeds tight budget
      const noisyChunk = Array.from({ length: 40_000 }, (_, i) =>
        ((i * 2654435761) >>> 0).toString(36),
      ).join('');
      fs.writeFileSync(path.join(distDir, '_astro', 'InvestorLifeSim.abc.js'), noisyChunk, 'utf-8');
      fs.writeFileSync(path.join(distDir, '_astro', 'main.css'), 'body{margin:0}', 'utf-8');
      fs.writeFileSync(
        path.join(distDir, '_astro', 'event-copy.deadbeef.json'),
        JSON.stringify(['외부화 텍스트 데이터']),
        'utf-8',
      );
      fs.writeFileSync(path.join(distDir, '_worker.js', 'chunks', 'srv.mjs'), noisyChunk, 'utf-8');

      const tightBudgets: EngineeringBudgets = {
        ...structuredClone(DEFAULT_ENGINEERING_BUDGETS),
        bundle: {
          maxTotalClientJsGzipKb: 50,
          maxSingleClientChunkGzipKb: 40,
          maxTotalClientCssGzipKb: 10,
          maxWorkerBundleGzipKb: 50,
        },
      };
      const audit = collectBundleAudit(tightBudgets, { repoRoot: tmpDir, distDir });
      expect(audit.available).toBe(true);
      expect(audit.clientJsCount).toBe(1);
      expect(audit.clientDataJsonCount).toBe(1);
      expect(audit.totalClientDataJsonRawBytes).toBeGreaterThan(0);
      expect(audit.totalClientDataJsonGzipBytes).toBeGreaterThan(0);
      expect(audit.topClientDataJsonAssets?.[0]?.path).toBe('_astro/event-copy.deadbeef.json');
      expect(audit.workerChunkCount).toBe(1);
      expect(audit.largestClientChunk?.path).toBe('_astro/InvestorLifeSim.abc.js');
      expect(audit.totalClientJsGzipBytes).toBeGreaterThan(40 * 1024);
      expect(audit.budgetBreaches.some((b) => b.includes('InvestorLifeSim'))).toBe(true);
      expect(audit.budgetBreaches.some((b) => b.includes('Worker server bundle'))).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('정적 감사가 실제 저장소 불변식을 확인하고 오염된 임시 저장소의 보안·접근성·디자인·억제 주석 결함을 모두 적발한다', () => {
    // 1. Real repo invariants
    const realAudit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, {
      repoRoot: resolveRepoRoot(),
    });
    expect(realAudit.routeInventory.unguardedMutationApis).toEqual([]);
    expect(realAudit.routeInventory.missingNoStoreMutationApis).toEqual([]);
    expect(realAudit.migrations.monotonic).toBe(true);
    expect(realAudit.editorialSchemasValid).toBe(true);
    expect(realAudit.codeHygiene.focusedTestCount).toBe(0);
    expect(realAudit.codeHygiene.skippedTestCount).toBe(0);
    expect(realAudit.codeHygiene.rawSetHtmlCount).toBe(0);
    expect(realAudit.a11yAndDesign.rawMarkdownInGuides).toEqual([]);
    expect(realAudit.a11yAndDesign.guideWritingViolations).toEqual([]);
    expect(realAudit.a11yAndDesign.glassmorphismViolations).toEqual([]);
    expect(realAudit.a11yAndDesign.aiSlopCallouts).toEqual([]);
    expect(realAudit.securityHeaders.missingRecommendedHeaders).toEqual([]);
    expect(realAudit.codeHygiene.sourceFileCount).toBeGreaterThan(100);
    expect(realAudit.codeHygiene.oversizedFiles.length).toBeLessThanOrEqual(
      DEFAULT_ENGINEERING_BUDGETS.codeQuality.maxOversizedFiles,
    );
    expect(
      realAudit.routeInventory.publicPages.find((p) => p.route === '/companies/[market]/[ticker]')
        ?.hasNoindex,
    ).toBe(true);

    // Tag extractor handles JSX arrow functions without early termination
    const tags = extractOpeningTags(
      '<button onClick={() => a > b} type="button">OK</button><button onClick={() => a > b}>BAD</button>',
      'button',
    );
    expect(tags).toHaveLength(2);
    expect(tags[0]?.tag).toContain('type="button"');
    expect(tags[1]?.tag).not.toContain('type=');

    // 2. Poisoned synthetic repo
    const badDir = createSyntheticCleanRepo();
    try {
      const write = (rel: string, content: string) => {
        const full = path.join(badDir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, 'utf-8');
      };

      write(
        'apps/web/src/pages/api/unsafe-write.ts',
        `export const POST = async () => new Response('unsafe');\n`,
      );
      write(
        'apps/web/src/components/BadCard.tsx',
        [
          'export function BadCard() {',
          '  console.log("debug");',
          `  // ${'@ts-' + 'ignore'}`,
          '  return (',
          '    <div className="border-l-[3px] rounded bg-stone-100 backdrop-blur-md">',
          '      <img src="/x.png" />',
          '      <button onClick={() => 1 > 0}>클릭</button>',
          '      <a href="https://example.com" target="_blank">외부</a>',
          '      <span className="font-mono">한글모노</span>',
          '      <div dangerouslySetInnerHTML={{ __html: untrustedUserInput }} />',
          '    </div>',
          '  );',
          '}',
        ].join('\n'),
      );
      write(
        'apps/web/src/data/tools/us-stock-tax-guide.ts',
        'export const GUIDE = "닫히지 않은 **원시 강조 기호와 공식이 깨졌다 문구";\n',
      );
      write('apps/web/migrations/0002_duplicate.sql', 'SELECT 1;\n');
      write(
        'apps/web/tests/bad.test.ts',
        `import { it } from 'vitest';\nit.skip('weakened', () => {});\ntest.only('focused', () => {});\n`,
      );
      write('apps/web/public/_headers', '/sw.js\n  Cache-Control: no-cache\n');
      write('editorial/app-rsi-taste.json', '{ "broken": true }');
      write(
        'apps/web/src/lib/oversized-dummy.ts',
        Array.from({ length: 820 }, (_, i) => `export const line${i} = ${i};`).join('\n'),
      );

      const badAudit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: badDir });
      expect(badAudit.routeInventory.unguardedMutationApis).toContain('/api/unsafe-write');
      expect(badAudit.routeInventory.missingNoStoreMutationApis).toContain('/api/unsafe-write');
      expect(badAudit.securityHeaders.missingRecommendedHeaders).toHaveLength(4);
      expect(badAudit.a11yAndDesign.imagesMissingAlt.length).toBeGreaterThanOrEqual(1);
      expect(badAudit.a11yAndDesign.buttonsMissingType.length).toBeGreaterThanOrEqual(1);
      expect(badAudit.a11yAndDesign.unsafeBlankTargets.length).toBeGreaterThanOrEqual(1);
      expect(badAudit.a11yAndDesign.aiSlopCallouts.length).toBeGreaterThanOrEqual(1);
      expect(badAudit.a11yAndDesign.glassmorphismViolations.length).toBeGreaterThanOrEqual(1);
      expect(badAudit.a11yAndDesign.monoHangulViolations.length).toBeGreaterThanOrEqual(1);
      expect(badAudit.a11yAndDesign.rawMarkdownInGuides.length).toBeGreaterThanOrEqual(1);
      expect(badAudit.a11yAndDesign.guideWritingViolations.length).toBeGreaterThanOrEqual(1);
      expect(badAudit.codeHygiene.tsIgnoreCount).toBe(1);
      expect(badAudit.codeHygiene.consoleLogInSrcCount).toBe(1);
      expect(badAudit.codeHygiene.rawSetHtmlCount).toBe(1);
      expect(badAudit.codeHygiene.skippedTestCount).toBe(1);
      expect(badAudit.codeHygiene.focusedTestCount).toBe(1);
      expect(badAudit.codeHygiene.oversizedFiles.some((f) => f.filePath.endsWith('oversized-dummy.ts'))).toBe(true);
      expect(badAudit.migrations.monotonic).toBe(false);
      expect(badAudit.editorialSchemasValid).toBe(false);
    } finally {
      fs.rmSync(badDir, { recursive: true, force: true });
    }
  }, 20_000);

  it('실서버 라이브 프로브가 오프라인·정상 응답·장애/인증 우회 응답을 정확히 분류한다', async () => {
    const offline = await collectProdProbe({ offline: true, baseUrl: 'https://roundfolio.net' });
    expect(offline.mode).toBe('offline');
    expect(offline.routeChecks).toEqual([]);

    const healthyFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const u = new URL(url);
      if (u.pathname === '/admin' || u.pathname === '/api/admin/texts' || u.pathname === '/companies/global/openai') {
        return new Response('Not Found', { status: 404 });
      }
      if (
        u.pathname === '/api/ingest/drafts' ||
        u.pathname === '/api/ingest/state' ||
        u.pathname === '/api/investor-life/telemetry'
      ) {
        return new Response('Unauthorized', {
          status: 401,
          headers: { 'Cache-Control': 'no-store' },
        });
      }
      if (u.pathname === '/robots.txt') {
        return new Response('User-agent: *\nDisallow: /api/\nSitemap: https://roundfolio.net/sitemap.xml\n', { status: 200 });
      }
      if (u.pathname === '/sitemap.xml') {
        return new Response(
          '<?xml version="1.0"?><urlset><url><loc>https://roundfolio.net/</loc></url><url><loc>https://roundfolio.net/tools</loc></url></urlset>',
          { status: 200 },
        );
      }
      if (u.pathname === '/rss.xml') {
        return new Response('<rss version="2.0"><channel></channel></rss>', { status: 200 });
      }
      if (u.pathname.startsWith('/api/tools/ranking')) {
        return new Response(JSON.stringify({ strategies: [] }), { status: 200 });
      }
      if (u.pathname.startsWith('/api/')) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      const html = `<!doctype html><html lang="ko"><head><title>라운드</title><meta name="description" content="설명" /><link rel="canonical" href="https://roundfolio.net${u.pathname}" /><meta property="og:title" content="라운드" /><script type="application/ld+json">{"@type":"WebApplication"}</script></head><body><div data-testid="signature-donut"></div></body></html>`;
      return new Response(html, {
        status: 200,
        headers: {
          'cache-control': 'public, max-age=0, s-maxage=300',
          'cf-cache-status': 'HIT',
          'strict-transport-security': 'max-age=31536000',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'strict-origin-when-cross-origin',
          'permissions-policy': 'camera=()',
          'x-frame-options': 'SAMEORIGIN',
        },
      });
    };

    const healthy = await collectProdProbe({
      baseUrl: 'https://roundfolio.net',
      fetchFn: healthyFetch,
    });
    expect(healthy.mode).toBe('live');
    expect(healthy.availabilityPct).toBe(100);
    expect(healthy.sitemapUrlCount).toBe(2);
    expect(healthy.securityHeadersMissing).toEqual([]);
    expect(healthy.issues).toEqual([]);

    const brokenFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/rss.xml')) throw new TypeError('network down');
      if (url.endsWith('/api/ingest/state')) return new Response('leaked', { status: 200 });
      return new Response('<html><body>no seo</body></html>', { status: 500 });
    };
    const degraded = await collectProdProbe({
      baseUrl: 'https://roundfolio.net',
      fetchFn: brokenFetch,
    });
    expect(degraded.mode).toBe('live');
    expect(degraded.availabilityPct).toBeLessThan(20);
    expect(degraded.issues.some((i) => i.includes('/api/ingest/state'))).toBe(true);
    expect(degraded.issues.some((i) => i.includes('network down'))).toBe(true);
  });

  it('앱 단위 취향 승격, 예산 단조 강화(--ratchet), Anti-Goodhart 게이트가 정확히 작동한다', async () => {
    const dir = createSyntheticCleanRepo();
    try {
      const tastePath = path.join(dir, 'editorial/app-rsi-taste.json');

      // 1st accept -> hypothesis
      const f1 = runFeedbackCommand({
        decision: 'accept',
        domain: 'tools',
        axis: 'input_ux',
        note: '숫자 입력칸 백스페이스 시 즉시 0으로 되돌리지 않는다',
        tastePath,
        today: '2026-12-10',
      });
      expect(f1.action).toBe('hypothesis_recorded');
      expect(f1.updatedTaste.activeHypotheses).toHaveLength(1);

      // 2nd accept -> auto-promoted to confirmedEngineeringRules
      const f2 = runFeedbackCommand({
        decision: 'accept',
        domain: 'tools',
        axis: 'input_ux',
        note: '숫자 입력칸 백스페이스 시 즉시 0으로 되돌리지 않는다',
        tastePath,
        today: '2026-12-11',
      });
      expect(f2.action).toBe('promoted');
      expect(f2.updatedTaste.activeHypotheses).toHaveLength(0);
      expect(f2.updatedTaste.confirmedEngineeringRules).toHaveLength(1);

      // Reject drops matching hypothesis on same domain+axis only
      runFeedbackCommand({
        decision: 'accept',
        domain: 'home',
        axis: 'bubble_layout',
        note: '임시 버블 가설',
        tastePath,
        today: '2026-12-11',
      });
      const rej = runFeedbackCommand({
        decision: 'reject',
        domain: 'home',
        axis: 'bubble_layout',
        note: '버블 애니메이션 과다로 반려',
        tastePath,
        today: '2026-12-11',
      });
      expect(rej.action).toBe('rejected_recorded');
      expect(rej.updatedTaste.activeHypotheses).toHaveLength(0);
      expect(rej.updatedTaste.rejectedExperiments).toHaveLength(1);

      const promptText = formatAppTasteForPrompt(loadAppRsiTaste(tastePath));
      expect(promptText).toContain('숫자 입력칸 백스페이스');
      expect(promptText).toContain('버블 애니메이션 과다로 반려');

      // Cycle history delta calculation
      const withCycle = appendAppCycleHistory(loadAppRsiTaste(tastePath), {
        timestamp: '2026-12-11T00:00:00.000Z',
        mode: 'verify',
        domain: 'infra_security',
        beforeScore: 88.5,
        afterScore: 94.25,
        accepted: true,
        summary: '보안 헤더 추가',
      });
      expect(withCycle.cycleHistory[0]?.delta).toBe(5.75);

      // Anti-Goodhart budget loosening check
      const loosened: EngineeringBudgets = structuredClone(DEFAULT_ENGINEERING_BUDGETS);
      loosened.bundle.maxSingleClientChunkGzipKb = 300;
      loosened.rsi.minEngineeringScore = 60;
      const loosenErrors = detectBudgetLoosening(DEFAULT_ENGINEERING_BUDGETS, loosened);
      expect(loosenErrors).toHaveLength(2);

      // Evaluate clean synthetic repo -> run report, ratchet, verify with anti-Goodhart block
      const repRes = await runReportCommand({
        repoRoot: dir,
        offline: true,
        qualityOptions: { runner: createPassingCommandRunner() },
        summaryFile: path.join(dir, 'summary.md'),
      });
      expect(repRes.report.score.totalScore).toBeGreaterThanOrEqual(95);
      expect(fs.existsSync(repRes.paths!.mdPath)).toBe(true);
      expect(fs.existsSync(repRes.paths!.backlogPath!)).toBe(true);
      expect(loadEngineeringHistory(dir)).toHaveLength(1);

      // Markdown headings must obey AGENTS.md (zero decorative — : · in # headings)
      const md = formatEngineeringReportMarkdown(repRes.report, loadEngineeringHistory(dir));
      const headings = md.split(/\r?\n/).filter((l) => /^#{1,3}\s+/.test(l));
      expect(headings.length).toBeGreaterThan(5);
      for (const h of headings) {
        expect(h).not.toMatch(/[—:·'‘’]/);
      }

      // Ratchet strictly tightens budgets without loosening anything
      const ratchetPreview = computeRatchetedBudgets(
        DEFAULT_ENGINEERING_BUDGETS,
        repRes.report,
        '2026-12-11',
      );
      expect(ratchetPreview.changed).toBe(true);
      expect(
        detectBudgetLoosening(DEFAULT_ENGINEERING_BUDGETS, ratchetPreview.nextBudgets),
      ).toEqual([]);

      const ratchetApplied = runRatchetCommand({
        repoRoot: dir,
        apply: true,
        today: '2026-12-11',
      });
      expect(ratchetApplied.applied).toBe(true);
      expect(loadAppRsiTaste(tastePath).cycleHistory.some((c) => c.mode === 'ratchet')).toBe(true);

      // Anti-Goodhart hard gate blocks a candidate report with loosened budgets & fewer passing tests
      const baselineReport = repRes.report;
      const gamedReport: EngineeringReport = structuredClone(baselineReport);
      gamedReport.budgets.codeQuality.maxSuppressionCount =
        baselineReport.budgets.codeQuality.maxSuppressionCount + 5;
      gamedReport.qualityGates.unitTests.totalTestsPassed =
        baselineReport.qualityGates.unitTests.totalTestsPassed - 3;

      const blockedGates = await runAppHardGates({
        report: gamedReport,
        baselineReport,
      });
      expect(blockedGates.passed).toBe(false);
      const agGate = blockedGates.gates.find((g) => g.name === 'anti_goodhart');
      expect(agGate?.passed).toBe(false);
      expect(agGate?.details.some((d) => d.includes('Budget loosened'))).toBe(true);
      expect(agGate?.details.some((d) => d.includes('Passing unit test count decreased'))).toBe(
        true,
      );

      // Verify command passes on clean state and records cycle when --record-cycle is set
      const verifyRes = await runVerifyCommand({
        repoRoot: dir,
        offline: true,
        qualityOptions: { runner: createPassingCommandRunner() },
        recordCycle: true,
        cycleDomain: 'infra_security',
        cycleSummary: '클린 기준선 검증 통과',
        writeReportOnPass: true,
      });
      expect(verifyRes.passed).toBe(true);
      expect(verifyRes.cycleRecorded).toBe(true);
      const updatedTasteAfterVerify = loadAppRsiTaste(
        path.join(dir, 'editorial/app-rsi-taste.json'),
      );
      expect(updatedTasteAfterVerify.cycleHistory).toHaveLength(2);
      expect(verifyRes.report.staticAudit.subDomainRsi.appRsi.cycleCount).toBe(2);
      const updatedVerifyMd = fs.readFileSync(
        path.join(dir, 'editorial/engineering-reports/latest-report.md'),
        'utf-8',
      );
      expect(updatedVerifyMd).toContain('누적 2사이클');
      expect(loadEngineeringHistory(dir)).toHaveLength(2);
      expect(formatCiStepSummary(verifyRes.report, verifyRes.gates)).toContain('하드 게이트:** PASS');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('제안기(Proposer)가 오프라인 결정적 제안과 Gemini 429 -> Cloudflare Workers AI 폴백 및 Thinking 응답을 정확히 처리한다', async () => {
    const dir = createSyntheticCleanRepo();
    try {
      const report = await evaluateAppEngineering({
        repoRoot: dir,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });
      const taste = loadAppRsiTaste(path.join(dir, 'editorial/app-rsi-taste.json'));

      const prompts = buildAppProposalPrompts({ report, taste, repoRoot: dir });
      expect(prompts.systemPrompt).toContain('Goodhart');
      expect(prompts.userPrompt).toContain('"cycleGoal"');

      // Deterministic offline proposer via CLI runProposeCommand
      const detRes = await runProposeCommand({
        repoRoot: dir,
        offline: true,
        fresh: true,
        proposer: new DeterministicAppProposer(),
        qualityOptions: { runner: createPassingCommandRunner() },
      });
      expect(detRes.result.provider).toBe('deterministic');
      expect(detRes.result.proposal.steps.length).toBeGreaterThanOrEqual(1);
      expect(fs.existsSync(detRes.paths!.mdPath)).toBe(true);

      // Gemini 429 -> Cloudflare Workers AI fallback
      const validProposal = {
        cycleGoal: '전역 보안 헤더 설정으로 인프라 보안 축 개선',
        targetDomain: 'infra_security',
        targetAxes: ['security_infra'],
        bottleneckIds: ['sec_missing_global_headers'],
        rationale: 'Cloudflare Pages 전역 보안 헤더 4종을 추가해 브라우저 보안 기준을 충족한다.',
        expectedMetricDeltas: ['보안 헤더 0/4 -> 4/4'],
        steps: [
          {
            step: 1,
            action: 'apps/web/public/_headers에 전역 보안 헤더 섹션을 추가한다.',
            targetFiles: ['apps/web/public/_headers'],
            verification: 'npm run rsi:app -- --verify --offline',
          },
        ],
        rollbackPlan: 'git checkout -- apps/web/public/_headers',
        antiRegressionChecks: ['npm run lint && npm test 통과'],
      };

      const calledUrls: string[] = [];
      const fallbackProposer = new GeminiWithWorkersAiAppProposer({
        geminiApiKey: 'fake-gemini',
        cloudflareAccountId: 'fake-acc',
        cloudflareWorkersAiToken: 'fake-token',
        allowDeterministicFallback: false,
        fetchFn: async (input) => {
          const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
          calledUrls.push(url);
          if (url.includes('generativelanguage.googleapis.com')) {
            return new Response('quota exceeded', { status: 429 });
          }
          return new Response(
            JSON.stringify({ result: { response: JSON.stringify(validProposal) } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        },
      });
      const fbRes = await fallbackProposer.propose({ report, taste, repoRoot: dir });
      expect(fbRes.provider).toBe('workers_ai');
      expect(fbRes.fallbackUsed).toBe(true);
      expect(calledUrls).toHaveLength(2);

      // Gemini 2.5 thinking part extraction
      const thinkProposer = new GeminiWithWorkersAiAppProposer({
        geminiApiKey: 'fake-gemini',
        allowDeterministicFallback: false,
        fetchFn: async () =>
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      { thought: true, text: 'reasoning {broken json' },
                      { text: JSON.stringify(validProposal) },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      });
      const thinkRes = await thinkProposer.propose({ report, taste, repoRoot: dir });
      expect(thinkRes.provider).toBe('gemini');
      expect(thinkRes.proposal.targetDomain).toBe('infra_security');

      // Double failure (Gemini 429 + Workers AI 503) falls back cleanly to DeterministicAppProposer
      const doubleFailProposer = new GeminiWithWorkersAiAppProposer({
        geminiApiKey: 'fake-gemini',
        cloudflareAccountId: 'fake-acc',
        cloudflareWorkersAiToken: 'fake-token',
        allowDeterministicFallback: true,
        fetchFn: async () => new Response('service unavailable', { status: 503 }),
      });
      const doubleFallback = await doubleFailProposer.propose({ report, taste, repoRoot: dir });
      expect(doubleFallback.provider).toBe('deterministic');
      expect(doubleFallback.fallbackUsed).toBe(true);

      // DeterministicAppProposer truncates overly long titles/metrics cleanly to obey Zod max(200)
      const longReport: EngineeringReport = structuredClone(report);
      longReport.topBottlenecks = [
        {
          rank: 1,
          id: 'perf_very_long_chunk',
          domain: 'investor_life',
          axis: 'performance_bundle',
          severity: 'high',
          impactScore: 85,
          title: '매우 긴 제목 '.repeat(25),
          metric: `Largest client chunk _astro/${'VeryLongBundleChunkName'.repeat(12)}.js exceeds budget 160 KB`,
          evidence: 'long evidence',
          recommendedAction: '분할 처리한다.',
          targetFiles: ['apps/web/src/components/investor-life/InvestorLifeSim.tsx'],
        },
      ];
      const longProposal = await new DeterministicAppProposer().propose({
        report: longReport,
        taste,
        repoRoot: dir,
      });
      expect(longProposal.proposal.cycleGoal.length).toBeLessThanOrEqual(200);
      expect(longProposal.proposal.expectedMetricDeltas[0]!.length).toBeLessThanOrEqual(200);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('적대적 엣지 케이스(Playwright 타이틀 오탐, 주석 내 백틱, @ts-nocheck, 이스케이프 백틱 가이드, 필수 게이트 스킵 우회, 손상된 기준선, 교차 모드 델타)를 전부 방어한다', async () => {
    // 1. Playwright parser ignores "failed"/"skipped" inside test names and parses real summary + timed out
    const noisyPwOutput = [
      'Running 2 tests using 1 worker',
      '  ok 1 [desktop-chromium] › e2e/api.spec.ts:10 › handles 2 failed retries and 1 skipped step cleanly (1.2s)',
      '  ok 2 [desktop-chromium] › e2e/api.spec.ts:20 › recovers from 3 failed fetches (0.8s)',
      '',
      '  2 passed (5.4s)',
    ].join('\n');
    expect(parsePlaywrightSummary(noisyPwOutput)).toEqual({
      testsPassed: 2,
      testsFailed: 0,
      testsSkipped: 0,
    });
    expect(
      parsePlaywrightSummary('  1 failed\n  2 timed out\n  10 passed (45.0s)\n  1 skipped\n'),
    ).toEqual({
      testsPassed: 10,
      testsFailed: 3,
      testsSkipped: 1,
    });

    // 2. Astro check parser scopes to final Result block, extracts hint files, and distinguishes tsc failure
    const astroSample = [
      'src/layouts/BaseLayout.astro:514:20 - warning ts(6387): deprecated - 9 errors in comment',
      'src/lib/article-reading-ux.ts:24:25 - warning ts(6387): deprecated',
      'Result (163 files):',
      '- 0 errors',
      '- 0 warnings',
      '- 2 hints',
    ].join('\n');
    expect(parseAstroCheckSummary(astroSample)).toEqual({ errors: 0, warnings: 0, hints: 2 });
    expect(extractAstroHintFiles(astroSample)).toEqual([
      'apps/web/src/layouts/BaseLayout.astro',
      'apps/web/src/lib/article-reading-ux.ts',
    ]);

    const noisyE2eFailGates = collectQualityGates({
      runE2e: true,
      runner: (cmd, args) => {
        const joined = `${cmd} ${args.join(' ')}`;
        if (joined.includes('typecheck') && joined.includes('apps/web')) {
          return {
            exitCode: 2,
            stdout: `${astroSample}\nsrc/lib/foo.ts(10,3): error TS2322: Type mismatch\n`,
            stderr: '',
            durationMs: 100,
          };
        }
        if (joined.includes('test:e2e')) {
          return {
            exitCode: 1,
            stdout: '  x 1 [desktop-chromium] › e2e/public-flow.spec.ts:823 › Expected $15.2B\n  1 failed\n  10 passed (12.0s)\n',
            stderr:
              "(node:999) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.\n(Use `node --trace-warnings ...` to show where the warning was created)\nnpm error Lifecycle script `test:e2e` failed with error:\nnpm error code 1\n",
            durationMs: 100,
          };
        }
        return createPassingCommandRunner()(cmd, args, '');
      },
    });
    expect(noisyE2eFailGates.typecheck.workspaces.find((w) => w.label === 'apps/web')?.summary).toContain(
      'tsc type errors',
    );
    expect(noisyE2eFailGates.e2e.status).toBe('failed');
    expect(noisyE2eFailGates.e2e.errorExcerpt).toContain('Expected $15.2B');
    expect(noisyE2eFailGates.e2e.errorExcerpt).not.toContain('NO_COLOR');

    // 3. Static audit edge cases: nested template literals, comments, BOM, escaped backticks in guides, @ts-nocheck, comment backtick before it.skip
    const nestedTags = extractOpeningTags(
      '<button className={`btn ${a > b ? `x` : "y"}`} type="button">OK</button>',
      'button',
    );
    expect(nestedTags).toHaveLength(1);
    expect(nestedTags[0]?.tag).toContain('type="button"');

    const commentWithBacktick = '// explain `edge case\nit.skip("hidden skip", () => {});\n// close `tick\n';
    expect(stripJsCommentsAndStrings(commentWithBacktick)).toContain('it.skip(');

    const dir = createSyntheticCleanRepo();
    try {
      const write = (rel: string, content: string) => {
        const full = path.join(dir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, 'utf-8');
      };

      // Clean comments should NOT trigger false positives, while inline renderSafeMarkdown is safe
      write(
        'apps/web/src/components/CommentsOnly.tsx',
        [
          'export function CommentsOnly() {',
          '  // <button>commented</button>',
          '  // console.log("not live")',
          '  return (',
          '    <div>',
          '      {/* <img src="/ignored.png" /> */}',
          '      <a href="https://example.com" target="_blank" rel="noopener noreferrer">safe</a>',
          '    </div>',
          '  );',
          '}',
        ].join('\n'),
      );
      write(
        'apps/web/src/pages/inline-md.astro',
        [
          '\uFEFF---',
          'import BaseLayout from "../layouts/BaseLayout.astro";',
          'import { renderSafeMarkdown } from "../lib/markdown.js";',
          'const rawMd = "**정상**";',
          '---',
          '<BaseLayout title="인라인" description="설명" texts={texts}>',
          '  <!-- <button>commented</button> -->',
          '  <div set:html={renderSafeMarkdown(rawMd).html} />',
          '</BaseLayout>',
        ].join('\n'),
      );
      write(
        'apps/web/src/pages/sitemap.xml.ts',
        `const entries = [{ loc: \`\${siteOrigin}/\` }, { loc: \`\${siteOrigin}/about\` }, { loc: \`\${siteOrigin}/inline-md\` }];\n`,
      );
      // Zero-CSS bundle for ratchet zero-byte safety test
      fs.rmSync(path.join(dir, 'apps/web/dist/_astro/style.css'));

      const cleanAudit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      expect(cleanAudit.a11yAndDesign.buttonsMissingType).toEqual([]);
      expect(cleanAudit.a11yAndDesign.imagesMissingAlt).toEqual([]);
      expect(cleanAudit.a11yAndDesign.unsafeBlankTargets).toEqual([]);
      expect(cleanAudit.codeHygiene.consoleLogInSrcCount).toBe(0);
      expect(cleanAudit.codeHygiene.rawSetHtmlCount).toBe(0);
      expect(cleanAudit.routeInventory.missingSeoPages).toEqual([]);

      // Zero-byte CSS must NEVER ratchet budget to 0 and crash Zod validation
      const cleanReport = await evaluateAppEngineering({
        repoRoot: dir,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });
      const zeroCssRatchet = computeRatchetedBudgets(DEFAULT_ENGINEERING_BUDGETS, cleanReport, '2026-12-11');
      expect(zeroCssRatchet.nextBudgets.bundle.maxTotalClientCssGzipKb).toBeGreaterThan(0);
      expect(() =>
        saveEngineeringBudgets(
          zeroCssRatchet.nextBudgets,
          path.join(dir, 'editorial/app-engineering-budgets.json'),
        ),
      ).not.toThrow();

      // Failed report must NOT allow ratcheting
      const failedReport: EngineeringReport = structuredClone(cleanReport);
      failedReport.qualityGates.build.status = 'failed';
      expect(computeRatchetedBudgets(DEFAULT_ENGINEERING_BUDGETS, failedReport).changed).toBe(false);

      // Poisoned checks: @ts-nocheck, comment backtick before it.skip + test.fixme, escaped backtick guide + banned '결국', BaseLayout missing title despite body <span title>
      write('apps/web/src/lib/nocheck.ts', `// ${'@ts-' + 'nocheck'}\nexport const x = 1;\n`);
      write(
        'apps/web/tests/sneaky.test.ts',
        `// note \`unclosed tick\nit.skip('sneaky', () => {});\ntest.fixme('playwright skip', () => {});\n// close \`tick\n`,
      );
      write(
        'apps/web/src/data/tools/us-stock-tax-guide.ts',
        "const G = `코드 \\`snippet\\` 뒤에 닫히지 않은 **원시강조`;\nexport const FAQ = '결국 세금이 나온다';\n",
      );
      write(
        'apps/web/src/pages/no-title.astro',
        `---\nimport BaseLayout from '../layouts/BaseLayout.astro';\n---\n<BaseLayout description="설명" texts={texts}><span title="body tooltip">hi</span></BaseLayout>\n`,
      );
      const sneakyAudit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      expect(sneakyAudit.codeHygiene.tsIgnoreCount).toBe(1);
      expect(sneakyAudit.codeHygiene.skippedTestCount).toBe(2);
      expect(sneakyAudit.a11yAndDesign.rawMarkdownInGuides.length).toBeGreaterThanOrEqual(1);
      expect(sneakyAudit.a11yAndDesign.guideWritingViolations.some((v) => v.includes('결국'))).toBe(
        true,
      );
      expect(
        sneakyAudit.routeInventory.missingSeoPages.some((p) => p.includes('/no-title')),
      ).toBe(true);

      // 4. Hard gate blocks skipped mandatory gates AND live production auth bypass
      const skippedLintReport: EngineeringReport = structuredClone(cleanReport);
      skippedLintReport.qualityGates.lint.status = 'skipped';
      const skipGateRes = await runAppHardGates({ report: skippedLintReport });
      expect(skipGateRes.passed).toBe(false);
      expect(skipGateRes.gates.find((g) => g.name === 'workspace_lint')?.passed).toBe(false);

      const liveAuthBypassReport: EngineeringReport = structuredClone(cleanReport);
      liveAuthBypassReport.prodProbe = {
        ...liveAuthBypassReport.prodProbe,
        mode: 'live',
        baseUrl: 'https://roundfolio.net',
        availabilityPct: 95,
        securityChecks: [
          {
            name: 'Unauthenticated GET /api/ingest/state returns 401',
            path: '/api/ingest/state',
            method: 'GET',
            expectedStatus: 401,
            actualStatus: 200,
            ok: false,
          },
        ],
      };
      const liveGateRes = await runAppHardGates({ report: liveAuthBypassReport });
      expect(liveGateRes.passed).toBe(false);
      expect(liveGateRes.gates.find((g) => g.name === 'live_prod_probe')?.passed).toBe(false);

      // 5. Corrupted partial baseline never crashes verify/propose, and ratchet throws clear schema error
      const latestPath = path.join(dir, 'editorial/engineering-reports/latest-report.json');
      fs.mkdirSync(path.dirname(latestPath), { recursive: true });
      fs.writeFileSync(
        latestPath,
        JSON.stringify({ score: { totalScore: 80 }, budgets: {} }),
        'utf-8',
      );
      const verifyCorrupt = await runVerifyCommand({
        repoRoot: dir,
        offline: true,
        qualityOptions: { runner: createPassingCommandRunner() },
      });
      expect(verifyCorrupt.baselineScore).toBeNull();
      expect(() => runRatchetCommand({ repoRoot: dir })).toThrow(/Invalid engineering report schema/);

      // 6. Cross-mode verify does NOT fabricate fake score delta
      const cleanOfflineDir = createSyntheticCleanRepo();
      try {
        await runReportCommand({
          repoRoot: cleanOfflineDir,
          offline: true,
          qualityOptions: { runner: createPassingCommandRunner() },
        });
        const liveVerify = await runVerifyCommand({
          repoRoot: cleanOfflineDir,
          offline: false,
          qualityOptions: { runner: createPassingCommandRunner() },
          prodOptions: {
            baseUrl: 'https://roundfolio.net',
            fetchFn: async (input) => {
              const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
              const u = new URL(url);
              if (u.pathname === '/admin' || u.pathname === '/api/admin/texts' || u.pathname === '/companies/global/openai') {
                return new Response('Not Found', { status: 404 });
              }
              if (u.pathname.startsWith('/api/ingest/') || u.pathname === '/api/investor-life/telemetry') {
                return new Response('Unauthorized', {
                  status: 401,
                  headers: { 'Cache-Control': 'no-store' },
                });
              }
              if (u.pathname === '/robots.txt') return new Response('Disallow: /api/', { status: 200 });
              if (u.pathname === '/sitemap.xml') return new Response('<urlset><url><loc>https://roundfolio.net/</loc></url></urlset>', { status: 200 });
              if (u.pathname === '/rss.xml') return new Response('<rss></rss>', { status: 200 });
              if (u.pathname.startsWith('/api/tools/ranking')) return new Response(JSON.stringify({ strategies: [] }), { status: 200 });
              if (u.pathname.startsWith('/api/')) return new Response(JSON.stringify({ items: [] }), { status: 200 });
              return new Response(
                `<html lang="ko"><head><title>R</title><meta name="description" content="D"/><link rel="canonical" href="https://roundfolio.net/"/><meta property="og:title" content="R"/><script type="application/ld+json">{}</script></head><body>signature-donut</body></html>`,
                { status: 200 },
              );
            },
          },
        });
        expect(liveVerify.passed).toBe(true);
        expect(liveVerify.baselineMode).toBe('local_offline');
        expect(liveVerify.modeComparable).toBe(false);
        expect(liveVerify.delta).toBeNull();
        expect(liveVerify.report.deltaFromPrevious?.modeComparable).toBe(false);
        expect(liveVerify.report.deltaFromPrevious?.scoreDelta).toBeNull();
      } finally {
        fs.rmSync(cleanOfflineDir, { recursive: true, force: true });
      }

      // 7. Markdown table cell escaping, CLI arg parsing, and --id scoped feedback
      expect(escapeMdCell('line1\nline2 | col2')).toBe('line1 line2 \\| col2');
      const parsedArgs = parseArgMap([
        '--verify',
        '--with-e2e=true',
        '--offline=false',
        '--note',
        '--border-l-[3px] 금지',
      ]);
      expect(hasBoolFlag(parsedArgs.flags, parsedArgs.values, 'with-e2e')).toBe(true);
      expect(hasBoolFlag(parsedArgs.flags, parsedArgs.values, 'offline')).toBe(false);
      expect(parsedArgs.values.get('note')).toBe('--border-l-[3px] 금지');

      const scopedTastePath = path.join(dir, 'editorial/scoped-taste.json');
      saveAppRsiTaste(createEmptyAppTaste('2026-12-10'), scopedTastePath);
      runFeedbackCommand({
        decision: 'accept',
        domain: 'tools',
        axis: 'ux',
        id: 'hyp-a',
        note: '가설 A',
        tastePath: scopedTastePath,
      });
      runFeedbackCommand({
        decision: 'accept',
        domain: 'tools',
        axis: 'ux',
        id: 'hyp-b',
        note: '가설 B',
        tastePath: scopedTastePath,
      });
      expect(loadAppRsiTaste(scopedTastePath).activeHypotheses).toHaveLength(2);
      runFeedbackCommand({
        decision: 'reject',
        domain: 'tools',
        axis: 'ux',
        id: 'hyp-a',
        note: '가설 A만 반려',
        tastePath: scopedTastePath,
      });
      expect(loadAppRsiTaste(scopedTastePath).activeHypotheses.map((h) => h.id)).toEqual(['hyp-b']);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('교차 모드 deltaFromPrevious 스냅샷 일관성과 coreLocalScore 회귀 차단(CI 우회 방지)을 정확히 강제한다', async () => {
    const dir = createSyntheticCleanRepo();
    try {
      const offlineReport = await evaluateAppEngineering({
        repoRoot: dir,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });
      // In local_offline mode, coreLocalScore MUST equal totalScore identically
      expect(offlineReport.score.evaluationMode).toBe('local_offline');
      expect(offlineReport.score.coreLocalScore).toBe(offlineReport.score.totalScore);

      // Build a live_no_e2e report on the exact same repo state -> coreLocalScore stays identical across modes
      const liveReport = await evaluateAppEngineering({
        repoRoot: dir,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: {
          baseUrl: 'https://roundfolio.net',
          fetchFn: async (input) => {
            const url =
              typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
            const u = new URL(url);
            if (u.pathname === '/admin' || u.pathname === '/api/admin/texts' || u.pathname === '/companies/global/openai') {
              return new Response('Not Found', { status: 404 });
            }
            if (u.pathname.startsWith('/api/ingest/') || u.pathname === '/api/investor-life/telemetry') {
              return new Response('Unauthorized', {
                status: 401,
                headers: { 'Cache-Control': 'no-store' },
              });
            }
            if (u.pathname === '/robots.txt') return new Response('Disallow: /api/', { status: 200 });
            if (u.pathname === '/sitemap.xml') {
              return new Response('<urlset><url><loc>https://roundfolio.net/</loc></url></urlset>', { status: 200 });
            }
            if (u.pathname === '/rss.xml') return new Response('<rss></rss>', { status: 200 });
            if (u.pathname.startsWith('/api/tools/ranking')) {
              return new Response(JSON.stringify({ strategies: [] }), { status: 200 });
            }
            if (u.pathname.startsWith('/api/')) {
              return new Response(JSON.stringify({ items: [] }), { status: 200 });
            }
            return new Response(
              '<html lang="ko"><head><title>R</title><meta name="description" content="D"/><link rel="canonical" href="https://roundfolio.net/"/><meta property="og:title" content="R"/><script type="application/ld+json">{}</script></head><body>signature-donut</body></html>',
              { status: 200 },
            );
          },
        },
      });
      expect(liveReport.score.evaluationMode).toBe('live_no_e2e');
      expect(liveReport.score.coreLocalScore).toBe(offlineReport.score.coreLocalScore);

      // 1. Multi-mode history: ALL delta fields must come from ONE consistent snapshot (never mixing commit B metadata with commit A score)
      const history: EngineeringHistoryEntry[] = [
        {
          id: 'eng-commit-a',
          timestamp: '2026-12-01T00:00:00.000Z',
          commitSha: 'aaaa111',
          branch: 'main',
          evaluationMode: 'live_no_e2e',
          totalScore: 85,
          coreLocalScore: 83,
          axisScores: {
            build_static: 20,
            test_verification: 18,
            performance_bundle: 15,
            security_infra: 11,
            seo_a11y_editorial: 13,
            rsi_operations: 8,
          },
          testsPassed: 200,
          testsFailed: 0,
          e2eStatus: 'skipped',
          clientJsGzipKb: 400,
          largestClientChunkGzipKb: 150,
          workerGzipKb: 800,
          totalSuppressions: 2,
          bottleneckCount: 5,
          prodAvailabilityPct: 100,
          prodAvgTtfbMs: 120,
        },
        {
          id: 'eng-commit-b',
          timestamp: '2026-12-09T00:00:00.000Z',
          commitSha: 'bbbb222',
          branch: 'main',
          evaluationMode: 'local_offline',
          totalScore: 90,
          coreLocalScore: 90,
          axisScores: {
            build_static: 20,
            test_verification: 18,
            performance_bundle: 16,
            security_infra: 12,
            seo_a11y_editorial: 14,
            rsi_operations: 8,
          },
          testsPassed: 250,
          testsFailed: 0,
          e2eStatus: 'skipped',
          clientJsGzipKb: 410,
          largestClientChunkGzipKb: 155,
          workerGzipKb: 820,
          totalSuppressions: 0,
          bottleneckCount: 2,
          prodAvailabilityPct: null,
          prodAvgTtfbMs: null,
        },
      ];

      const currentLive: EngineeringReport = structuredClone(liveReport);
      currentLive.score.totalScore = 88;
      currentLive.score.coreLocalScore = 86;
      currentLive.bundle.totalClientJsGzipBytes = 412 * 1024;
      currentLive.bundle.totalWorkerGzipBytes = 815 * 1024;
      currentLive.staticAudit.codeHygiene.totalSuppressions = 1;
      currentLive.topBottlenecks = currentLive.topBottlenecks.slice(0, 3);
      while (currentLive.topBottlenecks.length < 3) {
        currentLive.topBottlenecks.push({
          rank: currentLive.topBottlenecks.length + 1,
          id: `b_${currentLive.topBottlenecks.length}`,
          domain: 'app_wide',
          axis: 'build_static',
          severity: 'low',
          impactScore: 10,
          title: 't',
          metric: 'm',
          evidence: 'e',
          recommendedAction: 'a',
          targetFiles: ['package.json'],
        });
      }
      currentLive.qualityGates.unitTests.totalTestsPassed = 255;

      const sameModeDelta = computeDeltaFromPrevious(currentLive, history);
      expect(sameModeDelta).not.toBeNull();
      // Every single field MUST reference commit A (aaaa111), NOT commit B (bbbb222)
      expect(sameModeDelta!.previousCommitSha).toBe('aaaa111');
      expect(sameModeDelta!.previousTimestamp).toBe('2026-12-01T00:00:00.000Z');
      expect(sameModeDelta!.previousEvaluationMode).toBe('live_no_e2e');
      expect(sameModeDelta!.modeComparable).toBe(true);
      expect(sameModeDelta!.scoreDelta).toBe(3);
      expect(sameModeDelta!.coreLocalScoreDelta).toBe(3);
      expect(sameModeDelta!.clientJsGzipKbDelta).toBe(12);
      expect(sameModeDelta!.workerGzipKbDelta).toBe(15);
      expect(sameModeDelta!.suppressionDelta).toBe(-1);
      expect(sameModeDelta!.bottleneckDelta).toBe(-2);
      expect(sameModeDelta!.testsPassedDelta).toBe(55);

      // When NO same-mode history exists (e.g. 'full'), ALL fields MUST reference latest entry (commit B)
      const currentFull: EngineeringReport = structuredClone(currentLive);
      currentFull.score.evaluationMode = 'full';
      currentFull.score.totalScore = 92;
      currentFull.score.coreLocalScore = 88;
      const fallbackDelta = computeDeltaFromPrevious(currentFull, history);
      expect(fallbackDelta).not.toBeNull();
      expect(fallbackDelta!.previousCommitSha).toBe('bbbb222');
      expect(fallbackDelta!.previousTimestamp).toBe('2026-12-09T00:00:00.000Z');
      expect(fallbackDelta!.previousEvaluationMode).toBe('local_offline');
      expect(fallbackDelta!.modeComparable).toBe(false);
      expect(fallbackDelta!.scoreDelta).toBeNull();
      expect(fallbackDelta!.coreLocalScoreDelta).toBe(-2);
      expect(fallbackDelta!.clientJsGzipKbDelta).toBe(2);
      expect(fallbackDelta!.workerGzipKbDelta).toBe(-5);
      expect(fallbackDelta!.suppressionDelta).toBe(1);
      expect(fallbackDelta!.bottleneckDelta).toBe(1);
      expect(fallbackDelta!.testsPassedDelta).toBe(5);

      // Legacy history.json without coreLocalScore backfills local_offline exact score and keeps live_no_e2e as null
      const histDir = path.join(dir, 'editorial/engineering-reports');
      fs.mkdirSync(histDir, { recursive: true });
      fs.writeFileSync(
        path.join(histDir, 'history.json'),
        JSON.stringify({
          version: 1,
          entries: history.map(({ coreLocalScore: _omit, ...rest }) => rest),
        }),
        'utf-8',
      );
      const loadedLegacy = loadEngineeringHistory(dir);
      expect(loadedLegacy).toHaveLength(2);
      expect(loadedLegacy[0]?.coreLocalScore).toBeNull();
      expect(loadedLegacy[1]?.coreLocalScore).toBe(90);

      // 2. Cross-mode CI regression blocking: local_offline baseline vs live_no_e2e candidate with regressed coreLocalScore
      const offlineBase: EngineeringReport = structuredClone(offlineReport);
      offlineBase.score.totalScore = 90;
      offlineBase.score.coreLocalScore = 90;

      const regressedLive: EngineeringReport = structuredClone(liveReport);
      regressedLive.score.totalScore = 88.5; // Still well above minEngineeringScore (80)
      regressedLive.score.coreLocalScore = 87.5; // Drop = 2.5 > tolerance (1.5)
      const crossBlocked = await runAppHardGates({
        report: regressedLive,
        baselineReport: offlineBase,
      });
      expect(crossBlocked.passed).toBe(false);
      const scoreGate = crossBlocked.gates.find((g) => g.name === 'score_floor');
      expect(scoreGate?.passed).toBe(false);
      expect(scoreGate?.details.some((d) => d.includes('Core local score regressed beyond tolerance'))).toBe(true);

      // Legacy local_offline baseline missing coreLocalScore field STILL blocks cross-mode regression
      const legacyOfflineBase = structuredClone(offlineBase);
      delete (legacyOfflineBase.score as Partial<EngineeringReport['score']>).coreLocalScore;
      const legacyBlocked = await runAppHardGates({
        report: regressedLive,
        baselineReport: legacyOfflineBase,
      });
      expect(legacyBlocked.gates.find((g) => g.name === 'score_floor')?.passed).toBe(false);

      // Exact floating-point boundary (87.08 - 1.5 = 85.58000000000001 in IEEE 754) MUST pass at 85.58 and fail at 85.57
      const boundaryBase = structuredClone(offlineBase);
      boundaryBase.score.totalScore = 87.08;
      boundaryBase.score.coreLocalScore = 87.08;
      const boundaryOk = structuredClone(liveReport);
      boundaryOk.score.totalScore = 89;
      boundaryOk.score.coreLocalScore = 85.58;
      const boundaryOkRes = await runAppHardGates({
        report: boundaryOk,
        baselineReport: boundaryBase,
      });
      expect(boundaryOkRes.gates.find((g) => g.name === 'score_floor')?.passed).toBe(true);

      const boundaryFail = structuredClone(boundaryOk);
      boundaryFail.score.coreLocalScore = 85.57;
      const boundaryFailRes = await runAppHardGates({
        report: boundaryFail,
        baselineReport: boundaryBase,
      });
      expect(boundaryFailRes.gates.find((g) => g.name === 'score_floor')?.passed).toBe(false);

      // Direct computeEngineeringScore check with E2E enabled keeps coreLocalScore invariant
      const withE2eScore = computeEngineeringScore({
        budgets: offlineReport.budgets,
        qualityGates: {
          ...offlineReport.qualityGates,
          e2e: {
            status: 'passed',
            durationMs: 1000,
            testsPassed: 10,
            testsFailed: 0,
            testsSkipped: 0,
            summary: '10 passed',
          },
        },
        bundle: offlineReport.bundle,
        staticAudit: offlineReport.staticAudit,
        prodProbe: offlineReport.prodProbe,
      });
      expect(withE2eScore.evaluationMode).toBe('local_with_e2e');
      expect(withE2eScore.coreLocalScore).toBe(offlineReport.score.coreLocalScore);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('정적 감사가 주석·문자열 리터럴 오탐을 완벽히 배제하고 동적 가이드 발견 및 직접 app-rsi 타입체크를 수행한다', () => {
    const dir = createSyntheticCleanRepo();
    try {
      const write = (rel: string, content: string) => {
        const full = path.join(dir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, 'utf-8');
      };

      // 1. Clean file full of comments & string literals mentioning violations — MUST produce 0 false positives
      write(
        'apps/web/src/components/DocCommentsAndStrings.tsx',
        [
          '// Do not use border-l-[3px] rounded bg-stone-100 or backdrop-blur-md in cards',
          '/* <span className="font-mono">한글모노</span> */',
          'const rules = {',
          `  tsIgnoreDoc: "// ${'@ts-' + 'ignore'} is forbidden",`,
          `  tsExpectDoc: '// ${'@ts-' + 'expect-error'} is forbidden',`,
          `  eslintDoc: "/* ${'eslint-' + 'disable'} */ is forbidden",`,
          '  todoDoc: `// TODO: string literal only`,',
          '  consoleDoc: "console.log(\'just a string\')",',
          '  htmlDoc: \'<div dangerouslySetInnerHTML={{ __html: userInput }} />\',',
          '};',
          'export function DocCommentsAndStrings() {',
          '  // console.log("commented debug");',
          '  // <div dangerouslySetInnerHTML={{ __html: commentedInput }} />',
          '  return (',
          '    <div>',
          '      {/* <div className="border-l-[3px] rounded bg-stone-100 backdrop-blur-md" /> */}',
          '      {/* <span className="font-mono">한글주석</span> */}',
          '      {/* <div dangerouslySetInnerHTML={{ __html: jsxCommented }} /> */}',
          '      <p>{rules.tsIgnoreDoc}</p>',
          '    </div>',
          '  );',
          '}',
        ].join('\n'),
      );
      write(
        'apps/web/src/pages/clean-astro.astro',
        [
          '---',
          "import BaseLayout from '../layouts/BaseLayout.astro';",
          '// console.log("frontmatter comment")',
          '// border-l-[3px] rounded bg-stone-100 backdrop-blur-md',
          `const note = "// ${'@ts-' + 'ignore'} in string";`,
          'const logHint = "console.log(notCalled)";',
          '---',
          '<BaseLayout title="클린" description="설명" canonicalPath="/clean-astro" texts={texts}>',
          '  <!-- <div class="border-l-[3px] rounded bg-stone-100 backdrop-blur-md" /> -->',
          '  <!-- <span class="font-mono">한글주석</span> -->',
          '  <!-- <div set:html={untrustedHtml} /> -->',
          '  <!-- <script>console.log("commented script tag")</script> -->',
          '  {/* <div class="backdrop-blur-lg" set:html={jsxCommentedHtml} /> */}',
          '  <script>',
          '    // console.log("script line comment");',
          '    /* console.log("script block comment"); */',
          '    const hint = "console.log(stringInsideScript)";',
          '    const htmlCommentLike = "<!-- not a real comment";',
          '    void hint; void htmlCommentLike;',
          '  </script>',
          '  <main>{note} {logHint}</main>',
          '</BaseLayout>',
        ].join('\n'),
      );
      write(
        'apps/web/src/pages/sitemap.xml.ts',
        `const entries = [{ loc: \`\${siteOrigin}/\` }, { loc: \`\${siteOrigin}/about\` }, { loc: \`\${siteOrigin}/clean-astro\` }];\n`,
      );
      // Guide file with forbidden phrases ONLY in comments and identifier names (clean prose)
      write(
        'apps/web/src/data/tools/dividend-tax-guide.ts',
        [
          '// 공식이 깨졌다, 결국 같은 표현은 본문 문자열에 쓰지 않는다',
          'const 결국_helper = 1;',
          'export const DIVIDEND_GUIDE = `## 배당소득세 기본 구조',
          '연간 금융소득이 **2,000만 원**을 넘으면 종합과세 대상이 된다.`;',
          'export { 결국_helper };',
        ].join('\n'),
      );

      const cleanAudit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      expect(cleanAudit.a11yAndDesign.aiSlopCallouts).toEqual([]);
      expect(cleanAudit.a11yAndDesign.glassmorphismViolations).toEqual([]);
      expect(cleanAudit.a11yAndDesign.monoHangulViolations).toEqual([]);
      expect(cleanAudit.a11yAndDesign.rawMarkdownInGuides).toEqual([]);
      expect(cleanAudit.a11yAndDesign.guideWritingViolations).toEqual([]);
      expect(cleanAudit.codeHygiene.tsIgnoreCount).toBe(0);
      expect(cleanAudit.codeHygiene.tsExpectErrorCount).toBe(0);
      expect(cleanAudit.codeHygiene.eslintDisableCount).toBe(0);
      expect(cleanAudit.codeHygiene.todoCount).toBe(0);
      expect(cleanAudit.codeHygiene.consoleLogInSrcCount).toBe(0);
      expect(cleanAudit.codeHygiene.rawSetHtmlCount).toBe(0);

      // Direct helper sanity checks
      expect(extractRealComments('sample.ts', `const s = "// ${'@ts-' + 'ignore'}";\n// real`)).toEqual([
        '// real',
      ]);
      expect(extractTsStringLiterals('// 공식이 깨졌다\nexport const a = "정상";')).toEqual([
        { text: '정상', rawChunks: ['정상'], line: 2 },
      ]);

      // 2. Now inject REAL violations in dynamically discovered guide files & active .astro script/markup
      write(
        'apps/web/src/data/investor-life/custom-guide.ts',
        [
          'export const CUSTOM_GUIDE = `닫히지 않은 **원시강조와 공식이 깨졌다 문장`;',
        ].join('\n'),
      );
      write(
        'apps/web/src/pages/active-bad.astro',
        [
          '---',
          "import BaseLayout from '../layouts/BaseLayout.astro';",
          'console.log("real frontmatter log");',
          '---',
          '<BaseLayout title="오염" description="설명" canonicalPath="/active-bad" texts={texts}>',
          '  <script type="application/ld+json" set:html={untrustedSelfClosing} />',
          '  <script>',
          '    console.log("real script log");',
          '  </script>',
          '</BaseLayout>',
        ].join('\n'),
      );

      const caughtAudit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      expect(
        caughtAudit.a11yAndDesign.rawMarkdownInGuides.some((v) =>
          v.includes('apps/web/src/data/investor-life/custom-guide.ts'),
        ),
      ).toBe(true);
      expect(
        caughtAudit.a11yAndDesign.guideWritingViolations.some((v) =>
          v.includes('apps/web/src/data/investor-life/custom-guide.ts') && v.includes('공식이 깨졌다'),
        ),
      ).toBe(true);
      expect(caughtAudit.codeHygiene.consoleLogInSrcCount).toBe(2);
      expect(caughtAudit.codeHygiene.rawSetHtmlCount).toBe(1);

      // 3. collectQualityGates directly runs scripts/app-rsi & scripts/pipeline-rsi typecheck without altering build/unit test workspace counts
      const invokedCommands: string[] = [];
      const gatesWithAppRsiTc = collectQualityGates({
        runner: (cmd, args) => {
          invokedCommands.push(`${cmd} ${args.join(' ')}`);
          return createPassingCommandRunner()(cmd, args, '');
        },
      });
      expect(invokedCommands).toContain('npm run typecheck:app-rsi');
      expect(invokedCommands).toContain('npm run typecheck:pipeline-rsi');
      expect(gatesWithAppRsiTc.typecheck.workspaces.map((w) => w.label)).toEqual([
        'packages/shared',
        'packages/pipeline',
        'apps/web',
        'scripts/app-rsi',
        'scripts/pipeline-rsi',
      ]);
      expect(gatesWithAppRsiTc.typecheck.workspaces.map((w) => w.id)).toContain(
        'typecheck:scripts/pipeline-rsi',
      );
      expect(gatesWithAppRsiTc.build.workspaces).toHaveLength(3);
      expect(gatesWithAppRsiTc.unitTests.workspaces).toHaveLength(3);
      expect(gatesWithAppRsiTc.unitTests.totalTestsPassed).toBe(75);

      const skippedTc = collectQualityGates({
        skipLint: true,
        skipBuild: true,
        skipTypecheck: true,
        skipTests: true,
      });
      expect(skippedTc.typecheck.workspaces.map((w) => w.id)).toContain(
        'typecheck:scripts/pipeline-rsi',
      );

      const failedAppRsiTc = collectQualityGates({
        runner: (cmd, args) => {
          const joined = `${cmd} ${args.join(' ')}`;
          if (joined.includes('typecheck:app-rsi')) {
            return {
              exitCode: 2,
              stdout: 'scripts/app-rsi/cli.ts(1,1): error TS2322: Bad type',
              stderr: '',
              durationMs: 120,
            };
          }
          return createPassingCommandRunner()(cmd, args, '');
        },
      });
      expect(failedAppRsiTc.typecheck.status).toBe('failed');
      expect(
        failedAppRsiTc.typecheck.workspaces.find((w) => w.label === 'scripts/app-rsi')?.status,
      ).toBe('failed');

      const failedPipelineRsiTc = collectQualityGates({
        runner: (cmd, args) => {
          const joined = `${cmd} ${args.join(' ')}`;
          if (joined.includes('typecheck:pipeline-rsi')) {
            return {
              exitCode: 2,
              stdout: 'scripts/pipeline-rsi/cli.ts(1,1): error TS2322: Bad pipeline-rsi type',
              stderr: '',
              durationMs: 120,
            };
          }
          return createPassingCommandRunner()(cmd, args, '');
        },
      });
      expect(failedPipelineRsiTc.typecheck.status).toBe('failed');
      const failedPipelineRsiTarget = failedPipelineRsiTc.typecheck.workspaces.find(
        (w) => w.id === 'typecheck:scripts/pipeline-rsi',
      );
      expect(failedPipelineRsiTarget?.status).toBe('failed');
      expect(failedPipelineRsiTarget?.errorExcerpt).toContain('TS2322');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('폐루프 --cycle 오케스트레이션이 정상 통과(자동 예산 강화·제안·리포트 갱신)와 게이트 실패/예외 시 editorial 스냅샷 자동 롤백을 수행한다', async () => {
    const dir = createSyntheticCleanRepo();
    try {
      const budgetsPath = path.join(dir, 'editorial/app-engineering-budgets.json');
      const tastePath = path.join(dir, 'editorial/app-rsi-taste.json');
      const reportsDir = path.join(dir, 'editorial/engineering-reports');
      const latestReportJson = path.join(reportsDir, 'latest-report.json');
      const latestReportMd = path.join(reportsDir, 'latest-report.md');
      const backlogMd = path.join(reportsDir, 'rsi-backlog.md');
      const historyJson = path.join(reportsDir, 'history.json');
      const latestProposalJson = path.join(reportsDir, 'latest-proposal.json');
      const latestProposalMd = path.join(reportsDir, 'latest-proposal.md');

      // 1. Passing cycle with --auto-ratchet
      const passRes = await runCycleCommand({
        repoRoot: dir,
        offline: true,
        autoRatchet: true,
        proposer: new DeterministicAppProposer(),
        qualityOptions: { runner: createPassingCommandRunner() },
        today: '2026-12-10',
        summaryFile: path.join(dir, 'cycle-summary.md'),
      });
      expect(passRes.passed).toBe(true);
      expect(passRes.rolledBack).toBe(false);
      expect(passRes.cycleRecorded).toBe(true);
      expect(passRes.ratchet?.applied).toBe(true);
      expect(fs.existsSync(latestProposalJson)).toBe(true);
      expect(fs.existsSync(latestProposalMd)).toBe(true);
      expect(fs.existsSync(latestReportJson)).toBe(true);
      expect(fs.existsSync(latestReportMd)).toBe(true);
      expect(fs.existsSync(backlogMd)).toBe(true);
      expect(fs.existsSync(historyJson)).toBe(true);
      expect(loadEngineeringHistory(dir)).toHaveLength(1);
      expect(loadAppRsiTaste(tastePath).cycleHistory).toHaveLength(1);
      expect(loadAppRsiTaste(tastePath).cycleHistory[0]?.mode).toBe('cycle');
      expect(loadAppRsiTaste(tastePath).cycleHistory[0]?.accepted).toBe(true);
      // Ratcheted budgets stayed on disk
      const ratchetedBudgets = JSON.parse(fs.readFileSync(budgetsPath, 'utf-8')) as EngineeringBudgets;
      expect(ratchetedBudgets.codeQuality.maxSuppressionCount).toBe(0);

      // Snapshot exact bytes after healthy cycle before testing failure rollback
      const preFailBudgetsRaw = fs.readFileSync(budgetsPath, 'utf-8');
      const preFailReportJsonRaw = fs.readFileSync(latestReportJson, 'utf-8');
      const preFailReportMdRaw = fs.readFileSync(latestReportMd, 'utf-8');
      const preFailBacklogRaw = fs.readFileSync(backlogMd, 'utf-8');
      const preFailHistoryRaw = fs.readFileSync(historyJson, 'utf-8');
      const preFailProposalJsonRaw = fs.readFileSync(latestProposalJson, 'utf-8');
      const preFailProposalMdRaw = fs.readFileSync(latestProposalMd, 'utf-8');

      // 2. Failing cycle: applyHook mutates editorial/app-engineering-budgets.json in a Goodhart-loosening direction -> hard gate fails -> ALL mutated editorial/ files roll back!
      const failRes = await runCycleCommand({
        repoRoot: dir,
        offline: true,
        autoRatchet: true,
        proposer: new DeterministicAppProposer(),
        qualityOptions: { runner: createPassingCommandRunner() },
        applyHook: ({ repoRoot }) => {
          const bPath = path.join(repoRoot, 'editorial/app-engineering-budgets.json');
          const cur = JSON.parse(fs.readFileSync(bPath, 'utf-8')) as EngineeringBudgets;
          cur.codeQuality.maxSuppressionCount += 10;
          saveEngineeringBudgets(cur, bPath);
        },
        today: '2026-12-11',
      });
      expect(failRes.passed).toBe(false);
      expect(failRes.rolledBack).toBe(true);
      expect(failRes.ratchet?.applied).toBe(false);
      expect(failRes.gates.gates.find((g) => g.name === 'anti_goodhart')?.passed).toBe(false);

      // Exact byte-for-byte rollback verification across all mutated editorial/ state files
      expect(fs.readFileSync(budgetsPath, 'utf-8')).toBe(preFailBudgetsRaw);
      expect(fs.readFileSync(latestReportJson, 'utf-8')).toBe(preFailReportJsonRaw);
      expect(fs.readFileSync(latestReportMd, 'utf-8')).toBe(preFailReportMdRaw);
      expect(fs.readFileSync(backlogMd, 'utf-8')).toBe(preFailBacklogRaw);
      expect(fs.readFileSync(historyJson, 'utf-8')).toBe(preFailHistoryRaw);
      expect(fs.readFileSync(latestProposalJson, 'utf-8')).toBe(preFailProposalJsonRaw);
      expect(fs.readFileSync(latestProposalMd, 'utf-8')).toBe(preFailProposalMdRaw);
      // Failed cycle WAS logged in app-rsi-taste.json
      const tasteAfterFail = loadAppRsiTaste(tastePath);
      expect(tasteAfterFail.cycleHistory).toHaveLength(2);
      expect(tasteAfterFail.cycleHistory[1]?.mode).toBe('cycle');
      expect(tasteAfterFail.cycleHistory[1]?.accepted).toBe(false);
      expect(tasteAfterFail.cycleHistory[1]?.gatesPassed).toBe(false);

      // 3. Unexpected exception mid-cycle rolls back ALL editorial/ snapshots including taste
      const preThrowTasteRaw = fs.readFileSync(tastePath, 'utf-8');
      await expect(
        runCycleCommand({
          repoRoot: dir,
          offline: true,
          autoRatchet: true,
          proposer: new DeterministicAppProposer(),
          qualityOptions: { runner: createPassingCommandRunner() },
          applyHook: ({ repoRoot }) => {
            const bPath = path.join(repoRoot, 'editorial/app-engineering-budgets.json');
            fs.writeFileSync(bPath, '{"corrupted": true}', 'utf-8');
            throw new Error('simulated mid-cycle crash');
          },
        }),
      ).rejects.toThrow('simulated mid-cycle crash');

      expect(fs.readFileSync(budgetsPath, 'utf-8')).toBe(preFailBudgetsRaw);
      expect(fs.readFileSync(latestProposalJson, 'utf-8')).toBe(preFailProposalJsonRaw);
      expect(fs.readFileSync(tastePath, 'utf-8')).toBe(preThrowTasteRaw);

      // 4. Fresh repo where latest-proposal did NOT exist: auto-ratchet mutates budgets, post-gate fails -> budgets restored AND newly-created proposal files removed
      const freshDir = createSyntheticCleanRepo();
      try {
        const freshBudgetsPath = path.join(freshDir, 'editorial/app-engineering-budgets.json');
        const freshProposalJson = path.join(
          freshDir,
          'editorial/engineering-reports/latest-proposal.json',
        );
        const freshReportJson = path.join(
          freshDir,
          'editorial/engineering-reports/latest-report.json',
        );
        const origFreshBudgetsRaw = fs.readFileSync(freshBudgetsPath, 'utf-8');
        expect(fs.existsSync(freshProposalJson)).toBe(false);
        expect(fs.existsSync(freshReportJson)).toBe(false);

        const failPostRes = await runCycleCommand({
          repoRoot: freshDir,
          offline: true,
          autoRatchet: true,
          proposer: new DeterministicAppProposer(),
          qualityOptions: { runner: createPassingCommandRunner() },
          postQualityOptions: {
            runner: (cmd, args) => {
              const joined = `${cmd} ${args.join(' ')}`;
              if (joined.includes('test') && joined.includes('apps/web')) {
                return {
                  exitCode: 1,
                  stdout: ' Test Files  1 failed (1)\n      Tests  1 failed | 24 passed (25)\n',
                  stderr: '',
                  durationMs: 200,
                };
              }
              return createPassingCommandRunner()(cmd, args, '');
            },
          },
          today: '2026-12-11',
        });
        expect(failPostRes.passed).toBe(false);
        expect(failPostRes.rolledBack).toBe(true);
        expect(failPostRes.ratchet?.changed).toBe(true);
        expect(failPostRes.ratchet?.applied).toBe(false);
        expect(failPostRes.proposalPaths).toBeUndefined();
        expect(fs.readFileSync(freshBudgetsPath, 'utf-8')).toBe(origFreshBudgetsRaw);
        expect(fs.existsSync(freshProposalJson)).toBe(false);
        expect(fs.existsSync(freshReportJson)).toBe(false);
      } finally {
        fs.rmSync(freshDir, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('적대적 렉서·XSS·우회 방어(페어 script set:html, 공백/연결 set:html, 프론트매터 ---, JSX spread XSS, JSDoc @ts-ignore, 정규식·중첩템플릿 테스트 스캔, 레거시 라이브 기준선, taste 롤백·초기화 동기화, parseArgMap)를 모두 통과한다', async () => {
    const dir = createSyntheticCleanRepo();
    try {
      const write = (rel: string, content: string) => {
        const full = path.join(dir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, 'utf-8');
      };

      // 1. Adversarial Astro lexer & XSS audit
      write(
        'apps/web/src/pages/adversarial.astro',
        [
          '---',
          "import BaseLayout from '../layouts/BaseLayout.astro';",
          "import { renderSafeMarkdown } from '../lib/markdown.js';",
          'const md = `line1\n---\nline2`;',
          'console.log("frontmatter after dashed template");',
          '---',
          '<BaseLayout title="적대적" description="설명" canonicalPath="/adversarial" texts={texts}>',
          '  <script is:inline set:html={untrustedPaired}></script>',
          '  <div set:html = {untrustedSpaced} />',
          '  <div set:html="<b>raw string</b>" />',
          '  <div set:html={renderSafeMarkdown(a).html + untrustedConcat + renderSafeMarkdown(b).html} />',
          '  <div set:html={renderSafeMarkdown(`safe ${a}`).html} />',
          '  <div class={/* backdrop-blur-sm */ "text-sm"} />',
          '  {',
          '    /* <div class="backdrop-blur-md" /> */',
          '  }',
          '  <p>{`<!-- unclosed html comment in js template`}</p>',
          '  <div class="backdrop-blur-lg">REAL BLUR AFTER EXPR</div>',
          '  <script>',
          '    const fakeClose = "</script>";',
          '    console.log("after fake close");',
          '    void fakeClose;',
          '  </script>',
          '</BaseLayout>',
        ].join('\n'),
      );
      write(
        'apps/web/src/pages/sitemap.xml.ts',
        `const entries = [{ loc: \`\${siteOrigin}/\` }, { loc: \`\${siteOrigin}/about\` }, { loc: \`\${siteOrigin}/adversarial\` }];\n`,
      );
      // Commented-out auth guard must NOT spoof unguarded mutation API check
      write(
        'apps/web/src/pages/api/commented-guard.ts',
        [
          '// TODO: add verifyBearerToken and setNoStoreHeaders',
          'export const POST = async () => new Response("open");',
        ].join('\n'),
      );
      // JSDoc /** @ts-ignore */, triple-slash /// @ts-expect-error, /** eslint-disable-next-line */, multiline * TODO
      write(
        'apps/web/src/lib/jsdoc-suppressions.ts',
        [
          `/** ${'@ts-' + 'ignore'} */`,
          `/// ${'@ts-' + 'expect-error'}`,
          `/** ${'eslint-' + 'disable-next-line'} */`,
          '/*\n * TODO: multiline todo\n */',
          'export const ok = 1;',
        ].join('\n'),
      );
      // JSX spread dangerouslySetInnerHTML & React.createElement bypass
      write(
        'apps/web/src/components/SpreadXss.tsx',
        [
          'export function SpreadXss({ raw }: { raw: string }) {',
          '  return <div {...{ dangerouslySetInnerHTML: { __html: raw } }} />;',
          '}',
        ].join('\n'),
      );
      // Test files: regex with /* before real it.skip, AND nested template with fake it.skip
      write(
        'apps/web/tests/regex-bypass.test.ts',
        ['const re = /\\/\\*/;', 'it.skip("bypassed by regex", () => {});', 'const end = "*/";'].join(
          '\n',
        ),
      );
      write(
        'apps/web/tests/nested-template-clean.test.ts',
        ['const tpl = `a ${`b`} it.skip("not real")`;', 'export const keep = tpl;'].join('\n'),
      );

      const audit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      // 4 unsafe Astro set:html + 1 SpreadXss = 5 (nested renderSafeMarkdown(`safe ${a}`).html is safe!)
      expect(audit.codeHygiene.rawSetHtmlCount).toBe(5);
      // 1 frontmatter console.log (after `---` in template) + 1 script console.log (after "</script>" string)
      expect(audit.codeHygiene.consoleLogInSrcCount).toBe(2);
      expect(audit.codeHygiene.tsIgnoreCount).toBe(1);
      expect(audit.codeHygiene.tsExpectErrorCount).toBe(1);
      expect(audit.codeHygiene.eslintDisableCount).toBe(1);
      expect(audit.codeHygiene.todoCount).toBe(2);
      // Only regex-bypass.test.ts counts; nested-template-clean.test.ts produces 0 false positives
      expect(audit.codeHygiene.skippedTestCount).toBe(1);
      // Only the real backdrop-blur-lg after {`<!-- ...`} triggers; { /* ... */ } and tag-attr comment do NOT
      expect(audit.a11yAndDesign.glassmorphismViolations).toHaveLength(1);
      expect(audit.a11yAndDesign.glassmorphismViolations[0]).toContain('adversarial.astro');
      // Commented verifyBearerToken does NOT spoof guard check
      expect(audit.routeInventory.unguardedMutationApis).toContain('/api/commented-guard');
      expect(audit.routeInventory.missingNoStoreMutationApis).toContain('/api/commented-guard');

      // Direct helper tests for extractSetHtmlAttributes & isSafeAstroSetHtmlExpr
      const extracted = extractSetHtmlAttributes(
        '<div set:html = {renderSafeMarkdown(`x ${y}`).html} /><span set:html="raw" />',
      );
      expect(extracted).toHaveLength(2);
      expect(extracted[0]?.kind).toBe('expr');
      expect(isSafeAstroSetHtmlExpr(extracted[0]!.value, false)).toBe(true);
      expect(
        isSafeAstroSetHtmlExpr(
          'renderSafeMarkdown(a).html + untrusted + renderSafeMarkdown(b).html',
          true,
        ),
      ).toBe(false);
      expect(extracted[1]).toMatchObject({ kind: 'string', value: 'raw' });

      // 2. Legacy non-offline baseline (missing coreLocalScore) STILL recomputes & blocks cross-mode regression,
      //    and live mode coreLocalScore below minEngineeringScore is blocked even if totalScore >= floor
      const cleanDir = createSyntheticCleanRepo();
      try {
        const liveBase = await evaluateAppEngineering({
          repoRoot: cleanDir,
          qualityOptions: { runner: createPassingCommandRunner() },
          prodOptions: {
            baseUrl: 'https://roundfolio.net',
            fetchFn: async (input) => {
              const u = new URL(
                typeof input === 'string'
                  ? input
                  : input instanceof URL
                    ? input.toString()
                    : input.url,
              );
              if (
                u.pathname === '/admin' ||
                u.pathname === '/api/admin/texts' ||
                u.pathname === '/companies/global/openai'
              ) {
                return new Response('', { status: 404 });
              }
              if (
                u.pathname.startsWith('/api/ingest/') ||
                u.pathname === '/api/investor-life/telemetry'
              ) {
                return new Response('', {
                  status: 401,
                  headers: { 'Cache-Control': 'no-store' },
                });
              }
              if (u.pathname === '/robots.txt') return new Response('Disallow: /api/', { status: 200 });
              if (u.pathname === '/sitemap.xml') {
                return new Response('<urlset><url><loc>https://roundfolio.net/</loc></url></urlset>', {
                  status: 200,
                });
              }
              if (u.pathname === '/rss.xml') return new Response('<rss></rss>', { status: 200 });
              if (u.pathname.startsWith('/api/tools/ranking')) {
                return new Response(JSON.stringify({ strategies: [] }), { status: 200 });
              }
              if (u.pathname.startsWith('/api/')) {
                return new Response(JSON.stringify({ items: [] }), { status: 200 });
              }
              return new Response(
                '<html lang="ko"><head><title>R</title><meta name="description" content="D"/><link rel="canonical" href="https://roundfolio.net/"/><meta property="og:title" content="R"/><script type="application/ld+json">{}</script></head><body>signature-donut</body></html>',
                { status: 200 },
              );
            },
          },
        });
        const legacyLiveBase = structuredClone(liveBase);
        delete (legacyLiveBase.score as Partial<EngineeringReport['score']>).coreLocalScore;
        expect(resolveReportCoreLocalScore(legacyLiveBase)).toBe(liveBase.score.coreLocalScore);

        const regressedOffline = await evaluateAppEngineering({
          repoRoot: cleanDir,
          qualityOptions: { runner: createPassingCommandRunner() },
          prodOptions: { offline: true },
        });
        regressedOffline.score.totalScore = Number((liveBase.score.coreLocalScore - 4).toFixed(2));
        regressedOffline.score.coreLocalScore = regressedOffline.score.totalScore;
        const legacyCrossGate = await runAppHardGates({
          report: regressedOffline,
          baselineReport: legacyLiveBase,
        });
        expect(legacyCrossGate.gates.find((g) => g.name === 'score_floor')?.passed).toBe(false);

        const maskedLiveFloor = structuredClone(liveBase);
        maskedLiveFloor.score.totalScore = 81; // above floor 80 via live bonus
        maskedLiveFloor.score.coreLocalScore = 79; // below floor 80 locally!
        const maskedFloorGate = await runAppHardGates({ report: maskedLiveFloor });
        expect(maskedFloorGate.gates.find((g) => g.name === 'score_floor')?.passed).toBe(false);

        // 3. Fresh --cycle when editorial/app-rsi-taste.json doesn't exist syncs tastePresent=true,
        //    AND corrupting editorial/app-rsi-taste.json inside applyHook rolls back taste cleanly instead of crashing
        const tastePath = path.join(cleanDir, 'editorial/app-rsi-taste.json');
        fs.rmSync(tastePath, { force: true });
        const freshCycle = await runCycleCommand({
          repoRoot: cleanDir,
          offline: true,
          proposer: new DeterministicAppProposer(),
          qualityOptions: { runner: createPassingCommandRunner() },
        });
        expect(freshCycle.passed).toBe(true);
        const freshMd = fs.readFileSync(freshCycle.reportPaths!.mdPath, 'utf-8');
        expect(freshMd).toContain('| 앱 전체 엔지니어링 RSI | 활성 |');
        expect(freshMd).not.toContain('초기화 필요');

        const corruptTasteFail = await runCycleCommand({
          repoRoot: cleanDir,
          offline: true,
          proposer: new DeterministicAppProposer(),
          qualityOptions: { runner: createPassingCommandRunner() },
          applyHook: ({ repoRoot }) => {
            fs.writeFileSync(
              path.join(repoRoot, 'editorial/app-rsi-taste.json'),
              '{ "corrupt": true }',
              'utf-8',
            );
          },
        });
        expect(corruptTasteFail.passed).toBe(false);
        expect(corruptTasteFail.rolledBack).toBe(true);
        expect(corruptTasteFail.cycleRecorded).toBe(true);
        expect(loadAppRsiTaste(tastePath).cycleHistory).toHaveLength(2);
        expect(loadAppRsiTaste(tastePath).cycleHistory[1]?.accepted).toBe(false);
      } finally {
        fs.rmSync(cleanDir, { recursive: true, force: true });
      }

      // 4. parseArgMap does not let boolean flags swallow stray positional tokens
      const argTest = parseArgMap(['--cycle', 'stray-positional', '--offline', 'false']);
      expect(hasBoolFlag(argTest.flags, argTest.values, 'cycle')).toBe(true);
      expect(hasBoolFlag(argTest.flags, argTest.values, 'offline')).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('Worker 번들 Node 전용 파일시스템/SQLite 누수를 AST 기반으로 적발하고 domain_invariants 하드 게이트로 차단한다', async () => {
    // 1. Direct AST leak detector: catches static/dynamic/CJS/createRequire/hoisted/destructured imports & sync FS/DatabaseSync calls
    const leakedSamples = detectWorkerNodeBuiltinLeaks(
      '_worker.js/pages/api/leaked.astro.mjs',
      [
        `import fs from 'node:fs';`,
        `import { DatabaseSync } from 'node:sqlite';`,
        `import { createRequire as cr } from 'node:module';`,
        `export { readFileSync } from 'node:fs/promises';`,
        `const data = fs.readFileSync(new URL('./x.json', import.meta.url), 'utf-8');`,
        `const alt = fs['writeFileSync']('/tmp/x', 'y');`,
        `const aliased = fs.existsSync;`,
        `const elemRef = fs['openSync'];`,
        `const { lstatSync: ls, DatabaseSync: DB } = fs;`,
        `const db = new DatabaseSync(':memory:');`,
        `const dyn = await import('node:' + 'f' + 's');`,
        `const tpl = await import(\`node:\${'sqlite'}\`);`,
        `const hoistedSpec = 'node:worker_threads';`,
        `const hoisted = await import(hoistedSpec);`,
        `const cjs = require('node:child_process');`,
        `const __require = cr(import.meta.url);`,
        `const esbuildReq = __require('node:fs');`,
        `const chainedReq = cr(import.meta.url)('node:fs/promises');`,
        `const builtin = process.getBuiltinModule('node:sqlite');`,
        `export { data, alt, aliased, elemRef, ls, DB, db, dyn, tpl, hoisted, cjs, esbuildReq, chainedReq, builtin };`,
      ].join('\n'),
    );
    expect(leakedSamples.some((s) => s.includes('import "node:fs"'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('import "node:sqlite"'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('export from "node:fs/promises"'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('readFileSync()'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('writeFileSync()'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('existsSync'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('openSync'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('destructured lstatSync'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('destructured DatabaseSync'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('new DatabaseSync()'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('dynamic import "node:fs"'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('dynamic import "node:sqlite"'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('dynamic import "node:worker_threads"'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('require("node:child_process")'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('__require("node:fs")'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('createRequire()("node:fs/promises")'))).toBe(true);
    expect(leakedSamples.some((s) => s.includes('getBuiltinModule("node:sqlite")'))).toBe(true);

    // 2. Zero false positives on comments, error strings, shadowed params, manifest JSON, and Cloudflare nodejs_compat builtins
    const cleanWorkerCode = [
      `/* Do not use node:fs, node:sqlite, or fs.readFileSync in Cloudflare Workers (nor node:vm) */`,
      `import { AsyncLocalStorage } from 'node:async_hooks';`,
      `import { Buffer } from 'node:buffer';`,
      `import crypto from 'node:crypto';`,
      `const note = "Avoid node:fs and readFileSync and DatabaseSync in edge runtime";`,
      `const doc = { readFileSync: 'forbidden', spec: 'node:fs' };`,
      `const mod = 'node:fs';`,
      `function loadDynamic(mod) { return import(mod); }`,
      `function loadInner() { const mod = './safe-module.js'; return import(mod); }`,
      `const manifest = JSON.stringify({ file: "node:fs/readFileSync.txt" });`,
      `export default { AsyncLocalStorage, Buffer, crypto, note, doc, mod, loadDynamic, loadInner, manifest };`,
    ].join('\n');
    expect(
      detectWorkerNodeBuiltinLeaks('_worker.js/chunks/clean-compat.mjs', cleanWorkerCode),
    ).toEqual([]);

    // 3. End-to-end report + domain_invariants hard gate failure on poisoned worker bundle & missing worker chunks
    const dir = createSyntheticCleanRepo();
    try {
      const cleanReport = await evaluateAppEngineering({
        repoRoot: dir,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });
      expect(cleanReport.bundle.workerNodeBuiltinLeaks).toEqual([]);
      const cleanGates = await runAppHardGates({ report: cleanReport });
      expect(cleanGates.gates.find((g) => g.name === 'domain_invariants')?.passed).toBe(true);

      // Missing/empty _worker.js when build passed must NOT silently bypass worker leak verification
      const missingWorkerReport: EngineeringReport = structuredClone(cleanReport);
      missingWorkerReport.bundle.workerChunkCount = 0;
      const missingWorkerGates = await runAppHardGates({ report: missingWorkerReport });
      expect(missingWorkerGates.passed).toBe(false);
      expect(
        missingWorkerGates.gates
          .find((g) => g.name === 'domain_invariants')
          ?.details.some((d) => d.includes('Worker bundle missing or empty')),
      ).toBe(true);

      const badWorkerPath = path.join(
        dir,
        'apps/web/dist/_worker.js/pages/api/investor-life/telemetry.astro.mjs',
      );
      fs.mkdirSync(path.dirname(badWorkerPath), { recursive: true });
      fs.writeFileSync(
        badWorkerPath,
        [
          `import fs from 'node:fs';`,
          `const parsed = JSON.parse(fs.readFileSync(new URL('../../../public/data.json', import.meta.url), 'utf-8'));`,
          `export const GET = () => new Response(JSON.stringify(parsed));`,
        ].join('\n'),
        'utf-8',
      );

      const poisonedReport = await evaluateAppEngineering({
        repoRoot: dir,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });
      expect(poisonedReport.bundle.workerNodeBuiltinLeaks.length).toBeGreaterThanOrEqual(2);
      const leakBottleneck = poisonedReport.topBottlenecks.find(
        (b) => b.id === 'infra_worker_node_builtin_leak',
      );
      expect(leakBottleneck).toBeDefined();
      expect(leakBottleneck?.targetFiles).toContain(
        'apps/web/src/pages/api/investor-life/telemetry.ts',
      );
      const secAxisClean = cleanReport.score.axes.find((a) => a.id === 'security_infra')!.score;
      const secAxisPoison = poisonedReport.score.axes.find((a) => a.id === 'security_infra')!.score;
      expect(secAxisPoison).toBeLessThan(secAxisClean);
      expect(
        poisonedReport.domainMatrix.find((d) => d.domain === 'infra_security')?.status,
      ).toBe('at_risk');
      expect(
        computeRatchetedBudgets(DEFAULT_ENGINEERING_BUDGETS, poisonedReport).changed,
      ).toBe(false);

      const poisonedGates = await runAppHardGates({ report: poisonedReport });
      expect(poisonedGates.passed).toBe(false);
      const invGate = poisonedGates.gates.find((g) => g.name === 'domain_invariants');
      expect(invGate?.passed).toBe(false);
      expect(
        invGate?.details.some((d) => d.includes('Worker bundle leaks forbidden Node builtins')),
      ).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('외부화 데이터 JSON(_astro/*.json) 예산 상한 위반·점수 감점·Anti-Goodhart 해제 차단 및 단조 예산 강화를 검증한다', async () => {
    const dir = createSyntheticCleanRepo();
    try {
      // Seed an incompressible ~90KB gzip _astro/event-copy.json asset and a healthy pipeline RSI report
      const highEntropyJson = JSON.stringify(
        Array.from({ length: 18_000 }, (_, i) => ((i * 2654435761) >>> 0).toString(36)),
      );
      fs.writeFileSync(
        path.join(dir, 'apps/web/dist/_astro/event-copy.feedbeef.json'),
        highEntropyJson,
        'utf-8',
      );
      fs.mkdirSync(path.join(dir, 'editorial/pipeline-reports'), { recursive: true });
      fs.writeFileSync(
        path.join(dir, 'editorial/pipeline-reports/latest-diagnosis.json'),
        JSON.stringify({
          generatedAt: new Date().toISOString(),
          score: { totalScore: 100 },
          golden: { accuracyPct: 100 },
          editorialStyle: { recallPct: 100 },
          tasteWiring: { promptWritingChoiceSharePct: 83.33 },
          feedbackLoop: { pendingEditLogCount: 0 },
          topBottlenecks: [],
        }),
        'utf-8',
      );

      // 1. Tight budget triggers breach, bottleneck, Axis 3 penalty, and '초과' in markdown
      const strictBudgets: EngineeringBudgets = {
        ...structuredClone(DEFAULT_ENGINEERING_BUDGETS),
        bundle: {
          ...DEFAULT_ENGINEERING_BUDGETS.bundle,
          maxTotalClientDataJsonGzipKb: 10,
        },
      };
      const breachedReport = await evaluateAppEngineering({
        repoRoot: dir,
        budgetsOverride: strictBudgets,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });
      expect(
        breachedReport.bundle.budgetBreaches.some((b) => b.includes('Externalized client data JSON')),
      ).toBe(true);
      expect(
        breachedReport.topBottlenecks.some((b) => b.id === 'perf_client_data_json_oversized'),
      ).toBe(true);
      const perfAxisBreached = breachedReport.score.axes.find(
        (a) => a.id === 'performance_bundle',
      )!.score;
      expect(perfAxisBreached).toBeLessThan(18);
      const breachedMd = formatEngineeringReportMarkdown(breachedReport, []);
      expect(breachedMd).toContain('| 10 KB | 초과 |');

      // 2. Compliant budget passes cleanly and --ratchet initializes uncapped -> capped AND tightens minPipelineHealthScore
      const uncappedBudgets: EngineeringBudgets = structuredClone(DEFAULT_ENGINEERING_BUDGETS);
      delete uncappedBudgets.bundle.maxTotalClientDataJsonGzipKb;
      const compliantReport = await evaluateAppEngineering({
        repoRoot: dir,
        budgetsOverride: uncappedBudgets,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });
      expect(compliantReport.score.axes.find((a) => a.id === 'performance_bundle')?.score).toBe(18);

      const ratcheted = computeRatchetedBudgets(uncappedBudgets, compliantReport, '2026-12-11');
      expect(ratcheted.changed).toBe(true);
      expect(typeof ratcheted.nextBudgets.bundle.maxTotalClientDataJsonGzipKb).toBe('number');
      expect(ratcheted.nextBudgets.bundle.maxTotalClientDataJsonGzipKb!).toBeGreaterThan(0);
      expect(ratcheted.nextBudgets.rsi.minPipelineHealthScore).toBe(95);
      expect(detectBudgetLoosening(uncappedBudgets, ratcheted.nextBudgets)).toEqual([]);

      // 3. Anti-Goodhart blocks removing OR raising maxTotalClientDataJsonGzipKb once capped
      const capRemoved = structuredClone(ratcheted.nextBudgets);
      delete capRemoved.bundle.maxTotalClientDataJsonGzipKb;
      expect(
        detectBudgetLoosening(ratcheted.nextBudgets, capRemoved).some((v) =>
          v.includes('maxTotalClientDataJsonGzipKb'),
        ),
      ).toBe(true);

      const capRaised = structuredClone(ratcheted.nextBudgets);
      capRaised.bundle.maxTotalClientDataJsonGzipKb =
        (ratcheted.nextBudgets.bundle.maxTotalClientDataJsonGzipKb ?? 100) + 50;
      expect(
        detectBudgetLoosening(ratcheted.nextBudgets, capRaised).some((v) =>
          v.includes('maxTotalClientDataJsonGzipKb'),
        ),
      ).toBe(true);

      // 4. Ratchet refuses to tighten budgets from reports with failing static/security/hygiene invariants
      const invalidSchemaReport: EngineeringReport = structuredClone(compliantReport);
      invalidSchemaReport.staticAudit.editorialSchemasValid = false;
      expect(computeRatchetedBudgets(uncappedBudgets, invalidSchemaReport).changed).toBe(false);

      const unguardedApiReport: EngineeringReport = structuredClone(compliantReport);
      unguardedApiReport.staticAudit.routeInventory.unguardedMutationApis = ['/api/unguarded'];
      expect(computeRatchetedBudgets(uncappedBudgets, unguardedApiReport).changed).toBe(false);

      const focusedTestReport: EngineeringReport = structuredClone(compliantReport);
      focusedTestReport.staticAudit.codeHygiene.focusedTestCount = 1;
      expect(computeRatchetedBudgets(uncappedBudgets, focusedTestReport).changed).toBe(false);

      // Stale pipeline RSI report does not ratchet minPipelineHealthScore
      const stalePipeReport: EngineeringReport = structuredClone(compliantReport);
      stalePipeReport.staticAudit.subDomainRsi.pipelineRsi.ageDays = 30;
      const stalePipeRatchet = computeRatchetedBudgets(uncappedBudgets, stalePipeReport, '2026-12-11');
      expect(
        stalePipeRatchet.changes.some((c) => c.field === 'rsi.minPipelineHealthScore'),
      ).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('per-handler AST API audit, expanded .skip.each/.only.each anti-Goodhart, and 401 no-store prod probe (RSI Cycle 29)', async () => {
    const dir = createSyntheticCleanRepo();
    try {
      // File with guarded POST but unguarded DELETE + missing no-store on DELETE must be caught!
      fs.writeFileSync(
        path.join(dir, 'apps/web/src/pages/api/mixed-mutation.ts'),
        `
        import { isSameOriginMutation } from '../../lib/editor-auth.js';
        import { setNoStoreHeaders } from '../../lib/db.js';
        export const POST = async ({ request, url, locals }) => {
          const h = new Headers();
          setNoStoreHeaders(h);
          if (!isSameOriginMutation(request, url, locals)) return new Response('', { status: 403 });
          schema.safeParse({});
          return new Response('ok', { headers: h });
        };
        export const DELETE = async () => new Response('deleted');
        `,
        'utf-8',
      );
      // Re-exported alias handler without guard must also be caught!
      fs.writeFileSync(
        path.join(dir, 'apps/web/src/pages/api/reexport-mutation.ts'),
        `
        const handler = async () => new Response('ok');
        export { handler as PATCH };
        `,
        'utf-8',
      );
      // Expanded Anti-Goodhart test modifiers (.skip.each, .concurrent.only)
      fs.mkdirSync(path.join(dir, 'apps/web/tests'), { recursive: true });
      fs.writeFileSync(
        path.join(dir, 'apps/web/tests/bypass.test.ts'),
        `
        it.skip.each([1, 2])('skipped %d', () => {});
        test.concurrent.only('focused', () => {});
        `,
        'utf-8',
      );

      const audit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      expect(audit.routeInventory.unguardedMutationApis).toContain('/api/mixed-mutation');
      expect(audit.routeInventory.missingNoStoreMutationApis).toContain('/api/mixed-mutation');
      expect(audit.routeInventory.unguardedMutationApis).toContain('/api/reexport-mutation');
      expect(audit.codeHygiene.skippedTestCount).toBe(1);
      expect(audit.codeHygiene.focusedTestCount).toBe(1);

      // Prod probe rejects 401 auth responses missing Cache-Control: no-store
      const missingNoStore401Fetch: typeof fetch = async (input) => {
        const u = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
        if (u.pathname === '/api/ingest/state') {
          return new Response('Unauthorized', { status: 401 });
        }
        return new Response('Not Found', { status: 404 });
      };
      const probe = await collectProdProbe({
        baseUrl: 'https://roundfolio.net',
        fetchFn: missingNoStore401Fetch,
      });
      expect(probe.issues.some((i) => i.includes('/api/ingest/state') && i.includes('no-store'))).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('원자적 RSI 상태/예산 저장, prod-probe 잘못된 baseUrl·NaN timeout·비-200 바디 취소를 검증한다 (RSI Cycle 52)', async () => {
    const dir = createSyntheticCleanRepo();
    try {
      // 1. Atomic save leaves zero lingering .tmp files for budgets & taste
      const budgetPath = path.join(dir, 'editorial', 'app-engineering-budgets.json');
      const tastePath = path.join(dir, 'editorial', 'app-rsi-taste.json');
      saveEngineeringBudgets(DEFAULT_ENGINEERING_BUDGETS, budgetPath);
      saveAppRsiTaste(createEmptyAppTaste('2026-12-20'), tastePath);
      const editorialFiles = fs.readdirSync(path.join(dir, 'editorial'));
      expect(editorialFiles.some((f) => f.endsWith('.tmp'))).toBe(false);
      expect(editorialFiles).toContain('app-engineering-budgets.json');
      expect(editorialFiles).toContain('app-rsi-taste.json');

      // 2. collectProdProbe rejects non-HTTP(S) baseUrl without firing network requests
      let fetchCalled = false;
      const badSchemeProbe = await collectProdProbe({
        baseUrl: 'javascript:alert(1)',
        fetchFn: async () => {
          fetchCalled = true;
          return new Response('', { status: 200 });
        },
      });
      expect(fetchCalled).toBe(false);
      expect(badSchemeProbe.availabilityPct).toBe(0);
      expect(badSchemeProbe.issues[0]).toContain('Invalid prod probe baseUrl');

      // 3. collectProdProbe tolerates NaN timeoutMs and cancels unread non-200 response bodies
      let cancelled503Count = 0;
      const cancelProbe = await collectProdProbe({
        baseUrl: 'https://roundfolio.net///',
        timeoutMs: Number.NaN,
        fetchFn: async () =>
          new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(new TextEncoder().encode('Service Unavailable'));
              },
              cancel() {
                cancelled503Count += 1;
              },
            }),
            { status: 503 },
          ),
      });
      expect(cancelProbe.baseUrl).toBe('https://roundfolio.net');
      expect(cancelled503Count).toBeGreaterThan(0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('Worker AST 누수 탐지기가 getBuiltinModule·createRequire 별칭/구조분해/재할당을 차단하고 bytesToKb 비유한 입력을 방어한다 (RSI Cycle 57)', () => {
    expect(bytesToKb(Number.NaN)).toBe(0);
    expect(bytesToKb(Number.POSITIVE_INFINITY)).toBe(0);
    expect(bytesToKb(2048)).toBe(2);

    const gbmAlias = detectWorkerNodeBuiltinLeaks(
      '_worker.js/chunks/gbm.mjs',
      `const gbm = process.getBuiltinModule; const f = gbm('node:fs');`,
    );
    expect(gbmAlias.some((l) => l.includes('gbm("node:fs")'))).toBe(true);

    const destructuredGbm = detectWorkerNodeBuiltinLeaks(
      '_worker.js/chunks/dgbm.mjs',
      `const { getBuiltinModule: loadMod } = process; loadMod('node:sqlite');`,
    );
    expect(destructuredGbm.some((l) => l.includes('loadMod("node:sqlite")'))).toBe(true);

    const destructuredCreateReq = detectWorkerNodeBuiltinLeaks(
      '_worker.js/chunks/dcr.mjs',
      `const { createRequire: cr } = mod; const req = cr(import.meta.url); req('node:child_process');`,
    );
    expect(destructuredCreateReq.some((l) => l.includes('req("node:child_process")'))).toBe(true);

    const reassignedCreateReq = detectWorkerNodeBuiltinLeaks(
      '_worker.js/chunks/rcr.mjs',
      `let cr; cr = mod.createRequire; cr(import.meta.url)('node:fs');`,
    );
    expect(reassignedCreateReq.some((l) => l.includes('createRequire()("node:fs")'))).toBe(true);

    const cleanHelper = detectWorkerNodeBuiltinLeaks(
      '_worker.js/chunks/clean.mjs',
      `const note = "createRequire and getBuiltinModule docs"; export const ok = note.length;`,
    );
    expect(cleanHelper).toEqual([]);
  });

  it('Anti-Goodhart와 하드 게이트가 NaN 임계값/점수 우회를 차단하고 정적 AST가 모듈 재수출·다단계 $ 헬퍼를 추적한다 (RSI Cycle 60)', async () => {
    // 1. NaN budget thresholds must be flagged by detectBudgetLoosening
    const nanBudgets = structuredClone(DEFAULT_ENGINEERING_BUDGETS);
    nanBudgets.bundle.maxTotalClientJsGzipKb = Number.NaN;
    nanBudgets.rsi.minEngineeringScore = Number.NaN;
    const violations = detectBudgetLoosening(DEFAULT_ENGINEERING_BUDGETS, nanBudgets);
    expect(violations.some((v) => v.includes('maxTotalClientJsGzipKb'))).toBe(true);
    expect(violations.some((v) => v.includes('minEngineeringScore'))).toBe(true);

    // 2. Static API audit catches cross-module `export { POST } from './other.js'`
    //    AND resolves multi-hop `$guard` local helpers accurately
    const dir = createSyntheticCleanRepo();
    try {
      fs.writeFileSync(
        path.join(dir, 'apps/web/src/pages/api/reexport-ext.ts'),
        `export { POST } from './somewhere.js';\n`,
        'utf-8',
      );
      fs.writeFileSync(
        path.join(dir, 'apps/web/src/pages/api/multihop-dollar.ts'),
        `
        import { isSameOriginMutation } from '../../lib/editor-auth.js';
        import { setNoStoreHeaders } from '../../lib/db.js';
        function $innerGuard(req: Request, url: URL, locals: unknown) {
          const h = new Headers();
          setNoStoreHeaders(h);
          if (!isSameOriginMutation(req, url, locals as never)) return null;
          schema.safeParse({});
          return h;
        }
        function handleMutation(req: Request, url: URL, locals: unknown) {
          return $innerGuard(req, url, locals);
        }
        export const POST = async ({ request, url, locals }: { request: Request; url: URL; locals: unknown }) => {
          const h = handleMutation(request, url, locals);
          return new Response('ok', { headers: h ?? undefined });
        };
        `,
        'utf-8',
      );

      const audit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      expect(audit.routeInventory.unguardedMutationApis).toContain('/api/reexport-ext');
      expect(audit.routeInventory.unguardedMutationApis).not.toContain('/api/multihop-dollar');
      expect(audit.routeInventory.missingNoStoreMutationApis).not.toContain('/api/multihop-dollar');

      // 3. Hard gates reject NaN totalScore, coreLocalScore, and live availabilityPct
      const report = await evaluateAppEngineering({
        repoRoot: dir,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });
      const nanReport = structuredClone(report);
      nanReport.score.totalScore = Number.NaN;
      nanReport.score.coreLocalScore = Number.NaN;
      nanReport.prodProbe.mode = 'live';
      nanReport.prodProbe.availabilityPct = Number.NaN;
      const gateRes = await runAppHardGates({ report: nanReport });
      expect(gateRes.passed).toBe(false);
      expect(gateRes.gates.find((g) => g.name === 'score_floor')?.passed).toBe(false);
      expect(gateRes.gates.find((g) => g.name === 'live_prod_probe')?.passed).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('손상된 app-rsi-taste.json과 investor-life 진단 JSON을 안전 실패 처리하고, prod-probe 자격증명 URL·극단 타임아웃·홈 실패 시 누락 헤더 보고를 강제한다 (RSI Cycle 70)', async () => {
    // 1. collectProdProbe rejects credential-embedded baseUrl (without echoing secret), clamps >32-bit timeoutMs,
    //    and reports all security headers missing when GET / fails
    const credProbe = await collectProdProbe({
      baseUrl: 'https://admin:supersecret@roundfolio.net',
      fetchFn: async () => new Response('', { status: 200 }),
    });
    expect(credProbe.availabilityPct).toBe(0);
    expect(credProbe.baseUrl).not.toContain('supersecret');
    expect(credProbe.issues[0]).not.toContain('supersecret');
    expect(credProbe.issues[0]).toContain('Embedded credentials');

    const downProbe = await collectProdProbe({
      baseUrl: 'https://roundfolio.net',
      timeoutMs: 1e15,
      fetchFn: async () => new Response('down', { status: 503 }),
    });
    expect(downProbe.securityHeadersMissing).toContain('strict-transport-security');
    expect(downProbe.securityHeadersMissing).toContain('x-content-type-options');

    const dir = createSyntheticCleanRepo();
    try {
      // 2. Corrupt investor-life latest-diagnosis.json (invalid score/timestamp) triggers editorialSchemaErrors
      fs.writeFileSync(
        path.join(dir, 'editorial', 'investor-life-reports', 'latest-diagnosis.json'),
        JSON.stringify({ generatedAt: 'not-a-date', fitness: { totalScore: 999 } }),
        'utf-8',
      );
      const corruptIlAudit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      expect(corruptIlAudit.editorialSchemasValid).toBe(false);
      expect(
        corruptIlAudit.editorialSchemaErrors.some((e) => e.includes('investor-life latest-diagnosis.json')),
      ).toBe(true);

      // 3. Pre-existing corrupt app-rsi-taste.json fails editorial_schemas gracefully without crashing runCycleCommand
      const tastePath = path.join(dir, 'editorial', 'app-rsi-taste.json');
      fs.writeFileSync(tastePath, '{corrupt-taste-json', 'utf-8');
      const cycleRes = await runCycleCommand({
        repoRoot: dir,
        offline: true,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
        summaryFile: '   ',
      });
      expect(cycleRes.passed).toBe(false);
      expect(cycleRes.rolledBack).toBe(true);
      expect(cycleRes.cycleRecorded).toBe(false);
      expect(cycleRes.gates.gates.find((g) => g.name === 'editorial_schemas')?.passed).toBe(false);
      // Original corrupt file preserved untouched after rollback
      expect(fs.readFileSync(tastePath, 'utf-8')).toBe('{corrupt-taste-json');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('prod-probe 역순 SEO 속성·깨진 JSON·공백 URL, CSI ? ANSI 제거, UTF-16 escapeMdCell, 빈 보안 헤더, proposer 시크릿 마스킹, ratchet 원자적 일관성을 검증한다 (RSI Cycle 76)', async () => {
    // 1. stripAnsi handles private-mode CSI cursor escapes; escapeMdCell is UTF-16 surrogate-safe
    expect(stripAnsi('\x1b[?25lPASS\x1b[?25h')).toBe('PASS');
    expect(escapeMdCell('abc🚀def', 5)).toBe('abc…');
    expect(escapeMdCell('hello | world', 0)).toBe('h…');

    // 2. collectProdProbe rejects whitespace baseUrl, accepts reversed meta/canonical attributes, and catches malformed JSON
    const wsProbe = await collectProdProbe({
      baseUrl: 'https://roundfolio.net /bad',
      fetchFn: async () => new Response('', { status: 200 }),
    });
    expect(wsProbe.availabilityPct).toBe(0);
    expect(wsProbe.issues[0]).toContain('whitespace');

    const jsonAndSeoProbe = await collectProdProbe({
      baseUrl: 'https://roundfolio.net',
      fetchFn: async (input) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const u = new URL(url);
        if (u.pathname === '/admin' || u.pathname === '/api/admin/texts' || u.pathname === '/companies/global/openai') {
          return new Response('Not Found', { status: 404 });
        }
        if (u.pathname.startsWith('/api/ingest/') || u.pathname === '/api/investor-life/telemetry') {
          return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });
        }
        if (u.pathname === '/robots.txt') return new Response('Disallow: /api/', { status: 200 });
        if (u.pathname === '/sitemap.xml') return new Response('<urlset><url><loc>https://roundfolio.net/</loc></url></urlset>', { status: 200 });
        if (u.pathname === '/rss.xml') return new Response('<rss></rss>', { status: 200 });
        if (u.pathname === '/api/market-pulse') {
          // Contains `"items"` marker text but is NOT valid JSON
          return new Response('<html>error "items"</html>', { status: 200 });
        }
        if (u.pathname.startsWith('/api/tools/ranking')) return new Response(JSON.stringify({ strategies: [] }), { status: 200 });
        if (u.pathname.startsWith('/api/')) return new Response(JSON.stringify({ items: [] }), { status: 200 });
        // Reversed attribute order: content before name, href before rel
        return new Response(
          `<html lang="ko"><head><title>R</title><meta content="Desc" name="description"/><link href="https://roundfolio.net/" rel="canonical"/><meta property="og:title" content="R"/><script type="application/ld+json">{}</script></head><body>signature-donut</body></html>`,
          { status: 200 },
        );
      },
    });
    const homeCheck = jsonAndSeoProbe.routeChecks.find((r) => r.path === '/');
    expect(homeCheck?.ok).toBe(true);
    expect(homeCheck?.seoIssues).toEqual([]);
    const pulseCheck = jsonAndSeoProbe.routeChecks.find((r) => r.path === '/api/market-pulse');
    expect(pulseCheck?.ok).toBe(false);
    expect(pulseCheck?.seoIssues).toContain('Invalid JSON response body');

    // 3. collectStaticAudit rejects empty security header value and reports only unvalidated body method
    const dir = createSyntheticCleanRepo();
    try {
      fs.writeFileSync(
        path.join(dir, 'apps/web/public/_headers'),
        '/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options:\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=()\n',
        'utf-8',
      );
      fs.writeFileSync(
        path.join(dir, 'apps/web/src/pages/api/mixed-body.ts'),
        `export const POST = async (ctx: any) => { if (!isSameOriginMutation(ctx.request)) return new Response('', { status: 403 }); const p = schema.safeParse({}); setNoStoreHeaders(ctx.responseHeaders); return new Response(String(p)); };
export const PUT = async (ctx: any) => { if (!isSameOriginMutation(ctx.request)) return new Response('', { status: 403 }); setNoStoreHeaders(ctx.responseHeaders); return new Response('ok'); };\n`,
        'utf-8',
      );
      const audit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      expect(audit.securityHeaders.missingRecommendedHeaders).toContain('x-frame-options');
      const mixedApi = audit.routeInventory.apiEndpoints.find((a) => a.route === '/api/mixed-body');
      expect(mixedApi?.hasSchemaValidation).toBe(false);
      expect(mixedApi?.issues.some((i) => i.includes('(PUT)') && !i.includes('POST'))).toBe(true);

      // 4. GeminiWithWorkersAiAppProposer redacts reflected API key and rejects percent-encoded model
      const report = await evaluateAppEngineering({
        repoRoot: dir,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });
      const secretProposer = new GeminiWithWorkersAiAppProposer({
        geminiApiKey: 'app-rsi-secret-key-999',
        timeoutMs: 1e15,
        allowDeterministicFallback: false,
        fetchFn: async () => new Response('Bad key app-rsi-secret-key-999', { status: 401 }),
      });
      await expect(
        secretProposer.propose({ report, taste: createEmptyAppTaste() }),
      ).rejects.toThrow(/Gemini API error \(401\): Bad key \*\*\*/);

      const badCfModelProposer = new GeminiWithWorkersAiAppProposer({
        geminiApiKey: '   ',
        cloudflareAccountId: 'acct',
        cloudflareWorkersAiToken: 'tok-secret-12345',
        cloudflareWorkersAiModel: '@cf/meta/%2e%2e/bad',
        allowDeterministicFallback: false,
        fetchFn: async () => new Response('{}', { status: 200 }),
      });
      await expect(
        badCfModelProposer.propose({ report, taste: createEmptyAppTaste() }),
      ).rejects.toThrow(/Invalid Cloudflare Workers AI model/);

      // 5. runRatchetCommand keeps budgets untouched when app-rsi-taste.json is corrupt
      const budgetsPath = path.join(dir, 'editorial/app-engineering-budgets.json');
      const tastePath = path.join(dir, 'editorial/app-rsi-taste.json');
      const cleanDir = createSyntheticCleanRepo();
      try {
        const cleanReport = await evaluateAppEngineering({
          repoRoot: cleanDir,
          qualityOptions: { runner: createPassingCommandRunner() },
          prodOptions: { offline: true },
        });
        const beforeBudgetsRaw = fs.readFileSync(budgetsPath, 'utf-8');
        fs.writeFileSync(tastePath, '{corrupt-taste', 'utf-8');
        expect(() =>
          runRatchetCommand({ repoRoot: dir, apply: true, reportOverride: cleanReport }),
        ).toThrow();
        expect(fs.readFileSync(budgetsPath, 'utf-8')).toBe(beforeBudgetsRaw);
      } finally {
        fs.rmSync(cleanDir, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('hardens RSI harness: Windows hint paths, zero-test rejection, dynamic _blank/skipIf detection, non-object JSON guards, NUL summary path, and fatal secret redaction (RSI Cycle 90)', () => {
    // 1. extractAstroHintFiles handles Windows backslashes
    expect(
      extractAstroHintFiles(
        'src\\pages\\index.astro:12:4 - hint ts(6133): unused\nsrc/components/Foo.tsx:5:2 - warning ts(1): warn',
      ),
    ).toEqual(['apps/web/src/components/Foo.tsx', 'apps/web/src/pages/index.astro']);

    // 2. collectQualityGates rejects exit 0 when 0 tests ran (anti-false-PASS) and keeps surrogate-safe tail excerpts
    const zeroTestGates = collectQualityGates({
      skipLint: true,
      skipBuild: true,
      skipTypecheck: true,
      runner: () => ({
        exitCode: 0,
        stdout: ' Test Files  0 passed (0)\n      Tests  0 passed (0)\n',
        stderr: '',
        durationMs: 10,
      }),
    });
    expect(zeroTestGates.unitTests.status).toBe('failed');

    const emojiFailGates = collectQualityGates({
      skipBuild: true,
      skipTypecheck: true,
      skipTests: true,
      runner: () => ({
        exitCode: 1,
        stdout: `${'🚀'.repeat(400)}fail-tail`,
        stderr: '',
        durationMs: 10,
      }),
    });
    expect(emojiFailGates.lint.status).toBe('failed');
    expect(emojiFailGates.lint.errorExcerpt?.isWellFormed()).toBe(true);

    // 3. Static audit detects JSX target={"_blank"}, href-with-noopener bypass, skipIf/fails, and non-object sub-domain diagnosis JSON
    const dir = createSyntheticCleanRepo();
    try {
      fs.mkdirSync(path.join(dir, 'apps/web/src/components'), { recursive: true });
      fs.writeFileSync(
        path.join(dir, 'apps/web/src/components/UnsafeLinks.tsx'),
        `export function UnsafeLinks() {
  return (
    <div>
      <a href="https://example.com/noopener" target="_blank">spoofed</a>
      <a href="https://example.com" target={"_blank"}>jsx-blank</a>
      <a href="https://example.com" target="_blank" rel={"noopener noreferrer"}>safe</a>
    </div>
  );
}\n`,
        'utf-8',
      );
      fs.mkdirSync(path.join(dir, 'apps/web/tests'), { recursive: true });
      fs.writeFileSync(
        path.join(dir, 'apps/web/tests/sneaky-skip.test.ts'),
        `import { it, test } from 'vitest';
it.skipIf(true)('conditionally skipped', () => {});
test.fails('expected fail', () => {});\n`,
        'utf-8',
      );
      const ilDiagPath = path.join(dir, 'editorial/investor-life-reports/latest-diagnosis.json');
      fs.mkdirSync(path.dirname(ilDiagPath), { recursive: true });
      fs.writeFileSync(ilDiagPath, 'null', 'utf-8');

      const pipeDiagPath = path.join(dir, 'editorial/pipeline-reports/latest-diagnosis.json');
      fs.mkdirSync(path.dirname(pipeDiagPath), { recursive: true });
      fs.writeFileSync(pipeDiagPath, '[]', 'utf-8');

      const audit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      expect(audit.a11yAndDesign.unsafeBlankTargets).toHaveLength(2);
      expect(audit.codeHygiene.skippedTestCount).toBe(2);
      expect(audit.editorialSchemasValid).toBe(false);
      expect(audit.editorialSchemaErrors.some((e) => e.includes('expected a JSON object root'))).toBe(
        true,
      );

      // 4. NUL byte in appendSummaryFile is ignored cleanly, and isValidEngineeringReport rejects arrays & invalid modes
      expect(() => appendSummaryFile(`${dir}\0/bad.md`, '# test')).not.toThrow();
      expect(isValidEngineeringReport([])).toBe(false);
      expect(
        isValidEngineeringReport({
          score: { totalScore: 100, evaluationMode: 'bogus', coreLocalScore: 100 },
          budgets: DEFAULT_ENGINEERING_BUDGETS,
        }),
      ).toBe(false);

      // 5. Fatal CLI secret redactor strips key=, Bearer tokens, and env secrets
      const prevGem = process.env.GEMINI_API_KEY;
      process.env.GEMINI_API_KEY = 'super-secret-gemini-90';
      try {
        const redacted = redactFatalCliMessage(
          'POST https://x?key=abc123 Authorization: Bearer tok_987654321 err super-secret-gemini-90',
        );
        expect(redacted).not.toContain('abc123');
        expect(redacted).not.toContain('tok_987654321');
        expect(redacted).not.toContain('super-secret-gemini-90');
      } finally {
        if (prevGem === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevGem;
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('hardens app-rsi proposer, fatal CLI redactor, prod-probe, parsers, lexers, and directory/file guards (Cycle 99)', async () => {
    const dir = createSyntheticCleanRepo();
    try {
      const report = await evaluateAppEngineering({
        repoRoot: dir,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });
      const taste = createEmptyAppTaste('2026-12-20');

      // 1. Proposer lone-surrogate secret, CRLF API key, Workers AI network redaction, null JSON, locked stream
      const loneGemKey = 'app-gem-\uD800-99';
      const loneProposer = new GeminiWithWorkersAiAppProposer({
        geminiApiKey: loneGemKey,
        allowDeterministicFallback: false,
        fetchFn: async () => {
          throw new Error(`timeout ${loneGemKey} x-goog-api-key: secret_hdr_99`);
        },
      });
      try {
        await loneProposer.propose({ report, taste });
        expect.unreachable('should reject');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        expect(msg).not.toContain(loneGemKey);
        expect(msg).not.toContain('secret_hdr_99');
      }

      const crlfProposer = new GeminiWithWorkersAiAppProposer({
        geminiApiKey: 'key\r\nbad',
        allowDeterministicFallback: false,
        fetchFn: async () => new Response('{}', { status: 200 }),
      });
      await expect(crlfProposer.propose({ report, taste })).rejects.toThrow(/Invalid Gemini API key/);

      const cfNetProposer = new GeminiWithWorkersAiAppProposer({
        geminiApiKey: '',
        cloudflareAccountId: 'acct-app-99',
        cloudflareWorkersAiToken: 'cf_app+tok/99',
        allowDeterministicFallback: false,
        fetchFn: async () => {
          throw new Error('network cf_app+tok/99 cf_app%2Btok%2F99');
        },
      });
      try {
        await cfNetProposer.propose({ report, taste });
        expect.unreachable('should reject');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        expect(msg).not.toContain('cf_app+tok/99');
        expect(msg).not.toContain('cf_app%2Btok%2F99');
      }

      const cfNull = new GeminiWithWorkersAiAppProposer({
        geminiApiKey: '',
        cloudflareAccountId: 'acct-app-99',
        cloudflareWorkersAiToken: 'cf-null-99',
        allowDeterministicFallback: false,
        fetchFn: async () => new Response('null', { status: 200 }),
      });
      await expect(cfNull.propose({ report, taste })).rejects.toThrow(/empty response payload/);

      const lockedRes = new Response('{}', { status: 200 });
      const rdr = lockedRes.body!.getReader();
      try {
        const lockedAppProposer = new GeminiWithWorkersAiAppProposer({
          geminiApiKey: '',
          cloudflareAccountId: 'acct-app-99',
          cloudflareWorkersAiToken: 'cf-lock-99',
          allowDeterministicFallback: false,
          fetchFn: async () => lockedRes,
        });
        await expect(lockedAppProposer.propose({ report, taste })).rejects.toThrow(/already locked/);
      } finally {
        rdr.releaseLock();
      }

      // 2. redactFatalCliMessage redacts CLOUDFLARE_WORKERS_AI_TOKEN (raw + encoded), x-goog-api-key, lone surrogate env, non-string
      const msg = redactFatalCliMessage(
        'boom cf_worker+ai/99 cf_worker%2Bai%2F99 finn_\uD800_99 x-goog-api-key: hdr_99',
        {
          CLOUDFLARE_WORKERS_AI_TOKEN: 'cf_worker+ai/99',
          FINNHUB_API_KEY: 'finn_\uD800_99',
        },
      );
      expect(msg).not.toContain('cf_worker+ai/99');
      expect(msg).not.toContain('cf_worker%2Bai%2F99');
      expect(msg).not.toContain('finn_\uD800_99');
      expect(msg).not.toContain('hdr_99');
      expect(redactFatalCliMessage(undefined as unknown as string)).toBe('');

      // 3. collectProdProbe rejects lone-surrogate baseUrl, flags whitespace-only <title>, supports attributed <title> & locked body
      const badSurrogateProbe = await collectProdProbe({ baseUrl: 'https://example.com/\uD800' });
      expect(badSurrogateProbe.availabilityPct).toBe(0);
      expect(badSurrogateProbe.issues[0]).toMatch(/surrogate/i);

      const lockedProbeRes = new Response('<html lang="ko"></html>', { status: 200 });
      const probeReader = lockedProbeRes.body!.getReader();
      try {
        const probeRes = await collectProdProbe({
          baseUrl: 'https://roundfolio.net',
          fetchFn: async (input) => {
            const url = String(input);
            if (url.endsWith('/about')) {
              return new Response(
                '<html lang="ko"><head><title>   </title><meta name="description" content="desc"><link rel="canonical" href="https://roundfolio.net/about"><meta property="og:title" content="About"></head></html>',
                { status: 200 },
              );
            }
            if (url.endsWith('/privacy')) {
              return lockedProbeRes;
            }
            if (url.endsWith('/sitemap.xml')) {
              return new Response('<urlset><url lang="ko"><loc>https://roundfolio.net/</loc></url></urlset>', {
                status: 200,
              });
            }
            return new Response(
              '<html lang="ko"><head><title data-astro>라운드</title><meta name="description" content="desc"><link rel="canonical" href="https://roundfolio.net/"><meta property="og:title" content="라운드"><script type="application/ld+json">{}</script></head><body>signature-donut</body></html>',
              { status: 200 },
            );
          },
        });
        const aboutCheck = probeRes.routeChecks.find((r) => r.path === '/about');
        expect(aboutCheck?.seoIssues).toContain('Missing non-empty <title>');
        const homeCheck = probeRes.routeChecks.find((r) => r.path === '/');
        expect(homeCheck?.seoIssues).toEqual([]);
        const privacyCheck = probeRes.routeChecks.find((r) => r.path === '/privacy');
        expect(privacyCheck?.ok).toBe(false);
        expect(privacyCheck?.error).toMatch(/already locked/);
        expect(probeRes.sitemapUrlCount).toBe(1);
      } finally {
        probeReader.releaseLock();
      }

      // 4. Standalone CR line endings & non-string guards in parsers and lexers
      expect(stripAnsi(null as unknown as string)).toBe('');
      expect(parseVitestSummary('Test Files  2 passed (2)\rTests  10 passed (10)')).toEqual({
        testFilesPassed: 2,
        testFilesFailed: 0,
        testsPassed: 10,
        testsFailed: 0,
        testsSkipped: 0,
      });
      expect(parsePlaywrightSummary('running...\r  7 passed (4.2s)\r  1 failed')).toEqual({
        testsPassed: 7,
        testsFailed: 1,
        testsSkipped: 0,
      });
      expect(extractAstroHintFiles('src/pages/index.astro:12:3 - hint ts(6385)\rsrc/a.ts:1:1 - warning')).toEqual([
        'apps/web/src/a.ts',
        'apps/web/src/pages/index.astro',
      ]);

      const crAstro = '---\rconst x = 1;\r---\r<div set:html={rawHtml}></div>';
      const split = splitAstroFile(crAstro);
      expect(split.frontmatterBody).toBe('const x = 1;');
      expect(extractSetHtmlAttributes(split.markupOnly)[0]?.line).toBe(4);
      expect(extractOpeningTags('line1\r<button>ok</button>', 'button')[0]?.line).toBe(2);
      expect(isSafeAstroSetHtmlExpr(null as unknown as string, true)).toBe(false);
      expect(
        blankRangesPreservingNewlines('abcdef', [
          { pos: 1, end: 4 },
          { pos: 1, end: 2 },
        ]),
      ).toBe('a   ef');

      // 5. collectBundleAudit treats file-instead-of-directory distDir cleanly; auditMigrations ignores *.sql directories
      const fakeDistFile = path.join(dir, 'not-a-dir-dist');
      fs.writeFileSync(fakeDistFile, 'x', 'utf-8');
      const fileDistAudit = collectBundleAudit(DEFAULT_ENGINEERING_BUDGETS, {
        repoRoot: dir,
        distDir: fakeDistFile,
      });
      expect(fileDistAudit.available).toBe(false);

      fs.mkdirSync(path.join(dir, 'apps/web/migrations/0099_bogus_dir.sql'), { recursive: true });
      const staticAuditRes = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      expect(staticAuditRes.migrations.monotonic).toBe(true);

      // 6. escapeMdCell & appendAppCycleHistory malformed input guards
      expect(escapeMdCell('a\rb|c')).toBe('a b\\|c');
      expect(escapeMdCell(null as unknown as string)).toBe('');
      const updatedTaste = appendAppCycleHistory(taste, {
        timestamp: 'bad',
        mode: 'verify',
        domain: 'app_wide',
        beforeScore: 100,
        afterScore: 100,
        accepted: true,
        summary: 'malformed ts guard',
      });
      expect(updatedTaste.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('Cycle 114: app-rsi 전 모듈이 nullish·NaN·-0·비배열·비정상 JSON 페이로드에서 크래시 없이 안전하게 방어한다', async () => {
    // 1. budgets.ts: detectBudgetLoosening nullish & computeRatchetedBudgets NaN/Infinity/nullish
    expect(
      detectBudgetLoosening(
        null as unknown as EngineeringBudgets,
        DEFAULT_ENGINEERING_BUDGETS,
      ),
    ).toEqual(['Budget loosened: missing or malformed baseline/candidate budget object']);
    const nullRatchet = computeRatchetedBudgets(
      DEFAULT_ENGINEERING_BUDGETS,
      null as unknown as EngineeringReport,
    );
    expect(nullRatchet.changed).toBe(false);

    // 2. taste.ts: recordAppFeedback, appendAppCycleHistory (-0 normalization + non-string ts), formatAppTasteForPrompt
    const fbNull = recordAppFeedback(null as unknown as ReturnType<typeof createEmptyAppTaste>, {
      decision: 'accept',
      domain: 'app_wide',
      axis: null as unknown as string,
      note: '안전 가드',
    });
    expect(fbNull.action).toBe('hypothesis_recorded');
    const negZeroCycle = appendAppCycleHistory(
      { ...createEmptyAppTaste(), cycleHistory: null as unknown as [] },
      {
        timestamp: null as unknown as string,
        mode: 'verify',
        domain: 'app_wide',
        beforeScore: 100,
        afterScore: 99.9999,
        accepted: true,
        summary: 'negative zero guard',
      },
    );
    expect(Object.is(negZeroCycle.cycleHistory[0]?.delta, -0)).toBe(false);
    expect(negZeroCycle.cycleHistory[0]?.delta).toBe(0);
    expect(formatAppTasteForPrompt(null as unknown as ReturnType<typeof createEmptyAppTaste>)).toBe('');

    // 3. cli.ts: parseArgMap / hasBoolFlag / redactFatalCliMessage nullish guards
    const emptyArgs = parseArgMap(null as unknown as string[]);
    expect(emptyArgs.flags.size).toBe(0);
    expect(emptyArgs.values.size).toBe(0);
    const mixedArgs = parseArgMap([null as unknown as string, '--offline', '--domain', 'tools']);
    expect(hasBoolFlag(mixedArgs.flags, mixedArgs.values, 'offline')).toBe(true);
    expect(hasBoolFlag(null as unknown as Set<string>, null as unknown as Map<string, string>, 'offline')).toBe(false);
    expect(redactFatalCliMessage('Authorization: Bearer secret12345', null as unknown as Record<string, string>)).toContain('Bearer ***');

    // 4. bundle-audit.ts & lexers: bytesToKb -0, detectWorkerNodeBuiltinLeaks non-string, blankRanges invalid, stripTsxComments / extractTsStringLiterals / skipJsStringOrComment
    expect(Object.is(bytesToKb(-0.01), -0)).toBe(false);
    expect(bytesToKb(-0.01)).toBe(0);
    expect(detectWorkerNodeBuiltinLeaks(null as unknown as string, null as unknown as string)).toEqual([]);
    expect(stripTsxComments(null as unknown as string)).toBe('');
    expect(extractTsStringLiterals(null as unknown as string)).toEqual([]);
    expect(skipJsStringOrComment(null as unknown as string, 0)).toBe(0);
    expect(skipJsStringOrComment('abc', Number.NaN)).toBe(0);
    expect(
      blankRangesPreservingNewlines('abcdef', [
        null as unknown as { pos: number; end: number },
        { pos: Number.NaN, end: 2 },
        { pos: 1, end: 3 },
      ]),
    ).toBe('a  def');

    // 5. evaluator.ts, analysis.ts, reporter.ts, cycle.ts, proposer.ts: NaN bottleneck detection, -0 delta, malformed report & Gemini non-array parts
    const dir = createSyntheticCleanRepo();
    try {
      const report = await evaluateAppEngineering({
        repoRoot: dir,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });

      // isValidEngineeringReport rejects missing git/prodProbe/axes
      const missingProd = structuredClone(report) as unknown as Record<string, unknown>;
      delete missingProd.prodProbe;
      expect(isValidEngineeringReport(missingProd)).toBe(false);

      // NaN pipeline RSI healthScore & ageDays must trigger bottlenecks AND score degradation
      const nanPipeReport = structuredClone(report);
      nanPipeReport.staticAudit.subDomainRsi.pipelineRsi = {
        reportPresent: true,
        generatedAt: new Date().toISOString(),
        ageDays: Number.NaN,
        healthScore: Number.NaN,
        bottleneckCount: 0,
        goldenAccuracyPct: 100,
        styleRecallPct: 100,
        promptWritingChoiceSharePct: 50,
        pendingEditLogCount: 0,
        cycleCount: 1,
      };
      nanPipeReport.prodProbe = {
        ...nanPipeReport.prodProbe,
        mode: 'live',
        availabilityPct: Number.NaN,
        issues: ['probe failed'],
      };
      const nanBottlenecks = extractEngineeringBottlenecks({
        budgets: nanPipeReport.budgets,
        qualityGates: nanPipeReport.qualityGates,
        bundle: nanPipeReport.bundle,
        staticAudit: nanPipeReport.staticAudit,
        prodProbe: nanPipeReport.prodProbe,
      });
      expect(nanBottlenecks.some((b) => b.id === 'rsi_pipeline_health_below_budget')).toBe(true);
      expect(nanBottlenecks.some((b) => b.id === 'rsi_pipeline_report_stale')).toBe(true);
      expect(nanBottlenecks.find((b) => b.id === 'prod_live_probe_issues')?.severity).toBe('critical');
      const nanScore = computeEngineeringScore({
        budgets: nanPipeReport.budgets,
        qualityGates: nanPipeReport.qualityGates,
        bundle: nanPipeReport.bundle,
        staticAudit: nanPipeReport.staticAudit,
        prodProbe: nanPipeReport.prodProbe,
      });
      expect(Number.isFinite(nanScore.totalScore)).toBe(true);

      // computeDeltaFromPrevious non-array guard + -0 normalization
      expect(
        computeDeltaFromPrevious(
          {
            score: report.score,
            bundle: report.bundle,
            staticAudit: report.staticAudit,
            qualityGates: report.qualityGates,
            topBottlenecks: report.topBottlenecks,
          },
          null as unknown as EngineeringHistoryEntry[],
        ),
      ).toBeNull();
      const prevEntry = createHistoryEntry(report);
      prevEntry.totalScore = report.score.totalScore + 0.0001;
      const tinyDelta = computeDeltaFromPrevious(
        {
          score: report.score,
          bundle: report.bundle,
          staticAudit: report.staticAudit,
          qualityGates: report.qualityGates,
          topBottlenecks: report.topBottlenecks,
        },
        [prevEntry],
      );
      expect(Object.is(tinyDelta?.scoreDelta, -0)).toBe(false);
      expect(tinyDelta?.scoreDelta).toBe(0);

      // reporter.ts fmtDelta NaN & non-array history guard
      const nanDeltaReport = structuredClone(report);
      nanDeltaReport.deltaFromPrevious = {
        previousTimestamp: null as unknown as string,
        previousCommitSha: null,
        previousEvaluationMode: report.score.evaluationMode,
        modeComparable: true,
        scoreDelta: Number.NaN,
        coreLocalScoreDelta: Number.POSITIVE_INFINITY,
        clientJsGzipKbDelta: -0,
        workerGzipKbDelta: 0,
        suppressionDelta: 0,
        bottleneckDelta: 0,
        testsPassedDelta: 0,
      };
      const mdWithNan = formatEngineeringReportMarkdown(
        nanDeltaReport,
        null as unknown as EngineeringHistoryEntry[],
      );
      expect(mdWithNan).toContain('종합 점수 비교 없음');
      expect(mdWithNan).not.toContain('NaN');

      // proposer.ts: Gemini returning non-array `parts` gracefully falls back to deterministic proposer
      const weirdGemini = new GeminiWithWorkersAiAppProposer({
        geminiApiKey: 'fake-key-123456',
        allowDeterministicFallback: true,
        fetchFn: async () =>
          new Response(
            JSON.stringify({ candidates: [{ content: { parts: { malformed: true } } }] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      });
      const fallbackRes = await weirdGemini.propose({
        report,
        taste: createEmptyAppTaste(),
        repoRoot: dir,
      });
      expect(fallbackRes.provider).toBe('deterministic');
      expect(fallbackRes.fallbackUsed).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('실서버 시장 데이터 신선도·PER 누락 경고와 동결된 investor-life 14일 만료 면제를 정확히 평가한다', () => {
    const nowMs = Date.parse('2026-12-22T12:00:00.000Z');

    // 1. Healthy 9 sectors (all FWD+TTM PER present) + 10 market-pulse items -> 0 warnings
    const healthySf = {
      items: Array.from({ length: 9 }, (_, i) => ({
        ticker: `XL${i}`,
        valuation: { forwardPe: 18.5, trailingPe: 21.2 },
      })),
      fetchedAt: '2026-12-22T11:30:00.000Z',
      stale: false,
    };
    const healthyMp = {
      items: Array.from({ length: 10 }, (_, i) => ({ id: `m${i}` })),
      fetchedAt: '2026-12-22T11:45:00.000Z',
      stale: false,
    };
    const okHealth = evaluateProdMarketDataHealth(healthySf, healthyMp, nowMs);
    expect(okHealth).not.toBeNull();
    expect(okHealth?.warnings).toEqual([]);
    expect(okHealth?.forwardPeCount).toBe(9);
    expect(okHealth?.trailingPeCount).toBe(9);

    // 1b. Transient SWR stale (< 2h old) must NOT trigger a false alarm
    const swrSf = { ...healthySf, stale: true, fetchedAt: '2026-12-22T11:40:00.000Z' };
    const swrMp = { ...healthyMp, stale: true, fetchedAt: '2026-12-22T11:45:00.000Z' };
    const swrHealth = evaluateProdMarketDataHealth(swrSf, swrMp, nowMs);
    expect(swrHealth?.warnings).toEqual([]);

    // 2. Degraded snapshot: stale=true, >24h old, missing Forward PER -> clear alerts surfaced
    const degradedSf = {
      items: Array.from({ length: 8 }, (_, i) => ({
        ticker: `XL${i}`,
        valuation: { forwardPe: i < 4 ? 19.0 : null, trailingPe: 20.5 },
      })),
      fetchedAt: '2026-12-20T08:00:00.000Z',
      stale: true,
    };
    const degradedHealth = evaluateProdMarketDataHealth(degradedSf, healthyMp, nowMs);
    expect(degradedHealth).not.toBeNull();
    expect(degradedHealth!.warnings.some((w) => w.includes('섹터 수 부족'))).toBe(true);
    expect(degradedHealth!.warnings.some((w) => w.includes('stale'))).toBe(true);
    expect(degradedHealth!.warnings.some((w) => w.includes('갱신 지연'))).toBe(true);
    expect(degradedHealth!.warnings.some((w) => w.includes('Forward PER 누락'))).toBe(true);

    // 3. Frozen investor-life skips 14-day report age penalty while still enforcing fitness & invariants
    const dir = createSyntheticCleanRepo();
    try {
      const oldIso = new Date(Date.now() - 45 * 86_400_000).toISOString();
      fs.writeFileSync(
        path.join(dir, 'editorial/investor-life-reports/latest-diagnosis.json'),
        JSON.stringify({
          generatedAt: oldIso,
          fitness: { totalScore: 98.18 },
          topBottlenecks: [],
          metrics: { invariantErrorCount: 0 },
        }),
        'utf-8',
      );
      const staticAudit = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      expect(staticAudit.subDomainRsi.investorLife.ageDays).toBeGreaterThan(30);
      const qualityGates = collectQualityGates({
        repoRoot: dir,
        runner: createPassingCommandRunner(),
      });
      const bundle = collectBundleAudit(DEFAULT_ENGINEERING_BUDGETS, {
        repoRoot: dir,
      });
      const offlineProbe = {
        mode: 'offline' as const,
        baseUrl: null,
        checkedAt: new Date().toISOString(),
        routeChecks: [],
        securityChecks: [],
        availabilityPct: null,
        avgTtfbMs: null,
        maxTtfbMs: null,
        securityHeadersPresent: [],
        securityHeadersMissing: [],
        sitemapUrlCount: null,
        issues: [],
      };
      const unfrozenScore = computeEngineeringScore({
        budgets: DEFAULT_ENGINEERING_BUDGETS,
        qualityGates,
        bundle,
        staticAudit,
        prodProbe: offlineProbe,
      });
      const frozenBudgets: EngineeringBudgets = {
        ...DEFAULT_ENGINEERING_BUDGETS,
        rsi: {
          ...DEFAULT_ENGINEERING_BUDGETS.rsi,
          investorLifeFrozen: true,
        },
      };
      const frozenScore = computeEngineeringScore({
        budgets: frozenBudgets,
        qualityGates,
        bundle,
        staticAudit,
        prodProbe: offlineProbe,
      });
      const unfrozenRsiScore = unfrozenScore.axes.find((a) => a.id === 'rsi_operations')?.score ?? 0;
      const frozenRsiScore = frozenScore.axes.find((a) => a.id === 'rsi_operations')?.score ?? 0;
      expect(frozenScore.coreLocalScore).toBeGreaterThan(unfrozenScore.coreLocalScore);
      expect(frozenRsiScore - unfrozenRsiScore).toBe(1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
