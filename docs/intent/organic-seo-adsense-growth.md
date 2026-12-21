# 라운드 오가닉 SEO·양방향 내부링크·애드센스 성장 확정 의도 (Statement of Intent)

- **작성일:** 2026-12-20
- **대상 서비스:** 라운드 (`https://roundfolio.net/`)
- **상태:** 확정 및 Phase 0 1회 정비 반영 (2026-12-21 갱신: 목적함수 기반 통합 성장 RSI 및 AI 초안 생성·사용자 인라인 발행 워크플로우로 전환, [`docs/intent/growth-objective-rsi-cycle.md`](./growth-objective-rsi-cycle.md) 참조)

## 1. 목표 (Outcome)

외부 SNS 홍보나 유료 마케팅 없이 **구글·네이버 오가닉 검색 유입을 일으키고, 1~2개월 내 구글 애드센스 1차 심사를 통과**할 수 있는 기술적 기반과 20편 에버그린 콘텐츠 발행 구조를 완성한다.

1. **검색어 정합성 확보:** 핵심 공개 페이지(`/`, `/tools`, `/tools/us-stock-tax`, `/tools/tax-saving-accounts`, `/investor-life`, `/research`, `/briefings/[slug]`, `/about`, `/privacy`)의 `<title>`, `<meta description>`, `<h1>`, 구조화 데이터(JSON-LD)를 실제 한국 검색 수요에 맞춰 1회 정비한다.
2. **양방향 내부링크 클러스터 구축:** 계산기 2종·투자 인생·리서치 글 사이의 단방향/무작위 최신순 연결을 키워드 클러스터 기반 양방향 매칭으로 전환한다.
3. **크롤러·애드센스 배선 완료:** `sitemap.xml` `<lastmod>`, 결정적 `rss.xml` `<lastBuildDate>` 및 360자 발췌, `Article` 1200×630 이미지 폴백, 실서버 스모크 준비도 점검을 한 번에 정비한다.
4. **코드 동결 및 20편 발행 전환:** Phase 0 배포 이후 1~2개월 동안은 신규 기능·신규 계산기·추가 RSI 사이클을 멈추고 [`docs/evergreen-seo-roadmap.md`](../evergreen-seo-roadmap.md)의 20편 에버그린 검색 글 집필과 주간 검색 성과 확인에만 집중한다.

## 2. 대상 사용자 (User)

- 구글·네이버에서 `해외주식 양도소득세 계산기`, `연금저축 ISA 비교 계산기`, `해외주식 부양가족 100만원`, `미국 S&P500 ETF 실부담비용`, `2026년 연령대별 평균 순자산`, `인생 시뮬레이션 게임` 등 실전 절세·자산관리·밸류체인 키워드를 검색해 들어오는 한국 개인 투자자 및 일반 직장인
- 검색 유입 후 계산기·시뮬레이션·연관 가이드 사이를 오가며 체류하는 신규·재방문 독자

## 3. 왜 지금인가 (Why Now)

- 내부 엔지니어링 건강도(앱 RSI `100/100`, 파이프라인 `100/100`, 투자 인생 `97.71/100`)는 이미 포화 상태인 반면, 최근 28일 실측 오가닉 유입은 Google Search Console 기준 클릭 1건·노출 33건(한국 실유저 3명)에 머물러 있었다.
- `/tools/tax-saving-accounts`는 검색 수요가 거의 없는 `절세계좌 시뮬레이터`(메타 설명 28자)로, `/investor-life`는 게임·웹 시뮬 키워드와 `VideoGame` 스키마 없이 노출 0건 상태였다.
- `fetchRelatedBriefingsForTool`와 `fetchRelatedBriefingsForInvestorLife`가 도구 ID를 무시하고 최신 글 3편만 반환했으며, `/briefings/[slug]`에서 계산기·투자 인생으로 돌아가는 문맥형 링크가 비어 있었다.
- 발행 글이 아직 5편이라 애드센스 1차 심사 통과에 필요한 콘텐츠 볼륨(누적 20편+ 내장 가이드 3종)과 `/about` 문의 이메일·`/ads.txt` 실운영 설정이 남아 있었다.

