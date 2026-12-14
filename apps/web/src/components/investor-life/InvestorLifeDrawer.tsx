import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  getAdaptiveMarketLabels,
  getInvestDepthTier,
} from '../../lib/investor-life/era-context.js';
import type { LifeSimState, PortfolioAllocation } from '../../lib/investor-life/types.js';
import {
  formatSignedPct,
  getDialogFocusableElements,
  trapDialogFocusKeyDown,
} from './investor-life-ui-helpers.js';
import {
  InvestorLifeChronicleList,
  InvestorLifeCumulativeLedgerPanel,
} from './InvestorLifeLedgerPanels.tsx';
import {
  AllocationSummaryInline,
  InvestorLifePortfolioPanel,
  type BuyHomeInfo,
} from './InvestorLifePortfolioPanel.tsx';
import { InvestorLifeRelationsPanel } from './InvestorLifeRelationsPanel.tsx';

export type DrawerTabId = 'assets' | 'relations' | 'chronicle';

export interface InvestorLifeDrawerProps {
  activeTab: DrawerTabId;
  chronicleSubTab: 'log' | 'ledger';
  simState: LifeSimState;
  buyHomeInfo: BuyHomeInfo;
  activeForeshadowing: string | null;
  eventMemoryLine: string | null;
  canJumpToHubRelations: boolean;
  onChangeTab: (tab: DrawerTabId) => void;
  onChangeChronicleSubTab: (tab: 'log' | 'ledger') => void;
  onJumpToHubRelations: () => void;
  onClose: () => void;
  onApplyPreset: (allocation: PortfolioAllocation, presetLabel?: string) => void;
  onAdjustAllocation: (key: keyof PortfolioAllocation, delta: number) => void;
  onQuickBuyHome: () => void;
  onQuickSellHome: () => void;
}

const DRAWER_TABS: ReadonlyArray<{ id: DrawerTabId; label: string }> = [
  { id: 'assets', label: '자산 시장' },
  { id: 'relations', label: '관계' },
  { id: 'chronicle', label: '연대기 누적' },
];

