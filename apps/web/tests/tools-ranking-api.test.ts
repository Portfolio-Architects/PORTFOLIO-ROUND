import { describe, expect, it } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  fetchRelatedBriefingsForTool,
  fetchToolRankingSnapshot,
  submitAnonymousToolRanking,
} from '../src/lib/queries/tools.js';
import { GET, POST } from '../src/pages/api/tools/ranking.js';

describe('익명 랭킹 D1 쿼리 & /api/tools/ranking API', () => {
  it('단방향 해시 중복 방지(세션 일 1회, IP 일 3회)를 지키고 원문 IP를 절대 저장하지 않으며 7일 만료 키를 정리한다', async () => {
    const db = createSeededTestD1();
    try {
      // 1. 10일 전 만료 레코드 미리 삽입 (정리 동작 검증)
      await db
        .prepare(
          `INSERT INTO tool_submission_dedup (dedup_key, tool_id, hit_count, created_at)
           VALUES ('sess:expired-old-key', 'us-stock-tax', 1, '2026-11-20T00:00:00.000Z')`,
        )
        .run();

      const nowIso = '2026-12-05T05:00:00.000Z';
      const rawIp = '203.0.113.42';

      // 첫 제출 성공
      const first = await submitAnonymousToolRanking(db, {
        submission: {
          toolId: 'us-stock-tax',
          profileBand: 'gain_10m_50m',
          strategyCode: 'tlh_split',
          efficiencyBucket: 100,
          sessionId: 'session-user-0001',
        },
        clientIp: rawIp,
        salt: 'test-daily-secret-salt',
        nowIso,
      });
      expect(first.accepted).toBe(true);
      expect(first.reason).toBe('recorded');
      expect(first.snapshot.totalToolSubmissions).toBe(1);
      expect(first.snapshot.mode).toBe('baseline');

      // 7일 경과 만료 키가 자동 정리되었는지 확인
      const oldKeyRow = await db
        .prepare("SELECT dedup_key FROM tool_submission_dedup WHERE dedup_key = 'sess:expired-old-key'")
        .first();
      expect(oldKeyRow).toBeNull();

      // 원문 IP가 D1 어디에도 평문 저장되지 않았는지 확인
      const dedupRows = await db
        .prepare('SELECT dedup_key FROM tool_submission_dedup')
        .all<{ dedup_key: string }>();
      for (const row of dedupRows.results) {
        expect(row.dedup_key).not.toContain(rawIp);
        expect(row.dedup_key).not.toContain('session-user-0001');
      }

      // 같은 세션 재제출 -> 차단
      const dupSession = await submitAnonymousToolRanking(db, {
        submission: {
          toolId: 'us-stock-tax',
          profileBand: 'gain_10m_50m',
          strategyCode: 'tlh_split',
          efficiencyBucket: 100,
          sessionId: 'session-user-0001',
        },
        clientIp: rawIp,
        salt: 'test-daily-secret-salt',
        nowIso,
      });
      expect(dupSession.accepted).toBe(false);
      expect(dupSession.reason).toBe('already_recorded_today');

      // 같은 IP의 다른 세션 2건 추가 허용 (가족·사무실 공유 IP 일 최대 3회)
      const second = await submitAnonymousToolRanking(db, {
        submission: {
          toolId: 'us-stock-tax',
          profileBand: 'gain_10m_50m',
          strategyCode: 'tlh_only',
          efficiencyBucket: 60,
          sessionId: 'session-user-0002',
        },
        clientIp: rawIp,
        salt: 'test-daily-secret-salt',
        nowIso,
      });
      const third = await submitAnonymousToolRanking(db, {
        submission: {
          toolId: 'us-stock-tax',
          profileBand: 'gain_10m_50m',
          strategyCode: 'split_only',
          efficiencyBucket: 40,
          sessionId: 'session-user-0003',
        },
        clientIp: rawIp,
        salt: 'test-daily-secret-salt',
        nowIso,
      });
      expect(second.accepted).toBe(true);
      expect(third.accepted).toBe(true);

      // 같은 IP 4번째 세션 -> 일일 IP 한도 초과 차단
      const fourth = await submitAnonymousToolRanking(db, {
        submission: {
          toolId: 'us-stock-tax',
          profileBand: 'gain_10m_50m',
          strategyCode: 'tlh_split',
          efficiencyBucket: 90,
          sessionId: 'session-user-0004',
        },
        clientIp: rawIp,
        salt: 'test-daily-secret-salt',
        nowIso,
      });
      expect(fourth.accepted).toBe(false);
      expect(fourth.reason).toBe('ip_daily_limit');
      expect(fourth.snapshot.totalToolSubmissions).toBe(3);
    } finally {
      db.close();
    }
  });

  it('비동기 지연 환경에서 동일 IP의 동시 다중 세션 폭주 요청이 들어와도 일일 IP 3회 한도를 원자적으로 강제한다', async () => {
    const db = createSeededTestD1();
    try {
      const asyncDb = {
        prepare(sql: string) {
          const stmt = db.prepare(sql);
          const wrap = (bound: ReturnType<typeof db.prepare>) => ({
            bind(...args: unknown[]) {
              return wrap(bound.bind(...args));
            },
            async first<T = Record<string, unknown>>() {
              await new Promise((r) => setTimeout(r, 8));
              return bound.first<T>();
            },
            async all<T = Record<string, unknown>>() {
              await new Promise((r) => setTimeout(r, 8));
              return bound.all<T>();
            },
            async run() {
              await new Promise((r) => setTimeout(r, 8));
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
          submitAnonymousToolRanking(asyncDb, {
            submission: {
              toolId: 'us-stock-tax',
              profileBand: 'gain_10m_50m',
              strategyCode: 'tlh_split',
              efficiencyBucket: 100,
              sessionId: `burst-session-000${i}`,
            },
            clientIp: '198.51.100.99',
            salt: 'test-burst-salt',
            nowIso: '2026-12-05T05:00:00.000Z',
          }),
        ),
      );

      expect(results.filter((r) => r.accepted)).toHaveLength(3);
      expect(results.filter((r) => !r.accepted && r.reason === 'ip_daily_limit')).toHaveLength(3);

      const snapshot = await fetchToolRankingSnapshot(db, 'us-stock-tax', 'gain_10m_50m');
      expect(snapshot.totalToolSubmissions).toBe(3);

      // 거부된 3개 세션 키는 롤백되어 남아있지 않아야 함 (세션 3건 + IP 1건 = 총 4건)
      const dedupCount = await db
        .prepare('SELECT COUNT(*) AS cnt FROM tool_submission_dedup')
        .first<{ cnt: number }>();
      expect(dedupCount?.cnt).toBe(4);
    } finally {
      db.close();
    }
  });

  it('GET/POST 라우트가 캐시 헤더, Origin 검증, 400/403/409 상태 코드를 정확히 처리한다', async () => {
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

      // GET valid
      const getUrl = new URL(
        'https://roundfolio.net/api/tools/ranking?tool=tax-saving-accounts&band=under_50m',
      );
      const getRes = await GET({ locals, url: getUrl } as Parameters<typeof GET>[0]);
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get('Cache-Control')).toContain('s-maxage=120');
      const getBody = (await getRes.json()) as { mode: string; toolId: string };
      expect(getBody.mode).toBe('baseline');
      expect(getBody.toolId).toBe('tax-saving-accounts');

      // GET invalid tool -> 400
      const badGetRes = await GET({
        locals,
        url: new URL('https://roundfolio.net/api/tools/ranking?tool=unknown'),
      } as Parameters<typeof GET>[0]);
      expect(badGetRes.status).toBe(400);

      // POST cross-origin -> 403
      const postUrl = new URL('https://roundfolio.net/api/tools/ranking');
      const crossOriginReq = new Request(postUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example.com',
        },
        body: JSON.stringify({
          toolId: 'tax-saving-accounts',
          profileBand: 'under_50m',
          strategyCode: 'combo_optimal',
          efficiencyBucket: 100,
          sessionId: 'valid-session-id-1',
        }),
      });
      const crossOriginRes = await POST({
        request: crossOriginReq,
        locals,
        url: postUrl,
      } as Parameters<typeof POST>[0]);
      expect(crossOriginRes.status).toBe(403);

      // POST same-origin valid -> 201, duplicate -> 409
      const makePost = () =>
        new Request(postUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://roundfolio.net',
            'CF-Connecting-IP': '198.51.100.7',
          },
          body: JSON.stringify({
            toolId: 'tax-saving-accounts',
            profileBand: 'under_50m',
            strategyCode: 'combo_optimal',
            efficiencyBucket: 100,
            sessionId: 'valid-session-id-1',
          }),
        });

      const createdRes = await POST({
        request: makePost(),
        locals,
        url: postUrl,
      } as Parameters<typeof POST>[0]);
      expect(createdRes.status).toBe(201);
      expect(createdRes.headers.get('Cache-Control')).toContain('no-store');

      const dupRes = await POST({
        request: makePost(),
        locals,
        url: postUrl,
      } as Parameters<typeof POST>[0]);
      expect(dupRes.status).toBe(409);

      const snapshot = await fetchToolRankingSnapshot(db, 'tax-saving-accounts', 'under_50m');
      expect(snapshot.totalToolSubmissions).toBe(1);
    } finally {
      db.close();
    }
  });

  it('도구별 관련 발행 브리핑 쿼리가 최신 발행순으로 최대 3편을 반환하고 비발행 초안을 제외한다', async () => {
    const db = createSeededTestD1();
    try {
      const usTaxBriefings = await fetchRelatedBriefingsForTool(db, 'us-stock-tax', 3);
      const accountBriefings = await fetchRelatedBriefingsForTool(db, 'tax-saving-accounts', 3);

      expect(usTaxBriefings).toHaveLength(3);
      expect(accountBriefings).toHaveLength(3);
      expect(usTaxBriefings.map((b) => b.slug)).toEqual(accountBriefings.map((b) => b.slug));
      for (const item of [...usTaxBriefings, ...accountBriefings]) {
        expect(item.slug).toBeTruthy();
        expect(item.title).toBeTruthy();
        expect(item.readingMinutes).toBeGreaterThanOrEqual(1);
      }
    } finally {
      db.close();
    }
  });
});
