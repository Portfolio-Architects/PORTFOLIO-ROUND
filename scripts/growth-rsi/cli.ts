import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { IngestEditorialDraftRequestSchema } from '@second-order/shared';
import { ingestEditorialDraftIntoD1 } from '../../apps/web/src/lib/editorial-draft-ingest.js';
import { LocalSqliteD1 } from '../../apps/web/src/lib/local-sqlite-d1.js';
import { loadDotEnvIfPresent, resolveRepoRoot } from '../analytics/cli.js';
import { validateEditorialDraft } from './draft-validator.js';
import { evaluateGrowthRsi } from './evaluator.js';
import { recordMaturationUpdate } from './maturation.js';
import { writeWeeklyOutreachPack } from './outreach-pack.js';
import { normalizeProdBaseUrl } from './prod-growth-probe.js';
import {
  formatGrowthConsoleSummary,
  loadGrowthHistory,
  writeGrowthReports,
} from './reporter.js';
import type { AdsenseMaturationState, DraftValidationResult } from './types.js';

export interface GrowthCliOptions {
  days: number;
  prodUrl?: string;
  offline: boolean;
  json: boolean;
  noWrite: boolean;
  validateDraftPath?: string;
  pushDraftPath?: string;
  target: 'local' | 'remote';
  overwriteDraft: boolean;
  sqlitePath?: string;
  recordMaturation: boolean;
  indexedUrls?: number;
  gscBatch?: string;
  naverSubmitted: boolean;
  shareNote?: string;
  outreachLog?: string;
  aboutUpdated: boolean;
  sourcesFilled: boolean;
  outreachPack: boolean;
  week: number;
  date?: string;
  outPath?: string;
}

