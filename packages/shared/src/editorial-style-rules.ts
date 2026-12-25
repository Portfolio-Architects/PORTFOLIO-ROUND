export interface SanitizedTitleResult {
  text: string;
  cleaned: boolean;
  issues: string[];
}

export type EditorialStyleRuleId =
  | 'decorative_punctuation'
  | 'comma_newsletter_formula'
  | 'title_nominal_or_reason_tail'
  | 'title_tried_ending'
  | 'preview_or_translation_slop'
  | 'grandiose_column_cliche'
  | 'abstract_twist_transition'
  | 'report_jargon_or_forced_slang'
  | 'redundant_stat_padding_or_cushion'
  | 'first_person_memoir_opener'
  | 'self_ref_opener'
  | 'formulaic_summary_tail'
  | 'diary_soliloquy_or_summary_connector'
  | 'raw_markdown_leak'
  | 'colloquial_table_header';

export interface EditorialStyleViolation {
  ruleId: EditorialStyleRuleId;
  field: string;
  severity: 'high' | 'medium' | 'low';
  penalty: number;
  message: string;
  excerpt: string;
}

export interface EditorialStyleAuditInput {
  title: string;
  titleSuggestions?: readonly string[];
  subheadings?: readonly string[];
  issueTitle?: string;
  issueSummary?: string;
  summary?: string;
  sourceFactSummary?: string;
  surfaceNews?: string;
  hiddenMechanism?: string;
  secondOrderImpact?: string;
  counterScenario?: string;
  bodyPlainText?: string;
  rawBodyForOpenerCheck?: string;
  factBullets?: readonly string[];
  biasQuestions?: readonly string[];
  checkpointCandidates?: readonly string[];
  tableHeaders?: readonly string[];
}

export interface EditorialStyleAudit {
  passed: boolean;
  penalty: number;
  highSeverityCount: number;
  violations: EditorialStyleViolation[];
}

export const REPETITIVE_TRIED_ENDING_RE = /(?:해봤다|찾아봤다|정리해봤다|따져봤다|살펴봤다)[.!?]?$/;
export const AI_PREVIEW_SLOP_RE =
  /(?:짚어본다|살펴본다|알아본다|따져본다|짚어보자|살펴보자|알아보자)(?:[.!?]|\s|$)/;
export const TRANSLATED_REAL_EMPHASIS_RE =
  /(?:진짜|정말)\s*(?:이유|다른\s*점|원인|배경|핵심|중요한)|지금\s*서\s*있는\s*위치|숫자를\s*따라가\s*봤다|[이가]\s*먼저다(?:[.!?]|\s|$)/;
export const GRANDIOSE_COLUMN_CLICHE_RE =
  /(?:공식이\s*(?:깨졌|무너졌|흔들린)|신호로\s*(?:보인다|읽힌다|해석된다)|신호탄|판도가\s*바뀌|게임의\s*룰|표정[은이]\s*(?:다르|엇갈린)|(?:최저치|최고치|최대치)를\s*갈아치|희비가\s*엇갈)/;
export const COMMA_NEWSLETTER_FORMULA_RE =
  /,\s*지금\s+.+(?:에서\s*(?:벌어지는\s*일|무슨\s*일이)|[이가]\s*(?:주목받는|긴장하는|흔들리는)\s*이유|[이가]\s*주목하는\s*곳)/;
export const TITLE_REASON_OR_NOMINAL_TAIL_RE =
  /(?:[가-힣]+\s+이유|\s+(?:구조|의미|정리|현황|배경|전망))[.!?]?$/;
export const ABSTRACT_TWIST_TRANSITION_RE =
  /(?:그런데\s*이번엔\s*계산이\s*달라졌|여기서부터\s*이야기가\s*달라진다|이유가\s*바로\s*드러난다)/;
