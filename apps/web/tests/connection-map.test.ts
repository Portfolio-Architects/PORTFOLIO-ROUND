import { describe, expect, it } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { fetchPublicConnectionGraph } from '../src/lib/queries/graph.js';

describe('Structured directional flow connection map queries (Task 12)', () => {
  it('renders US-KR cross-border, KR-only, and contextual entities while hiding draft-only & hidden edges', async () => {
    const db = createSeededTestD1();
    try {
      const graph = await fetchPublicConnectionGraph(db);

      // Draft issue (iss-liquid-cooling tied only to draft briefing) MUST NOT appear!
      expect(graph.issues.some((i) => i.id === 'iss-liquid-cooling')).toBe(false);

      // Dell -> Memory 3 + OpenAI contextual entity appears as US_KR
      const memoryIssue = graph.issues.find((i) => i.id === 'iss-memory-pricing');
      expect(memoryIssue).toBeDefined();
      expect(memoryIssue?.marketScope).toBe('US_KR');
      expect(memoryIssue?.edges.some((e) => e.company.id === 'ctx-openai' && e.company.ticker === null)).toBe(true);

      // KR-only shipyard issue naturally has marketScope = KR (no forced US link!)
      const shipyard = graph.issues.find((i) => i.id === 'iss-eco-shipyard');
      expect(shipyard?.marketScope).toBe('KR');

      // Related editor columns attached by company ID
      expect(graph.columnsByCompany['kr-005930']?.length).toBeGreaterThanOrEqual(1);

      // Marking an edge hidden immediately excludes it from public graph
      await db.prepare("UPDATE issue_company_edges SET hidden_by_admin = 1 WHERE id = 'edge-04'").run();
      const afterHide = await fetchPublicConnectionGraph(db);
      const updatedMem = afterHide.issues.find((i) => i.id === 'iss-memory-pricing');
      expect(updatedMem?.edges.some((e) => e.id === 'edge-04')).toBe(false);

      // Deactivating a company excludes its edges/columns from public graph (RSI Cycle 26)
      await db.prepare("UPDATE companies SET is_active = 0 WHERE id = 'kr-005930'").run();
      const afterDeactivate = await fetchPublicConnectionGraph(db);
      const memAfterDeactivate = afterDeactivate.issues.find((i) => i.id === 'iss-memory-pricing');
      expect(memAfterDeactivate?.edges.some((e) => e.companyId === 'kr-005930')).toBe(false);
      expect(afterDeactivate.columnsByCompany['kr-005930']).toBeUndefined();

      // GLOBAL-only issue derives marketScope = GLOBAL (not US)
      const globalComp = await db
        .prepare("SELECT id FROM companies WHERE market = 'GLOBAL' AND is_active = 1 LIMIT 1")
        .first<{ id: string }>();
      expect(globalComp?.id).toBeTruthy();
      await db
        .prepare(`
          INSERT INTO issue_nodes (id, slug, title, sector_code, summary, hidden_by_admin)
          VALUES ('iss-global-mlcc', 'global-mlcc', '글로벌 MLCC 공급', 'semiconductor_ai', '요약', 0)
        `)
        .run();
      await db
        .prepare(`
          INSERT INTO issue_company_edges (id, issue_id, company_id, briefing_id, impact_direction, rationale, is_manual, hidden_by_admin)
          VALUES ('edge-global-1', 'iss-global-mlcc', ?, NULL, 'benefit', '무라타 수혜', 1, 0)
        `)
        .bind(globalComp!.id)
        .run();
      const withGlobal = await fetchPublicConnectionGraph(db);
      const globalIssue = withGlobal.issues.find((i) => i.id === 'iss-global-mlcc');
      expect(globalIssue?.marketScope).toBe('GLOBAL');

      // US-only or KR-only listed issue referencing contextual_entity (market='GLOBAL') derives US/KR, not GLOBAL (RSI Cycle 67)
      await db
        .prepare(`
          INSERT INTO issue_nodes (id, slug, title, sector_code, summary, hidden_by_admin)
          VALUES ('iss-us-with-ctx', 'us-with-ctx', '미국 AI 전력 이슈', 'semiconductor_ai', '요약', 0)
        `)
        .run();
      await db
        .prepare(`
          INSERT INTO issue_company_edges (id, issue_id, company_id, briefing_id, impact_direction, rationale, is_manual, hidden_by_admin)
          VALUES
            ('edge-us-ctx-1', 'iss-us-with-ctx', 'us-dell', NULL, 'benefit', '미국 상장사', 1, 0),
            ('edge-us-ctx-2', 'iss-us-with-ctx', 'ctx-openai', NULL, 'watch', '맥락 엔티티', 1, 0)
        `)
        .run();
      const withUsCtx = await fetchPublicConnectionGraph(db);
      expect(withUsCtx.issues.find((i) => i.id === 'iss-us-with-ctx')?.marketScope).toBe('US');

      // Unsafe briefing source_url (e.g. javascript:) is sanitized to null before reaching client islands (RSI Cycle 72)
      await db
        .prepare("UPDATE briefings SET source_url = 'javascript:alert(1)' WHERE id = 'brf-dell-memory-01'")
        .run();
      const afterUnsafeSource = await fetchPublicConnectionGraph(db);
      const memSanitized = afterUnsafeSource.issues.find((i) => i.id === 'iss-memory-pricing');
      expect(memSanitized?.edges.some((e) => e.briefingId === 'brf-dell-memory-01')).toBe(true);
      for (const edge of memSanitized?.edges ?? []) {
        if (edge.briefingId === 'brf-dell-memory-01') {
          expect(edge.briefingSourceUrl).toBeNull();
        }
      }

      // Prototype-named company_id in column_companies never collides with Object.prototype (RSI Cycle 82)
      await db
        .prepare(
          `INSERT INTO companies (id, entity_type, market, ticker, tv_symbol, name_ko, name_en, is_active)
           VALUES ('constructor', 'contextual_entity', 'GLOBAL', NULL, NULL, '테스트엔티티', 'Test', 1)`,
        )
        .run();
      await db
        .prepare(
          `INSERT INTO column_companies (column_id, company_id)
           SELECT id, 'constructor' FROM columns WHERE status = 'published' LIMIT 1`,
        )
        .run();
      const withProtoCompany = await fetchPublicConnectionGraph(db);
      expect(Array.isArray(withProtoCompany.columnsByCompany.constructor)).toBe(true);
      expect(withProtoCompany.columnsByCompany.constructor).toHaveLength(1);

      // RSI Cycle 95: unknown/legacy sector_code on issue_nodes & columns normalizes to 'other'
      const legacySectorDb = {
        prepare(sql: string) {
          return {
            all: async () => {
              if (sql.includes('FROM issue_company_edges')) {
                return {
                  results: [
                    {
                      edge_id: 'e-legacy',
                      issue_id: 'iss-legacy',
                      company_id: 'us-dell',
                      impact_direction: 'benefit',
                      rationale: '요약',
                      briefing_id: null,
                      issue_slug: 'legacy-issue',
                      issue_title: '레거시 섹터 이슈',
                      issue_sector: 'legacy_unknown_sector',
                      issue_summary: '',
                      entity_type: 'listed_stock',
                      market: 'US',
                      ticker: 'DELL',
                      tv_symbol: 'NYSE:DELL',
                      name_ko: '델',
                      name_en: 'Dell',
                      briefing_slug: null,
                      briefing_title: null,
                      source_name: null,
                      source_url: null,
                      signal_type: null,
                      briefing_published_at: null,
                    },
                  ],
                };
              }
              return {
                results: [
                  {
                    company_id: 'us-dell',
                    column_id: 'col-legacy',
                    slug: 'legacy-col',
                    title: '레거시 칼럼',
                    summary: '',
                    sector_code: 'corrupted_sector',
                    published_at: '2026-12-20T00:00:00Z',
                  },
                ],
              };
            },
          };
        },
      } as unknown as Parameters<typeof fetchPublicConnectionGraph>[0];
      const normalizedGraph = await fetchPublicConnectionGraph(legacySectorDb);
      expect(normalizedGraph.issues[0]?.sectorCode).toBe('other');
      expect(normalizedGraph.columnsByCompany['us-dell']?.[0]?.sectorCode).toBe('other');
    } finally {
      db.close();
    }
  });
});
