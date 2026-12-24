import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..', '..');

export const MIGRATION_DIR_REL = 'apps/web/migrations';
export const MIGRATION_BASENAME_RE = /^(\d{4})_([a-z0-9_]+)\.sql$/;

export const WORK_ZONE_LABELS = {
  'code-app': 'UI·기능 코드',
  'editorial-docs': '글 리서치·초안·문서',
  'd1-migrations': 'D1 마이그레이션·시드',
  'infra-config': '인프라·훅·설정',
  other: '기타',
};

export const HIGH_CONFLICT_SHARED_FILES = new Set([
  'AGENTS.md',
  'GEMINI.md',
  'editorial/taste-profile.json',
  'editorial/engineering-reports/history.json',
  'editorial/growth-reports/history.json',
  'editorial/pipeline-reports/history.json',
  'package.json',
  'package-lock.json',
]);

export function normalizeRelPath(filePath) {
  return String(filePath ?? '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');
}

export function detectWorkEnvironment(env = process.env) {
  const override = typeof env?.ROUND_WORK_ENV === 'string' ? env.ROUND_WORK_ENV.trim().toLowerCase() : '';
  if (override === 'remote') return 'remote';
  if (override === 'local') return 'local';

  const antigravityRemote =
    typeof env?.ANTIGRAVITY_REMOTE === 'string' ? env.ANTIGRAVITY_REMOTE.trim().toLowerCase() : '';
  if (antigravityRemote === '1' || antigravityRemote === 'true') return 'remote';

  const home = typeof env?.HOME === 'string' ? env.HOME.trim() : '';
  const user = typeof env?.USER === 'string' ? env.USER.trim() : '';
  if (home === '/home/antigravity' || user === 'antigravity') return 'remote';

  return 'local';
}

export function classifyWorkZone(relPath) {
  const normalized = normalizeRelPath(relPath);
  if (!normalized) return 'other';

  if (
    normalized.startsWith('apps/web/migrations/') ||
    normalized.startsWith('apps/web/seeds/')
  ) {
    return 'd1-migrations';
  }
  if (
    normalized.startsWith('apps/web/src/') ||
    normalized.startsWith('apps/web/public/') ||
    normalized.startsWith('apps/web/tests/') ||
    normalized.startsWith('apps/web/e2e/') ||
    normalized.startsWith('packages/')
  ) {
    return 'code-app';
  }
  if (
    normalized === 'AGENTS.md' ||
    normalized.startsWith('editorial/') ||
    normalized.startsWith('docs/') ||
    normalized.startsWith('tasks/')
  ) {
    return 'editorial-docs';
  }
  if (
    normalized === 'GEMINI.md' ||
    normalized === 'package.json' ||
    normalized === 'package-lock.json' ||
    normalized === 'eslint.config.mjs' ||
    normalized === 'tsconfig.base.json' ||
    normalized === 'apps/web/wrangler.toml' ||
    normalized.startsWith('.github/') ||
    normalized.startsWith('.agents/') ||
    normalized.startsWith('.githooks/') ||
    normalized.startsWith('scripts/')
  ) {
    return 'infra-config';
  }
  return 'other';
}

export function parseMigrationPrefix(filePath) {
  const base = path.posix.basename(normalizeRelPath(filePath));
  const match = MIGRATION_BASENAME_RE.exec(base);
  if (!match) return null;
  return {
    file: base,
    prefix: match[1],
    number: Number.parseInt(match[1], 10),
    slug: match[2],
  };
}

export function validateMigrationFileList(fileNames) {
  const sqlFiles = fileNames
    .map((f) => path.posix.basename(normalizeRelPath(f)))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const issues = [];
  const seenPrefixes = new Map();
  let expected = 1;
  let latestNumber = 0;

  for (const file of sqlFiles) {
    const parsed = parseMigrationPrefix(file);
    if (!parsed) {
      issues.push(
        `잘못된 마이그레이션 파일명 형식: ${file} (예: 0019_snake_case.sql 형식이어야 합니다)`,
      );
      continue;
    }

    if (seenPrefixes.has(parsed.prefix)) {
      issues.push(
        `중복 마이그레이션 번호 ${parsed.prefix}: ${seenPrefixes.get(parsed.prefix)} / ${file}`,
      );
      continue;
    }
    seenPrefixes.set(parsed.prefix, file);

    if (parsed.number !== expected) {
      issues.push(
        `비연속 마이그레이션 번호: ${file} (예상 번호 ${String(expected).padStart(4, '0')})`,
      );
    }
    latestNumber = Math.max(latestNumber, parsed.number);
    expected = parsed.number + 1;
  }

  return {
    ok: issues.length === 0,
    count: sqlFiles.length,
    issues,
    latestPrefix: latestNumber > 0 ? String(latestNumber).padStart(4, '0') : '0000',
    nextPrefix: String(latestNumber + 1).padStart(4, '0'),
  };
}