## 4. 확정된 4대 결정사항

1. **화면 표시 제목 통일:** `/tools/tax-saving-accounts`의 `<h1>`과 내부 앵커 텍스트(`/`, `/tools`, `/investor-life`, `ToolCompletionStrip`, 결과 카드)를 `절세계좌 시뮬레이터`에서 `연금저축 ISA 비교 계산기`로 통일한다(`AGENTS.md` 장식 기호 금지 준수).
2. **`other` 섹터 승격 및 홈/상세 분기:** `sector_code = 'other'` 기본 표시명을 `기타` → `절세·자산관리`로 정비하고 `RESEARCH_TOPICS`의 5번째 주제 탭(`guide` / `절세·자산관리`, 서가 4편 제한)으로 승격한다. 홈(`/`) 우측 `리서치 노트` 기본 뷰는 시장·종목 8개 섹터 글을 우선 노출해 미국 섹터 도넛과 맥락을 지키며(검색어·직접 필터 시 `other` 가이드도 조회 가능), `/briefings/[slug]` 하단 `other` 글 관련 리포트는 클러스터별 매칭과 `함께 읽는 가이드` 제목으로 분기한다.
3. **애드센스·크롤러 배선:** `/companies/...`의 `noindex, follow`와 D1 기능 토글(`features.enable_company_pages`, `enable_map = false`, `enable_columns_tab = false`)은 현행 유지하고, `sitemap.xml` `<lastmod>`, `rss.xml` 결정적 `<lastBuildDate>`(360자 발췌), `Article` `image` 폴백(1200×630)과 `BreadcrumbList`·`WebSite`·`Organization`·`VideoGame` JSON-LD, `scripts/smoke-prod.mjs` SEO·애드센스 준비도 요약, `삼성중공업(KRX:010140)` 파이프라인 시드를 구축한다.
4. **연금 외국납부세액 크레딧 반영 및 문서화:** `computePensionLiquidationTax`에 2026년 7월 시행 연금계좌 외국납부세액 크레딧(`소득세법 제129조 제8항·시행령 제189조의2 제4항`, 14% 한도 × 55% 공제적립액) 직접 상계를 만 55세 연금 수령 시 반영하고(중도 해지는 16.5% 보수적 모델 유지), 본 확정 의도 문서와 20편 로드맵(`docs/evergreen-seo-roadmap.md`)을 저장소에 영구 보관한다.

## 5. 성공 기준 (Success Criteria)

- `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run report:engineering` 모두 통과 및 앱 엔지니어링 점수 `100/100` 유지.
- `editorial/app-engineering-budgets.json` 예산(클라이언트 JS ≤ 420KB, 워커 ≤ 625KB, 억제 주석 0건, 800줄 초과 파일 ≤ 12개) 준수.
- 핵심 공개 페이지 9곳 모두 유효한 `canonical`·JSON-LD(`WebSite`, `Organization`, `WebApplication`, `VideoGame`, `FAQPage`, `CollectionPage`, `ItemList`, `Article` 1200×630 이미지 폴백, `BreadcrumbList`) 출력.
- 6~8주 내 1,500자+ 직접 작성 브리핑 누적 20~25편 달성(Batch 2 완료 20편 시점에 구글 애드센스 1차 심사 신청) 및 주간 `npm run analytics:remote -- --days 28` 기준 검색 노출·클릭 우상향 확인.

## 6. 제약 조건 (Constraints)

