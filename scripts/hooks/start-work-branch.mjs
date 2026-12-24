import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatParallelWorkReport,
  inspectParallelWorkState,
} from './parallel-work-guard.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..', '..');

export const ALLOWED_BRANCH_PREFIXES = new Set([
  'feat',
  'fix',
  'editorial',
  'docs',
  'db',
  'chore',
  'refactor',
]);

const BRANCH_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,60}$/;

function runGit(args, repoRoot) {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function tryRunGit(args, repoRoot) {
  try {
    return { ok: true, stdout: runGit(args, repoRoot), stderr: '' };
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

export function normalizeBranchNameInput(rawArgs) {
  const positional = rawArgs.filter((a) => !a.startsWith('--'));
  if (positional.length === 0) {
    return {
      ok: false,
      error:
        '브랜치 이름을 입력하세요. 예: npm run branch:start -- feat card-cleanup 또는 npm run branch:start -- editorial nvidia-note',
    };
  }

  let prefix;
  let slug;

  if (positional.length === 1 && positional[0].includes('/')) {
    const idx = positional[0].indexOf('/');
    prefix = positional[0].slice(0, idx).trim().toLowerCase();
    slug = positional[0].slice(idx + 1).trim().toLowerCase();
  } else if (positional.length >= 2) {
    prefix = positional[0].trim().toLowerCase();
    slug = positional
      .slice(1)
      .join('-')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/-{2,}/g, '-');
  } else {
    prefix = 'feat';
    slug = positional[0]
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/-{2,}/g, '-');
  }

  if (!ALLOWED_BRANCH_PREFIXES.has(prefix)) {
    return {
      ok: false,
      error: `허용되지 않는 브랜치 접두사(${prefix})입니다. 허용 목록: ${[...ALLOWED_BRANCH_PREFIXES].join(', ')}`,
    };
  }

  if (!BRANCH_SLUG_RE.test(slug)) {
    return {
      ok: false,
      error: `브랜치 이름(${slug})은 영문 소문자·숫자·하이픈 2~61자여야 합니다.`,
    };
  }

  return { ok: true, prefix, slug, branchName: `${prefix}/${slug}` };
}

function handlePullMode(rawArgs, repoRoot) {
  const fetchRes = tryRunGit(['fetch', 'origin', '--prune', '--no-tags'], repoRoot);
  if (!fetchRes.ok) {
    process.stderr.write(`[branch:pull] origin fetch 실패: ${fetchRes.stderr}\n`);
    process.exit(1);
  }

  const positional = rawArgs.filter((a) => !a.startsWith('--'));
  const targetArg = positional[0]?.trim();

  if (!targetArg) {
    const report = inspectParallelWorkState({ repoRoot, fetchRemote: false });
    if (report.activeRemoteBranches.length === 0) {
      process.stdout.write('[branch:pull] 이어받을 미병합 원격 브랜치가 없습니다.\n');
      return;
    }
    process.stdout.write('[branch:pull] 이어받을 수 있는 원격 브랜치 목록:\n');
    for (const branch of report.activeRemoteBranches) {
      const shortName = branch.ref.replace(/^origin\//, '');
      process.stdout.write(
        `  - ${shortName} (+${branch.unmergedCommits}커밋, 파일 ${branch.files.length}개)\n`,
      );
    }
    process.stdout.write(
      '\n이어서 작업하려면: npm run branch:pull -- <브랜치명>\n',
    );
    return;
  }

  const branchName = targetArg.replace(/^origin\//, '');
  const remoteRef = `origin/${branchName}`;
  const verifyRemote = tryRunGit(['rev-parse', '--verify', remoteRef], repoRoot);
  if (!verifyRemote.ok) {
    process.stderr.write(`[branch:pull] 원격 브랜치 ${remoteRef}를 찾을 수 없습니다.\n`);
    process.exit(1);
  }

  const dirty = runGit(['status', '--porcelain'], repoRoot);
  if (dirty) {
    process.stderr.write(
      '[branch:pull] 커밋되지 않은 로컬 변경 사항이 있습니다. 먼저 커밋하거나 stash한 뒤 실행하세요.\n',
    );
    process.exit(1);
  }

  const hasLocal = tryRunGit(['rev-parse', '--verify', `refs/heads/${branchName}`], repoRoot).ok;
  if (hasLocal) {
    runGit(['switch', branchName], repoRoot);
    const pullRes = tryRunGit(['pull', '--ff-only', 'origin', branchName], repoRoot);
    if (!pullRes.ok) {
      process.stderr.write(
        `[branch:pull] fast-forward 병합 실패 (${pullRes.stderr}). 로컬과 원격 커밋이 갈라져 있습니다 — git pull --rebase origin ${branchName}로 정리하세요.\n`,
      );
      process.exit(1);
    }
  } else {
    runGit(['switch', '-c', branchName, '--track', remoteRef], repoRoot);
  }

  process.stdout.write(`[branch:pull] 원격 브랜치 ${remoteRef}를 로컬(${branchName})로 이어받았습니다.\n\n`);
  const report = inspectParallelWorkState({ repoRoot, fetchRemote: false });
  process.stdout.write(`${formatParallelWorkReport(report)}\n`);
}

function handleStartMode(rawArgs, repoRoot) {
  const fromHead = rawArgs.includes('--from-head');
  const parsed = normalizeBranchNameInput(rawArgs);
  if (!parsed.ok) {
    process.stderr.write(`[branch:start] ${parsed.error}\n`);
    process.exit(1);
  }

  const { branchName, prefix } = parsed;
  const existingLocal = tryRunGit(['rev-parse', '--verify', `refs/heads/${branchName}`], repoRoot);
  if (existingLocal.ok) {
    process.stderr.write(
      `[branch:start] 이미 존재하는 로컬 브랜치입니다: ${branchName} (git switch ${branchName}로 이동하세요)\n`,
    );
    process.exit(1);
  }

  const dirty = runGit(['status', '--porcelain'], repoRoot);
  if (dirty && !fromHead) {
    process.stderr.write(
      '[branch:start] 커밋되지 않은 변경 사항이 있습니다. 변경분을 현재 상태로 새 브랜치에 옮기려면 --from-head 옵션을 붙여 실행하세요.\n',
    );
    process.exit(1);
  }

  const fetchRes = tryRunGit(['fetch', 'origin', '--prune', '--no-tags'], repoRoot);
  if (!fetchRes.ok) {
    process.stderr.write(
      `[branch:start 경고] origin fetch 실패 — 현재 로컬 기준으로 분기합니다 (${fetchRes.stderr})\n`,
    );
  }

  if (fromHead || !tryRunGit(['rev-parse', '--verify', 'origin/main'], repoRoot).ok) {
    runGit(['switch', '-c', branchName], repoRoot);
  } else {
    runGit(['switch', '-c', branchName, 'origin/main'], repoRoot);
  }

  process.stdout.write(`[branch:start] 새 작업 브랜치를 생성했습니다: ${branchName}\n`);

  const report = inspectParallelWorkState({ repoRoot, fetchRemote: false });
  if (prefix === 'db') {
    const dbBranches = report.activeRemoteBranches.filter((b) => Boolean(b.zones['d1-migrations']));
    if (dbBranches.length > 0) {
      process.stderr.write(
        `\n[주의] 이미 D1 마이그레이션을 수정 중인 원격 브랜치가 있습니다: ${dbBranches.map((b) => b.ref).join(', ')}\n` +
          '원칙 #3에 따라 먼저 해당 브랜치를 main에 합치고 원격 D1 반영을 끝낸 뒤 진행하세요.\n',
      );
    } else {
      process.stdout.write(
        `[D1 안내] 다음 마이그레이션 번호는 ${report.migrationValidation.nextPrefix}입니다.\n`,
      );
    }
  }

  process.stdout.write(`\n${formatParallelWorkReport(report)}\n`);
}

function main() {
  const args = process.argv.slice(2);
  const modeIdx = args.indexOf('--mode');
  const mode = modeIdx !== -1 ? args[modeIdx + 1] : 'start';
  const filteredArgs =
    modeIdx !== -1 ? args.filter((_, i) => i !== modeIdx && i !== modeIdx + 1) : args;

  if (mode === 'pull') {
    handlePullMode(filteredArgs, DEFAULT_REPO_ROOT);
  } else {
    handleStartMode(filteredArgs, DEFAULT_REPO_ROOT);
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  main();
}
