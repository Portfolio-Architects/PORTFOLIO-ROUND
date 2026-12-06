import { describe, expect, it } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { LIVE_STATS_MIN_COMPLETIONS } from '../src/lib/investor-life/stats.js';
import {
  fetchInvestorLifeStatsSnapshot,
  submitAnonymousInvestorLifeRun,
} from '../src/lib/queries/investor-life.js';
import { GET, POST } from '../src/pages/api/investor-life/stats.js';

describe('인생 시뮬레이션 익명 결말 집계 D1 쿼리 & /api/investor-life/stats API', () => {
  it('100건 미만 기준선 -> 100건 이상 실집계 자동 전환, 세션 일 1회·IP 일 3회 제한, 원문 IP 미저장 및 7일 만료 정리를 검증한다', async () => {
    const db = createSeededTestD1();
    try {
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
      expect(initial.topEndings.length).toBeGreaterThanOrEqual(5);

      const first = await submitAnonymousInvestorLifeRun(db, {
        submission: {
          birthTier: 'middle',
          endingId: 'ordinary_salary_billion',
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
          endingId: 'ordinary_salary_billion',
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
          endingId: 'debt_free_home_peace',
          sessionId: 'life-session-0002',
        },
        clientIp: rawIp,
        salt: 'test-life-salt',
        nowIso,
      });
      const third = await submitAnonymousInvestorLifeRun(db, {
        submission: {
          birthTier: 'middle',
          endingId: 'debt_free_home_peace',
          sessionId: 'life-session-0003',
        },
        clientIp: rawIp,
        salt: 'test-life-salt',
        nowIso,
      });
      const fourth = await submitAnonymousInvestorLifeRun(db, {
        submission: {
          birthTier: 'middle',
          endingId: 'debt_free_home_peace',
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

      await db
        .prepare(
          `INSERT INTO investor_life_ending_buckets
             (birth_tier, ending_id, submission_count, updated_at)
           VALUES ('middle', 'early_fire_quiet', 96, ?)
           ON CONFLICT(birth_tier, ending_id)
           DO UPDATE SET submission_count = submission_count + 96`,
        )
        .bind(nowIso)
        .run();

      const at99 = await fetchInvestorLifeStatsSnapshot(db, 'middle');
      expect(at99.totalCompletions).toBe(99);
      expect(at99.mode).toBe('baseline');

      const hundredth = await submitAnonymousInvestorLifeRun(db, {
        submission: {
          birthTier: 'middle',
          endingId: 'early_fire_quiet',
          sessionId: 'life-session-0100',
        },
        clientIp: '198.51.100.77',
        salt: 'test-life-salt',
        nowIso,
      });
      expect(hundredth.accepted).toBe(true);
      expect(hundredth.snapshot.totalCompletions).toBe(LIVE_STATS_MIN_COMPLETIONS);
      expect(hundredth.snapshot.mode).toBe('live');
      expect(hundredth.snapshot.topEndings[0]?.endingId).toBe('early_fire_quiet');
      expect(hundredth.snapshot.topEndings[0]?.sharePct).toBe(97);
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
        batch: db.batch.bind(db),
        exec: db.exec.bind(db),
      };

      const results = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          submitAnonymousInvestorLifeRun(asyncDb as unknown as typeof db, {
            submission: {
              birthTier: 'lower',
              endingId: 'bottom_comeback_compound',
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
      const getBody = (await getRes.json()) as { mode: string; birthTier: string };
      expect(getBody.mode).toBe('baseline');
      expect(getBody.birthTier).toBe('upper');

      const badGet = await GET({
        locals,
        url: new URL('https://roundfolio.net/api/investor-life/stats?tier=invalid_tier'),
      } as Parameters<typeof GET>[0]);
      expect(badGet.status).toBe(400);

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

      // Cross-origin -> 403
      const corsRes = await postJson(
        { birthTier: 'middle', endingId: 'steady_ordinary_life', sessionId: 'valid-life-sess-1' },
        { Origin: 'https://evil.example.com' },
      );
      expect(corsRes.status).toBe(403);

      // Forbidden netWorth/amount field -> 400 (.strict())
      const amountRes = await postJson({
        birthTier: 'middle',
        endingId: 'steady_ordinary_life',
        sessionId: 'valid-life-sess-amt',
        finalNetWorthMan: 120000,
      });
      expect(amountRes.status).toBe(400);

      // Invalid endingId -> 400
      const badEndingRes = await postJson({
        birthTier: 'middle',
        endingId: 'nonexistent_ending',
        sessionId: 'valid-life-sess-end',
      });
      expect(badEndingRes.status).toBe(400);

      // Valid POST -> 201, duplicate -> 409
      const validPost = () =>
        postJson(
          {
            birthTier: 'top5',
            endingId: 'high_birth_steward',
            sessionId: 'valid-life-sess-ok',
          },
          { 'CF-Connecting-IP': '198.51.100.12' },
        );
      const created = await validPost();
      expect(created.status).toBe(201);
      expect(created.headers.get('Cache-Control')).toContain('no-store');

      const dup = await validPost();
      expect(dup.status).toBe(409);

      // Graceful 503 when migration 0012 tables are absent
      await db.exec(
        'DROP TABLE investor_life_submission_dedup; DROP TABLE investor_life_ending_buckets;',
      );
      const fallbackGet = await GET({
        locals,
        url: new URL('https://roundfolio.net/api/investor-life/stats?tier=middle'),
      } as Parameters<typeof GET>[0]);
      expect(fallbackGet.status).toBe(200);
      const fallbackGetBody = (await fallbackGet.json()) as { mode: string };
      expect(fallbackGetBody.mode).toBe('baseline');

      const missingTablePost = await postJson({
        birthTier: 'middle',
        endingId: 'steady_ordinary_life',
        sessionId: 'valid-life-sess-503',
      });
      expect(missingTablePost.status).toBe(503);
      expect(missingTablePost.headers.get('Cache-Control')).toContain('no-store');
    } finally {
      db.close();
    }
  });
});
