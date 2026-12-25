import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const AGENT_GUARD_SCRIPT = path.join(REPO_ROOT, 'scripts', 'hooks', 'agent-guard.mjs');
const WRITING_KIT_SCRIPT = path.join(REPO_ROOT, 'scripts', 'hooks', 'check-writing-kit-sync.mjs');

interface HookDecisionOutput {
  decision?: 'allow' | 'deny' | 'ask' | 'force_ask';
  reason?: string;
}

function runAgentGuard(payload: Record<string, unknown>): HookDecisionOutput {
  const stdout = execFileSync(process.execPath, [AGENT_GUARD_SCRIPT], {
    cwd: path.join(REPO_ROOT, '.agents'),
    input: JSON.stringify({
      workspacePaths: [REPO_ROOT],
      cwd: REPO_ROOT,
      hookEventName: 'PreToolUse',
      ...payload,
    }),
    encoding: 'utf-8',
  });
  return JSON.parse(stdout.trim()) as HookDecisionOutput;
}

const tempDirs: string[] = [];

function createTempRepoFixture(options: {
  kitUpdatedAt: string;
  opUpdatedAt: string;
  kitAgentsBody?: string;
  choiceLog?: unknown[];
}): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'round-kit-test-'));
  tempDirs.push(dir);

  const kitDir = path.join(dir, 'docs', 'writing-kit');
  const edDir = path.join(dir, 'editorial');
  fs.mkdirSync(kitDir, { recursive: true });
  fs.mkdirSync(edDir, { recursive: true });

  fs.writeFileSync(path.join(kitDir, 'README.md'), '# Starter Pack\n', 'utf-8');
  fs.writeFileSync(
    path.join(kitDir, 'AGENTS.md'),
    options.kitAgentsBody ?? '# 한국어 글쓰기 규칙\n',
    'utf-8',
  );
  fs.writeFileSync(path.join(kitDir, 'single-prompt.md'), '# Single Prompt\n', 'utf-8');
  fs.writeFileSync(
    path.join(kitDir, 'taste-profile.json'),
    JSON.stringify(
      {
        version: 1,
        updatedAt: options.kitUpdatedAt,
        promotionThreshold: 2,
        confirmedRules: [
          {
            id: 'rule-sample',
            axis: 'style',
            rule: '샘플 규칙',
            evidenceCount: 2,
            promotedAt: options.kitUpdatedAt,
            userConfirmed: true,
          },
        ],
        activeHypotheses: [],
        choiceLog: options.choiceLog ?? [],
      },
      null,
      2,
    ),
    'utf-8',
  );

  fs.writeFileSync(
    path.join(edDir, 'taste-profile.json'),
    JSON.stringify(
      {
        version: 1,
        updatedAt: options.opUpdatedAt,
        promotionThreshold: 2,
        confirmedRules: [],
        activeHypotheses: [],
        choiceLog: [],
      },
      null,
      2,
    ),
    'utf-8',
  );

  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Antigravity PreToolUse agent-guard hook', () => {
  it('denies editing or writing secret files (.env, .dev.vars, .secrets)', () => {
    const envRes = runAgentGuard({
      toolCall: {
        name: 'edit_file',
        args: { Path: path.join(REPO_ROOT, '.env'), Replacement: 'GEMINI_API_KEY=abc' },
      },
    });
    expect(envRes.decision).toBe('deny');
    expect(envRes.reason).toContain('secret-env-file');

    const secretsRes = runAgentGuard({
      toolCall: {
        name: 'write_file',
        args: {
          Path: path.join(REPO_ROOT, '.secrets', 'token.json'),
          Content: '{"token":"x"}',
        },
      },
    });
    expect(secretsRes.decision).toBe('deny');
    expect(secretsRes.reason).toContain('secret-directory');
  });

  it('allows editing .env.example safely', () => {
    const res = runAgentGuard({
      toolCall: {
        name: 'edit_file',
        args: { Path: path.join(REPO_ROOT, '.env.example'), Replacement: 'PUBLIC_SITE_URL=' },
      },
    });
    expect(res).toEqual({});
  });

  it('denies type/lint suppressions, glassmorphism, and AI slop callouts in app source', () => {
    const tsIgnoreSnippet = `${'/'.repeat(2)} @ts-ignore\nconst x = 1;`;
    const suppressionRes = runAgentGuard({
      toolCall: {
        name: 'edit_file',
        args: {
          Path: path.join(REPO_ROOT, 'apps', 'web', 'src', 'lib', 'sample.ts'),
          Replacement: tsIgnoreSnippet,
        },
      },
    });
    expect(suppressionRes.decision).toBe('deny');
    expect(suppressionRes.reason).toContain('no-type-lint-suppressions');

    const blurRes = runAgentGuard({
      toolCall: {
        name: 'edit_file',
        args: {
          Path: path.join(REPO_ROOT, 'apps', 'web', 'src', 'components', 'Card.tsx'),
          Replacement: '<div className="backdrop-blur-md">hi</div>',
        },
      },
    });
    expect(blurRes.decision).toBe('deny');
    expect(blurRes.reason).toContain('no-glassmorphism');

    const calloutRes = runAgentGuard({
      toolCall: {
        name: 'edit_file',
        args: {
          Path: path.join(REPO_ROOT, 'apps', 'web', 'src', 'components', 'Box.astro'),
          Replacement: '<aside class="rounded-lg bg-stone-100 border-l-[3px]">note</aside>',
        },
      },
    });
    expect(calloutRes.decision).toBe('deny');
    expect(calloutRes.reason).toContain('no-ai-slop-callout');
  });

  it('denies focused tests (.only) in regular test files', () => {
    const focusedSnippet = `${'it'}${'.only('}'focused test', () => {});`;
    const res = runAgentGuard({
      toolCall: {
        name: 'edit_file',
        args: {
          Path: path.join(REPO_ROOT, 'apps', 'web', 'tests', 'sample.test.ts'),
          Replacement: focusedSnippet,
        },
      },
    });
    expect(res.decision).toBe('deny');
    expect(res.reason).toContain('no-focused-tests');
  });

  it('asks for confirmation when editing app-engineering-budgets.json', () => {
    const res = runAgentGuard({
      toolCall: {
        name: 'edit_file',
        args: {
          Path: path.join(REPO_ROOT, 'editorial', 'app-engineering-budgets.json'),
          Replacement: '"maxOversizedFiles": 8',
        },
      },
    });
    expect(res.decision).toBe('ask');
    expect(res.reason).toContain('confirm-budget-edit');
  });

  it('blocks force push, --no-verify bypass, and staging .env via run_command', () => {
    const forcePush = runAgentGuard({
      toolCall: { name: 'run_command', args: { CommandLine: 'git push --force origin main' } },
    });
    expect(forcePush.decision).toBe('deny');
    expect(forcePush.reason).toContain('no-force-push');

    const noVerify = runAgentGuard({
      toolCall: { name: 'run_command', args: { CommandLine: 'git commit --no-verify -m "wip"' } },
    });
    expect(noVerify.decision).toBe('deny');
    expect(noVerify.reason).toContain('no-verify-bypass');

    const stageEnv = runAgentGuard({
      toolCall: { name: 'run_command', args: { CommandLine: 'git add .env' } },
    });
    expect(stageEnv.decision).toBe('deny');
    expect(stageEnv.reason).toContain('no-stage-secrets');

    const safeCmd = runAgentGuard({
      toolCall: { name: 'run_command', args: { CommandLine: 'npm test' } },
    });
    expect(safeCmd).toEqual({});
  });
});

