import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ADSENSE_MIN_WARN_CHARS,
  ADSENSE_RECOMMENDED_MIN_CHARS,
  CHECKPOINT_STATUS_LABELS,
  countReadableChars,
  estimateReadingMinutes,
  hasMarkdownTableOrChart,
  IMPACT_DIRECTION_LABELS,
  MARKET_SCOPE_LABELS,
  SIGNAL_TYPE_LABELS,
  THESIS_STATUS_LABELS,
  type AdminBriefingCompanyTag,
  type CheckpointItem,
  type CheckpointStatus,
  type ContentStatus,
  type FollowupLogItem,
  type ImpactDirection,
  type MarketScope,
  type ResearchPack,
  type SectorCode,
  type SectorRecord,
  type SignalType,
  type ThesisStatus,
} from '@second-order/shared';
import type { AdSenseReadinessSnapshot } from '../../lib/admin-service.js';
import { renderSafeMarkdown } from '../../lib/markdown.js';
import { AiResearchAssistantPanel } from './AiResearchAssistantPanel.js';
import {
  ChartBuilderPanel,
  REPORT_SKELETON_TEMPLATE,
  TableBuilderPanel,
} from './MarkdownInsertTools.js';

export interface AdminBriefingRow {
  id: string;
  slug: string;
  status: ContentStatus;
  title: string;
  summary: string;
  bodyMarkdown: string;
  coverImageUrl: string;
  sectorCode: SectorCode;
  signalType: SignalType;
  marketScope: MarketScope;
  thesisStatus: ThesisStatus;
  confidencePct: number | null;
  biasNote: string;
  baseScenario: string;
  checkpoints: CheckpointItem[];
  followupLogs: FollowupLogItem[];
  researchPack: ResearchPack | null;
  sourceName: string;
  sourceUrl: string;
  sourceFactSummary: string;
  surfaceNews: string;
  hiddenMechanism: string;
  secondOrderImpact: string;
  counterScenario: string;
  nonObviousScore: number;
  editorNote: string;
  isPinned: boolean;
  createdBy: 'ai' | 'editor';
  publishedAt: string | null;
  createdAt: string;
  issueTitle: string;
  issueSummary: string;
  companyTags: AdminBriefingCompanyTag[];
  edges: Array<{
    companyId: string;
    impactDirection: ImpactDirection;
    rationale: string;
    manualOverride: boolean;
  }>;
}

export interface AdminCompanyOption {
  id: string;
  entityType: 'listed_stock' | 'contextual_entity';
  market: string;
  ticker: string | null;
  nameKo: string;
  nameEn?: string;
}

interface DraftEditorProps {
  initialBriefings: AdminBriefingRow[];
  sectors: SectorRecord[];
  companies: AdminCompanyOption[];
  initialReadiness: AdSenseReadinessSnapshot;
}

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function emptyDraft(): Omit<AdminBriefingRow, 'id' | 'slug' | 'createdAt' | 'publishedAt'> {
  return {
    status: 'draft',
    title: '',
    summary: '',
    bodyMarkdown: '',
    coverImageUrl: '',
    sectorCode: 'semiconductor_ai',
    signalType: 'contrarian',
    marketScope: 'US_KR',
    thesisStatus: 'watching',
    confidencePct: null,
    biasNote: '',
    baseScenario: '',
    checkpoints: [],
    followupLogs: [],
    researchPack: null,
    sourceName: '',
    sourceUrl: '',
    sourceFactSummary: '',
    surfaceNews: '',
    hiddenMechanism: '',
    secondOrderImpact: '',
    counterScenario: '',
    nonObviousScore: 4,
    editorNote: '',
    isPinned: false,
    createdBy: 'editor',
    issueTitle: '',
    issueSummary: '',
    companyTags: [],
    edges: [],
  };
}

function cloneRow(row: AdminBriefingRow): AdminBriefingRow {
  return {
    ...row,
    checkpoints: row.checkpoints.map((c) => ({ ...c })),
    followupLogs: row.followupLogs.map((l) => ({ ...l })),
    companyTags: row.companyTags.map((t) => ({ ...t })),
    edges: row.edges.map((e) => ({ ...e })),
  };
}

