# Implementation Plan: 1인 투자 관점·밸류체인 리서치 저널 피벗 (애드센스 승인 & 차별화)

- **작성일:** 2026-11-29
- **기반 설계 문서:** [`docs/superpowers/specs/2026-11-29-editorial-adsense-pivot-design.md`](../specs/2026-11-29-editorial-adsense-pivot-design.md)
- **디자인 기준 문서:** [`docs/superpowers/specs/2026-11-29-design-concept-spec.md`](../specs/2026-11-29-design-concept-spec.md) (좌우 4.5:5.5 컬럼 비율 및 Option B 도넛 레전드 확정안 유지)

---

## 핵심 아키텍처 결정 (빌더 위임 사항 확정)

1. **비파괴적 D1 마이그레이션 (`0004_editorial_adsense_pivot.sql`) 및 `GLOBAL` 시장 범위 지원:**
   - 기존 `briefings` 테이블을 파괴/재생성하지 않고 `ALTER TABLE briefings ADD COLUMN ...`으로만 확장해 Cloudflare D1 원격/로컬 마이그레이션과 외래키(`issue_company_edges`) 안정성을 100% 보장한다.
   - `GLOBAL`('거시·글로벌') 시장 범위 지원을 위해 `region_scope TEXT CHECK (region_scope IS NULL OR region_scope IN ('US', 'KR', 'US_KR', 'GLOBAL'))` 컬럼을 추가하고, 조회 시 `COALESCE(region_scope, market_scope)`를 사용한다(`GLOBAL` 저장 시 기존 `market_scope`에는 `'US_KR'`을 저장해 기존 CHECK 제약을 유지).
