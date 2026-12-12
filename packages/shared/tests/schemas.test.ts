import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SECTORS,
  SECTOR_CODES,
  isSectorCode,
  resolveSectors,
  SITE_TEXT_REGISTRY,
  resolveSiteTexts,
  isAdEnabled,
  isAdReviewScriptEnabled,
  isFeatureEnabled,
  BriefingDraftPayloadSchema,
  AiBriefingOutputSchema,
  AdminBriefingMutationSchema,
  CompanyEntitySchema,
  AdminColumnMutationSchema,
  formatCompanyTickerBadge,
  formatListedMarketLabel,
  parseCompanyProfileJson,
  aggregateSectorCounts,
  countReadableChars,
  estimateReadingMinutes,
  hasMarkdownTableOrChart,
  extractExcerpt,
  slugify,
} from '../src/index.js';

describe('sectors registry', () => {
  it('defines exactly 9 fixed sectors (including macro_shift) with unique codes and hex colors', () => {
    expect(DEFAULT_SECTORS).toHaveLength(9);
    expect(new Set(SECTOR_CODES).size).toBe(9);
    expect(isSectorCode('macro_shift')).toBe(true);
    for (const s of DEFAULT_SECTORS) {
      expect(s.colorHex).toMatch(/^#[0-9A-F]{6}$/i);
      expect(isSectorCode(s.code)).toBe(true);
    }
    expect(isSectorCode('crypto_yolo')).toBe(false);
  });

  it('merges custom labels while preserving fixed editorial palette and sort order', () => {
    const merged = resolveSectors([
      { code: 'semiconductor_ai', custom_label: 'AI 반도체·HBM' },
      { code: 'power_energy', custom_label: '   ' },
    ]);
    expect(merged[0]?.displayLabel).toBe('AI 반도체·HBM');
    expect(merged.map((s) => s.colorHex)).toEqual([
      '#2B5CE6',
      '#C87D18',
      '#1E8A7A',
      '#475569',
      '#2A8C58',
      '#C95248',
      '#6B58B8',
      '#8C5A3C',
      '#8A94A6',
    ]);
    expect(merged[1]?.displayLabel).toBe('전력·에너지');
    expect(merged[7]?.code).toBe('macro_shift');
    expect(merged[7]?.displayLabel).toBe('거시·금융');
  });
});

describe('site_texts registry', () => {
  it('provides safe defaults for journal copy, feature toggles (all OFF), about/SEO, and ad slots', () => {
    const resolved = resolveSiteTexts([]);
    expect(resolved['brand.name']).toBe('라운드');
    expect(resolved['brand.subtitle']).toBe('시장 흐름부터 절세까지 한곳에서');
    expect(resolved['home.donut_watermark']).toBe('라운드 | 시장 흐름부터 절세까지 한곳에서');
    expect(resolved['footer.copyright']).toContain('라운드 (Round)');
    expect(resolved['nav.tab_home']).toBe('라운드 홈');
    expect(resolved['nav.tab_life']).toBe('투자 인생');
    expect(resolved['nav.tab_tools']).toBe('계산기');
    expect(resolved['nav.tab_research']).toBe('리서치');
    expect(resolved['nav.tab_map']).toBe('기업 연결 지도');
    expect(resolved['nav.tab_columns']).toBe('칼럼');
    expect(resolved['nav.search_placeholder']).toBe('키워드, 종목명, 티커(MU, 005930) 검색…');
    expect(resolved['legal.disclaimer']).toContain('투자자문이 아닙니다');
    expect(isAdEnabled(resolved)).toBe(false);
    expect(isAdReviewScriptEnabled(resolved)).toBe(false);
    expect(isFeatureEnabled(resolved, 'features.enable_map')).toBe(false);
    expect(isFeatureEnabled(resolved, 'features.enable_company_pages')).toBe(true);
    expect(isFeatureEnabled(resolved, 'features.enable_columns_tab')).toBe(false);
    expect(resolved['about.title']).toContain('사이트 안내');
    expect(SITE_TEXT_REGISTRY.length).toBeGreaterThanOrEqual(30);
  });

  it('prefers custom_value from DB when non-empty and falls back when null/empty', () => {
    const resolved = resolveSiteTexts([
      { key: 'nav.tab_home', custom_value: '데일리 관점 저널' },
      { key: 'nav.tab_life', custom_value: '인생 게임' },
      { key: 'nav.tab_map', custom_value: null },
      { key: 'ads.enabled', custom_value: 'true' },
      { key: 'features.enable_map', custom_value: 'true' },
      { key: 'features.enable_company_pages', custom_value: 'false' },
      { key: 'ads.review_script_enabled', custom_value: 'true' },
    ]);
    expect(resolved['nav.tab_home']).toBe('데일리 관점 저널');
    expect(resolved['nav.tab_life']).toBe('인생 게임');
    expect(resolved['nav.tab_map']).toBe('기업 연결 지도');
    expect(isAdEnabled(resolved)).toBe(true);
    expect(isAdReviewScriptEnabled(resolved)).toBe(true);
    expect(isFeatureEnabled(resolved, 'features.enable_map')).toBe(true);
    expect(isFeatureEnabled(resolved, 'features.enable_company_pages')).toBe(false);

    const restoredLife = resolveSiteTexts([{ key: 'nav.tab_life', custom_value: null }]);
    expect(restoredLife['nav.tab_life']).toBe('투자 인생');
  });
});

describe('Zod validation schemas', () => {
  const validDraft = {
    slug: 'dell-margin-squeeze-memory-pricing-power',
    title: '델 AI 서버 마진 압박 보도 이면, 가격 결정권 쥔 메모리 3사',
    sectorCode: 'semiconductor_ai' as const,
    signalType: 'contrarian' as const,
    marketScope: 'US_KR' as const,
    sourceName: 'Reuters',
    sourceUrl: 'https://www.reuters.com/technology/dell-ai-server-margin-2025/',
    sourcePublishedAt: '2025-11-20T09:00:00Z',
    sourceFactSummary: '',
    surfaceNews: '',
    hiddenMechanism: '',
    secondOrderImpact: '',
    counterScenario: '',
    nonObviousScore: 5,
    issueNode: {
      slug: 'ai-server-memory-pricing-power',
      title: 'AI 서버용 메모리 가격 상승 및 OEM 원가 전가',
      summary: '메모리 공급 부족으로 서버 OEM 원가가 상승하고 메모리 제조사 가격 결정력이 강화되는 국면.',
    },
    edges: [
      {
        companyId: 'us-dell',
        entityType: 'listed_stock' as const,
        impactDirection: 'pressure' as const,
        rationale: '메모리 원가 상승으로 AI 서버 매출총이익률 압박.',
      },
      {
        companyId: 'kr-005930',
        entityType: 'listed_stock' as const,
        impactDirection: 'benefit' as const,
        rationale: '고부가 D램·HBM 단가 상승에 따른 판가 수혜.',
      },
    ],
  };

  it('accepts a well-formed isolated AI research draft', () => {
    const parsed = BriefingDraftPayloadSchema.safeParse(validDraft);
    expect(parsed.success).toBe(true);
  });

  it('allows minimal 3-field manual macro article creation while still blocking unsafe URLs', () => {
    const minimalMacro = AdminBriefingMutationSchema.safeParse({
      title: '물리적 병목의 시대로 이동하는 자본',
      sectorCode: 'macro_shift',
      marketScope: 'GLOBAL',
      bodyMarkdown: '## 본문\n\n종목 태그와 원문 URL 없이도 거시 고찰을 자유롭게 작성할 수 있습니다.',
    });
    expect(minimalMacro.success).toBe(true);
    if (minimalMacro.success) {
      expect(minimalMacro.data.sourceUrl).toBe('');
      expect(minimalMacro.data.thesisStatus).toBe('watching');
    }

    const unsafeSource = AdminBriefingMutationSchema.safeParse({
      title: '위험한 출처 URL 테스트',
      sectorCode: 'macro_shift',
      sourceUrl: 'javascript:alert(1)',
    });
    expect(unsafeSource.success).toBe(false);
  });

  it('rejects missing or non-http source URLs on AI pipeline drafts', () => {
    const javascriptUrl = BriefingDraftPayloadSchema.safeParse({
      ...validDraft,
      sourceUrl: 'javascript:alert(1)',
    });
    expect(javascriptUrl.success).toBe(false);

    const emptyUrl = BriefingDraftPayloadSchema.safeParse({
      ...validDraft,
      sourceUrl: '',
    });
    expect(emptyUrl.success).toBe(false);
  });

  it('rejects invalid sector codes and out-of-range non-obvious scores', () => {
    const badSector = BriefingDraftPayloadSchema.safeParse({
      ...validDraft,
      sectorCode: 'meme_stocks',
    });
    expect(badSector.success).toBe(false);

    const badScore = AiBriefingOutputSchema.safeParse({
      ...validDraft,
      sourceFactSummary: '충분한 길이의 원문 사실 요약 텍스트입니다.',
      surfaceNews: '충분한 길이의 표면 뉴스 설명 텍스트입니다.',
      hiddenMechanism: '충분한 길이의 이면 원인 설명 텍스트입니다.',
      secondOrderImpact: '충분한 길이의 2차 영향 설명 텍스트입니다.',
      counterScenario: '충분한 길이의 반대 시나리오 설명 텍스트입니다.',
      nonObviousScore: 6,
      nonObviousReason: 'too high',
      companies: [
        {
          entityType: 'listed_stock',
          market: 'US',
          ticker: 'MU',
          nameKo: '마이크론',
          impactDirection: 'benefit',
          rationale: '메모리 가격 상승 수혜',
        },
      ],
    });
    expect(badScore.success).toBe(false);
  });

  it('coerces numeric extractedNumbers.value, allows null comparisonTableDraft, and strips malformed sub-items in AiBriefingOutputSchema', () => {
    const resilient = AiBriefingOutputSchema.safeParse({
      ...validDraft,
      sourceFactSummary: '충분한 길이의 원문 사실 요약 텍스트입니다.',
      surfaceNews: '충분한 길이의 표면 뉴스 설명 텍스트입니다.',
      hiddenMechanism: '충분한 길이의 이면 원인 설명 텍스트입니다.',
      secondOrderImpact: '충분한 길이의 2차 영향 설명 텍스트입니다.',
      counterScenario: '충분한 길이의 반대 시나리오 설명 텍스트입니다.',
      nonObviousScore: 5,
      nonObviousReason: '역발상 2차 해석',
      companies: [
        {
          entityType: 'listed_stock',
          market: 'US',
          ticker: 'MU',
          nameKo: '마이크론',
          impactDirection: 'benefit',
          rationale: '메모리 가격 상승 수혜',
        },
      ],
      extractedNumbers: [
        { label: 'D램 상승률', value: 18, unit: '%', context: null, verbatimQuote: 'rose 18%' },
        { label: '깨진 항목', value: '50', verbatimQuote: '' }, // invalid verbatimQuote -> dropped cleanly
      ],
      comparisonTableDraft: null,
      factBullets: ['유효 팩트 1', '', null, '유효 팩트 2'],
      biasQuestions: ['질문 1', '질문 2', '질문 3', '질문 4', '질문 5', '질문 6 초과'],
    });
    expect(resilient.success).toBe(true);
    if (resilient.success) {
      expect(resilient.data.extractedNumbers).toHaveLength(1);
      expect(resilient.data.extractedNumbers[0]?.value).toBe('18');
      expect(resilient.data.comparisonTableDraft).toBeUndefined();
      expect(resilient.data.factBullets).toEqual(['유효 팩트 1', '유효 팩트 2']);
      expect(resilient.data.biasQuestions).toHaveLength(5);
    }
  });

  it('enforces dual-entity discrimination between listed_stock and contextual_entity', () => {
    const listed = CompanyEntitySchema.safeParse({
      entityType: 'listed_stock',
      market: 'KR',
      ticker: '005930',
      tvSymbol: 'KRX:005930',
      nameKo: '삼성전자',
      nameEn: 'Samsung Electronics',
      sectorCode: 'semiconductor_ai',
    });
    expect(listed.success).toBe(true);

    const globalListed = CompanyEntitySchema.safeParse({
      entityType: 'listed_stock',
      market: 'GLOBAL',
      ticker: '6981',
      tvSymbol: 'TSE:6981',
      nameKo: '무라타 제작소',
      nameEn: 'Murata Manufacturing',
      sectorCode: 'materials_industrial',
    });
    expect(globalListed.success).toBe(true);
    expect(formatCompanyTickerBadge({ market: 'KR', ticker: '009150', tvSymbol: 'KRX:009150' })).toBe('KRX 009150');
    expect(formatCompanyTickerBadge({ market: 'US', ticker: 'AAPL', tvSymbol: 'NASDAQ:AAPL' })).toBe('US AAPL');
    expect(formatCompanyTickerBadge({ market: 'GLOBAL', ticker: '6981', tvSymbol: 'TSE:6981' })).toBe('TSE 6981');
    expect(formatListedMarketLabel({ market: 'KR', tvSymbol: 'KRX:009150' })).toBe('한국 상장사');
    expect(formatListedMarketLabel({ market: 'US', tvSymbol: 'NASDAQ:AAPL' })).toBe('미국 상장사');
    expect(formatListedMarketLabel({ market: 'GLOBAL', tvSymbol: 'TSE:6981' })).toBe('일본 상장사');

    const contextual = CompanyEntitySchema.safeParse({
      entityType: 'contextual_entity',
      market: 'GLOBAL',
      ticker: null,
      tvSymbol: null,
      nameKo: 'OpenAI',
      nameEn: 'OpenAI',
      sectorCode: 'semiconductor_ai',
    });
    expect(contextual.success).toBe(true);

    const badContextual = CompanyEntitySchema.safeParse({
      entityType: 'contextual_entity',
      market: 'GLOBAL',
      ticker: 'OPENAI',
      tvSymbol: 'NASDAQ:OPENAI',
      nameKo: 'OpenAI',
    });
    expect(badContextual.success).toBe(false);
  });

  it('rejects unsafe coverImageUrl schemes in column mutations', () => {
    const res = AdminColumnMutationSchema.safeParse({
      title: '전력 인프라 2차 연쇄 분석',
      summary: '변압기 리드타임 장기화가 만드는 수혜주 정리',
      bodyMarkdown: '# 본문\n\n전력망 증설이 이어지고 있습니다.',
      coverImageUrl: 'javascript:alert(1)',
      sectorCode: 'power_energy',
    });
    expect(res.success).toBe(false);
  });

  it('aggregates sector counts identically for donut and feed reconciliation', () => {
    const agg = aggregateSectorCounts([
      { sectorCode: 'semiconductor_ai' },
      { sectorCode: 'semiconductor_ai' },
      { sectorCode: 'macro_shift' },
    ]);
    expect(agg.total).toBe(3);
    expect(agg.bySector.get('semiconductor_ai')?.count).toBe(2);
    expect(agg.bySector.get('macro_shift')?.count).toBe(1);
    expect(agg.bySector.get('bio_health')?.count).toBe(0);
    const sum = Array.from(agg.bySector.values()).reduce((acc, s) => acc + s.count, 0);
    expect(sum).toBe(agg.total);
  });

  it('counts readable characters stripping markdown syntax, URLs, and ```chart blocks accurately', () => {
    const md = [
      '## 제목 테스트',
      '',
      '**굵은 글씨**와 [링크](https://example.com/very/long/url/that/must/not/count)입니다.',
      '',
      '```chart',
      'type: bar',
      'title: 차트 구문은 본문 글자수에서 제외',
      'A: 100',
      '```',
      '',
      '| 기업 | 비고 |',
      '|---|---|',
      '| 삼성전자 | 수혜 |',
    ].join('\n');

    const chars = countReadableChars(md);
    expect(chars).toBeGreaterThan(15);
    expect(chars).toBeLessThan(60); // URL & chart block syntax stripped!
    expect(estimateReadingMinutes(1500)).toBe(3);
    expect(estimateReadingMinutes(2000)).toBe(4);
    expect(estimateReadingMinutes(100)).toBe(1);
    expect(hasMarkdownTableOrChart(md)).toEqual({ hasTable: true, hasChart: true });
    expect(extractExcerpt('', md, '', 30)).toContain('제목 테스트');
  });

  it('generates readable slugs from Korean and English titles', () => {
    expect(slugify('Dell AI 서버 마진 압박!')).toBe('dell-ai-서버-마진-압박');
  });

  it('parses structured company mini-profile JSON safely and returns null for empty payloads', () => {
    expect(parseCompanyProfileJson('{}')).toBeNull();
    expect(parseCompanyProfileJson('')).toBeNull();
    expect(parseCompanyProfileJson('not-json')).toBeNull();

    const parsed = parseCompanyProfileJson(
      JSON.stringify({
        oneLiner: '글로벌 MLCC 1위 일본 전자부품 기업이다.',
        rows: [
          { label: '주요 사업부', value: '컴포넌트, 디바이스 및 모듈' },
          { label: '주요 고객사', value: '애플, 글로벌 완성차' },
        ],
      }),
    );
    expect(parsed).toEqual({
      oneLiner: '글로벌 MLCC 1위 일본 전자부품 기업이다.',
      rows: [
        { label: '주요 사업부', value: '컴포넌트, 디바이스 및 모듈' },
        { label: '주요 고객사', value: '애플, 글로벌 완성차' },
      ],
    });
  });
});
