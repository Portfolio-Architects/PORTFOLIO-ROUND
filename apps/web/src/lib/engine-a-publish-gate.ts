import {
  ADSENSE_RECOMMENDED_MIN_CHARS,
  countReadableChars,
  hasMarkdownTableOrChart,
  resolveEditorialTrack,
  stripMarkdownToReadableText,
  type EditorialTrack,
  type IngestEditorialDraftRequest,
} from '@second-order/shared';
import {
  findForbiddenAiPhrases,
  hasDecorativePunctuation,
} from './investor-life/quality-rules/constants.js';
import { renderSafeMarkdown } from './markdown.js';

export const APPROVED_OFFICIAL_SOURCE_HOSTS: readonly string[] = [
  'nts.go.kr',
  'law.go.kr',
  'moef.go.kr',
  'fsc.go.kr',
  'fss.or.kr',
  'kofia.or.kr',
  'dis.kofia.or.kr',
  'nhis.or.kr',
  'nps.or.kr',
  'kostat.go.kr',
  'kosis.kr',
  'bok.or.kr',
  'irs.gov',
  'sec.gov',
  'dart.fss.or.kr',
] as const;

export const ENGINE_A_MAX_SOURCE_AGE_DAYS = 365;
export const ENGINE_A_MAX_TITLE_SIMILARITY = 0.55;
export const ENGINE_A_MAX_BODY_SIMILARITY = 0.55;

export interface ExistingPublishedBriefingRef {
  slug: string;
  title: string;
  bodyMarkdown: string;
  canonicalKey?: string | null;
}

export interface EngineAPublishGateOptions {
  nowDate?: Date | string;
  approvedHosts?: readonly string[];
  maxAgeDays?: number;
  maxTitleSimilarity?: number;
  maxBodySimilarity?: number;
}

export interface EngineAPublishGateMetrics {
  readableCharCount: number;
  hasTable: boolean;
  hasChart: boolean;
  asOfDate: string | null;
  ageDays: number | null;
  verifiedOfficialSources: string[];
  maxTitleSimilarity: number;
  maxBodySimilarity: number;
  mostSimilarSlug: string | null;
}

export interface EngineAPublishGateResult {
  ok: boolean;
  engineBLocked: boolean;
  resolvedTrack: EditorialTrack;
  reasons: string[];
  metrics: EngineAPublishGateMetrics;
}

const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ]\d{2}:\d{2})/;

/**
 * Validates that a URL is a well-formed http(s) URL (no userinfo, no control chars)
 * whose normalized hostname is an exact match or strict subdomain of an approved host.
 * Substring matches (e.g. `nts.go.kr.evil.com` or `evil-nts.go.kr`) are strictly rejected.
 */
export function isApprovedOfficialSourceUrl(
  rawUrl: string,
  approvedHosts: readonly string[] = APPROVED_OFFICIAL_SOURCE_HOSTS,
): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048 || /[\s\p{Cc}]/u.test(trimmed)) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host) return false;

  for (const allowedRaw of approvedHosts) {
    const allowed = allowedRaw.toLowerCase().replace(/\.$/, '');
    if (!allowed) continue;
    if (host === allowed || host.endsWith(`.${allowed}`)) {
      return true;
    }
  }
  return false;
}

/**
 * Extracts and strictly validates a calendar `YYYY-MM-DD` date string
 * (rejects non-existent dates like `2026-02-30` or `2026-13-01`).
 */
export function parseStrictCalendarIsoDate(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = ISO_DATE_PREFIX_RE.exec(trimmed);
  if (!match) return null;

  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10);
  const day = Number.parseInt(match[3]!, 10);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function computeAgeDaysFromIsoDate(
  isoDate: string,
  nowDate: Date | string = new Date(),
): number | null {
  const normalizedTarget = parseStrictCalendarIsoDate(isoDate);
  if (!normalizedTarget) return null;

  const normalizedNow =
    typeof nowDate === 'string'
      ? parseStrictCalendarIsoDate(nowDate)
      : parseStrictCalendarIsoDate(nowDate.toISOString());
  if (!normalizedNow) return null;

  const targetMs = Date.parse(`${normalizedTarget}T00:00:00Z`);
  const nowMs = Date.parse(`${normalizedNow}T00:00:00Z`);
  if (!Number.isFinite(targetMs) || !Number.isFinite(nowMs)) return null;

  return Math.floor((nowMs - targetMs) / 86_400_000);
}

/**
 * Builds normalized character N-gram shingles suitable for Korean/English copy similarity checks.
 */
