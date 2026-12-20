import { useState } from 'react';
import {
  INLINE_EDIT_TABS_TABLE,
  INLINE_RAW_TEXTAREA_CLASS,
  InlineEditFooter,
  InlineEditorTabsHeader,
} from './InlineCommentEditorUi.js';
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
      <InlineEditorTabsHeader
        title="표 수정"
        tabs={INLINE_EDIT_TABS_TABLE}
        activeTab={mode}
        onSelectTab={handleSwitchMode}
        onCancel={onCancel}
      />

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
            className={INLINE_RAW_TEXTAREA_CLASS}
          />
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
