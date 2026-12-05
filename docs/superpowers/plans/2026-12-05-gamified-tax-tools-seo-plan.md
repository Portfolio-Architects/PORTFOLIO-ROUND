# Implementation Plan: 라운드 검색 유입 성장 엔진 (게임형 절세·계좌 계산기 2종 + 리서치 노트 투트랙)

- **작성일:** 2026-12-05
- **기반 설계 문서:** [`docs/superpowers/specs/2026-12-05-gamified-tax-tools-seo-design.md`](../specs/2026-12-05-gamified-tax-tools-seo-design.md)
- **출시 방식:** 1회 통합 완성 후 실서버(`https://roundfolio.net/`) 배포 (로컬 전수 검증 → 원격 D1 마이그레이션 `0010` → `git push origin main` → Cloudflare Pages 배포 및 실서버 검증)

---

## 아키텍처 요약 및 작업 분할

이번 구현은 기존 라운드의 9개 섹터 ETF 도넛(`SECTOR_CODES`), 리서치 노트(`/research`, `/briefings/[slug]`), 월 0원 Cloudflare 무료 티어 구조를 보존하면서 다음 6개 레이어를 순서대로 쌓는다.

```
[Phase 1] 공통 텍스트·라우트 계약 & D1 마이그레이션 (0010_tool_ranking_stats.sql)
    ↓
[Phase 2] 순수 TypeScript 계산 엔진 2종 + 익명 랭킹 통계/기준선 모듈 + 단위 테스트 (TDD)
    ↓
[Phase 3] 익명 랭킹 API (/api/tools/ranking) + 관련 브리핑 매칭 쿼리 + 개인정보 고지 업데이트
    ↓
[Phase 4] 내장 1,500자 실전 가이드 2편 (AGENTS.md 문체 준수 + FAQPage JSON-LD 데이터)
    ↓
[Phase 5] 인터랙티브 React 계산기 2종 + C안 등급/전략 랭킹/완료 뱃지/PNG 공유 카드 + Astro SSR 페이지 3종(/tools, /tools/us-stock-tax, /tools/tax-saving-accounts) + 홈 A안 연결 + BaseLayout/sitemap.xml 개편
    ↓
[Phase 6] 전수 검증 (typecheck, lint, unit test, build, 로컬 D1 마이그레이션, Playwright E2E, 문체·1,500자 분량·원시 `**` 자동 검사) → 승인 후 원격 D1 적용 및 프로덕션 배포
```

---

## 단계별 상세 작업 목록

### Phase 1: 공통 계약 확장 & D1 익명 집계 스키마
1. **`packages/shared/src/site-texts.ts` 확장:**
   - `nav.tab_tools` (기본값 `'계산기'`), `tools.title` (`'투자 계산기'`), `tools.description` (`'해외주식 양도세와 절세계좌 실수령액을 직접 비교해 보세요.'`) 키 등록.
   - 기존 `SiteTextTabGroup`에 `'tab_tools'` 또는 `'brand'`/`'tab_home'` 하위 그룹을 자연스럽게 추가해 기존 테스트(`packages/shared/tests/`, `apps/web/tests/layout-texts.test.ts`)와 정합성 유지.
2. **D1 마이그레이션 `apps/web/migrations/0010_tool_ranking_stats.sql` 작성:**
   - `tool_strategy_buckets` 테이블: `(tool_id, profile_band, strategy_code, efficiency_bucket)` 복합 기본키, `submission_count INTEGER NOT NULL DEFAULT 0`, `updated_at TEXT NOT NULL`.
   - `tool_submission_dedup` 테이블: `dedup_key TEXT PRIMARY KEY`, `tool_id TEXT NOT NULL`, `created_at TEXT NOT NULL`, `created_at` 인덱스(7일 경과 만료 레코드 경량 정리용).
   - `site_texts`에 `nav.tab_tools`, `tools.title`, `tools.description` 기본 행 `INSERT OR IGNORE`.
3. **검증:** `npm run build --workspace=packages/shared`, `npm run db:migrate:local`, `apps/web/tests/db-schema.test.ts` 통과 확인.

