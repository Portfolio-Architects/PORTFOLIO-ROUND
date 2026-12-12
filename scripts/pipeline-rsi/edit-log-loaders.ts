import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  findLocalWranglerD1SqlitePath,
  openLocalWranglerD1,
  readBriefingEditLogsFromLocalSqlite,
} from '../../packages/pipeline/src/storage/local-d1.js';
import { fetchIngestState } from '../../packages/pipeline/src/storage/save-drafts.js';
import { getPipelineReportsDir, resolveRepoRoot } from './state.js';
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
  const hasExplicitPath = Boolean(options.sqlitePath?.trim());
  try {
    const resolvedPath = findLocalWranglerD1SqlitePath({
      sqlitePath: options.sqlitePath,
      d1StateDir: options.d1StateDir,
      env: options.env,
    });
    const db = openLocalWranglerD1(resolvedPath);
    try {
      const rows = readBriefingEditLogsFromLocalSqlite(db, {
        limit: options.limit ?? 100,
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
  const logs: EditLogRecord[] = (state.tasteFeedback.recentEditDiffs ?? []).map((entry) => {
    const rawCreatedAt = entry.createdAt?.trim() ?? '';
    const createdAt = rawCreatedAt || new Date().toISOString();
    const stableId =
      entry.id && entry.id.trim()
        ? entry.id.trim()
        : `remote-${entry.slug}-${shortHash(`${entry.slug}:${rawCreatedAt}:${JSON.stringify(entry.diffs)}`, 10)}`;
    return {
      id: stableId,
      slug: entry.slug,
      title: entry.title,
      editReason: entry.editReason,
      createdAt,
      diffs: [...entry.diffs],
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
      typeof (d as { field?: unknown }).field === 'string' &&
      typeof (d as { label?: unknown }).label === 'string' &&
      typeof (d as { before?: unknown }).before === 'string' &&
      typeof (d as { after?: unknown }).after === 'string',
  );
}

/**
 * Loads briefing_edit_logs from either a plain JSON array of EditLogRecord objects
 * OR Cloudflare Wrangler D1 `--json` output (`[{ results: [...] }]`).
 */
export function loadEditLogsFromJsonFile(filePath: string): {
  source: FeedbackLoopMetrics['editLogSource'];
  logs: EditLogRecord[];
} {
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as unknown;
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
    if (!row || typeof row !== 'object') continue;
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

  return { source: 'json_file', logs };
}

function escapeCell(value: string, maxLen = 140): string {
  const flat = value.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
  const clipped = flat.length > maxLen ? `${flat.slice(0, maxLen - 1).trimEnd()}…` : flat;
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

  if (mining.hypothesisCandidates.length === 0) {
    lines.push('새로 추출된 규칙이나 가설 후보가 없습니다.', '');
  } else {
    lines.push(
      '| 축 | 구분 | 신규 근거 | 누적 근거 | 승격 가능 | 규칙 내용 |',
      '| --- | --- | ---: | ---: | --- | --- |',
    );
    for (const hc of mining.hypothesisCandidates) {
      lines.push(
        `| \`${hc.axis}\` | ${hc.action} | ${hc.newEvidenceCount}건 | ${hc.projectedEvidenceCount}건 | ${hc.readyForPromotion ? '가능' : '관찰'} | ${escapeCell(hc.statement)} |`,
      );
    }
    lines.push('');
  }

  lines.push('## A/B 선택 로그 후보', '');
  if (mining.choiceCandidates.length === 0) {
    lines.push('새로 추가할 선택 로그 후보가 없습니다.', '');
  } else {
    lines.push(
      '| 축 | 주제 | 수정 전 | 수정 후 | 추론 이유 |',
      '| --- | --- | --- | --- | --- |',
    );
    for (const c of mining.choiceCandidates.slice(0, 20)) {
      lines.push(
        `| \`${c.axis}\` | ${escapeCell(c.topic, 40)} | ${escapeCell(c.editedFrom, 70)} | ${escapeCell(c.chosen, 70)} | ${escapeCell(c.inferredReason, 80)} |`,
      );
    }
    lines.push('');
  }

  if (mining.promotableExistingHypotheses.length > 0) {
    lines.push('## 승격 대기 중인 기존 가설', '');
    for (const h of mining.promotableExistingHypotheses) {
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
  fs.writeFileSync(jsonPath, `${JSON.stringify({ generatedAt, ...mining }, null, 2)}\n`, 'utf-8');
  fs.writeFileSync(mdPath, formatEditCandidatesMarkdown(mining, generatedAt), 'utf-8');
  return { jsonPath, mdPath };
}
