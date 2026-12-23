import crypto from 'node:crypto';
import { sliceUtf16Safe } from '../../packages/pipeline/src/filter/url-safety.js';
import {
  EditorialTasteProfileSchema,
  isWritingTasteAxis,
  type ActiveTasteHypothesis,
  type ConfirmedTasteRule,
  type EditorialTasteProfile,
  type TasteChoiceEntry,
} from '../../packages/pipeline/src/ai/taste-profile.js';
import {
  formatEditCandidatesMarkdown,
  loadEditLogsFromJsonFile,
  loadEditLogsFromLocalSqlite,
  loadEditLogsFromRemoteD1,
  loadEditLogsFromRemoteIngest,
  writeEditCandidatesFiles,
  type RemoteD1ExecFn,
  type RemoteD1ExecResult,
} from './edit-log-loaders.js';
import { EDIT_DIFF_PATTERNS, LENGTH_REASON_HINT_RE } from './edit-patterns.js';
import type {
  EditDiffEntry,
  EditLogMiningResult,
  EditLogRecord,
  ExtractedChoiceCandidate,
  ExtractedHypothesisCandidate,
  FeedbackLoopMetrics,
  PipelineRsiState,
} from './types.js';

export {
  formatEditCandidatesMarkdown,
  loadEditLogsFromJsonFile,
  loadEditLogsFromLocalSqlite,
  loadEditLogsFromRemoteD1,
  loadEditLogsFromRemoteIngest,
  writeEditCandidatesFiles,
  type RemoteD1ExecFn,
  type RemoteD1ExecResult,
};

function shortHash(input: string, len = 8): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, len);
}

function normalizeCmp(text: string): string {
  if (typeof text !== 'string') return '';
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

function isTrivialPunctuationTypoDiff(before: string, after: string): boolean {
  const collapse = (s: string) =>
    (typeof s === 'string' ? s : '').replace(/,{2,}/g, ',').replace(/\s+/g, ' ').trim().toLowerCase();
  return collapse(before) === collapse(after);
}

function mapDiffFieldToAxis(diff: EditDiffEntry): string | null {
  if (diff.field === 'editorNote') return null;
  if (diff.field === 'title') return 'title';
  if (diff.field === 'summary') return 'summary';
  if (diff.field === 'bodyMarkdown') {
    const before = typeof diff.before === 'string' ? diff.before.trim() : '';
    const after = typeof diff.after === 'string' ? diff.after.trim() : '';
    const isSubheading = /^#{2,3}\s+/.test(before) || /^#{2,3}\s+/.test(after);
    return isSubheading ? 'subheadings' : 'body_style';
  }
  return 'body_style';
}

function isUsableText(text: string): boolean {
  if (typeof text !== 'string') return false;
  const clean = text.trim();
  if (!clean) return false;
  if (clean === '(비어 있음)' || clean === '(삭제됨)' || clean === '(새로 추가)') return false;
  return clean.length >= 4;
}

function stripHeadingHashes(text: string): string {
  if (typeof text !== 'string') return '';
  return text.replace(/^#{1,6}\s+/, '').trim();
}

function stripLoneSurrogates(input: string): string {
  if (typeof input !== 'string') return '';
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += input[i]! + input[i + 1]!;
        i += 1;
      }
    } else if (code < 0xdc00 || code > 0xdfff) {
      out += input[i]!;
    }
  }
  return out;
}

function normalizeEditDateYmd(raw?: string): string {
  if (raw) {
    const trimmed = raw.trim();
    const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/);
    if (ymdMatch) {
      const y = Number(ymdMatch[1]);
      const m = Number(ymdMatch[2]);
      const d = Number(ymdMatch[3]);
      const dt = new Date(Date.UTC(y, m - 1, d));
      if (dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d) {
        return trimmed.slice(0, 10);
      }
      return new Date().toISOString().slice(0, 10);
    }
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed)) {
      const dt = new Date(parsed);
      const y = dt.getUTCFullYear();
      if (y >= 1970 && y <= 2100) {
        return dt.toISOString().slice(0, 10);
      }
    }
  }
  return new Date().toISOString().slice(0, 10);
}

