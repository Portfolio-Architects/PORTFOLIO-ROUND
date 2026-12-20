import crypto from 'node:crypto';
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
import {
  normalizeCompanyLookupKey,
  normalizeTicker,
  type CompanyResolver,
} from '../master/resolver.js';
import {
  auditEditorialStyle,
  enforceEditorialTitleStyle,
  hasDecorativePunctuation,
  hasForbiddenColon,
  sanitizeEditorialTitle,
  type EditorialStyleAudit,
  type EditorialStyleAuditInput,
  type EditorialStyleRuleId,
  type EditorialStyleViolation,
  type SanitizedTitleResult,
} from './editorial-style.js';

export {
  auditEditorialStyle,
  enforceEditorialTitleStyle,
  hasDecorativePunctuation,
  hasForbiddenColon,
  sanitizeEditorialTitle,
  type EditorialStyleAudit,
  type EditorialStyleAuditInput,
  type EditorialStyleRuleId,
  type EditorialStyleViolation,
  type SanitizedTitleResult,
};

export type VerificationGateFailure = {
  passed: false;
  gate: 'non_obviousness' | 'company_master' | 'source_provenance' | 'editorial_style';
  reason: string;
  warnings: string[];
  styleAudit?: EditorialStyleAudit;
};

export type VerificationGateSuccess = {
  passed: true;
  draft: BriefingDraftPayload;
  newContextualEntities: MasterCompanySeed[];
  resolvedCompanies: MasterCompanySeed[];
  warnings: string[];
  styleAudit: EditorialStyleAudit;
};

export type VerificationGateOutcome = VerificationGateSuccess | VerificationGateFailure;

export interface VerificationGateOptions {
  minNonObviousScore?: number;
  transientText?: string;
  sourceReadMode?: 'full_article' | 'snippet_only';
  strictEditorialGate?: boolean;
  maxStylePenalty?: number;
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

function canonicalizeNumericToken(isNegative: boolean, rawDigits: string): string {
  let digits = rawDigits;
  if (digits.startsWith('.')) {
    digits = `0${digits}`;
  }
  if (digits.includes('.')) {
    digits = digits.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
  }
  if (/^0(?:\.0+)?$/.test(digits)) {
    return '0';
  }
  return isNegative ? `-${digits}` : digits;
}

/**
 * Extracts standalone numeric tokens (bounded so "15" NEVER matches inside "150" or "15.5"),
 * while preserving explicit numeric negative signs (e.g. "-12.5", "-$12.5") so sign-flip
 * hallucinations ("-18%" from "+18%", or "+12.5" from "-12.5") are blocked.
 * Ranges ("2018-2026", "10%-15%", "(2025)-2026") and alphanumeric codes ("COVID-19") remain unsigned,
 * leading-dot decimals (".5%" -> "0.5") and fractional trailing zeros ("12.0%" -> "12") are normalized.
 */
function extractStandaloneNumericTokens(commaFreeText: string): string[] {
  const matches = commaFreeText.matchAll(
    /(?<![\d.])(?:(?<![\p{L}%)\]}‰‱])-(?=[$₩€£¥]?(?:\d|\.\d)))?[$₩€£¥]?(?:(\d+(?:\.\d+)?)|(?<![\p{L}])(\.\d+))(?![\d.])/gu,
  );
  const tokens: string[] = [];
  for (const m of matches) {
    const full = m[0] ?? '';
    const digits = m[1] ?? m[2] ?? '';
    if (!digits) continue;
    tokens.push(canonicalizeNumericToken(full.startsWith('-'), digits));
  }
  return tokens;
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
  if (!Array.isArray(extractedNumbers) || extractedNumbers.length === 0) return [];
  const safeWarnings = Array.isArray(warnings) ? warnings : [];
  const safeSource = typeof sourceText === 'string' ? sourceText : '';
  const normalizedSource = normalizeForMatch(safeSource);
  const commaFreeSource = stripNumberCommas(normalizedSource);
  const sourceNumSet = new Set(extractStandaloneNumericTokens(commaFreeSource));
  const verified: ExtractedNumber[] = [];

  for (const num of extractedNumbers) {
    if (!num || typeof num !== 'object') continue;
    const rawQuote = typeof num.verbatimQuote === 'string' ? num.verbatimQuote : '';
    const rawValue = typeof num.value === 'string' ? num.value : '';
    const quoteNorm = normalizeForMatch(rawQuote);
    const quoteCommaFree = stripNumberCommas(quoteNorm);
    const numericTokens = extractStandaloneNumericTokens(stripNumberCommas(normalizeForMatch(rawValue)));
    const quoteNumSet = new Set(extractStandaloneNumericTokens(quoteCommaFree));

    const quoteFound =
      quoteNorm.length >= 2 &&
      (normalizedSource.includes(quoteNorm) || commaFreeSource.includes(quoteCommaFree));

    const numberFoundInBoth =
      numericTokens.length > 0 &&
      numericTokens.every((tok) => quoteNumSet.has(tok) && sourceNumSet.has(tok));

    if (!quoteFound || !numberFoundInBoth) {
      safeWarnings.push(
        `원문 미확인 숫자 제거(할루시네이션 차단): ${num.label} (${rawValue}${num.unit ? ` ${num.unit}` : ''})`,
      );
      continue;
    }

    verified.push(num);
  }

  return verified;
}

