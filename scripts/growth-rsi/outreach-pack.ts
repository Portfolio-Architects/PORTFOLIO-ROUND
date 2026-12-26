import fs from 'node:fs';
import path from 'node:path';
import { FORBIDDEN_AI_PHRASES } from '../../apps/web/src/lib/investor-life/quality-rules/constants.js';
import {
  hasClicheOrReportJargon,
  hasDecorativePunctuation,
  hasPreviewOrTranslationSlop,
  hasSoliloquyOrSummaryConnector,
} from '../../packages/pipeline/src/ai/editorial-style.js';
import { NORTH_STAR_DEADLINE_DATE, NORTH_STAR_TARGET_DAU } from './dau-objective.js';
import {
  buildOutreachUtmUrl,
  buildWeek2BridgeBlogDrafts,
  buildWeek2StockCafePacks,
  buildWeek3BridgeBlogDrafts,
  buildWeek3StockCafePacks,
  buildWeek4BridgeBlogDrafts,
  buildWeek4StockCafePacks,
  buildWeek5BridgeBlogDrafts,
  buildWeek5StockCafePacks,
  buildWeek6BridgeBlogDrafts,
  buildWeek6StockCafePacks,
  resolveOutreachRotationSlot,
} from './outreach-pack-rotations.js';
import {
  ALL_THREADS_CARD_SLUGS,
  buildThreadsPacksForWeek,
  DEADLINE_THREADS_CARD_SLUGS,
  EVERGREEN_THREADS_CARD_SLUGS,
  formatThreadsPacksMarkdown,
  JAN_THREADS_CARD_SLUGS,
  PERSONAL_SOCIAL_HANDLE_RE,
  Q1_THREADS_CARD_SLUGS,
  RAW_MARKDOWN_HANGUL_PARTICLE_RE,
  THREADS_CARD_HUB_MAP,
  validateThreadsPacks,
  type GeneratedWeeklyOutreachPack,
  type ThreadsCardSlug,
  type ThreadsPostPack,
  type WeeklyOutreachPackWithThreads,
} from './outreach-pack-threads.js';
import { normalizeProdBaseUrl } from './prod-growth-probe.js';
import type {
  BridgeBlogDraft,
  OutreachComplianceItem,
  OutreachPackValidationResult,
  StockCafeTopicPack,
} from './types.js';

export {
  ALL_THREADS_CARD_SLUGS,
  DEADLINE_THREADS_CARD_SLUGS,
  EVERGREEN_THREADS_CARD_SLUGS,
  JAN_THREADS_CARD_SLUGS,
  Q1_THREADS_CARD_SLUGS,
  THREADS_CARD_HUB_MAP,
};
export type { GeneratedWeeklyOutreachPack, ThreadsCardSlug, ThreadsPostPack, WeeklyOutreachPackWithThreads };

const FORBIDDEN_TRACK_B_URL_RE = /(?:https?:\/\/|roundfolio\.net|\bwww\.)/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const REQUIRED_COMPLIANCE_IDS = [
  'off_duty_hours_only',
  'no_civil_servant_identity',
  'exclude_workplace_tag_channels',
] as const;

function buildComplianceChecklist(asOfDate: string): readonly OutreachComplianceItem[] {
  return [
    {
      id: 'off_duty_hours_only',
      label: '근무 외 시간 실행 확인',
      detail: '초안 수정, 블로그 게시, 주식 카페 답변, 쓰레드 게시는 모두 출근 전·점심시간·퇴근 후 또는 주말에만 진행한다.',
      required: true,
    },
    {
      id: 'no_civil_servant_identity',
      label: '현직 공무원 신분과 직무 정보 미노출',
      detail: '본문·프로필·댓글 어디에도 공무원 신분, 소속 기관, 내부 업무 사례, 허위 금융 전문가 직함을 적지 않는다.',
      required: true,
    },
    {
      id: 'legacy_blog_profile_audit',
      label: '기존 운영 블로그 과거 글과 프로필 1회 사전 점검',
      detail: '기존 네이버 블로그·티스토리의 프로필 소개, 닉네임, 과거 게시물에 직무·기관 흔적이 남아 있지 않은지 1회 확인한다.',
      required: true,
    },
    {
      id: 'exclude_workplace_tag_channels',
      label: '블라인드 등 직장 태그 채널 영구 제외',
      detail: '소속·직장이 자동 표기되는 블라인드, 직장 인증 커뮤니티, 기관 내부망에는 사이트 링크와 홍보 글을 일절 올리지 않는다.',
      required: true,
    },
    {
      id: 'official_source_and_as_of_check',
      label: '공식 출처와 세법 기준일 확인',
      detail: `국세청·소득세법·금융투자협회·기획재정부 1차 출처 기준일(${asOfDate})을 표기하고, 종목 추천이나 매매 권유로 오인될 문구를 뺀다.`,
      required: true,
    },
  ];
}

const EXCLUDED_CHANNELS: readonly string[] = [
  '블라인드 (Blind)',
  '직장·공무원 인증 게시판',
  '소속 기관 내부망 및 업무 메신저',
] as const;

