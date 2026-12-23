import { resolveCareerOrAssetsHubAction } from './hub-actions-career-assets.js';
import { resolveRelationsOrGrowthHubAction } from './hub-actions-relations-growth.js';
import {
  deriveHubAutoAllocationShift,
  getHubActionRole,
  HUB_AXIS_LIST,
  HUB_PENSION_CAP_MAN,
  type HubActionResolution,
  type HubAxisMeta,
  type HubEventEligibilityFn,
} from './hub-actions-shared.js';
import { getAvailableHubActions } from './hub-actions-views.js';
import type { LifeSimState } from './types.js';

export {
  deriveHubAutoAllocationShift,
  getAvailableHubActions,
  getHubActionRole,
  HUB_AXIS_LIST,
  HUB_PENSION_CAP_MAN,
  type HubActionResolution,
  type HubAxisMeta,
  type HubEventEligibilityFn,
};

export function resolveHubAction(
  state: LifeSimState,
  actionId: string,
  canTriggerEvent?: HubEventEligibilityFn,
): HubActionResolution | null {
  if (state.phase !== 'playing' || state.age < 20) return null;
  const available = getAvailableHubActions(state, undefined, canTriggerEvent);
  const view = available.find((a) => a.id === actionId);
  if (!view || view.disabled || view.alreadyUsed) return null;

  if (view.axis === 'career' || view.axis === 'assets') {
    return resolveCareerOrAssetsHubAction(state, view, canTriggerEvent);
  }
  return resolveRelationsOrGrowthHubAction(state, view, canTriggerEvent);
}
