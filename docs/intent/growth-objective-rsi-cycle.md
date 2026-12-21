# 라운드 목적함수 기반 통합 성장 RSI 확정 의도 (Statement of Intent)

- **작성일:** 2026-12-21
- **대상 서비스:** 라운드 (`https://roundfolio.net/`)
- **상태:** 확정 및 1차 시동 (하네스·에디터 배선 + 실측 기준선 진단 + 로드맵 `#1` 첫 초안 `draft` 적재)
- **연관 설계 문서:** [`docs/superpowers/specs/2026-12-21-growth-objective-rsi-design.md`](../superpowers/specs/2026-12-21-growth-objective-rsi-design.md)

## 1. 목표 (Outcome)

외부 홍보나 유료 마케팅 없이 **구글·네이버 오가닉 검색 유입(GSC 노출·클릭)을 늘리고, 1~2개월 내 구글 애드센스 1차 심사 통과 조건(1,500자+ 발행 글 20편 및 준비도 게이트)을 달성**하는 **병목 기반 통합 성장 RSI 사이클**을 가동한다.

1. **2층 목적함수 계측 (`npm run rsi:growth`):** 즉시 반응하는 **선행 준비도(0~100점)**와 1~4주 시차가 있는 **후행 실측 성장(GSC·GA4, 0~100점)**을 분리 채점하고, 최우선 병목(P0~P4)과 다음 실행 액션을 결정적으로 선정한다.
2. **AI 초안 생성·사용자 검수 발행 경계 확립:** RSI가 `AGENTS.md`·`GEMINI.md` 규약과 1,500자+·차트 DSL·내부링크 5중 게이트를 통과한 에버그린 초안을 D1 `status='draft'`로만 적재하고, 운영자가 웹 인라인 에디터에서 검수·수정 후 원클릭 발행한다.
3. **수정 diff 자동 학습 루프 연결:** 초안 검수 중 웹 인라인 에디터에서 수정한 내용은 기존 `briefing_edit_logs`에 자동 기록되어 `pipeline-rsi`와 다음 초안 품질에 피드백된다.
4. **1편 E2E 검증 후 Batch 1 전개:** 1차 시동에서는 하네스·에디터 배선, 실측 기준선 진단, 로드맵 `#1`(`us-stock-dependent-1m-deduction-minor-gift`) 1편의 `draft` 적재까지 완료해 전체 루프를 검증한 뒤 `#2~#7` Batch 1으로 확장한다.

## 2. 대상 사용자 (User)

- **최종 독자:** 구글·네이버에서 해외주식 양도세 부양가족 기준, 국내상장 미국 ETF 실부담비용, 2026년 연금 외국납부세액공제, 가계금융복지조사 순자산, 은퇴 적정생활비 등 실전 절세·자산관리·밸류체인 키워드를 검색해 들어오는 한국 개인 투자자 및 직장인
- **1인 운영자(에디터):** 실서버에서 초안을 비공개로 미리보고, 드래그 인라인 수정·모달 편집으로 문구를 다듬은 뒤 원클릭으로 발행하는 운영자

## 3. 왜 지금인가 (Why Now)

- 내부 품질 RSI 3종(앱 엔지니어링 `100/100`, 글생성 파이프라인 `100/100`, 투자 인생 시뮬 `98.18/100`)은 이미 포화 상태인 반면, 실제 사업 목표인 GSC 오가닉 유입(28일 클릭 1건·노출 33건)과 발행 콘텐츠 볼륨(5편/20편)이 진짜 병목으로 남아 있다.
- 기존 Phase 0 코드 동결 방식만으로는 1인 운영자가 15편 이상의 고밀도 에버그린 글을 백지에서 매주 작성하기 어려우므로, 기존 일일 뉴스 파이프라인의 산문 격리 불변식을 깨지 않는 별도 에버그린 `draft` 적재 경로와 웹 인라인 검수·발행 배선이 필요하다.

## 4. 확정된 6대 결정사항

1. **최상위 목적함수:** 오가닉 검색 유입 증가와 애드센스 1차 심사 통과 (GSC 노출·클릭 + 20편 발행·준비도).
2. **핵심 개선 범위:** 병목 기반 통합 성장 RSI (목적함수로 최대 병목을 판별해 콘텐츠 준비·발행과 직결된 SEO·전환 수정만 실행).
3. **콘텐츠 역할 경계:** AI 초안 생성 허용 + 사용자 편집·발행 (RSI는 `draft`만 적재하며 절대 자동 발행하지 않음).
4. **계측·판정 체계:** 경량 목적함수 CLI(`npm run rsi:growth`) + 2층 점수판 (선행과 후행 분리 계측, 최대 병목 자동 선정).
5. **초안 검수·발행 워크플로우:** D1 `draft` 적재 → 에디터 로그인 시에만 `/briefings/[slug]` 미리보기·인라인 수정·원클릭 발행(비로그인·봇은 무조건 404 + `no-store`) → 수정 diff `briefing_edit_logs` 자동 학습.
6. **1차 완료 범위:** 하네스·에디터 배선 + 실측 기준선 진단 + 로드맵 `#1` 첫 초안 1편 `draft` 적재.

## 5. 성공 기준 (Success Criteria)

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm test`, `npm run rsi:pipeline -- --in-process`, `npm run report:engineering -- --prod-url https://roundfolio.net` 전부 통과 및 `app-rsi` `100/100`, `pipeline-rsi` `100/100` 유지.
- `editorial/app-engineering-budgets.json` 예산(클라이언트 JS ≤ 420KB, 워커 ≤ 625KB, CSS ≤ 25KB, 800줄 초과 파일 ≤ 8개, 억제 주석 0건) 엄수.
- 비로그인 요청(및 `?edit=1` 포함)이 `draft` 슬러그에 접근 시 HTTP 404 + `Cache-Control: no-store` 반환, `/sitemap.xml`·`/rss.xml`·공개 피드 0건 노출.
- `POST /api/ingest/editorial-draft`는 `status='draft'`, `published_at=NULL`만 허용하며 기존 `published`/`archived` 슬러그는 HTTP 409로 차단.
- 로드맵 `#1` 초안이 5중 자동 품질 게이트(`draft-validator`)를 통과해 프로덕션 D1에 `draft`로 적재되고, `npm run rsi:growth` 실측 기준선 리포트가 `P1` 검수 대기 초안을 정확히 지목.

## 6. 제약 조건 (Constraints)

- 신규 D1 마이그레이션 추가 금지(기존 15개 유지), `/admin` 라우트 부활 금지, 기존 `/api/ingest/drafts` 산문 격리 불변식 무변경 유지.
- AI·CLI·API가 `status='published'`로 직접 글을 발행하거나 기존 발행 글을 덮어쓰는 행위 금지.
- 운영 D1 `site_texts`(`about.contact_email`, `ads.adsense_client`, `ads.ads_txt` 등)는 사용자 확인 없이 변경하지 않음.
- `AGENTS.md`(한국어 문체·금지어 0건·원시 마크다운 누출 0건) 및 `GEMINI.md`(최소 요소·AI 슬롭 콜아웃 금지·미국 ADR 우선 표기) 엄수.

## 7. 제외 범위 (Out of Scope)

- 로드맵 `#2~#20` 대량 생성(1편 E2E 검수·발행 루프 검증 이후 Batch 1 전개)
- 목적함수 병목과 무관한 신규 계산기, `/investor-life` 게임플레이 변경, `/map`·`/columns` 조기 공개
- 외부 SNS 자동 발행, 회원가입·댓글 기능, 유료 광고 집행
