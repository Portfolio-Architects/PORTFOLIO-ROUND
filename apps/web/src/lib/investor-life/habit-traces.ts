import type { HabitTraceCounts } from './types.js';

export function createEmptyHabitTraces(): HabitTraceCounts {
  return {
    studyWork: 0,
    financeInvest: 0,
    fitness: 0,
    social: 0,
    rest: 0,
    home: 0,
  };
}

export function normalizeHabitTraces(raw?: Partial<HabitTraceCounts> | null): HabitTraceCounts {
  if (!raw) return createEmptyHabitTraces();
  const safe = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  return {
    studyWork: safe(raw.studyWork),
    financeInvest: safe(raw.financeInvest),
    fitness: safe(raw.fitness),
    social: safe(raw.social),
    rest: safe(raw.rest),
    home: safe(raw.home),
  };
}

export function getHabitTotalCount(raw?: Partial<HabitTraceCounts> | null): number {
  const t = normalizeHabitTraces(raw);
  return t.studyWork + t.financeInvest + t.fitness + t.social + t.rest + t.home;
}

export function getHabitVisualTier(count: number): 0 | 1 | 2 | 3 {
  if (count >= 6) return 3;
  if (count >= 3) return 2;
  if (count >= 1) return 1;
  return 0;
}
