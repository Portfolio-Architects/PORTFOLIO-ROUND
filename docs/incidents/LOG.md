# 라운드 실패 및 규칙·훅 환류 로그

> 새 이슈 기록 규칙과 템플릿은 [README.md](./README.md) 및 [TEMPLATE.md](./TEMPLATE.md) 참고.

## 이슈 인덱스

| ID | 일자 | 심각도 | 영역 | 상태 | 요약 | 구조적 환류 패치 |
| --- | --- | --- | --- | --- | --- | --- |
| `INC-20261224-02` | 2026-12-24 | P3 | `editorial` | `verified` | `docs/writing-kit/` 18일 규칙 드리프트 및 자동 검증 부재 | `scripts/hooks/check-writing-kit-sync.mjs`, `.githooks/pre-commit`, `deploy-pages.yml` |
| `INC-20261224-01` | 2026-12-24 | P2 | `deploy` / `hooks` | `verified` | `deploy-pages.yml` 검증 게이트 미연동 및 로컬·에이전트 실시간 차단 훅 부재 | `.agents/hooks.json`, `.githooks/*`, `scripts/hooks/guard-rules.mjs`, `deploy-pages.yml` |

---

## INC-20261224-02: `docs/writing-kit/` 범용 스타터팩 18일 드리프트

| 항목 | 내용 |
| --- | --- |
| **ID** | `INC-20261224-02` |
| **발생일** | `2026-12-24` |
| **심각도** | `P3 (운영·문서 드리프트)` |
| **영역** | `editorial` |
| **상태** | `verified` |

### 1. 증상
- 루트 `AGENTS.md`와 `editorial/taste-profile.json`은 `2026-12-23`까지 승격 규칙이 누적된 반면, `docs/writing-kit/AGENTS.md`와 `docs/writing-kit/taste-profile.json`은 `2026-12-05` 버전에 멈춰 18일간 드리프트가 발생했다.

### 2. 근본 원인
- `docs/writing-kit/`은 라운드 전용본과 분리된 범용 스타터팩이지만, 스키마·도메인 누출·갱신 일자 차이를 점검하는 자동 검증 스크립트가 없어 운영 규칙 갱신 시 백포트 여부를 놓쳤다.

### 3. 기존 게이트가 못 잡은 이유
- `scripts/app-rsi/collectors/rsi-bridge.ts`는 `editorial/taste-profile.json`만 검사하고 `docs/writing-kit/`은 검사하지 않았다.

### 4. 즉시 조치
- `2026-12-23`에 승격된 범용 글쓰기 규칙 4건(전문 용어 일상 동작 번역, 부제 기계적 요약 꼬리 배제, 자가 참조·뻔한 상식 도입 제거, 작성자 말맛 보존)을 범용 예시로 백포트하고 `docs/writing-kit/README.md`에 경계를 명시했다.

### 5. 구조적 환류 패치
- [x] **실시간 훅 / 커밋 훅:** `.githooks/pre-commit`(`scripts/hooks/git-pre-commit.mjs`)에서 `AGENTS.md`, `editorial/taste-profile.json`, `docs/writing-kit/*` 변경 시 `check-writing-kit-sync.mjs` 자동 실행
- [x] **CI·회귀 테스트:** `scripts/hooks/check-writing-kit-sync.mjs`, `npm run check:writing-kit`, `deploy-pages.yml`의 `quality-gate` 잡, `apps/web/tests/hooks-and-writing-kit.test.ts` 추가
- [x] **도메인 스킬:** `.agents/skills/round-research-editorial/SKILL.md`에 규칙 갱신 후 `npm run check:writing-kit` 실행 단계 명시

### 6. 재발 방지 검증 명령
```bash
npm run check:writing-kit
npm test --workspace=apps/web -- hooks-and-writing-kit
```

---

## INC-20261224-01: CI 배포 게이트 미연동 및 실시간 차단 훅 부재

| 항목 | 내용 |
| --- | --- |
| **ID** | `INC-20261224-01` |
| **발생일** | `2026-12-24` |
| **심각도** | `P2 (품질 게이트 누락·회귀)` |
| **영역** | `deploy` / `hooks` |
| **상태** | `verified` |

### 1. 증상
- `push: main` 시 `.github/workflows/deploy-pages.yml`과 `.github/workflows/engineering-report.yml`이 병렬 독립 실행되어, 품질 게이트가 실패해도 Cloudflare Pages 프로덕션 배포가 막히지 않는 구조였다.
- 로컬 Git 훅(`.githooks`)과 에이전트 훅(`.agents/hooks.json`)이 없어 시크릿 파일 수정·억제 주석 추가·금지 UI 패턴·`--no-verify` 우회를 편집·커밋 시점에 차단하지 못했다.

### 2. 근본 원인
- 프로젝트 착수 단계의 검증이 사후 실행형 RSI 리포트(`npm run rsi:app`)와 CI 진단 잡 중심으로만 발전했고, 편집·커밋·푸시·배포 직전의 동기식 차단 게이트로 연결되지 않았다.

### 3. 기존 게이트가 못 잡은 이유
- `deploy-pages.yml`에 선행 `needs:` 의존 잡이 없었고, `.git/hooks/`에는 기본 `.sample` 파일만 존재했으며 `.agents/hooks.json`이 미구성 상태였다.

### 4. 즉시 조치
- `.agents/hooks.json`, `.githooks/pre-commit`, `.githooks/pre-push`, `scripts/hooks/guard-rules.mjs`·`agent-guard.mjs`·`git-pre-commit.mjs`·`git-pre-push.mjs`를 구축하고 `deploy-pages.yml`에 `quality-gate` 선행 잡을 결합했다.

### 5. 구조적 환류 패치
- [x] **실시간 훅 (`scripts/hooks/guard-rules.mjs`):** `no-verify-bypass` (`incidentId: INC-20261224-01`) 포함 시크릿·억제주석·포커스테스트·금지UI·강제푸시 규칙 SSOT 구축
- [x] **CI·회귀 테스트:** `.github/workflows/deploy-pages.yml`에 `quality-gate` → `deploy-pages` 의존성 연결(비상 롤백용 `skip_gate` 포함), `apps/web/tests/hooks-and-writing-kit.test.ts` 추가
- [x] **도메인 스킬:** `.agents/skills/deploy-round-pages/SKILL.md`에 `quality-gate` 준수 및 Cloudflare MCP 부재 시 폴백 절차 반영
- [x] **선언 규칙:** `GEMINI.md`에 실패 기록 및 훅 환류 규칙 추가

### 6. 재발 방지 검증 명령
```bash
npm run hooks:install
npm test --workspace=apps/web -- hooks-and-writing-kit
npm run rsi:app -- --verify --offline --no-history --with-pipeline
```
