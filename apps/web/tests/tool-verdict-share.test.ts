import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const WEB_ROOT = path.resolve(import.meta.dirname, '..');

interface MockElement {
  nodeType: number;
  tagName: string;
  attributes: Map<string, string>;
  parentElement: MockElement | null;
  parentNode: MockElement | null;
  children: MockElement[];
  textContent: string;
  value: string;
  style: { cssText: string };
  getAttribute: (name: string) => string | null;
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
  hasAttribute: (name: string) => boolean;
  appendChild: (child: MockElement) => MockElement;
  removeChild: (child: MockElement) => MockElement;
  closest: (selector: string) => MockElement | null;
  querySelector: (selector: string) => MockElement | null;
  focus: () => void;
  select: () => void;
}

function matchesSelector(el: MockElement, selector: string): boolean {
  const parts = selector.split(',').map((s) => s.trim());
  return parts.some((part) => {
    const tagMatch = /^([a-z0-9-]+)?((?:\[[^\]]+\])*)$/i.exec(part);
    if (!tagMatch) return false;
    const [, tag, attrsRaw] = tagMatch;
    if (tag && el.tagName.toLowerCase() !== tag.toLowerCase()) return false;
    const attrRegex = /\[([a-z0-9-]+)(?:="([^"]*)")?\]/gi;
    let match: RegExpExecArray | null;
    while ((match = attrRegex.exec(attrsRaw || '')) !== null) {
      const attrName = match[1]!;
      const expected = match[2];
      if (!el.attributes.has(attrName)) return false;
      if (expected !== undefined && el.attributes.get(attrName) !== expected) return false;
    }
    return true;
  });
}

