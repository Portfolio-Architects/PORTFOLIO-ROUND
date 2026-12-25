import { useEffect, useMemo, useState } from 'react';
import {
  trackToolBriefingClick,
  trackToolNextClick,
  trackToolRankingSubmit,
  trackToolShare,
} from '../../lib/analytics-events.js';
import {
  computeTopPercentile,
  type ToolId,
  type ToolRankingSnapshot,
} from '../../lib/tools/ranking-stats.js';
import type { ShareCardMetric, ShareCardPayload } from '../../lib/tools/share-card-canvas.js';
import {
  getOrCreateToolSessionId,
  recordToolCompletion,
} from '../../lib/tools/tool-progress.js';
import type { ToolGrade } from '../../lib/tools/us-stock-tax.js';
import { useTransientStatus } from './ToolSharedUi.js';

interface ToolResultPanelProps {
  toolId: ToolId;
  toolTitle: string;
  grade: ToolGrade;
  gradeCaption: string;
  headlineLabel: string;
  headlineValue: string;
  subCaption?: string;
  profileBand: string;
  profileBandLabel: string;
  strategyCode: string;
  strategyLabel: string;
  efficiencyBucket: number;
  canSubmitRanking: boolean;
  submitDisabledReason?: string;
  shareUrl: string;
  buildShareUrl?: (topPercentile: number) => string;
  shareHeadlineLabel?: string;
  shareHeadlineValue?: string;
  shareMetrics: readonly ShareCardMetric[];
  privacySafeMetrics?: readonly ShareCardMetric[];
  optionalAmountToggleLabel?: string;
  optionalAmountHeadline?: { label: string; value: string };
  initialRanking: ToolRankingSnapshot;
  initialRankingsByBand?: Partial<Record<string, ToolRankingSnapshot>>;
}

function gradeBadgeStyle(grade: ToolGrade): { bg: string; fg: string } {
  switch (grade) {
    case 'S':
      return { bg: 'var(--semantic-benefit)', fg: '#FFFFFF' };
    case 'A':
      return { bg: 'var(--sector-cobalt)', fg: '#FFFFFF' };
    case 'B':
      return { bg: 'var(--brand-coral)', fg: '#FFFFFF' };
    case 'C':
      return { bg: 'var(--semantic-watch)', fg: '#FFFFFF' };
    default:
      return { bg: 'var(--ink-secondary)', fg: '#FFFFFF' };
  }
}

