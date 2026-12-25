import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { evaluatePreToolUse } from '../../../scripts/hooks/agent-guard.mjs';
import { runPrePushParallelGuard } from '../../../scripts/hooks/git-pre-push.mjs';
import {
  classifyWorkZone,
  detectWorkEnvironment,
  inspectParallelWorkState,
  validateMigrationFileList,
} from '../../../scripts/hooks/parallel-work-guard.mjs';
import { normalizeBranchNameInput } from '../../../scripts/hooks/start-work-branch.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function createDualCloneFixture(): { originDir: string; localDir: string; remoteDir: string } {
  const root = createTempDir('round-parallel-git-');
  const originDir = path.join(root, 'origin.git');
  const localDir = path.join(root, 'local');
  const remoteDir = path.join(root, 'remote');

  fs.mkdirSync(originDir, { recursive: true });
  git(originDir, ['init', '--bare', '--initial-branch=main']);

  fs.mkdirSync(localDir, { recursive: true });
  git(localDir, ['init', '--initial-branch=main']);
  git(localDir, ['config', 'user.email', 'test@roundfolio.net']);
  git(localDir, ['config', 'user.name', 'Round Test']);
  git(localDir, ['remote', 'add', 'origin', originDir]);

  fs.mkdirSync(path.join(localDir, 'apps', 'web', 'migrations'), { recursive: true });
  fs.mkdirSync(path.join(localDir, 'apps', 'web', 'src'), { recursive: true });
  fs.mkdirSync(path.join(localDir, 'editorial'), { recursive: true });
  fs.writeFileSync(
    path.join(localDir, 'apps', 'web', 'migrations', '0001_initial.sql'),
    'CREATE TABLE items (id INTEGER PRIMARY KEY);\n',
    'utf-8',
  );
  fs.writeFileSync(path.join(localDir, 'apps', 'web', 'src', 'app.ts'), 'export const a = 1;\n', 'utf-8');
  fs.writeFileSync(path.join(localDir, 'editorial', 'note.md'), '# Note\n', 'utf-8');
  fs.writeFileSync(path.join(localDir, 'AGENTS.md'), '# Rules\n', 'utf-8');

  git(localDir, ['add', '.']);
  git(localDir, ['commit', '-m', 'chore: initial fixture']);
  git(localDir, ['push', '-u', 'origin', 'main']);

  git(root, ['clone', originDir, remoteDir]);
  git(remoteDir, ['config', 'user.email', 'remote@roundfolio.net']);
  git(remoteDir, ['config', 'user.name', 'Round Remote']);

  return { originDir, localDir, remoteDir };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('parallel work environment, zones, and branch naming', () => {
  it('detects remote vs local work environment reliably', () => {
    expect(detectWorkEnvironment({ ROUND_WORK_ENV: 'remote' })).toBe('remote');
    expect(detectWorkEnvironment({ ROUND_WORK_ENV: 'local', HOME: '/home/antigravity' })).toBe('local');
    expect(detectWorkEnvironment({ HOME: '/home/antigravity' })).toBe('remote');
    expect(detectWorkEnvironment({ ANTIGRAVITY_REMOTE: 'true' })).toBe('remote');
    expect(detectWorkEnvironment({ USER: 'ocs56', HOME: 'C:\\Users\\ocs56' })).toBe('local');
  });

  it('classifies repo paths into work zones cleanly', () => {
    expect(classifyWorkZone('apps/web/src/pages/index.astro')).toBe('code-app');
    expect(classifyWorkZone('packages/pipeline/src/index.ts')).toBe('code-app');
    expect(classifyWorkZone('editorial/taste-profile.json')).toBe('editorial-docs');
    expect(classifyWorkZone('AGENTS.md')).toBe('editorial-docs');
    expect(classifyWorkZone('apps/web/migrations/0019_sample.sql')).toBe('d1-migrations');
    expect(classifyWorkZone('scripts/hooks/agent-guard.mjs')).toBe('infra-config');
  });

  it('validates sequential D1 migration numbering and catches duplicates', () => {
    const valid = validateMigrationFileList(['0001_initial.sql', '0002_defaults.sql']);
    expect(valid.ok).toBe(true);
    expect(valid.nextPrefix).toBe('0003');

    const dup = validateMigrationFileList(['0001_initial.sql', '0002_a.sql', '0002_b.sql']);
    expect(dup.ok).toBe(false);
    expect(dup.issues.some((m) => m.includes('중복 마이그레이션 번호 0002'))).toBe(true);

    const gap = validateMigrationFileList(['0001_initial.sql', '0003_jump.sql']);
    expect(gap.ok).toBe(false);
    expect(gap.issues.some((m) => m.includes('비연속 마이그레이션 번호'))).toBe(true);
  });

  it('normalizes branch:start arguments and rejects invalid prefixes', () => {
    expect(normalizeBranchNameInput(['feat', 'card-cleanup'])).toEqual({
      ok: true,
      prefix: 'feat',
      slug: 'card-cleanup',
      branchName: 'feat/card-cleanup',
    });
    expect(normalizeBranchNameInput(['editorial/nvidia-q4'])).toEqual({
      ok: true,
      prefix: 'editorial',
      slug: 'nvidia-q4',
      branchName: 'editorial/nvidia-q4',
    });
    expect(normalizeBranchNameInput(['quick-fix'])).toEqual({
      ok: true,
      prefix: 'feat',
      slug: 'quick-fix',
      branchName: 'feat/quick-fix',
    });

    const bad = normalizeBranchNameInput(['main/illegal']);
    expect(bad.ok).toBe(false);
  });
});

