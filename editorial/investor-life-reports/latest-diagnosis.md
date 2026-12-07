# 투자자 인생 시뮬레이션 진단 리포트

생성 시각 2026-12-07T16:41:25.975Z / 시뮬레이션 5,000판 / 전체 사건 316종 / 신호 모드 봇 단독

## 시뮬레이션 건강도 점수

| 항목 | 점수 | 만점 | 핵심 수치 |
| --- | ---: | ---: | --- |
| 종합 건강도 | **94.2** | 100 | 4축 85점 기준 100점 정규화 |
| 선택지 딜레마 | 22.35 | 25 | 평균 엔트로피 0.85, 전략 분화 JSD 0.48, 쏠림 0건, 사문화 0건, 해금 경보 0건 |
| 사건 노출 커버리지 | 18.76 | 20 | 노출 316/316종, 미노출 0종, 비고정 최대 노출 100% |
| 결말 다양성 | 18.96 | 20 | 자연 도달 60/60종, 최대 비중 8.74% (rural_return_homesteader) |
| 경제 현실성 | 20 | 20 | 중위 중앙값 42,765만, 10억+ 17.64%, 하위층 5억+ 27.36%, 안정형 파산 2.1%, 38세 97+ 0%, 단조성 4/4, 아크 진입 56%/완료 55.88%, 오류 0건 |
| 실유저 참여도 | 대기 | 15 | 실유저 0판 (20판 미만 미반영) |

## v4.0 250년 생애·수명·몰입 지표

| 지표 | 수치 | 비고 |
| --- | --- | --- |
| 평균 턴 수 | 47.93회 (최소 10, 최대 70) | 목표 45~55회 |
| 평균 수명 | 전체 81.48세 | 1900~1964 78.11세 / 1965~2005 82.54세 / 2006~2026 83.13세 |
| 60세 은퇴 정산 / 100세+ 장수 | 20.78% / 10.52% | 선택 은퇴 및 먼 미래 생체 연장 |
| 열린 결말 고유 제목 / 모순 오류 | 4715종 / 0건 | 0건 필수 |
| 자동 난이도 분화 (investDepth) | 일상형 26.58 vs 투자형 80.62 | 선택 기반 자동 분화 |

## 10개 삶의 축 분포

| 삶의 축 ID | 라벨 | 건수 | 비중 |
| --- | --- | ---: | ---: |
| `ordinary_steady` | 평범한 일상 완주 | 164 | 3.28% |
| `family_warmth` | 가족과 시간 중심 | 459 | 9.18% |
| `home_roots` | 내 집과 정착 중심 | 650 | 13% |
| `career_craft` | 일과 실력 중심 | 418 | 8.36% |
| `compound_investor` | 장기 복리 투자 | 967 | 19.34% |
| `entrepreneur_builder` | 창업과 사업 도전 | 136 | 2.72% |
| `crisis_survivor` | 격변과 재기 돌파 | 311 | 6.22% |
| `minimal_freedom` | 소박한 자립과 여유 | 1381 | 27.62% |
| `late_care_giver` | 돌봄과 책임의 삶 | 158 | 3.16% |
| `bio_longevity` | 초장수 바이오 시대 | 356 | 7.12% |

## 우선 개선 과제 TOP 5

| 순위 | 축 | 대상 | 진단 요약 | 개선 방향 |
| ---: | --- | --- | --- | --- |
| 1 | economic_realism | `middle_median_net_worth` | 중위 출발 60세 순자산 중앙값 42,765만 (권장 3.5~4.2억) | 소득 감쇠·생활비·주거비 곡선을 조정해 중위 3.5~4.2억 기준선 유지 |
| 2 | economic_realism | `over_10eok_rate` | 전체 10억 이상 달성률 17.64% (권장 10~15%) | 상위 복리 수익률과 고소득 감쇠 구간 균형 조정 |
| 3 | ending_diversity | `arc_family_care` | 연작 아크 arc_family_care 성공률 편중 25.91% (71/274) | 중간 단계 분기 난이도와 성공·실패 확률 보정으로 쌍둥이 결말 균형 확보 |
| 4 | ending_diversity | `arc_career_pivot` | 연작 아크 arc_career_pivot 성공률 편중 23.42% (115/491) | 중간 단계 분기 난이도와 성공·실패 확률 보정으로 쌍둥이 결말 균형 확보 |
| 5 | ending_diversity | `arc_value_conviction` | 연작 아크 arc_value_conviction 성공률 편중 27.82% (116/417) | 중간 단계 분기 난이도와 성공·실패 확률 보정으로 쌍둥이 결말 균형 확보 |

## 쏠림 선택지 상위 사건

선택지 82% 이상 쏠림 사건이 없습니다.

## 사문화 선택지 상위 사건 (상시 선택지 2% 미만)

상시 선택지 2% 미만 사문화 사건이 0건입니다.

## 조건부 해금 선택지 경보

조건부 해금 선택지 이상 항목이 0건입니다.

