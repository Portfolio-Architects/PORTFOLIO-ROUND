import {
  computeIsaMaturity300mTransferCase,
  computePension600Irp300RefundCase,
  computeUsStockLossHarvestRebuyCase,
  computeUsStockSpouseGift30mCase,
  formatKrwPrecise,
  formatManApprox,
} from '../../lib/scenarios/calculations.js';
import type { UtilityScenario } from '../../lib/scenarios/types.js';

// Scenario 13: 연금저축 600만 + IRP 300만 (총 900만 원) 세액공제 환급과 중도인출 16.5% 비교
const pensionCase = computePension600Irp300RefundCase({
  horizonYears: 15,
  annualPriceReturnPct: 7.5,
  annualDividendYieldPct: 1.3,
});

// Scenario 14: ISA 3년 만기 자금 3,000만 원 60일 내 연금전환 추가 300만 원 공제와 3년 주기 순환
const isaTransferCase = computeIsaMaturity300mTransferCase({
  transferAmountKrw: 30_000_000,
  monthlyContributionKrw: 1_500_000,
  horizonYears: 15,
});

// Scenario 15: 해외주식 연말 손익통산 (수익 500만 / 손실 250만 -> 양도세 0원) 및 즉시 재매수
const tlhRebuyCase = computeUsStockLossHarvestRebuyCase({
  grossGainKrw: 5_000_000,
  harvestLossKrw: 2_500_000,
  partialHarvestLossKrw: 1_500_000,
  losingPositionSellProceedsKrw: 10_000_000,
});

// Scenario 16: 미국주식 수익 3,000만 원 단독 매도 vs 배우자 증여 (원금 7,000만 + 차익 3,000만 = 1억 원)
const spouseGiftCase = computeUsStockSpouseGift30mCase({
  grossGainKrw: 30_000_000,
  principalKrw: 70_000_000,
  overLimitMarketValueKrw: 750_000_000,
});