export function readMigrationFilesInRepo(repoRoot = DEFAULT_REPO_ROOT) {
  const migDir = path.join(repoRoot, MIGRATION_DIR_REL);
  if (!fs.existsSync(migDir)) return [];
  try {
    return fs
      .readdirSync(migDir)
      .filter((name) => name.endsWith('.sql'))
      .sort();
  } catch {
    return [];
  }
}

export function findMigrationPrefixCollision(relPath, repoRoot = DEFAULT_REPO_ROOT) {
  const normalized = normalizeRelPath(relPath);
  if (!normalized.startsWith(`${MIGRATION_DIR_REL}/`) || !normalized.endsWith('.sql')) {
    return null;
  }

  const base = path.posix.basename(normalized);
  const existingFiles = readMigrationFilesInRepo(repoRoot);
  const currentValidation = validateMigrationFileList(existingFiles);
  const parsed = parseMigrationPrefix(base);

  if (!parsed) {
    return {
      validFormat: false,
      file: base,
      prefix: null,
      collidingFile: null,
      nextPrefix: currentValidation.nextPrefix,
    };
  }

  for (const existing of existingFiles) {
    if (existing === base) continue;
    const existingParsed = parseMigrationPrefix(existing);
    if (existingParsed && existingParsed.prefix === parsed.prefix) {
      return {
        validFormat: true,
        file: base,
        prefix: parsed.prefix,
        collidingFile: existing,
        nextPrefix: currentValidation.nextPrefix,
      };
    }
  }

  return {
    validFormat: true,
    file: base,
    prefix: parsed.prefix,
    collidingFile: null,
    nextPrefix: currentValidation.nextPrefix,
  };
}