function buildBridgeBlogDrafts(baseUrl: string, weekCode: string): readonly BridgeBlogDraft[] {
  const etfUtm = buildOutreachUtmUrl(baseUrl, '/tools/us-etf-real-cost', 'index=sp500&monthly=50&years=15', 'bridge_blog', weekCode, 'us_etf_real_cost');
  const isaUtm = buildOutreachUtmUrl(baseUrl, '/tools/productive-isa', 'age=29&salary=5500&annual=2000&us_pct=60', 'bridge_blog', weekCode, 'productive_isa');
  const depUtm = buildOutreachUtmUrl(baseUrl, '/tools/dependent-1m-check', 'rel=child&child_count=1&gain=180&loss=0&bracket=24', 'bridge_blog', weekCode, 'dependent_1m_check');

  return [
    {
      id: 'blog-01-us-etf-real-cost',
      slug: 'us-etf-real-cost',
      hubPath: '/tools/us-etf-real-cost',
      title: '국내상장 S&P500 나스닥100 ETF 총보수와 실부담비용률 차이',
      targetKeywords: ['국내상장 S&P500 ETF 실부담비용', '나스닥100 ETF 수수료 비교', '미국 ETF 총보수 실부담'],
      asOfDate: '2026-12-25',
      officialSource: '금융투자협회 전자공시 (https://dis.kofia.or.kr/)',
      utmUrl: etfUtm,
      ctaLabel: '내 조건으로 직접 계산해 보기',
      bodyMarkdown: [
        '국내상장 미국 지수 ETF를 고를 때 광고에 크게 나오는 표면 총보수만 보면 오차가 크다. 총보수가 0.0047%여도 기타비용과 매매중개수수료율을 합친 **실부담비용률**은 0.085%에서 0.185%까지 15배 이상 벌어진다.',
        '',
        '## 운용사별 실부담비용률 한눈 비교',
        '',
        '금융투자협회 전자공시 기준(2026-12-25 확인, 환노출형) 주요 5개 운용사 비용은 아래와 같다. (원문 복사 대신 본인 메모와 캡처 표를 곁들여 작성 권장)',
        '',
        '| 지수 | 운용사 | 표면 총보수 | 실부담비용률 | 비고 |',
        '|---|---|---:|---:|---|',
        '| S&P500 | ACE | 0.0047% | 0.085% | 5사 중 최저 실부담 |',
        '| S&P500 | TIGER | 0.0068% | 0.095% | 순자산 규모 상위 |',
        '| S&P500 | RISE | 0.0047% | 0.097% | 총보수 최저권 |',
        '| S&P500 | KODEX | 0.0062% | 0.108% | 대형 유동성 |',
        '| S&P500 | SOL | 0.0500% | 0.141% | 상대적 고비용 |',
        '| 나스닥100 | ACE | 0.0062% | 0.127% | 최저권 실부담 |',
        '| 나스닥100 | RISE | 0.0062% | 0.128% | ACE와 0.001%p 차 |',
        '| 나스닥100 | TIGER | 0.0068% | 0.142% | 대표 대형 상품 |',
        '| 나스닥100 | KODEX | 0.0062% | 0.185% | 총보수 대비 실부담 높음 |',
        '',
        '## 0.03%p 수수료보다 큰 변수인 계좌 선택',
        '',
        '같은 S&P500 ETF라도 운용사 간 0.02~0.05%p 비용 차이보다 미국 직투, 중개형 ISA, 연금저축 중 어느 계좌에 담느냐가 15년 뒤 세후 잔고를 더 크게 가른다. 월 적립금과 투자 기간, 급여 구간을 넣으면 운용사별 누적 비용과 3계좌 세후 수령액이 한 번에 나온다.',
        '',
        `- [내 조건으로 직접 계산해 보기 (국내상장 미국 ETF 실부담비용 비교기)](${etfUtm})`,
        '- 출처 및 기준일: 금융투자협회 전자공시, 2026-12-25 기준 (참고용 수치이며 매매 권유가 아닙니다).',
      ].join('\n'),
    },
    {
      id: 'blog-02-productive-isa',
      slug: 'productive-isa',
      hubPath: '/tools/productive-isa',
      title: '2027 생산적금융 ISA와 기존 중개형 ISA 중복 가입과 배분 기준',
      targetKeywords: ['생산적금융 ISA 중복 가입', '청년형 생산적금융 ISA 소득공제', '중개형 ISA 차이'],
      asOfDate: '2026-12-25',
      officialSource: '기획재정부 및 2026-12-02 국회 통과 조세특례제한법 (https://www.moef.go.kr/)',
      utmUrl: isaUtm,
      ctaLabel: '내 조건으로 직접 계산해 보기',
      bodyMarkdown: [
        '2027년 1월 1일 시행되는 **생산적금융 ISA**는 기존 중개형 ISA를 해지하지 않고 **2계좌 중복 보유**가 가능하다. 다만 생산적금융 ISA는 국내 주식과 국내 주식형 펀드, 국민성장펀드, BDC 전용이라 미국 지수 ETF를 담을 수 없다.',
        '',
        '## 두 ISA 계좌 핵심 조건 비교',
        '',
        '| 구분 | 기존 중개형 ISA | 2027 생산적금융 ISA |',
        '|---|---|---|',
        '| 납입 한도 | 연 2,000만 원 / 총 1억 원 | 연 2,000만 원 / 총 2억 원 |',
        '| 비과세 혜택 | 일반 200만 / 서민 400만 + 초과 9.9% 분리과세 | 이자·배당 전액 비과세 (한도 없음) |',
        '| 추가 소득공제 | 없음 | 청년형 납입액 10% (연 최대 200만 원) |',
        '| 미국 ETF 편입 | 국내상장 미국 ETF 가능 | 불가 (국내 자산 전용) |',
        '| 중복 보유 | 생산적금융 ISA와 투트랙 유지 가능 | 직전 3개년 금융소득종합과세 대상자 제한 |',
        '',
        '## 미국 ETF 투자자의 2계좌 배분 판단',
        '',
        '만 15~34세(병역 기간 최대 6년 차감)이면서 총급여 7,500만 원 이하인 청년형 대상자라면 납입액 10%(연 최대 200만 원) 소득공제 효과가 크다. 미국 지수 ETF 비중은 기존 중개형 ISA에 유지하고, 국내 배당주나 국내 주식형 비중만 생산적금융 ISA로 나누는 배분을 본인의 연봉과 미국 자산 비율로 따져봐야 한다.',
        '',
        `- [내 조건으로 직접 계산해 보기 (2027 생산적금융 ISA 배분 비교기)](${isaUtm})`,
        '- 출처 및 기준일: 조세특례제한법 개정안(2026-12-02 국회 통과), 2026-12-25 기준 (금융사별 출시 일정은 2027년 공지 확인 필요).',
      ].join('\n'),
    },
    {
      id: 'blog-03-dependent-1m-check',
      slug: 'dependent-1m-check',
      hubPath: '/tools/dependent-1m-check',
      title: '연말정산 배우자와 자녀 해외주식 수익 150만 원, 공제 탈락 기준',
      targetKeywords: ['해외주식 부양가족 100만원', '자녀 미국주식 연말정산 탈락', '부양가족 의료비 예외'],
      asOfDate: '2026-12-25',
      officialSource: '국세청 및 소득세법 제50·59조의2·59조의4·95·97조의2·103조 (https://www.nts.go.kr/)',
      utmUrl: depUtm,
      ctaLabel: '내 조건으로 직접 계산해 보기',
      bodyMarkdown: [
        '배우자나 자녀 계좌에서 해외주식을 팔아 연 150만 원 수익을 확정하면 5월 양도소득세는 0원이다. 그러나 연말정산 부양가족 소득금액 **100만 원 기준**은 250만 원 기본공제를 빼기 전 순매매차익으로 판정하므로 기본공제 대상에서 탈락한다.',
        '',
        '## 수익 구간별 양도세와 연말정산 손실 비교',
        '',
        '| 연간 순매매차익 | 해외주식 양도세 | 부양가족 기본공제 | 핵심 점검 |',
        '|---|---|---|---|',
        '| 100만 원 이하 | 0원 | 유지 | 타 종합·퇴직소득 합산 100만 원 이하 확인 |',
        '| 100만 원 초과 ~ 250만 원 이하 | 0원 | 탈락 | 절세 최대 33만 원 대비 연말정산 손실이 더 클 수 있음 |',
        '| 250만 원 초과 | 초과분의 22% | 탈락 | 다음 해 5월 홈택스·위택스 신고 필수 |',
        '',
        '만 8~20세 자녀 1명 계좌에서 180만 원을 실현하면 아끼는 양도세는 17만 6,000원(초과 80만 × 22%)이지만, 부모 한계세율 26.4% 구간에서는 기본공제 150만 원(39만 6,000원)과 자녀세액공제 25만 원을 합쳐 **64만 6,000원** 세부담이 늘어난다.',
        '',
        '## 탈락해도 살아남는 예외 공제 2가지',
        '',
        '기본공제·자녀세액공제·신용카드·보험료·초중고 교육비는 빠지지만 **의료비 세액공제**(소득·나이 제한 없음)와 **대학생 등록금 교육비 세액공제**(연 900만 원 한도 15%, 소득 요건 폐지)는 유지된다. 연 2,000만 원 이하 분리과세 배당금도 100만 원 소득 합산에서 빠진다.',
        '',
        `- [내 조건으로 직접 계산해 보기 (연말정산 부양가족 100만 원 판정기)](${depUtm})`,
        '- 출처 및 기준일: 국세청·소득세법, 2026-12-25 기준 (직계존비속 해외주식 대체 증여 1년 이월과세 포함).',
      ].join('\n'),
    },
  ];
}

