import { useEffect, useState } from 'react';
import {
  SITE_TEXT_REGISTRY,
  SITE_TEXT_TAB_GROUPS,
  type SectorCode,
  type SectorRecord,
  type SiteTextTabGroup,
} from '@second-order/shared';

interface SiteTextsFormProps {
  initialTexts: Record<string, string>;
  initialSectors: SectorRecord[];
}

export function SiteTextsForm({ initialTexts, initialSectors }: SiteTextsFormProps) {
  const [hydrated, setHydrated] = useState(false);
  const [activeGroup, setActiveGroup] = useState<SiteTextTabGroup | 'sectors'>('brand');
  const [values, setValues] = useState<Record<string, string>>({ ...initialTexts });
  useEffect(() => {
    setHydrated(true);
  }, []);
  const [sectorLabels, setSectorLabels] = useState<Record<SectorCode, string>>(
    Object.fromEntries(initialSectors.map((s) => [s.code, s.displayLabel])) as Record<
      SectorCode,
      string
    >,
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const activeDefs =
    activeGroup === 'sectors'
      ? []
      : SITE_TEXT_REGISTRY.filter((def) => def.tabGroup === activeGroup);

  const handleRestoreFieldDefault = (key: string, defaultValue: string) => {
    setValues((prev) => ({ ...prev, [key]: defaultValue }));
  };

  const handleRestoreCurrentTabDefaults = () => {
    if (activeGroup === 'sectors') {
      const reset = Object.fromEntries(
        initialSectors.map((s) => [s.code, s.defaultLabel]),
      ) as Record<SectorCode, string>;
      setSectorLabels(reset);
      return;
    }
    const next = { ...values };
    for (const def of activeDefs) {
      next[def.key] = def.defaultValue;
    }
    setValues(next);
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const textsPayload: Record<string, string | null> = {};
      for (const def of SITE_TEXT_REGISTRY) {
        const val = values[def.key] ?? def.defaultValue;
        textsPayload[def.key] = val === def.defaultValue ? null : val;
      }

      const sectorsPayload: Record<string, string | null> = {};
      for (const sec of initialSectors) {
        const label = sectorLabels[sec.code]?.trim() ?? sec.defaultLabel;
        sectorsPayload[sec.code] = label === sec.defaultLabel ? null : label;
      }

      const res = await fetch('/api/admin/texts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texts: textsPayload, sectors: sectorsPayload }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);

      setMessage({
        type: 'ok',
        text: '모든 탭 텍스트·섹터명·광고 설정이 저장되었으며 공개 페이지 캐시가 갱신되었습니다.',
      });
    } catch (err) {
      setMessage({ type: 'err', text: `저장 실패: ${(err as Error).message}` });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="site-texts-form" data-hydrated={hydrated ? 'true' : 'false'} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-[#1c2128]">
            사이트 설정 · 기능 토글 · 9개 섹터명 · SEO · 광고 CMS
          </h1>
          <p className="text-xs text-[#545d68]">
            코드 수정 없이 서비스 문구, 빈약 페이지 비노출 토글, /about 사이트 안내, 네이버·구글 인증 메타, ads.txt, 애드센스 슬롯, 9개 섹터명을 실시간 관리합니다.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="restore-tab-defaults-btn"
            onClick={handleRestoreCurrentTabDefaults}
            className="rounded border border-[#c7cdd6] bg-white px-3 py-2 text-xs font-bold text-[#1c2128] hover:border-[#1c2128]"
          >
            이 탭 기본값 복원
          </button>
          <button
            type="button"
            data-testid="save-texts-btn"
            disabled={saving}
            onClick={handleSave}
            className="rounded bg-[#1e3a5f] px-4 py-2 text-xs font-bold text-white hover:bg-[#162d4b] disabled:opacity-50"
          >
            {saving ? '저장 중...' : '전체 변경사항 저장'}
          </button>
        </div>
      </div>

      {message && (
        <div
          data-testid="texts-save-feedback"
          className={`rounded border border-[#e5e8ec] border-l-2 bg-white px-4 py-3 text-xs font-semibold ${
            message.type === 'ok'
              ? 'border-l-[#1f8a5b] text-[#1f8a5b]'
              : 'border-l-[#c83e4d] text-[#c83e4d]'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Tab Group Selector */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#e5e8ec] pb-3">
        {SITE_TEXT_TAB_GROUPS.map((g) => (
          <button
            key={g.id}
            type="button"
            data-text-tab={g.id}
            onClick={() => setActiveGroup(g.id)}
            className={`rounded border px-3 py-1.5 text-xs font-bold transition-colors duration-150 ${
              activeGroup === g.id
                ? 'border-[#1e3a5f] bg-[#1e3a5f] text-white'
                : 'border-[#e5e8ec] bg-white text-[#545d68] hover:border-[#c7cdd6] hover:text-[#1c2128]'
            }`}
          >
            {g.label}
          </button>
        ))}
        <button
          type="button"
          data-text-tab="sectors"
          onClick={() => setActiveGroup('sectors')}
          className={`rounded border px-3 py-1.5 text-xs font-bold transition-colors duration-150 ${
            activeGroup === 'sectors'
              ? 'border-[#1e3a5f] bg-[#1e3a5f] text-white'
              : 'border-[#e5e8ec] bg-white text-[#545d68] hover:border-[#c7cdd6] hover:text-[#1c2128]'
          }`}
        >
          9개 섹터 표시명
        </button>
      </div>

      {/* Form Content */}
      <section className="rounded border border-[#e5e8ec] bg-white p-6">
        {activeGroup === 'sectors' ? (
          <div className="space-y-4">
            <p className="text-xs text-[#545d68]">
              9개 고정 섹터 코드(거시·세상의 흐름 포함)와 시그니처 컬러는 유지되며, 화면에 표시되는 한국어 라벨만 자유롭게 변경됩니다.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {initialSectors.map((sec) => (
                <div key={sec.code} className="rounded border border-[#e5e8ec] p-3.5 text-xs">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 font-bold text-[#1c2128]">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: sec.colorHex }} />
                      <code className="font-mono-num">{sec.code}</code>
                      <span className="font-mono-num text-[11px] font-medium text-[#848d97]">{sec.colorHex}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSectorLabels((prev) => ({ ...prev, [sec.code]: sec.defaultLabel }))
                      }
                      className="text-[11px] text-[#545d68] hover:underline"
                    >
                      기본값 ({sec.defaultLabel})
                    </button>
                  </div>
                  <input
                    type="text"
                    data-sector-label-input={sec.code}
                    value={sectorLabels[sec.code] ?? sec.defaultLabel}
                    onChange={(e) =>
                      setSectorLabels((prev) => ({ ...prev, [sec.code]: e.target.value }))
                    }
                    className="w-full rounded border border-[#c7cdd6] bg-white px-3 py-2 text-sm font-semibold text-[#1c2128] focus:border-[#1e3a5f] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {activeDefs.map((def) => {
              const current = values[def.key] ?? def.defaultValue;
              return (
                <div key={def.key} className="rounded border border-[#e5e8ec] p-4 text-xs">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-[#1c2128]">{def.label}</span>{' '}
                      <code className="font-mono-num rounded bg-[#f2f4f7] px-1.5 py-0.5 text-[10px] text-[#545d68]">
                        {def.key}
                      </code>
                      <p className="mt-0.5 text-[11px] text-[#545d68]">{def.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreFieldDefault(def.key, def.defaultValue)}
                      className="rounded border border-[#c7cdd6] px-2 py-1 text-[11px] font-semibold text-[#545d68] hover:border-[#1c2128] hover:text-[#1c2128]"
                    >
                      기본값 복원
                    </button>
                  </div>

                  {def.valueType === 'boolean' ? (
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-2 font-bold text-[#1c2128]">
                      <input
                        type="checkbox"
                        data-site-text-input={def.key}
                        checked={current === 'true'}
                        onChange={(e) =>
                          setValues((prev) => ({
                            ...prev,
                            [def.key]: e.target.checked ? 'true' : 'false',
                          }))
                        }
                      />
                      {current === 'true' ? '활성화됨 (공개 화면에 표시)' : '비활성화됨 (완전 숨김)'}
                    </label>
                  ) : def.valueType === 'textarea' || def.valueType === 'html_slot' ? (
                    <textarea
                      rows={3}
                      data-site-text-input={def.key}
                      value={current}
                      onChange={(e) => setValues((prev) => ({ ...prev, [def.key]: e.target.value }))}
                      className="mt-1.5 w-full rounded border border-[#c7cdd6] bg-white px-3 py-2 text-xs leading-relaxed text-[#1c2128] focus:border-[#1e3a5f] focus:outline-none"
                    />
                  ) : (
                    <input
                      type="text"
                      data-site-text-input={def.key}
                      value={current}
                      onChange={(e) => setValues((prev) => ({ ...prev, [def.key]: e.target.value }))}
                      className="mt-1.5 w-full rounded border border-[#c7cdd6] bg-white px-3 py-2 text-sm font-medium text-[#1c2128] focus:border-[#1e3a5f] focus:outline-none"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
