import type { DbClient } from './db.js';

export interface CachePurgeEnv {
  PUBLIC_SITE_URL?: string;
  CLOUDFLARE_ZONE_ID?: string;
  CLOUDFLARE_CACHE_PURGE_TOKEN?: string;
}

export interface CachePurgeResult {
  purged: boolean;
  noop: boolean;
  urls: string[];
  error?: string;
}

/**
 * Purges public Cloudflare Zone edge cache immediately after admin publish/edit/text changes.
 * Safely no-ops in local development when Cloudflare Zone credentials are not configured.
 */
export async function purgeCloudflareCache(
  paths: readonly string[],
  env: CachePurgeEnv,
  fetchFn: typeof fetch = fetch,
): Promise<CachePurgeResult> {
  const baseUrl = (env.PUBLIC_SITE_URL || 'http://localhost:4321').replace(/\/$/, '');
  const uniqueUrls = Array.from(
    new Set(
      paths.map((p) => {
        if (p.startsWith('http://') || p.startsWith('https://')) return p;
        return `${baseUrl}${p.startsWith('/') ? p : `/${p}`}`;
      }),
    ),
  );

  const zoneId = env.CLOUDFLARE_ZONE_ID?.trim();
  const apiToken = env.CLOUDFLARE_CACHE_PURGE_TOKEN?.trim();

  if (!zoneId || !apiToken) {
    return {
      purged: false,
      noop: true,
      urls: uniqueUrls,
    };
  }

  try {
    // Cloudflare allows up to 30 URLs per purge_cache request
    const chunks: string[][] = [];
    for (let i = 0; i < uniqueUrls.length; i += 30) {
      chunks.push(uniqueUrls.slice(i, i + 30));
    }

    for (const files of chunks) {
      const res = await fetchFn(
        `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zoneId)}/purge_cache`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiToken}`,
          },
          body: JSON.stringify({ files }),
        },
      );

      if (!res.ok) {
        const body = await res.text();
        return {
          purged: false,
          noop: false,
          urls: uniqueUrls,
          error: `Cloudflare Cache Purge HTTP ${res.status}: ${body.slice(0, 200)}`,
        };
      }
    }

    return {
      purged: true,
      noop: false,
      urls: uniqueUrls,
    };
  } catch (err) {
    return {
      purged: false,
      noop: false,
      urls: uniqueUrls,
      error: (err as Error).message,
    };
  }
}

export function getCorePublicPaths(extraPaths: readonly string[] = []): string[] {
  return Array.from(
    new Set([
      '/',
      '/about',
      '/privacy',
      '/sitemap.xml',
      '/rss.xml',
      '/ads.txt',
      '/map',
      '/columns',
      ...extraPaths,
    ]),
  );
}

export async function collectCompanyDetailPaths(
  db: DbClient,
  companyIds: readonly string[],
): Promise<string[]> {
  const uniqueIds = Array.from(new Set(companyIds.filter(Boolean)));
  if (uniqueIds.length === 0) return [];
  const placeholders = uniqueIds.map(() => '?').join(', ');
  const res = await db
    .prepare(
      `SELECT market, ticker FROM companies WHERE entity_type = 'listed_stock' AND ticker IS NOT NULL AND id IN (${placeholders})`,
    )
    .bind(...uniqueIds)
    .all<{ market: string; ticker: string }>();

  return (res.results ?? []).map(
    (r) => `/companies/${r.market.toLowerCase()}/${encodeURIComponent(r.ticker)}`,
  );
}
