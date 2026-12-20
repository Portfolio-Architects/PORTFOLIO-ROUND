import { spawnSync } from 'node:child_process';
import { resolveRepoRoot } from '../budgets.js';
import type {
  CommandCheckResult,
  QualityGatesAudit,
  WorkspaceTestStats,
} from '../types.js';

export interface CommandExecOutput {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  error?: string;
}

export type CommandRunner = (
  command: string,
  args: string[],
  cwd: string,
  timeoutMs?: number,
) => CommandExecOutput;

const WORKSPACES = ['packages/shared', 'packages/pipeline', 'apps/web'] as const;

const ANSI_ESCAPE_REGEX = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[A-Za-z]`, 'g');

export function stripAnsi(input: string): string {
  if (typeof input !== 'string') return '';
  return input.replace(ANSI_ESCAPE_REGEX, '');
}

export function defaultCommandRunner(
  command: string,
  args: string[],
  cwd: string,
  timeoutMs = 240_000,
): CommandExecOutput {
  const start = Date.now();
  const safeTimeoutMs =
    Number.isFinite(timeoutMs) && timeoutMs > 0
      ? Math.min(3_600_000, Math.floor(timeoutMs))
      : 240_000;
  const isWin = process.platform === 'win32';
  const childEnv: NodeJS.ProcessEnv = { ...process.env };
  delete childEnv.FORCE_COLOR;
  childEnv.NO_COLOR = '1';
  const res = spawnSync(
    isWin ? 'cmd.exe' : command,
    isWin ? ['/c', command, ...args] : args,
    {
      cwd,
      encoding: 'utf-8',
      timeout: safeTimeoutMs,
      maxBuffer: 20 * 1024 * 1024,
      env: childEnv,
    },
  );
  const durationMs = Date.now() - start;
  return {
    exitCode: res.status,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? '',
    durationMs,
    ...(res.error ? { error: res.error.message } : {}),
  };
}

export function parseEslintSummary(
  rawOutput: string,
  exitCode: number | null,
): { errorCount: number; warningCount: number } {
  const clean = stripAnsi(rawOutput);
  // Matches eslint default summary: "✖ 5 problems (2 errors, 3 warnings)" — take the final summary
  const matches = [...clean.matchAll(/(\d+)\s+problems?\s*\((\d+)\s+errors?,\s*(\d+)\s+warnings?\)/gi)];
  const summaryMatch = matches[matches.length - 1];
  if (summaryMatch) {
    return {
      errorCount: Number.parseInt(summaryMatch[2] ?? '0', 10),
      warningCount: Number.parseInt(summaryMatch[3] ?? '0', 10),
    };
  }
  return {
    errorCount: exitCode === 0 ? 0 : 1,
    warningCount: 0,
  };
}

export function parseAstroCheckSummary(rawOutput: string): {
  errors: number;
  warnings: number;
  hints: number;
} {
  const clean = stripAnsi(rawOutput);
  const resultBlocks = [...clean.matchAll(/Result\s*\(\d+\s+files?\)\s*:/gi)];
  const lastBlock = resultBlocks[resultBlocks.length - 1];
  const scope = lastBlock && lastBlock.index !== undefined ? clean.slice(lastBlock.index) : clean;
  const errMatch = scope.match(/^\s*-\s*(\d+)\s+errors?\b/im);
  const warnMatch = scope.match(/^\s*-\s*(\d+)\s+warnings?\b/im);
  const hintMatch = scope.match(/^\s*-\s*(\d+)\s+hints?\b/im);
  return {
    errors: errMatch ? Number.parseInt(errMatch[1] ?? '0', 10) : 0,
    warnings: warnMatch ? Number.parseInt(warnMatch[1] ?? '0', 10) : 0,
    hints: hintMatch ? Number.parseInt(hintMatch[1] ?? '0', 10) : 0,
  };
}

export function extractAstroHintFiles(rawOutput: string): string[] {
  const clean = stripAnsi(rawOutput);
  const files = new Set<string>();
  for (const line of clean.split(/\r\n?|\n/)) {
    const m = line.match(
      /^\s*(src[/\\][^\s:]+\.(?:astro|tsx?|jsx?)):\d+:\d+\s*-\s*(?:warning|hint)\b/i,
    );
    if (m?.[1]) {
      files.add(`apps/web/${m[1].replace(/\\/g, '/')}`);
    }
  }
  return [...files].sort();
}

export function parseVitestSummary(rawOutput: string): {
  testFilesPassed: number;
  testFilesFailed: number;
  testsPassed: number;
  testsFailed: number;
  testsSkipped: number;
} {
  const clean = stripAnsi(rawOutput);
  const lines = clean.split(/\r\n?|\n/);
  const filesLine = [...lines].reverse().find((line) => /^\s*Test Files\s+/i.test(line));
  const testsLine = [...lines].reverse().find((line) => /^\s*Tests\s+/i.test(line));

  const readCount = (line: string | undefined, token: string): number => {
    if (!line) return 0;
    const m = line.match(new RegExp(`(\\d+)\\s+${token}`, 'i'));
    return m ? Number.parseInt(m[1] ?? '0', 10) : 0;
  };

  return {
    testFilesPassed: readCount(filesLine, 'passed'),
    testFilesFailed: readCount(filesLine, 'failed'),
    testsPassed: readCount(testsLine, 'passed'),
    testsFailed: readCount(testsLine, 'failed'),
    testsSkipped: readCount(testsLine, 'skipped') + readCount(testsLine, 'todo'),
  };
}

export function parsePlaywrightSummary(rawOutput: string): {
  testsPassed: number;
  testsFailed: number;
  testsSkipped: number;
} {
  const clean = stripAnsi(rawOutput);
  // Only match strictly anchored Playwright summary lines (e.g. "  18 passed (21.4s)", "  2 failed")
  // so test titles or assertion logs containing "1 failed" never corrupt pass/fail counts.
  const lines = clean.split(/\r\n?|\n/);
  let testsPassed = 0;
  let testsFailed = 0;
  let testsSkipped = 0;
  const seenLabels = new Set<string>();

  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i]!;
    const m = line.match(
      /^\s*(\d+)\s+(passed|failed|skipped|flaky|interrupted|timed out)\b(?:\s*\([^)]*\))?\s*$/i,
    );
    if (!m) continue;
    const count = Number.parseInt(m[1] ?? '0', 10);
    const label = (m[2] ?? '').toLowerCase();
    if (seenLabels.has(label)) continue;
    seenLabels.add(label);
    if (label === 'passed') testsPassed = count;
    else if (label === 'failed' || label === 'interrupted' || label === 'timed out') {
      testsFailed += count;
    } else if (label === 'skipped') testsSkipped = count;
  }

  return {
    testsPassed,
    testsFailed,
    testsSkipped,
  };
}

function cleanLogNoise(text: string): string {
  return stripAnsi(text)
    .split(/\r\n?|\n/)
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      if (/^\(node:\d+\)\s+(?:Warning|ExperimentalWarning):/i.test(trimmed)) return false;
      if (/^\(Use `node --trace-warnings/i.test(trimmed)) return false;
      if (/^npm error (?:Lifecycle script|code \d+|path |workspace |location |command failed|command )/i.test(trimmed)) {
        return false;
      }
      return true;
    })
    .join('\n')
    .trim();
}

