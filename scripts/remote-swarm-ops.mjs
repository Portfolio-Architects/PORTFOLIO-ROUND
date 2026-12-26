import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..');
export const DEFAULT_WAL_PATH = path.join(os.tmpdir(), 'portfolio-round-swarm-wal.json');

export const STAGE_LEASE_MS = Object.freeze({
  PLAN: 5 * 60_000,
  EDIT: 12 * 60_000,
  VERIFY: 10 * 60_000,
  DOC_SYNC: 8 * 60_000,
  COMMIT: 5 * 60_000,
  DONE: 0,
});

const PRIORITY_WEIGHT = Object.freeze({
  P0: 4.0,
  P1: 3.0,
  P2: 2.2,
  P3: 1.5,
  P4: 1.0,
});

export function normalizePrefix(rawPath) {
  const cleaned = String(rawPath ?? '')
    .replaceAll('\\', '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');
  return cleaned;
}

export function prefixesOverlap(a, b) {
  const normA = normalizePrefix(a);
  const normB = normalizePrefix(b);
  if (!normA || !normB) return true;
  if (normA === normB) return true;
  return normA.startsWith(`${normB}/`) || normB.startsWith(`${normA}/`);
}

export function validateDisjointTracks(tracks) {
  if (!Array.isArray(tracks) || tracks.length === 0) {
    return { ok: false, conflicts: ['tracks array must be non-empty'] };
  }
  const seenIds = new Set();
  const normalized = [];
  const conflicts = [];

  for (const track of tracks) {
    if (!track || typeof track !== 'object') {
      conflicts.push('invalid track entry');
      continue;
    }
    const id = String(track.id ?? '').trim();
    const owner = String(track.owner ?? id).trim();
    const paths = Array.isArray(track.paths)
      ? track.paths.map(normalizePrefix).filter(Boolean)
      : [];
    if (!id) {
      conflicts.push('track missing id');
      continue;
    }
    if (seenIds.has(id)) {
      conflicts.push(`duplicate track id: ${id}`);
      continue;
    }
    seenIds.add(id);
    if (paths.length === 0) {
      conflicts.push(`track "${id}" must specify at least one path prefix`);
      continue;
    }
    normalized.push({ id, owner, paths });
  }

  for (let i = 0; i < normalized.length; i += 1) {
    for (let j = i + 1; j < normalized.length; j += 1) {
      const tA = normalized[i];
      const tB = normalized[j];
      for (const pA of tA.paths) {
        for (const pB of tB.paths) {
          if (prefixesOverlap(pA, pB)) {
            conflicts.push(
              `ownership overlap between "${tA.id}" (${pA}) and "${tB.id}" (${pB})`,
            );
          }
        }
      }
    }
  }

  return { ok: conflicts.length === 0, conflicts, normalized };
}

function runGit(repoRoot, args) {
  try {
    return execFileSync('git', args, {
      cwd: repoRoot,
      encoding: 'utf8',
      timeout: 5_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return '';
  }
}

function findLocalD1Sqlite(repoRoot) {
  const d1Dir = path.join(
    repoRoot,
    'apps',
    'web',
    '.wrangler',
    'state',
    'v3',
    'd1',
    'miniflare-D1DatabaseObject',
  );
  if (!fs.existsSync(d1Dir)) return false;
  return fs
    .readdirSync(d1Dir)
    .some((name) => name.endsWith('.sqlite') && name.toLowerCase() !== 'metadata.sqlite');
}

function hasPlaywrightChromium() {
  const candidates = [
    path.join(os.homedir(), '.cache', 'ms-playwright'),
    process.env.PLAYWRIGHT_BROWSERS_PATH || '',
  ].filter(Boolean);
  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    try {
      const entries = fs.readdirSync(dir);
      if (entries.some((name) => name.startsWith('chromium'))) {
        return true;
      }
    } catch {
      // ignore permission errors
    }
  }
  return false;
}

function countOversizedSourceFiles(repoRoot, threshold = 800) {
  const roots = [
    path.join(repoRoot, 'apps', 'web', 'src'),
    path.join(repoRoot, 'packages', 'shared', 'src'),
    path.join(repoRoot, 'packages', 'pipeline', 'src'),
    path.join(repoRoot, 'scripts'),
  ];
  const exts = new Set(['.ts', '.tsx', '.astro', '.js', '.mjs']);
  const hits = [];

  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === 'dist') continue;
        walk(full);
      } else if (entry.isFile() && exts.has(path.extname(entry.name))) {
        const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/).length;
        if (lines > threshold) {
          hits.push({ file: path.relative(repoRoot, full).replaceAll('\\', '/'), lines });
        }
      }
    }
  };
  for (const root of roots) walk(root);
  return hits.sort((a, b) => b.lines - a.lines);
}

