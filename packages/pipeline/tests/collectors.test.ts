import {
  buildLiteRerankPrompt,
  readArticleTransiently,
  redactSecrets,
  runStage2Prefilter,
} from '../src/filter/index.js';
import { describe, expect, it } from 'vitest';
import {
  canonicalizeUrl,
  collectFinnhubNews,
  collectOpenDartDisclosures,
  collectRssFeeds,
  collectSecEdgarFilings,
  computeTitleSimilarity,
  deduplicateItems,
  parseRssOrAtomXml,
  runStage1Collection,
} from '../src/collectors/index.js';

describe('Stage 1 collectors & deduplication', () => {
  it('canonicalizes URLs stripping tracking parameters and deduplicates repeated or near-identical items', () => {
    const a = canonicalizeUrl('https://Example.COM/news/story-1/?utm_source=twitter&fbclid=123#top');
    const b = canonicalizeUrl('https://example.com/news/story-1?gclid=999');
    expect(a).toBe('https://example.com/news/story-1');
    expect(b).toBe(a);

    const firstPass = deduplicateItems([
      {
        sourceType: 'us_rss',
        sourceName: 'CNBC',
        url: 'https://example.com/news/story-1?utm_medium=rss',
        title: 'Dell AI server margins squeezed by rising memory prices',
        snippet: 'Morgan Stanley warns on memory cost pressure.',
        publishedAt: '2026-11-28T00:00:00Z',
      },
      {
        sourceType: 'finnhub',
        sourceName: 'Finnhub',
        url: 'https://example.com/news/story-1?fbclid=xyz',
        title: 'Dell AI server margins squeezed by rising memory prices',
        snippet: 'Duplicate URL with different tracking params.',
        publishedAt: '2026-11-28T00:05:00Z',
      },
      {
        sourceType: 'us_rss',
        sourceName: 'MarketWatch',
        url: 'https://other-outlet.com/dell-memory-margins',
        title: 'Dell AI server margins squeezed by rising memory prices today',
        snippet: 'Near duplicate headline.',
        publishedAt: '2026-11-28T00:10:00Z',
      },
    ]);

    expect(firstPass.unique).toHaveLength(1);
    expect(firstPass.duplicateCount).toBe(2);

    // Second run with existing hashes must skip already-collected item
    const existing = new Set(firstPass.unique.map((u) => u.urlHash));
    const secondPass = deduplicateItems(
      [
        {
          sourceType: 'us_rss',
          sourceName: 'CNBC',
          url: 'https://example.com/news/story-1',
          title: 'Dell AI server margins squeezed by rising memory prices',
          snippet: 'Repeat run',
          publishedAt: '2026-11-28T00:00:00Z',
        },
      ],
      existing,
    );
    expect(secondPass.unique).toHaveLength(0);
    expect(secondPass.duplicateCount).toBe(1);
  });

  it('isolates individual RSS feed failures without aborting healthy feeds', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('broken')) {
        return new Response('Forbidden', { status: 403 });
      }
      return new Response(
        `<?xml version="1.0"?><rss version="2.0"><channel><item>
          <title>Transformer shortage delays AI data centers</title>
          <link>https://news.example.com/grid-transformer</link>
          <description>Lead times exceed 3 years.</description>
          <pubDate>Sat, 28 Nov 2026 01:00:00 GMT</pubDate>
        </item></channel></rss>`,
        { status: 200 },
      );
    };

    const res = await collectRssFeeds(
      [
        { sourceType: 'us_rss', sourceName: 'Broken Feed', url: 'https://broken.example.com/rss' },
        { sourceType: 'us_rss', sourceName: 'Healthy Feed', url: 'https://healthy.example.com/rss' },
      ],
      { fetchFn: mockFetch },
    );

    expect(res.items).toHaveLength(1);
    expect(res.items[0]?.title).toContain('Transformer shortage');
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]).toContain('Broken Feed');
  });

  it('decodes numeric/named HTML entities in RSS titles and drops unsafe non-HTTP links', () => {
    const parsed = parseRssOrAtomXml(
      `<?xml version="1.0"?><rss version="2.0"><channel>
        <item>
          <title>Nvidia&#8217;s &ldquo;AI&rdquo; Capex &mdash; Supplier&#x27;s Margin Shift</title>
          <link>https://news.example.com/nvidia-capex</link>
          <description><![CDATA[<p>Analysts note &lsquo;tight&rsquo; supply&hellip;</p>]]></description>
          <pubDate>Sat, 28 Nov 2026 01:00:00 GMT</pubDate>
        </item>
        <item>
          <title>Malicious link item</title>
          <link>javascript:alert(1)</link>
          <description>Should be ignored</description>
        </item>
      </channel></rss>`,
      { sourceType: 'us_rss', sourceName: 'Test RSS' },
    );

    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.title).toBe(`Nvidia’s "AI" Capex — Supplier's Margin Shift`);
    expect(parsed[0]?.snippet).toBe(`Analysts note 'tight' supply...`);
  });

  it('normalizes SEC EDGAR Atom, OpenDART high-signal disclosures, and Finnhub news', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('sec.gov')) {
        return new Response(
          `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry>
            <title>8-K - MICRON TECHNOLOGY INC (0000723125)</title>
            <link rel="alternate" href="https://www.sec.gov/Archives/edgar/data/723125/8k.htm"/>
            <summary>Item 1.01 Entry into a Material Definitive Agreement</summary>
            <updated>2026-11-28T02:00:00Z</updated>
          </entry></feed>`,
          { status: 200 },
        );
      }
      if (url.includes('opendart')) {
        return new Response(
          JSON.stringify({
            status: '000',
            list: [
              {
                corp_name: 'HD현대일렉트릭',
                stock_code: '267260',
                report_nm: '단일판매·공급계약체결(북미 초고압 변압기)',
                rcept_no: '20261128000123',
                rcept_dt: '20261128',
              },
              {
                corp_name: '잡다한회사',
                stock_code: '999999',
                report_nm: '임원·주요주주특정증권등소유상황보고서',
                rcept_no: '20261128000999',
                rcept_dt: '20261128',
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('finnhub')) {
        return new Response(
          JSON.stringify([
            {
              headline: 'US tariff hike on Chinese ESS batteries reshapes supply chain',
              summary: 'Non-China battery makers see renewed contract interest.',
              source: 'Reuters',
              url: 'https://reuters.com/battery-tariff-2026',
              datetime: 1795824000,
            },
          ]),
          { status: 200 },
        );
      }
      return new Response('', { status: 404 });
    };

    const sec = await collectSecEdgarFilings({ fetchFn: mockFetch });
    expect(sec.items.length).toBeGreaterThanOrEqual(1);
    expect(sec.items[0]?.sourceType).toBe('sec_edgar');

    const dart = await collectOpenDartDisclosures({ apiKey: 'test-key', fetchFn: mockFetch });
    expect(dart.items).toHaveLength(1);
    expect(dart.items[0]?.title).toContain('HD현대일렉트릭');

    const finnhub = await collectFinnhubNews({ apiKey: 'test-key', fetchFn: mockFetch });
    expect(finnhub.items).toHaveLength(1);

    const combined = await runStage1Collection({
      rssFeeds: [],
      fetchFn: mockFetch,
      finnhubApiKey: 'test-key',
      openDartApiKey: 'test-key',
    });
    expect(combined.items.length).toBeGreaterThanOrEqual(3);
  });

  it('rejects non-HTTP URLs in dedupe, strips double-encoded RSS tags, and guards malformed Finnhub/OpenDART dates (RSI Cycle 27)', async () => {
    expect(() => canonicalizeUrl('javascript:alert(1)')).toThrow();
    expect(() => canonicalizeUrl('file:///etc/passwd')).toThrow();
    expect(() => canonicalizeUrl('https://example.com/\r\nbad')).toThrow();

    const deduped = deduplicateItems([
      {
        sourceType: 'us_rss',
        sourceName: 'Test',
        url: 'javascript:alert(1)',
        title: 'Bad scheme item',
        snippet: 'Should be skipped',
        publishedAt: '2026-12-01T00:00:00Z',
      },
    ]);
    expect(deduped.unique).toHaveLength(0);
    expect(deduped.duplicateCount).toBe(1);

    // Double-encoded HTML entities and invalid surrogate numeric refs in RSS
    const rssParsed = parseRssOrAtomXml(
      `<?xml version="1.0"?><rss version="2.0"><channel><item>
        <title>Test &#55296; Title</title>
        <link>https://news.example.com/clean</link>
        <description>&lt;p&gt;Clean &lt;b&gt;summary&lt;/b&gt;&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;</description>
      </item></channel></rss>`,
      { sourceType: 'us_rss', sourceName: 'Test' },
    );
    expect(rssParsed).toHaveLength(1);
    expect(rssParsed[0]?.title).toBe('Test Title');
    expect(rssParsed[0]?.snippet).toBe('Clean summary');

    // Non-XML garbage returns [] without crashing
    expect(parseRssOrAtomXml('not xml at all <<<', { sourceType: 'us_rss', sourceName: 'Bad' })).toEqual([]);

    // Finnhub overflow datetime & javascript URL do not crash collection
    const finnhubRes = await collectFinnhubNews({
      apiKey: 'test',
      fetchFn: async () =>
        new Response(
          JSON.stringify([
            { headline: 'Bad scheme', url: 'javascript:alert(1)', datetime: 1795824000 },
            { headline: 'Overflow date story', url: 'https://example.com/ok', datetime: 1e18 },
            { headline: 'Millis date story', url: 'https://example.com/ms', datetime: 1795824000000 },
          ]),
          { status: 200 },
        ),
    });
    expect(finnhubRes.errors).toEqual([]);
    expect(finnhubRes.items).toHaveLength(2);
    expect(finnhubRes.items[1]?.publishedAt).toBe('2026-11-28T00:00:00.000Z');

    // OpenDART rejects invalid calendar dates cleanly and validates rcept_no digits
    const dartRes = await collectOpenDartDisclosures({
      apiKey: 'test',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            status: '000',
            list: [
              {
                corp_name: '테스트기업',
                stock_code: '005930',
                report_nm: '단일판매·공급계약체결',
                rcept_no: '20261220000123',
                rcept_dt: '20260231',
              },
              {
                corp_name: '악성접수번호',
                stock_code: '005930',
                report_nm: '단일판매·공급계약체결',
                rcept_no: '12345&evil=1',
                rcept_dt: '20261220',
              },
            ],
          }),
          { status: 200 },
        ),
    });
    expect(dartRes.items).toHaveLength(1);
    expect(dartRes.items[0]?.publishedAt).not.toContain('2026-02-31');
    expect(Number.isNaN(Date.parse(dartRes.items[0]!.publishedAt))).toBe(false);

    // Finnhub passes token via X-Finnhub-Token header instead of exposing ?token= in URLs (RSI Cycle 35)
    let finnhubUrl = '';
    let finnhubHeader: string | null = null;
    await collectFinnhubNews({
      apiKey: 'secret-finnhub-token',
      fetchFn: async (input, init) => {
        finnhubUrl = String(input);
        finnhubHeader = new Headers(init?.headers).get('X-Finnhub-Token');
        return new Response('[]', { status: 200 });
      },
    });
    expect(finnhubUrl).not.toContain('secret-finnhub-token');
    expect(finnhubUrl).not.toContain('token=');
    expect(finnhubHeader).toBe('secret-finnhub-token');
  });

  it('redacts OpenDART API keys on thrown URL errors, cancels error bodies, and guards malformed numeric options (RSI Cycle 49)', async () => {
    // OpenDART redacts crtfc_key in caught error messages & sanitizes invalid lookbackDays
    let capturedDartUrl = '';
    const errDart = await collectOpenDartDisclosures({
      apiKey: 'super-secret-dart-key-123',
      lookbackDays: Number.NaN,
      fetchFn: async (input) => {
        capturedDartUrl = String(input);
        throw new Error(`network failure for ${String(input)}`);
      },
    });
    expect(capturedDartUrl).toMatch(/bgn_de=\d{8}&end_de=\d{8}/);
    expect(errDart.errors[0]).not.toContain('super-secret-dart-key-123');
    expect(errDart.errors[0]).toContain('crtfc_key=***');

    // OpenDART cancels response body on HTTP error
    let dartErrBodyCancelled = false;
    const httpErrDart = await collectOpenDartDisclosures({
      apiKey: 'test-key',
      fetchFn: async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode('Internal Error'));
            },
            cancel() {
              dartErrBodyCancelled = true;
            },
          }),
          { status: 500 },
        ),
    });
    expect(httpErrDart.errors).toEqual(['OpenDART HTTP 500']);
    expect(dartErrBodyCancelled).toBe(true);

    // Finnhub guards negative / NaN maxItems (no JS negative slice bug) and honors 0
    const twoItemsFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify([
          { headline: 'First story', url: 'https://example.com/1', datetime: 1795824000 },
          { headline: 'Second story', url: 'https://example.com/2', datetime: 1795824060 },
        ]),
        { status: 200 },
      );
    expect((await collectFinnhubNews({ apiKey: 'k', fetchFn: twoItemsFetch, maxItems: -1 })).items).toHaveLength(2);
    expect((await collectFinnhubNews({ apiKey: 'k', fetchFn: twoItemsFetch, maxItems: Number.NaN })).items).toHaveLength(2);
    expect((await collectFinnhubNews({ apiKey: 'k', fetchFn: twoItemsFetch, maxItems: 0 })).items).toHaveLength(0);

    // RSS strips HTML comments & quoted '>' in attributes, preserves numeric XML titles, and guards negative maxPerFeed
    const rssXml = `<?xml version="1.0"?><rss version="2.0"><channel>
      <item>
        <title>2026</title>
        <link>https://news.example.com/numeric</link>
        <description><![CDATA[<!-- internal note --><a title="capex > $10B">Data center buildout</a> accelerates.]]></description>
      </item>
      <item>
        <title>Second Feed Entry</title>
        <link>https://news.example.com/second</link>
        <description>Clean description</description>
      </item>
    </channel></rss>`;
    const parsedRss = parseRssOrAtomXml(rssXml, { sourceType: 'us_rss', sourceName: 'Test' });
    expect(parsedRss).toHaveLength(2);
    expect(parsedRss[0]?.title).toBe('2026');
    expect(parsedRss[0]?.snippet).toBe('Data center buildout accelerates.');

    const rssFeedCfg = [{ sourceType: 'us_rss' as const, sourceName: 'Test', url: 'https://news.example.com/rss' }];
    const rssFetch: typeof fetch = async () => new Response(rssXml, { status: 200 });
    expect((await collectRssFeeds(rssFeedCfg, { fetchFn: rssFetch, maxPerFeed: -1 })).items).toHaveLength(2);
    expect((await collectRssFeeds(rssFeedCfg, { fetchFn: rssFetch, maxPerFeed: 0 })).items).toHaveLength(0);
  });

  it('blocks RSS SSRF feeds/redirects, strips trailing DNS dots & credential URLs, redacts API errors, and guards invalid timeoutMs (RSI Cycle 63)', async () => {
    // 1. canonicalizeUrl strips trailing DNS dots and rejects credential-embedded URLs
    expect(canonicalizeUrl('https://Example.COM./news/story-1/?utm_source=x')).toBe(
      'https://example.com/news/story-1',
    );
    expect(() => canonicalizeUrl('https://user:pass@example.com/news/story-1')).toThrow(/credentials/i);
    expect(() => canonicalizeUrl('https://.../news')).toThrow(/empty hostname/i);

    // 2. RSS parser drops credential-embedded links; collectRssFeeds blocks direct SSRF & 3xx metadata redirects + guards NaN/overflow timeoutMs
    const credParsed = parseRssOrAtomXml(
      `<?xml version="1.0"?><rss version="2.0"><channel>
        <item><title>Phish</title><link>https://admin:pw@news.example.com/phish</link></item>
        <item><title>Clean</title><link>https://news.example.com/clean</link></item>
      </channel></rss>`,
      { sourceType: 'us_rss', sourceName: 'Test' },
    );
    expect(credParsed).toHaveLength(1);
    expect(credParsed[0]?.url).toBe('https://news.example.com/clean');

    const fetchedUrls: string[] = [];
    const ssrfRssFetch: typeof fetch = async (input) => {
      const url = String(input);
      fetchedUrls.push(url);
      if (url === 'https://redir-rss.example.com/feed.xml') {
        return new Response('', {
          status: 302,
          headers: { location: 'http://169.254.169.254/latest/meta-data/' },
        });
      }
      if (url === 'https://safe-rss.example.com/feed.xml') {
        return new Response(
          `<?xml version="1.0"?><rss version="2.0"><channel><item>
            <title>Safe RSS item</title>
            <link>https://safe-rss.example.com/story</link>
          </item></channel></rss>`,
          { status: 200 },
        );
      }
      return new Response('should never be reached', { status: 200 });
    };

    const rssOut = await collectRssFeeds(
      [
        { sourceType: 'us_rss', sourceName: 'Direct Loopback', url: 'http://127.0.0.1:8787/rss' },
        { sourceType: 'us_rss', sourceName: 'Redirect Metadata', url: 'https://redir-rss.example.com/feed.xml' },
        { sourceType: 'us_rss', sourceName: 'Safe Feed', url: 'https://safe-rss.example.com/feed.xml' },
      ],
      { fetchFn: ssrfRssFetch, timeoutMs: Number.NaN },
    );
    expect(rssOut.items).toHaveLength(1);
    expect(rssOut.errors).toHaveLength(2);
    expect(fetchedUrls.some((u) => u.includes('127.0.0.1') || u.includes('169.254.169.254'))).toBe(false);

    // Overflow (>32-bit) and negative timeoutMs never crash AbortSignal.timeout across SEC / OpenDART / Finnhub
    const secRes = await collectSecEdgarFilings({
      timeoutMs: 1e15,
      userAgent: '   ',
      fetchFn: async () => new Response('<feed xmlns="http://www.w3.org/2005/Atom"></feed>', { status: 200 }),
    });
    expect(secRes.errors).toEqual([]);

    // Whitespace-only keys skip cleanly without outbound requests
    let outboundCalled = false;
    const neverFetch: typeof fetch = async () => {
      outboundCalled = true;
      return new Response('[]', { status: 200 });
    };
    expect((await collectOpenDartDisclosures({ apiKey: '   ', fetchFn: neverFetch })).errors[0]).toContain('skipped');
    expect((await collectFinnhubNews({ apiKey: ' \t ', fetchFn: neverFetch })).errors[0]).toContain('skipped');
    expect(outboundCalled).toBe(false);

    // OpenDART redacts echoed secret in API JSON error message & handles invalid timeoutMs
    const dartApiErr = await collectOpenDartDisclosures({
      apiKey: 'secret-dart-token-987654',
      timeoutMs: -100,
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            status: '010',
            message: 'Invalid key crtfc_key=secret-dart-token-987654 (raw: secret-dart-token-987654)',
          }),
          { status: 200 },
        ),
    });
    expect(dartApiErr.errors[0]).not.toContain('secret-dart-token-987654');
    expect(dartApiErr.errors[0]).toContain('crtfc_key=***');

    // Finnhub drops credential-embedded article URLs, redacts token= on errors, and handles NaN timeoutMs
    const finnhubCredRes = await collectFinnhubNews({
      apiKey: '  secret-finnhub-987654  ',
      timeoutMs: Number.NaN,
      fetchFn: async () =>
        new Response(
          JSON.stringify([
            { headline: 'Cred URL', url: 'https://user:pass@example.com/bad', datetime: 1795824000 },
            { headline: 'Good URL', url: 'https://example.com/good', datetime: 1795824000 },
          ]),
          { status: 200 },
        ),
    });
    expect(finnhubCredRes.items).toHaveLength(1);
    expect(finnhubCredRes.items[0]?.url).toBe('https://example.com/good');

    const finnhubErr = await collectFinnhubNews({
      apiKey: 'secret-finnhub-987654',
      timeoutMs: 0,
      fetchFn: async () => {
        throw new Error('Request failed for ?token=secret-finnhub-987654 (secret-finnhub-987654)');
      },
    });
    expect(finnhubErr.errors[0]).not.toContain('secret-finnhub-987654');
    expect(finnhubErr.errors[0]).toContain('token=***');
  });

  it('hardens RSS unclosed scripts/mixed links/out-of-range dates, Finnhub filter-before-cap & non-string rows, and OpenDART encoded key redaction (RSI Cycle 75)', async () => {
    // 1. RSS handles unclosed <script>/<!--, attribute-bearing <dc:date>, far-future date clamp, and mixed Atom link arrays
    const rssUnclosed = parseRssOrAtomXml(
      `<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
        <item>
          <title>Truncated script story</title>
          <link>https://news.example.com/unclosed</link>
          <description><![CDATA[<p>Memory &amp;lt;supply&amp;gt; tightens</p><script>evilUnclosed()]]></description>
          <dc:date type="iso">2500-01-01T00:00:00Z</dc:date>
        </item>
        <item>
          <title>Whitespace link</title>
          <link>https://news.example.com/has space</link>
        </item>
      </channel></rss>`,
      { sourceType: 'us_rss', sourceName: 'Test' },
    );
    expect(rssUnclosed).toHaveLength(1);
    expect(rssUnclosed[0]?.snippet).toBe('Memory &lt;supply&gt; tightens');
    expect(rssUnclosed[0]?.snippet).not.toContain('evilUnclosed');
    expect(new Date(rssUnclosed[0]!.publishedAt).getUTCFullYear()).toBeLessThanOrEqual(2100);

    const atomMixed = parseRssOrAtomXml(
      `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
        <entry>
          <title>Atom entry</title>
          <link rel="self" href="https://news.example.com/self"/>
          <link rel="alternate" href="https://news.example.com/alt"/>
          <updated type="w3c">2026-12-01T00:00:00Z</updated>
        </entry>
      </feed>`,
      { sourceType: 'us_rss', sourceName: 'Atom' },
    );
    expect(atomMixed).toHaveLength(1);
    expect(atomMixed[0]?.url).toBe('https://news.example.com/alt');
    expect(atomMixed[0]?.publishedAt).toBe('2026-12-01T00:00:00.000Z');

    // 2. Finnhub filters invalid/non-string rows BEFORE applying maxItems cap
    const finnhubFiltered = await collectFinnhubNews({
      apiKey: 'test-key',
      maxItems: 2,
      fetchFn: async () =>
        new Response(
          JSON.stringify([
            null,
            { headline: 12345, url: 'https://example.com/num' },
            { headline: '   ', url: 'https://example.com/blank' },
            { headline: 'Valid 1', url: 'https://example.com/1', summary: 999, source: false, datetime: 1795824000 },
            { headline: 'Valid 2', url: 'https://example.com/2', summary: 'Summary 2', source: 'Reuters', datetime: 1795824060 },
            { headline: 'Valid 3', url: 'https://example.com/3', datetime: 1795824120 },
          ]),
          { status: 200 },
        ),
    });
    expect(finnhubFiltered.errors).toEqual([]);
    expect(finnhubFiltered.items.map((i) => i.title)).toEqual(['Valid 1', 'Valid 2']);
    expect(finnhubFiltered.items[0]?.sourceName).toBe('Finnhub');

    // 3. OpenDART skips non-string rows cleanly and redacts URL-encoded secret keys
    const encodedKey = 'dart+key/12345=';
    const dartErr = await collectOpenDartDisclosures({
      apiKey: encodedKey,
      fetchFn: async () => {
        throw new Error(`request failed with encoded ${encodeURIComponent(encodedKey)}`);
      },
    });
    expect(dartErr.errors[0]).not.toContain(encodeURIComponent(encodedKey));
    expect(dartErr.errors[0]).not.toContain(encodedKey);
  });

  it('rejects private/loopback/metadata article URLs in RSS & Finnhub, sanitizes SEC UA headers, and clamps OpenDART dates (RSI Cycle 83)', async () => {
    // 1. RSS drops loopback, cloud metadata, and single-label internal article URLs
    const rssPrivate = parseRssOrAtomXml(
      `<?xml version="1.0"?><rss version="2.0"><channel>
        <item><title>Loopback</title><link>http://127.0.0.1:8787/internal</link></item>
        <item><title>Metadata</title><link>http://169.254.169.254/latest/meta-data/</link></item>
        <item><title>SingleLabel</title><link>http://redis:6379/dump</link></item>
        <item><title>Public</title><link>https://news.example.com/public-story</link></item>
      </channel></rss>`,
      { sourceType: 'us_rss', sourceName: 'Test' },
    );
    expect(rssPrivate.map((i) => i.url)).toEqual(['https://news.example.com/public-story']);

    // 2. Finnhub drops loopback/metadata/private article URLs
    const finnhubPrivate = await collectFinnhubNews({
      apiKey: 'test-key-123456',
      fetchFn: async () =>
        new Response(
          JSON.stringify([
            { headline: 'Metadata', url: 'http://169.254.169.254/latest/meta-data/', datetime: 1795824000 },
            { headline: 'Localhost', url: 'http://localhost:8787/admin', datetime: 1795824000 },
            { headline: 'Public', url: 'https://example.com/public', datetime: 1795824000 },
          ]),
          { status: 200 },
        ),
    });
    expect(finnhubPrivate.items.map((i) => i.url)).toEqual(['https://example.com/public']);

    // 3. SEC EDGAR falls back cleanly when SEC_USER_AGENT contains CRLF control chars
    let secUa = '';
    const secSafe = await collectSecEdgarFilings({
      userAgent: 'BadAgent\r\nX-Inject: 1',
      fetchFn: async (_input, init) => {
        secUa = new Headers(init?.headers).get('User-Agent') ?? '';
        return new Response('<feed xmlns="http://www.w3.org/2005/Atom"></feed>', { status: 200 });
      },
    });
    expect(secSafe.errors).toEqual([]);
    expect(secUa).toContain('SecondOrderRadar/1.0');
    expect(secUa).not.toContain('\r');

    // 4. OpenDART guards null JSON payload & clamps far-future rcept_dt
    const dartNull = await collectOpenDartDisclosures({
      apiKey: 'test-key-123456',
      fetchFn: async () => new Response('null', { status: 200 }),
    });
    expect(dartNull.errors[0]).toContain('malformed payload');

    const dartFarFuture = await collectOpenDartDisclosures({
      apiKey: 'test-key-123456',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            status: '000',
            list: [
              {
                corp_name: '테스트전자',
                stock_code: '005930',
                report_nm: '단일판매·공급계약체결',
                rcept_no: '20261220000999',
                rcept_dt: '99991231',
              },
            ],
          }),
          { status: 200 },
        ),
    });
    expect(dartFarFuture.items).toHaveLength(1);
    expect(new Date(dartFarFuture.items[0]!.publishedAt).getUTCFullYear()).toBeLessThanOrEqual(2100);
  });

  it('canonicalizes repeated query params deterministically, guards non-string inputs, and blocks CRLF Finnhub keys (RSI Cycle 96)', async () => {
    expect(canonicalizeUrl('https://example.com/news?tag=b&tag=a')).toBe(
      canonicalizeUrl('https://example.com/news?tag=a&tag=b'),
    );
    expect(() => canonicalizeUrl(null as unknown as string)).toThrow();
    expect(
      parseRssOrAtomXml(null as unknown as string, { sourceType: 'us_rss', sourceName: 'Null' }),
    ).toEqual([]);

    const dedupRes = deduplicateItems([
      {
        sourceType: 'us_rss',
        sourceName: null as unknown as string,
        url: 'https://example.com/malformed-title',
        title: null as unknown as string,
        snippet: 'x',
        publishedAt: '2026-12-20T00:00:00Z',
      },
      {
        sourceType: 'us_rss',
        sourceName: 'Feed',
        url: 'https://example.com/valid-story',
        title: 'Valid story',
        snippet: undefined as unknown as string,
        publishedAt: '',
      },
    ]);
    expect(dedupRes.unique).toHaveLength(1);
    expect(dedupRes.unique[0]?.title).toBe('Valid story');
    expect(dedupRes.duplicateCount).toBe(1);

    let finnhubFetched = false;
    const badKeyFinnhub = await collectFinnhubNews({
      apiKey: 'secret\r\nX-Inject: 1',
      fetchFn: async () => {
        finnhubFetched = true;
        return new Response('[]', { status: 200 });
      },
    });
    expect(finnhubFetched).toBe(false);
    expect(badKeyFinnhub.items).toEqual([]);

    // RSI Cycle 109: reject lone-surrogate URLs/OpenDART keys, guard non-string similarity & non-array feeds/items
    expect(() => canonicalizeUrl('https://example.com/\uD800bad')).toThrow();
    expect(computeTitleSimilarity(null as unknown as string, '제목')).toBe(0);
    expect(deduplicateItems(null as unknown as [])).toEqual({ unique: [], duplicateCount: 0 });
    expect(await collectRssFeeds(null as unknown as [])).toEqual({ items: [], errors: [] });
    let dartFetched = false;
    const badSurrogateDart = await collectOpenDartDisclosures({
      apiKey: 'dart-\uD800-key',
      fetchFn: async () => {
        dartFetched = true;
        return new Response('{}', { status: 200 });
      },
    });
    expect(dartFetched).toBe(false);
    expect(badSurrogateDart.errors[0]).toContain('skipped');
  });

  it('Cycle 117: Finnhub/OpenDART 비ASCII·공백 키 차단, nullish 옵션·피드, redactSecrets 비배열, transient-reader 및 prefilter 방어선을 검증한다', async () => {
    let fetched = false;
    const guardFetch: typeof fetch = async () => {
      fetched = true;
      return new Response('[]', { status: 200 });
    };

    const nonAsciiFinnhub = await collectFinnhubNews({
      apiKey: '한글키1234',
      fetchFn: guardFetch,
    });
    expect(nonAsciiFinnhub.items).toEqual([]);
    expect(nonAsciiFinnhub.errors[0]).toContain('skipped');

    const spaceDart = await collectOpenDartDisclosures({
      apiKey: 'bad key 1234',
      fetchFn: guardFetch,
    });
    expect(spaceDart.items).toEqual([]);
    expect(spaceDart.errors[0]).toContain('skipped');
    expect(fetched).toBe(false);

    expect(parseRssOrAtomXml('<rss/>', null as unknown as { sourceType: 'us_rss'; sourceName: string })).toEqual([]);
    expect(redactSecrets('Authorization: Bearer secret117', null as unknown as string[])).toBe(
      'Authorization: Bearer ***',
    );
    expect(runStage2Prefilter([], null as unknown as { maxCandidates?: number })).toEqual({
      passed: [],
      filteredOut: [],
    });
    expect(
      buildLiteRerankPrompt(null as unknown as [], 5, {
        tasteFeedback: {
          recentPublished: [null as unknown as { title: string }],
          recentArchived: [null as unknown as { title: string }],
        },
      }),
    ).toContain('[후보 목록]');

    const badItemCtx = await readArticleTransiently(
      null as unknown as Parameters<typeof readArticleTransiently>[0],
      null as unknown as Parameters<typeof readArticleTransiently>[1],
    );
    expect(badItemCtx.readStatus).toBe('http_blocked_fallback');
    expect(badItemCtx.getTransientText()).toBe('');
  });
});
