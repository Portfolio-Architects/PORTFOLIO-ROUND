import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  trackLifeEndingReaction,
  trackLifeShare,
  trackLifeStatsSubmit,
} from '../../lib/analytics-events.js';
import type { LifeArchiveStorage } from '../../lib/investor-life/archive-storage.js';
import {
  derivePortraitSpec,
  resolveEffectiveAvatar,
} from '../../lib/investor-life/avatar-diorama.js';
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
import { InvestorLifeChallengeComparison } from './InvestorLifeChallengeComparison.tsx';
import { InvestorLifeChart } from './InvestorLifeChart.tsx';
import { InvestorLifeEpilogueStats, type StatsRecordStatus } from './InvestorLifeEpilogueStats.tsx';
import { InvestorLifeGrowthAlbum } from './InvestorLifeGrowthAlbum.tsx';
import {
  ENDING_REACTION_OPTIONS,
  getOrCreateSessionId,
  getStatToneClass,
  STAT_KEYS,
} from './investor-life-ui-helpers.js';
import { InvestorLifeCumulativeLedgerPanel } from './InvestorLifeLedgerPanels.tsx';
import { InvestorLifeAvatarPortrait } from './InvestorLifePortraitSvg.tsx';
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
  const [recordStatus, setRecordStatus] = useState<StatsRecordStatus>('idle');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'shared'>('idle');
  const [pngBusy, setPngBusy] = useState(false);
  const copyTimerRef = useRef<number | undefined>(undefined);
  const endingTitleRef = useRef<HTMLHeadingElement | null>(null);
  const reactionFeedbackRef = useRef<HTMLSpanElement | null>(null);
  const [reactionCode, setReactionCode] = useState<TelemetryReactionCode | null>(null);
  const [reactionBusy, setReactionBusy] = useState(false);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!document.activeElement || document.activeElement === document.body) {
      endingTitleRef.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    if (reactionCode === null || typeof document === 'undefined') return;
    const active = document.activeElement as HTMLElement | null;
    if (
      !active ||
      active === document.body ||
      active.closest('[data-testid="il-ending-reaction"]')
    ) {
      reactionFeedbackRef.current?.focus({ preventScroll: true });
    }
  }, [reactionCode]);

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
    const mine =
      activeTierStats.lifeAxes.find((item) => item.key === myAxis) ?? {
        key: myAxis,
        label: result.openEnding.lifeAxisLabel,
        count: 0,
        sharePct: 0,
      };
    return top6.length >= 6 ? [...top6.slice(0, 5), mine] : [...top6, mine];
  }, [activeTierStats.lifeAxes, result?.openEnding.lifeAxis, result?.openEnding.lifeAxisLabel]);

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

  const finalPortraitSpec = useMemo(() => {
    const finalAge = result?.finalAge ?? simState.age;
    const finalYear = result?.finalYear ?? simState.year;
    return derivePortraitSpec({
      avatar: resolveEffectiveAvatar(simState),
      age: finalAge,
      year: finalYear,
      career: simState.career,
      bioAugmentLevel: simState.bioAugmentLevel,
      lifeAxis: result?.openEnding.lifeAxis,
      mood: simState.stats.happiness >= 55 ? 'joy' : 'calm',
    });
  }, [simState, result]);

  if (!result) return null;

  const epilogueArt = resolveEpilogueSceneArt(
    simState.profile.birthYear,
    result.finalYear,
    `${adaptiveBirthCity} 출발`,
  );

  return (
    <div
      data-testid="il-epilogue-stage"
      className="il-folio-sheet flex flex-col gap-6 border-t-2 border-t-[var(--border-ink)] border-x border-b border-[var(--border-hairline)] bg-[var(--surface-content)] px-4 py-5 sm:gap-7 sm:p-8"
    >
      {/* Top Open Ending Colophon with Final Character Portrait, Sunset Plate & 2-Column Editorial Spread */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-[var(--border-ink)] pb-3 sm:pb-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <InvestorLifeAvatarPortrait
              spec={finalPortraitSpec}
              size={48}
              testId="il-ending-portrait"
              label={`${simState.profile.characterName} 최종 초상`}
              className="h-11 w-11 sm:h-12 sm:w-12"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs">
                <span
                  data-testid="il-ending-character-name"
                  className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]"
                >
                  {simState.profile.characterName}
                </span>
                <span
                  data-testid="il-ending-axis"
                  className="font-bold text-[var(--accent-ink)]"
                >
                  {result.openEnding.lifeAxisLabel}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11.5px] text-[var(--ink-secondary)] sm:gap-x-2.5 sm:text-xs">
                <span className="whitespace-nowrap">
                  <span className="font-mono-num">{simState.profile.birthYear}</span>~
                  <span className="font-mono-num">{result.finalYear}</span> (
                  {result.openEnding.lifespanLabel})
                </span>
                <span
                  data-il-colophon-turns
                  className="whitespace-nowrap border-l border-[var(--il-dio-floor-line)] pl-2 text-[var(--ink-muted)]"
                >
                  총 <span className="font-mono-num">{result.turnCount}</span>회 선택
                </span>
              </div>
              <div
                data-il-ending-origin-mobile
                className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[11px] text-[var(--ink-muted)] sm:hidden"
              >
                <span>{adaptiveBirthCity}</span>
                <span className="border-l border-[var(--il-dio-floor-line)] pl-2">
                  {currentTierMeta.shortLabel}
                </span>
              </div>
            </div>
          </div>
          <div className="hidden items-baseline gap-2 text-xs font-medium text-[var(--ink-secondary)] sm:flex">
            <span>{adaptiveBirthCity}</span>
            <span className="border-l border-[var(--il-dio-floor-line)] pl-2 text-[var(--ink-muted)]">
              {currentTierMeta.shortLabel}
            </span>
          </div>
        </div>

        {/* Sunset Epilogue Illustration Plate */}
        <InvestorLifeScenePlate
          art={epilogueArt}
          variant="epilogue"
          priority={true}
          className="mt-4"
        />

        {/* Editorial 2-Column Life Monograph Spread (Narrative Left + Warm Arrival Ledger Right) */}
        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-7">
          <div className="min-w-0 lg:col-span-7">
            <h2
              ref={endingTitleRef}
              tabIndex={-1}
              data-testid="il-ending-title"
              className="font-editorial-serif break-keep text-[23px] font-bold leading-[1.3] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]"
            >
              {result.openEnding.title}
            </h2>
            <p className="mt-2.5 break-keep text-[15px] font-semibold leading-[1.6] text-[var(--ink-primary)]">
              {result.openEnding.subtitle}
            </p>
            <div className="mt-3.5 max-w-[68ch] space-y-2.5 text-[14.5px] leading-[1.8] text-[var(--ink-secondary)]">
              {result.openEnding.paragraphs.map((para, i) => (
                <p key={i} className="break-keep">
                  {para}
                </p>
              ))}
            </div>
            <p className="font-editorial-serif mt-4 border-y border-[var(--il-dio-floor-line)] py-3 break-keep text-[14px] font-semibold leading-[1.6] text-[var(--ink-primary)]">
              {result.openEnding.legacyLine}
            </p>

            {activeChallenge && (
              <InvestorLifeChallengeComparison
                challenge={activeChallenge}
                myResult={result}
                birthYear={simState.profile.birthYear}
                myCharacterName={simState.profile.characterName}
                myPortraitSpec={finalPortraitSpec}
              />
            )}
          </div>

          <aside className="min-w-0 border border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] p-3 sm:p-5 lg:col-span-5">
            {/* Key Arrival Metrics (2x2 Clean Hairline Grid) */}
            <div className="grid grid-cols-2 border-b border-[var(--border-hairline)] pb-3.5">
              <div className="min-w-0 border-r border-b border-[var(--border-hairline)] pr-2.5 pb-3 tabular-num sm:pr-3">
                <div className="text-[11px] text-[var(--ink-muted)]">최종 순자산</div>
                <div
                  data-testid="il-final-networth"
                  data-il-arrival-nw
                  className={`mt-1 whitespace-nowrap text-[15.5px] font-bold tracking-[-0.02em] sm:text-xl ${
                    result.finalNetWorthMan < 0
                      ? 'text-[var(--semantic-pressure)]'
                      : 'text-[var(--ink-primary)]'
                  }`}
                >
                  {formatKrwMan(result.finalNetWorthMan)}
                </div>
              </div>
              <div className="min-w-0 border-b border-[var(--border-hairline)] pl-2.5 pb-3 tabular-num sm:pl-3">
                <div className="text-[11px] text-[var(--ink-muted)]">같은 출발선 위치</div>
                <div className="mt-1 whitespace-nowrap text-[16px] font-bold text-[var(--accent-ink)] sm:text-xl">
                  상위 <span className="font-mono-num">{result.estimatedTopPercentile}</span>%
                </div>
              </div>
              <div className="min-w-0 border-r border-[var(--border-hairline)] pt-3 pr-2.5 tabular-num sm:pr-3">
                <div className="text-[11px] text-[var(--ink-muted)]">생애 최고 순자산</div>
                <div
                  data-il-arrival-nw
                  className={`mt-1 whitespace-nowrap text-[14.5px] font-bold tracking-[-0.02em] sm:text-base ${
                    result.peakNetWorthMan < 0
                      ? 'text-[var(--semantic-pressure)]'
                      : 'text-[var(--ink-primary)]'
                  }`}
                >
                  {formatKrwMan(result.peakNetWorthMan)}
                </div>
              </div>
              <div className="min-w-0 pt-3 pl-2.5 sm:pl-3">
                <div className="text-[11px] text-[var(--ink-muted)]">정착지 및 직업</div>
                <div className="mt-1 break-keep text-[13px] font-bold text-[var(--ink-primary)] sm:text-[13.5px]">
                  {currentRegionMeta.shortLabel} {simState.careerTitle}
                </div>
              </div>
            </div>

            {result.openEnding.statusSnapshot && (
              <div
                data-testid="il-ending-status-axes"
                className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] border-b border-[var(--border-hairline)] py-3"
              >
                <div className="min-w-0 pr-2">
                  <div className="text-[10.5px] text-[var(--ink-muted)]">관계</div>
                  <div className="mt-0.5 break-keep text-[12.5px] font-bold text-[var(--ink-primary)]">
                    {result.openEnding.statusSnapshot.relationshipLabel}
                  </div>
                </div>
                <div className="min-w-0 px-2">
                  <div className="text-[10.5px] text-[var(--ink-muted)]">신용</div>
                  <div
                    data-il-ending-credit
                    className={`mt-0.5 break-keep text-[12.5px] font-bold ${
                      result.openEnding.statusSnapshot.credit >= 76
                        ? 'text-[var(--semantic-benefit)]'
                        : result.openEnding.statusSnapshot.credit < 50
                          ? 'text-[var(--semantic-pressure)]'
                          : 'text-[var(--ink-primary)]'
                    }`}
                  >
                    {result.openEnding.statusSnapshot.creditLabel}
                  </div>
                </div>
                <div className="min-w-0 pl-2">
                  <div className="text-[10.5px] text-[var(--ink-muted)]">자산 성향</div>
                  <div className="mt-0.5 break-keep text-[12.5px] font-bold text-[var(--ink-primary)]">
                    {result.openEnding.statusSnapshot.stanceLabel}
                  </div>
                </div>
              </div>
            )}

            <p className="mt-3 break-keep text-[12.5px] leading-[1.6] text-[var(--ink-secondary)]">
              {result.peerComparisonLine}
            </p>

            {/* Final 4-Axis Calm Hair-Meters */}
            <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-[var(--border-hairline)] pt-3.5">
              {STAT_KEYS.map((key) => {
                const meta = getStatDisplay(key);
                return (
                  <div key={key} className="min-w-0">
                    <div className="flex items-baseline justify-between gap-1 text-[11.5px]">
                      <span className="truncate font-semibold text-[var(--ink-secondary)]">
                        {meta.label}
                      </span>
                      <span className="font-mono-num shrink-0 font-bold text-[var(--ink-primary)]">
                        {simState.stats[key]}
                      </span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-[2px] bg-[var(--il-dio-wall-alt)]">
                      <div
                        className={`h-full rounded-[2px] ${getStatToneClass(simState.stats[key])}`}
                        style={{ width: `${simState.stats[key]}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Share & Play Again Actions */}
            <div className="mt-4 flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-4">
              <button
                type="button"
                data-testid="il-copy-text-btn"
                onClick={handleCopyShareText}
                className="inline-flex w-full cursor-pointer items-center justify-center rounded-sm bg-[var(--ink-primary)] px-4 py-2.5 text-[13.5px] font-bold text-[var(--surface-content)] transition-opacity hover:opacity-90"
              >
                {copyStatus === 'copied'
                  ? '복사됨'
                  : copyStatus === 'shared'
                    ? '공유 완료'
                    : activeChallenge
                      ? '맞도전장 공유하기'
                      : '도전장 공유하기'}
              </button>
              <span role="status" className="sr-only">
                {copyStatus === 'copied'
                  ? '도전장 링크와 요약을 복사했습니다.'
                  : copyStatus === 'shared'
                    ? '도전장을 공유했습니다.'
                    : ''}
              </span>
              <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                <button
                  type="button"
                  data-testid="il-download-png-btn"
                  disabled={pngBusy}
                  onClick={handleDownloadPng}
                  className="inline-flex min-h-9 cursor-pointer items-center justify-center whitespace-nowrap rounded-sm border border-[var(--border-strong)] bg-[var(--surface-content)] px-1.5 py-2 text-[11px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] transition-colors hover:bg-[var(--il-dio-wall-alt)] sm:px-2.5 sm:text-xs sm:tracking-normal"
                >
                  {pngBusy ? '카드 생성 중' : 'PNG 인생 카드 저장'}
                </button>
                <button
                  type="button"
                  data-testid="il-play-again-btn"
                  onClick={onPlayAgain}
                  className="inline-flex min-h-9 cursor-pointer items-center justify-center whitespace-nowrap rounded-sm border border-[var(--border-hairline)] bg-[var(--surface-content)] px-1.5 py-2 text-[11px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--il-dio-wall-alt)] sm:px-2.5 sm:text-xs sm:tracking-normal"
                >
                  새로운 인생 태어나기
                </button>
              </div>
            </div>
          </aside>
        </div>

        {/* Minimal Editorial Hairline Ending Reaction Strip */}
        <div
          data-testid="il-ending-reaction"
          className="mt-5 flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-3.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3"
        >
          <div className="flex items-baseline justify-between gap-2 sm:justify-start sm:gap-2.5">
            <span className="font-medium text-[var(--ink-secondary)]">이 인생은 어땠나요</span>
            {reactionCode !== null && (
              <span
                ref={reactionFeedbackRef}
                tabIndex={-1}
                role="status"
                data-testid="il-reaction-feedback"
                className="text-[11.5px] text-[var(--ink-muted)] sm:border-l sm:border-[var(--il-dio-floor-line)] sm:pl-2.5 sm:text-xs"
              >
                의견을 남겼습니다
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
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
                  className={`inline-flex min-h-9 items-center rounded-sm border px-3 py-1.5 transition-colors sm:min-h-[32px] sm:px-2.5 sm:py-1 ${
                    selected
                      ? 'border-[var(--accent-border)] bg-[var(--il-dio-wall)] font-bold text-[var(--accent-ink)]'
                      : reactionCode !== null
                        ? 'cursor-default border-[var(--border-hairline)] text-[var(--ink-muted)]'
                        : 'cursor-pointer border-[var(--il-dio-floor-line)] bg-[var(--il-tint-soft)] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--il-dio-wall)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Epilogue Life Growth Album — Star Illustrated Showcase Immediately Beneath Opening Spread */}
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
            <div className="mt-4">
              <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[11.5px] text-[var(--ink-secondary)]">
                <span className="font-bold text-[var(--ink-primary)]">선택의 나비효과</span>
                <span className="text-[var(--ink-muted)]">
                  <span className="font-mono-num">{Math.min(3, result.butterflyEffects.length)}</span>건
                </span>
              </div>
              <ul className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                {result.butterflyEffects.slice(0, 3).map((item, idx) => (
                  <li
                    key={item.habit}
                    data-il-butterfly-item
                    className="grid grid-cols-[1.5rem_1fr] items-baseline gap-x-2 py-2.5"
                  >
                    <span className="font-mono-num text-[11px] font-bold text-[var(--accent-ink)]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <div className="break-keep text-[13px] font-bold text-[var(--ink-primary)]">
                        {item.habit}
                      </div>
                      <p className="mt-0.5 break-keep text-[12.5px] leading-[1.6] text-[var(--ink-secondary)]">
                        {item.impact}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section
          data-testid="il-key-milestones"
          className="border-t border-[var(--border-hairline)] pt-6 md:border-t-0 md:pt-0 md:pl-6"
        >
          <h3 className="font-editorial-serif border-b border-[var(--border-ink)] pb-2.5 text-[17px] font-bold text-[var(--ink-primary)]">
            내 인생을 바꾼 결정적 분기
          </h3>
          {result.keyMilestones.length > 0 ? (
            <ul className="mt-3 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
              {[...result.keyMilestones].reverse().map((m, idx) => (
                <li
                  key={`${m.age}-${m.eventId}-${idx}`}
                  data-il-milestone-row
                  className="grid grid-cols-[3.125rem_1fr] items-baseline gap-x-3 py-2.5"
                >
                  <span className="shrink-0 whitespace-nowrap text-xs font-bold text-[var(--accent-ink)]">
                    <span className="font-mono-num text-[13px]">{m.age}</span>세
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="min-w-0 break-keep font-bold text-[var(--ink-primary)]">
                        {m.milestoneTag || m.eventTitle}
                      </span>
                      <span
                        data-il-milestone-nw
                        className={`shrink-0 tabular-num text-xs font-semibold ${
                          m.netWorthMan < 0
                            ? 'text-[var(--semantic-pressure)]'
                            : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        {formatKrwMan(m.netWorthMan, { compact: true })}
                      </span>
                    </div>
                    <p className="mt-0.5 break-keep text-[12.5px] leading-[1.55] text-[var(--ink-secondary)]">
                      {m.outcomeText}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 break-keep text-[13px] leading-[1.6] text-[var(--ink-secondary)]">
              큰 파도보다 해마다 쌓은 작은 선택들이 모여 오늘의 완주를 만들었습니다.
            </p>
          )}
        </section>
      </div>

      {/* Anonymous Same-Birth-Tier Stats + Infinite Archive */}
      <InvestorLifeEpilogueStats
        activeTierStats={activeTierStats}
        displayedLifeAxes={displayedLifeAxes}
        result={result}
        recordStatus={recordStatus}
        archive={archive}
        archiveOpen={archiveOpen}
        onRecordAnonymousStats={handleRecordAnonymousStats}
        onToggleArchive={onToggleArchive}
      />

      <p className="border-t border-[var(--border-hairline)] pt-4 text-center text-xs text-[var(--ink-muted)]">
        모든 금액은 체감 비교를 위해 현재 구매력 기준으로 환산한 시뮬레이션 수치입니다. 참고용 지표이며 매매 권유가 아닙니다.
      </p>
    </div>
  );
}
