# Task List: 2차 연쇄 효과 주식 브리핑 & 연결 지도 서비스

> 기반 문서: `docs/superpowers/specs/2026-11-28-second-order-stock-radar-design.md` | 전체 계획: `tasks/plan.md`

---

## Phase 1: 기반 구축 & 4단계 수집·AI 알고리즘 실데이터 검증

### Task 1: Git 저장소 및 npm workspaces 모노레포 초기화

**Description:** 현재 작업 폴더에 Git 저장소와 `packages/shared`, `packages/pipeline`, `apps/web`로 구성된 npm workspaces 모노레포를 초기화하고, 공통 TypeScript·Vitest 설정과 `.gitignore`, `.env.example`을 마련한다.

**Acceptance criteria:**
- [x] `git status`가 정상 동작하며 `.superpowers/`, `.env*`, `node_modules/`, `.wrangler/`, `dist/`가 `.gitignore`에 포함된다.
- [x] 루트 `package.json`의 npm workspaces(`packages/*`, `apps/*`)에서 `npm test`와 `npm run typecheck`가 오류 없이 실행된다.
- [x] `.env.example`에 1~3단계에 필요한 환경변수 목록(`GEMINI_API_KEY`, `OPENDART_API_KEY`, `FINNHUB_API_KEY`, `SEC_USER_AGENT`, `ADMIN_DEV_BYPASS` 등)과 설명이 문서화되어 있다.

**Verification:**
- [x] Tests pass: `npm test`
- [x] Build succeeds: `npm run typecheck`
- [x] Manual check: `git status --ignored`로 `.superpowers/`가 추적 제외되는지 확인

**Dependencies:** None

**Files likely touched:**
- `package.json`
- `tsconfig.base.json`
- `.gitignore`
- `.env.example`

**Estimated scope:** Small (4 files)

---

### Task 2: `packages/shared` 공통 계약 구현

**Description:** 파이프라인과 웹 앱이 공유하는 8개 고정 섹터 정의(코드·기본 한국어명·시그니처 컬러), 전체 탭 문구(`site_texts`) 기본 키 레지스트리, 그리고 브리핑·칼럼·이중 엔티티(`listed_stock` / `contextual_entity`)·이분 그래프 엣지용 Zod 스키마와 타입을 구현한다.

**Acceptance criteria:**
- [x] 8개 고정 섹터 코드와 색상이 단일 상수로 정의되고 유효성 검증 헬퍼가 동작한다.
- [x] `site_texts` 레지스트리가 3개 탭 이름, 브랜드/도넛 문구, 면책 조항, 광고 슬롯 설정 등 모든 편집 대상 키와 안전한 기본값을 제공한다.
- [x] 브리핑·이슈 노드·이중 엔티티 Zod 스키마가 필수 출처 URL, 반대 시나리오, 비자명성 점수(1~5) 제약을 검증한다.

**Verification:**
- [x] Tests pass: `npm test --workspace=packages/shared`
- [x] Build succeeds: `npm run typecheck --workspace=packages/shared`
- [x] Manual check: 단위 테스트에서 누락된 출처 URL·잘못된 섹터 코드가 Zod 검증에서 거부되는지 확인

**Dependencies:** Task 1

**Files likely touched:**
- `packages/shared/package.json`
- `packages/shared/src/sectors.ts`
- `packages/shared/src/site-texts.ts`
- `packages/shared/src/schemas.ts`
- `packages/shared/tests/schemas.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 3: Cloudflare D1 초기 SQL 마이그레이션 및 로컬 시드 구축

**Description:** 설계 문서의 모든 테이블(`sectors`, `companies`, `raw_items`, `briefings`, `issue_nodes`, `issue_company_edges`, `columns`, `column_companies`, `site_texts`)과 인덱스를 정의하는 D1 마이그레이션 SQL을 작성하고, 로컬 Wrangler D1에서 마이그레이션 및 샘플 시드(델→메모리3사 포함)를 실행·검증한다.

**Acceptance criteria:**
- [x] `raw_items` 테이블에 기사 원문 본문 컬럼이 존재하지 않아 스키마 수준에서 원문 저장 금지가 보장된다.
- [x] 로컬 Wrangler D1(`--local`)에 `0001_initial.sql`이 오류 없이 적용되고 8개 섹터·기본 `site_texts`·샘플 브리핑/칼럼/연결 엣지가 정상 시드된다.
- [x] 통합 피드 조회 SQL과 도넛 섹터 집계 SQL이 동일한 발행 브리핑+칼럼 집합에 대해 정확히 일치하는 건수를 반환한다.

**Verification:**
- [x] Tests pass: `npm test --workspace=apps/web -- db-schema`
- [x] Build succeeds: `npx wrangler d1 migrations apply second-order-db --local`
- [x] Manual check: 로컬 D1 쿼리로 `sectors`(8행), `site_texts`, 샘플 브리핑 및 엣지 조회 확인

**Dependencies:** Task 2

**Files likely touched:**
- `apps/web/wrangler.toml`
- `apps/web/migrations/0001_initial.sql`
- `apps/web/migrations/seed-local.sql`
- `apps/web/tests/db-schema.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 4: 미국(SEC)·한국(OpenDART) 상장사 마스터 & 참고 엔티티 시더 구현

