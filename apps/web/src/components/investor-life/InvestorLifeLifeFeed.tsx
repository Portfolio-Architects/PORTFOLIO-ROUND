import type { LifeFeedEntry } from '../../lib/investor-life/types.js';
import { formatSignedMan, getDeltaToneClass } from './investor-life-ui-helpers.js';

export interface InvestorLifeLifeFeedProps {
  entries: readonly LifeFeedEntry[];
  maxItems?: number;
}

export function InvestorLifeLifeFeed({
  entries,
  maxItems = 2,
}: InvestorLifeLifeFeedProps) {
  if (entries.length === 0) return null;
  const visible = entries.slice(0, maxItems);

  return (
    <div
      data-testid="il-life-feed"
      className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]"
    >
      {visible.map((entry, idx) => (
        <div
          key={entry.id}
          className={`py-1.5 text-[11.5px] leading-[1.38] lg:py-2 lg:text-[12.5px] lg:leading-[1.5] ${
            idx > 0 ? 'hidden lg:block' : ''
          }`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0 truncate">
              <span className="mr-1.5 font-bold text-[var(--ink-primary)]">
                <span className="font-mono-num">{entry.age}</span>세
              </span>
              <span className="font-semibold text-[var(--ink-primary)]">{entry.title}</span>
            </div>
            {entry.netWorthDeltaMan !== undefined && entry.netWorthDeltaMan !== 0 && (
              <span
                className={`shrink-0 tabular-num text-[11px] font-bold ${getDeltaToneClass(entry.netWorthDeltaMan)}`}
              >
                {formatSignedMan(entry.netWorthDeltaMan)}
              </span>
            )}
          </div>
          <p className="mt-0.5 line-clamp-1 break-keep text-[var(--ink-secondary)] lg:line-clamp-2">
            {entry.text}
          </p>
        </div>
      ))}
    </div>
  );
}
