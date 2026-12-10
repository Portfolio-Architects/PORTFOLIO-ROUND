import { tagLegacyPool } from './event-pack-utils.js';
import { ARC_EVENTS } from './events-arcs.js';
import { LIFE_EVENTS } from './events-life.js';
import { MARKET_EVENTS } from './events-market.js';
import { SENIOR_FUTURE_EVENTS } from './events-senior-future.js';
import type { LifeEventDefinition } from './types.js';

export const TAGGED_MARKET_EVENTS: readonly LifeEventDefinition[] = tagLegacyPool(
  MARKET_EVENTS,
  'deep',
  1975,
);
export const TAGGED_LIFE_EVENTS: readonly LifeEventDefinition[] = tagLegacyPool(
  LIFE_EVENTS,
  'everyday',
  1975,
);
export const TAGGED_ARC_EVENTS: readonly LifeEventDefinition[] = tagLegacyPool(
  ARC_EVENTS,
  'practical',
  1975,
);
export { SENIOR_FUTURE_EVENTS };