export const REPORT_JARGON_RE =
  /(?:촉발|역설적|협상력\s*제고|수급\s*상황|부각(?:되|돼|됐|된|될|됨|하|한|할|했|해)|심화(?:되|돼|됐|된|될|됨|하|한|할|했|해)|(?:병목|갈등|격차|우려)\s*심화)/;
export const FORCED_SLANG_RE =
  /(?:뽑아내(?:다|고|는|며|면|지|서|야|어)|뽑아낸|뽑아냈|뽑아낼|남는\s*장사|차오르(?:다|는|고|며|면|니)|차오른|차올랐|차올라|차오를)/;
export const REDUNDANT_PADDING_RE =
  /(?:수준으로\s*사실상|사실상\s*(?:풀가동|포화|만선|독점)\s*상태다|수준으로\s*(?:풀가동|포화)\s*상태다|신규\s*증설을\s*늘리|(?:금리표|수치|숫자|지표|차트|실적|표)[을를]?\s*(?:나란히\s*)?놓고\s*보면|(?:수출|호황|붐|열풍|특수|상승세|흐름|물결|기세)[을를]\s*타고)/;
export const FIRST_PERSON_MEMOIR_OPENER_RE =
  /(?:(?:기사|뉴스|공시|리포트)[을를]\s*보고\s*처음(?:엔|에는)|기억이\s*먼저\s*떠오른|처음(?:엔|에는)\s*(?:좀\s*)?의아했)/;
export const SELF_REF_OPENER_RE =
  /(?:^|\r?\n\s*)(?:\[[^\]\r\n]{2,80}\]\(\/briefings\/[^)\s]+\)[^.!?\n]{0,40}에서\s*(?:보듯|짚은|다룬)|(?:이전\s*글|지난\s*글|\d{1,2}월\s*\d{1,2}일\s*글)에서\s*(?:보듯|짚은|다룬))/;
export const FORMULAIC_SUMMARY_TAIL_RE =
  /(?:숫자로|구간별로|기준으로|대응을|밸류체인을)\s*비교했다\.?$/;
export const DIARY_SOLILOQUY_RE =
  /(?:(?:보려고|보려|살펴보려|지켜보려|챙겨보려)\s*한다|(?:할|볼|챙겨볼|지켜볼)\s*(?:생각|계획|예정)이다)(?:[.!?]|\s|$)/;
export const SUMMARY_CONNECTOR_OPEN_RE =
  /(?:^|[.!?]\s+|\r?\n\s*)(?:결국|요컨대|정리하자면|무엇보다)(?:[\s,]|$)/;
export const DANGLING_CHECK_ENDING_RE = /[가-힣]+(?:는지|은지|인지)\.?$/;
export const RAW_MARKDOWN_LEAK_RE = /\*\*|==|~~/;
export const ASCII_EM_DASH_RE = /(?:^|\s)--(?:\s|$)/;
export const COLLOQUIAL_TABLE_HEADER_RE = /^(?:지금\s*분위기|한줄\s*요약|요즘\s*분위기)$/;

const EXCHANGE_PREFIX_RE =
  /\b(?:NYSE_ARCA|NYSE|NASDAQ|AMEX|KRX|KOSDAQ|TSE|TYO|TWSE|TPEX|HKEX|SZSE|SSE|EURONEXT|TADAWUL|LSE|XETR|XETRA|TSX|OMX)$/;
