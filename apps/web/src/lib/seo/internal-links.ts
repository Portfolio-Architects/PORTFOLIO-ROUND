import type { MarketScope, SectorCode } from '@second-order/shared';

export type InteractiveHubId = 'us-stock-tax' | 'tax-saving-accounts' | 'investor-life';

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
  marketScope?: MarketScope;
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
      '부양가족',
      '인적공제',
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
      '건보료',
      '피부양자',
      '건강보험료',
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
    id: 'investor-life',
    href: '/investor-life',
    title: '투자 인생 시뮬레이션',
    subtitle: '1900년부터 2026년 사이 한국에 태어나 일과 자산 선택으로 한 평생 체험',
    cta: '태어나보기',
    keywords: [
      '은퇴',
      '노후',
      '생애',
      '복리',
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
      '월급',
      '저축',
      '주거',
      '전세',
      '영끌',
      'IMF',
      '폭락장',
      '장수',
      '연금 생활',
      '노후 현금흐름',
      '은퇴 현금흐름',
      '자산 배분',
    ],
  },
] as const;

const HUB_BY_ID = new Map<InteractiveHubId, InteractiveHubCard>(
  INTERACTIVE_HUB_CARDS.map((card) => [card.id, card]),
);

const ASCII_TOKEN_RE = /^[A-Za-z0-9+&.%-]+$/;

