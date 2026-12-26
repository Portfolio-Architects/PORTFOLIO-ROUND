# 라운드(Round) 데스크톱·모바일 UI/UX 고도화 설계 스펙

- **작성일:** 2026-12-25
- **기준 전략 문서:** `docs/superpowers/specs/2026-12-25-round-dau100-dual-engine-design.md`, `docs/intent/ui-hairline-design.md`
- **대상 서비스:** `https://roundfolio.net` (`apps/web`, Astro 5 + React 19 + Tailwind CSS v4)
- **작업 브랜치:** `feat/ui-ux-desktop-mobile-upgrade`
- **상태:** 확정 및 구현 진행

---

## 1. 목적 및 핵심 원칙

1. **이원화 전략의 화면 구현:** 홈(`/`) 첫 화면(Above the Fold)을 **실전 절세·자산관리 계산기 허브(엔진 A)** 중심으로 전진 배치하고, 미국 섹터 자금 흐름 보드와 리서치 노트(엔진 B)는 정돈된 독립 흐름으로 분리한다.
2. **웜 헤어라인 정체성 유지 + 유틸리티 위계 강화:** 라이트 `#f4f2eb` / 다크 `#141312` 캔버스, 3단계 웜 스톤 헤어라인(`--border-hairline`, `--border-strong`, `--border-ink`), 3서체(`Noto Serif KR`, `Pretendard`, `JetBrains Mono`), 무그림자(`box-shadow: none`), 무글래스모피즘(`backdrop-blur` 금지), 무AI 슬롭 콜아웃, 무`rounded-2xl` 규약을 엄격히 유지한다.
3. **동결 영역 및 품질 예산 준수:**
   - `/investor-life` 페이지 및 하위 자산·`[data-il-page-wrap]` 토큰은 일절 수정하지 않는다.
   - `editorial/app-engineering-budgets.json` 예산(`CSS <= 28KB gzip`, `JS <= 460KB gzip`, `single chunk <= 90KB`, `app-rsi >= 97`, 억제 주석 0건, Astro 힌트 0건, 파일당 800줄 상한 준수)을 지킨다.
   - `apps/web/src/layouts/BaseLayout.astro`, `briefings/[slug].astro`, `BriefingTocSidebar.astro` 등의 모든 장식용 `<svg>`에는 `aria-hidden="true"`를 필수 지정한다.
   - 모든 `<button>`에는 명시적 `type`을, 모든 `target="_blank"`에는 `rel="noopener noreferrer"`를 지정하며, 한글 텍스트에 `font-mono` / `font-mono-num`을 쓰지 않는다.

---

## 2. 전역 셸 (Global Chrome — Desktop & Mobile)

### 2.1 내비게이션 순서 및 데스크톱 컨테이너 통일
- **전역 탭 순서 재정렬:** 상단 바, 모바일 하단 탭바, 푸터 모두 **`[라운드 홈 · 계산기 · 리서치 · 투자 인생]`** (`home`, `tools`, `research`, `life`) 순으로 통일한다.
- **데스크톱 본문 최대 너비 통일:** 기존 `1920px`(홈) / `1200px`(리서치) / `1080px`(계산기) 불일치를 해소해 `BaseLayout.astro`의 헤더·매스트헤드·메인·푸터 컨테이너를 **`max-w-[1400px]`** 단일 리듬으로 통일한다.
  - 글 상세(`[data-reading-sheet]`)는 내부 `max-w-[1080px]`(본문 `68ch` + 우측 TOC 레일)을 유지한다.
  - `/about`, `/privacy`는 `mx-auto max-w-[68ch]`로 중앙 정렬해 데스크톱 좌측 쏠림을 제거하고, `BriefingNotFoundView.astro`의 이중 하단 경계선을 정리한다.

### 2.2 매스트헤드 1줄 경량화 및 `MarketPulseStrip` 인라인 이동
- **시장 지표 스트립 위치 통일(데스크톱·모바일 공통):** `MarketPulseStrip.tsx`를 매스트헤드 우측 슬롯에서 분리해 홈(`/`)의 **미국 섹터 보드 바로 위 1줄 인라인 스트립**으로 배치한다.
  - 기존 모바일 `-mt-8` / `pr-[42px]` 음수 마진 트릭과 `max-w-[calc(100%-178px)]` 하드코딩을 제거한다.
  - 마퀴 일시정지 토글 시 현재 일시정지 상태를 시각적으로 인지할 수 있는 간결한 표시(`일시정지됨` 또는 재생/정지 상태 표시)를 제공한다.
