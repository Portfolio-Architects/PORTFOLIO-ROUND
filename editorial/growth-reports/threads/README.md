# 라운드 쓰레드 카드 운영표

`roundfolio.net` 세금 계산기 6종에 대응하는 상시 쓰레드 정보 카드 6종(12장), 연말 마감 특집 카드 4종(8장), 1월 새해 연말정산 특집 카드 4종(8장), Q1 시나리오 특집 카드 4종(8장), 총 18종 36장(4x5 세로형 1080×1350, 4x3 가로형 1200×900)과 6주 순환 슬롯, 프리셋 UTM 링크를 묶은 운영 참고표다.

## 계산기별 카드와 순환 슬롯

모바일 피드에서는 4x5 카드를 기본으로 첨부하고, 가로 미리보기가 필요한 경우에만 4x3 카드를 쓴다. 7주차 이후 순환 시 `utm_campaign` 접두어는 해당 주차(`w07_`, `w08_`, `w09_`, `w10_`, `w11_`, `w12_`)로 자동 갱신되며, GA4 기본 채널 그룹에서 `Unassigned`로 빠지지 않고 `Organic Social`로 자동 분류되도록 `utm_medium=social`을 고정 사용한다.

| 슬롯 | 계산기 | 모바일 카드 (4x5) | 가로 카드 (4x3) | 프리셋 UTM 링크 |
|---|---|---|---|---|
| W01 (W07 반복) | 미국 ETF 실부담비용 (`/tools/us-etf-real-cost`) | `cards/04-us-etf-real-cost-5-4x5.png` | `cards/04-us-etf-real-cost-5-4x3.png` | `https://roundfolio.net/tools/us-etf-real-cost?index=sp500&monthly=50&years=15&utm_source=threads&utm_medium=social&utm_campaign=w01_04-us-etf-real-cost-5` |
| W01 (W07 반복) | 부양가족 100만 원 판정 (`/tools/dependent-1m-check`) | `cards/06-dependent-1m-trap-4x5.png` | `cards/06-dependent-1m-trap-4x3.png` | `https://roundfolio.net/tools/dependent-1m-check?rel=child&child_count=1&gain=180&loss=0&bracket=26.4&utm_source=threads&utm_medium=social&utm_campaign=w01_06-dependent-1m-trap` |
| W02 (W08 반복) | 해외주식 양도소득세 (`/tools/us-stock-tax`) | `cards/01-us-stock-tax-250m-4x5.png` | `cards/01-us-stock-tax-250m-4x3.png` | `https://roundfolio.net/tools/us-stock-tax?gain=1000&loss=500&tlh=1&split=1&utm_source=threads&utm_medium=social&utm_campaign=w02_01-us-stock-tax-250m` |
| W02 (W08 반복) | 연금저축 IRP ISA 비교 (`/tools/tax-saving-accounts`) | `cards/02-tax-saving-accounts-900m-4x5.png` | `cards/02-tax-saving-accounts-900m-4x3.png` | `https://roundfolio.net/tools/tax-saving-accounts?preset=sp500&monthly=50&years=15&strategy=combo_optimal&utm_source=threads&utm_medium=social&utm_campaign=w02_02-tax-saving-accounts-900m` |
| W03 (W09 반복) | 배당소득세 건보료 (`/tools/dividend-tax`) | `cards/03-dividend-tax-nhis-cliff-4x5.png` | `cards/03-dividend-tax-nhis-cliff-4x3.png` | `https://roundfolio.net/tools/dividend-tax?kr=600&us=1600&int=0&other=0&ins=dependent&utm_source=threads&utm_medium=social&utm_campaign=w03_03-dividend-tax-nhis-cliff` |
| W03 (W09 반복) | 2027 생산적금융 ISA (`/tools/productive-isa`) | `cards/05-productive-isa-2027-4x5.png` | `cards/05-productive-isa-2027-4x3.png` | `https://roundfolio.net/tools/productive-isa?age=29&salary=5500&annual=2000&us_pct=60&utm_source=threads&utm_medium=social&utm_campaign=w03_05-productive-isa-2027` |
| W04 (연말 마감) | 해외주식 양도세 마감 (`/tools/us-stock-tax`) | `cards/deadline-us-stock-tax-4x5.png` | `cards/deadline-us-stock-tax-4x3.png` | `https://roundfolio.net/tools/us-stock-tax?gain=500&loss=250&tlh=1&split=0&gift=0&utm_source=threads&utm_medium=social&utm_campaign=w04_deadline-us-stock-tax` |
| W04 (연말 마감) | 연금저축 IRP 막차 (`/tools/tax-saving-accounts`) | `cards/deadline-pension-irp-4x5.png` | `cards/deadline-pension-irp-4x3.png` | `https://roundfolio.net/tools/tax-saving-accounts?preset=sp500&bracket=under_50m&monthly=80&years=15&strategy=pension_only&utm_source=threads&utm_medium=social&utm_campaign=w04_deadline-pension-irp` |
| W04 (연말 마감) | 부양가족 100만 실수 방지 (`/tools/dependent-1m-check`) | `cards/deadline-dependent-1m-4x5.png` | `cards/deadline-dependent-1m-4x3.png` | `https://roundfolio.net/tools/dependent-1m-check?rel=spouse&gain=150&loss=0&bracket=26.4&utm_source=threads&utm_medium=social&utm_campaign=w04_deadline-dependent-1m` |
| W04 (연말 마감) | 연말 배당 이자 2,000만 (`/tools/dividend-tax`) | `cards/deadline-dividend-20m-4x5.png` | `cards/deadline-dividend-20m-4x3.png` | `https://roundfolio.net/tools/dividend-tax?kr=800&us=1000&int=400&other=5400&ins=employee&utm_source=threads&utm_medium=social&utm_campaign=w04_deadline-dividend-20m` |
| W05 (1월 새해) | 1월 15일 간소화 부양가족 (`/tools/dependent-1m-check`) | `cards/jan-yearend-dependent-1m-4x5.png` | `cards/jan-yearend-dependent-1m-4x3.png` | `https://roundfolio.net/tools/dependent-1m-check?rel=child&child_count=1&gain=180&loss=0&bracket=26.4&tuition=600&utm_source=threads&utm_medium=social&utm_campaign=w05_jan-yearend-dependent-1m` |
| W05 (1월 새해) | 2027 ISA 연금 IRP 리셋 (`/tools/tax-saving-accounts`) | `cards/jan-isa-pension-reset-4x5.png` | `cards/jan-isa-pension-reset-4x3.png` | `https://roundfolio.net/tools/tax-saving-accounts?preset=sp500&bracket=band_50m_55m&monthly=100&years=15&strategy=combo_optimal&withdraw=pension_55&utm_source=threads&utm_medium=social&utm_campaign=w05_jan-isa-pension-reset` |
| W05 (1월 새해) | 2026 양도세 5월 확정신고 (`/tools/us-stock-tax`) | `cards/jan-us-stock-may-filing-4x5.png` | `cards/jan-us-stock-may-filing-4x3.png` | `https://roundfolio.net/tools/us-stock-tax?gain=1000&loss=0&tlh=0&split=0&gift=0&utm_source=threads&utm_medium=social&utm_campaign=w05_jan-us-stock-may-filing` |
| W05 (1월 새해) | 2027 ETF 5사 실부담 배치 (`/tools/us-etf-real-cost`) | `cards/jan-us-etf-cost-switch-4x5.png` | `cards/jan-us-etf-cost-switch-4x3.png` | `https://roundfolio.net/tools/us-etf-real-cost?index=sp500&monthly=50&years=15&bracket=over_55m&provider=ace&utm_source=threads&utm_medium=social&utm_campaign=w05_jan-us-etf-cost-switch` |
| W06 (Q1 시나리오) | 2,000만 수익 5월 양도세 (`/tools/us-stock-tax`) | `cards/q1-may-filing-20m-4x5.png` | `cards/q1-may-filing-20m-4x3.png` | `https://roundfolio.net/tools/us-stock-tax?gain=2000&loss=0&utm_source=threads&utm_medium=social&utm_campaign=w06_q1-may-filing-20m` |
| W06 (Q1 시나리오) | 연봉 8,000만 3계좌 조합 (`/tools/tax-saving-accounts`) | `cards/q1-salary-80m-combo-4x5.png` | `cards/q1-salary-80m-combo-4x3.png` | `https://roundfolio.net/tools/tax-saving-accounts?preset=sp500&bracket=over_55m&monthly=150&years=15&strategy=combo_optimal&utm_source=threads&utm_medium=social&utm_campaign=w06_q1-salary-80m-combo` |
| W06 (Q1 시나리오) | 만 70세 부모님 경로우대 (`/tools/dependent-1m-check`) | `cards/q1-parents-senior-100m-4x5.png` | `cards/q1-parents-senior-100m-4x3.png` | `https://roundfolio.net/tools/dependent-1m-check?rel=parent&gain=160&loss=0&bracket=26.4&utm_source=threads&utm_medium=social&utm_campaign=w06_q1-parents-senior-100m` |
| W06 (Q1 시나리오) | 연 배당 2,500만 ISA 분산 (`/tools/dividend-tax`) | `cards/q1-dividend-25m-isa-4x5.png` | `cards/q1-dividend-25m-isa-4x3.png` | `https://roundfolio.net/tools/dividend-tax?kr=1200&us=1300&int=0&other=5400&ins=employee&utm_source=threads&utm_medium=social&utm_campaign=w06_q1-dividend-25m-isa` |

