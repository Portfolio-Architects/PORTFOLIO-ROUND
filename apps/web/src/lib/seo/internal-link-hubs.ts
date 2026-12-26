import type { EditorialTrack, MarketScope, SectorCode } from '@second-order/shared';
import { listPublishedScenarios } from '../scenarios/catalog.js';

export type InteractiveHubId =
  | 'us-stock-tax'
  | 'tax-saving-accounts'
  | 'dividend-tax'
  | 'us-etf-real-cost'
  | 'productive-isa'
  | 'dependent-1m-check'
  | 'investor-life';

export type ToolFaqBucketId =
  | 'us-stock-tax'
  | 'tax-saving-accounts'
  | 'dividend-retirement';

export type CalculatorFaqKey =
  | ToolFaqBucketId
  | Exclude<InteractiveHubId, 'investor-life'>;

export const TOOL_FAQ_BUCKET_SHORT_LABELS: Readonly<Record<ToolFaqBucketId, string>> = {
  'us-stock-tax': '양도세',
  'tax-saving-accounts': '연금·ISA',
  'dividend-retirement': '배당·은퇴',
};

export interface ToolFaqBucketDefinition {
  id: ToolFaqBucketId;
  label: string;
  description: string;
  calculatorHref: string;
  calculatorCta: string;
}

export const TOOL_FAQ_BUCKETS: readonly ToolFaqBucketDefinition[] = [
  {
    id: 'us-stock-tax',
    label: '해외주식 양도세 FAQ',
    description: '매도 마감, 손익통산, 부양가족 100만 원, 배우자 증여, 5월 신고',
    calculatorHref: '/tools/us-stock-tax',
    calculatorCta: '양도세 계산기',
  },
  {
    id: 'tax-saving-accounts',
    label: '연금저축·ISA FAQ',
    description: '세액공제 한도, 생산적금융 ISA, IRP 퇴직금, 계좌 비교, ETF 비용',
    calculatorHref: '/tools/tax-saving-accounts',
    calculatorCta: '절세계좌 계산기',
  },
  {
    id: 'dividend-retirement',
    label: '배당·건보료·은퇴 FAQ',
    description: '배당 건보료, 국민연금 손익분기, 4% 룰, 가계 자산',
    calculatorHref: '/tools/dividend-tax',
    calculatorCta: '배당·건보료 계산기',
  },
] as const;

export interface ToolFaqGroup<T> {
  bucket: ToolFaqBucketDefinition;
  items: T[];
}

export interface InteractiveHubCard {
  id: InteractiveHubId;
  href: string;
  title: string;
  subtitle: string;
  cta: string;
  keywords: readonly string[];
}

export interface LinkableBriefingCandidate {
  id?: string;
  slug: string;
  title: string;
  summary?: string;
  bodyMarkdown?: string;
  sectorCode: SectorCode;
  editorialTrack?: EditorialTrack;
  marketScope?: MarketScope;
  companyIds?: readonly string[];
  isPinned?: boolean;
  publishedAt: string;
}

