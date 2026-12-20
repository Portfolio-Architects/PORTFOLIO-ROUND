import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EditorialTasteProfileSchema,
  saveEditorialTasteProfile,
  type EditorialTasteProfile,
} from '../../packages/pipeline/src/ai/taste-profile.js';
import {
  PipelineRsiStateSchema,
  type PipelineCycleHistoryEntry,
  type PipelineDiagnosisReport,
  type PipelineRsiBudgets,
  type PipelineRsiState,
} from './types.js';

export function resolveRepoRoot(): string {
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(thisDir, '../..');
}

export function getDefaultPipelineStatePath(repoRoot = resolveRepoRoot()): string {
  return path.join(repoRoot, 'editorial', 'pipeline-rsi-state.json');
}

export function getDefaultTasteProfilePath(repoRoot = resolveRepoRoot()): string {
  return path.join(repoRoot, 'editorial', 'taste-profile.json');
}

export function getPipelineReportsDir(repoRoot = resolveRepoRoot()): string {
  return path.join(repoRoot, 'editorial', 'pipeline-reports');
}

export const DEFAULT_PIPELINE_RSI_BUDGETS: PipelineRsiBudgets = {
  minPipelineHealthScore: 85,
  maxScoreRegressionTolerance: 1.5,
  minGoldenPassRatePct: 100,
  minPrefilterF1Pct: 90,
  minStyleGuardRecallPct: 90,
  maxStyleFalsePositiveCount: 0,
  minWritingChoiceShareInPromptPct: 60,
  maxChoiceLogEntries: 20,
};

export function createDefaultPipelineRsiState(
  today = new Date().toISOString().slice(0, 10),
): PipelineRsiState {
  return {
    version: 1,
    updatedAt: today,
    budgets: structuredClone(DEFAULT_PIPELINE_RSI_BUDGETS),
    processedEditLogIds: [],
    rejectedProposals: [],
    cycleHistory: [],
  };
}

export function loadPipelineRsiState(
  filePath = getDefaultPipelineStatePath(),
): PipelineRsiState {
  if (typeof filePath !== 'string' || !filePath.trim() || filePath.includes('\0')) {
    throw new Error('Invalid pipeline RSI state file path');
  }
  if (!fs.existsSync(filePath)) {
    return createDefaultPipelineRsiState();
  }
  const raw = fs.readFileSync(filePath, 'utf-8').trim();
  if (!raw) return createDefaultPipelineRsiState();
  return PipelineRsiStateSchema.parse(JSON.parse(raw));
}

export function writeFileAtomicUtf8(filePath: string, content: string): void {
  if (typeof filePath !== 'string' || !filePath.trim() || filePath.includes('\0')) {
    throw new Error('Invalid file path for atomic write');
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tempPath, content, 'utf-8');
    fs.renameSync(tempPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // Ignore temp file cleanup error
    }
    throw err;
  }
}

export function savePipelineRsiState(
  state: PipelineRsiState,
  filePath = getDefaultPipelineStatePath(),
): void {
  const validated = PipelineRsiStateSchema.parse(state);
  writeFileAtomicUtf8(filePath, `${JSON.stringify(validated, null, 2)}\n`);
}

export function loadTasteProfileStrict(
  filePath = getDefaultTasteProfilePath(),
): EditorialTasteProfile {
  if (typeof filePath !== 'string' || !filePath.trim() || filePath.includes('\0')) {
    throw new Error('Invalid taste profile file path');
  }
  if (!fs.existsSync(filePath)) {
    return EditorialTasteProfileSchema.parse({
      version: 1,
      updatedAt: new Date().toISOString().slice(0, 10),
      promotionThreshold: 2,
      confirmedRules: [],
      activeHypotheses: [],
      choiceLog: [],
    });
  }
  const raw = fs.readFileSync(filePath, 'utf-8').trim();
  if (!raw) {
    return EditorialTasteProfileSchema.parse({
      version: 1,
      updatedAt: new Date().toISOString().slice(0, 10),
      promotionThreshold: 2,
      confirmedRules: [],
      activeHypotheses: [],
      choiceLog: [],
    });
  }
  return EditorialTasteProfileSchema.parse(JSON.parse(raw));
}

