import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collectRoundGa4Summary,
  discoverGa4Properties,
  selectPreferredGa4Property,
  type DiscoveredGa4Property,
  type Ga4BotAnomalyReason,
  type RoundGa4Summary,
} from './ga4-client.js';
import {
  describeCredentialIdentity,
  fetchGoogleAccessToken,
  GA4_READONLY_SCOPE,
  GSC_READONLY_SCOPE,
  loadAnalyticsCredentials,
} from './google-auth.js';
import {
  collectRoundGscSummary,
  discoverSearchConsoleSites,
  selectPreferredGscSite,
  type DiscoveredGscSite,
  type RoundGscSummary,
} from './gsc-client.js';

export interface AnalyticsCliOptions {
  days: number;
  checkOnly: boolean;
  ga4Only: boolean;
  gscOnly: boolean;
  json: boolean;
  propertyId?: string;
  siteUrl?: string;
}

export interface RemoteAnalyticsResult {
  authIdentity: string;
  authKind: 'service_account' | 'authorized_user';
  ga4: {
    status: 'ok' | 'no_access' | 'skipped' | 'error';
    discoveredProperties: DiscoveredGa4Property[];
    summary?: RoundGa4Summary;
    message?: string;
  };
  gsc: {
    status: 'ok' | 'no_access' | 'skipped' | 'error';
    discoveredSites: DiscoveredGscSite[];
    summary?: RoundGscSummary;
    message?: string;
  };
}

export function resolveRepoRoot(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, '..', '..');
}

export function loadDotEnvIfPresent(repoRoot: string): void {
  const envPath = path.join(repoRoot, '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (!key || process.env[key] !== undefined) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

export function parseCliArgs(argv: ReadonlyArray<string>): AnalyticsCliOptions {
  let days = 28;
  let checkOnly = false;
  let ga4Only = false;
  let gscOnly = false;
  let json = false;
  let propertyId: string | undefined;
  let siteUrl: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') {
      checkOnly = true;
    } else if (arg === '--ga4-only') {
      ga4Only = true;
    } else if (arg === '--gsc-only') {
      gscOnly = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--days' && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 365) {
        days = Math.round(parsed);
      }
      i += 1;
    } else if (arg === '--property' && argv[i + 1]) {
      propertyId = argv[i + 1]?.trim();
      i += 1;
    } else if (arg === '--site' && argv[i + 1]) {
      siteUrl = argv[i + 1]?.trim();
      i += 1;
    }
  }

  return { days, checkOnly, ga4Only, gscOnly, json, propertyId, siteUrl };
}

