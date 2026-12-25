import { describe, expect, it, vi } from 'vitest';
import { resolveCanonicalRedirectUrl, shouldNoindexPagesHost } from '../src/lib/canonical-host.js';
import {
  createNotFoundResponse,
  resolveSiteOrigin,
  sanitizeExternalHttpUrl,
  sanitizeSafeImageUrl,
  sanitizeVerificationToken,
} from '../src/lib/db.js';
import { finalizeMiddlewareResponseHeaders } from '../src/lib/security-headers.js';
import { escapeXml } from '../src/lib/xml.js';
import { GET as sitemapGet } from '../src/pages/sitemap.xml.js';
import { GET as rssGet } from '../src/pages/rss.xml.js';
import { GET as adsTxtGet } from '../src/pages/ads.txt.js';
import { GET as robotsTxtGet } from '../src/pages/robots.txt.js';
import { GET as marketPulseGet } from '../src/pages/api/market-pulse.js';
import { GET as sectorFlowGet } from '../src/pages/api/sector-flow.js';

describe('Canonical host redirect and pages.dev noindex rules', () => {
  const canonicalSite = 'https://roundfolio.net';

  it('redirects legacy portfolio-trade.pages.dev and www alias GET/HEAD page requests with path and query preserved', () => {
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://portfolio-trade.pages.dev/briefings/mlcc-2026?ref=nav'),
        'GET',
        canonicalSite,
      ),
    ).toBe('https://roundfolio.net/briefings/mlcc-2026?ref=nav');

    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://www.roundfolio.net/about'),
        'HEAD',
        canonicalSite,
      ),
    ).toBe('https://roundfolio.net/about');
  });

  it('redirects trailing slashes on non-root canonical paths and collapses host + trailing-slash into one hop', () => {
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://roundfolio.net/tools/'),
        'GET',
        canonicalSite,
      ),
    ).toBe('https://roundfolio.net/tools');
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://roundfolio.net/tools/us-stock-tax/?gain=1000'),
        'HEAD',
        canonicalSite,
      ),
    ).toBe('https://roundfolio.net/tools/us-stock-tax?gain=1000');
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://roundfolio.net/research///'),
        'GET',
        canonicalSite,
      ),
    ).toBe('https://roundfolio.net/research');
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://www.roundfolio.net/tools/dividend-tax/?kr=1000'),
        'GET',
        canonicalSite,
      ),
    ).toBe('https://roundfolio.net/tools/dividend-tax?kr=1000');
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://roundfolio.net/api/market-pulse/'),
        'GET',
        canonicalSite,
      ),
    ).toBeNull();
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://roundfolio.net/tools/'),
        'POST',
        canonicalSite,
      ),
    ).toBeNull();
  });

  it('does not redirect canonical host, /api/* routes, mutating methods, preview subdomains, or localhost', () => {
    expect(
      resolveCanonicalRedirectUrl(new URL('https://roundfolio.net/'), 'GET', canonicalSite),
    ).toBeNull();
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://portfolio-trade.pages.dev/api/ingest/state'),
        'GET',
        canonicalSite,
      ),
    ).toBeNull();
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://portfolio-trade.pages.dev/briefings/test'),
        'POST',
        canonicalSite,
      ),
    ).toBeNull();
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://9e1b9624.portfolio-trade.pages.dev/'),
        'GET',
        canonicalSite,
      ),
    ).toBeNull();
    expect(
      resolveCanonicalRedirectUrl(
        new URL('http://localhost:4321/'),
        'GET',
        'http://localhost:4321',
      ),
    ).toBeNull();
  });

  it('marks *.pages.dev hosts as noindex when a custom domain is configured', () => {
    expect(
      shouldNoindexPagesHost(new URL('https://9e1b9624.portfolio-trade.pages.dev/'), canonicalSite),
    ).toBe(true);
    expect(
      shouldNoindexPagesHost(
        new URL('https://portfolio-trade.pages.dev/api/ingest/state'),
        canonicalSite,
      ),
    ).toBe(true);
    expect(shouldNoindexPagesHost(new URL('https://roundfolio.net/'), canonicalSite)).toBe(false);
    expect(
      shouldNoindexPagesHost(
        new URL('https://portfolio-trade.pages.dev/'),
        'https://portfolio-trade.pages.dev',
      ),
    ).toBe(false);
  });

  it('escapes XML 1.0 illegal chars and serves 503 Retry-After / no-store on feed/pulse outages (RSI Cycle 26)', async () => {
    expect(escapeXml('A & <B>\u0000\uFFFE\t\n"ok"\'')).toBe('A &amp; &lt;B&gt;\t\n&quot;ok&quot;&apos;');

    const emptyLocals = {} as App.Locals;
    const sitemapRes = await sitemapGet({
      locals: emptyLocals,
      url: new URL('https://roundfolio.net/sitemap.xml'),
    } as Parameters<typeof sitemapGet>[0]);
    expect(sitemapRes.status).toBe(503);
    expect(sitemapRes.headers.get('Retry-After')).toBe('60');
    expect(sitemapRes.headers.get('Cache-Control')).toContain('no-store');

    const rssRes = await rssGet({
      locals: emptyLocals,
      url: new URL('https://roundfolio.net/rss.xml'),
    } as Parameters<typeof rssGet>[0]);
    expect(rssRes.status).toBe(503);
    expect(rssRes.headers.get('Retry-After')).toBe('60');
    expect(rssRes.headers.get('Cache-Control')).toContain('no-store');

    // Empty live market-pulse / sector-flow responses must NEVER be edge-cached
    const origFetch = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })));
    try {
      const pulseRes = await marketPulseGet({
        locals: emptyLocals,
      } as Parameters<typeof marketPulseGet>[0]);
      expect(pulseRes.status).toBe(200);
      expect(pulseRes.headers.get('Cache-Control')).toContain('no-store');

      const sectorRes = await sectorFlowGet({
        locals: emptyLocals,
      } as Parameters<typeof sectorFlowGet>[0]);
      expect(sectorRes.status).toBe(200);
      expect(sectorRes.headers.get('Cache-Control')).toContain('no-store');
    } finally {
      vi.stubGlobal('fetch', origFetch);
    }
  });

  it('enforces no-store on 404/error responses and validates siteOrigin safely (RSI Cycle 33)', async () => {
    const notFound = createNotFoundResponse('Company Not Found');
    expect(notFound.status).toBe(404);
    expect(await notFound.text()).toBe('Company Not Found');
    expect(notFound.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expect(notFound.headers.get('Cache-Control')).toContain('no-store');
    expect(notFound.headers.get('CDN-Cache-Control')).toBe('no-store');

    const reqUrl = new URL('https://roundfolio.net/briefings/test');
    expect(resolveSiteOrigin('  https://roundfolio.net/path/?a=1  ', reqUrl)).toBe(
      'https://roundfolio.net',
    );
    expect(resolveSiteOrigin('javascript:alert(1)', reqUrl)).toBe('https://roundfolio.net');
    expect(resolveSiteOrigin('not a url', reqUrl)).toBe('https://roundfolio.net');
    expect(resolveSiteOrigin('   ', reqUrl)).toBe('https://roundfolio.net');

    // Middleware finalizer enforces no-store on uncached 404/500 responses while preserving explicit Cache-Control
    const errHeaders = new Headers();
    finalizeMiddlewareResponseHeaders(errHeaders, {
      status: 404,
      requestUrl: new URL('https://roundfolio.net/does-not-exist'),
      publicSiteUrl: canonicalSite,
    });
    expect(errHeaders.get('Cache-Control')).toContain('no-store');
    expect(errHeaders.get('CDN-Cache-Control')).toBe('no-store');
    expect(errHeaders.get('Strict-Transport-Security')).toContain('max-age=');
    expect(errHeaders.get('X-Robots-Tag')).toBeNull();

    const okHeaders = new Headers();
    finalizeMiddlewareResponseHeaders(okHeaders, {
      status: 200,
      requestUrl: new URL('https://preview.portfolio-trade.pages.dev/'),
      publicSiteUrl: canonicalSite,
    });
    expect(okHeaders.get('Cache-Control')).toBeNull();
    expect(okHeaders.get('X-Robots-Tag')).toBe('noindex, nofollow');
  });

  it('skips blank slugs in sitemap.xml and rss.xml without emitting broken /briefings/ URLs (RSI Cycle 53)', async () => {
    const mockDb = {
      prepare(sql: string) {
        return {
          all: async () => {
            if (sql.includes('FROM site_texts')) return { results: [] };
            if (sql.includes('FROM sectors')) return { results: [] };
            if (sql.includes('FROM briefings')) {
              return {
                results: [
                  {
                    slug: '   ',
                    title: '빈 슬러그',
                    summary: '',
                    body_markdown: '',
                    second_order_impact: '',
                    surface_news: '',
                    sector_code: 'macro_shift',
                    published_at: '2026-12-10T00:00:00.000Z',
                    lastmod: '2026-12-10T00:00:00.000Z',
                  },
                  {
                    slug: 'valid-slug',
                    title: '정상 글',
                    summary: '요약',
                    body_markdown: '본문',
                    second_order_impact: '',
                    surface_news: '',
                    sector_code: 'macro_shift',
                    published_at: 'not-a-date',
                    lastmod: '2026-12-10T00:00:00.000Z',
                  },
                ],
              };
            }
            return { results: [] };
          },
          first: async () => null,
        };
      },
    };
    const locals = {
      runtime: {
        env: { DB: mockDb, PUBLIC_SITE_URL: canonicalSite },
      },
    } as unknown as App.Locals;

    const sitemapRes = await sitemapGet({
      locals,
      url: new URL(`${canonicalSite}/sitemap.xml`),
    } as Parameters<typeof sitemapGet>[0]);
    expect(sitemapRes.status).toBe(200);
    const sitemapBody = await sitemapRes.text();
    expect(sitemapBody).toContain('<loc>https://roundfolio.net/briefings/valid-slug</loc>');
    expect(sitemapBody).not.toContain('/briefings/</loc>');
    expect(sitemapBody).not.toContain('/briefings/%20');

    const rssRes = await rssGet({
      locals,
      url: new URL(`${canonicalSite}/rss.xml`),
    } as Parameters<typeof rssGet>[0]);
    expect(rssRes.status).toBe(200);
    const rssBody = await rssRes.text();
    expect(rssBody).toContain('<link>https://roundfolio.net/briefings/valid-slug</link>');
    expect(rssBody).not.toContain('<link>https://roundfolio.net/briefings/</link>');
    expect(rssBody).not.toContain('Invalid Date');
  });

  it('returns 503 Retry-After/no-store on ads.txt D1 outage, no-store on 404, and prevents CRLF/path injection in robots.txt (RSI Cycle 54)', async () => {
    const emptyLocals = {} as App.Locals;
    const ads503 = await adsTxtGet({
      locals: emptyLocals,
    } as Parameters<typeof adsTxtGet>[0]);
    expect(ads503.status).toBe(503);
    expect(ads503.headers.get('Retry-After')).toBe('60');
    expect(ads503.headers.get('Cache-Control')).toContain('no-store');

    const emptyAdsDb = {
      prepare() {
        return { all: async () => ({ results: [] }) };
      },
    };
    const ads404 = await adsTxtGet({
      locals: { runtime: { env: { DB: emptyAdsDb } } } as unknown as App.Locals,
    } as Parameters<typeof adsTxtGet>[0]);
    expect(ads404.status).toBe(404);
    expect(ads404.headers.get('Cache-Control')).toContain('no-store');

    const robotsRes = await robotsTxtGet({
      locals: {
        runtime: {
          env: { PUBLIC_SITE_URL: 'https://roundfolio.net/evil\r\nDisallow: /' },
        },
      } as unknown as App.Locals,
      url: new URL('https://roundfolio.net/robots.txt'),
    } as Parameters<typeof robotsTxtGet>[0]);
    expect(robotsRes.status).toBe(200);
    const robotsBody = await robotsRes.text();
    expect(robotsBody).toContain('Sitemap: https://roundfolio.net/sitemap.xml');
    expect(robotsBody).not.toContain('Disallow: /\n');
    expect(robotsBody).not.toContain('/evil');
  });

  it('normalizes IPv6 [::1], .localhost, and trailing DNS dot hostnames in canonical-host rules (RSI Cycle 59)', () => {
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://www.roundfolio.net./tools'),
        'GET',
        'https://roundfolio.net',
      ),
    ).toBe('https://roundfolio.net/tools');
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://portfolio-trade.pages.dev./briefings/a'),
        'GET',
        'https://[::1]:4321',
      ),
    ).toBeNull();
    expect(
      shouldNoindexPagesHost(
        new URL('https://preview.portfolio-trade.pages.dev./'),
        'https://roundfolio.net',
      ),
    ).toBe(true);
    expect(
      shouldNoindexPagesHost(
        new URL('https://preview.portfolio-trade.pages.dev/'),
        'https://[::1]:4321',
      ),
    ).toBe(false);
    expect(
      shouldNoindexPagesHost(
        new URL('https://preview.portfolio-trade.pages.dev/'),
        'https://dev.localhost:4321',
      ),
    ).toBe(false);
  });

  it('rejects credential-embedded/non-HTTP canonical URLs, strips lone XML surrogates while keeping valid emoji, and guards null RSS sector_code (RSI Cycle 69)', async () => {
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://www.roundfolio.net/tools'),
        'GET',
        'https://user:pass@roundfolio.net',
      ),
    ).toBeNull();
    expect(
      shouldNoindexPagesHost(
        new URL('https://preview.portfolio-trade.pages.dev/'),
        'ftp://roundfolio.net',
      ),
    ).toBe(false);
    expect(
      shouldNoindexPagesHost(
        new URL('https://preview.portfolio-trade.pages.dev/'),
        'https://user:pass@roundfolio.net',
      ),
    ).toBe(false);

    // Lone high/low surrogates stripped; valid surrogate pair (emoji) preserved
    const escaped = escapeXml('정상📊\uD83D고립\uDCCA끝');
    expect(escaped).toBe('정상📊고립끝');
    expect(escaped.isWellFormed()).toBe(true);

    const mockDb = {
      prepare(sql: string) {
        return {
          all: async () => {
            if (sql.includes('FROM site_texts')) return { results: [] };
            if (sql.includes('FROM sectors')) return { results: [] };
            if (sql.includes('FROM briefings')) {
              return {
                results: [
                  {
                    slug: 'null-sector-rss',
                    title: '널 섹터 테스트',
                    summary: '요약',
                    body_markdown: '본문',
                    second_order_impact: '',
                    surface_news: '',
                    sector_code: null,
                    published_at: '2026-12-10T00:00:00.000Z',
                  },
                ],
              };
            }
            return { results: [] };
          },
        };
      },
    };
    const rssRes = await rssGet({
      locals: { runtime: { env: { DB: mockDb, PUBLIC_SITE_URL: canonicalSite } } } as unknown as App.Locals,
      url: new URL(`${canonicalSite}/rss.xml`),
    } as Parameters<typeof rssGet>[0]);
    expect(rssRes.status).toBe(200);
    const rssBody = await rssRes.text();
    expect(rssBody).not.toContain('<category>null</category>');
    expect(rssBody).toContain('<category>절세·자산관리</category>');
  });

  it('sanitizes external source URLs and safe cover image URLs for SSR templates (RSI Cycle 71)', () => {
    expect(sanitizeExternalHttpUrl('https://www.reuters.com/markets/us?id=1')).toBe(
      'https://www.reuters.com/markets/us?id=1',
    );
    expect(sanitizeExternalHttpUrl('  http://example.com/news  ')).toBe('http://example.com/news');
    expect(sanitizeExternalHttpUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeExternalHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://user:pass@example.com/report')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://example.com/with space')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://example.com/ctrl\u0007char')).toBeNull();
    expect(sanitizeExternalHttpUrl('/relative/path')).toBeNull();
    expect(sanitizeExternalHttpUrl(null)).toBeNull();

    expect(sanitizeSafeImageUrl('/api/media/cover.webp')).toBe('/api/media/cover.webp');
    expect(sanitizeSafeImageUrl('/og/home.png?v=2')).toBe('/og/home.png?v=2');
    expect(sanitizeSafeImageUrl('https://cdn.roundfolio.net/img/a.png')).toBe(
      'https://cdn.roundfolio.net/img/a.png',
    );
    expect(sanitizeSafeImageUrl('/')).toBeNull();
    expect(sanitizeSafeImageUrl('/?x=1')).toBeNull();
    expect(sanitizeSafeImageUrl('//evil.example/img.png')).toBeNull();
    expect(sanitizeSafeImageUrl('/\\evil.example/img.png')).toBeNull();
    expect(sanitizeSafeImageUrl('/api/media/../secret.png')).toBeNull();
    expect(sanitizeSafeImageUrl('/api/media/..?v=1')).toBeNull();
    expect(sanitizeSafeImageUrl('/api/media/bad"quote.png')).toBeNull();
    expect(sanitizeSafeImageUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeSafeImageUrl('data:image/svg+xml,<svg/>')).toBeNull();
    expect(sanitizeSafeImageUrl('https://user:secret@cdn.example.com/a.png')).toBeNull();
    expect(sanitizeSafeImageUrl('   ')).toBeNull();

    // RSI Cycle 78: percent-encoded traversal/NUL and >2048-char URLs rejected
    expect(sanitizeSafeImageUrl('/api/media/%2e%2e/secret.png')).toBeNull();
    expect(sanitizeSafeImageUrl('/api/media/a%2fb.png')).toBeNull();
    expect(sanitizeSafeImageUrl('/api/media/a%5cb.png')).toBeNull();
    expect(sanitizeSafeImageUrl('/api/media/a%00.png')).toBeNull();
    expect(sanitizeSafeImageUrl(`/api/media/${'a'.repeat(2100)}.png`)).toBeNull();
    expect(sanitizeExternalHttpUrl(`https://example.com/${'a'.repeat(2100)}`)).toBeNull();

    // RSI Cycle 85: full 127.0.0.0/8 & 0.0.0.0 treated as local hosts in canonical redirect & noindex logic
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://portfolio-trade.pages.dev/'),
        'GET',
        'https://127.0.0.2',
      ),
    ).toBeNull();
    expect(
      shouldNoindexPagesHost(new URL('https://preview.pages.dev/'), 'https://0.0.0.0:4321'),
    ).toBe(false);
  });

  it('skips lone-surrogate slugs in sitemap.xml/rss.xml without URIError and sanitizes ads.txt control chars (RSI Cycle 94)', async () => {
    const mockDb = {
      prepare(sql: string) {
        return {
          all: async () => {
            if (sql.includes('FROM site_texts')) {
              return {
                results: [
                  {
                    key: 'ads.ads_txt',
                    custom_value: 'google.com, pub-123, DIRECT\r\n\u0000# comment',
                    default_value: '',
                  },
                  {
                    key: 'features.enable_columns_tab',
                    custom_value: 'true',
                    default_value: 'false',
                  },
                ],
              };
            }
            if (sql.includes('FROM sectors')) return { results: [] };
            if (sql.includes('FROM briefings')) {
              return {
                results: [
                  {
                    slug: 'broken-\uD800-slug',
                    title: '고립 서로게이트 글',
                    summary: '요약',
                    body_markdown: '본문',
                    second_order_impact: '',
                    surface_news: '',
                    sector_code: 'macro_shift',
                    published_at: '2026-12-10T00:00:00.000Z',
                    lastmod: '2026-12-10T00:00:00.000Z',
                  },
                  {
                    slug: 'safe-slug-c94',
                    title: '정상 글',
                    summary: '요약',
                    body_markdown: '본문',
                    second_order_impact: '',
                    surface_news: '',
                    sector_code: 'macro_shift',
                    published_at: '2026-12-10T00:00:00.000Z',
                    lastmod: '2026-12-10T00:00:00.000Z',
                  },
                ],
              };
            }
            if (sql.includes('FROM columns')) {
              return {
                results: [
                  { slug: 'col-\uDC00-bad', lastmod: '2026-12-10T00:00:00.000Z' },
                  { slug: 'col-safe-c94', lastmod: '2026-12-10T00:00:00.000Z' },
                ],
              };
            }
            return { results: [] };
          },
        };
      },
    };
    const locals = {
      runtime: { env: { DB: mockDb, PUBLIC_SITE_URL: canonicalSite } },
    } as unknown as App.Locals;

    const sitemapRes = await sitemapGet({
      locals,
      url: new URL(`${canonicalSite}/sitemap.xml`),
    } as Parameters<typeof sitemapGet>[0]);
    expect(sitemapRes.status).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).toContain('/briefings/safe-slug-c94');
    expect(sitemapXml).toContain('/columns/col-safe-c94');
    expect(sitemapXml).not.toContain('broken-');
    expect(sitemapXml).not.toContain('col-\uDC00');

    const rssRes = await rssGet({
      locals,
      url: new URL(`${canonicalSite}/rss.xml`),
    } as Parameters<typeof rssGet>[0]);
    expect(rssRes.status).toBe(200);
    const rssXml = await rssRes.text();
    expect(rssXml).toContain('/briefings/safe-slug-c94');
    expect(rssXml).not.toContain('broken-');

    const adsRes = await adsTxtGet({ locals } as Parameters<typeof adsTxtGet>[0]);
    expect(adsRes.status).toBe(200);
    const adsBody = await adsRes.text();
    expect(adsBody).toBe('google.com, pub-123, DIRECT\n# comment\n');
    expect(adsBody).not.toContain('\r');
    expect(adsBody).not.toContain('\u0000');
  });

  it('guards IPv6 unspecified/IPv4-mapped loopback hosts, nullish URL/method inputs, and whitespace-only middleware headers (RSI Cycle 107)', () => {
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://portfolio-trade.pages.dev/'),
        'GET',
        'https://[::]:4321',
      ),
    ).toBeNull();
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://portfolio-trade.pages.dev/'),
        'GET',
        'https://[::ffff:127.0.0.1]:4321',
      ),
    ).toBeNull();
    expect(
      shouldNoindexPagesHost(
        new URL('https://preview.pages.dev/'),
        'https://[::ffff:127.0.0.1]:4321',
      ),
    ).toBe(false);
    expect(
      resolveCanonicalRedirectUrl(null as unknown as URL, 'GET', canonicalSite),
    ).toBeNull();
    expect(
      resolveCanonicalRedirectUrl(
        new URL('https://www.roundfolio.net/'),
        null as unknown as string,
        canonicalSite,
      ),
    ).toBeNull();
    expect(shouldNoindexPagesHost(null as unknown as URL, canonicalSite)).toBe(false);

    // Whitespace-only Cache-Control / security headers are replaced rather than treated as valid
    const headers = new Headers({
      'Cache-Control': '   ',
      'X-Frame-Options': '   ',
    });
    finalizeMiddlewareResponseHeaders(headers, {
      status: 500,
      requestUrl: new URL('https://roundfolio.net/boom'),
      publicSiteUrl: canonicalSite,
    });
    expect(headers.get('Cache-Control')).toContain('no-store');
    expect(headers.get('X-Frame-Options')).toBe('SAMEORIGIN');

    // RSI Cycle 108: reject lone UTF-16 surrogates in URL/verification sanitizers and guard nullish requestUrl
    expect(sanitizeExternalHttpUrl('https://example.com/\uD800bad')).toBeNull();
    expect(sanitizeSafeImageUrl('/api/media/\uDC00.png')).toBeNull();
    expect(sanitizeVerificationToken('token-\uD800-bad')).toBe('');
    expect(resolveSiteOrigin('https://example.com/\uD800', new URL('https://roundfolio.net/'))).toBe(
      'https://roundfolio.net',
    );
    expect(resolveSiteOrigin(null, null as unknown as URL)).toBe('https://roundfolio.net');
  });
});
