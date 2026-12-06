import { useState } from 'react';
import {
  parseChartBlockForEditor,
  serializeChartBlockFromEditor,
  serializeMarkdownTable,
  type EditableChartAxis,
  type EditableChartDraft,
  type EditableChartTone,
} from '../lib/inline-markdown-patch.js';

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
      try {
        const res = await fetch('/api/editor/briefing', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ bodyMarkdown: `\`\`\`chart\n${bodyToRender}\n\`\`\`` }),
        });
        if (res.ok) {
          const data = (await res.json()) as { html?: string };
          setPreviewHtml(data.html ?? '');
        } else {
          setPreviewHtml('<p class="text-xs text-[var(--semantic-pressure)]">미리보기를 불러오지 못했습니다.</p>');
        }
      } catch {
        setPreviewHtml('<p class="text-xs text-[var(--semantic-pressure)]">미리보기 요청에 실패했습니다.</p>');
      } finally {
        setPreviewLoading(false);
      }
    }
  };

  const handleApplyClick = () => {
    const nextBody = getCurrentBody();
    void onApply(nextBody, learnStyle, editReason);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Header tabs */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[var(--ink-primary)]">차트 수정</span>
          <div
            role="tablist"
            className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5"
          >
            {(['form', 'raw', 'preview'] as const).map((tabKey) => (
              <button
                key={tabKey}
                type="button"
                role="tab"
                aria-selected={mode === tabKey}
                onClick={() => void switchToMode(tabKey)}
                className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                  mode === tabKey
                    ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {tabKey === 'form' ? '항목' : tabKey === 'raw' ? '원문' : '미리보기'}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          닫기
        </button>
      </div>

      {error && (
        <p className="text-xs font-semibold text-[var(--semantic-pressure)]">{error}</p>
      )}

      {/* Editor Body */}
      <div className="max-h-[48dvh] space-y-3 overflow-y-auto pr-0.5 sm:max-h-[54vh]">
        {mode === 'form' && (
          <>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className={draft.type === 'loop' || draft.type === 'multi-line' ? 'sm:col-span-2' : ''}>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-secondary)]">
                  제목
                </label>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-[16px] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-xs"
                />
              </div>
              {draft.type !== 'loop' && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-secondary)]">
                    {draft.type === 'multi-line' ? '좌측 축 단위' : '단위'}
                  </label>
                  <input
                    type="text"
                    value={draft.unit}
                    onChange={(e) => setDraft((d) => ({ ...d, unit: e.target.value }))}
                    placeholder="예: 억 달러, %"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-[16px] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-xs"
                  />
                </div>
              )}
              {draft.type === 'multi-line' && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-secondary)]">
                    우측 축 단위 (이중 Y축)
                  </label>
                  <input
                    type="text"
                    value={draft.unitRight}
                    onChange={(e) => setDraft((d) => ({ ...d, unitRight: e.target.value }))}
                    placeholder="선택 (예: %, 배)"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-[16px] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-xs"
                  />
                </div>
              )}
            </div>

            {draft.type === 'multi-line' && (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-[var(--ink-secondary)]">
                  범례 (시리즈 · 색상 · Y축)
                </span>
                <div className="space-y-1.5">
                  {draft.series.map((s, idx) => (
                    <div key={idx} className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        value={s.label}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            series: d.series.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item,
                            ),
                          }))
                        }
                        className="min-w-[120px] flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] sm:text-xs"
                      />
                      <select
                        value={s.tone}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            series: d.series.map((item, i) =>
                              i === idx
                                ? { ...item, tone: e.target.value as EditableChartTone }
                                : item,
                            ),
                          }))
                        }
                        aria-label={`${s.label || `시리즈 ${idx + 1}`} 색상`}
                        className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-1.5 py-1 text-xs text-[var(--ink-secondary)]"
                      >
                        {TONE_OPTIONS.filter((opt) => opt.value !== '').map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={s.axis ?? 'left'}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            series: d.series.map((item, i) =>
                              i === idx
                                ? { ...item, axis: e.target.value as EditableChartAxis }
                                : item,
                            ),
                          }))
                        }
                        aria-label={`${s.label || `시리즈 ${idx + 1}`} Y축`}
                        className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-1.5 py-1 text-xs text-[var(--ink-secondary)]"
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
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-secondary)]">
                      기본 탭 이름
                    </label>
                    <input
                      type="text"
                      value={draft.modes[0]}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, modes: [e.target.value, d.modes[1]] }))
                      }
                      className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-secondary)]">
                      전환 탭 이름
                    </label>
                    <input
                      type="text"
                      value={draft.modes[1]}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, modes: [d.modes[0], e.target.value] }))
                      }
                      className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] sm:text-xs"
                    />
                  </div>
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
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            loopNodes: d.loopNodes.map((n, i) =>
                              i === idx ? { ...n, title: e.target.value } : n,
                            ),
                          }))
                        }
                        placeholder={`단계 ${idx + 1} 제목`}
                        className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] font-semibold text-[var(--ink-primary)] sm:text-xs"
                      />
                      <input
                        type="text"
                        value={node.tag}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            loopNodes: d.loopNodes.map((n, i) =>
                              i === idx ? { ...n, tag: e.target.value } : n,
                            ),
                          }))
                        }
                        placeholder="태그 (선택)"
                        className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] sm:text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      value={node.desc}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          loopNodes: d.loopNodes.map((n, i) =>
                            i === idx ? { ...n, desc: e.target.value } : n,
                          ),
                        }))
                      }
                      placeholder="기본 설명"
                      className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] sm:text-xs"
                    />
                    {node.altDesc !== '' && (
                      <input
                        type="text"
                        value={node.altDesc}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            loopNodes: d.loopNodes.map((n, i) =>
                              i === idx ? { ...n, altDesc: e.target.value } : n,
                            ),
                          }))
                        }
                        placeholder="전환 모드 설명"
                        className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-secondary)] sm:text-xs"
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
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            points: d.points.map((p, i) =>
                              i === idx ? { ...p, label: e.target.value } : p,
                            ),
                          }))
                        }
                        placeholder="항목명"
                        className="min-w-[96px] flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] sm:text-xs"
                      />

                      {draft.type === 'multi-line' ? (
                        (pt.values ?? []).map((val, sIdx) => (
                          <input
                            key={sIdx}
                            type="text"
                            value={val}
                            onChange={(e) =>
                              setDraft((d) => ({
                                ...d,
                                points: d.points.map((p, i) =>
                                  i === idx
                                    ? {
                                        ...p,
                                        values: (p.values ?? []).map((v, k) =>
                                          k === sIdx ? e.target.value : v,
                                        ),
                                      }
                                    : p,
                                ),
                              }))
                            }
                            placeholder={draft.series[sIdx]?.label || `값 ${sIdx + 1}`}
                            className="font-mono-num w-20 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] sm:text-xs"
                          />
                        ))
                      ) : (
                        <>
                          <input
                            type="text"
                            value={pt.value}
                            onChange={(e) =>
                              setDraft((d) => ({
                                ...d,
                                points: d.points.map((p, i) =>
                                  i === idx ? { ...p, value: e.target.value } : p,
                                ),
                              }))
                            }
                            placeholder="숫자"
                            className="font-mono-num w-24 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] sm:text-xs"
                          />
                          {(draft.type === 'bar' || draft.type === 'log-bar') && (
                            <input
                              type="text"
                              value={pt.display ?? ''}
                              onChange={(e) =>
                                setDraft((d) => ({
                                  ...d,
                                  points: d.points.map((p, i) =>
                                    i === idx ? { ...p, display: e.target.value } : p,
                                  ),
                                }))
                              }
                              placeholder="표시값 (선택)"
                              className="w-28 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-secondary)] sm:text-xs"
                            />
                          )}
                          {(draft.type === 'bar' || draft.type === 'log-bar') && (
                            <select
                              value={pt.tone ?? ''}
                              onChange={(e) =>
                                setDraft((d) => ({
                                  ...d,
                                  points: d.points.map((p, i) =>
                                    i === idx
                                      ? { ...p, tone: e.target.value as EditableChartTone | '' }
                                      : p,
                                  ),
                                }))
                              }
                              aria-label="색상 톤"
                              className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-1.5 py-1 text-xs text-[var(--ink-secondary)]"
                            >
                              {TONE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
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
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-secondary)]">
                  주석 (선택)
                </label>
                <input
                  type="text"
                  value={draft.note}
                  onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] sm:text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-secondary)]">
                  출처 (선택)
                </label>
                <input
                  type="text"
                  value={draft.source}
                  onChange={(e) => setDraft((d) => ({ ...d, source: e.target.value }))}
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] sm:text-xs"
                />
              </div>
            </div>
          </>
        )}

        {mode === 'raw' && (
          <textarea
            rows={10}
            value={rawBody}
            onChange={(e) => setRawBody(e.target.value)}
            aria-label="차트 원문 블록"
            className="font-mono-num w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] p-2.5 text-[16px] leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-xs"
          />
        )}

        {mode === 'preview' && (
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3">
            {previewLoading ? (
              <p className="text-xs text-[var(--ink-muted)]">차트 미리보기 불러오는 중...</p>
            ) : (
              <div
                className="editorial-prose"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            )}
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)] select-none">
            <input
              type="checkbox"
              checked={learnStyle}
              onChange={(e) => setLearnStyle(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--brand-coral)]"
            />
            <span>문체 학습</span>
          </label>
          <input
            type="text"
            maxLength={120}
            value={editReason}
            onChange={(e) => setEditReason(e.target.value)}
            placeholder="메모 (선택)"
            className="w-28 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-ink)] focus:outline-none sm:w-36 sm:text-[11px]"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            취소
          </button>
          <button
            type="button"
            data-testid="inline-comment-apply"
            disabled={saving}
            onClick={handleApplyClick}
            className="rounded-lg bg-[var(--brand-coral)] px-3 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving ? '저장 중...' : '적용'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface TableInlineEditorProps {
  initialRawTable: string;
  initialHeaders: string[];
  initialAlignments: string[];
  initialRows: string[][];
  saving: boolean;
  error: string;
  onCancel: () => void;
  onApply: (nextTableMarkdown: string, learnStyle: boolean, editReason: string) => Promise<void>;
}

