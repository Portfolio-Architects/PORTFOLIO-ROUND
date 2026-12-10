import { trackToolNextClick } from '../../lib/analytics-events.js';
import type { ToolId } from '../../lib/tools/ranking-stats.js';

interface ToolCompletionStripProps {
  variant: 'hub' | 'home' | 'next';
  currentToolId?: ToolId;
}

const TOOL_META: Record<
  ToolId,
  { href: string; title: string; subtitle: string; cta: string }
> = {
  'us-stock-tax': {
    href: '/tools/us-stock-tax',
    title: '해외주식 양도소득세 계산기',
    subtitle: '손익통산, 분할 익절, 배우자 증여 절세액 계산',
    cta: '계산하기',
  },
  'tax-saving-accounts': {
    href: '/tools/tax-saving-accounts',
    title: '절세계좌 시뮬레이터',
    subtitle: '연금저축·ISA vs 미국 직투 세후 실수령액 비교',
    cta: '비교하기',
  },
};

export function ToolCompletionStrip({ variant, currentToolId }: ToolCompletionStripProps) {
  if (variant !== 'next' || !currentToolId) {
    return null;
  }

  const otherId: ToolId =
    currentToolId === 'us-stock-tax' ? 'tax-saving-accounts' : 'us-stock-tax';
  const other = TOOL_META[otherId];

  return (
    <a
      href={other.href}
      data-testid="tool-next-challenge"
      onClick={() => trackToolNextClick(currentToolId, otherId)}
      className="group block rounded-2xl bg-[var(--surface-recessed)] p-5 transition-colors duration-150 hover:bg-[var(--border-hairline)]/75 sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="text-[11.5px] font-semibold text-[var(--ink-muted)]">다른 계산기</div>
          <h3 className="font-editorial-serif mt-1 text-[17px] font-bold leading-[1.38] tracking-[-0.024em] text-[var(--ink-primary)] transition-colors duration-150 group-hover:text-[var(--accent-ink)]">
            {other.title}
          </h3>
          <p className="mt-1.5 break-keep text-[13px] leading-[1.55] text-[var(--ink-secondary)]">
            {other.subtitle}
          </p>
        </div>
        <span className="inline-flex w-fit shrink-0 items-center justify-center rounded-lg bg-[var(--ink-primary)] px-4 py-2 text-xs font-semibold text-[var(--surface-content)] transition-opacity duration-150 group-hover:opacity-90">
          {other.cta}
        </span>
      </div>
    </a>
  );
}
