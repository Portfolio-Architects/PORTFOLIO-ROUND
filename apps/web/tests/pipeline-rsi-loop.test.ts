import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import {
  isWritingTasteAxis,
  loadEditorialTasteProfile,
  saveEditorialTasteProfile,
  type EditorialTasteProfile,
} from '../../../packages/pipeline/src/ai/taste-profile.js';
import {
  DEFAULT_ENGINEERING_BUDGETS,
  detectBudgetLoosening,
  resolveRepoRoot,
  saveEngineeringBudgets,
} from '../../../scripts/app-rsi/budgets.js';
import type { CommandRunner } from '../../../scripts/app-rsi/collectors/quality-gates.js';
import { collectStaticAudit } from '../../../scripts/app-rsi/collectors/static-audit.js';
import {
  evaluateAppEngineering,
  formatEngineeringReportMarkdown,
} from '../../../scripts/app-rsi/evaluator.js';
import { runAppHardGates } from '../../../scripts/app-rsi/hard-gates.js';
import { createEmptyAppTaste, saveAppRsiTaste } from '../../../scripts/app-rsi/taste.js';
import {
  isValidPipelineDiagnosisReport,
  parsePipelineRsiArgs,
  redactPipelineFatalCliMessage,
  runPipelineCompressTasteCommand,
  runPipelineCycleCommand,
  runPipelineDiagnoseCommand,
  runPipelineExtractEditsCommand,
  runPipelineFeedbackCommand,
  runPipelinePromoteCommand,
  runPipelineProposeCommand,
  runPipelineRatchetCommand,
  runPipelineVerifyCommand,
} from '../../../scripts/pipeline-rsi/cli.js';
import { computeAxisDeltas } from '../../../scripts/pipeline-rsi/cycle.js';
import {
  compressTasteProfile,
  extractCandidatesFromEditLogs,
  loadEditLogsFromJsonFile,
  loadEditLogsFromLocalSqlite,
  loadEditLogsFromRemoteD1,
  loadEditLogsFromRemoteIngest,
} from '../../../scripts/pipeline-rsi/edit-log-miner.js';
import { hasBrokenRawMarkdown } from '../../../scripts/pipeline-rsi/edit-patterns.js';
import {
  computePipelineScore,
  evaluatePipelineRsi,
  extractPipelineBottlenecks,
  formatPipelineDiagnosisMarkdown,
  loadPipelineHistory,
} from '../../../scripts/pipeline-rsi/evaluator.js';
import { runPipelineHardGates } from '../../../scripts/pipeline-rsi/hard-gates.js';
import {
  DeterministicPipelineProposer,
  GeminiWithWorkersAiPipelineProposer,
} from '../../../scripts/pipeline-rsi/proposer.js';
import {
  appendPipelineCycleHistory,
  computeRatchetedPipelineBudgets,
  createDefaultPipelineRsiState,
  detectPipelineBudgetLoosening,
  formatRejectedProposalsForPrompt,
  loadPipelineRsiState,
  persistPipelineFeedback,
  recordPipelineFeedback,
  savePipelineRsiState,
  writeFileAtomicUtf8,
} from '../../../scripts/pipeline-rsi/state.js';
import type { EditLogRecord, PipelineDiagnosisReport } from '../../../scripts/pipeline-rsi/types.js';

function createPassingCommandRunner(): CommandRunner {
  return (command, args) => {
    const joined = `${command} ${args.join(' ')}`;
    if (joined.includes('lint')) return { exitCode: 0, stdout: '', stderr: '', durationMs: 120 };
    if (joined.includes('typecheck') && joined.includes('apps/web')) {
      return {
        exitCode: 0,
        stdout: 'Result (162 files):\n- 0 errors\n- 0 warnings\n- 0 hints\n',
        stderr: '',
        durationMs: 250,
      };
    }
    if (joined.includes('typecheck') || joined.includes('build')) {
      return { exitCode: 0, stdout: 'ok', stderr: '', durationMs: 150 };
    }
    if (joined.includes('test')) {
      return {
        exitCode: 0,
        stdout: ' Test Files  4 passed (4)\n      Tests  25 passed (25)\n',
        stderr: '',
        durationMs: 200,
      };
    }
    return { exitCode: 0, stdout: '', stderr: '', durationMs: 50 };
  };
}

function createSyntheticPipelineWorkspace(): string {
  const realRoot = resolveRepoRoot();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pipeline-rsi-ws-'));
  const write = (rel: string, content: string) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf-8');
  };

  // Copy real AGENTS.md and real editorial/taste-profile.json so prompt wiring is realistic,
  // but normalize synthetic choiceLog length to 16/20 (preserving up to 2 UI choices) so
  // synthetic --cycle/--compress tests stay decoupled from live repo choiceLog growth/compression.
  write('AGENTS.md', fs.readFileSync(path.join(realRoot, 'AGENTS.md'), 'utf-8'));
  const liveTaste = JSON.parse(
    fs.readFileSync(path.join(realRoot, 'editorial', 'taste-profile.json'), 'utf-8'),
  ) as EditorialTasteProfile;
  const targetChoiceCount = 16;
  const nonWritingChoices = liveTaste.choiceLog
    .filter((c) => !isWritingTasteAxis(c.axis))
    .slice(-2);
  const writingChoices = liveTaste.choiceLog
    .filter((c) => isWritingTasteAxis(c.axis))
    .slice(-(targetChoiceCount - nonWritingChoices.length));
  const normalizedChoices = [...nonWritingChoices, ...writingChoices];
  while (normalizedChoices.length < targetChoiceCount) {
    const idx = normalizedChoices.length + 1;
    normalizedChoices.push({
      id: `ch-synth-base-${idx}`,
      date: '2026-12-10',
      topic: `합성 기준선 ${idx}`,
      axis: 'title',
      chosen: `짧은 헤드라인 기준 ${idx}`,
      rejected: [`긴 설명형 제목 기준 ${idx}`],
      inferredReason: '합성 워크스페이스 기준선 16/20 정규화',
    });
  }
  write(
    'editorial/taste-profile.json',
    `${JSON.stringify({ ...liveTaste, choiceLog: normalizedChoices }, null, 2)}\n`,
  );
  savePipelineRsiState(
    createDefaultPipelineRsiState('2026-12-10'),
    path.join(dir, 'editorial', 'pipeline-rsi-state.json'),
  );

  // Minimal clean web structure for app-rsi bridge verification
  write(
    'apps/web/src/pages/index.astro',
    `---\nimport BaseLayout from '../layouts/BaseLayout.astro';\n---\n<BaseLayout description="홈" texts={texts}><main><h1>홈</h1></main></BaseLayout>\n`,
  );
  write('apps/web/src/pages/sitemap.xml.ts', `const entries = [{ loc: \`\${siteOrigin}/\` }];\n`);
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
  write('apps/web/dist/_astro/main.js', 'export const a = 1;'.repeat(200));
  write('apps/web/dist/_astro/style.css', 'body{color:#141413;}'.repeat(80));
  write('apps/web/dist/_worker.js/index.mjs', 'export default { fetch() {} };'.repeat(200));
  write(
    'editorial/investor-life-reports/latest-diagnosis.json',
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      fitness: { totalScore: 98.1 },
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
  saveEngineeringBudgets(
    DEFAULT_ENGINEERING_BUDGETS,
    path.join(dir, 'editorial', 'app-engineering-budgets.json'),
  );
  saveAppRsiTaste(
    createEmptyAppTaste('2026-12-10'),
    path.join(dir, 'editorial', 'app-rsi-taste.json'),
  );

  return dir;
}

let loopTemplateDir = '';
let loopTemplateDbPath = '';

function ensureLoopMigratedTemplate(): string {
  if (loopTemplateDbPath && fs.existsSync(loopTemplateDbPath)) {
    return loopTemplateDbPath;
  }
  const realRoot = resolveRepoRoot();
  const migrationsDir = path.join(realRoot, 'apps', 'web', 'migrations');
  loopTemplateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pipeline-rsi-d1-tpl-'));
  loopTemplateDbPath = path.join(loopTemplateDir, 'migrated.sqlite');
  const db = new DatabaseSync(loopTemplateDbPath);
  try {
    db.exec('PRAGMA synchronous = OFF;');
    db.exec('PRAGMA journal_mode = MEMORY;');
    db.exec('BEGIN;');
    for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
      db.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf-8'));
    }
    db.exec('COMMIT;');
  } finally {
    db.close();
  }
  return loopTemplateDbPath;
}

afterAll(() => {
  if (loopTemplateDir) {
    fs.rmSync(loopTemplateDir, { recursive: true, force: true });
  }
});

function createMigratedSqliteWithEditLogs(dbPath: string): void {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.copyFileSync(ensureLoopMigratedTemplate(), dbPath);
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA synchronous = OFF;');
    db.exec('BEGIN;');
    db.prepare(
      `INSERT INTO briefings (id, slug, status, title, sector_code, signal_type, market_scope, region_scope, source_name, source_url, source_published_at, source_fact_summary, surface_news, hidden_mechanism, second_order_impact, counter_scenario, non_obvious_score)
       VALUES ('brf-ed-1', 'yen-820', 'published', '엔화 820원, 여행주 웃는데 현대차는 부담?', 'macro_shift', 'contrarian', 'US_KR', 'US_KR', 'Reuters', 'https://example.com/yen', '2026-12-10T00:00:00Z', '', '', '', '', '', 5)`,
    ).run();
    db.prepare(
      `INSERT INTO briefing_edit_logs (id, briefing_id, slug, changed_fields_json, diffs_json, edit_reason, learn_style, created_at)
       VALUES ('ed-sql-1', 'brf-ed-1', 'yen-820', '["title","summary"]', ?, '기사 상투어 제거', 1, '2026-12-10T05:00:00Z')`,
    ).run(
      JSON.stringify([
        {
          field: 'title',
          label: '제목',
          before: '엔화 820원대, 여행주와 현대차 희비가 엇갈린다',
          after: '엔화 820원, 여행주 웃는데 현대차는 부담?',
        },
        {
          field: 'summary',
          label: '부제',
          before: '수출 기업 표정은 다르다. 진짜 이유를 짚어본다.',
          after: '일본이 금리를 올리는데도 원엔 환율이 내려왔다.',
        },
      ]),
    );
    db.prepare(
      `INSERT INTO briefing_edit_logs (id, briefing_id, slug, changed_fields_json, diffs_json, edit_reason, learn_style, created_at)
       VALUES ('ed-sql-ignored', 'brf-ed-1', 'yen-820', '["title"]', ?, '단순 오타', 0, '2026-12-10T06:00:00Z')`,
    ).run(
      JSON.stringify([
        { field: 'title', label: '제목', before: '엔화 820원', after: '엔화 820원대' },
      ]),
    );
    db.exec('COMMIT;');
  } finally {
    db.close();
  }
}