export function TableInlineEditor({
  initialRawTable,
  initialHeaders,
  initialAlignments,
  initialRows,
  saving,
  error,
  onCancel,
  onApply,
}: TableInlineEditorProps) {
  const [mode, setMode] = useState<'grid' | 'raw'>('grid');
  const [headers, setHeaders] = useState<string[]>(initialHeaders);
  const [rows, setRows] = useState<string[][]>(initialRows);
  const [rawTable, setRawTable] = useState(initialRawTable.trim());
  const [learnStyle, setLearnStyle] = useState(false);
  const [editReason, setEditReason] = useState('');

  const handleSwitchMode = (next: 'grid' | 'raw') => {
    if (mode === 'grid' && next === 'raw') {
      setRawTable(serializeMarkdownTable(headers, initialAlignments, rows));
    }
    setMode(next);
  };

  const handleApplyClick = () => {
    const nextMarkdown =
      mode === 'raw' ? rawTable.trim() : serializeMarkdownTable(headers, initialAlignments, rows);
    void onApply(nextMarkdown, learnStyle, editReason);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[var(--ink-primary)]">표 수정</span>
          <div
            role="tablist"
            className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'grid'}
              onClick={() => handleSwitchMode('grid')}
              className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                mode === 'grid'
                  ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              셀 편집
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'raw'}
              onClick={() => handleSwitchMode('raw')}
              className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                mode === 'raw'
                  ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              원문
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          닫기
        </button>
      </div>

      {error && (
        <p className="text-xs font-semibold text-[var(--semantic-pressure)]">{error}</p>
      )}

      <div className="max-h-[48dvh] overflow-auto pr-0.5 sm:max-h-[54vh]">
        {mode === 'grid' ? (
          <div className="space-y-2">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[360px] border-collapse text-xs">
                <thead>
                  <tr>
                    {headers.map((h, colIdx) => (
                      <th key={colIdx} className="p-1 text-left">
                        <input
                          type="text"
                          value={h}
                          onChange={(e) =>
                            setHeaders((prev) =>
                              prev.map((v, i) => (i === colIdx ? e.target.value : v)),
                            )
                          }
                          className="w-full rounded border border-[var(--border-strong)] bg-[var(--surface-recessed)] px-2 py-1 text-[16px] font-bold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-xs"
                        />
                      </th>
                    ))}
                    <th className="w-10 p-1" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, rowIdx) => (
                    <tr key={rowIdx}>
                      {headers.map((_, colIdx) => (
                        <td key={colIdx} className="p-1">
                          <input
                            type="text"
                            value={row[colIdx] ?? ''}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r, rI) =>
                                  rI === rowIdx
                                    ? headers.map((__, cI) =>
                                        cI === colIdx ? e.target.value : (r[cI] ?? ''),
                                      )
                                    : r,
                                ),
                              )
                            }
                            className="w-full rounded border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-xs"
                          />
                        </td>
                      ))}
                      <td className="p-1 text-right">
                        <button
                          type="button"
                          onClick={() => setRows((prev) => prev.filter((_, i) => i !== rowIdx))}
                          className="text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--semantic-pressure)]"
                        >
                          삭제
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={() =>
                setRows((prev) => [...prev, Array.from({ length: headers.length }, () => '')])
              }
              className="rounded border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-ink)]"
            >
              + 행 추가
            </button>
          </div>
        ) : (
          <textarea
            rows={8}
            value={rawTable}
            onChange={(e) => setRawTable(e.target.value)}
            aria-label="표 마크다운 원문"
            className="font-mono-num w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] p-2.5 text-[16px] leading-[1.6] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none sm:text-xs"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)] select-none">
            <input
              type="checkbox"
              checked={learnStyle}
              onChange={(e) => setLearnStyle(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--brand-coral)]"
            />
            <span>문체 학습</span>
          </label>
          <input
            type="text"
            maxLength={120}
            value={editReason}
            onChange={(e) => setEditReason(e.target.value)}
            placeholder="메모 (선택)"
            className="w-28 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-1 text-[16px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-ink)] focus:outline-none sm:w-36 sm:text-[11px]"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            취소
          </button>
          <button
            type="button"
            data-testid="inline-comment-apply"
            disabled={saving}
            onClick={handleApplyClick}
            className="rounded-lg bg-[var(--brand-coral)] px-3 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving ? '저장 중...' : '적용'}
          </button>
        </div>
      </div>
    </div>
  );
}