export const INTERACTIVE_HUB_CARDS: readonly InteractiveHubCard[] = [
  {
    id: 'us-stock-tax',
    href: '/tools/us-stock-tax',
    title: '해외주식 양도소득세 계산기',
    subtitle: '손익통산, 분할 익절, 배우자 증여 절세액 계산',
    cta: '계산하기',
    keywords: [
      '양도소득세',
      '양도세',
      '해외주식',
      '미국주식',
      '손익통산',
      '250만',
      '배우자 증여',
      '이월과세',
      '결제일',
      'T+1',
      '5월 신고',
      '양도차익',
      '환차익',
      '분할 매도',
      '분할 익절',
      '선입선출',
      '이동평균',
      '홈택스',
      '위택스',
      '무신고',
      '기한후신고',
      '가산세',
      '종가평균',
      '증여세',
      '배우자 해외주식',
      '미국주식 세금',
      '취득가액',
      '재매수',
      '워시세일',
    ],
  },
  {
    id: 'tax-saving-accounts',
    href: '/tools/tax-saving-accounts',
    title: '연금저축 ISA 비교 계산기',
    subtitle: '연금저축, 중개형 ISA, 미국 직투 세후 실수령액 비교',
    cta: '비교하기',
    keywords: [
      'ISA',
      '중개형',
      '연금저축',
      '연금저축펀드',
      'IRP',
      '절세계좌',
      '연금 세액공제',
      '세액공제 한도',
      '추가 세액공제',
      '풍차돌리기',
      '외국납부세액',
      '외국납부세액공제',
      '과세이연',
      '배당소득세',
      '미국 직투',
      '국내상장',
      'S&P500',
      '나스닥100',
      'SCHD',
      '배당성장',
      '실부담비용',
      '서민형',
      '중도해지',
      '연금 이전',
      '만기 이전',
      'ISA 만기',
      '연금전환',
      '사적연금',
      '퇴직금',
      '퇴직소득세',
      '연금계좌',
      '연금수령',
    ],
  },
  {
    id: 'dividend-tax',
    href: '/tools/dividend-tax',
    title: '배당소득세 건보료 계산기',
    subtitle: '금융소득 2,000만 원 종합과세, 고배당 분리과세, 건보료 피부양자 계산',
    cta: '계산하기',
    keywords: [
      '금융소득종합과세',
      '금융소득',
      '배당소득세',
      '배당금',
      '배당주',
      '미국 배당',
      '해외 배당',
      '미국 배당주',
      '외국납부세액공제',
      '외국납부세액',
      '분배금',
      '건강보험료',
      '건강보험',
      '건보료',
      '피부양자',
      '피부양자 탈락',
      '보수외',
      '소득월액보험료',
      '고배당',
      '고배당 분리과세',
      '배당가산',
      '그로스업',
      '월배당',
      '이자소득',
      '2,000만',
      '2000만원',
      '지역가입자',
    ],
  },
  {
    id: 'us-etf-real-cost',
    href: '/tools/us-etf-real-cost',
    title: '국내상장 미국 ETF 실부담비용 비교기',
    subtitle: 'S&P500, 나스닥100, 배당다우존스 운용사별 실부담비용률과 15년 계좌별 세후 비교',
    cta: '비교하기',
    keywords: [
      '실부담비용',
      '실부담비용률',
      '실부담',
      '총보수',
      '운용보수',
      '합성총보수',
      'TER',
      '기타비용',
      '매매중개',
      '국내상장',
      '미국 ETF',
      '해외 ETF',
      '미국 지수 ETF',
      '미국 배당 ETF',
      '배당 ETF',
      'ETF 비용',
      '외국납부세액공제',
      'S&P500',
      'S&P 500',
      '미국S&P500',
      '나스닥100',
      '나스닥 100',
      '미국나스닥100',
      '배당다우존스',
      '미국배당다우존스',
      '배당성장 ETF',
      'SCHD',
      'VOO',
      'QQQ',
      'QQQM',
      'TIGER',
      'KODEX',
      'ACE',
      'RISE',
      'SOL',
      '환노출',
      '금융투자협회',
      '금투협',
    ],
  },
  {
    id: 'productive-isa',
    href: '/tools/productive-isa',
    title: '2027 생산적금융 ISA 비교기',
    subtitle: '생산적금융 ISA 전액 비과세, 청년형 소득공제와 기존 중개형 ISA 배분 비교',
    cta: '비교하기',
    keywords: [
      '생산적금융',
      '생산적금융 ISA',
      '국민성장형',
      '국민성장펀드',
      '청년형 ISA',
      '청년형 소득공제',
      '청년형',
      '중개형 ISA',
      '서민형 ISA',
      '일반형 ISA',
      'ISA 비과세',
      'ISA 한도',
      'ISA 만기',
      '중복 가입',
      '중복 보유',
      '2계좌',
      '전액 비과세',
      '기존 중개형',
      'BDC',
      '국내주식형',
      '국내주식 ISA',
      '국내 고배당',
      '조세특례제한법',
    ],
  },
  {
    id: 'dependent-1m-check',
    href: '/tools/dependent-1m-check',
    title: '연말정산 부양가족 100만 판정기',
    subtitle: '배우자·자녀 해외주식 양도차익·배당 입력 시 인적공제 탈락과 예외 공제 판정',
    cta: '판정하기',
    keywords: [
      '부양가족',
      '부양가족 100',
      '인적공제',
      '연말정산',
      '기본공제',
      '배우자 공제',
      '배우자 증여',
      '배우자 해외주식',
      '자녀세액공제',
      '자녀 해외주식',
      '자녀 미국주식',
      '미성년 자녀',
      '100만 원',
      '100만원',
      '소득금액 100만',
      '연간 소득금액',
      '순매매차익',
      '선입선출',
      '이동평균',
      '취득가',
      '의료비',
      '등록금',
      '예외 공제',
    ],
  },
  {
    id: 'investor-life',
    href: '/investor-life',
    title: '투자 인생 시뮬레이션',
    subtitle: '1900년부터 2026년 사이 한국에 태어나 일과 자산 선택으로 한 평생 체험',
    cta: '태어나보기',
    keywords: [
      '은퇴',
      '노후 자금',
      '노후 생활',
      '노후 준비',
      '생애',
      '순자산',
      '가구 자산',
      '가계금융복지조사',
      '적정생활비',
      '국민연금',
      '조기수령',
      '연기수령',
      '4% 룰',
      '시퀀스 리스크',
      '현금 버킷',
      '인생 시뮬레이션',
      '파이어',
      '주거',
      '전세',
      '영끌',
      'IMF',
      '장수',
      '연금 생활',
      '노후 현금흐름',
      '은퇴 현금흐름',
    ],
  },
] as const;

