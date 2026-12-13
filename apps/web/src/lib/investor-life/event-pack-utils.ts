import { getAdaptiveCityLabel } from './era-context.js';
import type { InvestDepthTier, LifeEventDefinition, LifeSimState } from './types.js';

export function makeOpeningDescription(
  openingLine: string,
  sceneSentence: string,
  citySuffix = '에서',
): (state: LifeSimState) => string {
  return (state) => {
    const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
    return `${state.profile.birthYear}년 ${city}${citySuffix} ${state.profile.characterName}${openingLine} ${state.profile.familyBackdrop} ${sceneSentence}`;
  };
}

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
