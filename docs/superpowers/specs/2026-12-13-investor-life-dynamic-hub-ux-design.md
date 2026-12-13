# 투자 인생 시뮬레이션 20세 이후 선택창 개편과 다이나믹 방 연출 설계

작성일: 2026-12-13  
대상 경로: `apps/web/src/components/investor-life/`, `apps/web/src/lib/investor-life/`, `apps/web/src/styles/investor-life.css`

## 1. 배경과 핵심 목표

현재 `/investor-life`는 0~19세까지 한 화면에서 선택지를 누르면 바로 다음 나이로 흐르는 간결한 리듬을 유지하다가, 20세 성인기(`turnMode === 'hub'`)에 진입하는 순간 4개 탭(`일 커리어`, `자산 주거`, `인간관계`, `성장 도전`), 2줄 피드, 긴 스크롤 목록, `1년 2년` 간격 선택, `시간 넘기기 (+2년)` 버튼이 한꺼번에 나타난다.

이 구조에는 세 가지 문제가 겹쳐 있다.

1. **조작 피로와 규칙 단절**: 4개 탭을 일일이 눌러 활동 목록을 찾아야 하고, `1년 2년` 선택과 별도 `시간 넘기기` 버튼의 의미가 직관적이지 않다.
2. **모바일 하단 독 높이 한계**: 모바일(`360x640`, `390x664`)에서 상단 방 캔버스(`46~48%`)를 보호하면 하단 선택창 높이는 약 `280px`이다. 기존 UI는 피드, 4개 탭, 시간 넘기기 바가 약 `180px`을 차지해 실제 선택 목록이 `1.5줄`만 보였다.
3. **체감 반응 부족**: 활동을 선택해도 숫자 피드만 바뀔 뿐, 메인 스테이지 캐릭터는 방 중앙에 고정된 채 팔을 내리고 서 있어 내 선택이 삶과 공간에 미치는 변화를 눈으로 체감하기 어렵다.

### 목표
- 20세 이후 4개 탭, `1년 2년` 토글, `시간 넘기기` 버튼을 제거하고 **한 화면 2열 3행(6개) 타일**로 개편한다.
- **2개 타일 조합 후 자동 진행** 리듬으로 첫 선택 때 방 변화를 자연스럽게 감상하고, 두 번째 선택 직후 약 `0.9초` 방 연출(탭·엔터로 즉시 스킵 가능) 뒤 자동으로 다음 시기로 흐르게 한다.
- 모바일(`360x640`, `390x664`, `390x780`, `390x844`)과 데스크톱(`>= 1024px`) 모두에서 **스크롤 없이 6개 타일이 한 화면에 들어오며** 상단/좌측 방을 가리지 않도록 한다.
- 모든 선택(20세 이후 활동 타일 + 0~19세 이벤트 선택)에 대해 **캐릭터 위치·포즈, 행동 의상 전환, 방 조명과 시간대, 일시 손님 방문, 비텍스트 아이콘 말풍선, 반복 습관 누적 소품**이 즉각 반응하도록 메인 스테이지를 확장한다.

### 비목표 (이번 범위에서 제외)
- Phase 2 동시대 다국가 출생 및 국가별 자본 속성 시뮬레이션 엔진 구현(별도 다음 단계).
- 20세 이후 `performHubAction` / `advanceLifeYears`의 경제 수식, 시장 수익률, 사망률, 60개 엔딩 분기 밸런스 변경.
- 방 위에 텍스트 대사 말풍선이나 어두운 오버레이 알림 바를 띄우는 연출(사용자 확정으로 제외).

### 안티골 (절대 위반 금지)
- Round 전역 레이아웃 감사 위반: `box-shadow` 무단 추가 금지(`unauthorizedShadows`), 한글 텍스트에 `font-mono-num` 적용 금지(`monoHangul`), 가로 넘침 `> 1px` 금지.
- `GEMINI.md` 정보 밀도 위반: 중복 메타 뱃지·캡슐 남발 금지, AI 콜아웃 박스 금지.
- 자동 진행 타이머로 인한 상태 경합: 2번째 선택이 분기 이벤트(`turnMode === 'event'`)를 열거나 인생을 종료(`phase === 'ended'`)했을 때 지연된 `advanceLifeYears`가 뒤늦게 실행되면 안 된다.

---

## 2. 사용자 확정 결정 사항 (`/grill-me` 결과)