interface CompiledKeyword {
  raw: string;
  lower: string;
  regex: RegExp | null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compileKeywords(keywords: readonly string[]): CompiledKeyword[] {
  return keywords.map((raw) => {
    const lower = raw.toLowerCase();
    // Guard short ASCII tokens (ISA, IRP, IMF, SCHD, T+1, S&P500) with ASCII boundaries
    // so e.g. "ISA" never false-matches English words like "visa" or "visual".
    const regex = ASCII_TOKEN_RE.test(raw)
      ? new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(lower)}(?![A-Za-z0-9])`)
      : null;
    return { raw, lower, regex };
  });
}

const COMPILED_HUB_KEYWORDS = new Map<InteractiveHubId, CompiledKeyword[]>(
  INTERACTIVE_HUB_CARDS.map((card) => [card.id, compileKeywords(card.keywords)]),
);

function containsKeyword(haystackLower: string, kw: CompiledKeyword): boolean {
  if (!haystackLower) return false;
  return kw.regex ? kw.regex.test(haystackLower) : haystackLower.includes(kw.lower);
}

function compareRecency(a: LinkableBriefingCandidate, b: LinkableBriefingCandidate): number {
  const aPin = a.isPinned ? 1 : 0;
  const bPin = b.isPinned ? 1 : 0;
  if (aPin !== bPin) return bPin - aPin;
  const pubCmp = (b.publishedAt || '').localeCompare(a.publishedAt || '');
  if (pubCmp !== 0) return pubCmp;
  return a.slug.localeCompare(b.slug);
}

export function getInteractiveHubCard(id: InteractiveHubId): InteractiveHubCard {
  return HUB_BY_ID.get(id)!;
}

export function scoreBriefingForHub(
  briefing: LinkableBriefingCandidate,
  hubId: InteractiveHubId,
): number {
  const compiled = COMPILED_HUB_KEYWORDS.get(hubId);
  if (!compiled) return 0;

  const titleLower = (briefing.title || '').toLowerCase();
  const summaryLower = (briefing.summary || '').toLowerCase();
  const bodyAndSlugLower = `${briefing.bodyMarkdown || ''} ${briefing.slug || ''}`.toLowerCase();

  let score = 0;
  for (const kw of compiled) {
    if (containsKeyword(titleLower, kw)) {
      score += 6;
    } else if (containsKeyword(summaryLower, kw)) {
      score += 3;
    } else if (containsKeyword(bodyAndSlugLower, kw)) {
      score += 1;
    }
  }
  return score;
}

export function rankBriefingsForHub<T extends LinkableBriefingCandidate>(
  candidates: readonly T[],
  hubId: InteractiveHubId,
  limit = 4,
): T[] {
  const safeLimit = Math.max(1, limit);
  const scored = candidates.map((item) => ({
    item,
    score: scoreBriefingForHub(item, hubId),
  }));

  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    return compareRecency(a.item, b.item);
  });

  return scored.slice(0, safeLimit).map((entry) => entry.item);
}

export function rankBriefingsForToolsHub<T extends LinkableBriefingCandidate>(
  candidates: readonly T[],
  limit = 6,
): T[] {
  const safeLimit = Math.max(1, limit);
  const taxRanked = candidates
    .map((item) => ({ item, score: scoreBriefingForHub(item, 'us-stock-tax') }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => (a.score !== b.score ? b.score - a.score : compareRecency(a.item, b.item)));

  const accountRanked = candidates
    .map((item) => ({ item, score: scoreBriefingForHub(item, 'tax-saving-accounts') }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => (a.score !== b.score ? b.score - a.score : compareRecency(a.item, b.item)));

  const picked: T[] = [];
  const seenSlugs = new Set<string>();
  const tryPush = (item: T | undefined) => {
    if (!item || seenSlugs.has(item.slug) || picked.length >= safeLimit) return false;
    seenSlugs.add(item.slug);
    picked.push(item);
    return true;
  };

  let taxIdx = 0;
  let accIdx = 0;
  while (picked.length < safeLimit && (taxIdx < taxRanked.length || accIdx < accountRanked.length)) {
    while (taxIdx < taxRanked.length) {
      const added = tryPush(taxRanked[taxIdx]?.item);
      taxIdx += 1;
      if (added) break;
    }
    while (accIdx < accountRanked.length && picked.length < safeLimit) {
      const added = tryPush(accountRanked[accIdx]?.item);
      accIdx += 1;
      if (added) break;
    }
  }

  if (picked.length < safeLimit) {
    const recencyFallback = [...candidates].sort(compareRecency);
    for (const item of recencyFallback) {
      tryPush(item);
      if (picked.length >= safeLimit) break;
    }
  }

  return picked;
}

export function selectContextualHubsForBriefing(
  briefing: LinkableBriefingCandidate,
  limit = 2,
): InteractiveHubCard[] {
  const safeLimit = Math.max(1, Math.min(INTERACTIVE_HUB_CARDS.length, limit));
  const scored = INTERACTIVE_HUB_CARDS.map((card) => ({
    card,
    score: scoreBriefingForHub(briefing, card.id),
  })).sort((a, b) => b.score - a.score);

  const selected: InteractiveHubCard[] = [];
  const seen = new Set<InteractiveHubId>();

  for (const entry of scored) {
    if (entry.score > 0 && selected.length < safeLimit) {
      selected.push(entry.card);
      seen.add(entry.card.id);
    }
  }

  const isKoreaOrMacroDefault =
    briefing.sectorCode === 'macro_shift' ||
    briefing.marketScope === 'KR' ||
    briefing.marketScope === 'GLOBAL';
  const fallbackOrder: readonly InteractiveHubId[] = isKoreaOrMacroDefault
    ? ['tax-saving-accounts', 'investor-life', 'us-stock-tax']
    : ['us-stock-tax', 'investor-life', 'tax-saving-accounts'];

  for (const hubId of fallbackOrder) {
    if (selected.length >= safeLimit) break;
    if (!seen.has(hubId)) {
      selected.push(getInteractiveHubCard(hubId));
      seen.add(hubId);
    }
  }

  return selected;
}

function collectMatchedKeywords(briefing: LinkableBriefingCandidate): Set<string> {
  const textLower = `${briefing.title || ''} ${briefing.summary || ''} ${briefing.bodyMarkdown || ''} ${briefing.slug || ''}`.toLowerCase();
  const matched = new Set<string>();
  for (const list of COMPILED_HUB_KEYWORDS.values()) {
    for (const kw of list) {
      if (containsKeyword(textLower, kw)) {
        matched.add(kw.raw);
      }
    }
  }
  return matched;
}

function resolvePrimaryHub(briefing: LinkableBriefingCandidate): InteractiveHubId | null {
  let bestId: InteractiveHubId | null = null;
  let bestScore = 0;
  for (const card of INTERACTIVE_HUB_CARDS) {
    const s = scoreBriefingForHub(briefing, card.id);
    if (s > bestScore) {
      bestScore = s;
      bestId = card.id;
    }
  }
  return bestScore >= 6 ? bestId : null;
}

export function rankRelatedBriefingsForArticle<T extends LinkableBriefingCandidate>(
  current: LinkableBriefingCandidate,
  candidates: readonly T[],
  limit = 4,
): T[] {
  const safeLimit = Math.max(1, limit);
  const currentKeywords = collectMatchedKeywords(current);
  const currentPrimaryHub = resolvePrimaryHub(current);

  const scored: Array<{ item: T; score: number }> = [];

  for (const candidate of candidates) {
    if (current.id && candidate.id && candidate.id === current.id) continue;
    if (candidate.slug === current.slug) continue;

    const sameSector = candidate.sectorCode === current.sectorCode;
    let sharedKeywordCount = 0;
    if (currentKeywords.size > 0) {
      const candKeywords = collectMatchedKeywords(candidate);
      for (const kw of currentKeywords) {
        if (candKeywords.has(kw)) sharedKeywordCount += 1;
      }
    }
    const candidatePrimaryHub = resolvePrimaryHub(candidate);
    const samePrimaryHub =
      currentPrimaryHub !== null && currentPrimaryHub === candidatePrimaryHub;

    // Strict relevance guard: always allow same-sector articles; allow cross-sector only
    // when both articles strongly belong to the same interactive cluster (>= 2 shared keywords).
    if (!sameSector && !(samePrimaryHub && sharedKeywordCount >= 2)) {
      continue;
    }

    const score =
      (sameSector ? 4 : 0) + sharedKeywordCount * 2 + (samePrimaryHub ? 4 : 0);
    scored.push({ item: candidate, score });
  }

  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    return compareRecency(a.item, b.item);
  });

  return scored.slice(0, safeLimit).map((entry) => entry.item);
}
