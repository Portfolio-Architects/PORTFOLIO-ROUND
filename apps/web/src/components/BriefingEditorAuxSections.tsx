import {
  CHECKPOINT_STATUS_LABELS,
  THESIS_STATUS_LABELS,
  type CheckpointItem,
  type CheckpointStatus,
  type FollowupLogItem,
  type ThesisStatus,
} from '@second-order/shared/client';

export interface EditLogDiffItem {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface EditLogEntry {
  id: string;
  createdAt: string;
  learnStyle: boolean;
  editReason: string;
  diffs: EditLogDiffItem[];
}

const CHECKPOINT_STATUS_OPTIONS: Array<{ value: CheckpointStatus; label: string }> = [
  { value: 'ok', label: CHECKPOINT_STATUS_LABELS.ok },
  { value: 'watch', label: CHECKPOINT_STATUS_LABELS.watch },
  { value: 'broken', label: CHECKPOINT_STATUS_LABELS.broken },
];

const THESIS_OPTIONS: Array<{ value: ThesisStatus; label: string }> = [
  { value: 'watching', label: THESIS_STATUS_LABELS.watching },
  { value: 'playing_out', label: THESIS_STATUS_LABELS.playing_out },
  { value: 'revised', label: THESIS_STATUS_LABELS.revised },
  { value: 'wrong', label: THESIS_STATUS_LABELS.wrong },
  { value: 'none', label: '표시 안 함' },
];

function formatKstShortDateTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso.slice(0, 16);
  const kst = new Date(ms + 9 * 60 * 60 * 1000);
  const month = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(kst.getUTCDate()).padStart(2, '0');
  const hour = String(kst.getUTCHours()).padStart(2, '0');
  const min = String(kst.getUTCMinutes()).padStart(2, '0');
  return `${month}.${day} ${hour}:${min}`;
}

export interface BriefingEditorAuxSectionsProps {
  sourceName: string;
  sourceUrl: string;
  sourceFactSummary: string;
  baseScenario: string;
  counterScenario: string;
  biasNote: string;
  editorNote: string;
  thesisStatus: ThesisStatus;
  confidenceInput: string;
  checkpoints: CheckpointItem[];
  followupLogs: FollowupLogItem[];
  parentBriefingSlug: string;
  editLogs: EditLogEntry[];
  editLogsLoading: boolean;
  onChangeSourceName: (val: string) => void;
  onChangeSourceUrl: (val: string) => void;
  onChangeSourceFactSummary: (val: string) => void;
  onChangeBaseScenario: (val: string) => void;
  onChangeCounterScenario: (val: string) => void;
  onChangeBiasNote: (val: string) => void;
  onChangeEditorNote: (val: string) => void;
  onChangeThesisStatus: (val: ThesisStatus) => void;
  onChangeConfidenceInput: (val: string) => void;
  onChangeParentBriefingSlug: (val: string) => void;
  onAddCheckpointRow: () => void;
  onUpdateCheckpointRow: (idx: number, field: keyof CheckpointItem, value: string) => void;
  onRemoveCheckpointRow: (idx: number) => void;
  onAddFollowupRow: () => void;
  onUpdateFollowupRow: (idx: number, field: keyof FollowupLogItem, value: string) => void;
  onRemoveFollowupRow: (idx: number) => void;
}

