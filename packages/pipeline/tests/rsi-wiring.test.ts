import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AiBriefingOutput } from '@second-order/shared';
import {
  auditEditorialStyle,
  hasDecorativePunctuation,
  hasForbiddenColon,
  sanitizeEditorialTitle,
  verifyExtractedNumbersAgainstSource,
  verifySecondOrderCandidate,
} from '../src/ai/gates.js';
import { extractJsonString, GeminiWithWorkersAiFallbackClient } from '../src/ai/llm-client.js';
import {
  formatTasteProfileForPrompt,
  getTasteProfileAxisStats,
  isWritingTasteAxis,
  loadEditorialTasteProfile,
  saveEditorialTasteProfile,
  selectChoicesForPrompt,
} from '../src/ai/taste-profile.js';
import type { RawCollectedItem } from '../src/collectors/types.js';
import {
  buildLiteRerankPrompt,
  rerankCandidatesWithGeminiLite,
  runStage2Prefilter,
} from '../src/filter/prefilter.js';
import { CURATED_LISTED_STOCK_SEEDS } from '../src/master/contextual-seeds.js';
import { CompanyResolver } from '../src/master/resolver.js';
import { readBriefingEditLogsFromLocalSqlite, readOperatorTasteFeedbackFromLocalSqlite } from '../src/storage/local-d1.js';
import { runFourStagePipeline } from '../src/run-pipeline.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_MIGRATIONS_DIR = path.resolve(__dirname, '../../../apps/web/migrations');

let rsiTemplateDir = '';
let rsiTemplateDbPath = '';

