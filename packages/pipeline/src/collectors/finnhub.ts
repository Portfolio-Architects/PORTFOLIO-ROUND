import { readResponseTextBounded } from '../filter/robots.js';
import { isSafePublicHttpUrl, resolvePositiveTimeoutMs, sliceUtf16Safe } from '../filter/url-safety.js';
import type { CollectorInputItem, CollectorOutput } from './types.js';

const MAX_FINNHUB_BYTES = 4 * 1024 * 1024;

function redactFinnhubToken(message: string, apiKey = ''): string {
  if (typeof message !== 'string') return '';
  let out = message.replace(/(token=)[^&\s"']+/gi, '$1***');
  if (typeof apiKey === 'string' && apiKey.length >= 6) {
    out = out.split(apiKey).join('***');
    try {
      const encoded = encodeURIComponent(apiKey);
      if (encoded !== apiKey) {
        out = out.split(encoded).join('***');
      }
    } catch {
      // Skip URI encoding on malformed surrogate key
    }
  }
  return out;
}

interface FinnhubNewsEntry {
  headline?: string;
  summary?: string;
  source?: string;
  url?: string;
  datetime?: number;
}

const MAX_VALID_UNIX_SECONDS = 4_102_444_800; // 2100-01-01T00:00:00Z

function safeFinnhubTimestampIso(raw: unknown): string {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
    return new Date().toISOString();
  }
  const seconds = raw > 1e11 ? Math.floor(raw / 1000) : raw;
  if (seconds <= 0 || seconds > MAX_VALID_UNIX_SECONDS) {
    return new Date().toISOString();
  }
  return new Date(seconds * 1000).toISOString();
}

export async function collectFinnhubNews(
  options: { apiKey?: string; fetchFn?: typeof fetch; timeoutMs?: number; maxItems?: number } = {},
): Promise<CollectorOutput> {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const rawKey = safeOptions.apiKey ?? process.env.FINNHUB_API_KEY;
  const apiKey = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!apiKey || /[^\x21-\x7e]/.test(apiKey)) {
    return {
      items: [],
      errors: ['Finnhub skipped: FINNHUB_API_KEY not configured'],
    };
  }

  const fetchFn = safeOptions.fetchFn ?? fetch;
  const timeoutMs = resolvePositiveTimeoutMs(safeOptions.timeoutMs, 12_000);
  const rawMaxItems = safeOptions.maxItems;
  const maxItems =
    typeof rawMaxItems === 'number' && Number.isFinite(rawMaxItems) && rawMaxItems >= 0
      ? Math.floor(rawMaxItems)
      : 40;

  try {
    const url = 'https://finnhub.io/api/v1/news?category=general';
    const res = await fetchFn(url, {
      headers: {
        Accept: 'application/json',
        'X-Finnhub-Token': apiKey,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      return { items: [], errors: [`Finnhub HTTP ${res.status}`] };
    }
    const rawText = await readResponseTextBounded(res, MAX_FINNHUB_BYTES);
    const payload = JSON.parse(rawText) as FinnhubNewsEntry[];
    if (!Array.isArray(payload)) {
      return { items: [], errors: ['Finnhub returned non-array payload'] };
    }

    const items: CollectorInputItem[] = [];
    for (const row of payload) {
      if (items.length >= maxItems) break;
      if (!row || typeof row !== 'object') continue;
      if (typeof row.url !== 'string' || typeof row.headline !== 'string') continue;
      const title = row.headline.trim();
      if (!title || !isSafePublicHttpUrl(row.url)) continue;
      const source = typeof row.source === 'string' ? row.source.trim() : '';
      const summary = typeof row.summary === 'string' ? row.summary.trim() : '';
      items.push({
        sourceType: 'finnhub',
        sourceName: source ? `Finnhub / ${source}` : 'Finnhub',
        url: row.url.trim(),
        title,
        snippet: sliceUtf16Safe(summary, 600),
        publishedAt: safeFinnhubTimestampIso(row.datetime),
      });
    }
    return { items, errors: [] };
  } catch (err) {
    return {
      items: [],
      errors: [`Finnhub failed: ${redactFinnhubToken((err as Error)?.message ?? String(err), apiKey)}`],
    };
  }
}
