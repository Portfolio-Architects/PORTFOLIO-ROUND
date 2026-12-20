import { nextRandom } from './birth.js';
import type { LifeSimState } from './types.js';

export const MAX_LIFESPAN_AGE = 132;

export interface MortalityCheckResult {
  outcome: 'alive' | 'trigger_crisis_card' | 'natural_passing' | 'health_passing';
  annualProb: number;
  nextRngState: number;
}

/**
 * Base Korean life-table annual mortality probability q_x (modern KOSIS reference).
 * Interpolated smoothly across age bands from 0 to 132.
 */
export function getBaseKoreanMortalityProb(age: number): number {
  if (!Number.isFinite(age)) return 0;
  if (age < 1) return 0.002;
  if (age < 15) return 0.00014;
  if (age < 20) return 0.00028;
  if (age < 30) return 0.00048;
  if (age < 40) return 0.00082;
  if (age < 50) return 0.00175;
  if (age < 55) return 0.0031;
  if (age < 60) return 0.0046;
  if (age < 65) return 0.0068;
  if (age < 70) return 0.0115;
  if (age < 75) return 0.0205;
  if (age < 80) return 0.038;
  if (age < 85) return 0.072;
  if (age < 90) return 0.132;
  if (age < 95) return 0.225;
  if (age < 100) return 0.34;
  if (age < 108) return 0.46;
  if (age < 120) return 0.56;
  if (age < MAX_LIFESPAN_AGE) return 0.68;
  return 1.0;
}

export function getEraMedicineMultiplier(year: number): number {
  if (!Number.isFinite(year)) return 1.04;
  if (year >= 1950 && year <= 1953) return 2.45;
  if (year < 1945) return 2.25;
  if (year < 1965) return 1.75;
  if (year < 1980) return 1.48;
  if (year < 1998) return 1.28;
  if (year <= 2026) return 1.04;
  if (year <= 2055) return 0.9;
  if (year <= 2075) return 0.76;
  return 0.54;
}

export function getHealthMortalityMultiplier(health: number): number {
  if (!Number.isFinite(health)) return 1.0;
  if (health >= 80) return 0.65;
  if (health >= 65) return 0.85;
  if (health >= 50) return 1.0;
  if (health >= 35) return 1.45;
  if (health >= 20) return 2.3;
  return 3.8;
}

export function getBioAugmentMortalityMultiplier(
  bioAugmentLevel: number,
  health: number,
  unpaidMaintenance: boolean,
): number {
  if (bioAugmentLevel <= 0) return 1.0;
  const base =
    bioAugmentLevel === 1 ? 0.54 : bioAugmentLevel === 2 ? 0.3 : 0.16;
  if (health < 28) {
    return Math.min(1.15, base * 2.0);
  }
  if (unpaidMaintenance) {
    return Math.min(0.95, base * 1.75);
  }
  return base;
}

/**
 * Evaluates annual survival against Korean life-table mortality x era medicine x health x far-future bio augmentation.
 * - Ages 0..14 never suffer unfair silent death.
 * - Ages 15..59 route fatal triggers to survival crisis branch cards instead of silent instant death.
 * - Ages 60..132 follow natural mortality (extended to 110..130+ with 2056+ bio augmentation, finite cap at 132).
 */
export function checkAnnualMortality(
  state: Pick<
    LifeSimState,
    'age' | 'stats' | 'bioAugmentLevel' | 'flags'
  >,
  calendarYear: number,
  rngState: number,
  hasUnseenMortalityCrisis: boolean,
): MortalityCheckResult {
  const age = Number.isFinite(state?.age) ? state.age : 0;
  const safeYear = Number.isFinite(calendarYear) ? calendarYear : 2026;
  const health = Number.isFinite(state?.stats?.health) ? state.stats.health : 50;
  if (age >= MAX_LIFESPAN_AGE) {
    return {
      outcome: 'natural_passing',
      annualProb: 1,
      nextRngState: rngState,
    };
  }

  // Childhood (0..14) stays protected from unfair sudden game-over
  if (age < 15) {
    return {
      outcome: 'alive',
      annualProb: 0,
      nextRngState: rngState,
    };
  }

  // Severe zero-health collapse
  if (health <= 0) {
    if (age < 60 && hasUnseenMortalityCrisis) {
      return {
        outcome: 'trigger_crisis_card',
        annualProb: 1,
        nextRngState: rngState,
      };
    }
    return {
      outcome: 'health_passing',
      annualProb: 1,
      nextRngState: rngState,
    };
  }

  const baseProb = getBaseKoreanMortalityProb(age);
  const eraMult = getEraMedicineMultiplier(safeYear);
  const healthMult = getHealthMortalityMultiplier(health);
  const bioUnpaid = Array.isArray(state?.flags) && state.flags.includes('bio_maintenance_unpaid');
  const bioMult =
    safeYear >= 2056 || state.bioAugmentLevel > 0
      ? getBioAugmentMortalityMultiplier(state.bioAugmentLevel, health, bioUnpaid)
      : 1.0;

  let annualProb = baseProb * eraMult * healthMult * bioMult;

  if (age < 60) {
    // Keep pre-60 crisis triggers realistic & fair, and NEVER silent-kill
    const pre60Cap =
      health < 30
        ? 0.045
        : safeYear <= 1953
          ? 0.016
          : 0.0085;
    annualProb = Math.min(pre60Cap, annualProb);
  } else {
    // Without bio augmentation, mortality climbs steeply past 100
    if (state.bioAugmentLevel === 0 && age >= 100) {
      annualProb = Math.max(annualProb, 0.42 + (age - 100) * 0.07);
    }
    annualProb = Math.min(0.95, annualProb);
  }

  const step = nextRandom(rngState);
  if (step.value >= annualProb) {
    return {
      outcome: 'alive',
      annualProb,
      nextRngState: step.nextState,
    };
  }

  if (age < 60) {
    if (hasUnseenMortalityCrisis) {
      return {
        outcome: 'trigger_crisis_card',
        annualProb,
        nextRngState: step.nextState,
      };
    }
    // If all crisis cards were already survived and health is critically low
    if (health <= 20) {
      return {
        outcome: 'health_passing',
        annualProb,
        nextRngState: step.nextState,
      };
    }
    return {
      outcome: 'alive',
      annualProb,
      nextRngState: step.nextState,
    };
  }

  return {
    outcome: health <= 25 ? 'health_passing' : 'natural_passing',
    annualProb,
    nextRngState: step.nextState,
  };
}
