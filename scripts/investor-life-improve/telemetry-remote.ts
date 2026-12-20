import type { InvestorLifeTelemetrySummary } from '../../apps/web/src/lib/queries/investor-life-telemetry.js';

const MAX_TELEMETRY_RESPONSE_BYTES = 2 * 1024 * 1024;
const REMOTE_CONTROL_OR_SPACE_RE = /[\p{Cc}\s]/u;

function hasLoneSurrogate(input: string): boolean {
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) return true;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

async function readResponseTextBounded(res: Response, maxBytes: number): Promise<string> {
  if (!res) return '';
  if (res.body && res.body.locked) {
    throw new Error('Response body stream is already locked');
  }
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    await res.body?.cancel().catch(() => {});
    return '';
  }
  const limit = Math.floor(maxBytes);
  if (!res.body || typeof res.body.getReader !== 'function') {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf-8') > limit) {
      throw new Error(`Response exceeded ${limit} bytes`);
    }
    return text;
  }
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    reader = res.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => {});
        throw new Error(`Response exceeded ${limit} bytes`);
      }
      chunks.push(value);
    }
  } finally {
    reader?.releaseLock();
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))).toString(
    'utf-8',
  );
}

function isFiniteNonNeg(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

export async function fetchRemoteLiveTelemetry(
  options: {
    offline?: boolean;
    siteUrl?: string;
    ingestToken?: string;
    fetchFn?: typeof fetch;
  } = {},
): Promise<InvestorLifeTelemetrySummary | null> {
  if (!options || options.offline) return null;
  const siteCandidate =
    typeof options.siteUrl === 'string'
      ? options.siteUrl
      : options.siteUrl === undefined
        ? (process.env.PROD_SITE_URL ?? '')
        : '';
  const tokenCandidate =
    typeof options.ingestToken === 'string'
      ? options.ingestToken
      : options.ingestToken === undefined
        ? (process.env.INGEST_API_TOKEN ?? '')
        : '';
  const rawSiteUrl = siteCandidate.trim().replace(/\/+$/, '');
  const token = tokenCandidate.trim();
  if (
    !rawSiteUrl ||
    !token ||
    REMOTE_CONTROL_OR_SPACE_RE.test(rawSiteUrl) ||
    REMOTE_CONTROL_OR_SPACE_RE.test(token) ||
    hasLoneSurrogate(rawSiteUrl) ||
    hasLoneSurrogate(token)
  ) {
    return null;
  }

  let endpoint: string;
  try {
    const parsed = new URL(rawSiteUrl);
    if (
      (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
      parsed.username ||
      parsed.password ||
      !parsed.hostname
    ) {
      return null;
    }
    endpoint = `${parsed.origin}/api/investor-life/telemetry`;
  } catch {
    return null;
  }

  const fetchImpl = options.fetchFn ?? fetch;
  try {
    const res = await fetchImpl(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    const rawText = await readResponseTextBounded(res, MAX_TELEMETRY_RESPONSE_BYTES);
    const parsedJson: unknown = JSON.parse(rawText);
    if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) return null;
    const json = parsedJson as Partial<InvestorLifeTelemetrySummary>;
    if (
      !json.funnel ||
      typeof json.funnel !== 'object' ||
      !isFiniteNonNeg(json.funnel.totalRuns) ||
      !isFiniteNonNeg(json.funnel.completedRuns) ||
      !isFiniteNonNeg(json.funnel.abandonedRuns) ||
      !Array.isArray(json.funnel.buckets) ||
      !json.reactions ||
      typeof json.reactions !== 'object' ||
      !isFiniteNonNeg(json.reactions.totalVotes) ||
      !json.reactions.byCode ||
      typeof json.reactions.byCode !== 'object' ||
      !isFiniteNonNeg(json.reactions.byCode.fun) ||
      !isFiniteNonNeg(json.reactions.byCode.moved) ||
      !Array.isArray(json.reactions.byEnding) ||
      !Array.isArray(json.choices)
    ) {
      return null;
    }
    return json as InvestorLifeTelemetrySummary;
  } catch {
    return null;
  }
}
