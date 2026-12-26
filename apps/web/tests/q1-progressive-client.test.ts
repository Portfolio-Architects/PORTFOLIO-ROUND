import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createElement, type FC, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { collectStaticAudit } from '../../../scripts/app-rsi/collectors/static-audit.js';
import { loadEngineeringBudgets } from '../../../scripts/app-rsi/budgets.js';
import { Dependent1mCheckCalculator } from '../src/components/tools/Dependent1mCheckCalculator.js';
import { DividendTaxCalculator } from '../src/components/tools/DividendTaxCalculator.js';
import { ProductiveIsaCalculator } from '../src/components/tools/ProductiveIsaCalculator.js';
import { UsEtfRealCostCalculator } from '../src/components/tools/UsEtfRealCostCalculator.js';
import { parseDividendTaxShare } from '../src/lib/tools/dividend-tax.js';
import {
  buildQ1SyncPaths,
  detectQ1LandingSource,
  extractPreservedBenchmarkParams,
  formatRangeTemplate,
  initQ1ProgressiveTools,
  parseNumericFieldValue,
} from '../src/lib/tools/q1-progressive-client.js';
import { dispatchQ1Ga4Event, escapeCssAttrValue, Q1_SYNC_HEADER, Q1_SYNC_PARAM } from '../src/lib/tools/q1-share-dom.js';
import { runPrivacyCopyFromButton, runQuickShareFromButton } from '../src/lib/tools/quick-share-runner.js';

const WEB_ROOT = path.resolve(import.meta.dirname, '..');

/* -------------------------------------------------------------------------- */
/* Minimal Node DOM Harness for Progressive Client & Quick Share Tests        */
/* -------------------------------------------------------------------------- */

class MockClassList {
  private set = new Set<string>();
  constructor(initial = '') {
    for (const c of initial.split(/\s+/).filter(Boolean)) this.set.add(c);
  }
  add(...tokens: string[]) {
    for (const t of tokens) this.set.add(t);
  }
  remove(...tokens: string[]) {
    for (const t of tokens) this.set.delete(t);
  }
  toggle(token: string, force?: boolean): boolean {
    if (force === true) {
      this.set.add(token);
      return true;
    }
    if (force === false) {
      this.set.delete(token);
      return false;
    }
    if (this.set.has(token)) {
      this.set.delete(token);
      return false;
    }
    this.set.add(token);
    return true;
  }
  contains(token: string): boolean {
    return this.set.has(token);
  }
}

class MockElement {
  tagName: string;
  attrs = new Map<string, string>();
  dataset: Record<string, string> = {};
  classList: MockClassList;
  textContent = '';
  children: MockElement[] = [];
  parentNode: MockElement | null = null;
  listeners = new Map<string, Array<(ev: unknown) => void>>();

