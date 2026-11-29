import { XMLParser } from 'fast-xml-parser';
import type { SourceType } from '@second-order/shared';
import type { CollectorInputItem, CollectorOutput } from './types.js';

export interface RssFeedConfig {
  sourceType: Extract<SourceType, 'us_rss' | 'kr_rss'>;
  sourceName: string;
  url: string;
}

export const DEFAULT_RSS_FEEDS: readonly RssFeedConfig[] = [
  // US public finance RSS feeds
  {
    sourceType: 'us_rss',
    sourceName: 'CNBC Markets',
    url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664',
  },
  {
    sourceType: 'us_rss',
    sourceName: 'CNBC Tech',
    url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910',
  },
  {
    sourceType: 'us_rss',
    sourceName: 'MarketWatch Top Stories',
    url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories',
  },
  {
    sourceType: 'us_rss',
    sourceName: 'CNBC Investing & Supply Chain',
    url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839069',
  },
  // KR public economy / securities RSS feeds
  {
    sourceType: 'kr_rss',
    sourceName: '한국경제 증권',
    url: 'https://www.hankyung.com/feed/finance',
  },
  {
    sourceType: 'kr_rss',
    sourceName: '한국경제 산업·IT',
    url: 'https://www.hankyung.com/feed/it',
  },
  {
    sourceType: 'kr_rss',
    sourceName: '매일경제 증권',
    url: 'https://www.mk.co.kr/rss/50200011/',
  },
  {
    sourceType: 'kr_rss',
    sourceName: '연합뉴스 경제',
    url: 'https://www.yna.co.kr/rss/economy.xml',
  },
];

function stripHtmlTags(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeIsoDate(raw?: string): string {
  if (!raw) return new Date().toISOString();
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

interface XmlLinkNode {
  '@_href'?: string;
  '@_rel'?: string;
}

interface XmlTextNode {
  '#text'?: string;
}

interface RssItemNode {
  link?: string | XmlLinkNode;
  title?: string | XmlTextNode;
  description?: string | XmlTextNode;
  'content:encoded'?: string | XmlTextNode;
  pubDate?: string;
  'dc:date'?: string;
}

interface AtomEntryNode {
  link?: string | XmlLinkNode | XmlLinkNode[];
  title?: string | XmlTextNode;
  summary?: string | XmlTextNode;
  content?: string | XmlTextNode;
  updated?: string;
  published?: string;
}

interface ParsedFeedDocument {
  rss?: { channel?: { item?: RssItemNode | RssItemNode[] } };
  feed?: { entry?: AtomEntryNode | AtomEntryNode[] };
}

function readXmlText(value: string | XmlTextNode | undefined): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') return String(value['#text'] ?? '');
  return '';
}

export function parseRssOrAtomXml(
  xml: string,
  feed: Pick<RssFeedConfig, 'sourceType' | 'sourceName'>,
): CollectorInputItem[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: true,
  });
  const doc = parser.parse(xml) as ParsedFeedDocument;
  const out: CollectorInputItem[] = [];

  // RSS 2.0
  const rssItems = doc?.rss?.channel?.item;
  if (rssItems) {
    const arr = Array.isArray(rssItems) ? rssItems : [rssItems];
    for (const entry of arr) {
      const link = typeof entry.link === 'string' ? entry.link : (entry.link?.['@_href'] ?? '');
      const title = stripHtmlTags(readXmlText(entry.title));
      const snippet = stripHtmlTags(readXmlText(entry.description ?? entry['content:encoded']));
      if (!link || !title) continue;
      out.push({
        sourceType: feed.sourceType,
        sourceName: feed.sourceName,
        url: link.trim(),
        title,
        snippet: snippet.slice(0, 600),
        publishedAt: normalizeIsoDate(entry.pubDate ?? entry['dc:date']),
      });
    }
    return out;
  }

  // Atom 1.0
  const atomEntries = doc?.feed?.entry;
  if (atomEntries) {
    const arr = Array.isArray(atomEntries) ? atomEntries : [atomEntries];
    for (const entry of arr) {
      let link = '';
      if (Array.isArray(entry.link)) {
        const alt = entry.link.find((l) => l['@_rel'] === 'alternate') ?? entry.link[0];
        link = alt?.['@_href'] ?? '';
      } else if (entry.link && typeof entry.link === 'object') {
        link = entry.link['@_href'] ?? '';
      } else if (typeof entry.link === 'string') {
        link = entry.link;
      }
      const title = stripHtmlTags(readXmlText(entry.title));
      const snippet = stripHtmlTags(readXmlText(entry.summary ?? entry.content));
      if (!link || !title) continue;
      out.push({
        sourceType: feed.sourceType,
        sourceName: feed.sourceName,
        url: link.trim(),
        title,
        snippet: snippet.slice(0, 600),
        publishedAt: normalizeIsoDate(entry.updated ?? entry.published),
      });
    }
  }

  return out;
}

export async function collectRssFeeds(
  feeds: readonly RssFeedConfig[] = DEFAULT_RSS_FEEDS,
  options: { fetchFn?: typeof fetch; timeoutMs?: number; maxPerFeed?: number } = {},
): Promise<CollectorOutput> {
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? 12_000;
  const maxPerFeed = options.maxPerFeed ?? 25;

  const items: CollectorInputItem[] = [];
  const errors: string[] = [];

  const settled = await Promise.allSettled(
    feeds.map(async (feed) => {
      const res = await fetchFn(feed.url, {
        headers: {
          'User-Agent': 'SecondOrderRadarBot/1.0 (+https://secondorderradar.example/bot)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const xml = await res.text();
      return parseRssOrAtomXml(xml, feed).slice(0, maxPerFeed);
    }),
  );

  settled.forEach((result, idx) => {
    const feed = feeds[idx]!;
    if (result.status === 'fulfilled') {
      items.push(...result.value);
    } else {
      errors.push(`RSS [${feed.sourceName}] failed: ${(result.reason as Error)?.message ?? String(result.reason)}`);
    }
  });

  return { items, errors };
}
