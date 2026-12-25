import {
  calculateSimpleUsStockTax,
  computeUsStockYearEndCutoff,
  formatKrwPrecise,
} from '../../lib/scenarios/calculations.js';
import type { UtilityScenario } from '../../lib/scenarios/types.js';

const cutoff2026 = computeUsStockYearEndCutoff(2026);

// Scenario 1: 500만 원 수익 & 2년 분할 익절
const gain5mBase = calculateSimpleUsStockTax({
  grossGainKrw: 5_000_000,
  harvestableLossKrw: 0,
  enableTlh: false,
  enableTwoYearSplit: false,
  enableSpouseGift: false,
});
const gain5mSplit = calculateSimpleUsStockTax({
  grossGainKrw: 5_000_000,
  harvestableLossKrw: 0,
  enableTlh: false,
  enableTwoYearSplit: true,
  enableSpouseGift: false,
});

// Scenario 2: 1,000만 원 수익 & 300만 원 손익통산
const gain10mBase = calculateSimpleUsStockTax({
  grossGainKrw: 10_000_000,
  harvestableLossKrw: 0,
  enableTlh: false,
  enableTwoYearSplit: false,
  enableSpouseGift: false,
});
const gain10mTlh = calculateSimpleUsStockTax({
  grossGainKrw: 10_000_000,
  harvestableLossKrw: 3_000_000,
  enableTlh: true,
  enableTwoYearSplit: false,
  enableSpouseGift: false,
});
const gain10mTlhSplit = calculateSimpleUsStockTax({
  grossGainKrw: 10_000_000,
  harvestableLossKrw: 3_000_000,
  enableTlh: true,
  enableTwoYearSplit: true,
  enableSpouseGift: false,
});
const gain10mFullOffset = calculateSimpleUsStockTax({
  grossGainKrw: 10_000_000,
  harvestableLossKrw: 7_500_000,
  enableTlh: true,
  enableTwoYearSplit: false,
  enableSpouseGift: false,
});

// Scenario 3: 3,000만 원 수익 & 배우자 증여 절세 (원금 4,500만 + 차익 3,000만 = 시세 7,500만 기준)
const gain30mBase = calculateSimpleUsStockTax({
  grossGainKrw: 30_000_000,
  harvestableLossKrw: 0,
  enableTlh: false,
  enableTwoYearSplit: false,
  enableSpouseGift: false,
});
const gain30mSplit = calculateSimpleUsStockTax({
  grossGainKrw: 30_000_000,
  harvestableLossKrw: 0,
  enableTlh: false,
  enableTwoYearSplit: true,
  enableSpouseGift: false,
});
const gain30mGift = calculateSimpleUsStockTax({
  grossGainKrw: 30_000_000,
  harvestableLossKrw: 0,
  enableTlh: false,
  enableTwoYearSplit: false,
  enableSpouseGift: true,
  giftMarketValueKrw: 75_000_000,
});
const gain30mGiftUp20 = calculateSimpleUsStockTax({
  grossGainKrw: 15_000_000, // 7,500만 -> 9,000만(+20%) 증여 후 신규 차익 1,500만
  harvestableLossKrw: 0,
  enableTlh: false,
  enableTwoYearSplit: false,
  enableSpouseGift: false,
});
const gain30mHoldUp20NoGift = calculateSimpleUsStockTax({
  grossGainKrw: 45_000_000, // 원금 4,500만 -> 9,000만(+20%) 미증여 차익 4,500만
  harvestableLossKrw: 0,
  enableTlh: false,
  enableTwoYearSplit: false,
  enableSpouseGift: false,
});

