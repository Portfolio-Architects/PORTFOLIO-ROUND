import type { TriggerPattern } from '@second-order/shared';
import type { RawCollectedItem } from '../collectors/types.js';
import { extractJsonString } from '../ai/llm-client.js';
import type { OperatorTasteFeedback } from '../ai/prompts.js';
import {
  formatTasteProfileForPrompt,
  type EditorialTasteProfile,
} from '../ai/taste-profile.js';
import { readResponseTextBounded } from './robots.js';
import {
  isValidGeminiModelName,
  resolvePositiveTimeoutMs,
  sliceUtf16Safe,
} from './url-safety.js';

const MAX_LITE_RERANK_BYTES = 1024 * 1024;

export interface PrefilterCandidate {
  item: RawCollectedItem;
  triggerPattern: Exclude<TriggerPattern, 'none'>;
  score: number;
  matchedSignals: string[];
}

export interface PrefilterResult {
  passed: PrefilterCandidate[];
  filteredOut: Array<{ item: RawCollectedItem; reason: string }>;
}

const UNCONDITIONAL_NOISE_PATTERNS: readonly RegExp[] = [
  /[[(](?:마감시황|장마감|뉴욕증시|특징주)[\])]/,
  /^\s*(?:특징주|마감시황|장마감)\s*[:\]]/,
  /오늘의\s*(특징주|급등주|상한가)/,
  /장중\s*(급등|급락|특징주)/,
  /커버드콜\s*etf|etf\s*고를\s*때|배당주?\s*etf\s*(?:추천|비교)|etf\s*(?:추천|비교)\s*top|single-stock\s+etfs?/i,
  /기부\s*$|희귀질환|사회공헌|인사\s*발령|부고/,
  /\b(stocks?\s+making\s+the\s+biggest\s+moves|premarket\s+movers|after-hours\s+movers)\b/i,
  /\b((?:\d+|top\s+\d+|best)\s+(?:[a-z0-9&/-]+\s+){0,4}stocks?\s+to\s+(?:buy|watch|own)|jim\s+cramer|mad\s+money|lightning\s+round)\b/i,
  /\b(mortgage\s+rates?|credit\s+card|personal\s+finance|horoscope|celebrity|prediction\s+markets?)\b/i,
];

const MARKET_RECAP_CLOSE_PATTERNS: readonly RegExp[] = [
  /코스피[^.!?\n]{0,40}(?:상승|하락|보합)\s*마감/,
  /코스닥[^.!?\n]{0,40}(?:상승|하락|보합)\s*마감/,
  /뉴욕증시[^.!?\n]{0,40}(?:상승|하락|혼조)\s*마감/,
  /\b(?:dow|s&p\s*500|nasdaq)\s+(?:closes?|ends?|finishes?)\s+(?:up|down|higher|lower|flat|mixed)\b/i,
  /환율[^.!?\n]{0,40}(?:상승|하락)\s*마감/,
  /비트코인[^.!?\n]{0,40}(?:돌파|급등|급락)/,
];

interface PatternRule {
  pattern: Exclude<TriggerPattern, 'none'>;
  weight: number;
  regex: RegExp;
  label: string;
}

