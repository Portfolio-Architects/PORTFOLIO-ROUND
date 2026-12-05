import { describe, expect, it } from 'vitest';
import type { AiBriefingOutput } from '@second-order/shared';
import type { RawCollectedItem } from '../src/collectors/types.js';
import {
  enforceEditorialTitleStyle,
  sanitizeEditorialTitle,
  verifyExtractedNumbersAgainstSource,
  verifySecondOrderCandidate,
} from '../src/ai/gates.js';
import { GeminiWithWorkersAiFallbackClient } from '../src/ai/llm-client.js';
import {
  buildSecondOrderSystemPrompt,
  loadEditorialRulesFromAgentsMd,
} from '../src/ai/prompts.js';
import {
  formatTasteProfileForPrompt,
  loadEditorialTasteProfile,
} from '../src/ai/taste-profile.js';
import { fetchIngestState } from '../src/storage/save-drafts.js';
import { CompanyResolver } from '../src/master/resolver.js';
import { runFourStagePipeline } from '../src/run-pipeline.js';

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
    // Most recently seen hypotheses must be preserved even when maxHypotheses is tight
    const latestHyp = [...profile!.activeHypotheses].sort((a, b) =>
      b.lastSeen.localeCompare(a.lastSeen),
    )[0]!;
    const tightHypFormatted = formatTasteProfileForPrompt(profile!, { maxHypotheses: 1 });
    expect(tightHypFormatted).toContain(latestHyp.hypothesis);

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
});
