# 투자 인생 시뮬레이션 능동 육성 RPG 전면 개편 설계 스펙

- **작성일:** 2026-12-11
- **대상 경로:** `/investor-life` (`apps/web/src/lib/investor-life/`, `apps/web/src/components/investor-life/`)
- **확정 의도 요약:** 기존 50턴 수동 객관식 구조를 BitLife식 능동 인생 육성 롤플레잉(출생 정체성 + 유년 핵심 3장면 + 성인 4축 활동 허브 + 가변 시간 넘기기 + 핵심 돌발 사건)으로 전면 개편한다.

---

## 1. 목표와 성공 기준 (Objective & Success Criteria)

### 해결하려는 문제
- 매 판 0세에서 똑같은 돌잡이 질문(`youth_0_birth_cradle`)으로 시작해 다회차 초반부터 식상함이 컸다.
- 50턴 내내 시스템이 던지는 객관식 질문만 수동으로 답하는 구조 때문에 캐릭터에 몰입하는 롤플레잉 대신 숙제를 처리하는 피로감이 생겼다.

### 목표 (Outcome)
- 0세 출생과 250년 한국 시대 타임라인은 유지하되 **고정 돌잡이를 제거**하고, 출생 시대·지역·가정 형편에 따라 매 판 달라지는 **12종 오프닝 풀**과 **어린 시절 핵심 3장면(0세 → ~10세 → ~17세)**만 빠르게 거쳐 20세 성인기로 진입한다.
- 성인기(20세~)는 플레이어가 직접 **4개 활동 축(`일 커리어`, `자산 주거`, `인간관계`, `성장 도전`)**에서 시기당 **1~2개 행동**을 실행하고 **가변 호흡(`20~40대 1~2년`, `50대 이후 3~5년`)**으로 시간을 넘기며, 역사적 위기·인생 분기·10개 연작 아크·생존 위기만 **돌발 사건 카드**로 치고 들어오는 능동 루프로 전환한다.
- 모든 플레이어 캐릭터는 **시대별 한국 이름과 집안 배경**을 가지며, **핵심 인물 4~6명(어머니, 아버지, 단짝 친구, 직장 멘토, 연인/배우자, 자녀)**의 친밀도와 상태가 실제 행동·사건·결말과 맞물린다.

### 성공 기준 (Testable Acceptance Criteria)
1. **다회차 오프닝 다양성:** 고정 돌잡이 사건이 제거되고 12종 시대·형편별 오프닝 풀로 대체되며, 100개 시드에서 최소 8종 이상의 서로 다른 오프닝이 출현하고 브라우저 연속 5판 새 인생 시작 시 오프닝이 중복되지 않는다.
2. **빠른 유년기 진입:** 0세 출생 후 정확히 3번의 유년 핵심 장면(0세 오프닝, 10세 전후 형성기, 16~18세 진로 분기)을 거쳐 20세 성인 활동 허브에 도달한다.
3. **캐릭터와 핵심 관계망 연동:** `BirthProfile`에 결정적 `characterName`, `familyBackdrop`, `openingEventId`가 생성되며(기존 시드의 연도·지역·소득분위·기질 불변), `LifeSimState.relationships`의 4~6명 핵심 인물이 친밀도 변화, 시간 경과 노화·자연 드리프트, 승진/결혼/출산/이혼/창업 이벤트와 기계적으로 연동된다.
4. **4축 성인 활동 허브 + 가변 호흡:** 성인기 허브에서 4축 행동을 시기당 최대 2회 실행할 수 있고, `20~49세 1년/2년`, `50세+ 3년/5년` 시간 넘기기가 1년 단위 실시장 수익률·복식부기 정산을 수행하며 중요 해(역사 위기, 예약 아크, 60세 은퇴 갈림길, 파산 회생, 사망 위기)에 자동 정지한다.
5. **기존 자산 및 품질 게이트 100% 계승:** 250년 타임라인, 10개 연작 아크, 60종 결말 및 열린 결말, 로컬 아카이브(v1→v2), 챌린지 공유 URL, 익명 통계/텔레메트리 API, AGENTS.md 글쓰기 규칙(장식 기호·금지어 0건), 1900~2160 시대착오 0건, 모바일 390px/360px 무오버플로 레이아웃을 모두 통과한다.

