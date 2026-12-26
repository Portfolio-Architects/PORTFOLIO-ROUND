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
  buildOutreachBreakdown,
  buildToolConversionFunnel,
  type Ga4ToolConversionFunnel,
} from './ga4-traffic-quality.js';
import {
  describeCredentialIdentity,
  fetchGoogleAccessToken,
  GA4_READONLY_SCOPE,
  GSC_READONLY_SCOPE,
  loadAnalyticsCredentials,
  redactSecrets,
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
    toolConversionFunnel?: Ga4ToolConversionFunnel;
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

const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const FORBIDDEN_ENV_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function loadDotEnvIfPresent(repoRoot: string): void {
  if (typeof repoRoot !== 'string' || !repoRoot || repoRoot.includes('\0')) return;
  const envPath = path.join(repoRoot, '.env');
  try {
    if (!fs.statSync(envPath).isFile()) return;
  } catch {
    return;
  }
  const content = fs.readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '');
  for (const rawLine of content.split(/\r\n?|\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const line = trimmed.replace(/^export\s+/, '');
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (!ENV_KEY_PATTERN.test(key) || FORBIDDEN_ENV_KEYS.has(key)) continue;
    if (process.env[key] !== undefined && process.env[key] !== '') continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    } else {
      const commentIdx = value.search(/\s+#/);
      if (commentIdx >= 0) value = value.slice(0, commentIdx).trimEnd();
    }
    if (value !== '' || process.env[key] === undefined) {
      process.env[key] = value;
    }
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

  const parseDaysValue = (raw: string): void => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 365) {
      days = Math.round(parsed);
    }
  };

  const safeArgv: readonly unknown[] = Array.isArray(argv) ? argv : [];
  for (let i = 0; i < safeArgv.length; i += 1) {
    const rawArg = safeArgv[i];
    if (typeof rawArg !== 'string') continue;
    const arg = rawArg;
    const nextArg = safeArgv[i + 1];
    const hasNextValue = typeof nextArg === 'string' && !nextArg.startsWith('--');
    if (arg === '--check') {
      checkOnly = true;
    } else if (arg === '--ga4-only') {
      ga4Only = true;
    } else if (arg === '--gsc-only') {
      gscOnly = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg.startsWith('--days=')) {
      parseDaysValue(arg.slice('--days='.length));
    } else if (arg === '--days' && hasNextValue) {
      parseDaysValue(nextArg);
      i += 1;
    } else if (arg.startsWith('--property=')) {
      const val = arg.slice('--property='.length).trim();
      if (val) propertyId = val;
    } else if (arg === '--property' && hasNextValue) {
      const val = nextArg.trim();
      if (val) propertyId = val;
      i += 1;
    } else if (arg.startsWith('--site=')) {
      const val = arg.slice('--site='.length).trim();
      if (val) siteUrl = val;
    } else if (arg === '--site' && hasNextValue) {
      const val = nextArg.trim();
      if (val) siteUrl = val;
      i += 1;
    }
  }

  return { days, checkOnly, ga4Only, gscOnly, json, propertyId, siteUrl };
}

function formatPct(ratio: number): string {
  const safe = Number.isFinite(ratio) ? ratio : 0;
  const pct = safe * 100;
  return `${(Object.is(pct, -0) || Math.abs(pct) < 0.05 ? 0 : pct).toFixed(1)}%`;
}

const ANOMALY_REASON_LABELS: Record<Ga4BotAnomalyReason, string> = {
  mobile_desktop_resolution: 'mobile_ua_desktop_res',
  headless_viewport: 'headless_viewport',
  gtm_probe: 'gtm_probe',
  ga_ignore_probe: 'ga_ignore_probe',
  missing_client_metadata: 'missing_os_browser',
  non_kr_zero_engagement: 'non_kr_zero_engage',
};