export function InvestorLifeDrawer({
  activeTab,
  chronicleSubTab,
  simState,
  buyHomeInfo,
  activeForeshadowing,
  eventMemoryLine,
  canJumpToHubRelations,
  onChangeTab,
  onChangeChronicleSubTab,
  onJumpToHubRelations,
  onClose,
  onApplyPreset,
  onAdjustAllocation,
  onQuickBuyHome,
  onQuickSellHome,
}: InvestorLifeDrawerProps) {
  const depthTier = getInvestDepthTier(simState.investDepth);
  const marketLabels = getAdaptiveMarketLabels(simState.year, depthTier);
  const showFinancialTicker = simState.age >= 15 || depthTier !== 'everyday';
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const initialTabRef = useRef(activeTab);
  const skipFocusRestoreRef = useRef(false);

  const handleTabListKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const idx = DRAWER_TABS.findIndex((t) => t.id === activeTab);
    if (idx < 0) return;
    let nextIdx: number;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % DRAWER_TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + DRAWER_TABS.length) % DRAWER_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = DRAWER_TABS.length - 1;
    else return;
    e.preventDefault();
    const nextTab = DRAWER_TABS[nextIdx]!;
    onChangeTab(nextTab.id);
    dialogRef.current
      ?.querySelector<HTMLElement>(`[data-testid="il-drawer-tab-${nextTab.id}"]`)
      ?.focus({ preventScroll: true });
  };

  const handleChronicleSubTabKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') {
      return;
    }
    e.preventDefault();
    const nextSub: 'log' | 'ledger' =
      e.key === 'Home' ? 'log' : e.key === 'End' ? 'ledger' : chronicleSubTab === 'log' ? 'ledger' : 'log';
    onChangeChronicleSubTab(nextSub);
    const targetTestId = nextSub === 'log' ? 'il-chronicle-subtab-log' : 'il-ledger-tab';
    dialogRef.current
      ?.querySelector<HTMLElement>(`[data-testid="${targetTestId}"]`)
      ?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevFocused = document.activeElement as HTMLElement | null;
    const focusables = getDialogFocusableElements(dialogRef.current);
    const activeTabBtn = dialogRef.current?.querySelector<HTMLElement>(
      `[data-testid="il-drawer-tab-${initialTabRef.current}"]`,
    );
    (activeTabBtn ?? focusables[0])?.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent) => {
      trapDialogFocusKeyDown(dialogRef.current, e);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (!skipFocusRestoreRef.current && prevFocused && prevFocused.isConnected) {
        prevFocused.focus({ preventScroll: true });
      }
    };
  }, []);

  const dialogLabel =
    activeTab === 'assets'
      ? '자산과 시장 정보'
      : activeTab === 'relations'
        ? '인간관계 목록'
        : '살아온 연대기와 선택 누적 영향';

  return (
    <div
      id="il-drawer-dialog"
      ref={dialogRef}
      data-testid="il-drawer"
      data-drawer-tab={activeTab}
      role="dialog"
      aria-modal="true"
      aria-label={dialogLabel}
      className="fixed inset-0 z-50 flex flex-col justify-end lg:flex-row lg:justify-end"
    >
      <div
        data-testid="il-drawer-backdrop"
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/45"
      />

      <div className="relative z-10 flex max-h-[88dvh] w-full flex-col border-t-2 border-t-[var(--border-ink)] bg-[var(--surface-content)] lg:h-full lg:max-h-none lg:w-[432px] lg:max-w-[92vw] lg:border-t-0 lg:border-l lg:border-l-[var(--il-dio-floor-line)]">
        {/* Warm Editorial Notebook Drawer Header */}
        <div className="shrink-0 border-b border-[var(--il-dio-floor-line)] bg-[var(--il-dio-wall)]">
          <div className="mx-auto mt-2 h-1 w-9 rounded-[2px] bg-[var(--il-dio-floor-line)] lg:hidden" />

          {/* Drawer Top Bar: 3 Unified Tabs + Close */}
          <div
            data-il-drawer-head
            className="flex items-center justify-between gap-2 px-4 py-2.5 lg:px-5 lg:py-3"
          >
            <div
              role="tablist"
              aria-label="정보 서랍 탭"
              onKeyDown={handleTabListKeyDown}
              className="flex items-center gap-2.5 lg:gap-4"
            >
              {DRAWER_TABS.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`il-drawer-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    tabIndex={selected ? 0 : -1}
                    aria-selected={selected}
                    aria-controls={selected ? `il-drawer-panel-${tab.id}` : undefined}
                    data-testid={`il-drawer-tab-${tab.id}`}
                    onClick={() => onChangeTab(tab.id)}
                    className={`-my-1.5 inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center px-1 py-1.5 font-editorial-serif text-[14.5px] font-bold lg:my-0 lg:min-h-0 lg:min-w-0 lg:px-0 lg:py-0 ${
                      selected
                        ? 'text-[var(--ink-primary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-6'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              data-testid="il-drawer-close"
              onClick={onClose}
              className="inline-flex min-h-9 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--il-dio-wall-alt)] lg:min-h-0 lg:min-w-0 lg:px-2.5 lg:py-1"
            >
              닫기
            </button>
          </div>
        </div>

        {/* Drawer Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3.5 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] lg:px-5 lg:py-4">
          {activeTab === 'assets' && (
            <div
              id="il-drawer-panel-assets"
              role="tabpanel"
              aria-labelledby="il-drawer-tab-assets"
              data-testid="il-quick-panel"
              className="space-y-4"
            >
              {/* Current Year Market Context (Warm Tinted Ledger Strip) */}
              <section className="border-b border-[var(--border-hairline)] pb-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">
                    <span className="font-mono-num">{simState.year}</span>년 시장 흐름
                  </h3>
                  <span className="text-[11.5px] font-semibold text-[var(--ink-muted)]">
                    {simState.currentMarket.eraTag}
                  </span>
                </div>
                {showFinancialTicker ? (
                  <div
                    data-testid="il-market-strip"
                    className="mt-2.5 grid grid-cols-2 border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)] text-[12px] text-[var(--ink-secondary)]"
                  >
                    <div className="flex justify-between gap-1 border-r border-b border-[var(--border-hairline)] px-2.5 py-1.5">
                      <span>{marketLabels.krLabel}</span>
                      <span
                        className={`font-mono-num font-bold ${
                          simState.currentMarket.kospiPct >= 0
                            ? 'text-[var(--semantic-benefit)]'
                            : 'text-[var(--semantic-pressure)]'
                        }`}
                      >
                        {formatSignedPct(simState.currentMarket.kospiPct)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-1 border-b border-[var(--border-hairline)] px-2.5 py-1.5">
                      <span>{marketLabels.usLabel}</span>
                      <span
                        className={`font-mono-num font-bold ${
                          simState.currentMarket.usStockKrwPct >= 0
                            ? 'text-[var(--semantic-benefit)]'
                            : 'text-[var(--semantic-pressure)]'
                        }`}
                      >
                        {formatSignedPct(simState.currentMarket.usStockKrwPct)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-1 border-r border-[var(--border-hairline)] px-2.5 py-1.5">
                      <span>{marketLabels.housingLabel}</span>
                      <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                        {formatSignedPct(simState.currentMarket.housingPct)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-1 px-2.5 py-1.5">
                      <span>{marketLabels.rateLabel}</span>
                      <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                        {simState.currentMarket.loanRatePct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                ) : null}
                <p
                  data-testid="il-era-headline"
                  className="mt-2.5 break-keep text-[12.5px] leading-[1.6] text-[var(--ink-secondary)]"
                >
                  {simState.currentMarket.headline}
                </p>
              </section>

              <section className="space-y-2.5">
                {simState.age >= 20 && (
                  <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                    <h3 className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">
                      목표 자산 배분
                    </h3>
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      <AllocationSummaryInline simState={simState} />
                    </span>
                  </div>
                )}
                <InvestorLifePortfolioPanel
                  simState={simState}
                  inMobileSheet={true}
                  buyHomeInfo={buyHomeInfo}
                  onApplyPreset={onApplyPreset}
                  onAdjustAllocation={onAdjustAllocation}
                  onQuickBuyHome={onQuickBuyHome}
                  onQuickSellHome={onQuickSellHome}
                />
              </section>
            </div>
          )}

          {activeTab === 'relations' && (
            <div
              id="il-drawer-panel-relations"
              role="tabpanel"
              aria-labelledby="il-drawer-tab-relations"
              data-testid="il-drawer-relations"
              className="space-y-3"
            >
              <InvestorLifeRelationsPanel
                mode="sidebar"
                relationships={simState.relationships}
                onOpenRelationsTab={
                  canJumpToHubRelations
                    ? () => {
                        skipFocusRestoreRef.current = true;
                        onJumpToHubRelations();
                        onClose();
                      }
                    : undefined
                }
              />
            </div>
          )}

          {activeTab === 'chronicle' && (
            <div
              id="il-drawer-panel-chronicle"
              role="tabpanel"
              aria-labelledby="il-drawer-tab-chronicle"
              data-testid="il-chronicle-feed"
              className="space-y-3.5"
            >
              {(activeForeshadowing || eventMemoryLine) && (
                <div className="space-y-1.5 border-y border-[var(--il-dio-floor-line)] bg-[var(--il-tint-soft)] px-3 py-2.5 text-[12px]">
                  {activeForeshadowing && (
                    <div data-testid="il-foreshadowing" className="flex items-baseline gap-2">
                      <span className="shrink-0 font-bold text-[var(--accent-ink)]">진행 흐름</span>
                      <span className="min-w-0 break-keep text-[var(--ink-primary)]">
                        {activeForeshadowing}
                      </span>
                    </div>
                  )}
                  {eventMemoryLine && (
                    <p
                      data-testid="il-memory-line"
                      className="break-keep leading-normal text-[var(--ink-secondary)]"
                    >
                      {eventMemoryLine}
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-baseline justify-between border-b border-[var(--border-hairline)] pb-2">
                <div
                  role="tablist"
                  aria-label="연대기 보기 전환"
                  onKeyDown={handleChronicleSubTabKeyDown}
                  className="flex items-baseline gap-4"
                >
                  <button
                    id="il-chronicle-subtab-log"
                    type="button"
                    role="tab"
                    tabIndex={chronicleSubTab === 'log' ? 0 : -1}
                    aria-selected={chronicleSubTab === 'log'}
                    aria-controls={chronicleSubTab === 'log' ? 'il-chronicle-subpanel-log' : undefined}
                    data-testid="il-chronicle-subtab-log"
                    onClick={() => onChangeChronicleSubTab('log')}
                    className={`-my-1.5 inline-flex min-h-9 cursor-pointer items-center py-1.5 text-[13px] font-bold lg:my-0 lg:min-h-0 lg:py-0 ${
                      chronicleSubTab === 'log'
                        ? 'text-[var(--ink-primary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-4'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    살아온 연대기
                  </button>
                  <button
                    id="il-chronicle-subtab-ledger"
                    type="button"
                    role="tab"
                    tabIndex={chronicleSubTab === 'ledger' ? 0 : -1}
                    aria-selected={chronicleSubTab === 'ledger'}
                    aria-controls={
                      chronicleSubTab === 'ledger' ? 'il-chronicle-subpanel-ledger' : undefined
                    }
                    data-testid="il-ledger-tab"
                    onClick={() => onChangeChronicleSubTab('ledger')}
                    className={`-my-1.5 inline-flex min-h-9 cursor-pointer items-center py-1.5 text-[13px] font-bold lg:my-0 lg:min-h-0 lg:py-0 ${
                      chronicleSubTab === 'ledger'
                        ? 'text-[var(--ink-primary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-4'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    선택 누적 영향
                  </button>
                </div>
                <span className="text-[11px] text-[var(--ink-muted)]">
                  누적 <span className="font-mono-num">{simState.chronicle.length}</span>회
                </span>
              </div>

              <div
                id={
                  chronicleSubTab === 'ledger'
                    ? 'il-chronicle-subpanel-ledger'
                    : 'il-chronicle-subpanel-log'
                }
                role="tabpanel"
                aria-labelledby={
                  chronicleSubTab === 'ledger'
                    ? 'il-chronicle-subtab-ledger'
                    : 'il-chronicle-subtab-log'
                }
              >
                {chronicleSubTab === 'ledger' ? (
                  <InvestorLifeCumulativeLedgerPanel simState={simState} />
                ) : (
                  <InvestorLifeChronicleList chronicle={simState.chronicle} />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
