import { describe, expect, it } from 'vitest';
import type { IngestEditorialDraftRequest } from '@second-order/shared';
import {
  computeNgramJaccardSimilarity,
  evaluateEngineAAutoPublishGate,
  isApprovedOfficialSourceUrl,
  parseStrictCalendarIsoDate,
} from '../src/lib/engine-a-publish-gate.js';
import { ingestEditorialDraftIntoD1 } from '../src/lib/editorial-draft-ingest.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { fetchPublishedBriefingBySlug } from '../src/lib/queries/details.js';
import { POST as EDITORIAL_DRAFT_POST } from '../src/pages/api/ingest/editorial-draft.js';
import { GET as INGEST_STATE_GET } from '../src/pages/api/ingest/state.js';
import { GET as SITEMAP_GET } from '../src/pages/sitemap.xml.js';

function makeIngestLocals(db: unknown, token = 'engine-a-test-token-2026'): App.Locals {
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

const VALID_ENGINE_A_BODY = `## 2026년 퇴직금 IRP 연금수령 21년 차 50% 감면 기준

퇴직금을 일시금으로 찾지 않고 개인형 퇴직연금 계좌인 IRP로 옮겨 만 55세 이후 연금 형태로 나눠 받으면 퇴직소득세를 단계별로 깎아준다. 2026년 1월 1일부터 시행된 소득세법 개정으로 실제 연금을 수령한 연차가 20년을 넘어 21년 차에 들어가면 기존 40% 감면 구간에서 **50% 감면 구간**이 새로 열렸다.

| 실제 수령연차 | 퇴직소득세 감면율 | 실제 납부 비중 | 연금수령한도 적용 |
|---|---|---|---|
| 1년~10년 차 | 30% 감면 | 산출세액의 70% | 계좌 평가액 ÷ (11 − 수령연차) × 120% |
| 11년~20년 차 | 40% 감면 | 산출세액의 60% | 11년 차부터 연금수령한도 폐지 |
| 21년 차 이상 | 50% 감면 | 산출세액의 50% | 한도 없이 자유 인출 가능 |

여기서 투자자가 가장 자주 혼동하는 대목은 연금수령연차와 실제 수령연차의 차이다. 연금수령한도가 사라지는 11년 차 기준은 연금을 개시한 뒤 지난 햇수를 세는 연금수령연차로 계산한다. 반면 40%와 50% 퇴직소득세 감면율은 실제로 계좌에서 돈을 한 번이라도 찾아 쓴 해만 누적하는 실제 수령연차 기준으로 판정한다. 중간에 3년 동안 연금을 한 푼도 받지 않고 쉬었다면 수령한도 연차는 계속 늘어나지만 감면 연차는 멈춰 선다.

## 퇴직금 2억 원 산출세액 1,000만 원 구간별 세금 비교

퇴직금 원금이 2억 원이고 일시금 수령 시 퇴직소득세 산출세액이 1,000만 원인 은퇴자를 기준으로 수령 기간별 세금 차이를 계산해 보면 차이가 또렷하다. 10년 동안 균등하게 나누어 받으면 30% 감면을 받아 700만 원을 내고 300만 원을 아낀다. 20년 동안 균등하게 받으면 앞 10년은 30%, 뒤 10년은 40%를 적용받아 총 세금이 650만 원으로 내려간다.

만약 25년 동안 균등 수령하면 21년 차부터 5년 치 인출분에 50% 감면이 붙어 총 세금이 620만 원까지 줄어든다. 한 걸음 더 나아가 만 55세에 계좌를 개시해 처음 10년 동안은 매년 소액만 찾아 실제 수령연차 10년을 먼저 채우고, 11년~20년 차에 45%, 21년~25년 차에 50%를 집중 수령하면 총 세금이 **555만 원**으로 내려가 일시금 대비 ==**445만 원의 퇴직소득세를 줄일 수 있다.**==

## 퇴직금 원금과 운용수익 분리 관리와 건보료 기준

IRP 계좌 안에 들어 있는 자금은 세법상 정해진 순서대로 빠져나간다. 세액공제를 받지 않은 납입 원금이 가장 먼저 세금 없이 나가고, 두 번째로 이연된 퇴직금 원금이 30%~50% 감면 세율로 출금되며, 마지막으로 세액공제 원금과 계좌 운용수익이 3.3%~5.5% 연금소득세 대상으로 나온다. 퇴직금 원금 자체는 사적연금 분리과세 한도인 연 1,500만 원 합산과 건강보험료 피부양자 소득 산정에서 모두 제외된다.

다만 퇴직금을 IRP 안에서 ETF나 예금으로 굴려 새로 얻은 운용수익은 사적연금 연 1,500만 원 한도에 포함된다. 따라서 퇴직금 원금을 받은 IRP 계좌와 직장 생활 중 세액공제용으로 적립한 IRP 계좌를 두 개로 분리해 관리하면 은퇴 후 인출 연차 조절과 1,500만 원 분리과세 한도 관리가 훨씬 수월해진다. 종신연금 형태로 수령할 때 원천징수세율도 2026년부터 지방소득세 포함 4.4%에서 3.3%로 낮아졌으므로 은퇴 전 금융사별 수령 약정 조건을 미리 확인해 두는 편이 좋다.

연금 개시 시점과 10년 수령 연차 확보 여부에 따라 같은 퇴직금 2억 원에서도 수백만 원의 세금 차이가 발생하므로 만 55세 직전에 계좌 분리 여부와 연간 인출 비율을 먼저 정해 두어야 한다. 추가로 국민연금 수령 시기를 늦출 때 생기는 60~65세 소득 공백기에는 퇴직금 원금을 먼저 소액 개시해 두면 세율 감면 연차를 쌓으면서 건보료 피부양자 자격도 동시에 지킬 수 있다. 다만 IRP 계좌를 중도 해지하면 감면 혜택이 사라지고 원래 퇴직소득세 전액과 운용수익 16.5% 기타소득세가 부과되므로 유동 자금 비중을 먼저 분리해 두어야 한다.`;

function makeValidEngineAPayload(
  overrides: Partial<IngestEditorialDraftRequest> & Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    slug: 'engine-a-irp-50pct-reduction-2026',
    title: '퇴직금 IRP 21년 나눠 받으면 퇴직소득세 절반으로 줄까',
    summary: '2026년 시행 20년 초과 50% 감면 구간과 실제 수령연차 함정을 계산했다.',
    bodyMarkdown: VALID_ENGINE_A_BODY,
    sectorCode: 'other',
    editorialTrack: 'tools_faq',
    signalType: 'regulation_policy',
    marketScope: 'KR',
    thesisStatus: 'none',
    autoPublish: true,
    asOfDate: '2026-12-20',
    canonicalKey: 'irp-severance-50pct-2026',
    officialSources: [
      {
        name: '국가법령정보센터 소득세법 제129조',
        url: 'https://www.law.go.kr/법령/소득세법/제129조',
        asOf: '2026-12-20',
      },
      {
        name: '국세청 연금소득 과세 안내',
        url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=6591',
        asOf: '2026-12-20',
      },
    ],
    ...overrides,
  };
}

