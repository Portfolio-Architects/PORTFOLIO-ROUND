import { XMLParser } from 'fast-xml-parser';
import type { SourceType } from '@second-order/shared';
import { readResponseTextBounded } from '../filter/robots.js';
import { isSafePublicHttpUrl, resolvePositiveTimeoutMs, sliceUtf16Safe } from '../filter/url-safety.js';
import type { CollectorInputItem, CollectorOutput } from './types.js';

const MAX_RSS_FEED_BYTES = 2 * 1024 * 1024;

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

function safeCodePoint(cp: number): string {
  if (
    !Number.isFinite(cp) ||
    cp <= 0 ||
    cp > 0x10ffff ||
    (cp >= 0xd800 && cp <= 0xdfff) ||
    (cp < 0x20 && cp !== 0x09 && cp !== 0x0a && cp !== 0x0d)
  ) {
    return '';
  }
  return String.fromCodePoint(cp);
}

const NAMED_HTML_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  quot: '"',
  apos: "'",
  lsquo: "'",
  rsquo: "'",
  ldquo: '"',
  rdquo: '"',
  mdash: '—',
  ndash: '–',
  hellip: '...',
  lt: '<',
  gt: '>',
  amp: '&',
};

function decodeHtmlEntities(input: string): string {
  return input.replace(
    /&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi,
    (match, hex: string | undefined, dec: string | undefined, named: string | undefined) => {
      if (hex !== undefined) return safeCodePoint(Number.parseInt(hex, 16));
      if (dec !== undefined) return safeCodePoint(Number.parseInt(dec, 10));
      if (named !== undefined) {
        const lower = named.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(NAMED_HTML_ENTITIES, lower)) {
          return NAMED_HTML_ENTITIES[lower]!;
        }
      }
      return match;
    },
  );
}

