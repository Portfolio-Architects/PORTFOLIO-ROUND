import { useEffect, useRef } from 'react';
import {
  getAdaptivePortfolioPresets,
  getInvestDepthTier,
} from '../../lib/investor-life/era-context.js';
import type {
  HubActionView,
  LifeSimState,
  PortfolioAllocation,
} from '../../lib/investor-life/types.js';
import { ALLOC_BAR_COLORS, ALLOC_KEYS, trapDialogFocusKeyDown } from './investor-life-ui-helpers.js';
import { AllocationSummaryInline } from './InvestorLifePortfolioPanel.tsx';
import { InvestorLifeRelationsPanel } from './InvestorLifeRelationsPanel.tsx';
import { ScrollMoreFadeHint, useScrollMoreHint } from './InvestorLifeTurnFeedback.tsx';

export type HubMoreFocusSection = 'default' | 'relations';

const AXIS_DOT_COLOR: Readonly<Record<HubActionView['axis'], string>> = {
  career: 'var(--il-dio-slate)',
  assets: 'var(--il-dio-ochre)',
  relations: 'var(--il-dio-coral)',
  growth: 'var(--il-dio-sage)',
};

export interface InvestorLifeHubMoreSheetProps {
  simState: LifeSimState;
  overflowActions: readonly HubActionView[];
  relationActions: readonly HubActionView[];
  focusSection: HubMoreFocusSection;
  focusRequestKey: number;
  onRunAction: (actionId: string) => void;
  onApplyPreset: (allocation: PortfolioAllocation, presetLabel?: string) => void;
  onClose: () => void;
}

