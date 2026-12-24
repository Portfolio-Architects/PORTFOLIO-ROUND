import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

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

main();