## 10개 멀티챕터 연작 아크 균형

| 아크 ID | 진입 | 완주 | 완주율 | 성공 | 실패 | 성공률 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `arc_startup` | 254 | 253 | 99.61% | 109 | 144 | 43.08% |
| `arc_realestate` | 491 | 489 | 99.59% | 264 | 225 | 53.99% |
| `arc_global` | 370 | 368 | 99.46% | 188 | 180 | 51.09% |
| `arc_corporate` | 209 | 207 | 99.04% | 98 | 109 | 47.34% |
| `arc_leverage` | 610 | 604 | 99.02% | 204 | 400 | 33.77% |
| `arc_family_care` | 274 | 274 | 100% | 71 | 203 | 25.91% |
| `arc_side_business` | 438 | 433 | 98.86% | 255 | 178 | 58.89% |
| `arc_dividend_income` | 324 | 323 | 99.69% | 118 | 205 | 36.53% |
| `arc_career_pivot` | 492 | 491 | 99.8% | 115 | 376 | 23.42% |
| `arc_value_conviction` | 418 | 417 | 99.76% | 116 | 301 | 27.82% |

## 사각지대 미노출 사건

미노출 사건이 0건입니다.

## 출발 분위별 순자산 중앙값

| 출발 분위 | 60세 순자산 중앙값 (만 원) |
| --- | ---: |
| top5 | 78,379 |
| upper | 59,801 |
| middle | 42,765 |
| lower | 30,491 |
| bottom10 | 21,088 |

## 60개 결말 분포

