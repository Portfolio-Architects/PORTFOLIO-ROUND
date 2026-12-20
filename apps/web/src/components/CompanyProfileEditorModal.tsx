import { useEffect, useState } from 'react';
import type { CompanyProfile, CompanyProfileRow } from '@second-order/shared/client';

const DEFAULT_ROW_TEMPLATE: readonly CompanyProfileRow[] = [
  { label: '주요 사업부', value: '' },
  { label: '주력 제품', value: '' },
  { label: '주요 고객사', value: '' },
  { label: '핵심 경쟁사', value: '' },
  { label: '시장 지위', value: '' },
];

const ROW_INPUT_CLASS =
  'min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--brand-coral)] focus:outline-none';

export interface CompanyProfileEditorModalProps {
  companyId: string;
  tvSymbol: string;
  companyName: string;
  initialProfile: CompanyProfile | null;
  onSaved: (nextProfile: CompanyProfile | null) => void;
  onClose: () => void;
}

export default function CompanyProfileEditorModal({
  companyId,
  tvSymbol,
  companyName,
  initialProfile,
  onSaved,
  onClose,
}: CompanyProfileEditorModalProps) {
  const [draftOneLiner, setDraftOneLiner] = useState(initialProfile?.oneLiner ?? '');
  const [draftRows, setDraftRows] = useState<CompanyProfileRow[]>(() =>
    initialProfile && initialProfile.rows.length > 0
      ? initialProfile.rows.map((r) => ({ ...r }))
      : DEFAULT_ROW_TEMPLATE.map((r) => ({ ...r })),
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, saving]);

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
    if (saving) return;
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
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        profile?: CompanyProfile | null;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setSaveError(data?.error || '저장에 실패했습니다.');
        return;
      }
      onSaved(data.profile ?? null);
    } catch {
      setSaveError('네트워크 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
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
            <p className="mt-0.5 font-mono-num text-[11px] text-[var(--ink-muted)]">{tvSymbol}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-xs font-semibold text-[var(--ink-muted)] hover:bg-[var(--surface-recessed)] hover:text-[var(--ink-primary)]"
          >
            닫기
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-bold text-[var(--ink-primary)]">한 줄 요약</label>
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
                      className={`flex-1 font-semibold sm:flex-none ${ROW_INPUT_CLASS}`}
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
                    className={`w-full sm:order-2 ${ROW_INPUT_CLASS}`}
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
              onClick={onClose}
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
  );
}
