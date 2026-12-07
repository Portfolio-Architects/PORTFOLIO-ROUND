import { z } from 'zod';
import rawTuning from '../../data/investor-life/tuning.json';
import type { LifeStats } from './types.js';

export const StatScalingSchema = z
  .object({
    under60Factor: z.number().min(0.4).max(1.0),
    band60_69Factor: z.number().min(0.3).max(0.85),
    band70_77Factor: z.number().min(0.15).max(0.6),
    band78_84Factor: z.number().min(0.08).max(0.4),
    band85_91MinRawDelta: z.number().int().min(4).max(12),
    band92PlusMinRawDelta: z.number().int().min(6).max(16),
  })
  .strict()
  .refine(
    (s) =>
      s.under60Factor >= s.band60_69Factor &&
      s.band60_69Factor >= s.band70_77Factor &&
      s.band70_77Factor >= s.band78_84Factor,
    { message: 'statScaling factors must be monotonically non-increasing across higher stat bands' },
  )
  .refine((s) => s.band85_91MinRawDelta <= s.band92PlusMinRawDelta, {
    message: 'band85_91MinRawDelta must be <= band92PlusMinRawDelta',
  })
  .refine((s) => Math.round(s.band85_91MinRawDelta * s.band78_84Factor) >= 1, {
    message:
      'statScaling must stay monotonic across the 84->85 boundary (Math.round(band85_91MinRawDelta * band78_84Factor) >= 1)',
  });

export const IncomeDampingSchema = z
  .object({
    thresholdMan: z.number().int().min(5000).max(18000),
    ratio: z.number().min(0.2).max(0.95),
  })
  .strict();

export const ChoiceStatDeltaOverrideSchema = z
  .object({
    career: z.number().int().min(-8).max(8).optional(),
    literacy: z.number().int().min(-8).max(8).optional(),
    happiness: z.number().int().min(-8).max(8).optional(),
    health: z.number().int().min(-8).max(8).optional(),
  })
  .strict();

const EVENT_ID_KEY_PATTERN = /^[a-z0-9_]{3,80}$/;
const CHOICE_OVERRIDE_KEY_PATTERN = /^[a-z0-9_]{3,80}:[a-z0-9_]{2,80}$/;

export const InvestorLifeTuningSchema = z
  .object({
    version: z.number().int().min(1),
    statScaling: StatScalingSchema,
    incomeDamping: IncomeDampingSchema,
    eventWeightOverrides: z
      .record(z.string(), z.number().min(0.25).max(3.0))
      .refine((rec) => Object.keys(rec).every((k) => EVENT_ID_KEY_PATTERN.test(k)), {
        message: 'eventWeightOverrides keys must be valid event IDs',
      }),
    choiceStatOverrides: z
      .record(z.string(), ChoiceStatDeltaOverrideSchema)
      .refine((rec) => Object.keys(rec).every((k) => CHOICE_OVERRIDE_KEY_PATTERN.test(k)), {
        message: 'choiceStatOverrides keys must follow "eventId:choiceId" format',
      }),
  })
  .strict();

export interface InvestorLifeTuningConfig {
  version: number;
  statScaling: {
    under60Factor: number;
    band60_69Factor: number;
    band70_77Factor: number;
    band78_84Factor: number;
    band85_91MinRawDelta: number;
    band92PlusMinRawDelta: number;
  };
  incomeDamping: {
    thresholdMan: number;
    ratio: number;
  };
  /** Event ID -> multiplicative selection weight override (0.25 ~ 3.0) */
  eventWeightOverrides: Record<string, number>;
  /** `${eventId}:${choiceId}` -> additive stat delta tweaks (-8 ~ +8) for rebalancing fake dilemmas */
  choiceStatOverrides: Record<string, Partial<LifeStats>>;
}

export const DEFAULT_INVESTOR_LIFE_TUNING: InvestorLifeTuningConfig = {
  version: 1,
  statScaling: {
    under60Factor: 0.7,
    band60_69Factor: 0.5,
    band70_77Factor: 0.28,
    band78_84Factor: 0.18,
    band85_91MinRawDelta: 7,
    band92PlusMinRawDelta: 10,
  },
  incomeDamping: {
    thresholdMan: 9000,
    ratio: 0.55,
  },
  eventWeightOverrides: {},
  choiceStatOverrides: {},
};

export function parseInvestorLifeTuning(raw: unknown): InvestorLifeTuningConfig {
  return InvestorLifeTuningSchema.parse(raw);
}

export const INVESTOR_LIFE_TUNING: InvestorLifeTuningConfig = parseInvestorLifeTuning(rawTuning);
