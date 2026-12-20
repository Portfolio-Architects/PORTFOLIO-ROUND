# 투자 인생 시뮬레이션 진단 리포트

생성 시각 2026-12-20T12:21:49.023Z / 시뮬레이션 5,000판 / 전체 사건 335종 / 신호 모드 봇 단독

## 시뮬레이션 건강도 점수

| 항목 | 점수 | 만점 | 핵심 수치 |
| --- | ---: | ---: | --- |
| 종합 건강도 | **98.18** | 100 | 4축 85점 기준 100점 정규화 |
| 선택지 딜레마 | 23.84 | 25 | 평균 엔트로피 0.93, 전략 분화 JSD 0.58, 쏠림 0건, 저엔트로피(<0.75) 1건, 저분화(JSD<0.25) 0건, 사문화 0건, 해금 경보 0건, 상태모순 0건, 상식뻔함 0건 |
| 사건 노출 커버리지 | 20 | 20 | 노출 335/335종, 미노출 0종, 희소 0종, 비고정 최대 노출 38.14% |
| 결말 다양성 | 19.61 | 20 | 자연 도달 60/60종, 최대 비중 5.6% (thin_retirement_working_60s), 생애축 엔트로피 0.99 (최대 12.12% / 최소 6.26%) |
| 경제 현실성 | 20 | 20 | 중위 중앙값 35,737만, 10억+ 14.8%, 하위층 5억+ 18.51%, 적자 결말 5.28%, 안정형 파산 1.68%, 38세 97+ 0%, 단조성 4/4, 아크 진입 51.68%/완료 51.62%, 오류 0건 |
| 실유저 참여도 | 대기 | 15 | 실유저 0판 (20판 미만 미반영) |

## v4.0 250년 생애·수명·몰입 지표

| 지표 | 수치 | 비고 |
| --- | --- | --- |
| 평균 진행 스텝 | 85.5회 (최소 6, 최대 144) | 능동 허브 행동, 시간 경과, 돌발 사건 합산 기준 |
| 평균 수명 (60세 은퇴 제외) | 전체 86.91세 | 1900~1964 81.1세 / 1965~2005 88.36세 / 2006~2026 92.03세 |
| 60세 은퇴 정산 / 100세+ 장수 | 21.62% / 11.86% | 선택 은퇴 및 먼 미래 생체 연장 |
| 노후 적자 결말 (`wealthBand=debt`) | 5.28% (60세 흑자->노후 적자 152건) | 권장 4% ~ 9% |
| 개방형 생애축 편중 | 최대 12.12% / 최소 6.26% (정규화 엔트로피 0.99) | 목표 최대 18% 이하, 최소 4.5% 이상 |
| 열린 결말 고유 제목 / 모순 오류 | 4825종 / 0건 | 0건 필수 |
| 결과 문구 / 누적 장부 / 서사 몰입 감사 | 0건 / 0건 / 0건 | 각 0건 필수 |
| 자동 난이도 분화 (investDepth) | 일상형 19.77 vs 투자형 91.43 | 선택 기반 자동 분화 |
| 능동 허브 행동 다양성 | 34/34종 (판당 27.48회, 최다 `career_work_hard` 25.35%) | 미사용 0종 (최다 38% 이하 권장) |

## 최종 자산 구간 분포 및 노후 적자 요약

| 자산 구간 ID | 라벨 | 건수 | 비중 |
| --- | --- | ---: | ---: |
| `debt` | 부채 적자 구간 | 264 | 5.28% |
| `under_1eok` | 1억 원 미만 | 960 | 19.2% |
| `1_to_3eok` | 1억~3억 원 | 1137 | 22.74% |
| `3_to_6eok` | 3억~6억 원 | 1166 | 23.32% |
| `6_to_10eok` | 6억~10억 원 | 733 | 14.66% |
| `over_10eok` | 10억 원 이상 | 740 | 14.8% |

적자 결말 총 264건(5.28%) 가운데 60세 시점 흑자였다가 노후(61세+) 적자로 전환된 사례는 152건입니다.

## 10개 삶의 축 분포

