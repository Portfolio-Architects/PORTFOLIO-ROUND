import { useEffect, useMemo, useState } from 'react';
import {
  buildNaverEntryKit,
  type NaverLinkTarget,
} from '../lib/editorial/naver-entry-kit.js';
import type { BriefingSummaryCardPayload } from '../lib/share/briefing-card-canvas.js';
import type { BriefingDraftForm } from './BriefingEditorAuxSections.tsx';

interface BriefingEditorNaverTabProps {
  slug: string;
  draft: BriefingDraftForm;
}

const LINK_TARGET_OPTIONS: ReadonlyArray<{ id: NaverLinkTarget; label: string }> = [
  { id: 'article', label: '라운드 원문 글' },
  { id: 'us-stock-tax', label: '양도세 계산기' },
  { id: 'tax-saving-accounts', label: '연금·ISA 계산기' },
  { id: 'dividend-tax', label: '배당세·건보료 계산기' },
];

function readPageShareCardMetadata(): Partial<BriefingSummaryCardPayload> {
  if (typeof document === 'undefined') return {};
  const el = document.querySelector<HTMLElement>('[data-briefing-share-payload]');
  const raw = el?.dataset.briefingSharePayload;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Partial<BriefingSummaryCardPayload>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function BriefingEditorNaverTab({ slug, draft }: BriefingEditorNaverTabProps) {
  const siteOrigin =
    typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)
      ? window.location.origin
      : 'https://roundfolio.net';

  const [linkTarget, setLinkTarget] = useState<NaverLinkTarget>('article');
  const generated = useMemo(
    () =>
      buildNaverEntryKit({
        slug,
        title: draft.title,
        summary: draft.summary,
        bodyMarkdown: draft.bodyMarkdown,
        sourceName: draft.sourceName,
        surfaceNews: draft.surfaceNews,
        hiddenMechanism: draft.hiddenMechanism,
        secondOrderImpact: draft.secondOrderImpact,
        baseScenario: draft.baseScenario,
        counterScenario: draft.counterScenario,
        checkpoints: draft.checkpoints,
        siteOrigin,
        linkTarget,
      }),
    [slug, draft, siteOrigin, linkTarget],
  );

  const [naverTitle, setNaverTitle] = useState(generated.naverTitle);
  const [naverBody, setNaverBody] = useState(generated.bodyText);
  const [copyStatus, setCopyStatus] = useState<'' | 'title' | 'body' | 'tags' | 'error'>('');
  const [pngBusy, setPngBusy] = useState(false);
  const [pngFeedback, setPngFeedback] = useState('');

  useEffect(() => {
    setNaverTitle(generated.naverTitle);
    setNaverBody(generated.bodyText);
  }, [generated.naverTitle, generated.bodyText]);

  const flashCopy = (kind: 'title' | 'body' | 'tags' | 'error') => {
    setCopyStatus(kind);
    window.setTimeout(() => setCopyStatus(''), 2000);
  };

  const copyText = async (text: string, kind: 'title' | 'body' | 'tags') => {
    try {
      await navigator.clipboard.writeText(text);
      flashCopy(kind);
    } catch {
      flashCopy('error');
    }
  };

  const handleDownloadCardPng = async () => {
    if (pngBusy) return;
    setPngBusy(true);
    setPngFeedback('');
    try {
      const { renderBriefingSummaryCardPngDataUrl } = await import(
        '../lib/share/briefing-card-canvas.js'
      );
      const pageMeta = readPageShareCardMetadata();
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
      const cardCheckpoints = draft.checkpoints
        .map((cp) => (cp.note ? `${cp.label} · ${cp.note}` : cp.label))
        .filter((s) => s.trim().length > 0)
        .slice(0, 2);

      const dataUrl = await renderBriefingSummaryCardPngDataUrl({
        title: draft.title || pageMeta.title || '라운드 리서치 노트',
        sectorLabel: pageMeta.sectorLabel || '리서치',
        accentHex: pageMeta.accentHex || '#D96B4F',
        publishedDate: pageMeta.publishedDate || today,
        takeaway:
          draft.baseScenario ||
          draft.secondOrderImpact ||
          draft.summary ||
          pageMeta.takeaway ||
          draft.title,
        checkpoints: cardCheckpoints.length > 0 ? cardCheckpoints : (pageMeta.checkpoints ?? []),
        companies: pageMeta.companies ?? [],
      });

      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `round-naver-${slug || 'briefing'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setPngFeedback('카드 PNG 저장됨');
      window.setTimeout(() => setPngFeedback(''), 2500);
    } catch {
      setPngFeedback('카드 생성 실패');
    } finally {
      setPngBusy(false);
    }
  };

  const liveCharCount = naverBody.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, '').length;
  const liveUrlCount = (naverBody.match(/https?:\/\/\S+/g) ?? []).length;
  const tagsLine = generated.tags.map((t) => `#${t}`).join(' ');

  return (
    <div data-testid="naver-entry-kit-panel" className="space-y-5">
      {/* Top Action Bar: Card PNG + Single Bottom Link Selector */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">
            네이버 2분 컷 요약 패키지
          </h3>
          <p className="mt-0.5 break-keep text-xs text-[var(--ink-secondary)]">
            원문 복붙 없이 3문단 요약 + 요약 카드 PNG 1장 + 하단 단일 링크 1개 규칙에 맞춰 생성합니다.
          </p>
        </div>

        <button
          type="button"
          data-testid="naver-download-card-png"
          disabled={pngBusy}
          onClick={() => void handleDownloadCardPng()}
          className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--ink-primary)] px-3.5 py-2 text-xs font-bold text-[var(--surface-content)] transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {pngBusy ? '카드 생성 중...' : pngFeedback || '요약 카드 PNG 저장'}
        </button>
      </div>

      {/* Single Bottom Link Target Selector */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
          <span className="font-bold text-[var(--ink-secondary)]">하단 단일 링크 대상</span>
          {generated.suggestedLinkTarget !== 'article' &&
            generated.suggestedLinkTarget !== linkTarget && (
              <button
                type="button"
                onClick={() => setLinkTarget(generated.suggestedLinkTarget)}
                className="cursor-pointer font-semibold text-[var(--accent-ink)] underline underline-offset-4"
              >
                추천 계산기로 전환
              </button>
            )}
        </div>
        <div
          role="group"
          aria-label="네이버 하단 단일 링크 대상"
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
        >
          {LINK_TARGET_OPTIONS.map((opt) => {
            const active = linkTarget === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setLinkTarget(opt.id)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Naver Non-Duplicate Title */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="naver-entry-title"
            className="text-xs font-bold text-[var(--ink-secondary)]"
          >
            네이버용 제목 (원문과 문구 분리)
          </label>
          <button
            type="button"
            data-testid="naver-copy-title"
            onClick={() => void copyText(naverTitle, 'title')}
            className="cursor-pointer text-xs font-semibold text-[var(--accent-ink)] hover:underline"
          >
            {copyStatus === 'title' ? '제목 복사됨' : '제목 복사'}
          </button>
        </div>
        <input
          id="naver-entry-title"
          type="text"
          value={naverTitle}
          onChange={(e) => setNaverTitle(e.target.value)}
          className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-2 text-sm font-bold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
        />
      </div>

      {/* Naver 3-Paragraph Body */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="naver-entry-body"
            className="text-xs font-bold text-[var(--ink-secondary)]"
          >
            3문단 자체 완결 요약 + 하단 링크 1개
          </label>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-[var(--ink-muted)] tabular-num">
              공백 제외 {liveCharCount}자 · 링크 {liveUrlCount}개
            </span>
            <button
              type="button"
              onClick={() => {
                setNaverTitle(generated.naverTitle);
                setNaverBody(generated.bodyText);
              }}
              className="cursor-pointer font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              초기화
            </button>
            <button
              type="button"
              data-testid="naver-copy-body"
              onClick={() => void copyText(naverBody, 'body')}
              className="cursor-pointer rounded-md bg-[var(--brand-coral)] px-2.5 py-1 font-bold text-white hover:opacity-90"
            >
              {copyStatus === 'body' ? '본문 복사됨' : '본문 복사'}
            </button>
          </div>
        </div>
        <textarea
          id="naver-entry-body"
          data-testid="naver-entry-body"
          rows={11}
          value={naverBody}
          onChange={(e) => setNaverBody(e.target.value)}
          className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-content)] px-3.5 py-2.5 text-[13.5px] leading-[1.78] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
        />
      </div>

      {/* Recommended Tags */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 text-xs">
        <div className="min-w-0 flex-1 text-[var(--ink-secondary)]">
          <span className="mr-2 font-bold text-[var(--ink-primary)]">추천 태그</span>
          <span className="break-keep">{tagsLine}</span>
        </div>
        <button
          type="button"
          data-testid="naver-copy-tags"
          onClick={() => void copyText(tagsLine, 'tags')}
          className="shrink-0 cursor-pointer font-semibold text-[var(--accent-ink)] hover:underline"
        >
          {copyStatus === 'tags' ? '태그 복사됨' : '태그 복사'}
        </button>
      </div>

      {/* Concise 3-Step Routine Reminder */}
      <ol className="space-y-1 border-t border-[var(--border-hairline)] pt-3 text-[11.5px] leading-[1.6] text-[var(--ink-muted)]">
        <li>1. 상단 버튼으로 요약 카드 PNG 1장을 저장해 네이버 블로그 대표 이미지로 첨부합니다.</li>
        <li>2. 3문단 요약을 붙여넣은 뒤 본인 코멘트 1~2줄만 덧붙여 중복 문서 판정을 피합니다.</li>
        <li>3. 맨 아래 링크 1개와 추천 태그를 넣고 발행합니다 (링크 여러 개 도배 금지).</li>
      </ol>
    </div>
  );
}
