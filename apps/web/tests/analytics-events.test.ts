import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildGa4InlineBootstrapScript,
  resolveAnalyticsLandingSource,
} from '../src/lib/analytics.js';
import {
  CLIENT_GA4_IGNORE_STORAGE_KEY,
  trackBriefingBridgeClick,
  trackBriefingReadDepth,
  trackToolBriefingClick,
} from '../src/lib/analytics-events.js';

const WEB_ROOT = path.resolve(import.meta.dirname, '..');

function runGa4Bootstrap(options: { href: string; referrer?: string }) {
  const script = buildGa4InlineBootstrapScript('G-NBZVEWQKMW')!;
  const url = new URL(options.href);
  const windowMock: Record<string, unknown> = {
    location: { href: url.href, hostname: url.hostname },
    navigator: { webdriver: false },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    history: { replaceState: () => {} },
  };
  const documentMock = {
    referrer: options.referrer ?? '',
    createElement: (tag: string) => ({ tag, async: false, src: '' }),
    head: { appendChild: (node: unknown) => node },
  };
  const fn = new Function('window', 'document', 'URL', script);
  fn(windowMock, documentMock, URL);
  return {
    dataLayer: windowMock.dataLayer as Array<IArguments>,
    gtag: windowMock.gtag as (...args: unknown[]) => void,
  };
}

function installWindowMock(options: {
  hostname?: string;
  webdriver?: boolean;
  ignored?: boolean;
  withGtag?: boolean;
} = {}) {
  const calls: Array<unknown[]> = [];
  const storage = new Map<string, string>();
  if (options.ignored) storage.set(CLIENT_GA4_IGNORE_STORAGE_KEY, '1');

  const win: Record<string, unknown> = {
    location: { hostname: options.hostname ?? 'roundfolio.net' },
    navigator: { webdriver: options.webdriver ?? false },
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
    },
  };
  if (options.withGtag !== false) {
    win.gtag = (...args: unknown[]) => {
      calls.push(args);
    };
  }
  vi.stubGlobal('window', win);
  return { calls };
}

