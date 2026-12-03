import { describe, expect, it } from 'vitest';
import { resolveCanonicalRedirectUrl, shouldNoindexPagesHost } from '../src/lib/canonical-host.js';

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
});
