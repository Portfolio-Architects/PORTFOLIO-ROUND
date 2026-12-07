import { z } from 'zod';
import rawGeneratedEvents from '../../data/investor-life/generated-events.json';
import type {
  CareerId,
  EventCategory,
  EventChoiceEffect,
  HousingStatus,
  LifeEventChoice,
  LifeEventDefinition,
  LifeSimState,
  MarketRegime,
  RegionId,
  YearlyMarketData,
} from './types.js';

const RegionIdEnum = z.enum([
  'seoul_gangnam',
  'seoul_other',
  'metro_suburb',
  'regional_metro',
  'rural_town',
] as const);

const CareerIdEnum = z.enum([
  'infant',
  'student',
  'conglomerate',
  'tech_it',
  'sme_office',
  'public_servant',
  'professional',
  'startup_founder',
  'fulltime_trader',
  'freelancer',
  'retired',
] as const);

const HousingStatusEnum = z.enum(['parents', 'monthly_rent', 'jeonse', 'owner'] as const);

const MarketRegimeEnum = z.enum([
  'expansion',
  'sideways',
  'correction',
  'crash',
  'rate_shock',
] as const);

const EventCategoryEnum = z.enum(['youth', 'career', 'market', 'life'] as const);

const FlagSchema = z
  .string()
  .trim()
  .min(2)
  .max(48)
  .regex(/^[a-z0-9_]+$/);

export const DeclarativeConditionSchema = z
  .object({
    regions: z.array(RegionIdEnum).min(1).max(5).optional(),
    careers: z.array(CareerIdEnum).min(1).max(11).optional(),
    housing: z.array(HousingStatusEnum).min(1).max(4).optional(),
    regimes: z.array(MarketRegimeEnum).min(1).max(5).optional(),
    requireFlags: z.array(FlagSchema).min(1).max(5).optional(),
    forbidFlags: z.array(FlagSchema).min(1).max(5).optional(),
    minStats: z
      .object({
        career: z.number().int().min(0).max(100).optional(),
        literacy: z.number().int().min(0).max(100).optional(),
        happiness: z.number().int().min(0).max(100).optional(),
        health: z.number().int().min(0).max(100).optional(),
      })
      .strict()
      .optional(),
    minNetWorthMan: z.number().int().min(-50000).max(500000).optional(),
    maxNetWorthMan: z.number().int().min(-50000).max(500000).optional(),
  })
  .strict()
  .refine(
    (c) =>
      c.minNetWorthMan === undefined ||
      c.maxNetWorthMan === undefined ||
      c.minNetWorthMan <= c.maxNetWorthMan,
    { message: 'minNetWorthMan must be <= maxNetWorthMan' },
  )
  .refine(
    (c) => {
      if (!c.requireFlags || !c.forbidFlags) return true;
      const forbidden = new Set(c.forbidFlags);
      return !c.requireFlags.some((f) => forbidden.has(f));
    },
    { message: 'requireFlags and forbidFlags must not overlap' },
  );

export const DeclarativeEffectSchema = z
  .object({
    cashDeltaMan: z.number().int().min(-15000).max(15000).optional(),
    krStockDeltaMan: z.number().int().min(-15000).max(15000).optional(),
    usStockDeltaMan: z.number().int().min(-15000).max(15000).optional(),
    highRiskDeltaMan: z.number().int().min(-15000).max(15000).optional(),
    debtDeltaMan: z.number().int().min(-15000).max(15000).optional(),
    incomeDeltaMan: z.number().int().min(-3000).max(3000).optional(),
    incomeMultiplier: z.number().min(0.7).max(1.35).optional(),
    livingCostDeltaMan: z.number().int().min(-1200).max(1200).optional(),
    statsDelta: z
      .object({
        career: z.number().int().min(-18).max(18).optional(),
        literacy: z.number().int().min(-18).max(18).optional(),
        happiness: z.number().int().min(-18).max(18).optional(),
        health: z.number().int().min(-18).max(18).optional(),
      })
      .strict()
      .optional(),
    setAllocation: z
      .object({
        cashPct: z.number().int().min(0).max(100).optional(),
        krStockPct: z.number().int().min(0).max(100).optional(),
        usStockPct: z.number().int().min(0).max(100).optional(),
        highRiskPct: z.number().int().min(0).max(100).optional(),
      })
      .strict()
      .optional(),
    addFlags: z.array(FlagSchema).max(3).optional(),
    removeFlags: z.array(FlagSchema).max(3).optional(),
    incrementScamsDodged: z.number().int().min(0).max(1).optional(),
    milestoneTag: z.string().trim().min(2).max(30).optional(),
    outcomeText: z.string().trim().min(8).max(180),
  })
  .strict();

