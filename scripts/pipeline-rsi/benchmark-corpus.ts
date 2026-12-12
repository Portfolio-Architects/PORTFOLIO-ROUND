import fs from 'node:fs';
import path from 'node:path';
import type { AiBriefingOutput } from '@second-order/shared';
import type { EditorialStyleAuditInput, EditorialStyleRuleId } from '../../packages/pipeline/src/ai/editorial-style.js';
import type { RawCollectedItem } from '../../packages/pipeline/src/collectors/types.js';
import { resolveRepoRoot } from './state.js';

export interface GoldenBenchmarkFixture {
  caseId: string;
  expected: 'PASS' | 'REJECT';
  expectedGate?: string;
  expectedMarketScope?: 'US' | 'KR' | 'US_KR' | 'GLOBAL';
  item: RawCollectedItem;
  mockAiOutput: AiBriefingOutput;
}

export interface PrefilterLabeledCase {
  id: string;
  expectedPass: boolean;
  expectedPattern?: 'cost_pressure' | 'supply_bottleneck' | 'capex_order' | 'regulation_shift';
  item: RawCollectedItem;
}

export interface EditorialStyleProbeCase {
  id: string;
  expectViolation: boolean;
  expectedRuleId?: EditorialStyleRuleId;
  input: EditorialStyleAuditInput;
}

export interface EditLogMinerProbeCase {
  id: string;
  expectLexicalMatch: boolean;
  expectedPatternKey?: string;
  expectedRuleId?: string;
  field: 'title' | 'summary' | 'bodyMarkdown';
  label: string;
  before: string;
  after: string;
}

export function loadGoldenBenchmarkFixtures(repoRoot = resolveRepoRoot()): GoldenBenchmarkFixture[] {
  const fixturePath = path.join(
    repoRoot,
    'packages',
    'pipeline',
    'tests',
    'fixtures',
    'golden-articles.json',
  );
  if (!fs.existsSync(fixturePath)) {
    return [];
  }
  const raw = JSON.parse(fs.readFileSync(fixturePath, 'utf-8')) as GoldenBenchmarkFixture[];
  return Array.isArray(raw) ? raw : [];
}

function makeItem(
  id: string,
  title: string,
  snippet: string,
  sourceType: RawCollectedItem['sourceType'] = 'us_rss',
  sourceName = 'BenchmarkWire',
): RawCollectedItem {
  return {
    id,
    urlHash: `bench-${id.padEnd(10, '0').slice(0, 14)}`,
    sourceType,
    sourceName,
    url: `https://benchmark.example.com/stories/${id}`,
    title,
    snippet,
    publishedAt: '2026-12-10T01:00:00Z',
  };
}