| 항목 | 확정 내용 | 비고 |
| --- | --- | --- |
| 20세 이후 선택 리듬 | **2개 타일 조합 후 자동 진행** (1개 선택 후 원하면 `바로 다음 시기로` 보조 링크로 즉시 진행 가능) | 사용자 확정 |
| 2번째 선택 후 템포 | **약 `0.9초` 방 연출 후 자동 진행** (방이나 선택창을 탭하거나 `Enter`/`Space` 입력 시 즉시 스킵) | 사용자 확정 |
| 메인 스테이지 연출 범위 | **풀 다이나믹 연출**: 캐릭터 위치·포즈, 행동별 의상 전환, 방 조명·시간대, 친구·멘토·연인·부모 일시 방문, 반복 습관 소품 누적, 0~19세 이벤트 선택 즉각 반응 | 사용자 확정 |
| 추가 활동과 자산 배분 접근 | **하단 `더 보기` 인라인 시트** (선택창 영역 안에서만 열려 모바일 상단 방을 가리지 않음, 자산 배분 4버튼 + 나머지 전체 활동·관계 목록 포함) | 사용자 확정 |
| 방 변화 전달 방식 | **방은 순수 비주얼 연출** (동작·표정·아이콘 말풍선·조명·소품), **짧은 결과 문구와 수치 변화는 선택창 상단 1줄**에만 표시 | 사용자 확정 |

### 설계자(빌더) 기본 결정 사항
사용자가 별도로 지정하지 않은 구현 세부 사항은 아래와 같이 정리하며, 검토 시 변경 가능하다.

1. **시간 자동 진행 폭**: 기존 `getDefaultTimeStepYears(age)`를 그대로 유지한다(20~49세 `+2년`, 50~74세 `+3년`, 75세+ `+5년`). 엔진의 `advanceLifeYears(state, stepYears)` 시그니처와 기존 단위 테스트 호환성을 깨지 않는다.
2. **키보드 단축키**: 성인 허브 타일 화면에서도 숫자키 `1`~`6`(시트·서랍 닫힘 상태)으로 6개 타일을 선택할 수 있고, 자동 진행 대기 중(`advancing`)에는 `Enter`/`Space`로 즉시 스킵한다.
3. **모션 접근성**: `prefers-reduced-motion: reduce` 환경에서는 CSS 팝/조명 애니메이션을 끄고, 자동 진행 대기 시간도 `0.45초`로 단축하되 즉각 스킵은 동일하게 동작한다.
4. **방문 손님과 동거 가족 공존**: 이미 배우자/자녀가 방에 함께 살고 있는 상태에서 `rel_hangout_friend`, `rel_meet_mentor`, `rel_care_mother`, `rel_care_father`를 선택하면, 동거 가족을 밀어내지 않도록 일시 방문 손님 전용 슬롯(`x: 244, y: 408` 또는 좌측 원탁·중앙 보조 좌표)을 분리 배치한다.
5. **6타일 시기별 순환 편성과 1번째 선택 후 슬롯 고정**: 매 시기 6타일이 상시 활성 행동에만 묶여 친구·멘토·부모님 방문이나 투자·승진 기회가 가려지지 않도록 **티어 우선순위 + 시기별 결정론적 순환 및 소원해진 인연 우선 점수**를 적용한다. 또한 한 시기 안에서 1번째 타일을 누른 뒤 일회성 기회(예: 첫 직장, 내 집 마련, 인연 찾기)가 엔진 목록에서 사라져도 2번째 선택 전까지 6칸 위치가 점프하지 않도록 **시기 단위 6타일 스냅샷 고정 + 클릭한 칸 합성 `완료` 유지** 방식을 쓴다.
6. **부모님 이별 등 `lifeFeed` 전용 소식 보존**: 기존 허브 피드를 1줄 요약으로 줄이면서 `relationships.ts`의 부모님 별세 소식(`rel_pass_*`)이 유실되지 않도록, `advanceLifeYears`에서 `rel_pass_*` 항목을 `simState.chronicle`에도 마일스톤으로 함께 기록해 상단 `연대기` 서랍에서 영구 보존한다.

---

## 3. 데이터 모델과 엔진 확장

### 3.1 누적 습관 흔적 (`HabitTraceCounts`)
파일: `apps/web/src/lib/investor-life/types.ts`, `apps/web/src/lib/investor-life/engine-core.ts`, `apps/web/src/lib/investor-life/diorama-album.ts`

```ts
export interface HabitTraceCounts {
  studyWork: number;    // 공부, 프로젝트 몰입, 자격증, 이직
  financeInvest: number; // 종잣돈, 투자 공부, 집중 승부, 연금, 부채 상환
  fitness: number;      // 운동 루틴, 체력 관리
  social: number;       // 데이트, 친구, 멘토, 부모님, 자녀 교류
  rest: number;         // 휴식, 휴가, 경험 기록·나눔
  home: number;         // 자취 독립, 전세 업그레이드, 내 집 마련, 이주
}
```

- `LifeSimState`에 `habitTraces: HabitTraceCounts`를 추가한다(초기값 모두 `0`, 구버전 상태 역직렬화 시 안전한 0 기본값 fallback).
- `DioramaLifeSnapshot`에 선택적 필드 `habitTraces?: HabitTraceCounts`를 추가해 에필로그 성장 앨범 7컷에도 누적 습관 흔적이 그대로 반영된다.
- **적립 규칙**:
  - `performHubAction`: 실행된 `actionId`를 6개 버킷 중 하나에 매핑해 `+1` 누적.
  - `resolveYearlyChoice` (0~19세 포함 모든 이벤트 선택): 이벤트 카테고리(`career`/`study` -> `studyWork`, `investment`/`saving`/`housing` -> `financeInvest` 또는 `home`, `health` -> `fitness`, `family`/`relation` -> `social`, 긍정 휴식/여유 선택 -> `rest`)와 `statDeltas`를 기반으로 `+1` 누적(단, 부정 위기 피해 턴에는 누적하지 않음).
