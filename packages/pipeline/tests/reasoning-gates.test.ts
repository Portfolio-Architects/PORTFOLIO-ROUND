import { describe, expect, it } from 'vitest';
import type { AiBriefingOutput } from '@second-order/shared';
import type { RawCollectedItem } from '../src/collectors/types.js';
import {
  auditEditorialStyle,
  enforceEditorialTitleStyle,
  sanitizeEditorialTitle,
  verifyExtractedNumbersAgainstSource,
  verifySecondOrderCandidate,
} from '../src/ai/gates.js';
import {
  extractJsonString,
  GeminiWithWorkersAiFallbackClient,
} from '../src/ai/llm-client.js';
import {
  buildReasoningUserPrompt,
  buildSecondOrderSystemPrompt,
  loadEditorialRulesFromAgentsMd,
  MAX_EDITORIAL_RULES_CHARS,
} from '../src/ai/prompts.js';
import {
  formatTasteProfileForPrompt,
  isWritingTasteAxis,
  loadEditorialTasteProfile,
  saveEditorialTasteProfile,
  selectChoicesForPrompt,
} from '../src/ai/taste-profile.js';
import { pushCompaniesToIngestApi } from '../src/master/sync-companies.js';
import { fetchIngestState, pushDraftsToIngestApi } from '../src/storage/save-drafts.js';
import { CompanyResolver } from '../src/master/resolver.js';
import {
  formatPipelineMarkdownSummary,
  runFourStagePipeline,
  runPipelineCli,
} from '../src/run-pipeline.js';

const baseItem: RawCollectedItem = {
  id: 'raw-dell-1',
  urlHash: 'abc123def4567890',
  sourceType: 'us_rss',
  sourceName: 'CNBC',
  url: 'https://www.cnbc.com/2025/11/17/dell-ai-server-margins.html',
  title: 'Morgan Stanley warns Dell AI server margins pressured by rising memory prices',
  snippet: 'Memory price hikes pressure Dell margins while boosting DRAM suppliers.',
  publishedAt: '2026-11-28T00:00:00Z',
};

const baseAiOutput: AiBriefingOutput = {
  title: '델 AI 서버 마진 압박 보도 이면 — 가격 결정권을 쥔 메모리 3사',
  sectorCode: 'semiconductor_ai',
  signalType: 'contrarian',
  marketScope: 'US_KR',
  sourceFactSummary: '모건스탠리가 메모리 가격 상승을 근거로 델의 AI 서버 수익성 둔화를 경고했다.',
  surfaceNews: '델의 AI 서버 마진이 메모리 원가 상승으로 압박받는다는 부정적 리포트 보도.',
  hiddenMechanism: '서버 OEM 마진이 줄어들 만큼 AI 메모리 수요가 공급을 압도해 공급사가 단가 주도권을 확보했다.',
  secondOrderImpact: '삼성전자·SK하이닉스·마이크론 등 메모리 3사의 ASP 상승과 실적 레버리지로 연결된다.',
  counterScenario: 'AI 서버 CapEx 둔화 또는 D램 증설 가속 시 판가 사이클이 조기 꺾일 수 있다.',
  nonObviousScore: 5,
  nonObviousReason: '하류 OEM 악재 리포트에서 상류 메모리 공급사의 가격 결정력을 읽어낸 역발상 2차 해석.',
  issueNode: {
    title: 'AI 서버용 메모리 가격 상승 및 OEM 원가 전가',
    summary: '메모리 공급 부족으로 OEM 마진 압박과 메모리 3사 가격 결정력 강화가 동시에 전개.',
  },
  companies: [
    {
      entityType: 'listed_stock',
      market: 'US',
      ticker: 'DELL',
      nameKo: '델 테크놀로지스',
      nameEn: 'Dell Technologies',
      impactDirection: 'pressure',
      rationale: '메모리 부품 단가 상승으로 AI 서버 마진 압박.',
    },
    {
      entityType: 'listed_stock',
      market: 'KR',
      ticker: '005930',
      nameKo: '삼성전자',
      nameEn: 'Samsung Electronics',
      impactDirection: 'benefit',
      rationale: '서버용 메모리 단가 상승 수혜.',
    },
    {
      entityType: 'contextual_entity',
      market: 'GLOBAL',
      ticker: null,
      nameKo: 'OpenAI',
      nameEn: 'OpenAI',
      impactDirection: 'watch',
      rationale: 'AI 클러스터 증설을 촉발하는 비상장 유발 주체.',
    },
  ],
};