## 카드 재생성과 주간 팩 명령

세법 수치나 ETF 실부담비용률이 바뀌면 `scripts/threads-card-specs.mjs`와 `scripts/growth-rsi/outreach-pack-threads.ts` (`scripts/growth-rsi/outreach-pack-week06.ts` 포함)를 함께 수정한 뒤 아래 명령으로 PNG 카드 36장과 주간 실행팩을 다시 만든다.

```bash
# 18종 × 2비율 전체 36장 PNG 재생성
npm run threads:cards

# Q1 시나리오 4종(8장), 1월 새해 4종(8장), 연말 마감 4종(8장), 상시 6종(12장) 선택 재생성
npm run threads:cards -- --only q1
npm run threads:cards -- --only jan
npm run threads:cards -- --only deadline
npm run threads:cards -- --only evergreen

# 모바일 4x5 또는 가로 4x3 비율만 선택 재생성
npm run threads:cards -- --ratio 4:5
npm run threads:cards -- --ratio 4:3

# 특정 슬러그 1종만 재생성
npm run threads:cards -- --only q1-may-filing-20m

# 주간 바깥작업 실행팩 생성 (예시 W06 Q1 시나리오 특집)
npm run outreach:pack -- --week 6 --date 2026-12-26 --prod-url https://roundfolio.net
```

