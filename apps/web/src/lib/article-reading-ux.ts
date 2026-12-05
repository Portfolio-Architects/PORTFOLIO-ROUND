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

export function initTocScrollSpy(): void {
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

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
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
    const tabs = Array.from(figure.querySelectorAll<HTMLButtonElement>('[data-loop-tab]'));
    if (tabs.length < 2) continue;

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

export function initArticleReadingUx(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  initReadingProgressBar();
  initTocScrollSpy();
  initCopyLinkButtons();
  initMobileTocAutoClose();
  initUsdKrwTooltips();
  initEditorialLoopDiagrams();
}
