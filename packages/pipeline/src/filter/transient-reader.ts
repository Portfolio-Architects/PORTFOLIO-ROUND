import type { RawCollectedItem } from '../collectors/types.js';
import { RobotsChecker } from './robots.js';

export type TransientReadStatus =
  | 'extracted_in_memory'
  | 'robots_disallowed_fallback'
  | 'paywall_fallback'
  | 'http_blocked_fallback'
  | 'fetch_error_fallback';

/**
 * In-memory-only context passed to Stage 3 reasoning.
 * NEVER persisted to D1, R2, or local disk. Call dispose() immediately after Stage 3.
 */
export interface TransientArticleContext {
  item: RawCollectedItem;
  readStatus: TransientReadStatus;
  getTransientText(): string;
  dispose(): void;
}

const PAYWALL_PATTERNS: readonly RegExp[] = [
  /"isAccessibleForFree"\s*:\s*(false|"false"|"False")/i,
  /class=["'][^"']*(paywall|subscriber-only|metered-wall|regwall|premium-wall)[^"']*["']/i,
  /로그인\s*후\s*(전체|전문)\s*기사/,
  /유료\s*회원\s*전용/,
  /구독자\s*전용\s*기사/,
  /subscribe\s+to\s+(continue\s+reading|read\s+the\s+full)/i,
  /sign\s+in\s+to\s+continue\s+reading/i,
  /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*(noarchive|nosnippet)[^"']*["']/i,
];

export function detectPaywallOrRestrictedHtml(html: string): boolean {
  return PAYWALL_PATTERNS.some((pattern) => pattern.test(html));
}

export function extractReadableTextFromHtml(html: string, maxChars = 4500): string {
  // Remove non-article chrome blocks before extracting paragraphs
  let cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<aside[\s\S]*?<\/aside>/gi, ' ');

  const articleMatch = cleaned.match(/<article[\s\S]*?<\/article>/i);
  if (articleMatch) {
    cleaned = articleMatch[0];
  } else {
    const mainMatch = cleaned.match(/<main[\s\S]*?<\/main>/i);
    if (mainMatch) cleaned = mainMatch[0];
  }

  const paragraphs: string[] = [];
  const pRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;
  while ((match = pRegex.exec(cleaned)) !== null) {
    const text = (match[1] ?? '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length >= 25) {
      paragraphs.push(text);
    }
  }

  const joined = paragraphs.join('\n').trim();
  if (joined.length >= 120) {
    return joined.slice(0, maxChars);
  }

  // Fallback to stripped body text if markup did not use <p> tags
  return cleaned
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxChars);
}

function createTransientContext(
  item: RawCollectedItem,
  text: string,
  readStatus: TransientReadStatus,
): TransientArticleContext {
  let memoryBuffer: string | null = text;
  return {
    item,
    readStatus,
    getTransientText(): string {
      return memoryBuffer ?? '';
    },
    dispose(): void {
      memoryBuffer = null;
    },
  };
}

export async function readArticleTransiently(
  item: RawCollectedItem,
  options: {
    robotsChecker?: RobotsChecker;
    fetchFn?: typeof fetch;
    timeoutMs?: number;
    userAgent?: string;
  } = {},
): Promise<TransientArticleContext> {
  const fetchFn = options.fetchFn ?? fetch;
  const robots = options.robotsChecker ?? new RobotsChecker({ fetchFn });
  const timeoutMs = options.timeoutMs ?? 8_000;
  const userAgent =
    options.userAgent ?? 'SecondOrderRadarBot/1.0 (+https://secondorderradar.example/bot)';
  const fallbackText = `${item.title}\n${item.snippet}`.trim();

  // Check robots.txt on initial URL and on every redirect hop (never bypass robots.txt via 3xx redirect!)
  const MAX_REDIRECTS = 3;
  let currentUrl = item.url;

  try {
    let res: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const allowed = await robots.canFetch(currentUrl);
      if (!allowed) {
        return createTransientContext(item, fallbackText, 'robots_disallowed_fallback');
      }

      res = await fetchFn(currentUrl, {
        headers: {
          'User-Agent': userAgent,
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location || hop === MAX_REDIRECTS) {
          return createTransientContext(item, fallbackText, 'fetch_error_fallback');
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }
      break;
    }

    if (!res) {
      return createTransientContext(item, fallbackText, 'fetch_error_fallback');
    }

    if (res.status === 401 || res.status === 402 || res.status === 403 || res.status === 429) {
      return createTransientContext(item, fallbackText, 'http_blocked_fallback');
    }
    if (!res.ok) {
      return createTransientContext(item, fallbackText, 'fetch_error_fallback');
    }

    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    if (contentType && !contentType.includes('text/html') && !contentType.includes('text/plain')) {
      return createTransientContext(item, fallbackText, 'fetch_error_fallback');
    }

    const html = await res.text();
    if (detectPaywallOrRestrictedHtml(html)) {
      return createTransientContext(item, fallbackText, 'paywall_fallback');
    }

    const extracted = extractReadableTextFromHtml(html);
    if (extracted.length < 100) {
      return createTransientContext(item, fallbackText, 'fetch_error_fallback');
    }

    return createTransientContext(
      item,
      `${item.title}\n\n${extracted}`,
      'extracted_in_memory',
    );
  } catch {
    return createTransientContext(item, fallbackText, 'fetch_error_fallback');
  }
}
