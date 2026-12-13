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
import { AllocationSummaryInline } from './InvestorLifePortfolioPanel.tsx';
import { InvestorLifeRelationsPanel } from './InvestorLifeRelationsPanel.tsx';

export type HubMoreFocusSection = 'default' | 'relations';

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
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const relationsRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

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

  const handleRunAndClose = (actionId: string) => {
    onClose();
    onRunAction(actionId);
  };

  return (
    <div
      data-testid="il-hub-more-sheet"
      role="region"
      aria-label="자산 배분과 추가 활동"
      className="absolute inset-0 z-20 flex min-h-0 flex-col bg-[var(--surface-content)]"
    >
      {/* Sheet Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-3.5 py-2 lg:px-5 lg:py-2.5">
        <h3 className="font-editorial-serif text-[13.5px] font-bold text-[var(--ink-primary)] lg:text-[15px]">
          자산 배분과 추가 활동
        </h3>
        <button
          ref={closeBtnRef}
          type="button"
          data-testid="il-hub-more-close"
          onClick={onClose}
          className="shrink-0 cursor-pointer rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--surface-recessed)] lg:text-xs"
        >
          닫기
        </button>
      </div>

      {/* Scrollable Inline Sheet Body */}
      <div
        ref={bodyRef}
        className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-3.5 py-2.5 lg:space-y-4 lg:px-5 lg:py-3.5"
      >
        {/* Section 1: 4 Portfolio Presets (0 action cost) */}
        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-1 text-[11px] text-[var(--ink-secondary)]">
            <span className="font-bold text-[var(--ink-primary)]">자산 배분 바로 바꾸기</span>
            <span className="text-[10.5px] text-[var(--ink-muted)]">
              <AllocationSummaryInline simState={simState} includeTestId={false} />
            </span>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {adaptivePresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={`il-hub-preset-${preset.id}`}
                onClick={() => {
                  onApplyPreset(preset.allocation, preset.label);
                  onClose();
                }}
                className="cursor-pointer rounded-sm border border-[var(--border-hairline)] bg-[var(--surface-recessed)]/55 px-2 py-1.5 text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-recessed)]"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </section>

        {/* Section 2: Remaining Non-Relation Activities */}
        {(enabledOverflow.length > 0 || disabledOverflow.length > 0) && (
          <section className="border-t border-[var(--border-hairline)] pt-2.5">
            <h4 className="mb-1 text-[11.5px] font-bold text-[var(--ink-secondary)]">
              나머지 활동
            </h4>
            {enabledOverflow.length > 0 && (
              <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                {enabledOverflow.map((act) => {
                  const isBlocked = actionsLeft <= 0 || Boolean(act.alreadyUsed);
                  return (
                    <button
                      key={act.id}
                      type="button"
                      data-testid={`il-hub-action-${act.id}`}
                      disabled={isBlocked}
                      onClick={() => handleRunAndClose(act.id)}
                      className="group flex w-full cursor-pointer items-center justify-between gap-2 bg-transparent px-1 py-2 text-left transition-colors hover:bg-[var(--surface-recessed)]/65 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="break-keep text-[12px] font-bold leading-[1.32] text-[var(--ink-primary)] group-hover:text-[var(--accent-ink)] lg:text-[13px]">
                          {act.label}
                        </div>
                        <p className="mt-0.5 line-clamp-1 break-keep text-[10.5px] leading-[1.36] text-[var(--ink-secondary)] lg:text-[11.5px]">
                          {act.subtitle}
                        </p>
                      </div>
                      <span className="shrink-0 tabular-num text-[11px] font-semibold text-[var(--ink-muted)]">
                        {act.alreadyUsed ? '완료' : act.costLabel ?? '선택'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {disabledOverflow.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer select-none text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]">
                  조건 대기 중인 활동 (<span className="font-mono-num">{disabledOverflow.length}</span>)
                </summary>
                <div className="mt-1.5 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                  {disabledOverflow.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-2 py-1.5 opacity-60"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11.5px] font-semibold text-[var(--ink-primary)]">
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
    </div>
  );
}
