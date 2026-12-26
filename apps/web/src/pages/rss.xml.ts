import type { APIRoute } from 'astro';
import { extractExcerpt } from '@second-order/shared';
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
  getScenarioCategoryMeta,
  listPublishedScenarios,
} from '../lib/scenarios/catalog.js';
import { resolveResearchSectorOgImage, resolveToolOgImage } from '../lib/share/og-meta.js';
import { escapeXml } from '../lib/xml.js';

const FALLBACK_BUILD_ISO = '2026-12-20T00:00:00.000Z';
const MAX_VALID_TIMESTAMP_MS = 4_102_444_800_000; // 2100-01-01T00:00:00Z

const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

interface RssFeedEntry {
  title: string;
  link: string;
  pubDateMs: number;
  pubDateRfc: string;
  category: string;
  description: string;
  imageUrl: string;
  imageType: string;
}

function isValidRssSlug(slug: string): boolean {
  return (
    slug.length > 0 &&
    slug !== '.' &&
    slug !== '..' &&
    !/[\p{Cc}/\\]/u.test(slug) &&
    !LONE_SURROGATE_RE.test(slug)
  );
}

function resolveSafeTimestampMs(iso?: string | null, fallbackIso = FALLBACK_BUILD_ISO): number {
  const ms = iso ? Date.parse(iso) : NaN;
  if (Number.isFinite(ms) && ms >= 0 && ms <= MAX_VALID_TIMESTAMP_MS) {
    return ms;
  }
  const fallbackMs = Date.parse(fallbackIso);
  return Number.isFinite(fallbackMs) ? fallbackMs : Date.parse(FALLBACK_BUILD_ISO);
}

