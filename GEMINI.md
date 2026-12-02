# 라운드 프로젝트 작업 및 배포 규칙

## 커밋·푸시 완료 기준 (필수)

이 프로젝트의 Cloudflare Pages(`portfolio-trade`)는 GitHub `main` 푸시 웹훅만으로 자동 배포가 보장되지 않는다.

- 사용자가 이 프로젝트에서 `커밋 푸시` 또는 `main` 푸시를 요청하면 `git push origin main`에서 작업을 끝내지 않는다.
- 반드시 **① `git commit` 및 `git push origin main` → ② Cloudflare Pages(`portfolio-trade`) 프로덕션 배포 확인 또는 트리거 및 완료 대기 → ③ 실서버(`https://portfolio-trade.pages.dev/`) 반영 검증**까지 한 세트로 완료한 뒤 보고한다.
- 구체적인 API 호출과 검증 절차는 `.agents/skills/deploy-round-pages/SKILL.md` 스킬을 따라 실행한다.
- 배포가 실패하거나 인증·권한 문제로 트리거할 수 없으면 성공으로 보고하지 않고 실패 단계와 로그를 그대로 전달한다.
- 한국어 글쓰기·제목 규칙은 기존 `AGENTS.md`에 유지하고, 인프라·개발 운영 규칙은 `AGENTS.md`가 아닌 이 파일(`GEMINI.md`)에 기록한다. (`AGENTS.md`는 `packages/pipeline/src/ai/prompts.ts`가 AI 글쓰기 프롬프트로 직접 읽는다.)
