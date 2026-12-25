import {
  getResearchTopicIdForSector,
  resolveEditorialTrack,
} from '@second-order/shared';
import {
  getCuratedBriefingHubOrder,
  getCuratedSiblingBriefingSlugs,
} from '../tools/tool-deeplink-presets.js';
import {
  getInteractiveHubCard,
  INTERACTIVE_HUB_CARDS,
  TOOL_FAQ_BUCKETS,
  type InteractiveHubCard,
  type InteractiveHubId,
  type LinkableBriefingCandidate,
  type ToolFaqBucketId,
  type ToolFaqGroup,
} from './internal-link-hubs.js';

export {
  getInteractiveHubCard,
  INTERACTIVE_HUB_CARDS,
  resolveCalculatorFaqRouting,
  TOOL_FAQ_BUCKET_SHORT_LABELS,
  TOOL_FAQ_BUCKETS,
  type CalculatorFaqKey,
  type InteractiveHubCard,
  type InteractiveHubId,
  type LinkableBriefingCandidate,
  type ToolFaqBucketDefinition,
  type ToolFaqBucketId,
  type ToolFaqGroup,
} from './internal-link-hubs.js';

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
    // Guard short ASCII tokens (ISA, IRP, IMF, SCHD, T+1, S&P500, ACE, SOL, BDC) with ASCII boundaries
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
  const aPub = typeof a.publishedAt === 'string' ? a.publishedAt : '';
  const bPub = typeof b.publishedAt === 'string' ? b.publishedAt : '';
  const pubCmp = bPub.localeCompare(aPub);
  if (pubCmp !== 0) return pubCmp;
  const aSlug = typeof a.slug === 'string' ? a.slug : '';
  const bSlug = typeof b.slug === 'string' ? b.slug : '';
  return aSlug.localeCompare(bSlug);
}

export function scoreBriefingForHub(
  briefing: LinkableBriefingCandidate,
  hubId: InteractiveHubId,
): number {
  const compiled = COMPILED_HUB_KEYWORDS.get(hubId);
  if (!compiled || !briefing) return 0;

  const titleLower = (typeof briefing.title === 'string' ? briefing.title : '').toLowerCase();
  const summaryLower = (typeof briefing.summary === 'string' ? briefing.summary : '').toLowerCase();
  const bodyStr = typeof briefing.bodyMarkdown === 'string' ? briefing.bodyMarkdown : '';
  const slugStr = typeof briefing.slug === 'string' ? briefing.slug : '';
  const bodyAndSlugLower = `${bodyStr} ${slugStr}`.toLowerCase();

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

function resolvePositiveLimit(limit: number, fallback: number, max?: number): number {
  const base = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : fallback;
  return max !== undefined ? Math.min(max, base) : base;
}

export function rankBriefingsForHub<T extends LinkableBriefingCandidate>(
  candidates: readonly T[],
  hubId: InteractiveHubId,
  limit = 4,
): T[] {
  if (!Array.isArray(candidates)) return [];
  const safeLimit = resolvePositiveLimit(limit, 4);
  const scored = candidates
    .filter((item) => Boolean(item) && typeof item.slug === 'string' && item.slug.trim().length > 0)
    .map((item) => ({
      item,
      score: scoreBriefingForHub(item, hubId),
    }));

  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    return compareRecency(a.item, b.item);
  });

  const picked: T[] = [];
  const seenSlugs = new Set<string>();
  for (const entry of scored) {
    const slug = entry.item.slug.trim();
    if (seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);
    picked.push(entry.item);
    if (picked.length >= safeLimit) break;
  }
  return picked;
}