**Description:** 미국 SEC `company_tickers_exchange.json`(거래소 프리픽스 `NYSE:`/`NASDAQ:` 매핑)과 한국 OpenDART `corpCode.xml`(`KRX:` 프리픽스 매핑)을 가져와 `companies` 테이블에 상장사 마스터를 동기화하고, OpenAI·SpaceX·CATL 등 핵심 비상장/해외참고 `contextual_entity` 기본 목록과 주요 별칭 매칭 유틸을 구현한다.

**Acceptance criteria:**
- [x] 미국 주요 종목(`DELL`, `MU`, `NVDA` 등)과 한국 주요 종목(`005930`, `000660` 등)이 올바른 `tv_symbol`(`NYSE:DELL`, `KRX:005930`)과 함께 로컬 D1 `companies`에 적재된다.
- [x] 종목 조회 헬퍼가 티커·한국어명·영문명·흔한 약칭(예: 하이닉스, 삼전)을 정규화해 정확한 `companies` 레코드를 찾는다.
- [x] OpenAI·SpaceX·CATL 같은 비상장/해외참고 엔티티는 `entity_type = 'contextual_entity'`, `ticker = NULL`, `tv_symbol = NULL`로 구분 저장된다.

**Verification:**
- [x] Tests pass: `npm test --workspace=packages/pipeline -- company-master`
- [x] Build succeeds: `npm run typecheck --workspace=packages/pipeline`
- [x] Manual check: `npm run pipeline:sync-companies -- --local` 실행으로 SEC 7,655건 + curated KR/US/contextual 총 7,688건 로컬 D1 적재 확인 *(OpenDART 전체 KR 상장사 동기화는 사용자 `.env`에 `OPENDART_API_KEY` 입력 후 재실행)*

**Dependencies:** Task 3

**Files likely touched:**
- `packages/pipeline/package.json`
- `packages/pipeline/src/master/sync-companies.ts`
- `packages/pipeline/src/master/resolver.ts`
- `packages/pipeline/src/master/contextual-seeds.ts`
- `packages/pipeline/tests/company-master.test.ts`

**Estimated scope:** Medium (5 files)

---

## Checkpoint 1A: 기반 및 상장사 마스터 검증
- [x] `npm run typecheck` 및 모든 단위 테스트 통과
- [x] 로컬 D1 마이그레이션과 미국·한국 상장사 마스터 시딩 완료 *(SEC 7,655건 + curated KR/US/contextual 로컬 D1 적재 완료; OpenDART 전체 KR 시딩은 `OPENDART_API_KEY` 설정 후 재실행)*
- [ ] `.env`에 Gemini·OpenDART·Finnhub 무료 API 키 연결 준비 완료 *(사용자 무료 API 키 발급·입력 대기)*

---

### Task 5: 1단계 무료 소스 수집기 및 중복 제거 구현

**Description:** 미국 공개 경제지 RSS·Finnhub 무료 뉴스 API·SEC EDGAR 8-K/10-Q 피드와 한국 주요 경제지 RSS·OpenDART 주요 공시(공급계약·설비투자·주요사항)를 병렬 수집하고, URL 정규화 및 제목 유사도로 중복을 제거해 `raw_items`에 기록하는 1단계 수집기를 구현한다.

**Acceptance criteria:**
- [x] 각 소스 수집기가 개별 장애·타임아웃 시 전체 배치를 중단시키지 않고 실패 로그만 남긴 채 나머지 소스를 계속 수집한다.
- [x] 동일 URL(트래킹 파라미터 제거 후 해시)이나 중복 제목 기사가 2회 실행 시 재수집되지 않는다.
- [x] 모든 수집 항목이 `source_type`, `source_name`, `url`, `title`, `snippet`, `published_at`의 표준 포맷으로 정규화된다.

**Verification:**
- [x] Tests pass: `npm test --workspace=packages/pipeline -- collectors`
- [x] Build succeeds: `npm run typecheck --workspace=packages/pipeline`
- [ ] Manual check: 드라이런 모드로 실제 RSS·SEC·OpenDART·Finnhub에서 수집된 건수와 중복 제거 결과 출력 확인 *(사용자 `.env`에 OpenDART/Finnhub API 키 연결 후 `npm run pipeline:run -- --dry-run` 확인 대기)*

**Dependencies:** Task 4

**Files likely touched:**
- `packages/pipeline/src/collectors/rss.ts`
- `packages/pipeline/src/collectors/finnhub.ts`
- `packages/pipeline/src/collectors/sec-edgar.ts`
- `packages/pipeline/src/collectors/opendart.ts`
- `packages/pipeline/src/collectors/dedupe.ts`
- `packages/pipeline/tests/collectors.test.ts`

**Estimated scope:** Large (6 files — 각 수집기는 60~100줄 소형 모듈)

---

### Task 6: 2단계 비대칭 압력 1차 거름망 & `robots.txt` 준수 메모리 일시 본문 추출기 구현

**Description:** 수집된 기사 중 단순 시황·급등주 노이즈 약 90%를 규칙 + 경량 AI(Gemini Flash-Lite)로 걸러 4대 비대칭 압력 패턴(원가 압박·공급 병목·설비/수주·규제 반사이익) 상위 15~25건만 통과시키고, 통과한 URL에 한해 `robots.txt` 확인 후 비유료 공개 기사 본문을 메모리에서만 일시 추출해 반환(페이월·차단 시 RSS/공시 요약 폴백)하는 모듈을 구현한다.

