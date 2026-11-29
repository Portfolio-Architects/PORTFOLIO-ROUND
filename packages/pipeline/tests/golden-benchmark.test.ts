import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import type { AiBriefingOutput } from '@second-order/shared';
import type { RawCollectedItem } from '../src/collectors/types.js';
import type { ReasoningEngine } from '../src/ai/llm-client.js';
import { runFourStagePipeline } from '../src/run-pipeline.js';
import { saveDraftsToLocalSqlite } from '../src/storage/save-drafts.js';

interface GoldenFixture {
  caseId: string;
  expected: 'PASS' | 'REJECT';
  expectedGate?: string;
  expectedMarketScope?: 'US' | 'KR' | 'US_KR';
  item: RawCollectedItem;
  mockAiOutput: AiBriefingOutput;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtures: GoldenFixture[] = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'fixtures', 'golden-articles.json'), 'utf-8'),
);

function createMigratedInMemoryDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  const webMigrationsDir = path.resolve(__dirname, '../../../apps/web/migrations');
  const migrationFiles = fs
    .readdirSync(webMigrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of migrationFiles) {
    db.exec(fs.readFileSync(path.join(webMigrationsDir, file), 'utf-8'));
  }
  return db;
}

describe('Golden Benchmark (Dell -> Memory 3 PASS, obvious 1st-order REJECT, hallucinated ticker REJECT)', () => {
  it('evaluates all golden cases accurately and saves passing drafts ONLY as status=draft', async () => {
    const outputByUrl = new Map<string, AiBriefingOutput>(
      fixtures.map((f) => [f.item.url, f.mockAiOutput]),
    );

    const mockEngine: ReasoningEngine = {
      async analyzeSecondOrder(item) {
        const out = outputByUrl.get(item.url);
        if (!out) throw new Error(`No fixture output for ${item.url}`);
        return { output: out, provider: 'mock', fallbackUsed: false };
      },
    };

    const summary = await runFourStagePipeline({
      precollectedItems: fixtures.map((f) => f.item),
      reasoningEngine: mockEngine,
      skipTransientFetch: true,
    });

    // Exactly 2 golden cases PASS (Dell->Memory 3, OpenAI->Vertiv/Eaton), 2 REJECT
    expect(summary.verifiedDrafts).toHaveLength(2);
    expect(summary.rejectedCandidates).toHaveLength(2);

    const dellDraft = summary.verifiedDrafts.find((d) => d.sourceUrl.includes('dell-ai-server'));
    expect(dellDraft).toBeDefined();
    expect(dellDraft?.marketScope).toBe('US_KR');
    expect(dellDraft?.nonObviousScore).toBe(5);
    expect(dellDraft?.edges.map((e) => e.companyId).sort()).toEqual([
      'kr-000660',
      'kr-005930',
      'us-dell',
      'us-mu',
    ]);

    const openAiDraft = summary.verifiedDrafts.find((d) => d.sourceUrl.includes('openai-datacenter'));
    expect(openAiDraft).toBeDefined();
    // Reconciled automatically to US (no KR listed stock!) while preserving contextual OpenAI
    expect(openAiDraft?.marketScope).toBe('US');
    expect(openAiDraft?.edges.find((e) => e.companyId === 'ctx-openai')?.entityType).toBe(
      'contextual_entity',
    );

    const obviousReject = summary.rejectedCandidates.find((r) =>
      r.sourceUrl.includes('nvidia-capex'),
    );
    expect(obviousReject?.gate).toBe('non_obviousness');

    const fakeTickerReject = summary.rejectedCandidates.find((r) =>
      r.sourceUrl.includes('power-grid-transformer-bottleneck-test'),
    );
    expect(fakeTickerReject?.gate).toBe('company_master');

    // Stage 4 persistence check: MUST be saved strictly as status='draft' and hidden from public query
    const db = createMigratedInMemoryDb();
    try {
      const saveRes = saveDraftsToLocalSqlite(
        db,
        summary.verifiedDrafts,
        summary.rawItemAudit,
        summary.newContextualEntities,
      );
      expect(saveRes.savedBriefings).toBe(2);

      // Idempotent second save must not duplicate even if AI generates a different title/slug for the same source_url
      const secondSave = saveDraftsToLocalSqlite(
        db,
        summary.verifiedDrafts.map((d) => ({ ...d, slug: `${d.slug}-alt-title` })),
        summary.rawItemAudit,
        summary.newContextualEntities,
      );
      expect(secondSave.savedBriefings).toBe(0);
      expect(secondSave.skippedExisting).toBe(2);

      const publishedCount = db
        .prepare("SELECT COUNT(*) AS cnt FROM briefings WHERE status = 'published'")
        .get() as { cnt: number };
      expect(publishedCount.cnt).toBe(0);

      const draftCount = db
        .prepare("SELECT COUNT(*) AS cnt FROM briefings WHERE status = 'draft' AND published_at IS NULL")
        .get() as { cnt: number };
      expect(draftCount.cnt).toBe(2);

      // Pivot Section 4 #3 isolation check: public prose columns MUST be '' and AI data isolated in research_pack_json!
      const isolatedRows = db
        .prepare(
          "SELECT body_markdown, summary, surface_news, hidden_mechanism, second_order_impact, counter_scenario, research_pack_json FROM briefings WHERE status = 'draft'",
        )
        .all() as Array<Record<string, string>>;
      for (const r of isolatedRows) {
        expect(r.body_markdown).toBe('');
        expect(r.summary).toBe('');
        expect(r.surface_news).toBe('');
        expect(r.hidden_mechanism).toBe('');
        expect(r.second_order_impact).toBe('');
        expect(r.counter_scenario).toBe('');
        const pack = JSON.parse(r.research_pack_json ?? '{}');
        expect(pack.sourceReadMode).toBe('snippet_only');
        expect(pack.draftCausalSummary?.secondOrderImpact?.length).toBeGreaterThan(10);
      }
    } finally {
      db.close();
    }
  });
});