  constructor(tag: string, attrs: Record<string, string> = {}) {
    this.tagName = tag.toUpperCase();
    this.classList = new MockClassList(attrs.class ?? '');
    for (const [k, v] of Object.entries(attrs)) {
      this.setAttribute(k, v);
    }
  }

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
    if (name.startsWith('data-')) {
      const camel = name
        .slice(5)
        .replace(/-([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
      this.dataset[camel] = value;
    }
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }

  appendChild(child: MockElement): MockElement {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  contains(other: MockElement | null): boolean {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  replaceWith(next: MockElement): void {
    if (!this.parentNode) return;
    const idx = this.parentNode.children.indexOf(this);
    if (idx >= 0) {
      next.parentNode = this.parentNode;
      this.parentNode.children[idx] = next;
    }
    this.parentNode = null;
  }

  cloneDeep(): MockElement {
    const copy = new MockElement(this.tagName, Object.fromEntries(this.attrs.entries()));
    copy.dataset = { ...this.dataset };
    copy.textContent = this.textContent;
    for (const c of this.children) copy.appendChild(c.cloneDeep());
    return copy;
  }

  addEventListener(type: string, fn: (ev: unknown) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }

  dispatchEvent(type: string, ev: Record<string, unknown>): void {
    for (const fn of this.listeners.get(type) ?? []) {
      fn({ target: this, preventDefault: () => {}, ...ev });
    }
  }

  matches(selector: string): boolean {
    return selector.split(',').some((part) => this.matchesSingle(part.trim()));
  }

  private matchesSingle(sel: string): boolean {
    const tagMatch = /^([a-z0-9]+)/i.exec(sel);
    if (tagMatch && tagMatch[1]!.toUpperCase() !== this.tagName) return false;
    const attrMatches = [...sel.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)];
    for (const m of attrMatches) {
      const key = m[1]!;
      const expected = m[2];
      const camel = key.startsWith('data-')
        ? key.slice(5).replace(/-([a-z0-9])/g, (_, ch: string) => ch.toUpperCase())
        : null;
      const actual = camel && camel in this.dataset ? this.dataset[camel] : this.attrs.get(key);
      if (expected === undefined) {
        if (actual === undefined || actual === null) return false;
      } else {
        const unescapedExpected = expected.replace(/\\(.)/g, '$1');
        if (actual !== unescapedExpected) return false;
      }
    }
    return attrMatches.length > 0 || Boolean(tagMatch);
  }

  closest(selector: string): MockElement | null {
    if (this.matches(selector)) return this;
    let cur: MockElement | null = this.parentNode;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }

  querySelectorAll(selector: string): MockElement[] {
    const out: MockElement[] = [];
    const visit = (node: MockElement) => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        visit(child);
      }
    };
    visit(this);
    return out;
  }

  querySelector(selector: string): MockElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

class MockInputElement extends MockElement {
  type: string;
  name: string;
  value: string;
  checked: boolean;
  min: string;
  max: string;
  constructor(attrs: Record<string, string> = {}) {
    super('input', attrs);
    this.type = attrs.type ?? 'text';
    this.name = attrs.name ?? '';
    this.value = attrs.value ?? '';
    this.checked = attrs.checked === 'true';
    this.min = attrs.min ?? '';
    this.max = attrs.max ?? '';
  }
}

class MockSelectElement extends MockElement {
  name: string;
  value: string;
  constructor(attrs: Record<string, string> = {}) {
    super('select', attrs);
    this.name = attrs.name ?? '';
    this.value = attrs.value ?? '';
  }
}

class MockFormElement extends MockElement {
  elements: { namedItem: (name: string) => MockElement | null };
  constructor(attrs: Record<string, string> = {}) {
    super('form', attrs);
    this.elements = {
      namedItem: (name: string) =>
        this.querySelectorAll('input[name], select[name]').find(
          (el) => (el instanceof MockInputElement || el instanceof MockSelectElement) && el.name === name,
        ) ?? null,
    };
  }
}

const origGlobals = {
  window: globalThis.window,
  document: globalThis.document,
  navigator: globalThis.navigator,
  fetch: globalThis.fetch,
  DOMParser: globalThis.DOMParser,
  HTMLInputElement: globalThis.HTMLInputElement,
  HTMLSelectElement: globalThis.HTMLSelectElement,
  HTMLFormElement: globalThis.HTMLFormElement,
  HTMLButtonElement: globalThis.HTMLButtonElement,
};

function restoreGlobals() {
  Object.defineProperty(globalThis, 'window', { value: origGlobals.window, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: origGlobals.document, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', { value: origGlobals.navigator, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'fetch', { value: origGlobals.fetch, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'DOMParser', { value: origGlobals.DOMParser, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'HTMLInputElement', { value: origGlobals.HTMLInputElement, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'HTMLSelectElement', { value: origGlobals.HTMLSelectElement, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'HTMLFormElement', { value: origGlobals.HTMLFormElement, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'HTMLButtonElement', { value: origGlobals.HTMLButtonElement, configurable: true, writable: true });
}

afterEach(() => {
  restoreGlobals();
  vi.restoreAllMocks();
});

function installMockBrowser(options: {
  root: MockElement;
  pathname?: string;
  search?: string;
  hostname?: string;
  referrer?: string;
  fetchImpl?: typeof fetch;
  clipboardWrite?: (text: string) => Promise<void>;
  nativeShare?: (data: ShareData) => Promise<void>;
  mobileUa?: boolean;
  parseHtml?: (html: string) => MockElement;
}) {
  const replaceState = vi.fn();
  const gtag = vi.fn();
  const storage = new Map<string, string>();
  const docRoot = new MockElement('body');
  docRoot.appendChild(options.root);

  const mockDoc = {
    title: '라운드 테스트',
    referrer: options.referrer ?? '',
    body: docRoot,
    querySelector: (sel: string) => docRoot.querySelector(sel),
    querySelectorAll: (sel: string) => docRoot.querySelectorAll(sel),
    importNode: (node: MockElement) => node.cloneDeep(),
    addEventListener: (type: string, fn: (ev: unknown) => void) => docRoot.addEventListener(type, fn),
    removeEventListener: () => {},
  };

  const mockWin = {
    location: {
      origin: `https://${options.hostname ?? 'roundfolio.net'}`,
      hostname: options.hostname ?? 'roundfolio.net',
      pathname: options.pathname ?? '/tools/dividend-tax',
      search: options.search ?? '',
      href: `https://${options.hostname ?? 'roundfolio.net'}${options.pathname ?? '/tools/dividend-tax'}${options.search ?? ''}`,
    },
    history: { replaceState },
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
    },
    navigator: {
      webdriver: false,
      userAgent: options.mobileUa ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile' : 'Desktop',
      clipboard: options.clipboardWrite ? { writeText: options.clipboardWrite } : undefined,
      share: options.nativeShare,
    },
    gtag,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    matchMedia: () => ({ matches: Boolean(options.mobileUa) }),
  };

  Object.defineProperty(globalThis, 'window', { value: mockWin, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: mockDoc, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', { value: mockWin.navigator, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'HTMLInputElement', { value: MockInputElement, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'HTMLSelectElement', { value: MockSelectElement, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'HTMLFormElement', { value: MockFormElement, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'HTMLButtonElement', { value: MockElement, configurable: true, writable: true });
  if (options.fetchImpl) {
    Object.defineProperty(globalThis, 'fetch', { value: options.fetchImpl, configurable: true, writable: true });
  }
  Object.defineProperty(globalThis, 'DOMParser', {
    value: class {
      parseFromString(html: string) {
        return options.parseHtml ? options.parseHtml(html) : new MockElement('div');
      }
    },
    configurable: true,
    writable: true,
  });

  return { replaceState, gtag, storage };
}

describe('Q1 Progressive Client: URL cache isolation, benchmark preservation, AbortController & error UX', () => {
  it('builds _q1sync=1 fetch URLs while stripping _q1sync from history and preserving dividend benchmark params', () => {
    const benchSearch = '?sh=1&ins=employee&ct=1&cl=1&ld=0&tr=194&br=228&hd=0';
    const preserved = extractPreservedBenchmarkParams(benchSearch);
    expect(preserved).toEqual([
      ['sh', '1'],
      ['ct', '1'],
      ['cl', '1'],
      ['ld', '0'],
      ['tr', '194'],
      ['br', '228'],
      ['hd', '0'],
      ['b_ins', 'employee'],
    ]);

    // Non-benchmark condition URL (`sh=1&kr=600` without ct/cl/ld/tr/br/hd) must NOT be treated as benchmark
    expect(extractPreservedBenchmarkParams('?sh=1&kr=600&us=600&ins=employee')).toEqual([]);

    // User switches ins to dependent while benchmark stays b_ins=employee
    const formParams = new URLSearchParams({
      ins: 'dependent',
      kr: '600',
      us: '600',
      [Q1_SYNC_PARAM]: '1',
    });
    const { historyPath, fetchPath } = buildQ1SyncPaths('/tools/dividend-tax', formParams, preserved);

    expect(historyPath).not.toContain(`${Q1_SYNC_PARAM}=`);
    expect(historyPath).toContain('ins=dependent');
    expect(historyPath).toContain('sh=1');
    expect(historyPath).toContain('b_ins=employee');
    expect(historyPath).toContain('br=228');

    expect(fetchPath).toContain(`${Q1_SYNC_PARAM}=1`);
    expect(fetchPath).toContain('ins=dependent');
    expect(fetchPath).toContain('b_ins=employee');

    // parseDividendTaxShare respects b_ins so friend benchmark stays employee even when user selects dependent
    const parsedShare = parseDividendTaxShare(new URLSearchParams(historyPath.split('?')[1]));
    expect(parsedShare?.nhisStatus).toBe('employee');
    expect(parsedShare?.effectiveTotalBurdenPct).toBe(22.8);

    expect(formatRangeTemplate('미국 {val}% · 국내 {inv100}%', 65)).toBe('미국 65% · 국내 35%');
    expect(parseNumericFieldValue('1,250만', 10, 500)).toBe(500);
    expect(escapeCssAttrValue('div-bench-mine')).toBe('div-bench-mine');
  });

  it('syncs result-aside and div-bench-mine on preset click with _q1sync=1, preserves sh=1 in history, and clears aria-busy', async () => {
    const root = new MockElement('div', {
      'data-q1-tool-root': 'dividend-tax',
      'data-q1-surface': 'dividend_tax',
      'data-q1-has-shared': '0',
      'data-q1-bench-query': 'sh=1&b_ins=employee&ct=1&cl=1&ld=0&tr=194&br=228&hd=0',
    });
    const benchMine = new MockElement('span', { 'data-q1-sync': 'div-bench-mine' });
    benchMine.textContent = '내 계산 22.8%';
    root.appendChild(benchMine);

    const form = new MockFormElement({ action: '/tools/dividend-tax', 'data-q1-form': '1' });
    const insInput = new MockInputElement({ type: 'hidden', name: 'ins', value: 'employee' });
    const krInput = new MockInputElement({ type: 'text', name: 'kr', value: '1,500', 'data-q1-numeric': '1', 'data-q1-min': '0', 'data-q1-max': '1000000' });
    const presetBtn = new MockElement('button', {
      'data-q1-set': JSON.stringify({ ins: 'dependent', kr: '600' }),
      'data-q1-trigger': 'preset',
      'data-q1-track-group': 'preset',
      'data-q1-track-value': 'monthly_1m',
    });
    form.appendChild(insInput);
    form.appendChild(krInput);
    form.appendChild(presetBtn);
    root.appendChild(form);

    const aside = new MockElement('div', { 'data-q1-sync': 'result-aside' });
    const errEl = new MockElement('p', { 'data-q1-sync-status': '1', class: 'hidden' });
    aside.appendChild(errEl);
    aside.textContent = 'OLD';
    root.appendChild(aside);

    const fetchedCalls: Array<{ url: string; headers: Record<string, string> }> = [];
    let busyDuringFetch = false;

    const { replaceState, gtag } = installMockBrowser({
      root,
      pathname: '/tools/dividend-tax',
      search: '?sh=1&ins=employee&ct=1&cl=1&ld=0&tr=194&br=228&hd=0',
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        fetchedCalls.push({
          url: String(url),
          headers: (init?.headers as Record<string, string>) ?? {},
        });
        busyDuringFetch =
          root.getAttribute('aria-busy') === 'true' &&
          aside.getAttribute('aria-busy') === 'true' &&
          aside.classList.contains('opacity-75');
        return {
          ok: true,
          text: async () => 'SYNC_OK',
        } as Response;
      }) as typeof fetch,
      parseHtml: () => {
        const doc = new MockElement('div');
        const nextBench = new MockElement('span', { 'data-q1-sync': 'div-bench-mine' });
        nextBench.textContent = '내 계산 15.2%';
        const nextAside = new MockElement('div', { 'data-q1-sync': 'result-aside' });
        const nextErr = new MockElement('p', { 'data-q1-sync-status': '1', class: 'hidden' });
        nextAside.appendChild(nextErr);
        nextAside.textContent = 'UPDATED_MONTHLY_1M';
        doc.appendChild(nextBench);
        doc.appendChild(nextAside);
        return doc;
      },
    });

    initQ1ProgressiveTools();
    root.dispatchEvent('click', { target: presetBtn });
    await vi.waitFor(() => expect(replaceState).toHaveBeenCalledTimes(1));

    expect(busyDuringFetch).toBe(true);
    expect(fetchedCalls).toHaveLength(1);
    expect(fetchedCalls[0]!.url).toContain(`${Q1_SYNC_PARAM}=1`);
    expect(fetchedCalls[0]!.url).toContain('kr=600');
    expect(fetchedCalls[0]!.url).toContain('ins=dependent');
    expect(fetchedCalls[0]!.url).toContain('b_ins=employee');
    expect(fetchedCalls[0]!.headers['X-Requested-With']).toBe(Q1_SYNC_HEADER);

    // Regions updated and aria-busy cleared
    expect(root.querySelector('[data-q1-sync="div-bench-mine"]')?.textContent).toBe('내 계산 15.2%');
    expect(root.querySelector('[data-q1-sync="result-aside"]')?.textContent).toBe('UPDATED_MONTHLY_1M');
    expect(root.getAttribute('aria-busy')).toBeNull();

    // History keeps benchmark context without _q1sync
    const historyArg = replaceState.mock.calls[0]![2] as string;
    expect(historyArg).not.toContain(Q1_SYNC_PARAM);
    expect(historyArg).toContain('sh=1');
    expect(historyArg).toContain('b_ins=employee');
    expect(historyArg).toContain('kr=600');

    // GA4 first_interact + option_select dispatched
    expect(gtag).toHaveBeenCalledWith('event', 'tool_first_interact', expect.objectContaining({ tool_id: 'dividend-tax', trigger: 'preset' }));
    expect(gtag).toHaveBeenCalledWith('event', 'tool_option_select', expect.objectContaining({ option_group: 'preset', option_value: 'monthly_1m' }));
  });

  it('aborts superseded sync fetches cleanly and surfaces inline error feedback on HTTP 503 without clobbering history', async () => {
    const root = new MockElement('div', {
      'data-q1-tool-root': 'us-etf-real-cost',
      'data-q1-surface': 'us_etf_real_cost',
      'data-q1-has-shared': '0',
    });
    const form = new MockFormElement({ action: '/tools/us-etf-real-cost', 'data-q1-form': '1' });
    const btnA = new MockElement('button', { 'data-q1-set': JSON.stringify({ index: 'nasdaq100' }) });
    const btnB = new MockElement('button', { 'data-q1-set': JSON.stringify({ index: 'dow_div' }) });
    const idxInput = new MockInputElement({ type: 'hidden', name: 'index', value: 'sp500' });
    form.appendChild(idxInput);
    form.appendChild(btnA);
    form.appendChild(btnB);
    root.appendChild(form);

    const aside = new MockElement('div', { 'data-q1-sync': 'result-aside' });
    const errEl = new MockElement('p', { 'data-q1-sync-status': '1', class: 'hidden' });
    aside.appendChild(errEl);
    root.appendChild(aside);

    const signals: AbortSignal[] = [];
    let callNum = 0;

    const { replaceState } = installMockBrowser({
      root,
      pathname: '/tools/us-etf-real-cost',
      fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
        callNum += 1;
        if (init?.signal) signals.push(init.signal);
        if (callNum === 1) {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
          });
        }
        return { ok: false, status: 503, text: async () => '' } as Response;
      }) as typeof fetch,
    });

    initQ1ProgressiveTools();
    root.dispatchEvent('click', { target: btnA });
    root.dispatchEvent('click', { target: btnB });

    await vi.waitFor(() => expect(errEl.classList.contains('hidden')).toBe(false));
    expect(signals).toHaveLength(2);
    expect(signals[0]!.aborted).toBe(true);
    expect(signals[1]!.aborted).toBe(false);
    expect(errEl.textContent).toContain('불러오지 못했습니다');
    expect(root.getAttribute('aria-busy')).toBeNull();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('handles ToolQuickShareBar link/summary/privacy copy, native share cancellation, and GA4 production guard', async () => {
    const copiedTexts: string[] = [];
    const bar = new MockElement('div', {
      'data-q1-share-bar': '1',
      'data-tool-id': 'dependent-1m-check',
      'data-share-url': 'https://roundfolio.net/tools/dependent-1m-check?gain=180&sh=1',
      'data-share-summary': '요약 텍스트 https://roundfolio.net/tools/dependent-1m-check?gain=180&sh=1',
      'data-share-title': '부양가족 판정 결과',
      'data-png-filename': 'round-dep.png',
      'data-strategy-code': 'child_disqualified',
      'data-card-payload': JSON.stringify({
        toolTitle: '부양가족 100만 판정기',
        grade: 'D',
        headlineLabel: '판정',
        headlineValue: '탈락',
        strategyLabel: '자녀',
        topPercentile: 70,
        rankingModeLabel: '2026 기준',
        metrics: [],
        shareUrl: 'https://roundfolio.net/tools/dependent-1m-check?gain=180&sh=1',
      }),
    });
    const linkBtn = new MockElement('button', { 'data-testid': 'quick-share-link-btn' });
    const summaryBtn = new MockElement('button', { 'data-testid': 'quick-share-summary-btn' });
    const liveStatus = new MockElement('span', { 'data-q1-live-status': '1' });
    const privacyBtn = new MockElement('button', {
      'data-q1-copy-text': '금액 숨긴 요약 https://roundfolio.net/tools/dividend-tax?sh=1',
      'data-q1-copy-url': 'https://roundfolio.net/tools/dividend-tax?sh=1',
      'data-q1-copy-title': '배당 실효 부담률',
      'data-q1-copy-fallback': '금액 숨긴 요약 복사',
    });
    bar.appendChild(linkBtn);
    bar.appendChild(summaryBtn);
    bar.appendChild(liveStatus);
    bar.appendChild(privacyBtn);

    const { gtag } = installMockBrowser({
      root: bar,
      clipboardWrite: async (text) => {
        copiedTexts.push(text);
      },
    });

    await runQuickShareFromButton(bar as unknown as HTMLElement, linkBtn as unknown as HTMLButtonElement, 'link');
    expect(copiedTexts[0]).toBe('https://roundfolio.net/tools/dependent-1m-check?gain=180&sh=1');
    expect(linkBtn.textContent).toBe('링크 복사됨');
    expect(liveStatus.textContent).toContain('조건 링크를 복사했습니다');
    expect(gtag).toHaveBeenCalledWith(
      'event',
      'share',
      expect.objectContaining({ method: 'copy_link', item_id: 'dependent-1m-check', grade: 'D' }),
    );

    await runQuickShareFromButton(bar as unknown as HTMLElement, summaryBtn as unknown as HTMLButtonElement, 'summary');
    expect(copiedTexts[1]).toContain('요약 텍스트');
    expect(summaryBtn.textContent).toBe('요약 복사됨');

    await runPrivacyCopyFromButton(privacyBtn as unknown as HTMLButtonElement);
    expect(copiedTexts[2]).toContain('금액 숨긴 요약');
    expect(privacyBtn.textContent).toBe('금액 숨긴 요약 복사됨');

    // Localhost blocks GA4 events cleanly
    installMockBrowser({ root: bar, hostname: 'localhost' });
    expect(dispatchQ1Ga4Event('tool_first_interact', { tool_id: 'dividend-tax' })).toBe(false);

    // Native mobile share AbortError returns silently without flashing failure
    summaryBtn.textContent = '결과 요약 복사';
    installMockBrowser({
      root: bar,
      mobileUa: true,
      nativeShare: async () => {
        const err = new Error('cancelled');
        err.name = 'AbortError';
        throw err;
      },
    });
    await runQuickShareFromButton(bar as unknown as HTMLElement, summaryBtn as unknown as HTMLButtonElement, 'summary');
    expect(summaryBtn.textContent).toBe('결과 요약 복사');
  });

  it('enforces zero-React progressive isolation, no-store _q1sync Astro routes, 800-line headroom & scenario static-audit coverage', () => {
    // 1. Progressive client modules must never statically import React, ToolSharedUi, analytics-events, or web-share
    for (const rel of [
      'src/lib/tools/q1-share-dom.ts',
      'src/lib/tools/q1-progressive-client.ts',
      'src/lib/tools/quick-share-runner.ts',
    ]) {
      const src = fs.readFileSync(path.join(WEB_ROOT, rel), 'utf-8');
      expect(src).not.toMatch(/import\s+(?!type\b)[^;]*ToolSharedUi/);
      expect(src).not.toMatch(/import\s+(?!type\b)[^;]*analytics-events/);
      expect(src).not.toMatch(/import\s+(?!type\b)[^;]*web-share/);
      expect(src).not.toMatch(/from\s+['"]react['"]/);
    }

    // 2. astro.config.mjs isolates vite-preload and q1-progressive outside react-core & tools-suite,
    //    and coalesces shared tool SSR UI into tools-ssr-shared while excluding investor-life from Worker shared chunks
    const astroCfg = fs.readFileSync(path.join(WEB_ROOT, 'astro.config.mjs'), 'utf-8');
    expect(astroCfg).toContain("return 'vite-preload'");
    expect(astroCfg).toContain("return 'q1-progressive'");

    const workerCoalescingIdx = astroCfg.indexOf('function roundWorkerChunkCoalescing()');
    expect(workerCoalescingIdx).toBeGreaterThan(-1);
    const workerBlock = astroCfg.slice(workerCoalescingIdx);
    const investorLifeGuardMatch = /if\s*\(([^{}]+)\)\s*\{\s*return undefined;\s*\}/.exec(workerBlock);
    const marketServerIdx = workerBlock.indexOf("return 'market-sector-server'");
    const toolsSsrSharedMatch = /if\s*\(([^{}]+)\)\s*\{\s*return 'tools-ssr-shared';\s*\}/.exec(workerBlock);
    expect(investorLifeGuardMatch).not.toBeNull();
    expect(investorLifeGuardMatch![1]).toContain("clean.includes('/src/lib/investor-life/')");
    expect(investorLifeGuardMatch![1]).toContain("clean.includes('/src/data/investor-life/')");
    expect(investorLifeGuardMatch!.index).toBeLessThan(marketServerIdx);
    expect(toolsSsrSharedMatch).not.toBeNull();
    const toolsSsrBlock = toolsSsrSharedMatch![1]!;
    expect(toolsSsrBlock).not.toContain('investor-life');
    for (const sharedToolPath of [
      '/src/components/tools/ToolCompanionDiscovery.astro',
      '/src/components/tools/ToolCompletionStrip.astro',
      '/src/components/tools/ToolSocialLandingBanner.astro',
      '/src/components/tools/ToolSharedBenchmarkBanner.tsx',
      '/src/components/tools/ToolMobileStickyBar.tsx',
      '/src/components/tools/ToolQuickShareBar.tsx',
      '/src/components/tools/ToolResultPanel.tsx',
      '/src/components/tools/ToolSharedUi.tsx',
      '/src/components/tools/Q1ToolFields.tsx',
      '/src/components/tools/Q1ProgressiveScript.astro',
    ]) {
      expect(toolsSsrBlock).toContain(sharedToolPath);
    }

    // 3. All 4 SSR-progressive Astro pages implement _q1sync=1 no-store fragment short-circuit & dedicated FAQ keys
    const pageSpecs: Array<{ file: string; faqKey: string }> = [
      { file: 'dividend-tax.astro', faqKey: 'dividend-retirement' },
      { file: 'us-etf-real-cost.astro', faqKey: 'us-etf-real-cost' },
      { file: 'productive-isa.astro', faqKey: 'productive-isa' },
      { file: 'dependent-1m-check.astro', faqKey: 'dependent-1m-check' },
    ];
    for (const { file, faqKey } of pageSpecs) {
      const src = fs.readFileSync(path.join(WEB_ROOT, 'src/pages/tools', file), 'utf-8');
      expect(src).toContain("sp.get('_q1sync') === '1'");
      expect(src).toContain('setNoStoreHeaders(Astro.response.headers)');
      expect(src).toContain('data-q1-sync-fragment="1"');
      expect(src).toContain(`fetchToolFaqBriefingsForCalculator(db, '${faqKey}', 8)`);
      expect(src).not.toContain('client:load');
    }

    // 4. All 4 SSR-only calculator components are pure SSR (zero React hooks / dead client handlers) and emit sync-status alert
    const ssrComponents: Array<{ rel: string; Comp: (props?: Record<string, unknown>) => ReactElement }> = [
      { rel: 'src/components/tools/DividendTaxCalculator.tsx', Comp: DividendTaxCalculator as unknown as (props?: Record<string, unknown>) => ReactElement },
      { rel: 'src/components/tools/UsEtfRealCostCalculator.tsx', Comp: UsEtfRealCostCalculator as unknown as (props?: Record<string, unknown>) => ReactElement },
      { rel: 'src/components/tools/ProductiveIsaCalculator.tsx', Comp: ProductiveIsaCalculator as unknown as (props?: Record<string, unknown>) => ReactElement },
      { rel: 'src/components/tools/Dependent1mCheckCalculator.tsx', Comp: Dependent1mCheckCalculator as unknown as (props?: Record<string, unknown>) => ReactElement },
    ];
    for (const { rel, Comp } of ssrComponents) {
      const src = fs.readFileSync(path.join(WEB_ROOT, rel), 'utf-8');
      expect(src).not.toMatch(/\buseState\b|\buseMemo\b|\buseEffect\b/);
      const html = renderToStaticMarkup(createElement(Comp as FC<Record<string, unknown>>, {}));
      expect(html).toContain('data-q1-sync-status="1"');
      expect(html).toContain('data-q1-sync="result-aside"');
    }

    // 5. De-risked 800-line cliff line budgets
    expect(fs.readFileSync(path.join(WEB_ROOT, 'src/lib/tools/dividend-tax.ts'), 'utf-8').split(/\r?\n/).length).toBeLessThanOrEqual(650);
    expect(fs.readFileSync(path.join(WEB_ROOT, 'src/components/tools/DividendTaxCalculator.tsx'), 'utf-8').split(/\r?\n/).length).toBeLessThanOrEqual(500);
    expect(fs.readFileSync(path.join(WEB_ROOT, 'src/components/tools/UsStockTaxCalculator.tsx'), 'utf-8').split(/\r?\n/).length).toBeLessThanOrEqual(650);

    // 6. Static audit scans all real apps/web/src/data/scenarios/*.ts cleanly and catches plain-text ** / forbidden phrase leaks
    const repoRoot = path.resolve(WEB_ROOT, '../..');
    const budgets = loadEngineeringBudgets(path.join(repoRoot, 'editorial/app-engineering-budgets.json'));
    const realScenariosDir = path.join(WEB_ROOT, 'src/data/scenarios');
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'round-scenario-audit-'));
    try {
      const tmpScenariosDir = path.join(tmpRoot, 'apps/web/src/data/scenarios');
      fs.mkdirSync(tmpScenariosDir, { recursive: true });
      for (const file of fs.readdirSync(realScenariosDir)) {
        if (file.endsWith('.ts')) {
          fs.copyFileSync(path.join(realScenariosDir, file), path.join(tmpScenariosDir, file));
        }
      }
      const cleanAudit = collectStaticAudit(budgets, { repoRoot: tmpRoot });
      expect(cleanAudit.a11yAndDesign.rawMarkdownInGuides).toEqual([]);
      expect(cleanAudit.a11yAndDesign.guideWritingViolations).toEqual([]);

      const badScenFile = path.join(tmpScenariosDir, 'bad-scenario.ts');
      fs.writeFileSync(
        badScenFile,
        `export const BAD = { summary: '결국 **원시강조**가 남는다' };\n`,
        'utf-8',
      );
      const badAudit = collectStaticAudit(budgets, { repoRoot: tmpRoot });
      expect(badAudit.a11yAndDesign.rawMarkdownInGuides.some((v) => v.includes('bad-scenario.ts'))).toBe(true);
      expect(badAudit.a11yAndDesign.guideWritingViolations.some((v) => v.includes('bad-scenario.ts'))).toBe(true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('tracks deduplicated tool_first_interact once per page load with Threads landing_source on form submit, select/input, and preset clicks', async () => {
    expect(detectQ1LandingSource('?utm_source=threads&utm_medium=social')).toBe('threads');
    expect(detectQ1LandingSource('', 'https://www.threads.net/@demo/post/1')).toBe('threads');
    expect(detectQ1LandingSource('', '', 'threads')).toBe('threads');
    expect(detectQ1LandingSource('?utm_source=google', 'https://google.com/')).toBeUndefined();

    const wrap = new MockElement('div');
    const banner = new MockElement('div', { 'data-testid': 'tool-social-landing-banner', 'data-landing-source': 'threads' });
    const root = new MockElement('div', { 'data-q1-tool-root': 'dependent-1m-check', 'data-q1-surface': 'dependent_1m_check', 'data-q1-has-shared': '0' });
    const form = new MockFormElement({ action: '/tools/dependent-1m-check', 'data-q1-form': '1' });
    const relInput = new MockInputElement({ type: 'hidden', name: 'rel', value: 'child' });
    const bracketSelect = new MockSelectElement({ name: 'bracket', value: '26.4', 'data-q1-trigger': 'salary_bracket' });
    const presetBtn = new MockElement('button', {
      'data-q1-set': JSON.stringify({ rel: 'spouse' }),
      'data-q1-trigger': 'preset',
      'data-q1-track-group': 'preset',
      'data-q1-track-value': 'spouse_div_safe',
    });
    form.appendChild(relInput);
    form.appendChild(bracketSelect);
    form.appendChild(presetBtn);
    root.appendChild(form);
    wrap.appendChild(banner);
    wrap.appendChild(root);

    const { gtag, replaceState } = installMockBrowser({
      root: wrap,
      pathname: '/tools/dependent-1m-check',
      search: '?utm_source=threads&utm_medium=social&gain=180',
      fetchImpl: (async () => ({ ok: true, text: async () => 'OK' }) as Response) as typeof fetch,
    });

    initQ1ProgressiveTools();
    form.dispatchEvent('submit', { target: form });
    form.dispatchEvent('change', { target: bracketSelect });
    root.dispatchEvent('click', { target: presetBtn });
    await vi.waitFor(() => expect(replaceState).toHaveBeenCalled());

    const firstCalls = gtag.mock.calls.filter((c) => c[1] === 'tool_first_interact');
    expect(firstCalls).toEqual([
      ['event', 'tool_first_interact', { tool_id: 'dependent-1m-check', trigger: 'input', landing_source: 'threads' }],
    ]);
    expect(gtag).toHaveBeenCalledWith('event', 'tool_option_select', {
      tool_id: 'dependent-1m-check',
      option_group: 'preset',
      option_value: 'spouse_div_safe',
      landing_source: 'threads',
    });
  });

  it('stubs browser-only editor modules strictly in production SSR builds while preserving client editor-suite, dev mode, and export parity', () => {
    const astroCfg = fs.readFileSync(path.join(WEB_ROOT, 'astro.config.mjs'), 'utf-8');
    expect(astroCfg).toContain('function roundSsrProdEditorStub()');
    expect(astroCfg).toContain('roundSsrProdEditorStub(),');
    expect(astroCfg).toContain("return 'editor-suite'");
    expect(astroCfg).not.toContain("return 'editor-ssr-shared'");

    const briefingEditorSrc = fs.readFileSync(
      path.join(WEB_ROOT, 'src/components/BriefingInlineEditor.tsx'),
      'utf-8',
    );
    expect(briefingEditorSrc).toContain('const IS_PROD_SSR = import.meta.env.SSR && import.meta.env.PROD;');
    expect(briefingEditorSrc).not.toContain('Boolean(import.meta.env.SSR && import.meta.env.PROD)');
    expect(briefingEditorSrc).toContain("import('./InlineCommentEditor.js')");
    expect(briefingEditorSrc).toContain("import('./BriefingEditorModal.tsx')");

    type StubPlugin = {
      name: string;
      apply?: string;
      enforce?: string;
      configResolved: (config: { command: string; isProduction?: boolean; build?: { ssr?: boolean } }) => void;
      resolveId: (
        this: { environment?: { name: string } },
        source: string,
        importer?: string,
        options?: { ssr?: boolean },
      ) => string | null;
      load: (
        this: { environment?: { name: string } },
        id: string,
        options?: { ssr?: boolean },
      ) => string | null;
    };

    const stubStart = astroCfg.indexOf('const SSR_PROD_EDITOR_STUB_PREFIX =');
    const stubEnd = astroCfg.indexOf('function roundClientChunkCoalescing()');
    expect(stubStart).toBeGreaterThan(-1);
    expect(stubEnd).toBeGreaterThan(stubStart);
    const roundSsrProdEditorStub = vm.runInNewContext(
      `${astroCfg.slice(stubStart, stubEnd)}\nroundSsrProdEditorStub;`,
      { path },
    ) as () => StubPlugin;
    const plugin = roundSsrProdEditorStub();
    expect(plugin.name).toBe('round-ssr-prod-editor-stub');
    expect(plugin.apply).toBe('build');
    expect(plugin.enforce).toBe('pre');

    const briefingImporter = path.join(WEB_ROOT, 'src/components/BriefingInlineEditor.tsx');
    const modalImporter = path.join(WEB_ROOT, 'src/components/BriefingEditorModal.tsx');
    const companyImporter = path.join(WEB_ROOT, 'src/components/CompanyWorkspace.tsx');
    const ssrCtx = { environment: { name: 'ssr' } };
    const clientCtx = { environment: { name: 'client' } };

    // 1. Production SSR build: intercepts all 4 editor targets with 100% runtime export parity & zero imports
    plugin.configResolved({ command: 'build', isProduction: true, build: { ssr: true } });
    const targetSpecs: Array<{ name: string; specifier: string; importer: string; file: string }> = [
      {
        name: 'InlineCommentEditor',
        specifier: './InlineCommentEditor.js',
        importer: briefingImporter,
        file: 'src/components/InlineCommentEditor.tsx',
      },
      {
        name: 'InlineCommentEditorUi',
        specifier: './InlineCommentEditorUi.js',
        importer: modalImporter,
        file: 'src/components/InlineCommentEditorUi.tsx',
      },
      {
        name: 'BriefingEditorModal',
        specifier: './BriefingEditorModal.tsx',
        importer: briefingImporter,
        file: 'src/components/BriefingEditorModal.tsx',
      },
      {
        name: 'CompanyProfileEditorModal',
        specifier: './CompanyProfileEditorModal.tsx',
        importer: companyImporter,
        file: 'src/components/CompanyProfileEditorModal.tsx',
      },
    ];

    const collectRuntimeExports = (src: string): string[] => {
      const names: string[] = [];
      for (const m of src.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/gm)) {
        names.push(m[0].includes('export default ') ? 'default' : m[1]!);
      }
      return names.sort();
    };

    for (const spec of targetSpecs) {
      const resolved = plugin.resolveId.call(ssrCtx, spec.specifier, spec.importer, { ssr: true });
      expect(resolved).toBe(`\0round-ssr-editor-stub:${spec.name}`);
      // Also matches query-decorated relative & direct absolute paths
      expect(plugin.resolveId.call(ssrCtx, `${spec.specifier}?used`, spec.importer, { ssr: true })).toBe(resolved);
      const absPath = path.join(WEB_ROOT, spec.file);
      expect(plugin.resolveId.call(ssrCtx, absPath, undefined, { ssr: true })).toBe(resolved);

      const stubCode = plugin.load.call(ssrCtx, resolved!, { ssr: true });
      expect(stubCode).not.toBeNull();
      expect(stubCode).not.toMatch(/\bimport\b/);
      // Direct path fallback in load() returns identical stub
      expect(plugin.load.call(ssrCtx, absPath, { ssr: true })).toBe(stubCode);

      const realSrc = fs.readFileSync(absPath, 'utf-8');
      expect(collectRuntimeExports(stubCode!)).toEqual(collectRuntimeExports(realSrc));
    }

    // Non-target components & bare specifiers are never intercepted
    expect(plugin.resolveId.call(ssrCtx, './BriefingInlineEditor.tsx', briefingImporter, { ssr: true })).toBeNull();
    expect(plugin.resolveId.call(ssrCtx, './InlineCommentPopoverView.js', briefingImporter, { ssr: true })).toBeNull();
    expect(plugin.resolveId.call(ssrCtx, 'react', briefingImporter, { ssr: true })).toBeNull();

    // Defense-in-depth: client environment or explicit options.ssr=false NEVER stubs even while isSsrBuild=true
    expect(plugin.resolveId.call(clientCtx, './InlineCommentEditor.js', briefingImporter, { ssr: true })).toBeNull();
    expect(plugin.resolveId.call(ssrCtx, './InlineCommentEditor.js', briefingImporter, { ssr: false })).toBeNull();
    expect(plugin.load.call(clientCtx, '\0round-ssr-editor-stub:InlineCommentEditor', { ssr: true })).toBeNull();
    expect(plugin.load.call(ssrCtx, '\0round-ssr-editor-stub:InlineCommentEditor', { ssr: false })).toBeNull();

    // 2. Subsequent client build on the SAME plugin instance (Astro ssrBuild -> clientBuild): strictly inactive
    plugin.configResolved({ command: 'build', isProduction: true, build: { ssr: false } });
    for (const spec of targetSpecs) {
      expect(plugin.resolveId.call(clientCtx, spec.specifier, spec.importer, { ssr: false })).toBeNull();
      expect(plugin.load.call(clientCtx, `\0round-ssr-editor-stub:${spec.name}`, { ssr: false })).toBeNull();
    }

    // 3. Dev server (astro dev, command='serve') & non-production builds: strictly inactive even on SSR requests
    plugin.configResolved({ command: 'serve', isProduction: false, build: { ssr: true } });
    for (const spec of targetSpecs) {
      expect(plugin.resolveId.call(ssrCtx, spec.specifier, spec.importer, { ssr: true })).toBeNull();
      expect(plugin.load.call(ssrCtx, `\0round-ssr-editor-stub:${spec.name}`, { ssr: true })).toBeNull();
    }

    plugin.configResolved({ command: 'build', isProduction: false, build: { ssr: true } });
    expect(plugin.resolveId.call(ssrCtx, './BriefingEditorModal.tsx', briefingImporter, { ssr: true })).toBeNull();
  });
});