- 신규 D1 마이그레이션 추가 금지(기존 15개 마이그레이션 유지).
- 신규 계산기, 신규 하위 페이지 신설, `/investor-life` 게임플레이·RSI 변경 금지.
- `AGENTS.md`(한국어 글쓰기·장식 기호·금지어 0건·AI 본문 대필 금지)와 `GEMINI.md`(최소 요소·AI 슬롭 콜아웃 금지·해외 종목 미국 ADR 우선 표기) 엄수.

## 7. 제외 범위 (Out of Scope)

- 외부 SNS 자동 발행, 커뮤니티 바이럴, 유료 광고 집행
- 추가 계산기 개발, `/map`·`/columns` 비활성 탭 조기 공개
- 회원가입·로그인·댓글 기능 도입

---

## 8. 구글·네이버·애드센스 D1 실운영 체크리스트

### 8.1 Phase 0 배포 직후 1회 실행 (검색 콘솔 등록)
1. **실서버 스모크 점검:**
   ```powershell
   node scripts/smoke-prod.mjs --url https://roundfolio.net
   ```
2. **Google Search Console (`sc-domain:roundfolio.net`):**
   - `Sitemaps`에서 `https://roundfolio.net/sitemap.xml` 정상 수집 및 `<lastmod>` 반영 확인.
   - URL 검사 → 색인 생성 요청 (핵심 5개 URL):
     - `https://roundfolio.net/`
     - `https://roundfolio.net/tools`
     - `https://roundfolio.net/tools/us-stock-tax`
     - `https://roundfolio.net/tools/tax-saving-accounts`
     - `https://roundfolio.net/investor-life`
   - Google Rich Results Test에서 `/tools/us-stock-tax`, `/tools/tax-saving-accounts`, `/investor-life`, 대표 `/briefings/[slug]` 구조화 데이터 1회 검증.
3. **네이버 서치어드바이저 (`https://roundfolio.net`):**
   - `<meta name="naver-site-verification">` 연결 유지 확인.
   - `요청 → 사이트맵 제출`(`https://roundfolio.net/sitemap.xml`) 및 `RSS 제출`(`https://roundfolio.net/rss.xml`).
   - 핵심 5개 URL 웹 페이지 수집 요청.

### 8.2 Week 5 · 누적 20편 달성 시 1회 실행 (구글 애드센스 1차 심사 신청)
1. **사전 게이트 확인:**
   - 1,500자+ 직접 작성 발행 브리핑 **20편 이상** (기존 5편 + 신규 15편) + 내장 가이드 3종 정상 SSR.
   - `features.enable_map = 'false'`, `features.enable_columns_tab = 'false'`, `/companies/...` `noindex, follow` 유지.
   - `/privacy` 쿠키·광고·투자 면책 고지 정상 노출 확인.
2. **운영 D1 `site_texts` 1회 반영 (Wrangler D1 remote):**
   - `about.contact_email` = 실제 수신 가능한 운영 문의 이메일 (`/about`에 `mailto:` 링크 자동 출력 — **신청 전 필수**)
   - `ads.adsense_client` = `'ca-pub-XXXXXXXXXXXXXXXX'` (`<meta name="google-adsense-account">` 자동 출력)
   - `ads.ads_txt` = `'google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0'` (`/ads.txt` 200 응답 전환)
   - `ads.review_script_enabled` = `'true'` (`ads.enabled`는 `'false'` 유지해 빈 광고 박스 0개 상태로 심사 확인용 `adsbygoogle.js`만 `<head>` 출력)
3. **심사 승인 완료 후:**
   - 발급된 피드·상세 슬롯 ID를 D1 `ads.slot_feed`, `ads.slot_detail`에 입력하고 `ads.enabled = 'true'`로 전환.
4. **Batch 3 `#19` 발행 전 사전 작업:**
   - `packages/pipeline/src/master/contextual-seeds.ts`에 추가된 `삼성중공업(KRX:010140)`을 운영 D1 `companies` 테이블에 동기화(`pipeline:sync-companies` 또는 단건 upsert)해 `/companies/kr/010140` 200 응답 확인.
