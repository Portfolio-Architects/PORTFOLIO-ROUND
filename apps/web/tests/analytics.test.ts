import { describe, expect, it } from 'vitest';
import { GA4_IGNORE_STORAGE_KEY, isValidGa4MeasurementId } from '@second-order/shared';
import {
  buildGa4InlineBootstrapScript,
  isNonProductionAnalyticsHost,
} from '../src/lib/analytics.js';

interface SandboxOptions {
  href: string;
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

  it('classifies localhost, loopback, and Cloudflare Pages preview hosts as non-production', () => {
    expect(isNonProductionAnalyticsHost('localhost')).toBe(true);
    expect(isNonProductionAnalyticsHost('127.0.0.1')).toBe(true);
    expect(isNonProductionAnalyticsHost('[::1]')).toBe(true);
    expect(isNonProductionAnalyticsHost('preview-123.portfolio-round.pages.dev')).toBe(true);
    expect(isNonProductionAnalyticsHost('roundfolio.net')).toBe(false);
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
      'http://127.0.0.1:4321/tools',
      'https://abc123.portfolio-round.pages.dev/',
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

  it('loads safely without throwing when localStorage is unavailable', () => {
    const script = buildGa4InlineBootstrapScript('G-NBZVEWQKMW')!;
    const res = runBootstrapInSandbox(script, {
      href: 'https://roundfolio.net/',
      throwOnStorage: true,
    });
    expect(res.appendedScripts).toHaveLength(1);
  });
});
