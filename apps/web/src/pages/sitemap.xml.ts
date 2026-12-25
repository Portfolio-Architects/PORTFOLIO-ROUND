import type { APIRoute } from 'astro';
import { isFeatureEnabled } from '@second-order/shared';
import {
  DEPENDENT_1M_CHECK_CARD_META,
  DIVIDEND_TAX_CARD_META,
  INVESTOR_LIFE_CARD_META,
  PRODUCTIVE_ISA_CARD_META,
  TAX_SAVING_ACCOUNTS_CARD_META,
  US_ETF_REAL_COST_CARD_META,
  US_STOCK_TAX_CARD_META,
} from '../data/tools/tool-card-meta.js';
import {
  getDbFromLocals,
  loadSiteContext,
  resolveSiteOrigin,
  setNoStoreHeaders,
  setPublicCacheHeaders,
} from '../lib/db.js';
import {
  getScenarioCatalogLastModified,
  listPublishedScenarios,
} from '../lib/scenarios/catalog.js';
import { resolveResearchSectorOgImage } from '../lib/share/og-meta.js';
import { escapeXml } from '../lib/xml.js';

const POLICY_PAGES_UPDATED_AT = '2026-12-25';
const MAX_VALID_TIMESTAMP_MS = 4_102_444_800_000; // 2100-01-01T00:00:00Z

const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const LONE_SURROGATE_GLOBAL_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

interface SitemapContentRow {
  slug: string;
  title?: string | null;
  sector_code?: string | null;
  cover_image_url?: string | null;
  lastmod: string | null;
}

interface SitemapImage {
  loc: string;
  title?: string;
}

interface SitemapEntry {
  loc: string;
  lastmod?: string | null;
  priority: string;
  image?: SitemapImage;
}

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

