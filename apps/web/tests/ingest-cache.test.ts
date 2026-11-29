import { describe, expect, it } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { verifyBearerToken } from '../src/lib/auth.js';
import { ingestCompaniesIntoD1, ingestDraftsIntoD1 } from '../src/lib/admin-service.js';
import {
  collectCompanyDetailPaths,
  getCorePublicPaths,
  purgeCloudflareCache,
} from '../src/lib/cache-purge.js';

describe('Phase 3 ingest API security, idempotency & Cloudflare Cache Purge (Task 18)', () => {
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
            title: '하이퍼스케일러 자체 AI 칩 확산 — 커스텀 ASIC·고속 네트워킹 병목',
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

      // collectCompanyDetailPaths resolves listed stock routes & excludes contextual entities
      const compPaths = await collectCompanyDetailPaths(db, ['us-avgo', 'kr-005930', 'ctx-anthropic']);
      expect(compPaths.sort()).toEqual(['/companies/kr/005930', '/companies/us/AVGO']);

      const savedRow = await db
        .prepare(
          "SELECT status, published_at, body_markdown, surface_news, second_order_impact, research_pack_json FROM briefings WHERE slug = 'custom-asic-networking-bottleneck-2026'",
        )
        .first<{
          status: string;
          published_at: string | null;
          body_markdown: string;
          surface_news: string;
          second_order_impact: string;
          research_pack_json: string;
        }>();
      expect(savedRow?.status).toBe('draft');
      expect(savedRow?.published_at).toBeNull();
      // Public prose fields MUST be isolated to '' on AI draft ingest!
      expect(savedRow?.body_markdown).toBe('');
      expect(savedRow?.surface_news).toBe('');
      expect(savedRow?.second_order_impact).toBe('');
      expect(JSON.parse(savedRow?.research_pack_json ?? '{}').draftCausalSummary?.secondOrderImpact).toContain(
        '브로드컴',
      );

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
    } finally {
      db.close();
    }
  });

  it('calls Cloudflare Zone Cache Purge API with exact URLs and no-ops safely in local env', async () => {
    // Local no-op when zone credentials missing
    const noopRes = await purgeCloudflareCache(getCorePublicPaths(['/briefings/test']), {
      PUBLIC_SITE_URL: 'http://localhost:4321',
    });
    expect(noopRes.noop).toBe(true);
    expect(noopRes.purged).toBe(false);

    // Production purge payload verification
    let capturedUrl = '';
    let capturedBody: { files?: string[] } = {};
    let capturedAuth = '';
    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body ?? '{}'));
      capturedAuth = (init?.headers as Record<string, string>)?.Authorization ?? '';
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    };

    const prodRes = await purgeCloudflareCache(
      getCorePublicPaths(['/briefings/dell-ai-server']),
      {
        PUBLIC_SITE_URL: 'https://radar.example.com',
        CLOUDFLARE_ZONE_ID: 'zone-abc',
        CLOUDFLARE_CACHE_PURGE_TOKEN: 'purge-secret',
      },
      mockFetch,
    );

    expect(prodRes.purged).toBe(true);
    expect(prodRes.noop).toBe(false);
    expect(capturedUrl).toBe('https://api.cloudflare.com/client/v4/zones/zone-abc/purge_cache');
    expect(capturedAuth).toBe('Bearer purge-secret');
    expect(capturedBody.files).toEqual([
      'https://radar.example.com/',
      'https://radar.example.com/about',
      'https://radar.example.com/privacy',
      'https://radar.example.com/sitemap.xml',
      'https://radar.example.com/rss.xml',
      'https://radar.example.com/ads.txt',
      'https://radar.example.com/map',
      'https://radar.example.com/columns',
      'https://radar.example.com/briefings/dell-ai-server',
    ]);
  });
});