function buildStockCafePacks(baseUrl: string, weekCode: string): readonly StockCafeTopicPack[] {
  const etfUtm = buildOutreachUtmUrl(baseUrl, '/tools/us-etf-real-cost', 'index=sp500&monthly=50&years=15', 'stock_cafe', weekCode, 'us_etf_real_cost');
  const isaUtm = buildOutreachUtmUrl(baseUrl, '/tools/productive-isa', 'age=29&salary=5500&annual=2000&us_pct=60', 'stock_cafe', weekCode, 'productive_isa');
  const depUtm = buildOutreachUtmUrl(baseUrl, '/tools/dependent-1m-check', 'rel=child&child_count=1&gain=180&loss=0&bracket=24', 'stock_cafe', weekCode, 'dependent_1m_check');

  const etfTable = [
    '| 지수 | 운용사 | 표면 총보수 | 실부담비용률 |',
    '|---|---|---:|---:|',
    '| S&P500 | ACE | 0.0047% | 0.085% |',
    '| S&P500 | TIGER | 0.0068% | 0.095% |',
    '| S&P500 | RISE | 0.0047% | 0.097% |',
    '| S&P500 | KODEX | 0.0062% | 0.108% |',
    '| 나스닥100 | ACE | 0.0062% | 0.127% |',
    '| 나스닥100 | TIGER | 0.0068% | 0.142% |',
    '| 나스닥100 | KODEX | 0.0062% | 0.185% |',
    '| 미국배당다우존스 | TIGER | 0.0100% | 0.108% |',
    '| 미국배당다우존스 | ACE | 0.0100% | 0.146% |',
  ].join('\n');

  const isaTable = [
    '| 항목 | 기존 중개형 ISA | 2027 생산적금융 ISA |',
    '|---|---|---|',
    '| 납입 한도 | 연 2,000만 / 총 1억 | 연 2,000만 / 총 2억 |',
    '| 비과세 | 일반 200만 / 서민 400만 + 9.9% 분리과세 | 이자·배당 전액 비과세 |',
    '| 청년 소득공제 | 없음 | 만 15~34세·총급여 7,500만 이하 납입액 10%(연 최대 200만) |',
    '| 미국 ETF | 국내상장 미국 ETF 가능 | 불가 (국내 주식·펀드·국민성장펀드·BDC 전용) |',
  ].join('\n');

  const depTable = [
    '| 항목 | 100만 원 초과 시 유지 여부 | 핵심 예외 조건 |',
    '|---|---|---|',
    '| 기본공제 150만 원 | 탈락 | 250만 원 양도공제 전 순매매차익 기준 |',
    '| 자녀세액공제 | 탈락 | 1명 25만, 2명 55만, 3명째부터 40만 상실 |',
    '| 신용카드·보험료·초중고 교육비 | 탈락 | 부양가족 명의 지출분 제외 |',
    '| 의료비 세액공제 | 유지 | 소득과 나이 제한 없음 |',
    '| 대학생 등록금 교육비 | 유지 | 연 900만 한도 15% (소득 요건 폐지) |',
    '| 분리과세 배당금 | 합산 제외 | 연간 이자·배당 합계 2,000만 원 이하 |',
  ].join('\n');

  return [
    {
      id: 'cafe-01-us-etf-real-cost',
      slug: 'us-etf-real-cost',
      topicLabel: '국내상장 미국 ETF 실부담비용률 비교',
      hubPath: '/tools/us-etf-real-cost',
      asOfDate: '2026-12-25',
      officialSource: '금융투자협회 전자공시 (2026-12-25 확인)',
      trackALinkAllowed: {
        title: '국내상장 미국 S&P500 나스닥100 ETF 실부담비용률 5사 정리표',
        targetQuestions: ['TIGER vs ACE vs KODEX S&P500 뭐가 제일 저렴한가요?', '총보수 0.0047%인데 실제 떼가는 수수료는 얼마인가요?'],
        presetSummary: 'S&P500 환노출 · 월 50만 원 · 15년 적립 · 직투 vs ISA vs 연금저축 비교',
        utmUrl: etfUtm,
        bodyMarkdown: [
          '표면 총보수만 비교하면 0.0047~0.0068%라 거의 같아 보이지만, **실부담비용률 = 총보수 + 기타비용 + 매매중개수수료율**로 보면 운용사별 격차가 꽤 큽니다. 금융투자협회 전자공시(2026-12-25 확인, 환노출형) 기준 핵심 수치만 모았습니다.',
          '',
          etfTable,
          '',
          '### 체크할 2가지 공식',
          '- 연간 실제 부담 비용 = 평가금액 × 실부담비용률 (예: 1억 원 보유 시 0.085%는 연 8.5만 원, 0.141%는 연 14.1만 원)',
          '- 15년 적립에서는 0.03%p 보수 차이보다 미국 직투(양도세 22%) vs 중개형 ISA(비과세+9.9%) vs 연금저축(과세이연+3.3~5.5%) 계좌 선택 영향이 훨씬 큽니다.',
          '',
          `본인 월 적립금과 기간 조건을 넣어 세후 잔고까지 대조해 보실 분은 월 50만 원·15년 프리셋 계산 링크를 참고해 보세요: ${etfUtm}`,
        ].join('\n'),
      },
      trackBNoLink: {
        title: '국내상장 미국 S&P500 나스닥100 ETF 실부담비용률 5사 요약표',
        targetQuestions: ['TIGER vs ACE vs KODEX S&P500 실부담비용 차이가 궁금합니다', '표면 총보수 말고 기타비용 포함한 실제 수수료 표 있나요?'],
        searchKeywords: ['라운드 ETF 실부담비용 비교기', '금융투자협회 ETF 실부담비용률'],
        bodyMarkdown: [
          '국내상장 미국 ETF는 총보수만 보면 0.0047~0.0068%로 비슷하지만, 기타비용과 매매중개수수료를 더한 **실부담비용률**로 비교해야 정확합니다. 금융투자협회 전자공시(2026-12-25 확인, 환노출형) 기준 핵심 수치입니다.',
          '',
          etfTable,
          '',
          '### 빠른 자가 검산 공식',
          '- 실부담비용률(%) = 표면 총보수 + 기타비용 + 매매중개수수료율',
          '- 1억 원 보유 시 연 비용 차이: S&P500 기준 ACE(8.5만 원) vs KODEX(10.8만 원) 약 2.3만 원, 나스닥100 기준 ACE(12.7만 원) vs KODEX(18.5만 원) 약 5.8만 원',
          '- 다만 10~15년 적립에서는 0.03%p 비용 차이보다 직투·ISA·연금저축 계좌 세후 격차가 더 크게 벌어집니다.',
          '',
          '월 적립금과 계좌별 세후 차이까지 직접 대조하려면 검색창에 "라운드 ETF 실부담비용 비교기"를 검색해 조건만 입력해 보시면 바로 나옵니다.',
        ].join('\n'),
      },
    },
    {
      id: 'cafe-02-productive-isa',
      slug: 'productive-isa',
      topicLabel: '2027 생산적금융 ISA와 기존 중개형 ISA 중복 배분',
      hubPath: '/tools/productive-isa',
      asOfDate: '2026-12-25',
      officialSource: '2026-12-02 국회 통과 조세특례제한법 (2027-01-01 시행)',
      trackALinkAllowed: {
        title: '2027 생산적금융 ISA와 기존 중개형 ISA 중복 가입 핵심 정리',
        targetQuestions: ['생산적금융 ISA 나오면 기존 중개형 ISA 해지해야 하나요?', '생산적금융 ISA에서 미국 S&P500 ETF 살 수 있나요?'],
        presetSummary: '만 29세 · 총급여 5,500만 원 · 연 2,000만 원 납입 · 미국 ETF 비중 60%',
        utmUrl: isaUtm,
        bodyMarkdown: [
          '2027년 1월 1일 시행되는 생산적금융 ISA는 **기존 중개형 ISA를 깨지 않고 중복 개설**할 수 있습니다. 가장 많이 헷갈리는 미국 ETF 편입 가능 여부와 청년형 소득공제 조건만 표로 묶었습니다.',
          '',
          isaTable,
          '',
          '### 실전 배분 핵심 공식',
          '- 청년형 소득공제 절세액 = 생산적금융 ISA 납입액(최대 2,000만) × 10%(한도 200만) × 본인 한계세율(지방세 포함 16.5~26.4%) → 연 약 33만~52.8만 원',
          '- 미국 지수 ETF를 계속 모으려면 기존 중개형 ISA를 유지하고, 국내 배당주·국내 주식형 몫만 생산적금융 ISA에 배분하는 투트랙이 유리합니다. (직전 3개년 금융소득종합과세 대상자는 가입 제한)',
          '',
          `나이·총급여·미국 ETF 비중에 따른 2계좌 배분 시뮬레이션(만 29세·연봉 5,500만·미국 60% 프리셋): ${isaUtm}`,
        ].join('\n'),
      },
      trackBNoLink: {
        title: '2027 생산적금융 ISA와 기존 중개형 ISA 중복 가입 조건 요약',
        targetQuestions: ['내년 생산적금융 ISA 나오면 기존 ISA 갈아타야 하나요?', '청년형 생산적금융 ISA 소득공제 얼마까지 되나요?'],
        searchKeywords: ['라운드 생산적금융 ISA 비교기', '조세특례제한법 생산적금융 ISA'],
        bodyMarkdown: [
          '2027년 1월 1일 시행되는 생산적금융 ISA는 기존 중개형 ISA와 **중복 보유**가 가능합니다. 기존 계좌를 해지할 필요 없이 자산 성격에 따라 역할을 나누면 됩니다.',
          '',
          isaTable,
          '',
          '### 핵심 검산 공식과 주의 조건',
          '- 청년형 요건: 만 15~34세(병역 최대 6년 차감) 및 총급여 7,500만 원 이하',
          '- 소득공제 환급 추정 = 납입액 10%(최대 200만 원) × 지방세 포함 한계세율 (16.5% 구간 최대 33만 원, 26.4% 구간 최대 52.8만 원)',
          '- 예외 제한: 생산적금융 ISA에는 미국 지수 ETF를 담을 수 없으며, 직전 3개년 금융소득종합과세 대상자는 가입이 제한됩니다.',
          '',
          '본인 연봉과 미국 ETF 목표 비중에 맞춘 2계좌 배분표가 필요하면 검색창에 "라운드 생산적금융 ISA 비교기"를 쳐서 바로 시뮬레이션해 보실 수 있습니다.',
        ].join('\n'),
      },
    },
    {
      id: 'cafe-03-dependent-1m-check',
      slug: 'dependent-1m-check',
      topicLabel: '연말정산 배우자와 자녀 해외주식 100만 원 소득 판정',
      hubPath: '/tools/dependent-1m-check',
      asOfDate: '2026-12-25',
      officialSource: '국세청 및 소득세법 제50·59조의2·59조의4·95·97조의2·103조',
      trackALinkAllowed: {
        title: '배우자와 자녀 해외주식 수익 100만 원 넘길 때 연말정산 탈락과 예외 공제',
        targetQuestions: ['자녀 계좌 미국주식 수익 200만 원이면 양도세 없는데 연말정산 괜찮나요?', '배우자가 해외주식 150만 원 벌면 의료비 공제도 다 빠지나요?'],
        presetSummary: '자녀 1명 · 양도차익 180만 원 · 손실 0원 · 부모 과세표준 24% 구간(지방세 포함 26.4%)',
        utmUrl: depUtm,
        bodyMarkdown: [
          '해외주식 양도세는 연 250만 원까지 0원이지만, 연말정산 부양가족 소득금액 **100만 원 기준은 250만 원 공제를 빼기 전 순매매차익**으로 판정합니다. 탈락해도 남는 예외 공제를 함께 챙겨야 덜 손해 봅니다.',
          '',
          depTable,
          '',
          '### 180만 원 실현 시 손익 검산 공식',
          '- 아낀 양도세 = (180만 − 100만) × 22% = 17만 6,000원 (100만~250만 구간 최대 절세 33만 원)',
          '- 부모 26.4% 한계세율 구간 연말정산 손실 = 기본공제 150만 × 26.4%(39만 6,000원) + 자녀세액공제 25만 원 = **64만 6,000원** (오히려 47만 원 순손실)',
          '- 손실 종목 매도(손익통산)로 순매매차익을 100만 원 이하로 맞추면 기본공제를 지킬 수 있습니다.',
          '',
          `본인 세율 구간과 자녀 수, 의료비·등록금 예외까지 한 번에 판정해 보실 분(자녀 180만 원 프리셋): ${depUtm}`,
        ].join('\n'),
      },
      trackBNoLink: {
        title: '배우자와 자녀 해외주식 100만 원 초과 시 연말정산 탈락 항목과 예외 정리',
        targetQuestions: ['해외주식 250만 원 비과세인데 왜 부양가족에서 탈락하나요?', '부양가족 탈락하면 대학 등록금이나 병원비도 못 받나요?'],
        searchKeywords: ['라운드 부양가족 100만원 판정기', '소득세법 부양가족 양도소득금액 100만원'],
        bodyMarkdown: [
          '해외주식 양도세 250만 원 공제와 연말정산 부양가족 100만 원 요건은 계산 기준이 다릅니다. 연말정산 소득금액은 **250만 원 기본공제를 차감하기 전 순매매차익(양도차익 − 양도차손)**으로 판정합니다.',
          '',
          depTable,
          '',
          '### 손익분기 자가 검산 공식',
          '- 100만~250만 원 구간 최대 양도세 절감액 = 150만 × 22% = 33만 원',
          '- 부모 한계세율 26.4% 구간 자녀 1명 탈락 손실 = 150만 × 26.4%(39.6만) + 자녀세액공제 25만 = 64.6만 원 (신용카드·보험료 제외)',
          '- 손실 종목을 같은 해에 매도해 순매매차익을 100만 원 이하로 낮추면 공제 유지, 이미 초과했다면 의료비와 대학생 등록금(연 900만 한도 15%)은 누락 없이 챙겨야 합니다.',
          '',
          '본인 과세표준과 손익통산 필요 금액까지 자동 계산하려면 검색창에 "라운드 부양가족 100만원 판정기"를 검색해 확인해 보실 수 있습니다.',
        ].join('\n'),
      },
    },
  ];
}