const HUB_BY_ID = new Map<InteractiveHubId, InteractiveHubCard>(
  INTERACTIVE_HUB_CARDS.map((card) => [card.id, card]),
);

export function getInteractiveHubCard(id: InteractiveHubId): InteractiveHubCard {
  return HUB_BY_ID.get(id) ?? INTERACTIVE_HUB_CARDS[0]!;
}

export function resolveCalculatorFaqRouting(key: CalculatorFaqKey): {
  primaryBucket: ToolFaqBucketId;
  targetHub: InteractiveHubId;
} {
  switch (key) {
    case 'dividend-retirement':
    case 'dividend-tax':
      return { primaryBucket: 'dividend-retirement', targetHub: 'dividend-tax' };
    case 'us-etf-real-cost':
      return { primaryBucket: 'tax-saving-accounts', targetHub: 'us-etf-real-cost' };
    case 'productive-isa':
      return { primaryBucket: 'tax-saving-accounts', targetHub: 'productive-isa' };
    case 'dependent-1m-check':
      return { primaryBucket: 'us-stock-tax', targetHub: 'dependent-1m-check' };
    case 'tax-saving-accounts':
      return { primaryBucket: 'tax-saving-accounts', targetHub: 'tax-saving-accounts' };
    case 'us-stock-tax':
    default:
      return { primaryBucket: 'us-stock-tax', targetHub: 'us-stock-tax' };
  }
}

export type CalculatorHubId = Exclude<InteractiveHubId, 'investor-life'>;

export interface ScenarioRecommendationCard {
  slug: string;
  href: string;
  title: string;
  summary: string;
  relatedHubIds: readonly CalculatorHubId[];
  keywords: readonly string[];
}

export interface CompanionToolLink {
  id: CalculatorHubId;
  href: string;
  title: string;
  summary: string;
  cta: string;
}

export interface ToolCompanionDiscovery {
  toolId: CalculatorHubId;
  scenariosHubHref: string;
  companionTools: readonly CompanionToolLink[];
  scenarios: readonly ScenarioRecommendationCard[];
}

const SCENARIO_ROUTING_META: Readonly<
  Record<string, { relatedHubIds: readonly CalculatorHubId[]; keywords: readonly string[] }>
