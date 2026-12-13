import { useCallback, useMemo, useRef, useState } from 'react';
import {
  trackLifeEndingReaction,
  trackLifeShare,
  trackLifeStatsSubmit,
} from '../../lib/analytics-events.js';
import type { LifeArchiveStorage } from '../../lib/investor-life/archive-storage.js';
import { BIRTH_TIER_META, formatKrwMan, REGION_META } from '../../lib/investor-life/birth.js';
import {
  getAdaptiveCityLabel,
  getAdaptiveStatLabels,
  getInvestDepthTier,
} from '../../lib/investor-life/era-context.js';
import { resolveEpilogueSceneArt } from '../../lib/investor-life/scene-art.js';
import type { InvestorLifeStatsSnapshot } from '../../lib/investor-life/stats.js';
import type { TelemetryReactionCode } from '../../lib/investor-life/telemetry-schema.js';
import type { BirthTierId, LifeSimState, LifeStats } from '../../lib/investor-life/types.js';
import {
  buildInvestorLifeChallengeUrl,
  type InvestorLifeChallengeShare,
} from '../../lib/share/share-codec.js';
import { InvestorLifeArchiveDrawer } from './InvestorLifeArchiveDrawer.tsx';
import { InvestorLifeChallengeComparison } from './InvestorLifeChallengeComparison.tsx';
import { InvestorLifeChart } from './InvestorLifeChart.tsx';
import { InvestorLifeGrowthAlbum } from './InvestorLifeGrowthAlbum.tsx';
import {
  ENDING_REACTION_OPTIONS,
  getOrCreateSessionId,
  getStatToneClass,
  STAT_KEYS,
} from './investor-life-ui-helpers.js';
import { InvestorLifeCumulativeLedgerPanel } from './InvestorLifeLedgerPanels.tsx';
import { InvestorLifeScenePlate } from './InvestorLifeScenePlate.tsx';

export interface InvestorLifeEpilogueStageProps {
  simState: LifeSimState;
  shareUrl: string;
  runId: string;
  activeChallenge?: InvestorLifeChallengeShare | null;
  activeTierStats: InvestorLifeStatsSnapshot;
  archive: LifeArchiveStorage;
  archiveOpen: boolean;
  onToggleArchive: () => void;
  onUpdateTierStats: (tier: BirthTierId, snapshot: InvestorLifeStatsSnapshot) => void;
  onPlayAgain: () => void;
}

