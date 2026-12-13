import { AGE_STAGE_LABELS, deriveAgeStage } from '../../lib/investor-life/avatar-diorama.js';
import { formatKrwMan, REGION_META } from '../../lib/investor-life/birth.js';
import type { LifeSimState, LifeStats } from '../../lib/investor-life/types.js';
import type { DrawerTabId } from './InvestorLifeDrawer.tsx';
import { getStatToneClass, STAT_KEYS } from './investor-life-ui-helpers.js';

export interface InvestorLifeHudProps {
  simState: LifeSimState;
  currentNetWorthMan: number;
  housingLabel: string;
  activeDrawer: DrawerTabId | 'none';
  getStatDisplay: (key: keyof LifeStats) => { label: string; shortLabel: string };
  onOpenDrawer: (tab: DrawerTabId) => void;
}

export function InvestorLifeHud({
  simState,
  currentNetWorthMan,
  housingLabel,
  activeDrawer,
  getStatDisplay,
  onOpenDrawer,
}: InvestorLifeHudProps) {
  const ageStage = deriveAgeStage(simState.age, simState.bioAugmentLevel);
  const ageStageLabel = AGE_STAGE_LABELS[ageStage];
  const currentRegionMeta = REGION_META[simState.currentRegion];

  const compactNetWorth = formatKrwMan(currentNetWorthMan, { compact: true });

  const drawerButtons: ReadonlyArray<{ id: DrawerTabId; label: string; mobileLabel: string }> = [
    { id: 'assets', label: '자산 시장', mobileLabel: '자산' },
    { id: 'relations', label: '관계', mobileLabel: '관계' },
    { id: 'chronicle', label: '연대기', mobileLabel: '연대기' },
  ];

  return (
    <div
      data-testid="il-hud"
      className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--surface-content)] px-2.5 py-1.5 sm:px-3 lg:px-6 lg:py-2"
    >
      {/* Unified Slim Top Bar: Identity + Net Worth | 4 Compact Stats (Desktop inline) | 3 Drawer Links */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-2 lg:gap-5">
        {/* Left: Name, Age (Stage), Year, Net Worth */}
        <div className="flex min-w-0 items-baseline gap-x-1.5 sm:gap-x-2 lg:gap-x-3">
          <span
            data-testid="il-character-name"
            className="min-w-0 truncate font-editorial-serif text-[13.5px] font-bold leading-none tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[14px] lg:text-[16px]"
          >
            {simState.profile.characterName}
          </span>
          <span
            data-testid="il-age-display"
            className="shrink-0 text-[12.5px] font-bold leading-none text-[var(--ink-primary)] sm:text-[13px] lg:text-[14.5px]"
          >
            <span className="font-mono-num">{simState.age}</span>세{' '}
            <span className="text-[10.5px] font-semibold text-[var(--ink-secondary)] sm:text-[11px] lg:text-[12px]">
              {ageStageLabel}
            </span>
          </span>
          <span
            data-testid="il-year-display"
            className="shrink-0 text-[12px] font-bold leading-none text-[var(--accent-ink)] sm:text-[12.5px] lg:text-[14px]"
          >
            <span className="font-mono-num">{simState.year}</span>년
          </span>
          <span
            data-testid="il-networth-display"
            className={`shrink-0 tabular-num text-[12px] font-bold leading-none sm:text-[12.5px] lg:border-l lg:border-[var(--border-hairline)] lg:pl-3 lg:text-[14px] ${
              currentNetWorthMan < 0
                ? 'text-[var(--semantic-pressure)]'
                : 'text-[var(--ink-primary)]'
            }`}
          >
            <span className="lg:hidden">{compactNetWorth}</span>
            <span className="hidden lg:inline">{formatKrwMan(currentNetWorthMan)}</span>
          </span>
          <span className="hidden truncate text-[12px] text-[var(--ink-muted)] xl:inline">
            {currentRegionMeta.shortLabel} {simState.careerTitle} {housingLabel}
          </span>
        </div>

        {/* Center: Desktop Inline Compact 4-Stat Bars */}
        <div
          data-il-hud-stats-desktop
          className="hidden w-[300px] shrink-0 grid-cols-4 gap-3 lg:grid xl:w-[344px]"
        >
          {STAT_KEYS.map((key) => {
            const meta = getStatDisplay(key);
            const val = simState.stats[key];
            const delta = simState.lastStatDeltas[key];
            return (
              <div key={key} className="min-w-0">
                <div className="flex items-baseline justify-between gap-0.5 text-[11px]">
                  <span className="truncate font-semibold text-[var(--ink-secondary)]">
                    {meta.shortLabel}
                  </span>
                  <span className="flex shrink-0 items-baseline gap-0.5">
                    {delta !== 0 && (
                      <span
                        data-testid={`il-stat-delta-${key}`}
                        className={`font-mono-num text-[10px] font-bold ${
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
                <div className="mt-1 h-[4px] w-full overflow-hidden bg-[var(--surface-recessed)]">
                  <div
                    className={`h-full transition-[width] duration-200 ${getStatToneClass(val)}`}
                    style={{ width: `${val}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: 3 Minimal On-Demand Drawer Triggers */}
        <div className="flex shrink-0 items-center gap-1 lg:gap-1.5">
          {drawerButtons.map((btn) => {
            const active = activeDrawer === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                data-testid={`il-drawer-toggle-${btn.id}`}
                aria-expanded={active}
                onClick={() => onOpenDrawer(btn.id)}
                className={`cursor-pointer rounded-sm border px-1.5 py-1 text-[11px] font-semibold leading-tight transition-colors sm:px-2 lg:px-2.5 lg:py-1 lg:text-[12px] ${
                  active
                    ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span className="sm:hidden">{btn.mobileLabel}</span>
                <span className="hidden sm:inline">{btn.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Narrow-View Compact 4-Stat Ribbon (Row 2) */}
      <div
        data-il-hud-stats
        className="mt-1.5 grid grid-cols-4 gap-2 border-t border-[var(--border-hairline)] pt-1.5 lg:hidden"
      >
        {STAT_KEYS.map((key) => {
          const meta = getStatDisplay(key);
          const val = simState.stats[key];
          const delta = simState.lastStatDeltas[key];
          return (
            <div key={key} className="min-w-0">
              <div className="flex items-baseline justify-between gap-0.5 text-[10.5px]">
                <span className="truncate font-semibold text-[var(--ink-secondary)]">
                  {meta.shortLabel}
                </span>
                <span className="flex shrink-0 items-baseline gap-0.5">
                  {delta !== 0 && (
                    <span
                      className={`font-mono-num text-[9.5px] font-bold ${
                        delta > 0
                          ? 'text-[var(--semantic-benefit)]'
                          : 'text-[var(--semantic-pressure)]'
                      }`}
                    >
                      {delta > 0 ? `+${delta}` : delta}
                    </span>
                  )}
                  <span className="font-mono-num font-bold text-[var(--ink-primary)]">{val}</span>
                </span>
              </div>
              <div className="mt-0.5 h-[3.5px] w-full overflow-hidden bg-[var(--surface-recessed)]">
                <div
                  className={`h-full transition-[width] duration-200 ${getStatToneClass(val)}`}
                  style={{ width: `${val}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
