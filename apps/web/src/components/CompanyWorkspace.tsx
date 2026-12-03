import { useState } from 'react';
import type { CompanyProfile, CompanyProfileRow } from '@second-order/shared/client';
import type { StockChartSnapshot } from '../lib/stock-chart.js';
import { StockRsiChart } from './StockRsiChart.tsx';

interface CompanyWorkspaceProps {
  companyId: string;
  tvSymbol: string;
  companyName: string;
  initialSnapshot: StockChartSnapshot | null;
  initialProfile: CompanyProfile | null;
  canEdit: boolean;
}

type WorkspaceTab = 'chart' | 'profile';

const DEFAULT_ROW_TEMPLATE: CompanyProfileRow[] = [
  { label: '주요 사업부', value: '' },
  { label: '주력 제품', value: '' },
  { label: '주요 고객사', value: '' },
  { label: '핵심 경쟁사', value: '' },
  { label: '시장 지위', value: '' },
];

export function CompanyWorkspace({
  companyId,
  tvSymbol,
  companyName,
  initialSnapshot,
  initialProfile,
  canEdit,
}: CompanyWorkspaceProps) {
  const [profile, setProfile] = useState<CompanyProfile | null>(initialProfile);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chart');
  const [editorOpen, setEditorOpen] = useState(false);

  // Editor form state
  const [draftOneLiner, setDraftOneLiner] = useState('');
  const [draftRows, setDraftRows] = useState<CompanyProfileRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const hasProfile = Boolean(profile && (profile.oneLiner || profile.rows.length > 0));
  const showTabBar = hasProfile || canEdit;

  const openEditor = () => {
    setDraftOneLiner(profile?.oneLiner ?? '');
    setDraftRows(
      profile && profile.rows.length > 0
        ? profile.rows.map((r) => ({ ...r }))
        : DEFAULT_ROW_TEMPLATE.map((r) => ({ ...r })),
    );
    setSaveError(null);
    setEditorOpen(true);
  };

  const handleRowChange = (idx: number, field: 'label' | 'value', val: string) => {
    setDraftRows((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  const handleAddRow = () => {
    if (draftRows.length >= 12) return;
    setDraftRows((prev) => [...prev, { label: '', value: '' }]);
  };

  const handleRemoveRow = (idx: number) => {
    setDraftRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const cleanedRows = draftRows
        .map((r) => ({ label: r.label.trim(), value: r.value.trim() }))
        .filter((r) => r.label.length > 0 && r.value.length > 0);

      const res = await fetch('/api/editor/company-profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          companyId,
          oneLiner: draftOneLiner.trim(),
          rows: cleanedRows,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: CompanyProfile | null; error?: string };
      if (!res.ok || !data.ok) {
        setSaveError(data.error || '저장에 실패했습니다.');
        return;
      }
      setProfile(data.profile ?? null);
      setEditorOpen(false);
      if (data.profile) {
        setActiveTab('profile');
      } else {
        setActiveTab('chart');
      }
    } catch {
      setSaveError('네트워크 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-w-0">
      {showTabBar && (
        <div
          className="mb-4 flex items-center justify-between gap-3 border-b border-[var(--border-hairline)]"
          data-testid="company-workspace-tabs"
        >
          <div role="tablist" aria-label="기업 상세 보기 전환" className="flex items-center gap-6">
            <button
              type="button"
              role="tab"
              id="company-tab-chart"
              aria-selected={activeTab === 'chart'}
              aria-controls="company-panel-chart"
              onClick={() => setActiveTab('chart')}
              className={`-mb-px border-b-2 pb-2.5 text-[13.5px] transition-colors duration-150 ${
                activeTab === 'chart'
                  ? 'border-[var(--brand-coral)] font-bold text-[var(--ink-primary)]'
                  : 'border-transparent font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              주가 차트
            </button>
            <button
              type="button"
              role="tab"
              id="company-tab-profile"
              aria-selected={activeTab === 'profile'}
              aria-controls="company-panel-profile"
              onClick={() => setActiveTab('profile')}
              className={`-mb-px border-b-2 pb-2.5 text-[13.5px] transition-colors duration-150 ${
                activeTab === 'profile'
                  ? 'border-[var(--brand-coral)] font-bold text-[var(--ink-primary)]'
                  : 'border-transparent font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              기업 정보
            </button>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={openEditor}
              data-testid="company-profile-edit-btn"
              className="mb-2 inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--ink-secondary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              {hasProfile ? '기업 정보 수정' : '기업 정보 추가'}
            </button>
          )}
        </div>
      )}

      {/* Tab Panel 1: Interactive Stock Price + RSI(14) Chart */}
      <div
        id="company-panel-chart"
        role="tabpanel"
        aria-labelledby="company-tab-chart"
        hidden={activeTab !== 'chart'}
      >
        <StockRsiChart
          tvSymbol={tvSymbol}
          companyName={companyName}
          initialSnapshot={initialSnapshot}
          hideCompanyIdentity={true}
        />
      </div>

      {/* Tab Panel 2: Unboxed Editorial Company Mini-Profile Table */}
      {showTabBar && (
        <div
          id="company-panel-profile"
          role="tabpanel"
          aria-labelledby="company-tab-profile"
          data-testid="company-profile-panel"
          hidden={activeTab !== 'profile'}
          className="pt-1"
        >
          {hasProfile && profile ? (
            <div>
              {profile.oneLiner && (
                <p
                  data-testid="company-profile-oneliner"
                  className="max-w-[68ch] break-keep text-[15px] font-medium leading-[1.75] text-[var(--ink-primary)] sm:text-[15.5px]"
                >
                  {profile.oneLiner}
                </p>
              )}

              {profile.rows.length > 0 && (
                <dl
                  data-testid="company-profile-table"
                  className={`${profile.oneLiner ? 'mt-5 border-t border-[var(--border-hairline)]' : ''} divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)]`}
                >
                  {profile.rows.map((row, idx) => (
                    <div
                      key={`${row.label}-${idx}`}
                      className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-[112px_1fr] sm:items-baseline sm:gap-6"
                    >
                      <dt className="text-xs font-semibold text-[var(--ink-muted)]">
                        {row.label}
                      </dt>
                      <dd className="break-keep text-[13.5px] leading-[1.7] text-[var(--ink-primary)] sm:text-[14px]">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          ) : (
            <div className="border-b border-[var(--border-hairline)] py-8 text-xs text-[var(--ink-muted)]">
              등록된 기업 정보가 아직 없습니다.
              {canEdit && (
                <button
                  type="button"
                  onClick={openEditor}
                  className="ml-2 font-semibold text-[var(--accent-ink)] underline underline-offset-4"
                >
                  지금 추가하기
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Owner-only Inline Company Profile Editor Modal */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${companyName} 기업 정보 수정`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
              <div>
                <h2 className="text-base font-extrabold text-[var(--ink-primary)]">
                  {companyName} 기업 정보 수정
                </h2>
                <p className="mt-0.5 font-mono-num text-[11px] text-[var(--ink-muted)]">
                  {tvSymbol}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-md px-2 py-1 text-xs font-semibold text-[var(--ink-muted)] hover:bg-[var(--surface-recessed)] hover:text-[var(--ink-primary)]"
              >
                닫기
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[var(--ink-primary)]">
                  한 줄 요약
                </label>
                <textarea
                  rows={2}
                  value={draftOneLiner}
                  onChange={(e) => setDraftOneLiner(e.target.value)}
                  placeholder="예: MLCC, AI 서버용 패키지 기판, 카메라 모듈 주력 삼성 계열 전자부품사"
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:border-[var(--brand-coral)] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--ink-primary)]">
                    미니 프로필 표 항목
                  </span>
                  {draftRows.length < 12 && (
                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="text-xs font-semibold text-[var(--accent-ink)] hover:underline"
                    >
                      + 항목 추가
                    </button>
                  )}
                </div>
                <div className="mt-2 space-y-2.5">
                  {draftRows.map((row, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col gap-1.5 border-b border-[var(--border-hairline)] pb-2.5 last:border-b-0 last:pb-0 sm:grid sm:grid-cols-[110px_1fr_auto] sm:items-start sm:gap-2 sm:border-b-0 sm:pb-0"
                    >
                      <div className="flex items-center gap-2 sm:contents">
                        <input
                          type="text"
                          value={row.label}
                          onChange={(e) => handleRowChange(idx, 'label', e.target.value)}
                          placeholder="항목명"
                          className="min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--brand-coral)] focus:outline-none sm:flex-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(idx)}
                          aria-label="항목 삭제"
                          className="shrink-0 rounded-md px-2 py-1.5 text-xs text-[var(--ink-muted)] hover:bg-[var(--surface-recessed)] hover:text-[var(--semantic-pressure)] sm:order-3"
                        >
                          삭제
                        </button>
                      </div>
                      <input
                        type="text"
                        value={row.value}
                        onChange={(e) => handleRowChange(idx, 'value', e.target.value)}
                        placeholder="내용 입력"
                        className="min-w-0 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--brand-coral)] focus:outline-none sm:order-2"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {saveError && (
                <p className="text-xs font-semibold text-[var(--semantic-pressure)]">{saveError}</p>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  disabled={saving}
                  className="rounded-lg border border-[var(--border-hairline)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--surface-recessed)]"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="rounded-lg bg-[var(--brand-coral)] px-4 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {saving ? '저장 중…' : '저장'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
