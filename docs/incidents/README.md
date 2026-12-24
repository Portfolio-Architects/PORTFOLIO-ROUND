# 라운드 실패 기록 및 규칙·훅 환류 체계 (`docs/incidents/`)

이 디렉터리는 실서버 장애, 배포 실패, 에이전트 규칙 위반/오작동, 외부 API 변경, 반복 회귀 버그를 기록하고 **기계적 차단 장치로 환류**하기 위한 단일 기록소(SSOT)다.

## 기록 대상

- Cloudflare Pages 배포 실패 또는 `https://roundfolio.net/` 실서버 오류·회귀
- 에이전트가 `AGENTS.md`·`GEMINI.md` 금지 제약을 어겼거나 위험한 명령을 시도한 사례
- D1 마이그레이션, 외부 데이터 API(Yahoo, SEC, OpenDART, Finnhub, GA4/GSC), 템플릿 동기화 드리프트 등 반복 가능한 구조적 문제
- 자동 RSI 사이클(`editorial/app-rsi-taste.json`)만으로는 포착되지 않는 운영·프로세스 실수

## 상태 생명주기

- `open`: 원인 파악 또는 즉시 조치만 끝났고 구조적 재발 차단 패치가 아직 없음
- `patched`: 아래 환류 대상 중 최소 1곳에 재발 방지 패치를 반영함
- `verified`: 패치 후 자동 테스트·훅·CI 또는 실서버 검증까지 통과함

## 환류 완료 기준 (Closing Rule)

모든 이슈는 단순 "수정 완료"로 닫지 않는다. 아래 4개 환류 계층 중 **최소 1개 이상(가능하면 기계적 차단 우선)**에 패치 근거(파일 경로·규칙 ID·테스트명)를 연결해야 `patched` 또는 `verified`로 전환한다.

1. **실시간 차단 훅 (최우선):** `scripts/hooks/guard-rules.mjs`에 규칙 추가 (`incidentId` 명시 → `.agents/hooks.json` 및 `.githooks/pre-commit`에 즉시 반영)
2. **정적 감사·CI 게이트·회귀 테스트:** `scripts/app-rsi/collectors/static-audit.ts`, `.github/workflows/deploy-pages.yml`, `apps/web/tests/`
3. **도메인 실행 스킬:** `.agents/skills/*/SKILL.md`
4. **선언 규칙 문서:** `AGENTS.md`, `GEMINI.md`, `editorial/app-rsi-taste.json`

## 작성 절차

1. `docs/incidents/TEMPLATE.md` 형식을 복사해 `docs/incidents/LOG.md` 최상단(최신순)에 새 엔트리(`INC-YYYYMMDD-NN`)를 추가한다.
2. 상단 요약 인덱스 테이블에 ID, 일자, 영역, 상태, 환류 패치 링크를 등록한다.
3. 훅이나 테스트 패치 후 `npm run lint`, `npm run typecheck`, `npm test`를 통과시키고 상태를 `verified`로 갱신한다.
