# Cloudflare 월 0원 프로덕션 배포 & 운영 가이드

이 문서는 **2차 연쇄 효과 주식 브리핑 & 연결 지도 서비스(`이차레이더`)**를 개인 도메인 + Cloudflare 무료 티어(Pages · D1 · R2 · Access · Zone Cache Rules) + GitHub Actions 조합으로 **월 이용료 0원**으로 배포하고, 추후 Google AdSense까지 활성화하는 전체 절차를 정리합니다.

---

## 0. 사전 준비물 체크리스트

1. **개인 도메인** (Cloudflare Registrar / Namecheap / 가비아 등) → Cloudflare DNS(Zone)에 네임서버 연결
2. **Cloudflare 계정** (R2 무료 10GB 활성화용 결제 카드 등록 — 무료 한도 내 0원)
3. **GitHub 저장소** (본 모노레포 푸시)
4. **무료 외부 API 키 3종**
   - `GEMINI_API_KEY`: [Google AI Studio](https://aistudio.google.com/) 무료 티어
   - `OPENDART_API_KEY`: [OpenDART](https://opendart.fss.or.kr/) 무료 인증키
   - `FINNHUB_API_KEY`: [Finnhub](https://finnhub.io/) 무료 API 키
   - *(선택 폴백)* `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_WORKERS_AI_TOKEN`: Cloudflare Workers AI (일 10,000 Neurons 무료)

---

## 1. Cloudflare D1 데이터베이스 생성 및 원격 마이그레이션

```bash
cd apps/web

# 1) 프로덕션 D1 데이터베이스 생성
npx wrangler d1 create second-order-db
```

출력된 `database_id`를 `apps/web/wrangler.toml`의 `[env.production]` 블록 `REPLACE_WITH_PRODUCTION_D1_DATABASE_ID` 자리에 입력합니다.

```bash
# 2) 프로덕션 D1에 스키마 + 8개 고정 섹터·기본 site_texts·핵심 마스터 적용
#    (참고: seeds/seed-local.sql은 migrations/ 밖에 분리되어 있어 데모 글이 프로덕션에 섞이지 않습니다)
npx wrangler d1 migrations apply second-order-db --remote
```

---

## 2. Cloudflare R2 버킷 생성, 퍼블릭 도메인 연결 & 과금 알림(Billing Alert)

1. Cloudflare Dashboard → **R2 Object Storage** → **Create bucket** → 이름: `second-order-media`
2. 버킷 설정 → **Settings** → **Public access (Custom Domains)** → `media.your-domain.com` 연결
3. **무료 10GB 한도 초과 방지 설정:**
   - 코드 레벨에서 `/api/admin/upload`는 PNG/JPG/WebP + 매직바이트 검사 + **장당 최대 2MB** 제한을 강제합니다.
   - Cloudflare Dashboard → **Manage Account** → **Notifications** → **Billing** → **Usage Based Billing** 알림 생성 (R2 Storage 8GB 도달 시 이메일 알림 권장).

---

## 3. Cloudflare Pages 프로젝트 연결 및 바인딩 설정

1. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → 본 저장소 선택
2. 빌드 설정:
   - **Root directory:** `/` (모노레포 루트)
   - **Build command:** `npm run build`
   - **Build output directory:** `apps/web/dist`
   - **Node.js 버전 환경변수:** `NODE_VERSION = 22`
3. **Settings → Functions → Bindings** (Production):
   - **D1 database binding:** Variable name `DB` → `second-order-db`
   - **R2 bucket binding:** Variable name `MEDIA_BUCKET` → `second-order-media`
4. **Settings → Environment variables (Production):**

| 변수명 | 구분 | 예시 / 설명 |
|---|---|---|
| `PUBLIC_SITE_URL` | Plaintext | `https://your-domain.com` |
| `R2_PUBLIC_BASE_URL` | Plaintext | `https://media.your-domain.com` |
| `ADMIN_DEV_BYPASS` | Plaintext | **`false`** (프로덕션에서 절대 `true` 금지!) |
| `CF_ACCESS_TEAM_DOMAIN` | Plaintext | `your-team.cloudflareaccess.com` |
| `CF_ACCESS_AUD` | Secret | Cloudflare Access 앱 생성 시 발급되는 Application Audience (AUD) 태그 |
| `INGEST_API_TOKEN` | Secret | 32바이트 이상 랜덤 문자열 (`openssl rand -hex 32`) |
| `CLOUDFLARE_ZONE_ID` | Plaintext | 도메인 Zone Overview 우측 하단 Zone ID |
| `CLOUDFLARE_CACHE_PURGE_TOKEN` | Secret | Cloudflare API Token (**Zone → Cache Purge → Purge** 권한만 최소 부여) |

5. **Custom domains** 탭에서 `your-domain.com` (및 선택적으로 `www.your-domain.com`)을 Pages 프로젝트에 연결합니다.

---

## 4. Cloudflare Access (Zero Trust)로 `/admin*` 보호 (무료 플랜)

1. Cloudflare Zero Trust Dashboard (`one.dash.cloudflare.com`) → **Access** → **Applications** → **Add an application** → **Self-hosted**
2. Application 설정:
   - **Application name:** `Second-Order Stock Radar Admin`
   - **Public Hostname:** `your-domain.com`, Path: `admin*`
   - *(권장)* 별도 Path `api/admin*`도 동일 앱에 추가 (또는 두 번째 Self-hosted 앱으로 동일 이메일 정책 적용)
3. **Policies:**
   - Action: `Allow`
   - Include → **Emails:** 운영자 본인 이메일 주소만 추가 (One-time PIN 또는 Google 로그인)
4. 생성 후 표시되는 **Application Audience (AUD) Tag**를 복사해 Pages 환경변수 `CF_ACCESS_AUD`에 등록하고, 팀 도메인(`*.cloudflareaccess.com`)을 `CF_ACCESS_TEAM_DOMAIN`에 등록합니다.
5. 본 앱의 `src/middleware.ts`는 Cloudflare Access가 주입하는 `Cf-Access-Jwt-Assertion` JWT의 RS256 서명·`aud`·`iss`·`exp`를 이중 검증합니다.

---

## 5. Cloudflare Zone Cache Rules (월 0원 엣지 캐싱 & TTFB 최적화)

Pages Functions 무료 플랜(일 10만 호출, 요청당 10ms CPU)을 보호하고 공개 페이지 TTFB를 낮추기 위해, 공개 GET 페이지를 엣지에서 캐싱하되 에디터 세션·초안·동적 API는 확실히 우회합니다.

1. Cloudflare Dashboard(또는 Cloudflare API `http_request_cache_settings` ruleset) → `roundfolio.net` Zone → **Caching → Cache Rules**:
2. **Rule 1 — 에디터·동적 API 캐시 우회 (`Bypass Editor, Auth Cookie & Dynamic APIs`):**
   - Expression:
     ```
     (http.cookie contains "round_editor_session=") or (http.request.uri.query contains "edit=") or starts_with(http.request.uri.path, "/api/editor") or starts_with(http.request.uri.path, "/api/ingest") or starts_with(http.request.uri.path, "/api/investor-life") or starts_with(http.request.uri.path, "/api/tools/ranking") or starts_with(http.request.uri.path, "/api/stock-chart") or starts_with(http.request.uri.path, "/api/media")
     ```
   - **Cache eligibility:** Bypass cache (`cache: false`)
3. **Rule 2 — 공개 페이지·피드·시세 API 엣지 캐싱 (`Cache Public Round Pages & Feeds`):**
   - Expression:
     ```
     (http.request.method eq "GET") and not (http.cookie contains "round_editor_session=") and not (http.request.uri.query contains "edit=") and not starts_with(http.request.uri.path, "/api/editor") and not starts_with(http.request.uri.path, "/api/ingest") and not starts_with(http.request.uri.path, "/api/investor-life") and not starts_with(http.request.uri.path, "/api/tools/ranking") and not starts_with(http.request.uri.path, "/api/stock-chart") and not starts_with(http.request.uri.path, "/api/media")
     ```
   - **Cache eligibility:** Eligible for cache (`cache: true`)
   - **Edge TTL:** `respect_origin` (앱의 `CDN-Cache-Control` 존중: 공개 페이지·브리핑 5분, `no-store` 응답은 자동 미캐시)
   - **Browser TTL:** `respect_origin`
4. 로그인된 운영자는 `round_editor_session` 쿠키로 Rule 1을 타므로 수정·발행 직후 화면이 즉시 반영되며, 일반 방문자는 3~5분 TTL 경과 후 자연 갱신됩니다(별도 Cache Purge 토큰 불필요).

### deploy-pages.yml Path 1 (자동 배포 완료 검증) 전환 안내 (선택)

현재 `main` 푸시 배포는 `.github/workflows/deploy-pages.yml`의 **Path 2 (`CF_PAGES_DEPLOY_HOOK_URL`)**로 동작하며, 배포 트리거만 수행하고 완료 대기 없이 종료됩니다. GitHub Actions에서 배포 완료 대기·실패 로그 출력·실서버 200 검증까지 자동화하려면 아래 3단계로 Path 1에 전환할 수 있습니다(코드 변경 없음).

1. Cloudflare Dashboard → **My Profile → API Tokens → Create Token**에서 권한을 **`Account → Cloudflare Pages → Edit`**(단일 권한)으로 발급합니다.
2. GitHub 저장소 → **Settings → Secrets and variables → Actions → Repository secrets**에 아래 2개를 등록합니다.
   - `CLOUDFLARE_ACCOUNT_ID`: Cloudflare 계정 ID
   - `CLOUDFLARE_API_TOKEN`: 위에서 발급한 토큰
3. 다음 `main` 푸시부터 `deploy-pages.yml`이 자동으로 Path 1을 우선 사용해 배포 완료(최대 5분 폴링)·실패 시 최근 40줄 로그 출력·`https://roundfolio.net/` HTTP 200 검증까지 완료합니다.

---

## 6. GitHub Actions Secrets 등록 및 자동 수집·자동 배포 가동

GitHub 저장소 → **Settings → Secrets and variables → Actions → Repository secrets**에 아래 시크릿을 등록합니다. (워크플로우 `.github/workflows/daily-pipeline.yml`, `.github/workflows/sync-companies.yml`, `.github/workflows/deploy-pages.yml`과 100% 일치)

| Secret 이름 | 설명 |
|---|---|
| `GEMINI_API_KEY` | Google AI Studio 무료 티어 키 |
| `OPENDART_API_KEY` | OpenDART 무료 인증키 |
| `FINNHUB_API_KEY` | Finnhub 무료 API 키 |
| `SEC_USER_AGENT` | 예: `SecondOrderRadar/1.0 (you@your-domain.com)` |
| `INGEST_API_TOKEN` | Cloudflare Pages에 설정한 것과 동일한 Bearer 토큰 |
| `PROD_SITE_URL` | `https://your-domain.com` (끝 슬래시 제외) |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 계정 ID (Workers AI 폴백 및 Pages 자동 배포 검증 공용) |
| `CLOUDFLARE_API_TOKEN` | *(자동 배포 권장)* `Account → Cloudflare Pages → Edit` 권한 토큰 — 등록 시 `main` 푸시마다 중복 빌드 방지·배포 완료 대기·실패 로그 출력·실서버 200 확인까지 자동 수행 |
| `CF_PAGES_DEPLOY_HOOK_URL` | *(자동 배포 간편 대안)* Cloudflare Pages → `Settings → Builds & deployments → Deploy hooks`에서 `main`용 훅 URL 생성 후 등록 (`CLOUDFLARE_API_TOKEN` 없이 단일 시크릿으로 배포 트리거 가능) |
| `CLOUDFLARE_WORKERS_AI_TOKEN` | *(선택)* Workers AI 폴백용 API 토큰 |

### 최초 1회 실행 순서
1. GitHub Actions → **Weekly US & KR Company Master Sync** → **Run workflow** (`dry_run: false`) → 미국 SEC + 한국 OpenDART 전체 상장사 마스터 적재
2. GitHub Actions → **Daily 2nd-Order Stock Radar Pipeline** → **Run workflow** (`dry_run: true`로 먼저 요약 확인 후 `dry_run: false` 실행)
3. `https://your-domain.com/admin/drafts`에 접속해 오늘자 AI 초안을 검토·수정 후 **발행** 버튼 클릭

---

## 7. Google AdSense 승인 및 비침해 광고 활성화

1. **승인 전 준비 (품질 기준):**
   - 사람 검수를 거친 2차 브리핑 15건 이상 + 운영자 직접 작성 에디터 칼럼 5건 이상 발행
   - 푸터 면책 문구와 원문 출처 링크가 모든 페이지에 정상 노출되는지 확인
2. **승인 전에는 광고 숨김 유지:**
   - `/admin/texts` → **광고 슬롯 & 애드센스** 탭에서 `광고 슬롯 활성화`를 꺼두면 빈 박스나 레이아웃 밀림 없이 완전 숨김 상태를 유지합니다.
3. **승인 후 1분 활성화:**
   - `/admin/texts` → **광고 슬롯 & 애드센스** 탭에서:
     - `Google AdSense Publisher ID`: `ca-pub-xxxxxxxxxxxxxxxx` 입력
     - `피드 인라인 광고 슬롯 ID`: 숫자 슬롯 ID 입력
     - `상세 페이지 하단 광고 슬롯 ID`: 숫자 슬롯 ID 입력
     - `광고 슬롯 활성화` 체크 후 저장 → 캐시 자동 퍼지 및 즉시 노출

---

## 8. 프로덕션 실배포 스모크 테스트 실행

배포 완료 후 로컬 터미널에서 아래 스크립트로 핵심 보안·캐시·상세 라우트를 일괄 점검합니다.

```bash
node scripts/smoke-prod.mjs --url https://your-domain.com
```
