import fs from 'node:fs';
import path from 'node:path';
import { InvestorLifeTasteSchema } from '../../investor-life-improve/taste.js';
import { PipelineRsiStateSchema } from '../../pipeline-rsi/types.js';
import { EditorialTasteProfileSchema } from '../../../packages/pipeline/src/ai/taste-profile.js';
import {
  AppRsiTasteSchema,
  EngineeringBudgetsSchema,
  type EngineeringBudgets,
  type SubDomainRsiSnapshot,
} from '../types.js';

export function auditSubDomainRsiAndSchemas(
  repoRoot: string,
  budgets: EngineeringBudgets,
): {
  subDomainRsi: SubDomainRsiSnapshot;
  editorialSchemasValid: boolean;
  editorialSchemaErrors: string[];
} {
  const editorialSchemaErrors: string[] = [];

  // 1. Validate editorial/app-engineering-budgets.json if present
  const budgetsPath = path.join(repoRoot, 'editorial', 'app-engineering-budgets.json');
  if (fs.existsSync(budgetsPath)) {
    try {
      const parsed = EngineeringBudgetsSchema.safeParse(
        JSON.parse(fs.readFileSync(budgetsPath, 'utf-8')),
      );
      if (!parsed.success) {
        editorialSchemaErrors.push(
          `app-engineering-budgets.json: ${parsed.error.issues[0]?.message ?? 'invalid schema'}`,
        );
      }
    } catch (err) {
      editorialSchemaErrors.push(
        `app-engineering-budgets.json parse error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // 2. Investor-Life RSI
  const ilDiagPath = path.join(
    repoRoot,
    'editorial',
    'investor-life-reports',
    'latest-diagnosis.json',
  );
  const ilTastePath = path.join(repoRoot, 'editorial', 'investor-life-taste.json');

  let ilReportPresent = false;
  let ilGeneratedAt: string | null = null;
  let ilAgeDays: number | null = null;
  let ilFitnessScore: number | null = null;
  let ilBottleneckCount = 0;
  let ilInvariantErrorCount = 0;

  if (fs.existsSync(ilDiagPath)) {
    try {
      const rawParsed: unknown = JSON.parse(fs.readFileSync(ilDiagPath, 'utf-8'));
      if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
        editorialSchemaErrors.push(
          'investor-life latest-diagnosis.json: expected a JSON object root',
        );
      } else {
        const parsed = rawParsed as {
          generatedAt?: string;
          fitness?: { totalScore?: number };
          topBottlenecks?: unknown[];
          metrics?: { invariantErrorCount?: number };
        };
        const rawScore = parsed.fitness?.totalScore;
        const parsedTs =
          typeof parsed.generatedAt === 'string' ? Date.parse(parsed.generatedAt) : Number.NaN;
        if (
          typeof rawScore !== 'number' ||
          !Number.isFinite(rawScore) ||
          rawScore < 0 ||
          rawScore > 100 ||
          typeof parsed.generatedAt !== 'string' ||
          Number.isNaN(parsedTs)
        ) {
          editorialSchemaErrors.push(
            'investor-life latest-diagnosis.json: invalid fitness.totalScore (0..100) or generatedAt timestamp',
          );
        } else {
          ilReportPresent = true;
          ilGeneratedAt = parsed.generatedAt;
          ilAgeDays = Math.max(0, Number(((Date.now() - parsedTs) / 86_400_000).toFixed(1)));
          ilFitnessScore = rawScore;
          ilBottleneckCount = Array.isArray(parsed.topBottlenecks) ? parsed.topBottlenecks.length : 0;
          ilInvariantErrorCount =
            typeof parsed.metrics?.invariantErrorCount === 'number' &&
            Number.isFinite(parsed.metrics.invariantErrorCount)
              ? Math.max(0, Math.floor(parsed.metrics.invariantErrorCount))
              : 0;
        }
      }
    } catch (err) {
      editorialSchemaErrors.push(
        `investor-life latest-diagnosis.json parse error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  let ilConfirmedRuleCount = 0;
  let ilCycleCount = 0;
  if (fs.existsSync(ilTastePath)) {
    try {
      const parsed = InvestorLifeTasteSchema.safeParse(
        JSON.parse(fs.readFileSync(ilTastePath, 'utf-8')),
      );
      if (!parsed.success) {
        editorialSchemaErrors.push(
          `investor-life-taste.json: ${parsed.error.issues[0]?.message ?? 'invalid schema'}`,
        );
      } else {
        ilConfirmedRuleCount = parsed.data.confirmedDesignRules.length;
        ilCycleCount = parsed.data.cycleHistory.length;
      }
    } catch (err) {
      editorialSchemaErrors.push(
        `investor-life-taste.json parse error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // 3. Editorial Writing Taste Profile
  const writingTastePath = path.join(repoRoot, 'editorial', 'taste-profile.json');
  let writingPresent = false;
  let writingUpdatedAt: string | null = null;
  let writingRuleCount = 0;
  let writingHypCount = 0;
  let writingChoiceLogCount = 0;

  if (fs.existsSync(writingTastePath)) {
    try {
      const parsed = EditorialTasteProfileSchema.safeParse(
        JSON.parse(fs.readFileSync(writingTastePath, 'utf-8')),
      );
      if (!parsed.success) {
        editorialSchemaErrors.push(
          `taste-profile.json: ${parsed.error.issues[0]?.message ?? 'invalid schema'}`,
        );
      } else {
        writingPresent = true;
        writingUpdatedAt = parsed.data.updatedAt;
        writingRuleCount = parsed.data.confirmedRules.length;
        writingHypCount = parsed.data.activeHypotheses.length;
        writingChoiceLogCount = parsed.data.choiceLog.length;
      }
    } catch (err) {
      editorialSchemaErrors.push(
        `taste-profile.json parse error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // 4. Pipeline RSI
  const pipeDiagPath = path.join(
    repoRoot,
    'editorial',
    'pipeline-reports',
    'latest-diagnosis.json',
  );
  const pipeStatePath = path.join(repoRoot, 'editorial', 'pipeline-rsi-state.json');

  let pipeReportPresent = false;
  let pipeGeneratedAt: string | null = null;
  let pipeAgeDays: number | null = null;
  let pipeHealthScore: number | null = null;
  let pipeBottleneckCount = 0;
  let pipeGoldenAccuracyPct: number | null = null;
  let pipeStyleRecallPct: number | null = null;
  let pipeWritingSharePct: number | null = null;
  let pipePendingEditLogCount = 0;

  if (fs.existsSync(pipeDiagPath)) {
    try {
      const rawParsed: unknown = JSON.parse(fs.readFileSync(pipeDiagPath, 'utf-8'));
      if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
        editorialSchemaErrors.push(
          'pipeline latest-diagnosis.json: expected a JSON object root',
        );
      } else {
        const parsed = rawParsed as {
          generatedAt?: string;
          score?: { totalScore?: number };
          golden?: { accuracyPct?: number };
          editorialStyle?: { recallPct?: number };
          tasteWiring?: { promptWritingChoiceSharePct?: number };
          feedbackLoop?: { pendingEditLogCount?: number };
          topBottlenecks?: unknown[];
        };
        const rawScore = parsed.score?.totalScore;
        const parsedTs = typeof parsed.generatedAt === 'string' ? Date.parse(parsed.generatedAt) : Number.NaN;
        if (
          typeof rawScore !== 'number' ||
          !Number.isFinite(rawScore) ||
          rawScore < 0 ||
          rawScore > 100 ||
          typeof parsed.generatedAt !== 'string' ||
          Number.isNaN(parsedTs)
        ) {
          editorialSchemaErrors.push(
            'pipeline latest-diagnosis.json: invalid score.totalScore (0..100) or generatedAt timestamp',
          );
        } else {
          pipeReportPresent = true;
          pipeGeneratedAt = parsed.generatedAt;
          pipeAgeDays = Math.max(0, Number(((Date.now() - parsedTs) / 86_400_000).toFixed(1)));
          pipeHealthScore = rawScore;
          pipeBottleneckCount = Array.isArray(parsed.topBottlenecks) ? parsed.topBottlenecks.length : 0;
          pipeGoldenAccuracyPct =
            typeof parsed.golden?.accuracyPct === 'number' && Number.isFinite(parsed.golden.accuracyPct)
              ? parsed.golden.accuracyPct
              : null;
          pipeStyleRecallPct =
            typeof parsed.editorialStyle?.recallPct === 'number' &&
            Number.isFinite(parsed.editorialStyle.recallPct)
              ? parsed.editorialStyle.recallPct
              : null;
          pipeWritingSharePct =
            typeof parsed.tasteWiring?.promptWritingChoiceSharePct === 'number' &&
            Number.isFinite(parsed.tasteWiring.promptWritingChoiceSharePct)
              ? parsed.tasteWiring.promptWritingChoiceSharePct
              : null;
          pipePendingEditLogCount =
            typeof parsed.feedbackLoop?.pendingEditLogCount === 'number' &&
            Number.isFinite(parsed.feedbackLoop.pendingEditLogCount)
              ? Math.max(0, Math.floor(parsed.feedbackLoop.pendingEditLogCount))
              : 0;
        }
      }
    } catch (err) {
      editorialSchemaErrors.push(
        `pipeline latest-diagnosis.json parse error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  let pipeCycleCount = 0;
  if (fs.existsSync(pipeStatePath)) {
    try {
      const parsed = PipelineRsiStateSchema.safeParse(
        JSON.parse(fs.readFileSync(pipeStatePath, 'utf-8')),
      );
      if (!parsed.success) {
        editorialSchemaErrors.push(
          `pipeline-rsi-state.json: ${parsed.error.issues[0]?.message ?? 'invalid schema'}`,
        );
      } else {
        pipeCycleCount = parsed.data.cycleHistory.length;
      }
    } catch (err) {
      editorialSchemaErrors.push(
        `pipeline-rsi-state.json parse error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // 5. App-Wide RSI Taste
  const appTastePath = path.join(repoRoot, 'editorial', 'app-rsi-taste.json');
  let appTastePresent = false;
  let appUpdatedAt: string | null = null;
  let appRuleCount = 0;
  let appHypCount = 0;
  let appRejCount = 0;
  let appCycleCount = 0;

  if (fs.existsSync(appTastePath)) {
    try {
      const parsed = AppRsiTasteSchema.safeParse(
        JSON.parse(fs.readFileSync(appTastePath, 'utf-8')),
      );
      if (!parsed.success) {
        editorialSchemaErrors.push(
          `app-rsi-taste.json: ${parsed.error.issues[0]?.message ?? 'invalid schema'}`,
        );
      } else {
        appTastePresent = true;
        appUpdatedAt = parsed.data.updatedAt;
        appRuleCount = parsed.data.confirmedEngineeringRules.length;
        appHypCount = parsed.data.activeHypotheses.length;
        appRejCount = parsed.data.rejectedExperiments.length;
        appCycleCount = parsed.data.cycleHistory.length;
      }
    } catch (err) {
      editorialSchemaErrors.push(
        `app-rsi-taste.json parse error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return {
    subDomainRsi: {
      investorLife: {
        reportPresent: ilReportPresent,
        generatedAt: ilGeneratedAt,
        ageDays: ilAgeDays,
        fitnessScore: ilFitnessScore,
        bottleneckCount: ilBottleneckCount,
        invariantErrorCount: ilInvariantErrorCount,
        confirmedRuleCount: ilConfirmedRuleCount,
        cycleCount: ilCycleCount,
      },
      editorialWriting: {
        tasteProfilePresent: writingPresent,
        updatedAt: writingUpdatedAt,
        confirmedRuleCount: writingRuleCount,
        activeHypothesisCount: writingHypCount,
        choiceLogCount: writingChoiceLogCount,
        needsCompression: writingChoiceLogCount > budgets.rsi.maxTasteChoiceLogEntries,
      },
      pipelineRsi: {
        reportPresent: pipeReportPresent,
        generatedAt: pipeGeneratedAt,
        ageDays: pipeAgeDays,
        healthScore: pipeHealthScore,
        bottleneckCount: pipeBottleneckCount,
        goldenAccuracyPct: pipeGoldenAccuracyPct,
        styleRecallPct: pipeStyleRecallPct,
        promptWritingChoiceSharePct: pipeWritingSharePct,
        pendingEditLogCount: pipePendingEditLogCount,
        cycleCount: pipeCycleCount,
      },
      appRsi: {
        tastePresent: appTastePresent,
        updatedAt: appUpdatedAt,
        confirmedRuleCount: appRuleCount,
        activeHypothesisCount: appHypCount,
        rejectedExperimentCount: appRejCount,
        cycleCount: appCycleCount,
      },
    },
    editorialSchemasValid: editorialSchemaErrors.length === 0,
    editorialSchemaErrors,
  };
}
