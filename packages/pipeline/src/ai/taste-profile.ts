import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { resolveWorkspaceRoot } from '../env.js';

export const ConfirmedTasteRuleSchema = z.object({
  id: z.string().trim().min(1),
  axis: z.string().trim().min(1),
  rule: z.string().trim().min(2),
  evidenceCount: z.number().int().min(1).default(1),
  promotedAt: z.string().trim().min(4),
  userConfirmed: z.boolean().optional(),
});

export const ActiveTasteHypothesisSchema = z.object({
  id: z.string().trim().min(1),
  axis: z.string().trim().min(1),
  hypothesis: z.string().trim().min(2),
  evidenceCount: z.number().int().min(1).default(1),
  lastSeen: z.string().trim().min(4),
  nextTestIdea: z.string().trim().optional(),
});

export const TasteChoiceEntrySchema = z.object({
  id: z.string().trim().min(1),
  date: z.string().trim().min(4),
  topic: z.string().trim().min(1),
  axis: z.string().trim().min(1),
  chosen: z.string().trim().min(1),
  rejected: z.array(z.string().trim().min(1)).default([]),
  editedFrom: z.string().trim().optional(),
  userFeedback: z.string().trim().optional(),
  inferredReason: z.string().trim().min(2),
});

export const EditorialTasteProfileSchema = z.object({
  version: z.number().int().min(1).default(1),
  updatedAt: z.string().trim().min(4),
  promotionThreshold: z.number().int().min(1).default(2),
  confirmedRules: z.array(ConfirmedTasteRuleSchema).default([]),
  activeHypotheses: z.array(ActiveTasteHypothesisSchema).default([]),
  choiceLog: z.array(TasteChoiceEntrySchema).default([]),
});

export type ConfirmedTasteRule = z.infer<typeof ConfirmedTasteRuleSchema>;
export type ActiveTasteHypothesis = z.infer<typeof ActiveTasteHypothesisSchema>;
export type TasteChoiceEntry = z.infer<typeof TasteChoiceEntrySchema>;
export type EditorialTasteProfile = z.infer<typeof EditorialTasteProfileSchema>;

export const DEFAULT_MAX_PROFILE_PROMPT_CHARS = 8000;

export const NON_WRITING_TASTE_AXES = new Set<string>(['ui_copy', 'ui_layout']);

export function isWritingTasteAxis(axis: string): boolean {
  const normalized = axis.trim().toLowerCase();
  return !normalized.startsWith('ui_') && !NON_WRITING_TASTE_AXES.has(normalized);
}

export interface TasteProfileAxisStats {
  totalRules: number;
  writingRules: number;
  nonWritingRules: number;
  totalHypotheses: number;
  writingHypotheses: number;
  totalChoices: number;
  writingChoices: number;
  nonWritingChoices: number;
  writingChoiceSharePct: number;
}

export function getTasteProfileAxisStats(profile: EditorialTasteProfile): TasteProfileAxisStats {
  const writingRules = profile.confirmedRules.filter((r) => isWritingTasteAxis(r.axis)).length;
  const writingHypotheses = profile.activeHypotheses.filter((h) => isWritingTasteAxis(h.axis)).length;
  const writingChoices = profile.choiceLog.filter((c) => isWritingTasteAxis(c.axis)).length;
  const totalChoices = profile.choiceLog.length;
  const writingChoiceSharePct =
    totalChoices > 0 ? Number(((writingChoices / totalChoices) * 100).toFixed(1)) : 100;

  return {
    totalRules: profile.confirmedRules.length,
    writingRules,
    nonWritingRules: profile.confirmedRules.length - writingRules,
    totalHypotheses: profile.activeHypotheses.length,
    writingHypotheses,
    totalChoices,
    writingChoices,
    nonWritingChoices: totalChoices - writingChoices,
    writingChoiceSharePct,
  };
}

/**
 * Loads `editorial/taste-profile.json` from the repo root so automated daily draft generation
 * inherits pairwise user choice logs (chosen vs. rejected + inferred reason) and active hypotheses.
 */
