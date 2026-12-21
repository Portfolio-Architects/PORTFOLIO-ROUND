# 라운드 통합 성장 RSI 진단 리포트

- **생성 시각:** 2026-12-21T09:28:58.293Z
- **대상 URL:** https://roundfolio.net (라이브 · 최근 28일)
- **Git:** `main` @ `9615f6c` (dirty)

## 1. 2층 목적함수 요약

| 계층 | 점수 | 핵심 지표 | 직전 대비 |
|---|---:|---|---|
| **Layer 1 선행 준비도** | **85 / 100** | 발행 25/20편 · 초안 대기 0편 | 기준선 |
| **Layer 2 후행 실측 (28일)** | **37.97 / 100** (ok) | GSC 노출 34 · 클릭 1 · KR 유저 3명 | 기준선 |

## 2. Layer 1 선행 준비도 세부 점수

| 축 | 점수 | 세부 요약 |
|---|---:|---|
| 콘텐츠 볼륨 진도 | 40 / 40 | 발행 25/20편 (초안 대기 0편은 0점) |
| 발행 콘텐츠 품질·밀도 | 20 / 20 | 1,500자+ 25/25, Article+허브 25/25, 마크다운 누출 0건 |
| 애드센스 준비도 게이트 | 10 / 25 | 2/5 통과 |
| 기술·보안 회귀 가드 | 15 / 15 | 라이브 가드 8/8, app-rsi 가드 7/7 (100점) |

### Batch별 로드맵 진도

| 단계 | 발행 완료 | 초안 대기 | 총 목표 |
|---|---:|---:|---:|
| Batch 1 | 7 | 0 | 7 |
| Batch 2 | 8 | 0 | 8 |
| Batch 3 | 5 | 0 | 5 |

### 애드센스 준비도 게이트 (5개 × 5점)

| 항목 | 상태 | 상세 |
|---|---|---|
| 핵심 공개 9경로 SEO·sitemap lastmod·rss | PASS | 핵심 경로·canonical·JSON-LD·sitemap·RSS 정상 |
| /about 운영 문의 mailto 이메일 | FAIL (0점) | D1 site_texts.about.contact_email 미설정 |
| /privacy 200 + 네이버 인증 메타 | PASS | /privacy 정상 + naver-site-verification 확인 |
| google-adsense-account 메타 | FAIL (0점) | D1 ads.adsense_client 설정 필요 |
| /ads.txt HTTP 200 | FAIL (0점) | 현재 HTTP 404, D1 ads.ads_txt 설정 필요 |

## 3. Layer 2 후행 실측 성장 (GSC와 GA4)

- **GSC (28일):** 노출 34 · 클릭 1 · CTR 2.94% · 평균 순위 22 · 노출 URL 10개
- **GA4 (28일):** 한국 실유저 3명 · 오가닉 참여 세션 0 · 커스텀 이벤트 12건

| 지표 | 로그 점수 | 실측 |
|---|---:|---|
| GSC 노출량 | 12.87 / 25 | 34 / 목표 1,000 |
| GSC 클릭량 | 3.53 / 20 | 1 / 목표 50 |
| GSC 노출 URL 분산 | 10 / 10 | 10 URL / 목표 10 |
| GA4 한국 실유저 | 6.01 / 20 | 3명 / 목표 100명 |
| GA4 오가닉 참여 세션 | 0 / 15 | 0세션 / 목표 50세션 |
| GA4 도구·공유·인생 이벤트 | 5.56 / 10 | 12건 / 목표 100건 |

## 4. 최우선 병목 Top 3 및 다음 실행 액션

### 1. [P3] 20편 달성 완료 후 애드센스 심사 게이트 3건 미배선
- **근거:** /about 운영 문의 mailto 이메일(D1 site_texts.about.contact_email 미설정) | google-adsense-account 메타(D1 ads.adsense_client 설정 필요) | /ads.txt HTTP 200(현재 HTTP 404, D1 ads.ads_txt 설정 필요)
- **실행 액션:** 운영 D1 site_texts(about.contact_email, ads.adsense_client, ads.ads_txt, ads.review_script_enabled) 반영 후 애드센스 1차 심사 신청

