# Spec: 투자 인생 시뮬레이션 몰입감 개편 (수채화 48장 + 하단 글라스 독 + 디오라마 지역·위기 연출)

- **작성일:** 2026-12-23
- **상태:** 승인 대기 (Draft for Review)
- **기반 의도:** `/grill-me` 합의 확정 (출생·엔딩 수채화 35장+ 도시·시대·엔딩 특화 + 데스크탑·모바일 전체화면 디오라마 및 하단 비주얼노벨형 글라스모피즘 독 + 디오라마 창밖 지역성 및 파산·자산 격차 연출)

---

## 1. Objective

`/investor-life`의 시각 몰입도를 가로막는 세 가지 구조적 문제를 한 번에 해소한다.

1. **출생·엔딩 수채화 부족 및 불일치 해소:** 현재 총 14장(출생 연도 6종, 엔딩 1종)에 불과해 출생 확률 81%를 차지하는 비서울 출생지(예: `1992년생 울산 남구`)에 서울 63빌딩이 뜨고, 파산 엔딩에도 평화로운 한강 노을 벤치가 노출되는 몰입 붕괴를 해결한다. 기존 14장을 유지·재배치하고 **신규 34장(총 48장)**을 추가해 26개 출생 도시 × 1900~2026년 전 구간과 파산 포함 11개 엔딩 유형을 정밀 매핑한다.
2. **전체화면 무대 + 하단 비주얼노벨형 글라스모피즘 독 도입:** 데스크탑의 좌우 분할 벽(`il-side-panel`)과 모바일의 상하 분리 경계를 없애고, 살아 움직이는 캐릭터 디오라마가 뷰포트 100%를 채운 상태에서 하단에 라운드 에디토리얼 톤의 반투명 글라스모피즘 독(데스크탑 가로 3열 카드, 모바일 하단 글라스 시트)이 자연스럽게 떠 있도록 개편한다.
3. **플레이 중 디오라마 지역성·자산 격차 보강:** 하단 글라스 독에 캐릭터가 가리지 않게 시야 프레임을 들어 올리고, 창밖 풍경이 현재 거주 권역(서울 / 해안·공단 광역시·수도권 / 지방 중소도시)과 파산 위기·자산 격차를 반영하도록 확장한다.

---

## 2. Tech Stack

- **Web Framework:** Astro 5 (`apps/web`) + React 19 Islands + Tailwind CSS v4 + CSS custom properties (`apps/web/src/styles/investor-life.css`)
- **Language:** TypeScript 5 (ESM `.js` relative imports)
- **Illustration Pipeline:** Nano Banana (`image-generator` subagent) + `sharp` (`0.34.5`, `libwebp 1.6.0`) → `960×420` WebP (`quality: 82`, `effort: 6`, 장당 35~95KB 목표)
- **Testing:** Vitest (`apps/web/tests/*.test.ts`) + Playwright (`apps/web/e2e/investor-life-flow.spec.ts`, desktop + mobile Chromium)

---

## 3. Commands

```powershell
# 신규 생성 이미지 일괄 960x420 WebP 변환 및 용량 검증 (구현 시 추가할 스크립트)
node scripts/convert-investor-life-plates.mjs

# 타입체크 및 린트
npm run lint
npm run typecheck

# 단위 테스트 (전체 / 삽화·디오라마 집중)
npm --workspace=apps/web exec -- vitest run tests/investor-life-scene-art.test.ts tests/investor-life-avatar-diorama.test.ts tests/investor-life-birth.test.ts
npm --workspace=apps/web run test
npm --workspace=packages/shared run test

# 프로덕션 빌드 및 Playwright E2E
npm run build
npm --workspace=apps/web exec -- playwright test e2e/investor-life-flow.spec.ts --reporter=list
```

---

## 4. Project Structure

