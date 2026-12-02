import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  MarketPulseDirection,
  MarketPulseItem,
  MarketPulseSnapshot,
} from '../lib/market-pulse.js';

interface MarketPulseStripProps {
  initialSnapshot: MarketPulseSnapshot | null;
  refreshIntervalMs?: number;
}

const DEFAULT_REFRESH_INTERVAL_MS = 3 * 60 * 1000;

function formatKstTimestamp(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const kst = new Date(ms + 9 * 60 * 60 * 1000);
  const mm = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(kst.getUTCDate()).padStart(2, '0');
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const min = String(kst.getUTCMinutes()).padStart(2, '0');
  return `${mm}.${dd} ${hh}:${min} KST`;
}

function directionTextClass(direction: MarketPulseDirection): string {
  if (direction === 'up') return 'text-[var(--semantic-pressure)]';
  if (direction === 'down') return 'text-[var(--sector-cobalt)]';
  return 'text-[var(--ink-muted)]';
}

function directionKoLabel(direction: MarketPulseDirection): string {
  if (direction === 'up') return '상승';
  if (direction === 'down') return '하락';
  return '보합';
}

function buildItemTooltip(item: MarketPulseItem, fetchedAt: string, stale: boolean): string {
  const timeText = formatKstTimestamp(item.asOf || fetchedAt);
  const suffix = stale ? '최근 저장 시세' : '지연 시세';
  return timeText ? `${item.label} · ${timeText} 기준 (${suffix})` : `${item.label} (${suffix})`;
}

export function MarketPulseStrip({
  initialSnapshot,
  refreshIntervalMs = DEFAULT_REFRESH_INTERVAL_MS,
}: MarketPulseStripProps) {
  const [snapshot, setSnapshot] = useState<MarketPulseSnapshot | null>(initialSnapshot);
  const lastFetchedMsRef = useRef<number>(
    initialSnapshot?.fetchedAt ? Date.parse(initialSnapshot.fetchedAt) || 0 : 0,
  );
  const inFlightRef = useRef(false);

  const fetchLatest = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await fetch('/api/market-pulse', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const data = (await res.json()) as MarketPulseSnapshot;
      if (data && Array.isArray(data.items) && data.items.length > 0) {
        setSnapshot(data);
        const parsed = Date.parse(data.fetchedAt);
        lastFetchedMsRef.current = Number.isFinite(parsed) ? parsed : Date.now();
      }
    } catch {
      // Preserve last valid snapshot or stay quietly hidden on transient network errors
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    const needsInitialFetch =
      !initialSnapshot ||
      initialSnapshot.items.length < 4 ||
      initialSnapshot.stale ||
      Date.now() - lastFetchedMsRef.current >= refreshIntervalMs;

    if (needsInitialFetch) {
      void fetchLatest();
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchLatest();
      }
    }, refreshIntervalMs);

    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchedMsRef.current >= refreshIntervalMs
      ) {
        void fetchLatest();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [fetchLatest, initialSnapshot, refreshIntervalMs]);

  if (!snapshot || snapshot.items.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="market-pulse-strip"
      role="region"
      aria-label="주요 시장 지표"
      className="mt-2 grid grid-cols-2 gap-x-2.5 gap-y-1 sm:mt-2 sm:flex sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-1 lg:mt-0 lg:flex-nowrap lg:gap-0 lg:rounded-lg lg:border lg:border-[var(--border-hairline)] lg:bg-[var(--surface-content)] lg:px-3.5 lg:py-1.5"
    >
      {snapshot.items.map((item) => {
        const tooltip = buildItemTooltip(item, snapshot.fetchedAt, snapshot.stale);
        const ariaLabel = `${item.label} ${item.valueDisplay}, ${directionKoLabel(item.direction)} ${item.changeDisplay}`;
        return (
          <div
            key={item.id}
            data-market-item={item.id}
            title={tooltip}
            aria-label={ariaLabel}
            className="flex min-w-0 items-baseline gap-1 whitespace-nowrap lg:border-l lg:border-[var(--border-hairline)] lg:px-3 first:lg:border-l-0 first:lg:pl-0 last:lg:pr-0 xl:px-3.5"
          >
            <span
              data-market-label
              className="text-[10.5px] font-semibold leading-[1.35] tracking-[-0.01em] text-[var(--ink-muted)] sm:text-[11px]"
            >
              {item.label}
            </span>
            <span className="font-mono-num text-[11.5px] font-bold leading-[1.35] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[12.5px]">
              {item.valueDisplay}
            </span>
            <span
              data-market-direction={item.direction}
              className={`font-mono-num text-[10px] font-semibold leading-[1.35] sm:text-[11px] ${directionTextClass(item.direction)}`}
            >
              {item.changeDisplay}
            </span>
          </div>
        );
      })}
    </div>
  );
}