| 삶의 축 ID | 라벨 | 건수 | 비중 |
| --- | --- | ---: | ---: |
| `ordinary_steady` | 평범한 일상 완주 | 520 | 10.4% |
| `family_warmth` | 가족과 시간 중심 | 606 | 12.12% |
| `home_roots` | 내 집과 정착 중심 | 539 | 10.78% |
| `career_craft` | 일과 실력 중심 | 463 | 9.26% |
| `compound_investor` | 장기 복리 투자 | 530 | 10.6% |
| `entrepreneur_builder` | 창업과 사업 도전 | 313 | 6.26% |
| `crisis_survivor` | 격변과 재기 돌파 | 485 | 9.7% |
| `minimal_freedom` | 소박한 자립과 여유 | 555 | 11.1% |
| `late_care_giver` | 돌봄과 책임의 삶 | 528 | 10.56% |
| `bio_longevity` | 초장수 바이오 시대 | 461 | 9.22% |

## 우선 개선 과제 TOP 5

발견된 주요 병목이 없습니다.

## 쏠림 선택지 상위 사건

선택지 82% 이상 쏠림 사건이 없습니다.

## 저엔트로피 사건 상위 목록 (정규화 엔트로피 0.75 미만)

| 사건 ID | 분류 | 나이 | 지배 선택지 | 비중 | 엔트로피 | 표본 수 |
| --- | --- | --- | --- | ---: | ---: | ---: |
| `career_38_fulltime_trader_slump` | career | 32~56세 | `double_down_leverage` | 74.5% | 0.66 | 51 |

## 전략 분화 저하 사건 상위 목록 (다중 페르소나 JSD 0.25 미만)

다중 페르소나 JSD 0.25 미만 사건이 0건입니다.

## 인간 상식 기준 뻔한 딜레마 진단

인간 상식 기준 일방 지배·함정·만장일치 정답 사건이 0건입니다.

## 결과 문구·누적 장부·서사 몰입 메타 감사

| 감사 영역 | 위반 건수 | 기준 |
| --- | ---: | --- |
| 결과 문구 정합성 (`outcomeText`) | 0 | 0건 |
| 누적 장부·스킵 요약·파급 태그 | 0 | 0건 |
| 서사 몰입 (인물·기억·복선·결과 비트) | 0 | 0건 |

## 사문화 선택지 상위 사건 (상시 선택지 2% 미만)

상시 선택지 2% 미만 사문화 사건이 0건입니다.

## 조건부 해금 선택지 경보

조건부 해금 선택지 이상 항목이 0건입니다.

## 10개 멀티챕터 연작 아크 균형

| 아크 ID | 진입 | 완주 | 완주율 | 성공 | 실패 | 성공률 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `arc_startup` | 351 | 351 | 100% | 155 | 196 | 44.16% |
| `arc_realestate` | 332 | 325 | 97.89% | 146 | 179 | 44.92% |
| `arc_global` | 318 | 310 | 97.48% | 110 | 200 | 35.48% |
| `arc_corporate` | 312 | 308 | 98.72% | 114 | 194 | 37.01% |
| `arc_leverage` | 784 | 763 | 97.32% | 298 | 465 | 39.06% |
| `arc_family_care` | 584 | 583 | 99.83% | 308 | 275 | 52.83% |
| `arc_side_business` | 324 | 313 | 96.6% | 111 | 202 | 35.46% |
| `arc_dividend_income` | 278 | 278 | 100% | 129 | 149 | 46.4% |
| `arc_career_pivot` | 316 | 315 | 99.68% | 122 | 193 | 38.73% |
| `arc_value_conviction` | 356 | 356 | 100% | 181 | 175 | 50.84% |

## 사각지대 미노출 및 희소 노출 사건

미노출 및 희소 노출 사건이 0건입니다.

## 출발 분위별 순자산 중앙값

| 출발 분위 | 60세 순자산 중앙값 (만 원) |
| --- | ---: |
| top5 | 82,768 |
| upper | 52,353 |
| middle | 35,737 |
| lower | 21,127 |
| bottom10 | 16,124 |

## 60개 결말 분포