const QUOTE_AWARE_TAG_RE = /<(?:[^>"']|"[^"]*"|'[^']*')+>/g;

function stripHtmlTags(input: string): string {
  if (typeof input !== 'string' || !input) return '';
  const unescaped = decodeHtmlEntities(
    input
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<!--[\s\S]*$/g, ' ')
      .replace(/<script\b[\s\S]*?<\/script[^>]*>/gi, ' ')
      .replace(/<script\b[\s\S]*$/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style[^>]*>/gi, ' ')
      .replace(/<style\b[\s\S]*$/gi, ' ')
      .replace(QUOTE_AWARE_TAG_RE, ' '),
  );
  return unescaped
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<!--[\s\S]*$/g, ' ')
    .replace(/<script\b[\s\S]*?<\/script[^>]*>/gi, ' ')
    .replace(/<script\b[\s\S]*$/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style[^>]*>/gi, ' ')
    .replace(/<style\b[\s\S]*$/gi, ' ')
    .replace(/<\/?[a-z](?:[^>"']|"[^"]*"|'[^']*')*>/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const MIN_VALID_DATE_MS = Date.UTC(1970, 0, 1);
const MAX_VALID_DATE_MS = Date.UTC(2100, 0, 1);

function normalizeIsoDate(raw?: string): string {
  if (typeof raw !== 'string' || !raw.trim()) return new Date().toISOString();
  const parsed = new Date(raw.trim());
  const ms = parsed.getTime();
  if (Number.isNaN(ms) || ms < MIN_VALID_DATE_MS || ms > MAX_VALID_DATE_MS) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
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

function extractXmlLink(rawLink: unknown): string {
  if (typeof rawLink === 'string') return rawLink;
  if (Array.isArray(rawLink)) {
    let fallback = '';
    for (const candidate of rawLink) {
      if (typeof candidate === 'string' && candidate.trim()) {
        if (!fallback) fallback = candidate;
        continue;
      }
      if (candidate && typeof candidate === 'object') {
        const node = candidate as XmlLinkNode & XmlTextNode;
        const href =
          typeof node['@_href'] === 'string'
            ? node['@_href']
            : typeof node['#text'] === 'string'
              ? node['#text']
              : '';
        if (!href.trim()) continue;
        if (node['@_rel'] === 'alternate') return href;
        if (!fallback) fallback = href;
      }
    }
    return fallback;
  }
  if (rawLink && typeof rawLink === 'object') {
    const node = rawLink as XmlLinkNode & XmlTextNode;
    if (typeof node['@_href'] === 'string') return node['@_href'];
    if (typeof node['#text'] === 'string') return node['#text'];
  }
  return '';
}

function readXmlText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (value && typeof value === 'object') {
    const text = (value as XmlTextNode)['#text'];
    if (typeof text === 'string') return text;
    if (typeof text === 'number' && Number.isFinite(text)) return String(text);
  }
  return '';
}

export function parseRssOrAtomXml(
  xml: string,
  feed: Pick<RssFeedConfig, 'sourceType' | 'sourceName'>,
): CollectorInputItem[] {
  if (typeof xml !== 'string' || !xml.trim() || !feed || typeof feed !== 'object') return [];
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: true,
  });
  let doc: ParsedFeedDocument;
  try {
    const parsed = parser.parse(xml);
    if (!parsed || typeof parsed !== 'object') return [];
    doc = parsed as ParsedFeedDocument;
  } catch {
    return [];
  }
  const out: CollectorInputItem[] = [];

  // RSS 2.0
  const rssItems = doc?.rss?.channel?.item;
  if (rssItems) {
    const arr = Array.isArray(rssItems) ? rssItems : [rssItems];
    for (const entry of arr) {
      if (!entry || typeof entry !== 'object') continue;
      const link = extractXmlLink(entry.link);
      const title = stripHtmlTags(readXmlText(entry.title));
      const snippet = stripHtmlTags(readXmlText(entry.description ?? entry['content:encoded']));
      if (!link || !title || !isSafePublicHttpUrl(link)) continue;
      out.push({
        sourceType: feed.sourceType,
        sourceName: feed.sourceName,
        url: link.trim(),
        title,
        snippet: sliceUtf16Safe(snippet, 600),
        publishedAt: normalizeIsoDate(readXmlText(entry.pubDate ?? entry['dc:date'])),
      });
    }
    return out;
  }

  // Atom 1.0
  const atomEntries = doc?.feed?.entry;
  if (atomEntries) {
    const arr = Array.isArray(atomEntries) ? atomEntries : [atomEntries];
    for (const entry of arr) {
      if (!entry || typeof entry !== 'object') continue;
      const link = extractXmlLink(entry.link);
      const title = stripHtmlTags(readXmlText(entry.title));
      const snippet = stripHtmlTags(readXmlText(entry.summary ?? entry.content));
      if (!link || !title || !isSafePublicHttpUrl(link)) continue;
      out.push({
        sourceType: feed.sourceType,
        sourceName: feed.sourceName,
        url: link.trim(),
        title,
        snippet: sliceUtf16Safe(snippet, 600),
        publishedAt: normalizeIsoDate(readXmlText(entry.updated ?? entry.published)),
      });
    }
  }

  return out;
}

export async function collectRssFeeds(
  feeds: readonly RssFeedConfig[] = DEFAULT_RSS_FEEDS,
  options: { fetchFn?: typeof fetch; timeoutMs?: number; maxPerFeed?: number } = {},
): Promise<CollectorOutput> {
  if (!Array.isArray(feeds) || feeds.length === 0) {
    return { items: [], errors: [] };
  }
  const safeOptions = options && typeof options === 'object' ? options : {};
  const safeFeeds = feeds.filter((f): f is RssFeedConfig => Boolean(f && typeof f === 'object'));
  const fetchFn = safeOptions.fetchFn ?? fetch;
  const timeoutMs = resolvePositiveTimeoutMs(safeOptions.timeoutMs, 12_000);
  const rawMaxPerFeed = safeOptions.maxPerFeed;
  const maxPerFeed =
    typeof rawMaxPerFeed === 'number' && Number.isFinite(rawMaxPerFeed) && rawMaxPerFeed >= 0
      ? Math.floor(rawMaxPerFeed)
      : 25;

  const items: CollectorInputItem[] = [];
  const errors: string[] = [];
  const MAX_RSS_REDIRECTS = 3;

  const settled = await Promise.allSettled(
    safeFeeds.map(async (feed) => {
      let currentUrl = feed.url;
      let res: Response | null = null;
      for (let hop = 0; hop <= MAX_RSS_REDIRECTS; hop++) {
        if (!isSafePublicHttpUrl(currentUrl)) {
          throw new Error('Blocked unsafe RSS feed URL');
        }
        const nextRes = await fetchFn(currentUrl, {
          headers: {
            'User-Agent': 'SecondOrderRadarBot/1.0 (+https://secondorderradar.example/bot)',
            Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9',
          },
          redirect: 'manual',
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (nextRes.status >= 300 && nextRes.status < 400) {
          await nextRes.body?.cancel().catch(() => undefined);
          const location = nextRes.headers.get('location');
          if (!location || hop === MAX_RSS_REDIRECTS) {
            throw new Error(`HTTP ${nextRes.status} redirect limit exceeded`);
          }
          currentUrl = new URL(location, currentUrl).toString();
          continue;
        }
        res = nextRes;
        break;
      }
      if (!res) {
        throw new Error('No response from RSS feed');
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        throw new Error(`HTTP ${res.status}`);
      }
      const xml = await readResponseTextBounded(res, MAX_RSS_FEED_BYTES);
      return parseRssOrAtomXml(xml, feed).slice(0, maxPerFeed);
    }),
  );

  settled.forEach((result, idx) => {
    const feed = safeFeeds[idx]!;
    if (result.status === 'fulfilled') {
      items.push(...result.value);
    } else {
      errors.push(`RSS [${feed.sourceName}] failed: ${(result.reason as Error)?.message ?? String(result.reason)}`);
    }
  });

  return { items, errors };
}