beforeAll(() => {
  rsiTemplateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rsi-wiring-d1-template-'));
  rsiTemplateDbPath = path.join(rsiTemplateDir, 'migrated-template.sqlite');
  const db = new DatabaseSync(rsiTemplateDbPath);
  try {
    db.exec('PRAGMA synchronous = OFF;');
    db.exec('PRAGMA journal_mode = MEMORY;');
    db.exec('BEGIN;');
    for (const file of fs.readdirSync(WEB_MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()) {
      db.exec(fs.readFileSync(path.join(WEB_MIGRATIONS_DIR, file), 'utf-8'));
    }
    db.exec('COMMIT;');
  } finally {
    db.close();
  }
});

afterAll(() => {
  if (rsiTemplateDir) {
    fs.rmSync(rsiTemplateDir, { recursive: true, force: true });
  }
});

const sampleItem: RawCollectedItem = {
  id: 'raw-rsi-1',
  urlHash: 'rsiwiring0000001',
  sourceType: 'us_rss',
  sourceName: 'CNBC',
  url: 'https://www.cnbc.com/2026/12/10/mlcc-margin-pressure-apple.html',
  title: 'Apple component margin pressure intensifies amid AI server MLCC shortage',
  snippet: 'AI server MLCC supply bottleneck gives Samsung Electro-Mechanics pricing power.',
  publishedAt: '2026-12-10T01:00:00Z',
};

const sampleOutput: AiBriefingOutput = {
  title: '삼성전기, 애플 MLCC 단가 인하 요구 거절',
  sectorCode: 'materials_industrial',
  signalType: 'bottleneck',
  marketScope: 'KR',
  sourceFactSummary: '삼성전기가 애플의 MLCC 단가 인하 요청을 받아들이지 않았다.',
  surfaceNews: '애플이 연례 부품 단가 인하 협상을 시작했다.',
  hiddenMechanism: 'AI 서버용 고용량 MLCC 수요가 늘며 공장 가동률이 99%에 가까워졌다.',
  secondOrderImpact: '삼성전기와 무라타 제작소 같은 상위 부품사의 단가 협상력이 커졌다.',
  counterScenario: 'AI 서버 출하가 지연되면 MLCC 수급 여유가 다시 생길 수 있다.',
  nonObviousScore: 5,
  nonObviousReason: '스마트폰 부품 단가 협상 이면의 AI 서버용 MLCC 병목 구조.',
  issueNode: {
    title: 'AI 서버용 MLCC 공급 부족',
    summary: '고용량 MLCC 생산 라인이 AI 서버 물량에 묶이며 단가 방어력이 커졌다.',
  },
  companies: [
    {
      entityType: 'listed_stock',
      market: 'KR',
      ticker: '005930',
      nameKo: '삼성전자',
      nameEn: 'Samsung Electronics',
      impactDirection: 'benefit',
      rationale: '서버용 부품 수요 확대 수혜.',
    },
  ],
};

describe('Pipeline RSI wiring upgrades (taste axis filter, Stage 2 reranker taste, AGENTS style gate, local D1 edit logs)', () => {
  it('prioritizes writing-axis choices in writing_first and excludes all ui_copy/ui_layout in writing_only', () => {
    const profile = loadEditorialTasteProfile();
    expect(profile).not.toBeNull();

    const stats = getTasteProfileAxisStats(profile!);
    expect(stats.writingRules).toBeGreaterThan(10);
    expect(stats.nonWritingRules).toBeGreaterThan(0);
    expect(stats.writingChoices).toBeGreaterThan(0);
    expect(stats.nonWritingChoices).toBeGreaterThan(0);
    expect(isWritingTasteAxis('title')).toBe(true);
    expect(isWritingTasteAxis('ui_copy')).toBe(false);
    expect(isWritingTasteAxis('ui_layout')).toBe(false);

    // Default writing_first gives writing choices majority share (5/6 instead of crowded 2/6)
    const defaultSelected = selectChoicesForPrompt(profile!.choiceLog, 6, 'writing_first');
    const writingInDefault = defaultSelected.filter((c) => isWritingTasteAxis(c.axis)).length;
    expect(writingInDefault).toBeGreaterThanOrEqual(4);

    // Strict writing_only has ZERO ui_copy / ui_layout rules, hypotheses, or choices
    const strictSelected = selectChoicesForPrompt(profile!.choiceLog, 6, 'writing_only');
    expect(strictSelected.length).toBeGreaterThan(0);
    expect(strictSelected.every((c) => isWritingTasteAxis(c.axis))).toBe(true);

    const strictPrompt = formatTasteProfileForPrompt(profile!, { axisScope: 'writing_only' });
    expect(strictPrompt).not.toMatch(/-\s*\((?:ui_copy|ui_layout)\)/);
    expect(strictPrompt).not.toMatch(/-\s*\[(?:ui_copy|ui_layout)\]/);
  });

  it('wires operator tasteFeedback & writing-only tasteProfile into Stage 2 Lite reranker and strips Gemini thinking parts', async () => {
    const profile = loadEditorialTasteProfile()!;
    const pre = runStage2Prefilter([
      sampleItem,
      {
        ...sampleItem,
        id: 'raw-rsi-2',
        urlHash: 'rsiwiring0000002',
        url: 'https://www.cnbc.com/2026/12/10/tariff-ess-battery.html',
        title: 'US tariff hike on Chinese ESS batteries boosts non-China suppliers',
        snippet: 'Export control and subsidy exclusion accelerate supply chain decoupling.',
      },
    ]);

    const promptText = buildLiteRerankPrompt(pre.passed, 10, {
      tasteProfile: profile,
      tasteFeedback: {
        recentPublished: [{ title: '삼성전기, 애플 MLCC 단가 인하 요구 거절', sectorCode: 'materials_industrial' }],
        recentArchived: [{ title: '엔비디아 호재 HBM 정리', editorNote: '뻔한 1차 테마라 폐기' }],
      },
    });
    expect(promptText).toContain('삼성전기, 애플 MLCC 단가 인하 요구 거절');
    expect(promptText).toContain('뻔한 1차 테마라 폐기');
    expect(promptText).toContain('운영자 글쓰기 취향 요약');
    expect(promptText).not.toMatch(/-\s*\[(?:ui_copy|ui_layout)\]/);

    let capturedBody = '';
    const reranked = await rerankCandidatesWithGeminiLite(pre.passed, {
      geminiApiKey: 'test-key',
      tasteProfile: profile,
      tasteFeedback: {
        recentPublished: [{ title: '엔화 820원, 여행주 웃는데 현대차는 부담?' }],
      },
      fetchFn: async (_url, init) => {
        capturedBody = String(init?.body ?? '');
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    { thought: true, text: 'thinking about {not valid json' },
                    { text: '{"selectedIndices":[0]}' },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        );
      },
    });

    expect(reranked.usedLiteAi).toBe(true);
    expect(reranked.kept).toHaveLength(1);
    expect(capturedBody).toContain('엔화 820원, 여행주 웃는데 현대차는 부담?');
  });

  it('audits AGENTS.md style rules across titles AND research-pack prose and supports strict editorial gate rejection', () => {
    const cleanAudit = auditEditorialStyle({
      title: sampleOutput.title,
      issueTitle: sampleOutput.issueNode.title,
      issueSummary: sampleOutput.issueNode.summary,
      sourceFactSummary: sampleOutput.sourceFactSummary,
      surfaceNews: sampleOutput.surfaceNews,
      hiddenMechanism: sampleOutput.hiddenMechanism,
      secondOrderImpact: sampleOutput.secondOrderImpact,
      counterScenario: sampleOutput.counterScenario,
      tableHeaders: ['구분', '역할', '영향', '근거'],
    });
    expect(cleanAudit.passed).toBe(true);
    expect(cleanAudit.violations).toEqual([]);

    const dirtyAudit = auditEditorialStyle({
      title: '엔화 하락, 지금 자동차 업계에서 벌어지는 일',
      issueTitle: "환율 — 수출 '갑을 관계'",
      sourceFactSummary: '2018년과 진짜 다른 점을 짚어본다.',
      surfaceNews: '여행주와 완성차의 희비가 엇갈린다.',
      hiddenMechanism: '그런데 이번엔 계산이 달라졌다. 가동률이 99% 수준으로 사실상 풀가동 상태다.',
      secondOrderImpact: '설비투자가 **7,400억 달러**로 협상력 제고를 촉발했다.',
      counterScenario: '결국 다음 분기 숫자를 지켜보려고 한다.',
      tableHeaders: ['구분', '지금 분위기'],
    });
    expect(dirtyAudit.passed).toBe(false);
    expect(dirtyAudit.highSeverityCount).toBeGreaterThanOrEqual(5);
    const ruleIds = new Set(dirtyAudit.violations.map((v) => v.ruleId));
    expect(ruleIds.has('comma_newsletter_formula')).toBe(true);
    expect(ruleIds.has('decorative_punctuation')).toBe(true);
    expect(ruleIds.has('preview_or_translation_slop')).toBe(true);
    expect(ruleIds.has('grandiose_column_cliche')).toBe(true);
    expect(ruleIds.has('abstract_twist_transition')).toBe(true);
    expect(ruleIds.has('redundant_stat_padding_or_cushion')).toBe(true);
    expect(ruleIds.has('raw_markdown_leak')).toBe(true);
    expect(ruleIds.has('report_jargon_or_forced_slang')).toBe(true);
    expect(ruleIds.has('diary_soliloquy_or_summary_connector')).toBe(true);
    expect(ruleIds.has('colloquial_table_header')).toBe(true);

    // verifySecondOrderCandidate sanitizes issueNode.title, passes in default warn mode, and blocks in strictEditorialGate mode
    const resolver = CompanyResolver.createDefault();
    const poisonedOutput: AiBriefingOutput = {
      ...sampleOutput,
      issueNode: {
        title: 'AI 서버용 MLCC — 공급·단가 병목',
        summary: '기존 공식이 깨졌다.',
      },
      secondOrderImpact: '결국 **99% 가동률**을 지켜보려고 한다.',
    };

    const warnRes = verifySecondOrderCandidate(sampleItem, poisonedOutput, resolver);
    expect(warnRes.passed).toBe(true);
    if (warnRes.passed) {
      expect(warnRes.draft.issueNode.title).toBe('AI 서버용 MLCC 공급 단가 병목');
      expect(warnRes.styleAudit.passed).toBe(false);
      expect(warnRes.warnings.some((w) => w.includes('AGENTS 문체 점검'))).toBe(true);
    }

    const strictRes = verifySecondOrderCandidate(sampleItem, poisonedOutput, resolver, {
      strictEditorialGate: true,
    });
    expect(strictRes.passed).toBe(false);
    if (!strictRes.passed) {
      expect(strictRes.gate).toBe('editorial_style');
      expect(strictRes.styleAudit?.highSeverityCount).toBeGreaterThan(0);
    }
  });

  it('strips Gemini 2.5 thinking parts in GeminiWithWorkersAiFallbackClient and reads local SQLite briefing_edit_logs cleanly', async () => {
    const client = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'test-key',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    { thought: true, text: 'internal chain of thought {broken' },
                    { text: JSON.stringify(sampleOutput) },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        ),
    });

    const reasoning = await client.analyzeSecondOrder(sampleItem, 'supply_bottleneck', 'MLCC text');
    expect(reasoning.provider).toBe('gemini');
    expect(reasoning.output.title).toBe(sampleOutput.title);

    // Local SQLite briefing_edit_logs reader & Engine B taste feedback isolation
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pipe-editlogs-'));
    try {
      const dbPath = path.join(tmpDir, 'd1.sqlite');
      fs.copyFileSync(rsiTemplateDbPath, dbPath);
      const db = new DatabaseSync(dbPath);
      try {
        db.exec('PRAGMA synchronous = OFF;');
        db.exec('BEGIN;');
        db.prepare(
          `INSERT INTO briefings (id, slug, status, title, sector_code, editorial_track, signal_type, market_scope, region_scope, source_name, source_url, source_published_at, source_fact_summary, surface_news, hidden_mechanism, second_order_impact, counter_scenario, non_obvious_score)
           VALUES ('brf-1', 'mlcc-apple', 'published', '삼성전기, 애플 MLCC 단가 인하 요구 거절', 'materials_industrial', 'industry', 'bottleneck', 'KR', 'KR', 'CNBC', 'https://example.com/1', '2026-12-10T00:00:00Z', '', '', '', '', '', 5)`,
        ).run();
        db.prepare(
          `INSERT INTO briefings (id, slug, status, title, sector_code, editorial_track, signal_type, market_scope, region_scope, source_name, source_url, source_published_at, source_fact_summary, surface_news, hidden_mechanism, second_order_impact, counter_scenario, non_obvious_score)
           VALUES ('brf-engine-a-1', 'engine-a-faq-tax', 'published', '2026 해외주식 양도세 계산 FAQ', 'other', 'tools_faq', 'regulation_policy', 'KR', 'KR', 'NTS', 'https://www.nts.go.kr/', '2026-12-25T00:00:00Z', '', '', '', '', '', 4)`,
        ).run();
        db.prepare(
          `INSERT INTO briefings (id, slug, status, title, sector_code, editorial_track, signal_type, market_scope, region_scope, source_name, source_url, source_published_at, source_fact_summary, surface_news, hidden_mechanism, second_order_impact, counter_scenario, non_obvious_score, editor_note)
           VALUES ('brf-engine-a-arch', 'engine-a-faq-arch', 'archived', '폐기된 계산기 FAQ', 'other', 'tools_faq', 'regulation_policy', 'KR', 'KR', 'NTS', 'https://www.nts.go.kr/', '2026-12-25T00:00:00Z', '', '', '', '', '', 4, '계산기 폐기')`,
        ).run();
        db.prepare(
          `INSERT INTO briefing_edit_logs (id, briefing_id, slug, changed_fields_json, diffs_json, edit_reason, learn_style, created_at)
           VALUES ('ed-learn', 'brf-1', 'mlcc-apple', '["title"]', ?, '제목 꼬리 제거', 1, '2026-12-10T02:00:00Z')`,
        ).run(
          JSON.stringify([
            {
              field: 'title',
              label: '제목',
              before: '삼성전기가 애플 MLCC 단가 인하 요구를 거절한 이유',
              after: '삼성전기, 애플 MLCC 단가 인하 요구 거절',
            },
          ]),
        );
        db.prepare(
          `INSERT INTO briefing_edit_logs (id, briefing_id, slug, changed_fields_json, diffs_json, edit_reason, learn_style, created_at)
           VALUES ('ed-skip', 'brf-1', 'mlcc-apple', '["title"]', ?, '오타 수정', 0, '2026-12-10T03:00:00Z')`,
        ).run(
          JSON.stringify([
            { field: 'title', label: '제목', before: '오타 전', after: '오타 후' },
          ]),
        );
        db.exec('COMMIT;');

        const learnOnly = readBriefingEditLogsFromLocalSqlite(db, { onlyLearnStyle: true });
        expect(learnOnly).toHaveLength(1);
        expect(learnOnly[0]?.id).toBe('ed-learn');
        expect(learnOnly[0]?.editReason).toBe('제목 꼬리 제거');

        const allLogs = readBriefingEditLogsFromLocalSqlite(db, { onlyLearnStyle: false });
        expect(allLogs).toHaveLength(2);

        const feedback = readOperatorTasteFeedbackFromLocalSqlite(db);
        expect(feedback.recentEditDiffs?.[0]?.id).toBe('ed-learn');
        expect(feedback.recentPublished?.map((p) => p.title)).toEqual([
          '삼성전기, 애플 MLCC 단가 인하 요구 거절',
        ]);
        expect(feedback.recentArchived).toEqual([]);
      } finally {
        db.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('preserves ADR exchange colons, catches diverse Korean reason tails & mid-paragraph slop, defaults Stage 3 LLM to writing_only, and honors PIPELINE_STRICT_EDITORIAL_GATE env', async () => {
    expect(isWritingTasteAxis('ui_nav')).toBe(false);
    expect(isWritingTasteAxis('UI_COLOR')).toBe(false);

    // Stage 3 LLM client defaults to writing_only -> zero ui_copy/ui_layout entries in system prompt
    let capturedSystem = '';
    const client = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'test-key',
      tasteProfile: loadEditorialTasteProfile(),
      fetchFn: async (_url, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          system_instruction?: { parts?: Array<{ text?: string }> };
        };
        capturedSystem = body.system_instruction?.parts?.[0]?.text ?? '';
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(sampleOutput) }] } }],
          }),
          { status: 200 },
        );
      },
    });
    await client.analyzeSecondOrder(sampleItem, 'supply_bottleneck', 'MLCC text');
    expect(capturedSystem).not.toMatch(/-\s*\(ui_[a-z0-9_-]+\)/i);
    expect(capturedSystem).not.toMatch(/-\s*\[ui_[a-z0-9_-]+\]/i);

    // ADR & curated exchange:ticker colons preserved while colon splits are flagged (shared helpers match auditEditorialStyle)
    expect(hasForbiddenColon('토요타(NYSE:TM)와 TSMC(NYSE:TSM) 북미 투자 확대')).toBe(false);
    expect(hasForbiddenColon('KRX:005930과 NASDAQ:ASML 장비 수급')).toBe(false);
    expect(hasForbiddenColon('TSE:6981과 4.5:5.5 비중 비교')).toBe(false);
    expect(hasForbiddenColon('사우디 아람코(TADAWUL:2222) 증산과 LSE:AZN 공장 투자')).toBe(false);
    expect(hasForbiddenColon('KOSDAQ:247540, SSE:600519, XETR:SAP, NYSE:BRK.B.')).toBe(false);
    expect(hasDecorativePunctuation('토요타(NYSE:TM)와 NASDAQ:ASML 장비 수급')).toBe(false);
    for (const seed of CURATED_LISTED_STOCK_SEEDS) {
      if (seed.tvSymbol) {
        expect(hasForbiddenColon(`${seed.nameKo}(${seed.tvSymbol}) 투자 확대`)).toBe(false);
      }
      for (const aliasTicker of seed.aliasTickers ?? []) {
        if (aliasTicker.includes(':')) {
          expect(hasForbiddenColon(`${seed.nameKo}(${aliasTicker}) 투자 확대`)).toBe(false);
        }
      }
    }
    expect(hasForbiddenColon('토요타(NYSE:TM): 북미 투자 확대')).toBe(true);
    expect(hasForbiddenColon('2026:전망 요약')).toBe(true);
    expect(hasForbiddenColon('NASDAQ:Why AI stocks rose')).toBe(true);
    expect(hasForbiddenColon('NYSE:Apple beats estimates')).toBe(true);
    expect(hasDecorativePunctuation('토요타(NYSE:TM): 북미 투자 확대')).toBe(true);
    expect(hasDecorativePunctuation("삼성전기 — 애플 'MLCC' 협상")).toBe(true);
    // Digit-ended English possessives (S&P 500's, 2026's) are NOT misclassified or corrupted
    expect(hasDecorativePunctuation("S&P 500's rally and TSMC's capex")).toBe(false);
    expect(hasDecorativePunctuation("2026's capex vs 2027's margin")).toBe(false);
    expect(sanitizeEditorialTitle("S&P 500's rally and TSMC's capex").cleaned).toBe(false);
    expect(sanitizeEditorialTitle("S&P 500's 'AI' rally").text).toBe("S&P 500's AI rally");

    const adrClean = auditEditorialStyle({
      title: '토요타(NYSE:TM)와 TSMC(NYSE:TSM) 북미 투자 확대',
      issueTitle: 'KRX:005930과 NASDAQ:ASML 장비 수급',
    });
    expect(adrClean.violations).toEqual([]);

    const diverseSlop = auditEditorialStyle({
      title: '삼성전기가 애플 MLCC 가격을 안 깎아준 이유',
      sourceFactSummary: '먼저 수요를 짚어본다. 다음으로 재고를 본다.',
      hiddenMechanism: '실적 확인이 먼저다. 그다음 밸류에이션을 본다.',
      counterScenario: '다음 분기를 지켜보려고 한다. 마진이 관건이다.',
    });
    const rules = new Set(diverseSlop.violations.map((v) => v.ruleId));
    expect(rules.has('title_nominal_or_reason_tail')).toBe(true);
    expect(rules.has('preview_or_translation_slop')).toBe(true);
    expect(rules.has('diary_soliloquy_or_summary_connector')).toBe(true);

    // Title violations not covered by enforceEditorialTitleStyle still emit warnings
    const resolver = CompanyResolver.createDefault();
    const warnTitleOutcome = verifySecondOrderCandidate(
      sampleItem,
      {
        ...sampleOutput,
        title: '엔화 820원 하락, 지금 자동차 업계에서 벌어지는 일',
      },
      resolver,
    );
    expect(warnTitleOutcome.passed).toBe(true);
    if (warnTitleOutcome.passed) {
      expect(
        warnTitleOutcome.warnings.some((w) => w.includes('AGENTS 문체 점검(title)')),
      ).toBe(true);
    }

    // PIPELINE_STRICT_EDITORIAL_GATE=true enables editorial_style rejection in runFourStagePipeline
    const strictRun = await runFourStagePipeline({
      env: { PIPELINE_STRICT_EDITORIAL_GATE: 'true' },
      precollectedItems: [sampleItem],
      skipTransientFetch: true,
      useLiteReranker: false,
      reasoningEngine: {
        async analyzeSecondOrder() {
          return {
            output: {
              ...sampleOutput,
              secondOrderImpact: '기존 공식이 깨졌다. 결국 **99%**를 지켜보려고 한다.',
            },
            provider: 'mock',
            fallbackUsed: false,
          };
        },
      },
    });
    expect(strictRun.verifiedDrafts).toHaveLength(0);
    expect(strictRun.rejectedCandidates[0]?.gate).toBe('editorial_style');
  });

  it('closes Cycle 2 blind spots: real-world prefilter boundaries & noise traps, conjugated Korean slop, numeric sign-flip, table substring hijack, and European/SEMCO resolution', () => {
    // 1. Prefilter: real disclosures & flagship articles pass with accurate triggerPattern; clickbait traps fail even with buzzwords
    const prefilterCases: RawCollectedItem[] = [
      {
        ...sampleItem,
        id: 'c2-opendart-halt',
        urlHash: 'c2h0000001',
        sourceType: 'opendart',
        title: '[공시] 삼성전기(009150) — 생산중단(필리핀 적층세라믹콘덴서 공장)',
        snippet: '상장사 삼성전기(KRX:009150) 공식 공시: 생산중단(필리핀 적층세라믹콘덴서 공장).',
      },
      {
        ...sampleItem,
        id: 'c2-mlcc-pricing',
        urlHash: 'c2h0000002',
        sourceType: 'kr_rss',
        title: '삼성전기, 애플 MLCC 납품가 인하 요구 거절',
        snippet: 'AI 서버 수요로 공장 풀가동 상태이며 부품사 가격 협상력이 커졌다.',
      },
      {
        ...sampleItem,
        id: 'c2-fx-margin',
        urlHash: 'c2h0000003',
        sourceType: 'kr_rss',
        title: '일본 금리 인상에도 원엔 환율 820원대, 수출 완성차 채산성 부담',
        snippet: '북미 시장에서 일본차와 경쟁하는 국내 완성차 가격 경쟁력 약화 우려.',
      },
      {
        ...sampleItem,
        id: 'c2-bigtech-spending',
        urlHash: 'c2h0000004',
        sourceType: 'us_rss',
        title: 'Big Tech AI infrastructure spending hits $740 billion as free cash flow turns negative',
        snippet: 'Cloud hyperscalers ramp up capital spending and issue corporate bonds for GPU clusters.',
      },
      {
        ...sampleItem,
        id: 'c2-sec-8k-tsmc',
        urlHash: 'c2h0000005',
        sourceType: 'sec_edgar',
        title: '8-K - Taiwan Semiconductor Manufacturing Co Ltd (0001046179)',
        snippet: 'Filed: 2026-12-10 Item 1.01: Entry into a Material Definitive Agreement',
      },
      {
        ...sampleItem,
        id: 'c2-noise-cramer',
        urlHash: 'c2h0000006',
        sourceType: 'us_rss',
        title: 'Jim Cramer names 3 semiconductor stocks to buy amid HBM shortage and data center power crunch',
        snippet: 'Top chip picks from Mad Money lightning round.',
      },
      {
        ...sampleItem,
        id: 'c2-noise-etf',
        urlHash: 'c2h0000007',
        sourceType: 'kr_rss',
        title: '커버드콜 ETF 고를 때 꼭 봐야 할 AI 전력망 변압기 공급 부족 수혜주',
        snippet: '월배당 ETF 추천과 분배금 비교 안내.',
      },
      {
        ...sampleItem,
        id: 'c2-noise-feature',
        urlHash: 'c2h0000008',
        sourceType: 'kr_rss',
        title: '[특징주] 삼성전자·SK하이닉스, HBM 공급 부족과 병목 소식에 장중 급등',
        snippet: '반도체 수급 타이트 기대감에 강세.',
      },
      {
        ...sampleItem,
        id: 'c2-noise-close',
        urlHash: 'c2h0000009',
        sourceType: 'kr_rss',
        title: '[마감시황] 코스피, 미국 관세 우려에도 반도체 강세에 반등',
        snippet: '외국인 순매수 유입으로 지수 상승.',
      },
      {
        ...sampleItem,
        id: 'c2-noise-spac',
        urlHash: 'c2h0000010',
        sourceType: 'sec_edgar',
        title: '8-K - Apex Acquisition Corp (0001999999)',
        snippet: 'Filed: 2026-12-10 Item 1.01: Entry into a Material Definitive Agreement',
      },
    ];
    const pfRes = runStage2Prefilter(prefilterCases, { maxCandidates: 20 });
    const pfById = new Map(pfRes.passed.map((p) => [p.item.id, p]));
    expect(pfById.get('c2-opendart-halt')?.triggerPattern).toBe('supply_bottleneck');
    expect(pfById.get('c2-mlcc-pricing')?.triggerPattern).toBe('cost_pressure');
    expect(pfById.get('c2-fx-margin')?.triggerPattern).toBe('cost_pressure');
    expect(pfById.get('c2-bigtech-spending')?.triggerPattern).toBe('capex_order');
    expect(pfById.get('c2-sec-8k-tsmc')?.triggerPattern).toBe('capex_order');
    expect(pfById.has('c2-noise-cramer')).toBe(false);
    expect(pfById.has('c2-noise-etf')).toBe(false);
    expect(pfById.has('c2-noise-feature')).toBe(false);
    expect(pfById.has('c2-noise-close')).toBe(false);
    expect(pfById.has('c2-noise-spac')).toBe(false);

    // 2. Editorial style guard: catches Korean conjugations, 부각/심화, 받침 newsletter comma, diary variants, 1st-person opener, market metaphor, issueTitle tail; 0 FP on travel/ADR
    const dirtyBoundary = auditEditorialStyle({
      title: '변압기 납기 3년, 지금 시장이 주목받는 이유',
      issueTitle: 'AI 서버용 MLCC 수급 현황',
      surfaceNews: '기사를 보고 처음엔 좀 의아했다. 2018년 기억이 먼저 떠오른다.',
      hiddenMechanism: '반도체 수출을 타고 수익을 뽑아낸다. 창고에 재고가 차올랐다.',
      secondOrderImpact: '공급 부족 우려가 부각됐다. 전력망 병목 심화가 이어진다.',
      counterScenario: '다음 분기 수주 잔고를 챙겨볼 생각이다. 환율도 지켜보려 한다.',
    });
    const dirtyRules = new Set(dirtyBoundary.violations.map((v) => v.ruleId));
    expect(dirtyRules.has('comma_newsletter_formula')).toBe(true);
    expect(dirtyRules.has('title_nominal_or_reason_tail')).toBe(true);
    expect(dirtyRules.has('first_person_memoir_opener')).toBe(true);
    expect(dirtyRules.has('redundant_stat_padding_or_cushion')).toBe(true);
    expect(dirtyRules.has('report_jargon_or_forced_slang')).toBe(true);
    expect(dirtyRules.has('diary_soliloquy_or_summary_connector')).toBe(true);

    const cleanBoundary = auditEditorialStyle({
      title: '삼성전기(KRX:009150) MLCC 단가 방어, 2018년과 비교',
      issueTitle: 'AI 서버용 MLCC 단가 협상력',
      surfaceNews: '일본 여행객이 비행기를 타고 몰리며 항공편이 늘었다.',
      secondOrderImpact: '노보 노디스크(OMX:NOVO-B)와 무라타 제작소(TSE:6981) 실적을 비교했다.',
      counterScenario: '앞으로 챙겨볼 건 분기 영업이익률과 재고 숫자다.',
    });
    expect(cleanBoundary.violations).toEqual([]);

    // 3. Gate 3 numeric sign-flip guard & range preservation
    const numWarnings: string[] = [];
    const verifiedNums = verifyExtractedNumbersAgainstSource(
      [
        { label: '양수->음수 반전', value: '-18', unit: '%', context: '반전', verbatimQuote: 'DRAM rose 18% in Q4' },
        { label: '음수->양수 누락', value: '12.5', unit: 'B', context: '누락', verbatimQuote: 'FCF fell to -$12.5 billion' },
        { label: '정상 음수 통화', value: '-12.5', unit: 'B', context: '정상', verbatimQuote: 'FCF fell to -$12.5 billion' },
        { label: '구간 범위 정상', value: '2026', unit: '년', context: '구간', verbatimQuote: '2018-2026 capex cycle' },
        { label: '코드명 정상', value: '19', unit: '', context: '코드', verbatimQuote: 'post COVID-19 recovery' },
      ],
      'DRAM rose 18% in Q4 while FCF fell to -$12.5 billion across the 2018-2026 capex cycle after post COVID-19 recovery.',
      numWarnings,
    );
    expect(verifiedNums.map((n) => n.value)).toEqual(['-12.5', '2026', '19']);
    expect(numWarnings).toHaveLength(2);

    // 4. Gate 3 comparison-table substring hijack guard & Company Master ADR/SEMCO resolution
    const resolver = CompanyResolver.createDefault();
    expect(resolver.resolveListedStock({ market: 'KR', ticker: '009150' })?.tvSymbol).toBe('KRX:009150');
    expect(resolver.resolveListedStock({ market: 'GLOBAL', ticker: 'ASML.AS' })?.tvSymbol).toBe('NASDAQ:ASML');
    expect(resolver.resolveListedStock({ market: 'GLOBAL', ticker: 'SAP.DE' })?.tvSymbol).toBe('NYSE:SAP');
    expect(resolver.resolveListedStock({ market: 'GLOBAL', ticker: 'NOVO-B.CO' })?.tvSymbol).toBe('NYSE:NVO');

    const hijackRes = verifySecondOrderCandidate(
      sampleItem,
      {
        ...sampleOutput,
        companies: [
          { entityType: 'listed_stock', market: 'KR', ticker: '005930', nameKo: '삼성전자', nameEn: 'Samsung Electronics', impactDirection: 'benefit', rationale: '서버 메모리.' },
          { entityType: 'listed_stock', market: 'US', ticker: 'MSFT', nameKo: '마이크로소프트', nameEn: 'Microsoft', impactDirection: 'watch', rationale: '클라우드 투자.' },
        ],
        comparisonTableDraft: {
          headers: ['기업명', '역할', '영향', '근거'],
          rows: [
            { companyName: '삼성전자', ticker: 'KRX:005930', role: '메모리', impactDirection: 'benefit', evidence: '원문' },
            { companyName: '삼성물산', ticker: '028260', role: '미검증', impactDirection: 'benefit', evidence: '삼성 하이잭' },
            { companyName: 'TMS Holdings', ticker: 'FAKE1', role: '미검증', impactDirection: 'benefit', evidence: 'MS 하이잭' },
            { companyName: '삼성물산', ticker: null, role: '미검증', impactDirection: 'benefit', evidence: '무티커 하이잭' },
          ],
        },
      },
      resolver,
    );
    expect(hijackRes.passed).toBe(true);
    if (hijackRes.passed) {
      expect(hijackRes.draft.researchPack?.comparisonTableDraft?.rows).toHaveLength(1);
      expect(hijackRes.draft.researchPack?.comparisonTableDraft?.rows[0]?.companyName).toBe('삼성전자');
    }
  });

  it('closes Cycle 2 review edge cases: 10%-15% numeric ranges, leading-dot/trailing-zero decimals, ticker-name/exchange consistency, contextual placeholder tickers, bounded prefilter recaps & title tie-breaks, and title/conjugated AGENTS style rules', () => {
    // 1. Numeric gate: 10%-15% range keeps 15 & blocks -15; .5% matches 0.5; 12.0% matches 12; KRX 005930 does NOT match 5930
    const numWarnings: string[] = [];
    const verifiedNums = verifyExtractedNumbersAgainstSource(
      [
        { label: '구간 상단 정상', value: '15', unit: '%', context: '정상', verbatimQuote: 'margin fell to 10%-15% range' },
        { label: '구간 부호 할루시네이션', value: '-15', unit: '%', context: '할루시네이션', verbatimQuote: 'margin fell to 10%-15% range' },
        { label: '선행 소수점', value: '0.5', unit: '%', context: '금리', verbatimQuote: 'Fed cut rates by .5% today' },
        { label: '음수 선행 소수점', value: '-0.5', unit: '%', context: '마진', verbatimQuote: 'margin dipped -.5% QoQ' },
        { label: '소수 끝자리 정규화', value: '12', unit: '%', context: '총이익률', verbatimQuote: 'gross margin was 12.0% in Q4' },
        { label: '종목코드 앞0 우회 차단', value: '5930', unit: '', context: '우회', verbatimQuote: 'Samsung KRX:005930 posted gains' },
      ],
      'margin fell to 10%-15% range. Fed cut rates by .5% today and margin dipped -.5% QoQ while gross margin was 12.0% in Q4 as Samsung KRX:005930 posted gains.',
      numWarnings,
    );
    expect(verifiedNums.map((n) => n.value)).toEqual(['15', '0.5', '-0.5', '12']);
    expect(numWarnings).toHaveLength(2);

    // 2. Comparison table gate: blocks wrong-name+valid-ticker & wrong-exchange prefix; keeps contextual placeholder ticker (normalized to null) & bilingual parenthetical
    const resolver = CompanyResolver.createDefault();
    const tableRes = verifySecondOrderCandidate(
      sampleItem,
      {
        ...sampleOutput,
        companies: [
          { entityType: 'listed_stock', market: 'KR', ticker: '005930', nameKo: '삼성전자', nameEn: 'Samsung Electronics', impactDirection: 'benefit', rationale: '서버 메모리 단가 상승 수혜.' },
          { entityType: 'contextual_entity', market: 'GLOBAL', ticker: null, nameKo: 'OpenAI', nameEn: 'OpenAI', impactDirection: 'watch', rationale: 'AI 서버 핵심 수요처.' },
        ],
        comparisonTableDraft: {
          headers: ['기업명', '역할', '영향', '근거'],
          rows: [
            { companyName: '삼성물산', ticker: '005930', role: '오매칭', impactDirection: 'benefit', evidence: '이름 불일치' },
            { companyName: '삼성전자', ticker: 'NASDAQ:005930', role: '거래소 오표기', impactDirection: 'benefit', evidence: '거래소 불일치' },
            { companyName: 'OpenAI', ticker: '비상장', role: '수요 유발', impactDirection: 'watch', evidence: '비상장 주체' },
            { companyName: 'OpenAI', ticker: 'N/A', role: '수요 유발', impactDirection: 'watch', evidence: '비상장 주체 2' },
            { companyName: '삼성전자 (Samsung Electronics)', ticker: null, role: '메모리 공급사', impactDirection: 'benefit', evidence: '괄호 영문 병기' },
          ],
        },
      },
      resolver,
    );
    expect(tableRes.passed).toBe(true);
    if (tableRes.passed) {
      const rows = tableRes.draft.researchPack?.comparisonTableDraft?.rows ?? [];
      expect(rows.map((r) => `${r.companyName}|${r.ticker}`)).toEqual([
        'OpenAI|null',
        'OpenAI|null',
        '삼성전자 (Samsung Electronics)|null',
      ]);
    }

    // 3. Prefilter: snippet FX close does not kill flagship headline; cross-clause KOSPI+close & billion...spending fixed; paren 특징주 & multi-word stocks-to-buy blocked; headline breaks pattern ties
    const pfItems: RawCollectedItem[] = [
      {
        ...sampleItem,
        id: 'rev-fx-deep',
        urlHash: 'revh000001',
        sourceType: 'kr_rss',
        title: '원엔 환율 820원 붕괴, 현대차 북미 수출 채산성 부담 커져',
        snippet: '서울 외환시장에서 원엔 환율이 819원 하락 마감하며 국내 완성차 업계 가격 경쟁력 약화 우려가 커졌다.',
      },
      {
        ...sampleItem,
        id: 'rev-kospi-cross-clause',
        urlHash: 'revh000002',
        sourceType: 'kr_rss',
        title: '코스피 대형주 삼성전기, AI 서버용 MLCC 공급 부족에 납품가 20% 인상',
        snippet: '전일 미 국채금리 하락 마감 속에 AI 부품주 매수세가 유입됐다.',
      },
      {
        ...sampleItem,
        id: 'rev-title-tiebreak',
        urlHash: 'revh000003',
        sourceType: 'us_rss',
        title: 'US tariff hike on Chinese solar wafers triggers supply chain decoupling',
        snippet: 'Higher margin pressure also weighs on select importers.',
      },
      {
        ...sampleItem,
        id: 'rev-paren-feature',
        urlHash: 'revh000004',
        sourceType: 'kr_rss',
        title: '(특징주) SK하이닉스, HBM 공급 부족에 5% 급등',
        snippet: '반도체 수급 타이트 기대감.',
      },
      {
        ...sampleItem,
        id: 'rev-3word-stocks',
        urlHash: 'revh000005',
        sourceType: 'us_rss',
        title: '3 undervalued AI chip stocks to buy amid HBM shortage',
        snippet: 'Memory prices surge for top picks.',
      },
      {
        ...sampleItem,
        id: 'rev-amp-stocks',
        urlHash: 'revh000006',
        sourceType: 'us_rss',
        title: '2 AI & semiconductor stocks to buy during the power crunch',
        snippet: 'Transformer shortage boosts margins.',
      },
      {
        ...sampleItem,
        id: 'rev-billion-noise',
        urlHash: 'revh000007',
        sourceType: 'us_rss',
        title: 'Apple market value tops $3,000 billion after new store opening',
        snippet: 'Holiday shoppers cut credit-free vacation spending this winter.',
      },
    ];
    const pfRes = runStage2Prefilter(pfItems, { maxCandidates: 20 });
    const byId = new Map(pfRes.passed.map((p) => [p.item.id, p]));
    expect(byId.get('rev-fx-deep')?.triggerPattern).toBe('cost_pressure');
    expect(byId.has('rev-kospi-cross-clause')).toBe(true);
    expect(byId.get('rev-title-tiebreak')?.triggerPattern).toBe('regulation_shift');
    expect(byId.has('rev-paren-feature')).toBe(false);
    expect(byId.has('rev-3word-stocks')).toBe(false);
    expect(byId.has('rev-amp-stocks')).toBe(false);
    expect(byId.has('rev-billion-noise')).toBe(false);

    // 4. Editorial style: catches title report jargon, 부각돼/심화될/뽑아낼/차오를, 정말 중요한, 공시를 보고 처음에는, newline summary connector
    const reviewAudit = auditEditorialStyle({
      title: '미국 관세 인상이 촉발한 반도체 공급망 병목 심화',
      issueTitle: 'AI 전력난 부각되는 변압기 수급 상황',
      surfaceNews: '공시를 보고 처음에는 좀 의아했다.',
      hiddenMechanism: '지금 정말 중요한 변수는 마진을 뽑아낼 수 있는지다. 재고가 차오를 수 있다.',
      secondOrderImpact: '공급 부족 우려가 부각돼 납기 지연이 심화될 수 있다.',
      counterScenario: '핵심 변수\n결국 수주 잔고가 관건이다.',
    });
    const rFields = new Set(reviewAudit.violations.map((v) => `${v.field}:${v.ruleId}`));
    expect(rFields.has('title:report_jargon_or_forced_slang')).toBe(true);
    expect(rFields.has('issueNode.title:report_jargon_or_forced_slang')).toBe(true);
    expect(rFields.has('surfaceNews:first_person_memoir_opener')).toBe(true);
    expect(rFields.has('hiddenMechanism:preview_or_translation_slop')).toBe(true);
    expect(rFields.has('hiddenMechanism:report_jargon_or_forced_slang')).toBe(true);
    expect(rFields.has('secondOrderImpact:report_jargon_or_forced_slang')).toBe(true);
    expect(rFields.has('counterScenario:diary_soliloquy_or_summary_connector')).toBe(true);
  });

  it('extracts balanced JSON amid trailing braces, guards NaN timeoutMs/prompt bounds, and saves taste-profile atomically (RSI Cycle 51)', async () => {
    // 1. Balanced JSON object extraction ignores trailing `{...}` prose and preserves inner ```chart fences
    const messyLlm = `Here is the analysis:\n{"title":"테스트","body":"intro\\n\`\`\`chart\\ntype: bar\\n\`\`\`\\noutro"}\nNote: {ignore this trailing brace}`;
    const extracted = extractJsonString(messyLlm);
    expect(() => JSON.parse(extracted)).not.toThrow();
    const parsed = JSON.parse(extracted) as { title: string; body: string };
    expect(parsed.title).toBe('테스트');
    expect(parsed.body).toContain('```chart');

    // 2. Non-finite/negative timeoutMs in GeminiWithWorkersAiFallbackClient must NOT throw AbortSignal.timeout(NaN)
    const client = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'test-key',
      timeoutMs: Number.NaN,
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(sampleOutput) }] } }],
          }),
          { status: 200 },
        ),
    });
    const res = await client.analyzeSecondOrder(sampleItem, 'supply_bottleneck', 'sample transient');
    expect(res.provider).toBe('gemini');
    expect(res.output.title).toBe(sampleOutput.title);

    // 3. taste-profile guards NaN/negative bounds and writes atomically without lingering .tmp files
    const profile = loadEditorialTasteProfile()!;
    expect(selectChoicesForPrompt(profile.choiceLog, Number.NaN, 'all')).toEqual([]);
    expect(selectChoicesForPrompt(profile.choiceLog, -5, 'writing_first')).toEqual([]);
    expect(formatTasteProfileForPrompt(profile, { maxChars: 0 })).toBe('');
    expect(formatTasteProfileForPrompt(profile, { maxChoices: Number.NaN, maxHypotheses: Number.NaN }).length).toBeGreaterThan(0);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'taste-atomic-'));
    try {
      const target = path.join(tmpDir, 'taste-profile.json');
      saveEditorialTasteProfile(profile, target);
      const files = fs.readdirSync(tmpDir);
      expect(files).toEqual(['taste-profile.json']);
      const reloaded = JSON.parse(fs.readFileSync(target, 'utf-8')) as { version: number };
      expect(reloaded.version).toBe(profile.version);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // 4. RSI Cycle 56: NYSE_ARCA colon preservation & runFourStagePipeline NaN maxDrafts/maxStage2 guard
    expect(hasForbiddenColon('S&P500 ETF(NYSE_ARCA:SPY) 자금 유입')).toBe(false);
    const nanBoundsRun = await runFourStagePipeline({
      precollectedItems: [sampleItem],
      skipTransientFetch: true,
      useLiteReranker: false,
      maxStage2Candidates: Number.NaN,
      maxDrafts: Number.NaN,
      minNonObviousScore: Number.NaN,
      reasoningEngine: {
        async analyzeSecondOrder() {
          return { output: sampleOutput, provider: 'mock', fallbackUsed: false };
        },
      },
    });
    expect(nanBoundsRun.verifiedDrafts).toHaveLength(1);
  });
});
