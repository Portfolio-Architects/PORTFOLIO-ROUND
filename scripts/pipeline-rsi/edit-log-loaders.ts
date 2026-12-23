import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  findLocalWranglerD1SqlitePath,
  openLocalWranglerD1,
  readBriefingEditLogsFromLocalSqlite,
} from '../../packages/pipeline/src/storage/local-d1.js';
import { fetchIngestState } from '../../packages/pipeline/src/storage/save-drafts.js';
import { sliceUtf16Safe } from '../../packages/pipeline/src/filter/url-safety.js';
import { getPipelineReportsDir, resolveRepoRoot, writeFileAtomicUtf8 } from './state.js';
import type {
  EditDiffEntry,
  EditLogMiningResult,
  EditLogRecord,
  FeedbackLoopMetrics,
} from './types.js';

function shortHash(input: string, len = 8): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, len);
}

export function loadEditLogsFromLocalSqlite(options: {
  sqlitePath?: string;
  d1StateDir?: string;
  limit?: number;
  env?: NodeJS.ProcessEnv;
} = {}): { source: FeedbackLoopMetrics['editLogSource']; logs: EditLogRecord[] } {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const hasExplicitPath = Boolean(
    typeof safeOptions.sqlitePath === 'string' && safeOptions.sqlitePath.trim(),
  );
  try {
    const resolvedPath = findLocalWranglerD1SqlitePath({
      sqlitePath: safeOptions.sqlitePath,
      d1StateDir: safeOptions.d1StateDir,
      env: safeOptions.env,
    });
    const db = openLocalWranglerD1(resolvedPath);
    try {
      const safeLimit =
        typeof safeOptions.limit === 'number' &&
        Number.isFinite(safeOptions.limit) &&
        safeOptions.limit > 0
          ? Math.floor(safeOptions.limit)
          : 100;
      const rows = readBriefingEditLogsFromLocalSqlite(db, {
        limit: safeLimit,
        onlyLearnStyle: true,
      });
      return {
        source: 'local_sqlite',
        logs: rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          editReason: r.editReason,
          createdAt: r.createdAt,
          diffs: r.diffs,
        })),
      };
    } finally {
      db.close();
    }
  } catch (err) {
    if (hasExplicitPath) {
      throw err;
    }
    return { source: 'none', logs: [] };
  }
}

export async function loadEditLogsFromRemoteIngest(options: {
  siteUrl: string;
  ingestToken: string;
  fetchFn?: typeof fetch;
}): Promise<{ source: FeedbackLoopMetrics['editLogSource']; logs: EditLogRecord[] }> {
  const state = await fetchIngestState(options.siteUrl, options.ingestToken, options.fetchFn, {
    throwOnError: true,
  });
  const rawEntries = Array.isArray(state.tasteFeedback?.recentEditDiffs)
    ? state.tasteFeedback.recentEditDiffs.filter((e) => Boolean(e && typeof e === 'object'))
    : [];
  const logs: EditLogRecord[] = rawEntries.map((entry) => {
    const rawCreatedAt = typeof entry.createdAt === 'string' ? entry.createdAt.trim() : '';
    const createdAt = rawCreatedAt || new Date().toISOString();
    const diffs = Array.isArray(entry.diffs) ? [...entry.diffs] : [];
    const stableId =
      typeof entry.id === 'string' && entry.id.trim()
        ? entry.id.trim()
        : `remote-${entry.slug}-${shortHash(`${entry.slug}:${rawCreatedAt}:${JSON.stringify(diffs)}`, 10)}`;
    return {
      id: stableId,
      slug: entry.slug,
      title: entry.title,
      editReason: entry.editReason,
      createdAt,
      diffs,
    };
  });
  return { source: 'remote_api', logs };
}

