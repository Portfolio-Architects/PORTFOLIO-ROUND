# 라운드 목적함수 기반 통합 성장 RSI 설계 스펙

- **작성일:** 2026-12-21
- **대상 서비스:** `https://roundfolio.net/`
- **기준 의도서:** [`docs/intent/growth-objective-rsi-cycle.md`](../../intent/growth-objective-rsi-cycle.md)

---

## 1. 아키텍처 개요

기존 품질 RSI 3종(`app-rsi`, `pipeline-rsi`, `investor-life-improve`)은 내부 엔지니어링·파이프라인·시뮬레이션 건강도를 지키는 회귀 가드로 유지하고, 사업 목적함수(오가닉 검색 유입 + 애드센스 1차 심사 통과)를 구동하는 3개 독립 계층을 추가한다.

1. **`web-draft-editor` (D1 `draft` 격리·적재·인라인 발행):**
   - 기존 일일 뉴스 파이프라인(`POST /api/ingest/drafts` + `apps/web/src/lib/ingest-service.ts`)의 산문 격리 불변식은 100% 무변경 보존한다.
   - 에버그린 초안 전용 Bearer 엔드포인트 `POST /api/ingest/editorial-draft`를 신설해 `status='draft'`, `published_at=NULL`로만 적재한다.
   - `/briefings/[slug]`는 에디터 세션 쿠키가 유효할 때만 `draft`를 SSR 미리보기(`noindex, nofollow, noarchive`, `no-store`)로 렌더링하며, 비로그인 요청은 `?edit=1` 포함 여부와 무관하게 무조건 HTTP `404` + `no-store`를 반환한다.
   - `PATCH /api/editor/briefing`에 선택 필드 `targetStatus?: 'draft' | 'published'`를 추가해 에디터가 인라인 수정·원클릭 발행을 수행하고, 모든 텍스트 수정 diff는 `briefing_edit_logs`에 자동 기록한다.
2. **`growth-rsi-cli` (`npm run rsi:growth`):**
   - `scripts/growth-rsi/`에 배치해 클라이언트 JS·Cloudflare Worker 번들에 0바이트 영향만 준다.
   - **Layer 1 선행 준비도(0~100점)**와 **Layer 2 후행 실측 성장(GSC·GA4, 0~100점)**을 분리 채점하고 `P0 → P4` 우선순위로 병목과 다음 실행 명령을 결정한다.
   - 5중 자동 품질 게이트(`draft-validator.ts`) 통과 시에만 로컬 SQLite 또는 원격 프로덕션 D1에 `draft`를 적재한다.
3. **`roadmap-draft-01` (첫 에버그린 초안 적재 및 기준선 리포트):**
   - [`docs/evergreen-seo-roadmap.md`](../../evergreen-seo-roadmap.md) `#1`(`us-stock-dependent-1m-deduction-minor-gift`) 초안을 5중 게이트 통과 상태로 준비하고 `draft` 적재 후 실측 기준선 리포트(`editorial/growth-reports/latest-report.{json,md}`)를 생성한다.

---

## 2. 2층 목적함수 수식 (`scripts/growth-rsi/evaluator.ts`)

### Layer 1: 선행 준비도 목적함수 (`leadingScore`, 0~100점)

| 축 | 배점 | 산출 수식 | Anti-Goodhart 가드 |
|---|---:|---|---|
| **1. 콘텐츠 볼륨 진도** (`contentVolume`) | **40점** | `round2(40 * min(1, publishedCount / 20))` | `status='draft'`는 **0점** 처리(실서버 `/sitemap.xml` 공개 발행 글만 인정). `draftPendingCount`와 Batch별 진도는 별도 표기. |
| **2. 발행 콘텐츠 품질·밀도** (`contentQuality`) | **20점** | ① `1,500자+` 밀도 비율 × 8점<br>② `Article` JSON-LD(`image.url` 포함) + `briefing-contextual-hubs` 보유 비율 × 6점<br>③ 발행 본문 원시 마크다운 누출(`**`/`==`/`~~`) 0건 시 6점(위반 글 1편당 -2점, 하한 0) | 실서버 공개 `/briefings/[slug]`(최대 30편 전수)를 직접 페치·파싱해 측정. 발행 0편이면 0점. |
| **3. 애드센스 준비도 게이트** (`adsenseReadiness`) | **25점** | 5개 실서버 체크포인트 × 각 5점:<br>① 핵심 공개 9경로 SEO·canonical·JSON-LD + `sitemap.xml` `<lastmod>` + `rss.xml` `<lastBuildDate>`<br>② `/about`에 유효한 `mailto:` 운영 문의 이메일<br>③ `/privacy` 200 + `naver-site-verification` 메타<br>④ `google-adsense-account` 메타<br>⑤ `/ads.txt` HTTP 200 | 20편 미만 구간에서도 ④·⑤ 미설정은 그대로 0점 유지(상태 표기만 `pre_20_pending` 구분)해 가짜 100점 차단. |
| **4. 기술·보안 회귀 가드** (`technicalGuard`) | **15점** | ① 핵심 공개 경로 가용률 100% + `/admin` 404 + `/api/ingest/*` 401 (8점)<br>② 최신 `editorial/engineering-reports/latest-report.json` 기준 `score >= 97`, `clientJs <= 420KB`, `worker <= 625KB`, `suppressions === 0`, 경과일 ≤ 14일 (7점) | `app-rsi` 리포트를 읽기 전용 가드로 소비해 실행 시간 ~10초 내외 유지. |