const ASYMMETRIC_PRESSURE_RULES: readonly PatternRule[] = [
  // 1. Cost / Margin Pressure
  { pattern: 'cost_pressure', weight: 3, regex: /\b(margin\s+(squeeze|pressure|compression|hit|headwind)|cost\s+(pressure|surge|inflation|spike)|rising\s+.*(cost|price)s?|price\s+(hike|increase|surge)s?)\b/i, label: 'margin_cost_pressure_en' },
  { pattern: 'cost_pressure', weight: 3, regex: /(원가\s*(상승|부담|압박|급등)|마진\s*(압박|하락|둔화|축소)|수익성\s*(악화|둔화|압박)|부품\s*단가\s*(상승|인상)|판가\s*(인상|상승)|가격\s*(결정력|협상력)|납품\s*단가|납품가\s*(인상|상승|인하|협상)|단가\s*인하\s*(요구|압박|거절)|채산성\s*(부담|악화|압박|둔화)|가격\s*경쟁력\s*(약화|부담|악화))/, label: 'margin_cost_pressure_kr' },
  { pattern: 'cost_pressure', weight: 2, regex: /\b(pricing\s+power|input\s+costs?|pass\s+on\s+costs?|gross\s+margin\s+miss|downgrade.*margin|commodity\s+costs?|memory\s+prices?|wafer\s+prices?|inflation\s+pressure|energy\s+costs?|free\s+cash\s+flow\s+(turns?\s+negative|deficit|squeeze|pressure|drop))\b/i, label: 'pricing_power_en' },
  { pattern: 'cost_pressure', weight: 2, regex: /(원자재\s*(가격|급등|상승)|임금\s*(인상|합의|부담)|인건비\s*상승|전기요금\s*(인상|부담)|운임\s*(급등|상승)|단가\s*(상승|인상|압박)|환율\s*(부담|압박|역풍))/, label: 'input_cost_kr' },

  // 2. Supply Bottleneck / Lead-Time Delay
  { pattern: 'supply_bottleneck', weight: 3, regex: /\b(shortage|bottleneck|lead\s+times?|supply\s+constraint|backlog|grid\s+queue|interconnection\s+delay|capacity\s+crunch|supply\s+chain\s+(disruption|snarl|crunch|strain)|halt(s|ed)?\s+construction|production\s+(halt|cut|curtailment|stoppage))\b/i, label: 'bottleneck_en' },
  { pattern: 'supply_bottleneck', weight: 3, regex: /(공급\s*(부족|난|병목|차질|대란)|납기\s*(지연|장기화)|리드타임|병목|품귀|전력\s*(부족|인허가\s*지연|계통\s*연계|난)|도크\s*부족|생산능력\s*한계|공사\s*(중단|멈춰|지연)|가동\s*(중단|차질)|생산\s*중단|조업\s*중단|출하\s*(지연|차질|중단))/, label: 'bottleneck_kr' },
  { pattern: 'supply_bottleneck', weight: 2, regex: /\b(transformer|liquid\s+cooling|power\s+(crunch|grid|demand)|sold\s+out|allocation\s+tight|data\s+center\s+(power|cooling|buildout)|hbm\s+(supply|capacity)|packaging\s+capacity)\b/i, label: 'infra_bottleneck_en' },
  { pattern: 'supply_bottleneck', weight: 2, regex: /(AI\s*냉각|액체\s*냉각|변압기|전력망|전력\s*수요|수주\s*잔고|가동률\s*(포화|(?:9\d|100)%)|풀가동|공급망\s*(차질|재편|병목)|수급\s*(불균형|타이트))/, label: 'infra_bottleneck_kr' },

  // 3. Large CapEx / Long-Term Orders
  { pattern: 'capex_order', weight: 3, regex: /\b(capex|capital\s+(expenditure|spending)|ai\s+infrastructure\s+spending|multi-?year\s+(contract|deal|agreement)|billion\s+(?:[a-z0-9$€£¥₩,.+/-]+\s+){0,4}(?:investment|order|facility|fab|plant|data\s+center|buildout|spending)|contract\s+win|order\s+surge)\b/i, label: 'capex_order_en' },
  { pattern: 'capex_order', weight: 3, regex: /(단일판매|공급계약\s*체결|신규시설투자|시설\s*투자\s*(결정|확대|증액)|대규모\s*(수주|증설|발주|설비투자)|설비\s*투자\s*(결정|확대|증액)|장기\s*공급\s*계약|조\s*원\s*규모\s*(수주|투자|발주))/, label: 'capex_order_kr' },
  { pattern: 'capex_order', weight: 2, regex: /\b(facility\s+expansion|order\s+backlog|supply\s+agreement|manufacturing\s+capacity|fab\s+(expansion|construction)|data\s+center\s+investment|foundry\s+orders?)\b/i, label: 'disclosure_capex_en' },
  { pattern: 'capex_order', weight: 2, regex: /(공장\s*증설|라인\s*증설|신규\s*수주|장기\s*계약|투자\s*확대|설비\s*증설|수주\s*확대|발주\s*증가)/, label: 'capex_expand_kr' },
  { pattern: 'capex_order', weight: 1, regex: /\b(item\s+1\.01|material\s+definitive\s+agreement)\b/i, label: 'disclosure_item101_en' },

  // 4. Regulation / Tariffs / Sanctions
  { pattern: 'regulation_shift', weight: 3, regex: /\b(tariff|sanction|export\s+(control|ban|curb|restriction)|biosecure|anti-?dumping|subsidy\s+exclusion|supply\s+chain\s+decoupling|trade\s+(war|tension|curb|restriction)s?)\b/i, label: 'regulation_en' },
  { pattern: 'regulation_shift', weight: 3, regex: /(관세\s*(인상|부과|장벽|전쟁)|수출\s*(통제|규제|제한|금지)|제재\s*(강화|확대)|생물보안법|반덤핑|보조금\s*배제|반사이익|우회\s*공급망|탈중국|한한령)/, label: 'regulation_kr' },
  { pattern: 'regulation_shift', weight: 2, regex: /\b(antitrust|regulatory\s+(crackdown|ban|approval|hurdle)|u\.?s\.?-china\s+(trade|tech|chip)|chips?\s+act|ira\s+subsid)/i, label: 'policy_shift_en' },
  { pattern: 'regulation_shift', weight: 2, regex: /(미·?중\s*(갈등|무역|규제)|규제\s*(강화|완화|장벽)|인허가\s*(중단|취소|지연)|환경\s*규제|관세\s*우려)/, label: 'policy_shift_kr' },
];

