import { describe, expect, it } from 'vitest';
import { resolveSiteOrigin, setPublicCacheHeaders } from '../src/lib/db.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { verifyBearerToken } from '../src/lib/auth.js';
import { ingestCompaniesIntoD1, ingestDraftsIntoD1 } from '../src/lib/ingest-service.js';
import { POST as ingestDraftsPost } from '../src/pages/api/ingest/drafts.js';
import { POST as ingestCompaniesPost } from '../src/pages/api/ingest/companies.js';
import { GET as ingestStateGet } from '../src/pages/api/ingest/state.js';
import { GET as stockChartGet } from '../src/pages/api/stock-chart.js';

describe('Phase 3 ingest API security & idempotency', () => {
  it('enforces constant-time Bearer token authentication for ingest endpoints', () => {
    const okReq = new Request('https://radar.example.com/api/ingest/drafts', {
      headers: { Authorization: 'Bearer super-secret-token-123' },
    });
    const wrongReq = new Request('https://radar.example.com/api/ingest/drafts', {
      headers: { Authorization: 'Bearer wrong-token' },
    });
    const missingReq = new Request('https://radar.example.com/api/ingest/drafts');

    expect(verifyBearerToken(okReq, 'super-secret-token-123')).toBe(true);
    expect(verifyBearerToken(wrongReq, 'super-secret-token-123')).toBe(false);
    expect(verifyBearerToken(missingReq, 'super-secret-token-123')).toBe(false);
    expect(verifyBearerToken(okReq, '')).toBe(false);

    // Different lengths (shorter, longer, empty, oversized) and non-Bearer schemes must fail cleanly
    const shorterReq = new Request('https://radar.example.com/api/ingest/drafts', {
      headers: { Authorization: 'Bearer super' },
    });
    const longerReq = new Request('https://radar.example.com/api/ingest/drafts', {
      headers: { Authorization: 'Bearer super-secret-token-123-extra-suffix' },
    });
    const emptyBearerReq = new Request('https://radar.example.com/api/ingest/drafts', {
      headers: { Authorization: 'Bearer ' },
    });
    const basicReq = new Request('https://radar.example.com/api/ingest/drafts', {
      headers: { Authorization: 'Basic super-secret-token-123' },
    });
    const oversizedReq = new Request('https://radar.example.com/api/ingest/drafts', {
      headers: { Authorization: `Bearer ${'a'.repeat(5000)}` },
    });
    expect(verifyBearerToken(shorterReq, 'super-secret-token-123')).toBe(false);
    expect(verifyBearerToken(longerReq, 'super-secret-token-123')).toBe(false);
    expect(verifyBearerToken(emptyBearerReq, 'super-secret-token-123')).toBe(false);
    expect(verifyBearerToken(basicReq, 'super-secret-token-123')).toBe(false);
    expect(verifyBearerToken(oversizedReq, 'super-secret-token-123')).toBe(false);
  });

  it('classifies ingest API validation errors as 400 and D1 storage errors as 503 without leaking SQL internals', async () => {
    const secret = 'ingest-api-secret-2026';
    const brokenDb = {
      prepare() {
        return {
          bind() {
            return {
              all: async () => {
                throw new Error('D1_ERROR: SQLITE_BUSY internal_secret_table');
              },
              first: async () => {
                throw new Error('D1_ERROR: SQLITE_BUSY internal_secret_table');
              },
              run: async () => {
                throw new Error('D1_ERROR: SQLITE_BUSY internal_secret_table');
              },
            };
          },
          all: async () => {
            throw new Error('D1_ERROR: SQLITE_BUSY internal_secret_table');
          },
        };
      },
      batch: async () => {
        throw new Error('D1_ERROR: SQLITE_BUSY internal_secret_table');
      },
    };
    const brokenLocals = {
      runtime: { env: { INGEST_API_TOKEN: secret, DB: brokenDb } },
    } as unknown as App.Locals;

    // Malformed JSON -> 400 with no-store
    const badJsonRes = await ingestDraftsPost({
      request: new Request('https://roundfolio.net/api/ingest/drafts', {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        body: '{not-valid-json',
      }),
      locals: brokenLocals,
    } as unknown as Parameters<typeof ingestDraftsPost>[0]);
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.headers.get('Cache-Control')).toContain('no-store');

    // Zod schema failure -> 400 with concise field message
    const badSchemaRes = await ingestCompaniesPost({
      request: new Request('https://roundfolio.net/api/ingest/companies', {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ companies: [{ id: '' }] }),
      }),
      locals: brokenLocals,
    } as unknown as Parameters<typeof ingestCompaniesPost>[0]);
    expect(badSchemaRes.status).toBe(400);
    expect(badSchemaRes.headers.get('Cache-Control')).toContain('no-store');

    // D1 storage failure on companies -> 503 without leaking SQLite details
    const storageFailComp = await ingestCompaniesPost({
      request: new Request('https://roundfolio.net/api/ingest/companies', {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companies: [
            {
              id: 'us-nvda',
              entityType: 'listed_stock',
              market: 'US',
              ticker: 'NVDA',
              tvSymbol: 'NASDAQ:NVDA',
              nameKo: '엔비디아',
              nameEn: 'NVIDIA',
              aliases: ['Nvidia'],
              sectorCode: 'semiconductor_ai',
            },
          ],
        }),
      }),
      locals: brokenLocals,
    } as unknown as Parameters<typeof ingestCompaniesPost>[0]);
    expect(storageFailComp.status).toBe(503);
    expect(storageFailComp.headers.get('Cache-Control')).toContain('no-store');
    const storageFailBody = await storageFailComp.text();
    expect(storageFailBody).not.toContain('SQLITE_BUSY');
    expect(storageFailBody).not.toContain('internal_secret_table');

    // D1 storage failure on state -> 503 without leaking SQLite details
    const stateFailRes = await ingestStateGet({
      request: new Request('https://roundfolio.net/api/ingest/state', {
        method: 'GET',
        headers: { Authorization: `Bearer ${secret}` },
      }),
      locals: brokenLocals,
    } as unknown as Parameters<typeof ingestStateGet>[0]);
    expect(stateFailRes.status).toBe(503);
    expect(stateFailRes.headers.get('Cache-Control')).toContain('no-store');
    expect(await stateFailRes.text()).not.toContain('SQLITE_BUSY');
  });

  it('idempotently ingests drafts as status=draft and upserts companies with contextual guard', async () => {
    const db = createSeededTestD1();
    try {
      const compRes = await ingestCompaniesIntoD1(db, {
        companies: [
          {
            id: 'us-avgo',
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'AVGO',
            tvSymbol: 'NASDAQ:AVGO',
            nameKo: '브로드컴',
            nameEn: 'Broadcom',
            aliases: ['Broadcom'],
            sectorCode: 'semiconductor_ai',
          },
          {
            id: 'ctx-anthropic',
            entityType: 'contextual_entity',
            market: 'GLOBAL',
            ticker: 'SHOULD_BE_NULLIFIED',
            tvSymbol: 'SHOULD_BE_NULLIFIED',
            nameKo: 'Anthropic',
            nameEn: 'Anthropic',
            aliases: ['앤스로픽'],
            sectorCode: 'semiconductor_ai',
          },
        ],
      });
      expect(compRes.upserted).toBe(2);

      const ctxRow = await db
        .prepare("SELECT ticker, tv_symbol FROM companies WHERE id = 'ctx-anthropic'")
        .first<{ ticker: string | null; tv_symbol: string | null }>();
      expect(ctxRow?.ticker).toBeNull();
      expect(ctxRow?.tv_symbol).toBeNull();

      const payload = {
        drafts: [
          {
            slug: 'custom-asic-networking-bottleneck-2026',
            title: '하이퍼스케일러 자체 AI 칩이 늘수록 브로드컴이 바빠지는 이유',
            sectorCode: 'semiconductor_ai',
            signalType: 'capex_order',
            marketScope: 'US',
            sourceName: 'Reuters',
            sourceUrl: 'https://www.reuters.com/technology/custom-asic-networking-2026',
            sourcePublishedAt: '2026-11-28T00:00:00Z',
            sourceFactSummary: '빅테크 기업들이 자체 AI 가속기 설계와 고속 스위치 투자를 확대.',
            surfaceNews: '빅테크 자체 AI 칩 비중 확대 보도.',
            hiddenMechanism: '칩 수량이 늘수록 칩 간 연결(인터커넥트)과 커스텀 설계 파트너 의존도가 급증.',
            secondOrderImpact: '커스텀 ASIC 설계 및 이더넷 스위치 강자인 브로드컴의 구조적 수혜 확대.',
            counterScenario: '자체 칩 성능 지연 시 범용 GPU 회귀 가능성.',
            nonObviousScore: 4,
            issueNode: {
              slug: 'hyperscaler-custom-asic-interconnect',
              title: '하이퍼스케일러 커스텀 ASIC 및 고속 인터커넥트 확산',
              summary: '자체 AI 칩 확대가 설계 파트너와 고속 네트워킹 병목으로 전이.',
            },
            edges: [
              {
                companyId: 'us-avgo',
                entityType: 'listed_stock',
                impactDirection: 'benefit',
                rationale: '커스텀 AI ASIC 설계 및 고속 이더넷 스위치 공급 확대.',
              },
            ],
          },
        ],
        rawItems: [
          {
            id: 'raw-avgo-1',
            urlHash: 'hashavgo0000000001',
            sourceType: 'us_rss',
            sourceName: 'Reuters',
            url: 'https://www.reuters.com/technology/custom-asic-networking-2026',
            title: 'Hyperscalers expand custom AI ASIC CapEx',
            snippet: 'Custom networking spend accelerates.',
            publishedAt: '2026-11-28T00:00:00Z',
            filterStatus: 'drafted',
            triggerPattern: 'capex_order',
          },
        ],
      };

      const first = await ingestDraftsIntoD1(db, payload);
      expect(first.savedBriefings).toBe(1);
      expect(first.upsertedEdges).toBe(1);

      const second = await ingestDraftsIntoD1(db, payload);
      expect(second.savedBriefings).toBe(0);
      expect(second.skippedExisting).toBe(1);

      // Same source_url with a different AI-generated slug must ALSO be skipped (true idempotency!)
      const sameSourceDiffSlug = await ingestDraftsIntoD1(db, {
        drafts: [{ ...payload.drafts[0], slug: 'different-ai-title-slug-2026' }],
      });
      expect(sameSourceDiffSlug.savedBriefings).toBe(0);
      expect(sameSourceDiffSlug.skippedExisting).toBe(1);

      // Draft referencing only unknown/nonexistent company must NOT leave orphan 0-edge briefing
      const orphanAttempt = await ingestDraftsIntoD1(db, {
        drafts: [
          {
            ...payload.drafts[0],
            slug: 'orphan-company-draft-2026',
            sourceUrl: 'https://www.reuters.com/technology/orphan-2026',
            edges: [
              {
                companyId: 'us-does-not-exist',
                entityType: 'listed_stock',
                impactDirection: 'benefit',
                rationale: '존재하지 않는 기업 ID 테스트.',
              },
            ],
          },
        ],
      });
      expect(orphanAttempt.savedBriefings).toBe(0);

      // Invalid listed_stock (null ticker) must be rejected cleanly by Zod schema
      await expect(
        ingestCompaniesIntoD1(db, {
          companies: [
            {
              id: 'us-broken',
              entityType: 'listed_stock',
              market: 'US',
              ticker: null,
              tvSymbol: null,
              nameKo: '깨진종목',
              nameEn: 'Broken',
            },
          ],
        }),
      ).rejects.toThrow();

      const savedRow = await db
        .prepare(
          "SELECT status, editorial_track, published_at, body_markdown, surface_news, second_order_impact, research_pack_json FROM briefings WHERE slug = 'custom-asic-networking-bottleneck-2026'",
        )
        .first<{
          status: string;
          editorial_track: string;
          published_at: string | null;
          body_markdown: string;
          surface_news: string;
          second_order_impact: string;
          research_pack_json: string;
        }>();
      expect(savedRow?.status).toBe('draft');
      expect(savedRow?.editorial_track).toBe('industry');
      expect(savedRow?.published_at).toBeNull();
      // Public prose fields MUST be isolated to '' on AI draft ingest!
      expect(savedRow?.body_markdown).toBe('');
      expect(savedRow?.surface_news).toBe('');
      expect(savedRow?.second_order_impact).toBe('');
      expect(JSON.parse(savedRow?.research_pack_json ?? '{}').draftCausalSummary?.secondOrderImpact).toContain(
        '브로드컴',
      );

      // Engine B /api/ingest/drafts schema rejects tools_faq or autoPublish: true
      await expect(
        ingestDraftsIntoD1(db, {
          drafts: [
            {
              ...payload.drafts[0],
              slug: 'forbidden-tools-faq-engine-b',
              sourceUrl: 'https://www.reuters.com/technology/forbidden-tools-faq',
              editorialTrack: 'tools_faq',
            },
          ],
        }),
      ).rejects.toThrow();
      await expect(
        ingestDraftsIntoD1(db, {
          drafts: [
            {
              ...payload.drafts[0],
              slug: 'forbidden-autopub-engine-b',
              sourceUrl: 'https://www.reuters.com/technology/forbidden-autopub',
              autoPublish: true,
            },
          ],
        }),
      ).rejects.toThrow();

      // Re-ingesting a company whose (market, ticker) already exists under a different id must update in-place cleanly
      await db
        .prepare(
          `INSERT INTO companies (id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code, is_active)
           VALUES ('manual-orcl', 'listed_stock', 'US', 'ORCL', 'NYSE:ORCL', 'Manual Oracle', 'Oracle', '[]', 'other', 1)`,
        )
        .run();
      const conflictRes = await ingestCompaniesIntoD1(db, {
        companies: [
          {
            id: 'us-orcl',
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'ORCL',
            tvSymbol: 'NYSE:ORCL',
            nameKo: '오라클',
            nameEn: 'Oracle Corporation',
            aliases: ['Oracle'],
            sectorCode: 'semiconductor_ai',
          },
        ],
      });
      expect(conflictRes.upserted).toBe(1);
      const orclRow = await db
        .prepare("SELECT id, name_ko FROM companies WHERE market = 'US' AND ticker = 'ORCL'")
        .first<{ id: string; name_ko: string }>();
      expect(orclRow).toEqual({ id: 'manual-orcl', name_ko: '오라클' });

      // Atomic draft ingest rollback: if edge insert fails inside the batch, zero orphan briefing/issue remains (RSI Cycle 31)
      await db.exec('DROP TABLE issue_company_edges');
      await expect(
        ingestDraftsIntoD1(db, {
          drafts: [
            {
              ...payload.drafts[0],
              slug: 'atomic-rollback-draft-2026',
              sourceUrl: 'https://www.reuters.com/technology/atomic-rollback-2026',
              issueNode: {
                slug: 'atomic-rollback-issue-2026',
                title: '원자적 롤백 검증 이슈',
                summary: '롤백 확인용 이슈 요약입니다.',
              },
            },
          ],
        }),
      ).rejects.toThrow();
      const orphanBriefing = await db
        .prepare("SELECT id FROM briefings WHERE slug = 'atomic-rollback-draft-2026'")
        .first();
      const orphanIssue = await db
        .prepare("SELECT id FROM issue_nodes WHERE slug = 'atomic-rollback-issue-2026'")
        .first();
      expect(orphanBriefing).toBeNull();
      expect(orphanIssue).toBeNull();
    } finally {
      db.close();
    }
  });

  it('sanitizes NaN/negative cache TTLs in setPublicCacheHeaders and rejects opaque/control-char origins in resolveSiteOrigin (RSI Cycle 52)', () => {
    const h = new Headers();
    setPublicCacheHeaders(h, {
      browserMaxAge: Number.NaN,
      edgeMaxAge: -50,
      staleWhileRevalidate: 120.9,
    });
    expect(h.get('Cache-Control')).toBe('public, max-age=0, must-revalidate, s-maxage=0');
    expect(h.get('CDN-Cache-Control')).toBe('public, max-age=0, stale-while-revalidate=120');

    const h2 = new Headers();
    setPublicCacheHeaders(h2, {
      browserMaxAge: 60.8,
      edgeMaxAge: Number.POSITIVE_INFINITY,
      staleWhileRevalidate: Number.NaN,
    });
    expect(h2.get('Cache-Control')).toBe('public, max-age=60, s-maxage=300, stale-while-revalidate=600');

    expect(
      resolveSiteOrigin('https://roundfolio.net\r\nX-Injected: 1', new URL('https://fallback.example/a')),
    ).toBe('https://fallback.example');
    expect(resolveSiteOrigin('javascript:alert(1)', new URL('data:text/plain,hello'))).toBe(
      'https://roundfolio.net',
    );
    expect(resolveSiteOrigin('https://roundfolio.net/trailing/', new URL('http://localhost:4321'))).toBe(
      'https://roundfolio.net',
    );
    expect(
      resolveSiteOrigin('https://user:secret@evil.example', new URL('https://roundfolio.net/notes')),
    ).toBe('https://roundfolio.net');
  });

  it('deduplicates intra-batch duplicate (market, ticker) companies with last-write-wins canonical id (RSI Cycle 67)', async () => {
    const db = createSeededTestD1();
    try {
      const res = await ingestCompaniesIntoD1(db, {
        companies: [
          {
            id: 'legacy-pltr',
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'pltr',
            tvSymbol: 'NASDAQ:PLTR',
            nameKo: '구 팔란티어',
            nameEn: 'Old Palantir',
            aliases: [],
            sectorCode: 'semiconductor_ai',
          },
          {
            id: 'us-pltr',
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'PLTR',
            tvSymbol: 'NASDAQ:PLTR',
            nameKo: '팔란티어',
            nameEn: 'Palantir Technologies',
            aliases: ['Palantir'],
            sectorCode: 'semiconductor_ai',
          },
          // Same id re-assigned to a new ticker, followed by another id taking the old ticker
          {
            id: 'us-reassigned',
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'OLDT',
            tvSymbol: 'NYSE:OLDT',
            nameKo: '구티커',
            nameEn: 'Old Ticker',
            aliases: [],
            sectorCode: 'other',
          },
          {
            id: 'us-reassigned',
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'NEWT',
            tvSymbol: 'NYSE:NEWT',
            nameKo: '신티커',
            nameEn: 'New Ticker',
            aliases: [],
            sectorCode: 'other',
          },
          {
            id: 'us-oldt-new',
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'OLDT',
            tvSymbol: 'NYSE:OLDT',
            nameKo: '구티커승계',
            nameEn: 'Old Ticker Successor',
            aliases: [],
            sectorCode: 'other',
          },
        ],
      });
      expect(res.upserted).toBe(3);

      const pltr = await db
        .prepare("SELECT id, name_ko FROM companies WHERE market = 'US' AND UPPER(ticker) = 'PLTR'")
        .first<{ id: string; name_ko: string }>();
      expect(pltr).toEqual({ id: 'us-pltr', name_ko: '팔란티어' });

      const newt = await db
        .prepare("SELECT id, name_ko FROM companies WHERE market = 'US' AND ticker = 'NEWT'")
        .first<{ id: string; name_ko: string }>();
      expect(newt).toEqual({ id: 'us-reassigned', name_ko: '신티커' });

      const oldt = await db
        .prepare("SELECT id, name_ko FROM companies WHERE market = 'US' AND UPPER(ticker) = 'OLDT'")
        .first<{ id: string; name_ko: string }>();
      expect(oldt).toEqual({ id: 'us-oldt-new', name_ko: '구티커승계' });
    } finally {
      db.close();
    }
  });

  it('truncates raw_items.snippet surrogate-safely at 1000 chars and rejects dot-dot stock-chart symbols (RSI Cycle 78)', async () => {
    const db = createSeededTestD1();
    try {
      const emojiBoundarySnippet = `${'a'.repeat(999)}📊tail`;
      await ingestDraftsIntoD1(db, {
        drafts: [],
        rawItems: [
          {
            id: 'raw-surrogate-c78',
            urlHash: 'hashsurrogate00001',
            sourceType: 'us_rss',
            sourceName: 'Reuters',
            url: 'https://www.reuters.com/technology/surrogate-boundary-c78',
            title: 'Surrogate boundary test',
            snippet: emojiBoundarySnippet,
            publishedAt: '2026-12-21T00:00:00Z',
            filterStatus: 'collected',
            triggerPattern: 'none',
          },
        ],
      });
      const row = await db
        .prepare("SELECT snippet FROM raw_items WHERE id = 'raw-surrogate-c78'")
        .first<{ snippet: string }>();
      expect(row?.snippet.length).toBe(999);
      expect(row?.snippet.isWellFormed()).toBe(true);
    } finally {
      db.close();
    }

    const badSymRes = await stockChartGet({
      locals: {} as App.Locals,
      url: new URL('https://roundfolio.net/api/stock-chart?symbol=NASDAQ:..'),
    } as Parameters<typeof stockChartGet>[0]);
    expect(badSymRes.status).toBe(400);
    expect(badSymRes.headers.get('Cache-Control')).toContain('no-store');
  });

  it('returns more than 20 recentEditDiffs by default (up to 100) and clamps ?editLogsLimit= on /api/ingest/state', async () => {
    const db = createSeededTestD1();
    const secret = 'ingest-state-limit-secret';
    const locals = {
      runtime: { env: { INGEST_API_TOKEN: secret, DB: db } },
    } as unknown as App.Locals;

    try {
      await db
        .prepare(
          `INSERT INTO briefings (id, slug, status, title, sector_code, signal_type, market_scope, region_scope, source_name, source_url, source_published_at, source_fact_summary, surface_news, hidden_mechanism, second_order_impact, counter_scenario, non_obvious_score)
           VALUES ('brf-limit-1', 'limit-test-briefing', 'published', '한도 테스트 글', 'other', 'contrarian', 'US_KR', 'US_KR', 'NTS', 'https://www.nts.go.kr/', '2026-12-23T00:00:00Z', '', '', '', '', '', 4)`,
        )
        .run();

      for (let i = 1; i <= 25; i += 1) {
        const ts = `2026-12-23T09:${String(i).padStart(2, '0')}:00.000Z`;
        await db
          .prepare(
            `INSERT INTO briefing_edit_logs (id, briefing_id, slug, changed_fields_json, diffs_json, edit_reason, learn_style, created_at)
             VALUES (?, 'brf-limit-1', 'limit-test-briefing', '["summary"]', ?, '', 1, ?)`,
          )
          .bind(
            `edit-limit-${i}`,
            JSON.stringify([{ field: 'summary', label: '부제', before: `전 ${i}`, after: `후 ${i}` }]),
            ts,
          )
          .run();
      }

      const defaultRes = await ingestStateGet({
        request: new Request('https://roundfolio.net/api/ingest/state', {
          headers: { Authorization: `Bearer ${secret}` },
        }),
        locals,
      } as unknown as Parameters<typeof ingestStateGet>[0]);
      expect(defaultRes.status).toBe(200);
      const defaultData = (await defaultRes.json()) as { recentEditDiffs: Array<{ id: string }> };
      expect(defaultData.recentEditDiffs.length).toBeGreaterThanOrEqual(25);

      const limitedRes = await ingestStateGet({
        request: new Request('https://roundfolio.net/api/ingest/state?editLogsLimit=5', {
          headers: { Authorization: `Bearer ${secret}` },
        }),
        locals,
      } as unknown as Parameters<typeof ingestStateGet>[0]);
      expect(limitedRes.status).toBe(200);
      const limitedData = (await limitedRes.json()) as { recentEditDiffs: Array<{ id: string }> };
      expect(limitedData.recentEditDiffs).toHaveLength(5);
    } finally {
      db.close();
    }
  });
});