export function buildCharNgrams(rawText: string, n = 3): Set<string> {
  const grams = new Set<string>();
  if (typeof rawText !== 'string' || !rawText) return grams;

  const cleaned = stripMarkdownToReadableText(rawText)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');

  if (cleaned.length === 0) return grams;
  if (cleaned.length <= n) {
    grams.add(cleaned);
    return grams;
  }
  for (let i = 0; i <= cleaned.length - n; i += 1) {
    grams.add(cleaned.slice(i, i + n));
  }
  return grams;
}

export function computeNgramJaccardSimilarity(textA: string, textB: string, n = 3): number {
  const setA = buildCharNgrams(textA, n);
  const setB = buildCharNgrams(textB, n);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  const [smaller, larger] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
  for (const gram of smaller) {
    if (larger.has(gram)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function stripRenderedHtmlForRawMarkdownScan(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Evaluates whether an ingested draft qualifies for Engine A (`tools_faq`) auto-publishing.
 * Engine B (`industry` / `perspective`) is unconditionally blocked (`engineBLocked: true`).
 */
export function evaluateEngineAAutoPublishGate(
  draft: IngestEditorialDraftRequest,
  existingPublished: readonly ExistingPublishedBriefingRef[] = [],
  options: EngineAPublishGateOptions = {},
): EngineAPublishGateResult {
  const resolvedTrack = resolveEditorialTrack(draft.editorialTrack, draft.sectorCode);
  const approvedHosts = options.approvedHosts ?? APPROVED_OFFICIAL_SOURCE_HOSTS;
  const maxAgeDays = options.maxAgeDays ?? ENGINE_A_MAX_SOURCE_AGE_DAYS;
  const maxTitleSimLimit = options.maxTitleSimilarity ?? ENGINE_A_MAX_TITLE_SIMILARITY;
  const maxBodySimLimit = options.maxBodySimilarity ?? ENGINE_A_MAX_BODY_SIMILARITY;

  const emptyMetrics: EngineAPublishGateMetrics = {
    readableCharCount: countReadableChars(draft.bodyMarkdown),
    hasTable: false,
    hasChart: false,
    asOfDate: null,
    ageDays: null,
    verifiedOfficialSources: [],
    maxTitleSimilarity: 0,
    maxBodySimilarity: 0,
    mostSimilarSlug: null,
  };

  // 1. Track check: Hard-lock Engine B (`industry` / `perspective`) to draft-only
  if (resolvedTrack !== 'tools_faq') {
    return {
      ok: false,
      engineBLocked: true,
      resolvedTrack,
      reasons: [
        `엔진 B(${resolvedTrack}) 트랙은 자동 발행이 금지되어 있습니다. 운영자 검수 대기(draft)만 허용됩니다.`,
      ],
      metrics: emptyMetrics,
    };
  }

  const reasons: string[] = [];

  // 2. Official 1st-party source verification
  const candidateUrls: string[] = [];
  for (const src of draft.officialSources ?? []) {
    if (src?.url) candidateUrls.push(src.url);
  }
  if (draft.sourceUrl) {
    candidateUrls.push(draft.sourceUrl);
  }
  const verifiedOfficialSources = Array.from(
    new Set(candidateUrls.filter((url) => isApprovedOfficialSourceUrl(url, approvedHosts))),
  );
  if (verifiedOfficialSources.length === 0) {
    reasons.push(
      '승인된 1차 공식 기관 출처 URL(국세청·법제처·금융투자협회·건보공단·국민연금공단 등)이 최소 1건 필요합니다.',
    );
  }

  // 3. Freshness check (asOfDate or sourcePublishedAt)
  const rawDateCandidate = draft.asOfDate || draft.sourcePublishedAt || '';
  const parsedAsOfDate = parseStrictCalendarIsoDate(rawDateCandidate);
  const ageDays = parsedAsOfDate
    ? computeAgeDaysFromIsoDate(parsedAsOfDate, options.nowDate)
    : null;
  if (!parsedAsOfDate || ageDays === null) {
    reasons.push('유효한 기준일(asOfDate 또는 sourcePublishedAt, YYYY-MM-DD 형식)이 필요합니다.');
  } else if (ageDays > maxAgeDays) {
    reasons.push(
      `출처 기준일(${parsedAsOfDate})이 ${ageDays}일 경과해 허용 기한(${maxAgeDays}일)을 초과했습니다.`,
    );
  } else if (ageDays < -365) {
    reasons.push(`출처 기준일(${parsedAsOfDate})이 비정상적인 미래 날짜입니다.`);
  }

  // 4. Density & structure check
  const readableCharCount = countReadableChars(draft.bodyMarkdown);
  if (readableCharCount < ADSENSE_RECOMMENDED_MIN_CHARS) {
    reasons.push(
      `가독 본문 분량이 부족합니다 (${readableCharCount}자 < 최소 ${ADSENSE_RECOMMENDED_MIN_CHARS}자).`,
    );
  }
  const { hasTable, hasChart } = hasMarkdownTableOrChart(draft.bodyMarkdown);
  if (!hasTable && !hasChart) {
    reasons.push('비교표 또는 데이터 차트가 최소 1개 이상 포함되어야 합니다.');
  }

  // 5. Uniqueness / Anti-Doorway check against published briefings
  const normalizedCanonicalKey = (draft.canonicalKey ?? '').trim().toLowerCase();
  let maxTitleSimilarity = 0;
  let maxBodySimilarity = 0;
  let mostSimilarSlug: string | null = null;
  let duplicateCanonicalSlug: string | null = null;

  for (const existing of existingPublished) {
    if (!existing || existing.slug === draft.slug) continue;

    const existingKey = (existing.canonicalKey ?? '').trim().toLowerCase();
    if (normalizedCanonicalKey && existingKey && normalizedCanonicalKey === existingKey) {
      duplicateCanonicalSlug = existing.slug;
    }

    const titleSim = computeNgramJaccardSimilarity(draft.title, existing.title, 3);
    const bodySim = computeNgramJaccardSimilarity(draft.bodyMarkdown, existing.bodyMarkdown, 3);
    if (titleSim > maxTitleSimilarity) {
      maxTitleSimilarity = titleSim;
      if (titleSim >= bodySim) mostSimilarSlug = existing.slug;
    }
    if (bodySim > maxBodySimilarity) {
      maxBodySimilarity = bodySim;
      if (bodySim >= maxTitleSimilarity) mostSimilarSlug = existing.slug;
    }
  }

  if (duplicateCanonicalSlug) {
    reasons.push(`중복된 canonicalKey("${draft.canonicalKey}")가 이미 발행된 글(${duplicateCanonicalSlug})에 존재합니다.`);
  }
  if (maxTitleSimilarity >= maxTitleSimLimit) {
    reasons.push(
      `제목 3-gram 유사도가 높습니다 (${(maxTitleSimilarity * 100).toFixed(1)}% >= ${Math.round(maxTitleSimLimit * 100)}%, 대상: ${mostSimilarSlug}).`,
    );
  }
  if (maxBodySimilarity >= maxBodySimLimit) {
    reasons.push(
      `본문 3-gram 유사도가 높습니다 (${(maxBodySimilarity * 100).toFixed(1)}% >= ${Math.round(maxBodySimLimit * 100)}%, 대상: ${mostSimilarSlug}).`,
    );
  }

  // 6. Style & rendering safety check
  if (hasDecorativePunctuation(draft.title)) {
    reasons.push('제목에 금지된 장식 기호(—, :, ·, 작은따옴표 강조)가 포함되어 있습니다.');
  }
  if (draft.title.includes('**') || draft.title.includes('==') || draft.summary.includes('**') || draft.summary.includes('==')) {
    reasons.push('제목 또는 요약문에 원시 마크다운 강조 기호(**, ==)가 노출되었습니다.');
  }

  const rendered = renderSafeMarkdown(draft.bodyMarkdown);
  const renderedPlain = stripRenderedHtmlForRawMarkdownScan(rendered.html);
  if (renderedPlain.includes('**') || renderedPlain.includes('==')) {
    reasons.push('본문 렌더링 결과에 미해석 원시 마크다운 기호(**, ==)가 남아 있습니다.');
  }

  const plainForStyle = `${draft.title}\n${draft.summary}\n${stripMarkdownToReadableText(draft.bodyMarkdown)}`;
  const forbiddenHits = findForbiddenAiPhrases(plainForStyle);
  if (forbiddenHits.length > 0) {
    reasons.push(`AGENTS.md 금지 표현이 감지되었습니다: ${forbiddenHits.join(', ')}`);
  }

  return {
    ok: reasons.length === 0,
    engineBLocked: false,
    resolvedTrack,
    reasons,
    metrics: {
      readableCharCount,
      hasTable,
      hasChart,
      asOfDate: parsedAsOfDate,
      ageDays,
      verifiedOfficialSources,
      maxTitleSimilarity: Number(maxTitleSimilarity.toFixed(4)),
      maxBodySimilarity: Number(maxBodySimilarity.toFixed(4)),
      mostSimilarSlug,
    },
  };
}