// Industry/supply-chain context boost (+1 when paired with at least a 2-pt pressure signal or SEC Item 1.01 disclosure)
const SUPPLY_CHAIN_CONTEXT_REGEX =
  /\b(semiconductor|chip|dram|hbm|gpu|mlcc|foundry|hyperscaler|server|data\s*center|grid|power|nuclear|smr|battery|ess|cdmo|biotech|shipbuilding|defense|aerospace|copper|lithium|oem|supplier)\b|(반도체|메모리|파운드리|데이터센터|전력|원전|배터리|바이오|위탁생산|조선|방산|소재|부품|장비|완성차|공급사|하청|밸류체인)/i;

export function evaluatePrefilterItem(item: RawCollectedItem): {
  passed: boolean;
  triggerPattern: TriggerPattern;
  score: number;
  matchedSignals: string[];
  rejectReason?: string;
} {
  if (!item || typeof item !== 'object') {
    return {
      passed: false,
      triggerPattern: 'none',
      score: 0,
      matchedSignals: [],
      rejectReason: 'no_asymmetric_pressure_signal',
    };
  }
  const title = typeof item.title === 'string' ? item.title : '';
  const snippet = typeof item.snippet === 'string' ? item.snippet : '';
  const combined = `${title} ${snippet}`;

  const patternScores: Record<Exclude<TriggerPattern, 'none'>, number> = {
    cost_pressure: 0,
    supply_bottleneck: 0,
    capex_order: 0,
    regulation_shift: 0,
  };
  const titlePatternScores: Record<Exclude<TriggerPattern, 'none'>, number> = {
    cost_pressure: 0,
    supply_bottleneck: 0,
    capex_order: 0,
    regulation_shift: 0,
  };
  const matchedSignals: string[] = [];

  for (const rule of ASYMMETRIC_PRESSURE_RULES) {
    const matchedTitle = rule.regex.test(title);
    if (matchedTitle) {
      titlePatternScores[rule.pattern] += rule.weight;
    }
    if (matchedTitle || rule.regex.test(combined)) {
      patternScores[rule.pattern] += rule.weight;
      matchedSignals.push(rule.label);
    }
  }

  // Boost official disclosures or supply-chain context if they matched at least one 2-pt asymmetric signal
  const isOfficialDisclosure =
    item.sourceType === 'opendart' || item.sourceType === 'sec_edgar';

  let topPattern: TriggerPattern = 'none';
  let topScore = 0;
  let topTitleScore = -1;
  for (const [pattern, score] of Object.entries(patternScores) as Array<
    [Exclude<TriggerPattern, 'none'>, number]
  >) {
    const tScore = titlePatternScores[pattern];
    if (score > topScore || (score === topScore && score > 0 && tScore > topTitleScore)) {
      topScore = score;
      topTitleScore = tScore;
      topPattern = pattern;
    }
  }

  const maxTitlePatternScore = Math.max(...Object.values(titlePatternScores));
  const hasItem101Disclosure =
    isOfficialDisclosure && matchedSignals.includes('disclosure_item101_en');
  const hasSupplyChainContext =
    (topScore >= 2 || hasItem101Disclosure) && SUPPLY_CHAIN_CONTEXT_REGEX.test(combined);
  if (hasSupplyChainContext) {
    matchedSignals.push('supply_chain_context');
  }

  const disclosureBoost =
    isOfficialDisclosure && (topScore >= 2 || (hasItem101Disclosure && hasSupplyChainContext))
      ? 1
      : 0;
  const totalScore =
    Object.values(patternScores).reduce((sum, s) => sum + s, 0) +
    (hasSupplyChainContext ? 1 : 0) +
    disclosureBoost;

  // Hard noise exclusions (ETF promos, stock-pick listicles, 특징주/마감시황) reject unconditionally
  // on non-disclosure news items. Daily index/FX close recaps reject unconditionally when in the headline,
  // or when mentioned in the snippet without any headline asymmetric pressure signal.
  const matchesUnconditionalNoise =
    !isOfficialDisclosure && UNCONDITIONAL_NOISE_PATTERNS.some((rx) => rx.test(combined));
  const matchesTitleRecap =
    !isOfficialDisclosure && MARKET_RECAP_CLOSE_PATTERNS.some((rx) => rx.test(title));
  const matchesSnippetRecap =
    !isOfficialDisclosure &&
    maxTitlePatternScore < 2 &&
    MARKET_RECAP_CLOSE_PATTERNS.some((rx) => rx.test(snippet));

  if (matchesUnconditionalNoise || matchesTitleRecap || matchesSnippetRecap) {
    return {
      passed: false,
      triggerPattern: 'none',
      score: 0,
      matchedSignals: [],
      rejectReason: 'market_noise_recap',
    };
  }

  if (topPattern === 'none' || totalScore < 3) {
    return {
      passed: false,
      triggerPattern: 'none',
      score: totalScore,
      matchedSignals,
      rejectReason: 'no_asymmetric_pressure_signal',
    };
  }

  return {
    passed: true,
    triggerPattern: topPattern,
    score: totalScore,
    matchedSignals,
  };
}