```text
apps/web/
├── public/images/investor-life/     # 총 48장 WebP 수채화 (기존 14장 + 신규 34장, 960×420)
├── src/
│   ├── lib/investor-life/
│   │   ├── scene-art-birth.ts       # 출생 30종(시대×도시/지형) 메타·매핑 리졸버 (초기 번들 경량 유지)
│   │   ├── scene-art.ts             # 전체 48종 카탈로그 + 엔딩 11종 리졸버(endReason + lifeAxis)
│   │   ├── diorama-types.ts         # DioramaWindowRegion, DioramaFinancialMood 타입 확장
│   │   ├── avatar-diorama.ts        # currentRegion → windowRegion, 순자산/부채 → financialMood 파생
│   │   ├── diorama-sky-lighting.ts  # 권역별 창밖 스카이라인(서울 / 광역시·해안 / 지방) 분기
│   │   ├── diorama-country-themes.ts# spec.windowRegion 전달 및 창밖 렌더링 연동
│   │   └── diorama-svg-builder.ts   # 파산 위기(독촉 우편·이사 상자·어두운 조명) 및 부유층 연출 보강
│   ├── components/investor-life/
│   │   ├── InvestorLifeBirthStage.tsx    # resolveBirthPreviewSceneArt(year, rawCityName, region, adaptiveCityLabel) 연동
│   │   ├── InvestorLifeEpilogueStage.tsx # resolveEpilogueSceneArt({ birthYear, finalYear, endReason, lifeAxis, contextLabel }) 연동
│   │   ├── InvestorLifePlayingStage.tsx  # 전체화면 무대(absolute inset-0) + 하단 글라스 독 컨테이너
│   │   ├── InvestorLifeHubPanel.tsx      # 데스크탑 가로 3열 글라스 카드 + 컴팩트 헤더·시장 1줄
│   │   ├── InvestorLifeEventPanel.tsx    # 데스크탑 상단 내러티브 + 가로 3열 선택지 / 모바일 세로 글라스 시트
│   │   └── InvestorLifeTurnFeedback.tsx  # 글라스 독 톤에 맞춘 Result Beat & 피드백 바
│   └── styles/
│       └── investor-life.css        # 글라스모피즘 라이트/다크 토큰, --il-dock-reserve 시야 리프트, 반응형 브레이크포인트
├── tests/
│   ├── investor-life-scene-art.test.ts       # 48장 디스크·용량 검증 + 26도시×127년(3,302조합) 정합성 전수 테스트 + 11엔딩 테스트
│   └── investor-life-avatar-diorama.test.ts  # 권역별 창밖 스카이라인 & 파산위기/부유 무드 스냅샷·SVG 검증
└── e2e/
    └── investor-life-flow.spec.ts   # 전체화면 무대 + 하단 글라스 독 기하(캐릭터 비가림·오버플로0·모바일/데스크탑/다크모드) 검증
scripts/
└── convert-investor-life-plates.mjs # 생성 원본 PNG/JPG → 960×420 WebP 자동 크롭·변환 유틸리티
```

---

## 5. 상세 설계

### 5.1 수채화 일러스트 48장 전체 목록 및 매핑표

#### 화풍·품질 공통 기준 (기존 자산과 100% 일관)
- **비율 및 해상도:** `960×420` (와이드 파노라마 `16:7` 근사), WebP `35~95KB` (상한 `150KB`).
- **화풍:** 기존 `era-1956-industrial.webp` / `scene-epilogue-sunset.webp`와 동일한 **따뜻한 한지·크림 수채화지 위 세밀한 갈색 펜 선화 + 맑은 수채 담채(ink-and-watercolor architectural illustration)**, 텍스트·간판 글자·워터마크·인물 클로즈업 절대 배제, 가장자리 자연스러운 회화 구도.
- **캡션 규칙 (`AGENTS.md` 준수):** 장식 기호(`—`, `·`, `:`, 작은따옴표 강조) 금지, 담백한 일상 한국어 명사구 사용.

#### A. 출생 수채화 — 구시대 권역·지형 고증 (`1900~1974`, 기존 3장 + 신규 7장 = 10장)

현대 마천루·교량(광안대교, 마린시티, 송도, 엑스포 한빛탑 등)의 시대착오를 원천 차단하기 위해 `1900~1974` 출생은 **시대 × 지형 유형(서울 / 항구·임해공단 / 내륙 지방·초기공단)**으로 매핑한다.

| # | Asset ID | 상태 | 적용 연도 | 적용 도시 | 시각 묘사 핵심 |
|---|---|---|---|---|---|
| 1 | `era-1900-colonial` | 기존 | 1900~1944 | 서울 전 지역 | 개항·일제기 경성 한옥 골목과 전차 거리 |
| 2 | `birth-1900-port` | 신규 | 1900~1944 | 부산·인천·울산 | 개항기 부두 목조 창고, 기선·범선, 언덕 기와집 항구 |
| 3 | `birth-1900-provincial` | 신규 | 1900~1944 | 그 외 경기·내륙 광역시·지방 전체 | 돌담·초가·기와집 읍내 장터와 산자락 |
| 4 | `era-1945-liberation` | 기존 | 1945~1955 | 서울 전 지역 | 해방·전후 서울 장날과 목조 상가 |
| 5 | `birth-1945-port` | 신규 | 1945~1955 | 부산·인천·울산 | 피난·재건기 산복도로 집들과 항구 부두 장터 |
| 6 | `birth-1945-provincial` | 신규 | 1945~1955 | 그 외 경기·내륙 광역시·지방 전체 | 국도변 시외버스 정류장과 목조 상가, 논밭과 산맥 |
| 7 | `birth-1956-seoul` | 신규 | 1956~1974 | 서울 전 지역 | 남산이 보이는 청계천·을지로 재건 상가와 파란 시내버스 |
| 8 | `birth-1956-coastal-industrial` | 신규 | 1956~1974 | 부산·울산·인천 | 1960~70년대 초기 임해 공단, 부두 크레인·조선소·굴뚝 |
| 9 | `era-1956-industrial` | 기존 | 1956~1974 | 창원·구미 | 초기 내륙 산업단지 벽돌 공장과 언덕 동네 |
| 10 | `birth-1956-provincial-town` | 신규 | 1956~1974 | 경기 내륙·대구·대전·광주·전주·춘천·천안·청주·순천 | 1960~70년대 2층 양옥·기와집이 섞인 지방 역전 시가지 |