function buildBridgeBlogDraftsForWeek(
  baseUrl: string,
  weekCode: string,
  weekNumber: number,
): readonly BridgeBlogDraft[] {
  const slot = resolveOutreachRotationSlot(weekNumber);
  if (slot === 2) return buildWeek2BridgeBlogDrafts(baseUrl, weekCode);
  if (slot === 3) return buildWeek3BridgeBlogDrafts(baseUrl, weekCode);
  if (slot === 4) return buildWeek4BridgeBlogDrafts(baseUrl, weekCode);
  if (slot === 5) return buildWeek5BridgeBlogDrafts(baseUrl, weekCode);
  if (slot === 6) return buildWeek6BridgeBlogDrafts(baseUrl, weekCode);
  return buildBridgeBlogDrafts(baseUrl, weekCode);
}

function buildStockCafePacksForWeek(
  baseUrl: string,
  weekCode: string,
  weekNumber: number,
): readonly StockCafeTopicPack[] {
  const slot = resolveOutreachRotationSlot(weekNumber);
  if (slot === 2) return buildWeek2StockCafePacks(baseUrl, weekCode);
  if (slot === 3) return buildWeek3StockCafePacks(baseUrl, weekCode);
  if (slot === 4) return buildWeek4StockCafePacks(baseUrl, weekCode);
  if (slot === 5) return buildWeek5StockCafePacks(baseUrl, weekCode);
  if (slot === 6) return buildWeek6StockCafePacks(baseUrl, weekCode);
  return buildStockCafePacks(baseUrl, weekCode);
}

