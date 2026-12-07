# 투자자 인생 시뮬레이션 진단 리포트

생성 시각 2026-12-07T16:10:07.672Z / 시뮬레이션 5,000판 / 전체 사건 316종 / 신호 모드 봇 단독

## 시뮬레이션 건강도 점수

| 항목 | 점수 | 만점 | 핵심 수치 |
| --- | ---: | ---: | --- |
| 종합 건강도 | **93.59** | 100 | 4축 85점 기준 100점 정규화 |
| 선택지 딜레마 | 21.83 | 25 | 평균 엔트로피 0.83, 전략 분화 JSD 0.48, 쏠림 7건, 사문화 19건, 해금 경보 0건 |
| 사건 노출 커버리지 | 18.76 | 20 | 노출 316/316종, 미노출 0종, 비고정 최대 노출 100% |
| 결말 다양성 | 18.96 | 20 | 자연 도달 60/60종, 최대 비중 7.82% (family_and_time_first) |
| 경제 현실성 | 20 | 20 | 중위 중앙값 37,753만, 10억+ 16.9%, 하위층 5억+ 25.78%, 안정형 파산 2.94%, 38세 97+ 0%, 단조성 4/4, 아크 진입 55.64%/완료 55.56%, 오류 0건 |
| 실유저 참여도 | 대기 | 15 | 실유저 0판 (20판 미만 미반영) |

## v4.0 250년 생애·수명·몰입 지표

| 지표 | 수치 | 비고 |
| --- | --- | --- |
| 평균 턴 수 | 48.37회 (최소 10, 최대 69) | 목표 45~55회 |
| 평균 수명 | 전체 82.64세 | 1900~1964 78.38세 / 1965~2005 84.01세 / 2006~2026 84.43세 |
| 60세 은퇴 정산 / 100세+ 장수 | 20.92% / 14.76% | 선택 은퇴 및 먼 미래 생체 연장 |
| 열린 결말 고유 제목 / 모순 오류 | 4699종 / 0건 | 0건 필수 |
| 자동 난이도 분화 (investDepth) | 일상형 25.14 vs 투자형 79.57 | 선택 기반 자동 분화 |

## 우선 개선 과제 TOP 5

| 순위 | 축 | 대상 | 진단 요약 | 개선 방향 |
| ---: | --- | --- | --- | --- |
| 1 | choice_dilemma | `life_51_national_pension_check` | life_51_national_pension_check 선택지 work_longer_plan 쏠림 90.2% (엔트로피 0.32) | 사건 트레이드오프 재설계 또는 choiceStatOverrides로 비주류 선택지 보상을 보강해 가짜 딜레마 해소 |
| 2 | choice_dilemma | `life_32_childbirth_choice` | life_32_childbirth_choice 선택지 move_regional_raise_child 쏠림 89.9% (엔트로피 0.3) | 사건 트레이드오프 재설계 또는 choiceStatOverrides로 비주류 선택지 보상을 보강해 가짜 딜레마 해소 |
| 3 | choice_dilemma | `mortality_crisis_accident` | mortality_crisis_accident 선택지 mort_acc_family_care_long 쏠림 87.7% (엔트로피 0.42) | 사건 트레이드오프 재설계 또는 choiceStatOverrides로 비주류 선택지 보상을 보강해 가짜 딜레마 해소 |
| 4 | economic_realism | `over_10eok_rate` | 전체 10억 이상 달성률 16.9% (권장 10~15%) | 상위 복리 수익률과 고소득 감쇠 구간 균형 조정 |
| 5 | choice_dilemma | `life_56_retirement_hobby_plan` | life_56_retirement_hobby_plan 상시 선택지 organize_family_legacy 선택률 0% (엔트로피 0.49) | 지배당하는 허수아비 선택지에 현실적 트레이드오프 보상 또는 확률 유혹 분기 부여 |

## 쏠림 선택지 상위 사건

