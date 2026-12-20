import { z } from 'zod';
import rawGeneratedEvents from '../../data/investor-life/generated-events.json';
import { BASE_EVENT_CHOICE_IDS } from './event-choice-ids.js';
import { getRuntimeGeneratedEventsOverride } from './runtime-config.js';
import { EndingIdSchema, LifeAxisSchema } from './stats-schema.js';
import type { LifeEventDefinition } from './types.js';

export const TELEMETRY_OUTCOME_TYPES = ['completed', 'abandoned'] as const;
export type TelemetryOutcomeType = (typeof TELEMETRY_OUTCOME_TYPES)[number];

export const TELEMETRY_REACTION_CODES = ['fun', 'moved', 'predictable'] as const;
export type TelemetryReactionCode = (typeof TELEMETRY_REACTION_CODES)[number];

export const AGE_BUCKETS = [
  '0-9',
  '10-19',
  '20-29',
  '30-39',
  '40-49',
  '50-59',
  '60-69',
  '70-79',
  '80-89',
  '90-99',
  '100+',
] as const;
export type AgeBucket = (typeof AGE_BUCKETS)[number];

export function toAgeBucket(finalAge: number): AgeBucket {
  if (finalAge >= 100) return '100+';
  if (finalAge >= 90) return '90-99';
  if (finalAge >= 80) return '80-89';
  if (finalAge >= 70) return '70-79';
  if (finalAge >= 60) return '60-69';
  if (finalAge >= 50) return '50-59';
  if (finalAge >= 40) return '40-49';
  if (finalAge >= 30) return '30-39';
  if (finalAge >= 20) return '20-29';
  if (finalAge >= 10) return '10-19';
  return '0-9';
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

let cachedDefaultEventChoiceMap: Map<string, Set<string>> | null = null;

interface RawGeneratedEventIdShape {
  id?: unknown;
  choices?: ReadonlyArray<{ id?: unknown }>;
}

function buildBaseEventChoiceMap(): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const [eventId, choiceIds] of Object.entries(BASE_EVENT_CHOICE_IDS)) {
    map.set(eventId, new Set(choiceIds));
  }
  return map;
}

function appendEventDefinitions(
  map: Map<string, Set<string>>,
  events: readonly LifeEventDefinition[],
): void {
  const safeEvents: readonly LifeEventDefinition[] = Array.isArray(events) ? events : [];
  for (const ev of safeEvents) {
    if (!ev || typeof ev.id !== 'string' || !Array.isArray(ev.choices)) continue;
    const choices: readonly { id: string }[] = ev.choices;
    map.set(ev.id, new Set(choices.map((c) => c.id)));
  }
}

function appendRawGeneratedEvents(
  map: Map<string, Set<string>>,
  rawEvents: readonly RawGeneratedEventIdShape[],
): void {
  const safeRawEvents: readonly RawGeneratedEventIdShape[] = Array.isArray(rawEvents)
    ? rawEvents
    : [];
  for (const ev of safeRawEvents) {
    if (typeof ev?.id !== 'string' || !Array.isArray(ev.choices)) continue;
    const eventId = ev.id.trim();
    if (!eventId) continue;
    const choices: ReadonlyArray<{ id?: unknown }> = ev.choices;
    const choiceIds = choices
      .map((c) => (typeof c?.id === 'string' ? c.id.trim() : ''))
      .filter((id) => id.length > 0);
    map.set(eventId, new Set(choiceIds));
  }
}

function buildRegisteredEventChoiceMap(): Map<string, Set<string>> {
  const runtimeOverride = getRuntimeGeneratedEventsOverride();
  if (runtimeOverride) {
    const map = buildBaseEventChoiceMap();
    appendEventDefinitions(map, runtimeOverride);
    return map;
  }
  if (!cachedDefaultEventChoiceMap) {
    const map = buildBaseEventChoiceMap();
    appendRawGeneratedEvents(map, rawGeneratedEvents as unknown as RawGeneratedEventIdShape[]);
    cachedDefaultEventChoiceMap = map;
  }
  return cachedDefaultEventChoiceMap;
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
    finalAge: z.number().int().min(0).max(135),
    picks: z.array(TelemetryPickSchema).min(1).max(100),
  })
  .strict();

export const RunBatchTelemetrySchema = RunBatchTelemetryBaseSchema.superRefine((data, ctx) => {
  validateRunBatchPicks(data.picks, ctx);
});

export const ReactionTelemetrySchema = z
  .object({
    kind: z.literal('reaction'),
    runId: RunIdSchema,
    endingId: z.union([LifeAxisSchema, EndingIdSchema]),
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
