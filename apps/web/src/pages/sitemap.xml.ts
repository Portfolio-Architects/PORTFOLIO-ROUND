import type { APIRoute } from 'astro';
import { isFeatureEnabled } from '@second-order/shared';
import { INVESTOR_LIFE_ARCHIVE_GUIDE } from '../data/investor-life/archive-guide.js';
import { TAX_SAVING_ACCOUNTS_GUIDE } from '../data/tools/tax-saving-accounts-guide.js';
import { US_STOCK_TAX_GUIDE } from '../data/tools/us-stock-tax-guide.js';
import { getDbFromLocals, loadSiteContext, setPublicCacheHeaders } from '../lib/db.js';

const POLICY_PAGES_UPDATED_AT = '2026-12-20';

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

  const briefingRows = briefingsRes.results ?? [];
  const columnRows = columnsRes.results ?? [];
  const policyLastmod = toIsoDate(POLICY_PAGES_UPDATED_AT);
  const usTaxLastmod = toIsoDate(US_STOCK_TAX_GUIDE.updatedAt);
  const accountsLastmod = toIsoDate(TAX_SAVING_ACCOUNTS_GUIDE.updatedAt);
  const toolsHubLastmod = maxIsoDate([usTaxLastmod, accountsLastmod, policyLastmod]);
  const investorLifeLastmod = toIsoDate(INVESTOR_LIFE_ARCHIVE_GUIDE.updatedAt);
  const latestContentLastmod =
    maxIsoDate([...briefingRows.map((r) => r.lastmod), ...columnRows.map((r) => r.lastmod)]) ??
    policyLastmod;

  const entries: Array<{ loc: string; lastmod?: string | null; priority: string }> = [
    { loc: `${siteOrigin}/`, lastmod: latestContentLastmod, priority: '1.0' },
    { loc: `${siteOrigin}/investor-life`, lastmod: investorLifeLastmod, priority: '0.9' },
    { loc: `${siteOrigin}/tools`, lastmod: toolsHubLastmod, priority: '0.9' },
    { loc: `${siteOrigin}/tools/us-stock-tax`, lastmod: usTaxLastmod, priority: '0.9' },
    { loc: `${siteOrigin}/tools/tax-saving-accounts`, lastmod: accountsLastmod, priority: '0.9' },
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

  for (const row of briefingRows) {
    entries.push({
      loc: `${siteOrigin}/briefings/${encodeURIComponent(row.slug)}`,
      lastmod: toIsoDate(row.lastmod),
      priority: '0.9',
    });
  }

  if (enableColumns) {
    for (const row of columnRows) {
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
