import {
  CHECKPOINT_STATUS_LABELS,
  EDITORIAL_TRACK_LABELS,
  THESIS_STATUS_LABELS,
  type CheckpointItem,
  type EditorialTrack,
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

const AUX_FIELD_CLASS =
  'w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none';
const AUX_TEXTAREA_CLASS = `${AUX_FIELD_CLASS} leading-[1.6]`;
const AUX_LABEL_CLASS = 'mb-1 block text-xs font-semibold text-[var(--ink-secondary)]';
const ROW_BOX_CLASS =
  'flex flex-col gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-2.5 sm:flex-row sm:items-center';
const ROW_INPUT_CLASS =
  'rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-xs text-[var(--ink-primary)]';
const ROW_ADD_BTN_CLASS =
  'rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-ink)]';
const ROW_DEL_BTN_CLASS =
  'shrink-0 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--semantic-pressure)]';

const CHECKPOINT_STATUS_OPTIONS = (['ok', 'watch', 'broken'] as const).map((value) => ({
  value,
  label: CHECKPOINT_STATUS_LABELS[value],
}));
const EDITORIAL_TRACK_OPTIONS = (['perspective', 'industry', 'tools_faq'] as const).map((value) => ({
  value,
  label: EDITORIAL_TRACK_LABELS[value],
}));
const THESIS_OPTIONS: Array<{ value: ThesisStatus; label: string }> = [
  ...(['watching', 'playing_out', 'revised', 'wrong'] as const).map((value) => ({
    value,
    label: THESIS_STATUS_LABELS[value],
  })),
  { value: 'none', label: '표시 안 함' },
];

function formatKstShortDateTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso.slice(0, 16);
  return new Date(ms + 324e5).toISOString().slice(5, 16).replace('-', '.').replace('T', ' ');
}

function todayKstIsoDate(): string {
  return new Date(Date.now() + 324e5).toISOString().slice(0, 10);
}

export interface BriefingDraftForm {
  title: string;
  summary: string;
  bodyMarkdown: string;
  editorialTrack: EditorialTrack;
  coverImageUrl: string;
  sourceName: string;
  sourceUrl: string;
  sourceFactSummary: string;
  surfaceNews: string;
  hiddenMechanism: string;
  secondOrderImpact: string;
  baseScenario: string;
  counterScenario: string;
  confidenceInput: string;
  biasNote: string;
  editorNote: string;
  thesisStatus: ThesisStatus;
  checkpoints: CheckpointItem[];
  followupLogs: FollowupLogItem[];
  parentBriefingSlug: string;
}

export interface BriefingEditorAuxSectionsProps {
  draft: BriefingDraftForm;
  onPatchDraft: (patch: Partial<BriefingDraftForm>) => void;
  editLogs: EditLogEntry[];
  editLogsLoading: boolean;
}