function tryRunGit(args, repoRoot, timeoutMs = 15_000) {
  try {
    const stdout = execFileSync('git', args, {
      cwd: repoRoot,
      encoding: 'utf-8',
      timeout: timeoutMs,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, stdout: stdout.trim(), stderr: '' };
  } catch (err) {
    const stderr =
      err && typeof err === 'object' && 'stderr' in err && typeof err.stderr === 'string'
        ? err.stderr.trim()
        : err instanceof Error
          ? err.message
          : String(err);
    return { ok: false, stdout: '', stderr };
  }
}

function splitNonEmptyLines(text) {
  return String(text ?? '')
    .split(/\r\n?|\n/)
    .map((line) => normalizeRelPath(line))
    .filter(Boolean);
}

function groupFilesByZone(files) {
  const grouped = {};
  for (const file of files) {
    const zone = classifyWorkZone(file);
    if (!grouped[zone]) grouped[zone] = [];
    grouped[zone].push(file);
  }
  return grouped;
}

export function inspectParallelWorkState(options = {}) {
  const repoRoot = options.repoRoot ?? DEFAULT_REPO_ROOT;
  const env = options.env ?? process.env;
  const fetchRemote = Boolean(options.fetchRemote);
  const remoteName = options.remoteName ?? 'origin';
  const baseBranch = options.baseBranch ?? 'main';

  const workEnv = detectWorkEnvironment(env);
  let fetchWarning = null;

  if (fetchRemote) {
    const fetchRes = tryRunGit(['fetch', remoteName, '--prune', '--no-tags', '--quiet'], repoRoot, 20_000);
    if (!fetchRes.ok) {
      fetchWarning = `원격(${remoteName}) fetch 실패 — 로컬 캐시 기준으로 검사합니다 (${fetchRes.stderr || '네트워크/원격 미연결'})`;
    }
  }

  const branchRes = tryRunGit(['rev-parse', '--abbrev-ref', 'HEAD'], repoRoot);
  const currentBranch = branchRes.ok ? branchRes.stdout : 'HEAD';

  const remoteBaseRef = `${remoteName}/${baseBranch}`;
  const hasRemoteBase = tryRunGit(['rev-parse', '--verify', remoteBaseRef], repoRoot).ok;
  const hasLocalBase = tryRunGit(['rev-parse', '--verify', baseBranch], repoRoot).ok;
  const baseRef = hasRemoteBase ? remoteBaseRef : hasLocalBase ? baseBranch : null;

  let aheadCount = 0;
  let behindCount = 0;
  if (baseRef) {
    const countRes = tryRunGit(['rev-list', '--left-right', '--count', `${baseRef}...HEAD`], repoRoot);
    if (countRes.ok) {
      const parts = countRes.stdout.split(/\s+/);
      behindCount = Number.parseInt(parts[0] ?? '0', 10) || 0;
      aheadCount = Number.parseInt(parts[1] ?? '0', 10) || 0;
    }
  }

  const localFileSet = new Set();
  const localNewMigrationSet = new Set();

  if (baseRef) {
    const mergeBaseRes = tryRunGit(['merge-base', 'HEAD', baseRef], repoRoot);
    const compareBase = mergeBaseRes.ok ? mergeBaseRes.stdout : baseRef;

    const committedRes = tryRunGit(['diff', '--name-only', `${compareBase}..HEAD`], repoRoot);
    for (const file of splitNonEmptyLines(committedRes.stdout)) {
      localFileSet.add(file);
    }

    const committedMigRes = tryRunGit(
      ['diff', '--name-only', '--diff-filter=A', `${compareBase}..HEAD`, '--', MIGRATION_DIR_REL],
      repoRoot,
    );
    for (const file of splitNonEmptyLines(committedMigRes.stdout)) {
      localNewMigrationSet.add(file);
    }
  }

  for (const args of [
    ['diff', '--cached', '--name-only'],
    ['diff', '--name-only'],
    ['ls-files', '--others', '--exclude-standard'],
  ]) {
    const res = tryRunGit(args, repoRoot);
    for (const file of splitNonEmptyLines(res.stdout)) {
      localFileSet.add(file);
    }
  }

  for (const args of [
    ['diff', '--cached', '--name-only', '--diff-filter=A', '--', MIGRATION_DIR_REL],
    ['ls-files', '--others', '--exclude-standard', '--', MIGRATION_DIR_REL],
  ]) {
    const res = tryRunGit(args, repoRoot);
    for (const file of splitNonEmptyLines(res.stdout)) {
      if (file.endsWith('.sql')) localNewMigrationSet.add(file);
    }
  }

  const localFiles = [...localFileSet].sort();
  const localZones = groupFilesByZone(localFiles);
  const localSharedFiles = localFiles.filter((f) => HIGH_CONFLICT_SHARED_FILES.has(f));
  const localNewMigrations = [...localNewMigrationSet].sort();
  const migrationValidation = validateMigrationFileList(readMigrationFilesInRepo(repoRoot));

  const baseMigrationCollisions = [];
  if (baseRef && localNewMigrations.length > 0) {
    const mergeBaseRes = tryRunGit(['merge-base', 'HEAD', baseRef], repoRoot);
    const compareBase = mergeBaseRes.ok ? mergeBaseRes.stdout : baseRef;
    const baseAddedMigRes = tryRunGit(
      ['diff', '--name-only', '--diff-filter=A', `${compareBase}..${baseRef}`, '--', MIGRATION_DIR_REL],
      repoRoot,
    );
    const baseAddedMigs = splitNonEmptyLines(baseAddedMigRes.stdout);

    for (const localMig of localNewMigrations) {
      const localParsed = parseMigrationPrefix(localMig);
      if (!localParsed) continue;
      for (const baseMig of baseAddedMigs) {
        const baseParsed = parseMigrationPrefix(baseMig);
        if (!baseParsed) continue;
        if (localParsed.prefix === baseParsed.prefix && localParsed.file !== baseParsed.file) {
          baseMigrationCollisions.push({
            source: baseRef,
            prefix: localParsed.prefix,
            localFile: localMig,
            remoteFile: baseMig,
          });
        }
      }
    }
  }

  const activeRemoteBranches = [];
  if (baseRef) {
    const refsRes = tryRunGit(
      ['for-each-ref', '--format=%(refname:short)', `refs/remotes/${remoteName}/`],
      repoRoot,
    );
    const selfRemoteRef = `${remoteName}/${currentBranch}`;
    const refs = splitNonEmptyLines(refsRes.stdout).filter(
      (ref) =>
        ref !== `${remoteName}/HEAD` &&
        ref !== remoteBaseRef &&
        ref !== selfRemoteRef,
    );

    for (const ref of refs) {
      const unmergedRes = tryRunGit(['rev-list', '--count', `${baseRef}..${ref}`], repoRoot);
      const unmergedCommits = unmergedRes.ok ? Number.parseInt(unmergedRes.stdout, 10) || 0 : 0;
      if (unmergedCommits <= 0) continue;

      const diffRes = tryRunGit(['diff', '--name-only', `${baseRef}...${ref}`], repoRoot);
      const branchFiles = splitNonEmptyLines(diffRes.stdout);
      const branchZones = groupFilesByZone(branchFiles);

      const addedMigRes = tryRunGit(
        ['diff', '--name-only', '--diff-filter=A', `${baseRef}...${ref}`, '--', MIGRATION_DIR_REL],
        repoRoot,
      );
      const branchAddedMigs = splitNonEmptyLines(addedMigRes.stdout);

      const branchFileSet = new Set(branchFiles);
      const overlappingFiles = localFiles.filter((f) => branchFileSet.has(f));
      const overlappingSharedFiles = overlappingFiles.filter((f) =>
        HIGH_CONFLICT_SHARED_FILES.has(f),
      );
      const overlappingZones = Object.keys(localZones).filter(
        (z) => z !== 'other' && Boolean(branchZones[z]),
      );

      const migrationCollisions = [];
      for (const localMig of localNewMigrations) {
        const localParsed = parseMigrationPrefix(localMig);
        if (!localParsed) continue;
        for (const remoteMig of branchAddedMigs) {
          const remoteParsed = parseMigrationPrefix(remoteMig);
          if (!remoteParsed) continue;
          if (localParsed.prefix === remoteParsed.prefix) {
            migrationCollisions.push({
              source: ref,
              prefix: localParsed.prefix,
              localFile: localMig,
              remoteFile: remoteMig,
            });
          }
        }
      }

      activeRemoteBranches.push({
        ref,
        unmergedCommits,
        files: branchFiles,
        zones: branchZones,
        addedMigrations: branchAddedMigs,
        overlappingFiles,
        overlappingSharedFiles,
        overlappingZones,
        migrationCollisions,
      });
    }
  }

  const blockingIssues = [];
  const warnings = [];

  if (!migrationValidation.ok) {
    for (const issue of migrationValidation.issues) {
      blockingIssues.push(`[migration-order] ${issue}`);
    }
  }

  for (const col of baseMigrationCollisions) {
    blockingIssues.push(
      `[migration-collision] ${col.source}에 이미 ${col.prefix}번 마이그레이션(${col.remoteFile})이 있습니다. 로컬 파일(${col.localFile})의 번호를 갱신하세요.`,
    );
  }

  for (const branch of activeRemoteBranches) {
    for (const col of branch.migrationCollisions) {
      blockingIssues.push(
        `[migration-collision] 활성 원격 브랜치 ${branch.ref}와 마이그레이션 번호 ${col.prefix}이 충돌합니다 (${col.localFile} ↔ ${col.remoteFile}).`,
      );
    }
    if (branch.overlappingFiles.length > 0) {
      warnings.push(
        `[file-overlap] 활성 브랜치 ${branch.ref}와 같은 파일을 수정 중입니다: ${branch.overlappingFiles.slice(0, 5).join(', ')}${branch.overlappingFiles.length > 5 ? ` 외 ${branch.overlappingFiles.length - 5}건` : ''}`,
      );
    } else if (branch.overlappingZones.length > 0) {
      const zoneNames = branch.overlappingZones
        .map((z) => `${WORK_ZONE_LABELS[z] ?? z}(${z})`)
        .join(', ');
      warnings.push(
        `[zone-overlap] 활성 브랜치 ${branch.ref}와 같은 작업 영역이 겹칩니다: ${zoneNames}`,
      );
    }
  }

  if (behindCount > 0 && baseRef) {
    warnings.push(
      `[behind-main] 현재 브랜치가 ${baseRef}보다 ${behindCount}커밋 뒤처져 있습니다. 작업 전 git pull --rebase ${remoteName} ${baseBranch}를 권장합니다.`,
    );
  }

  if (workEnv === 'remote' && currentBranch === baseBranch) {
    warnings.push(
      `[remote-on-main] Remote 환경에서 ${baseBranch} 브랜치에 직접 작업 중입니다. npm run branch:start -- feat <주제>로 브랜치를 분리하세요.`,
    );
  }

  return {
    workEnv,
    currentBranch,
    baseRef,
    aheadCount,
    behindCount,
    fetchWarning,
    localFiles,
    localZones,
    localSharedFiles,
    localNewMigrations,
    migrationValidation,
    activeRemoteBranches,
    baseMigrationCollisions,
    blockingIssues,
    warnings,
  };
}

export function formatParallelWorkReport(report) {
  const lines = [];
  const envLabel = report.workEnv === 'remote' ? 'Remote (클라우드)' : 'Local (PC)';
  lines.push('=== Round 병행 작업 안전 점검 (sync:check) ===');
  lines.push(`환경: ${envLabel} | 브랜치: ${report.currentBranch} | 기준: ${report.baseRef ?? '없음'}`);
  lines.push(
    `동기화: 앞섬 +${report.aheadCount} / 뒤처짐 -${report.behindCount} | 다음 D1 마이그레이션 번호: ${report.migrationValidation.nextPrefix}`,
  );

  if (report.fetchWarning) {
    lines.push(`주의: ${report.fetchWarning}`);
  }

  const zoneEntries = Object.entries(report.localZones);
  if (zoneEntries.length > 0) {
    const summary = zoneEntries
      .map(([zone, files]) => `${WORK_ZONE_LABELS[zone] ?? zone}(${files.length})`)
      .join(', ');
    lines.push(`현재 변경 영역: ${summary}`);
  } else {
    lines.push('현재 변경 영역: 없음 (깨끗한 상태)');
  }

  if (report.localSharedFiles.length > 0) {
    lines.push(`공용 누적 파일 수정됨: ${report.localSharedFiles.join(', ')}`);
  }

  if (report.activeRemoteBranches.length > 0) {
    lines.push(`활성 원격 브랜치 (${report.activeRemoteBranches.length}개):`);
    for (const branch of report.activeRemoteBranches) {
      const zoneSummary = Object.keys(branch.zones)
        .map((z) => WORK_ZONE_LABELS[z] ?? z)
        .join('/');
      lines.push(
        `  - ${branch.ref} (+${branch.unmergedCommits}커밋, 파일 ${branch.files.length}개, 영역: ${zoneSummary || '없음'})`,
      );
    }
  } else {
    lines.push('활성 원격 브랜치: 없음');
  }

  if (report.blockingIssues.length > 0) {
    lines.push('');
    lines.push('[차단 이슈]');
    for (const issue of report.blockingIssues) {
      lines.push(`  ✖ ${issue}`);
    }
  }

  if (report.warnings.length > 0) {
    lines.push('');
    lines.push('[경고 및 권장 사항]');
    for (const warn of report.warnings) {
      lines.push(`  ! ${warn}`);
    }
  }

  if (report.blockingIssues.length === 0 && report.warnings.length === 0) {
    lines.push('');
    lines.push('결과: 충돌 없음 — 안전하게 병행 작업할 수 있습니다.');
  }

  return lines.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  const noFetch = args.includes('--no-fetch');
  const jsonOutput = args.includes('--json');
  const strict = args.includes('--strict');
  const repoIdx = args.indexOf('--repo-root');
  const repoRoot =
    repoIdx !== -1 && args[repoIdx + 1] ? path.resolve(args[repoIdx + 1]) : DEFAULT_REPO_ROOT;

  const report = inspectParallelWorkState({
    repoRoot,
    fetchRemote: !noFetch,
  });

  if (jsonOutput) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatParallelWorkReport(report)}\n`);
  }

  if (report.blockingIssues.length > 0 || (strict && report.warnings.length > 0)) {
    process.exit(1);
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  main();
}
