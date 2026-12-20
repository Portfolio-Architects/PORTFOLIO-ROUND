import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Lightweight Cloudflare D1-compatible adapter backed by Node 24's built-in node:sqlite.
 * Used for Vitest tests and standalone local script verification without native C++ addons.
 */
export interface D1Meta {
  duration: number;
  changes: number;
  last_row_id: number;
  changed_db: boolean;
  size_after: number;
  rows_read: number;
  rows_written: number;
}

export interface D1QueryResult<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: D1Meta;
}

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run(): Promise<D1QueryResult>;
  all<T = Record<string, unknown>>(): Promise<D1QueryResult<T>>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<D1QueryResult<T>[]>;
  exec(query: string): Promise<{ count: number; duration: number }>;
}

function toSqlValue(value: unknown): SQLInputValue {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' || value instanceof Uint8Array) {
    return value;
  }
  return String(value);
}

class LocalD1PreparedStatement implements D1PreparedStatementLike {
  private readonly db: DatabaseSync;
  private readonly query: string;
  private params: SQLInputValue[] = [];

  constructor(db: DatabaseSync, query: string) {
    this.db = db;
    this.query = query;
  }

  bind(...values: unknown[]): D1PreparedStatementLike {
    const next = new LocalD1PreparedStatement(this.db, this.query);
    next.params = values.map(toSqlValue);
    return next;
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.query);
    const row = stmt.get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) {
      return Object.prototype.hasOwnProperty.call(row, colName) ? ((row[colName] as T) ?? null) : null;
    }
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<D1QueryResult<T>> {
    const start = performance.now();
    const stmt = this.db.prepare(this.query);
    const rows = stmt.all(...this.params) as T[];
    return {
      results: rows,
      success: true,
      meta: {
        duration: performance.now() - start,
        changes: 0,
        last_row_id: 0,
        changed_db: false,
        size_after: 0,
        rows_read: rows.length,
        rows_written: 0,
      },
    };
  }

  async run(): Promise<D1QueryResult> {
    const start = performance.now();
    const stmt = this.db.prepare(this.query);
    const info = stmt.run(...this.params);
    const changes = Number(info.changes ?? 0);
    return {
      results: [],
      success: true,
      meta: {
        duration: performance.now() - start,
        changes,
        last_row_id: Number(info.lastInsertRowid ?? 0),
        changed_db: changes > 0,
        size_after: 0,
        rows_read: 0,
        rows_written: changes,
      },
    };
  }
}

export class LocalSqliteD1 implements D1DatabaseLike {
  public readonly raw: DatabaseSync;

  constructor(filename = ':memory:') {
    this.raw = new DatabaseSync(filename);
    this.raw.exec('PRAGMA foreign_keys = ON;');
  }

  prepare(query: string): D1PreparedStatementLike {
    return new LocalD1PreparedStatement(this.raw, query);
  }

  async batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<D1QueryResult<T>[]> {
    this.raw.exec('BEGIN');
    try {
      const results: D1QueryResult<T>[] = [];
      for (const stmt of statements) {
        results.push((await stmt.all<T>()) as D1QueryResult<T>);
      }
      this.raw.exec('COMMIT');
      return results;
    } catch (error) {
      try {
        this.raw.exec('ROLLBACK');
      } catch {
        // Ignore rollback error if SQLite already aborted the transaction
      }
      throw error;
    }
  }

  async exec(query: string): Promise<{ count: number; duration: number }> {
    const start = performance.now();
    this.raw.exec(query);
    return { count: 1, duration: performance.now() - start };
  }

  close(): void {
    this.raw.close();
  }
}

export function createSeededTestD1(baseDir?: string): LocalSqliteD1 {
  const webRoot =
    baseDir ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const db = new LocalSqliteD1(':memory:');
  const migrationsDir = path.join(webRoot, 'migrations');
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of migrationFiles) {
    db.raw.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf-8'));
  }
  const seedSql = fs.readFileSync(path.join(webRoot, 'seeds', 'seed-local.sql'), 'utf-8');
  db.raw.exec(seedSql);
  return db;
}
