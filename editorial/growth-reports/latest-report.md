# 라운드 통합 성장 RSI 진단 리포트

- **생성 시각:** 2026-12-26T11:15:26.976Z
- **대상 URL:** https://roundfolio.net (라이브 · 최근 28일)
- **Git:** `feat/threads-conversion-worker-trim` @ `c3c0729` (dirty)

## 1. DAU 100 북극성 대시보드 (2027-03-31 마감)

- **현재 7일 평균 한국 실유저 DAU:** **1.14명/일** (1.1%) / 목표 **100명/일** (잔여 **D-95**, 현재 단계 `dau_10`)

### 분기 마일스톤 진도

| 단계 | 목표일 | 목표 DAU | 상태 | 잔여 격차 |
|---|---|---:|---|---:|
| 1월 중순 초기 점화 | 2027-01-15 | 10명 | active | 8.86명/일 |
| 2월 중순 안착과 애드센스 재진입 | 2027-02-15 | 30명 | upcoming | 28.86명/일 |
| 3월 초 롱테일 색인 확산 | 2027-03-05 | 60명 | upcoming | 58.86명/일 |
| 3월 말 DAU 100 돌파 검증 | 2027-03-31 | 100명 | upcoming | 98.86명/일 |

### 4채널 유입 분해

| 채널 | 핵심 지표 | 세부 현황 |
|---|---|---|
| 구글 검색 (GSC) | 노출 108 · 클릭 1 | CTR 0.93% · 1페이지 21개 · 6~25위 12개 |
| 네이버 검색 | 세션 0 · 유저 0 | PC 0 · 모바일 0 · 참여 0 |
| 외부 유입 (네이버 블로그, 카페, Threads) | 총 세션 7 · 참여 1 | 블로그 0 · 카페 0 · 스레드 5 · 기타 2 (실행 로그 0건 / 공유 1건) |
| 도구 사용과 공유 | 도구 1건 · 공유 0건 | 라이브 핵심 허브 8/8개 · 전체 이벤트 19건 |

## 2. 2층 목적함수 요약

| 계층 | 점수 | 핵심 지표 | 직전 대비 |
|---|---:|---|---|
| **Layer 1 선행 준비도** | **100 / 100** | 발행 29/20편 · 초안 대기 0편 | 0 |
| **Layer 2 후행 실측 (28일)** | **53.53 / 100** (ok) | GSC 노출 108 · 클릭 1 · KR 유저 10명 | +1.38 |

## 3. Layer 1 선행 준비도 세부 점수

| 축 | 점수 | 세부 요약 |
|---|---:|---|
| 콘텐츠 볼륨 진도 | 40 / 40 | 발행 29/20편 (초안 대기 0편은 0점) |
| 발행 콘텐츠 품질·밀도 | 20 / 20 | 1,500자+ 29/29, Article+허브 29/29, 마크다운 누출 0건 |
| 애드센스 준비도 게이트 | 25 / 25 | 5/5 통과 |
| 기술·보안 회귀 가드 | 15 / 15 | 라이브 가드 8/8, app-rsi 가드 7/7 (100점) |

### Batch별 로드맵 진도

| 단계 | 발행 완료 | 초안 대기 | 총 목표 |
|---|---:|---:|---:|
| Batch 1 | 6 | 0 | 7 |
| Batch 2 | 7 | 0 | 8 |
| Batch 3 | 2 | 0 | 5 |

### 애드센스 준비도 게이트 (5개 × 5점)

| 항목 | 상태 | 상세 |
|---|---|---|
| 핵심 공개 경로 SEO·sitemap lastmod·rss | PASS | 핵심 경로·canonical·JSON-LD·sitemap·RSS 정상 |
| /about 운영 문의 mailto 이메일 | PASS | 유효한 mailto 링크 확인 |
| /privacy 200 + 네이버 인증 메타 | PASS | /privacy 정상 + naver-site-verification 확인 |
| google-adsense-account 메타 | PASS | google-adsense-account 메타 확인 |
| /ads.txt HTTP 200 | PASS | /ads.txt 200 OK |

