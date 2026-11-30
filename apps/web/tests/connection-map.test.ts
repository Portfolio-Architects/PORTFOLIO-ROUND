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
    } finally {
      db.close();
    }
  });
});
