import { useEffect, useMemo, useState } from 'react';
import {
  computeTopPercentile,
  type ToolId,
  type ToolRankingSnapshot,
} from '../../lib/tools/ranking-stats.js';
import {
  buildKakaoShareText,
  downloadResultCardPng,
  type ShareCardMetric,
  type ShareCardPayload,
} from '../../lib/tools/share-card-canvas.js';
import {
  countCompletedTools,
  getOrCreateToolSessionId,
  readToolProgress,
  recordToolCompletion,
  TOOL_PROGRESS_EVENT,
} from '../../lib/tools/tool-progress.js';
import type { ToolGrade } from '../../lib/tools/us-stock-tax.js';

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
  shareMetrics: readonly ShareCardMetric[];
  initialRanking: ToolRankingSnapshot;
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
  shareMetrics,
  initialRanking,
}: ToolResultPanelProps) {
  const [ranking, setRanking] = useState<ToolRankingSnapshot>(initialRanking);
  const [loadingBand, setLoadingBand] = useState(false);
  const [submitState, setSubmitState] = useState<'idle' | 'submitting' | 'recorded' | 'duplicate' | 'limited' | 'error'>('idle');
  const [submitMessage, setSubmitMessage] = useState<string>('');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied'>('idle');
  const [pngStatus, setPngStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [completedCount, setCompletedCount] = useState<number>(0);

  useEffect(() => {
    const syncProgress = () => setCompletedCount(countCompletedTools(readToolProgress()));
    syncProgress();
    window.addEventListener(TOOL_PROGRESS_EVENT, syncProgress);
    window.addEventListener('storage', syncProgress);
    try {
      const recordedDay = window.localStorage.getItem(`${RECORDED_DAY_PREFIX}${toolId}`);
      if (recordedDay === getTodayKey()) {
        setSubmitState('recorded');
        setSubmitMessage('오늘 결과가 익명 랭킹에 기록되었습니다.');
      }
    } catch {
      // Ignore storage errors
    }
    return () => {
      window.removeEventListener(TOOL_PROGRESS_EVENT, syncProgress);
      window.removeEventListener('storage', syncProgress);
    };
  }, [toolId]);

  useEffect(() => {
    if (ranking.requestedBand === profileBand) {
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
  }, [toolId, profileBand, ranking.requestedBand]);

  const topPercentile = useMemo(
    () => computeTopPercentile(efficiencyBucket, ranking.efficiencyBuckets),
    [efficiencyBucket, ranking.efficiencyBuckets],
  );

  const rankingModeLabel =
    ranking.mode === 'live' ? '실제 참여자 기준' : '세법 시나리오 기준선';

  const sharePayload: ShareCardPayload = useMemo(
    () => ({
      toolTitle,
      grade,
      headlineLabel,
      headlineValue,
      strategyLabel,
      topPercentile,
      rankingModeLabel,
      metrics: shareMetrics,
      shareUrl,
    }),
    [
      toolTitle,
      grade,
      headlineLabel,
      headlineValue,
      strategyLabel,
      topPercentile,
      rankingModeLabel,
      shareMetrics,
      shareUrl,
    ],
  );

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
        setRanking(data.snapshot);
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
      } else if (res.status === 409 || data?.reason === 'already_recorded_today') {
        recordToolCompletion(toolId, grade);
        try {
          window.localStorage.setItem(`${RECORDED_DAY_PREFIX}${toolId}`, getTodayKey());
        } catch {
          // Ignore storage error
        }
        setSubmitState('duplicate');
        setSubmitMessage('오늘은 이미 이 계산기 결과를 기록했습니다.');
      } else if (res.status === 429 || data?.reason === 'ip_daily_limit') {
        setSubmitState('limited');
        setSubmitMessage('같은 네트워크에서 오늘 기록 한도에 도달했습니다.');
      } else {
        setSubmitState('error');
        setSubmitMessage('기록을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
      }
    } catch {
      setSubmitState('error');
      setSubmitMessage('네트워크 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요.');
    }
  };

  const handleCopyText = async () => {
    const text = buildKakaoShareText(sharePayload);
    let copied = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        // Fall through to legacy textarea copy (e.g. in-app WebView or non-HTTPS dev)
      }
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      recordToolCompletion(toolId, grade);
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 2000);
    }
  };

  const handleDownloadPng = async () => {
    if (pngStatus === 'saving') return;
    setPngStatus('saving');
    try {
      await downloadResultCardPng(sharePayload, `round-${toolId}-${grade.toLowerCase()}.png`);
      recordToolCompletion(toolId, grade);
      setPngStatus('saved');
      setTimeout(() => setPngStatus('idle'), 2500);
    } catch {
      setPngStatus('error');
      setTimeout(() => setPngStatus('idle'), 2500);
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
                  <span className="font-mono-num">{ranking.effectiveSampleCount.toLocaleString('en-US')}</span>
                  건 집계
                  {ranking.bandFallbackToAll ? ' (전체 구간 통합)' : ''}
                </>
              ) : (
                <>
                  세법 시나리오 기준선 (실집계 전환{' '}
                  <span className="font-mono-num">
                    {ranking.totalToolSubmissions}/{ranking.liveThreshold}
                  </span>
                  )
                </>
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
                    className="h-full rounded-[3px] transition-all duration-300"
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

      {/* Explicit 1-Click Anonymous Record + Share Actions */}
      <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-4">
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
          className="w-full rounded-lg bg-[var(--ink-primary)] px-4 py-2.5 text-xs font-semibold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {submitState === 'submitting'
            ? '익명 통계 기록 중...'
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

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            data-testid="share-copy-text-btn"
            onClick={handleCopyText}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--surface-accent-soft)] hover:text-[var(--accent-ink)]"
          >
            {copyStatus === 'copied' ? '복사됨' : '결과 텍스트 복사'}
          </button>
          <button
            type="button"
            data-testid="share-download-png-btn"
            data-png-status={pngStatus}
            disabled={pngStatus === 'saving'}
            onClick={handleDownloadPng}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--surface-accent-soft)] hover:text-[var(--accent-ink)] disabled:opacity-50"
          >
            {pngStatus === 'saving'
              ? '이미지 생성 중...'
              : pngStatus === 'saved'
                ? 'PNG 저장 완료'
                : '성적표 PNG 저장'}
          </button>
        </div>

        <div className="flex items-center justify-between pt-1 text-[11.5px] text-[var(--ink-muted)]">
          <span>개인 원금·종목은 전송되지 않습니다.</span>
          <span>
            완료{' '}
            <strong className="font-mono-num text-[var(--ink-primary)]">{completedCount}/2</strong>
          </span>
        </div>
      </div>
    </aside>
  );
}
