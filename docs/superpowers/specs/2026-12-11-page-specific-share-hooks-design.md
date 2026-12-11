# 라운드 4개 페이지별 고유 공유 유인 상세 설계 스펙

- **작성일:** 2026-12-11
- **연계 의도 문서:** `docs/intent/page-specific-share-hooks.md`

## 1. 아키텍처 개요 (Zero-CPU Static OG + SSR Dynamic Meta + Client Canvas Cards)

Cloudflare Pages 무료 티어 Worker(10ms CPU 제한)에서 한글 SVG→PNG 런타임 렌더링 시 발생하는 CPU 초과(`Error 1102`)를 피하면서 카카오톡(`kakaotalk-scrap`), 메타·스레드(`facebookexternalhit`)의 래스터 PNG 요구사항을 100% 충족하기 위해 2단 하이브리드 구조를 채택한다.

1. **정적 OG PNG 44종 (`apps/web/public/og/**/*.png`, `1200×630`):**
   - `npm run og:generate`(`scripts/generate-og-assets.mjs`)가 Playwright Chromium으로 라운드 편집 디자인의 44종 PNG를 사전 생성한다.
   - 기본·허브 6종(`home`, `investor-life`, `tools`, `tools-us-stock-tax`, `tools-tax-saving-accounts`, `research`)
   - 홈 섹터 리더 9종(`home-sector-{xlk|xlv|xlf|xle|xli|xly|xlu|xlc|xlb}.png`, `SECTOR_FLOW_SPECS` 1:1 일치)
   - 투자 인생 삶의 축 10종(`life/{lifeAxis}.png`, `LIFE_AXIS_IDS` 1:1 일치)
   - 계산기 등급 성적표 10종(`tools/us-stock-tax-{s|a|b|c|d}.png`, `tools/tax-saving-accounts-{s|a|b|c|d}.png`)
   - 리서치 섹터 카드 9종(`research-{sectorCode}.png`, `SECTOR_CODES` 1:1 일치)
   - `apps/web/public/_headers`에서 `/og/*`에 `Cache-Control: public, max-age=604800, stale-while-revalidate=86400` 및 `Content-Type: image/png`를 지정한다.
2. **SSR 동적 메타 (`apps/web/src/lib/share/og-meta.ts` + `OpenGraphHead.astro`):**
   - `<link rel="canonical">`은 항상 파라미터가 없는 깨끗한 기본 경로를 유지해 검색엔진 중복 색인을 막는다.
   - `<meta property="og:url">`은 유효한 공유 파라미터가 있을 때만 정규화된 공유 URL을 출력해 SNS 스크래퍼가 상태별 미리보기를 읽도록 분리한다.
   - `<meta property="og:image">`와 `twitter:image`는 항상 `https://` 절대 URL을 출력하며 내부 정적 OG에는 `1200×630`, `image/png` 메타를 함께 제공한다.
3. **브라우저 `<canvas>` 고해상도 공유 카드 (클릭 시 동적 `import()`):**
   - 투자 인생 (`1200×630`), 계산기 성적표 (`1080×1080`), 리서치 요약 카드 (`1080×1350`, 4:5), 홈 섹터 흐름 카드 (`1080×1080`) 모두 브라우저에서 생성해 서버 CPU 비용이 0ms다.
   - 모바일 환경에서는 `navigator.share` / `navigator.canShare({ files })`를 우선 호출하고, 데스크톱·미지원 환경에서는 클립보드 복사 또는 PNG 다운로드로 안전 폴백한다.

## 2. 무상태 공유 URL 코덱 (`apps/web/src/lib/share/share-codec.ts`)

모든 공유 URL은 자유 텍스트 파라미터를 일절 허용하지 않으며, 허용 목록(allowlist) enum과 정수 범위로 엄격히 검증한다. 비정상·변조 파라미터는 `null`을 반환해 기본 페이지 상태로 안전 폴백한다.