**Acceptance criteria:**
- [x] `robots.txt`에서 Disallow된 경로, 로그인/페이월 감지 페이지, 403/429 응답은 크롤링을 건너뛰고 기존 `snippet`/공시 원문으로 안전 폴백한다.
- [x] 추출된 기사 본문은 함수 반환 메모리 객체에만 존재하며 DB나 디스크 파일에 기록되지 않는다.
- [x] 1차 거름망 테스트에서 시황 마감·단순 등락 기사가 탈락하고 원가 압박·병목·대규모 수주 기사가 통과한다.

**Verification:**
- [x] Tests pass: `npm test --workspace=packages/pipeline -- prefilter`
- [x] Build succeeds: `npm run typecheck --workspace=packages/pipeline`
- [x] Manual check: 샘플 URL 3건(허용 공개 기사, Disallow 모의, 페이월 모의)에 대한 `robots.txt` 및 폴백 동작 단위 테스트·로그 확인

**Dependencies:** Task 5

**Files likely touched:**
- `packages/pipeline/src/filter/prefilter.ts`
- `packages/pipeline/src/filter/robots.ts`
- `packages/pipeline/src/filter/transient-reader.ts`
- `packages/pipeline/tests/prefilter.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 7: 3단계 2차 연쇄 AI 추론 엔진 & 3중 하드 검증 게이트 구현

**Description:** 2단계를 통과한 기사·공시를 입력받아 Gemini API 무료 티어(429/할당량 소진 시 Cloudflare Workers AI 폴백)로 구조화된 2차 연쇄 JSON(제목, 3단계 인과 흐름, 고정 8섹터, 중심 이슈, 연결 기업·역할, 반대 시나리오, 비자명성 자체 채점)을 생성하고, 3중 하드 검증 게이트(① 비자명성 ≥4/5, ② 상장사 마스터 대조 + 비상장/해외참고 분리, ③ 원문 URL·근거 사실 필수)를 강제하는 엔진을 구현한다.

**Acceptance criteria:**
- [x] 비자명성 점수 4점 미만 후보와 유효한 미국·한국 상장사(`listed_stock`)가 1개도 남지 않은 후보는 자동 탈락한다.
- [x] AI가 존재하지 않는 티커를 출력하면 마스터 검증 게이트가 즉시 차단·제거하며, OpenAI·CATL 등 비미국/비한국 주체는 `contextual_entity`로만 허용한다.
- [x] Gemini 호출이 할당량 오류(429)를 반환할 때 Workers AI 폴백 경로가 호출되고 구조화 스키마 검증을 동일하게 통과한다.

**Verification:**
- [x] Tests pass: `npm test --workspace=packages/pipeline -- reasoning-gates`
- [x] Build succeeds: `npm run typecheck --workspace=packages/pipeline`
- [x] Manual check: 모의 응답 기반 3중 게이트 경계 조건(3점 탈락, 가짜 티커 차단, 출처 누락 차단) 테스트 결과 확인

**Dependencies:** Task 4, Task 6

**Files likely touched:**
- `packages/pipeline/src/ai/llm-client.ts`
- `packages/pipeline/src/ai/prompts.ts`
- `packages/pipeline/src/ai/gates.ts`
- `packages/pipeline/tests/reasoning-gates.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 8: 4단계 D1 초안 저장기, 골든 벤치마크 & 1단계 실데이터 스모크 검증

**Description:** 3중 게이트를 통과한 상위 5~10건의 브리핑과 `issue_nodes`·`issue_company_edges`를 `status = 'draft'`로 저장하는 4단계 러너를 완성하고, 골든 벤치마크 테스트(2025 델 리포트→메모리 3사 통과, 뻔한 엔비디아→하이닉스 탈락, 가짜 티커 탈락)와 실제 오늘자 한·미 뉴스·공시 대상 라이브 실행 리포트를 출력한다.

**Acceptance criteria:**
- [x] 파이프라인이 생성하는 모든 브리핑은 `status = 'draft'`로 저장되어 관리자 승인 전 공개 조회에 절대 노출되지 않는다.
- [x] 골든 테스트 스위트(델→메모리 3사 PASS, 1차 뻔한 테마 REJECT, 할루시네이션 티커 REJECT)가 전부 통과한다.
- [ ] 실제 무료 API 키로 1회 라이브 실행 시 오늘자 한·미 뉴스·공시에서 검증된 초안 리포트(원문 링크·3단계 흐름·반대 시나리오·점수 포함)가 출력된다. *(사용자 `.env`에 `GEMINI_API_KEY`·`OPENDART_API_KEY`·`FINNHUB_API_KEY` 설정 후 `npm run pipeline:run -- --local` 실행 대기)*

**Verification:**
- [x] Tests pass: `npm test --workspace=packages/pipeline`
- [x] Build succeeds: `npm run typecheck --workspace=packages/pipeline`
- [ ] Manual check: 라이브 실행으로 생성된 실제 초안 리포트를 사용자와 함께 검토해 AI 슬롭 여부 및 2차 추론 품질 확인 *(Checkpoint 1B 사용자 API 키 실행 대기)*

**Dependencies:** Task 7

**Files likely touched:**
- `packages/pipeline/src/storage/save-drafts.ts`
- `packages/pipeline/src/run-pipeline.ts`
- `packages/pipeline/tests/golden-benchmark.test.ts`
- `packages/pipeline/tests/fixtures/golden-articles.json`

