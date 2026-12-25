import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkSecretPath,
  scanContentViolations,
} from './guard-rules.mjs';
import { runWritingKitSyncCheck } from './check-writing-kit-sync.mjs';
import {
  detectWorkEnvironment,
  MIGRATION_DIR_REL,
  readMigrationFilesInRepo,
  validateMigrationFileList,
} from './parallel-work-guard.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

function runGit(args) {
  return execFileSync('git', args, {
    cwd: REPO_ROOT,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function getStagedFiles() {
  const out = runGit(['diff', '--cached', '--name-only', '--diff-filter=ACMR']);
  return out
    .split(/\r\n?|\n/)
    .map((line) => line.trim().replace(/\\/g, '/'))
    .filter(Boolean);
}

function getStagedAddedLines(relPath) {
  try {
    const diff = runGit(['diff', '--cached', '-U0', '--', relPath]);
    const added = [];
    for (const line of diff.split(/\r\n?|\n/)) {
      if (line.startsWith('+++') || !line.startsWith('+')) continue;
      added.push(line.slice(1));
    }
    return added.join('\n');
  } catch {
    return '';
  }
}

function runEslintOnFiles(files) {
  const lintTargets = files.filter((f) => /\.(?:ts|tsx|js|mjs)$/i.test(f));
  if (lintTargets.length === 0) return { ok: true, output: '' };

  const eslintBin = path.join(REPO_ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js');
  try {
    execFileSync(process.execPath, [eslintBin, '--no-warn-ignored', ...lintTargets], {
      cwd: REPO_ROOT,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, output: '' };
  } catch (err) {
    const stdout = err && typeof err.stdout === 'string' ? err.stdout : '';
    const stderr = err && typeof err.stderr === 'string' ? err.stderr : '';
    const detail = `${stdout}\n${stderr}`.trim();
    const fallback = err instanceof Error ? err.message : String(err);
    return { ok: false, output: detail || fallback };
  }
}

function main() {
  const stagedFiles = getStagedFiles();
  if (stagedFiles.length === 0) {
    process.stdout.write('[pre-commit] 스테이징된 파일이 없어 검사를 건너뜁니다.\n');
    return;
  }

  const failures = [];

  for (const relPath of stagedFiles) {
    const secretRule = checkSecretPath(relPath);
    if (secretRule) {
      failures.push(`[${secretRule.id}] ${relPath}: ${secretRule.message}`);
      continue;
    }

    const addedText = getStagedAddedLines(relPath);
    if (addedText) {
      const violations = scanContentViolations(relPath, addedText);
      for (const v of violations) {
        failures.push(`[${v.ruleId}] ${relPath}: ${v.message}`);
      }
    }
  }

  const touchesWritingKit = stagedFiles.some(
    (f) =>
      f === 'AGENTS.md' ||
      f === 'editorial/taste-profile.json' ||
      f.startsWith('docs/writing-kit/'),
  );
  if (touchesWritingKit) {
    const syncResult = runWritingKitSyncCheck({ repoRoot: REPO_ROOT, strict: false });
    for (const err of syncResult.errors) {
      failures.push(`[writing-kit-sync] ${err}`);
    }
    for (const warn of syncResult.warnings) {
      process.stderr.write(`[pre-commit 경고] ${warn}\n`);
    }
  }

  const touchesMigrations = stagedFiles.some(
    (f) => f.startsWith(`${MIGRATION_DIR_REL}/`) && f.endsWith('.sql'),
  );
  if (touchesMigrations) {
    const migResult = validateMigrationFileList(readMigrationFilesInRepo(REPO_ROOT));
    for (const issue of migResult.issues) {
      failures.push(`[d1-migration-order] ${issue}`);
    }
  }

  if (detectWorkEnvironment() === 'remote' && process.env.ROUND_ALLOW_REMOTE_MAIN_COMMIT !== '1') {
    try {
      const branch = runGit(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
      if (branch === 'main') {
        process.stderr.write(
          '[pre-commit 경고] Remote 환경에서 main 브랜치에 커밋 중입니다. 푸시 전 "npm run branch:start -- feat <주제> --from-head" 또는 "git switch -c feat/<주제>"로 브랜치를 분리하세요.\n',
        );
      }
    } catch {
      // ignore detached HEAD lookup failures
    }
  }

  if (failures.length > 0) {
    process.stderr.write('\n[pre-commit] 커밋이 차단되었습니다:\n');
    for (const msg of failures) {
      process.stderr.write(`  - ${msg}\n`);
    }
    process.exit(1);
  }

  const lintResult = runEslintOnFiles(stagedFiles);
  if (!lintResult.ok) {
    process.stderr.write('\n[pre-commit] 스테이징 파일 ESLint 검사 실패:\n');
    process.stderr.write(`${lintResult.output}\n`);
    process.exit(1);
  }

  process.stdout.write(
    `[pre-commit] 통과 (${stagedFiles.length}개 파일: 시크릿·가드 규칙·ESLint 확인 완료)\n`,
  );
}

main();
