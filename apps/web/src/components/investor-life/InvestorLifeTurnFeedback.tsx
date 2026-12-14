import { useEffect, useRef, useState, type RefObject } from 'react';
import type { ResultBeatPayload } from '../../lib/investor-life/story-immersion.js';
import type { LifeStats, TurnTransitionSummary } from '../../lib/investor-life/types.js';
import {
  buildTurnDeltaBreakdownParts,
  compactBreakdownLabel,
  formatSignedMan,
  getBreakdownToneClass,
  getDeltaToneClass,
  STAT_KEYS,
  type TurnDeltaBreakdownPart,
} from './investor-life-ui-helpers.js';

export function useScrollMoreHint(
  scrollRef: RefObject<HTMLDivElement | null>,
  contentKey: string | number,
  resetScrollTop = true,
): boolean {
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof window === 'undefined') {
      setHasMore(false);
      return;
    }
    if (resetScrollTop) {
      el.scrollTop = 0;
    }

    const measure = () => {
      const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
      setHasMore(remaining > 4);
    };

    const rafId = window.requestAnimationFrame(measure);
    el.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
      if (el.firstElementChild) ro.observe(el.firstElementChild);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [scrollRef, contentKey, resetScrollTop]);

  return hasMore;
}

export function ScrollMoreFadeHint({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <div
      aria-hidden="true"
      data-il-scroll-fade
      data-testid="il-scroll-more-hint"
      className="pointer-events-none absolute right-0 bottom-0 left-0 flex h-3.5 items-end justify-end pr-1.5"
    >
      <svg
        width="11"
        height="6"
        viewBox="0 0 11 6"
        fill="none"
        className="text-[var(--ink-muted)]"
      >
        <path
          d="M1.25 1.25L5.5 5L9.75 1.25"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

function BreakdownTokens({
  parts,
  shrink = false,
  compactMobile = false,
  withDividers = false,
}: {
  parts: readonly TurnDeltaBreakdownPart[];
  shrink?: boolean;
  compactMobile?: boolean;
  withDividers?: boolean;
}) {
  return (
    <>
      {parts.map((part, idx) => {
        const shortLabel = compactMobile ? compactBreakdownLabel(part.label) : part.label;
        const dividerCls =
          withDividers && idx > 0
            ? 'border-l border-[var(--il-dio-floor-line)] pl-1 sm:pl-2 lg:pl-2.5'
            : '';
        return (
          <span
            key={part.id}
            className={`${shrink ? 'shrink-0' : ''} ${dividerCls}`.trim() || undefined}
          >
            {shortLabel !== part.label ? (
              <>
                <span className="sm:hidden">{shortLabel}</span>
                <span className="hidden sm:inline">{part.label}</span>
              </>
            ) : (
              part.label
            )}{' '}
            <span className={`font-semibold ${getBreakdownToneClass(part.tone)}`}>
              {part.valueText}
            </span>
          </span>
        );
      })}
    </>
  );
}

export function InvestorLifeTurnFeedbackBar({
  transition,
}: {
  transition: TurnTransitionSummary;
}) {
  const breakdownParts = buildTurnDeltaBreakdownParts(transition);
  const hasCashflowShift = transition.incomeDeltaMan !== 0 || transition.livingCostDeltaMan !== 0;
  const showSubline = breakdownParts.length > 0 || hasCashflowShift;
  const cashflowCls =
    breakdownParts.length > 0
      ? 'hidden shrink-0 border-l border-[var(--il-dio-floor-line)] pl-2.5 lg:inline'
      : 'shrink-0';
  const livingCostDividerCls =
    breakdownParts.length > 0 || transition.incomeDeltaMan !== 0
      ? 'border-l border-[var(--il-dio-floor-line)] pl-1 sm:pl-2 lg:pl-2.5'
      : '';
  const accentBarCls =
    transition.netWorthDeltaMan > 0
      ? 'bg-[var(--semantic-benefit)]'
      : transition.netWorthDeltaMan < 0
        ? 'bg-[var(--semantic-pressure)]'
        : 'bg-[var(--accent-border)]';

  return (
    <div
      data-testid="il-last-feedback"
      data-has-breakdown={showSubline ? 'true' : undefined}
      className="flex shrink-0 items-stretch gap-2 border-b border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] px-3 py-1.5 text-[11px] leading-snug text-[var(--ink-secondary)] lg:gap-2.5 lg:px-5 lg:py-2.5 lg:text-xs"
    >
      <span aria-hidden="true" className={`w-0.5 shrink-0 self-stretch rounded-[2px] ${accentBarCls}`} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-x-2">
          <p data-il-last-outcome className="min-w-0 flex-1 line-clamp-1">
            <span className="mr-1.5 border-r border-[var(--il-dio-floor-line)] pr-1.5 tabular-num font-bold text-[var(--accent-ink)]">
              {transition.yearsElapsed === 0 ? (
                transition.skippedNote?.includes('같은 해') ? (
                  <>
                    <span className="font-mono-num">{transition.toAge}</span>세 연속 분기
                  </>
                ) : (
                  <>
                    <span className="font-mono-num">{transition.toAge}</span>세
                  </>
                )
              ) : (
                <>
                  <span className="font-mono-num">{transition.fromAge}</span>→
                  <span className="font-mono-num">{transition.toAge}</span>세
                </>
              )}
            </span>
            <span className="break-keep text-[var(--ink-primary)]">{transition.outcomeText}</span>
          </p>
          {transition.netWorthDeltaMan !== 0 && (
            <span
              data-testid="il-last-nw-delta"
              className={`shrink-0 whitespace-nowrap tabular-num font-bold ${getDeltaToneClass(transition.netWorthDeltaMan)}`}
            >
              {formatSignedMan(transition.netWorthDeltaMan)}
            </span>
          )}
        </div>
        {showSubline && (
          <div
            data-testid="il-last-nw-breakdown"
            className="mt-0.5 flex items-baseline gap-x-1 overflow-hidden whitespace-nowrap tabular-num text-[10px] leading-snug text-[var(--ink-muted)] sm:gap-x-2 lg:gap-x-2.5 lg:text-xs"
          >
            <BreakdownTokens parts={breakdownParts} shrink compactMobile withDividers />
            {transition.incomeDeltaMan !== 0 && (
              <span className={cashflowCls}>
                연 소득{' '}
                <span className={`font-semibold ${getDeltaToneClass(transition.incomeDeltaMan)}`}>
                  {formatSignedMan(transition.incomeDeltaMan)}
                </span>
              </span>
            )}
            {transition.livingCostDeltaMan !== 0 && (
              <span
                className={`${breakdownParts.length > 0 ? 'hidden shrink-0 lg:inline' : 'shrink-0'} ${livingCostDividerCls}`.trim()}
              >
                연 생활비{' '}
                <span
                  className={`font-semibold ${getDeltaToneClass(transition.livingCostDeltaMan, true)}`}
                >
                  {formatSignedMan(transition.livingCostDeltaMan)}
                </span>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function InvestorLifeResultBeatCard({
  beat,
  getStatDisplay,
  onDismiss,
}: {
  beat: ResultBeatPayload;
  getStatDisplay: (key: keyof LifeStats) => { label: string; shortLabel: string };
  onDismiss: () => void;
}) {
  const breakdownParts = buildTurnDeltaBreakdownParts({
    fromYear: beat.fromYear ?? beat.year,
    toYear: beat.toYear,
    yearsElapsed: beat.yearsElapsed,
    netWorthDeltaMan: beat.netWorthDeltaMan,
    choiceNetWorthDeltaMan: beat.choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: beat.marketCompoundDeltaMan,
    cashflowDeltaMan: beat.cashflowDeltaMan,
  });

  const hasLedgerRow =
    beat.netWorthDeltaMan !== 0 ||
    (beat.incomeDeltaMan ?? 0) !== 0 ||
    (beat.livingCostDeltaMan ?? 0) !== 0 ||
    STAT_KEYS.some((k) => beat.statDeltas[k] !== 0);

  const beatScrollRef = useRef<HTMLDivElement | null>(null);
  const continueBtnRef = useRef<HTMLButtonElement | null>(null);
  const beatKey = `${beat.year}:${beat.age}:${beat.headlineTag}:${beat.choiceLabel}:${beat.outcomeText.length}`;
  const hasMoreBelow = useScrollMoreHint(beatScrollRef, beatKey);

  useEffect(() => {
    if (typeof document === 'undefined' || document.querySelector('[data-testid="il-drawer"]')) {
      return;
    }
    continueBtnRef.current?.focus({ preventScroll: true });
  }, [beatKey]);

  const beatAccentBarCls =
    beat.tone === 'negative'
      ? 'bg-[var(--semantic-pressure)]'
      : beat.netWorthDeltaMan > 0
        ? 'bg-[var(--semantic-benefit)]'
        : 'bg-[var(--brand-coral)]';

  return (
    <div data-testid="il-result-beat" className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 max-h-full flex-1 flex-col md:mx-auto md:my-auto md:w-full md:max-w-[624px] md:flex-initial lg:mx-0 lg:max-w-none">
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={beatScrollRef}
            data-il-beat-scroll
            className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
          >
          <div
            data-il-beat-header
            className="mb-2.5 shrink-0 border-b border-[var(--border-hairline)] pb-2 md:mb-4 md:pb-3 lg:mb-5 lg:pb-3.5"
          >
            <div
              aria-hidden="true"
              className={`mb-2 hidden h-0.5 w-7 md:block ${
                beat.tone === 'negative' ? 'bg-[var(--semantic-pressure)]' : 'bg-[var(--brand-coral)]'
              }`}
            />
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span
                className={`text-[21px] font-bold leading-none tracking-[-0.02em] md:text-2xl lg:text-2xl ${
                  beat.tone === 'negative'
                    ? 'text-[var(--semantic-pressure)]'
                    : 'text-[var(--accent-ink)]'
                }`}
              >
                <span className="font-mono-num">{beat.year}</span>년
              </span>
              <span className="text-[12.5px] font-semibold text-[var(--ink-secondary)] md:text-sm">
                <span className="font-mono-num">{beat.age}</span>세 {beat.headlineTag}
              </span>
            </div>
            <p className="mt-1 break-keep text-[11.5px] text-[var(--ink-muted)] md:mt-1.5 md:text-xs">
              {beat.choiceLabel}
            </p>
          </div>

          <div data-il-beat-body className="my-auto py-1.5 md:my-0 md:py-2">
            <p
              data-il-beat-outcome
              className="font-editorial-serif break-keep text-[16px] font-bold leading-relaxed text-[var(--ink-primary)] md:text-lg lg:text-xl"
            >
              {beat.outcomeText}
            </p>

            {(hasLedgerRow || breakdownParts.length > 0) && (
              <div className="mt-3.5 flex items-stretch gap-2 border-y border-[var(--il-dio-floor-line)] bg-[var(--il-tint-soft)] px-2.5 py-2 lg:mt-5 lg:gap-2.5 lg:px-3.5 lg:py-2.5">
                <span
                  aria-hidden="true"
                  className={`w-0.5 shrink-0 self-stretch rounded-[2px] ${beatAccentBarCls}`}
                />
                <div className="min-w-0 flex-1">
                  {hasLedgerRow && (
                    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[12.5px] tabular-num lg:text-sm">
                      {beat.netWorthDeltaMan !== 0 && (
                        <span className={`font-bold ${getDeltaToneClass(beat.netWorthDeltaMan)}`}>
                          {beat.yearsElapsed > 1 ? `${beat.age}→${beat.toAge}세 순자산` : '순자산'}{' '}
                          {formatSignedMan(beat.netWorthDeltaMan)}
                        </span>
                      )}
                      {beat.incomeDeltaMan !== undefined && beat.incomeDeltaMan !== 0 && (
                        <span className={`font-semibold ${getDeltaToneClass(beat.incomeDeltaMan)}`}>
                          연 소득 {formatSignedMan(beat.incomeDeltaMan)}
                        </span>
                      )}
                      {beat.livingCostDeltaMan !== undefined && beat.livingCostDeltaMan !== 0 && (
                        <span
                          className={`font-semibold ${getDeltaToneClass(beat.livingCostDeltaMan, true)}`}
                        >
                          연 생활비 {formatSignedMan(beat.livingCostDeltaMan)}
                        </span>
                      )}
                      {STAT_KEYS.map((key) => {
                        const delta = beat.statDeltas[key];
                        if (delta === 0) return null;
                        return (
                          <span key={key} className={`font-semibold ${getDeltaToneClass(delta)}`}>
                            {getStatDisplay(key).label} {delta > 0 ? `+${delta}` : delta}
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {breakdownParts.length > 0 && (
                    <div
                      data-testid="il-result-beat-breakdown"
                      className={`${hasLedgerRow ? 'mt-1.5 border-t border-[var(--border-hairline)] pt-1.5' : ''} flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 tabular-num text-[11.5px] text-[var(--ink-muted)] lg:text-xs`}
                    >
                      <BreakdownTokens parts={breakdownParts} withDividers />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          </div>
          <ScrollMoreFadeHint visible={hasMoreBelow} />
        </div>

        <div data-il-beat-actions className="mt-auto shrink-0 pt-2.5 md:mt-5 md:pt-2 lg:mt-6">
          <button
            ref={continueBtnRef}
            type="button"
            data-testid="il-result-beat-continue"
            onClick={onDismiss}
            className="inline-flex w-full cursor-pointer items-center justify-center rounded-sm bg-[var(--ink-primary)] px-6 py-3 text-[14px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 md:w-auto md:px-7 lg:text-sm"
          >
            {beat.yearsElapsed === 0
              ? beat.isSameYearChain
                ? `${beat.toYear}년 같은 해 다음 분기로`
                : `${beat.toYear}년 활동 허브로 돌아가기`
              : `${beat.toYear}년 ${beat.toAge}세로 이어가기`}
          </button>
          <p className="mt-2 hidden text-[11.5px] text-[var(--ink-muted)] lg:block">
            Enter 또는 숫자키 1로 바로 넘어가기
          </p>
        </div>
      </div>
    </div>
  );
}
