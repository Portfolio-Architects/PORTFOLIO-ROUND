import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createEditorSessionToken } from '../src/lib/editor-auth.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { fetchBriefingBySlug, fetchPublishedBriefingBySlug } from '../src/lib/queries/details.js';
import { fetchDraftBriefingSummaries, fetchUnifiedPublishedFeed } from '../src/lib/queries/feed.js';
import { PATCH as EDITOR_BRIEFING_PATCH } from '../src/pages/api/editor/briefing.js';
import { POST as EDITORIAL_DRAFT_POST } from '../src/pages/api/ingest/editorial-draft.js';
import { GET as INGEST_STATE_GET } from '../src/pages/api/ingest/state.js';
import { GET as RSS_GET } from '../src/pages/rss.xml.js';
import { GET as SITEMAP_GET } from '../src/pages/sitemap.xml.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LONG_VALID_BODY = `## 해외주식 양도세와 부양가족 기준\n\n${'배우자나 자녀 계좌에서 해외주식을 매도해 연 150만 원 수익을 확정하면 양도세는 0원이지만 연말정산 부양가족 기준 100만 원을 넘겨 기본공제에서 탈락한다. '.repeat(12)}`;

function makeIngestLocals(db: unknown, token = 'test-ingest-token-2026'): App.Locals {
  return {
    runtime: {
      env: {
        DB: db,
        INGEST_API_TOKEN: token,
        PUBLIC_SITE_URL: 'https://roundfolio.net',
      },
    },
  } as unknown as App.Locals;
}

function makeEditorLocals(db: unknown, secret = 'test-editor-secret-2026'): App.Locals {
  return {
    runtime: {
      env: {
        DB: db,
        EDITOR_PASSWORD: secret,
        PUBLIC_SITE_URL: 'https://roundfolio.net',
      },
    },
  } as unknown as App.Locals;
}