function toAbsoluteImageUrl(siteOrigin: string, rawPathOrUrl: string): string {
  if (/^https?:\/\//i.test(rawPathOrUrl)) return rawPathOrUrl;
  return `${siteOrigin}${rawPathOrUrl.startsWith('/') ? rawPathOrUrl : `/${rawPathOrUrl}`}`;
}

function sanitizeImageTitle(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw
    .replace(LONE_SURROGATE_GLOBAL_RE, '')
    .replace(/[\p{Cc}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned ? cleaned.slice(0, 140) : undefined;
}

export const GET: APIRoute = async ({ locals, url }) => {
  const siteOrigin = resolveSiteOrigin(locals.runtime?.env?.PUBLIC_SITE_URL, url);
  let briefingRows: SitemapContentRow[];
  let columnRows: SitemapContentRow[];
  let enableMap: boolean;
  let enableColumns: boolean;

  try {
    const db = getDbFromLocals(locals);
    const [{ texts }, briefingsRes] = await Promise.all([
      loadSiteContext(db),
      db
        .prepare(`
          SELECT slug, title, sector_code, cover_image_url, COALESCE(updated_at, published_at) AS lastmod
          FROM briefings
          WHERE status = 'published'
          ORDER BY published_at DESC, slug ASC
          LIMIT 500
        `)
        .all<SitemapContentRow>(),
    ]);
    enableMap = isFeatureEnabled(texts, 'features.enable_map');
    enableColumns = isFeatureEnabled(texts, 'features.enable_columns_tab');

    const columnsRes = enableColumns
      ? await db
          .prepare(`
            SELECT slug, title, sector_code, cover_image_url, COALESCE(updated_at, published_at) AS lastmod
            FROM columns
            WHERE status = 'published'
            ORDER BY published_at DESC, slug ASC
            LIMIT 200
          `)
          .all<SitemapContentRow>()
      : { results: [] as SitemapContentRow[] };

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
  const etfRealCostLastmod = toIsoDate(US_ETF_REAL_COST_CARD_META.updatedAt);
  const productiveIsaLastmod = toIsoDate(PRODUCTIVE_ISA_CARD_META.updatedAt);
  const dependent1mLastmod = toIsoDate(DEPENDENT_1M_CHECK_CARD_META.updatedAt);
  const scenariosLastmod = toIsoDate(getScenarioCatalogLastModified());
  const toolsHubLastmod = maxIsoDate([
    usTaxLastmod,
    accountsLastmod,
    dividendTaxLastmod,
    etfRealCostLastmod,
    productiveIsaLastmod,
    dependent1mLastmod,
    scenariosLastmod,
    policyLastmod,
  ]);
  const investorLifeLastmod = toIsoDate(INVESTOR_LIFE_CARD_META.updatedAt);
  const latestContentLastmod =
    maxIsoDate([
      ...briefingRows.map((r) => r.lastmod),
      ...columnRows.map((r) => r.lastmod),
      toolsHubLastmod,
    ]) ?? policyLastmod;

  const entries: SitemapEntry[] = [
    {
      loc: `${siteOrigin}/`,
      lastmod: latestContentLastmod,
      priority: '1.0',
      image: {
        loc: `${siteOrigin}/og/home.png`,
        title: '라운드 주식 절세 계산기와 미국 섹터 리서치',
      },
    },
    {
      loc: `${siteOrigin}/investor-life`,
      lastmod: investorLifeLastmod,
      priority: '0.9',
      image: {
        loc: `${siteOrigin}/og/investor-life.png`,
        title: INVESTOR_LIFE_CARD_META.title,
      },
    },
    {
      loc: `${siteOrigin}/tools`,
      lastmod: toolsHubLastmod,
      priority: '0.9',
      image: {
        loc: `${siteOrigin}/og/tools.png`,
        title: '라운드 투자 계산기',
      },
    },
    {
      loc: `${siteOrigin}/tools/us-stock-tax`,
      lastmod: usTaxLastmod,
      priority: '0.9',
      image: {
        loc: `${siteOrigin}/og/tools-us-stock-tax.png`,
        title: US_STOCK_TAX_CARD_META.title,
      },
    },
    {
      loc: `${siteOrigin}/tools/tax-saving-accounts`,
      lastmod: accountsLastmod,
      priority: '0.9',
      image: {
        loc: `${siteOrigin}/og/tools-tax-saving-accounts.png`,
        title: TAX_SAVING_ACCOUNTS_CARD_META.title,
      },
    },
    {
      loc: `${siteOrigin}/tools/dividend-tax`,
      lastmod: dividendTaxLastmod,
      priority: '0.9',
      image: {
        loc: `${siteOrigin}/og/tools-dividend-tax.png`,
        title: DIVIDEND_TAX_CARD_META.title,
      },
    },
    {
      loc: `${siteOrigin}/tools/us-etf-real-cost`,
      lastmod: etfRealCostLastmod,
      priority: '0.9',
      image: {
        loc: `${siteOrigin}/og/tools-tax-saving-accounts.png`,
        title: US_ETF_REAL_COST_CARD_META.title,
      },
    },
    {
      loc: `${siteOrigin}/tools/productive-isa`,
      lastmod: productiveIsaLastmod,
      priority: '0.9',
      image: {
        loc: `${siteOrigin}/og/tools-tax-saving-accounts.png`,
        title: PRODUCTIVE_ISA_CARD_META.title,
      },
    },
    {
      loc: `${siteOrigin}/tools/dependent-1m-check`,
      lastmod: dependent1mLastmod,
      priority: '0.9',
      image: {
        loc: `${siteOrigin}/og/tools-us-stock-tax.png`,
        title: DEPENDENT_1M_CHECK_CARD_META.title,
      },
    },
    {
      loc: `${siteOrigin}/tools/scenarios`,
      lastmod: scenariosLastmod,
      priority: '0.85',
      image: {
        loc: `${siteOrigin}/og/tools.png`,
        title: '라운드 상황별 세금 계좌 시나리오',
      },
    },
    ...listPublishedScenarios().map((scenario) => ({
      loc: `${siteOrigin}${scenario.canonicalPath}`,
      lastmod: toIsoDate(scenario.asOf) ?? scenariosLastmod,
      priority: '0.85',
      image: {
        loc: `${siteOrigin}/og/tools.png`,
        title: sanitizeImageTitle(scenario.title),
      },
    })),
    {
      loc: `${siteOrigin}/research`,
      lastmod: latestContentLastmod,
      priority: '0.9',
      image: {
        loc: `${siteOrigin}/og/research.png`,
        title: '라운드 리서치 노트',
      },
    },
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
    const imagePath = resolveResearchSectorOgImage(
      typeof row.sector_code === 'string' ? row.sector_code : null,
      typeof row.cover_image_url === 'string' ? row.cover_image_url : null,
    );
    entries.push({
      loc: `${siteOrigin}/briefings/${encodeURIComponent(slug)}`,
      lastmod: toIsoDate(row.lastmod),
      priority: '0.9',
      image: {
        loc: toAbsoluteImageUrl(siteOrigin, imagePath),
        title: sanitizeImageTitle(row.title),
      },
    });
  }

  if (enableColumns) {
    const seenColumnSlugs = new Set<string>();
    for (const row of columnRows) {
      const slug = typeof row.slug === 'string' ? row.slug.trim() : '';
      if (!isValidFeedSlug(slug) || seenColumnSlugs.has(slug)) continue;
      seenColumnSlugs.add(slug);
      const imagePath = resolveResearchSectorOgImage(
        typeof row.sector_code === 'string' ? row.sector_code : null,
        typeof row.cover_image_url === 'string' ? row.cover_image_url : null,
      );
      entries.push({
        loc: `${siteOrigin}/columns/${encodeURIComponent(slug)}`,
        lastmod: toIsoDate(row.lastmod),
        priority: '0.8',
        image: {
          loc: toAbsoluteImageUrl(siteOrigin, imagePath),
          title: sanitizeImageTitle(row.title),
        },
      });
    }
  }

  const urlsXml = entries
    .map((e) => {
      const lastmodTag = e.lastmod ? `<lastmod>${escapeXml(e.lastmod)}</lastmod>` : '';
      const imageTitleTag = e.image?.title
        ? `<image:title>${escapeXml(e.image.title)}</image:title>`
        : '';
      const imageTag = e.image
        ? `<image:image><image:loc>${escapeXml(e.image.loc)}</image:loc>${imageTitleTag}</image:image>`
        : '';
      return `  <url><loc>${escapeXml(e.loc)}</loc>${lastmodTag}<priority>${e.priority}</priority>${imageTag}</url>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urlsXml}\n</urlset>\n`;

  const headers = new Headers({ 'Content-Type': 'application/xml; charset=utf-8' });
  setPublicCacheHeaders(headers, { browserMaxAge: 0, edgeMaxAge: 600 });
  return new Response(xml, { status: 200, headers });
};
