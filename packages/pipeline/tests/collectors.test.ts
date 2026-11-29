import { describe, expect, it } from 'vitest';
import {
  canonicalizeUrl,
  collectFinnhubNews,
  collectOpenDartDisclosures,
  collectRssFeeds,
  collectSecEdgarFilings,
  deduplicateItems,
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
});