const CANONICAL_TICKER_AFTER_COLON_RE = /^[A-Z0-9]{1,8}(?:[.-][A-Z0-9]{1,2})?(?![A-Za-z0-9])/;
const SINGLE_QUOTE_EMPHASIS_RE = /(?<![A-Za-z0-9])['‘][^'’\r\n]{1,30}['’]/;
const SINGLE_QUOTE_EMPHASIS_GLOBAL_RE = /(?<![A-Za-z0-9])['‘]([^'’\r\n]{1,30})['’]/g;

function sliceUtf16SafeLocal(input: string, maxLen: number): string {
  if (typeof input !== 'string' || !Number.isFinite(maxLen) || maxLen <= 0) return '';
  const limit = Math.floor(maxLen);
  if (input.length <= limit) return input;
  const lastCode = input.charCodeAt(limit - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    return input.slice(0, limit - 1);
  }
  return input.slice(0, limit);
}

function stripForbiddenColons(input: string): string {
  return input.replace(/\s*:\s*/g, (match, offset: number, full: string) => {
    if (
      match === ':' &&
      offset > 0 &&
      /\d/.test(full[offset - 1] ?? '') &&
      /\d/.test(full[offset + 1] ?? '')
    ) {
      return match;
    }
    if (
      match === ':' &&
      EXCHANGE_PREFIX_RE.test(full.slice(0, offset)) &&
      CANONICAL_TICKER_AFTER_COLON_RE.test(full.slice(offset + 1))
    ) {
      return match;
    }
    return ' ';
  });
}

export function hasForbiddenColon(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return stripForbiddenColons(input) !== input;
}

export function hasDecorativePunctuation(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return (
    /[—–·•]/.test(input) ||
    ASCII_EM_DASH_RE.test(input) ||
    SINGLE_QUOTE_EMPHASIS_RE.test(input) ||
    hasForbiddenColon(input)
  );
}

export function hasTitleReasonOrTriedTail(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return TITLE_REASON_OR_NOMINAL_TAIL_RE.test(input) || REPETITIVE_TRIED_ENDING_RE.test(input);
}

export function hasPreviewOrTranslationSlop(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return AI_PREVIEW_SLOP_RE.test(input) || TRANSLATED_REAL_EMPHASIS_RE.test(input);
}

export function hasClicheOrReportJargon(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return (
    GRANDIOSE_COLUMN_CLICHE_RE.test(input) ||
    REPORT_JARGON_RE.test(input) ||
    FORCED_SLANG_RE.test(input)
  );
}

export function hasSoliloquyOrSummaryConnector(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return DIARY_SOLILOQUY_RE.test(input) || SUMMARY_CONNECTOR_OPEN_RE.test(input);
}

export function hasRedundantStatPadding(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return REDUNDANT_PADDING_RE.test(input);
}

export function hasFirstPersonMemoirOpener(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return FIRST_PERSON_MEMOIR_OPENER_RE.test(input);
}

export function hasSelfRefOpener(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return SELF_REF_OPENER_RE.test(input);
}

export function hasFormulaicSummaryTail(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return FORMULAIC_SUMMARY_TAIL_RE.test(input.trim());
}

export function hasCommaNewsletterFormula(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return COMMA_NEWSLETTER_FORMULA_RE.test(input);
}

export function hasAbstractTwistTransition(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return ABSTRACT_TWIST_TRANSITION_RE.test(input);
}

export function hasRawMarkdownLeak(input: string): boolean {
  if (typeof input !== 'string' || !input) return false;
  return RAW_MARKDOWN_LEAK_RE.test(input);
}

function clipExcerpt(text: string, maxLen = 80): string {
  if (typeof text !== 'string') return '';
  const limit = Number.isFinite(maxLen) ? Math.max(2, Math.floor(maxLen)) : 80;
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > limit ? `${sliceUtf16SafeLocal(flat, limit - 1).trimEnd()}…` : flat;
}

/**
 * Extracts H2/H3 markdown subheadings outside fenced code blocks for title-level AGENTS.md checks.
 */
export function extractMarkdownSubheadings(markdown: string): string[] {
  if (typeof markdown !== 'string' || !markdown) return [];
  const headings: string[] = [];
  let activeFenceChar: string | null = null;
  let activeFenceLen = 0;
  for (const rawLine of markdown.split(/\r\n?|\n/)) {
    const trimmed = rawLine.trim();
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fenceMatch) {
      const marker = fenceMatch[1]!;
      const ch = marker[0]!;
      if (!activeFenceChar) {
        activeFenceChar = ch;
        activeFenceLen = marker.length;
      } else if (activeFenceChar === ch && marker.length >= activeFenceLen && trimmed === marker) {
        activeFenceChar = null;
        activeFenceLen = 0;
      }
      continue;
    }
    if (activeFenceChar) continue;
    const hMatch = /^#{2,3}\s+(.+?)\s*#*$/.exec(trimmed);
    if (hMatch?.[1]) {
      headings.push(hMatch[1].trim());
    }
  }
  return headings;
}

