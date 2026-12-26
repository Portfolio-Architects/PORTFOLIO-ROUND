import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  evaluateMarginalRoi,
  initWal,
  recoverWal,
  renderWalDashboardMarkdown,
  runPreflight,
  transitionWalStage,
  updateWalTrack,
  validateDisjointTracks,
} from '../../../scripts/remote-swarm-ops.mjs';

const tempFiles: string[] = [];

function makeTempWalPath(label: string): string {
  const file = path.join(os.tmpdir(), `round-wal-test-${label}-${Date.now()}-${Math.random().toString(16).slice(2)}.json`);
  tempFiles.push(file);
  return file;
}

afterEach(() => {
  for (const f of tempFiles.splice(0, tempFiles.length)) {
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

describe('remote-swarm-ops harness (preflight, WAL RW-barrier, ROI governor)', () => {
  it('enforces strict disjoint path ownership and blocks overlapping or nested prefixes', () => {
    const clean = validateDisjointTracks([
      { id: 'redirects', owner: 'seo-worker', paths: ['apps/web/src/lib/seo/briefing-redirects.ts', 'apps/web/tests/briefing-redirects.test.ts'] },
      { id: 'outreach', owner: 'growth-worker', paths: ['scripts/growth-rsi/outreach-pack.ts', 'editorial/growth-reports/outreach'] },
    ]);
    expect(clean.ok).toBe(true);

    const nested = validateDisjointTracks([
      { id: 'a', owner: 'w1', paths: ['apps/web/src/lib/seo'] },
      { id: 'b', owner: 'w2', paths: ['apps/web/src/lib/seo/briefing-redirects.ts'] },
    ]);
    expect(nested.ok).toBe(false);
    expect(nested.conflicts[0]).toContain('ownership overlap');
  });

  it('enforces fail-closed EDIT -> VERIFY RW-barrier and idempotent crash recovery', () => {
    const walPath = makeTempWalPath('barrier');
    const init = initWal({
      cycle: 'cycle-1',
      walPath,
      tracks: [
        { id: 't1', owner: 'seo-1', paths: ['apps/web/src/lib/seo/briefing-redirects.ts'] },
        { id: 't2', owner: 'seo-2', paths: ['apps/web/src/lib/seo/internal-link-hubs.ts'] },
      ],
    });
    expect(init.ok).toBe(true);

    const blocked = transitionWalStage({ to: 'VERIFY', walPath });
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('RW-barrier blocked');

    expect(updateWalTrack({ id: 't1', status: 'COMPLETED', note: 'tests pass', walPath }).ok).toBe(true);
    const rec = recoverWal({ execute: true, walPath });
    expect(rec.ok).toBe(true);
    expect(rec.waveGeneration).toBe(2);
    expect(rec.completedTracks).toEqual(['t1']);
    expect(rec.pendingTracks).toEqual(['t2']);
    expect(rec.replacementNames).toEqual(['seo-2-g2']);

    expect(updateWalTrack({ id: 't2', status: 'COMPLETED', note: 'done', walPath }).ok).toBe(true);
    const verified = transitionWalStage({ to: 'VERIFY', walPath });
    expect(verified.ok).toBe(true);
    expect(verified.wal?.stage).toBe('VERIFY');

    const md = renderWalDashboardMarkdown(verified.wal!);
    expect(md).toContain('# Round RSI Swarm Live Status — cycle-1');
    expect(md).toContain('`VERIFY`');
    expect(md).toContain('`g2`');
  });

  it('evaluates marginal ROI convergence and quota safety floor accurately', () => {
    const lowQuota = evaluateMarginalRoi({
      backlog: [{ id: 'a', title: 'A', priority: 'P1', impactScore: 10, effortScore: 1 }],
      quotaPct: 10,
    });
    expect(lowQuota.decision).toBe('HALT_LOW_QUOTA');

    const capped = evaluateMarginalRoi({
      backlog: [{ id: 'a', title: 'A', priority: 'P1', impactScore: 10, effortScore: 1 }],
      quotaPct: 80,
      cycleCount: 4,
      maxCycles: 4,
    });
    expect(capped.decision).toBe('ENTER_QUIESCENT');

    const cont = evaluateMarginalRoi({
      backlog: [
        { id: 'low', title: 'Minor tweak', priority: 'P4', impactScore: 1, effortScore: 2 },
        { id: 'high', title: '301 redirects for 22% GSC impressions', priority: 'P3', impactScore: 4, effortScore: 1 },
      ],
      quotaPct: 80,
      cycleCount: 1,
      maxCycles: 4,
    });
    expect(cont.decision).toBe('CONTINUE');
    expect(cont.ranked[0]?.id).toBe('high');
    expect(cont.ranked[0]?.weightedRoi).toBe(6);
  });

  it('runs preflight without leaking secret values and verifies current branch safety', () => {
    const res = runPreflight(undefined, {
      ...process.env,
      GOOGLE_ANALYTICS_KEY_JSON: '{"secret":"never-print-me"}',
    });
    const serialized = JSON.stringify(res);
    expect(serialized).not.toContain('never-print-me');
    expect(typeof res.checks.hooksInstalled).toBe('boolean');
    if (!res.checks.hooksInstalled) {
      expect(res.blockers.some((b: string) => b.includes('core.hooksPath'))).toBe(true);
    }
    expect(res.checks.oversizedFilesCap).toBe(8);
  });
});