- **시각 단계(0~3)**: 각 버킷은 `0`(없음), `1`(1~2회, 초기 소품), `2`(3~5회, 풍성한 소품), `3`(6회+, 숙련/대표 소품) 단계로 방 소품을 진화시킨다.

### 3.2 즉각 스테이지 반응 상태 (`StageReactionState`)
파일: `apps/web/src/lib/investor-life/stage-reaction.ts` (신규 순수 모듈)

```ts
export type DioramaActivityKind =
  | 'idle'
  | 'study_focus'
  | 'work_grind'
  | 'finance_chart'
  | 'workout'
  | 'social_date'
  | 'social_visit'
  | 'rest_tea'
  | 'home_milestone'
  | 'celebrate'
  | 'crisis_brace';

export type DioramaCharacterPose =
  | 'stand'
  | 'desk_work'
  | 'chart_check'
  | 'workout_lift'
  | 'greet'
  | 'rest_mug'
  | 'celebrate';

export type DioramaLightingMode =
  | 'default'
  | 'night_study'
  | 'morning_fresh'
  | 'warm_sunset'
  | 'screen_glow'
  | 'cozy_lamp'
  | 'storm_dim';

export type DioramaBubbleIcon =
  | 'none'
  | 'bulb'
  | 'chart'
  | 'heart'
  | 'sweat'
  | 'tea'
  | 'sparkle'
  | 'key'
  | 'music';

export type DioramaVisitorRole =
  | 'none'
  | 'partner_date'
  | 'friend'
  | 'mentor'
  | 'mother'
  | 'father'
  | 'adult_child';

export interface StageReactionState {
  reactionKey: string;
  activity: DioramaActivityKind;
  pose: DioramaCharacterPose;
  characterXOffset: number; // 기본 344 기준 이동량 (-128 ~ +110, 동거인·가구 충돌 방지)
  outfitOverride?: 'athletic_wear' | 'home_lounge' | 'date_smart';
  lighting: DioramaLightingMode;
  visitor: DioramaVisitorRole;
  bubbleIcon: DioramaBubbleIcon;
  moodOverride?: DioramaMoodKind;
  summaryTitle: string;      // 선택창 상단 1줄 표시용 짧은 행동명
  summaryDetail: string;     // 선택창 상단 1줄 표시용 짧은 결과·수치 요약
  tone: 'positive' | 'negative' | 'neutral';
}
```

- **매핑 함수 2개**:
  1. `deriveStageReactionFromHubAction(prevState, nextState, actionId): StageReactionState`
     - `career_work_hard`, `growth_skill_cert`: `study_focus` / `work_grind`, 책상 앞 이동(`xOffset: -112`), `night_study` 조명(밤하늘 + 책상 스탠드 빛줄기), `bulb` 또는 `sweat` 아이콘.
     - `career_first_job`, `career_negotiate_raise`, `career_pivot_corporate`, `career_pivot_independent`: `celebrate`, `celebrate` 포즈(양팔 들어올림), `morning_fresh`, `sparkle` 아이콘.
     - `career_side_hustle`, `growth_study_finance`, `growth_bold_bet`, `assets_repay_debt`, `assets_pension_plan`, `assets_trim_budget`: `finance_chart`, 좌측 벽 차트/책상 방향(`xOffset: -84`), `screen_glow`, `chart` 아이콘(손실 시 `crisis_brace`/`stressed` 반응).
     - `assets_buy_home`, `assets_move_independent`, `assets_upgrade_jeonse`, `assets_move_seoul`, `assets_move_rural`, `assets_sell_home`, `assets_reverse_mortgage`: `home_milestone`, `celebrate` 포즈, `morning_fresh` 또는 `warm_sunset`, `key` 아이콘.
     - `growth_exercise_health`, `growth_bio_clinic`: `workout`, 중앙 앞 매트 위치, `workout_lift` 포즈(양손 덤벨), `athletic_wear` 의상 전환, `morning_fresh` 햇살, `sweat` 또는 `sparkle` 아이콘.
     - `career_rest`, `career_retire_now`, `growth_legacy_share`: `rest_tea`, 우측 휴식 쪽 이동(`xOffset: +72`), `rest_mug` 포즈(김 나는 찻잔), `home_lounge` 의상 전환, `cozy_lamp` 조명, `tea` 아이콘.
     - `rel_find_partner`, `rel_date_partner`, `rel_propose_marriage`, `rel_plan_child`: `social_date`, `greet` 포즈, `date_smart` 의상 전환, `warm_sunset` 노을, `visitor: 'partner_date'`(이미 동거 중이면 파트너와 나란히 하트 연출), `heart` 아이콘.
     - `rel_hangout_friend` / `rel_meet_mentor` / `rel_care_mother` / `rel_care_father` / `rel_care_child`: `social_visit`, `greet` 포즈, `warm_sunset` 또는 `cozy_lamp`, 해당 `visitor` 일시 등장, `music` 또는 `heart` 아이콘.
     - 자산 배분 프리셋 변경 시에도 짧은 `finance_chart` + `chart` 반응 제공(행동 소모 없음).
  2. `deriveStageReactionFromEventChoice(prevState, nextState): StageReactionState`
     - 0~19세 유년·청소년 이벤트 및 성인기 돌발 이벤트 선택 직후, `nextState.lastTransition`의 `statDeltas`, `netWorthDeltaMan`, 직전 이벤트 카테고리(`prevState.currentEvent.category`)를 바탕으로 새 장면 진입 직후 1턴 동안 생동감 있는 표정·포즈·아이콘·조명 마이크로 반응을 부여한다(단, 0~4세 아기 단계에서는 `baby_romper` 의상과 바닥 놀이 구도를 유지하고 표정·아이콘·조명만 부드럽게 반응).

