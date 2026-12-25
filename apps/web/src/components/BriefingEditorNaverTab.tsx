import { useEffect, useState } from 'react';
import { copyTextToClipboard } from '../lib/clipboard.js';
import type { NaverEntryKit, NaverLinkTarget } from '../lib/editorial/naver-entry-kit.js';
import type { BriefingSummaryCardPayload } from '../lib/share/briefing-card-canvas.js';
import type { BriefingDraftForm } from './BriefingEditorAuxSections.tsx';

interface BriefingEditorNaverTabProps {
  slug: string;
  draft: BriefingDraftForm;
}

const LINK_TARGET_OPTIONS: ReadonlyArray<readonly [NaverLinkTarget, string]> = [
  ['article', '라운드 원문 글'],
  ['us-etf-real-cost', 'ETF 실부담'],
  ['productive-isa', '생산적금융 ISA'],
  ['dependent-1m-check', '부양가족 100만'],
  ['us-stock-tax', '양도세 계산기'],
  ['tax-saving-accounts', '연금·ISA 계산기'],
  ['dividend-tax', '배당세·건보료'],
  ['scenarios', '세금 시나리오'],
];

const FIELD_CLS =
  'w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-content)] text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none';
const COPY_LINK_CLS =
  'cursor-pointer text-xs font-semibold text-[var(--accent-ink)] hover:underline disabled:opacity-50';