const PLACEHOLDER_TICKER_RE = /^(?:n\/?a|none|null|-|—|–|비상장|미상장|unlisted|private)$/i;

function canonicalizeExchangePrefix(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (upper === 'TYO') return 'TSE';
  if (upper === 'XETRA') return 'XETR';
  return upper;
}

function canonicalizePrefixedSymbol(rawSymbol: string): string | null {
  const idx = rawSymbol.indexOf(':');
  if (idx <= 0) return null;
  const ex = canonicalizeExchangePrefix(rawSymbol.slice(0, idx));
  const code = normalizeTicker(rawSymbol.slice(idx + 1));
  return ex && code ? `${ex}:${code}` : null;
}

function extractCompanyNameKeys(rawName: string): string[] {
  const keys = new Set<string>();
  const fullKey = normalizeCompanyLookupKey(rawName);
  if (fullKey) keys.add(fullKey);

  const withoutParens = rawName.replace(/\([^)]*\)/g, ' ');
  const outerKey = normalizeCompanyLookupKey(withoutParens);
  if (outerKey) keys.add(outerKey);

  for (const m of rawName.matchAll(/\(([^)]+)\)/g)) {
    const innerKey = normalizeCompanyLookupKey(m[1] ?? '');
    if (innerKey) keys.add(innerKey);
  }
  return [...keys];
}

function companyNameMatchesRecord(
  rawName: string,
  company: MasterCompanySeed,
  extraNamesByCompanyId?: ReadonlyMap<string, readonly string[]>,
): boolean {
  if (typeof rawName !== 'string' || !company || typeof company !== 'object') return false;
  const rowKeys = extractCompanyNameKeys(rawName);
  if (rowKeys.length === 0) return false;

  const extraNames = extraNamesByCompanyId?.get(company.id) ?? [];
  const aliases: readonly string[] = Array.isArray(company.aliases) ? company.aliases : [];
  const candidateKeys = new Set<string>();
  for (const name of [company.nameKo, company.nameEn, ...aliases, ...extraNames]) {
    if (typeof name !== 'string' || !name) continue;
    for (const k of extractCompanyNameKeys(name)) {
      candidateKeys.add(k);
    }
  }
  if (typeof company.ticker === 'string' && company.ticker) {
    const normTickerKey = normalizeCompanyLookupKey(company.ticker);
    if (normTickerKey) candidateKeys.add(normTickerKey);
  }

  return rowKeys.some((k) => candidateKeys.has(k));
}

