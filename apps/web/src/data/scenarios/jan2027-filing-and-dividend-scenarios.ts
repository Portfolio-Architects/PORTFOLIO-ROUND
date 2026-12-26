import { formatKrwPrecise, formatManApprox } from '../../lib/scenarios/calculations.js';
import {
  computeDividend25mIsaSplitCase,
  computeSalary80mTaxSavingComboCase,
  computeSeniorParentDependentCliffCase,
  computeUsStockMayFiling20mCase,
} from '../../lib/scenarios/jan2027-calculations.js';
import type { UtilityScenario } from '../../lib/scenarios/types.js';

// Scenario 17: 2026 미국주식 양도차익 2,000만 원 5월 확정신고 세액 385만 원과 가산세 비교
const mayFiling20m = computeUsStockMayFiling20mCase({ grossGainKrw: 20_000_000 });

// Scenario 18: 총급여 8,000만 원 직장인 연금저축 600만 + IRP 300만 + 중개형 ISA 조합 15년 시뮬레이션
const salary80mCombo = computeSalary80mTaxSavingComboCase({
  monthlyContributionKrw: 1_500_000,
  horizonYears: 15,
  annualPriceReturnPct: 7.5,
  annualDividendYieldPct: 1.3,
});

// Scenario 19: 만 70세 이상 부모님 해외주식 차익 160만 원 경로우대 포함 250만 원 소득공제 상실
const seniorParent160m = computeSeniorParentDependentCliffCase({
  realizedGainKrw: 1_600_000,
  harvestableLossKrw: 0,
});
const seniorParentAfterTlh = computeSeniorParentDependentCliffCase({
  realizedGainKrw: 1_600_000,
  harvestableLossKrw: 600_000,
});

// Scenario 20: 연 배당 2,500만 원 (국내 1,200만 + 미국 1,300만) 일반계좌 몰아두기 vs 중개형 ISA 분산
const div25mSplit = computeDividend25mIsaSplitCase({
  krDividendKrw: 12_000_000,
  usDividendKrw: 13_000_000,
  otherTaxableIncomeKrw: 54_000_000,
});