---

### Phase 2: 순수 TypeScript 도메인 계산 엔진 & 기준선 모델 (브라우저 0ms 실행 · TDD)
모든 모듈은 `apps/web/src/lib/tools/`에 배치하고 React/Astro/D1 의존성 없이 순수 TypeScript로 작성한다.

1. **`apps/web/src/lib/tools/us-stock-tax.ts` (1번 계산기 엔진 — ASSET `TaxLotExecutionRouter` 불변식 계승):**
   - **상수:** `US_STOCK_BASIC_DEDUCTION_KRW = 2_500_000`, `US_STOCK_TAX_RATE = 0.22`, `SPOUSE_GIFT_10Y_LIMIT_KRW = 600_000_000`.
   - **간편 모드 (`calculateSimpleUsStockTax`):**
     - 입력: `grossGainKrw`, `harvestableLossKrw`, `enableTlh`, `enableTwoYearSplit`, `enableSpouseGift`, `giftMarketValueKrw`(조건부, 기본 `grossGainKrw * 2.5`).
     - 적용 순서: ① 계좌 내 손익통산 → ② 2개 과세연도 분할 익절(공제 최대 500만 원, 잔여 수익 한도) → ③ 배우자 증여(`giftRatio = min(1, 6억 / giftMarketValueKrw)` 비례 취득가액 상향, `requiresOneYearHold: true` 메타 반환).
     - 출력: `naiveTaxKrw`, `immediateOptimizedTaxKrw`(①+②만 적용), `finalOptimizedTaxKrw`(①+②+③ 적용), `taxSavedKrw`, `defenseRatePct`, `grade ('S'|'A'|'B'|'C'|'D')`, `strategyCode`, `profileBand ('gain_under_10m'|'gain_10m_50m'|'gain_over_50m')`, `lifestyleEquivalent`.
   - **종목별 정밀 모드 (`calculatePrecisionUsStockTax`):**
     - 입력: `lots: Array<{ id, ticker, accountType: 'self_overseas'|'spouse_overseas'|'domestic_krw', buyPrice, currentPrice, sellShares }>`, `usdKrwRate`, `enableTwoYearSplit`, `enableSpouseGift`.
     - 불변식: `self_overseas`와 `spouse_overseas`는 절대 교차 손익통산하지 않고 각 납세자별로 250만 원 공제를 독립 적용. `domestic_krw`는 해외 양도세 합산 0원 분리.
     - `naiveTaxKrw`: 각 해외 납세자 계좌의 수익 종목 차익만 단순 합산해 250만 원 공제 후 22% 적용한 합계.
     - `optimizedTaxKrw`: 계좌 내 손실 종목 자동 손익통산 + 선택적 2년 분할 + 본인 해외 수익 종목에 한해 6억 평가액 한도 내 배우자 증여 반영(이미 `spouse_overseas`인 종목은 증여 중복 미적용).