### 3.3 대표 6타일 덱 편성기 (`hub-deck.ts`)
파일: `apps/web/src/lib/investor-life/hub-deck.ts` (신규 순수 모듈)

`buildCuratedHubDeck(state: LifeSimState)`는 기존 `getAvailableHubActions(state)` 결과를 입력받아 아래 구조를 반환한다.

```ts
export type HubTileBadgeKind = 'work' | 'money' | 'rel' | 'rest';

export interface CuratedHubTile {
  action: HubActionView;
  shortTitle: string;      // 모바일 2열 타일에 1~2줄로 깔끔히 들어가는 짧은 제목 (8~12자)
  shortSub: string;        // 데스크톱 타일 하단 1줄 요약
  shortTag: string;        // 우상단 초간결 태그 (예: '열림', '현금 +', '-90만', '무비용', '완료')
  category: HubTileBadgeKind;
  categoryLabel: string;   // '일' | '성장' | '돈' | '집' | '투자' | '인연' | '건강' | '휴식'
  highlighted: boolean;    // 첫 직장, 내 집 마련, 결혼 제안, 자녀 계획, 이직, 독립, 은퇴 등 열린 핵심 기회
}

export interface CuratedHubDeck {
  primaryTiles: CuratedHubTile[];     // 정확히 최대 6개 (모바일/데스크톱 2x3 그리드)
  overflowActions: HubActionView[];   // primaryTiles에 포함되지 않은 나머지 활동 (더 보기 시트용)
  relationActions: HubActionView[];   // 더 보기 시트 안 관계 요약·개별 실행용
}
```

#### 6개 슬롯 선정 규칙 (티어 우선순위 + 시기별 결정론적 순환 + 소원 인연 우선)
1. **비활성(조건 미달) 항목 숨김**: `disabled === true`인 항목은 메인 6타일에서 제외한다(조건이 열렸을 때만 등장해 불필요한 회색 문구 노이즈 제거; 조건 확인이 필요한 항목은 `더 보기` 시트 하단에 접힌 상태로만 안내 가능).
2. **시기 내 슬롯 위치 고정 (Period-Frozen Snapshot)**:
   - 새로운 성인 허브 시기(`periodKey = "${year}:${age}"`)에 진입할 때 1회 `buildCuratedHubDeck(state)`로 6개 슬롯 구성을 고정한다.
   - 1번째 타일 선택 후 `getAvailableHubActions(nextState)`와 대조해, **이미 실행한 일회성 활동(`career_first_job`, `assets_buy_home`, `rel_find_partner`, `assets_move_independent` 등)**이 다음 상태 목록에서 사라지더라도 해당 슬롯은 합성 `alreadyUsed: true` (`완료`) 상태로 제자리에 유지해 2번째 선택 직전 화면 점프를 막는다.
   - 선택하지 않은 나머지 5칸 중 현금·조건 변동으로 실행 불가(`disabled`)가 된 타일은 자리 이동 없이 제자리에서 비활성(`잔액 부족` 등 짧은 사유)으로 갱신한다.
   - `더 보기` 시트에서 1번째 활동을 실행한 경우에도 메인 6타일 순서는 유지하고 가용 상태만 제자리 갱신한다.
