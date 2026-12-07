# 투자자 인생 시뮬레이션 진단 리포트

생성 시각 2026-12-07T04:28:11.673Z / 시뮬레이션 1,000판 / 전체 사건 196종 / 신호 모드 봇 단독

## 시뮬레이션 건강도 점수

| 항목 | 점수 | 만점 | 핵심 수치 |
| --- | ---: | ---: | --- |
| 종합 건강도 | **94.15** | 100 | 4축 85점 기준 100점 정규화 |
| 선택지 딜레마 | 21.09 | 25 | 평균 엔트로피 0.78, 쏠림 사건 1건 |
| 사건 노출 커버리지 | 20 | 20 | 노출 196/196종, 미노출 0종 |
| 결말 다양성 | 18.94 | 20 | 자연 도달 28/28종, 최대 비중 9.4% (margin_night_bankrupt) |
| 경제 현실성 | 20 | 20 | 38세 97+ 비율 0%, 단조성 4/4, 하위층 5억+ 43.49%, 오류 0건 |
| 실유저 참여도 | 대기 | 15 | 실유저 0판 (20판 미만 미반영) |

## 우선 개선 과제 TOP 5

| 순위 | 축 | 대상 | 진단 요약 | 개선 방향 |
| ---: | --- | --- | --- | --- |
| 1 | choice_dilemma | `market_emergency_cash_crunch` | market_emergency_cash_crunch 선택지 pay_from_cash_reserve 쏠림 92.4% (엔트로피 0.25) | choiceStatOverrides로 비주류 선택지 보상을 보강해 가짜 딜레마 해소 |

## 쏠림 선택지 상위 사건

| 사건 ID | 나이 | 지배 선택지 | 비중 | 엔트로피 | 표본 수 |
| --- | --- | --- | ---: | ---: | ---: |
| `market_emergency_cash_crunch` | 26~56세 | `pay_from_cash_reserve` | 92.4% | 0.25 | 354 |

## 사각지대 미노출 사건

미노출 사건이 0건입니다.

## 출발 분위별 순자산 중앙값

| 출발 분위 | 60세 순자산 중앙값 (만 원) |
| --- | ---: |
| top5 | 95,692 |
| upper | 69,730 |
| middle | 52,320 |
| lower | 48,925 |
| bottom10 | 37,681 |

## 28개 결말 분포

| 결말 ID | 결말명 | 분류 | 건수 | 비중 |
| --- | --- | --- | ---: | ---: |
| `margin_night_bankrupt` | 본전 욕심에 10년을 돌아온 밤 | hidden | 94 | 9.4% |
| `imf_survivor_builder` | IMF의 폐허를 건너 집과 계좌를 세운 세대 | special | 77 | 7.7% |
| `family_and_time_first` | 수익률보다 가족과 시간을 지켜낸 삶 | general | 71 | 7.1% |
| `safety_deposit_citizen` | 예적금으로 조용히 완주한 안전지향 시민 | general | 71 | 7.1% |
| `steady_ordinary_life` | 흔들리면서도 끝내 완주한 보통의 삶 | general | 71 | 7.1% |
| `debt_free_home_peace` | 대출 없는 내 집 한 채와 평온한 노후 | general | 65 | 6.5% |
| `late_bloomer_40s` | 40대에 눈을 떠 노후를 바꾼 대기만성 | general | 60 | 6% |
| `career_salary_climber` | 연봉과 이직으로 정면 돌파한 커리어형 | general | 53 | 5.3% |
| `three_crash_survivor` | 세 번의 폭락장을 견딘 생존자 | general | 52 | 5.2% |
| `public_servant_steady` | 연금과 성실함으로 채운 공직자의 삶 | general | 47 | 4.7% |
| `regional_to_seoul_roots` | 지방에서 상경해 서울에 뿌리내린 사람 | special | 47 | 4.7% |
| `bottom_comeback_compound` | 하위 20%에서 복리로 운명을 뒤집은 사람 | hidden | 42 | 4.2% |
| `childhood_shareholder_50y` | 열 살 세뱃돈 1주로 시작한 50년 주주 | hidden | 27 | 2.7% |
| `dividend_pension_retiree` | 배당과 연금이 흐르는 현금흐름 은퇴자 | general | 26 | 2.6% |
| `gangnam_own_pace` | 강남의 비교 게임에서 자기 삶을 찾은 사람 | special | 26 | 2.6% |
| `early_fire_quiet` | 조용히 자유를 산 파이어족 | hidden | 21 | 2.1% |
| `high_birth_slipped` | 유리한 출발선에서 방심으로 미끄러진 삶 | general | 21 | 2.1% |
| `stock_focus_renter` | 집 대신 주식에 집중해 복리를 키운 전략가 | general | 21 | 2.1% |
| `fulltime_trader_solitude` | 전업 투자자의 고독한 승부 | hidden | 20 | 2% |
| `startup_game_changer` | 창업으로 인생의 판을 바꾼 승부사 | general | 19 | 1.9% |
| `hometown_compound_freedom` | 고향을 지키며 복리로 자유를 산 사람 | special | 17 | 1.7% |
| `suburb_commuter_pillar` | 왕복 세 시간 통근길에서 자산을 일군 가장 | special | 17 | 1.7% |
| `ordinary_salary_billion` | 평범한 월급으로 10억을 쌓은 직장인 | general | 9 | 0.9% |
| `yeonkkeul_wave_survivor` | 2021 영끌의 파도를 버텨낸 세대 | special | 7 | 0.7% |
| `health_cost_retirement` | 자산은 남았지만 건강을 많이 쓴 은퇴 | general | 6 | 0.6% |
| `genz_us_ai_builder` | 10대부터 미국주식과 AI 시대를 자란 세대 | special | 5 | 0.5% |
| `scam_proof_defender` | 유혹과 사기를 걸러낸 냉철한 방어자 | general | 5 | 0.5% |
| `high_birth_steward` | 높은 출발선을 끝까지 지킨 관리자 | general | 3 | 0.3% |
