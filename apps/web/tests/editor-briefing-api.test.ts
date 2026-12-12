import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  aggregateSectorCounts,
  formatCompanyTickerBadge,
  THESIS_STATUS_LABELS,
} from '@second-order/shared/client';
import { GET, PATCH, POST } from '../src/pages/api/editor/briefing.js';
import { GET as GET_INGEST_STATE } from '../src/pages/api/ingest/state.js';
import { extractBriefingEditDiffs } from '../src/lib/edit-diff.js';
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
            learnStyle: true,
            editReason: '상투어 제거하고 문장 간결화',
          }),
        }),
        url: previewUrl,
        locals,
      } as Parameters<typeof PATCH>[0]);
      expect(patchRes.status).toBe(200);
      const patchJson = (await patchRes.json()) as {
        ok: boolean;
        loggedDiffCount?: number;
        learnStyle?: boolean;
        bodyHtml?: string;
        toc?: Array<{ id: string; text: string; level: number }>;
      };
      expect(patchJson.ok).toBe(true);
      expect(patchJson.loggedDiffCount).toBeGreaterThanOrEqual(2);
      expect(patchJson.learnStyle).toBe(true);
      expect(patchJson.bodyHtml).toContain('수정 확인 문단.');
      expect(Array.isArray(patchJson.toc)).toBe(true);

      const after = await fetchPublishedBriefingBySlug(db, targetSlug);
      expect(after?.title).toBe(updatedTitle);
      expect(after?.summary).toBe(updatedSummary);
      expect(after?.editorNote).toBe('테스트 에디터 메모');
      expect(after?.thesisStatus).toBe('revised');
      expect(after?.bodyMarkdown).toContain('수정 확인 문단.');
      // Optional fields omitted from PATCH payload must preserve existing DB values
      expect(after?.checkpoints).toEqual(before!.checkpoints);
      expect(after?.surfaceNews).toBe(before!.surfaceNews);

      // 2b. Updating checkpoints & 3-step summary via PATCH persists cleanly
      const updatedCheckpoints = [
        ...(before!.checkpoints ?? []),
        { label: '인라인 체크포인트 확인', status: 'ok' as const, note: '정상 확인' },
      ];
      const cpPatchRes = await PATCH({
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
            surfaceNews: '업데이트된 1단계 요약',
            baseScenario: before!.baseScenario,
            counterScenario: before!.counterScenario,
            confidencePct: before!.confidencePct,
            biasNote: before!.biasNote,
            editorNote: '테스트 에디터 메모',
            thesisStatus: 'revised',
            checkpoints: updatedCheckpoints,
            followupLogs: before!.followupLogs,
            learnStyle: false,
            editReason: '체크포인트 갱신',
          }),
        }),
        url: previewUrl,
        locals,
      } as Parameters<typeof PATCH>[0]);
      expect(cpPatchRes.status).toBe(200);
      const afterCp = await fetchPublishedBriefingBySlug(db, targetSlug);
      expect(afterCp?.surfaceNews).toBe('업데이트된 1단계 요약');
      expect(afterCp?.checkpoints.at(-1)).toMatchObject({
        label: '인라인 체크포인트 확인',
        status: 'ok',
      });

      // 3. Second edit with learnStyle: false (typo fix) should log in DB but NOT leak into ingest state
      const typoPatchRes = await PATCH({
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
            summary: '단순 오타 정정 테스트 요약문입니다.',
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
            learnStyle: false,
            editReason: '오타만 수정',
          }),
        }),
        url: previewUrl,
        locals,
      } as Parameters<typeof PATCH>[0]);
      expect(typoPatchRes.status).toBe(200);

      const totalLogs = await db
        .prepare('SELECT COUNT(*) AS cnt FROM briefing_edit_logs WHERE slug = ?')
        .bind(targetSlug)
        .first<{ cnt: number }>();
      expect(Number(totalLogs?.cnt ?? 0)).toBe(3);

      // 3b. GET /api/editor/briefing?slug=... requires auth and returns full edit history for editor modal
      const logsUrl = new URL(`${origin}/api/editor/briefing?slug=${encodeURIComponent(targetSlug)}`);
      const unauthLogsRes = await GET({
        request: new Request(logsUrl, { method: 'GET' }),
        url: logsUrl,
        locals,
      } as Parameters<typeof GET>[0]);
      expect(unauthLogsRes.status).toBe(401);

      const authLogsRes = await GET({
        request: new Request(logsUrl, {
          method: 'GET',
          headers: { Cookie: `round_editor_session=${token}` },
        }),
        url: logsUrl,
        locals,
      } as Parameters<typeof GET>[0]);
      expect(authLogsRes.status).toBe(200);
      const authLogsJson = (await authLogsRes.json()) as {
        logs: Array<{ learnStyle: boolean; editReason: string; diffs: Array<{ field: string }> }>;
      };
      expect(authLogsJson.logs).toHaveLength(3);
      expect(authLogsJson.logs.filter((l) => l.learnStyle)).toHaveLength(1);
      expect(authLogsJson.logs.some((l) => l.editReason === '상투어 제거하고 문장 간결화')).toBe(
        true,
      );

      // 4. GET /api/ingest/state exposes ONLY learn_style=1 edit diffs for real-time pipeline feedback
      const ingestLocals = {
        runtime: {
          env: {
            DB: db,
            INGEST_API_TOKEN: 'ingest-secret-token',
          },
        },
      } as unknown as App.Locals;
      const stateRes = await GET_INGEST_STATE({
        request: new Request(`${origin}/api/ingest/state`, {
          headers: { Authorization: 'Bearer ingest-secret-token' },
        }),
        locals: ingestLocals,
      } as Parameters<typeof GET_INGEST_STATE>[0]);
      expect(stateRes.status).toBe(200);
      const stateJson = (await stateRes.json()) as {
        recentEditDiffs: Array<{
          slug: string;
          editReason?: string;
          diffs: Array<{ field: string; before: string; after: string }>;
        }>;
      };
      expect(stateJson.recentEditDiffs).toHaveLength(1);
      expect(stateJson.recentEditDiffs[0]?.editReason).toBe('상투어 제거하고 문장 간결화');
      expect(stateJson.recentEditDiffs[0]?.diffs.some((d) => d.field === 'title')).toBe(true);
    } finally {
      db.close();
    }
  });

  it('extracts concise sentence-level prose diffs while ignoring chart code blocks', () => {
    const base = {
      title: '원엔 환율 하락',
      summary: '최저치를 갈아치웠다. 수출 기업 표정은 다르다.',
      bodyMarkdown: [
        '첫 문장은 그대로 둔다. 두 번째 문장은 공식을 깨뜨린 신호로 보인다.',
        '```chart\ntype: bar\nA: 10\n```',
        '마지막 문단도 유지한다.',
      ].join('\n\n'),
      sourceFactSummary: '',
      baseScenario: '',
      counterScenario: '',
      biasNote: '',
      editorNote: '',
    };
    const edited = {
      ...base,
      summary: '19년 만에 820원대까지 내려왔다. 업종별 손익이 엇갈린다.',
      bodyMarkdown: [
        '첫 문장은 그대로 둔다. 두 번째 문장은 분위기가 달라졌다.',
        '```chart\ntype: bar\nA: 12\n```',
        '마지막 문단도 유지한다.',
      ].join('\n\n'),
    };

    const res = extractBriefingEditDiffs(base, edited);
    expect(res.changedFields).toEqual(['summary', 'bodyMarkdown']);
    expect(res.diffs).toHaveLength(2);
    expect(res.diffs[0]).toMatchObject({
      field: 'summary',
      before: '최저치를 갈아치웠다. 수출 기업 표정은 다르다.',
      after: '19년 만에 820원대까지 내려왔다. 업종별 손익이 엇갈린다.',
    });
    expect(res.diffs[1]).toMatchObject({
      field: 'bodyMarkdown',
      before: '두 번째 문장은 공식을 깨뜨린 신호로 보인다.',
      after: '두 번째 문장은 분위기가 달라졌다.',
    });
  });

  it('links and unlinks parentBriefingSlug on PATCH while rejecting self-links and missing targets', async () => {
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
      const childSlug = 'us-datacenter-grid-queue-transformer-bottleneck';
      const parentSlug = 'dell-ai-server-margin-squeeze-memory-pricing-power';
      const childBefore = await fetchPublishedBriefingBySlug(db, childSlug);
      expect(childBefore).not.toBeNull();

      const makePatch = (parentBriefingSlug: string) =>
        PATCH({
          request: new Request(`${origin}/api/editor/briefing`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Origin: origin,
              Cookie: `round_editor_session=${token}`,
            },
            body: JSON.stringify({
              slug: childBefore!.slug,
              title: childBefore!.title,
              summary: childBefore!.summary,
              bodyMarkdown: childBefore!.bodyMarkdown || '본문 테스트',
              sourceName: childBefore!.sourceName,
              sourceUrl: childBefore!.sourceUrl,
              sourceFactSummary: childBefore!.sourceFactSummary,
              baseScenario: childBefore!.baseScenario,
              counterScenario: childBefore!.counterScenario,
              confidencePct: childBefore!.confidencePct,
              biasNote: childBefore!.biasNote,
              editorNote: childBefore!.editorNote,
              thesisStatus: childBefore!.thesisStatus,
              checkpoints: childBefore!.checkpoints,
              followupLogs: childBefore!.followupLogs,
              parentBriefingSlug,
              learnStyle: false,
            }),
          }),
          url: new URL(`${origin}/api/editor/briefing`),
          locals,
        } as Parameters<typeof PATCH>[0]);

      // Self-link rejected
      expect((await makePatch(childSlug)).status).toBe(400);
      // Missing slug rejected
      expect((await makePatch('no-such-parent-slug')).status).toBe(400);

      // Valid link persists bi-directionally
      expect((await makePatch(parentSlug)).status).toBe(200);
      const linkedChild = await fetchPublishedBriefingBySlug(db, childSlug);
      expect(linkedChild?.parentBriefing?.slug).toBe(parentSlug);
      const linkedParent = await fetchPublishedBriefingBySlug(db, parentSlug);
      expect(linkedParent?.followupBriefings.some((f) => f.slug === childSlug)).toBe(true);

      // Empty string clears parent link cleanly
      expect((await makePatch('')).status).toBe(200);
      const unlinkedChild = await fetchPublishedBriefingBySlug(db, childSlug);
      expect(unlinkedChild?.parentBriefing).toBeNull();
    } finally {
      db.close();
    }
  });
});