export function InvestorLifeHubMoreSheet({
  simState,
  overflowActions,
  relationActions,
  focusSection,
  focusRequestKey,
  onRunAction,
  onApplyPreset,
  onClose,
}: InvestorLifeHubMoreSheetProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const relationsRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && !document.querySelector('[data-testid="il-drawer"]')) {
        trapDialogFocusKeyDown(sheetRef.current, e);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (focusSection === 'relations' && bodyRef.current && relationsRef.current) {
      const containerRect = bodyRef.current.getBoundingClientRect();
      const targetRect = relationsRef.current.getBoundingClientRect();
      bodyRef.current.scrollTop += targetRect.top - containerRect.top - 8;
    }
    closeBtnRef.current?.focus({ preventScroll: true });
  }, [focusSection, focusRequestKey]);

  const depthTier = getInvestDepthTier(simState.investDepth);
  const adaptivePresets = getAdaptivePortfolioPresets(simState.year, depthTier);
  const actionsLeft = simState.actionsRemaining;

  const enabledOverflow = overflowActions.filter((a) => !a.disabled || a.alreadyUsed);
  const disabledOverflow = overflowActions.filter((a) => a.disabled && !a.alreadyUsed);
  const hasMoreBelow = useScrollMoreHint(
    bodyRef,
    `${simState.year}:${focusSection}:${focusRequestKey}:${overflowActions.length}:${relationActions.length}`,
    focusSection !== 'relations',
  );

  const handleRunAndClose = (actionId: string) => {
    onClose();
    onRunAction(actionId);
  };

  return (
    <div
      ref={sheetRef}
      data-testid="il-hub-more-sheet"
      role="dialog"
      aria-modal="true"
      aria-label="자산 배분과 추가 활동"
      className="absolute inset-0 z-20 flex min-h-0 flex-col bg-[var(--surface-content)]"
    >
      {/* Sheet Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--il-dio-floor-line)] bg-[var(--il-dio-wall)] px-3.5 py-2 lg:px-6 lg:py-2.5">
        <div className="flex min-w-0 items-baseline gap-2">
          <h3 className="truncate font-editorial-serif text-[13.5px] font-bold text-[var(--ink-primary)] lg:text-base">
            자산 배분과 추가 활동
          </h3>
          {actionsLeft > 0 && (
            <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-[var(--ink-secondary)]">
              <span className="font-mono-num text-[var(--accent-ink)]">{actionsLeft}</span>회 선택
            </span>
          )}
        </div>
        <button
          ref={closeBtnRef}
          type="button"
          data-testid="il-hub-more-close"
          onClick={onClose}
          className="inline-flex min-h-9 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-1.5 text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--il-dio-wall-alt)] lg:min-h-0 lg:min-w-0 lg:px-2.5 lg:py-1 lg:text-xs"
        >
          닫기
        </button>
      </div>

      {/* Scrollable Inline Sheet Body */}
      <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={bodyRef}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3.5 py-2.5 lg:space-y-4 lg:px-6 lg:py-4"
      >
        {/* Section 1: 4 Portfolio Presets (0 action cost) */}
        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-1 text-[11px] text-[var(--ink-secondary)]">
            <span className="font-bold text-[var(--ink-primary)]">자산 배분 바로 바꾸기</span>
            <span className="text-[10.5px] text-[var(--ink-muted)]">
              <AllocationSummaryInline simState={simState} includeTestId={false} />
            </span>
          </div>
          <div
            data-testid="il-hub-more-alloc-bar"
            className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-[2px] bg-[var(--il-dio-wall-alt)]"
          >
            {ALLOC_KEYS.map((key) => (
              <div
                key={key}
                style={{
                  width: `${simState.allocation[key]}%`,
                  backgroundColor: ALLOC_BAR_COLORS[key],
                }}
              />
            ))}
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
            {adaptivePresets.map((preset) => {
              const active =
                simState.allocation.cashPct === preset.allocation.cashPct &&
                simState.allocation.krStockPct === preset.allocation.krStockPct &&
                simState.allocation.usStockPct === preset.allocation.usStockPct &&
                simState.allocation.highRiskPct === preset.allocation.highRiskPct;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`il-hub-preset-${preset.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    onApplyPreset(preset.allocation, preset.label);
                    onClose();
                  }}
                  className={`min-h-9 cursor-pointer rounded-[2px] border px-2 py-1.5 text-[11px] font-semibold transition-colors lg:min-h-0 ${
                    active
                      ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                      : 'border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--il-dio-wall-alt)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 2: Remaining Non-Relation Activities */}
        {(enabledOverflow.length > 0 || disabledOverflow.length > 0) && (
          <section className="border-t border-[var(--border-hairline)] pt-2.5">
            <h4 className="mb-1.5 text-[11.5px] font-bold text-[var(--ink-secondary)]">
              나머지 활동
            </h4>
            {enabledOverflow.length > 0 && (
              <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)]">
                {enabledOverflow.map((act) => {
                  const isBlocked = actionsLeft <= 0 || Boolean(act.alreadyUsed);
                  const costToneClass = act.alreadyUsed
                    ? 'text-[var(--ink-muted)]'
                    : act.costLabel?.startsWith('-')
                      ? 'text-[var(--ink-secondary)]'
                      : 'text-[var(--ink-muted)] group-hover:text-[var(--accent-ink)]';
                  return (
                    <button
                      key={act.id}
                      type="button"
                      data-testid={`il-hub-action-${act.id}`}
                      disabled={isBlocked}
                      onClick={() => handleRunAndClose(act.id)}
                      className="group flex w-full cursor-pointer items-center justify-between gap-2.5 bg-transparent px-2.5 py-2 text-left transition-colors active:bg-[var(--il-dio-wall-alt)] hover:bg-[var(--il-dio-wall)] disabled:cursor-not-allowed"
                    >
                      <div className="min-w-0 flex-1">
                        <div
                          className={`flex items-center gap-1.5 break-keep text-[12px] font-bold leading-[1.3] lg:text-sm ${
                            isBlocked
                              ? 'text-[var(--ink-muted)]'
                              : 'text-[var(--ink-primary)] group-hover:text-[var(--accent-ink)]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="inline-block h-1.5 w-1.5 shrink-0 rounded-[2px]"
                            style={{
                              backgroundColor: isBlocked
                                ? 'var(--border-strong)'
                                : AXIS_DOT_COLOR[act.axis],
                            }}
                          />
                          <span className="min-w-0 truncate">{act.label}</span>
                        </div>
                        <p
                          className={`mt-0.5 line-clamp-1 break-keep pl-3 text-[10.5px] leading-[1.4] lg:text-xs ${
                            isBlocked ? 'text-[var(--ink-muted)]' : 'text-[var(--ink-secondary)]'
                          }`}
                        >
                          {act.subtitle}
                        </p>
                      </div>
                      <span className={`shrink-0 tabular-num text-[11px] font-semibold ${costToneClass}`}>
                        {act.alreadyUsed ? '완료' : act.costLabel ?? '선택'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {disabledOverflow.length > 0 && (
              <details className="mt-2">
                <summary className="flex min-h-9 cursor-pointer select-none items-center py-1.5 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-secondary)] lg:min-h-0 lg:py-1">
                  조건 대기 중인 활동 (<span className="font-mono-num">{disabledOverflow.length}</span>)
                </summary>
                <div className="mt-1.5 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)] px-2.5">
                  {disabledOverflow.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-2 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11.5px] font-semibold text-[var(--ink-secondary)]">
                          {act.label}
                        </div>
                        <p className="truncate text-[10.5px] text-[var(--ink-muted)]">
                          {act.disabledReason ?? act.subtitle}
                        </p>
                      </div>
                      <span className="shrink-0 text-[10.5px] font-semibold text-[var(--ink-muted)]">
                        대기
                      </span>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </section>
        )}

        {/* Section 3: Relations Overview & Direct Actions */}
        <section
          ref={relationsRef}
          className="border-t border-[var(--border-hairline)] pt-2.5"
        >
          <h4 className="mb-1 text-[11.5px] font-bold text-[var(--ink-secondary)]">
            인연 한눈에 보기
          </h4>
          <InvestorLifeRelationsPanel
            mode="hub"
            relationships={simState.relationships}
            relationActions={relationActions}
            actionsRemaining={actionsLeft}
            onRunAction={handleRunAndClose}
          />
        </section>
      </div>
      <ScrollMoreFadeHint visible={hasMoreBelow} />
      </div>
    </div>
  );
}
