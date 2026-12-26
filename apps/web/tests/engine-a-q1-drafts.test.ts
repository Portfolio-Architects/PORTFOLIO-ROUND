import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  IngestEditorialDraftRequestSchema,
  type IngestEditorialDraftRequest,
} from '@second-order/shared';
import { validateEditorialDraft } from '../../../scripts/growth-rsi/draft-validator.js';
import { ingestEditorialDraftIntoD1 } from '../src/lib/editorial-draft-ingest.js';
import {
  evaluateEngineAAutoPublishGate,
  isApprovedOfficialSourceUrl,
  type ExistingPublishedBriefingRef,
} from '../src/lib/engine-a-publish-gate.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { renderSafeMarkdown } from '../src/lib/markdown.js';
import { fetchBriefingBySlug, fetchPublishedBriefingBySlug } from '../src/lib/queries/details.js';
import { classifyToolFaqBucket } from '../src/lib/seo/internal-links.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const DRAFTS_DIR = path.join(REPO_ROOT, 'editorial', 'growth-reports', 'drafts');
const AS_OF_NOW = '2026-12-26';

interface Q1DraftSpec {
  slug: string;
  filename: string;
  expectedMarketScope: 'KR' | 'US_KR';
  expectedCanonicalKey: string;
  expectedPrimaryHub: string;
  expectedFaqBucket: 'tax-saving-accounts' | 'us-stock-tax';
  requiredLinks: readonly string[];
}

const Q1_ENGINE_A_DRAFTS: readonly Q1DraftSpec[] = [
  {
    slug: 'isa-maturity-pension-transfer-300m-tax-credit-2026',
    filename: 'isa-maturity-pension-transfer-300m-tax-credit-2026.json',
    expectedMarketScope: 'KR',
    expectedCanonicalKey: 'isa-maturity-pension-transfer-300m-2026',
    expectedPrimaryHub: '/tools/tax-saving-accounts',
    expectedFaqBucket: 'tax-saving-accounts',
    requiredLinks: [
      '/tools/tax-saving-accounts',
      '/tools/productive-isa',
      '/tools/us-etf-real-cost',
    ],
  },
  {
    slug: 'us-stock-tax-loss-harvesting-rebuy-250m-rule',
    filename: 'us-stock-tax-loss-harvesting-rebuy-250m-rule.json',
    expectedMarketScope: 'US_KR',
    expectedCanonicalKey: 'us-stock-tax-loss-harvesting-rebuy-250m',
    expectedPrimaryHub: '/tools/us-stock-tax',
    expectedFaqBucket: 'us-stock-tax',
    requiredLinks: [
      '/tools/us-stock-tax',
      '/tools/dependent-1m-check',
      '/tools/scenarios/us-stock-tax-gain-10m',
      '/tools/scenarios/us-stock-tax-fifo-vs-moving-average',
    ],
  },
];

