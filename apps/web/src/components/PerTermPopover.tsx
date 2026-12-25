import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

export type PerTermKey = 'fwd' | 'ttm';

export interface PerTermDefinition {
  key: PerTermKey;
  code: 'FWD' | 'TTM';
  description: string;
}

export const PER_TERM_DEFINITIONS: readonly PerTermDefinition[] = [
  { key: 'ttm', code: 'TTM', description: '최근 12개월 실제 실적 기준 PER' },
  { key: 'fwd', code: 'FWD', description: '향후 1년 예상 실적 기준 PER' },
] as const;

const DEFINITION_BY_KEY: Readonly<Record<PerTermKey, PerTermDefinition>> = {
  ttm: PER_TERM_DEFINITIONS[0]!,
  fwd: PER_TERM_DEFINITIONS[1]!,
};

interface ActivePerPopoverState {
  id: string;
  anchor: HTMLButtonElement;
  term: PerTermKey;
  pinned: boolean;
  openedScrollX: number;
  openedScrollY: number;
}

export interface PerTermPopoverController {
  popoverId: string;
  active: ActivePerPopoverState | null;
  popoverRef: React.RefObject<HTMLDivElement | null>;
  openHover: (id: string, anchor: HTMLButtonElement, term: PerTermKey) => void;
  scheduleHoverClose: () => void;
  openFocus: (id: string, anchor: HTMLButtonElement, term: PerTermKey) => void;
  closeBlur: (id: string) => void;
  toggleClick: (id: string, anchor: HTMLButtonElement, term: PerTermKey) => void;
  close: () => void;
}

const IS_PROD_SSR = Boolean(import.meta.env.SSR && import.meta.env.PROD);
const noop = () => {};

