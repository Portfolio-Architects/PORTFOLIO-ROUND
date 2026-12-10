import { nextRandom, REGION_META } from './birth.js';
import type { MarketRegime, RegionId, YearlyMarketData } from './types.js';

/**
 * Runtime market timeline engine for 127-year historical Korean & global data (1900 ~ 2026),
 * plus near-future AI era (2027 ~ 2055) and far-future biotech/cyber longevity era (2056 ~ 2160+).
 * Historical records are registered from public/data/investor-life/market-timeline.json
 * (synchronously in Node tests/RSI via market-timeline.ts, lazily via fetch in the browser).
 */
let historicalTimeline: Record<number, YearlyMarketData> = {};

export function registerHistoricalMarketTimeline(
  records: Record<string | number, YearlyMarketData>,
): void {
  const next: Record<number, YearlyMarketData> = {};
  for (const [key, value] of Object.entries(records)) {
    const yr = Number(key);
    if (Number.isFinite(yr) && value && typeof value.year === 'number') {
      next[yr] = value;
    }
  }
  historicalTimeline = next;
}

export function hasHistoricalMarketTimeline(): boolean {
  return Object.keys(historicalTimeline).length > 0;
}

export const HISTORICAL_START_YEAR = 1900;
export const HISTORICAL_END_YEAR = 2026;
export const FUTURE_MAX_YEAR = 2160;

const MARKOV_TRANSITIONS: Record<MarketRegime, ReadonlyArray<{ regime: MarketRegime; weight: number }>> = {
  expansion: [
    { regime: 'expansion', weight: 0.52 },
    { regime: 'sideways', weight: 0.24 },
    { regime: 'correction', weight: 0.12 },
    { regime: 'rate_shock', weight: 0.06 },
    { regime: 'crash', weight: 0.06 },
  ],
  sideways: [
    { regime: 'expansion', weight: 0.42 },
    { regime: 'sideways', weight: 0.3 },
    { regime: 'correction', weight: 0.14 },
    { regime: 'rate_shock', weight: 0.08 },
    { regime: 'crash', weight: 0.06 },
  ],
  correction: [
    { regime: 'expansion', weight: 0.48 },
    { regime: 'sideways', weight: 0.26 },
    { regime: 'correction', weight: 0.12 },
    { regime: 'crash', weight: 0.08 },
    { regime: 'rate_shock', weight: 0.06 },
  ],
  crash: [
    { regime: 'expansion', weight: 0.62 },
    { regime: 'sideways', weight: 0.22 },
    { regime: 'correction', weight: 0.1 },
    { regime: 'rate_shock', weight: 0.04 },
    { regime: 'crash', weight: 0.02 },
  ],
  rate_shock: [
    { regime: 'sideways', weight: 0.36 },
    { regime: 'expansion', weight: 0.32 },
    { regime: 'correction', weight: 0.18 },
    { regime: 'rate_shock', weight: 0.09 },
    { regime: 'crash', weight: 0.05 },
  ],
};

interface RegimeProfile {
  eraTags: readonly string[];
  headlines: readonly string[];
  kospiRange: [number, number];
  usRange: [number, number];
  highRiskRange: [number, number];
  housingRange: [number, number];
  depositRange: [number, number];
  loanRange: [number, number];
  inflationRange: [number, number];
}

