import { FORBIDDEN_AI_PHRASES } from '../../apps/web/src/lib/investor-life/quality-rules/constants.js';
import {
  hasAbstractTwistTransition,
  hasClicheOrReportJargon,
  hasCommaNewsletterFormula,
  hasDecorativePunctuation,
  hasPreviewOrTranslationSlop,
  hasRawMarkdownLeak,
  hasRedundantStatPadding,
  hasSoliloquyOrSummaryConnector,
  hasTitleReasonOrTriedTail,
} from '../../packages/pipeline/src/ai/editorial-style.js';
import {
  buildOutreachUtmUrl,
  resolveOutreachRotationSlot,
  type OutreachRotationSlot,
} from './outreach-pack-rotations.js';
import { WEEK6_THREADS_SPECS } from './outreach-pack-week06.js';
import type { WeeklyOutreachPack } from './types.js';

export type ThreadsCardSlug =
  | '01-us-stock-tax-250m'
  | '02-tax-saving-accounts-900m'
  | '03-dividend-tax-nhis-cliff'
  | '04-us-etf-real-cost-5'
  | '05-productive-isa-2027'
  | '06-dependent-1m-trap'
  | 'deadline-us-stock-tax'
  | 'deadline-pension-irp'
  | 'deadline-dependent-1m'
  | 'deadline-dividend-20m'
  | 'jan-yearend-dependent-1m'
  | 'jan-isa-pension-reset'
  | 'jan-us-stock-may-filing'
  | 'jan-us-etf-cost-switch'
  | 'q1-may-filing-20m'
  | 'q1-salary-80m-combo'
  | 'q1-parents-senior-100m'
  | 'q1-dividend-25m-isa';

export type ThreadsCalculatorHub =
  | '/tools/us-stock-tax'
  | '/tools/tax-saving-accounts'
  | '/tools/dividend-tax'
  | '/tools/us-etf-real-cost'
  | '/tools/productive-isa'
  | '/tools/dependent-1m-check';

export interface ThreadsCardAssets {
  readonly aspect4x3Path: string;
  readonly aspect4x5Path: string;
  readonly recommendedRatio: '4:5' | '4:3';
}

export interface ThreadsMainPost {
  readonly hookLine: string;
  readonly bodyText: string;
  readonly attachedCards: ThreadsCardAssets;
}

export interface ThreadsFirstReply {
  readonly ctaText: string;
  readonly utmUrl: string;
  readonly replyText: string;
}

export interface ThreadsPostPack {
  readonly id: string;
  readonly slug: ThreadsCardSlug;
  readonly hubPath: ThreadsCalculatorHub;
  readonly topicLabel: string;
  readonly asOfDate: string;
  readonly officialSource: string;
  readonly presetSummary: string;
  readonly post1Main: ThreadsMainPost;
  readonly post2Reply: ThreadsFirstReply;
}

export type WeeklyOutreachPackWithThreads = WeeklyOutreachPack & {
  readonly threadsPacks?: readonly ThreadsPostPack[];
};

export interface GeneratedWeeklyOutreachPack extends WeeklyOutreachPack {
  readonly threadsPacks: readonly ThreadsPostPack[];
}

export interface ThreadsTopicSpec {
  readonly slot: OutreachRotationSlot;
  readonly slug: ThreadsCardSlug;
  readonly hubPath: ThreadsCalculatorHub;
  readonly presetQuery: string;
  readonly topicLabel: string;
  readonly asOfDate: string;
  readonly officialSource: string;
  readonly presetSummary: string;
  readonly hookLine: string;
  readonly bodyLines: readonly string[];
  readonly ctaText: string;
}

export const THREADS_CARD_DIR = 'editorial/growth-reports/threads/cards';
export const THREADS_MAX_POST_CHARS = 500;

export const THREADS_CARD_HUB_MAP: Readonly<Record<ThreadsCardSlug, ThreadsCalculatorHub>> = {
  '01-us-stock-tax-250m': '/tools/us-stock-tax',
  '02-tax-saving-accounts-900m': '/tools/tax-saving-accounts',
  '03-dividend-tax-nhis-cliff': '/tools/dividend-tax',
  '04-us-etf-real-cost-5': '/tools/us-etf-real-cost',
  '05-productive-isa-2027': '/tools/productive-isa',
  '06-dependent-1m-trap': '/tools/dependent-1m-check',
  'deadline-us-stock-tax': '/tools/us-stock-tax',
  'deadline-pension-irp': '/tools/tax-saving-accounts',
  'deadline-dependent-1m': '/tools/dependent-1m-check',
  'deadline-dividend-20m': '/tools/dividend-tax',
  'jan-yearend-dependent-1m': '/tools/dependent-1m-check',
  'jan-isa-pension-reset': '/tools/tax-saving-accounts',
  'jan-us-stock-may-filing': '/tools/us-stock-tax',
  'jan-us-etf-cost-switch': '/tools/us-etf-real-cost',
  'q1-may-filing-20m': '/tools/us-stock-tax',
  'q1-salary-80m-combo': '/tools/tax-saving-accounts',
  'q1-parents-senior-100m': '/tools/dependent-1m-check',
  'q1-dividend-25m-isa': '/tools/dividend-tax',
};

export const EVERGREEN_THREADS_CARD_SLUGS: readonly ThreadsCardSlug[] = [
  '01-us-stock-tax-250m',
  '02-tax-saving-accounts-900m',
  '03-dividend-tax-nhis-cliff',
  '04-us-etf-real-cost-5',
  '05-productive-isa-2027',
  '06-dependent-1m-trap',
] as const;

