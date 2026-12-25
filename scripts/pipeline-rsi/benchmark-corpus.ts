import fs from 'node:fs';
import path from 'node:path';
import type { AiBriefingOutput } from '@second-order/shared';
import type { EditorialStyleAuditInput, EditorialStyleRuleId } from '../../packages/pipeline/src/ai/editorial-style.js';
import type { RawCollectedItem } from '../../packages/pipeline/src/collectors/types.js';
import { resolveRepoRoot } from './state.js';

export {
  PREFILTER_BENCHMARK_CORPUS,
  type PrefilterLabeledCase,
} from './benchmark-corpus-prefilter.js';

export interface GoldenBenchmarkFixture {
  caseId: string;
  expected: 'PASS' | 'REJECT';
  expectedGate?: string;
  expectedMarketScope?: 'US' | 'KR' | 'US_KR' | 'GLOBAL';
  item: RawCollectedItem;
  mockAiOutput: AiBriefingOutput;
}

export interface EditorialStyleProbeCase {
  id: string;
  expectViolation: boolean;
  expectedRuleId?: EditorialStyleRuleId;
  input: EditorialStyleAuditInput;
}

export interface EditLogMinerProbeCase {
  id: string;
  expectLexicalMatch: boolean;
  expectedPatternKey?: string;
  expectedRuleId?: string;
  field: 'title' | 'summary' | 'bodyMarkdown';
  label: string;
  before: string;
  after: string;
}

export function loadGoldenBenchmarkFixtures(repoRoot = resolveRepoRoot()): GoldenBenchmarkFixture[] {
  const fixturePath = path.join(
    repoRoot,
    'packages',
    'pipeline',
    'tests',
    'fixtures',
    'golden-articles.json',
  );
  if (!fs.existsSync(fixturePath)) {
    return [];
  }
  const raw = JSON.parse(fs.readFileSync(fixturePath, 'utf-8')) as GoldenBenchmarkFixture[];
  return Array.isArray(raw) ? raw : [];
}