**Estimated scope:** Medium (4 files)

---

## Checkpoint 1B (Phase 1 게이트): 핵심 알고리즘 실데이터 품질 승인
- [x] `packages/shared` 및 `packages/pipeline` 전체 테스트 통과
- [x] 골든 벤치마크(델→메모리3사 등) 통과
- [ ] 실제 오늘자 뉴스·공시로 생성된 초안 품질을 사용자가 직접 확인하고 승인 *(사용자 `.env` 무료 API 키 입력 후 `npm run pipeline:run -- --local` 및 `/admin/drafts` 검토 대기)*

---

## Phase 2: 웹 대시보드, 구조화 연결 지도, 칼럼 & 관리자 CMS

### Task 9: Astro + React + Tailwind 웹 셸, 라이트/다크 테마 & 공통 텍스트 로더 구축

**Description:** `apps/web`에 Astro(Cloudflare Pages 어댑터) + React + Tailwind CSS를 세팅하고, D1에서 `site_texts`와 `sectors`를 불러오는 공통 레이아웃, 라이트 기반 에디토리얼 핀테크 테마 + 다크모드 토글, 도넛 모티프 브랜드 헤더(편집 가능한 3개 탭 이름·시장 필터·검색창), 편집 가능한 면책 푸터, 비침해 광고 슬롯 컴포넌트를 구현한다.

**Acceptance criteria:**
- [x] 모든 탭 이름·사이트명·부제·면책 문구가 D1 `site_texts` 값을 우선 렌더링하고, 비어 있을 때 `packages/shared` 기본값으로 폴백한다.
- [x] 라이트/다크 모드 토글이 정상 동작하며 선택 상태가 유지되고 커스텀 이벤트로 하위 위젯(TradingView 등)에 테마 변경을 알린다.
- [x] 광고 슬롯이 관리자 설정에서 비활성 상태면 빈 박스나 레이아웃 밀림 없이 완전히 숨겨진다.

**Verification:**
- [x] Tests pass: `npm test --workspace=apps/web -- layout-texts`
- [x] Build succeeds: `npm run build --workspace=apps/web`
- [x] Manual check: 로컬 프리뷰 서버 및 Playwright E2E에서 헤더 3개 탭, 다크모드 전환, 모바일 반응형 레이아웃 확인

**Dependencies:** Task 3

**Files likely touched:**
- `apps/web/package.json`
- `apps/web/astro.config.mjs`
- `apps/web/src/lib/db.ts`
- `apps/web/src/layouts/BaseLayout.astro`
- `apps/web/src/components/AdSlot.astro`

**Estimated scope:** Medium (5 files)

---

### Task 10: 홈 대시보드 — 좌측 시그니처 섹터 도넛 & 우측 통합 피드(`/`) 구현

**Description:** 홈 화면 좌측에 8개 섹터 시그니처 도넛 차트(기간 토글: `최근 7일`/`최근 30일`/`전체`, 클릭 필터링, 브랜드 워터마크 포함)를, 우측에 발행된 **2차 브리핑 + 에디터 칼럼 통합 피드**(유형 배지 구분, 시장·유형·검색 필터, 핀 고정 1건, 3단계 연쇄 카드, 카드 사이 비침해 광고 슬롯)를 구현한다.

**Acceptance criteria:**
- [x] 도넛 차트 중앙 총 건수 및 각 섹터 조각 건수가 우측 통합 피드(브리핑+칼럼)의 필터링 결과 수와 100% 일치한다.
- [x] 도넛 조각·범례 클릭 시 페이지 새로고침 없이 우측 통합 피드가 해당 섹터로 즉시 필터링되며 URL 쿼리에도 반영된다.
- [x] 브리핑 카드에 원문 링크·3단계 연쇄 흐름·상장사/참고 배지·반대 시나리오가, 칼럼 카드에 `에디터 칼럼` 배지와 요약이 명확히 구분 렌더링된다.

**Verification:**
- [x] Tests pass: `npm test --workspace=apps/web -- home-feed`
- [x] Build succeeds: `npm run build --workspace=apps/web`
- [x] Manual check: 데스크톱(좌측 고정 도넛) 및 모바일(상단 컴팩트 도넛) Playwright E2E에서 섹터 클릭·시장 필터·검색 동작 확인

**Dependencies:** Task 9