#### B. 출생 수채화 — 근현대 도시 랜드마크 특화 (`1975~2026`, 기존 3장 + 신규 17장 = 20장)

26개 출생 도시 전부가 `1975~2026`에서 **고유 도시 풍경 또는 권역 특화 풍경**을 가지며, 주요 랜드마크 개통 연도(대전 한빛탑 1993, 부산 광안대교 2003, 인천 송도·판교 2009)를 엄격히 준수한다.

| # | Asset ID | 상태 | 적용 연도 | 적용 도시 | 시각 묘사 핵심 |
|---|---|---|---|---|---|
| 11 | `birth-1975-seoul-gangnam` | 신규 | 1975~1996 | 서울 강남·서초·송파 | 초기 강남 개발기 복도식 대단지 아파트와 넓은 직선 대로 |
| 12 | `era-1997-crisis-it` | 기존 | 1997~2009 | 서울 강남·서초·송파 | 비 오는 저녁 테헤란로·금융가 오피스 거리 |
| 13 | `birth-2010-seoul-gangnam` | 신규 | 2010~2026 | 서울 강남·서초·송파 | 현대 테헤란로 유리 빌딩과 가로수길·봉은사 방향 도심(2010~2016 호환 위해 초고층 단일 첨탑 배제) |
| 14 | `era-1975-growth` | 기존 | 1975~1996 | 서울 강북·마포·노원·관악·성동·강서 | 한강 철교와 63빌딩, 여의도 스카이라인 |
| 15 | `birth-1997-seoul-other` | 신규 | 1997~2009 | 서울 강북·마포·노원·관악·성동·강서 | 남산이 보이는 강북·마포 아파트와 지하철 고가 저녁 풍경 |
| 16 | `era-2010-modern` | 기존 | 2010~2026 | 서울 강북·마포·노원·관악·성동·강서 | 맑은 오후 한강 공원과 남산·서울 스카이라인 |
| 17 | `birth-1975-metro-suburb` | 신규 | 1975~2008 | 수원·용인·성남·고양·화성·인천 연수구 | 경기 1기 신도시 아파트 단지와 수원 성곽·완만한 구릉(서울 랜드마크 없음) |
| 18 | `birth-2010-metro-pangyo` | 신규 | 2009~2026 | 수원·용인·성남·고양·화성 | 탄천 수변 산책로와 판교·광교 신도시 유리 오피스·고층 주거지 |
| 19 | `birth-2010-incheon-songdo` | 신규 | 2009~2026 | 인천 연수구 | 송도 센트럴파크 수로와 서해 바닷바람, 인천대교 원경 |
| 20 | `birth-1975-busan-haeundae` | 신규 | 1975~2002 | 부산 해운대구 | 동백섬 소나무숲과 해운대 백사장, 푸른 남해(광안대교 개통 전 고증) |
| 21 | `birth-2003-busan-haeundae` | 신규 | 2003~2026 | 부산 해운대구 | 노을빛 해운대 해변과 광안대교, 마린시티 스카이라인 |
| 22 | `birth-1975-ulsan-namgu` | 신규 | 1975~2026 | 울산 남구 | 태화강 십리대숲과 강 건너 울산 산업단지·항만 크레인 풍경 |
| 23 | `birth-1975-daegu-suseong` | 신규 | 1975~2026 | 대구 수성구 | 수성못 호수 버드나무 산책로와 뒤로 펼쳐진 팔공산·분지 아파트 |
| 24 | `birth-1975-daejeon-yuseong` | 신규 | 1993~2026 | 대전 유성구 | 갑천 강변과 엑스포 한빛탑, 대덕연구단지 녹지 캠퍼스 |
| 25 | `birth-1975-gwangju-seogu` | 신규 | 1975~2026 | 광주 서구 | 웅장한 무등산 능선 아래 뻗은 광주 가로수길과 영산강변 주거지 |
| 26 | `birth-1975-jeonju` | 신규 | 1975~2026 | 전북 전주시 | 기와지붕 물결이 이어지는 전주 한옥마을과 풍남문, 완산칠봉 |
| 27 | `birth-1975-chuncheon` | 신규 | 1975~2026 | 강원 춘천시 | 의암호·소양강 아침 물안개와 호반 다리, 겹겹이 둘러싼 산맥 |
| 28 | `birth-1975-changwon` | 신규 | 1975~2026 | 경남 창원시 | 계획도시 창원대로 메타세쿼이아 가로수길과 공단·비음산 자락 |
| 29 | `birth-1975-suncheon` | 신규 | 1975~2026 | 전남 순천시 | 황금빛 순천만 갈대밭과 S자 갯벌 수로, 멀리 남도 소도시 |
| 30 | `birth-1975-inland-city` | 신규 | 1975~2026(대전은 1975~1992) | 충남 천안·충북 청주·경북 구미(및 1975~1992 대전) | 지방 하천 산책로와 역전 상가·산업단지, 완만한 산줄기 중견도시 |