2. **안전한 인라인 차트(```` ```chart ````) 2단계 렌더링:**
   - 사용자 입력의 원시 `<svg>`·`<script>`·이벤트 핸들러는 기존 `sanitizeHtmlStrict`로 100% 차단 유지.
   - `marked.parse` 이전에 ```` ```chart ```` 블록만 파싱·검증해 호출별 랜덤 토큰으로 치환하고, `sanitizeHtmlStrict` 완료 후 신뢰된 서버 코드가 모든 문자열을 HTML 이스케이프한 반응형 HTML/SVG 막대·선 차트로 복원한다. 잘못된 문법이나 숫자가 없는 블록은 안전한 코드 폴백 박스로 표시한다.
   - GFM 표(`<table>`)는 `sanitizeHtmlStrict` 이후 `.editorial-table-wrap`으로 감싸 모바일 가로 스크롤 및 수치 모노스페이스 정렬을 적용한다.
3. **기존 `columns` 처리 원칙:**
   - `features.enable_columns_tab = 'false'`(기본값)일 때 홈 통합 피드·도넛·상단/하단 메뉴·`/sitemap.xml`·`/rss.xml`에서 별도 칼럼을 제외하고 `/columns` 목록은 `404`를 반환한다. 기존 `/columns/[slug]` 직접 URL은 깨지지 않게 보존하되 `noindex, nofollow`를 부여한다. 토글을 `true`로 켜면 즉시 복원된다.
4. **읽기 시간 & 순수 본문 글자수 공식:**
   - `countReadableChars`: 코드펜스(```` ```chart ```` 포함), 마크다운 기호(`#`, `*`, `_`, `|`, `>`), URL을 제거하고 연속 공백을 정리한 실제 읽는 텍스트(공백 포함) 글자수 계산.
   - `estimateReadingMinutes`: 한국어 분당 ~500자 기준 `Math.max(1, Math.round(chars / 500))`.
5. **사용자 확정 홈 레이아웃 보존:**
   - `HomeDashboard.tsx`의 `xl:grid-cols-[minmax(0,9fr)_minmax(0,11fr)]` (4.5:5.5 비율)과 `SignatureDonut.tsx`의 Option B 레전드(헤더 우측 기간 탭, 활성 1줄 행, 하단 `신호 없음` 인라인 칩)를 그대로 유지한 채 9개 섹터(`macro_shift` 추가)와 기본 기간 `all`(전체)로 확장한다.

---

## 구현 단계 (Phases)

### Phase 1: `packages/shared` 공통 계약 확장
- `sectors.ts`: 9번째 섹터 `macro_shift` (`거시·세상의 흐름`, `#8C5A3C`, `sortOrder: 8`; `other`는 `9`) 추가.
- `site-texts.ts`: 기능 토글(`features.enable_map`, `features.enable_company_pages`, `features.enable_columns_tab`), 사이트 안내·SEO(`about.*`, `seo.*`), 광고(`ads.ads_txt`, `ads.review_script_enabled`) 키 및 헬퍼(`isFeatureEnabled`, `isAdReviewScriptEnabled`) 추가, 기본 문구를 리서치 저널 톤으로 정비.
- `schemas.ts`: `MarketScope`에 `'GLOBAL'` 추가, `ThesisStatus`, `CheckpointItem`, `FollowupLogItem`, `ResearchPack`, `ExtractedNumber`, `ComparisonTableDraft` 스키마 추가, `AdminBriefingMutationSchema`를 필수 3개(`title`, `sectorCode`, `bodyMarkdown`/선택 완화) 중심으로 개편, `countReadableChars`·`estimateReadingMinutes`·`hasMarkdownTableOrChart`·`extractExcerpt` 순수 유틸 추가.

### Phase 2: D1 마이그레이션 & 로컬 시드 정비
- `apps/web/migrations/0004_editorial_adsense_pivot.sql`: `macro_shift` 섹터, `briefings` 확장 컬럼, `briefing_companies` 조인 테이블, 신규 `site_texts` 키 및 기본 문구 업데이트.
- `apps/web/seeds/seed-local.sql`: 1,500자+ 통합 포맷(비교표·```` ```chart ````·편향/체크포인트·사후 복기 로그 포함) 샘플 리포트 6편(거시 `macro_shift` 1편 포함) + `research_pack_json` 격리 AI 초안 1건으로 갱신.

### Phase 3: 마크다운·인라인 차트 엔진 & 쿼리/서비스 계층
- `apps/web/src/lib/markdown.ts`: ```` ```chart ```` 파서 및 반응형 HTML/SVG 막대·추이 선 차트 렌더러, 모바일 테이블 래퍼 구현.
- `apps/web/src/lib/queries/feed.ts` & `details.ts`: 확장 컬럼·`briefing_companies` 합집합 조회, `includeColumns` 옵션, 가설 상태(`thesisStatus`)·`GLOBAL` 필터 지원, `fetchListedCompanyDetail` 합집합 타임라인 연동.
- `apps/web/src/lib/admin-service.ts` & `cache-purge.ts`: 수동 작성(필수 3필드) 및 확장 필드·`briefing_companies` 저장, AI 초안 적재 시 공개 렌더링 컬럼 `''` 격리 강제, 캐시 퍼지 경로에 `/about`, `/sitemap.xml`, `/rss.xml`, `/ads.txt` 추가.

### Phase 4: AI 리서치 조수 파이프라인 전환 (`packages/pipeline` + CI)
- `prompts.ts`: 본문 대필 금지, `factBullets`·`extractedNumbers(verbatimQuote 필수)`·`comparisonTableDraft`·`biasQuestions`·`checkpointCandidates`·`titleSuggestions` 중심 리서치 조수 프롬프트로 전환.
- `gates.ts`: `transientText` 대조 프로그래밍 숫자 할루시네이션 제거 게이트, 비교표 가공 기업 자동 제거, `sourceReadMode` 기록, 공개 필드 `''` 격리 및 `researchPack` 패키징, `macro_shift` 포함 Gate 2 엄격 유지.
- `run-pipeline.ts` & `save-drafts.ts` & `.github/workflows/daily-pipeline.yml`: `maxDrafts` 기본값 `3`, 하루 1회 `07:00 KST`(`0 22 * * *`) 스케줄 조정, `research_pack_json` 로컬 SQLite 저장.

### Phase 5: 공개 화면, 인터랙티브 블록 & 검색/애드센스 인프라
- `BaseLayout.astro`: 기능 토글 기반 조건부 네비게이션, 공개 헤더/푸터 `CMS` 링크 제거, 푸터 `/about`·`/privacy` 배치, 네이버/구글 인증 메타, `google-adsense-account` 메타 상시 출력(`ads.adsense_client` 존재 시), `ads.review_script_enabled` 제어, `noindex` 및 `Article` JSON-LD 지원.
- `AdSlot.astro` & `AdSlotInline.tsx`: `enabled && isValidClient && isPureSlotId`일 때만 렌더링(빈 플레이스홀더 0%).
- 기능 토글 게이트: `/map`, `/companies/[market]/[ticker]`, `/columns` 비활성 시 HTTP 404; `/columns/[slug]` 비활성 시 `noindex`.
- 신규 라우트: `/about`, `/robots.txt`, `/sitemap.xml`, `/rss.xml`, `/ads.txt`.
- 홈 화면(`index.astro`, `HomeDashboard.tsx`, `SignatureDonut.tsx`, `UnifiedFeed.tsx`): 4.5:5.5 & Option B 레전드 유지, 기본 기간 `all` + `30d`/`7d`, 9섹터, 시장(`전체/미국/한국/거시·글로벌`) + 가설 상태 필터, 2~3줄 요약 카드·읽기시간·표/그래프/복기 표시·종목 칩 `/?q=...` 라우팅.
- 통합 글 상세(`/briefings/[slug].astro`, `ScenarioFlipCard.tsx`): 상태 스트립, 선택적 출처·3줄 요약, 시나리오 뒤집기 카드, 내 편향 고백 & 신호등 체크포인트, 본문 + 우측 TOC + 표/차트, 사후 복기 타임라인, 조건부 레거시 미니맵/TradingView 위젯, `Article` JSON-LD.

### Phase 6: 관리자 통합 글쓰기 스튜디오 (`/admin/drafts`) & 설정 CMS (`/admin/texts`)
- `drafts.astro` & `DraftEditor.tsx`: 상단 애드센스 준비도 계기판, 좌측 AI 리서치 조수 패널(`snippet_only` 경고 배지 + 비교표/요약/체크포인트/종목 원클릭 가져오기), 우측 전면수정 캔버스 + 실시간 분할 미리보기 + 툴바(`+ 글 뼈대 채우기`, `+ 표 만들기`, `+ 그래프 만들기`, `이미지 첨부`) + 실시간 순수 글자수 & 1,200자 미만 발행 소프트 경고 모달 + 기본 접힘 선택 입력 아코디언 4종.
- `AdminLayout.astro` & `SiteTextsForm.tsx`: 탭 문구 정비 및 신규 토글/사이트안내/SEO/ads.txt 편집 지원.

### Phase 7: 종합 검증 (단위 테스트, 타입체크, 빌드, 린트, 로컬 D1 마이그레이션/시드, E2E)
- `packages/shared`, `packages/pipeline`, `apps/web` 단위 테스트 갱신 및 신규 피벗 시나리오 테스트 추가.
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm test` 통과 확인.
- 로컬 Wrangler D1 마이그레이션(`db:migrate:local`) 및 시드(`db:seed:local`) 반영.
- Playwright E2E(`apps/web/e2e/*`) 갱신 및 실행으로 공개/관리자/크롤러/차트/시나리오/소프트 경고 전 경로 실검증.