export const DEADLINE_THREADS_CARD_SLUGS: readonly ThreadsCardSlug[] = [
  'deadline-us-stock-tax',
  'deadline-pension-irp',
  'deadline-dependent-1m',
  'deadline-dividend-20m',
] as const;

export const JAN_THREADS_CARD_SLUGS: readonly ThreadsCardSlug[] = [
  'jan-yearend-dependent-1m',
  'jan-isa-pension-reset',
  'jan-us-stock-may-filing',
  'jan-us-etf-cost-switch',
] as const;

export const Q1_THREADS_CARD_SLUGS: readonly ThreadsCardSlug[] = [
  'q1-may-filing-20m',
  'q1-salary-80m-combo',
  'q1-parents-senior-100m',
  'q1-dividend-25m-isa',
] as const;

export const ALL_THREADS_CARD_SLUGS: readonly ThreadsCardSlug[] = [
  ...EVERGREEN_THREADS_CARD_SLUGS,
  ...DEADLINE_THREADS_CARD_SLUGS,
  ...JAN_THREADS_CARD_SLUGS,
  ...Q1_THREADS_CARD_SLUGS,
] as const;

export const FORBIDDEN_THREADS_POST1_URL_RE =
  /(?:https?:\/\/|\bwww\.|[a-z0-9-]+\.(?:net|com|kr|org|io)\b)/i;

