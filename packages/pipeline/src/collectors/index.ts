import { collectRssFeeds, type RssFeedConfig } from './rss.js';
import { collectFinnhubNews } from './finnhub.js';
import { collectSecEdgarFilings } from './sec-edgar.js';
import { collectOpenDartDisclosures } from './opendart.js';
import { deduplicateItems } from './dedupe.js';
import type { RawCollectedItem } from './types.js';

export * from './types.js';
export * from './dedupe.js';
export * from './rss.js';
export * from './finnhub.js';
export * from './sec-edgar.js';
export * from './opendart.js';

export interface Stage1Options {
  existingUrlHashes?: ReadonlySet<string>;
  rssFeeds?: readonly RssFeedConfig[];
  fetchFn?: typeof fetch;
  finnhubApiKey?: string;
  openDartApiKey?: string;
  secUserAgent?: string;
}

export interface Stage1Result {
  items: RawCollectedItem[];
  rawCount: number;
  duplicateCount: number;
  errors: string[];
}

export async function runStage1Collection(options: Stage1Options = {}): Promise<Stage1Result> {
  const [rss, finnhub, sec, dart] = await Promise.all([
    collectRssFeeds(options.rssFeeds, { fetchFn: options.fetchFn }),
    collectFinnhubNews({ apiKey: options.finnhubApiKey, fetchFn: options.fetchFn }),
    collectSecEdgarFilings({ userAgent: options.secUserAgent, fetchFn: options.fetchFn }),
    collectOpenDartDisclosures({ apiKey: options.openDartApiKey, fetchFn: options.fetchFn }),
  ]);

  const combined = [...rss.items, ...finnhub.items, ...sec.items, ...dart.items];
  const errors = [...rss.errors, ...finnhub.errors, ...sec.errors, ...dart.errors];
  const { unique, duplicateCount } = deduplicateItems(combined, options.existingUrlHashes);

  return {
    items: unique,
    rawCount: combined.length,
    duplicateCount,
    errors,
  };
}