export const JAN2027_FILING_AND_DIVIDEND_SCENARIOS: readonly UtilityScenario[] = [
  {
    slug: 'us-stock-tax-may-filing-20m',
    canonicalPath: '/tools/scenarios/us-stock-tax-may-filing-20m',
    category: 'us_stock_tax',
    title: '미국주식 수익 2,000만 원 5월 확정신고 385만 원과 무신고 가산세 비교',
    seoTitle: '미국주식 수익 2,000만 원 5월 양도세 385만 원, 증권사 대행과 무신고 가산세 20% 비교',
    summary:
      '2026년 미국주식 양도차익 2,000만 원을 벌면 2027년 5월 말까지 385만 원을 내야 하며 기한을 넘기면 무신고 20%와 지연 가산세가 얹힌다.',
    seoDescription:
      '해외주식 양도차익 2,000만 원 5월 확정신고 세액 385만 원(국세 350만, 지방소득세 35만), 3~4월 증권사 무료 대행, 홈택스 위택스 셀프신고, 무신고 20%와 일 0.022% 가산세 계산표입니다.',
    asOf: '2026-12-26',
    calculatorHref: '/tools/us-stock-tax?gain=2000&loss=0',
    calculatorLabel: '수익 2,000만 원 양도세 계산기 열기',
    calculatorName: '해외주식 양도소득세 계산기',
    keyMetrics: [
      {
        label: '5월 확정신고 납부세액',
        value: formatKrwPrecise(mayFiling20m.totalTaxKrw),
        detail: `국세 ${formatKrwPrecise(mayFiling20m.nationalTaxKrw)}(20%) + 지방소득세 ${formatKrwPrecise(mayFiling20m.localTaxKrw)}(2%)`,
        tone: 'accent',
      },
      {
        label: '무신고 1개월 내 기한후신고',
        value: formatKrwPrecise(mayFiling20m.late1mTotalPayableKrw),
        detail: `50% 감면 가산세 ${formatKrwPrecise(mayFiling20m.late1mFilingPenaltyKrw)} + 30일 지연 ${formatKrwPrecise(mayFiling20m.late1mPaymentDelayKrw)}`,
        tone: 'pressure',
      },
      {
        label: '무신고 1년 방치 시 총납부',
        value: formatKrwPrecise(mayFiling20m.late1yTotalPayableKrw),
        detail: `가산세 20%(${formatKrwPrecise(mayFiling20m.nonFilingPenaltyFullKrw)}) + 연 8.03% 지연(${formatKrwPrecise(mayFiling20m.late1yPaymentDelayKrw)})`,
        tone: 'pressure',
      },
    ],
    comparisonTable: {
      caption: '2026년 귀속 미국주식 양도차익 2,000만 원(과표 1,750만 원) 신고 시점 및 경로별 총납부액 비교',
      headers: ['구분', '무신고 가산세', '납부지연 가산세', '총 납부액', '원세액 대비 추가'],
      rows: [
        [
          '증권사 무료 대행 (보통 3~4월 신청)',
          '0원',
          '0원',
          formatKrwPrecise(mayFiling20m.totalTaxKrw),
          '0원 (수수료 무료)',
        ],
        [
          '홈택스·위택스 5월 말 직접 신고',
          '0원',
          '0원',
          formatKrwPrecise(mayFiling20m.totalTaxKrw),
          '0원 (복수 계좌 직접 합산)',
        ],
        [
          '6월 말 기한후신고 (1개월 내 · 50% 감면)',
          formatKrwPrecise(mayFiling20m.late1mFilingPenaltyKrw),
          formatKrwPrecise(mayFiling20m.late1mPaymentDelayKrw),
          formatKrwPrecise(mayFiling20m.late1mTotalPayableKrw),
          `+${formatKrwPrecise(mayFiling20m.late1mTotalExtraKrw)}`,
        ],
        [
          '8월 말 기한후신고 (3개월 내 · 30% 감면)',
          formatKrwPrecise(mayFiling20m.late3mFilingPenaltyKrw),
          formatKrwPrecise(mayFiling20m.late3mPaymentDelayKrw),
          formatKrwPrecise(mayFiling20m.late3mTotalPayableKrw),
          `+${formatKrwPrecise(mayFiling20m.late3mTotalExtraKrw)}`,
        ],
        [
          '무신고 방치 1년 뒤 고지 (365일 경과)',
          formatKrwPrecise(mayFiling20m.nonFilingPenaltyFullKrw),
          formatKrwPrecise(mayFiling20m.late1yPaymentDelayKrw),
          formatKrwPrecise(mayFiling20m.late1yTotalPayableKrw),
          `+${formatKrwPrecise(mayFiling20m.late1yTotalExtraKrw)}`,
        ],
      ],
    },
    boundaryHeading: '385만 원 5월 확정신고 절차와 무신고 가산세 누적 구간',
    boundaryParagraphs: [
      `2026년 1월 1일부터 12월 31일 사이에 결제가 끝난 미국주식 순양도차익이 2,000만 원이라면 연간 기본공제 250만 원을 뺀 과세표준 ${formatKrwPrecise(mayFiling20m.taxableBaseKrw)}에 22% 세율이 붙는다. 다음 해인 2027년 5월 1일부터 5월 31일 사이에 국세 ${formatKrwPrecise(mayFiling20m.nationalTaxKrw)}(20%)를 홈택스로, 지방소득세 ${formatKrwPrecise(mayFiling20m.localTaxKrw)}(2%)를 위택스로 각각 신고·납부해야 총 ${formatKrwPrecise(mayFiling20m.totalTaxKrw)} 정산이 끝난다. 양도소득세 분납 특례는 국세 납부액이 1,000만 원을 넘을 때만 열리므로 국세 350만 원 구간은 5월 말까지 전액 일시 납부해야 한다.`,
      '신고 경로는 크게 두 가지로 갈린다. 거래한 증권사가 한 곳뿐이거나 타사 내역 합산 대행을 지원하는 증권사를 쓴다면 보통 3~4월 중 열리는 증권사 무료 대행 신청 기간을 쓰는 편이 가장 간편하다. 증권사마다 신청 접수 마감 일정과 타사 양도차익 합산 가능 여부가 다르므로 3월 초 앱 공지를 먼저 확인한다. 대행 신청 기간을 놓쳤거나 여러 증권사 계좌를 직접 대조해 신고하려면 5월 중에 각 증권사 양도소득세 계산내역서를 내려받아 홈택스 양도소득세 확정신고 메뉴에서 종목별 내역을 일괄 업로드하면 된다.',
      `5월 31일 신고 기한을 넘겨 무신고 상태가 되면 국세기본법에 따라 일반 무신고 가산세 20%(${formatKrwPrecise(mayFiling20m.nonFilingPenaltyFullKrw)})와 하루 0.022%(연 환산 약 8.03%) 납부지연 가산세가 매일 쌓인다. 실수로 5월을 놓쳤더라도 국세청 결정 고지가 날아오기 전에 자진 기한후신고를 넣으면 감면 구간이 적용된다. 기한 경과 1개월 이내(6월 말)에 신고·납부하면 무신고 가산세의 절반이 줄어 추가 부담이 ${formatKrwPrecise(mayFiling20m.late1mTotalExtraKrw)}으로 억제되지만, 1년 동안 방치해 고지서를 받으면 추가 부담이 ${formatKrwPrecise(mayFiling20m.late1yTotalExtraKrw)}까지 불어나 총 ${formatKrwPrecise(mayFiling20m.late1yTotalPayableKrw)}을 내야 한다.`,
    ],
    checkpoints: [
      {
        title: '홈택스 국세 350만 원 신고 뒤 위택스 지방소득세 35만 원 연계 필수',
        detail:
          '홈택스에서 국세 양도소득세 제출을 마친 뒤 접수증 화면의 지방소득세 신고 이동 버튼을 눌러 위택스(서울은 이택스)까지 마쳐야 한다. 지방소득세 35만 원을 빼먹으면 별도 무신고·납부지연 가산세가 붙는다.',
      },
      {
        title: '복수 증권사 이용 시 타사 손실 합산과 250만 원 중복 공제 차단',
        detail:
          'A증권사에서 2,000만 원 수익이 나고 B증권사에서 손실이 났다면 두 곳 내역을 한 신고서에 묶어야 과납을 막는다. 반대로 두 증권사에 따로 대행을 맡기면 250만 원 기본공제가 중복 적용돼 과소신고 가산세 대상이 된다.',
      },
      {
        title: '양도세 분납은 국세 1,000만 원 초과(차익 약 5,250만 원 초과)부터 가능',
        detail:
          '소득세법상 양도소득세 국세 납부액이 1,000만 원을 넘을 때만 납부기한 경과 후 2개월 이내 분납이 허용된다. 2,000만 원 수익 구간(국세 350만 원)은 5월 말 일시 납부 자금을 미리 확보해 둔다.',
      },
    ],
    faqs: [
      {
        question: '증권사 무료 대행 신청을 했는데 5월에 세금은 계좌에서 자동으로 빠져나가나요?',
        answer:
          '자동 출금되지 않는 경우가 많다. 증권사 제휴 세무법인이 5월 중 신고서를 대신 접수하고 국세·지방소득세 가상계좌 납부서를 문자나 이메일로 보내주면 납세자가 5월 31일까지 직접 이체하거나 카드로 납부해야 완료된다.',
      },
      {
        question: '2,000만 원 수익을 낸 뒤 5월에 낼 현금이 부족하면 신고만 먼저 해도 되나요?',
        answer:
          '반드시 5월 31일 안에 신고서부터 제출해야 한다. 기한 내 신고만 마쳐도 20%(77만 원)에 달하는 무신고 가산세를 완전히 피할 수 있고, 납부만 늦어질 때는 하루 0.022% 납부지연 가산세만 일할 계산된다.',
      },
      {
        question: '해외주식 양도세 385만 원을 신용카드로 납부하면 수수료가 얼마나 드나요?',
        answer:
          '국세(350만 원)는 신용카드 납부 대행 수수료 0.8%(2만 8,000원, 체크카드 0.5%)가 납세자 부담으로 추가되고, 위택스 지방소득세(35만 원)는 카드 납부 대행 수수료가 없다. 무이자 할부 혜택과 0.8% 수수료를 비교해 결제 수단을 고른다.',
      },
    ],
    officialSources: [
      {
        name: '국세청 해외주식 양도소득세 확정신고 안내',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2312&cntntsId=7711',
        note: '5월 확정신고 기간, 250만 원 공제, 국세 20%·지방소득세 2% 신고 납부 절차',
      },
      {
        name: '국가법령정보센터 국세기본법 제47조의2 및 제47조의4 가산세 규정',
        url: 'https://www.law.go.kr/법령/국세기본법/제47조의2',
        note: '일반 무신고 가산세 20% 및 납부지연가산세 일 0.022%(연 약 8.03%) 근거',
      },
      {
        name: '국가법령정보센터 국세기본법 제48조 기한후신고 가산세 감면',
        url: 'https://www.law.go.kr/법령/국세기본법/제48조',
        note: '법정신고기한 경과 후 1개월 이내 50%, 3개월 이내 30% 무신고 가산세 감면 기준',
      },
    ],
    siblingSlugs: [
      'us-stock-tax-gain-10m',
      'us-stock-tax-loss-harvesting-rebuy',
      'us-stock-tax-spouse-gift-30m',
    ],
    relatedBriefingSlug: 'us-stock-tax-hometax-self-filing-late-penalty',
    relatedBriefingTitle: '5월 해외주식 양도세 홈택스 셀프신고와 무신고 가산세 20%',
  },
  {
    slug: 'tax-saving-salary-80m-combo',
    canonicalPath: '/tools/scenarios/tax-saving-salary-80m-combo',
    category: 'tax_saving_accounts',
    title: '총급여 8,000만 원 연금저축 IRP ISA 조합 환급액과 15년 격차',
    seoTitle: '총급여 8,000만 원 연금저축 600만 IRP 300만 ISA 조합 118만 8,000원 환급과 15년 시뮬레이션',
    summary:
      '총급여 8,000만 원 직장인이 월 150만 원을 연금저축 600만, IRP 300만, 중개형 ISA 900만으로 나누면 연 118만 8,000원을 돌려받는다.',
    seoDescription:
      '총급여 8,000만 원(5,500만 초과 13.2% 공제, 일반형 ISA 200만 비과세) 월 150만 원 15년 적립 시 연금저축 600만, IRP 300만, 중개형 ISA 조합과 일반 직투 계좌 세후 격차 검산표입니다.',
    asOf: '2026-12-26',
    calculatorHref:
      '/tools/tax-saving-accounts?preset=sp500&bracket=over_55m&monthly=150&years=15&strategy=combo_optimal',
    calculatorLabel: '총급여 8,000만 원 월 150만 원 조합 계산하기',
    calculatorName: '절세계좌 조합 시뮬레이터',
    keyMetrics: [
      {
        label: '연간 세액공제 환급 (13.2%)',
        value: formatKrwPrecise(salary80mCombo.annualRefundKrw),
        detail: `연금저축 600만(${formatKrwPrecise(salary80mCombo.pensionSavingsAnnualRefundKrw)}) + IRP 300만(${formatKrwPrecise(salary80mCombo.irpAnnualRefundKrw)})`,
        tone: 'accent',
      },
      {
        label: '절세 조합 15년 세후 실수령',
        value: formatManApprox(salary80mCombo.comboOptimalNetKrw),
        detail: `원금 ${formatManApprox(salary80mCombo.totalPrincipalKrw)} · 일반계좌 대비 +${formatManApprox(salary80mCombo.comboVsDirectAdvantageKrw)}`,
        tone: 'benefit',
      },
      {
        label: '환급금 재투자 15년 추가 복리',
        value: `+${formatManApprox(salary80mCombo.reinvestBoostKrw)}`,
        detail: `연 ${formatKrwPrecise(salary80mCombo.annualRefundKrw)} 소비(${formatManApprox(salary80mCombo.comboNoReinvestNetKrw)}) 대비 격차`,
        tone: 'benefit',
      },
    ],
    comparisonTable: {
      caption: '총급여 8,000만 원(13.2% 공제, 일반형 ISA) 월 150만 원(연 1,800만 원), 15년 S&P500 적립 계좌 전략별 세후 검산',
      headers: ['구분', '연간 자금 배치', '누적 세금 납부', '15년 세후 실수령', '일반계좌 대비'],
      rows: [
        [
          '일반 해외직투 단독',
          '전액 1,800만 일반 위탁',
          formatManApprox(salary80mCombo.directTotalTaxPaidKrw),
          formatManApprox(salary80mCombo.directOnlyNetKrw),
          '기준',
        ],
        [
          '중개형 ISA 단독',
          '연 1,800만 ISA (3년 정산)',
          '비과세 200만 초과 9.9%',
          formatManApprox(salary80mCombo.isaOnlyNetKrw),
          `+${formatManApprox(salary80mCombo.isaOnlyNetKrw - salary80mCombo.directOnlyNetKrw)}`,
        ],
        [
          '연금저축·IRP 몰입',
          '공제 900만 + 미공제 900만',
          '만 55세 5.5% 연금과세',
          formatManApprox(salary80mCombo.pensionOnlyNetKrw),
          `+${formatManApprox(salary80mCombo.pensionOnlyNetKrw - salary80mCombo.directOnlyNetKrw)}`,
        ],
        [
          '3계좌 조합 (환급금 소비)',
          '연금 600 + IRP 300 + ISA 900',
          '세액공제 환급금 미재투자',
          formatManApprox(salary80mCombo.comboNoReinvestNetKrw),
          `+${formatManApprox(salary80mCombo.comboNoReinvestNetKrw - salary80mCombo.directOnlyNetKrw)}`,
        ],
        [
          '3계좌 최적 조합 (환급 재투자)',
          '연금 600 + IRP 300 + ISA 900',
          formatManApprox(salary80mCombo.comboTotalTaxPaidKrw),
          formatManApprox(salary80mCombo.comboOptimalNetKrw),
          `+${formatManApprox(salary80mCombo.comboVsDirectAdvantageKrw)}`,
        ],
      ],
    },
    boundaryHeading: '총급여 8,000만 원 구간에서 월 150만 원을 3계좌에 나누는 근거',
    boundaryParagraphs: [
      `총급여 8,000만 원 직장인은 세법상 두 가지 문턱을 동시에 넘은 위치에 선다. 근로소득 총급여 5,000만 원을 초과해 서민형 ISA(400만 비과세) 대신 일반형 ISA(200만 비과세)가 적용되고, 총급여 5,500만 원도 넘어 연금계좌 세액공제율이 16.5%에서 13.2%로 내려온다. 그럼에도 연금저축 600만 원과 IRP 300만 원을 합쳐 연 900만 원을 채우면 지방소득세 포함 ${formatKrwPrecise(salary80mCombo.annualRefundKrw)}(연금저축 ${formatKrwPrecise(salary80mCombo.pensionSavingsAnnualRefundKrw)} + IRP ${formatKrwPrecise(salary80mCombo.irpAnnualRefundKrw)})을 연말정산에서 확정 환급받는다.`,
      `저축 여력이 월 150만 원(연 1,800만 원)이라면 세액공제 한도를 채우고 남는 연 ${formatKrwPrecise(salary80mCombo.isaAnnualKrw)}(월 75만 원)을 어디에 둘지가 핵심 갈림길이다. 남은 900만 원을 연금계좌 미공제 원금으로 더 밀어 넣는 대신 중개형 ISA에 넣으면 3년마다 만기 정산과 연금 전환 추가 공제를 결합하면서 중도 자금 유연성까지 확보한다. S&P500 적립(주가 7.5% + 배당 1.3%) 15년 시뮬레이션에서 3계좌 조합(${formatManApprox(salary80mCombo.comboOptimalNetKrw)})은 일반 직투 단독(${formatManApprox(salary80mCombo.directOnlyNetKrw)})보다 ${formatManApprox(salary80mCombo.comboVsDirectAdvantageKrw)} 앞서고, 총 세금 부담도 ${formatManApprox(salary80mCombo.directTotalTaxPaidKrw)}에서 ${formatManApprox(salary80mCombo.comboTotalTaxPaidKrw)}으로 줄어든다.`,
      `연봉 8,000만 원대에서 실수하기 쉬운 대목은 연말정산 환급금의 사용처다. 매년 2~3월 급여에 얹혀 들어오는 ${formatKrwPrecise(salary80mCombo.annualRefundKrw)}을 생활비로 써버리면 15년 최종 세후 잔고가 ${formatManApprox(salary80mCombo.comboNoReinvestNetKrw)}에 머문다. 반대로 환급금이 들어오는 달마다 중개형 ISA 여유 한도에 바로 재투자하면 누적 세액공제 ${formatManApprox(salary80mCombo.comboCumulativeRefundKrw)}가 복리로 불어나 미재투자 대비 ${formatManApprox(salary80mCombo.reinvestBoostKrw)}을 추가로 챙긴다.`,
    ],
    checkpoints: [
      {
        title: '연봉 8,000만 원 구간은 26.4% 한계세율과 보수외소득 관리 병행',
        detail:
          '총급여 8,000만 원 직장인은 통상 종합소득 과세표준이 5,000만~8,800만 원(지방세 포함 26.4%) 구간에 걸린다. 일반 위탁계좌에서 국내상장 해외 ETF를 팔아 배당소득이 커지면 금융소득종합과세 2,000만 원 선에 빨리 닿으므로 중개형 ISA를 우선 방패로 쓴다.',
      },
      {
        title: '월 150만 원 자동이체 비율 설정과 상여금 몰아넣기 비교',
        detail:
          '매달 연금저축 50만 원, IRP 25만 원, 중개형 ISA 75만 원으로 고정 자동이체를 걸어두면 연말 현금 압박 없이 한도를 채운다. 성과급 비중이 큰 직장인은 상반기 중개형 ISA를 먼저 채우고 하반기 성과급으로 IRP 300만 원을 한 번에 납입해도 연간 공제액은 동일하다.',
      },
      {
        title: '만 55세 이전 주택 매수 계획이 있다면 연금 비중 조절 필수',
        detail:
          '총급여 5,500만 원 초과 구간은 13.2%를 공제받고 중도해지 시 16.5% 기타소득세를 물기 때문에 3.3%p 역전 손실이 발생한다. 5년 안에 주택 계약금으로 뺄 자금은 반드시 연금계좌가 아닌 중개형 ISA(원금 범위 비과세 중도인출 가능)에 둔다.',
      },
    ],
    faqs: [
      {
        question: '총급여 8,000만 원이면 13.2% 공제라 연금저축과 IRP가 손해 아닌가요?',
        answer:
          '만 55세까지 유지해 연금으로 받는다면 손해가 아니다. 납입 시점에 13.2%(연 118만 8,000원)를 먼저 돌려받고, 운용 기간 배당과 매매차익 과세가 이연되며, 만 55세 이후 연금 수령 시 3.3~5.5% 저율 과세와 2026년 7월 외국납부세액 크레딧 상계가 적용된다. 중도해지만 피하면 일반계좌보다 크게 앞선다.',
      },
      {
        question: '직장인 연봉이 8,000만 원인데 연금저축 600만과 IRP 300만 외에 900만 원을 ISA 대신 연금에 더 넣으면 어떤가요?',
        answer:
          '연금계좌 연간 총납입 한도는 1,800만 원이므로 900만 원을 추가 납입할 수 있고, 세액공제 미적용 원금은 추후 세금 없이 뺄 수 있다. 다만 중개형 ISA는 3년 의무기간만 채우면 수익까지 비과세·9.9% 분리과세로 자유롭게 현금화하고 3,000만 원 만기 전환 추가 공제(연 39만 6,000원)까지 열려 있어 유동성과 세후 효율 균형이 더 낫다.',
      },
      {
        question: '총급여 8,000만 원인데 올해 2027년 생산적금융 ISA를 기존 중개형 ISA와 같이 열 수 있나요?',
        answer:
          '만 35세 이상이거나 총급여 7,500만 원을 초과하므로 청년형 소득공제 대상은 아니지만, 국민성장형 생산적금융 ISA는 직전 3개년 금융소득종합과세 이력이 없다면 기존 중개형 ISA를 유지한 채 추가로 개설해 국내 주식·고배당 배당 비과세 용도로 병행할 수 있다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 소득세법 제59조의3 연금계좌세액공제',
        url: 'https://www.law.go.kr/법령/소득세법/제59조의3',
        note: '총급여 5,500만 원 초과자 13.2% 공제율 및 연금저축 600만·합산 900만 한도 근거',
      },
      {
        name: '국가법령정보센터 조세특례제한법 제91조의18 중개형 ISA 특례',
        url: 'https://www.law.go.kr/법령/조세특례제한법/제91조의18',
        note: '총급여 5,000만 원 초과 일반형 ISA 200만 원 비과세 및 초과분 9.9% 분리과세 기준',
      },
      {
        name: '국세청 연말정산 세액공제 안내',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=6591&cntntsId=7870',
        note: '연금계좌 세액공제 적용 한도와 만 55세 연금수령·중도해지 과세 기준',
      },
    ],
    siblingSlugs: [
      'tax-saving-pension-600-irp-300-refund',
      'tax-saving-isa-maturity-300m-transfer',
      'dividend-tax-25m-isa-split',
    ],
    relatedBriefingSlug: 'pension-savings-600-vs-irp-300-tax-credit-order',
    relatedBriefingTitle: '연금저축 600만 원과 IRP 300만 원 납입 순서와 세액공제',
  },
  {
    slug: 'dependent-1m-parents-senior-cliff',
    canonicalPath: '/tools/scenarios/dependent-1m-parents-senior-cliff',
    category: 'acquisition_dependent',
    title: '만 70세 부모님 해외주식 수익 160만 원 경로우대 포함 연말정산 손실',
    seoTitle: '만 70세 부모님 해외주식 수익 160만 원, 경로우대 포함 250만 원 소득공제 탈락 계산',
    summary:
      '만 70세 이상 부모님이 해외주식 차익 160만 원을 실현하면 양도세는 0원이지만 기본공제 150만과 경로우대 100만 합계 250만 원 공제가 함께 빠진다.',
    seoDescription:
      '만 70세 이상 직계존속(기본공제 150만 + 경로우대 추가공제 100만 = 250만 원) 해외주식 양도차익 160만 원 실현 시 자녀 한계세율 16.5%, 26.4%, 38.5%별 추가 세부담과 사전 60만 원 손익통산 대응입니다.',
    asOf: '2026-12-26',
    calculatorHref: '/tools/dependent-1m-check?rel=parent&gain=160&loss=0&bracket=26.4',
    calculatorLabel: '부모님 수익 160만 원 부양가족 판정하기',
    calculatorName: '연말정산 부양가족 100만 원 판정기',
    keyMetrics: [
      {
        label: '연쇄 상실 소득공제 합계',
        value: formatKrwPrecise(seniorParent160m.combinedDeductionBaseKrw),
        detail: '기본공제 150만 원 + 만 70세 경로우대 추가공제 100만 원 동시 제외',
        tone: 'pressure',
      },
      {
        label: '자녀 추가 세부담 (26.4% 구간)',
        value: formatKrwPrecise(seniorParent160m.rate264.totalExtraTaxKrw),
        detail: `기본 ${formatKrwPrecise(seniorParent160m.rate264.basicTaxLossKrw)} + 경로우대 ${formatKrwPrecise(seniorParent160m.rate264.seniorTaxLossKrw)} (양도세 절감은 ${formatKrwPrecise(seniorParent160m.marginalCgtSavedOver1mKrw)})`,
        tone: 'pressure',
      },
      {
        label: '연말 복구 필요 손익통산액',
        value: formatKrwPrecise(seniorParent160m.requiredLossHarvestKrw),
        detail: `평가손실 ${formatKrwPrecise(seniorParent160m.requiredLossHarvestKrw)} 상계 시 순차익 100만 원 회복 · 추가세 ${formatKrwPrecise(seniorParentAfterTlh.rate264.totalExtraTaxKrw)}`,
        tone: 'benefit',
      },
    ],
    comparisonTable: {
      caption: '만 70세 이상 부모님 해외주식 순양도차익 160만 원 실현 시 자녀 한계세율 구간별 연말정산 추가 세부담',
      headers: ['구분', '기본공제 상실 (150만)', '경로우대 상실 (100만)', '자녀 총 추가세', '가구 순손실'],
      rows: [
        [
          '사전 60만 손익통산 (순차익 100만 유지)',
          formatKrwPrecise(seniorParentAfterTlh.rate264.basicTaxLossKrw),
          formatKrwPrecise(seniorParentAfterTlh.rate264.seniorTaxLossKrw),
          formatKrwPrecise(seniorParentAfterTlh.rate264.totalExtraTaxKrw),
          '0원 (250만 소득공제 유지)',
        ],
        [
          '자녀 한계세율 16.5% (과표 1,400만~5,000만)',
          formatKrwPrecise(seniorParent160m.rate165.basicTaxLossKrw),
          formatKrwPrecise(seniorParent160m.rate165.seniorTaxLossKrw),
          formatKrwPrecise(seniorParent160m.rate165.totalExtraTaxKrw),
          formatKrwPrecise(seniorParent160m.rate165.netHouseholdLossKrw),
        ],
        [
          '자녀 한계세율 26.4% (과표 5,000만~8,800만)',
          formatKrwPrecise(seniorParent160m.rate264.basicTaxLossKrw),
          formatKrwPrecise(seniorParent160m.rate264.seniorTaxLossKrw),
          formatKrwPrecise(seniorParent160m.rate264.totalExtraTaxKrw),
          formatKrwPrecise(seniorParent160m.rate264.netHouseholdLossKrw),
        ],
        [
          '자녀 한계세율 38.5% (과표 8,800만~1.5억)',
          formatKrwPrecise(seniorParent160m.rate385.basicTaxLossKrw),
          formatKrwPrecise(seniorParent160m.rate385.seniorTaxLossKrw),
          formatKrwPrecise(seniorParent160m.rate385.totalExtraTaxKrw),
          formatKrwPrecise(seniorParent160m.rate385.netHouseholdLossKrw),
        ],
      ],
    },
    boundaryHeading: '만 70세 이상 부모님 계좌에서 250만 원 공제가 함께 빠지는 까닭',
    boundaryParagraphs: [
      `만 70세 이상 직계존속을 부양하는 직장인 자녀는 연말정산에서 일반 부양가족보다 공제 규모가 크다. 소득세법 제50조 기본공제 150만 원에 소득세법 제51조 경로우대 추가공제 100만 원이 얹혀 부모님 한 분당 총 ${formatKrwPrecise(seniorParent160m.combinedDeductionBaseKrw)}의 소득공제를 받기 때문이다. 문제는 경로우대 추가공제가 기본공제 대상자 자격을 전제로 한다는 점이다. 부모님 명의 계좌에서 미국주식을 팔아 연간 순매매차익이 160만 원이 되면 250만 원 양도세 기본공제 덕분에 부모님 양도세는 0원이지만, 부양가족 소득요건 100만 원을 60만 원 넘겨 250만 원 소득공제 전체가 한꺼번에 사라진다.`,
      `자녀의 과세표준 구간에 따라 체감 타격은 가파르게 커진다. 한계세율 16.5% 구간은 기본공제 24만 7,500원과 경로우대 16만 5,000원을 합쳐 ${formatKrwPrecise(seniorParent160m.rate165.totalExtraTaxKrw)}, 26.4% 구간은 기본공제 39만 6,000원과 경로우대 26만 4,000원을 합쳐 ${formatKrwPrecise(seniorParent160m.rate264.totalExtraTaxKrw)}, 38.5% 구간은 기본공제 57만 7,500원과 경로우대 38만 5,000원을 합쳐 ${formatKrwPrecise(seniorParent160m.rate385.totalExtraTaxKrw)}의 연말정산 세금이 즉시 늘어난다. 100만 원을 넘어 60만 원을 더 익절해 아낀 양도세는 최대 ${formatKrwPrecise(seniorParent160m.marginalCgtSavedOver1mKrw)}(60만 원 × 22%)에 불과하므로 26.4% 구간만 되어도 가구 전체로 ${formatKrwPrecise(seniorParent160m.rate264.netHouseholdLossKrw)} 순손실이 발생한다.`,
      `대응 순서는 시점에 따라 나뉜다. 아직 12월 결제 마감 전이라면 부모님 계좌의 평가손실 종목을 최소 ${formatKrwPrecise(seniorParent160m.requiredLossHarvestKrw)} 이상 매도해 연간 해외주식 순차익을 100만 원 이하로 끌어내리면 기본공제와 경로우대 250만 원이 모두 유지된다. 이미 과세연도가 끝났다면 2월 연말정산이나 5월 종합소득세 신고 때 부모님을 기본공제 대상에서 제외해 과다공제 가산세를 막고, 소득 요건과 무관하게 살아남는 만 65세 이상 부모님 의료비 세액공제(지출액 한도 없음, 총급여 3% 초과분 15%)만은 빠뜨리지 말고 챙긴다.`,
    ],
    checkpoints: [
      {
        title: '국민연금 수령 부모님은 공적연금 소득금액과 해외주식 차익 합산 주의',
        detail:
          '2002년 이후 납입분 국민연금 과세 대상 수령액이 연 516만 원을 넘으면 연금소득공제를 빼고도 공적연금 소득금액만으로 이미 100만 원을 초과한다. 노부모님이 국민연금을 받고 있다면 주식 매도 전에 전년도 연금소득 원천징수영수증의 과세연금소득금액부터 확인해야 한다.',
      },
      {
        title: '부양가족 탈락 시 부모님 신용카드와 보험료는 제외되나 만 65세 의료비는 한도 없이 유지',
        detail:
          '부모님이 소득 100만 원을 넘겨 기본공제와 경로우대에서 빠지면 부모님 명의 신용카드·현금영수증과 보장성 보험료 공제는 함께 탈락한다. 반면 자녀가 직접 부담한 만 65세 이상 부모님 병원비와 약값은 소득·나이 제한 없이 공제 한도도 적용받지 않고 의료비 세액공제를 받을 수 있다.',
      },
      {
        title: '따로 사는 부모님과 형제자매 중복공제 불가 원칙 확인',
        detail:
          '직계존속은 주소지가 달라도 주거 형편상 별거하며 실제로 부양한다면 만 60세 이상·소득금액 100만 원 이하 요건으로 공제된다. 단, 형제자매 중 한 명만 공제받을 수 있으므로 연말정산 간소화 자료 동의 전 가족 간 공제 담당자를 미리 정해 중복공제 추징을 막는다.',
      },
    ],
    faqs: [
      {
        question: '연말정산 판정기에서 부모님 추가 세부담이 40만 원으로 나오는데 왜 66만 원과 다른가요?',
        answer:
          '연말정산 부양가족 100만 판정기는 만 60~69세 일반 직계존속 기본공제 150만 원(26.4% 기준 39만 6,000원, 약 40만 원)을 기본값으로 계산한다. 부모님이 만 70세 이상이라면 여기에 경로우대 추가공제 100만 원 상실분(26만 4,000원)이 더해져 실제 추가 세부담이 66만 원으로 커진다.',
      },
      {
        question: '부모님 해외주식 수익이 160만 원인데 연말정산에 모르고 올려 공제받으면 어떻게 되나요?',
        answer:
          '국세청은 다음 해 5월 해외주식 양도소득세 신고 자료와 연말정산 인적공제 명단을 교차 검증해 과다공제 안내문을 발송한다. 5월 종합소득세 확정신고 기간 안에 자진 수정신고해 차액을 납부하면 가산세가 없지만, 5월을 넘겨 추징되면 과소신고 가산세 10%와 납부지연 가산세가 추가된다.',
      },
      {
        question: '만 70세 부모님이 미국주식을 팔지 않고 분기 배당금만 연 160만 원 받으면 탈락하나요?',
        answer:
          '국내외 금융기관에서 정상 원천징수되어 분리과세로 종결되는 이자·배당소득은 연간 합계 2,000만 원 이하일 때 부양가족 소득금액 100만 원 계산에서 제외된다. 따라서 매매차익 없이 원천징수된 배당 160만 원만 받았다면 부양가족과 경로우대 공제가 유지된다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 소득세법 제50조 기본공제',
        url: 'https://www.law.go.kr/법령/소득세법/제50조',
        note: '직계존속 만 60세 이상 및 연간 소득금액 100만 원 이하 기본공제 150만 원 요건',
      },
      {
        name: '국가법령정보센터 소득세법 제51조 추가공제 (경로우대)',
        url: 'https://www.law.go.kr/법령/소득세법/제51조',
        note: '기본공제 대상자 중 만 70세 이상 경로우대 연 100만 원 추가공제 근거',
      },
      {
        name: '국세청 연말정산 인적공제 및 의료비 세액공제 안내',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=6591&cntntsId=7870',
        note: '부양가족 과다공제 5월 정정 안내 및 만 65세 이상 의료비 한도 없음 예외 기준',
      },
    ],
    siblingSlugs: [
      'dependent-1m-child-180m-trap',
      'us-stock-tax-loss-harvesting-rebuy',
      'dividend-tax-10m-nhis-dependent-cliff',
    ],
    relatedBriefingSlug: 'us-stock-dependent-1m-deduction-minor-gift',
    relatedBriefingTitle: '해외주식 수익 100만 원 초과 연말정산 부양가족 탈락과 예외 공제',
  },
  {
    slug: 'dividend-tax-25m-isa-split',
    canonicalPath: '/tools/scenarios/dividend-tax-25m-isa-split',
    category: 'productive_isa_dividend',
    title: '연 배당 2,500만 원 일반계좌 몰아두기 대 중개형 ISA 분산 세후 비교',
    seoTitle: '연 배당 2,500만 원(국내 1,200만 미국 1,300만) 일반계좌 vs 중개형 ISA 분산 세금과 건보료 비교',
    summary:
      '연 배당 2,500만 원을 일반계좌에 모으면 종합과세와 보수외 건보료가 열리지만 국내 배당 1,200만 원을 중개형 ISA로 빼면 연 100만 원 넘게 아낀다.',
    seoDescription:
      '국내 배당 1,200만 원과 미국 배당 1,300만 원(연 2,500만 원)을 일반계좌에만 모았을 때 종합소득세 추가세, 직장인 보수외 건보료, 피부양자 탈락과 중개형 ISA 분산 배치 세후 격차 검산표입니다.',
    asOf: '2026-12-26',
    calculatorHref: '/tools/dividend-tax?kr=1200&us=1300&int=0&other=5400&ins=employee',
    calculatorLabel: '연 배당 2,500만 원 세금과 ISA 절감 계산하기',
    calculatorName: '배당소득세 금융소득종합과세 건보료 계산기',
    keyMetrics: [
      {
        label: '일반계좌 몰아두기 총부담 (직장인)',
        value: formatKrwPrecise(div25mSplit.employeeAllGeneral.totalBurdenKrw),
        detail: `원천세 ${formatKrwPrecise(div25mSplit.employeeAllGeneral.totalWithheldTaxKrw)} + 추가 종소세 ${formatKrwPrecise(div25mSplit.employeeAllGeneral.additionalTotalTaxKrw)} + 건보 ${formatKrwPrecise(div25mSplit.employeeAllGeneral.nhisImpact.annualTotalNhisKrw)}`,
        tone: 'pressure',
      },
      {
        label: '국내 1,200만 ISA 분산 시 연간 절감',
        value: formatKrwPrecise(div25mSplit.fullSplitAnnualSavingsKrw),
        detail: `총부담 ${formatKrwPrecise(div25mSplit.fullSplitTotalBurdenKrw)} · 세후 연 ${formatKrwPrecise(div25mSplit.fullSplitAnnualNetKrw)} 수령`,
        tone: 'benefit',
      },
      {
        label: '피부양자 일반계좌 유지 시 건보 폭탄',
        value: `연 ${formatKrwPrecise(div25mSplit.dependentAllGeneral.nhisImpact.annualTotalNhisKrw)}`,
        detail: `국내 1,200만 ISA 이전 시 피부양자 유지로 연 ${formatKrwPrecise(div25mSplit.dependentIsaAnnualSavingsKrw)} 절감`,
        tone: 'accent',
      },
    ],
    comparisonTable: {
      caption: '연 배당 2,500만 원(국내 1,200만 + 미국 1,300만, 직장인 과표 5,400만 기본) 계좌 배치별 세금과 2026년 건보료 검산',
      headers: ['구분', '일반계좌 금융소득', '세금 합계', '추가 건보료 (연)', '연간 세후 수령'],
      rows: [
        [
          '직장인 일반계좌 전액 (과표 5,400만)',
          '2,500만 원 (종합과세)',
          formatKrwPrecise(div25mSplit.employeeAllGeneral.totalTaxKrw),
          formatKrwPrecise(div25mSplit.employeeAllGeneral.nhisImpact.annualTotalNhisKrw),
          formatKrwPrecise(div25mSplit.employeeAllGeneral.annualNetAfterAllKrw),
        ],
        [
          '직장인 일반계좌 전액 (과표 9,000만)',
          '2,500만 원 (35% 구간)',
          formatKrwPrecise(div25mSplit.highSalaryAllGeneral.totalTaxKrw),
          formatKrwPrecise(div25mSplit.highSalaryAllGeneral.nhisImpact.annualTotalNhisKrw),
          formatKrwPrecise(div25mSplit.highSalaryAllGeneral.annualNetAfterAllKrw),
        ],
        [
          '국내 600만 ISA 부분 분산 (직장인)',
          '1,900만 원 (분리종결)',
          formatKrwPrecise(div25mSplit.partialSplitTotalBurdenKrw),
          '0원',
          formatKrwPrecise(div25mSplit.partialSplitAnnualNetKrw),
        ],
        [
          '국내 1,200만 전액 ISA 분산 (직장인)',
          '1,300만 원 (미국 직투만)',
          formatKrwPrecise(div25mSplit.fullSplitTotalBurdenKrw),
          '0원',
          formatKrwPrecise(div25mSplit.fullSplitAnnualNetKrw),
        ],
        [
          '은퇴 피부양자 일반계좌 전액 (탈락)',
          '2,500만 원 (지역 전환)',
          formatKrwPrecise(div25mSplit.dependentAllGeneral.totalTaxKrw),
          `${formatKrwPrecise(div25mSplit.dependentAllGeneral.nhisImpact.annualTotalNhisKrw)}+`,
          formatKrwPrecise(div25mSplit.dependentAllGeneral.annualNetAfterAllKrw),
        ],
      ],
    },
    boundaryHeading: '연 2,500만 원 배당 포트폴리오에서 국내 1,200만 원을 먼저 ISA로 옮기는 계산',
    boundaryParagraphs: [
      `국내 배당 1,200만 원과 미국 배당 1,300만 원을 합쳐 연간 배당 2,500만 원을 모두 일반 위탁계좌에서 받으면 금융소득 2,000만 원 경계를 500만 원 넘긴다. 과세표준 5,400만 원(연봉 약 8,000만 원) 직장가입자 기준으로 이미 뗀 원천세 ${formatKrwPrecise(div25mSplit.employeeAllGeneral.totalWithheldTaxKrw)} 외에 5월 종합소득세 추가분 ${formatKrwPrecise(div25mSplit.employeeAllGeneral.additionalTotalTaxKrw)}과 보수외 소득월액 건강보험료 연 ${formatKrwPrecise(div25mSplit.employeeAllGeneral.nhisImpact.annualTotalNhisKrw)}(초과 500만 원 × 8.13%)가 겹쳐 연간 총부담이 ${formatKrwPrecise(div25mSplit.employeeAllGeneral.totalBurdenKrw)}에 이른다. 연봉 1.2억 원(과표 9,000만 원) 구간이라면 세금과 건보료 합계가 ${formatKrwPrecise(div25mSplit.highSalaryAllGeneral.totalBurdenKrw)}까지 올라간다.`,
      `해법은 일반계좌에 남는 금융소득을 2,000만 원 아래로 내리면서 국내 배당의 세율 자체를 15.4%에서 9.9%(200만 비과세)로 낮추는 중개형 ISA 분산 배치다. 국내 배당의 절반인 600만 원만 중개형 ISA로 옮겨도 일반계좌 금융소득이 1,900만 원으로 내려와 종합과세와 보수외 건보료가 동시에 사라지며 연간 ${formatKrwPrecise(div25mSplit.partialSplitAnnualSavingsKrw)}을 아낀다. 국내 배당 1,200만 원 전체를 중개형 ISA(일반형 200만 비과세 + 초과 1,000만 × 9.9% = ${formatKrwPrecise(div25mSplit.fullSplitIsaTaxKrw)})에 담고 일반계좌에는 미국 배당 1,300만 원(15% 원천징수 종결)만 두면 총부담이 ${formatKrwPrecise(div25mSplit.fullSplitTotalBurdenKrw)}으로 줄어 연간 ${formatKrwPrecise(div25mSplit.fullSplitAnnualSavingsKrw)}의 세후 현금을 더 손에 쥔다.`,
      `은퇴 후 자녀 직장건강보험 피부양자라면 분산 배치의 체감 폭이 훨씬 크다. 일반계좌에서 2,500만 원을 그대로 받으면 합산소득 2,000만 원 기준을 넘겨 지역가입자로 전환되며 소득분 건보료만 연 ${formatKrwPrecise(div25mSplit.dependentAllGeneral.nhisImpact.annualTotalNhisKrw)}(주택 재산보험료 별도)이 부과된다. 국내 배당 1,200만 원을 중개형 ISA로 빼내 일반계좌를 미국 배당 1,300만 원으로 줄이면 재산과표 5.4억 이하 무연금 피부양자는 자격을 그대로 지켜 세금과 건보료를 합쳐 연 ${formatKrwPrecise(div25mSplit.dependentIsaAnnualSavingsKrw)} 이상 방어한다.`,
    ],
    checkpoints: [
      {
        title: '종합과세 대상자가 된 뒤에는 3년간 중개형 ISA 신규 가입과 연장 차단',
        detail:
          '배당금이 2,000만 원을 넘겨 금융소득종합과세 대상자로 확정되면 직전 3개 과세연도 이력에 걸려 새 중개형 ISA를 열거나 만기를 연장할 수 없다. 연간 이자·배당이 1,500만~1,800만 원에 올라온 시점에 미리 ISA를 개설해 납입 한도를 쌓아둬야 한다.',
      },
      {
        title: '고재산 피부양자(재산과표 5.4억 초과)는 미국 배당 1,300만 원도 1,000만 원 이하로 조절',
        detail:
          '재산세 과세표준이 5억 4,000만 원을 초과하는 피부양자는 금융소득 1,000만 원만 넘겨도 탈락한다. 이 경우 국내 배당 1,200만 원을 ISA로 옮긴 뒤에도 미국 배당 1,300만 원이 1,000만 원 절벽 위에 남으므로 일부를 연금계좌나 성장형 자산으로 추가 분산해야 한다.',
      },
      {
        title: '2027년 생산적금융 ISA 병행 시 국내 배당 1,200만 원 9.9% 세금마저 0원 전환 가능',
        detail:
          '기존 중개형 ISA는 비과세 200만 원 초과분 1,000만 원에 9.9%(99만 원) 분리과세가 붙지만, 2027년 시행 국민성장형 생산적금융 ISA에 국내 고배당주를 담으면 이자·배당 전액 비과세로 99만 원까지 추가 절감할 여지가 열린다.',
      },
    ],
    faqs: [
      {
        question: '이미 일반계좌에 보유한 국내 배당주 1,200만 원어치 배당 재원을 중개형 ISA로 주식을 그대로 옮길 수 있나요?',
        answer:
          '불가능하다. 중개형 ISA는 현금 납입만 허용되므로 일반계좌의 국내 주식을 매도해 현금으로 ISA 연간 납입한도(연 2,000만 원, 미사용 이월 합산 총 1억 원) 안에 입금한 뒤 다시 매수해야 한다. 국내 상장주식 소액주주 매매차익은 비과세라 갈아타기 양도세 부담이 없다.',
      },
      {
        question: '미국 개별 배당주(배당 1,300만 원)도 중개형 ISA에 넣으면 비과세가 되나요?',
        answer:
          '중개형 ISA에서는 미국 증시 상장 개별 주식이나 SCHD 같은 해외 상장 ETF를 직접 살 수 없다. 대신 국내 거래소에 상장된 미국배당다우존스 ETF 같은 국내상장 해외 ETF를 매수하면 국내 분리과세·건보료 제외 효과를 얻을 수 있다(단, 미국 현지 15% 원천징수는 동일).',
      },
      {
        question: '중개형 ISA에서 받은 국내 배당 1,200만 원이 3년 만기 정산 때 금융소득종합과세에 합산되나요?',
        answer:
          '합산되지 않는다. 중개형 ISA에서 발생한 이자·배당과 매매손익은 만기·해지 시점에 순이익 200만 원(서민형 400만 원)까지 비과세, 초과분은 9.9% 분리과세로 완전히 종결되어 종합소득세와 건강보험료 소득 산정에서 전액 제외된다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 조세특례제한법 제91조의18 ISA 비과세 및 9.9% 분리과세',
        url: 'https://www.law.go.kr/법령/조세특례제한법/제91조의18',
        note: '중개형 ISA 금융소득종합과세 제외 및 직전 3개년 종합과세 대상자 가입 제한 규정',
      },
      {
        name: '국세청 금융소득종합과세 및 배당세액공제 안내',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2227&cntntsId=7667',
        note: '연간 이자·배당 2,000만 원 초과 종합소득 합산과 외국납부세액공제 산정 기준',
      },
      {
        name: '국민건강보험공단 보수외 소득월액 및 피부양자 자격 기준',
        url: 'https://www.nhis.or.kr/nhis/policy/wbhada01700m01.do',
        note: '직장가입자 보수외 2,000만 원 초과 2026년 7.19% 부과 및 피부양자 소득 탈락 기준',
      },
    ],
    siblingSlugs: [
      'dividend-tax-22m-employee-comprehensive',
      'dividend-tax-10m-nhis-dependent-cliff',
      'productive-isa-us-etf-investor-split',
    ],
    relatedBriefingSlug: 'us-stock-dividend-vs-capital-gain-health-insurance',
    relatedBriefingTitle: '미국주식 배당과 금융소득종합과세, 건강보험료 피부양자 기준',
  },
];
