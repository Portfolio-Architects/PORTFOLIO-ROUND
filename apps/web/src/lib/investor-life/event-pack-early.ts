import { tagLegacyPool } from './event-pack-utils.js';
import { CAREER_EVENTS } from './events-career.js';
import { CRISIS_CHAIN_EVENTS } from './events-crisis-chains.js';
import { HISTORIC_ERA_EVENTS } from './events-era-historic.js';
import { YOUTH_EVENTS } from './events-youth.js';
import { GENERATED_LIFE_EVENTS } from './generated-events-runtime.js';
import type { LifeEventDefinition } from './types.js';

export const TAGGED_CAREER_EVENTS: readonly LifeEventDefinition[] = tagLegacyPool(
  CAREER_EVENTS,
  'practical',
  1975,
);

export { CRISIS_CHAIN_EVENTS, GENERATED_LIFE_EVENTS, HISTORIC_ERA_EVENTS, YOUTH_EVENTS };