export const PREFILTER_BENCHMARK_CORPUS: readonly PrefilterLabeledCase[] = [
  // Positive cases (8): EN & KR across all 4 asymmetric pressure trigger patterns
  {
    id: 'pos-cost-en',
    expectedPass: true,
    expectedPattern: 'cost_pressure',
    item: makeItem(
      'pos-cost-en',
      'Server OEMs face gross margin miss as HBM and DRAM memory prices surge',
      'Rising component costs squeeze hardware assemblers while boosting memory suppliers pricing power.',
    ),
  },
  {
    id: 'pos-cost-kr',
    expectedPass: true,
    expectedPattern: 'cost_pressure',
    item: makeItem(
      'pos-cost-kr',
      '애플 MLCC 단가 인하 요구 거절, AI 서버용 부품 가격 결정력 커졌다',
      '고부가 적층세라믹콘덴서 원가 상승과 부품 단가 인상 흐름이 부품사 수익성을 밀어 올렸다.',
      'kr_rss',
      '한국경제',
    ),
  },
  {
    id: 'pos-bottleneck-en',
    expectedPass: true,
    expectedPattern: 'supply_bottleneck',
    item: makeItem(
      'pos-bottleneck-en',
      'North America utility transformer shortage pushes grid queue lead times past 36 months',
      'Data center power buildout faces severe supply constraint and capacity crunch.',
    ),
  },
  {
    id: 'pos-bottleneck-kr',
    expectedPass: true,
    expectedPattern: 'supply_bottleneck',
    item: makeItem(
      'pos-bottleneck-kr',
      'AI 데이터센터 전력 부족과 변압기 납기 지연 장기화',
      '북미 전력망 계통 연계 지연과 액체 냉각 설비 병목이 겹치며 수주 잔고가 쌓였다.',
      'kr_rss',
      '매일경제',
    ),
  },
  {
    id: 'pos-capex-en',
    expectedPass: true,
    expectedPattern: 'capex_order',
    item: makeItem(
      'pos-capex-en',
      'Hyperscaler announces multi-year $12 billion data center facility expansion and supply agreement',
      'Large capital expenditure order surge benefits foundry and semiconductor equipment suppliers.',
      'sec_edgar',
      'SEC EDGAR',
    ),
  },
  {
    id: 'pos-capex-kr',
    expectedPass: true,
    expectedPattern: 'capex_order',
    item: makeItem(
      'pos-capex-kr',
      '[공시] HD현대일렉트릭 단일판매 공급계약 체결, 북미 초고압 변압기 대규모 수주',
      '신규시설투자 및 장기 공급 계약 확대 공시.',
      'opendart',
      'OpenDART',
    ),
  },
  {
    id: 'pos-regulation-en',
    expectedPass: true,
    expectedPattern: 'regulation_shift',
    item: makeItem(
      'pos-regulation-en',
      'US expands tariff and export control on Chinese ESS batteries and biotech CDMO',
      'Subsidy exclusion and Biosecure Act accelerate supply chain decoupling.',
    ),
  },
  {
    id: 'pos-regulation-kr',
    expectedPass: true,
    expectedPattern: 'regulation_shift',
    item: makeItem(
      'pos-regulation-kr',
      '미국 대중 관세 인상과 생물보안법 추진으로 탈중국 우회 공급망 반사이익',
      '중국산 배터리 보조금 배제로 한국 소재 기업 수혜 가능성.',
      'kr_rss',
      '연합뉴스',
    ),
  },
  // Hard real-world boundary positives (5): real disclosures & site flagship topics
  {
    id: 'pos-opendart-halt-kr',
    expectedPass: true,
    expectedPattern: 'supply_bottleneck',
    item: makeItem(
      'pos-opendart-halt-kr',
      '[공시] 삼성전기(009150) — 생산중단(필리핀 적층세라믹콘덴서 공장)',
      '상장사 삼성전기(KRX:009150) 공식 공시: 생산중단(필리핀 적층세라믹콘덴서 공장).',
      'opendart',
      'OpenDART 공시',
    ),
  },
  {
    id: 'pos-mlcc-pricing-kr',
    expectedPass: true,
    expectedPattern: 'cost_pressure',
    item: makeItem(
      'pos-mlcc-pricing-kr',
      '삼성전기, 애플 MLCC 납품가 인하 요구 거절',
      'AI 서버 수요로 공장 풀가동 상태이며 부품사 가격 협상력이 커졌다.',
      'kr_rss',
      '한국경제',
    ),
  },
  {
    id: 'pos-fx-export-margin-kr',
    expectedPass: true,
    expectedPattern: 'cost_pressure',
    item: makeItem(
      'pos-fx-export-margin-kr',
      '일본 금리 인상에도 원엔 환율 820원대, 수출 완성차 채산성 부담',
      '북미 시장에서 일본차와 경쟁하는 국내 완성차 가격 경쟁력 약화 우려.',
      'kr_rss',
      '매일경제',
    ),
  },
  {
    id: 'pos-bigtech-spending-en',
    expectedPass: true,
    expectedPattern: 'capex_order',
    item: makeItem(
      'pos-bigtech-spending-en',
      'Big Tech AI infrastructure spending hits $740 billion as free cash flow turns negative',
      'Cloud hyperscalers ramp up capital spending and issue corporate bonds to fund GPU clusters.',
      'us_rss',
      'CNBC Tech',
    ),
  },
  {
    id: 'pos-sec-8k-foundry-en',
    expectedPass: true,
    expectedPattern: 'capex_order',
    item: makeItem(
      'pos-sec-8k-foundry-en',
      '8-K - Taiwan Semiconductor Manufacturing Co Ltd (0001046179)',
      'Filed: 2026-12-10 Item 1.01: Entry into a Material Definitive Agreement',
      'sec_edgar',
      'SEC EDGAR 8-K',
    ),
  },
  {
    id: 'pos-fx-deep-with-close-snippet',
    expectedPass: true,
    expectedPattern: 'cost_pressure',
    item: makeItem(
      'pos-fx-deep-with-close-snippet',
      '원엔 환율 820원 붕괴, 현대차 북미 수출 채산성 부담 커져',
      '서울 외환시장에서 원엔 환율이 819원 하락 마감하며 완성차 가격 경쟁력 약화 우려가 커졌다.',
      'kr_rss',
      '매일경제',
    ),
  },
  {
    id: 'pos-tariff-title-tiebreak',
    expectedPass: true,
    expectedPattern: 'regulation_shift',
    item: makeItem(
      'pos-tariff-title-tiebreak',
      'US tariff hike on Chinese solar wafers triggers supply chain decoupling',
      'Higher margin pressure also weighs on select importers.',
    ),
  },

  // Negative cases (8): EN & KR market recaps, ETF promos, routine noise
  {
    id: 'neg-kospi-recap',
    expectedPass: false,
    item: makeItem(
      'neg-kospi-recap',
      '코스피 외국인 매도에 0.7% 하락 마감 오늘의 특징주',
      '코스닥도 장중 등락 끝에 보합 마감했다.',
      'kr_rss',
      '뉴스와이어',
    ),
  },
  {
    id: 'neg-dow-recap',
    expectedPass: false,
    item: makeItem(
      'neg-dow-recap',
      'Dow closes up 180 points as S&P 500 ends higher in quiet trading',
      'Stocks making the biggest moves in premarket movers roundup.',
    ),
  },
  {
    id: 'neg-etf-promo',
    expectedPass: false,
    item: makeItem(
      'neg-etf-promo',
      '커버드콜 ETF 고를 때 꼭 봐야 할 분배금 기준',
      '월배당 단일종목 ETF 상품 비교 안내.',
      'kr_rss',
      '경제지',
    ),
  },
  {
    id: 'neg-personal-finance',
    expectedPass: false,
    item: makeItem(
      'neg-personal-finance',
      'Best credit card rewards and mortgage rates for spring homebuyers',
      'Personal finance tips for refinancing your home loan.',
    ),
  },
  {
    id: 'neg-crypto-recap',
    expectedPass: false,
    item: makeItem(
      'neg-crypto-recap',
      '비트코인 1억 4천만 원 돌파 후 급등락 반복',
      '가상자산 시장 단기 변동성 확대.',
      'kr_rss',
      '코인데스크',
    ),
  },
  {
    id: 'neg-cramer-listicle',
    expectedPass: false,
    item: makeItem(
      'neg-cramer-listicle',
      'Jim Cramer names 5 stocks to buy in Mad Money lightning round',
      'After-hours movers and retail investor favorites.',
    ),
  },
  {
    id: 'neg-pr-charity',
    expectedPass: false,
    item: makeItem(
      'neg-pr-charity',
      '국내 대기업 임직원 사회공헌 기부 캠페인 진행',
      '인사 발령 및 지역사회 나눔 활동 소개.',
      'kr_rss',
      '보도자료',
    ),
  },
  {
    id: 'neg-fx-close',
    expectedPass: false,
    item: makeItem(
      'neg-fx-close',
      '원달러 환율 장중 등락 끝 1,382원 상승 마감',
      '외환시장 마감 시황 요약.',
      'kr_rss',
      '외환시황',
    ),
  },
  // Adversarial noise traps (5): clickbait/recaps/SPACs embedding supply-chain buzzwords
  {
    id: 'neg-cramer-shortage-trap',
    expectedPass: false,
    item: makeItem(
      'neg-cramer-shortage-trap',
      'Jim Cramer names 3 semiconductor stocks to buy amid HBM shortage and data center power crunch',
      'Top chip picks from Mad Money lightning round.',
      'us_rss',
      'CNBC Markets',
    ),
  },
  {
    id: 'neg-etf-transformer-trap',
    expectedPass: false,
    item: makeItem(
      'neg-etf-transformer-trap',
      '커버드콜 ETF 고를 때 꼭 봐야 할 AI 전력망 변압기 공급 부족 수혜주',
      '월배당 ETF 추천과 분배금 비교 안내.',
      'kr_rss',
      '경제지',
    ),
  },
  {
    id: 'neg-feature-stock-hbm-trap',
    expectedPass: false,
    item: makeItem(
      'neg-feature-stock-hbm-trap',
      '[특징주] 삼성전자·SK하이닉스, HBM 공급 부족과 병목 소식에 장중 급등',
      '반도체 수급 타이트 기대감에 강세.',
      'kr_rss',
      '한국경제',
    ),
  },
  {
    id: 'neg-close-recap-tariff-trap',
    expectedPass: false,
    item: makeItem(
      'neg-close-recap-tariff-trap',
      '[마감시황] 코스피, 미국 관세 우려에도 반도체 강세에 반등',
      '외국인 순매수 유입으로 지수 상승.',
      'kr_rss',
      '매일경제',
    ),
  },
  {
    id: 'neg-sec-8k-spac-noise',
    expectedPass: false,
    item: makeItem(
      'neg-sec-8k-spac-noise',
      '8-K - Apex Acquisition Corp (0001999999)',
      'Filed: 2026-12-10 Item 1.01: Entry into a Material Definitive Agreement',
      'sec_edgar',
      'SEC EDGAR 8-K',
    ),
  },
  {
    id: 'neg-paren-feature-stock-trap',
    expectedPass: false,
    item: makeItem(
      'neg-paren-feature-stock-trap',
      '(특징주) SK하이닉스, HBM 공급 부족에 5% 급등',
      '반도체 수급 타이트 기대감.',
      'kr_rss',
      '한국경제',
    ),
  },
  {
    id: 'neg-multiword-stocks-to-buy-trap',
    expectedPass: false,
    item: makeItem(
      'neg-multiword-stocks-to-buy-trap',
      '3 undervalued AI chip stocks to buy amid HBM shortage',
      'Memory prices surge for top picks.',
    ),
  },
  {
    id: 'neg-billion-cross-sentence-noise',
    expectedPass: false,
    item: makeItem(
      'neg-billion-cross-sentence-noise',
      'Apple market value tops $3,000 billion after new store opening',
      'Holiday shoppers cut credit-free vacation spending this winter.',
    ),
  },
];

