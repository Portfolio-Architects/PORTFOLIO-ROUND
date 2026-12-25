import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CLIENT_GA4_IGNORE_STORAGE_KEY,
  trackBriefingBridgeClick,
  trackBriefingReadDepth,
  trackToolBriefingClick,
} from '../src/lib/analytics-events.js';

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
