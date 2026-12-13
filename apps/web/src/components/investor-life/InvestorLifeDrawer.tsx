import { useEffect, useRef } from 'react';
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

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevFocused = document.activeElement as HTMLElement | null;
    const focusables = getDialogFocusableElements(dialogRef.current);
    const activeTabBtn = dialogRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    (activeTabBtn ?? focusables[0])?.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent) => {
      trapDialogFocusKeyDown(dialogRef.current, e);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (prevFocused && prevFocused.isConnected) {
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

      <div className="relative z-10 flex max-h-[85dvh] w-full flex-col border-t-2 border-t-[var(--border-ink)] bg-[var(--surface-content)] lg:h-full lg:max-h-none lg:w-[420px] lg:max-w-[92vw] lg:border-t-0 lg:border-l lg:border-l-[var(--border-ink)]">
        <div className="mx-auto mt-2 h-1 w-9 shrink-0 bg-[var(--border-strong)] lg:hidden" />

        {/* Drawer Top Bar: 3 Unified Tabs + Close */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5 lg:px-5 lg:py-3">
          <div role="tablist" aria-label="정보 서랍 탭" className="flex items-center gap-4">
            {DRAWER_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`il-drawer-tab-${tab.id}`}
                  onClick={() => onChangeTab(tab.id)}
                  className={`cursor-pointer font-editorial-serif text-[14.5px] font-bold transition-colors ${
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
            className="shrink-0 cursor-pointer rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--surface-recessed)]"
          >
            닫기
          </button>
        </div>

        {/* Drawer Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3.5 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] lg:px-5 lg:py-4">
          {activeTab === 'assets' && (
            <div data-testid="il-quick-panel" className="space-y-4">
              {/* Current Year Market Context (moved out of main play card for focused visuals) */}
              <section className="border-b border-[var(--border-hairline)] pb-3.5">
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
                    className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12px] text-[var(--ink-secondary)]"
                  >
                    <div className="flex justify-between gap-1">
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
                    <div className="flex justify-between gap-1">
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
                    <div className="flex justify-between gap-1">
                      <span>{marketLabels.housingLabel}</span>
                      <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                        {formatSignedPct(simState.currentMarket.housingPct)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-1">
                      <span>{marketLabels.rateLabel}</span>
                      <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                        {simState.currentMarket.loanRatePct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                ) : null}
                <p
                  data-testid="il-era-headline"
                  className="mt-2 break-keep text-[12px] leading-[1.55] text-[var(--ink-secondary)]"
                >
                  {simState.currentMarket.headline}
                </p>
              </section>

              <section className="space-y-2.5">
                {simState.age >= 20 && (
                  <div className="flex flex-wrap items-baseline justify-between gap-1 text-[11.5px] text-[var(--ink-secondary)]">
                    <span className="font-semibold text-[var(--ink-primary)]">목표 자산 배분</span>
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
            <div data-testid="il-drawer-relations" className="space-y-3">
              <InvestorLifeRelationsPanel
                mode="sidebar"
                relationships={simState.relationships}
                onOpenRelationsTab={
                  canJumpToHubRelations
                    ? () => {
                        onJumpToHubRelations();
                        onClose();
                      }
                    : undefined
                }
              />
            </div>
          )}

          {activeTab === 'chronicle' && (
            <div data-testid="il-chronicle-feed" className="space-y-3.5">
              {(activeForeshadowing || eventMemoryLine) && (
                <div className="space-y-1.5 border-b border-[var(--border-hairline)] pb-3 text-[12px]">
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
                      className="break-keep leading-[1.5] text-[var(--ink-secondary)]"
                    >
                      {eventMemoryLine}
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-baseline justify-between border-b border-[var(--border-hairline)] pb-2">
                <div className="flex items-baseline gap-4">
                  <button
                    type="button"
                    data-testid="il-chronicle-subtab-log"
                    onClick={() => onChangeChronicleSubTab('log')}
                    className={`cursor-pointer text-[13px] font-bold ${
                      chronicleSubTab === 'log'
                        ? 'text-[var(--ink-primary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-4'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    살아온 연대기
                  </button>
                  <button
                    type="button"
                    data-testid="il-ledger-tab"
                    onClick={() => onChangeChronicleSubTab('ledger')}
                    className={`cursor-pointer text-[13px] font-bold ${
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

              {chronicleSubTab === 'ledger' ? (
                <InvestorLifeCumulativeLedgerPanel simState={simState} />
              ) : (
                <InvestorLifeChronicleList chronicle={simState.chronicle} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