function sliceTailUtf16Safe(input: string, maxChars: number): string {
  if (typeof input !== 'string') return '';
  if (!Number.isFinite(maxChars) || maxChars <= 0) return '';
  const limit = Math.floor(maxChars);
  if (input.length <= limit) return input;
  let start = input.length - limit;
  const firstCode = input.charCodeAt(start);
  // Avoid leaving an unpaired UTF-16 low surrogate at index 0
  if (firstCode >= 0xdc00 && firstCode <= 0xdfff) {
    start += 1;
  }
  return input.slice(start);
}

function makeExcerpt(stdout: string, stderr: string): string {
  const cleanOut = cleanLogNoise(stdout);
  const cleanErr = cleanLogNoise(stderr);
  if (!cleanOut && !cleanErr) {
    const rawFallback = stripAnsi(`${stdout}\n${stderr}`).trim();
    return rawFallback ? sliceTailUtf16Safe(rawFallback, 700) : 'No command output captured';
  }
  if (cleanOut && cleanErr) {
    return `${sliceTailUtf16Safe(cleanOut, 480)}\n${sliceTailUtf16Safe(cleanErr, 260)}`.trim();
  }
  return sliceTailUtf16Safe(cleanOut || cleanErr, 700);
}

export interface CollectQualityGatesOptions {
  repoRoot?: string;
  skipLint?: boolean;
  skipTypecheck?: boolean;
  skipBuild?: boolean;
  skipTests?: boolean;
  runE2e?: boolean;
  runner?: CommandRunner;
}