export function rankBriefingsForToolsHub<T extends LinkableBriefingCandidate>(
  candidates: readonly T[],
  limit = 6,
): T[] {
  if (!Array.isArray(candidates)) return [];
  const safeLimit = resolvePositiveLimit(limit, 6);
  const validCandidates = candidates.filter(
    (item) => Boolean(item) && typeof item.slug === 'string' && item.slug.trim().length > 0,
  );
  const taxRanked = validCandidates
    .map((item) => ({
      item,
      score: Math.max(
        scoreBriefingForHub(item, 'us-stock-tax'),
        scoreBriefingForHub(item, 'dependent-1m-check'),
      ),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => (a.score !== b.score ? b.score - a.score : compareRecency(a.item, b.item)));

  const accountRanked = validCandidates
    .map((item) => ({
      item,
      score: Math.max(
        scoreBriefingForHub(item, 'tax-saving-accounts'),
        scoreBriefingForHub(item, 'us-etf-real-cost'),
        scoreBriefingForHub(item, 'productive-isa'),
      ),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => (a.score !== b.score ? b.score - a.score : compareRecency(a.item, b.item)));

  const dividendRanked = validCandidates
    .map((item) => {
      const dividendScore = scoreBriefingForHub(item, 'dividend-tax');
      const taxScore = Math.max(
        scoreBriefingForHub(item, 'us-stock-tax'),
        scoreBriefingForHub(item, 'dependent-1m-check'),
      );
      const accountScore = Math.max(
        scoreBriefingForHub(item, 'tax-saving-accounts'),
        scoreBriefingForHub(item, 'us-etf-real-cost'),
        scoreBriefingForHub(item, 'productive-isa'),
      );
      return {
        item,
        score: dividendScore,
        isPrimary: dividendScore > 0 && dividendScore >= taxScore && dividendScore >= accountScore,
      };
    })
    .filter((entry) => entry.isPrimary)
    .sort((a, b) => (a.score !== b.score ? b.score - a.score : compareRecency(a.item, b.item)));

  const picked: T[] = [];
  const seenSlugs = new Set<string>();
  const tryPush = (item: T | undefined) => {
    const slug = item?.slug?.trim() ?? '';
    if (!item || !slug || seenSlugs.has(slug) || picked.length >= safeLimit) return false;
    seenSlugs.add(slug);
    picked.push(item);
    return true;
  };

  let taxIdx = 0;
  let accIdx = 0;
  let divIdx = 0;
  while (
    picked.length < safeLimit &&
    (taxIdx < taxRanked.length || accIdx < accountRanked.length || divIdx < dividendRanked.length)
  ) {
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
    while (divIdx < dividendRanked.length && picked.length < safeLimit) {
      const added = tryPush(dividendRanked[divIdx]?.item);
      divIdx += 1;
      if (added) break;
    }
  }

  if (picked.length < safeLimit) {
    const recencyFallback = [...validCandidates].sort(compareRecency);
    for (const item of recencyFallback) {
      tryPush(item);
      if (picked.length >= safeLimit) break;
    }
  }

  return picked;
}

/**
 * Classifies a `tools_faq` guide deterministically into one of the 3 calculator FAQ buckets
 * so every single tax/account/dividend/retirement guide appears cleanly under `/tools#tools-faq`.
 */
export function classifyToolFaqBucket(briefing: LinkableBriefingCandidate): ToolFaqBucketId {
  const titleLower = (typeof briefing.title === 'string' ? briefing.title : '').toLowerCase();
  const taxScore =
    scoreBriefingForHub(briefing, 'us-stock-tax') +
    scoreBriefingForHub(briefing, 'dependent-1m-check');
  const accountScore =
    scoreBriefingForHub(briefing, 'tax-saving-accounts') +
    scoreBriefingForHub(briefing, 'us-etf-real-cost') +
    scoreBriefingForHub(briefing, 'productive-isa');
  const dividendScore = scoreBriefingForHub(briefing, 'dividend-tax');
  const lifeScore = scoreBriefingForHub(briefing, 'investor-life');
  const divRetireScore = dividendScore + lifeScore;

  // Dividend/NHIS guides (e.g. 미국주식 배당 1,000만 원 건강보험료 피부양자) belong in dividend-retirement
  // unless they are explicitly about pension/ISA tax-advantaged accounts (e.g. 연금계좌 외국납부세액공제).
  const isPensionOrIsaTitle = /(?:연금저축|연금계좌|퇴직금|irp|isa)/i.test(titleLower);
  const isDividendOrNhisTitle = /(?:배당|건강보험|건보료|피부양자|금융소득)/i.test(titleLower);
  if (isDividendOrNhisTitle && !isPensionOrIsaTitle && dividendScore >= 6) {
    return 'dividend-retirement';
  }
  if (dividendScore >= 6 && dividendScore >= taxScore && dividendScore >= accountScore) {
    return 'dividend-retirement';
  }
  if (divRetireScore > taxScore && divRetireScore > accountScore) {
    return 'dividend-retirement';
  }
  if (accountScore > taxScore && accountScore >= divRetireScore) {
    return 'tax-saving-accounts';
  }
  if (taxScore > 0 && taxScore >= accountScore && taxScore >= divRetireScore) {
    return 'us-stock-tax';
  }
  if (divRetireScore > 0) return 'dividend-retirement';
  if (accountScore > 0) return 'tax-saving-accounts';
  return 'us-stock-tax';
}

/**
 * Groups all `tools_faq` briefings (resolved strictly via `resolveEditorialTrack`, never pulling
 * `perspective` essays even if `sectorCode === 'other'`) into the 3 calculator FAQ columns with
 * zero omissions and zero duplicate slugs.
 */
export function groupToolFaqBriefings<T extends LinkableBriefingCandidate>(
  candidates: readonly T[],
): ToolFaqGroup<T>[] {
  const buckets = new Map<ToolFaqBucketId, T[]>();
  for (const def of TOOL_FAQ_BUCKETS) {
    buckets.set(def.id, []);
  }
  if (!Array.isArray(candidates)) {
    return TOOL_FAQ_BUCKETS.map((bucket) => ({ bucket, items: [] }));
  }

  const seenSlugs = new Set<string>();
  for (const item of candidates) {
    if (!item || typeof item.slug !== 'string') continue;
    const slug = item.slug.trim();
    if (!slug || seenSlugs.has(slug)) continue;
    const track = resolveEditorialTrack(item.editorialTrack, item.sectorCode);
    if (track !== 'tools_faq') continue;
    seenSlugs.add(slug);
    const bucketId = classifyToolFaqBucket(item);
    buckets.get(bucketId)?.push(item);
  }

  for (const list of buckets.values()) {
    list.sort(compareRecency);
  }

  return TOOL_FAQ_BUCKETS.map((bucket) => ({
    bucket,
    items: buckets.get(bucket.id) ?? [],
  }));
}

export function selectContextualHubsForBriefing(
  briefing: LinkableBriefingCandidate,
  limit = 2,
): InteractiveHubCard[] {
  const safeLimit = resolvePositiveLimit(limit, 2, INTERACTIVE_HUB_CARDS.length);
  const slug = typeof briefing?.slug === 'string' ? briefing.slug.trim() : '';
  const curatedRank = new Map<InteractiveHubId, number>(
    (slug.length > 0 ? getCuratedBriefingHubOrder(slug) : []).map((id, idx) => [id, idx]),
  );

  const scored = INTERACTIVE_HUB_CARDS.map((card, index) => ({
    card,
    index,
    curatedPos: curatedRank.get(card.id) ?? Number.POSITIVE_INFINITY,
    score: scoreBriefingForHub(briefing, card.id),
  })).sort((a, b) => {
    if (a.curatedPos !== b.curatedPos) return a.curatedPos - b.curatedPos;
    if (a.score !== b.score) return b.score - a.score;
    return a.index - b.index;
  });

  const selected: InteractiveHubCard[] = [];
  const seen = new Set<InteractiveHubId>();

  for (const entry of scored) {
    if ((Number.isFinite(entry.curatedPos) || entry.score > 0) && selected.length < safeLimit) {
      selected.push(entry.card);
      seen.add(entry.card.id);
    }
  }

  const isKoreaOrMacroDefault =
    briefing?.sectorCode === 'macro_shift' ||
    briefing?.marketScope === 'KR' ||
    briefing?.marketScope === 'GLOBAL';
  const fallbackOrder: readonly InteractiveHubId[] = isKoreaOrMacroDefault
    ? ['tax-saving-accounts', 'us-stock-tax', 'dividend-tax', 'investor-life']
    : ['us-stock-tax', 'tax-saving-accounts', 'dividend-tax', 'investor-life'];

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
  if (!briefing) return new Set<string>();
  const titleStr = typeof briefing.title === 'string' ? briefing.title : '';
  const summaryStr = typeof briefing.summary === 'string' ? briefing.summary : '';
  const bodyStr = typeof briefing.bodyMarkdown === 'string' ? briefing.bodyMarkdown : '';
  const slugStr = typeof briefing.slug === 'string' ? briefing.slug : '';
  const textLower = `${titleStr} ${summaryStr} ${bodyStr} ${slugStr}`.toLowerCase();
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

function collectCompanyIds(briefing: LinkableBriefingCandidate): Set<string> {
  const ids = new Set<string>();
  if (!briefing || !Array.isArray(briefing.companyIds)) return ids;
  for (const raw of briefing.companyIds) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (trimmed) ids.add(trimmed);
  }
  return ids;
}

export function rankRelatedBriefingsForArticle<T extends LinkableBriefingCandidate>(
  current: LinkableBriefingCandidate,
  candidates: readonly T[],
  limit = 4,
): T[] {
  if (!current || !Array.isArray(candidates)) return [];
  const safeLimit = resolvePositiveLimit(limit, 4);
  const currentKeywords = collectMatchedKeywords(current);
  const currentPrimaryHub = resolvePrimaryHub(current);
  const currentCompanyIds = collectCompanyIds(current);

  const scored: Array<{ item: T; score: number }> = [];
  const backfillPool: Array<{ item: T; priority: number }> = [];
  const currentSlug = typeof current.slug === 'string' ? current.slug.trim() : '';
  const currentTrack = resolveEditorialTrack(current.editorialTrack, current.sectorCode);
  const currentBucket = currentTrack === 'tools_faq' ? classifyToolFaqBucket(current) : null;
  const curatedSiblings = currentSlug ? getCuratedSiblingBriefingSlugs(currentSlug) : [];
  const currentTopicId = getResearchTopicIdForSector(current.sectorCode);
  const seenSlugs = new Set<string>(currentSlug ? [currentSlug] : []);

  for (const candidate of candidates) {
    if (!candidate) continue;
    if (current.id && candidate.id && candidate.id === current.id) continue;
    const candSlug = typeof candidate.slug === 'string' ? candidate.slug.trim() : '';
    if (!candSlug || seenSlugs.has(candSlug)) continue;
    seenSlugs.add(candSlug);

    const candTrack = resolveEditorialTrack(candidate.editorialTrack, candidate.sectorCode);
    // Keep calculator FAQ guides (`tools_faq`) isolated from research essays (`perspective`/`industry`)
    // even if a `perspective` essay uses `sectorCode === 'other'`.
    if ((currentTrack === 'tools_faq') !== (candTrack === 'tools_faq')) {
      continue;
    }

    const sameSector =
      candidate.sectorCode === current.sectorCode ||
      (currentTrack === 'perspective' && candTrack === 'perspective');
    let sharedCompanyCount = 0;
    if (currentCompanyIds.size > 0 && Array.isArray(candidate.companyIds)) {
      const seenShared = new Set<string>();
      for (const rawId of candidate.companyIds) {
        if (typeof rawId !== 'string') continue;
        const cid = rawId.trim();
        if (cid && currentCompanyIds.has(cid) && !seenShared.has(cid)) {
          seenShared.add(cid);
          sharedCompanyCount += 1;
        }
      }
    }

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

    // Strict relevance guard: allow same-sector articles, articles sharing at least one tagged company
    // (cross-sector value-chain continuity), or same interactive guide cluster (>= 2 shared keywords).
    if (!sameSector && sharedCompanyCount === 0 && !(samePrimaryHub && sharedKeywordCount >= 2)) {
      if (currentTrack === 'industry') {
        const candTopicId = getResearchTopicIdForSector(candidate.sectorCode);
        const priority =
          candTrack === 'industry' && currentTopicId && candTopicId === currentTopicId
            ? 3
            : candTrack === 'industry'
              ? 2
              : 1;
        backfillPool.push({ item: candidate, priority });
      }
      continue;
    }

    const sameBucket =
      currentBucket !== null && classifyToolFaqBucket(candidate) === currentBucket;
    const siblingIdx = curatedSiblings.indexOf(candSlug);
    const siblingBoost =
      siblingIdx >= 0
        ? 14 - siblingIdx
        : currentSlug && getCuratedSiblingBriefingSlugs(candSlug).includes(currentSlug)
          ? 8
          : 0;
    const score =
      sharedCompanyCount * 6 +
      (sameSector ? 4 : 0) +
      sharedKeywordCount * 2 +
      (samePrimaryHub ? 4 : 0) +
      (sameBucket ? 5 : 0) +
      siblingBoost;
    scored.push({ item: candidate, score });
  }

  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    return compareRecency(a.item, b.item);
  });

  const picked = scored.slice(0, safeLimit).map((entry) => entry.item);

  // Backfill single-sector industry articles (< 2 strict matches) from same research topic
  // then recent industry/perspective briefings (never mixing tools_faq) to eliminate dead ends.
  if (currentTrack === 'industry' && picked.length < Math.min(2, safeLimit) && backfillPool.length > 0) {
    backfillPool.sort((a, b) => {
      if (a.priority !== b.priority) return b.priority - a.priority;
      return compareRecency(a.item, b.item);
    });
    for (const entry of backfillPool) {
      if (picked.length >= safeLimit) break;
      picked.push(entry.item);
    }
  }

  return picked;
}

const SERP_META_CONTROL_RE = /[\p{Cc}]/gu;
const SERP_META_LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/**
 * Builds a mobile-SERP-friendly Korean meta description capped at `maxChars` (default 105),
 * cutting cleanly on a sentence boundary when possible so conclusions do not truncate mid-clause.
 */
export function buildSerpMetaDescription(excerpt: string, maxChars = 105): string {
  if (typeof excerpt !== 'string') return '';
  const cleaned = excerpt
    .replace(SERP_META_LONE_SURROGATE_RE, '')
    .replace(SERP_META_CONTROL_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';

  const safeMax =
    typeof maxChars === 'number' && Number.isFinite(maxChars)
      ? Math.min(180, Math.max(50, Math.floor(maxChars)))
      : 105;

  if (cleaned.length <= safeMax) return cleaned;

  let slice = cleaned.slice(0, safeMax);
  const lastCode = slice.charCodeAt(slice.length - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    slice = slice.slice(0, -1);
  }

  // Prefer the last complete sentence ending (. ? !) at >= 55% of target budget
  const minSentenceIdx = Math.floor(safeMax * 0.55);
  let lastSentenceEnd = -1;
  for (let i = slice.length - 1; i >= minSentenceIdx; i -= 1) {
    const ch = slice[i];
    if (ch === '.' || ch === '?' || ch === '!') {
      const nextCh = cleaned[i + 1];
      // Avoid cutting inside decimal numbers like "13.5%" or "2.4억"
      if (ch === '.' && nextCh && /\d/.test(nextCh)) continue;
      if (!nextCh || /\s/.test(nextCh)) {
        lastSentenceEnd = i + 1;
        break;
      }
    }
  }
  if (lastSentenceEnd > 0) {
    return slice.slice(0, lastSentenceEnd).trim();
  }

  // Fallback to last word boundary at >= 65% of target budget with clean ellipsis
  const ellipsisTarget = Math.max(20, safeMax - 1);
  let wordSlice = cleaned.slice(0, ellipsisTarget);
  const wordLastCode = wordSlice.charCodeAt(wordSlice.length - 1);
  if (wordLastCode >= 0xd800 && wordLastCode <= 0xdbff) {
    wordSlice = wordSlice.slice(0, -1);
  }
  const lastSpace = wordSlice.lastIndexOf(' ');
  if (lastSpace >= Math.floor(safeMax * 0.65)) {
    wordSlice = wordSlice.slice(0, lastSpace);
  }
  return `${wordSlice.replace(/[,;:\s]+$/, '')}…`;
}

