import { INVESTOR_LIFE_TUNING, type InvestorLifeTuningConfig } from './tuning-runtime.js';
import type { LifeEventDefinition } from './types.js';

let runtimeTuningOverride: InvestorLifeTuningConfig | null = null;
let runtimeGeneratedEventsOverride: readonly LifeEventDefinition[] | null = null;

export function getActiveTuningConfig(): InvestorLifeTuningConfig {
  return runtimeTuningOverride ?? INVESTOR_LIFE_TUNING;
}

export function getRuntimeGeneratedEventsOverride(): readonly LifeEventDefinition[] | null {
  return runtimeGeneratedEventsOverride;
}

export function withInvestorLifeRuntimeConfig<T>(
  overrides: {
    tuning?: InvestorLifeTuningConfig | null;
    generatedEvents?: readonly LifeEventDefinition[] | null;
  },
  fn: () => T,
): T {
  const prevTuning = runtimeTuningOverride;
  const prevEvents = runtimeGeneratedEventsOverride;
  if (overrides.tuning !== undefined) {
    runtimeTuningOverride = overrides.tuning;
  }
  if (overrides.generatedEvents !== undefined) {
    runtimeGeneratedEventsOverride = overrides.generatedEvents;
  }
  try {
    return fn();
  } finally {
    runtimeTuningOverride = prevTuning;
    runtimeGeneratedEventsOverride = prevEvents;
  }
}