describe('organic engagement analytics-events helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('tracks briefing_read_depth with optional track parameter', () => {
    const prod = installWindowMock();

    expect(
      trackBriefingReadDepth({
        slug: 'pension-isa-us-dividend-foreign-tax-credit-2026',
        depthPct: 50,
        track: 'tools_faq',
      }),
    ).toBe(true);
    expect(
      trackBriefingReadDepth({
        slug: 'semco-apple-mlcc-price-negotiation',
        depthPct: 90,
      }),
    ).toBe(true);

    expect(prod.calls).toEqual([
      [
        'event',
        'briefing_read_depth',
        {
          slug: 'pension-isa-us-dividend-foreign-tax-credit-2026',
          depth_pct: 50,
          track: 'tools_faq',
        },
      ],
      [
        'event',
        'briefing_read_depth',
        {
          slug: 'semco-apple-mlcc-price-negotiation',
          depth_pct: 90,
        },
      ],
    ]);
  });

  it('tracks briefing_bridge_click and tool_briefing_click while stripping query strings for privacy', () => {
    const prod = installWindowMock();

    expect(
      trackBriefingBridgeClick({
        slug: 'pension-isa-us-dividend-foreign-tax-credit-2026',
        targetType: 'tool',
        targetHref: '/tools/dividend-tax?kr=12000000&us=8000000',
      }),
    ).toBe(true);
    expect(
      trackBriefingBridgeClick({
        slug: 'semco-apple-mlcc-price-negotiation',
        targetType: 'related',
        targetHref: 'https://roundfolio.net/briefings/krw-jpy-820-travel-vs-hyundai?sh=1',
      }),
    ).toBe(true);
    expect(
      trackToolBriefingClick({
        toolId: 'us-stock-tax',
        targetType: 'faq_briefing',
        targetHref: '/briefings/us-stock-tax-year-end-2026-sell-deadline-t1?ref=tool',
      }),
    ).toBe(true);
    expect(
      trackToolBriefingClick({
        toolId: 'dividend-tax',
        targetType: 'investor_life',
        targetHref: '/investor-life',
      }),
    ).toBe(true);
    expect(
      trackToolBriefingClick({
        toolId: 'tax-saving-accounts',
        targetType: 'research',
        targetHref: '/research',
      }),
    ).toBe(true);

    expect(prod.calls).toEqual([
      [
        'event',
        'briefing_bridge_click',
        {
          slug: 'pension-isa-us-dividend-foreign-tax-credit-2026',
          target_type: 'tool',
          target_href: '/tools/dividend-tax',
        },
      ],
      [
        'event',
        'briefing_bridge_click',
        {
          slug: 'semco-apple-mlcc-price-negotiation',
          target_type: 'related',
          target_href: '/briefings/krw-jpy-820-travel-vs-hyundai',
        },
      ],
      [
        'event',
        'tool_briefing_click',
        {
          tool_id: 'us-stock-tax',
          target_type: 'faq_briefing',
          target_href: '/briefings/us-stock-tax-year-end-2026-sell-deadline-t1',
        },
      ],
      [
        'event',
        'tool_briefing_click',
        {
          tool_id: 'dividend-tax',
          target_type: 'investor_life',
          target_href: '/investor-life',
        },
      ],
      [
        'event',
        'tool_briefing_click',
        {
          tool_id: 'tax-saving-accounts',
          target_type: 'research',
          target_href: '/research',
        },
      ],
    ]);
  });

  it('respects non-production, webdriver, and owner ignore guards', () => {
    for (const blocked of [
      { hostname: 'localhost' },
      { hostname: 'preview.portfolio-round.pages.dev' },
      { webdriver: true },
      { ignored: true },
      { withGtag: false },
    ]) {
      const mock = installWindowMock(blocked);
      expect(trackBriefingReadDepth({ slug: 'a', depthPct: 50 })).toBe(false);
      expect(
        trackBriefingBridgeClick({ slug: 'a', targetType: 'tool', targetHref: '/tools/us-stock-tax' }),
      ).toBe(false);
      expect(
        trackToolBriefingClick({
          toolId: 'us-stock-tax',
          targetType: 'faq_briefing',
          targetHref: '/briefings/a',
        }),
      ).toBe(false);
      expect(mock.calls).toEqual([]);
    }
  });
});