/**
 * Strips forbidden AI-slop punctuation from Korean draft titles & title suggestions
 * per workspace `AGENTS.md`: em/en-dashes, middle-dot chains, colon splits, and single-quoted buzzwords.
 */
export function sanitizeEditorialTitle(rawTitle: string): SanitizedTitleResult {
  if (typeof rawTitle !== 'string') return { text: '', cleaned: false, issues: [] };
  const original = rawTitle.trim();
  if (!original) return { text: '', cleaned: false, issues: [] };

  const issues: string[] = [];
  let next = original;

  if (/[—–]/.test(next) || ASCII_EM_DASH_RE.test(next)) {
    issues.push('긴 대시 제거');
    next = next
      .replace(/(\d)[–](\d)/g, '$1-$2')
      .replace(/\s*[—–]\s*/g, ' ')
      .replace(/\s+--\s+/g, ' ')
      .replace(/^--\s+|\s+--$/g, '');
  }

  if (SINGLE_QUOTE_EMPHASIS_RE.test(next)) {
    issues.push('작은따옴표 강조 제거');
    next = next.replace(SINGLE_QUOTE_EMPHASIS_GLOBAL_RE, '$1');
  }

  if (/[·•]/.test(next)) {
    issues.push('가운뎃점 나열 정리');
    next = next.replace(/\s*[·•]\s*/g, ' ');
  }

  if (hasForbiddenColon(next)) {
    issues.push('콜론 분절 제거');
    next = stripForbiddenColons(next);
  }

  next = next.replace(/\s{2,}/g, ' ').trim();
  if (next.length < 4) {
    return { text: original, cleaned: false, issues: [] };
  }

  return {
    text: next,
    cleaned: next !== original,
    issues,
  };
}

export function enforceEditorialTitleStyle(
  rawTitle: string,
  rawSuggestions: readonly string[],
  warnings: string[],
): { title: string; titleSuggestions: string[] } {
  const safeWarnings = Array.isArray(warnings) ? warnings : [];
  const safeRawTitle = typeof rawTitle === 'string' ? rawTitle : '';
  const safeSuggestions: readonly string[] = Array.isArray(rawSuggestions) ? rawSuggestions : [];
  const mainRes = sanitizeEditorialTitle(safeRawTitle);
  if (mainRes.cleaned) {
    safeWarnings.push(`AI 문체 기호 자동 정리(제목): ${mainRes.issues.join(', ')}`);
  }

  const seen = new Set<string>();
  const cleanedSuggestions: string[] = [];
  let cleanedSuggestionCount = 0;

  for (const s of safeSuggestions) {
    const res = sanitizeEditorialTitle(s);
    if (!res.text) continue;
    if (res.cleaned) cleanedSuggestionCount += 1;
    const dedupeKey = res.text.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    cleanedSuggestions.push(res.text);
  }

  if (cleanedSuggestionCount > 0) {
    safeWarnings.push(`AI 문체 기호 자동 정리(제목 후보 ${cleanedSuggestionCount}건)`);
  }

  if (
    cleanedSuggestions.length >= 2 &&
    cleanedSuggestions.every((s) => REPETITIVE_TRIED_ENDING_RE.test(s))
  ) {
    safeWarnings.push("제목 후보가 모두 '~해봤다' 어미로 반복됨 — 다양한 어투 점검 권장");
  }

  const allCheckedTitles = [mainRes.text || safeRawTitle.trim(), ...cleanedSuggestions].filter(Boolean);
  if (allCheckedTitles.some((t) => AI_PREVIEW_SLOP_RE.test(t) || TRANSLATED_REAL_EMPHASIS_RE.test(t))) {
    safeWarnings.push("제목·후보에 AI 예고체('~짚어본다/살펴본다') 또는 번역투 강조어('진짜 이유/다른 점') 감지");
  }
  if (allCheckedTitles.some((t) => GRANDIOSE_COLUMN_CLICHE_RE.test(t))) {
    safeWarnings.push("제목·후보에 거창한 칼럼 상투어('공식이 깨졌다/신호탄/판도가 바뀌었다') 감지");
  }

  return {
    title: mainRes.text || safeRawTitle.trim(),
    titleSuggestions: cleanedSuggestions,
  };
}

