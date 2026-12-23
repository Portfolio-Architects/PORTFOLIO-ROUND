import {
  hasAbstractTwistTransition,
  hasClicheOrReportJargon,
  hasCommaNewsletterFormula,
  hasDecorativePunctuation,
  hasFirstPersonMemoirOpener,
  hasPreviewOrTranslationSlop,
  hasRedundantStatPadding,
  hasSoliloquyOrSummaryConnector,
  hasTitleReasonOrTriedTail,
} from '../../packages/pipeline/src/ai/editorial-style.js';

export interface PatternRuleSpec {
  patternKey: string;
  kind: 'lexical' | 'length_heuristic';
  matchedConfirmedRuleIds: string[];
  statement: string;
  inferredReason: string;
  test: (before: string, after: string, axis: string) => boolean;
}

const EXTRA_CUSHION_OR_FILLER_RE = /단단히|너무|놓고\s*보면,/;
const RAW_MARKDOWN_PUNCT_PARTICLE_RE =
  /[)%'"’”\].,!?]\*\*(?:까지|부터|처럼|에서|으로|이나|보다|조차|마저|[이가은는을를에도로와과의만])/;
const RAW_MARKDOWN_SPACED_RE = /\*\*\s+[^*\r\n]+\*\*|\*\*[^*\r\n]+\s+\*\*/;
const VERBOSE_SUBHEADING_RE =
  /(?:내려온\s*이유|어떻게\s*갈리나|비교해보면|뭐가\s*다른지|한\s*이유|\s+(?:구조|의미|정리|현황|배경|전망))[?]?$/;
const FORMULAIC_SUMMARY_TAIL_RE = /(?:숫자로|구간별로|기준으로|대응을|밸류체인을)\s*비교했다\.?$/;
const OPAQUE_FINANCE_JARGON_RE = /(?:T\+1\s*결제|브리지론|장비\s*금융)/;
const PLAIN_FINANCE_ACTION_RE = /(?:입금\s*처리|다음\s*영업일|1영업일|단기\s*대출|할부|리스\s*형태)/;
export const LENGTH_REASON_HINT_RE = /(?:압축|간결|줄임|줄이|짧게|호흡|군더더기|장황|요약|단순)/;

function hasCushionOrPadding(text: string): boolean {
  if (typeof text !== 'string') return false;
  return hasRedundantStatPadding(text) || EXTRA_CUSHION_OR_FILLER_RE.test(text);
}

export function hasBrokenRawMarkdown(text: string): boolean {
  if (typeof text !== 'string') return false;
  if (RAW_MARKDOWN_PUNCT_PARTICLE_RE.test(text) || RAW_MARKDOWN_SPACED_RE.test(text)) {
    return true;
  }
  const asteriskPairs = text.match(/\*\*/g)?.length ?? 0;
  return asteriskPairs % 2 === 1;
}