export function parseGrowthCliArgs(argv: readonly string[]): GrowthCliOptions {
  let days = 28;
  let prodUrl: string | undefined;
  let offline = false;
  let json = false;
  let noWrite = false;
  let validateDraftPath: string | undefined;
  let pushDraftPath: string | undefined;
  let target: 'local' | 'remote' = 'local';
  let overwriteDraft = false;
  let sqlitePath: string | undefined;
  let recordMaturation = false;
  let indexedUrls: number | undefined;
  let gscBatch: string | undefined;
  let naverSubmitted = false;
  let shareNote: string | undefined;
  let outreachLog: string | undefined;
  let aboutUpdated = false;
  let sourcesFilled = false;
  let outreachPack = false;
  let week = 1;
  let date: string | undefined;
  let outPath: string | undefined;

  const parseDays = (raw: string) => {
    const n = Number(raw.trim());
    if (!Number.isFinite(n) || n < 1 || n > 365) {
      throw new Error(`Invalid --days value "${raw}" (expected integer 1..365).`);
    }
    days = Math.round(n);
  };
  const parseWeek = (raw: string) => {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new Error(`Invalid --week value "${raw}" (expected integer 1..52).`);
    }
    const n = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(n) || n < 1 || n > 52) {
      throw new Error(`Invalid --week value "${raw}" (expected integer 1..52).`);
    }
    week = n;
  };
  const parseIsoDate = (raw: string) => {
    const trimmed = raw.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed) || !Number.isFinite(Date.parse(`${trimmed}T00:00:00Z`))) {
      throw new Error(`Invalid --date value "${raw}" (expected YYYY-MM-DD).`);
    }
    date = trimmed;
  };
  const parseIndexedUrls = (raw: string) => {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new Error(`Invalid --indexed-urls value "${raw}" (expected non-negative integer 0..10000).`);
    }
    const n = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(n) || n < 0 || n > 10_000) {
      throw new Error(`Invalid --indexed-urls value "${raw}" (expected non-negative integer 0..10000).`);
    }
    indexedUrls = n;
  };
  const parseTarget = (raw: string) => {
    const val = raw.trim().toLowerCase();
    if (val !== 'local' && val !== 'remote') {
      throw new Error(`Invalid --target value "${raw}" (expected "local" or "remote").`);
    }
    target = val;
  };
  const requireNextValue = (flag: string, nextVal: string | undefined): string => {
    if (typeof nextVal !== 'string' || !nextVal.trim() || nextVal.startsWith('--')) {
      throw new Error(`Missing required value for ${flag}.`);
    }
    return nextVal.trim();
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    const next = argv[i + 1];

    if (arg === '--offline') {
      offline = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--no-write') {
      noWrite = true;
    } else if (arg === '--overwrite-draft') {
      overwriteDraft = true;
    } else if (arg === '--record-maturation') {
      recordMaturation = true;
    } else if (arg === '--outreach-pack') {
      outreachPack = true;
    } else if (arg === '--naver-submitted') {
      naverSubmitted = true;
    } else if (arg === '--about-updated') {
      aboutUpdated = true;
    } else if (arg === '--sources-filled') {
      sourcesFilled = true;
    } else if (arg.startsWith('--week=')) {
      parseWeek(arg.slice('--week='.length));
    } else if (arg === '--week') {
      parseWeek(requireNextValue('--week', next));
      i += 1;
    } else if (arg.startsWith('--date=')) {
      parseIsoDate(arg.slice('--date='.length));
    } else if (arg === '--date') {
      parseIsoDate(requireNextValue('--date', next));
      i += 1;
    } else if (arg.startsWith('--out=')) {
      outPath = requireNextValue('--out', arg.slice('--out='.length));
    } else if (arg === '--out') {
      outPath = requireNextValue('--out', next);
      i += 1;
    } else if (arg.startsWith('--indexed-urls=')) {
      parseIndexedUrls(arg.slice('--indexed-urls='.length));
    } else if (arg === '--indexed-urls') {
      parseIndexedUrls(requireNextValue('--indexed-urls', next));
      i += 1;
    } else if (arg.startsWith('--gsc-batch=')) {
      gscBatch = requireNextValue('--gsc-batch', arg.slice('--gsc-batch='.length));
    } else if (arg === '--gsc-batch') {
      gscBatch = requireNextValue('--gsc-batch', next);
      i += 1;
    } else if (arg.startsWith('--share-note=')) {
      shareNote = requireNextValue('--share-note', arg.slice('--share-note='.length));
    } else if (arg === '--share-note') {
      shareNote = requireNextValue('--share-note', next);
      i += 1;
    } else if (arg.startsWith('--outreach-log=')) {
      outreachLog = requireNextValue('--outreach-log', arg.slice('--outreach-log='.length));
    } else if (arg === '--outreach-log') {
      outreachLog = requireNextValue('--outreach-log', next);
      i += 1;
    } else if (arg.startsWith('--days=')) {
      parseDays(arg.slice('--days='.length));
    } else if (arg === '--days') {
      parseDays(requireNextValue('--days', next));
      i += 1;
    } else if (arg.startsWith('--prod-url=')) {
      prodUrl = arg.slice('--prod-url='.length).trim() || undefined;
    } else if (arg === '--prod-url') {
      prodUrl = requireNextValue('--prod-url', next);
      i += 1;
    } else if (arg.startsWith('--validate-draft=')) {
      validateDraftPath = requireNextValue('--validate-draft', arg.slice('--validate-draft='.length));
    } else if (arg === '--validate-draft') {
      validateDraftPath = requireNextValue('--validate-draft', next);
      i += 1;
    } else if (arg.startsWith('--push-draft=')) {
      pushDraftPath = requireNextValue('--push-draft', arg.slice('--push-draft='.length));
    } else if (arg === '--push-draft') {
      pushDraftPath = requireNextValue('--push-draft', next);
      i += 1;
    } else if (arg.startsWith('--target=')) {
      parseTarget(arg.slice('--target='.length));
    } else if (arg === '--target') {
      parseTarget(requireNextValue('--target', next));
      i += 1;
    } else if (arg.startsWith('--sqlite-path=')) {
      sqlitePath = requireNextValue('--sqlite-path', arg.slice('--sqlite-path='.length));
    } else if (arg === '--sqlite-path') {
      sqlitePath = requireNextValue('--sqlite-path', next);
      i += 1;
    }
  }

  return {
    days,
    prodUrl,
    offline,
    json,
    noWrite,
    validateDraftPath,
    pushDraftPath,
    target,
    overwriteDraft,
    sqlitePath,
    recordMaturation,
    indexedUrls,
    gscBatch,
    naverSubmitted,
    shareNote,
    outreachLog,
    aboutUpdated,
    sourcesFilled,
    outreachPack,
    week,
    date,
    outPath,
  };
}

export function formatMaturationUpdateSummary(
  statePath: string,
  state: AdsenseMaturationState,
): string {
  return [
    `Maturation State Updated: ${statePath}`,
    `  Review Window:      ${state.targetReviewWindow}`,
    `  site: Indexed URLs: ${state.siteQueryIndexedUrls} (checked ${state.siteQueryCheckedAt ?? 'N/A'})`,
    `  GSC Batches:        ${state.gscSubmittedBatches.length} (${state.gscSubmittedBatches.slice(-2).join(' | ') || 'none'})`,
    `  Naver Submitted:    ${state.naverSubmittedAt ?? 'none'}`,
    `  Natural Shares:     ${state.naturalShareLogs.length}`,
    `  Outreach Logs:      ${state.outreachPackLogs?.length ?? 0}`,
    `  Trust Audit:        aboutUpdated=${state.trustAudit.aboutUpdated}, missingSourceUrlsFilled=${state.trustAudit.missingSourceUrlsFilled}`,
  ].join('\n');
}

