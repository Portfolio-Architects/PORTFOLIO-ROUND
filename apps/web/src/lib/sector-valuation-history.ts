import { runDbBatch, type DbClient, type DbPreparedStatement } from './db.js';
import { formatUsTradingDate, SECTOR_FLOW_SPECS } from './sector-flow-shared.js';
import {
  SECTOR_PER_HISTORY_MIN_DAYS,
  type SectorPerHistorySeries,
} from './sector-trend-shared.js';
import type { SectorValuationSnapshot } from './sector-valuation.js';

export { SECTOR_PER_HISTORY_MIN_DAYS };

const VALID_SECTOR_TICKERS = new Set(SECTOR_FLOW_SPECS.map((s) => s.ticker));
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !ISO_DATE_RE.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  if (!y || !m || !d || y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function sanitizeStoredPe(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0 || raw >= 500) return null;
  return Math.round(raw * 100) / 100;
}

const CREATE_HISTORY_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS sector_valuation_history (
  as_of_date TEXT NOT NULL,
  ticker TEXT NOT NULL,
  trailing_pe REAL,
  forward_pe REAL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (as_of_date, ticker)
);
CREATE INDEX IF NOT EXISTS idx_sector_val_history_date
  ON sector_valuation_history(as_of_date DESC);
`;

const UPSERT_HISTORY_SQL = `
INSERT INTO sector_valuation_history (as_of_date, ticker, trailing_pe, forward_pe, updated_at)
VALUES (?, ?, ?, ?, ?)
ON CONFLICT(as_of_date, ticker) DO UPDATE SET
  trailing_pe = COALESCE(excluded.trailing_pe, sector_valuation_history.trailing_pe),
  forward_pe = COALESCE(excluded.forward_pe, sector_valuation_history.forward_pe),
  updated_at = excluded.updated_at