export const EDIT_DIFF_PATTERNS: readonly PatternRuleSpec[] = [
  {
    patternKey: 'remove_decorative_punctuation',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-no-ai-punctuation'],
    statement: '제목과 소제목에서 긴 대시(—), 콜론(:), 가운뎃점(·), 작은따옴표 강조를 제거한다.',
    inferredReason: '제목·소제목에서 장식 기호(—, :, ·, 작은따옴표)를 덜어내고 담백한 어순으로 정리함.',
    test: (b, a, axis) =>
      (axis === 'title' || axis === 'subheadings') &&
      hasDecorativePunctuation(b) &&
      !hasDecorativePunctuation(a),
  },
  {
    patternKey: 'remove_comma_newsletter_formula',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-no-ai-punctuation'],
    statement: "제목·소제목의 '사건 요약, 지금 ~에서 벌어지는 일' 같은 쉼표 뉴스레터 공식을 제거한다.",
    inferredReason: '쉼표 뉴스레터 공식 문형을 제거하고 사건 중심 헤드라인이나 대비 의문형으로 바꿈.',
    test: (b, a, axis) =>
      (axis === 'title' || axis === 'subheadings') &&
      hasCommaNewsletterFormula(b) &&
      !hasCommaNewsletterFormula(a),
  },
  {
    patternKey: 'trim_title_reason_or_tried_tail',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-title-punchy-headline'],
    statement: "제목 끝의 '~한 이유'나 '~해봤다' 꼬리를 덜어내고 짧은 헤드라인이나 대비 의문형으로 압축한다.",
    inferredReason: "제목 끝 '~한 이유'/'~해봤다' 꼬리를 제거하고 핵심 주어와 사건이 바로 보이게 압축함.",
    test: (b, a, axis) =>
      axis === 'title' && hasTitleReasonOrTriedTail(b) && !hasTitleReasonOrTriedTail(a),
  },
  {
    patternKey: 'remove_preview_or_translation_slop',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-no-preview-slop'],
    statement: "부제·본문에서 '~짚어본다/살펴본다' 예고체와 '진짜/정말' 같은 영어 직역 표현을 제거한다.",
    inferredReason: '목차 예고체와 영어 번역투 강조 표현을 빼고 사실 중심 문장으로 고침.',
    test: (b, a) => hasPreviewOrTranslationSlop(b) && !hasPreviewOrTranslationSlop(a),
  },
  {
    patternKey: 'remove_cliche_or_report_jargon',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-no-grandiose-column-cliches'],
    statement: '거창한 칼럼 상투어, 경제 기사 관용 동사, 딱딱한 보고서 어투를 일상 동사로 바꾼다.',
    inferredReason: '기사 상투어·보고서 어투를 덜어내고 일상 한국어 동사로 담백하게 고침.',
    test: (b, a) => hasClicheOrReportJargon(b) && !hasClicheOrReportJargon(a),
  },
  {
    patternKey: 'remove_abstract_twist_transition',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-natural-subject-transitions'],
    statement: '추상적·연극적 반전 전환문을 구체적 주어가 살아 있는 담백한 전환문으로 바꾼다.',
    inferredReason: '추상적 반전 전환문을 제거하고 구체적 주어가 드러나는 일상 전환문으로 고침.',
    test: (b, a) => hasAbstractTwistTransition(b) && !hasAbstractTwistTransition(a),
  },
  {
    patternKey: 'remove_first_person_memoir_opener',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-body-opener-direct-fact'],
    statement: '도입부의 1인칭 감상·회고 문장을 덜어내고 첫 문장부터 핵심 사건과 숫자로 바로 들어간다.',
    inferredReason: '1인칭 감상·회고 도입을 제거하고 핵심 사건과 팩트로 직진하게 고침.',
    test: (b, a) => hasFirstPersonMemoirOpener(b) && !hasFirstPersonMemoirOpener(a),
  },
  {
    patternKey: 'remove_soliloquy_or_summary_connector',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-no-diary-soliloquy-closing'],
    statement: "마무리 독백 어미('~보려고 한다')와 첫머리 요약 접속사('결국/요컨대/정리하자면')를 제거한다.",
    inferredReason: '일기장 독백이나 첫머리 요약 접속사를 제거하고 담백한 평서문으로 닫음.',
    test: (b, a) => hasSoliloquyOrSummaryConnector(b) && !hasSoliloquyOrSummaryConnector(a),
  },
  {
    patternKey: 'trim_cushion_and_stat_padding',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-trim-cushion-modifiers-metaphors', 'rule-no-redundant-stat-padding'],
    statement: '도입 쿠션, 감정·과장 부사, 숫자 뒤 완충어와 겹말을 덜어내고 핵심 사실만 남긴다.',
    inferredReason: '도입 쿠션·과장 부사·겹말을 덜어내 문장 밀도를 높임.',
    test: (b, a) => hasCushionOrPadding(b) && !hasCushionOrPadding(a),
  },
  {
    patternKey: 'fix_raw_markdown_leak',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-no-raw-markdown-asterisks'],
    statement: '본문에서 괄호·조사 조합 때문에 원시 마크다운 강조 기호(**)가 노출되지 않게 정리한다.',
    inferredReason: '렌더링 중 리터럴 마크다운 기호(**)가 남지 않도록 표기를 정리함.',
    test: (b, a) => hasBrokenRawMarkdown(b) && !hasBrokenRawMarkdown(a),
  },
  {
    patternKey: 'remove_formulaic_summary_comparison_tail',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-summary-no-formulaic-comparison-tail'],
    statement:
      "부제·요약문 끝의 '~를 숫자로 비교했다 / ~의 대응을 비교했다' 같은 판에 박힌 목차 나열 문장을 제거한다.",
    inferredReason: "부제 끝의 기계적인 '~를 숫자로/구간별로 비교했다' 꼬리를 빼고 핵심 사실이나 질문으로 압축함.",
    test: (b, a, axis) =>
      axis === 'summary' &&
      typeof b === 'string' &&
      typeof a === 'string' &&
      FORMULAIC_SUMMARY_TAIL_RE.test(b) &&
      !FORMULAIC_SUMMARY_TAIL_RE.test(a),
  },
  {
    patternKey: 'unpack_finance_jargon_to_plain_action',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-body-plain-finance-jargon'],
    statement:
      "금융·주식 전문 용어('브리지론', '장비 금융', 'T+1 결제')를 설명 없이 던지지 않고 일상 동작으로 풀어 쓴다.",
    inferredReason: '금융·주식 전문 용어를 독자가 바로 이해할 수 있는 일상 동작 표현으로 풀어 씀.',
    test: (b, a, axis) =>
      (axis === 'summary' || axis === 'body_style') &&
      typeof b === 'string' &&
      typeof a === 'string' &&
      OPAQUE_FINANCE_JARGON_RE.test(b) &&
      !PLAIN_FINANCE_ACTION_RE.test(b) &&
      PLAIN_FINANCE_ACTION_RE.test(a),
  },
  {
    patternKey: 'compress_verbose_subheading',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-concise-short-subheadings'],
    statement: '소제목의 긴 설명·질문 꼬리를 덜어내고 핵심 주제와 숫자 중심 초단문 명사구로 압축한다.',
    inferredReason: '긴 설명형 소제목을 핵심 명사구로 압축함.',
    test: (b, a, axis) =>
      axis === 'subheadings' &&
      typeof b === 'string' &&
      typeof a === 'string' &&
      VERBOSE_SUBHEADING_RE.test(b) &&
      !VERBOSE_SUBHEADING_RE.test(a),
  },
  {
    patternKey: 'remove_formulaic_summary_comparison_tail',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-summary-no-formulaic-comparison-tail'],
    statement:
      "부제·요약문 끝의 '~를 숫자로 비교했다 / ~의 대응을 비교했다' 같은 판에 박힌 목차 나열 문장을 제거한다.",
    inferredReason: "부제 끝의 기계적인 '~를 숫자로/구간별로 비교했다' 꼬리를 빼고 핵심 사실이나 질문으로 압축함.",
    test: (b, a, axis) =>
      axis === 'summary' &&
      typeof b === 'string' &&
      typeof a === 'string' &&
      FORMULAIC_SUMMARY_TAIL_RE.test(b) &&
      !FORMULAIC_SUMMARY_TAIL_RE.test(a),
  },
  {
    patternKey: 'unpack_finance_jargon_to_plain_action',
    kind: 'lexical',
    matchedConfirmedRuleIds: ['rule-body-plain-finance-jargon'],
    statement:
      "금융·주식 전문 용어('브리지론', '장비 금융', 'T+1 결제')를 설명 없이 던지지 않고 일상 동작으로 풀어 쓴다.",
    inferredReason: '금융·주식 전문 용어를 독자가 바로 이해할 수 있는 일상 동작 표현으로 풀어 씀.',
    test: (b, a, axis) =>
      (axis === 'summary' || axis === 'body_style') &&
      typeof b === 'string' &&
      typeof a === 'string' &&
      OPAQUE_FINANCE_JARGON_RE.test(b) &&
      !PLAIN_FINANCE_ACTION_RE.test(b) &&
      PLAIN_FINANCE_ACTION_RE.test(a),
  },
  {
    patternKey: 'compress_verbose_subheading',
    kind: 'length_heuristic',
    matchedConfirmedRuleIds: ['rule-concise-short-subheadings'],
    statement: '소제목의 긴 설명·질문 꼬리를 덜어내고 핵심 주제와 숫자 중심 초단문 명사구로 압축한다.',
    inferredReason: '긴 설명형 소제목을 핵심 명사구로 압축함.',
    test: (b, a, axis) =>
      axis === 'subheadings' &&
      typeof b === 'string' &&
      typeof a === 'string' &&
      b.length >= 16 &&
      a.length <= Math.floor(b.length * 0.72),
  },
  {
    patternKey: 'tighten_concise_prose',
    kind: 'length_heuristic',
    matchedConfirmedRuleIds: ['rule-short-plain-sentences', 'rule-summary-concise-rhythm'],
    statement: '장황한 연결절과 군더더기를 덜어내고 짧은 문장 호흡으로 압축한다.',
    inferredReason: '군더더기 수식과 긴 절을 줄여 짧은 호흡으로 압축함.',
    test: (b, a, axis) =>
      (axis === 'summary' || axis === 'body_style') &&
      typeof b === 'string' &&
      typeof a === 'string' &&
      b.length >= 28 &&
      a.length >= 8 &&
      a.length <= Math.floor(b.length * 0.78),
  },
];
