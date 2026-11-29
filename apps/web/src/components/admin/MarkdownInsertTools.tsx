import { useState } from 'react';

export const REPORT_SKELETON_TEMPLATE = `## 1. 왜 지금 이 이슈를 봐야 하는가

표면 뉴스가 놓치고 있는 핵심 병목과 시장의 오해를 3~4문장으로 정리합니다.

## 2. 진짜 수혜·원가 피해 밸류체인 비교

| 기업명 | 시장·티커 | 밸류체인 역할 | 영향 방향 | 핵심 근거 |
|---|---|---|---|---|
| 기업 A | US TICKER | 핵심 공급사 | 2차 수혜 | 가격 결정력 및 리드타임 근거 |
| 기업 B | KRX 000000 | 하류 조립/수요처 | 원가부담·피해 | 원가 전가 한계 |

## 3. 세상의 방향성에 대한 내 관점

단기 실적 등락을 넘어, 앞으로 2~5년간 이 산업과 자본 배분이 왜 이 방향으로 움직이는지 나만의 관점과 편향을 솔직하게 기록합니다.

## 4. 이 논리가 틀릴 조건과 앞으로 지켜볼 지표

내 기본 시나리오가 빗나갈 수 있는 핵심 반증 조건과 매 분기 확인할 숫자를 정리합니다.
`;

