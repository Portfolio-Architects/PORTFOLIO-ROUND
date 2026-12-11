import { OPENING_CLASSIC_EVENTS } from './opening-events-classic.js';
import { OPENING_MODERN_EVENTS } from './opening-events-modern.js';
import type { LifeEventDefinition } from './types.js';

/**
 * 12 era- and family-backdrop-driven Age-0 opening scenes replacing the single fixed doljabi start.
 * Every scene matches birth year, region, and household tier, has 4 balanced non-spoiler choices,
 * seeds childhood habits and early parental bonds, and strictly obeys era & writing quality rules.
 */
export const OPENING_CHILDHOOD_EVENTS: readonly LifeEventDefinition[] = [
  ...OPENING_CLASSIC_EVENTS,
  ...OPENING_MODERN_EVENTS,
];
