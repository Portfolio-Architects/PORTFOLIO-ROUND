import fs from 'node:fs';
import path from 'node:path';
import { resolveRepoRoot, writeFileAtomicUtf8 } from './budgets.js';
import {
  AppRsiTasteSchema,
  type AppCycleHistoryEntry,
  type AppDomainId,
  type AppRsiTaste,
} from './types.js';

export function getDefaultAppTastePath(repoRoot = resolveRepoRoot()): string {
  return path.join(repoRoot, 'editorial', 'app-rsi-taste.json');
}

export function createEmptyAppTaste(today = new Date().toISOString().slice(0, 10)): AppRsiTaste {
  return {
    version: 1,
    updatedAt: today,
    promotionThreshold: 2,
    confirmedEngineeringRules: [],
    activeHypotheses: [],
    rejectedExperiments: [],
    cycleHistory: [],
  };
}

export function loadAppRsiTaste(filePath = getDefaultAppTastePath()): AppRsiTaste {
  if (!fs.existsSync(filePath)) {
    return createEmptyAppTaste();
  }
  const raw = fs.readFileSync(filePath, 'utf-8').trim();
  if (!raw) return createEmptyAppTaste();
  return AppRsiTasteSchema.parse(JSON.parse(raw));
}

export function saveAppRsiTaste(
  taste: AppRsiTaste,
  filePath = getDefaultAppTastePath(),
): void {
  const validated = AppRsiTasteSchema.parse(taste);
  writeFileAtomicUtf8(filePath, `${JSON.stringify(validated, null, 2)}\n`);
}

function slugifyToken(input: string): string {
  if (typeof input !== 'string') return 'general';
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'general'
  );
}

function collectAllAppTasteIds(taste: AppRsiTaste): Set<string> {
  const ids = new Set<string>();
  for (const r of taste.confirmedEngineeringRules) ids.add(r.id);
  for (const h of taste.activeHypotheses) ids.add(h.id);
  for (const j of taste.rejectedExperiments) ids.add(j.id);
  return ids;
}

function allocateUniqueId(
  prefix: string,
  domain: AppDomainId,
  axis: string,
  existingIds: ReadonlySet<string>,
): string {
  const domSlug = slugifyToken(domain);
  const axisSlug = slugifyToken(axis);
  let seq = 1;
  while (existingIds.has(`${prefix}-${domSlug}-${axisSlug}-${seq}`)) {
    seq += 1;
  }
  return `${prefix}-${domSlug}-${axisSlug}-${seq}`;
}

export interface AppFeedbackInput {
  decision: 'accept' | 'reject';
  domain: AppDomainId;
  axis: string;
  note: string;
  id?: string;
  today?: string;
}

export interface AppFeedbackResult {
  updatedTaste: AppRsiTaste;
  action: 'promoted' | 'hypothesis_recorded' | 'rule_reinforced' | 'rejected_recorded';
  entryId: string;
}

/**
 * Recursive app-wide operator feedback protocol:
 * - Accept: increments matching activeHypothesis (same id, or same domain+axis) and promotes to
 *   confirmedEngineeringRules once evidenceCount >= promotionThreshold (default 2).
 * - Reject: logs into rejectedExperiments (injected as negative constraints on next --propose)
 *   and drops matching activeHypothesis on the same id or domain+axis.
 */
