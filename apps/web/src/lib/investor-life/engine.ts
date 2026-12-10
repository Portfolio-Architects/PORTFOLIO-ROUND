import './market-timeline.js';
import { buildLifeSimResult } from './endings.js';
import {
  registerLifeEventPools,
  registerResultBuilder,
} from './engine-core.js';
import { BASE_LIFE_EVENTS } from './event-catalog.js';
import { GENERATED_LIFE_EVENTS } from './generated-events.js';
import type { LifeEventDefinition } from './types.js';

export { BASE_LIFE_EVENTS };

export const ALL_LIFE_EVENTS: readonly LifeEventDefinition[] = [
  ...BASE_LIFE_EVENTS,
  ...GENERATED_LIFE_EVENTS,
];

registerLifeEventPools(BASE_LIFE_EVENTS, GENERATED_LIFE_EVENTS);
registerResultBuilder(buildLifeSimResult);

export * from './engine-core.js';