describe('Web editorial draft ingestion, isolation & one-click publish flow', () => {
  it('enforces auth, schema validation, draft-only isolation, 0-company other guides, and 409 on published slugs', async () => {
    const db = createSeededTestD1();
    const token = 'editorial-ingest-secret-2026';
    const locals = makeIngestLocals(db, token);
    const endpoint = 'https://roundfolio.net/api/ingest/editorial-draft';

    try {
      // 1. Missing Bearer token -> 401 + no-store
      const unauthRes = await EDITORIAL_DRAFT_POST({
        request: new Request(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }),
        locals,
      } as Parameters<typeof EDITORIAL_DRAFT_POST>[0]);
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.headers.get('Cache-Control')).toContain('no-store');

      // 2. Invalid schema (too short body & traversal slug) -> 400
      const badSchemaRes = await EDITORIAL_DRAFT_POST({
        request: new Request(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: '../bad-slug',
            title: '짧은 제목 테스트',
            sectorCode: 'other',
            bodyMarkdown: '너무 짧은 본문',
          }),
        }),
        locals,
      } as Parameters<typeof EDITORIAL_DRAFT_POST>[0]);
      expect(badSchemaRes.status).toBe(400);
      expect(badSchemaRes.headers.get('Cache-Control')).toContain('no-store');

      // 2b. sourceUrl > 500 chars -> 400 (keeps contract aligned with PATCH /api/editor/briefing)
      const longUrlRes = await EDITORIAL_DRAFT_POST({
        request: new Request(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: 'too-long-source-url-draft',
            title: '출처 URL 길이 초과 초안 테스트',
            sectorCode: 'other',
            bodyMarkdown: LONG_VALID_BODY,
            sourceUrl: `https://example.com/${'a'.repeat(500)}`,
          }),
        }),
        locals,
      } as Parameters<typeof EDITORIAL_DRAFT_POST>[0]);
      expect(longUrlRes.status).toBe(400);

      // 3. Valid `other` guide draft with 0 companyTags & malicious status='published' injection
      // Must ignore status/publishedAt and store strictly as draft with published_at = NULL
      const draftSlug = 'test-evergreen-tax-draft-01';
      const insertRes = await EDITORIAL_DRAFT_POST({
        request: new Request(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: draftSlug,
            title: '자녀 해외주식 수익 150만 원, 양도세는 0원인데 연말정산은 탈락?',
            summary: '부양가족 100만 원 기준과 250만 원 기본공제 차이를 비교했다.',
            bodyMarkdown: LONG_VALID_BODY,
            sectorCode: 'other',
            editorialTrack: 'perspective',
            coverImageUrl: '/illustrations/test-sketch.webp',
            signalType: 'regulation_policy',
            marketScope: 'KR',
            thesisStatus: 'none',
            companyTags: [],
            status: 'published',
            publishedAt: '2026-01-01T00:00:00Z',
          }),
        }),
        locals,
      } as Parameters<typeof EDITORIAL_DRAFT_POST>[0]);
      expect(insertRes.status).toBe(200);
      const insertJson = (await insertRes.json()) as {
        ok: boolean;
        action: string;
        status: string;
        previewPath: string;
        attachedCompanies: number;
      };
      expect(insertJson).toMatchObject({
        ok: true,
        action: 'inserted',
        status: 'draft',
        previewPath: `/briefings/${draftSlug}`,
        attachedCompanies: 0,
      });

      const dbRow = await db
        .prepare('SELECT status, published_at, created_by, editorial_track, cover_image_url FROM briefings WHERE slug = ?')
        .bind(draftSlug)
        .first<{
          status: string;
          published_at: string | null;
          created_by: string;
          editorial_track: string;
          cover_image_url: string;
        }>();
      expect(dbRow).toEqual({
        status: 'draft',
        published_at: null,
        created_by: 'ai',
        editorial_track: 'perspective',
        cover_image_url: '/illustrations/test-sketch.webp',
      });

      // 4. Re-post without overwriteDraft -> skipped_existing_draft (200)
      const skipRes = await EDITORIAL_DRAFT_POST({
        request: new Request(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: draftSlug,
            title: '덮어쓰기 안 되어야 할 제목',
            bodyMarkdown: LONG_VALID_BODY,
            sectorCode: 'other',
            overwriteDraft: false,
          }),
        }),
        locals,
      } as Parameters<typeof EDITORIAL_DRAFT_POST>[0]);
      expect(skipRes.status).toBe(200);
      expect(((await skipRes.json()) as { action: string }).action).toBe('skipped_existing_draft');

      // 5. Re-post with overwriteDraft: true -> updated_draft (200), status stays draft & valid company tags sync
      const updateRes = await EDITORIAL_DRAFT_POST({
        request: new Request(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: draftSlug,
            title: '갱신된 자녀 해외주식 부양가족 초안 제목',
            bodyMarkdown: LONG_VALID_BODY,
            sectorCode: 'other',
            companyTags: [
              { companyId: 'kr-005930', impactDirection: 'watch' },
              { companyId: 'non-existent-company-id', impactDirection: 'benefit' },
            ],
            overwriteDraft: true,
          }),
        }),
        locals,
      } as Parameters<typeof EDITORIAL_DRAFT_POST>[0]);
      expect(updateRes.status).toBe(200);
      const updateJson = (await updateRes.json()) as {
        action: string;
        status: string;
        attachedCompanies: number;
      };
      expect(updateJson).toMatchObject({
        action: 'updated_draft',
        status: 'draft',
        attachedCompanies: 1,
      });

      // 6. Attempting to overwrite an existing published slug -> 409 Conflict, untouched in DB
      const publishedSlug = 'dell-ai-server-margin-squeeze-memory-pricing-power';
      const pubBefore = await fetchPublishedBriefingBySlug(db, publishedSlug);
      expect(pubBefore).not.toBeNull();
      const conflictRes = await EDITORIAL_DRAFT_POST({
        request: new Request(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: publishedSlug,
            title: '발행 글 덮어쓰기 시도',
            bodyMarkdown: LONG_VALID_BODY,
            sectorCode: 'semiconductor_ai',
            overwriteDraft: true,
          }),
        }),
        locals,
      } as Parameters<typeof EDITORIAL_DRAFT_POST>[0]);
      expect(conflictRes.status).toBe(409);
      const conflictJson = (await conflictRes.json()) as { ok: boolean; action: string };
      expect(conflictJson.ok).toBe(false);
      expect(conflictJson.action).toBe('skipped_published');
      const pubAfter = await fetchPublishedBriefingBySlug(db, publishedSlug);
      expect(pubAfter?.title).toBe(pubBefore?.title);
    } finally {
      db.close();
    }
  });

  it('isolates drafts from public queries/feeds/sitemap/rss and exposes them to authenticated editor preview + one-click publish', async () => {
    const db = createSeededTestD1();
    const ingestToken = 'state-ingest-secret-2026';
    const editorSecret = 'editor-publish-secret-2026';
    const editorCookie = await createEditorSessionToken(editorSecret);
    const origin = 'https://roundfolio.net';
    const ingestLocals = makeIngestLocals(db, ingestToken);
    const editorLocals = makeEditorLocals(db, editorSecret);

    try {
      const draftSlug = 'us-stock-dependent-1m-test-flow';
      const createRes = await EDITORIAL_DRAFT_POST({
        request: new Request(`${origin}/api/ingest/editorial-draft`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${ingestToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: draftSlug,
            title: '자녀 해외주식 수익 150만 원, 양도세는 0원인데 연말정산은 탈락?',
            summary: '부양가족 100만 원 기준과 250만 원 공제 차이',
            bodyMarkdown: LONG_VALID_BODY,
            sectorCode: 'other',
            marketScope: 'KR',
            thesisStatus: 'none',
          }),
        }),
        locals: ingestLocals,
      } as Parameters<typeof EDITORIAL_DRAFT_POST>[0]);
      expect(createRes.status).toBe(200);

      // 1. Public detail, unified feed, sitemap.xml, rss.xml MUST NOT expose the draft
      expect(await fetchPublishedBriefingBySlug(db, draftSlug)).toBeNull();
      expect(await fetchBriefingBySlug(db, draftSlug, { includeDraft: false })).toBeNull();

      const feedBefore = await fetchUnifiedPublishedFeed(db);
      expect(feedBefore.some((item) => item.slug === draftSlug)).toBe(false);

      const sitemapBefore = await SITEMAP_GET({
        locals: ingestLocals,
        url: new URL(`${origin}/sitemap.xml`),
      } as Parameters<typeof SITEMAP_GET>[0]);
      expect(await sitemapBefore.text()).not.toContain(draftSlug);

      const rssBefore = await RSS_GET({
        locals: ingestLocals,
        url: new URL(`${origin}/rss.xml`),
      } as Parameters<typeof RSS_GET>[0]);
      expect(await rssBefore.text()).not.toContain(draftSlug);

      // 2. Editor preview query (`includeDraft: true`) returns the draft with status='draft'
      const preview = await fetchBriefingBySlug(db, draftSlug, { includeDraft: true });
      expect(preview).not.toBeNull();
      expect(preview?.status).toBe('draft');
      expect(preview?.publishedAt).toBe('');
      expect(preview?.relatedBriefings.every((r) => r.slug !== draftSlug)).toBe(true);

      // 3. GET /api/ingest/state exposes pending draftBriefings
      const stateRes = await INGEST_STATE_GET({
        request: new Request(`${origin}/api/ingest/state`, {
          headers: { Authorization: `Bearer ${ingestToken}` },
        }),
        locals: ingestLocals,
      } as Parameters<typeof INGEST_STATE_GET>[0]);
      expect(stateRes.status).toBe(200);
      const stateJson = (await stateRes.json()) as {
        draftBriefings: Array<{
          slug: string;
          title: string;
          sectorCode: string;
          readableCharCount: number;
          updatedAt: string;
        }>;
      };
      const foundDraft = stateJson.draftBriefings.find((d) => d.slug === draftSlug);
      expect(foundDraft).toBeDefined();
      expect(foundDraft?.sectorCode).toBe('other');
      expect(foundDraft?.readableCharCount).toBeGreaterThan(500);
      // Daily news empty-body research packs (body_markdown = '') MUST NOT leak into draftBriefings
      expect(stateJson.draftBriefings.every((d) => d.readableCharCount >= 100)).toBe(true);
      expect(
        stateJson.draftBriefings.some((d) => d.slug === 'ai-rack-tdp-surge-liquid-cooling-supply-chain'),
      ).toBe(false);

      // 4. PATCH /api/editor/briefing without targetStatus preserves draft status & records edit diff
      const makeEditorPatch = (overrides: Record<string, unknown>) =>
        EDITOR_BRIEFING_PATCH({
          request: new Request(`${origin}/api/editor/briefing`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Origin: origin,
              Cookie: `round_editor_session=${editorCookie}`,
            },
            body: JSON.stringify({
              slug: draftSlug,
              title: preview!.title,
              summary: preview!.summary,
              bodyMarkdown: preview!.bodyMarkdown,
              sourceName: '',
              sourceUrl: '',
              sourceFactSummary: '',
              baseScenario: '',
              counterScenario: '',
              confidencePct: null,
              biasNote: '',
              editorNote: '',
              thesisStatus: 'none',
              checkpoints: [],
              followupLogs: [],
              learnStyle: true,
              editReason: '초안 문장 다듬기',
              ...overrides,
            }),
          }),
          url: new URL(`${origin}/api/editor/briefing`),
          locals: editorLocals,
        } as Parameters<typeof EDITOR_BRIEFING_PATCH>[0]);

      const saveDraftRes = await makeEditorPatch({
        summary: '에디터가 직접 다듬은 초안 요약문이다.',
      });
      expect(saveDraftRes.status).toBe(200);
      const saveDraftJson = (await saveDraftRes.json()) as {
        ok: boolean;
        status: string;
        publishedAt: string | null;
        loggedDiffCount: number;
      };
      expect(saveDraftJson).toMatchObject({
        ok: true,
        status: 'draft',
        publishedAt: null,
      });
      expect(saveDraftJson.loggedDiffCount).toBeGreaterThanOrEqual(1);
      expect(await fetchPublishedBriefingBySlug(db, draftSlug)).toBeNull();

      // 5. Attempting to publish with < 100 readable chars -> 400 blocked
      const tooShortPublishRes = await makeEditorPatch({
        bodyMarkdown: '너무 짧은 본문입니다.',
        targetStatus: 'published',
      });
      expect(tooShortPublishRes.status).toBe(400);
      expect(await fetchPublishedBriefingBySlug(db, draftSlug)).toBeNull();

      // 6. Publishing with valid body -> 200, sets status='published' + publishedAt, visible publicly
      const publishRes = await makeEditorPatch({
        title: '자녀 해외주식 수익 150만 원, 연말정산 부양가족은 탈락?',
        targetStatus: 'published',
      });
      expect(publishRes.status).toBe(200);
      const publishJson = (await publishRes.json()) as {
        ok: boolean;
        status: string;
        publishedAt: string | null;
      };
      expect(publishJson.ok).toBe(true);
      expect(publishJson.status).toBe('published');
      expect(publishJson.publishedAt).toBeTruthy();

      const liveBriefing = await fetchPublishedBriefingBySlug(db, draftSlug);
      expect(liveBriefing).not.toBeNull();
      expect(liveBriefing?.status).toBe('published');
      expect(liveBriefing?.publishedAt).toBe(publishJson.publishedAt);

      const sitemapAfter = await SITEMAP_GET({
        locals: ingestLocals,
        url: new URL(`${origin}/sitemap.xml`),
      } as Parameters<typeof SITEMAP_GET>[0]);
      expect(await sitemapAfter.text()).toContain(draftSlug);

      const rssAfter = await RSS_GET({
        locals: ingestLocals,
        url: new URL(`${origin}/rss.xml`),
      } as Parameters<typeof RSS_GET>[0]);
      expect(await rssAfter.text()).toContain(draftSlug);

      const feedAfter = await fetchUnifiedPublishedFeed(db);
      expect(feedAfter.some((item) => item.slug === draftSlug)).toBe(true);

      // Edit log captured both draft edit and publish title edit
      const logCount = await db
        .prepare('SELECT COUNT(*) AS cnt FROM briefing_edit_logs WHERE slug = ?')
        .bind(draftSlug)
        .first<{ cnt: number }>();
      expect(Number(logCount?.cnt ?? 0)).toBe(2);

      // 7. Switching back to draft hides from public immediately
      const unpublishRes = await makeEditorPatch({ targetStatus: 'draft' });
      expect(unpublishRes.status).toBe(200);
      expect(await fetchPublishedBriefingBySlug(db, draftSlug)).toBeNull();
    } finally {
      db.close();
    }
  });

  it('guards /briefings/[slug].astro draft preview behind editorAuth with noindex, nofollow, noarchive and no JSON-LD', () => {
    const slugPageSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/pages/briefings/[slug].astro'),
      'utf-8',
    );
    expect(slugPageSrc).toContain('fetchBriefingBySlug(db, slug, { includeDraft: editorAuth.authenticated })');
    expect(slugPageSrc).toContain("Astro.response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive')");
    expect(slugPageSrc).toContain("robotsContent={isDraft ? 'noindex, nofollow, noarchive' : undefined}");
    expect(slugPageSrc).toContain('jsonLd={isDraft ? null : articleJsonLd}');
    expect(slugPageSrc).toContain('data-testid="draft-preview-banner"');

    const headerDeckSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/BriefingHeaderDeck.astro'),
      'utf-8',
    );
    expect(headerDeckSrc).toContain("briefing.status !== 'draft' && briefing.publishedAt");
  });

  it('prevents company-tag mutation and false 200 under concurrent publish race in ingestEditorialDraftIntoD1', async () => {
    const { ingestEditorialDraftIntoD1 } = await import('../src/lib/editorial-draft-ingest.js');
    const db = createSeededTestD1();
    try {
      const slug = 'race-condition-draft-test';
      const created = await ingestEditorialDraftIntoD1(db, {
        slug,
        title: '동시 발행 경합 테스트 초안',
        bodyMarkdown: LONG_VALID_BODY,
        sectorCode: 'other',
        companyTags: [],
      });
      expect(created.action).toBe('inserted');

      // Wrap db.batch so the row is published right BEFORE the batch executes (simulating a concurrent editor publish)
      const racingDb = {
        prepare: db.prepare.bind(db),
        batch: async (stmts: Parameters<typeof db.batch>[0]) => {
          await db
            .prepare("UPDATE briefings SET status = 'published', published_at = '2026-12-21T09:00:00Z' WHERE slug = ?")
            .bind(slug)
            .run();
          return db.batch(stmts);
        },
      };

      const res = await ingestEditorialDraftIntoD1(racingDb as unknown as typeof db, {
        slug,
        title: '덮어쓰기 경합 시도',
        bodyMarkdown: LONG_VALID_BODY,
        sectorCode: 'other',
        companyTags: [{ companyId: 'kr-005930', impactDirection: 'watch' }],
        overwriteDraft: true,
      });
      expect(res.ok).toBe(false);
      expect(res.action).toBe('skipped_published');
      expect(res.status).toBe('published');

      // Published row title and briefing_companies MUST remain untouched
      const after = await fetchPublishedBriefingBySlug(db, slug);
      expect(after?.title).toBe('동시 발행 경합 테스트 초안');
      expect(after?.companies).toHaveLength(0);
    } finally {
      db.close();
    }
  });

  it('fetches draft summaries strictly for authenticated /research editor panel with no-store isolation', async () => {
    const { ingestEditorialDraftIntoD1 } = await import('../src/lib/editorial-draft-ingest.js');
    const db = createSeededTestD1();
    try {
      const older = await ingestEditorialDraftIntoD1(db, {
        slug: 'research-panel-draft-older',
        title: '이전 작성 초안',
        bodyMarkdown: LONG_VALID_BODY,
        sectorCode: 'other',
        companyTags: [],
      });
      expect(older.action).toBe('inserted');
      await db
        .prepare("UPDATE briefings SET updated_at = '2026-12-21T08:00:00.000Z' WHERE slug = ?")
        .bind('research-panel-draft-older')
        .run();

      const newer = await ingestEditorialDraftIntoD1(db, {
        slug: 'research-panel-draft-newer',
        title: '최근 작성 초안',
        bodyMarkdown: `${LONG_VALID_BODY}\n\n추가 문단으로 길이를 늘렸다.`,
        sectorCode: 'semiconductor_ai',
        companyTags: [],
      });
      expect(newer.action).toBe('inserted');
      await db
        .prepare("UPDATE briefings SET updated_at = '2026-12-22T09:00:00.000Z' WHERE slug = ?")
        .bind('research-panel-draft-newer')
        .run();

      const drafts = await fetchDraftBriefingSummaries(db, 10);
      const inserted = drafts.filter((d) => d.slug.startsWith('research-panel-draft-'));
      expect(inserted.map((d) => d.slug)).toEqual([
        'research-panel-draft-newer',
        'research-panel-draft-older',
      ]);
      expect(inserted[0]?.sectorCode).toBe('semiconductor_ai');
      expect(inserted[0]?.readableCharCount).toBeGreaterThan(500);
      expect(inserted[0]?.readingMinutes).toBeGreaterThanOrEqual(1);
      // Must exclude published briefings from seed-local.sql
      expect(drafts.some((d) => d.slug === 'dell-ai-server-margin-squeeze-memory-pricing-power')).toBe(false);

      // Public feed must still exclude all drafts
      const publicFeed = await fetchUnifiedPublishedFeed(db, { includeColumns: false });
      expect(publicFeed.some((item) => item.slug.startsWith('research-panel-draft-'))).toBe(false);
    } finally {
      db.close();
    }

    // Static contract on /research: draft query & panel gated strictly behind editorAuth.authenticated + no-store
    const researchSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/pages/research.astro'),
      'utf-8',
    );
    expect(researchSrc).toContain('editorAuth.authenticated ? fetchDraftBriefingSummaries(db, 20) : Promise.resolve([])');
    expect(researchSrc).toMatch(/if \(editorAuth\.authenticated\) \{\r?\n\s*setNoStoreHeaders\(Astro\.response\.headers\);/);
    expect(researchSrc).toContain('{editorAuth.authenticated && (');
    expect(researchSrc).toContain('data-testid="editor-drafts-panel"');
  });
});
