import {
  computeDependentTrapLoss,
  computeFifoVsMovingAverageCase,
  formatKrwPrecise,
} from '../../lib/scenarios/calculations.js';
import type { UtilityScenario } from '../../lib/scenarios/types.js';

// Scenario 4: 선입선출 vs 이동평균 100주 부분 매도 (환율 1,400원 고정)
const fifoVsAvg = computeFifoVsMovingAverageCase({
  usdKrwRate: 1_400,
  tranches: [
    { priceUsd: 100, shares: 100 },
    { priceUsd: 150, shares: 100 },
    { priceUsd: 200, shares: 100 },
  ],
  sellPriceUsd: 200,
  sellShares: 100,
});

// Scenario 5: 자녀 해외주식 수익 180만 원 연말정산 부양가족 함정 (부모 과표 24% 구간, 1자녀)
const trap180m = computeDependentTrapLoss({
  realizedGainKrw: 1_800_000,
  harvestableLossKrw: 0,
  parentMarginalNationalRatePct: 24,
  childCount: 1,
});
const trap100mSafe = computeDependentTrapLoss({
  realizedGainKrw: 1_000_000,
  harvestableLossKrw: 0,
  parentMarginalNationalRatePct: 24,
  childCount: 1,
});
const trap180mLowBracket = computeDependentTrapLoss({
  realizedGainKrw: 1_800_000,
  harvestableLossKrw: 0,
  parentMarginalNationalRatePct: 15,
  childCount: 1,
});
const trap180mHighBracket = computeDependentTrapLoss({
  realizedGainKrw: 1_800_000,
  harvestableLossKrw: 0,
  parentMarginalNationalRatePct: 35,
  childCount: 1,
});