function readPageShareMeta(): Partial<BriefingSummaryCardPayload> {
  try {
    const raw =
      typeof document !== 'undefined'
        ? document.querySelector<HTMLElement>('[data-briefing-share-payload]')?.dataset
            .briefingSharePayload
        : '';
    const parsed = raw ? (JSON.parse(raw) as Partial<BriefingSummaryCardPayload>) : {};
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
  const [generated, setGenerated] = useState<NaverEntryKit | null>(null);
  const [kitLoading, setKitLoading] = useState(true);
  const [kitError, setKitError] = useState('');
  const [naverTitle, setNaverTitle] = useState('');
  const [naverBody, setNaverBody] = useState('');
  const [copyStatus, setCopyStatus] = useState<'' | 'title' | 'body' | 'tags' | 'error'>('');
  const [pngBusy, setPngBusy] = useState(false);
  const [pngFeedback, setPngFeedback] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setKitLoading(true);
    setKitError('');
    fetch('/api/editor/briefing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        action: 'naver_kit',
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
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          kit?: NaverEntryKit;
          error?: string;
        };
        if (controller.signal.aborted) return;
        if (!res.ok || !data.kit) {
          setKitError(data.error || '네이버 요약 패키지를 생성하지 못했습니다.');
          return;
        }
        setGenerated(data.kit);
        setNaverTitle(data.kit.naverTitle);
        setNaverBody(data.kit.bodyText);
      })
      .catch(() => {
        if (!controller.signal.aborted) setKitError('네이버 요약 패키지를 불러오지 못했습니다.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setKitLoading(false);
      });
    return () => controller.abort();
  }, [slug, draft, siteOrigin, linkTarget]);

  const copyText = async (text: string, kind: 'title' | 'body' | 'tags') => {
    const ok = await copyTextToClipboard(text);
    setCopyStatus(ok ? kind : 'error');
    window.setTimeout(() => setCopyStatus(''), 2000);
  };

  const handleDownloadCardPng = async () => {
    if (import.meta.env.SSR || pngBusy) return;
    setPngBusy(true);
    setPngFeedback('');
    try {
      const { renderBriefingSummaryCardPngDataUrl } = await import(
        '../lib/share/briefing-card-canvas.js'
      );
      const pageMeta = readPageShareMeta();
      const cardCheckpoints = draft.checkpoints
        .map((cp) => (cp.note ? `${cp.label} · ${cp.note}` : cp.label))
        .filter((s) => s.trim().length > 0)
        .slice(0, 2);

      const dataUrl = await renderBriefingSummaryCardPngDataUrl({
        title: draft.title || pageMeta.title || '라운드 리서치 노트',
        sectorLabel: pageMeta.sectorLabel || '리서치',
        accentHex: pageMeta.accentHex || '#D96B4F',
        publishedDate: pageMeta.publishedDate || new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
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
      a.click();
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
  const tagsLine = (generated?.tags ?? []).map((t) => `#${t}`).join(' ');

  return (
    <div data-testid="naver-entry-kit-panel" className="space-y-5">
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

      {kitError && (
        <p role="alert" className="text-xs font-semibold text-[var(--semantic-pressure)]">
          {kitError}
        </p>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
          <span className="font-bold text-[var(--ink-secondary)]">하단 단일 링크 대상</span>
          {generated &&
            generated.suggestedLinkTarget !== 'article' &&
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
          {LINK_TARGET_OPTIONS.map(([id, label]) => {
            const active = linkTarget === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setLinkTarget(id)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="naver-entry-title" className="text-xs font-bold text-[var(--ink-secondary)]">
            네이버용 제목 (원문과 문구 분리)
          </label>
          <button
            type="button"
            data-testid="naver-copy-title"
            disabled={kitLoading && !naverTitle}
            onClick={() => void copyText(naverTitle, 'title')}
            className={COPY_LINK_CLS}
          >
            {copyStatus === 'title' ? '제목 복사됨' : '제목 복사'}
          </button>
        </div>
        <input
          id="naver-entry-title"
          type="text"
          value={naverTitle}
          placeholder={kitLoading ? '생성 중...' : ''}
          onChange={(e) => setNaverTitle(e.target.value)}
          className={`${FIELD_CLS} px-3 py-2 text-sm font-bold`}
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="naver-entry-body" className="text-xs font-bold text-[var(--ink-secondary)]">
            3문단 자체 완결 요약 + 하단 링크 1개
          </label>
          <div className="flex items-center gap-3 text-xs">
            <span className="tabular-num text-[var(--ink-muted)]">
              공백 제외 {liveCharCount}자 · 링크 {liveUrlCount}개
            </span>
            <button
              type="button"
              disabled={!generated}
              onClick={() => {
                if (!generated) return;
                setNaverTitle(generated.naverTitle);
                setNaverBody(generated.bodyText);
              }}
              className="cursor-pointer font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-50"
            >
              초기화
            </button>
            <button
              type="button"
              data-testid="naver-copy-body"
              disabled={kitLoading && !naverBody}
              onClick={() => void copyText(naverBody, 'body')}
              className="cursor-pointer rounded-md bg-[var(--brand-coral)] px-2.5 py-1 font-bold text-white hover:opacity-90 disabled:opacity-50"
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
          placeholder={kitLoading ? '요약 패키지 생성 중...' : ''}
          onChange={(e) => setNaverBody(e.target.value)}
          className={`${FIELD_CLS} px-3.5 py-2.5 text-[13.5px] leading-[1.78]`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 text-xs">
        <div className="min-w-0 flex-1 text-[var(--ink-secondary)]">
          <span className="mr-2 font-bold text-[var(--ink-primary)]">추천 태그</span>
          <span className="break-keep">{tagsLine || (kitLoading ? '생성 중...' : '')}</span>
        </div>
        <button
          type="button"
          data-testid="naver-copy-tags"
          disabled={!tagsLine}
          onClick={() => void copyText(tagsLine, 'tags')}
          className={`shrink-0 ${COPY_LINK_CLS}`}
        >
          {copyStatus === 'tags' ? '태그 복사됨' : '태그 복사'}
        </button>
      </div>

      <ol className="space-y-1 border-t border-[var(--border-hairline)] pt-3 text-[11.5px] leading-[1.6] text-[var(--ink-muted)]">
        <li>1. 상단 버튼으로 요약 카드 PNG 1장을 저장해 네이버 블로그 대표 이미지로 첨부합니다.</li>
        <li>2. 3문단 요약을 붙여넣은 뒤 본인 코멘트 1~2줄만 덧붙여 중복 문서 판정을 피합니다.</li>
        <li>3. 맨 아래 링크 1개와 추천 태그를 넣고 발행합니다 (링크 여러 개 도배 금지).</li>
      </ol>
    </div>
  );
}