2. **`apps/web/src/lib/tools/tax-saving-accounts.ts` (2번 계산기 엔진 — 2026년 한국 현행 세법 정밀 모델):**
   - **입력:** `salaryBracket ('under_50m'|'band_50m_55m'|'over_55m')`, `monthlyContributionKrw` (`100_000..5_000_000`), `horizonYears` (`3..30`), `annualPriceReturnPct`, `annualDividendYieldPct`, `withdrawalMode ('pension_55'|'early_cancel')`, `reinvestTaxCredit`, `enableIsaToPensionTransfer`, `selectedStrategy ('direct_only'|'isa_only'|'pension_only'|'combo_optimal')`.
   - **프리셋 3종:** `sp500` (가격 7.5%·배당 1.3%·월 50만), `nasdaq100` (가격 9.8%·배당 0.7%·월 100만), `us_dividend` (가격 4.5%·배당 3.5%·월 200만).
   - **핵심 세법 규칙:**
     - 급여 3구간 분기: `under_50m`(세액공제 16.5%, ISA 서민형 400만) / `band_50m_55m`(세액공제 16.5%, ISA 일반형 200만) / `over_55m`(세액공제 13.2%, ISA 일반형 200만).
     - **2025년 개정 외국납부세액 선환급 폐지 반영:** 4전략 모두 매년 미국 주식/ETF 배당에 15% 미국 원천징수 선차감 후 재투자. ISA 3년 만기 정산 시 9.9% 국내 분리과세에서 외국납부세액 공제 보정 반영.
     - **ISA 3년 풍차돌리기:** 매 3년마다 ISA 만기 정산(비과세 200·400만 + 초과 9.9% 분리과세 보정) 후 새 ISA로 재가입(연 2,000만·3년 6,000만 한도 내 투자, 초과분 직투 Overflow). `isa_only`는 `early_cancel` 연금 16.5% 페널티 미적용.
     - **연금저축·IRP (`pension_only` & `combo_optimal`):** 연 600만/합산 900만 세액공제, 비공제 포함 연 1,800만 한도, 만 55세 연금 수령 시 공제 원금+운용수익 5.5% 과세 / 중도 해지 시 16.5% 기타소득세.
     - **ISA 만기 연금저축 이전 (`combo_optimal` 전용):** 토글 ON 시 매 3년 ISA 만기 정산액 중 최대 3,000만 원을 연금 계좌로 이전해 10%(최대 300만 원) 추가 세액공제 환급을 반영하고, 이전 자금은 이후 연금 수령(5.5%)/중도 해지(16.5%) 규칙 적용.
   - **출력:** 4전략 각각의 연도별 순자산 추이 배열, 총 납입원금, 세액공제 누적 환급액, 최종 세금, 세후 실수령액, 직투 대비 우위 금액, 효율 점수(`0~100`), 등급(`S~D`).
3. **`apps/web/src/lib/tools/ranking-stats.ts` (기준선·백분위·화이트리스트):**
   - 도구별·구간별 세법 시나리오 기준선(`BASELINE_DISTRIBUTIONS`, 누적 100건 미만 표시용).
   - `efficiency_bucket` 기반 상위 % 백분위 산출 순수 함수(`computeTopPercentile`).
   - 서버·클라이언트 공용 Zod 스키마 및 전략-효율 정합성 검증기(`ToolRankingSubmissionSchema`).
4. **`apps/web/src/lib/tools/tool-progress.ts` & `share-card-canvas.ts`:**
   - `localStorage`(`round-tools-progress-v1`) 읽기/쓰기 + 브라우저 익명 `sessionId` 생성/보관.
   - 카톡 공유 텍스트 포매터 + 외부 의존성 없는 `<canvas>` `1080×1080` PNG 성적표 생성기(`Pretendard` 로드 대기 + 시스템 폰트 폴백, 라이트 아이보리 `#F9F8F6` 카드 디자인).
5. **단위 테스트 (`apps/web/tests/tools-us-stock-tax.test.ts`, `tools-tax-saving-accounts.test.ts`, `tools-ranking-stats.test.ts`):**
   - 본인·배우자 손익 비통산 불변식, 배우자 증여 6억 평가액 한도 비례 계산, 국내 계좌 0원 분리, 5,000만 vs 5,500만 ISA/연금 분기, 2025 선환급 폐지 배당 15% 차감, ISA 3년 풍차돌리기 + 만기 이전 + 중도해지 역전 시나리오, 백분위·정합성 검증 전수 테스트.

---

### Phase 3: 익명 랭킹 API, 관련 글 매칭 쿼리 & 개인정보처리방침 보강
1. **`apps/web/src/pages/api/tools/ranking.ts`:**
   - `GET ?tool=<id>&band=<band>`: D1 `tool_strategy_buckets` 집계 조회. 도구 전체 합계 `< 100`이면 `mode: 'baseline'` + 누적 건수 반환; `>= 100`이면 `mode: 'live'` 반환(요청 `band` 표본 `< 30`이면 `all` 실집계 폴백 + `bandFallbackToAll: true`). `setPublicCacheHeaders(headers, { browserMaxAge: 0, edgeMaxAge: 120, staleWhileRevalidate: 300 })`.
   - `POST`: `Origin` 검증 + Zod 스키마·전략 정합성 검증 + 2중 중복 방지(`SHA-256(toolId:sessionId:YYYY-MM-DD)` 1회 제한, `SHA-256(salt:toolId:cfIp:YYYY-MM-DD)` 일일 최대 3회 제한, 원문 IP 즉시 폐기) + `tool_strategy_buckets` upsert 증가 + 7일 지난 `tool_submission_dedup` 최대 50건 경량 정리.
