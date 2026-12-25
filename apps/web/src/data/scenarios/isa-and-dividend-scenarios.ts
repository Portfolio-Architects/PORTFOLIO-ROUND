import {
  calculateDividendTax,
  computeProductiveIsaAllocation,
  formatKrwPrecise,
} from '../../lib/scenarios/calculations.js';
import type { UtilityScenario } from '../../lib/scenarios/types.js';

// Scenario 9: 만 29세 청년형 생산적금융 ISA + 기존 ISA 중복 배분 (연봉 5,500만, 연 2,000만, 미국 60%)
const youthSplit = computeProductiveIsaAllocation({
  annualInvestKrw: 20_000_000,
  usTargetPct: 60,
  isYouthEligible: true,
  marginalCombinedTaxRatePct: 16.5,
  domesticDividendYieldPct: 4.5,
  horizonYears: 5,
});
const youthAllInProductive = computeProductiveIsaAllocation({
  annualInvestKrw: 20_000_000,
  usTargetPct: 0,
  isYouthEligible: true,
  marginalCombinedTaxRatePct: 16.5,
  domesticDividendYieldPct: 4.5,
  horizonYears: 5,
});
const youthHighTaxMaxRefund = computeProductiveIsaAllocation({
  annualInvestKrw: 20_000_000,
  usTargetPct: 0,
  isYouthEligible: true,
  marginalCombinedTaxRatePct: 26.4,
  domesticDividendYieldPct: 4.5,
  horizonYears: 5,
});

// Scenario 10: 만 38세 미국 ETF 80% 투자자 국민성장형 생산적금융 ISA + 중개형 ISA 분배 (연봉 7,000만, 연 2,000만)
const usInvestorSplit = computeProductiveIsaAllocation({
  annualInvestKrw: 20_000_000,
  usTargetPct: 80,
  isYouthEligible: false,
  marginalCombinedTaxRatePct: 26.4,
  domesticDividendYieldPct: 5.0,
  horizonYears: 5,
});

// Scenario 11: 연 배당 1,200만 원 건강보험료 피부양자 탈락 경계 (국내 600만 + 미국 600만)
const div10mSafe = calculateDividendTax({
  krDividendKrw: 5_000_000,
  usDividendKrw: 5_000_000,
  interestKrw: 0,
  otherTaxableIncomeKrw: 0,
  nhisStatus: 'dependent',
  otherNonSalaryIncomeKrw: 0,
  highPropertyDependent: false,
});
const div12mBaseDependent = calculateDividendTax({
  krDividendKrw: 6_000_000,
  usDividendKrw: 6_000_000,
  interestKrw: 0,
  otherTaxableIncomeKrw: 0,
  nhisStatus: 'dependent',
  otherNonSalaryIncomeKrw: 0,
  highPropertyDependent: false,
});
const div12mHighPropertyDependent = calculateDividendTax({
  krDividendKrw: 6_000_000,
  usDividendKrw: 6_000_000,
  interestKrw: 0,
  otherTaxableIncomeKrw: 0,
  nhisStatus: 'dependent',
  otherNonSalaryIncomeKrw: 0,
  highPropertyDependent: true,
});
const div12mWithPensionDependent = calculateDividendTax({
  krDividendKrw: 6_000_000,
  usDividendKrw: 6_000_000,
  interestKrw: 0,
  otherTaxableIncomeKrw: 0,
  nhisStatus: 'dependent',
  otherNonSalaryIncomeKrw: 10_000_000, // 공적연금 연 1,000만 동시 수령
  highPropertyDependent: false,
});

// Scenario 12: 직장인 연 배당 2,200만 원 금융소득종합과세 & 보수외 건보료 (국내 800만 + 미국 1,400만, 과표 5,400만)
const div22mEmployee = calculateDividendTax({
  krDividendKrw: 8_000_000,
  usDividendKrw: 14_000_000,
  interestKrw: 0,
  otherTaxableIncomeKrw: 54_000_000,
  nhisStatus: 'employee',
  otherNonSalaryIncomeKrw: 0,
  highPropertyDependent: false,
});
const div20mEmployeeSafe = calculateDividendTax({
  krDividendKrw: 6_000_000,
  usDividendKrw: 14_000_000,
  interestKrw: 0,
  otherTaxableIncomeKrw: 54_000_000,
  nhisStatus: 'employee',
  otherNonSalaryIncomeKrw: 0,
  highPropertyDependent: false,
});
const div22mHighSalary = calculateDividendTax({
  krDividendKrw: 8_000_000,
  usDividendKrw: 14_000_000,
  interestKrw: 0,
  otherTaxableIncomeKrw: 90_000_000,
  nhisStatus: 'employee',
  otherNonSalaryIncomeKrw: 0,
  highPropertyDependent: false,
});
const div30mEmployee = calculateDividendTax({
  krDividendKrw: 16_000_000,
  usDividendKrw: 14_000_000,
  interestKrw: 0,
  otherTaxableIncomeKrw: 54_000_000,
  nhisStatus: 'employee',
  otherNonSalaryIncomeKrw: 0,
  highPropertyDependent: false,
});

