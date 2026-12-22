import type { APIRoute } from 'astro';
import { isFeatureEnabled } from '@second-order/shared';
import {
  DIVIDEND_TAX_CARD_META,
  INVESTOR_LIFE_CARD_META,
  TAX_SAVING_ACCOUNTS_CARD_META,
  US_STOCK_TAX_CARD_META,
} from '../data/tools/tool-card-meta.js';
import {
  getDbFromLocals,
  loadSiteContext,
  resolveSiteOrigin,
  setNoStoreHeaders,
  setPublicCacheHeaders,
} from '../lib/db.js';
import { escapeXml } from '../lib/xml.js';

const POLICY_PAGES_UPDATED_AT = '2026-12-20';
const MAX_VALID_TIMESTAMP_MS = 4_102_444_800_000; // 2100-01-01T00:00:00Z

const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function isValidFeedSlug(slug: string): boolean {
  return (
    slug.length > 0 &&
    slug !== '.' &&
    slug !== '..' &&
    !/[\p{Cc}/\\]/u.test(slug) &&
    !LONE_SURROGATE_RE.test(slug)
  );
}

function toIsoDate(raw?: string | null): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_VALID_TIMESTAMP_MS) return null;
  return new Date(parsed).toISOString();
}

function maxIsoDate(dates: Array<string | null | undefined>): string | null {
  let latestMs = -Infinity;
  let latestIso: string | null = null;
  for (const raw of dates) {
    const iso = toIsoDate(raw);
    if (!iso) continue;
    const ms = Date.parse(iso);
    if (ms > latestMs) {
      latestMs = ms;
      latestIso = iso;
    }
  }
  return latestIso;
}

export const GET: APIRoute = async ({ locals, url }) => {
  const siteOrigin = resolveSiteOrigin(locals.runtime?.env?.PUBLIC_SITE_URL, url);
  let briefingRows: Array<{ slug: string; lastmod: string | null }>;
  let columnRows: Array<{ slug: string; lastmod: string | null }>;
  let enableMap: boolean;
  let enableColumns: boolean;

  try {
    const db = getDbFromLocals(locals);
    const [{ texts }, briefingsRes] = await Promise.all([
      loadSiteContext(db),
      db
        .prepare(`
          SELECT slug, COALESCE(updated_at, published_at) AS lastmod
          FROM briefings
          WHERE status = 'published'
          ORDER BY published_at DESC, slug ASC
          LIMIT 500
        `)
        .all<{ slug: string; lastmod: string | null }>(),
    ]);
    enableMap = isFeatureEnabled(texts, 'features.enable_map');
    enableColumns = isFeatureEnabled(texts, 'features.enable_columns_tab');

    const columnsRes = enableColumns
      ? await db
          .prepare(`
            SELECT slug, COALESCE(updated_at, published_at) AS lastmod
            FROM columns
            WHERE status = 'published'
            ORDER BY published_at DESC, slug ASC
            LIMIT 200
          `)
          .all<{ slug: string; lastmod: string | null }>()
      : { results: [] as Array<{ slug: string; lastmod: string | null }> };

    briefingRows = briefingsRes.results ?? [];
    columnRows = columnsRes.results ?? [];
  } catch (error) {
    console.error('[sitemap.xml] Failed to build sitemap:', error);
    const errHeaders = new Headers({
      'Content-Type': 'text/plain; charset=utf-8',
      'Retry-After': '60',
    });
    setNoStoreHeaders(errHeaders);
    return new Response('Sitemap temporarily unavailable', { status: 503, headers: errHeaders });
  }
  const policyLastmod = toIsoDate(POLICY_PAGES_UPDATED_AT);
  const usTaxLastmod = toIsoDate(US_STOCK_TAX_CARD_META.updatedAt);
  const accountsLastmod = toIsoDate(TAX_SAVING_ACCOUNTS_CARD_META.updatedAt);
  const dividendTaxLastmod = toIsoDate(DIVIDEND_TAX_CARD_META.updatedAt);
  const toolsHubLastmod = maxIsoDate([usTaxLastmod, accountsLastmod, dividendTaxLastmod, policyLastmod]);
  const investorLifeLastmod = toIsoDate(INVESTOR_LIFE_CARD_META.updatedAt);
  const latestContentLastmod =
    maxIsoDate([...briefingRows.map((r) => r.lastmod), ...columnRows.map((r) => r.lastmod)]) ??
    policyLastmod;

  const entries: Array<{ loc: string; lastmod?: string | null; priority: string }> = [
    { loc: `${siteOrigin}/`, lastmod: latestContentLastmod, priority: '1.0' },
    { loc: `${siteOrigin}/investor-life`, lastmod: investorLifeLastmod, priority: '0.9' },
    { loc: `${siteOrigin}/tools`, lastmod: toolsHubLastmod, priority: '0.9' },
    { loc: `${siteOrigin}/tools/us-stock-tax`, lastmod: usTaxLastmod, priority: '0.9' },
    { loc: `${siteOrigin}/tools/tax-saving-accounts`, lastmod: accountsLastmod, priority: '0.9' },
    { loc: `${siteOrigin}/tools/dividend-tax`, lastmod: dividendTaxLastmod, priority: '0.9' },
    { loc: `${siteOrigin}/research`, lastmod: latestContentLastmod, priority: '0.9' },
    { loc: `${siteOrigin}/about`, lastmod: policyLastmod, priority: '0.6' },
    { loc: `${siteOrigin}/privacy`, lastmod: policyLastmod, priority: '0.4' },
  ];

  if (enableMap) {
    entries.push({ loc: `${siteOrigin}/map`, lastmod: latestContentLastmod, priority: '0.7' });
  }
  if (enableColumns) {
    entries.push({ loc: `${siteOrigin}/columns`, lastmod: latestContentLastmod, priority: '0.7' });
  }

  const seenBriefingSlugs = new Set<string>();
  for (const row of briefingRows) {
    const slug = typeof row.slug === 'string' ? row.slug.trim() : '';
    if (!isValidFeedSlug(slug) || seenBriefingSlugs.has(slug)) continue;
    seenBriefingSlugs.add(slug);
    entries.push({
      loc: `${siteOrigin}/briefings/${encodeURIComponent(slug)}`,
      lastmod: toIsoDate(row.lastmod),
      priority: '0.9',
    });
  }

  if (enableColumns) {
    const seenColumnSlugs = new Set<string>();
    for (const row of columnRows) {
      const slug = typeof row.slug === 'string' ? row.slug.trim() : '';
      if (!isValidFeedSlug(slug) || seenColumnSlugs.has(slug)) continue;
      seenColumnSlugs.add(slug);
      entries.push({
        loc: `${siteOrigin}/columns/${encodeURIComponent(slug)}`,
        lastmod: toIsoDate(row.lastmod),
        priority: '0.8',
      });
    }
  }

  const urlsXml = entries
    .map((e) => {
      const lastmodTag = e.lastmod ? `<lastmod>${escapeXml(e.lastmod)}</lastmod>` : '';
      return `  <url><loc>${escapeXml(e.loc)}</loc>${lastmodTag}<priority>${e.priority}</priority></url>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;

  const headers = new Headers({ 'Content-Type': 'application/xml; charset=utf-8' });
  setPublicCacheHeaders(headers, { browserMaxAge: 0, edgeMaxAge: 600 });
  return new Response(xml, { status: 200, headers });
};
