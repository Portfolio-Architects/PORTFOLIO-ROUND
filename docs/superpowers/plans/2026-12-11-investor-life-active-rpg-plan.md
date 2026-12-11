# Implementation Plan: 투자 인생 시뮬레이션 능동 육성 RPG 전면 개편

- **작성일:** 2026-12-11
- **기반 설계 스펙:** `docs/superpowers/specs/2026-12-11-investor-life-active-rpg-design.md`

---

## Overview

기존 `/investor-life`의 수동 객관식 50턴 구조를 BitLife식 능동 인생 육성 롤플레잉(캐릭터 이름·집안 배경 + 고정 돌잡이 없는 12종 오프닝 + 빠른 유년 3장면 + 4축 성인 활동 허브 + 핵심 인물 4~6명 관계망 + 가변 시간 넘기기 + 중요 해 돌발 사건)으로 수직 슬라이스 단위로 개편한다. 기존 250년 시대 타임라인, 정량 복식부기, 10개 연작 아크, 60종 결말과 열린 결말, 아카이브, 챌린지 공유, 익명 통계/텔레메트리 API를 100% 보존한다.

---

## Architecture Decisions & Dependency Flow

```text
Task 1: 핵심 타입 & 시드 불변 캐릭터 정체성 (types.ts, birth.ts, birth-preview.ts)
  ├── Task 2: 12종 시대·형편별 오프닝 풀 & 돌잡이 제거 (opening-events.ts, events-youth.ts, event-pack-early.ts)
  ├── Task 3: 핵심 인물 4~6명 관계망 모듈 (relationships.ts, status-axes.ts, story-immersion.ts, open-ending.ts)
  └── Task 4: 성인 4축 활동 허브 카탈로그 & 실행 엔진 (hub-actions.ts)
        └── Task 5: 엔진 코어 통합 — 유년 3장면 + 허브 행동 + 가변 시간 넘기기 + 돌발 사건 (engine-core.ts, quality-rules.ts)
              ├── Task 6: UI 전면 개편 — 출생 카드, HUD, 4축 허브, 관계 패널, 생애 일기, 모바일 390px 최적화
              └── Task 7: 자기개선 파이프라인·하드 게이트·단위 테스트·Playwright E2E 통합 검증
```

---

## Step-by-Step Task Breakdown

### Phase 1: 캐릭터 정체성, 12종 오프닝 풀, 핵심 관계망

#### Task 1: 핵심 타입 확장 및 시드 불변 캐릭터 정체성 (`characterName`, `familyBackdrop`, `openingEventId`)
- **Description:** `types.ts`에 `TurnMode`, `RelationshipMember`, `HubAxisId`, `HubActionDefinition`, `LifeFeedEntry`, `BirthProfile` 확장 필드를 정의하고, `birth.ts`에서 기존 6회 RNG 시퀀스를 건드리지 않는 순수 해시 함수로 시대·지역·형편에 맞는 한국 이름과 집안 배경, 오프닝 사건 ID를 결정적으로 생성한다.
- **Acceptance criteria:**
  - [ ] 기존 시드(`20260401`→1983, `7`→1901, `4`→2012 등)의 `birthYear`, `birthRegion`, `birthTier`, `trait`가 100% 동일하게 유지된다.
  - [ ] `characterName`이 시대별 한국 이름이며 `deriveLifeCast` 인물 이름과 충돌하지 않는다.
  - [ ] `familyBackdrop`이 1900~2026 전 구간에서 시대착오 및 AGENTS.md 금지 표현이 0건이다.
- **Verify:** `npm test --workspace=apps/web -- investor-life-birth`
- **Files:** `apps/web/src/lib/investor-life/types.ts`, `apps/web/src/lib/investor-life/birth.ts`, `apps/web/src/lib/investor-life/birth-preview.ts`

#### Task 2: 고정 돌잡이 제거 및 12종 시대·형편별 0세 오프닝 장면 풀 구축
- **Description:** 고정 `youth_0_birth_cradle` 돌잡이 사건을 제거하고, 시대(1900~1955 격변기, 1956~1984 산업화, 1975~2005 아파트·IMF, 1990~2026 맞벌이·디지털 등)·가정 형편·지역에 맞춰 매 판 다르게 열리는 12종 `OPENING_CHILDHOOD_EVENTS`를 구현해 `YOUTH_EVENTS`에 통합한다.
- **Acceptance criteria:**
  - [ ] `ALL_LIFE_EVENTS`에 고정 돌잡이(`youth_0_birth_cradle`)가 존재하지 않으며 12종 `opening_0_*` 오프닝 사건이 모두 등록된다.
  - [ ] 12종 오프닝 사건 전부가 4개 선택지, 시대착오 0건, AGENTS.md 금지어·장식기호 0건, 정답 예고 0건 품질 감사를 통과한다.
  - [ ] 100개 무작위 시드에서 최소 8종 이상의 서로 다른 오프닝이 출현한다.