export function runStage2Prefilter(
  items: readonly RawCollectedItem[],
  options: { maxCandidates?: number } = {},
): PrefilterResult {
  if (!Array.isArray(items)) return { passed: [], filteredOut: [] };
  const safeOptions = options && typeof options === 'object' ? options : {};
  const rawMax = safeOptions.maxCandidates;
  const maxCandidates =
    typeof rawMax === 'number' && Number.isFinite(rawMax) && rawMax >= 0 ? Math.floor(rawMax) : 20;
  const passedAll: PrefilterCandidate[] = [];
  const filteredOut: Array<{ item: RawCollectedItem; reason: string }> = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const evalRes = evaluatePrefilterItem(item);
    if (evalRes.passed && evalRes.triggerPattern !== 'none') {
      passedAll.push({
        item,
        triggerPattern: evalRes.triggerPattern,
        score: evalRes.score,
        matchedSignals: evalRes.matchedSignals,
      });
    } else {
      filteredOut.push({
        item,
        reason: evalRes.rejectReason ?? 'filtered_out',
      });
    }
  }

  passedAll.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const pubCmp = String(b.item.publishedAt ?? '').localeCompare(String(a.item.publishedAt ?? ''));
    if (pubCmp !== 0) return pubCmp;
    return String(a.item.urlHash ?? '').localeCompare(String(b.item.urlHash ?? ''));
  });

  const passed = passedAll.slice(0, maxCandidates);
  for (const overflow of passedAll.slice(maxCandidates)) {
    filteredOut.push({ item: overflow.item, reason: 'below_top_n_cutoff' });
  }

  return { passed, filteredOut };
}

