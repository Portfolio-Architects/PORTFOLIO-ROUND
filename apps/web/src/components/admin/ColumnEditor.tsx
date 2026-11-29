import { useEffect, useMemo, useState } from 'react';
import type { ContentStatus, SectorCode, SectorRecord } from '@second-order/shared';
import { renderSafeMarkdown } from '../../lib/markdown.js';
import type { AdminCompanyOption } from './DraftEditor.js';

export interface AdminColumnRow {
  id: string;
  slug: string;
  status: ContentStatus;
  title: string;
  summary: string;
  bodyMarkdown: string;
  coverImageUrl: string;
  sectorCode: SectorCode;
  isPinned: boolean;
  publishedAt: string | null;
  companyIds: string[];
}

interface ColumnEditorProps {
  initialColumns: AdminColumnRow[];
  sectors: SectorRecord[];
  companies: AdminCompanyOption[];
  initialR2UsedBytes: number;
  r2QuotaBytes: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ColumnEditor({
  initialColumns,
  sectors,
  companies,
  initialR2UsedBytes,
  r2QuotaBytes,
}: ColumnEditorProps) {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  const [columns, setColumns] = useState<AdminColumnRow[]>(initialColumns);
  const [companyOptions, setCompanyOptions] = useState<AdminCompanyOption[]>(companies);
  const [companySearch, setCompanySearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | 'NEW'>(initialColumns[0]?.id ?? 'NEW');
  const [r2Used, setR2Used] = useState<number>(initialR2UsedBytes);

  const initialSelected = initialColumns[0];
  const [form, setForm] = useState<AdminColumnRow>(
    initialSelected ?? {
      id: '',
      slug: '',
      status: 'draft',
      title: '',
      summary: '',
      bodyMarkdown: '## 소제목\n\n여기에 마크다운으로 칼럼을 작성하세요.',
      coverImageUrl: '',
      sectorCode: 'semiconductor_ai',
      isPinned: false,
      publishedAt: null,
      companyIds: [],
    },
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const preview = useMemo(() => renderSafeMarkdown(form.bodyMarkdown), [form.bodyMarkdown]);
  const listedCompanies = useMemo(
    () => companyOptions.filter((c) => c.entityType === 'listed_stock'),
    [companyOptions],
  );

  const handleSearchCompanies = async (q: string) => {
    setCompanySearch(q);
    if (!q.trim()) return;
    try {
      const res = await fetch(
        `/api/admin/companies?entityType=listed_stock&q=${encodeURIComponent(q.trim())}&limit=50`,
      );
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

  const selectColumn = (col: AdminColumnRow) => {
    setSelectedId(col.id);
    setForm({ ...col, companyIds: [...col.companyIds] });
    setMessage(null);
  };

  const startNew = () => {
    setSelectedId('NEW');
    setForm({
      id: '',
      slug: '',
      status: 'draft',
      title: '',
      summary: '',
      bodyMarkdown: '## 핵심 관점\n\n',
      coverImageUrl: '',
      sectorCode: 'semiconductor_ai',
      isPinned: false,
      publishedAt: null,
      companyIds: [],
    });
    setMessage(null);
  };

  const toggleCompanyTag = (companyId: string) => {
    setForm((prev) => ({
      ...prev,
      companyIds: prev.companyIds.includes(companyId)
        ? prev.companyIds.filter((id) => id !== companyId)
        : [...prev.companyIds, companyId],
    }));
  };

  const handleUploadImage = async (file: File, target: 'cover' | 'inline') => {
    setUploading(true);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
      const json = (await res.json()) as {
        url?: string;
        totalUsedBytes?: number;
        error?: string;
      };
      if (!res.ok || !json.url) {
        throw new Error(json.error || `Upload failed (${res.status})`);
      }
      if (typeof json.totalUsedBytes === 'number') {
        setR2Used(json.totalUsedBytes);
      }
      if (target === 'cover') {
        setForm((prev) => ({ ...prev, coverImageUrl: json.url! }));
      } else {
        setForm((prev) => ({
          ...prev,
          bodyMarkdown: `${prev.bodyMarkdown}\n\n![첨부 이미지](${json.url!})\n`,
        }));
      }
      setMessage({ type: 'ok', text: `R2 이미지 업로드 성공: ${json.url}` });
    } catch (err) {
      setMessage({ type: 'err', text: `이미지 업로드 오류: ${(err as Error).message}` });
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (targetStatus: ContentStatus) => {
    setSaving(true);
    setMessage(null);
    try {
      const payload = {
        title: form.title,
        summary: form.summary,
        bodyMarkdown: form.bodyMarkdown,
        coverImageUrl: form.coverImageUrl,
        sectorCode: form.sectorCode,
        status: targetStatus,
        isPinned: form.isPinned,
        companyIds: form.companyIds,
      };
      const isCreate = selectedId === 'NEW';
      const url = isCreate ? '/api/admin/columns' : `/api/admin/columns/${encodeURIComponent(selectedId)}`;
      const res = await fetch(url, {
        method: isCreate ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { id?: string; slug?: string; error?: string };
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);

      const saved: AdminColumnRow = {
        ...form,
        id: json.id ?? form.id,
        slug: json.slug ?? form.slug,
        status: targetStatus,
        publishedAt: targetStatus === 'published' ? form.publishedAt || new Date().toISOString() : form.publishedAt,
      };

      if (isCreate) {
        setColumns((prev) => [
          saved,
          ...prev.map((c) => (saved.isPinned && c.isPinned ? { ...c, isPinned: false } : c)),
        ]);
        setSelectedId(saved.id);
      } else {
        setColumns((prev) =>
          prev.map((c) => {
            if (c.id === saved.id) return saved;
            if (saved.isPinned && c.isPinned) return { ...c, isPinned: false };
            return c;
          }),
        );
      }
      setForm(saved);
      setMessage({
        type: 'ok',
        text:
          targetStatus === 'published'
            ? '칼럼이 발행되어 홈 통합 피드·좌측 도넛·칼럼 탭·기업 상세에 즉시 반영되었습니다.'
            : '칼럼이 저장되었습니다.',
      });
    } catch (err) {
      setMessage({ type: 'err', text: `저장 실패: ${(err as Error).message}` });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (selectedId === 'NEW') return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/columns/${encodeURIComponent(selectedId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      const remaining = columns.filter((c) => c.id !== selectedId);
      setColumns(remaining);
      if (remaining[0]) {
        selectColumn(remaining[0]);
      } else {
        startNew();
      }
      setMessage({ type: 'ok', text: '칼럼이 삭제되었으며 공개 페이지 캐시가 갱신되었습니다.' });
    } catch (err) {
      setMessage({ type: 'err', text: `삭제 실패: ${(err as Error).message}` });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="column-editor"
      data-hydrated={hydrated ? 'true' : 'false'}
      className="grid grid-cols-1 gap-6 lg:grid-cols-12"
    >
      {/* Left List */}
      <aside className="space-y-3 lg:col-span-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-extrabold text-[#1c2128]">칼럼(블로그)</h1>
          <button
            type="button"
            data-testid="new-column-btn"
            onClick={startNew}
            className="rounded bg-[#1e3a5f] px-3 py-1.5 text-xs font-bold text-white"
          >
            + 새 칼럼
          </button>
        </div>

        {/* R2 Usage Quota Meter (10GB Free Guard) */}
        <div className="rounded border border-[#e5e8ec] bg-white p-3 text-[11px] text-[#545d68]">
          <div className="flex items-center justify-between font-semibold text-[#1c2128]">
            <span>R2 이미지 사용량</span>
            <span className="font-mono-num">
              {formatBytes(r2Used)} / {(r2QuotaBytes / (1024 * 1024 * 1024)).toFixed(0)}GB
            </span>
          </div>
          <p className="mt-1 text-[10px]">장당 최대 2MB (PNG/JPG/WebP) 제한으로 무료 티어 초과를 방지합니다.</p>
        </div>

        <div className="space-y-2">
          {columns.map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => selectColumn(col)}
              className={`w-full rounded border p-3 text-left text-xs transition-colors duration-150 ${
                selectedId === col.id
                  ? 'border-[#2b5ce6] border-l-2 bg-white'
                  : 'border-[#e5e8ec] bg-white hover:border-[#c7cdd6]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="rounded bg-[#f2f4f7] px-1.5 py-0.5 text-[10px] font-bold text-[#545d68]">
                  {col.status}
                </span>
                {col.isPinned && (
                  <span className="rounded bg-[#1e3a5f] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    홈 고정
                  </span>
                )}
              </div>
              <div className="mt-1 font-bold text-[#1c2128]">{col.title}</div>
            </button>
          ))}
        </div>
      </aside>

      {/* Right Markdown Editor + Live Preview */}
      <section className="rounded border border-[#e5e8ec] bg-white p-6 lg:col-span-9">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e8ec] pb-4">
          <h2 className="text-base font-extrabold text-[#1c2128]">
            {selectedId === 'NEW' ? '새 에디터 칼럼 작성' : `칼럼 수정 (${form.slug})`}
          </h2>
          <div className="flex items-center gap-2">
            {selectedId !== 'NEW' && (
              <button
                type="button"
                data-testid="delete-column-btn"
                disabled={saving}
                onClick={handleDelete}
                className="rounded border border-[#c83e4d] bg-white px-3 py-1.5 text-xs font-bold text-[#c83e4d] hover:bg-[#f2f4f7]"
              >
                삭제
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('draft')}
              className="rounded border border-[#c7cdd6] bg-white px-3 py-1.5 text-xs font-bold text-[#1c2128]"
            >
              임시저장
            </button>
            <button
              type="button"
              data-testid="publish-column-btn"
              disabled={saving}
              onClick={() => handleSave('published')}
              className="rounded bg-[#1f8a5b] px-4 py-1.5 text-xs font-bold text-white hover:opacity-90"
            >
              {saving ? '저장 중...' : '칼럼 발행'}
            </button>
          </div>
        </div>

        {message && (
          <div
            data-testid="column-save-feedback"
            className={`mb-4 rounded border border-[#e5e8ec] border-l-2 bg-[#fafafb] px-4 py-2.5 text-xs font-semibold ${
              message.type === 'ok'
                ? 'border-l-[#1f8a5b] text-[#1f8a5b]'
                : 'border-l-[#c83e4d] text-[#c83e4d]'
            }`}
          >
            {message.text}
          </div>
        )}

        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold text-[#1c2128]">칼럼 제목</label>
              <input
                type="text"
                data-testid="column-title-input"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded border border-[#c7cdd6] px-3 py-2 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-[#1c2128]">섹터 (홈 도넛 연동)</label>
              <select
                value={form.sectorCode}
                onChange={(e) => setForm({ ...form, sectorCode: e.target.value as SectorCode })}
                className="w-full rounded border border-[#c7cdd6] px-3 py-2"
              >
                {sectors.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.displayLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-bold text-[#1c2128]">요약 (홈 통합 피드 2줄 미리보기)</label>
            <textarea
              rows={2}
              data-testid="column-summary-input"
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              className="w-full rounded border border-[#c7cdd6] px-3 py-2"
            />
          </div>

          {/* Image Uploads (Cover & Inline) */}
          <div className="grid grid-cols-1 gap-3 rounded border border-[#e5e8ec] bg-[#fafafb] p-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-[#1c2128]">대표 썸네일 업로드 (R2 · 최대 2MB)</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={form.coverImageUrl}
                  onChange={(e) => setForm({ ...form, coverImageUrl: e.target.value })}
                  placeholder="/api/media/... 또는 https://..."
                  className="flex-1 rounded border border-[#c7cdd6] bg-white px-2.5 py-1.5"
                />
                <label className="cursor-pointer rounded bg-[#1e3a5f] px-2.5 py-1.5 font-bold text-white">
                  {uploading ? '업로드중' : '파일 선택'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadImage(f, 'cover');
                    }}
                  />
                </label>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-bold text-[#1c2128]">본문 내 이미지 삽입 (R2 · 최대 2MB)</label>
              <label className="inline-block cursor-pointer rounded border border-[#1e3a5f] bg-white px-3 py-1.5 font-bold text-[#1e3a5f] hover:bg-[#f2f4f7]">
                {uploading ? '업로드 중...' : '본문에 이미지 업로드 후 마크다운 삽입'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadImage(f, 'inline');
                  }}
                />
              </label>
            </div>
          </div>

          {/* Listed Company Tags */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="block font-bold text-[#1c2128]">관련 상장사 태그 (기업 상세 페이지에 자동 연동)</label>
              <input
                type="search"
                value={companySearch}
                onChange={(e) => handleSearchCompanies(e.target.value)}
                placeholder="전 상장사 검색 (예: 005930, MU)"
                className="w-48 rounded border border-[#c7cdd6] bg-white px-2 py-1 text-[11px]"
              />
            </div>
            <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded border border-[#e5e8ec] p-2.5">
              {listedCompanies.map((c) => {
                const active = form.companyIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    data-company-tag={c.id}
                    onClick={() => toggleCompanyTag(c.id)}
                    className={`rounded border px-2 py-1 text-[11px] font-semibold ${
                      active
                        ? 'border-[#1e3a5f] bg-[#1e3a5f] text-white'
                        : 'border-[#c7cdd6] bg-white text-[#1c2128]'
                    }`}
                  >
                    {c.nameKo} ({c.ticker})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Split-pane Markdown Editor & Live Preview */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-[#1c2128]">마크다운 본문</label>
              <textarea
                rows={16}
                data-testid="column-body-input"
                value={form.bodyMarkdown}
                onChange={(e) => setForm({ ...form, bodyMarkdown: e.target.value })}
                className="tabular-num w-full rounded border border-[#c7cdd6] p-3 text-xs leading-relaxed"
              />
            </div>
            <div>
              <div className="mb-1 font-bold text-[#545d68]">실시간 미리보기 (XSS 정제 적용)</div>
              <div
                className="editorial-prose h-[340px] overflow-y-auto rounded border border-[#e5e8ec] bg-[#fafafb] p-4"
                dangerouslySetInnerHTML={{ __html: preview.html }}
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 font-semibold text-[#1c2128]">
            <input
              type="checkbox"
              checked={form.isPinned}
              onChange={(e) => setForm({ ...form, isPinned: e.target.checked })}
            />
            홈 통합 피드 최상단에 대표 칼럼으로 고정 (기존 고정 해제)
          </label>
        </div>
      </section>
    </div>
  );
}