function parseRawDiffsArray(raw: unknown): EditDiffEntry[] {
  const arr =
    typeof raw === 'string'
      ? (() => {
          try {
            return JSON.parse(raw) as unknown;
          } catch {
            return [];
          }
        })()
      : raw;
  if (!Array.isArray(arr)) return [];
  return arr.filter(
    (d): d is EditDiffEntry =>
      Boolean(d) &&
      typeof d === 'object' &&
      !Array.isArray(d) &&
      typeof (d as { field?: unknown }).field === 'string' &&
      typeof (d as { label?: unknown }).label === 'string' &&
      typeof (d as { before?: unknown }).before === 'string' &&
      typeof (d as { after?: unknown }).after === 'string',
  );
}

export type RemoteD1ExecResult = {
  status: number | null;
  stdout?: string | null;
  stderr?: string | null;
  error?: Error;
};

export type RemoteD1ExecFn = (
  command: string,
  args: readonly string[],
  options: { cwd: string; encoding: 'utf-8'; timeout: number; maxBuffer: number },
) => RemoteD1ExecResult;

const SAFE_D1_DB_NAME_RE = /^[A-Za-z0-9_-]{1,80}$/;

function stripUtf8Bom(rawText: string): string {
  return rawText.replace(/^\uFEFF/, '');
}

function parseWranglerJsonStdout(rawStdout: string): unknown {
  const cleaned = stripUtf8Bom(rawStdout).trim();
  if (!cleaned) {
    throw new Error('Empty JSON output from wrangler d1 execute');
  }
  try {
    return JSON.parse(cleaned) as unknown;
  } catch {
    const firstBracket = cleaned.indexOf('[');
    const lastBracket = cleaned.lastIndexOf(']');
    if (firstBracket >= 0 && lastBracket > firstBracket) {
      return JSON.parse(cleaned.slice(firstBracket, lastBracket + 1)) as unknown;
    }
    throw new Error('Failed to parse wrangler d1 execute --json output');
  }
}

export function parseEditLogsFromRawData(raw: unknown): EditLogRecord[] {
  let rawRows: unknown[] = [];

  if (Array.isArray(raw)) {
    const first = raw[0] as { results?: unknown } | undefined;
    if (first && typeof first === 'object' && Array.isArray(first.results)) {
      rawRows = raw.flatMap((block) =>
        block && typeof block === 'object' && Array.isArray((block as { results?: unknown }).results)
          ? ((block as { results: unknown[] }).results ?? [])
          : [],
      );
    } else {
      rawRows = raw;
    }
  } else if (raw && typeof raw === 'object') {
    const obj = raw as { results?: unknown; recentEditDiffs?: unknown; logs?: unknown };
    if (Array.isArray(obj.results)) {
      rawRows = obj.results;
    } else if (Array.isArray(obj.recentEditDiffs)) {
      rawRows = obj.recentEditDiffs;
    } else if (Array.isArray(obj.logs)) {
      rawRows = obj.logs;
    }
  }

  const logs: EditLogRecord[] = [];
  for (const row of rawRows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const obj = row as Record<string, unknown>;
    const learnFlag = obj.learn_style ?? obj.learnStyle;
    if (learnFlag === 0 || learnFlag === false) continue;

    const rawSlug = typeof obj.slug === 'string' ? obj.slug.trim() : '';
    const rawTitle = typeof obj.title === 'string' ? obj.title.trim() : '';
    const slug = rawSlug || rawTitle || (typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '');
    const diffs = parseRawDiffsArray(obj.diffs ?? obj.diffs_json);
    if (!slug || diffs.length === 0) continue;

    const rawCreatedAt =
      typeof obj.createdAt === 'string'
        ? obj.createdAt.trim()
        : typeof obj.created_at === 'string'
          ? obj.created_at.trim()
          : '';
    const createdAt = rawCreatedAt || new Date().toISOString();
    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `file-${slug}-${shortHash(`${slug}:${rawCreatedAt}:${JSON.stringify(diffs)}`, 10)}`;
    const title = rawTitle || slug;
    const editReason =
      typeof obj.editReason === 'string' && obj.editReason.trim()
        ? obj.editReason.trim()
        : typeof obj.edit_reason === 'string' && obj.edit_reason.trim()
          ? obj.edit_reason.trim()
          : undefined;

    logs.push({ id, slug, title, editReason, createdAt, diffs });
  }

  return logs;
}