describe('Threads landing_source GA4 enrichment & mobile tool compression', () => {
  it('resolves Threads landing source from utm_source/ref/src and Threads referer while ignoring organic visits', () => {
    expect(resolveAnalyticsLandingSource('?utm_source=threads&utm_medium=social')).toBe('threads');
    expect(resolveAnalyticsLandingSource('utm_source=threads.net')).toBe('threads');
    expect(resolveAnalyticsLandingSource('?ref=threads_comment')).toBe('threads');
    expect(resolveAnalyticsLandingSource('', 'https://www.threads.net/@round/post/123')).toBe('threads');
    expect(resolveAnalyticsLandingSource('', 'https://threads.com/t/abc')).toBe('threads');
    expect(resolveAnalyticsLandingSource('?utm_source=google&utm_medium=organic', 'https://www.google.com/')).toBeNull();
    expect(resolveAnalyticsLandingSource('', '')).toBeNull();
  });

  it('enriches tool engagement events with landing_source=threads and synthesizes a single tool_first_interact when tool_option_select fires first', () => {
    // 1. Threads UTM visit: tool_first_interact then tool_option_select (no duplicate first_interact)
    const threads = runGa4Bootstrap({
      href: 'https://roundfolio.net/tools/us-stock-tax?utm_source=threads&utm_medium=social&gain=1000',
    });
    const callerPayload = { tool_id: 'us-stock-tax', trigger: 'preset' };
    threads.gtag('event', 'tool_first_interact', callerPayload);
    threads.gtag('event', 'tool_option_select', {
      tool_id: 'us-stock-tax',
      option_group: 'quick_scenario',
      option_value: 'gain_1000_tlh',
    });
    threads.gtag('event', 'briefing_read_depth', { slug: 'a', depth_pct: 50 });

    // Caller object stays unmutated and every dataLayer entry is a genuine Arguments object for gtag/js
    expect(callerPayload).toEqual({ tool_id: 'us-stock-tax', trigger: 'preset' });
    for (const entry of threads.dataLayer) {
      expect(Object.prototype.toString.call(entry)).toBe('[object Arguments]');
    }
    const events = threads.dataLayer.slice(2).map((a) => Array.from(a));
    expect(events).toEqual([
      ['event', 'tool_first_interact', { landing_source: 'threads', tool_id: 'us-stock-tax', trigger: 'preset' }],
      [
        'event',
        'tool_option_select',
        {
          landing_source: 'threads',
          tool_id: 'us-stock-tax',
          option_group: 'quick_scenario',
          option_value: 'gain_1000_tlh',
        },
      ],
      ['event', 'briefing_read_depth', { slug: 'a', depth_pct: 50 }],
    ]);

    // 2. Threads Referer visit where a subcomponent emits tool_option_select BEFORE tool_first_interact
    const refererThreads = runGa4Bootstrap({
      href: 'https://roundfolio.net/tools/tax-saving-accounts',
      referrer: 'https://www.threads.net/@demo/post/xyz',
    });
    refererThreads.gtag('event', 'tool_option_select', {
      tool_id: 'tax-saving-accounts',
      option_group: 'withdrawal_mode',
      option_value: 'pension_55',
    });
    refererThreads.gtag('event', 'tool_option_select', {
      tool_id: 'tax-saving-accounts',
      option_group: 'strategy',
      option_value: 'combo_optimal',
    });
    const refEvents = refererThreads.dataLayer.slice(2).map((a) => Array.from(a));
    expect(refEvents).toEqual([
      [
        'event',
        'tool_first_interact',
        { tool_id: 'tax-saving-accounts', trigger: 'withdrawal_mode', landing_source: 'threads' },
      ],
      [
        'event',
        'tool_option_select',
        {
          landing_source: 'threads',
          tool_id: 'tax-saving-accounts',
          option_group: 'withdrawal_mode',
          option_value: 'pension_55',
        },
      ],
      [
        'event',
        'tool_option_select',
        {
          landing_source: 'threads',
          tool_id: 'tax-saving-accounts',
          option_group: 'strategy',
          option_value: 'combo_optimal',
        },
      ],
    ]);

    // 3. Organic visit: no landing_source attached, one-time tool_first_interact still synthesized cleanly
    const organic = runGa4Bootstrap({
      href: 'https://roundfolio.net/tools/us-stock-tax?mode=reverse',
    });
    organic.gtag('event', 'tool_option_select', {
      tool_id: 'us-stock-tax',
      option_group: 'reverse_limit',
      option_value: 'dependent_100m',
    });
    expect(organic.dataLayer.slice(2).map((a) => Array.from(a))).toEqual([
      ['event', 'tool_first_interact', { tool_id: 'us-stock-tax', trigger: 'reverse_limit' }],
      [
        'event',
        'tool_option_select',
        { tool_id: 'us-stock-tax', option_group: 'reverse_limit', option_value: 'dependent_100m' },
      ],
    ]);
  });

  it('compresses mobile (< sm) above-the-fold vertical spacing across all 6 /tools/*.astro pages while preserving desktop proportions', () => {
    const toolPages = [
      'us-stock-tax',
      'tax-saving-accounts',
      'dividend-tax',
      'us-etf-real-cost',
      'productive-isa',
      'dependent-1m-check',
    ] as const;

    for (const toolId of toolPages) {
      const src = fs.readFileSync(path.join(WEB_ROOT, `src/pages/tools/${toolId}.astro`), 'utf-8');
      expect(src, `${toolId} wrapper mobile compression`).toMatch(
        new RegExp(`data-tool-page-id="${toolId}"\\s+class="mx-auto -mt-4 w-full max-w-\\[(?:1160|1080)px\\] space-y-6 sm:mt-0 sm:space-y-10"`),
      );
      expect(src, `${toolId} compact mobile jump nav`).toContain('py-1.5 text-xs sm:gap-x-4');
      expect(src, `${toolId} mobile jump link tap targets`).toContain('min-h-[32px] items-center');
      expect(src, `${toolId} compact mobile FAQ & lower spacing`).toContain(
        'mt-7 border-t border-[var(--border-hairline)] pt-6 sm:mt-10 sm:pt-9',
      );
      expect(src, `${toolId} responsive FAQ heading`).toContain('text-[18px] font-bold tracking-[-0.024em] text-[var(--ink-primary)] sm:text-[20px]');
      expect(src, `${toolId} no prohibited UI classes`).not.toMatch(/backdrop-blur|rounded-2xl|border-l-\[3px\]|border-l-4/);
    }
  });
});