#### C. 엔딩 수채화 — 파산 + 인생 축 10종 (`11장`, 기존 1장 + 신규 10장)

| # | Asset ID | 상태 | 매핑 조건 (`endReason` / `lifeAxis`) | 시각 묘사 핵심 |
|---|---|---|---|---|
| 31 | `epilogue-bankruptcy` | 신규 | `endReason === 'bankruptcy'` (최우선) | 비 그친 차가운 저녁, 텅 빈 창가와 젖은 아스팔트 버스 정류장, 무겁지만 숨 고르는 회색빛 거리 |
| 32 | `epilogue-compound-investor` | 신규 | `compound_investor` | 통유리 서재와 테라스 너머 황금빛 도시 야경, 찻잔과 금융 노트 한 권 |
| 33 | `epilogue-home-roots` | 신규 | `home_roots` | 오후 햇살 드는 마당 딸린 집과 오랜 세월 가꾼 화분·정원 테라스 |
| 34 | `epilogue-career-craft` | 신규 | `career_craft` | 햇살 드는 서재·작업실 책상 위 서적과 도면, 창밖으로 내려다보이는 도심 |
| 35 | `epilogue-entrepreneur-builder` | 신규 | `entrepreneur_builder` | 저녁노을 속 자신이 일군 활기찬 거리와 사옥을 내려다보는 옥상 테라스 |
| 36 | `epilogue-crisis-survivor` | 신규 | `crisis_survivor` (비파산 생환) | 먹구름이 물러가고 빛줄기가 비추는 바닷가 방파제와 등대 |
| 37 | `epilogue-family-warmth` | 신규 | `family_warmth` | 따뜻한 저녁 조명이 번지는 넓은 거실과 식탁, 삼대가 둘러앉은 정경 |
| 38 | `epilogue-minimal-freedom` | 신규 | `minimal_freedom` | 한적한 해안·산골 길, 자전거 한 대와 툇마루가 놓인 가벼운 노년 |
| 39 | `epilogue-late-care-giver` | 신규 | `late_care_giver` | 꽃잎·낙엽이 흩날리는 동네 공원 길, 나란히 걷는 노부부와 가족 뒷모습 |
| 40 | `epilogue-bio-longevity` | 신규 | `bio_longevity` 또는 `endReason === 'cyber_transcendence'` | 햇살 가득한 미래 공중 바이오 정원 산책로와 투명 유리 돔, 새벽빛 |
| 41 | `scene-epilogue-sunset` | 기존 | `ordinary_steady` (및 기본 폴백) | 노을빛 한강 산책로 버드나무 아래 벤치와 잔잔한 강물 |

#### D. 기존 유지 공용·미래 자산 (7장, 총합 48장)
- `hero-panorama`, `era-2027-future-ai`, `era-2056-bio-longevity`, `scene-childhood-home`, `scene-market-storm`, `scene-housing-keys`, `scene-family-table` (기존 14장 중 `era-1900`, `era-1945`, `era-1956`, `era-1975`, `era-1997`, `era-2010`, `scene-epilogue-sunset`은 위 A~C에 편입 → 기존 14 + 신규 34 = **총 48장**).

---

### 5.2 데스크탑·모바일 전체화면 무대 + 하단 글라스모피즘 독 설계

#### 레이아웃 및 캐릭터 비가림 기하학
```text
┌──────────────────────────────────────────────────────────┐
│ Slim HUD Bar (이름·나이·연도·순자산 | 일·돈·행복·건강 | 자산·연대기) │
├──────────────────────────────────────────────────────────┤
│ [data-il-living-stage] (position: relative, flex: 1)     │
│   ├─ [data-testid="il-living-canvas"] (absolute inset-0) │
│   │    └─ [data-il-diorama-frame]                        │
│   │         padding-bottom: var(--il-dock-reserve)       │
│   │         SVG overflow-visible → 캐릭터(y=408)는 독 위로, │
│   │         바닥(y=346..946)과 벽(x=-700..1420)은 독 뒤로!  │
│   │                                                      │
│   │              [ 창문 · 캐릭터 · 소품 온전 노출 ]          │
│   │                                                      │
│   └─ [data-testid="il-side-panel"] (하단 글라스 독 오버레이) │
│        ┌────────────────────────────────────────────┐    │
│        │ 연도·나이 | 시장 1줄 + 파산 경고 | 1회 선택   │    │
│        │ [공격 카드 1]  [축적 카드 2]  [방어 카드 3]   │    │
│        │ 제N장 · 숫자키 1~3         새 인생 다시 시작  │    │
│        └────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────┘
```

