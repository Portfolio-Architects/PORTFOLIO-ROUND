# 라운드 프로젝트 작업 및 배포 규칙

## 커밋·푸시 완료 기준 (필수)

이 프로젝트의 Cloudflare Pages(`portfolio-round`, 도메인 `https://roundfolio.net/`)는 GitHub `main` 푸시 웹훅만으로 자동 배포가 보장되지 않는다.

- 사용자가 이 프로젝트에서 `커밋 푸시` 또는 `main` 푸시를 요청하면 `git push origin main`에서 작업을 끝내지 않는다.
- 반드시 **① `git commit` 및 `git push origin main` → ② Cloudflare Pages(`portfolio-round`) 프로덕션 배포 확인 또는 트리거 및 완료 대기 → ③ 실서버(`https://roundfolio.net/`) 반영 검증**까지 한 세트로 완료한 뒤 보고한다.
- 구체적인 API 호출과 검증 절차는 `.agents/skills/deploy-round-pages/SKILL.md` 스킬을 따라 실행한다.
- 배포가 실패하거나 인증·권한 문제로 트리거할 수 없으면 성공으로 보고하지 않고 실패 단계와 로그를 그대로 전달한다.
- 한국어 글쓰기·제목 규칙은 기존 `AGENTS.md`에 유지하고, 인프라·개발 운영 규칙은 `AGENTS.md`가 아닌 이 파일(`GEMINI.md`)에 기록한다. (`AGENTS.md`는 `packages/pipeline/src/ai/prompts.ts`가 AI 글쓰기 프롬프트로 직접 읽는다.)

## UI·컴포넌트 정보 밀도 규칙 (필수)

- **불필요한 보조 캡슐·메타 뱃지 금지**: 축 눈금·막대 숫자·종목 칩·발행일 등 화면에 이미 드러난 정보를 중복 설명하는 캡슐·뱃지(`로그 스케일 (눈금당 10배, 단위 개)`, `최신 리포트`, `비교표·그래프`, `한국 상장사 (KRX)`의 괄호 중복 등)를 임의로 추가하지 않는다. (독자가 글 길이를 가늠하는 데 직접 도움이 되는 `약 N분` 같은 실용 정보는 캡슐 없이 담백한 텍스트로 표기 가능)
- **불필요한 내부 구현·출처 안내 배제**: 사용자가 알아야 할 법적 면책 문구(`참고용 지표이며 매매 권유가 아닙니다.`)만 간결히 표기하고, 데이터 제공처나 내부 집계 방식(`Yahoo Finance 일봉 기준`, `초기 기록`의 `최근 복기` 뱃지 등)을 화면에 굳이 노출하지 않는다.
- **UI 라벨은 짧고 직관적인 일상 명사 우선**: `누적 2차 연쇄 브리핑 타임라인` 같은 긴 내부 용어 대신 `관련 리서치 노트`, `시장 자금 흐름`, `이전으로`, `라운드 홈`처럼 용도가 바로 보이는 간결한 표현을 쓴다.
- **최소 요소 원칙**: 새 카드·차트·헤더를 만들 때 "독자가 이 화면에서 꼭 봐야 하는 정보인가?"를 먼저 걸러내고, 꼭 필요하지 않은 필터·캡슐·설명은 처음부터 넣지 않는다.
- **AI 슬롭 콜아웃 박스 금지**: 둥근 테두리 + 회색/베이지 배경 음영 + 두꺼운 컬러 왼쪽 선(`border-l-[3px]`)을 겹친 전형적인 AI 콜아웃 박스 스타일을 쓰지 않는다. 출처·요약·보조 영역은 얇은 수평 구분선(hairline)과 타이포그래피 위계로 담백하게 정리한다.

## 해외 종목 ADR 우선 표기 규칙 (필수)

- 일본·유럽·대만·중국 등 해외 상장사를 DB에 등록하거나 글·종목 칩·표에 표기할 때, **미국 주요 거래소(NYSE·NASDAQ)에 정식 ADR이 상장된 기업은 본국 티커 대신 미국 ADR을 우선 표기·연결**한다. (예: 토요타 자동차 `TSE:7203` 대신 `NYSE:TM` / TSMC `NYSE:TSM` / ASML `NASDAQ:ASML` / 소니 `NYSE:SONY` / 혼다 `NYSE:HMC` / 노보 노디스크 `NYSE:NVO`)
- 미국 정규 거래소 상장 ADR 없이 장외(OTC) ADR만 존재하는 기업은 본국 정규 거래소 티커를 그대로 유지한다. (예: 무라타 제작소 `TSE:6981`, 도쿄일렉트론 `TSE:8035`, BYD `HKEX:1211`, 에어버스 `EURONEXT:AIR`)

## 실패 기록 및 훅 환류 규칙 (필수)

- 배포 실패, 실서버 회귀, 에이전트 금지 규칙 위반, 외부 API 변경 등 반복 가능한 오류가 발생하면 `docs/incidents/LOG.md`에 `docs/incidents/TEMPLATE.md` 형식으로 기록한다.
- 모든 이슈는 단순 수정으로 닫지 않고 `scripts/hooks/guard-rules.mjs`(실시간 에이전트·Git 훅), 정적 감사/회귀 테스트, `.agents/skills/` 또는 규칙 문서 중 최소 1곳에 구조적 재발 차단 패치를 연결한 뒤 `verified`로 닫는다.
- 로컬 작업 환경에서는 `npm run hooks:install`로 `.githooks/`를 활성화하며, `--no-verify`로 훅을 우회하지 않는다.

## 로컬·Remote 병행 작업 규칙 (필수)

로컬 PC와 Antigravity Remote Agents(클라우드)는 같은 GitHub 저장소를 각각 복제한 독립 작업공간이므로, 동시 작업 시 아래 3원칙을 반드시 지킨다.

1. **브랜치 분리**: Remote 환경에서는 `main`에 직접 커밋·푸시하지 않고 `npm run branch:start -- feat <주제>` (또는 `editorial`/`fix`/`db`)로 작업 브랜치를 분기한 뒤 PR로 병합한다. (`pre-push`와 에이전트 가드가 Remote의 `main` 직접 푸시를 차단·확인한다.)
2. **영역 분리**: 동시 작업 시 한쪽은 UI·기능 코드(`apps/web/src`, `packages`), 다른 쪽은 글 리서치·초안·문서(`editorial`, `docs`, `tasks`)처럼 수정 영역이 겹치지 않게 나눈다. 작업 전·중간에 `npm run sync:check`로 다른 원격 브랜치와의 파일·공용 누적 파일(`AGENTS.md`, `editorial/taste-profile.json`, `package-lock.json`) 겹침을 점검한다.
3. **D1 마이그레이션·원격 DB 단일 쓰기**: `apps/web/migrations/NNNN_*.sql` 추가와 `wrangler d1 ... --remote` 쓰기는 한 번에 한 환경에서만 수행한다. 한쪽이 `main` 푸시와 원격 D1 반영을 끝낸 뒤, 다른 쪽은 `git pull --rebase origin main`과 `npm run sync:check`로 최신 상태를 확인하고 이어서 진행한다.
- Remote 새 대화 환경은 `.agents/environment.json`으로 의존성 설치·공유 패키지 빌드·`.githooks` 활성화를 자동 부트스트랩한다.