function sanitizeEditText(raw: string, maxLen = 220): string {
  const safeRaw = typeof raw === 'string' ? raw : String(raw ?? '');
  const safeMax = Number.isFinite(maxLen) ? Math.max(2, Math.floor(maxLen)) : 220;
  // Strip lone UTF-16 surrogates, collapse fenced code blocks (including ~~~ and trailing unclosed fences) & newlines
  const wellFormed = stripLoneSurrogates(safeRaw);
  const flat = wellFormed
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/(?:^|\r\n?|\n)[ \t]*(?:```|~~~)[\s\S]*$/, ' ')
    .replace(/\r\n?|\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (flat.length <= safeMax) return flat;
  return `${sliceUtf16Safe(flat, safeMax - 1).trimEnd()}…`;
}

function allocateUniqueRuleId(baseId: string, existingRuleIds: ReadonlySet<string>): string {
  if (!existingRuleIds.has(baseId)) return baseId;
  let seq = 2;
  while (existingRuleIds.has(`${baseId}-${seq}`)) {
    seq += 1;
  }
  return `${baseId}-${seq}`;
}

export function extractCandidatesFromEditLogs(
  logs: readonly EditLogRecord[],
  profile: EditorialTasteProfile,
  state: PipelineRsiState,
  options: {
    source?: FeedbackLoopMetrics['editLogSource'];
    includeProcessed?: boolean;
  } = {},
): EditLogMiningResult {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const safeLogs: readonly EditLogRecord[] = Array.isArray(logs)
    ? logs.filter((l): l is EditLogRecord => Boolean(l && typeof l === 'object'))
    : [];
  const source = safeOptions.source ?? 'injected';
  const processedIds: readonly string[] = Array.isArray(state?.processedEditLogIds)
    ? state.processedEditLogIds
    : [];
  const processedSet = safeOptions.includeProcessed ? new Set<string>() : new Set(processedIds);

  const unprocessedLogs = safeLogs.filter((log) => !processedSet.has(log.id));

  const existingChoiceKeys = new Set<string>(
    profile.choiceLog.map((c) => `${c.axis}::${normalizeCmp(c.chosen)}`),
  );
  const existingRuleById = new Map<string, ConfirmedTasteRule>(
    profile.confirmedRules.map((r) => [r.id, r]),
  );

  const choiceCandidates: ExtractedChoiceCandidate[] = [];
  const patternBuckets = new Map<
    string,
    {
      axis: string;
      patternKey: string;
      statement: string;
      matchedConfirmedRuleIds: string[];
      editLogIds: Set<string>;
      samples: Array<{ before: string; after: string }>;
    }
  >();

  for (const log of unprocessedLogs) {
    const date = normalizeEditDateYmd(log.createdAt);
    const editReason = log.editReason ? sanitizeEditText(log.editReason, 160) || undefined : undefined;
    const safeTopic = sanitizeEditText(log.title || log.slug, 120) || log.slug;
    const diffs = Array.isArray(log.diffs) ? log.diffs : [];
    for (let idx = 0; idx < diffs.length; idx += 1) {
      const diff = diffs[idx];
      if (!diff || typeof diff !== 'object') continue;
      const axis = mapDiffFieldToAxis(diff);
      if (!axis) continue;

      const rawBefore = sanitizeEditText(stripHeadingHashes(diff.before), 220);
      const rawAfter = sanitizeEditText(stripHeadingHashes(diff.after), 220);
      if (!isUsableText(rawBefore) || !isUsableText(rawAfter)) continue;
      if (normalizeCmp(rawBefore) === normalizeCmp(rawAfter)) continue;
      if (isTrivialPunctuationTypoDiff(rawBefore, rawAfter)) continue;

      const allowLengthHeuristic = !editReason || LENGTH_REASON_HINT_RE.test(editReason);
      const matchedPattern =
        EDIT_DIFF_PATTERNS.find((p) => p.kind === 'lexical' && p.test(rawBefore, rawAfter, axis)) ??
        (allowLengthHeuristic
          ? EDIT_DIFF_PATTERNS.find(
              (p) => p.kind === 'length_heuristic' && p.test(rawBefore, rawAfter, axis),
            )
          : undefined);
      const patternKey = matchedPattern
        ? matchedPattern.patternKey
        : editReason
          ? `operator_reason_${shortHash(`${axis}:${normalizeCmp(editReason)}`, 6)}`
          : `direct_edit_${axis}`;

      const inferredReason = matchedPattern
        ? editReason
          ? `${matchedPattern.inferredReason} (수정 메모: ${editReason})`
          : matchedPattern.inferredReason
        : editReason
          ? `운영자 직접 수정 반영: ${editReason}`
          : `${sanitizeEditText(diff.label, 40)} 문구를 더 자연스럽고 간결한 표현으로 직접 다듬음.`;

      const statement = matchedPattern
        ? matchedPattern.statement
        : editReason
          ? `${sanitizeEditText(diff.label, 40)} 작성 시 운영자 수정 기준(${editReason})을 우선 반영한다.`
          : '';

      const dedupeKey = `${axis}::${normalizeCmp(rawAfter)}`;
      if (!existingChoiceKeys.has(dedupeKey)) {
        existingChoiceKeys.add(dedupeKey);
        const choiceId = `ch-edit-${date.replace(/-/g, '')}-${shortHash(`${log.id}:${idx}:${rawAfter}`, 6)}`;
        choiceCandidates.push({
          id: choiceId,
          sourceEditLogId: log.id,
          date,
          topic: safeTopic,
          axis,
          patternKey,
          chosen: rawAfter,
          rejected: [rawBefore],
          editedFrom: rawBefore,
          ...(editReason ? { userFeedback: editReason } : {}),
          inferredReason,
        });
      }

      // Only concrete matched anti-patterns or explicit operator editReason edits generate rule/hypothesis candidates;
      // unmatched edits without editReason still enter choiceCandidates without fabricating generic boilerplate rules.
      if (!matchedPattern && !editReason) {
        continue;
      }

      const bucketKey = `${axis}::${patternKey}`;
      const existingBucket = patternBuckets.get(bucketKey);
      if (existingBucket) {
        existingBucket.editLogIds.add(log.id);
        if (existingBucket.samples.length < 3) {
          existingBucket.samples.push({ before: rawBefore, after: rawAfter });
        }
      } else {
        patternBuckets.set(bucketKey, {
          axis,
          patternKey,
          statement,
          matchedConfirmedRuleIds: matchedPattern ? [...matchedPattern.matchedConfirmedRuleIds] : [],
          editLogIds: new Set([log.id]),
          samples: [{ before: rawBefore, after: rawAfter }],
        });
      }
    }
  }

  const hypothesisCandidates: ExtractedHypothesisCandidate[] = [];
  const threshold = profile.promotionThreshold;

  for (const bucket of patternBuckets.values()) {
    const newEvidenceCount = bucket.editLogIds.size;
    const expectedHypId = `hyp-edit-${bucket.axis.replace(/[^a-z0-9]+/gi, '-')}-${bucket.patternKey.replace(/[^a-z0-9]+/gi, '-')}`;
    const expectedRuleId = expectedHypId.replace(/^hyp-/, 'rule-');
    const matchedRule =
      bucket.matchedConfirmedRuleIds
        .map((id) => existingRuleById.get(id))
        .find((r): r is ConfirmedTasteRule => Boolean(r)) ??
      existingRuleById.get(expectedRuleId) ??
      profile.confirmedRules.find(
        (r) => r.axis === bucket.axis && normalizeCmp(r.rule) === normalizeCmp(bucket.statement),
      );

    if (matchedRule) {
      hypothesisCandidates.push({
        id: matchedRule.id,
        axis: bucket.axis,
        patternKey: bucket.patternKey,
        action: 'reinforce_rule',
        matchedRuleId: matchedRule.id,
        statement: matchedRule.rule,
        newEvidenceCount,
        projectedEvidenceCount: matchedRule.evidenceCount + newEvidenceCount,
        readyForPromotion: false,
        sampleEditLogIds: [...bucket.editLogIds],
        sampleBeforeAfter: bucket.samples,
      });
      continue;
    }

    const matchedHyp = profile.activeHypotheses.find(
      (h) =>
        h.id === expectedHypId ||
        (h.axis === bucket.axis && normalizeCmp(h.hypothesis) === normalizeCmp(bucket.statement)),
    );

    if (matchedHyp) {
      const projected = matchedHyp.evidenceCount + newEvidenceCount;
      hypothesisCandidates.push({
        id: matchedHyp.id,
        axis: bucket.axis,
        patternKey: bucket.patternKey,
        action: 'increment_hypothesis',
        matchedHypothesisId: matchedHyp.id,
        statement: matchedHyp.hypothesis,
        newEvidenceCount,
        projectedEvidenceCount: projected,
        readyForPromotion: projected >= threshold,
        sampleEditLogIds: [...bucket.editLogIds],
        sampleBeforeAfter: bucket.samples,
      });
      continue;
    }

    const ready = newEvidenceCount >= threshold;
    hypothesisCandidates.push({
      id: expectedHypId,
      axis: bucket.axis,
      patternKey: bucket.patternKey,
      action: ready ? 'promote_new_rule' : 'new_hypothesis',
      statement: bucket.statement,
      newEvidenceCount,
      projectedEvidenceCount: newEvidenceCount,
      readyForPromotion: ready,
      sampleEditLogIds: [...bucket.editLogIds],
      sampleBeforeAfter: bucket.samples,
    });
  }

  hypothesisCandidates.sort(
    (a, b) =>
      Number(b.readyForPromotion) - Number(a.readyForPromotion) ||
      b.newEvidenceCount - a.newEvidenceCount ||
      a.id.localeCompare(b.id),
  );

  const promotableExistingHypotheses = profile.activeHypotheses
    .filter((h) => h.evidenceCount >= threshold)
    .map((h) => ({
      id: h.id,
      axis: h.axis,
      hypothesis: h.hypothesis,
      evidenceCount: h.evidenceCount,
      lastSeen: h.lastSeen,
    }));

  return {
    source,
    totalLogsScanned: safeLogs.length,
    unprocessedLogsCount: unprocessedLogs.length,
    unprocessedLogIds: unprocessedLogs.map((l) => l.id),
    choiceCandidates,
    hypothesisCandidates,
    promotableExistingHypotheses,
  };
}

export interface ApplyEditCandidatesResult {
  updatedProfile: EditorialTasteProfile;
  updatedState: PipelineRsiState;
  addedChoices: number;
  reinforcedRules: string[];
  addedHypotheses: string[];
  incrementedHypotheses: string[];
  promotedRules: string[];
  markedProcessedLogIds: string[];
}

export function applyEditCandidatesToTasteProfile(
  profile: EditorialTasteProfile,
  state: PipelineRsiState,
  mining: EditLogMiningResult,
  options: { promoteReady?: boolean; today?: string } = {},
): ApplyEditCandidatesResult {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const today =
    (typeof safeOptions.today === 'string' && safeOptions.today.trim()) ||
    new Date().toISOString().slice(0, 10);
  const promoteReady = safeOptions.promoteReady ?? false;

  const nextProfile: EditorialTasteProfile = structuredClone(profile);
  const nextState: PipelineRsiState = structuredClone(state);
  nextProfile.updatedAt = today;
  nextState.updatedAt = today;

  const existingChoiceIds = new Set(nextProfile.choiceLog.map((c) => c.id));
  const existingChoiceKeys = new Set(
    nextProfile.choiceLog.map((c) => `${c.axis}::${normalizeCmp(c.chosen)}`),
  );

  let addedChoices = 0;
  for (const cand of mining.choiceCandidates) {
    const key = `${cand.axis}::${normalizeCmp(cand.chosen)}`;
    if (existingChoiceIds.has(cand.id) || existingChoiceKeys.has(key)) continue;
    const entry: TasteChoiceEntry = {
      id: cand.id,
      date: cand.date,
      topic: cand.topic,
      axis: cand.axis,
      chosen: cand.chosen,
      rejected: cand.rejected,
      editedFrom: cand.editedFrom,
      ...(cand.userFeedback ? { userFeedback: cand.userFeedback } : {}),
      inferredReason: cand.inferredReason,
    };
    nextProfile.choiceLog.push(entry);
    existingChoiceIds.add(cand.id);
    existingChoiceKeys.add(key);
    addedChoices += 1;
  }

  const reinforcedRules: string[] = [];
  const addedHypotheses: string[] = [];
  const incrementedHypotheses: string[] = [];
  const promotedRules: string[] = [];
  const existingRuleIds = new Set(nextProfile.confirmedRules.map((r) => r.id));

  for (const hc of mining.hypothesisCandidates) {
    if (hc.action === 'reinforce_rule' && hc.matchedRuleId) {
      const ruleIdx = nextProfile.confirmedRules.findIndex((r) => r.id === hc.matchedRuleId);
      if (ruleIdx >= 0) {
        const current = nextProfile.confirmedRules[ruleIdx]!;
        nextProfile.confirmedRules[ruleIdx] = {
          ...current,
          evidenceCount: current.evidenceCount + hc.newEvidenceCount,
        };
        reinforcedRules.push(current.id);
      }
      continue;
    }

    if (hc.action === 'increment_hypothesis' && hc.matchedHypothesisId) {
      const hypIdx = nextProfile.activeHypotheses.findIndex((h) => h.id === hc.matchedHypothesisId);
      if (hypIdx >= 0) {
        const current = nextProfile.activeHypotheses[hypIdx]!;
        const nextCount = current.evidenceCount + hc.newEvidenceCount;
        if (promoteReady && nextCount >= nextProfile.promotionThreshold) {
          const ruleId = current.id.replace(/^hyp-/, 'rule-');
          const safeRuleId = allocateUniqueRuleId(ruleId, existingRuleIds);
          nextProfile.activeHypotheses.splice(hypIdx, 1);
          nextProfile.confirmedRules.push({
            id: safeRuleId,
            axis: current.axis,
            rule: current.hypothesis,
            evidenceCount: nextCount,
            promotedAt: today,
          });
          existingRuleIds.add(safeRuleId);
          promotedRules.push(safeRuleId);
        } else {
          nextProfile.activeHypotheses[hypIdx] = {
            ...current,
            evidenceCount: nextCount,
            lastSeen: today,
          };
          incrementedHypotheses.push(current.id);
        }
      }
      continue;
    }

    if (promoteReady && hc.readyForPromotion) {
      const ruleId = hc.id.replace(/^hyp-/, 'rule-');
      const safeRuleId = allocateUniqueRuleId(ruleId, existingRuleIds);
      nextProfile.confirmedRules.push({
        id: safeRuleId,
        axis: hc.axis,
        rule: hc.statement,
        evidenceCount: hc.newEvidenceCount,
        promotedAt: today,
      });
      existingRuleIds.add(safeRuleId);
      promotedRules.push(safeRuleId);
    } else {
      const existingHyp = nextProfile.activeHypotheses.find((h) => h.id === hc.id);
      if (!existingHyp) {
        const hyp: ActiveTasteHypothesis = {
          id: hc.id,
          axis: hc.axis,
          hypothesis: hc.statement,
          evidenceCount: hc.newEvidenceCount,
          lastSeen: today,
          nextTestIdea: `다음 수정 로그에서 ${hc.axis} 축 패턴(${hc.patternKey}) 재관찰 시 확정 규칙으로 승격`,
        };
        nextProfile.activeHypotheses.push(hyp);
        addedHypotheses.push(hyp.id);
      }
    }
  }

  const processedSet = new Set(nextState.processedEditLogIds);
  const markedProcessedLogIds: string[] = [];
  for (const logId of mining.unprocessedLogIds) {
    if (!processedSet.has(logId)) {
      processedSet.add(logId);
      nextState.processedEditLogIds.push(logId);
      markedProcessedLogIds.push(logId);
    }
  }
  nextState.processedEditLogIds = nextState.processedEditLogIds.slice(-2000);

  return {
    updatedProfile: EditorialTasteProfileSchema.parse(nextProfile),
    updatedState: nextState,
    addedChoices,
    reinforcedRules,
    addedHypotheses,
    incrementedHypotheses,
    promotedRules,
    markedProcessedLogIds,
  };
}

export interface PromoteHypothesisResult {
  updatedProfile: EditorialTasteProfile;
  promoted: ConfirmedTasteRule[];
}

export function promoteTasteHypotheses(
  profile: EditorialTasteProfile,
  options: { id?: string; allReady?: boolean; userConfirmed?: boolean; today?: string } = {},
): PromoteHypothesisResult {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const today =
    (typeof safeOptions.today === 'string' && safeOptions.today.trim()) ||
    new Date().toISOString().slice(0, 10);
  const next = structuredClone(profile);
  const existingRuleIds = new Set(next.confirmedRules.map((r) => r.id));
  const promoted: ConfirmedTasteRule[] = [];

  const targetIds = new Set<string>();
  if (typeof safeOptions.id === 'string' && safeOptions.id.trim()) {
    targetIds.add(safeOptions.id.trim());
  } else if (safeOptions.allReady) {
    for (const h of next.activeHypotheses) {
      if (h.evidenceCount >= next.promotionThreshold) {
        targetIds.add(h.id);
      }
    }
  }

  const remaining: ActiveTasteHypothesis[] = [];
  for (const hyp of next.activeHypotheses) {
    if (!targetIds.has(hyp.id)) {
      remaining.push(hyp);
      continue;
    }
    const baseRuleId = hyp.id.replace(/^hyp-/, 'rule-');
    const ruleId = allocateUniqueRuleId(baseRuleId, existingRuleIds);
    const rule: ConfirmedTasteRule = {
      id: ruleId,
      axis: hyp.axis,
      rule: hyp.hypothesis,
      evidenceCount: hyp.evidenceCount,
      promotedAt: today,
      ...(safeOptions.userConfirmed ? { userConfirmed: true } : {}),
    };
    next.confirmedRules.push(rule);
    existingRuleIds.add(ruleId);
    promoted.push(rule);
  }

  if (promoted.length > 0) {
    next.activeHypotheses = remaining;
    next.updatedAt = today;
  }

  return {
    updatedProfile: EditorialTasteProfileSchema.parse(next),
    promoted,
  };
}

export interface CompressTasteProfileResult {
  updatedProfile: EditorialTasteProfile;
  removedChoices: number;
  dedupedHypotheses: number;
}

/**
 * Compresses choiceLog per AGENTS.md periodic compression protocol:
 * keeps writing-axis choices first, prunes oldest non-writing / duplicate choices down to maxChoices,
 * and deduplicates identical activeHypotheses.
 */
export function compressTasteProfile(
  profile: EditorialTasteProfile,
  options: { maxChoices?: number; today?: string } = {},
): CompressTasteProfileResult {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const rawMax = safeOptions.maxChoices ?? 14;
  const maxChoices = Number.isFinite(rawMax) ? Math.max(4, Math.floor(rawMax)) : 14;
  const today =
    (typeof safeOptions.today === 'string' && safeOptions.today.trim()) ||
    new Date().toISOString().slice(0, 10);
  const next = structuredClone(profile);

  // Deduplicate choiceLog keeping newest occurrence
  const seenKeys = new Set<string>();
  const dedupedReversed: TasteChoiceEntry[] = [];
  for (let i = next.choiceLog.length - 1; i >= 0; i -= 1) {
    const entry = next.choiceLog[i]!;
    const key = `${entry.axis}::${normalizeCmp(entry.chosen)}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    dedupedReversed.push(entry);
  }
  const deduped = dedupedReversed.reverse();

  let kept = deduped;
  if (deduped.length > maxChoices) {
    // Prioritize writing-axis entries (>=85% share) while preserving newest non-writing UI taste anchors
    const writing = deduped.filter((c) => isWritingTasteAxis(c.axis));
    const nonWriting = deduped.filter((c) => !isWritingTasteAxis(c.axis));
    const reservedNonWriting =
      nonWriting.length > 0 ? Math.min(nonWriting.length, Math.max(1, Math.floor(maxChoices * 0.15))) : 0;
    const writingCap = Math.max(1, maxChoices - reservedNonWriting);
    const keptWriting = writing.slice(-writingCap);
    const remainingSlots = Math.max(0, maxChoices - keptWriting.length);
    const keptNonWriting = remainingSlots > 0 ? nonWriting.slice(-remainingSlots) : [];
    const keptSet = new Set<TasteChoiceEntry>([...keptWriting, ...keptNonWriting]);
    kept = deduped.filter((c) => keptSet.has(c));
  }

  const removedChoices = next.choiceLog.length - kept.length;
  next.choiceLog = kept;

  // Deduplicate activeHypotheses by (axis, normalized text)
  const seenHyp = new Map<string, ActiveTasteHypothesis>();
  for (const h of next.activeHypotheses) {
    const key = `${h.axis}::${normalizeCmp(h.hypothesis)}`;
    const prev = seenHyp.get(key);
    if (!prev) {
      seenHyp.set(key, h);
    } else {
      seenHyp.set(key, {
        ...prev,
        evidenceCount: prev.evidenceCount + h.evidenceCount,
        lastSeen: prev.lastSeen >= h.lastSeen ? prev.lastSeen : h.lastSeen,
      });
    }
  }
  const nextHyps = [...seenHyp.values()];
  const dedupedHypotheses = next.activeHypotheses.length - nextHyps.length;
  next.activeHypotheses = nextHyps;

  if (removedChoices > 0 || dedupedHypotheses > 0) {
    next.updatedAt = today;
  }

  return {
    updatedProfile: EditorialTasteProfileSchema.parse(next),
    removedChoices,
    dedupedHypotheses,
  };
}