export function generateWeeklyOutreachPack(options: {
  weekNumber?: number;
  generatedDate?: string;
  prodUrl?: string;
} = {}): GeneratedWeeklyOutreachPack {
  const rawWeek = options.weekNumber ?? 1;
  const weekNumber =
    typeof rawWeek === 'number' && Number.isFinite(rawWeek)
      ? Math.max(1, Math.min(52, Math.round(rawWeek)))
      : 1;
  const weekCode = `w${String(weekNumber).padStart(2, '0')}`;
  const generatedDate =
    options.generatedDate && ISO_DATE_RE.test(options.generatedDate.trim())
      ? options.generatedDate.trim()
      : new Date().toISOString().slice(0, 10);
  const prodUrl = normalizeProdBaseUrl(options.prodUrl);
  const bridgeBlogDrafts = buildBridgeBlogDraftsForWeek(prodUrl, weekCode, weekNumber);
  const stockCafePacks = buildStockCafePacksForWeek(prodUrl, weekCode, weekNumber);
  const threadsPacks = buildThreadsPacksForWeek(prodUrl, weekCode, weekNumber);

  return {
    schemaVersion: 1,
    weekNumber,
    weekCode,
    generatedDate,
    prodUrl,
    targetDeadline: NORTH_STAR_DEADLINE_DATE,
    northStarTargetDau: NORTH_STAR_TARGET_DAU,
    complianceChecklist: buildComplianceChecklist(generatedDate),
    excludedChannels: EXCLUDED_CHANNELS,
    bridgeBlogDrafts,
    stockCafePacks,
    threadsPacks,
    feedbackLoop: {
      recordMaturationCommands: [
        `npm run rsi:growth -- --record-maturation --share-note "${weekCode} 기존 블로그 브리지 ${bridgeBlogDrafts.length}편 게시" --outreach-log "${weekCode}_bridge_blog"`,
        `npm run rsi:growth -- --record-maturation --share-note "${weekCode} 주식 카페 가치 우선 정리글 게시" --outreach-log "${weekCode}_stock_cafe"`,
        `npm run rsi:growth -- --record-maturation --share-note "${weekCode} 쓰레드 2부작 ${threadsPacks.length}세트 게시" --outreach-log "${weekCode}_threads"`,
      ],
      ga4CheckCommands: ['npm run analytics:remote -- --days 7', 'npm run rsi:growth -- --days 7'],
      metricsToReview: [
        'GA4 7일 평균 한국 실유저 DAU (koreaHuman7dAvgDau, 봇 제외)',
        '네이버 검색 유입 (naverSearchBreakdown PC vs 모바일 세션·참여율)',
        '외부 브리지 블로그, 주식 카페, 쓰레드 유입 (outreachBreakdown.bridge_blog, stock_cafe, threads)',
        '도구 상호작용 및 공유 이벤트 (toolInteractionEvents, shareEvents)',
      ],
      nextWeekOptimizationRule:
        '다음 주 실행팩에서는 이번 주 참여 세션과 도구 실행 전환이 가장 높았던 주제와 채널 비중을 확대하고, 노출 대비 클릭이 낮은 키워드의 표와 제목을 교체한다.',
    },
  };
}

