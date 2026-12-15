import {
  advanceLifeYears,
  buildLifeStateFromProfile,
  getDefaultTimeStepYears,
  hasRegisteredLifeEvents,
  performHubAction,
  quickBuyHome,
  quickSellHome,
  registerLifeEventPools,
  resolveYearlyChoice,
  startPlayingLife,
  updatePortfolioAllocation,
} from './engine-core.js';
import {
  hasHistoricalMarketTimeline,
  registerHistoricalMarketTimeline,
} from './market-timeline-core.js';
import {
  deriveStageReactionFromEventChoice,
  deriveStageReactionFromHubAction,
  deriveStageReactionFromPortfolioPreset,
} from './stage-reaction.js';
import { buildResultBeatIfMajor } from './story-immersion.js';

export { hasHistoricalMarketTimeline, registerHistoricalMarketTimeline };

export const engine = {
  advanceLifeYears,
  buildLifeStateFromProfile,
  getDefaultTimeStepYears,
  hasRegisteredLifeEvents,
  performHubAction,
  quickBuyHome,
  quickSellHome,
  registerLifeEventPools,
  resolveYearlyChoice,
  startPlayingLife,
  updatePortfolioAllocation,
};

export const stageReaction = {
  deriveStageReactionFromEventChoice,
  deriveStageReactionFromHubAction,
  deriveStageReactionFromPortfolioPreset,
};

export const storyImmersion = {
  buildResultBeatIfMajor,
};

export { default as InvestorLifePlayingStage } from '../../components/investor-life/InvestorLifePlayingStage.tsx';