- **Verify:** `npm test --workspace=apps/web -- investor-life-engine`
- **Files:** `apps/web/src/lib/investor-life/opening-events.ts`, `apps/web/src/lib/investor-life/events-youth.ts`, `apps/web/src/lib/investor-life/story-immersion.ts`

#### Task 3: 핵심 인물 4~6명 관계망 모듈 구축 및 서사·상태 축 연동
- **Description:** `relationships.ts`를 신설해 어머니·아버지·단짝 친구·직장 멘토·연인/배우자·자녀 6인 로스터의 초기화, 나이·사건에 따른 합류(단짝 7세, 멘토 첫 직장, 연인 교제/결혼, 자녀 출산), 연간 노화·별세·미교류 드리프트, 사건 결과 동기화를 구현한다. `status-axes.ts`, `story-immersion.ts`, `open-ending.ts`, `archive-storage.ts`에 이름과 관계망을 자연스럽게 연동한다.
- **Acceptance criteria:**
  - [ ] 0세 출생 시 어머니·아버지가 활성 상태이고, 성장·취업·연애/결혼·출산에 따라 핵심 인물이 4~6명으로 자연스럽게 확장된다.
  - [ ] `deriveLifeStatusProfile`의 `ties` 점수가 활성 관계 친밀도를 실제 반영한다.
  - [ ] 열린 결말 서사와 아카이브에 캐릭터 이름과 주요 인연이 시대착오·금지어 없이 반영된다.
- **Verify:** `npm test --workspace=apps/web -- investor-life-status-axes investor-life-story-immersion`
- **Files:** `apps/web/src/lib/investor-life/relationships.ts`, `apps/web/src/lib/investor-life/status-axes.ts`, `apps/web/src/lib/investor-life/story-immersion.ts`, `apps/web/src/lib/investor-life/open-ending.ts`, `apps/web/src/lib/investor-life/archive-storage.ts`

### Checkpoint 1: 기반 정체성·오프닝·관계망 검증
- [ ] `npm run typecheck --workspace=apps/web` 통과
- [ ] Task 1~3 단위 테스트 통과

---

### Phase 2: 성인 4축 활동 허브 & 능동 타임라인 엔진 코어

#### Task 4: 성인 4축(`일 커리어`, `자산 주거`, `인간관계`, `성장 도전`) 활동 카탈로그 및 결정적 실행기 구현
- **Description:** `hub-actions.ts`를 구현해 성인기(20세+) 각 축에서 현재 나이·시대·직업·주거·부채·관계에 맞는 3~5개 구체적 행동 목록(`getAvailableHubActions`)과 결정적 실행 결과(`resolveHubActionEffect`)를 제공한다. 이직/직업 전환, 연봉 협상, 부업·창업 점화, 내 집 마련/이사/부채 상환/연금 설계, 핵심 인물 1:1 교류·데이트·결혼 제안·자녀 계획, 운동·금융 공부·자격증·고위험 집중 투자·바이오 연장 상담을 모두 시대별 문구로 지원한다.
- **Acceptance criteria:**
  - [ ] 4개 축 모두 20세~120세 전 연령대와 1920~2160 전 시대에서 최소 2개 이상 실행 가능한 행동을 제공한다.
  - [ ] 모든 행동 라벨·설명·결과 문구가 1900~2160 시대착오 감사 및 AGENTS.md 금지어·장식기호 감사를 0건으로 통과한다.
  - [ ] 모든 행동이 현금/부채/소득/스탯/친밀도/플래그 변화를 정량적으로 반환해 복식부기 위반이 0건이다.
- **Verify:** 신규 `investor-life-active-rpg.test.ts` 단위 테스트 실행
- **Files:** `apps/web/src/lib/investor-life/hub-actions.ts`

