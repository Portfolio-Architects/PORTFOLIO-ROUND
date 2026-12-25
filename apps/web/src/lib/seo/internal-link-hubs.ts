import type { EditorialTrack, MarketScope, SectorCode } from '@second-order/shared';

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
      'IRP',
      '절세계좌',
      '연금 세액공제',
      '세액공제 한도',
      '풍차돌리기',
      '외국납부세액',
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
      '사적연금',
      '퇴직금',
      '퇴직소득세',
      '생산적금융',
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
      '건강보험료',
      '건보료',
      '피부양자',
      '보수외',
      '소득월액보험료',
      '고배당',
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
      '기타비용',
      '매매중개',
      '국내상장',
      '미국 ETF',
      'ETF 비용',
      'S&P500',
      '나스닥100',
      '배당다우존스',
      '배당성장 ETF',
      'SCHD',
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
      '중복 가입',
      '중복 보유',
      '2계좌',
      '전액 비과세',
      '기존 중개형',
      'BDC',
      '국내주식형',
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
      '자녀세액공제',
      '자녀 해외주식',
      '자녀 미국주식',
      '미성년 자녀',
      '100만 원',
      '100만원',
      '순매매차익',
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
