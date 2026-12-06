import { z } from 'zod';
import { BIRTH_TIER_IDS } from './birth.js';
import { ENDING_IDS } from './endings.js';
import type { BirthTierId, EndingId } from './types.js';

export const BirthTierSchema = z.enum(
  BIRTH_TIER_IDS as unknown as [BirthTierId, ...BirthTierId[]],
);

export const EndingIdSchema = z.enum(
  ENDING_IDS as unknown as [EndingId, ...EndingId[]],
);

/**
 * Strictly accepts only anonymous birthTier, reached endingId, and an ephemeral client sessionId.
 * Rejects any extra fields (amounts, net worth, income, raw IP, PII) via .strict().
 */
export const InvestorLifeStatsSubmissionSchema = z
  .object({
    birthTier: BirthTierSchema,
    endingId: EndingIdSchema,
    sessionId: z
      .string()
      .trim()
      .min(8, 'sessionId must be at least 8 characters')
      .max(64, 'sessionId must be at most 64 characters')
      .regex(/^[a-zA-Z0-9_-]+$/, 'sessionId contains invalid characters'),
  })
  .strict();

export type InvestorLifeStatsSubmission = z.infer<typeof InvestorLifeStatsSubmissionSchema>;
