import {
  BriefingDraftPayloadSchema,
  HttpUrlSchema,
  slugify,
  type AiBriefingOutput,
  type BriefingDraftPayload,
  type ComparisonTableDraft,
  type ExtractedNumber,
  type MarketScope,
  type ResearchPack,
  type ResearchPackVerifiedCompany,
} from '@second-order/shared';
import type { RawCollectedItem } from '../collectors/types.js';
import type { MasterCompanySeed } from '../master/contextual-seeds.js';
import type { CompanyResolver } from '../master/resolver.js';

export type VerificationGateFailure = {
  passed: false;
  gate: 'non_obviousness' | 'company_master' | 'source_provenance';
  reason: string;
  warnings: string[];
};

export type VerificationGateSuccess = {
  passed: true;
  draft: BriefingDraftPayload;
  newContextualEntities: MasterCompanySeed[];
  resolvedCompanies: MasterCompanySeed[];
  warnings: string[];
};

export type VerificationGateOutcome = VerificationGateSuccess | VerificationGateFailure;

export interface VerificationGateOptions {
  minNonObviousScore?: number;
  transientText?: string;
  sourceReadMode?: 'full_article' | 'snippet_only';
}

function normalizeForMatch(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2012\u2013\u2014\u2015\u2212]/g, '-')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function stripNumberCommas(text: string): string {
  return text.replace(/(?<=\d),(?=\d)/g, '');
}

/**
 * Extracts standalone numeric tokens (bounded so "15" NEVER matches inside "150" or "15.5").
 */
function extractStandaloneNumericTokens(commaFreeText: string): string[] {
  return commaFreeText.match(/(?<![\d.])\d+(?:\.\d+)?(?![\d.])/g) ?? [];
}

/**
 * Programmatic numeric hallucination gate (Pivot Section 4 #6):
 * Every extracted number MUST have both its standalone numeric token(s) AND its verbatimQuote
 * genuinely present in the transient source text (title + snippet or extracted article body).
 * Unverified entries are dropped with a warning while preserving the draft itself.
 */
export function verifyExtractedNumbersAgainstSource(
  extractedNumbers: readonly ExtractedNumber[],
  sourceText: string,
  warnings: string[],
): ExtractedNumber[] {
  if (!extractedNumbers || extractedNumbers.length === 0) return [];

  const normalizedSource = normalizeForMatch(sourceText);
  const commaFreeSource = stripNumberCommas(normalizedSource);
  const sourceNumSet = new Set(extractStandaloneNumericTokens(commaFreeSource));
  const verified: ExtractedNumber[] = [];

  for (const num of extractedNumbers) {
    const quoteNorm = normalizeForMatch(num.verbatimQuote);
    const quoteCommaFree = stripNumberCommas(quoteNorm);
    const numericTokens = extractStandaloneNumericTokens(stripNumberCommas(normalizeForMatch(num.value)));
    const quoteNumSet = new Set(extractStandaloneNumericTokens(quoteCommaFree));

    const quoteFound =
      quoteNorm.length >= 2 &&
      (normalizedSource.includes(quoteNorm) || commaFreeSource.includes(quoteCommaFree));

    const numberFoundInBoth =
      numericTokens.length > 0 &&
      numericTokens.every((tok) => quoteNumSet.has(tok) && sourceNumSet.has(tok));

    if (!quoteFound || !numberFoundInBoth) {
      warnings.push(
        `원문 미확인 숫자 제거(할루시네이션 차단): ${num.label} (${num.value}${num.unit ? ` ${num.unit}` : ''})`,
      );
      continue;
    }

    verified.push(num);
  }

  return verified;
}

export interface SanitizedTitleResult {
  text: string;
  cleaned: boolean;
  issues: string[];
}

const REPETITIVE_TRIED_ENDING_RE = /(?:해봤다|찾아봤다|정리해봤다|따져봤다|살펴봤다)[.!?]?$/;
const AI_PREVIEW_SLOP_RE = /(?:짚어본다|살펴본다|알아본다)[.!?]?$/;
const TRANSLATED_REAL_EMPHASIS_RE = /(?:진짜|정말)\s*(?:이유|다른\s*점|원인|배경|핵심)/;
const GRANDIOSE_COLUMN_CLICHE_RE =
  /(?:공식이\s*깨졌|신호로\s*보인다|신호탄|판도가\s*바뀌|게임의\s*룰|표정은\s*다르|최저치를\s*갈아치|희비가\s*엇갈)/;

/**
 * Strips forbidden AI-slop punctuation from Korean draft titles & title suggestions
 * per workspace `AGENTS.md`: em/en-dashes, middle-dot chains, colon splits, and single-quoted buzzwords.
 */