2. **`apps/web/src/lib/queries/tools.ts`:**
   - `fetchRelatedBriefingsForTool(db, toolId, limit = 3)`: `briefings` (`status = 'published'`) 대상 도구별 키워드 매칭 점수 순 정렬 + 부족분 최신 발행 브리핑 폴백.
   - `fetchToolRankingSnapshot(db, toolId, band)`: SSR 초기 하이드레이션용 공용 로더(API와 로직 공유).
3. **`apps/web/src/pages/privacy.astro` (및 `site-texts.ts` 기본 문구):**
   - 계산기 익명 전략 랭킹 집계 시 투자 원금·종목·원문 IP를 저장하지 않으며, 어뷰징 방지를 위해 매일 변경되는 키로 단방향 해시 처리한 중복 방지 키만 최대 7일간 보관 후 자동 삭제함을 간결히 명시.

---

### Phase 4: 내장 1,500자 실전 가이드 2편 (`apps/web/src/content/tools/`)
- 두 파일 모두 `AGENTS.md` 규칙(장식 기호·칼럼 상투어·겹말·원시 `**` 금지, 볼드/코랄 밑줄 2단계 강조 위계)과 `countReadableChars >= 1,500` 조건을 단위 테스트(`apps/web/tests/tools-guides.test.ts`)로 자동 강제한다.
1. **`apps/web/src/content/tools/us-stock-tax-guide.ts`:**
   - 2026년 해외주식 양도세 기준표, 손익통산과 미국 T+1 연말 결제 마감일 실수 사례, 2025년 개정 배우자 증여 1년 이월과세·6억 평가액 한도·계좌 비통산 원칙, FAQ 4건(JSON-LD `FAQPage`와 1:1 공유).
2. **`apps/web/src/content/tools/tax-saving-accounts-guide.ts`:**
   - 연금저축·IRP·ISA·미국 직투 4계좌 비교표(총급여 5,000만/5,500만 기준 포함), 2025년 외국납부세액 선환급 폐지 영향, ISA 3년 풍차돌리기 + 만기 이전 300만 추가 공제와 중도해지 16.5% 함정, 기초 용어 3종(과세이연·배당소득세·PER 실전 의미) 풀이, FAQ 4건(JSON-LD `FAQPage` 공유).

---

### Phase 5: React 인터랙티브 UI, Astro SSR 페이지, 홈 A안 & SEO 인프라
1. **공용 UI 컴포넌트 (`apps/web/src/components/tools/`):**
   - `ToolResultPanel.tsx`: C안 등급 배지(`D→S` 승급 표시), 핵심 방어/우위 금액, 인기 전략 랭킹 막대 그래프(기준선/실집계 모드 표기), 내 상위 % 백분위, "내 결과 랭킹에 기록" 버튼(중복/완료 피드백), 완료 뱃지(`1/2`, `2/2`), 카톡 텍스트 복사 & PNG 성적표 저장 버튼.
   - `UsStockTaxCalculator.tsx`: 간편 슬라이더·금액 모드 + 접이식 '종목별 정밀 입력' 모드(계좌별 행 추가·삭제·실시간 환율 초기값), 전략 스위치 3종(③ ON 시 증여 평가액 조건부 입력 + 1년 이월과세 주의 문구).
   - `TaxSavingAccountsCalculator.tsx`: 원클릭 프리셋 3종, 총급여 3구간, 월 투자금·기간 슬라이더, 수령/중도해지·환급 재투자·ISA 만기이전 토글, 4전략 세후 실수령액 비교 바/연도별 추이 SVG 그래프 + `ToolResultPanel` 연동.
   - `ToolCompletionStrip.tsx`: `/tools` 허브, 홈 하단, 각 계산기 3단에서 `localStorage` 기반 완료 뱃지(`0/2 → 2/2`)를 표시하는 경량 클라이언트 아일랜드.
