import {
  trackBriefingBridgeClick,
  trackBriefingReadDepth,
  trackBriefingShare,
  trackShareEngage,
  trackShareLanding,
  type BriefingBridgeTargetType,
} from './analytics-events.js';
import { copyTextToClipboard } from './clipboard.js';
import type { BriefingCardCompanyItem } from './share/briefing-card-canvas.js';
import type { ShareActionOutcome } from './share/web-share.js';
import { prefetchStockChart } from './stock-chart-client-cache.js';
import { initUsdKrwTooltips } from './usd-krw-converter.js';

/**
 * Lightweight, zero-dependency editorial reading UX helpers for article detail pages:
 * 1. Top reading progress bar (scaleX, rAF-throttled) + 50%/90% organic read-depth telemetry
 * 2. Desktop TOC active-heading scroll-spy (IntersectionObserver)
 * 3. Copy-link & native Web Share buttons with accessible transient confirmation
 * 4. Mobile collapsible TOC auto-close on anchor jump
 * 5. Automatic Korean USD → KRW dotted-underline conversion popover
 * 6. Interactive editorial loop diagram (`type: loop`) scenario toggle
 */

let readingProgressCleanup: (() => void) | null = null;

export function initReadingProgressBar(): void {
  if (readingProgressCleanup) {
    readingProgressCleanup();
    readingProgressCleanup = null;
  }

  const fill = document.getElementById('reading-progress-fill');
  if (!fill) return;

  const target =
    document.querySelector<HTMLElement>('[data-article-body]') ??
    document.querySelector<HTMLElement>('article');
  if (!target) return;

  const briefingSlug = target.dataset.briefingSlug?.trim() || '';
  const briefingTrack = target.dataset.briefingTrack?.trim() || undefined;
  let sentDepth50 = false;
  let sentDepth90 = false;
  let rafId = 0;

  const update = () => {
    rafId = 0;
    const rect = target.getBoundingClientRect();
    const docTop = rect.top + window.scrollY;
    const start = Math.max(0, docTop - window.innerHeight * 0.2);
    const end = Math.max(start + 1, docTop + target.offsetHeight - window.innerHeight * 0.72);
    const raw = (window.scrollY - start) / (end - start);
    const ratio = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0;
    const pct = Math.round(ratio * 100);
    fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
    fill.dataset.progress = String(pct);

    if (briefingSlug) {
      if (pct >= 50 && !sentDepth50) {
        sentDepth50 = true;
        trackBriefingReadDepth({ slug: briefingSlug, depthPct: 50, track: briefingTrack });
      }
      if (pct >= 90 && !sentDepth90) {
        sentDepth90 = true;
        trackBriefingReadDepth({ slug: briefingSlug, depthPct: 90, track: briefingTrack });
      }
    }
  };

  const schedule = () => {
    if (!rafId) {
      rafId = window.requestAnimationFrame(update);
    }
  };

  update();
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  readingProgressCleanup = () => {
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    if (rafId) window.cancelAnimationFrame(rafId);
  };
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
  const mobileCurrentLabel = document.querySelector<HTMLElement>('[data-mobile-reading-current]');
  const mobileSheetLinks = Array.from(
    document.querySelectorAll<HTMLAnchorElement>('[data-mobile-reading-link]'),
  );

  const setActive = (id: string | null) => {
    if (currentActiveId === id) return;
    currentActiveId = id;
    let activeTitle = '';
    for (const item of items) {
      const isActive = item.id === id;
      if (isActive) {
        item.link.dataset.active = 'true';
        item.link.setAttribute('aria-current', 'location');
        if (!activeTitle) activeTitle = item.link.textContent?.trim() ?? '';
      } else {
        delete item.link.dataset.active;
        item.link.removeAttribute('aria-current');
      }
    }
    if (mobileCurrentLabel && activeTitle) {
      mobileCurrentLabel.textContent = activeTitle;
    }
    for (const mLink of mobileSheetLinks) {
      const href = mLink.getAttribute('href') ?? '';
      const isActive = Boolean(id && href === `#${id}`);
      if (isActive) {
        mLink.dataset.active = 'true';
        mLink.setAttribute('aria-current', 'location');
      } else {
        delete mLink.dataset.active;
        mLink.removeAttribute('aria-current');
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
    if (btn.dataset.copyBound === 'true') continue;
    btn.dataset.copyBound = 'true';
    let resetTimer: number | undefined;
    btn.addEventListener('click', async () => {
      if (import.meta.env.SSR && import.meta.env.PROD) return;
      const url = btn.dataset.shareUrl || window.location.href;
      const shareTitle = btn.dataset.shareTitle?.trim() || '';
      const clipboardText = shareTitle ? `${shareTitle}\n${url}` : url;
      let outcome: ShareActionOutcome;
      try {
        const { shareTextOrCopy } = await import('./share/web-share.js');
        outcome = await shareTextOrCopy({
          title: shareTitle || document.title || '라운드 리서치',
          text: shareTitle || document.title || '라운드 리서치',
          url,
          clipboardText,
          fallbackMethod: 'copy_link',
        });
      } catch {
        const copied = await copyTextToClipboard(clipboardText);
        outcome = copied ? 'copy_link' : 'failed';
      }
      if (outcome === 'cancelled') return;

      const labelEl = btn.querySelector<HTMLElement>('[data-copy-label]');
      const defaultLabel = btn.dataset.copyDefaultLabel || '링크 복사';
      if (outcome !== 'failed') {
        btn.dataset.copied = 'true';
        if (labelEl) labelEl.textContent = outcome === 'native_share' ? '공유 완료' : '복사됨';
        if (btn.dataset.shareSlug) {
          trackBriefingShare({
            slug: btn.dataset.shareSlug,
            sectorCode: btn.dataset.shareSector || 'other',
            method: outcome === 'native_share' ? 'native_share' : 'copy_link',
          });
        }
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
    if (link.dataset.tocCloseBound === 'true') continue;
    link.dataset.tocCloseBound = 'true';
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

const PRESERVED_TOC_HREFS = new Set([
  '#verification-deck',
  '#followup-logs',
  '#related-reports',
  '#related-stocks',
]);

function updateTocNavHeadings(
  navSelector: string,
  nextToc: LiveTocHeadingItem[],
  mode: 'desktop' | 'mobile' | 'mobile-sheet',
): void {
  const nav = document.querySelector<HTMLElement>(navSelector);
  const ul = nav?.querySelector('ul');
  if (!ul) return;

  const existingItems = Array.from(ul.children) as HTMLLIElement[];
  const trailingFixed: HTMLLIElement[] = [];
  for (const li of existingItems) {
    const anchor = li.querySelector('a');
    const href = anchor?.getAttribute('href') ?? '';
    const isFixed =
      li.hasAttribute('data-toc-fixed') ||
      PRESERVED_TOC_HREFS.has(href) ||
      Boolean(anchor?.hasAttribute('data-briefing-bridge-tool')) ||
      anchor?.getAttribute('data-testid') === 'toc-quick-tool-bridge';
    if (isFixed) {
      trailingFixed.push(li);
    }
  }

  const inTocRail = mode === 'desktop' && Boolean(nav?.closest('.round-toc-rail'));
  ul.innerHTML = '';
  for (const heading of nextToc) {
    const li = document.createElement('li');
    if (heading.level === 3 && !inTocRail) li.className = 'pl-3';
    const a = document.createElement('a');
    a.href = `#${heading.id}`;
    if (mode === 'desktop') {
      a.dataset.tocLink = '';
      a.dataset.tocLevel = heading.level === 3 ? '3' : '2';
      a.className = 'block leading-[1.55] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]';
    } else if (mode === 'mobile-sheet') {
      a.dataset.mobileReadingLink = '';
      a.className =
        'flex min-h-[40px] items-center py-2 leading-[1.45] text-[var(--ink-secondary)] data-[active=true]:font-bold data-[active=true]:text-[var(--accent-ink)]';
    } else {
      a.className =
        'flex min-h-[38px] items-center py-2 leading-[1.5] text-[var(--ink-secondary)] hover:text-[var(--accent-ink)]';
    }
    a.textContent = heading.text;
    li.appendChild(a);
    ul.appendChild(li);
  }
  for (const fixedLi of trailingFixed) {
    ul.appendChild(fixedLi);
  }
}

let scrollCueCleanup: (() => void) | null = null;

export function initHorizontalScrollCues(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  scrollCueCleanup?.();
  scrollCueCleanup = null;

  const wraps = Array.from(document.querySelectorAll<HTMLElement>('.editorial-table-wrap, .editorial-line-wrap'));
  if (wraps.length === 0) return;

  const syncCue = (el: HTMLElement) => {
    const more = el.scrollWidth > el.clientWidth + 2 && el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    if (more) el.dataset.scrollMore = 'true';
    else delete el.dataset.scrollMore;
  };
  let rafId = 0;
  const syncAll = () => {
    rafId = 0;
    for (const el of wraps) syncCue(el);
  };
  const schedule = () => {
    if (!rafId) rafId = window.requestAnimationFrame(syncAll);
  };
  syncAll();
  for (const el of wraps) el.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  scrollCueCleanup = () => {
    for (const el of wraps) el.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    if (rafId) window.cancelAnimationFrame(rafId);
  };
}

let mobileReadingBarCleanup: (() => void) | null = null;

export function initMobileReadingBar(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  mobileReadingBarCleanup?.();
  mobileReadingBarCleanup = null;

  const bar = document.querySelector<HTMLElement>('[data-mobile-reading-bar]');
  const mobileToc = document.querySelector<HTMLElement>('[data-testid="mobile-toc"]');
  if (!bar || !mobileToc) return;

  const sheet = bar.querySelector<HTMLElement>('[data-mobile-reading-sheet]');
  const tocBtn = bar.querySelector<HTMLButtonElement>('[data-mobile-reading-toc-btn]');
  const chevron = bar.querySelector<SVGElement>('[data-mobile-reading-chevron]');
  const topBtn = bar.querySelector<HTMLButtonElement>('[data-mobile-reading-top-btn]');
  let sheetOpen = false;
  let rafId = 0;

  const setSheetOpen = (open: boolean) => {
    sheetOpen = open;
    sheet?.classList.toggle('hidden', !open);
    tocBtn?.setAttribute('aria-expanded', String(open));
    if (chevron) {
      if (open) chevron.dataset.open = 'true';
      else delete chevron.dataset.open;
    }
  };
  const syncVisibility = () => {
    rafId = 0;
    const rect = mobileToc.getBoundingClientRect();
    const show = window.innerWidth < 1024 && rect.height > 0 && rect.bottom < 0;
    bar.classList.toggle('hidden', !show);
    bar.setAttribute('aria-hidden', String(!show));
    if (!show && sheetOpen) setSheetOpen(false);
  };
  const scheduleSync = () => {
    if (!rafId) rafId = window.requestAnimationFrame(syncVisibility);
  };
  const onTocClick = () => setSheetOpen(!sheetOpen);
  const onTopClick = () => {
    setSheetOpen(false);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };
  const onSheetClick = (ev: MouseEvent) => {
    if (resolveClickTargetElement(ev.target)?.closest('a[href]')) setSheetOpen(false);
  };
  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape' && sheetOpen) {
      setSheetOpen(false);
      tocBtn?.focus();
    }
  };
  const onDocClick = (ev: MouseEvent) => {
    if (!sheetOpen) return;
    const target = resolveClickTargetElement(ev.target);
    if (target && !bar.contains(target)) setSheetOpen(false);
  };

  syncVisibility();
  window.addEventListener('scroll', scheduleSync, { passive: true });
  window.addEventListener('resize', scheduleSync, { passive: true });
  tocBtn?.addEventListener('click', onTocClick);
  topBtn?.addEventListener('click', onTopClick);
  sheet?.addEventListener('click', onSheetClick);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('click', onDocClick);

  mobileReadingBarCleanup = () => {
    window.removeEventListener('scroll', scheduleSync);
    window.removeEventListener('resize', scheduleSync);
    tocBtn?.removeEventListener('click', onTocClick);
    topBtn?.removeEventListener('click', onTopClick);
    sheet?.removeEventListener('click', onSheetClick);
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('click', onDocClick);
    if (rafId) window.cancelAnimationFrame(rafId);
  };
}

export function reinitArticleBodyEnhancements(nextToc?: LiveTocHeadingItem[]): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (Array.isArray(nextToc)) {
    updateTocNavHeadings('nav[aria-label="본문 목차"]', nextToc, 'desktop');
    updateTocNavHeadings('nav[aria-label="모바일 본문 목차"]', nextToc, 'mobile');
    updateTocNavHeadings('nav[aria-label="빠른 목차 이동"]', nextToc, 'mobile-sheet');
    initMobileTocAutoClose();
  }
  initUsdKrwTooltips();
  initEditorialLoopDiagrams();
  initHorizontalScrollCues();
  initTocScrollSpy();
}

let bodyUpdateListenerBound = false;
let companyLinkDragGuardBound = false;

function resolveClickTargetElement(target: EventTarget | null): Element | null {
  if (!target || typeof target !== 'object') return null;
  if (typeof (target as Element).closest === 'function') {
    return target as Element;
  }
  const parent = (target as Node).parentElement;
  return parent && typeof parent.closest === 'function' ? parent : null;
}

export function initCompanyInlineLinkDragGuard(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (companyLinkDragGuardBound) return;
  companyLinkDragGuardBound = true;

  document.addEventListener('click', (ev) => {
    const target = resolveClickTargetElement(ev.target);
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

interface BriefingShareBarPayload {
  slug: string;
  sectorCode: string;
  sectorLabel: string;
  accentHex?: string;
  title: string;
  publishedDate: string;
  takeaway: string;
  checkpoints: string[];
  companies: BriefingCardCompanyItem[];
  shareUrl: string;
  fromSharedLink?: boolean;
}

export const BRIEFING_SHARE_ENGAGE_CLICK_SELECTOR = [
  'a[data-detail-company-chip]',
  'a.company-inline-link',
  'a[href^="/companies/"]',
  'a[href^="/briefings/"]',
  'a[href^="/tools"]',
  'a[href^="/investor-life"]',
  'a[data-testid="detail-research-topic-link"]',
].join(', ');

export function initBriefingShareBar(): void {
  const bar = document.querySelector<HTMLElement>('[data-briefing-share-payload]');
  if (!bar || bar.dataset.shareBound === 'true') return;
  bar.dataset.shareBound = 'true';

  let payload: BriefingShareBarPayload;
  try {
    payload = JSON.parse(bar.dataset.briefingSharePayload ?? '') as BriefingShareBarPayload;
  } catch {
    return;
  }
  if (!payload || !payload.slug) return;
  const data = payload;

  if (data.fromSharedLink) {
    trackShareLanding({ surface: 'briefing', shareKind: 'summary', sharedRefId: data.slug });
    let engaged = false;
    const fireEngage = (action: 'read_mid' | 'open_content') => {
      if (engaged) return;
      engaged = true;
      trackShareEngage({
        surface: 'briefing',
        shareKind: 'summary',
        action,
        useBeacon: action === 'open_content',
      });
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('click', onClick);
    };
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      if (h > 0 && window.scrollY / h >= 0.5) fireEngage('read_mid');
    };
    const onClick = (ev: MouseEvent) => {
      if (ev.defaultPrevented) return;
      const target = resolveClickTargetElement(ev.target);
      const matched = target?.closest(BRIEFING_SHARE_ENGAGE_CLICK_SELECTOR);
      if (!matched) return;
      if (
        matched.classList?.contains('company-inline-link') &&
        window.getSelection?.()?.toString().trim()
      ) {
        return;
      }
      fireEngage('open_content');
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('click', onClick, { passive: true });
  }

  const cardBtn = bar.querySelector<HTMLButtonElement>('[data-briefing-card-btn]');
  const tocCardBtns =
    typeof document.querySelectorAll === 'function'
      ? Array.from(document.querySelectorAll<HTMLButtonElement>('[data-toc-summary-card-btn]'))
      : [];
  if (cardBtn) {
    let busy = false;
    let cardResetTimer: number | undefined;
    const triggerSummaryCard = async (sourceBtn?: HTMLButtonElement) => {
      if ((import.meta.env.SSR && import.meta.env.PROD) || busy) return;
      if (cardResetTimer) window.clearTimeout(cardResetTimer);
      busy = true;
      cardBtn.disabled = true;
      cardBtn.textContent = '카드 생성 중';
      if (sourceBtn && sourceBtn !== cardBtn) {
        sourceBtn.disabled = true;
        sourceBtn.textContent = '카드 생성 중';
      }
      try {
        const [{ renderBriefingSummaryCardPngDataUrl }, { shareImageOrDownload }] = await Promise.all([
          import('./share/briefing-card-canvas.js'),
          import('./share/web-share.js'),
        ]);
        const dataUrl = await renderBriefingSummaryCardPngDataUrl(data);
        const safeSlug = data.slug.replace(/[^a-z0-9-_]/gi, '').slice(0, 48) || 'note';
        const outcome = await shareImageOrDownload({
          dataUrl,
          filename: `round-briefing-${safeSlug}.png`,
          title: data.title,
          text: `${data.title} · 라운드 리서치`,
          url: data.shareUrl,
        });
        if (outcome === 'native_share_image' || outcome === 'download_png') {
          trackBriefingShare({ slug: data.slug, sectorCode: data.sectorCode, method: outcome });
          const doneText = outcome === 'native_share_image' ? '공유 완료' : '요약 카드 저장됨';
          cardBtn.textContent = doneText;
          if (sourceBtn && sourceBtn !== cardBtn) sourceBtn.textContent = doneText;
        } else {
          cardBtn.textContent = '요약 카드 공유';
          if (sourceBtn && sourceBtn !== cardBtn) sourceBtn.textContent = '요약 카드 저장';
        }
      } catch {
        cardBtn.textContent = '저장 실패';
        if (sourceBtn && sourceBtn !== cardBtn) sourceBtn.textContent = '저장 실패';
      } finally {
        busy = false;
        cardBtn.disabled = false;
        if (sourceBtn && sourceBtn !== cardBtn) sourceBtn.disabled = false;
        cardResetTimer = window.setTimeout(() => {
          cardBtn.textContent = '요약 카드 공유';
          if (sourceBtn && sourceBtn !== cardBtn) sourceBtn.textContent = '요약 카드 저장';
        }, 2400);
      }
    };
    cardBtn.addEventListener('click', () => void triggerSummaryCard(cardBtn));
    for (const tocBtn of tocCardBtns) {
      if (tocBtn.dataset.tocCardBound === 'true') continue;
      tocBtn.dataset.tocCardBound = 'true';
      tocBtn.addEventListener('click', () => void triggerSummaryCard(tocBtn));
    }
  }

  const linkBtn = bar.querySelector<HTMLButtonElement>('[data-briefing-link-btn]');
  if (linkBtn) {
    let timer: number | undefined;
    linkBtn.addEventListener('click', async () => {
      if (import.meta.env.SSR && import.meta.env.PROD) return;
      try {
        const { shareTextOrCopy } = await import('./share/web-share.js');
        const outcome = await shareTextOrCopy({
          title: data.title,
          text: `${data.title} · 라운드 리서치`,
          url: data.shareUrl,
          clipboardText: `${data.title}\n${data.shareUrl}`,
          fallbackMethod: 'copy_link',
        });
        if (outcome === 'cancelled' || outcome === 'failed') return;
        trackBriefingShare({
          slug: data.slug,
          sectorCode: data.sectorCode,
          method: outcome === 'native_share' ? 'native_share' : 'copy_link',
        });
        linkBtn.textContent = outcome === 'native_share' ? '공유 완료' : '복사됨';
        if (timer) window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          linkBtn.textContent = '링크 복사';
        }, 2000);
      } catch {
        // Ignore transient share runtime errors
      }
    });
  }
}

let bridgeTrackingCleanup: (() => void) | null = null;

export function initBriefingBridgeTracking(): void {
  if (bridgeTrackingCleanup) {
    bridgeTrackingCleanup();
    bridgeTrackingCleanup = null;
  }

  const bodyEl = document.querySelector<HTMLElement>('[data-article-body]');
  const slug = bodyEl?.dataset.briefingSlug?.trim() || '';
  if (!slug) return;

  const onBridgeClick = (ev: MouseEvent) => {
    if (ev.defaultPrevented) return;
    const target = resolveClickTargetElement(ev.target);
    const anchor = target?.closest<HTMLAnchorElement>('a[href]');
    if (!anchor) return;
    const href = anchor.getAttribute('href') || '';
    if (!href) return;

    let targetType: BriefingBridgeTargetType | null = null;
    if (anchor.matches('a[data-contextual-hub], a[data-briefing-bridge-tool]')) {
      targetType = 'tool';
    } else if (anchor.closest('#related-reports') && href.startsWith('/briefings/')) {
      targetType = 'related';
    } else if (
      (anchor.closest('#followup-logs') ||
        anchor.closest('[data-testid="parent-briefing-link"]') ||
        anchor.closest('[data-testid="parent-briefing-footer"]')) &&
      href.startsWith('/briefings/')
    ) {
      targetType = 'followup';
    } else if (anchor.closest('[data-article-body]')) {
      if (href.startsWith('/tools') || href.startsWith('/investor-life')) {
        targetType = 'tool';
      } else if (href.startsWith('/briefings/')) {
        targetType = 'related';
      }
    }

    if (targetType) {
      trackBriefingBridgeClick({ slug, targetType, targetHref: href });
    }
  };

  document.addEventListener('click', onBridgeClick, { passive: true });
  bridgeTrackingCleanup = () => {
    document.removeEventListener('click', onBridgeClick);
  };
}

export function initArticleReadingUx(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  initReadingProgressBar();
  initTocScrollSpy();
  initCopyLinkButtons();
  initBriefingShareBar();
  initBriefingBridgeTracking();
  initMobileTocAutoClose();
  initMobileReadingBar();
  initHorizontalScrollCues();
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