function readDraftJsonFile(repoRoot: string, filePath: string): unknown {
  const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(repoRoot, filePath);
  const rawText = fs.readFileSync(resolved, 'utf-8').replace(/^\uFEFF/, '');
  return JSON.parse(rawText) as unknown;
}

function formatValidationSummary(res: DraftValidationResult): string {
  const lines = [
    `Draft Validation: ${res.ok ? 'PASS' : 'FAIL'} (${res.slug || 'unknown'})`,
    `  Title:          ${res.title}`,
    `  Readable Chars: ${res.readableCharCount}자 (min 1,500)`,
    `  Tables/Charts:  tables=${res.tableCount}, charts=${res.chartCount}`,
    `  Matched Hubs:   ${res.matchedHubs.join(', ') || 'none'}${res.expectedHub ? ` (expected ${res.expectedHub})` : ''}`,
    `  Style Audit:    high=${res.highSeverityStyleCount}, penalty=${res.stylePenalty}`,
  ];
  if (res.issues.length > 0) {
    lines.push('  Issues:');
    for (const issue of res.issues) {
      lines.push(
        `    - [${issue.severity.toUpperCase()}][${issue.gate}] ${issue.message}${issue.detail ? ` :: ${issue.detail}` : ''}`,
      );
    }
  }
  return lines.join('\n');
}

