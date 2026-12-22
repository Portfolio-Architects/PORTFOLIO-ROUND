# 라운드 4대 기술 약점 최소 정비 확정 의도 (Statement of Intent)

- **작성일:** 2026-12-22
- **대상 서비스:** 라운드 (`https://roundfolio.net/`)
- **상태:** 확정 및 구현 착수

## 1. 목표 (Outcome)

애드센스 1차 심사·검색 크롤링·일상 발행에 직접 걸리는 4가지 기술 약점을 최소 변경으로 한 번에 정리해, 이후 코드 동결 상태에서 콘텐츠 운영과 네이버 검색 입구 실험에만 집중할 수 있는 안정적 기반을 만든다.

## 2. 대상 사용자 (User)

- **검색 봇·일반 독자:** 엣지 캐시(`HIT`) 기반 빠른 TTFB와 불필요한 원문 중복이 제거된 가벼운 브리핑 HTML을 경험한다.
- **1인 운영자:** 기존 무리로드 인라인 편집 UX(`Ctrl+Shift+E`·5연타)를 유지하면서, 조용한 외부 데이터 장애를 조기에 감지하고, 동결된 기능 때문에 CI가 불필요하게 깨지는 마찰을 없앤다.

## 3. 왜 지금인가 (Why Now)

- 애드센스 숙성 창(`2027-01-05..2027-01-12`)과 주 2~3편 발행 루틴 직전에 실서버 전 경로가 Cloudflare `DYNAMIC`(TTFB 700~975ms)으로 동작 중이었다.
- `briefings/[slug].astro`가 비로그인 일반 방문자 HTML에도 `bodyMarkdown` 전체를 `BriefingInlineEditor` props로 중복 직렬화하고 있었다.
- `sector-flow`·`sector-valuation`이 비공식 외부 소스에 의존함에도 스냅샷 지연·PER 누락을 알리는 프로브 감지가 없었다.
- `editorial/app-engineering-budgets.json`의 번들 여유가 0.1~0.4KB뿐이고 `maxInvestorLifeReportAgeDays: 14`가 걸려 있어, 동결한 `/investor-life` 때문에 약 2주 뒤 CI가 자동 감점·실패할 예정이었다.

## 4. 성공 기준 (Success)

1. **엣지 캐싱(TTFB 개선):** `roundfolio.net` Cloudflare Zone Cache Rule을 적용해 공개 GET 페이지는 엣지 캐시(`cf-cache-status: HIT`, 공개 브리핑 TTL 5분 통일)로 서빙하고, `round_editor_session` 쿠키·`?edit=1`·편집/수집/시뮬/랭킹/차트 API는 캐시를 우회한다.
2. **브리핑 HTML 이중 전송 제거(UX 유지):** 비로그인 방문자의 `/briefings/[slug]` HTML에서 `bodyMarkdown` 등 편집 원문 props 직렬화를 제거한다. 단축키(`Ctrl+Shift+E`)·5연타 시 리로드 없이 로그인 모달을 띄우고, 인증 성공 후 `GET /api/editor/briefing?slug=...&includeBriefing=1`으로 편집용 원문을 조회한다.
3. **외부 데이터 최소 방어:** `sector-flow`·`sector-valuation` 수집 구조는 유지하고, `scripts/smoke-prod.mjs`와 `scripts/app-rsi` 라이브 프로브에 스냅샷 신선도(`fetchedAt` 24시간 초과/`stale`)·9개 섹터·Forward/Trailing PER 누락 경고를 추가한다.
4. **예산선·CI·배포 마찰 정리:** `editorial/app-engineering-budgets.json`의 번들 상한을 현재 대비 약 10% 여유 안전망으로 재설정(래칫 중단)하고, 동결된 `investor-life` 리포트의 14일 만료 감점을 해제한다. 배포는 현 `deploy_hook`을 유지하며 필요 시 Path 1(`CLOUDFLARE_API_TOKEN`) 전환 절차를 문서화한다.

## 5. 제약 조건 (Constraints)

- Cloudflare 무료 티어(월 0원) 유지, 신규 D1 마이그레이션 추가 금지.
- 초안(`draft`)·인증된 에디터 세션·`?edit=1` 응답은 `no-store` 및 캐시 우회를 보장해 엣지 캐시에 절대 유출되지 않는다.
- `npm run lint`, `npm run typecheck`, `npm run build`, `npm test` 전체 통과.

## 6. 제외 범위 (Out of Scope)

- 글 저장·발행 시 Cloudflare Cache Purge API 연동 및 신규 Pages 환경변수 추가
- GitHub Actions 기반 외부 시장 데이터 별도 백업 수집기 구축 또는 유료 시세 API 도입
- `/investor-life` 코드 분리·리팩터링 및 `/map`·`/columns`·`/companies` 조기 공개
- Cloudflare Pages Git 웹훅 재구성 및 `.github/workflows/deploy-pages.yml` 구조 변경