const RECORDED_DAY_PREFIX = 'round-tool-recorded-day-v1:';
const SHARE_ACTION_BTN_CLASS =
  'cursor-pointer rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--surface-accent-soft)] hover:text-[var(--accent-ink)]';

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function ToolResultPanel({
  toolId,
  toolTitle,
  grade,
  gradeCaption,
  headlineLabel,
  headlineValue,
  subCaption,
  profileBand,
  profileBandLabel,
  strategyCode,
  strategyLabel,
  efficiencyBucket,
  canSubmitRanking,
  submitDisabledReason,
  shareUrl,
  buildShareUrl,
  shareHeadlineLabel,
  shareHeadlineValue,
  shareMetrics,
  privacySafeMetrics,
  optionalAmountToggleLabel,
  optionalAmountHeadline,
  initialRanking,
  initialRankingsByBand,
}: ToolResultPanelProps) {
  const [bandSnapshots, setBandSnapshots] = useState<Partial<Record<string, ToolRankingSnapshot>>>(
    () => (initialRankingsByBand ? { ...initialRankingsByBand } : {}),
  );
  const [ranking, setRanking] = useState<ToolRankingSnapshot>(
    initialRankingsByBand?.[profileBand] ?? initialRanking,
  );
  const [loadingBand, setLoadingBand] = useState(false);
  const [submitState, setSubmitState] = useState<
    'idle' | 'submitting' | 'recorded' | 'duplicate' | 'limited' | 'error'
  >('idle');
  const [submitMessage, setSubmitMessage] = useState<string>('');
  const { status: copyStatus, flash: flashCopyStatus } = useTransientStatus<
    'idle' | 'copied' | 'shared'
  >('idle', 2000);
  const {
    status: pngStatus,
    flash: flashPngStatus,
    setImmediate: setPngStatusImmediate,
  } = useTransientStatus<'idle' | 'saving' | 'saved' | 'error'>('idle', 2500);
  const [includeAmountInPng, setIncludeAmountInPng] = useState<boolean>(false);

  useEffect(() => {
    try {
      const recordedDay = window.localStorage.getItem(`${RECORDED_DAY_PREFIX}${toolId}`);
      if (recordedDay === getTodayKey()) {
        setSubmitState('recorded');
        setSubmitMessage('오늘 결과가 익명 랭킹에 기록되었습니다.');
      }
    } catch {
      // Ignore storage errors
    }
  }, [toolId]);

  useEffect(() => {
    const onNextClick = (ev: MouseEvent) => {
      const targetEl = ev.target as Element | null;
      const nextAnchor = targetEl?.closest<HTMLAnchorElement>(
        'a[data-tool-next-from][data-tool-next-to]',
      );
      if (nextAnchor) {
        const from = nextAnchor.dataset.toolNextFrom;
        const to = nextAnchor.dataset.toolNextTo;
        if (
          from === toolId &&
          (to === 'us-stock-tax' || to === 'tax-saving-accounts' || to === 'dividend-tax')
        ) {
          trackToolNextClick(from, to);
        }
        return;
      }
      const briefingLink = targetEl?.closest<HTMLAnchorElement>('a[data-tool-briefing-target]');
      if (!briefingLink) return;
      const targetType = briefingLink.getAttribute('data-tool-briefing-target');
      if (targetType === 'faq_briefing' || targetType === 'investor_life' || targetType === 'research') {
        trackToolBriefingClick({
          toolId,
          targetType,
          targetHref: briefingLink.getAttribute('href') || '',
        });
      }
    };
    document.addEventListener('click', onNextClick);
    return () => document.removeEventListener('click', onNextClick);
  }, [toolId]);

  useEffect(() => {
    if (ranking.requestedBand === profileBand) {
      setLoadingBand(false);
      return;
    }
    const cached = bandSnapshots[profileBand];
    if (cached) {
      setRanking(cached);
      setLoadingBand(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoadingBand(true);
      fetch(
        `/api/tools/ranking?tool=${encodeURIComponent(toolId)}&band=${encodeURIComponent(profileBand)}`,
        { signal: controller.signal },
      )
        .then((res) => (res.ok ? (res.json() as Promise<ToolRankingSnapshot>) : null))
        .then((data) => {
          if (!controller.signal.aborted && data && Array.isArray(data.strategies)) {
            setRanking(data);
          }
        })
        .catch(() => {
          // Keep last good snapshot silently (including AbortError)
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingBand(false);
        });
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [toolId, profileBand, ranking.requestedBand, bandSnapshots]);

  const topPercentile = useMemo(
    () => computeTopPercentile(efficiencyBucket, ranking.efficiencyBuckets),
    [efficiencyBucket, ranking.efficiencyBuckets],
  );

  const rankingModeLabel =
    ranking.mode === 'live' ? '실제 참여자 기준' : '세법 시나리오 기준';

  const resolvedShareUrl = useMemo(
    () => (buildShareUrl ? buildShareUrl(topPercentile) : shareUrl),
    [buildShareUrl, shareUrl, topPercentile],
  );

  // Privacy-safe payload used for share text, links & default PNG (zero KRW amounts)
  const privacySafePayload: ShareCardPayload = useMemo(
    () => ({
      toolTitle,
      grade,
      headlineLabel: shareHeadlineLabel ?? headlineLabel,
      headlineValue: shareHeadlineValue ?? headlineValue,
      strategyLabel,
      topPercentile,
      rankingModeLabel,
      metrics: privacySafeMetrics ?? shareMetrics,
      shareUrl: resolvedShareUrl,
    }),
    [
      toolTitle,
      grade,
      shareHeadlineLabel,
      headlineLabel,
      shareHeadlineValue,
      headlineValue,
      strategyLabel,
      topPercentile,
      rankingModeLabel,
      privacySafeMetrics,
      shareMetrics,
      resolvedShareUrl,
    ],
  );

  // Local PNG payload: hides KRW by default; includes KRW only if user opts in locally
  const pngPayload: ShareCardPayload = useMemo(() => {
    if (!includeAmountInPng || !optionalAmountHeadline) {
      return privacySafePayload;
    }
    return {
      ...privacySafePayload,
      headlineLabel: optionalAmountHeadline.label,
      headlineValue: optionalAmountHeadline.value,
      metrics: shareMetrics,
    };
  }, [includeAmountInPng, optionalAmountHeadline, privacySafePayload, shareMetrics]);

  const handleRecordRanking = async () => {
    if (
      !canSubmitRanking ||
      submitState === 'submitting' ||
      submitState === 'recorded' ||
      submitState === 'duplicate'
    ) {
      return;
    }
    setSubmitState('submitting');
    setSubmitMessage('');

    try {
      const sessionId = getOrCreateToolSessionId();
      const res = await fetch('/api/tools/ranking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toolId,
          profileBand,
          strategyCode,
          efficiencyBucket,
          sessionId,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        accepted?: boolean;
        reason?: string;
        snapshot?: ToolRankingSnapshot;
      } | null;

      if (data?.snapshot) {
        const snap = data.snapshot;
        setRanking(snap);
        setBandSnapshots((prev) => ({ ...prev, [snap.requestedBand]: snap }));
      }

      if (res.status === 201 && data?.accepted) {
        recordToolCompletion(toolId, grade);
        try {
          window.localStorage.setItem(`${RECORDED_DAY_PREFIX}${toolId}`, getTodayKey());
        } catch {
          // Ignore storage error
        }
        setSubmitState('recorded');
        setSubmitMessage('익명 전략 통계에 1회 기록했습니다. 원금과 종목은 전송되지 않았습니다.');
        trackToolRankingSubmit({ toolId, grade, strategyCode, profileBand, status: 'recorded' });
      } else if (res.status === 409 || data?.reason === 'already_recorded_today') {
        recordToolCompletion(toolId, grade);
        try {
          window.localStorage.setItem(`${RECORDED_DAY_PREFIX}${toolId}`, getTodayKey());
        } catch {
          // Ignore storage error
        }
        setSubmitState('duplicate');
        setSubmitMessage('오늘은 이미 이 계산기 결과를 기록했습니다.');
        trackToolRankingSubmit({ toolId, grade, strategyCode, profileBand, status: 'duplicate' });
      } else if (res.status === 429 || data?.reason === 'ip_daily_limit') {
        setSubmitState('limited');
        setSubmitMessage('같은 네트워크에서 오늘 기록 한도에 도달했습니다.');
        trackToolRankingSubmit({ toolId, grade, strategyCode, profileBand, status: 'limited' });
      } else {
        setSubmitState('error');
        setSubmitMessage('기록을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
        trackToolRankingSubmit({ toolId, grade, strategyCode, profileBand, status: 'error' });
      }
    } catch {
      setSubmitState('error');
      setSubmitMessage('네트워크 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요.');
      trackToolRankingSubmit({ toolId, grade, strategyCode, profileBand, status: 'error' });
    }
  };

  const handleCopyText = async () => {
    if (import.meta.env.SSR) return;
    try {
      const [{ buildKakaoShareText }, { shareTextOrCopy }] = await Promise.all([
        import('../../lib/tools/share-card-canvas.js'),
        import('../../lib/share/web-share.js'),
      ]);
      const clipboardText = buildKakaoShareText(privacySafePayload, { includeUrl: true });
      const nativeText = buildKakaoShareText(privacySafePayload, { includeUrl: false });
      const outcome = await shareTextOrCopy({
        title: `[라운드 ${toolTitle}] 절세 성적표 ${grade}등급`,
        text: nativeText,
        url: resolvedShareUrl,
        clipboardText,
        fallbackMethod: 'copy_text',
      });
      if (outcome === 'cancelled' || outcome === 'failed') return;
      recordToolCompletion(toolId, grade);
      trackToolShare({
        toolId,
        method: outcome === 'native_share' ? 'native_share' : 'copy_text',
        grade,
        strategyCode,
        hasChallengeLink: Boolean(buildShareUrl),
      });
      flashCopyStatus(outcome === 'native_share' ? 'shared' : 'copied');
    } catch {
      // Ignore transient share runtime errors
    }
  };

  const handleDownloadPng = async () => {
    if (import.meta.env.SSR || pngStatus === 'saving') return;
    setPngStatusImmediate('saving');
    try {
      const [{ renderResultCardPngDataUrl }, { shareImageOrDownload }] = await Promise.all([
        import('../../lib/tools/share-card-canvas.js'),
        import('../../lib/share/web-share.js'),
      ]);
      const dataUrl = await renderResultCardPngDataUrl(pngPayload);
      const outcome = await shareImageOrDownload({
        dataUrl,
        filename: `round-${toolId}-${grade.toLowerCase()}.png`,
        title: `[라운드 ${toolTitle}] 절세 성적표 ${grade}등급`,
        url: resolvedShareUrl,
      });
      if (outcome === 'cancelled' || outcome === 'failed') {
        setPngStatusImmediate('idle');
        return;
      }
      recordToolCompletion(toolId, grade);
      trackToolShare({
        toolId,
        method: outcome === 'native_share_image' ? 'native_share_image' : 'download_png',
        grade,
        strategyCode,
        hasChallengeLink: Boolean(buildShareUrl),
      });
      flashPngStatus('saved');
    } catch {
      flashPngStatus('error');
    }
  };

  const tone = gradeBadgeStyle(grade);

  return (
    <aside
      data-testid="tool-result-panel"
      className="round-anchor-card flex flex-col gap-5 p-5 sm:p-6"
    >
      {/* Grade & Primary Readout */}
      <div className="flex items-start gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div
          data-testid="tool-grade-badge"
          data-grade={grade}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-[26px] font-extrabold leading-none"
          style={{ backgroundColor: tone.bg, color: tone.fg }}
        >
          <span className="font-mono-num">{grade}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
            <span className="font-semibold">{headlineLabel}</span>
            <span
              data-testid="tool-top-percentile"
              className="font-semibold text-[var(--accent-ink)]"
            >
              상위 <span className="font-mono-num">{topPercentile}%</span>
            </span>
          </div>
          <div
            data-testid="tool-headline-value"
            className="mt-1 break-keep text-[24px] font-extrabold leading-[1.2] tracking-[-0.025em] text-[var(--ink-primary)] tabular-num sm:text-[26px]"
          >
            {headlineValue}
          </div>
          <p className="mt-1.5 break-keep text-xs leading-[1.55] text-[var(--ink-secondary)]">
            {gradeCaption}
          </p>
          {subCaption && (
            <p className="mt-1 break-keep text-xs font-medium text-[var(--ink-muted)]">
              {subCaption}
            </p>
          )}
        </div>
      </div>

      {/* Anonymous Strategy Distribution Ranking */}
      <div data-testid="tool-strategy-ranking" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
              인기 절세 전략 순위
            </h3>
            <p className="mt-0.5 text-[11.5px] text-[var(--ink-muted)]">
              {profileBandLabel} ·{' '}
              {ranking.mode === 'live' ? (
                <>
                  실제 참여자{' '}
                  <span className="font-mono-num">
                    {ranking.effectiveSampleCount.toLocaleString('en-US')}
                  </span>
                  건 집계
                  {ranking.bandFallbackToAll ? ' (전체 구간 통합)' : ''}
                </>
              ) : (
                <>세법 시나리오 기준</>
              )}
            </p>
          </div>
          {loadingBand && (
            <span data-testid="ranking-loading-indicator" className="text-[11px] text-[var(--ink-muted)]">
              불러오는 중
            </span>
          )}
        </div>

        <ul className="space-y-2.5">
          {ranking.strategies.map((entry, idx) => {
            const isMine = entry.strategyCode === strategyCode;
            return (
              <li key={entry.strategyCode} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`truncate ${
                      isMine
                        ? 'font-bold text-[var(--accent-ink)]'
                        : 'font-medium text-[var(--ink-secondary)]'
                    }`}
                  >
                    <span className="font-mono-num mr-1.5 text-[11px] text-[var(--ink-muted)]">
                      {idx + 1}
                    </span>
                    {entry.label}
                    {isMine ? ' (내 전략)' : ''}
                  </span>
                  <span className="font-mono-num shrink-0 font-semibold text-[var(--ink-primary)]">
                    {entry.sharePct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-[3px] bg-[var(--surface-recessed)]">
                  <div
                    className="h-full rounded-[3px] transition-[width] duration-300"
                    style={{
                      width: `${Math.max(4, Math.min(100, entry.sharePct))}%`,
                      backgroundColor: isMine ? 'var(--brand-coral)' : 'var(--border-strong)',
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Privacy-Safe Share Actions (Primary) + Explicit 1-Click Anonymous Record (Secondary) */}
      <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="share-copy-text-btn"
            onClick={handleCopyText}
            className="w-full cursor-pointer rounded-[4px] bg-[var(--ink-primary)] px-3 py-2.5 text-xs font-semibold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90"
          >
            {copyStatus === 'copied'
              ? '복사됨'
              : copyStatus === 'shared'
                ? '공유 완료'
                : '성적표 공유하기'}
          </button>
          <button
            type="button"
            data-testid="share-download-png-btn"
            data-png-status={pngStatus}
            disabled={pngStatus === 'saving'}
            onClick={handleDownloadPng}
            className={`${SHARE_ACTION_BTN_CLASS} disabled:opacity-50`}
          >
            {pngStatus === 'saving'
              ? '이미지 생성 중…'
              : pngStatus === 'saved'
                ? 'PNG 저장 완료'
                : '성적표 PNG 저장'}
          </button>
        </div>

        <button
          type="button"
          data-testid="record-ranking-btn"
          disabled={
            !canSubmitRanking ||
            submitState === 'submitting' ||
            submitState === 'recorded' ||
            submitState === 'duplicate'
          }
          onClick={handleRecordRanking}
          className={`${SHARE_ACTION_BTN_CLASS} w-full py-2 disabled:cursor-not-allowed disabled:opacity-45`}
        >
          {submitState === 'submitting'
            ? '익명 통계 기록 중…'
            : submitState === 'recorded' || submitState === 'duplicate'
              ? '오늘 결과 기록 완료'
              : '내 결과 익명 랭킹에 기록'}
        </button>

        {!canSubmitRanking && submitDisabledReason && (
          <p className="text-[11.5px] leading-[1.5] text-[var(--ink-muted)]">
            {submitDisabledReason}
          </p>
        )}

        {submitMessage && (
          <p
            data-testid="record-ranking-feedback"
            role="status"
            aria-live="polite"
            className={`text-[11.5px] leading-[1.5] ${
              submitState === 'recorded'
                ? 'font-medium text-[var(--semantic-benefit)]'
                : 'text-[var(--ink-secondary)]'
            }`}
          >
            {submitMessage}
          </p>
        )}

        {optionalAmountToggleLabel && optionalAmountHeadline && (
          <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[11.5px] text-[var(--ink-secondary)]">
            <input
              type="checkbox"
              data-testid="share-include-amount-toggle"
              checked={includeAmountInPng}
              onChange={(e) => setIncludeAmountInPng(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--brand-coral)]"
            />
            <span>PNG 저장 시 {optionalAmountToggleLabel}</span>
          </label>
        )}

        <p className="pt-0.5 text-[11.5px] text-[var(--ink-muted)]">
          공유 링크에는 원금·금액이 포함되지 않습니다.
        </p>
      </div>
    </aside>
  );
}