3. **4대 영역 균형 + 결정론적 순환 배정** (`rotIdx = hash(seed, age, slot)`):
   - 상시 활성 행동(`growth_study_finance`, `rel_date_partner`, `career_work_hard`)이나 장기 옵션 전환(`career_pivot_independent`, `career_retire_now`, `assets_move_rural`, `assets_move_seoul`)이 조건부 기회와 가족·친구·멘토 방문을 영구적으로 가리지 않도록 **1티어(실제 열린 핵심 기회) -> 2티어(시기별 순환 풀)**로 분리한다.
   - **슬롯 1 (핵심 일/커리어)**:
     - 1티어: 학생 시기의 `career_first_job`, 처음 열린 `career_pivot_corporate`(이직/전문직 도약).
     - 2티어 순환 풀: `career_negotiate_raise`, `career_work_hard`, `career_pivot_independent`, `career_retire_now`(52세+ 은퇴 옵션은 영구 고정이 아니라 순환 풀에 배치).
   - **슬롯 2 (성장/부업/도전)**:
     - 1티어: `growth_open_arc`(장기 도전 열림).
     - 2티어 순환 풀: `growth_skill_cert`, `career_side_hustle`, `career_work_hard`(슬롯 1 미중복 시), `career_pivot_corporate`.
   - **슬롯 3 (주거/부채 핵심 기회)**:
     - 1티어: `assets_buy_home`(매수 가능 시 최우선 강조), `assets_repay_debt`(부채 상환 가능 시), `assets_move_independent`, `assets_upgrade_jeonse`, `assets_reverse_mortgage`(60세+ 주택연금 가능 시).
     - 2티어 순환 풀: `assets_move_seoul`, `assets_move_rural`, `assets_trim_budget`, `assets_sell_home`, `career_side_hustle`.
   - **슬롯 4 (투자/노후 자산)**:
     - 1티어: `growth_bold_bet`(현금 1,200만+ 승부 가능 시 2턴당 1회 이상 교대 승격), `assets_pension_plan`(연금 미충족·적립 가능 시).
     - 2티어 순환 풀: `growth_study_finance`, `growth_bold_bet`, `assets_pension_plan`, `assets_trim_budget`, `assets_sell_home` (상시 활성 `growth_study_finance`가 매 턴 슬롯 4를 독점하지 않도록 순환).
   - **슬롯 5 (인간관계 — 소원 점수 + 순환으로 6종 방문 손님 모두 등장)**:
     - 1티어: `rel_propose_marriage`(친밀도 68+ 결혼 가능 시 최우선 강조), `rel_plan_child`(자녀 계획 가능 시).
     - 2티어 점수·순환 풀: 활성 관계(`partner`, `child`, `friend`, `mentor`, `mother`, `father`) 및 미혼 시 `rel_find_partner` 중 **마지막 교류 경과 연수(`age - lastInteractedAge`)가 길거나 친밀도가 낮은 대상 + `(seed + age)` 결정론적 순환 보정**으로 선정한다. 이를 통해 연인·배우자뿐 아니라 친구, 멘토, 어머니, 아버지, 자녀 일시 방문 연출이 일반 플레이 중에도 자연스럽게 모두 등장한다.
   - **슬롯 6 (건강과 휴식)**:
     - 1티어: 체력 `< 55` 또는 행복 `< 50`일 때 `career_rest`(가능한 연령대) 또는 `growth_exercise_health` 우선; `2056년+`에서 `growth_bio_clinic` 가능 시 강조.
     - 2티어 순환 풀: `growth_exercise_health`, `career_rest`(52세 미만 또는 은퇴), `growth_legacy_share`(50세+), `growth_bio_clinic`.
4. **빈 슬롯 보충**: 1~6번 슬롯 중 빈 자리가 남으면 아직 선택되지 않은 활성 활동 중 우선순위 순으로 채워 가능한 한 6칸을 채운다.

---

## 4. 다이나믹 메인 스테이지 SVG 확장 설계

수정 대상:
- `apps/web/src/lib/investor-life/avatar-diorama.ts`: `DioramaSceneSpec`에 `habitTraces: HabitTraceCounts`, `reaction?: StageReactionState` 추가.
- `apps/web/src/lib/investor-life/diorama-character-svg.ts`:
  - `pose` 지원: `stand`, `desk_work`(팔을 책상 방향으로 뻗음), `chart_check`(한 손 올려 화면 확인), `workout_lift`(양팔 위로 들어올리고 양손에 덤벨), `greet`(한 손 가볍게 들어 인사), `rest_mug`(한 손에 김이 오르는 찻잔), `celebrate`(양팔 V자 환호).
  - 행동 의상 3종 추가(`athletic_wear`, `home_lounge`, `date_smart`) — 성별 실루엣과 연령대 체격 유지.
  - 캐릭터 머리 위 순수 그래픽 아이콘 말풍선(`buildBubbleIconNodes`): 텍스트 없이 둥근 작은 배지 안에 심볼 SVG(`bulb`, `chart`, `heart`, `sweat`, `tea`, `sparkle`, `key`, `music`)만 렌더링.
- `apps/web/src/lib/investor-life/diorama-svg-builder.ts`:
  - 창밖 하늘/조명 오버레이: `night_study` 시 창문 밤하늘+달+별 & 좌측 책상 스탠드 빛줄기, `warm_sunset` 시 노을빛 창가와 따뜻한 바닥 빛, `morning_fresh` 시 밝은 대각선 햇살, `screen_glow` 시 벽 차트 은은한 발광, `cozy_lamp` 시 천장등 따뜻한 조명 원뿔.
  - 주인공 배치 좌표: 기본 `x = 344`에서 `reaction.characterXOffset` 반영(동거 가족이 있을 때는 안전 범위로 클램프해 겹침 방지).
  - 일시 방문 손님(`buildTemporaryVisitorNodes`): `visitor`가 `'none'`이 아니고 해당 인물이 이미 동거 중이 아닐 때, 손님 유형별 외형(연인·친구·멘토·어머니·아버지·성인 자녀)을 방 안 안전 좌표에 그려 주고 테이블 찻잔 2개를 곁들임.