describe('글생성 파이프라인 풀 RSI 루프 (diagnose → propose → verify/롤백 + briefing_edit_logs 승격 CLI + app-rsi 브리지)', () => {
  it('diagnose → propose → verify가 6축 점수, AGENTS 제목 규약, LLM 폴백, Anti-Goodhart 회귀 차단을 정확히 수행한다', async () => {
    const dir = createSyntheticPipelineWorkspace();
    try {
      // 1. Diagnose
      const diag = await runPipelineDiagnoseCommand({
        repoRoot: dir,
        runShellChecks: false,
      });
      expect(diag.report.score.totalScore).toBe(100);
      expect(diag.report.golden.accuracyPct).toBe(100);
      expect(diag.report.prefilter.f1Pct).toBe(100);
      expect(diag.report.editorialStyle.recallPct).toBe(100);
      expect(diag.report.editorialStyle.falsePositives).toBe(0);
      expect(diag.report.tasteWiring.writingOnlyZeroUiLeak).toBe(true);
      expect(diag.report.tasteWiring.stage2RerankTasteWired).toBe(true);
      expect(diag.report.tasteWiring.stage3SystemPromptTasteWired).toBe(true);
      expect(fs.existsSync(diag.paths!.mdPath)).toBe(true);
      expect(loadPipelineHistory(dir)).toHaveLength(1);

      // Markdown headings obey AGENTS.md (zero decorative — : · ' ‘ ’)
      const md = formatPipelineDiagnosisMarkdown(diag.report, loadPipelineHistory(dir));
      const headings = md.split(/\r?\n/).filter((l) => /^#{1,3}\s+/.test(l));
      expect(headings.length).toBeGreaterThanOrEqual(4);
      for (const h of headings) {
        expect(h).not.toMatch(/[—:·'‘’]/);
      }

      // 2. Propose (deterministic + Gemini 429 -> Workers AI fallback + double-fail fallback)
      const detProp = await runPipelineProposeCommand({
        repoRoot: dir,
        offline: true,
        proposer: new DeterministicPipelineProposer(),
      });
      expect(detProp.result.provider).toBe('deterministic');
      expect(detProp.result.proposal.steps.length).toBeGreaterThanOrEqual(1);
      expect(fs.existsSync(detProp.paths!.mdPath)).toBe(true);

      const validProposal = {
        cycleGoal: '미처리 수정 로그 추출과 글쓰기 가설 승격으로 프롬프트 문체 정밀도 강화',
        targetAxes: ['feedback_loop', 'taste_wiring'],
        bottleneckIds: ['pipe_pending_edit_logs'],
        rationale: '운영자가 직접 수정한 diff를 taste-profile.json에 반영해 반복 수정을 줄인다.',
        expectedMetricDeltas: ['미처리 수정 로그 2건 -> 0건'],
        steps: [
          {
            step: 1,
            action: 'npm run rsi:pipeline -- --extract-edits --local --apply 를 실행한다.',
            targetFiles: ['editorial/taste-profile.json'],
            verification: 'npm run rsi:pipeline -- --verify',
          },
        ],
        tasteActions: ['npm run rsi:pipeline -- --extract-edits --local --apply'],
        rollbackPlan: 'git checkout -- editorial/taste-profile.json editorial/pipeline-rsi-state.json',
        antiRegressionChecks: ['골든 벤치마크 100% 및 문체 오탐 0건 유지'],
      };

      const calledUrls: string[] = [];
      const fallbackProposer = new GeminiWithWorkersAiPipelineProposer({
        geminiApiKey: 'fake-gem',
        cloudflareAccountId: 'fake-acc',
        cloudflareWorkersAiToken: 'fake-tok',
        allowDeterministicFallback: false,
        fetchFn: async (input) => {
          const url = String(input);
          calledUrls.push(url);
          if (url.includes('generativelanguage.googleapis.com')) {
            return new Response('rate limited', { status: 429 });
          }
          return new Response(
            JSON.stringify({ result: { response: JSON.stringify(validProposal) } }),
            { status: 200 },
          );
        },
      });
      const fbRes = await fallbackProposer.propose({
        report: diag.report,
        tasteProfile: loadEditorialTasteProfile(dir),
        state: loadPipelineRsiState(path.join(dir, 'editorial/pipeline-rsi-state.json')),
        repoRoot: dir,
      });
      expect(fbRes.provider).toBe('workers_ai');
      expect(fbRes.fallbackUsed).toBe(true);
      expect(calledUrls).toHaveLength(2);

      // Gemini thinking part extraction
      const thinkProposer = new GeminiWithWorkersAiPipelineProposer({
        geminiApiKey: 'fake-gem',
        allowDeterministicFallback: false,
        fetchFn: async () =>
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      { thought: true, text: 'reasoning {broken' },
                      { text: JSON.stringify(validProposal) },
                    ],
                  },
                },
              ],
            }),
            { status: 200 },
          ),
      });
      const thinkRes = await thinkProposer.propose({
        report: diag.report,
        tasteProfile: loadEditorialTasteProfile(dir),
        state: loadPipelineRsiState(path.join(dir, 'editorial/pipeline-rsi-state.json')),
        repoRoot: dir,
      });
      expect(thinkRes.provider).toBe('gemini');

      // 3. Verify & Anti-Goodhart blocking
      const verifyOk = await runPipelineVerifyCommand({
        repoRoot: dir,
        runShellChecks: false,
        recordCycle: true,
        writeReportOnPass: true,
      });
      expect(verifyOk.passed).toBe(true);
      expect(verifyOk.baselineScore).toBe(100);
      expect(verifyOk.delta).toBe(0);
      expect(verifyOk.cycleRecorded).toBe(true);

      // Budget loosening & confirmed rules drop blocked by anti_goodhart gate
      const baselineReport = diag.report;
      const gamedReport: PipelineDiagnosisReport = structuredClone(baselineReport);
      gamedReport.budgets.minGoldenPassRatePct = 70;
      gamedReport.tasteWiring.confirmedRulesCount =
        baselineReport.tasteWiring.confirmedRulesCount - 2;
      gamedReport.score.totalScore = 92;
      gamedReport.score.coreInProcessScore = 92;

      const blocked = runPipelineHardGates({ report: gamedReport, baselineReport });
      expect(blocked.passed).toBe(false);
      expect(blocked.gates.find((g) => g.name === 'anti_goodhart')?.passed).toBe(false);
      expect(blocked.gates.find((g) => g.name === 'score_floor')?.passed).toBe(false);
      expect(
        detectPipelineBudgetLoosening(baselineReport.budgets, gamedReport.budgets).some((v) =>
          v.includes('minGoldenPassRatePct'),
        ),
      ).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('briefing_edit_logs 추출·승격·압축·피드백 CLI가 SQLite/Wrangler JSON/Remote API에서 임계치 승격과 멱등성을 보장한다', async () => {
    const dir = createSyntheticPipelineWorkspace();
    try {
      const dbPath = path.join(dir, 'local-d1.sqlite');
      createMigratedSqliteWithEditLogs(dbPath);

      // 1. Local SQLite loader filters strictly to learn_style = 1
      const fromSql = loadEditLogsFromLocalSqlite({ sqlitePath: dbPath });
      expect(fromSql.source).toBe('local_sqlite');
      expect(fromSql.logs).toHaveLength(1);
      expect(fromSql.logs[0]?.id).toBe('ed-sql-1');

      // 2. Wrangler D1 --json output format loader
      const wranglerJsonPath = path.join(dir, 'wrangler-export.json');
      fs.writeFileSync(
        wranglerJsonPath,
        JSON.stringify([
          {
            results: [
              {
                id: 'ed-d1-1',
                slug: 'capex-1',
                title: '빅테크 설비투자',
                diffs_json: JSON.stringify([
                  {
                    field: 'summary',
                    label: '부제',
                    before: '빅테크 설비투자 총액이 7,400억 달러에 달했다.',
                    after: '엔비디아 매출은 늘지만 빅테크는 채권을 찍고 있다.',
                  },
                ]),
                edit_reason: '제목 팩트 반복 대신 새 대비 축 추가',
                learn_style: 1,
                created_at: '2026-12-10T08:00:00Z',
              },
              {
                id: 'ed-d1-2',
                slug: 'capex-2',
                title: '전력망 변압기',
                diffs_json: JSON.stringify([
                  {
                    field: 'summary',
                    label: '부제',
                    before: '변압기 납기가 36개월로 늘어나고 있다.',
                    after: 'AI 데이터센터는 지어지는데 변압기 납기는 3년이다.',
                  },
                ]),
                edit_reason: '제목 팩트 반복 대신 새 대비 축 추가',
                learn_style: 1,
                created_at: '2026-12-11T08:00:00Z',
              },
              {
                id: 'ed-d1-unmatched',
                slug: 'misc-edit',
                title: '단순 표현 수정',
                diffs_json: JSON.stringify([
                  {
                    field: 'bodyMarkdown',
                    label: '본문',
                    before: '분기 매출이 전분기보다 소폭 증가했다.',
                    after: '분기 매출이 전분기보다 조금 늘었다.',
                  },
                ]),
                edit_reason: '',
                learn_style: 1,
                created_at: '2026-12-11T09:00:00Z',
              },
            ],
          },
        ]),
        'utf-8',
      );

      const loadedJson = loadEditLogsFromJsonFile(wranglerJsonPath);
      expect(loadedJson.source).toBe('json_file');
      expect(loadedJson.logs).toHaveLength(3);

      // 3. Dry-run extraction detects recurring custom reason (2x -> readyForPromotion) AND does not fabricate boilerplate rule for reason-less unmatched edit
      const dryExtract = await runPipelineExtractEditsCommand({
        repoRoot: dir,
        sourceMode: 'file',
        inputJsonPath: wranglerJsonPath,
        apply: false,
      });
      expect(dryExtract.applied).toBeNull();
      expect(dryExtract.mining.choiceCandidates).toHaveLength(3);
      expect(dryExtract.mining.hypothesisCandidates).toHaveLength(1);
      expect(dryExtract.mining.hypothesisCandidates[0]?.readyForPromotion).toBe(true);
      expect(dryExtract.mining.hypothesisCandidates[0]?.newEvidenceCount).toBe(2);
      expect(fs.existsSync(dryExtract.paths!.mdPath)).toBe(true);

      // 4. Apply WITHOUT --promote keeps recurring pattern as activeHypothesis (evidenceCount=2) ready for explicit promotion
      const applyNoPromote = await runPipelineExtractEditsCommand({
        repoRoot: dir,
        sourceMode: 'file',
        inputJsonPath: wranglerJsonPath,
        apply: true,
        promoteReady: false,
        today: '2026-12-11',
      });
      expect(applyNoPromote.applied?.addedChoices).toBe(3);
      expect(applyNoPromote.applied?.addedHypotheses).toHaveLength(1);
      expect(applyNoPromote.applied?.promotedRules).toHaveLength(0);

      // Idempotent second apply processes 0 logs and adds 0 duplicates!
      const secondApply = await runPipelineExtractEditsCommand({
        repoRoot: dir,
        sourceMode: 'file',
        inputJsonPath: wranglerJsonPath,
        apply: true,
        promoteReady: false,
        today: '2026-12-11',
      });
      expect(secondApply.mining.unprocessedLogsCount).toBe(0);
      expect(secondApply.applied?.addedChoices).toBe(0);

      // 5. Explicit --promote --all-ready promotes the 2-evidence hypothesis into confirmedRules!
      const beforeRulesCount = loadEditorialTasteProfile(dir)!.confirmedRules.length;
      const promoted = runPipelinePromoteCommand({
        repoRoot: dir,
        allReady: true,
        today: '2026-12-11',
      });
      expect(promoted.promoted).toHaveLength(1);
      expect(loadEditorialTasteProfile(dir)!.confirmedRules).toHaveLength(beforeRulesCount + 1);

      // 6. Remote /api/ingest/state loader preserves explicit id when provided and falls back to stable hash
      const remoteLoaded = await loadEditLogsFromRemoteIngest({
        siteUrl: 'https://roundfolio.net',
        ingestToken: 'secret',
        fetchFn: async () =>
          new Response(
            JSON.stringify({
              urlHashes: [],
              recentPublished: [],
              recentArchived: [],
              recentEditDiffs: [
                {
                  id: 'ed-remote-42',
                  slug: 'remote-slug',
                  title: '원격 글',
                  editReason: '간결화',
                  createdAt: '2026-12-11T01:00:00Z',
                  diffs: [
                    {
                      field: 'title',
                      label: '제목',
                      before: '삼성전기가 단가를 안 깎아준 이유',
                      after: '삼성전기, 애플 단가 인하 거절',
                    },
                  ],
                },
              ],
            }),
            { status: 200 },
          ),
      });
      expect(remoteLoaded.source).toBe('remote_api');
      expect(remoteLoaded.logs[0]?.id).toBe('ed-remote-42');

      // 7. Compress taste-profile keeps writing choices prioritized over old ui_copy/ui_layout
      const beforeChoiceCount = loadEditorialTasteProfile(dir)!.choiceLog.length;
      expect(beforeChoiceCount).toBeGreaterThan(14);
      const compressed = runPipelineCompressTasteCommand({
        repoRoot: dir,
        maxChoices: 10,
        apply: true,
        today: '2026-12-11',
      });
      expect(compressed.applied).toBe(true);
      expect(compressed.updatedProfile.choiceLog).toHaveLength(10);
      const remainingWriting = compressed.updatedProfile.choiceLog.filter(
        (c) => c.axis !== 'ui_copy' && c.axis !== 'ui_layout',
      ).length;
      expect(remainingWriting).toBeGreaterThanOrEqual(8);

      // 8. Operator feedback: 1st accept -> hypothesis, 2nd accept -> auto-promoted, reject -> rejectedProposals
      const fb1 = runPipelineFeedbackCommand({
        repoRoot: dir,
        decision: 'accept',
        axis: 'custom_lead',
        note: '거시 글 첫 문장은 금리 수치와 환율 숫자를 바로 나란히 제시한다',
        today: '2026-12-11',
      });
      expect(fb1.action).toBe('hypothesis_recorded');
      const fb2 = runPipelineFeedbackCommand({
        repoRoot: dir,
        decision: 'accept',
        axis: 'custom_lead',
        note: '거시 글 첫 문장은 금리 수치와 환율 숫자를 바로 나란히 제시한다',
        today: '2026-12-11',
      });
      expect(fb2.action).toBe('promoted');

      runPipelineFeedbackCommand({
        repoRoot: dir,
        decision: 'accept',
        axis: 'temp_axis',
        note: '임시 문체 가설',
        id: 'hyp-temp-1',
        today: '2026-12-11',
      });
      const fbRej = runPipelineFeedbackCommand({
        repoRoot: dir,
        decision: 'reject',
        axis: 'temp_axis',
        note: '반말 어미는 독자 신뢰를 떨어뜨려 반려',
        id: 'hyp-temp-1',
        today: '2026-12-11',
      });
      expect(fbRej.action).toBe('rejected_recorded');
      expect(
        loadEditorialTasteProfile(dir)!.activeHypotheses.some((h) => h.id === 'hyp-temp-1'),
      ).toBe(false);
      expect(
        loadPipelineRsiState(path.join(dir, 'editorial/pipeline-rsi-state.json')).rejectedProposals
          .length,
      ).toBe(1);

      // 9. Unprocessed edit logs detected accurately by extractCandidatesFromEditLogs
      const extraLogs: EditLogRecord[] = [
        {
          id: 'ed-fresh-1',
          slug: 'fresh',
          title: '새 글',
          editReason: '제목 장식 기호 제거',
          createdAt: '2026-12-11T10:00:00Z',
          diffs: [
            {
              field: 'title',
              label: '제목',
              before: "삼성전기 — 애플 'MLCC' 협상",
              after: '삼성전기, 애플 MLCC 협상',
            },
          ],
        },
      ];
      const freshMining = extractCandidatesFromEditLogs(
        extraLogs,
        loadEditorialTasteProfile(dir)!,
        loadPipelineRsiState(path.join(dir, 'editorial/pipeline-rsi-state.json')),
      );
      expect(freshMining.hypothesisCandidates[0]?.action).toBe('reinforce_rule');
      expect(freshMining.hypothesisCandidates[0]?.matchedRuleId).toBe('rule-no-ai-punctuation');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('폐루프 --cycle이 Before/After 점수 개선을 기록하고, 게이트 실패 또는 예외 시 모든 editorial 스냅샷을 바이트 단위로 롤백한다', async () => {
    const dir = createSyntheticPipelineWorkspace();
    try {
      const tastePath = path.join(dir, 'editorial/taste-profile.json');
      const statePath = path.join(dir, 'editorial/pipeline-rsi-state.json');
      const diagJsonPath = path.join(dir, 'editorial/pipeline-reports/latest-diagnosis.json');
      const propJsonPath = path.join(dir, 'editorial/pipeline-reports/latest-proposal.json');

      const pendingLogs: EditLogRecord[] = [
        {
          id: 'ed-cycle-1',
          slug: 'mlcc-1',
          title: '삼성전기 MLCC',
          editReason: '기사 상투어 제거',
          createdAt: '2026-12-11T01:00:00Z',
          diffs: [
            {
              field: 'summary',
              label: '부제',
              before: '부품사 표정은 다르다. 기존 공식이 깨졌다.',
              after: 'AI 서버용 부품 부족으로 삼성전기 협상력이 커졌다.',
            },
          ],
        },
        {
          id: 'ed-cycle-2',
          slug: 'yen-2',
          title: '원엔 환율',
          editReason: '제목 꼬리 제거',
          createdAt: '2026-12-11T02:00:00Z',
          diffs: [
            {
              field: 'title',
              label: '제목',
              before: '엔화 820원대가 현대차에 부담인 이유',
              after: '엔화 820원, 현대차에 얼마나 부담일까',
            },
          ],
        },
      ];

      // 1. Passing closed-loop cycle: extracts pending edit logs -> strictly improves score (Before < After)!
      const passCycle = await runPipelineCycleCommand({
        repoRoot: dir,
        offline: true,
        editLogsOverride: pendingLogs,
        extractEdits: true,
        promoteReady: true,
        proposer: new DeterministicPipelineProposer(),
        today: '2026-12-11',
      });
      expect(passCycle.passed).toBe(true);
      expect(passCycle.rolledBack).toBe(false);
      expect(passCycle.afterScore).toBeGreaterThan(passCycle.beforeScore);
      expect(passCycle.editApplyResult?.addedChoices).toBe(2);
      expect(fs.existsSync(diagJsonPath)).toBe(true);
      expect(fs.existsSync(propJsonPath)).toBe(true);

      // Snapshot exact bytes after passing cycle
      const preFailTasteRaw = fs.readFileSync(tastePath, 'utf-8');
      const preFailDiagRaw = fs.readFileSync(diagJsonPath, 'utf-8');
      const preFailPropRaw = fs.readFileSync(propJsonPath, 'utf-8');

      // 2. Failing cycle: applyHook corrupts taste-profile.json AND loosens budgets -> hard gate fails -> exact byte-for-byte rollback!
      const failCycle = await runPipelineCycleCommand({
        repoRoot: dir,
        offline: true,
        proposer: new DeterministicPipelineProposer(),
        applyHook: ({ repoRoot }) => {
          const p = path.join(repoRoot, 'editorial/taste-profile.json');
          const cur = JSON.parse(fs.readFileSync(p, 'utf-8')) as EditorialTasteProfile;
          cur.confirmedRules = cur.confirmedRules.slice(0, 1);
          saveEditorialTasteProfile(cur, p);

          const st = loadPipelineRsiState(path.join(repoRoot, 'editorial/pipeline-rsi-state.json'));
          st.budgets.minGoldenPassRatePct = 50;
          savePipelineRsiState(st, path.join(repoRoot, 'editorial/pipeline-rsi-state.json'));
        },
      });
      expect(failCycle.passed).toBe(false);
      expect(failCycle.rolledBack).toBe(true);
      expect(failCycle.proposalPaths).toBeUndefined();
      expect(failCycle.reportPaths).toBeUndefined();
      expect(failCycle.gates.gates.find((g) => g.name === 'anti_goodhart')?.passed).toBe(false);

      // Exact byte-for-byte restoration of taste-profile & reports, AND failed cycle recorded in state
      expect(fs.readFileSync(tastePath, 'utf-8')).toBe(preFailTasteRaw);
      expect(fs.readFileSync(diagJsonPath, 'utf-8')).toBe(preFailDiagRaw);
      expect(fs.readFileSync(propJsonPath, 'utf-8')).toBe(preFailPropRaw);
      const stateAfterFail = loadPipelineRsiState(statePath);
      expect(stateAfterFail.budgets.minGoldenPassRatePct).toBe(100);
      expect(stateAfterFail.cycleHistory.at(-1)?.accepted).toBe(false);
      expect(stateAfterFail.cycleHistory.at(-1)?.rolledBack).toBe(true);

      // 3. Mid-cycle thrown exception restores ALL files including pipeline-rsi-state.json
      const preThrowStateRaw = fs.readFileSync(statePath, 'utf-8');
      await expect(
        runPipelineCycleCommand({
          repoRoot: dir,
          offline: true,
          proposer: new DeterministicPipelineProposer(),
          applyHook: ({ repoRoot }) => {
            fs.writeFileSync(
              path.join(repoRoot, 'editorial/taste-profile.json'),
              '{ "broken": true }',
              'utf-8',
            );
            throw new Error('simulated pipeline-rsi crash');
          },
        }),
      ).rejects.toThrow('simulated pipeline-rsi crash');

      expect(fs.readFileSync(tastePath, 'utf-8')).toBe(preFailTasteRaw);
      expect(fs.readFileSync(statePath, 'utf-8')).toBe(preThrowStateRaw);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('app-rsi 브리지 연동(하위 RSI 스냅샷·병목·점수·Gate 12 pipeline_rsi_bridge·리포트·CLI 서브프로세스)이 정확히 작동한다', async () => {
    const dir = createSyntheticPipelineWorkspace();
    try {
      // 1. Healthy pipeline RSI diagnosis -> app-rsi bridges snapshot, report table, and passes Gate 12
      await runPipelineCycleCommand({
        repoRoot: dir,
        offline: true,
        proposer: new DeterministicPipelineProposer(),
      });

      const appReport = await evaluateAppEngineering({
        repoRoot: dir,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });
      expect(appReport.staticAudit.editorialSchemasValid).toBe(true);
      expect(appReport.staticAudit.subDomainRsi.pipelineRsi.reportPresent).toBe(true);
      expect(appReport.staticAudit.subDomainRsi.pipelineRsi.healthScore).toBe(100);
      expect(appReport.staticAudit.subDomainRsi.pipelineRsi.cycleCount).toBe(1);
      expect(appReport.score.totalScore).toBeGreaterThanOrEqual(95);

      const appMd = formatEngineeringReportMarkdown(appReport, []);
      expect(appMd).toContain('| 글생성 파이프라인 RSI | 활성 |');
      expect(appMd).toContain('건강도 100점');
      expect(
        appReport.domainMatrix
          .find((d) => d.domain === 'pipeline')
          ?.highlights.some((h) => h.includes('파이프라인 RSI 100/100')),
      ).toBe(true);

      const gatesWithPipeline = await runAppHardGates({
        report: appReport,
        includePipelineVerify: true,
        repoRoot: dir,
      });
      expect(gatesWithPipeline.passed).toBe(true);
      const bridgeGate = gatesWithPipeline.gates.find((g) => g.name === 'pipeline_rsi_bridge');
      expect(bridgeGate?.passed).toBe(true);
      expect(bridgeGate?.skipped).toBeUndefined();

      // 2. Budget loosening detection covers minPipelineHealthScore & maxPipelineReportAgeDays
      const loosened = structuredClone(DEFAULT_ENGINEERING_BUDGETS);
      loosened.rsi.minPipelineHealthScore = 60;
      loosened.rsi.maxPipelineReportAgeDays = 30;
      expect(detectBudgetLoosening(DEFAULT_ENGINEERING_BUDGETS, loosened)).toHaveLength(2);

      // 3. Degraded / stale pipeline diagnosis surfaces bottlenecks in app-rsi & deducts Axis 6 score
      const staleDiagPath = path.join(dir, 'editorial/pipeline-reports/latest-diagnosis.json');
      const diagObj = JSON.parse(fs.readFileSync(staleDiagPath, 'utf-8')) as PipelineDiagnosisReport;
      diagObj.generatedAt = '2020-01-01T00:00:00.000Z';
      diagObj.score.totalScore = 62;
      diagObj.feedbackLoop.pendingEditLogCount = 3;
      fs.writeFileSync(staleDiagPath, JSON.stringify(diagObj, null, 2), 'utf-8');

      const degradedAppReport = await evaluateAppEngineering({
        repoRoot: dir,
        qualityOptions: { runner: createPassingCommandRunner() },
        prodOptions: { offline: true },
      });
      const bIds = new Set(degradedAppReport.topBottlenecks.map((b) => b.id));
      expect(bIds.has('rsi_pipeline_health_below_budget')).toBe(true);
      expect(bIds.has('rsi_pipeline_report_stale')).toBe(true);
      expect(bIds.has('rsi_pipeline_pending_edit_logs')).toBe(true);
      const healthyRsiScore = appReport.score.axes.find((a) => a.id === 'rsi_operations')!.score;
      const degradedRsiScore = degradedAppReport.score.axes.find(
        (a) => a.id === 'rsi_operations',
      )!.score;
      expect(degradedRsiScore).toBeLessThan(healthyRsiScore);

      // 4. Corrupted pipeline-rsi-state.json caught by staticAudit editorialSchemasValid=false AND Gate 12 fails on broken taste-profile.json
      fs.writeFileSync(
        path.join(dir, 'editorial/pipeline-rsi-state.json'),
        '{ "bad": true }',
        'utf-8',
      );
      const badStatic = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, { repoRoot: dir });
      expect(badStatic.editorialSchemasValid).toBe(false);
      expect(
        badStatic.editorialSchemaErrors.some((e) => e.includes('pipeline-rsi-state.json')),
      ).toBe(true);

      const failedBridge = await runAppHardGates({
        report: appReport,
        includePipelineVerify: true,
        repoRoot: dir,
      });
      expect(failedBridge.passed).toBe(false);
      expect(failedBridge.gates.find((g) => g.name === 'pipeline_rsi_bridge')?.passed).toBe(false);

      // 5. CLI arg parser & real subprocess invocation
      const parsed = parsePipelineRsiArgs([
        '--cycle',
        '--offline=true',
        '--extract-edits',
        '--summary',
        '--keep dash prefix',
      ]);
      expect(parsed.flags.has('cycle')).toBe(true);
      expect(parsed.flags.has('extract-edits')).toBe(true);
      expect(parsed.values.get('offline')).toBe('true');
      expect(parsed.values.get('summary')).toBe('--keep dash prefix');

      const realRoot = resolveRepoRoot();
      const tsxLoaderUrl = pathToFileURL(
        createRequire(path.join(realRoot, 'package.json')).resolve('tsx'),
      ).href;
      const cliOut = spawnSync(
        process.execPath,
        ['--import', tsxLoaderUrl, 'scripts/pipeline-rsi/cli.ts', '--help'],
        { cwd: realRoot, encoding: 'utf-8', timeout: 30_000 },
      );
      expect(cliOut.error).toBeUndefined();
      expect(cliOut.status).toBe(0);
      expect(cliOut.stdout).toContain('--extract-edits');
      expect(cliOut.stdout).toContain('--promote');
      expect(cliOut.stdout).toContain('--cycle');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);

  it('실제 저장소에서 evaluatePipelineRsi가 100점을 유지한다', async () => {
    const report = await evaluatePipelineRsi({
      repoRoot: resolveRepoRoot(),
      runShellChecks: false,
    });
    expect(report.score.totalScore).toBeGreaterThanOrEqual(95);
    expect(report.golden.accuracyPct).toBe(100);
    expect(report.prefilter.f1Pct).toBe(100);
    expect(report.editorialStyle.falsePositives).toBe(0);
  });

  it('적대적 엣지 케이스(승격 후 동일 사유 재강화, 길이 휴리스틱 비탈취, 정상 볼드 비오탐, 장문/서로게이트 정화, 명시적 DB·원격 오류 전파, 이중 기준선 Anti-Goodhart, 손상 JSON 복구, 축 격리 피드백, 리포트 삭제 우회 차단)를 모두 방어한다', async () => {
    const dir = createSyntheticPipelineWorkspace();
    try {
      const tastePath = path.join(dir, 'editorial/taste-profile.json');
      const statePath = path.join(dir, 'editorial/pipeline-rsi-state.json');

      // 1. Explicit editReason is NOT hijacked by length-ratio heuristic, and once promoted,
      //    a 3rd log with the same editReason reinforces the existing confirmed rule instead of duplicating it!
      const reasonLogsBatch1: EditLogRecord[] = [
        {
          id: 'ed-adv-1',
          slug: 's1',
          title: '빅테크 설비투자',
          editReason: '제목 팩트 반복 대신 새 대비 축 추가',
          createdAt: '2026-12-10T01:00:00Z',
          diffs: [
            {
              field: 'summary',
              label: '부제',
              // Deliberately much longer before (42 chars) -> shorter after (20 chars, < 78%)!
              before: '빅테크 4사의 올해 인공지능 설비투자 총액이 7,400억 달러를 넘어섰다.',
              after: '엔비디아는 파는데 빅테크는 채권을 찍는다.',
            },
          ],
        },
        {
          id: 'ed-adv-2',
          slug: 's2',
          title: '변압기 납기',
          editReason: '제목 팩트 반복 대신 새 대비 축 추가',
          createdAt: '2026-12-10T02:00:00Z',
          diffs: [
            {
              field: 'summary',
              label: '부제',
              before: '북미 전력망 변압기 납기가 36개월 이상으로 크게 길어지고 있는 상황이다.',
              after: '데이터센터는 짓는데 변압기 납기는 3년이다.',
            },
          ],
        },
      ];
      const ext1 = await runPipelineExtractEditsCommand({
        repoRoot: dir,
        editLogsOverride: reasonLogsBatch1,
        apply: true,
        promoteReady: true,
        today: '2026-12-11',
      });
      expect(ext1.applied?.promotedRules).toHaveLength(1);
      const promotedRuleId = ext1.applied!.promotedRules[0]!;
      const rulesAfterPromo = loadEditorialTasteProfile(dir)!.confirmedRules.length;

      // 3rd edit with same reason -> reinforces promotedRuleId, creates 0 new hypotheses/rules!
      const ext2 = await runPipelineExtractEditsCommand({
        repoRoot: dir,
        editLogsOverride: [
          {
            id: 'ed-adv-3',
            slug: 's3',
            title: '구리 수급',
            editReason: '제목 팩트 반복 대신 새 대비 축 추가',
            createdAt: '2026-12-11T03:00:00Z',
            diffs: [
              {
                field: 'summary',
                label: '부제',
                before: '글로벌 구리 공급 부족으로 전선 가격이 크게 오르고 있다는 보도가 나왔다.',
                after: '전력망 투자는 늘는데 광산 증설은 멈춰 있다.',
              },
            ],
          },
        ],
        apply: true,
        promoteReady: true,
        today: '2026-12-11',
      });
      expect(ext2.mining.hypothesisCandidates[0]?.action).toBe('reinforce_rule');
      expect(ext2.mining.hypothesisCandidates[0]?.matchedRuleId).toBe(promotedRuleId);
      expect(ext2.applied?.reinforcedRules).toEqual([promotedRuleId]);
      expect(ext2.applied?.addedHypotheses).toHaveLength(0);
      expect(ext2.applied?.promotedRules).toHaveLength(0);
      expect(loadEditorialTasteProfile(dir)!.confirmedRules).toHaveLength(rulesAfterPromo);

      // 2. Normal Korean bold (**삼성전자**가) is NOT misclassified as raw markdown leak,
      //    while punctuation+particle (**반도체(51.8%)**이) IS detected, and huge/surrogate diffs are sanitized
      const mdLogs: EditLogRecord[] = [
        {
          id: 'ed-md-valid',
          slug: 'md1',
          title: '정상 볼드',
          createdAt: '2026-12-11T04:00:00Z',
          diffs: [
            {
              field: 'bodyMarkdown',
              label: '본문',
              before: '**삼성전자**가 서버 D램 매출을 늘렸다.',
              after: '삼성전자 서버 D램 영업이익이 늘었다.',
            },
          ],
        },
        {
          id: 'ed-md-broken',
          slug: 'md2',
          title: '깨진 볼드',
          createdAt: '2026-12-11T05:00:00Z',
          diffs: [
            {
              field: 'bodyMarkdown',
              label: '본문',
              before: '**반도체 수출(51.8%)**이 전체 증가분을 끌어올렸다.',
              after: '반도체 수출 비중 51.8%가 전체 증가분을 끌어올렸다.',
            },
          ],
        },
        {
          id: 'ed-huge-surrogate',
          slug: 'huge',
          title: '장문 테스트\uD800',
          createdAt: '2026-12-11T06:00:00Z',
          diffs: [
            {
              field: 'bodyMarkdown',
              label: '본문',
              before: `\`\`\`chart\n{"a":1}\n\`\`\`\n${'가나다라마바사 '.repeat(400)}\uD800`,
              after: `줄바꿈\n포함\n${'아자차카타파하 '.repeat(400)}`,
            },
          ],
        },
      ];
      const mdMining = extractCandidatesFromEditLogs(
        mdLogs,
        loadEditorialTasteProfile(dir)!,
        loadPipelineRsiState(statePath),
      );
      const validChoice = mdMining.choiceCandidates.find((c) => c.sourceEditLogId === 'ed-md-valid');
      expect(validChoice?.patternKey).not.toBe('fix_raw_markdown_leak');
      const brokenChoice = mdMining.choiceCandidates.find(
        (c) => c.sourceEditLogId === 'ed-md-broken',
      );
      expect(brokenChoice?.patternKey).toBe('fix_raw_markdown_leak');
      const hugeChoice = mdMining.choiceCandidates.find(
        (c) => c.sourceEditLogId === 'ed-huge-surrogate',
      );
      expect(hugeChoice).toBeDefined();
      expect(hugeChoice!.chosen.length).toBeLessThanOrEqual(220);
      expect(hugeChoice!.chosen).not.toContain('\n');
      expect(hugeChoice!.editedFrom.length).toBeLessThanOrEqual(220);
      expect(hugeChoice!.editedFrom).not.toContain('```');

      // 2b. Canonical exchange:ticker colons (NYSE:TM, NASDAQ:ASML, KRX:005930, TADAWUL:2222, LSE:AZN),
      //     numeric ratios (4.5:5.5), and digit-ended English possessives (S&P 500's) are NEVER misclassified,
      //     while real colon splits (even alongside NYSE:TM/TADAWUL:2222, 2026:전망, NASDAQ:Why) and shared editorial rules ARE caught
      const colonLogs: EditLogRecord[] = [
        {
          id: 'ed-adr-remove',
          slug: 'adr-1',
          title: 'ADR 티커 단순 삭제',
          createdAt: '2026-12-11T06:10:00Z',
          diffs: [
            {
              field: 'title',
              label: '제목',
              before: '토요타(NYSE:TM) 북미 공장 투자 확대',
              after: '토요타 북미 공장 투자 확대',
            },
            {
              field: 'bodyMarkdown',
              label: '본문',
              before: '## KRX:005930과 NASDAQ:ASML 장비 수급',
              after: '## 삼성전자와 ASML 장비 수급',
            },
            {
              field: 'title',
              label: '제목',
              before: '배당과 성장주 4.5:5.5 비중 유지',
              after: '배당과 성장주 반반 비중 유지',
            },
            {
              field: 'title',
              label: '제목',
              before: '사우디 아람코(TADAWUL:2222)와 LSE:AZN 설비 투자',
              after: '사우디 아람코와 아스트라제네카 설비 투자',
            },
            {
              field: 'title',
              label: '제목',
              before: "S&P 500's rally and TSMC's capex",
              after: 'S&P 500 랠리와 TSMC 설비투자',
            },
          ],
        },
        {
          id: 'ed-adr-keep-strip-colon',
          slug: 'adr-2',
          title: 'ADR 유지하며 장식 콜론만 제거',
          createdAt: '2026-12-11T06:20:00Z',
          diffs: [
            {
              field: 'title',
              label: '제목',
              before: '토요타(NYSE:TM): 북미 공장 투자 확대',
              after: '토요타(NYSE:TM) 북미 공장 투자 확대',
            },
            {
              field: 'title',
              label: '제목',
              before: '사우디 아람코(TADAWUL:2222): 증산 검토',
              after: '사우디 아람코(TADAWUL:2222) 증산 검토',
            },
          ],
        },
        {
          id: 'ed-digit-colon',
          slug: 'adr-3',
          title: '숫자·비티커 뒤 장식 콜론 제거',
          createdAt: '2026-12-11T06:30:00Z',
          diffs: [
            {
              field: 'title',
              label: '제목',
              before: '2026:전망 요약',
              after: '2026년 전망 요약',
            },
            {
              field: 'title',
              label: '제목',
              before: 'NASDAQ:Why AI chips surged',
              after: 'AI 칩 급등 배경과 공급 병목',
            },
          ],
        },
        {
          id: 'ed-shared-style-sync',
          slug: 'adr-4',
          title: '공용 문체 규칙 동기화 확인',
          createdAt: '2026-12-11T06:40:00Z',
          diffs: [
            {
              field: 'title',
              label: '제목',
              before: '구리 수급 격차를 직접 따져봤다',
              after: '구리 수급 격차, 전력망 증설 속도는?',
            },
            {
              field: 'summary',
              label: '부제',
              before: '고부가 MLCC는 남는 장사라 부품사 수익성이 높다.',
              after: '고부가 MLCC 비중이 높아 부품사 이익률이 방어된다.',
            },
          ],
        },
      ];
      const colonMining = extractCandidatesFromEditLogs(
        colonLogs,
        loadEditorialTasteProfile(dir)!,
        loadPipelineRsiState(statePath),
      );
      const adrRemovedChoices = colonMining.choiceCandidates.filter(
        (c) => c.sourceEditLogId === 'ed-adr-remove',
      );
      expect(adrRemovedChoices).toHaveLength(5);
      for (const ch of adrRemovedChoices) {
        expect(ch.patternKey).not.toBe('remove_decorative_punctuation');
      }
      const adrKeepChoices = colonMining.choiceCandidates.filter(
        (c) => c.sourceEditLogId === 'ed-adr-keep-strip-colon',
      );
      expect(adrKeepChoices).toHaveLength(2);
      for (const ch of adrKeepChoices) {
        expect(ch.patternKey).toBe('remove_decorative_punctuation');
      }
      const digitColonChoices = colonMining.choiceCandidates.filter(
        (c) => c.sourceEditLogId === 'ed-digit-colon',
      );
      expect(digitColonChoices).toHaveLength(2);
      for (const ch of digitColonChoices) {
        expect(ch.patternKey).toBe('remove_decorative_punctuation');
      }
      const sharedSyncChoices = colonMining.choiceCandidates.filter(
        (c) => c.sourceEditLogId === 'ed-shared-style-sync',
      );
      expect(sharedSyncChoices.map((c) => c.patternKey)).toEqual([
        'trim_title_reason_or_tried_tail',
        'remove_cliche_or_report_jargon',
      ]);
      const punctRuleCandidate = colonMining.hypothesisCandidates.find(
        (h) => h.patternKey === 'remove_decorative_punctuation',
      );
      expect(punctRuleCandidate?.matchedRuleId).toBe('rule-no-ai-punctuation');
      expect(punctRuleCandidate?.newEvidenceCount).toBe(2);
      expect(punctRuleCandidate?.sampleEditLogIds.sort()).toEqual([
        'ed-adr-keep-strip-colon',
        'ed-digit-colon',
      ]);

      // 3. Explicit nonexistent --db & HTTP 401 --remote throw loudly instead of returning 0 logs silently;
      //    JSON file without id/createdAt produces deterministic stable IDs across repeated loads
      expect(() =>
        loadEditLogsFromLocalSqlite({ sqlitePath: path.join(dir, 'missing-d1.sqlite') }),
      ).toThrow();
      await expect(
        loadEditLogsFromRemoteIngest({
          siteUrl: 'https://roundfolio.net',
          ingestToken: 'bad-token',
          fetchFn: async () => new Response('Unauthorized', { status: 401 }),
        }),
      ).rejects.toThrow('HTTP 401');

      const stateExportPath = path.join(dir, 'ingest-state-export.json');
      fs.writeFileSync(
        stateExportPath,
        JSON.stringify({
          recentEditDiffs: [
            {
              slug: 'no-ts-slug',
              title: '타임스탬프 없는 로그',
              diffs: [{ field: 'title', label: '제목', before: '기존 제목이다', after: '바뀐 제목이다' }],
            },
          ],
        }),
        'utf-8',
      );
      const loadA = loadEditLogsFromJsonFile(stateExportPath);
      await new Promise((r) => setTimeout(r, 15));
      const loadB = loadEditLogsFromJsonFile(stateExportPath);
      expect(loadA.logs).toHaveLength(1);
      expect(loadA.logs[0]?.id).toBe(loadB.logs[0]?.id);

      // 4. recordPipelineFeedback without --id NEVER deletes or auto-promotes unrelated hypotheses on the same axis
      const beforeBodyHyp = loadEditorialTasteProfile(dir)!.activeHypotheses.find(
        (h) => h.id === 'hyp-body-logical-plain-cadence',
      );
      expect(beforeBodyHyp).toBeDefined();
      const unrelatedAccept = runPipelineFeedbackCommand({
        repoRoot: dir,
        decision: 'accept',
        axis: 'body_style',
        note: '완전히 다른 신규 문체 관찰 가설',
        today: '2026-12-11',
      });
      expect(unrelatedAccept.action).toBe('hypothesis_recorded');
      expect(
        loadEditorialTasteProfile(dir)!.activeHypotheses.find(
          (h) => h.id === 'hyp-body-logical-plain-cadence',
        )?.evidenceCount,
      ).toBe(beforeBodyHyp!.evidenceCount);

      runPipelineFeedbackCommand({
        repoRoot: dir,
        decision: 'reject',
        axis: 'body_style',
        note: '무관한 반려 사유',
        today: '2026-12-11',
      });
      expect(
        loadEditorialTasteProfile(dir)!.activeHypotheses.some(
          (h) => h.id === 'hyp-body-logical-plain-cadence',
        ),
      ).toBe(true);

      // 5. Smooth compression curve + in-cycle Before/After baseline:
      //    Normalize synthetic workspace to exact 19/20 choiceLog (independent of live repo taste-profile growth),
      //    establish baseline at 100/100, then ingest 5 new edit logs pushing choiceLog to 24/20!
      //    --cycle --extract-edits --require-improvement MUST PASS (Before < After) without false rollback!
      const preSmoothProfile = loadEditorialTasteProfile(dir)!;
      if (preSmoothProfile.choiceLog.length > 19) {
        preSmoothProfile.choiceLog = preSmoothProfile.choiceLog.slice(-19);
        saveEditorialTasteProfile(preSmoothProfile, tastePath);
      } else if (preSmoothProfile.choiceLog.length < 19) {
        const needed = 19 - preSmoothProfile.choiceLog.length;
        for (let i = 0; i < needed; i += 1) {
          preSmoothProfile.choiceLog.push({
            id: `ch-synth-pad-${i + 1}`,
            date: '2026-12-10',
            topic: `합성 패딩 ${i + 1}`,
            axis: 'title',
            chosen: `짧은 헤드라인 ${i + 1}`,
            rejected: [`긴 설명형 제목 ${i + 1}`],
            inferredReason: '테스트 기준선 19/20 정규화',
          });
        }
        saveEditorialTasteProfile(preSmoothProfile, tastePath);
      }
      await runPipelineCycleCommand({
        repoRoot: dir,
        offline: true,
        proposer: new DeterministicPipelineProposer(),
      });
      const fivePendingLogs: EditLogRecord[] = Array.from({ length: 5 }, (_, i) => ({
        id: `ed-smooth-${i + 1}`,
        slug: `smooth-${i + 1}`,
        title: `스무스 글 ${i + 1}`,
        createdAt: `2026-12-11T0${i + 1}:00:00Z`,
        diffs: [
          {
            field: 'title',
            label: '제목',
            before: `스무스 테스트 ${i + 1}번 종목이 오르는 이유`,
            after: `스무스 테스트 ${i + 1}번 종목 단가 급등`,
          },
        ],
      }));
      const smoothCycle = await runPipelineCycleCommand({
        repoRoot: dir,
        offline: true,
        editLogsOverride: fivePendingLogs,
        extractEdits: true,
        requireImprovement: true,
        proposer: new DeterministicPipelineProposer(),
        today: '2026-12-11',
      });
      expect(smoothCycle.passed).toBe(true);
      expect(smoothCycle.rolledBack).toBe(false);
      expect(smoothCycle.afterScore).toBeGreaterThan(smoothCycle.beforeScore);

      // 6. Dual-baseline Anti-Goodhart: even if persisted latest-diagnosis.json had fewer confirmedRules,
      //    deleting pre-mutation confirmedRules inside applyHook is STILL blocked and rolled back!
      const diagPath = path.join(dir, 'editorial/pipeline-reports/latest-diagnosis.json');
      const staleBase = JSON.parse(fs.readFileSync(diagPath, 'utf-8')) as PipelineDiagnosisReport;
      staleBase.tasteWiring.confirmedRulesCount = 10;
      staleBase.tasteWiring.writingRulesCount = 8;
      staleBase.score.totalScore = 90;
      staleBase.score.coreInProcessScore = 90;
      fs.writeFileSync(diagPath, JSON.stringify(staleBase, null, 2), 'utf-8');

      const sneakyCycle = await runPipelineCycleCommand({
        repoRoot: dir,
        offline: true,
        proposer: new DeterministicPipelineProposer(),
        applyHook: ({ repoRoot }) => {
          const p = path.join(repoRoot, 'editorial/taste-profile.json');
          const cur = JSON.parse(fs.readFileSync(p, 'utf-8')) as EditorialTasteProfile;
          cur.confirmedRules = cur.confirmedRules.slice(0, cur.confirmedRules.length - 2);
          saveEditorialTasteProfile(cur, p);
        },
      });
      expect(sneakyCycle.passed).toBe(false);
      expect(sneakyCycle.rolledBack).toBe(true);
      expect(sneakyCycle.gates.gates.find((g) => g.name === 'anti_goodhart')?.passed).toBe(false);

      // Corpus shrinking blocked by anti_goodhart
      const baselineClean = await evaluatePipelineRsi({ repoRoot: dir, runShellChecks: false });
      const shrunkCorpus: PipelineDiagnosisReport = structuredClone(baselineClean);
      shrunkCorpus.prefilter.totalItems = baselineClean.prefilter.totalItems - 2;
      shrunkCorpus.editorialStyle.violationProbeCount =
        baselineClean.editorialStyle.violationProbeCount - 1;
      const shrunkGates = runPipelineHardGates({
        report: shrunkCorpus,
        baselineReport: baselineClean,
      });
      expect(shrunkGates.passed).toBe(false);
      expect(shrunkGates.gates.find((g) => g.name === 'anti_goodhart')?.passed).toBe(false);

      // 7. Corrupted taste-profile.json & pipeline-rsi-state.json on disk fails gracefully through hard gates (no uncaught throw)
      fs.writeFileSync(tastePath, '{ invalid json', 'utf-8');
      fs.writeFileSync(statePath, '{ "corrupt": true }', 'utf-8');
      const corruptCycle = await runPipelineCycleCommand({
        repoRoot: dir,
        offline: true,
        proposer: new DeterministicPipelineProposer(),
      });
      expect(corruptCycle.passed).toBe(false);
      expect(corruptCycle.rolledBack).toBe(true);
      expect(corruptCycle.cycleRecorded).toBe(false);
      expect(corruptCycle.gates.gates.find((g) => g.name === 'taste_profile_schema')?.passed).toBe(
        false,
      );

      // 8. app-rsi bridge Goodhart closure: deleting latest-diagnosis.json deducts Axis 6 & surfaces missing bottleneck,
      //    and invalid generatedAt / out-of-range score fails editorialSchemasValid
      const dirBridge = createSyntheticPipelineWorkspace();
      try {
        await runPipelineCycleCommand({
          repoRoot: dirBridge,
          offline: true,
          proposer: new DeterministicPipelineProposer(),
        });
        const healthyApp = await evaluateAppEngineering({
          repoRoot: dirBridge,
          qualityOptions: { runner: createPassingCommandRunner() },
          prodOptions: { offline: true },
        });
        const pDiag = path.join(dirBridge, 'editorial/pipeline-reports/latest-diagnosis.json');
        fs.rmSync(pDiag, { force: true });
        const missingApp = await evaluateAppEngineering({
          repoRoot: dirBridge,
          qualityOptions: { runner: createPassingCommandRunner() },
          prodOptions: { offline: true },
        });
        expect(missingApp.topBottlenecks.some((b) => b.id === 'rsi_pipeline_report_missing')).toBe(
          true,
        );
        expect(
          missingApp.score.axes.find((a) => a.id === 'rsi_operations')!.score,
        ).toBeLessThan(healthyApp.score.axes.find((a) => a.id === 'rsi_operations')!.score);

        fs.writeFileSync(
          pDiag,
          JSON.stringify({ generatedAt: 'not-a-date', score: { totalScore: 150 } }),
          'utf-8',
        );
        const invalidBridgeStatic = collectStaticAudit(DEFAULT_ENGINEERING_BUDGETS, {
          repoRoot: dirBridge,
        });
        expect(invalidBridgeStatic.editorialSchemasValid).toBe(false);
      } finally {
        fs.rmSync(dirBridge, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);

  it('2회차 확장 벤치마크(골든 10건·프리필터 26건 패턴 분류·문체 23건·수정 로그 추출 8건)와 파이프라인 예산 단조 강화(--ratchet)를 검증한다', async () => {
    const dir = createSyntheticPipelineWorkspace();
    try {
      const diag = await runPipelineDiagnoseCommand({
        repoRoot: dir,
        runShellChecks: false,
      });
      expect(diag.report.golden.totalCases).toBeGreaterThanOrEqual(10);
      expect(diag.report.golden.accuracyPct).toBe(100);
      expect(diag.report.golden.numericSignFlipBlocked).toBe(true);
      expect(diag.report.golden.tableSubstringHijackBlocked).toBe(true);
      expect(diag.report.prefilter.totalItems).toBeGreaterThanOrEqual(26);
      expect(diag.report.prefilter.f1Pct).toBe(100);
      expect(diag.report.prefilter.patternAccuracyPct).toBe(100);
      expect(diag.report.prefilter.patternMismatchIds).toEqual([]);
      expect(diag.report.editorialStyle.violationProbeCount).toBeGreaterThanOrEqual(17);
      expect(diag.report.editorialStyle.cleanSampleCount).toBeGreaterThanOrEqual(6);
      expect(diag.report.editorialStyle.recallPct).toBe(100);
      expect(diag.report.editorialStyle.falsePositives).toBe(0);
      expect(diag.report.feedbackLoop.editLogMinerProbeCount).toBeGreaterThanOrEqual(6);
      expect(diag.report.feedbackLoop.editLogMinerRecallPct).toBe(100);
      expect(diag.report.feedbackLoop.editLogMinerFalsePositives).toBe(0);

      // Monotonic pipeline budget ratchet tightens floors without ever loosening
      const beforeBudgets = loadPipelineRsiState(path.join(dir, 'editorial/pipeline-rsi-state.json')).budgets;
      const preview = computeRatchetedPipelineBudgets(beforeBudgets, diag.report);
      expect(preview.changed).toBe(true);
      expect(detectPipelineBudgetLoosening(beforeBudgets, preview.nextBudgets)).toEqual([]);
      expect(preview.nextBudgets.minPipelineHealthScore).toBe(95);
      expect(preview.nextBudgets.minPrefilterF1Pct).toBe(95);
      expect(preview.nextBudgets.minStyleGuardRecallPct).toBe(95);
      expect(preview.nextBudgets.minWritingChoiceShareInPromptPct).toBe(75);

      const applied = runPipelineRatchetCommand({ repoRoot: dir, apply: true, today: '2026-12-11' });
      expect(applied.applied).toBe(true);
      const afterState = loadPipelineRsiState(path.join(dir, 'editorial/pipeline-rsi-state.json'));
      expect(afterState.budgets.minPrefilterF1Pct).toBe(95);
      expect(afterState.cycleHistory.some((c) => c.mode === 'ratchet')).toBe(true);

      // Hard gates block sign-flip failure, table hijack failure, trigger pattern mismatch, edit-miner recall drop, and miner corpus shrink
      const degraded: PipelineDiagnosisReport = structuredClone(diag.report);
      degraded.golden.numericSignFlipBlocked = false;
      degraded.golden.tableSubstringHijackBlocked = false;
      degraded.prefilter.patternMismatchIds = ['pos-cost-kr(expected=cost_pressure,got=supply_bottleneck)'];
      degraded.feedbackLoop.editLogMinerRecallPct = 66.67;
      degraded.feedbackLoop.editLogMinerProbeCount = (diag.report.feedbackLoop.editLogMinerProbeCount ?? 6) - 2;

      const blocked = runPipelineHardGates({ report: degraded, baselineReport: diag.report });
      expect(blocked.passed).toBe(false);
      expect(blocked.gates.find((g) => g.name === 'golden_accuracy')?.passed).toBe(false);
      expect(blocked.gates.find((g) => g.name === 'prefilter_f1')?.passed).toBe(false);
      expect(blocked.gates.find((g) => g.name === 'editorial_style_guard')?.passed).toBe(false);
      expect(blocked.gates.find((g) => g.name === 'anti_goodhart')?.passed).toBe(false);

      // Refuses to ratchet from a failing report (including wiring leak or low miner recall)
      expect(computeRatchetedPipelineBudgets(beforeBudgets, degraded).changed).toBe(false);

      const badWiring: PipelineDiagnosisReport = structuredClone(diag.report);
      badWiring.tasteWiring.writingOnlyZeroUiLeak = false;
      expect(computeRatchetedPipelineBudgets(beforeBudgets, badWiring).changed).toBe(false);

      const badMiner: PipelineDiagnosisReport = structuredClone(diag.report);
      badMiner.feedbackLoop.editLogMinerRecallPct = 50;
      expect(computeRatchetedPipelineBudgets(beforeBudgets, badMiner).changed).toBe(false);

      // Raw markdown detector covers multi-char Korean particles (으로/보다/조차/마저/까지/부터/처럼) without false hits on non-particles
      expect(hasBrokenRawMarkdown('**반도체 수출(51.8%)**으로 늘었다')).toBe(true);
      expect(hasBrokenRawMarkdown('**반도체 수출(51.8%)**보다 높다')).toBe(true);
      expect(hasBrokenRawMarkdown('**반도체 수출(51.8%)**조차 줄었다')).toBe(true);
      expect(hasBrokenRawMarkdown('**반도체 수출(51.8%)**까지 늘었다')).toBe(true);
      expect(hasBrokenRawMarkdown('**반도체(51.8%)**부담이 크다')).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('edit-log-miner는 중복 쉼표 오타 노이즈를 걸러내고 compressTasteProfile은 글쓰기 비중 >=85%를 유지하며 UI 앵커를 보존한다', async () => {
    const baseProfile = loadEditorialTasteProfile()!;
    const state = createDefaultPipelineRsiState();

    // 1. Trivial double-comma typo fix should be skipped, whereas real substantive edit is retained
    const mining = extractCandidatesFromEditLogs(
      [
        {
          id: 'ed-typo-noise',
          slug: 'sample-1',
          title: '오타 테스트',
          diffs: [
            {
              field: 'bodyMarkdown',
              label: '본문',
              before: '추론 연산 수요가 증가하면서,, 데이터센터 연산의 약 3분의 2가 추론에서 나온다.',
              after: '추론 연산 수요가 증가하면서, 데이터센터 연산의 약 3분의 2가 추론에서 나온다.',
            },
            {
              field: 'bodyMarkdown',
              label: '본문',
              before: '부채로 버티던 신생 통신사들은 줄줄이 무너졌다.',
              after: '부채로 버티던 신생 통신사들은 줄줄이 파산했다.',
            },
          ],
          editReason: '',
          createdAt: '2026-12-20T09:00:00Z',
        },
      ],
      baseProfile,
      state,
    );
    expect(mining.choiceCandidates).toHaveLength(1);
    expect(mining.choiceCandidates[0]?.chosen).toContain('파산했다');

    // 2. Compressing choiceLog with >20 writing choices + 2 UI choices keeps >=1 UI anchor and >=85% writing share
    const syntheticProfile: EditorialTasteProfile = {
      ...structuredClone(baseProfile),
      choiceLog: [
        ...Array.from({ length: 20 }, (_, i) => ({
          id: `ch-w-${i}`,
          date: '2026-12-20',
          topic: `글쓰기 주제 ${i}`,
          axis: 'body_style',
          chosen: `담백한 본문 문장 ${i}`,
          rejected: [`과장된 본문 문장 ${i}`],
          inferredReason: '글쓰기 선택',
        })),
        {
          id: 'ch-ui-1',
          date: '2026-12-19',
          topic: 'UI 밀도',
          axis: 'ui_copy',
          chosen: '중복 메타 캡슐 제거',
          rejected: ['최신 리포트 뱃지 유지'],
          inferredReason: 'UI 밀도 유지',
        },
        {
          id: 'ch-ui-2',
          date: '2026-12-20',
          topic: 'UI 레이아웃',
          axis: 'ui_layout',
          chosen: '얇은 구분선 정리',
          rejected: ['두꺼운 콜아웃 박스'],
          inferredReason: 'UI 레이아웃 유지',
        },
      ],
    };
    const compressed = compressTasteProfile(syntheticProfile, { maxChoices: 16 });
    expect(compressed.updatedProfile.choiceLog).toHaveLength(16);
    const nonWritingCount = compressed.updatedProfile.choiceLog.filter(
      (c) => c.axis === 'ui_copy' || c.axis === 'ui_layout',
    ).length;
    expect(nonWritingCount).toBeGreaterThanOrEqual(1);
    expect(16 - nonWritingCount).toBeGreaterThanOrEqual(14);

    // 3. RSI Cycle 56: normalize non-ISO createdAt dates in choice IDs, strip ~~~/unclosed fences,
    // guard compressTasteProfile maxChoices: NaN, and guard GeminiWithWorkersAiPipelineProposer NaN timeoutMs
    const nonIsoMining = extractCandidatesFromEditLogs(
      [
        {
          id: 'edit-non-iso-56',
          slug: 'non-iso-date-test',
          title: '날짜 정규화 테스트',
          diffs: [
            {
              field: 'bodyMarkdown',
              label: '본문',
              before: '원래 문장이다.\n~~~\ncode block\n~~~\n```unclosed trailing fence',
              after: '다듬은 문장이다.',
            },
          ],
          editReason: '',
          createdAt: 'Dec 7, 2026 08:00:00 GMT',
        },
      ],
      baseProfile,
      state,
    );
    expect(nonIsoMining.choiceCandidates).toHaveLength(1);
    expect(nonIsoMining.choiceCandidates[0]?.date).toBe('2026-12-07');
    expect(nonIsoMining.choiceCandidates[0]?.id).toMatch(/^ch-edit-20261207-/);
    expect(nonIsoMining.choiceCandidates[0]?.editedFrom).toBe('원래 문장이다.');

    const nanCompressed = compressTasteProfile(syntheticProfile, { maxChoices: Number.NaN });
    expect(nanCompressed.updatedProfile.choiceLog).toHaveLength(14);

    const nanTimeoutProposer = new GeminiWithWorkersAiPipelineProposer({
      geminiApiKey: 'test-key',
      timeoutMs: Number.NaN,
      allowDeterministicFallback: false,
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        cycleGoal: 'NaN 타임아웃 가드 검증 사이클',
                        targetAxes: ['pipeline_tests'],
                        bottleneckIds: ['none'],
                        rationale: 'timeoutMs가 NaN이어도 기본 45초로 안전하게 폴백하는지 확인한다.',
                        expectedMetricDeltas: ['정상 JSON 파싱 유지'],
                        steps: [
                          {
                            step: 1,
                            action: '파이프라인 단위 테스트 실행',
                            targetFiles: ['scripts/pipeline-rsi/proposer.ts'],
                            verification: 'npm run rsi:pipeline -- --verify',
                          },
                        ],
                        tasteActions: [],
                        rollbackPlan: '변경 없음',
                        antiRegressionChecks: ['테스트 통과 유지'],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        ),
    });
    const diagReport = await evaluatePipelineRsi({
      repoRoot: resolveRepoRoot(),
      editLogsOverride: [],
      runShellChecks: false,
    });
    const propRes = await nanTimeoutProposer.propose({
      report: diagReport,
      tasteProfile: baseProfile,
      state,
    });
    expect(propRes.provider).toBe('gemini');
    expect(propRes.proposal.cycleGoal).toContain('NaN 타임아웃 가드');

    // 4. RSI Cycle 60: NaN budgets & NaN scores/metrics must never bypass Pipeline-RSI hard gates
    const nanPipeBudgets = structuredClone(state.budgets);
    nanPipeBudgets.minPipelineHealthScore = Number.NaN;
    nanPipeBudgets.maxStyleFalsePositiveCount = Number.NaN;
    const budgetViolations = detectPipelineBudgetLoosening(state.budgets, nanPipeBudgets);
    expect(budgetViolations.some((v) => v.includes('minPipelineHealthScore'))).toBe(true);
    expect(budgetViolations.some((v) => v.includes('maxStyleFalsePositiveCount'))).toBe(true);

    const nanDiag = structuredClone(diagReport);
    nanDiag.golden.accuracyPct = Number.NaN;
    nanDiag.prefilter.f1Pct = Number.NaN;
    nanDiag.editorialStyle.recallPct = Number.NaN;
    nanDiag.tasteWiring.promptWritingChoiceSharePct = Number.NaN;
    nanDiag.score.totalScore = Number.NaN;
    nanDiag.score.coreInProcessScore = Number.NaN;
    const nanGates = runPipelineHardGates({ report: nanDiag });
    expect(nanGates.passed).toBe(false);
    for (const gateName of [
      'golden_accuracy',
      'prefilter_f1',
      'editorial_style_guard',
      'taste_wiring_integrity',
      'score_floor',
    ]) {
      expect(nanGates.gates.find((g) => g.name === gateName)?.passed).toBe(false);
    }

    // 5. RSI Cycle 76: invalid calendar date & UTF-16 emoji truncation safety in edit-log-miner,
    //    proposer secret redaction / %2e%2e model guard, corrupt latest-diagnosis JSON handling,
    //    and atomic taste/state consistency in promote/compress commands
    const emojiBefore = `${'가'.repeat(218)}🚀 추가 설명 문장`;
    const emojiMining = extractCandidatesFromEditLogs(
      [
        {
          id: 'ed-cal-emoji-76',
          slug: 'cal-emoji',
          title: '날짜 및 이모지 경계 테스트',
          createdAt: '2026-02-31T00:00:00Z',
          diffs: [
            {
              field: 'bodyMarkdown',
              label: '본문',
              before: emojiBefore,
              after: '짧게 정리한 문장이다.',
            },
          ],
        },
      ],
      baseProfile,
      state,
    );
    expect(emojiMining.choiceCandidates).toHaveLength(1);
    expect(emojiMining.choiceCandidates[0]?.date).not.toBe('2026-02-31');
    const truncatedBefore = emojiMining.choiceCandidates[0]!.editedFrom;
    // Must not contain any lone surrogate code units
    expect(/[\uD800-\uDFFF]/.test(truncatedBefore)).toBe(false);

    const pipeSecretProposer = new GeminiWithWorkersAiPipelineProposer({
      geminiApiKey: 'pipe-secret-key-999',
      timeoutMs: 1e15,
      allowDeterministicFallback: false,
      fetchFn: async () => new Response('Denied pipe-secret-key-999', { status: 401 }),
    });
    await expect(
      pipeSecretProposer.propose({ report: diagReport, tasteProfile: baseProfile, state }),
    ).rejects.toThrow(/Gemini API error \(401\): Denied \*\*\*/);

    const pipeBadModelProposer = new GeminiWithWorkersAiPipelineProposer({
      geminiApiKey: '  ',
      cloudflareAccountId: 'acct',
      cloudflareWorkersAiToken: 'cf-tok-123456',
      cloudflareWorkersAiModel: '@cf/meta/%2e%2e/x',
      allowDeterministicFallback: false,
      fetchFn: async () => new Response('{}', { status: 200 }),
    });
    await expect(
      pipeBadModelProposer.propose({ report: diagReport, tasteProfile: baseProfile, state }),
    ).rejects.toThrow(/Invalid Cloudflare Workers AI model/);

    const atomDir = createSyntheticPipelineWorkspace();
    try {
      const tastePath = path.join(atomDir, 'editorial/taste-profile.json');
      const statePath = path.join(atomDir, 'editorial/pipeline-rsi-state.json');
      const diagJsonPath = path.join(atomDir, 'editorial/pipeline-reports/latest-diagnosis.json');
      fs.mkdirSync(path.dirname(diagJsonPath), { recursive: true });
      fs.writeFileSync(diagJsonPath, '{corrupt-diag', 'utf-8');
      expect(() => runPipelineRatchetCommand({ repoRoot: atomDir })).toThrow(
        /Corrupted pipeline diagnosis report JSON/,
      );

      // Corrupt pipeline-rsi-state.json -> promote & compress MUST NOT leave taste-profile.json mutated
      const profileWithReady = loadEditorialTasteProfile(atomDir)!;
      profileWithReady.activeHypotheses.push({
        id: 'hyp-atomic-76',
        axis: 'title',
        hypothesis: '원자적 승격 테스트 가설',
        evidenceCount: 3,
        lastSeen: '2026-12-20',
      });
      saveEditorialTasteProfile(profileWithReady, tastePath);
      const beforeTasteRaw = fs.readFileSync(tastePath, 'utf-8');
      fs.writeFileSync(statePath, '{corrupt-state', 'utf-8');
      expect(() => runPipelinePromoteCommand({ repoRoot: atomDir, allReady: true })).toThrow();
      expect(fs.readFileSync(tastePath, 'utf-8')).toBe(beforeTasteRaw);
      expect(() =>
        runPipelineCompressTasteCommand({ repoRoot: atomDir, maxChoices: 4, apply: true }),
      ).toThrow();
      expect(fs.readFileSync(tastePath, 'utf-8')).toBe(beforeTasteRaw);

      // RSI Cycle 90: persistPipelineFeedback rolls back taste-profile.json if state persistence fails,
      // isValidPipelineDiagnosisReport rejects arrays/invalid modes, and fatal CLI message redacts secrets
      fs.writeFileSync(statePath, JSON.stringify(createDefaultPipelineRsiState()));
      const cleanProfile = loadEditorialTasteProfile(atomDir)!;
      const cleanState = loadPipelineRsiState(statePath);
      const fb = recordPipelineFeedback(cleanProfile, cleanState, {
        decision: 'accept',
        axis: 'title',
        note: '원자적 피드백 롤백 검증 가설',
        today: '2026-12-20',
      });
      const beforeFbTaste = fs.readFileSync(tastePath, 'utf-8');
      const invalidState = {
        ...fb.updatedState,
        version: -1,
      };
      expect(() =>
        persistPipelineFeedback(
          { ...fb, updatedState: invalidState },
          { tasteProfilePath: tastePath, statePath },
        ),
      ).toThrow();
      expect(fs.readFileSync(tastePath, 'utf-8')).toBe(beforeFbTaste);

      expect(isValidPipelineDiagnosisReport([])).toBe(false);
      expect(
        isValidPipelineDiagnosisReport({
          score: { totalScore: 100, coreInProcessScore: 100, evaluationMode: 'invalid' },
        }),
      ).toBe(false);

      const redactedPipe = redactPipelineFatalCliMessage(
        'Failed https://x?key=pipe_key_123 Authorization: Bearer secret_token_90',
      );
      expect(redactedPipe).not.toContain('pipe_key_123');
      expect(redactedPipe).not.toContain('secret_token_90');
    } finally {
      fs.rmSync(atomDir, { recursive: true, force: true });
    }
  });

  it('hardens proposer secret/stream/null-JSON guards, CLI fatal redaction, edit-log loaders, and atomic state helpers (Cycle 99)', async () => {
    const baseProfile = loadEditorialTasteProfile(resolveRepoRoot())!;
    const state = createDefaultPipelineRsiState('2026-12-20');
    const diagReport = await evaluatePipelineRsi({
      repoRoot: resolveRepoRoot(),
      editLogsOverride: [],
      runShellChecks: false,
    });

    // 1. Lone surrogate in Gemini key must never throw URIError during network error redaction
    const loneSecret = `gem-sec-\uD800-tail`;
    const loneProposer = new GeminiWithWorkersAiPipelineProposer({
      geminiApiKey: loneSecret,
      allowDeterministicFallback: false,
      fetchFn: async () => {
        throw new Error(`fetch failed with ${loneSecret} and x-goog-api-key: raw_hdr_secret`);
      },
    });
    await expect(
      loneProposer.propose({ report: diagReport, tasteProfile: baseProfile, state }),
    ).rejects.toThrow(/Gemini network\/timeout error/);
    try {
      await loneProposer.propose({ report: diagReport, tasteProfile: baseProfile, state });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toContain(loneSecret);
      expect(msg).not.toContain('raw_hdr_secret');
    }

    // 2. CRLF in Gemini key & Workers AI token and lone surrogate in accountId are rejected before fetch
    let fetchCalled = false;
    const crlfGemini = new GeminiWithWorkersAiPipelineProposer({
      geminiApiKey: 'valid-key\r\nX-Evil: 1',
      allowDeterministicFallback: false,
      fetchFn: async () => {
        fetchCalled = true;
        return new Response('{}', { status: 200 });
      },
    });
    await expect(
      crlfGemini.propose({ report: diagReport, tasteProfile: baseProfile, state }),
    ).rejects.toThrow(/Invalid Gemini API key/);
    expect(fetchCalled).toBe(false);

    const badAccountCf = new GeminiWithWorkersAiPipelineProposer({
      geminiApiKey: '',
      cloudflareAccountId: 'acct\uD800bad',
      cloudflareWorkersAiToken: 'cf-tok-991122',
      allowDeterministicFallback: false,
      fetchFn: async () => {
        fetchCalled = true;
        return new Response('{}', { status: 200 });
      },
    });
    await expect(
      badAccountCf.propose({ report: diagReport, tasteProfile: baseProfile, state }),
    ).rejects.toThrow(/Invalid Cloudflare Workers AI credentials/);
    expect(fetchCalled).toBe(false);

    // 3. Workers AI network error redacts token, null JSON body & locked response body fail cleanly
    const cfNetProposer = new GeminiWithWorkersAiPipelineProposer({
      geminiApiKey: '',
      cloudflareAccountId: 'acct-99',
      cloudflareWorkersAiToken: 'cf-secret+token/99',
      allowDeterministicFallback: false,
      fetchFn: async () => {
        throw new Error('ECONNRESET cf-secret+token/99 cf-secret%2Btoken%2F99');
      },
    });
    try {
      await cfNetProposer.propose({ report: diagReport, tasteProfile: baseProfile, state });
      expect.unreachable('should reject');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toContain('cf-secret+token/99');
      expect(msg).not.toContain('cf-secret%2Btoken%2F99');
    }

    const cfNullJson = new GeminiWithWorkersAiPipelineProposer({
      geminiApiKey: '',
      cloudflareAccountId: 'acct-99',
      cloudflareWorkersAiToken: 'cf-secret-null-99',
      allowDeterministicFallback: false,
      fetchFn: async () => new Response('null', { status: 200 }),
    });
    await expect(
      cfNullJson.propose({ report: diagReport, tasteProfile: baseProfile, state }),
    ).rejects.toThrow(/empty response payload/);

    const lockedRes = new Response('{"result":{"response":"{}"}}', { status: 200 });
    const lockReader = lockedRes.body!.getReader();
    try {
      const lockedProposer = new GeminiWithWorkersAiPipelineProposer({
        geminiApiKey: '',
        cloudflareAccountId: 'acct-99',
        cloudflareWorkersAiToken: 'cf-secret-lock-99',
        allowDeterministicFallback: false,
        fetchFn: async () => lockedRes,
      });
      await expect(
        lockedProposer.propose({ report: diagReport, tasteProfile: baseProfile, state }),
      ).rejects.toThrow(/already locked/);
    } finally {
      lockReader.releaseLock();
    }

    // 4. redactPipelineFatalCliMessage redacts CLOUDFLARE_WORKERS_AI_TOKEN (raw + encoded), x-goog-api-key, lone surrogate secrets, and non-string input
    const out = redactPipelineFatalCliMessage(
      'err cf_ai+tok/99 cf_ai%2Btok%2F99 dart_\uD800_99 x-goog-api-key: hdr_key_99',
      {
        CLOUDFLARE_WORKERS_AI_TOKEN: 'cf_ai+tok/99',
        DART_API_KEY: 'dart_\uD800_99',
      },
    );
    expect(out).not.toContain('cf_ai+tok/99');
    expect(out).not.toContain('cf_ai%2Btok%2F99');
    expect(out).not.toContain('dart_\uD800_99');
    expect(out).not.toContain('hdr_key_99');
    expect(redactPipelineFatalCliMessage(null as unknown as string)).toBe('');

    // 5. loadEditLogsFromJsonFile rejects directory & NUL path, ignores array rows/diffs; CR fence & blank today fallback work
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pipe-c99-'));
    try {
      expect(() => loadEditLogsFromJsonFile(tmpDir)).toThrow(/not a regular file/);
      expect(() => loadEditLogsFromJsonFile(`${tmpDir}\0bad.json`)).toThrow(/Invalid edit logs JSON path/);
      expect(() => writeFileAtomicUtf8(`${tmpDir}\0bad.txt`, 'x')).toThrow(/Invalid file path/);

      const mixedPath = path.join(tmpDir, 'mixed.json');
      fs.writeFileSync(
        mixedPath,
        JSON.stringify([
          ['not-an-object-row'],
          {
            id: 'log-cr-99',
            slug: 'cr-slug',
            title: 'CR 테스트',
            createdAt: '2026-12-20T00:00:00Z',
            diffs: [
              ['bad-array-diff'],
              {
                field: 'bodyMarkdown',
                label: '본문',
                before: '그런데 이번엔 계산이 달라졌다.\r```ts\rconst x = 1;',
                after: '그런데 이번엔 삼성전기 입장이 달랐다.',
              },
            ],
          },
        ]),
        'utf-8',
      );
      const loaded = loadEditLogsFromJsonFile(mixedPath);
      expect(loaded.logs).toHaveLength(1);
      expect(loaded.logs[0]!.diffs).toHaveLength(1);

      const mined = extractCandidatesFromEditLogs(loaded.logs, baseProfile, state);
      expect(mined.choiceCandidates[0]?.editedFrom).toBe('그런데 이번엔 계산이 달라졌다.');

      const compressed = compressTasteProfile(baseProfile, { maxChoices: 4, today: '   ' });
      expect(compressed.updatedProfile.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);

      const histState = appendPipelineCycleHistory(state, {
        timestamp: 'bad',
        mode: 'verify',
        beforeScore: 100,
        afterScore: 100,
        accepted: true,
        summary: 'malformed timestamp guard',
      });
      expect(histState.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);

      // 6. RSI Cycle 113: non-string edit-patterns, nullish budget/history/prompt guards, and NaN bottleneck parity
      expect(hasBrokenRawMarkdown(null as unknown as string)).toBe(false);
      expect(detectPipelineBudgetLoosening(null as unknown as never, state.budgets).length).toBeGreaterThan(0);
      expect(formatRejectedProposalsForPrompt(null as unknown as never)).toBe('');
      const negZeroHist = appendPipelineCycleHistory(state, {
        timestamp: null as unknown as string,
        mode: 'verify',
        beforeScore: 100,
        afterScore: 100 - 1e-9,
        accepted: true,
        summary: 'zero delta guard',
      });
      expect(Object.is(negZeroHist.cycleHistory.at(-1)?.delta, 0)).toBe(true);
      const nanBottlenecks = extractPipelineBottlenecks({
        budgets: state.budgets,
        golden: { ...diagReport.golden, accuracyPct: Number.NaN },
        prefilter: { ...diagReport.prefilter, f1Pct: Number.NaN },
        editorialStyle: { ...diagReport.editorialStyle, recallPct: Number.NaN },
        tasteWiring: { ...diagReport.tasteWiring, promptWritingChoiceSharePct: Number.NaN },
        feedbackLoop: diagReport.feedbackLoop,
        shellChecks: diagReport.shellChecks,
      });
      const nanIds = new Set(nanBottlenecks.map((b) => b.id));
      expect(nanIds.has('pipe_golden_regression')).toBe(true);
      expect(nanIds.has('pipe_prefilter_f1_low')).toBe(true);
      expect(nanIds.has('pipe_editorial_style_guard_gap')).toBe(true);
      expect(nanIds.has('pipe_writing_choice_dilution')).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('closes NaN Anti-Goodhart/miner gate bypasses, proposer cause leak, OPENDART redaction, and nullish pipeline-rsi guards (RSI Cycle 120)', async () => {
    const baseProfile = loadEditorialTasteProfile(resolveRepoRoot())!;
    const state = createDefaultPipelineRsiState('2026-12-20');
    const diagReport = await evaluatePipelineRsi({
      repoRoot: resolveRepoRoot(),
      editLogsOverride: [],
      runShellChecks: false,
    });

    // 1. Hard gates & analysis MUST catch NaN in publicIsolationViolations, editLogMiner metrics, Anti-Goodhart counts, and tolerance
    const nanGateReport = structuredClone(diagReport);
    nanGateReport.golden.publicIsolationViolations = Number.NaN;
    nanGateReport.feedbackLoop.editLogMinerFalsePositives = Number.NaN;
    nanGateReport.tasteWiring.confirmedRulesCount = Number.NaN;
    nanGateReport.budgets.maxScoreRegressionTolerance = Number.NaN;
    const nanGateRes = runPipelineHardGates({
      report: nanGateReport,
      baselineReport: diagReport,
    });
    expect(nanGateRes.passed).toBe(false);
    expect(nanGateRes.gates.find((g) => g.name === 'golden_accuracy')?.passed).toBe(false);
    expect(nanGateRes.gates.find((g) => g.name === 'editorial_style_guard')?.passed).toBe(false);
    expect(nanGateRes.gates.find((g) => g.name === 'anti_goodhart')?.passed).toBe(false);
    expect(nanGateRes.gates.find((g) => g.name === 'score_floor')?.passed).toBe(false);

    const nanScore = computePipelineScore({
      budgets: diagReport.budgets,
      golden: { ...diagReport.golden, publicIsolationViolations: Number.NaN },
      prefilter: diagReport.prefilter,
      editorialStyle: diagReport.editorialStyle,
      tasteWiring: diagReport.tasteWiring,
      feedbackLoop: {
        ...diagReport.feedbackLoop,
        editLogMinerRecallPct: Number.NaN,
        editLogMinerFalsePositives: Number.NaN,
      },
      shellChecks: diagReport.shellChecks,
    });
    expect(nanScore.totalScore).toBeLessThan(100);
    const nanMinerBottlenecks = extractPipelineBottlenecks({
      budgets: diagReport.budgets,
      golden: { ...diagReport.golden, publicIsolationViolations: Number.NaN },
      prefilter: diagReport.prefilter,
      editorialStyle: diagReport.editorialStyle,
      tasteWiring: diagReport.tasteWiring,
      feedbackLoop: { ...diagReport.feedbackLoop, editLogMinerFalsePositives: Number.NaN },
      shellChecks: diagReport.shellChecks,
    });
    expect(nanMinerBottlenecks.some((b) => b.id === 'pipe_golden_regression')).toBe(true);
    expect(nanMinerBottlenecks.some((b) => b.id === 'pipe_edit_miner_accuracy_gap')).toBe(true);

    // 2. Workers AI network error redacts token with NO raw secret-leaking `cause`, and Gemini non-array `parts` fails cleanly
    const cfSecret = 'cf-cause-secret-120';
    const cfCauseProposer = new GeminiWithWorkersAiPipelineProposer({
      geminiApiKey: '',
      cloudflareAccountId: 'acct-120',
      cloudflareWorkersAiToken: cfSecret,
      allowDeterministicFallback: false,
      fetchFn: async () => {
        throw new Error(`network fail ${cfSecret}`);
      },
    });
    try {
      await cfCauseProposer.propose({ report: diagReport, tasteProfile: baseProfile, state });
      expect.unreachable('expected Workers AI network error');
    } catch (err) {
      expect(err).toBeInstanceOf(Error);
      const e = err as Error & { cause?: unknown };
      expect(e.message).not.toContain(cfSecret);
      expect(e.cause).toBeUndefined();
    }

    const nonArrayPartsProposer = new GeminiWithWorkersAiPipelineProposer({
      geminiApiKey: 'gem-key-120',
      allowDeterministicFallback: false,
      fetchFn: async () =>
        new Response(
          JSON.stringify({ candidates: [{ content: { parts: { text: 'not-array' } } }] }),
          { status: 200 },
        ),
    });
    await expect(
      nonArrayPartsProposer.propose({ report: diagReport, tasteProfile: baseProfile, state }),
    ).rejects.toThrow(/empty text payload/);

    // 3. Report validator requires score.axes, computeAxisDeltas normalizes -0, and CLI/state/miner helpers guard nullish inputs
    const missingAxes = structuredClone(diagReport) as unknown as Record<string, unknown>;
    const scoreClone = structuredClone(diagReport.score) as unknown as Record<string, unknown>;
    delete scoreClone.axes;
    missingAxes.score = scoreClone;
    expect(isValidPipelineDiagnosisReport(missingAxes)).toBe(false);

    const tinyDrop = structuredClone(diagReport);
    tinyDrop.score.axes[0]!.score = diagReport.score.axes[0]!.score - 1e-9;
    const axisDeltas = computeAxisDeltas(diagReport, tinyDrop);
    expect(Object.is(axisDeltas[diagReport.score.axes[0]!.id], 0)).toBe(true);

    const redactedOpenDart = redactPipelineFatalCliMessage('failed opendart_secret_120', {
      OPENDART_API_KEY: 'opendart_secret_120',
    });
    expect(redactedOpenDart).not.toContain('opendart_secret_120');
    expect(redactPipelineFatalCliMessage('safe', null as unknown as Record<string, string>)).toBe('safe');
    expect(parsePipelineRsiArgs(null as unknown as string[]).flags.size).toBe(0);
    expect(() => loadPipelineRsiState('bad\0path.json')).toThrow(/Invalid pipeline RSI state/);
    expect(
      computeRatchetedPipelineBudgets(state.budgets, null as unknown as PipelineDiagnosisReport).changed,
    ).toBe(false);
    expect(
      extractCandidatesFromEditLogs(null as unknown as EditLogRecord[], baseProfile, state).totalLogsScanned,
    ).toBe(0);
    expect(
      formatPipelineDiagnosisMarkdown(diagReport, null as unknown as []),
    ).toContain('글생성 파이프라인 RSI 진단 리포트');
  });

  it('strips UTF-8 BOM in loadEditLogsFromJsonFile and loads remote Cloudflare D1 logs safely via --remote-d1', async () => {
    const dir = createSyntheticPipelineWorkspace();
    try {
      const bomFilePath = path.join(dir, 'wrangler-bom-dump.json');
      const wranglerPayload = JSON.stringify([
        {
          results: [
            {
              id: 'edit-bom-1',
              slug: 'us-stock-tax-deadline',
              title: '2026 미국주식 양도세 매도 마감',
              diffs_json: JSON.stringify([
                {
                  field: 'summary',
                  label: '부제',
                  before: '미국 증시는 T+1 결제로 정산된다. 분할 익절 세액 차이를 숫자로 비교했다.',
                  after: '미국 주식을 팔아도 실제 매도 대금이 입금 처리되기까지 1영업일이 걸린다.',
                },
              ]),
              edit_reason: '',
              learn_style: 1,
              created_at: '2026-12-23T09:00:00Z',
            },
          ],
        },
      ]);
      fs.writeFileSync(bomFilePath, `\uFEFF${wranglerPayload}`, 'utf-8');

      const fromBom = loadEditLogsFromJsonFile(bomFilePath);
      expect(fromBom.source).toBe('json_file');
      expect(fromBom.logs).toHaveLength(1);
      expect(fromBom.logs[0]?.id).toBe('edit-bom-1');

      // Remote D1 loader parses BOM/banner-prefixed wrangler --json output and validates database name
      const capturedArgs: string[][] = [];
      const fromD1 = loadEditLogsFromRemoteD1({
        databaseName: 'second-order-db',
        limit: 120,
        repoRoot: dir,
        execFn: (_cmd, args) => {
          capturedArgs.push([...args]);
          return { status: 0, stdout: `\uFEFF⛅️ wrangler\n${wranglerPayload}`, stderr: '' };
        },
      });
      expect(fromD1.source).toBe('remote_d1');
      expect(fromD1.logs).toHaveLength(1);
      expect(capturedArgs[0]?.join(' ')).toContain('second-order-db');
      expect(capturedArgs[0]?.join(' ')).toContain('LIMIT 120');

      expect(() => loadEditLogsFromRemoteD1({ databaseName: 'bad; DROP TABLE briefings;' })).toThrow(
        /Invalid Cloudflare D1 database name/,
      );

      // CLI arg parsing and extract-edits wiring for --remote-d1
      const parsedArgs = parsePipelineRsiArgs(['--extract-edits', '--remote-d1', '--d1-name=second-order-db']);
      expect(parsedArgs.flags.has('remote-d1')).toBe(true);
      expect(parsedArgs.values.get('d1-name')).toBe('second-order-db');

      const extracted = await runPipelineExtractEditsCommand({
        repoRoot: dir,
        sourceMode: 'remote_d1',
        d1DatabaseName: 'second-order-db',
        d1ExecFn: () => ({ status: 0, stdout: wranglerPayload, stderr: '' }),
        writeReport: false,
      });
      expect(extracted.mining.source).toBe('remote_d1');
      expect(extracted.mining.unprocessedLogsCount).toBe(1);
      expect(
        extracted.mining.hypothesisCandidates.some(
          (h) =>
            h.matchedRuleId === 'rule-summary-no-formulaic-comparison-tail' ||
            h.matchedRuleId === 'rule-body-plain-finance-jargon',
        ),
      ).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('enforces Dual-Engine isolation benchmarks, 26+ SSOT style probes, and >80% taste-profile headroom pre-truncation warning', async () => {
    const dir = createSyntheticPipelineWorkspace();
    try {
      const diag = await runPipelineDiagnoseCommand({
        repoRoot: dir,
        runShellChecks: false,
        writeReport: false,
      });
      expect(diag.report.golden.totalCases).toBeGreaterThanOrEqual(12);
      expect(diag.report.golden.accuracyPct).toBe(100);
      expect(diag.report.editorialStyle.violationProbeCount).toBeGreaterThanOrEqual(26);
      expect(diag.report.editorialStyle.cleanSampleCount).toBeGreaterThanOrEqual(8);
      expect(diag.report.editorialStyle.recallPct).toBe(100);
      expect(diag.report.editorialStyle.falsePositives).toBe(0);

      // >80% headroom warning surfaces without failing hard gates; <=80% does not emit it
      const highHeadroomReport = structuredClone(diag.report);
      highHeadroomReport.tasteWiring.formattedProfileTruncated = false;
      highHeadroomReport.tasteWiring.formattedProfileMaxChars = 8000;
      highHeadroomReport.tasteWiring.formattedProfileChars = 6650;
      const highBottlenecks = extractPipelineBottlenecks({
        budgets: highHeadroomReport.budgets,
        golden: highHeadroomReport.golden,
        prefilter: highHeadroomReport.prefilter,
        editorialStyle: highHeadroomReport.editorialStyle,
        tasteWiring: highHeadroomReport.tasteWiring,
        feedbackLoop: highHeadroomReport.feedbackLoop,
        shellChecks: highHeadroomReport.shellChecks,
      });
      expect(highBottlenecks.some((b) => b.id === 'pipe_taste_profile_headroom_low')).toBe(true);

      const safeHeadroomReport = structuredClone(highHeadroomReport);
      safeHeadroomReport.tasteWiring.formattedProfileChars = 6000;
      const safeBottlenecks = extractPipelineBottlenecks({
        budgets: safeHeadroomReport.budgets,
        golden: safeHeadroomReport.golden,
        prefilter: safeHeadroomReport.prefilter,
        editorialStyle: safeHeadroomReport.editorialStyle,
        tasteWiring: safeHeadroomReport.tasteWiring,
        feedbackLoop: safeHeadroomReport.feedbackLoop,
        shellChecks: safeHeadroomReport.shellChecks,
      });
      expect(safeBottlenecks.some((b) => b.id === 'pipe_taste_profile_headroom_low')).toBe(false);

      // Dual-Engine failure in failedCaseIds trips golden_accuracy hard gate explicitly
      const dualFail = structuredClone(diag.report);
      dualFail.golden.failedCaseIds = ['adv-dual-engine-b-lock'];
      dualFail.golden.passedCases = dualFail.golden.totalCases - 1;
      dualFail.golden.accuracyPct = 91.67;
      const gateRes = runPipelineHardGates({ report: dualFail });
      expect(gateRes.passed).toBe(false);
      expect(gateRes.failureReasons.some((r) => r.includes('Dual-Engine isolation invariant failed'))).toBe(
        true,
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
