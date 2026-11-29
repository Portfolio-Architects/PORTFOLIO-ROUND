import fs from 'node:fs';
import zlib from 'node:zlib';
import { XMLParser } from 'fast-xml-parser';
import { isDirectCliExecution, loadRootEnv } from '../env.js';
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
  if (!exchange) return null;
  const upper = exchange.trim().toUpperCase();
  return EXCHANGE_TO_TV_PREFIX[upper] ?? null;
}

export function parseSecTickersExchangeJson(payload: SecTickersExchangePayload): MasterCompanySeed[] {
  const idxName = payload.fields.indexOf('name');
  const idxTicker = payload.fields.indexOf('ticker');
  const idxExchange = payload.fields.indexOf('exchange');
  if (idxName < 0 || idxTicker < 0 || idxExchange < 0) {
    throw new Error('Invalid SEC company_tickers_exchange.json fields');
  }

  const seenIds = new Set<string>();
  const out: MasterCompanySeed[] = [];

  for (const row of payload.data) {
    const rawTicker = String(row[idxTicker] ?? '').trim().toUpperCase();
    const rawName = String(row[idxName] ?? '').trim();
    const rawExchange = row[idxExchange] ? String(row[idxExchange]) : null;
    const tvPrefix = mapSecExchangeToTvPrefix(rawExchange);
    if (!rawTicker || !rawName || !tvPrefix) continue;
    if (!/^[A-Z0-9.-]{1,10}$/.test(rawTicker)) continue;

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

/**
 * Pure-Node ZIP extraction for OpenDART corpCode.xml (supports both Store & Deflate
 * and streaming Data Descriptors via End-Of-Central-Directory parsing).
 */
export function extractFirstXmlFromZip(buffer: Buffer): string {
  // Find End of Central Directory signature 0x06054b50 from end of buffer
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP buffer: EOCD signature not found');
  }

  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  const cdEntries = buffer.readUInt16LE(eocdOffset + 10);

  let pos = cdOffset;
  for (let entry = 0; entry < cdEntries; entry++) {
    if (buffer.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error('Invalid ZIP central directory header');
    }
    const compressionMethod = buffer.readUInt16LE(pos + 10);
    const compressedSize = buffer.readUInt32LE(pos + 20);
    const fileNameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localHeaderOffset = buffer.readUInt32LE(pos + 42);
    const fileName = buffer.toString('utf8', pos + 46, pos + 46 + fileNameLen);

    pos += 46 + fileNameLen + extraLen + commentLen;

    if (!fileName.toLowerCase().endsWith('.xml')) continue;

    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error('Invalid ZIP local file header');
    }
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compressedData = buffer.subarray(dataStart, dataStart + compressedSize);

    if (compressionMethod === 0) {
      return compressedData.toString('utf8');
    }
    if (compressionMethod === 8) {
      return zlib.inflateRawSync(compressedData).toString('utf8');
    }
    throw new Error(`Unsupported ZIP compression method: ${compressionMethod}`);
  }

  throw new Error('No XML entry found in OpenDART ZIP archive');
}

export function parseOpenDartCorpCodeXml(xmlString: string): MasterCompanySeed[] {
  const parser = new XMLParser({
    ignoreAttributes: true,
    parseTagValue: false, // Preserve leading zeros in 6-digit KRX stock codes like "005930"!
    trimValues: true,
  });
  const parsed = parser.parse(xmlString) as {
    result?: {
      list?: Array<{ corp_name?: string; corp_eng_name?: string; stock_code?: string }> | {
        corp_name?: string;
        corp_eng_name?: string;
        stock_code?: string;
      };
    };
  };

  const rawList = parsed.result?.list;
  if (!rawList) return [];
  const entries = Array.isArray(rawList) ? rawList : [rawList];

  const seen = new Set<string>();
  const out: MasterCompanySeed[] = [];

  for (const item of entries) {
    const code = (item.stock_code ?? '').trim();
    const nameKo = (item.corp_name ?? '').trim();
    const nameEn = (item.corp_eng_name ?? '').trim();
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

  for (const list of syncedLists) {
    for (const item of list) {
      merged.set(item.id, item);
    }
  }

  for (const curated of CURATED_LISTED_STOCK_SEEDS) {
    const existing = merged.get(curated.id);
    if (existing) {
      merged.set(curated.id, {
        ...existing,
        nameKo: curated.nameKo,
        nameEn: curated.nameEn || existing.nameEn,
        tvSymbol: curated.tvSymbol ?? existing.tvSymbol,
        sectorCode: curated.sectorCode,
        aliases: Array.from(new Set([...existing.aliases, ...curated.aliases])),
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
  const userAgent =
    options.secUserAgent || process.env.SEC_USER_AGENT || 'SecondOrderRadar/1.0 (contact@example.com)';
  const openDartKey = options.openDartApiKey ?? process.env.OPENDART_API_KEY ?? '';
  const warnings: string[] = [];

  let secCompanies: MasterCompanySeed[] = [];
  let krCompanies: MasterCompanySeed[] = [];

  try {
    const secRes = await fetchFn('https://www.sec.gov/files/company_tickers_exchange.json', {
      headers: { 'User-Agent': userAgent, Accept: 'application/json' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!secRes.ok) {
      warnings.push(`SEC fetch HTTP ${secRes.status}`);
    } else {
      const json = (await secRes.json()) as SecTickersExchangePayload;
      secCompanies = parseSecTickersExchangeJson(json);
    }
  } catch (err) {
    warnings.push(`SEC fetch failed: ${(err as Error).message}`);
  }

  if (openDartKey) {
    try {
      const dartUrl = `https://opendart.fss.or.kr/api/corpCode.xml?crtfc_key=${encodeURIComponent(openDartKey)}`;
      const dartRes = await fetchFn(dartUrl, {
        signal: AbortSignal.timeout(30_000),
      });
      if (!dartRes.ok) {
        warnings.push(`OpenDART fetch HTTP ${dartRes.status}`);
      } else {
        const arrayBuf = await dartRes.arrayBuffer();
        krCompanies = parseOpenDartCorpCodeZip(Buffer.from(arrayBuf));
      }
    } catch (err) {
      warnings.push(`OpenDART fetch failed: ${(err as Error).message}`);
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

export async function pushCompaniesToIngestApi(
  companies: readonly MasterCompanySeed[],
  siteUrl: string,
  ingestToken: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ upserted: number; batches: number }> {
  // Keep batches <= 100 rows so each Cloudflare D1 Free Tier Worker invocation stays well under 10ms CPU
  const BATCH_SIZE = 100;
  let upserted = 0;
  let batches = 0;
  const endpoint = `${siteUrl.replace(/\/$/, '')}/api/ingest/companies`;

  for (let i = 0; i < companies.length; i += BATCH_SIZE) {
    const slice = companies.slice(i, i + BATCH_SIZE).map((c) => ({
      ...c,
      isActive: true,
    }));
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ingestToken}`,
      },
      body: JSON.stringify({ companies: slice }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Ingest companies failed (HTTP ${res.status}): ${text}`);
    }
    const json = (await res.json()) as { upserted?: number };
    upserted += json.upserted ?? slice.length;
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

  const summaryPath = options.stepSummaryPath ?? env.GITHUB_STEP_SUMMARY ?? '';
  if (summaryPath) {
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
    console.error('[sync-companies] fatal:', err);
    process.exit(1);
  });
}