export function recordAppFeedback(
  taste: AppRsiTaste,
  input: AppFeedbackInput,
): AppFeedbackResult {
  const safeTaste = taste && typeof taste === 'object' ? taste : createEmptyAppTaste();
  const today =
    (typeof input?.today === 'string' && input.today.trim()) ||
    new Date().toISOString().slice(0, 10);
  const domain = input?.domain ?? 'app_wide';
  const axis = typeof input?.axis === 'string' ? input.axis.trim() : '';
  const note = typeof input?.note === 'string' ? input.note.trim() : '';
  const customId = typeof input?.id === 'string' ? input.id.trim() : undefined;

  const next: AppRsiTaste = {
    ...safeTaste,
    updatedAt: today,
    confirmedEngineeringRules: Array.isArray(safeTaste.confirmedEngineeringRules)
      ? [...safeTaste.confirmedEngineeringRules]
      : [],
    activeHypotheses: Array.isArray(safeTaste.activeHypotheses)
      ? [...safeTaste.activeHypotheses]
      : [],
    rejectedExperiments: Array.isArray(safeTaste.rejectedExperiments)
      ? [...safeTaste.rejectedExperiments]
      : [],
    cycleHistory: Array.isArray(safeTaste.cycleHistory) ? [...safeTaste.cycleHistory] : [],
  };
  const existingIds = collectAllAppTasteIds(next);

  if (input.decision === 'reject') {
    const entryId =
      customId && !existingIds.has(customId)
        ? customId
        : allocateUniqueId('rej', domain, axis, existingIds);
    next.rejectedExperiments.push({
      id: entryId,
      domain,
      axis,
      reason: note,
      rejectedAt: today,
      ...(customId ? { relatedId: customId } : {}),
    });
    const matchedCustomHyp = Boolean(
      customId && next.activeHypotheses.some((h) => h.id === customId),
    );
    next.activeHypotheses = next.activeHypotheses.filter((h) =>
      matchedCustomHyp ? h.id !== customId : !(h.domain === domain && h.axis === axis),
    );
    return { updatedTaste: next, action: 'rejected_recorded', entryId };
  }

  // Decision === 'accept'
  const existingRuleIdx = next.confirmedEngineeringRules.findIndex(
    (r) =>
      (customId && r.id === customId) ||
      (r.domain === domain && r.axis === axis && r.rule === note),
  );
  if (existingRuleIdx >= 0) {
    const existing = next.confirmedEngineeringRules[existingRuleIdx]!;
    next.confirmedEngineeringRules[existingRuleIdx] = {
      ...existing,
      evidenceCount: existing.evidenceCount + 1,
      userConfirmed: true,
    };
    return { updatedTaste: next, action: 'rule_reinforced', entryId: existing.id };
  }

  const hypIdx = customId
    ? next.activeHypotheses.findIndex((h) => h.id === customId)
    : next.activeHypotheses.findIndex((h) => h.domain === domain && h.axis === axis);

  if (hypIdx >= 0) {
    const existingHyp = next.activeHypotheses[hypIdx]!;
    const newCount = existingHyp.evidenceCount + 1;
    const mergedText = note.length >= existingHyp.hypothesis.length ? note : existingHyp.hypothesis;
    if (newCount >= next.promotionThreshold) {
      const candidateRuleId = existingHyp.id.replace(/^hyp-/, 'rule-');
      const ruleId = existingIds.has(candidateRuleId)
        ? allocateUniqueId('rule', existingHyp.domain, existingHyp.axis, existingIds)
        : candidateRuleId;
      next.activeHypotheses.splice(hypIdx, 1);
      next.confirmedEngineeringRules.push({
        id: ruleId,
        domain: existingHyp.domain,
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

  const hypId =
    customId && !existingIds.has(customId)
      ? customId
      : allocateUniqueId('hyp', domain, axis, existingIds);

  if (next.promotionThreshold <= 1) {
    const candidateRuleId = hypId.replace(/^hyp-/, 'rule-');
    const ruleId = existingIds.has(candidateRuleId)
      ? allocateUniqueId('rule', domain, axis, existingIds)
      : candidateRuleId;
    next.confirmedEngineeringRules.push({
      id: ruleId,
      domain,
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
    domain,
    axis,
    hypothesis: note,
    evidenceCount: 1,
    lastSeen: today,
  });
  return { updatedTaste: next, action: 'hypothesis_recorded', entryId: hypId };
}

export function appendAppCycleHistory(
  taste: AppRsiTaste,
  entry: Omit<AppCycleHistoryEntry, 'id' | 'delta'>,
): AppRsiTaste {
  const safeTaste = taste && typeof taste === 'object' ? taste : createEmptyAppTaste();
  const prevHistory = Array.isArray(safeTaste.cycleHistory) ? safeTaste.cycleHistory : [];
  const existingCycleIds = new Set(prevHistory.map((c) => c.id));
  const safeTimestamp =
    typeof entry?.timestamp === 'string' && entry.timestamp.trim()
      ? entry.timestamp
      : new Date().toISOString();
  const stamp = safeTimestamp.replace(/[^0-9]/g, '').slice(0, 14) || '0';
  let seq = prevHistory.length + 1;
  while (existingCycleIds.has(`app-cyc-${stamp}-${seq}`)) {
    seq += 1;
  }
  const id = `app-cyc-${stamp}-${seq}`;
  const rawDelta = entry.afterScore - entry.beforeScore;
  const roundedDelta = Number.isFinite(rawDelta) ? Number(rawDelta.toFixed(2)) : 0;
  const delta = roundedDelta === 0 ? 0 : roundedDelta;
  const nextHistory = [...prevHistory, { ...entry, timestamp: safeTimestamp, id, delta }].slice(
    -60,
  );
  const updatedAt = /^\d{4}-\d{2}-\d{2}/.test(safeTimestamp)
    ? safeTimestamp.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  return {
    ...safeTaste,
    updatedAt,
    cycleHistory: nextHistory,
  };
}

export function formatAppTasteForPrompt(taste: AppRsiTaste): string {
  if (!taste || typeof taste !== 'object') return '';
  const sections: string[] = [];
  const confirmed = Array.isArray(taste.confirmedEngineeringRules)
    ? taste.confirmedEngineeringRules
    : [];
  const hypotheses = Array.isArray(taste.activeHypotheses) ? taste.activeHypotheses : [];
  const rejected = Array.isArray(taste.rejectedExperiments) ? taste.rejectedExperiments : [];

  if (confirmed.length > 0) {
    sections.push(
      [
        '[앱 전체 확정 엔지니어링 원칙 (절대 위반 금지)]',
        ...confirmed.map((r) => `- [${r.domain}/${r.axis}] ${r.rule}`),
      ].join('\n'),
    );
  }

  if (hypotheses.length > 0) {
    sections.push(
      [
        '[관찰 중인 앱 개선 가설]',
        ...hypotheses.map((h) => `- [${h.domain}/${h.axis}, ${h.evidenceCount}회] ${h.hypothesis}`),
      ].join('\n'),
    );
  }

  if (rejected.length > 0) {
    sections.push(
      [
        '[반려된 앱 실험 방향 (반복 제안 금지)]',
        ...rejected
          .slice(-12)
          .map((r) => `- [${r.domain}/${r.axis}, ${r.rejectedAt}] ${r.reason}`),
      ].join('\n'),
    );
  }

  return sections.join('\n\n');
}