**Files likely touched:**
- `apps/web/src/pages/index.astro`
- `apps/web/src/lib/queries/feed.ts`
- `apps/web/src/components/SignatureDonut.tsx`
- `apps/web/src/components/UnifiedFeed.tsx`
- `apps/web/tests/home-feed.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 11: 브리핑·기업 상세 페이지 & TradingView 무료 RSI 위젯 연동

**Description:** `/briefings/[slug]`(3단계 상세, 미니 방향 흐름도, 원문 링크, 종목별 접이식 TradingView RSI 차트)와 `/companies/[market]/[ticker]`(테마 동기화 TradingView RSI(14) 차트 + '외부 지표 참고용' 표기 접이식 기술적 분석 요약 위젯, 누적 브리핑 타임라인, 관련 칼럼)를 구현하고 SEO/OG 메타 태그를 생성한다.

**Acceptance criteria:**
- [x] 미국 종목(`NYSE:DELL`, `NASDAQ:MU`)과 한국 종목(`KRX:005930`, `KRX:000660`) 모두 올바른 TradingView 심볼과 현재 라이트/다크 테마로 RSI 차트 위젯이 렌더링된다.
- [x] `contextual_entity`(비상장/해외참고)에는 클릭 가능한 기업 상세 링크와 TradingView 위젯이 노출되지 않는다.
- [x] `/briefings/[slug]` 및 `/companies/[market]/[ticker]`가 유효한 `<title>`, `meta description`, OpenGraph 태그를 출력하고 존재하지 않는 슬러그/티커는 404를 반환한다.

**Verification:**
- [x] Tests pass: `npm test --workspace=apps/web -- detail-pages`
- [x] Build succeeds: `npm run build --workspace=apps/web`
- [x] Manual check: Playwright 브라우저에서 삼성전자(`KRX:005930`)와 Micron(`NASDAQ:MU`) 상세 페이지의 TradingView RSI 차트 로딩 및 다크모드 전환 확인

**Dependencies:** Task 10

**Files likely touched:**
- `apps/web/src/pages/briefings/[slug].astro`
- `apps/web/src/pages/companies/[market]/[ticker].astro`
- `apps/web/src/components/TradingViewWidget.tsx`
- `apps/web/src/lib/queries/details.ts`
- `apps/web/tests/detail-pages.test.ts`

**Estimated scope:** Medium (5 files)

---

## Checkpoint 2A: 핵심 대시보드 & 상세 페이지 검증
- [x] 홈 좌측 도넛 차트와 우측 통합 피드 건수·필터 일치 확인
- [x] 미국·한국 상장사 상세 페이지 TradingView RSI 위젯 정상 로딩 확인
- [x] `npm run build --workspace=apps/web` 및 단위 테스트 통과

---

### Task 12: 구조화 방향 흐름도 기반 '기업 연결 지도' 탭(`/map`) 구현

**Description:** 발행된 브리핑과 칼럼에서 축적된 `issue_nodes ↔ companies` 데이터를 기반으로, 중심 이슈 카드 좌우에 원가부담/피해·2차 수혜·관찰 기업 카드가 깔끔한 연결선으로 펼쳐지는 구조화 방향 흐름도 UI를 구현한다. 기업이나 이슈 노드를 누르면 관련 이슈로 계속 점프 탐색하고 근거 브리핑·관련 칼럼 드로어를 확인할 수 있다.

**Acceptance criteria:**
- [x] 미국 단독, 한국 단독, 한·미 교차, `contextual_entity` 포함 이슈가 모두 깨짐 없이 PC·모바일에서 구조화 흐름도로 렌더링된다.
- [x] 특정 기업(예: SK하이닉스)을 클릭하면 해당 기업이 연결된 다른 이슈 흐름으로 즉시 점프 탐색하고 근거 브리핑 및 관련 칼럼 목록을 표시한다.
- [x] `hidden_by_admin = 1`이거나 미발행(`draft`/`archived`) 브리핑에만 묶인 엣지는 공개 연결 지도에 노출되지 않는다.

**Verification:**
- [x] Tests pass: `npm test --workspace=apps/web -- connection-map`
- [x] Build succeeds: `npm run build --workspace=apps/web`
- [x] Manual check: 데스크톱과 모바일 뷰포트 Playwright E2E에서 델→메모리3사 흐름 및 기업 클릭 점프 탐색 확인

**Dependencies:** Task 9, Task 11

**Files likely touched:**
- `apps/web/src/pages/map.astro`
- `apps/web/src/lib/queries/graph.ts`
- `apps/web/src/components/ConnectionFlowMap.tsx`
- `apps/web/src/components/EvidenceDrawer.tsx`
- `apps/web/tests/connection-map.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 13: '칼럼(블로그)' 아카이브(`/columns`) 및 마크다운 상세(`/columns/[slug]`) 구현

**Description:** 운영자가 직접 작성한 칼럼만 모아보는 `/columns` 탭(섹터 필터·검색 지원)과 XSS 안전 마크다운 렌더링·목차·대표 이미지·연관 상장사 칩이 포함된 `/columns/[slug]` 상세 페이지를 구현한다.

**Acceptance criteria:**
- [x] `/columns`에는 `status = 'published'`인 칼럼만 표시되며 섹터 필터와 검색이 정상 동작한다.
- [x] 마크다운 내 악성 `<script>`/이벤트 핸들러 HTML이 정제(sanitize)되어 안전하게 렌더링된다.
- [x] 칼럼에 태그된 상장사 칩을 누르면 해당 기업 상세 페이지로 이동하며, 기업 상세 페이지에서도 이 칼럼이 역방향 노출된다.

**Verification:**
- [x] Tests pass: `npm test --workspace=apps/web -- columns`
- [x] Build succeeds: `npm run build --workspace=apps/web`
- [x] Manual check: 샘플 마크다운 칼럼(제목, 소제목, 인용문, 이미지, XSS 테스트 문자열 포함) 렌더링 확인

**Dependencies:** Task 9, Task 11

**Files likely touched:**
- `apps/web/src/pages/columns/index.astro`
- `apps/web/src/pages/columns/[slug].astro`
- `apps/web/src/lib/markdown.ts`
- `apps/web/src/lib/queries/columns.ts`
- `apps/web/tests/columns.test.ts`

