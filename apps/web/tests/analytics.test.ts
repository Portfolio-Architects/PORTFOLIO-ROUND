import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildLetterSpacingSteps,
  countOrphanContentChars,
} from '../src/lib/orphan-tighten.js';
import { GA4_IGNORE_STORAGE_KEY, isValidGa4MeasurementId } from '@second-order/shared';
import {
  buildGa4InlineBootstrapScript,
  isNonProductionAnalyticsHost,
  normalizeGaIgnoreValue,
  resolveAnalyticsLandingSource,
} from '../src/lib/analytics.js';
import {
  CLIENT_GA4_IGNORE_STORAGE_KEY,
  collectCrossedLifeMilestones,
  toBirthDecade,
  toTopPercentileBand,
  trackBriefingShare,
  trackGa4Event,
  trackHomeSectorShare,
  trackLifeAbandon,
  trackLifeBirthRoll,
  trackLifeComplete,
  trackLifeEndingReaction,
  trackLifeMilestonesForTurn,
  trackLifePlayStart,
  trackLifeShare,
  trackLifeStatsSubmit,
  trackShareEngage,
  trackShareLanding,
  trackToolFirstInteract,
  trackToolNextClick,
  trackToolOptionSelect,
  trackToolRankingSubmit,
  trackToolReverseShare,
  trackToolShare,
  type LifeMilestoneKey,
} from '../src/lib/analytics-events.js';

interface SandboxOptions {
  href: string;
  referrer?: string;
  initialStorage?: Record<string, string>;
  webdriver?: boolean;
  throwOnStorage?: boolean;
}

function runBootstrapInSandbox(script: string, options: SandboxOptions) {
  const url = new URL(options.href);
  const store = new Map<string, string>(Object.entries(options.initialStorage ?? {}));
  const appendedScripts: Array<{ async: boolean; src: string }> = [];
  const replacedUrls: string[] = [];

  const localStorageMock = {
    getItem(key: string) {
      if (options.throwOnStorage) throw new Error('Storage blocked');
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (options.throwOnStorage) throw new Error('Storage blocked');
      store.set(key, String(value));
    },
    removeItem(key: string) {
      if (options.throwOnStorage) throw new Error('Storage blocked');
      store.delete(key);
    },
  };

  const windowMock: Record<string, unknown> = {
    location: {
      href: url.href,
      hostname: url.hostname,
    },
    navigator: {
      webdriver: options.webdriver ?? false,
    },
    localStorage: localStorageMock,
    history: {
      replaceState(_state: unknown, _title: string, nextUrl: string) {
        replacedUrls.push(nextUrl);
      },
    },
  };

  const documentMock = {
    referrer: options.referrer ?? '',
    createElement(tag: string) {
      return { tag, async: false, src: '' };
    },
    head: {
      appendChild(node: { async: boolean; src: string }) {
        appendedScripts.push({ async: node.async, src: node.src });
        return node;
      },
    },
  };

  const fn = new Function('window', 'document', 'URL', script);
  fn(windowMock, documentMock, URL);

  return {
    windowMock,
    store,
    appendedScripts,
    replacedUrls,
  };
}

