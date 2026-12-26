import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  listPublishedScenarios,
  SCENARIO_CATEGORIES,
} from '../src/lib/scenarios/catalog.js';
import { INTERACTIVE_HUB_CARDS, TOOL_FAQ_BUCKETS } from '../src/lib/seo/internal-link-hubs.js';

const WEB_ROOT = path.resolve(import.meta.dirname, '..');
const TOOLS_PAGES_DIR = path.join(WEB_ROOT, 'src/pages/tools');

const ALL_SIX_CALCULATORS = [
  { id: 'us-stock-tax', file: 'us-stock-tax.astro', isQ1: false },
  { id: 'tax-saving-accounts', file: 'tax-saving-accounts.astro', isQ1: false },
  { id: 'us-etf-real-cost', file: 'us-etf-real-cost.astro', isQ1: true },
  { id: 'productive-isa', file: 'productive-isa.astro', isQ1: true },
  { id: 'dependent-1m-check', file: 'dependent-1m-check.astro', isQ1: true },
  { id: 'dividend-tax', file: 'dividend-tax.astro', isQ1: true },
] as const;

const VALID_CALCULATOR_IDS = new Set<string>(ALL_SIX_CALCULATORS.map((c) => c.id));

interface MockElement {
  nodeType: number;
  tagName: string;
  attributes: Map<string, string>;
  parentElement: MockElement | null;
  getAttribute: (name: string) => string | null;
  hasAttribute: (name: string) => boolean;
  closest: (selector: string) => MockElement | null;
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

function createMockElement(tag: string, attrs: Record<string, string> = {}): MockElement {
  const attributes = new Map<string, string>(Object.entries(attrs));
  const el: MockElement = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    attributes,
    parentElement: null,
    getAttribute: (name) => attributes.get(name) ?? null,
    hasAttribute: (name) => attributes.has(name),
    closest: (selector) => {
      let cur: MockElement | null = el;
      while (cur) {
        if (matchesSelector(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
  };
  return el;
}

function mountBaseLayoutClickDelegation(options: {
  href?: string;
  q1BoundToolId?: string;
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
  const clickListeners: Array<(ev: { target: unknown; defaultPrevented?: boolean }) => void> = [];
  const q1BoundEl = options.q1BoundToolId
    ? createMockElement('div', {
        'data-q1-tool-root': options.q1BoundToolId,
        'data-q1-bound': '1',
      })
    : null;

  const href = options.href ?? 'https://roundfolio.net/tools';
  const parsedHref = new URL(href);
  const storage = new Map<string, string>();
  const localStorageMock = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storage.set(k, v);
    },
  };
  const navigatorMock = { webdriver: false };
  const windowMock: Record<string, unknown> = {
    location: {
      hostname: parsedHref.hostname,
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
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  const documentMock: Record<string, unknown> = {
    body: createMockElement('body'),
    activeElement: null,
    referrer: '',
    getElementById: () => null,
    querySelectorAll: () => [],
    querySelector: (selector: string) =>
      selector === '[data-q1-tool-root][data-q1-bound="1"]' ? q1BoundEl : null,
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
    click: (target: unknown) => {
      for (const listener of clickListeners) listener({ target, defaultPrevented: false });
    },
  };
}

function extractToolIdFromHref(href: string): string {
  const cleanPath = (href.split(/[?#]/, 1)[0] ?? '').replace(/\/+$/, '');
  return cleanPath.startsWith('/tools/') ? cleanPath.slice('/tools/'.length) : 'tools';
}

describe('6/6 calculator FAQ telemetry parity & /tools + /tools/scenarios funnel wiring', () => {
  it('wires data-tool-briefing-from and data-tool-briefing-slug onto #tool-related-faq cards across all 6 calculator pages', () => {
    for (const calc of ALL_SIX_CALCULATORS) {
      const src = fs.readFileSync(path.join(TOOLS_PAGES_DIR, calc.file), 'utf-8');
      const relatedFaqIdx = src.indexOf('id="tool-related-faq"');
      expect(relatedFaqIdx, `${calc.file} must have #tool-related-faq`).toBeGreaterThan(-1);

      const relatedFaqSlice = src.slice(relatedFaqIdx);
      expect(relatedFaqSlice, `${calc.file} preserves data-tool-briefing-target`).toContain(
        'data-tool-briefing-target="faq_briefing"',
      );
      expect(relatedFaqSlice, `${calc.file} emits data-tool-briefing-from`).toContain(
        `data-tool-briefing-from="${calc.id}"`,
      );
      expect(relatedFaqSlice, `${calc.file} emits data-tool-briefing-slug`).toContain(
        'data-tool-briefing-slug={item.slug}',
      );

      // Zero AI-slop box styles and zero inline <script> bloat on calculator templates
      expect(src, `${calc.file} must not add inline <script>`).not.toMatch(/<script\b/i);
      expect(src, `${calc.file} no backdrop-blur`).not.toContain('backdrop-blur');
      expect(src, `${calc.file} no rounded-2xl`).not.toContain('rounded-2xl');
      expect(src, `${calc.file} no AI callout left border`).not.toMatch(/border-l-\[3px\]|border-l-4/);
      if (calc.isQ1) {
        expect(src, `${calc.file} keeps 0-KB client:* directive ban`).not.toMatch(/\bclient:/);
      }
    }
  });

  it('wires /tools/index.astro hub-to-calculator, hub-to-scenarios, and #tools-faq briefing telemetry with 0 KB client JS and dynamic scenario count', () => {
    const src = fs.readFileSync(path.join(TOOLS_PAGES_DIR, 'index.astro'), 'utf-8');

    for (const calc of ALL_SIX_CALCULATORS) {
      const ctaAnchorPattern = new RegExp(
        `<a\\b[^>]*data-testid="hub-open-${calc.id}"[^>]*data-tool-next-from="tools-hub"[^>]*data-tool-next-to="${calc.id}"[^>]*>`,
      );
      expect(src, `tools/index.astro CTA for ${calc.id}`).toMatch(ctaAnchorPattern);
    }

    expect(src).toMatch(
      /<a\b[^>]*data-testid="tools-open-scenarios"[^>]*data-tool-next-from="tools-hub"[^>]*data-tool-next-to="tool-scenarios"[^>]*>/,
    );

    // Scenario directory links & category calculator links carry tools-hub telemetry
    expect(src).toMatch(
      /<a\b[^>]*href=\{category\.primaryToolHref\}[^>]*data-tool-next-from="tools-hub"[^>]*data-tool-next-to=\{categoryToolId\}[^>]*>/,
    );
    expect(src).toMatch(
      /<a\b[^>]*data-tools-hub-scenario=\{scenario\.slug\}[^>]*data-tool-next-from="tools-hub"[^>]*data-tool-next-to=\{`scenario:\$\{scenario\.slug\}`\}[^>]*data-tool-scenario-slug=\{scenario\.slug\}[^>]*>/,
    );

    // #tools-faq section wires data-tool-briefing-from="tools-hub" + slug on every FAQ link
    const faqIdx = src.indexOf('id="tools-faq"');
    expect(faqIdx).toBeGreaterThan(-1);
    const faqSlice = src.slice(faqIdx);
    expect(faqSlice).toContain('data-tool-briefing-from="tools-hub"');
    expect(faqSlice).toContain('data-tool-briefing-slug={item.slug}');
    expect(faqSlice).toContain('data-tool-next-from="tools-hub"');
    expect(faqSlice).toContain('data-tool-next-to={extractToolIdFromHref(bucket.calculatorHref)}');

    // Dynamic scenario count (no stale hardcoded 12가지 / 16가지)
    expect(src).toContain('{publishedScenarios.length}');
    expect(src).not.toMatch(/\b12가지|\b16가지|12개 시나리오|16개 시나리오/);

    // Verify all FAQ bucket calculator hrefs resolve to known calculator IDs
    for (const bucket of TOOL_FAQ_BUCKETS) {
      expect(VALID_CALCULATOR_IDS.has(extractToolIdFromHref(bucket.calculatorHref))).toBe(true);
    }

    // 0 KB client JS & GEMINI.md hygiene
    expect(src).not.toMatch(/<script\b/i);
    expect(src).not.toMatch(/\bclient:/);
    expect(src).not.toContain('backdrop-blur');
    expect(src).not.toContain('rounded-2xl');
    expect(src).not.toMatch(/border-l-\[3px\]|border-l-4/);
  });

  it('renders #tools-scenarios and #tools-faq as default-collapsed native <details> accordions with accessible <summary> markup and polished ToolCompanionDiscovery clamping', () => {
    const src = fs.readFileSync(path.join(TOOLS_PAGES_DIR, 'index.astro'), 'utf-8');
    const scenariosStart = src.indexOf('id="tools-scenarios"');
    const faqStart = src.indexOf('id="tools-faq"');
    const bridgeStart = src.indexOf('data-testid="tools-research-bridge"');
    expect(scenariosStart).toBeGreaterThan(-1);
    expect(faqStart).toBeGreaterThan(scenariosStart);
    expect(bridgeStart).toBeGreaterThan(faqStart);

    const scenariosSlice = src.slice(scenariosStart, faqStart);
    const faqSlice = src.slice(faqStart, bridgeStart);

    // Both sections use native <details> without hardcoded open or exclusive name attributes
    for (const [label, slice, expectedAttr] of [
      ['#tools-scenarios', scenariosSlice, 'data-tools-scenario-category={category.id}'],
      ['#tools-faq', faqSlice, 'data-tools-faq-bucket={bucket.id}'],
    ] as const) {
      const detailsOpenTags = slice.match(/<details\b[^>]*>/g) ?? [];
      expect(detailsOpenTags.length, `${label} must render <details>`).toBeGreaterThan(0);
      expect(detailsOpenTags.join('\n'), `${label} binds category/bucket attribute on <details>`).toContain(
        expectedAttr,
      );
      for (const tag of detailsOpenTags) {
        expect(tag, `${label} <details> must be collapsed by default`).not.toMatch(
          /\bopen(?:\s*=|[\s>])/,
        );
        expect(tag, `${label} <details> must stay non-exclusive (no name attr)`).not.toMatch(
          /\bname\s*=/,
        );
      }

      const summaryBlocks = slice.match(/<summary\b[\s\S]*?<\/summary>/g) ?? [];
      expect(summaryBlocks.length, `${label} must render <summary>`).toBeGreaterThan(0);
      for (const summary of summaryBlocks) {
        expect(summary, `${label} <summary> must not contain headings`).not.toMatch(/<h[1-6]\b/i);
        expect(summary, `${label} <summary> must not nest interactive links`).not.toMatch(/<a\b/i);
        expect(summary, `${label} chevron SVG must be aria-hidden`).toContain('aria-hidden="true"');
        expect(summary, `${label} chevron rotates on group-open`).toContain('group-open:rotate-90');
      }
    }

    // All 20 published scenarios remain SSR-rendered inside #tools-scenarios <details> with intact funnel attrs
    expect(listPublishedScenarios()).toHaveLength(20);
    expect(SCENARIO_CATEGORIES).toHaveLength(5);
    expect(scenariosSlice).toContain('data-tools-hub-scenario={scenario.slug}');
    expect(scenariosSlice).toContain('href={scenario.canonicalPath}');
    expect(scenariosSlice).toContain('data-tool-next-from="tools-hub"');
    expect(scenariosSlice).toContain('data-tool-next-to={`scenario:${scenario.slug}`}');
    expect(scenariosSlice).toContain('data-tool-scenario-slug={scenario.slug}');
    expect(scenariosSlice).toContain('data-tool-next-to={categoryToolId}');

    // #tools-faq uses compact reading-time format with Hangul 분 outside font-mono-num
    expect(faqSlice).not.toContain('읽는 시간');
    expect(faqSlice).toContain('<span class="font-mono-num">{item.readingMinutes}</span>분');

    // ToolCompanionDiscovery applies balanced 2-line title clamping and 1-line summary clamping
    const companionSrc = fs.readFileSync(
      path.join(WEB_ROOT, 'src/components/tools/ToolCompanionDiscovery.astro'),
      'utf-8',
    );
    expect(companionSrc).toMatch(/<h3[^>]*line-clamp-2[^>]*text-balance[^>]*break-keep/);
    expect(companionSrc).toMatch(/<p[^>]*line-clamp-1[^>]*text-pretty/);
    expect(companionSrc).not.toMatch(/<script\b/i);
    expect(companionSrc).not.toContain('rounded-2xl');
  });

  it('wires /tools/scenarios/index.astro category headers, scenario deep links, and bottom calculator links with scenarios-hub telemetry', () => {
    const src = fs.readFileSync(path.join(TOOLS_PAGES_DIR, 'scenarios/index.astro'), 'utf-8');

    // Category header primary calculator link
    expect(src).toMatch(
      /<a\b[^>]*href=\{category\.primaryToolHref\}[^>]*data-tool-next-from="scenarios-hub"[^>]*data-tool-next-to=\{categoryToolId\}[^>]*>/,
    );

    // Scenario deep link ("조건 입력해 직접 계산") with dynamic toolId + scenario slug
    expect(src).toMatch(
      /<a\b[^>]*href=\{scenario\.calculatorHref\}[^>]*data-tool-next-from="scenarios-hub"[^>]*data-tool-next-to=\{scenarioToolId\}[^>]*data-tool-scenario-slug=\{scenario\.slug\}[^>]*>/,
    );

    // Scenario detail CTA ("계산표 보기") with scenario slug
    expect(src).toMatch(
      /<a\b[^>]*href=\{scenario\.canonicalPath\}[^>]*data-tool-next-from="scenarios-hub"[^>]*data-tool-next-to=\{`scenario:\$\{scenario\.slug\}`\}[^>]*data-tool-scenario-slug=\{scenario\.slug\}[^>]*>/,
    );

    // Bottom "직접 계산하기" calculator links
    const bottomNavIdx = src.indexOf('data-testid="scenarios-parent-calculators"');
    expect(bottomNavIdx).toBeGreaterThan(-1);
    const bottomNavSlice = src.slice(bottomNavIdx);
    expect(bottomNavSlice).toContain('data-tool-next-from="scenarios-hub"');
    expect(bottomNavSlice).toContain('data-tool-next-to={tool.id}');

    // Every scenario category & published scenario href maps to a valid 6-calculator toolId
    for (const category of SCENARIO_CATEGORIES) {
      expect(
        VALID_CALCULATOR_IDS.has(extractToolIdFromHref(category.primaryToolHref)),
        `category ${category.id}`,
      ).toBe(true);
    }
    const publishedScenarios = listPublishedScenarios();
    expect(publishedScenarios.length).toBeGreaterThanOrEqual(20);
    for (const scenario of publishedScenarios) {
      expect(
        VALID_CALCULATOR_IDS.has(extractToolIdFromHref(scenario.calculatorHref)),
        `scenario ${scenario.slug}`,
      ).toBe(true);
    }
    const calculatorCards = INTERACTIVE_HUB_CARDS.filter((card) => card.id !== 'investor-life');
    expect(calculatorCards.map((c) => c.id).sort()).toEqual(
      ALL_SIX_CALCULATORS.map((c) => c.id).sort(),
    );

    // 0 KB client JS & GEMINI.md hygiene
    expect(src).not.toMatch(/<script\b/i);
    expect(src).not.toMatch(/\bclient:/);
    expect(src).not.toContain('backdrop-blur');
    expect(src).not.toContain('rounded-2xl');
    expect(src).not.toMatch(/border-l-\[3px\]|border-l-4/);
  });

  it('delegates tools-hub, scenarios-hub, and 6/6 calculator FAQ clicks through BaseLayoutClientScripts without Q1 double-fire', () => {
    // 1. /tools hub clicks -> calculator CTA, /tools/scenarios CTA, #tools-faq briefing link
    const toolsHubEnv = mountBaseLayoutClickDelegation({ href: 'https://roundfolio.net/tools' });
    toolsHubEnv.click(
      createMockElement('a', {
        href: '/tools/us-etf-real-cost',
        'data-tool-next-from': 'tools-hub',
        'data-tool-next-to': 'us-etf-real-cost',
      }),
    );
    toolsHubEnv.click(
      createMockElement('a', {
        href: '/tools/scenarios',
        'data-tool-next-from': 'tools-hub',
        'data-tool-next-to': 'tool-scenarios',
      }),
    );
    toolsHubEnv.click(
      createMockElement('a', {
        href: '/briefings/us-stock-tax-year-end-2026-sell-deadline-t1',
        'data-tool-briefing-from': 'tools-hub',
        'data-tool-briefing-slug': 'us-stock-tax-year-end-2026-sell-deadline-t1',
      }),
    );

    expect(toolsHubEnv.gtagCalls).toEqual([
      ['event', 'tool_next_click', { from_tool: 'tools-hub', to_tool: 'us-etf-real-cost' }],
      ['event', 'tool_next_click', { from_tool: 'tools-hub', to_tool: 'tool-scenarios' }],
      [
        'event',
        'tool_briefing_click',
        { from_tool: 'tools-hub', briefing_slug: 'us-stock-tax-year-end-2026-sell-deadline-t1' },
      ],
    ]);

    // 2. /tools/scenarios hub clicks -> deep link with scenario_slug + category/bottom calculator links
    const scenariosHubEnv = mountBaseLayoutClickDelegation({
      href: 'https://roundfolio.net/tools/scenarios',
    });
    scenariosHubEnv.click(
      createMockElement('a', {
        href: '/tools/us-stock-tax?gain=1000&loss=300&tlh=1',
        'data-tool-next-from': 'scenarios-hub',
        'data-tool-next-to': 'us-stock-tax',
        'data-tool-scenario-slug': 'us-stock-tax-gain-10m',
      }),
    );
    scenariosHubEnv.click(
      createMockElement('a', {
        href: '/tools/productive-isa',
        'data-tool-next-from': 'scenarios-hub',
        'data-tool-next-to': 'productive-isa',
      }),
    );

    expect(scenariosHubEnv.gtagCalls).toEqual([
      [
        'event',
        'tool_next_click',
        {
          from_tool: 'scenarios-hub',
          to_tool: 'us-stock-tax',
          scenario_slug: 'us-stock-tax-gain-10m',
        },
      ],
      ['event', 'tool_next_click', { from_tool: 'scenarios-hub', to_tool: 'productive-isa' }],
    ]);

    // 3. Q1 calculators (us-etf-real-cost, productive-isa) emit pre-hydration and skip post-hydration (zero double-fire)
    for (const toolId of ['us-etf-real-cost', 'productive-isa'] as const) {
      const faqAnchor = createMockElement('a', {
        href: '/briefings/sample-etf-isa-guide',
        'data-tool-briefing-target': 'faq_briefing',
        'data-tool-briefing-from': toolId,
        'data-tool-briefing-slug': 'sample-etf-isa-guide',
      });

      const preHydration = mountBaseLayoutClickDelegation({
        href: `https://roundfolio.net/tools/${toolId}`,
      });
      preHydration.click(faqAnchor);
      expect(preHydration.gtagCalls).toEqual([
        [
          'event',
          'tool_briefing_click',
          { from_tool: toolId, briefing_slug: 'sample-etf-isa-guide' },
        ],
      ]);

      const postHydration = mountBaseLayoutClickDelegation({
        href: `https://roundfolio.net/tools/${toolId}`,
        q1BoundToolId: toolId,
      });
      postHydration.click(faqAnchor);
      expect(postHydration.gtagCalls).toEqual([]);
    }

    // 4. React calculators (us-stock-tax, tax-saving-accounts) emit tool_briefing_click cleanly
    for (const toolId of ['us-stock-tax', 'tax-saving-accounts'] as const) {
      const env = mountBaseLayoutClickDelegation({
        href: `https://roundfolio.net/tools/${toolId}`,
      });
      env.click(
        createMockElement('a', {
          href: '/briefings/sample-tax-guide',
          'data-tool-briefing-target': 'faq_briefing',
          'data-tool-briefing-from': toolId,
          'data-tool-briefing-slug': 'sample-tax-guide',
        }),
      );
      expect(env.gtagCalls).toEqual([
        [
          'event',
          'tool_briefing_click',
          { from_tool: toolId, briefing_slug: 'sample-tax-guide' },
        ],
      ]);
    }
  });
});