#### Task 5: 엔진 코어 전면 통합 — 유년 3장면, `performHubAction`, `advanceLifeYears`, 돌발 사건 및 품질 감사 확장
- **Description:** `engine-core.ts`를 개편해 (1) 0세 오프닝 → 10세 형성기 → 17세 진로 분기 → 20세 성인 허브 진입의 유년 3장면 페이싱, (2) `performHubAction(state, actionId)` 실행·복식부기·누적 장부·생애 일기 갱신, (3) `advanceLifeYears(state, stepYears)`의 1년 단위 시장·현금흐름·관계·수명 정산 및 중요 해(역사 위기·예약 아크·파산 회생·60세 은퇴·사망 위기) 자동 정지, (4) 성인 돌발 사건 해결 후 같은 해 허브 복귀를 구현한다. `quality-rules.ts`에 허브 행동 시대착오·글쓰기 감사와 새 턴 루프 정합성을 반영한다.
- **Acceptance criteria:**
  - [ ] 모든 시드가 0세 → 정확히 3장면 후 20세 성인 허브(`turnMode: 'hub'`, `actionsRemaining: 2`)로 진입한다.
  - [ ] `advanceLifeYears`가 20~49세 1~2년, 50세+ 3~5년 요청을 처리하되 1950·1997·2008·2020·2022·60세 은퇴·예약 아크·파산·사망 위기 해에 정확히 자동 정지한다.
  - [ ] 200개 시드 완주에서 중복 사건 0건, NaN/Infinity 0건, 배분 100%, 턴별 순자산 분해 항등식 오차 0원, 60종 결말 및 열린 결말 정합성 0건 위반을 만족한다.
- **Verify:** `npm test --workspace=apps/web -- investor-life-engine investor-life-active-rpg investor-life-cumulative-ledger`
- **Files:** `apps/web/src/lib/investor-life/engine-core.ts`, `apps/web/src/lib/investor-life/quality-rules.ts`, `apps/web/src/lib/investor-life/play-runtime-entry.ts`

### Checkpoint 2: 엔진 및 회계·품질 게이트 완전 통과
- [ ] `npm run typecheck --workspace=apps/web` 통과
- [ ] 200시드 완주 및 60결말 도달 + 품질 감사 0위반 확인

---

### Phase 3: 능동 RPG UI 개편 & 모바일 390px 최적화

#### Task 6: 출생 화면·HUD·4축 활동 허브·관계 패널·생애 일기·에필로그 UI 구현
- **Description:** `InvestorLifeSim.tsx`에 캐릭터 이름·집안 풍경·연속 5판 오프닝 중복 방지 로직을 반영하고, `InvestorLifePlayingStage.tsx`가 유년 장면 / 성인 4축 활동 허브(`InvestorLifeHubPanel.tsx`, `InvestorLifeRelationsPanel.tsx`, `InvestorLifeLifeFeed.tsx`) / 돌발 사건 카드 / 주요 결과 호흡을 자연스럽게 전환하도록 개편한다. 데스크톱 우측 사이드바에는 핵심 인물 요약과 자산·주거 패널을 함께 배치하고, 모바일(390×780, 390×664, 360×640)에서 한 화면 조작과 0px 가로 오버플로, 헤어라인 위계, 다크모드를 유지한다. `archive-guide.ts`의 안내 문구도 새 구조에 맞게 다듬는다.
- **Acceptance criteria:**
  - [ ] 출생 카드에 캐릭터 이름과 집안 풍경이 표시되며 5연속 새 인생 롤 시 오프닝이 중복되지 않는다.
  - [ ] 성인 허브에서 4축 탭 전환, 행동 실행(남은 행동 2→1→0 표시), 핵심 인물 친밀도 변화, 포트폴리오/주거 관리, 가변 호흡 시간 넘기기가 1~2탭으로 쾌적하게 동작한다.
  - [ ] 모바일 390×780, 390×664, 360×640 및 다크모드에서 가로 오버플로 ≤ 1px, 무단 `box-shadow` 0건, `font-mono-num` 내 한글 0건, 하단 네비게이션 침범 0건을 만족한다.