1. **시야 확보(`--il-dock-reserve`)와 클릭 안정성:**
   - **데스크탑 (`>= 1024px`):**
     - 글라스 독: `mx-auto mb-3.5 w-[min(920px,calc(100%-2.5rem))] max-h-[45%] rounded-xl`, `backdrop-filter: blur(16px) saturate(1.25)`.
     - `--il-dock-reserve`: `clamp(216px, 31%, 268px)` — 캐릭터 발끝(`y=408`)과 러그가 독 상단보다 항상 위에 위치하며, `il-living-canvas`의 정중앙 `(50%, 50%)`이 독에 가리지 않아 자동 진행 중 무대 탭 넘기기(`handleFlushAdvance`)와 기존 E2E 클릭이 자연스럽게 동작한다.
   - **태블릿 (`768px..1023px`):**
     - 글라스 독: `mx-auto mb-2.5 w-[min(700px,calc(100%-1.5rem))] max-h-[48%] rounded-xl`.
     - `--il-dock-reserve`: `clamp(210px, 35%, 265px)`.
   - **모바일 세로 (`< 768px`):**
     - 글라스 시트: `mx-2 mb-2 max-h-[52%] rounded-2xl` (초소형 `max-height: 599px`은 `mx-1.5 mb-1.5 max-h-[54%]`).
     - `--il-dock-reserve`: `clamp(220px, 44%, 296px)` (`max-height: 679px`은 `clamp(192px, 45%, 248px)`, `max-height: 599px`은 `clamp(170px, 46%, 220px)`).
     - `il-living-canvas` 상단 절반에 캐릭터와 창문이 선명하게 보이고, 하단 바닥과 조명 위로 반투명 글라스 시트가 얹힌다.
   - **모바일 초저높이 가로모드 (`min-width: 540px` & `max-height: 500px`, 예: `667×375`):**
     - 세로 공간이 극도로 낮으므로 이 예외 뷰포트에서만 글라스 패널이 우측 플로팅 글라스 카드(`inset-y-2 right-2 w-[54%] rounded-xl`)로 전환되어 캐릭터와 선택지 둘 다 찌그러지지 않는다.

2. **라운드 에디토리얼 글라스모피즘 토큰 (라이트/다크 모드 대비 보장):**
   - 라이트: `--il-glass-bg: rgba(252, 249, 243, 0.82)`, `--il-glass-card-bg: rgba(255, 253, 249, 0.76)`, `--il-glass-card-hover: rgba(255, 253, 249, 0.96)`, `--il-glass-border: rgba(145, 130, 108, 0.28)`, 상단 미세 반사선 `inset 0 1px 0 rgba(255, 255, 255, 0.72)`.
   - 다크: `--il-glass-bg: rgba(31, 28, 25, 0.80)`, `--il-glass-card-bg: rgba(45, 41, 36, 0.76)`, `--il-glass-card-hover: rgba(58, 52, 46, 0.94)`, `--il-glass-border: rgba(212, 200, 176, 0.20)`, `inset 0 1px 0 rgba(255, 248, 236, 0.08)`.
   - AI 슬롭 배제(`GEMINI.md` 준수): 네온 발광·과도한 그라데이션·두꺼운 좌측 컬러바(`border-l-[3px]`)를 제거하고, 얇은 상단 헤어라인(`border-t-2`로 위기=`--semantic-pressure`, 전환점=`--brand-coral`)과 역할 텍스트 색상·타이포그래피 위계로 구분한다.
   - `@supports not (backdrop-filter: blur(1px))` 폴백: 불투명도 `0.96`으로 자동 승격해 구형 환경에서도 가독성 100% 유지.

3. **독 내부 콘텐츠 배치 통일 (Hub ↔ Event ↔ Result Beat 높이 점프 방지):**
   - **성인 허브 (`InvestorLifeHubPanel`):**
     - 상단 1줄 통합 헤더(데스크탑): 좌측 `연도 + 캐릭터 나이`, 중앙 `시장 분위기 1줄 + 파산 경고`, 우측 `1회 선택 / 자동 진행`.
     - 반응 속삭임 1줄(`il-hub-reaction-line`).
     - **데스크탑·태블릿(`>= 768px`):** `grid-cols-3` 가로 3열 카드 (`[1 공격] [2 축적] [3 방어]`).
     - **모바일(`< 768px`):** `grid-cols-1` 세로 3행 컴팩트 글라스 카드.
   - **이벤트 (`InvestorLifeEventPanel`):**
     - 상단 내러티브(데스크탑 870px 풀폭 → 1.5~2줄 압축): 연도·시대태그 + 제목 + 설명.
     - 선택지(`il-choices-list`): **데스크탑(`>= 1024px`)** 선택지 개수에 맞춰 `grid-cols-3`(3개) / `grid-cols-2`(2개) / `grid-cols-1`(1개) 가로 카드 배치, **모바일·태블릿(`< 1024px`)** 세로 1열 리스트.
   - **결과 비트 (`InvestorLifeResultBeatCard`):**
     - 같은 하단 글라스 독 안에서 1줄 요약 + 변화 지표 + `다음으로` 버튼을 가로 정렬(데스크탑) / 세로 정렬(모바일)해 시선 이동을 최소화한다.

