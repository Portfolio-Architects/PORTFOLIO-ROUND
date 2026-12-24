import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkCommandSafety,
  checkConfirmPath,
  checkSecretPath,
  normalizeRepoRelativePath,
  scanContentViolations,
} from './guard-rules.mjs';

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

export function evaluatePreToolUse(payload, repoRoot = DEFAULT_REPO_ROOT) {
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
    const cmdRule = checkCommandSafety(commandLine);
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
