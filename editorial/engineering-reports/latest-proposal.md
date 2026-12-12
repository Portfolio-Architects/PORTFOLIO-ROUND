# 다음 앱 단위 RSI 개선 제안서

생성 시각 2026-12-11T17:33:03.955Z / 생성기 deterministic / 대상 도메인 앱 공통 구조와 품질 게이트

## 사이클 목표와 근거

**검증된 기준선 대비 예산 상한 조이기와 E2E 회귀 검증 강화**

현재 보고서에 열린 병목이 없으므로 번들 크기와 정적 위생 예산을 한 단계 조이고 E2E 검증으로 회귀 방어선을 강화한다.

- 대상 축: test_verification, rsi_operations
- 연결 병목 ID: `budget_ratchet_opportunity`

## 기대 지표 변화

- app-engineering-budgets.json 예산 상한 1단계 강화
- Playwright E2E 전 시나리오 통과 확인

## 실행 단계

### 1단계

- 작업: npm run rsi:app -- --ratchet --apply 로 현재 실측 기준에 맞춰 예산을 강화한다.
- 대상 파일: `editorial/app-engineering-budgets.json`
- 검증: `npm run rsi:app -- --verify --offline`

### 2단계

- 작업: Playwright 데스크톱과 모바일 E2E 스위트를 실행해 회귀가 없음을 확인한다.
- 대상 파일: `apps/web/e2e/public-flow.spec.ts`, `apps/web/e2e/tools-flow.spec.ts`
- 검증: `npm run test:e2e`

## 회귀 방어와 롤백 계획

- 롤백 방법: git checkout -- editorial/app-engineering-budgets.json 으로 직전 예산 기준선으로 복원한다.
- 회귀 방어: npm run lint 및 npm run typecheck 0 errors 유지
- 회귀 방어: 전체 단위 테스트 수 감소 금지 및 억제 주석 증가 0건