function tickerMatchesListedCompany(rawTicker: string, company: MasterCompanySeed): boolean {
  if (!company || typeof company !== 'object' || company.entityType !== 'listed_stock') return false;
  if (typeof rawTicker !== 'string') return false;
  const trimmed = rawTicker.trim();
  if (!trimmed) return false;
  const aliasTickers: readonly string[] = Array.isArray(company.aliasTickers)
    ? company.aliasTickers
    : [];

  if (trimmed.includes(':')) {
    const canonicalRow = canonicalizePrefixedSymbol(trimmed);
    if (!canonicalRow) return false;
    if (
      typeof company.tvSymbol === 'string' &&
      company.tvSymbol &&
      canonicalizePrefixedSymbol(company.tvSymbol) === canonicalRow
    ) {
      return true;
    }
    return aliasTickers.some(
      (alias) =>
        typeof alias === 'string' &&
        alias.includes(':') &&
        canonicalizePrefixedSymbol(alias) === canonicalRow,
    );
  }

  const normRowTicker = normalizeTicker(trimmed);
  if (typeof company.ticker === 'string' && company.ticker && normalizeTicker(company.ticker) === normRowTicker) {
    return true;
  }
  return aliasTickers.some(
    (alias) => typeof alias === 'string' && normalizeTicker(alias) === normRowTicker,
  );
}

function findMatchingVerifiedCompany(
  row: { companyName: string; ticker?: string | null },
  verifiedCompanies: readonly MasterCompanySeed[],
  extraNamesByCompanyId?: ReadonlyMap<string, readonly string[]>,
): MasterCompanySeed | null {
  const safeCompanyName = typeof row?.companyName === 'string' ? row.companyName : '';
  const rawTicker = typeof row?.ticker === 'string' ? row.ticker.trim() : '';
  const hasRealTicker = rawTicker.length > 0 && !PLACEHOLDER_TICKER_RE.test(rawTicker);

  if (hasRealTicker) {
    for (const c of verifiedCompanies) {
      if (!tickerMatchesListedCompany(rawTicker, c)) continue;
      if (
        !safeCompanyName.trim() ||
        companyNameMatchesRecord(safeCompanyName, c, extraNamesByCompanyId)
      ) {
        return c;
      }
    }
    return null;
  }

  for (const c of verifiedCompanies) {
    if (companyNameMatchesRecord(safeCompanyName, c, extraNamesByCompanyId)) {
      return c;
    }
  }
  return null;
}

