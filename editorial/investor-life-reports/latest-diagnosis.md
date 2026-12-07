# 투자자 인생 시뮬레이션 진단 리포트

생성 시각 2026-12-07T11:06:49.158Z / 시뮬레이션 5,000판 / 전체 사건 222종 / 신호 모드 봇 단독

## 시뮬레이션 건강도 점수

| 항목 | 점수 | 만점 | 핵심 수치 |
| --- | ---: | ---: | --- |
| 종합 건강도 | **97.24** | 100 | 4축 85점 기준 100점 정규화 |
| 선택지 딜레마 | 23.37 | 25 | 평균 엔트로피 0.91, 전략 분화 JSD 0.5, 쏠림 0건, 사문화 0건, 해금 경보 0건 |
| 사건 노출 커버리지 | 20 | 20 | 노출 222/222종, 미노출 0종, 비고정 최대 노출 51.6% |
| 결말 다양성 | 19.28 | 20 | 자연 도달 46/46종, 최대 비중 7.42% (margin_night_bankrupt) |
| 경제 현실성 | 20 | 20 | 중위 중앙값 40,802만, 10억+ 11.6%, 하위층 5억+ 20.75%, 안정형 파산 2.04%, 38세 97+ 0%, 단조성 4/4, 아크 진입 72.3%/완료 70.16%, 오류 0건 |
| 실유저 참여도 | 대기 | 15 | 실유저 0판 (20판 미만 미반영) |

## 우선 개선 과제 TOP 5

발견된 주요 병목이 없습니다.

## 쏠림 선택지 상위 사건

선택지 82% 이상 쏠림 사건이 없습니다.

## 사문화 선택지 상위 사건 (상시 선택지 2% 미만)

상시 선택지 2% 미만 사문화 사건이 0건입니다.

## 조건부 해금 선택지 경보

조건부 해금 선택지 이상 항목이 0건입니다.

## 7개 멀티챕터 연작 아크 균형

| 아크 ID | 진입 | 완주 | 완주율 | 성공 | 실패 | 성공률 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `arc_startup` | 674 | 634 | 94.07% | 268 | 366 | 42.27% |
| `arc_realestate` | 950 | 919 | 96.74% | 480 | 439 | 52.23% |
| `arc_global` | 773 | 751 | 97.15% | 320 | 431 | 42.61% |
| `arc_corporate` | 474 | 463 | 97.68% | 193 | 270 | 41.68% |
| `arc_leverage` | 1068 | 1019 | 95.41% | 383 | 636 | 37.59% |
| `arc_family_care` | 502 | 498 | 99.2% | 254 | 244 | 51% |
| `arc_side_business` | 793 | 740 | 93.32% | 470 | 270 | 63.51% |

## 사각지대 미노출 사건

미노출 사건이 0건입니다.

## 출발 분위별 순자산 중앙값

| 출발 분위 | 60세 순자산 중앙값 (만 원) |
| --- | ---: |
| top5 | 90,364 |
| upper | 53,411 |
| middle | 40,802 |
| lower | 25,004 |
| bottom10 | 20,182 |

## 46개 결말 분포