- `apps/web/src/lib/investor-life/diorama-room-props-svg.ts`:
  - 기존 4축 가구와 충돌하지 않는 전용 구역에 **누적 습관 소품** 배치:
    - `studyWork >= 1`: 책상 위 책탑(1권 -> 3권 -> 책탑+스탠드)
    - `financeInvest >= 1`: 좌측 책상 옆 저축통/장부 -> 벽 미니 수익률 보드 강화
    - `fitness >= 1`: 바닥 앞쪽 요가매트 -> 요가매트+덤벨 -> 물병+케틀벨 추가(기존 `isHealthyVibrant`와 중복 방지 통합)
    - `social >= 1`: 바닥/선반에 폴라로이드 사진 핀업 -> 머그컵 2개 세트
    - `rest >= 1`: 우측 가구 옆 화분 생기 강화 -> 무드등/아로마 캔들 추가
    - `home >= 1`: 벽면 인테리어 액자·열쇠 디테일 강화
- `apps/web/src/styles/investor-life.css`:
  - `[data-il-reaction-key]` 변화 시 주인공과 방문 손님에 부드러운 입장·동작 애니메이션(`il-stage-react-pop`, `320ms cubic-bezier(0.22, 1, 0.36, 1)`), 아이콘 말풍선 은은한 부유(`il-bubble-float`), 조명 부드러운 페이드 추가.
  - `@media (prefers-reduced-motion: reduce)`에서 모든 반응 애니메이션 즉시 비활성화.
- `apps/web/src/components/investor-life/InvestorLifeDioramaSvg.tsx`:
  - 테스트 검증용 데이터 속성 추가: `data-activity`, `data-pose`, `data-lighting`, `data-visitor`, `data-habit-total`.

---

## 5. 선택창 UI와 자동 진행 상태 머신

### 5.1 `InvestorLifeHubPanel.tsx` 전면 개편
제거 항목:
- 4개 탭 바 (`일 커리어`, `자산 주거`, `인간관계`, `성장 도전`)
- 2줄 피드 블록(`InvestorLifeLifeFeed`를 허브 메인에서 제거하고 상단 1줄 반응 요약으로 대체 — 전체 기록은 상단 HUD `기록` 서랍에 유지)
- `[1년 | 2년]` / `[3년 | 5년]` 간격 토글
- 하단 대형 검정 `시간 넘기기 (+N년)` 버튼

신규 구성 (모바일 `280px` 예산 기준 스크롤 제로):
1. **상단 헤더 1줄 (~`26px`)**:
   - 좌측: `1997년` (`font-mono-num` 숫자만) + `윤정우의 20세`
   - 우측: 2칸 진행 점(`● ○`) + `2개 선택` / `1개 더 선택` / `다음 시기로 이동 중` (`data-testid="il-actions-remaining"` 유지해 접근성·테스트 명확화)
2. **동적 결과 1줄 (~`20px`)**:
   - `data-testid="il-hub-reaction-line"` — 선택 전에는 현재 시기 안내 1줄(또는 직전 시기 핵심 1줄), 선택 직후에는 `전공 공부 몰입 — 실력 +4, 체력 -3`처럼 1줄 말줄임(`truncate`)으로 깔끔하게 표시.
3. **2열 3행 대표 타일 6개 (~`182px` 모바일 / 여유 패딩 데스크톱)**:
   - `data-testid="il-hub-tile-grid"` (`grid-cols-2 gap-1.5 lg:gap-2`)
   - 각 타일(`data-testid="il-hub-action-${act.id}"`, `min-h-[54px] lg:min-h-[68px]`):
     - 상단 1줄: 컬러 점 + 짧은 영역 라벨(`일`, `돈`, `집`, `인연`, `건강`, `휴식`) + 우측 초간결 태그(`열림`, `현금 +`, `-90만`, `완료`)
     - 중단: `shortTitle` (굵은 12.5px~13.5px, `break-keep`)
     - 하단(데스크톱 `hidden lg:block`): `shortSub` (11px 1줄 요약)
   - 핵심 열린 기회(`highlighted`)는 `box-shadow` 없이 `border-[var(--brand-coral)] bg-[var(--surface-recessed)]/55`로만 절제 있게 강조.
   - 완료된 타일은 `opacity-55` + `완료` 표시 + 비활성.
4. **초슬림 하단 푸터 1줄 (~`24px`)**:
   - 좌측: `lifeChapterLabel` (1개 선택 완료 시 `바로 다음 시기로` 버튼(`data-testid="il-hub-skip-advance"`)으로 교체 또는 옆에 표시)
   - 우측: `더 보기` 버튼(`data-testid="il-hub-more-toggle"`) + `새 인생 다시 시작` (기존 2단계 확인 가드 유지)