describe('agent-guard remote D1, migration collision, and remote main push rules', () => {
  it('asks confirmation before remote D1 writes while allowing read-only and local D1 commands', () => {
    const migApply = evaluatePreToolUse(
      {
        toolCall: {
          name: 'run_command',
          args: { CommandLine: 'npx wrangler d1 migrations apply second-order-db --remote' },
        },
      },
      REPO_ROOT,
      { ROUND_WORK_ENV: 'local' },
    );
    expect(migApply.decision).toBe('ask');
    expect(migApply.reason).toContain('confirm-remote-d1-write');

    const fileWrite = evaluatePreToolUse(
      {
        toolCall: {
          name: 'run_command',
          args: { CommandLine: 'wrangler d1 execute second-order-db --remote --file=./patch.sql' },
        },
      },
      REPO_ROOT,
      { ROUND_WORK_ENV: 'local' },
    );
    expect(fileWrite.decision).toBe('ask');

    const updateWithListWord = evaluatePreToolUse(
      {
        toolCall: {
          name: 'run_command',
          args: {
            CommandLine:
              'wrangler d1 execute second-order-db --remote --command "UPDATE lists SET title=\'list\'"',
          },
        },
      },
      REPO_ROOT,
      { ROUND_WORK_ENV: 'local' },
    );
    expect(updateWithListWord.decision).toBe('ask');

    const readSelect = evaluatePreToolUse(
      {
        toolCall: {
          name: 'run_command',
          args: {
            CommandLine:
              'npx wrangler d1 execute second-order-db --remote --command "SELECT COUNT(*) FROM briefings"',
          },
        },
      },
      REPO_ROOT,
      { ROUND_WORK_ENV: 'local' },
    );
    expect(readSelect).toEqual({});

    const localApply = evaluatePreToolUse(
      {
        toolCall: {
          name: 'run_command',
          args: { CommandLine: 'npx wrangler d1 migrations apply second-order-db --local' },
        },
      },
      REPO_ROOT,
      { ROUND_WORK_ENV: 'local' },
    );
    expect(localApply).toEqual({});
  });

  it('asks before direct main push in Remote while allowing feature branches and local main push', () => {
    const remoteMain = evaluatePreToolUse(
      {
        toolCall: { name: 'run_command', args: { CommandLine: 'git push origin main' } },
      },
      REPO_ROOT,
      { ROUND_WORK_ENV: 'remote' },
    );
    expect(remoteMain.decision).toBe('ask');
    expect(remoteMain.reason).toContain('remote-direct-main-push');

    const remoteFeature = evaluatePreToolUse(
      {
        toolCall: { name: 'run_command', args: { CommandLine: 'git push -u origin feat/new-ui' } },
      },
      REPO_ROOT,
      { ROUND_WORK_ENV: 'remote' },
    );
    expect(remoteFeature).toEqual({});

    const localMain = evaluatePreToolUse(
      {
        toolCall: { name: 'run_command', args: { CommandLine: 'git push origin main' } },
      },
      REPO_ROOT,
      { ROUND_WORK_ENV: 'local' },
    );
    expect(localMain).toEqual({});
  });

  it('denies creating a duplicate D1 migration prefix or malformed migration filename', () => {
    const dupRes = evaluatePreToolUse(
      {
        toolCall: {
          name: 'write_file',
          args: {
            Path: path.join(REPO_ROOT, 'apps', 'web', 'migrations', '0018_duplicate_test.sql'),
            Content: 'SELECT 1;\n',
          },
        },
      },
      REPO_ROOT,
      { ROUND_WORK_ENV: 'local' },
    );
    expect(dupRes.decision).toBe('deny');
    expect(dupRes.reason).toContain('duplicate-migration-prefix');

    const badNameRes = evaluatePreToolUse(
      {
        toolCall: {
          name: 'write_file',
          args: {
            Path: path.join(REPO_ROOT, 'apps', 'web', 'migrations', 'bad-migration.sql'),
            Content: 'SELECT 1;\n',
          },
        },
      },
      REPO_ROOT,
      { ROUND_WORK_ENV: 'local' },
    );
    expect(badNameRes.decision).toBe('deny');
    expect(badNameRes.reason).toContain('invalid-migration-filename');
  });
});