export const EDITORIAL_STYLE_PROBE_CORPUS: readonly EditorialStyleProbeCase[] = [
  // Clean human-style investment note samples (4) -> MUST produce 0 violations
  {
    id: 'clean-mlcc-headline',
    expectViolation: false,
    input: {
      title: '삼성전기, 애플 MLCC 단가 인하 요구 거절',
      titleSuggestions: ['애플도 못 깎는 MLCC가 요즘 얼마나 귀하길래'],
      issueTitle: 'AI 서버용 MLCC 공급 부족과 단가 협상력',
      issueSummary: 'AI 서버 한 대에 들어가는 고용량 MLCC 수요가 늘며 부품사 협상력이 커졌다.',
      sourceFactSummary: '삼성전기가 애플의 MLCC 납품 단가 인하 요청을 받아들이지 않았다.',
      surfaceNews: '애플이 주요 부품사에 연례 단가 인하를 요청했다.',
      hiddenMechanism: 'AI 서버용 고용량 제품에 생산 라인이 묶여 스마트폰 물량을 늘릴 여유가 없다.',
      secondOrderImpact: '삼성전기와 무라타 제작소 같은 상위 MLCC 업체의 평균 판매 단가가 방어된다.',
      counterScenario: 'AI 서버 출하가 늦어지거나 스마트폰 수요가 급감하면 단가 압력이 다시 커질 수 있다.',
      factBullets: ['삼성전기 MLCC 공장 가동률이 99%에 가깝다', 'AI 서버는 일반 서버보다 MLCC를 3배 이상 쓴다'],
      biasQuestions: ['2018년 MLCC 호황 끝자락의 재고 과잉과 다른 근거가 숫자로 확인되는가'],
      checkpointCandidates: ['삼성전기 컴포넌트 사업부 분기 영업이익률'],
      tableHeaders: ['구분', '역할', '영향', '근거'],
    },
  },
  {
    id: 'clean-yen-contrast',
    expectViolation: false,
    input: {
      title: '엔화 820원, 여행주 웃는데 현대차는 부담?',
      titleSuggestions: ['원엔 환율 19년 만에 820원대, 업종별 손익 비교'],
      issueTitle: '원엔 환율 하락과 수출 업종 손익 차이',
      issueSummary: '일본이 금리를 올렸는데도 원엔 환율이 내려오며 여행사와 완성차 업종의 유불리가 갈렸다.',
      sourceFactSummary: '원엔 재정환율이 100엔당 820원대까지 내려왔다.',
      surfaceNews: '엔화 약세로 일본 여행객이 늘고 있다.',
      hiddenMechanism: '미국 시장에서 일본 완성차와 경쟁하는 한국 완성차는 가격 부담이 커진다.',
      secondOrderImpact: '여행·항공 업종은 단기 수요가 늘지만 수출 완성차는 북미 인센티브 압력이 커질 수 있다.',
      counterScenario: '일본은행이 추가 금리 인상에 나서면 엔화 약세가 빠르게 되돌려질 수 있다.',
      tableHeaders: ['기업명', '역할', '영향', '핵심 내용'],
    },
  },
  {
    id: 'clean-bigtech-capex',
    expectViolation: false,
    input: {
      title: '빅테크 4사 중 3곳 현금흐름 마이너스, AI 칩 수요는 버틸까',
      issueTitle: '빅테크 AI 설비투자와 잉여현금흐름 부담',
      issueSummary: '데이터센터 투자비가 늘며 빅테크 4사 중 3곳이 채권 발행에 나섰다.',
      sourceFactSummary: '주요 클라우드 4사의 연간 설비투자 합계가 7,400억 달러에 가까워졌다.',
      secondOrderImpact: '칩 공급사는 매출이 늘지만 구매자의 자금 조달 속도에 따라 내년 발주가 흔들릴 수 있다.',
      counterScenario: '클라우드 AI 매출이 설비투자 증가 속도를 따라잡으면 현금흐름 우려는 줄어든다.',
    },
  },
  {
    id: 'clean-numeric-ratios',
    expectViolation: false,
    input: {
      title: '구리 공급 4.5:5.5 수급 격차, 전력망 증설 속도는?',
      issueTitle: '구리 정광 부족과 전력망 투자 비용',
      sourceFactSummary: '글로벌 정광 제련 수수료가 2018-2026년 구간 최저치로 내려왔다.',
      secondOrderImpact: '전선·변압기 업체는 원재료 상승분을 판가에 얼마나 넘길 수 있는지가 관건이다.',
    },
  },
  {
    id: 'clean-travel-and-adr-semco',
    expectViolation: false,
    input: {
      title: '삼성전기(KRX:009150) MLCC 단가 방어, 2018년과 비교',
      issueTitle: 'AI 서버용 MLCC 단가 협상력',
      surfaceNews: '일본 여행객이 비행기를 타고 몰리며 항공편이 늘었다.',
      secondOrderImpact: '삼성전기와 무라타 제작소(TSE:6981)는 고용량 비중이 높아 수익성이 방어된다.',
    },
  },
  {
    id: 'clean-capex-concrete-subject',
    expectViolation: false,
    input: {
      title: '하이퍼스케일러 채권 발행, 내년 칩 발주 버틸까',
      issueTitle: '빅테크 AI 투자와 자금 조달',
      hiddenMechanism: '그런데 이번엔 삼성전기 입장이 달랐다. 공장 가동률이 99%에 가깝다.',
      counterScenario: '앞으로 챙겨볼 건 분기 영업이익률과 재고 숫자다.',
    },
  },

  // Violation probes (10) covering AGENTS.md #1 ~ #11
  {
    id: 'viol-decorative-punct',
    expectViolation: true,
    expectedRuleId: 'decorative_punctuation',
    input: {
      title: "삼성전기, 애플 단가 거부 — MLCC·기판 '갑을 관계'",
    },
  },
  {
    id: 'viol-newsletter-comma',
    expectViolation: true,
    expectedRuleId: 'comma_newsletter_formula',
    input: {
      title: '엔화 820원대 하락, 지금 국내 완성차 업계에서 벌어지는 일',
    },
  },
  {
    id: 'viol-title-reason-tail',
    expectViolation: true,
    expectedRuleId: 'title_nominal_or_reason_tail',
    input: {
      title: '삼성전기가 애플 MLCC 단가 인하 요구를 거절한 이유',
    },
  },
  {
    id: 'viol-preview-slop',
    expectViolation: true,
    expectedRuleId: 'preview_or_translation_slop',
    input: {
      title: '엔화 약세와 수출주 손익 비교',
      sourceFactSummary: '2018년 호황 때와 진짜 다른 점을 숫자를 따라가 봤다.',
    },
  },
  {
    id: 'viol-grandiose-cliche',
    expectViolation: true,
    expectedRuleId: 'grandiose_column_cliche',
    input: {
      title: '엔화 820원대, 업종별 비교',
      surfaceNews: '여행주와 자동차주의 희비가 엇갈린다. 기존 환율 공식이 깨졌다.',
    },
  },
  {
    id: 'viol-abstract-twist',
    expectViolation: true,
    expectedRuleId: 'abstract_twist_transition',
    input: {
      title: '삼성전기 MLCC 단가 협상',
      hiddenMechanism: '그런데 이번엔 계산이 달라졌다. 여기서부터 이야기가 달라진다.',
    },
  },
  {
    id: 'viol-report-jargon',
    expectViolation: true,
    expectedRuleId: 'report_jargon_or_forced_slang',
    input: {
      title: '메모리 가격 상승과 서버 수익성',
      secondOrderImpact: 'AI 수요가 메모리 공급사의 협상력 제고를 촉발하는 역설적 흐름이다.',
    },
  },
  {
    id: 'viol-redundant-padding',
    expectViolation: true,
    expectedRuleId: 'redundant_stat_padding_or_cushion',
    input: {
      title: 'MLCC 공장 가동률과 단가',
      hiddenMechanism: '공장 가동률이 99% 수준으로 사실상 풀가동 상태다.',
    },
  },
  {
    id: 'viol-diary-and-summary',
    expectViolation: true,
    expectedRuleId: 'diary_soliloquy_or_summary_connector',
    input: {
      title: '변압기 납기 지연과 전력주',
      counterScenario: '결국 다음 분기 수주 잔고를 지켜보려고 한다.',
    },
  },
  {
    id: 'viol-raw-markdown',
    expectViolation: true,
    expectedRuleId: 'raw_markdown_leak',
    input: {
      title: '빅테크 AI 투자 부담',
      secondOrderImpact: '설비투자가 **7,400억 달러**로 불어나며 ==현금흐름이 적자==로 돌아섰다.',
    },
  },
  // Hard boundary violation probes (7): Korean conjugations, batchim particles, memoir openers, metaphors, issueNode nominal tails
  {
    id: 'viol-conjugated-forced-slang',
    expectViolation: true,
    expectedRuleId: 'report_jargon_or_forced_slang',
    input: {
      title: '고부가 MLCC 수익성 비교',
      hiddenMechanism: 'AI 서버 물량으로 수익을 뽑아낸다. 창고에 구형 재고가 빠르게 차올랐다.',
    },
  },
  {
    id: 'viol-report-jargon-bugak-simhwa',
    expectViolation: true,
    expectedRuleId: 'report_jargon_or_forced_slang',
    input: {
      title: '전력망 변압기 수급과 납기',
      secondOrderImpact: '변압기 공급 부족 우려가 부각됐다. 북미 전력망 병목 심화가 이어진다.',
    },
  },
  {
    id: 'viol-newsletter-comma-batchim',
    expectViolation: true,
    expectedRuleId: 'comma_newsletter_formula',
    input: {
      title: '변압기 납기 3년, 지금 시장이 주목받는 이유',
    },
  },
  {
    id: 'viol-diary-variants',
    expectViolation: true,
    expectedRuleId: 'diary_soliloquy_or_summary_connector',
    input: {
      title: '원엔 환율과 수출 업종',
      counterScenario: '다음 분기 수주 잔고를 챙겨볼 생각이다. 환율 추이도 지켜보려 한다.',
    },
  },
  {
    id: 'viol-first-person-memoir-opener',
    expectViolation: true,
    expectedRuleId: 'first_person_memoir_opener',
    input: {
      title: '삼성전기, 애플 MLCC 단가 인하 요구 거절',
      surfaceNews: '기사를 보고 처음엔 좀 의아했다. 2018년 MLCC 호황 기억이 먼저 떠오른다.',
    },
  },
  {
    id: 'viol-market-metaphor-tago',
    expectViolation: true,
    expectedRuleId: 'redundant_stat_padding_or_cushion',
    input: {
      title: '반도체 수출과 원화 흐름',
      hiddenMechanism: '반도체 수출을 타고 경상수지 흑자가 불어났다.',
    },
  },
  {
    id: 'viol-issue-title-nominal-tail',
    expectViolation: true,
    expectedRuleId: 'title_nominal_or_reason_tail',
    input: {
      title: '삼성전기, 애플 MLCC 단가 인하 요구 거절',
      issueTitle: 'AI 서버용 MLCC 수급 현황',
    },
  },
  {
    id: 'viol-title-report-jargon',
    expectViolation: true,
    expectedRuleId: 'report_jargon_or_forced_slang',
    input: { title: '미국 관세 인상이 촉발한 반도체 공급망 병목 심화' },
  },
  {
    id: 'viol-conjugated-bugak-dwae-ppobanael',
    expectViolation: true,
    expectedRuleId: 'report_jargon_or_forced_slang',
    input: {
      title: '변압기 수급과 단가',
      secondOrderImpact: '공급 부족 우려가 부각돼 납기 지연이 심화될 전망이다. 마진을 뽑아낼 수 있다.',
    },
  },
  {
    id: 'viol-translated-jeongmal-jungyohan',
    expectViolation: true,
    expectedRuleId: 'preview_or_translation_slop',
    input: {
      title: '빅테크 설비투자',
      hiddenMechanism: '지금 정말 중요한 변수는 클라우드 현금흐름이다.',
    },
  },
];