function scanWritingQuality(field: string, text: string, errors: string[], checkRawBoldParticle = false): void {
  for (const phrase of FORBIDDEN_AI_PHRASES) {
    if (text.includes(phrase)) errors.push(`[${field}] 금지된 AI 표현 포함: "${phrase}"`);
  }
  if (hasClicheOrReportJargon(text)) errors.push(`[${field}] 보고서 상투어 또는 칼럼 클리셰 감지`);
  if (hasPreviewOrTranslationSlop(text)) errors.push(`[${field}] 목차 예고체 또는 영어 번역투 감지`);
  if (hasSoliloquyOrSummaryConnector(text)) errors.push(`[${field}] 마무리 독백 어미 또는 요약 접속사 감지`);
  if (checkRawBoldParticle && RAW_MARKDOWN_HANGUL_PARTICLE_RE.test(text)) {
    errors.push(`[${field}] 조사 인접 원시 마크다운 강조 기호 감지`);
  }
  if (PERSONAL_SOCIAL_HANDLE_RE.test(text)) {
    errors.push(`[${field}] 개인 SNS 계정 핸들 노출 금지 (브랜드는 roundfolio.net만 사용)`);
  }
}

function checkHeadingsClean(field: string, markdown: string, errors: string[]): void {
  for (const line of markdown.split(/\r?\n/)) {
    const m = /^#{1,6}\s+(.+)$/.exec(line.trim());
    if (m && hasDecorativePunctuation(m[1]!)) errors.push(`[${field}] 소제목 장식 기호 감지: ${m[1]}`);
  }
}