### 범위 밖 (Out of Scope)
- 기존 객관식 클래식 모드의 이중 유지 또는 모드 토글 추가
- 외부 LLM/AI 자유 입력 또는 서버 기반 서사 생성
- 캐릭터 일러스트·비주얼노벨 연출
- 수십 명 NPC가 등장하는 대규모 관계망

---

## 2. 기술 스택과 실행 명령어 (Tech Stack & Commands)

- **Stack:** Astro 5 (Cloudflare Pages SSR), React 19, TypeScript 5, Tailwind CSS 4, Vitest 3, Playwright, Zod
- **Commands:**
  - 단위 테스트: `npm test --workspace=apps/web -- investor-life`
  - 전체 테스트: `npm test`
  - 타입체크: `npm run typecheck`
  - 린트: `npm run lint`
  - 프로덕션 빌드: `npm run build --workspace=apps/web`
  - E2E 테스트: `npm run test:e2e --workspace=apps/web -- e2e/investor-life-flow.spec.ts`

---

## 3. 아키텍처와 데이터 모델 (Architecture & Data Model)

### 3.1 핵심 파일 배치
```text
apps/web/src/lib/investor-life/
├── types.ts                  # BirthProfile 확장, RelationshipMember, HubAction, LifeFeedEntry, TurnMode
├── birth.ts                  # 시드 불변 해시 기반 characterName, familyBackdrop, openingEventId 도출
├── relationships.ts          # 4~6명 핵심 인물 초기화, 연도 경과(노화·드리프트), 사건·행동 동기화
├── opening-events.ts         # 12종 시대·지역·가정형편별 0세 오프닝 장면 풀 (돌잡이 대체)
├── hub-actions.ts            # 성인 4축(일 커리어, 자산 주거, 인간관계, 성장 도전) 결정적 행동 카탈로그 및 실행기
├── engine-core.ts            # 유년 3장면 페이싱, performHubAction(), advanceLifeYears(), 돌발 사건 선택/복귀
├── story-immersion.ts        # 관계·이름·기억 콜백 확장 (AGENTS.md 및 시대 고증 준수)
├── status-axes.ts            # 관계 친밀도를 숨은 관계 축(ties)에 실반영
├── open-ending.ts            # 캐릭터 이름·핵심 인연이 자연스레 녹아든 열린 결말
├── quality-rules.ts          # 12종 오프닝 + 허브 행동 시대착오/글쓰기/회계 감사 확장
└── client-runtime.ts         # 기존 동적 청크 분할 구조 유지

apps/web/src/components/investor-life/
├── InvestorLifeSim.tsx            # 출생 카드(이름·집안 풍경) + 연속 5판 오프닝 중복 방지 + 허브 핸들러 연결
├── InvestorLifePlayingStage.tsx   # 유년 장면 / 성인 활동 허브 / 돌발 사건 카드 / 결과 호흡 4모드 통합 뷰
├── InvestorLifeHubPanel.tsx       # 4축 탭(일 커리어, 자산 주거, 인간관계, 성장 도전) + 가변 시간 넘기기 바
├── InvestorLifeRelationsPanel.tsx # 핵심 인물 4~6명 친밀도 목록 및 1탭 상호작용 + 데스크톱 사이드바 요약
├── InvestorLifeLifeFeed.tsx       # BitLife식 실시간 생애 일기 피드(직전 행동·정산·관계 변화)
├── InvestorLifeHud.tsx            # 캐릭터 이름·나이·연도·순자산·4스탯 컴팩트 HUD
└── InvestorLifeMobileSheet.tsx    # 모바일 하단 시트(자산 배분 / 연대기·누적 영향)
```