**Estimated scope:** Medium (5 files)

---

## Checkpoint 2B: 전체 공개 사용자 화면 검증
- [x] 3개 공개 탭(홈 대시보드·기업 연결 지도·칼럼)과 모든 상세 페이지 동작 확인
- [x] 라이트/다크 모드 및 모바일 레이아웃 깨짐 없음 확인
- [x] `npm run build --workspace=apps/web` 통과

---

### Task 14: 관리자 인증 미들웨어 & 초안 검토함(`/admin/drafts`) 구현

**Description:** `/admin/*` 및 `/api/admin/*` 요청에 대해 프로덕션에서는 Cloudflare Access JWT를 검증하고 로컬 개발 환경에서는 명시적 환경변수(`ADMIN_DEV_BYPASS=true`)로 동작하는 인증 미들웨어를 구현한다. 이어서 AI 초안 검토함(비자명성 점수·원문 링크 확인, 모든 필드 인라인 수정, 원클릭 발행/보관, 운영자 직접 새 브리핑 작성)을 구현한다.

**Acceptance criteria:**
- [x] 인증 헤더 없는 프로덕션 모드 `/admin` 및 `/api/admin/*` 요청이 401/403으로 차단된다.
- [x] 초안의 제목·3단계 흐름·섹터·연결 기업·반대 시나리오를 수정하고 `발행`을 누르면 즉시 홈 도넛·통합 피드·연결 지도에 반영된다.
- [x] AI 초안 없이 운영자가 직접 새 2차 브리핑 카드를 작성해 저장·발행할 수 있다.

**Verification:**
- [x] Tests pass: `npm test --workspace=apps/web -- admin-cms`
- [x] Build succeeds: `npm run build --workspace=apps/web`
- [x] Manual check: 로컬 `/admin/drafts` Playwright E2E에서 초안 1건 발행 후 홈 도넛 숫자와 연결 지도 변화 확인

**Dependencies:** Task 10, Task 12

**Files likely touched:**
- `apps/web/src/middleware.ts`
- `apps/web/src/lib/auth.ts`
- `apps/web/src/pages/admin/drafts.astro`
- `apps/web/src/components/admin/DraftEditor.tsx`
- `apps/web/src/pages/api/admin/briefings/[id].ts`

**Estimated scope:** Medium (5 files)

---

### Task 15: 관리자 칼럼 마크다운 에디터(`/admin/columns`) & R2 이미지 업로드 구현

**Description:** 운영자가 블로그처럼 직접 칼럼을 작성·수정·임시저장·발행·홈 핀 고정할 수 있는 마크다운 에디터(실시간 미리보기 + 섹터·상장사 태그 피커)와 Cloudflare R2 이미지 업로드 API(PNG/JPG/WebP 허용, 2MB 용량 제한 가드, 로컬 R2 시뮬레이션 포함)를 구현한다.

**Acceptance criteria:**
- [x] 칼럼 작성·발행 즉시 홈 통합 피드(`에디터 칼럼` 배지), 좌측 도넛 집계, `/columns` 탭, 태그된 기업 상세 페이지에 동시 반영된다.
- [x] 이미지 업로드 API가 2MB 초과 파일이나 비이미지 파일을 400 오류로 거부하고, 정상 이미지는 R2에 저장 후 삽입 가능한 URL을 반환한다.
- [x] 홈 핀 고정 토글 시 대표 칼럼 1건이 홈 통합 피드 최상단에 안정적으로 노출된다.

**Verification:**
- [x] Tests pass: `npm test --workspace=apps/web -- admin-cms`
- [x] Build succeeds: `npm run build --workspace=apps/web`
- [x] Manual check: 로컬 관리자 화면 Playwright E2E에서 마크다운 칼럼 작성·이미지 업로드·발행 후 공개 화면 확인

**Dependencies:** Task 13, Task 14

**Files likely touched:**
- `apps/web/src/pages/admin/columns.astro`
- `apps/web/src/components/admin/ColumnEditor.tsx`
- `apps/web/src/pages/api/admin/columns/index.ts`
- `apps/web/src/pages/api/admin/upload.ts`
- `apps/web/tests/admin-columns.test.ts`

**Estimated scope:** Medium (5 files)

---

### Task 16: 관리자 연결 지도 편집기(`/admin/map`) & 전체 탭 문구·광고 CMS(`/admin/texts`) 구현

**Description:** 이슈 노드와 연결선(엣지)의 문구를 수정·숨김하거나 새 수동 연결을 추가할 수 있는 지도 편집기(`manual_override` 보호 적용)와, 모든 탭의 텍스트·8개 섹터 표시 이름·투자 면책 문구·애드센스 슬롯 활성/코드를 탭별 폼으로 수정하고 기본값으로 복원할 수 있는 CMS 화면을 구현한다.

**Acceptance criteria:**
- [x] `/admin/texts`에서 탭 이름·도넛 제목·안내 문구·섹터 표시명을 수정 저장하면 공개 화면의 모든 탭에 즉시 반영되고, `기본값 복원` 버튼이 정상 동작한다.
- [x] `/admin/map`에서 수동 수정·숨김한 엣지에 `manual_override = 1`이 기록되어 원본 브리핑을 재편집해도 운영자의 수정이 덮어쓰이지 않는다.
- [x] 애드센스 슬롯 토글을 끄면 공개 페이지에서 광고 영역이 사라지고, 켜면 지정된 슬롯 코드가 비침해 위치에만 렌더링된다.