/**
 * Loads briefing_edit_logs directly from remote Cloudflare D1 via `wrangler d1 execute --remote --json`.
 * Useful when local `.env` has no INGEST_API_TOKEN or when more than /api/ingest/state's page size is needed.
 */
export function loadEditLogsFromRemoteD1(options: {
  databaseName?: string;
  limit?: number;
  repoRoot?: string;
  execFn?: RemoteD1ExecFn;
} = {}): { source: FeedbackLoopMetrics['editLogSource']; logs: EditLogRecord[] } {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const dbName = (safeOptions.databaseName ?? 'second-order-db').trim();
  if (!SAFE_D1_DB_NAME_RE.test(dbName)) {
    throw new Error(`Invalid Cloudflare D1 database name: "${dbName}"`);
  }
  const rawLimit = safeOptions.limit;
  const limit =
    typeof rawLimit === 'number' && Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(500, Math.floor(rawLimit)))
      : 200;
  const cwd = safeOptions.repoRoot ?? resolveRepoRoot();
  const sql = `SELECT l.id, l.slug, b.title, l.diffs_json, l.edit_reason, l.learn_style, l.created_at FROM briefing_edit_logs l LEFT JOIN briefings b ON b.id = l.briefing_id WHERE l.learn_style = 1 ORDER BY l.created_at DESC, l.id DESC LIMIT ${limit};`;
  const isWin = process.platform === 'win32';
  const execFn: RemoteD1ExecFn =
    safeOptions.execFn ??
    ((cmd, args, opts) =>
      spawnSync(cmd, [...args], {
        cwd: opts.cwd,
        encoding: opts.encoding,
        timeout: opts.timeout,
        maxBuffer: opts.maxBuffer,
      }));
  const wranglerArgs = ['wrangler', 'd1', 'execute', dbName, '--remote', '--json', '--command', sql];
  const res = execFn(
    isWin ? 'cmd.exe' : 'npx',
    isWin ? ['/c', 'npx', ...wranglerArgs] : wranglerArgs,
    {
      cwd,
      encoding: 'utf-8',
      timeout: 30_000,
      maxBuffer: 10 * 1024 * 1024,
    },
  );
  if (res.error) {
    throw new Error(`Failed to execute wrangler d1 query: ${res.error.message}`);
  }
  if (res.status !== 0) {
    const detail = `${res.stderr ?? ''}\n${res.stdout ?? ''}`.trim().slice(0, 300);
    throw new Error(
      `wrangler d1 execute exited with status ${res.status ?? 'null'}${detail ? `: ${detail}` : ''}`,
    );
  }
  const raw = parseWranglerJsonStdout(res.stdout ?? '');
  return { source: 'remote_d1', logs: parseEditLogsFromRawData(raw) };
}

/**
 * Loads briefing_edit_logs from either a plain JSON array of EditLogRecord objects
 * OR Cloudflare Wrangler D1 `--json` output (`[{ results: [...] }]`).
 * Strips leading UTF-8 BOM so Windows PowerShell `Out-File -Encoding UTF8` dumps parse cleanly.
 */
export function loadEditLogsFromJsonFile(filePath: string): {
  source: FeedbackLoopMetrics['editLogSource'];
  logs: EditLogRecord[];
} {
  if (typeof filePath !== 'string' || !filePath.trim() || filePath.includes('\0')) {
    throw new Error('Invalid edit logs JSON path');
  }
  const stat = fs.statSync(filePath);
  if (!stat.isFile()) {
    throw new Error(`Edit logs path is not a regular file: ${filePath}`);
  }
  const rawText = stripUtf8Bom(fs.readFileSync(filePath, 'utf-8'));
  const raw = JSON.parse(rawText) as unknown;
  return { source: 'json_file', logs: parseEditLogsFromRawData(raw) };
}

