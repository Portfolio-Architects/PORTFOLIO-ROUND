import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { createPortal } from 'react-dom';

export type PerTermKey = 'fwd' | 'ttm';

export interface PerTermDefinition {
  key: PerTermKey;
  code: 'FWD' | 'TTM';
  description: string;
}

export const PER_TERM_DEFINITIONS: readonly PerTermDefinition[] = [
  {
    key: 'ttm',
    code: 'TTM',
    description: '최근 12개월 실제 실적 기준 PER',
  },
  {
    key: 'fwd',
    code: 'FWD',
    description: '향후 1년 예상 실적 기준 PER',
  },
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

const noop = () => {};

function usePerTermPopoverSsr(): PerTermPopoverController {
  const reactId = useId();
  return {
    popoverId: `per-term-popover-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`,
    active: null,
    popoverRef: { current: null },
    openHover: noop,
    scheduleHoverClose: noop,
    openFocus: noop,
    closeBlur: noop,
    toggleClick: noop,
    close: noop,
  };
}

function usePerTermPopoverClient(resetKey: string): PerTermPopoverController {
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

  const openHover = useCallback(
    (id: string, anchor: HTMLButtonElement, term: PerTermKey) => {
      clearHideTimer();
      setActive((prev) =>
        (prev && prev.pinned && prev.id !== id) || (prev && prev.id === id && prev.term === term)
          ? prev
          : { id, anchor, term, pinned: false, openedScrollX: window.scrollX, openedScrollY: window.scrollY },
      );
    },
    [clearHideTimer],
  );

  const scheduleHoverClose = useCallback(() => {
    if (activeRef.current?.pinned) return;
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = undefined;
      setActive((prev) => (prev && !prev.pinned ? null : prev));
    }, 90);
  }, [clearHideTimer]);

  const openFocus = useCallback(
    (id: string, anchor: HTMLButtonElement, term: PerTermKey) => {
      clearHideTimer();
      setActive((prev) =>
        prev && prev.id === id && prev.term === term
          ? prev
          : { id, anchor, term, pinned: false, openedScrollX: window.scrollX, openedScrollY: window.scrollY },
      );
    },
    [clearHideTimer],
  );

  const closeBlur = useCallback(
    (id: string) => {
      clearHideTimer();
      setActive((prev) => (!prev || prev.pinned || prev.id !== id ? prev : null));
    },
    [clearHideTimer],
  );

  const toggleClick = useCallback(
    (id: string, anchor: HTMLButtonElement, term: PerTermKey) => {
      clearHideTimer();
      setActive((prev) =>
        prev && prev.id === id && prev.pinned
          ? null
          : { id, anchor, term, pinned: true, openedScrollX: window.scrollX, openedScrollY: window.scrollY },
      );
    },
    [clearHideTimer],
  );

  useEffect(() => {
    close();
  }, [close, resetKey]);

  useEffect(() => () => clearHideTimer(), [clearHideTimer]);

  useEffect(() => {
    if (!active) return;

    const handleDocPointerDown = (ev: globalThis.PointerEvent) => {
      const curr = activeRef.current;
      if (!curr) return;
      const target = ev.target as Node | null;
      if (
        target &&
        (curr.anchor.contains(target) || popoverRef.current?.contains(target))
      ) {
        return;
      }
      close();
    };

    const handleKeyDown = (ev: globalThis.KeyboardEvent) => {
      if (ev.key === 'Escape') {
        close();
      }
    };

    const handleScroll = () => {
      const curr = activeRef.current;
      if (!curr) return;
      const movedY = Math.abs(window.scrollY - curr.openedScrollY);
      const movedX = Math.abs(window.scrollX - curr.openedScrollX);
      if (movedY >= 12 || movedX >= 12) {
        close();
      }
    };

    document.addEventListener('pointerdown', handleDocPointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', handleDocPointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [active, close]);

  return {
    popoverId,
    active,
    popoverRef,
    openHover,
    scheduleHoverClose,
    openFocus,
    closeBlur,
    toggleClick,
    close,
  };
}

export const usePerTermPopover: (resetKey: string) => PerTermPopoverController =
  import.meta.env.SSR && import.meta.env.PROD ? usePerTermPopoverSsr : usePerTermPopoverClient;

export interface PerTermTriggerProps {
  term: PerTermKey;
  popover: PerTermPopoverController;
  className?: string;
}

export function PerTermTrigger({ term, popover, className = '' }: PerTermTriggerProps) {
  const triggerId = useId();
  const def = DEFINITION_BY_KEY[term];
  const isActive = popover.active?.id === triggerId;

  const handlePointerEnter = (ev: PointerEvent<HTMLButtonElement>) => {
    if (ev.pointerType !== 'mouse') return;
    popover.openHover(triggerId, ev.currentTarget, term);
  };

  const handlePointerLeave = (ev: PointerEvent<HTMLButtonElement>) => {
    if (ev.pointerType !== 'mouse') return;
    popover.scheduleHoverClose();
  };

  const handleClick = (ev: MouseEvent<HTMLButtonElement>) => {
    ev.stopPropagation();
    popover.toggleClick(triggerId, ev.currentTarget, term);
  };

  const handleKeyDown = (ev: KeyboardEvent<HTMLButtonElement>) => {
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      popover.close();
    }
  };

  return (
    <button
      type="button"
      data-per-term={term}
      data-active={isActive ? 'true' : undefined}
      aria-expanded={isActive}
      aria-describedby={isActive ? popover.popoverId : undefined}
      aria-label={`${def.code}, ${def.description}`}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocus={(ev) => popover.openFocus(triggerId, ev.currentTarget, term)}
      onBlur={() => popover.closeBlur(triggerId)}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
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

function PerTermPopoverPortalSsr() {
  return null;
}

function PerTermPopoverPortalClient({ popover }: { popover: PerTermPopoverController }) {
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
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const centeredLeft = rect.left + rect.width / 2 - popW / 2;
    const viewportMinLeft = 12;
    const viewportMaxLeft = Math.max(viewportMinLeft, vw - popW - 12);
    const container = active.anchor.closest<HTMLElement>('[data-testid="signature-donut"]');
    let minLeft = viewportMinLeft;
    let maxLeft = viewportMaxLeft;
    if (container) {
      const cRect = container.getBoundingClientRect();
      const cMin = Math.max(viewportMinLeft, cRect.left);
      const cMax = Math.min(viewportMaxLeft, cRect.right - popW);
      if (cMax >= cMin) {
        minLeft = cMin;
        maxLeft = cMax;
      }
    }
    const clampedLeft = Math.max(minLeft, Math.min(maxLeft, centeredLeft));

    const fitsAbove = rect.top - popH - gap >= 12;
    const top = fitsAbove
      ? rect.top - popH - gap
      : Math.max(12, Math.min(vh - popH - 12, rect.bottom + gap));

    const next: PopoverCoords = {
      left: Math.round(clampedLeft),
      top: Math.round(top),
      placement: fitsAbove ? 'top' : 'bottom',
    };

    setCoords((prev) =>
      prev &&
      prev.left === next.left &&
      prev.top === next.top &&
      prev.placement === next.placement
        ? prev
        : next,
    );
  }, [active, close, popoverRef]);

  useLayoutEffect(() => {
    if (!active) {
      setCoords(null);
      return;
    }
    measureAndPosition();
    const handleReposition = () => measureAndPosition();
    window.addEventListener('resize', handleReposition, { passive: true });
    window.addEventListener('scroll', handleReposition, { passive: true });
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition);
    };
  }, [active, measureAndPosition]);

  if (!active || typeof document === 'undefined') return null;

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

export const PerTermPopoverPortal: (props: {
  popover: PerTermPopoverController;
}) => ReturnType<typeof PerTermPopoverPortalClient> =
  import.meta.env.SSR && import.meta.env.PROD
    ? PerTermPopoverPortalSsr
    : PerTermPopoverPortalClient;
