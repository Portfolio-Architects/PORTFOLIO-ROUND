import {
  CRISIS_CHAIN_EVENTS,
  GENERATED_LIFE_EVENTS,
  HISTORIC_ERA_EVENTS,
  TAGGED_CAREER_EVENTS,
  YOUTH_EVENTS,
} from './event-pack-early.js';
import {
  SENIOR_FUTURE_EVENTS,
  TAGGED_ARC_EVENTS,
  TAGGED_LIFE_EVENTS,
  TAGGED_MARKET_EVENTS,
} from './event-pack-life.js';
import type { LifeEventDefinition } from './types.js';

export const BASE_LIFE_EVENTS: readonly LifeEventDefinition[] = [
  ...YOUTH_EVENTS,
  ...HISTORIC_ERA_EVENTS,
  ...TAGGED_CAREER_EVENTS,
  ...TAGGED_MARKET_EVENTS,
  ...TAGGED_LIFE_EVENTS,
  ...TAGGED_ARC_EVENTS,
  ...CRISIS_CHAIN_EVENTS,
  ...SENIOR_FUTURE_EVENTS,
];

/**
 * Cloudflare Workers / edge-safe complete event catalog (base pools + runtime-compiled
 * generated-events.json) with zero Node builtins (no node:fs, readFileSync, or Zod schemas).
 */
export const RUNTIME_LIFE_EVENTS: readonly LifeEventDefinition[] = [
  ...BASE_LIFE_EVENTS,
  ...GENERATED_LIFE_EVENTS,
];