export default function InvestorLifeEpilogueStage({
  simState,
  shareUrl,
  runId,
  activeChallenge = null,
  activeTierStats,
  archive,
  archiveOpen,
  onToggleArchive,
  onUpdateTierStats,
  onPlayAgain,
}: InvestorLifeEpilogueStageProps) {
  const [recordStatus, setRecordStatus] = useState<
    'idle' | 'submitting' | 'recorded' | 'duplicate' | 'limited' | 'error'
  >('idle');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'shared'>('idle');
  const [pngBusy, setPngBusy] = useState(false);
  const copyTimerRef = useRef<number | undefined>(undefined);
  const [reactionCode, setReactionCode] = useState<TelemetryReactionCode | null>(null);
  const [reactionBusy, setReactionBusy] = useState(false);

  const result = simState.result;
  const currentRegionMeta = REGION_META[simState.currentRegion];
  const currentTierMeta = BIRTH_TIER_META[simState.profile.birthTier];
  const depthTier = getInvestDepthTier(simState.investDepth);
  const statLabelItems = getAdaptiveStatLabels(depthTier);
  const adaptiveBirthCity = getAdaptiveCityLabel(
    simState.profile.birthCityName,
    simState.profile.birthYear,
  );

  const displayedLifeAxes = useMemo(() => {
    const top6 = activeTierStats.lifeAxes.slice(0, 6);
    const myAxis = result?.openEnding.lifeAxis;
    if (!myAxis || top6.some((item) => item.key === myAxis)) {
      return top6;
    }
    const mine = activeTierStats.lifeAxes.find((item) => item.key === myAxis);
    if (!mine) return top6;
    return [...top6.slice(0, 5), mine];
  }, [activeTierStats.lifeAxes, result?.openEnding.lifeAxis]);

  const getStatDisplay = (key: keyof LifeStats): { label: string; shortLabel: string } => {
    const found = statLabelItems.find((item) => item.key === key);
    return found ? { label: found.label, shortLabel: found.shortLabel } : { label: key, shortLabel: key };
  };

  const handleRecordAnonymousStats = useCallback(async () => {
    if (!result || recordStatus === 'submitting') return;
    setRecordStatus('submitting');
    try {
      const res = await fetch('/api/investor-life/stats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birthTier: simState.profile.birthTier,
          finalAge: result.finalAge,
          endReason: result.endReason,
          wealthBand: result.openEnding.wealthBand,
          lifeAxis: result.openEnding.lifeAxis,
          sessionId: getOrCreateSessionId(),
        }),
      });
      const data = (await res.json()) as {
        accepted?: boolean;
        reason?: string;
        snapshot?: InvestorLifeStatsSnapshot;
      };
      if (data.snapshot) {
        onUpdateTierStats(simState.profile.birthTier, data.snapshot);
      }
      const nextStatus =
        res.status === 201 && data.accepted
          ? 'recorded'
          : res.status === 409
            ? 'duplicate'
            : res.status === 429
              ? 'limited'
              : 'error';
      setRecordStatus(nextStatus);
      trackLifeStatsSubmit({
        birthTier: simState.profile.birthTier,
        lifeAxis: result.openEnding.lifeAxis,
        wealthBand: result.openEnding.wealthBand,
        status: nextStatus,
      });
    } catch {
      setRecordStatus('error');
      trackLifeStatsSubmit({
        birthTier: simState.profile.birthTier,
        lifeAxis: result.openEnding.lifeAxis,
        wealthBand: result.openEnding.wealthBand,
        status: 'error',
      });
    }
  }, [simState.profile.birthTier, result, recordStatus, onUpdateTierStats]);

  const challengeShareUrl = useMemo(() => {
    let origin = 'https://roundfolio.net';
    try {
      origin = new URL(shareUrl).origin;
    } catch {
      if (typeof window !== 'undefined' && window.location?.origin) {
        origin = window.location.origin;
      }
    }
    return buildInvestorLifeChallengeUrl(origin, simState);
  }, [shareUrl, simState]);

  const handleCopyShareText = useCallback(async () => {
    if (import.meta.env.SSR) return;
    try {
      const [{ buildInvestorLifeShareText }, { shareTextOrCopy }] = await Promise.all([
        import('../../lib/investor-life/share-card-canvas.js'),
        import('../../lib/share/web-share.js'),
      ]);
      const clipboardText = buildInvestorLifeShareText({
        state: simState,
        shareUrl: challengeShareUrl,
        isChallengeLink: true,
        includeUrl: true,
      });
      const nativeText = buildInvestorLifeShareText({
        state: simState,
        shareUrl: challengeShareUrl,
        isChallengeLink: true,
        includeUrl: false,
      });
      const outcome = await shareTextOrCopy({
        title: `라운드 투자 인생 도전장 (${result?.openEnding.lifeAxisLabel ?? ''})`,
        text: nativeText,
        url: challengeShareUrl,
        clipboardText,
        fallbackMethod: 'copy_text',
      });
      if (outcome === 'cancelled' || outcome === 'failed') return;
      if (result) {
        trackLifeShare({
          method: outcome === 'native_share' ? 'native_share' : 'copy_text',
          lifeAxis: result.openEnding.lifeAxis,
          birthTier: simState.profile.birthTier,
          wealthBand: result.openEnding.wealthBand,
          hasChallengeLink: true,
        });
      }
      setCopyStatus(outcome === 'native_share' ? 'shared' : 'copied');
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopyStatus('idle'), 2400);
    } catch {
      // Ignore transient share runtime errors
    }
  }, [result, simState, challengeShareUrl]);

  const handleSelectReaction = useCallback(
    async (code: TelemetryReactionCode) => {
      if (!result || reactionCode !== null || reactionBusy) return;
      setReactionCode(code);
      setReactionBusy(true);
      trackLifeEndingReaction({
        reactionCode: code,
        lifeAxis: result.openEnding.lifeAxis,
        endReason: result.endReason,
      });
      try {
        await fetch('/api/investor-life/telemetry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind: 'reaction',
            runId,
            endingId: result.openEnding.lifeAxis,
            reactionCode: code,
          }),
          keepalive: true,
        });
      } catch {
        // Best-effort anonymous reaction feedback
      } finally {
        setReactionBusy(false);
      }
    },
    [result, reactionCode, reactionBusy, runId],
  );

  const handleDownloadPng = useCallback(async () => {
    if (import.meta.env.SSR || !result || pngBusy) return;
    setPngBusy(true);
    try {
      const [{ renderInvestorLifeCardPngDataUrl }, { shareImageOrDownload }] = await Promise.all([
        import('../../lib/investor-life/share-card-canvas.js'),
        import('../../lib/share/web-share.js'),
      ]);
      const dataUrl = await renderInvestorLifeCardPngDataUrl({
        state: simState,
        shareUrl: challengeShareUrl,
      });
      const outcome = await shareImageOrDownload({
        dataUrl,
        filename: `round-life-${simState.profile.birthYear}-${result.finalAge}y-${result.openEnding.lifeAxis}.png`,
        title: `라운드 투자 인생 기록 (${result.openEnding.lifeAxisLabel})`,
        url: challengeShareUrl,
      });
      if (outcome === 'native_share_image' || outcome === 'download_png') {
        trackLifeShare({
          method: outcome,
          lifeAxis: result.openEnding.lifeAxis,
          birthTier: simState.profile.birthTier,
          wealthBand: result.openEnding.wealthBand,
          hasChallengeLink: true,
        });
      }
    } catch {
      // Ignore canvas/share failure without unhandled rejection
    } finally {
      setPngBusy(false);
    }
  }, [simState, result, challengeShareUrl, pngBusy]);

  if (!result) return null;

  const epilogueArt = resolveEpilogueSceneArt(
    simState.profile.birthYear,
    result.finalYear,
    `${adaptiveBirthCity} 출발`,
  );

  return (
    <div
      data-testid="il-epilogue-stage"
      className="il-folio-sheet flex flex-col gap-6 border-t-2 border-t-[var(--border-ink)] border-x border-b border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:gap-7 sm:p-8"
    >
      {/* Top Open Ending Editorial Header, Sunset Plate, Narrative & Key Arrival Metrics */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-ink)] pb-3.5">
          <div className="flex flex-wrap items-baseline gap-2.5 text-xs">
            <span
              data-testid="il-ending-character-name"
              className="font-bold text-[var(--ink-primary)]"
            >
              {simState.profile.characterName}
            </span>
            <span
              data-testid="il-ending-axis"
              className="font-bold text-[var(--accent-ink)]"
            >
              {result.openEnding.lifeAxisLabel}
            </span>
            <span className="text-[var(--ink-secondary)]">
              <span className="font-mono-num">{simState.profile.birthYear}</span>~
              <span className="font-mono-num">{result.finalYear}</span> (
              {result.openEnding.lifespanLabel})
            </span>
            <span className="text-[var(--ink-muted)]">
              총 <span className="font-mono-num">{result.turnCount}</span>회 선택
            </span>
          </div>
          <div className="text-xs text-[var(--ink-secondary)]">
            {adaptiveBirthCity} / {currentTierMeta.shortLabel}
          </div>
        </div>

        {/* Sunset Epilogue Illustration Plate */}
        <InvestorLifeScenePlate
          art={epilogueArt}
          variant="epilogue"
          priority={true}
          className="mt-4"
        />

        <h2
          data-testid="il-ending-title"
          className="font-editorial-serif mt-5 break-keep text-[24px] font-bold leading-[1.32] tracking-[-0.028em] text-[var(--ink-primary)] sm:text-[30px]"
        >
          {result.openEnding.title}
        </h2>
        <p className="mt-2 break-keep text-[15px] font-semibold leading-[1.6] text-[var(--ink-primary)]">
          {result.openEnding.subtitle}
        </p>
        <div className="mt-3 max-w-[70ch] space-y-2.5 text-[14.5px] leading-[1.78] text-[var(--ink-secondary)]">
          {result.openEnding.paragraphs.map((para, i) => (
            <p key={i} className="break-keep">
              {para}
            </p>
          ))}
        </div>
        <p className="mt-4 border-t border-[var(--border-hairline)] pt-3.5 break-keep text-[13.5px] font-semibold leading-[1.65] text-[var(--ink-primary)]">
          {result.openEnding.legacyLine}
        </p>

        {/* Starting Line vs Arrival Metrics */}
        <div className="mt-5 grid grid-cols-2 gap-4 border-y border-[var(--border-hairline)] py-4 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-[var(--border-hairline)]">
          <div className="tabular-num sm:pr-5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">최종 순자산</div>
            <div
              data-testid="il-final-networth"
              className={`mt-1 text-[19px] font-bold sm:text-[21px] ${
                result.finalNetWorthMan < 0
                  ? 'text-[var(--semantic-pressure)]'
                  : 'text-[var(--ink-primary)]'
              }`}
            >
              {formatKrwMan(result.finalNetWorthMan)}
            </div>
          </div>
          <div className="tabular-num sm:px-5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">같은 출발선 위치</div>
            <div className="mt-1 text-[19px] font-bold text-[var(--accent-ink)] sm:text-[21px]">
              상위 <span className="font-mono-num">{result.estimatedTopPercentile}</span>%
            </div>
          </div>
          <div className="tabular-num sm:px-5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">생애 최고 순자산</div>
            <div className="mt-1 text-[17px] font-bold text-[var(--ink-primary)] sm:text-[18px]">
              {formatKrwMan(result.peakNetWorthMan)}
            </div>
          </div>
          <div className="sm:pl-5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">정착지 및 직업</div>
            <div className="mt-1 break-keep text-[14px] font-bold text-[var(--ink-primary)]">
              {currentRegionMeta.shortLabel} {simState.careerTitle}
            </div>
          </div>
        </div>

        {result.openEnding.statusSnapshot && (
          <div
            data-testid="il-ending-status-axes"
            className="grid grid-cols-3 gap-3 border-b border-[var(--border-hairline)] py-3.5"
          >
            <div>
              <div className="text-[11px] text-[var(--ink-muted)]">관계</div>
              <div className="mt-0.5 break-keep text-[13.5px] font-bold text-[var(--ink-primary)]">
                {result.openEnding.statusSnapshot.relationshipLabel}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--ink-muted)]">신용</div>
              <div className="mt-0.5 break-keep text-[13.5px] font-bold text-[var(--ink-primary)]">
                {result.openEnding.statusSnapshot.creditLabel}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--ink-muted)]">자산 성향</div>
              <div className="mt-0.5 break-keep text-[13.5px] font-bold text-[var(--ink-primary)]">
                {result.openEnding.statusSnapshot.stanceLabel}
              </div>
            </div>
          </div>
        )}

        <p className="mt-4 break-keep text-[13.5px] leading-[1.68] text-[var(--ink-secondary)]">
          {result.peerComparisonLine}
        </p>

        {activeChallenge && (
          <InvestorLifeChallengeComparison challenge={activeChallenge} myResult={result} />
        )}

        {/* Final 4-Axis Stats */}
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-[var(--border-hairline)]">
          {STAT_KEYS.map((key, idx) => {
            const meta = getStatDisplay(key);
            return (
              <div
                key={key}
                className={
                  idx === 0
                    ? 'sm:pr-4'
                    : idx === STAT_KEYS.length - 1
                      ? 'sm:pl-4'
                      : 'sm:px-4'
                }
              >
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-semibold text-[var(--ink-secondary)]">{meta.label}</span>
                  <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                    {simState.stats[key]}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[var(--surface-recessed)]">
                  <div
                    className={`h-full ${getStatToneClass(simState.stats[key])}`}
                    style={{ width: `${simState.stats[key]}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Share & Play Again Action Row */}
        <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[var(--border-hairline)] pt-5">
          <button
            type="button"
            data-testid="il-copy-text-btn"
            onClick={handleCopyShareText}
            className="inline-flex cursor-pointer items-center justify-center rounded-sm bg-[var(--ink-primary)] px-5 py-3 text-[13.5px] font-bold text-[var(--surface-content)] transition-opacity hover:opacity-90"
          >
            {copyStatus === 'copied'
              ? '복사됨'
              : copyStatus === 'shared'
                ? '공유 완료'
                : activeChallenge
                  ? '맞도전장 공유하기'
                  : '도전장 공유하기'}
          </button>
          <button
            type="button"
            data-testid="il-download-png-btn"
            disabled={pngBusy}
            onClick={handleDownloadPng}
            className="inline-flex cursor-pointer items-center justify-center rounded-sm border border-[var(--border-strong)] bg-[var(--surface-content)] px-4 py-3 text-[13px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-recessed)]"
          >
            {pngBusy ? '카드 생성 중' : 'PNG 인생 카드 저장'}
          </button>
          <button
            type="button"
            data-testid="il-play-again-btn"
            onClick={onPlayAgain}
            className="inline-flex cursor-pointer items-center justify-center rounded-sm border border-[var(--border-hairline)] bg-[var(--surface-content)] px-4 py-3 text-[13px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-recessed)]"
          >
            새로운 인생 태어나기
          </button>
        </div>

        {/* Minimal 1-Line Hairline Ending Reaction */}
        <div
          data-testid="il-ending-reaction"
          className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--border-hairline)] pt-3.5 text-xs"
        >
          <span className="text-[var(--ink-muted)]">이 인생은 어땠나요</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {ENDING_REACTION_OPTIONS.map((opt) => {
              const selected = reactionCode === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  data-testid={`il-reaction-${opt.code}`}
                  disabled={reactionCode !== null || reactionBusy}
                  aria-pressed={selected}
                  onClick={() => handleSelectReaction(opt.code)}
                  className={`transition-colors ${
                    selected
                      ? 'font-bold text-[var(--accent-ink)] underline underline-offset-4'
                      : reactionCode !== null
                        ? 'cursor-default text-[var(--ink-muted)]'
                        : 'cursor-pointer font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
            {reactionCode !== null && (
              <span data-testid="il-reaction-feedback" className="text-[var(--ink-muted)]">
                의견을 남겼습니다
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Epilogue Life Growth Album (Childhood -> Youth -> Midlife -> Final SVG Diorama Cuts) */}
      <InvestorLifeGrowthAlbum simState={simState} />

      {/* 0~FinalAge Net Worth SVG Chart (Direct child of il-epilogue-stage with >= 24px gap below) */}
      <InvestorLifeChart
        history={simState.netWorthHistory}
        birthTierShortLabel={currentTierMeta.shortLabel}
      />

      {/* Cumulative Impact Ledger & Key Milestones (2-Column Hairline Split inside Unified Sheet) */}
      <div className="grid grid-cols-1 md:grid-cols-2 md:divide-x md:divide-[var(--border-hairline)]">
        <section
          data-testid="il-butterfly-report"
          className="pb-6 md:pr-6 md:pb-0"
        >
          <h3 className="font-editorial-serif border-b border-[var(--border-ink)] pb-2.5 text-[17px] font-bold text-[var(--ink-primary)]">
            선택이 쌓아 올린 궤적
          </h3>
          <div className="mt-3">
            <InvestorLifeCumulativeLedgerPanel simState={simState} showStatusAxes={false} />
          </div>
          {result.butterflyEffects.length > 0 && (
            <ul className="mt-3 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] pt-2">
              {result.butterflyEffects.slice(0, 3).map((item) => (
                <li key={item.habit} className="py-2.5 last:pb-0">
                  <div className="break-keep text-[13px] font-bold text-[var(--ink-primary)]">
                    {item.habit}
                  </div>
                  <p className="mt-0.5 break-keep text-[12.5px] leading-[1.6] text-[var(--ink-secondary)]">
                    {item.impact}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border-t border-[var(--border-hairline)] pt-6 md:border-t-0 md:pt-0 md:pl-6">
          <h3 className="font-editorial-serif border-b border-[var(--border-ink)] pb-2.5 text-[17px] font-bold text-[var(--ink-primary)]">
            내 인생을 바꾼 결정적 분기
          </h3>
          {result.keyMilestones.length > 0 ? (
            <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
              {[...result.keyMilestones].reverse().map((m, idx) => (
                <li key={`${m.age}-${m.eventId}-${idx}`} className="py-2.5 first:pt-1 last:pb-0">
                  <div className="flex items-baseline justify-between gap-2 text-[13px]">
                    <span className="font-bold text-[var(--ink-primary)]">
                      <span className="font-mono-num">{m.age}</span>세 {m.milestoneTag}
                    </span>
                    <span className="shrink-0 tabular-num text-xs text-[var(--ink-muted)]">
                      {formatKrwMan(m.netWorthMan, { compact: true })}
                    </span>
                  </div>
                  <p className="mt-0.5 break-keep text-[12.5px] leading-[1.55] text-[var(--ink-secondary)]">
                    {m.outcomeText}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 break-keep text-[13px] leading-[1.65] text-[var(--ink-secondary)]">
              큰 파도보다 해마다 쌓은 작은 선택들이 모여 오늘의 완주를 만들었습니다.
            </p>
          )}
        </section>
      </div>

      {/* Anonymous Same-Birth-Tier Stats + Infinite Archive (Integrated Hairline Section) */}
      <div
        data-testid="il-stats-section"
        className="border-t border-[var(--border-ink)] pt-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
          <div>
            <h3 className="font-editorial-serif text-[17px] font-bold text-[var(--ink-primary)]">
              {activeTierStats.birthTierLabel} 출발 참여자 생애 분포
            </h3>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              {activeTierStats.mode === 'live'
                ? `실제 익명 참여 ${activeTierStats.totalCompletions.toLocaleString('ko-KR')}건 기준`
                : '통계 시뮬레이션 기준'}
            </p>
          </div>
          <button
            type="button"
            data-testid="il-record-stats-btn"
            disabled={recordStatus === 'submitting' || recordStatus === 'recorded'}
            onClick={handleRecordAnonymousStats}
            className={`cursor-pointer rounded-sm border px-3.5 py-2 text-xs font-semibold transition-colors ${
              recordStatus === 'recorded'
                ? 'border-[var(--semantic-benefit)] text-[var(--semantic-benefit)]'
                : 'border-[var(--border-strong)] text-[var(--ink-primary)] hover:bg-[var(--surface-recessed)]'
            }`}
          >
            {recordStatus === 'submitting'
              ? '기록 중'
              : recordStatus === 'recorded'
                ? '익명 기록 완료'
                : '내 생애 익명 기록하기'}
          </button>
        </div>

        {recordStatus !== 'idle' && (
          <p
            data-testid="il-record-stats-feedback"
            className="mt-2.5 text-xs text-[var(--ink-secondary)]"
          >
            {recordStatus === 'recorded' &&
              '순자산 금액 없이 출발 분위, 수명, 자산 구간, 삶의 축만 익명으로 집계했습니다.'}
            {recordStatus === 'duplicate' &&
              '오늘 같은 출발 분위 기록이 이미 반영되었습니다.'}
            {recordStatus === 'limited' &&
              '하루 최대 기록 한도에 도달했습니다. 내일 다시 참여할 수 있습니다.'}
            {recordStatus === 'error' &&
              '잠시 집계 저장소 연결이 원활하지 않습니다. 내 인생 아카이브에는 이미 저장되었습니다.'}
          </p>
        )}

        {/* 3 Lifespan Summary Numbers */}
        <div className="mt-4 grid grid-cols-3 gap-3 border-b border-[var(--border-hairline)] pb-4 tabular-num">
          <div>
            <div className="text-[11px] text-[var(--ink-muted)]">평균 수명</div>
            <div className="mt-0.5 text-[16px] font-bold text-[var(--ink-primary)]">
              <span className="font-mono-num">{activeTierStats.avgLifespanAge}</span>세
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--ink-muted)]">60세 은퇴 정산</div>
            <div className="mt-0.5 text-[16px] font-bold text-[var(--ink-primary)]">
              <span className="font-mono-num">{activeTierStats.retired60SharePct}</span>%
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--ink-muted)]">100세 이상 장수</div>
            <div className="mt-0.5 text-[16px] font-bold text-[var(--ink-primary)]">
              <span className="font-mono-num">{activeTierStats.cyberLongevitySharePct}</span>%
            </div>
          </div>
        </div>

        {/* Wealth Band + Life Axis 2-Column Breakdown */}
        <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-[var(--ink-secondary)]">최종 자산 구간</div>
            {activeTierStats.wealthBands.map((item) => {
              const isMine = item.key === result.openEnding.wealthBand;
              return (
                <div key={item.key}>
                  <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                    <span
                      className={
                        isMine
                          ? 'font-bold text-[var(--accent-ink)]'
                          : 'font-medium text-[var(--ink-primary)]'
                      }
                    >
                      {isMine ? `내 구간 ${item.label}` : item.label}
                    </span>
                    <span className="shrink-0 font-mono-num text-xs font-bold text-[var(--ink-secondary)]">
                      {item.sharePct}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden bg-[var(--surface-recessed)]">
                    <div
                      className="h-full"
                      style={{
                        width: `${Math.min(100, item.sharePct)}%`,
                        backgroundColor: isMine ? 'var(--brand-coral)' : 'var(--border-strong)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-bold text-[var(--ink-secondary)]">삶의 핵심 축</div>
            {displayedLifeAxes.map((item) => {
              const isMine = item.key === result.openEnding.lifeAxis;
              return (
                <div key={item.key}>
                  <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                    <span
                      className={
                        isMine
                          ? 'font-bold text-[var(--accent-ink)]'
                          : 'font-medium text-[var(--ink-primary)]'
                      }
                    >
                      {isMine ? `내 궤적 ${item.label}` : item.label}
                    </span>
                    <span className="shrink-0 font-mono-num text-xs font-bold text-[var(--ink-secondary)]">
                      {item.sharePct}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden bg-[var(--surface-recessed)]">
                    <div
                      className="h-full"
                      style={{
                        width: `${Math.min(100, item.sharePct)}%`,
                        backgroundColor: isMine ? 'var(--brand-coral)' : 'var(--border-strong)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-6">
          <InvestorLifeArchiveDrawer
            archive={archive}
            open={archiveOpen}
            onToggle={onToggleArchive}
          />
        </div>
      </div>

      <p className="border-t border-[var(--border-hairline)] pt-4 text-center text-xs text-[var(--ink-muted)]">
        모든 금액은 체감 비교를 위해 현재 구매력 기준으로 환산한 시뮬레이션 수치입니다. 참고용 지표이며 매매 권유가 아닙니다.
      </p>
    </div>
  );
}
