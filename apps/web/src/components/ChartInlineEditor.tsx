import { useState } from 'react';
import {
  EditorSanitizedPreview,
  fetchEditorPreviewHtml,
  INLINE_COMPACT_INPUT_CLASS,
  INLINE_LABEL_CLASS,
  INLINE_RAW_TEXTAREA_CLASS,
  INLINE_SELECT_CLASS,
  InlineEditFooter,
  InlineEditorTabsHeader,
} from './InlineCommentEditorUi.js';
import {
  parseChartBlockForEditor,
  serializeChartBlockFromEditor,
  type EditableChartAxis,
  type EditableChartDraft,
  type EditableChartPointRow,
  type EditableChartSeriesRow,
  type EditableChartTone,
  type EditableLoopNodeRow,
} from '../lib/inline-markdown-patch.js';

const CHART_FIELD_CLASS =
  'w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-[16px] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-xs';

const CHART_TABS = [
  { key: 'form', label: '항목' },
  { key: 'raw', label: '원문' },
  { key: 'preview', label: '미리보기' },
] as const;

interface ChartInlineEditorProps {
  initialRawBody: string;
  saving: boolean;
  error: string;
  onCancel: () => void;
  onApply: (nextRawBody: string, learnStyle: boolean, editReason: string) => Promise<void>;
}

const TONE_OPTIONS: Array<{ value: EditableChartTone | ''; label: string }> = [
  { value: '', label: '기본' },
  { value: 'primary', label: '강조(코발트)' },
  { value: 'muted', label: '회색' },
  { value: 'teal', label: '긍정(청록)' },
  { value: 'watch', label: '관찰(황토)' },
  { value: 'pressure', label: '부담(적색)' },
];