describe('docs/writing-kit sync and drift guard', () => {
  it('passes against the live repository in strict mode', () => {
    const out = execFileSync(process.execPath, [WRITING_KIT_SCRIPT, '--strict'], {
      cwd: REPO_ROOT,
      encoding: 'utf-8',
    });
    expect(out).toContain('검증 통과');
  });

  it('fails when Round-specific domain terms leak into docs/writing-kit', () => {
    const fixture = createTempRepoFixture({
      kitUpdatedAt: '2026-12-24',
      opUpdatedAt: '2026-12-24',
      kitAgentsBody: '예시: 삼성전기 리포트는 roundfolio.net에 올린다.\n',
    });

    let failed = false;
    let stderr = '';
    try {
      execFileSync(process.execPath, [WRITING_KIT_SCRIPT, '--strict', '--repo-root', fixture], {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      failed = true;
      stderr = err && typeof err === 'object' && 'stderr' in err ? String(err.stderr) : '';
    }
    expect(failed).toBe(true);
    expect(stderr).toContain('라운드 전용 고유명사');
  });

  it('fails in strict mode when writing-kit lags behind operational profile by > 14 days', () => {
    const fixture = createTempRepoFixture({
      kitUpdatedAt: '2026-12-01',
      opUpdatedAt: '2026-12-24',
    });

    let failed = false;
    let stderr = '';
    try {
      execFileSync(process.execPath, [WRITING_KIT_SCRIPT, '--strict', '--repo-root', fixture], {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      failed = true;
      stderr = err && typeof err === 'object' && 'stderr' in err ? String(err.stderr) : '';
    }
    expect(failed).toBe(true);
    expect(stderr).toContain('23일 뒤처져 있습니다');
  });

  it('fails when starter-pack choiceLog is not empty', () => {
    const fixture = createTempRepoFixture({
      kitUpdatedAt: '2026-12-24',
      opUpdatedAt: '2026-12-24',
      choiceLog: [{ id: 'ch-1' }],
    });

    let failed = false;
    let stderr = '';
    try {
      execFileSync(process.execPath, [WRITING_KIT_SCRIPT, '--repo-root', fixture], {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      failed = true;
      stderr = err && typeof err === 'object' && 'stderr' in err ? String(err.stderr) : '';
    }
    expect(failed).toBe(true);
    expect(stderr).toContain('choiceLog는 빈 배열');
  });
});

describe('workspace hooks, skills, and incident log contracts', () => {
  it('has valid .agents/hooks.json pointing to existing agent-guard script', () => {
    const hooksPath = path.join(REPO_ROOT, '.agents', 'hooks.json');
    const parsed = JSON.parse(fs.readFileSync(hooksPath, 'utf-8')) as Record<string, unknown>;
    expect(parsed['round-safety-guard']).toBeDefined();
    expect(fs.existsSync(AGENT_GUARD_SCRIPT)).toBe(true);
  });

  it('has valid .agents/environment.json for Remote Agents bootstrap', () => {
    const envPath = path.join(REPO_ROOT, '.agents', 'environment.json');
    expect(fs.existsSync(envPath)).toBe(true);
    const parsed = JSON.parse(fs.readFileSync(envPath, 'utf-8')) as Record<string, unknown>;
    expect(typeof parsed.install).toBe('string');
    expect(String(parsed.install)).toContain('npm ci');
    expect(String(parsed.install)).toContain('hooks:install');
  });

  it('has all expected workspace domain skills with valid YAML frontmatter', () => {
    const expectedSkills = [
      'deploy-round-pages',
      'round-research-editorial',
      'round-d1-content-migration',
      'round-rsi-and-analytics',
    ];
    for (const skillName of expectedSkills) {
      const skillPath = path.join(REPO_ROOT, '.agents', 'skills', skillName, 'SKILL.md');
      expect(fs.existsSync(skillPath)).toBe(true);
      const text = fs.readFileSync(skillPath, 'utf-8');
      expect(text).toMatch(new RegExp(`^---\\r?\\nname:\\s*${skillName}\\r?\\ndescription:`));
    }
  });

  it('has docs/incidents SSOT files (README, TEMPLATE, LOG)', () => {
    for (const name of ['README.md', 'TEMPLATE.md', 'LOG.md']) {
      expect(fs.existsSync(path.join(REPO_ROOT, 'docs', 'incidents', name))).toBe(true);
    }
  });

  it('tracks .githooks/pre-commit and .githooks/pre-push as executable hooks on POSIX systems', () => {
    for (const hookName of ['pre-commit', 'pre-push']) {
      const hookPath = path.join(REPO_ROOT, '.githooks', hookName);
      expect(fs.existsSync(hookPath), `${hookName} exists`).toBe(true);
      if (process.platform !== 'win32') {
        const mode = fs.statSync(hookPath).mode;
        expect(mode & 0o111, `${hookName} must have +x executable bit`).not.toBe(0);
      }
    }
  });
});
