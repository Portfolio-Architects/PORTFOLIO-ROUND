import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkCommandSafety,
  checkConfirmPath,
  checkSecretPath,
  normalizeRepoRelativePath,
  scanContentViolations,
} from './guard-rules.mjs';
import {
  detectWorkEnvironment,
  findMigrationPrefixCollision,
} from './parallel-work-guard.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..', '..');

function collectEditedTextBlocks(toolName, args) {
  if (!args || typeof args !== 'object') return [];
  if (toolName === 'write_file') {
    return typeof args.Content === 'string' ? [args.Content] : [];
  }
  if (toolName === 'edit_file') {
    const blocks = [];
    if (typeof args.Replacement === 'string') {
      blocks.push(args.Replacement);
    }
    if (Array.isArray(args.Edits)) {
      for (const edit of args.Edits) {
        if (edit && typeof edit.Replacement === 'string') {
          blocks.push(edit.Replacement);
        }
      }
    }
    return blocks;
  }
  return [];
}

function readCurrentGitBranch(repoRoot) {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: repoRoot,
      encoding: 'utf-8',
      timeout: 3_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return '';
  }
}

export function evaluatePreToolUse(payload, repoRoot = DEFAULT_REPO_ROOT, env = process.env) {
  if (!payload || typeof payload !== 'object') return {};
  const toolCall = payload.toolCall;
  if (!toolCall || typeof toolCall !== 'object') return {};

  const toolName = typeof toolCall.name === 'string' ? toolCall.name : '';
  const args = toolCall.args && typeof toolCall.args === 'object' ? toolCall.args : {};

  if (toolName === 'write_file' || toolName === 'edit_file') {
    const rawPath = typeof args.Path === 'string' ? args.Path : '';
    const relPath = normalizeRepoRelativePath(rawPath, repoRoot);

    const secretRule = checkSecretPath(relPath);
    if (secretRule) {
      return {
        decision: 'deny',
        reason: `[${secretRule.id}] ${secretRule.message} (${relPath})`,
      };
    }

    const migrationCheck = findMigrationPrefixCollision(relPath, repoRoot);
    if (migrationCheck) {
      if (!migrationCheck.validFormat) {
        return {
          decision: 'deny',
          reason: `[invalid-migration-filename] D1 마이그레이션 파일명은 '${migrationCheck.nextPrefix}_snake_case.sql' 형식이어야 합니다 (${relPath}).`,
        };
      }
      if (migrationCheck.collidingFile) {
        return {
          decision: 'deny',
          reason: `[duplicate-migration-prefix] 마이그레이션 번호 ${migrationCheck.prefix}이 기존 파일(${migrationCheck.collidingFile})과 중복됩니다. 다음 번호(${migrationCheck.nextPrefix})를 사용하고 npm run sync:check로 원격 충돌을 확인하세요.`,
        };
      }
    }

    const blocks = collectEditedTextBlocks(toolName, args);
    for (const block of blocks) {
      const violations = scanContentViolations(relPath, block);
      if (violations.length > 0) {
        const first = violations[0];
        return {
          decision: 'deny',
          reason: `[${first.ruleId}] ${first.message} (${relPath})`,
        };
      }
    }

    const confirmRule = checkConfirmPath(relPath);
    if (confirmRule) {
      return {
        decision: 'ask',
        reason: `[${confirmRule.id}] ${confirmRule.message}`,
      };
    }

    return {};
  }

  if (toolName === 'run_command') {
    const commandLine = typeof args.CommandLine === 'string' ? args.CommandLine : '';
    const workEnv = detectWorkEnvironment(env);
    const currentBranch =
      workEnv === 'remote' && /\bgit\s+push\b/i.test(commandLine)
        ? readCurrentGitBranch(repoRoot)
        : '';
    const cmdRule = checkCommandSafety(commandLine, { workEnv, currentBranch });
    if (cmdRule) {
      return {
        decision: cmdRule.decision,
        reason: `[${cmdRule.id}] ${cmdRule.message}`,
      };
    }
    return {};
  }

  return {};
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf-8');
}

async function main() {
  const raw = await readStdin();
  if (!raw.trim()) {
    process.stdout.write('{}\n');
    return;
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    process.stdout.write('{}\n');
    return;
  }

  const workspaceRoot =
    Array.isArray(payload.workspacePaths) &&
    typeof payload.workspacePaths[0] === 'string' &&
    payload.workspacePaths[0].trim() !== ''
      ? payload.workspacePaths[0]
      : typeof payload.cwd === 'string' && payload.cwd.trim() !== ''
        ? payload.cwd
        : DEFAULT_REPO_ROOT;

  const result = evaluatePreToolUse(payload, workspaceRoot);
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  main().catch(() => {
    process.stdout.write('{}\n');
  });
}