function verifyComparisonTableDraft(
  draftTable: ComparisonTableDraft | undefined,
  resolvedCompanies: readonly MasterCompanySeed[],
  verifiedCompanyDetails: readonly ResearchPackVerifiedCompany[],
  warnings: string[],
  extraNamesByCompanyId?: ReadonlyMap<string, readonly string[]>,
): ComparisonTableDraft {
  const defaultHeaders = ['기업명', '밸류체인 역할', '영향 방향', '원문 기반 근거'];
  const draftRows = Array.isArray(draftTable?.rows) ? draftTable.rows : [];
  const draftHeaders = Array.isArray(draftTable?.headers)
    ? draftTable.headers.filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
    : [];

  if (draftRows.length > 0) {
    const keptRows: ComparisonTableDraft['rows'] = [];
    for (const row of draftRows) {
      if (!row || typeof row !== 'object') continue;
      const matched = findMatchingVerifiedCompany(row, resolvedCompanies, extraNamesByCompanyId);
      if (!matched) {
        warnings.push(
          `비교표 초안에서 Gate 2 미검증 기업 제거: ${row.companyName} (${row.ticker ?? 'no-ticker'})`,
        );
        continue;
      }
      const rawTicker = typeof row.ticker === 'string' ? row.ticker.trim() : '';
      const hasRealTicker = rawTicker.length > 0 && !PLACEHOLDER_TICKER_RE.test(rawTicker);
      // Canonicalize provided tickers on listed stocks to the master record ticker (enforcing US ADR-first policy),
      // and nullify placeholder/contextual tickers while preserving intentionally omitted tickers.
      const normalizedRow =
        matched.entityType === 'contextual_entity' || !hasRealTicker
          ? { ...row, ticker: null }
          : { ...row, ticker: matched.ticker ?? row.ticker };
      keptRows.push(normalizedRow);
    }
    if (keptRows.length > 0) {
      return {
        headers: draftHeaders.length >= 2 ? draftHeaders : defaultHeaders,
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
 * 3중 하드 검증 게이트 + 숫자/비교표 할루시네이션 코드 게이트 + AGENTS 문체 감사 + 공개 필드 격리:
 * 1) 비자명성 점수 게이트 (기본 >= 4/5)
 * 2) 이중 엔티티 · 상장사 마스터 대조 게이트 (macro_shift 포함 최소 1개 US/KR 상장사 필수)
 * 3) 출처 URL · 원문 숫자 실존 검증 · 비교표 기업 검증 · 문체 감사(옵션 엄격 차단) · 공개 필드 '' 격리
 */
export function verifySecondOrderCandidate(
  item: RawCollectedItem,
  aiOutput: AiBriefingOutput,
  resolver: CompanyResolver,
  options: VerificationGateOptions = {},
): VerificationGateOutcome {
  const safeOptions: VerificationGateOptions = options && typeof options === 'object' ? options : {};
  const minScore =
    typeof safeOptions.minNonObviousScore === 'number' &&
    Number.isFinite(safeOptions.minNonObviousScore) &&
    safeOptions.minNonObviousScore >= 1
      ? Math.min(5, Math.floor(safeOptions.minNonObviousScore))
      : 4;
  const warnings: string[] = [];

  if (!aiOutput || typeof aiOutput !== 'object') {
    return {
      passed: false,
      gate: 'non_obviousness',
      reason: 'AI 출력 객체가 비어 있거나 형식이 잘못되었습니다.',
      warnings,
    };
  }

  // Gate 1: Non-Obviousness Score Gate
  if (
    typeof aiOutput.nonObviousScore !== 'number' ||
    !Number.isFinite(aiOutput.nonObviousScore) ||
    aiOutput.nonObviousScore < minScore
  ) {
    return {
      passed: false,
      gate: 'non_obviousness',
      reason: `비자명성 점수 미달 (${String(aiOutput.nonObviousScore)}/${minScore}): ${typeof aiOutput.nonObviousReason === 'string' ? aiOutput.nonObviousReason : ''}`,
      warnings,
    };
  }

  // Gate 3a (fast check): Verified source URL required
  const urlCheck = HttpUrlSchema.safeParse(item?.url);
  if (!item || typeof item !== 'object' || !urlCheck.success) {
    return {
      passed: false,
      gate: 'source_provenance',
      reason: `유효하지 않은 원문 출처 URL: ${String(item?.url ?? '')}`,
      warnings,
    };
  }

  // Gate 2: Dual-Entity & Company Master Verification Gate (strict even for macro_shift!)
  const verifiedEdges: BriefingDraftPayload['edges'] = [];
  const verifiedCompanyDetails: ResearchPackVerifiedCompany[] = [];
  const seenCompanyIds = new Set<string>();
  const newContextualEntities: MasterCompanySeed[] = [];
  const resolvedCompanies: MasterCompanySeed[] = [];
  const aiNamesByCompanyId = new Map<string, string[]>();
  const registerAiNames = (companyId: string, nameKo?: string, nameEn?: string) => {
    const list = aiNamesByCompanyId.get(companyId) ?? [];
    if (typeof nameKo === 'string' && nameKo.trim()) list.push(nameKo.trim());
    if (typeof nameEn === 'string' && nameEn.trim()) list.push(nameEn.trim());
    aiNamesByCompanyId.set(companyId, list);
  };
  let listedCount = 0;
  const listedMarkets = new Set<'US' | 'KR' | 'GLOBAL'>();

  for (const cand of Array.isArray(aiOutput.companies) ? aiOutput.companies : []) {
    if (!cand || typeof cand !== 'object') continue;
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
      registerAiNames(matched.id, cand.nameKo, cand.nameEn);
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
        const resolveDeterministicSlug = (raw: string | undefined): string | null => {
          const trimmed = typeof raw === 'string' ? raw.trim() : '';
          if (!trimmed) return null;
          const a = slugify(trimmed, 'pa');
          const b = slugify(trimmed, 'pb');
          return a === b ? a : null;
        };
        const seed = (cand.nameEn || cand.nameKo || 'entity').normalize('NFKC').trim().toLowerCase();
        const ctxSlug =
          resolveDeterministicSlug(cand.nameEn) ??
          resolveDeterministicSlug(cand.nameKo) ??
          `entity-${crypto.createHash('sha256').update(seed).digest('hex').slice(0, 10)}`;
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
      registerAiNames(companyId, cand.nameKo, cand.nameEn);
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
  const effectiveSourceText =
    typeof safeOptions.transientText === 'string'
      ? safeOptions.transientText
      : `${typeof item.title === 'string' ? item.title : ''}\n${typeof item.snippet === 'string' ? item.snippet : ''}`;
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
    aiNamesByCompanyId,
  );

  const styledTitles = enforceEditorialTitleStyle(
    aiOutput.title,
    aiOutput.titleSuggestions ?? [],
    warnings,
  );
  const rawIssueTitle = typeof aiOutput.issueNode?.title === 'string' ? aiOutput.issueNode.title : '';
  const rawIssueSummary =
    typeof aiOutput.issueNode?.summary === 'string' ? aiOutput.issueNode.summary : '';
  const cleanedIssueTitleRes = sanitizeEditorialTitle(rawIssueTitle);
  const effectiveIssueTitle = cleanedIssueTitleRes.text || rawIssueTitle.trim();
  if (cleanedIssueTitleRes.cleaned) {
    warnings.push(`AI 문체 기호 자동 정리(이슈 제목): ${cleanedIssueTitleRes.issues.join(', ')}`);
  }

  const styleAudit = auditEditorialStyle({
    title: styledTitles.title,
    titleSuggestions: styledTitles.titleSuggestions,
    issueTitle: effectiveIssueTitle,
    issueSummary: rawIssueSummary,
    sourceFactSummary: aiOutput.sourceFactSummary,
    surfaceNews: aiOutput.surfaceNews,
    hiddenMechanism: aiOutput.hiddenMechanism,
    secondOrderImpact: aiOutput.secondOrderImpact,
    counterScenario: aiOutput.counterScenario,
    factBullets: aiOutput.factBullets ?? [],
    biasQuestions: aiOutput.biasQuestions ?? [],
    checkpointCandidates: aiOutput.checkpointCandidates ?? [],
    tableHeaders: verifiedTable.headers,
  });
  for (const v of styleAudit.violations) {
    const isTitleField = v.field === 'title' || v.field.startsWith('titleSuggestions[');
    const alreadyWarnedByTitleEnforcer =
      isTitleField &&
      (v.ruleId === 'preview_or_translation_slop' || v.ruleId === 'grandiose_column_cliche');
    if (!alreadyWarnedByTitleEnforcer) {
      warnings.push(`AGENTS 문체 점검(${v.field}): ${v.message}`);
    }
  }

  const effectiveMaxStylePenalty =
    typeof safeOptions.maxStylePenalty === 'number' && Number.isFinite(safeOptions.maxStylePenalty)
      ? safeOptions.maxStylePenalty
      : safeOptions.strictEditorialGate
        ? 2
        : null;
  if (
    effectiveMaxStylePenalty !== null &&
    (styleAudit.penalty > effectiveMaxStylePenalty ||
      (safeOptions.strictEditorialGate && styleAudit.highSeverityCount > 0))
  ) {
    return {
      passed: false,
      gate: 'editorial_style',
      reason: `AGENTS 문체 게이트 탈락 (penalty=${styleAudit.penalty}/${effectiveMaxStylePenalty}, high=${styleAudit.highSeverityCount}): ${styleAudit.violations
        .slice(0, 3)
        .map((v) => `${v.field}:${v.ruleId}`)
        .join(', ')}`,
      warnings,
      styleAudit,
    };
  }

  const researchPack: ResearchPack = {
    sourceReadMode: safeOptions.sourceReadMode ?? 'snippet_only',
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

  const issueSlug = slugify(effectiveIssueTitle, 'issue');
  const urlHash = typeof item.urlHash === 'string' ? item.urlHash : '';
  const briefingSlug = `${slugify(styledTitles.title, 'briefing')}-${urlHash.slice(0, 6)}`;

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
      title: effectiveIssueTitle,
      summary: rawIssueSummary,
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
      styleAudit,
    };
  }

  return {
    passed: true,
    draft: parsed.data,
    newContextualEntities,
    resolvedCompanies,
    warnings,
    styleAudit,
  };
}
