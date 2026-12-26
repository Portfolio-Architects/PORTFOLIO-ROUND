import type {
  MarketPulseDirection,
  MarketPulseItem,
  MarketPulseSnapshot,
} from './market-pulse.js';
import {
  buildItemTooltip,
  directionKoLabel,
  directionTextClass,
  formatKstTimestamp,
  splitMarketPulseItems,
} from './market-pulse-format.js';

export {
  buildItemTooltip,
  directionKoLabel,
  directionTextClass,
  formatKstTimestamp,
  splitMarketPulseItems,
};

export const MARKET_PULSE_REFRESH_MS = 3 * 60 * 1000;
export const MARKET_PULSE_EXPECTED_COUNT = 10;

const setA = (n: Element, k: string, v: string) => n.setAttribute(k, v);

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function createItemNode(
  item: MarketPulseItem,
  fetchedAt: string,
  stale: boolean,
  isClone: boolean,
): HTMLDivElement {
  const dir: MarketPulseDirection =
    item.direction === 'up' || item.direction === 'down' ? item.direction : 'flat';
  const label = item.label || '';
  const val = item.valueDisplay ?? (item as { priceDisplay?: string }).priceDisplay ?? '';
  const chg = item.changeDisplay || '';
  const wrap = el('div', 'mp-item');
  wrap.title = buildItemTooltip({ ...item, label, direction: dir }, fetchedAt, stale);
  const lbl = el('span', 'mp-lbl', label);
  const chgEl = el('span', `font-mono-num mp-chg ${directionTextClass(dir)}`, chg);
  if (!isClone) {
    setA(wrap, 'data-market-item', item.id);
    setA(wrap, 'aria-label', `${label} ${val}, ${directionKoLabel(dir)} ${chg}`);
    setA(lbl, 'data-market-label', '');
    setA(chgEl, 'data-market-direction', dir);
  }
  wrap.appendChild(lbl);
  wrap.appendChild(el('span', 'font-mono-num mp-val', val));
  wrap.appendChild(chgEl);
  return wrap;
}

function createGroup(
  items: readonly MarketPulseItem[],
  fetchedAt: string,
  stale: boolean,
  isClone: boolean,
): HTMLDivElement {
  const g = el('div', isClone ? 'market-marquee-clone mp-grp' : 'mp-grp');
  if (isClone) setA(g, 'aria-hidden', 'true');
  const sep = () => {
    const s = el('span', 'mp-sep');
    if (!isClone) setA(s, 'aria-hidden', 'true');
    return s;
  };
  for (let i = 0; i < items.length; i++) {
    const row = el('div', 'mp-row');
    if (i > 0) row.appendChild(sep());
    row.appendChild(createItemNode(items[i]!, fetchedAt, stale, isClone));
    g.appendChild(row);
  }
  g.appendChild(sep());
  return g;
}

export function initMarketPulseStrip(): void {
  if (typeof document === 'undefined') return;
  const strip = document.querySelector<HTMLElement>('[data-testid="market-pulse-strip"]');
  if (!strip || strip.dataset.pulseBound === '1') return;
  strip.dataset.pulseBound = '1';

  let paused = false;
  let inFlight = false;
  let lastMs = Date.parse(strip.dataset.fetchedAt ?? '') || 0;
  const fxWrap = strip.querySelector<HTMLElement>('[data-market-fx]');
  const mq = strip.querySelector<HTMLElement>('[data-testid="market-pulse-marquee"]');
  const track = mq?.querySelector<HTMLElement>('.market-marquee-track') ?? null;

  const syncPause = () => {
    if (!mq) return;
    setA(mq, 'aria-pressed', String(paused));
    setA(mq, 'aria-label', paused ? '시장 지표 흐름 다시 재생' : '시장 지표 흐름 일시정지');
    mq.title = paused ? '다시 흐르게 하려면 클릭하세요' : '멈추려면 클릭하거나 마우스를 올리세요';
    if (track) setA(track, 'data-paused', String(paused));
    const badge = mq.querySelector('[data-testid="market-pulse-paused-indicator"]');
    if (paused && !badge) {
      const b = el('span', 'mp-badge', '일시정지');
      setA(b, 'data-testid', 'market-pulse-paused-indicator');
      mq.appendChild(b);
    } else if (!paused && badge) {
      badge.remove();
    }
  };

  if (mq) {
    const toggle = () => {
      paused = !paused;
      syncPause();
    };
    mq.addEventListener('click', toggle);
    mq.addEventListener('keydown', (ev: KeyboardEvent) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        if (!ev.repeat) toggle();
      }
    });
    syncPause();
  }

  const renderSnapshot = (snapshot: MarketPulseSnapshot) => {
    const { fxItem, tickerItems } = splitMarketPulseItems(snapshot.items);
    const fetchedAt = snapshot.fetchedAt || '';
    const stale = Boolean(snapshot.stale);

    if (fxWrap) {
      fxWrap.hidden = !fxItem;
      fxWrap.className = fxItem ? (tickerItems.length > 0 ? 'mp-fx mp-fx-sep' : 'mp-fx') : 'hidden';
      if (fxItem) fxWrap.replaceChildren(createItemNode(fxItem, fetchedAt, stale, false));
      else fxWrap.replaceChildren();
    }
    if (mq && track) {
      const hasTicker = tickerItems.length > 0;
      mq.hidden = !hasTicker;
      mq.className = hasTicker ? 'mp-mq' : 'hidden';
      if (hasTicker) {
        track.replaceChildren(
          createGroup(tickerItems, fetchedAt, stale, false),
          createGroup(tickerItems, fetchedAt, stale, true),
        );
      } else {
        track.replaceChildren();
      }
    }

    strip.dataset.fetchedAt = fetchedAt;
    strip.dataset.itemCount = String(snapshot.items.length);
    setA(strip, 'data-pulse-stale', String(stale));
    strip.hidden = false;
    strip.classList.replace('hidden', 'flex');
  };

  const fetchLatest = async () => {
    if (inFlight || typeof fetch !== 'function') return;
    inFlight = true;
    try {
      const res = await fetch('/api/market-pulse');
      if (!res.ok) return;
      const data = (await res.json()) as MarketPulseSnapshot;
      if (data?.items?.length) {
        renderSnapshot(data);
        lastMs = Date.parse(data.fetchedAt) || Date.now();
        const fx = data.items.find((i) => i.id === 'usdkrw')?.value;
        if (typeof fx === 'number' && fx > 0) {
          strip.dataset.usdKrwRate = String(fx);
          window.dispatchEvent(new CustomEvent('round:market-pulse', { detail: { usdKrwRate: fx } }));
        }
      }
    } catch {
      // keep SSR snapshot on transient network error
    } finally {
      inFlight = false;
    }
  };

  if (
    (Number(strip.dataset.itemCount) || 0) < MARKET_PULSE_EXPECTED_COUNT ||
    strip.getAttribute('data-pulse-stale') === 'true' ||
    Date.now() - lastMs >= MARKET_PULSE_REFRESH_MS
  ) {
    void fetchLatest();
  }
  const maybeRefresh = () => {
    if (document.visibilityState === 'visible' && Date.now() - lastMs >= MARKET_PULSE_REFRESH_MS) {
      void fetchLatest();
    }
  };
  window.setInterval(maybeRefresh, MARKET_PULSE_REFRESH_MS);
  document.addEventListener('visibilitychange', maybeRefresh);
}
