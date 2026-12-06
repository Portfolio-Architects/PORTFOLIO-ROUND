import type { APIRoute } from 'astro';
import { isFeatureEnabled } from '@second-order/shared';
import { getDbFromLocals, loadSiteContext, setPublicCacheHeaders } from '../lib/db.js';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDate(raw?: string | null): string | null {
  if (!raw) return null;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

export const GET: APIRoute = async ({ locals, url }) => {
  const db = getDbFromLocals(locals);
  const siteOrigin = (locals.runtime?.env?.PUBLIC_SITE_URL || url.origin).replace(/\/$/, '');
  const { texts } = await loadSiteContext(db);

  const enableMap = isFeatureEnabled(texts, 'features.enable_map');
  const enableColumns = isFeatureEnabled(texts, 'features.enable_columns_tab');

  const [briefingsRes, columnsRes] = await Promise.all([
    db
      .prepare(`
        SELECT slug, COALESCE(updated_at, published_at) AS lastmod
        FROM briefings
        WHERE status = 'published'
        ORDER BY published_at DESC
        LIMIT 500
      `)
      .all<{ slug: string; lastmod: string | null }>(),
    enableColumns
      ? db
          .prepare(`
            SELECT slug, COALESCE(updated_at, published_at) AS lastmod
            FROM columns
            WHERE status = 'published'
            ORDER BY published_at DESC
            LIMIT 200
          `)
          .all<{ slug: string; lastmod: string | null }>()
      : Promise.resolve({ results: [] as Array<{ slug: string; lastmod: string | null }> }),
  ]);

  const entries: Array<{ loc: string; lastmod?: string | null; priority: string }> = [
    { loc: `${siteOrigin}/`, priority: '1.0' },
    { loc: `${siteOrigin}/investor-life`, priority: '0.9' },
    { loc: `${siteOrigin}/tools`, priority: '0.9' },
    { loc: `${siteOrigin}/tools/us-stock-tax`, priority: '0.9' },
    { loc: `${siteOrigin}/tools/tax-saving-accounts`, priority: '0.9' },
    { loc: `${siteOrigin}/research`, priority: '0.9' },
    { loc: `${siteOrigin}/about`, priority: '0.6' },
    { loc: `${siteOrigin}/privacy`, priority: '0.4' },
  ];

  if (enableMap) {
    entries.push({ loc: `${siteOrigin}/map`, priority: '0.7' });
  }
  if (enableColumns) {
    entries.push({ loc: `${siteOrigin}/columns`, priority: '0.7' });
  }

  for (const row of briefingsRes.results ?? []) {
    entries.push({
      loc: `${siteOrigin}/briefings/${encodeURIComponent(row.slug)}`,
      lastmod: toIsoDate(row.lastmod),
      priority: '0.9',
    });
  }

  if (enableColumns) {
    for (const row of columnsRes.results ?? []) {
      entries.push({
        loc: `${siteOrigin}/columns/${encodeURIComponent(row.slug)}`,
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
