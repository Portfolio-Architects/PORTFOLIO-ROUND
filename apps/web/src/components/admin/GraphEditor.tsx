import { useEffect, useState } from 'react';
import {
  IMPACT_DIRECTION_LABELS,
  type ImpactDirection,
  type SectorCode,
  type SectorRecord,
} from '@second-order/shared';
import type { AdminCompanyOption } from './DraftEditor.js';

export interface AdminGraphIssue {
  id: string;
  slug: string;
  title: string;
  sectorCode: SectorCode;
  summary: string;
  hiddenByAdmin: boolean;
}

export interface AdminGraphEdge {
  id: string;
  issueId: string;
  issueTitle: string;
  companyId: string;
  companyName: string;
  impactDirection: ImpactDirection;
  rationale: string;
  isManual: boolean;
  manualOverride: boolean;
  hiddenByAdmin: boolean;
}

interface GraphEditorProps {
  initialIssues: AdminGraphIssue[];
  initialEdges: AdminGraphEdge[];
  sectors: SectorRecord[];
  companies: AdminCompanyOption[];
}

export function GraphEditor({
  initialIssues,
  initialEdges,
  sectors,
  companies,
}: GraphEditorProps) {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);

  const [issues, setIssues] = useState(initialIssues);
  const [edges, setEdges] = useState(initialEdges);
  const [companyOptions, setCompanyOptions] = useState<AdminCompanyOption[]>(companies);
  const [companySearch, setCompanySearch] = useState('');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add manual edge form (default to __NEW__ if DB has 0 issues!)
  const [targetIssueId, setTargetIssueId] = useState(initialIssues[0]?.id ?? '__NEW__');
  const [newIssueTitle, setNewIssueTitle] = useState('');
  const [newIssueSummary, setNewIssueSummary] = useState('');
  const [newIssueSector, setNewIssueSector] = useState<SectorCode>('semiconductor_ai');
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? '');
  const [direction, setDirection] = useState<ImpactDirection>('benefit');
  const [rationale, setRationale] = useState('');

  const handleSearchCompanies = async (q: string) => {
    setCompanySearch(q);
    if (!q.trim()) return;
    try {
      const res = await fetch(`/api/admin/companies?q=${encodeURIComponent(q.trim())}&limit=50`);
      if (!res.ok) return;
      const json = (await res.json()) as { companies?: AdminCompanyOption[] };
      if (json.companies?.length) {
        setCompanyOptions((prev) => {
          const map = new Map(prev.map((c) => [c.id, c]));
          for (const c of json.companies!) map.set(c.id, c);
          return Array.from(map.values());
        });
      }
    } catch {
      // ignore transient search errors
    }
  };

  const handleSaveIssue = async (issue: AdminGraphIssue) => {
    setMessage(null);
    const res = await fetch('/api/admin/graph/edges', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'issue',
        id: issue.id,
        title: issue.title,
        summary: issue.summary,
        hiddenByAdmin: issue.hiddenByAdmin,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.ok) {
      setEdges((prev) =>
        prev.map((e) => (e.issueId === issue.id ? { ...e, issueTitle: issue.title } : e)),
      );
      setMessage({ type: 'ok', text: `이슈 노드 "${issue.title}" 저장 및 공개 지도 반영 완료` });
    } else {
      setMessage({ type: 'err', text: `이슈 저장 실패: ${json.error ?? res.status}` });
    }
  };

  const handleSaveEdge = async (edge: AdminGraphEdge) => {
    setMessage(null);
    const res = await fetch('/api/admin/graph/edges', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'edge',
        id: edge.id,
        impactDirection: edge.impactDirection,
        rationale: edge.rationale,
        hiddenByAdmin: edge.hiddenByAdmin,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.ok) {
      setEdges((prev) =>
        prev.map((e) => (e.id === edge.id ? { ...edge, manualOverride: true } : e)),
      );
      setMessage({
        type: 'ok',
        text: '연결선 저장됨 (manual_override 보호 적용 — 원본 브리핑 편집 시 덮어쓰지 않음)',
      });
    } else {
      setMessage({ type: 'err', text: `연결선 저장 실패: ${json.error ?? res.status}` });
    }
  };

  const handleDeleteEdge = async (edgeId: string) => {
    setMessage(null);
    const res = await fetch(`/api/admin/graph/edges?id=${encodeURIComponent(edgeId)}`, {
      method: 'DELETE',
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.ok) {
      setEdges((prev) => prev.filter((e) => e.id !== edgeId));
      setMessage({ type: 'ok', text: '연결선이 삭제되었으며 공개 연결 지도가 갱신되었습니다.' });
    } else {
      setMessage({ type: 'err', text: `삭제 실패: ${json.error ?? res.status}` });
    }
  };

  const handleCreateManual = async () => {
    if (!companyId || !rationale.trim()) {
      setMessage({ type: 'err', text: '기업과 연결 근거 설명을 모두 입력하세요.' });
      return;
    }
    setMessage(null);
    const res = await fetch('/api/admin/graph/edges', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        issueId: targetIssueId === '__NEW__' ? undefined : targetIssueId,
        newIssueTitle: targetIssueId === '__NEW__' ? newIssueTitle : undefined,
        newIssueSummary: targetIssueId === '__NEW__' ? newIssueSummary : undefined,
        newIssueSector: targetIssueId === '__NEW__' ? newIssueSector : undefined,
        companyId,
        impactDirection: direction,
        rationale,
      }),
    });
    const json = (await res.json()) as { edgeId?: string; issueId?: string; error?: string };
    if (res.ok && json.edgeId && json.issueId) {
      const comp = companyOptions.find((c) => c.id === companyId);
      const issTitle =
        targetIssueId === '__NEW__'
          ? newIssueTitle
          : issues.find((i) => i.id === targetIssueId)?.title ?? '';
      if (targetIssueId === '__NEW__') {
        setIssues((prev) => [
          {
            id: json.issueId!,
            slug: json.issueId!,
            title: newIssueTitle,
            sectorCode: newIssueSector,
            summary: newIssueSummary,
            hiddenByAdmin: false,
          },
          ...prev,
        ]);
        setTargetIssueId(json.issueId);
      }
      setEdges((prev) => [
        {
          id: json.edgeId!,
          issueId: json.issueId!,
          issueTitle: issTitle,
          companyId,
          companyName: comp?.nameKo ?? companyId,
          impactDirection: direction,
          rationale,
          isManual: true,
          manualOverride: true,
          hiddenByAdmin: false,
        },
        ...prev,
      ]);
      setRationale('');
      setNewIssueTitle('');
      setNewIssueSummary('');
      setMessage({ type: 'ok', text: '새 수동 연결이 추가되어 공개 연결 지도에 즉시 반영되었습니다.' });
    } else {
      setMessage({ type: 'err', text: `추가 실패: ${json.error ?? 'error'}` });
    }
  };

  return (
    <div
      data-testid="graph-editor"
      data-hydrated={hydrated ? 'true' : 'false'}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-extrabold text-[#1c2128]">기업 연결 지도 편집기</h1>
          <p className="text-xs text-[#545d68]">
            수정하거나 숨긴 엣지에는 <code className="font-mono-num rounded bg-[#f2f4f7] px-1">manual_override = 1</code>이 기록되어 원본 브리핑을 재편집해도 보호됩니다.
          </p>
        </div>
      </div>

      {message && (
        <div
          data-testid="graph-save-feedback"
          className={`rounded border border-[#e5e8ec] border-l-2 bg-white px-4 py-2.5 text-xs font-semibold ${
            message.type === 'ok'
              ? 'border-l-[#1f8a5b] text-[#1f8a5b]'
              : 'border-l-[#c83e4d] text-[#c83e4d]'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Create New Manual Edge / Issue */}
      <section className="rounded border border-[#e5e8ec] bg-white p-5 text-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[#1c2128]">+ 수동 이슈·기업 연결 추가</h2>
          <input
            type="search"
            value={companySearch}
            onChange={(e) => handleSearchCompanies(e.target.value)}
            placeholder="전 상장사 검색 (예: 005930, NVDA)"
            className="w-52 rounded border border-[#c7cdd6] px-2.5 py-1 text-[11px]"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <select
            data-testid="manual-edge-issue-select"
            value={targetIssueId}
            onChange={(e) => setTargetIssueId(e.target.value)}
            className="rounded border border-[#c7cdd6] px-2.5 py-2 md:col-span-4"
          >
            {issues.map((i) => (
              <option key={i.id} value={i.id}>
                {i.title}
              </option>
            ))}
            <option value="__NEW__">+ 새 이슈 노드 직접 생성</option>
          </select>

          {targetIssueId === '__NEW__' && (
            <>
              <input
                type="text"
                value={newIssueTitle}
                onChange={(e) => setNewIssueTitle(e.target.value)}
                placeholder="새 이슈 노드 제목"
                className="rounded border border-[#c7cdd6] px-2.5 py-2 md:col-span-4"
              />
              <select
                value={newIssueSector}
                onChange={(e) => setNewIssueSector(e.target.value as SectorCode)}
                className="rounded border border-[#c7cdd6] px-2.5 py-2 md:col-span-4"
              >
                {sectors.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.displayLabel}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newIssueSummary}
                onChange={(e) => setNewIssueSummary(e.target.value)}
                placeholder="새 이슈 노드 한 줄 요약 (선택)"
                className="rounded border border-[#c7cdd6] px-2.5 py-2 md:col-span-12"
              />
            </>
          )}

          <select
            data-testid="manual-edge-company-select"
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
            className="rounded border border-[#c7cdd6] px-2.5 py-2 md:col-span-3"
          >
            {companyOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameKo} ({c.ticker ?? '비상장/참고'})
              </option>
            ))}
          </select>

          <select
            data-testid="manual-edge-direction-select"
            value={direction}
            onChange={(e) => setDirection(e.target.value as ImpactDirection)}
            className="rounded border border-[#c7cdd6] px-2.5 py-2 md:col-span-2"
          >
            {Object.entries(IMPACT_DIRECTION_LABELS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>

          <input
            type="text"
            data-testid="manual-edge-rationale-input"
            value={rationale}
            onChange={(e) => setRationale(e.target.value)}
            placeholder="연결 근거 설명"
            className="rounded border border-[#c7cdd6] px-2.5 py-2 md:col-span-5"
          />

          <button
            type="button"
            data-testid="add-manual-edge-btn"
            onClick={handleCreateManual}
            className="rounded bg-[#1e3a5f] px-4 py-2 font-bold text-white md:col-span-2"
          >
            연결 추가
          </button>
        </div>
      </section>

      {/* Issue Nodes Management */}
      <section className="rounded border border-[#e5e8ec] bg-white p-5">
        <h2 className="mb-3 text-sm font-extrabold text-[#1c2128]">
          이슈/메커니즘 노드 관리 ({issues.length}개)
        </h2>
        <div className="space-y-2.5">
          {issues.map((issue, idx) => (
            <div
              key={issue.id}
              data-admin-issue={issue.id}
              className={`grid grid-cols-1 gap-2 rounded border p-3 text-xs md:grid-cols-12 md:items-center ${
                issue.hiddenByAdmin ? 'border-[#e5e8ec] bg-[#f2f4f7] text-[#848d97]' : 'border-[#e5e8ec] bg-[#fafafb]'
              }`}
            >
              <input
                type="text"
                value={issue.title}
                onChange={(e) => {
                  const next = [...issues];
                  next[idx] = { ...issue, title: e.target.value };
                  setIssues(next);
                }}
                aria-label="이슈 제목"
                className="rounded border border-[#c7cdd6] bg-white px-2.5 py-1.5 font-bold md:col-span-4"
              />
              <input
                type="text"
                value={issue.summary}
                onChange={(e) => {
                  const next = [...issues];
                  next[idx] = { ...issue, summary: e.target.value };
                  setIssues(next);
                }}
                aria-label="이슈 요약"
                placeholder="이슈 설명 문구"
                className="rounded border border-[#c7cdd6] bg-white px-2.5 py-1.5 md:col-span-5"
              />
              <label className="inline-flex items-center gap-1.5 font-semibold md:col-span-1">
                <input
                  type="checkbox"
                  checked={issue.hiddenByAdmin}
                  onChange={(e) => {
                    const next = [...issues];
                    next[idx] = { ...issue, hiddenByAdmin: e.target.checked };
                    setIssues(next);
                  }}
                />
                숨김
              </label>
              <div className="flex justify-end md:col-span-2">
                <button
                  type="button"
                  data-save-issue={issue.id}
                  onClick={() => handleSaveIssue(issue)}
                  className="rounded bg-[#1e3a5f] px-3 py-1.5 font-bold text-white hover:bg-[#162d4b]"
                >
                  이슈 저장
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Existing Edges Table */}
      <section className="rounded border border-[#e5e8ec] bg-white p-5">
        <h2 className="mb-3 text-sm font-extrabold text-[#1c2128]">
          전체 연결선 목록 ({edges.length}개)
        </h2>
        <div className="space-y-2.5">
          {edges.map((edge, idx) => (
            <div
              key={edge.id}
              data-admin-edge={edge.id}
              className={`grid grid-cols-1 gap-2 rounded border p-3 text-xs md:grid-cols-12 md:items-center ${
                edge.hiddenByAdmin ? 'border-[#e5e8ec] bg-[#f2f4f7] text-[#848d97]' : 'border-[#e5e8ec] bg-[#fafafb]'
              }`}
            >
              <div className="md:col-span-3">
                <div className="font-bold text-[#1c2128]">{edge.companyName}</div>
                <div className="text-[11px] text-[#545d68]">{edge.issueTitle}</div>
                <div className="mt-1 flex gap-1">
                  {edge.manualOverride && (
                    <span className="rounded border border-[#b66e12] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#b66e12]">
                      manual_override
                    </span>
                  )}
                  {edge.isManual && (
                    <span className="rounded border border-[#2b5ce6] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#2b5ce6]">
                      수동 추가
                    </span>
                  )}
                </div>
              </div>

              <select
                value={edge.impactDirection}
                onChange={(e) => {
                  const next = [...edges];
                  next[idx] = { ...edge, impactDirection: e.target.value as ImpactDirection };
                  setEdges(next);
                }}
                className="rounded border border-[#c7cdd6] bg-white px-2 py-1.5 md:col-span-2"
              >
                {Object.entries(IMPACT_DIRECTION_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>

              <input
                type="text"
                data-edge-rationale={edge.id}
                value={edge.rationale}
                onChange={(e) => {
                  const next = [...edges];
                  next[idx] = { ...edge, rationale: e.target.value };
                  setEdges(next);
                }}
                className="rounded border border-[#c7cdd6] bg-white px-2.5 py-1.5 md:col-span-4"
              />

              <label className="inline-flex items-center gap-1.5 font-semibold md:col-span-1">
                <input
                  type="checkbox"
                  checked={edge.hiddenByAdmin}
                  onChange={(e) => {
                    const next = [...edges];
                    next[idx] = { ...edge, hiddenByAdmin: e.target.checked };
                    setEdges(next);
                  }}
                />
                숨김
              </label>

              <div className="flex justify-end gap-1.5 md:col-span-2">
                <button
                  type="button"
                  data-save-edge={edge.id}
                  onClick={() => handleSaveEdge(edge)}
                  className="rounded bg-[#2b5ce6] px-2.5 py-1.5 font-bold text-white hover:opacity-90"
                >
                  저장
                </button>
                <button
                  type="button"
                  data-delete-edge={edge.id}
                  onClick={() => handleDeleteEdge(edge.id)}
                  className="rounded border border-[#c83e4d] bg-white px-2.5 py-1.5 font-bold text-[#c83e4d] hover:bg-[#f2f4f7]"
                >
                  삭제
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
