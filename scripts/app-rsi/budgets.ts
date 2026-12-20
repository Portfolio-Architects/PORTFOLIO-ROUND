import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EngineeringBudgetsSchema,
  type EngineeringBudgets,
  type EngineeringReport,
} from './types.js';

export function resolveRepoRoot(): string {
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(thisDir, '../..');
}

export function getDefaultBudgetsPath(repoRoot = resolveRepoRoot()): string {
  return path.join(repoRoot, 'editorial', 'app-engineering-budgets.json');
}

export const DEFAULT_ENGINEERING_BUDGETS: EngineeringBudgets = {
  version: 1,
  updatedAt: '2026-12-10',
  bundle: {
    maxTotalClientJsGzipKb: 450,
    maxSingleClientChunkGzipKb: 160,
    maxTotalClientCssGzipKb: 35,
    maxTotalClientDataJsonGzipKb: 120,
    maxWorkerBundleGzipKb: 900,
  },
  runtime: {
    maxProdTtfbMs: 900,
    minProdAvailabilityPct: 99,
  },
  codeQuality: {
    maxSuppressionCount: 5,
    maxSkippedTests: 0,
    maxOversizedFiles: 20,
    oversizedFileLineThreshold: 800,
    maxAstroHints: 10,
  },
  rsi: {
    minEngineeringScore: 80,
    maxScoreRegressionTolerance: 1.5,
    maxInvestorLifeReportAgeDays: 14,
    maxTasteChoiceLogEntries: 20,
    minInvestorLifeFitnessScore: 95,
    maxPipelineReportAgeDays: 14,
    minPipelineHealthScore: 85,
  },
};

export function loadEngineeringBudgets(
  filePath = getDefaultBudgetsPath(),
): EngineeringBudgets {
  if (!fs.existsSync(filePath)) {
    return structuredClone(DEFAULT_ENGINEERING_BUDGETS);
  }
  const raw = fs.readFileSync(filePath, 'utf-8').trim();
  if (!raw) {
    return structuredClone(DEFAULT_ENGINEERING_BUDGETS);
  }
  return EngineeringBudgetsSchema.parse(JSON.parse(raw));
}

export function writeFileAtomicUtf8(filePath: string, content: string): void {
  if (typeof filePath !== 'string' || !filePath.trim() || filePath.includes('\0')) {
    throw new Error('Invalid file path for atomic write');
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tempPath, content, 'utf-8');
    fs.renameSync(tempPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // Ignore temp file cleanup error
    }
    throw err;
  }
}

export function saveEngineeringBudgets(
  budgets: EngineeringBudgets,
  filePath = getDefaultBudgetsPath(),
): void {
  const validated = EngineeringBudgetsSchema.parse(budgets);
  writeFileAtomicUtf8(filePath, `${JSON.stringify(validated, null, 2)}\n`);
}

/**
 * Anti-Goodhart monotonic budget verification.
 * Flags any threshold edited in a weaker direction (higher max* or lower min*).
 */
