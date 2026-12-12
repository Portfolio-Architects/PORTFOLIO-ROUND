import { BIRTH_TIER_META, formatKrwMan, REGION_META } from '../../lib/investor-life/birth.js';
import type { LifeStatusProfile } from '../../lib/investor-life/status-axes.js';
import type { LifeSimState, LifeStats } from '../../lib/investor-life/types.js';
import { getStatToneClass, STAT_KEYS } from './investor-life-ui-helpers.js';

export interface InvestorLifeHudProps {
  simState: LifeSimState;
  currentNetWorthMan: number;
  housingLabel: string;
  lifeStatus: LifeStatusProfile;
  isDesktop: boolean;
  getStatDisplay: (key: keyof LifeStats) => { label: string; shortLabel: string };
  onOpenMobileSheet: (sheet: 'assets' | 'chronicle') => void;
}

export function InvestorLifeHud({
  simState,
  currentNetWorthMan,
  housingLabel,
  lifeStatus,
  isDesktop,
  getStatDisplay,
  onOpenMobileSheet,
}: InvestorLifeHudProps) {
  const currentRegionMeta = REGION_META[simState.currentRegion];
  const currentTierMeta = BIRTH_TIER_META[simState.profile.birthTier];

  return (
    <div
      data-testid="il-hud"
      className="shrink-0 border-b border-[var(--border-ink)] bg-[var(--surface-content)] px-3 py-2 lg:px-6 lg:py-4"
    >
      {/* Row 1: Editorial Folio Masthead Line */}
      <div className="flex items-center justify-between gap-1.5 border-b border-[var(--border-hairline)] pb-1.5 lg:items-baseline lg:gap-4 lg:pb-3">
        <div className="flex min-w-0 items-baseline gap-x-1.5 lg:block">
          <div className="flex shrink-0 items-baseline gap-x-1.5 lg:flex-wrap lg:gap-x-3 lg:gap-y-1">
            <span
              data-testid="il-character-name"
              className="hidden font-editorial-serif text-[20px] font-bold leading-none tracking-[-0.02em] text-[var(--ink-primary)] lg:inline"
            >
              {simState.profile.characterName}
            </span>
            <span
              data-testid="il-year-display"
              className="text-[15.5px] font-bold leading-none tracking-[-0.02em] text-[var(--accent-ink)] lg:text-[20px]"
            >
              <span className="font-mono-num">{simState.year}</span>년
            </span>
            <span
              data-testid="il-age-display"
              className="font-editorial-serif text-[15.5px] font-bold leading-none text-[var(--ink-primary)] lg:text-[20px]"
            >
              <span className="font-mono-num">{simState.age}</span>세
            </span>
          </div>

          {/* Mobile Bold Net Worth inline in Row 1 */}
          <span
            data-testid={!isDesktop ? 'il-networth-display' : undefined}
            className={`truncate tabular-num text-[13.5px] font-bold leading-none lg:hidden ${
              currentNetWorthMan < 0
                ? 'text-[var(--semantic-pressure)]'
                : 'text-[var(--ink-primary)]'
            }`}
          >
            {Math.abs(currentNetWorthMan) >= 10000
              ? formatKrwMan(currentNetWorthMan, { compact: true })
              : formatKrwMan(currentNetWorthMan)}
          </span>

          {/* Desktop profile subline */}
          <div className="mt-1.5 hidden flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--ink-secondary)] lg:flex">
            <span>{currentRegionMeta.shortLabel}</span>
            <span>{simState.careerTitle}</span>
            <span>{housingLabel}</span>
            {lifeStatus.relationshipLabel && <span>{lifeStatus.relationshipLabel}</span>}
            {lifeStatus.creditLabel && (
              <span
                className={
                  lifeStatus.creditTone === 'prime'
                    ? 'font-semibold text-[var(--semantic-benefit)]'
                    : lifeStatus.creditTone === 'warning' || lifeStatus.creditTone === 'caution'
                      ? 'font-semibold text-[var(--semantic-pressure)]'
                      : undefined
                }
              >
                {lifeStatus.creditLabel}
              </span>
            )}
            {lifeStatus.stanceLabel && <span>{lifeStatus.stanceLabel}</span>}
            <span>{currentTierMeta.shortLabel} 출발</span>
            {simState.bioAugmentLevel > 0 && (
              <span className="font-semibold text-[var(--accent-ink)]">
                생체 연장 {simState.bioAugmentLevel}단계
              </span>
            )}
          </div>
        </div>

        {/* Mobile Compact Flat Hairline Action Buttons */}
        <div className="flex shrink-0 items-center gap-1 lg:hidden">
          <button
            type="button"
            data-testid="il-mobile-panel-toggle"
            onClick={() => onOpenMobileSheet('assets')}
            className="cursor-pointer rounded-sm border border-[var(--border-strong)] bg-[var(--surface-recessed)]/65 px-2 py-1 text-[11px] font-semibold leading-tight text-[var(--ink-primary)] transition-colors active:bg-[var(--surface-recessed)]"
          >
            자산 배분
          </button>
          <button
            type="button"
            data-testid="il-mobile-chronicle-toggle"
            onClick={() => onOpenMobileSheet('chronicle')}
            className="cursor-pointer rounded-sm border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1 text-[11px] font-semibold leading-tight text-[var(--ink-secondary)] transition-colors active:bg-[var(--surface-recessed)]"
          >
            기록
          </button>
        </div>

        {/* Desktop Net Worth, Income, Pension */}
        <div className="hidden items-baseline gap-5 text-right tabular-num lg:flex">
          <div>
            <div className="text-[11px] text-[var(--ink-muted)]">현재 순자산</div>
            <div
              data-testid={isDesktop ? 'il-networth-display' : undefined}
              className={`text-[20px] font-bold leading-tight ${
                currentNetWorthMan < 0
                  ? 'text-[var(--semantic-pressure)]'
                  : 'text-[var(--ink-primary)]'
              }`}
            >
              {formatKrwMan(currentNetWorthMan)}
            </div>
          </div>
          {simState.annualIncomeMan > 0 && (
            <div className="border-l border-[var(--border-hairline)] pl-4">
              <div className="text-[11px] text-[var(--ink-muted)]">연 소득</div>
              <div className="text-[15px] font-bold leading-tight text-[var(--ink-primary)]">
                {formatKrwMan(simState.annualIncomeMan)}
              </div>
            </div>
          )}
          {simState.age >= 60 && simState.annualPensionMan > 0 && (
            <div className="border-l border-[var(--border-hairline)] pl-4">
              <div className="text-[11px] text-[var(--ink-muted)]">노후 연금</div>
              <div className="text-[15px] font-bold leading-tight text-[var(--semantic-benefit)]">
                {formatKrwMan(simState.annualPensionMan)}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: 1-Row 4-Column Editorial Stat Ribbon */}
      <div
        data-il-hud-stats
        className="mt-1.5 grid grid-cols-4 gap-2 lg:mt-3 lg:gap-0 lg:divide-x lg:divide-[var(--border-hairline)]"
      >
        {STAT_KEYS.map((key, idx) => {
          const meta = getStatDisplay(key);
          const val = simState.stats[key];
          const delta = simState.lastStatDeltas[key];
          return (
            <div
              key={key}
              className={`min-w-0 ${idx === 0 ? 'lg:pr-4' : idx === STAT_KEYS.length - 1 ? 'lg:pl-4' : 'lg:px-4'}`}
            >
              <div className="flex items-baseline justify-between gap-0.5 text-[11px] lg:text-xs">
                <span className="truncate font-semibold text-[var(--ink-secondary)]">
                  <span className="lg:hidden">{meta.shortLabel}</span>
                  <span className="hidden lg:inline">{meta.label}</span>
                </span>
                <span className="flex shrink-0 items-baseline gap-0.5 lg:gap-1.5">
                  {delta !== 0 && (
                    <span
                      data-testid={`il-stat-delta-${key}`}
                      className={`font-mono-num text-[10px] font-bold lg:text-[11px] ${
                        delta > 0
                          ? 'text-[var(--semantic-benefit)]'
                          : 'text-[var(--semantic-pressure)]'
                      }`}
                    >
                      {delta > 0 ? `+${delta}` : delta}
                    </span>
                  )}
                  <span
                    data-testid={`il-stat-val-${key}`}
                    className="font-mono-num font-bold text-[var(--ink-primary)]"
                  >
                    {val}
                  </span>
                </span>
              </div>
              <div className="mt-0.5 h-1 w-full overflow-hidden bg-[var(--surface-recessed)] lg:mt-1.5 lg:h-[5px]">
                <div
                  className={`h-full transition-[width] duration-200 ${getStatToneClass(val)}`}
                  style={{ width: `${val}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Mobile concise 1-line profile summary */}
      <div
        data-testid="il-mobile-profile-line"
        className="mt-1 truncate text-[11px] leading-[1.3] text-[var(--ink-secondary)] lg:hidden"
      >
        <span className="font-semibold text-[var(--ink-primary)]">
          {simState.profile.characterName}
        </span>{' '}
        / {currentRegionMeta.shortLabel} / {simState.careerTitle} / {housingLabel}
        {lifeStatus.relationshipLabel ? ` / ${lifeStatus.relationshipLabel}` : ''}
        {lifeStatus.creditLabel && lifeStatus.creditTone !== 'steady'
          ? ` / ${lifeStatus.creditLabel}`
          : ''}
      </div>
    </div>
  );
}
