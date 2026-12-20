import { readResponseTextBounded } from '../filter/robots.js';
import { resolvePositiveTimeoutMs, sanitizeHeaderToken } from '../filter/url-safety.js';
import { parseRssOrAtomXml } from './rss.js';
import type { CollectorInputItem, CollectorOutput } from './types.js';

const MAX_SEC_FEED_BYTES = 2 * 1024 * 1024;

const SEC_FILING_FEEDS = [
  {
    formType: '8-K',
    url: 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&owner=exclude&count=40&output=atom',
  },
  {
    formType: '10-Q',
    url: 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=10-Q&owner=exclude&count=40&output=atom',
  },
] as const;

export async function collectSecEdgarFilings(
  options: { userAgent?: string; fetchFn?: typeof fetch; timeoutMs?: number } = {},
): Promise<CollectorOutput> {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const fetchFn = safeOptions.fetchFn ?? fetch;
  const timeoutMs = resolvePositiveTimeoutMs(safeOptions.timeoutMs, 15_000);
  const userAgent = sanitizeHeaderToken(
    safeOptions.userAgent ?? process.env.SEC_USER_AGENT,
    'SecondOrderRadar/1.0 (contact@example.com)',
  );

  const items: CollectorInputItem[] = [];
  const errors: string[] = [];

  const settled = await Promise.allSettled(
    SEC_FILING_FEEDS.map(async (feed) => {
      const res = await fetchFn(feed.url, {
        headers: {
          'User-Agent': userAgent,
          Accept: 'application/atom+xml, application/xml, text/xml',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        throw new Error(`HTTP ${res.status}`);
      }
      const xml = await readResponseTextBounded(res, MAX_SEC_FEED_BYTES);
      return parseRssOrAtomXml(xml, {
        sourceType: 'us_rss',
        sourceName: `SEC EDGAR ${feed.formType}`,
      }).map((entry) => ({
        ...entry,
        sourceType: 'sec_edgar' as const,
      }));
    }),
  );

  settled.forEach((result, idx) => {
    const feed = SEC_FILING_FEEDS[idx]!;
    if (result.status === 'fulfilled') {
      items.push(...result.value);
    } else {
      errors.push(`SEC EDGAR [${feed.formType}] failed: ${(result.reason as Error)?.message ?? String(result.reason)}`);
    }
  });

  return { items, errors };
}
