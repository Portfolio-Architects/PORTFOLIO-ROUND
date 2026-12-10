import rawGeneratedEvents from '../../data/investor-life/generated-events.json';
import type {
  CareerId,
  EventCategory,
  EventChoiceEffect,
  HousingStatus,
  LifeEventChoice,
  LifeEventDefinition,
  LifeSimState,
  LifeStats,
  MarketRegime,
  PortfolioAllocation,
  RegionId,
  YearlyMarketData,
} from './types.js';

export interface DeclarativeCondition {
  regions?: RegionId[];
  careers?: CareerId[];
  housing?: HousingStatus[];
  regimes?: MarketRegime[];
  requireFlags?: string[];
  forbidFlags?: string[];
  minStats?: Partial<LifeStats>;
  minNetWorthMan?: number;
  maxNetWorthMan?: number;
}

export interface DeclarativeEffect {
  cashDeltaMan?: number;
  krStockDeltaMan?: number;
  usStockDeltaMan?: number;
  highRiskDeltaMan?: number;
  debtDeltaMan?: number;
  incomeDeltaMan?: number;
  incomeMultiplier?: number;
  livingCostDeltaMan?: number;
  statsDelta?: Partial<LifeStats>;
  setAllocation?: Partial<PortfolioAllocation>;
  addFlags?: string[];
  removeFlags?: string[];
  incrementScamsDodged?: number;
  milestoneTag?: string;
  outcomeText: string;
}

export interface DeclarativeChoice {
  id: string;
  label: string;
  detail: string;
  condition?: DeclarativeCondition;
  effect: DeclarativeEffect;
}

export interface DeclarativeLifeEvent {
  id: string;
  category: EventCategory;
  minAge: number;
  maxAge: number;
  minYear?: number;
  maxYear?: number;
  priority?: number;
  weight?: number;
  conditions?: DeclarativeCondition;
  title: string;
  description: string;
  choices: DeclarativeChoice[];
}

function evaluateCondition(
  cond: DeclarativeCondition | undefined,
  state: LifeSimState,
  market: YearlyMarketData,
): boolean {
  if (!cond) return true;
  if (cond.regions && !cond.regions.includes(state.currentRegion as RegionId)) return false;
  if (cond.careers && !cond.careers.includes(state.career as CareerId)) return false;
  if (cond.housing && !cond.housing.includes(state.housing as HousingStatus)) return false;
  if (cond.regimes && !cond.regimes.includes(market.regime as MarketRegime)) return false;
  if (cond.requireFlags) {
    for (const f of cond.requireFlags) {
      if (!state.flags.includes(f.trim())) return false;
    }
  }
  if (cond.forbidFlags) {
    for (const f of cond.forbidFlags) {
      if (state.flags.includes(f.trim())) return false;
    }
  }
  if (cond.minStats) {
    if (cond.minStats.career !== undefined && state.stats.career < cond.minStats.career) {
      return false;
    }
    if (cond.minStats.literacy !== undefined && state.stats.literacy < cond.minStats.literacy) {
      return false;
    }
    if (cond.minStats.happiness !== undefined && state.stats.happiness < cond.minStats.happiness) {
      return false;
    }
    if (cond.minStats.health !== undefined && state.stats.health < cond.minStats.health) {
      return false;
    }
  }
  if (cond.minNetWorthMan !== undefined || cond.maxNetWorthMan !== undefined) {
    const netWorth =
      state.cashMan +
      state.krStockMan +
      state.usStockMan +
      state.highRiskMan +
      state.homeValueMan -
      state.mortgageDebtMan -
      state.otherDebtMan;
    if (cond.minNetWorthMan !== undefined && netWorth < cond.minNetWorthMan) return false;
    if (cond.maxNetWorthMan !== undefined && netWorth > cond.maxNetWorthMan) return false;
  }
  return true;
}

export function compileDeclarativeEvent(spec: DeclarativeLifeEvent): LifeEventDefinition {
  const hasCondition =
    spec.minYear !== undefined || spec.maxYear !== undefined || spec.conditions !== undefined;

  const choices: LifeEventChoice[] = spec.choices.map((ch) => {
    const effect: EventChoiceEffect = {
      ...ch.effect,
      outcomeText: ch.effect.outcomeText.trim(),
      ...(ch.effect.milestoneTag !== undefined
        ? { milestoneTag: ch.effect.milestoneTag.trim() }
        : {}),
      ...(ch.effect.addFlags !== undefined
        ? { addFlags: ch.effect.addFlags.map((f) => f.trim()) }
        : {}),
      ...(ch.effect.removeFlags !== undefined
        ? { removeFlags: ch.effect.removeFlags.map((f) => f.trim()) }
        : {}),
    };
    return {
      id: ch.id.trim(),
      label: ch.label.trim(),
      detail: ch.detail.trim(),
      ...(ch.condition
        ? {
            condition: (state: LifeSimState, market: YearlyMarketData) =>
              evaluateCondition(ch.condition, state, market),
          }
        : {}),
      effect,
    };
  });

  return {
    id: spec.id.trim(),
    category: spec.category,
    minAge: spec.minAge,
    maxAge: spec.maxAge,
    ...(spec.minYear !== undefined ? { minYear: spec.minYear } : {}),
    ...(spec.maxYear !== undefined ? { maxYear: spec.maxYear } : {}),
    priority: spec.priority ?? 50,
    selectionWeight: spec.weight ?? 1,
    title: spec.title.trim(),
    description: spec.description.trim(),
    ...(hasCondition
      ? {
          condition: (state: LifeSimState, market: YearlyMarketData) => {
            if (spec.minYear !== undefined && market.year < spec.minYear) return false;
            if (spec.maxYear !== undefined && market.year > spec.maxYear) return false;
            return evaluateCondition(spec.conditions, state, market);
          },
        }
      : {}),
    choices,
  };
}

/**
 * Runtime declarative events compiled from validated `generated-events.json`
 * without bundling Zod into the browser client.
 */
export const GENERATED_LIFE_EVENTS: readonly LifeEventDefinition[] = (
  rawGeneratedEvents as unknown as DeclarativeLifeEvent[]
).map(compileDeclarativeEvent);
