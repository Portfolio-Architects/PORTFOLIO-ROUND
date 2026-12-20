import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  createSignedJwtAssertion,
  describeCredentialIdentity,
  fetchGoogleAccessToken,
  GA4_READONLY_SCOPE,
  GSC_READONLY_SCOPE,
  loadAnalyticsCredentials,
  type GoogleServiceAccountCredentials,
} from '../../../scripts/analytics/google-auth.js';
import {
  buildGa4TrafficQualityAnalysis,
  classifyGa4TechRowAnomalies,
  collectRoundGa4Summary,
  discoverGa4Properties,
  selectPreferredGa4Property,
} from '../../../scripts/analytics/ga4-client.js';
import {
  collectRoundGscSummary,
  computeGscDateRange,
  discoverSearchConsoleSites,
  selectPreferredGscSite,
} from '../../../scripts/analytics/gsc-client.js';
import {
  formatHumanReport,
  parseCliArgs,
  runRemoteAnalytics,
} from '../../../scripts/analytics/cli.js';
import {
  buildGoogleOAuthAuthorizeUrl,
  createPkcePair,
  exchangeAuthorizationCodeForRefreshToken,
  parseDesktopOAuthClientJson,
  READONLY_ANALYTICS_SCOPES,
} from '../../../scripts/analytics/login.js';