- **Verify:** `npm run build --workspace=apps/web`
- **Files:** `apps/web/src/components/investor-life/InvestorLifeSim.tsx`, `apps/web/src/components/investor-life/InvestorLifePlayingStage.tsx`, `apps/web/src/components/investor-life/InvestorLifeHubPanel.tsx`, `apps/web/src/components/investor-life/InvestorLifeRelationsPanel.tsx`, `apps/web/src/components/investor-life/InvestorLifeLifeFeed.tsx`, `apps/web/src/components/investor-life/InvestorLifeHud.tsx`, `apps/web/src/components/investor-life/InvestorLifeEpilogueStage.tsx`, `apps/web/src/styles/investor-life.css`, `apps/web/src/data/investor-life/archive-guide.ts`

---

### Phase 4: 파이프라인·테스트·Playwright E2E 최종 검증

#### Task 7: 자기개선 파이프라인(`evaluator`, `hard-gates`), 전체 단위 테스트, Playwright E2E 검증 및 마무리
- **Description:** `scripts/investor-life-improve/evaluator.ts`, `hard-gates.ts`, `personas.ts`가 새 능동 RPG 루프(유년 3장면 + 성인 허브 행동 + 가변 시간 넘기기 + 돌발 사건)를 실행·평가하도록 갱신하고, 기존 단위 테스트의 고정 돌잡이 가정을 새 12종 오프닝·능동 루프 계약에 맞게 정밀 업데이트하며, 신규 종합 테스트(`investor-life-active-rpg.test.ts`)와 `e2e/investor-life-flow.spec.ts`를 실제 브라우저(데스크톱 + 모바일)에서 완주 검증한다.
- **Acceptance criteria:**
  - [ ] `npm test --workspace=apps/web -- investor-life` 전 테스트 파일 100% 통과
  - [ ] `npm run typecheck`, `npm run lint`, `npm run build --workspace=apps/web` 0 에러
  - [ ] `e2e/investor-life-flow.spec.ts` 데스크톱·모바일(390×780, 390×664, 360×640, 412×915) 실제 브라우저 E2E 전 항목 콘솔 에러 0건 통과
- **Verify:**
  - `npm test --workspace=apps/web -- investor-life`
  - `npm run typecheck`
  - `npm run lint`
  - `npm run build --workspace=apps/web`
  - `npm run test:e2e --workspace=apps/web -- e2e/investor-life-flow.spec.ts`
- **Files:** `scripts/investor-life-improve/evaluator.ts`, `scripts/investor-life-improve/hard-gates.ts`, `scripts/investor-life-improve/personas.ts`, `apps/web/tests/investor-life-active-rpg.test.ts`, `apps/web/tests/investor-life-engine.test.ts`, `apps/web/tests/investor-life-declarative.test.ts`, `apps/web/tests/investor-life-improve-pipeline.test.ts`, `apps/web/e2e/investor-life-flow.spec.ts`

---

## Risks & Mitigations

| 리스크 | 영향도 | 대응 전략 |
|---|---|---|
| `BirthProfile` 확장 시 기존 `?seed=` 챌린지 링크 출발선이 바뀜 | 높음 | 기존 6회 `nextRandom(rng)` 호출을 100% 유지하고, 새 필드는 별도 `hashUint(seed, salt)`로만 도출 |
| 허브 행동이 시대착오 단어(예: 1960년대 앱·ETF·스타트업) 또는 AGENTS.md 금지 기호(`·`, `:`)를 노출 | 높음 | 모든 허브 행동을 시대 분기 함수로 작성하고 `quality-rules.ts`에서 1900~2160 전 연도 자동 감사 실행 |
| 허브 행동 + 가변 스킵 전환 시 복식부기·누적 장부 항등식 불일치 | 높음 | `performHubAction`, `advanceLifeYears`, `resolveYearlyChoice` 모두 동일한 `applyChoiceEffect` / `settleOneCalendarYear` / `recordLedgerStep` 파이프라인 통과 |
| 성인기 돌발 사건이 너무 잦거나 너무 드물어 5~8분 호흡 또는 10개 아크·60개 결말 도달률 저하 | 중간 | `cyclesSinceLastEvent` 템포 가드 + 허브 도전 행동에서 주요 아크 직접 점화 가능 + 200~700시드 몬테카를로로 평균 턴/수명/결말 분포 실측 검증 |
| 모바일 390px/360px에서 4축 허브 + 생애 일기 + 시간 넘기기 버튼이 화면을 넘치거나 하단 네비 침범 | 중간 | 컴팩트 2줄 피드 + 4열 1줄 탭바 + 스크롤 가능 행동 영역 + 하단 고정 시간 넘기기 바 구조로 설계하고 Playwright 다중 뷰포트 실측 |
