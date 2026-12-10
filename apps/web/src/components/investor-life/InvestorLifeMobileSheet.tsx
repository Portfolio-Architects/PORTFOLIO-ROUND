import type { LifeSimState, PortfolioAllocation } from '../../lib/investor-life/types.js';
import {
  InvestorLifeChronicleList,
  InvestorLifeCumulativeLedgerPanel,
} from './InvestorLifeLedgerPanels.tsx';
import {
  AllocationSummaryInline,
  InvestorLifePortfolioPanel,
  type BuyHomeInfo,
} from './InvestorLifePortfolioPanel.tsx';

export interface InvestorLifeMobileSheetProps {
  sheet: 'assets' | 'chronicle';
  chronicleTab: 'ledger' | 'log';
  simState: LifeSimState;
  buyHomeInfo: BuyHomeInfo;
  onChangeChronicleTab: (tab: 'ledger' | 'log') => void;
  onClose: () => void;
  onApplyPreset: (allocation: PortfolioAllocation) => void;
  onAdjustAllocation: (key: keyof PortfolioAllocation, delta: number) => void;
  onQuickBuyHome: () => void;
  onQuickSellHome: () => void;
}

export function InvestorLifeMobileSheet({
  sheet,
  chronicleTab,
  simState,
  buyHomeInfo,
  onChangeChronicleTab,
  onClose,
  onApplyPreset,
  onAdjustAllocation,
  onQuickBuyHome,
  onQuickSellHome,
}: InvestorLifeMobileSheetProps) {
  return (
    <div
      data-testid={sheet === 'assets' ? 'il-mobile-sheet-assets' : 'il-mobile-sheet-chronicle'}
      role="dialog"
      aria-modal="true"
      aria-label={sheet === 'assets' ? '자산 배분 및 주거 관리' : '누적 영향과 연대기'}
      className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden"
    >
      <div
        data-testid="il-mobile-sheet-backdrop"
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/45"
      />

      <div className="relative z-10 flex max-h-[85dvh] w-full flex-col rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--surface-content)]">
        <div className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-[var(--border-strong)]" />
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-2.5">
          <div className="min-w-0">
            {sheet === 'assets' ? (
              <>
                <h3 className="font-editorial-serif text-[16px] font-bold text-[var(--ink-primary)]">
                  자산 배분과 주거 관리
                </h3>
                <p className="mt-0.5 truncate text-[11px] text-[var(--ink-secondary)]">
                  {simState.age >= 20 ? (
                    <AllocationSummaryInline simState={simState} />
                  ) : (
                    '20세부터 자산 배분과 주거 관리가 열립니다'
                  )}
                </p>
              </>
            ) : (
              <div className="flex items-baseline gap-4">
                <button
                  type="button"
                  onClick={() => onChangeChronicleTab('log')}
                  className={`cursor-pointer font-editorial-serif text-[15px] font-bold ${
                    chronicleTab === 'log'
                      ? 'text-[var(--ink-primary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-4'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  살아온 연대기
                </button>
                <button
                  type="button"
                  data-testid="il-mobile-ledger-tab"
                  onClick={() => onChangeChronicleTab('ledger')}
                  className={`cursor-pointer font-editorial-serif text-[15px] font-bold ${
                    chronicleTab === 'ledger'
                      ? 'text-[var(--ink-primary)] underline decoration-[var(--brand-coral)] decoration-2 underline-offset-4'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  누적 영향
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            data-testid="il-mobile-sheet-close"
            onClick={onClose}
            className="shrink-0 cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
          >
            닫기
          </button>
        </div>

        <div
          data-testid={sheet === 'assets' ? 'il-quick-panel' : 'il-chronicle-feed'}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]"
        >
          {sheet === 'assets' ? (
            <div className="space-y-3">
              <InvestorLifePortfolioPanel
                simState={simState}
                inMobileSheet={true}
                buyHomeInfo={buyHomeInfo}
                onApplyPreset={onApplyPreset}
                onAdjustAllocation={onAdjustAllocation}
                onQuickBuyHome={onQuickBuyHome}
                onQuickSellHome={onQuickSellHome}
              />
            </div>
          ) : chronicleTab === 'ledger' ? (
            <InvestorLifeCumulativeLedgerPanel simState={simState} />
          ) : (
            <InvestorLifeChronicleList chronicle={simState.chronicle} />
          )}
        </div>
      </div>
    </div>
  );
}