> = {
  'us-stock-tax-gain-5m': {
    relatedHubIds: ['us-stock-tax'],
    keywords: ['양도세', '양도소득세', '분할 매도', '분할 익절', '250만', '매도 마감', 'T+1'],
  },
  'us-stock-tax-gain-10m': {
    relatedHubIds: ['us-stock-tax'],
    keywords: ['양도세', '양도소득세', '손익통산', '홈택스', '5월 신고', '해외주식'],
  },
  'us-stock-tax-gain-30m': {
    relatedHubIds: ['us-stock-tax', 'dependent-1m-check'],
    keywords: ['배우자 증여', '배우자 해외주식', '이월과세', '종가평균', '증여세', '양도세'],
  },
  'us-stock-tax-fifo-vs-moving-average': {
    relatedHubIds: ['us-stock-tax', 'dependent-1m-check'],
    keywords: ['선입선출', '이동평균', '취득가', '양도세', '양도소득세'],
  },
  'dependent-1m-child-180m-trap': {
    relatedHubIds: ['dependent-1m-check', 'us-stock-tax'],
    keywords: ['부양가족', '100만 원', '100만원', '연말정산', '인적공제', '자녀 해외주식', '의료비', '등록금'],
  },
  'us-etf-sp500-real-cost-5-providers': {
    relatedHubIds: ['us-etf-real-cost', 'tax-saving-accounts'],
    keywords: ['실부담비용', '실부담비용률', 'S&P500', 'S&P 500', '총보수', '국내상장', '미국 ETF'],
  },
  'us-etf-nasdaq100-real-cost-compare': {
    relatedHubIds: ['us-etf-real-cost', 'tax-saving-accounts'],
    keywords: ['실부담비용', '실부담비용률', '나스닥100', '나스닥 100', '총보수', '기타비용', '미국 ETF'],
  },
  'us-etf-dividend-dow-isa-vs-pension': {
    relatedHubIds: ['us-etf-real-cost', 'tax-saving-accounts', 'dividend-tax'],
    keywords: ['외국납부세액공제', '외국납부세액', '미국 배당', '배당 ETF', '배당다우존스', 'SCHD', '연금계좌', '중개형 ISA'],
  },
  'productive-isa-youth-dual-account': {
    relatedHubIds: ['productive-isa', 'tax-saving-accounts'],
    keywords: ['생산적금융', '생산적금융 ISA', '청년형', '청년형 ISA', '중복 보유', '2계좌', '중개형 ISA'],
  },
  'productive-isa-us-etf-investor-split': {
    relatedHubIds: ['productive-isa', 'tax-saving-accounts', 'dividend-tax'],
    keywords: ['생산적금융', '생산적금융 ISA', '국민성장형', '중개형 ISA', '전액 비과세', '국내 고배당'],
  },
  'dividend-tax-10m-nhis-dependent-cliff': {
    relatedHubIds: ['dividend-tax', 'dependent-1m-check'],
    keywords: ['건보료', '건강보험료', '피부양자', '배당금', '미국 배당', '배당소득세', '금융소득'],
  },
  'dividend-tax-22m-employee-comprehensive': {
    relatedHubIds: ['dividend-tax', 'tax-saving-accounts'],
    keywords: ['금융소득종합과세', '2,000만', '배당소득세', '고배당', '보수외', '외국납부세액공제', '미국 배당'],
  },
  'tax-saving-pension-600-irp-300-refund': {
    relatedHubIds: ['tax-saving-accounts'],
    keywords: [
      '연금저축',
      'IRP',
      '900만',
      '600만',
      '연금 세액공제',
      '세액공제 한도',
      '세액공제 환급',
      '기타소득세',
      '중도해지',
    ],
  },
  'tax-saving-isa-maturity-300m-transfer': {
    relatedHubIds: ['tax-saving-accounts', 'productive-isa'],
    keywords: [
      'ISA 만기',
      '만기 전환',
      '연금전환',
      '연금 이전',
      '만기 이전',
      '300만',
      '추가 세액공제',
      '풍차돌리기',
      '60일',
    ],
  },
  'us-stock-tax-loss-harvesting-rebuy': {
    relatedHubIds: ['us-stock-tax'],
    keywords: [
      '손익통산',
      '재매수',
      '워시세일',
      '손실 확정',
      '손절 후 재매수',
      '양도세 0원',
      '매도 마감',
      'T+1',
    ],
  },
  'us-stock-tax-spouse-gift-30m': {
    relatedHubIds: ['us-stock-tax', 'dependent-1m-check'],
    keywords: [
      '배우자 증여',
      '이월과세',
      '6억',
      '증여 공제',
      '증여세',
      '종가평균',
      '3,000만',
      '2개월 평균',
    ],
  },
  'us-stock-tax-may-filing-20m': {
    relatedHubIds: ['us-stock-tax'],
    keywords: ['5월 확정신고', '확정신고', '무신고 가산세', '기한후신고', '납부지연', '증권사 대행', '위택스', '2,000만'],
  },
  'tax-saving-salary-80m-combo': {
    relatedHubIds: ['tax-saving-accounts', 'productive-isa'],
    keywords: ['총급여 8,000만', '8,000만 원', '5,500만 초과', '13.2%', '118만 8,000원', '절세계좌 조합', '연금저축', '중개형 ISA'],
  },
  'dependent-1m-parents-senior-cliff': {
    relatedHubIds: ['dependent-1m-check', 'us-stock-tax'],
    keywords: ['부모님', '경로우대', '만 70세', '직계존속', '노부모', '250만 원 소득공제', '부모 부양가족', '연말정산'],
  },
  'dividend-tax-25m-isa-split': {
    relatedHubIds: ['dividend-tax', 'tax-saving-accounts', 'productive-isa'],
    keywords: ['연 배당 2,500만', '2,500만', 'ISA 분산', '배당 분산', '금융소득종합과세', '보수외', '피부양자', '중개형 ISA'],
  },
};