function escapePipeCell(val: string): string {
  return val.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

export function TableBuilderPanel({
  onInsert,
  onClose,
}: {
  onInsert: (markdownTable: string) => void;
  onClose: () => void;
}) {
  const [headers, setHeaders] = useState<string[]>([
    '기업명',
    '밸류체인 역할',
    '영향 방향',
    '핵심 근거',
  ]);
  const [rows, setRows] = useState<string[][]>([
    ['', '', '2차 수혜', ''],
    ['', '', '원가부담·피해', ''],
  ]);

  const addColumn = () => {
    if (headers.length >= 6) return;
    setHeaders((prev) => [...prev, `열 ${prev.length + 1}`]);
    setRows((prev) => prev.map((r) => [...r, '']));
  };

  const removeColumn = (colIdx: number) => {
    if (headers.length <= 2) return;
    setHeaders((prev) => prev.filter((_, i) => i !== colIdx));
    setRows((prev) => prev.map((r) => r.filter((_, i) => i !== colIdx)));
  };

  const addRow = () => {
    if (rows.length >= 12) return;
    setRows((prev) => [...prev, headers.map(() => '')]);
  };

  const removeRow = (rowIdx: number) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((_, i) => i !== rowIdx));
  };

  const handleConfirm = () => {
    const cleanHeaders = headers.map((h, i) => escapePipeCell(h) || `항목 ${i + 1}`);
    const headerLine = `| ${cleanHeaders.join(' | ')} |`;
    const sepLine = `| ${cleanHeaders.map(() => '---').join(' | ')} |`;
    const bodyLines = rows.map(
      (r) => `| ${headers.map((_, idx) => escapePipeCell(r[idx] ?? '') || '-').join(' | ')} |`,
    );
    onInsert(`\n${[headerLine, sepLine, ...bodyLines].join('\n')}\n`);
    onClose();
  };

  return (
    <div
      data-testid="table-builder-panel"
      className="rounded border border-[#c7cdd6] bg-[#fafafb] p-3.5 text-xs"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-[#1c2128]">비교 표 만들기 (GFM 마크다운 자동 삽입)</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={addColumn}
            className="rounded border border-[#c7cdd6] bg-white px-2 py-1 text-[11px] font-semibold text-[#1c2128]"
          >
            + 열 추가
          </button>
          <button
            type="button"
            onClick={addRow}
            className="rounded border border-[#c7cdd6] bg-white px-2 py-1 text-[11px] font-semibold text-[#1c2128]"
          >
            + 행 추가
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#e5e8ec] bg-white px-2 py-1 text-[11px] text-[#545d68]"
          >
            닫기
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr>
              {headers.map((h, colIdx) => (
                <th key={colIdx} className="border border-[#e5e8ec] bg-[#f2f4f7] p-1">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={h}
                      aria-label={`표 열 제목 ${colIdx + 1}`}
                      onChange={(e) => {
                        const next = [...headers];
                        next[colIdx] = e.target.value;
                        setHeaders(next);
                      }}
                      className="w-full min-w-[90px] rounded border border-[#c7cdd6] bg-white px-1.5 py-1 text-[11px] font-bold"
                    />
                    {headers.length > 2 && (
                      <button
                        type="button"
                        onClick={() => removeColumn(colIdx)}
                        title="열 삭제"
                        className="px-1 text-[#c83e4d]"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className="w-10 border border-[#e5e8ec] bg-[#f2f4f7] p-1 text-center text-[10px] text-[#545d68]">
                행
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                {headers.map((_, colIdx) => (
                  <td key={colIdx} className="border border-[#e5e8ec] bg-white p-1">
                    <input
                      type="text"
                      value={row[colIdx] ?? ''}
                      aria-label={`표 ${rowIdx + 1}행 ${colIdx + 1}열`}
                      onChange={(e) => {
                        const next = rows.map((r) => [...r]);
                        next[rowIdx]![colIdx] = e.target.value;
                        setRows(next);
                      }}
                      className="w-full min-w-[90px] rounded border border-[#e5e8ec] px-1.5 py-1 text-[11px]"
                    />
                  </td>
                ))}
                <td className="border border-[#e5e8ec] bg-white p-1 text-center">
                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRow(rowIdx)}
                      className="text-[11px] text-[#c83e4d] hover:underline"
                    >
                      삭제
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex justify-end">
        <button
          type="button"
          data-testid="insert-table-confirm-btn"
          onClick={handleConfirm}
          className="rounded bg-[#1e3a5f] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#162d4b]"
        >
          본문에 비교표 삽입
        </button>
      </div>
    </div>
  );
}

export function ChartBuilderPanel({
  onInsert,
  onClose,
}: {
  onInsert: (chartBlock: string) => void;
  onClose: () => void;
}) {
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');
  const [title, setTitle] = useState('');
  const [unit, setUnit] = useState('');
  const [source, setSource] = useState('');
  const [points, setPoints] = useState<Array<{ label: string; value: string }>>([
    { label: '항목 A', value: '80' },
    { label: '항목 B', value: '55' },
  ]);
  const [error, setError] = useState('');

  const addPoint = () => {
    if (points.length >= 15) return;
    setPoints((prev) => [...prev, { label: '', value: '' }]);
  };

  const removePoint = (idx: number) => {
    if (points.length <= 1) return;
    setPoints((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleConfirm = () => {
    const validPoints = points
      .map((p) => ({
        label: p.label.replace(/[:|]/g, ' ').replace(/^#+/, '').trim(),
        value: p.value.replace(/,/g, '').replace(/%$/, '').trim(),
      }))
      .filter((p) => p.label.length > 0 && /^[+-]?\d+(?:\.\d+)?$/.test(p.value));

    if (validPoints.length === 0) {
      setError('항목명과 숫자 값이 올바른 행을 최소 1개 이상 입력해 주세요.');
      return;
    }

    const lines = [
      '```chart',
      `type: ${chartType}`,
      ...(title.trim() ? [`title: ${title.trim()}`] : []),
      ...(unit.trim() ? [`unit: ${unit.trim()}`] : []),
      ...(source.trim() ? [`source: ${source.trim()}`] : []),
      ...validPoints.map((p) => `${p.label}: ${p.value}`),
      '```',
    ];
    setError('');
    onInsert(`\n${lines.join('\n')}\n`);
    onClose();
  };

  return (
    <div
      data-testid="chart-builder-panel"
      className="rounded border border-[#c7cdd6] bg-[#fafafb] p-3.5 text-xs"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-[#1c2128]">
          인라인 그래프 만들기 (다크·모바일 자동 대응 차트 블록 삽입)
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded border border-[#e5e8ec] bg-white px-2 py-1 text-[11px] text-[#545d68]"
        >
          닫기
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
        <div>
          <label className="mb-1 block font-semibold text-[#545d68]">그래프 유형</label>
          <select
            data-testid="chart-builder-type"
            value={chartType}
            onChange={(e) => setChartType(e.target.value as 'bar' | 'line')}
            className="w-full rounded border border-[#c7cdd6] bg-white px-2 py-1.5"
          >
            <option value="bar">가로 막대 비교 (bar)</option>
            <option value="line">추이 선 그래프 (line)</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block font-semibold text-[#545d68]">차트 제목</label>
          <input
            type="text"
            data-testid="chart-builder-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="예: 북미 초고압 변압기 리드타임 비교"
            className="w-full rounded border border-[#c7cdd6] bg-white px-2.5 py-1.5"
          />
        </div>
        <div>
          <label className="mb-1 block font-semibold text-[#545d68]">단위 (선택)</label>
          <input
            type="text"
            data-testid="chart-builder-unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="예: %, 개월, 조원"
            className="w-full rounded border border-[#c7cdd6] bg-white px-2.5 py-1.5"
          />
        </div>
      </div>

      <div className="mt-2.5">
        <label className="mb-1 block font-semibold text-[#545d68]">출처 / 가정 명시 (권장)</label>
        <input
          type="text"
          data-testid="chart-builder-source"
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder="예: 각사 2025년 공시 및 운영자 정리"
          className="w-full rounded border border-[#c7cdd6] bg-white px-2.5 py-1.5"
        />
      </div>

      <div className="mt-3 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[#545d68]">데이터 항목 (라벨 · 숫자)</span>
          <button
            type="button"
            onClick={addPoint}
            className="rounded border border-[#c7cdd6] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1c2128]"
          >
            + 항목 추가
          </button>
        </div>
        {points.map((pt, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2">
            <input
              type="text"
              value={pt.label}
              onChange={(e) => {
                const next = [...points];
                next[idx] = { ...pt, label: e.target.value };
                setPoints(next);
              }}
              placeholder="항목명 (예: 2025 또는 HD현대일렉트릭)"
              className="col-span-7 rounded border border-[#c7cdd6] bg-white px-2 py-1"
            />
            <input
              type="text"
              value={pt.value}
              onChange={(e) => {
                const next = [...points];
                next[idx] = { ...pt, value: e.target.value };
                setPoints(next);
              }}
              placeholder="숫자 (예: 36)"
              className="font-mono-num col-span-3 rounded border border-[#c7cdd6] bg-white px-2 py-1"
            />
            <div className="col-span-2 flex items-center justify-end">
              {points.length > 1 && (
                <button
                  type="button"
                  onClick={() => removePoint(idx)}
                  className="text-[11px] text-[#c83e4d] hover:underline"
                >
                  삭제
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {error && <p className="mt-2 font-semibold text-[#c83e4d]">{error}</p>}

      <div className="mt-3 flex justify-end">
        <button
          type="button"
          data-testid="insert-chart-confirm-btn"
          onClick={handleConfirm}
          className="rounded bg-[#1e3a5f] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#162d4b]"
        >
          본문에 그래프 삽입
        </button>
      </div>
    </div>
  );
}