/**
 * Anti-Goodhart monotonic budget verification for Pipeline RSI budgets.
 */
export function detectPipelineBudgetLoosening(
  baseline: PipelineRsiBudgets,
  candidate: PipelineRsiBudgets,
): string[] {
  if (!baseline || !candidate) {
    return ['Pipeline budget comparison missing baseline or candidate'];
  }
  const violations: string[] = [];
  const checkMin = (field: string, prev: number, next: number) => {
    if (!Number.isFinite(prev) || !Number.isFinite(next) || next < prev) {
      violations.push(`Pipeline budget loosened (${field}): ${prev} -> ${next}`);
    }
  };
  const checkMax = (field: string, prev: number, next: number) => {
    if (!Number.isFinite(prev) || !Number.isFinite(next) || next > prev) {
      violations.push(`Pipeline budget loosened (${field}): ${prev} -> ${next}`);
    }
  };

  checkMin('minPipelineHealthScore', baseline.minPipelineHealthScore, candidate.minPipelineHealthScore);
  checkMax(
    'maxScoreRegressionTolerance',
    baseline.maxScoreRegressionTolerance,
    candidate.maxScoreRegressionTolerance,
  );
  checkMin('minGoldenPassRatePct', baseline.minGoldenPassRatePct, candidate.minGoldenPassRatePct);
  checkMin('minPrefilterF1Pct', baseline.minPrefilterF1Pct, candidate.minPrefilterF1Pct);
  checkMin('minStyleGuardRecallPct', baseline.minStyleGuardRecallPct, candidate.minStyleGuardRecallPct);
  checkMax(
    'maxStyleFalsePositiveCount',
    baseline.maxStyleFalsePositiveCount,
    candidate.maxStyleFalsePositiveCount,
  );
  checkMin(
    'minWritingChoiceShareInPromptPct',
    baseline.minWritingChoiceShareInPromptPct,
    candidate.minWritingChoiceShareInPromptPct,
  );
  checkMax('maxChoiceLogEntries', baseline.maxChoiceLogEntries, candidate.maxChoiceLogEntries);

  return violations;
}

export interface PipelineBudgetRatchetChange {
  field: keyof PipelineRsiBudgets;
  before: number;
  after: number;
  observed: number;
}

export interface PipelineBudgetRatchetResult {
  changed: boolean;
  nextBudgets: PipelineRsiBudgets;
  changes: PipelineBudgetRatchetChange[];
}

/**
 * Computes strictly tighter Pipeline RSI budgets from a clean, passing diagnosis report
 * while leaving a 5-point operational headroom margin. Never loosens any threshold.
 */