function createEphemeralRsaCredentials(): {
  publicKey: string;
  credentials: GoogleServiceAccountCredentials;
} {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return {
    publicKey,
    credentials: {
      kind: 'service_account',
      clientEmail: 'round-analytics-reader@example-project.iam.gserviceaccount.com',
      privateKey,
      tokenUri: 'https://oauth2.googleapis.com/token',
      projectId: 'example-project',
    },
  };
}

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('google remote analytics (GA4 + Search Console)', () => {
  it('signs a verifiable RS256 JWT assertion and exchanges it for an access token', async () => {
    const { publicKey, credentials } = createEphemeralRsaCredentials();
    const assertion = createSignedJwtAssertion({
      credentials,
      scopes: [GA4_READONLY_SCOPE],
      nowSeconds: 1_700_000_000,
    });

    const parts = assertion.split('.');
    expect(parts).toHaveLength(3);
    const [headerB64, payloadB64, signatureB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64!, 'base64url').toString('utf8')) as {
      alg: string;
      typ: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64!, 'base64url').toString('utf8')) as {
      iss: string;
      scope: string;
      aud: string;
      iat: number;
      exp: number;
    };

    expect(header).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(payload.iss).toBe(credentials.clientEmail);
    expect(payload.scope).toBe(GA4_READONLY_SCOPE);
    expect(payload.aud).toBe('https://oauth2.googleapis.com/token');
    expect(payload.exp - payload.iat).toBe(3600);

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    expect(verifier.verify(publicKey, Buffer.from(signatureB64!, 'base64url'))).toBe(true);

    let capturedBody = '';
    const token = await fetchGoogleAccessToken({
      credentials,
      scopes: [GA4_READONLY_SCOPE],
      nowSeconds: 1_700_000_000,
      fetchImpl: async (_input, init) => {
        capturedBody = String(init?.body ?? '');
        return makeJsonResponse({
          access_token: 'ya29.mock-token',
          expires_in: 3599,
          token_type: 'Bearer',
        });
      },
    });

    expect(token).toEqual({
      accessToken: 'ya29.mock-token',
      expiresIn: 3599,
      tokenType: 'Bearer',
      quotaProjectId: undefined,
    });
    expect(capturedBody).toContain('grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer');
  });

  it('loads authorized_user OAuth credentials, refreshes token, and sends x-goog-user-project header', async () => {
    const loaded = loadAnalyticsCredentials({
      repoRoot: process.cwd(),
      keyJson: JSON.stringify({
        type: 'authorized_user',
        client_id: '12345.apps.googleusercontent.com',
        client_secret: 'secret-val',
        refresh_token: '1//mock-refresh',
        quota_project_id: 'portfolio-asset-489611',
      }),
    });

    expect(loaded.kind).toBe('authorized_user');
    expect(describeCredentialIdentity(loaded)).toContain('portfolio-asset-489611');

    const capturedHeaders: Array<{ url: string; quotaHeader: string | null }> = [];
    const result = await runRemoteAnalytics({
      cli: parseCliArgs(['--check']),
      env: {
        GOOGLE_ANALYTICS_KEY_JSON: JSON.stringify({
          type: 'authorized_user',
          client_id: '12345.apps.googleusercontent.com',
          client_secret: 'secret-val',
          refresh_token: '1//mock-refresh',
          quota_project_id: 'portfolio-asset-489611',
        }),
      },
      fetchImpl: async (input, init) => {
        const url = String(input);
        const headers = new Headers(init?.headers);
        capturedHeaders.push({ url, quotaHeader: headers.get('x-goog-user-project') });

        if (url === 'https://oauth2.googleapis.com/token') {
          expect(String(init?.body ?? '')).toContain('grant_type=refresh_token');
          return makeJsonResponse({
            access_token: 'ya29.oauth-user-token',
            expires_in: 3600,
            token_type: 'Bearer',
          });
        }
        if (url.includes('accountSummaries')) {
          return makeJsonResponse({
            accountSummaries: [
              {
                displayName: 'Round',
                propertySummaries: [
                  { property: 'properties/545224328', displayName: 'roundfolio.net' },
                ],
              },
            ],
          });
        }
        if (url.includes('searchconsole.googleapis.com/webmasters/v3/sites')) {
          return makeJsonResponse({
            siteEntry: [{ siteUrl: 'sc-domain:roundfolio.net', permissionLevel: 'siteOwner' }],
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
    });

    expect(result.authKind).toBe('authorized_user');
    expect(result.ga4.status).toBe('ok');
    expect(result.gsc.status).toBe('ok');
    expect(capturedHeaders.filter((h) => h.url.includes('googleapis.com/v1beta'))[0]?.quotaHeader).toBe(
      'portfolio-asset-489611',
    );
    expect(capturedHeaders.filter((h) => h.url.includes('searchconsole.googleapis.com'))[0]?.quotaHeader).toBe(
      'portfolio-asset-489611',
    );
  });

  it('parses Desktop OAuth client JSON, builds PKCE authorize URL, and exchanges code for refresh token', async () => {
    const client = parseDesktopOAuthClientJson({
      installed: {
        client_id: '999.apps.googleusercontent.com',
        client_secret: 'sec-999',
        project_id: 'portfolio-asset-489611',
        auth_uri: 'https://accounts.google.com/o/oauth2/auth',
        token_uri: 'https://oauth2.googleapis.com/token',
      },
    });

    const { codeVerifier, codeChallenge } = createPkcePair();
    const urlStr = buildGoogleOAuthAuthorizeUrl({
      client,
      redirectUri: 'http://127.0.0.1:41234/oauth2callback',
      state: 'abc123',
      codeChallenge,
    });

    const parsedUrl = new URL(urlStr);
    expect(parsedUrl.searchParams.get('scope')).toBe(READONLY_ANALYTICS_SCOPES.join(' '));
    expect(parsedUrl.searchParams.get('access_type')).toBe('offline');
    expect(parsedUrl.searchParams.get('code_challenge_method')).toBe('S256');

    const saved = await exchangeAuthorizationCodeForRefreshToken({
      client,
      code: '4/0Acv-test-code',
      redirectUri: 'http://127.0.0.1:41234/oauth2callback',
      codeVerifier,
      fetchImpl: async (_url, init) => {
        expect(String(init?.body ?? '')).toContain('grant_type=authorization_code');
        return makeJsonResponse({
          access_token: 'ya29.temp',
          refresh_token: '1//brand-new-refresh',
          scope: `${GA4_READONLY_SCOPE} ${GSC_READONLY_SCOPE}`,
        });
      },
    });

    expect(saved.type).toBe('authorized_user');
    expect(saved.refresh_token).toBe('1//brand-new-refresh');
    expect(saved.quota_project_id).toBe('portfolio-asset-489611');
    expect(saved.scopes).toEqual([GA4_READONLY_SCOPE, GSC_READONLY_SCOPE]);
  });

  it('discovers GA4 properties and parses Round summary metrics and custom events', async () => {
    const discovered = await discoverGa4Properties('tok', async () =>
      makeJsonResponse({
        accountSummaries: [
          {
            displayName: 'Default Account',
            propertySummaries: [
              { property: 'properties/111111', displayName: 'Other Site' },
              { property: 'properties/545224328', displayName: 'Roundfolio Production' },
            ],
          },
        ],
      }),
    );

    expect(discovered).toHaveLength(2);
    expect(selectPreferredGa4Property(discovered)?.propertyId).toBe('545224328');

    const summary = await collectRoundGa4Summary({
      accessToken: 'tok',
      propertyId: 'properties/545224328',
      days: 14,
      fetchImpl: async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          dimensions?: Array<{ name: string }>;
          dimensionFilter?: { filter?: { fieldName?: string; stringFilter?: { value?: string } } };
        };
        const dims = (body.dimensions ?? []).map((d) => d.name);
        const isKorea = body.dimensionFilter?.filter?.stringFilter?.value === 'South Korea';

        if (dims.length === 0 && !isKorea) {
          return makeJsonResponse({
            rows: [
              {
                metricValues: [
                  { value: '120' },
                  { value: '165' },
                  { value: '410' },
                  { value: '98' },
                  { value: '0.5939' },
                  { value: '142.4' },
                  { value: '9200' },
                ],
              },
            ],
          });
        }
        if (dims.length === 0 && isKorea) {
          return makeJsonResponse({
            rows: [
              {
                metricValues: [
                  { value: '80' },
                  { value: '100' },
                  { value: '340' },
                  { value: '95' },
                  { value: '0.95' },
                  { value: '210.5' },
                  { value: '8900' },
                ],
              },
            ],
          });
        }
        if (dims.length === 1 && dims[0] === 'date') {
          return makeJsonResponse({
            rows: [
              {
                dimensionValues: [{ value: '20261215' }],
                metricValues: [{ value: '45' }, { value: '60' }, { value: '150' }],
              },
            ],
          });
        }
        if (dims.length === 1 && dims[0] === 'pagePath' && !isKorea) {
          return makeJsonResponse({
            rows: [
              {
                dimensionValues: [{ value: '/investor-life' }],
                metricValues: [
                  { value: '210' },
                  { value: '82' },
                  { value: '245.5' },
                  { value: '75' },
                  { value: '6400' },
                ],
              },
            ],
          });
        }
        if (dims.length === 1 && dims[0] === 'pagePath' && isKorea) {
          return makeJsonResponse({
            rows: [
              {
                dimensionValues: [{ value: '/tools/us-stock-tax' }],
                metricValues: [
                  { value: '180' },
                  { value: '60' },
                  { value: '190.2' },
                  { value: '58' },
                  { value: '5100' },
                ],
              },
            ],
          });
        }
        if (dims.length === 1 && dims[0] === 'sessionDefaultChannelGroup') {
          return makeJsonResponse({
            rows: [
              {
                dimensionValues: [{ value: 'Organic Search' }],
                metricValues: [{ value: '90' }, { value: '75' }, { value: '64' }],
              },
            ],
          });
        }
        if (dims.length === 1 && dims[0] === 'eventName') {
          return makeJsonResponse({
            rows: [
              {
                dimensionValues: [{ value: 'page_view' }],
                metricValues: [{ value: '410' }, { value: '120' }],
              },
              {
                dimensionValues: [{ value: 'life_play_start' }],
                metricValues: [{ value: '74' }, { value: '51' }],
              },
              {
                dimensionValues: [{ value: 'share_landing' }],
                metricValues: [{ value: '19' }, { value: '15' }],
              },
            ],
          });
        }
        return makeJsonResponse({
          rows: [
            {
              dimensionValues: [
                { value: 'South Korea' },
                { value: 'desktop' },
                { value: 'Windows' },
                { value: 'Chrome' },
                { value: '1920x1080' },
                { value: 'Korean' },
              ],
              metricValues: [
                { value: '80' },
                { value: '100' },
                { value: '95' },
                { value: '340' },
                { value: '8900' },
              ],
            },
            {
              dimensionValues: [
                { value: 'United States' },
                { value: 'desktop' },
                { value: 'Linux' },
                { value: 'Chrome' },
                { value: '1600x1200' },
                { value: 'English' },
              ],
              metricValues: [
                { value: '40' },
                { value: '60' },
                { value: '0' },
                { value: '60' },
                { value: '12' },
              ],
            },
            {
              dimensionValues: [
                { value: 'United States' },
                { value: 'mobile' },
                { value: 'iOS' },
                { value: 'Safari' },
                { value: '1920x1080' },
                { value: 'English' },
              ],
              metricValues: [
                { value: '5' },
                { value: '5' },
                { value: '0' },
                { value: '5' },
                { value: '2' },
              ],
            },
          ],
        });
      },
    });

    expect(summary.propertyId).toBe('545224328');
    expect(summary.overview.activeUsers).toBe(120);
    expect(summary.overview.userEngagementDurationSec).toBe(9200);
    expect(summary.korea.overview.activeUsers).toBe(80);
    expect(summary.korea.overview.engagedSessions).toBe(95);
    expect(summary.korea.avgEngagementPerSessionSec).toBe(89);
    expect(summary.korea.topPages[0]?.pagePath).toBe('/tools/us-stock-tax');
    expect(summary.trafficQuality.suspectedBotSessions).toBe(65);
    expect(summary.trafficQuality.humanLikelySessions).toBe(100);
    expect(summary.countries[0]).toMatchObject({ country: 'South Korea', sessions: 100, engagedSessions: 95 });
    expect(summary.daily[0]?.date).toBe('2026-12-15');
    expect(summary.topPages[0]?.pagePath).toBe('/investor-life');
    expect(summary.roundCustomEvents.map((e) => e.eventName)).toEqual([
      'life_play_start',
      'share_landing',
    ]);
  });

  it('classifies bot/resolution anomalies conservatively and renders split GA4 report in CLI', () => {
    expect(
      classifyGa4TechRowAnomalies({
        country: 'South Korea',
        deviceCategory: 'desktop',
        operatingSystem: 'Windows',
        browser: 'Chrome',
        screenResolution: '1920x1080',
        language: 'Korean',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 0,
        screenPageViews: 1,
        userEngagementDurationSec: 2,
      }),
    ).toEqual([]);

    expect(
      classifyGa4TechRowAnomalies({
        country: 'United States',
        deviceCategory: 'mobile',
        operatingSystem: 'iOS',
        browser: 'Safari',
        screenResolution: '1920x1080',
        language: 'English',
        activeUsers: 3,
        sessions: 3,
        engagedSessions: 0,
        screenPageViews: 3,
        userEngagementDurationSec: 2,
      }),
    ).toEqual(['mobile_desktop_resolution', 'non_kr_zero_engagement']);

    expect(
      classifyGa4TechRowAnomalies({
        country: '(not set)',
        deviceCategory: 'mobile',
        operatingSystem: 'Android',
        browser: 'Chrome',
        screenResolution: '1024x1024',
        language: 'English',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 1,
        screenPageViews: 2,
        userEngagementDurationSec: 1,
      }),
    ).toEqual([]);

    const overview = {
      activeUsers: 79,
      sessions: 83,
      screenPageViews: 92,
      engagedSessions: 8,
      engagementRate: 0.0964,
      averageSessionDurationSec: 28.9,
      userEngagementDurationSec: 1351,
    };
    const analysis = buildGa4TrafficQualityAnalysis(overview, [
      {
        country: 'South Korea',
        deviceCategory: 'desktop',
        operatingSystem: 'Windows',
        browser: 'Chrome',
        screenResolution: '1920x1080',
        language: 'Korean',
        activeUsers: 3,
        sessions: 7,
        engagedSessions: 7,
        screenPageViews: 15,
        userEngagementDurationSec: 1313,
      },
      {
        country: '(not set)',
        deviceCategory: 'mobile',
        operatingSystem: 'Android',
        browser: 'Chrome',
        screenResolution: '1024x1024',
        language: 'English',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 1,
        screenPageViews: 2,
        userEngagementDurationSec: 1,
      },
      {
        country: 'United States',
        deviceCategory: 'desktop',
        operatingSystem: 'Linux',
        browser: 'Chrome',
        screenResolution: '1600x1200',
        language: 'English',
        activeUsers: 75,
        sessions: 75,
        engagedSessions: 0,
        screenPageViews: 75,
        userEngagementDurationSec: 37,
      },
    ]);

    expect(analysis.trafficQuality.suspectedBotSessions).toBe(75);
    expect(analysis.trafficQuality.humanLikelySessions).toBe(8);
    expect(analysis.trafficQuality.humanLikelyEngagedRate).toBe(1);
    expect(analysis.engaged.nonKoreaEngagedSessions).toBe(1);
    expect(analysis.engaged.nonKoreaEngagedCountries).toEqual(['(not set)']);

    const formatted = formatHumanReport({
      authIdentity: 'OAuth Read-Only',
      authKind: 'authorized_user',
      ga4: {
        status: 'ok',
        discoveredProperties: [
          { propertyId: '545224328', displayName: 'portfolio-daily-eeed2', accountName: 'Default' },
        ],
        summary: {
          propertyId: '545224328',
          days: 28,
          startDate: '28daysAgo',
          endDate: 'today',
          overview,
          korea: {
            overview: {
              activeUsers: 3,
              sessions: 7,
              screenPageViews: 15,
              engagedSessions: 7,
              engagementRate: 1,
              averageSessionDurationSec: 316.9,
              userEngagementDurationSec: 1313,
            },
            avgEngagementPerSessionSec: 187.6,
            topPages: [
              {
                pagePath: '/investor-life',
                screenPageViews: 5,
                activeUsers: 2,
                averageSessionDurationSec: 432.3,
                engagedSessions: 5,
                userEngagementDurationSec: 1163,
              },
            ],
          },
          engaged: analysis.engaged,
          countries: analysis.countries,
          trafficQuality: analysis.trafficQuality,
          daily: [],
          topPages: [],
          channels: [],
          events: [],
          roundCustomEvents: [],
        },
      },
      gsc: { status: 'skipped', discoveredSites: [] },
    });

    expect(formatted).toContain('All Traffic: Users 79 | Sessions 83');
    expect(formatted).toContain('South Korea: Users 3 | Sessions 7');
    expect(formatted).toContain('Engaged Split: 8 engaged sessions');
    expect(formatted).toContain('Non-KR Engaged: 1 ((not set))');
    expect(formatted).toContain('Traffic Quality: Suspected Bot 75/83 (90.4%)');
    expect(formatted).toContain('Top Pages (South Korea):');
    expect(formatted).toContain('Bot / Resolution Anomalies (0 engaged):');
    expect(formatted).toContain('1600x1200: 75 sessions');
  });

  it('computes 2-day shifted Search Console range, prefers roundfolio.net, and parses metrics', async () => {
    const range = computeGscDateRange(7, new Date('2026-12-16T00:00:00Z'));
    expect(range).toEqual({ startDate: '2026-12-08', endDate: '2026-12-14' });

    const sites = await discoverSearchConsoleSites('tok', async () =>
      makeJsonResponse({
        siteEntry: [
          { siteUrl: 'https://other.example/', permissionLevel: 'siteRestrictedUser' },
          { siteUrl: 'sc-domain:roundfolio.net', permissionLevel: 'siteRestrictedUser' },
        ],
      }),
    );
    expect(selectPreferredGscSite(sites)?.siteUrl).toBe('sc-domain:roundfolio.net');

    let idx = 0;
    const gsc = await collectRoundGscSummary({
      accessToken: 'tok',
      siteUrl: 'sc-domain:roundfolio.net',
      days: 7,
      now: new Date('2026-12-16T00:00:00Z'),
      fetchImpl: async () => {
        idx += 1;
        if (idx === 1) {
          return makeJsonResponse({
            rows: [{ clicks: 38, impressions: 1420, ctr: 0.02676, position: 11.42 }],
          });
        }
        if (idx === 2) {
          return makeJsonResponse({
            rows: [
              { keys: ['2026-12-14'], clicks: 8, impressions: 240, ctr: 0.0333, position: 10.2 },
            ],
          });
        }
        if (idx === 3) {
          return makeJsonResponse({
            rows: [
              {
                keys: ['미국 주식 양도세 계산기'],
                clicks: 15,
                impressions: 400,
                ctr: 0.0375,
                position: 6.4,
              },
            ],
          });
        }
        return makeJsonResponse({
          rows: [
            {
              keys: ['https://roundfolio.net/tools/us-stock-tax'],
              clicks: 22,
              impressions: 620,
              ctr: 0.0355,
              position: 7.1,
            },
          ],
        });
      },
    });

    expect(gsc.totals.clicks).toBe(38);
    expect(gsc.topQueries[0]?.key).toBe('미국 주식 양도세 계산기');
    expect(gsc.topPages[0]?.key).toBe('https://roundfolio.net/tools/us-stock-tax');
  });

  it('handles partial access cleanly in CLI --check mode and rejects missing private key', async () => {
    expect(() =>
      loadAnalyticsCredentials({
        repoRoot: process.cwd(),
        keyJson: JSON.stringify({ client_email: 'a@b.com' }),
      }),
    ).toThrow(/missing PEM private_key/);

    const { credentials } = createEphemeralRsaCredentials();
    const cli = parseCliArgs(['--check', '--days', '14']);
    const result = await runRemoteAnalytics({
      cli,
      env: {
        GOOGLE_ANALYTICS_KEY_JSON: JSON.stringify({
          client_email: credentials.clientEmail,
          private_key: credentials.privateKey,
          token_uri: credentials.tokenUri,
        }),
      },
      fetchImpl: async (input) => {
        const url = String(input);
        if (url === 'https://oauth2.googleapis.com/token') {
          return makeJsonResponse({ access_token: 'tok', expires_in: 3600, token_type: 'Bearer' });
        }
        if (url.includes('accountSummaries')) {
          return makeJsonResponse({ accountSummaries: [] });
        }
        if (url.includes('/webmasters/v3/sites')) {
          return makeJsonResponse({
            siteEntry: [
              { siteUrl: 'sc-domain:roundfolio.net', permissionLevel: 'siteRestrictedUser' },
            ],
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
    });

    expect(result.ga4.status).toBe('no_access');
    expect(result.gsc.status).toBe('ok');
    const formatted = formatHumanReport(result);
    expect(formatted).toContain('NO ACCESS');
    expect(formatted).toContain('sc-domain:roundfolio.net');
  });
});