describe('Stage 3 triple verification gates', () => {
  const resolver = CompanyResolver.createDefault();

  it('Gate 1: rejects obvious 1st-order candidates scoring below 4/5', () => {
    const res = verifySecondOrderCandidate(
      baseItem,
      { ...baseAiOutput, nonObviousScore: 3, nonObviousReason: '이미 널리 알려진 1차 테마.' },
      resolver,
    );
    expect(res.passed).toBe(false);
    if (!res.passed) {
      expect(res.gate).toBe('non_obviousness');
    }
  });

  it('Gate 2: strips fabricated tickers and rejects if 0 verified listed_stock remain', () => {
    const allFake = verifySecondOrderCandidate(
      baseItem,
      {
        ...baseAiOutput,
        companies: [
          {
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'FAKEMEM99',
            nameKo: '가짜메모리',
            nameEn: 'Fake Memory',
            impactDirection: 'benefit',
            rationale: '존재하지 않는 티커 테스트.',
          },
          {
            entityType: 'contextual_entity',
            market: 'GLOBAL',
            ticker: null,
            nameKo: 'OpenAI',
            nameEn: 'OpenAI',
            impactDirection: 'watch',
            rationale: '비상장 참고 주체만 남음.',
          },
        ],
      },
      resolver,
    );
    expect(allFake.passed).toBe(false);
    if (!allFake.passed) {
      expect(allFake.gate).toBe('company_master');
      expect(allFake.warnings[0]).toContain('FAKEMEM99');
    }
  });

  it('Gate 2: strips hallucinated ticker while retaining verified stocks & contextual_entity and reconciles marketScope', () => {
    const mixed = verifySecondOrderCandidate(
      baseItem,
      {
        ...baseAiOutput,
        marketScope: 'US_KR', // AI claims US_KR, but only US stock survives -> must reconcile to US!
        companies: [
          {
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'MU',
            nameKo: '마이크론',
            nameEn: 'Micron Technology',
            impactDirection: 'benefit',
            rationale: '메모리 가격 상승의 미국 상장 수혜주.',
          },
          {
            entityType: 'listed_stock',
            market: 'KR',
            ticker: '999999',
            nameKo: '가짜한국종목',
            nameEn: 'Fake KR',
            impactDirection: 'benefit',
            rationale: '할루시네이션 티커.',
          },
          {
            entityType: 'contextual_entity',
            market: 'GLOBAL',
            ticker: null,
            nameKo: 'OpenAI',
            nameEn: 'OpenAI',
            impactDirection: 'watch',
            rationale: '비상장 참고 주체.',
          },
        ],
      },
      resolver,
    );

    expect(mixed.passed).toBe(true);
    if (mixed.passed) {
      expect(mixed.draft.marketScope).toBe('US'); // Reconciled! No fake US_KR!
      expect(mixed.draft.edges).toHaveLength(2);
      expect(mixed.draft.edges.map((e) => e.companyId)).toEqual(['us-mu', 'ctx-openai']);
      expect(mixed.warnings.some((w) => w.includes('999999'))).toBe(true);
    }
  });

  it('Gate 3: rejects candidates with missing or invalid source URL', () => {
    const badSource = verifySecondOrderCandidate(
      { ...baseItem, url: 'not-a-valid-url' },
      baseAiOutput,
      resolver,
    );
    expect(badSource.passed).toBe(false);
    if (!badSource.passed) {
      expect(badSource.gate).toBe('source_provenance');
    }
  });

  it('Programmatic numeric & table hallucination gate strips fabricated figures/companies, isolates public prose, and enforces Gate 2 on macro_shift', () => {
    const transientText =
      'Morgan Stanley warns Dell AI server gross margins dropped 250 bps while DRAM contract prices rose 18% in Q4.';
    const res = verifySecondOrderCandidate(
      baseItem,
      {
        ...baseAiOutput,
        factBullets: ['델 AI 서버 마진 압박 보도', 'D램 계약가 18% 상승'],
        extractedNumbers: [
          {
            label: 'D램 계약가 상승률',
            value: '18',
            unit: '%',
            context: '4분기 D램 계약 가격 상승폭',
            verbatimQuote: 'DRAM contract prices rose 18% in Q4',
          },
          {
            label: '할루시네이션 매출 전망',
            value: '99.4',
            unit: '%',
            context: '원문에 없는 지어낸 수치',
            verbatimQuote: 'revenue surged 99.4% according to unnamed sources',
          },
        ],
        comparisonTableDraft: {
          headers: ['기업명', '역할', '영향 방향', '근거'],
          rows: [
            {
              companyName: '삼성전자',
              ticker: '005930',
              role: '메모리 공급사',
              impactDirection: 'benefit',
              evidence: 'D램 계약가 18% 상승 수혜',
            },
            {
              companyName: '가짜반도체',
              ticker: 'FAKE999',
              role: '가공 기업',
              impactDirection: 'benefit',
              evidence: 'Gate 2 미검증 행',
            },
          ],
        },
        biasQuestions: ['질문 1', '질문 2', '질문 3'],
        checkpointCandidates: ['서버 DDR5 분기 계약가'],
        titleSuggestions: ['델 마진 압박 — 메모리 3사 가격 결정력'],
      },
      resolver,
      { transientText, sourceReadMode: 'full_article' },
    );

    expect(res.passed).toBe(true);
    if (res.passed) {
      // Public prose fields MUST be isolated to ''
      expect(res.draft.sourceFactSummary).toBe('');
      expect(res.draft.surfaceNews).toBe('');
      expect(res.draft.hiddenMechanism).toBe('');
      expect(res.draft.secondOrderImpact).toBe('');
      expect(res.draft.counterScenario).toBe('');

      // Verified numeric kept, hallucinated 99.4% stripped
      expect(res.draft.researchPack?.sourceReadMode).toBe('full_article');
      expect(res.draft.researchPack?.extractedNumbers).toHaveLength(1);
      expect(res.draft.researchPack?.extractedNumbers[0]?.value).toBe('18');
      expect(res.warnings.some((w) => w.includes('99.4'))).toBe(true);

      // Verified company row kept, hallucinated FAKE999 row stripped
      expect(res.draft.researchPack?.comparisonTableDraft?.rows).toHaveLength(1);
      expect(res.draft.researchPack?.comparisonTableDraft?.rows[0]?.ticker).toBe('005930');
      expect(res.warnings.some((w) => w.includes('FAKE999'))).toBe(true);
    }

    // Gate 2 MUST still reject macro_shift AI candidates with 0 verified listed stocks
    const macroNoStocks = verifySecondOrderCandidate(
      baseItem,
      {
        ...baseAiOutput,
        sectorCode: 'macro_shift',
        companies: [
          {
            entityType: 'contextual_entity',
            market: 'GLOBAL',
            ticker: null,
            nameKo: 'OpenAI',
            nameEn: 'OpenAI',
            impactDirection: 'watch',
            rationale: '비상장사만 있는 거시 글감.',
          },
        ],
      },
      resolver,
    );
    expect(macroNoStocks.passed).toBe(false);
    if (!macroNoStocks.passed) {
      expect(macroNoStocks.gate).toBe('company_master');
    }
  });

  it('blocks numeric substring hallucination bypass (15 inside 150%) and normalizes typographic smart quotes/dashes', () => {
    const warnings: string[] = [];
    const verified = verifyExtractedNumbersAgainstSource(
      [
        {
          label: '부분 문자열 우회 시도 (15 vs 150)',
          value: '15',
          unit: '%',
          context: '150%에서 15만 떼어낸 할루시네이션',
          verbatimQuote: 'revenue grew 150% in Q2',
        },
        {
          label: '소수점 부분 우회 시도 (2 vs 2.5)',
          value: '2',
          unit: '%',
          context: '2.5%에서 2만 떼어낸 할루시네이션',
          verbatimQuote: 'margin dipped 2.5%—lower than forecast',
        },
        {
          label: '스마트 따옴표/대시 정상 수치',
          value: '18',
          unit: '%',
          context: '정상 원문 수치',
          verbatimQuote: 'said "DRAM rose 18%" - above estimate',
        },
      ],
      'Dell revenue grew 150% in Q2. Margin dipped 2.5%—lower than forecast. Analysts said “DRAM rose 18%” — above estimate.',
      warnings,
    );
    expect(verified).toHaveLength(1);
    expect(verified[0]?.value).toBe('18');
    expect(warnings).toHaveLength(2);
  });

  it('marks only kept top maxDrafts as drafted in rawItemAudit and records overflow passing items as passed', async () => {
    const makeItem = (idx: number): RawCollectedItem => ({
      ...baseItem,
      id: `raw-cap-${idx}`,
      urlHash: `caphash00000000${idx}`,
      url: `https://www.cnbc.com/2026/11/28/cap-test-${idx}.html`,
      title: `Dell AI server margin squeeze supply bottleneck test ${idx}`,
      snippet: `Memory cost pressure and shortage test ${idx}`,
    });

    const items = [1, 2, 3, 4, 5].map(makeItem);
    const summary = await runFourStagePipeline({
      precollectedItems: items,
      skipTransientFetch: true,
      maxDrafts: 3,
      reasoningEngine: {
        async analyzeSecondOrder(item) {
          const idx = Number(item.id.slice(-1));
          return {
            output: {
              ...baseAiOutput,
              title: `테스트 2차 연쇄 글감 ${idx} — 메모리 공급 병목`,
              nonObviousScore: idx <= 3 ? 5 : 4,
              companies:
                idx <= 3
                  ? [baseAiOutput.companies[0]!]
                  : [
                      {
                        entityType: 'listed_stock',
                        market: 'KR',
                        ticker: '005930',
                        nameKo: '삼성전자',
                        nameEn: 'Samsung Electronics',
                        impactDirection: 'benefit',
                        rationale: '초과 탈락 후보 전용 종목',
                      },
                    ],
            },
            provider: 'mock',
            fallbackUsed: false,
          };
        },
      },
    });

    expect(summary.verifiedDrafts).toHaveLength(3);
    const draftedAudit = summary.rawItemAudit.filter((a) => a.filterStatus === 'drafted');
    const passedOverflow = summary.rawItemAudit.filter((a) => a.filterStatus === 'passed');
    expect(draftedAudit).toHaveLength(3);
    expect(passedOverflow).toHaveLength(2);
    expect(summary.referencedCompanies.some((c) => c.id === 'kr-005930')).toBe(false);
  });
});