describe('Engine A auto-publish gate unit checks', () => {
  it('enforces exact hostname or subdomain matching on official 1st-party sources and blocks bypasses', () => {
    expect(isApprovedOfficialSourceUrl('https://www.nts.go.kr/tax')).toBe(true);
    expect(isApprovedOfficialSourceUrl('https://law.go.kr/법령/소득세법')).toBe(true);
    expect(isApprovedOfficialSourceUrl('https://dis.kofia.or.kr/fund')).toBe(true);
    expect(isApprovedOfficialSourceUrl('https://dart.fss.or.kr/dsab001/main.do')).toBe(true);
    expect(isApprovedOfficialSourceUrl('https://www.nhis.or.kr/nhis/index.do')).toBe(true);

    // Substring / lookalike / userinfo / protocol bypass attacks MUST fail
    expect(isApprovedOfficialSourceUrl('https://nts.go.kr.evil.com/tax')).toBe(false);
    expect(isApprovedOfficialSourceUrl('https://evil-nts.go.kr/tax')).toBe(false);
    expect(isApprovedOfficialSourceUrl('https://evil.com/https://www.nts.go.kr')).toBe(false);
    expect(isApprovedOfficialSourceUrl('https://user:pass@www.nts.go.kr/tax')).toBe(false);
    expect(isApprovedOfficialSourceUrl('javascript://www.nts.go.kr/%0aalert(1)')).toBe(false);
    expect(isApprovedOfficialSourceUrl('https://blog.naver.com/nts_tax')).toBe(false);
  });

  it('strictly validates calendar ISO dates and rejects invalid or stale (>365d) sources', () => {
    expect(parseStrictCalendarIsoDate('2026-12-25')).toBe('2026-12-25');
    expect(parseStrictCalendarIsoDate('2026-02-30')).toBeNull();
    expect(parseStrictCalendarIsoDate('2026-13-01')).toBeNull();
    expect(parseStrictCalendarIsoDate('not-a-date')).toBeNull();

    const payload = makeValidEngineAPayload({ asOfDate: '2025-10-01' }) as IngestEditorialDraftRequest;
    const staleGate = evaluateEngineAAutoPublishGate(payload, [], { nowDate: '2026-12-25' });
    expect(staleGate.ok).toBe(false);
    expect(staleGate.engineBLocked).toBe(false);
    expect(staleGate.reasons.some((r) => r.includes('허용 기한'))).toBe(true);
  });

  it('hard-locks Engine B tracks (industry and perspective even on sectorCode=other)', () => {
    const industryDraft = makeValidEngineAPayload({
      sectorCode: 'semiconductor_ai',
      editorialTrack: 'industry',
    }) as IngestEditorialDraftRequest;
    const indGate = evaluateEngineAAutoPublishGate(industryDraft, [], { nowDate: '2026-12-25' });
    expect(indGate.ok).toBe(false);
    expect(indGate.engineBLocked).toBe(true);
    expect(indGate.resolvedTrack).toBe('industry');

    const perspectiveOther = makeValidEngineAPayload({
      sectorCode: 'other',
      editorialTrack: 'perspective',
    }) as IngestEditorialDraftRequest;
    const perspGate = evaluateEngineAAutoPublishGate(perspectiveOther, [], { nowDate: '2026-12-25' });
    expect(perspGate.ok).toBe(false);
    expect(perspGate.engineBLocked).toBe(true);
    expect(perspGate.resolvedTrack).toBe('perspective');
  });

  it('enforces readable density, table/chart structure, 3-gram similarity, canonicalKey uniqueness, and AGENTS.md style', () => {
    const base = makeValidEngineAPayload() as IngestEditorialDraftRequest;
    const passGate = evaluateEngineAAutoPublishGate(base, [], { nowDate: '2026-12-25' });
    expect(passGate.ok).toBe(true);
    expect(passGate.metrics.readableCharCount).toBeGreaterThanOrEqual(1500);
    expect(passGate.metrics.hasTable).toBe(true);

    // Fails when missing table/chart
    const noTableBody = VALID_ENGINE_A_BODY.replace(/\|[^\n]+\n/g, '');
    const noTableGate = evaluateEngineAAutoPublishGate(
      { ...base, bodyMarkdown: noTableBody },
      [],
      { nowDate: '2026-12-25' },
    );
    expect(noTableGate.ok).toBe(false);
    expect(noTableGate.reasons.some((r) => r.includes('비교표 또는 데이터 차트'))).toBe(true);

    // Fails when decorative punctuation or forbidden AI phrase or unrendered ** appears
    const badStyleGate = evaluateEngineAAutoPublishGate(
      {
        ...base,
        title: '퇴직금 IRP — 공식이 깨졌다',
        bodyMarkdown: `${VALID_ENGINE_A_BODY}\n\n결국 **미해석 별표가 남는 문장`,
      },
      [],
      { nowDate: '2026-12-25' },
    );
    expect(badStyleGate.ok).toBe(false);
    expect(badStyleGate.reasons.some((r) => r.includes('장식 기호'))).toBe(true);
    expect(badStyleGate.reasons.some((r) => r.includes('금지 표현'))).toBe(true);
    expect(badStyleGate.reasons.some((r) => r.includes('미해석 원시 마크다운'))).toBe(true);

    // Fails on near-duplicate published body or duplicate canonicalKey
    expect(computeNgramJaccardSimilarity(VALID_ENGINE_A_BODY, VALID_ENGINE_A_BODY, 3)).toBe(1);
    const dupGate = evaluateEngineAAutoPublishGate(
      base,
      [
        {
          slug: 'existing-other-slug',
          title: '기존 발행 퇴직금 IRP 50% 감면 가이드',
          bodyMarkdown: VALID_ENGINE_A_BODY,
          canonicalKey: 'irp-severance-50pct-2026',
        },
      ],
      { nowDate: '2026-12-25' },
    );
    expect(dupGate.ok).toBe(false);
    expect(dupGate.reasons.some((r) => r.includes('canonicalKey'))).toBe(true);
    expect(dupGate.reasons.some((r) => r.includes('본문 3-gram 유사도'))).toBe(true);
  });
});