export function validateWeeklyOutreachPack(
  pack: WeeklyOutreachPackWithThreads,
  options: { allowLegacyWithoutThreads?: boolean } = {},
): OutreachPackValidationResult {
  const errors: string[] = [];
  if (pack.complianceChecklist.length < 5) errors.push('복무 안전 사전 점검 체크리스트는 최소 5개 항목이 필요합니다.');
  const complianceIds = new Set(pack.complianceChecklist.map((item) => item.id));
  for (const reqId of REQUIRED_COMPLIANCE_IDS) {
    if (!complianceIds.has(reqId)) errors.push(`필수 복무 안전 점검 항목 누락: ${reqId}`);
  }
  for (const item of pack.complianceChecklist) {
    if (PERSONAL_SOCIAL_HANDLE_RE.test(`${item.label} ${item.detail}`)) {
      errors.push(`[compliance:${item.id}] 개인 SNS 계정 핸들 노출 금지`);
    }
  }
  if (!pack.excludedChannels.some((ch) => ch.includes('블라인드'))) errors.push('제외 채널 목록에 블라인드가 포함되어야 합니다.');
  if (pack.bridgeBlogDrafts.length < 3) errors.push('기존 운영 블로그 브리지 리라이트 초안은 최소 3편이 필요합니다.');
  if (pack.stockCafePacks.length < 3) errors.push('주식 카페 답변 정리팩은 최소 3개 주제가 필요합니다.');
  const checkSlotBoldParticle = resolveOutreachRotationSlot(pack.weekNumber) !== 1;

  for (const draft of pack.bridgeBlogDrafts) {
    if (hasDecorativePunctuation(draft.title)) errors.push(`[blog:${draft.slug}] 제목 장식 기호 감지: ${draft.title}`);
    scanWritingQuality(`blog:${draft.slug}:title`, draft.title, errors, true);
    scanWritingQuality(`blog:${draft.slug}:body`, draft.bodyMarkdown, errors, checkSlotBoldParticle);
    checkHeadingsClean(`blog:${draft.slug}`, draft.bodyMarkdown, errors);
    if (!draft.utmUrl.includes('utm_source=bridge_blog') || !draft.utmUrl.includes(`utm_campaign=${pack.weekCode}_`)) {
      errors.push(`[blog:${draft.slug}] bridge_blog UTM 파라미터 누락`);
    }
    if (!draft.bodyMarkdown.includes(draft.ctaLabel)) errors.push(`[blog:${draft.slug}] CTA 문구 누락: ${draft.ctaLabel}`);
    if (!draft.bodyMarkdown.includes('|---|')) errors.push(`[blog:${draft.slug}] 비교표 누락`);
  }

  for (const cafe of pack.stockCafePacks) {
    if (hasDecorativePunctuation(cafe.topicLabel)) {
      errors.push(`[cafe:${cafe.slug}] 주제 라벨 장식 기호 감지: ${cafe.topicLabel}`);
    }
    const a = cafe.trackALinkAllowed;
    if (hasDecorativePunctuation(a.title)) errors.push(`[cafeA:${cafe.slug}] 제목 장식 기호 감지: ${a.title}`);
    scanWritingQuality(`cafeA:${cafe.slug}:title`, a.title, errors, true);
    scanWritingQuality(`cafeA:${cafe.slug}:body`, a.bodyMarkdown, errors, checkSlotBoldParticle);
    checkHeadingsClean(`cafeA:${cafe.slug}`, a.bodyMarkdown, errors);
    if (!a.utmUrl.includes('utm_source=stock_cafe') || !a.utmUrl.includes(`utm_campaign=${pack.weekCode}_`)) {
      errors.push(`[cafeA:${cafe.slug}] stock_cafe UTM 파라미터 누락`);
    }
    if (!a.bodyMarkdown.includes('|---|')) errors.push(`[cafeA:${cafe.slug}] 비교표 누락`);

    const b = cafe.trackBNoLink;
    if (hasDecorativePunctuation(b.title)) errors.push(`[cafeB:${cafe.slug}] 제목 장식 기호 감지: ${b.title}`);
    scanWritingQuality(`cafeB:${cafe.slug}:title`, b.title, errors, true);
    scanWritingQuality(`cafeB:${cafe.slug}:body`, b.bodyMarkdown, errors, checkSlotBoldParticle);
    checkHeadingsClean(`cafeB:${cafe.slug}`, b.bodyMarkdown, errors);
    if (!b.bodyMarkdown.includes('|---|')) errors.push(`[cafeB:${cafe.slug}] 비교표 누락`);
    for (const s of [b.title, b.bodyMarkdown, ...b.searchKeywords]) {
      if (FORBIDDEN_TRACK_B_URL_RE.test(s)) errors.push(`[cafeB:${cafe.slug}] 외부 링크 제한 트랙에 금지된 URL/도메인 노출`);
    }
  }

  if (!(options.allowLegacyWithoutThreads && pack.threadsPacks === undefined)) {
    validateThreadsPacks(pack.threadsPacks, pack.weekCode, pack.prodUrl, errors);
  }

  return { ok: errors.length === 0, errors };
}