export interface LiteRerankOptions {
  geminiApiKey?: string;
  geminiLiteModel?: string;
  maxKeep?: number;
  tasteFeedback?: OperatorTasteFeedback;
  tasteProfile?: EditorialTasteProfile | null;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export function buildLiteRerankPrompt(
  batch: readonly PrefilterCandidate[],
  maxKeep: number,
  options: Pick<LiteRerankOptions, 'tasteFeedback' | 'tasteProfile'> = {},
): string {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const safeBatch: readonly PrefilterCandidate[] = Array.isArray(batch)
    ? batch.filter((c): c is PrefilterCandidate => Boolean(c && typeof c === 'object' && c.item))
    : [];
  const promptLines = safeBatch.map(
    (c, idx) =>
      `${idx}. [${c.triggerPattern}|${c.item.sourceName}] ${c.item.title} — ${sliceUtf16Safe(c.item.snippet, 180)}`,
  );

  const tasteSections: string[] = [];

  const rawPublished = safeOptions.tasteFeedback?.recentPublished;
  const published = (Array.isArray(rawPublished) ? rawPublished : [])
    .filter((item) => Boolean(item) && typeof item.title === 'string' && item.title.trim().length > 0)
    .slice(0, 6);
  if (published.length > 0) {
    tasteSections.push(
      [
        '[운영자 최근 채택 발행 주제 (유사한 비자명 2차 연쇄 결을 우선 선별)]',
        ...published.map((item) =>
          item.sectorCode ? `- [${item.sectorCode}] ${item.title.trim()}` : `- ${item.title.trim()}`,
        ),
      ].join('\n'),
    );
  }

  const rawArchived = safeOptions.tasteFeedback?.recentArchived;
  const archived = (Array.isArray(rawArchived) ? rawArchived : [])
    .filter((item) => Boolean(item) && typeof item.title === 'string' && item.title.trim().length > 0)
    .slice(0, 5);
  if (archived.length > 0) {
    tasteSections.push(
      [
        '[운영자 최근 폐기·보관 초안 (이와 유사한 뻔한 1차 테마나 잡음은 제외)]',
        ...archived.map((item) => {
          const note = typeof item.editorNote === 'string' ? item.editorNote.trim() : '';
          return note ? `- ${item.title.trim()} (폐기 메모: ${note})` : `- ${item.title.trim()}`;
        }),
      ].join('\n'),
    );
  }

  if (safeOptions.tasteProfile) {
    const writingProfileCue = formatTasteProfileForPrompt(safeOptions.tasteProfile, {
      axisScope: 'writing_only',
      maxChoices: 3,
      maxHypotheses: 3,
      maxChars: 900,
    });
    if (writingProfileCue) {
      tasteSections.push(
        ['[운영자 글쓰기 취향 요약 (주제 선별 참고)]', writingProfileCue].join('\n'),
      );
    }
  }

  const sections = [
    `아래 뉴스·공시 후보 중 '2차 연쇄 효과(원가 압박→공급사 수혜, 공급 병목, 대규모 CapEx→장비·소재 수혜, 규제·관세 반사이익)'로 심층 분석할 가치가 높은 항목의 인덱스 번호만 최대 ${maxKeep}개 골라 순수 JSON {"selectedIndices":[0,2,...]} 형태로 출력하세요. 단순 시황·ETF·1차 뻔한 테마는 제외하세요.`,
    ...tasteSections,
    '[후보 목록]',
    promptLines.join('\n'),
  ];

  return sections.join('\n\n');
}

/**
 * Optional Stage 2b lightweight batch reranker using Gemini Flash-Lite (1 single batch API call).
 * Filters out subtle noise / obvious 1st-order recaps using operator taste feedback before spending Stage-3 reasoning tokens.
 * Gracefully falls back to rule-based ranking if GEMINI_API_KEY is absent or API returns an error.
 */
export async function rerankCandidatesWithGeminiLite(
  candidates: readonly PrefilterCandidate[],
  options: LiteRerankOptions = {},
): Promise<{
  kept: PrefilterCandidate[];
  dropped: PrefilterCandidate[];
  usedLiteAi: boolean;
}> {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { kept: [], dropped: [], usedLiteAi: false };
  }
  const safeOptions = options && typeof options === 'object' ? options : {};
  const maxKeep =
    typeof safeOptions.maxKeep === 'number' &&
    Number.isFinite(safeOptions.maxKeep) &&
    safeOptions.maxKeep > 0
      ? Math.floor(safeOptions.maxKeep)
      : 20;
  const rawKey = safeOptions.geminiApiKey ?? process.env.GEMINI_API_KEY;
  const apiKey = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!apiKey || /[^\x21-\x7e]/.test(apiKey)) {
    return {
      kept: candidates.slice(0, maxKeep),
      dropped: candidates.slice(maxKeep),
      usedLiteAi: false,
    };
  }

  const liteModel =
    (safeOptions.geminiLiteModel ?? process.env.GEMINI_LITE_MODEL ?? '').trim() ||
    'gemini-2.5-flash-lite';
  if (!isValidGeminiModelName(liteModel)) {
    return {
      kept: candidates.slice(0, maxKeep),
      dropped: candidates.slice(maxKeep),
      usedLiteAi: false,
    };
  }
  const fetchFn = safeOptions.fetchFn ?? fetch;
  const timeoutMs = resolvePositiveTimeoutMs(safeOptions.timeoutMs, 15_000);

  const batch = candidates.slice(0, 40);
  const rerankPrompt = buildLiteRerankPrompt(batch, maxKeep, {
    tasteFeedback: safeOptions.tasteFeedback,
    tasteProfile: safeOptions.tasteProfile,
  });

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(liteModel)}:generateContent`;
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: rerankPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return {
        kept: candidates.slice(0, maxKeep),
        dropped: candidates.slice(maxKeep),
        usedLiteAi: false,
      };
    }

    const rawBody = await readResponseTextBounded(res, MAX_LITE_RERANK_BYTES);
    const json = JSON.parse(rawBody) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
    } | null;
    const rawParts = json?.candidates?.[0]?.content?.parts;
    const parts = Array.isArray(rawParts) ? rawParts : [];
    const nonThought = parts
      .filter((p) => p && typeof p === 'object' && !p.thought && typeof p.text === 'string')
      .map((p) => p.text!)
      .join('');
    const rawText =
      nonThought ||
      parts
        .filter((p) => p && typeof p === 'object' && typeof p.text === 'string')
        .map((p) => p.text!)
        .join('');
    const parsed = JSON.parse(extractJsonString(rawText)) as { selectedIndices?: unknown } | null;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.selectedIndices)) {
      return {
        kept: candidates.slice(0, maxKeep),
        dropped: candidates.slice(maxKeep),
        usedLiteAi: false,
      };
    }

    const validIndices = new Set<number>();
    for (const idx of parsed.selectedIndices) {
      if (typeof idx === 'number' && Number.isInteger(idx) && idx >= 0 && idx < batch.length) {
        validIndices.add(idx);
      }
    }

    const kept: PrefilterCandidate[] = [];
    const dropped: PrefilterCandidate[] = [];
    for (let i = 0; i < candidates.length; i++) {
      if (validIndices.has(i) && kept.length < maxKeep) {
        kept.push(candidates[i]!);
      } else {
        dropped.push(candidates[i]!);
      }
    }
    return { kept, dropped, usedLiteAi: true };
  } catch {
    return {
      kept: candidates.slice(0, maxKeep),
      dropped: candidates.slice(maxKeep),
      usedLiteAi: false,
    };
  }
}