const REGIME_PROFILES: Record<MarketRegime, RegimeProfile> = {
  expansion: {
    eraTags: ['기술 혁신 상승기', '실적 확장 국면', '완만한 강세장'],
    headlines: [
      '기업 실적 개선과 생산성 향상으로 위험자산이 고르게 오른 해',
      '글로벌 설비 투자가 늘며 국내외 주식시장이 강세를 보인 해',
      '완만한 물가와 경기 확장으로 자산 가격이 안정적으로 상승한 해',
    ],
    kospiRange: [5, 19],
    usRange: [7, 22],
    highRiskRange: [12, 52],
    housingRange: [1.5, 5.5],
    depositRange: [2.2, 3.2],
    loanRange: [3.4, 4.4],
    inflationRange: [1.8, 2.8],
  },
  sideways: {
    eraTags: ['지루한 박스권', '금리 관망기', '종목 장세'],
    headlines: [
      '지수는 큰 변동 없이 횡보하며 배당과 현금흐름이 주목받은 해',
      '경기 둔화 우려와 실적 방어가 맞서며 시장이 숨을 고른 해',
      '뚜렷한 주도주 없이 업종별 순환매만 이어진 해',
    ],
    kospiRange: [-5, 7],
    usRange: [-1, 10],
    highRiskRange: [-18, 16],
    housingRange: [-1.0, 2.0],
    depositRange: [2.4, 3.4],
    loanRange: [3.6, 4.7],
    inflationRange: [1.8, 2.8],
  },
  correction: {
    eraTags: ['실적 조정기', '밸류에이션 부담', '경기 둔화 우려'],
    headlines: [
      '고점 부담과 경기 지표 둔화로 주식시장이 조정을 받은 해',
      '성장주 중심으로 차익 실현 매물이 쏟아지며 계좌가 흔들린 해',
      '수출 둔화와 투자 심리 위축으로 변동성이 커진 해',
    ],
    kospiRange: [-19, -6],
    usRange: [-14, -2],
    highRiskRange: [-42, -16],
    housingRange: [-3.0, 0.5],
    depositRange: [2.6, 3.6],
    loanRange: [4.0, 5.2],
    inflationRange: [1.8, 3.0],
  },
  crash: {
    eraTags: ['글로벌 침체 충격', '신용 경색 폭락장', '시스템 위기'],
    headlines: [
      '대형 신용 이벤트가 터지며 글로벌 위험자산이 동반 급락한 해',
      '공포 심리가 시장을 덮으며 대출 비중이 높은 투자자들이 흔들린 해',
      '유동성 경색 속에 현금과 우량 자산의 가치가 극명하게 갈린 해',
    ],
    kospiRange: [-38, -22],
    usRange: [-30, -14],
    highRiskRange: [-68, -42],
    housingRange: [-7.5, -2.5],
    depositRange: [2.0, 3.5],
    loanRange: [4.6, 6.4],
    inflationRange: [0.8, 2.4],
  },
  rate_shock: {
    eraTags: ['물가 반등 고금리', '긴축 압박 국면', '이자 부담 쇼크'],
    headlines: [
      '물가 압력으로 기준금리가 다시 올라 대출 이자 부담이 커진 해',
      '고금리 장기화로 성장주와 부동산이 동시에 압박을 받은 해',
      '예금 금리가 매력적으로 올라가며 위험자산에서 자금이 빠져나간 해',
    ],
    kospiRange: [-20, -4],
    usRange: [-14, 2],
    highRiskRange: [-50, -18],
    housingRange: [-5.5, -1.5],
    depositRange: [4.0, 5.4],
    loanRange: [5.5, 7.2],
    inflationRange: [3.6, 5.4],
  },
};

const FAR_FUTURE_PROFILES: Record<MarketRegime, RegimeProfile> = {
  expansion: {
    eraTags: ['바이오 수명 연장 호황', '궤도 산업 확장기', '초장수 기술 랠리'],
    headlines: [
      '노화 지연 바이오와 인공장기 산업이 성장하며 글로벌 증시가 오른 해',
      '우주 에너지와 자율 로봇 생산성 향상으로 기업 이익이 커진 해',
      '초장수 세대의 장기 자금이 유입되며 글로벌 자산이 안정적으로 오른 해',
    ],
    kospiRange: [5, 18],
    usRange: [7, 23],
    highRiskRange: [15, 58],
    housingRange: [1.0, 5.0],
    depositRange: [2.0, 3.2],
    loanRange: [3.2, 4.4],
    inflationRange: [1.6, 2.8],
  },
  sideways: {
    eraTags: ['바이오 규제 조율기', '초고령 균형 국면', '기술 순환 장세'],
    headlines: [
      '인공장기 보험 적용 논쟁과 기술 규제로 시장이 방향을 가늠한 해',
      '자동화 과세 논의 속에 배당과 현금흐름 자산이 주목받은 해',
      '바이오와 우주 분야가 번갈아 오르며 지수가 완만히 횡보한 해',
    ],
    kospiRange: [-4, 7],
    usRange: [-1, 10],
    highRiskRange: [-18, 18],
    housingRange: [-1.2, 2.0],
    depositRange: [2.2, 3.4],
    loanRange: [3.4, 4.6],
    inflationRange: [1.6, 2.8],
  },
  correction: {
    eraTags: ['바이오 임상 조정기', '자동화 전환 진통', '신산업 거품 정리'],
    headlines: [
      '기대감이 앞섰던 노화 치료 기업 실적이 꺾이며 기술주가 조정받은 해',
      '자동화 전환기 고용 재편 우려로 소비 심리가 잠시 식은 해',
      '고평가된 미래 신산업 주식에서 차익 실현 매물이 나온 해',
    ],
    kospiRange: [-18, -5],
    usRange: [-14, -2],
    highRiskRange: [-44, -16],
    housingRange: [-3.2, 0.5],
    depositRange: [2.5, 3.6],
    loanRange: [3.8, 5.2],
    inflationRange: [1.8, 3.0],
  },
  crash: {
    eraTags: ['AI 신용 경색 충격', '궤도 물류 마비 위기', '글로벌 금융 급락'],
    headlines: [
      '자율 거래 시스템 연쇄 청산으로 글로벌 증시가 단기간 급락한 해',
      '대형 바이오 채권 부실 여파로 위험자산 전반에 매도가 쏟아진 해',
      '신용 경색 속에 현금 여력과 유지비 관리가 생존을 가른 해',
    ],
    kospiRange: [-36, -20],
    usRange: [-28, -14],
    highRiskRange: [-65, -40],
    housingRange: [-7.0, -2.5],
    depositRange: [2.0, 3.5],
    loanRange: [4.5, 6.2],
    inflationRange: [0.8, 2.4],
  },
  rate_shock: {
    eraTags: ['전력 자원 물가 충격', '고령 재정 고금리', '유지비 인플레 국면'],
    headlines: [
      '데이터센터 전력과 희토류 부족으로 물가와 금리가 함께 뛴 해',
      '초고령 재정 적자 확대 속에 채권 금리와 대출 이자가 오른 해',
      '의료 바이오 유지비와 생활 물가가 올라 현금흐름 관리가 중요해진 해',
    ],
    kospiRange: [-19, -4],
    usRange: [-13, 2],
    highRiskRange: [-48, -18],
    housingRange: [-5.0, -1.5],
    depositRange: [3.8, 5.2],
    loanRange: [5.4, 7.0],
    inflationRange: [3.5, 5.4],
  },
};