interface MockElement {
  nodeType: number;
  tagName: string;
  attrs: Record<string, string>;
  textContent: string;
  parentElement: MockElement | null;
  parentNode: MockElement | null;
  value: string;
  style: { cssText: string };
  children: MockElement[];
  getAttribute: (name: string) => string | null;
  setAttribute: (name: string, val: string) => void;
  removeAttribute: (name: string) => void;
  hasAttribute: (name: string) => boolean;
  closest: (selector: string) => MockElement | null;
  querySelector: (selector: string) => MockElement | null;
  appendChild: (child: MockElement) => MockElement;
  removeChild: (child: MockElement) => MockElement;
  focus: () => void;
  select: () => void;
}

function matchesSimpleSelector(el: MockElement, selector: string): boolean {
  for (const rawPart of selector.split(',')) {
    const part = rawPart.trim();
    if (!part) continue;
    const tagMatch = /^[a-z]+/i.exec(part);
    if (tagMatch && el.tagName.toLowerCase() !== tagMatch[0].toLowerCase()) continue;
    let ok = true;
    for (const attrMatch of part.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)) {
      const attrName = attrMatch[1]!;
      const expected = attrMatch[2];
      if (!Object.prototype.hasOwnProperty.call(el.attrs, attrName)) {
        ok = false;
        break;
      }
      if (expected !== undefined && el.attrs[attrName] !== expected) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

function createMockElement(
  tagName: string,
  attrs: Record<string, string> = {},
  textContent = '',
): MockElement {
  const el: MockElement = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    attrs: { ...attrs },
    textContent,
    parentElement: null,
    parentNode: null,
    value: '',
    style: { cssText: '' },
    children: [],
    getAttribute(name: string) {
      return Object.prototype.hasOwnProperty.call(el.attrs, name) ? el.attrs[name]! : null;
    },
    setAttribute(name: string, val: string) {
      el.attrs[name] = String(val);
    },
    removeAttribute(name: string) {
      delete el.attrs[name];
    },
    hasAttribute(name: string) {
      return Object.prototype.hasOwnProperty.call(el.attrs, name);
    },
    closest(selector: string) {
      let cur: MockElement | null = el;
      while (cur) {
        if (matchesSimpleSelector(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector(selector: string) {
      for (const child of el.children) {
        if (matchesSimpleSelector(child, selector)) return child;
        const found = child.querySelector(selector);
        if (found) return found;
      }
      return null;
    },
    appendChild(child: MockElement) {
      child.parentElement = el;
      child.parentNode = el;
      el.children.push(child);
      return child;
    },
    removeChild(child: MockElement) {
      const idx = el.children.indexOf(child);
      if (idx >= 0) el.children.splice(idx, 1);
      child.parentElement = null;
      child.parentNode = null;
      return child;
    },
    focus() {},
    select() {},
  };
  return el;
}

function mountBaseLayoutDelegationScript(options: {
  hostname?: string;
  href?: string;
  ignored?: boolean;
  webdriver?: boolean;
  q1BoundToolId?: string;
  clipboardMode?: 'resolve' | 'reject' | 'missing';
  execCopyResult?: boolean;
} = {}) {
  const src = fs.readFileSync(
    path.join(WEB_ROOT, 'src/components/BaseLayoutClientScripts.astro'),
    'utf-8',
  );
  const scripts = Array.from(src.matchAll(/<script is:inline>([\s\S]*?)<\/script>/g)).map(
    (m) => m[1]!,
  );
  const inlineScript = scripts[1]!;

  const gtagCalls: Array<unknown[]> = [];
  const copiedTexts: string[] = [];
  const execCopyTexts: string[] = [];
  const scheduledTimers: Array<{ id: number; fn: () => void; ms: number; cleared: boolean }> = [];
  let nextTimerId = 1;
  const clickListeners: Array<(ev: { target: unknown; defaultPrevented?: boolean }) => void> = [];
  const body = createMockElement('body');
  const q1BoundEl = options.q1BoundToolId
    ? createMockElement('div', {
        'data-q1-tool-root': options.q1BoundToolId,
        'data-q1-bound': '1',
      })
    : null;

  const storage = new Map<string, string>();
  if (options.ignored) storage.set(CLIENT_GA4_IGNORE_STORAGE_KEY, '1');
  const localStorageMock = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storage.set(k, v);
    },
  };

  const clipboardMode = options.clipboardMode ?? 'resolve';
  const navigatorMock: Record<string, unknown> = {
    webdriver: options.webdriver ?? false,
  };
  if (clipboardMode !== 'missing') {
    navigatorMock.clipboard = {
      writeText: (text: string) => {
        if (clipboardMode === 'reject') {
          return Promise.reject(new Error('clipboard blocked'));
        }
        copiedTexts.push(text);
        return Promise.resolve();
      },
    };
  }

  const windowMock: Record<string, unknown> = {
    location: {
      hostname: options.hostname ?? 'roundfolio.net',
      href: options.href ?? 'https://roundfolio.net/tools/scenarios/us-stock-tax-gain-5m',
      pathname: '/tools/scenarios/us-stock-tax-gain-5m',
      origin: 'https://roundfolio.net',
    },
    navigator: navigatorMock,
    localStorage: localStorageMock,
    history: { length: 1, back: () => {} },
    gtag: (...args: unknown[]) => {
      gtagCalls.push(args);
    },
    addEventListener: () => {},
    dispatchEvent: () => {},
    setTimeout: (fn: () => void, ms: number) => {
      const entry = { id: nextTimerId++, fn, ms, cleared: false };
      scheduledTimers.push(entry);
      return entry.id;
    },
    clearTimeout: (id: number) => {
      const found = scheduledTimers.find((t) => t.id === id);
      if (found) found.cleared = true;
    },
  };

  let lastCreatedTextarea: MockElement | null = null;
  const documentMock: Record<string, unknown> = {
    body,
    activeElement: null,
    referrer: '',
    getElementById: () => null,
    querySelectorAll: () => [],
    querySelector: (selector: string) => {
      if (selector === '[data-q1-tool-root][data-q1-bound="1"]') return q1BoundEl;
      return null;
    },
    createElement: (tag: string) => {
      const created = createMockElement(tag);
      if (tag.toLowerCase() === 'textarea') lastCreatedTextarea = created;
      return created;
    },
    execCommand: (cmd: string) => {
      if (cmd !== 'copy') return false;
      if (lastCreatedTextarea) execCopyTexts.push(lastCreatedTextarea.value);
      return options.execCopyResult ?? true;
    },
    addEventListener: (
      type: string,
      listener: (ev: { target: unknown; defaultPrevented?: boolean }) => void,
    ) => {
      if (type === 'click') clickListeners.push(listener);
    },
  };

  const run = new Function('window', 'document', 'localStorage', 'navigator', 'Node', inlineScript);
  run(windowMock, documentMock, localStorageMock, navigatorMock, function MockNode() {});

  return {
    gtagCalls,
    copiedTexts,
    execCopyTexts,
    scheduledTimers,
    click: (target: unknown) => {
      for (const listener of clickListeners) {
        listener({ target, defaultPrevented: false });
      }
    },
    flushTimers: () => {
      for (const t of [...scheduledTimers]) {
        if (!t.cleared) {
          t.cleared = true;
          t.fn();
        }
      }
    },
  };
}

describe('BaseLayoutClientScripts funnel delegation & 0-KB scenario share', () => {
  it('delegates tool_next_click (with Q1 non-double-fire guard) and tool_briefing_click cleanly', () => {
    const prod = mountBaseLayoutDelegationScript();

    // 1. Standard tool_next_click outside [data-q1-progressive-root]
    const nextAnchor = createMockElement('a', {
      'data-tool-next-from': 'tool-scenario',
      'data-tool-next-to': 'us-stock-tax',
    });
    const innerSpan = createMockElement('span', {}, '계산기 열기');
    nextAnchor.appendChild(innerSpan);
    prod.click(innerSpan);

    // 2. Scenario card click includes scenario_slug alongside from_tool/to_tool
    const scenarioAnchor = createMockElement('a', {
      'data-tool-next-from': 'us-stock-tax',
      'data-tool-next-to': 'scenario:us-stock-tax-gain-5m',
      'data-tool-scenario-slug': 'us-stock-tax-gain-5m',
    });
    prod.click(scenarioAnchor);

    // 3. Link inside [data-q1-progressive-root] must NOT double-fire
    const q1Wrapper = createMockElement('div', { 'data-q1-progressive-root': '1' });
    const q1NextAnchor = createMockElement('a', {
      'data-tool-next-from': 'dividend-tax',
      'data-tool-next-to': 'tax-saving-accounts',
    });
    q1Wrapper.appendChild(q1NextAnchor);
    prod.click(q1NextAnchor);

    // 4. tool_briefing_click delegation
    const briefingAnchor = createMockElement('a', {
      'data-tool-briefing-from': 'tool-scenario',
      'data-tool-briefing-slug': 'us-stock-tax-year-end-2026-sell-deadline-t1',
    });
    prod.click(briefingAnchor);

    expect(prod.gtagCalls).toEqual([
      ['event', 'tool_next_click', { from_tool: 'tool-scenario', to_tool: 'us-stock-tax' }],
      [
        'event',
        'tool_next_click',
        {
          from_tool: 'us-stock-tax',
          to_tool: 'scenario:us-stock-tax-gain-5m',
          scenario_slug: 'us-stock-tax-gain-5m',
        },
      ],
      [
        'event',
        'tool_briefing_click',
        {
          from_tool: 'tool-scenario',
          briefing_slug: 'us-stock-tax-year-end-2026-sell-deadline-t1',
        },
      ],
    ]);

    // 5. On bound Q1 page, tool-to-tool link & data-tool-briefing-target do not double-fire, while scenario link still fires
    const q1Page = mountBaseLayoutDelegationScript({ q1BoundToolId: 'dividend-tax' });
    q1Page.click(
      createMockElement('a', {
        'data-tool-next-from': 'dividend-tax',
        'data-tool-next-to': 'us-etf-real-cost',
      }),
    );
    q1Page.click(
      createMockElement('a', {
        'data-tool-briefing-target': 'research',
        'data-tool-briefing-from': 'dividend-tax',
        'data-tool-briefing-slug': 'research',
      }),
    );
    q1Page.click(
      createMockElement('a', {
        'data-tool-next-from': 'dividend-tax',
        'data-tool-next-to': 'scenario:dividend-tax-10m-nhis-dependent-cliff',
        'data-tool-scenario-slug': 'dividend-tax-10m-nhis-dependent-cliff',
      }),
    );
    expect(q1Page.gtagCalls).toEqual([
      [
        'event',
        'tool_next_click',
        {
          from_tool: 'dividend-tax',
          to_tool: 'scenario:dividend-tax-10m-nhis-dependent-cliff',
          scenario_slug: 'dividend-tax-10m-nhis-dependent-cliff',
        },
      ],
    ]);
  });

  it('copies scenario summary + canonical URL via clipboard API or textarea fallback, swaps label for 1.8s, and fires GA4 share', async () => {
    const prod = mountBaseLayoutDelegationScript({ clipboardMode: 'resolve' });
    const row = createMockElement('div');
    const shareBtn = createMockElement(
      'button',
      {
        type: 'button',
        'data-scenario-share-slug': 'us-stock-tax-gain-5m',
        'data-scenario-share-text': '해외주식 수익 500만 원 분할 매도\n세금 0원',
        'data-scenario-share-url': 'https://roundfolio.net/tools/scenarios/us-stock-tax-gain-5m',
      },
      '요약 복사',
    );
    const statusEl = createMockElement('span', { 'data-scenario-share-status': '' });
    row.appendChild(shareBtn);
    row.appendChild(statusEl);

    prod.click(shareBtn);
    await Promise.resolve();

    expect(prod.copiedTexts).toEqual([
      '해외주식 수익 500만 원 분할 매도\n세금 0원\nhttps://roundfolio.net/tools/scenarios/us-stock-tax-gain-5m',
    ]);
    expect(shareBtn.textContent).toBe('복사됨');
    expect(shareBtn.getAttribute('data-copied')).toBe('true');
    expect(statusEl.textContent).toContain('복사되었습니다');
    expect(prod.scheduledTimers[0]?.ms).toBe(1800);
    expect(prod.gtagCalls).toEqual([
      [
        'event',
        'share',
        {
          method: 'copy',
          content_type: 'tool_scenario',
          item_id: 'us-stock-tax-gain-5m',
        },
      ],
    ]);

    prod.flushTimers();
    expect(shareBtn.textContent).toBe('요약 복사');
    expect(shareBtn.getAttribute('data-copied')).toBeNull();
    expect(statusEl.textContent).toBe('');

    // Textarea execCommand fallback when clipboard API is absent
    const fallbackEnv = mountBaseLayoutDelegationScript({ clipboardMode: 'missing' });
    const fbBtn = createMockElement(
      'button',
      {
        type: 'button',
        'data-scenario-share-slug': 'us-stock-tax-gain-10m',
        'data-scenario-share-text': '수익 1,000만 원 손익통산 요약',
        'data-scenario-share-url': 'https://roundfolio.net/tools/scenarios/us-stock-tax-gain-10m',
      },
      '요약 복사',
    );
    fallbackEnv.click(fbBtn);
    expect(fallbackEnv.execCopyTexts).toEqual([
      '수익 1,000만 원 손익통산 요약\nhttps://roundfolio.net/tools/scenarios/us-stock-tax-gain-10m',
    ]);
    expect(fbBtn.textContent).toBe('복사됨');
    expect(fallbackEnv.gtagCalls).toEqual([
      [
        'event',
        'share',
        {
          method: 'copy',
          content_type: 'tool_scenario',
          item_id: 'us-stock-tax-gain-10m',
        },
      ],
    ]);
  });

  it('blocks window.gtag under round-ga-ignore, localhost, 127.0.0.1, *.pages.dev, and webdriver while keeping clipboard copy functional', async () => {
    for (const blocked of [
      { ignored: true },
      { hostname: 'localhost' },
      { hostname: '127.0.0.1' },
      { hostname: 'preview.portfolio-round.pages.dev' },
      { webdriver: true },
    ]) {
      const env = mountBaseLayoutDelegationScript(blocked);
      env.click(
        createMockElement('a', {
          'data-tool-next-from': 'us-stock-tax',
          'data-tool-next-to': 'dependent-1m-check',
        }),
      );
      env.click(
        createMockElement('a', {
          'data-tool-briefing-from': 'tool-scenario',
          'data-tool-briefing-slug': 'sample-guide',
        }),
      );
      const shareBtn = createMockElement(
        'button',
        {
          type: 'button',
          'data-scenario-share-slug': 'us-stock-tax-gain-5m',
          'data-scenario-share-text': '요약',
          'data-scenario-share-url': 'https://roundfolio.net/tools/scenarios/us-stock-tax-gain-5m',
        },
        '요약 복사',
      );
      env.click(shareBtn);
      await Promise.resolve();

      expect(env.gtagCalls).toEqual([]);
      expect(env.copiedTexts).toHaveLength(1);
      expect(shareBtn.textContent).toBe('복사됨');
    }
  });

  it('stamps funnel telemetry and 0-KB scenario share attributes cleanly across Astro templates', () => {
    const scriptsSrc = fs.readFileSync(
      path.join(WEB_ROOT, 'src/components/BaseLayoutClientScripts.astro'),
      'utf-8',
    );
    const companionSrc = fs.readFileSync(
      path.join(WEB_ROOT, 'src/components/tools/ToolCompanionDiscovery.astro'),
      'utf-8',
    );
    const completionSrc = fs.readFileSync(
      path.join(WEB_ROOT, 'src/components/tools/ToolCompletionStrip.astro'),
      'utf-8',
    );
    const scenarioSrc = fs.readFileSync(
      path.join(WEB_ROOT, 'src/pages/tools/scenarios/[slug].astro'),
      'utf-8',
    );

    // BaseLayoutClientScripts inline delegation markers
    expect(scriptsSrc).toContain('a[data-tool-next-from][data-tool-next-to]');
    expect(scriptsSrc).toContain('[data-q1-progressive-root]');
    expect(scriptsSrc).toContain('a[data-tool-briefing-from][data-tool-briefing-slug]');
    expect(scriptsSrc).toContain('button[data-scenario-share-text]');
    expect(scriptsSrc).toContain("getItem('round-ga-ignore')");
    expect(scriptsSrc).toContain("content_type: 'tool_scenario'");

    // ToolCompanionDiscovery & ToolCompletionStrip attributes
    expect(companionSrc).toContain('data-tool-next-from={discovery.toolId}');
    expect(companionSrc).toContain('data-tool-next-to={tool.id}');
    expect(companionSrc).toContain('data-tool-scenario-slug={scenario.slug}');
    expect(completionSrc).toContain('data-tool-next-from={currentToolId}');
    expect(completionSrc).toContain('data-tool-briefing-from={currentToolId}');
    expect(completionSrc).toContain('data-tool-briefing-slug="investor_life"');
    expect(completionSrc).toContain('data-tool-briefing-slug="research"');

    // scenarios/[slug].astro 0-KB share button & CTA/briefing telemetry
    expect(scenarioSrc).toContain('data-testid="scenario-share-copy"');
    expect(scenarioSrc).toContain('type="button"');
    expect(scenarioSrc).toContain('data-scenario-share-slug={scenario.slug}');
    expect(scenarioSrc).toContain('data-scenario-share-text={scenarioShareText}');
    expect(scenarioSrc).toContain('data-scenario-share-url={canonicalUrl}');
    expect(scenarioSrc).toContain('data-tool-next-from="tool-scenario"');
    expect(scenarioSrc).toContain('data-tool-next-to={parentToolId}');
    expect(scenarioSrc).toContain('data-tool-briefing-from="tool-scenario"');
    expect(scenarioSrc).toContain('data-tool-briefing-slug={scenario.relatedBriefingSlug}');
    expect(scenarioSrc).not.toMatch(/<script\b/i);
    expect(scenarioSrc).not.toMatch(/\bclient:/);
    expect(scenarioSrc).not.toMatch(/backdrop-blur|rounded-2xl|border-l-\[3px\]|border-l-4|\bfont-mono(?!-num)\b/);
  });
});