| 결말 ID | 결말명 | 분류 | 건수 | 비중 |
| --- | --- | --- | ---: | ---: |
| `margin_night_bankrupt` | 본전 욕심에 10년을 돌아온 밤 | hidden | 371 | 7.42% |
| `arc_reconstruction_jackpot` | 분담금의 겨울을 버텨 새 집을 쥔 재건축 승부사 | special | 255 | 5.1% |
| `family_and_time_first` | 수익률보다 가족과 시간을 지켜낸 삶 | general | 241 | 4.82% |
| `arc_contrarian_cycle_master` | 과열과 폭락을 정반대로 건넌 역발상 투자자 | hidden | 238 | 4.76% |
| `arc_fomo_burnout_scar` | 남의 수익률에 흔들려 10년을 날린 추격매수자 | general | 229 | 4.58% |
| `arc_jeonse_trap_wipeout` | 역전세와 보증금 사고로 계좌를 비운 세대 | general | 217 | 4.34% |
| `inflation_eroded_saver` | 원금은 지켰지만 물가에 깎인 통장 | general | 204 | 4.08% |
| `arc_solo_business_owner` | 월급 밖에서 자기 현금흐름을 세운 1인 사업가 | special | 194 | 3.88% |
| `arc_family_burden_thin_retire` | 가족을 먼저 챙기다 내 노후가 얇아진 가장 | general | 168 | 3.36% |
| `arc_returnee_restart` | 해외 경력을 접고 한국에서 다시 쌓은 역이민자 | general | 167 | 3.34% |
| `arc_global_dollar_settler` | 달러 연봉과 해외 복리로 국경을 넘은 정착자 | special | 154 | 3.08% |
| `scam_proof_defender` | 유혹과 사기를 걸러낸 냉철한 방어자 | general | 131 | 2.62% |
| `arc_family_shield_balance` | 부모 간병과 가계를 함께 지켜낸 든든한 버팀목 | special | 123 | 2.46% |
| `arc_startup_exit` | 지분을 현금으로 바꾼 엑시트 창업가 | hidden | 122 | 2.44% |
| `startup_game_changer` | 창업으로 인생의 판을 바꾼 승부사 | general | 120 | 2.4% |
| `debt_free_home_peace` | 대출 없는 내 집 한 채와 평온한 노후 | general | 115 | 2.3% |
| `arc_startup_debt_closure` | 폐업 정리와 빚을 안고 돌아온 전직 대표 | general | 109 | 2.18% |
| `safety_deposit_citizen` | 예적금으로 조용히 완주한 안전지향 시민 | general | 109 | 2.18% |
| `phoenix_debt_comeback` | 마이너스 계좌의 바닥을 찍고 다시 일어난 오뚝이 | hidden | 102 | 2.04% |
| `imf_survivor_builder` | IMF의 폐허를 건너 집과 계좌를 세운 세대 | special | 101 | 2.02% |
| `arc_midlife_layoff_pivot` | 마흔의 희망퇴직 뒤 생계를 다시 짠 생존자 | general | 91 | 1.82% |
| `quiet_millionaire_minimalist` | 소비 욕심을 비워 조용히 10억을 넘긴 미니멀리스트 | hidden | 88 | 1.76% |
| `health_cost_retirement` | 자산은 남았지만 건강을 많이 쓴 은퇴 | general | 87 | 1.74% |
| `arc_corporate_executive` | 조직의 끝까지 올라가 보상을 거머쥔 임원 | special | 85 | 1.7% |
| `childhood_shareholder_50y` | 열 살 세뱃돈 1주로 시작한 50년 주주 | hidden | 84 | 1.68% |
| `high_birth_slipped` | 유리한 출발선에서 방심으로 미끄러진 삶 | general | 83 | 1.66% |
| `arc_self_employed_squeeze` | 임대료와 인건비에 쫓겨 버텨낸 자영업자 | general | 81 | 1.62% |
| `gangnam_own_pace` | 강남의 비교 게임에서 자기 삶을 찾은 사람 | special | 81 | 1.62% |
| `fulltime_trader_solitude` | 전업 투자자의 고독한 승부 | hidden | 80 | 1.6% |
| `regional_to_seoul_roots` | 지방에서 상경해 서울에 뿌리내린 사람 | special | 80 | 1.6% |
| `steady_ordinary_life` | 흔들리면서도 끝내 완주한 보통의 삶 | general | 76 | 1.52% |
| `public_servant_steady` | 연금과 성실함으로 채운 공직자의 삶 | general | 74 | 1.48% |
| `late_bloomer_40s` | 40대에 눈을 떠 노후를 바꾼 대기만성 | general | 53 | 1.06% |
| `suburb_commuter_pillar` | 왕복 세 시간 통근길에서 자산을 일군 가장 | special | 51 | 1.02% |
| `early_fire_quiet` | 조용히 자유를 산 파이어족 | hidden | 45 | 0.9% |
| `stock_focus_renter` | 집 대신 주식에 집중해 복리를 키운 전략가 | general | 45 | 0.9% |
| `career_salary_climber` | 연봉과 이직으로 정면 돌파한 커리어형 | general | 44 | 0.88% |
| `high_birth_steward` | 높은 출발선을 끝까지 지킨 관리자 | general | 42 | 0.84% |
| `thin_retirement_working_60s` | 예순에도 일을 놓지 못하는 얇은 노후 | general | 41 | 0.82% |
| `yeonkkeul_wave_survivor` | 2021 영끌의 파도를 버텨낸 세대 | special | 38 | 0.76% |
| `hometown_compound_freedom` | 고향을 지키며 복리로 자유를 산 사람 | special | 36 | 0.72% |
| `ordinary_salary_billion` | 평범한 월급으로 10억을 쌓은 직장인 | general | 36 | 0.72% |
| `bottom_comeback_compound` | 하위 20%에서 복리로 운명을 뒤집은 사람 | hidden | 31 | 0.62% |
| `genz_us_ai_builder` | 10대부터 미국주식과 AI 시대를 자란 세대 | special | 28 | 0.56% |
| `dividend_pension_retiree` | 배당과 연금이 흐르는 현금흐름 은퇴자 | general | 27 | 0.54% |
| `three_crash_survivor` | 세 번의 폭락장을 견딘 생존자 | general | 23 | 0.46% |