describe('GA4 measurement ID validation & self-visit exclusion bootstrap', () => {
  it('validates GA4 measurement IDs strictly and omits script when empty or invalid', () => {
    expect(isValidGa4MeasurementId('G-NBZVEWQKMW')).toBe(true);
    expect(isValidGa4MeasurementId(' G-1234567890 ')).toBe(true);
    expect(isValidGa4MeasurementId('')).toBe(false);
    expect(isValidGa4MeasurementId('GTM-5C3RMZH6')).toBe(false);
    expect(isValidGa4MeasurementId('G-abc12345')).toBe(false);
    expect(isValidGa4MeasurementId('G-NBZVEWQKMW";alert(1)//')).toBe(false);

    expect(buildGa4InlineBootstrapScript('')).toBeNull();
    expect(buildGa4InlineBootstrapScript('GTM-5C3RMZH6')).toBeNull();
    expect(buildGa4InlineBootstrapScript('G-NBZVEWQKMW')).toContain('G-NBZVEWQKMW');
  });

  it('classifies localhost, full 127.0.0.0/8 loopback, trailing-dot, and Cloudflare Pages preview hosts as non-production', () => {
    expect(isNonProductionAnalyticsHost('localhost')).toBe(true);
    expect(isNonProductionAnalyticsHost('localhost.')).toBe(true);
    expect(isNonProductionAnalyticsHost('sub.localhost.')).toBe(true);
    expect(isNonProductionAnalyticsHost('127.0.0.1')).toBe(true);
    expect(isNonProductionAnalyticsHost('127.0.0.2')).toBe(true);
    expect(isNonProductionAnalyticsHost('127.255.255.254')).toBe(true);
    expect(isNonProductionAnalyticsHost('0.0.0.0')).toBe(true);
    expect(isNonProductionAnalyticsHost('[::]')).toBe(true);
    expect(isNonProductionAnalyticsHost('[::1]')).toBe(true);
    expect(isNonProductionAnalyticsHost('preview-123.portfolio-round.pages.dev')).toBe(true);
    expect(isNonProductionAnalyticsHost('preview-123.portfolio-round.pages.dev.')).toBe(true);
    expect(isNonProductionAnalyticsHost(123 as unknown as string)).toBe(true);
    expect(isNonProductionAnalyticsHost('roundfolio.net')).toBe(false);
    expect(buildGa4InlineBootstrapScript(123 as unknown as string)).toBeNull();
  });

  it('loads gtag.js and queues js + config calls for normal visitors on roundfolio.net', () => {
    const script = buildGa4InlineBootstrapScript('G-NBZVEWQKMW')!;
    const res = runBootstrapInSandbox(script, { href: 'https://roundfolio.net/briefings/sample' });

    expect(res.windowMock['ga-disable-G-NBZVEWQKMW']).toBeUndefined();
    expect(res.appendedScripts).toEqual([
      {
        async: true,
        src: 'https://www.googletagmanager.com/gtag/js?id=G-NBZVEWQKMW',
      },
    ]);

    const dataLayer = res.windowMock.dataLayer as Array<IArguments>;
    expect(Array.isArray(dataLayer)).toBe(true);
    expect(dataLayer).toHaveLength(2);
    expect(dataLayer[0]![0]).toBe('js');
    expect(dataLayer[0]![1]).toBeInstanceOf(Date);
    expect(Array.from(dataLayer[1]!)).toEqual(['config', 'G-NBZVEWQKMW']);
  });

  it('skips loading GA4 on localhost, pages.dev preview domains, and automated webdriver sessions', () => {
    const script = buildGa4InlineBootstrapScript('G-NBZVEWQKMW')!;

    for (const href of [
      'http://localhost:4321/',
      'http://localhost.:4321/',
      'http://127.0.0.1:4321/tools',
      'http://127.0.0.2:4321/tools',
      'http://0.0.0.0:4321/',
      'https://abc123.portfolio-round.pages.dev/',
      'https://abc123.portfolio-round.pages.dev./',
    ]) {
      const res = runBootstrapInSandbox(script, { href });
      expect(res.appendedScripts).toEqual([]);
      expect(res.windowMock['ga-disable-G-NBZVEWQKMW']).toBe(true);
    }

    const headless = runBootstrapInSandbox(script, {
      href: 'https://roundfolio.net/tools/us-stock-tax',
      webdriver: true,
    });
    expect(headless.appendedScripts).toEqual([]);
    expect(headless.windowMock['ga-disable-G-NBZVEWQKMW']).toBe(true);
  });

  it('persists ?ga_ignore=1 opt-out in localStorage, strips the query param, and skips future visits', () => {
    const script = buildGa4InlineBootstrapScript('G-NBZVEWQKMW')!;

    const first = runBootstrapInSandbox(script, {
      href: 'https://roundfolio.net/research?q=AI&ga_ignore=1#top',
    });
    expect(first.store.get(GA4_IGNORE_STORAGE_KEY)).toBe('1');
    expect(first.replacedUrls).toEqual(['/research?q=AI#top']);
    expect(first.appendedScripts).toEqual([]);
    expect(first.windowMock['ga-disable-G-NBZVEWQKMW']).toBe(true);

    const nextVisit = runBootstrapInSandbox(script, {
      href: 'https://roundfolio.net/',
      initialStorage: { [GA4_IGNORE_STORAGE_KEY]: '1' },
    });
    expect(nextVisit.appendedScripts).toEqual([]);
    expect(nextVisit.windowMock['ga-disable-G-NBZVEWQKMW']).toBe(true);

    const reEnabled = runBootstrapInSandbox(script, {
      href: 'https://roundfolio.net/?ga_ignore=0',
      initialStorage: { [GA4_IGNORE_STORAGE_KEY]: '1' },
    });
    expect(reEnabled.store.has(GA4_IGNORE_STORAGE_KEY)).toBe(false);
    expect(reEnabled.replacedUrls).toEqual(['/']);
    expect(reEnabled.appendedScripts).toHaveLength(1);
    expect(reEnabled.windowMock['ga-disable-G-NBZVEWQKMW']).toBeUndefined();
  });

  it('normalizes trailing backticks, whitespace, and punctuation on ?ga_ignore= and blocks GA4 even when storage throws', () => {
    expect(normalizeGaIgnoreValue('1')).toBe('opt_out');
    expect(normalizeGaIgnoreValue('1`')).toBe('opt_out');
    expect(normalizeGaIgnoreValue('  TRUE. ')).toBe('opt_out');
    expect(normalizeGaIgnoreValue('0')).toBe('opt_in');
    expect(normalizeGaIgnoreValue('0`')).toBe('opt_in');
    expect(normalizeGaIgnoreValue(' false) ')).toBe('opt_in');
    expect(normalizeGaIgnoreValue('invalid')).toBeNull();
    expect(normalizeGaIgnoreValue(null)).toBeNull();

    const script = buildGa4InlineBootstrapScript('G-NBZVEWQKMW')!;

    for (const href of [
      'https://roundfolio.net/?ga_ignore=1%60',
      'https://roundfolio.net/?ga_ignore=1`',
      'https://roundfolio.net/tools/us-stock-tax?ga_ignore=%20TRUE.',
    ]) {
      const res = runBootstrapInSandbox(script, { href });
      expect(res.store.get(GA4_IGNORE_STORAGE_KEY)).toBe('1');
      expect(res.appendedScripts).toEqual([]);
      expect(res.windowMock['ga-disable-G-NBZVEWQKMW']).toBe(true);
    }

    // Even when localStorage is blocked/throws (headless crawlers, strict privacy mode),
    // ?ga_ignore=1 (including trailing backtick) must still suppress GA4 for the current pageview.
    const blockedStorage = runBootstrapInSandbox(script, {
      href: 'https://roundfolio.net/?ga_ignore=1%60',
      throwOnStorage: true,
    });
    expect(blockedStorage.appendedScripts).toEqual([]);
    expect(blockedStorage.windowMock['ga-disable-G-NBZVEWQKMW']).toBe(true);
    expect(blockedStorage.replacedUrls).toEqual(['/']);

    // Trailing backtick on ?ga_ignore=0 still cleanly re-enables GA4.
    const reEnabled = runBootstrapInSandbox(script, {
      href: 'https://roundfolio.net/?ga_ignore=0%60',
      initialStorage: { [GA4_IGNORE_STORAGE_KEY]: '1' },
    });
    expect(reEnabled.store.has(GA4_IGNORE_STORAGE_KEY)).toBe(false);
    expect(reEnabled.appendedScripts).toHaveLength(1);
    expect(reEnabled.windowMock['ga-disable-G-NBZVEWQKMW']).toBeUndefined();
  });

  it('loads safely without throwing when localStorage is unavailable', () => {
    const script = buildGa4InlineBootstrapScript('G-NBZVEWQKMW')!;
    const res = runBootstrapInSandbox(script, {
      href: 'https://roundfolio.net/',
      throwOnStorage: true,
    });
    expect(res.appendedScripts).toHaveLength(1);
  });

  it('detects Threads Meta identifiers (ig_text_post*, barcelona, threads*) in resolveAnalyticsLandingSource without matching generic Instagram or Facebook', () => {
    for (const search of [
      '?utm_source=ig_text_post_permalink',
      '?utm_source=IG_TEXT_POST_PERMALINK',
      '?ref=ig_text_post_feed',
      '?src=ig_text_post',
      '?utm_source=barcelona',
      '?ref=Barcelona',
      '?src=threads',
      '?utm_source=threads.net',
      '?utm_source=l.threads.com',
      '?ref=threads_comment',
    ]) {
      expect(resolveAnalyticsLandingSource(search), `search=${search}`).toBe('threads');
    }

    for (const search of [
      '?utm_source=instagram',
      '?utm_source=instagram.com',
      '?utm_source=l.instagram.com',
      '?utm_source=facebook',
      '?utm_source=m.facebook.com',
      '?ref=ig_story',
      '?src=ig_text_post.evil.example',
      '?utm_source=barcelona_fc',
      '?utm_source=threads.network',
    ]) {
      expect(resolveAnalyticsLandingSource(search), `nonThreads=${search}`).toBeNull();
    }

    expect(resolveAnalyticsLandingSource('', 'https://l.instagram.com/')).toBeNull();
    expect(resolveAnalyticsLandingSource('', 'https://m.facebook.com/')).toBeNull();
    expect(resolveAnalyticsLandingSource('', 'https://www.threads.com/@round/post/1')).toBe('threads');
  });

  it('stamps landing_source=threads on all tool funnel and share events for utm_source=ig_text_post_permalink', () => {
    const script = buildGa4InlineBootstrapScript('G-NBZVEWQKMW')!;
    const res = runBootstrapInSandbox(script, {
      href: 'https://roundfolio.net/tools/us-stock-tax?utm_source=ig_text_post_permalink&utm_medium=comment',
      referrer: 'https://l.instagram.com/',
    });
    const gtag = res.windowMock.gtag as (...args: unknown[]) => void;
    const dataLayer = res.windowMock.dataLayer as Array<IArguments>;

    const firstPayload = { tool_id: 'us-stock-tax', trigger: 'slider' };
    gtag('event', 'tool_first_interact', firstPayload);
    gtag('event', 'tool_option_select', {
      tool_id: 'us-stock-tax',
      option_group: 'strategy_switch',
      option_value: 'tlh',
    });
    gtag('event', 'tool_briefing_click', {
      from_tool: 'us-stock-tax',
      briefing_slug: 'us-stock-tax-year-end-deadline',
    });
    gtag('event', 'tool_next_click', {
      from_tool_id: 'us-stock-tax',
      to_tool_id: 'tax-saving-accounts',
    });
    gtag('event', 'tool_ranking_submit', {
      tool_id: 'us-stock-tax',
      grade: 'A',
      strategy_code: 'tlh_split',
      profile_band: 'gain_10m_50m',
      status: 'recorded',
    });
    gtag('event', 'share', {
      method: 'copy_text',
      content_type: 'tool_result',
      item_id: 'us-stock-tax',
    });
    gtag('event', 'tool_briefing_click', {
      from_tool: 'us-stock-tax',
      briefing_slug: 'explicit-source',
      landing_source: 'custom_source',
    });
    gtag('event', 'briefing_read_depth', {
      slug: 'us-stock-tax-year-end-deadline',
      depth_pct: 50,
    });

    // Caller object stays unmutated and every dataLayer entry remains a genuine Arguments object.
    expect(firstPayload).toEqual({ tool_id: 'us-stock-tax', trigger: 'slider' });
    for (const entry of dataLayer) {
      expect(Object.prototype.toString.call(entry)).toBe('[object Arguments]');
    }

    const events = dataLayer.slice(2).map((entry) => Array.from(entry));
    expect(events).toEqual([
      ['event', 'tool_first_interact', { landing_source: 'threads', tool_id: 'us-stock-tax', trigger: 'slider' }],
      [
        'event',
        'tool_option_select',
        {
          landing_source: 'threads',
          tool_id: 'us-stock-tax',
          option_group: 'strategy_switch',
          option_value: 'tlh',
        },
      ],
      [
        'event',
        'tool_briefing_click',
        {
          landing_source: 'threads',
          from_tool: 'us-stock-tax',
          briefing_slug: 'us-stock-tax-year-end-deadline',
        },
      ],
      [
        'event',
        'tool_next_click',
        {
          landing_source: 'threads',
          from_tool_id: 'us-stock-tax',
          to_tool_id: 'tax-saving-accounts',
        },
      ],
      [
        'event',
        'tool_ranking_submit',
        {
          landing_source: 'threads',
          tool_id: 'us-stock-tax',
          grade: 'A',
          strategy_code: 'tlh_split',
          profile_band: 'gain_10m_50m',
          status: 'recorded',
        },
      ],
      [
        'event',
        'share',
        {
          landing_source: 'threads',
          method: 'copy_text',
          content_type: 'tool_result',
          item_id: 'us-stock-tax',
        },
      ],
      [
        'event',
        'tool_briefing_click',
        {
          from_tool: 'us-stock-tax',
          briefing_slug: 'explicit-source',
          landing_source: 'custom_source',
        },
      ],
      [
        'event',
        'briefing_read_depth',
        {
          slug: 'us-stock-tax-year-end-deadline',
          depth_pct: 50,
        },
      ],
    ]);
  });

  it('stamps landing_source=threads for utm_source=barcelona and ref/src ig_text_post* variants', () => {
    const script = buildGa4InlineBootstrapScript('G-NBZVEWQKMW')!;

    for (const href of [
      'https://roundfolio.net/tools/us-stock-tax?utm_source=barcelona',
      'https://roundfolio.net/tools/us-stock-tax?ref=ig_text_post_feed',
      'https://roundfolio.net/tools/us-stock-tax?src=ig_text_post',
    ]) {
      const res = runBootstrapInSandbox(script, { href });
      const gtag = res.windowMock.gtag as (...args: unknown[]) => void;
      const dataLayer = res.windowMock.dataLayer as Array<IArguments>;

      // Synthesizes tool_first_interact with landing_source=threads when tool_option_select fires first.
      gtag('event', 'tool_option_select', {
        tool_id: 'us-stock-tax',
        option_group: 'quick_scenario',
        option_value: 'gain_1000',
      });
      gtag('event', 'tool_briefing_click', {
        from_tool: 'us-stock-tax',
        briefing_slug: 'tax-guide',
      });
      gtag('event', 'tool_ranking_submit', {
        tool_id: 'us-stock-tax',
        grade: 'S',
      });
      gtag('event', 'share', {
        method: 'copy_link',
        content_type: 'tool_result',
        item_id: 'us-stock-tax',
      });

      const events = dataLayer.slice(2).map((entry) => Array.from(entry));
      expect(events, `href=${href}`).toEqual([
        [
          'event',
          'tool_first_interact',
          { tool_id: 'us-stock-tax', trigger: 'quick_scenario', landing_source: 'threads' },
        ],
        [
          'event',
          'tool_option_select',
          {
            landing_source: 'threads',
            tool_id: 'us-stock-tax',
            option_group: 'quick_scenario',
            option_value: 'gain_1000',
          },
        ],
        [
          'event',
          'tool_briefing_click',
          {
            landing_source: 'threads',
            from_tool: 'us-stock-tax',
            briefing_slug: 'tax-guide',
          },
        ],
        [
          'event',
          'tool_ranking_submit',
          {
            landing_source: 'threads',
            tool_id: 'us-stock-tax',
            grade: 'S',
          },
        ],
        [
          'event',
          'share',
          {
            landing_source: 'threads',
            method: 'copy_link',
            content_type: 'tool_result',
            item_id: 'us-stock-tax',
          },
        ],
      ]);
    }
  });

  it('does not stamp landing_source=threads for generic instagram, facebook, or spoofed sources', () => {
    const script = buildGa4InlineBootstrapScript('G-NBZVEWQKMW')!;

    for (const scenario of [
      {
        href: 'https://roundfolio.net/tools/us-stock-tax?utm_source=instagram',
        referrer: 'https://l.instagram.com/',
      },
      {
        href: 'https://roundfolio.net/tools/us-stock-tax?utm_source=facebook',
        referrer: 'https://m.facebook.com/',
      },
      {
        href: 'https://roundfolio.net/tools/us-stock-tax?ref=instagram',
      },
      {
        href: 'https://roundfolio.net/tools/us-stock-tax?src=facebook',
      },
      {
        href: 'https://roundfolio.net/tools/us-stock-tax?utm_source=ig_text_post.evil.example',
      },
    ]) {
      const res = runBootstrapInSandbox(script, scenario);
      const gtag = res.windowMock.gtag as (...args: unknown[]) => void;
      const dataLayer = res.windowMock.dataLayer as Array<IArguments>;

      gtag('event', 'tool_first_interact', { tool_id: 'us-stock-tax', trigger: 'slider' });
      gtag('event', 'tool_briefing_click', { from_tool: 'us-stock-tax', briefing_slug: 'tax-guide' });
      gtag('event', 'tool_next_click', { from_tool_id: 'us-stock-tax', to_tool_id: 'tax-saving-accounts' });
      gtag('event', 'tool_ranking_submit', { tool_id: 'us-stock-tax', grade: 'B' });
      gtag('event', 'share', { method: 'copy_text', content_type: 'tool_result', item_id: 'us-stock-tax' });

      const events = dataLayer.slice(2).map((entry) => Array.from(entry));
      expect(events, `href=${scenario.href}`).toEqual([
        ['event', 'tool_first_interact', { tool_id: 'us-stock-tax', trigger: 'slider' }],
        ['event', 'tool_briefing_click', { from_tool: 'us-stock-tax', briefing_slug: 'tax-guide' }],
        ['event', 'tool_next_click', { from_tool_id: 'us-stock-tax', to_tool_id: 'tax-saving-accounts' }],
        ['event', 'tool_ranking_submit', { tool_id: 'us-stock-tax', grade: 'B' }],
        ['event', 'share', { method: 'copy_text', content_type: 'tool_result', item_id: 'us-stock-tax' }],
      ]);
    }
  });
});

