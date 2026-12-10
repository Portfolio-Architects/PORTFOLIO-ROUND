import { useState } from 'react';
import { serializeMarkdownTable } from '../lib/inline-markdown-patch.js';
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