export function BriefingEditorAuxSections({
  draft,
  onPatchDraft,
  editLogs,
  editLogsLoading,
}: BriefingEditorAuxSectionsProps) {
  const updateList = <K extends 'checkpoints' | 'followupLogs'>(
    key: K,
    idx: number,
    field: string,
    value: string,
  ) =>
    onPatchDraft({
      [key]: draft[key].map((row, i) => (i === idx ? { ...row, [field]: value } : row)),
    } as Partial<BriefingDraftForm>);

  return (
    <>
      {/* Collapsible Auxiliary Sections */}
      <details className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] p-3.5">
        <summary className="cursor-pointer text-xs font-bold text-[var(--ink-primary)]">
          트랙 · 출처 · 시나리오 · 메모 · 후속 업데이트
        </summary>
        <div className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={AUX_LABEL_CLASS}>발행 트랙</label>
              <select
                value={draft.editorialTrack}
                onChange={(e) => onPatchDraft({ editorialTrack: e.target.value as EditorialTrack })}
                className={AUX_FIELD_CLASS}
              >
                {EDITORIAL_TRACK_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={AUX_LABEL_CLASS}>대표 삽화 경로 (선택)</label>
              <input
                type="text"
                value={draft.coverImageUrl}
                onChange={(e) => onPatchDraft({ coverImageUrl: e.target.value })}
                placeholder="/illustrations/example.webp"
                className={AUX_FIELD_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                { label: '출처 이름', type: 'text', key: 'sourceName' },
                { label: '출처 URL', type: 'url', key: 'sourceUrl' },
              ] as const
            ).map((f) => (
              <div key={f.key}>
                <label className={AUX_LABEL_CLASS}>{f.label}</label>
                <input
                  type={f.type}
                  value={draft[f.key]}
                  onChange={(e) => onPatchDraft({ [f.key]: e.target.value })}
                  className={AUX_FIELD_CLASS}
                />
              </div>
            ))}
          </div>

          <div>
            <label className={AUX_LABEL_CLASS}>출처 1줄 요약</label>
            <textarea
              rows={2}
              value={draft.sourceFactSummary}
              onChange={(e) => onPatchDraft({ sourceFactSummary: e.target.value })}
              className={AUX_TEXTAREA_CLASS}
            />
          </div>

          {(
            [
              [
                { label: '기본 시나리오', rows: 3, key: 'baseScenario' },
                { label: '반대 시나리오', rows: 3, key: 'counterScenario' },
              ],
              [
                { label: '주의할 점', rows: 2, key: 'biasNote' },
                { label: '에디터 메모', rows: 2, key: 'editorNote' },
              ],
            ] as const
          ).map((pair, idx) => (
            <div key={idx} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {pair.map((f) => (
                <div key={f.key}>
                  <label className={AUX_LABEL_CLASS}>{f.label}</label>
                  <textarea
                    rows={f.rows}
                    value={draft[f.key]}
                    onChange={(e) => onPatchDraft({ [f.key]: e.target.value })}
                    className={AUX_TEXTAREA_CLASS}
                  />
                </div>
              ))}
            </div>
          ))}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={AUX_LABEL_CLASS}>가설 상태</label>
              <select
                value={draft.thesisStatus}
                onChange={(e) => onPatchDraft({ thesisStatus: e.target.value as ThesisStatus })}
                className={`${AUX_FIELD_CLASS} font-semibold`}
              >
                {THESIS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={AUX_LABEL_CLASS}>기본 시나리오 비중 (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={draft.confidenceInput}
                onChange={(e) => onPatchDraft({ confidenceInput: e.target.value })}
                placeholder="65"
                className={`font-mono-num ${AUX_FIELD_CLASS}`}
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">체크포인트</span>
              <button
                type="button"
                onClick={() =>
                  onPatchDraft({
                    checkpoints: [...draft.checkpoints, { label: '', status: 'watch', note: '' }],
                  })
                }
                className={ROW_ADD_BTN_CLASS}
              >
                + 항목 추가
              </button>
            </div>
            <div className="space-y-2">
              {draft.checkpoints.map((cp, idx) => (
                <div key={idx} className={ROW_BOX_CLASS}>
                  <select
                    value={cp.status}
                    onChange={(e) => updateList('checkpoints', idx, 'status', e.target.value)}
                    className={`w-24 shrink-0 font-semibold ${ROW_INPUT_CLASS}`}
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
                    onChange={(e) => updateList('checkpoints', idx, 'label', e.target.value)}
                    placeholder="체크포인트 항목"
                    className={`min-w-0 flex-1 ${ROW_INPUT_CLASS}`}
                  />
                  <input
                    type="text"
                    value={cp.note ?? ''}
                    onChange={(e) => updateList('checkpoints', idx, 'note', e.target.value)}
                    placeholder="보조 설명 (선택)"
                    className={`min-w-0 flex-1 text-[var(--ink-secondary)] ${ROW_INPUT_CLASS}`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onPatchDraft({
                        checkpoints: draft.checkpoints.filter((_, i) => i !== idx),
                      })
                    }
                    className={ROW_DEL_BTN_CLASS}
                  >
                    삭제
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="edit-parent-briefing-slug" className={AUX_LABEL_CLASS}>
              이전 글 슬러그 (선택)
            </label>
            <input
              id="edit-parent-briefing-slug"
              type="text"
              value={draft.parentBriefingSlug}
              onChange={(e) => onPatchDraft({ parentBriefingSlug: e.target.value })}
              placeholder="슬러그 입력"
              className={`font-mono-num ${AUX_FIELD_CLASS}`}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                사후 검증 · 후속 업데이트 기록
              </span>
              <button
                type="button"
                onClick={() =>
                  onPatchDraft({
                    followupLogs: [
                      ...draft.followupLogs,
                      { date: todayKstIsoDate(), tag: '후속 확인', note: '' },
                    ],
                  })
                }
                className={ROW_ADD_BTN_CLASS}
              >
                + 기록 추가
              </button>
            </div>
            <div className="space-y-2">
              {draft.followupLogs.map((log, idx) => (
                <div key={idx} className={ROW_BOX_CLASS}>
                  <input
                    type="text"
                    value={log.date}
                    onChange={(e) => updateList('followupLogs', idx, 'date', e.target.value)}
                    placeholder="YYYY-MM-DD"
                    className={`font-mono-num w-28 shrink-0 ${ROW_INPUT_CLASS}`}
                  />
                  <input
                    type="text"
                    value={log.tag}
                    onChange={(e) => updateList('followupLogs', idx, 'tag', e.target.value)}
                    placeholder="태그"
                    className={`w-28 shrink-0 ${ROW_INPUT_CLASS}`}
                  />
                  <input
                    type="text"
                    value={log.note}
                    onChange={(e) => updateList('followupLogs', idx, 'note', e.target.value)}
                    placeholder="후속 확인 내용"
                    className={`min-w-0 flex-1 ${ROW_INPUT_CLASS}`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onPatchDraft({
                        followupLogs: draft.followupLogs.filter((_, i) => i !== idx),
                      })
                    }
                    className={ROW_DEL_BTN_CLASS}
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
            <p className="text-xs text-[var(--ink-muted)]">기록된 수정 내역이 없습니다.</p>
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