/**
 * Shared SSOT AGENTS.md editorial style auditor consumed by both Engine B (`packages/pipeline`)
 * and Engine A (`apps/web/src/lib/engine-a-publish-gate.ts`).
 */
export function auditEditorialStyle(input: EditorialStyleAuditInput): EditorialStyleAudit {
  if (!input || typeof input !== 'object') {
    return { passed: true, penalty: 0, highSeverityCount: 0, violations: [] };
  }
  const violations: EditorialStyleViolation[] = [];
  const push = (
    ruleId: EditorialStyleRuleId,
    field: string,
    severity: 'high' | 'medium' | 'low',
    penalty: number,
    message: string,
    text: string,
  ) => {
    violations.push({
      ruleId,
      field,
      severity,
      penalty,
      message,
      excerpt: clipExcerpt(text),
    });
  };

  const safeStr = (val: unknown): string => (typeof val === 'string' ? val : '');
  const safeArr = (val: unknown): readonly string[] => (Array.isArray(val) ? val : []);

  const titleFields: Array<{
    field: string;
    text: string;
    isPrimaryTitle?: boolean;
    isIssueTitle?: boolean;
  }> = [
    { field: 'title', text: safeStr(input.title), isPrimaryTitle: true },
    ...safeArr(input.titleSuggestions).map((t, i) => ({
      field: `titleSuggestions[${i}]`,
      text: safeStr(t),
    })),
    ...safeArr(input.subheadings).map((t, i) => ({
      field: `subheadings[${i}]`,
      text: safeStr(t),
    })),
    ...(typeof input.issueTitle === 'string' && input.issueTitle
      ? [{ field: 'issueNode.title', text: input.issueTitle, isIssueTitle: true }]
      : []),
  ];

  for (const tf of titleFields) {
    const t = tf.text.trim();
    if (!t) continue;

    if (hasDecorativePunctuation(t)) {
      push(
        'decorative_punctuation',
        tf.field,
        'high',
        3,
        '제목/소제목에 금지된 장식 기호(—, :, ·, 작은따옴표 강조) 포함',
        t,
      );
    }
    if (COMMA_NEWSLETTER_FORMULA_RE.test(t)) {
      push('comma_newsletter_formula', tf.field, 'high', 3, '쉼표 뉴스레터 공식 문형 감지', t);
    }
    if ((tf.isPrimaryTitle || tf.isIssueTitle) && TITLE_REASON_OR_NOMINAL_TAIL_RE.test(t)) {
      push(
        'title_nominal_or_reason_tail',
        tf.field,
        'medium',
        2,
        "제목·이슈명에 습관적 '~한 이유' 또는 명사형 끝맺음(~구조/~의미/~현황/~전망) 감지",
        t,
      );
    }
    if (tf.isPrimaryTitle && REPETITIVE_TRIED_ENDING_RE.test(t)) {
      push('title_tried_ending', tf.field, 'low', 1, "대표 제목에 '~해봤다/찾아봤다' 어미 사용", t);
    }
    if (AI_PREVIEW_SLOP_RE.test(t) || TRANSLATED_REAL_EMPHASIS_RE.test(t)) {
      push(
        'preview_or_translation_slop',
        tf.field,
        'high',
        3,
        "AI 예고체('~짚어본다/살펴본다') 또는 영어 직역 표현 감지",
        t,
      );
    }
    if (GRANDIOSE_COLUMN_CLICHE_RE.test(t)) {
      push(
        'grandiose_column_cliche',
        tf.field,
        'high',
        3,
        '거창한 칼럼 상투어 또는 경제 기사 관용 동사 감지',
        t,
      );
    }
    if (REPORT_JARGON_RE.test(t) || FORCED_SLANG_RE.test(t)) {
      push(
        'report_jargon_or_forced_slang',
        tf.field,
        'medium',
        2,
        '제목·이슈명에 딱딱한 보고서 상투어 또는 억지 구어체 감지',
        t,
      );
    }
    if (RAW_MARKDOWN_LEAK_RE.test(t)) {
      push('raw_markdown_leak', tf.field, 'high', 4, '원시 마크다운 기호(**, ==, ~~) 노출', t);
    }
  }

  const proseFields: Array<{
    field: string;
    text: string;
    allowDanglingCheck?: boolean;
    checkSummaryTail?: boolean;
    skipRawMarkdown?: boolean;
  }> = [
    ...(typeof input.summary === 'string' && input.summary
      ? [{ field: 'summary', text: input.summary, checkSummaryTail: true }]
      : []),
    ...(typeof input.sourceFactSummary === 'string' && input.sourceFactSummary
      ? [{ field: 'sourceFactSummary', text: input.sourceFactSummary, checkSummaryTail: true }]
      : []),
    ...(typeof input.surfaceNews === 'string' && input.surfaceNews
      ? [{ field: 'surfaceNews', text: input.surfaceNews }]
      : []),
    ...(typeof input.hiddenMechanism === 'string' && input.hiddenMechanism
      ? [{ field: 'hiddenMechanism', text: input.hiddenMechanism }]
      : []),
    ...(typeof input.secondOrderImpact === 'string' && input.secondOrderImpact
      ? [{ field: 'secondOrderImpact', text: input.secondOrderImpact }]
      : []),
    ...(typeof input.counterScenario === 'string' && input.counterScenario
      ? [{ field: 'counterScenario', text: input.counterScenario }]
      : []),
    ...(typeof input.issueSummary === 'string' && input.issueSummary
      ? [{ field: 'issueNode.summary', text: input.issueSummary, checkSummaryTail: true }]
      : []),
    ...(typeof input.bodyPlainText === 'string' && input.bodyPlainText
      ? [{ field: 'bodyMarkdown', text: input.bodyPlainText, skipRawMarkdown: true }]
      : []),
    ...safeArr(input.factBullets).map((t, i) => ({ field: `factBullets[${i}]`, text: safeStr(t) })),
    ...safeArr(input.biasQuestions).map((t, i) => ({
      field: `biasQuestions[${i}]`,
      text: safeStr(t),
      allowDanglingCheck: true,
    })),
    ...safeArr(input.checkpointCandidates).map((t, i) => ({
      field: `checkpointCandidates[${i}]`,
      text: safeStr(t),
      allowDanglingCheck: true,
    })),
  ];

  let bodySelfRefFlagged = false;
  for (const pf of proseFields) {
    const t = pf.text.trim();
    if (!t) continue;

    if (!pf.skipRawMarkdown && RAW_MARKDOWN_LEAK_RE.test(t)) {
      push('raw_markdown_leak', pf.field, 'high', 4, '원시 마크다운 강조 기호(**, ==, ~~) 노출', t);
    }
    if (pf.checkSummaryTail && FORMULAIC_SUMMARY_TAIL_RE.test(t)) {
      push(
        'formulaic_summary_tail',
        pf.field,
        'medium',
        2,
        "부제·요약문 끝의 기계적 비교 꼬리('~를 숫자로/구간별로 비교했다') 감지",
        t,
      );
    }
    if (AI_PREVIEW_SLOP_RE.test(t) || TRANSLATED_REAL_EMPHASIS_RE.test(t)) {
      push(
        'preview_or_translation_slop',
        pf.field,
        'high',
        3,
        '목차 예고체 또는 영어 번역투 표현 감지',
        t,
      );
    }
    if (GRANDIOSE_COLUMN_CLICHE_RE.test(t)) {
      push(
        'grandiose_column_cliche',
        pf.field,
        'high',
        3,
        '거창한 칼럼 비유 또는 경제 기사 관용 동사 감지',
        t,
      );
    }
    if (ABSTRACT_TWIST_TRANSITION_RE.test(t)) {
      push(
        'abstract_twist_transition',
        pf.field,
        'medium',
        2,
        '추상적 반전 전환문 또는 해설 예고 표현 감지',
        t,
      );
    }
    if (REPORT_JARGON_RE.test(t) || FORCED_SLANG_RE.test(t)) {
      push(
        'report_jargon_or_forced_slang',
        pf.field,
        'medium',
        2,
        '딱딱한 보고서 상투어 또는 억지 구어체 비유 감지',
        t,
      );
    }
    if (REDUNDANT_PADDING_RE.test(t)) {
      push(
        'redundant_stat_padding_or_cushion',
        pf.field,
        'medium',
        2,
        '숫자 뒤 겹말·완충어, 도입 쿠션 또는 은유 비유 감지',
        t,
      );
    }
    if (FIRST_PERSON_MEMOIR_OPENER_RE.test(t)) {
      push(
        'first_person_memoir_opener',
        pf.field,
        'medium',
        2,
        '1인칭 감상·회고 도입부 감지 — 핵심 팩트·숫자로 바로 시작 권장',
        t,
      );
    }
    if (SELF_REF_OPENER_RE.test(t)) {
      if (pf.field === 'bodyMarkdown') bodySelfRefFlagged = true;
      push(
        'self_ref_opener',
        pf.field,
        'medium',
        2,
        '이전 글 자가 참조 도입 쿠션 감지 — 첫 문장부터 핵심 사건·숫자로 바로 시작 권장',
        t,
      );
    }
    if (
      DIARY_SOLILOQUY_RE.test(t) ||
      SUMMARY_CONNECTOR_OPEN_RE.test(t) ||
      (!pf.allowDanglingCheck && DANGLING_CHECK_ENDING_RE.test(t))
    ) {
      push(
        'diary_soliloquy_or_summary_connector',
        pf.field,
        'high',
        3,
        '일기장 독백 어미, 첫머리 요약 접속사(결국/요컨대/정리하자면/무엇보다) 또는 미완결 불릿 감지',
        t,
      );
    }
  }

  if (
    !bodySelfRefFlagged &&
    typeof input.rawBodyForOpenerCheck === 'string' &&
    SELF_REF_OPENER_RE.test(input.rawBodyForOpenerCheck)
  ) {
    push(
      'self_ref_opener',
      'bodyMarkdown',
      'medium',
      2,
      '이전 글 내부링크 자가 참조 도입 쿠션 감지 — 첫 문장부터 핵심 사건·숫자로 바로 시작 권장',
      input.rawBodyForOpenerCheck,
    );
  }

  for (const [idx, rawHeader] of safeArr(input.tableHeaders).entries()) {
    const header = safeStr(rawHeader);
    if (header && COLLOQUIAL_TABLE_HEADER_RE.test(header.trim())) {
      push(
        'colloquial_table_header',
        `comparisonTableDraft.headers[${idx}]`,
        'low',
        1,
        '비교표 헤더에 억지 구어체 대신 최소 명사 사용 권장',
        header,
      );
    }
  }

  const penalty = violations.reduce((sum, v) => sum + v.penalty, 0);
  const highSeverityCount = violations.filter((v) => v.severity === 'high').length;
  return {
    passed: highSeverityCount === 0 && penalty <= 2,
    penalty,
    highSeverityCount,
    violations,
  };
}
