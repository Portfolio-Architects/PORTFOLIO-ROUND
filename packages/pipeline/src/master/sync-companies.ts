import fs from 'node:fs';
import zlib from 'node:zlib';
import { XMLParser } from 'fast-xml-parser';
import { isDirectCliExecution, loadRootEnv } from '../env.js';
import { readResponseTextBounded } from '../filter/robots.js';
import {
  normalizeIngestSiteUrl,
  redactSecrets,
  sanitizeHeaderToken,
  sliceUtf16Safe,
} from '../filter/url-safety.js';
import {
  findLocalWranglerD1SqlitePath,
  openLocalWranglerD1,
  parsePipelineCliFlags,
  saveCompaniesToLocalSqlite,
} from '../storage/local-d1.js';
import {
  CONTEXTUAL_ENTITY_SEEDS,
  CURATED_LISTED_STOCK_SEEDS,
  type MasterCompanySeed,
} from './contextual-seeds.js';
import { normalizeTicker } from './resolver.js';

export interface SecTickersExchangePayload {
  fields: string[];
  data: Array<Array<string | number | null>>;
}

const EXCHANGE_TO_TV_PREFIX: Record<string, string> = {
  NASDAQ: 'NASDAQ',
  NYSE: 'NYSE',
  'NYSE AMERICAN': 'AMEX',
  'NYSE ARCA': 'AMEX',
  AMEX: 'AMEX',
  CBOE: 'CBOE',
  BATS: 'CBOE',
};

export function mapSecExchangeToTvPrefix(exchange: string | null | undefined): string | null {
  if (typeof exchange !== 'string' || !exchange) return null;
  const upper = exchange.trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(EXCHANGE_TO_TV_PREFIX, upper)
    ? EXCHANGE_TO_TV_PREFIX[upper]!
    : null;
}

