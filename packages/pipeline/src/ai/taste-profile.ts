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

const DEFAULT_MAX_PROFILE_PROMPT_CHARS = 8000;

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

export function formatTasteProfileForPrompt(
  profile: EditorialTasteProfile,
  options: { maxChoices?: number; maxHypotheses?: number; maxChars?: number } = {},
): string {
  const maxChoices = options.maxChoices ?? 6;
  const maxHypotheses = options.maxHypotheses ?? 8;
  const maxChars = options.maxChars ?? DEFAULT_MAX_PROFILE_PROMPT_CHARS;

  const blocks: string[] = [];

  if (profile.confirmedRules.length > 0) {
    blocks.push(
      [
        '[선택 로그에서 승격된 확정 문체 기준]',
        ...profile.confirmedRules.map((r) => `- (${r.axis}) ${r.rule}`),
      ].join('\n'),
    );
  }

  const hypotheses = [...profile.activeHypotheses]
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

  const recentChoices = profile.choiceLog.slice(-maxChoices).reverse();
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
