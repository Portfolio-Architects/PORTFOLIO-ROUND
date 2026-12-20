import { describe, expect, it } from 'vitest';
import type { RawCollectedItem } from '../src/collectors/types.js';
import {
  detectPaywallOrRestrictedHtml,
  extractReadableTextFromHtml,
  isValidGeminiModelName,
  readResponseTextBounded,
  redactSecrets,
  rerankCandidatesWithGeminiLite,
  RobotsChecker,
  isPathAllowedByRobots,
  isSafePublicHttpUrl,
  parseRobotsTxt,
  readArticleTransiently,
  runStage2Prefilter,
  sanitizeHeaderToken,
  sliceUtf16Safe,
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

    let capturedUrl = '';
    let capturedApiKeyHeader: string | null = null;
    const mockOkFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedApiKeyHeader = new Headers(init?.headers).get('x-goog-api-key');
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"selectedIndices":[1]}' }] } }],
        }),
        { status: 200 },
      );
    };

    const reranked = await rerankCandidatesWithGeminiLite(base.passed, {
      geminiApiKey: 'test-key',
      fetchFn: mockOkFetch,
    });
    expect(reranked.usedLiteAi).toBe(true);
    expect(reranked.kept).toHaveLength(1);
    expect(reranked.kept[0]?.item.id).toBe(base.passed[1]?.item.id);
    // API key must travel in x-goog-api-key header, never ?key= query string (RSI Cycle 41)
    expect(capturedUrl).not.toContain('?key=');
    expect(capturedUrl).not.toContain('test-key');
    expect(capturedApiKeyHeader).toBe('test-key');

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

    // Pathological wildcard patterns stay linear-time (no ReDoS) and support $ end anchor (RSI Cycle 27)
    const hostileRobots = parseRobotsTxt(`
      User-agent: *
      Disallow: ${'/*a'.repeat(30)}$
      Disallow: /exact-end$
    `);
    const t0 = performance.now();
    expect(isPathAllowedByRobots(hostileRobots, `/${'a'.repeat(120)}b`, 'OtherBot')).toBe(true);
    expect(performance.now() - t0).toBeLessThan(100);
    expect(isPathAllowedByRobots(hostileRobots, '/exact-end', 'OtherBot')).toBe(false);
    expect(isPathAllowedByRobots(hostileRobots, '/exact-end/more', 'OtherBot')).toBe(true);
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

  it('blocks SSRF targets on initial URL and 3xx redirects to loopback, private, and cloud metadata IPs', async () => {
    expect(isSafePublicHttpUrl('https://www.cnbc.com/2026/story')).toBe(true);
    expect(isSafePublicHttpUrl('http://127.0.0.1/admin')).toBe(false);
    expect(isSafePublicHttpUrl('http://localhost:8787/api')).toBe(false);
    expect(isSafePublicHttpUrl('http://169.254.169.254/latest/meta-data/')).toBe(false);
    expect(isSafePublicHttpUrl('http://10.0.0.5/internal')).toBe(false);
    expect(isSafePublicHttpUrl('http://192.168.1.1/router')).toBe(false);
    expect(isSafePublicHttpUrl('http://[::1]/secret')).toBe(false);
    // WHATWG hex-normalized IPv4-mapped IPv6, full fe80::/10 link-local, NAT64, multicast (RSI Cycle 27)
    expect(isSafePublicHttpUrl('http://[::ffff:127.0.0.1]/admin')).toBe(false);
    expect(isSafePublicHttpUrl('http://[::ffff:10.0.0.5]/internal')).toBe(false);
    expect(isSafePublicHttpUrl('http://[::ffff:169.254.169.254]/latest/meta-data/')).toBe(false);
    expect(isSafePublicHttpUrl('http://[::ffff:192.168.1.1]/router')).toBe(false);
    expect(isSafePublicHttpUrl('http://[::ffff:172.16.0.1]/internal')).toBe(false);
    expect(isSafePublicHttpUrl('http://[fe90::1]/link-local')).toBe(false);
    expect(isSafePublicHttpUrl('http://[64:ff9b::127.0.0.1]/nat64')).toBe(false);
    expect(isSafePublicHttpUrl('http://224.0.0.1/multicast')).toBe(false);
    expect(isSafePublicHttpUrl('http://[::ffff:93.184.216.34]/public')).toBe(true);
    expect(isSafePublicHttpUrl('file:///etc/passwd')).toBe(false);
    expect(isSafePublicHttpUrl('https://user:pass@public.example.com/')).toBe(false);

    let privateHostFetched = false;
    const ssrfRedirectFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === 'https://outer.example.com/robots.txt') {
        return new Response('User-agent: *\nAllow: /\n', { status: 200 });
      }
      if (url === 'https://outer.example.com/redir-to-metadata') {
        return new Response(null, {
          status: 302,
          headers: { location: 'http://169.254.169.254/latest/meta-data/' },
        });
      }
      privateHostFetched = true;
      return new Response('SECRET_METADATA', { status: 200 });
    };

    const directBlocked = await readArticleTransiently(
      makeItem({ url: 'http://127.0.0.1:8787/internal', snippet: 'Safe fallback direct.' }),
      { robotsChecker: new RobotsChecker({ fetchFn: ssrfRedirectFetch }), fetchFn: ssrfRedirectFetch },
    );
    expect(directBlocked.readStatus).toBe('http_blocked_fallback');
    expect(privateHostFetched).toBe(false);

    const redirBlocked = await readArticleTransiently(
      makeItem({ url: 'https://outer.example.com/redir-to-metadata', snippet: 'Safe fallback redir.' }),
      { robotsChecker: new RobotsChecker({ fetchFn: ssrfRedirectFetch }), fetchFn: ssrfRedirectFetch },
    );
    expect(redirBlocked.readStatus).toBe('http_blocked_fallback');
    expect(privateHostFetched).toBe(false);
    expect(redirBlocked.getTransientText()).toContain('Safe fallback redir.');
  });

  it('closes trailing-dot hostname & IPv6 tunnel SSRF bypasses, blocks robots.txt redirect SSRF, cancels unused bodies, and hardens HTML extraction (RSI Cycle 49)', async () => {
    // Trailing-dot DNS root SSRF bypasses
    expect(isSafePublicHttpUrl('http://localhost./admin')).toBe(false);
    expect(isSafePublicHttpUrl('http://api.localhost./v1')).toBe(false);
    expect(isSafePublicHttpUrl('http://service.local./status')).toBe(false);
    expect(isSafePublicHttpUrl('http://metadata.google.internal./computeMetadata/v1/')).toBe(false);

    // IPv6 6to4, Teredo, discard, deprecated IPv4-compatible vs public global unicast
    expect(isSafePublicHttpUrl('http://[2002:7f00:0001::]/loopback')).toBe(false);
    expect(isSafePublicHttpUrl('http://[2001::1]/teredo')).toBe(false);
    expect(isSafePublicHttpUrl('http://[2001:0:4136:e378::1]/teredo')).toBe(false);
    expect(isSafePublicHttpUrl('http://[100::1]/discard')).toBe(false);
    expect(isSafePublicHttpUrl('http://[::127.0.0.1]/compat')).toBe(false);
    expect(isSafePublicHttpUrl('http://[::169.254.169.254]/compat-meta')).toBe(false);
    expect(isSafePublicHttpUrl('https://[2606:2800:220:1:248:1893:25c8:1946]/public')).toBe(true);

    // RobotsChecker must block private URLs directly AND block 3xx /robots.txt redirects to metadata IPs
    let metadataFetched = false;
    const robotsSsrfFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === 'https://evil-robots.example.com/robots.txt') {
        return new Response('redirecting', {
          status: 302,
          headers: { location: 'http://169.254.169.254/latest/meta-data/' },
        });
      }
      metadataFetched = true;
      return new Response('User-agent: *\nAllow: /\n', { status: 200 });
    };
    const checker = new RobotsChecker({ fetchFn: robotsSsrfFetch });
    expect(await checker.canFetch('http://127.0.0.1/secret')).toBe(false);
    expect(await checker.canFetch('https://evil-robots.example.com/story')).toBe(false);
    expect(metadataFetched).toBe(false);

    // readResponseTextBounded cancels stream on <=0 / NaN maxBytes and exact-boundary chunks
    let cancelledOnZero = false;
    const zeroRes = new Response(
      new ReadableStream({
        pull(controller) {
          controller.enqueue(new TextEncoder().encode('hello'));
        },
        cancel() {
          cancelledOnZero = true;
        },
      }),
    );
    expect(await readResponseTextBounded(zeroRes, 0)).toBe('');
    expect(cancelledOnZero).toBe(true);

    let cancelledOnExact = false;
    let chunksSent = 0;
    const exactRes = new Response(
      new ReadableStream({
        pull(controller) {
          chunksSent += 1;
          controller.enqueue(new TextEncoder().encode('12345'));
        },
        cancel() {
          cancelledOnExact = true;
        },
      }),
    );
    expect(await readResponseTextBounded(exactRes, 5)).toBe('12345');
    expect(cancelledOnExact).toBe(true);
    expect(chunksSent).toBe(1);

    // readArticleTransiently cancels unused bodies on non-HTML / 403 / 500 responses
    let cancelledNonHtml = false;
    const nonHtmlFetch: typeof fetch = async (input) => {
      if (String(input).endsWith('/robots.txt')) {
        return new Response('User-agent: *\nAllow: /\n', { status: 200 });
      }
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('%PDF-1.7 binary'));
          },
          cancel() {
            cancelledNonHtml = true;
          },
        }),
        { status: 200, headers: { 'content-type': 'application/pdf' } },
      );
    };
    const pdfCtx = await readArticleTransiently(
      makeItem({ url: 'https://docs.example.com/report.pdf', snippet: 'PDF fallback snippet.' }),
      { robotsChecker: new RobotsChecker({ fetchFn: nonHtmlFetch }), fetchFn: nonHtmlFetch },
    );
    expect(pdfCtx.readStatus).toBe('fetch_error_fallback');
    expect(cancelledNonHtml).toBe(true);

    // extractReadableTextFromHtml strips comments, handles quoted '>' attributes, and guards maxChars
    const extracted = extractReadableTextFromHtml(
      `<article><!-- hidden secret comment --><p><a title="margin > 50%">Memory prices rose sharply</a> across server OEMs this quarter due to tight HBM allocation.</p><p>Suppliers kept contract pricing power intact throughout the second half of the year.</p></article>`,
    );
    expect(extracted).not.toContain('hidden secret comment');
    expect(extracted).not.toContain('50%">');
    expect(extracted).toContain('Memory prices rose sharply');
    expect(extractReadableTextFromHtml('<p>hello</p>', 0)).toBe('');
    expect(extractReadableTextFromHtml('<p>hello</p>', Number.NaN)).toBe('');

    // runStage2Prefilter guards negative / NaN maxCandidates instead of negative Array.slice
    const items = [
      makeItem({
        id: 'p1',
        title: 'Server OEM margin squeeze deepens as HBM memory prices surge',
        snippet: 'Cost pressure strengthens pricing power for upstream semiconductor suppliers.',
      }),
      makeItem({
        id: 'p2',
        title: 'Power transformer shortage extends grid interconnection lead times',
        snippet: 'Utility backlog drives multi-year order growth across equipment vendors.',
      }),
    ];
    expect(runStage2Prefilter(items, { maxCandidates: -1 }).passed).toHaveLength(2);
    expect(runStage2Prefilter(items, { maxCandidates: Number.NaN }).passed).toHaveLength(2);
    expect(runStage2Prefilter(items, { maxCandidates: 0 }).passed).toHaveLength(0);
  });

  it('hardens SSRF single-label/control-char/IPv6-doc checks, unclosed HTML scripts, reversed robots meta, XHTML, and UTF-16 slicing (RSI Cycle 75)', async () => {
    // 1. Single-label internal hostnames, embedded control/whitespace chars, and IPv6 documentation prefix blocked
    expect(isSafePublicHttpUrl('http://metadata/computeMetadata/v1/')).toBe(false);
    expect(isSafePublicHttpUrl('http://redis:6379/')).toBe(false);
    expect(isSafePublicHttpUrl('https://example.com/\r\nX-Injected: 1')).toBe(false);
    expect(isSafePublicHttpUrl('https://example.com/a b')).toBe(false);
    expect(isSafePublicHttpUrl('http://[2001:db8::1]/doc')).toBe(false);

    // 2. Reversed <meta content="noarchive" name="robots"> paywall detection
    expect(
      detectPaywallOrRestrictedHtml(
        '<html><head><meta content="noarchive, nosnippet" name="robots"></head><body>Text</body></html>',
      ),
    ).toBe(true);

    // 3. Unclosed <script>/<style>/<!-- in truncated HTML never leaks code; &amp;lt; decodes once
    const truncatedHtml =
      '<article><p>Chip demand &amp;lt;outpaces&amp;gt; supply across advanced nodes while hyperscaler capex climbs steadily.</p>' +
      '<p>Lead times remain stretched for high-density memory modules into next year.</p>' +
      '<script>window.__SECRET__ = "leaked-js-payload';
    const extracted = extractReadableTextFromHtml(truncatedHtml, 500);
    expect(extracted).toContain('&lt;outpaces&gt;');
    expect(extracted).not.toContain('leaked-js-payload');

    // 4. Surrogate-pair safe UTF-16 slicing never leaves trailing lone high surrogate
    const emojiStr = `abc${'🚀'.repeat(3)}`; // length = 3 + 6 = 9
    expect(sliceUtf16Safe(emojiStr, 4)).toBe('abc');
    expect(sliceUtf16Safe(emojiStr, 5)).toBe('abc🚀');

    // 5. application/xhtml+xml is accepted matching the Accept header
    const xhtmlFetch: typeof fetch = async (input) => {
      if (String(input).endsWith('/robots.txt')) {
        return new Response('User-agent: *\nAllow: /\n', { status: 200 });
      }
      return new Response(
        `<html xmlns="http://www.w3.org/1999/xhtml"><body><article>
          <p>Server OEM gross margins came under pressure as DRAM contract prices surged across enterprise tiers.</p>
          <p>Upstream memory suppliers reported tighter allocation and stronger contract pricing power for Q4.</p>
        </article></body></html>`,
        { status: 200, headers: { 'content-type': 'application/xhtml+xml; charset=utf-8' } },
      );
    };
    const xhtmlCtx = await readArticleTransiently(
      makeItem({ url: 'https://xhtml.example.com/report' }),
      { robotsChecker: new RobotsChecker({ fetchFn: xhtmlFetch }), fetchFn: xhtmlFetch },
    );
    expect(xhtmlCtx.readStatus).toBe('extracted_in_memory');
    expect(xhtmlCtx.getTransientText()).toContain('stronger contract pricing power');
  });

  it('blocks IPv6 fe00::/8 site-local/reserved & overlong URLs, validates Gemini Lite models, sanitizes UA headers, and preserves UTF-16 pairs in bodyless responses (RSI Cycle 83)', async () => {
    // 1. IPv6 deprecated site-local (fec0::/10) & reserved (fe00::/9), overlong URLs, non-string guard
    expect(isSafePublicHttpUrl('http://[fec0::1]/site-local')).toBe(false);
    expect(isSafePublicHttpUrl('http://[fe00::1]/reserved')).toBe(false);
    expect(isSafePublicHttpUrl(`https://example.com/${'a'.repeat(2050)}`)).toBe(false);
    expect(isSafePublicHttpUrl(null as unknown as string)).toBe(false);

    // 2. Gemini model validation blocks path traversal (`..`, slashes, whitespace)
    expect(isValidGeminiModelName('gemini-2.5-flash')).toBe(true);
    expect(isValidGeminiModelName('..')).toBe(false);
    expect(isValidGeminiModelName('../models/evil')).toBe(false);
    expect(isValidGeminiModelName('gemini-2.5-flash?key=1')).toBe(false);

    // 3. rerankCandidatesWithGeminiLite falls back deterministically without fetching on invalid model name
    let liteCalled = false;
    const prefiltered = runStage2Prefilter([
      makeItem({
        id: 'lite-1',
        title: 'Server OEM margin squeeze deepens as HBM memory prices surge',
        snippet: 'Cost pressure strengthens pricing power for upstream semiconductor suppliers.',
      }),
    ]);
    const liteRes = await rerankCandidatesWithGeminiLite(prefiltered.passed, {
      geminiApiKey: 'test-gemini-key-12345',
      geminiLiteModel: '..',
      fetchFn: async () => {
        liteCalled = true;
        return new Response('{}', { status: 200 });
      },
    });
    expect(liteRes.usedLiteAi).toBe(false);
    expect(liteCalled).toBe(false);

    // 4. sanitizeHeaderToken & RobotsChecker fall back when UA contains CRLF control characters
    expect(sanitizeHeaderToken('BadUA\r\nX-Inject: 1', 'FallbackUA/1.0')).toBe('FallbackUA/1.0');
    let sentUa = '';
    const uaChecker = new RobotsChecker({
      userAgent: 'EvilBot\r\nX-Inject: 1',
      fetchFn: async (_input, init) => {
        sentUa = new Headers(init?.headers).get('User-Agent') ?? '';
        return new Response('User-agent: *\nAllow: /\n', { status: 200 });
      },
    });
    expect(await uaChecker.canFetch('https://safe-ua.example.com/news')).toBe(true);
    expect(sentUa).toContain('SecondOrderRadarBot/1.0');
    expect(sentUa).not.toContain('\r');

    // 5. readResponseTextBounded bodyless fallback does not split UTF-16 surrogate pairs
    const bodylessRes = {
      body: null,
      text: async () => 'abc🚀def',
    } as unknown as Response;
    expect(await readResponseTextBounded(bodylessRes, 4)).toBe('abc');
    expect(await readResponseTextBounded(bodylessRes, 5)).toBe('abc🚀');

    // 6. redactSecrets redacts Bearer headers and raw/URL-encoded secrets
    expect(
      redactSecrets('Authorization: Bearer secret-bearer raw=tok+en/1 enc=tok%2Ben%2F1', ['tok+en/1']),
    ).toBe('Authorization: Bearer *** raw=*** enc=***');

    // 7. RSI Cycle 96: locked streams return '', CR robots.txt splits cleanly, transient-reader sanitizes CRLF userAgent,
    //    redactSecrets handles lone surrogates, and non-string html/prefilter inputs fail safely
    const lockedRes = new Response('secret payload');
    const heldReader = lockedRes.body!.getReader();
    try {
      expect(await readResponseTextBounded(lockedRes, 1024)).toBe('');
    } finally {
      heldReader.releaseLock();
      await lockedRes.body?.cancel().catch(() => {});
    }

    const crRobots = parseRobotsTxt('User-agent: *\rDisallow: /private\rAllow: /public');
    expect(isPathAllowedByRobots(crRobots, '/private/a')).toBe(false);
    expect(isPathAllowedByRobots(crRobots, '/public/a')).toBe(true);
    expect(isPathAllowedByRobots(crRobots, null as unknown as string)).toBe(false);
    expect(parseRobotsTxt(null as unknown as string).groups.size).toBe(0);

    let readerSentUa = '';
    const readerFetch: typeof fetch = async (input, init) => {
      if (String(input).endsWith('/robots.txt')) {
        return new Response('User-agent: *\nAllow: /\n', { status: 200 });
      }
      readerSentUa = new Headers(init?.headers).get('User-Agent') ?? '';
      return new Response(
        '<html><body><article><p>Memory pricing power strengthens across upstream suppliers as server OEMs face sustained margin squeeze through next year.</p><p>High bandwidth memory allocation remains tight across all major hyperscaler server deployments.</p></article></body></html>',
        { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } },
      );
    };
    const readerCtx = await readArticleTransiently(
      makeItem({ url: 'https://clean-ua.example.com/article' }),
      {
        userAgent: 'EvilReader\r\nX-Inject: 1',
        robotsChecker: new RobotsChecker({ fetchFn: readerFetch }),
        fetchFn: readerFetch,
      },
    );
    expect(readerCtx.readStatus).toBe('extracted_in_memory');
    expect(readerSentUa).toContain('SecondOrderRadarBot/1.0');
    expect(readerSentUa).not.toContain('\r');

    expect(redactSecrets('token=abc\uD800def123', ['abc\uD800def123'])).toBe('token=***');
    expect(redactSecrets(null as unknown as string, ['secret-123'])).toBe('');
    expect(detectPaywallOrRestrictedHtml(null as unknown as string)).toBe(false);
    expect(extractReadableTextFromHtml(null as unknown as string)).toBe('');

    // 8. RSI Cycle 109: reject non-ASCII headers (undici ByteString guard), lone-surrogate public URLs,
    //    nullish robots/response/prefilter/reranker inputs
    expect(sanitizeHeaderToken('라운드봇/1.0', 'FallbackUA/1.0')).toBe('FallbackUA/1.0');
    expect(isSafePublicHttpUrl('https://example.com/\uD800path')).toBe(false);
    expect(await readResponseTextBounded(null as unknown as Response, 64)).toBe('');
    expect(isPathAllowedByRobots(null as unknown as ReturnType<typeof parseRobotsTxt>, '/a')).toBe(false);
    expect(runStage2Prefilter(null as unknown as []).passed).toEqual([]);
    expect(
      (await rerankCandidatesWithGeminiLite(null as unknown as [], { geminiApiKey: 'valid' })).kept,
    ).toEqual([]);
    let badKeyCalled = false;
    const nonAsciiLite = await rerankCandidatesWithGeminiLite(prefiltered.passed, {
      geminiApiKey: '키-non-ascii',
      fetchFn: async () => {
        badKeyCalled = true;
        return new Response('{}', { status: 200 });
      },
    });
    expect(badKeyCalled).toBe(false);
    expect(nonAsciiLite.usedLiteAi).toBe(false);
  });
});
