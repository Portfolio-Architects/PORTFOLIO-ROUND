import type { RawCollectedItem } from '../collectors/types.js';
import { readResponseTextBounded, RobotsChecker } from './robots.js';
import {
  isSafePublicHttpUrl,
  resolvePositiveTimeoutMs,
  sanitizeHeaderToken,
  sliceUtf16Safe,
} from './url-safety.js';

export { isSafePublicHttpUrl };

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
  /<meta[^>]+content=["'][^"']*(noarchive|nosnippet)[^"']*["'][^>]+name=["']robots["']/i,
];

export function detectPaywallOrRestrictedHtml(html: string): boolean {
  if (typeof html !== 'string' || !html) return false;
  return PAYWALL_PATTERNS.some((pattern) => pattern.test(html));
}

const HTML_TAG_RE = /<(?:[^>"']|"[^"]*"|'[^']*')+>/g;

const BASIC_ENTITY_MAP: Record<string, string> = {
  nbsp: ' ',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  amp: '&',
};

function decodeBasicHtmlEntities(text: string): string {
  return text.replace(/&(nbsp|lt|gt|quot|apos|amp|#39);/gi, (match, key: string) => {
    const lower = key.toLowerCase();
    if (lower === '#39') return "'";
    return Object.prototype.hasOwnProperty.call(BASIC_ENTITY_MAP, lower)
      ? BASIC_ENTITY_MAP[lower]!
      : match;
  });
}

export function extractReadableTextFromHtml(html: string, maxChars = 4500): string {
  if (typeof html !== 'string' || !html || !Number.isFinite(maxChars) || maxChars <= 0) return '';
  const limit = Math.floor(maxChars);
  // Remove HTML comments and non-article chrome blocks (including unclosed trailing blocks on truncated HTML)
  let cleaned = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<!--[\s\S]*$/g, ' ')
    .replace(/<script\b[\s\S]*?<\/script[^>]*>/gi, ' ')
    .replace(/<script\b[\s\S]*$/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style[^>]*>/gi, ' ')
    .replace(/<style\b[\s\S]*$/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript[^>]*>/gi, ' ')
    .replace(/<noscript\b[\s\S]*$/gi, ' ')
    .replace(/<nav\b[\s\S]*?<\/nav[^>]*>/gi, ' ')
    .replace(/<footer\b[\s\S]*?<\/footer[^>]*>/gi, ' ')
    .replace(/<aside\b[\s\S]*?<\/aside[^>]*>/gi, ' ');

  const articleMatch = cleaned.match(/<article\b[\s\S]*?<\/article[^>]*>/i);
  if (articleMatch) {
    cleaned = articleMatch[0];
  } else {
    const mainMatch = cleaned.match(/<main\b[\s\S]*?<\/main[^>]*>/i);
    if (mainMatch) cleaned = mainMatch[0];
  }

  const paragraphs: string[] = [];
  const pRegex = /<p\b(?:[^>"']|"[^"]*"|'[^']*')*>([\s\S]*?)<\/p[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = pRegex.exec(cleaned)) !== null) {
    const text = decodeBasicHtmlEntities((match[1] ?? '').replace(HTML_TAG_RE, ' '))
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length >= 25) {
      paragraphs.push(text);
    }
  }

  const joined = paragraphs.join('\n').trim();
  if (joined.length >= 120) {
    return sliceUtf16Safe(joined, limit);
  }

  // Fallback to stripped body text if markup did not use <p> tags
  return sliceUtf16Safe(
    decodeBasicHtmlEntities(cleaned.replace(HTML_TAG_RE, ' '))
      .replace(/\s+/g, ' ')
      .trim(),
    limit,
  );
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
  const safeOptions = options && typeof options === 'object' ? options : {};
  const fetchFn = safeOptions.fetchFn ?? fetch;
  const robots = safeOptions.robotsChecker ?? new RobotsChecker({ fetchFn });
  const timeoutMs = resolvePositiveTimeoutMs(safeOptions.timeoutMs, 8_000);
  const userAgent = sanitizeHeaderToken(
    safeOptions.userAgent,
    'SecondOrderRadarBot/1.0 (+https://secondorderradar.example/bot)',
  );
  const safeTitle = typeof item?.title === 'string' ? item.title : '';
  const safeSnippet = typeof item?.snippet === 'string' ? item.snippet : '';
  const fallbackText = `${safeTitle}\n${safeSnippet}`.trim();
  if (!item || typeof item !== 'object' || typeof item.url !== 'string') {
    return createTransientContext(item, fallbackText, 'http_blocked_fallback');
  }

  // Check robots.txt on initial URL and on every redirect hop (never bypass robots.txt via 3xx redirect!)
  const MAX_REDIRECTS = 3;
  let currentUrl = item.url;

  try {
    let res: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isSafePublicHttpUrl(currentUrl)) {
        return createTransientContext(item, fallbackText, 'http_blocked_fallback');
      }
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
        await res.body?.cancel().catch(() => undefined);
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
      await res.body?.cancel().catch(() => undefined);
      return createTransientContext(item, fallbackText, 'http_blocked_fallback');
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      return createTransientContext(item, fallbackText, 'fetch_error_fallback');
    }

    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    if (
      contentType &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml+xml') &&
      !contentType.includes('text/plain')
    ) {
      await res.body?.cancel().catch(() => undefined);
      return createTransientContext(item, fallbackText, 'fetch_error_fallback');
    }

    const MAX_ARTICLE_BYTES = 2 * 1024 * 1024;
    const html = await readResponseTextBounded(res, MAX_ARTICLE_BYTES);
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