describe('dual-clone parallel work detection and pre-push guard', () => {
  it('passes cleanly when local and remote edit separate zones without overlap', () => {
    const { localDir, remoteDir } = createDualCloneFixture();

    git(remoteDir, ['switch', '-c', 'editorial/new-article']);
    fs.writeFileSync(path.join(remoteDir, 'editorial', 'note.md'), '# Updated in Remote\n', 'utf-8');
    git(remoteDir, ['add', '.']);
    git(remoteDir, ['commit', '-m', 'docs: update editorial note']);
    git(remoteDir, ['push', '-u', 'origin', 'editorial/new-article']);

    fs.writeFileSync(path.join(localDir, 'apps', 'web', 'src', 'app.ts'), 'export const a = 2;\n', 'utf-8');

    const report = inspectParallelWorkState({
      repoRoot: localDir,
      env: { ROUND_WORK_ENV: 'local' },
      fetchRemote: true,
    });

    expect(report.blockingIssues).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(report.activeRemoteBranches).toHaveLength(1);
    expect(report.activeRemoteBranches[0]?.overlappingFiles).toEqual([]);
    expect(report.activeRemoteBranches[0]?.overlappingZones).toEqual([]);
  });

  it('warns on overlapping shared files and blocks colliding D1 migration prefixes', () => {
    const { localDir, remoteDir } = createDualCloneFixture();

    git(remoteDir, ['switch', '-c', 'db/remote-schema']);
    fs.writeFileSync(
      path.join(remoteDir, 'apps', 'web', 'migrations', '0002_remote_table.sql'),
      'CREATE TABLE remote_t (id INTEGER PRIMARY KEY);\n',
      'utf-8',
    );
    fs.writeFileSync(path.join(remoteDir, 'AGENTS.md'), '# Rules Remote\n', 'utf-8');
    git(remoteDir, ['add', '.']);
    git(remoteDir, ['commit', '-m', 'db: add 0002 migration in remote']);
    git(remoteDir, ['push', '-u', 'origin', 'db/remote-schema']);

    fs.writeFileSync(
      path.join(localDir, 'apps', 'web', 'migrations', '0002_local_table.sql'),
      'CREATE TABLE local_t (id INTEGER PRIMARY KEY);\n',
      'utf-8',
    );
    fs.writeFileSync(path.join(localDir, 'AGENTS.md'), '# Rules Local\n', 'utf-8');

    const guard = runPrePushParallelGuard({
      repoRoot: localDir,
      env: { ROUND_WORK_ENV: 'local' },
      fetchRemote: true,
      stdinText: 'refs/heads/main 1111 refs/heads/main 0000\n',
    });

    expect(guard.ok).toBe(false);
    expect(guard.errors.some((e) => e.includes('[migration-collision]'))).toBe(true);
    expect(guard.warnings.some((w) => w.includes('[file-overlap]') && w.includes('AGENTS.md'))).toBe(
      true,
    );
  });

  it('blocks direct main push from Remote and blocks behind-origin-main pushes', () => {
    const { localDir, remoteDir } = createDualCloneFixture();

    // 1) Remote trying to push directly to main -> blocked unless override env set
    const remoteBlocked = runPrePushParallelGuard({
      repoRoot: remoteDir,
      env: { ROUND_WORK_ENV: 'remote' },
      fetchRemote: true,
      stdinText: 'refs/heads/main 1111 refs/heads/main 0000\n',
    });
    expect(remoteBlocked.ok).toBe(false);
    expect(remoteBlocked.errors.some((e) => e.includes('[remote-direct-main-push]'))).toBe(true);

    const remoteOverride = runPrePushParallelGuard({
      repoRoot: remoteDir,
      env: { ROUND_WORK_ENV: 'remote', ROUND_ALLOW_REMOTE_MAIN_PUSH: '1' },
      fetchRemote: true,
      stdinText: 'refs/heads/main 1111 refs/heads/main 0000\n',
    });
    expect(remoteOverride.ok).toBe(true);

    // 2) Remote advances origin/main -> Local behind origin/main push is blocked
    fs.writeFileSync(path.join(remoteDir, 'editorial', 'note.md'), '# Main updated\n', 'utf-8');
    git(remoteDir, ['add', '.']);
    git(remoteDir, ['commit', '-m', 'docs: advance main']);
    git(remoteDir, ['push', 'origin', 'main']);

    const localBehind = runPrePushParallelGuard({
      repoRoot: localDir,
      env: { ROUND_WORK_ENV: 'local' },
      fetchRemote: true,
      stdinText: 'refs/heads/main 1111 refs/heads/main 0000\n',
    });
    expect(localBehind.ok).toBe(false);
    expect(localBehind.errors.some((e) => e.includes('[behind-origin-main]'))).toBe(true);
  });
});