export function BriefingEditorAuxSections({
  sourceName,
  sourceUrl,
  sourceFactSummary,
  baseScenario,
  counterScenario,
  biasNote,
  editorNote,
  thesisStatus,
  confidenceInput,
  checkpoints,
  followupLogs,
  parentBriefingSlug,
  editLogs,
  editLogsLoading,
  onChangeSourceName,
  onChangeSourceUrl,
  onChangeSourceFactSummary,
  onChangeBaseScenario,
  onChangeCounterScenario,
  onChangeBiasNote,
  onChangeEditorNote,
  onChangeThesisStatus,
  onChangeConfidenceInput,
  onChangeParentBriefingSlug,
  onAddCheckpointRow,
  onUpdateCheckpointRow,
  onRemoveCheckpointRow,
  onAddFollowupRow,
  onUpdateFollowupRow,
  onRemoveFollowupRow,
}: BriefingEditorAuxSectionsProps) {
  return (
    <>
      {/* Collapsible Auxiliary Sections */}
      <details className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] p-3.5">
        <summary className="cursor-pointer text-xs font-bold text-[var(--ink-primary)]">
          출처 · 시나리오 · 주의할 점 · 에디터 메모 · 후속 업데이트
        </summary>
        <div className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                출처 이름
              </label>
              <input
                type="text"
                value={sourceName}
                onChange={(e) => onChangeSourceName(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                출처 URL
              </label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => onChangeSourceUrl(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              출처 1줄 요약
            </label>
            <textarea
              rows={2}
              value={sourceFactSummary}
              onChange={(e) => onChangeSourceFactSummary(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                기본 시나리오
              </label>
              <textarea
                rows={3}
                value={baseScenario}
                onChange={(e) => onChangeBaseScenario(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                반대 시나리오
              </label>
              <textarea
                rows={3}
                value={counterScenario}
                onChange={(e) => onChangeCounterScenario(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                주의할 점
              </label>
              <textarea
                rows={2}
                value={biasNote}
                onChange={(e) => onChangeBiasNote(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                에디터 메모 (비우면 숨김)
              </label>
              <textarea
                rows={2}
                value={editorNote}
                onChange={(e) => onChangeEditorNote(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                가설 상태
              </label>
              <select
                value={thesisStatus}
                onChange={(e) => onChangeThesisStatus(e.target.value as ThesisStatus)}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
              >
                {THESIS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                기본 시나리오 비중 (%, 비우면 분기 도식 표시)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={confidenceInput}
                onChange={(e) => onChangeConfidenceInput(e.target.value)}
                placeholder="예: 65"
                className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">체크포인트</span>
              <button
                type="button"
                onClick={onAddCheckpointRow}
                className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-ink)]"
              >
                + 항목 추가
              </button>
            </div>
            <div className="space-y-2">
              {checkpoints.map((cp, idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-2.5 sm:flex-row sm:items-center"
                >
                  <select
                    value={cp.status}
                    onChange={(e) => onUpdateCheckpointRow(idx, 'status', e.target.value)}
                    className="w-24 shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    {CHECKPOINT_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={cp.label}
                    onChange={(e) => onUpdateCheckpointRow(idx, 'label', e.target.value)}
                    placeholder="체크포인트 항목"
                    className="min-w-0 flex-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs text-[var(--ink-primary)]"
                  />
                  <input
                    type="text"
                    value={cp.note ?? ''}
                    onChange={(e) => onUpdateCheckpointRow(idx, 'note', e.target.value)}
                    placeholder="보조 설명 (선택)"
                    className="min-w-0 flex-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs text-[var(--ink-secondary)]"
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveCheckpointRow(idx)}
                    className="shrink-0 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--semantic-pressure)]"
                  >
                    삭제
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-parent-briefing-slug"
              className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]"
            >
              이전 글 슬러그 (이어지는 글로 연결할 때만 입력)
            </label>
            <input
              id="edit-parent-briefing-slug"
              type="text"
              value={parentBriefingSlug}
              onChange={(e) => onChangeParentBriefingSlug(e.target.value)}
              placeholder="예: big-tech-ai-capex-fcf-negative-chip-demand"
              className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                사후 검증 · 후속 업데이트 기록
              </span>
              <button
                type="button"
                onClick={onAddFollowupRow}
                className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-ink)]"
              >
                + 기록 추가
              </button>
            </div>
            <div className="space-y-2">
              {followupLogs.map((log, idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-2.5 sm:flex-row sm:items-center"
                >
                  <input
                    type="text"
                    value={log.date}
                    onChange={(e) => onUpdateFollowupRow(idx, 'date', e.target.value)}
                    placeholder="YYYY-MM-DD"
                    className="font-mono-num w-28 shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs text-[var(--ink-primary)]"
                  />
                  <input
                    type="text"
                    value={log.tag}
                    onChange={(e) => onUpdateFollowupRow(idx, 'tag', e.target.value)}
                    placeholder="태그"
                    className="w-28 shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs text-[var(--ink-primary)]"
                  />
                  <input
                    type="text"
                    value={log.note}
                    onChange={(e) => onUpdateFollowupRow(idx, 'note', e.target.value)}
                    placeholder="후속 확인 내용"
                    className="min-w-0 flex-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs text-[var(--ink-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveFollowupRow(idx)}
                    className="shrink-0 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--semantic-pressure)]"
                  >
                    삭제
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </details>

      {/* Collapsible Recent Style-Learning Edit Logs */}
      <details
        data-testid="inline-edit-logs"
        className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] p-3.5"
      >
        <summary className="cursor-pointer text-xs font-bold text-[var(--ink-primary)]">
          {(() => {
            const learnCount = editLogs.filter((entry) => entry.learnStyle).length;
            if (editLogsLoading && editLogs.length === 0) {
              return '학습 기록 불러오는 중...';
            }
            if (editLogs.length > learnCount) {
              return `학습 기록 ${learnCount}건 · 전체 수정 ${editLogs.length}건`;
            }
            return `학습 기록 ${learnCount}건`;
          })()}
        </summary>
        <div className="mt-3 border-t border-[var(--border-hairline)] pt-3">
          {editLogs.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">
              아직 기록된 수정 내역이 없습니다. 글을 수정해 저장하면 바뀐 문장이 여기에 기록됩니다.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {editLogs.map((entry) => (
                <li key={entry.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                    <span className="font-mono-num font-semibold text-[var(--ink-muted)]">
                      {formatKstShortDateTime(entry.createdAt)}
                    </span>
                    {entry.editReason && (
                      <span className="font-medium text-[var(--ink-secondary)]">
                        {entry.editReason}
                      </span>
                    )}
                    {!entry.learnStyle && (
                      <span className="text-[var(--ink-muted)]">학습 제외</span>
                    )}
                  </div>
                  <ul className="mt-1.5 space-y-1.5 text-xs leading-[1.55]">
                    {entry.diffs.map((diff, dIdx) => (
                      <li key={dIdx} className="break-keep">
                        <span className="mr-1.5 font-semibold text-[var(--ink-secondary)]">
                          {diff.label}
                        </span>
                        <span className="text-[var(--ink-muted)] line-through">
                          {diff.before}
                        </span>
                        <span className="mx-1 text-[var(--ink-muted)]">→</span>
                        <span className="text-[var(--ink-primary)]">{diff.after}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </>
  );
}