const NOISY_REFERRER_QUERY_KEYS = new Set<string>([
  'logging_media_id',
  'logging_media_author_id',
  'ranking_info_token',
  'xmt',
  'slof',
  'fbclid',
  'igshid',
  'igsh',
]);

export function formatReferrerLandingPath(rawPath: string): string {
  if (typeof rawPath !== 'string') return '';
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed === '(not set)') return trimmed;
  const qIdx = trimmed.indexOf('?');
  if (qIdx < 0) return trimmed;
  const hashIdx = trimmed.indexOf('#', qIdx);
  const basePath = trimmed.slice(0, qIdx);
  const rawQuery = hashIdx >= 0 ? trimmed.slice(qIdx + 1, hashIdx) : trimmed.slice(qIdx + 1);
  const hashPart = hashIdx >= 0 ? trimmed.slice(hashIdx) : '';
  const kept: string[] = [];
  for (const segment of rawQuery.split('&')) {
    if (!segment) continue;
    const eqIdx = segment.indexOf('=');
    const rawKey = eqIdx >= 0 ? segment.slice(0, eqIdx) : segment;
    let decodedKey = rawKey;
    try {
      decodedKey = decodeURIComponent(rawKey.replace(/\+/g, ' '));
    } catch {
      // Keep rawKey when percent-encoding is malformed
    }
    if (NOISY_REFERRER_QUERY_KEYS.has(decodedKey.trim().toLowerCase())) continue;
    kept.push(segment);
  }
  return kept.length > 0 ? `${basePath}?${kept.join('&')}${hashPart}` : `${basePath}${hashPart}`;
}