function escapeCell(value: string, maxLen = 140): string {
  const safeVal = typeof value === 'string' ? value : String(value ?? '');
  const safeMax = Number.isFinite(maxLen) ? Math.max(2, Math.floor(maxLen)) : 140;
  const flat = safeVal.replace(/\r\n?|\n+/g, ' ').replace(/\s+/g, ' ').trim();
  const clipped =
    flat.length > safeMax ? `${sliceUtf16Safe(flat, safeMax - 1).trimEnd()}…` : flat;
  return clipped.replace(/\|/g, '\\|');
}

export function formatEditCandidatesMarkdown(
  mining: EditLogMiningResult,
  generatedAt = new Date().toISOString(),
): string {
  const lines: string[] = [
    '# 수정 로그 기반 취향 후보 추출 리포트',
    '',
    `생성 시각 ${generatedAt} / 출처 ${mining.source} / 전체 ${mining.totalLogsScanned}건 중 미처리 ${mining.unprocessedLogsCount}건`,
    '',
    '## 규칙과 가설 후보',
    '',
  ];

  const hypCandidates = Array.isArray(mining?.hypothesisCandidates)
    ? mining.hypothesisCandidates
    : [];
  const choiceCandidates = Array.isArray(mining?.choiceCandidates) ? mining.choiceCandidates : [];
  const promotableExisting = Array.isArray(mining?.promotableExistingHypotheses)
    ? mining.promotableExistingHypotheses
    : [];

  if (hypCandidates.length === 0) {
    lines.push('새로 추출된 규칙이나 가설 후보가 없습니다.', '');
  } else {
    lines.push(
      '| 축 | 구분 | 신규 근거 | 누적 근거 | 승격 가능 | 규칙 내용 |',
      '| --- | --- | ---: | ---: | --- | --- |',
    );
    for (const hc of hypCandidates) {
      lines.push(
        `| \`${hc.axis}\` | ${hc.action} | ${hc.newEvidenceCount}건 | ${hc.projectedEvidenceCount}건 | ${hc.readyForPromotion ? '가능' : '관찰'} | ${escapeCell(hc.statement)} |`,
      );
    }
    lines.push('');
  }

  lines.push('## A/B 선택 로그 후보', '');
  if (choiceCandidates.length === 0) {
    lines.push('새로 추가할 선택 로그 후보가 없습니다.', '');
  } else {
    lines.push(
      '| 축 | 주제 | 수정 전 | 수정 후 | 추론 이유 |',
      '| --- | --- | --- | --- | --- |',
    );
    for (const c of choiceCandidates.slice(0, 20)) {
      lines.push(
        `| \`${c.axis}\` | ${escapeCell(c.topic, 40)} | ${escapeCell(c.editedFrom, 70)} | ${escapeCell(c.chosen, 70)} | ${escapeCell(c.inferredReason, 80)} |`,
      );
    }
    lines.push('');
  }

  if (promotableExisting.length > 0) {
    lines.push('## 승격 대기 중인 기존 가설', '');
    for (const h of promotableExisting) {
      lines.push(`- \`${h.id}\` (${h.axis}, 관찰 ${h.evidenceCount}회) ${h.hypothesis}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function writeEditCandidatesFiles(
  mining: EditLogMiningResult,
  repoRoot = resolveRepoRoot(),
): { jsonPath: string; mdPath: string } {
  const dir = getPipelineReportsDir(repoRoot);
  fs.mkdirSync(dir, { recursive: true });
  const generatedAt = new Date().toISOString();
  const jsonPath = path.join(dir, 'latest-edit-candidates.json');
  const mdPath = path.join(dir, 'latest-edit-candidates.md');
  writeFileAtomicUtf8(jsonPath, `${JSON.stringify({ generatedAt, ...mining }, null, 2)}\n`);
  writeFileAtomicUtf8(mdPath, formatEditCandidatesMarkdown(mining, generatedAt));
  return { jsonPath, mdPath };
}
