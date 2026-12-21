# 라운드 애드센스 1차 통과 2~3주 숙성 실행 플레이북

- **작성일:** 2026-12-21
- **기준 의도서:** [`docs/intent/adsense-approval-maturation.md`](../../intent/adsense-approval-maturation.md)
- **목표 신청 창:** 4중 Go/No-Go 게이트 충족 즉시 (`2027-01-05 ~ 2027-01-12` 목표)

---

## 1. 1~3주차 일자별 색인 제출표 (GSC 일일 10건 한도 분산 · 네이버)

### 1주차 (`2026-12-21 월` ~ `2026-12-27 일`)

| 일자 | 채널 | 실행 항목 |
|---|---|---|
| **Day 1 (`12/21 월`)** | **GSC (10건)** | `sitemap.xml` 재제출 확인 + URL 검사 `색인 생성 요청` 10건:<br>1. `https://roundfolio.net/investor-life`<br>2. `https://roundfolio.net/briefings/big-tech-ai-capex-fcf-negative-chip-demand`<br>3. `https://roundfolio.net/tools/tax-saving-accounts`<br>4. `https://roundfolio.net/briefings/us-stock-dependent-1m-deduction-minor-gift`<br>5. `https://roundfolio.net/briefings/korea-listed-us-etf-real-expense-ratio-comparison`<br>6. `https://roundfolio.net/briefings/pension-isa-us-dividend-foreign-tax-credit-2026`<br>7. `https://roundfolio.net/briefings/korea-household-net-worth-2026-mean-vs-median`<br>8. `https://roundfolio.net/briefings/us-stock-tax-fifo-vs-moving-average-brokers`<br>9. `https://roundfolio.net/briefings/korea-retirement-living-cost-354m-pension-gap-2026`<br>10. `https://roundfolio.net/briefings/ai-power-grid-transformer-hd-hyundai-ge-vernova-vertiv` |
| **Day 1 (`12/21 월`)** | **네이버 서치어드바이저** | ① 사이트맵 제출(`https://roundfolio.net/sitemap.xml`) ② RSS 제출(`https://roundfolio.net/rss.xml`) ③ 핵심 5개 URL 수집 요청(`/`, `/tools/us-stock-tax`, `/tools/tax-saving-accounts`, `/investor-life`, `/briefings/us-stock-dependent-1m-deduction-minor-gift`) |
| **Day 2 (`12/22 화`)** | **GSC (10건) + 발행 `#21`** | `#21`(`us-stock-tax-year-end-2026-sell-deadline-t1`) 웹 인라인 발행 후 10건 요청:<br>1. `https://roundfolio.net/briefings/us-stock-tax-year-end-2026-sell-deadline-t1`<br>2. `https://roundfolio.net/briefings/us-stock-tax-hometax-self-filing-late-penalty`<br>3. `https://roundfolio.net/briefings/productive-finance-isa-vs-brokerage-isa-2027`<br>4. `https://roundfolio.net/briefings/pension-savings-600-vs-irp-300-tax-credit-order`<br>5. `https://roundfolio.net/briefings/private-pension-15m-limit-withdrawal-order-55`<br>6. `https://roundfolio.net/briefings/us-stock-dividend-vs-capital-gain-health-insurance`<br>7. `https://roundfolio.net/briefings/national-pension-2026-reform-early-vs-deferred-breakeven`<br>8. `https://roundfolio.net/briefings/eli-lilly-vs-novo-nordisk-glp1-oral-pill-race`<br>9. `https://roundfolio.net/briefings/trinity-4-percent-rule-sequence-risk-cash-bucket`<br>10. `https://roundfolio.net/tools/us-stock-tax` |
| **Day 3 (`12/23 수`)** | **GSC (7건)** | 나머지 7건 요청:<br>1. `https://roundfolio.net/briefings/spouse-us-stock-gift-4month-average-tax-guide`<br>2. `https://roundfolio.net/briefings/irp-severance-pension-tax-50-percent-reduction-2026`<br>3. `https://roundfolio.net/briefings/tsmc-asml-samsung-foundry-high-na-euv-gap`<br>4. `https://roundfolio.net/briefings/korea-defense-backlog-us-navy-mro-comparison`<br>5. `https://roundfolio.net/briefings/ev-slowdown-lges-ess-hyundai-toyota-hybrid`<br>6. `https://roundfolio.net/research`<br>7. `https://roundfolio.net/about` |
| **Day 4~5 (`12/24~25`)** | **발행 `#22` + 자연 공유 1회차** | `#22`(`year-end-pension-irp-deposit-deadline-isa-carryover`) 원격 `draft` 적재 → 웹 인라인 발행 → 즉시 GSC·네이버 단건 요청. 지인 카톡방·관심 커뮤니티에 `/tools/us-stock-tax` 또는 `/investor-life` 1회 자연 공유. |
| **Day 7 (`12/27 일`)** | **주간 RSI 점검** | 구글 `site:roundfolio.net` 개수 확인 후 `npm run rsi:growth -- --record-maturation --indexed-urls <N>` 및 `npm run rsi:growth -- --days 28` 실행. |