export function parseSecTickersExchangeJson(payload: SecTickersExchangePayload): MasterCompanySeed[] {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.fields) || !Array.isArray(payload.data)) {
    throw new Error('Invalid SEC company_tickers_exchange.json payload');
  }
  const idxName = payload.fields.indexOf('name');
  const idxTicker = payload.fields.indexOf('ticker');
  const idxExchange = payload.fields.indexOf('exchange');
  if (idxName < 0 || idxTicker < 0 || idxExchange < 0) {
    throw new Error('Invalid SEC company_tickers_exchange.json fields');
  }

  const seenIds = new Set<string>();
  const out: MasterCompanySeed[] = [];

  for (const row of payload.data) {
    if (!Array.isArray(row)) continue;
    const rawTicker = String(row[idxTicker] ?? '').trim().toUpperCase();
    const rawName = String(row[idxName] ?? '').trim();
    const rawExchange = row[idxExchange] ? String(row[idxExchange]) : null;
    const tvPrefix = mapSecExchangeToTvPrefix(rawExchange);
    if (!rawTicker || !rawName || !tvPrefix) continue;
    if (!/^[A-Z0-9](?:[A-Z0-9.-]{0,8}[A-Z0-9])?$/.test(rawTicker)) continue;

    // Normalize US class shares (e.g. BRK-B -> BRK.B) for TradingView symbol consistency
    const ticker = normalizeTicker(rawTicker).replace(/-/g, '.');
    const id = `us-${ticker.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const aliases = rawTicker !== ticker ? [rawTicker] : [];

    out.push({
      id,
      entityType: 'listed_stock',
      market: 'US',
      ticker,
      tvSymbol: `${tvPrefix}:${ticker}`,
      nameKo: rawName,
      nameEn: rawName,
      aliases,
      sectorCode: 'other',
    });
  }

  return out;
}

const MAX_ZIP_XML_BYTES = 64 * 1024 * 1024; // 64 MiB cap (OpenDART CORPCODE.xml is ~12 MiB)
const MAX_SEC_TICKERS_BYTES = 16 * 1024 * 1024;
const MAX_OPENDART_ZIP_BYTES = 32 * 1024 * 1024;
const MAX_INGEST_RESPONSE_BYTES = 1024 * 1024;
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const NON_PRINTABLE_TOKEN_RE = /[^\x21-\x7e]/;

function redactDartKey(message: string, apiKey = ''): string {
  if (typeof message !== 'string') return '';
  let out = message.replace(/(crtfc_key=)[^&\s"']+/gi, '$1***');
  if (typeof apiKey === 'string' && apiKey.length >= 6) {
    out = out.split(apiKey).join('***');
    try {
      const encoded = encodeURIComponent(apiKey);
      if (encoded !== apiKey) {
        out = out.split(encoded).join('***');
      }
    } catch {
      // Skip URI encoding on malformed surrogate key
    }
  }
  return out;
}

async function readResponseBufferBounded(res: Response, maxBytes: number): Promise<Buffer> {
  if (!res) {
    throw new Error('Missing HTTP response');
  }
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    await res.body?.cancel().catch(() => undefined);
    throw new Error('Invalid maxBytes limit');
  }
  const limit = Math.floor(maxBytes);
  if (!res.body || typeof res.body.getReader !== 'function') {
    const ab = await res.arrayBuffer();
    if (ab.byteLength > limit) {
      throw new Error(`Response body exceeds ${limit} byte limit`);
    }
    return Buffer.from(ab);
  }
  if (res.body.locked) {
    throw new Error('Response body stream is already locked');
  }
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    reader = res.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      received += value.byteLength;
      if (received > limit) {
        await reader.cancel().catch(() => undefined);
        throw new Error(`Response body exceeds ${limit} byte limit`);
      }
      chunks.push(value);
    }
  } finally {
    reader?.releaseLock();
  }
  return Buffer.concat(chunks, received);
}

/**
 * Pure-Node ZIP extraction for OpenDART corpCode.xml (supports both Store & Deflate
 * and streaming Data Descriptors via End-Of-Central-Directory parsing).
 * Enforces strict buffer bounds checks and maxOutputLength to defend against corrupted/ZIP-bomb inputs.
 */
export function extractFirstXmlFromZip(
  buffer: Buffer,
  options: { maxOutputBytes?: number } = {},
): string {
  if (!Buffer.isBuffer(buffer)) {
    throw new Error('Invalid ZIP buffer: expected Buffer');
  }
  const safeOptions = options && typeof options === 'object' ? options : {};
  const rawMax = safeOptions.maxOutputBytes;
  const maxOutputBytes =
    typeof rawMax === 'number' && Number.isFinite(rawMax) && rawMax > 0
      ? Math.max(1024, Math.floor(rawMax))
      : MAX_ZIP_XML_BYTES;
  if (buffer.length < 22) {
    throw new Error('Invalid ZIP buffer: too short');
  }

  // Find End of Central Directory signature 0x06054b50 from end of buffer,
  // verifying the PKWARE comment-length invariant (`i + 22 + commentLen === buffer.length`)
  // so random `PK\x05\x06` bytes inside compressed payloads cannot trigger false matches.
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      const commentLen = buffer.readUInt16LE(i + 20);
      if (i + 22 + commentLen === buffer.length) {
        eocdOffset = i;
        break;
      }
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP buffer: EOCD signature not found');
  }

  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  const cdEntries = buffer.readUInt16LE(eocdOffset + 10);
  if (cdOffset > buffer.length) {
    throw new Error('Invalid ZIP buffer: central directory offset out of range');
  }

  let pos = cdOffset;
  for (let entry = 0; entry < cdEntries; entry++) {
    if (pos + 46 > buffer.length) {
      throw new Error('Invalid ZIP central directory: truncated header');
    }
    if (buffer.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error('Invalid ZIP central directory header');
    }
    const compressionMethod = buffer.readUInt16LE(pos + 10);
    const compressedSize = buffer.readUInt32LE(pos + 20);
    const uncompressedSize = buffer.readUInt32LE(pos + 24);
    const fileNameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localHeaderOffset = buffer.readUInt32LE(pos + 42);
    const entryEnd = pos + 46 + fileNameLen + extraLen + commentLen;
    if (entryEnd > buffer.length) {
      throw new Error('Invalid ZIP central directory: entry extends past buffer');
    }
    const fileName = buffer.toString('utf8', pos + 46, pos + 46 + fileNameLen);

    pos = entryEnd;

    if (!fileName.toLowerCase().endsWith('.xml')) continue;

    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff) {
      throw new Error('Unsupported ZIP64 entry');
    }
    if (uncompressedSize > maxOutputBytes) {
      throw new Error(`ZIP XML entry exceeds maxOutputBytes limit (${maxOutputBytes})`);
    }
    if (localHeaderOffset + 30 > buffer.length) {
      throw new Error('Invalid ZIP local file header: offset out of range');
    }
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error('Invalid ZIP local file header');
    }
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + compressedSize > buffer.length) {
      throw new Error('Invalid ZIP local entry: compressed data truncated');
    }
    const compressedData = buffer.subarray(dataStart, dataStart + compressedSize);

    if (compressionMethod === 0) {
      if (compressedData.length > maxOutputBytes) {
        throw new Error(`ZIP XML entry exceeds maxOutputBytes limit (${maxOutputBytes})`);
      }
      return compressedData.toString('utf8');
    }
    if (compressionMethod === 8) {
      return zlib
        .inflateRawSync(compressedData, { maxOutputLength: maxOutputBytes })
        .toString('utf8');
    }
    throw new Error(`Unsupported ZIP compression method: ${compressionMethod}`);
  }

  throw new Error('No XML entry found in OpenDART ZIP archive');
}

export function parseOpenDartCorpCodeXml(xmlString: string): MasterCompanySeed[] {
  if (typeof xmlString !== 'string' || !xmlString.trim()) return [];
  const parser = new XMLParser({
    ignoreAttributes: true,
    parseTagValue: false, // Preserve leading zeros in 6-digit KRX stock codes like "005930"!
    trimValues: true,
  });
  let parsed: {
    result?: {
      list?: Array<{ corp_name?: unknown; corp_eng_name?: unknown; stock_code?: unknown }> | {
        corp_name?: unknown;
        corp_eng_name?: unknown;
        stock_code?: unknown;
      };
    };
  };
  try {
    const rawParsed = parser.parse(xmlString);
    if (!rawParsed || typeof rawParsed !== 'object') return [];
    parsed = rawParsed as typeof parsed;
  } catch {
    return [];
  }

  const rawList = parsed.result?.list;
  if (!rawList) return [];
  const entries = Array.isArray(rawList) ? rawList : [rawList];

  const seen = new Set<string>();
  const out: MasterCompanySeed[] = [];

  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const code = typeof item.stock_code === 'string' ? item.stock_code.trim() : '';
    const nameKo = typeof item.corp_name === 'string' ? item.corp_name.trim() : '';
    const nameEn = typeof item.corp_eng_name === 'string' ? item.corp_eng_name.trim() : '';
    if (!/^\d{6}$/.test(code) || !nameKo) continue;
    if (seen.has(code)) continue;
    seen.add(code);

    out.push({
      id: `kr-${code}`,
      entityType: 'listed_stock',
      market: 'KR',
      ticker: code,
      tvSymbol: `KRX:${code}`,
      nameKo,
      nameEn,
      aliases: [],
      sectorCode: 'other',
    });
  }

  return out;
}

export function parseOpenDartCorpCodeZip(zipBuffer: Buffer): MasterCompanySeed[] {
  const xml = extractFirstXmlFromZip(zipBuffer);
  return parseOpenDartCorpCodeXml(xml);
}

/**
 * Merges synced SEC + OpenDART records with curated Korean names/aliases and contextual seeds.
 * Curated Korean names, aliases, and sector codes enrich raw SEC/OpenDART rows without losing synced coverage.
 */
export function mergeCompanyMasterLists(
  syncedLists: readonly (readonly MasterCompanySeed[])[],
): MasterCompanySeed[] {
  const merged = new Map<string, MasterCompanySeed>();

  for (const list of Array.isArray(syncedLists) ? syncedLists : []) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (item && typeof item === 'object' && typeof item.id === 'string' && item.id) {
        merged.set(item.id, item);
      }
    }
  }

  for (const curated of CURATED_LISTED_STOCK_SEEDS) {
    const existing = merged.get(curated.id);
    if (existing) {
      const mergedAliasTickers = Array.from(
        new Set([...(existing.aliasTickers ?? []), ...(curated.aliasTickers ?? [])]),
      );
      merged.set(curated.id, {
        ...existing,
        nameKo: curated.nameKo,
        nameEn: curated.nameEn || existing.nameEn,
        tvSymbol: curated.tvSymbol ?? existing.tvSymbol,
        sectorCode: curated.sectorCode,
        aliases: Array.from(
          new Set([
            ...(Array.isArray(existing.aliases) ? existing.aliases : []),
            ...curated.aliases,
          ]),
        ),
        ...(mergedAliasTickers.length > 0 ? { aliasTickers: mergedAliasTickers } : {}),
      });
    } else {
      merged.set(curated.id, curated);
    }
  }

  for (const ctx of CONTEXTUAL_ENTITY_SEEDS) {
    merged.set(ctx.id, ctx);
  }

  return Array.from(merged.values());
}

export interface SyncCompaniesOptions {
  secUserAgent?: string;
  openDartApiKey?: string;
  fetchFn?: typeof fetch;
}

export interface SyncCompaniesResult {
  companies: MasterCompanySeed[];
  counts: {
    sec: number;
    openDart: number;
    curatedAndContextual: number;
    total: number;
  };
  warnings: string[];
}

export async function fetchAllCompanyMasters(
  options: SyncCompaniesOptions = {},
): Promise<SyncCompaniesResult> {
  const fetchFn = options.fetchFn ?? fetch;
  const userAgent = sanitizeHeaderToken(
    options.secUserAgent ?? process.env.SEC_USER_AGENT,
    'SecondOrderRadar/1.0 (contact@example.com)',
  );
  const rawDartKey = options.openDartApiKey ?? process.env.OPENDART_API_KEY;
  const openDartKey = typeof rawDartKey === 'string' ? rawDartKey.trim() : '';
  const validOpenDartKey =
    Boolean(openDartKey) && !/\p{Cc}/u.test(openDartKey) && !LONE_SURROGATE_RE.test(openDartKey);
  const warnings: string[] = [];

  let secCompanies: MasterCompanySeed[] = [];
  let krCompanies: MasterCompanySeed[] = [];

  try {
    const secRes = await fetchFn('https://www.sec.gov/files/company_tickers_exchange.json', {
      headers: { 'User-Agent': userAgent, Accept: 'application/json' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!secRes.ok) {
      await secRes.body?.cancel().catch(() => undefined);
      warnings.push(`SEC fetch HTTP ${secRes.status}`);
    } else {
      const rawSec = await readResponseTextBounded(secRes, MAX_SEC_TICKERS_BYTES);
      const json = JSON.parse(rawSec) as SecTickersExchangePayload;
      secCompanies = parseSecTickersExchangeJson(json);
    }
  } catch (err) {
    warnings.push(`SEC fetch failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (validOpenDartKey) {
    try {
      const dartUrl = `https://opendart.fss.or.kr/api/corpCode.xml?crtfc_key=${encodeURIComponent(openDartKey)}`;
      const dartRes = await fetchFn(dartUrl, {
        signal: AbortSignal.timeout(30_000),
      });
      if (!dartRes.ok) {
        await dartRes.body?.cancel().catch(() => undefined);
        warnings.push(`OpenDART fetch HTTP ${dartRes.status}`);
      } else {
        const zipBuf = await readResponseBufferBounded(dartRes, MAX_OPENDART_ZIP_BYTES);
        krCompanies = parseOpenDartCorpCodeZip(zipBuf);
      }
    } catch (err) {
      warnings.push(
        `OpenDART fetch failed: ${redactDartKey((err as Error).message ?? String(err), openDartKey)}`,
      );
    }
  } else {
    warnings.push('OPENDART_API_KEY not configured — using curated KR listed stock master fallback.');
  }

  const companies = mergeCompanyMasterLists([secCompanies, krCompanies]);
  return {
    companies,
    counts: {
      sec: secCompanies.length,
      openDart: krCompanies.length,
      curatedAndContextual: CURATED_LISTED_STOCK_SEEDS.length + CONTEXTUAL_ENTITY_SEEDS.length,
      total: companies.length,
    },
    warnings,
  };
}

function isRetryableCompanyIngestStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function isRetryableCompanyIngestError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === 'TimeoutError' || err.name === 'AbortError' || err instanceof TypeError;
}

export async function pushCompaniesToIngestApi(
  companies: readonly MasterCompanySeed[],
  siteUrl: string,
  ingestToken: string,
  fetchFn: typeof fetch = fetch,
  options: { retryDelayMs?: number } = {},
): Promise<{ upserted: number; batches: number }> {
  // Keep batches <= 100 rows so each Cloudflare D1 Free Tier Worker invocation stays well under 10ms CPU
  const baseUrl = normalizeIngestSiteUrl(siteUrl);
  const trimmedToken = typeof ingestToken === 'string' ? ingestToken.trim() : '';
  if (!trimmedToken || NON_PRINTABLE_TOKEN_RE.test(trimmedToken)) {
    throw new Error('Invalid ingest API token');
  }
  const safeCompanies: readonly MasterCompanySeed[] = Array.isArray(companies) ? companies : [];
  const BATCH_SIZE = 100;
  const safeOptions = options && typeof options === 'object' ? options : {};
  const rawRetryDelay = safeOptions.retryDelayMs;
  const retryDelayMs =
    typeof rawRetryDelay === 'number' && Number.isFinite(rawRetryDelay) && rawRetryDelay >= 0
      ? Math.min(30_000, Math.floor(rawRetryDelay))
      : 400;
  let upserted = 0;
  let batches = 0;
  const endpoint = `${baseUrl}/api/ingest/companies`;

  for (let i = 0; i < safeCompanies.length; i += BATCH_SIZE) {
    const slice = safeCompanies.slice(i, i + BATCH_SIZE).map((c) => ({
      ...c,
      isActive: true,
    }));
    const payloadBody = JSON.stringify({ companies: slice });

    let json: { upserted?: number } | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetchFn(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${trimmedToken}`,
          },
          body: payloadBody,
          signal: AbortSignal.timeout(20_000),
        });
        if (res.ok) {
          const rawJson = await readResponseTextBounded(res, MAX_INGEST_RESPONSE_BYTES);
          json = JSON.parse(rawJson) as { upserted?: number };
          break;
        }
        const text = await readResponseTextBounded(res, 4096).catch(() => '');
        if (attempt === 0 && isRetryableCompanyIngestStatus(res.status)) {
          if (retryDelayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          }
          continue;
        }
        throw new Error(
          `Ingest companies failed (HTTP ${res.status}): ${sliceUtf16Safe(redactSecrets(text, [trimmedToken]), 300)}`,
        );
      } catch (err) {
        if (attempt === 0 && isRetryableCompanyIngestError(err)) {
          if (retryDelayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          }
          continue;
        }
        const rawErrMsg = err instanceof Error ? err.message : String(err);
        const safeErrMsg = redactSecrets(rawErrMsg, [trimmedToken]);
        throw safeErrMsg === rawErrMsg ? err : new Error(safeErrMsg, { cause: err });
      }
    }

    const batchUpserted =
      json && typeof json === 'object' && typeof json.upserted === 'number' && Number.isFinite(json.upserted) && json.upserted >= 0
        ? Math.floor(json.upserted)
        : slice.length;
    upserted += batchUpserted;
    batches += 1;
  }

  return { upserted, batches };
}

export interface SyncCompaniesCliOptions {
  argv?: readonly string[];
  env?: NodeJS.ProcessEnv;
  d1StateDir?: string;
  sqlitePath?: string;
  stepSummaryPath?: string;
  fetchFn?: typeof fetch;
  fetchAllFn?: (options?: SyncCompaniesOptions) => Promise<SyncCompaniesResult>;
  log?: (msg: string) => void;
  warn?: (msg: string) => void;
}

export interface SyncCompaniesCliResult {
  mode: 'dry-run' | 'local' | 'remote';
  counts: SyncCompaniesResult['counts'];
  warnings: string[];
  upserted: number;
  sqlitePath?: string;
  batches?: number;
}

export async function runSyncCompaniesCli(
  options: SyncCompaniesCliOptions = {},
): Promise<SyncCompaniesCliResult> {
  const argv = options.argv ?? process.argv.slice(2);
  const env = options.env ?? process.env;
  const log = options.log ?? ((msg: string) => console.log(msg));
  const warn = options.warn ?? ((msg: string) => console.warn(msg));
  const fetchAllFn = options.fetchAllFn ?? fetchAllCompanyMasters;

  const { mode, dbPath: dbFlagPath } = parsePipelineCliFlags(argv);

  // Fail fast before network fetches if local DB or remote credentials are missing
  let resolvedSqlitePath: string | undefined;
  let siteUrl = '';
  let token = '';

  if (mode === 'local') {
    resolvedSqlitePath = findLocalWranglerD1SqlitePath({
      sqlitePath: options.sqlitePath ?? dbFlagPath,
      d1StateDir: options.d1StateDir,
      env,
    });
  } else if (mode === 'remote') {
    siteUrl = env.PROD_SITE_URL?.trim() ?? '';
    token = env.INGEST_API_TOKEN?.trim() ?? '';
    if (!siteUrl || !token) {
      throw new Error(
        'PROD_SITE_URL and INGEST_API_TOKEN are required when neither --dry-run nor --local is set. Use --local to sync into local Wrangler D1, or --dry-run to preview.',
      );
    }
    siteUrl = normalizeIngestSiteUrl(siteUrl);
    if (NON_PRINTABLE_TOKEN_RE.test(token)) {
      throw new Error('Invalid ingest API token');
    }
  }

  const result = await fetchAllFn({
    secUserAgent: env.SEC_USER_AGENT,
    openDartApiKey: env.OPENDART_API_KEY,
    fetchFn: options.fetchFn,
  });

  log(`[sync-companies] counts: ${JSON.stringify(result.counts)}`);
  if (result.warnings.length > 0) {
    warn(`[sync-companies] warnings: ${JSON.stringify(result.warnings)}`);
  }

  let upserted = 0;
  let batches: number | undefined;
  let pushedSummary = 'DRY RUN (push skipped)';

  if (mode === 'local' && resolvedSqlitePath) {
    const db = openLocalWranglerD1(resolvedSqlitePath);
    try {
      const saved = saveCompaniesToLocalSqlite(db, result.companies);
      upserted = saved.upserted;
    } finally {
      db.close();
    }
    log(`[sync-companies] upserted ${upserted} companies into local D1 (${resolvedSqlitePath})`);
    pushedSummary = `Upserted ${upserted} companies into local D1`;
  } else if (mode === 'remote') {
    const pushed = await pushCompaniesToIngestApi(result.companies, siteUrl, token, options.fetchFn);
    upserted = pushed.upserted;
    batches = pushed.batches;
    log(`[sync-companies] pushed to ingest API: ${JSON.stringify(pushed)}`);
    pushedSummary = `Upserted ${pushed.upserted} companies in ${pushed.batches} batches`;
  } else {
    log(
      `[sync-companies] sample 5: ${JSON.stringify(
        result.companies.slice(0, 5).map((c) => `${c.id} (${c.tvSymbol ?? 'contextual'}) ${c.nameKo}`),
      )}`,
    );
  }

  const summaryPath = (options.stepSummaryPath ?? env.GITHUB_STEP_SUMMARY ?? '').trim();
  if (summaryPath && !summaryPath.includes('\0')) {
    fs.appendFileSync(
      summaryPath,
      `## 상장사 마스터 동기화 요약\n- SEC (US): ${result.counts.sec}\n- OpenDART (KR): ${result.counts.openDart}\n- 총 병합: ${result.counts.total}\n- 결과: ${pushedSummary}\n`,
      'utf-8',
    );
  }

  return {
    mode,
    counts: result.counts,
    warnings: result.warnings,
    upserted,
    sqlitePath: resolvedSqlitePath,
    batches,
  };
}

// Direct CLI execution
if (isDirectCliExecution(import.meta.url)) {
  loadRootEnv();
  runSyncCompaniesCli().catch((err) => {
    const rawMsg = err instanceof Error ? err.stack ?? err.message : String(err);
    console.error(
      '[sync-companies] fatal:',
      redactSecrets(rawMsg, [process.env.INGEST_API_TOKEN, process.env.OPENDART_API_KEY]),
    );
    process.exit(1);
  });
}