export function detectBudgetLoosening(
  baseline: EngineeringBudgets,
  candidate: EngineeringBudgets,
): string[] {
  const violations: string[] = [];
  if (
    !baseline ||
    !candidate ||
    !baseline.bundle ||
    !candidate.bundle ||
    !baseline.runtime ||
    !candidate.runtime ||
    !baseline.codeQuality ||
    !candidate.codeQuality ||
    !baseline.rsi ||
    !candidate.rsi
  ) {
    return ['Budget loosened: missing or malformed baseline/candidate budget object'];
  }

  const checkMax = (label: string, prev: number, next: number) => {
    if (!Number.isFinite(prev) || !Number.isFinite(next) || next > prev) {
      violations.push(`Budget loosened (${label}): ${prev} -> ${next}`);
    }
  };
  const checkMin = (label: string, prev: number, next: number) => {
    if (!Number.isFinite(prev) || !Number.isFinite(next) || next < prev) {
      violations.push(`Budget loosened (${label}): ${prev} -> ${next}`);
    }
  };

  checkMax(
    'bundle.maxTotalClientJsGzipKb',
    baseline.bundle.maxTotalClientJsGzipKb,
    candidate.bundle.maxTotalClientJsGzipKb,
  );
  checkMax(
    'bundle.maxSingleClientChunkGzipKb',
    baseline.bundle.maxSingleClientChunkGzipKb,
    candidate.bundle.maxSingleClientChunkGzipKb,
  );
  checkMax(
    'bundle.maxTotalClientCssGzipKb',
    baseline.bundle.maxTotalClientCssGzipKb,
    candidate.bundle.maxTotalClientCssGzipKb,
  );
  if (typeof baseline.bundle.maxTotalClientDataJsonGzipKb === 'number') {
    if (typeof candidate.bundle.maxTotalClientDataJsonGzipKb !== 'number') {
      violations.push(
        `Budget loosened (bundle.maxTotalClientDataJsonGzipKb): ${baseline.bundle.maxTotalClientDataJsonGzipKb} -> uncapped`,
      );
    } else {
      checkMax(
        'bundle.maxTotalClientDataJsonGzipKb',
        baseline.bundle.maxTotalClientDataJsonGzipKb,
        candidate.bundle.maxTotalClientDataJsonGzipKb,
      );
    }
  }
  checkMax(
    'bundle.maxWorkerBundleGzipKb',
    baseline.bundle.maxWorkerBundleGzipKb,
    candidate.bundle.maxWorkerBundleGzipKb,
  );

  checkMax(
    'runtime.maxProdTtfbMs',
    baseline.runtime.maxProdTtfbMs,
    candidate.runtime.maxProdTtfbMs,
  );
  checkMin(
    'runtime.minProdAvailabilityPct',
    baseline.runtime.minProdAvailabilityPct,
    candidate.runtime.minProdAvailabilityPct,
  );

  checkMax(
    'codeQuality.maxSuppressionCount',
    baseline.codeQuality.maxSuppressionCount,
    candidate.codeQuality.maxSuppressionCount,
  );
  checkMax(
    'codeQuality.maxSkippedTests',
    baseline.codeQuality.maxSkippedTests,
    candidate.codeQuality.maxSkippedTests,
  );
  checkMax(
    'codeQuality.maxOversizedFiles',
    baseline.codeQuality.maxOversizedFiles,
    candidate.codeQuality.maxOversizedFiles,
  );
  checkMax(
    'codeQuality.oversizedFileLineThreshold',
    baseline.codeQuality.oversizedFileLineThreshold,
    candidate.codeQuality.oversizedFileLineThreshold,
  );
  checkMax(
    'codeQuality.maxAstroHints',
    baseline.codeQuality.maxAstroHints,
    candidate.codeQuality.maxAstroHints,
  );

  checkMin(
    'rsi.minEngineeringScore',
    baseline.rsi.minEngineeringScore,
    candidate.rsi.minEngineeringScore,
  );
  checkMax(
    'rsi.maxScoreRegressionTolerance',
    baseline.rsi.maxScoreRegressionTolerance,
    candidate.rsi.maxScoreRegressionTolerance,
  );
  checkMax(
    'rsi.maxInvestorLifeReportAgeDays',
    baseline.rsi.maxInvestorLifeReportAgeDays,
    candidate.rsi.maxInvestorLifeReportAgeDays,
  );
  checkMax(
    'rsi.maxTasteChoiceLogEntries',
    baseline.rsi.maxTasteChoiceLogEntries,
    candidate.rsi.maxTasteChoiceLogEntries,
  );
  checkMin(
    'rsi.minInvestorLifeFitnessScore',
    baseline.rsi.minInvestorLifeFitnessScore,
    candidate.rsi.minInvestorLifeFitnessScore,
  );
  if (typeof baseline.rsi.maxPipelineReportAgeDays === 'number') {
    if (typeof candidate.rsi.maxPipelineReportAgeDays !== 'number') {
      violations.push(
        `Budget loosened (rsi.maxPipelineReportAgeDays): ${baseline.rsi.maxPipelineReportAgeDays} -> uncapped`,
      );
    } else {
      checkMax(
        'rsi.maxPipelineReportAgeDays',
        baseline.rsi.maxPipelineReportAgeDays,
        candidate.rsi.maxPipelineReportAgeDays,
      );
    }
  }
  if (typeof baseline.rsi.minPipelineHealthScore === 'number') {
    if (typeof candidate.rsi.minPipelineHealthScore !== 'number') {
      violations.push(
        `Budget loosened (rsi.minPipelineHealthScore): ${baseline.rsi.minPipelineHealthScore} -> uncapped`,
      );
    } else {
      checkMin(
        'rsi.minPipelineHealthScore',
        baseline.rsi.minPipelineHealthScore,
        candidate.rsi.minPipelineHealthScore,
      );
    }
  }

  return violations;
}

export interface BudgetRatchetChange {
  field: string;
  before: number | null;
  after: number;
  observed: number;
}

export interface BudgetRatchetResult {
  changed: boolean;
  nextBudgets: EngineeringBudgets;
  changes: BudgetRatchetChange[];
}