## 게시 방식과 복무 안전 수칙

- **2부작 분리 게시** 본글(1/2)에는 외부 URL과 도메인을 0건으로 두고 정보 카드만 첨부하며, 게시 직후 첫 답글(2/2)에 1~2줄 안내와 위 표의 `utm_source=threads&utm_medium=social` 프리셋 링크를 올린다. `utm_medium=post`나 `comment`는 GA4에서 `Unassigned`로 분류되므로 쓰지 않는다.
- **브랜드 표기와 개인 계정 분리** 카드 워터마크와 출처 표기는 `roundfolio.net`만 사용하며, 본문과 답글, 문서 어디에도 개인 SNS 계정 핸들이나 개인 프로필 주소를 넣지 않는다.
- **근무 외 시간 실행** 카드 점검, 문구 수정, 쓰레드 게시와 답글 작성은 출근 전, 점심시간, 퇴근 후 또는 주말에만 진행한다.
- **공무원 신분과 직무 정보 미노출** 프로필, 본문, 답글에 현직 공무원 신분, 소속 기관, 내부 업무 사례, 허위 금융 전문가 직함을 적지 않는다.
- **직장 태그 채널 영구 제외** 블라인드(Blind), 직장 및 공무원 인증 게시판, 소속 기관 내부망과 업무 메신저에는 링크와 카드를 올리지 않는다.
- **공식 출처 기준일 확인** 게시 전 국세청, 국민건강보험공단, 금융투자협회, 기획재정부 1차 출처 기준일을 확인하고 종목 추천이나 매매 권유로 읽힐 문구는 뺀다.
