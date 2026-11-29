import { describe, expect, it } from 'vitest';
import type { RawCollectedItem } from '../src/collectors/types.js';
import {
  rerankCandidatesWithGeminiLite,
  RobotsChecker,
  isPathAllowedByRobots,
  parseRobotsTxt,
  readArticleTransiently,
  runStage2Prefilter,
} from '../src/filter/index.js';

function makeItem(overrides: Partial<RawCollectedItem>): RawCollectedItem {
  return {
    id: 'raw-1',
    urlHash: 'hash-1',
    sourceType: 'us_rss',
    sourceName: 'TestNews',
    url: 'https://public-news.example.com/articles/story-1',
    title: 'Sample headline',
    snippet: 'Sample RSS snippet summary.',
    publishedAt: '2026-11-28T00:00:00Z',
    ...overrides,
  };
}

describe('Stage 2 asymmetric pressure prefilter', () => {
  it('filters out market close recaps and passes cost pressure, bottleneck, capex, and regulation signals', () => {
    const items: RawCollectedItem[] = [
      makeItem({
        id: 'noise-1',
        title: '코스피 외국인 매도에 0.8% 하락 마감…오늘의 특징주',
        snippet: '장중 등락을 거듭하며 약보합 마감했다.',
      }),
      makeItem({
        id: 'noise-2',
        title: 'Dow closes up 200 points as Nasdaq finishes higher',
        snippet: 'Stocks making the biggest moves in premarket.',
      }),
      makeItem({
        id: 'sig-1',
        title: 'Morgan Stanley warns Dell AI server margin pressure from surging memory prices',
        snippet: 'Higher DRAM and HBM component costs squeeze OEM profitability.',
      }),
      makeItem({
        id: 'sig-2',
        sourceType: 'opendart',
        title: '[공시] HD현대일렉트릭(267260) — 단일판매·공급계약체결(북미 초고압 변압기)',
        snippet: '북미 전력망 납기 지연 속 대규모 설비 수주 계약.',
      }),
      makeItem({
        id: 'sig-3',
        title: 'US tightens tariff and export control on Chinese ESS batteries',
        snippet: 'Subsidy exclusion forces shift toward non-China supply chains.',
      }),
    ];

    const result = runStage2Prefilter(items, { maxCandidates: 10 });
    expect(result.passed.map((p) => p.item.id).sort()).toEqual(['sig-1', 'sig-2', 'sig-3']);
    expect(result.filteredOut.map((f) => f.item.id).sort()).toEqual(['noise-1', 'noise-2']);

    expect(result.passed.find((p) => p.item.id === 'sig-1')?.triggerPattern).toBe('cost_pressure');
    expect(result.passed.find((p) => p.item.id === 'sig-3')?.triggerPattern).toBe('regulation_shift');
  });

  it('supports optional Gemini Flash-Lite batch reranker and falls back gracefully on error', async () => {
    const base = runStage2Prefilter([
      makeItem({
        id: 'c1',
        title: 'AI data center liquid cooling bottleneck pushes server rack lead times higher',
        snippet: 'Power and cooling supply constraints tighten.',
      }),
      makeItem({
        id: 'c2',
        title: 'US tariff hike on Chinese ESS batteries accelerates non-China supply shift',
        snippet: 'Regulatory change reshapes battery supply chain.',
      }),
    ]);

    const mockOkFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"selectedIndices":[1]}' }] } }],
        }),
        { status: 200 },
      );

    const reranked = await rerankCandidatesWithGeminiLite(base.passed, {
      geminiApiKey: 'test-key',
      fetchFn: mockOkFetch,
    });
    expect(reranked.usedLiteAi).toBe(true);
    expect(reranked.kept).toHaveLength(1);
    expect(reranked.kept[0]?.item.id).toBe(base.passed[1]?.item.id);

    // Fallback cleanly on 429
    const fallback = await rerankCandidatesWithGeminiLite(base.passed, {
      geminiApiKey: 'test-key',
      fetchFn: async () => new Response('Quota exceeded', { status: 429 }),
    });
    expect(fallback.usedLiteAi).toBe(false);
    expect(fallback.kept).toHaveLength(2);
  });
});

