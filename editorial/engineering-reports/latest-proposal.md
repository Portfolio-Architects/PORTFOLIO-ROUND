# 다음 앱 단위 RSI 개선 제안서

생성 시각 2026-12-10T07:44:52.744Z / 생성기 deterministic / 대상 도메인 투자 인생 시뮬레이션

## 사이클 목표와 근거

**투자 인생 시뮬레이션 핵심 병목 해소 (투자 인생 시뮬레이션 클라이언트 번들 예산 초과)**

[high] 투자 인생 시뮬레이션 클라이언트 번들 예산 초과: Largest client chunk _astro/InvestorLifeSim.GfLCmAxT.js (304.1 KB gzip / 1081.9 KB raw) exceeds budget 160 KB

- 대상 축: performance_bundle
- 연결 병목 ID: `perf_investor_life_bundle_oversized`

## 기대 지표 변화

- 투자 인생 시뮬레이션 클라이언트 번들 예산 초과 해소 (Largest client chunk _astro/InvestorLifeSim.GfLCmAxT.js (304.1 KB gzip / 1081.9 KB raw) exceeds budget 160 KB -> 정상 기준 충족)

## 실행 단계

### 1단계

- 작업: 투자 인생 이벤트 데이터 풀과 차트·아카이브 UI를 동적 import로 지연 분할해 초기 하이드레이션 JS를 줄인다.
- 대상 파일: `apps/web/src/components/investor-life/InvestorLifeSim.tsx`, `apps/web/src/lib/investor-life/engine.ts`
- 검증: `npm run rsi:app -- --verify --offline`

## 회귀 방어와 롤백 계획

- 롤백 방법: 개선 커밋 전 git diff 범위만 되돌리고 npm run rsi:app -- --verify --offline 로 기준선 복원을 확인한다.
- 회귀 방어: npm run lint && npm run typecheck && npm test && npm run build 전부 통과
- 회귀 방어: editorial/app-engineering-budgets.json 예산 완화 금지 및 억제 주석 증가 0건
- 회귀 방어: 기존 단위 테스트 개수 감소 금지 및 E2E 핵심 플로우 유지
