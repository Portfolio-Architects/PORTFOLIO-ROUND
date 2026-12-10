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

export function saveEngineeringBudgets(
  budgets: EngineeringBudgets,
  filePath = getDefaultBudgetsPath(),
): void {
  const validated = EngineeringBudgetsSchema.parse(budgets);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(validated, null, 2)}\n`, 'utf-8');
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

  const checkMax = (label: string, prev: number, next: number) => {
    if (next > prev) {
      violations.push(`Budget loosened (${label}): ${prev} -> ${next}`);
    }
  };
  const checkMin = (label: string, prev: number, next: number) => {
    if (next < prev) {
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

  return violations;
}

export interface BudgetRatchetChange {
  field: string;
  before: number;
  after: number;
  observed: number;
}

export interface BudgetRatchetResult {
  changed: boolean;
  nextBudgets: EngineeringBudgets;
  changes: BudgetRatchetChange[];
}

function roundUpToStep(value: number, step: number): number {
  return Math.ceil(value / step) * step;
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
  const next: EngineeringBudgets = structuredClone(current);
  const changes: BudgetRatchetChange[] = [];

  // Never ratchet budgets from a failed or partially-skipped engineering report
  const mandatoryGatesPassed =
    report.qualityGates.lint.status === 'passed' &&
    report.qualityGates.typecheck.status === 'passed' &&
    report.qualityGates.build.status === 'passed' &&
    report.qualityGates.unitTests.status === 'passed' &&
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

  if (changes.length > 0) {
    next.version = current.version + 1;
    next.updatedAt = today;
  }

  return {
    changed: changes.length > 0,
    nextBudgets: next,
    changes,
  };
}