describe('POST /api/ingest/editorial-draft Engine A auto-publish & Engine B hard-lock integration', () => {
  it('returns 403 for Engine B autoPublish, 422 for failing Engine A gate, 200 published_engine_a when passing, and 409 on published overwrite', async () => {
    const db = createSeededTestD1();
    const token = 'engine-a-integration-secret';
    const locals = makeIngestLocals(db, token);
    const endpoint = 'https://roundfolio.net/api/ingest/editorial-draft';

    const postDraft = (payload: Record<string, unknown>) =>
      EDITORIAL_DRAFT_POST({
        request: new Request(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
        locals,
      } as Parameters<typeof EDITORIAL_DRAFT_POST>[0]);

    try {
      // 1. Engine B (`industry`) with autoPublish: true -> 403, writes NOTHING to D1
      const indSlug = 'blocked-engine-b-industry-autopub';
      const indRes = await postDraft(
        makeValidEngineAPayload({
          slug: indSlug,
          sectorCode: 'semiconductor_ai',
          editorialTrack: 'industry',
          autoPublish: true,
        }),
      );
      expect(indRes.status).toBe(403);
      expect(indRes.headers.get('Cache-Control')).toContain('no-store');
      const indJson = (await indRes.json()) as { ok: boolean; action: string };
      expect(indJson).toMatchObject({ ok: false, action: 'rejected_engine_b_lock' });
      const indRow = await db.prepare('SELECT id FROM briefings WHERE slug = ?').bind(indSlug).first();
      expect(indRow).toBeNull();

      // 2. Engine B (`perspective` on sectorCode='other') with autoPublish: true -> 403, writes NOTHING
      const perspSlug = 'blocked-engine-b-perspective-autopub';
      const perspRes = await postDraft(
        makeValidEngineAPayload({
          slug: perspSlug,
          sectorCode: 'other',
          editorialTrack: 'perspective',
          autoPublish: true,
        }),
      );
      expect(perspRes.status).toBe(403);
      expect(((await perspRes.json()) as { action: string }).action).toBe('rejected_engine_b_lock');
      expect(await db.prepare('SELECT id FROM briefings WHERE slug = ?').bind(perspSlug).first()).toBeNull();

      // 3. Engine A (`tools_faq`) failing gate (no official source) -> 422, writes NOTHING
      const failSlug = 'failed-engine-a-no-official-source';
      const failRes = await postDraft(
        makeValidEngineAPayload({
          slug: failSlug,
          officialSources: [{ name: '개인 블로그', url: 'https://example.com/tax' }],
          sourceUrl: '',
        }),
      );
      expect(failRes.status).toBe(422);
      const failJson = (await failRes.json()) as {
        ok: boolean;
        action: string;
        gateReasons: string[];
      };
      expect(failJson.ok).toBe(false);
      expect(failJson.action).toBe('rejected_gate_failed');
      expect(failJson.gateReasons.length).toBeGreaterThanOrEqual(1);
      expect(await db.prepare('SELECT id FROM briefings WHERE slug = ?').bind(failSlug).first()).toBeNull();

      // 4. Engine A (`tools_faq`) passing all gates -> 200 published_engine_a, immediately live in DB & sitemap
      const okSlug = 'engine-a-irp-50pct-live-test';
      const okRes = await postDraft(makeValidEngineAPayload({ slug: okSlug }));
      expect(okRes.status).toBe(200);
      const okJson = (await okRes.json()) as {
        ok: boolean;
        action: string;
        status: string;
        publishedAt: string | null;
      };
      expect(okJson).toMatchObject({
        ok: true,
        action: 'published_engine_a',
        status: 'published',
      });
      expect(okJson.publishedAt).toBeTruthy();

      const live = await fetchPublishedBriefingBySlug(db, okSlug);
      expect(live).not.toBeNull();
      expect(live?.status).toBe('published');
      expect(live?.editorialTrack).toBe('tools_faq');
      expect(live?.sourceUrl).toBe(new URL('https://www.law.go.kr/법령/소득세법/제129조').href);

      const sitemapRes = await SITEMAP_GET({
        locals,
        url: new URL('https://roundfolio.net/sitemap.xml'),
      } as Parameters<typeof SITEMAP_GET>[0]);
      expect(await sitemapRes.text()).toContain(okSlug);

      // 5. Re-posting same published slug -> 409 skipped_published
      const conflictRes = await postDraft(
        makeValidEngineAPayload({ slug: okSlug, overwriteDraft: true }),
      );
      expect(conflictRes.status).toBe(409);
      expect(((await conflictRes.json()) as { action: string }).action).toBe('skipped_published');

      // 6. Posting a different slug with same canonicalKey or near-duplicate body -> 422 rejected_gate_failed
      const dupSlug = 'engine-a-irp-50pct-doorway-copy';
      const dupRes = await postDraft(makeValidEngineAPayload({ slug: dupSlug }));
      expect(dupRes.status).toBe(422);
      const dupJson = (await dupRes.json()) as { action: string; gateReasons: string[] };
      expect(dupJson.action).toBe('rejected_gate_failed');
      expect(dupJson.gateReasons.some((r) => r.includes('canonicalKey'))).toBe(true);
      expect(await db.prepare('SELECT id FROM briefings WHERE slug = ?').bind(dupSlug).first()).toBeNull();

      // 7. Existing draft promotion: overwriteDraft: false -> skipped_existing_draft; overwriteDraft: true -> published_engine_a
      const promoSlug = 'engine-a-draft-promotion-target';
      const promoBody = `## 2026년 국민연금 조기수령과 연기수령 손익분기 나이 계산

2026년 1월 1일부터 국민연금 보험료율이 기존 9%에서 9.5%로 오르고 소득대체율이 43%로 개편되면서, 만 65세 정상 수령 대신 최대 5년 앞당기는 조기노령연금이나 최대 5년 늦추는 연기연금을 고민하는 은퇴 예정자가 늘었다. 조기수령은 1년 앞당길 때마다 연 6%씩 깎여 5년 조기 수령 시 정상 연금의 **70%**만 평생 받는다. 반대로 연기연금은 1년 미룰 때마다 연 7.2%씩 불어나 5년 연기 시 정상 연금의 **136%**를 수령한다.

| 수령 방식 | 개시 연령 | 월 수령액 (정상 150만 기준) | 정상 수령과 누적 역전 나이 |
|---|---|---|---|
| 5년 조기수령 (70%) | 만 60세 | 105만 원 | 만 76세 8개월까지 조기 우위 |
| 정상 수령 (100%) | 만 65세 | 150만 원 | 만 76세 9개월~83세 10개월 우위 |
| 5년 연기수령 (136%) | 만 70세 | 204만 원 | 만 83세 11개월부터 연기 우위 |

명목 누적 수령액만 놓고 계산하면 5년 조기수령은 60세부터 64세까지 5년 동안 6,300만 원을 먼저 받아두기 때문에, 정상 수령이 이 격차를 따라잡는 시점은 만 76세 8개월이다. 마찬가지로 5년 연기수령은 65세부터 69세까지 받지 못한 9,000만 원을 70세 이후 월 54만 원씩 더 받아 메워야 하므로 만 83세 11개월을 넘겨야 정상 수령 누적액을 추월한다.

## 국민연금 연기 증액과 건강보험료 피부양자 경계 변수

단순 손익분기 나이보다 실전에서 더 자주 놓치는 변수가 건강보험료 피부양자 탈락 여부다. 국민연금은 사적연금(연금저축·IRP 1,500만 원 분리과세)과 달리 **전액이 건강보험료 피부양자 합산소득에 포함**된다. 정상 수령 시 월 150만 원(연 1,800만 원)으로 피부양자 소득 한도 2,000만 원 안쪽에 머물던 은퇴자가 5년 연기로 월 204만 원(연 2,448만 원)을 받게 되면 그 순간 피부양자에서 탈락해 지역가입자로 전환된다.

지역가입자로 바뀌면 연금 소득뿐 아니라 보유 주택 재산과세표준에 대한 재산보험료까지 매달 추가로 내야 하므로 36% 증액분의 상당 부분이 건강보험료로 빠져나간다. 따라서 부부 모두 자녀 피부양자로 등재돼 있다면 국민연금을 100% 연기하기보다 50%~70% 부분 연기를 활용해 연간 공적연금 수령액을 2,000만 원(재산과표 5.4억 초과 시 1,000만 원) 아래로 맞추는 조절이 유리하다.

또한 60~64세 소득 공백기가 걱정된다면 국민연금을 30% 영구 삭감해 조기수령하기 전에 만 55세부터 찾을 수 있는 연금저축과 퇴직금 IRP를 먼저 브리지 자금으로 쓰는 비교가 필요하다. 퇴직금 원금을 20년 이상 나눠 받으면 퇴직소득세를 최대 50% 감면받으면서도 건강보험료 피부양자 소득 합산에서 빠지기 때문에, 60세부터 64세까지 5년 생활비를 사적연금과 퇴직금 원금으로 먼저 메우고 국민연금을 만 65세 정상 개시하는 편이 가구 전체 세후 현금흐름에서 앞서는 사례가 많다.

반대로 건강 상태나 가족력으로 기대수명이 짧거나, 60세 직후 대출 원리금 상환처럼 당장 확정 현금이 급한 가구라면 76세 8개월 이전 구간에서 현금흐름을 먼저 당겨 쓰는 조기수령이 현실적 대안이 될 수 있다. 반대로 65세 이후에도 근로소득이나 사업소득이 이어져 국민연금 감액 구간(초과소득월액 기준)에 걸리는 직장인이라면 감액을 피하기 위해 1년~5년 연기수령을 선택해 소득 정점이 지난 뒤 수령액을 높이는 전략이 유리하다. ==**국민연금 수령 시기는 기대수명뿐 아니라 피부양자 건보료 경계선, 근로소득 감액 기준, 사적연금 브리지 인출 가능 여부를 같이 따져야 실제 평생 가처분 현금이 최대가 된다.**==`;

      const draftInsert = await postDraft({
        slug: promoSlug,
        title: '국민연금 5년 조기수령과 연기수령 손익분기 나이 비교',
        summary: '2026년 개편 기준 조기 70%와 연기 136% 역전 시점과 건보료 피부양자 변수다.',
        bodyMarkdown: promoBody,
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        autoPublish: false,
      });
      expect(draftInsert.status).toBe(200);
      expect(((await draftInsert.json()) as { status: string }).status).toBe('draft');

      // With overwriteDraft: false -> keeps draft untouched
      const skipExisting = await postDraft({
        slug: promoSlug,
        title: '국민연금 5년 조기수령과 연기수령 손익분기 나이 비교',
        summary: '2026년 개편 기준 조기 70%와 연기 136% 역전 시점과 건보료 피부양자 변수다.',
        bodyMarkdown: promoBody,
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        autoPublish: true,
        overwriteDraft: false,
        asOfDate: '2026-12-20',
        canonicalKey: 'national-pension-breakeven-2026',
        officialSources: [
          { name: '국민연금공단 노령연금 안내', url: 'https://www.nps.or.kr/', asOf: '2026-12-20' },
        ],
      });
      expect(skipExisting.status).toBe(200);
      expect(((await skipExisting.json()) as { action: string }).action).toBe('skipped_existing_draft');

      // With overwriteDraft: true -> promotes draft to published_engine_a
      const promoted = await postDraft({
        slug: promoSlug,
        title: '국민연금 5년 조기수령과 연기수령 손익분기 나이 비교',
        summary: '2026년 개편 기준 조기 70%와 연기 136% 역전 시점과 건보료 피부양자 변수다.',
        bodyMarkdown: promoBody,
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        autoPublish: true,
        overwriteDraft: true,
        asOfDate: '2026-12-20',
        canonicalKey: 'national-pension-breakeven-2026',
        officialSources: [
          { name: '국민연금공단 노령연금 안내', url: 'https://www.nps.or.kr/', asOf: '2026-12-20' },
        ],
      });
      expect(promoted.status).toBe(200);
      expect(((await promoted.json()) as { action: string; status: string })).toMatchObject({
        action: 'published_engine_a',
        status: 'published',
      });
      expect((await fetchPublishedBriefingBySlug(db, promoSlug))?.status).toBe('published');

      // 8. Existing Engine B draft cannot be promoted by reclassifying as tools_faq with overwriteDraft: true
      const engineBSlug = 'engine-b-existing-draft-reclassify-guard';
      const insertEngineB = await postDraft({
        slug: engineBSlug,
        title: 'AI 반도체 장비 밸류체인 초안',
        summary: '운영자 검토 대기 산업 초안입니다.',
        bodyMarkdown: promoBody,
        sectorCode: 'semiconductor_ai',
        editorialTrack: 'industry',
        autoPublish: false,
      });
      expect(insertEngineB.status).toBe(200);
      const hijackRes = await postDraft({
        slug: engineBSlug,
        title: 'AI 반도체 장비 밸류체인 초안',
        summary: '운영자 검토 대기 산업 초안입니다.',
        bodyMarkdown: promoBody,
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        autoPublish: true,
        overwriteDraft: true,
        asOfDate: '2026-12-20',
        canonicalKey: 'engine-b-hijack-attempt-2026',
        officialSources: [
          { name: '국세청 안내', url: 'https://www.nts.go.kr/', asOf: '2026-12-20' },
        ],
      });
      expect(hijackRes.status).toBe(403);
      expect(((await hijackRes.json()) as { action: string }).action).toBe('rejected_engine_b_lock');
      expect(await fetchPublishedBriefingBySlug(db, engineBSlug)).toBeNull();
    } finally {
      db.close();
    }
  });

  it('safely returns skipped_published if a concurrent editor publishes a draft during Engine A promotion race', async () => {
    const db = createSeededTestD1();
    try {
      const slug = 'engine-a-race-promotion-slug';
      await ingestEditorialDraftIntoD1(db, {
        slug,
        title: '동시 발행 경합 Engine A 테스트 초안',
        bodyMarkdown: VALID_ENGINE_A_BODY,
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
      });

      const racingDb = {
        prepare: db.prepare.bind(db),
        batch: async (stmts: Parameters<typeof db.batch>[0]) => {
          await db
            .prepare(
              "UPDATE briefings SET status = 'published', published_at = '2026-12-24T09:00:00Z' WHERE slug = ?",
            )
            .bind(slug)
            .run();
          return db.batch(stmts);
        },
      };

      const res = await ingestEditorialDraftIntoD1(
        racingDb as unknown as typeof db,
        makeValidEngineAPayload({
          slug,
          title: '퇴직금 IRP 21년 나눠 받으면 퇴직소득세 절반으로 줄까',
          overwriteDraft: true,
          autoPublish: true,
          companyTags: [{ companyId: 'kr-005930', impactDirection: 'watch' }],
        }),
        { nowDate: '2026-12-25' },
      );
      expect(res.ok).toBe(false);
      expect(res.action).toBe('skipped_published');
      const live = await fetchPublishedBriefingBySlug(db, slug);
      expect(live?.title).toBe('동시 발행 경합 Engine A 테스트 초안');
      expect(live?.companies).toHaveLength(0);
    } finally {
      db.close();
    }
  });

  it('uses shared AGENTS.md style SSOT without false positives on ratios/tickers/possessives and blocks newly covered AI slop', () => {
    // 1. Valid numeric ratio (4.5:5.5), exchange tickers (KRX:005930, NYSE:TM), and English possessive (S&P 500's) MUST PASS
    const cleanRatioPayload = makeValidEngineAPayload({
      slug: 'engine-a-ratio-ticker-clean-2026',
      title: "S&P 500's 4.5:5.5 배분과 KRX:005930 세후 비교",
      summary: '2026년 기준 국내상장 미국 ETF 실부담비용률과 계좌별 세후 수익 차이를 계산했다.',
      bodyMarkdown: `${VALID_ENGINE_A_BODY}\n\n## 4.5:5.5 배분과 NYSE:TM ADR 비교\n\n배분 비율 4.5:5.5와 KRX:005930 배당 재투자 기준을 비교한다.`,
    }) as IngestEditorialDraftRequest;
    const cleanGate = evaluateEngineAAutoPublishGate(cleanRatioPayload, [], { nowDate: '2026-12-25' });
    expect(cleanGate.ok).toBe(true);
    expect(cleanGate.reasons).toEqual([]);

    // 2. Blocks newly covered AGENTS.md slop: ~한 이유 tail, formulaic summary tail, self-ref opener, conjugated slang, ASCII --, and ~~ leak
    const slopPayload = makeValidEngineAPayload({
      slug: 'engine-a-slop-block-2026',
      title: '퇴직금 IRP 21년 나눠 받으면 -- 유리한 이유',
      summary: '연차별 퇴직소득세 감면 차이를 숫자로 비교했다.',
      bodyMarkdown: `[이전 글](/briefings/prev-note)에서 보듯 수익을 뽑아낸다.\n\n${VALID_ENGINE_A_BODY}\n\n~~미해석 취소선 누출`,
    }) as IngestEditorialDraftRequest;
    const slopGate = evaluateEngineAAutoPublishGate(slopPayload, [], { nowDate: '2026-12-25' });
    expect(slopGate.ok).toBe(false);
    expect(slopGate.reasons.some((r) => r.includes('장식 기호'))).toBe(true);
    expect(slopGate.reasons.some((r) => r.includes('미해석 원시 마크다운'))).toBe(true);
    const phraseReason = slopGate.reasons.find((r) => r.includes('금지 표현')) ?? '';
    expect(phraseReason).toContain('title:title_nominal_or_reason_tail');
    expect(phraseReason).toContain('summary:formulaic_summary_tail');
    expect(phraseReason).toContain('bodyMarkdown:self_ref_opener');
    expect(phraseReason).toContain('bodyMarkdown:report_jargon_or_forced_slang');
  });

  it('attributes distinct title-similar and body-similar slugs accurately without cross-contamination', () => {
    const base = makeValidEngineAPayload({
      slug: 'candidate-distinct-sim',
    }) as IngestEditorialDraftRequest;

    const gate = evaluateEngineAAutoPublishGate(
      base,
      [
        {
          slug: 'published-title-twin',
          title: base.title,
          bodyMarkdown: '완전히 다른 주제의 미국 국채 금리와 환율 비교 본문이다. '.repeat(40),
          canonicalKey: 'other-key-1',
        },
        {
          slug: 'published-body-twin',
          title: '전혀 다른 제목의 국민연금 조기수령 분석',
          bodyMarkdown: VALID_ENGINE_A_BODY,
          canonicalKey: 'other-key-2',
        },
      ],
      { nowDate: '2026-12-25' },
    );
    expect(gate.ok).toBe(false);
    expect(gate.metrics.mostSimilarTitleSlug).toBe('published-title-twin');
    expect(gate.metrics.mostSimilarBodySlug).toBe('published-body-twin');
    expect(gate.reasons.some((r) => r.includes('제목 3-gram 유사도') && r.includes('published-title-twin'))).toBe(true);
    expect(gate.reasons.some((r) => r.includes('본문 3-gram 유사도') && r.includes('published-body-twin'))).toBe(true);
  });

  it('excludes auto-published Engine A (tools_faq) briefings from /api/ingest/state Engine B taste feedback', async () => {
    const db = createSeededTestD1();
    const token = 'engine-b-taste-isolation-token';
    const locals = makeIngestLocals(db, token);
    const origin = 'https://roundfolio.net';

    try {
      const pubRes = await EDITORIAL_DRAFT_POST({
        request: new Request(`${origin}/api/ingest/editorial-draft`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(
            makeValidEngineAPayload({
              slug: 'engine-a-tools-faq-no-taste-leak',
              title: '퇴직금 IRP 21년 나눠 받으면 퇴직소득세 절반으로 줄까',
            }),
          ),
        }),
        locals,
      } as Parameters<typeof EDITORIAL_DRAFT_POST>[0]);
      expect(pubRes.status).toBe(200);

      await db
        .prepare(
          `INSERT INTO briefings (id, slug, status, title, sector_code, editorial_track, signal_type, market_scope, region_scope, source_name, source_url, source_published_at, source_fact_summary, surface_news, hidden_mechanism, second_order_impact, counter_scenario, non_obvious_score, editor_note)
           VALUES ('brf-arch-tools-faq', 'archived-tools-faq-slug', 'archived', '보관된 계산기 FAQ', 'other', 'tools_faq', 'regulation_policy', 'KR', 'KR', 'NTS', 'https://www.nts.go.kr/', '2026-12-25T00:00:00Z', '', '', '', '', '', 4, '계산기 초안 폐기')`,
        )
        .run();

      const stateRes = await INGEST_STATE_GET({
        request: new Request(`${origin}/api/ingest/state`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        locals,
      } as Parameters<typeof INGEST_STATE_GET>[0]);
      expect(stateRes.status).toBe(200);
      const stateJson = (await stateRes.json()) as {
        recentPublished: Array<{ title: string; sectorCode: string }>;
        recentArchived: Array<{ title: string; editorNote: string }>;
      };

      expect(
        stateJson.recentPublished.some(
          (p) => p.title === '퇴직금 IRP 21년 나눠 받으면 퇴직소득세 절반으로 줄까',
        ),
      ).toBe(false);
      expect(stateJson.recentPublished.length).toBeGreaterThan(0);
      expect(
        stateJson.recentArchived.some((a) => a.title === '보관된 계산기 FAQ'),
      ).toBe(false);
    } finally {
      db.close();
    }
  });
});
