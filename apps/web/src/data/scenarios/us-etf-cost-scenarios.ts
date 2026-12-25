import {
  formatManApprox,
  simulateEtfRealCostAccumulation,
  simulateTaxSavingAccounts,
} from '../../lib/scenarios/calculations.js';
import type { UtilityScenario } from '../../lib/scenarios/types.js';

// Scenario 6: S&P500 5사 실부담비용률 비교 (월 50만 원, 15년, 세전 연 8.8% 가정)
const sp500Providers = [
  { name: 'ACE 미국S&P500', baseFee: '0.0047%', realCost: 0.085, note: '5사 중 실부담 최저' },
  { name: 'TIGER 미국S&P500', baseFee: '0.0068%', realCost: 0.095, note: '최대 순자산 유동성' },
  { name: 'RISE 미국S&P500', baseFee: '0.0047%', realCost: 0.097, note: '표면 총보수 최저권' },
  { name: 'KODEX 미국S&P500', baseFee: '0.0062%', realCost: 0.108, note: '매매중개수수료 반영' },
  { name: 'SOL 미국S&P500', baseFee: '0.0500%', realCost: 0.141, note: '월배당 분배 구조' },
].map((p) => ({
  ...p,
  sim: simulateEtfRealCostAccumulation({
    monthlyContributionKrw: 500_000,
    horizonYears: 15,
    grossAnnualReturnPct: 8.8,
    annualExpenseRatioPct: p.realCost,
  }),
}));

const sp500Ace = sp500Providers[0]!;
const sp500Kodex = sp500Providers[3]!;
const sp500Sol = sp500Providers[4]!;
const sp500AceVsKodexDiff = sp500Ace.sim.netEndingBalanceKrw - sp500Kodex.sim.netEndingBalanceKrw;
const sp500AceVsSolDiff = sp500Ace.sim.netEndingBalanceKrw - sp500Sol.sim.netEndingBalanceKrw;

// Scenario 7: 나스닥100 5사 실부담비용률 비교 (월 50만 원, 15년, 세전 연 10.5% 가정)
const nasdaqProviders = [
  { name: 'ACE 미국나스닥100', baseFee: '0.0062%', realCost: 0.127, note: '5사 중 실부담 최저' },
  { name: 'RISE 미국나스닥100', baseFee: '0.0062%', realCost: 0.128, note: 'ACE와 0.001%p 차이' },
  { name: 'TIGER 미국나스닥100', baseFee: '0.0068%', realCost: 0.142, note: '대형 순자산 호가 촘촘' },
  { name: 'SOL 미국나스닥100', baseFee: '0.0500%', realCost: 0.184, note: '중소형 순자산 비용 구간' },
  { name: 'KODEX 미국나스닥100', baseFee: '0.0062%', realCost: 0.185, note: '기타·매매비용 비중 높음' },
].map((p) => ({
  ...p,
  sim: simulateEtfRealCostAccumulation({
    monthlyContributionKrw: 500_000,
    horizonYears: 15,
    grossAnnualReturnPct: 10.5,
    annualExpenseRatioPct: p.realCost,
  }),
}));

const ndxAce = nasdaqProviders[0]!;
const ndxTiger = nasdaqProviders[2]!;
const ndxKodex = nasdaqProviders[4]!;
const ndxAceVsKodexDiff = ndxAce.sim.netEndingBalanceKrw - ndxKodex.sim.netEndingBalanceKrw;

// Scenario 8: 미국배당다우존스 ISA vs 연금저축 외국납부세액공제 (월 50만 원, 15년, 가격 4.5% + 배당 3.5%)
const divDowOver55 = simulateTaxSavingAccounts({
  salaryBracket: 'over_55m',
  monthlyContributionKrw: 500_000,
  horizonYears: 15,
  annualPriceReturnPct: 4.5,
  annualDividendYieldPct: 3.5,
  withdrawalMode: 'pension_55',
  reinvestTaxCredit: true,
  enableIsaToPensionTransfer: true,
  selectedStrategy: 'combo_optimal',
});
const divDowEarlyCancel = simulateTaxSavingAccounts({
  salaryBracket: 'over_55m',
  monthlyContributionKrw: 500_000,
  horizonYears: 15,
  annualPriceReturnPct: 4.5,
  annualDividendYieldPct: 3.5,
  withdrawalMode: 'early_cancel',
  reinvestTaxCredit: true,
  enableIsaToPensionTransfer: false,
  selectedStrategy: 'pension_only',
});

