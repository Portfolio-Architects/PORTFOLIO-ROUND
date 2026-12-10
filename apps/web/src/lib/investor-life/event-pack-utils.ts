import type { InvestDepthTier, LifeEventDefinition } from './types.js';

export function tagLegacyPool(
  events: readonly LifeEventDefinition[],
  defaultDepth: InvestDepthTier,
  defaultMinYear = 1975,
): LifeEventDefinition[] {
  return events.map((ev) => ({
    ...ev,
    minYear: ev.minYear ?? defaultMinYear,
    depthAffinity:
      ev.depthAffinity ??
      (ev.category === 'market' && (ev.priority ?? 40) >= 88 ? 'practical' : defaultDepth),
  }));
}