describe('robots.txt compliance & transient in-memory article reader', () => {
  it('enforces Disallow/Allow precedence, wildcard rules, and longest product token specificity per RFC 9309', () => {
    const parsed = parseRobotsTxt(`
      User-agent: *
      Disallow: /private/
      Disallow: /news/*?paywall=
      Allow: /private/public-release

      User-agent: bot
      Disallow: /

      User-agent: SecondOrderRadarBot
      Allow: /
      Disallow: /blocked-for-radar/
    `);

    expect(isPathAllowedByRobots(parsed, '/articles/open-story', 'OtherBot')).toBe(true);
    expect(isPathAllowedByRobots(parsed, '/private/secret', 'OtherBot')).toBe(false);
    expect(isPathAllowedByRobots(parsed, '/private/public-release', 'OtherBot')).toBe(true);
    expect(isPathAllowedByRobots(parsed, '/news/story?paywall=1', 'OtherBot')).toBe(false);
    // "bot" substring must NOT override specific "SecondOrderRadarBot" block!
    expect(isPathAllowedByRobots(parsed, '/articles/open-story', 'SecondOrderRadarBot')).toBe(true);
    expect(isPathAllowedByRobots(parsed, '/blocked-for-radar/a', 'SecondOrderRadarBot')).toBe(false);
  });

  it('extracts public article text strictly in memory, disposes cleanly, and falls back on robots disallow / paywall / 403', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === 'https://open.example.com/robots.txt') {
        return new Response('User-agent: *\nAllow: /\nDisallow: /members-only/\n', { status: 200 });
      }
      if (url === 'https://open.example.com/articles/public-report') {
        return new Response(
          `<html><body><article>
            <p>Analysts warned that surging high-bandwidth memory prices are compressing server OEM gross margins across the industry.</p>
            <p>Supply remains constrained through next year, strengthening pricing power for top memory manufacturers in Korea and the United States.</p>
          </article></body></html>`,
          { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } },
        );
      }
      if (url === 'https://open.example.com/articles/paywalled') {
        return new Response(
          `<html><head><script type="application/ld+json">{"isAccessibleForFree": false}</script></head>
           <body><div class="paywall">Subscribe to continue reading this article.</div></body></html>`,
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }
      if (url === 'https://open.example.com/articles/forbidden') {
        return new Response('Forbidden', { status: 403 });
      }
      return new Response('', { status: 404 });
    };

    const checker = new RobotsChecker({ fetchFn: mockFetch });

    // 1. Allowed public article
    const okCtx = await readArticleTransiently(
      makeItem({ url: 'https://open.example.com/articles/public-report' }),
      { robotsChecker: checker, fetchFn: mockFetch },
    );
    expect(okCtx.readStatus).toBe('extracted_in_memory');
    expect(okCtx.getTransientText()).toContain('pricing power for top memory manufacturers');
    okCtx.dispose();
    expect(okCtx.getTransientText()).toBe(''); // Memory explicitly cleared after Stage 3

    // 2. Disallowed by robots.txt -> safe snippet fallback
    const disallowedCtx = await readArticleTransiently(
      makeItem({
        url: 'https://open.example.com/members-only/secret',
        snippet: 'Public RSS summary only.',
      }),
      { robotsChecker: checker, fetchFn: mockFetch },
    );
    expect(disallowedCtx.readStatus).toBe('robots_disallowed_fallback');
    expect(disallowedCtx.getTransientText()).toContain('Public RSS summary only.');

    // 3. Paywall detected -> safe snippet fallback
    const paywallCtx = await readArticleTransiently(
      makeItem({
        url: 'https://open.example.com/articles/paywalled',
        snippet: 'Fallback snippet for paywalled story.',
      }),
      { robotsChecker: checker, fetchFn: mockFetch },
    );
    expect(paywallCtx.readStatus).toBe('paywall_fallback');
    expect(paywallCtx.getTransientText()).toContain('Fallback snippet for paywalled story.');

    // 4. HTTP 403 -> safe snippet fallback
    const blockedCtx = await readArticleTransiently(
      makeItem({
        url: 'https://open.example.com/articles/forbidden',
        snippet: 'Fallback snippet for 403.',
      }),
      { robotsChecker: checker, fetchFn: mockFetch },
    );
    expect(blockedCtx.readStatus).toBe('http_blocked_fallback');
    expect(blockedCtx.getTransientText()).toContain('Fallback snippet for 403.');

    // 5. Redirect from allowed URL to robots-disallowed URL -> MUST NOT fetch disallowed target!
    let disallowedTargetFetched = false;
    const redirectFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === 'https://redir.example.com/robots.txt') {
        return new Response('User-agent: *\nDisallow: /subscriber-only/\n', { status: 200 });
      }
      if (url === 'https://redir.example.com/public-link') {
        return new Response(null, {
          status: 302,
          headers: { location: '/subscriber-only/secret-article' },
        });
      }
      if (url.includes('/subscriber-only/')) {
        disallowedTargetFetched = true;
        return new Response('<article><p>Secret paywalled content</p></article>', { status: 200 });
      }
      return new Response('', { status: 404 });
    };
    const redirCtx = await readArticleTransiently(
      makeItem({
        url: 'https://redir.example.com/public-link',
        snippet: 'Safe RSS summary on redirect disallow.',
      }),
      { robotsChecker: new RobotsChecker({ fetchFn: redirectFetch }), fetchFn: redirectFetch },
    );
    expect(redirCtx.readStatus).toBe('robots_disallowed_fallback');
    expect(disallowedTargetFetched).toBe(false);
    expect(redirCtx.getTransientText()).toContain('Safe RSS summary on redirect disallow.');
  });
});
