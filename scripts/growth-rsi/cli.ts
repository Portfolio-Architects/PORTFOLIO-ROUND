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
import { normalizeProdBaseUrl } from './prod-growth-probe.js';
import {
  formatGrowthConsoleSummary,
  loadGrowthHistory,
  writeGrowthReports,
} from './reporter.js';
import type { DraftValidationResult } from './types.js';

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

  const parseDays = (raw: string) => {
    const n = Number(raw.trim());
    if (!Number.isFinite(n) || n < 1 || n > 365) {
      throw new Error(`Invalid --days value "${raw}" (expected integer 1..365).`);
    }
    days = Math.round(n);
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
  };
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
