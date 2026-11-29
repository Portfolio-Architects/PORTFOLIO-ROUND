# Implementation Plan: 2차 연쇄 효과 주식 브리핑 & 연결 지도 서비스

- **작성일:** 2026-11-28
- **기반 설계 문서:** `docs/superpowers/specs/2026-11-28-second-order-stock-radar-design.md`
- **상세 작업 목록:** `tasks/todo.md`

---

## Overview

미국·한국 주식 개인 투자자를 위한 광고 기반 공개 웹 서비스와 4단계 2차 연쇄 효과 포착 파이프라인을 구축한다. 핵심 차별화 축인 **정보 수집·2차 연쇄 추론 알고리즘**을 실제 무료 API 키(Gemini·OpenDART·Finnhub)와 공개 RSS·SEC EDGAR 데이터로 **1단계에서 먼저 검증**하고, 품질이 확인된 뒤 **2단계에서 시그니처 좌측 도넛 대시보드·구조화 연결 지도·블로그 칼럼·전체 문구 편집 CMS**를 로컬에서 완전히 완성하며, **3단계에서 개인 도메인 + Cloudflare 무료 티어(Pages·D1·R2·Access·Zone Cache Rules) 및 GitHub Actions 자동 실행**으로 월 이용료 0원 실배포를 마무리한다.

---

## Architecture & Locked Decisions

### 1. 확정된 구현 전략 (`/grill-me` 합의 반영)
- **마일스톤 순서:** `Phase 1 (수집·AI 알고리즘 실데이터 검증)` → `Phase 2 (웹 대시보드·연결 지도·칼럼·관리자 CMS)` → `Phase 3 (Cloudflare 실배포 & GitHub Actions 연동)`.
- **1단계 외부 무료 키 전략:** Phase 1 시작 시 무료 API 키 3종(Gemini API, OpenDART, Finnhub)을 발급·연결(아래 발급 체크리스트 포함)해 실제 한·미 뉴스와 공시로 즉시 검증.
- **공통 섹터 체계:** 8개 고정 섹터 코드(`semiconductor_ai`, `power_energy`, `bio_health`, `defense_shipbuilding`, `mobility_battery`, `consumer_platform`, `materials_industrial`, `other`)와 고정 시그니처 색상 유지. 화면 표시 이름(`custom_label`)은 관리자에서 수정 가능.
- **디자인 톤 & 테마:** 라이트 기반 에디토리얼 핀테크 톤 + 다크모드 토글 지원. TradingView 무료 위젯(RSI 차트·요약)도 현재 테마에 맞춰 자동 전환.
- **기업 연결 지도 형태:** `이슈/원인 ↔ 원가부담·2차 수혜·관찰 기업` **구조화 방향 흐름도**(클릭 시 연관 기업·이슈로 계속 점프 탐색). PC·모바일 가독성 최상 및 경량 번들 유지.
- **모든 탭 텍스트 수정 방식:** `/admin/texts` 내 탭·영역별 폼 편집 + 기본값 복원 + 저장 시 Cloudflare 캐시 자동 퍼지.
- **저장소 구성:** 현재 작업 폴더에 Git + npm workspaces 모노레포 초기화(`packages/shared`, `packages/pipeline`, `apps/web`). 로컬에서 1~2단계 완전 검증 후 3단계에서 본인 GitHub·Cloudflare·개인 도메인 연동.

### 2. 모노레포 디렉토리 구조
```text
/
├── package.json                 # npm workspaces root + 통합 test/build 스크립트
├── .gitignore                   # .superpowers/, .env*, node_modules/, .wrangler/, dist/
├── .env.example                 # GEMINI_API_KEY, OPENDART_API_KEY, FINNHUB_API_KEY 등
├── docs/
│   ├── superpowers/specs/       # 확정 설계 문서
│   └── deployment-cloudflare.md # 3단계 배포·도메인·Access·Cache Rules 가이드
├── tasks/
│   ├── plan.md                  # 본 구현 계획
│   └── todo.md                  # 단위 작업 체크리스트
├── packages/
│   ├── shared/                  # 8개 섹터 정의, site_texts 키 레지스트리, Zod 스키마, 공통 타입
│   └── pipeline/                # 4단계 수집·필터·일시 본문추출·AI 추론·3중 검증·마스터 시더
└── apps/
    └── web/                     # Astro (Cloudflare Pages) + React 아일랜드 + Tailwind + D1/R2/Access API
        └── migrations/          # Cloudflare D1 SQL 마이그레이션
```

