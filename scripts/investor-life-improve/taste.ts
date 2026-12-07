import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

export const ConfirmedDesignRuleSchema = z.object({
  id: z.string().trim().min(1),
  axis: z.string().trim().min(1),
  rule: z.string().trim().min(2),
  evidenceCount: z.number().int().min(1).default(1),
  promotedAt: z.string().trim().min(4),
  userConfirmed: z.boolean().optional(),
});

export const ActiveDesignHypothesisSchema = z.object({
  id: z.string().trim().min(1),
  axis: z.string().trim().min(1),
  hypothesis: z.string().trim().min(2),
  evidenceCount: z.number().int().min(1).default(1),
  lastSeen: z.string().trim().min(4),
});

export const RejectedExperimentSchema = z.object({
  id: z.string().trim().min(1),
  axis: z.string().trim().min(1),
  reason: z.string().trim().min(2),
  rejectedAt: z.string().trim().min(4),
  relatedId: z.string().trim().optional(),
});

export const CycleHistoryEntrySchema = z.object({
  id: z.string().trim().min(1),
  timestamp: z.string().trim().min(4),
  mode: z.enum(['diagnose', 'apply', 'verify']),
  beforeScore: z.number().min(0).max(100),
  afterScore: z.number().min(0).max(100),
  delta: z.number(),
  accepted: z.boolean(),
  summary: z.string().trim().min(1),
  roundsUsed: z.number().int().min(0).max(10).optional(),
});

export const InvestorLifeTasteSchema = z.object({
  version: z.number().int().min(1).default(1),
  updatedAt: z.string().trim().min(4),
  promotionThreshold: z.number().int().min(1).default(2),
  confirmedDesignRules: z.array(ConfirmedDesignRuleSchema).default([]),
  activeHypotheses: z.array(ActiveDesignHypothesisSchema).default([]),
  rejectedExperiments: z.array(RejectedExperimentSchema).default([]),
  cycleHistory: z.array(CycleHistoryEntrySchema).default([]),
});

export type ConfirmedDesignRule = z.infer<typeof ConfirmedDesignRuleSchema>;
export type ActiveDesignHypothesis = z.infer<typeof ActiveDesignHypothesisSchema>;
export type RejectedExperiment = z.infer<typeof RejectedExperimentSchema>;
export type CycleHistoryEntry = z.infer<typeof CycleHistoryEntrySchema>;
export type InvestorLifeTaste = z.infer<typeof InvestorLifeTasteSchema>;

export function resolveRepoRoot(): string {
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(thisDir, '../..');
}

export function getDefaultTastePath(repoRoot = resolveRepoRoot()): string {
  return path.join(repoRoot, 'editorial', 'investor-life-taste.json');
}

export function createEmptyTaste(today = new Date().toISOString().slice(0, 10)): InvestorLifeTaste {
  return {
    version: 1,
    updatedAt: today,
    promotionThreshold: 2,
    confirmedDesignRules: [],
    activeHypotheses: [],
    rejectedExperiments: [],
    cycleHistory: [],
  };
}

export function loadInvestorLifeTaste(filePath = getDefaultTastePath()): InvestorLifeTaste {
  if (!fs.existsSync(filePath)) {
    return createEmptyTaste();
  }
  const raw = fs.readFileSync(filePath, 'utf-8').trim();
  if (!raw) return createEmptyTaste();
  return InvestorLifeTasteSchema.parse(JSON.parse(raw));
}