- **모바일 sticky 매스트헤드 정리 (`< 1024px`):**
  - `로고 + 브랜드/섹션명(1줄 또는 자연스러운 2줄, 태블릿 24px 클리핑 제거) + 우측 유틸리티(검색 버튼 + 모바일 다크모드 토글 버튼)` 구조의 깔끔한 1줄 상단바로 정비한다.
  - 스크롤 중 두 차례 `getBoundingClientRect()`/`offsetHeight` 강제 리플로우를 유발하던 `data-compact` 측정 로직을 경량화하거나 제거해 스크롤 버벅임을 없앤다.
  - 모바일 읽기 진행 바(`#reading-progress-track`)에 `top-[env(safe-area-inset-top,0px)]`을 적용해 노치/다이나믹 아일랜드 겹침을 방지한다.
  - 모바일 검색 드로어는 외부 클릭 및 `Escape` 키로 닫히며, 입력창은 `text-[16px]`(`16px`)로 지정해 iOS Safari 자동 확대를 방지한다.

### 2.3 모바일 하단 탭바 및 수동 다크모드 지원
- **모바일 하단 4탭 바 (`< 1024px`):**
  - 상단에 `1px` 헤어라인 경계선(`border-t border-[var(--border-hairline)]`)을 두고, 각 탭(`홈 · 계산기 · 리서치 · 투자 인생`)에 얇은 `1.75px` 선화 아이콘(`aria-hidden="true"`) + 짧은 라벨을 배치한다.
  - 활성 탭은 `--ink-primary` 볼드 텍스트 + 상단 `2px` 코랄 바(또는 명확한 코랄 아이콘/인디케이터)로 한눈에 구분되게 한다. 최소 높이 `56px` + `env(safe-area-inset-bottom)` 유지.
- **모바일·데스크톱 공통 수동 다크모드:**
  - `< 1024px`에서도 `localStorage('sor-theme')`을 읽어 수동 전환 상태를 유지한다(저장값이 없으면 OS `prefers-color-scheme` 추종).
  - 데스크톱(`#theme-toggle-btn`)과 모바일(`#mobile-theme-toggle-btn`, 공통 `[data-theme-toggle]`) 모두 `aria-pressed` 상태를 동기화한다.
  - `global.css`에 `html[data-theme-switching='true'] *, html[data-theme-switching='true'] *::before, html[data-theme-switching='true'] *::after { transition: none !important; }`를 전역 추가해 테마 전환 시 요소별 시차 깜빡임을 제거한다.
- **터치 영역 표준:** 모바일 상단 검색/테마 버튼 최소 `40×40px`(권장 `44×44px`), 주요 인터랙티브 버튼·도움말·목차 링크 최소 `40~44px` 터치 영역 확보.

---

## 3. 홈(`/`) 정보구조 및 반응형 섹터 보드

### 3.1 위→아래 섹션 순서
1. **실전 계산기 허브 (Above the Fold 주역, `data-testid="home-tools-section"`):**
   - 3열 헤어라인 계산기 카드(`해외주식 양도소득세 계산기`, `연금저축 ISA 비교 계산기`, `배당소득세 건보료 계산기`) — 핵심 설명, 대표 기준/전략 1줄, 명확한 CTA.
   - 카드 하단에 **인기 시나리오 바로가기 1줄**(`data-testid="home-quick-scenarios"`): 클릭 시 조건 프리셋이 채워진 계산기 URL로 직행(예: `비과세 250만 원 매도 주수`, `부양가족 100만 원 기준`, `S&P500 월 50만 15년 비교`, `배당 2,000만 원 건보료`).
   - 우측 상단에 `계산기 전체 보기` 링크 배치.