`;

export function createEmptyPerHistory(): SectorPerHistorySeries {
  return {
    dates: [],
    minDatesForTab: SECTOR_PER_HISTORY_MIN_DAYS,
    ready: false,
    byTicker: {},
  };
}

function formatLastUsWeekdayDate(nowMs: number): string {
  const iso = formatUsTradingDate(Math.floor(nowMs / 1000));
  if (!isValidIsoDate(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  const dow = dt.getUTCDay();
  if (dow === 6) dt.setUTCDate(dt.getUTCDate() - 1);
  else if (dow === 0) dt.setUTCDate(dt.getUTCDate() - 2);
  return dt.toISOString().slice(0, 10);
}

interface PendingHistoryRow {
  asOfDate: string;
  ticker: string;
  trailingPe: number | null;
  forwardPe: number | null;
}

async function upsertValuationHistoryRows(
  db: DbClient,
  rows: readonly PendingHistoryRow[],
  updatedAt: string,
): Promise<number> {
  if (rows.length === 0) return 0;

  const buildStatements = (): DbPreparedStatement[] =>
    rows.map((r) =>
      db
        .prepare(UPSERT_HISTORY_SQL)
        .bind(r.asOfDate, r.ticker, r.trailingPe, r.forwardPe, updatedAt),
    );

  try {
    await runDbBatch(db, buildStatements());
    return rows.length;
  } catch {
    try {
      await db.exec(CREATE_HISTORY_TABLE_SQL);
      await runDbBatch(db, buildStatements());
      return rows.length;
    } catch {
      return 0;
    }
  }
}

/**
 * Idempotently records daily sector ETF TTM/Forward P/E snapshots into D1.
 * Uses COALESCE on conflict so a partial upstream outage never overwrites valid
 * values already captured for the same trading date.
 */
export async function recordSectorValuationHistory(
  db: DbClient | null,
  snapshot: SectorValuationSnapshot | null,
  nowMs = Date.now(),
): Promise<number> {
  if (!db || !snapshot?.byTicker || typeof snapshot.byTicker !== 'object') return 0;

  const safeNowMs =
    Number.isFinite(nowMs) && Math.abs(nowMs) <= 8.64e15 ? nowMs : Date.now();
  const updatedAt = new Date(safeNowMs).toISOString();
  const fallbackDate = formatLastUsWeekdayDate(safeNowMs);
  const summaryDate = isValidIsoDate(snapshot.summary?.asOfDate)
    ? snapshot.summary.asOfDate
    : undefined;

  const rows: PendingHistoryRow[] = [];

  for (const spec of SECTOR_FLOW_SPECS) {
    if (!Object.prototype.hasOwnProperty.call(snapshot.byTicker, spec.ticker)) continue;
    const item = snapshot.byTicker[spec.ticker];
    if (!item) continue;

    const trailingPe = sanitizeStoredPe(item.trailingPe);
    const forwardPe = sanitizeStoredPe(item.forwardPe);
    if (trailingPe === null && forwardPe === null) continue;

    const asOfDate = isValidIsoDate(item.asOfDate)
      ? item.asOfDate
      : summaryDate ?? fallbackDate;
    if (!isValidIsoDate(asOfDate)) continue;

    rows.push({
      asOfDate,
      ticker: spec.ticker,
      trailingPe,
      forwardPe,
    });
  }

  return upsertValuationHistoryRows(db, rows, updatedAt);
}

/**
 * Records strictly freshly-fetched upstream valuation values so stale cached
 * asOfDate values never overwrite earlier trading days or stall daily accrual.
 */
export async function recordFreshSectorValuationHistory(
  db: DbClient | null,
  fresh: {
    liveForward: Readonly<Record<string, { forwardPe: number | null; asOfDate?: string }>>;
    liveTrailing: Readonly<Record<string, number>>;
  },
  nowMs = Date.now(),
): Promise<number> {
  if (!db) return 0;
  const safeNowMs =
    Number.isFinite(nowMs) && Math.abs(nowMs) <= 8.64e15 ? nowMs : Date.now();
  const updatedAt = new Date(safeNowMs).toISOString();
  const todayTradingDate = formatLastUsWeekdayDate(safeNowMs);
  if (!isValidIsoDate(todayTradingDate)) return 0;

  const rows: PendingHistoryRow[] = [];
  for (const spec of SECTOR_FLOW_SPECS) {
    const ssga = Object.prototype.hasOwnProperty.call(fresh.liveForward, spec.ticker)
      ? fresh.liveForward[spec.ticker]
      : undefined;
    const rawTrl = Object.prototype.hasOwnProperty.call(fresh.liveTrailing, spec.ticker)
      ? fresh.liveTrailing[spec.ticker]
      : undefined;

    const forwardPe = sanitizeStoredPe(ssga?.forwardPe ?? null);
    const trailingPe = sanitizeStoredPe(rawTrl ?? null);
    if (forwardPe === null && trailingPe === null) continue;

    const fwdDate = isValidIsoDate(ssga?.asOfDate) ? ssga.asOfDate : todayTradingDate;
    if (forwardPe !== null && trailingPe !== null && fwdDate === todayTradingDate) {
      rows.push({
        asOfDate: fwdDate,
        ticker: spec.ticker,
        trailingPe,
        forwardPe,
      });
    } else {
      if (forwardPe !== null) {
        rows.push({
          asOfDate: fwdDate,
          ticker: spec.ticker,
          trailingPe: null,
          forwardPe,
        });
      }
      if (trailingPe !== null) {
        rows.push({
          asOfDate: todayTradingDate,
          ticker: spec.ticker,
          trailingPe,
          forwardPe: null,
        });
      }
    }
  }

  return upsertValuationHistoryRows(db, rows, updatedAt);
}

interface HistoryRow {
  as_of_date: string;
  ticker: string;
  trailing_pe: number | null;
  forward_pe: number | null;
}

export async function readSectorValuationHistory(
  db: DbClient | null,
  maxDays = 370,
): Promise<SectorPerHistorySeries> {
  if (!db) return createEmptyPerHistory();

  const safeDays =
    Number.isFinite(maxDays) && maxDays > 0 ? Math.min(370, Math.floor(maxDays)) : 370;
  const rowLimit = safeDays * SECTOR_FLOW_SPECS.length + 18;

  try {
    const res = await db
      .prepare(
        `SELECT as_of_date, ticker, trailing_pe, forward_pe
         FROM sector_valuation_history
         ORDER BY as_of_date DESC
         LIMIT ?`,
      )
      .bind(rowLimit)
      .all<HistoryRow>();

    const rows = res.results ?? [];
    if (rows.length === 0) return createEmptyPerHistory();

    const byDate = new Map<
      string,
      Map<string, { trailingPe: number | null; forwardPe: number | null }>
    >();

    for (const row of rows) {
      if (!row || !isValidIsoDate(row.as_of_date) || !VALID_SECTOR_TICKERS.has(row.ticker)) {
        continue;
      }
      const trailingPe = sanitizeStoredPe(row.trailing_pe);
      const forwardPe = sanitizeStoredPe(row.forward_pe);
      if (trailingPe === null && forwardPe === null) continue;

      let dateMap = byDate.get(row.as_of_date);
      if (!dateMap) {
        dateMap = new Map();
        byDate.set(row.as_of_date, dateMap);
      }
      dateMap.set(row.ticker, { trailingPe, forwardPe });
    }

    const dates = [...byDate.keys()].sort((a, b) => a.localeCompare(b)).slice(-safeDays);
    if (dates.length === 0) return createEmptyPerHistory();

    const byTicker: SectorPerHistorySeries['byTicker'] = {};
    for (const spec of SECTOR_FLOW_SPECS) {
      const trailingPe: Array<number | null> = [];
      const forwardPe: Array<number | null> = [];
      for (const d of dates) {
        const val = byDate.get(d)?.get(spec.ticker);
        trailingPe.push(val?.trailingPe ?? null);
        forwardPe.push(val?.forwardPe ?? null);
      }
      byTicker[spec.ticker] = { trailingPe, forwardPe };
    }

    return {
      dates,
      minDatesForTab: SECTOR_PER_HISTORY_MIN_DAYS,
      ready: dates.length >= SECTOR_PER_HISTORY_MIN_DAYS,
      byTicker,
    };
  } catch {
    return createEmptyPerHistory();
  }
}