export const EDITORIAL_STYLE_PROBE_CORPUS: readonly EditorialStyleProbeCase[] = [
  // Clean human-style investment note samples (4) -> MUST produce 0 violations
  {
    id: 'clean-mlcc-headline',
    expectViolation: false,
    input: {
      title: '삼성전기, 애플 MLCC 단가 인하 요구 거절',
      titleSuggestions: ['애플도 못 깎는 MLCC가 요즘 얼마나 귀하길래'],
      issueTitle: 'AI 서버용 MLCC 공급 부족과 단가 협상력',
      issueSummary: 'AI 서버 한 대에 들어가는 고용량 MLCC 수요가 늘며 부품사 협상력이 커졌다.',
      sourceFactSummary: '삼성전기가 애플의 MLCC 납품 단가 인하 요청을 받아들이지 않았다.',
      surfaceNews: '애플이 주요 부품사에 연례 단가 인하를 요청했다.',
      hiddenMechanism: 'AI 서버용 고용량 제품에 생산 라인이 묶여 스마트폰 물량을 늘릴 여유가 없다.',
      secondOrderImpact: '삼성전기와 무라타 제작소 같은 상위 MLCC 업체의 평균 판매 단가가 방어된다.',
      counterScenario: 'AI 서버 출하가 늦어지거나 스마트폰 수요가 급감하면 단가 압력이 다시 커질 수 있다.',
      factBullets: ['삼성전기 MLCC 공장 가동률이 99%에 가깝다', 'AI 서버는 일반 서버보다 MLCC를 3배 이상 쓴다'],
      biasQuestions: ['2018년 MLCC 호황 끝자락의 재고 과잉과 다른 근거가 숫자로 확인되는가'],
      checkpointCandidates: ['삼성전기 컴포넌트 사업부 분기 영업이익률'],
      tableHeaders: ['구분', '역할', '영향', '근거'],
    },
  },
  {
    id: 'clean-yen-contrast',
    expectViolation: false,
    input: {
      title: '엔화 820원, 여행주 웃는데 현대차는 부담?',
      titleSuggestions: ['원엔 환율 19년 만에 820원대, 업종별 손익 비교'],
      issueTitle: '원엔 환율 하락과 수출 업종 손익 차이',
      issueSummary: '일본이 금리를 올렸는데도 원엔 환율이 내려오며 여행사와 완성차 업종의 유불리가 갈렸다.',
      sourceFactSummary: '원엔 재정환율이 100엔당 820원대까지 내려왔다.',
      surfaceNews: '엔화 약세로 일본 여행객이 늘고 있다.',
      hiddenMechanism: '미국 시장에서 일본 완성차와 경쟁하는 한국 완성차는 가격 부담이 커진다.',
      secondOrderImpact: '여행·항공 업종은 단기 수요가 늘지만 수출 완성차는 북미 인센티브 압력이 커질 수 있다.',
      counterScenario: '일본은행이 추가 금리 인상에 나서면 엔화 약세가 빠르게 되돌려질 수 있다.',
      tableHeaders: ['기업명', '역할', '영향', '핵심 내용'],
    },
  },
  {
    id: 'clean-bigtech-capex',
    expectViolation: false,
    input: {
      title: '빅테크 4사 중 3곳 현금흐름 마이너스, AI 칩 수요는 버틸까',
      issueTitle: '빅테크 AI 설비투자와 잉여현금흐름 부담',
      issueSummary: '데이터센터 투자비가 늘며 빅테크 4사 중 3곳이 채권 발행에 나섰다.',
      sourceFactSummary: '주요 클라우드 4사의 연간 설비투자 합계가 7,400억 달러에 가까워졌다.',
      secondOrderImpact: '칩 공급사는 매출이 늘지만 구매자의 자금 조달 속도에 따라 내년 발주가 흔들릴 수 있다.',
      counterScenario: '클라우드 AI 매출이 설비투자 증가 속도를 따라잡으면 현금흐름 우려는 줄어든다.',
    },
  },
  {
    id: 'clean-numeric-ratios',
    expectViolation: false,
    input: {
      title: '구리 공급 4.5:5.5 수급 격차, 전력망 증설 속도는?',
      issueTitle: '구리 정광 부족과 전력망 투자 비용',
      sourceFactSummary: '글로벌 정광 제련 수수료가 2018-2026년 구간 최저치로 내려왔다.',
      secondOrderImpact: '전선·변압기 업체는 원재료 상승분을 판가에 얼마나 넘길 수 있는지가 관건이다.',
    },
  },
  {
    id: 'clean-travel-and-adr-semco',
    expectViolation: false,
    input: {
      title: '삼성전기(KRX:009150) MLCC 단가 방어, 2018년과 비교',
      issueTitle: 'AI 서버용 MLCC 단가 협상력',
      surfaceNews: '일본 여행객이 비행기를 타고 몰리며 항공편이 늘었다.',
      secondOrderImpact: '삼성전기와 무라타 제작소(TSE:6981)는 고용량 비중이 높아 수익성이 방어된다.',
    },
  },
  {
    id: 'clean-capex-concrete-subject',
    expectViolation: false,
    input: {
      title: '하이퍼스케일러 채권 발행, 내년 칩 발주 버틸까',
      issueTitle: '빅테크 AI 투자와 자금 조달',
      hiddenMechanism: '그런데 이번엔 삼성전기 입장이 달랐다. 공장 가동률이 99%에 가깝다.',
      counterScenario: '앞으로 챙겨볼 건 분기 영업이익률과 재고 숫자다.',
    },
  },

  // Violation probes (10) covering AGENTS.md #1 ~ #11
  {
    id: 'viol-decorative-punct',
    expectViolation: true,
    expectedRuleId: 'decorative_punctuation',
    input: {
      title: "삼성전기, 애플 단가 거부 — MLCC·기판 '갑을 관계'",
    },
  },
  {
    id: 'viol-newsletter-comma',
    expectViolation: true,
    expectedRuleId: 'comma_newsletter_formula',
    input: {
      title: '엔화 820원대 하락, 지금 국내 완성차 업계에서 벌어지는 일',
    },
  },
  {
    id: 'viol-title-reason-tail',
    expectViolation: true,
    expectedRuleId: 'title_nominal_or_reason_tail',
    input: {
      title: '삼성전기가 애플 MLCC 단가 인하 요구를 거절한 이유',
    },
  },
  {
    id: 'viol-preview-slop',
    expectViolation: true,
    expectedRuleId: 'preview_or_translation_slop',
    input: {
      title: '엔화 약세와 수출주 손익 비교',
      sourceFactSummary: '2018년 호황 때와 진짜 다른 점을 숫자를 따라가 봤다.',
    },
  },
  {
    id: 'viol-grandiose-cliche',
    expectViolation: true,
    expectedRuleId: 'grandiose_column_cliche',
    input: {
      title: '엔화 820원대, 업종별 비교',
      surfaceNews: '여행주와 자동차주의 희비가 엇갈린다. 기존 환율 공식이 깨졌다.',
    },
  },
  {
    id: 'viol-abstract-twist',
    expectViolation: true,
    expectedRuleId: 'abstract_twist_transition',
    input: {
      title: '삼성전기 MLCC 단가 협상',
      hiddenMechanism: '그런데 이번엔 계산이 달라졌다. 여기서부터 이야기가 달라진다.',
    },
  },
  {
    id: 'viol-report-jargon',
    expectViolation: true,
    expectedRuleId: 'report_jargon_or_forced_slang',
    input: {
      title: '메모리 가격 상승과 서버 수익성',
      secondOrderImpact: 'AI 수요가 메모리 공급사의 협상력 제고를 촉발하는 역설적 흐름이다.',
    },
  },
  {
    id: 'viol-redundant-padding',
    expectViolation: true,
    expectedRuleId: 'redundant_stat_padding_or_cushion',
    input: {
      title: 'MLCC 공장 가동률과 단가',
      hiddenMechanism: '공장 가동률이 99% 수준으로 사실상 풀가동 상태다.',
    },
  },
  {
    id: 'viol-diary-and-summary',
    expectViolation: true,
    expectedRuleId: 'diary_soliloquy_or_summary_connector',
    input: {
      title: '변압기 납기 지연과 전력주',
      counterScenario: '결국 다음 분기 수주 잔고를 지켜보려고 한다.',
    },
  },
  {
    id: 'viol-raw-markdown',
    expectViolation: true,
    expectedRuleId: 'raw_markdown_leak',
    input: {
      title: '빅테크 AI 투자 부담',
      secondOrderImpact: '설비투자가 **7,400억 달러**로 불어나며 ==현금흐름이 적자==로 돌아섰다.',
    },
  },
  // Hard boundary violation probes (7): Korean conjugations, batchim particles, memoir openers, metaphors, issueNode nominal tails
  {
    id: 'viol-conjugated-forced-slang',
    expectViolation: true,
    expectedRuleId: 'report_jargon_or_forced_slang',
    input: {
      title: '고부가 MLCC 수익성 비교',
      hiddenMechanism: 'AI 서버 물량으로 수익을 뽑아낸다. 창고에 구형 재고가 빠르게 차올랐다.',
    },
  },
  {
    id: 'viol-report-jargon-bugak-simhwa',
    expectViolation: true,
    expectedRuleId: 'report_jargon_or_forced_slang',
    input: {
      title: '전력망 변압기 수급과 납기',
      secondOrderImpact: '변압기 공급 부족 우려가 부각됐다. 북미 전력망 병목 심화가 이어진다.',
    },
  },
  {
    id: 'viol-newsletter-comma-batchim',
    expectViolation: true,
    expectedRuleId: 'comma_newsletter_formula',
    input: {
      title: '변압기 납기 3년, 지금 시장이 주목받는 이유',
    },
  },
  {
    id: 'viol-diary-variants',
    expectViolation: true,
    expectedRuleId: 'diary_soliloquy_or_summary_connector',
    input: {
      title: '원엔 환율과 수출 업종',
      counterScenario: '다음 분기 수주 잔고를 챙겨볼 생각이다. 환율 추이도 지켜보려 한다.',
    },
  },
  {
    id: 'viol-first-person-memoir-opener',
    expectViolation: true,
    expectedRuleId: 'first_person_memoir_opener',
    input: {
      title: '삼성전기, 애플 MLCC 단가 인하 요구 거절',
      surfaceNews: '기사를 보고 처음엔 좀 의아했다. 2018년 MLCC 호황 기억이 먼저 떠오른다.',
    },
  },
  {
    id: 'viol-market-metaphor-tago',
    expectViolation: true,
    expectedRuleId: 'redundant_stat_padding_or_cushion',
    input: {
      title: '반도체 수출과 원화 흐름',
      hiddenMechanism: '반도체 수출을 타고 경상수지 흑자가 불어났다.',
    },
  },
  {
    id: 'viol-issue-title-nominal-tail',
    expectViolation: true,
    expectedRuleId: 'title_nominal_or_reason_tail',
    input: {
      title: '삼성전기, 애플 MLCC 단가 인하 요구 거절',
      issueTitle: 'AI 서버용 MLCC 수급 현황',
    },
  },
  {
    id: 'viol-title-report-jargon',
    expectViolation: true,
    expectedRuleId: 'report_jargon_or_forced_slang',
    input: { title: '미국 관세 인상이 촉발한 반도체 공급망 병목 심화' },
  },
  {
    id: 'viol-conjugated-bugak-dwae-ppobanael',
    expectViolation: true,
    expectedRuleId: 'report_jargon_or_forced_slang',
    input: {
      title: '변압기 수급과 단가',
      secondOrderImpact: '공급 부족 우려가 부각돼 납기 지연이 심화될 전망이다. 마진을 뽑아낼 수 있다.',
    },
  },
  {
    id: 'viol-translated-jeongmal-jungyohan',
    expectViolation: true,
    expectedRuleId: 'preview_or_translation_slop',
    input: {
      title: '빅테크 설비투자',
      hiddenMechanism: '지금 정말 중요한 변수는 클라우드 현금흐름이다.',
    },
  },
  {
    id: 'viol-ascii-double-dash-title',
    expectViolation: true,
    expectedRuleId: 'decorative_punctuation',
    input: {
      title: '삼성전기 -- 애플 단가 인하 거절',
    },
  },
  {
    id: 'viol-raw-strikethrough-leak',
    expectViolation: true,
    expectedRuleId: 'raw_markdown_leak',
    input: {
      title: '빅테크 AI 설비투자',
      surfaceNews: '클라우드 투자액이 ~~3,000억~~ 7,400억 달러까지 늘었다.',
    },
  },
  {
    id: 'viol-dangling-prose-bullet',
    expectViolation: true,
    expectedRuleId: 'diary_soliloquy_or_summary_connector',
    input: {
      title: '전력망 변압기 수주',
      factBullets: ['북미 전력망 증설 주문이 2027년까지 이어지는지'],
    },
  },
  {
    id: 'viol-formulaic-summary-comparison-tail',
    expectViolation: true,
    expectedRuleId: 'formulaic_summary_tail',
    input: {
      title: '2026 미국주식 양도세 매도 마감, 12월 30일 오전 지나면 내년 세금',
      summary: '정규장과 애프터마켓 마감 시각과 분할 익절 세액 차이를 숫자로 비교했다.',
    },
  },
  {
    id: 'viol-self-ref-link-opener',
    expectViolation: true,
    expectedRuleId: 'self_ref_opener',
    input: {
      title: '파운드리 점유율 74% TSMC, EUV 독점 ASML, 삼성전자는 어디로?',
      surfaceNews:
        '[빅테크 AI 설비투자 노트](/briefings/big-tech-ai-capex)에서 보듯 빅테크 4사가 칩 설계 경쟁을 벌이고 있다.',
    },
  },
  {
    id: 'viol-self-ref-date-opener',
    expectViolation: true,
    expectedRuleId: 'self_ref_opener',
    input: {
      title: '미국 변압기 납기 4년 대기, HD현대일렉트릭과 GE 버노바 수주 차이는?',
      hiddenMechanism: '12월 5일 글에서 짚은 북미 초고압 변압기 납기 지연이 2030년까지 이어지고 있다.',
    },
  },
  {
    id: 'clean-range-tilde-and-question',
    expectViolation: false,
    input: {
      title: '변압기 납기 8~12주에서 20~32주로 늘었다',
      surfaceNews: '북미 변압기 납기가 8~12주에서 20~32주로 늘며 전력 설비 투자가 지연됐다.',
      hiddenMechanism: '구리와 방향성 전기강판 증설이 3년 걸려 공급이 따라가지 못한다.',
      secondOrderImpact: '국내 초고압 변압기 3사의 미국 수주 단가가 동반 상승했다.',
      counterScenario: '데이터센터 착공 일정이 미뤄지면 신규 수주가 둔화될 수 있다.',
      biasQuestions: ['실제 출하량이 수주 잔고를 따라오는지?'],
      checkpointCandidates: ['미국향 초고압 변압기 수주 잔고가 유지되는지'],
    },
  },
  {
    id: 'clean-engine-a-ratio-and-ticker',
    expectViolation: false,
    input: {
      title: "S&P 500's 4.5:5.5 비중과 KRX:005930 배당 비교",
      summary: '2026년 기준 국내상장 미국 ETF 실부담비용률과 계좌별 세후 수익 차이를 계산했다.',
      subheadings: ['4.5:5.5 배분과 NYSE:TM ADR 기준', '계좌별 15년 세후 수령액 비교'],
      bodyPlainText:
        '국내상장 미국 ETF는 총보수 외에 기타비용과 매매중개수수료가 붙는다. 같은 지수를 추종해도 계좌 유형에 따라 15년 뒤 세후 수령액이 달라진다.',
    },
  },
];