### 5.2 인라인 `더 보기` 시트 (`InvestorLifeHubMoreSheet.tsx`, 신규 분리 컴포넌트)
- `InvestorLifeHubPanel` 내부의 `relative` 컨테이너를 덮는 인라인 시트(`absolute inset-0 z-20`)로 렌더링한다.
- 따라서 **모바일에서도 상단 46~48% 방 캔버스를 전혀 가리지 않으며**, 시트 안에서 자산 배분 프리셋이나 추가 활동을 누르면 곧바로 시트가 닫히고 위쪽 방이 즉시 반응한다.
- 구성:
  - 헤더: `자산 배분과 추가 활동` + `닫기` 버튼(`Escape` 키로도 닫힘)
  - 섹션 1: `자산 배분 바로 바꾸기` 4프리셋 버튼(`data-testid="il-hub-preset-${preset.id}"`) + 현재 비중 1줄 요약 (행동 소모 없음)
  - 섹션 2: `나머지 활동` — 메인 6타일에 없는 활성 활동 리스트(`data-testid="il-hub-action-${act.id}"`)
  - 섹션 3: `인연 한눈에 보기` — 기존 `InvestorLifeRelationsPanel`의 컴팩트 `hub` 리스트 재사용(`data-testid="il-relations-hub"`, 친밀도 바와 개별 만남 버튼 유지)

### 5.3 자동 진행 상태 머신 (`InvestorLifeSim.tsx` & `InvestorLifePlayingStage.tsx`)
- `InvestorLifeSim.tsx`에서 `stageReaction: StageReactionState | null`과 `isAutoAdvancing: boolean` + `autoAdvanceTimerRef`를 단일 진실 원천으로 관리한다.
- **실행 흐름**:
  1. `handleRunHubAction(actionId)` 호출:
     - `isAutoAdvancing` 중이면 중복 실행 차단.
     - `next = runtime.engine.performHubAction(prev, actionId)` 실행.
     - `reaction = deriveStageReactionFromHubAction(prev, next, actionId)` 계산 후 `setStageReaction(reaction)`.
     - **분기 체크**:
       - `next.phase === 'ended'` 또는 `next.turnMode !== 'hub'` (예: 결혼 제안·창업 아크가 즉시 이벤트 카드를 연 경우) -> 타이머를 잡지 않고 즉시 전환.
       - `next.actionsRemaining === 1` (1번째 선택 완료) -> 방과 1줄 요약만 즉시 업데이트하고 2번째 선택을 기다림.
       - `next.actionsRemaining === 0` (2번째 선택 완료) -> `setIsAutoAdvancing(true)` 후 `delayMs` (`prefers-reduced-motion` 시 `450ms`, 기본 `900ms`) 타이머 예약 -> 만료 시 `advanceLifeYears(cur, getDefaultTimeStepYears(cur.age))` 호출.
  2. **즉시 스킵 (`handleFlushAutoAdvance`)**:
     - `isAutoAdvancing === true`일 때 방 캔버스 클릭, 선택창 빈 영역 클릭, 또는 `Enter`/`Space` 키 입력 시 즉시 타이머를 취소하고 `advanceLifeYears` 실행.
  3. **1개만 고르고 바로 넘기기 (`handleSkipRemainingAndAdvance`)**:
     - `actionsRemaining === 1` 상태에서 하단 `바로 다음 시기로` 클릭 시 즉시 `advanceLifeYears(cur, getDefaultTimeStepYears(cur.age))` 실행.
  4. **안전 정리**:
     - 재시작(`handleRollBirth`), 언마운트, `phase !== 'playing'` 전환 시 `clearTimeout(autoAdvanceTimerRef.current)`와 `setIsAutoAdvancing(false)` 보장.
     - 이벤트 선택(`handleChoose`) 시에도 `deriveStageReactionFromEventChoice(prev, next)`로 `stageReaction`을 갱신해 0~19세 및 성인기 돌발 이벤트에도 즉각 방 반응이 살아 있게 한다.

---

## 6. 단계별 구현 계획 (Implementation Plan)

### Step 1: 엔진 상태 및 순수 로직 계층 구축
- `apps/web/src/lib/investor-life/types.ts`: `HabitTraceCounts`, `StageReactionState` 관련 타입 및 `LifeSimState.habitTraces`, `DioramaLifeSnapshot.habitTraces` 추가.
- `apps/web/src/lib/investor-life/stage-reaction.ts`: 신규 생성 — `actionId`별 다이나믹 반응 매핑, 이벤트 선택 마이크로 반응 매핑, `habitTraces` 누적 헬퍼.
- `apps/web/src/lib/investor-life/hub-deck.ts`: 신규 생성 — `buildCuratedHubDeck(state)` 6타일 선정기 + 짧은 모바일/데스크톱 라벨 매핑 + `overflowActions` 분리.
- `apps/web/src/lib/investor-life/engine-core.ts` & `diorama-album.ts`: 초기 `habitTraces` 생성, `performHubAction` / `resolveYearlyChoice`에서 `habitTraces` 누적 및 스냅샷 복사. `advanceLifeYears`에서 부모님 별세(`rel_pass_*`) `lifeFeed` 항목 발생 시 동일한 내용의 마일스톤 `ChronicleEntry`(재무 변화 0)를 `chronicle`에도 기록해 `연대기` 서랍에서 유실되지 않도록 보장.