---

### 5.3 플레이 중 SVG 디오라마 지역성 및 파산·자산 격차 보강

1. **권역별 창밖 풍경 (`DioramaWindowRegion`):**
   - `DioramaSceneSpec`에 `windowRegion: 'seoul' | 'coastal_metro' | 'provincial'` 추가 (`currentRegion` 기반 파생: `seoul_gangnam | seoul_other` → `'seoul'`, `regional_metro | metro_suburb` → `'coastal_metro'`, `rural_town` → `'provincial'`).
   - `buildKrEraSkylineNodes(eraWindow, rect, isNight, p, year, windowRegion)` 분기:
     - `seoul`: 기존 한강 아파트·여의도·남산타워·롯데타워 실루엣 유지.
     - `coastal_metro` (`1975+`): 남산·초고층 첨탑을 제거하고 해안 수평선·교량·항만 크레인/광역 아파트 단지·먼 산줄기로 교체.
     - `provincial` (`1956+`): 고층 빌딩·남산을 제거하고 겹겹이 산맥·낮은 주택/기와지붕·강변 나무 실루엣으로 교체.
   - DOM 데이터 속성 `data-window-region={effectiveSpec.windowRegion}` 노출로 단위·E2E 검증 가능.

2. **파산 위기 및 자산 격차 연출 (`DioramaFinancialMood`):**
   - `DioramaSceneSpec`에 `financialMood: 'bankruptcy_danger' | 'strained' | 'steady' | 'affluent'` 추가:
     - `bankruptcy_danger`: `netWorthMan <= -2500` 또는 `(otherDebtMan >= 4500 && netWorthMan < 1000)`
     - `strained`: 기존 `isStrainedRoom` 조건 (`otherDebtMan >= 3000` 또는 `netWorthMan < 0`)
     - `affluent`: `roomTier === 'penthouse_estate' || netWorthMan >= 100_000`
     - `steady`: 기본
   - `home` 무대 연출 강화:
     - `bankruptcy_danger`: 한층 깊어진 서늘한 먹빛 워시(`0.11`), 바닥 좌측 하단 구석에 놓인 빨간 도장 고지서 묶음과 이삿짐 상자 소품(`data-il-bankruptcy-props="true"`), 미세하게 낮아진 천장등 밝기.
     - `affluent`: 따뜻한 황금빛 실내 광선 강조, 창가 화분/액자 디테일 보강(`data-il-financial-mood="affluent"`).

---

## 6. Code Style

```ts
// apps/web/src/lib/investor-life/scene-art-birth.ts 예시 시그니처
export function resolveBirthSceneArtId(
  year: number,
  birthCityName?: string | null,
  birthRegion?: RegionId | null,
): BirthSceneArtId {
  if (year <= 1944) {
    if (isSeoulCity(birthCityName, birthRegion)) return 'era-1900-colonial';
    return isHistoricPortCity(birthCityName) ? 'birth-1900-port' : 'birth-1900-provincial';
  }
  // ... 1945~1955, 1956~1974, 1975~2026 도시·개통연도 고증 매핑
}
```
- TypeScript ESM 상대 경로 `.js` 확장자 유지.
- `scene-art-birth.ts`는 출생 초기 번들(`investor-life-birth`)에 포함되므로 출생 메타만 두고, 엔딩 11종 메타와 `resolveEpilogueSceneArt`는 `scene-art.ts`에 분리해 초기 번들 비대화를 막는다.
- `AGENTS.md` 규칙: 캡션·alt·UI 문구에 `—`, `·`, `:`, 과장 상투어 금지.

---

## 7. Testing Strategy

1. **삽화 카탈로그·정합성 전수 단위 테스트 (`investor-life-scene-art.test.ts`):**
   - 총 48개 WebP 파일의 디스크 존재 여부, `960×420` 메타, 용량(`15KB < size < 150KB`), 캡션 금지 기호 부재 검증.
   - **26개 출생 도시 × 1900~2026년(3,302 조합) 전수 검사:** 비서울 도시가 서울 전용 자산(`era-1975-growth`, `era-2010-modern`, `era-1997-crisis-it`, `birth-1956-seoul`, `birth-1975-seoul-gangnam`, `birth-2010-seoul-gangnam`, `birth-1997-seoul-other`)으로 절대 매핑되지 않음을 단언.
   - 랜드마크 개통 연도 고증 검사: 부산 `<=2002` vs `>=2003`, 대전 `<=1992` vs `>=1993`, 인천 송도·경기 판교 `<=2008` vs `>=2009`.
   - 11개 엔딩(파산 최우선 + 10개 인생 축) 각각 고유 자산 ID 매핑 확인.
