import { prefetchStockChart } from './stock-chart-client-cache.js';
import { initUsdKrwTooltips } from './usd-krw-converter.js';

/**
 * Lightweight, zero-dependency editorial reading UX helpers for article detail pages:
 * 1. Top reading progress bar (scaleX, rAF-throttled)
 * 2. Desktop TOC active-heading scroll-spy (IntersectionObserver)
 * 3. Copy-link buttons with accessible transient confirmation
 * 4. Mobile collapsible TOC auto-close on anchor jump
 * 5. Automatic Korean USD → KRW dotted-underline conversion popover
 * 6. Interactive editorial loop diagram (`type: loop`) scenario toggle
 */

function copyTextFallback(text: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function initReadingProgressBar(): void {
  const fill = document.getElementById('reading-progress-fill');
  if (!fill) return;

  const target =
    document.querySelector<HTMLElement>('[data-article-body]') ??
    document.querySelector<HTMLElement>('article');
  if (!target) return;

  let rafId = 0;

  const update = () => {
    rafId = 0;
    const rect = target.getBoundingClientRect();
    const docTop = rect.top + window.scrollY;
    const start = Math.max(0, docTop - window.innerHeight * 0.2);
    const end = Math.max(start + 1, docTop + target.offsetHeight - window.innerHeight * 0.72);
    const raw = (window.scrollY - start) / (end - start);
    const ratio = Math.max(0, Math.min(1, raw));
    fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
    fill.dataset.progress = String(Math.round(ratio * 100));
  };

  const schedule = () => {
    if (!rafId) {
      rafId = window.requestAnimationFrame(update);
    }
  };

  update();
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
}

let tocSpyCleanup: (() => void) | null = null;

export function initTocScrollSpy(): void {
  if (tocSpyCleanup) {
    tocSpyCleanup();
    tocSpyCleanup = null;
  }

  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-toc-link]'));
  if (links.length === 0) return;

  const items: Array<{ id: string; link: HTMLAnchorElement; el: HTMLElement }> = [];
  for (const link of links) {
    const href = link.getAttribute('href') ?? '';
    if (!href.startsWith('#') || href.length < 2) continue;
    const id = href.slice(1);
    const el = document.getElementById(id);
    if (el) {
      items.push({ id, link, el });
    }
  }
  if (items.length === 0) return;

  let currentActiveId: string | null = null;

  const setActive = (id: string | null) => {
    if (currentActiveId === id) return;
    currentActiveId = id;
    for (const item of items) {
      const isActive = item.id === id;
      if (isActive) {
        item.link.dataset.active = 'true';
        item.link.setAttribute('aria-current', 'location');
      } else {
        delete item.link.dataset.active;
        item.link.removeAttribute('aria-current');
      }
    }
  };

  const computeActiveFromScroll = () => {
    const thresholdY = 128;
    let activeId = items[0]!.id;
    for (const item of items) {
      const top = item.el.getBoundingClientRect().top;
      if (top <= thresholdY) {
        activeId = item.id;
      } else {
        break;
      }
    }
    setActive(activeId);
  };

  let observer: IntersectionObserver | null = null;
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      () => {
        computeActiveFromScroll();
      },
      {
        rootMargin: '-96px 0px -65% 0px',
        threshold: [0, 1],
      },
    );
    for (const item of items) {
      observer.observe(item.el);
    }
  }

  let rafId = 0;
  const onScroll = () => {
    if (!rafId) {
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        computeActiveFromScroll();
      });
    }
  };

  computeActiveFromScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  tocSpyCleanup = () => {
    observer?.disconnect();
    window.removeEventListener('scroll', onScroll);
    if (rafId) window.cancelAnimationFrame(rafId);
  };
}

export function initCopyLinkButtons(): void {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-copy-link]'));
  if (buttons.length === 0) return;

  for (const btn of buttons) {
    let resetTimer: number | undefined;
    btn.addEventListener('click', async () => {
      const url = window.location.href;
      let copied = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(url);
          copied = true;
        }
      } catch {
        copied = copyTextFallback(url);
      }
      if (!copied) {
        copied = copyTextFallback(url);
      }

      const labelEl = btn.querySelector<HTMLElement>('[data-copy-label]');
      const defaultLabel = btn.dataset.copyDefaultLabel || '링크 복사';
      if (copied) {
        btn.dataset.copied = 'true';
        if (labelEl) labelEl.textContent = '복사됨';
      } else if (labelEl) {
        labelEl.textContent = '복사 실패';
      }

      if (resetTimer) window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        delete btn.dataset.copied;
        if (labelEl) labelEl.textContent = defaultLabel;
      }, 2000);
    });
  }
}

export function initMobileTocAutoClose(): void {
  const details = document.querySelector<HTMLDetailsElement>('[data-testid="mobile-toc"]');
  if (!details) return;
  const links = details.querySelectorAll<HTMLAnchorElement>('a[href^="#"]');
  for (const link of links) {
    link.addEventListener('click', () => {
      details.open = false;
    });
  }
}