**Verification:**
- [x] Tests pass: `npm test --workspace=apps/web -- admin-cms`
- [x] Build succeeds: `npm run build --workspace=apps/web`
- [x] Manual check: 탭 이름과 도넛 제목을 관리자에서 변경한 뒤 홈·지도·칼럼 탭에서 실시간 반영 확인 (Playwright E2E 검증)

**Dependencies:** Task 12, Task 14

**Files likely touched:**
- `apps/web/src/pages/admin/map.astro`
- `apps/web/src/pages/admin/texts.astro`
- `apps/web/src/components/admin/SiteTextsForm.tsx`
- `apps/web/src/pages/api/admin/graph/edges.ts`
- `apps/web/src/pages/api/admin/texts.ts`

**Estimated scope:** Medium (5 files)

---

### Task 17: 통합 테스트 및 Playwright E2E 스모크 검증

**Description:** 핵심 백엔드 API·인증·데이터 정합성 테스트와 함께, 실제 브라우저에서 주요 사용자·운영자 시나리오(도넛 클릭→피드 건수 일치, 연결 지도 점프 탐색, TradingView RSI 위젯 렌더링, 다크모드 전환, 관리자 초안 발행·칼럼 작성·전체 탭 문구 수정)를 검증하는 Playwright E2E 스모크 테스트를 작성·실행한다.

**Acceptance criteria:**
- [x] Playwright E2E 시나리오가 데스크톱과 모바일 뷰포트에서 모두 콘솔 에러 없이 통과한다.
- [x] 전체 모노레포 `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`가 0 에러로 통과한다.
- [x] 비인증 관리자 요청 차단 및 XSS 방어 회귀 테스트가 통과한다.

**Verification:**
- [x] Tests pass: `npm test` & `npm run test:e2e`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Playwright 데스크톱·모바일 리포트 및 핵심 화면 검증

**Dependencies:** Task 15, Task 16

**Files likely touched:**
- `apps/web/playwright.config.ts`
- `apps/web/e2e/public-flow.spec.ts`
- `apps/web/e2e/admin-flow.spec.ts`

**Estimated scope:** Medium (3 files)

---

## Checkpoint 2C (Phase 2 게이트): 전체 로컬 완성 및 사용자 시연 확인
- [x] 전체 단위 테스트·린트·빌드·Playwright E2E 통과
- [x] 로컬 파이프라인(`--local`)·초안 발행·도넛·통합 피드·연결 지도·칼럼·문구 편집까지 전 흐름 검증 완료
- [ ] 사용자 확인 후 Phase 3 실배포 진입 *(사용자 로컬 시연 및 Cloudflare·도메인 연동 대기)*

---

## Phase 3: Cloudflare 0원 실배포 & GitHub Actions 자동화

### Task 18: 배치 수집 인증 API(`/api/ingest/drafts`) & Cloudflare Cache Purge 자동화 구현

**Description:** GitHub Actions가 수집·검증한 초안과 상장사 마스터를 프로덕션 D1에 안전하게 적재할 수 있는 Bearer 토큰 보호 수집 API를 구현하고, 관리자 발행·수정·문구 변경 시 Cloudflare Zone Cache Purge API를 호출해 공개 페이지 캐시를 즉시 무효화하는 유틸리티를 연동한다.

**Acceptance criteria:**
- [x] `/api/ingest/drafts`가 유효한 `INGEST_API_TOKEN` 없이는 401을 반환하고, 정상 요청 시 멱등적으로 초안·이슈·엣지를 저장한다.
- [x] 관리자 발행·수정·문구 저장 시 관련 공개 URL(`/`, `/map`, `/columns`, 해당 상세 경로)에 대해 Cloudflare Cache Purge가 호출되며, 로컬 환경에서는 안전하게 no-op 처리된다.
- [x] 공개 GET 응답에 `Cache-Control` / `CDN-Cache-Control` 헤더가 일관되게 부여된다.

**Verification:**
- [x] Tests pass: `npm test --workspace=apps/web -- ingest-cache`
- [x] Build succeeds: `npm run build --workspace=apps/web`
- [x] Manual check: 모의 `fetch`로 Cache Purge 요청 페이로드 및 Bearer 인증 실패 응답 확인

**Dependencies:** Task 16

**Files likely touched:**
- `apps/web/src/pages/api/ingest/drafts.ts`
- `apps/web/src/pages/api/ingest/companies.ts`
- `apps/web/src/lib/cache-purge.ts`
- `apps/web/tests/ingest-cache.test.ts`

**Estimated scope:** Medium (4 files)

---

### Task 19: GitHub Actions 일일 수집 및 주간 상장사 동기화 워크플로우 작성

**Description:** 하루 2회(07:00·21:00 KST, UTC 기준 `0 22 * * *`, `0 12 * * *`) 및 수동 실행(`workflow_dispatch`)으로 4단계 파이프라인을 돌려 프로덕션 `/api/ingest/drafts`에 초안을 적재하는 워크플로우와, 주 1회 상장사 마스터를 갱신하는 워크플로우를 작성한다.