export function sanitizeEditorialTitle(rawTitle: string): SanitizedTitleResult {
  const original = rawTitle.trim();
  if (!original) return { text: '', cleaned: false, issues: [] };

  const issues: string[] = [];
  let next = original;

  if (/[—–]/.test(next)) {
    issues.push('긴 대시 제거');
    // Preserve compact numeric en-dash ranges (e.g. 2018–2026 -> 2018-2026) while replacing decorative dashes with spaces
    next = next.replace(/(\d)[–](\d)/g, '$1-$2').replace(/\s*[—–]\s*/g, ' ');
  }

  if (/(?<![A-Za-z])['‘][^'’\n]{1,30}['’]/.test(next)) {
    issues.push('작은따옴표 강조 제거');
    next = next.replace(/(?<![A-Za-z])['‘]([^'’\n]{1,30})['’]/g, '$1');
  }

  if (/[·•]/.test(next)) {
    issues.push('가운뎃점 나열 정리');
    next = next.replace(/\s*[·•]\s*/g, ' ');
  }

  if (/(?<!\d)\s*:\s*(?!\d)/.test(next)) {
    issues.push('콜론 분절 제거');
    next = next.replace(/(?<!\d)\s*:\s*(?!\d)/g, ' ');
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
  const mainRes = sanitizeEditorialTitle(rawTitle);
  if (mainRes.cleaned) {
    warnings.push(`AI 문체 기호 자동 정리(제목): ${mainRes.issues.join(', ')}`);
  }

  const seen = new Set<string>();
  const cleanedSuggestions: string[] = [];
  let cleanedSuggestionCount = 0;

  for (const s of rawSuggestions) {
    const res = sanitizeEditorialTitle(s);
    if (!res.text) continue;
    if (res.cleaned) cleanedSuggestionCount += 1;
    const dedupeKey = res.text.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    cleanedSuggestions.push(res.text);
  }

  if (cleanedSuggestionCount > 0) {
    warnings.push(`AI 문체 기호 자동 정리(제목 후보 ${cleanedSuggestionCount}건)`);
  }

  if (
    cleanedSuggestions.length >= 2 &&
    cleanedSuggestions.every((s) => REPETITIVE_TRIED_ENDING_RE.test(s))
  ) {
    warnings.push("제목 후보가 모두 '~해봤다' 어미로 반복됨 — 다양한 어투 점검 권장");
  }

  const allCheckedTitles = [mainRes.text || rawTitle.trim(), ...cleanedSuggestions].filter(Boolean);
  if (allCheckedTitles.some((t) => AI_PREVIEW_SLOP_RE.test(t) || TRANSLATED_REAL_EMPHASIS_RE.test(t))) {
    warnings.push("제목·후보에 AI 예고체('~짚어본다/살펴본다') 또는 번역투 강조어('진짜 이유/다른 점') 감지");
  }
  if (allCheckedTitles.some((t) => GRANDIOSE_COLUMN_CLICHE_RE.test(t))) {
    warnings.push("제목·후보에 거창한 칼럼 상투어('공식이 깨졌다/신호탄/판도가 바뀌었다') 감지");
  }

  return {
    title: mainRes.text || rawTitle.trim(),
    titleSuggestions: cleanedSuggestions,
  };
}

function matchesVerifiedCompany(
  row: { companyName: string; ticker?: string | null },
  verifiedCompanies: readonly MasterCompanySeed[],
): boolean {
  const rowTicker = row.ticker?.trim().toUpperCase() || '';
  const rowName = normalizeForMatch(row.companyName);

  for (const c of verifiedCompanies) {
    if (rowTicker && c.ticker && c.ticker.toUpperCase() === rowTicker) {
      return true;
    }
    const candidates = [c.nameKo, c.nameEn, ...c.aliases]
      .map(normalizeForMatch)
      .filter(Boolean);
    if (candidates.some((cand) => cand === rowName || rowName.includes(cand) || cand.includes(rowName))) {
      return true;
    }
  }
  return false;
}

function verifyComparisonTableDraft(
  draftTable: ComparisonTableDraft | undefined,
  resolvedCompanies: readonly MasterCompanySeed[],
  verifiedCompanyDetails: readonly ResearchPackVerifiedCompany[],
  warnings: string[],
): ComparisonTableDraft {
  const defaultHeaders = ['기업명', '밸류체인 역할', '영향 방향', '원문 기반 근거'];

  if (draftTable && draftTable.rows.length > 0) {
    const keptRows = draftTable.rows.filter((row) => {
      const ok = matchesVerifiedCompany(row, resolvedCompanies);
      if (!ok) {
        warnings.push(
          `비교표 초안에서 Gate 2 미검증 기업 제거: ${row.companyName} (${row.ticker ?? 'no-ticker'})`,
        );
      }
      return ok;
    });
    if (keptRows.length > 0) {
      return {
        headers: draftTable.headers.length >= 2 ? draftTable.headers : defaultHeaders,
        rows: keptRows,
      };
    }
  }

  // Synthesize a clean verified comparison table directly from Gate 2 verified companies
  return {
    headers: defaultHeaders,
    rows: verifiedCompanyDetails.map((c) => ({
      companyName: c.nameKo,
      ticker: c.ticker ?? null,
      role: c.entityType === 'listed_stock' ? `${c.market} 상장 관련사` : '비상장 참고 주체',
      impactDirection: c.impactDirection,
      evidence: c.rationale || '원문 기사 기반 영향 확인 필요',
    })),
  };
}

/**
 * 3중 하드 검증 게이트 + 숫자/비교표 할루시네이션 코드 게이트 + 공개 필드 격리:
 * 1) 비자명성 점수 게이트 (기본 >= 4/5)
 * 2) 이중 엔티티 · 상장사 마스터 대조 게이트 (macro_shift 포함 최소 1개 US/KR 상장사 필수)
 * 3) 출처 URL · 원문 숫자 실존 검증 · 비교표 기업 검증 · 공개 필드 '' 격리(researchPack 저장)
 */
export function verifySecondOrderCandidate(
  item: RawCollectedItem,
  aiOutput: AiBriefingOutput,
  resolver: CompanyResolver,
  options: VerificationGateOptions = {},
): VerificationGateOutcome {
  const minScore = options.minNonObviousScore ?? 4;
  const warnings: string[] = [];

  // Gate 1: Non-Obviousness Score Gate
  if (aiOutput.nonObviousScore < minScore) {
    return {
      passed: false,
      gate: 'non_obviousness',
      reason: `비자명성 점수 미달 (${aiOutput.nonObviousScore}/${minScore}): ${aiOutput.nonObviousReason}`,
      warnings,
    };
  }

  // Gate 3a (fast check): Verified source URL required
  const urlCheck = HttpUrlSchema.safeParse(item.url);
  if (!urlCheck.success) {
    return {
      passed: false,
      gate: 'source_provenance',
      reason: `유효하지 않은 원문 출처 URL: ${item.url}`,
      warnings,
    };
  }

  // Gate 2: Dual-Entity & Company Master Verification Gate (strict even for macro_shift!)
  const verifiedEdges: BriefingDraftPayload['edges'] = [];
  const verifiedCompanyDetails: ResearchPackVerifiedCompany[] = [];
  const seenCompanyIds = new Set<string>();
  const newContextualEntities: MasterCompanySeed[] = [];
  const resolvedCompanies: MasterCompanySeed[] = [];
  let listedCount = 0;
  const listedMarkets = new Set<'US' | 'KR' | 'GLOBAL'>();

  for (const cand of aiOutput.companies) {
    if (cand.entityType === 'listed_stock') {
      const matched = resolver.resolveListedStock({
        ticker: cand.ticker,
        market: cand.market,
        nameKo: cand.nameKo,
        nameEn: cand.nameEn,
      });

      if (!matched) {
        warnings.push(
          `차단된 미검증 상장사/티커: ${cand.nameKo} (ticker=${cand.ticker ?? 'none'}, market=${cand.market})`,
        );
        continue;
      }

      if (seenCompanyIds.has(matched.id)) continue;
      seenCompanyIds.add(matched.id);
      resolvedCompanies.push(matched);
      listedCount += 1;
      if (matched.market === 'US' || matched.market === 'KR' || matched.market === 'GLOBAL') {
        listedMarkets.add(matched.market);
      }

      verifiedEdges.push({
        companyId: matched.id,
        entityType: 'listed_stock',
        impactDirection: cand.impactDirection,
        rationale: cand.rationale,
      });
      verifiedCompanyDetails.push({
        companyId: matched.id,
        entityType: 'listed_stock',
        nameKo: matched.nameKo,
        ticker: matched.ticker,
        market: matched.market,
        impactDirection: cand.impactDirection,
        rationale: cand.rationale,
      });
    } else {
      const existingCtx = resolver.resolveContextualEntity({
        nameKo: cand.nameKo,
        nameEn: cand.nameEn,
      });

      let companyId: string;
      let ctxRecord: MasterCompanySeed;
      if (existingCtx) {
        companyId = existingCtx.id;
        ctxRecord = existingCtx;
      } else {
        const ctxSlug = slugify(cand.nameEn || cand.nameKo, 'entity');
        companyId = `ctx-${ctxSlug}`;
        ctxRecord = resolver.getById(companyId) ?? {
          id: companyId,
          entityType: 'contextual_entity',
          market: 'GLOBAL',
          ticker: null,
          tvSymbol: null,
          nameKo: cand.nameKo,
          nameEn: cand.nameEn || cand.nameKo,
          aliases: [],
          sectorCode: aiOutput.sectorCode,
        };
      }

      if (seenCompanyIds.has(companyId)) continue;
      seenCompanyIds.add(companyId);
      resolvedCompanies.push(ctxRecord);
      if (!existingCtx && !resolver.getById(companyId)) {
        newContextualEntities.push(ctxRecord);
      }

      verifiedEdges.push({
        companyId,
        entityType: 'contextual_entity',
        impactDirection: cand.impactDirection,
        rationale: cand.rationale,
      });
      verifiedCompanyDetails.push({
        companyId,
        entityType: 'contextual_entity',
        nameKo: ctxRecord.nameKo,
        ticker: null,
        market: 'GLOBAL',
        impactDirection: cand.impactDirection,
        rationale: cand.rationale,
      });
    }
  }

  if (listedCount < 1) {
    return {
      passed: false,
      gate: 'company_master',
      reason: '마스터 DB 검증을 통과한 미국·한국 상장사가 최소 1개 이상 남지 않아 초안을 탈락시켰습니다.',
      warnings,
    };
  }

  // Reconcile marketScope strictly with verified listed stocks
  let reconciledScope: MarketScope;
  if (listedMarkets.has('US') && listedMarkets.has('KR')) {
    reconciledScope = 'US_KR';
  } else if (listedMarkets.has('KR')) {
    reconciledScope = 'KR';
  } else if (listedMarkets.has('US')) {
    reconciledScope = 'US';
  } else {
    reconciledScope = 'GLOBAL';
  }

  // Programmatic numeric & comparison table verification against transient source text
  const effectiveSourceText = options.transientText ?? `${item.title}\n${item.snippet}`;
  const verifiedNumbers = verifyExtractedNumbersAgainstSource(
    aiOutput.extractedNumbers ?? [],
    effectiveSourceText,
    warnings,
  );
  const verifiedTable = verifyComparisonTableDraft(
    aiOutput.comparisonTableDraft,
    resolvedCompanies,
    verifiedCompanyDetails,
    warnings,
  );

  const styledTitles = enforceEditorialTitleStyle(
    aiOutput.title,
    aiOutput.titleSuggestions ?? [],
    warnings,
  );

  const researchPack: ResearchPack = {
    sourceReadMode: options.sourceReadMode ?? 'snippet_only',
    sourceFactSummary: aiOutput.sourceFactSummary,
    factBullets: aiOutput.factBullets ?? [],
    draftCausalSummary: {
      surfaceNews: aiOutput.surfaceNews,
      hiddenMechanism: aiOutput.hiddenMechanism,
      secondOrderImpact: aiOutput.secondOrderImpact,
      counterScenario: aiOutput.counterScenario,
    },
    extractedNumbers: verifiedNumbers,
    comparisonTableDraft: verifiedTable,
    biasQuestions: aiOutput.biasQuestions ?? [],
    checkpointCandidates: aiOutput.checkpointCandidates ?? [],
    titleSuggestions: styledTitles.titleSuggestions,
    verifiedCompanies: verifiedCompanyDetails,
  };

  const issueSlug = slugify(aiOutput.issueNode.title, 'issue');
  const briefingSlug = `${slugify(styledTitles.title, 'briefing')}-${item.urlHash.slice(0, 6)}`;

  // Isolate public-rendered prose fields to '' (all AI text stays strictly inside researchPack!)
  const draftCandidate = {
    slug: briefingSlug,
    title: styledTitles.title,
    sectorCode: aiOutput.sectorCode,
    signalType: aiOutput.signalType,
    marketScope: reconciledScope,
    sourceName: item.sourceName,
    sourceUrl: urlCheck.data,
    sourcePublishedAt: item.publishedAt,
    sourceFactSummary: '',
    surfaceNews: '',
    hiddenMechanism: '',
    secondOrderImpact: '',
    counterScenario: '',
    nonObviousScore: aiOutput.nonObviousScore,
    editorNote: '',
    researchPack,
    issueNode: {
      slug: issueSlug,
      title: aiOutput.issueNode.title,
      summary: aiOutput.issueNode.summary,
    },
    edges: verifiedEdges,
  };

  const parsed = BriefingDraftPayloadSchema.safeParse(draftCandidate);
  if (!parsed.success) {
    return {
      passed: false,
      gate: 'source_provenance',
      reason: `최종 스키마 검증 실패: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
      warnings,
    };
  }

  return {
    passed: true,
    draft: parsed.data,
    newContextualEntities,
    resolvedCompanies,
    warnings,
  };
}