2. **디오라마 지역·자산 무드 단위 테스트 (`investor-life-avatar-diorama.test.ts`):**
   - `seoul` vs `coastal_metro` vs `provincial` 창밖 SVG 노드 차이(비서울 창문에 남산타워/롯데타워 요소 부재) 검증.
   - `bankruptcy_danger` 상태에서 `data-il-bankruptcy-props="true"` 렌더링 및 `affluent` 무드 구분 검증.
3. **Playwright E2E (`investor-life-flow.spec.ts`, desktop + mobile Chromium):**
   - 데스크탑(`1280×800`, `1440×900`): `il-living-canvas`가 뷰포트 가로 100% × 세로 100% 채우고, 하단 글라스 독(`il-side-panel`)이 `backdropFilter`를 가지며, 캐릭터 SVG 바운딩박스가 독 상단과 겹치지 않고(`heroBottom <= dockTop + 6`), 가로 3열 허브 카드·선택지가 오버플로 0으로 클릭 가능함을 검증.
   - 모바일(`390×844`, `360×640`, 가로 `667×375`): 전체화면 무대 + 하단 글라스 시트(가로는 우측 글라스 카드)에서 캐릭터 가시성, 선택지 가시성, 하단 네비게이션 비침범, 다크모드 전환 검증.
   - 출생 화면(`울산 남구` 시드)에서 `data-scene-art-id="birth-1975-ulsan-namgu"` 노출 및 파산 엔딩에서 `epilogue-bankruptcy` 노출 검증.

---

## 8. Boundaries

- **Always:**
  - 모든 신규 이미지를 `sharp`로 `960×420` WebP 최적화 후 육안(`read_file`) 샘플 검수해 화풍 일관성·텍스트 미포함·지역 고증을 확인한다.
  - 기존 519개 단위 테스트 + Playwright 52개 시나리오 회귀 통과 및 `lint` / `typecheck` / `build` 0에러를 확인한다.
  - 커밋·푸시 후 `deploy-round-pages` 스킬에 따라 Cloudflare Pages 배포 완료 및 `https://roundfolio.net/investor-life` 실서버 반영까지 검증한다.
- **Ask first:**
  - 35클릭 템포·파산 임계치(`-5,000만 원`) 등 게임 밸런스 수치 변경.
  - 기존 11개 외 신규 SVG 장소(파산 법원 등) 추가.
  - 새 npm 패키지 설치.
- **Never:**
  - 기존 `tasks/plan.md` / `tasks/todo.md`(이전 주식 브리핑 계획) 덮어쓰기 또는 삭제.
  - 이미지에 텍스트·간판 글씨·워터마크·현대 시대착오 랜드마크 방치.
  - AI 슬롭 스타일(네온 글로우, 두꺼운 `border-l-[3px]` 회색 콜아웃 박스, 중복 보조 뱃지) 추가.

---

## 9. Success Criteria

1. 26개 출생 도시 × 1900~2026년 전 구간에서 지역·시대 불일치 0건(특히 `1992 울산 남구` → 태화강·산단, `1972 경남 창원시` → 초기 공단, 부산·대전·인천·경기 개통 연도 고증 통과).
2. 엔딩 화면이 `파산`을 포함한 11개 유형별 전용 수채화를 노출하며, 파산 시 한강 노을 벤치가 절대 뜨지 않음.
3. 데스크탑·모바일 모두 좌우/상하 단절 벽 없이 전체화면 디오라마 위 하단 글라스모피즘 독으로 통합되며, 캐릭터와 독이 겹치지 않고 라이트·다크모드 가독성 및 가로 오버플로 0px 달성.
4. 플레이 중 디오라마 창밖 풍경이 서울 / 광역시·수도권 / 지방 권역을 구분하고, 파산 위기 시 방 분위기와 소품이 즉각 반응.
5. `lint`, `typecheck`, `shared` + `web` 단위 테스트, `build`, Playwright E2E(`desktop-chromium` + `mobile-chromium`) 100% 통과.

---

## 10. 실행 계획 및 작업 분해 (Vertical Slices)

> 기존 `tasks/plan.md`·`tasks/todo.md`는 별도 프로젝트의 미완료 항목을 포함하고 있으므로 덮어쓰지 않고, 본 스펙과 실행 계획 아티팩트를 기준으로 단계별 실행한다.

### Phase 1: 이미지 변환 유틸리티 및 신규 수채화 34장 생성·검수
- **Task 1 (`S`):** `scripts/convert-investor-life-plates.mjs` 작성 (`sharp`로 원본 PNG → `960×420` cover 크롭 WebP, `quality: 82`, 용량 리포트 출력).
- **Task 2 (`M`):** 구시대 출생 7장 (`birth-1900-*`, `birth-1945-*`, `birth-1956-*`) 병렬 생성(Nano Banana `image-generator`) → WebP 변환 → 화풍·텍스트 부재 검수.
- **Task 3 (`L` → 2배치 분할):** 근현대 도시 특화 출생 17장 (배치 A: 서울·수도권·부산·울산 9장 / 배치 B: 대구·대전·광주·전주·춘천·창원·순천·중부거점 8장) 병렬 생성 → WebP 변환 → 랜드마크 고증 검수.
- **Task 4 (`M`):** 엔딩 수채화 10장 (`epilogue-bankruptcy` + 9개 인생 축) 병렬 생성 → WebP 변환 → 톤·화풍 검수.
- **Checkpoint 1:** 48장 전체 WebP 존재 및 `15KB~150KB` 용량 검증 완료, 대표 샘플 육안 확인 완료.