export function initEditorialLoopDiagrams(): void {
  const figures = Array.from(
    document.querySelectorAll<HTMLElement>('[data-editorial-chart="loop"][data-loop-interactive="true"]'),
  );
  if (figures.length === 0) return;

  for (const figure of figures) {
    if (figure.dataset.loopBound === 'true') continue;
    const tabs = Array.from(figure.querySelectorAll<HTMLButtonElement>('[data-loop-tab]'));
    if (tabs.length < 2) continue;
    figure.dataset.loopBound = 'true';

    const selectMode = (mode: 'base' | 'alt') => {
      figure.dataset.loopMode = mode;
      for (const tab of tabs) {
        const isActive = tab.dataset.loopTab === mode;
        tab.setAttribute('aria-selected', String(isActive));
      }
    };

    for (const tab of tabs) {
      tab.addEventListener('click', () => {
        const mode = tab.dataset.loopTab === 'alt' ? 'alt' : 'base';
        selectMode(mode);
      });
      tab.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
          ev.preventDefault();
          const nextMode = figure.dataset.loopMode === 'alt' ? 'base' : 'alt';
          selectMode(nextMode);
          const nextBtn = tabs.find((b) => b.dataset.loopTab === nextMode);
          nextBtn?.focus();
        }
      });
    }
  }
}

export interface LiveTocHeadingItem {
  id: string;
  text: string;
  level: 2 | 3;
}

function updateTocNavHeadings(navSelector: string, nextToc: LiveTocHeadingItem[], isDesktop: boolean): void {
  const nav = document.querySelector<HTMLElement>(navSelector);
  const ul = nav?.querySelector('ul');
  if (!ul) return;

  const existingItems = Array.from(ul.children) as HTMLLIElement[];
  const trailingFixed: HTMLLIElement[] = [];
  for (const li of existingItems) {
    const href = li.querySelector('a')?.getAttribute('href') ?? '';
    if (href === '#verification-deck' || href === '#followup-logs') {
      trailingFixed.push(li);
    }
  }

  ul.innerHTML = '';
  for (const heading of nextToc) {
    const li = document.createElement('li');
    if (heading.level === 3) li.className = 'pl-3';
    const a = document.createElement('a');
    a.href = `#${heading.id}`;
    if (isDesktop) {
      a.dataset.tocLink = '';
      a.className = 'block leading-[1.55] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]';
    } else {
      a.className = 'block leading-[1.55] text-[var(--ink-secondary)] hover:text-[var(--accent-ink)]';
    }
    a.textContent = heading.text;
    li.appendChild(a);
    ul.appendChild(li);
  }
  for (const fixedLi of trailingFixed) {
    ul.appendChild(fixedLi);
  }
}

export function reinitArticleBodyEnhancements(nextToc?: LiveTocHeadingItem[]): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (Array.isArray(nextToc)) {
    updateTocNavHeadings('nav[aria-label="본문 목차"]', nextToc, true);
    updateTocNavHeadings('nav[aria-label="모바일 본문 목차"]', nextToc, false);
    initMobileTocAutoClose();
  }
  initUsdKrwTooltips();
  initEditorialLoopDiagrams();
  initTocScrollSpy();
}

let bodyUpdateListenerBound = false;
let companyLinkDragGuardBound = false;

export function initCompanyInlineLinkDragGuard(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (companyLinkDragGuardBound) return;
  companyLinkDragGuardBound = true;

  document.addEventListener('click', (ev) => {
    const target = ev.target as Element | null;
    if (!target?.closest('a.company-inline-link')) return;
    if (window.getSelection?.()?.toString().trim()) {
      ev.preventDefault();
    }
  });
}

export function initStockChartDetailsPrefetch(): void {
  const items = Array.from(
    document.querySelectorAll<HTMLDetailsElement>(
      'details[data-stock-chart-details][data-tv-symbol]',
    ),
  );
  if (items.length === 0) return;

  for (const details of items) {
    if (details.dataset.prefetchBound === 'true') continue;
    details.dataset.prefetchBound = 'true';

    const tvSymbol = details.dataset.tvSymbol ?? '';
    if (!tvSymbol) continue;

    const trigger = () => prefetchStockChart(tvSymbol);
    const summary = details.querySelector('summary');
    summary?.addEventListener('pointerenter', trigger, { passive: true, once: true });
    summary?.addEventListener('focusin', trigger, { passive: true, once: true });
    details.addEventListener('toggle', () => {
      if (details.open) trigger();
    });
  }
}

export function initArticleReadingUx(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  initReadingProgressBar();
  initTocScrollSpy();
  initCopyLinkButtons();
  initMobileTocAutoClose();
  initUsdKrwTooltips();
  initEditorialLoopDiagrams();
  initCompanyInlineLinkDragGuard();
  initStockChartDetailsPrefetch();

  if (!bodyUpdateListenerBound) {
    bodyUpdateListenerBound = true;
    window.addEventListener('round:briefing-body-updated', (ev: Event) => {
      const custom = ev as CustomEvent<{ toc?: LiveTocHeadingItem[] }>;
      reinitArticleBodyEnhancements(custom.detail?.toc);
    });
  }
}
