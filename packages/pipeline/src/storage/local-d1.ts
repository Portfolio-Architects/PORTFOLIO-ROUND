import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { resolveWorkspaceRoot } from '../env.js';
import type { OperatorTasteFeedback } from '../ai/prompts.js';
import type { MasterCompanySeed } from '../master/contextual-seeds.js';

export const DEFAULT_LOCAL_D1_RELATIVE_DIR = path.join(
  'apps',
  'web',
  '.wrangler',
  'state',
  'v3',
  'd1',
  'miniflare-D1DatabaseObject',
);

const REQUIRED_D1_TABLES = [
  'sectors',
  'companies',
  'raw_items',
  'briefings',
  'issue_nodes',
  'issue_company_edges',
] as const;

export interface FindLocalD1Options {
  sqlitePath?: string;
  d1StateDir?: string;
  env?: NodeJS.ProcessEnv;
}

export interface ParsedPipelineCliFlags {
  mode: 'dry-run' | 'local' | 'remote';
  dryRun: boolean;
  local: boolean;
  dbPath?: string;
}

export function parseCliDbFlag(argv: readonly string[]): string | undefined {
  if (!Array.isArray(argv)) return undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (typeof arg !== 'string') continue;
    if (arg === '--db') {
      const next = argv[i + 1];
      const trimmed = typeof next === 'string' ? next.trim() : '';
      if (!trimmed || trimmed.startsWith('-')) {
        throw new Error('Missing file path after --db flag');
      }
      if (trimmed.includes('\0')) {
        throw new Error('Invalid NUL byte in --db file path');
      }
      return trimmed;
    }
    if (arg.startsWith('--db=')) {
      const value = arg.slice('--db='.length).trim();
      if (!value) {
        throw new Error('Empty file path in --db=<path>');
      }
      if (value.includes('\0')) {
        throw new Error('Invalid NUL byte in --db=<path>');
      }
      return value;
    }
  }
  return undefined;
}

/**
 * Strictly parses and validates pipeline CLI flags so typos (e.g. `--dryrun`, `--locla`)
 * or invalid flag combinations (`--db` without `--local`, `--dry-run` + `--local`)
 * fail immediately instead of accidentally running in remote production mode.
 */
export function parsePipelineCliFlags(argv: readonly string[]): ParsedPipelineCliFlags {
  let dryRun = false;
  let local = false;
  let dbPath: string | undefined;

  const safeArgv: readonly unknown[] = Array.isArray(argv) ? argv : [];
  for (let i = 0; i < safeArgv.length; i++) {
    const arg = safeArgv[i];
    if (typeof arg !== 'string' || !arg) continue;
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--local') {
      local = true;
    } else if (arg === '--db') {
      const next = safeArgv[i + 1];
      const trimmed = typeof next === 'string' ? next.trim() : '';
      if (!trimmed || trimmed.startsWith('-')) {
        throw new Error('Missing file path after --db flag');
      }
      if (trimmed.includes('\0')) {
        throw new Error('Invalid NUL byte in --db file path');
      }
      dbPath = trimmed;
      i += 1;
    } else if (arg.startsWith('--db=')) {
      const value = arg.slice('--db='.length).trim();
      if (!value) {
        throw new Error('Empty file path in --db=<path>');
      }
      if (value.includes('\0')) {
        throw new Error('Invalid NUL byte in --db=<path>');
      }
      dbPath = value;
    } else {
      throw new Error(
        `Unknown CLI argument "${arg}". Supported flags: --dry-run, --local, --db <path>`,
      );
    }
  }

  if (dryRun && local) {
    throw new Error('Cannot combine --dry-run and --local');
  }
  if (dbPath && !local) {
    throw new Error('--db requires --local');
  }

  const mode: ParsedPipelineCliFlags['mode'] = dryRun ? 'dry-run' : local ? 'local' : 'remote';
  return { mode, dryRun, local, dbPath };
}