### 2주차 (`2026-12-28 월` ~ `2027-01-03 일`) & 3주차 (`2027-01-04 월` ~ `2027-01-11 일`)

- **12/28(월):** GSC `페이지` 리포트에서 미색인(`발견됨 - 현재 색인이 생성되지 않음`) 상위 5~8건만 선별 재요청.
- **12/29(화) & 01/02(토):** 1주차 GSC 노출·쿼리 반응이 붙은 클러스터를 중심으로 `#23`·`#24` 2편 추가 발행(누적 29편, Gate 2 충족) + 자연 공유 2회차(`/tools/tax-saving-accounts` 또는 `/investor-life` 도전장 링크).
- **01/03(일) ~ 01/05(화):** `npm run rsi:growth -- --days 28`에서 **4중 Go/No-Go `GO (4/4)`** 확인 시 구글 애드센스 콘솔에서 1차 검토 요청 실행. 심사 대기 중에도 주 1~2편(`#25`·`#26`) 자연 발행 유지.

---

## 2. 1주차 시의성 2편 (`#21` · `#22`) 요약

| 순번 | 슬러그 | 타깃 키워드 | 적재·발행 일정 | 연결 허브 |
|---|---|---|---|---|
| **#21** | `us-stock-tax-year-end-2026-sell-deadline-t1` | `2026 미국주식 양도세 매도 마감일` | `12/21` 원격 `draft` 적재 → `12/22(화)` 발행 | `/tools/us-stock-tax` |
| **#22** | `year-end-pension-irp-deposit-deadline-isa-carryover` | `연금저축 IRP 12월 31일 입금 마감` | 로컬 5중 검수 보관 → `12/24(목)~25(금)` 적재·발행 | `/tools/tax-saving-accounts` |

---

## 3. 자연 공유 1~2회 참고 문구 (비홍보·실용 공유 톤)

- **1회차 (`/tools/us-stock-tax`, 12월 마지막 주):**
  > 올해 미국주식 수익 250만 원 넘은 분들 12월 30일 오전 전에 손익통산·분할 매도 체크할 때 써보려고 직접 만든 양도세 계산기입니다. 로그인 없이 숫자만 넣으면 세금 차이 바로 나옵니다. `https://roundfolio.net/tools/us-stock-tax`
- **2회차 (`/investor-life`, 연말·새해 주말):**
  > 1900~2026년 한국 태생으로 시작해서 직장·집·투자로 은퇴까지 살아보는 무료 웹 시뮬레이션 만들어봤습니다. 한 판 3분 정도 걸리는데 결과 공유 링크로 같은 출발선 대결도 됩니다. `https://roundfolio.net/investor-life`

---

## 4. 4중 Go/No-Go 추적 명령

```powershell
# 색인 수·제출 이력·자연 공유 기록 갱신
npm run rsi:growth -- --record-maturation --indexed-urls 22 --gsc-batch day1 --naver-submitted --share-note "지인 카톡방 양도세 계산기 공유"

# 2층 목적함수 + 4중 Go/No-Go 판정 리포트 생성
npm run rsi:growth -- --days 28 --prod-url https://roundfolio.net
```