function roundUpToStep(value: number, step: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0) return Number.NaN;
  const rounded = Math.ceil(value / step) * step;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Computes strictly tighter engineering budgets from verified report measurements
 * while leaving a 10% operational headroom buffer so minor noise doesn't cause churn.
 * Never loosens any threshold.
 */
export function computeRatchetedBudgets(
  current: EngineeringBudgets,
  report: EngineeringReport,
  today = new Date().toISOString().slice(0, 10),
): BudgetRatchetResult {
  const safeCurrent =
    current && typeof current === 'object' ? current : DEFAULT_ENGINEERING_BUDGETS;
  const next: EngineeringBudgets = structuredClone(safeCurrent);
  const changes: BudgetRatchetChange[] = [];

  if (
    !report ||
    !report.qualityGates?.lint ||
    !report.qualityGates?.typecheck ||
    !report.qualityGates?.build ||
    !report.qualityGates?.unitTests ||
    !report.staticAudit?.routeInventory ||
    !report.staticAudit?.migrations ||
    !report.staticAudit?.codeHygiene ||
    !report.bundle ||
    !report.score
  ) {
    return {
      changed: false,
      nextBudgets: next,
      changes: [],
    };
  }

  // Never ratchet budgets from a failed, partially-skipped, or invariant-violating engineering report
  const mandatoryGatesPassed =
    report.qualityGates.lint.status === 'passed' &&
    report.qualityGates.typecheck.status === 'passed' &&
    report.qualityGates.build.status === 'passed' &&
    report.qualityGates.unitTests.status === 'passed' &&
    report.staticAudit.editorialSchemasValid &&
    report.staticAudit.routeInventory.unguardedMutationApis.length === 0 &&
    report.staticAudit.routeInventory.missingNoStoreMutationApis.length === 0 &&
    report.staticAudit.migrations.monotonic &&
    report.staticAudit.codeHygiene.rawSetHtmlCount === 0 &&
    report.staticAudit.codeHygiene.focusedTestCount === 0 &&
    report.staticAudit.codeHygiene.skippedTestCount <= current.codeQuality.maxSkippedTests &&
    report.staticAudit.codeHygiene.totalSuppressions <= current.codeQuality.maxSuppressionCount &&
    (report.bundle.workerNodeBuiltinLeaks ?? []).length === 0;
  if (!mandatoryGatesPassed) {
    return {
      changed: false,
      nextBudgets: next,
      changes: [],
    };
  }

  const tightenMax = (
    field: string,
    currentVal: number,
    observed: number,
    proposed: number,
    assign: (val: number) => void,
  ) => {
    if (Number.isFinite(proposed) && proposed < currentVal && observed <= proposed) {
      assign(proposed);
      changes.push({ field, before: currentVal, after: proposed, observed });
    }
  };

  if (report.bundle.available) {
    const clientJsKb = Number((report.bundle.totalClientJsGzipBytes / 1024).toFixed(1));
    const singleChunkKb = report.bundle.largestClientChunk
      ? Number((report.bundle.largestClientChunk.gzipBytes / 1024).toFixed(1))
      : 0;
    const cssKb = Number((report.bundle.totalClientCssGzipBytes / 1024).toFixed(1));
    const dataJsonKb = Number(((report.bundle.totalClientDataJsonGzipBytes ?? 0) / 1024).toFixed(1));
    const workerKb = Number((report.bundle.totalWorkerGzipBytes / 1024).toFixed(1));

    if (clientJsKb > 0) {
      tightenMax(
        'bundle.maxTotalClientJsGzipKb',
        next.bundle.maxTotalClientJsGzipKb,
        clientJsKb,
        roundUpToStep(clientJsKb * 1.1, 10),
        (v) => {
          next.bundle.maxTotalClientJsGzipKb = v;
        },
      );
    }
    if (singleChunkKb > 0) {
      tightenMax(
        'bundle.maxSingleClientChunkGzipKb',
        next.bundle.maxSingleClientChunkGzipKb,
        singleChunkKb,
        roundUpToStep(singleChunkKb * 1.1, 10),
        (v) => {
          next.bundle.maxSingleClientChunkGzipKb = v;
        },
      );
    }
    if (cssKb > 0) {
      tightenMax(
        'bundle.maxTotalClientCssGzipKb',
        next.bundle.maxTotalClientCssGzipKb,
        cssKb,
        roundUpToStep(cssKb * 1.15, 5),
        (v) => {
          next.bundle.maxTotalClientCssGzipKb = v;
        },
      );
    }
    if (dataJsonKb > 0) {
      const proposedDataJsonKb = roundUpToStep(dataJsonKb * 1.15, 5);
      if (Number.isFinite(proposedDataJsonKb)) {
        if (typeof next.bundle.maxTotalClientDataJsonGzipKb !== 'number') {
          next.bundle.maxTotalClientDataJsonGzipKb = proposedDataJsonKb;
          changes.push({
            field: 'bundle.maxTotalClientDataJsonGzipKb',
            before: null,
            after: proposedDataJsonKb,
            observed: dataJsonKb,
          });
        } else {
          tightenMax(
            'bundle.maxTotalClientDataJsonGzipKb',
            next.bundle.maxTotalClientDataJsonGzipKb,
            dataJsonKb,
            proposedDataJsonKb,
            (v) => {
              next.bundle.maxTotalClientDataJsonGzipKb = v;
            },
          );
        }
      }
    }
    if (workerKb > 0) {
      tightenMax(
        'bundle.maxWorkerBundleGzipKb',
        next.bundle.maxWorkerBundleGzipKb,
        workerKb,
        roundUpToStep(workerKb * 1.1, 25),
        (v) => {
          next.bundle.maxWorkerBundleGzipKb = v;
        },
      );
    }
  }

  tightenMax(
    'codeQuality.maxSuppressionCount',
    next.codeQuality.maxSuppressionCount,
    report.staticAudit.codeHygiene.totalSuppressions,
    report.staticAudit.codeHygiene.totalSuppressions,
    (v) => {
      next.codeQuality.maxSuppressionCount = v;
    },
  );

  tightenMax(
    'codeQuality.maxOversizedFiles',
    next.codeQuality.maxOversizedFiles,
    report.staticAudit.codeHygiene.oversizedFiles.length,
    report.staticAudit.codeHygiene.oversizedFiles.length,
    (v) => {
      next.codeQuality.maxOversizedFiles = v;
    },
  );

  if (report.qualityGates.typecheck.status === 'passed') {
    tightenMax(
      'codeQuality.maxAstroHints',
      next.codeQuality.maxAstroHints,
      report.qualityGates.typecheck.astroHints,
      report.qualityGates.typecheck.astroHints,
      (v) => {
        next.codeQuality.maxAstroHints = v;
      },
    );
  }

  // Only raise minEngineeringScore floor if current verified score beats floor by >= 4 pts.
  // Use min(totalScore, coreLocalScore) so live-mode bonuses never set a floor unreachable offline.
  const floorObserved =
    typeof report.score.coreLocalScore === 'number' && Number.isFinite(report.score.coreLocalScore)
      ? Math.min(report.score.totalScore, report.score.coreLocalScore)
      : report.score.totalScore;
  if (Number.isFinite(floorObserved)) {
    const safeFloor = Math.floor(floorObserved - 3);
    if (safeFloor > next.rsi.minEngineeringScore) {
      changes.push({
        field: 'rsi.minEngineeringScore',
        before: next.rsi.minEngineeringScore,
        after: safeFloor,
        observed: floorObserved,
      });
      next.rsi.minEngineeringScore = safeFloor;
    }
  }

  const pipeRsi = report.staticAudit.subDomainRsi?.pipelineRsi;
  const maxPipeAge = next.rsi.maxPipelineReportAgeDays ?? 14;
  const pipeFresh =
    pipeRsi?.ageDays === null ||
    (typeof pipeRsi?.ageDays === 'number' &&
      Number.isFinite(pipeRsi.ageDays) &&
      pipeRsi.ageDays <= maxPipeAge);
  if (
    pipeRsi?.reportPresent &&
    pipeFresh &&
    typeof pipeRsi.healthScore === 'number' &&
    Number.isFinite(pipeRsi.healthScore)
  ) {
    const safePipeFloor = Math.min(95, Math.floor(pipeRsi.healthScore - 5));
    const currentPipeFloor = next.rsi.minPipelineHealthScore ?? 85;
    if (safePipeFloor > currentPipeFloor) {
      changes.push({
        field: 'rsi.minPipelineHealthScore',
        before: currentPipeFloor,
        after: safePipeFloor,
        observed: pipeRsi.healthScore,
      });
      next.rsi.minPipelineHealthScore = safePipeFloor;
    }
  }

  if (changes.length > 0) {
    const safeToday =
      (typeof today === 'string' && today.trim()) || new Date().toISOString().slice(0, 10);
    next.version = current.version + 1;
    next.updatedAt = safeToday;
  }

  return {
    changed: changes.length > 0,
    nextBudgets: next,
    changes,
  };
}