export const PERSONAL_SOCIAL_HANDLE_RE =
  /(?:(?:^|[\s([{"'])@[a-z0-9._]{2,30}\b|threads\.(?:net|com)\/@[a-z0-9._]+|instagram\.com\/[a-z0-9._]+)/i;

export const RAW_MARKDOWN_HANGUL_PARTICLE_RE = /(?:\)|%)\*\*[가-힣]/;

const THREADS_TOPIC_SPECS: readonly ThreadsTopicSpec[] = [
  {
    slot: 1,
    slug: '04-us-etf-real-cost-5',
    hubPath: '/tools/us-etf-real-cost',
    presetQuery: 'index=sp500&monthly=50&years=15',
    topicLabel: '국내상장 미국 S&P500 나스닥100 ETF 5사 실부담비용률 비교',
    asOfDate: '2026-12-26',
    officialSource: '금융투자협회 전자공시 환노출형 기준',
    presetSummary: 'S&P500 환노출, 월 50만 원, 15년 적립, 5사 실부담비용과 3계좌 세후 비교',
    hookLine: '표면 총보수 0.0047% 보고 고른 미국 S&P500 ETF, 실제 떼가는 비용은 18배 넘습니다.',
    bodyLines: [
      '표면 총보수 0.0047% 보고 고른 미국 S&P500 ETF, 실제 떼가는 비용은 18배 넘습니다.',
      '',
      '기타비용과 매매중개수수료율을 더한 실부담비용률로 보면 운용사별 격차가 바로 보입니다.',
      '',
      '- S&P500 환노출 ACE 0.085%, TIGER 0.095%, RISE 0.097%, KODEX 0.108%, SOL 0.141%',
      '- 나스닥100 환노출 ACE 0.127%, RISE 0.128%, TIGER 0.142%, KODEX 0.185%',
      '- 15년 적립에서는 0.03%p 보수 차이보다 직투와 ISA, 연금저축 계좌 선택이 세후 잔고를 더 크게 가릅니다.',
      '',
      '5사 표면 총보수와 실부담비용률 비교표는 카드에 담았습니다.',
      '기준 금융투자협회 전자공시 (2026-12-26)',
    ],
    ctaText:
      '월 적립금과 투자 기간을 넣으면 5사 누적 실부담비용과 직투·ISA·연금저축 세후 잔고가 함께 계산됩니다.',
  },
  {
    slot: 1,
    slug: '06-dependent-1m-trap',
    hubPath: '/tools/dependent-1m-check',
    presetQuery: 'rel=child&child_count=1&gain=180&loss=0&bracket=26.4',
    topicLabel: '배우자와 자녀 해외주식 150만 원 수익과 연말정산 부양가족 탈락',
    asOfDate: '2026-12-26',
    officialSource: '국세청 및 소득세법 제50·59조의2·59조의4',
    presetSummary: '자녀 1명, 해외주식 차익 180만 원, 손실 0원, 부모 한계세율 26.4% 구간',
    hookLine:
      '자녀 계좌 미국주식 180만 원 수익, 양도세는 0원인데 부모 연말정산에서 64만 6,000원 손해 봅니다.',
    bodyLines: [
      '자녀 계좌 미국주식 180만 원 수익, 양도세는 0원인데 부모 연말정산에서 64만 6,000원 손해 봅니다.',
      '',
      '부양가족 소득금액 100만 원 기준은 250만 원 기본공제를 빼기 전 순매매차익으로 판정하기 때문입니다.',
      '',
      '- 180만 원 실현 시 아끼는 양도세 17만 6,000원 (100만 초과분 80만 × 22%)',
      '- 부모 26.4% 세율 구간 탈락 손실 64만 6,000원 (기본공제 150만 + 자녀세액공제 25만)',
      '- 탈락해도 의료비 세액공제와 대학생 등록금(연 900만 한도 15%)은 예외로 유지',
      '',
      '부양가족 탈락 구간과 살아남는 공제표는 카드에 담았습니다.',
      '기준 국세청·소득세법 제50조 (2026-12-26)',
    ],
    ctaText:
      '부양가족 관계와 양도차익, 부모 세율 구간을 넣으면 공제 탈락 손실과 손익통산 필요 금액이 바로 계산됩니다.',
  },
  {
    slot: 2,
    slug: '01-us-stock-tax-250m',
    hubPath: '/tools/us-stock-tax',
    presetQuery: 'gain=1000&loss=500&tlh=1&split=1',
    topicLabel: '해외주식 양도세 250만 원 공제와 12월 30일 손익통산 마감',
    asOfDate: '2026-12-26',
    officialSource: '국세청 및 소득세법 제118조의2',
    presetSummary: '수익 1,000만 원, 평가손실 500만 원 손익통산과 연말·연초 분할 매도 조건',
    hookLine:
      '미국주식 1,000만 원 벌고 12월 31일에 손절하면 올해 양도세 110만 원 못 줄입니다.',
    bodyLines: [
      '미국주식 1,000만 원 벌고 12월 31일에 손절하면 올해 양도세 110만 원 못 줄입니다.',
      '',
      '과세 연도는 주문일이 아니라 대금이 계좌에 들어오는 1영업일 결제일 기준입니다. 12월 31일 한국 증시 휴장이 겹쳐 2026년 귀속 매도는 한국시간 12월 30일 오전까지 마쳐야 합니다.',
      '',
      '- 1,000만 원 수익만 확정하면 세금 165만 원',
      '- 평가손실 500만 원 종목을 마감 전 상계하면 세금 55만 원 (110만 원 절감)',
      '- 한국 세법에는 30일 재매수 제한이 없어 손절 직후 재매수 가능',
      '',
      '구간별 22% 세금과 손익통산 비교표는 카드에 담았습니다.',
      '기준 국세청·소득세법 제118조의2 (2026-12-26)',
    ],
    ctaText:
      '내 수익과 평가손실 금액을 넣으면 예상 양도세와 250만 원 한도 내 매도 주수가 바로 계산됩니다.',
  },
  {
    slot: 2,
    slug: '02-tax-saving-accounts-900m',
    hubPath: '/tools/tax-saving-accounts',
    presetQuery: 'preset=sp500&monthly=50&years=15&strategy=combo_optimal',
    topicLabel: '연금저축 600만 원과 IRP 300만 원 세액공제 순서와 ISA 비교',
    asOfDate: '2026-12-26',
    officialSource: '국세청 및 기획재정부 2026 세법개정',
    presetSummary: 'S&P500 적립, 월 50만 원, 15년, 연금과 ISA 절세 조합 조건',
    hookLine: '연말정산 900만 원 세액공제, IRP부터 채우면 나중에 인출과 비중이 묶입니다.',
    bodyLines: [
      '연말정산 900만 원 세액공제, IRP부터 채우면 나중에 인출과 비중이 묶입니다.',
      '',
      '주식형 ETF를 100% 담을 수 있고 부분 인출이 가능한 연금저축 600만 원을 먼저 채운 뒤, 나머지 300만 원을 IRP에 넣는 순서가 유리합니다.',
      '',
      '- 총급여 5,500만 원 이하 16.5% (900만 원 납입 시 최대 148만 5,000원 환급)',
      '- 총급여 5,500만 원 초과 13.2% (최대 118만 8,000원 환급)',
      '- 총급여 5,000만~5,500만 구간은 연금 16.5%지만 ISA는 서민형이 아닌 일반형 200만 원 적용',
      '',
      '세 계좌 한도와 환급 구간 비교표는 카드에 담았습니다.',
      '기준 국세청·기획재정부 2026 세법개정 (2026-12-26)',
    ],
    ctaText:
      '내 급여 구간과 월 적립금을 넣으면 미국 직투와 ISA, 연금저축 15년 세후 잔고를 한 번에 비교할 수 있습니다.',
  },
  {
    slot: 3,
    slug: '03-dividend-tax-nhis-cliff',
    hubPath: '/tools/dividend-tax',
    presetQuery: 'kr=600&us=1600&int=0&other=0&ins=dependent',
    topicLabel: '배당소득 2,000만 원 종합과세와 2026 건보료 피부양자 탈락선',
    asOfDate: '2026-12-26',
    officialSource: '국민건강보험공단 2026년 요율 및 소득세법 제62조',
    presetSummary: '국내 배당 600만 원, 미국 배당 1,600만 원, 타 소득 0원, 피부양자 조건',
    hookLine:
      '연 배당 2,200만 원 받으면 추가 소득세는 0원이어도 건보료가 연 179만 원 넘게 붙습니다.',
    bodyLines: [
      '연 배당 2,200만 원 받으면 추가 소득세는 0원이어도 건보료가 연 179만 원 넘게 붙습니다.',
      '',
      '2026년 건보료율 7.19%와 장기요양보험료를 합친 실효 부담률은 약 8.13%입니다. 이자와 배당이 연 1,000만 원을 1원만 넘겨도 전액이 건보료 소득에 합산됩니다.',
      '',
      '- 피부양자 일반 합산 소득 2,000만 원 초과 시 탈락 (지역가입 전환 시 재산보험료 추가)',
      '- 피부양자 재산과표 5.4억 초과~9억 이하는 연 1,000만 원만 넘겨도 즉시 탈락',
      '- 해외주식 양도차익과 중개형 ISA 수익은 건보료 소득 산정에서 제외',
      '',
      '자격별 탈락선과 1,000만 원 절벽 구간은 카드에 담았습니다.',
      '기준 국민건강보험공단·소득세법 제62조 (2026-12-26)',
    ],
    ctaText:
      '국내와 미국 배당 금액, 건보 자격을 넣으면 추가 종합소득세와 피부양자 유지 여부를 바로 확인할 수 있습니다.',
  },
  {
    slot: 3,
    slug: '05-productive-isa-2027',
    hubPath: '/tools/productive-isa',
    presetQuery: 'age=29&salary=5500&annual=2000&us_pct=60',
    topicLabel: '2027 생산적금융 ISA와 기존 중개형 ISA 중복 보유와 배분',
    asOfDate: '2026-12-26',
    officialSource: '조세특례제한법 개정안 2026-12-02 국회 통과',
    presetSummary: '만 29세, 총급여 5,500만 원, 연 2,000만 원 납입, 미국 ETF 비중 60%',
    hookLine:
      '2027년 생산적금융 ISA가 나와도 기존 중개형 ISA를 해지하면 미국 ETF 담을 자리가 사라집니다.',
    bodyLines: [
      '2027년 생산적금융 ISA가 나와도 기존 중개형 ISA를 해지하면 미국 ETF 담을 자리가 사라집니다.',
      '',
      '새 생산적금융 ISA는 기존 계좌와 2계좌 중복 보유가 가능하지만 국내 주식과 펀드 전용이라 미국 지수 ETF를 담을 수 없습니다.',
      '',
      '- 기존 중개형 ISA 연 2,000만 원, 일반형 200만·서민형 400만 비과세 후 9.9% 분리과세 (미국 ETF 가능)',
      '- 2027 생산적금융 ISA 연 2,000만 원, 이자·배당 전액 비과세 (국내 자산 전용)',
      '- 청년형(만 15~34세, 총급여 7,500만 원 이하) 납입액 10% 연 최대 200만 원 소득공제',
      '',
      '두 ISA 혜택과 투트랙 배분표는 카드에 담았습니다.',
      '기준 조세특례제한법 개정안 (2026-12-26)',
    ],
    ctaText:
      '나이와 연봉, 미국 ETF 목표 비중을 넣으면 두 ISA 계좌 최적 배분과 청년형 소득공제 환급액이 바로 나옵니다.',
  },
  {
    slot: 4,
    slug: 'deadline-us-stock-tax',
    hubPath: '/tools/us-stock-tax',
    presetQuery: 'gain=500&loss=250&tlh=1&split=0&gift=0',
    topicLabel: '12월 30일 오전 6시 미국주식 양도세 500만 수익 손익통산 마감',
    asOfDate: '2026-12-26',
    officialSource: '국세청 및 소득세법 제98·118조의2',
    presetSummary: '수익 500만 원, 손실 250만 원 손익통산 켜기, 분할매도·증여 끄기',
    hookLine: '미국주식 500만 원 벌었다면 12월 30일 오전 6시 전에 손실 250만 원만 챙겨도 세금이 0원입니다.',
    bodyLines: [
      '미국주식 500만 원 벌었다면 12월 30일 오전 6시 전에 손실 250만 원만 챙겨도 세금이 0원입니다.',
      '',
      '12월 31일 한국 증시 휴장이 겹쳐 2026년 귀속 매도는 한국시간 12월 30일 오전 6시 미국 정규장 안에서 끝내는 편이 안전합니다.',
      '',
      '- 수익 500만 원 단독 매도 시 양도세 55만 원 (초과 250만 × 22%)',
      '- 손실 250만 원 동시 상계 시 순이익 250만 원으로 세금 0원 (55만 원 절세)',
      '- 애프터마켓과 소수점은 증권사별 마감 기준이 달라 각 증권사 공지 확인 필수',
      '',
      '시점별 귀속 기준과 500만 수익 절세표는 카드에 담았습니다.',
      '기준 국세청·소득세법 제98·118조의2 (2026-12-26)',
    ],
    ctaText: '내 수익과 평가손실을 넣으면 55만 원 절세 여부와 250만 원 한도 매도 주수가 바로 계산됩니다.',
  },
  {
    slot: 4,
    slug: 'deadline-pension-irp',
    hubPath: '/tools/tax-saving-accounts',
    presetQuery: 'preset=sp500&bracket=under_50m&monthly=80&years=15&strategy=pension_only',
    topicLabel: '12월 31일 연금저축 600만과 IRP 300만 세액공제 막차 비교',
    asOfDate: '2026-12-26',
    officialSource: '국세청 및 소득세법 제59조의3',
    presetSummary: 'S&P500, 총급여 5,000만 이하 16.5%, 월 80만 원, 15년, 연금계좌 단독',
    hookLine: '12월 31일 연금저축과 IRP 900만 원 막차, 급여 구간에 따라 환급액이 29만 7,000원 갈립니다.',
    bodyLines: [
      '12월 31일 연금저축과 IRP 900만 원 막차, 급여 구간에 따라 환급액이 29만 7,000원 갈립니다.',
      '',
      '주식형 100% 운용이 되는 연금저축 600만 원을 먼저 채운 뒤 나머지 300만 원을 IRP에 넣어야 인출과 비중 제약이 적습니다.',
      '',
      '- 총급여 5,500만 이하 16.5% 적용 시 900만 납입 최대 148만 5,000원 환급',
      '- 총급여 5,500만 초과 13.2% 적용 시 900만 납입 최대 118만 8,000원 환급',
      '- 12월 31일은 금융사별 입금 마감 시각이 달라 전날까지 입금 완료 권장',
      '',
      '납입 조합별 한도와 급여 구간 환급표는 카드에 담았습니다.',
      '기준 국세청·소득세법 제59조의3 (2026-12-26)',
    ],
    ctaText: '내 급여 구간과 월 적립금을 넣으면 세액공제 환급과 15년 장기 세후 잔고를 바로 비교할 수 있습니다.',
  },
  {
    slot: 4,
    slug: 'deadline-dependent-1m',
    hubPath: '/tools/dependent-1m-check',
    presetQuery: 'rel=spouse&gain=150&loss=0&bracket=26.4',
    topicLabel: '연말정산 부양가족 100만 원과 미국주식 인적공제 150만 실수 방지',
    asOfDate: '2026-12-26',
    officialSource: '국세청 및 소득세법 제50·59조의2·59조의4',
    presetSummary: '배우자, 미국주식 차익 150만 원, 손실 0원, 근로자 한계세율 26.4%',
    hookLine: '배우자 미국주식 수익 150만 원, 양도세는 0원인데 연말정산 인적공제 150만 원이 빠집니다.',
    bodyLines: [
      '배우자 미국주식 수익 150만 원, 양도세는 0원인데 연말정산 인적공제 150만 원이 빠집니다.',
      '',
      '부양가족 소득금액 100만 원 기준은 250만 원 공제를 빼기 전 순매매차익으로 판정하기 때문입니다.',
      '',
      '- 150만 원 실현 시 아끼는 양도세 11만 원 vs 세율 26.4% 기본공제 손실 39만 6,000원',
      '- 자녀 1명 사례는 자녀세액공제 25만 원까지 빠져 64만 6,000원 세부담 증가',
      '- 12월 30일 오전 6시 전 평가손실 50만 원 이상 상계하면 인적공제 유지 가능',
      '',
      '부양가족 구간별 탈락 기준과 예외 공제표는 카드에 담았습니다.',
      '기준 국세청·소득세법 제50조 (2026-12-26)',
    ],
    ctaText: '가족 관계와 해외주식 차익, 세율 구간을 넣으면 인적공제 손실과 필요한 손실상계액이 바로 나옵니다.',
  },
  {
    slot: 4,
    slug: 'deadline-dividend-20m',
    hubPath: '/tools/dividend-tax',
    presetQuery: 'kr=800&us=1000&int=400&other=5400&ins=employee',
    topicLabel: '연말 배당과 이자 2,000만 원 종합과세 건보료와 ISA 점검',
    asOfDate: '2026-12-26',
    officialSource: '국민건강보험공단 2026년 요율 및 소득세법 제14·62조',
    presetSummary: '직장가입자, 국내 배당 800만, 미국 배당 1,000만, 이자 400만, 타 소득 5,400만',
    hookLine: '12월 미국 배당과 예적금 만기 이자까지 합쳐 2,000만 원 넘으면 직장인도 건보료가 더 붙습니다.',
    bodyLines: [
      '12월 미국 배당과 예적금 만기 이자까지 합쳐 2,000만 원 넘으면 직장인도 건보료가 더 붙습니다.',
      '',
      '국내 12월 결산배당(12월 29일 배당락)은 내년 지급이라 내년 귀속이지만, 12월 실제 입금되는 미국 배당과 만기 이자는 올해 2,000만 원에 바로 합산됩니다.',
      '',
      '- 직장인 2,200만 원 수령 시 초과 200만 원에 종합과세와 보수외 건보료(실효 약 8.13%) 추가',
      '- 지역가입자와 피부양자는 1,000만 원 초과 시 금융소득 전액 건보료 합산',
      '- 중개형 ISA 국내 배당과 이자는 2,000만 원 합산과 건보료 모두 제외',
      '',
      '연말 배당락 구분과 ISA 분리과세 비교표는 카드에 담았습니다.',
      '기준 국민건강보험공단·소득세법 제14·62조 (2026-12-26)',
    ],
    ctaText: '국내와 미국 배당, 만기 이자, 건보 자격을 넣으면 추가 종합소득세와 건보료가 바로 계산됩니다.',
  },
  {
    slot: 5,
    slug: 'jan-yearend-dependent-1m',
    hubPath: '/tools/dependent-1m-check',
    presetQuery: 'rel=child&child_count=1&gain=180&loss=0&bracket=26.4&tuition=600',
    topicLabel: '1월 15일 연말정산 간소화 부양가족 해외주식 100만 원과 수정신고 점검',
    asOfDate: '2026-12-26',
    officialSource: '국세청 연말정산 안내 및 소득세법 제50·59조의2·59조의4',
    presetSummary: '자녀 1명, 해외주식 차익 180만 원, 손실 0원, 부모 세율 26.4%, 대학 등록금 600만 원',
    hookLine: '1월 15일 연말정산 간소화에 해외주식 차익이 안 떠서 100만 원 넘은 가족을 그대로 올리는 실수가 잦습니다.',
    bodyLines: [
      '1월 15일 연말정산 간소화에 해외주식 차익이 안 떠서 100만 원 넘은 가족을 그대로 올리는 실수가 잦습니다.',
      '',
      '부양가족 100만 원 기준은 250만 원 양도세 공제를 빼기 전 순매매차익이라 제출 전 가족 증권사 연간 손익을 먼저 확인해야 합니다.',
      '',
      '- 자녀 1명 순차익 180만 원 오기입 시 부모 26.4% 구간 최소 64만 6,000원 추징',
      '- 이미 제출했다면 5월 종합소득세 확정신고 기간에 정정해야 가산세 방지',
      '- 탈락해도 의료비와 대학생 등록금(연 900만 한도 15%)은 예외 유지',
      '',
      '간소화 미표시 항목과 1월 대응표는 카드에 담았습니다.',
      '기준 국세청·소득세법 제50조 (2026-12-26)',
    ],
    ctaText: '가족 관계와 해외주식 차익, 부모 세율 구간을 넣으면 탈락 손실과 예외 공제 금액이 바로 계산됩니다.',
  },
  {
    slot: 5,
    slug: 'jan-isa-pension-reset',
    hubPath: '/tools/tax-saving-accounts',
    presetQuery: 'preset=sp500&bracket=band_50m_55m&monthly=100&years=15&strategy=combo_optimal&withdraw=pension_55',
    topicLabel: '2027 새해 ISA 2,000만과 연금저축 600만 IRP 300만 한도 리셋 순서',
    asOfDate: '2026-12-26',
    officialSource: '국세청 및 소득세법 제59조의3·조세특례제한법',
    presetSummary: 'S&P500, 총급여 5,000만~5,500만, 월 100만 원, 15년, 연금과 ISA 최적 조합',
    hookLine: '2027년 1월 절세계좌 한도가 리셋되면 연금저축 600만 원, IRP 300만 원, 중개형 ISA 순서로 채우는 편이 유리합니다.',
    bodyLines: [
      '2027년 1월 절세계좌 한도가 리셋되면 연금저축 600만 원, IRP 300만 원, 중개형 ISA 순서로 채우는 편이 유리합니다.',
      '',
      '연금저축은 주식형 ETF 100%와 부분 인출이 되고, IRP는 안전자산 30%와 전액 해지 제약이 있어 순서가 중요합니다.',
      '',
      '- 연금 600 + IRP 300 납입 시 총급여 5,500만 이하 148만 5,000원, 초과 118만 8,000원 환급',
      '- 중개형 ISA 연 2,000만(서민 400만·일반 200만 비과세), 3년 만기 3,000만 전환 시 300만 추가 공제',
      '- 55세 전 연금 중도해지 시 16.5% 추징되니 3~5년 목돈은 ISA로 분리',
      '',
      '2027년 한도와 우선순위 비교표는 카드에 담았습니다.',
      '기준 국세청·소득세법 제59조의3 (2026-12-26)',
    ],
    ctaText: '내 총급여 구간과 월 적립금을 넣으면 연금저축·IRP·ISA 15년 세후 잔고와 환급액이 바로 비교됩니다.',
  },
  {
    slot: 5,
    slug: 'jan-us-stock-may-filing',
    hubPath: '/tools/us-stock-tax',
    presetQuery: 'gain=1000&loss=0&tlh=0&split=0&gift=0',
    topicLabel: '2026 미국주식 양도세 5월 확정신고 구간별 세액과 증권사 대행 일정',
    asOfDate: '2026-12-26',
    officialSource: '국세청 및 소득세법 제103·110·118조의2',
    presetSummary: '2026년 확정 순차익 1,000만 원, 손실 0원, 5월 확정신고 예상 양도세 165만 원',
    hookLine: '2026년 미국주식 수익 1,000만 원 확정했다면 5월 양도세 165만 원을 1월에 미리 빼둬야 합니다.',
    bodyLines: [
      '2026년 미국주식 수익 1,000만 원 확정했다면 5월 양도세 165만 원을 1월에 미리 빼둬야 합니다.',
      '',
      '연간 순차익에서 250만 원 기본공제를 뺀 금액에 22%(국세 20% + 지방세 2%)가 붙으며 5월 31일까지 신고 납부해야 합니다.',
      '',
      '- 순차익 500만 원 55만 원, 1,000만 원 165만 원, 3,000만 원 605만 원',
      '- 증권사 무료 대행은 보통 3~4월 접수, 2곳 이상 거래 시 타사 합산 확인 필수',
      '- 5월 기한 경과 시 20% 일반 무신고 가산세(165만 기준 33만 원) 추가',
      '',
      '구간별 5월 세액과 대행 일정표는 카드에 담았습니다.',
      '기준 국세청·소득세법 제118조의2 (2026-12-26)',
    ],
    ctaText: '2026년 확정 수익을 넣으면 5월 납부할 예상 양도세와 2027년 절세 전략이 바로 계산됩니다.',
  },
  {
    slot: 5,
    slug: 'jan-us-etf-cost-switch',
    hubPath: '/tools/us-etf-real-cost',
    presetQuery: 'index=sp500&monthly=50&years=15&bracket=over_55m&provider=ace',
    topicLabel: '2027 새해 미국 S&P500 나스닥100 ETF 5사 실부담비용률과 절세계좌 배치',
    asOfDate: '2026-12-26',
    officialSource: '금융투자협회 전자공시 환노출형 기준',
    presetSummary: 'S&P500 환노출, 월 50만 원, 15년, 총급여 5,500만 초과, ACE 기준 5사 비교',
    hookLine: '새해에 미국 S&P500 ETF 수수료 0.01%p 아끼려고 일반계좌 보유분을 갈아타면 15.4% 세금으로 손해 봅니다.',
    bodyLines: [
      '새해에 미국 S&P500 ETF 수수료 0.01%p 아끼려고 일반계좌 보유분을 갈아타면 15.4% 세금으로 손해 봅니다.',
      '',
      '표면 총보수보다 기타비용과 매매수수료를 더한 실부담비용률과 2027년 절세계좌 신규 배치가 15년 세후 잔고를 가릅니다.',
      '',
      '- S&P500 환노출 ACE 0.085%, TIGER 0.095%, RISE 0.097%, KODEX 0.108%, SOL 0.141%',
      '- 나스닥100 환노출 ACE 0.127%, RISE 0.128%, TIGER 0.142%, SOL 0.184%, KODEX 0.185%',
      '- 기존 물량은 유지하고 2027년 신규 납입분부터 연금저축·ISA에 저비용 상품 배치',
      '',
      '5사 실부담비용률과 새해 계좌 배치표는 카드에 담았습니다.',
      '기준 금융투자협회 전자공시 (2026-12-26)',
    ],
    ctaText: '지수와 월 적립금, 급여 구간을 넣으면 5사 누적 비용 격차와 연금·ISA·직투 세후 잔고가 바로 나옵니다.',
  },
  ...WEEK6_THREADS_SPECS,
];

export function buildThreadsCardPaths(slug: ThreadsCardSlug): ThreadsCardAssets {
  return {
    aspect4x3Path: `${THREADS_CARD_DIR}/${slug}-4x3.png`,
    aspect4x5Path: `${THREADS_CARD_DIR}/${slug}-4x5.png`,
    recommendedRatio: '4:5',
  };
}

export function buildThreadsPacksForWeek(
  baseUrl: string,
  weekCode: string,
  weekNumber: number,
): readonly ThreadsPostPack[] {
  const slot = resolveOutreachRotationSlot(weekNumber);
  return THREADS_TOPIC_SPECS.filter((s) => s.slot === slot).map((spec, idx) => {
    const utmUrl = buildOutreachUtmUrl(baseUrl, spec.hubPath, spec.presetQuery, 'threads', weekCode, spec.slug);
    return {
      id: `threads-${String(idx + 1).padStart(2, '0')}-${spec.slug}`,
      slug: spec.slug,
      hubPath: spec.hubPath,
      topicLabel: spec.topicLabel,
      asOfDate: spec.asOfDate,
      officialSource: spec.officialSource,
      presetSummary: spec.presetSummary,
      post1Main: {
        hookLine: spec.hookLine,
        bodyText: spec.bodyLines.join('\n'),
        attachedCards: buildThreadsCardPaths(spec.slug),
      },
      post2Reply: {
        ctaText: spec.ctaText,
        utmUrl,
        replyText: `${spec.ctaText}\n${utmUrl}`,
      },
    };
  });
}

function scanThreadsCopyStyle(field: string, text: string, errors: string[]): void {
  for (const phrase of FORBIDDEN_AI_PHRASES) {
    if (text.includes(phrase)) errors.push(`[${field}] 금지된 AI 표현 포함: "${phrase}"`);
  }
  if (hasClicheOrReportJargon(text)) errors.push(`[${field}] 보고서 상투어 또는 칼럼 클리셰 감지`);
  if (hasPreviewOrTranslationSlop(text)) errors.push(`[${field}] 목차 예고체 또는 영어 번역투 감지`);
  if (hasSoliloquyOrSummaryConnector(text)) errors.push(`[${field}] 마무리 독백 어미 또는 요약 접속사 감지`);
  if (hasAbstractTwistTransition(text)) errors.push(`[${field}] 추상 반전 전환문 감지`);
  if (hasCommaNewsletterFormula(text)) errors.push(`[${field}] 쉼표 뉴스레터 공식 감지`);
  if (hasRedundantStatPadding(text)) errors.push(`[${field}] 도입 쿠션 또는 겹말 감지`);
  if (hasRawMarkdownLeak(text)) errors.push(`[${field}] 쓰레드 원문에 원시 마크다운 기호(** / == / ~~) 노출`);
  if (RAW_MARKDOWN_HANGUL_PARTICLE_RE.test(text)) errors.push(`[${field}] 조사 인접 원시 마크다운 강조 기호 감지`);
  if (PERSONAL_SOCIAL_HANDLE_RE.test(text)) {
    errors.push(`[${field}] 개인 SNS 계정 핸들 노출 금지 (브랜드는 roundfolio.net만 사용)`);
  }
}

export function validateThreadsPacks(
  threadsPacks: readonly ThreadsPostPack[] | undefined,
  weekCode: string,
  prodUrl: string,
  errors: string[],
): void {
  const items: readonly ThreadsPostPack[] = Array.isArray(threadsPacks) ? threadsPacks : [];
  if (items.length < 2) {
    errors.push('채널 3 쓰레드 2부작 실행팩은 주당 최소 2세트가 필요합니다.');
    return;
  }
  let expectedHost: string;
  try {
    expectedHost = new URL(prodUrl).hostname.toLowerCase();
  } catch {
    expectedHost = 'roundfolio.net';
  }

  const seenSlugs = new Set<string>();
  for (const item of items) {
    const tag = `threads:${item.slug}`;
    if (seenSlugs.has(item.slug)) errors.push(`[${tag}] 같은 주차 내 쓰레드 카드 슬러그 중복`);
    seenSlugs.add(item.slug);

    const expectedHub = Object.prototype.hasOwnProperty.call(THREADS_CARD_HUB_MAP, item.slug)
      ? THREADS_CARD_HUB_MAP[item.slug]
      : undefined;
    if (!expectedHub) errors.push(`[${tag}] 등록되지 않은 쓰레드 카드 슬러그: ${item.slug}`);
    else if (item.hubPath !== expectedHub) errors.push(`[${tag}] 허브 경로 불일치: expected ${expectedHub}, got ${item.hubPath}`);

    if (hasDecorativePunctuation(item.topicLabel)) errors.push(`[${tag}] 주제 라벨 장식 기호 감지: ${item.topicLabel}`);
    if (hasTitleReasonOrTriedTail(item.topicLabel)) errors.push(`[${tag}] 주제 라벨 금지 어미 감지: ${item.topicLabel}`);
    if (hasDecorativePunctuation(item.post1Main.hookLine)) {
      errors.push(`[${tag}] 본글 첫 문장 장식 기호 감지: ${item.post1Main.hookLine}`);
    }

    const expected4x3 = `${THREADS_CARD_DIR}/${item.slug}-4x3.png`;
    const expected4x5 = `${THREADS_CARD_DIR}/${item.slug}-4x5.png`;
    if (item.post1Main.attachedCards.aspect4x3Path !== expected4x3) errors.push(`[${tag}] 4:3 카드 경로 불일치: expected ${expected4x3}`);
    if (item.post1Main.attachedCards.aspect4x5Path !== expected4x5) errors.push(`[${tag}] 4:5 카드 경로 불일치: expected ${expected4x5}`);

    if (FORBIDDEN_THREADS_POST1_URL_RE.test(item.post1Main.hookLine)) errors.push(`[${tag}] 본글(1/2) 첫 문장에 금지된 URL 또는 도메인 노출`);
    if (FORBIDDEN_THREADS_POST1_URL_RE.test(item.post1Main.bodyText)) errors.push(`[${tag}] 본글(1/2) 본문에 금지된 URL 또는 도메인 노출`);
    if (item.post1Main.bodyText.length > THREADS_MAX_POST_CHARS) {
      errors.push(`[${tag}] 본글(1/2) 글자 수 초과 (${item.post1Main.bodyText.length}/${THREADS_MAX_POST_CHARS}자)`);
    }

    if (FORBIDDEN_THREADS_POST1_URL_RE.test(item.post2Reply.ctaText)) errors.push(`[${tag}] 첫 답글 CTA 문구에 URL이 중복 포함되었습니다.`);
    if (!item.post2Reply.replyText.includes(item.post2Reply.utmUrl)) errors.push(`[${tag}] 첫 답글(2/2) 본문에 UTM 프리셋 링크 누락`);
    if (item.post2Reply.replyText.length > THREADS_MAX_POST_CHARS) {
      errors.push(`[${tag}] 첫 답글(2/2) 글자 수 초과 (${item.post2Reply.replyText.length}/${THREADS_MAX_POST_CHARS}자)`);
    }

    try {
      const parsed = new URL(item.post2Reply.utmUrl);
      if (parsed.protocol !== 'https:') errors.push(`[${tag}] 첫 답글 링크는 https 프로토콜이어야 합니다.`);
      if (parsed.hostname.toLowerCase() !== expectedHost) errors.push(`[${tag}] 첫 답글 링크 도메인 불일치: ${parsed.hostname}`);
      if (!parsed.pathname.startsWith('/tools/') || parsed.pathname !== item.hubPath) {
        errors.push(`[${tag}] 첫 답글 링크 계산기 경로 불일치: ${parsed.pathname}`);
      }
      if (parsed.searchParams.get('utm_source') !== 'threads') errors.push(`[${tag}] 첫 답글 링크 utm_source=threads 누락`);
      if (parsed.searchParams.get('utm_medium') !== 'social') errors.push(`[${tag}] 첫 답글 링크 utm_medium=social 누락`);
      const expectedCampaign = `${weekCode}_${item.slug}`;
      if (parsed.searchParams.get('utm_campaign') !== expectedCampaign) {
        errors.push(`[${tag}] 첫 답글 링크 utm_campaign 불일치: expected ${expectedCampaign}`);
      }
      if (![...parsed.searchParams.keys()].some((k) => !k.startsWith('utm_'))) {
        errors.push(`[${tag}] 첫 답글 링크에 계산기 프리셋 쿼리 파라미터 누락`);
      }
    } catch {
      errors.push(`[${tag}] 첫 답글 링크 URL 파싱 실패: ${item.post2Reply.utmUrl}`);
    }

    scanThreadsCopyStyle(`${tag}:topic`, item.topicLabel, errors);
    scanThreadsCopyStyle(`${tag}:post1:hook`, item.post1Main.hookLine, errors);
    scanThreadsCopyStyle(`${tag}:post1:body`, item.post1Main.bodyText, errors);
    scanThreadsCopyStyle(`${tag}:post2:cta`, item.post2Reply.ctaText, errors);
    if (PERSONAL_SOCIAL_HANDLE_RE.test(item.post2Reply.replyText)) errors.push(`[${tag}:post2:reply] 개인 SNS 계정 핸들 노출 금지`);
    if (hasRawMarkdownLeak(item.post2Reply.replyText)) errors.push(`[${tag}:post2:reply] 첫 답글에 원시 마크다운 기호 노출`);
  }
}

export function formatThreadsPacksMarkdown(threadsPacks: readonly ThreadsPostPack[]): string[] {
  const lines: string[] = [
    '## 4. 채널 3. 쓰레드 2부작 실행팩',
    '',
    '쓰레드 도달 저하를 피하기 위해 본글(1/2)에는 링크와 도메인을 0건으로 두고 정보 카드만 첨부하며, 게시 직후 첫 답글(2/2)에 1~2줄 안내와 utm_medium=social 프리셋 링크(GA4 Organic Social 자동 분류, Unassigned 방지)를 분리해 올린다.',
    '',
  ];
  for (const [idx, item] of threadsPacks.entries()) {
    lines.push(
      `### 세트 ${idx + 1}. ${item.topicLabel}`,
      '',
      `- **연결 허브:** \`${item.hubPath}\` (기준일 ${item.asOfDate}, ${item.officialSource})`,
      `- **카드 슬러그:** \`${item.slug}\``,
      `- **첨부 카드 4:5 (모바일 권장):** \`${item.post1Main.attachedCards.aspect4x5Path}\``,
      `- **첨부 카드 4:3 (가로형):** \`${item.post1Main.attachedCards.aspect4x3Path}\``,
      `- **조건 프리셋:** ${item.presetSummary}`,
      `- **추적 링크:** ${item.post2Reply.utmUrl}`,
      '',
      '#### 본글 (1/2) 링크 0건',
      '',
      '```text',
      item.post1Main.bodyText,
      '```',
      '',
      '#### 첫 답글 (2/2) UTM 프리셋 링크',
      '',
      '```text',
      item.post2Reply.replyText,
      '```',
      '',
    );
  }
  return lines;
}
