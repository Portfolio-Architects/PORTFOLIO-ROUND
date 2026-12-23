import { z } from 'zod';
import { BIRTH_TIER_IDS } from './birth.js';
import { ENDING_IDS } from './ending-ids.js';
import { LIFE_AXIS_IDS, WEALTH_BAND_IDS } from './era-context.js';
import type { BirthTierId, EndingId, LifeAxisId, LifeEndReason, WealthBandId } from './types.js';

export const BirthTierSchema = z.enum(
  BIRTH_TIER_IDS as unknown as [BirthTierId, ...BirthTierId[]],
);

export const EndingIdSchema = z.enum(
  ENDING_IDS as unknown as [EndingId, ...EndingId[]],
);

export const LifeEndReasonSchema = z.enum([
  'natural_passing',
  'health_passing',
  'crisis_passing',
  'cyber_transcendence',
  'retirement_60',
  'bankruptcy',
] as [LifeEndReason, ...LifeEndReason[]]);

export const WealthBandSchema = z.enum(
  WEALTH_BAND_IDS as unknown as [WealthBandId, ...WealthBandId[]],
);

export const LifeAxisSchema = z.enum(
  LIFE_AXIS_IDS as unknown as [LifeAxisId, ...LifeAxisId[]],
);

/**
 * Strictly accepts only anonymous birthTier, finalAge, endReason, wealthBand, lifeAxis, and sessionId.
 * Rejects any extra fields (KRW amounts, net worth, income, raw IP, PII) via .strict().
 */
export const InvestorLifeStatsSubmissionSchema = z
  .object({
    birthTier: BirthTierSchema,
    finalAge: z.number().int().min(0).max(135),
    endReason: LifeEndReasonSchema,
    wealthBand: WealthBandSchema,
    lifeAxis: LifeAxisSchema,
    sessionId: z
      .string()
      .trim()
      .min(8, 'sessionId must be at least 8 characters')
      .max(64, 'sessionId must be at most 64 characters')
      .regex(/^[a-zA-Z0-9_-]+$/, 'sessionId contains invalid characters'),
  })
  .strict();

export type InvestorLifeStatsSubmission = z.infer<typeof InvestorLifeStatsSubmissionSchema>;