| 결말 ID | 결말명 | 분류 | 건수 | 비중 |
| --- | --- | --- | ---: | ---: |
| `thin_retirement_working_60s` | 예순에도 일을 놓지 못하는 얇은 노후 | general | 280 | 5.6% |
| `public_servant_steady` | 연금과 성실함으로 채운 공직자의 삶 | general | 177 | 3.54% |
| `arc_family_burden_thin_retire` | 가족을 먼저 챙기다 내 노후가 얇아진 가장 | general | 167 | 3.34% |
| `arc_fomo_burnout_scar` | 남의 수익률에 흔들려 10년을 날린 추격매수자 | general | 152 | 3.04% |
| `arc_contrarian_cycle_master` | 과열과 폭락을 정반대로 건넌 역발상 투자자 | hidden | 151 | 3.02% |
| `high_birth_slipped` | 유리한 출발선에서 방심으로 미끄러진 삶 | general | 142 | 2.84% |
| `arc_family_shield_balance` | 부모 간병과 가계를 함께 지켜낸 든든한 버팀목 | special | 141 | 2.82% |
| `quiet_millionaire_minimalist` | 소비 욕심을 비워 조용히 10억을 넘긴 미니멀리스트 | hidden | 141 | 2.82% |
| `family_and_time_first` | 수익률보다 가족과 시간을 지켜낸 삶 | general | 135 | 2.7% |
| `angel_network_patron` | 동료와 후배의 도전에 투자해 함께 큰 초기 투자자 | hidden | 128 | 2.56% |
| `inflation_eroded_saver` | 원금은 지켰지만 물가에 깎인 통장 | general | 123 | 2.46% |
| `three_crash_survivor` | 세 번의 폭락장을 견딘 생존자 | general | 116 | 2.32% |
| `debt_recovery_rebuilder` | 빚의 무게를 털어내고 다시 흑자 가계를 세운 재기 생활인 | general | 112 | 2.24% |
| `freelance_craft_veteran` | 조직 밖에서 내 이름값으로 평생을 버틴 독립 전문가 | general | 111 | 2.22% |
| `genz_us_ai_builder` | 10대부터 미국주식과 AI 시대를 자란 세대 | special | 109 | 2.18% |
| `high_birth_steward` | 높은 출발선을 끝까지 지킨 관리자 | general | 109 | 2.18% |
| `multi_cycle_all_weather` | 주식 채권 금 현금으로 어떤 장세도 넘긴 올웨더 설계자 | hidden | 108 | 2.16% |
| `ordinary_salary_billion` | 평범한 월급으로 10억을 쌓은 직장인 | general | 108 | 2.16% |
| `suburb_commuter_pillar` | 왕복 세 시간 통근길에서 자산을 일군 가장 | special | 106 | 2.12% |
| `dividend_pension_retiree` | 배당과 연금이 흐르는 현금흐름 은퇴자 | general | 105 | 2.1% |
| `rural_return_homesteader` | 도시의 속도를 내려놓고 소도시에서 자급 노후를 꾸린 귀촌인 | special | 92 | 1.84% |
| `early_fire_quiet` | 조용히 자유를 산 파이어족 | hidden | 90 | 1.8% |
| `arc_returnee_restart` | 해외 경력을 접고 한국에서 다시 쌓은 역이민자 | general | 89 | 1.78% |
| `hometown_compound_freedom` | 고향을 지키며 복리로 자유를 산 사람 | special | 89 | 1.78% |
| `bottom_comeback_compound` | 하위 20%에서 복리로 운명을 뒤집은 사람 | hidden | 87 | 1.74% |
| `debt_free_home_peace` | 대출 없는 내 집 한 채와 평온한 노후 | general | 86 | 1.72% |
| `career_salary_climber` | 연봉과 이직으로 정면 돌파한 커리어형 | general | 84 | 1.68% |
| `safety_deposit_citizen` | 예적금으로 조용히 완주한 안전지향 시민 | general | 82 | 1.64% |
| `arc_jeonse_trap_wipeout` | 역전세와 보증금 사고로 계좌를 비운 세대 | general | 81 | 1.62% |
| `arc_startup_debt_closure` | 폐업 정리와 빚을 안고 돌아온 전직 대표 | general | 77 | 1.54% |
| `arc_conviction_tenbagger` | 긴 저평가를 견뎌내 텐배거를 쥔 발굴 투자자 | hidden | 72 | 1.44% |
| `phoenix_debt_comeback` | 마이너스 계좌의 바닥을 찍고 다시 일어난 오뚝이 | hidden | 72 | 1.44% |
| `arc_startup_exit` | 지분을 현금으로 바꾼 엑시트 창업가 | hidden | 68 | 1.36% |
| `gangnam_own_pace` | 강남의 비교 게임에서 자기 삶을 찾은 사람 | special | 65 | 1.3% |
| `arc_corporate_executive` | 조직의 끝까지 올라가 보상을 거머쥔 임원 | special | 63 | 1.26% |
| `late_bloomer_40s` | 40대에 눈을 떠 노후를 바꾼 대기만성 | general | 62 | 1.24% |
| `imf_survivor_builder` | IMF의 폐허를 건너 집과 계좌를 세운 세대 | special | 61 | 1.22% |
| `startup_game_changer` | 창업으로 인생의 판을 바꾼 승부사 | general | 61 | 1.22% |
| `childhood_shareholder_50y` | 열 살 세뱃돈 1주로 시작한 50년 주주 | hidden | 59 | 1.18% |
| `stock_focus_renter` | 집 대신 주식에 집중해 복리를 키운 전략가 | general | 57 | 1.14% |
| `arc_yield_trap_erosion` | 높은 분배율에 원금이 깎인 배당 투자자 | general | 49 | 0.98% |
| `multi_home_rent_landlord` | 실거주 너머 임대 현금흐름까지 구축한 부동산 자산가 | special | 49 | 0.98% |
| `yeonkkeul_wave_survivor` | 2021 영끌의 파도를 버텨낸 세대 | special | 47 | 0.94% |
| `health_cost_retirement` | 자산은 남았지만 건강을 많이 쓴 은퇴 | general | 45 | 0.9% |
| `knowledge_creator_author` | 글과 강의로 지식 자산을 남긴 생활 리서처 | general | 45 | 0.9% |
| `arc_self_employed_squeeze` | 임대료와 인건비에 쫓겨 버텨낸 자영업자 | general | 44 | 0.88% |
| `arc_midlife_layoff_pivot` | 마흔의 희망퇴직 뒤 생계를 다시 짠 생존자 | general | 41 | 0.82% |
| `solo_global_nomad` | 월세와 달러 자산으로 자유를 누린 글로벌 유목민 | hidden | 41 | 0.82% |
| `arc_pivot_sunk_cost` | 전환의 수업료를 안고 일상을 다시 세운 도전자 | general | 40 | 0.8% |
| `arc_cashflow_architect` | 배당과 이자로 두 번째 월급을 세운 설계자 | special | 39 | 0.78% |
| `arc_reconstruction_jackpot` | 분담금의 겨울을 버텨 새 집을 쥔 재건축 승부사 | special | 39 | 0.78% |
| `arc_global_dollar_settler` | 달러 연봉과 해외 복리로 국경을 넘은 정착자 | special | 37 | 0.74% |
| `margin_night_bankrupt` | 본전 욕심에 10년을 돌아온 밤 | hidden | 37 | 0.74% |
| `arc_second_act_master` | 마흔의 전환으로 두 번째 전성기를 연 전문가 | special | 36 | 0.72% |
| `arc_solo_business_owner` | 월급 밖에서 자기 현금흐름을 세운 1인 사업가 | special | 35 | 0.7% |
| `scam_proof_defender` | 유혹과 사기를 걸러낸 냉철한 방어자 | general | 35 | 0.7% |
| `fulltime_trader_solitude` | 전업 투자자의 고독한 승부 | hidden | 34 | 0.68% |
| `steady_ordinary_life` | 흔들리면서도 끝내 완주한 보통의 삶 | general | 34 | 0.68% |
| `regional_to_seoul_roots` | 지방에서 상경해 서울에 뿌리내린 사람 | special | 31 | 0.62% |
| `arc_value_trap_lesson` | 싸 보였던 기업의 함정에서 분산의 값을 배운 주주 | general | 24 | 0.48% |