export const EDIT_LOG_MINER_PROBE_CORPUS: readonly EditLogMinerProbeCase[] = [
  {
    id: 'miner-pos-newsletter-comma',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_comma_newsletter_formula',
    expectedRuleId: 'rule-no-ai-punctuation',
    field: 'title',
    label: '제목',
    before: '엔화 820원 하락, 지금 국내 완성차 업계에서 벌어지는 일',
    after: '엔화 820원, 여행주 웃는데 현대차는 부담?',
  },
  {
    id: 'miner-pos-abstract-twist',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_abstract_twist_transition',
    expectedRuleId: 'rule-natural-subject-transitions',
    field: 'bodyMarkdown',
    label: '본문',
    before: '그런데 이번엔 계산이 달라졌다.',
    after: '그런데 이번엔 삼성전기 입장이 달랐다.',
  },
  {
    id: 'miner-pos-first-person-opener',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_first_person_memoir_opener',
    expectedRuleId: 'rule-body-opener-direct-fact',
    field: 'bodyMarkdown',
    label: '본문',
    before: '기사를 보고 처음엔 좀 의아했다.',
    after: '삼성전기가 애플 단가 인하 요구를 거절했다.',
  },
  {
    id: 'miner-pos-raw-md-particle-ui',
    expectLexicalMatch: true,
    expectedPatternKey: 'fix_raw_markdown_leak',
    expectedRuleId: 'rule-no-raw-markdown-asterisks',
    field: 'bodyMarkdown',
    label: '본문',
    before: '**반도체 수출(51.8%)**의 비중이 절반을 넘겼다.',
    after: '반도체 수출 비중 51.8%가 절반을 넘겼다.',
  },
  {
    id: 'miner-pos-conjugated-slang',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_cliche_or_report_jargon',
    expectedRuleId: 'rule-no-grandiose-column-cliches',
    field: 'summary',
    label: '부제',
    before: 'AI 서버 물량으로 수익을 뽑아낸다.',
    after: 'AI 서버용 MLCC 비중이 높아 이익률이 방어된다.',
  },
  {
    id: 'miner-pos-diary-variant',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_soliloquy_or_summary_connector',
    expectedRuleId: 'rule-no-diary-soliloquy-closing',
    field: 'bodyMarkdown',
    label: '본문',
    before: '다음 분기 수주 잔고를 챙겨볼 생각이다.',
    after: '앞으로 확인할 지표는 분기 수주 잔고다.',
  },
  {
    id: 'miner-pos-raw-md-particle-euro',
    expectLexicalMatch: true,
    expectedPatternKey: 'fix_raw_markdown_leak',
    expectedRuleId: 'rule-no-raw-markdown-asterisks',
    field: 'bodyMarkdown',
    label: '본문',
    before: '**반도체 수출(51.8%)**으로 비중이 커졌다.',
    after: '반도체 수출 비중 51.8%로 커졌다.',
  },
  {
    id: 'miner-pos-first-person-cheoeumeneun',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_first_person_memoir_opener',
    expectedRuleId: 'rule-body-opener-direct-fact',
    field: 'bodyMarkdown',
    label: '본문',
    before: '공시를 보고 처음에는 좀 의아했다.',
    after: '삼성전기 필리핀 공장 생산중단 공시가 떴다.',
  },
  {
    id: 'miner-pos-formulaic-summary-tail',
    expectLexicalMatch: true,
    expectedPatternKey: 'remove_formulaic_summary_comparison_tail',
    expectedRuleId: 'rule-summary-no-formulaic-comparison-tail',
    field: 'summary',
    label: '부제',
    before: '2026년 양도세 매도 마감은 12월 30일 오전이다. 정규장과 애프터마켓 마감 시각과 분할 익절 세액 차이를 숫자로 비교했다.',
    after: '12월 31일 한국 증시 휴장까지 겹쳐 2026년 양도세 매도 마감은 12월 30일 오전이다.',
  },
  {
    id: 'miner-pos-unpack-finance-jargon',
    expectLexicalMatch: true,
    expectedPatternKey: 'unpack_finance_jargon_to_plain_action',
    expectedRuleId: 'rule-body-plain-finance-jargon',
    field: 'bodyMarkdown',
    label: '본문',
    before: '프로젝트 자금과 엔비디아 보증 브리지론 마무리가 늦어졌다.',
    after: '프로젝트 자금과 엔비디아 보증 단기 대출이 모두 늦어졌다.',
  },
  {
    id: 'miner-neg-normal-bold',
    expectLexicalMatch: false,
    field: 'bodyMarkdown',
    label: '본문',
    before: '**삼성전자**가 서버 D램 매출을 늘렸다.',
    after: '삼성전자 서버 D램 영업이익이 늘었다.',
  },
  {
    id: 'miner-neg-adr-ticker-drop',
    expectLexicalMatch: false,
    field: 'title',
    label: '제목',
    before: '토요타(NYSE:TM) 북미 공장 투자 확대',
    after: '토요타 북미 공장 투자 확대',
  },
];