| 사건 ID | 나이 | 지배 선택지 | 비중 | 엔트로피 | 표본 수 |
| --- | --- | --- | ---: | ---: | ---: |
| `life_51_national_pension_check` | 48~58세 | `work_longer_plan` | 90.2% | 0.32 | 82 |
| `life_32_childbirth_choice` | 29~42세 | `move_regional_raise_child` | 89.9% | 0.3 | 268 |
| `mortality_crisis_accident` | 15~59세 | `mort_acc_family_care_long` | 87.7% | 0.42 | 73 |
| `life_35_home_repair_leak` | 30~58세 | `full_remodel_comfort` | 86% | 0.39 | 50 |
| `life_general_season_trip_parents` | 26~55세 | `go_trip_parents_full` | 85.2% | 0.47 | 627 |
| `life_36_spouse_money_clash` | 29~50세 | `agree_joint_and_personal` | 83.8% | 0.42 | 371 |
| `career_38_public_servant_routine` | 32~52세 | `choose_wlb_post` | 82.7% | 0.52 | 457 |

## 사문화 선택지 상위 사건 (상시 선택지 2% 미만)

| 사건 ID | 나이 | 사문화 선택지 | 최소 비중 | 엔트로피 | 표본 수 |
| --- | --- | --- | ---: | ---: | ---: |
| `life_56_retirement_hobby_plan` | 54~59세 | `organize_family_legacy` | 0% | 0.49 | 310 |
| `life_general_year_end_donation` | 28~58세 | `focus_own_savings_first` | 0% | 0.55 | 177 |
| `senior_70_major_surgery` | 68~86세 | `surg_delay_medication` | 0% | 0.59 | 2149 |
| `market_single_stock_crash` | 25~57세 | `average_down_heavily` | 0% | 0.59 | 66 |
| `hist_1910_land_survey` | 10~45세 | `buy_neighbor_land_cheap` | 0% | 0.74 | 170 |
| `hist_1950_korean_war_s1` | 14~85세 | `war_stay_hide_hometown` | 0% | 0.79 | 434 |
| `hist_1905_currency_turmoil` | 10~45세 | `lend_to_merchants` | 0% | 0.79 | 127 |
| `hist_1948_land_reform` | 20~75세 | `keep_cash_flexible` | 0.4% | 0.68 | 256 |
| `hist_general_house_repair` | 24~78세 | `patch_temporarily_save` | 0.4% | 0.79 | 480 |
| `hist_1973_oil_shock` | 20~78세 | `oil_cut_living_costs` | 0.6% | 0.74 | 719 |
| `cyber_115_transcendence` | 112~131세 | `transcend_one_last_decade` | 0.9% | 0.81 | 109 |
| `cyber_2056_longevity_clinic` | 42~102세 | `bio_accept_natural_span` | 1% | 0.65 | 2368 |

## 조건부 해금 선택지 경보

조건부 해금 선택지 이상 항목이 0건입니다.

## 10개 멀티챕터 연작 아크 균형

| 아크 ID | 진입 | 완주 | 완주율 | 성공 | 실패 | 성공률 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `arc_startup` | 254 | 252 | 99.21% | 109 | 143 | 43.25% |
| `arc_realestate` | 481 | 478 | 99.38% | 263 | 215 | 55.02% |
| `arc_global` | 375 | 374 | 99.73% | 192 | 182 | 51.34% |
| `arc_corporate` | 207 | 205 | 99.03% | 100 | 105 | 48.78% |
| `arc_leverage` | 609 | 603 | 99.01% | 202 | 401 | 33.5% |
| `arc_family_care` | 255 | 255 | 100% | 76 | 179 | 29.8% |
| `arc_side_business` | 439 | 435 | 99.09% | 260 | 175 | 59.77% |
| `arc_dividend_income` | 329 | 329 | 100% | 120 | 209 | 36.47% |
| `arc_career_pivot` | 485 | 484 | 99.79% | 107 | 377 | 22.11% |
| `arc_value_conviction` | 424 | 423 | 99.76% | 120 | 303 | 28.37% |

## 사각지대 미노출 사건

미노출 사건이 0건입니다.

## 출발 분위별 순자산 중앙값

| 출발 분위 | 60세 순자산 중앙값 (만 원) |
| --- | ---: |
| top5 | 78,379 |
| upper | 56,866 |
| middle | 37,753 |
| lower | 26,654 |
| bottom10 | 18,778 |

## 60개 결말 분포

