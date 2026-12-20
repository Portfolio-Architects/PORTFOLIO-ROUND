import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  MarketPulseDirection,
  MarketPulseItem,
  MarketPulseSnapshot,
} from '../lib/market-pulse.js';
import { directionTextClass } from '../lib/sector-bubble-layout.js';

interface MarketPulseStripProps {
  initialSnapshot: MarketPulseSnapshot | null;
  refreshIntervalMs?: number;
}

const DEFAULT_REFRESH_INTERVAL_MS = 3 * 60 * 1000;
const EXPECTED_INDICATOR_COUNT = 10;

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
  const [paused, setPaused] = useState(false);
  const safeIntervalMs =
    Number.isFinite(refreshIntervalMs) && refreshIntervalMs >= 10_000
      ? refreshIntervalMs
      : DEFAULT_REFRESH_INTERVAL_MS;
  const lastFetchedMsRef = useRef<number>(
    initialSnapshot?.fetchedAt ? Date.parse(initialSnapshot.fetchedAt) || 0 : 0,
  );
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  const fetchLatest = useCallback(async () => {
    if (inFlightRef.current || !mountedRef.current) return;
    inFlightRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch('/api/market-pulse', {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok || !mountedRef.current) return;
      const data = (await res.json()) as MarketPulseSnapshot;
      if (mountedRef.current && data && Array.isArray(data.items) && data.items.length > 0) {
        setSnapshot(data);
        const parsed = Date.parse(data.fetchedAt);
        lastFetchedMsRef.current = Number.isFinite(parsed) ? parsed : Date.now();
        window.dispatchEvent(new CustomEvent('round:market-pulse', { detail: data }));
      }
    } catch {
      // Preserve last valid snapshot or stay quietly hidden on transient network errors
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const needsInitialFetch =
      !initialSnapshot ||
      initialSnapshot.items.length < EXPECTED_INDICATOR_COUNT ||
      initialSnapshot.stale ||
      Date.now() - lastFetchedMsRef.current >= safeIntervalMs;

    if (needsInitialFetch) {
      void fetchLatest();
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchLatest();
      }
    }, safeIntervalMs);

    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchedMsRef.current >= safeIntervalMs
      ) {
        void fetchLatest();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [fetchLatest, initialSnapshot, safeIntervalMs]);

  if (!snapshot || snapshot.items.length === 0) {
    return null;
  }

  const fxItem = snapshot.items.find((i) => i.id === 'usdkrw') ?? snapshot.items[2] ?? null;
  const tickerItems = snapshot.items.filter((i) => i.id !== fxItem?.id);

  const renderItem = (item: MarketPulseItem, opts: { isClone?: boolean; pinnedFx?: boolean } = {}) => {
    const { isClone = false, pinnedFx = false } = opts;
    const tooltip = buildItemTooltip(item, snapshot.fetchedAt, snapshot.stale);
    const ariaLabel = `${item.label} ${item.valueDisplay}, ${directionKoLabel(item.direction)} ${item.changeDisplay}`;

    return (
      <div
        key={isClone ? `${item.id}-clone` : item.id}
        data-market-item={isClone ? undefined : item.id}
        title={tooltip}
        aria-label={isClone ? undefined : ariaLabel}
        className={`flex shrink-0 items-baseline whitespace-nowrap ${
          pinnedFx ? 'gap-[3px] min-[390px]:gap-1' : 'gap-1 sm:gap-1.5'
        }`}
      >
        <span
          data-market-label={isClone ? undefined : ''}
          className={`font-semibold leading-[1.35] text-[var(--ink-muted)] sm:text-[11px] sm:tracking-[-0.01em] ${
            pinnedFx
              ? 'text-[9.5px] tracking-[-0.02em] min-[390px]:text-[10.5px] min-[390px]:tracking-[-0.01em]'
              : 'text-[10.5px] tracking-[-0.01em]'
          }`}
        >
          {item.label}
        </span>
        <span
          className={`font-mono-num font-bold leading-[1.35] text-[var(--ink-primary)] sm:text-[12.5px] sm:tracking-[-0.02em] ${
            pinnedFx
              ? 'text-[11px] tracking-[-0.03em] min-[390px]:text-[11.5px] min-[390px]:tracking-[-0.02em]'
              : 'text-[11.5px] tracking-[-0.02em]'
          }`}
        >
          {item.valueDisplay}
        </span>
        <span
          data-market-direction={isClone ? undefined : item.direction}
          className={`font-mono-num font-semibold leading-[1.35] sm:text-[11px] sm:tracking-normal ${
            pinnedFx
              ? 'text-[9.5px] tracking-[-0.02em] min-[390px]:text-[10px] min-[390px]:tracking-normal'
              : 'text-[10px] tracking-[-0.01em]'
          } ${directionTextClass(item.direction)}`}
        >
          {item.changeDisplay}
        </span>
      </div>
    );
  };

  return (
    <div
      data-testid="market-pulse-strip"
      role="region"
      aria-label="주요 시장 지표"
      className="-mt-8 sm:mt-2.5 sm:flex sm:items-center sm:gap-2.5 lg:mt-0 lg:min-w-0 lg:flex-1 lg:max-w-[740px] lg:py-0.5 xl:max-w-[880px]"
    >
      {/* Pinned USD/KRW Anchor: mobile top-right beside brand+search, tablet/desktop left side of ticker strip */}
      {fxItem && (
        <div
          data-market-fx
          className="ml-auto flex min-h-8 w-fit items-center justify-end pr-[42px] sm:ml-0 sm:min-h-0 sm:w-auto sm:shrink-0 sm:justify-start sm:border-r sm:border-[var(--border-strong)] sm:pr-3"
        >
          {renderItem(fxItem, { pinnedFx: true })}
        </div>
      )}

      {/* Continuous Horizontal Marquee Ticker: S&P 500, 나스닥, KOSPI, 미 10년물, 달러인덱스, WTI 유가, 금, 비트코인, VIX */}
      {tickerItems.length > 0 && (
        <div
          data-testid="market-pulse-marquee"
          role="button"
          tabIndex={0}
          aria-pressed={paused}
          aria-label={paused ? '시장 지표 흐름 다시 재생' : '시장 지표 흐름 일시정지'}
          onClick={() => setPaused((p) => !p)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setPaused((p) => !p);
            }
          }}
          title={paused ? '다시 흐르게 하려면 클릭하세요' : '멈추려면 클릭하거나 마우스를 올리세요'}
          className="mt-2 min-w-0 flex-1 cursor-pointer border-t border-[var(--border-hairline)] pt-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)] sm:mt-0 sm:border-t-0 sm:pt-0"
        >
          <div className="market-marquee-viewport">
            <div
              className="market-marquee-track items-center"
              data-paused={paused ? 'true' : 'false'}
            >
              {/* Track 1: Accessible primary items */}
              <div className="flex shrink-0 items-center gap-4 pr-4 sm:gap-5 sm:pr-5">
                {tickerItems.map((item, idx) => (
                  <div key={item.id} className="flex shrink-0 items-center gap-4 sm:gap-5">
                    {idx > 0 && (
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-px shrink-0 bg-[var(--border-hairline)]"
                      />
                    )}
                    {renderItem(item)}
                  </div>
                ))}
                <span
                  aria-hidden="true"
                  className="h-2.5 w-px shrink-0 bg-[var(--border-hairline)]"
                />
              </div>

              {/* Track 2: Seamless loop clone (hidden from screen readers & reduced-motion) */}
              <div
                aria-hidden="true"
                className="market-marquee-clone flex shrink-0 items-center gap-4 pr-4 sm:gap-5 sm:pr-5"
              >
                {tickerItems.map((item, idx) => (
                  <div key={`${item.id}-clone-wrap`} className="flex shrink-0 items-center gap-4 sm:gap-5">
                    {idx > 0 && (
                      <span className="h-2.5 w-px shrink-0 bg-[var(--border-hairline)]" />
                    )}
                    {renderItem(item, { isClone: true })}
                  </div>
                ))}
                <span className="h-2.5 w-px shrink-0 bg-[var(--border-hairline)]" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