function detectImageMimeType(url: string): string {
  const clean = (url.split(/[?#]/)[0] ?? '').toLowerCase();
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  return 'image/png';
}

function toAbsoluteImageUrl(siteOrigin: string, rawPathOrUrl: string): string {
  if (/^https?:\/\//i.test(rawPathOrUrl)) return rawPathOrUrl;
  return `${siteOrigin}${rawPathOrUrl.startsWith('/') ? rawPathOrUrl : `/${rawPathOrUrl}`}`;
}

export const GET: APIRoute = async ({ locals, url }) => {
  const siteOrigin = resolveSiteOrigin(locals.runtime?.env?.PUBLIC_SITE_URL, url);

  let texts: Awaited<ReturnType<typeof loadSiteContext>>['texts'];
  let sectors: Awaited<ReturnType<typeof loadSiteContext>>['sectors'];
  let rows: Array<Record<string, unknown>>;
  try {
    const db = getDbFromLocals(locals);
    const [siteCtx, briefingsRes] = await Promise.all([
      loadSiteContext(db),
      db
        .prepare(`
          SELECT slug, title, summary, body_markdown, second_order_impact, surface_news,
                 sector_code, cover_image_url, published_at
          FROM briefings
          WHERE status = 'published'
          ORDER BY published_at DESC, slug ASC
          LIMIT 100
        `)
        .all<Record<string, unknown>>(),
    ]);
    texts = siteCtx.texts;
    sectors = siteCtx.sectors;
    rows = briefingsRes.results ?? [];
  } catch (error) {
    console.error('[rss.xml] Failed to build RSS feed:', error);
    const errHeaders = new Headers({
      'Content-Type': 'text/plain; charset=utf-8',
      'Retry-After': '60',
    });
    setNoStoreHeaders(errHeaders);
    return new Response('RSS feed temporarily unavailable', { status: 503, headers: errHeaders });
  }

  const sectorLabels = new Map(sectors.map((s) => [s.code, s.displayLabel]));
  const brandName = texts['brand.name'] || '라운드';
  const brandSubtitle = texts['brand.subtitle'] || '시장 흐름부터 절세까지 한곳에서';

  const entries: RssFeedEntry[] = [];
  const seenRssSlugs = new Set<string>();
  for (const row of rows) {
    const slug = String(row.slug ?? '').trim();
    if (!isValidRssSlug(slug) || seenRssSlugs.has(slug)) continue;
    seenRssSlugs.add(slug);
    const link = `${siteOrigin}/briefings/${encodeURIComponent(slug)}`;
    const title = String(row.title ?? '');
    const description = extractExcerpt(
      String(row.summary ?? ''),
      String(row.body_markdown ?? ''),
      String(row.second_order_impact || row.surface_news || ''),
      360,
    );
    const rawSector = typeof row.sector_code === 'string' ? row.sector_code.trim() : '';
    const category =
      sectorLabels.get(rawSector as never) ??
      (rawSector || sectorLabels.get('other' as never) || '절세·자산관리');
    const pubDateMs = resolveSafeTimestampMs(row.published_at ? String(row.published_at) : null);
    const ogPath = resolveResearchSectorOgImage(
      rawSector,
      typeof row.cover_image_url === 'string' ? row.cover_image_url : null,
    );
    const imageUrl = toAbsoluteImageUrl(siteOrigin, ogPath);

    entries.push({
      title,
      link,
      pubDateMs,
      pubDateRfc: new Date(pubDateMs).toUTCString(),
      category,
      description,
      imageUrl,
      imageType: detectImageMimeType(imageUrl),
    });
  }

  const publishedScenarios = listPublishedScenarios();

  const evergreenHubs: ReadonlyArray<{
    path: string;
    title: string;
    description: string;
    category: string;
    updatedAt: string;
    ogPath: string;
  }> = [
    {
      path: '/tools/us-etf-real-cost',
      title: US_ETF_REAL_COST_CARD_META.title,
      description: US_ETF_REAL_COST_CARD_META.seoDescription,
      category: '투자 계산기',
      updatedAt: US_ETF_REAL_COST_CARD_META.updatedAt,
      ogPath: '/og/tools-us-etf-real-cost.png',
    },
    {
      path: '/tools/productive-isa',
      title: PRODUCTIVE_ISA_CARD_META.title,
      description: PRODUCTIVE_ISA_CARD_META.seoDescription,
      category: '투자 계산기',
      updatedAt: PRODUCTIVE_ISA_CARD_META.updatedAt,
      ogPath: '/og/tools-productive-isa.png',
    },
    {
      path: '/tools/dependent-1m-check',
      title: DEPENDENT_1M_CHECK_CARD_META.title,
      description: DEPENDENT_1M_CHECK_CARD_META.seoDescription,
      category: '투자 계산기',
      updatedAt: DEPENDENT_1M_CHECK_CARD_META.updatedAt,
      ogPath: '/og/tools-dependent-1m-check.png',
    },
    {
      path: '/tools/scenarios',
      title: '상황별 투자 세금 계산 시나리오',
      description: `해외주식 양도세 구간, 선입선출과 이동평균, 미국 ETF 5사 실부담, 생산적금융 ISA와 배당 건보료 경계선 ${publishedScenarios.length}가지 실전 계산 시나리오 모음입니다.`,
      category: '투자 계산기',
      updatedAt: getScenarioCatalogLastModified(),
      ogPath: '/og/tools.png',
    },
    {
      path: '/tools/us-stock-tax',
      title: US_STOCK_TAX_CARD_META.title,
      description: US_STOCK_TAX_CARD_META.seoDescription,
      category: '투자 계산기',
      updatedAt: US_STOCK_TAX_CARD_META.updatedAt,
      ogPath: '/og/tools-us-stock-tax.png',
    },
    {
      path: '/tools/tax-saving-accounts',
      title: TAX_SAVING_ACCOUNTS_CARD_META.title,
      description: TAX_SAVING_ACCOUNTS_CARD_META.seoDescription,
      category: '투자 계산기',
      updatedAt: TAX_SAVING_ACCOUNTS_CARD_META.updatedAt,
      ogPath: '/og/tools-tax-saving-accounts.png',
    },
    {
      path: '/tools/dividend-tax',
      title: DIVIDEND_TAX_CARD_META.title,
      description: DIVIDEND_TAX_CARD_META.seoDescription,
      category: '투자 계산기',
      updatedAt: DIVIDEND_TAX_CARD_META.updatedAt,
      ogPath: '/og/tools-dividend-tax.png',
    },
    {
      path: '/investor-life',
      title: INVESTOR_LIFE_CARD_META.title,
      description: INVESTOR_LIFE_CARD_META.seoDescription,
      category: '투자 인생',
      updatedAt: INVESTOR_LIFE_CARD_META.updatedAt,
      ogPath: '/og/investor-life.png',
    },
  ];

  for (const hub of evergreenHubs) {
    const pubDateMs = resolveSafeTimestampMs(hub.updatedAt);
    const imageUrl = toAbsoluteImageUrl(siteOrigin, hub.ogPath);
    entries.push({
      title: hub.title,
      link: `${siteOrigin}${hub.path}`,
      pubDateMs,
      pubDateRfc: new Date(pubDateMs).toUTCString(),
      category: hub.category,
      description: hub.description,
      imageUrl,
      imageType: detectImageMimeType(imageUrl),
    });
  }

  const seenScenarioPaths = new Set<string>();
  for (const scenario of publishedScenarios) {
    const canonicalPath =
      typeof scenario.canonicalPath === 'string' ? scenario.canonicalPath.trim() : '';
    if (!canonicalPath.startsWith('/tools/scenarios/') || seenScenarioPaths.has(canonicalPath)) {
      continue;
    }
    seenScenarioPaths.add(canonicalPath);
    const categoryMeta = getScenarioCategoryMeta(scenario.category);
    const calculatorPath = scenario.calculatorHref.split(/[?#]/, 1)[0] ?? '';
    const calculatorOgPath = resolveToolOgImage(calculatorPath);
    const ogPath =
      calculatorOgPath !== '/og/tools.png'
        ? calculatorOgPath
        : resolveToolOgImage(categoryMeta.primaryToolHref);
    const imageUrl = toAbsoluteImageUrl(siteOrigin, ogPath);
    const pubDateMs = resolveSafeTimestampMs(scenario.asOf);
    const description = extractExcerpt(scenario.summary, '', scenario.seoDescription, 360);

    entries.push({
      title: scenario.title,
      link: `${siteOrigin}${canonicalPath}`,
      pubDateMs,
      pubDateRfc: new Date(pubDateMs).toUTCString(),
      category: categoryMeta.shortLabel,
      description,
      imageUrl,
      imageType: detectImageMimeType(imageUrl),
    });
  }

  entries.sort((a, b) => b.pubDateMs - a.pubDateMs || a.link.localeCompare(b.link));
  const latestMs = entries[0]?.pubDateMs ?? Date.parse(FALLBACK_BUILD_ISO);
  const lastBuildDate = new Date(latestMs).toUTCString();

  const itemsXml = entries
    .map((entry) =>
      [
        '    <item>',
        `      <title>${escapeXml(entry.title)}</title>`,
        `      <link>${escapeXml(entry.link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(entry.link)}</guid>`,
        `      <pubDate>${escapeXml(entry.pubDateRfc)}</pubDate>`,
        `      <dc:creator>${escapeXml(brandName)}</dc:creator>`,
        `      <category>${escapeXml(entry.category)}</category>`,
        `      <description>${escapeXml(entry.description)}</description>`,
        `      <enclosure url="${escapeXml(entry.imageUrl)}" length="0" type="${escapeXml(entry.imageType)}" />`,
        '    </item>',
      ].join('\n'),
    )
    .join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    '  <channel>',
    `    <title>${escapeXml(brandName)}</title>`,
    `    <link>${escapeXml(siteOrigin)}/</link>`,
    `    <atom:link href="${escapeXml(siteOrigin)}/rss.xml" rel="self" type="application/rss+xml" />`,
    `    <description>${escapeXml(brandSubtitle)}</description>`,
    '    <language>ko</language>',
    `    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>`,
    itemsXml,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');

  const headers = new Headers({ 'Content-Type': 'application/rss+xml; charset=utf-8' });
  setPublicCacheHeaders(headers, { browserMaxAge: 0, edgeMaxAge: 600 });
  return new Response(xml, { status: 200, headers });
};