export function formatHumanReport(result: RemoteAnalyticsResult): string {
  if (!result || typeof result !== 'object') return '';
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
      if (typeof s.koreaHuman7dAvgDau === 'number' && Number.isFinite(s.koreaHuman7dAvgDau)) {
        lines.push(
          `South Korea 7d Human DAU: ${s.koreaHuman7dAvgDau}/day (bot-filtered, ${s.koreaDaily?.length ?? 0} daily rows)`,
        );
      }
      const botEngagedNote =
        tq.suspectedBotEngagedSessions > 0
          ? ` (excl. ${tq.suspectedBotEngagedSessions} bot)`
          : '';
      const nonKrNote =
        eng.nonKoreaEngagedSessions > 0
          ? `, Non-KR Engaged: ${eng.nonKoreaEngagedSessions} (${eng.nonKoreaEngagedCountries.join(', ')})`
          : ', Non-KR Engaged: 0';
      lines.push(
        `Engaged Split: ${eng.engagedSessions} engaged sessions${botEngagedNote} | Avg Engagement ${eng.avgEngagementPerEngagedSessionSec}s/engaged sess${nonKrNote}`,
      );
      const botEngagedTqNote =
        tq.suspectedBotEngagedSessions > 0
          ? `, incl. ${tq.suspectedBotEngagedSessions} engaged`
          : '';
      lines.push(
        `Traffic Quality: Suspected Bot ${tq.suspectedBotSessions}/${tq.totalSessions} (${formatPct(tq.suspectedBotShare)}${botEngagedTqNote}) | Human-Likely ${tq.humanLikelySessions} sessions (Engaged ${formatPct(tq.humanLikelyEngagedRate)})`,
      );

      if (s.naverSearchBreakdown) {
        const nb = s.naverSearchBreakdown;
        lines.push(
          `Naver Search: ${nb.sessions} sessions (${nb.activeUsers} users, ${nb.engagedSessions} engaged) | PC ${nb.pcSearch.sessions} / Mobile ${nb.mobileSearch.sessions} | Organic Source ${nb.sourceOrganic.sessions}`,
        );
      }
      if (s.outreachBreakdown) {
        const ob = s.outreachBreakdown;
        lines.push(
          `External Outreach: Total ${ob.total.sessions} sessions (${ob.total.engagedSessions} engaged) | bridge_blog ${ob.bridge_blog.sessions} | stock_cafe ${ob.stock_cafe.sessions} | threads ${ob.threads?.sessions ?? 0} | other_external ${ob.other_external.sessions}`,
        );
      }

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
        lines.push('Bot / Resolution Anomalies:');
        for (const a of tq.topAnomalies.slice(0, 8)) {
          const reasons = Array.isArray(a.reasons) ? a.reasons : [];
          const reasonText = reasons
            .map((r) => ANOMALY_REASON_LABELS[r] ?? r)
            .join(', ');
          const landingNote =
            a.landingPage && (reasons.includes('gtm_probe') || reasons.includes('ga_ignore_probe'))
              ? ` ${a.landingPage}`
              : '';
          const engagedNote = a.engagedSessions > 0 ? `, ${a.engagedSessions} engaged` : '';
          lines.push(
            `  - ${a.country} | ${a.deviceCategory} ${a.operatingSystem}/${a.browser} | ${a.screenResolution}${landingNote}: ${a.sessions} sessions (${a.userEngagementDurationSec}s${engagedNote}) [${reasonText}]`,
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
      if (Array.isArray(s.sources) && s.sources.length > 0) {
        lines.push('Sources / Mediums:');
        for (const src of s.sources.slice(0, 10)) {
          lines.push(
            `  - ${src.source} / ${src.medium} (${src.channel}): ${src.sessions} sessions, ${src.activeUsers} users, ${src.engagedSessions} engaged, ${src.userEngagementDurationSec}s`,
          );
        }
      }
      if (Array.isArray(s.koreaReferrers) && s.koreaReferrers.length > 0) {
        lines.push('South Korea Referrers (non-empty):');
        for (const ref of s.koreaReferrers.slice(0, 10)) {
          lines.push(
            `  - [${ref.referrerType}] ${ref.pageReferrer} -> ${formatReferrerLandingPath(ref.landingPage)}: ${ref.sessions} sessions, ${ref.activeUsers} users, ${ref.engagedSessions} engaged, ${ref.userEngagementDurationSec}s`,
          );
        }
      }
      if (s.toolInteractionEvents || s.shareEvents) {
        lines.push(
          `Tool & Share Summary: Tool Events ${s.toolInteractionEvents?.totalEvents ?? 0} (${s.toolInteractionEvents?.totalUsers ?? 0} users) | Share Events ${s.shareEvents?.totalEvents ?? 0} (${s.shareEvents?.totalUsers ?? 0} users)`,
        );
      }
      const funnel =
        result.ga4.toolConversionFunnel ??
        buildToolConversionFunnel(
          s.roundCustomEvents,
          s.outreachBreakdown ?? buildOutreachBreakdown(s.koreaReferrers, s.sources),
        );
      lines.push(
        `Tool-to-Share Funnel: interact ${funnel.toolFirstInteractEvents} / next ${funnel.toolNextClickEvents} / briefing ${funnel.toolBriefingClickEvents} / share ${funnel.shareClickEvents} (tool ${funnel.totalToolEvents}, share ${funnel.totalShareEvents})`,
      );
      lines.push(
        `  Share Rate ${formatPct(funnel.shareToToolRate)} (${funnel.conversionBottleNeck}) | Threads Engagement ${funnel.threadsEngagedSessions}/${funnel.threadsSessions} (${formatPct(funnel.threadsEngagementRate)})`,
      );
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
      if (Array.isArray(s.devices) && s.devices.length > 0) {
        lines.push('Devices:');
        for (const d of s.devices) {
          lines.push(
            `  - ${d.key}: ${d.clicks} clicks, ${d.impressions} imp, CTR ${formatPct(d.ctr)}, pos ${d.position}`,
          );
        }
      }
      if (s.topQueries.length > 0) {
        lines.push('Top Queries:');
        for (const q of s.topQueries.slice(0, 15)) {
          lines.push(
            `  - ${q.key}: ${q.clicks} clicks, ${q.impressions} imp, CTR ${formatPct(q.ctr)}, pos ${q.position}`,
          );
        }
      }
      if (Array.isArray(s.queryPages) && s.queryPages.length > 0) {
        lines.push('Query x Page (striking distance <=20 highlighted):');
        for (const qp of s.queryPages.slice(0, 15)) {
          let shortPage = qp.page;
          try {
            shortPage = new URL(qp.page).pathname || '/';
          } catch {
            // Keep raw URL when non-standard
          }
          const strikeTag = qp.position > 0 && qp.position <= 20 ? ' [striking]' : '';
          lines.push(
            `  - ${qp.query} -> ${shortPage}: ${qp.clicks} clicks, ${qp.impressions} imp, CTR ${formatPct(qp.ctr)}, pos ${qp.position}${strikeTag}`,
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

  const credentialSecrets: Array<string | undefined> = [
    env.GOOGLE_ANALYTICS_KEY_JSON,
    ...(credentials.kind === 'authorized_user'
      ? [credentials.clientSecret, credentials.refreshToken]
      : [credentials.privateKey]),
  ];

  // For authorized_user refresh tokens, one refresh returns an access token covering all granted scopes.
  let sharedOAuthToken: Awaited<ReturnType<typeof fetchGoogleAccessToken>> | null = null;
  if (credentials.kind === 'authorized_user' && (runGa4 || runGsc)) {
    try {
      sharedOAuthToken = await fetchGoogleAccessToken({
        credentials,
        scopes: [GA4_READONLY_SCOPE, GSC_READONLY_SCOPE],
        fetchImpl,
      });
    } catch (err) {
      const redacted = redactSecrets(
        err instanceof Error ? err.message : String(err),
        credentialSecrets,
      );
      throw new Error(redacted, { cause: err });
    }
  }
  if (sharedOAuthToken?.accessToken) {
    credentialSecrets.push(sharedOAuthToken.accessToken);
  }

  if (runGa4) {
    let ga4AccessToken: string | undefined;
    try {
      const token =
        sharedOAuthToken ??
        (await fetchGoogleAccessToken({
          credentials,
          scopes: [GA4_READONLY_SCOPE],
          fetchImpl,
        }));
      ga4AccessToken = token.accessToken;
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
        const summary = await collectRoundGa4Summary({
          accessToken: token.accessToken,
          propertyId: targetId,
          days: options.cli.days,
          quotaProjectId: token.quotaProjectId,
          fetchImpl,
        });
        result.ga4.summary = summary;
        result.ga4.toolConversionFunnel = buildToolConversionFunnel(
          summary.roundCustomEvents,
          summary.outreachBreakdown,
        );
        result.ga4.status = 'ok';
      }
    } catch (err) {
      result.ga4.status = 'error';
      result.ga4.message = redactSecrets(err instanceof Error ? err.message : String(err), [
        ...credentialSecrets,
        ga4AccessToken,
      ]);
    }
  }

  if (runGsc) {
    let gscAccessToken: string | undefined;
    try {
      const token =
        sharedOAuthToken ??
        (await fetchGoogleAccessToken({
          credentials,
          scopes: [GSC_READONLY_SCOPE],
          fetchImpl,
        }));
      gscAccessToken = token.accessToken;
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
      result.gsc.message = redactSecrets(err instanceof Error ? err.message : String(err), [
        ...credentialSecrets,
        gscAccessToken,
      ]);
    }
  }

  return result;
}

function safeRealpath(p: string): string {
  const resolved = path.resolve(p);
  try {
    return fs.realpathSync(resolved);
  } catch {
    return resolved;
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  safeRealpath(process.argv[1]).toLowerCase() ===
    safeRealpath(fileURLToPath(import.meta.url)).toLowerCase();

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
      const rawMsg = err instanceof Error ? err.message : String(err);
      console.error(redactSecrets(rawMsg, [process.env.GOOGLE_ANALYTICS_KEY_JSON]));
      process.exitCode = 1;
    });
}