export function formatWeeklyOutreachPackMarkdown(pack: WeeklyOutreachPackWithThreads): string {
  const lines: string[] = [
    `# 라운드 주간 바깥작업 실행팩 ${pack.weekCode.toUpperCase()}`,
    '',
    `- **생성일:** ${pack.generatedDate}`,
    `- **목표:** ${pack.targetDeadline}까지 7일 평균 한국 실유저 DAU ${pack.northStarTargetDau}명`,
    `- **대상 사이트:** ${pack.prodUrl}`,
    '',
    '## 1. 복무 안전 사전 점검 체크리스트',
    '',
    ...pack.complianceChecklist.map((item) => `- [ ] **${item.label}** (${item.detail})`),
    `- **영구 제외 채널:** ${pack.excludedChannels.join(', ')}`,
    '',
    `## 2. 채널 1 기존 운영 블로그 브리지 리라이트 초안 ${pack.bridgeBlogDrafts.length}편`,
    '',
    '네이버 블로그와 티스토리 C-Rank 중복 문서 저품질을 피하기 위해 본문 원문 복사를 금지하며, 핵심 결론과 비교표 및 계산기 UTM 링크 중심으로 작성한다.',
    '',
  ];
  for (const [idx, draft] of pack.bridgeBlogDrafts.entries()) {
    lines.push(
      `### 초안 ${idx + 1}. ${draft.title}`,
      '',
      `- **연결 허브:** \`${draft.hubPath}\``,
      `- **타깃 키워드:** ${draft.targetKeywords.join(', ')}`,
      `- **기준일과 출처:** ${draft.asOfDate} (${draft.officialSource})`,
      `- **추적 링크:** ${draft.utmUrl}`,
      '',
      draft.bodyMarkdown,
      '',
    );
  }
  lines.push(
    '## 3. 채널 2 주식 카페 가치 우선 답변 정리팩',
    '',
    '카페 규정 위반과 광고 반감을 막기 위해 외부 링크 허용 카페(Track A)와 외부 링크 제한 카페(Track B, URL 0건)로 초안을 분리한다.',
    '',
  );
  for (const [idx, topic] of pack.stockCafePacks.entries()) {
    lines.push(
      `### 주제 ${idx + 1}. ${topic.topicLabel}`,
      '',
      `- **연결 허브:** \`${topic.hubPath}\` (기준일 ${topic.asOfDate}, ${topic.officialSource})`,
      '',
      `#### Track A 외부 링크 허용 카페용 (${topic.trackALinkAllowed.title})`,
      '',
      `- **대응 질문:** ${topic.trackALinkAllowed.targetQuestions.join(' / ')}`,
      `- **조건 프리셋:** ${topic.trackALinkAllowed.presetSummary}`,
      '',
      topic.trackALinkAllowed.bodyMarkdown,
      '',
      `#### Track B 외부 링크 제한 카페용 URL 0건 (${topic.trackBNoLink.title})`,
      '',
      `- **대응 질문:** ${topic.trackBNoLink.targetQuestions.join(' / ')}`,
      `- **자연 검색어 안내:** ${topic.trackBNoLink.searchKeywords.join(', ')}`,
      '',
      topic.trackBNoLink.bodyMarkdown,
      '',
    );
  }
  const hasThreads = Array.isArray(pack.threadsPacks) && pack.threadsPacks.length > 0;
  if (hasThreads) {
    lines.push(...formatThreadsPacksMarkdown(pack.threadsPacks!));
  }
  lines.push(
    `## ${hasThreads ? '5' : '4'}. 다음 주 환류 체크포인트`,
    '',
    '### 실행 기록 저장 명령',
    '',
    ...pack.feedbackLoop.recordMaturationCommands.map((cmd) => `- \`${cmd}\``),
    '',
    '### GA4 UTM과 리퍼러 성과 점검 명령',
    '',
    ...pack.feedbackLoop.ga4CheckCommands.map((cmd) => `- \`${cmd}\``),
    '',
    '### 확인할 핵심 지표',
    '',
    ...pack.feedbackLoop.metricsToReview.map((m) => `- ${m}`),
    '',
    `- **다음 주 최적화 원칙:** ${pack.feedbackLoop.nextWeekOptimizationRule}`,
  );
  return `${lines.join('\n').trim()}\n`;
}

export function resolveOutreachPackOutputPaths(
  repoRoot: string,
  weekNumber: number,
  outPath?: string,
): { mdPath: string; jsonPath: string } {
  const fileBase = `week-${String(weekNumber).padStart(2, '0')}-pack`;
  if (!outPath || !outPath.trim()) {
    const dir = path.join(repoRoot, 'editorial', 'growth-reports', 'outreach');
    return { mdPath: path.join(dir, `${fileBase}.md`), jsonPath: path.join(dir, `${fileBase}.json`) };
  }
  const resolved = path.isAbsolute(outPath.trim())
    ? outPath.trim()
    : path.resolve(repoRoot, outPath.trim());
  if (/\.md$/i.test(resolved)) return { mdPath: resolved, jsonPath: resolved.replace(/\.md$/i, '.json') };
  if (/\.json$/i.test(resolved)) return { mdPath: resolved.replace(/\.json$/i, '.md'), jsonPath: resolved };
  return { mdPath: path.join(resolved, `${fileBase}.md`), jsonPath: path.join(resolved, `${fileBase}.json`) };
}

export function writeWeeklyOutreachPack(options: {
  repoRoot: string;
  weekNumber?: number;
  generatedDate?: string;
  prodUrl?: string;
  outPath?: string;
}): {
  pack: GeneratedWeeklyOutreachPack;
  mdPath: string;
  jsonPath: string;
  validation: OutreachPackValidationResult;
} {
  const pack = generateWeeklyOutreachPack({
    weekNumber: options.weekNumber,
    generatedDate: options.generatedDate,
    prodUrl: options.prodUrl,
  });
  const validation = validateWeeklyOutreachPack(pack);
  if (!validation.ok) {
    throw new Error(`Outreach pack validation failed:\n${validation.errors.join('\n')}`);
  }
  const { mdPath, jsonPath } = resolveOutreachPackOutputPaths(
    options.repoRoot,
    pack.weekNumber,
    options.outPath,
  );
  fs.mkdirSync(path.dirname(mdPath), { recursive: true });
  fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
  fs.writeFileSync(mdPath, formatWeeklyOutreachPackMarkdown(pack), 'utf-8');
  fs.writeFileSync(jsonPath, `${JSON.stringify(pack, null, 2)}\n`, 'utf-8');
  return { pack, mdPath, jsonPath, validation };
}