### Layer 2: 후행 실측 성장 목적함수 (`laggingScore`, 0~100점 + 원시 KPI)

(`--offline` 또는 OAuth 자격증명 미설정 시 `status: 'unavailable'`로 기록하며 `leadingScore`와 절대 혼합하지 않음)

| 축 | 배점 | 최근 28일 원시 지표 | 로그 스케일 수식 |
|---|---:|---|---|
| **GSC 노출량** | **25점** | `gsc.totals.impressions` (목표 1,000) | `25 * min(1, log10(1 + impressions) / log10(1001))` |
| **GSC 클릭량** | **20점** | `gsc.totals.clicks` (목표 50) | `20 * min(1, log10(1 + clicks) / log10(51))` |
| **GSC 노출 URL 분산** | **10점** | `gsc.topPages.filter(p => p.impressions > 0).length` (목표 10 URL) | `10 * min(1, activeGscPages / 10)` |
| **GA4 한국 실유저** | **20점** | `ga4.korea.overview.activeUsers` (목표 100명) | `20 * min(1, log10(1 + krUsers) / log10(101))` |
| **GA4 오가닉 참여 세션** | **15점** | `ga4.channels['Organic Search'].engagedSessions` (목표 50세션) | `15 * min(1, log10(1 + organicEngaged) / log10(51))` |
| **GA4 도구·공유·인생 이벤트** | **10점** | `sum(ga4.roundCustomEvents.eventCount)` (목표 100건) | `10 * min(1, log10(1 + customEvents) / log10(101))` |

### 결정적 병목 선정 우선순위 (`selectGrowthBottlenecks`, Top 3 + 1순위 액션)

1. **`P0` 기술·격리·품질 회귀:** 공개 경로 비-200, 발행 글 원시 마크다운 누출·`Article` JSON-LD 누락, `/admin` 404 실패, `/api/ingest/*` 401 실패, `app-rsi` < 97점 또는 번들 예산 초과.
2. **`P1` 검수·발행 대기 초안(`draftPendingCount > 0`):** D1에 이미 적재된 `draft`가 있을 때 검수·발행 링크(`/briefings/<slug>`)와 경과 시간 제시(다음 생성 후보 `nextRoadmapTarget` 병기).
3. **`P2` 20편 발행 마일스톤 미달(`publishedCount < 20`):** 20편 로드맵 카탈로그(`#1~#20`)에서 `published`도 `draft`도 아닌 최우선 1편을 Batch 1 → Batch 2 → Batch 3 순으로 선정. `/about` 문의 이메일 등 20편 전에도 해결 가능한 사전 게이트 누락은 보조 병목으로 표기.
4. **`P3` 애드센스 심사 게이트 미배선(`publishedCount >= 20`):** `about.contact_email`, `ads.adsense_client`, `ads.ads_txt`, `ads.review_script_enabled` 중 미충족 항목 우선 표기.
5. **`P4` 실측 오가닉 CTR·색인·전환 최적화:**
   - 낮은 CTR 개선 후보: `impressions >= 30 && ctr < 0.02 && position <= 20`.
   - 노출 0건 핵심 허브·발행 글: `/tools/us-stock-tax`, `/tools/tax-saving-accounts`, `/investor-life` 또는 발행 14일+ 경과 브리핑 중 GSC 노출 0건 URL.

---

## 3. API 및 격리 계약 (`web-draft-editor`)