export const DeclarativeChoiceSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(3)
      .max(48)
      .regex(/^[a-z0-9_]+$/),
    label: z.string().trim().min(4).max(60),
    detail: z.string().trim().min(4).max(120),
    condition: DeclarativeConditionSchema.optional(),
    effect: DeclarativeEffectSchema,
  })
  .strict();

export const DeclarativeLifeEventSchema = z
  .object({
    id: z
      .string()
      .trim()
      .regex(/^gen_[a-z0-9_]{4,56}$/, 'Generated event ID must start with "gen_"'),
    category: EventCategoryEnum,
    minAge: z.number().int().min(0).max(132),
    maxAge: z.number().int().min(0).max(132),
    minYear: z.number().int().min(1900).max(2160).optional(),
    maxYear: z.number().int().min(1900).max(2160).optional(),
    priority: z.number().int().min(20).max(87).default(50),
    weight: z.number().min(0.25).max(3.0).default(1),
    conditions: DeclarativeConditionSchema.optional(),
    title: z.string().trim().min(4).max(60),
    description: z.string().trim().min(15).max(220),
    choices: z.array(DeclarativeChoiceSchema).min(3).max(5),
  })
  .strict()
  .refine((ev) => ev.minAge <= ev.maxAge, {
    message: 'minAge must be <= maxAge',
  })
  .refine(
    (ev) =>
      ev.minYear === undefined || ev.maxYear === undefined || ev.minYear <= ev.maxYear,
    { message: 'minYear must be <= maxYear' },
  )
  .refine((ev) => new Set(ev.choices.map((c) => c.id)).size === ev.choices.length, {
    message: 'Choice IDs within a declarative event must be unique',
  })
  .refine((ev) => ev.choices.filter((c) => !c.condition).length >= 3, {
    message: 'Declarative event must have at least 3 unconditional choices',
  });

export const DeclarativeLifeEventsArraySchema = z
  .array(DeclarativeLifeEventSchema)
  .max(60)
  .refine((arr) => new Set(arr.map((e) => e.id)).size === arr.length, {
    message: 'Declarative event IDs must be unique',
  });

export type DeclarativeCondition = z.infer<typeof DeclarativeConditionSchema>;
export type DeclarativeLifeEvent = z.infer<typeof DeclarativeLifeEventSchema>;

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
      if (!state.flags.includes(f)) return false;
    }
  }
  if (cond.forbidFlags) {
    for (const f of cond.forbidFlags) {
      if (state.flags.includes(f)) return false;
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
    const effect: EventChoiceEffect = { ...ch.effect };
    return {
      id: ch.id,
      label: ch.label,
      detail: ch.detail,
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
    id: spec.id,
    category: spec.category as EventCategory,
    minAge: spec.minAge,
    maxAge: spec.maxAge,
    ...(spec.minYear !== undefined ? { minYear: spec.minYear } : {}),
    ...(spec.maxYear !== undefined ? { maxYear: spec.maxYear } : {}),
    priority: spec.priority,
    selectionWeight: spec.weight,
    declarativeAudit: {
      ...(spec.minYear !== undefined ? { minYear: spec.minYear } : {}),
      ...(spec.maxYear !== undefined ? { maxYear: spec.maxYear } : {}),
      ...(spec.conditions ?? {}),
    },
    title: spec.title,
    description: spec.description,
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

export function compileDeclarativeEvents(raw: unknown): LifeEventDefinition[] {
  const validated = DeclarativeLifeEventsArraySchema.parse(raw);
  return validated.map(compileDeclarativeEvent);
}

export const GENERATED_LIFE_EVENTS: readonly LifeEventDefinition[] =
  compileDeclarativeEvents(rawGeneratedEvents);