### 3. Cloudflare D1 핵심 데이터 모델
- **`sectors`**: `code (PK)`, `default_label`, `custom_label`, `color_hex`, `sort_order`
- **`companies`**: `id (PK)`, `entity_type ('listed_stock' | 'contextual_entity')`, `market ('US' | 'KR' | 'GLOBAL')`, `ticker`, `tv_symbol` (예: `NASDAQ:MU`, `KRX:005930`), `name_ko`, `name_en`, `sector_code`, `is_active`, `updated_at`
- **`raw_items`**: `id (PK)`, `url_hash (UNIQUE)`, `source_type`, `source_name`, `url`, `title`, `snippet`, `published_at`, `filter_status`, `trigger_pattern`, `created_at` *(저작권 보호: 본문 컬럼 없음 — 메모리에서 일시 추출 후 즉시 폐기)*
- **`briefings`**: `id (PK)`, `slug (UNIQUE)`, `status ('draft' | 'published' | 'archived')`, `title`, `sector_code`, `signal_type`, `market_scope ('US' | 'KR' | 'US_KR')`, `source_name`, `source_url`, `source_published_at`, `source_fact_summary`, `surface_news`, `hidden_mechanism`, `second_order_impact`, `counter_scenario`, `non_obvious_score`, `editor_note`, `is_pinned`, `created_by ('ai' | 'editor')`, `published_at`, `created_at`, `updated_at`
- **`issue_nodes`**: `id (PK)`, `slug (UNIQUE)`, `title`, `sector_code`, `summary`, `is_manual`, `hidden_by_admin`, `created_at`, `updated_at`
- **`issue_company_edges`**: `id (PK)`, `issue_id`, `company_id`, `briefing_id`, `impact_direction ('benefit' | 'pressure' | 'watch')`, `rationale`, `is_manual`, `manual_override`, `hidden_by_admin`, `created_at`, `updated_at`
- **`columns`**: `id (PK)`, `slug (UNIQUE)`, `status ('draft' | 'published' | 'archived')`, `title`, `summary`, `body_markdown`, `cover_image_url`, `sector_code`, `is_pinned`, `published_at`, `created_at`, `updated_at`
- **`column_companies`**: `(column_id, company_id) PK`
- **`site_texts`**: `key (PK)`, `tab_group`, `label`, `default_value`, `custom_value`, `value_type ('text' | 'textarea' | 'boolean' | 'html_slot')`, `updated_at`

### 4. 의존성 흐름
```text
모노레포 & 공유 계약 (Task 1~2)
  └── D1 스키마 & 상장사 마스터 (Task 3~4)
        ├── [Phase 1] 수집(Task 5) → 필터·일시 본문추출(Task 6) → 2차 추론·3중 검증(Task 7) → 초안 저장·실데이터 검증(Task 8)
        └── [Phase 2] 웹 셸·테마·텍스트(Task 9)
                ├── 홈 도넛·통합피드(Task 10) → 상세·TradingView RSI(Task 11)
                ├── 구조화 연결 지도(Task 12)
                ├── 칼럼 아카이브·상세(Task 13)
                └── 관리자 Auth·초안함(Task 14) → 칼럼 에디터·R2(Task 15) → 지도·전체문구 CMS(Task 16) → E2E 검증(Task 17)
                      └── [Phase 3] 캐시 퍼지·수집 API(Task 18) → GitHub Actions(Task 19) → Cloudflare 실배포(Task 20~21)
```

---

