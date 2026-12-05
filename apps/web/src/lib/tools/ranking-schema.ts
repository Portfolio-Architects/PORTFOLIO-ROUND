import { z } from 'zod';
import {
  ALLOWED_BANDS_BY_TOOL,
  ALLOWED_STRATEGIES_BY_TOOL,
  TOOL_IDS,
} from './ranking-stats.js';

export const ToolRankingSubmissionSchema = z
  .object({
    toolId: z.enum(TOOL_IDS),
    profileBand: z.string().min(1).max(32),
    strategyCode: z.string().min(1).max(32),
    efficiencyBucket: z
      .number()
      .int()
      .min(0)
      .max(100)
      .refine((v) => v % 10 === 0, { message: 'efficiencyBucket must be a multiple of 10' }),
    sessionId: z
      .string()
      .min(8)
      .max(80)
      .regex(/^[A-Za-z0-9_-]+$/, 'Invalid sessionId format'),
  })
  .strict()
  .superRefine((data, ctx) => {
    const allowedBands = ALLOWED_BANDS_BY_TOOL[data.toolId];
    if (!allowedBands.includes(data.profileBand)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['profileBand'],
        message: 'Unknown profileBand for toolId',
      });
    }
    const allowedStrategies = ALLOWED_STRATEGIES_BY_TOOL[data.toolId];
    if (!allowedStrategies.includes(data.strategyCode)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['strategyCode'],
        message: 'Unknown strategyCode for toolId',
      });
    }
    // Consistency rule: in us-stock-tax, strategy 'none' cannot claim positive tax defense
    if (
      data.toolId === 'us-stock-tax' &&
      data.strategyCode === 'none' &&
      data.efficiencyBucket > 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['efficiencyBucket'],
        message: 'Strategy none cannot report efficiencyBucket > 0',
      });
    }
  });

export type ToolRankingSubmission = z.infer<typeof ToolRankingSubmissionSchema>;
