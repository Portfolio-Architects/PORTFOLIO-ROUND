import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildGoogleAuthHeaders,
  createSignedJwtAssertion,
  describeCredentialIdentity,
  fetchGoogleAccessToken,
  GA4_READONLY_SCOPE,
  GSC_READONLY_SCOPE,
  loadAnalyticsCredentials,
  readResponseTextBounded,
  redactSecrets,
  sliceUtf16Safe,
  validateGoogleOAuthUrl,
  type GoogleServiceAccountCredentials,
} from '../../../scripts/analytics/google-auth.js';
import {
  buildGa4TrafficQualityAnalysis,
  buildOutreachBreakdown,
  classifyGa4TechRowAnomalies,
  classifyOutreachChannelFromHost,
  classifyOutreachChannelFromSource,
  collectRoundGa4Summary,
  discoverGa4Properties,
  isGaIgnoreProbeLandingPage,
  runGa4Report,
  selectPreferredGa4Property,
} from '../../../scripts/analytics/ga4-client.js';
import {
  collectRoundGscSummary,
  computeGscDateRange,
  discoverSearchConsoleSites,
  querySearchAnalytics,
  selectPreferredGscSite,
} from '../../../scripts/analytics/gsc-client.js';
import {
  buildToolConversionFunnel,
  mergeAttributionChannel,
  type Ga4ToolConversionFunnel,
} from '../../../scripts/analytics/ga4-traffic-quality.js';
import {
  buildToolConversionFunnel as buildToolConversionFunnelFromOutreach,
} from '../../../scripts/analytics/ga4-outreach-attribution.js';
import {
  formatHumanReport,
  formatReferrerLandingPath,
  loadDotEnvIfPresent,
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
        if (dims.includes('sessionSource') && dims.includes('sessionMedium')) {
          return makeJsonResponse({
            rows: [
              {
                dimensionValues: [
                  { value: 'Organic Search' },
                  { value: 'naver' },
                  { value: 'organic' },
                ],
                metricValues: [{ value: '50' }, { value: '42' }, { value: '38' }, { value: '4100' }],
              },
              {
                dimensionValues: [{ value: 'Referral' }, { value: 'm.blog.naver.com' }, { value: 'referral' }],
                metricValues: [{ value: '12' }, { value: '10' }, { value: '9' }, { value: '980' }],
              },
            ],
          });
        }
        if (dims.includes('pageReferrer') && isKorea) {
          return makeJsonResponse({
            rows: [
              {
                dimensionValues: [{ value: '' }, { value: '/' }],
                metricValues: [{ value: '10' }, { value: '8' }, { value: '5' }, { value: '120' }],
              },
              {
                dimensionValues: [{ value: 'https://roundfolio.net/' }, { value: '/tools/us-stock-tax' }],
                metricValues: [{ value: '15' }, { value: '12' }, { value: '11' }, { value: '1500' }],
              },
              {
                dimensionValues: [
                  { value: 'https://search.naver.com/search.naver?query=test' },
                  { value: '/tools/us-stock-tax' },
                ],
                metricValues: [{ value: '22' }, { value: '20' }, { value: '18' }, { value: '2300' }],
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
                dimensionValues: [{ value: 'briefing_read_depth' }],
                metricValues: [{ value: '31' }, { value: '24' }],
              },
              {
                dimensionValues: [{ value: 'briefing_bridge_click' }],
                metricValues: [{ value: '14' }, { value: '11' }],
              },
              {
                dimensionValues: [{ value: 'tool_briefing_click' }],
                metricValues: [{ value: '9' }, { value: '7' }],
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
    expect(summary.sources?.[0]).toMatchObject({
      channel: 'Organic Search',
      source: 'naver',
      medium: 'organic',
      sessions: 50,
    });
    expect(summary.koreaReferrers).toHaveLength(2);
    expect(summary.koreaReferrers?.[0]).toMatchObject({
      referrerType: 'external',
      landingPage: '/tools/us-stock-tax',
      sessions: 22,
    });
    expect(summary.koreaReferrers?.[1]).toMatchObject({
      referrerType: 'internal',
      pageReferrer: 'https://roundfolio.net/',
    });
    expect(summary.roundCustomEvents.map((e) => e.eventName)).toEqual([
      'life_play_start',
      'briefing_read_depth',
      'briefing_bridge_click',
      'tool_briefing_click',
      'share_landing',
    ]);
  });

  it('classifies bot/resolution anomalies accurately and renders split GA4 report in CLI', () => {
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

    // Genuine overseas human engaged session must NOT be flagged
    expect(
      classifyGa4TechRowAnomalies({
        country: 'Japan',
        deviceCategory: 'desktop',
        operatingSystem: 'macOS',
        browser: 'Safari',
        screenResolution: '1440x900',
        language: 'Japanese',
        landingPage: '/investor-life',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 1,
        screenPageViews: 2,
        userEngagementDurationSec: 95,
      }),
    ).toEqual([]);

    const overview = {
      activeUsers: 79,
      sessions: 83,
      screenPageViews: 92,
      engagedSessions: 8,
      engagementRate: 0.0964,
      averageSessionDurationSec: 28.9,
      userEngagementDurationSec: 1408,
    };
    const analysis = buildGa4TrafficQualityAnalysis(overview, [
      {
        country: 'South Korea',
        deviceCategory: 'desktop',
        operatingSystem: 'Windows',
        browser: 'Chrome',
        screenResolution: '1920x1080',
        language: 'Korean',
        landingPage: '/investor-life',
        activeUsers: 3,
        sessions: 7,
        engagedSessions: 7,
        screenPageViews: 15,
        userEngagementDurationSec: 1313,
      },
      {
        country: 'Japan',
        deviceCategory: 'desktop',
        operatingSystem: 'macOS',
        browser: 'Safari',
        screenResolution: '1440x900',
        language: 'Japanese',
        landingPage: '/investor-life',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 1,
        screenPageViews: 2,
        userEngagementDurationSec: 95,
      },
      {
        country: 'United States',
        deviceCategory: 'desktop',
        operatingSystem: 'Linux',
        browser: 'Chrome',
        screenResolution: '1600x1200',
        language: 'English',
        landingPage: '/',
        activeUsers: 75,
        sessions: 75,
        engagedSessions: 0,
        screenPageViews: 75,
        userEngagementDurationSec: 37,
      },
    ]);

    expect(analysis.trafficQuality.suspectedBotSessions).toBe(75);
    expect(analysis.trafficQuality.suspectedBotEngagedSessions).toBe(0);
    expect(analysis.trafficQuality.humanLikelySessions).toBe(8);
    expect(analysis.trafficQuality.humanLikelyEngagedRate).toBe(1);
    expect(analysis.engaged.nonKoreaEngagedSessions).toBe(1);
    expect(analysis.engaged.nonKoreaEngagedCountries).toEqual(['Japan']);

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
    expect(formatted).toContain('Non-KR Engaged: 1 (Japan)');
    expect(formatted).toContain('Traffic Quality: Suspected Bot 75/83 (90.4%)');
    expect(formatted).toContain('Top Pages (South Korea):');
    expect(formatted).toContain('Bot / Resolution Anomalies:');
    expect(formatted).toContain('1600x1200: 75 sessions');
  });

  it('classifies mobile_desktop_resolution, headless_viewport, and gtm_probe as bots even when engagedSessions > 0', async () => {
    // 1. Hard bot signals trigger regardless of engagedSessions > 0
    expect(
      classifyGa4TechRowAnomalies({
        country: 'United States',
        deviceCategory: 'mobile',
        operatingSystem: 'Android',
        browser: 'Chrome',
        screenResolution: '1600x1200',
        language: 'English',
        landingPage: '/',
        activeUsers: 2,
        sessions: 2,
        engagedSessions: 2,
        screenPageViews: 2,
        userEngagementDurationSec: 34,
      }),
    ).toEqual(['mobile_desktop_resolution', 'headless_viewport']);

    expect(
      classifyGa4TechRowAnomalies({
        country: 'United States',
        deviceCategory: 'desktop',
        operatingSystem: 'Linux',
        browser: 'Chrome',
        screenResolution: '1600x1333',
        language: 'English',
        landingPage: '/',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 1,
        screenPageViews: 1,
        userEngagementDurationSec: 10,
      }),
    ).toEqual(['headless_viewport']);

    expect(
      classifyGa4TechRowAnomalies({
        country: '(not set)',
        deviceCategory: 'mobile',
        operatingSystem: 'Android',
        browser: 'Chrome',
        screenResolution: '1024x1024',
        language: 'English',
        landingPage: '/?gtm_latency=1',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 1,
        screenPageViews: 2,
        userEngagementDurationSec: 1,
      }),
    ).toEqual(['mobile_desktop_resolution', 'gtm_probe']);

    expect(
      classifyGa4TechRowAnomalies({
        country: 'United States',
        deviceCategory: 'desktop',
        operatingSystem: 'Windows',
        browser: 'Chrome',
        screenResolution: '1920x1080',
        language: 'English',
        landingPage: '/tools/us-stock-tax?foo=1&gtm_latency=1#top',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 1,
        screenPageViews: 1,
        userEngagementDurationSec: 12,
      }),
    ).toEqual(['gtm_probe']);

    // False-positive guards for gtm_probe query param and soft signals on engaged human sessions
    for (const safeLanding of ['/?not_gtm_latency=1', '/briefings/gtm_latency-guide', '/?foo=1#?gtm_latency=1']) {
      expect(
        classifyGa4TechRowAnomalies({
          country: 'United States',
          deviceCategory: 'desktop',
          operatingSystem: 'Windows',
          browser: 'Chrome',
          screenResolution: '1920x1080',
          language: 'English',
          landingPage: safeLanding,
          activeUsers: 1,
          sessions: 1,
          engagedSessions: 1,
          screenPageViews: 1,
          userEngagementDurationSec: 40,
        }),
      ).toEqual([]);
    }

    expect(
      classifyGa4TechRowAnomalies({
        country: 'South Korea',
        deviceCategory: 'desktop',
        operatingSystem: '(not set)',
        browser: '(not set)',
        screenResolution: '1920x1080',
        language: 'Korean',
        landingPage: '/',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 1,
        screenPageViews: 2,
        userEngagementDurationSec: 60,
      }),
    ).toEqual([]);

    // 1b. ga_ignore_probe and low-dwell non-KR missing OS/browser bots are caught even when engagedSessions > 0
    for (const probeLanding of [
      '/?ga_ignore=1`',
      '/?ga_ignore=1%60',
      '/?ga_ignore=1',
      '/research?foo=1&ga_ignore=true#top',
      '/?ga_ignore=0%60',
    ]) {
      expect(isGaIgnoreProbeLandingPage(probeLanding)).toBe(true);
    }
    for (const safeGaIgnoreLanding of [
      '/',
      '/?ga_ignore=0',
      '/?ga_ignore=false',
      '/?not_ga_ignore=1',
      '/briefings/ga_ignore-guide',
      '/?foo=1#?ga_ignore=1',
    ]) {
      expect(isGaIgnoreProbeLandingPage(safeGaIgnoreLanding)).toBe(false);
    }

    // Dec 25 Council Bluffs bot pattern: (not set)/(not set) OS+browser + /?ga_ignore=1` + 1.5s/sess
    expect(
      classifyGa4TechRowAnomalies({
        country: 'United States',
        deviceCategory: 'desktop',
        operatingSystem: '(not set)',
        browser: '(not set)',
        screenResolution: '1536x864',
        language: 'English',
        landingPage: '/?ga_ignore=1`',
        activeUsers: 2,
        sessions: 2,
        engagedSessions: 2,
        screenPageViews: 4,
        userEngagementDurationSec: 3,
      }),
    ).toEqual(['ga_ignore_probe', 'missing_client_metadata']);

    // Same non-KR (not set)/(not set) low-dwell engaged bot even on plain `/`
    expect(
      classifyGa4TechRowAnomalies({
        country: 'United States',
        deviceCategory: 'desktop',
        operatingSystem: '(not set)',
        browser: '(not set)',
        screenResolution: '1920x1080',
        language: 'English',
        landingPage: '/',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 1,
        screenPageViews: 2,
        userEngagementDurationSec: 1,
      }),
    ).toEqual(['missing_client_metadata']);

    // False-positive guard: non-KR privacy browser with genuine reading dwell (>5s/sess) stays human-likely
    expect(
      classifyGa4TechRowAnomalies({
        country: 'United States',
        deviceCategory: 'desktop',
        operatingSystem: '(not set)',
        browser: '(not set)',
        screenResolution: '1920x1080',
        language: 'English',
        landingPage: '/',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 1,
        screenPageViews: 2,
        userEngagementDurationSec: 45,
      }),
    ).toEqual([]);

    // 2. buildGa4TrafficQualityAnalysis excludes engaged bots from engaged split & humanLikelyEngagedRate
    const overview = {
      activeUsers: 116,
      sessions: 122,
      screenPageViews: 132,
      engagedSessions: 14,
      engagementRate: 0.1148,
      averageSessionDurationSec: 21.1,
      userEngagementDurationSec: 1508,
    };
    const analysis = buildGa4TrafficQualityAnalysis(overview, [
      {
        country: 'South Korea',
        deviceCategory: 'desktop',
        operatingSystem: 'Windows',
        browser: 'Chrome',
        screenResolution: '1920x1080',
        language: 'Korean',
        landingPage: '/investor-life',
        activeUsers: 5,
        sessions: 12,
        engagedSessions: 10,
        screenPageViews: 20,
        userEngagementDurationSec: 1389,
      },
      {
        country: 'United States',
        deviceCategory: 'desktop',
        operatingSystem: 'Windows',
        browser: 'Chrome',
        screenResolution: '1920x1080',
        language: 'English',
        landingPage: '/',
        activeUsers: 3,
        sessions: 3,
        engagedSessions: 0,
        screenPageViews: 3,
        userEngagementDurationSec: 15,
      },
      {
        country: 'United States',
        deviceCategory: 'mobile',
        operatingSystem: 'Android',
        browser: 'Chrome',
        screenResolution: '1600x1200',
        language: 'English',
        landingPage: '/',
        activeUsers: 2,
        sessions: 2,
        engagedSessions: 2,
        screenPageViews: 2,
        userEngagementDurationSec: 34,
      },
      {
        country: 'United States',
        deviceCategory: 'desktop',
        operatingSystem: 'Linux',
        browser: 'Chrome',
        screenResolution: '1600x1333',
        language: 'English',
        landingPage: '/',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 1,
        screenPageViews: 1,
        userEngagementDurationSec: 10,
      },
      {
        country: '(not set)',
        deviceCategory: 'mobile',
        operatingSystem: 'Android',
        browser: 'Chrome',
        screenResolution: '1024x1024',
        language: 'English',
        landingPage: '/?gtm_latency=1',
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
        landingPage: '/',
        activeUsers: 103,
        sessions: 103,
        engagedSessions: 0,
        screenPageViews: 103,
        userEngagementDurationSec: 35,
      },
    ]);

    expect(analysis.trafficQuality.suspectedBotSessions).toBe(107);
    expect(analysis.trafficQuality.suspectedBotEngagedSessions).toBe(4);
    expect(analysis.trafficQuality.humanLikelySessions).toBe(15);
    expect(analysis.trafficQuality.humanLikelyEngagedRate).toBe(0.6667);
    expect(analysis.trafficQuality.reasonCounts.gtm_probe).toBe(1);
    expect(analysis.engaged.engagedSessions).toBe(10);
    expect(analysis.engaged.nonKoreaEngagedSessions).toBe(0);
    expect(analysis.engaged.nonKoreaEngagedCountries).toEqual([]);
    expect(analysis.engaged.userEngagementDurationSec).toBe(1389);
    expect(analysis.engaged.avgEngagementPerEngagedSessionSec).toBe(138.9);

    // 3. When 100% of engaged sessions are bots, engaged duration & avg drop cleanly to 0
    const allBotEngaged = buildGa4TrafficQualityAnalysis(
      {
        activeUsers: 2,
        sessions: 2,
        screenPageViews: 2,
        engagedSessions: 2,
        engagementRate: 1,
        averageSessionDurationSec: 17,
        userEngagementDurationSec: 34,
      },
      [
        {
          country: 'United States',
          deviceCategory: 'mobile',
          operatingSystem: 'Android',
          browser: 'Chrome',
          screenResolution: '1600x1200',
          language: 'English',
          landingPage: '/',
          activeUsers: 2,
          sessions: 2,
          engagedSessions: 2,
          screenPageViews: 2,
          userEngagementDurationSec: 34,
        },
      ],
    );
    expect(allBotEngaged.engaged.engagedSessions).toBe(0);
    expect(allBotEngaged.engaged.userEngagementDurationSec).toBe(0);
    expect(allBotEngaged.engaged.avgEngagementPerEngagedSessionSec).toBe(0);
    expect(allBotEngaged.trafficQuality.humanLikelySessions).toBe(0);
    expect(allBotEngaged.trafficQuality.humanLikelyEngagedRate).toBe(0);

    // 4. collectRoundGa4Summary includes landingPagePlusQueryString and catches /?gtm_latency=1 end-to-end
    let capturedTechDims: string[] = [];
    let capturedTechLimit = 0;
    const summary = await collectRoundGa4Summary({
      accessToken: 'tok',
      propertyId: '545224328',
      days: 28,
      fetchImpl: async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          dimensions?: Array<{ name: string }>;
          limit?: number;
        };
        const dims = (body.dimensions ?? []).map((d) => d.name);
        if (dims.length === 0) {
          return makeJsonResponse({
            rows: [
              {
                metricValues: [
                  { value: '1' },
                  { value: '1' },
                  { value: '2' },
                  { value: '1' },
                  { value: '1' },
                  { value: '1' },
                  { value: '1' },
                ],
              },
            ],
          });
        }
        if (dims.includes('screenResolution')) {
          capturedTechDims = dims;
          capturedTechLimit = body.limit ?? 0;
          return makeJsonResponse({
            rows: [
              {
                dimensionValues: [
                  { value: '(not set)' },
                  { value: 'desktop' },
                  { value: 'Windows' },
                  { value: 'Chrome' },
                  { value: '1920x1080' },
                  { value: 'English' },
                  { value: '/?gtm_latency=1' },
                ],
                metricValues: [
                  { value: '1' },
                  { value: '1' },
                  { value: '1' },
                  { value: '2' },
                  { value: '1' },
                ],
              },
            ],
          });
        }
        return makeJsonResponse({ rows: [] });
      },
    });
    expect(capturedTechDims).toContain('landingPagePlusQueryString');
    expect(capturedTechLimit).toBeGreaterThanOrEqual(250);
    expect(summary.trafficQuality.suspectedBotSessions).toBe(1);
    expect(summary.trafficQuality.suspectedBotEngagedSessions).toBe(1);
    expect(summary.trafficQuality.reasonCounts.gtm_probe).toBe(1);
    expect(summary.engaged.engagedSessions).toBe(0);

    const formatted = formatHumanReport({
      authIdentity: 'OAuth Read-Only',
      authKind: 'authorized_user',
      ga4: { status: 'ok', discoveredProperties: [], summary },
      gsc: { status: 'skipped', discoveredSites: [] },
    });
    expect(formatted).toContain('Engaged Split: 0 engaged sessions (excl. 1 bot)');
    expect(formatted).toContain('Suspected Bot 1/1 (100.0%, incl. 1 engaged)');
    expect(formatted).toContain('/?gtm_latency=1');
    expect(formatted).toContain('[gtm_probe]');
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

  it('hardens GSC hostname matching, non-finite date windows, and GA4 traffic quality non-finite metrics (RSI Cycle 23)', () => {
    // Lookalike hostname containing preferredDomain as a substring must NOT be preferred over real host
    const selected = selectPreferredGscSite(
      [
        { siteUrl: 'https://roundfolio.net.evil.example/', permissionLevel: 'siteOwner' },
        { siteUrl: 'https://www.roundfolio.net/', permissionLevel: 'siteOwner' },
      ],
      'roundfolio.net',
    );
    expect(selected?.siteUrl).toBe('https://www.roundfolio.net/');

    // Non-finite days must default cleanly to 28 days instead of producing NaN-NaN-NaN
    const range = computeGscDateRange(Number.NaN, new Date('2026-12-20T00:00:00.000Z'));
    expect(range).toEqual({ startDate: '2026-11-21', endDate: '2026-12-18' });

    // Non-finite/negative GA4 metrics must never poison rates into NaN
    const quality = buildGa4TrafficQualityAnalysis(
      {
        activeUsers: Number.NaN,
        sessions: Number.NaN,
        screenPageViews: 0,
        engagedSessions: -5,
        engagementRate: Number.NaN,
        averageSessionDurationSec: Number.NaN,
        userEngagementDurationSec: Number.NaN,
      },
      [
        {
          country: 'United States',
          deviceCategory: 'desktop',
          operatingSystem: '(not set)',
          browser: '(not set)',
          screenResolution: '800x600',
          language: 'English',
          activeUsers: Number.NaN,
          sessions: 4,
          engagedSessions: 0,
          screenPageViews: 4,
          userEngagementDurationSec: 0,
        },
      ],
    );
    expect(quality.trafficQuality.totalSessions).toBe(4);
    expect(quality.trafficQuality.suspectedBotSessions).toBe(4);
    expect(quality.trafficQuality.suspectedBotShare).toBe(1);
    expect(Number.isFinite(quality.trafficQuality.humanLikelyEngagedRate)).toBe(true);
    expect(Number.isFinite(quality.engaged.avgEngagementPerEngagedSessionSec)).toBe(true);
  });

  it('rejects untrusted OAuth endpoints, redacts leaked secrets, and guards NaN days/metrics (RSI Cycle 77)', async () => {
    // Untrusted token_uri / auth_uri must be rejected to prevent secret exfiltration
    expect(() =>
      loadAnalyticsCredentials({
        repoRoot: process.cwd(),
        keyJson: JSON.stringify({
          type: 'authorized_user',
          client_id: '123.apps.googleusercontent.com',
          client_secret: 'secret-val',
          refresh_token: '1//refresh',
          token_uri: 'https://evil.attacker.example/steal',
        }),
      }),
    ).toThrow(/untrusted host/i);

    expect(() =>
      parseDesktopOAuthClientJson({
        installed: {
          client_id: '123.apps.googleusercontent.com',
          client_secret: 'secret-val',
          auth_uri: 'https://evil.attacker.example/auth',
        },
      }),
    ).toThrow(/untrusted host/i);

    expect(() =>
      validateGoogleOAuthUrl('https://user:pass@oauth2.googleapis.com/token', 'https://oauth2.googleapis.com/token', 'token_uri'),
    ).toThrow(/untrusted host/i);

    // OAuth & API errors redact reflected secrets
    await expect(
      fetchGoogleAccessToken({
        credentials: {
          kind: 'authorized_user',
          clientId: 'cid',
          clientSecret: 'super-secret-oauth-999',
          refreshToken: '1//refresh-secret-token',
          tokenUri: 'https://oauth2.googleapis.com/token',
        },
        scopes: [GA4_READONLY_SCOPE],
        fetchImpl: async () =>
          new Response('bad client_secret=super-secret-oauth-999 refresh=1//refresh-secret-token', {
            status: 400,
          }),
      }),
    ).rejects.toThrow(/\[REDACTED\]/);

    try {
      await discoverGa4Properties('ya29.super-secret-ga4-tok', async () =>
        new Response('invalid token ya29.super-secret-ga4-tok', { status: 401 }),
      );
      expect.unreachable('discoverGa4Properties should have rejected');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toContain('ya29.super-secret-ga4-tok');
      expect(msg).toContain('[REDACTED]');
    }

    // NaN days in GA4 and GSC summary helpers fall back cleanly to 28 instead of NaNdaysAgo
    let capturedGa4StartDate = '';
    const ga4NanDays = await collectRoundGa4Summary({
      accessToken: 'tok',
      propertyId: '545224328',
      days: Number.NaN,
      fetchImpl: async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          dateRanges?: Array<{ startDate?: string }>;
        };
        if (!capturedGa4StartDate) capturedGa4StartDate = body.dateRanges?.[0]?.startDate ?? '';
        return makeJsonResponse({ rows: [] });
      },
    });
    expect(ga4NanDays.days).toBe(28);
    expect(capturedGa4StartDate).toBe('28daysAgo');

    // Blank siteUrl is rejected in querySearchAnalytics and non-finite GSC totals are sanitized
    await expect(
      querySearchAnalytics('tok', '   ', { startDate: '2026-12-01', endDate: '2026-12-07' }),
    ).rejects.toThrow(/must not be empty/i);

    const gscNanSummary = await collectRoundGscSummary({
      accessToken: 'tok',
      siteUrl: '  sc-domain:roundfolio.net  ',
      days: Number.NaN,
      now: new Date('2026-12-16T00:00:00Z'),
      fetchImpl: async () =>
        makeJsonResponse({
          rows: [{ clicks: Number.NaN, impressions: -10, ctr: Number.POSITIVE_INFINITY, position: -3 }],
        }),
    });
    expect(gscNanSummary.days).toBe(28);
    expect(gscNanSummary.siteUrl).toBe('sc-domain:roundfolio.net');
    expect(gscNanSummary.totals).toEqual({ clicks: 0, impressions: 0, ctr: 0, position: 0 });

    // Direct call to classifyGa4TechRowAnomalies guards NaN numeric fields cleanly
    expect(
      classifyGa4TechRowAnomalies({
        country: 'United States',
        deviceCategory: 'desktop',
        operatingSystem: 'Linux',
        browser: 'Chrome',
        screenResolution: '1600x1200',
        language: 'English',
        activeUsers: Number.NaN,
        sessions: Number.NaN,
        engagedSessions: Number.NaN,
        screenPageViews: 1,
        userEngagementDurationSec: Number.NaN,
      }),
    ).toEqual([]);

    // CLI supports --flag=value form and loadDotEnvIfPresent strips BOM/export/comments & blocks __proto__
    expect(parseCliArgs(['--days=14', '--property=545224328', '--site=sc-domain:roundfolio.net'])).toEqual({
      days: 14,
      checkOnly: false,
      ga4Only: false,
      gscOnly: false,
      json: false,
      propertyId: '545224328',
      siteUrl: 'sc-domain:roundfolio.net',
    });

    const envDir = fs.mkdtempSync(path.join(os.tmpdir(), 'analytics-dotenv-test-'));
    const envKey = 'ROUND_TEST_CYCLE77_ANALYTICS_KEY';
    const prevVal = process.env[envKey];
    delete process.env[envKey];
    try {
      fs.writeFileSync(
        path.join(envDir, '.env'),
        `\uFEFFexport ${envKey}=hello_world # inline comment\n__proto__=polluted\n`,
        'utf8',
      );
      loadDotEnvIfPresent(envDir);
      expect(process.env[envKey]).toBe('hello_world');
      expect(Object.prototype.hasOwnProperty.call(process.env, '__proto__')).toBe(false);
    } finally {
      if (prevVal === undefined) {
        delete process.env[envKey];
      } else {
        process.env[envKey] = prevVal;
      }
      fs.rmSync(envDir, { recursive: true, force: true });
    }
  });

  it('prevents 90-day daily truncation, flag swallowing, CRLF auth headers, invalid GSC dates/paths, and malformed GA4 rows (RSI Cycle 84)', async () => {
    // 1. GA4 & GSC daily time-series limits scale with `days > 90` instead of silently truncating at 90
    let ga4DailyLimit = 0;
    await collectRoundGa4Summary({
      accessToken: 'tok',
      propertyId: '545224328',
      days: 180,
      fetchImpl: async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          dimensions?: Array<{ name: string }>;
          limit?: number;
        };
        if (body.dimensions?.[0]?.name === 'date') {
          ga4DailyLimit = body.limit ?? 0;
        }
        return makeJsonResponse({ rows: [] });
      },
    });
    expect(ga4DailyLimit).toBeGreaterThanOrEqual(180);

    let gscDailyLimit = 0;
    await collectRoundGscSummary({
      accessToken: 'tok',
      siteUrl: 'sc-domain:roundfolio.net',
      days: 180,
      now: new Date('2026-12-16T00:00:00Z'),
      fetchImpl: async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          dimensions?: string[];
          rowLimit?: number;
        };
        if (body.dimensions?.[0] === 'date') {
          gscDailyLimit = body.rowLimit ?? 0;
        }
        return makeJsonResponse({ rows: [] });
      },
    });
    expect(gscDailyLimit).toBeGreaterThanOrEqual(180);

    // 2. parseCliArgs does not consume a following `--flag` as the value of --days/--property/--site
    expect(parseCliArgs(['--days', '--json', '--property', '--check', '--site', '--ga4-only'])).toEqual({
      days: 28,
      checkOnly: true,
      ga4Only: true,
      gscOnly: false,
      json: true,
      propertyId: undefined,
      siteUrl: undefined,
    });

    // 3. Auth header validation, Bearer redaction, UTF-16 safe slicing, array/NUL credential guards, and NaN JWT iat
    expect(() => buildGoogleAuthHeaders('tok\r\nX-Inject: 1')).toThrow(/Invalid Google OAuth access token/);
    expect(() => buildGoogleAuthHeaders('tok', 'proj\nBad: 1')).toThrow(/Invalid Google quota project ID/);
    expect(redactSecrets('Authorization: Bearer super-secret-tok', [])).toBe('Authorization: Bearer [REDACTED]');
    expect(sliceUtf16Safe('abc🚀def', 4)).toBe('abc');
    expect(sliceUtf16Safe('abc🚀def', 5)).toBe('abc🚀');

    expect(() =>
      loadAnalyticsCredentials({ repoRoot: process.cwd(), keyJson: '[]' }),
    ).toThrow(/expected an object/i);
    expect(() =>
      loadAnalyticsCredentials({ repoRoot: process.cwd(), keyPath: 'bad\0path.json' }),
    ).toThrow(/NUL byte/i);
    expect(() => parseDesktopOAuthClientJson([])).toThrow(/must be an object/i);

    const { credentials } = createEphemeralRsaCredentials();
    const jwtWithNanNow = createSignedJwtAssertion({
      credentials,
      scopes: [GA4_READONLY_SCOPE],
      nowSeconds: Number.NaN,
    });
    const jwtPayload = JSON.parse(
      Buffer.from(jwtWithNanNow.split('.')[1]!, 'base64url').toString('utf8'),
    ) as { iat: number; exp: number };
    expect(Number.isFinite(jwtPayload.iat)).toBe(true);
    expect(jwtPayload.exp - jwtPayload.iat).toBe(3600);

    // 4. GSC guards Invalid Date, empty preferredDomain, and path-traversal/control siteUrl
    const invalidDateRange = computeGscDateRange(7, new Date('not-a-date'));
    expect(invalidDateRange.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(invalidDateRange.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(
      selectPreferredGscSite(
        [{ siteUrl: 'https://first.example/', permissionLevel: 'siteOwner' }],
        '   ',
      )?.siteUrl,
    ).toBe('https://first.example/');
    await expect(
      querySearchAnalytics('tok', '..', { startDate: '2026-12-01', endDate: '2026-12-07' }),
    ).rejects.toThrow(/Invalid Search Console siteUrl/);

    // 5. GA4 traffic quality guards undefined string fields, clamps engagementRate <= 1, and sorts deterministically
    const malformedRow = {
      country: undefined,
      deviceCategory: undefined,
      operatingSystem: undefined,
      browser: undefined,
      screenResolution: undefined,
      language: undefined,
      activeUsers: 2,
      sessions: 2,
      engagedSessions: 0,
      screenPageViews: 2,
      userEngagementDurationSec: 0,
    } as unknown as Parameters<typeof classifyGa4TechRowAnomalies>[0];
    expect(classifyGa4TechRowAnomalies(malformedRow)).toEqual([
      'missing_client_metadata',
      'non_kr_zero_engagement',
    ]);

    const quality = buildGa4TrafficQualityAnalysis(
      {
        activeUsers: 10,
        sessions: 10,
        screenPageViews: 20,
        engagedSessions: 10,
        engagementRate: Number.NaN,
        averageSessionDurationSec: 30,
        userEngagementDurationSec: 300,
      },
      [
        {
          country: 'Japan',
          deviceCategory: 'desktop',
          operatingSystem: 'macOS',
          browser: 'Chrome',
          screenResolution: '1440x900',
          language: 'Japanese',
          activeUsers: 2,
          sessions: 2,
          engagedSessions: 5, // intentionally > sessions to test clamp
          screenPageViews: 4,
          userEngagementDurationSec: 120,
        },
        {
          country: 'Canada',
          deviceCategory: 'desktop',
          operatingSystem: 'Windows',
          browser: 'Chrome',
          screenResolution: '1920x1080',
          language: 'English',
          activeUsers: 2,
          sessions: 2,
          engagedSessions: 5,
          screenPageViews: 4,
          userEngagementDurationSec: 120,
        },
      ],
    );
    expect(quality.countries.map((c) => c.country)).toEqual(['Canada', 'Japan']);
    expect(quality.countries[0]?.engagementRate).toBe(1);
    expect(quality.engaged.nonKoreaEngagedCountries).toEqual(['Canada', 'Japan']);
  });

  it('hardens locked streams, lone-surrogate GSC URLs/secrets, non-string OAuth scope, directory key paths, and CLI error redaction (RSI Cycle 98)', async () => {
    // 1. Locked response body returns '' cleanly instead of throwing TypeError
    const lockedRes = new Response('{"ok":true}');
    const heldReader = lockedRes.body!.getReader();
    try {
      expect(await readResponseTextBounded(lockedRes, 1024)).toBe('');
    } finally {
      heldReader.releaseLock();
      await lockedRes.body?.cancel().catch(() => {});
    }

    // 2. redactSecrets handles lone-surrogate secrets & non-string input without URIError/TypeError
    expect(redactSecrets('token=abc\uD800xyz', ['abc\uD800xyz'])).toBe('token=[REDACTED]');
    expect(redactSecrets(null as unknown as string, ['secret'])).toBe('');

    // 3. loadAnalyticsCredentials rejects a directory path cleanly instead of EISDIR
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'round-ga-dir-'));
    try {
      expect(() =>
        loadAnalyticsCredentials({ repoRoot: tempDir, keyPath: tempDir }),
      ).toThrow(/credential file not found/);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }

    // 4. parseDesktopOAuthClientJson ignores array installed/web containers; non-string scope falls back cleanly
    expect(
      parseDesktopOAuthClientJson({
        installed: [],
        client_id: 'cid-root',
        client_secret: 'csec-root',
      }).clientId,
    ).toBe('cid-root');
    const saved = await exchangeAuthorizationCodeForRefreshToken({
      client: {
        clientId: 'cid-1',
        clientSecret: 'csec-1',
        authUri: 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUri: 'https://oauth2.googleapis.com/token',
      },
      code: 'code-1',
      redirectUri: 'http://127.0.0.1:9999/oauth2callback',
      codeVerifier: 'verifier-1',
      fetchImpl: async () =>
        makeJsonResponse({ refresh_token: 'rt-ok-1', scope: 12345 }),
    });
    expect(saved.scopes).toEqual([GA4_READONLY_SCOPE, GSC_READONLY_SCOPE]);

    // 5. GSC rejects lone-surrogate siteUrl before encodeURIComponent & guards non-string GA4 propertyId
    await expect(
      querySearchAnalytics('tok', 'https://example.com/\uD800', {
        startDate: '2026-12-01',
        endDate: '2026-12-07',
      }),
    ).rejects.toThrow(/Invalid Search Console siteUrl/);
    await expect(
      runGa4Report('tok', null as unknown as string, {
        dateRanges: [{ startDate: '7daysAgo', endDate: 'today' }],
        metrics: [{ name: 'sessions' }],
      }),
    ).rejects.toThrow(/Invalid GA4 property ID/);

    // 6. runRemoteAnalytics redacts credentials/tokens leaked inside caught GA4/GSC errors
    const leakedSecret = 'super-secret-oauth-client-98';
    const leakedToken = 'ya29.super-secret-access-token-98';
    const res = await runRemoteAnalytics({
      cli: { days: 7, checkOnly: true, ga4Only: false, gscOnly: false, json: false },
      env: {
        GOOGLE_ANALYTICS_KEY_JSON: JSON.stringify({
          type: 'authorized_user',
          client_id: 'cid-98',
          client_secret: leakedSecret,
          refresh_token: 'rt-secret-98',
        }),
      },
      fetchImpl: async (input) => {
        const u = String(input);
        if (u.includes('oauth2.googleapis.com/token')) {
          return makeJsonResponse({ access_token: leakedToken, expires_in: 3600 });
        }
        throw new Error(`upstream failed with ${leakedSecret} and ${leakedToken}`);
      },
    });
    expect(res.ga4.status).toBe('error');
    expect(res.ga4.message).not.toContain(leakedSecret);
    expect(res.ga4.message).not.toContain(leakedToken);
    expect(res.ga4.message).toContain('[REDACTED]');
    expect(res.gsc.status).toBe('error');
    expect(res.gsc.message).not.toContain(leakedSecret);
    expect(res.gsc.message).not.toContain(leakedToken);
  });

  it('Cycle 116: analytics 전 모듈이 비ASCII 헤더·네트워크 오류 시크릿 노출·비배열 rows·-0·nullish 입력을 안전하게 방어한다', async () => {
    // 1. google-auth.ts: non-ASCII / lone-surrogate auth headers & OAuth URL, null res/secrets, non-array scopes
    expect(() => buildGoogleAuthHeaders('ya29.한글토큰')).toThrow(/Invalid Google OAuth access token/);
    expect(() => buildGoogleAuthHeaders('ya29.tok\uD800')).toThrow(/Invalid Google OAuth access token/);
    expect(() => buildGoogleAuthHeaders('ya29.valid', 'proj\u00a0id')).toThrow(/Invalid Google quota project ID/);
    expect(() => buildGoogleAuthHeaders('ya29.valid', undefined, 'application/json\r\nX: 1')).toThrow(/Invalid Content-Type/);
    expect(() =>
      validateGoogleOAuthUrl('https://oauth2.googleapis.com/\uD800', 'https://oauth2.googleapis.com/token'),
    ).toThrow(/malformed surrogate/);
    expect(await readResponseTextBounded(null as unknown as Response, 1024)).toBe('');
    expect(redactSecrets('Authorization: Bearer secret116', null as unknown as string[])).toBe(
      'Authorization: Bearer [REDACTED]',
    );
    const { credentials } = createEphemeralRsaCredentials();
    expect(() =>
      createSignedJwtAssertion({ credentials, scopes: null as unknown as string[] }),
    ).toThrow(/At least one OAuth scope/);

    // 2. Network-error secret redaction in OAuth, GA4, GSC, and login code exchange
    const sec116 = 'secret-net-leak-116';
    const tok116 = 'ya29.net-token-leak-116';
    try {
      await fetchGoogleAccessToken({
        credentials: {
          kind: 'authorized_user',
          clientId: 'cid-116',
          clientSecret: sec116,
          refreshToken: 'rt-116-secret',
          tokenUri: 'https://oauth2.googleapis.com/token',
        },
        scopes: [GA4_READONLY_SCOPE],
        fetchImpl: async () => {
          throw new Error(`ECONNRESET ${sec116} rt-116-secret`);
        },
      });
      expect.unreachable('should reject');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toContain(sec116);
      expect(msg).not.toContain('rt-116-secret');
      expect(msg).toContain('[REDACTED]');
    }

    try {
      await discoverGa4Properties(tok116, async () => {
        throw new Error(`socket hang up ${tok116}`);
      });
      expect.unreachable('should reject');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toContain(tok116);
      expect(msg).toContain('[REDACTED]');
    }

    try {
      await querySearchAnalytics(
        tok116,
        'sc-domain:roundfolio.net',
        { startDate: '2026-12-01', endDate: '2026-12-07' },
        async () => {
          throw new Error(`ETIMEDOUT ${tok116}`);
        },
      );
      expect.unreachable('should reject');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toContain(tok116);
      expect(msg).toContain('[REDACTED]');
    }

    try {
      await exchangeAuthorizationCodeForRefreshToken({
        client: {
          clientId: 'cid-116',
          clientSecret: sec116,
          authUri: 'https://accounts.google.com/o/oauth2/v2/auth',
          tokenUri: 'https://oauth2.googleapis.com/token',
        },
        code: 'code-116-secret',
        redirectUri: 'http://127.0.0.1:9999/oauth2callback',
        codeVerifier: 'verifier-116-secret',
        fetchImpl: async () => {
          throw new Error(`TLS failed ${sec116} code-116-secret verifier-116-secret`);
        },
      });
      expect.unreachable('should reject');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toContain(sec116);
      expect(msg).not.toContain('code-116-secret');
      expect(msg).not.toContain('verifier-116-secret');
      expect(msg).toContain('[REDACTED]');
    }

    // 3. GA4 & GSC malformed non-array rows / null rows / -0 metric normalization
    const malformedGa4 = await collectRoundGa4Summary({
      accessToken: 'tok-ok',
      propertyId: '545224328',
      fetchImpl: async () =>
        makeJsonResponse({
          rows: [
            null,
            {
              dimensionValues: [{ value: '/test' }],
              metricValues: [
                { value: '-0' },
                { value: '-0.0001' },
                { value: '-0' },
                { value: '-0' },
                { value: '-0.00001' },
                { value: '-0.01' },
                { value: '-0' },
              ],
            },
          ],
        }),
    });
    expect(Object.is(malformedGa4.overview.activeUsers, -0)).toBe(false);
    expect(Object.is(malformedGa4.overview.engagementRate, -0)).toBe(false);
    expect(Object.is(malformedGa4.overview.averageSessionDurationSec, -0)).toBe(false);

    const nonArrayRowsGsc = await collectRoundGscSummary({
      accessToken: 'tok-ok',
      siteUrl: 'sc-domain:roundfolio.net',
      fetchImpl: async () => makeJsonResponse({ rows: 'not-an-array' }),
    });
    expect(nonArrayRowsGsc.daily).toEqual([]);
    expect(nonArrayRowsGsc.topQueries).toEqual([]);
    expect(nonArrayRowsGsc.totals).toEqual({ clicks: 0, impressions: 0, ctr: 0, position: 0 });

    // 4. Nullish guards across selectors, traffic quality, CLI arg parser, formatter, and login URL builder
    expect(selectPreferredGa4Property(null as unknown as [])).toBeNull();
    expect(selectPreferredGscSite([null as unknown as { siteUrl: string; permissionLevel: string }])).toBeNull();
    expect(classifyGa4TechRowAnomalies(null as unknown as Parameters<typeof classifyGa4TechRowAnomalies>[0])).toEqual([]);
    const nullOverviewTq = buildGa4TrafficQualityAnalysis(
      null as unknown as Parameters<typeof buildGa4TrafficQualityAnalysis>[0],
      [],
    );
    expect(nullOverviewTq.trafficQuality.totalSessions).toBe(0);
    expect(parseCliArgs(null as unknown as string[]).days).toBe(28);
    expect(parseCliArgs(['--days', null as unknown as string, '--check']).checkOnly).toBe(true);
    expect(formatHumanReport(null as unknown as Parameters<typeof formatHumanReport>[0])).toBe('');
    const authUrl = buildGoogleOAuthAuthorizeUrl({
      client: {
        clientId: 'cid-116',
        clientSecret: 'csec-116',
        authUri: 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUri: 'https://oauth2.googleapis.com/token',
      },
      redirectUri: 'http://127.0.0.1:8080/oauth2callback',
      state: 'st-116',
      codeChallenge: 'ch-116',
      scopes: null as unknown as string[],
    });
    expect(authUrl).toContain(encodeURIComponent(GA4_READONLY_SCOPE));
  });

  it('requests up to 250 GSC page rows to avoid >20 URL truncation while keeping human report capped at top 10', async () => {
    let capturedPageRowLimit = 0;
    const mockPages = Array.from({ length: 25 }, (_, i) => ({
      keys: [`https://roundfolio.net/briefings/post-${i + 1}`],
      clicks: 25 - i,
      impressions: (25 - i) * 10,
      ctr: 0.1,
      position: 5 + i * 0.5,
    }));

    const summary = await collectRoundGscSummary({
      accessToken: 'tok-ok',
      siteUrl: 'sc-domain:roundfolio.net',
      days: 28,
      now: new Date('2026-12-21T00:00:00Z'),
      fetchImpl: async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          dimensions?: string[];
          rowLimit?: number;
        };
        if (body.dimensions?.[0] === 'page') {
          capturedPageRowLimit = body.rowLimit ?? 0;
          return makeJsonResponse({ rows: mockPages });
        }
        return makeJsonResponse({ rows: [] });
      },
    });

    expect(capturedPageRowLimit).toBe(250);
    expect(summary.topPages).toHaveLength(25);
    expect(summary.topPages[24]?.key).toBe('https://roundfolio.net/briefings/post-25');

    const human = formatHumanReport({
      authIdentity: 'test@example.com',
      authKind: 'authorized_user',
      ga4: { status: 'skipped', discoveredProperties: [] },
      gsc: { status: 'ok', discoveredSites: [], summary },
    });
    const topPagesSection = human.split('Top Pages:\n')[1] ?? '';
    const renderedPageLines = topPagesSection
      .split('\n')
      .filter((line) => line.startsWith('  - https://roundfolio.net/briefings/post-'));
    expect(renderedPageLines).toHaveLength(10);
    expect(human).toContain('/briefings/post-10:');
    expect(human).not.toContain('/briefings/post-11:');
  });

  it('collects GSC query x page and device breakdowns and formats Korean GA4 referrers in CLI report', async () => {
    const gsc = await collectRoundGscSummary({
      accessToken: 'tok-ok',
      siteUrl: 'sc-domain:roundfolio.net',
      days: 28,
      now: new Date('2026-12-25T00:00:00Z'),
      fetchImpl: async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as { dimensions?: string[] };
        const dims = (body.dimensions ?? []).join(',');
        if (!dims) {
          return makeJsonResponse({
            rows: [{ clicks: 1, impressions: 91, ctr: 0.011, position: 12.67 }],
          });
        }
        if (dims === 'device') {
          return makeJsonResponse({
            rows: [
              { keys: ['MOBILE'], clicks: 0, impressions: 37, ctr: 0, position: 10.86 },
              { keys: ['DESKTOP'], clicks: 1, impressions: 54, ctr: 0.0185, position: 13.91 },
            ],
          });
        }
        if (dims === 'query,page') {
          return makeJsonResponse({
            rows: [
              {
                keys: ['해외주식 양도소득세 계산기', 'https://roundfolio.net/tools/us-stock-tax'],
                clicks: 0,
                impressions: 3,
                ctr: 0,
                position: 37.33,
              },
              {
                keys: ['해외주식 양도소득세 계산', 'https://roundfolio.net/tools/us-stock-tax'],
                clicks: 0,
                impressions: 2,
                ctr: 0,
                position: 5.0,
              },
              { keys: ['broken-no-page'], clicks: 0, impressions: 1, ctr: 0, position: 10 },
            ],
          });
        }
        return makeJsonResponse({ rows: [] });
      },
    });

    expect(gsc.devices?.map((d) => d.key)).toEqual(['DESKTOP', 'MOBILE']);
    expect(gsc.queryPages).toHaveLength(2);
    expect(gsc.queryPages?.[0]?.query).toBe('해외주식 양도소득세 계산기');
    expect(gsc.queryPages?.[1]?.position).toBe(5);

    const formatted = formatHumanReport({
      authIdentity: 'OAuth Read-Only',
      authKind: 'authorized_user',
      ga4: {
        status: 'ok',
        discoveredProperties: [],
        summary: {
          propertyId: '545224328',
          days: 28,
          startDate: '28daysAgo',
          endDate: 'today',
          overview: {
            activeUsers: 10,
            sessions: 12,
            screenPageViews: 20,
            engagedSessions: 8,
            engagementRate: 0.6667,
            averageSessionDurationSec: 90,
            userEngagementDurationSec: 720,
          },
          korea: {
            overview: {
              activeUsers: 10,
              sessions: 12,
              screenPageViews: 20,
              engagedSessions: 8,
              engagementRate: 0.6667,
              averageSessionDurationSec: 90,
              userEngagementDurationSec: 720,
            },
            avgEngagementPerSessionSec: 60,
            topPages: [],
          },
          engaged: {
            engagedSessions: 8,
            activeUsers: 10,
            screenPageViews: 20,
            userEngagementDurationSec: 720,
            avgEngagementPerEngagedSessionSec: 90,
            nonKoreaEngagedSessions: 0,
            nonKoreaEngagedCountries: [],
          },
          countries: [],
          trafficQuality: {
            totalSessions: 12,
            suspectedBotSessions: 0,
            suspectedBotEngagedSessions: 0,
            suspectedBotShare: 0,
            humanLikelySessions: 12,
            humanLikelyEngagedRate: 0.6667,
            reasonCounts: {
              mobile_desktop_resolution: 0,
              headless_viewport: 0,
              gtm_probe: 0,
              ga_ignore_probe: 0,
              missing_client_metadata: 0,
              non_kr_zero_engagement: 0,
            },
            topAnomalies: [],
          },
          daily: [],
          topPages: [],
          channels: [{ channel: 'Organic Search', sessions: 8, activeUsers: 7, engagedSessions: 6 }],
          sources: [
            {
              channel: 'Organic Search',
              source: 'naver',
              medium: 'organic',
              sessions: 5,
              activeUsers: 4,
              engagedSessions: 4,
              userEngagementDurationSec: 400,
            },
          ],
          koreaReferrers: [
            {
              pageReferrer: 'https://m.search.naver.com/',
              landingPage: '/tools/us-stock-tax',
              referrerType: 'external',
              sessions: 5,
              activeUsers: 4,
              engagedSessions: 4,
              userEngagementDurationSec: 400,
            },
          ],
          events: [],
          roundCustomEvents: [],
        },
      },
      gsc: { status: 'ok', discoveredSites: [], summary: gsc },
    });

    expect(formatted).toContain('Sources / Mediums:');
    expect(formatted).toContain('naver / organic (Organic Search): 5 sessions');
    expect(formatted).toContain('South Korea Referrers (non-empty):');
    expect(formatted).toContain('[external] https://m.search.naver.com/ -> /tools/us-stock-tax');
    expect(formatted).toContain('Devices:');
    expect(formatted).toContain('MOBILE: 0 clicks, 37 imp, CTR 0.0%, pos 10.86');
    expect(formatted).toContain('Query x Page (striking distance <=20 highlighted):');
    expect(formatted).toContain('해외주식 양도소득세 계산 -> /tools/us-stock-tax: 0 clicks, 2 imp, CTR 0.0%, pos 5 [striking]');
  });

  it('attributes Threads referrer hosts and UTM/source tokens without double-counting and surfaces threads in CLI report', async () => {
    for (const host of [
      'threads.net',
      'www.threads.net',
      'l.threads.net',
      'm.threads.net',
      'threads.com',
      'www.threads.com',
      'l.threads.com',
      'sub.threads.com',
      'L.THREADS.COM.',
    ]) {
      expect(classifyOutreachChannelFromHost(host), `host=${host}`).toBe('threads');
    }
    for (const spoof of ['threads.net.evil.example', 'evilthreads.net', 'notthreads.com', 'threads.org']) {
      expect(classifyOutreachChannelFromHost(spoof), `spoof=${spoof}`).toBe('other_external');
    }
    expect(classifyOutreachChannelFromHost('roundfolio.net')).toBeNull();
    expect(classifyOutreachChannelFromHost('search.naver.com')).toBeNull();

    for (const src of [
      'threads',
      'THREADS',
      'threads.net',
      'www.threads.net',
      'l.threads.net',
      'threads.com',
      'www.threads.com',
      'l.threads.com',
      'm.threads.com',
      'barcelona',
    ]) {
      expect(classifyOutreachChannelFromSource(src), `source=${src}`).toBe('threads');
    }
    expect(classifyOutreachChannelFromSource('threads.net.evil.example')).toBeNull();
    expect(classifyOutreachChannelFromSource('evilthreads.com')).toBeNull();

    // 1. Source > Referrer: takes source bucket cleanly without double-counting or leaking into other_external
    const srcHeavy = buildOutreachBreakdown(
      [
        {
          pageReferrer: 'https://l.threads.net/?u=https%3A%2F%2Froundfolio.net%2Ftools%2Fus-stock-tax',
          landingPage: '/tools/us-stock-tax',
          referrerType: 'external',
          sessions: 5,
          activeUsers: 4,
          engagedSessions: 4,
          userEngagementDurationSec: 400,
        },
        {
          pageReferrer: 'https://www.threads.com/t/us-stock-tax-card',
          landingPage: '/tools/us-stock-tax',
          referrerType: 'external',
          sessions: 3,
          activeUsers: 3,
          engagedSessions: 2,
          userEngagementDurationSec: 210,
        },
        {
          pageReferrer: 'https://m.blog.naver.com/post/1',
          landingPage: '/tools/us-stock-tax',
          referrerType: 'external',
          sessions: 6,
          activeUsers: 5,
          engagedSessions: 5,
          userEngagementDurationSec: 500,
        },
        {
          pageReferrer: 'https://cafe.naver.com/stock/2',
          landingPage: '/tools/us-stock-tax',
          referrerType: 'external',
          sessions: 4,
          activeUsers: 4,
          engagedSessions: 3,
          userEngagementDurationSec: 320,
        },
        {
          pageReferrer: 'https://t.co/sample',
          landingPage: '/tools/us-stock-tax',
          referrerType: 'external',
          sessions: 2,
          activeUsers: 2,
          engagedSessions: 1,
          userEngagementDurationSec: 90,
        },
      ],
      [
        {
          channel: 'Organic Social',
          source: 'threads',
          medium: 'social',
          sessions: 7,
          activeUsers: 6,
          engagedSessions: 6,
          userEngagementDurationSec: 600,
        },
        {
          channel: 'Organic Social',
          source: 'barcelona',
          medium: 'social',
          sessions: 3,
          activeUsers: 3,
          engagedSessions: 2,
          userEngagementDurationSec: 180,
        },
        {
          channel: 'Referral',
          source: 'l.threads.net',
          medium: 'referral',
          sessions: 2,
          activeUsers: 2,
          engagedSessions: 2,
          userEngagementDurationSec: 150,
        },
        {
          channel: 'Referral',
          source: 'bridge_blog',
          medium: 'post',
          sessions: 6,
          activeUsers: 5,
          engagedSessions: 5,
          userEngagementDurationSec: 500,
        },
        {
          channel: 'Referral',
          source: 'stock_cafe',
          medium: 'post',
          sessions: 2,
          activeUsers: 2,
          engagedSessions: 1,
          userEngagementDurationSec: 100,
        },
      ],
    );
    expect(srcHeavy.bridge_blog.sessions).toBe(6);
    expect(srcHeavy.stock_cafe.sessions).toBe(4);
    expect(srcHeavy.threads.sessions).toBe(12);
    expect(srcHeavy.threads.engagedSessions).toBe(10);
    expect(srcHeavy.other_external.sessions).toBe(2);
    expect(srcHeavy.total.sessions).toBe(24);
    expect(srcHeavy.total.engagedSessions).toBe(19);

    // 2. Referrer > Source: takes referrer bucket cleanly without double-counting
    const refHeavy = buildOutreachBreakdown(
      [
        {
          pageReferrer: 'https://threads.net/',
          landingPage: '/tools/us-stock-tax',
          referrerType: 'external',
          sessions: 9,
          activeUsers: 8,
          engagedSessions: 7,
          userEngagementDurationSec: 700,
        },
        {
          pageReferrer: 'https://l.threads.com/',
          landingPage: '/tools/us-stock-tax',
          referrerType: 'external',
          sessions: 4,
          activeUsers: 4,
          engagedSessions: 3,
          userEngagementDurationSec: 300,
        },
      ],
      [
        {
          channel: 'Organic Social',
          source: 'barcelona',
          medium: 'social',
          sessions: 3,
          activeUsers: 3,
          engagedSessions: 2,
          userEngagementDurationSec: 200,
        },
      ],
    );
    expect(refHeavy.threads.sessions).toBe(13);
    expect(refHeavy.other_external.sessions).toBe(0);
    expect(refHeavy.total.sessions).toBe(13);

    // 3. End-to-end collectRoundGa4Summary + formatHumanReport surfaces threads channel
    const summary = await collectRoundGa4Summary({
      accessToken: 'tok-threads',
      propertyId: '545224328',
      days: 7,
      fetchImpl: async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          dimensions?: Array<{ name: string }>;
          dimensionFilter?: { filter?: { stringFilter?: { value?: string } } };
        };
        const dims = (body.dimensions ?? []).map((d) => d.name);
        const isKr = body.dimensionFilter?.filter?.stringFilter?.value === 'South Korea';
        if (dims.includes('pageReferrer') && isKr) {
          return makeJsonResponse({
            rows: [
              {
                dimensionValues: [
                  { value: 'https://l.threads.com/' },
                  { value: '/tools/us-stock-tax' },
                ],
                metricValues: [{ value: '5' }, { value: '5' }, { value: '4' }, { value: '380' }],
              },
              {
                dimensionValues: [
                  { value: 'https://cafe.naver.com/stock/1' },
                  { value: '/tools/us-stock-tax' },
                ],
                metricValues: [{ value: '3' }, { value: '3' }, { value: '2' }, { value: '210' }],
              },
              {
                dimensionValues: [
                  { value: 'https://news.ycombinator.com/' },
                  { value: '/' },
                ],
                metricValues: [{ value: '1' }, { value: '1' }, { value: '1' }, { value: '60' }],
              },
            ],
          });
        }
        if (dims.includes('sessionSource')) {
          return makeJsonResponse({
            rows: [
              {
                dimensionValues: [
                  { value: 'Organic Social' },
                  { value: 'threads' },
                  { value: 'social' },
                ],
                metricValues: [{ value: '8' }, { value: '7' }, { value: '6' }, { value: '620' }],
              },
              {
                dimensionValues: [
                  { value: 'Referral' },
                  { value: 'bridge_blog' },
                  { value: 'post' },
                ],
                metricValues: [{ value: '4' }, { value: '4' }, { value: '3' }, { value: '300' }],
              },
            ],
          });
        }
        return makeJsonResponse({ rows: [] });
      },
    });
    expect(summary.outreachBreakdown?.bridge_blog.sessions).toBe(4);
    expect(summary.outreachBreakdown?.stock_cafe.sessions).toBe(3);
    expect(summary.outreachBreakdown?.threads.sessions).toBe(8);
    expect(summary.outreachBreakdown?.other_external.sessions).toBe(1);
    expect(summary.outreachBreakdown?.total.sessions).toBe(16);

    const human = formatHumanReport({
      authIdentity: 'OAuth Read-Only',
      authKind: 'authorized_user',
      ga4: { status: 'ok', discoveredProperties: [], summary },
      gsc: { status: 'skipped', discoveredSites: [] },
    });
    expect(human).toContain(
      'External Outreach: Total 16 sessions (12 engaged) | bridge_blog 4 | stock_cafe 3 | threads 8 | other_external 1',
    );
  });

  it('matches threads across all mediums, deduplicates Meta link shims with utm_source=threads, and separates KR mobile in-app browsers from headless crawlers', () => {
    // 1. Meta/Threads in-app link shims classify under threads ONLY when paired with utm_source=threads
    for (const shimHost of ['l.facebook.com', 'lm.facebook.com', 'm.facebook.com', 'l.instagram.com']) {
      expect(
        classifyOutreachChannelFromHost(
          shimHost,
          'roundfolio.net',
          '/tools/us-stock-tax?gain=1000&utm_source=threads&utm_medium=social',
        ),
        `shim+threads=${shimHost}`,
      ).toBe('threads');
      expect(
        classifyOutreachChannelFromHost(
          shimHost,
          'roundfolio.net',
          '/tools/us-stock-tax?UTM_SOURCE=THREADS&utm_medium=comment',
        ),
        `shim+THREADS=${shimHost}`,
      ).toBe('threads');
      expect(
        classifyOutreachChannelFromHost(shimHost, 'roundfolio.net', '/tools/us-stock-tax'),
        `bare shim=${shimHost}`,
      ).toBe('other_external');
      expect(
        classifyOutreachChannelFromHost(shimHost, 'roundfolio.net', '/tools/us-stock-tax?utm_source=facebook'),
        `non-threads utm=${shimHost}`,
      ).toBe('other_external');
    }
    expect(
      classifyOutreachChannelFromHost(
        'm.facebook.com.evil.example',
        'roundfolio.net',
        '/tools/us-stock-tax?utm_source=threads&utm_medium=social',
      ),
    ).toBe('other_external');

    // 2. threads source matches regardless of medium (social, comment, post, referral, (none))
    const allMediums = buildOutreachBreakdown(
      [],
      [
        { channel: 'Organic Social', source: 'threads', medium: 'social', sessions: 4, activeUsers: 4, engagedSessions: 3, userEngagementDurationSec: 240 },
        { channel: 'Unassigned', source: 'threads', medium: 'comment', sessions: 2, activeUsers: 2, engagedSessions: 1, userEngagementDurationSec: 40 },
        { channel: 'Unassigned', source: 'threads', medium: 'post', sessions: 1, activeUsers: 1, engagedSessions: 1, userEngagementDurationSec: 30 },
        { channel: 'Referral', source: 'threads', medium: 'referral', sessions: 1, activeUsers: 1, engagedSessions: 0, userEngagementDurationSec: 5 },
        { channel: 'Unassigned', source: 'threads', medium: '(none)', sessions: 1, activeUsers: 1, engagedSessions: 0, userEngagementDurationSec: 0 },
      ],
    );
    expect(allMediums.threads.sessions).toBe(9);
    expect(allMediums.threads.engagedSessions).toBe(5);
    expect(allMediums.other_external.sessions).toBe(0);
    expect(allMediums.total.sessions).toBe(9);

    // 3. Meta link shim + utm_source=threads dedupes cleanly against threads source (no double-count)
    const shimWithUtm = buildOutreachBreakdown(
      [
        {
          pageReferrer: 'https://l.facebook.com/?u=https%3A%2F%2Froundfolio.net%2Ftools%2Fus-stock-tax',
          landingPage: '/tools/us-stock-tax?gain=1000&utm_source=threads&utm_medium=social',
          referrerType: 'external',
          sessions: 2,
          activeUsers: 2,
          engagedSessions: 2,
          userEngagementDurationSec: 120,
        },
        {
          pageReferrer: 'https://l.instagram.com/',
          landingPage: '/tools/dividend-tax?utm_source=threads&utm_medium=comment',
          referrerType: 'external',
          sessions: 1,
          activeUsers: 1,
          engagedSessions: 1,
          userEngagementDurationSec: 45,
        },
      ],
      [
        { channel: 'Organic Social', source: 'threads', medium: 'social', sessions: 2, activeUsers: 2, engagedSessions: 2, userEngagementDurationSec: 120 },
        { channel: 'Unassigned', source: 'threads', medium: 'comment', sessions: 1, activeUsers: 1, engagedSessions: 1, userEngagementDurationSec: 45 },
      ],
    );
    expect(shimWithUtm.threads.sessions).toBe(3);
    expect(shimWithUtm.other_external.sessions).toBe(0);
    expect(shimWithUtm.total.sessions).toBe(3);

    // 4. Bare m.facebook.com / l.instagram.com referral without Threads UTM stays under other_external without dropping or double-counting
    const liveLikeBareShim = buildOutreachBreakdown(
      [],
      [
        { channel: 'Unassigned', source: 'threads', medium: 'comment', sessions: 2, activeUsers: 2, engagedSessions: 0, userEngagementDurationSec: 0 },
        { channel: 'Organic Social', source: 'm.facebook.com', medium: 'referral', sessions: 2, activeUsers: 2, engagedSessions: 0, userEngagementDurationSec: 0 },
      ],
    );
    expect(liveLikeBareShim.threads.sessions).toBe(2);
    expect(liveLikeBareShim.other_external.sessions).toBe(2);
    expect(liveLikeBareShim.total.sessions).toBe(4);

    const mixedShimAndBare = buildOutreachBreakdown(
      [
        {
          pageReferrer: 'https://m.facebook.com/',
          landingPage: '/tools/us-stock-tax?utm_source=threads&utm_medium=social',
          referrerType: 'external',
          sessions: 1,
          activeUsers: 1,
          engagedSessions: 1,
          userEngagementDurationSec: 60,
        },
        {
          pageReferrer: 'https://m.facebook.com/',
          landingPage: '/tools/us-stock-tax',
          referrerType: 'external',
          sessions: 2,
          activeUsers: 2,
          engagedSessions: 0,
          userEngagementDurationSec: 4,
        },
        {
          pageReferrer: 'https://t.co/abc',
          landingPage: '/',
          referrerType: 'external',
          sessions: 1,
          activeUsers: 1,
          engagedSessions: 0,
          userEngagementDurationSec: 3,
        },
      ],
      [
        { channel: 'Organic Social', source: 'threads', medium: 'social', sessions: 1, activeUsers: 1, engagedSessions: 1, userEngagementDurationSec: 60 },
        { channel: 'Organic Social', source: 'm.facebook.com', medium: 'referral', sessions: 2, activeUsers: 2, engagedSessions: 0, userEngagementDurationSec: 4 },
      ],
    );
    expect(mixedShimAndBare.threads.sessions).toBe(1);
    expect(mixedShimAndBare.other_external.sessions).toBe(3);
    expect(mixedShimAndBare.total.sessions).toBe(4);

    // 5. Genuine South Korea mobile in-app WebView visits (<10s, engagedSessions=0) must NOT be flagged as suspected_bot
    const krMobileInAppRows = [
      {
        country: 'South Korea',
        deviceCategory: 'mobile',
        operatingSystem: 'iOS',
        browser: 'Safari (in-app)',
        screenResolution: '390x844',
        language: 'Korean',
        landingPage: '/tools/us-stock-tax?utm_source=threads&utm_medium=social',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 0,
        screenPageViews: 1,
        userEngagementDurationSec: 4,
      },
      {
        country: 'South Korea',
        deviceCategory: 'mobile',
        operatingSystem: 'Android',
        browser: 'Android Webview',
        screenResolution: '360x800',
        language: 'Korean',
        landingPage: '/tools/dividend-tax?utm_source=threads&utm_medium=social',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 0,
        screenPageViews: 1,
        userEngagementDurationSec: 2,
      },
      {
        country: 'South Korea',
        deviceCategory: 'mobile',
        operatingSystem: 'iOS',
        browser: '(not set)',
        screenResolution: '393x852',
        language: 'Korean',
        landingPage: '/tools/us-stock-tax?utm_source=threads&utm_medium=comment',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 0,
        screenPageViews: 1,
        userEngagementDurationSec: 3,
      },
      {
        country: 'South Korea',
        deviceCategory: 'mobile',
        operatingSystem: '(not set)',
        browser: '(not set)',
        screenResolution: '412x915',
        language: 'English',
        landingPage: '/tools/us-stock-tax?utm_source=threads&utm_medium=social',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 0,
        screenPageViews: 1,
        userEngagementDurationSec: 1,
      },
    ];
    for (const row of krMobileInAppRows) {
      expect(classifyGa4TechRowAnomalies(row), `${row.operatingSystem}/${row.browser}`).toEqual([]);
    }

    // 6. US / (not set) / "" headless link-preview crawlers & spoofed KR mobile headless remain accurately flagged
    const crawlerRows = [
      {
        country: 'United States',
        deviceCategory: 'desktop',
        operatingSystem: 'Linux',
        browser: 'Chrome',
        screenResolution: '1600x1200',
        language: 'English',
        landingPage: '/tools/us-stock-tax?utm_source=threads&utm_medium=social',
        activeUsers: 2,
        sessions: 2,
        engagedSessions: 0,
        screenPageViews: 2,
        userEngagementDurationSec: 0,
      },
      {
        country: '(not set)',
        deviceCategory: 'mobile',
        operatingSystem: 'Android',
        browser: 'Chrome',
        screenResolution: '800x600',
        language: 'English',
        landingPage: '/',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 0,
        screenPageViews: 1,
        userEngagementDurationSec: 0,
      },
      {
        country: '',
        deviceCategory: 'mobile',
        operatingSystem: 'Android',
        browser: 'Chrome',
        screenResolution: '800x600',
        language: 'English',
        landingPage: '/',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 0,
        screenPageViews: 1,
        userEngagementDurationSec: 0,
      },
    ];
    for (const botRow of crawlerRows) {
      expect(classifyGa4TechRowAnomalies(botRow)).toEqual(['headless_viewport', 'non_kr_zero_engagement']);
    }
    expect(
      classifyGa4TechRowAnomalies({
        country: 'South Korea',
        deviceCategory: 'mobile',
        operatingSystem: 'Android',
        browser: 'Chrome',
        screenResolution: '1600x1200',
        language: 'Korean',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 0,
        screenPageViews: 1,
        userEngagementDurationSec: 0,
      }),
    ).toEqual(['mobile_desktop_resolution', 'headless_viewport']);
    expect(
      classifyGa4TechRowAnomalies({
        country: 'South Korea',
        deviceCategory: 'mobile',
        operatingSystem: '(not set)',
        browser: '(not set)',
        screenResolution: '(not set)',
        language: 'Korean',
        activeUsers: 1,
        sessions: 1,
        engagedSessions: 0,
        screenPageViews: 1,
        userEngagementDurationSec: 0,
      }),
    ).toEqual(['missing_client_metadata']);

    const tqResult = buildGa4TrafficQualityAnalysis(
      {
        activeUsers: 8,
        sessions: 8,
        screenPageViews: 8,
        engagedSessions: 0,
        engagementRate: 0,
        averageSessionDurationSec: 1.5,
        userEngagementDurationSec: 10,
      },
      [...krMobileInAppRows, ...crawlerRows],
    );
    expect(tqResult.trafficQuality.koreaTotalSessions).toBe(4);
    expect(tqResult.trafficQuality.koreaSuspectedBotSessions).toBe(0);
    expect(tqResult.trafficQuality.suspectedBotSessions).toBe(4);
    expect(tqResult.trafficQuality.humanLikelySessions).toBe(4);
  });

  it('merges per-metric attribution maxima without losing referrer engagement and strips noisy social query params in CLI referrer display', () => {
    // 1. Live production bug: threads/comment has 4 zero-engaged preview hits while l.threads.com has 3 sessions / 1 engaged / 43s
    const noisyLandingPath =
      '/tools/us-stock-tax?gain=500&loss=250&tlh=1&split=0&gift=0&logging_media_id=406046955123456&logging_media_author_id=178414000000&ranking_info_token=GCA3YjU4OTAtYzBhNS00';
    const koreaReferrers = [
      {
        pageReferrer: 'https://l.threads.com/',
        landingPage: noisyLandingPath,
        referrerType: 'external' as const,
        sessions: 3,
        activeUsers: 3,
        engagedSessions: 1,
        userEngagementDurationSec: 43,
      },
    ];
    const sources = [
      {
        channel: 'Unassigned',
        source: 'threads',
        medium: 'comment',
        sessions: 4,
        activeUsers: 4,
        engagedSessions: 0,
        userEngagementDurationSec: 0,
      },
      {
        channel: 'Organic Social',
        source: 'm.facebook.com',
        medium: 'referral',
        sessions: 2,
        activeUsers: 2,
        engagedSessions: 0,
        userEngagementDurationSec: 0,
      },
    ];

    const liveMerged = buildOutreachBreakdown(koreaReferrers, sources);
    expect(liveMerged.threads).toEqual({
      sessions: 4,
      activeUsers: 4,
      engagedSessions: 1,
      userEngagementDurationSec: 43,
    });
    expect(liveMerged.other_external).toEqual({
      sessions: 2,
      activeUsers: 2,
      engagedSessions: 0,
      userEngagementDurationSec: 0,
    });
    expect(liveMerged.total).toEqual({
      sessions: 6,
      activeUsers: 6,
      engagedSessions: 1,
      userEngagementDurationSec: 43,
    });

    // 2. mergeAttributionChannel applies cleanly across bridge_blog, stock_cafe, metaShimOther and caps engagedSessions <= sessions
    const multiChannel = buildOutreachBreakdown(
      [
        {
          pageReferrer: 'https://m.blog.naver.com/post/10',
          landingPage: '/tools/us-stock-tax',
          referrerType: 'external',
          sessions: 2,
          activeUsers: 2,
          engagedSessions: 2,
          userEngagementDurationSec: 120,
        },
        {
          pageReferrer: 'https://cafe.naver.com/stock/20',
          landingPage: '/tools/dividend-tax',
          referrerType: 'external',
          sessions: 4,
          activeUsers: 4,
          engagedSessions: 3,
          userEngagementDurationSec: 95,
        },
        {
          pageReferrer: 'https://m.facebook.com/',
          landingPage: '/tools/us-stock-tax',
          referrerType: 'external',
          sessions: 1,
          activeUsers: 1,
          engagedSessions: 1,
          userEngagementDurationSec: 30,
        },
      ],
      [
        {
          channel: 'Referral',
          source: 'bridge_blog',
          medium: 'post',
          sessions: 3,
          activeUsers: 3,
          engagedSessions: 0,
          userEngagementDurationSec: 0,
        },
        {
          channel: 'Referral',
          source: 'stock_cafe',
          medium: 'post',
          sessions: 5,
          activeUsers: 5,
          engagedSessions: 1,
          userEngagementDurationSec: 10,
        },
        {
          channel: 'Organic Social',
          source: 'm.facebook.com',
          medium: 'referral',
          sessions: 2,
          activeUsers: 2,
          engagedSessions: 0,
          userEngagementDurationSec: 0,
        },
      ],
    );
    expect(multiChannel.bridge_blog).toEqual({
      sessions: 3,
      activeUsers: 3,
      engagedSessions: 2,
      userEngagementDurationSec: 120,
    });
    expect(multiChannel.stock_cafe).toEqual({
      sessions: 5,
      activeUsers: 5,
      engagedSessions: 3,
      userEngagementDurationSec: 95,
    });
    expect(multiChannel.other_external).toEqual({
      sessions: 2,
      activeUsers: 2,
      engagedSessions: 1,
      userEngagementDurationSec: 30,
    });
    expect(multiChannel.total).toEqual({
      sessions: 10,
      activeUsers: 10,
      engagedSessions: 6,
      userEngagementDurationSec: 245,
    });

    expect(
      mergeAttributionChannel(
        { sessions: 2, activeUsers: 2, engagedSessions: 0, userEngagementDurationSec: 0 },
        { sessions: 2, activeUsers: 1, engagedSessions: 5, userEngagementDurationSec: 43 },
      ),
    ).toEqual({
      sessions: 2,
      activeUsers: 2,
      engagedSessions: 2,
      userEngagementDurationSec: 43,
    });

    // 3. formatReferrerLandingPath strips Meta/Threads social tracking params while preserving calculator & UTM params
    expect(formatReferrerLandingPath(noisyLandingPath)).toBe(
      '/tools/us-stock-tax?gain=500&loss=250&tlh=1&split=0&gift=0',
    );
    expect(
      formatReferrerLandingPath(
        '/tools/us-stock-tax?gain=500&loss=250&tlh=1&xmt=AQF1&slof=1&fbclid=IwAR0&igshid=abc&igsh=def&utm_source=threads',
      ),
    ).toBe('/tools/us-stock-tax?gain=500&loss=250&tlh=1&utm_source=threads');
    expect(
      formatReferrerLandingPath('/tools/us-stock-tax?FBCLID=ABC&XMT=1&SLOF=1&IGSH=2#result'),
    ).toBe('/tools/us-stock-tax#result');
    expect(formatReferrerLandingPath('/tools/us-stock-tax?logging_media_id=123')).toBe(
      '/tools/us-stock-tax',
    );
    expect(formatReferrerLandingPath('/tools/us-stock-tax')).toBe('/tools/us-stock-tax');
    expect(formatReferrerLandingPath('(not set)')).toBe('(not set)');
    expect(formatReferrerLandingPath('')).toBe('');
    expect(formatReferrerLandingPath('/tools/us-stock-tax?bad=%E0%A4%A&logging_media_id=1')).toBe(
      '/tools/us-stock-tax?bad=%E0%A4%A',
    );

    // 4. End-to-end CLI formatting strips noisy tracking params without mutating raw referrer data
    const formatted = formatHumanReport({
      authIdentity: 'OAuth Read-Only',
      authKind: 'authorized_user',
      ga4: {
        status: 'ok',
        discoveredProperties: [],
        summary: {
          propertyId: '545224328',
          days: 7,
          startDate: '7daysAgo',
          endDate: 'today',
          overview: {
            activeUsers: 6,
            sessions: 6,
            screenPageViews: 8,
            engagedSessions: 1,
            engagementRate: 0.1667,
            averageSessionDurationSec: 12,
            userEngagementDurationSec: 43,
          },
          korea: {
            overview: {
              activeUsers: 3,
              sessions: 3,
              screenPageViews: 5,
              engagedSessions: 1,
              engagementRate: 0.3333,
              averageSessionDurationSec: 15,
              userEngagementDurationSec: 43,
            },
            avgEngagementPerSessionSec: 14.3,
            topPages: [],
          },
          engaged: {
            engagedSessions: 1,
            activeUsers: 1,
            screenPageViews: 3,
            userEngagementDurationSec: 43,
            avgEngagementPerEngagedSessionSec: 43,
            nonKoreaEngagedSessions: 0,
            nonKoreaEngagedCountries: [],
          },
          countries: [],
          trafficQuality: {
            totalSessions: 6,
            suspectedBotSessions: 0,
            suspectedBotEngagedSessions: 0,
            suspectedBotShare: 0,
            humanLikelySessions: 6,
            humanLikelyEngagedRate: 0.1667,
            reasonCounts: {
              mobile_desktop_resolution: 0,
              headless_viewport: 0,
              gtm_probe: 0,
              ga_ignore_probe: 0,
              missing_client_metadata: 0,
              non_kr_zero_engagement: 0,
            },
            topAnomalies: [],
          },
          daily: [],
          topPages: [],
          channels: [],
          sources,
          koreaReferrers,
          outreachBreakdown: liveMerged,
          events: [],
          roundCustomEvents: [],
        },
      },
      gsc: { status: 'skipped', discoveredSites: [] },
    });

    expect(formatted).toContain(
      'External Outreach: Total 6 sessions (1 engaged) | bridge_blog 0 | stock_cafe 0 | threads 4 | other_external 2',
    );
    expect(formatted).toContain(
      '[external] https://l.threads.com/ -> /tools/us-stock-tax?gain=500&loss=250&tlh=1&split=0&gift=0: 3 sessions, 3 users, 1 engaged, 43s',
    );
    expect(formatted).not.toContain('logging_media_id');
    expect(formatted).not.toContain('logging_media_author_id');
    expect(formatted).not.toContain('ranking_info_token');
    expect(koreaReferrers[0]!.landingPage).toBe(noisyLandingPath);
  });

  it('maps ig_text_post* Threads sources without over-attributing generic Facebook or Instagram traffic', () => {
    for (const src of ['ig_text_post_permalink', 'IG_TEXT_POST_PERMALINK', 'ig_text_post_feed', 'ig_text_post']) {
      expect(classifyOutreachChannelFromSource(src), `source=${src}`).toBe('threads');
    }
    for (const nonThreads of [
      'instagram',
      'instagram.com',
      'l.instagram.com',
      'm.facebook.com',
      'facebook',
      'ig_story',
      'ig_text_post.evil.example',
    ]) {
      expect(classifyOutreachChannelFromSource(nonThreads), `nonThreads=${nonThreads}`).toBeNull();
    }

    for (const shimHost of ['m.facebook.com', 'l.instagram.com']) {
      expect(
        classifyOutreachChannelFromHost(
          shimHost,
          'roundfolio.net',
          '/tools/us-stock-tax?utm_source=ig_text_post_permalink&utm_medium=comment',
        ),
        `shim+ig_text_post_permalink=${shimHost}`,
      ).toBe('threads');
      expect(
        classifyOutreachChannelFromHost(
          shimHost,
          'roundfolio.net',
          '/tools/us-stock-tax?utm_source=ig_text_post_feed&utm_medium=social',
        ),
        `shim+ig_text_post_feed=${shimHost}`,
      ).toBe('threads');
      expect(
        classifyOutreachChannelFromHost(shimHost, 'roundfolio.net', '/tools/us-stock-tax?utm_source=instagram'),
        `shim+instagram=${shimHost}`,
      ).toBe('other_external');
      expect(
        classifyOutreachChannelFromHost(shimHost, 'roundfolio.net', '/tools/us-stock-tax'),
        `bare=${shimHost}`,
      ).toBe('other_external');
    }

    // Live 7-day GA4 scenario: threads/comment + ig_text_post_permalink/comment + l.threads.com + generic m.facebook.com
    const liveScenario = buildOutreachBreakdown(
      [
        {
          pageReferrer: 'https://l.threads.com/',
          landingPage: '/tools/us-stock-tax?gain=500&loss=250&tlh=1&split=0&gift=0',
          referrerType: 'external',
          sessions: 4,
          activeUsers: 4,
          engagedSessions: 1,
          userEngagementDurationSec: 43,
        },
      ],
      [
        {
          channel: 'Unassigned',
          source: 'threads',
          medium: 'comment',
          sessions: 5,
          activeUsers: 5,
          engagedSessions: 0,
          userEngagementDurationSec: 0,
        },
        {
          channel: 'Unassigned',
          source: 'ig_text_post_permalink',
          medium: 'comment',
          sessions: 2,
          activeUsers: 2,
          engagedSessions: 2,
          userEngagementDurationSec: 45,
        },
        {
          channel: 'Organic Social',
          source: 'm.facebook.com',
          medium: 'referral',
          sessions: 2,
          activeUsers: 2,
          engagedSessions: 0,
          userEngagementDurationSec: 0,
        },
      ],
    );

    expect(liveScenario.threads).toEqual({
      sessions: 7,
      activeUsers: 7,
      engagedSessions: 2,
      userEngagementDurationSec: 45,
    });
    expect(liveScenario.other_external).toEqual({
      sessions: 2,
      activeUsers: 2,
      engagedSessions: 0,
      userEngagementDurationSec: 0,
    });
    expect(liveScenario.total).toEqual({
      sessions: 9,
      activeUsers: 9,
      engagedSessions: 2,
      userEngagementDurationSec: 45,
    });

    // Shim referrer carrying utm_source=ig_text_post_permalink deduplicates into threads without leaking into other_external
    const shimDedup = buildOutreachBreakdown(
      [
        {
          pageReferrer: 'https://l.instagram.com/',
          landingPage: '/tools/us-stock-tax?utm_source=ig_text_post_permalink&utm_medium=comment',
          referrerType: 'external',
          sessions: 2,
          activeUsers: 2,
          engagedSessions: 2,
          userEngagementDurationSec: 45,
        },
        {
          pageReferrer: 'https://l.instagram.com/',
          landingPage: '/tools/us-stock-tax?utm_source=instagram',
          referrerType: 'external',
          sessions: 1,
          activeUsers: 1,
          engagedSessions: 1,
          userEngagementDurationSec: 20,
        },
      ],
      [
        {
          channel: 'Unassigned',
          source: 'ig_text_post_permalink',
          medium: 'comment',
          sessions: 2,
          activeUsers: 2,
          engagedSessions: 2,
          userEngagementDurationSec: 45,
        },
        {
          channel: 'Organic Social',
          source: 'instagram',
          medium: 'social',
          sessions: 1,
          activeUsers: 1,
          engagedSessions: 1,
          userEngagementDurationSec: 20,
        },
      ],
    );
    expect(shimDedup.threads).toEqual({
      sessions: 2,
      activeUsers: 2,
      engagedSessions: 2,
      userEngagementDurationSec: 45,
    });
    expect(shimDedup.other_external).toEqual({
      sessions: 1,
      activeUsers: 1,
      engagedSessions: 1,
      userEngagementDurationSec: 20,
    });
  });

  it('builds tool-to-share conversion funnel & Threads engagement diagnostics across zero, zero-share, healthy, malformed, and CLI JSON/text outputs', async () => {
    // 1. Re-export identity between ga4-traffic-quality.ts and ga4-outreach-attribution.ts
    expect(buildToolConversionFunnel).toBe(buildToolConversionFunnelFromOutreach);

    const emptyMetric = { sessions: 0, activeUsers: 0, engagedSessions: 0, userEngagementDurationSec: 0 };
    const makeOutreach = (threadsSessions: number, threadsEngagedSessions: number) => ({
      bridge_blog: { ...emptyMetric },
      stock_cafe: { ...emptyMetric },
      threads: {
        sessions: threadsSessions,
        activeUsers: threadsSessions,
        engagedSessions: threadsEngagedSessions,
        userEngagementDurationSec: threadsEngagedSessions * 40,
      },
      other_external: { ...emptyMetric },
      total: {
        sessions: threadsSessions,
        activeUsers: threadsSessions,
        engagedSessions: threadsEngagedSessions,
        userEngagementDurationSec: threadsEngagedSessions * 40,
      },
    });

    // 2. Zero-activity baseline -> no_tool_activity
    const zeroFunnel: Ga4ToolConversionFunnel = buildToolConversionFunnel([], undefined);
    expect(zeroFunnel).toEqual({
      toolFirstInteractEvents: 0,
      toolNextClickEvents: 0,
      toolBriefingClickEvents: 0,
      toolOptionSelectEvents: 0,
      toolOtherEvents: 0,
      totalToolEvents: 0,
      shareClickEvents: 0,
      shareLandingEvents: 0,
      shareEngageEvents: 0,
      totalShareEvents: 0,
      shareToToolRate: 0,
      threadsSessions: 0,
      threadsEngagedSessions: 0,
      threadsEngagementRate: 0,
      conversionBottleNeck: 'no_tool_activity',
    });

    // Non-tool events + share_landing alone without tool_* activity still classify as no_tool_activity
    const nonToolOnly = buildToolConversionFunnel(
      [
        { eventName: 'life_play_start', eventCount: 12, totalUsers: 9 },
        { eventName: 'briefing_read_depth', eventCount: 8, totalUsers: 6 },
        { eventName: 'share_landing', eventCount: 3, totalUsers: 3 },
      ],
      makeOutreach(5, 2),
    );
    expect(nonToolOnly.totalToolEvents).toBe(0);
    expect(nonToolOnly.shareClickEvents).toBe(0);
    expect(nonToolOnly.shareLandingEvents).toBe(3);
    expect(nonToolOnly.totalShareEvents).toBe(3);
    expect(nonToolOnly.shareToToolRate).toBe(0);
    expect(nonToolOnly.threadsEngagementRate).toBe(0.4);
    expect(nonToolOnly.conversionBottleNeck).toBe('no_tool_activity');

    // 3. Live baseline: 23 tool events / 0 share / 16 Threads sessions -> zero_shares_with_tool_activity
    const zeroShareFunnel = buildToolConversionFunnel(
      [
        { eventName: 'tool_first_interact', eventCount: 11, totalUsers: 9 },
        { eventName: 'tool_option_select', eventCount: 5, totalUsers: 4 },
        { eventName: 'tool_next_click', eventCount: 3, totalUsers: 3 },
        { eventName: 'tool_briefing_click', eventCount: 2, totalUsers: 2 },
        { eventName: 'tool_ranking_submit', eventCount: 2, totalUsers: 2 },
        { eventName: 'briefing_read_depth', eventCount: 10, totalUsers: 7 },
      ],
      makeOutreach(16, 4),
    );
    expect(zeroShareFunnel).toEqual({
      toolFirstInteractEvents: 11,
      toolNextClickEvents: 3,
      toolBriefingClickEvents: 2,
      toolOptionSelectEvents: 5,
      toolOtherEvents: 2,
      totalToolEvents: 23,
      shareClickEvents: 0,
      shareLandingEvents: 0,
      shareEngageEvents: 0,
      totalShareEvents: 0,
      shareToToolRate: 0,
      threadsSessions: 16,
      threadsEngagedSessions: 4,
      threadsEngagementRate: 0.25,
      conversionBottleNeck: 'zero_shares_with_tool_activity',
    });

    // 23 tool events with inbound share_landing/share_engage but 0 outbound share clicks stays zero_shares_with_tool_activity
    const inboundOnlyShare = buildToolConversionFunnel(
      [
        { eventName: 'tool_first_interact', eventCount: 23, totalUsers: 18 },
        { eventName: 'share_landing', eventCount: 4, totalUsers: 4 },
        { eventName: 'share_engage', eventCount: 2, totalUsers: 2 },
      ],
      makeOutreach(16, 3),
    );
    expect(inboundOnlyShare.shareClickEvents).toBe(0);
    expect(inboundOnlyShare.totalShareEvents).toBe(6);
    expect(inboundOnlyShare.shareToToolRate).toBe(0);
    expect(inboundOnlyShare.threadsEngagementRate).toBe(0.1875);
    expect(inboundOnlyShare.conversionBottleNeck).toBe('zero_shares_with_tool_activity');

    // 4. Healthy conversion funnel & rate clamping
    const healthyFunnel = buildToolConversionFunnel(
      [
        { eventName: 'tool_first_interact', eventCount: 10, totalUsers: 8 },
        { eventName: 'tool_next_click', eventCount: 4, totalUsers: 3 },
        { eventName: 'tool_briefing_click', eventCount: 2, totalUsers: 2 },
        { eventName: 'tool_option_select', eventCount: 3, totalUsers: 3 },
        { eventName: 'tool_calc_run', eventCount: 1, totalUsers: 1 },
        { eventName: 'share', eventCount: 5, totalUsers: 4 },
        { eventName: 'share_landing', eventCount: 7, totalUsers: 6 },
        { eventName: 'share_engage', eventCount: 3, totalUsers: 3 },
        { eventName: 'share_copy_fallback', eventCount: 1, totalUsers: 1 },
      ],
      makeOutreach(16, 6),
    );
    expect(healthyFunnel).toEqual({
      toolFirstInteractEvents: 10,
      toolNextClickEvents: 4,
      toolBriefingClickEvents: 2,
      toolOptionSelectEvents: 3,
      toolOtherEvents: 1,
      totalToolEvents: 20,
      shareClickEvents: 5,
      shareLandingEvents: 7,
      shareEngageEvents: 3,
      totalShareEvents: 16,
      shareToToolRate: 0.25,
      threadsSessions: 16,
      threadsEngagedSessions: 6,
      threadsEngagementRate: 0.375,
      conversionBottleNeck: 'healthy_share_funnel',
    });

    const clampedFunnel = buildToolConversionFunnel(
      [
        { eventName: 'tool_first_interact', eventCount: 2, totalUsers: 2 },
        { eventName: 'share', eventCount: 5, totalUsers: 2 },
      ],
      makeOutreach(4, 9),
    );
    expect(clampedFunnel.shareToToolRate).toBe(1);
    expect(clampedFunnel.threadsEngagedSessions).toBe(4);
    expect(clampedFunnel.threadsEngagementRate).toBe(1);
    expect(clampedFunnel.conversionBottleNeck).toBe('healthy_share_funnel');

    // 5. NaN / negative / Infinity / null / malformed rows never throw or produce NaN / -0
    type FunnelEventsInput = Parameters<typeof buildToolConversionFunnel>[0];
    type FunnelOutreachInput = Parameters<typeof buildToolConversionFunnel>[1];
    expect(buildToolConversionFunnel(null, null).conversionBottleNeck).toBe('no_tool_activity');
    expect(
      buildToolConversionFunnel(
        'not-an-array' as unknown as FunnelEventsInput,
        'not-an-object' as unknown as FunnelOutreachInput,
      ),
    ).toEqual(zeroFunnel);

    const malformed = buildToolConversionFunnel(
      [
        null,
        undefined,
        { eventName: 123, eventCount: 10, totalUsers: 2 },
        { eventName: 'tool_first_interact', eventCount: Number.NaN, totalUsers: 1 },
        { eventName: 'tool_next_click', eventCount: -9, totalUsers: 1 },
        { eventName: 'tool_briefing_click', eventCount: Number.POSITIVE_INFINITY, totalUsers: 1 },
        { eventName: 'tool_option_select', eventCount: '8', totalUsers: 1 },
        { eventName: 'tool_first_interact', eventCount: 4.6, totalUsers: 3 },
        { eventName: 'share', eventCount: -0, totalUsers: 0 },
        { eventName: 'share', eventCount: -5, totalUsers: 0 },
        { eventName: 'share_landing', eventCount: Number.NEGATIVE_INFINITY, totalUsers: 0 },
      ] as unknown as FunnelEventsInput,
      {
        threads: {
          sessions: Number.NaN,
          activeUsers: -1,
          engagedSessions: Number.POSITIVE_INFINITY,
          userEngagementDurationSec: -20,
        },
      } as unknown as FunnelOutreachInput,
    );
    expect(malformed).toEqual({
      toolFirstInteractEvents: 5,
      toolNextClickEvents: 0,
      toolBriefingClickEvents: 0,
      toolOptionSelectEvents: 0,
      toolOtherEvents: 0,
      totalToolEvents: 5,
      shareClickEvents: 0,
      shareLandingEvents: 0,
      shareEngageEvents: 0,
      totalShareEvents: 0,
      shareToToolRate: 0,
      threadsSessions: 0,
      threadsEngagedSessions: 0,
      threadsEngagementRate: 0,
      conversionBottleNeck: 'zero_shares_with_tool_activity',
    });
    expect(Object.is(malformed.shareClickEvents, -0)).toBe(false);
    expect(Object.is(malformed.shareToToolRate, -0)).toBe(false);
    expect(Object.is(malformed.threadsEngagementRate, -0)).toBe(false);

    // 6. End-to-end runRemoteAnalytics JSON payload + concise 2-line CLI Tool-to-Share Funnel output
    const cliResult = await runRemoteAnalytics({
      cli: parseCliArgs(['--ga4-only', '--json', '--days', '7']),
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
        if (url === 'https://oauth2.googleapis.com/token') {
          return makeJsonResponse({ access_token: 'ya29.funnel', expires_in: 3600, token_type: 'Bearer' });
        }
        if (url.includes('accountSummaries')) {
          return makeJsonResponse({
            accountSummaries: [
              {
                displayName: 'Round',
                propertySummaries: [{ property: 'properties/545224328', displayName: 'roundfolio.net' }],
              },
            ],
          });
        }
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          dimensions?: Array<{ name: string }>;
          dimensionFilter?: { filter?: { stringFilter?: { value?: string } } };
        };
        const dims = (body.dimensions ?? []).map((d) => d.name);
        if (dims.length === 1 && dims[0] === 'eventName') {
          return makeJsonResponse({
            rows: [
              { dimensionValues: [{ value: 'tool_first_interact' }], metricValues: [{ value: '11' }, { value: '9' }] },
              { dimensionValues: [{ value: 'tool_option_select' }], metricValues: [{ value: '5' }, { value: '4' }] },
              { dimensionValues: [{ value: 'tool_next_click' }], metricValues: [{ value: '3' }, { value: '3' }] },
              { dimensionValues: [{ value: 'tool_briefing_click' }], metricValues: [{ value: '2' }, { value: '2' }] },
              { dimensionValues: [{ value: 'tool_ranking_submit' }], metricValues: [{ value: '2' }, { value: '2' }] },
            ],
          });
        }
        if (dims.includes('sessionSource')) {
          return makeJsonResponse({
            rows: [
              {
                dimensionValues: [{ value: 'Organic Social' }, { value: 'threads' }, { value: 'social' }],
                metricValues: [{ value: '16' }, { value: '14' }, { value: '4' }, { value: '320' }],
              },
            ],
          });
        }
        return makeJsonResponse({ rows: [] });
      },
    });

    expect(cliResult.ga4.status).toBe('ok');
    expect(cliResult.ga4.summary?.toolInteractionEvents?.totalEvents).toBe(23);
    expect(cliResult.ga4.summary?.shareEvents?.totalEvents).toBe(0);
    expect(cliResult.ga4.toolConversionFunnel).toEqual(zeroShareFunnel);

    // JSON serialization retains all existing fields and includes toolConversionFunnel
    const serialized = JSON.parse(JSON.stringify(cliResult)) as typeof cliResult;
    expect(serialized.ga4.summary?.propertyId).toBe('545224328');
    expect(serialized.ga4.toolConversionFunnel).toEqual(zeroShareFunnel);

    const textReport = formatHumanReport(cliResult);
    expect(textReport).toContain('Tool & Share Summary: Tool Events 23 (20 users) | Share Events 0 (0 users)');
    expect(textReport).toContain(
      'Tool-to-Share Funnel: interact 11 / next 3 / briefing 2 / share 0 (tool 23, share 0)\n' +
        '  Share Rate 0.0% (zero_shares_with_tool_activity) | Threads Engagement 4/16 (25.0%)',
    );

    // Manual RemoteAnalyticsResult without precomputed toolConversionFunnel computes fallback in formatHumanReport
    const healthyReport = formatHumanReport({
      authIdentity: 'OAuth Read-Only',
      authKind: 'authorized_user',
      ga4: {
        status: 'ok',
        discoveredProperties: [],
        summary: {
          ...cliResult.ga4.summary!,
          outreachBreakdown: makeOutreach(16, 6),
          roundCustomEvents: [
            { eventName: 'tool_first_interact', eventCount: 10, totalUsers: 8 },
            { eventName: 'tool_next_click', eventCount: 4, totalUsers: 3 },
            { eventName: 'tool_briefing_click', eventCount: 2, totalUsers: 2 },
            { eventName: 'tool_option_select', eventCount: 4, totalUsers: 3 },
            { eventName: 'share', eventCount: 5, totalUsers: 4 },
            { eventName: 'share_landing', eventCount: 3, totalUsers: 3 },
          ],
        },
      },
      gsc: { status: 'skipped', discoveredSites: [] },
    });
    expect(healthyReport).toContain(
      'Tool-to-Share Funnel: interact 10 / next 4 / briefing 2 / share 5 (tool 20, share 8)\n' +
        '  Share Rate 25.0% (healthy_share_funnel) | Threads Engagement 6/16 (37.5%)',
    );
  });
});