interface ClientWindowMockOptions {
  hostname?: string;
  webdriver?: boolean;
  ignored?: boolean;
  throwOnStorage?: boolean;
  withGtag?: boolean;
}

function installClientWindowMock(options: ClientWindowMockOptions = {}) {
  const calls: Array<unknown[]> = [];
  const gtag = (...args: unknown[]) => {
    calls.push(args);
  };
  const storageMap = new Map<string, string>();
  if (options.ignored) {
    storageMap.set(CLIENT_GA4_IGNORE_STORAGE_KEY, '1');
  }

  const windowObj: Record<string, unknown> = {
    location: {
      hostname: options.hostname ?? 'roundfolio.net',
    },
    navigator: {
      webdriver: options.webdriver ?? false,
    },
    localStorage: {
      getItem(key: string) {
        if (options.throwOnStorage) throw new Error('Storage disabled');
        return storageMap.get(key) ?? null;
      },
    },
  };
  if (options.withGtag !== false) {
    windowObj.gtag = gtag;
  }

  vi.stubGlobal('window', windowObj);
  return { calls, windowObj };
}

describe('GA4 custom event tracking helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps client ignore storage key synced with @second-order/shared', () => {
    expect(CLIENT_GA4_IGNORE_STORAGE_KEY).toBe(GA4_IGNORE_STORAGE_KEY);
  });

  it('dispatches sanitized events only on production non-webdriver non-ignored sessions', () => {
    const prod = installClientWindowMock();
    expect(
      trackGa4Event('tool_option_select', {
        tool_id: 'us-stock-tax',
        enabled: true,
        empty: '   ',
        missing: undefined,
        badNum: Number.NaN,
        longText: 'a'.repeat(120),
      }),
    ).toBe(true);
    expect(prod.calls).toEqual([
      [
        'event',
        'tool_option_select',
        {
          tool_id: 'us-stock-tax',
          enabled: 1,
          longText: 'a'.repeat(100),
        },
      ],
    ]);

    expect(trackGa4Event('BadEventName')).toBe(false);
    expect(trackGa4Event('invalid-hyphen')).toBe(false);

    for (const blocked of [
      { hostname: 'localhost' },
      { hostname: 'localhost.' },
      { hostname: '127.0.0.1' },
      { hostname: 'abc.portfolio-round.pages.dev' },
      { hostname: 'abc.portfolio-round.pages.dev.' },
      { webdriver: true },
      { ignored: true },
      { withGtag: false },
    ]) {
      const mock = installClientWindowMock(blocked);
      expect(trackGa4Event('life_play_start', { birth_tier: 'middle' })).toBe(false);
      expect(mock.calls).toEqual([]);
    }

    const storageErr = installClientWindowMock({ throwOnStorage: true });
    expect(trackGa4Event('life_play_start', { birth_tier: 'middle' })).toBe(true);
    expect(storageErr.calls).toHaveLength(1);
  });

  it('tracks /investor-life funnel milestones once per run without duplication', () => {
    const mock = installClientWindowMock();
    const sent = new Set<LifeMilestoneKey>();

    expect(collectCrossedLifeMilestones(1, 5, sent)).toEqual([]);
    expect(trackLifeMilestonesForTurn(3, 21, 'middle', sent)).toEqual(['turn_3', 'age_20']);
    expect(trackLifeMilestonesForTurn(4, 25, 'middle', sent)).toEqual([]);
    expect(trackLifeMilestonesForTurn(18, 62, 'middle', sent)).toEqual(['age_40', 'age_60']);
    expect(trackLifeMilestonesForTurn(28, 84, 'middle', sent)).toEqual(['age_80']);
    expect(trackLifeMilestonesForTurn(30, 90, 'middle', sent)).toEqual([]);

    expect(mock.calls).toEqual([
      ['event', 'life_milestone', { milestone: 'turn_3', age: 21, turn_count: 3, birth_tier: 'middle' }],
      ['event', 'life_milestone', { milestone: 'age_20', age: 21, turn_count: 3, birth_tier: 'middle' }],
      ['event', 'life_milestone', { milestone: 'age_40', age: 62, turn_count: 18, birth_tier: 'middle' }],
      ['event', 'life_milestone', { milestone: 'age_60', age: 62, turn_count: 18, birth_tier: 'middle' }],
      ['event', 'life_milestone', { milestone: 'age_80', age: 84, turn_count: 28, birth_tier: 'middle' }],
    ]);
  });

  it('emits structured low-cardinality payloads for /investor-life and tax calculators', () => {
    expect(toBirthDecade(1987)).toBe(1980);
    expect(toTopPercentileBand(8)).toBe('top_10');
    expect(toTopPercentileBand(22)).toBe('top_25');
    expect(toTopPercentileBand(45)).toBe('top_50');
    expect(toTopPercentileBand(78)).toBe('bottom_50');

    const mock = installClientWindowMock();

    trackLifeBirthRoll({
      rollType: 'initial',
      birthTier: 'lower',
      birthYear: 1994,
      birthRegion: 'seoul_other',
    });
    trackLifePlayStart({
      birthTier: 'lower',
      birthYear: 1994,
      birthRegion: 'seoul_other',
      isReplay: false,
      fromSeed: true,
    });
    trackLifeAbandon({
      age: 34,
      turnCount: 7,
      birthTier: 'lower',
      birthYear: 1994,
    });
    trackLifeComplete({
      birthTier: 'lower',
      birthYear: 1994,
      finalAge: 86,
      turnCount: 31,
      endReason: 'natural_passing',
      wealthBand: '3_to_6eok',
      lifeAxis: 'compound_investor',
      estimatedTopPercentile: 18,
    });
    trackLifeEndingReaction({
      reactionCode: 'fun',
      lifeAxis: 'compound_investor',
      endReason: 'natural_passing',
    });
    trackLifeStatsSubmit({
      birthTier: 'lower',
      lifeAxis: 'compound_investor',
      wealthBand: '3_to_6eok',
      status: 'recorded',
    });
    trackLifeShare({
      method: 'download_png',
      lifeAxis: 'compound_investor',
      birthTier: 'lower',
      wealthBand: '3_to_6eok',
    });

    trackToolFirstInteract('us-stock-tax', 'slider');
    trackToolOptionSelect({
      toolId: 'us-stock-tax',
      optionGroup: 'strategy_switch',
      optionValue: 'tlh',
      enabled: true,
      mode: 'simple',
    });
    trackToolRankingSubmit({
      toolId: 'us-stock-tax',
      grade: 'A',
      strategyCode: 'tlh_split',
      profileBand: 'gain_10m_50m',
      status: 'recorded',
    });
    trackToolShare({
      toolId: 'us-stock-tax',
      method: 'copy_text',
      grade: 'A',
      strategyCode: 'tlh_split',
    });
    trackToolOptionSelect({
      toolId: 'us-stock-tax',
      optionGroup: 'reverse_limit',
      optionValue: 'dependent_100m',
      mode: 'reverse',
    });
    trackToolReverseShare({
      limitMode: 'dependent_100m',
      scenario: 'profit_within_limit',
    });
    trackToolNextClick('us-stock-tax', 'tax-saving-accounts');

    expect(mock.calls).toEqual([
      [
        'event',
        'life_birth_roll',
        { roll_type: 'initial', birth_tier: 'lower', birth_decade: 1990, birth_region: 'seoul_other' },
      ],
      [
        'event',
        'life_play_start',
        {
          birth_tier: 'lower',
          birth_decade: 1990,
          birth_region: 'seoul_other',
          is_replay: 0,
          from_seed: 1,
        },
      ],
      [
        'event',
        'life_abandon',
        {
          age: 34,
          turn_count: 7,
          birth_tier: 'lower',
          birth_decade: 1990,
          transport_type: 'beacon',
        },
      ],
      [
        'event',
        'life_complete',
        {
          birth_tier: 'lower',
          birth_decade: 1990,
          final_age: 86,
          turn_count: 31,
          end_reason: 'natural_passing',
          wealth_band: '3_to_6eok',
          life_axis: 'compound_investor',
          top_percentile_band: 'top_25',
        },
      ],
      [
        'event',
        'life_ending_reaction',
        { reaction_code: 'fun', life_axis: 'compound_investor', end_reason: 'natural_passing' },
      ],
      [
        'event',
        'life_stats_submit',
        {
          birth_tier: 'lower',
          life_axis: 'compound_investor',
          wealth_band: '3_to_6eok',
          status: 'recorded',
        },
      ],
      [
        'event',
        'share',
        {
          method: 'download_png',
          content_type: 'investor_life',
          item_id: 'compound_investor',
          birth_tier: 'lower',
          wealth_band: '3_to_6eok',
        },
      ],
      ['event', 'tool_first_interact', { tool_id: 'us-stock-tax', trigger: 'slider' }],
      [
        'event',
        'tool_option_select',
        {
          tool_id: 'us-stock-tax',
          option_group: 'strategy_switch',
          option_value: 'tlh',
          enabled: 1,
          mode: 'simple',
        },
      ],
      [
        'event',
        'tool_ranking_submit',
        {
          tool_id: 'us-stock-tax',
          grade: 'A',
          strategy_code: 'tlh_split',
          profile_band: 'gain_10m_50m',
          status: 'recorded',
        },
      ],
      [
        'event',
        'share',
        {
          method: 'copy_text',
          content_type: 'tool_result',
          item_id: 'us-stock-tax',
          grade: 'A',
          strategy_code: 'tlh_split',
        },
      ],
      [
        'event',
        'tool_option_select',
        {
          tool_id: 'us-stock-tax',
          option_group: 'reverse_limit',
          option_value: 'dependent_100m',
          mode: 'reverse',
        },
      ],
      [
        'event',
        'share',
        {
          method: 'copy_text',
          content_type: 'tool_reverse_plan',
          item_id: 'us-stock-tax',
          limit_mode: 'dependent_100m',
          scenario: 'profit_within_limit',
        },
      ],
      [
        'event',
        'tool_next_click',
        { from_tool_id: 'us-stock-tax', to_tool_id: 'tax-saving-accounts' },
      ],
    ]);
  });

  it('emits 3-step share conversion funnel events (share -> share_landing -> share_engage) and respects non-prod guards', () => {
    const prod = installClientWindowMock();

    trackBriefingShare({
      slug: 'sample-note',
      sectorCode: 'semiconductor_ai',
      method: 'native_share_image',
    });
    trackHomeSectorShare({
      period: '1w',
      leaderTicker: 'XLK',
      method: 'copy_link',
    });
    trackLifeShare({
      method: 'native_share',
      lifeAxis: 'compound_investor',
      birthTier: 'middle',
      wealthBand: 'over_10eok',
      hasChallengeLink: true,
    });
    trackToolShare({
      toolId: 'tax-saving-accounts',
      method: 'copy_text',
      grade: 'S',
      strategyCode: 'combo_optimal',
      hasChallengeLink: true,
    });
    trackShareLanding({
      surface: 'investor_life',
      shareKind: 'challenge',
      sharedRefId: 'compound_investor',
    });
    trackShareEngage({
      surface: 'investor_life',
      shareKind: 'challenge',
      action: 'complete_challenge',
      challengeOutcome: 'win',
    });
    trackShareEngage({
      surface: 'briefing',
      shareKind: 'summary',
      action: 'open_content',
      useBeacon: true,
    });
    trackLifePlayStart({
      birthTier: 'middle',
      birthYear: 1988,
      birthRegion: 'seoul_other',
      isReplay: false,
      fromSeed: true,
      fromChallenge: true,
    });
    trackLifeComplete({
      birthTier: 'middle',
      birthYear: 1988,
      finalAge: 84,
      turnCount: 28,
      endReason: 'natural_passing',
      wealthBand: 'over_10eok',
      lifeAxis: 'compound_investor',
      estimatedTopPercentile: 9,
      fromChallenge: true,
      challengeOutcome: 'win',
    });
    trackToolFirstInteract('tax-saving-accounts', 'preset', { fromShare: true });

    expect(prod.calls).toEqual([
      [
        'event',
        'share',
        {
          method: 'native_share_image',
          content_type: 'briefing_summary',
          item_id: 'sample-note',
          sector_code: 'semiconductor_ai',
        },
      ],
      [
        'event',
        'share',
        {
          method: 'copy_link',
          content_type: 'home_sector_flow',
          item_id: '1w',
          leader_ticker: 'XLK',
        },
      ],
      [
        'event',
        'share',
        {
          method: 'native_share',
          content_type: 'investor_life',
          item_id: 'compound_investor',
          birth_tier: 'middle',
          wealth_band: 'over_10eok',
          has_challenge_link: 1,
        },
      ],
      [
        'event',
        'share',
        {
          method: 'copy_text',
          content_type: 'tool_result',
          item_id: 'tax-saving-accounts',
          grade: 'S',
          strategy_code: 'combo_optimal',
          has_challenge_link: 1,
        },
      ],
      [
        'event',
        'share_landing',
        {
          surface: 'investor_life',
          share_kind: 'challenge',
          shared_ref_id: 'compound_investor',
        },
      ],
      [
        'event',
        'share_engage',
        {
          surface: 'investor_life',
          share_kind: 'challenge',
          action: 'complete_challenge',
          challenge_outcome: 'win',
        },
      ],
      [
        'event',
        'share_engage',
        {
          surface: 'briefing',
          share_kind: 'summary',
          action: 'open_content',
          transport_type: 'beacon',
        },
      ],
      [
        'event',
        'life_play_start',
        {
          birth_tier: 'middle',
          birth_decade: 1980,
          birth_region: 'seoul_other',
          is_replay: 0,
          from_seed: 1,
          from_challenge: 1,
        },
      ],
      [
        'event',
        'life_complete',
        {
          birth_tier: 'middle',
          birth_decade: 1980,
          final_age: 84,
          turn_count: 28,
          end_reason: 'natural_passing',
          wealth_band: 'over_10eok',
          life_axis: 'compound_investor',
          top_percentile_band: 'top_10',
          from_challenge: 1,
          challenge_outcome: 'win',
        },
      ],
      [
        'event',
        'tool_first_interact',
        {
          tool_id: 'tax-saving-accounts',
          trigger: 'preset',
          from_share: 1,
        },
      ],
    ]);

    for (const blocked of [
      { hostname: 'localhost' },
      { hostname: 'abc.portfolio-round.pages.dev' },
      { webdriver: true },
      { ignored: true },
    ]) {
      const mock = installClientWindowMock(blocked);
      expect(trackShareLanding({ surface: 'home', shareKind: 'sector_flow' })).toBe(false);
      expect(trackShareEngage({ surface: 'home', shareKind: 'sector_flow', action: 'select_sector' })).toBe(false);
      expect(trackBriefingShare({ slug: 'a', sectorCode: 'other', method: 'copy_link' })).toBe(false);
      expect(mock.calls).toEqual([]);
    }

    // Cycle 106: non-string GA4 eventName rejection, surrogate-safe string clipping, -0/-Infinity bounds, and orphan-tighten guards
    const prodCycle106 = installClientWindowMock();
    expect(trackGa4Event(null as unknown as string)).toBe(false);
    expect(prodCycle106.calls).toEqual([]);
    expect(
      trackGa4Event('tool_option_select', {
        tool_id: `${'a'.repeat(99)}😀`,
        zeroVal: -0,
      }),
    ).toBe(true);
    expect(prodCycle106.calls[0]?.[2]).toEqual({
      tool_id: 'a'.repeat(99),
      zeroVal: 0,
    });
    expect(Object.is((prodCycle106.calls[0]?.[2] as { zeroVal: number }).zeroVal, 0)).toBe(true);
    expect(Object.is(toBirthDecade(-0), 0)).toBe(true);
    expect(toTopPercentileBand(Number.NEGATIVE_INFINITY)).toBe('bottom_50');
    expect(toTopPercentileBand(Number.NaN)).toBe('bottom_50');

    expect(countOrphanContentChars(null as unknown as string)).toBe(0);
    const steps = buildLetterSpacingSteps({
      startLetterSpacingEm: 0,
      minLetterSpacingEm: -0.008,
      stepEm: -0.004,
    });
    expect(Object.is(steps[0], 0)).toBe(true);
  });
});
