import type { APIRoute } from 'astro';
import { extractExcerpt } from '@second-order/shared';
import {
  getDbFromLocals,
  loadSiteContext,
  resolveSiteOrigin,
  setNoStoreHeaders,
  setPublicCacheHeaders,
} from '../lib/db.js';
import { escapeXml } from '../lib/xml.js';

const FALLBACK_BUILD_ISO = '2026-12-20T00:00:00.000Z';
const MAX_VALID_TIMESTAMP_MS = 4_102_444_800_000; // 2100-01-01T00:00:00Z

const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function isValidRssSlug(slug: string): boolean {
  return (
    slug.length > 0 &&
    slug !== '.' &&
    slug !== '..' &&
    !/[\p{Cc}/\\]/u.test(slug) &&
    !LONE_SURROGATE_RE.test(slug)
  );
}

function toRfc2822(iso?: string | null, fallbackIso = FALLBACK_BUILD_ISO): string {
  const ms = iso ? Date.parse(iso) : NaN;
  const fallbackMs = Date.parse(fallbackIso);
  const safeMs =
    Number.isFinite(ms) && ms >= 0 && ms <= MAX_VALID_TIMESTAMP_MS
      ? ms
      : Number.isFinite(fallbackMs)
        ? fallbackMs
        : Date.parse(FALLBACK_BUILD_ISO);
  return new Date(safeMs).toUTCString();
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
                 sector_code, published_at
          FROM briefings
          WHERE status = 'published'
          ORDER BY published_at DESC, slug ASC
          LIMIT 30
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

  let latestPublishedMs = -Infinity;
  let latestPublishedIso: string | null = null;
  for (const row of rows) {
    const raw = row.published_at ? String(row.published_at) : null;
    if (!raw) continue;
    const ms = Date.parse(raw);
    if (Number.isFinite(ms) && ms >= 0 && ms <= MAX_VALID_TIMESTAMP_MS && ms > latestPublishedMs) {
      latestPublishedMs = ms;
      latestPublishedIso = raw;
    }
  }

  const lastBuildDate = toRfc2822(latestPublishedIso);

  const seenRssSlugs = new Set<string>();
  const itemsXml = rows
    .flatMap((row) => {
      const slug = String(row.slug ?? '').trim();
      if (!isValidRssSlug(slug) || seenRssSlugs.has(slug)) return [];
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
      const pubDate = toRfc2822(row.published_at ? String(row.published_at) : null);

      return [
        '    <item>',
        `      <title>${escapeXml(title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <category>${escapeXml(category)}</category>`,
        `      <description>${escapeXml(description)}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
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