| 결말 ID | 결말명 | 분류 | 건수 | 비중 |
| --- | --- | --- | ---: | ---: |
| `rural_return_homesteader` | 도시의 속도를 내려놓고 소도시에서 자급 노후를 꾸린 귀촌인 | special | 437 | 8.74% |
| `family_and_time_first` | 수익률보다 가족과 시간을 지켜낸 삶 | general | 317 | 6.34% |
| `inflation_eroded_saver` | 원금은 지켰지만 물가에 깎인 통장 | general | 227 | 4.54% |
| `angel_network_patron` | 동료와 후배의 도전에 투자해 함께 큰 초기 투자자 | hidden | 209 | 4.18% |
| `arc_fomo_burnout_scar` | 남의 수익률에 흔들려 10년을 날린 추격매수자 | general | 193 | 3.86% |
| `phoenix_debt_comeback` | 마이너스 계좌의 바닥을 찍고 다시 일어난 오뚝이 | hidden | 160 | 3.2% |
| `high_birth_slipped` | 유리한 출발선에서 방심으로 미끄러진 삶 | general | 159 | 3.18% |
| `multi_cycle_all_weather` | 주식 채권 금 현금으로 어떤 장세도 넘긴 올웨더 설계자 | hidden | 141 | 2.82% |
| `startup_game_changer` | 창업으로 인생의 판을 바꾼 승부사 | general | 125 | 2.5% |
| `arc_family_burden_thin_retire` | 가족을 먼저 챙기다 내 노후가 얇아진 가장 | general | 122 | 2.44% |
| `quiet_millionaire_minimalist` | 소비 욕심을 비워 조용히 10억을 넘긴 미니멀리스트 | hidden | 122 | 2.44% |
| `arc_contrarian_cycle_master` | 과열과 폭락을 정반대로 건넌 역발상 투자자 | hidden | 117 | 2.34% |
| `three_crash_survivor` | 세 번의 폭락장을 견딘 생존자 | general | 117 | 2.34% |
| `safety_deposit_citizen` | 예적금으로 조용히 완주한 안전지향 시민 | general | 115 | 2.3% |
| `arc_reconstruction_jackpot` | 분담금의 겨울을 버텨 새 집을 쥔 재건축 승부사 | special | 111 | 2.22% |
| `arc_pivot_sunk_cost` | 전환의 수업료를 안고 일상을 다시 세운 도전자 | general | 107 | 2.14% |
| `freelance_craft_veteran` | 조직 밖에서 내 이름값으로 평생을 버틴 독립 전문가 | general | 106 | 2.12% |
| `arc_jeonse_trap_wipeout` | 역전세와 보증금 사고로 계좌를 비운 세대 | general | 104 | 2.08% |
| `ordinary_salary_billion` | 평범한 월급으로 10억을 쌓은 직장인 | general | 103 | 2.06% |
| `high_birth_steward` | 높은 출발선을 끝까지 지킨 관리자 | general | 101 | 2.02% |
| `arc_yield_trap_erosion` | 높은 분배율에 원금이 깎인 배당 투자자 | general | 97 | 1.94% |
| `bottom_comeback_compound` | 하위 20%에서 복리로 운명을 뒤집은 사람 | hidden | 97 | 1.94% |
| `gangnam_own_pace` | 강남의 비교 게임에서 자기 삶을 찾은 사람 | special | 81 | 1.62% |
| `arc_solo_business_owner` | 월급 밖에서 자기 현금흐름을 세운 1인 사업가 | special | 80 | 1.6% |
| `stock_focus_renter` | 집 대신 주식에 집중해 복리를 키운 전략가 | general | 78 | 1.56% |
| `thin_retirement_working_60s` | 예순에도 일을 놓지 못하는 얇은 노후 | general | 76 | 1.52% |
| `arc_returnee_restart` | 해외 경력을 접고 한국에서 다시 쌓은 역이민자 | general | 72 | 1.44% |
| `arc_value_trap_lesson` | 싸 보였던 기업의 함정에서 분산의 값을 배운 주주 | general | 71 | 1.42% |
| `arc_self_employed_squeeze` | 임대료와 인건비에 쫓겨 버텨낸 자영업자 | general | 70 | 1.4% |
| `childhood_shareholder_50y` | 열 살 세뱃돈 1주로 시작한 50년 주주 | hidden | 70 | 1.4% |
| `arc_global_dollar_settler` | 달러 연봉과 해외 복리로 국경을 넘은 정착자 | special | 67 | 1.34% |
| `health_cost_retirement` | 자산은 남았지만 건강을 많이 쓴 은퇴 | general | 67 | 1.34% |
| `multi_home_rent_landlord` | 실거주 너머 임대 현금흐름까지 구축한 부동산 자산가 | special | 66 | 1.32% |
| `debt_free_home_peace` | 대출 없는 내 집 한 채와 평온한 노후 | general | 64 | 1.28% |
| `arc_conviction_tenbagger` | 긴 저평가를 견뎌내 텐배거를 쥔 발굴 투자자 | hidden | 59 | 1.18% |
| `public_servant_steady` | 연금과 성실함으로 채운 공직자의 삶 | general | 55 | 1.1% |
| `arc_startup_debt_closure` | 폐업 정리와 빚을 안고 돌아온 전직 대표 | general | 54 | 1.08% |
| `imf_survivor_builder` | IMF의 폐허를 건너 집과 계좌를 세운 세대 | special | 47 | 0.94% |
| `arc_startup_exit` | 지분을 현금으로 바꾼 엑시트 창업가 | hidden | 44 | 0.88% |
| `arc_second_act_master` | 마흔의 전환으로 두 번째 전성기를 연 전문가 | special | 40 | 0.8% |
| `scam_proof_defender` | 유혹과 사기를 걸러낸 냉철한 방어자 | general | 40 | 0.8% |
| `hometown_compound_freedom` | 고향을 지키며 복리로 자유를 산 사람 | special | 39 | 0.78% |
| `genz_us_ai_builder` | 10대부터 미국주식과 AI 시대를 자란 세대 | special | 37 | 0.74% |
| `debt_recovery_rebuilder` | 빚의 무게를 털어내고 다시 흑자 가계를 세운 재기 생활인 | general | 35 | 0.7% |
| `dividend_pension_retiree` | 배당과 연금이 흐르는 현금흐름 은퇴자 | general | 35 | 0.7% |
| `arc_midlife_layoff_pivot` | 마흔의 희망퇴직 뒤 생계를 다시 짠 생존자 | general | 33 | 0.66% |
| `arc_family_shield_balance` | 부모 간병과 가계를 함께 지켜낸 든든한 버팀목 | special | 29 | 0.58% |
| `fulltime_trader_solitude` | 전업 투자자의 고독한 승부 | hidden | 28 | 0.56% |
| `arc_cashflow_architect` | 배당과 이자로 두 번째 월급을 세운 설계자 | special | 27 | 0.54% |
| `suburb_commuter_pillar` | 왕복 세 시간 통근길에서 자산을 일군 가장 | special | 23 | 0.46% |
| `arc_corporate_executive` | 조직의 끝까지 올라가 보상을 거머쥔 임원 | special | 22 | 0.44% |
| `late_bloomer_40s` | 40대에 눈을 떠 노후를 바꾼 대기만성 | general | 18 | 0.36% |
| `margin_night_bankrupt` | 본전 욕심에 10년을 돌아온 밤 | hidden | 17 | 0.34% |
| `yeonkkeul_wave_survivor` | 2021 영끌의 파도를 버텨낸 세대 | special | 16 | 0.32% |
| `solo_global_nomad` | 월세와 달러 자산으로 자유를 누린 글로벌 유목민 | hidden | 14 | 0.28% |
| `regional_to_seoul_roots` | 지방에서 상경해 서울에 뿌리내린 사람 | special | 12 | 0.24% |
| `early_fire_quiet` | 조용히 자유를 산 파이어족 | hidden | 8 | 0.16% |
| `steady_ordinary_life` | 흔들리면서도 끝내 완주한 보통의 삶 | general | 8 | 0.16% |
| `knowledge_creator_author` | 글과 강의로 지식 자산을 남긴 생활 리서처 | general | 7 | 0.14% |
| `career_salary_climber` | 연봉과 이직으로 정면 돌파한 커리어형 | general | 4 | 0.08% |