2. **Astro SSR 페이지 3종:**
   - `apps/web/src/pages/tools/index.astro`: `/tools` 허브 (`CollectionPage` JSON-LD, 완료 뱃지, 계산기 2종 카드, 함께 읽는 리서치·가이드).
   - `apps/web/src/pages/tools/us-stock-tax.astro`: 3단 세로 구조(1단 계산기 → 2단 `renderSafeMarkdown` 가이드 + 조건부 `AdSlot` → 3단 다음 계산기 유도 + 관련 브리핑), `WebApplication` + `FAQPage` JSON-LD, `readCachedMarketPulse(db)` USD/KRW 주입.
   - `apps/web/src/pages/tools/tax-saving-accounts.astro`: 3단 세로 구조 + `WebApplication` + `FAQPage` JSON-LD.
3. **기존 화면·인프라 연결:**
   - `apps/web/src/layouts/BaseLayout.astro`: `activeTab`에 `'tools'` 추가, `navItems`를 `라운드 홈 (/)` | `계산기 (/tools)` | `리서치 (/research)` 3탭으로 구성(모바일 하단바·데스크톱 헤더 동시 반영).
   - `apps/web/src/pages/index.astro` (Layout A): 기존 `HomeDashboard` 4.5:5.5 구성은 유지하고 바로 아래에 핵심 계산기 2종 진입 섹션(미니멀 2열 카드 + 완료 뱃지) 추가.
   - `apps/web/src/pages/sitemap.xml.ts`: `/tools`, `/tools/us-stock-tax`, `/tools/tax-saving-accounts` 추가.
   - `GEMINI.md` UI 밀도 규칙 체크: 불필요한 보조 캡슐·AI 슬롭 콜아웃 박스 0건, 라이트·다크 모드 및 모바일 `375px` 뷰포트 깨짐 0건 확인.

---

### Phase 6: 종합 검증 및 프로덕션 출시 체크리스트
1. **정적·단위·빌드 검증:**
   - `npm run typecheck`
   - `npm run lint`
   - `npm test` (신규 계산기·랭킹·가이드 분량/문체 테스트 + 기존 테스트 전수 통과)
   - `npm run build`
2. **로컬 D1 및 E2E 브라우저 검증:**
   - `npm run db:migrate:local` (`0010_tool_ranking_stats.sql` 적용 확인)
   - 신규 Playwright E2E(`apps/web/e2e/tools-flow.spec.ts`) + 기존 `public-flow.spec.ts` 통과:
     - 상단/모바일 `계산기` 탭 이동, 홈 A안 하단 계산기 카드 진입
     - 1번 계산기 간편 모드 `C/D → S` 승급 & 정밀 모드 본인/배우자 비통산 계산 검증
     - 2번 계산기 프리셋 전환, 5,000만/5,500만 구간 분기, 중도해지 역전 검증
     - 명시적 1회 익명 기록 POST → 중복 방지 확인 → 완료 뱃지 `2/2` 누적 → 텍스트 복사·PNG 생성 정상 동작
     - `/tools*` 가이드 본문 원시 `**` 0건, `/sitemap.xml` URL 포함, JSON-LD 존재 검증
3. **프로덕션 반영 (`GEMINI.md` + `deploy-round-pages` 스킬 준수):**
   - 원격 Cloudflare D1에 `0010_tool_ranking_stats.sql` 적용 및 `RANKING_HASH_SALT` 환경 변수 설정 확인.
   - `git commit` & `git push origin main` → Cloudflare Pages(`portfolio-round`) 프로덕션 배포 트리거 및 완료 대기 → `https://roundfolio.net/tools`, `/tools/us-stock-tax`, `/tools/tax-saving-accounts`, `/sitemap.xml` 실서버 HTML·API 동작 최종 검증.