export const US_STOCK_TAX_SCENARIOS: readonly UtilityScenario[] = [
  {
    slug: 'us-stock-tax-gain-5m',
    canonicalPath: '/tools/scenarios/us-stock-tax-gain-5m',
    category: 'us_stock_tax',
    title: '해외주식 수익 500만 원 양도세 계산과 2년 분할 익절',
    seoTitle: '해외주식 수익 500만 원 양도세 55만 원, 2년 분할 매도로 0원 만드는 조건',
    summary:
      '미국주식 차익 500만 원을 한 해에 팔면 55만 원을 내지만 연말과 연초로 절반씩 나누면 세금이 0원이 된다.',
    seoDescription:
      '해외주식 양도차익 500만 원 기준 기본공제 250만 원 적용 세액 55만 원과 연말연초 2년 분할 매도 세금 0원 조건, T+1 결제 마감일을 정리했습니다.',
    asOf: '2026-12-25',
    calculatorHref: '/tools/us-stock-tax?gain=500&loss=0&split=1',
    calculatorLabel: '수익 500만 원 조건으로 양도세 계산기 열기',
    calculatorName: '해외주식 양도소득세 계산기',
    keyMetrics: [
      {
        label: '한 해 일괄 매도 세금',
        value: formatKrwPrecise(gain5mBase.naiveTaxKrw),
        detail: '기본공제 250만 원 차감 후 250만 원 × 22%',
        tone: 'pressure',
      },
      {
        label: '2년 분할 익절 세금',
        value: formatKrwPrecise(gain5mSplit.finalOptimizedTaxKrw),
        detail: '올해 250만 원 + 내년 250만 원 공제 2회 활용',
        tone: 'benefit',
      },
      {
        label: '절감 세액 및 마감일',
        value: formatKrwPrecise(gain5mSplit.taxSavedKrw),
        detail: `${cutoff2026.taxYear}년 귀속 마감 ${cutoff2026.safeKstDeadlineLabel}`,
        tone: 'accent',
      },
    ],
    comparisonTable: {
      caption: '해외주식 실현수익 500만 원 매도 방식별 양도소득세 비교',
      headers: ['매도 전략', '적용 기본공제', '과세표준', '예상 양도세', '실효 세율'],
      rows: [
        [
          '올해 전액 일괄 매도',
          '250만 원 (1회)',
          '250만 원',
          formatKrwPrecise(gain5mBase.naiveTaxKrw),
          '11.0%',
        ],
        [
          '올해 250만 + 내년 250만 분할',
          '500만 원 (2회)',
          '0원',
          formatKrwPrecise(gain5mSplit.finalOptimizedTaxKrw),
          '0.0%',
        ],
        [
          '올해 350만 + 내년 150만 분할',
          '400만 원 (올해 250만 + 내년 150만)',
          '100만 원',
          '22만 원',
          '4.4%',
        ],
        [
          '올해 전액 매도 + 손실 250만 상계',
          '250만 원 (순수익 250만 원)',
          '0원',
          '0원',
          '0.0%',
        ],
      ],
    },
    boundaryHeading: '500만 원이 2년 분할 비과세의 정확한 상한선인 까닭',
    boundaryParagraphs: [
      '해외주식 양도소득세는 매년 1월 1일부터 12월 31일까지 결제 완료된 순매매차익에서 250만 원을 빼고 국세 20%와 지방소득세 2%를 합쳐 22%를 매긴다. 수익이 500만 원이면 12월 말에 250만 원어치만 먼저 팔아 올해 공제를 채우고, 새해 첫 거래일에 남은 250만 원어치를 팔아 내년 공제를 쓰면 세금이 55만 원에서 0원으로 내려간다.',
      '내년에 다른 미국주식을 팔 계획이 없다면 55만 원이 영구 절세가 되고, 내년에도 250만 원 넘게 실현할 예정이라면 세금 납부 시점을 1년 미루는 과세이연 효과가 된다. 과세 연도는 주문일이 아니라 실제 매도 대금이 입금 처리되는 결제일(미국 증시 체결 후 1영업일, T+1 결제) 기준이므로 2026년 귀속 물량은 한국시간 12월 30일 새벽 미국 정규장 마감 전까지 매도를 끝내야 한다.',
    ],
    checkpoints: [
      {
        title: '12월 말 환율 변동으로 250만 원 초과 주의',
        detail:
          '원화 양도차익은 매수·매도 결제일 각각의 기준환율로 계산된다. 결제일 환율이 2~3% 오르면 250만 원을 넘겨 소액 과세와 5월 신고 의무가 생기므로 235만~240만 원 선에서 여유를 두고 끊는다.',
      },
      {
        title: '배우자나 자녀 계좌라면 100만 원 한도 우선 확인',
        detail:
          '연말정산 부양가족 판정 기준인 연간 소득금액 100만 원은 250만 원 기본공제를 빼기 전 순차익으로 따진다. 공제 대상 가족 계좌에서 250만 원을 채워 팔면 양도세는 0원이지만 연말정산 인적공제에서 탈락한다.',
      },
      {
        title: '연말연초 분할 구간 주가 변동 위험',
        detail:
          '12월 말과 1월 초 사이 미국 증시가 2~3영업일 열리며 주가가 출렁일 수 있다. 세금 55만 원보다 변동성 손실이 더 클 종목이라면 분할 비중을 줄이거나 손실 상계를 함께 검토한다.',
      },
    ],
    faqs: [
      {
        question: '해외주식 수익이 250만 원 이하라 세금이 0원이면 5월 신고를 안 해도 되나요?',
        answer:
          '낼 세금이 0원이라면 무신고 가산세는 부과되지 않는다. 다만 세법상 신고 의무가 남아 있고 증권사 무료 대행 기간(보통 4월)에 간편하게 0원 신고를 마칠 수 있어 기록 관리 차원에서 접수해 두는 편이 깔끔하다.',
      },
      {
        question: '12월 30일에 팔고 1월 2일에 같은 종목을 바로 다시 사도 공제가 인정되나요?',
        answer:
          '인정된다. 한국 세법에는 미국처럼 30일 내 재매수 제한(워시세일)이 없어 차익 실현 직후 재매수해도 250만 원 공제가 적용되며 취득가도 높아진다.',
      },
      {
        question: '증권사 두 곳에서 각각 250만 원씩 500만 원을 벌면 세금이 0원인가요?',
        answer:
          '아니다. 연간 250만 원 공제는 납세자 1인당 전체 해외계좌 합산 1회만 적용되므로, 두 계좌 합계 500만 원이면 250만 원 초과분에 55만 원을 합산 신고해야 한다.',
      },
    ],
    officialSources: [
      {
        name: '국세청 해외주식 양도소득세 안내',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2312&cntntsId=7711',
        note: '연간 250만 원 기본공제, 22% 세율, 5월 확정신고 기준',
      },
      {
        name: '국가법령정보센터 소득세법 제103조 양도소득 기본공제',
        url: 'https://www.law.go.kr/법령/소득세법/제103조',
        note: '해외주식 양도소득 과세표준 산정 시 연 250만 원 공제 근거',
      },
    ],
    siblingSlugs: [
      'us-stock-tax-gain-10m',
      'us-stock-tax-fifo-vs-moving-average',
      'dependent-1m-child-180m-trap',
    ],
    relatedBriefingSlug: 'us-stock-tax-year-end-2026-sell-deadline-t1',
    relatedBriefingTitle: '2026 미국주식 양도세 매도 마감 일정',
  },
  {
    slug: 'us-stock-tax-gain-10m',
    canonicalPath: '/tools/scenarios/us-stock-tax-gain-10m',
    category: 'us_stock_tax',
    title: '해외주식 수익 1,000만 원 양도세 165만 원과 손익통산',
    seoTitle: '해외주식 수익 1,000만 원 양도세 165만 원, 300만 원 손익통산 절세 계산',
    summary:
      '수익 1,000만 원에 붙는 양도세 165만 원을 손실 종목 300만 원 상계와 연말 분할 매도로 어디까지 낮추는지 계산했다.',
    seoDescription:
      '해외주식 양도차익 1,000만 원 기본 세액 165만 원, 손실 300만 원 손익통산 시 99만 원(66만 원 절감), 2년 분할 병행 시 44만 원 계산표와 주의점입니다.',
    asOf: '2026-12-25',
    calculatorHref: '/tools/us-stock-tax?gain=1000&loss=300&tlh=1',
    calculatorLabel: '수익 1,000만 원과 손실 300만 원 계산하기',
    calculatorName: '해외주식 양도소득세 계산기',
    keyMetrics: [
      {
        label: '전략 미적용 기본 세금',
        value: formatKrwPrecise(gain10mBase.naiveTaxKrw),
        detail: '(1,000만 원 − 250만 원) × 22%',
        tone: 'pressure',
      },
      {
        label: '손실 300만 원 통산 후',
        value: formatKrwPrecise(gain10mTlh.finalOptimizedTaxKrw),
        detail: `${formatKrwPrecise(gain10mTlh.taxSavedKrw)} 절감 (순차익 700만 원)`,
        tone: 'accent',
      },
      {
        label: '손익통산 + 2년 분할 병행',
        value: formatKrwPrecise(gain10mTlhSplit.finalOptimizedTaxKrw),
        detail: `${formatKrwPrecise(gain10mTlhSplit.taxSavedKrw)} 절감 (과세표준 200만 원)`,
        tone: 'benefit',
      },
    ],
    comparisonTable: {
      caption: '해외주식 수익 1,000만 원 기준 손실 상계 규모별 양도세 변화',
      headers: ['적용 전략', '확정 손실', '과세표준', '예상 양도세', '절세액'],
      rows: [
        [
          '이익만 단독 매도',
          '0원',
          '750만 원',
          formatKrwPrecise(gain10mBase.naiveTaxKrw),
          '0원',
        ],
        [
          '손실 300만 원 통산',
          '300만 원',
          '450만 원',
          formatKrwPrecise(gain10mTlh.finalOptimizedTaxKrw),
          formatKrwPrecise(gain10mTlh.taxSavedKrw),
        ],
        [
          '손실 300만 통산 + 2년 분할',
          '300만 원',
          '200만 원',
          formatKrwPrecise(gain10mTlhSplit.finalOptimizedTaxKrw),
          formatKrwPrecise(gain10mTlhSplit.taxSavedKrw),
        ],
        [
          '손실 750만 원 통산 (세금 0원선)',
          '750만 원',
          '0원',
          formatKrwPrecise(gain10mFullOffset.finalOptimizedTaxKrw),
          formatKrwPrecise(gain10mFullOffset.taxSavedKrw),
        ],
      ],
    },
    boundaryHeading: '손실 종목을 팔아 66만 원을 줄일 때 확인해야 할 세 가지 경계',
    boundaryParagraphs: [
      '해외주식 양도차익이 1,000만 원이면 기본공제 250만 원을 뺀 750만 원에 22%가 붙어 다음 해 5월 165만 원을 내야 한다. 같은 해 평가손실 종목을 매도해 300만 원 손실을 확정하면 과세표준이 450만 원으로 줄어 세금이 99만 원으로 내려가고 66만 원의 현금 유출을 막는다.',
      '손절 직후 같은 가격에 재매수하는 방식은 평균단가가 낮아져 올해 세금을 미래 매도 시점으로 미루는 과세이연 성격이지만, 아낀 66만 원을 복리로 굴리고 훗날 연 250만 원 공제로 나눠 털어낼 여지가 생긴다. 손익통산은 본인 명의 해외주식·해외 ETF끼리만 합산되며 국내주식 손실이나 배우자 계좌 손실과는 섞이지 않는다.',
    ],
    checkpoints: [
      {
        title: '왕복 거래수수료와 환전 스프레드 손익분기 비교',
        detail:
          '손절 후 재매수하면 왕복 수수료와 스프레드로 거래대금의 0.2~0.5% 비용이 든다. 달러 예수금 그대로 재매수하면 환전 수수료를 아낄 수 있다.',
      },
      {
        title: '12월 31일 손절 주문은 내년 귀속으로 밀림',
        detail:
          '손실 확정 역시 결제일 기준이다. 12월 31일 매도 주문은 다음 해 1월 결제되어 올해 1,000만 원 이익과 합산되지 않으므로 연말 마감일 하루 전에 체결한다.',
      },
      {
        title: '당해연도 순손실은 내년 이월 공제 불가',
        detail:
          '이익보다 큰 손실을 한꺼번에 확정해도 남는 순손실은 내년 이익에서 빼주지 않는다. 순차익이 250만 원(부양가족 계좌는 100만 원)에 닿는 지점까지만 상계한다.',
      },
    ],
    faqs: [
      {
        question: '국내주식이나 국내 상장 미국 ETF 손실 300만 원으로 미국 직투 양도세를 줄일 수 있나요?',
        answer:
          '불가능하다. 해외주식 양도세 손익통산은 해외 증시 상장 주식과 해외 상장 ETF 매매 손익끼리만 합산되며 국내 상장 종목 손실은 공제되지 않는다.',
      },
      {
        question: '손실 종목을 팔고 당일 밤에 바로 다시 매수해도 손익통산이 인정되나요?',
        answer:
          '인정된다. 다만 선입선출 증권사에서 일부 수량만 팔고 당일 재매수하면 단가 계산이 꼬일 수 있으므로 전량 매도 체결 확인 후 재매수하는 편이 명확하다.',
      },
      {
        question: '수익 1,000만 원을 낸 뒤 5월 신고 기한을 놓치면 가산세가 얼마나 붙나요?',
        answer:
          '원세액 165만 원에 일반 무신고 가산세 20%(33만 원)와 납부지연 가산세(일 0.022%)가 붙는다. 고지 전 1개월 내 기한후신고 시 무신고 가산세 50% 감면이 적용된다.',
      },
    ],
    officialSources: [
      {
        name: '국세청 양도소득세 손익통산 및 신고 안내',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2312&cntntsId=7711',
        note: '동일 과세연도 해외주식 양도차익과 양도차손 통산 규정',
      },
      {
        name: '국가법령정보센터 소득세법 제102조 양도소득금액의 구분계산',
        url: 'https://www.law.go.kr/법령/소득세법/제102조',
        note: '국외 주식 양도차손의 동일 연도 통산 및 이월 불가 근거',
      },
    ],
    siblingSlugs: [
      'us-stock-tax-gain-5m',
      'us-stock-tax-gain-30m',
      'us-stock-tax-fifo-vs-moving-average',
    ],
    relatedBriefingSlug: 'us-stock-tax-hometax-self-filing-late-penalty',
    relatedBriefingTitle: '5월 해외주식 양도세 홈택스 셀프신고와 가산세',
  },
  {
    slug: 'us-stock-tax-gain-30m',
    canonicalPath: '/tools/scenarios/us-stock-tax-gain-30m',
    category: 'us_stock_tax',
    title: '해외주식 수익 3,000만 원 양도세와 배우자 증여 절세',
    seoTitle: '해외주식 수익 3,000만 원 양도세 605만 원, 배우자 증여 1년 보유 절세 비교',
    summary:
      '차익 3,000만 원을 바로 팔면 605만 원을 내지만 배우자 증여 후 1년을 보유하면 매수가가 리셋돼 세금이 크게 줄어든다.',
    seoDescription:
      '해외주식 차익 3,000만 원(평가액 7,500만 원 예시) 양도세 605만 원과 배우자 증여 절세, 2025년 시행 1년 이월과세, 4개월 종가평균 규정을 정리했습니다.',
    asOf: '2026-12-25',
    calculatorHref: '/tools/us-stock-tax?gain=3000&loss=0&gift=1',
    calculatorLabel: '수익 3,000만 원 배우자 증여 절세 계산하기',
    calculatorName: '해외주식 양도소득세 계산기',
    keyMetrics: [
      {
        label: '본인 즉시 매도 세금',
        value: formatKrwPrecise(gain30mBase.naiveTaxKrw),
        detail: '(3,000만 원 − 250만 원) × 22%',
        tone: 'pressure',
      },
      {
        label: '배우자 증여 1년 후 보합 매도',
        value: formatKrwPrecise(gain30mGift.finalOptimizedTaxKrw),
        detail: `최대 ${formatKrwPrecise(gain30mGift.taxSavedKrw)} 절세 (증여세 0원 한도 내)`,
        tone: 'benefit',
      },
      {
        label: '필수 보유 의무 기간',
        value: '증여 후 1년 이상',
        detail: '2025년 시행 해외주식 이월과세 규정 적용',
        tone: 'accent',
      },
    ],
    comparisonTable: {
      caption: '평가액 7,500만 원(원금 4,500만 + 차익 3,000만) 기준 전략 및 1년 뒤 주가별 세후 비교',
      headers: ['시나리오', '매도가액', '양도소득세', '세후 수령액', '비고'],
      rows: [
        [
          '본인 즉시 일괄 매도',
          '7,500만 원',
          formatKrwPrecise(gain30mBase.naiveTaxKrw),
          '6,895만 원',
          '주가 변동 위험 즉시 종료',
        ],
        [
          '본인 2년 분할 매도',
          '7,500만 원',
          formatKrwPrecise(gain30mSplit.finalOptimizedTaxKrw),
          '6,950만 원',
          '55만 원 절감 (1년 대기 불필요)',
        ],
        [
          '배우자 증여 1년 후 보합(0%)',
          '7,500만 원',
          formatKrwPrecise(gain30mGift.finalOptimizedTaxKrw),
          '7,500만 원',
          '즉시 매도 대비 605만 원 유리',
        ],
        [
          '배우자 증여 1년 후 상승(+20%)',
          '9,000만 원',
          formatKrwPrecise(gain30mGiftUp20.naiveTaxKrw),
          '8,725만 원',
          `미증여 보유(${formatKrwPrecise(gain30mHoldUp20NoGift.naiveTaxKrw)}) 대비 660만 원 절세`,
        ],
        [
          '배우자 증여 1년 후 하락(-20%)',
          '6,000만 원',
          '0원',
          '6,000만 원',
          '즉시 매도 대비 895만 원 손실 (장기 보유주 적합)',
        ],
      ],
    },
    boundaryHeading: '3,000만 원 구간에서 배우자 증여가 득이 되거나 독이 되는 경계',
    boundaryParagraphs: [
      '해외주식 양도차익이 3,000만 원이면 2년 분할로 아끼는 세금은 55만 원뿐이지만, 부부 간 10년 6억 원 증여세 면제 한도를 쓰면 배우자 취득가가 증여 시점 가액으로 새로 잡혀 605만 원 양도세를 줄일 수 있다. 다만 2025년 1월 1일부터 해외주식 1년 이월과세(소득세법 제97조의2)가 시행되어 증여 후 1년 안에 팔면 원래 취득가로 되돌아가며 더 큰 세액을 내는 비교과세가 적용된다.',
      '따라서 1년 안에 현금화할 자금이나 변동성이 큰 종목에는 적합하지 않다. 1년 사이 주가가 20% 빠지면 세금은 0원이지만 세후 수령액이 6,000만 원으로 줄어 즉시 매도(6,895만 원)보다 895만 원 손해다. 최소 1년 이상 계속 들고 갈 미국 지수 ETF나 장기 보유주에 적용할 때 절세 효과가 살아난다.',
    ],
    checkpoints: [
      {
        title: '증여가액은 4개월 종가평균, 환율은 증여일 당일 1일치 적용',
        detail:
          '상장 해외주식 평가는 증여일 전후 각 2개월(총 4개월) 현지 종가 평균 × 증여일 당일 기준환율로 계산한다. 증여일이 속한 달 말일부터 3개월 내 홈택스 신고를 마쳐야 새 취득가가 인정된다.',
      },
      {
        title: '6억 원 한도는 수익금이 아니라 평가액 전체 기준',
        detail:
          '원금 4,500만 원 + 차익 3,000만 원이면 평가액 7,500만 원 전체가 10년 6억 원 한도에서 차감되므로 과거 배우자 증여 이력을 먼저 합산한다.',
      },
      {
        title: '1년 뒤 배우자 매도 차익 100만 원 초과 시 배우자 공제 탈락',
        detail:
          '증여 후 주가가 올라 배우자가 100만 원 넘게 양도차익을 실현하면 해당 연도 연말정산에서 배우자 기본공제(150만 원)에서 제외된다.',
      },
    ],
    faqs: [
      {
        question: '증여세가 0원인데도 홈택스에 증여세 신고를 꼭 해야 하나요?',
        answer:
          '반드시 신고해야 한다. 낼 증여세는 0원이지만 1년 뒤 배우자가 매도할 때 4개월 종가평균 가액을 취득가로 인정받으려면 증여세 신고서와 대체출고 증빙이 필수다.',
      },
      {
        question: '1년 보유 기간은 이체일 기준인가요, 홈택스 신고일 기준인가요?',
        answer:
          '주식이 배우자 계좌에 실제 입고된 증여일로부터 1년이다. 매도 역시 결제일(T+1) 기준이므로 1년 경과 후 며칠 여유를 두고 매도한다.',
      },
      {
        question: '부부 각자 계좌로 손익통산해서 세금을 더 줄일 수 있나요?',
        answer:
          '불가능하다. 양도세는 개인별 과세라 본인 이익과 배우자 손실은 상계되지 않으며, 대신 부부 각자 250만 원씩 합산 500만 원 기본공제를 따로 챙길 수 있다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 소득세법 제97조의2 양도소득의 필요경비 계산 특례',
        url: 'https://www.law.go.kr/법령/소득세법/제97조의2',
        note: '배우자 및 직계존비속 증여 해외주식 1년 이월과세 및 비교과세 근거',
      },
      {
        name: '국가법령정보센터 상속세 및 증여세법 제63조 유가증권 등의 평가',
        url: 'https://www.law.go.kr/법령/상속세및증여세법/제63조',
        note: '상장주식 증여일 전후 각 2개월(총 4개월) 종가 평균 평가 기준',
      },
    ],
    siblingSlugs: [
      'us-stock-tax-gain-10m',
      'us-stock-tax-gain-5m',
      'dependent-1m-child-180m-trap',
    ],
    relatedBriefingSlug: 'spouse-us-stock-gift-4month-average-tax-guide',
    relatedBriefingTitle: '배우자 해외주식 증여 4개월 종가평균과 1년 보유 함정',
  },
];
