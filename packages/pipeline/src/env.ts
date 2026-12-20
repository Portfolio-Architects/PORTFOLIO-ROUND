import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const FORBIDDEN_ENV_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Resolves the monorepo root directory from packages/pipeline/{src|dist}/env.{ts|js}.
 */
export function resolveWorkspaceRoot(): string {
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(thisDir, '../../..');
}

/**
 * Parses a standard .env file into key/value pairs.
 * Supports comments, blank lines, optional `export` prefix, single/double quotes
 * (including trailing `#` comments after closing quotes), escapes, BOM, and CRLF.
 */
function parseEnvValue(rawVal: string): string {
  if (!rawVal) return '';

  if (rawVal.startsWith('"')) {
    let out = '';
    let i = 1;
    while (i < rawVal.length) {
      const ch = rawVal[i]!;
      if (ch === '\\' && i + 1 < rawVal.length) {
        const next = rawVal[i + 1]!;
        if (next === 'n') out += '\n';
        else if (next === 'r') out += '\r';
        else if (next === 't') out += '\t';
        else if (next === '"' || next === '\\') out += next;
        else out += `\\${next}`;
        i += 2;
        continue;
      }
      if (ch === '"') {
        const rest = rawVal.slice(i + 1).trim();
        if (!rest || rest.startsWith('#')) {
          return out;
        }
        break;
      }
      out += ch;
      i += 1;
    }
  } else if (rawVal.startsWith("'")) {
    const closeIdx = rawVal.indexOf("'", 1);
    if (closeIdx > 0) {
      const rest = rawVal.slice(closeIdx + 1).trim();
      if (!rest || rest.startsWith('#')) {
        return rawVal.slice(1, closeIdx);
      }
    }
  }

  // Unquoted value: strip inline comment only when preceded by whitespace (keeps URLs / # colors intact)
  const commentMatch = /\s+#.*$/.exec(rawVal);
  if (commentMatch) {
    return rawVal.slice(0, commentMatch.index).trimEnd();
  }
  return rawVal;
}

export function parseEnvFileContent(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (typeof content !== 'string' || !content) return result;
  const normalized = content.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r\n?|\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const withoutExport = trimmed.replace(/^export\s+/, '');

    const eqIdx = withoutExport.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = withoutExport.slice(0, eqIdx).trim();
    if (!ENV_KEY_PATTERN.test(key) || FORBIDDEN_ENV_KEYS.has(key)) continue;

    const rawVal = withoutExport.slice(eqIdx + 1).trim();
    result[key] = parseEnvValue(rawVal);
  }

  return result;
}

export interface LoadRootEnvOptions {
  envPath?: string;
  targetEnv?: NodeJS.ProcessEnv;
  override?: boolean;
}

export interface LoadRootEnvResult {
  loaded: boolean;
  filePath: string | null;
  keysLoaded: string[];
}

/**
 * Loads the monorepo root `.env` file if it exists, preserving any already-defined
 * keys in `process.env` so CI / shell environment overrides always take precedence.
 */
export function loadRootEnv(options: LoadRootEnvOptions = {}): LoadRootEnvResult {
  const targetEnv = options.targetEnv ?? process.env;
  const override = options.override ?? false;
  const envFileOverride = targetEnv.PIPELINE_ENV_FILE?.trim();
  const filePath =
    options.envPath ??
    (envFileOverride ? path.resolve(envFileOverride) : path.join(resolveWorkspaceRoot(), '.env'));

  if (filePath.includes('\0') || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return { loaded: false, filePath: null, keysLoaded: [] };
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const parsed = parseEnvFileContent(content);
  const keysLoaded: string[] = [];

  for (const [key, value] of Object.entries(parsed)) {
    if (override || targetEnv[key] === undefined) {
      targetEnv[key] = value;
      keysLoaded.push(key);
    }
  }

  return { loaded: true, filePath, keysLoaded };
}

function safeRealpath(filePath: string): string {
  const resolved = path.resolve(filePath);
  try {
    return fs.realpathSync(resolved);
  } catch {
    return resolved;
  }
}

/**
 * Reliable ESM main-module check across Windows/POSIX paths, symlinks, and tsx/node execution.
 */
export function isDirectCliExecution(importMetaUrl: string, argv1 = process.argv[1]): boolean {
  if (typeof importMetaUrl !== 'string' || typeof argv1 !== 'string' || !argv1) return false;
  try {
    const resolvedArg = safeRealpath(argv1);
    const resolvedMeta = safeRealpath(fileURLToPath(importMetaUrl));
    if (resolvedArg.toLowerCase() === resolvedMeta.toLowerCase()) {
      return true;
    }
    // Support invoking without extension (e.g. `tsx src/run-pipeline`)
    const metaWithoutExt = resolvedMeta.replace(/\.[cm]?[jt]s$/i, '');
    return resolvedArg.toLowerCase() === metaWithoutExt.toLowerCase();
  } catch {
    return false;
  }
}
