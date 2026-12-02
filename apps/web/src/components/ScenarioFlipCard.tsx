import { useState } from 'react';

interface ScenarioFlipCardProps {
  baseScenario: string;
  counterScenario: string;
}

/**
 * Interactive [내 기본 시나리오 ↔ 반대 시나리오] flip card.
 * Both scenario panels remain present in initial SSR HTML for Google/Naver SEO crawlability.
 */
export function ScenarioFlipCard({ baseScenario, counterScenario }: ScenarioFlipCardProps) {
  const hasBase = baseScenario.trim().length > 0;
  const hasCounter = counterScenario.trim().length > 0;
  const [activeTab, setActiveTab] = useState<'base' | 'counter'>(hasBase ? 'base' : 'counter');

  if (!hasBase && !hasCounter) return null;

  return (
    <section
      aria-label="시나리오 비교 카드"
      data-testid="scenario-flip-card"
      className="round-anchor-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
        <div className="flex items-center gap-2">
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-[var(--brand-coral)]"
            aria-hidden="true"
          />
          <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)] sm:text-[14px]">
            시나리오 뒤집기
          </h3>
        </div>
        <div
          role="tablist"
          aria-label="기본 시나리오 및 반대 시나리오 전환"
          className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5"
        >
          {hasBase && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'base'}
              data-scenario-tab="base"
              onClick={() => setActiveTab('base')}
              className={`rounded-[6px] border px-3 py-1 text-xs font-semibold transition-colors duration-150 ${
                activeTab === 'base'
                  ? 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-primary)]'
                  : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              내 기본 시나리오
            </button>
          )}
          {hasCounter && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'counter'}
              data-scenario-tab="counter"
              onClick={() => setActiveTab('counter')}
              className={`rounded-[6px] border px-3 py-1 text-xs font-semibold transition-colors duration-150 ${
                activeTab === 'counter'
                  ? 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-primary)]'
                  : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              반대 시나리오 (깨질 조건)
            </button>
          )}
        </div>
      </div>

      <div className="mt-4">
        {hasBase && (
          <div
            role="tabpanel"
            data-scenario-panel="base"
            hidden={activeTab !== 'base'}
            className="border-l-[3px] border-[var(--semantic-benefit)] pl-4"
          >
            <div className="text-xs font-bold text-[var(--semantic-benefit)]">
              내 기본 시나리오
            </div>
            <p className="mt-1.5 break-keep text-left text-[14.5px] leading-[1.78] text-[var(--ink-primary)]">
              {baseScenario}
            </p>
          </div>
        )}

        {hasCounter && (
          <div
            role="tabpanel"
            data-scenario-panel="counter"
            hidden={activeTab !== 'counter'}
            className="border-l-[3px] border-[var(--semantic-watch)] pl-4"
          >
            <div className="text-xs font-bold text-[var(--semantic-watch)]">
              반대 시나리오 (이 논리가 틀릴 조건)
            </div>
            <p className="mt-1.5 break-keep text-left text-[14.5px] leading-[1.78] text-[var(--ink-primary)]">
              {counterScenario}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
