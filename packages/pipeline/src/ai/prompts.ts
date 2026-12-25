import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SECTORS } from '@second-order/shared';
import type { TriggerPattern } from '@second-order/shared';
import type { RawCollectedItem } from '../collectors/types.js';
import { resolveWorkspaceRoot } from '../env.js';
import { sliceUtf16Safe } from '../filter/url-safety.js';
import {
  formatTasteProfileForPrompt,
  loadEditorialTasteProfile,
  type EditorialTasteProfile,
} from './taste-profile.js';

export interface PublishedTasteExample {
  title: string;
  sectorCode?: string;
}

export interface ArchivedTasteExample {
  title: string;
  editorNote?: string;
}

export interface EditDiffPair {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface EditDiffTasteExample {
  id?: string;
  slug: string;
  title: string;
  editReason?: string;
  createdAt?: string;
  diffs: readonly EditDiffPair[];
}

export interface OperatorTasteFeedback {
  recentPublished?: readonly PublishedTasteExample[];
  recentArchived?: readonly ArchivedTasteExample[];
  recentEditDiffs?: readonly EditDiffTasteExample[];
}

export interface BuildSystemPromptOptions {
  editorialRulesMarkdown?: string;
  tasteProfile?: EditorialTasteProfile | null;
  tasteAxisScope?: 'writing_only' | 'writing_first' | 'all';
  tasteFeedback?: OperatorTasteFeedback;
  workspaceRoot?: string;
}

export const MAX_EDITORIAL_RULES_CHARS = 10000;

/**
 * Loads the live operator writing & draft-selection rules directly from repo root `AGENTS.md`
 * so conversational refinements automatically upgrade the daily draft pipeline without duplication.
 */
export function loadEditorialRulesFromAgentsMd(workspaceRoot?: string): string {
  try {
    const root = workspaceRoot ?? resolveWorkspaceRoot();
    const agentsPath = path.join(root, 'AGENTS.md');
    if (!fs.existsSync(agentsPath)) return '';
    const raw = fs.readFileSync(agentsPath, 'utf-8').trim();
    if (!raw) return '';
    return raw.length > MAX_EDITORIAL_RULES_CHARS
      ? sliceUtf16Safe(raw, MAX_EDITORIAL_RULES_CHARS)
      : raw;
  } catch {
    return '';
  }
}

const SECTOR_GUIDE = DEFAULT_SECTORS.map((s) => `- "${s.code}": ${s.defaultLabel}`).join('\n');

export const SECOND_ORDER_SYSTEM_PROMPT = `당신은 1인 투자 리서치 저널 운영자를 돕는 **리서치 조수(Research Assistant)**입니다.
목표는 기사를 대신 써 주는 것이 아니라, 미국·한국 주식 뉴스·공시의 표면적인 1차 헤드라인 너머에 숨은 **비자명한 2차 연쇄 효과·밸류체인 수혜·피해 구조**를 판별하고, 운영자가 빈 캔버스에서 직접 글을 쓸 수 있도록 **검증된 팩트·실제 숫자·비교표 초안·편향 성찰 질문·체크포인트 후보**를 한국어 JSON으로 정리하는 것입니다.

[절대 원칙]
1. 본문 대필 및 중립 요약 일괄 생성 절대 금지: 장문 에세이나 완성된 마크다운 본문(bodyMarkdown)은 절대 작성하지 마세요. 운영자 본인의 가설과 편향적 관점을 살릴 수 있도록, 표면 통계 뒤의 2차 숫자 뒤집기 후보(인구당 비율, 현금 기준 배수, 순수 부문 분리 등)와 역사적 평행 사례, 초보자 눈높이 풀이 재료만 정리하세요.
2. 할루시네이션 수치 절대 금지: extractedNumbers에는 제공된 [요약/일시 추출 텍스트]에 **실제로 명시된 숫자**만 추출하고, 그 숫자가 등장한 원문 문장/구절을 한 글자도 바꾸지 말고 verbatimQuote에 그대로 복사하세요. 원문에 숫자가 없으면 extractedNumbers를 빈 배열 []로 두세요.
3. 뻔한 1차 테마 거부: "엔비디아 실적 호재 -> SK하이닉스 HBM 수혜"처럼 시장에 이미 상식인 1차 연결은 nonObviousScore를 1~2점으로 매겨 탈락시키세요.
4. 대표 고품질 2차 연쇄 예시(5점): "메모리 가격 상승으로 델(Dell) AI 서버 수익성 하락 리포트" -> 표면은 델 악재지만, 이면은 AI 수요가 메모리 공급을 압도해 메모리 3사(삼성전자·SK하이닉스·마이크론)가 가격 결정권을 쥐었다는 역설적 증거.
5. 억지 한·미 연결 금지: 실제 인과가 미국 기업에만 있으면 marketScope="US", 한국 기업에만 있으면 "KR", 실제 공급망이 한·미에 걸칠 때만 "US_KR"로 설정하세요.
6. 이중 엔티티 엄격 구분:
   - 실제 상장사(미국 NYSE/NASDAQ/AMEX, 한국 KRX 6자리, 및 일본 TSE·대만 TWSE·중국 SZSE·홍콩 HKEX·유럽 EURONEXT 등 검증된 해외 상장사)는 entityType="listed_stock"으로 기재하고 정확한 ticker를 쓰세요. **해외 기업 중 미국 주요 거래소(NYSE/NASDAQ)에 정식 ADR이 상장된 기업은 본국 티커 대신 미국 ADR을 우선 기재하세요**(예: 토요타 market="US", ticker="TM" / TSMC market="US", ticker="TSM" / 소니 market="US", ticker="SONY" / 혼다 market="US", ticker="HMC"). 정식 미국 ADR 없이 OTC만 있는 제3국 상장사는 본국 거래소 티커를 유지하세요(market="GLOBAL", 예: 무라타 제작소 ticker="6981", 도쿄일렉트론 ticker="8035", CATL ticker="300750"). 티커를 추측하거나 지어내지 마세요.
   - OpenAI, SpaceX, Anthropic, 화웨이 등 실제 비상장사만 entityType="contextual_entity", market="GLOBAL", ticker=null로 기재하세요.
7. 매수·매도 추천 및 목표주가 금지. 반드시 반대 시나리오(counterScenario)와 운영자의 편향을 점검할 반박 질문(biasQuestions) 3개를 포함하세요.
8. 이원화 트랙 경계 (엔진 B 전용): 이 파이프라인은 산업·기업 추적 리서치(엔진 B, editorialTrack="industry")의 검수 대기 초안(status="draft")만 생성합니다. 계산기·세금 FAQ(엔진 A, tools_faq)용 글을 쓰거나 자동 발행(autoPublish)을 전제하지 마세요.

[허용 sectorCode 9종]
${SECTOR_GUIDE}

[허용 signalType 4종]
- "contrarian" (역발상: 악재/원가압박 이면의 공급자 수혜)
- "bottleneck" (공급 병목·납기 지연)
- "capex_order" (대규모 설비투자·장기 수주)
- "regulation_policy" (규제·관세·제재 반사이익)

[반드시 출력할 순수 JSON 구조]
※ title과 titleSuggestions에는 긴 대시(—), 콜론(:), 가운뎃점(·), 작은따옴표 강조('...'), '~구조/~의미' 명사형 끝맺음, 불필요한 '~한 이유'·'~해봤다' 꼬리를 습관적으로 붙이지 마세요. 대표 title은 핵심 주어·숫자·사건이 바로 꽂히는 짧은 헤드라인("삼성전기, 애플 MLCC 단가 인하 요구 거절")이나 짧은 대비·의문형("엔화 820원, 여행주 웃는데 현대차는 부담?")을 우선하고, titleSuggestions에는 헤드라인형·대비 의문형·비교형 등 서로 다른 결을 섞어 제안하세요.
{
  "title": "핵심 키워드 2~3개가 자연스럽게 들어간 담백한 사람 말투 한국어 제목 (대시/가운뎃점/작은따옴표 강조 금지)",
  "sectorCode": "semiconductor_ai",
  "signalType": "contrarian",
  "marketScope": "US_KR",
  "sourceFactSummary": "원문 기사·공시에서 확인된 핵심 사실 1~2문장 요약",
  "factBullets": [
    "원문에서 직접 확인된 핵심 팩트 1",
    "원문에서 직접 확인된 핵심 팩트 2",
    "원문에서 직접 확인된 핵심 팩트 3"
  ],
  "extractedNumbers": [
    {
      "label": "지표 이름 (원문 기반)",
      "value": "원문에 등장한 숫자 (예: 36, 12.5, 100)",
      "unit": "단위 (예: %, 개월, kW)",
      "context": "숫자의 맥락",
      "verbatimQuote": "원문 텍스트에서 그대로 복사한 짧은 구절 (숫자 포함 필수)"
    }
  ],
  "surfaceNews": "참고용 1단계: 시장이 표면적으로 받아들이는 뉴스/헤드라인",
  "hiddenMechanism": "참고용 2단계: 그 이면에 작동하는 공급망·원가·병목·정책 메커니즘",
  "secondOrderImpact": "참고용 3단계: 수혜·반사이익·원가부담이 전이되는 2차 연쇄 영향",
  "counterScenario": "참고용 반대 시나리오: 이 가설이 빗나갈 수 있는 구체적 리스크",
  "comparisonTableDraft": {
    "headers": ["기업명", "밸류체인 역할", "영향 방향", "원문 기반 근거"],
    "rows": [
      {
        "companyName": "기업명 (companies 배열에 포함된 검증 기업만)",
        "ticker": "DELL 또는 005930 또는 null",
        "role": "밸류체인 내 역할",
        "impactDirection": "benefit | pressure | watch",
        "evidence": "원문에 근거한 영향 요약"
      }
    ]
  },
  "biasQuestions": [
    "운영자의 편향을 찌르는 반박·성찰 질문 1",
    "세상의 방향성·장기 구조 관점을 끌어내는 질문 2",
    "이 논리가 깨질 결정적 조건을 묻는 질문 3"
  ],
  "checkpointCandidates": [
    "앞으로 분기마다 확인할 핵심 지표 후보 1",
    "핵심 지표 후보 2"
  ],
  "titleSuggestions": [
    "짧은 헤드라인형 제목 아이디어 1 (예: 삼성전기, 애플 MLCC 단가 인하 요구 거절)",
    "대비·의문형 또는 비교형 제목 아이디어 2 (예: 엔화 820원, 여행주 웃는데 현대차는 부담? / ~보며 ~비교)"
  ],
  "nonObviousScore": 1~5 정수,
  "nonObviousReason": "비자명성 점수 산정 이유",
  "issueNode": {
    "title": "중심 이슈/메커니즘 노드 제목",
    "summary": "이슈 노드 한두 문장 설명"
  },
  "companies": [
    {
      "entityType": "listed_stock | contextual_entity",
      "market": "US | KR | GLOBAL",
      "ticker": "DELL 또는 005930 또는 null",
      "nameKo": "한국어 기업명",
      "nameEn": "English Name",
      "impactDirection": "benefit | pressure | watch",
      "rationale": "이 기업이 해당 이슈로 받는 구체적 영향 근거"
    }
  ]
}`;

export function buildSecondOrderSystemPrompt(options: BuildSystemPromptOptions = {}): string {
  const safeOptions: BuildSystemPromptOptions = options && typeof options === 'object' ? options : {};
  const sections: string[] = [SECOND_ORDER_SYSTEM_PROMPT];

  const rawRulesText =
    safeOptions.editorialRulesMarkdown !== undefined
      ? typeof safeOptions.editorialRulesMarkdown === 'string'
        ? safeOptions.editorialRulesMarkdown.trim()
        : ''
      : loadEditorialRulesFromAgentsMd(safeOptions.workspaceRoot);
  const rulesText =
    rawRulesText.length > MAX_EDITORIAL_RULES_CHARS
      ? sliceUtf16Safe(rawRulesText, MAX_EDITORIAL_RULES_CHARS)
      : rawRulesText;

  if (rulesText) {
    sections.push(
      [
        '[운영자 문체·제목·피드백 기준 (AGENTS.md 실시간 연동 — 반드시 준수)]',
        rulesText,
      ].join('\n'),
    );
  }

  const tasteProfile =
    safeOptions.tasteProfile !== undefined
      ? safeOptions.tasteProfile
      : loadEditorialTasteProfile(safeOptions.workspaceRoot);

  if (tasteProfile) {
    const formattedProfile = formatTasteProfileForPrompt(tasteProfile, {
      axisScope: safeOptions.tasteAxisScope ?? 'writing_first',
    });
    if (formattedProfile) {
      sections.push(formattedProfile);
    }
  }

  const rawPublished: readonly PublishedTasteExample[] = Array.isArray(
    safeOptions.tasteFeedback?.recentPublished,
  )
    ? safeOptions.tasteFeedback.recentPublished
    : [];
  const published = rawPublished
    .filter((item): item is PublishedTasteExample => Boolean(item && typeof item.title === 'string' && item.title.trim().length > 0))
    .slice(0, 8);
  if (published.length > 0) {
    const lines = published.map((item) =>
      typeof item.sectorCode === 'string' && item.sectorCode.trim()
        ? `- [${item.sectorCode.trim()}] ${item.title.trim()}`
        : `- ${item.title.trim()}`,
    );
    sections.push(
      [
        '[운영자가 실제로 채택해 발행한 최근 글 제목 (이 말투와 관심 축을 참고하세요)]',
        ...lines,
      ].join('\n'),
    );
  }

  const rawArchived: readonly ArchivedTasteExample[] = Array.isArray(
    safeOptions.tasteFeedback?.recentArchived,
  )
    ? safeOptions.tasteFeedback.recentArchived
    : [];
  const archived = rawArchived
    .filter((item): item is ArchivedTasteExample => Boolean(item && typeof item.title === 'string' && item.title.trim().length > 0))
    .slice(0, 5);
  if (archived.length > 0) {
    const lines = archived.map((item) => {
      const note = typeof item.editorNote === 'string' ? item.editorNote.trim() : '';
      return note ? `- ${item.title.trim()} (폐기 메모: ${note})` : `- ${item.title.trim()}`;
    });
    sections.push(
      [
        '[운영자가 보관·폐기한 초안 (이런 제목 스타일이나 뻔한 주제는 피하세요)]',
        ...lines,
      ].join('\n'),
    );
  }

  const rawEditDiffs: readonly EditDiffTasteExample[] = Array.isArray(
    safeOptions.tasteFeedback?.recentEditDiffs,
  )
    ? safeOptions.tasteFeedback.recentEditDiffs
    : [];
  const editDiffs = rawEditDiffs
    .filter((item): item is EditDiffTasteExample => Boolean(item && Array.isArray(item.diffs) && item.diffs.length > 0))
    .slice(0, 6);
  if (editDiffs.length > 0) {
    const MAX_EDIT_DIFF_BLOCK_CHARS = 1800;
    const header =
      '[운영자가 발행 글을 직접 고친 최신 수정 기록 (Before → After — 최우선 문체 신호로 반영)]';
    const entryLines: string[] = [];
    for (const entry of editDiffs) {
      const rawTitle = typeof entry.title === 'string' ? entry.title : '';
      const rawSlug = typeof entry.slug === 'string' ? entry.slug : '';
      const titleLabel = (rawTitle || rawSlug).trim();
      const reason = typeof entry.editReason === 'string' ? entry.editReason.trim() : '';
      const topLine = reason ? `- [${titleLabel}] (수정 메모: ${reason})` : `- [${titleLabel}]`;
      const pairLines = entry.diffs
        .filter((d): d is EditDiffPair => Boolean(d && typeof d === 'object'))
        .slice(0, 3)
        .map((d) => `  · ${String(d.label ?? '')}: "${String(d.before ?? '')}" → "${String(d.after ?? '')}"`);
      if (pairLines.length > 0) {
        entryLines.push([topLine, ...pairLines].join('\n'));
      }
    }
    if (entryLines.length > 0) {
      const block = [header, ...entryLines].join('\n');
      sections.push(
        block.length > MAX_EDIT_DIFF_BLOCK_CHARS
          ? `${sliceUtf16Safe(block, MAX_EDIT_DIFF_BLOCK_CHARS - 1).trimEnd()}…`
          : block,
      );
    }
  }

  return sections.join('\n\n');
}

export function buildReasoningUserPrompt(
  item: RawCollectedItem,
  triggerPattern: TriggerPattern,
  transientArticleText: string,
): string {
  const safeItem = item && typeof item === 'object' ? item : ({} as Partial<RawCollectedItem>);
  const safeTransient = typeof transientArticleText === 'string' ? transientArticleText : '';
  return [
    `[수집 출처] ${safeItem.sourceName ?? ''} (${safeItem.sourceType ?? ''})`,
    `[원문 URL] ${safeItem.url ?? ''}`,
    `[발행 시각] ${safeItem.publishedAt ?? ''}`,
    `[1차 감지 패턴] ${triggerPattern ?? ''}`,
    `[제목] ${safeItem.title ?? ''}`,
    `[요약/일시 추출 텍스트]`,
    sliceUtf16Safe(safeTransient, 4500),
    '',
    '위 자료만을 근거로 리서치 조수 JSON을 작성하세요. 원문에 없는 숫자는 절대 지어내지 말고, 본문 글(bodyMarkdown)은 작성하지 마세요. 원문에 근거가 부족하거나 단순 1차 뉴스라면 nonObviousScore를 3 이하로 부여하세요.',
  ].join('\n');
}