### 3.2 상태 머신과 시드 호환성
- **`BirthProfile` 확장 (기존 시드 100% 호환):**
  - 기존 6회 `nextRandom(rng)` 순서(세대 → 출생연도 → 권역 → 도시 → 소득분위 → 기질)를 **단 1회도 변경하지 않는다**.
  - `characterName`, `familyBackdrop`, `openingEventId`는 순수 정수 해시(`hashUint(seed, salt)`)와 확정된 `(birthYear, birthRegion, birthTier, trait)`로 결정적으로 도출해, 기존 `?seed=` 및 챌린지 링크가 100% 동일한 출발선을 재현하도록 보장한다.
- **`LifeSimState` 확장 필드:**
  - `turnMode: 'childhood_scene' | 'hub' | 'event'`
  - `childhoodScenesDone: number` (`0..3`, 3장면 완료 시 20세 `hub` 진입)
  - `actionsRemaining: number` (시기당 기본 `2`, `0..2`)
  - `usedActionIdsThisPeriod: string[]` (동일 시기 같은 행동 중복 연타 방지)
  - `cyclesSinceLastEvent: number` (돌발 사건 템포 조절기: 최소 2~3사이클마다 핵심 사건 1회 보장)
  - `relationships: RelationshipMember[]` (어머니, 아버지, 단짝, 멘토, 연인/배우자, 자녀)
  - `lifeFeed: LifeFeedEntry[]` (최신 40건, 실시간 생애 일기 표시)

### 3.3 유년기 3장면 페이싱 (0세 → 20세)
1. **장면 1 (0세):** `OPENING_CHILDHOOD_EVENTS` 12종 중 시대·형편·지역에 맞는 오프닝 1건 → 선택 후 0세→10세 정산 (7세에 단짝 친구 활성화 및 학생 전환).
2. **장면 2 (~10세):** 시대·지역·시드별 유년 형성기 핵심 장면 1건 (예: 1975+ 세뱃돈 첫 투자/저축, 1900~1974 글공부와 집안 일손, 강남 학원가/지방 고향 등) → 선택 후 10세→17세 정산.
3. **장면 3 (~17세):** 청소년기 진로·자립 분기 1건 (대학·특성화고/실업계고·상경·모의투자 등) → 선택 후 17세→20세 정산(`age19_settled` 지원금/학자금 정산 포함) → **20세 성인 활동 허브(`turnMode: 'hub'`) 개막**.

### 3.4 성인기 능동 루프 (`hub` ⇄ `event`)
- **허브 모드 (`turnMode: 'hub'`, `currentEvent: null`):**
  - `performHubAction(state, actionId)`: 4개 축 중 선택 가능한 행동을 즉시 실행한다. 정량 복식부기·누적 장부(`ledger`)·연대기(`chronicle`)·생애 일기(`lifeFeed`)·관계 친밀도(`relationships`)를 갱신하고 `actionsRemaining`을 1 차감한다. 일부 도전 행동(창업 제안, 결혼 제안, 해외 커리어 등)은 조건 충족 시 즉시 대응 사건 카드(`turnMode: 'event'`)를 열거나 연작 아크를 예약할 수 있다.
  - 포트폴리오 배분 조정(`updatePortfolioAllocation`)은 행동력을 소모하지 않고 언제든 조정 가능하다.
  - `advanceLifeYears(state, stepYears)`: `20~49세`는 `1` 또는 `2`년(기본 `2`년), `50세+`는 `3` 또는 `5`년(기본 `4`년, 버튼은 `3년`/`5년` 토글)을 1년 단위로 정산한다. 매 해마다:
    1. `settleOneCalendarYear` (실시장 수익률, 현금흐름, 대출, 연금, 바이오 유지비, 파산 회생 판정)
    2. `settleRelationshipsOneYear` (부모 자연 노화·별세, 장기 미교류 친밀도 드리프트, 자녀 성장)
    3. `checkAnnualMortality` (자연사·건강 위기·사망 위기 카드)
    4. **중요 해 자동 정지:** 파산 회생, 예약된 연작 아크, 핵심 역사/인생 분기(`priority >= 88`), 사망 위기 카드가 발생하면 즉시 정지해 `turnMode: 'event'`로 전환한다.
    5. 목표 연수 도달 시 자동 정지가 없었다면 돌발 사건 발생 확률(약 38%, `cyclesSinceLastEvent >= 2`면 100%)에 따라 핵심 돌발 사건 1건을 띄우거나 허브로 복귀한다.