function sqliteHasBriefingsTable(sqlitePath: string): boolean {
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(sqlitePath, { readOnly: true });
    const row = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'briefings' LIMIT 1")
      .get() as { name?: string } | undefined;
    return row?.name === 'briefings';
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

export function findLocalWranglerSqliteFile(repoRoot: string): string | null {
  const d1Dir = path.join(
    repoRoot,
    'apps',
    'web',
    '.wrangler',
    'state',
    'v3',
    'd1',
    'miniflare-D1DatabaseObject',
  );
  if (!fs.existsSync(d1Dir)) return null;
  const files = fs
    .readdirSync(d1Dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith('.sqlite') &&
        entry.name.toLowerCase() !== 'metadata.sqlite',
    )
    .map((entry) => {
      const full = path.join(d1Dir, entry.name);
      try {
        return { full, mtimeMs: fs.statSync(full).mtimeMs };
      } catch {
        return null;
      }
    })
    .filter((item): item is { full: string; mtimeMs: number } => item !== null && sqliteHasBriefingsTable(item.full))
    .sort((a, b) => b.mtimeMs - a.mtimeMs || a.full.localeCompare(b.full));
  return files[0]?.full ?? null;
}

export async function pushValidatedDraft(options: {
  repoRoot: string;
  draftPath: string;
  target: 'local' | 'remote';
  overwriteDraft: boolean;
  prodUrl?: string;
  sqlitePath?: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: boolean; statusCode: number; summary: string; payload?: Record<string, unknown> }> {
  const raw = readDraftJsonFile(options.repoRoot, options.draftPath);
  const validation = validateEditorialDraft(raw);
  if (!validation.ok) {
    return {
      ok: false,
      statusCode: 400,
      summary: `Push blocked by draft-validator:\n${formatValidationSummary(validation)}`,
    };
  }

  // Strip any non-schema fields (and force overwriteDraft from CLI flag) before persistence
  const parsed = IngestEditorialDraftRequestSchema.parse({
    ...(raw as Record<string, unknown>),
    overwriteDraft: options.overwriteDraft,
  });

  if (options.target === 'local') {
    const dbFile = options.sqlitePath
      ? path.resolve(options.repoRoot, options.sqlitePath)
      : findLocalWranglerSqliteFile(options.repoRoot);
    if (!dbFile || !fs.existsSync(dbFile)) {
      return {
        ok: false,
        statusCode: 500,
        summary:
          '로컬 D1 SQLite 파일을 찾을 수 없습니다. 먼저 `npm run db:migrate:local` 및 `npm run db:seed:local`을 실행하거나 `--sqlite-path`를 지정해 주세요.',
      };
    }
    const db = new LocalSqliteD1(dbFile);
    try {
      const result = await ingestEditorialDraftIntoD1(db, parsed);
      if (result.action === 'skipped_published') {
        return {
          ok: false,
          statusCode: 409,
          summary: `Local push blocked (409): slug "${result.slug}" is already ${result.status}.`,
          payload: { ...result },
        };
      }
      return {
        ok: true,
        statusCode: 200,
        summary: `Local D1 draft push OK: action=${result.action}, id=${result.id}, status=${result.status}, preview=${result.previewPath}`,
        payload: { ...result },
      };
    } finally {
      db.close();
    }
  }

  const env = options.env ?? process.env;
  const token = (env.INGEST_API_TOKEN ?? '').trim();
  if (!token) {
    return {
      ok: false,
      statusCode: 401,
      summary: 'INGEST_API_TOKEN 환경 변수가 설정되어 있지 않아 원격 프로덕션에 적재할 수 없습니다.',
    };
  }
  const prodUrl = normalizeProdBaseUrl(options.prodUrl ?? env.PROD_SITE_URL);
  const fetchImpl = options.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await fetchImpl(`${prodUrl}/api/ingest/editorial-draft`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(parsed),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    return {
      ok: false,
      statusCode: 503,
      summary: `Remote draft push network error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    return {
      ok: false,
      statusCode: res.status,
      summary: `Remote draft push failed (HTTP ${res.status}): ${String(body.error ?? res.statusText)}`,
      payload: body,
    };
  }
  const previewPath = String(body.previewPath ?? `/briefings/${encodeURIComponent(parsed.slug)}`);
  return {
    ok: true,
    statusCode: res.status,
    summary: `Remote D1 draft push OK: action=${String(body.action)}, id=${String(body.id)}, status=${String(body.status)}, preview=${prodUrl}${previewPath}`,
    payload: body,
  };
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
  const cli = parseGrowthCliArgs(process.argv.slice(2));

  (async () => {
    if (cli.outreachPack) {
      const generated = writeWeeklyOutreachPack({
        repoRoot,
        weekNumber: cli.week,
        generatedDate: cli.date,
        prodUrl: cli.prodUrl ?? process.env.PROD_SITE_URL,
        outPath: cli.outPath,
      });
      if (cli.json) {
        console.log(
          JSON.stringify(
            {
              ok: generated.validation.ok,
              weekCode: generated.pack.weekCode,
              mdPath: generated.mdPath,
              jsonPath: generated.jsonPath,
              pack: generated.pack,
            },
            null,
            2,
          ),
        );
      } else {
        console.log(
          [
            `Weekly Outreach Execution Pack Generated (${generated.pack.weekCode.toUpperCase()})`,
            `  Markdown: ${generated.mdPath}`,
            `  JSON:     ${generated.jsonPath}`,
            `  Drafts:   Bridge Blog ${generated.pack.bridgeBlogDrafts.length} | Stock Cafe ${generated.pack.stockCafePacks.length} topics (Track A + Track B)`,
            `  Checks:   ${generated.pack.complianceChecklist.length} compliance gates | Validation PASS`,
          ].join('\n'),
        );
      }
      return;
    }

    if (cli.recordMaturation) {
      const hasMutation =
        cli.indexedUrls !== undefined ||
        cli.gscBatch !== undefined ||
        cli.naverSubmitted ||
        cli.shareNote !== undefined ||
        cli.outreachLog !== undefined ||
        cli.aboutUpdated ||
        cli.sourcesFilled;
      if (!hasMutation) {
        throw new Error(
          '--record-maturation requires at least one flag: --indexed-urls, --gsc-batch, --naver-submitted, --share-note, --outreach-log, --about-updated, or --sources-filled.',
        );
      }
      const updated = recordMaturationUpdate(repoRoot, {
        indexedUrls: cli.indexedUrls,
        gscBatch: cli.gscBatch,
        naverSubmitted: cli.naverSubmitted,
        shareNote: cli.shareNote,
        outreachPackLog: cli.outreachLog,
        aboutUpdated: cli.aboutUpdated,
        sourcesFilled: cli.sourcesFilled,
        nowDate: cli.date,
      });
      console.log(
        cli.json
          ? JSON.stringify(updated, null, 2)
          : formatMaturationUpdateSummary(updated.statePath, updated.state),
      );
      return;
    }

    if (cli.validateDraftPath) {
      const raw = readDraftJsonFile(repoRoot, cli.validateDraftPath);
      const res = validateEditorialDraft(raw);
      console.log(cli.json ? JSON.stringify(res, null, 2) : formatValidationSummary(res));
      if (!res.ok) process.exitCode = 1;
      return;
    }

    if (cli.pushDraftPath) {
      const pushed = await pushValidatedDraft({
        repoRoot,
        draftPath: cli.pushDraftPath,
        target: cli.target,
        overwriteDraft: cli.overwriteDraft,
        prodUrl: cli.prodUrl,
        sqlitePath: cli.sqlitePath,
        env: process.env,
      });
      console.log(cli.json ? JSON.stringify(pushed, null, 2) : pushed.summary);
      if (!pushed.ok) process.exitCode = 1;
      return;
    }

    const history = loadGrowthHistory(repoRoot);
    const report = await evaluateGrowthRsi({
      repoRoot,
      prodUrl: cli.prodUrl,
      days: cli.days,
      offline: cli.offline,
      env: process.env,
      history,
    });

    if (!cli.noWrite) {
      writeGrowthReports(repoRoot, report);
    }

    console.log(cli.json ? JSON.stringify(report, null, 2) : formatGrowthConsoleSummary(report));
  })().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
