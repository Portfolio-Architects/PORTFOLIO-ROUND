import fs from 'node:fs';
import { isDirectCliExecution, loadRootEnv } from './env.js';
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
  const dryRun = options.dryRun ?? (process.env.DRY_RUN === 'true' || process.argv.includes('--dry-run'));
  const prodSiteUrl = (options.prodSiteUrl ?? process.env.PROD_SITE_URL ?? '').trim();
  const ingestToken = (options.ingestApiToken ?? process.env.INGEST_API_TOKEN ?? '').trim();
  const stepSummaryPath = options.stepSummaryPath ?? process.env.GITHUB_STEP_SUMMARY ?? '';

  if (!dryRun && (!prodSiteUrl || !ingestToken)) {
    const missing: string[] = [];
    if (!prodSiteUrl) missing.push('PROD_SITE_URL');
    if (!ingestToken) missing.push('INGEST_API_TOKEN');
    throw new Error(
      `Missing required environment variable(s) when DRY_RUN is false: ${missing.join(', ')} (both PROD_SITE_URL and INGEST_API_TOKEN are required)`,
    );
  }

  // Fetch already-processed raw_items hashes + recent operator published/archived titles from prod D1
  let existingUrlHashes = options.pipelineOptions?.stage1?.existingUrlHashes;
  let tasteFeedback = options.pipelineOptions?.tasteFeedback;
  if (
    !dryRun &&
    prodSiteUrl &&
    ingestToken &&
    ((!existingUrlHashes && !options.pipelineOptions?.precollectedItems) || !tasteFeedback)
  ) {
    const state = await fetchIngestState(prodSiteUrl, ingestToken, options.fetchFn);
    if (!existingUrlHashes && !options.pipelineOptions?.precollectedItems) {
      existingUrlHashes = state.urlHashes;
    }
    if (!tasteFeedback) {
      tasteFeedback = state.tasteFeedback;
    }
  }

  const summary = await runFourStagePipeline({
    loadFullCompanyMaster:
      options.pipelineOptions?.loadFullCompanyMaster ??
      (!options.pipelineOptions?.resolver && !options.pipelineOptions?.precollectedItems),
    ...options.pipelineOptions,
    tasteFeedback,
    stage1: {
      ...options.pipelineOptions?.stage1,
      existingUrlHashes,
    },
    fetchFn: options.fetchFn ?? options.pipelineOptions?.fetchFn,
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
      options.fetchFn,
    );
    savedCount = pushRes.savedBriefings;
  }

  const markdownSummary = formatPipelineMarkdownSummary(summary, {
    dryRun,
    savedCount: dryRun ? undefined : savedCount,
  });

  if (stepSummaryPath) {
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
      console.error('[ci-entry] fatal:', err);
      process.exit(1);
    });
}
