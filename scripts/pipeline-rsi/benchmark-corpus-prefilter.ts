import type { RawCollectedItem } from '../../packages/pipeline/src/collectors/types.js';

export interface PrefilterLabeledCase {
  id: string;
  expectedPass: boolean;
  expectedPattern?: 'cost_pressure' | 'supply_bottleneck' | 'capex_order' | 'regulation_shift';
  item: RawCollectedItem;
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