function formatPct(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

const ANOMALY_REASON_LABELS: Record<Ga4BotAnomalyReason, string> = {
  mobile_desktop_resolution: 'mobile_ua_desktop_res',
  headless_viewport: 'headless_viewport',
  missing_client_metadata: 'missing_os_browser',
  non_kr_zero_engagement: 'non_kr_zero_engage',
};

export function formatHumanReport(result: RemoteAnalyticsResult): string {
  const lines: string[] = [];
  lines.push(`Auth: ${result.authIdentity}`);
  lines.push('');

  lines.push('=== Google Analytics 4 (GA4) ===');
  if (result.ga4.status === 'skipped') {
    lines.push('Skipped (--gsc-only)');
  } else if (result.ga4.status === 'no_access') {
    lines.push(`Status: NO ACCESS (${result.ga4.message ?? 'No GA4 property found'})`);
    lines.push(
      result.authKind === 'authorized_user'
        ? 'Action: Run `npm run analytics:login` with a Google account that has GA4 access.'
        : 'Action: Add the service account email as Viewer in GA4 Admin > Property access management.',
    );
  } else if (result.ga4.status === 'error') {
    lines.push(`Status: ERROR — ${result.ga4.message}`);
  } else {
    const props = result.ga4.discoveredProperties
      .map((p) => `${p.displayName} (ID: ${p.propertyId})`)
      .join(', ');
    if (props) lines.push(`Discovered Properties: ${props}`);
    if (result.ga4.summary) {
      const s = result.ga4.summary;
      const kr = s.korea;
      const eng = s.engaged;
      const tq = s.trafficQuality;

      lines.push(
        `Property ${s.propertyId} | Range: ${s.startDate}..${s.endDate} (${s.days}d)`,
      );
      lines.push(
        `All Traffic: Users ${s.overview.activeUsers} | Sessions ${s.overview.sessions} | Pageviews ${s.overview.screenPageViews} | Engaged ${s.overview.engagedSessions} (${formatPct(s.overview.engagementRate)}) | Avg Duration ${s.overview.averageSessionDurationSec}s | Engagement ${s.overview.userEngagementDurationSec}s`,
      );
      lines.push(
        `South Korea: Users ${kr.overview.activeUsers} | Sessions ${kr.overview.sessions} | Pageviews ${kr.overview.screenPageViews} | Engaged ${kr.overview.engagedSessions} (${formatPct(kr.overview.engagementRate)}) | Avg Engagement ${kr.avgEngagementPerSessionSec}s/sess | Avg Duration ${kr.overview.averageSessionDurationSec}s`,
      );
      const nonKrNote =
        eng.nonKoreaEngagedSessions > 0
          ? `, Non-KR Engaged: ${eng.nonKoreaEngagedSessions} (${eng.nonKoreaEngagedCountries.join(', ')})`
          : ', Non-KR Engaged: 0';
      lines.push(
        `Engaged Split: ${eng.engagedSessions} engaged sessions | Avg Engagement ${eng.avgEngagementPerEngagedSessionSec}s/engaged sess${nonKrNote}`,
      );
      lines.push(
        `Traffic Quality: Suspected Bot ${tq.suspectedBotSessions}/${tq.totalSessions} (${formatPct(tq.suspectedBotShare)}) | Human-Likely ${tq.humanLikelySessions} sessions (Engaged ${formatPct(tq.humanLikelyEngagedRate)})`,
      );

      if (kr.topPages.length > 0) {
        lines.push('Top Pages (South Korea):');
        for (const p of kr.topPages.slice(0, 10)) {
          lines.push(
            `  - ${p.pagePath}: ${p.screenPageViews} views, ${p.activeUsers} users, ${p.engagedSessions} engaged, ${p.userEngagementDurationSec}s engagement`,
          );
        }
      }
      if (s.countries.length > 0) {
        lines.push('Countries:');
        for (const c of s.countries.slice(0, 8)) {
          lines.push(
            `  - ${c.country}: ${c.sessions} sessions, ${c.activeUsers} users, ${c.engagedSessions} engaged (${formatPct(c.engagementRate)}), ${c.userEngagementDurationSec}s engagement`,
          );
        }
      }
      if (tq.topAnomalies.length > 0) {
        lines.push('Bot / Resolution Anomalies (0 engaged):');
        for (const a of tq.topAnomalies.slice(0, 8)) {
          const reasonText = a.reasons.map((r) => ANOMALY_REASON_LABELS[r]).join(', ');
          lines.push(
            `  - ${a.country} | ${a.deviceCategory} ${a.operatingSystem}/${a.browser} | ${a.screenResolution}: ${a.sessions} sessions (${a.userEngagementDurationSec}s) [${reasonText}]`,
          );
        }
      }
      if (s.topPages.length > 0) {
        lines.push('Top Pages (All):');
        for (const p of s.topPages.slice(0, 10)) {
          lines.push(
            `  - ${p.pagePath}: ${p.screenPageViews} views, ${p.activeUsers} users, ${p.engagedSessions} engaged, ${p.averageSessionDurationSec}s`,
          );
        }
      }
      if (s.channels.length > 0) {
        lines.push('Channels:');
        for (const c of s.channels) {
          lines.push(
            `  - ${c.channel}: ${c.sessions} sessions, ${c.activeUsers} users, ${c.engagedSessions} engaged`,
          );
        }
      }
      if (s.roundCustomEvents.length > 0) {
        lines.push('Round Custom Events:');
        for (const e of s.roundCustomEvents) {
          lines.push(`  - ${e.eventName}: ${e.eventCount} events (${e.totalUsers} users)`);
        }
      }
    }
  }

  lines.push('');
  lines.push('=== Google Search Console (GSC) ===');
  if (result.gsc.status === 'skipped') {
    lines.push('Skipped (--ga4-only)');
  } else if (result.gsc.status === 'no_access') {
    lines.push(`Status: NO ACCESS (${result.gsc.message ?? 'No verified site found'})`);
    lines.push(
      result.authKind === 'authorized_user'
        ? 'Action: Run `npm run analytics:login` with a Google account that has Search Console access.'
        : 'Action: Add the service account email in Search Console > Settings > Users and permissions.',
    );
  } else if (result.gsc.status === 'error') {
    lines.push(`Status: ERROR — ${result.gsc.message}`);
  } else {
    const sites = result.gsc.discoveredSites
      .map((s) => `${s.siteUrl} (${s.permissionLevel})`)
      .join(', ');
    if (sites) lines.push(`Discovered Sites: ${sites}`);
    if (result.gsc.summary) {
      const s = result.gsc.summary;
      lines.push(`Site: ${s.siteUrl} | Range: ${s.startDate}..${s.endDate} (${s.days}d)`);
      lines.push(
        `Clicks: ${s.totals.clicks} | Impressions: ${s.totals.impressions} | CTR: ${formatPct(s.totals.ctr)} | Avg Position: ${s.totals.position}`,
      );
      if (s.topQueries.length > 0) {
        lines.push('Top Queries:');
        for (const q of s.topQueries.slice(0, 15)) {
          lines.push(
            `  - ${q.key}: ${q.clicks} clicks, ${q.impressions} imp, CTR ${formatPct(q.ctr)}, pos ${q.position}`,
          );
        }
      }
      if (s.topPages.length > 0) {
        lines.push('Top Pages:');
        for (const p of s.topPages.slice(0, 10)) {
          lines.push(
            `  - ${p.key}: ${p.clicks} clicks, ${p.impressions} imp, CTR ${formatPct(p.ctr)}, pos ${p.position}`,
          );
        }
      }
    }
  }

  return lines.join('\n');
}

export async function runRemoteAnalytics(options: {
  cli: AnalyticsCliOptions;
  repoRoot?: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}): Promise<RemoteAnalyticsResult> {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;

  const credentials = loadAnalyticsCredentials({
    repoRoot,
    keyPath: env.GOOGLE_ANALYTICS_KEY_PATH,
    keyJson: env.GOOGLE_ANALYTICS_KEY_JSON,
    quotaProjectOverride: env.GOOGLE_ANALYTICS_QUOTA_PROJECT,
  });

  const runGa4 = !options.cli.gscOnly;
  const runGsc = !options.cli.ga4Only;

  const result: RemoteAnalyticsResult = {
    authIdentity: describeCredentialIdentity(credentials),
    authKind: credentials.kind,
    ga4: { status: runGa4 ? 'no_access' : 'skipped', discoveredProperties: [] },
    gsc: { status: runGsc ? 'no_access' : 'skipped', discoveredSites: [] },
  };

  // For authorized_user refresh tokens, one refresh returns an access token covering all granted scopes.
  const sharedOAuthToken =
    credentials.kind === 'authorized_user' && (runGa4 || runGsc)
      ? await fetchGoogleAccessToken({
          credentials,
          scopes: [GA4_READONLY_SCOPE, GSC_READONLY_SCOPE],
          fetchImpl,
        })
      : null;

  if (runGa4) {
    try {
      const token =
        sharedOAuthToken ??
        (await fetchGoogleAccessToken({
          credentials,
          scopes: [GA4_READONLY_SCOPE],
          fetchImpl,
        }));
      const discovered = await discoverGa4Properties(token.accessToken, {
        quotaProjectId: token.quotaProjectId,
        fetchImpl,
      });
      result.ga4.discoveredProperties = discovered;

      const explicitId = (options.cli.propertyId ?? env.GA4_PROPERTY_ID ?? '').trim();
      const targetId = explicitId || selectPreferredGa4Property(discovered)?.propertyId || '';

      if (!targetId) {
        result.ga4.status = 'no_access';
        result.ga4.message = 'Authenticated identity has access to 0 GA4 properties.';
      } else if (options.cli.checkOnly) {
        result.ga4.status = 'ok';
        result.ga4.message = `Ready (property ${targetId})`;
      } else {
        result.ga4.summary = await collectRoundGa4Summary({
          accessToken: token.accessToken,
          propertyId: targetId,
          days: options.cli.days,
          quotaProjectId: token.quotaProjectId,
          fetchImpl,
        });
        result.ga4.status = 'ok';
      }
    } catch (err) {
      result.ga4.status = 'error';
      result.ga4.message = err instanceof Error ? err.message : String(err);
    }
  }

  if (runGsc) {
    try {
      const token =
        sharedOAuthToken ??
        (await fetchGoogleAccessToken({
          credentials,
          scopes: [GSC_READONLY_SCOPE],
          fetchImpl,
        }));
      const discovered = await discoverSearchConsoleSites(token.accessToken, {
        quotaProjectId: token.quotaProjectId,
        fetchImpl,
      });
      result.gsc.discoveredSites = discovered;

      const explicitSite = (options.cli.siteUrl ?? env.GSC_SITE_URL ?? '').trim();
      const targetSite = explicitSite || selectPreferredGscSite(discovered)?.siteUrl || '';

      if (!targetSite) {
        result.gsc.status = 'no_access';
        result.gsc.message = 'Authenticated identity has access to 0 Search Console properties.';
      } else if (options.cli.checkOnly) {
        result.gsc.status = 'ok';
        result.gsc.message = `Ready (${targetSite})`;
      } else {
        result.gsc.summary = await collectRoundGscSummary({
          accessToken: token.accessToken,
          siteUrl: targetSite,
          days: options.cli.days,
          quotaProjectId: token.quotaProjectId,
          fetchImpl,
        });
        result.gsc.status = 'ok';
      }
    } catch (err) {
      result.gsc.status = 'error';
      result.gsc.message = err instanceof Error ? err.message : String(err);
    }
  }

  return result;
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  const repoRoot = resolveRepoRoot();
  loadDotEnvIfPresent(repoRoot);
  const cli = parseCliArgs(process.argv.slice(2));
  runRemoteAnalytics({ cli, repoRoot })
    .then((result) => {
      if (cli.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.log(formatHumanReport(result));
      }
      const anyError = result.ga4.status === 'error' || result.gsc.status === 'error';
      if (anyError) process.exitCode = 1;
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    });
}