function lerpRounded(range: [number, number], roll: number): number {
  const val = range[0] + (range[1] - range[0]) * roll;
  return Number(val.toFixed(1));
}

export function getHistoricalMarketYear(year: number): YearlyMarketData | null {
  return historicalTimeline[year] ?? null;
}

export function getAllHistoricalYears(): YearlyMarketData[] {
  const years: YearlyMarketData[] = [];
  for (let y = HISTORICAL_START_YEAR; y <= HISTORICAL_END_YEAR; y += 1) {
    const entry = historicalTimeline[y];
    if (entry) years.push(entry);
  }
  return years;
}

export function resolveMarketYear(
  year: number,
  prevRegime: MarketRegime,
  rngState: number,
): { market: YearlyMarketData; nextRngState: number } {
  const historical = historicalTimeline[year];
  if (historical) {
    return { market: historical, nextRngState: rngState };
  }

  let rng = rngState;
  const rRegime = nextRandom(rng);
  rng = rRegime.nextState;

  const transitions = MARKOV_TRANSITIONS[prevRegime];
  let acc = 0;
  let nextRegime: MarketRegime = transitions[transitions.length - 1]!.regime;
  for (const t of transitions) {
    acc += t.weight;
    if (rRegime.value < acc) {
      nextRegime = t.regime;
      break;
    }
  }

  const prof = year >= 2056 ? FAR_FUTURE_PROFILES[nextRegime] : REGIME_PROFILES[nextRegime];
  const draws: number[] = [];
  for (let i = 0; i < 8; i += 1) {
    const step = nextRandom(rng);
    rng = step.nextState;
    draws.push(step.value);
  }

  const tagIdx = Math.min(prof.eraTags.length - 1, Math.floor(draws[0]! * prof.eraTags.length));
  const hlIdx = Math.min(prof.headlines.length - 1, Math.floor(draws[7]! * prof.headlines.length));

  return {
    market: {
      year,
      isHistorical: false,
      regime: nextRegime,
      eraTag: prof.eraTags[tagIdx]!,
      kospiPct: lerpRounded(prof.kospiRange, draws[1]!),
      usStockKrwPct: lerpRounded(prof.usRange, draws[2]!),
      highRiskPct: lerpRounded(prof.highRiskRange, draws[3]!),
      housingPct: lerpRounded(prof.housingRange, draws[4]!),
      depositRatePct: lerpRounded(prof.depositRange, draws[5]!),
      loanRatePct: lerpRounded(prof.loanRange, draws[6]!),
      inflationPct: lerpRounded(prof.inflationRange, (draws[5]! + draws[6]!) * 0.5),
      headline: prof.headlines[hlIdx]!,
    },
    nextRngState: rng,
  };
}

/**
 * Returns realistic entry home price in 만원 (2026 purchasing-power equivalent)
 * factoring in both current region and historical era PIR ratio.
 */
export function getRegionalHomePriceMan(region: RegionId, year: number): number {
  const baseMetroPriceMan = 58000; // 5.8억 (수도권 실거주 기준)
  const regionMult = REGION_META[region].housingPriceMultiplier;

  let eraPirMult: number;
  if (year < 1955) eraPirMult = 0.56;
  else if (year < 1975) eraPirMult = 0.64;
  else if (year < 1998) eraPirMult = 0.78;
  else if (year <= 2002) eraPirMult = 0.74;
  else if (year <= 2014) eraPirMult = 0.85;
  else if (year <= 2019) eraPirMult = 0.94;
  else if (year <= 2022) eraPirMult = 1.12;
  else if (year <= 2055) eraPirMult = 1.04;
  else eraPirMult = 1.06;

  return Math.round((baseMetroPriceMan * regionMult * eraPirMult) / 100) * 100;
}