## Phase 1 시작 전 무료 API 키 발급 체크리스트 (약 5분 소요)
1. **Google Gemini API Key (무료 티어):** [Google AI Studio](https://aistudio.google.com/)에서 프로젝트 생성 후 API 키 발급 → `.env`의 `GEMINI_API_KEY`
2. **OpenDART API Key (무료):** [OpenDART](https://opendart.fss.or.kr/) 회원가입 후 인증키 즉시 발급 → `.env`의 `OPENDART_API_KEY`
3. **Finnhub API Key (무료):** [Finnhub](https://finnhub.io/) 무료 계정 가입 후 API 키 확인 → `.env`의 `FINNHUB_API_KEY`
4. *(참고)* SEC EDGAR 및 한·미 경제지 RSS는 별도 API 키 불필요 (SEC 요청 시 규정에 맞는 `User-Agent` 헤더만 설정).

---

## Task List Index

### Phase 1: 기반 구축 & 4단계 수집·AI 알고리즘 실데이터 검증
- [x] Task 1: Git 저장소 및 npm workspaces 모노레포 초기화
- [x] Task 2: `packages/shared` 공통 계약(8개 섹터·`site_texts` 레지스트리·Zod 스키마) 구현
- [x] Task 3: Cloudflare D1 초기 SQL 마이그레이션 및 로컬 시드 스크립트 구축
- [x] Task 4: 미국(SEC)·한국(OpenDART) 상장사 마스터 & 핵심 참고 엔티티 시더 구현
- **Checkpoint 1A:** 모노레포 빌드, D1 로컬 마이그레이션, 상장사 마스터 로컬 시딩(`--local`) 통과 *(OpenDART 전체 KR 실동기화는 `.env` `OPENDART_API_KEY` 입력 후 재실행)*
- [x] Task 5: 1단계 무료 소스 수집기(RSS·Finnhub·SEC EDGAR·OpenDART) 및 중복 제거 구현
- [x] Task 6: 2단계 비대칭 압력 1차 거름망 & `robots.txt` 준수 메모리 일시 본문 추출기 구현
- [x] Task 7: 3단계 2차 연쇄 AI 추론 엔진(Gemini + Workers AI 폴백) & 3중 하드 검증 게이트 구현
- [x] Task 8: 4단계 D1 초안 저장기, 골든 벤치마크 테스트(델→메모리3사 등) 및 로컬 `--local` 실행 CLI 구현
- **Checkpoint 1B (Phase 1 게이트 — 사용자 키 대기):** `.env`에 `GEMINI_API_KEY`·`OPENDART_API_KEY`·`FINNHUB_API_KEY` 입력 후 `npm run pipeline:run -- --local`로 오늘자 실데이터 초안 품질 확인 대기

### Phase 2: 웹 대시보드, 구조화 연결 지도, 칼럼 & 관리자 CMS
- [x] Task 9: Astro + React + Tailwind 웹 셸, 라이트/다크 테마, D1 텍스트 로더 & 비침해 광고 슬롯 구축
- [x] Task 10: 홈 대시보드 — 좌측 시그니처 섹터 도넛 차트 & 우측 통합 피드(브리핑+칼럼) 구현
- [x] Task 11: 브리핑·기업 상세 페이지 및 TradingView 무료 RSI 차트·지표 위젯 연동
- **Checkpoint 2A:** 홈 도넛↔통합 피드 건수 100% 일치 및 미국·한국 종목 TradingView RSI 위젯 렌더링 확인 완료
- [x] Task 12: 구조화 방향 흐름도 기반 '기업 연결 지도' 탭(`/map`) 및 근거 드로어 구현
- [x] Task 13: '칼럼(블로그)' 아카이브(`/columns`) 및 XSS 안전 마크다운 상세(`/columns/[slug]`) 구현
- **Checkpoint 2B:** 공개 3개 탭 및 모든 상세 페이지의 PC·모바일 반응형·라이트/다크 모드 검증 완료
- [x] Task 14: 관리자 인증 미들웨어(Cloudflare Access + 로컬 개발 모드) 및 초안 검토함(`/admin/drafts`) 구현
- [x] Task 15: 관리자 칼럼 마크다운 에디터(`/admin/columns`) 및 R2 이미지 업로드 API(용량 가드) 구현
- [x] Task 16: 관리자 연결 지도 편집기(`/admin/map`) 및 전체 탭 텍스트·섹터명·광고 CMS(`/admin/texts`) 구현
- [x] Task 17: 통합 테스트(Vitest API/CMS) 및 Playwright E2E 스모크 검증
- **Checkpoint 2C (Phase 2 게이트):** 로컬 단위 테스트·린트·빌드·Playwright E2E(Desktop+Mobile) 통과 완료 *(사용자 최종 시연 확인 후 실배포 진행)*

### Phase 3: Cloudflare 0원 실배포 & GitHub Actions 자동화
- [x] Task 18: GitHub Actions용 인증 수집 엔드포인트(`/api/ingest/drafts`) 및 Cloudflare Cache Purge 자동화 구현
- [x] Task 19: GitHub Actions 일일 수집(07:00·21:00 KST) 및 주간 상장사 동기화 워크플로우 작성
- [x] Task 20: `wrangler.toml` 프로덕션 설정 및 Cloudflare 배포·도메인·Access·R2·Cache Rules·AdSense 가이드 작성
- [ ] Task 21: 프로덕션 실배포 스모크 테스트 *(스크립트 `scripts/smoke-prod.mjs` 작성 완료; 사용자 Cloudflare·커스텀 도메인 실배포 및 Secrets 등록 후 실행 대기)*
- **Checkpoint 3 (출시 완료 — 사용자 실배포 대기):** 프로덕션 배포·도메인 연결·GitHub Actions 실초안 적재 확인 대기

---

## Risks and Mitigations

| 리스크 | 영향도 | 대응 전략 |
|---|---|---|
| **RSS 언론사 봇 차단·페이월로 본문 추출 실패** | 높음 | `robots.txt` 미허용·403·페이월 감지 시 즉시 에러 대신 RSS 요약 + SEC EDGAR/OpenDART 공시 원문 기반으로 안전 폴백. 소스 다변화(미국 4개+ / 한국 3개+). |
| **Gemini 무료 티어 일일 할당량(RPD) 초과 또는 응답 지연** | 높음 | 2단계 1차 거름망을 규칙 기반 사전 필터 + 경량 배치 호출로 묶어 호출 횟수 최소화(일 20~40회 이내). 429/할당량 소진 시 Cloudflare Workers AI(무료 10,000 Neurons/일)로 자동 폴백. |
| **Cloudflare Free Workers 10ms CPU 초과** | 높음 | Astro 경량 SSR + 단순 인덱스 SQL 쿼리만 수행하고, 무거운 수집·AI 배치는 GitHub Actions로 완전 분리. 공개 경로는 Zone Cache Rules로 엣지 캐싱해 Functions 호출 자체를 최소화. |
| **OpenDART·SEC 상장사명↔뉴스 기업명 매칭 누락** | 중간 | `companies` 마스터에 한국어명·영문명·대표 별칭(예: 하이닉스→SK하이닉스, 삼전→삼성전자, MSFT→Microsoft) 정규화 테이블을 두고, AI 출력에 공식 티커를 함께 요구한 뒤 마스터와 교차 검증. |
| **R2 무료 10GB 초과로 인한 의도치 않은 과금** | 중간 | 칼럼 이미지 업로드 API에서 파일 타입(PNG/JPG/WebP)과 크기(장당 최대 2MB)를 강제하고, 관리자 화면에 현재 업로드 총량 표시 및 Cloudflare Billing Alert 설정 안내 포함. |
| **TradingView 위젯 내 'Buy/Sell' 문구 오해** | 낮음 | 기본 노출은 순수 **RSI(14) 포함 캔들 차트 위젯**으로 두고, 기술적 분석 요약 게이지는 "외부 지표 참고용(TradingView)" 안내 문구와 함께 접이식 보조 패널로 제공. |

---

## Parallelization Opportunities
- **순차 필수:** Task 1 → 2 → 3 → 4 (공유 계약·스키마·마스터 DB), Task 5 → 6 → 7 → 8 (파이프라인 단계 체인), Task 9 → 10 (웹 셸 → 홈 대시보드).
- **병렬 가능:** Phase 2 진입 후 Task 11(상세·TradingView), Task 12(구조화 연결 지도), Task 13(칼럼 아카이브)는 Task 9·10 완료 후 병렬 구현 가능. 관리자 기능 Task 15(칼럼 에디터)와 Task 16(지도·텍스트 CMS)도 Task 14(관리자 인증·셸) 완료 후 병렬 구현 가능.
