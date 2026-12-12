import type { LifeFeedEntry } from '../../lib/investor-life/types.js';
import { formatSignedMan, getDeltaToneClass } from './investor-life-ui-helpers.js';

export interface InvestorLifeLifeFeedProps {
  entries: readonly LifeFeedEntry[];
  maxItems?: number;
}

function formatFeedTitle(title: string, age: number): string {
  const stripped = title.replace(new RegExp(`^${age}세\\s+`), '').trim();
  return stripped.length > 0 ? stripped : title;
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
          data-il-feed-secondary={idx > 0 ? 'true' : undefined}
          className={`py-1.5 text-[11.5px] leading-[1.38] lg:py-1.5 lg:text-[12.5px] lg:leading-[1.42] ${
            idx > 0 ? 'hidden lg:block' : ''
          }`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0 truncate">
              <span className="mr-1.5 font-bold text-[var(--ink-primary)]">
                <span className="font-mono-num">{entry.age}</span>세
              </span>{' '}
              <span className="font-semibold text-[var(--ink-primary)]">
                {formatFeedTitle(entry.title, entry.age)}
              </span>
            </div>
            {entry.netWorthDeltaMan !== undefined && entry.netWorthDeltaMan !== 0 && (
              <span
                className={`shrink-0 tabular-num text-[11px] font-bold ${getDeltaToneClass(entry.netWorthDeltaMan)}`}
              >
                {formatSignedMan(entry.netWorthDeltaMan)}
              </span>
            )}
          </div>
          <p className="mt-0.5 line-clamp-1 break-keep text-[var(--ink-secondary)]">
            {entry.text}
          </p>
        </div>
      ))}
    </div>
  );
}