export function loadEditorialTasteProfile(workspaceRoot?: string): EditorialTasteProfile | null {
  try {
    const root = workspaceRoot ?? resolveWorkspaceRoot();
    const profilePath = path.join(root, 'editorial', 'taste-profile.json');
    if (!fs.existsSync(profilePath)) return null;
    const raw = fs.readFileSync(profilePath, 'utf-8').trim();
    if (!raw) return null;
    const parsed = EditorialTasteProfileSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveEditorialTasteProfile(
  profile: EditorialTasteProfile,
  workspaceRootOrFilePath?: string,
): string {
  const validated = EditorialTasteProfileSchema.parse(profile);
  const targetPath =
    workspaceRootOrFilePath && workspaceRootOrFilePath.endsWith('.json')
      ? workspaceRootOrFilePath
      : path.join(
          workspaceRootOrFilePath ?? resolveWorkspaceRoot(),
          'editorial',
          'taste-profile.json',
        );
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, `${JSON.stringify(validated, null, 2)}\n`, 'utf-8');
  return targetPath;
}

export interface FormatTasteProfileOptions {
  maxChoices?: number;
  maxHypotheses?: number;
  maxChars?: number;
  axisScope?: 'writing_only' | 'writing_first' | 'all';
}

export function selectChoicesForPrompt(
  choiceLog: readonly TasteChoiceEntry[],
  maxChoices: number,
  axisScope: 'writing_only' | 'writing_first' | 'all' = 'writing_first',
): TasteChoiceEntry[] {
  if (maxChoices <= 0 || choiceLog.length === 0) return [];

  if (axisScope === 'all') {
    return choiceLog.slice(-maxChoices).reverse();
  }

  const writingChoices = choiceLog.filter((c) => isWritingTasteAxis(c.axis));
  if (axisScope === 'writing_only') {
    return writingChoices.slice(-maxChoices).reverse();
  }

  // writing_first: fill prompt slots with writing-axis choices first so ui_copy/ui_layout logs
  // never crowd out writing choices. If the most recent choiceLog entry is non-writing, keep it
  // in the final slot (when maxChoices >= 1) for backward compatibility while writing choices lead.
  const latestEntry = choiceLog[choiceLog.length - 1]!;
  const latestIsWriting = isWritingTasteAxis(latestEntry.axis);

  if (latestIsWriting) {
    const selected = writingChoices.slice(-maxChoices).reverse();
    return selected;
  }

  const writingQuota = Math.max(0, maxChoices - 1);
  const selectedWriting = writingQuota > 0 ? writingChoices.slice(-writingQuota).reverse() : [];
  return [...selectedWriting, latestEntry];
}

export function formatTasteProfileForPrompt(
  profile: EditorialTasteProfile,
  options: FormatTasteProfileOptions = {},
): string {
  const maxChoices = options.maxChoices ?? 6;
  const maxHypotheses = options.maxHypotheses ?? 8;
  const maxChars = options.maxChars ?? DEFAULT_MAX_PROFILE_PROMPT_CHARS;
  const axisScope = options.axisScope ?? 'writing_first';

  const blocks: string[] = [];

  const filteredRules =
    axisScope === 'all'
      ? profile.confirmedRules
      : profile.confirmedRules.filter((r) => isWritingTasteAxis(r.axis));
  const rulesToUse =
    axisScope === 'writing_first' && filteredRules.length === 0
      ? profile.confirmedRules
      : filteredRules;

  if (rulesToUse.length > 0) {
    blocks.push(
      [
        '[선택 로그에서 승격된 확정 문체 기준]',
        ...rulesToUse.map((r) => `- (${r.axis}) ${r.rule}`),
      ].join('\n'),
    );
  }

  const hypPool =
    axisScope === 'all'
      ? profile.activeHypotheses
      : profile.activeHypotheses.filter((h) => isWritingTasteAxis(h.axis));
  const effectiveHypPool =
    axisScope === 'writing_first' && hypPool.length === 0 ? profile.activeHypotheses : hypPool;
  const hypotheses = [...effectiveHypPool]
    .sort((a, b) => b.lastSeen.localeCompare(a.lastSeen) || b.evidenceCount - a.evidenceCount)
    .slice(0, maxHypotheses);
  if (hypotheses.length > 0) {
    blocks.push(
      [
        '[관찰 중인 취향 가설 (우선 참고하되 글 성격에 맞춰 유연 적용)]',
        ...hypotheses.map((h) => `- (${h.axis}, 관찰 ${h.evidenceCount}회) ${h.hypothesis}`),
      ].join('\n'),
    );
  }

  const recentChoices = selectChoicesForPrompt(profile.choiceLog, maxChoices, axisScope);
  if (recentChoices.length > 0) {
    const lines = recentChoices.map((c) => {
      const firstRejected = c.rejected[0] ? ` / 비선택 예: "${c.rejected[0]}"` : '';
      return `- [${c.axis}] 선택: "${c.chosen}"${firstRejected} → 이유 추론: ${c.inferredReason}`;
    });
    blocks.push(['[최근 운영자 A/B 선택 대비 기록 (editorial/taste-profile.json)]', ...lines].join('\n'));
  }

  const combined = blocks.join('\n\n').trim();
  if (!combined) return '';
  return combined.length > maxChars ? combined.slice(0, maxChars).trimEnd() : combined;
}