function resolveExplicitSqlitePath(rawPath: string, env: NodeJS.ProcessEnv): string {
  if (path.isAbsolute(rawPath)) {
    return rawPath;
  }

  // When invoked from repo root via npm workspaces (`npm run pipeline:*`), process.cwd()
  // is `packages/pipeline` while npm preserves the caller directory in INIT_CWD.
  const searchBases: string[] = [];
  if (env.INIT_CWD?.trim()) searchBases.push(env.INIT_CWD.trim());
  searchBases.push(process.cwd());
  searchBases.push(resolveWorkspaceRoot());

  const uniqueBases = Array.from(new Set(searchBases.map((b) => path.resolve(b))));
  for (const base of uniqueBases) {
    const candidate = path.resolve(base, rawPath);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return path.resolve(uniqueBases[0]!, rawPath);
}

export function hasRequiredD1SchemaTables(sqlitePath: string): boolean {
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(sqlitePath, { readOnly: true });
    const rows = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as Array<{ name: string }>;
    const tableSet = new Set(rows.map((r) => r.name));
    return REQUIRED_D1_TABLES.every((t) => tableSet.has(t));
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

/**
 * Discovers the migrated local Wrangler D1 SQLite database under
 * `apps/web/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite`.
 * Excludes Miniflare's internal `metadata.sqlite` and verifies required schema tables exist.
 */
export function findLocalWranglerD1SqlitePath(options: FindLocalD1Options = {}): string {
  const env = options.env ?? process.env;
  const explicit = options.sqlitePath?.trim() || env.LOCAL_D1_SQLITE_PATH?.trim();

  if (explicit) {
    if (explicit.includes('\0')) {
      throw new Error('Invalid NUL byte in local D1 SQLite path');
    }
    const resolved = resolveExplicitSqlitePath(explicit, env);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      throw new Error(`Specified local D1 SQLite file does not exist: ${resolved}`);
    }
    if (!hasRequiredD1SchemaTables(resolved)) {
      throw new Error(
        `SQLite file "${resolved}" is missing required D1 tables (${REQUIRED_D1_TABLES.join(', ')}). Run "npm run db:migrate:local" first.`,
      );
    }
    return resolved;
  }

  const d1Dir =
    options.d1StateDir ?? path.join(resolveWorkspaceRoot(), DEFAULT_LOCAL_D1_RELATIVE_DIR);

  if (!fs.existsSync(d1Dir)) {
    throw new Error(
      `Local Wrangler D1 state directory not found: ${d1Dir}. Run "npm run db:migrate:local" first (or pass --db <path>).`,
    );
  }

  const candidates = fs
    .readdirSync(d1Dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith('.sqlite') &&
        entry.name.toLowerCase() !== 'metadata.sqlite',
    )
    .map((entry) => {
      const fullPath = path.join(d1Dir, entry.name);
      try {
        const stat = fs.statSync(fullPath);
        return { fullPath, mtimeMs: stat.mtimeMs };
      } catch {
        return null;
      }
    })
    .filter((c): c is { fullPath: string; mtimeMs: number } => c !== null && hasRequiredD1SchemaTables(c.fullPath))
    .sort((a, b) => b.mtimeMs - a.mtimeMs || a.fullPath.localeCompare(b.fullPath));

  const match = candidates[0];
  if (!match) {
    throw new Error(
      `No migrated local Wrangler D1 SQLite database found in ${d1Dir}. Run "npm run db:migrate:local" first (or pass --db <path>).`,
    );
  }

  return match.fullPath;
}

export function openLocalWranglerD1(sqlitePath: string): DatabaseSync {
  const db = new DatabaseSync(sqlitePath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  return db;
}

export function readExistingRawUrlHashesFromLocalSqlite(db: DatabaseSync): Set<string> {
  const rows = db
    .prepare(`
      SELECT url_hash
      FROM raw_items
      WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-14 days')
      ORDER BY created_at DESC, url_hash ASC
      LIMIT 5000
    `)
    .all() as Array<{ url_hash: string }>;
  return new Set(rows.map((r) => r.url_hash));
}

export interface BriefingEditLogRow {
  id: string;
  briefingId: string;
  slug: string;
  title: string;
  editReason?: string;
  learnStyle: boolean;
  createdAt: string;
  diffs: Array<{ field: string; label: string; before: string; after: string }>;
}

export function readBriefingEditLogsFromLocalSqlite(
  db: DatabaseSync,
  options: { limit?: number; onlyLearnStyle?: boolean } = {},
): BriefingEditLogRow[] {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const rawLimit =
    typeof safeOptions.limit === 'number' && Number.isFinite(safeOptions.limit)
      ? Math.floor(safeOptions.limit)
      : 50;
  const limit = Math.max(1, Math.min(500, rawLimit));
  const onlyLearnStyle = safeOptions.onlyLearnStyle ?? true;
  try {
    const whereClause = onlyLearnStyle ? 'WHERE l.learn_style = 1' : '';
    const rows = db
      .prepare(`
        SELECT l.id, l.briefing_id, l.slug, b.title, l.diffs_json, l.edit_reason, l.learn_style, l.created_at
        FROM briefing_edit_logs l
        LEFT JOIN briefings b ON b.id = l.briefing_id
        ${whereClause}
        ORDER BY l.created_at DESC, l.id DESC
        LIMIT ?
      `)
      .all(limit) as Array<{
      id: string;
      briefing_id: string;
      slug: string;
      title: string | null;
      diffs_json: string;
      edit_reason: string;
      learn_style: number;
      created_at: string;
    }>;

    return rows
      .map((r) => {
        let diffs: Array<{ field: string; label: string; before: string; after: string }> = [];
        try {
          const parsed = JSON.parse(r.diffs_json);
          if (Array.isArray(parsed)) {
            diffs = parsed.filter(
              (d): d is { field: string; label: string; before: string; after: string } =>
                Boolean(d) &&
                typeof d === 'object' &&
                !Array.isArray(d) &&
                typeof (d as { field?: unknown }).field === 'string' &&
                typeof (d as { label?: unknown }).label === 'string' &&
                typeof (d as { before?: unknown }).before === 'string' &&
                typeof (d as { after?: unknown }).after === 'string',
            );
          }
        } catch {
          diffs = [];
        }
        return {
          id: r.id,
          briefingId: r.briefing_id,
          slug: r.slug,
          title: r.title || r.slug,
          editReason: r.edit_reason || undefined,
          learnStyle: r.learn_style === 1,
          createdAt: r.created_at,
          diffs,
        };
      })
      .filter((entry) => entry.diffs.length > 0);
  } catch {
    return [];
  }
}

export function readOperatorTasteFeedbackFromLocalSqlite(db: DatabaseSync): OperatorTasteFeedback {
  try {
    const pubRows = db
      .prepare(`
        SELECT title, sector_code
        FROM briefings
        WHERE status = 'published'
          AND editorial_track IN ('industry', 'perspective')
        ORDER BY COALESCE(published_at, updated_at) DESC
        LIMIT 8
      `)
      .all() as Array<{ title: string; sector_code: string }>;
    const archRows = db
      .prepare(`
        SELECT title, editor_note
        FROM briefings
        WHERE status = 'archived'
          AND editorial_track IN ('industry', 'perspective')
        ORDER BY updated_at DESC
        LIMIT 5
      `)
      .all() as Array<{ title: string; editor_note: string }>;

    const recentEditDiffs = readBriefingEditLogsFromLocalSqlite(db, {
      limit: 6,
      onlyLearnStyle: true,
    }).map((entry) => ({
      id: entry.id,
      slug: entry.slug,
      title: entry.title,
      editReason: entry.editReason,
      createdAt: entry.createdAt,
      diffs: entry.diffs,
    }));

    return {
      recentPublished: pubRows.map((r) => ({ title: r.title, sectorCode: r.sector_code })),
      recentArchived: archRows.map((r) => ({ title: r.title, editorNote: r.editor_note })),
      recentEditDiffs,
    };
  } catch {
    return { recentPublished: [], recentArchived: [], recentEditDiffs: [] };
  }
}

export function saveCompaniesToLocalSqlite(
  db: DatabaseSync,
  companies: readonly MasterCompanySeed[],
): { upserted: number } {
  if (!Array.isArray(companies) || companies.length === 0) return { upserted: 0 };

  // Deduplicate by id and (market, ticker) to satisfy both PRIMARY KEY and idx_companies_market_ticker
  const dedupedById = new Map<string, MasterCompanySeed>();
  const seenMarketTicker = new Map<string, string>();
  for (const company of companies) {
    if (!company || typeof company !== 'object' || typeof company.id !== 'string' || !company.id) {
      continue;
    }
    if (company.entityType === 'listed_stock' && company.ticker) {
      const mtKey = `${company.market}:${company.ticker}`;
      const prevId = seenMarketTicker.get(mtKey);
      if (prevId && prevId !== company.id) {
        dedupedById.delete(prevId);
      }
      seenMarketTicker.set(mtKey, company.id);
    }
    dedupedById.set(company.id, company);
  }

  const nowIso = new Date().toISOString();
  const rows = Array.from(dedupedById.values());

  db.exec('BEGIN');
  try {
    const upsertStmt = db.prepare(`
      INSERT INTO companies (
        id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code, is_active, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET
        entity_type = excluded.entity_type,
        market = excluded.market,
        ticker = excluded.ticker,
        name_ko = excluded.name_ko,
        name_en = excluded.name_en,
        tv_symbol = excluded.tv_symbol,
        aliases_json = excluded.aliases_json,
        sector_code = excluded.sector_code,
        is_active = excluded.is_active,
        updated_at = excluded.updated_at
      ON CONFLICT(market, ticker) WHERE ticker IS NOT NULL DO UPDATE SET
        name_ko = excluded.name_ko,
        name_en = excluded.name_en,
        tv_symbol = excluded.tv_symbol,
        aliases_json = excluded.aliases_json,
        sector_code = excluded.sector_code,
        is_active = excluded.is_active,
        updated_at = excluded.updated_at
    `);

    for (const c of rows) {
      const isCtx = c.entityType === 'contextual_entity';
      upsertStmt.run(
        c.id,
        c.entityType,
        isCtx ? 'GLOBAL' : c.market,
        isCtx ? null : c.ticker,
        isCtx ? null : c.tvSymbol,
        c.nameKo,
        c.nameEn,
        JSON.stringify(c.aliases),
        c.sectorCode,
        nowIso,
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Preserve original transaction error
    }
    throw err;
  }

  return { upserted: rows.length };
}
