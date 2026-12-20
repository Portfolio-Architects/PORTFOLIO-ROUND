import type { APIRoute } from 'astro';
import { extractExcerpt } from '@second-order/shared';
import { getDbFromLocals, loadSiteContext, setPublicCacheHeaders } from '../lib/db.js';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const FALLBACK_BUILD_ISO = '2026-12-20T00:00:00.000Z';

function toRfc2822(iso?: string | null, fallbackIso = FALLBACK_BUILD_ISO): string {
  const ms = iso ? Date.parse(iso) : NaN;
  const fallbackMs = Date.parse(fallbackIso);
  return new Date(Number.isNaN(ms) ? fallbackMs : ms).toUTCString();
}

export const GET: APIRoute = async ({ locals, url }) => {
  const db = getDbFromLocals(locals);
  const siteOrigin = (locals.runtime?.env?.PUBLIC_SITE_URL || url.origin).replace(/\/$/, '');

  const [{ texts, sectors }, briefingsRes] = await Promise.all([
    loadSiteContext(db),
    db
      .prepare(`
        SELECT slug, title, summary, body_markdown, second_order_impact, surface_news,
               sector_code, published_at
        FROM briefings
        WHERE status = 'published'
        ORDER BY published_at DESC
        LIMIT 30
      `)
      .all<Record<string, unknown>>(),
  ]);

  const sectorLabels = new Map(sectors.map((s) => [s.code, s.displayLabel]));
  const brandName = texts['brand.name'] || '라운드';
  const brandSubtitle = texts['brand.subtitle'] || '시장 흐름부터 절세까지 한곳에서';
  const rows = briefingsRes.results ?? [];

  let latestPublishedMs = -Infinity;
  let latestPublishedIso: string | null = null;
  for (const row of rows) {
    const raw = row.published_at ? String(row.published_at) : null;
    if (!raw) continue;
    const ms = Date.parse(raw);
    if (!Number.isNaN(ms) && ms > latestPublishedMs) {
      latestPublishedMs = ms;
      latestPublishedIso = raw;
    }
  }

  const lastBuildDate = toRfc2822(latestPublishedIso);

  const itemsXml = rows
    .map((row) => {
      const slug = String(row.slug);
      const link = `${siteOrigin}/briefings/${encodeURIComponent(slug)}`;
      const title = String(row.title);
      const description = extractExcerpt(
        String(row.summary ?? ''),
        String(row.body_markdown ?? ''),
        String(row.second_order_impact || row.surface_news || ''),
        360,
      );
      const category = sectorLabels.get(row.sector_code as never) ?? String(row.sector_code);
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
