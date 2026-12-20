import fs from 'node:fs';
import type { BriefingDraftPayload } from '@second-order/shared';
import { runStage1Collection, type RawCollectedItem, type Stage1Options } from './collectors/index.js';
import {
  normalizeIngestSiteUrl,
  readArticleTransiently,
  redactSecrets,
  rerankCandidatesWithGeminiLite,
  RobotsChecker,
  runStage2Prefilter,
  type TransientReadStatus,
} from './filter/index.js';
import {
  GeminiWithWorkersAiFallbackClient,
  type LlmProviderUsed,
  type ReasoningEngine,
} from './ai/llm-client.js';
import type { OperatorTasteFeedback } from './ai/prompts.js';
import { loadEditorialTasteProfile, type EditorialTasteProfile } from './ai/taste-profile.js';
import { verifySecondOrderCandidate } from './ai/gates.js';
import { isDirectCliExecution, loadRootEnv } from './env.js';
import { CompanyResolver } from './master/resolver.js';
import { fetchAllCompanyMasters } from './master/sync-companies.js';
import type { MasterCompanySeed } from './master/contextual-seeds.js';
import {
  findLocalWranglerD1SqlitePath,
  openLocalWranglerD1,
  parsePipelineCliFlags,
  readExistingRawUrlHashesFromLocalSqlite,
  readOperatorTasteFeedbackFromLocalSqlite,
} from './storage/local-d1.js';
import {
  fetchIngestState,
  pushDraftsToIngestApi,
  saveDraftsToLocalSqlite,
  type RawItemAuditRecord,
  type SaveDraftsResult,
} from './storage/save-drafts.js';

export interface PipelineRunOptions {
  env?: NodeJS.ProcessEnv;
  stage1?: Stage1Options;
  precollectedItems?: readonly RawCollectedItem[];
  resolver?: CompanyResolver;
  loadFullCompanyMaster?: boolean;
  reasoningEngine?: ReasoningEngine;
  editorialRulesMarkdown?: string;
  tasteProfile?: EditorialTasteProfile | null;
  tasteFeedback?: OperatorTasteFeedback;
  useLiteReranker?: boolean;
  fetchFn?: typeof fetch;
  maxStage2Candidates?: number;
  maxDrafts?: number;
  minNonObviousScore?: number;
  strictEditorialGate?: boolean;
  maxStylePenalty?: number;
  skipTransientFetch?: boolean;
}

export interface RejectedCandidateSummary {
  title: string;
  sourceUrl: string;
  gate: string;
  reason: string;
}

export interface PipelineRunSummary {
  collectedCount: number;
  duplicateCount: number;
  stage1Errors: string[];
  prefilterPassedCount: number;
  prefilterRejectedCount: number;
  usedLiteReranker: boolean;
  masterCompanyCount: number;
  transientReadStats: Record<TransientReadStatus, number>;
  aiProvidersUsed: LlmProviderUsed[];
  fallbackUsed: boolean;
  verifiedDrafts: BriefingDraftPayload[];
  newContextualEntities: MasterCompanySeed[];
  referencedCompanies: MasterCompanySeed[];
  rejectedCandidates: RejectedCandidateSummary[];
  rawItemAudit: RawItemAuditRecord[];
  warnings: string[];
}