export const SCENARIO_RECOMMENDATION_CARDS: readonly ScenarioRecommendationCard[] =
  listPublishedScenarios().map((scenario) => {
    const meta = SCENARIO_ROUTING_META[scenario.slug];
    return {
      slug: scenario.slug,
      href: scenario.canonicalPath,
      title: scenario.title,
      summary: scenario.summary,
      relatedHubIds: meta?.relatedHubIds ?? ['us-stock-tax'],
      keywords: meta?.keywords ?? [],
    };
  });

const SCENARIO_BY_SLUG = new Map<string, ScenarioRecommendationCard>(
  SCENARIO_RECOMMENDATION_CARDS.map((card) => [card.slug, card]),
);

const SCENARIO_ASCII_TOKEN_RE = /^[A-Za-z0-9+&.%-]+$/;

interface CompiledScenarioKeyword {
  lower: string;
  regex: RegExp | null;
}

function compileScenarioKeywords(keywords: readonly string[]): CompiledScenarioKeyword[] {
  return keywords.map((raw) => {
    const lower = raw.toLowerCase();
    const regex = SCENARIO_ASCII_TOKEN_RE.test(raw)
      ? new RegExp(`(?<![A-Za-z0-9])${lower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`)
      : null;
    return { lower, regex };
  });
}

const COMPILED_SCENARIO_KEYWORDS = new Map<string, CompiledScenarioKeyword[]>(
  SCENARIO_RECOMMENDATION_CARDS.map((card) => [card.slug, compileScenarioKeywords(card.keywords)]),
);

function containsScenarioKeyword(haystackLower: string, kw: CompiledScenarioKeyword): boolean {
  if (!haystackLower) return false;
  return kw.regex ? kw.regex.test(haystackLower) : haystackLower.includes(kw.lower);
}