export const ISA_AND_DIVIDEND_SCENARIOS: readonly UtilityScenario[] = [
  {
    slug: 'productive-isa-youth-dual-account',
    canonicalPath: '/tools/scenarios/productive-isa-youth-dual-account',
    category: 'productive_isa_dividend',
    title: '만 29세 청년형 생산적금융 ISA 소득공제 200만 원과 기존 ISA 중복 배분',
    seoTitle: '2027 청년형 생산적금융 ISA 소득공제 200만 원, 기존 중개형 ISA 중복 배분 계산',
    summary:
      '만 29세 연봉 5,500만 원 직장인이 연 2,000만 원을 투자할 때 기존 중개형 ISA를 해지하지 않고 청년형과 투트랙으로 나누는 공제 계산이다.',
    seoDescription:
      '2027년 1월 시행 청년형 생산적금융 ISA(만 15~34세, 총급여 7,500만 이하) 납입 10% 최대 200만 원 소득공제와 기존 중개형 ISA 미국 ETF 중복 배분 비교입니다.',
    asOf: '2026-12-25',
    calculatorHref: '/tools/productive-isa?age=29&salary=5500&annual=2000&us_pct=60',
    calculatorLabel: '만 29세 연봉 5,500만 원 2계좌 배분 계산하기',
    calculatorName: '2027 생산적금융 ISA 중복 배분 비교기',
    keyMetrics: [
      {
        label: '2계좌 배분 (미국 60% · 국내 40%)',
        value: '기존 1,200만 + 청년 800만',
        detail: `청년형 소득공제 ${formatKrwPrecise(youthSplit.youthIncomeDeductionKrw)} → 연 ${formatKrwPrecise(youthSplit.annualIncomeDeductionRefundKrw)} 환급`,
        tone: 'benefit',
      },
      {
        label: '청년형 전액 납입 시 최대 공제',
        value: formatKrwPrecise(youthAllInProductive.maxYouthIncomeDeductionKrw),
        detail: `16.5% 구간 연 ${formatKrwPrecise(youthAllInProductive.maxYouthAnnualRefundKrw)} (26.4% 구간 ${formatKrwPrecise(youthHighTaxMaxRefund.maxYouthAnnualRefundKrw)})`,
        tone: 'accent',
      },
      {
        label: '청년형 배당 비과세 혜택',
        value: '이자·배당 전액 비과세',
        detail: '연 2,000만 · 총 2억 한도 (단, 미국 지수 ETF 편입 불가)',
        tone: 'neutral',
      },
    ],
    comparisonTable: {
      caption: '만 29세 총급여 5,500만 원(한계세율 16.5% 추정), 연 2,000만 원 납입 시 계좌 배분 전략 비교',
      headers: ['배분 방식', '기존 중개형 ISA (미국)', '청년형 생산적금융 (국내)', '연간 소득공제', '연 예상 환급액'],
      rows: [
        [
          '기존 중개형 ISA 단독',
          '2,000만 원 (자유 비중)',
          '0원',
          '0원',
          '0원 (비과세 200만 초과 9.9%)',
        ],
        [
          '2계좌 중복 배분 (미국 60%)',
          formatKrwPrecise(youthSplit.existingIsaUsAllocationKrw),
          formatKrwPrecise(youthSplit.productiveIsaDomesticAllocationKrw),
          formatKrwPrecise(youthSplit.youthIncomeDeductionKrw),
          `${formatKrwPrecise(youthSplit.annualIncomeDeductionRefundKrw)} + 국내 전액 비과세`,
        ],
        [
          '청년형 집중 (국내 100%)',
          '0원 (미국 비중 포기)',
          formatKrwPrecise(youthAllInProductive.productiveIsaDomesticAllocationKrw),
          formatKrwPrecise(youthAllInProductive.maxYouthIncomeDeductionKrw),
          `${formatKrwPrecise(youthAllInProductive.maxYouthAnnualRefundKrw)} (세율 26.4% 시 52만 8,000원)`,
        ],
        [
          '여유자금 연 3,000만 원 투자',
          '1,200만 원',
          '1,800만 원',
          '180만 원',
          '29만 7,000원 (양 계좌 한도 여유)',
        ],
      ],
    },
    boundaryHeading: '소득공제 33만 원 때문에 미국 ETF 비중을 무리하게 줄이면 안 되는 이유',
    boundaryParagraphs: [
      '2027년 1월 1일 시행되는 생산적금융 ISA는 기존 중개형 ISA를 해지하지 않고 1개 더 열 수 있는 투트랙 중복 가입을 허용한다. 만 15~34세(병역 최대 6년 차감)이면서 총급여 7,500만 원 이하인 만 29세 직장인은 청년형에 가입해 연 2,000만 원(총 2억 원) 한도 안에서 이자·배당 전액 비과세와 납입액 10%(연 최대 200만 원) 소득공제를 받는다.',
      '세액공제가 아니라 과세표준을 줄이는 소득공제라 실제 환급액은 한계세율(총급여 5,500만 원 추정 16.5%)을 곱해 연 최대 33만 원(26.4% 구간 52만 8,000원)이다. 생산적금융 ISA에는 국내 주식·국내 주식형 펀드·국민성장펀드·BDC(비상장 성장기업에 투자하는 상장 펀드)만 담고 미국 지수 ETF는 편입할 수 없으므로, 미국 60%는 기존 중개형 ISA(1,200만 원)에 두고 국내 40%(800만 원)만 청년형에 넣어 연 13만 2,000원 환급과 전액 비과세를 챙기는 분배가 합리적이다.',
    ],
    checkpoints: [
      {
        title: '연금저축 600만 원과 IRP 300만 원 세액공제 우선순위 비교',
        detail:
          '총급여 5,500만 원 이하 직장인은 연금저축·IRP에 넣으면 납입액의 16.5%(900만 원 기준 148만 5,000원)를 세액공제로 환급받는다. 노후 자금은 세액공제율이 훨씬 높은 연금계좌 한도를 먼저 점검한다.',
      },
      {
        title: '직전 3개년 금융소득종합과세 대상자 가입 제한',
        detail:
          '직전 3개 과세연도 중 한 번이라도 이자·배당 합계가 연 2,000만 원을 넘겨 금융소득종합과세 대상자가 되었다면 생산적금융 ISA 신규 가입이 제한된다.',
      },
      {
        title: '의무보유 기간 중 중도 해지 시 소득공제 추징 주의',
        detail:
          '청년형 소득공제를 받은 뒤 법정 의무보유 기간을 채우지 못하고 일반 해지하면 감면 세액이 추징될 수 있으므로 전세·결혼 자금을 제외한 여력으로 납입한다.',
      },
    ],
    faqs: [
      {
        question: '기존 중개형 ISA를 가지고 있는데 2027년 생산적금융 ISA를 하나 더 만들 수 있나요?',
        answer:
          '가능하다. 2026년 12월 확정된 조세특례제한법에 따라 기존 중개형 ISA를 해지하지 않고도 생산적금융 ISA를 추가 개설해 2계좌를 동시에 운용할 수 있다.',
      },
      {
        question: '청년형 생산적금융 ISA에서 국내 상장 미국 S&P500 ETF를 살 수 있나요?',
        answer:
          '살 수 없다. 국내 주식, 국내 주식형 펀드, 국민성장펀드, BDC만 편입 가능하며 국내상장 미국 지수 ETF는 기존 중개형 ISA에서 매수해야 한다.',
      },
      {
        question: '만 29세에 청년형을 개설한 뒤 만 35세가 되면 비과세 혜택이 끊기나요?',
        answer:
          '가입 시점 연령(만 15~34세, 병역 최대 6년 추가 인정)과 소득 요건을 충족해 개설했다면 계약 기간 중 연령이 넘어도 기존 계좌 비과세 자격은 유지된다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 조세특례제한법 개인종합자산관리계좌 특례',
        url: 'https://www.law.go.kr/법령/조세특례제한법',
        note: '2027년 1월 1일 시행 생산적금융 ISA 중복 가입 및 청년형 소득공제 근거',
      },
      {
        name: '기획재정부 세제 개편 보도자료',
        url: 'https://www.moef.go.kr/',
        note: '생산적금융 ISA 연 2,000만·총 2억 한도 및 편입 가능 자산 기준',
      },
      {
        name: '금융위원회 생산적금융 활성화 정책 안내',
        url: 'https://www.fsc.go.kr/',
        note: '국민성장펀드 및 기업성장집합투자기구(BDC) 계좌 편입 방향',
      },
    ],
    siblingSlugs: [
      'productive-isa-us-etf-investor-split',
      'us-etf-dividend-dow-isa-vs-pension',
      'us-etf-sp500-real-cost-5-providers',
    ],
    relatedBriefingSlug: 'productive-finance-isa-vs-brokerage-isa-2027',
    relatedBriefingTitle: '2027년 생산적금융 ISA와 기존 중개형 ISA 중복 가입 비교',
  },
  {
    slug: 'productive-isa-us-etf-investor-split',
    canonicalPath: '/tools/scenarios/productive-isa-us-etf-investor-split',
    category: 'productive_isa_dividend',
    title: '미국 ETF 중심 투자자의 생산적금융 ISA와 중개형 ISA 분배 전략',
    seoTitle: '미국 ETF 80% 투자자, 2027 생산적금융 ISA와 기존 중개형 ISA 분배 기준',
    summary:
      '만 38세 연봉 7,000만 원 직장인이 미국 ETF 80%와 국내 배당주 20%를 굴릴 때 기존 중개형 ISA를 지키며 국민성장형을 덧붙이는 전략이다.',
    seoDescription:
      '만 35세 이상 미국 ETF 중심 투자자의 2027년 국민성장형 생산적금융 ISA(전액 비과세, 총 2억)와 기존 중개형 ISA(미국 ETF 가능) 투트랙 배분 계산입니다.',
    asOf: '2026-12-25',
    calculatorHref: '/tools/productive-isa?age=38&salary=7000&annual=2000&us_pct=80',
    calculatorLabel: '만 38세 미국 비중 80% 2계좌 배분 계산하기',
    calculatorName: '2027 생산적금융 ISA 중복 배분 비교기',
    keyMetrics: [
      {
        label: '권장 투트랙 연간 배분',
        value: `중개형 ${formatKrwPrecise(usInvestorSplit.existingIsaUsAllocationKrw)} + 생산적 ${formatKrwPrecise(usInvestorSplit.productiveIsaDomesticAllocationKrw)}`,
        detail: '미국 ETF 80%는 기존 중개형 유지 · 국내 고배당 20%는 전액 비과세 분리',
        tone: 'benefit',
      },
      {
        label: '국내 배당 5년 누적 세금 (배당률 5%)',
        value: '0원 (일반계좌 46만 2,000원)',
        detail: `5년 예상 국내 배당 ${formatKrwPrecise(usInvestorSplit.fiveYearDomesticDividendKrw)} 전액 비과세`,
        tone: 'accent',
      },
      {
        label: '만 35세 이상 국민성장형 특징',
        value: '소득공제 0원 · 총 2억 한도',
        detail: '청년형 연령 초과 시 이자·배당 전액 비과세 혜택에 집중',
        tone: 'neutral',
      },
    ],
    comparisonTable: {
      caption: '만 38세 미국 ETF 80% · 국내 배당주 20%(연 2,000만 원, 국내 배당률 5% 5년 누적) 계좌 배치 비교',
      headers: ['계좌 배치안', '미국 ETF 운용처', '국내 배당주 운용처', '국내 배당 5년 세금', '핵심 장점과 한계'],
      rows: [
        [
          '기존 중개형 ISA 단독 (1계좌)',
          '중개형 ISA (1,600만/년)',
          '중개형 ISA (400만/년)',
          `비과세 200만 초과 시 ${formatKrwPrecise(usInvestorSplit.existingIsaExcessDomesticTaxKrw)}`,
          '미국 ETF와 국내 배당이 200만 비과세 한도를 서로 소진',
        ],
        [
          '중개형 ISA + 일반계좌 혼합',
          '중개형 ISA (1,600만/년)',
          '일반 위탁계좌 (400만/년)',
          formatKrwPrecise(usInvestorSplit.generalAccountDomesticTaxKrw),
          '국내 배당 15.4% 과세 및 연 1,000만 초과 시 건보료 합산 위험',
        ],
        [
          '투트랙 중복 배분 (권장)',
          '중개형 ISA (1,600만/년)',
          '국민성장형 ISA (400만/년)',
          formatKrwPrecise(usInvestorSplit.productiveIsaDomesticTaxKrw),
          '기존 ISA 비과세 200만을 미국 ETF에 몰아주고 국내 배당 0% 과세',
        ],
        [
          '기존 ISA 해지 후 국민성장형 전환',
          '일반 직투 강제 (22% 양도세)',
          '국민성장형 ISA',
          '0원',
          '미국 ETF 절세 창구 상실로 장기 세후 손실 발생 (비권장)',
        ],
      ],
    },
    boundaryHeading: '만 35세 이상 미국 ETF 투자자가 기존 중개형 ISA를 지켜야 하는 이유',
    boundaryParagraphs: [
      '만 38세 연봉 7,000만 원 직장인은 청년형 연령 기준을 넘어 국민성장형 생산적금융 ISA 대상이 된다. 국민성장형에는 소득공제가 없고 국내 주식·펀드·국민성장펀드·BDC의 이자·배당 전액 비과세만 주어지므로, 미국 지수 ETF 비중이 80%인 투자자가 기존 중개형 ISA를 해지해 갈아타면 미국 ETF 절세 통로(200만 비과세 + 9.9% 분리과세)를 잃게 된다.',
      '대신 두 계좌를 역할별로 나누면 시너지가 커진다. 기존 중개형 ISA에 미국 ETF(연 1,600만 원)만 담아 200만 원 비과세 한도를 온전히 쓰고, 국내 은행·통신 고배당주(연 400만 원)는 국민성장형 생산적금융 ISA로 분리하면 5년 누적 국내 배당 300만 원에 붙는 세금을 일반 계좌(46만 2,000원) 대비 0원으로 줄이면서 금융소득종합과세 모수에서도 비켜간다.',
    ],
    checkpoints: [
      {
        title: '기존 ISA 총납입 1억 원 한도 포화 시점의 대안 역할',
        detail:
          '기존 중개형 ISA 총 1억 원 한도가 찼을 때 총 2억 원 한도의 국민성장형 생산적금융 ISA가 국내 고배당 자산의 추가 비과세 그릇이 된다.',
      },
      {
        title: '국내 상장 해외 ETF는 국민성장형 편입 불가 재확인',
        detail:
          '한국거래소 상장 원화 거래 상품이어도 기초지수가 미국 S&P500·나스닥100인 ETF는 해외 자산으로 분류되어 생산적금융 ISA에서 매수할 수 없다.',
      },
      {
        title: '국내 배당주 투자 계획이 0%라면 무리해 개설할 필요 없음',
        detail:
          '포트폴리오 전액이 미국 자산이라면 국민성장형을 굳이 열지 않고 기존 중개형 ISA와 연금저축·IRP 한도를 먼저 채우는 편이 단순하다.',
      },
    ],
    faqs: [
      {
        question: '국민성장형 생산적금융 ISA에서 받은 국내 고배당금도 건강보험료 소득에서 빠지나요?',
        answer:
          '빠진다. ISA 계좌 내 비과세·분리과세 금융소득은 금융소득종합과세(연 2,000만 원)와 건강보험료 소득 산정에서 모두 제외된다.',
      },
      {
        question: '국내 개별 주식 매매차익은 원래 비과세인데 생산적금융 ISA에 넣는 실익이 있나요?',
        answer:
          '배당소득(원래 15.4%)과 국내 주식형 펀드·고배당 ETF 분배금에서 전액 비과세 실익이 나온다. 배당률 5~7%대 국내 금융주나 고배당 ETF일수록 절세 폭이 크다.',
      },
      {
        question: '기존 중개형 ISA와 국민성장형 연간 2,000만 원 납입 한도는 별도인가요?',
        answer:
          '기존 ISA(총 1억)와 생산적금융 ISA(총 2억)는 중복 보유가 허용되는 투트랙 구조다. 실제 금융사 출시 시점의 세부 납입 합산 규칙은 2027년 시행령과 약관을 최종 확인한다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 조세특례제한법 ISA 과세특례',
        url: 'https://www.law.go.kr/법령/조세특례제한법',
        note: '기존 중개형 ISA 유지 및 국민성장형 생산적금융 ISA 중복 개설 근거',
      },
      {
        name: '기획재정부 2027년 세제 시행 안내',
        url: 'https://www.moef.go.kr/',
        note: '국민성장형 생산적금융 ISA 이자·배당 전액 비과세 및 총 2억 원 한도',
      },
    ],
    siblingSlugs: [
      'productive-isa-youth-dual-account',
      'us-etf-sp500-real-cost-5-providers',
      'dividend-tax-22m-employee-comprehensive',
    ],
    relatedBriefingSlug: 'productive-finance-isa-vs-brokerage-isa-2027',
    relatedBriefingTitle: '생산적금융 ISA와 기존 중개형 ISA 중복 가입 조건과 한도',
  },
  {
    slug: 'dividend-tax-10m-nhis-dependent-cliff',
    canonicalPath: '/tools/scenarios/dividend-tax-10m-nhis-dependent-cliff',
    category: 'productive_isa_dividend',
    title: '연 배당 1,200만 원 건강보험료 피부양자 탈락 경계선 계산',
    seoTitle: '연 배당 1,200만 원 건강보험료 피부양자 탈락 조건, 1,000만 원 절벽과 재산과표 5.4억',
    summary:
      '금융소득이 연 1,000만 원을 1원이라도 넘으면 전액이 건강보험료 소득에 합산되어 재산과표 5.4억 초과자나 연금 수령자는 피부양자에서 탈락한다.',
    seoDescription:
      '국내 배당 600만 원 + 미국 배당 600만 원(연 1,200만 원) 기준 2026년 건보료율 7.19%(장기요양 포함 8.13%) 피부양자 탈락 여부와 지역가입자 전환 보험료 계산입니다.',
    asOf: '2026-12-25',
    calculatorHref: '/tools/dividend-tax?kr=600&us=600&int=0&other=0&ins=dependent',
    calculatorLabel: '연 배당 1,200만 원 피부양자 판정 계산하기',
    calculatorName: '배당소득세 금융소득종합과세 건보료 계산기',
    keyMetrics: [
      {
        label: '연 1,200만 원 건보료 반영 소득',
        value: formatKrwPrecise(div12mBaseDependent.nhisImpact.financialIncomeCountedKrw),
        detail: '1,000만 원 초과 시 초과분(200만)이 아니라 전액 1,200만 원 합산',
        tone: 'pressure',
      },
      {
        label: '재산과표 5.4억 초과 시 탈락 보험료',
        value: `연 ${formatKrwPrecise(div12mHighPropertyDependent.nhisImpact.annualTotalNhisKrw)}`,
        detail: `소득분만 월 ${formatKrwPrecise(div12mHighPropertyDependent.nhisImpact.monthlyTotalNhisKrw)} (재산보험료 별도 부과)`,
        tone: 'accent',
      },
      {
        label: '국내 배당 600만 원 ISA 이전 시',
        value: '건보 반영 소득 0원 복귀',
        detail: '일반 계좌 미국 배당 600만 원만 남아 1,000만 원 절벽 아래 유지',
        tone: 'benefit',
      },
    ],
    comparisonTable: {
      caption: '은퇴자·피부양자 연 배당 1,200만 원(국내 600만 + 미국 600만) 조건별 피부양자 판정 및 2026년 건보료',
      headers: ['피부양자 세부 조건', '건보 합산소득', '피부양자 유지', '소득분 연 건보료 (8.13%)', '핵심 판정 기준'],
      rows: [
        [
          '배당 1,000만 원 이하 (국내 500 + 미국 500)',
          formatKrwPrecise(div10mSafe.nhisImpact.countedTotalIncomeKrw),
          '유지',
          formatKrwPrecise(div10mSafe.nhisImpact.annualTotalNhisKrw),
          '연 1,000만 원 이하 금융소득 0원 처리',
        ],
        [
          '배당 1,200만 · 재산과표 5.4억 이하 · 연금 0원',
          formatKrwPrecise(div12mBaseDependent.nhisImpact.countedTotalIncomeKrw),
          '유지',
          formatKrwPrecise(div12mBaseDependent.nhisImpact.annualTotalNhisKrw),
          '합산소득 1,200만 ≤ 기준 2,000만 원',
        ],
        [
          '배당 1,200만 · 재산과표 5.4억 초과~9억 이하',
          formatKrwPrecise(div12mHighPropertyDependent.nhisImpact.countedTotalIncomeKrw),
          '탈락 (지역 전환)',
          `${formatKrwPrecise(div12mHighPropertyDependent.nhisImpact.annualTotalNhisKrw)}+`,
          '고재산 피부양자는 소득 1,000만 원 초과 시 즉시 탈락',
        ],
        [
          '배당 1,200만 · 국민연금 연 1,000만 동시 수령',
          formatKrwPrecise(div12mWithPensionDependent.nhisImpact.countedTotalIncomeKrw),
          '탈락 (지역 전환)',
          `${formatKrwPrecise(div12mWithPensionDependent.nhisImpact.annualTotalNhisKrw)}+`,
          '금융 1,200만 전액 + 연금 1,000만 = 2,200만 > 2,000만',
        ],
      ],
    },
    boundaryHeading: '배당 200만 원 더 받으려다 지역가입자로 밀리는 1,000만 원 절벽 구조',
    boundaryParagraphs: [
      '은퇴 후 자녀 직장건강보험 피부양자가 가장 먼저 걸리는 경계는 금융소득종합과세 2,000만 원이 아니라 건보료 1,000만 원 절벽이다. 이자·배당 합계가 연 1,000만 원 이하이면 건보료 소득이 0원이지만, 1,000만 원을 1원이라도 넘으면 초과분 200만 원이 아니라 1,200만 원 전체가 합산된다. 재산세 과세표준이 5억 4,000만 원 초과~9억 원 이하라면 소득 한도가 1,000만 원으로 줄어 즉시 탈락하고, 공적연금을 연 1,000만 원 받고 있어도 합산소득 2,200만 원으로 탈락한다.',
      '2026년 건보료율 7.19%와 장기요양 13.14%(실효 약 8.13%)를 적용하면 탈락 시 소득분만 연 97만~179만 원이 붙고 주택 재산보험료까지 추가된다. 반대로 국내 배당 600만 원 몫을 중개형 ISA로 옮기면 일반 계좌 금융소득이 600만 원으로 내려와 건보료 반영 소득이 0원으로 돌아온다.',
    ],
    checkpoints: [
      {
        title: '해외주식 양도차익은 건보료 피부양자 소득에서 0원 제외',
        detail:
          '미국주식 매매 양도차익은 분류과세 소득이라 건보 피부양자 판정에 1원도 반영되지 않는다. 피부양자 유지가 목표라면 고배당주보다 성장주·지수 ETF 비중이 안전하다.',
      },
      {
        title: '재산세 과세표준 9억 원 초과 시 소득과 무관하게 탈락',
        detail:
          '피부양자 재산 기준은 공시가격이 아니라 재산세 과세표준 기준이며, 과표 9억 원을 넘으면 배당이 0원이어도 자격을 잃는다.',
      },
      {
        title: '부부 중 한 명만 소득 요건 탈락하면 배우자도 동반 탈락',
        detail:
          '부부가 함께 피부양자인 상태에서 한쪽의 합산소득이 기준을 넘기면 소득이 없는 배우자도 지역가입자로 동반 전환된다.',
      },
    ],
    faqs: [
      {
        question: '미국주식 배당금도 건강보험료 1,000만 원 기준에 들어가나요?',
        answer:
          '들어간다. 국내 증권사를 통해 지급받는 미국주식·ETF 배당금은 국내 이자·배당과 합산되어 연 1,000만 원 초과 시 건강보험공단 소득 자료로 전액 연계된다.',
      },
      {
        question: '연금저축과 IRP 사적연금 수령액도 피부양자 소득에 합산되나요?',
        answer:
          '연 1,500만 원 이하 저율 분리과세(3.3~5.5%)로 받는 사적연금은 건보료 소득에서 제외되며, 국민연금·공무원연금 같은 공적연금은 전액 합산된다.',
      },
      {
        question: '올해 일반 계좌 배당을 1,000만 원 이하로 줄이면 피부양자 자격은 언제 복귀되나요?',
        answer:
          '건보공단은 직전 연도 소득을 매년 11월 정기 조정에 반영한다. 올해 금융소득을 1,000만 원 이하로 낮춰두면 내년 5월 소득 확정 후 내년 11월 재취득 요건을 맞춘다.',
      },
    ],
    officialSources: [
      {
        name: '국민건강보험공단 피부양자 자격 인정 기준 안내',
        url: 'https://www.nhis.or.kr/nhis/policy/wbhada01700m01.do',
        note: '합산소득 2,000만 원(재산과표 5.4억 초과 시 1,000만 원) 및 금융소득 1,000만 원 초과 전액 합산',
      },
      {
        name: '국가법령정보센터 국민건강보험법 시행령 제41조 보수월액 및 소득월액',
        url: 'https://www.law.go.kr/법령/국민건강보험법시행령/제41조',
        note: '금융소득 1,000만 원 초과 시 건보료 산정 근거 및 2026년 요율 7.19%',
      },
    ],
    siblingSlugs: [
      'dividend-tax-22m-employee-comprehensive',
      'us-etf-dividend-dow-isa-vs-pension',
      'productive-isa-us-etf-investor-split',
    ],
    relatedBriefingSlug: 'us-stock-dividend-vs-capital-gain-health-insurance',
    relatedBriefingTitle: '미국주식 배당 1,000만 원 넘으면 건강보험료 피부양자 탈락할까',
  },
  {
    slug: 'dividend-tax-22m-employee-comprehensive',
    canonicalPath: '/tools/scenarios/dividend-tax-22m-employee-comprehensive',
    category: 'productive_isa_dividend',
    title: '직장인 연 배당 2,200만 원 금융소득종합과세와 보수외 건보료 계산',
    seoTitle: '직장인 연 배당 2,200만 원 종합소득세 추가세와 보수외 건강보험료 계산표',
    summary:
      '연봉 8,000만 원 직장인이 국내 배당 800만 원과 미국 배당 1,400만 원을 받으면 5월 종합소득세 추가세와 보수외 건보료가 동시에 열린다.',
    seoDescription:
      '과세표준 5,400만 원 직장인의 연 배당 2,200만 원(국내 800만 + 미국 1,400만) 5월 종합소득세 추가 납부액, 배당가산 10%, 2026년 보수외 건보료, ISA 절감액 계산입니다.',
    asOf: '2026-12-25',
    calculatorHref: '/tools/dividend-tax?kr=800&us=1400&int=0&other=5400&ins=employee',
    calculatorLabel: '직장인 배당 2,200만 원 세금과 건보료 계산하기',
    calculatorName: '배당소득세 금융소득종합과세 건보료 계산기',
    keyMetrics: [
      {
        label: '5월 종합소득세 추가 납부',
        value: formatKrwPrecise(div22mEmployee.additionalTotalTaxKrw),
        detail: `기납부 원천징수 ${formatKrwPrecise(div22mEmployee.totalWithheldTaxKrw)} 외 추가분 (한계세율 ${div22mEmployee.marginalNationalRatePct}%)`,
        tone: 'pressure',
      },
      {
        label: '직장인 보수외 건보료 (연)',
        value: formatKrwPrecise(div22mEmployee.nhisImpact.annualTotalNhisKrw),
        detail: `2,000만 원 초과분 200만 원 × 8.13% (월 ${formatKrwPrecise(div22mEmployee.nhisImpact.monthlyTotalNhisKrw)})`,
        tone: 'accent',
      },
      {
        label: '국내 배당 800만 ISA 이전 시 절감',
        value: formatKrwPrecise(div22mEmployee.isaEstimatedAnnualSavingsKrw),
        detail: `세금+건보 실효 부담률 ${div22mEmployee.effectiveTotalBurdenPct.toFixed(1)}%에서 종합과세·보수외 건보 동시 회피`,
        tone: 'benefit',
      },
    ],
    comparisonTable: {
      caption: '직장인 연 배당 2,200만 원(국내 800만 + 미국 1,400만) 과세표준 구간별 세금과 2026년 보수외 건보료 비교',
      headers: ['직장인 조건', '기납부 원천세', '5월 추가 종소세', '보수외 연 건보료', '총 실효 부담률'],
      rows: [
        [
          '배당 2,000만 원 딱 맞춤 (과표 5,400만)',
          formatKrwPrecise(div20mEmployeeSafe.totalWithheldTaxKrw),
          formatKrwPrecise(div20mEmployeeSafe.additionalTotalTaxKrw),
          formatKrwPrecise(div20mEmployeeSafe.nhisImpact.annualTotalNhisKrw),
          `${div20mEmployeeSafe.effectiveTotalBurdenPct.toFixed(1)}%`,
        ],
        [
          '배당 2,200만 · 연봉 8,000만 (과표 5,400만 · 24%)',
          formatKrwPrecise(div22mEmployee.totalWithheldTaxKrw),
          formatKrwPrecise(div22mEmployee.additionalTotalTaxKrw),
          formatKrwPrecise(div22mEmployee.nhisImpact.annualTotalNhisKrw),
          `${div22mEmployee.effectiveTotalBurdenPct.toFixed(1)}%`,
        ],
        [
          '배당 2,200만 · 연봉 1.2억 (과표 9,000만 · 35%)',
          formatKrwPrecise(div22mHighSalary.totalWithheldTaxKrw),
          formatKrwPrecise(div22mHighSalary.additionalTotalTaxKrw),
          formatKrwPrecise(div22mHighSalary.nhisImpact.annualTotalNhisKrw),
          `${div22mHighSalary.effectiveTotalBurdenPct.toFixed(1)}%`,
        ],
        [
          '배당 3,000만 · 연봉 8,000만 (국내 1,600 + 미국 1,400)',
          formatKrwPrecise(div30mEmployee.totalWithheldTaxKrw),
          formatKrwPrecise(div30mEmployee.additionalTotalTaxKrw),
          formatKrwPrecise(div30mEmployee.nhisImpact.annualTotalNhisKrw),
          `${div30mEmployee.effectiveTotalBurdenPct.toFixed(1)}%`,
        ],
      ],
    },
    boundaryHeading: '직장인이 연 2,000만 원을 200만 원 넘길 때 실제 늘어나는 금액의 실체',
    boundaryParagraphs: [
      `근로소득 과세표준이 5,400만 원(연봉 약 8,000만 원, 한계세율 24%)인 직장인이 국내 배당 800만 원과 미국 배당 1,400만 원으로 총 2,200만 원을 받으면 초과분 200만 원만 종합소득세에 합산된다. 이때 국내 상장기업 배당이 초과 구간에 우선 배치되어 2026년 배당가산율 10%(Gross-up, 법인세 이중과세 조정)와 배당세액공제, 미국 배당 외국납부세액공제가 함께 적용되어 5월 추가 종합소득세는 ${formatKrwPrecise(div22mEmployee.additionalTotalTaxKrw)}(과표 9,000만 원 35% 구간 ${formatKrwPrecise(div22mHighSalary.additionalTotalTaxKrw)}) 수준으로 억제된다.`,
      `직장가입자 보수외 건강보험료 역시 금융소득 2,200만 원 중 2,000만 원을 뺀 초과분 200만 원에만 2026년 8.13% 요율이 붙어 연 ${formatKrwPrecise(div22mEmployee.nhisImpact.annualTotalNhisKrw)}(월 ${formatKrwPrecise(div22mEmployee.nhisImpact.monthlyTotalNhisKrw)})이 나온다. 다만 임대·강연 같은 다른 보수외소득이 합산되면 초과 폭이 커지므로 국내 배당 800만 원을 중개형 ISA로 옮겨 종합과세와 보수외 건보료를 동시에 비켜가는 배치가 유리하다.`,
    ],
    checkpoints: [
      {
        title: '회사에 배당 소득이 자동 통보되는지 여부',
        detail:
          '5월 종합소득세와 보수외 건보료 고지는 개인 주소지와 홈택스·건보공단 앱으로 별도 발송되어 본인이 직접 납부하므로 회사 급여 담당자에게 통보되지 않는다.',
      },
      {
        title: '2026년 고배당기업 분리과세 특례는 과표 8,800만 원 이상에서 유리',
        detail:
          '국내 고배당 상장기업 배당 2,000만~3억 원 구간 22% 분리과세 특례는 과표 5,400만 원(24%)보다 과표 8,800만 원(35%·지방세 38.5%) 이상 구간에서 절세 폭이 뚜렷하다.',
      },
      {
        title: '다른 보수외소득(임대, 강연, 연금)이 있으면 2,000만 공제가 먼저 소진',
        detail:
          '직장가입자 보수외소득 2,000만 원 공제는 금융소득과 임대·사업·기타소득을 모두 합친 기준이므로 배당 외 부수입이 있다면 합산액으로 계산해야 한다.',
      },
    ],
    faqs: [
      {
        question: '금융소득이 2,200만 원이면 5월 종합소득세 신고를 꼭 직접 해야 하나요?',
        answer:
          '그렇다. 연말정산을 마친 직장인이라도 이자·배당 합계가 2,000만 원을 넘으면 다음 해 5월 홈택스에서 종합소득세 확정신고를 해야 무신고 가산세를 피한다.',
      },
      {
        question: '미국주식 배당 1,400만 원은 이미 미국에서 15%를 냈는데 한국에서 또 내나요?',
        answer:
          '소득세법 제57조 외국납부세액공제에 따라 미국 원천징수 세액을 한도 내에서 차감해 주므로 15%와 한국 한계세율 차액만큼만 추가 부담한다.',
      },
      {
        question: '직장인은 배당금이 연 1,000만 원을 넘으면 바로 건보료가 오르나요?',
        answer:
          '아니다. 직장가입자는 다른 보수외소득이 없다면 금융소득 연 2,000만 원까지는 추가 건보료가 0원이며, 2,000만 원 초과분에만 소득월액보험료가 부과된다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 소득세법 제62조 이자·배당소득에 대한 세액 계산의 특례',
        url: 'https://www.law.go.kr/법령/소득세법/제62조',
        note: '금융소득 2,000만 원 초과 비교과세 및 배당가산율 10% 적용 근거',
      },
      {
        name: '국세청 금융소득종합과세 안내',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2227&cntntsId=7667',
        note: '연간 이자·배당 2,000만 원 초과 5월 확정신고 및 외국납부세액공제 안내',
      },
      {
        name: '국민건강보험공단 보수외 소득월액보험료 안내',
        url: 'https://www.nhis.or.kr/nhis/policy/wbhada01700m01.do',
        note: '직장가입자 보수외소득 2,000만 원 초과분 2026년 7.19% 산정 기준',
      },
    ],
    siblingSlugs: [
      'dividend-tax-10m-nhis-dependent-cliff',
      'productive-isa-us-etf-investor-split',
      'us-etf-dividend-dow-isa-vs-pension',
    ],
    relatedBriefingSlug: 'us-stock-dividend-vs-capital-gain-health-insurance',
    relatedBriefingTitle: '해외주식 양도차익은 0원 배당금은 합산 건보료 기준',
  },
];