export const US_ETF_COST_SCENARIOS: readonly UtilityScenario[] = [
  {
    slug: 'us-etf-sp500-real-cost-5-providers',
    canonicalPath: '/tools/scenarios/us-etf-sp500-real-cost-5-providers',
    category: 'us_etf_cost',
    title: '미국 S&P500 ETF 5사 실부담비용률 ACE 0.085% TIGER 0.095% KODEX 0.108% 비교',
    seoTitle: '국내상장 미국 S&P500 ETF 5사 실부담비용률 비교 (ACE TIGER RISE KODEX SOL)',
    summary:
      '총보수는 0.0047%로 비슷하지만 기타비용과 매매중개수수료를 합친 실부담비용률은 ACE 0.085%부터 SOL 0.141%까지 벌어진다.',
    seoDescription:
      '금융투자협회 공시 기준 국내상장 미국 S&P500 ETF 5사 실부담비용률(ACE 0.085%, TIGER 0.095%, RISE 0.097%, KODEX 0.108%, SOL 0.141%)과 월 50만 원 15년 누적 비용 차이입니다.',
    asOf: '2026-12-25',
    calculatorHref: '/tools/us-etf-real-cost?index=sp500&monthly=50&years=15',
    calculatorLabel: 'S&P500 월 50만 원 15년 실부담 비교기 열기',
    calculatorName: '국내상장 미국 ETF 실부담비용 비교기',
    keyMetrics: [
      {
        label: 'ACE 미국S&P500 실부담',
        value: '0.085%',
        detail: `표면 총보수 0.0047%의 약 18배 · 15년 비용 ${formatManApprox(sp500Ace.sim.cumulativeFeeDragKrw)}`,
        tone: 'benefit',
      },
      {
        label: 'TIGER 대 KODEX 격차',
        value: '0.095% vs 0.108%',
        detail: `ACE 대비 KODEX 15년 잔고 차이 ${formatManApprox(sp500AceVsKodexDiff)}`,
        tone: 'neutral',
      },
      {
        label: '최저(ACE) 대 최고(SOL) 15년 격차',
        value: formatManApprox(sp500AceVsSolDiff),
        detail: '월 50만 원 · 15년 원금 9,000만 원 · 세전 연 8.8% 복리 기준',
        tone: 'accent',
      },
    ],
    comparisonTable: {
      caption: '국내상장 환노출 미국 S&P500 ETF 5사 실부담비용률과 15년 적립 비용 (월 50만 원, 원금 9,000만 원)',
      headers: ['상품명', '표면 총보수', '실부담비용률', '15년 예상 잔고', '누적 비용 차감'],
      rows: sp500Providers.map((p) => [
        p.name,
        p.baseFee,
        `${p.realCost.toFixed(3)}%`,
        formatManApprox(p.sim.netEndingBalanceKrw),
        formatManApprox(p.sim.cumulativeFeeDragKrw),
      ]),
    },
    boundaryHeading: '0.0047% 총보수 경쟁 뒤에 숨은 기타비용과 갈아타기 손익분기',
    boundaryParagraphs: [
      '국내 자산운용사들이 미국 S&P500 ETF 표면 총보수를 연 0.0047%~0.0068% 수준까지 내리면서 보수 경쟁이 치열하지만, 투자자 수익률에서 실제로 빠져나가는 돈은 금융투자협회 전자공시에 집계되는 실부담비용률이다. 실부담비용률은 표면 총보수에 지수사용료·예탁결제비·회계감사비 같은 기타비용과 주식 매매 시 증권사에 내는 매매중개수수료율을 모두 더한 숫자다.',
      `2026년 환노출형 공시 기준 ACE가 0.085%로 가장 낮고 TIGER(0.095%), RISE(0.097%), KODEX(0.108%), SOL(0.141%) 순으로 이어진다. 월 50만 원씩 15년(총 원금 9,000만 원, 세전 연 8.8% 가정) 적립하면 ACE와 KODEX의 15년 최종 잔고 격차는 약 ${formatManApprox(sp500AceVsKodexDiff)}, SOL과의 격차는 약 ${formatManApprox(sp500AceVsSolDiff)} 안팎이다.`,
      '신규 적립을 시작한다면 실부담비용률이 낮고 순자산이 넉넉한 상품을 고르는 편이 유리하다. 반면 이미 일반 계좌에서 수익이 쌓인 기존 S&P500 ETF를 0.01~0.02%p 아끼겠다고 전량 매도해 갈아타면 매매 호가 스프레드와 배당소득세 15.4%가 즉시 발생해 15년 수수료 절감분보다 손실이 더 커진다. 기존 물량은 그대로 두고 신규 매수분만 옮기거나, 연금저축과 중개형 ISA 계좌를 먼저 채우는 선택이 세후 잔고를 훨씬 크게 바꾼다.',
    ],
    checkpoints: [
      {
        title: '매매중개수수료율은 분기마다 변하는 변동 비용',
        detail:
          '신규 자금 유입이나 지수 리밸런싱이 많았던 해에는 매매중개수수료율이 일시적으로 올라 실부담비용 순위가 바뀔 수 있다. 직전 분기 단발성 수치보다 최근 1~2년 평균 추이와 순자산 규모를 함께 봐야 한다.',
      },
      {
        title: '환노출형과 환헤지(H) 상품은 비용 구조가 다름',
        detail:
          '종목명 끝에 (H)가 붙은 환헤지 ETF는 공시 실부담비용률과 별도로 한미 기준금리 차이에 따른 환헤지 비용이 수익률에서 매일 차감된다. 장기 적립 시 환율 변동 노출을 감수하더라도 환노출형과 헤지 비용 차이를 반드시 비교해야 한다.',
      },
      {
        title: '일반 계좌 과세 방식 차이 점검 (국내상장 ETF 15.4% vs 미국 직투 22%)',
        detail:
          '국내상장 미국 S&P500 ETF를 일반 위탁계좌에서 매도하면 매매차익이 배당소득(15.4%)으로 잡혀 금융소득종합과세(연 2,000만 원)와 건강보험료 소득에 합산된다. 따라서 국내상장 ETF는 ISA나 연금계좌에 담을 때 가장 큰 장점이 나온다.',
      },
    ],
    faqs: [
      {
        question: '실부담비용률은 계좌에서 현금으로 따로 빠져나가나요?',
        answer:
          '아니다. 총보수와 기타비용, 매매중개수수료는 모두 ETF 순자산가치(NAV)에 매일 조금씩 반영되어 차감된다. 계좌 거래내역에 수수료 출금이 찍히지는 않지만 장기 수익률 격차로 그대로 나타난다.',
      },
      {
        question: '미국 본토 ETF인 VOO(0.03%) 직투와 국내상장 S&P500 ETF 중 무엇이 유리한가요?',
        answer:
          '수수료만 보면 VOO(0.03%)가 연 0.05~0.07%p 저렴하다. 하지만 연금저축 세액공제(13.2~16.5%)와 ISA 비과세·9.9% 분리과세 절세 폭이 수수료 차이를 크게 압도하므로 절세계좌 한도를 먼저 국내상장 ETF로 채우고 남는 자금을 직투하는 순서가 보편적이다.',
      },
      {
        question: 'TIGER와 ACE 차이가 0.01%p인데 지금 들고 있는 TIGER를 팔고 ACE로 옮길까요?',
        answer:
          '연금저축이나 ISA 계좌 내부에서는 매도 시 즉시 과세가 없지만 호가 스프레드와 거래수수료가 들고, 실부담비용 순위도 매년 소폭 뒤바뀐다. 0.01%p(1억 원당 연 1만 원) 차이 때문에 기존 보유분을 갈아타기보다 신규 적립분부터 비교해 담는 편이 실익이 크다.',
      },
    ],
    officialSources: [
      {
        name: '금융투자협회 전자공시서비스 펀드별 보수비용 비교',
        url: 'https://dis.kofia.or.kr/websquare/index.jsp?w2xPath=/wq/fundann/DISFundFeeCMS.xml&divisionId=MDIS01005001000000&serviceId=SDIS01005001000',
        note: 'ETF별 총보수, 기타비용, 매매중개수수료율 합산 실부담비용률 공식 공시',
      },
      {
        name: '금융투자협회 자산운용 통계 포털',
        url: 'https://www.kofia.or.kr/',
        note: '국내 상장 해외지수 ETF 운용 보수 및 비용 공시 기준 안내',
      },
    ],
    siblingSlugs: [
      'us-etf-nasdaq100-real-cost-compare',
      'us-etf-dividend-dow-isa-vs-pension',
      'productive-isa-us-etf-investor-split',
    ],
    relatedBriefingSlug: 'korea-listed-us-etf-real-expense-ratio-comparison',
    relatedBriefingTitle: '총보수 0.0047%인데 실부담은 20배 국내상장 미국 ETF 비교',
  },
  {
    slug: 'us-etf-nasdaq100-real-cost-compare',
    canonicalPath: '/tools/scenarios/us-etf-nasdaq100-real-cost-compare',
    category: 'us_etf_cost',
    title: '미국 나스닥100 ETF 5사 실부담비용률 ACE 0.127% TIGER 0.142% KODEX 0.185% 비교',
    seoTitle: '국내상장 미국 나스닥100 ETF 5사 실부담비용률 비교 (ACE RISE TIGER SOL KODEX)',
    summary:
      '나스닥100 ETF는 S&P500보다 지수사용료와 매매비용 비중이 커 ACE 0.127%와 KODEX 0.185% 사이 0.058%p 격차가 생긴다.',
    seoDescription:
      '2026년 금융투자협회 공시 기준 국내상장 미국 나스닥100 ETF 5사 실부담비용률(ACE 0.127%, RISE 0.128%, TIGER 0.142%, SOL 0.184%, KODEX 0.185%)과 15년 복리 비용 격차입니다.',
    asOf: '2026-12-25',
    calculatorHref: '/tools/us-etf-real-cost?index=nasdaq100&monthly=50&years=15',
    calculatorLabel: '나스닥100 월 50만 원 15년 실부담 비교하기',
    calculatorName: '국내상장 미국 ETF 실부담비용 비교기',
    keyMetrics: [
      {
        label: '최저 실부담 (ACE · RISE)',
        value: '0.127% / 0.128%',
        detail: `15년 적립 비용 ${formatManApprox(ndxAce.sim.cumulativeFeeDragKrw)} (연 10.5% 가정)`,
        tone: 'benefit',
      },
      {
        label: 'TIGER 실부담비용률',
        value: '0.142%',
        detail: `15년 예상 잔고 ${formatManApprox(ndxTiger.sim.netEndingBalanceKrw)}`,
        tone: 'neutral',
      },
      {
        label: 'ACE 대 KODEX(0.185%) 15년 차이',
        value: formatManApprox(ndxAceVsKodexDiff),
        detail: '실부담 0.058%p 격차 · 월 50만 원 15년 원금 9,000만 원',
        tone: 'accent',
      },
    ],
    comparisonTable: {
      caption: '국내상장 환노출 미국 나스닥100 ETF 5사 실부담비용률과 15년 누적 비용 (월 50만 원, 세전 연 10.5%)',
      headers: ['상품명', '표면 총보수', '실부담비용률', '15년 예상 잔고', '누적 비용 차감'],
      rows: nasdaqProviders.map((p) => [
        p.name,
        p.baseFee,
        `${p.realCost.toFixed(3)}%`,
        formatManApprox(p.sim.netEndingBalanceKrw),
        formatManApprox(p.sim.cumulativeFeeDragKrw),
      ]),
    },
    boundaryHeading: '나스닥100 ETF 실부담이 S&P500보다 0.04~0.08%p 비싼 이유',
    boundaryParagraphs: [
      '같은 운용사의 미국 지수 ETF라도 나스닥100 추종 상품은 S&P500 상품보다 실부담비용률이 일제히 높다. 표면 총보수는 ACE·RISE·KODEX 모두 연 0.0062%로 거의 동일하지만, 나스닥 거래소 지수 라이선스 사용료와 분기별 리밸런싱·편출입 과정에서 발생하는 해외 주식 매매중개수수료가 기타비용 항목에 더 무겁게 반영되기 때문이다.',
      `2026년 공시 기준 환노출형 나스닥100 5사 중 ACE(0.127%)와 RISE(0.128%)가 최저권이고 TIGER(0.142%)가 뒤를 잇는다. 반면 SOL(0.184%)과 KODEX(0.185%)는 최저권 대비 연 0.057~0.058%p 높다. 월 50만 원씩 15년(원금 9,000만 원, 세전 연 10.5% 가정) 굴리면 ACE와 KODEX의 최종 잔고 차이는 약 ${formatManApprox(ndxAceVsKodexDiff)}까지 벌어진다.`,
      '나스닥100처럼 장기 기대수익률과 변동성이 동시에 큰 지수는 복리 구간이 길어질수록 0.05%p 비용 차이도 누적 금액이 커진다. 여기에 2025년 세법 개편으로 해외 주식형 자동재투자(TR) ETF의 분배 유보가 막혀 분배형 전환이 이뤄진 점까지 겹쳤으므로, 연금저축·IRP와 ISA 계좌 안에서 실부담비용과 추적오차(괴리율)를 같이 확인해 고르는 전략이 유효하다.',
    ],
    checkpoints: [
      {
        title: '배당수익률 0.7%대라 외국납부세액 선환급 폐지 타격이 작음',
        detail:
          '나스닥100은 시가배당률이 연 0.7% 안팎으로 낮아 미국 현지 15% 원천징수로 인한 연금·ISA 과세이연 축소 폭이 고배당 ETF보다 훨씬 작다. 세제 혜택 계좌에 담기 유리한 지수 성격은 그대로 유지된다.',
      },
      {
        title: '미국 직투 QQQ(0.20%)와 QQQM(0.15%) 보수 역전 현상',
        detail:
          '미국 본토 대표 ETF인 QQQ(0.20%)와 QQQM(0.15%)과 비교하면 국내상장 ACE(0.127%)·RISE(0.128%)·TIGER(0.142%)는 실부담비용률 자체가 미국 본토 QQQM보다 오히려 낮거나 비슷하다. 절세계좌 혜택까지 더하면 국내상장 나스닥100 경쟁력이 뚜렷하다.',
      },
      {
        title: 'IRP 계좌에서는 위험자산 70% 한도 적용 확인',
        detail:
          '연금저축펀드는 나스닥100 ETF를 100% 담을 수 있지만, IRP(개인형 퇴직연금)에서는 주식형 ETF 비중이 최대 70%로 제한돼 나머지 30%는 채권혼합형이나 예금·TDF 같은 안전자산으로 채워야 한다.',
      },
    ],
    faqs: [
      {
        question: '나스닥100 ETF는 미국 QQQM을 직접 사는 것보다 국내상장 ETF가 수수료도 싼가요?',
        answer:
          '그렇다. 2026년 기준 QQQ(0.20%)와 QQQM(0.15%)의 운용보수보다 국내상장 ACE(0.127%), RISE(0.128%), TIGER(0.142%)의 실부담비용률이 더 낮다. 다만 환전 비용, 추적오차, 계좌 유형(일반 계좌 15.4% 배당과세 대 직투 250만 원 공제 후 22% 양도세)을 함께 비교해야 한다.',
      },
      {
        question: 'KODEX 미국나스닥100은 총보수가 0.0062%인데 왜 실부담이 0.185%까지 높게 나오나요?',
        answer:
          '표면 총보수 외에 지수사용료, 해외 수탁수수료, 그리고 상품 규모 확대나 리밸런싱 과정에서 발생한 매매중개수수료율이 합산되기 때문이다. 매매중개수수료는 펀드 순자산 대비 거래 회전율에 따라 연도별로 변동할 수 있다.',
      },
      {
        question: '나스닥100 TR(자동재투자) 상품은 앞으로도 계속 살 수 있나요?',
        answer:
          '2025년 소득세법 시행령 개정으로 해외 주식형 ETF의 이자·배당 분배 유보가 제한되면서 국내상장 미국 지수 TR 상품들은 분배금을 주기적으로 지급하는 분배형 구조로 전환되었다. 연금·ISA 계좌에서는 입금된 분배금을 직접 재매수하면 복리 효과를 이어갈 수 있다.',
      },
    ],
    officialSources: [
      {
        name: '금융투자협회 전자공시서비스 ETF 실부담비용 공시',
        url: 'https://dis.kofia.or.kr/websquare/index.jsp?w2xPath=/wq/fundann/DISFundFeeCMS.xml&divisionId=MDIS01005001000000&serviceId=SDIS01005001000',
        note: '국내상장 나스닥100 ETF 5사 총보수·기타비용·매매중개수수료율 비교',
      },
      {
        name: '국가법령정보센터 소득세법 시행령 제26조의2 집합투자기구 이익 계산',
        url: 'https://www.law.go.kr/법령/소득세법시행령/제26조의2',
        note: '해외주식형 TR ETF 분배 유보 제한 및 배당소득 과세 기준',
      },
    ],
    siblingSlugs: [
      'us-etf-sp500-real-cost-5-providers',
      'us-etf-dividend-dow-isa-vs-pension',
      'productive-isa-us-etf-investor-split',
    ],
    relatedBriefingSlug: 'korea-listed-us-etf-real-expense-ratio-comparison',
    relatedBriefingTitle: '국내상장 미국 S&P500 나스닥100 ETF 실부담비용률 비교',
  },
  {
    slug: 'us-etf-dividend-dow-isa-vs-pension',
    canonicalPath: '/tools/scenarios/us-etf-dividend-dow-isa-vs-pension',
    category: 'us_etf_cost',
    title: '미국배당다우존스 ISA vs 연금저축 외국납부세액공제 15년 비교',
    seoTitle: '미국배당다우존스 ETF ISA와 연금저축 비교, 2026 외국납부세액공제 세후 격차',
    summary:
      '선환급 폐지 이후 미국배당다우존스를 월 50만 원씩 15년 모을 때 ISA 크레딧과 2026년 7월 연금계좌 공제 상계 차이를 계산했다.',
    seoDescription:
      '미국배당다우존스 ETF 4사 실부담비용률(TIGER 0.108% 등)과 2026년 7월 시행 연금계좌 외국납부세액 크레딧, ISA 만기 9.9% 상계, 직투 15년 세후 실수령액 비교입니다.',
    asOf: '2026-12-25',
    calculatorHref: '/tools/us-etf-real-cost?index=us_dividend&monthly=50&years=15',
    calculatorLabel: '미국배당다우존스 15년 세후 비교기 열기',
    calculatorName: '국내상장 미국 ETF 실부담비용 비교기',
    keyMetrics: [
      {
        label: '연금·ISA 조합 15년 세후',
        value: formatManApprox(divDowOver55.strategies.combo_optimal.netAfterTaxKrw),
        detail: `직투 대비 ${formatManApprox(divDowOver55.strategies.combo_optimal.vsDirectAdvantageKrw)} 유리 (총급여 5,500만 초과)`,
        tone: 'benefit',
      },
      {
        label: '연금저축 단독 (만 55세 수령)',
        value: formatManApprox(divDowOver55.strategies.pension_only.netAfterTaxKrw),
        detail: `세액공제 환급 ${formatManApprox(divDowOver55.strategies.pension_only.cumulativeTaxCreditRefundKrw)} + 2026.7 크레딧 상계`,
        tone: 'accent',
      },
      {
        label: '중개형 ISA 3년 풍차',
        value: formatManApprox(divDowOver55.strategies.isa_only.netAfterTaxKrw),
        detail: `직투(${formatManApprox(divDowOver55.strategies.direct_only.netAfterTaxKrw)}) 대비 ${formatManApprox(divDowOver55.strategies.isa_only.vsDirectAdvantageKrw)} 우위`,
        tone: 'neutral',
      },
    ],
    comparisonTable: {
      caption: '미국배당다우존스(주가 4.5% + 배당 3.5%, 월 50만 원, 15년 원금 9,000만 원, 총급여 5,500만 초과) 계좌별 세후 비교',
      headers: ['계좌 전략', '세액공제 환급', '국내·미국 총세금', '15년 세후 실수령', '직투 대비 격차'],
      rows: [
        [
          '미국 직투 단독 (SCHD)',
          '0원',
          formatManApprox(divDowOver55.strategies.direct_only.totalTaxPaidKrw),
          formatManApprox(divDowOver55.strategies.direct_only.netAfterTaxKrw),
          '기준',
        ],
        [
          '중개형 ISA (3년 만기 정산)',
          '0원',
          formatManApprox(divDowOver55.strategies.isa_only.totalTaxPaidKrw),
          formatManApprox(divDowOver55.strategies.isa_only.netAfterTaxKrw),
          `+${formatManApprox(divDowOver55.strategies.isa_only.vsDirectAdvantageKrw)}`,
        ],
        [
          '연금저축·IRP (만 55세 연금 수령)',
          formatManApprox(divDowOver55.strategies.pension_only.cumulativeTaxCreditRefundKrw),
          formatManApprox(divDowOver55.strategies.pension_only.totalTaxPaidKrw),
          formatManApprox(divDowOver55.strategies.pension_only.netAfterTaxKrw),
          `+${formatManApprox(divDowOver55.strategies.pension_only.vsDirectAdvantageKrw)}`,
        ],
        [
          '연금 + ISA 조합 (만기 연금 이전)',
          formatManApprox(divDowOver55.strategies.combo_optimal.cumulativeTaxCreditRefundKrw),
          formatManApprox(divDowOver55.strategies.combo_optimal.totalTaxPaidKrw),
          formatManApprox(divDowOver55.strategies.combo_optimal.netAfterTaxKrw),
          `+${formatManApprox(divDowOver55.strategies.combo_optimal.vsDirectAdvantageKrw)}`,
        ],
        [
          '연금저축 중도 해지 (16.5% 과세)',
          formatManApprox(divDowEarlyCancel.strategies.pension_only.cumulativeTaxCreditRefundKrw),
          formatManApprox(divDowEarlyCancel.strategies.pension_only.totalTaxPaidKrw),
          formatManApprox(divDowEarlyCancel.strategies.pension_only.netAfterTaxKrw),
          `${divDowEarlyCancel.strategies.pension_only.vsDirectAdvantageKrw >= 0 ? '+' : ''}${formatManApprox(divDowEarlyCancel.strategies.pension_only.vsDirectAdvantageKrw)}`,
        ],
      ],
    },
    boundaryHeading: '선환급 폐지 뒤 바뀐 ISA와 연금계좌의 미국 배당 이중과세 계산',
    boundaryParagraphs: [
      '2025년 1월 1일부터 국세청 외국납부세액 선환급 제도가 폐지되면서, 국내상장 미국배당다우존스 ETF(실부담비용 TIGER 0.108%, ACE 0.146%, SOL 0.165%, KODEX 0.175%)도 분배금이 들어올 때마다 미국 현지에서 15%를 먼저 떼고 85%만 계좌에 입금된다. 재투자 시점의 과세이연 효과가 줄어든 것은 사실이다.',
      '대신 정부는 이중과세만은 막기 위해 두 단계 보완 장치를 넣었다. 중개형 ISA는 2025년 7월 1일부터 만기·해지 시 부과되는 9.9% 국내 분리과세 세액 한도 안에서 이미 미국에 낸 세금을 크레딧으로 차감한다(단, 남은 크레딧은 현금 환급이나 이월 불가). 연금저축과 IRP는 2026년 7월 1일 인출분부터(2025년 1월 이후 발생분 소급 적립) 14% 한도의 55%를 공제적립액으로 쌓아 만 55세 이후 3.3~5.5% 연금소득세에서 금융사가 자동 차감한다.',
      '월 50만 원(연 600만 원)씩 15년 적립해 만 55세 이후 연금으로 받는다면 연금저축의 13.2% 세액공제 환급금 재투자와 2026년 7월 크레딧 상계 덕분에 여전히 직투(SCHD)보다 2,400만 원 이상 앞선다. 반대로 55세 전에 중도 해지해 16.5% 기타소득세를 맞으면 유리했던 격차가 단숨에 줄어드므로, 3~5년 뒤 쓸 목적자금은 ISA에 두고 노후 자금만 연금계좌에 넣는 분리가 핵심이다.',
    ],
    checkpoints: [
      {
        title: '연금계좌 중도 해지 시 16.5% 기타소득세와 크레딧 손실',
        detail:
          '연금저축에서 세액공제 받은 원금과 운용수익을 만 55세 전 중도 해지하면 16.5% 세율이 일괄 부과된다. 총급여 5,500만 원 초과 직장인은 13.2% 환급받고 16.5%를 토해내는 역전이 생기므로 비상금 여력을 뺀 금액만 납입해야 한다.',
      },
      {
        title: '은퇴 후 건보료 피부양자 유지가 목표라면 중개형 ISA 우선',
        detail:
          '일반 계좌에서 SCHD 직투 배당이 연 1,000만 원을 넘으면 건강보험료 소득에 전액 합산된다. 반면 중개형 ISA 안의 배당 수익은 금융소득종합과세(2,000만 원)와 건강보험료 소득 산정에서 완전히 제외된다.',
      },
      {
        title: '4사 실부담비용률과 월분배 지급일 확인',
        detail:
          '국내상장 미국배당다우존스 ETF는 TIGER(0.108%), ACE(0.146%), SOL(0.165%), KODEX(0.175%) 순으로 실부담비용률 차이가 0.067%p에 달한다. 월중 배당과 월말 배당 상품이 섞여 있으므로 현금흐름 주기와 실부담을 함께 확인한다.',
      },
    ],
    faqs: [
      {
        question: '2026년 7월 연금계좌 외국납부세액공제 시행 후에도 배당 재투자 시 15%가 먼저 빠지나요?',
        answer:
          '그렇다. 2025년 선환급 폐지 자체는 유지되므로 분배금 입금 시에는 미국 현지 15% 원천징수 후 85%가 들어온다. 2026년 7월 보완책은 만 55세 이후 연금 수령 시 3.3~5.5% 국내 연금소득세를 한 번 더 내는 이중과세를 금융사 크레딧 적립액으로 상계해 주는 구조다.',
      },
      {
        question: 'ISA 만기 때 외국납부세액 크레딧이 9.9% 국내 세금보다 많이 남으면 현금으로 돌려주나요?',
        answer:
          '돌려주지 않는다. ISA 외국납부세액 크레딧은 만기·해지 시점의 국내 9.9% 분리과세 세액 한도 안에서만 차감되며, 초과 미공제 금액은 환급되거나 다음 ISA 계좌로 이월되지 않고 소멸한다.',
      },
      {
        question: '미국배당다우존스 15년 투자 시 총급여 5,000만 원 이하 직장인은 얼마나 더 유리한가요?',
        answer:
          '총급여 5,000만 원 이하라면 연금 세액공제율이 13.2%에서 16.5%로 올라가고, 중개형 ISA도 서민형(비과세 한도 400만 원)이 적용되어 직투 대비 절세 격차가 5,500만 원 초과 구간보다 수백만 원 더 크게 벌어진다.',
      },
    ],
    officialSources: [
      {
        name: '국가법령정보센터 소득세법 제129조 원천징수세율 및 간접투자 외국법인세액 공제',
        url: 'https://www.law.go.kr/법령/소득세법/제129조',
        note: '2026년 7월 1일 시행 연금계좌 외국납부세액 공제적립액 상계 근거',
      },
      {
        name: '기획재정부 세법개정안 및 시행령 안내',
        url: 'https://www.moef.go.kr/',
        note: '2025년 7월 ISA 외국납부세액 크레딧 정산 및 2026년 7월 연금계좌 보완 시행',
      },
      {
        name: '금융투자협회 전자공시서비스 ETF 실부담비용 비교',
        url: 'https://dis.kofia.or.kr/websquare/index.jsp?w2xPath=/wq/fundann/DISFundFeeCMS.xml&divisionId=MDIS01005001000000&serviceId=SDIS01005001000',
        note: '미국배당다우존스 ETF 4사 실부담비용률 공시 기준',
      },
    ],
    siblingSlugs: [
      'us-etf-sp500-real-cost-5-providers',
      'us-etf-nasdaq100-real-cost-compare',
      'dividend-tax-10m-nhis-dependent-cliff',
    ],
    relatedBriefingSlug: 'pension-isa-us-dividend-foreign-tax-credit-2026',
    relatedBriefingTitle: '선환급 폐지 뒤 바뀐 ISA와 연금저축 미국 배당 이중과세 공제',
  },
];
