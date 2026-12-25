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
import { PATCH as PATCH_COMPANY_PROFILE } from '../src/pages/api/editor/company-profile.js';
import { GET as GET_INGEST_STATE } from '../src/pages/api/ingest/state.js';
import { extractBriefingEditDiffs, parseStoredEditDiffsJson } from '../src/lib/edit-diff.js';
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

      // Multi-hop parent cycle (parent -> child while child -> parent) must be rejected with 400
      const parentBefore = await fetchPublishedBriefingBySlug(db, parentSlug);
      expect(parentBefore).not.toBeNull();
      const cycleRes = await PATCH({
        request: new Request(`${origin}/api/editor/briefing`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Origin: origin,
            Cookie: `round_editor_session=${token}`,
          },
          body: JSON.stringify({
            slug: parentBefore!.slug,
            title: parentBefore!.title,
            summary: parentBefore!.summary,
            bodyMarkdown: parentBefore!.bodyMarkdown || '본문 테스트',
            sourceName: parentBefore!.sourceName,
            sourceUrl: parentBefore!.sourceUrl,
            sourceFactSummary: parentBefore!.sourceFactSummary,
            baseScenario: parentBefore!.baseScenario,
            counterScenario: parentBefore!.counterScenario,
            confidencePct: parentBefore!.confidencePct,
            biasNote: parentBefore!.biasNote,
            editorNote: parentBefore!.editorNote,
            thesisStatus: parentBefore!.thesisStatus,
            checkpoints: parentBefore!.checkpoints,
            followupLogs: parentBefore!.followupLogs,
            parentBriefingSlug: childSlug,
            learnStyle: false,
          }),
        }),
        url: new URL(`${origin}/api/editor/briefing`),
        locals,
      } as Parameters<typeof PATCH>[0]);
      expect(cycleRes.status).toBe(400);

      // Empty string clears parent link cleanly
      expect((await makePatch('')).status).toBe(200);
      const unlinkedChild = await fetchPublishedBriefingBySlug(db, childSlug);
      expect(unlinkedChild?.parentBriefing).toBeNull();
    } finally {
      db.close();
    }
  });

  it('returns clean 503 JSON with no-store on D1 outage in PATCH /api/editor/company-profile', async () => {
    const secret = 'test-editor-secret-company-2026';
    const token = await createEditorSessionToken(secret);
    const origin = 'https://roundfolio.net';
    const brokenDb = {
      prepare() {
        return {
          bind() {
            return {
              first: async () => {
                throw new Error('D1_ERROR: SQLITE_IOERR hidden_details');
              },
              run: async () => {
                throw new Error('D1_ERROR: SQLITE_IOERR hidden_details');
              },
            };
          },
        };
      },
    };
    const locals = {
      runtime: {
        env: {
          DB: brokenDb,
          EDITOR_PASSWORD: secret,
          PUBLIC_SITE_URL: origin,
        },
      },
    } as unknown as App.Locals;

    const res = await PATCH_COMPANY_PROFILE({
      request: new Request(`${origin}/api/editor/company-profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          Cookie: `round_editor_session=${token}`,
        },
        body: JSON.stringify({
          companyId: 'us-nvda',
          oneLiner: 'AI 가속기 선도 기업',
          rows: [],
        }),
      }),
      url: new URL(`${origin}/api/editor/company-profile`),
      locals,
    } as unknown as Parameters<typeof PATCH_COMPANY_PROFILE>[0]);
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    const bodyText = await res.text();
    expect(bodyText).not.toContain('SQLITE_IOERR');
    expect(bodyText).not.toContain('hidden_details');
  });

  it('rejects whitespace/control-char sourceUrl on PATCH and degrades gracefully on preview DB outage (RSI Cycle 26)', async () => {
    const secret = 'test-editor-secret-c26';
    const token = await createEditorSessionToken(secret);
    const origin = 'https://roundfolio.net';
    const brokenDb = {
      prepare() {
        throw new Error('D1 temporary error');
      },
    };
    const locals = {
      runtime: {
        env: {
          DB: brokenDb,
          EDITOR_PASSWORD: secret,
          PUBLIC_SITE_URL: origin,
        },
      },
    } as unknown as App.Locals;

    // Preview still succeeds when optional DB autolink lookup throws
    const previewRes = await POST({
      request: new Request(`${origin}/api/editor/briefing`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          Cookie: `round_editor_session=${token}`,
        },
        body: JSON.stringify({
          slug: 'any-slug',
          bodyMarkdown: '## 정상 미리보기\n\n본문입니다.',
        }),
      }),
      url: new URL(`${origin}/api/editor/briefing`),
      locals,
    } as Parameters<typeof POST>[0]);
    expect(previewRes.status).toBe(200);
    const previewBody = (await previewRes.json()) as { html: string };
    expect(previewBody.html).toContain('정상 미리보기');

    // Malformed sourceUrl with spaces/control chars is rejected with 400 before touching DB
    const badUrlRes = await PATCH({
      request: new Request(`${origin}/api/editor/briefing`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          Cookie: `round_editor_session=${token}`,
        },
        body: JSON.stringify({
          slug: 'any-slug',
          title: '제목',
          summary: '',
          bodyMarkdown: '본문',
          sourceName: '출처',
          sourceUrl: 'https://example.com/a b',
          sourceFactSummary: '',
          baseScenario: '',
          counterScenario: '',
          confidencePct: null,
          biasNote: '',
          editorNote: '',
          thesisStatus: 'watching',
          followupLogs: [],
        }),
      }),
      url: new URL(`${origin}/api/editor/briefing`),
      locals,
    } as Parameters<typeof PATCH>[0]);
    expect(badUrlRes.status).toBe(400);
  });

  it('rejects parentBriefingSlug chains exceeding 20 hops so deep cycles cannot bypass ancestor check (RSI Cycle 47)', async () => {
    const secret = 'test-editor-secret-c47-depth';
    const token = await createEditorSessionToken(secret);
    const origin = 'https://roundfolio.net';
    let hop = 0;
    const deepChainDb = {
      prepare(sql: string) {
        return {
          bind(...params: unknown[]) {
            return {
              async first() {
                if (sql.includes('WHERE slug = ?')) {
                  const slug = String(params[0]);
                  if (slug === 'target-slug') {
                    return {
                      id: 'brf-target',
                      title: '타깃 글',
                      summary: '',
                      body_markdown: '본문',
                      source_fact_summary: '',
                      surface_news: '',
                      hidden_mechanism: '',
                      second_order_impact: '',
                      base_scenario: '',
                      counter_scenario: '',
                      bias_note: '',
                      editor_note: '',
                      checkpoints_json: '[]',
                      parent_briefing_id: null,
                    };
                  }
                  return { id: 'brf-hop-0', parent_briefing_id: 'brf-hop-1' };
                }
                hop += 1;
                return { parent_briefing_id: `brf-hop-${hop + 1}` };
              },
            };
          },
        };
      },
    };
    const locals = {
      runtime: {
        env: { DB: deepChainDb, EDITOR_PASSWORD: secret, PUBLIC_SITE_URL: origin },
      },
    } as unknown as App.Locals;

    const res = await PATCH({
      request: new Request(`${origin}/api/editor/briefing`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          Cookie: `round_editor_session=${token}`,
        },
        body: JSON.stringify({
          slug: 'target-slug',
          title: '제목',
          summary: '',
          bodyMarkdown: '본문',
          sourceName: '출처',
          sourceUrl: '',
          sourceFactSummary: '',
          baseScenario: '',
          counterScenario: '',
          confidencePct: null,
          biasNote: '',
          editorNote: '',
          thesisStatus: 'watching',
          followupLogs: [],
          parentBriefingSlug: 'deep-parent-slug',
        }),
      }),
      url: new URL(`${origin}/api/editor/briefing`),
      locals,
    } as Parameters<typeof PATCH>[0]);
    expect(res.status).toBe(400);
  });

  it('strips nested 4-backtick, tilde, and unclosed fences in extractBriefingEditDiffs without leaking chart edits into prose diffs (RSI Cycle 59)', () => {
    const base = {
      title: '제목',
      summary: '부제',
      bodyMarkdown: [
        '공통 본문 문단이다.',
        '````markdown\n```chart\ntype: bar\nA: 10\n```\n````',
        '~~~chart\ntype: line\nB: 20\n~~~',
        '```chart\nunclosed: 1',
      ].join('\n\n'),
      sourceFactSummary: '',
      baseScenario: '',
      counterScenario: '',
      biasNote: '',
      editorNote: '',
    };
    const edited = {
      ...base,
      bodyMarkdown: [
        '공통 본문 문단이다.',
        '````markdown\n```chart\ntype: bar\nA: 999\n```\n````',
        '~~~chart\ntype: line\nB: 888\n~~~',
        '```chart\nunclosed: 777',
      ].join('\n\n'),
    };
    const diff = extractBriefingEditDiffs(base, edited);
    expect(diff.changedFields).toEqual(['bodyMarkdown']);
    expect(diff.diffs).toEqual([]);

    // Long excerpt truncation avoids splitting UTF-16 surrogate pairs at the 220-char boundary (RSI Cycle 74)
    const emojiDiff = extractBriefingEditDiffs(
      { ...base, title: `${'가'.repeat(218)}📊끝` },
      { ...base, title: `${'나'.repeat(218)}📈끝` },
    );
    expect(emojiDiff.diffs[0]?.before.isWellFormed()).toBe(true);
    expect(emojiDiff.diffs[0]?.after.isWellFormed()).toBe(true);
  });

  it('rejects control-char GET slug and preserves 200 save response if post-save company autolink lookup throws (RSI Cycle 78)', async () => {
    const secret = 'test-editor-secret-c78';
    const token = await createEditorSessionToken(secret);
    const origin = 'https://roundfolio.net';

    // Control-char slug on GET -> 400
    const badSlugUrl = new URL(`${origin}/api/editor/briefing?slug=ok%00bad`);
    const badSlugRes = await GET({
      request: new Request(badSlugUrl, {
        method: 'GET',
        headers: { Cookie: `round_editor_session=${token}` },
      }),
      url: badSlugUrl,
      locals: { runtime: { env: { EDITOR_PASSWORD: secret } } } as unknown as App.Locals,
    } as Parameters<typeof GET>[0]);
    expect(badSlugRes.status).toBe(400);

    // Post-save company lookup failure must NOT turn a committed UPDATE into a 503
    let updateRan = false;
    const partialFailDb = {
      prepare(sql: string) {
        return {
          bind() {
            return {
              async first() {
                if (sql.includes('FROM briefings')) {
                  return {
                    id: 'brf-c78',
                    title: '기존 제목',
                    summary: '기존 요약',
                    body_markdown: '기존 본문',
                    source_fact_summary: '',
                    surface_news: '',
                    hidden_mechanism: '',
                    second_order_impact: '',
                    base_scenario: '',
                    counter_scenario: '',
                    bias_note: '',
                    editor_note: '',
                    checkpoints_json: '[]',
                    parent_briefing_id: null,
                  };
                }
                return null;
              },
              async run() {
                if (sql.includes('UPDATE briefings')) updateRan = true;
                return { success: true };
              },
              async all() {
                if (sql.includes('FROM companies')) {
                  throw new Error('D1 transient companies table error');
                }
                return { results: [] };
              },
            };
          },
          async all() {
            if (sql.includes('FROM companies')) {
              throw new Error('D1 transient companies table error');
            }
            return { results: [] };
          },
        };
      },
    };
    const patchRes = await PATCH({
      request: new Request(`${origin}/api/editor/briefing`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          Cookie: `round_editor_session=${token}`,
        },
        body: JSON.stringify({
          slug: 'test-slug-c78',
          title: '수정된 제목',
          summary: '수정된 요약',
          bodyMarkdown: '수정된 본문입니다.',
          sourceName: '출처',
          sourceUrl: '',
          sourceFactSummary: '',
          baseScenario: '',
          counterScenario: '',
          confidencePct: null,
          biasNote: '',
          editorNote: '',
          thesisStatus: 'watching',
          followupLogs: [],
        }),
      }),
      url: new URL(`${origin}/api/editor/briefing`),
      locals: {
        runtime: { env: { DB: partialFailDb, EDITOR_PASSWORD: secret, PUBLIC_SITE_URL: origin } },
      } as unknown as App.Locals,
    } as Parameters<typeof PATCH>[0]);
    expect(updateRan).toBe(true);
    expect(patchRes.status).toBe(200);
    const patchJson = (await patchRes.json()) as { ok: boolean; bodyHtml: string };
    expect(patchJson.ok).toBe(true);
    expect(patchJson.bodyHtml).toContain('수정된 본문입니다.');
  });

  it('rejects control characters in editor preview/patch slugs and company profile IDs (RSI Cycle 85)', async () => {
    const origin = 'https://roundfolio.net';
    const secret = 'editor-secret-c85';
    const token = await createEditorSessionToken(secret);
    const locals = {
      runtime: { env: { EDITOR_PASSWORD: secret, PUBLIC_SITE_URL: origin } },
    } as unknown as App.Locals;

    const badPreview = await POST({
      request: new Request(`${origin}/api/editor/briefing`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          Cookie: `round_editor_session=${token}`,
        },
        body: JSON.stringify({ bodyMarkdown: '본문', slug: 'bad\nslug' }),
      }),
      url: new URL(`${origin}/api/editor/briefing`),
      locals,
    } as Parameters<typeof POST>[0]);
    expect(badPreview.status).toBe(400);

    const badPatch = await PATCH({
      request: new Request(`${origin}/api/editor/briefing`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          Cookie: `round_editor_session=${token}`,
        },
        body: JSON.stringify({
          slug: 'ok-slug',
          parentBriefingSlug: 'parent\u0007bad',
          title: '제목',
          summary: '',
          bodyMarkdown: '본문',
          sourceName: '',
          sourceUrl: '',
          sourceFactSummary: '',
          baseScenario: '',
          counterScenario: '',
          biasNote: '',
          editorNote: '',
          thesisStatus: 'watching',
          followupLogs: [],
        }),
      }),
      url: new URL(`${origin}/api/editor/briefing`),
      locals,
    } as Parameters<typeof PATCH>[0]);
    expect(badPatch.status).toBe(400);

    const badCompanyPatch = await PATCH_COMPANY_PROFILE({
      request: new Request(`${origin}/api/editor/company-profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          Cookie: `round_editor_session=${token}`,
        },
        body: JSON.stringify({
          companyId: 'us-nvda\0evil',
          oneLiner: '테스트',
          rows: [],
        }),
      }),
      url: new URL(`${origin}/api/editor/company-profile`),
      locals,
    } as Parameters<typeof PATCH_COMPANY_PROFILE>[0]);
    expect(badCompanyPatch.status).toBe(400);
  });

  it('preserves confidence_pct when omitted from PATCH, clears when explicitly null, and handles whitespace blank-line diffs (RSI Cycle 94)', async () => {
    const db = createSeededTestD1();
    const secret = 'editor-secret-c94';
    const token = await createEditorSessionToken(secret);
    const origin = 'https://roundfolio.net';
    const locals = {
      runtime: { env: { DB: db, EDITOR_PASSWORD: secret, PUBLIC_SITE_URL: origin } },
    } as unknown as App.Locals;

    try {
      const slug = 'dell-ai-server-margin-squeeze-memory-pricing-power';
      await db.prepare('UPDATE briefings SET confidence_pct = 78 WHERE slug = ?').bind(slug).run();
      const before = await fetchPublishedBriefingBySlug(db, slug);
      expect(before?.confidencePct).toBe(78);

      const basePayload = {
        slug: before!.slug,
        title: before!.title,
        summary: before!.summary,
        bodyMarkdown: before!.bodyMarkdown,
        sourceName: before!.sourceName,
        sourceUrl: before!.sourceUrl,
        sourceFactSummary: before!.sourceFactSummary,
        baseScenario: before!.baseScenario,
        counterScenario: before!.counterScenario,
        biasNote: before!.biasNote,
        editorNote: before!.editorNote,
        thesisStatus: before!.thesisStatus,
        followupLogs: before!.followupLogs,
      };

      // Omitting confidencePct must preserve existing 78 rather than wiping it to null
      const preserveRes = await PATCH({
        request: new Request(`${origin}/api/editor/briefing`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Origin: origin,
            Cookie: `round_editor_session=${token}`,
          },
          body: JSON.stringify(basePayload),
        }),
        url: new URL(`${origin}/api/editor/briefing`),
        locals,
      } as Parameters<typeof PATCH>[0]);
      expect(preserveRes.status).toBe(200);
      const afterPreserve = await fetchPublishedBriefingBySlug(db, slug);
      expect(afterPreserve?.confidencePct).toBe(78);

      // Explicit confidencePct: null must clear it to null
      const clearRes = await PATCH({
        request: new Request(`${origin}/api/editor/briefing`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Origin: origin,
            Cookie: `round_editor_session=${token}`,
          },
          body: JSON.stringify({ ...basePayload, confidencePct: null }),
        }),
        url: new URL(`${origin}/api/editor/briefing`),
        locals,
      } as Parameters<typeof PATCH>[0]);
      expect(clearRes.status).toBe(200);
      const afterClear = await fetchPublishedBriefingBySlug(db, slug);
      expect(afterClear?.confidencePct).toBeNull();
    } finally {
      db.close();
    }

    // Blank line containing spaces still splits paragraphs cleanly for prose diffs
    const diffRes = extractBriefingEditDiffs(
      {
        title: '제목',
        summary: '요약',
        bodyMarkdown: '첫 문단 그대로다.\n   \n두 번째 문단 변경 전.',
        sourceFactSummary: '',
        baseScenario: '',
        counterScenario: '',
        biasNote: '',
        editorNote: '',
      },
      {
        title: '제목',
        summary: '요약',
        bodyMarkdown: '첫 문단 그대로다.\n\t\n두 번째 문단 변경 후.',
        sourceFactSummary: '',
        baseScenario: '',
        counterScenario: '',
        biasNote: '',
        editorNote: '',
      },
    );
    expect(diffRes.diffs).toHaveLength(1);
    expect(diffRes.diffs[0]).toMatchObject({
      field: 'bodyMarkdown',
      before: '두 번째 문단 변경 전.',
      after: '두 번째 문단 변경 후.',
    });
    expect(parseStoredEditDiffsJson('[[], {"field":"title","label":"제목","before":"a","after":"b"}]')).toHaveLength(1);

    // RSI Cycle 107: nullish before/after snapshots degrade cleanly instead of throwing TypeError
    const nullBeforeDiff = extractBriefingEditDiffs(
      null as unknown as Parameters<typeof extractBriefingEditDiffs>[0],
      {
        title: '새 제목',
        summary: '',
        bodyMarkdown: '',
        sourceFactSummary: '',
        baseScenario: '',
        counterScenario: '',
        biasNote: '',
        editorNote: '',
      },
    );
    expect(nullBeforeDiff.changedFields).toEqual(['title']);
    expect(nullBeforeDiff.diffs[0]?.before).toBe('(비어 있음)');
    expect(nullBeforeDiff.diffs[0]?.after).toBe('새 제목');
  });

  it('returns editable briefing payload on authenticated GET ?includeBriefing=1 and keeps anonymous briefing HTML free of raw markdown props', async () => {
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
      const slug = 'dell-ai-server-margin-squeeze-memory-pricing-power';
      const reqUrl = new URL(
        `${origin}/api/editor/briefing?slug=${encodeURIComponent(slug)}&includeBriefing=1`,
      );

      // 1. Unauthenticated GET ?includeBriefing=1 must return 401 + no-store
      const unauthRes = await GET({
        request: new Request(reqUrl, { method: 'GET' }),
        url: reqUrl,
        locals,
      } as Parameters<typeof GET>[0]);
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.headers.get('Cache-Control')).toContain('no-store');

      // 2. Authenticated GET ?includeBriefing=1 returns full editable briefing + logs
      const authRes = await GET({
        request: new Request(reqUrl, {
          method: 'GET',
          headers: { Cookie: `round_editor_session=${token}` },
        }),
        url: reqUrl,
        locals,
      } as Parameters<typeof GET>[0]);
      expect(authRes.status).toBe(200);
      expect(authRes.headers.get('Cache-Control')).toContain('no-store');
      const authJson = (await authRes.json()) as {
        logs: unknown[];
        briefing?: { slug: string; bodyMarkdown: string; title: string };
      };
      expect(Array.isArray(authJson.logs)).toBe(true);
      expect(authJson.briefing?.slug).toBe(slug);
      expect(authJson.briefing?.bodyMarkdown.length).toBeGreaterThan(20);

      // 3. Authenticated GET ?includeBriefing=1 for unknown slug returns 404
      const missingUrl = new URL(`${origin}/api/editor/briefing?slug=does-not-exist&includeBriefing=1`);
      const missingRes = await GET({
        request: new Request(missingUrl, {
          method: 'GET',
          headers: { Cookie: `round_editor_session=${token}` },
        }),
        url: missingUrl,
        locals,
      } as Parameters<typeof GET>[0]);
      expect(missingRes.status).toBe(404);
    } finally {
      db.close();
    }

    // 4. Static contract on briefings/[slug].astro: anonymous visitors pass briefing={null} with client:idle & 5m edge TTL
    const astroSource = fs.readFileSync(
      path.resolve(__dirname, '../src/pages/briefings/[slug].astro'),
      'utf-8',
    );
    expect(astroSource).toContain('const editableBriefing = editorAuth.authenticated');
    expect(astroSource).toContain('briefing={null}');
    expect(astroSource).toContain('client:idle');
    expect(astroSource).toContain('edgeMaxAge: 300');
  });

  it('POST /api/editor/briefing with action=naver_kit enforces auth/origin and generates non-duplicate Naver entry kit server-side', async () => {
    const db = createSeededTestD1();
    try {
      const secret = 'test-naver-kit-secret-2026';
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
      const token = await createEditorSessionToken(secret);
      const endpoint = new URL(`${origin}/api/editor/briefing`);
      const payload = {
        action: 'naver_kit',
        slug: 'sk-hynix-hbm4-test',
        title: '엔비디아 루빈 HBM4 점유율은 SK하이닉스가 지킬까',
        summary: 'HBM4 세대에서 파운드리 베이스 다이 결합이 핵심 변수로 떠올랐다.',
        bodyMarkdown:
          '## 핵심 변수\n\n==**엔비디아 루빈 초기 물량은 SK하이닉스가 60% 이상을 지킬 가능성이 높다.**==',
        linkTarget: 'article',
      };

      const unauthRes = await POST({
        request: new Request(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: origin },
          body: JSON.stringify(payload),
        }),
        url: endpoint,
        locals,
      } as Parameters<typeof POST>[0]);
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.headers.get('Cache-Control')).toContain('no-store');

      const badOriginRes = await POST({
        request: new Request(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://evil.example',
            Cookie: `round_editor_session=${token}`,
          },
          body: JSON.stringify(payload),
        }),
        url: endpoint,
        locals,
      } as Parameters<typeof POST>[0]);
      expect(badOriginRes.status).toBe(403);

      const okRes = await POST({
        request: new Request(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: origin,
            Cookie: `round_editor_session=${token}`,
          },
          body: JSON.stringify(payload),
        }),
        url: endpoint,
        locals,
      } as Parameters<typeof POST>[0]);
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get('Cache-Control')).toContain('no-store');
      const okJson = (await okRes.json()) as {
        kit: { naverTitle: string; bodyText: string; urlCount: number; hasRawMarkdown: boolean };
      };
      expect(okJson.kit.naverTitle).not.toBe(payload.title);
      expect(okJson.kit.urlCount).toBe(1);
      expect(okJson.kit.hasRawMarkdown).toBe(false);
      expect(okJson.kit.bodyText).toContain('https://roundfolio.net/briefings/sk-hynix-hbm4-test');
    } finally {
      db.close();
    }
  });
});