## 4. Layer 2 후행 실측 성장 (GSC와 GA4)

- **GSC (28일):** 노출 108 · 클릭 1 · CTR 0.93% · 평균 순위 11.66 · 노출 URL 27개
- **GA4 (28일):** 한국 실유저 10명 · 오가닉 참여 세션 4 · 커스텀 이벤트 19건

| 지표 | 로그 점수 | 실측 |
|---|---:|---|
| GSC 노출량 | 16.98 / 25 | 108 / 목표 1,000 |
| GSC 클릭량 | 3.53 / 20 | 1 / 목표 50 |
| GSC 노출 URL 분산 | 10 / 10 | 27 URL / 목표 10 |
| GA4 한국 실유저 | 10.39 / 20 | 10명 / 목표 100명 |
| GA4 오가닉 참여 세션 | 6.14 / 15 | 4세션 / 목표 50세션 |
| GA4 도구·공유·인생 이벤트 | 6.49 / 10 | 19건 / 목표 100건 |

## 5. 최우선 병목 Top 3 및 다음 실행 액션

### 1. [P4] 애드센스 심사 숙성 게이트 1건 미달
- **근거:** 초기 검색 노출과 실유저 (GSC 28일 노출 108건, GA4 한국 유저 10명 / 기준 GSC 노출 100건 이상 + GA4 한국 유저 20명 이상)
- **실행 액션:** 미달 게이트(지속 발행 리듬, 초기 검색 노출과 한국 실유저) 충족 후 애드센스 1차 심사 신청

### 2. [P4] GSC 순위 6~25위 1페이지 전환 후보 2건
- **근거:** https://roundfolio.net/briefings/semco-apple-mlcc-price-negotiation (노출 8, 클릭 0, CTR 0.00%, 순위 7.13)
- **실행 액션:** 제목과 메타 설명 검색 의도 정렬, FAQ 스키마 및 계산기 내부링크 밀도 보강

### 3. [P4] 구글과 네이버 미색인 라이브 URL 31건
- **근거:** /tools/dividend-tax, /tools/us-etf-real-cost, /tools/productive-isa, /tools/dependent-1m-check, /tools/scenarios, /tools/scenarios/us-stock-tax-gain-5m
- **실행 액션:** GSC URL 검사 색인 요청과 네이버 서치어드바이저 웹페이지 수집 요청 일괄 제출

## 6. 애드센스 1차 심사 Go/No-Go 판정

- **종합 판정:** **NO-GO (3/4)** · 목표 신청 창 `2027-02-15..2027-02-28`
- **심사 창 유예 사유:** 2027-01-05..2027-01-12 심사 창 유예: 홈 계산기 허브 개편과 Q1 Wave 1 도구, 롱테일 시나리오, 주간 바깥작업으로 한국 실유저 DAU 20~30+ 선행 확보 후 2월 중하순 애드센스 재진입
- **숙성 기록:** site: 확인 2026-12-21 (10개) · GSC 제출 배치 1건 · 네이버 제출 2026-12-22 · 자연 공유 1회 · 바깥작업 실행 0회

| 게이트 | 상태 | 현재 실측 | 통과 기준 |
|---|---|---|---|
| 구글 색인 확보 | PASS | site: 10개 / GSC 노출 27개 (유효 27개) | 20개 이상 |
| 지속 발행 리듬 | PASS | 발행 29편 (기준일 이후 9편, 3일 분산) | 29편 이상, 기준일(2026-12-20) 이후 4편+ 및 3일 이상 분산 |
| 신뢰 신호와 Layer 1 만점 | PASS | Layer1 100/100, eng PASS, /about 도구 PASS, 출처 보강 PASS | Layer1 100점 + eng PASS + /about 핵심 도구 반영 + 누락 출처 0건 |
| 초기 검색 노출과 실유저 | PENDING | GSC 28일 노출 108건, GA4 한국 유저 10명 | GSC 노출 100건 이상 + GA4 한국 유저 20명 이상 |