export const DEPENDENT_AND_FIFO_SCENARIOS: readonly UtilityScenario[] = [
  {
    slug: 'us-stock-tax-fifo-vs-moving-average',
    canonicalPath: '/tools/scenarios/us-stock-tax-fifo-vs-moving-average',
    category: 'acquisition_dependent',
    title: '선입선출 vs 이동평균 100주 부분 매도 253만 원과 99만 원 차이',
    seoTitle: '해외주식 선입선출 vs 이동평균 세금 차이, 100주 매도 253만 원 대 99만 원',
    summary:
      '같은 미국주식을 100달러, 150달러, 200달러에 나눠 산 뒤 100주만 팔면 증권사 계산 방식에 따라 당해 양도세가 154만 원 갈린다.',
    seoDescription:
      '해외주식 취득가 산정 방식 선입선출법(FIFO) 253만 원과 이동평균법 99만 원의 154만 원 세금 격차, 주요 증권사별 방식과 전량 매도 합계 비교입니다.',
    asOf: '2026-12-25',
    calculatorHref: '/tools/us-stock-tax?gain=1400&loss=0',
    calculatorLabel: '선입선출 차익 1,400만 원으로 양도세 계산하기',
    calculatorName: '해외주식 양도소득세 계산기',
    keyMetrics: [
      {
        label: '선입선출(FIFO) 당해 세금',
        value: formatKrwPrecise(fifoVsAvg.fifoPartialTaxKrw),
        detail: `100달러 물량 먼저 매도 · 차익 ${formatKrwPrecise(fifoVsAvg.fifoPartialGainKrw)}`,
        tone: 'pressure',
      },
      {
        label: '이동평균법 당해 세금',
        value: formatKrwPrecise(fifoVsAvg.movingAvgPartialTaxKrw),
        detail: `평균단가 ${fifoVsAvg.averagePriceUsd}달러 적용 · 차익 ${formatKrwPrecise(fifoVsAvg.movingAvgPartialGainKrw)}`,
        tone: 'benefit',
      },
      {
        label: '당해연도 세금 격차',
        value: formatKrwPrecise(fifoVsAvg.partialYearTaxDiffKrw),
        detail: `300주 전량 매도 시 총세금 ${formatKrwPrecise(fifoVsAvg.fullSaleTaxKrw)}으로 동일`,
        tone: 'accent',
      },
    ],
    comparisonTable: {
      caption: '100달러·150달러·200달러 각 100주 매수 후 200달러에서 100주 부분 매도 비교 (환율 1,400원)',
      headers: ['산정 방식', '적용 매수단가', '취득원가', '양도차익', '예상 양도세'],
      rows: [
        [
          '선입선출법 (100주 부분 매도)',
          '100달러 (최초 매수분)',
          formatKrwPrecise(fifoVsAvg.fifoPartialCostKrw),
          formatKrwPrecise(fifoVsAvg.fifoPartialGainKrw),
          formatKrwPrecise(fifoVsAvg.fifoPartialTaxKrw),
        ],
        [
          '이동평균법 (100주 부분 매도)',
          `${fifoVsAvg.averagePriceUsd}달러 (전체 평균)`,
          formatKrwPrecise(fifoVsAvg.movingAvgPartialCostKrw),
          formatKrwPrecise(fifoVsAvg.movingAvgPartialGainKrw),
          formatKrwPrecise(fifoVsAvg.movingAvgPartialTaxKrw),
        ],
        [
          '남은 200주 추후 매도 (선입선출)',
          '150달러·200달러',
          '4,900만 원',
          '700만 원',
          '99만 원 (별도 연도 250만 공제 시)',
        ],
        [
          '남은 200주 추후 매도 (이동평균)',
          '150달러 평균 유지',
          '4,200만 원',
          '1,400만 원',
          '253만 원 (별도 연도 250만 공제 시)',
        ],
        [
          '300주 한 해 전량 매도 (공통)',
          '총 원가 6,300만 원',
          formatKrwPrecise(fifoVsAvg.totalCostKrw),
          formatKrwPrecise(fifoVsAvg.fullSaleGainKrw),
          formatKrwPrecise(fifoVsAvg.fullSaleTaxKrw),
        ],
      ],
    },
    boundaryHeading: '우상향 적립식 부분 매도에서 154만 원 현금 흐름이 갈리는 원리',
    boundaryParagraphs: [
      '같은 날 같은 가격에 미국주식을 100주 팔았는데도 사용하는 증권사 화면에 뜨는 예상 양도세가 두 배 넘게 차이 나는 경우가 흔하다. 소득세법은 먼저 산 주식이 먼저 팔린다고 보는 선입선출법(FIFO)을 원칙으로 두되, 납세자가 이동평균법을 계속 적용해 신고하는 것도 인정한다. 키움·미래에셋·KB·신한투자증권 등은 선입선출을, 삼성·한국투자·토스증권 등은 이동평균을 기본 계산에 쓰며 NH투자증권처럼 선택을 지원하는 곳도 있다.',
      '주가가 100달러에서 150달러, 200달러로 꾸준히 오른 종목을 200달러에서 100주만 일부 매도하면 차이가 또렷하다. 선입선출은 가장 싸게 샀던 100달러 물량이 먼저 팔린 것으로 잡아 양도차익이 1,400만 원(세금 253만 원)이 된다. 반대로 이동평균은 300주 평균단가 150달러를 적용해 차익이 700만 원(세금 99만 원)으로 절반 줄어든다.',
      '주의할 점은 두 방식이 총 세금을 영구적으로 줄여주지는 않는다는 사실이다. 300주를 모두 팔아 치우면 양쪽 모두 총 차익 2,100만 원(한 해 전량 매도 시 407만 원)으로 끝난다. 다만 장기 적립 투자자가 해마다 250만 원 비과세 한도 안쪽에서 생활비나 리밸런싱 자금을 조금씩 꺼내 쓸 때는 이동평균 쪽이 당해 과세 차익을 천천히 나눠 인식해 현금을 더 오래 굴릴 수 있다.',
    ],
    checkpoints: [
      {
        title: '해마다 유리한 방식으로 갈아타기 금지 (계속성 원칙)',
        detail:
          '한 번 이동평균법이나 선입선출법을 선택해 신고했다면 특별한 사유 없이 다음 해에 다른 방식으로 바꿀 수 없다. 여러 증권사를 동시에 쓸 때도 전체 해외계좌 합산 신고 시 적용 방식을 일관되게 맞춰야 수정신고 시비를 피한다.',
      },
      {
        title: '하락장 물타기 뒤 부분 매도는 선입선출이 유리할 수 있음',
        detail:
          '200달러에 처음 샀다가 100달러에 추가 매수한 뒤 150달러에서 100주를 팔면 선입선출은 200달러 고점 물량이 먼저 팔려 손실이 잡히고, 이동평균은 150달러 본전 처리된다. 주가 궤적에 따라 유불리가 뒤집힌다.',
      },
      {
        title: '증권사 변경 대체입고 시 취득가 누락 여부 점검',
        detail:
          '타사 대체입고로 해외주식을 옮길 때 원래 매수단가와 결제일 환율 정보가 제대로 넘어오지 않으면 입고일 종가가 취득가로 잘못 잡힐 수 있다. 대체 완료 후 증권사 잔고 화면의 평균단가와 매매내역서를 꼭 대조한다.',
      },
    ],
    faqs: [
      {
        question: '선입선출 증권사와 이동평균 증권사 두 곳을 같이 쓰면 5월 신고는 어떻게 하나요?',
        answer:
          '두 증권사에서 양도소득세 계산내역서를 모두 내려받아 하나의 기준으로 합산 신고해야 한다. 증권사 무료 대행 서비스는 보통 자사 거래분만 자동 집계하거나 타사 내역을 합산할 때 자사 기준에 맞춰 재계산하므로, 4월 대행 신청 전 타사 합산 지원 여부를 확인해야 한다.',
      },
      {
        question: '같은 종목을 전량 매도할 때도 증권사별 세금 차이가 생기나요?',
        answer:
          '한 해 안에 보유 수량 전부를 팔아 잔고가 0주가 되면 선입선출과 이동평균의 총 취득원가가 완전히 같아져 양도차익과 세금이 1원도 다르지 않다. 환전 시점 차이에 따른 소폭 수수료 외에는 세금 격차가 없다.',
      },
      {
        question: '연말에 250만 원 비과세만 딱 맞춰 팔 때는 어느 방식이 편한가요?',
        answer:
          '이동평균 방식은 증권사 앱에 표시되는 평균단가와 세금 계산 단가가 일치해 매도 수량을 역산하기 직관적이다. 선입선출 증권사를 쓴다면 앱의 평균단가가 아니라 최초 매수 건별 단가와 당시 환율을 확인해 수량을 정해야 250만 원 초과 실수를 막는다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 소득세법 시행령 제162조의2 취득가액 산정',
        url: 'https://www.law.go.kr/법령/소득세법시행령/제162조의2',
        note: '주식 양도 시 선입선출법 원칙 및 이동평균법 계속 적용 인정 규정',
      },
      {
        name: '국세청 국외주식 양도소득세 신고 안내',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2312&cntntsId=7711',
        note: '복수 증권사 합산 신고 및 납세자 1인당 연 250만 원 기본공제 적용 기준',
      },
    ],
    siblingSlugs: [
      'us-stock-tax-gain-10m',
      'us-stock-tax-gain-5m',
      'us-stock-tax-gain-30m',
    ],
    relatedBriefingSlug: 'us-stock-tax-fifo-vs-moving-average-brokers',
    relatedBriefingTitle: '증권사별 선입선출과 이동평균 해외주식 양도세 비교',
  },
  {
    slug: 'dependent-1m-child-180m-trap',
    canonicalPath: '/tools/scenarios/dependent-1m-child-180m-trap',
    category: 'acquisition_dependent',
    title: '자녀 해외주식 수익 180만 원 연말정산 탈락 손실과 예외 공제',
    seoTitle: '자녀 해외주식 수익 180만 원, 양도세 0원인데 연말정산 64만 6,000원 손실 함정',
    summary:
      '자녀 계좌에서 180만 원 수익을 확정하면 양도세는 0원이지만 연말정산 부양가족 기준 100만 원을 넘어 부모 세금이 최소 64만 6,000원 늘어난다.',
    seoDescription:
      '자녀 해외주식 양도차익 180만 원 실현 시 부모 한계세율 24% 기준 기본공제와 자녀세액공제 상실액 64만 6,000원, 살아남는 의료비와 대학등록금 예외 공제를 정리했습니다.',
    asOf: '2026-12-25',
    calculatorHref: '/tools/dependent-1m-check?rel=child&child_count=1&gain=180&loss=0&bracket=24',
    calculatorLabel: '자녀 수익 180만 원 부양가족 판정기 열기',
    calculatorName: '연말정산 부양가족 100만 원 판정기',
    keyMetrics: [
      {
        label: '자녀 양도소득세',
        value: formatKrwPrecise(trap180m.cgtPayableKrw),
        detail: `100만 원 초과분 절세 이득은 ${formatKrwPrecise(trap180m.marginalCgtSavedOver1mKrw)}뿐`,
        tone: 'neutral',
      },
      {
        label: '부모 연말정산 최소 추가세',
        value: formatKrwPrecise(trap180m.totalMinYearEndLossKrw),
        detail: `기본공제 ${formatKrwPrecise(trap180m.basicDeductionTaxLossKrw)} + 자녀공제 ${formatKrwPrecise(trap180m.childCreditTaxLossKrw)} (26.4% 구간)`,
        tone: 'pressure',
      },
      {
        label: '가구 순손실 및 필요 손절',
        value: formatKrwPrecise(trap180m.netHouseholdLossKrw),
        detail: `연내 손실 ${formatKrwPrecise(trap180m.requiredLossHarvestKrw)} 상계 시 공제 복원`,
        tone: 'accent',
      },
    ],
    comparisonTable: {
      caption: '자녀 해외주식 순매매차익 180만 원 확정 시 부모 과세표준 구간별 연말정산 손실 (1자녀 기준)',
      headers: ['부모 과세표준 (지방세 포함 세율)', '자녀 양도세', '기본공제 상실', '자녀세액공제 상실', '최소 추가 세부담'],
      rows: [
        [
          '자녀 수익 100만 원 이하 유지 (기준)',
          formatKrwPrecise(trap100mSafe.cgtPayableKrw),
          '0원',
          '0원',
          formatKrwPrecise(trap100mSafe.totalMinYearEndLossKrw),
        ],
        [
          '과표 1,400만~5,000만 (16.5%)',
          '0원',
          formatKrwPrecise(trap180mLowBracket.basicDeductionTaxLossKrw),
          formatKrwPrecise(trap180mLowBracket.childCreditTaxLossKrw),
          formatKrwPrecise(trap180mLowBracket.totalMinYearEndLossKrw),
        ],
        [
          '과표 5,000만~8,800만 (26.4%)',
          '0원',
          formatKrwPrecise(trap180m.basicDeductionTaxLossKrw),
          formatKrwPrecise(trap180m.childCreditTaxLossKrw),
          formatKrwPrecise(trap180m.totalMinYearEndLossKrw),
        ],
        [
          '과표 8,800만~1.5억 (38.5%)',
          '0원',
          formatKrwPrecise(trap180mHighBracket.basicDeductionTaxLossKrw),
          formatKrwPrecise(trap180mHighBracket.childCreditTaxLossKrw),
          formatKrwPrecise(trap180mHighBracket.totalMinYearEndLossKrw),
        ],
      ],
    },
    boundaryHeading: '양도세 0원 구간 100만~250만 원에서 왜 손해가 커지는가',
    boundaryParagraphs: [
      '미성년자나 대학생 자녀 계좌로 미국주식을 굴리는 부모가 가장 많이 빠지는 구간이 연간 실현수익 100만 원 초과 250만 원 이하 구간이다. 해외주식 양도세 기본공제가 250만 원이라 180만 원을 벌어도 자녀가 낼 양도세는 0원이지만, 연말정산 인적공제 요건인 연간 소득금액 100만 원은 250만 원 공제를 빼기 전 순양도차익으로 계산한다.',
      `숫자를 뒤집어 보면 불균형이 크다. 수익을 100만 원에서 180만 원으로 80만 원 더 실현해 아낀 양도세는 최대 ${formatKrwPrecise(trap180m.marginalCgtSavedOver1mKrw)}(80만 원 × 22%)에 불과하다. 반면 부모 과세표준이 5,000만~8,800만 원(지방소득세 포함 26.4%)이라면 기본공제 150만 원 상실로 ${formatKrwPrecise(trap180m.basicDeductionTaxLossKrw)}, 자녀세액공제(만 8~20세 1명 ${formatKrwPrecise(trap180m.childCreditTaxLossKrw)}) 상실로 총 ${formatKrwPrecise(trap180m.totalMinYearEndLossKrw)}의 세금이 즉시 늘어난다. 여기에 자녀 명의 체크카드 사용액, 보장성 보험료, 초중고 학원·교육비 공제까지 한꺼번에 빠진다.`,
      '이미 180만 원을 실현했다면 연말 결제 마감일 전에 자녀 계좌의 평가손실 종목을 최소 80만 원 이상 매도해 연간 순매매차익을 100만 원 이하로 끌어내리는 것이 가장 빠른 해법이다. 만약 연말이 이미 지나 부양가족에서 탈락했더라도 예외적으로 살아남는 공제 항목 두 가지는 꼭 챙겨야 한다.',
    ],
    checkpoints: [
      {
        title: '부양가족 탈락해도 살아남는 예외 공제 ① 의료비 세액공제',
        detail:
          '자녀가 해외주식 수익으로 소득 100만 원을 넘겨 기본공제 대상에서 빠져도, 부모가 실제 지출한 자녀 병원비와 약값은 소득·나이 요건 제한 없이 의료비 세액공제를 받을 수 있다.',
      },
      {
        title: '부양가족 탈락해도 살아남는 예외 공제 ② 대학생 등록금과 장애인 특수교육비',
        detail:
          '초중고 교육비는 소득 100만 원 초과 시 탈락하지만, 대학생 자녀 등록금 교육비 세액공제(연 900만 원 한도 15%)와 장애인 특수교육비는 예외 조항에 따라 공제를 유지할 수 있으므로 증빙을 누락하지 않아야 한다.',
      },
      {
        title: '미성년 자녀 증여 2,000만 원 한도와 주식 대체 증여 1년 이월과세',
        detail:
          '미성년 자녀에게는 10년 합산 2,000만 원(성년 5,000만 원)까지 증여세가 없다. 현금을 증여해 자녀가 직접 미국주식을 사면 이월과세가 없지만, 부모가 들고 있던 해외주식을 그대로 대체 증여하면 2025년 시행 직계존비속 1년 이월과세가 적용된다.',
      },
    ],
    faqs: [
      {
        question: '자녀가 미국주식을 팔지 않고 들고만 있는데 평가이익이 300만 원이면 연말정산에서 탈락하나요?',
        answer:
          '탈락하지 않는다. 매도하지 않은 평가이익은 소득금액에 잡히지 않는다. 다만 보유 중인 미국주식이나 ETF에서 받은 연간 배당금과 예금 이자 합계가 다른 종합소득과 합쳐 100만 원을 넘지 않는지 확인해야 한다(국내외 분리과세 이자·배당은 2,000만 원 이하일 때 부양가족 소득금액에서 제외되나 미국 원천징수 후 국내 미원천징수 배당 합산 여부는 증권사 원천징수 처리 확인 필요).',
      },
      {
        question: '자녀가 둘인데 첫째만 해외주식 수익이 180만 원이면 둘째 공제도 같이 없어지나요?',
        answer:
          '아니다. 첫째만 부양가족 기본공제와 자녀세액공제 대상에서 빠지고 둘째는 그대로 유지된다. 다만 2자녀 기준 55만 원이던 자녀세액공제가 1자녀 기준 25만 원으로 줄어들어 감소 폭이 30만 원(지방세 포함 33만 원)으로 더 커진다.',
      },
      {
        question: '배우자 계좌에서 해외주식 수익 180만 원이 났을 때도 똑같이 탈락하나요?',
        answer:
          '그렇다. 배우자 역시 연간 소득금액 합계 100만 원 기준이 동일하게 적용된다. 배우자 해외주식 양도차익이 100만 원을 1원이라도 넘기면 배우자 기본공제 150만 원과 배우자 신용카드·보험료 공제에서 제외된다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 소득세법 제50조 기본공제',
        url: 'https://www.law.go.kr/법령/소득세법/제50조',
        note: '연간 소득금액 합계액 100만 원 이하 부양가족 기본공제 요건',
      },
      {
        name: '국세청 연말정산 안내 (인적공제 및 의료비·교육비 예외)',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=6591&cntntsId=7870',
        note: '양도소득금액 100만 원 기준 및 부양가족 탈락 시 의료비 예외 공제 안내',
      },
    ],
    siblingSlugs: [
      'us-stock-tax-gain-5m',
      'us-stock-tax-gain-30m',
      'us-stock-tax-fifo-vs-moving-average',
    ],
    relatedBriefingSlug: 'us-stock-dependent-1m-deduction-minor-gift',
    relatedBriefingTitle: '자녀 해외주식 수익 150만 원, 양도세 0원인데 연말정산 탈락',
  },
];