describe('Gemini primary + Cloudflare Workers AI fallback client', () => {
  it('automatically falls back to Cloudflare Workers AI when Gemini returns HTTP 429', async () => {
    const calledUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response(JSON.stringify({ error: { message: 'Quota exceeded' } }), { status: 429 });
      }
      if (url.includes('api.cloudflare.com')) {
        return new Response(
          JSON.stringify({
            success: true,
            result: { response: JSON.stringify(baseAiOutput) },
          }),
          { status: 200 },
        );
      }
      return new Response('Not found', { status: 404 });
    };

    const client = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'test-gemini-key',
      cloudflareAccountId: 'acct-123',
      cloudflareWorkersAiToken: 'cf-token-123',
      fetchFn: mockFetch,
    });

    const result = await client.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell margin report');
    expect(result.provider).toBe('workers_ai');
    expect(result.fallbackUsed).toBe(true);
    expect(result.output.nonObviousScore).toBe(5);
    expect(calledUrls).toHaveLength(2);
    expect(calledUrls[0]).toContain('generativelanguage.googleapis.com');
    expect(calledUrls[1]).toContain('api.cloudflare.com');

    // Also fall back to Workers AI on transient Gemini timeout / network TypeError (but NOT on 401 auth error)
    const timeoutFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('generativelanguage.googleapis.com')) {
        const timeoutErr = new Error('The operation timed out');
        timeoutErr.name = 'TimeoutError';
        throw timeoutErr;
      }
      return new Response(JSON.stringify({ result: { response: JSON.stringify(baseAiOutput) } }), {
        status: 200,
      });
    };
    const timeoutClient = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'test-gemini-key',
      cloudflareAccountId: 'acct-123',
      cloudflareWorkersAiToken: 'cf-token-123',
      fetchFn: timeoutFetch,
    });
    const timeoutResult = await timeoutClient.analyzeSecondOrder(
      baseItem,
      'cost_pressure',
      'Dell margin report',
    );
    expect(timeoutResult.provider).toBe('workers_ai');
    expect(timeoutResult.fallbackUsed).toBe(true);

    const authErrorClient = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'bad-key',
      cloudflareAccountId: 'acct-123',
      cloudflareWorkersAiToken: 'cf-token-123',
      fetchFn: async () => new Response('API key invalid', { status: 401 }),
    });
    await expect(
      authErrorClient.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell margin report'),
    ).rejects.toThrow(/Gemini API error \(401\)/);
  });

  it('injects live AGENTS.md rules and operator published/archived taste signals into LLM system prompt', async () => {
    const rules = loadEditorialRulesFromAgentsMd();
    expect(rules).toContain('대화 피드백 기록');
    expect(rules).toContain('장식 기호 금지');
    expect(rules).toContain('원화 규모 앵커');
    expect(rules).toContain('2026-12-05');

    let capturedSystemPrompt = '';
    const mockFetch: typeof fetch = async (_input, init) => {
      const payload = JSON.parse(String(init?.body ?? '{}')) as {
        system_instruction?: { parts?: Array<{ text?: string }> };
      };
      capturedSystemPrompt = payload.system_instruction?.parts?.[0]?.text ?? '';
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(baseAiOutput) }] } }],
        }),
        { status: 200 },
      );
    };

    const client = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'test-key',
      fetchFn: mockFetch,
    });

    await client.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell margin report', {
      recentPublished: [
        { title: '삼성전기가 애플 MLCC 단가 인하 요구를 거절한 이유', sectorCode: 'materials_industrial' },
      ],
      recentArchived: [
        { title: '엔비디아 실적 호재 수혜주 정리', editorNote: '뻔한 1차 테마라 폐기' },
      ],
    });

    expect(capturedSystemPrompt).toContain('AGENTS.md 실시간 연동');
    expect(capturedSystemPrompt).toContain('삼성전기가 애플 MLCC 단가 인하 요구를 거절한 이유');
    expect(capturedSystemPrompt).toContain('엔비디아 실적 호재 수혜주 정리 (폐기 메모: 뻔한 1차 테마라 폐기)');

    const builtDirect = buildSecondOrderSystemPrompt({
      editorialRulesMarkdown: '테스트 규칙',
      tasteFeedback: { recentPublished: [], recentArchived: [] },
    });
    expect(builtDirect).toContain('테스트 규칙');
    expect(builtDirect).not.toContain('운영자가 실제로 채택해 발행한 최근 글 제목');
  });

  it('preserves nested markdown code fences inside JSON strings, sends Gemini key via header, and validates cfModel (RSI Cycle 35)', async () => {
    const payloadWithNestedChart = JSON.stringify({
      ...baseAiOutput,
      secondOrderImpact: '요약\n```chart\ntype: bar\nA: 10\n```\n끝',
    });

    // Raw JSON with embedded ```chart fence must NOT match the inner chart fence
    expect(JSON.parse(extractJsonString(payloadWithNestedChart))).toMatchObject({
      nonObviousScore: 5,
    });
    // Outer ```json ... ``` wrapper around JSON with embedded ```chart fence must strip only outer fence
    const wrapped = `\`\`\`json\n${payloadWithNestedChart}\n\`\`\``;
    expect(JSON.parse(extractJsonString(wrapped))).toMatchObject({
      nonObviousScore: 5,
    });

    // Gemini request must pass API key via x-goog-api-key header, never ?key= query string
    let capturedUrl = '';
    let capturedApiKeyHeader: string | null = null;
    const client = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'secret-gemini-key-xyz',
      fetchFn: async (input, init) => {
        capturedUrl = String(input);
        capturedApiKeyHeader = new Headers(init?.headers).get('x-goog-api-key');
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: wrapped }] } }],
          }),
          { status: 200 },
        );
      },
    });
    const res = await client.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell report');
    expect(res.provider).toBe('gemini');
    expect(capturedUrl).not.toContain('secret-gemini-key-xyz');
    expect(capturedUrl).not.toContain('?key=');
    expect(capturedApiKeyHeader).toBe('secret-gemini-key-xyz');

    // Workers AI rejects path-traversal model identifiers
    const badModelClient = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: '',
      cloudflareAccountId: 'acct-1',
      cloudflareWorkersAiToken: 'tok-1',
      cloudflareWorkersAiModel: '../evil?foo=1',
      fetchFn: async () => new Response('{}', { status: 200 }),
    });
    await expect(
      badModelClient.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell report'),
    ).rejects.toThrow(/Invalid Cloudflare Workers AI model/);
  });
});