2. **시장 지표 스트립 + 미국 섹터 자금 흐름 보드 (`data-testid="home-market-board"`):**
   - 보드 바로 위에 1줄 인라인 `MarketPulseStrip` 배치(데스크톱·모바일 공통).
   - **데스크톱 (`>= 1024px`):** 좌측 버블 맵 / 우측 9섹터 추세선 2열 구도(`max-w-[1400px]` 컨테이너 기준 `42fr : 58fr`). `1024px~1279px`에서도 좌측 컬럼과 우측 추세선 균형이 무너지지 않도록 버블/범례 레이아웃을 보정한다.
   - **모바일 (`< 1024px`):**
     - 상단에 **`[버블 맵 / 9섹터 추세선]`** 세그먼트 탭(`data-testid="market-board-mobile-tabs"`)을 배치해 한 번에 하나씩만 표시, 세로 길이를 절반으로 줄인다.
     - 버블 맵 뷰 하단에 컴팩트 **2열 섹터 칩 목록**(`data-testid="sector-flow-mobile-chips"`)을 노출해 모바일에서도 9개 섹터명·등락률을 9px SVG 글자에 의존하지 않고 바로 읽고 탭할 수 있게 한다.
     - 좁은 폰(`360~390px`)에서 3열로 과밀하던 통계 셀(`SignatureDonutSummary`, `SectorHoldingsSummary`)을 유연한 모바일 2열(또는 1+2열) 배치로 개선하고, 고정 `h-[72px] overflow-hidden`의 폰트 확대 클리핑 위험을 `min-h-[72px]`로 완화한다.
     - `SectorTrendChart`의 모바일 터치 크로스헤어를 재탭 또는 전용 해제 동작으로 초기화할 수 있게 하고, 호버 점 테두리 색을 `var(--surface-canvas)`로 일치시킨다.
     - `sector-drilldown-back` 및 기간/지표 탭 터치 영역을 `40px` 수준으로 키운다.
3. **최신 리서치 노트 피드 (`data-feed-section`):**
   - 리드 1건 + 2열 헤어라인 피드, 섹터 클릭 필터·더보기·`/research` 이동 링크 유지.
4. **투자 인생 컴팩트 띠 (`data-testid="home-investor-life-section"`):**
   - 하단 1줄 엔트리 유지.

---

## 4. 투자 계산기 (`/tools` 및 계산기 3종)

### 4.1 허브 격자 및 표면 위계 분리
- **`.round-hairline-grid-3` 반응형 개선:** 모바일 1열 → 태블릿(`768px~1023px`) 2열 → 데스크톱(`1024px+`) 3열로 전환해 태블릿 과밀을 해소한다(마지막 홀수 셀의 border 처리 포함).
- **입력 vs 결과 표면 대비 분리:**
  - 좌측 입력 워크스페이스: 밝은 종이 표면(`bg-[var(--surface-content)] border border-[var(--border-strong)] rounded-[6px]`).
  - 우측 결과 패널: 리세스드 표면(`.round-anchor-card`, `bg-[var(--surface-recessed)] border border-[var(--border-strong)] rounded-[6px]`).
- **게이지·순위 막대 트랙 대비 버그 수정:** `ToolResultPanel.tsx`의 순위 바 트랙과 `DividendTaxCalculator.tsx`의 2,000만 원·건보료 게이지 트랙이 부모 카드와 같은 `--surface-recessed` 색으로 사라지던 결함을 `bg-[var(--border-hairline)]`으로 수정한다.

### 4.2 데스크톱 Sticky 결과 + 모바일 하단 실시간 요약 바
- **데스크톱 (`>= 1024px`):** 계산기 3종(`UsStockTaxCalculator`, `TaxSavingAccountsCalculator`, `DividendTaxCalculator`) 모두 우측 결과 패널에 `lg:sticky lg:top-20`을 적용해 입력을 조정하는 동안 결과가 항상 시야에 고정되게 한다.
- **모바일 (`< 1024px`):** 공통 `ToolMobileStickyBar.tsx`를 추가해 하단 탭바 바로 위(`bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))]`)에 **실시간 핵심 결과 1줄 요약 바**를 띄운다.
  - 좌측: 핵심 지표 라벨 + 실시간 값(예: 양도세 `예상 양도세 165만 원 · D등급`, 절세계좌 `직투 대비 +2,140만 원 · S등급`, 배당세 `실효 총부담률 18.4%`).
  - 우측: `결과 보기` 버튼(클릭 시 결과 패널 `#tool-result-section`으로 부드럽게 스크롤).
  - `IntersectionObserver`로 실제 결과 패널이 뷰포트에 충분히 보일 때는 요약 바를 자동으로 숨겨 화면 중복을 없앤다.
- **입력·차트·공유 마감:**
  - `TOOL_NUMERIC_INPUT_CLASS` 및 `UsStockPrecisionFlow` 숫자 입력을 모바일 `text-[16px] sm:text-sm`으로 올려 iOS 자동 확대를 차단한다.
  - `ToolHelpToggleButton` 터치 영역 확대(시각 아이콘 크기 유지 + 히트 영역 40px 확보).
  - `TaxSavingStrategyGapChart.tsx`에 모바일 가독성 보정(최소폭 가로 스크롤 래퍼 또는 폰트 크기 상향)을 적용해 `5.8px` 축소 현상을 없앤다.
  - `DividendTaxCalculator.tsx`의 결과 패널·공유 버튼·템플릿 FAQ 타이포그래피를 다른 두 계산기와 동일 문법으로 통일한다.