export function ChartInlineEditor({
  initialRawBody,
  saving,
  error,
  onCancel,
  onApply,
}: ChartInlineEditorProps) {
  const [mode, setMode] = useState<'form' | 'raw' | 'preview'>('form');
  const [draft, setDraft] = useState<EditableChartDraft>(() =>
    parseChartBlockForEditor(initialRawBody),
  );
  const [rawBody, setRawBody] = useState(initialRawBody.trim());
  const [learnStyle, setLearnStyle] = useState(false);
  const [editReason, setEditReason] = useState('');
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  const patchSeries = (idx: number, patch: Partial<EditableChartSeriesRow>) =>
    setDraft((d) => ({
      ...d,
      series: d.series.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  const patchLoopNode = (idx: number, patch: Partial<EditableLoopNodeRow>) =>
    setDraft((d) => ({
      ...d,
      loopNodes: d.loopNodes.map((n, i) => (i === idx ? { ...n, ...patch } : n)),
    }));
  const patchPoint = (idx: number, patch: Partial<EditableChartPointRow>) =>
    setDraft((d) => ({
      ...d,
      points: d.points.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
    }));

  const getCurrentBody = () => (mode === 'raw' ? rawBody.trim() : serializeChartBlockFromEditor(draft));

  const switchToMode = async (next: 'form' | 'raw' | 'preview') => {
    if (mode === 'form' && next !== 'form') {
      setRawBody(serializeChartBlockFromEditor(draft));
    } else if (mode === 'raw' && next === 'form') {
      setDraft(parseChartBlockForEditor(rawBody));
    }

    setMode(next);

    if (next === 'preview') {
      const bodyToRender = mode === 'raw' ? rawBody.trim() : serializeChartBlockFromEditor(draft);
      setPreviewLoading(true);
      setPreviewHtml(
        await fetchEditorPreviewHtml({ bodyMarkdown: `\`\`\`chart\n${bodyToRender}\n\`\`\`` }),
      );
      setPreviewLoading(false);
    }
  };

  const handleApplyClick = () => {
    const nextBody = getCurrentBody();
    void onApply(nextBody, learnStyle, editReason);
  };

  return (
    <div className="flex flex-col gap-3">
      <InlineEditorTabsHeader
        title="차트 수정"
        tabs={CHART_TABS}
        activeTab={mode}
        onSelectTab={(next) => void switchToMode(next)}
        onCancel={onCancel}
      />

      {error && (
        <p className="text-xs font-semibold text-[var(--semantic-pressure)]">{error}</p>
      )}

      {/* Editor Body */}
      <div className="max-h-[48dvh] space-y-3 overflow-y-auto pr-0.5 sm:max-h-[54vh]">
        {mode === 'form' && (
          <>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className={draft.type === 'loop' || draft.type === 'multi-line' ? 'sm:col-span-2' : ''}>
                <label className={INLINE_LABEL_CLASS}>제목</label>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                  className={`${CHART_FIELD_CLASS} border-[var(--border-strong)]`}
                />
              </div>
              {draft.type !== 'loop' && (
                <div>
                  <label className={INLINE_LABEL_CLASS}>
                    {draft.type === 'multi-line' ? '좌측 축 단위' : '단위'}
                  </label>
                  <input
                    type="text"
                    value={draft.unit}
                    onChange={(e) => setDraft((d) => ({ ...d, unit: e.target.value }))}
                    placeholder="예: 억 달러, %"
                    className={CHART_FIELD_CLASS}
                  />
                </div>
              )}
              {draft.type === 'multi-line' && (
                <div>
                  <label className={INLINE_LABEL_CLASS}>우측 축 단위 (이중 Y축)</label>
                  <input
                    type="text"
                    value={draft.unitRight}
                    onChange={(e) => setDraft((d) => ({ ...d, unitRight: e.target.value }))}
                    placeholder="선택 (예: %, 배)"
                    className={CHART_FIELD_CLASS}
                  />
                </div>
              )}
            </div>

            {draft.type === 'multi-line' && (
              <div className="space-y-1.5">
                <span className={INLINE_LABEL_CLASS}>범례 (시리즈 · 색상 · Y축)</span>
                <div className="space-y-1.5">
                  {draft.series.map((s, idx) => (
                    <div key={idx} className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        value={s.label}
                        onChange={(e) => patchSeries(idx, { label: e.target.value })}
                        className={`min-w-[120px] flex-1 ${INLINE_COMPACT_INPUT_CLASS}`}
                      />
                      <select
                        value={s.tone}
                        onChange={(e) => patchSeries(idx, { tone: e.target.value as EditableChartTone })}
                        aria-label={`${s.label || `시리즈 ${idx + 1}`} 색상`}
                        className={INLINE_SELECT_CLASS}
                      >
                        {TONE_OPTIONS.filter((opt) => opt.value !== '').map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={s.axis ?? 'left'}
                        onChange={(e) => patchSeries(idx, { axis: e.target.value as EditableChartAxis })}
                        aria-label={`${s.label || `시리즈 ${idx + 1}`} Y축`}
                        className={INLINE_SELECT_CLASS}
                      >
                        <option value="left">좌측 축</option>
                        <option value="right">우측 축</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {draft.type === 'loop' ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  {(['기본 탭 이름', '전환 탭 이름'] as const).map((label, mIdx) => (
                    <div key={mIdx}>
                      <label className={INLINE_LABEL_CLASS}>{label}</label>
                      <input
                        type="text"
                        value={draft.modes[mIdx]}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            modes:
                              mIdx === 0
                                ? [e.target.value, d.modes[1]]
                                : [d.modes[0], e.target.value],
                          }))
                        }
                        className={`w-full ${INLINE_COMPACT_INPUT_CLASS}`}
                      />
                    </div>
                  ))}
                </div>
                {draft.loopNodes.map((node, idx) => (
                  <div
                    key={idx}
                    className="space-y-1.5 border-t border-[var(--border-hairline)] pt-2"
                  >
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      <input
                        type="text"
                        value={node.title}
                        onChange={(e) => patchLoopNode(idx, { title: e.target.value })}
                        placeholder={`단계 ${idx + 1} 제목`}
                        className={`font-semibold ${INLINE_COMPACT_INPUT_CLASS}`}
                      />
                      <input
                        type="text"
                        value={node.tag}
                        onChange={(e) => patchLoopNode(idx, { tag: e.target.value })}
                        placeholder="태그 (선택)"
                        className={INLINE_COMPACT_INPUT_CLASS}
                      />
                    </div>
                    <input
                      type="text"
                      value={node.desc}
                      onChange={(e) => patchLoopNode(idx, { desc: e.target.value })}
                      placeholder="기본 설명"
                      className={`w-full ${INLINE_COMPACT_INPUT_CLASS}`}
                    />
                    {node.altDesc !== '' && (
                      <input
                        type="text"
                        value={node.altDesc}
                        onChange={(e) => patchLoopNode(idx, { altDesc: e.target.value })}
                        placeholder="전환 모드 설명"
                        className={`w-full text-[var(--ink-secondary)] ${INLINE_COMPACT_INPUT_CLASS}`}
                      />
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                    데이터 항목
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        points: [
                          ...d.points,
                          d.type === 'multi-line'
                            ? {
                                label: '',
                                value: '',
                                values: Array.from(
                                  { length: Math.max(2, d.series.length) },
                                  () => '',
                                ),
                              }
                            : { label: '', value: '', display: '', tone: '' },
                        ],
                      }))
                    }
                    className="rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-ink)]"
                  >
                    + 항목 추가
                  </button>
                </div>

                <div className="space-y-1.5">
                  {draft.points.map((pt, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-hairline)] pb-1.5 last:border-b-0"
                    >
                      <input
                        type="text"
                        value={pt.label}
                        onChange={(e) => patchPoint(idx, { label: e.target.value })}
                        placeholder="항목명"
                        className={`min-w-[96px] flex-1 ${INLINE_COMPACT_INPUT_CLASS}`}
                      />

                      {draft.type === 'multi-line' ? (
                        (pt.values ?? []).map((val, sIdx) => (
                          <input
                            key={sIdx}
                            type="text"
                            value={val}
                            onChange={(e) =>
                              patchPoint(idx, {
                                values: (pt.values ?? []).map((v, k) =>
                                  k === sIdx ? e.target.value : v,
                                ),
                              })
                            }
                            placeholder={draft.series[sIdx]?.label || `값 ${sIdx + 1}`}
                            className={`font-mono-num w-20 ${INLINE_COMPACT_INPUT_CLASS}`}
                          />
                        ))
                      ) : (
                        <>
                          <input
                            type="text"
                            value={pt.value}
                            onChange={(e) => patchPoint(idx, { value: e.target.value })}
                            placeholder="숫자"
                            className={`font-mono-num w-24 ${INLINE_COMPACT_INPUT_CLASS}`}
                          />
                          {(draft.type === 'bar' || draft.type === 'log-bar') && (
                            <>
                              <input
                                type="text"
                                value={pt.display ?? ''}
                                onChange={(e) => patchPoint(idx, { display: e.target.value })}
                                placeholder="표시값 (선택)"
                                className={`w-28 text-[var(--ink-secondary)] ${INLINE_COMPACT_INPUT_CLASS}`}
                              />
                              <select
                                value={pt.tone ?? ''}
                                onChange={(e) =>
                                  patchPoint(idx, {
                                    tone: e.target.value as EditableChartTone | '',
                                  })
                                }
                                aria-label="색상 톤"
                                className={INLINE_SELECT_CLASS}
                              >
                                {TONE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            points: d.points.filter((_, i) => i !== idx),
                          }))
                        }
                        className="px-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--semantic-pressure)]"
                      >
                        삭제
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 border-t border-[var(--border-hairline)] pt-2 sm:grid-cols-2">
              {(
                [
                  { label: '주석 (선택)', key: 'note' },
                  { label: '출처 (선택)', key: 'source' },
                ] as const
              ).map((f) => (
                <div key={f.key}>
                  <label className={INLINE_LABEL_CLASS}>{f.label}</label>
                  <input
                    type="text"
                    value={draft[f.key]}
                    onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                    className={`w-full ${INLINE_COMPACT_INPUT_CLASS}`}
                  />
                </div>
              ))}
            </div>
          </>
        )}

        {mode === 'raw' && (
          <textarea
            rows={10}
            value={rawBody}
            onChange={(e) => setRawBody(e.target.value)}
            aria-label="차트 원문 블록"
            className={INLINE_RAW_TEXTAREA_CLASS}
          />
        )}

        {mode === 'preview' && (
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3">
            <EditorSanitizedPreview
              loading={previewLoading}
              previewHtml={previewHtml}
              loadingLabel="차트 미리보기 불러오는 중..."
            />
          </div>
        )}
      </div>

      <InlineEditFooter
        learnStyle={learnStyle}
        editReason={editReason}
        saving={saving}
        onLearnChange={setLearnStyle}
        onReasonChange={setEditReason}
        onCancel={onCancel}
        onApply={handleApplyClick}
      />
    </div>
  );
}