describe('Editorial title style guard & ingest taste state feedback', () => {
  it('strips AI-slop punctuation (em-dash, single-quoted buzzwords, middle-dots, colon splits) while preserving ratios and English possessives', () => {
    const cleaned = sanitizeEditorialTitle(
      "삼성전기, 애플 단가 거부 — MLCC·기판 '갑을 관계': 4.5:5.5 비율과 Dell's 2018–2026 비교",
    );
    expect(cleaned.cleaned).toBe(true);
    expect(cleaned.text).toBe("삼성전기, 애플 단가 거부 MLCC 기판 갑을 관계 4.5:5.5 비율과 Dell's 2018-2026 비교");
    expect(cleaned.issues).toEqual([
      '긴 대시 제거',
      '작은따옴표 강조 제거',
      '가운뎃점 나열 정리',
      '콜론 분절 제거',
    ]);
  });

  it('deduplicates cleaned title suggestions and warns when all suggestions repeat ~해봤다 endings', () => {
    const warnings: string[] = [];
    const res = enforceEditorialTitleStyle(
      "삼성전기 — 애플 'MLCC' 단가 거절 이유",
      [
        '삼성전기 MLCC 뉴스 보고 찾아봤다',
        '애플 단가 거절 뉴스 보고 정리해봤다',
        '삼성전기 MLCC 뉴스 보고 찾아봤다',
      ],
      warnings,
    );
    expect(res.title).toBe('삼성전기 애플 MLCC 단가 거절 이유');
    expect(res.titleSuggestions).toEqual([
      '삼성전기 MLCC 뉴스 보고 찾아봤다',
      '애플 단가 거절 뉴스 보고 정리해봤다',
    ]);
    expect(warnings.some((w) => w.includes('AI 문체 기호 자동 정리'))).toBe(true);
    expect(warnings.some((w) => w.includes("'~해봤다' 어미로 반복"))).toBe(true);
  });

  it('parses urlHashes, operator taste signals, and recentEditDiffs from /api/ingest/state and injects diffs into system prompt', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          urlHashes: ['hash-a', 'hash-b'],
          count: 2,
          recentPublished: [{ title: '삼성전기가 애플 MLCC 가격을 안 깎아준 이유', sectorCode: 'materials_industrial' }],
          recentArchived: [{ title: '단순 속보 초안', editorNote: '1차 뉴스라 보관' }],
          recentEditDiffs: [
            {
              slug: 'krw-jpy-820-travel-vs-hyundai',
              title: '엔화 820원대, 여행주는 웃는데 현대차는 부담인 이유',
              editReason: '기사 상투어 제거',
              createdAt: '2026-12-03T14:00:00.000Z',
              diffs: [
                {
                  field: 'summary',
                  label: '부제',
                  before: '수출 기업 표정은 다르다.',
                  after: '현대차 같은 수출 기업엔 부담이 커지는 걸까.',
                },
              ],
            },
          ],
        }),
        { status: 200 },
      );

    const state = await fetchIngestState('https://portfolio-trade.pages.dev', 'secret-tok', mockFetch);
    expect(Array.from(state.urlHashes)).toEqual(['hash-a', 'hash-b']);
    expect(state.tasteFeedback.recentPublished).toEqual([
      { title: '삼성전기가 애플 MLCC 가격을 안 깎아준 이유', sectorCode: 'materials_industrial' },
    ]);
    expect(state.tasteFeedback.recentArchived).toEqual([
      { title: '단순 속보 초안', editorNote: '1차 뉴스라 보관' },
    ]);
    expect(state.tasteFeedback.recentEditDiffs).toHaveLength(1);
    expect(state.tasteFeedback.recentEditDiffs?.[0]?.editReason).toBe('기사 상투어 제거');

    const prompt = buildSecondOrderSystemPrompt({ tasteFeedback: state.tasteFeedback });
    expect(prompt).toContain('운영자가 발행 글을 직접 고친 최신 수정 기록');
    expect(prompt).toContain('기사 상투어 제거');
    expect(prompt).toContain('수출 기업 표정은 다르다.');
    expect(prompt).toContain('현대차 같은 수출 기업엔 부담이 커지는 걸까.');
  });

  it('loads repo editorial/taste-profile.json and injects confirmed rules, hypotheses, and A/B choice pairs into the system prompt', () => {
    const profile = loadEditorialTasteProfile();
    expect(profile).not.toBeNull();
    expect(profile!.confirmedRules.length).toBeGreaterThanOrEqual(3);
    expect(profile!.activeHypotheses.length).toBeGreaterThanOrEqual(2);
    expect(profile!.choiceLog.length).toBeGreaterThanOrEqual(3);

    const formatted = formatTasteProfileForPrompt(profile!);
    expect(formatted).toContain('선택 로그에서 승격된 확정 문체 기준');
    expect(formatted).toContain('관찰 중인 취향 가설');
    expect(formatted).toContain('최근 운영자 A/B 선택 대비 기록');
    const latestChoice = profile!.choiceLog.at(-1)!;
    expect(formatted).toContain(latestChoice.chosen);
    // Most recently seen writing hypothesis must be preserved under default writing_first scope,
    // while axisScope='all' preserves the globally latest hypothesis (including non-writing axes).
    const writingHypPool = profile!.activeHypotheses.filter((h) => isWritingTasteAxis(h.axis));
    const expectedWritingPool =
      writingHypPool.length > 0 ? writingHypPool : profile!.activeHypotheses;
    const latestWritingHyp = [...expectedWritingPool].sort(
      (a, b) => b.lastSeen.localeCompare(a.lastSeen) || b.evidenceCount - a.evidenceCount,
    )[0]!;
    const tightHypFormatted = formatTasteProfileForPrompt(profile!, { maxHypotheses: 1 });
    expect(tightHypFormatted).toContain(latestWritingHyp.hypothesis);

    const latestAnyHyp = [...profile!.activeHypotheses].sort(
      (a, b) => b.lastSeen.localeCompare(a.lastSeen) || b.evidenceCount - a.evidenceCount,
    )[0]!;
    const tightAllHypFormatted = formatTasteProfileForPrompt(profile!, {
      maxHypotheses: 1,
      axisScope: 'all',
    });
    expect(tightAllHypFormatted).toContain(latestAnyHyp.hypothesis);
    if (writingHypPool.length > 0 && !isWritingTasteAxis(latestAnyHyp.axis)) {
      expect(tightHypFormatted).not.toContain(latestAnyHyp.hypothesis);
    }

    const capped = formatTasteProfileForPrompt(profile!, { maxChars: 120 });
    expect(capped.length).toBeLessThanOrEqual(120);

    const prompt = buildSecondOrderSystemPrompt();
    expect(prompt).toContain('editorial/taste-profile.json');
    expect(prompt).toContain(latestChoice.chosen);
    expect(prompt).not.toContain('이유형("삼성전기가 애플 가격 인하를 거절한 이유")');

    // Nonexistent workspace root fails safely to null without throwing
    expect(loadEditorialTasteProfile('C:/nonexistent-workspace-path-xyz')).toBeNull();
  });

  it('warns when AI preview slop endings, translated emphasis phrases, or news idiom cliches appear in titles', () => {
    const warnings: string[] = [];
    enforceEditorialTitleStyle(
      '2018년 호황 때와 진짜 다른 점을 짚어본다',
      ['애플 MLCC 단가 거절에 부품사 표정은 다르다'],
      warnings,
    );
    expect(warnings.some((w) => w.includes('AI 예고체'))).toBe(true);
    expect(warnings.some((w) => w.includes('거창한 칼럼 상투어'))).toBe(true);
  });

  it('canonicalizes comparisonTableDraft tickers to master ADR-first symbols and enforces extended AGENTS style checks', () => {
    const resolver = CompanyResolver.createDefault();
    const res = verifySecondOrderCandidate(
      baseItem,
      {
        ...baseAiOutput,
        companies: [
          {
            entityType: 'listed_stock',
            market: 'GLOBAL',
            ticker: 'TSE:7203',
            nameKo: '토요타 자동차',
            nameEn: 'Toyota Motor',
            impactDirection: 'benefit',
            rationale: '엔화 약세 수출 수혜.',
          },
          {
            entityType: 'listed_stock',
            market: 'GLOBAL',
            ticker: '2330',
            nameKo: 'TSMC',
            nameEn: 'Taiwan Semiconductor Manufacturing',
            impactDirection: 'benefit',
            rationale: '선단 공정 파운드리 수요 확대.',
          },
          {
            entityType: 'contextual_entity',
            market: 'GLOBAL',
            ticker: null,
            nameKo: 'OpenAI',
            nameEn: 'OpenAI',
            impactDirection: 'watch',
            rationale: '비상장 유발 주체.',
          },
        ],
        comparisonTableDraft: {
          headers: ['기업명', '역할', '영향', '근거'],
          rows: [
            {
              companyName: '토요타 자동차',
              ticker: 'TSE:7203',
              role: '완성차 수출',
              impactDirection: 'benefit',
              evidence: '환율 효과',
            },
            {
              companyName: 'TSMC',
              ticker: '2330',
              role: '파운드리',
              impactDirection: 'benefit',
              evidence: '수주 증가',
            },
            {
              companyName: 'OpenAI',
              ticker: 'N/A',
              role: 'AI 개발사',
              impactDirection: 'watch',
              evidence: '수요 유발',
            },
          ],
        },
      },
      resolver,
    );
    expect(res.passed).toBe(true);
    if (res.passed) {
      const rows = res.draft.researchPack?.comparisonTableDraft?.rows ?? [];
      expect(rows.map((r) => [r.companyName, r.ticker])).toEqual([
        ['토요타 자동차', 'TM'],
        ['TSMC', 'TSM'],
        ['OpenAI', null],
      ]);
    }

    // ASCII -- dash, raw ~~ strikethrough, preview variant 따져본다, and dangling prose bullet caught
    expect(sanitizeEditorialTitle('삼성전기 -- 애플 단가 거절').text).toBe('삼성전기 애플 단가 거절');
    const badAudit = auditEditorialStyle({
      title: '삼성전기 -- 애플 단가 거절',
      surfaceNews: '가격이 ~~10%~~ 15% 올랐다. 배경을 따져본다.',
      factBullets: ['증설 일정이 예정대로 이어지는지'],
    });
    const ruleIds = new Set(badAudit.violations.map((v) => v.ruleId));
    expect(ruleIds.has('decorative_punctuation')).toBe(true);
    expect(ruleIds.has('raw_markdown_leak')).toBe(true);
    expect(ruleIds.has('preview_or_translation_slop')).toBe(true);
    expect(ruleIds.has('diary_soliloquy_or_summary_connector')).toBe(true);

    // Single-tilde range and question-ended biasQuestions stay clean
    const cleanAudit = auditEditorialStyle({
      title: '변압기 납기 8~12주에서 20~32주로 늘었다',
      surfaceNews: '납기가 8~12주에서 20~32주로 연장됐다.',
      biasQuestions: ['실제 출하량이 수주를 따라오는지?'],
      checkpointCandidates: ['미국향 초고압 변압기 수주 잔고가 유지되는지'],
    });
    expect(cleanAudit.violations).toHaveLength(0);
  });

  it('retries idempotent ingest API pushes once on transient 503 and fails fast on 400/401', async () => {
    let companyCalls = 0;
    const retryCompanyFetch: typeof fetch = async () => {
      companyCalls += 1;
      if (companyCalls === 1) {
        return new Response(JSON.stringify({ error: 'temporary outage' }), { status: 503 });
      }
      return new Response(JSON.stringify({ upserted: 1 }), { status: 200 });
    };
    const compRes = await pushCompaniesToIngestApi(
      [
        {
          id: 'us-nvda',
          entityType: 'listed_stock',
          market: 'US',
          ticker: 'NVDA',
          tvSymbol: 'NASDAQ:NVDA',
          nameKo: '엔비디아',
          nameEn: 'NVIDIA',
          aliases: ['Nvidia'],
          sectorCode: 'semiconductor_ai',
        },
      ],
      'https://roundfolio.net',
      'tok',
      retryCompanyFetch,
      { retryDelayMs: 0 },
    );
    expect(companyCalls).toBe(2);
    expect(compRes).toEqual({ upserted: 1, batches: 1 });

    let draftCalls = 0;
    const retryDraftFetch: typeof fetch = async () => {
      draftCalls += 1;
      if (draftCalls === 1) {
        return new Response(JSON.stringify({ error: 'D1 busy' }), { status: 503 });
      }
      return new Response(
        JSON.stringify({ savedBriefings: 0, skippedExisting: 0, upsertedRawItems: 1, upsertedEdges: 0 }),
        { status: 200 },
      );
    };
    const draftRes = await pushDraftsToIngestApi(
      'https://roundfolio.net',
      'tok',
      [],
      [{ item: baseItem, filterStatus: 'passed', triggerPattern: 'contrarian' }],
      [],
      retryDraftFetch,
      { retryDelayMs: 0 },
    );
    expect(draftCalls).toBe(2);
    expect(draftRes.upsertedRawItems).toBe(1);

    let authFailCalls = 0;
    const authFailFetch: typeof fetch = async () => {
      authFailCalls += 1;
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    };
    await expect(
      pushDraftsToIngestApi(
        'https://roundfolio.net',
        'bad-tok',
        [],
        [{ item: baseItem, filterStatus: 'passed', triggerPattern: 'contrarian' }],
        [],
        authFailFetch,
        { retryDelayMs: 0 },
      ),
    ).rejects.toThrow(/HTTP 401/);
    expect(authFailCalls).toBe(1);
  });

  it('rejects NaN gate threshold overrides in verifySecondOrderCandidate so Gates 1 and editorial_style cannot be silently bypassed (RSI Cycle 41)', () => {
    const localResolver = CompanyResolver.createDefault();
    const lowScoreRes = verifySecondOrderCandidate(
      baseItem,
      { ...baseAiOutput, nonObviousScore: 2 },
      localResolver,
      { minNonObviousScore: Number.NaN },
    );
    expect(lowScoreRes.passed).toBe(false);
    if (!lowScoreRes.passed) {
      expect(lowScoreRes.gate).toBe('non_obviousness');
    }

    const sloppyStyleRes = verifySecondOrderCandidate(
      baseItem,
      {
        ...baseAiOutput,
        surfaceNews: '이번 기사에서 진짜 다른 점을 살펴본다. 결국 판도가 바뀌었다.',
      },
      localResolver,
      { strictEditorialGate: true, maxStylePenalty: Number.NaN },
    );
    expect(sloppyStyleRes.passed).toBe(false);
    if (!sloppyStyleRes.passed) {
      expect(sloppyStyleRes.gate).toBe('editorial_style');
    }
  });

  it('hardens Gate 1 lower bound, NFKC/TYO resolver symbols, prompt rules clipping, and summary secret redaction/escaping (RSI Cycle 65)', async () => {
    const localResolver = CompanyResolver.createDefault();

    // 1. Gate 1 rejects minNonObviousScore <= 0 / negative instead of letting 1-star obvious drafts pass
    const zeroFloorRes = verifySecondOrderCandidate(
      baseItem,
      { ...baseAiOutput, nonObviousScore: 2 },
      localResolver,
      { minNonObviousScore: 0 },
    );
    expect(zeroFloorRes.passed).toBe(false);
    if (!zeroFloorRes.passed) {
      expect(zeroFloorRes.gate).toBe('non_obviousness');
    }

    // 2. CompanyResolver resolves TYO:7203 & NFKC full-width exchange symbols directly to NYSE:TM ADR
    expect(localResolver.resolveListedStock({ ticker: 'TYO:7203' })?.tvSymbol).toBe('NYSE:TM');
    expect(localResolver.resolveAny('ＴＹＯ：７２０３')?.tvSymbol).toBe('NYSE:TM');

    // 3. buildSecondOrderSystemPrompt clips oversized caller-provided editorialRulesMarkdown
    const hugeRules = '규칙 '.repeat(5000);
    const prompt = buildSecondOrderSystemPrompt({
      editorialRulesMarkdown: hugeRules,
      tasteProfile: null,
    });
    expect(prompt.length).toBeLessThan(20_000);
    expect(prompt.length).toBeGreaterThan(MAX_EDITORIAL_RULES_CHARS);

    // 4. runFourStagePipeline redacts secrets from ai_error strings and escapes parentheses in Markdown URLs
    const errRun = await runFourStagePipeline({
      skipTransientFetch: true,
      precollectedItems: [baseItem],
      resolver: localResolver,
      reasoningEngine: {
        async analyzeSecondOrder() {
          throw new Error('Upstream failed: https://api.example.com?key=secret-gemini-123&token=tok-456');
        },
      },
    });
    expect(errRun.rejectedCandidates[0]?.reason).not.toContain('secret-gemini-123');
    expect(errRun.rejectedCandidates[0]?.reason).not.toContain('tok-456');
    expect(errRun.rejectedCandidates[0]?.reason).toContain('key=***');

    const md = formatPipelineMarkdownSummary({
      ...errRun,
      verifiedDrafts: [
        {
          slug: 'test-draft',
          title: '삼성전기, 애플 단가 인하 거절',
          sectorCode: 'semiconductor_ai',
          signalType: 'contrarian',
          marketScope: 'US_KR',
          sourceName: 'Reuters',
          sourceUrl: 'https://en.wikipedia.org/wiki/MLCC_(capacitor)',
          sourcePublishedAt: '2026-12-20T00:00:00Z',
          sourceFactSummary: '',
          surfaceNews: '',
          hiddenMechanism: '',
          secondOrderImpact: '',
          counterScenario: '',
          nonObviousScore: 5,
          editorNote: '',
          issueNode: { slug: 'mlcc', title: 'MLCC 가격', summary: '요약' },
          edges: [],
        },
      ],
    });
    expect(md).toContain('https://en.wikipedia.org/wiki/MLCC_%28capacitor%29');
  });

  it('extracts valid JSON despite leading/trailing brace prose, prioritizes drafted rawItems over 500 cap, and redacts LLM/auth secrets (RSI Cycle 75)', async () => {
    // 1. extractJsonString handles both trailing `{footnote}` AND leading `{note}` prose
    expect(JSON.parse(extractJsonString('{"score":5}\nNote: see {footnote}'))).toEqual({ score: 5 });
    expect(JSON.parse(extractJsonString('Output {draft} below:\n{"score":5,"title":"ok"}'))).toEqual({
      score: 5,
      title: 'ok',
    });

    // 2. Workers AI rejects percent-encoded traversal and redacts echoed secrets in API errors
    const pctModelClient = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: '',
      cloudflareAccountId: 'acct-1',
      cloudflareWorkersAiToken: 'super-secret-cf-token-99',
      cloudflareWorkersAiModel: '@cf/meta/%2e%2e/evil',
      fetchFn: async () => new Response('{}', { status: 200 }),
    });
    await expect(
      pctModelClient.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell report'),
    ).rejects.toThrow(/Invalid Cloudflare Workers AI model/);

    const echoSecretClient = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'gemini-secret-key-xyz-99',
      fetchFn: async () =>
        new Response('Invalid credentials for gemini-secret-key-xyz-99', { status: 401 }),
    });
    await expect(
      echoSecretClient.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell report'),
    ).rejects.toThrow(/Gemini API error \(401\): Invalid credentials for \*\*\*/);

    // 3. pushDraftsToIngestApi preserves drafted & passed rawItems when total rawItems > 500
    const manyRawItems = Array.from({ length: 505 }, (_, i) => ({
      item: {
        ...baseItem,
        id: `raw-noise-${i}`,
        urlHash: `noisehash${String(i).padStart(8, '0')}`,
        url: `https://example.com/noise-${i}`,
      },
      filterStatus: 'filtered_out' as const,
      triggerPattern: 'none' as const,
    }));
    manyRawItems.push({
      item: {
        ...baseItem,
        id: 'raw-drafted-tail',
        urlHash: 'draftedhash000001',
        url: 'https://example.com/drafted-tail',
      },
      filterStatus: 'drafted' as const,
      triggerPattern: 'cost_pressure' as const,
    });
    let sentRawIds: string[] = [];
    const capRes = await pushDraftsToIngestApi(
      'https://roundfolio.net',
      'tok',
      [],
      manyRawItems,
      [],
      async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          rawItems: Array<{ id: string }>;
        };
        sentRawIds = body.rawItems.map((r) => r.id);
        return new Response(JSON.stringify({ savedBriefings: 0, upsertedRawItems: 500 }), {
          status: 200,
        });
      },
      { retryDelayMs: 0 },
    );
    expect(sentRawIds).toHaveLength(500);
    expect(sentRawIds).toContain('raw-drafted-tail');
    expect(capRes).toEqual({
      savedBriefings: 0,
      skippedExisting: 0,
      upsertedRawItems: 500,
      upsertedEdges: 0,
    });

    // 4. runFourStagePipeline ignores negative maxStylePenalty & redacts Authorization Bearer headers
    const authErrRun = await runFourStagePipeline({
      skipTransientFetch: true,
      precollectedItems: [baseItem],
      maxStylePenalty: -5,
      reasoningEngine: {
        async analyzeSecondOrder() {
          throw new Error('Upstream rejected Authorization: Bearer top-secret-bearer-token');
        },
      },
    });
    expect(authErrRun.rejectedCandidates[0]?.reason).not.toContain('top-secret-bearer-token');
    expect(authErrRun.rejectedCandidates[0]?.reason).toContain('Authorization: Bearer ***');
  });

  it('hardens 4-backtick JSON extraction, blocks Gemini model traversal, deterministically hashes short contextual entities, and redacts ingest error tokens (RSI Cycle 83)', async () => {
    // 1. 4-backtick outer fence preserves inner ```chart fence inside JSON payload
    const fourTickWrapped =
      '````json\n{"title":"테스트","body":"```chart\\ntype: bar\\n```"}\n````';
    expect(JSON.parse(extractJsonString(fourTickWrapped))).toEqual({
      title: '테스트',
      body: '```chart\ntype: bar\n```',
    });

    // 2. GeminiWithWorkersAiFallbackClient rejects `..` path-traversal model identifier before fetch
    let called = false;
    const traversalClient = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'test-gemini-key-123456',
      geminiModel: '..',
      fetchFn: async () => {
        called = true;
        return new Response('{}', { status: 200 });
      },
    });
    await expect(
      traversalClient.analyzeSecondOrder(baseItem, 'cost_pressure', 'transient'),
    ).rejects.toThrow(/Invalid Gemini model identifier/);
    expect(called).toBe(false);

    // 3. Short 1-char unknown contextual entities get distinct deterministic hashes (no millisecond collision)
    const resolver = CompanyResolver.createDefault();
    const shortCtxOutput: AiBriefingOutput = {
      ...baseAiOutput,
      title: '서버용 메모리 단가 상승에 마이크론 수익성 개선',
      companies: [
        {
          nameKo: '마이크론',
          nameEn: 'Micron Technology',
          ticker: 'MU',
          market: 'US',
          entityType: 'listed_stock',
          impactDirection: 'benefit',
          rationale: '서버 DRAM 판가 상승 수혜.',
        },
        {
          nameKo: '엑',
          nameEn: 'X',
          ticker: null,
          market: 'GLOBAL',
          entityType: 'contextual_entity',
          impactDirection: 'watch',
          rationale: '단일 문자 비상장 엔티티 A.',
        },
        {
          nameKo: '와',
          nameEn: 'Y',
          ticker: null,
          market: 'GLOBAL',
          entityType: 'contextual_entity',
          impactDirection: 'watch',
          rationale: '단일 문자 비상장 엔티티 B.',
        },
      ],
    };
    const verifiedA = verifySecondOrderCandidate(baseItem, shortCtxOutput, resolver);
    const verifiedB = verifySecondOrderCandidate(baseItem, shortCtxOutput, resolver);
    expect(verifiedA.passed).toBe(true);
    expect(verifiedB.passed).toBe(true);
    if (verifiedA.passed && verifiedB.passed) {
      const ctxIdsA = verifiedA.draft.edges
        .filter((e) => e.entityType === 'contextual_entity')
        .map((e) => e.companyId);
      const ctxIdsB = verifiedB.draft.edges
        .filter((e) => e.entityType === 'contextual_entity')
        .map((e) => e.companyId);
      expect(ctxIdsA).toHaveLength(2);
      expect(new Set(ctxIdsA).size).toBe(2);
      expect(ctxIdsA).toEqual(ctxIdsB);
    }

    // 4. fetchIngestState & pushDraftsToIngestApi redact reflected tokens in HTTP error bodies
    const secretTok = 'ingest-bearer-secret-9988';
    await expect(
      fetchIngestState(
        'https://roundfolio.net',
        secretTok,
        async () => new Response(`Rejected token=${secretTok}`, { status: 403 }),
        { throwOnError: true },
      ),
    ).rejects.toSatisfy((err: Error) => {
      expect(err.message).not.toContain(secretTok);
      return true;
    });

    await expect(
      pushDraftsToIngestApi(
        'https://roundfolio.net',
        secretTok,
        [],
        [
          {
            item: baseItem,
            filterStatus: 'collected',
            triggerPattern: 'none',
          },
        ],
        [],
        async () => new Response(`Authorization: Bearer ${secretTok} denied`, { status: 403 }),
        { retryDelayMs: 0 },
      ),
    ).rejects.toSatisfy((err: Error) => {
      expect(err.message).not.toContain(secretTok);
      expect(err.message).toContain('Authorization: Bearer ***');
      return true;
    });

    // 5. RSI Cycle 96: null JSON responses in Gemini/Workers AI/ingest state and CRLF LLM keys fail cleanly
    expect(extractJsonString(null as unknown as string)).toBe('');
    expect(extractJsonString('```json\r{"ok":1}\r```')).toBe('{"ok":1}');

    const crlfGemini = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'bad-key\r\nX-Evil: 1',
      fetchFn: async () => new Response('{}', { status: 200 }),
    });
    await expect(
      crlfGemini.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell margin report'),
    ).rejects.toThrow(/Invalid Gemini API key/);

    const nullGemini = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'valid-gemini-key',
      fetchFn: async () => new Response('null', { status: 200 }),
    });
    await expect(
      nullGemini.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell margin report'),
    ).rejects.toThrow(/empty text payload/);

    await expect(
      fetchIngestState(
        'https://roundfolio.net',
        secretTok,
        async () => new Response('null', { status: 200 }),
        { throwOnError: true },
      ),
    ).rejects.toThrow(/malformed JSON payload/);

    // 6. RSI Cycle 109: non-ASCII Gemini keys do NOT masquerade as network TypeError fallback,
    //    invalid cfAccountId is rejected before fetch, and editorial-style/taste/gate helpers guard nullish inputs
    let fallbackCalled = false;
    const nonAsciiGeminiClient = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: '제미나이키-non-ascii',
      cloudflareAccountId: 'acct-1',
      cloudflareWorkersAiToken: 'valid-cf-token',
      fetchFn: async () => {
        fallbackCalled = true;
        return new Response('{}', { status: 200 });
      },
    });
    await expect(
      nonAsciiGeminiClient.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell margin report'),
    ).rejects.toThrow(/Invalid Gemini API key/);
    expect(fallbackCalled).toBe(false);

    const badAccountClient = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: '',
      cloudflareAccountId: '../evil',
      cloudflareWorkersAiToken: 'valid-cf-token',
      fetchFn: async () => new Response('{}', { status: 200 }),
    });
    await expect(
      badAccountClient.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell margin report'),
    ).rejects.toThrow(/not configured or invalid/);

    expect(
      auditEditorialStyle({
        title: null as unknown as string,
        titleSuggestions: [null as unknown as string],
        factBullets: [123 as unknown as string],
        tableHeaders: [undefined as unknown as string],
      }).passed,
    ).toBe(true);
    expect(
      enforceEditorialTitleStyle(null as unknown as string, null as unknown as string[], []),
    ).toEqual({ title: '', titleSuggestions: [] });
    expect(
      formatTasteProfileForPrompt(null as unknown as Parameters<typeof formatTasteProfileForPrompt>[0]),
    ).toBe('');
  });

  it('blocks NaN Gate 1 bypass, redacts LLM fetch errors while keeping fallback semantics, and guards malformed pipeline AI inputs (RSI Cycle 118)', async () => {
    const resolver = CompanyResolver.createDefault();

    // 1. NaN nonObviousScore must NEVER bypass Gate 1, and nullish aiOutput/item/table must not throw
    const nanScoreRes = verifySecondOrderCandidate(
      baseItem,
      { ...baseAiOutput, nonObviousScore: Number.NaN },
      resolver,
    );
    expect(nanScoreRes.passed).toBe(false);
    if (!nanScoreRes.passed) {
      expect(nanScoreRes.gate).toBe('non_obviousness');
    }

    const nullOutputRes = verifySecondOrderCandidate(
      baseItem,
      null as unknown as AiBriefingOutput,
      resolver,
      null as unknown as Parameters<typeof verifySecondOrderCandidate>[3],
    );
    expect(nullOutputRes.passed).toBe(false);

    const nullItemRes = verifySecondOrderCandidate(
      null as unknown as RawCollectedItem,
      baseAiOutput,
      resolver,
    );
    expect(nullItemRes.passed).toBe(false);
    if (!nullItemRes.passed) {
      expect(nullItemRes.gate).toBe('source_provenance');
    }

    const malformedTableRes = verifySecondOrderCandidate(
      baseItem,
      {
        ...baseAiOutput,
        comparisonTableDraft: {
          headers: [null as unknown as string],
          rows: [null as unknown as AiBriefingOutput['comparisonTableDraft'] extends { rows: Array<infer R> } ? R : never],
        },
      },
      resolver,
    );
    expect(malformedTableRes.passed).toBe(true);
    if (malformedTableRes.passed) {
      expect(malformedTableRes.draft.researchPack?.comparisonTableDraft?.rows.length).toBeGreaterThan(0);
    }

    // 2. Gemini fetch network error redacts API key; preserves TypeError/TimeoutError fallback eligibility
    const geminiSecret = 'gemini-net-secret-118';
    const noFallbackNetClient = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: geminiSecret,
      fetchFn: async () => {
        throw new TypeError(`fetch failed with key ${geminiSecret}`);
      },
    });
    await expect(
      noFallbackNetClient.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell report'),
    ).rejects.toSatisfy((err: Error) => {
      expect(err).toBeInstanceOf(TypeError);
      expect(err.message).not.toContain(geminiSecret);
      expect(err.message).toContain('***');
      return true;
    });

    // Workers AI fetch network error redacts cfToken
    const cfSecret = 'cf-net-secret-118';
    const cfNetClient = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: '',
      cloudflareAccountId: 'acct-118',
      cloudflareWorkersAiToken: cfSecret,
      fetchFn: async () => {
        throw new Error(`socket reset using ${cfSecret}`);
      },
    });
    await expect(
      cfNetClient.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell report'),
    ).rejects.toSatisfy((err: Error) => {
      expect(err.message).not.toContain(cfSecret);
      expect(err.message).toContain('***');
      return true;
    });

    // Non-array Gemini parts must NOT throw TypeError or spuriously trigger Workers AI fallback
    let fallbackHit = false;
    const nonArrayPartsClient = new GeminiWithWorkersAiFallbackClient({
      geminiApiKey: 'valid-gemini-118',
      cloudflareAccountId: 'acct-118',
      cloudflareWorkersAiToken: 'valid-cf-118',
      fetchFn: async (input) => {
        if (String(input).includes('api.cloudflare.com')) {
          fallbackHit = true;
          return new Response(JSON.stringify({ result: { response: JSON.stringify(baseAiOutput) } }), {
            status: 200,
          });
        }
        return new Response(
          JSON.stringify({ candidates: [{ content: { parts: { text: 'not-an-array' } } }] }),
          { status: 200 },
        );
      },
    });
    await expect(
      nonArrayPartsClient.analyzeSecondOrder(baseItem, 'cost_pressure', 'Dell report'),
    ).rejects.toThrow(/empty text payload/);
    expect(fallbackHit).toBe(false);

    // 3. prompts, editorial-style, taste-profile, and run-pipeline guard nullish/malformed inputs
    expect(
      buildSecondOrderSystemPrompt(null as unknown as Parameters<typeof buildSecondOrderSystemPrompt>[0]),
    ).toContain('리서치 조수');
    expect(
      buildSecondOrderSystemPrompt({
        editorialRulesMarkdown: '',
        tasteProfile: null,
        tasteFeedback: {
          recentPublished: [null as unknown as { title: string }],
          recentArchived: [null as unknown as { title: string }],
          recentEditDiffs: [
            { slug: 's', title: '', diffs: [null as unknown as { field: string; label: string; before: string; after: string }] },
          ],
        },
      }),
    ).toContain('리서치 조수');
    expect(
      buildReasoningUserPrompt(null as unknown as RawCollectedItem, 'cost_pressure', null as unknown as string),
    ).toContain('[요약/일시 추출 텍스트]');

    expect(
      enforceEditorialTitleStyle('삼성전기 — 애플 단가 거절', ['후보'], null as unknown as string[]).title,
    ).toBe('삼성전기 애플 단가 거절');

    const profile = loadEditorialTasteProfile()!;
    expect(() => saveEditorialTasteProfile(profile, 'bad\0path.json')).toThrow(/Invalid taste profile path/);
    expect(
      selectChoicesForPrompt([null as unknown as (typeof profile.choiceLog)[number]], 3, 'writing_first'),
    ).toEqual([]);
    expect(
      formatTasteProfileForPrompt(
        {
          ...profile,
          activeHypotheses: [
            {
              id: 'h-malformed',
              axis: 'title',
              hypothesis: '가설',
              evidenceCount: Number.NaN,
              lastSeen: null as unknown as string,
            },
          ],
          choiceLog: [
            {
              id: 'c-malformed',
              date: '2026-12-20',
              topic: 't',
              axis: 'title',
              chosen: '선택',
              rejected: null as unknown as string[],
              inferredReason: '이유',
            },
          ],
        },
        null as unknown as Parameters<typeof formatTasteProfileForPrompt>[1],
      ),
    ).toContain('선택');

    // runPipelineCli fails fast on non-ASCII ingest token before Stage 1/LLM
    let fetchInvoked = false;
    await expect(
      runPipelineCli({
        argv: [],
        env: {
          PROD_SITE_URL: 'https://roundfolio.net',
          INGEST_API_TOKEN: '토큰-invalid',
          GEMINI_API_KEY: 'valid-key',
        },
        fetchFn: async () => {
          fetchInvoked = true;
          return new Response('{}', { status: 200 });
        },
        log: () => {},
      }),
    ).rejects.toThrow(/Invalid ingest API token/);
    expect(fetchInvoked).toBe(false);

    expect(
      formatPipelineMarkdownSummary(
        null as unknown as Parameters<typeof formatPipelineMarkdownSummary>[0],
        null as unknown as Parameters<typeof formatPipelineMarkdownSummary>[1],
      ),
    ).toContain('2차 연쇄 효과 파이프라인 실행 요약');
  });
});