function redactErrorSecrets(raw: string, env?: NodeJS.ProcessEnv): string {
  if (typeof raw !== 'string') return '';
  const regexRedacted = raw
    .replace(/((?:crtfc_key|api_key|key|token)=)[^&\s"']+/gi, '$1***')
    .replace(/(Authorization:\s*Bearer\s+)\S+/gi, '$1***')
    .replace(/((?:x-goog-api-key|x-finnhub-token)\s*:\s*)\S+/gi, '$1***');
  if (!env) return regexRedacted;
  return redactSecrets(regexRedacted, [
    env.GEMINI_API_KEY,
    env.CLOUDFLARE_WORKERS_AI_TOKEN,
    env.INGEST_API_TOKEN,
    env.FINNHUB_API_KEY,
    env.OPENDART_API_KEY,
  ]);
}

function escapeMarkdownLinkUrl(rawUrl: string): string {
  if (typeof rawUrl !== 'string') return '';
  return rawUrl
    .replace(/[\p{Cc}]+/gu, '')
    .replace(/\s+/g, '%20')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
}

export async function runFourStagePipeline(
  options: PipelineRunOptions = {},
): Promise<PipelineRunSummary> {
  const safeOptions: PipelineRunOptions = options && typeof options === 'object' ? options : {};
  const env = safeOptions.env ?? process.env;
  const warnings: string[] = [];

  // Load full US (SEC) + KR (OpenDART) + curated company master when enabled so Gate 2 never
  // falsely rejects legitimate stocks outside the 45 curated seeds.
  let resolver: CompanyResolver;
  if (safeOptions.resolver) {
    resolver = safeOptions.resolver;
  } else if (safeOptions.loadFullCompanyMaster) {
    try {
      const synced = await fetchAllCompanyMasters({
        secUserAgent: safeOptions.stage1?.secUserAgent ?? env.SEC_USER_AGENT,
        openDartApiKey: safeOptions.stage1?.openDartApiKey ?? env.OPENDART_API_KEY,
        fetchFn: safeOptions.fetchFn,
      });
      warnings.push(...synced.warnings);
      resolver = new CompanyResolver(synced.companies);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      warnings.push(
        `Full company master load failed, using curated fallback: ${redactErrorSecrets(msg, env)}`,
      );
      resolver = CompanyResolver.createDefault();
    }
  } else {
    resolver = CompanyResolver.createDefault();
  }

  const geminiApiKey = env.GEMINI_API_KEY?.trim() ?? '';
  const cfAccountId = env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? '';
  const cfWorkersAiToken = env.CLOUDFLARE_WORKERS_AI_TOKEN?.trim() ?? '';
  const hasAiCredentials = Boolean(
    safeOptions.reasoningEngine || geminiApiKey || (cfAccountId && cfWorkersAiToken),
  );

  const effectiveTasteProfile =
    safeOptions.tasteProfile !== undefined ? safeOptions.tasteProfile : loadEditorialTasteProfile();

  const engine =
    safeOptions.reasoningEngine ??
    new GeminiWithWorkersAiFallbackClient({
      geminiApiKey,
      geminiModel: env.GEMINI_MODEL,
      cloudflareAccountId: cfAccountId,
      cloudflareWorkersAiToken: cfWorkersAiToken,
      cloudflareWorkersAiModel: env.CLOUDFLARE_WORKERS_AI_MODEL,
      editorialRulesMarkdown: safeOptions.editorialRulesMarkdown,
      tasteProfile: effectiveTasteProfile,
      tasteFeedback: safeOptions.tasteFeedback,
      fetchFn: safeOptions.fetchFn,
    });
  const rawMaxStage2 = safeOptions.maxStage2Candidates ?? 20;
  const maxStage2 = Number.isFinite(rawMaxStage2) ? Math.max(0, Math.floor(rawMaxStage2)) : 20;
  const rawMaxDrafts = safeOptions.maxDrafts ?? 3;
  const maxDrafts = Number.isFinite(rawMaxDrafts) ? Math.max(0, Math.floor(rawMaxDrafts)) : 3;
  const rawMinScore = safeOptions.minNonObviousScore ?? 4;
  const minNonObviousScore = Number.isFinite(rawMinScore)
    ? Math.max(1, Math.min(5, Math.floor(rawMinScore)))
    : 4;
  const envStrictRaw = env.PIPELINE_STRICT_EDITORIAL_GATE?.trim().toLowerCase();
  const strictEditorialGate =
    safeOptions.strictEditorialGate ?? (envStrictRaw === 'true' || envStrictRaw === '1');
  const envMaxPenaltyRaw = env.PIPELINE_MAX_STYLE_PENALTY?.trim();
  const parsedEnvPenalty =
    envMaxPenaltyRaw !== undefined && envMaxPenaltyRaw !== ''
      ? Number(envMaxPenaltyRaw)
      : undefined;
  const normalizedOptionPenalty =
    typeof safeOptions.maxStylePenalty === 'number' &&
    Number.isFinite(safeOptions.maxStylePenalty) &&
    safeOptions.maxStylePenalty >= 0
      ? Math.floor(safeOptions.maxStylePenalty)
      : undefined;
  const maxStylePenalty =
    normalizedOptionPenalty ??
    (parsedEnvPenalty !== undefined && Number.isFinite(parsedEnvPenalty) && parsedEnvPenalty >= 0
      ? Math.floor(parsedEnvPenalty)
      : undefined);

  // Stage 1: Collect & Deduplicate
  let items: RawCollectedItem[];
  let duplicateCount = 0;
  let stage1Errors: string[] = [];

  if (Array.isArray(safeOptions.precollectedItems)) {
    items = safeOptions.precollectedItems.filter(
      (it): it is RawCollectedItem => Boolean(it && typeof it === 'object'),
    );
  } else {
    const s1 = await runStage1Collection({
      finnhubApiKey: env.FINNHUB_API_KEY,
      openDartApiKey: env.OPENDART_API_KEY,
      secUserAgent: env.SEC_USER_AGENT,
      ...safeOptions.stage1,
      fetchFn: safeOptions.fetchFn ?? safeOptions.stage1?.fetchFn,
    });
    items = s1.items;
    duplicateCount = s1.duplicateCount;
    stage1Errors = s1.errors;
  }

  // Stage 2: Asymmetric Pressure Prefilter (Rules + optional Gemini Flash-Lite batch reranker)
  const useLite = safeOptions.useLiteReranker ?? (!safeOptions.reasoningEngine && Boolean(geminiApiKey));
  const prefilter = runStage2Prefilter(items, {
    maxCandidates: useLite ? Math.max(40, maxStage2) : maxStage2,
  });
  const rawItemAudit: RawItemAuditRecord[] = prefilter.filteredOut.map((f) => ({
    item: f.item,
    filterStatus: 'filtered_out',
    triggerPattern: 'none',
  }));

  let stage2Candidates = prefilter.passed;
  let usedLiteReranker = false;
  if (useLite && stage2Candidates.length > 0) {
    const reranked = await rerankCandidatesWithGeminiLite(stage2Candidates, {
      geminiApiKey,
      geminiLiteModel: env.GEMINI_LITE_MODEL,
      maxKeep: maxStage2,
      tasteFeedback: safeOptions.tasteFeedback,
      tasteProfile: effectiveTasteProfile,
      fetchFn: safeOptions.fetchFn,
    });
    usedLiteReranker = reranked.usedLiteAi;
    stage2Candidates = reranked.kept;
    for (const dropped of reranked.dropped) {
      rawItemAudit.push({
        item: dropped.item,
        filterStatus: 'filtered_out',
        triggerPattern: dropped.triggerPattern,
      });
    }
  }

  const robotsChecker = new RobotsChecker({ fetchFn: safeOptions.fetchFn });
  const transientReadStats: Record<TransientReadStatus, number> = {
    extracted_in_memory: 0,
    robots_disallowed_fallback: 0,
    paywall_fallback: 0,
    http_blocked_fallback: 0,
    fetch_error_fallback: 0,
  };

  const providersSet = new Set<LlmProviderUsed>();
  let fallbackUsed = false;
  const passedEntries: Array<{
    draft: BriefingDraftPayload;
    item: RawCollectedItem;
    triggerPattern: (typeof stage2Candidates)[number]['triggerPattern'];
    newContextualEntities: MasterCompanySeed[];
    resolvedCompanies: MasterCompanySeed[];
  }> = [];
  const newContextualMap = new Map<string, MasterCompanySeed>();
  const referencedCompaniesMap = new Map<string, MasterCompanySeed>();
  const rejectedCandidates: RejectedCandidateSummary[] = [];

  if (!hasAiCredentials && stage2Candidates.length > 0) {
    warnings.push(
      'AI API 키가 설정되지 않아 3단계 추론을 건너뛰었습니다. 루트 .env에 GEMINI_API_KEY (또는 Cloudflare Workers AI 키)를 설정하세요.',
    );
    for (const candidate of stage2Candidates) {
      rejectedCandidates.push({
        title: candidate.item.title,
        sourceUrl: candidate.item.url,
        gate: 'ai_error',
        reason: 'No AI API key configured',
      });
    }
  } else {
    // Stage 2b (Transient Reader) -> Stage 3 (AI Reasoning + 3 Hard Gates)
    for (const candidate of stage2Candidates) {
      const transientCtx = safeOptions.skipTransientFetch
        ? {
            item: candidate.item,
            readStatus: 'fetch_error_fallback' as TransientReadStatus,
            getTransientText: () => `${candidate.item.title}\n${candidate.item.snippet}`,
            dispose: () => {},
          }
        : await readArticleTransiently(candidate.item, {
            robotsChecker,
            fetchFn: safeOptions.fetchFn,
          });

      transientReadStats[transientCtx.readStatus] += 1;

      try {
        const transientText = transientCtx.getTransientText();
        const sourceReadMode =
          transientCtx.readStatus === 'extracted_in_memory' ? 'full_article' : 'snippet_only';
        const reasoning = await engine.analyzeSecondOrder(
          candidate.item,
          candidate.triggerPattern,
          transientText,
          safeOptions.tasteFeedback,
        );
        providersSet.add(reasoning.provider);
        if (reasoning.fallbackUsed) fallbackUsed = true;

        const gateResult = verifySecondOrderCandidate(candidate.item, reasoning.output, resolver, {
          minNonObviousScore,
          transientText,
          sourceReadMode,
          strictEditorialGate,
          maxStylePenalty,
        });
        warnings.push(...gateResult.warnings);

        if (gateResult.passed) {
          passedEntries.push({
            draft: gateResult.draft,
            item: candidate.item,
            triggerPattern: candidate.triggerPattern,
            newContextualEntities: gateResult.newContextualEntities,
            resolvedCompanies: gateResult.resolvedCompanies,
          });
        } else {
          rejectedCandidates.push({
            title: candidate.item.title,
            sourceUrl: candidate.item.url,
            gate: gateResult.gate,
            reason: gateResult.reason,
          });
          rawItemAudit.push({
            item: candidate.item,
            filterStatus: 'passed',
            triggerPattern: candidate.triggerPattern,
          });
        }
      } catch (err) {
        // Do NOT add unanalyzed ai_error candidates to rawItemAudit so transient API outages
        // or misconfigured keys never blacklist good candidates in raw_items for 14 days.
        const msg = err instanceof Error ? err.message : String(err);
        rejectedCandidates.push({
          title: candidate.item.title,
          sourceUrl: candidate.item.url,
          gate: 'ai_error',
          reason: redactErrorSecrets(msg, env),
        });
      } finally {
        // Strictly discard in-memory article body immediately after Stage 3 inference
        transientCtx.dispose();
      }
    }
  }

  // Sort verified drafts by non-obviousness score desc and keep top N (default 3 max/day).
  // Only kept top drafts are marked 'drafted' in rawItemAudit; overflow candidates are recorded as 'passed'.
  passedEntries.sort(
    (a, b) =>
      b.draft.nonObviousScore - a.draft.nonObviousScore ||
      String(b.item.publishedAt ?? '').localeCompare(String(a.item.publishedAt ?? '')) ||
      String(a.item.urlHash ?? '').localeCompare(String(b.item.urlHash ?? '')),
  );
  const keptEntries = passedEntries.slice(0, maxDrafts);
  const overflowEntries = passedEntries.slice(maxDrafts);

  for (const entry of keptEntries) {
    for (const ctx of entry.newContextualEntities) {
      newContextualMap.set(ctx.id, ctx);
    }
    for (const comp of entry.resolvedCompanies) {
      referencedCompaniesMap.set(comp.id, comp);
    }
    rawItemAudit.push({
      item: entry.item,
      filterStatus: 'drafted',
      triggerPattern: entry.triggerPattern,
    });
  }
  for (const entry of overflowEntries) {
    rawItemAudit.push({
      item: entry.item,
      filterStatus: 'passed',
      triggerPattern: entry.triggerPattern,
    });
  }

  const topDrafts = keptEntries.map((e) => e.draft);

  return {
    collectedCount: items.length,
    duplicateCount,
    stage1Errors,
    prefilterPassedCount: stage2Candidates.length,
    prefilterRejectedCount: items.length - stage2Candidates.length,
    usedLiteReranker,
    masterCompanyCount: resolver.getAll().length,
    transientReadStats,
    aiProvidersUsed: Array.from(providersSet),
    fallbackUsed,
    verifiedDrafts: topDrafts,
    newContextualEntities: Array.from(newContextualMap.values()),
    referencedCompanies: Array.from(referencedCompaniesMap.values()),
    rejectedCandidates,
    rawItemAudit,
    warnings,
  };
}

export function formatPipelineMarkdownSummary(
  summary: PipelineRunSummary,
  options: { dryRun?: boolean; savedCount?: number } = {},
): string {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const safeSummary = summary && typeof summary === 'object' ? summary : ({} as Partial<PipelineRunSummary>);
  const verifiedDrafts: readonly BriefingDraftPayload[] = Array.isArray(safeSummary.verifiedDrafts)
    ? safeSummary.verifiedDrafts
    : [];
  const rejectedCandidates: readonly RejectedCandidateSummary[] = Array.isArray(
    safeSummary.rejectedCandidates,
  )
    ? safeSummary.rejectedCandidates
    : [];
  const aiProvidersUsed: readonly LlmProviderUsed[] = Array.isArray(safeSummary.aiProvidersUsed)
    ? safeSummary.aiProvidersUsed
    : [];
  const stage1Errors: readonly string[] = Array.isArray(safeSummary.stage1Errors)
    ? safeSummary.stage1Errors
    : [];
  const warnings: readonly string[] = Array.isArray(safeSummary.warnings)
    ? safeSummary.warnings
    : [];
  const lines: string[] = [
    `## 2차 연쇄 효과 파이프라인 실행 요약 ${safeOptions.dryRun ? '(DRY RUN)' : ''}`,
    '',
    `| 지표 | 건수 |`,
    `|---|---:|`,
    `| 1단계 신규 수집 (중복 제외) | ${safeSummary.collectedCount ?? 0}건 (중복 제거 ${safeSummary.duplicateCount ?? 0}건) |`,
    `| 2단계 비대칭 압력 통과 | ${safeSummary.prefilterPassedCount ?? 0}건 (노이즈 탈락 ${safeSummary.prefilterRejectedCount ?? 0}건) |`,
    `| 3단계 3중 검증 통과 초안 | **${verifiedDrafts.length}건** |`,
    `| 3단계 검증 탈락 | ${rejectedCandidates.length}건 |`,
    `| 사용 AI 엔진 | ${aiProvidersUsed.join(', ') || '없음'} (폴백: ${safeSummary.fallbackUsed ? '예' : '아니오'}) |`,
  ];
  if (typeof safeOptions.savedCount === 'number' && Number.isFinite(safeOptions.savedCount)) {
    lines.push(`| 4단계 D1 초안 적재 | ${safeOptions.savedCount}건 |`);
  }
  lines.push('');

  if (verifiedDrafts.length > 0) {
    lines.push('### 생성된 초안 목록 (`status = draft`)');
    for (const d of verifiedDrafts) {
      if (!d || typeof d !== 'object') continue;
      lines.push(
        `- **[${d.nonObviousScore}/5 · ${d.sectorCode} · ${d.marketScope}]** ${d.title} ([원문](${escapeMarkdownLinkUrl(d.sourceUrl)}))`,
      );
    }
    lines.push('');
  }

  if (stage1Errors.length > 0) {
    lines.push('### 1단계 소스 경고/스킵');
    for (const e of stage1Errors.slice(0, 10)) {
      lines.push(`- ${e}`);
    }
    lines.push('');
  }

  const aiErrors = rejectedCandidates.filter((r) => r && r.gate === 'ai_error');
  if (warnings.length > 0 || aiErrors.length > 0) {
    lines.push('### 파이프라인 경고 및 3단계 AI 오류');
    for (const w of warnings.slice(0, 10)) {
      lines.push(`- [경고] ${w}`);
    }
    const uniqueAiReasons = Array.from(new Set(aiErrors.map((e) => e.reason)));
    for (const reason of uniqueAiReasons.slice(0, 5)) {
      const count = aiErrors.filter((e) => e.reason === reason).length;
      lines.push(`- [AI 오류 ×${count}] ${reason}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export interface PipelineCliOptions {
  argv?: readonly string[];
  env?: NodeJS.ProcessEnv;
  d1StateDir?: string;
  sqlitePath?: string;
  stepSummaryPath?: string;
  pipelineOptions?: PipelineRunOptions;
  fetchFn?: typeof fetch;
  log?: (msg: string) => void;
}

export interface PipelineCliResult {
  mode: 'dry-run' | 'local' | 'remote';
  summary: PipelineRunSummary;
  savedCount: number;
  saveResult?: SaveDraftsResult;
  sqlitePath?: string;
  markdownSummary: string;
}

export async function runPipelineCli(
  options: PipelineCliOptions = {},
): Promise<PipelineCliResult> {
  const safeOptions: PipelineCliOptions = options && typeof options === 'object' ? options : {};
  const argv = Array.isArray(safeOptions.argv) ? safeOptions.argv : process.argv.slice(2);
  const env = safeOptions.env ?? process.env;
  const log = safeOptions.log ?? ((msg: string) => console.log(msg));

  const { mode, dbPath: dbFlagPath } = parsePipelineCliFlags(argv);

  // Fail fast before network/LLM execution when local DB, remote credentials, or AI keys are missing
  let resolvedSqlitePath: string | undefined;
  let siteUrl = '';
  let ingestToken = '';

  if (mode === 'local') {
    resolvedSqlitePath = findLocalWranglerD1SqlitePath({
      sqlitePath: safeOptions.sqlitePath ?? dbFlagPath,
      d1StateDir: safeOptions.d1StateDir,
      env,
    });
  } else if (mode === 'remote') {
    siteUrl = env.PROD_SITE_URL?.trim() ?? '';
    ingestToken = env.INGEST_API_TOKEN?.trim() ?? '';
    if (!siteUrl || !ingestToken) {
      throw new Error(
        'PROD_SITE_URL and INGEST_API_TOKEN are required when neither --dry-run nor --local is set. Use --local to save drafts into local Wrangler D1, or --dry-run to preview.',
      );
    }
    siteUrl = normalizeIngestSiteUrl(siteUrl);
    if (/[^\x21-\x7e]/.test(ingestToken)) {
      throw new Error('Invalid ingest API token');
    }
  }

  const hasAiCreds = Boolean(
    safeOptions.pipelineOptions?.reasoningEngine ||
      env.GEMINI_API_KEY?.trim() ||
      (env.CLOUDFLARE_ACCOUNT_ID?.trim() && env.CLOUDFLARE_WORKERS_AI_TOKEN?.trim()),
  );
  if (mode !== 'dry-run' && !hasAiCreds) {
    throw new Error(
      'GEMINI_API_KEY (or CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_WORKERS_AI_TOKEN) is required in --local / remote mode. Add it to the root .env file, or use --dry-run to preview Stage 1-2 collection.',
    );
  }

  // Load previously processed raw_items url_hash set AND recent operator published/archived taste signals
  let existingUrlHashes = safeOptions.pipelineOptions?.stage1?.existingUrlHashes;
  let tasteFeedback = safeOptions.pipelineOptions?.tasteFeedback;
  if ((!existingUrlHashes && !safeOptions.pipelineOptions?.precollectedItems) || !tasteFeedback) {
    if (mode === 'local' && resolvedSqlitePath) {
      const db = openLocalWranglerD1(resolvedSqlitePath);
      try {
        if (!existingUrlHashes && !safeOptions.pipelineOptions?.precollectedItems) {
          existingUrlHashes = readExistingRawUrlHashesFromLocalSqlite(db);
        }
        if (!tasteFeedback) {
          tasteFeedback = readOperatorTasteFeedbackFromLocalSqlite(db);
        }
      } finally {
        db.close();
      }
    } else if (mode === 'remote') {
      const state = await fetchIngestState(siteUrl, ingestToken, safeOptions.fetchFn);
      if (!existingUrlHashes && !safeOptions.pipelineOptions?.precollectedItems) {
        existingUrlHashes = state.urlHashes;
      }
      if (!tasteFeedback) {
        tasteFeedback = state.tasteFeedback;
      }
    }
  }

  const summary = await runFourStagePipeline({
    env,
    loadFullCompanyMaster:
      safeOptions.pipelineOptions?.loadFullCompanyMaster ??
      (!safeOptions.pipelineOptions?.resolver && !safeOptions.pipelineOptions?.precollectedItems),
    ...safeOptions.pipelineOptions,
    tasteFeedback,
    stage1: {
      ...safeOptions.pipelineOptions?.stage1,
      existingUrlHashes,
    },
    fetchFn: safeOptions.fetchFn ?? safeOptions.pipelineOptions?.fetchFn,
  });

  const companiesToEnsure = Array.from(
    new Map(
      [...summary.referencedCompanies, ...summary.newContextualEntities].map((c) => [c.id, c]),
    ).values(),
  );

  let saveResult: SaveDraftsResult | undefined;
  let savedCount = 0;

  if (mode === 'local' && resolvedSqlitePath) {
    const db = openLocalWranglerD1(resolvedSqlitePath);
    try {
      saveResult = saveDraftsToLocalSqlite(
        db,
        summary.verifiedDrafts,
        summary.rawItemAudit,
        companiesToEnsure,
      );
      savedCount = saveResult.savedBriefings;
    } finally {
      db.close();
    }
  } else if (
    mode === 'remote' &&
    (summary.verifiedDrafts.length > 0 || summary.rawItemAudit.length > 0)
  ) {
    saveResult = await pushDraftsToIngestApi(
      siteUrl,
      ingestToken,
      summary.verifiedDrafts,
      summary.rawItemAudit,
      companiesToEnsure,
      safeOptions.fetchFn,
    );
    savedCount = saveResult.savedBriefings;
  }

  const markdownSummary = formatPipelineMarkdownSummary(summary, {
    dryRun: mode === 'dry-run',
    savedCount: mode === 'dry-run' ? undefined : savedCount,
  });

  log(markdownSummary);
  if (mode === 'local' && resolvedSqlitePath) {
    log(
      `[run-pipeline] local D1 updated (${resolvedSqlitePath}): saved=${saveResult?.savedBriefings ?? 0}, skipped=${saveResult?.skippedExisting ?? 0}, rawItems=${saveResult?.upsertedRawItems ?? 0}. Inspect drafts in D1 (briefings table, status='draft').`,
    );
  }

  const rawSummaryPath = safeOptions.stepSummaryPath ?? env.GITHUB_STEP_SUMMARY ?? '';
  const summaryPath = typeof rawSummaryPath === 'string' ? rawSummaryPath.trim() : '';
  if (summaryPath && !summaryPath.includes('\0')) {
    fs.appendFileSync(summaryPath, `${markdownSummary}\n`, 'utf-8');
  }

  return {
    mode,
    summary,
    savedCount,
    saveResult,
    sqlitePath: resolvedSqlitePath,
    markdownSummary,
  };
}

// Direct CLI execution (`npm run pipeline:run -- --dry-run` or `npm run pipeline:run -- --local`)
if (isDirectCliExecution(import.meta.url)) {
  loadRootEnv();
  runPipelineCli().catch((err) => {
    const rawMsg = err instanceof Error ? err.stack ?? err.message : String(err);
    console.error(
      '[run-pipeline] failed:',
      redactSecrets(rawMsg, [
        process.env.GEMINI_API_KEY,
        process.env.CLOUDFLARE_WORKERS_AI_TOKEN,
        process.env.INGEST_API_TOKEN,
        process.env.FINNHUB_API_KEY,
        process.env.OPENDART_API_KEY,
      ]),
    );
    process.exit(1);
  });
}