export function computeRatchetedPipelineBudgets(
  current: PipelineRsiBudgets,
  report: PipelineDiagnosisReport,
): PipelineBudgetRatchetResult {
  const safeCurrent = current && typeof current === 'object' ? current : DEFAULT_PIPELINE_RSI_BUDGETS;
  const next: PipelineRsiBudgets = structuredClone(safeCurrent);
  const changes: PipelineBudgetRatchetChange[] = [];
  if (!report || typeof report !== 'object' || !report.tasteWiring || !report.golden || !report.editorialStyle || !report.prefilter || !report.feedbackLoop || !report.score || !report.shellChecks) {
    return { changed: false, nextBudgets: next, changes: [] };
  }

  const mandatoryClean =
    report.tasteWiring.agentsMdPresent &&
    !report.tasteWiring.agentsMdTruncated &&
    report.tasteWiring.tasteProfilePresent &&
    report.tasteWiring.tasteProfileValid &&
    !report.tasteWiring.formattedProfileTruncated &&
    report.tasteWiring.writingOnlyZeroUiLeak &&
    report.tasteWiring.stage2RerankTasteWired &&
    report.tasteWiring.stage3SystemPromptTasteWired &&
    report.feedbackLoop.stateSchemaValid &&
    report.golden.accuracyPct >= 100 &&
    report.golden.publicIsolationViolations === 0 &&
    report.golden.numericHallucinationBlocked &&
    report.golden.numericSignFlipBlocked !== false &&
    report.golden.unverifiedTableRowStripped &&
    report.golden.tableSubstringHijackBlocked !== false &&
    report.golden.adrFirstResolutionPassed &&
    report.golden.strictStyleGateBlockedBadDraft &&
    report.editorialStyle.falsePositives === 0 &&
    report.editorialStyle.titleSanitizerPassed &&
    report.shellChecks.status !== 'failed' &&
    (report.prefilter.patternMismatchIds?.length ?? 0) === 0 &&
    (report.feedbackLoop.editLogMinerRecallPct ?? 100) >= 100 &&
    (report.feedbackLoop.editLogMinerFalsePositives ?? 0) === 0;

  if (!mandatoryClean) {
    return { changed: false, nextBudgets: next, changes: [] };
  }

  const tightenMin = (
    field: keyof PipelineRsiBudgets,
    observed: number,
    proposed: number,
  ) => {
    const prev = next[field];
    if (
      Number.isFinite(prev) &&
      Number.isFinite(observed) &&
      Number.isFinite(proposed) &&
      proposed > prev &&
      observed >= proposed
    ) {
      next[field] = proposed;
      changes.push({ field, before: prev, after: proposed, observed });
    }
  };

  const healthObserved = Math.min(report.score.totalScore, report.score.coreInProcessScore);
  tightenMin('minPipelineHealthScore', healthObserved, Math.min(95, Math.floor(healthObserved - 5)));
  tightenMin('minPrefilterF1Pct', report.prefilter.f1Pct, Math.min(95, Math.floor(report.prefilter.f1Pct - 5)));
  tightenMin(
    'minStyleGuardRecallPct',
    report.editorialStyle.recallPct,
    Math.min(95, Math.floor(report.editorialStyle.recallPct - 5)),
  );
  const shareObserved = report.tasteWiring.promptWritingChoiceSharePct;
  const safeShareFloor = Math.min(75, Math.floor((shareObserved - 5) / 5) * 5);
  tightenMin('minWritingChoiceShareInPromptPct', shareObserved, safeShareFloor);

  return {
    changed: changes.length > 0,
    nextBudgets: next,
    changes,
  };
}

export function appendPipelineCycleHistory(
  state: PipelineRsiState,
  entry: Omit<PipelineCycleHistoryEntry, 'id' | 'delta'>,
): PipelineRsiState {
  const prevHistory = Array.isArray(state?.cycleHistory) ? state.cycleHistory : [];
  const existingIds = new Set(prevHistory.map((c) => c.id));
  const rawTimestamp = typeof entry?.timestamp === 'string' ? entry.timestamp : new Date().toISOString();
  const stamp = rawTimestamp.replace(/[^0-9]/g, '').slice(0, 14);
  let seq = prevHistory.length + 1;
  while (existingIds.has(`pipe-cyc-${stamp}-${seq}`)) {
    seq += 1;
  }
  const id = `pipe-cyc-${stamp}-${seq}`;
  const rawDelta = entry.afterScore - entry.beforeScore;
  const roundedDelta = Number.isFinite(rawDelta) ? Number(rawDelta.toFixed(2)) : 0;
  const delta = roundedDelta === 0 ? 0 : roundedDelta;
  const nextHistory = [...prevHistory, { ...entry, timestamp: rawTimestamp, id, delta }].slice(-60);
  const updatedAt = /^\d{4}-\d{2}-\d{2}/.test(rawTimestamp)
    ? rawTimestamp.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  return {
    ...state,
    updatedAt,
    cycleHistory: nextHistory,
  };
}

function slugifyToken(input: string): string {
  if (typeof input !== 'string') return 'general';
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'general'
  );
}

function normalizeFeedbackText(input: string): string {
  if (typeof input !== 'string') return '';
  return input.replace(/\s+/g, ' ').trim().toLowerCase();
}

function allocateUniqueId(prefix: string, axis: string, existingIds: ReadonlySet<string>): string {
  const axisSlug = slugifyToken(axis);
  let seq = 1;
  while (existingIds.has(`${prefix}-${axisSlug}-${seq}`)) {
    seq += 1;
  }
  return `${prefix}-${axisSlug}-${seq}`;
}