### Step 2: 다이나믹 디오라마 SVG 렌더링 확장
- `apps/web/src/lib/investor-life/avatar-diorama.ts`: `DioramaSceneSpec`에 `habitTraces`, `reaction` 연결.
- `apps/web/src/lib/investor-life/diorama-character-svg.ts`: 7종 포즈(`stand`, `desk_work`, `chart_check`, `workout_lift`, `greet`, `rest_mug`, `celebrate`), 3종 행동 의상(`athletic_wear`, `home_lounge`, `date_smart`), 비텍스트 아이콘 말풍선 SVG 구현.
- `apps/web/src/lib/investor-life/diorama-svg-builder.ts`: `lighting` 6종 창밖·실내 조명, 주인공 안전 위치 이동, 일시 방문 손님 6종(`partner_date`, `friend`, `mentor`, `mother`, `father`, `adult_child`) 렌더링.
- `apps/web/src/lib/investor-life/diorama-room-props-svg.ts`: 6개 습관 버킷 누적 소품(책탑, 차트/저축통, 운동기구, 사교 찻잔/폴라로이드, 화분/무드등, 집 열쇠 액자)을 기존 가구와 비충돌 좌표에 통합.
- `apps/web/src/components/investor-life/InvestorLifeDioramaSvg.tsx` & `apps/web/src/styles/investor-life.css`: 데이터 속성(`data-activity`, `data-pose`, `data-lighting`, `data-visitor`, `data-habit-total`) 및 `prefers-reduced-motion` 준수 반응 애니메이션 추가.

### Step 3: 선택창 2x3 타일 UI, 인라인 `더 보기` 시트, 자동 진행 연결
- `apps/web/src/components/investor-life/InvestorLifeHubMoreSheet.tsx`: 신규 생성 — 방을 가리지 않는 인라인 `더 보기` 시트(자산 배분 4버튼 + 나머지 활동 + 인연 목록).
- `apps/web/src/components/investor-life/InvestorLifeHubPanel.tsx`: 4개 탭·1년 2년·시간 넘기기 제거, 2x3 대표 타일 + 2점 진행 표시 + 1줄 결과 요약 + `바로 다음 시기로` + `더 보기` 시트 적용.
- `apps/web/src/components/investor-life/InvestorLifeSim.tsx` & `InvestorLifePlayingStage.tsx`: `stageReaction` 상태, `0.9초` 자동 진행 타이머 + 즉시 스킵 핸들러, 단축키 `1~6` / `Enter` / `Space` / `Escape` 연결, `InvestorLifeDrawer`의 `만나러 가기` 액션이 `더 보기` 시트의 인연 영역을 열도록 연동.

### Step 4: 테스트 확장, 모바일/데스크톱 실화면 검증 및 품질 게이트
- 단위 테스트 확장(`apps/web/tests/investor-life-avatar-diorama.test.ts` 및 신규 `apps/web/tests/investor-life-hub-deck.test.ts`):
  - `buildCuratedHubDeck`이 전 연령대(20세 학생, 30대 직장인, 40대 자가, 60대 은퇴 등)에서 조건 미달 항목을 메인 6타일에서 제외하고 핵심 열린 기회를 우선 배치하는지 검증.
  - `habitTraces` 누적 및 스냅샷 저장 검증.
  - 모든 `actionId`에 대해 `deriveStageReactionFromHubAction`이 유효한 포즈·조명·방문자·아이콘을 생성하고 SVG가 깨지지 않는지 검증.
- E2E 테스트 마이그레이션(`apps/web/e2e/investor-life-flow.spec.ts`):
  - 데스크톱: 4개 탭 및 `1년 2년` / `시간 넘기기` 부재 확인, 6타일 표시, 1번째 선택 시 `data-activity`/`data-pose` 즉각 변화 확인, 2번째 선택 후 `0.9초` 자동 진행 및 클릭 스킵 검증, `더 보기` 시트에서 자산 배분·개별 인연 실행 검증, 전 생애 완주 및 성장 앨범 반영 검증.
  - 모바일(`360x640`, `390x664`, `390x780`): 6개 타일 전체가 스크롤 없이 하단 독 안에 들어가고 상단 방 비율(`0.40~0.55`) 유지, `더 보기` 시트가 상단 방을 가리지 않음, `overflowPx <= 1`, `unauthorizedShadows = []`, `monoHangul = []`, 라이트/다크 모드 통과 검증.
- 최종 게이트: `npm run lint`, `npm run typecheck`, `vitest`, `npm run build`, Playwright E2E + 실제 브라우저 스크린샷 시각 검토.
