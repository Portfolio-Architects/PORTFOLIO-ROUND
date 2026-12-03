import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  aggregateSectorCounts,
  formatCompanyTickerBadge,
  THESIS_STATUS_LABELS,
} from '@second-order/shared/client';
import { PATCH, POST } from '../src/pages/api/editor/briefing.js';
import { createEditorSessionToken } from '../src/lib/editor-auth.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { fetchPublishedBriefingBySlug } from '../src/lib/queries/details.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHARED_DIST_DIR = path.resolve(__dirname, '../../../packages/shared/dist');

describe('Inline editor API & zero-zod client bundle boundary', () => {
  it('keeps @second-order/shared/client free of zod imports so browser islands never pull zod', () => {
    expect(THESIS_STATUS_LABELS.watching).toBe('관찰 중');
    expect(formatCompanyTickerBadge({ market: 'KR', ticker: '005930' })).toBe('KRX 005930');
    expect(aggregateSectorCounts([{ sectorCode: 'macro_shift' }]).total).toBe(1);

    const clientModules = [
      'client.js',
      'labels.js',
      'sectors.js',
      'site-texts.js',
      'content-metrics.js',
    ];
    for (const file of clientModules) {
      const code = fs.readFileSync(path.join(SHARED_DIST_DIR, file), 'utf-8');
      expect(code, `${file} must not import zod`).not.toMatch(/from\s+['"]zod['"]/);
      expect(code, `${file} must not import schemas.js`).not.toMatch(/schemas\.js/);
    }
  });

  it('renders preview HTML on POST and persists edited briefing fields on PATCH with valid session', async () => {
    const db = createSeededTestD1();
    const secret = 'test-editor-secret-2026';
    const token = await createEditorSessionToken(secret);
    const origin = 'https://roundfolio.net';
    const locals = {
      runtime: {
        env: {
          DB: db,
          EDITOR_PASSWORD: secret,
          PUBLIC_SITE_URL: origin,
        },
      },
    } as unknown as App.Locals;

    try {
      const targetSlug = 'dell-ai-server-margin-squeeze-memory-pricing-power';
      const before = await fetchPublishedBriefingBySlug(db, targetSlug);
      expect(before).not.toBeNull();

      // 1. POST preview
      const previewUrl = new URL(`${origin}/api/editor/briefing`);
      const previewRes = await POST({
        request: new Request(previewUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: origin,
            Cookie: `round_editor_session=${token}`,
          },
          body: JSON.stringify({
            bodyMarkdown: '## 테스트 소제목\n\n핵심 수치는 **820원대**다.',
          }),
        }),
        url: previewUrl,
        locals,
      } as Parameters<typeof POST>[0]);
      expect(previewRes.status).toBe(200);
      const previewJson = (await previewRes.json()) as { html: string };
      expect(previewJson.html).toContain('테스트 소제목');
      expect(previewJson.html).toContain('<strong>820원대</strong>');

      // 2. PATCH update
      const updatedTitle = `${before!.title} (수정 확인)`;
      const updatedSummary = '인라인 편집 저장 테스트 요약문입니다.';
      const patchRes = await PATCH({
        request: new Request(previewUrl, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Origin: origin,
            Cookie: `round_editor_session=${token}`,
          },
          body: JSON.stringify({
            slug: before!.slug,
            title: updatedTitle,
            summary: updatedSummary,
            bodyMarkdown: `${before!.bodyMarkdown}\n\n수정 확인 문단.`,
            sourceName: before!.sourceName,
            sourceUrl: before!.sourceUrl,
            sourceFactSummary: before!.sourceFactSummary,
            baseScenario: before!.baseScenario,
            counterScenario: before!.counterScenario,
            confidencePct: before!.confidencePct,
            biasNote: before!.biasNote,
            editorNote: '테스트 에디터 메모',
            thesisStatus: 'revised',
            followupLogs: before!.followupLogs,
          }),
        }),
        url: previewUrl,
        locals,
      } as Parameters<typeof PATCH>[0]);
      expect(patchRes.status).toBe(200);
      const patchJson = (await patchRes.json()) as { ok: boolean };
      expect(patchJson.ok).toBe(true);

      const after = await fetchPublishedBriefingBySlug(db, targetSlug);
      expect(after?.title).toBe(updatedTitle);
      expect(after?.summary).toBe(updatedSummary);
      expect(after?.editorNote).toBe('테스트 에디터 메모');
      expect(after?.thesisStatus).toBe('revised');
      expect(after?.bodyMarkdown).toContain('수정 확인 문단.');
    } finally {
      db.close();
    }
  });
});