export const TAX_SAVING_AND_YEAREND_SCENARIOS: readonly UtilityScenario[] = [
  {
    slug: 'tax-saving-pension-600-irp-300-refund',
    canonicalPath: '/tools/scenarios/tax-saving-pension-600-irp-300-refund',
    category: 'tax_saving_accounts',
    title: '연금저축 600만과 IRP 300만 세액공제 환급과 중도인출 세금 비교',
    seoTitle: '연금저축 600만 IRP 300만 세액공제 148만 5,000원 환급과 중도인출 16.5% 비교',
    summary:
      '연금저축 600만 원과 IRP 300만 원을 합쳐 연 900만 원을 채우면 총급여 5,500만 원 기준에 따라 148만 5,000원 또는 118만 8,000원을 돌려받는다.',
    seoDescription:
      '연금저축 600만 원, IRP 300만 원 합산 900만 원 납입 시 총급여 5,500만 원 이하 16.5%(148.5만 원)와 초과 13.2%(118.8만 원) 환급액, 만 55세 전 중도인출 16.5% 기타소득세 역전 계산표입니다.',
    asOf: '2026-12-26',
    calculatorHref:
      '/tools/tax-saving-accounts?preset=sp500&bracket=band_50m_55m&monthly=80&years=15&strategy=pension_only&withdraw=pension_55',
    calculatorLabel: '연금저축 IRP 세액공제 시뮬레이터 열기',
    calculatorName: '절세계좌 조합 시뮬레이터',
    keyMetrics: [
      {
        label: '총급여 5,500만 이하 환급 (16.5%)',
        value: formatKrwPrecise(pensionCase.fullRefundUnder55mKrw),
        detail: `연금저축 ${formatKrwPrecise(pensionCase.pensionOnlyRefundUnder55mKrw)} + IRP ${formatKrwPrecise(pensionCase.irpExtraRefundUnder55mKrw)}`,
        tone: 'benefit',
      },
      {
        label: '총급여 5,500만 초과 환급 (13.2%)',
        value: formatKrwPrecise(pensionCase.fullRefundOver55mKrw),
        detail: `5,500만 이하 구간 대비 연 ${formatKrwPrecise(pensionCase.bracketRefundGapKrw)} 차이`,
        tone: 'accent',
      },
      {
        label: '원금 900만 중도인출 세금 (16.5%)',
        value: formatKrwPrecise(pensionCase.earlyCancelTaxOnPrincipalKrw),
        detail: `5,500만 초과 구간은 원금만 따져도 ${formatKrwPrecise(pensionCase.over55mEarlyCancelNetPrincipalLossKrw)} 역전`,
        tone: 'pressure',
      },
    ],
    comparisonTable: {
      caption: '연금저축 600만 + IRP 300만(월 75만 원, 15년 S&P500 적립 가정) 총급여 구간 및 인출 방식 비교',
      headers: ['구분', '연간 납입액', '적용 세율', '1년 세액공제 환급', '15년 세후 실수령'],
      rows: [
        [
          '연금저축 단독 (5,500만 이하)',
          formatKrwPrecise(pensionCase.pensionOnlyContributionKrw),
          '16.5% 환급',
          formatKrwPrecise(pensionCase.pensionOnlyRefundUnder55mKrw),
          '주식형 ETF 100% 운용 가능',
        ],
        [
          '연금 600만 + IRP 300만 (5,500만 이하)',
          formatKrwPrecise(pensionCase.totalCreditContributionKrw),
          '16.5% 환급',
          formatKrwPrecise(pensionCase.fullRefundUnder55mKrw),
          `${formatManApprox(pensionCase.simUnder55mPension55NetKrw)} (만 55세 수령)`,
        ],
        [
          '연금 600만 + IRP 300만 (5,500만 초과)',
          formatKrwPrecise(pensionCase.totalCreditContributionKrw),
          '13.2% 환급',
          formatKrwPrecise(pensionCase.fullRefundOver55mKrw),
          `${formatManApprox(pensionCase.simOver55mPension55NetKrw)} (만 55세 수령)`,
        ],
        [
          '5,500만 이하 만 55세 전 중도해지',
          formatKrwPrecise(pensionCase.totalCreditContributionKrw),
          '16.5% 기타소득세',
          '원금 환급분 전액 상쇄',
          `${formatManApprox(pensionCase.simUnder55mEarlyCancelNetKrw)} (수익에도 16.5%)`,
        ],
        [
          '5,500만 초과 만 55세 전 중도해지',
          formatKrwPrecise(pensionCase.totalCreditContributionKrw),
          '16.5% 기타소득세',
          `원금 기준 -${formatKrwPrecise(pensionCase.over55mEarlyCancelNetPrincipalLossKrw)}`,
          `${formatManApprox(pensionCase.simOver55mEarlyCancelNetKrw)} (정상 대비 -${formatManApprox(pensionCase.simOver55mEarlyCancelPenaltyGapKrw)})`,
        ],
      ],
    },
    boundaryHeading: '연금저축 600만 먼저 채우고 IRP 300만 얹는 순서와 중도인출 경계',
    boundaryParagraphs: [
      `세법상 개인이 세액공제를 받을 수 있는 연금계좌 연간 한도는 연금저축과 IRP(개인형 퇴직연금)를 합쳐 최대 ${formatKrwPrecise(pensionCase.totalCreditContributionKrw)}이다. 이 가운데 연금저축 단독 한도가 ${formatKrwPrecise(pensionCase.pensionOnlyContributionKrw)}이므로, 나머지 ${formatKrwPrecise(pensionCase.irpAdditionalContributionKrw)}을 IRP에 채워야 한도를 끝까지 쓴다. 근로소득 총급여 5,500만 원(종합소득금액 4,500만 원) 이하 직장인은 지방소득세 포함 16.5%가 적용되어 연 ${formatKrwPrecise(pensionCase.fullRefundUnder55mKrw)}을 돌려받고, 5,500만 원을 넘으면 13.2%로 낮아져 ${formatKrwPrecise(pensionCase.fullRefundOver55mKrw)}을 환급받는다.`,
      'IRP 하나에 900만 원을 몰아넣어도 세액공제 액수는 같지만, 실전에서는 연금저축 600만 원을 먼저 채우고 IRP에 300만 원만 넣는 배치가 유리하다. 연금저축펀드는 주식형 ETF를 100% 담을 수 있고 급할 때 일부 금액만 부분 인출할 수 있는 반면, IRP는 적립금의 30%를 예금·채권혼합형 같은 안전자산으로 묶어둬야 하며 무주택자 주택구입이나 6개월 이상 요양 같은 법정 사유가 아니면 부분 인출이 막혀 계좌 전체를 해지해야 한다.',
      `만 55세 이전 중도해지 패널티는 총급여 구간에 따라 손익이 크게 갈린다. 세액공제 받은 원금과 운용수익 전체에 일괄 16.5% 기타소득세가 부과되므로, 총급여 5,500만 원 초과자가 13.2%를 환급받고 중도해지하면 원금 900만 원만 따져도 ${formatKrwPrecise(pensionCase.over55mEarlyCancelNetPrincipalLossKrw)}을 더 토해낸다. 연 900만 원씩 15년(S&P500 적립 기준) 굴릴 때 만 55세 연금수령(${formatManApprox(pensionCase.simOver55mPension55NetKrw)})과 중도해지(${formatManApprox(pensionCase.simOver55mEarlyCancelNetKrw)})의 세후 잔고 격차는 ${formatManApprox(pensionCase.simOver55mEarlyCancelPenaltyGapKrw)}까지 벌어지므로 3~5년 안에 쓸 목돈은 중개형 ISA에 따로 빼둬야 한다.`,
    ],
    checkpoints: [
      {
        title: '연말정산 결정세액이 0원이면 세액공제 환급도 0원',
        detail:
          '연금계좌 세액공제는 이미 낸 근로소득세(결정세액) 한도 안에서만 돌려준다. 사회초년생이나 중소기업 취업자 소득세 감면으로 결정세액이 60만 원뿐이라면 900만 원을 넣어도 환급 상한이 60만 원에 묶인다.',
      },
      {
        title: 'IRP는 법정 사유 외 부분 인출 불가로 전액 해지 위험',
        detail:
          'IRP 계좌에 퇴직금과 개인 납입금을 함께 담아두었다가 일반 중도해지를 하면 퇴직소득세 감면 혜택과 개인 세액공제 추징이 한꺼번에 터진다. 퇴직금 수령용 IRP와 세액공제 납입용 IRP를 분리 개설해 두면 충격이 줄어든다.',
      },
      {
        title: '12월 31일 은행 영업시간과 금융사 입금 마감 확인',
        detail:
          '연금저축과 IRP 세액공제는 해당 연도 12월 31일 입금 완료분까지 인정된다. 연말 마지막 날 저녁 이체는 금융사 전산 마감으로 다음 해 입금 처리될 수 있어 12월 30일 오후까지 이체를 마치는 편이 안전하다.',
      },
    ],
    faqs: [
      {
        question: 'IRP에만 900만 원을 한 번에 넣어도 148만 5,000원 공제가 그대로 되나요?',
        answer:
          '세액공제 한도는 연금저축과 IRP 합산 900만 원이므로 IRP 단독 900만 원 납입도 148만 5,000원(5,500만 초과 118만 8,000원) 공제를 받는다. 다만 IRP 안전자산 30% 의무와 부분 인출 불가 제약 때문에 600만 원까지는 연금저축을 우선 쓰는 편이 운용 유연성이 높다.',
      },
      {
        question: '세액공제를 받지 않은 연금저축 원금을 중도 인출해도 16.5%를 떼나요?',
        answer:
          '떼지 않는다. 소득세법상 연금저축은 세액공제를 받지 않은 납입 원금이 1순위로 먼저 출금되며 이 금액에는 기타소득세 16.5%가 붙지 않는다. 단, 금융사에 연금보험료 등 소득·세액공제 확인서를 제출해 미공제 원금을 입증해야 한다.',
      },
      {
        question: '만 55세 이후 사적연금을 연간 1,500만 원 넘게 받으면 어떻게 과세되나요?',
        answer:
          '사적연금 수령액이 연 1,500만 원 이하이면 연령별 3.3~5.5% 저율 연금소득세로 끝난다. 연 1,500만 원을 초과하더라도 종합소득 합산과 16.5% 분리과세 중 세금이 적은 쪽을 납세자가 선택할 수 있다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 소득세법 제59조의3 연금계좌세액공제',
        url: 'https://www.law.go.kr/법령/소득세법/제59조의3',
        note: '연금저축 600만 원, IRP 합산 900만 원 공제 한도 및 총급여 5,500만 원 기준 16.5%·13.2% 세율',
      },
      {
        name: '국세청 연말정산 안내 (연금계좌 세액공제)',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=6591&cntntsId=7870',
        note: '결정세액 한도 내 공제 적용 및 중도 인출 시 16.5% 기타소득세 과세 기준',
      },
      {
        name: '금융위원회 개인형 퇴직연금 운용 규정 안내',
        url: 'https://www.fsc.go.kr/',
        note: 'IRP 위험자산 70% 한도 및 안전자산 30% 의무 편입 기준',
      },
    ],
    siblingSlugs: [
      'tax-saving-isa-maturity-300m-transfer',
      'us-etf-dividend-dow-isa-vs-pension',
      'productive-isa-youth-dual-account',
    ],
    relatedBriefingSlug: 'pension-savings-600-vs-irp-300-tax-credit-order',
    relatedBriefingTitle: '연금저축 600만 원과 IRP 300만 원 납입 순서와 세액공제',
  },
  {
    slug: 'tax-saving-isa-maturity-300m-transfer',
    canonicalPath: '/tools/scenarios/tax-saving-isa-maturity-300m-transfer',
    category: 'tax_saving_accounts',
    title: 'ISA 3년 만기 자금 연금계좌 전환 300만 원 추가 세액공제와 3년 순환 효과',
    seoTitle: 'ISA 만기 60일 내 연금전환 300만 원 추가 세액공제와 3년 재가입 순환 비교',
    summary:
      '중개형 ISA 3년 만기 자금 3,000만 원을 60일 안에 연금계좌로 옮기면 10%인 300만 원이 추가 세액공제 한도에 얹혀 연 최대 198만 원까지 환급된다.',
    seoDescription:
      'ISA 3년 의무기간 만기 후 60일 이내 연금저축 또는 IRP 전환 시 10%(최대 300만 원) 추가 세액공제 환급액(49.5만·39.6만 원)과 3년 주기 재가입 풍차 15년 시뮬레이션 비교입니다.',
    asOf: '2026-12-26',
    calculatorHref:
      '/tools/tax-saving-accounts?preset=sp500&bracket=over_55m&monthly=150&years=15&strategy=combo_optimal&withdraw=pension_55',
    calculatorLabel: 'ISA 만기 연금전환 15년 효과 계산하기',
    calculatorName: '절세계좌 조합 시뮬레이터',
    keyMetrics: [
      {
        label: '만기 전환 추가 세액공제 한도',
        value: formatKrwPrecise(isaTransferCase.additionalCreditBaseKrw),
        detail: `${formatKrwPrecise(isaTransferCase.transferAmountKrw)} 이체 × 10% (기존 900만 포함 연 ${formatKrwPrecise(isaTransferCase.combinedCreditLimitYearKrw)})`,
        tone: 'accent',
      },
      {
        label: '전환 단독 1회 추가 환급액',
        value: `${formatKrwPrecise(isaTransferCase.extraRefundOver55mKrw)} ~ ${formatKrwPrecise(isaTransferCase.extraRefundUnder55mKrw)}`,
        detail: `총급여 5,500만 초과 13.2% / 이하 16.5% (합산 최대 ${formatKrwPrecise(isaTransferCase.combinedRefundUnder55mKrw)})`,
        tone: 'benefit',
      },
      {
        label: '15년 연금전환 순환 세후',
        value: formatManApprox(isaTransferCase.simComboWithTransferNetKrw),
        detail: `미전환 대비 +${formatManApprox(isaTransferCase.transferExtraAdvantageNetKrw)}, 직투 대비 +${formatManApprox(isaTransferCase.simComboWithTransferVsDirectKrw)}`,
        tone: 'benefit',
      },
    ],
    comparisonTable: {
      caption: '월 150만 원(연 1,800만 원), 15년 S&P500 적립(총급여 5,500만 초과) ISA 3년 만기 연금전환 순환 비교',
      headers: ['구분', '누적 세액공제 환급', 'ISA 전환 추가 환급', '15년 세후 실수령', '직투 대비 차이'],
      rows: [
        [
          '미국 직투 단독 (비교 기준)',
          '0원',
          '0원',
          formatManApprox(isaTransferCase.simDirectOnlyNetKrw),
          '기준',
        ],
        [
          '중개형 ISA 3년 재가입 단독',
          '0원',
          '0원',
          formatManApprox(isaTransferCase.simIsaOnlyWindmillNetKrw),
          `+${formatManApprox(isaTransferCase.simIsaOnlyWindmillNetKrw - isaTransferCase.simDirectOnlyNetKrw)}`,
        ],
        [
          '연금 900만 + ISA 3년 순환 (전환 미적용)',
          formatManApprox(
            isaTransferCase.simComboWithTransferTotalRefundKrw -
              isaTransferCase.simCumulativeTransferRefundKrw,
          ),
          '0원',
          formatManApprox(isaTransferCase.simComboWithoutTransferNetKrw),
          `+${formatManApprox(isaTransferCase.simComboWithoutTransferNetKrw - isaTransferCase.simDirectOnlyNetKrw)}`,
        ],
        [
          `연금 900만 + ISA 만기 연금전환 (${isaTransferCase.cycleCount}회 순환)`,
          formatManApprox(isaTransferCase.simComboWithTransferTotalRefundKrw),
          formatManApprox(isaTransferCase.simCumulativeTransferRefundKrw),
          formatManApprox(isaTransferCase.simComboWithTransferNetKrw),
          `+${formatManApprox(isaTransferCase.simComboWithTransferVsDirectKrw)}`,
        ],
      ],
    },
    boundaryHeading: 'ISA 3년 만기 자금을 60일 안에 옮겨야 하는 규정과 3년 재가입 순환 구조',
    boundaryParagraphs: [
      `중개형 ISA의 의무가입 기간 3년을 채우고 만기 해지한 날부터 60일 이내에 해지 자금을 연금저축이나 IRP로 옮기면, 전환 금액의 10%(최대 ${formatKrwPrecise(isaTransferCase.additionalCreditBaseKrw)})가 그해 연금 세액공제 한도에 별도로 더해진다. 만기 자금 ${formatKrwPrecise(isaTransferCase.transferAmountKrw)}을 이체하면 기존 연금 한도 900만 원과 합쳐 연 ${formatKrwPrecise(isaTransferCase.combinedCreditLimitYearKrw)}까지 공제가 열리며, 총급여 5,500만 원 이하 직장인은 전환분만으로 ${formatKrwPrecise(isaTransferCase.extraRefundUnder55mKrw)}(연간 합산 ${formatKrwPrecise(isaTransferCase.combinedRefundUnder55mKrw)}), 5,500만 원 초과자는 ${formatKrwPrecise(isaTransferCase.extraRefundOver55mKrw)}(합산 ${formatKrwPrecise(isaTransferCase.combinedRefundOver55mKrw)})을 돌려받는다.`,
      `이 구조를 3년마다 해지, 전환, 재가입으로 돌리는 방식이 이른바 ISA 3년 순환이다. 3년 만에 만기 정산을 끝내고 새 중개형 ISA를 열면 일반형 200만 원(서민형 400만 원) 비과세 한도가 다시 초기화되고, 만기 자금 3,000만 원을 연금계좌로 넘겨 추가 세액공제도 3년마다 반복 확보할 수 있다. 월 150만 원씩 15년(원금 2억 7,000만 원, S&P500 적립, 총급여 5,500만 초과) 시뮬레이션에서 전환 순환 조합(${formatManApprox(isaTransferCase.simComboWithTransferNetKrw)})은 미전환 조합(${formatManApprox(isaTransferCase.simComboWithoutTransferNetKrw)})보다 ${formatManApprox(isaTransferCase.transferExtraAdvantageNetKrw)}, 미국 직투(${formatManApprox(isaTransferCase.simDirectOnlyNetKrw)})보다 ${formatManApprox(isaTransferCase.simComboWithTransferVsDirectKrw)} 앞선다.`,
      `전환 금액 ${formatKrwPrecise(isaTransferCase.transferAmountKrw)} 가운데 추가 세액공제를 받은 300만 원을 제외한 나머지 ${formatKrwPrecise(isaTransferCase.nonCreditedTransferPrincipalKrw)}은 세액공제 미적용 원금으로 연금저축 계좌에 기록된다. 덕분에 연금저축으로 옮겨두면 추후 목돈이 필요할 때 세액공제 받지 않은 ${formatKrwPrecise(isaTransferCase.nonCreditedTransferPrincipalKrw)} 범위 안에서는 16.5% 추징 없이 인출할 수 있고, 운용수익은 만 55세까지 과세이연으로 굴리는 이중 이점이 생긴다.`,
    ],
    checkpoints: [
      {
        title: '만기 해지일로부터 60일 기한 경과 시 추가 공제 불가',
        detail:
          'ISA 만기 후 60일이 하루라도 지나면 연금계좌 전환 특례를 쓸 수 없다. 만기 해지 직후 증권사 앱의 ISA 만기 자금 연금전환 전용 메뉴로 신청해야 1,800만 원 연금 납입한도 외 별도 한도로 정상 등록된다.',
      },
      {
        title: '전환 금액 3,000만 원 초과분은 추가 공제 없이 자금만 묶임',
        detail:
          'ISA 만기 잔액이 5,000만 원이어도 추가 세액공제는 3,000만 원의 10%인 300만 원이 상한이다. 3,000만 원만 연금저축으로 보내고 남은 2,000만 원은 새로 연 중개형 ISA의 첫해 납입한도(연 2,000만 원)에 즉시 넣어 유동성을 지키는 분배가 효율적이다.',
      },
      {
        title: '보유 ETF는 전량 현금 매도 후 원화로만 연금 이체 가능',
        detail:
          'ISA 계좌에 담긴 ETF 주식을 그대로 연금계좌로 실물 이전할 수는 없다. 만기 전날 보유 종목을 매도해 예수금 결제(국내상장 ETF T+2)를 마친 뒤 만기 해지와 전환을 진행해야 주가 공백 기간이 짧아진다.',
      },
    ],
    faqs: [
      {
        question: 'ISA를 3년 채운 뒤 만기 해지하지 않고 그대로 연장하면 연금전환 공제를 못 받나요?',
        answer:
          '받지 못한다. 추가 세액공제 300만 원과 비과세 한도 초기화는 3년 의무기간 만료 후 계좌를 해지해 정산하고 60일 이내에 연금계좌로 납입할 때 적용된다. 세제 혜택 한도가 남았거나 1억 원 납입한도를 넓게 유지할 목적이라면 연장하고, 300만 원 공제와 비과세 리셋이 목적이라면 해지 후 재가입한다.',
      },
      {
        question: 'ISA 만기 자금을 다른 증권사의 연금저축이나 IRP로 옮겨도 300만 원 공제가 되나요?',
        answer:
          '가능하다. 기존 ISA 가입 금융사에서 만기 해지 확인서(계좌해지명세서)를 발급받아 60일 안에 타사 연금저축·IRP 금융사에 제출하고 전환 입금 처리하면 동일하게 10%(최대 300만 원) 추가 세액공제가 인정된다.',
      },
      {
        question: '3년 만에 ISA를 해지하고 바로 재가입할 때 가입이 거절되는 경우가 있나요?',
        answer:
          '직전 3개 과세연도 중 한 번이라도 일반 계좌 이자·배당 합계가 연 2,000만 원을 넘어 금융소득종합과세 대상자가 되었다면 새 중개형 ISA 재가입이 막힌다. 종합과세 이력이 없다면 해지 다음 영업일에도 곧바로 새 계좌를 열어 3년 순환을 이어갈 수 있다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 소득세법 제59조의3 개인종합자산관리계좌 전환금액 공제',
        url: 'https://www.law.go.kr/법령/소득세법/제59조의3',
        note: 'ISA 만기 해지 후 60일 이내 연금계좌 납입 시 10%(최대 300만 원) 추가 세액공제 근거',
      },
      {
        name: '국가법령정보센터 조세특례제한법 제91조의18 개인종합자산관리계좌 특례',
        url: 'https://www.law.go.kr/법령/조세특례제한법/제91조의18',
        note: 'ISA 3년 의무보유 기간, 일반형 200만·서민형 400만 비과세 및 초과분 9.9% 분리과세 기준',
      },
      {
        name: '기획재정부 세제 안내 (ISA 만기 자금 연금계좌 전환)',
        url: 'https://www.moef.go.kr/',
        note: 'ISA 만기 전환금액 연금 납입한도 특례 및 재가입 순환 구조 안내',
      },
    ],
    siblingSlugs: [
      'tax-saving-pension-600-irp-300-refund',
      'productive-isa-youth-dual-account',
      'us-etf-dividend-dow-isa-vs-pension',
    ],
    relatedBriefingSlug: 'year-end-pension-irp-deposit-deadline-isa-carryover',
    relatedBriefingTitle: '연말 연금저축 IRP 입금 마감과 ISA 납입한도 이월 활용',
  },
  {
    slug: 'us-stock-tax-loss-harvesting-rebuy',
    canonicalPath: '/tools/scenarios/us-stock-tax-loss-harvesting-rebuy',
    category: 'us_stock_tax',
    title: '해외주식 연말 손익통산과 재매수 양도세 0원 조건',
    seoTitle: '미국주식 손익통산 수익 500만 손실 250만 양도세 0원, 재매수 제한과 12월 30일 마감',
    summary:
      '미국주식 실현수익 500만 원에서 평가손실 250만 원을 연내 확정하면 양도세 55만 원이 0원으로 줄며 한국 세법상 30일 재매수 금지 규정도 없다.',
    seoDescription:
      '해외주식 수익 500만 원과 손실 250만 원 연말 손익통산으로 양도세 55만 원을 0원으로 낮추는 계산, 한국 세법 워시세일 미적용 재매수 기준, 12월 30일 오전 6시 정규장 마감 주의사항입니다.',
    asOf: '2026-12-26',
    calculatorHref: '/tools/us-stock-tax?gain=500&loss=250&tlh=1&split=0&gift=0',
    calculatorLabel: '수익 500만 손실 250만 손익통산 계산하기',
    calculatorName: '해외주식 양도소득세 계산기',
    keyMetrics: [
      {
        label: '손익통산 전 예상 양도세',
        value: formatKrwPrecise(tlhRebuyCase.baselineTaxKrw),
        detail: '실현수익 500만 원 − 기본공제 250만 원 = 250만 원 × 22%',
        tone: 'pressure',
      },
      {
        label: '손실 250만 확정 후 세금',
        value: formatKrwPrecise(tlhRebuyCase.harvestedTaxKrw),
        detail: `순양도차익 250만 원 이하 진입으로 ${formatKrwPrecise(tlhRebuyCase.taxSavedKrw)} 전액 절감`,
        tone: 'benefit',
      },
      {
        label: '왕복 비용 제외 순현금 방어',
        value: formatKrwPrecise(tlhRebuyCase.netCashDefenseKrw),
        detail: `평가액 1,000만 원 재매수 비용 약 ${formatKrwPrecise(tlhRebuyCase.estimatedRoundTripFeeKrw)}(0.3%) 차감`,
        tone: 'accent',
      },
    ],
    comparisonTable: {
      caption: '미국주식 실현수익 500만 원 보유자의 연말 손실 확정(매수가 1,250만 → 현재 1,000만 종목 예시) 및 재매수 비교',
      headers: ['구분', '확정 손실', '순양도차익', '5월 납부세액', '현금 방어액'],
      rows: [
        [
          '손실 종목 미매도 유지',
          '0원',
          '500만 원',
          formatKrwPrecise(tlhRebuyCase.baselineTaxKrw),
          '0원',
        ],
        [
          '손실 150만 원 일부 확정 후 재매수',
          '150만 원',
          '350만 원',
          formatKrwPrecise(tlhRebuyCase.partialHarvestTaxKrw),
          formatKrwPrecise(tlhRebuyCase.partialHarvestSavedKrw),
        ],
        [
          '손실 250만 원 확정 후 즉시 재매수',
          formatKrwPrecise(tlhRebuyCase.harvestLossKrw),
          '250만 원',
          formatKrwPrecise(tlhRebuyCase.harvestedTaxKrw),
          `${formatKrwPrecise(tlhRebuyCase.taxSavedKrw)} (비용 후 ${formatKrwPrecise(tlhRebuyCase.netCashDefenseKrw)})`,
        ],
        [
          '재매수 종목 원가(1,250만) 회복 시 별도 해 매도',
          '새 취득가 1,000만',
          '250만 원',
          formatKrwPrecise(tlhRebuyCase.futureTaxIfRecoveredSingleYearKrw),
          '별도 연도 250만 공제로 최종 세금 0원',
        ],
      ],
    },
    boundaryHeading: '한국 세법에 워시세일 30일 제한이 없어 가능한 손절 후 재매수와 마감 시각',
    boundaryParagraphs: [
      '미국 세법에는 손실 종목을 판 전후 30일 안에 같은 주식을 다시 매수하면 손실 공제를 부인하는 워시세일 규정(Wash-Sale Rule)이 존재하지만, 한국 거주자에게 적용되는 소득세법에는 이런 30일 재매수 금지 조항이 없다. 보유 중인 손실 종목의 장기 반등을 믿고 계속 들고 가고 싶다면 연말에 매도해 손실만 확정하고 당일이나 다음 거래일에 그대로 다시 매수해도 연간 손익통산이 정상 반영된다.',
      `구체적 숫자로 따지면 수익 500만 원을 이미 실현한 투자자가 매수원가 1,250만 원짜리 종목(현재 시세 1,000만 원, 평가손실 250만 원)을 매도하고 즉시 재매수하면 당해 순차익이 250만 원으로 내려와 내년 5월 양도세 ${formatKrwPrecise(tlhRebuyCase.baselineTaxKrw)}이 ${formatKrwPrecise(tlhRebuyCase.harvestedTaxKrw)}이 된다. 평가액 1,000만 원 왕복 매매비용(수수료·스프레드 약 0.3%, ${formatKrwPrecise(tlhRebuyCase.estimatedRoundTripFeeKrw)})을 빼고도 ${formatKrwPrecise(tlhRebuyCase.netCashDefenseKrw)} 현금 유출을 막는다. 재매수로 새 취득가가 1,000만 원으로 낮아지지만 추후 원가 1,250만 원을 회복한 다른 해에 팔면 회복 차익 250만 원 역시 그해 기본공제 안쪽에 들어와 추가 세금 없이 마무리된다.`,
      `연말 손익통산 실행에서 가장 자주 틀리는 항목은 체결 마감 시각이다. 미국 증시는 체결 다음 영업일(T+1)에 결제가 끝나므로 한국거래소 연말 휴장일을 반영한 ${tlhRebuyCase.cutoff2026.taxYear}년 귀속 안전 마감은 한국시간 12월 30일 오전 6시 미국 정규장 종료 시점(${tlhRebuyCase.cutoff2026.safeUsTradeDateIso} 미국 거래일)이다. 오전 6시 이후 애프터마켓 체결분이나 데이마켓·소수점 주문은 증권사마다 결제 귀속일 기준이 달라 다음 해로 넘어갈 위험이 크므로 반드시 12월 30일 오전 6시 정규장 안에서 체결을 끝내야 한다.`,
    ],
    checkpoints: [
      {
        title: '12월 30일 오전 6시 정규장 마감과 애프터마켓 귀속 차이',
        detail:
          '미국 동부 표준시 동절기 정규장은 한국시간 오전 6시에 닫힌다. 오전 6시 이후 애프터마켓 거래는 증권사에 따라 익일 거래분으로 넘겨 2027년 귀속으로 처리할 수 있으므로 마감 1~2시간 전 정규장 체결을 원칙으로 삼는다.',
      },
      {
        title: '달러 예수금 그대로 재매수해 환전 스프레드 차단',
        detail:
          '매도 대금을 원화로 환전했다가 다시 달러로 바꾸면 왕복 환전 비용이 0.5~1% 넘게 붙어 절세 효과를 깎아먹는다. 외화 예수금 상태로 놔둔 채 달러로 바로 재매수하면 증권사 거래수수료와 호가 스프레드만 부담한다.',
      },
      {
        title: '선입선출 증권사에서 일부 수량만 당일 재매수 시 단가 혼선',
        detail:
          '보유 수량 전체가 아니라 절반만 팔고 같은 날 바로 재매수하면 선입선출(FIFO) 증권사에서는 과거 분할 매수 단가 순서와 당일 매수 체결분이 뒤섞여 예상과 다른 차손이 잡힐 수 있다. 손실 확정은 전량 매도 체결을 확인한 뒤 재매수하는 편이 깔끔하다.',
      },
    ],
    faqs: [
      {
        question: '손실 종목을 팔고 1분 뒤에 같은 가격으로 바로 다시 사도 국세청이 문제 삼지 않나요?',
        answer:
          '한국 소득세법에는 미국식 30일 워시세일 규정이 없어 실제 장내 매도·매수 체결이 정상 이뤄졌다면 당일 즉시 재매수해도 손익통산이 인정된다. 다만 매도 체결 완료 알림을 확인한 뒤 매수 주문을 넣어야 자전거래 오인이나 결제 꼬임을 피한다.',
      },
      {
        question: '12월 30일 오전 6시 이후 애프터마켓에서 팔면 2026년 손익통산에 들어가나요?',
        answer:
          '증권사별 전산 마감 정책이 달라 일괄 보장되지 않는다. 일부 증권사는 정규장 종료 이후 애프터마켓 체결분을 다음 미국 영업일 거래로 넘겨 결제일이 1월로 밀리므로 2026년 손익 반영이 목적이라면 오전 6시 정규장 안에 끝내야 한다.',
      },
      {
        question: '소수점 주문으로 모은 손실 종목도 12월 30일 새벽에 팔면 올해 손실로 잡히나요?',
        answer:
          '소수점 매매는 증권사가 주문을 묶어 일괄 체결하는 구조라 실시간 정규장 매도보다 결제일이 하루 더 늦어지는 경우가 많다. 소수점 보유분은 일반 온주보다 1~2영업일 앞선 12월 28일 이전에 증권사 공지 마감일을 확인하고 매도해야 한다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 소득세법 제102조 양도소득금액의 구분계산',
        url: 'https://www.law.go.kr/법령/소득세법/제102조',
        note: '동일 과세연도 국외 상장주식 양도차익과 양도차손 통산 및 30일 재매수 제한 미적용 근거',
      },
      {
        name: '국세청 해외주식 양도소득세 과세표준 및 결제일 귀속 안내',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2312&cntntsId=7711',
        note: 'T+1 대금 결제일 귀속 기준 및 연간 250만 원 기본공제 적용 안내',
      },
    ],
    siblingSlugs: [
      'us-stock-tax-gain-5m',
      'us-stock-tax-gain-10m',
      'us-stock-tax-fifo-vs-moving-average',
    ],
    relatedBriefingSlug: 'us-stock-tax-year-end-2026-sell-deadline-t1',
    relatedBriefingTitle: '2026 미국주식 양도세 매도 마감 일정과 T+1 결제 기준',
  },
  {
    slug: 'us-stock-tax-spouse-gift-30m',
    canonicalPath: '/tools/scenarios/us-stock-tax-spouse-gift-30m',
    category: 'us_stock_tax',
    title: '미국주식 수익 3,000만 원 단독 매도 대 배우자 증여 이월과세 비교',
    seoTitle: '미국주식 수익 3,000만 원 배우자 증여 세금 0원 조건, 1년 이월과세와 전후 2개월 평균가',
    summary:
      '미국주식 평가차익 3,000만 원을 단독 매도하면 605만 원을 내지만 10년 6억 공제 한도 안에서 배우자에게 증여해 1년 뒤 팔면 양도세가 0원이 된다.',
    seoDescription:
      '원금 7,000만 원, 수익 3,000만 원(평가액 1억 원) 미국주식 단독 매도 605만 원과 배우자 증여 10년 6억 비과세, 2025년 1년 이월과세, 증여일 전후 2개월 평균가액 산정 절차 비교입니다.',
    asOf: '2026-12-26',
    calculatorHref: '/tools/us-stock-tax?gain=3000&loss=0&tlh=0&split=0&gift=1',
    calculatorLabel: '수익 3,000만 원 배우자 증여 계산기 열기',
    calculatorName: '해외주식 양도소득세 계산기',
    keyMetrics: [
      {
        label: '본인 단독 매도 양도세',
        value: formatKrwPrecise(spouseGiftCase.soloSellTaxKrw),
        detail: `원금 ${formatKrwPrecise(spouseGiftCase.principalKrw)} → 평가액 ${formatKrwPrecise(spouseGiftCase.giftMarketValueKrw)} 매도 기준`,
        tone: 'pressure',
      },
      {
        label: '증여 1년 경과 후 양도세',
        value: formatKrwPrecise(spouseGiftCase.afterOneYearGiftTaxKrw),
        detail: `10년 6억 공제 내 취득가 상향으로 ${formatKrwPrecise(spouseGiftCase.afterOneYearTaxSavedKrw)} 절감`,
        tone: 'benefit',
      },
      {
        label: '증여 1년 미만 조기 매도 시',
        value: formatKrwPrecise(spouseGiftCase.earlySellCarryoverTaxKrw),
        detail: '2025년 시행 이월과세로 원래 매수가 7,000만 원 환원 적용',
        tone: 'accent',
      },
    ],
    comparisonTable: {
      caption: '미국주식 원금 7,000만 원, 평가차익 3,000만 원(평가액 1억 원) 처분 방식 및 한도 조건별 세액 비교',
      headers: ['구분', '적용 취득가', '과세표준', '예상 양도세', '실무 핵심'],
      rows: [
        [
          '본인 단독 일시 매도',
          '7,000만 원 (원래 매수가)',
          '2,750만 원',
          formatKrwPrecise(spouseGiftCase.soloSellTaxKrw),
          '다음 해 5월 확정신고 및 일시 납부',
        ],
        [
          '본인 2년 분할 매도',
          '7,000만 원 (공제 2회)',
          '2,500만 원',
          formatKrwPrecise(spouseGiftCase.twoYearSplitTaxKrw),
          '55만 원 절감, 1년 보유 의무 없음',
        ],
        [
          '배우자 증여 후 1년 미만 매도',
          '7,000만 원 (이월과세 환원)',
          '2,750만 원',
          formatKrwPrecise(spouseGiftCase.earlySellCarryoverTaxKrw),
          '2025년 이후 이월과세로 절세 소멸',
        ],
        [
          '배우자 증여 후 1년 경과 매도 (1억 원)',
          '1억 원 (전후 2개월 평균가)',
          '0원',
          formatKrwPrecise(spouseGiftCase.afterOneYearGiftTaxKrw),
          '증여세 0원, 양도세 605만 원 절감',
        ],
        [
          '10년 6억 한도 초과 증여 (평가액 7.5억)',
          '6억 한도 비례 상향 (80%)',
          '350만 원',
          `${formatKrwPrecise(spouseGiftCase.overLimitRemainingTaxKrw)} + 증여세`,
          '6억 초과 1.5억 원에 증여세 별도 과세',
        ],
      ],
    },
    boundaryHeading: '증여일 전후 2개월 평균가 확정 일정과 1년 이월과세 실무 절차',
    boundaryParagraphs: [
      `원금 ${formatKrwPrecise(spouseGiftCase.principalKrw)}에 사둔 미국주식이 ${formatKrwPrecise(spouseGiftCase.giftMarketValueKrw)}으로 불어나 차익이 ${formatKrwPrecise(spouseGiftCase.grossGainKrw)}에 달하면 본인 단독 매도 시 ${formatKrwPrecise(spouseGiftCase.soloSellTaxKrw)}을 세금으로 내야 한다. 부부 간 10년 합산 ${formatKrwPrecise(spouseGiftCase.spouseGift10yLimitKrw)} 증여재산 공제 안에서 배우자 계좌로 주식을 이체하면 수증자의 새 취득가가 증여 시점 가액으로 올라가 양도세를 ${formatKrwPrecise(spouseGiftCase.afterOneYearGiftTaxKrw)}으로 줄인다. 다만 2025년 1월 1일 이후 증여분부터 해외주식 1년 이월과세가 도입되어, 이체 입고일로부터 1년을 못 채우고 매도하면 증여자의 원래 매수가 ${formatKrwPrecise(spouseGiftCase.principalKrw)}이 그대로 되살아나 ${formatKrwPrecise(spouseGiftCase.earlySellCarryoverTaxKrw)}이 부과된다.`,
      '실무 절차에서 가장 자주 놓치는 대목은 증여가액 산정 방식과 신고 캘린더다. 상장 해외주식은 이체 당일 종가가 아니라 증여일 이전 2개월과 이후 2개월을 합친 총 4개월간 현지 거래소 종가 평균에 증여일 당일 기준환율을 곱해 평가한다. 증여 직후에는 뒤쪽 2개월 주가가 아직 확정되지 않았으므로, 이체일로부터 2개월이 지난 시점에 평균가액을 산출해 증여일이 속한 달 말일부터 3개월 안에 홈택스 증여세 자진신고를 완료해야 취득가 상향이 인정된다.',
      `기존에 배우자에게 부동산 지분이나 현금을 증여한 이력이 있다면 10년 누적 6억 원 잔여 한도를 먼저 차감해야 한다. 예컨대 평가액이 ${formatKrwPrecise(spouseGiftCase.overLimitMarketValueKrw)}처럼 6억 공제 한도를 넘기면 비과세 비율(80%)에 해당하는 차익 ${formatKrwPrecise(spouseGiftCase.overLimitGiftExemptGainKrw)}만 방어되고 잔여 양도세 ${formatKrwPrecise(spouseGiftCase.overLimitRemainingTaxKrw)}와 한도 초과분 증여세가 함께 나온다. 아울러 1년 뒤 배우자가 주식을 팔아 만든 현금을 원래 증여자 계좌로 되돌려 보내면 국세청이 형식적 우회증여로 보고 과세할 수 있으므로 매도 대금은 배우자 명의 자산으로 관리해야 한다.`,
    ],
    checkpoints: [
      {
        title: '증여일 뒤 2개월 경과 시점 평균가 확정과 3개월 신고 기한',
        detail:
          '예를 들어 1월 10일에 주식을 대체출고했다면 3월 10일 이후에 전후 2개월 종가 평균을 계산하고, 1월 말일부터 3개월인 4월 30일까지 홈택스 증여세 신고서와 대체입출고 확인서를 제출한다. 기한을 넘기면 취득가 입증 자료 준비가 복잡해진다.',
      },
      {
        title: '매도 대금을 원소유자 계좌로 재송금하면 우회증여 부인 위험',
        detail:
          '국세청은 증여 후 매도 자금이 다시 증여자 통장으로 회수되면 실질적 양도자를 원래 소유자로 판단해 증여를 부인할 수 있다. 매도 현금은 배우자 본인 명의 예금, 투자, 생활비, 부동산 취득 자금으로 귀속시켜야 안전하다.',
      },
      {
        title: '동일 증권사 타인 대체출고와 외화 유가증권 이체 수수료 확인',
        detail:
          '부부가 같은 증권사 해외주식 계좌를 보유하면 지점 방문이나 비대면 타인 대체출고로 수일 내에 이전할 수 있다. 증권사마다 건당 이체 수수료와 비대면 신청 가능 여부가 다르므로 증여 실행 전 고객센터나 앱 메뉴를 먼저 확인한다.',
      },
    ],
    faqs: [
      {
        question: '증여일 이후 2개월 동안 주가가 크게 오르거나 내리면 증여가액은 어떻게 달라지나요?',
        answer:
          '증여일 전후 각 2개월 평균 종가로 평가되므로 증여 뒤 주가가 급등하면 예상보다 증여가액이 높아져 6억 원 한도를 더 많이 쓰게 되고, 반대로 주가가 급락하면 증여가액이 낮아져 1년 뒤 반등 시 배우자 측 양도차익이 커질 수 있다. 증여 한도에 여유가 없다면 5억~5.5억 원 안쪽에서 끊어 변동 폭을 대비한다.',
      },
      {
        question: '배우자에게 주식을 증여한 뒤 1년이 안 되어 급전으로 팔면 증여를 취소해야 하나요?',
        answer:
          '증여일로부터 3개월(증여세 신고기한) 안이라면 합의 해제로 반환할 수 있지만, 그 이후 매도했다면 증여 취소가 아니라 이월과세 규정에 따라 원래 취득가로 양도세를 정산하면 된다. 다만 이 경우 절세 이익이 사라지고 증여 한도만 소진되므로 1년 이상 묶어둘 장기 보유주만 증여하는 원칙이 중요하다.',
      },
      {
        question: '달러 현금을 증여해 배우자가 미국주식을 새로 사는 것과 주식 그대로 증여하는 것의 차이는 무엇인가요?',
        answer:
          '달러 현금을 증여하면 1년 이월과세 적용을 받지 않지만, 원래 보유자가 미국주식을 먼저 팔아 현금화하는 순간 기존 차익 3,000만 원에 대한 양도세 605만 원이 즉시 확정된다. 이미 큰 수익이 쌓인 종목의 양도세를 줄이려면 매도 전 주식 자체를 대체출고해 증여하고 1년을 보유해야 한다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 소득세법 제97조의2 양도소득의 필요경비 계산 특례',
        url: 'https://www.law.go.kr/법령/소득세법/제97조의2',
        note: '2025년 시행 배우자 증여 해외주식 1년 이내 양도 시 이월과세 및 비교과세 근거',
      },
      {
        name: '국가법령정보센터 상속세 및 증여세법 제53조 증여재산 공제',
        url: 'https://www.law.go.kr/법령/상속세및증여세법/제53조',
        note: '배우자 간 10년간 합산 6억 원 증여재산 비과세 공제 한도 근거',
      },
      {
        name: '국가법령정보센터 상속세 및 증여세법 제63조 유가증권 등의 평가',
        url: 'https://www.law.go.kr/법령/상속세및증여세법/제63조',
        note: '상장 해외주식 증여일 전후 각 2개월 종가 평균가액 평가 규정',
      },
    ],
    siblingSlugs: [
      'us-stock-tax-loss-harvesting-rebuy',
      'us-stock-tax-gain-10m',
      'dependent-1m-child-180m-trap',
    ],
    relatedBriefingSlug: 'spouse-us-stock-gift-4month-average-tax-guide',
    relatedBriefingTitle: '배우자 해외주식 증여 전후 2개월 종가평균과 1년 이월과세 실무',
  },
];