export function usePerTermPopover(resetKey: string): PerTermPopoverController {
  const reactId = useId();
  const popoverId = `per-term-popover-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [active, setActive] = useState<ActivePerPopoverState | null>(null);
  const activeRef = useRef<ActivePerPopoverState | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | undefined>(undefined);
  activeRef.current = active;

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== undefined) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = undefined;
    }
  }, []);

  const close = useCallback(() => {
    clearHideTimer();
    setActive(null);
  }, [clearHideTimer]);

  const openEntry = useCallback(
    (id: string, anchor: HTMLButtonElement, term: PerTermKey, mode: 'hover' | 'focus' | 'click') => {
      clearHideTimer();
      const sx = window.scrollX;
      const sy = window.scrollY;
      setActive((prev) => {
        if (mode === 'click') {
          return prev && prev.id === id && prev.pinned
            ? null
            : { id, anchor, term, pinned: true, openedScrollX: sx, openedScrollY: sy };
        }
        if (mode === 'hover' && prev && prev.pinned && prev.id !== id) return prev;
        if (prev && prev.id === id && prev.term === term) return prev;
        return { id, anchor, term, pinned: false, openedScrollX: sx, openedScrollY: sy };
      });
    },
    [clearHideTimer],
  );

  const openHover = useCallback(
    (id: string, anchor: HTMLButtonElement, term: PerTermKey) => openEntry(id, anchor, term, 'hover'),
    [openEntry],
  );
  const openFocus = useCallback(
    (id: string, anchor: HTMLButtonElement, term: PerTermKey) => openEntry(id, anchor, term, 'focus'),
    [openEntry],
  );
  const toggleClick = useCallback(
    (id: string, anchor: HTMLButtonElement, term: PerTermKey) => openEntry(id, anchor, term, 'click'),
    [openEntry],
  );
  const scheduleHoverClose = useCallback(() => {
    if (activeRef.current?.pinned) return;
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = undefined;
      setActive((prev) => (prev && !prev.pinned ? null : prev));
    }, 90);
  }, [clearHideTimer]);
  const closeBlur = useCallback(
    (id: string) => {
      clearHideTimer();
      setActive((prev) => (!prev || prev.pinned || prev.id !== id ? prev : null));
    },
    [clearHideTimer],
  );

  useEffect(() => {
    if (!IS_PROD_SSR) close();
  }, [close, resetKey]);

  useEffect(() => () => clearHideTimer(), [clearHideTimer]);

  useEffect(() => {
    if (IS_PROD_SSR || !active) return;
    const onPointerDown = (ev: globalThis.PointerEvent) => {
      const curr = activeRef.current;
      const target = ev.target as Node | null;
      if (curr && target && (curr.anchor.contains(target) || popoverRef.current?.contains(target))) {
        return;
      }
      close();
    };
    const onKeyDown = (ev: globalThis.KeyboardEvent) => {
      if (ev.key === 'Escape') close();
    };
    const onScroll = () => {
      const curr = activeRef.current;
      if (
        curr &&
        (Math.abs(window.scrollY - curr.openedScrollY) >= 12 ||
          Math.abs(window.scrollX - curr.openedScrollX) >= 12)
      ) {
        close();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll);
    };
  }, [active, close]);

  if (IS_PROD_SSR) {
    return {
      popoverId,
      active: null,
      popoverRef,
      openHover: noop,
      scheduleHoverClose: noop,
      openFocus: noop,
      closeBlur: noop,
      toggleClick: noop,
      close: noop,
    };
  }
  return { popoverId, active, popoverRef, openHover, scheduleHoverClose, openFocus, closeBlur, toggleClick, close };
}

export interface PerTermTriggerProps {
  term: PerTermKey;
  popover: PerTermPopoverController;
  className?: string;
}

export function PerTermTrigger({ term, popover, className = '' }: PerTermTriggerProps) {
  const triggerId = useId();
  const def = DEFINITION_BY_KEY[term];
  const isActive = popover.active?.id === triggerId;

  return (
    <button
      type="button"
      data-per-term={term}
      data-active={isActive ? 'true' : undefined}
      aria-expanded={isActive}
      aria-describedby={isActive ? popover.popoverId : undefined}
      aria-label={`${def.code}, ${def.description}`}
      onPointerEnter={(ev) => {
        if (ev.pointerType === 'mouse') popover.openHover(triggerId, ev.currentTarget, term);
      }}
      onPointerLeave={(ev) => {
        if (ev.pointerType === 'mouse') popover.scheduleHoverClose();
      }}
      onFocus={(ev) => popover.openFocus(triggerId, ev.currentTarget, term)}
      onBlur={() => popover.closeBlur(triggerId)}
      onClick={(ev) => {
        ev.stopPropagation();
        popover.toggleClick(triggerId, ev.currentTarget, term);
      }}
      onKeyDown={(ev) => {
        if (ev.key === 'Escape') {
          ev.stopPropagation();
          popover.close();
        }
      }}
      className={`per-term-trigger ${className}`.trim()}
    >
      {def.code}
    </button>
  );
}

interface PopoverCoords {
  left: number;
  top: number;
  placement: 'top' | 'bottom';
}

export function PerTermPopoverPortal({ popover }: { popover: PerTermPopoverController }) {
  const { active, popoverId, popoverRef, close } = popover;
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const measureAndPosition = useCallback(() => {
    const el = popoverRef.current;
    if (!active || !el) return;
    if (!active.anchor.isConnected) {
      close();
      return;
    }
    const rect = active.anchor.getBoundingClientRect();
    const popRect = el.getBoundingClientRect();
    const popW = popRect.width || 248;
    const popH = popRect.height || 58;
    const gap = 8;
    let minLeft = 12;
    let maxLeft = Math.max(12, window.innerWidth - popW - 12);
    const container = active.anchor.closest<HTMLElement>('[data-testid="signature-donut"]');
    if (container) {
      const cRect = container.getBoundingClientRect();
      const cMin = Math.max(minLeft, cRect.left);
      const cMax = Math.min(maxLeft, cRect.right - popW);
      if (cMax >= cMin) {
        minLeft = cMin;
        maxLeft = cMax;
      }
    }
    const fitsAbove = rect.top - popH - gap >= 12;
    const next: PopoverCoords = {
      left: Math.round(Math.max(minLeft, Math.min(maxLeft, rect.left + rect.width / 2 - popW / 2))),
      top: Math.round(
        fitsAbove
          ? rect.top - popH - gap
          : Math.max(12, Math.min(window.innerHeight - popH - 12, rect.bottom + gap)),
      ),
      placement: fitsAbove ? 'top' : 'bottom',
    };
    setCoords((prev) =>
      prev && prev.left === next.left && prev.top === next.top && prev.placement === next.placement
        ? prev
        : next,
    );
  }, [active, close, popoverRef]);

  useLayoutEffect(() => {
    if (IS_PROD_SSR) return;
    if (!active) {
      setCoords(null);
      return;
    }
    measureAndPosition();
    window.addEventListener('resize', measureAndPosition, { passive: true });
    window.addEventListener('scroll', measureAndPosition, { passive: true });
    return () => {
      window.removeEventListener('resize', measureAndPosition);
      window.removeEventListener('scroll', measureAndPosition);
    };
  }, [active, measureAndPosition]);

  if (IS_PROD_SSR || !active || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={popoverRef}
      id={popoverId}
      role="tooltip"
      data-testid="per-term-popover"
      data-highlighted-term={active.term}
      data-placement={coords?.placement ?? 'top'}
      data-open={coords ? 'true' : 'false'}
      style={{
        left: coords ? `${coords.left}px` : '-9999px',
        top: coords ? `${coords.top}px` : '-9999px',
        pointerEvents: active.pinned ? 'auto' : 'none',
      }}
      className="per-term-popover"
    >
      <dl className="per-term-popover-list">
        {PER_TERM_DEFINITIONS.map((item) => (
          <div
            key={item.key}
            className="per-term-popover-row"
            data-highlighted={active.term === item.key ? 'true' : 'false'}
          >
            <dt className="per-term-popover-code">{item.code}</dt>
            <dd className="per-term-popover-desc">{item.description}</dd>
          </div>
        ))}
      </dl>
    </div>,
    document.body,
  );
}