export function selectRecommendedScenariosForBriefing(
  briefing: LinkableBriefingCandidate,
  limit = 2,
): ScenarioRecommendationCard[] {
  if (!briefing) return [];
  const safeLimit = Number.isFinite(limit)
    ? Math.max(1, Math.min(SCENARIO_RECOMMENDATION_CARDS.length, Math.floor(limit)))
    : 2;
  const titleLower = (typeof briefing.title === 'string' ? briefing.title : '').toLowerCase();
  const summaryLower = (typeof briefing.summary === 'string' ? briefing.summary : '').toLowerCase();
  const bodyStr = typeof briefing.bodyMarkdown === 'string' ? briefing.bodyMarkdown : '';
  const slugStr = typeof briefing.slug === 'string' ? briefing.slug : '';
  const bodyAndSlugLower = `${bodyStr} ${slugStr}`.toLowerCase();

  const scored = SCENARIO_RECOMMENDATION_CARDS.map((card, index) => {
    const compiled = COMPILED_SCENARIO_KEYWORDS.get(card.slug) ?? [];
    let score = 0;
    for (const kw of compiled) {
      if (containsScenarioKeyword(titleLower, kw)) {
        score += 6;
      } else if (containsScenarioKeyword(summaryLower, kw)) {
        score += 3;
      } else if (containsScenarioKeyword(bodyAndSlugLower, kw)) {
        score += 1;
      }
    }
    return { card, index, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => (a.score !== b.score ? b.score - a.score : a.index - b.index));

  return scored.slice(0, safeLimit).map((entry) => entry.card);
}

interface CompanionSpec {
  companionIds: readonly CalculatorHubId[];
  scenarioSlugs: readonly string[];
}

const TOOL_COMPANION_SPECS: Readonly<Record<CalculatorHubId, CompanionSpec>> = {
  'us-stock-tax': {
    companionIds: ['dependent-1m-check', 'us-etf-real-cost', 'dividend-tax'],
    scenarioSlugs: [
      'us-stock-tax-gain-5m',
      'us-stock-tax-gain-10m',
      'us-stock-tax-may-filing-20m',
      'us-stock-tax-loss-harvesting-rebuy',
      'us-stock-tax-gain-30m',
      'us-stock-tax-spouse-gift-30m',
      'us-stock-tax-fifo-vs-moving-average',
      'dependent-1m-child-180m-trap',
      'dependent-1m-parents-senior-cliff',
    ],
  },
  'tax-saving-accounts': {
    companionIds: ['us-etf-real-cost', 'productive-isa', 'dividend-tax'],
    scenarioSlugs: [
      'tax-saving-pension-600-irp-300-refund',
      'tax-saving-isa-maturity-300m-transfer',
      'tax-saving-salary-80m-combo',
      'us-etf-sp500-real-cost-5-providers',
      'us-etf-nasdaq100-real-cost-compare',
      'us-etf-dividend-dow-isa-vs-pension',
      'productive-isa-youth-dual-account',
    ],
  },
  'dividend-tax': {
    companionIds: ['us-etf-real-cost', 'productive-isa', 'dependent-1m-check'],
    scenarioSlugs: [
      'dividend-tax-10m-nhis-dependent-cliff',
      'dividend-tax-22m-employee-comprehensive',
      'dividend-tax-25m-isa-split',
      'us-etf-dividend-dow-isa-vs-pension',
      'productive-isa-us-etf-investor-split',
    ],
  },
  'us-etf-real-cost': {
    companionIds: ['tax-saving-accounts', 'productive-isa', 'dividend-tax'],
    scenarioSlugs: [
      'us-etf-sp500-real-cost-5-providers',
      'us-etf-nasdaq100-real-cost-compare',
      'us-etf-dividend-dow-isa-vs-pension',
      'productive-isa-us-etf-investor-split',
    ],
  },
  'productive-isa': {
    companionIds: ['tax-saving-accounts', 'us-etf-real-cost', 'dividend-tax'],
    scenarioSlugs: [
      'productive-isa-youth-dual-account',
      'productive-isa-us-etf-investor-split',
      'tax-saving-isa-maturity-300m-transfer',
      'dividend-tax-25m-isa-split',
      'us-etf-dividend-dow-isa-vs-pension',
    ],
  },
  'dependent-1m-check': {
    companionIds: ['us-stock-tax', 'dividend-tax', 'tax-saving-accounts'],
    scenarioSlugs: [
      'dependent-1m-child-180m-trap',
      'dependent-1m-parents-senior-cliff',
      'us-stock-tax-gain-5m',
      'us-stock-tax-gain-30m',
      'dividend-tax-10m-nhis-dependent-cliff',
    ],
  },
};

export function getToolCompanionDiscovery(toolId: CalculatorHubId): ToolCompanionDiscovery {
  const spec = TOOL_COMPANION_SPECS[toolId] ?? TOOL_COMPANION_SPECS['us-stock-tax'];
  const companionTools: CompanionToolLink[] = spec.companionIds.map((id) => {
    const hub = getInteractiveHubCard(id);
    return {
      id,
      href: hub.href,
      title: hub.title,
      summary: hub.subtitle,
      cta: hub.cta,
    };
  });
  const scenarios: ScenarioRecommendationCard[] = [];
  for (const slug of spec.scenarioSlugs) {
    const found = SCENARIO_BY_SLUG.get(slug);
    if (found) scenarios.push(found);
  }
  return {
    toolId,
    scenariosHubHref: '/tools/scenarios',
    companionTools,
    scenarios,
  };
}

