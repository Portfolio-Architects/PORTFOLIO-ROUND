import { describe, expect, it } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { normalizeNowIso, pruneExpiredDedupRows } from '../src/lib/queries/dedup-shared.js';
import {
  fetchInvestorLifeTelemetrySummary,
  MAX_DAILY_TELEMETRY_PER_IP,
  submitInvestorLifeTelemetry,
} from '../src/lib/queries/investor-life-telemetry.js';
import { GET, POST } from '../src/pages/api/investor-life/telemetry.js';

const SAMPLE_PICKS = [
  { eventId: 'youth_10_new_year_money', choiceId: 'buy_first_stock' },
  { eventId: 'youth_11_first_stock_drop', choiceId: 'hold_and_check_company' },
  { eventId: 'market_isa_pension_routine', choiceId: 'build_tax_shield_combo' },
];

describe('인생 시뮬레이션 익명 배치 텔레메트리 D1 (0013) & /api/investor-life/telemetry API', () => {
  it('0013 스키마에 금액·원문 IP·PII 컬럼이 없으며 run_batch·reaction 집계, runId 중복, IP 일 15회 제한 및 7일 정리를 검증한다', async () => {
    const db = createSeededTestD1();
    try {
      // Schema hygiene: zero KRW/amount/PII columns
      for (const table of [
        'investor_life_choice_telemetry',
        'investor_life_funnel_telemetry',
        'investor_life_reaction_telemetry',
        'investor_life_telemetry_dedup',
      ]) {
        const cols = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
        const names = cols.results.map((c) => c.name.toLowerCase());
        expect(names.length).toBeGreaterThanOrEqual(3);
        for (const forbidden of ['net_worth', 'amount', 'income', 'ip', 'email', 'user_id']) {
          expect(names.some((n) => n.includes(forbidden)), `${table} contains ${forbidden}`).toBe(
            false,
          );
        }
      }

      // Seed expired dedup key older than 7 days
      await db
        .prepare(
          `INSERT INTO investor_life_telemetry_dedup (dedup_key, kind, hit_count, created_at)
           VALUES ('run_batch:expired-key', 'run_batch', 1, '2026-11-20T00:00:00.000Z')`,
        )
        .run();

      const nowIso = '2026-12-07T08:00:00.000Z';
      const rawIp = '203.0.113.88';

      // 1. Completed run batch -> accepted
      const batch1 = await submitInvestorLifeTelemetry(db, {
        payload: {
          kind: 'run_batch',
          runId: 'run-alpha-0001',
          outcomeType: 'completed',
          finalAge: 60,
          picks: SAMPLE_PICKS,
        },
        clientIp: rawIp,
        salt: 'telemetry-test-salt',
        nowIso,
      });
      expect(batch1).toEqual({ accepted: true, reason: 'recorded', kind: 'run_batch' });

      // Expired key should be pruned and raw IP/runId must never appear in dedup table
      const oldKey = await db
        .prepare(
          "SELECT dedup_key FROM investor_life_telemetry_dedup WHERE dedup_key = 'run_batch:expired-key'",
        )
        .first();
      expect(oldKey).toBeNull();

      const dedupRows = await db
        .prepare('SELECT dedup_key FROM investor_life_telemetry_dedup')
        .all<{ dedup_key: string }>();
      for (const row of dedupRows.results) {
        expect(row.dedup_key).not.toContain(rawIp);
        expect(row.dedup_key).not.toContain('run-alpha-0001');
      }

      // 2. Duplicate run_batch for same runId -> rejected
      const dupBatch = await submitInvestorLifeTelemetry(db, {
        payload: {
          kind: 'run_batch',
          runId: 'run-alpha-0001',
          outcomeType: 'completed',
          finalAge: 60,
          picks: SAMPLE_PICKS,
        },
        clientIp: rawIp,
        salt: 'telemetry-test-salt',
        nowIso,
      });
      expect(dupBatch).toEqual({ accepted: false, reason: 'already_recorded', kind: 'run_batch' });

      // 3. Same runId CAN submit 1 reaction (separate kind dedup namespace), duplicate reaction rejected
      const react1 = await submitInvestorLifeTelemetry(db, {
        payload: {
          kind: 'reaction',
          runId: 'run-alpha-0001',
          endingId: 'childhood_shareholder_50y',
          reactionCode: 'moved',
        },
        clientIp: rawIp,
        salt: 'telemetry-test-salt',
        nowIso,
      });
      expect(react1).toEqual({ accepted: true, reason: 'recorded', kind: 'reaction' });

      const dupReact = await submitInvestorLifeTelemetry(db, {
        payload: {
          kind: 'reaction',
          runId: 'run-alpha-0001',
          endingId: 'childhood_shareholder_50y',
          reactionCode: 'fun',
        },
        clientIp: rawIp,
        salt: 'telemetry-test-salt',
        nowIso,
      });
      expect(dupReact).toEqual({ accepted: false, reason: 'already_recorded', kind: 'reaction' });

      // 4. Abandoned run batch at age 33 -> mapped to 30-39 decade bucket
      const aband = await submitInvestorLifeTelemetry(db, {
        payload: {
          kind: 'run_batch',
          runId: 'run-aband-0002',
          outcomeType: 'abandoned',
          finalAge: 33,
          picks: [
            { eventId: 'youth_10_new_year_money', choiceId: 'save_all_deposit' },
            { eventId: 'market_isa_pension_routine', choiceId: 'build_tax_shield_combo' },
          ],
        },
        clientIp: rawIp,
        salt: 'telemetry-test-salt',
        nowIso,
      });
      expect(aband.accepted).toBe(true);

      // Verify summary aggregates
      const summary = await fetchInvestorLifeTelemetrySummary(db);
      expect(summary.funnel.totalRuns).toBe(2);
      expect(summary.funnel.completedRuns).toBe(1);
      expect(summary.funnel.abandonedRuns).toBe(1);
      expect(summary.funnel.completionRatePct).toBe(50);
      expect(summary.funnel.buckets.find((b) => b.ageBucket === '60-69')?.completed).toBe(1);
      expect(summary.funnel.buckets.find((b) => b.ageBucket === '30-39')?.abandoned).toBe(1);

      const newYearStats = summary.choices.find((c) => c.eventId === 'youth_10_new_year_money');
      expect(newYearStats?.totalPicks).toBe(2);
      expect(newYearStats?.choices).toHaveLength(2);
      expect(newYearStats?.choices[0]?.sharePct).toBe(50);

      expect(summary.reactions.totalVotes).toBe(1);
      expect(summary.reactions.byCode.moved).toBe(1);
      expect(summary.reactions.byEnding[0]?.endingId).toBe('childhood_shareholder_50y');

      // 5. IP daily quota limit (15/day): we already used 3 hits on rawIp; 12 more succeed, 13th fails
      for (let i = 4; i <= MAX_DAILY_TELEMETRY_PER_IP; i += 1) {
        const res = await submitInvestorLifeTelemetry(db, {
          payload: {
            kind: 'reaction',
            runId: `run-quota-${String(i).padStart(4, '0')}`,
            endingId: 'steady_ordinary_life',
            reactionCode: 'fun',
          },
          clientIp: rawIp,
          salt: 'telemetry-test-salt',
          nowIso,
        });
        expect(res.accepted, `Hit #${i} should be accepted`).toBe(true);
      }

      const overLimit = await submitInvestorLifeTelemetry(db, {
        payload: {
          kind: 'reaction',
          runId: 'run-quota-overflow',
          endingId: 'steady_ordinary_life',
          reactionCode: 'predictable',
        },
        clientIp: rawIp,
        salt: 'telemetry-test-salt',
        nowIso,
      });
      expect(overLimit).toEqual({ accepted: false, reason: 'ip_daily_limit', kind: 'reaction' });
    } finally {
      db.close();
    }
  });

  it('POST Origin·.strict() 금액/PII·미등록 사건 차단, GET Bearer INGEST_API_TOKEN 인증(401/200) 및 미적용 DB 503을 정확히 처리한다', async () => {
    const db = createSeededTestD1();
    try {
      const locals = {
        runtime: {
          env: {
            DB: db as unknown as D1Database,
            PUBLIC_SITE_URL: 'https://roundfolio.net',
            RANKING_HASH_SALT: 'test-telemetry-salt',
            INGEST_API_TOKEN: 'super-secret-ingest-token',
          },
        },
      } as App.Locals;

      const url = new URL('https://roundfolio.net/api/investor-life/telemetry');
      const postJson = (body: unknown, extraHeaders: Record<string, string> = {}) =>
        POST({
          request: new Request(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Origin: 'https://roundfolio.net',
              ...extraHeaders,
            },
            body: typeof body === 'string' ? body : JSON.stringify(body),
          }),
          locals,
          url,
        } as Parameters<typeof POST>[0]);

      // 1. GET without token or wrong token -> 401
      const unauthGet = await GET({
        request: new Request(url, { method: 'GET' }),
        locals,
        url,
      } as Parameters<typeof GET>[0]);
      expect(unauthGet.status).toBe(401);
      expect(unauthGet.headers.get('Cache-Control')).toContain('no-store');

      const wrongTokenGet = await GET({
        request: new Request(url, {
          method: 'GET',
          headers: { Authorization: 'Bearer wrong-token' },
        }),
        locals,
        url,
      } as Parameters<typeof GET>[0]);
      expect(wrongTokenGet.status).toBe(401);

      // 2. Cross-origin POST -> 403
      const corsPost = await postJson(
        {
          kind: 'reaction',
          runId: 'api-run-cors-01',
          endingId: 'steady_ordinary_life',
          reactionCode: 'fun',
        },
        { Origin: 'https://evil.example.com' },
      );
      expect(corsPost.status).toBe(403);

      // 3. Invalid JSON -> 400
      const badJson = await postJson('{not-json');
      expect(badJson.status).toBe(400);

      // 4. Extra KRW / PII fields rejected by .strict() -> 400
      const extraKrw = await postJson({
        kind: 'run_batch',
        runId: 'api-run-krw-001',
        outcomeType: 'completed',
        finalAge: 60,
        picks: SAMPLE_PICKS,
        finalNetWorthMan: 85000,
      });
      expect(extraKrw.status).toBe(400);

      const extraPii = await postJson({
        kind: 'reaction',
        runId: 'api-run-pii-001',
        endingId: 'steady_ordinary_life',
        reactionCode: 'fun',
        email: 'user@example.com',
      });
      expect(extraPii.status).toBe(400);

      // 5. Unknown eventId / choiceId / duplicate eventId in picks -> 400
      const unknownEv = await postJson({
        kind: 'run_batch',
        runId: 'api-run-unk-001',
        outcomeType: 'completed',
        finalAge: 60,
        picks: [{ eventId: 'fake_event_id', choiceId: 'fake_choice' }],
      });
      expect(unknownEv.status).toBe(400);

      const unknownChoiceForRealEv = await postJson({
        kind: 'run_batch',
        runId: 'api-run-unk-002',
        outcomeType: 'completed',
        finalAge: 60,
        picks: [{ eventId: 'market_isa_pension_routine', choiceId: 'nonexistent_choice_id' }],
      });
      expect(unknownChoiceForRealEv.status).toBe(400);

      const dupEvInBatch = await postJson({
        kind: 'run_batch',
        runId: 'api-run-dup-ev1',
        outcomeType: 'completed',
        finalAge: 60,
        picks: [
          { eventId: 'youth_10_new_year_money', choiceId: 'buy_first_stock' },
          { eventId: 'youth_10_new_year_money', choiceId: 'save_all_deposit' },
        ],
      });
      expect(dupEvInBatch.status).toBe(400);

      // 6. Valid POSTs -> 201, duplicate -> 409
      const okBatch = await postJson(
        {
          kind: 'run_batch',
          runId: 'api-run-valid-01',
          outcomeType: 'completed',
          finalAge: 60,
          picks: SAMPLE_PICKS,
        },
        { 'CF-Connecting-IP': '198.51.100.55' },
      );
      expect(okBatch.status).toBe(201);
      expect(okBatch.headers.get('Cache-Control')).toContain('no-store');

      const dupBatch = await postJson(
        {
          kind: 'run_batch',
          runId: 'api-run-valid-01',
          outcomeType: 'completed',
          finalAge: 60,
          picks: SAMPLE_PICKS,
        },
        { 'CF-Connecting-IP': '198.51.100.55' },
      );
      expect(dupBatch.status).toBe(409);

      const okReaction = await postJson(
        {
          kind: 'reaction',
          runId: 'api-run-valid-01',
          endingId: 'ordinary_salary_billion',
          reactionCode: 'fun',
        },
        { 'CF-Connecting-IP': '198.51.100.55' },
      );
      expect(okReaction.status).toBe(201);

      // 7. Authenticated GET returns aggregated summary -> 200
      const authGet = await GET({
        request: new Request(url, {
          method: 'GET',
          headers: { Authorization: 'Bearer super-secret-ingest-token' },
        }),
        locals,
        url,
      } as Parameters<typeof GET>[0]);
      expect(authGet.status).toBe(200);
      expect(authGet.headers.get('Cache-Control')).toContain('no-store');
      const summary = (await authGet.json()) as {
        funnel: { completedRuns: number };
        reactions: { totalVotes: number; byCode: { fun: number } };
        choices: Array<{ eventId: string; totalPicks: number }>;
      };
      expect(summary.funnel.completedRuns).toBe(1);
      expect(summary.reactions.totalVotes).toBe(1);
      expect(summary.reactions.byCode.fun).toBe(1);
      expect(summary.choices.length).toBe(3);

      // 7b. Partial outage during Step 3 rolls back dedup claim so retry succeeds (201, not 409) (RSI Cycle 31)
      await db.exec('DROP TABLE investor_life_reaction_telemetry');
      const partialFailPost = await postJson(
        {
          kind: 'reaction',
          runId: 'api-run-rollback-01',
          endingId: 'steady_ordinary_life',
          reactionCode: 'moved',
        },
        { 'CF-Connecting-IP': '198.51.100.88' },
      );
      expect(partialFailPost.status).toBe(503);
      await db.exec(`
        CREATE TABLE investor_life_reaction_telemetry (
          ending_id TEXT NOT NULL,
          reaction_code TEXT NOT NULL,
          vote_count INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (ending_id, reaction_code)
        );
      `);
      const retryAfterRollback = await postJson(
        {
          kind: 'reaction',
          runId: 'api-run-rollback-01',
          endingId: 'steady_ordinary_life',
          reactionCode: 'moved',
        },
        { 'CF-Connecting-IP': '198.51.100.88' },
      );
      expect(retryAfterRollback.status).toBe(201);

      // 8. Missing 0013 tables -> graceful 503 on both POST and GET
      await db.exec(
        `DROP TABLE investor_life_choice_telemetry;
         DROP TABLE investor_life_funnel_telemetry;
         DROP TABLE investor_life_reaction_telemetry;
         DROP TABLE investor_life_telemetry_dedup;`,
      );
      const post503 = await postJson({
        kind: 'reaction',
        runId: 'api-run-503-001',
        endingId: 'steady_ordinary_life',
        reactionCode: 'moved',
      });
      expect(post503.status).toBe(503);
      expect(post503.headers.get('Cache-Control')).toContain('no-store');

      const get503 = await GET({
        request: new Request(url, {
          method: 'GET',
          headers: { Authorization: 'Bearer super-secret-ingest-token' },
        }),
        locals,
        url,
      } as Parameters<typeof GET>[0]);
      expect(get503.status).toBe(503);
    } finally {
      db.close();
    }
  });

  it('동시 폭주 요청에서도 일일 IP 15회 쿼터를 원자적으로 강제하고 거부된 runId 키를 롤백한다', async () => {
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
              await new Promise((r) => setTimeout(r, 4));
              return bound.first<T>();
            },
            async all<T = Record<string, unknown>>() {
              await new Promise((r) => setTimeout(r, 4));
              return bound.all<T>();
            },
            async run() {
              await new Promise((r) => setTimeout(r, 4));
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
        Array.from({ length: 18 }, (_, idx) =>
          submitInvestorLifeTelemetry(asyncDb as unknown as typeof db, {
            payload: {
              kind: 'reaction',
              runId: `burst-tel-${String(idx).padStart(3, '0')}`,
              endingId: 'steady_ordinary_life',
              reactionCode: 'fun',
            },
            clientIp: '198.51.100.201',
            salt: 'burst-telemetry-salt',
            nowIso: '2026-12-07T08:00:00.000Z',
          }),
        ),
      );

      expect(results.filter((r) => r.accepted)).toHaveLength(MAX_DAILY_TELEMETRY_PER_IP);
      expect(results.filter((r) => !r.accepted && r.reason === 'ip_daily_limit')).toHaveLength(3);

      const summary = await fetchInvestorLifeTelemetrySummary(db);
      expect(summary.reactions.totalVotes).toBe(MAX_DAILY_TELEMETRY_PER_IP);

      // 15 accepted run keys + 1 ip_quota key = 16 dedup rows (3 rejected run keys rolled back)
      const dedupCount = await db
        .prepare('SELECT COUNT(*) AS cnt FROM investor_life_telemetry_dedup')
        .first<{ cnt: number }>();
      expect(dedupCount?.cnt).toBe(MAX_DAILY_TELEMETRY_PER_IP + 1);
    } finally {
      db.close();
    }
  });

  it('guards telemetry summary against non-finite DB counts and canonicalizes dedup timestamps/retentionDays (RSI Cycle 53)', async () => {
    // Use a mock DbClient returning corrupted/non-numeric counts to verify defensive summary aggregation
    const corruptDb = {
      prepare(sql: string) {
        return {
          all: async () => {
            if (sql.includes('investor_life_choice_telemetry')) {
              return {
                results: [
                  { event_id: 'ev_ok', choice_id: 'c1', pick_count: 4 },
                  { event_id: 'ev_ok', choice_id: 'c_bad', pick_count: 'not-a-number' },
                  { event_id: 'ev_ok', choice_id: 'c_neg', pick_count: -3 },
                ],
              };
            }
            if (sql.includes('investor_life_funnel_telemetry')) {
              return {
                results: [
                  { age_bucket: '60-69', outcome_type: 'completed', run_count: 3 },
                  { age_bucket: '30-39', outcome_type: 'abandoned', run_count: Number.NaN },
                ],
              };
            }
            return {
              results: [
                { ending_id: 'steady_ordinary_life', reaction_code: 'fun', vote_count: 2 },
                { ending_id: 'steady_ordinary_life', reaction_code: 'moved', vote_count: 'corrupt' },
              ],
            };
          },
        };
      },
    } as unknown as Parameters<typeof fetchInvestorLifeTelemetrySummary>[0];

    const summary = await fetchInvestorLifeTelemetrySummary(corruptDb);
    expect(summary.choices[0]?.totalPicks).toBe(4);
    expect(summary.choices[0]?.choices).toEqual([{ choiceId: 'c1', pickCount: 4, sharePct: 100 }]);
    expect(summary.funnel.totalRuns).toBe(3);
    expect(summary.funnel.completedRuns).toBe(3);
    expect(summary.funnel.abandonedRuns).toBe(0);
    expect(summary.funnel.completionRatePct).toBe(100);
    expect(summary.reactions.totalVotes).toBe(2);
    expect(summary.reactions.byCode).toEqual({ fun: 2, moved: 0, predictable: 0 });

    // normalizeNowIso always produces canonical ISO-8601 UTC even for RFC-2822 / short date inputs
    const norm = normalizeNowIso('Dec 7, 2026 08:00:00 GMT');
    expect(norm.nowIso).toBe('2026-12-07T08:00:00.000Z');
    expect(norm.dayKey).toBe('2026-12-07');

    // pruneExpiredDedupRows ignores NaN / negative retentionDays without deleting fresh rows
    const db = createSeededTestD1();
    try {
      await db.exec(`
        INSERT INTO investor_life_telemetry_dedup (dedup_key, kind, hit_count, created_at)
        VALUES ('fresh-key', 'reaction', 1, '2026-12-10T00:00:00.000Z'),
               ('stale-key', 'reaction', 1, '2026-11-01T00:00:00.000Z');
      `);
      await pruneExpiredDedupRows(
        db,
        'investor_life_telemetry_dedup',
        Date.parse('2026-12-10T12:00:00.000Z'),
        -30,
      );
      const remaining = await db
        .prepare('SELECT dedup_key FROM investor_life_telemetry_dedup ORDER BY dedup_key ASC')
        .all<{ dedup_key: string }>();
      expect(remaining.results.map((r) => r.dedup_key)).toEqual(['fresh-key']);
    } finally {
      db.close();
    }

    // RSI Cycle 95: reject boolean/array count coercions & null IDs in telemetry summary + non-string normalizeNowIso
    const boolCorruptDb = {
      prepare(sql: string) {
        return {
          all: async () => {
            if (sql.includes('investor_life_choice_telemetry')) {
              return {
                results: [
                  { event_id: 'ev_1', choice_id: 'c_bool', pick_count: true },
                  { event_id: 'ev_1', choice_id: 'c_arr', pick_count: [9] },
                  { event_id: null, choice_id: 'c_null', pick_count: 5 },
                  { event_id: 'ev_1', choice_id: 'c_ok', pick_count: '3' },
                ],
              };
            }
            if (sql.includes('investor_life_funnel_telemetry')) {
              return {
                results: [
                  { age_bucket: '60-69', outcome_type: 'completed', run_count: true },
                  { age_bucket: '60-69', outcome_type: 'completed', run_count: 2 },
                ],
              };
            }
            return {
              results: [
                { ending_id: null, reaction_code: 'fun', vote_count: 7 },
                { ending_id: 'steady_ordinary_life', reaction_code: 'fun', vote_count: [4] },
                { ending_id: 'steady_ordinary_life', reaction_code: 'fun', vote_count: 1 },
              ],
            };
          },
        };
      },
    } as unknown as Parameters<typeof fetchInvestorLifeTelemetrySummary>[0];
    const cleanSummary = await fetchInvestorLifeTelemetrySummary(boolCorruptDb);
    expect(cleanSummary.choices).toEqual([
      { eventId: 'ev_1', totalPicks: 3, choices: [{ choiceId: 'c_ok', pickCount: 3, sharePct: 100 }] },
    ]);
    expect(cleanSummary.funnel.completedRuns).toBe(2);
    expect(cleanSummary.reactions.totalVotes).toBe(1);
    expect(normalizeNowIso(12345 as unknown as string).dayKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
