import { useEffect, useMemo, useState } from 'react';
import {
  canQuickBuyHome,
  computeNetWorthMan,
  getVisibleChoices,
  resolveChoiceLabel,
  resolveEventDescription,
  resolveEventTitle,
} from '../../lib/investor-life/engine-core.js';
import {
  getAdaptiveHousingLabel,
  getAdaptiveMarketLabels,
  getAdaptiveStatLabels,
  getInvestDepthTier,
} from '../../lib/investor-life/era-context.js';
import { deriveLifeStatusProfile } from '../../lib/investor-life/status-axes.js';
import {
  deriveActiveForeshadowing,
  deriveEventMemoryLine,
  detectEventAtmosphere,
  getLifeChapter,
  isNewChapterEntry,
  type ResultBeatPayload,
} from '../../lib/investor-life/story-immersion.js';
import type {
  LifeSimState,
  LifeStats,
  PortfolioAllocation,
} from '../../lib/investor-life/types.js';
import {
  formatSignedMan,
  formatSignedPct,
  formatTurnDeltaBreakdown,
  STAT_KEYS,
} from './investor-life-ui-helpers.js';
import { InvestorLifeHud } from './InvestorLifeHud.tsx';
import {
  InvestorLifeChronicleList,
  InvestorLifeCumulativeLedgerPanel,
} from './InvestorLifeLedgerPanels.tsx';
import { InvestorLifeMobileSheet } from './InvestorLifeMobileSheet.tsx';
import { InvestorLifePortfolioPanel } from './InvestorLifePortfolioPanel.tsx';

export interface InvestorLifePlayingStageProps {
  simState: LifeSimState;
  pendingBeat: ResultBeatPayload | null;
  onDismissBeat: () => void;
  onChoose: (choiceId: string) => void;
  onApplyPreset: (allocation: PortfolioAllocation) => void;
  onAdjustAllocation: (key: keyof PortfolioAllocation, delta: number) => void;
  onQuickBuyHome: () => void;
  onQuickSellHome: () => void;
  onRestart: () => void;
}

