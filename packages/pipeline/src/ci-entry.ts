import fs from 'node:fs';
import { isDirectCliExecution, loadRootEnv } from './env.js';
import { normalizeIngestSiteUrl, redactSecrets } from './filter/index.js';
import {
  formatPipelineMarkdownSummary,
  runFourStagePipeline,
  type PipelineRunOptions,
} from './run-pipeline.js';
import { fetchIngestState, pushDraftsToIngestApi } from './storage/save-drafts.js';

export interface CiRunnerOptions {
  dryRun?: boolean;
  prodSiteUrl?: string;
  ingestApiToken?: string;
  stepSummaryPath?: string;
  pipelineOptions?: PipelineRunOptions;
  fetchFn?: typeof fetch;
}

export interface CiRunnerResult {
  dryRun: boolean;
  savedCount: number;
  markdownSummary: string;
  verifiedDraftCount: number;
}

export async function runCiEntrypoint(options: CiRunnerOptions = {}): Promise<CiRunnerResult> {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const dryRun =
    safeOptions.dryRun ?? (process.env.DRY_RUN === 'true' || process.argv.includes('--dry-run'));
  let prodSiteUrl = (safeOptions.prodSiteUrl ?? process.env.PROD_SITE_URL ?? '').trim();
  const ingestToken = (safeOptions.ingestApiToken ?? process.env.INGEST_API_TOKEN ?? '').trim();
  const stepSummaryPath = (
    safeOptions.stepSummaryPath ??
    process.env.GITHUB_STEP_SUMMARY ??
    ''
  ).trim();

  if (!dryRun && (!prodSiteUrl || !ingestToken)) {
    const missing: string[] = [];
    if (!prodSiteUrl) missing.push('PROD_SITE_URL');
    if (!ingestToken) missing.push('INGEST_API_TOKEN');
    throw new Error(
      `Missing required environment variable(s) when DRY_RUN is false: ${missing.join(', ')} (both PROD_SITE_URL and INGEST_API_TOKEN are required)`,
    );
  }
  if (!dryRun) {
    prodSiteUrl = normalizeIngestSiteUrl(prodSiteUrl);
    if (/[^\x21-\x7e]/.test(ingestToken)) {
      throw new Error('Invalid ingest API token');
    }
  }

  // Fetch already-processed raw_items hashes + recent operator published/archived titles from prod D1
  let existingUrlHashes = safeOptions.pipelineOptions?.stage1?.existingUrlHashes;
  let tasteFeedback = safeOptions.pipelineOptions?.tasteFeedback;
  if (
    !dryRun &&
    prodSiteUrl &&
    ingestToken &&
    ((!existingUrlHashes && !safeOptions.pipelineOptions?.precollectedItems) || !tasteFeedback)
  ) {
    const state = await fetchIngestState(prodSiteUrl, ingestToken, safeOptions.fetchFn);
    if (!existingUrlHashes && !safeOptions.pipelineOptions?.precollectedItems) {
      existingUrlHashes = state.urlHashes;
    }
    if (!tasteFeedback) {
      tasteFeedback = state.tasteFeedback;
    }
  }

  const summary = await runFourStagePipeline({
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

  let savedCount = 0;
  if (!dryRun && (summary.verifiedDrafts.length > 0 || summary.rawItemAudit.length > 0)) {
    // Ensure all referenced listed stocks & new contextual entities exist in D1 before inserting edges
    const companiesToEnsure = Array.from(
      new Map(
        [...summary.referencedCompanies, ...summary.newContextualEntities].map((c) => [c.id, c]),
      ).values(),
    );
    const pushRes = await pushDraftsToIngestApi(
      prodSiteUrl,
      ingestToken,
      summary.verifiedDrafts,
      summary.rawItemAudit,
      companiesToEnsure,
      safeOptions.fetchFn,
    );
    savedCount = pushRes.savedBriefings;
  }

  const markdownSummary = formatPipelineMarkdownSummary(summary, {
    dryRun,
    savedCount: dryRun ? undefined : savedCount,
  });

  if (stepSummaryPath && !stepSummaryPath.includes('\0')) {
    fs.appendFileSync(stepSummaryPath, `${markdownSummary}\n`, 'utf-8');
  }

  return {
    dryRun,
    savedCount,
    markdownSummary,
    verifiedDraftCount: summary.verifiedDrafts.length,
  };
}

if (isDirectCliExecution(import.meta.url)) {
  loadRootEnv();
  runCiEntrypoint()
    .then((res) => {
      console.log(res.markdownSummary);
    })
    .catch((err) => {
      const rawMsg = err instanceof Error ? err.stack ?? err.message : String(err);
      console.error(
        '[ci-entry] fatal:',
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