export function DraftEditor({
  initialBriefings,
  sectors,
  companies,
  initialReadiness,
}: DraftEditorProps) {
  const [hydrated, setHydrated] = useState(false);
  const [briefings, setBriefings] = useState<AdminBriefingRow[]>(initialBriefings);
  const [companyOptions, setCompanyOptions] = useState<AdminCompanyOption[]>(companies);
  const [companySearch, setCompanySearch] = useState('');
  const [companySearchResults, setCompanySearchResults] = useState<AdminCompanyOption[] | null>(null);
  const [statusFilter, setStatusFilter] = useState<ContentStatus | 'all'>('draft');
  const [openAccordions, setOpenAccordions] = useState({
    summary: false,
    scenario: false,
    thesis: false,
    companies: false,
  });
  const [selectedId, setSelectedId] = useState<string | 'NEW'>(
    initialBriefings.find((b) => b.status === 'draft')?.id ?? initialBriefings[0]?.id ?? 'NEW',
  );

  const selectedRow =
    selectedId === 'NEW' ? null : briefings.find((b) => b.id === selectedId) ?? null;

  const [form, setForm] = useState<AdminBriefingRow>(() =>
    selectedRow
      ? cloneRow(selectedRow)
      : { id: '', slug: '', createdAt: '', publishedAt: null, ...emptyDraft() },
  );

  const [viewMode, setViewMode] = useState<'edit' | 'split' | 'preview'>('split');
  const [activeTool, setActiveTool] = useState<'none' | 'table' | 'chart'>('none');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pendingShortPublish, setPendingShortPublish] = useState(false);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setHydrated(true);
  }, []);

  // Recompute live AdSense readiness metrics whenever briefings list updates
  const readiness = useMemo<AdSenseReadinessSnapshot>(() => {
    const published = briefings.filter((b) => b.status === 'published');
    let qualifiedLongFormCount = 0;
    let withVisualsCount = 0;
    for (const b of published) {
      if (countReadableChars(b.bodyMarkdown) >= ADSENSE_RECOMMENDED_MIN_CHARS) {
        qualifiedLongFormCount++;
      }
      const { hasTable, hasChart } = hasMarkdownTableOrChart(b.bodyMarkdown);
      if (hasTable || hasChart) {
        withVisualsCount++;
      }
    }
    return {
      ...initialReadiness,
      publishedCount: published.length,
      qualifiedLongFormCount,
      withVisualsCount,
    };
  }, [briefings, initialReadiness]);

  const readableChars = useMemo(() => countReadableChars(form.bodyMarkdown), [form.bodyMarkdown]);
  const readingMinutes = useMemo(() => estimateReadingMinutes(readableChars), [readableChars]);
  const previewRendered = useMemo(
    () => (viewMode === 'edit' ? null : renderSafeMarkdown(form.bodyMarkdown)),
    [form.bodyMarkdown, viewMode],
  );

  const companyById = useMemo(
    () => new Map(companyOptions.map((c) => [c.id, c])),
    [companyOptions],
  );

  const filteredList = briefings.filter(
    (b) => statusFilter === 'all' || b.status === statusFilter,
  );

  const insertAtCursor = (snippet: string) => {
    const el = bodyTextareaRef.current;
    if (!el) {
      setForm((prev) => ({
        ...prev,
        bodyMarkdown: prev.bodyMarkdown ? `${prev.bodyMarkdown}\n${snippet}` : snippet.trimStart(),
      }));
      return;
    }
    const start = el.selectionStart ?? form.bodyMarkdown.length;
    const end = el.selectionEnd ?? start;
    setForm((prev) => {
      const nextBody = `${prev.bodyMarkdown.slice(0, start)}${snippet}${prev.bodyMarkdown.slice(end)}`;
      return { ...prev, bodyMarkdown: nextBody };
    });
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const searchCompanies = async (q: string) => {
    setCompanySearch(q);
    if (!q.trim()) {
      setCompanySearchResults(null);
      return;
    }
    try {
      const res = await fetch(`/api/admin/companies?q=${encodeURIComponent(q.trim())}&limit=50`);
      if (!res.ok) return;
      const json = (await res.json()) as { companies?: AdminCompanyOption[] };
      if (Array.isArray(json.companies)) {
        setCompanySearchResults(json.companies);
        if (json.companies.length > 0) {
          setCompanyOptions((prev) => {
            const map = new Map(prev.map((c) => [c.id, c]));
            for (const c of json.companies!) map.set(c.id, c);
            return Array.from(map.values());
          });
        }
      }
    } catch {
      // ignore transient search errors
    }
  };

  const selectItem = (item: AdminBriefingRow) => {
    setSelectedId(item.id);
    setForm(cloneRow(item));
    setActiveTool('none');
    setPendingShortPublish(false);
    setOpenAccordions({ summary: false, scenario: false, thesis: false, companies: false });
    setMessage(null);
  };

  const startNewBriefing = () => {
    setSelectedId('NEW');
    setForm({ id: '', slug: '', createdAt: '', publishedAt: null, ...emptyDraft() });
    setActiveTool('none');
    setPendingShortPublish(false);
    setOpenAccordions({ summary: false, scenario: false, thesis: false, companies: false });
    setMessage(null);
  };

  const handleImageUpload = async (file: File) => {
    setUploadingImage(true);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      insertAtCursor(`\n![이미지 설명](${json.url})\n`);
      setMessage({ type: 'ok', text: '이미지가 업로드되어 본문에 삽입되었습니다.' });
    } catch (err) {
      setMessage({ type: 'err', text: `이미지 업로드 실패: ${(err as Error).message}` });
    } finally {
      setUploadingImage(false);
    }
  };

  const executeSave = async (targetStatus: ContentStatus) => {
    setPendingShortPublish(false);
    setSaving(true);
    setMessage(null);
    try {
      const cleanedCheckpoints = form.checkpoints
        .filter((c) => c.label.trim().length > 0)
        .map((c) => ({ ...c, label: c.label.trim(), note: c.note.trim() }));
      const cleanedFollowupLogs = form.followupLogs
        .filter((l) => l.note.trim().length > 0)
        .map((l) => ({
          date: l.date.trim() || todayYmd(),
          tag: l.tag.trim(),
          note: l.note.trim(),
        }));

      const payload = {
        title: form.title,
        sectorCode: form.sectorCode,
        bodyMarkdown: form.bodyMarkdown,
        summary: form.summary,
        coverImageUrl: form.coverImageUrl,
        signalType: form.signalType,
        marketScope: form.marketScope,
        thesisStatus: form.thesisStatus,
        confidencePct: form.confidencePct,
        biasNote: form.biasNote,
        baseScenario: form.baseScenario,
        checkpoints: cleanedCheckpoints,
        followupLogs: cleanedFollowupLogs,
        sourceName: form.sourceName,
        sourceUrl: form.sourceUrl,
        sourceFactSummary: form.sourceFactSummary,
        surfaceNews: form.surfaceNews,
        hiddenMechanism: form.hiddenMechanism,
        secondOrderImpact: form.secondOrderImpact,
        counterScenario: form.counterScenario,
        nonObviousScore: Number(form.nonObviousScore),
        editorNote: form.editorNote,
        isPinned: form.isPinned,
        status: targetStatus,
        issueTitle: form.issueTitle || form.title,
        issueSummary: form.issueSummary || form.hiddenMechanism || form.summary,
        companyTags: form.companyTags,
        edges: form.edges
          .filter((e) => e.companyId && e.rationale.trim())
          .map((e) => ({
            companyId: e.companyId,
            impactDirection: e.impactDirection,
            rationale: e.rationale.trim(),
          })),
      };

      const isCreate = selectedId === 'NEW';
      const endpoint = isCreate
        ? '/api/admin/briefings'
        : `/api/admin/briefings/${encodeURIComponent(selectedId)}`;
      const res = await fetch(endpoint, {
        method: isCreate ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        id?: string;
        slug?: string;
        status?: ContentStatus;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }

      const nextRow: AdminBriefingRow = {
        ...cloneRow(form),
        checkpoints: cleanedCheckpoints,
        followupLogs: cleanedFollowupLogs,
        id: json.id ?? form.id,
        slug: json.slug ?? form.slug,
        status: targetStatus,
        publishedAt:
          targetStatus === 'published'
            ? form.publishedAt || new Date().toISOString()
            : form.publishedAt,
        createdAt: form.createdAt || new Date().toISOString(),
      };

      if (isCreate) {
        setBriefings((prev) => [
          nextRow,
          ...prev.map((b) => (nextRow.isPinned && b.isPinned ? { ...b, isPinned: false } : b)),
        ]);
        setSelectedId(nextRow.id);
        setForm(nextRow);
      } else {
        setBriefings((prev) =>
          prev.map((b) => {
            if (b.id === nextRow.id) return nextRow;
            if (nextRow.isPinned && b.isPinned) return { ...b, isPinned: false };
            return b;
          }),
        );
        setForm(nextRow);
      }

      setMessage({
        type: 'ok',
        text:
          targetStatus === 'published'
            ? '발행 완료! 홈 섹터 도넛과 통합 리포트 피드에 즉시 반영되었습니다.'
            : targetStatus === 'archived'
              ? '비공개 보관 처리되었습니다.'
              : '초안으로 저장되었습니다.',
      });
    } catch (err) {
      setMessage({ type: 'err', text: `저장 실패: ${(err as Error).message}` });
    } finally {
      setSaving(false);
    }
  };

  const handleRequestPublish = () => {
    if (form.title.trim().length < 2) {
      setMessage({ type: 'err', text: '발행하려면 제목을 2자 이상 입력해 주세요.' });
      return;
    }
    if (readableChars < ADSENSE_MIN_WARN_CHARS) {
      setPendingShortPublish(true);
      return;
    }
    void executeSave('published');
  };

  const handleDelete = async () => {
    if (selectedId === 'NEW') return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/briefings/${encodeURIComponent(selectedId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const remaining = briefings.filter((b) => b.id !== selectedId);
      setBriefings(remaining);
      if (remaining[0]) {
        selectItem(remaining[0]);
      } else {
        startNewBriefing();
      }
      setMessage({ type: 'ok', text: '글이 삭제되었으며 공개 페이지 캐시가 갱신되었습니다.' });
    } catch (err) {
      setMessage({ type: 'err', text: `삭제 실패: ${(err as Error).message}` });
    } finally {
      setSaving(false);
    }
  };

  const toggleCompanyTag = (companyId: string) => {
    setForm((prev) => {
      const exists = prev.companyTags.some((t) => t.companyId === companyId);
      if (exists) {
        return { ...prev, companyTags: prev.companyTags.filter((t) => t.companyId !== companyId) };
      }
      return {
        ...prev,
        companyTags: [...prev.companyTags, { companyId, impactDirection: 'watch' }],
      };
    });
  };

  const addEdgeRow = () => {
    const defaultComp = companyOptions[0]?.id ?? '';
    setForm((prev) => ({
      ...prev,
      edges: [
        ...prev.edges,
        { companyId: defaultComp, impactDirection: 'benefit', rationale: '', manualOverride: false },
      ],
    }));
  };

  const readinessPct = Math.min(
    100,
    Math.round((readiness.qualifiedLongFormCount / readiness.targetPostCount) * 100),
  );

  const visibleCompanyPicker = companySearch.trim()
    ? companySearchResults ??
      companyOptions.filter((c) => {
        const q = companySearch.trim().toLowerCase();
        return (
          c.nameKo.toLowerCase().includes(q) ||
          (c.nameEn ?? '').toLowerCase().includes(q) ||
          (c.ticker ?? '').toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q)
        );
      })
    : companyOptions.slice(0, 24);

  return (
    <div
      data-testid="draft-editor"
      data-hydrated={hydrated ? 'true' : 'false'}
      className="space-y-5"
    >
      {/* 1. AdSense Readiness Dashboard Bar */}
      <section
        data-testid="adsense-readiness-bar"
        className="rounded border border-[#e5e8ec] bg-white p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-extrabold text-[#1c2128]">애드센스 신청 준비도 계기판</h1>
            <span className="rounded bg-[#f2f4f7] px-2 py-0.5 text-[11px] font-semibold text-[#545d68]">
              실측 기준 · 목표 1,500자+ {readiness.targetPostCount}편
            </span>
          </div>
          <a
            href="/admin/texts"
            className="text-xs font-semibold text-[#1e3a5f] underline underline-offset-4"
          >
            토글·안내·SEO 설정 열기
          </a>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded border border-[#e5e8ec] bg-[#fafafb] p-3">
            <div className="text-[11px] font-semibold text-[#545d68]">
              1,500자+ 직접 작성 발행 글
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base font-extrabold text-[#1c2128]">
                <span data-testid="readiness-longform-count" className="font-mono-num">
                  {readiness.qualifiedLongFormCount}
                </span>{' '}
                / <span className="font-mono-num">{readiness.targetPostCount}</span>편
              </span>
              <span className="font-mono-num text-[11px] font-semibold text-[#1e3a5f]">
                {readinessPct}%
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-[#e5e8ec]">
              <div className="h-full bg-[#2b5ce6]" style={{ width: `${readinessPct}%` }} />
            </div>
          </div>

          <div className="rounded border border-[#e5e8ec] bg-[#fafafb] p-3">
            <div className="text-[11px] font-semibold text-[#545d68]">
              비교표 또는 인라인 그래프 포함
            </div>
            <div className="mt-1 text-base font-extrabold text-[#1c2128]">
              <span data-testid="readiness-visuals-count" className="font-mono-num">
                {readiness.withVisualsCount}
              </span>
              편{' '}
              <span className="text-xs font-normal text-[#848d97]">
                (전체 발행 <span className="font-mono-num">{readiness.publishedCount}</span>편)
              </span>
            </div>
          </div>

          <div className="rounded border border-[#e5e8ec] bg-[#fafafb] p-3">
            <div className="text-[11px] font-semibold text-[#545d68]">
              빈약 페이지 비노출 (지도·종목·칼럼)
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span
                data-testid="readiness-thinpages-status"
                className={`inline-flex items-center gap-1.5 text-sm font-extrabold ${
                  readiness.thinPagesHidden ? 'text-[#1f8a5b]' : 'text-[#b66e12]'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: readiness.thinPagesHidden ? '#1f8a5b' : '#b66e12',
                  }}
                />
                {readiness.thinPagesHidden ? '안전 ON' : '주의'}
              </span>
            </div>
            {!readiness.thinPagesHidden && (
              <div className="mt-0.5 text-[11px] text-[#b66e12]">
                활성: {readiness.enabledThinPages.join(', ')}
              </div>
            )}
          </div>

          <div className="rounded border border-[#e5e8ec] bg-[#fafafb] p-3">
            <div className="text-[11px] font-semibold text-[#545d68]">기본 인프라 점검</div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
              <span className={readiness.infra.hasAboutBody ? 'text-[#1f8a5b]' : 'text-[#c83e4d]'}>
                {readiness.infra.hasAboutBody ? '✓' : '✗'} /about
              </span>
              <span
                className={readiness.infra.hasContactEmail ? 'text-[#1f8a5b]' : 'text-[#b66e12]'}
              >
                {readiness.infra.hasContactEmail ? '✓' : '!'} 문의 이메일
              </span>
              <span className={readiness.infra.hasDisclaimer ? 'text-[#1f8a5b]' : 'text-[#c83e4d]'}>
                {readiness.infra.hasDisclaimer ? '✓' : '✗'} 면책·/privacy
              </span>
              <span className="text-[#1f8a5b]">✓ sitemap·robots·rss</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Studio Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Queue + Read-Only AI Research Assistant Panel */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#1c2128]">글 목록 · AI 글감함</h2>
            <button
              type="button"
              data-testid="new-briefing-btn"
              onClick={startNewBriefing}
              className="rounded bg-[#1e3a5f] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#162d4b]"
            >
              + 새 글 직접 쓰기
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1 rounded border border-[#e5e8ec] bg-[#f2f4f7] p-1 text-xs">
            {(
              [
                { v: 'draft', l: `초안 (${briefings.filter((b) => b.status === 'draft').length})` },
                {
                  v: 'published',
                  l: `발행 (${briefings.filter((b) => b.status === 'published').length})`,
                },
                {
                  v: 'archived',
                  l: `보관 (${briefings.filter((b) => b.status === 'archived').length})`,
                },
                { v: 'all', l: '전체' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.v}
                type="button"
                data-status-tab={tab.v}
                onClick={() => setStatusFilter(tab.v)}
                className={`rounded border py-1.5 font-semibold ${
                  statusFilter === tab.v
                    ? 'border-[#c7cdd6] bg-white text-[#1c2128]'
                    : 'border-transparent text-[#545d68]'
                }`}
              >
                {tab.l}
              </button>
            ))}
          </div>

          <div className="max-h-[340px] space-y-2 overflow-y-auto pr-0.5">
            {filteredList.length === 0 ? (
              <div className="rounded border border-dashed border-[#c7cdd6] bg-white p-5 text-center text-xs text-[#545d68]">
                해당 상태의 글이 없습니다.
              </div>
            ) : (
              filteredList.map((item) => {
                const chars = countReadableChars(item.bodyMarkdown);
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-draft-item={item.id}
                    onClick={() => selectItem(item)}
                    className={`w-full rounded border p-3 text-left transition-colors duration-150 ${
                      selectedId === item.id
                        ? 'border-[#2b5ce6] border-l-2 bg-white'
                        : 'border-[#e5e8ec] bg-white hover:border-[#c7cdd6]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                      <span className="rounded bg-[#f2f4f7] px-1.5 py-0.5 font-semibold text-[#1c2128]">
                        {item.createdBy === 'ai' ? 'AI 글감' : '직접 작성'} ·{' '}
                        <span className="font-mono-num">{chars}</span>자
                      </span>
                      <span className="text-[#545d68]">
                        {THESIS_STATUS_LABELS[item.thesisStatus]}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs font-bold leading-snug text-[#1c2128]">
                      {item.title}
                    </div>
                    <div className="mt-1 text-[11px] text-[#848d97]">
                      {MARKET_SCOPE_LABELS[item.marketScope]}
                      {item.sourceName ? ` · ${item.sourceName}` : ''}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Read-only AI Research Assistant Panel (visible whenever selected draft has researchPack) */}
          {form.researchPack && (
            <AiResearchAssistantPanel
              pack={form.researchPack}
              sourceName={form.sourceName}
              sourceUrl={form.sourceUrl}
              onApplyTitle={(title) => setForm((prev) => ({ ...prev, title }))}
              onImportComparisonTable={(gfmTable) => {
                insertAtCursor(gfmTable);
                setMessage({
                  type: 'ok',
                  text: '검증된 기업 비교표 초안을 본문에 삽입했습니다. 직접 검토·수정해 주세요.',
                });
              }}
              onImportCausalSummary={(pack) => {
                setForm((prev) => ({
                  ...prev,
                  sourceFactSummary: pack.sourceFactSummary || prev.sourceFactSummary,
                  surfaceNews: pack.draftCausalSummary?.surfaceNews || prev.surfaceNews,
                  hiddenMechanism: pack.draftCausalSummary?.hiddenMechanism || prev.hiddenMechanism,
                  secondOrderImpact:
                    pack.draftCausalSummary?.secondOrderImpact || prev.secondOrderImpact,
                  counterScenario: pack.draftCausalSummary?.counterScenario || prev.counterScenario,
                  baseScenario:
                    prev.baseScenario || pack.draftCausalSummary?.secondOrderImpact || '',
                }));
                setOpenAccordions((prev) => ({ ...prev, summary: true, scenario: true }));
                setMessage({
                  type: 'ok',
                  text: '참고용 3줄 요약·반대 시나리오를 선택 입력 칸(1·2번 아코디언)에 불러왔습니다. 본인 문체로 전면수정해 주세요.',
                });
              }}
              onImportCheckpoints={(candidates) => {
                setForm((prev) => {
                  const existingLabels = new Set(prev.checkpoints.map((c) => c.label));
                  const additions: CheckpointItem[] = candidates
                    .filter((label) => !existingLabels.has(label))
                    .map((label) => ({ label, status: 'watch', note: '' }));
                  return { ...prev, checkpoints: [...prev.checkpoints, ...additions] };
                });
                setOpenAccordions((prev) => ({ ...prev, scenario: true }));
                setMessage({
                  type: 'ok',
                  text: '체크포인트 후보를 신호등 목록(2번 아코디언)에 추가했습니다.',
                });
              }}
              onImportCompanies={(verifiedCompanies) => {
                setCompanyOptions((prev) => {
                  const map = new Map(prev.map((c) => [c.id, c]));
                  for (const vc of verifiedCompanies) {
                    if (!map.has(vc.companyId)) {
                      map.set(vc.companyId, {
                        id: vc.companyId,
                        entityType: vc.entityType,
                        market: vc.market,
                        ticker: vc.ticker ?? null,
                        nameKo: vc.nameKo,
                      });
                    }
                  }
                  return Array.from(map.values());
                });
                setForm((prev) => {
                  const map = new Map(prev.companyTags.map((t) => [t.companyId, t]));
                  for (const vc of verifiedCompanies) {
                    map.set(vc.companyId, {
                      companyId: vc.companyId,
                      impactDirection: vc.impactDirection,
                    });
                  }
                  return { ...prev, companyTags: Array.from(map.values()) };
                });
                setOpenAccordions((prev) => ({ ...prev, companies: true }));
                setMessage({
                  type: 'ok',
                  text: `검증 종목 ${verifiedCompanies.length}개를 종목 태그(4번 아코디언)에 적용했습니다.`,
                });
              }}
            />
          )}
        </aside>

        {/* Right Column: Human Authoring Canvas + Live Preview + Optional Accordions */}
        <section className="rounded border border-[#e5e8ec] bg-white p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e8ec] pb-4">
            <div>
              <h2 className="text-base font-extrabold text-[#1c2128]">
                {selectedId === 'NEW'
                  ? '새 리포트 직접 작성 (빈 캔버스)'
                  : `통합 리포트 편집 (${form.status})`}
              </h2>
              <p className="mt-0.5 text-[11px] text-[#545d68]">
                필수 입력은 <strong>제목 · 섹터 · 본문</strong> 3개뿐입니다. 나머지는 필요할 때만 아래 선택 칸을 열어 채우세요.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedId !== 'NEW' && (
                <button
                  type="button"
                  data-testid="delete-briefing-btn"
                  disabled={saving}
                  onClick={handleDelete}
                  className="rounded border border-[#c83e4d] bg-white px-2.5 py-1.5 text-xs font-bold text-[#c83e4d] hover:bg-[#fafafb] disabled:opacity-50"
                >
                  삭제
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => executeSave('draft')}
                className="rounded border border-[#c7cdd6] bg-white px-3 py-1.5 text-xs font-bold text-[#1c2128] hover:border-[#1c2128] disabled:opacity-50"
              >
                임시저장
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => executeSave('archived')}
                className="rounded border border-[#b66e12] bg-white px-3 py-1.5 text-xs font-bold text-[#b66e12] hover:bg-[#f2f4f7] disabled:opacity-50"
              >
                비공개 보관
              </button>
              <button
                type="button"
                data-testid="publish-briefing-btn"
                disabled={saving}
                onClick={handleRequestPublish}
                className="rounded bg-[#1f8a5b] px-4 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                {saving ? '처리 중...' : '발행하기'}
              </button>
            </div>
          </div>

          {/* Soft Warning Confirmation Dialog (< 1,200 readable chars) */}
          {pendingShortPublish && (
            <div
              role="alertdialog"
              aria-modal="true"
              data-testid="short-publish-warning-modal"
              className="mb-4 rounded border-2 border-[#b66e12] bg-[#fafafb] p-4 text-xs"
            >
              <div className="font-extrabold text-[#b66e12]">
                애드센스 분량 경고 (1,200자 미만)
              </div>
              <p className="mt-1.5 leading-relaxed text-[#1c2128]">
                현재 본문이 <strong className="font-mono-num">{readableChars}</strong>자입니다.
                1,200자 미만 글은 애드센스 &lsquo;가치 낮은 콘텐츠&rsquo; 반려 위험이 높습니다.
                그래도 발행할까요?
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingShortPublish(false)}
                  className="rounded border border-[#c7cdd6] bg-white px-3 py-1.5 font-bold text-[#1c2128]"
                >
                  돌아가서 보완하기
                </button>
                <button
                  type="button"
                  data-testid="confirm-short-publish-btn"
                  onClick={() => executeSave('published')}
                  className="rounded bg-[#b66e12] px-3 py-1.5 font-bold text-white hover:opacity-90"
                >
                  경고 감수하고 발행
                </button>
              </div>
            </div>
          )}

          {message && (
            <div
              data-testid="draft-save-feedback"
              className={`mb-4 rounded border border-[#e5e8ec] border-l-2 bg-[#fafafb] px-4 py-3 text-xs font-semibold ${
                message.type === 'ok'
                  ? 'border-l-[#1f8a5b] text-[#1f8a5b]'
                  : 'border-l-[#c83e4d] text-[#c83e4d]'
              }`}
            >
              {message.text}
            </div>
          )}

          {/* Required 3 Fields: Title, Sector, Markdown Body */}
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-8">
                <label className="mb-1 block font-bold text-[#1c2128]">
                  제목 <span className="text-[#c83e4d]">*</span>
                </label>
                <input
                  type="text"
                  data-testid="briefing-title-input"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded border border-[#c7cdd6] px-3 py-2 text-sm font-semibold text-[#1c2128]"
                  placeholder="검색 밸류체인·이슈 키워드 — 내 반전 관점"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="mb-1 block font-bold text-[#1c2128]">
                  섹터 (도넛 직결) <span className="text-[#c83e4d]">*</span>
                </label>
                <select
                  data-testid="briefing-sector-select"
                  value={form.sectorCode}
                  onChange={(e) => setForm({ ...form, sectorCode: e.target.value as SectorCode })}
                  className="w-full rounded border border-[#c7cdd6] px-2.5 py-2 text-sm font-semibold"
                >
                  {sectors.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.displayLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Editor Toolbar + View Switcher + Live Character Count Gauge */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#e5e8ec] bg-[#fafafb] px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="insert-skeleton-btn"
                    onClick={() => insertAtCursor(REPORT_SKELETON_TEMPLATE)}
                    className="rounded border border-[#c7cdd6] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1c2128] hover:border-[#1c2128]"
                  >
                    + 글 뼈대 채우기
                  </button>
                  <button
                    type="button"
                    data-testid="open-table-builder-btn"
                    onClick={() => setActiveTool((prev) => (prev === 'table' ? 'none' : 'table'))}
                    className={`rounded border px-2.5 py-1 text-[11px] font-bold ${
                      activeTool === 'table'
                        ? 'border-[#1e3a5f] bg-[#1e3a5f] text-white'
                        : 'border-[#c7cdd6] bg-white text-[#1c2128] hover:border-[#1c2128]'
                    }`}
                  >
                    + 표 만들기
                  </button>
                  <button
                    type="button"
                    data-testid="open-chart-builder-btn"
                    onClick={() => setActiveTool((prev) => (prev === 'chart' ? 'none' : 'chart'))}
                    className={`rounded border px-2.5 py-1 text-[11px] font-bold ${
                      activeTool === 'chart'
                        ? 'border-[#1e3a5f] bg-[#1e3a5f] text-white'
                        : 'border-[#c7cdd6] bg-white text-[#1c2128] hover:border-[#1c2128]'
                    }`}
                  >
                    + 그래프 만들기
                  </button>
                  <label className="cursor-pointer rounded border border-[#c7cdd6] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1c2128] hover:border-[#1c2128]">
                    {uploadingImage ? '업로드 중...' : '이미지 첨부'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      disabled={uploadingImage}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleImageUpload(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                <div className="inline-flex rounded border border-[#e5e8ec] bg-white p-0.5 text-[11px]">
                  {(
                    [
                      { id: 'edit', label: '편집' },
                      { id: 'split', label: '분할 미리보기' },
                      { id: 'preview', label: '미리보기' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setViewMode(m.id)}
                      className={`rounded px-2 py-0.5 font-semibold ${
                        viewMode === m.id
                          ? 'bg-[#1c2128] text-white'
                          : 'text-[#545d68] hover:text-[#1c2128]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeTool === 'table' && (
                <TableBuilderPanel
                  onInsert={insertAtCursor}
                  onClose={() => setActiveTool('none')}
                />
              )}

              {activeTool === 'chart' && (
                <ChartBuilderPanel
                  onInsert={insertAtCursor}
                  onClose={() => setActiveTool('none')}
                />
              )}

              {/* Live Character Gauge */}
              <div
                data-testid="live-char-count"
                className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <span
                  className={`font-bold ${
                    readableChars >= ADSENSE_RECOMMENDED_MIN_CHARS
                      ? 'text-[#1f8a5b]'
                      : readableChars >= ADSENSE_MIN_WARN_CHARS
                        ? 'text-[#1c2128]'
                        : 'text-[#b66e12]'
                  }`}
                >
                  순수 본문 <span className="font-mono-num">{readableChars}</span>자{' '}
                  {readableChars < ADSENSE_MIN_WARN_CHARS
                    ? '(1,200자 미만 — 발행 시 경고)'
                    : readableChars >= ADSENSE_RECOMMENDED_MIN_CHARS
                      ? '(애드센스 권장 구간 충족)'
                      : '(권장 1,500자까지 조금 더 보완 권장)'}
                </span>
                <span className="text-[#545d68]">
                  권장 1,500~2,500자 · 예상 읽기 약{' '}
                  <span className="font-mono-num font-semibold">{readingMinutes}</span>분
                </span>
              </div>

              {/* Markdown Canvas & Live Preview */}
              <div
                className={
                  viewMode === 'split'
                    ? 'grid grid-cols-1 gap-4 xl:grid-cols-2'
                    : 'grid grid-cols-1'
                }
              >
                {viewMode !== 'preview' && (
                  <div>
                    <label className="sr-only" htmlFor="briefing-body-textarea">
                      본문 마크다운
                    </label>
                    <textarea
                      id="briefing-body-textarea"
                      ref={bodyTextareaRef}
                      data-testid="briefing-body-input"
                      rows={20}
                      value={form.bodyMarkdown}
                      onChange={(e) => setForm({ ...form, bodyMarkdown: e.target.value })}
                      placeholder="빈 캔버스에서 나만의 관점과 밸류체인 비교를 직접 작성하세요. 상단 버튼으로 글 뼈대·표·인라인 그래프를 손쉽게 넣을 수 있습니다."
                      className="w-full rounded border border-[#c7cdd6] bg-white p-3.5 text-[13px] leading-[1.7] text-[#1c2128] focus:border-[#1e3a5f] focus:outline-none"
                    />
                  </div>
                )}

                {viewMode !== 'edit' && (
                  <div
                    data-testid="live-markdown-preview"
                    className="max-h-[540px] overflow-y-auto rounded border border-[#e5e8ec] bg-[#fafafb] p-4"
                  >
                    <div className="mb-2 border-b border-[#e5e8ec] pb-1.5 text-[11px] font-bold text-[#848d97]">
                      실시간 렌더링 미리보기 (비교표 · 인라인 그래프 즉시 확인)
                    </div>
                    {previewRendered?.html ? (
                      <div
                        className="editorial-prose"
                        dangerouslySetInnerHTML={{ __html: previewRendered.html }}
                      />
                    ) : (
                      <p className="py-6 text-xs text-[#848d97]">
                        본문을 작성하거나 위 툴바에서 표·그래프를 삽입하면 이곳에 즉시 렌더링됩니다.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Optional Accordion 1: Summary, Market Scope, Source, 3-Step Summary */}
            <details
              data-testid="accordion-summary"
              open={openAccordions.summary}
              onToggle={(e) => {
                const isOpen = e.currentTarget.open;
                setOpenAccordions((prev) =>
                  prev.summary === isOpen ? prev : { ...prev, summary: isOpen },
                );
              }}
              className="rounded border border-[#e5e8ec] bg-[#fafafb] p-3.5"
            >
              <summary className="cursor-pointer font-bold text-[#1c2128]">
                1. 요약 · 시장 범위 · 출처 · 3줄 인과 (선택 — 비워도 발행 가능)
              </summary>
              <div className="mt-3.5 space-y-3">
                <div>
                  <label className="mb-1 block font-semibold text-[#545d68]">
                    홈 피드 2~3줄 핵심 요약 (비워두면 본문 앞부분 자동 발췌)
                  </label>
                  <textarea
                    rows={2}
                    data-testid="briefing-summary-input"
                    value={form.summary}
                    onChange={(e) => setForm({ ...form, summary: e.target.value })}
                    className="w-full rounded border border-[#c7cdd6] bg-white px-3 py-2"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-semibold text-[#545d68]">시장 범위</label>
                    <select
                      data-testid="briefing-market-select"
                      value={form.marketScope}
                      onChange={(e) =>
                        setForm({ ...form, marketScope: e.target.value as MarketScope })
                      }
                      className="w-full rounded border border-[#c7cdd6] bg-white px-2.5 py-2"
                    >
                      {Object.entries(MARKET_SCOPE_LABELS).map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#545d68]">시그널 유형</label>
                    <select
                      value={form.signalType}
                      onChange={(e) =>
                        setForm({ ...form, signalType: e.target.value as SignalType })
                      }
                      className="w-full rounded border border-[#c7cdd6] bg-white px-2.5 py-2"
                    >
                      {Object.entries(SIGNAL_TYPE_LABELS).map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#545d68]">
                      대표 썸네일 URL (선택)
                    </label>
                    <input
                      type="text"
                      value={form.coverImageUrl}
                      onChange={(e) => setForm({ ...form, coverImageUrl: e.target.value })}
                      placeholder="/api/media/... 또는 https://..."
                      className="w-full rounded border border-[#c7cdd6] bg-white px-2.5 py-2"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-[#545d68]">
                      출처 언론사/공시 기관 (선택)
                    </label>
                    <input
                      type="text"
                      value={form.sourceName}
                      onChange={(e) => setForm({ ...form, sourceName: e.target.value })}
                      placeholder="예: Reuters, SEC EDGAR, OpenDART"
                      className="w-full rounded border border-[#c7cdd6] bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#545d68]">
                      원문 URL (선택)
                    </label>
                    <input
                      type="url"
                      value={form.sourceUrl}
                      onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
                      placeholder="https://... (거시 고찰 글은 비워두세요)"
                      className="w-full rounded border border-[#c7cdd6] bg-white px-3 py-2"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[#545d68]">원문 사실 요약</label>
                  <textarea
                    rows={2}
                    value={form.sourceFactSummary}
                    onChange={(e) => setForm({ ...form, sourceFactSummary: e.target.value })}
                    className="w-full rounded border border-[#c7cdd6] bg-white px-3 py-2"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-semibold text-[#545d68]">
                      1단계 표면 뉴스
                    </label>
                    <textarea
                      rows={3}
                      value={form.surfaceNews}
                      onChange={(e) => setForm({ ...form, surfaceNews: e.target.value })}
                      className="w-full rounded border border-[#c7cdd6] border-t-2 border-t-[#848d97] bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#2b5ce6]">
                      2단계 이면 원인
                    </label>
                    <textarea
                      rows={3}
                      value={form.hiddenMechanism}
                      onChange={(e) => setForm({ ...form, hiddenMechanism: e.target.value })}
                      className="w-full rounded border border-[#c7cdd6] border-t-2 border-t-[#2b5ce6] bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#1f8a5b]">
                      3단계 2차 영향
                    </label>
                    <textarea
                      rows={3}
                      value={form.secondOrderImpact}
                      onChange={(e) => setForm({ ...form, secondOrderImpact: e.target.value })}
                      className="w-full rounded border border-[#c7cdd6] border-t-2 border-t-[#1f8a5b] bg-white px-2.5 py-1.5"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-[#545d68]">에디터 메모</label>
                    <input
                      type="text"
                      value={form.editorNote}
                      onChange={(e) => setForm({ ...form, editorNote: e.target.value })}
                      className="w-full rounded border border-[#c7cdd6] bg-white px-3 py-2"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 font-semibold text-[#1c2128]">
                      <input
                        type="checkbox"
                        checked={form.isPinned}
                        onChange={(e) => setForm({ ...form, isPinned: e.target.checked })}
                      />
                      홈 피드 최상단에 고정
                    </label>
                  </div>
                </div>
              </div>
            </details>

            {/* Optional Accordion 2: Scenario Flip, Bias Confession, Traffic-Light Checkpoints */}
            <details
              data-testid="accordion-scenario"
              open={openAccordions.scenario}
              onToggle={(e) => {
                const isOpen = e.currentTarget.open;
                setOpenAccordions((prev) =>
                  prev.scenario === isOpen ? prev : { ...prev, scenario: isOpen },
                );
              }}
              className="rounded border border-[#e5e8ec] bg-[#fafafb] p-3.5"
            >
              <summary className="cursor-pointer font-bold text-[#1c2128]">
                2. 시나리오 뒤집기 &amp; 내 편향 · 신호등 체크포인트 (선택)
              </summary>
              <div className="mt-3.5 space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-[#1f8a5b]">
                      내 기본 시나리오 (시나리오 카드 기본 탭)
                    </label>
                    <textarea
                      rows={3}
                      data-testid="briefing-base-scenario-input"
                      value={form.baseScenario}
                      onChange={(e) => setForm({ ...form, baseScenario: e.target.value })}
                      placeholder="비워두면 3단계 2차 영향 텍스트로 자동 폴백됩니다."
                      className="w-full rounded border border-[#c7cdd6] border-l-2 border-l-[#1f8a5b] bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#b66e12]">
                      반대 시나리오 (이 논리가 깨질 조건)
                    </label>
                    <textarea
                      rows={3}
                      data-testid="briefing-counter-scenario-input"
                      value={form.counterScenario}
                      onChange={(e) => setForm({ ...form, counterScenario: e.target.value })}
                      placeholder="내 논리가 틀릴 수 있는 구체적인 반증 조건"
                      className="w-full rounded border border-[#c7cdd6] border-l-2 border-l-[#b66e12] bg-white px-3 py-2"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <div className="mb-1 flex items-center justify-between">
                      <label className="font-semibold text-[#545d68]">
                        확신도 ({form.confidencePct !== null ? `${form.confidencePct}%` : '미표시'})
                      </label>
                      {form.confidencePct !== null ? (
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, confidencePct: null })}
                          className="text-[11px] text-[#545d68] hover:underline"
                        >
                          지우기
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid="enable-confidence-btn"
                          onClick={() => setForm({ ...form, confidencePct: 60 })}
                          className="text-[11px] font-semibold text-[#1e3a5f] hover:underline"
                        >
                          60% 설정
                        </button>
                      )}
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={form.confidencePct ?? 60}
                      onChange={(e) => setForm({ ...form, confidencePct: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div className="sm:col-span-8">
                    <label className="mb-1 block font-semibold text-[#545d68]">
                      내 편향 고백 1줄 메모
                    </label>
                    <input
                      type="text"
                      data-testid="briefing-bias-note-input"
                      value={form.biasNote}
                      onChange={(e) => setForm({ ...form, biasNote: e.target.value })}
                      placeholder="예: 실물 병목 스토리에 평소 우호적이므로 CapEx 둔화 신호를 더 엄격히 본다."
                      className="w-full rounded border border-[#c7cdd6] bg-white px-3 py-2"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-bold text-[#1c2128]">지켜볼 핵심 체크포인트 신호등</span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          checkpoints: [
                            ...prev.checkpoints,
                            { label: '', status: 'watch', note: '' },
                          ],
                        }))
                      }
                      className="rounded border border-[#c7cdd6] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1c2128]"
                    >
                      + 체크포인트 추가
                    </button>
                  </div>
                  <div className="space-y-2">
                    {form.checkpoints.map((cp, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 gap-2 rounded border border-[#e5e8ec] bg-white p-2 sm:grid-cols-12"
                      >
                        <input
                          type="text"
                          value={cp.label}
                          onChange={(e) => {
                            const next = [...form.checkpoints];
                            next[idx] = { ...cp, label: e.target.value };
                            setForm({ ...form, checkpoints: next });
                          }}
                          placeholder="핵심 지표 (예: 서버 DDR5 계약 단가)"
                          className="rounded border border-[#c7cdd6] px-2 py-1 sm:col-span-5"
                        />
                        <select
                          value={cp.status}
                          onChange={(e) => {
                            const next = [...form.checkpoints];
                            next[idx] = { ...cp, status: e.target.value as CheckpointStatus };
                            setForm({ ...form, checkpoints: next });
                          }}
                          className="rounded border border-[#c7cdd6] px-2 py-1 sm:col-span-2"
                        >
                          {Object.entries(CHECKPOINT_STATUS_LABELS).map(([k, l]) => (
                            <option key={k} value={k}>
                              {l}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={cp.note}
                          onChange={(e) => {
                            const next = [...form.checkpoints];
                            next[idx] = { ...cp, note: e.target.value };
                            setForm({ ...form, checkpoints: next });
                          }}
                          placeholder="짧은 메모 (선택)"
                          className="rounded border border-[#c7cdd6] px-2 py-1 sm:col-span-4"
                        />
                        <div className="flex items-center justify-end sm:col-span-1">
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                checkpoints: prev.checkpoints.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-[#c83e4d] hover:underline"
                          >
                            삭제
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </details>

            {/* Optional Accordion 3: Living Thesis Status & Post-Mortem Follow-up Logs */}
            <details
              data-testid="accordion-thesis"
              open={openAccordions.thesis}
              onToggle={(e) => {
                const isOpen = e.currentTarget.open;
                setOpenAccordions((prev) =>
                  prev.thesis === isOpen ? prev : { ...prev, thesis: isOpen },
                );
              }}
              className="rounded border border-[#e5e8ec] bg-[#fafafb] p-3.5"
            >
              <summary className="cursor-pointer font-bold text-[#1c2128]">
                3. 살아있는 가설 검증 상태 &amp; 사후 복기 로그 (발행 후 언제든 추가)
              </summary>
              <div className="mt-3.5 space-y-3">
                <div className="max-w-xs">
                  <label className="mb-1 block font-semibold text-[#545d68]">현재 가설 상태</label>
                  <select
                    data-testid="briefing-thesis-status-select"
                    value={form.thesisStatus}
                    onChange={(e) =>
                      setForm({ ...form, thesisStatus: e.target.value as ThesisStatus })
                    }
                    className="w-full rounded border border-[#c7cdd6] bg-white px-2.5 py-2 font-semibold"
                  >
                    {Object.entries(THESIS_STATUS_LABELS).map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-bold text-[#1c2128]">날짜별 사후 복기 로그</span>
                    <button
                      type="button"
                      data-testid="add-followup-log-btn"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          followupLogs: [
                            ...prev.followupLogs,
                            { date: todayYmd(), tag: '실적 확인', note: '' },
                          ],
                        }))
                      }
                      className="rounded border border-[#c7cdd6] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1c2128]"
                    >
                      + 사후 복기 추가
                    </button>
                  </div>
                  <div className="space-y-2">
                    {form.followupLogs.map((log, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 gap-2 rounded border border-[#e5e8ec] bg-white p-2 sm:grid-cols-12"
                      >
                        <input
                          type="date"
                          value={log.date}
                          onChange={(e) => {
                            const next = [...form.followupLogs];
                            next[idx] = { ...log, date: e.target.value };
                            setForm({ ...form, followupLogs: next });
                          }}
                          className="font-mono-num rounded border border-[#c7cdd6] px-2 py-1 sm:col-span-3"
                        />
                        <input
                          type="text"
                          value={log.tag}
                          onChange={(e) => {
                            const next = [...form.followupLogs];
                            next[idx] = { ...log, tag: e.target.value };
                            setForm({ ...form, followupLogs: next });
                          }}
                          placeholder="태그 (예: 실적 확인, 빗나감 복기)"
                          className="rounded border border-[#c7cdd6] px-2 py-1 sm:col-span-3"
                        />
                        <input
                          type="text"
                          value={log.note}
                          onChange={(e) => {
                            const next = [...form.followupLogs];
                            next[idx] = { ...log, note: e.target.value };
                            setForm({ ...form, followupLogs: next });
                          }}
                          placeholder="현실 검증 및 복기 메모 1~2줄"
                          className="rounded border border-[#c7cdd6] px-2 py-1 sm:col-span-5"
                        />
                        <div className="flex items-center justify-end sm:col-span-1">
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                followupLogs: prev.followupLogs.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-[#c83e4d] hover:underline"
                          >
                            삭제
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </details>

            {/* Optional Accordion 4: Lightweight Company Tags (+ Collapsible Legacy Map Edges) */}
            <details
              data-testid="accordion-companies"
              open={openAccordions.companies}
              onToggle={(e) => {
                const isOpen = e.currentTarget.open;
                setOpenAccordions((prev) =>
                  prev.companies === isOpen ? prev : { ...prev, companies: isOpen },
                );
              }}
              className="rounded border border-[#e5e8ec] bg-[#fafafb] p-3.5"
            >
              <summary className="cursor-pointer font-bold text-[#1c2128]">
                4. 관련 종목 태그 ({form.companyTags.length}개 선택됨 · 순수 거시 글은 0개 가능)
              </summary>
              <div className="mt-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#545d68]">
                    클릭으로 가볍게 종목을 태그하고 필요 시 수혜·피해·관찰 방향을 선택하세요.
                  </span>
                  <input
                    type="search"
                    value={companySearch}
                    onChange={(e) => searchCompanies(e.target.value)}
                    placeholder="전 상장사 검색 (예: NVDA, 005930)"
                    className="w-52 rounded border border-[#c7cdd6] bg-white px-2.5 py-1 text-[11px]"
                  />
                </div>

                {/* Selected Tags with Direction Selector */}
                {form.companyTags.length > 0 && (
                  <div className="space-y-1.5">
                    {form.companyTags.map((tag, idx) => {
                      const comp = companyById.get(tag.companyId);
                      return (
                        <div
                          key={tag.companyId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#e5e8ec] bg-white px-3 py-1.5"
                        >
                          <span className="font-bold text-[#1c2128]">
                            {comp ? comp.nameKo : tag.companyId}{' '}
                            {comp?.ticker && (
                              <span className="font-mono-num text-[11px] font-medium text-[#848d97]">
                                {comp.ticker}
                              </span>
                            )}
                          </span>
                          <div className="flex items-center gap-2">
                            <select
                              value={tag.impactDirection}
                              onChange={(e) => {
                                const next = [...form.companyTags];
                                next[idx] = {
                                  ...tag,
                                  impactDirection: e.target.value as ImpactDirection,
                                };
                                setForm({ ...form, companyTags: next });
                              }}
                              className="rounded border border-[#c7cdd6] px-2 py-0.5 text-[11px]"
                            >
                              {Object.entries(IMPACT_DIRECTION_LABELS).map(([k, l]) => (
                                <option key={k} value={k}>
                                  {l}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => toggleCompanyTag(tag.companyId)}
                              className="text-[11px] text-[#c83e4d] hover:underline"
                            >
                              제거
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Quick Pick Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {visibleCompanyPicker.map((c) => {
                    const selected = form.companyTags.some((t) => t.companyId === c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        data-company-tag-btn={c.id}
                        onClick={() => toggleCompanyTag(c.id)}
                        className={`rounded border px-2 py-1 text-[11px] font-semibold transition-colors ${
                          selected
                            ? 'border-[#1e3a5f] bg-[#1e3a5f] text-white'
                            : 'border-[#e5e8ec] bg-white text-[#545d68] hover:border-[#c7cdd6] hover:text-[#1c2128]'
                        }`}
                      >
                        {c.nameKo} {c.ticker ? `(${c.ticker})` : ''}
                      </button>
                    );
                  })}
                </div>

                {/* Nested Legacy Issue-Company Edges (Preserved for /map re-enablement) */}
                <details className="mt-3 rounded border border-dashed border-[#c7cdd6] bg-white p-3">
                  <summary className="cursor-pointer text-[11px] font-semibold text-[#545d68]">
                    고급: 기업 연결 지도(/map)용 이슈 엣지 편집 ({form.edges.length}개)
                  </summary>
                  <div className="mt-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={form.issueTitle}
                        onChange={(e) => setForm({ ...form, issueTitle: e.target.value })}
                        placeholder="연결 지도 중심 이슈 노드 제목 (선택)"
                        className="flex-1 rounded border border-[#c7cdd6] px-2.5 py-1 text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={addEdgeRow}
                        className="rounded bg-[#1e3a5f] px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        + 엣지 추가
                      </button>
                    </div>
                    {form.edges.map((edge, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 gap-2 rounded border border-[#e5e8ec] p-2 sm:grid-cols-12"
                      >
                        <select
                          value={edge.companyId}
                          disabled={edge.manualOverride}
                          onChange={(e) => {
                            const next = [...form.edges];
                            next[idx] = { ...edge, companyId: e.target.value };
                            setForm({ ...form, edges: next });
                          }}
                          className="rounded border border-[#c7cdd6] px-2 py-1 sm:col-span-4 disabled:bg-[#f2f4f7]"
                        >
                          {companyOptions.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nameKo} ({c.ticker ?? '비상장/참고'})
                            </option>
                          ))}
                        </select>
                        <select
                          value={edge.impactDirection}
                          disabled={edge.manualOverride}
                          onChange={(e) => {
                            const next = [...form.edges];
                            next[idx] = {
                              ...edge,
                              impactDirection: e.target.value as ImpactDirection,
                            };
                            setForm({ ...form, edges: next });
                          }}
                          className="rounded border border-[#c7cdd6] px-2 py-1 sm:col-span-2 disabled:bg-[#f2f4f7]"
                        >
                          {Object.entries(IMPACT_DIRECTION_LABELS).map(([k, l]) => (
                            <option key={k} value={k}>
                              {l}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={edge.rationale}
                          disabled={edge.manualOverride}
                          onChange={(e) => {
                            const next = [...form.edges];
                            next[idx] = { ...edge, rationale: e.target.value };
                            setForm({ ...form, edges: next });
                          }}
                          placeholder="영향 근거 설명"
                          className="rounded border border-[#c7cdd6] px-2 py-1 sm:col-span-5 disabled:bg-[#f2f4f7]"
                        />
                        <div className="flex items-center justify-end sm:col-span-1">
                          {edge.manualOverride ? (
                            <span
                              title="연결 지도 CMS에서 수동 보호됨"
                              className="text-[10px] font-bold text-[#b66e12]"
                            >
                              보호됨
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  edges: prev.edges.filter((_, i) => i !== idx),
                                }))
                              }
                              className="text-[#c83e4d] hover:underline"
                            >
                              삭제
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            </details>
          </div>
        </section>
      </div>
    </div>
  );
}
