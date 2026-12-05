import type { ToolId } from './ranking-stats.js';
import type { ToolGrade } from './us-stock-tax.js';

export const TOOL_PROGRESS_STORAGE_KEY = 'round-tools-progress-v1';
export const TOOL_SESSION_STORAGE_KEY = 'round-tools-session-v1';
export const TOOL_PROGRESS_EVENT = 'round:tool-progress-change';

export interface ToolCompletionEntry {
  completedAt: string;
  bestGrade: ToolGrade;
}

export type ToolProgressMap = Partial<Record<ToolId, ToolCompletionEntry>>;

const GRADE_WEIGHT: Record<ToolGrade, number> = {
  D: 1,
  C: 2,
  B: 3,
  A: 4,
  S: 5,
};

function isToolGrade(value: unknown): value is ToolGrade {
  return value === 'S' || value === 'A' || value === 'B' || value === 'C' || value === 'D';
}

export function pickBetterGrade(a: ToolGrade | undefined, b: ToolGrade): ToolGrade {
  if (!a) return b;
  return GRADE_WEIGHT[b] > GRADE_WEIGHT[a] ? b : a;
}

export function readToolProgress(): ToolProgressMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(TOOL_PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};

    const clean: ToolProgressMap = {};
    for (const toolId of ['us-stock-tax', 'tax-saving-accounts'] as const) {
      const entry = parsed[toolId] as { completedAt?: unknown; bestGrade?: unknown } | undefined;
      if (
        entry &&
        typeof entry === 'object' &&
        typeof entry.completedAt === 'string' &&
        isToolGrade(entry.bestGrade)
      ) {
        clean[toolId] = {
          completedAt: entry.completedAt,
          bestGrade: entry.bestGrade,
        };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function recordToolCompletion(toolId: ToolId, grade: ToolGrade): ToolProgressMap {
  if (typeof window === 'undefined') return {};
  const current = readToolProgress();
  const prev = current[toolId];
  const next: ToolProgressMap = {
    ...current,
    [toolId]: {
      completedAt: prev?.completedAt ?? new Date().toISOString(),
      bestGrade: pickBetterGrade(prev?.bestGrade, grade),
    },
  };
  try {
    window.localStorage.setItem(TOOL_PROGRESS_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(TOOL_PROGRESS_EVENT, { detail: next }));
  } catch {
    // Ignore storage quota/private mode errors
  }
  return next;
}

export function countCompletedTools(progress: ToolProgressMap): number {
  let count = 0;
  if (progress['us-stock-tax']) count += 1;
  if (progress['tax-saving-accounts']) count += 1;
  return count;
}

export function getOrCreateToolSessionId(): string {
  if (typeof window === 'undefined') return 'ssr-session-placeholder';
  try {
    const existing = window.localStorage.getItem(TOOL_SESSION_STORAGE_KEY);
    if (existing && /^[A-Za-z0-9_-]{8,80}$/.test(existing)) {
      return existing;
    }
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    const created = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    window.localStorage.setItem(TOOL_SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return `fallback-${Math.random().toString(36).slice(2, 14)}`;
  }
}