export function saveInvestorLifeTaste(
  taste: InvestorLifeTaste,
  filePath = getDefaultTastePath(),
): void {
  const validated = InvestorLifeTasteSchema.parse(taste);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(validated, null, 2)}\n`, 'utf-8');
}

function slugifyAxis(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'general'
  );
}

function allocateUniqueId(prefix: string, axis: string, existingIds: ReadonlySet<string>): string {
  const slug = slugifyAxis(axis);
  let seq = 1;
  while (existingIds.has(`${prefix}-${slug}-${seq}`)) {
    seq += 1;
  }
  return `${prefix}-${slug}-${seq}`;
}

function collectAllTasteIds(taste: InvestorLifeTaste): Set<string> {
  const ids = new Set<string>();
  for (const r of taste.confirmedDesignRules) ids.add(r.id);
  for (const h of taste.activeHypotheses) ids.add(h.id);
  for (const j of taste.rejectedExperiments) ids.add(j.id);
  return ids;
}

export interface OperatorFeedbackInput {
  decision: 'accept' | 'reject';
  axis: string;
  note: string;
  id?: string;
  today?: string;
}

export interface OperatorFeedbackResult {
  updatedTaste: InvestorLifeTaste;
  action: 'promoted' | 'hypothesis_recorded' | 'rule_reinforced' | 'rejected_recorded';
  entryId: string;
}

/**
 * Applies operator accept/reject feedback following the recursive taste protocol:
 * - Accept: increments matching activeHypothesis evidenceCount and auto-promotes to
 *   confirmedDesignRules once evidenceCount >= promotionThreshold (default 2).
 * - Reject: logs into rejectedExperiments (injected as negative constraints on next --apply)
 *   and drops any matching activeHypothesis (by id or axis).
 */
export function recordOperatorFeedback(
  taste: InvestorLifeTaste,
  input: OperatorFeedbackInput,
): OperatorFeedbackResult {
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const axis = input.axis.trim();
  const note = input.note.trim();
  const customId = input.id?.trim();

  const next: InvestorLifeTaste = {
    ...taste,
    updatedAt: today,
    confirmedDesignRules: [...taste.confirmedDesignRules],
    activeHypotheses: [...taste.activeHypotheses],
    rejectedExperiments: [...taste.rejectedExperiments],
    cycleHistory: [...taste.cycleHistory],
  };
  const existingIds = collectAllTasteIds(next);

  if (input.decision === 'reject') {
    const entryId =
      customId && !next.rejectedExperiments.some((r) => r.id === customId)
        ? customId
        : allocateUniqueId('rej', axis, existingIds);
    next.rejectedExperiments.push({
      id: entryId,
      axis,
      reason: note,
      rejectedAt: today,
      ...(customId ? { relatedId: customId } : {}),
    });
    next.activeHypotheses = next.activeHypotheses.filter((h) =>
      customId ? h.id !== customId && h.axis !== axis : h.axis !== axis,
    );
    return { updatedTaste: next, action: 'rejected_recorded', entryId };
  }

  // Decision === 'accept'
  const existingRuleIdx = next.confirmedDesignRules.findIndex(
    (r) => (customId && r.id === customId) || (r.axis === axis && r.rule === note),
  );
  if (existingRuleIdx >= 0) {
    const existing = next.confirmedDesignRules[existingRuleIdx]!;
    next.confirmedDesignRules[existingRuleIdx] = {
      ...existing,
      evidenceCount: existing.evidenceCount + 1,
      userConfirmed: true,
    };
    return { updatedTaste: next, action: 'rule_reinforced', entryId: existing.id };
  }

  const hypIdx = next.activeHypotheses.findIndex(
    (h) => (customId && h.id === customId) || h.axis === axis,
  );

  if (hypIdx >= 0) {
    const existingHyp = next.activeHypotheses[hypIdx]!;
    const newCount = existingHyp.evidenceCount + 1;
    const mergedText = note.length >= existingHyp.hypothesis.length ? note : existingHyp.hypothesis;
    if (newCount >= next.promotionThreshold) {
      const candidateRuleId = existingHyp.id.replace(/^hyp-/, 'rule-');
      const ruleId = existingIds.has(candidateRuleId)
        ? allocateUniqueId('rule', existingHyp.axis, existingIds)
        : candidateRuleId;
      next.activeHypotheses.splice(hypIdx, 1);
      next.confirmedDesignRules.push({
        id: ruleId,
        axis: existingHyp.axis,
        rule: mergedText,
        evidenceCount: newCount,
        promotedAt: today,
        userConfirmed: true,
      });
      return { updatedTaste: next, action: 'promoted', entryId: ruleId };
    }
    next.activeHypotheses[hypIdx] = {
      ...existingHyp,
      hypothesis: mergedText,
      evidenceCount: newCount,
      lastSeen: today,
    };
    return { updatedTaste: next, action: 'hypothesis_recorded', entryId: existingHyp.id };
  }

  // First observation on this axis
  const hypId =
    customId && !existingIds.has(customId)
      ? customId
      : allocateUniqueId('hyp', axis, existingIds);
  if (next.promotionThreshold <= 1) {
    const candidateRuleId = hypId.replace(/^hyp-/, 'rule-');
    const ruleId = existingIds.has(candidateRuleId)
      ? allocateUniqueId('rule', axis, existingIds)
      : candidateRuleId;
    next.confirmedDesignRules.push({
      id: ruleId,
      axis,
      rule: note,
      evidenceCount: 1,
      promotedAt: today,
      userConfirmed: true,
    });
    return { updatedTaste: next, action: 'promoted', entryId: ruleId };
  }

  next.activeHypotheses.push({
    id: hypId,
    axis,
    hypothesis: note,
    evidenceCount: 1,
    lastSeen: today,
  });
  return { updatedTaste: next, action: 'hypothesis_recorded', entryId: hypId };
}

export function appendCycleHistory(
  taste: InvestorLifeTaste,
  entry: Omit<CycleHistoryEntry, 'id' | 'delta'>,
): InvestorLifeTaste {
  const id = `cyc-${entry.timestamp.replace(/[^0-9]/g, '').slice(0, 14)}-${taste.cycleHistory.length + 1}`;
  const delta = Number((entry.afterScore - entry.beforeScore).toFixed(2));
  const nextHistory = [...taste.cycleHistory, { ...entry, id, delta }].slice(-40);
  return {
    ...taste,
    updatedAt: entry.timestamp.slice(0, 10),
    cycleHistory: nextHistory,
  };
}

export function formatTasteForPrompt(taste: InvestorLifeTaste): string {
  const sections: string[] = [];

  if (taste.confirmedDesignRules.length > 0) {
    sections.push(
      [
        '[확정 설계 원칙 (절대 위반 금지)]',
        ...taste.confirmedDesignRules.map((r) => `- (${r.axis}) ${r.rule}`),
      ].join('\n'),
    );
  }

  if (taste.activeHypotheses.length > 0) {
    sections.push(
      [
        '[관찰 중인 운영자 가설]',
        ...taste.activeHypotheses.map(
          (h) => `- (${h.axis}, ${h.evidenceCount}회) ${h.hypothesis}`,
        ),
      ].join('\n'),
    );
  }

  if (taste.rejectedExperiments.length > 0) {
    sections.push(
      [
        '[반려된 실험 방향 (반복 제안 금지)]',
        ...taste.rejectedExperiments
          .slice(-10)
          .map((r) => `- (${r.axis}, ${r.rejectedAt}) ${r.reason}`),
      ].join('\n'),
    );
  }

  return sections.join('\n\n');
}