---

## 5. 리서치 아카이브(`/research`) 및 글 상세(`/briefings/[slug]`)

### 5.1 리서치 아카이브 (`/research`)
- 주제 탭·`종목별` 탭·주요 종목 빠른 필터의 모바일 터치 높이(`min-h-[40px]`)와 여백을 여유 있게 정비한다.
- 필터/검색 적용 시 현재 적용된 조건과 원클릭 `초기화` 버튼이 모바일·데스크톱 모두에서 바로 보이도록 정리한다.
- 다크모드에서 커버 이미지 프레임(`bg-[#F9F8F6]`)이 눈부시게 튀지 않도록 절제된 테두리·배경 조화를 적용한다(인쇄 삽화 질감은 유지하되 로딩/빈 프레임 플래시 완화).

### 5.2 글 상세 (`/briefings/[slug]`)
- **데스크톱 (`>= 1024px`):**
  - `BriefingTocSidebar.astro`에 `lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto`를 추가해 항목이 많은 긴 글에서도 하단 목차와 링크 복사·요약 카드 버튼이 화면 밖으로 잘리지 않게 한다.
  - 본문 컬럼은 `68ch` 최적 읽기 폭을 유지한다(`.editorial-prose`의 `max-width: none` 무효화를 정리해 780px 과확장을 방지).
  - `article-reading-ux.ts` 인라인 편집 후 TOC 재초기화 시 `#related-reports`, `#related-stocks`, `quickToolBridge` 링크가 유실되지 않도록 보전한다.
- **모바일 (`< 1024px`):**
  - `.editorial-prose` 본문을 모바일(`< 768px`)에서 **`text-align: left`**로 전환해 한국어 `word-break: keep-all` + `justify` 조합의 자간 벌어짐을 해소한다.
  - 인라인 SVG 차트(`markdown-chart-render.ts`, `markdown-chart-extra.ts`, `global.css`)에 모바일 가로 스크롤 래퍼 + 최소폭(`min-width: 520px`) 및 스크롤 힌트를 적용해 `375px`에서 글자가 `5.6px`로 뭉개지지 않게 한다.
  - 4열 이상 넓은 표(`.editorial-table-wrap`)에 우측 스크롤 가능 페이드 힌트(CSS mask / 스크롤 상태 표시)를 추가한다.
  - 긴 글 스크롤 중(상단 접이식 목차가 뷰포트를 벗어난 뒤) 하단 탭바 바로 위에 콤팩트 **`목차 · 맨 위로` 바**(`data-testid="mobile-reading-bar"`)를 노출하고, `목차` 탭 시 현재 섹션이 표시된 슬라이드/인라인 목차 시트로 빠르게 이동할 수 있게 한다.
- **공통 결함 일괄 수정:**
  - `BriefingHeaderDeck.astro`와 `BriefingSupplementalSections.astro`의 `<summary>` 내부 중첩 `<a>`를 `<summary>` 밖 형제 행으로 분리해 HTML 표준 위반 및 모바일 오탭을 제거한다.
  - `markdown-chart-render.ts` 및 `markdown-chart-extra.ts`의 차트 숫자 마스크 배경을 `var(--surface-canvas)`로 일치시켜 다크/라이트 모드 사각 얼룩을 제거한다.
  - `ScenarioFlipCard.tsx`의 모바일 터치 크로스헤어 고정 현상을 해제 가능하게 수정하고 Y축 상하단 라벨 돌출을 정리한다.

---

## 6. 검증 기준

1. **자동 정적·단위·빌드 검증:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run rsi:app -- --offline --report` 모두 통과 (`app-rsi >= 97`, 예산 초과 0건).
2. **Playwright E2E (Desktop + Mobile):** 의도된 변경 사항(탭 순서, 모바일 테마 토글, 하단 탭바 선화 아이콘+1px 경계선, 홈 계산기 허브 전면 배치, 모바일 섹터 보드 탭 전환)을 반영해 `apps/web/e2e/public-flow.spec.ts`, `tools-flow.spec.ts`, `share-hooks-flow.spec.ts` 및 `layout-texts.test.ts`를 갱신하고 전 시나리오 통과(`360px`/`375px` 가로 넘침 `<= 1px` 포함).
3. **PR 핸드오프:** `feat/ui-ux-desktop-mobile-upgrade` 브랜치를 원격 푸시하고 GitHub PR 생성 (`main` 직접 푸시 및 원격 D1 쓰기 없음).