export default function InvestorLifePlayingStage({
  simState,
  pendingBeat,
  onDismissBeat,
  onChoose,
  onApplyPreset,
  onAdjustAllocation,
  onQuickBuyHome,
  onQuickSellHome,
  onRestart,
}: InvestorLifePlayingStageProps) {
  const [mobileSheet, setMobileSheet] = useState<'none' | 'assets' | 'chronicle'>('none');
  const [chronicleTab, setChronicleTab] = useState<'ledger' | 'log'>('log');
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true,
  );
  const [confirmRestart, setConfirmRestart] = useState(false);

  // Track lg (1024px) breakpoint so mobile drawers & desktop inline sidebar never duplicate testids
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => {
      setIsDesktop(mq.matches);
      if (mq.matches) {
        setMobileSheet('none');
      }
    };
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  // Body scroll lock & Escape dismissal while a mobile bottom sheet is open
  useEffect(() => {
    if (mobileSheet === 'none' || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileSheet('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileSheet]);

  useEffect(() => {
    if (!confirmRestart) return;
    const timer = window.setTimeout(() => setConfirmRestart(false), 4000);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setConfirmRestart(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [confirmRestart]);

  useEffect(() => {
    setConfirmRestart(false);
  }, [simState.turnCount]);

  const visibleChoices = useMemo(() => {
    if (!simState.currentEvent) return [];
    return getVisibleChoices(simState.currentEvent, simState, simState.currentMarket);
  }, [simState]);

  // Keyboard shortcuts: Enter/Space/1 dismisses a major result beat; 1~5 picks choices on decision cards
  useEffect(() => {
    if (mobileSheet !== 'none') return;
    if (!pendingBeat && visibleChoices.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (pendingBeat) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === '1') {
          e.preventDefault();
          onDismissBeat();
        }
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= visibleChoices.length) {
        const chosen = visibleChoices[num - 1];
        if (chosen) {
          e.preventDefault();
          onChoose(chosen.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visibleChoices, mobileSheet, pendingBeat, onChoose, onDismissBeat]);

  const currentNetWorthMan = computeNetWorthMan(simState);
  const buyHomeInfo = canQuickBuyHome(simState);

  const depthTier = getInvestDepthTier(simState.investDepth);
  const statLabelItems = getAdaptiveStatLabels(depthTier);
  const marketLabels = getAdaptiveMarketLabels(simState.year, depthTier);
  const housingLabel = getAdaptiveHousingLabel(simState.housing, simState.year);
  const lifeStatus = useMemo(() => deriveLifeStatusProfile(simState), [simState]);
  const lifeChapter = useMemo(() => getLifeChapter(simState.age), [simState.age]);
  const enteringNewChapter = useMemo(() => isNewChapterEntry(simState), [simState]);
  const eventAtmosphere = useMemo(
    () =>
      simState.currentEvent
        ? detectEventAtmosphere(simState, simState.currentEvent, simState.currentMarket)
        : 'calm',
    [simState],
  );
  const eventMemoryLine = useMemo(
    () =>
      simState.currentEvent
        ? deriveEventMemoryLine(simState, simState.currentEvent, simState.currentMarket)
        : null,
    [simState],
  );
  const activeForeshadowing = useMemo(() => deriveActiveForeshadowing(simState), [simState]);
  const showFinancialTicker = simState.age >= 15 || depthTier !== 'everyday';
  const lastTurnBreakdown = simState.lastTransition
    ? formatTurnDeltaBreakdown(simState.lastTransition)
    : null;
  const pendingBeatBreakdown = pendingBeat
    ? formatTurnDeltaBreakdown({
        fromYear: pendingBeat.fromYear ?? pendingBeat.year,
        toYear: pendingBeat.toYear,
        yearsElapsed: pendingBeat.yearsElapsed,
        netWorthDeltaMan: pendingBeat.netWorthDeltaMan,
        choiceNetWorthDeltaMan: pendingBeat.choiceNetWorthDeltaMan,
        marketCompoundDeltaMan: pendingBeat.marketCompoundDeltaMan,
        cashflowDeltaMan: pendingBeat.cashflowDeltaMan,
      })
    : null;

  const getStatDisplay = (key: keyof LifeStats): { label: string; shortLabel: string } => {
    const found = statLabelItems.find((item) => item.key === key);
    return found ? { label: found.label, shortLabel: found.shortLabel } : { label: key, shortLabel: key };
  };

  if (!simState.currentEvent) return null;

  return (
    <div
      data-testid="il-playing-stage"
      className="flex flex-col gap-2 lg:block lg:space-y-5"
    >
      {/* Top Compact 2-Row HUD on Mobile / Full Profile Header on Desktop */}
      <InvestorLifeHud
        simState={simState}
        currentNetWorthMan={currentNetWorthMan}
        housingLabel={housingLabel}
        lifeStatus={lifeStatus}
        isDesktop={isDesktop}
        getStatDisplay={getStatDisplay}
        onOpenMobileSheet={(sheet) => {
          setIsDesktop(false);
          setMobileSheet(sheet);
        }}
      />

      {/* Main 2-Column Playing Grid */}
      <div data-il-play-grid className="flex flex-1 flex-col gap-2 lg:grid lg:grid-cols-12 lg:gap-5">
        {/* Left Main Event & Cumulative Chronicle Column */}
        <div data-il-play-col className="flex min-w-0 flex-1 flex-col gap-2 lg:col-span-8 lg:block lg:space-y-5">
          {/* Layer 1: Compact Turn + Auto-Skip Delta Strip */}
          {!pendingBeat && simState.lastTransition && (
            <div
              data-testid="il-last-feedback"
              className="shrink-0 border-y border-[var(--border-hairline)] py-1.5 text-[11.5px] leading-[1.4] text-[var(--ink-secondary)] lg:py-2.5 lg:text-[13px] lg:leading-[1.6]"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <p className="min-w-0 flex-1 line-clamp-2 lg:line-clamp-none">
                  <span className="mr-1.5 font-bold text-[var(--ink-primary)]">
                    {simState.lastTransition.yearsElapsed === 0
                      ? `${simState.lastTransition.toAge}세 연속 분기`
                      : `${simState.lastTransition.fromAge}→${simState.lastTransition.toAge}세`}
                  </span>
                  <span className="break-keep">{simState.lastTransition.outcomeText}</span>
                </p>
                {simState.lastTransition.netWorthDeltaMan !== 0 && (
                  <span
                    data-testid="il-last-nw-delta"
                    className={`shrink-0 tabular-num font-bold ${
                      simState.lastTransition.netWorthDeltaMan > 0
                        ? 'text-[var(--semantic-benefit)]'
                        : 'text-[var(--semantic-pressure)]'
                    }`}
                  >
                    {formatSignedMan(simState.lastTransition.netWorthDeltaMan)}
                  </span>
                )}
              </div>
              {lastTurnBreakdown && (
                <p
                  data-testid="il-last-nw-breakdown"
                  className="mt-0.5 tabular-num text-[10.5px] leading-[1.35] text-[var(--ink-muted)] lg:text-[11.5px]"
                >
                  {lastTurnBreakdown}
                </p>
              )}
              {simState.lastTransition.skippedNote && (
                <p className="mt-0.5 hidden text-[11.5px] text-[var(--ink-muted)] lg:block">
                  {simState.lastTransition.skippedNote}
                </p>
              )}
            </div>
          )}

          {/* Current Decision Card (or 1-Beat Inflection Result Card on Major Milestones) */}
          <div
            data-testid="il-event-card"
            data-il-atmosphere={pendingBeat ? (pendingBeat.tone === 'negative' ? 'crisis' : 'milestone') : eventAtmosphere}
            className={`flex flex-1 flex-col rounded-2xl border bg-[var(--surface-content)] p-3 lg:min-h-[430px] lg:p-6 ${
              pendingBeat
                ? pendingBeat.tone === 'negative'
                  ? 'border-[var(--semantic-pressure)]/35 border-t-2 border-t-[var(--semantic-pressure)]'
                  : 'border-[var(--border-strong)] border-t-2 border-t-[var(--ink-primary)]'
                : eventAtmosphere === 'crisis'
                  ? 'border-[var(--semantic-pressure)]/35 border-t-2 border-t-[var(--semantic-pressure)]'
                  : eventAtmosphere === 'milestone'
                    ? 'border-[var(--border-strong)] border-t-2 border-t-[var(--ink-primary)]'
                    : 'border-[var(--border-hairline)]'
            }`}
          >
            {pendingBeat ? (
              <div data-testid="il-result-beat" className="flex flex-1 flex-col">
                <div className="mb-3 shrink-0 border-b border-[var(--border-hairline)] pb-2 lg:mb-5 lg:pb-3">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span
                      className={`text-[21px] font-bold leading-none tracking-[-0.03em] lg:text-[26px] ${
                        pendingBeat.tone === 'negative'
                          ? 'text-[var(--semantic-pressure)]'
                          : 'text-[var(--accent-ink)]'
                      }`}
                    >
                      <span className="font-mono-num">{pendingBeat.year}</span>년
                    </span>
                    <span className="text-[12.5px] font-semibold text-[var(--ink-secondary)] lg:text-[14px]">
                      {pendingBeat.age}세 {pendingBeat.headlineTag}
                    </span>
                  </div>
                  <p className="mt-1 break-keep text-[11.5px] text-[var(--ink-muted)] lg:text-[12.5px]">
                    {pendingBeat.choiceLabel}
                  </p>
                </div>

                <div className="my-auto py-2 lg:py-4">
                  <p className="font-editorial-serif break-keep text-[16px] font-bold leading-[1.58] text-[var(--ink-primary)] lg:text-[20px] lg:leading-[1.68]">
                    {pendingBeat.outcomeText}
                  </p>

                  {(pendingBeat.netWorthDeltaMan !== 0 ||
                    STAT_KEYS.some((k) => pendingBeat.statDeltas[k] !== 0)) && (
                    <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-[12.5px] tabular-num lg:mt-5 lg:text-[13.5px]">
                      {pendingBeat.netWorthDeltaMan !== 0 && (
                        <span
                          className={`font-bold ${
                            pendingBeat.netWorthDeltaMan > 0
                              ? 'text-[var(--semantic-benefit)]'
                              : 'text-[var(--semantic-pressure)]'
                          }`}
                        >
                          순자산 {formatSignedMan(pendingBeat.netWorthDeltaMan)}
                        </span>
                      )}
                      {STAT_KEYS.map((key) => {
                        const delta = pendingBeat.statDeltas[key];
                        if (delta === 0) return null;
                        const meta = getStatDisplay(key);
                        return (
                          <span
                            key={key}
                            className={`font-semibold ${
                              delta > 0
                                ? 'text-[var(--semantic-benefit)]'
                                : 'text-[var(--semantic-pressure)]'
                            }`}
                          >
                            {meta.label} {delta > 0 ? `+${delta}` : delta}
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {pendingBeatBreakdown && (
                    <p
                      data-testid="il-result-beat-breakdown"
                      className="mt-1.5 tabular-num text-[11.5px] text-[var(--ink-muted)] lg:text-[12.5px]"
                    >
                      {pendingBeatBreakdown}
                    </p>
                  )}
                </div>

                <div className="mt-auto shrink-0 pt-3 lg:pt-5">
                  <button
                    type="button"
                    data-testid="il-result-beat-continue"
                    onClick={onDismissBeat}
                    className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl bg-[var(--ink-primary)] px-6 py-3 text-[14px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 lg:w-auto lg:text-[14.5px]"
                  >
                    {pendingBeat.yearsElapsed === 0
                      ? `${pendingBeat.toYear}년 같은 해 다음 분기로`
                      : `${pendingBeat.toYear}년 ${pendingBeat.toAge}세로 이어가기`}
                  </button>
                  <p className="mt-2 hidden text-[11.5px] text-[var(--ink-muted)] lg:block">
                    Enter 또는 숫자키 1로 바로 넘어가기
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Era / Market Context Line */}
                <div
                  data-il-event-meta
                  className="mb-2 shrink-0 border-b border-[var(--border-hairline)] pb-1.5 lg:mb-4 lg:pb-3"
                >
                  {showFinancialTicker ? (
                    <>
                      <div
                        data-testid="il-market-strip"
                        className="flex items-baseline justify-between gap-1 whitespace-nowrap text-[10.5px] text-[var(--ink-secondary)] sm:text-[11px] lg:flex-wrap lg:justify-start lg:gap-x-3.5 lg:gap-y-1 lg:text-[12px]"
                      >
                        <span>
                          <span className="lg:hidden">{marketLabels.krShort}</span>
                          <span className="hidden lg:inline">{marketLabels.krLabel}</span>{' '}
                          <span
                            className={`font-mono-num font-bold ${
                              simState.currentMarket.kospiPct >= 0
                                ? 'text-[var(--semantic-benefit)]'
                                : 'text-[var(--semantic-pressure)]'
                            }`}
                          >
                            {formatSignedPct(simState.currentMarket.kospiPct)}
                          </span>
                        </span>
                        <span>
                          <span className="lg:hidden">{marketLabels.usShort}</span>
                          <span className="hidden lg:inline">{marketLabels.usLabel}</span>{' '}
                          <span
                            className={`font-mono-num font-bold ${
                              simState.currentMarket.usStockKrwPct >= 0
                                ? 'text-[var(--semantic-benefit)]'
                                : 'text-[var(--semantic-pressure)]'
                            }`}
                          >
                            {formatSignedPct(simState.currentMarket.usStockKrwPct)}
                          </span>
                        </span>
                        <span>
                          {marketLabels.housingLabel}{' '}
                          <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                            {formatSignedPct(simState.currentMarket.housingPct)}
                          </span>
                        </span>
                        <span>
                          <span className="lg:hidden">{marketLabels.rateShort}</span>
                          <span className="hidden lg:inline">{marketLabels.rateLabel}</span>{' '}
                          <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                            {simState.currentMarket.loanRatePct.toFixed(1)}%
                          </span>
                        </span>
                      </div>
                      <p className="mt-1 hidden break-keep text-[12px] text-[var(--ink-muted)] lg:block">
                        {simState.currentMarket.headline}
                      </p>
                    </>
                  ) : (
                    <p
                      data-testid="il-era-headline"
                      className="break-keep text-[11.5px] text-[var(--ink-secondary)] lg:text-[12.5px]"
                    >
                      <span>{simState.currentMarket.headline}</span>
                    </p>
                  )}
                </div>

                <div
                  data-il-prompt-body
                  className="flex flex-1 flex-col justify-center py-1 lg:block lg:flex-none lg:py-0"
                >
                  {enteringNewChapter && (
                    <div
                      data-testid="il-chapter-banner"
                      data-il-chapter-banner
                      className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px] lg:mb-2 lg:text-[12px]"
                    >
                      <span className="font-bold text-[var(--ink-primary)]">
                        {lifeChapter.label}
                      </span>
                      <span className="text-[var(--ink-muted)]">{lifeChapter.subtitle}</span>
                    </div>
                  )}
                  <div
                    data-il-card-dateline
                    className="mb-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 lg:mb-2.5 lg:gap-x-2.5"
                  >
                    <span
                      data-testid="il-card-year"
                      data-il-card-year
                      className={`text-[21px] font-bold leading-none tracking-[-0.03em] lg:text-[26px] ${
                        eventAtmosphere === 'crisis'
                          ? 'text-[var(--semantic-pressure)]'
                          : 'text-[var(--accent-ink)]'
                      }`}
                    >
                      <span className="font-mono-num">{simState.year}</span>년
                    </span>
                    <span
                      data-il-card-era
                      className="text-[12px] font-semibold leading-none text-[var(--ink-secondary)] lg:text-[13.5px]"
                    >
                      {simState.currentMarket.eraTag}
                    </span>
                  </div>
                  <h2
                    data-testid="il-event-title"
                    className="font-editorial-serif break-keep text-[17px] font-bold leading-[1.28] tracking-[-0.024em] text-[var(--ink-primary)] lg:text-[22px] lg:leading-[1.36]"
                  >
                    {resolveEventTitle(simState.currentEvent, simState, simState.currentMarket)}
                  </h2>
                  <p
                    data-il-event-desc
                    className="mt-1 break-keep text-[12.5px] leading-[1.46] text-[var(--ink-secondary)] lg:mt-2.5 lg:text-[14.5px] lg:leading-[1.72]"
                  >
                    {resolveEventDescription(simState.currentEvent, simState, simState.currentMarket)}
                  </p>
                  {eventMemoryLine && (
                    <p
                      data-testid="il-memory-line"
                      data-il-memory-line
                      className="mt-1.5 break-keep text-[11.5px] leading-[1.42] text-[var(--ink-muted)] lg:mt-2 lg:text-[13px] lg:leading-[1.6]"
                    >
                      {eventMemoryLine}
                    </p>
                  )}
                </div>

                {/* 3~5 Equal-Weight 1-Line Choices */}
                <div data-il-choices-block className="mt-auto shrink-0 pt-2.5 lg:pt-5">
                  <div
                    data-il-choices-list
                    data-choice-count={visibleChoices.length}
                    className={`flex flex-col lg:gap-2.5 ${
                      visibleChoices.length >= 5 ? 'gap-1' : 'gap-1.5'
                    }`}
                  >
                    {visibleChoices.map((choice, idx) => (
                      <button
                        key={choice.id}
                        type="button"
                        data-testid={`il-choice-${idx}`}
                        data-choice-id={choice.id}
                        onClick={() => onChoose(choice.id)}
                        className={`group flex w-full cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-content)] text-left transition-colors duration-150 active:bg-[var(--surface-recessed)]/80 [@media(hover:hover)]:hover:border-[var(--border-strong)] [@media(hover:hover)]:hover:bg-[var(--surface-recessed)]/70 lg:gap-3 lg:px-4 lg:py-3 ${
                          visibleChoices.length >= 5 ? 'px-2.5 py-1.5' : 'px-3 py-2'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[var(--border-strong)] font-mono-num text-[11px] font-bold text-[var(--ink-secondary)] [@media(hover:hover)]:group-hover:border-[var(--ink-primary)] [@media(hover:hover)]:group-hover:text-[var(--ink-primary)]"
                        >
                          {idx + 1}
                        </span>
                        <span
                          data-il-choice-label
                          className="min-w-0 flex-1 break-keep text-[12.5px] font-semibold leading-[1.34] text-[var(--ink-primary)] [@media(hover:hover)]:group-hover:text-[var(--accent-ink)] lg:text-[14.5px] lg:font-bold lg:leading-[1.42]"
                        >
                          {resolveChoiceLabel(choice, simState, simState.currentMarket)}
                        </span>
                      </button>
                    ))}
                  </div>

                  {activeForeshadowing && (
                    <div
                      data-testid="il-foreshadowing"
                      data-il-foreshadowing
                      className="mt-2 flex items-baseline gap-2 border-t border-[var(--border-hairline)] pt-1.5 text-[11px] leading-[1.35] text-[var(--ink-secondary)] lg:mt-3 lg:pt-2.5 lg:text-[12px]"
                    >
                      <span className="shrink-0 font-semibold text-[var(--accent-ink)]">
                        진행 흐름
                      </span>
                      <span className="min-w-0 truncate">{activeForeshadowing}</span>
                    </div>
                  )}

                  <div
                    data-il-card-footer
                    className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-1.5 text-[11px] text-[var(--ink-muted)] lg:mt-4 lg:border-t-0 lg:pt-0 lg:text-[11.5px]"
                  >
                    <span className="min-w-0 truncate">
                      {!enteringNewChapter && (
                        <span className="mr-1.5 font-semibold text-[var(--ink-secondary)]">
                          {lifeChapter.label}
                        </span>
                      )}
                      <span className="font-mono-num font-semibold">{simState.age}</span>세 (
                      <span className="font-mono-num font-semibold">{simState.turnCount + 1}</span>
                      번째 선택)
                      <span className="hidden lg:inline">
                        {' '}
                        숫자키 <span className="font-mono-num">1</span>~
                        <span className="font-mono-num">{visibleChoices.length}</span> 단축 선택
                      </span>
                    </span>
                    {confirmRestart ? (
                      <span
                        data-testid="il-restart-confirm-group"
                        className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap"
                      >
                        <span className="font-medium text-[var(--ink-secondary)]">
                          다시 시작할까요?
                        </span>
                        <button
                          type="button"
                          data-testid="il-restart-confirm-btn"
                          onClick={onRestart}
                          className="cursor-pointer font-bold text-[var(--semantic-pressure)] underline underline-offset-4 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)]"
                        >
                          확인
                        </button>
                        <button
                          type="button"
                          data-testid="il-restart-cancel-btn"
                          onClick={() => setConfirmRestart(false)}
                          className="cursor-pointer font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)]"
                        >
                          취소
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-testid="il-restart-btn"
                        onClick={() => {
                          if (simState.turnCount >= 1) {
                            setConfirmRestart(true);
                          } else {
                            onRestart();
                          }
                        }}
                        className="shrink-0 cursor-pointer whitespace-nowrap font-semibold underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)]"
                      >
                        새 인생 다시 시작
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Layer 2: Desktop Inline Cumulative Ledger + Chronicle Panel */}
          {isDesktop && simState.chronicle.length > 0 && (
            <div
              data-testid="il-chronicle-feed"
              className="hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 lg:block"
            >
              <div className="flex items-baseline justify-between border-b border-[var(--border-hairline)] pb-2.5">
                <div className="flex items-baseline gap-4">
                  <button
                    type="button"
                    onClick={() => setChronicleTab('log')}
                    className={`cursor-pointer font-editorial-serif text-[15.5px] font-bold transition-colors ${
                      chronicleTab === 'log'
                        ? 'text-[var(--ink-primary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-8'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    살아온 연대기
                  </button>
                  <button
                    type="button"
                    data-testid="il-ledger-tab"
                    onClick={() => setChronicleTab('ledger')}
                    className={`cursor-pointer font-editorial-serif text-[15.5px] font-bold transition-colors ${
                      chronicleTab === 'ledger'
                        ? 'text-[var(--ink-primary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-8'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    선택 누적 영향
                  </button>
                </div>
                <span className="text-xs text-[var(--ink-muted)]">
                  누적 <span className="font-mono-num">{simState.chronicle.length}</span>회 선택
                </span>
              </div>
              <div className="mt-3 max-h-[280px] overflow-y-auto pr-1">
                {chronicleTab === 'ledger' ? (
                  <InvestorLifeCumulativeLedgerPanel simState={simState} />
                ) : (
                  <InvestorLifeChronicleList chronicle={simState.chronicle} />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Desktop Right Quick Portfolio & Housing Sidebar */}
        {isDesktop && (
          <aside
            data-testid="il-quick-panel"
            className="hidden min-w-0 space-y-4 lg:col-span-4 lg:block"
          >
            <InvestorLifePortfolioPanel
              simState={simState}
              inMobileSheet={false}
              buyHomeInfo={buyHomeInfo}
              onApplyPreset={onApplyPreset}
              onAdjustAllocation={onAdjustAllocation}
              onQuickBuyHome={onQuickBuyHome}
              onQuickSellHome={onQuickSellHome}
            />
          </aside>
        )}
      </div>

      {/* Mobile Bottom Sheet Modal Drawers (자산·주거 / 누적·연대기) */}
      {mobileSheet !== 'none' && (
        <InvestorLifeMobileSheet
          sheet={mobileSheet}
          chronicleTab={chronicleTab}
          simState={simState}
          buyHomeInfo={buyHomeInfo}
          onChangeChronicleTab={setChronicleTab}
          onClose={() => setMobileSheet('none')}
          onApplyPreset={onApplyPreset}
          onAdjustAllocation={onAdjustAllocation}
          onQuickBuyHome={onQuickBuyHome}
          onQuickSellHome={onQuickSellHome}
        />
      )}
    </div>
  );
}