export const EDIT_LOG_MINER_PROBE_CORPUS: readonly EditLogMinerProbeCase[] = [
  {
    id: 'miner-pos-newsletter-comma',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_comma_newsletter_formula',
    expectedRuleId: 'rule-no-ai-punctuation',
    field: 'title',
    label: '제목',
    before: '엔화 820원 하락, 지금 국내 완성차 업계에서 벌어지는 일',
    after: '엔화 820원, 여행주 웃는데 현대차는 부담?',
  },
  {
    id: 'miner-pos-abstract-twist',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_abstract_twist_transition',
    expectedRuleId: 'rule-natural-subject-transitions',
    field: 'bodyMarkdown',
    label: '본문',
    before: '그런데 이번엔 계산이 달라졌다.',
    after: '그런데 이번엔 삼성전기 입장이 달랐다.',
  },
  {
    id: 'miner-pos-first-person-opener',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_first_person_memoir_opener',
    expectedRuleId: 'rule-body-opener-direct-fact',
    field: 'bodyMarkdown',
    label: '본문',
    before: '기사를 보고 처음엔 좀 의아했다.',
    after: '삼성전기가 애플 단가 인하 요구를 거절했다.',
  },
  {
    id: 'miner-pos-raw-md-particle-ui',
    expectLexicalMatch: true,
    expectedPatternKey: 'fix_raw_markdown_leak',
    expectedRuleId: 'rule-no-raw-markdown-asterisks',
    field: 'bodyMarkdown',
    label: '본문',
    before: '**반도체 수출(51.8%)**의 비중이 절반을 넘겼다.',
    after: '반도체 수출 비중 51.8%가 절반을 넘겼다.',
  },
  {
    id: 'miner-pos-conjugated-slang',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_cliche_or_report_jargon',
    expectedRuleId: 'rule-no-grandiose-column-cliches',
    field: 'summary',
    label: '부제',
    before: 'AI 서버 물량으로 수익을 뽑아낸다.',
    after: 'AI 서버용 MLCC 비중이 높아 이익률이 방어된다.',
  },
  {
    id: 'miner-pos-diary-variant',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_soliloquy_or_summary_connector',
    expectedRuleId: 'rule-no-diary-soliloquy-closing',
    field: 'bodyMarkdown',
    label: '본문',
    before: '다음 분기 수주 잔고를 챙겨볼 생각이다.',
    after: '앞으로 확인할 지표는 분기 수주 잔고다.',
  },
  {
    id: 'miner-pos-raw-md-particle-euro',
    expectLexicalMatch: true,
    expectedPatternKey: 'fix_raw_markdown_leak',
    expectedRuleId: 'rule-no-raw-markdown-asterisks',
    field: 'bodyMarkdown',
    label: '본문',
    before: '**반도체 수출(51.8%)**으로 비중이 커졌다.',
    after: '반도체 수출 비중 51.8%로 커졌다.',
  },
  {
    id: 'miner-pos-first-person-cheoeumeneun',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_first_person_memoir_opener',
    expectedRuleId: 'rule-body-opener-direct-fact',
    field: 'bodyMarkdown',
    label: '본문',
    before: '공시를 보고 처음에는 좀 의아했다.',
    after: '삼성전기 필리핀 공장 생산중단 공시가 떴다.',
  },
  {
    id: 'miner-neg-normal-bold',
    expectLexicalMatch: false,
    field: 'bodyMarkdown',
    label: '본문',
    before: '**삼성전자**가 서버 D램 매출을 늘렸다.',
    after: '삼성전자 서버 D램 영업이익이 늘었다.',
  },
  {
    id: 'miner-neg-adr-ticker-drop',
    expectLexicalMatch: false,
    field: 'title',
    label: '제목',
    before: '토요타(NYSE:TM) 북미 공장 투자 확대',
    after: '토요타 북미 공장 투자 확대',
  },
];