### `POST /api/ingest/editorial-draft`
- **인증·보안:** `verifyBearerToken(request, readIngestToken(locals))` 필수(실패 시 `401`), `setNoStoreHeaders`, `readRequestJsonBounded(request, 512 * 1024)`, `IngestEditorialDraftRequestSchema.safeParse`.
- **구조적 격리:** 요청 스키마에 `status` 필드를 아예 받지 않으며 저장 시 항상 `status = 'draft'`, `created_by = 'ai'`, `published_at = NULL`을 강제한다.
- **충돌 규칙:**
  - 기존 행이 `published` 또는 `archived` → 덮어쓰지 않고 HTTP `409 Conflict` (`{ ok: false, action: 'skipped_published', id, slug, status }`).
  - 기존 행이 `draft`이고 `overwriteDraft === false` → HTTP `200` (`{ ok: true, action: 'skipped_existing_draft', id, slug, status: 'draft', previewPath }`).
  - 기존 행이 `draft`이고 `overwriteDraft === true` → 기존 `draft` 행 업데이트 + `briefing_companies` 동기화 (`status='draft'`, `published_at=NULL` 유지).
  - 신규 슬러그 → `briefings` 삽입 + 유효한 `companyTags`가 있으면 `briefing_companies` 삽입(`other` 가이드는 0개 허용).

### `GET /api/ingest/state`
- 기존 Bearer 보호 응답(`urlHashes`, `count`, `recentPublished`, `recentArchived`, `recentEditDiffs`)에 하위 호환 배열 `draftBriefings` 추가:
  - 항목: `{ slug, title, sectorCode, readableCharCount, updatedAt }` (최대 30건, `updated_at DESC, id DESC`).

### `GET /briefings/[slug]`
- `editorAuth` 확인 후 `fetchBriefingBySlug(db, slug, { includeDraft: editorAuth.authenticated })` 호출.
- 비로그인 요청이 `draft` 슬러그에 접근하면 `?edit=1` 유무와 상관없이 `createNotFoundResponse()`(HTTP `404`, `Cache-Control: private, no-store, no-cache, must-revalidate`) 반환.
- 에디터 로그인 상태에서 `draft` 조회 시:
  - `setNoStoreHeaders(Astro.response.headers)` + `X-Robots-Tag: noindex, nofollow, noarchive`.
  - `<BaseLayout noindex={true} robotsContent="noindex, nofollow, noarchive" jsonLd={null} ... />`.
  - `GEMINI.md` 규약에 맞춘 얇은 수평 구분선 1줄 SSR 안내 바만 출력.
  - 관련 글·이전 글·이어지는 글 쿼리는 `status = 'published'` 유지.

### `PATCH /api/editor/briefing`
- 기존 `EditorBriefingPatchSchema`에 선택 필드 `targetStatus: z.enum(['draft', 'published']).optional()` 추가.
- `targetStatus === 'published'` 시 `countReadableChars(data.bodyMarkdown) < 100`이면 HTTP `400` 거부. 통과 시 `status = 'published'`, `published_at = existing.published_at || updatedAt`.
- `targetStatus === 'draft'` 시 `status = 'draft'`.
- `targetStatus` 미전달 시 기존 `status`·`published_at` 유지.
- 응답 JSON에 `status`, `publishedAt` 포함. 모든 텍스트 수정 diff는 기존과 동일하게 `briefing_edit_logs` 기록.

---

## 4. 초안 5중 사전 품질 게이트 (`scripts/growth-rsi/draft-validator.ts`)

1. `IngestEditorialDraftRequestSchema` 스키마 검증.
2. `countReadableChars(bodyMarkdown) >= 1500` 밀도 검증.
3. `packages/pipeline/src/ai/editorial-style.ts`의 `auditEditorialStyle` + 본문 전체 금지어·장식 기호(`##` 소제목)·원시 마크다운·표 헤더 검사(`highSeverityCount === 0`).
4. `apps/web/src/lib/markdown.ts`의 `renderSafeMarkdown` + `parseChartBlock`으로 모든 ```chart 블록 파싱 성공 및 렌더링 HTML 내 원시 `**`/`==`/`~~` 누출 0건 검증.
5. `apps/web/src/lib/seo/internal-links.ts`의 `selectContextualHubsForBriefing`으로 목표 허브 매칭 검증.

---

## 5. 실행 명령 및 검증 기준

```powershell
npm run rsi:growth
npm run rsi:growth -- --days 28 --prod-url https://roundfolio.net
npm run rsi:growth -- --offline
npm run rsi:growth -- --validate-draft editorial/growth-reports/drafts/us-stock-dependent-1m-deduction-minor-gift.json
npm run rsi:growth -- --push-draft editorial/growth-reports/drafts/us-stock-dependent-1m-deduction-minor-gift.json --target=local
npm run rsi:growth -- --push-draft editorial/growth-reports/drafts/us-stock-dependent-1m-deduction-minor-gift.json --target=remote
```

- 전체 회귀 기준: `npm run lint`, `npm run typecheck`, `npm run build`, `npm test`, `npm run rsi:pipeline -- --in-process`, `npm run report:engineering -- --prod-url https://roundfolio.net` 통과, `app-rsi` `100/100`, `pipeline-rsi` `100/100`, 번들·파일 크기 예산 준수.