function createMockElement(
  tag: string,
  attrs: Record<string, string> = {},
  textContent = '',
): MockElement {
  const attributes = new Map<string, string>(Object.entries(attrs));
  const el: MockElement = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    attributes,
    parentElement: null,
    parentNode: null,
    children: [],
    textContent,
    value: '',
    style: { cssText: '' },
    getAttribute: (name) => attributes.get(name) ?? null,
    setAttribute: (name, value) => {
      attributes.set(name, String(value));
    },
    removeAttribute: (name) => {
      attributes.delete(name);
    },
    hasAttribute: (name) => attributes.has(name),
    appendChild: (child) => {
      child.parentElement = el;
      child.parentNode = el;
      el.children.push(child);
      return child;
    },
    removeChild: (child) => {
      el.children = el.children.filter((c) => c !== child);
      child.parentElement = null;
      child.parentNode = null;
      return child;
    },
    closest: (selector) => {
      let cur: MockElement | null = el;
      while (cur) {
        if (matchesSelector(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector: (selector) => {
      for (const child of el.children) {
        if (matchesSelector(child, selector)) return child;
        const nested = child.querySelector(selector);
        if (nested) return nested;
      }
      return null;
    },
    focus: () => {},
    select: () => {},
  };
  return el;
}

function mountInlineShareRuntime(options: {
  href?: string;
  hostname?: string;
  ignored?: boolean;
  webdriver?: boolean;
  q1BoundToolId?: string;
  clipboardMode?: 'resolve' | 'reject' | 'missing';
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
  if (options.ignored) storage.set('round-ga-ignore', '1');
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
        if (clipboardMode === 'reject') return Promise.reject(new Error('denied'));
        copiedTexts.push(text);
        return Promise.resolve();
      },
    };
  }

  const href = options.href ?? 'https://roundfolio.net/tools/us-stock-tax?gain=1000&loss=500';
  const parsedHref = new URL(href);
  const windowMock: Record<string, unknown> = {
    location: {
      hostname: options.hostname ?? parsedHref.hostname,
      href,
      pathname: parsedHref.pathname,
      origin: parsedHref.origin,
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

  let lastTextarea: MockElement | null = null;
  const documentMock: Record<string, unknown> = {
    body,
    activeElement: null,
    referrer: '',
    getElementById: () => null,
    querySelectorAll: () => [],
    querySelector: (selector: string) =>
      selector === '[data-q1-tool-root][data-q1-bound="1"]' ? q1BoundEl : null,
    createElement: (tag: string) => {
      const el = createMockElement(tag);
      if (tag.toLowerCase() === 'textarea') lastTextarea = el;
      return el;
    },
    execCommand: (cmd: string) => {
      if (cmd !== 'copy') return false;
      if (lastTextarea) execCopyTexts.push(lastTextarea.value);
      return true;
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
      for (const listener of clickListeners) listener({ target, defaultPrevented: false });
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

describe('0-KB 1-tap verdict share (ToolSocialLandingBanner + BaseLayoutClientScripts)', () => {
  it('renders pure-SSR hairline verdict copy button with polite live region and zero AI slop classes', () => {
    const bannerSrc = fs.readFileSync(
      path.join(WEB_ROOT, 'src/components/tools/ToolSocialLandingBanner.astro'),
      'utf-8',
    );
    const scriptsSrc = fs.readFileSync(
      path.join(WEB_ROOT, 'src/components/BaseLayoutClientScripts.astro'),
      'utf-8',
    );

    expect(bannerSrc).toContain('data-testid="tool-social-landing-copy"');
    expect(bannerSrc).toContain('type="button"');
    expect(bannerSrc).toContain('data-scenario-share-text={verdictShareText}');
    expect(bannerSrc).toContain('data-scenario-share-slug={context.toolId}');
    expect(bannerSrc).toContain('data-share-content-type="tool_verdict"');
    expect(bannerSrc).toContain('data-share-status-msg="계산 요약이 복사되었습니다."');
    expect(bannerSrc).toContain('data-landing-source={landingSource}');
    expect(bannerSrc).toContain('data-scenario-share-status');
    expect(bannerSrc).toContain('aria-live="polite"');
    expect(bannerSrc).toContain('min-h-[32px]');
    expect(bannerSrc).toContain('요약 복사');
    expect(bannerSrc).toContain('기본값 초기화');

    // Zero client JS and zero AI-slop box styling
    expect(bannerSrc).not.toMatch(/<script\b/i);
    expect(bannerSrc).not.toMatch(/\bclient:/);
    expect(bannerSrc).not.toContain('backdrop-blur');
    expect(bannerSrc).not.toContain('rounded-2xl');
    expect(bannerSrc).not.toMatch(/border-l-\[3px\]|border-l-4/);
    expect(bannerSrc).not.toMatch(/\bbg-/);
    expect(bannerSrc).not.toMatch(/\bshadow-/);

    // Inline script uses Reflect.get(document, 'execCommand') — never direct document.execCommand
    expect(scriptsSrc).toContain("Reflect.get(document, 'execCommand')");
    expect(scriptsSrc).not.toContain('document.execCommand');
  });

  it('strips all 8 Meta tracking params from window.location.href, announces custom status, and emits GA4 tool_verdict share with landing_source', async () => {
    const dirtyUrl =
      'https://roundfolio.net/tools/dependent-1m-check?rel=child&gain=180&xmt=AQF1&slof=1&fbclid=fb123&igsh=ig1&igshid=ig2&logging_media_id=10&logging_media_author_id=20&ranking_info_token=tok#calc';
    const env = mountInlineShareRuntime({ href: dirtyUrl, clipboardMode: 'resolve' });

    const wrap = createMockElement('div');
    const btn = createMockElement(
      'button',
      {
        type: 'button',
        'data-testid': 'tool-social-landing-copy',
        'data-scenario-share-text': '기본공제 탈락 · 추가 세금 약 40만 원 | 라운드 부양가족 100만 원 판정기',
        'data-scenario-share-slug': 'dependent-1m-check',
        'data-share-content-type': 'tool_verdict',
        'data-share-status-msg': '계산 요약이 복사되었습니다.',
        'data-landing-source': 'threads',
      },
      '요약 복사',
    );
    const statusEl = createMockElement('span', {
      class: 'sr-only',
      'aria-live': 'polite',
      'data-scenario-share-status': '',
    });
    wrap.appendChild(btn);
    wrap.appendChild(statusEl);

    env.click(btn);
    await Promise.resolve();

    expect(env.copiedTexts).toEqual([
      '기본공제 탈락 · 추가 세금 약 40만 원 | 라운드 부양가족 100만 원 판정기\nhttps://roundfolio.net/tools/dependent-1m-check?rel=child&gain=180#calc',
    ]);
    expect(btn.textContent).toBe('복사됨');
    expect(btn.getAttribute('data-copied')).toBe('true');
    expect(statusEl.textContent).toBe('계산 요약이 복사되었습니다.');
    expect(env.gtagCalls).toEqual([
      [
        'event',
        'share',
        {
          method: 'copy',
          content_type: 'tool_verdict',
          item_id: 'dependent-1m-check',
          landing_source: 'threads',
        },
      ],
    ]);

    // Repeat click appends \u00A0 so VoiceOver re-announces the confirmation
    env.click(btn);
    await Promise.resolve();
    expect(statusEl.textContent).toBe('계산 요약이 복사되었습니다.\u00A0');

    env.flushTimers();
    expect(btn.textContent).toBe('요약 복사');
    expect(btn.getAttribute('data-copied')).toBeNull();
    expect(statusEl.textContent).toBe('');
  });

  it('falls back cleanly via Reflect.get execCommand when clipboard write rejects and strips Meta-only query strings without trailing ?', async () => {
    const metaOnlyUrl = 'https://roundfolio.net/tools/dividend-tax?XMT=upper&FBCLID=abc&slof=1';
    const env = mountInlineShareRuntime({ href: metaOnlyUrl, clipboardMode: 'reject' });

    const btn = createMockElement(
      'button',
      {
        type: 'button',
        'data-scenario-share-text': '세후 월 143만 원 | 라운드 배당소득세 건보료 계산기',
        'data-scenario-share-slug': 'dividend-tax',
        'data-share-content-type': 'tool_verdict',
        'data-landing-source': 'shared',
      },
      '요약 복사',
    );

    env.click(btn);
    await Promise.resolve();
    await Promise.resolve();

    expect(env.execCopyTexts).toEqual([
      '세후 월 143만 원 | 라운드 배당소득세 건보료 계산기\nhttps://roundfolio.net/tools/dividend-tax',
    ]);
    expect(btn.textContent).toBe('복사됨');
    expect(env.gtagCalls).toEqual([
      [
        'event',
        'share',
        {
          method: 'copy',
          content_type: 'tool_verdict',
          item_id: 'dividend-tax',
          landing_source: 'shared',
        },
      ],
    ]);
  });

  it('emits related FAQ tool_briefing_click before Q1 hydration and prevents double-fire once Q1 is bound', () => {
    const preHydration = mountInlineShareRuntime();
    const faqLink = createMockElement('a', {
      href: '/briefings/us-stock-dependent-1m-deduction-minor-gift',
      'data-tool-briefing-target': 'faq_briefing',
      'data-tool-briefing-from': 'dependent-1m-check',
      'data-tool-briefing-slug': 'us-stock-dependent-1m-deduction-minor-gift',
    });
    preHydration.click(faqLink);
    expect(preHydration.gtagCalls).toEqual([
      [
        'event',
        'tool_briefing_click',
        {
          from_tool: 'dependent-1m-check',
          briefing_slug: 'us-stock-dependent-1m-deduction-minor-gift',
        },
      ],
    ]);

    const postHydration = mountInlineShareRuntime({ q1BoundToolId: 'dependent-1m-check' });
    postHydration.click(faqLink);
    expect(postHydration.gtagCalls).toEqual([]);
  });
});