export interface PipelineFeedbackInput {
  decision: 'accept' | 'reject';
  axis: string;
  note: string;
  id?: string;
  today?: string;
}

export interface PipelineFeedbackResult {
  updatedProfile: EditorialTasteProfile;
  updatedState: PipelineRsiState;
  action: 'promoted' | 'hypothesis_recorded' | 'rule_reinforced' | 'rejected_recorded';
  entryId: string;
}

/**
 * Recursive operator feedback for the writing pipeline:
 * - Accept: increments matching activeHypothesis in editorial/taste-profile.json and promotes to
 *   confirmedRules once evidenceCount >= promotionThreshold (default 2).
 * - Reject: records negative constraint in editorial/pipeline-rsi-state.json (rejectedProposals)
 *   and drops matching activeHypothesis from editorial/taste-profile.json.
 */
export function recordPipelineFeedback(
  profile: EditorialTasteProfile,
  state: PipelineRsiState,
  input: PipelineFeedbackInput,
): PipelineFeedbackResult {
  const today =
    (typeof input?.today === 'string' && input.today.trim()) ||
    new Date().toISOString().slice(0, 10);
  const axis = typeof input?.axis === 'string' ? input.axis.trim() : '';
  const note = typeof input?.note === 'string' ? input.note.trim() : '';
  const customId = typeof input?.id === 'string' ? input.id.trim() : undefined;

  const nextProfile: EditorialTasteProfile = {
    ...profile,
    updatedAt: today,
    confirmedRules: Array.isArray(profile?.confirmedRules) ? [...profile.confirmedRules] : [],
    activeHypotheses: Array.isArray(profile?.activeHypotheses) ? [...profile.activeHypotheses] : [],
    choiceLog: Array.isArray(profile?.choiceLog) ? [...profile.choiceLog] : [],
  };
  const nextState: PipelineRsiState = {
    ...state,
    updatedAt: today,
    processedEditLogIds: Array.isArray(state?.processedEditLogIds) ? [...state.processedEditLogIds] : [],
    rejectedProposals: Array.isArray(state?.rejectedProposals) ? [...state.rejectedProposals] : [],
    cycleHistory: Array.isArray(state?.cycleHistory) ? [...state.cycleHistory] : [],
  };

  const existingIds = new Set<string>([
    ...nextProfile.confirmedRules.map((r) => r.id),
    ...nextProfile.activeHypotheses.map((h) => h.id),
    ...nextState.rejectedProposals.map((j) => j.id),
  ]);

  if (input.decision === 'reject') {
    const entryId =
      customId && !existingIds.has(customId)
        ? customId
        : allocateUniqueId('rej-pipe', axis, existingIds);
    nextState.rejectedProposals.push({
      id: entryId,
      axis,
      reason: note,
      rejectedAt: today,
      ...(customId ? { relatedId: customId } : {}),
    });
    const normNote = normalizeFeedbackText(note);
    nextProfile.activeHypotheses = nextProfile.activeHypotheses.filter((h) => {
      if (customId) {
        return h.id !== customId;
      }
      return !(h.axis === axis && normalizeFeedbackText(h.hypothesis) === normNote);
    });
    return {
      updatedProfile: nextProfile,
      updatedState: nextState,
      action: 'rejected_recorded',
      entryId,
    };
  }

  // Decision === 'accept'
  const normNote = normalizeFeedbackText(note);
  const existingRuleIdx = nextProfile.confirmedRules.findIndex(
    (r) =>
      (customId && r.id === customId) ||
      (r.axis === axis && normalizeFeedbackText(r.rule) === normNote),
  );
  if (existingRuleIdx >= 0) {
    const existing = nextProfile.confirmedRules[existingRuleIdx]!;
    nextProfile.confirmedRules[existingRuleIdx] = {
      ...existing,
      evidenceCount: existing.evidenceCount + 1,
      userConfirmed: true,
    };
    return {
      updatedProfile: nextProfile,
      updatedState: nextState,
      action: 'rule_reinforced',
      entryId: existing.id,
    };
  }

  const hypIdx = customId
    ? nextProfile.activeHypotheses.findIndex((h) => h.id === customId)
    : nextProfile.activeHypotheses.findIndex(
        (h) => h.axis === axis && normalizeFeedbackText(h.hypothesis) === normNote,
      );

  if (hypIdx >= 0) {
    const existingHyp = nextProfile.activeHypotheses[hypIdx]!;
    const newCount = existingHyp.evidenceCount + 1;
    const mergedText = note.length >= existingHyp.hypothesis.length ? note : existingHyp.hypothesis;
    if (newCount >= nextProfile.promotionThreshold) {
      const candidateRuleId = existingHyp.id.replace(/^hyp-/, 'rule-');
      const ruleId = existingIds.has(candidateRuleId)
        ? allocateUniqueId('rule', existingHyp.axis, existingIds)
        : candidateRuleId;
      nextProfile.activeHypotheses.splice(hypIdx, 1);
      nextProfile.confirmedRules.push({
        id: ruleId,
        axis: existingHyp.axis,
        rule: mergedText,
        evidenceCount: newCount,
        promotedAt: today,
        userConfirmed: true,
      });
      return {
        updatedProfile: nextProfile,
        updatedState: nextState,
        action: 'promoted',
        entryId: ruleId,
      };
    }

    nextProfile.activeHypotheses[hypIdx] = {
      ...existingHyp,
      hypothesis: mergedText,
      evidenceCount: newCount,
      lastSeen: today,
    };
    return {
      updatedProfile: nextProfile,
      updatedState: nextState,
      action: 'hypothesis_recorded',
      entryId: existingHyp.id,
    };
  }

  const hypId =
    customId && !existingIds.has(customId)
      ? customId
      : allocateUniqueId('hyp', axis, existingIds);

  if (nextProfile.promotionThreshold <= 1) {
    const candidateRuleId = hypId.replace(/^hyp-/, 'rule-');
    const ruleId = existingIds.has(candidateRuleId)
      ? allocateUniqueId('rule', axis, existingIds)
      : candidateRuleId;
    nextProfile.confirmedRules.push({
      id: ruleId,
      axis,
      rule: note,
      evidenceCount: 1,
      promotedAt: today,
      userConfirmed: true,
    });
    return {
      updatedProfile: nextProfile,
      updatedState: nextState,
      action: 'promoted',
      entryId: ruleId,
    };
  }

  nextProfile.activeHypotheses.push({
    id: hypId,
    axis,
    hypothesis: note,
    evidenceCount: 1,
    lastSeen: today,
  });
  return {
    updatedProfile: nextProfile,
    updatedState: nextState,
    action: 'hypothesis_recorded',
    entryId: hypId,
  };
}