| 결말 ID | 결말명 | 분류 | 건수 | 비중 |
| --- | --- | --- | ---: | ---: |
| `family_and_time_first` | 수익률보다 가족과 시간을 지켜낸 삶 | general | 391 | 7.82% |
| `rural_return_homesteader` | 도시의 속도를 내려놓고 소도시에서 자급 노후를 꾸린 귀촌인 | special | 342 | 6.84% |
| `inflation_eroded_saver` | 원금은 지켰지만 물가에 깎인 통장 | general | 259 | 5.18% |
| `angel_network_patron` | 동료와 후배의 도전에 투자해 함께 큰 초기 투자자 | hidden | 203 | 4.06% |
| `arc_fomo_burnout_scar` | 남의 수익률에 흔들려 10년을 날린 추격매수자 | general | 198 | 3.96% |
| `high_birth_slipped` | 유리한 출발선에서 방심으로 미끄러진 삶 | general | 174 | 3.48% |
| `safety_deposit_citizen` | 예적금으로 조용히 완주한 안전지향 시민 | general | 147 | 2.94% |
| `phoenix_debt_comeback` | 마이너스 계좌의 바닥을 찍고 다시 일어난 오뚝이 | hidden | 140 | 2.8% |
| `multi_cycle_all_weather` | 주식 채권 금 현금으로 어떤 장세도 넘긴 올웨더 설계자 | hidden | 129 | 2.58% |
| `startup_game_changer` | 창업으로 인생의 판을 바꾼 승부사 | general | 122 | 2.44% |
| `arc_contrarian_cycle_master` | 과열과 폭락을 정반대로 건넌 역발상 투자자 | hidden | 116 | 2.32% |
| `arc_reconstruction_jackpot` | 분담금의 겨울을 버텨 새 집을 쥔 재건축 승부사 | special | 113 | 2.26% |
| `three_crash_survivor` | 세 번의 폭락장을 견딘 생존자 | general | 108 | 2.16% |
| `arc_family_burden_thin_retire` | 가족을 먼저 챙기다 내 노후가 얇아진 가장 | general | 107 | 2.14% |
| `bottom_comeback_compound` | 하위 20%에서 복리로 운명을 뒤집은 사람 | hidden | 106 | 2.12% |
| `high_birth_steward` | 높은 출발선을 끝까지 지킨 관리자 | general | 104 | 2.08% |
| `arc_pivot_sunk_cost` | 전환의 수업료를 안고 일상을 다시 세운 도전자 | general | 103 | 2.06% |
| `thin_retirement_working_60s` | 예순에도 일을 놓지 못하는 얇은 노후 | general | 103 | 2.06% |
| `freelance_craft_veteran` | 조직 밖에서 내 이름값으로 평생을 버틴 독립 전문가 | general | 102 | 2.04% |
| `gangnam_own_pace` | 강남의 비교 게임에서 자기 삶을 찾은 사람 | special | 101 | 2.02% |
| `ordinary_salary_billion` | 평범한 월급으로 10억을 쌓은 직장인 | general | 100 | 2% |
| `arc_jeonse_trap_wipeout` | 역전세와 보증금 사고로 계좌를 비운 세대 | general | 99 | 1.98% |
| `arc_yield_trap_erosion` | 높은 분배율에 원금이 깎인 배당 투자자 | general | 98 | 1.96% |
| `quiet_millionaire_minimalist` | 소비 욕심을 비워 조용히 10억을 넘긴 미니멀리스트 | hidden | 83 | 1.66% |
| `arc_value_trap_lesson` | 싸 보였던 기업의 함정에서 분산의 값을 배운 주주 | general | 79 | 1.58% |
| `arc_solo_business_owner` | 월급 밖에서 자기 현금흐름을 세운 1인 사업가 | special | 78 | 1.56% |
| `arc_returnee_restart` | 해외 경력을 접고 한국에서 다시 쌓은 역이민자 | general | 74 | 1.48% |
| `debt_free_home_peace` | 대출 없는 내 집 한 채와 평온한 노후 | general | 73 | 1.46% |
| `childhood_shareholder_50y` | 열 살 세뱃돈 1주로 시작한 50년 주주 | hidden | 68 | 1.36% |
| `arc_self_employed_squeeze` | 임대료와 인건비에 쫓겨 버텨낸 자영업자 | general | 67 | 1.34% |
| `stock_focus_renter` | 집 대신 주식에 집중해 복리를 키운 전략가 | general | 66 | 1.32% |
| `arc_global_dollar_settler` | 달러 연봉과 해외 복리로 국경을 넘은 정착자 | special | 65 | 1.3% |
| `health_cost_retirement` | 자산은 남았지만 건강을 많이 쓴 은퇴 | general | 62 | 1.24% |
| `arc_startup_debt_closure` | 폐업 정리와 빚을 안고 돌아온 전직 대표 | general | 61 | 1.22% |
| `multi_home_rent_landlord` | 실거주 너머 임대 현금흐름까지 구축한 부동산 자산가 | special | 61 | 1.22% |
| `imf_survivor_builder` | IMF의 폐허를 건너 집과 계좌를 세운 세대 | special | 59 | 1.18% |
| `arc_conviction_tenbagger` | 긴 저평가를 견뎌내 텐배거를 쥔 발굴 투자자 | hidden | 58 | 1.16% |
| `public_servant_steady` | 연금과 성실함으로 채운 공직자의 삶 | general | 52 | 1.04% |
| `arc_second_act_master` | 마흔의 전환으로 두 번째 전성기를 연 전문가 | special | 41 | 0.82% |
| `scam_proof_defender` | 유혹과 사기를 걸러낸 냉철한 방어자 | general | 41 | 0.82% |
| `arc_startup_exit` | 지분을 현금으로 바꾼 엑시트 창업가 | hidden | 40 | 0.8% |
| `genz_us_ai_builder` | 10대부터 미국주식과 AI 시대를 자란 세대 | special | 38 | 0.76% |
| `debt_recovery_rebuilder` | 빚의 무게를 털어내고 다시 흑자 가계를 세운 재기 생활인 | general | 37 | 0.74% |
| `arc_family_shield_balance` | 부모 간병과 가계를 함께 지켜낸 든든한 버팀목 | special | 34 | 0.68% |
| `hometown_compound_freedom` | 고향을 지키며 복리로 자유를 산 사람 | special | 34 | 0.68% |
| `arc_midlife_layoff_pivot` | 마흔의 희망퇴직 뒤 생계를 다시 짠 생존자 | general | 33 | 0.66% |
| `arc_cashflow_architect` | 배당과 이자로 두 번째 월급을 세운 설계자 | special | 32 | 0.64% |
| `dividend_pension_retiree` | 배당과 연금이 흐르는 현금흐름 은퇴자 | general | 31 | 0.62% |
| `fulltime_trader_solitude` | 전업 투자자의 고독한 승부 | hidden | 30 | 0.6% |
| `arc_corporate_executive` | 조직의 끝까지 올라가 보상을 거머쥔 임원 | special | 21 | 0.42% |
| `suburb_commuter_pillar` | 왕복 세 시간 통근길에서 자산을 일군 가장 | special | 19 | 0.38% |
| `late_bloomer_40s` | 40대에 눈을 떠 노후를 바꾼 대기만성 | general | 18 | 0.36% |
| `margin_night_bankrupt` | 본전 욕심에 10년을 돌아온 밤 | hidden | 17 | 0.34% |
| `solo_global_nomad` | 월세와 달러 자산으로 자유를 누린 글로벌 유목민 | hidden | 14 | 0.28% |
| `yeonkkeul_wave_survivor` | 2021 영끌의 파도를 버텨낸 세대 | special | 14 | 0.28% |
| `early_fire_quiet` | 조용히 자유를 산 파이어족 | hidden | 8 | 0.16% |
| `regional_to_seoul_roots` | 지방에서 상경해 서울에 뿌리내린 사람 | special | 8 | 0.16% |
| `steady_ordinary_life` | 흔들리면서도 끝내 완주한 보통의 삶 | general | 8 | 0.16% |
| `knowledge_creator_author` | 글과 강의로 지식 자산을 남긴 생활 리서처 | general | 6 | 0.12% |
| `career_salary_climber` | 연봉과 이직으로 정면 돌파한 커리어형 | general | 5 | 0.1% |