function readDraftJson(filename: string): Record<string, unknown> {
  const fullPath = path.join(DRAFTS_DIR, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as Record<string, unknown>;
}

function loadAllDraftComparisonRefs(): ExistingPublishedBriefingRef[] {
  const files = fs.readdirSync(DRAFTS_DIR).filter((name) => name.endsWith('.json')).sort();
  return files.map((name) => {
    const parsed = IngestEditorialDraftRequestSchema.parse(readDraftJson(name));
    return {
      slug: parsed.slug,
      title: parsed.title,
      bodyMarkdown: parsed.bodyMarkdown,
      canonicalKey: parsed.canonicalKey || null,
    };
  });
}

describe('Q1 Engine A (tools_faq) evergreen draft verification', () => {
  it('parses both Q1 drafts cleanly against IngestEditorialDraftRequestSchema with 1st-party official sources', () => {
    const seenCanonicalKeys = new Set<string>();

    for (const spec of Q1_ENGINE_A_DRAFTS) {
      const raw = readDraftJson(spec.filename);
      const parsed = IngestEditorialDraftRequestSchema.safeParse(raw);
      expect(parsed.success, `${spec.slug}: schema parse failed`).toBe(true);
      if (!parsed.success) continue;

      const data = parsed.data;
      expect(data.slug).toBe(spec.slug);
      expect(data.editorialTrack).toBe('tools_faq');
      expect(data.sectorCode).toBe('other');
      expect(data.marketScope).toBe(spec.expectedMarketScope);
      expect(data.asOfDate).toBe(AS_OF_NOW);
      expect(data.sourcePublishedAt).toBe(AS_OF_NOW);
      expect(data.canonicalKey).toBe(spec.expectedCanonicalKey);
      expect(seenCanonicalKeys.has(data.canonicalKey)).toBe(false);
      seenCanonicalKeys.add(data.canonicalKey);

      expect(isApprovedOfficialSourceUrl(data.sourceUrl)).toBe(true);
      expect(data.officialSources.length).toBeGreaterThanOrEqual(2);
      for (const src of data.officialSources) {
        expect(isApprovedOfficialSourceUrl(src.url), `${spec.slug}: unapproved URL ${src.url}`).toBe(
          true,
        );
      }
      expect(data.checkpoints.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('passes validateEditorialDraft with zero style violations, 2+ tables, 1+ chart, and clean markdown links', () => {
    for (const spec of Q1_ENGINE_A_DRAFTS) {
      const raw = readDraftJson(spec.filename);
      const parsed = IngestEditorialDraftRequestSchema.parse(raw);
      const report = validateEditorialDraft(raw);

      expect(report.issues, `${spec.slug}: unexpected validation issues`).toEqual([]);
      expect(report.ok).toBe(true);
      expect(report.highSeverityStyleCount).toBe(0);
      expect(report.stylePenalty).toBe(0);
      expect(report.readableCharCount).toBeGreaterThanOrEqual(2000);
      expect(report.readableCharCount).toBeLessThanOrEqual(2600);
      expect(report.tableCount).toBeGreaterThanOrEqual(2);
      expect(report.chartCount).toBeGreaterThanOrEqual(1);
      expect(report.matchedHubs).toContain(spec.expectedPrimaryHub);

      // Verify contextual links to primary calculator hub & companion hubs/scenarios
      for (const href of spec.requiredLinks) {
        expect(parsed.bodyMarkdown, `${spec.slug}: missing link ${href}`).toContain(`](${href})`);
      }

      // Guard against CommonMark right-flanking hazards: `)**[가-힣]` or `%**[가-힣]`
      expect(parsed.bodyMarkdown).not.toMatch(/[)%](\*\*)[가-힣]/);

      // Confirm safe HTML rendering produces valid SVG/chart output without fallback or raw leaks
      const rendered = renderSafeMarkdown(parsed.bodyMarkdown);
      expect(rendered.html).not.toContain('data-editorial-chart="fallback"');
      expect(rendered.html).toContain('editorial-chart');

      // Confirm deterministic FAQ bucket routing on /tools
      const bucket = classifyToolFaqBucket({
        slug: parsed.slug,
        title: parsed.title,
        summary: parsed.summary,
        bodyMarkdown: parsed.bodyMarkdown,
        sectorCode: parsed.sectorCode,
        editorialTrack: parsed.editorialTrack,
        marketScope: parsed.marketScope,
        publishedAt: AS_OF_NOW,
      });
      expect(bucket).toBe(spec.expectedFaqBucket);
    }
  });

  it('passes evaluateEngineAAutoPublishGate against all existing drafts and seeded published briefings', async () => {
    const db = createSeededTestD1();
    try {
      const seededRows = await db
        .prepare("SELECT slug, title, body_markdown FROM briefings WHERE status = 'published'")
        .all<{ slug: string; title: string; body_markdown: string }>();

      const seededRefs: ExistingPublishedBriefingRef[] = (seededRows.results ?? []).map((row) => ({
        slug: row.slug,
        title: row.title ?? '',
        bodyMarkdown: row.body_markdown ?? '',
        canonicalKey: null,
      }));
      const allDraftRefs = loadAllDraftComparisonRefs();
      const combinedRefs = [...seededRefs, ...allDraftRefs];

      for (const spec of Q1_ENGINE_A_DRAFTS) {
        const draft: IngestEditorialDraftRequest = IngestEditorialDraftRequestSchema.parse(
          readDraftJson(spec.filename),
        );
        const gate = evaluateEngineAAutoPublishGate(draft, combinedRefs, {
          nowDate: AS_OF_NOW,
        });

        expect(gate.reasons, `${spec.slug}: gate failed`).toEqual([]);
        expect(gate.ok).toBe(true);
        expect(gate.engineBLocked).toBe(false);
        expect(gate.resolvedTrack).toBe('tools_faq');
        expect(gate.metrics.readableCharCount).toBeGreaterThanOrEqual(1500);
        expect(gate.metrics.hasTable).toBe(true);
        expect(gate.metrics.hasChart).toBe(true);
        expect(gate.metrics.asOfDate).toBe(AS_OF_NOW);
        expect(gate.metrics.verifiedOfficialSources.length).toBeGreaterThanOrEqual(2);
        expect(gate.metrics.maxTitleSimilarity).toBeLessThan(0.55);
        expect(gate.metrics.maxBodySimilarity).toBeLessThan(0.55);
      }
    } finally {
      db.close();
    }
  });

  it('ingests cleanly into an isolated temporary SQLite D1 copy in both draft and Engine A auto-publish modes', async () => {
    // 1. Default draft-only ingestion path
    const draftDb = createSeededTestD1();
    try {
      for (const spec of Q1_ENGINE_A_DRAFTS) {
        const raw = readDraftJson(spec.filename);
        const result = await ingestEditorialDraftIntoD1(draftDb, raw, { nowDate: AS_OF_NOW });

        expect(result.ok).toBe(true);
        expect(result.action).toBe('inserted');
        expect(result.status).toBe('draft');
        expect(result.slug).toBe(spec.slug);
        expect(result.previewPath).toBe(`/briefings/${spec.slug}`);

        const publicHidden = await fetchPublishedBriefingBySlug(draftDb, spec.slug);
        expect(publicHidden).toBeNull();

        const stored = await fetchBriefingBySlug(draftDb, spec.slug, { includeDraft: true });
        expect(stored).not.toBeNull();
        expect(stored?.status).toBe('draft');
        expect(stored?.editorialTrack).toBe('tools_faq');
        expect(stored?.checkpoints.length).toBeGreaterThanOrEqual(3);
      }
    } finally {
      draftDb.close();
    }

    // 2. Engine A auto-publish ingestion path (sequentially ingests both and enforces cross-post uniqueness)
    const publishDb = createSeededTestD1();
    try {
      for (const spec of Q1_ENGINE_A_DRAFTS) {
        const raw = readDraftJson(spec.filename);
        const result = await ingestEditorialDraftIntoD1(
          publishDb,
          { ...raw, autoPublish: true },
          { nowDate: AS_OF_NOW },
        );

        expect(result.gateReasons).toBeUndefined();
        expect(result.ok).toBe(true);
        expect(result.action).toBe('published_engine_a');
        expect(result.status).toBe('published');
        expect(result.publishedAt).toBeTruthy();

        const published = await fetchPublishedBriefingBySlug(publishDb, spec.slug);
        expect(published).not.toBeNull();
        expect(published?.editorialTrack).toBe('tools_faq');
        expect(published?.bodyMarkdown.length).toBeGreaterThanOrEqual(2000);

        const metaRow = await publishDb
          .prepare('SELECT research_pack_json FROM briefings WHERE slug = ? LIMIT 1')
          .bind(spec.slug)
          .first<{ research_pack_json: string }>();
        const researchPack = JSON.parse(metaRow?.research_pack_json ?? '{}') as {
          engineA?: { canonicalKey?: string; verifiedOfficialSources?: string[] };
        };
        expect(researchPack.engineA?.canonicalKey).toBe(spec.expectedCanonicalKey);
        expect(researchPack.engineA?.verifiedOfficialSources?.length ?? 0).toBeGreaterThanOrEqual(
          2,
        );
      }
    } finally {
      publishDb.close();
    }
  });
});