| 페이지 | 공유 URL 형식 | 허용 파라미터 및 범위 | 비고 |
|---|---|---|---|
| 투자 인생 | `/investor-life?seed=&la=&wb=&fa=&nw=&tp=&er=` | `seed` `1..4294967295`, `la` 10개 축, `wb` 6개 자산구간, `fa` `1..150`, `nw` `-500000..50000000`, `tp` `1..99`, `er` 선택 5종 | 기존 `?seed=` 단독 링크 하위 호환 |
| 양도세 계산기 | `/tools/us-stock-tax?sh=1&g=&d=&st=&tp=` | `g` `S..D`, `d` `0..100`, `st` 5종 전략, `tp` 선택 `1..99` | 원화 원금·차익·세액 0% 포함 |
| 절세계좌 | `/tools/tax-saving-accounts?sh=1&g=&st=&adv=&y=&pr=&tp=` | `g` `S..D`, `st` 4종 전략, `adv` `-99..500`, `y` `3..30`, `pr` `sp500\|nasdaq100\|us_dividend`, `tp` 선택 `1..99` | 원화 월투자금·원금 0% 포함 |
| 리서치 글 | `/briefings/[slug]?sh=1` | `sh=1` | `coverImageUrl` 우선, 미설정 시 섹터 PNG 폴백 |
| 홈 섹터 흐름 | `/?sh=1&fp=1d\|1w\|1m` | `sh=1`, `fp` `1d\|1w\|1m` | D1 `sector-flow` 캐시 1위 섹터 OG 자동 매핑 |

## 3. 페이지별 UX 규약

1. **`/investor-life`**: 유효한 도전장 링크 진입 시 `createBirthPreview(seed)`로 출생 조건을 SSR 재현하고, 출생 카드 상단에 얇은 수평선 스타일 `InvestorLifeChallengeBanner`를 노출한다. 동일 시드 완주 시 에필로그 카드 내에 `친구 기록 vs 내 기록` 2열 비교표(`InvestorLifeChallengeComparison`)와 `맞도전장 공유하기` 버튼을 표시한다.
2. **`/tools/us-stock-tax` & `/tools/tax-saving-accounts`**: 공유 링크 진입 시 상단에 닫을 수 있는 수평선 비교 바(`ToolSharedBenchmarkBanner`)로 공유 성적표와 내 현재 계산 결과를 실시간 대조한다. `절세계좌 시뮬레이터`는 3개 급여 구간 랭킹 스냅샷을 SSR 단일 D1 쿼리로 사전 로딩해 구간 전환 시 추가 네트워크 요청 없이 `ToolResultPanel`을 갱신한다. 로컬 PNG 저장 시에만 선택 스위치(`예상 절세액/세후 격차 함께 표시`, 기본 OFF)를 제공하며 공유 URL·OG·기본 텍스트에는 원화 금액을 영구 배제한다.
3. **`/briefings/[slug]`**: 본문·핵심요약 직후 모바일·데스크톱 공용 `BriefingShareBar`를 배치해 4:5 요약 카드 PNG 생성과 `?sh=1` 링크 복사를 제공한다. 상단 및 데스크톱 목차의 기존 `링크 복사` 버튼도 `?sh=1` URL 복사와 GA4 `share` 이벤트를 함께 연동한다.
4. **`/` (홈)**: `SignatureDonut` 하단에 1줄 수평선 `SectorFlowShareBar`를 배치해 9개 섹터 수익률 순위 1:1 카드 PNG 생성과 현재 기간(`1d|1w|1m`) 링크 복사를 제공한다.

## 4. GA4 3단계 전환 퍼널 (`apps/web/src/lib/analytics-events.ts`)

- **Outbound (`share`)**: `method`를 `copy_text | copy_link | download_png | native_share | native_share_image` 5종으로 확장하고, `content_type` 4종(`investor_life`, `tool_result`, `briefing_summary`, `home_sector_flow`)을 지원한다. 사용자 공유 취소(`AbortError`)는 발화하지 않는다.
- **Inbound (`share_landing`)**: 공유 URL 유입 시 페이지당 1회 발화(`surface`, `share_kind`, `shared_ref_id`).
- **Conversion (`share_engage`)**: 공유 유입 세션에서 핵심 행동 도달 시 1회 발화(`start_challenge`, `complete_challenge` + `challenge_outcome`, 계산기 첫 조작, 리서치 50% 스크롤/관련 링크 클릭, 홈 섹터 선택/기간 전환/콘텐츠 클릭). 기존 `life_play_start`, `life_complete`, `tool_first_interact`에도 선택 필드로 연계한다.