- **돌발 사건 모드 (`turnMode: 'event'`, `currentEvent !== null`):**
  - `resolveYearlyChoice(state, choiceId)`가 선택 효과를 즉시 적용하고(`yearsElapsed = 0`), 같은 해 연속 위기(`chainNextEventId`)가 있으면 이어서 보여 주며, 종료 선택(`retirement_60`, `cyber_transcendence`, `triggerPassing`)이면 에필로그로 전환한다.
  - 일반 돌발 사건 해결 후에는 **같은 해의 성인 허브(`turnMode: 'hub'`, `actionsRemaining: 2`)**로 복귀해 플레이어가 방금 겪은 위기·기회에 맞춰 자산 배분·부채 상환·관계 돌봄 등 후속 대응을 직접 실행한 뒤 시간을 넘길 수 있게 한다.

---

## 4. 스타일 및 품질 경계 (Style & Boundaries)

### 코드 및 문구 규칙
- 모든 한국어 제목·설명·선택지·행동 라벨·결과 문구·관계 메모는 `AGENTS.md` 규칙을 준수한다(금지 기호 `—`, `:`, `·`, `'`, `‘`, `’` 0건, AI 상투어 0건, 원시 `**`/`==` 0건).
- 모든 허브 행동과 오프닝 사건은 `ERA_ANACHRONISM_RULES`(1900~2160)를 준수한다.
- `GEMINI.md` UI 규칙을 준수한다(불필요한 보조 캡슐·AI 슬롭 콜아웃 박스 금지, 평면 헤어라인 위계, `font-mono-num` 내부 한글 혼용 금지, 무단 `box-shadow` 금지).

### 경계 (Boundaries)
- **Always:** 단위 테스트·품질 하드 게이트·Playwright E2E(데스크톱 + 모바일 390px/360px)·프로덕션 빌드 검증.
- **Ask first:** D1 DB 스키마 마이그레이션, 외부 의존성 추가, CI 설정 변경 (본 작업에서는 불필요).
- **Never:** 기존 테스트 약화·삭제, 기존 `?seed=` 시드 결정성 파괴, 익명 통계/텔레메트리 보안 검증(`.strict()` 원화/PII 차단) 약화.

---

## 5. 테스트 전략 (Testing Strategy)

1. **엔진·회계·서사 단위 테스트 (Vitest):**
   - 12종 오프닝 다양성, 돌잡이 부재, 유년 3장면 → 20세 허브 진입 검증
   - 4~6명 관계망 초기화, 친밀도 변동, 노화/별세, 이벤트 연동 검증
   - 4축 모든 허브 행동의 복식부기 보존, 시대착오 0건, AGENTS.md 준수 0건 검증
   - 가변 시간 넘기기(1~2년 / 3~5년) 및 중요 해 자동 정지(IMF, 금융위기, 예약 아크, 60세 은퇴) 검증
   - 200개 시드 풀 완주 불변식(중복 사건 0건, NaN 0건, 배분 100%, 60개 결말, 열린 결말 정합성) 검증
2. **자기개선 파이프라인 & 하드 게이트 테스트 (Vitest):**
   - `evaluator.ts`, `hard-gates.ts`가 새로운 능동 루프(유년 3장면 + 성인 허브 행동 + 가변 시간 넘기기 + 돌발 사건)를 100% 결정적으로 평가하고 모든 하드 게이트를 통과함을 검증
3. **브라우저 E2E 테스트 (Playwright):**
   - 데스크톱 & 모바일(390×780, 390×664, 360×640, 412×915)에서 출생(이름·집안 풍경) → 연속 새 인생 오프닝 다양성 → 유년 3장면 → 20세 성인 활동 허브(4축 탭 전환, 행동 실행, 관계 상호작용, 포트폴리오/주거 조정, 시간 넘기기) → 돌발 사건 해결 → 완주 에필로그·차트·아카이브·PNG·API까지 콘솔 에러 0건으로 통과
