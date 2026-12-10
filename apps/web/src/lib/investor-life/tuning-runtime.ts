import rawTuning from '../../data/investor-life/tuning.json';
import type { LifeStats } from './types.js';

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

/**
 * Runtime tuning configuration loaded directly from validated `tuning.json`
 * without bundling Zod schema validation code into the browser client.
 */
export const INVESTOR_LIFE_TUNING: InvestorLifeTuningConfig =
  rawTuning as unknown as InvestorLifeTuningConfig;
