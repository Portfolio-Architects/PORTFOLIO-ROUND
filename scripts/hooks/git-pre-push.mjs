import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectParallelWorkState } from './parallel-work-guard.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

export function parsePrePushRefs(stdinText) {
  if (typeof stdinText !== 'string' || !stdinText.trim()) return [];
  const entries = [];
  for (const rawLine of stdinText.split(/\r\n?|\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 4) continue;
    entries.push({
      localRef: parts[0],
      localSha: parts[1],
      remoteRef: parts[2],
      remoteSha: parts[3],
    });
  }
  return entries;
}

export function runPrePushParallelGuard(options = {}) {
  const repoRoot = options.repoRoot ?? REPO_ROOT;
  const env = options.env ?? process.env;
  const stdinText = options.stdinText ?? '';
  const fetchRemote =
    options.fetchRemote !== undefined
      ? Boolean(options.fetchRemote)
      : env.ROUND_OFFLINE_PREPUSH !== '1';

  const pushedRefs = parsePrePushRefs(stdinText);
  const report = inspectParallelWorkState({
    repoRoot,
    env,
    fetchRemote,
  });

  const pushingMain =
    pushedRefs.length > 0
      ? pushedRefs.some(
          (entry) =>
            entry.remoteRef === 'refs/heads/main' || entry.localRef === 'refs/heads/main',
        )
      : report.currentBranch === 'main';

  const errors = [];
  const warnings = [];

  if (
    report.workEnv === 'remote' &&
    pushingMain &&
    env.ROUND_ALLOW_REMOTE_MAIN_PUSH !== '1'
  ) {
    errors.push(
      '[remote-direct-main-push] Remote 환경에서는 main 직접 푸시가 차단되어 있습니다. ' +
        '"git switch -c feat/<주제> && git push -u origin HEAD"로 PR을 생성하거나, 긴급 시 ROUND_ALLOW_REMOTE_MAIN_PUSH=1을 명시하세요.',
    );
  }

  if (pushingMain && report.behindCount > 0 && report.baseRef) {
    errors.push(
      `[behind-origin-main] 원격 ${report.baseRef}에 새 커밋 ${report.behindCount}건이 있습니다. ` +
        '먼저 "git pull --rebase origin main"으로 동기화한 뒤 푸시하세요.',
    );
  }

  for (const issue of report.blockingIssues) {
    errors.push(issue);
  }

  if (report.fetchWarning) {
    warnings.push(report.fetchWarning);
  }

  for (const warn of report.warnings) {
    if (warn.startsWith('[behind-main]') && pushingMain) continue;
    if (warn.startsWith('[remote-on-main]') && pushingMain) continue;
    warnings.push(warn);
  }

  return {
    ok: errors.length === 0,
    pushingMain,
    errors,
    warnings,
    report,
  };
}

function readPipedStdin() {
  if (process.stdin.isTTY) return '';
  try {
    return fs.readFileSync(0, 'utf-8');
  } catch {
    return '';
  }
}

function runNpmScript(scriptName) {
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(npmCmd, ['run', scriptName], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  return result.status === 0;
}

function main() {
  if (process.env.ROUND_SKIP_PREPUSH === '1') {
    process.stderr.write(
      '[pre-push 경고] ROUND_SKIP_PREPUSH=1 설정으로 로컬 pre-push 검증을 건너뜁니다.\n',
    );
    return;
  }

  const stdinText = readPipedStdin();
  const guard = runPrePushParallelGuard({
    repoRoot: REPO_ROOT,
    env: process.env,
    stdinText,
  });

  for (const warn of guard.warnings) {
    process.stderr.write(`[pre-push 경고] ${warn}\n`);
  }

  if (!guard.ok) {
    process.stderr.write('\n[pre-push] 병행 작업 안전 가드에 의해 푸시가 차단되었습니다:\n');
    for (const err of guard.errors) {
      process.stderr.write(`  - ${err}\n`);
    }
    process.exit(1);
  }

  process.stdout.write('[pre-push] typecheck 및 단위 테스트 검증을 시작합니다...\n');

  if (!runNpmScript('check:writing-kit')) {
    process.stderr.write('[pre-push] check:writing-kit 실패로 푸시를 중단합니다.\n');
    process.exit(1);
  }

  if (!runNpmScript('typecheck')) {
    process.stderr.write('[pre-push] typecheck 실패로 푸시를 중단합니다.\n');
    process.exit(1);
  }

  if (!runNpmScript('test')) {
    process.stderr.write('[pre-push] 단위 테스트 실패로 푸시를 중단합니다.\n');
    process.exit(1);
  }

  process.stdout.write('[pre-push] 모든 로컬 검증을 통과했습니다.\n');
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  main();
}