export function collectQualityGates(
  options: CollectQualityGatesOptions = {},
): QualityGatesAudit {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const run = options.runner ?? defaultCommandRunner;

  // 1. Lint
  let lint: QualityGatesAudit['lint'];
  if (options.skipLint) {
    lint = {
      id: 'lint',
      label: 'ESLint',
      command: 'npm run lint',
      status: 'skipped',
      durationMs: 0,
      exitCode: null,
      summary: 'Skipped by flag',
      errorCount: 0,
      warningCount: 0,
    };
  } else {
    const out = run('npm', ['run', 'lint'], repoRoot, 180_000);
    const parsed = parseEslintSummary(`${out.stdout}\n${out.stderr}`, out.exitCode);
    const passed = out.exitCode === 0;
    lint = {
      id: 'lint',
      label: 'ESLint',
      command: 'npm run lint',
      status: passed ? 'passed' : 'failed',
      durationMs: out.durationMs,
      exitCode: out.exitCode,
      summary: passed
        ? `0 errors, ${parsed.warningCount} warnings`
        : `${parsed.errorCount} errors, ${parsed.warningCount} warnings`,
      errorCount: parsed.errorCount,
      warningCount: parsed.warningCount,
      ...(!passed ? { errorExcerpt: out.error ?? makeExcerpt(out.stdout, out.stderr) } : {}),
    };
  }

  // 2. Build (per workspace in dependency order — must run before downstream typecheck so
  //    packages/shared/dist/*.d.ts declarations exist on fresh CI checkouts)
  let build: QualityGatesAudit['build'];
  if (options.skipBuild) {
    build = {
      status: 'skipped',
      durationMs: 0,
      workspaces: WORKSPACES.map((ws) => ({
        id: `build:${ws}`,
        label: ws,
        command: `npm run build --workspace=${ws}`,
        status: 'skipped',
        durationMs: 0,
        exitCode: null,
        summary: 'Skipped by flag',
      })),
    };
  } else {
    const wsResults: CommandCheckResult[] = [];
    let totalDuration = 0;
    for (const ws of WORKSPACES) {
      const out = run('npm', ['run', 'build', `--workspace=${ws}`], repoRoot, 240_000);
      totalDuration += out.durationMs;
      const passed = out.exitCode === 0;
      wsResults.push({
        id: `build:${ws}`,
        label: ws,
        command: `npm run build --workspace=${ws}`,
        status: passed ? 'passed' : 'failed',
        durationMs: out.durationMs,
        exitCode: out.exitCode,
        summary: passed ? `built in ${(out.durationMs / 1000).toFixed(1)}s` : `failed (exit ${out.exitCode ?? 'null'})`,
        ...(!passed ? { errorExcerpt: out.error ?? makeExcerpt(out.stdout, out.stderr) } : {}),
      });
    }
    build = {
      status: wsResults.every((r) => r.status === 'passed') ? 'passed' : 'failed',
      durationMs: totalDuration,
      workspaces: wsResults,
    };
  }

  // 3. Typecheck (per workspace + direct scripts/app-rsi & scripts/pipeline-rsi checks)
  let typecheck: QualityGatesAudit['typecheck'];
  const typecheckTargets = [
    ...WORKSPACES.map((ws) => ({
      id: `typecheck:${ws}`,
      label: ws,
      command: `npm run typecheck --workspace=${ws}`,
      args: ['run', 'typecheck', `--workspace=${ws}`],
      isWeb: ws === 'apps/web',
    })),
    {
      id: 'typecheck:scripts/app-rsi',
      label: 'scripts/app-rsi',
      command: 'npm run typecheck:app-rsi',
      args: ['run', 'typecheck:app-rsi'],
      isWeb: false,
    },
    {
      id: 'typecheck:scripts/pipeline-rsi',
      label: 'scripts/pipeline-rsi',
      command: 'npm run typecheck:pipeline-rsi',
      args: ['run', 'typecheck:pipeline-rsi'],
      isWeb: false,
    },
  ];
  if (options.skipTypecheck) {
    typecheck = {
      status: 'skipped',
      durationMs: 0,
      workspaces: typecheckTargets.map((target) => ({
        id: target.id,
        label: target.label,
        command: target.command,
        status: 'skipped',
        durationMs: 0,
        exitCode: null,
        summary: 'Skipped by flag',
      })),
      astroErrors: 0,
      astroWarnings: 0,
      astroHints: 0,
      astroHintFiles: [],
    };
  } else {
    const wsResults: CommandCheckResult[] = [];
    let astroErrors = 0;
    let astroWarnings = 0;
    let astroHints = 0;
    let astroHintFiles: string[] = [];
    let totalDuration = 0;

    for (const target of typecheckTargets) {
      const out = run('npm', target.args, repoRoot, 180_000);
      totalDuration += out.durationMs;
      const passed = out.exitCode === 0;
      const combined = `${out.stdout}\n${out.stderr}`;
      let summary = passed ? '0 errors' : `failed (exit ${out.exitCode ?? 'null'})`;
      if (target.isWeb) {
        const astroStats = parseAstroCheckSummary(combined);
        astroErrors = astroStats.errors;
        astroWarnings = astroStats.warnings;
        astroHints = astroStats.hints;
        astroHintFiles = extractAstroHintFiles(combined);
        summary = passed
          ? `0 errors, ${astroWarnings} warnings, ${astroHints} hints`
          : astroErrors > 0
            ? `${astroErrors} astro errors (exit ${out.exitCode ?? 'null'})`
            : `tsc type errors (astro 0 errors, exit ${out.exitCode ?? 'null'})`;
      }
      wsResults.push({
        id: target.id,
        label: target.label,
        command: target.command,
        status: passed ? 'passed' : 'failed',
        durationMs: out.durationMs,
        exitCode: out.exitCode,
        summary,
        ...(!passed ? { errorExcerpt: out.error ?? makeExcerpt(out.stdout, out.stderr) } : {}),
      });
    }

    typecheck = {
      status: wsResults.every((r) => r.status === 'passed') ? 'passed' : 'failed',
      durationMs: totalDuration,
      workspaces: wsResults,
      astroErrors,
      astroWarnings,
      astroHints,
      astroHintFiles,
    };
  }

  // 4. Unit tests (per workspace)
  let unitTests: QualityGatesAudit['unitTests'];
  if (options.skipTests) {
    unitTests = {
      status: 'skipped',
      durationMs: 0,
      totalFilesPassed: 0,
      totalFilesFailed: 0,
      totalTestsPassed: 0,
      totalTestsFailed: 0,
      totalTestsSkipped: 0,
      workspaces: WORKSPACES.map((ws) => ({
        workspace: ws,
        status: 'skipped',
        durationMs: 0,
        testFilesPassed: 0,
        testFilesFailed: 0,
        testsPassed: 0,
        testsFailed: 0,
        testsSkipped: 0,
      })),
    };
  } else {
    const wsStats: WorkspaceTestStats[] = [];
    let totalDuration = 0;
    for (const ws of WORKSPACES) {
      const out = run('npm', ['test', `--workspace=${ws}`], repoRoot, 240_000);
      totalDuration += out.durationMs;
      const parsed = parseVitestSummary(`${out.stdout}\n${out.stderr}`);
      const passed =
        out.exitCode === 0 &&
        parsed.testsFailed === 0 &&
        parsed.testFilesFailed === 0 &&
        parsed.testsPassed > 0 &&
        parsed.testFilesPassed > 0;
      wsStats.push({
        workspace: ws,
        status: passed ? 'passed' : 'failed',
        durationMs: out.durationMs,
        ...parsed,
        ...(!passed ? { errorExcerpt: out.error ?? makeExcerpt(out.stdout, out.stderr) } : {}),
      });
    }
    unitTests = {
      status: wsStats.every((w) => w.status === 'passed') ? 'passed' : 'failed',
      durationMs: totalDuration,
      totalFilesPassed: wsStats.reduce((s, w) => s + w.testFilesPassed, 0),
      totalFilesFailed: wsStats.reduce((s, w) => s + w.testFilesFailed, 0),
      totalTestsPassed: wsStats.reduce((s, w) => s + w.testsPassed, 0),
      totalTestsFailed: wsStats.reduce((s, w) => s + w.testsFailed, 0),
      totalTestsSkipped: wsStats.reduce((s, w) => s + w.testsSkipped, 0),
      workspaces: wsStats,
    };
  }

  // 5. Optional Playwright E2E
  let e2e: QualityGatesAudit['e2e'];
  if (!options.runE2e) {
    e2e = {
      status: 'skipped',
      durationMs: 0,
      testsPassed: 0,
      testsFailed: 0,
      testsSkipped: 0,
      summary: 'Skipped (pass --with-e2e to execute Playwright desktop+mobile suites)',
    };
  } else {
    const out = run('npm', ['run', 'test:e2e'], repoRoot, 600_000);
    const parsed = parsePlaywrightSummary(`${out.stdout}\n${out.stderr}`);
    const passed = out.exitCode === 0 && parsed.testsFailed === 0;
    const summary = passed
      ? `${parsed.testsPassed} passed, ${parsed.testsSkipped} skipped`
      : parsed.testsFailed > 0 || parsed.testsPassed > 0
        ? `${parsed.testsFailed} failed, ${parsed.testsPassed} passed, ${parsed.testsSkipped} skipped`
        : `exited with code ${out.exitCode ?? 'null'} (no test summary)`;
    e2e = {
      status: passed ? 'passed' : 'failed',
      durationMs: out.durationMs,
      ...parsed,
      summary,
      ...(!passed ? { errorExcerpt: out.error ?? makeExcerpt(out.stdout, out.stderr) } : {}),
    };
  }

  return {
    lint,
    typecheck,
    build,
    unitTests,
    e2e,
  };
}
