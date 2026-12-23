import { describe, expect, it } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { migrateLegacyCodexV1 } from '../src/lib/investor-life/archive-storage.js';
import {
  buildInvestorLifeStatsSnapshot,
  LIVE_STATS_MIN_COMPLETIONS,
  type RawOpenBucketRow,
  type RawOpenSummaryRow,
} from '../src/lib/investor-life/stats.js';
import {
  fetchInvestorLifeStatsSnapshot,
  fetchInvestorLifeStatsSnapshotsByTiers,
  submitAnonymousInvestorLifeRun,
} from '../src/lib/queries/investor-life.js';
import { BIRTH_TIER_IDS } from '../src/lib/investor-life/birth.js';
import { GET, POST } from '../src/pages/api/investor-life/stats.js';

describe('인생 시뮬레이션 익명 열린 생애 집계 D1 (0014) & /api/investor-life/stats API', () => {
  it('100건 미만 기준선 -> 100건 이상 실집계 자동 전환, 평균 수명·자산 구간·삶의 축 집계, 세션 일 1회·IP 일 3회 제한 및 원문 IP 미저장을 검증한다', async () => {
    const db = createSeededTestD1();
    try {
      // Schema hygiene: zero KRW amount / income / raw IP / PII columns in 0014 tables
      for (const table of ['investor_life_open_summary', 'investor_life_open_buckets']) {
        const cols = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
        const names = cols.results.map((c) => c.name.toLowerCase());
        expect(names.length).toBeGreaterThanOrEqual(4);
        for (const forbidden of ['net_worth', 'amount', 'income', 'ip', 'email', 'user_id']) {
          expect(names.some((n) => n.includes(forbidden)), `${table} contains ${forbidden}`).toBe(
            false,
          );
        }
      }

      await db
        .prepare(
          `INSERT INTO investor_life_submission_dedup (dedup_key, birth_tier, hit_count, created_at)
           VALUES ('sess:expired-life-key', 'middle', 1, '2026-11-20T00:00:00.000Z')`,
        )
        .run();

      const nowIso = '2026-12-06T08:00:00.000Z';
      const rawIp = '203.0.113.42';

      const initial = await fetchInvestorLifeStatsSnapshot(db, 'middle');
      expect(initial.mode).toBe('baseline');
      expect(initial.totalCompletions).toBe(0);
      expect(initial.wealthBands).toHaveLength(6);
      expect(initial.lifeAxes.length).toBeGreaterThanOrEqual(5);

      const first = await submitAnonymousInvestorLifeRun(db, {
        submission: {
          birthTier: 'middle',
          finalAge: 84,
          endReason: 'natural_passing',
          wealthBand: '3_to_6eok',
          lifeAxis: 'compound_investor',
          sessionId: 'life-session-0001',
        },
        clientIp: rawIp,
        salt: 'test-life-salt',
        nowIso,
      });
      expect(first.accepted).toBe(true);
      expect(first.reason).toBe('recorded');
      expect(first.snapshot.totalCompletions).toBe(1);
      expect(first.snapshot.mode).toBe('baseline');

      const oldRow = await db
        .prepare(
          "SELECT dedup_key FROM investor_life_submission_dedup WHERE dedup_key = 'sess:expired-life-key'",
        )
        .first();
      expect(oldRow).toBeNull();

      const dedupRows = await db
        .prepare('SELECT dedup_key FROM investor_life_submission_dedup')
        .all<{ dedup_key: string }>();
      for (const row of dedupRows.results) {
        expect(row.dedup_key).not.toContain(rawIp);
        expect(row.dedup_key).not.toContain('life-session-0001');
      }

      const dupSession = await submitAnonymousInvestorLifeRun(db, {
        submission: {
          birthTier: 'middle',
          finalAge: 84,
          endReason: 'natural_passing',
          wealthBand: '3_to_6eok',
          lifeAxis: 'compound_investor',
          sessionId: 'life-session-0001',
        },
        clientIp: rawIp,
        salt: 'test-life-salt',
        nowIso,
      });
      expect(dupSession.accepted).toBe(false);
      expect(dupSession.reason).toBe('already_recorded_today');

      const second = await submitAnonymousInvestorLifeRun(db, {
        submission: {
          birthTier: 'middle',
          finalAge: 60,
          endReason: 'retirement_60',
          wealthBand: '1_to_3eok',
          lifeAxis: 'home_roots',
          sessionId: 'life-session-0002',
        },
        clientIp: rawIp,
        salt: 'test-life-salt',
        nowIso,
      });
      const third = await submitAnonymousInvestorLifeRun(db, {
        submission: {
          birthTier: 'middle',
          finalAge: 118,
          endReason: 'cyber_transcendence',
          wealthBand: 'over_10eok',
          lifeAxis: 'bio_longevity',
          sessionId: 'life-session-0003',
        },
        clientIp: rawIp,
        salt: 'test-life-salt',
        nowIso,
      });
      const fourth = await submitAnonymousInvestorLifeRun(db, {
        submission: {
          birthTier: 'middle',
          finalAge: 79,
          endReason: 'natural_passing',
          wealthBand: '1_to_3eok',
          lifeAxis: 'ordinary_steady',
          sessionId: 'life-session-0004',
        },
        clientIp: rawIp,
        salt: 'test-life-salt',
        nowIso,
      });
      expect(second.accepted).toBe(true);
      expect(third.accepted).toBe(true);
      expect(fourth.accepted).toBe(false);
      expect(fourth.reason).toBe('ip_daily_limit');
      expect(fourth.snapshot.totalCompletions).toBe(3);

      // Seed 96 more runs to reach 99 (still baseline), then 100th flips live
      await db
        .prepare(
          `UPDATE investor_life_open_summary
           SET total_runs = total_runs + 96,
               lifespan_age_sum = lifespan_age_sum + (96 * 80),
               retired_60_count = retired_60_count + 19,
               cyber_longevity_count = cyber_longevity_count + 9
           WHERE birth_tier = 'middle'`,
        )
        .run();
      await db
        .prepare(
          `INSERT INTO investor_life_open_buckets (birth_tier, dimension, bucket_key, run_count, updated_at)
           VALUES ('middle', 'wealth_band', '3_to_6eok', 96, ?)
           ON CONFLICT(birth_tier, dimension, bucket_key)
           DO UPDATE SET run_count = run_count + 96`,
        )
        .bind(nowIso)
        .run();
      await db
        .prepare(
          `INSERT INTO investor_life_open_buckets (birth_tier, dimension, bucket_key, run_count, updated_at)
           VALUES ('middle', 'life_axis', 'compound_investor', 96, ?)
           ON CONFLICT(birth_tier, dimension, bucket_key)
           DO UPDATE SET run_count = run_count + 96`,
        )
        .bind(nowIso)
        .run();

      const at99 = await fetchInvestorLifeStatsSnapshot(db, 'middle');
      expect(at99.totalCompletions).toBe(99);
      expect(at99.mode).toBe('baseline');

      const hundredth = await submitAnonymousInvestorLifeRun(db, {
        submission: {
          birthTier: 'middle',
          finalAge: 88,
          endReason: 'natural_passing',
          wealthBand: '3_to_6eok',
          lifeAxis: 'compound_investor',
          sessionId: 'life-session-0100',
        },
        clientIp: '198.51.100.77',
        salt: 'test-life-salt',
        nowIso,
      });
      expect(hundredth.accepted).toBe(true);
      expect(hundredth.snapshot.totalCompletions).toBe(LIVE_STATS_MIN_COMPLETIONS);
      expect(hundredth.snapshot.mode).toBe('live');
      expect(hundredth.snapshot.avgLifespanAge).toBe(80.3);
      expect(hundredth.snapshot.retired60SharePct).toBe(20);
      expect(hundredth.snapshot.cyberLongevitySharePct).toBe(10);
      expect(hundredth.snapshot.lifeAxes[0]?.key).toBe('compound_investor');
      expect(hundredth.snapshot.lifeAxes[0]?.sharePct).toBe(98);
    } finally {
      db.close();
    }
  });

  it('동시 폭주 요청에서도 일일 IP 3회 한도를 원자적으로 강제하고 거부된 세션 키를 롤백한다', async () => {
    const db = createSeededTestD1();
    try {
      const asyncDb = {
        prepare(sql: string) {
          const stmt = db.prepare(sql);
          const wrap = (bound: ReturnType<typeof db.prepare>) => ({
            __raw: bound,
            bind(...args: unknown[]) {
              return wrap(bound.bind(...args));
            },
            async first<T = Record<string, unknown>>() {
              await new Promise((r) => setTimeout(r, 6));
              return bound.first<T>();
            },
            async all<T = Record<string, unknown>>() {
              await new Promise((r) => setTimeout(r, 6));
              return bound.all<T>();
            },
            async run() {
              await new Promise((r) => setTimeout(r, 6));
              return bound.run();
            },
          });
          return wrap(stmt);
        },
        async batch<T = unknown>(stmts: Array<{ __raw: ReturnType<typeof db.prepare> }>) {
          await new Promise((r) => setTimeout(r, 4));
          return db.batch<T>(stmts.map((s) => s.__raw));
        },
        exec: db.exec.bind(db),
      };

      const results = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          submitAnonymousInvestorLifeRun(asyncDb as unknown as typeof db, {
            submission: {
              birthTier: 'lower',
              finalAge: 81,
              endReason: 'natural_passing',
              wealthBand: '1_to_3eok',
              lifeAxis: 'crisis_survivor',
              sessionId: `burst-life-sess-0${i}`,
            },
            clientIp: '198.51.100.99',
            salt: 'test-burst-life-salt',
            nowIso: '2026-12-06T08:00:00.000Z',
          }),
        ),
      );

      expect(results.filter((r) => r.accepted)).toHaveLength(3);
      expect(results.filter((r) => !r.accepted && r.reason === 'ip_daily_limit')).toHaveLength(3);

      const snapshot = await fetchInvestorLifeStatsSnapshot(db, 'lower');
      expect(snapshot.totalCompletions).toBe(3);

      const dedupCount = await db
        .prepare('SELECT COUNT(*) AS cnt FROM investor_life_submission_dedup')
        .first<{ cnt: number }>();
      expect(dedupCount?.cnt).toBe(4);
    } finally {
      db.close();
    }
  });

  it('GET/POST 라우트가 캐시 헤더, Origin 검증, 금액/PII 필드 거부(.strict), 400/403/409/503을 정확히 처리한다', async () => {
    const db = createSeededTestD1();
    try {
      const locals = {
        runtime: {
          env: {
            DB: db as unknown as D1Database,
            PUBLIC_SITE_URL: 'https://roundfolio.net',
            RANKING_HASH_SALT: 'test-salt',
          },
        },
      } as App.Locals;

      const getRes = await GET({
        locals,
        url: new URL('https://roundfolio.net/api/investor-life/stats?tier=upper'),
      } as Parameters<typeof GET>[0]);
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get('Cache-Control')).toContain('s-maxage=120');
      const getBody = (await getRes.json()) as { mode: string; birthTier: string; avgLifespanAge: number };
      expect(getBody.mode).toBe('baseline');
      expect(getBody.birthTier).toBe('upper');
      expect(getBody.avgLifespanAge).toBeGreaterThan(70);

      const badGet = await GET({
        locals,
        url: new URL('https://roundfolio.net/api/investor-life/stats?tier=invalid_tier'),
      } as Parameters<typeof GET>[0]);
      expect(badGet.status).toBe(400);

      // Missing D1 binding on GET -> 503 no-store (RSI Cycle 25)
      const noDbGet = await GET({
        locals: {} as App.Locals,
        url: new URL('https://roundfolio.net/api/investor-life/stats?tier=middle'),
      } as Parameters<typeof GET>[0]);
      expect(noDbGet.status).toBe(503);
      expect(noDbGet.headers.get('Cache-Control')).toContain('no-store');

      const postUrl = new URL('https://roundfolio.net/api/investor-life/stats');
      const postJson = (body: Record<string, unknown>, extraHeaders: Record<string, string> = {}) =>
        POST({
          request: new Request(postUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Origin: 'https://roundfolio.net',
              ...extraHeaders,
            },
            body: JSON.stringify(body),
          }),
          locals,
          url: postUrl,
        } as Parameters<typeof POST>[0]);

      const validPayload = {
        birthTier: 'top5',
        finalAge: 91,
        endReason: 'natural_passing',
        wealthBand: 'over_10eok',
        lifeAxis: 'compound_investor',
        sessionId: 'valid-life-sess-ok',
      };

      // Cross-origin -> 403
      const corsRes = await postJson(validPayload, { Origin: 'https://evil.example.com' });
      expect(corsRes.status).toBe(403);

      // Oversized JSON payload (>16 KiB) -> 413 no-store (RSI Cycle 67)
      const hugeStatsRes = await postJson({
        ...validPayload,
        padding: 'x'.repeat(20 * 1024),
      });
      expect(hugeStatsRes.status).toBe(413);
      expect(hugeStatsRes.headers.get('Cache-Control')).toContain('no-store');

      // Forbidden netWorth/amount field -> 400 (.strict())
      const amountRes = await postJson({
        ...validPayload,
        sessionId: 'valid-life-sess-amt',
        finalNetWorthMan: 120000,
      });
      expect(amountRes.status).toBe(400);

      // Invalid lifeAxis -> 400
      const badAxisRes = await postJson({
        ...validPayload,
        lifeAxis: 'nonexistent_axis',
        sessionId: 'valid-life-sess-axis',
      });
      expect(badAxisRes.status).toBe(400);

      // Valid POST -> 201, duplicate -> 409
      const validPost = () => postJson(validPayload, { 'CF-Connecting-IP': '198.51.100.12' });
      const created = await validPost();
      expect(created.status).toBe(201);
      expect(created.headers.get('Cache-Control')).toContain('no-store');

      const dup = await validPost();
      expect(dup.status).toBe(409);

      // Graceful baseline GET & 503 POST when 0014 tables are absent
      await db.exec(
        'DROP TABLE investor_life_open_summary; DROP TABLE investor_life_open_buckets;',
      );
      const fallbackGet = await GET({
        locals,
        url: new URL('https://roundfolio.net/api/investor-life/stats?tier=middle'),
      } as Parameters<typeof GET>[0]);
      expect(fallbackGet.status).toBe(200);
      const fallbackGetBody = (await fallbackGet.json()) as { mode: string };
      expect(fallbackGetBody.mode).toBe('baseline');

      const missingTablePost = await postJson(
        {
          ...validPayload,
          sessionId: 'valid-life-sess-503',
        },
        { 'CF-Connecting-IP': '198.51.100.53' },
      );
      expect(missingTablePost.status).toBe(503);
      expect(missingTablePost.headers.get('Cache-Control')).toContain('no-store');

      // Verify failed write rolled back session & IP dedup claims so retrying after 0014 migration succeeds (201, not 409)
      await db.exec(`
        CREATE TABLE investor_life_open_summary (
          birth_tier TEXT PRIMARY KEY,
          total_runs INTEGER NOT NULL DEFAULT 0,
          lifespan_age_sum INTEGER NOT NULL DEFAULT 0,
          retired_60_count INTEGER NOT NULL DEFAULT 0,
          cyber_longevity_count INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE investor_life_open_buckets (
          birth_tier TEXT NOT NULL,
          dimension TEXT NOT NULL,
          bucket_key TEXT NOT NULL,
          run_count INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (birth_tier, dimension, bucket_key)
        );
      `);
      const retryAfterMigration = await postJson(
        {
          ...validPayload,
          sessionId: 'valid-life-sess-503',
        },
        { 'CF-Connecting-IP': '198.51.100.53' },
      );
      expect(retryAfterMigration.status).toBe(201);

      // Verify batched 2-query loader matches per-tier snapshots identically across all 5 tiers
      const batched = await fetchInvestorLifeStatsSnapshotsByTiers(db, BIRTH_TIER_IDS);
      for (const tier of BIRTH_TIER_IDS) {
        const single = await fetchInvestorLifeStatsSnapshot(db, tier);
        expect(batched[tier]).toEqual(single);
      }

      // Verify batched loader also degrades cleanly to baseline if 0014 tables are absent
      await db.exec('DROP TABLE investor_life_open_summary; DROP TABLE investor_life_open_buckets;');
      const fallbackBatched = await fetchInvestorLifeStatsSnapshotsByTiers(db, BIRTH_TIER_IDS);
      for (const tier of BIRTH_TIER_IDS) {
        expect(fallbackBatched[tier].mode).toBe('baseline');
        expect(fallbackBatched[tier].totalCompletions).toBe(0);
      }
    } finally {
      db.close();
    }
  });

  it('guards buildInvestorLifeStatsSnapshot against NaN total_runs bypass, clamps shares <=100%, and sanitizes legacy archive counts (RSI Cycle 55)', () => {
    // NaN total_runs must fall back to baseline (never pass `NaN < 100 === false` into live mode!)
    const nanSnap = buildInvestorLifeStatsSnapshot(
      'middle',
      {
        birth_tier: 'middle',
        total_runs: Number.NaN,
        lifespan_age_sum: Number.NaN,
        retired_60_count: Number.NaN,
        cyber_longevity_count: Number.NaN,
      },
      [],
    );
    expect(nanSnap.mode).toBe('baseline');
    expect(nanSnap.totalCompletions).toBe(0);
    expect(Number.isFinite(nanSnap.avgLifespanAge)).toBe(true);

    // Live mode ignores non-finite bucket counts and clamps drifted counts to <=100%
    const liveSnap = buildInvestorLifeStatsSnapshot(
      'middle',
      {
        birth_tier: 'middle',
        total_runs: 100,
        lifespan_age_sum: 8400,
        retired_60_count: 140,
        cyber_longevity_count: Number.POSITIVE_INFINITY,
      } as RawOpenSummaryRow,
      [
        { dimension: 'wealth_band', bucket_key: 'over_10eok', run_count: 100 },
        { dimension: 'wealth_band', bucket_key: 'debt', run_count: Number.POSITIVE_INFINITY },
        { dimension: 'life_axis', bucket_key: 'compound_investor', run_count: 100 },
        { dimension: 'life_axis', bucket_key: 'home_roots', run_count: Number.NaN },
      ] as RawOpenBucketRow[],
    );
    expect(liveSnap.mode).toBe('live');
    expect(liveSnap.avgLifespanAge).toBe(84);
    expect(liveSnap.retired60SharePct).toBe(100);
    expect(liveSnap.cyberLongevitySharePct).toBe(0);
    expect(liveSnap.wealthBands.find((w) => w.key === 'debt')?.count).toBe(0);
    expect(liveSnap.lifeAxes).toHaveLength(1);

    // Legacy v1 migration ignores JSON-parsed Infinity count cleanly (raw JSON 1e309 -> Infinity)
    const migrated = migrateLegacyCodexV1(
      '{"unlocked":{"steady_ordinary_life":{"count":1e309,"bestNetWorthMan":50000}}}',
    );
    expect(migrated).toHaveLength(1);
    expect(migrated[0]?.legacyLine).toContain('1회 도달');
    expect(migrated[0]?.legacyLine).not.toContain('Infinity');

    // RSI Cycle 88: clamps avgLifespanAge <= 135 and deterministically breaks tied lifeAxis counts
    const tiedSnap = buildInvestorLifeStatsSnapshot(
      'middle',
      {
        birth_tier: 'middle',
        total_runs: 100,
        lifespan_age_sum: 99_999,
        retired_60_count: 10,
        cyber_longevity_count: 5,
      },
      [
        { dimension: 'life_axis', bucket_key: 'home_roots', run_count: 50 },
        { dimension: 'life_axis', bucket_key: 'bio_longevity', run_count: 50 },
      ],
    );
    expect(tiedSnap.avgLifespanAge).toBe(135);
    expect(tiedSnap.lifeAxes.map((a) => a.key)).toEqual(['bio_longevity', 'home_roots']);

    // RSI Cycle 112: reject invalid birthTier, boolean count coercion, 1e308 overflow, and non-array bucketRows
    const invalidTierSnap = buildInvestorLifeStatsSnapshot(
      '__proto__' as unknown as 'middle',
      {
        birth_tier: 'middle',
        total_runs: 1e308,
        lifespan_age_sum: 1e308,
        retired_60_count: true as unknown as number,
        cyber_longevity_count: 50,
      },
      [
        null as unknown as RawOpenBucketRow,
        { dimension: 'wealth_band', bucket_key: 'over_10eok', run_count: 1e308 },
        { dimension: 'wealth_band', bucket_key: 'debt', run_count: true as unknown as number },
        { dimension: 'life_axis', bucket_key: 'compound_investor', run_count: 1e308 },
      ],
    );
    expect(invalidTierSnap.birthTier).toBe('middle');
    expect(invalidTierSnap.retired60SharePct).toBe(0);
    expect(invalidTierSnap.wealthBands.find((w) => w.key === 'debt')?.count).toBe(0);
    expect(invalidTierSnap.wealthBands.every((w) => Number.isFinite(w.sharePct))).toBe(true);
    expect(invalidTierSnap.lifeAxes.every((a) => Number.isFinite(a.sharePct))).toBe(true);

    const nullBucketsSnap = buildInvestorLifeStatsSnapshot(
      'middle',
      {
        birth_tier: 'middle',
        total_runs: 120,
        lifespan_age_sum: 9600,
        retired_60_count: 24,
        cyber_longevity_count: 12,
      },
      null as unknown as RawOpenBucketRow[],
    );
    expect(nullBucketsSnap.mode).toBe('live');
    expect(nullBucketsSnap.avgLifespanAge).toBe(80);
  });

  it('파산 종료(endReason=bankruptcy) 익명 집계가 스키마 변경 없이 정상 기록된다', async () => {
    const dbBankrupt = createSeededTestD1();
    try {
      const bankruptRes = await submitAnonymousInvestorLifeRun(dbBankrupt, {
        submission: {
          birthTier: 'middle',
          finalAge: 41,
          endReason: 'bankruptcy',
          wealthBand: 'debt',
          lifeAxis: 'crisis_survivor',
          sessionId: 'life-session-bankrupt-01',
        },
        clientIp: '203.0.113.99',
        salt: 'test-life-salt',
        nowIso: '2026-12-23T09:00:00.000Z',
      });
      expect(bankruptRes.accepted).toBe(true);
      expect(bankruptRes.reason).toBe('recorded');
      expect(bankruptRes.snapshot.totalCompletions).toBe(1);
    } finally {
      dbBankrupt.close();
    }
  });
});
