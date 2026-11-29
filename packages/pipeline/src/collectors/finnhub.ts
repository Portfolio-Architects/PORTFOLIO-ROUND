import type { CollectorInputItem, CollectorOutput } from './types.js';

interface FinnhubNewsEntry {
  headline?: string;
  summary?: string;
  source?: string;
  url?: string;
  datetime?: number;
}

export async function collectFinnhubNews(
  options: { apiKey?: string; fetchFn?: typeof fetch; timeoutMs?: number; maxItems?: number } = {},
): Promise<CollectorOutput> {
  const apiKey = options.apiKey ?? process.env.FINNHUB_API_KEY ?? '';
  if (!apiKey) {
    return {
      items: [],
      errors: ['Finnhub skipped: FINNHUB_API_KEY not configured'],
    };
  }

  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? 12_000;
  const maxItems = options.maxItems ?? 40;

  try {
    const url = `https://finnhub.io/api/v1/news?category=general&token=${encodeURIComponent(apiKey)}`;
    const res = await fetchFn(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      return { items: [], errors: [`Finnhub HTTP ${res.status}`] };
    }
    const payload = (await res.json()) as FinnhubNewsEntry[];
    if (!Array.isArray(payload)) {
      return { items: [], errors: ['Finnhub returned non-array payload'] };
    }

    const items: CollectorInputItem[] = [];
    for (const row of payload.slice(0, maxItems)) {
      if (!row.url || !row.headline) continue;
      items.push({
        sourceType: 'finnhub',
        sourceName: row.source ? `Finnhub / ${row.source}` : 'Finnhub',
        url: row.url.trim(),
        title: row.headline.trim(),
        snippet: (row.summary ?? '').trim().slice(0, 600),
        publishedAt: row.datetime ? new Date(row.datetime * 1000).toISOString() : new Date().toISOString(),
      });
    }
    return { items, errors: [] };
  } catch (err) {
    return {
      items: [],
      errors: [`Finnhub failed: ${(err as Error).message}`],
    };
  }
}