**Acceptance criteria:**
- [x] 두 워크플로우 YAML이 문법 오류 없이 GitHub Actions Secrets(`GEMINI_API_KEY`, `OPENDART_API_KEY`, `FINNHUB_API_KEY`, `INGEST_API_TOKEN`, `PROD_SITE_URL`)를 안전하게 참조한다.
- [x] 파이프라인 실행 요약(수집 건수·필터 통과 건수·초안 저장 건수·폴백 여부)이 `$GITHUB_STEP_SUMMARY`에 깔끔하게 출력된다.
- [x] 수동 실행 시 `dry_run` 입력 옵션을 지원해 프로덕션 DB를 건드리지 않고도 동작을 점검할 수 있다.

**Verification:**
- [x] Tests pass: `npm test --workspace=packages/pipeline -- ci-runner`
- [x] Build succeeds: `npm run typecheck`
- [x] Manual check: 워크플로우 YAML 구문 검증 및 로컬 환경에서 `dry_run` 엔트리포인트 실행 확인

**Dependencies:** Task 8, Task 18

**Files likely touched:**
- `.github/workflows/daily-pipeline.yml`
- `.github/workflows/sync-companies.yml`
- `packages/pipeline/src/ci-entry.ts`

**Estimated scope:** Small (3 files)

---

### Task 20: 프로덕션 Cloudflare 설정 및 배포·애드센스 운영 가이드 작성

**Description:** `wrangler.toml`의 프로덕션 D1/R2 바인딩 템플릿을 정비하고, 사용자가 개인 도메인·Cloudflare Pages·D1 마이그레이션·R2 퍼블릭 도메인·Cloudflare Access(`/admin*` 보호)·Zone Cache Rules·R2 Billing Alert·Google AdSense 연결까지 단계별로 따라 할 수 있는 체크리스트 문서를 작성한다.

**Acceptance criteria:**
- [x] `docs/deployment-cloudflare.md`에 D1 생성, R2 버킷+도메인 연결, Access 정책 설정, Zone Cache Rules 설정, GitHub Secrets 등록, AdSense 코드 활성화 절차가 누락 없이 정리되어 있다.
- [x] `apps/web/wrangler.toml`이 로컬 개발과 프로덕션 환경 바인딩을 명확히 분리한다.
- [x] 모든 비밀 키가 코드나 설정 파일에 하드코딩되지 않음을 점검한다.

**Verification:**
- [x] Tests pass: `npm test`
- [x] Build succeeds: `npm run build`
- [x] Manual check: 체크리스트 단계와 환경변수명이 코드·워크플로우와 100% 일치하는지 교차 대조

**Dependencies:** Task 18, Task 19

**Files likely touched:**
- `apps/web/wrangler.toml`
- `docs/deployment-cloudflare.md`

**Estimated scope:** Small (2 files)

---

### Task 21: 프로덕션 실배포 스모크 테스트

**Description:** 사용자가 GitHub 저장소·Cloudflare·개인 도메인 연동을 완료한 뒤, 실제 커스텀 도메인에서 공개 화면·엣지 캐시 히트 및 수정 시 캐시 퍼지·비인증 `/admin` Access 차단·R2 이미지 업로드·GitHub Actions `workflow_dispatch` 실초안 생성까지 전 과정을 검증한다. *(참고: 스모크 스크립트 `scripts/smoke-prod.mjs` 구현 완료 — 아래 실배포 검증 항목은 사용자 Cloudflare/커스텀 도메인 배포 후 실행 대기)*

**Acceptance criteria:**
- [ ] 커스텀 도메인 공개 페이지 응답 헤더에 Cloudflare 캐시 히트가 확인되고, 관리자 문구 수정 후 새 텍스트가 즉시 반영된다. *(사용자 Cloudflare 실배포 대기)*
- [ ] 비인증 브라우저에서 `/admin` 및 `/api/admin/*` 접근 시 Cloudflare Access 로그인 화면으로 차단된다. *(사용자 Cloudflare Access 설정 대기)*
- [ ] GitHub Actions 수동 실행 1회 후 프로덕션 `/admin/drafts`에 실제 오늘자 초안이 정상 적재된다. *(사용자 GitHub Secrets 등록 및 실배포 대기)*

**Verification:**
- [ ] Tests pass: 프로덕션 URL 대상 스모크 검증 스크립트 통과 (`node scripts/smoke-prod.mjs --url https://your-domain.com`) *(실배포 대기)*
- [ ] Build succeeds: Cloudflare Pages 프로덕션 배포 성공 *(실배포 대기)*
- [ ] Manual check: 실제 도메인에서 모바일·PC 화면, TradingView RSI 위젯, R2 이미지 로딩 확인 *(실배포 대기)*

**Dependencies:** Task 20

**Files likely touched:**
- `scripts/smoke-prod.mjs`

**Estimated scope:** Small (1 file)

---

## Checkpoint 3 (출시 완료): 최종 인수 확인
- [ ] 모든 Phase 1~3 수용 기준 충족 *(Checkpoint 1B 라이브 API 키 실행 및 Task 21 프로덕션 실배포 대기)*
- [ ] 월 이용료 0원(Cloudflare 무료 티어 + GitHub Actions + 무료 AI/공시 API) 운영 상태 확인 *(프로덕션 실배포 후 확인 대기)*
- [ ] 애드센스 신청 준비 완료(충분한 사람 검수 브리핑 + 직접 작성 칼럼 + 면책/개인정보 페이지 확인) *(실서비스 콘텐츠 축적 후 확인 대기)*