export function persistPipelineFeedback(
  result: PipelineFeedbackResult,
  options: { repoRoot?: string; tasteProfilePath?: string; statePath?: string } = {},
): void {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const profilePath = options.tasteProfilePath ?? getDefaultTasteProfilePath(repoRoot);
  const statePath = options.statePath ?? getDefaultPipelineStatePath(repoRoot);
  const profileExisted = fs.existsSync(profilePath);
  const profileBackup = profileExisted ? fs.readFileSync(profilePath, 'utf-8') : null;
  saveEditorialTasteProfile(result.updatedProfile, profilePath);
  try {
    savePipelineRsiState(result.updatedState, statePath);
  } catch (err) {
    if (profileExisted && profileBackup !== null) {
      writeFileAtomicUtf8(profilePath, profileBackup);
    } else if (!profileExisted && fs.existsSync(profilePath)) {
      fs.rmSync(profilePath, { force: true });
    }
    throw err;
  }
}

export function formatRejectedProposalsForPrompt(state: PipelineRsiState): string {
  if (!Array.isArray(state?.rejectedProposals) || state.rejectedProposals.length === 0) return '';
  const safeRejected = state.rejectedProposals.filter((r) => Boolean(r && typeof r === 'object'));
  if (safeRejected.length === 0) return '';
  return [
    '[반려된 파이프라인 개선 방향 (반복 제안 금지)]',
    ...safeRejected
      .slice(-10)
      .map((r) => `- (${r.axis}, ${r.rejectedAt}) ${r.reason}`),
  ].join('\n');
}