### Phase 2: 출생·엔딩 수채화 리졸버 및 UI 연동
- **Task 5 (`M`):** `scene-art-birth.ts`에 30개 출생 자산 등록 및 `resolveBirthSceneArtId(year, cityName, region)` 정밀 매핑 구현, `InvestorLifeBirthStage.tsx` 연동.
- **Task 6 (`M`):** `scene-art.ts`에 48개 전체 자산 등록 및 `resolveEpilogueSceneArt({ birthYear, finalYear, endReason, lifeAxis, contextLabel })` 구현, `InvestorLifeEpilogueStage.tsx` 연동.
- **Task 7 (`S`):** `investor-life-scene-art.test.ts` 확장 (48장 디스크 검사 + 26도시×127년=3,302 조합 전수 정합성 + 11엔딩 매핑 검증) 및 실행 통과.
- **Checkpoint 2:** `vitest` 삽화·출생 테스트 100% 통과, `typecheck` 통과.

### Phase 3: SVG 디오라마 지역 창밖 풍경 및 파산 위기·자산 격차 연출
- **Task 8 (`M`):** `diorama-types.ts` + `avatar-diorama.ts`에 `windowRegion`, `financialMood` 파생 로직 추가.
- **Task 9 (`M`):** `diorama-sky-lighting.ts` + `diorama-country-themes.ts`에 권역별(`seoul` / `coastal_metro` / `provincial`) 창밖 스카이라인 구현 및 `diorama-svg-builder.ts` + `InvestorLifeDioramaSvg.tsx`에 파산 위기 소품·조명 및 `data-window-region` / `data-financial-mood` 속성 반영.
- **Task 10 (`S`):** `investor-life-avatar-diorama.test.ts`에 권역 창문·파산 위기 소품 테스트 추가 및 통과.
- **Checkpoint 3:** `apps/web` 단위 테스트 전체 통과.

### Phase 4: 데스크탑·모바일 전체화면 무대 + 하단 비주얼노벨형 글라스모피즘 독 개편
- **Task 11 (`M`):** `investor-life.css`에 라이트/다크 글라스모피즘 토큰, `--il-dock-reserve` 반응형 시야 리프트, 모바일 세로/가로 브레이크포인트, `@supports not (backdrop-filter)` 폴백 구현.
- **Task 12 (`M`):** `InvestorLifePlayingStage.tsx`를 `absolute inset-0` 전체화면 무대 + 하단 글라스 독 오버레이 구조로 개편(초저높이 가로모드 우측 플로팅 예외 포함).
- **Task 13 (`M`):** `InvestorLifeHubPanel.tsx`, `InvestorLifeEventPanel.tsx`, `InvestorLifeTurnFeedback.tsx`를 하단 글라스 독 내부 레이아웃(데스크탑 가로 3열 카드·컴팩트 1줄 헤더 / 모바일 세로 글라스 시트)으로 정돈, AI 슬롭 스타일 제거.
- **Checkpoint 4:** `npm run lint`, `npm run typecheck`, `npm run build` 클린 통과.

### Phase 5: E2E 기하 검증·시각 확인 및 배포 준비
- **Task 14 (`M`):** `apps/web/e2e/investor-life-flow.spec.ts`의 구 좌우/상하 분할 기하 단언을 신규 전체화면 무대 + 하단 글라스 독 기하 단언(캐릭터 비가림, 글라스 적용, 울산 출생화·파산 엔딩화, 라이트/다크모드)으로 갱신.
- **Task 15 (`S`):** Playwright `desktop-chromium` + `mobile-chromium` 전수 실행, 로컬 프리뷰에서 데스크탑·모바일·다크모드 실화면 시각 검수 후 보고.

---

## 11. Open Questions

- 없음 (핵심 방향·규모·모바일 정책·제외 범위는 `/grill-me`에서 모두 확정됨). 다만 아래 세부 설계 판단에 이견이 있으면 승인 전 조정 가능합니다:
  1. `1975~2026` 중 천안·청주·구미 3개 도시는 공통 중부·영남 지방 중견도시 풍경(`birth-1975-inland-city`)을 공유하는 구성(나머지 23개 도시는 권역·도시 고유 랜드마크 적용).
  2. 초저높이 가로모드 모바일(`667×375` 등 `max-height: 500px`)에 한해 캐릭터 찌그러짐 방지를 위해 우측 플로팅 글라스 카드로 자동 전환.