## 7. 실서버 발행 브리핑 감사

| 슬러그 | 가독 글자수 | 1,500자+ | Article+Img | 문맥 허브 | 마크다운 누출 |
|---|---:|---|---|---|---|
| `us-dividend-15pct-withholding-foreign-tax-credit-may-filing` | 2274자 | PASS | PASS | PASS | 0 |
| `year-end-tax-dependent-1m-mistake-amended-return-guide` | 2184자 | PASS | PASS | PASS | 0 |
| `employee-dividend-20m-nhis-extra-premium-isa-split` | 2494자 | PASS | PASS | PASS | 0 |
| `isa-3year-lockup-principal-withdrawal-maturity-guide` | 2470자 | PASS | PASS | PASS | 0 |
| `korea-listed-us-etf-vs-direct-us-stock-tax-breakeven` | 2277자 | PASS | PASS | PASS | 0 |
| `us-stock-tax-loss-harvesting-rebuy-250m-rule` | 2440자 | PASS | PASS | PASS | 0 |
| `isa-maturity-pension-transfer-300m-tax-credit-2026` | 2427자 | PASS | PASS | PASS | 0 |
| `year-end-pension-irp-deposit-deadline-isa-carryover` | 2788자 | PASS | PASS | PASS | 0 |
| `us-stock-tax-year-end-2026-sell-deadline-t1` | 3133자 | PASS | PASS | PASS | 0 |
| `irp-severance-pension-tax-50-percent-reduction-2026` | 2303자 | PASS | PASS | PASS | 0 |
| `spouse-us-stock-gift-4month-average-tax-guide` | 2413자 | PASS | PASS | PASS | 0 |
| `trinity-4-percent-rule-sequence-risk-cash-bucket` | 2126자 | PASS | PASS | PASS | 0 |
| `national-pension-2026-reform-early-vs-deferred-breakeven` | 1988자 | PASS | PASS | PASS | 0 |
| `us-stock-dividend-vs-capital-gain-health-insurance` | 2167자 | PASS | PASS | PASS | 0 |
| `private-pension-15m-limit-withdrawal-order-55` | 2095자 | PASS | PASS | PASS | 0 |
| `pension-savings-600-vs-irp-300-tax-credit-order` | 2023자 | PASS | PASS | PASS | 0 |
| `productive-finance-isa-vs-brokerage-isa-2027` | 2137자 | PASS | PASS | PASS | 0 |
| `us-stock-tax-hometax-self-filing-late-penalty` | 1842자 | PASS | PASS | PASS | 0 |
| `korea-retirement-living-cost-354m-pension-gap-2026` | 1893자 | PASS | PASS | PASS | 0 |
| `us-stock-tax-fifo-vs-moving-average-brokers` | 2078자 | PASS | PASS | PASS | 0 |
| `korea-household-net-worth-2026-mean-vs-median` | 1939자 | PASS | PASS | PASS | 0 |
| `pension-isa-us-dividend-foreign-tax-credit-2026` | 2332자 | PASS | PASS | PASS | 0 |
| `korea-listed-us-etf-real-expense-ratio-comparison` | 2333자 | PASS | PASS | PASS | 0 |
| `us-stock-dependent-1m-deduction-minor-gift` | 2649자 | PASS | PASS | PASS | 0 |
| `nvidia-halved-per-13-fcf-20-overreaction-or-peak` | 3160자 | PASS | PASS | PASS | 0 |
| `nscale-halt-neocloud-funding-ai-capex-followup` | 1703자 | PASS | PASS | PASS | 0 |
| `big-tech-ai-capex-fcf-negative-chip-demand` | 2951자 | PASS | PASS | PASS | 0 |
| `krw-jpy-820-travel-vs-hyundai` | 2276자 | PASS | PASS | PASS | 0 |
| `semco-apple-mlcc-price-negotiation` | 2190자 | PASS | PASS | PASS | 0 |