export function runPreflight(repoRoot = DEFAULT_REPO_ROOT, env = process.env) {
  const branch = runGit(repoRoot, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const headSha = runGit(repoRoot, ['rev-parse', '--short', 'HEAD']);
  const hooksPath = runGit(repoRoot, ['config', '--get', 'core.hooksPath']);
  const worktreesRaw = runGit(repoRoot, ['worktree', 'list', '--porcelain']);
  const worktreeCount = worktreesRaw
    ? worktreesRaw.split(/\r?\n/).filter((line) => line.startsWith('worktree ')).length
    : 1;
  const isRemoteEnv = Boolean(
    env.CODESPACES ||
      env.CI ||
      process.platform === 'linux' && os.userInfo().username === 'antigravity',
  );

  let maxOversized = 8;
  let lineThreshold = 800;
  try {
    const budgetPath = path.join(repoRoot, 'editorial', 'app-engineering-budgets.json');
    const budgets = JSON.parse(fs.readFileSync(budgetPath, 'utf8'));
    if (typeof budgets?.codeQuality?.maxOversizedFiles === 'number') {
      maxOversized = budgets.codeQuality.maxOversizedFiles;
    }
    if (typeof budgets?.codeQuality?.oversizedFileLineThreshold === 'number') {
      lineThreshold = budgets.codeQuality.oversizedFileLineThreshold;
    }
  } catch {
    // keep defaults
  }

  const oversized = countOversizedSourceFiles(repoRoot, lineThreshold);
  const checks = {
    branch,
    headSha,
    remoteMainBlocked: isRemoteEnv && branch === 'main',
    hooksInstalled: hooksPath === '.githooks',
    sharedDistReady: fs.existsSync(path.join(repoRoot, 'packages', 'shared', 'dist')),
    pipelineDistReady: fs.existsSync(path.join(repoRoot, 'packages', 'pipeline', 'dist')),
    webDistReady: fs.existsSync(path.join(repoRoot, 'apps', 'web', 'dist')),
    localD1Ready: findLocalD1Sqlite(repoRoot),
    eslintCacheReady: fs.existsSync(path.join(repoRoot, '.eslintcache')),
    playwrightChromiumReady: hasPlaywrightChromium(),
    worktreeCount,
    oversizedFilesCount: oversized.length,
    oversizedFilesCap: maxOversized,
    oversizedHeadroom: maxOversized - oversized.length,
    envPresence: {
      GOOGLE_ANALYTICS_KEY_JSON: Boolean(env.GOOGLE_ANALYTICS_KEY_JSON?.trim()),
      PROD_SITE_URL: Boolean(env.PROD_SITE_URL?.trim()),
      INGEST_API_TOKEN: Boolean(env.INGEST_API_TOKEN?.trim()),
    },
  };

  const blockers = [];
  const warnings = [];
  if (checks.remoteMainBlocked) {
    blockers.push('Remote environment is on main branch; cut a feature branch via npm run branch:start first.');
  }
  if (!checks.hooksInstalled) {
    blockers.push('Git hooks are not installed (core.hooksPath != .githooks); run npm run hooks:install.');
  }
  if (!checks.sharedDistReady) {
    blockers.push('packages/shared/dist is missing; run npm run build --workspace=packages/shared.');
  }
  if (checks.oversizedFilesCount > checks.oversizedFilesCap) {
    blockers.push(
      `Oversized source files (${checks.oversizedFilesCount}) exceed budget cap (${checks.oversizedFilesCap}).`,
    );
  }
  if (!checks.pipelineDistReady || !checks.webDistReady) {
    warnings.push('Workspace dist outputs are cold; run npm run build before spawning parallel workers.');
  }
  if (!checks.eslintCacheReady) {
    warnings.push('.eslintcache is missing; run npx eslint . --cache to warm lint.');
  }
  if (!checks.playwrightChromiumReady) {
    warnings.push('Playwright Chromium binary is not installed yet (install before running npm run test:e2e).');
  }
  if (!checks.localD1Ready) {
    warnings.push('Local Wrangler D1 sqlite missing; run npm run db:migrate:local && npm run db:seed:local.');
  }
  if (checks.worktreeCount > 1) {
    warnings.push(`Multiple git worktrees detected (${checks.worktreeCount}); inspect git worktree list.`);
  }

  return {
    ok: blockers.length === 0,
    blockers,
    warnings,
    checks,
  };
}

export function loadWal(walPath = DEFAULT_WAL_PATH) {
  if (!fs.existsSync(walPath)) return null;
  return JSON.parse(fs.readFileSync(walPath, 'utf8'));
}

export function saveWal(wal, walPath = DEFAULT_WAL_PATH) {
  fs.mkdirSync(path.dirname(walPath), { recursive: true });
  fs.writeFileSync(walPath, `${JSON.stringify(wal, null, 2)}\n`, 'utf8');
}

export function initWal({ cycle, tracks, repoRoot = DEFAULT_REPO_ROOT, walPath = DEFAULT_WAL_PATH, nowMs = Date.now() }) {
  const validation = validateDisjointTracks(tracks);
  if (!validation.ok) {
    return { ok: false, errors: validation.conflicts };
  }
  const baseCommitSha = runGit(repoRoot, ['rev-parse', 'HEAD']) || 'unknown';
  const branch = runGit(repoRoot, ['rev-parse', '--abbrev-ref', 'HEAD']) || 'unknown';
  const nowIso = new Date(nowMs).toISOString();
  const wal = {
    schemaVersion: 1,
    cycle,
    branch,
    baseCommitSha,
    stage: 'EDIT',
    waveGeneration: 1,
    startedAt: nowIso,
    updatedAt: nowIso,
    leaseExpiresAt: new Date(nowMs + STAGE_LEASE_MS.EDIT).toISOString(),
    tracks: validation.normalized.map((t) => ({
      ...t,
      status: 'IN_PROGRESS',
      note: '',
      updatedAt: nowIso,
    })),
    milestones: [`${nowIso} [init] cycle=${cycle} stage=EDIT tracks=${validation.normalized.length}`],
  };
  saveWal(wal, walPath);
  return { ok: true, wal, walPath };
}

export function updateWalTrack({ id, status, note = '', walPath = DEFAULT_WAL_PATH, nowMs = Date.now() }) {
  const validStatuses = new Set(['IN_PROGRESS', 'COMPLETED', 'SKIPPED', 'FAILED']);
  if (!validStatuses.has(status)) {
    return { ok: false, error: `Invalid track status "${status}"` };
  }
  const wal = loadWal(walPath);
  if (!wal) return { ok: false, error: `WAL not found at ${walPath}` };
  const track = wal.tracks.find((t) => t.id === id);
  if (!track) return { ok: false, error: `Track "${id}" not found in WAL` };
  const nowIso = new Date(nowMs).toISOString();
  track.status = status;
  if (note) track.note = note;
  track.updatedAt = nowIso;
  wal.updatedAt = nowIso;
  wal.milestones.push(`${nowIso} [track] ${id} -> ${status}${note ? ` (${note})` : ''}`);
  saveWal(wal, walPath);
  return { ok: true, wal };
}

export function transitionWalStage({ to, walPath = DEFAULT_WAL_PATH, nowMs = Date.now() }) {
  if (!(to in STAGE_LEASE_MS)) {
    return { ok: false, error: `Invalid stage "${to}"` };
  }
  const wal = loadWal(walPath);
  if (!wal) return { ok: false, error: `WAL not found at ${walPath}` };

  if (to === 'VERIFY' || to === 'DOC_SYNC' || to === 'COMMIT' || to === 'DONE') {
    const unfinished = wal.tracks.filter((t) => t.status !== 'COMPLETED' && t.status !== 'SKIPPED');
    if (unfinished.length > 0) {
      return {
        ok: false,
        error: `RW-barrier blocked transition to ${to}: unfinished tracks (${unfinished.map((t) => `${t.id}:${t.status}`).join(', ')})`,
      };
    }
  }

  const nowIso = new Date(nowMs).toISOString();
  wal.stage = to;
  wal.updatedAt = nowIso;
  wal.leaseExpiresAt =
    STAGE_LEASE_MS[to] > 0 ? new Date(nowMs + STAGE_LEASE_MS[to]).toISOString() : null;
  wal.milestones.push(`${nowIso} [stage] -> ${to}`);
  saveWal(wal, walPath);
  return { ok: true, wal };
}

export function recoverWal({ execute = false, repoRoot = DEFAULT_REPO_ROOT, walPath = DEFAULT_WAL_PATH, nowMs = Date.now() }) {
  const wal = loadWal(walPath);
  if (!wal) return { ok: false, error: `WAL not found at ${walPath}` };
  const dirty = runGit(repoRoot, ['status', '--short'])
    .split(/\r?\n/)
    .filter(Boolean);
  const completed = wal.tracks.filter((t) => t.status === 'COMPLETED' || t.status === 'SKIPPED');
  const pending = wal.tracks.filter((t) => t.status !== 'COMPLETED' && t.status !== 'SKIPPED');
  const nextGen = execute ? wal.waveGeneration + 1 : wal.waveGeneration;
  const replacementNames = pending.map((t) => `${t.owner}-g${nextGen}`);

  if (execute) {
    const nowIso = new Date(nowMs).toISOString();
    wal.waveGeneration = nextGen;
    wal.updatedAt = nowIso;
    wal.leaseExpiresAt = new Date(nowMs + STAGE_LEASE_MS.EDIT).toISOString();
    wal.milestones.push(
      `${nowIso} [recover] waveGeneration=${nextGen} pending=${pending.map((t) => t.id).join(',') || 'none'}`,
    );
    saveWal(wal, walPath);
  }

  return {
    ok: true,
    executed: execute,
    waveGeneration: nextGen,
    completedTracks: completed.map((t) => t.id),
    pendingTracks: pending.map((t) => t.id),
    replacementNames,
    dirtyFilesCount: dirty.length,
  };
}

export function renderWalDashboardMarkdown(wal) {
  const lines = [
    `# Round RSI Swarm Live Status — ${wal.cycle}`,
    '',
    `- **Branch:** \`${wal.branch}\` (base \`${String(wal.baseCommitSha).slice(0, 7)}\`)`,
    `- **Stage:** \`${wal.stage}\` | **Wave Generation:** \`g${wal.waveGeneration}\``,
    `- **Updated:** ${wal.updatedAt}${wal.leaseExpiresAt ? ` | **Lease Deadline:** ${wal.leaseExpiresAt}` : ''}`,
    '',
    '## Disjoint Ownership Tracks',
    '',
    '| Track | Owner | Owned Path Prefixes | Status | Note |',
    '| --- | --- | --- | --- | --- |',
  ];
  for (const t of wal.tracks) {
    lines.push(
      `| \`${t.id}\` | \`${t.owner}\` | ${t.paths.map((p) => `\`${p}\``).join(', ')} | **${t.status}** | ${t.note || '-'} |`,
    );
  }
  lines.push('', '## Recent Milestones', '');
  for (const m of wal.milestones.slice(-12)) {
    lines.push(`- ${m}`);
  }
  return `${lines.join('\n')}\n`;
}

/**
 * @param {{
 *   backlog?: Array<{ id?: string; title?: string; priority?: string; impactScore?: number; effortScore?: number; status?: string }>;
 *   quotaPct?: number;
 *   cycleCount?: number;
 *   maxCycles?: number;
 *   minWeightedRoi?: number;
 * }} [options]
 */
export function evaluateMarginalRoi({
  backlog = [],
  quotaPct = 100,
  cycleCount = 0,
  maxCycles = 4,
  minWeightedRoi = 1.2,
} = {}) {
  if (quotaPct < 15) {
    return {
      decision: 'HALT_LOW_QUOTA',
      reason: `Remaining quota (${quotaPct}%) is below safety floor (15%).`,
      ranked: [],
    };
  }
  if (cycleCount >= maxCycles) {
    return {
      decision: 'ENTER_QUIESCENT',
      reason: `Reached configured cycle cap (${cycleCount}/${maxCycles}).`,
      ranked: [],
    };
  }

  const ranked = backlog
    .filter((item) => item && item.status !== 'done' && item.status !== 'skipped')
    .map((item) => {
      const weight = PRIORITY_WEIGHT[item.priority] ?? 1.0;
      const impact = Math.max(0, Number(item.impactScore ?? 0));
      const effort = Math.max(1, Number(item.effortScore ?? 1));
      const weightedRoi = Number(((impact / effort) * weight).toFixed(2));
      return {
        id: String(item.id ?? ''),
        title: String(item.title ?? ''),
        priority: String(item.priority ?? 'P4'),
        weightedRoi,
      };
    })
    .sort((a, b) => b.weightedRoi - a.weightedRoi);

  if (ranked.length === 0 || ranked[0].weightedRoi < minWeightedRoi) {
    return {
      decision: 'ENTER_QUIESCENT',
      reason:
        ranked.length === 0
          ? 'No remaining eligible backlog items.'
          : `Top candidate ROI (${ranked[0].weightedRoi}) is below convergence floor (${minWeightedRoi}).`,
      ranked,
    };
  }

  return {
    decision: 'CONTINUE',
    reason: `Top candidate "${ranked[0].id}" weighted ROI ${ranked[0].weightedRoi} >= ${minWeightedRoi}.`,
    ranked,
  };
}

function getArgValue(argv, flag) {
  const prefix = `${flag}=`;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === flag && i + 1 < argv.length) return argv[i + 1];
    if (argv[i].startsWith(prefix)) return argv[i].slice(prefix.length);
  }
  return undefined;
}

function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0] ?? 'preflight';
  const asJson = argv.includes('--json');
  const walPath = getArgValue(argv, '--wal-file') ?? DEFAULT_WAL_PATH;

  if (cmd === 'preflight') {
    const res = runPreflight(DEFAULT_REPO_ROOT, process.env);
    if (asJson) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`=== Round Remote Swarm Preflight (${res.ok ? 'PASS' : 'BLOCKED'}) ===`);
      console.log(
        `Branch: ${res.checks.branch} (${res.checks.headSha}) | Hooks: ${res.checks.hooksInstalled} | Worktrees: ${res.checks.worktreeCount}`,
      );
      console.log(
        `Dist: shared=${res.checks.sharedDistReady}, pipeline=${res.checks.pipelineDistReady}, web=${res.checks.webDistReady} | D1=${res.checks.localD1Ready} | ESLintCache=${res.checks.eslintCacheReady} | Chromium=${res.checks.playwrightChromiumReady}`,
      );
      console.log(
        `Oversized files: ${res.checks.oversizedFilesCount}/${res.checks.oversizedFilesCap} (headroom ${res.checks.oversizedHeadroom})`,
      );
      for (const b of res.blockers) console.log(`  [BLOCKER] ${b}`);
      for (const w of res.warnings) console.log(`  [WARN] ${w}`);
    }
    if (!res.ok) process.exitCode = 1;
    return;
  }

  if (cmd === 'wal') {
    const sub = argv[1] ?? 'status';
    if (sub === 'init') {
      const cycle = getArgValue(argv, '--cycle') ?? 'cycle-1';
      const tracksRaw = getArgValue(argv, '--tracks-json') ?? '[]';
      const tracks = JSON.parse(tracksRaw);
      const res = initWal({ cycle, tracks, walPath });
      console.log(JSON.stringify(res, null, 2));
      if (!res.ok) process.exitCode = 1;
      return;
    }
    if (sub === 'track') {
      const id = getArgValue(argv, '--id') ?? '';
      const status = getArgValue(argv, '--status') ?? '';
      const note = getArgValue(argv, '--note') ?? '';
      const res = updateWalTrack({ id, status, note, walPath });
      console.log(JSON.stringify(res, null, 2));
      if (!res.ok) process.exitCode = 1;
      return;
    }
    if (sub === 'transition') {
      const to = getArgValue(argv, '--to') ?? '';
      const res = transitionWalStage({ to, walPath });
      console.log(JSON.stringify(res, null, 2));
      if (!res.ok) process.exitCode = 1;
      return;
    }
    if (sub === 'recover') {
      const execute = argv.includes('--execute');
      const res = recoverWal({ execute, walPath });
      console.log(JSON.stringify(res, null, 2));
      if (!res.ok) process.exitCode = 1;
      return;
    }
    if (sub === 'dashboard') {
      const outPath = getArgValue(argv, '--out');
      const wal = loadWal(walPath);
      if (!wal) {
        console.error(`WAL not found at ${walPath}`);
        process.exitCode = 1;
        return;
      }
      const md = renderWalDashboardMarkdown(wal);
      if (outPath) {
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fs.writeFileSync(outPath, md, 'utf8');
        console.log(`Dashboard written: ${outPath}`);
      } else {
        console.log(md);
      }
      return;
    }
    const wal = loadWal(walPath);
    console.log(JSON.stringify(wal ?? { initialized: false }, null, 2));
    return;
  }

  if (cmd === 'roi') {
    const backlogPath = getArgValue(argv, '--backlog');
    const quotaPct = Number(getArgValue(argv, '--quota-pct') ?? '100');
    const cycleCount = Number(getArgValue(argv, '--cycle-count') ?? '0');
    const maxCycles = Number(getArgValue(argv, '--max-cycles') ?? '4');
    const backlog = backlogPath ? JSON.parse(fs.readFileSync(backlogPath, 'utf8')) : [];
    const res = evaluateMarginalRoi({ backlog, quotaPct, cycleCount, maxCycles });
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (cmd === 'seed-eslintcache') {
    const targetDir = getArgValue(argv, '--target');
    const srcCache = path.join(DEFAULT_REPO_ROOT, '.eslintcache');
    if (!targetDir || !fs.existsSync(srcCache)) {
      console.error('Missing --target or source .eslintcache');
      process.exitCode = 1;
      return;
    }
    const dst = path.join(path.resolve(targetDir), '.eslintcache');
    fs.copyFileSync(srcCache, dst);
    console.log(`Seeded .eslintcache -> ${dst}`);
    return;
  }

  console.error(`Unknown subcommand: ${cmd}`);
  process.exitCode = 1;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  main();
}
