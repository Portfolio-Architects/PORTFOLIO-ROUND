import { z } from 'zod';
import { getActiveLifeEvents } from './engine.js';
import { EndingIdSchema } from './stats-schema.js';

export const TELEMETRY_OUTCOME_TYPES = ['completed', 'abandoned'] as const;
export type TelemetryOutcomeType = (typeof TELEMETRY_OUTCOME_TYPES)[number];

export const TELEMETRY_REACTION_CODES = ['fun', 'moved', 'predictable'] as const;
export type TelemetryReactionCode = (typeof TELEMETRY_REACTION_CODES)[number];

export const AGE_BUCKETS = [
  '10-14',
  '15-19',
  '20-24',
  '25-29',
  '30-34',
  '35-39',
  '40-44',
  '45-49',
  '50-54',
  '55-59',
  '60',
] as const;
export type AgeBucket = (typeof AGE_BUCKETS)[number];

export function toAgeBucket(finalAge: number): AgeBucket {
  if (finalAge >= 60) return '60';
  if (finalAge >= 55) return '55-59';
  if (finalAge >= 50) return '50-54';
  if (finalAge >= 45) return '45-49';
  if (finalAge >= 40) return '40-44';
  if (finalAge >= 35) return '35-39';
  if (finalAge >= 30) return '30-34';
  if (finalAge >= 25) return '25-29';
  if (finalAge >= 20) return '20-24';
  if (finalAge >= 15) return '15-19';
  return '10-14';
}

const RunIdSchema = z
  .string()
  .trim()
  .min(8, 'runId must be at least 8 characters')
  .max(64, 'runId must be at most 64 characters')
  .regex(/^[a-zA-Z0-9_-]+$/, 'runId contains invalid characters');

const TelemetryPickSchema = z
  .object({
    eventId: z.string().trim().min(1).max(80),
    choiceId: z.string().trim().min(1).max(80),
  })
  .strict();

function buildRegisteredEventChoiceMap(): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const ev of getActiveLifeEvents()) {
    map.set(ev.id, new Set(ev.choices.map((c) => c.id)));
  }
  return map;
}

function validateRunBatchPicks(
  picks: ReadonlyArray<{ eventId: string; choiceId: string }>,
  ctx: z.RefinementCtx,
): void {
  const catalog = buildRegisteredEventChoiceMap();
  const seenEvents = new Set<string>();

  for (let i = 0; i < picks.length; i += 1) {
    const pick = picks[i]!;
    const validChoices = catalog.get(pick.eventId);
    if (!validChoices) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['picks', i, 'eventId'],
        message: `Unknown eventId: ${pick.eventId}`,
      });
      continue;
    }
    if (!validChoices.has(pick.choiceId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['picks', i, 'choiceId'],
        message: `Unknown choiceId "${pick.choiceId}" for event "${pick.eventId}"`,
      });
    }
    if (seenEvents.has(pick.eventId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['picks', i, 'eventId'],
        message: `Duplicate eventId "${pick.eventId}" in single run batch`,
      });
    }
    seenEvents.add(pick.eventId);
  }
}

const RunBatchTelemetryBaseSchema = z
  .object({
    kind: z.literal('run_batch'),
    runId: RunIdSchema,
    outcomeType: z.enum(TELEMETRY_OUTCOME_TYPES),
    finalAge: z.number().int().min(12).max(60),
    picks: z.array(TelemetryPickSchema).min(1).max(55),
  })
  .strict();

export const RunBatchTelemetrySchema = RunBatchTelemetryBaseSchema.superRefine((data, ctx) => {
  validateRunBatchPicks(data.picks, ctx);
});

export const ReactionTelemetrySchema = z
  .object({
    kind: z.literal('reaction'),
    runId: RunIdSchema,
    endingId: EndingIdSchema,
    reactionCode: z.enum(TELEMETRY_REACTION_CODES),
  })
  .strict();

/**
 * Strictly accepts ONLY anonymous run_batch or ending reaction telemetry.
 * Rejects any extra fields (KRW amounts, net worth, income, raw IP, PII) via .strict().
 */
export const InvestorLifeTelemetryPayloadSchema = z
  .discriminatedUnion('kind', [RunBatchTelemetryBaseSchema, ReactionTelemetrySchema])
  .superRefine((data, ctx) => {
    if (data.kind === 'run_batch') {
      validateRunBatchPicks(data.picks, ctx);
    }
  });

export type RunBatchTelemetryPayload = z.infer<typeof RunBatchTelemetrySchema>;
export type ReactionTelemetryPayload = z.infer<typeof ReactionTelemetrySchema>;
export type InvestorLifeTelemetryPayload = z.infer<typeof InvestorLifeTelemetryPayloadSchema>;
