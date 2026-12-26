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
