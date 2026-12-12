# 다음 글생성 파이프라인 RSI 개선 제안서

생성 시각 2026-12-11T17:30:21.350Z / 생성기 deterministic

## 사이클 목표와 근거

**글생성 파이프라인 회귀 검증 유지와 신규 수정 로그 정기 반영**

현재 골든 벤치마크, 2단계 프리필터, AGENTS 문체 게이트, 취향 배선이 모두 기준선을 충족한다. 다음 사이클에서는 운영자 수정 로그 추출과 파이프라인 단위 테스트 회귀 점검을 정기 실행한다.

- 대상 축: feedback_loop, taste_wiring
- 연결 병목 ID: `pipeline_steady_state_maintenance`

## 기대 지표 변화

- 골든 벤치마크 100% 및 공개 필드 격리 0건 유지
- 신규 briefing_edit_logs 미처리 0건 상태 유지

## 실행 단계

### 1단계

- 작업: 로컬 또는 원격 briefing_edit_logs에서 신규 수정 diff 후보를 추출해 editorial/taste-profile.json 반영 여부를 점검한다.
- 대상 파일: `editorial/taste-profile.json`, `editorial/pipeline-rsi-state.json`
- 검증: `npm run rsi:pipeline -- --extract-edits --local`

### 2단계

- 작업: 전체 파이프라인 하드 게이트와 단위 테스트를 실행해 회귀가 없음을 확인한다.
- 대상 파일: `packages/pipeline/src/ai/gates.ts`, `packages/pipeline/src/ai/prompts.ts`
- 검증: `npm run rsi:pipeline -- --verify --record-cycle --update-report`

## 회귀 방어와 롤백 계획

- 롤백 방법: 실패 시 --cycle 자동 스냅샷 롤백 또는 git checkout -- editorial/taste-profile.json editorial/pipeline-rsi-state.json 으로 복원한다.
- 회귀 방어: npm run typecheck --workspace=packages/pipeline && npm test --workspace=packages/pipeline 통과
- 회귀 방어: editorial/taste-profile.json 스키마 검증 및 writing_only UI 누출 0건 유지
