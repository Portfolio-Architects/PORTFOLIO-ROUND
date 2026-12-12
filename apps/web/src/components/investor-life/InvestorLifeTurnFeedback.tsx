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

function BreakdownTokens({
  parts,
  shrink = false,
  compactMobile = false,
}: {
  parts: readonly TurnDeltaBreakdownPart[];
  shrink?: boolean;
  compactMobile?: boolean;
}) {
  return (
    <>
      {parts.map((part) => {
        const shortLabel = compactMobile ? compactBreakdownLabel(part.label) : part.label;
        return (
          <span key={part.id} className={shrink ? 'shrink-0' : undefined}>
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
  const cashflowCls = breakdownParts.length > 0 ? 'hidden shrink-0 lg:inline' : 'shrink-0';

  return (
    <div
      data-testid="il-last-feedback"
      data-has-breakdown={showSubline ? 'true' : undefined}
      className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--surface-recessed)]/45 px-3 py-1.5 text-[11.5px] leading-[1.38] text-[var(--ink-secondary)] lg:px-6 lg:py-2.5 lg:text-[13px] lg:leading-[1.55]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <p data-il-last-outcome className="min-w-0 flex-1 line-clamp-2 lg:line-clamp-none">
          <span className="mr-1.5 font-bold text-[var(--ink-primary)]">
            {transition.yearsElapsed === 0
              ? transition.skippedNote?.includes('같은 해')
                ? `${transition.toAge}세 연속 분기`
                : `${transition.toAge}세`
              : `${transition.fromAge}→${transition.toAge}세`}
          </span>
          <span className="break-keep">{transition.outcomeText}</span>
        </p>
        {transition.netWorthDeltaMan !== 0 && (
          <span
            data-testid="il-last-nw-delta"
            className={`shrink-0 tabular-num font-bold ${getDeltaToneClass(transition.netWorthDeltaMan)}`}
          >
            {formatSignedMan(transition.netWorthDeltaMan)}
          </span>
        )}
      </div>
      {showSubline && (
        <div
          data-testid="il-last-nw-breakdown"
          className="mt-0.5 flex items-baseline gap-x-2 overflow-hidden whitespace-nowrap tabular-num text-[10.5px] leading-[1.35] text-[var(--ink-muted)] sm:gap-x-2.5 lg:flex-wrap lg:whitespace-normal lg:text-[11.5px]"
        >
          <BreakdownTokens parts={breakdownParts} shrink compactMobile />
          {transition.incomeDeltaMan !== 0 && (
            <span className={cashflowCls}>
              연 소득{' '}
              <span className={`font-semibold ${getDeltaToneClass(transition.incomeDeltaMan)}`}>
                {formatSignedMan(transition.incomeDeltaMan)}
              </span>
            </span>
          )}
          {transition.livingCostDeltaMan !== 0 && (
            <span className={cashflowCls}>
              연 생활비{' '}
              <span className={`font-semibold ${getDeltaToneClass(transition.livingCostDeltaMan, true)}`}>
                {formatSignedMan(transition.livingCostDeltaMan)}
              </span>
            </span>
          )}
        </div>
      )}
      {transition.skippedNote && (
        <p data-il-feedback-skipped className="mt-0.5 hidden text-[11.5px] text-[var(--ink-muted)] lg:block">
          {transition.skippedNote}
        </p>
      )}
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

  return (
    <div data-testid="il-result-beat" className="flex flex-1 flex-col">
      <div
        data-il-beat-header
        className="mb-2.5 shrink-0 border-b border-[var(--border-hairline)] pb-2 lg:mb-4 lg:pb-3"
      >
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span
            className={`text-[21px] font-bold leading-none tracking-[-0.03em] lg:text-[25px] ${
              beat.tone === 'negative'
                ? 'text-[var(--semantic-pressure)]'
                : 'text-[var(--accent-ink)]'
            }`}
          >
            <span className="font-mono-num">{beat.year}</span>년
          </span>
          <span className="text-[12.5px] font-semibold text-[var(--ink-secondary)] lg:text-[14px]">
            {beat.age}세 {beat.headlineTag}
          </span>
        </div>
        <p className="mt-1 break-keep text-[11.5px] text-[var(--ink-muted)] lg:text-[12.5px]">
          {beat.choiceLabel}
        </p>
      </div>

      <div data-il-beat-body className="my-auto py-1.5 lg:my-0 lg:py-2">
        <p
          data-il-beat-outcome
          className="font-editorial-serif break-keep text-[16px] font-bold leading-[1.58] text-[var(--ink-primary)] lg:text-[19px] lg:leading-[1.68]"
        >
          {beat.outcomeText}
        </p>

        {(beat.netWorthDeltaMan !== 0 ||
          (beat.incomeDeltaMan ?? 0) !== 0 ||
          (beat.livingCostDeltaMan ?? 0) !== 0 ||
          STAT_KEYS.some((k) => beat.statDeltas[k] !== 0)) && (
          <div className="mt-3.5 flex flex-wrap items-baseline gap-x-4 gap-y-1.5 border-t border-[var(--border-hairline)] pt-2.5 text-[12.5px] tabular-num lg:mt-4 lg:text-[13.5px]">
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
              <span className={`font-semibold ${getDeltaToneClass(beat.livingCostDeltaMan, true)}`}>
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
            className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 tabular-num text-[11.5px] text-[var(--ink-muted)] lg:text-[12.5px]"
          >
            <BreakdownTokens parts={breakdownParts} />
          </div>
        )}
      </div>

      <div className="mt-auto shrink-0 pt-2.5 lg:mt-5 lg:pt-2">
        <button
          type="button"
          data-testid="il-result-beat-continue"
          onClick={onDismiss}
          className="inline-flex w-full cursor-pointer items-center justify-center rounded-sm bg-[var(--ink-primary)] px-6 py-3 text-[14px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 lg:w-auto lg:text-[14.5px]"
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
  );
}