### 2. [P4] GSC 노출 0건 핵심 허브와 14일+ 발행 글 2건
- **근거:** /investor-life, /briefings/big-tech-ai-capex-fcf-negative-chip-demand
- **실행 액션:** GSC URL 검사 색인 요청 및 연관 에버그린 글 내부링크 강화

## 5. 실서버 발행 브리핑 감사

| 슬러그 | 가독 글자수 | 1,500자+ | Article+Img | 문맥 허브 | 마크다운 누출 |
|---|---:|---|---|---|---|
| `ev-slowdown-lges-ess-hyundai-toyota-hybrid` | 2665자 | PASS | PASS | PASS | 0 |
| `korea-defense-backlog-us-navy-mro-comparison` | 2511자 | PASS | PASS | PASS | 0 |
| `tsmc-asml-samsung-foundry-high-na-euv-gap` | 2361자 | PASS | PASS | PASS | 0 |
| `irp-severance-pension-tax-50-percent-reduction-2026` | 2303자 | PASS | PASS | PASS | 0 |
| `spouse-us-stock-gift-4month-average-tax-guide` | 2413자 | PASS | PASS | PASS | 0 |
| `trinity-4-percent-rule-sequence-risk-cash-bucket` | 2126자 | PASS | PASS | PASS | 0 |
| `eli-lilly-vs-novo-nordisk-glp1-oral-pill-race` | 2382자 | PASS | PASS | PASS | 0 |
| `national-pension-2026-reform-early-vs-deferred-breakeven` | 1988자 | PASS | PASS | PASS | 0 |
| `us-stock-dividend-vs-capital-gain-health-insurance` | 2167자 | PASS | PASS | PASS | 0 |
| `private-pension-15m-limit-withdrawal-order-55` | 2095자 | PASS | PASS | PASS | 0 |
| `pension-savings-600-vs-irp-300-tax-credit-order` | 2023자 | PASS | PASS | PASS | 0 |
| `productive-finance-isa-vs-brokerage-isa-2027` | 2137자 | PASS | PASS | PASS | 0 |
| `us-stock-tax-hometax-self-filing-late-penalty` | 1842자 | PASS | PASS | PASS | 0 |
| `ai-power-grid-transformer-hd-hyundai-ge-vernova-vertiv` | 1950자 | PASS | PASS | PASS | 0 |
| `korea-retirement-living-cost-354m-pension-gap-2026` | 1893자 | PASS | PASS | PASS | 0 |
| `us-stock-tax-fifo-vs-moving-average-brokers` | 2078자 | PASS | PASS | PASS | 0 |
| `korea-household-net-worth-2026-mean-vs-median` | 1939자 | PASS | PASS | PASS | 0 |
| `pension-isa-us-dividend-foreign-tax-credit-2026` | 2332자 | PASS | PASS | PASS | 0 |
| `korea-listed-us-etf-real-expense-ratio-comparison` | 2333자 | PASS | PASS | PASS | 0 |
| `us-stock-dependent-1m-deduction-minor-gift` | 2649자 | PASS | PASS | PASS | 0 |
| `nvidia-halved-per-13-fcf-20-overreaction-or-peak` | 3124자 | PASS | PASS | PASS | 0 |
| `nscale-halt-neocloud-funding-ai-capex-followup` | 1703자 | PASS | PASS | PASS | 0 |
| `big-tech-ai-capex-fcf-negative-chip-demand` | 2854자 | PASS | PASS | PASS | 0 |
| `krw-jpy-820-travel-vs-hyundai` | 2276자 | PASS | PASS | PASS | 0 |
| `semco-apple-mlcc-price-negotiation` | 2189자 | PASS | PASS | PASS | 0 |
