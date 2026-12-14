# 투자 인생 시뮬레이션 진단 리포트

생성 시각 2026-12-14T02:05:08.568Z / 시뮬레이션 5,000판 / 전체 사건 335종 / 신호 모드 봇 단독

## 시뮬레이션 건강도 점수

| 항목 | 점수 | 만점 | 핵심 수치 |
| --- | ---: | ---: | --- |
| 종합 건강도 | **97.71** | 100 | 4축 85점 기준 100점 정규화 |
| 선택지 딜레마 | 23.62 | 25 | 평균 엔트로피 0.92, 전략 분화 JSD 0.56, 쏠림 0건, 저엔트로피(<0.75) 0건, 저분화(JSD<0.25) 0건, 사문화 0건, 해금 경보 0건, 상태모순 0건, 상식뻔함 0건 |
| 사건 노출 커버리지 | 20 | 20 | 노출 335/335종, 미노출 0종, 희소 0종, 비고정 최대 노출 37.46% |
| 결말 다양성 | 19.43 | 20 | 자연 도달 60/60종, 최대 비중 5.4% (family_and_time_first), 생애축 엔트로피 0.99 (최대 14.6% / 최소 6.34%) |
| 경제 현실성 | 20 | 20 | 중위 중앙값 36,618만, 10억+ 14.62%, 하위층 5억+ 18.04%, 적자 결말 5.26%, 안정형 파산 1.96%, 38세 97+ 0%, 단조성 4/4, 아크 진입 51.2%/완료 51.1%, 오류 0건 |
| 실유저 참여도 | 대기 | 15 | 실유저 0판 (20판 미만 미반영) |

## v4.0 250년 생애·수명·몰입 지표

| 지표 | 수치 | 비고 |
| --- | --- | --- |
| 평균 진행 스텝 | 85.36회 (최소 6, 최대 157) | 능동 허브 행동, 시간 경과, 돌발 사건 합산 기준 |
| 평균 수명 (60세 은퇴 제외) | 전체 86.54세 | 1900~1964 81.03세 / 1965~2005 87.85세 / 2006~2026 91.88세 |
| 60세 은퇴 정산 / 100세+ 장수 | 21.4% / 11.4% | 선택 은퇴 및 먼 미래 생체 연장 |
| 노후 적자 결말 (`wealthBand=debt`) | 5.26% (60세 흑자->노후 적자 146건) | 권장 4% ~ 9% |
| 개방형 생애축 편중 | 최대 14.6% / 최소 6.34% (정규화 엔트로피 0.99) | 목표 최대 18% 이하, 최소 4.5% 이상 |
| 열린 결말 고유 제목 / 모순 오류 | 4816종 / 0건 | 0건 필수 |
| 결과 문구 / 누적 장부 / 서사 몰입 감사 | 0건 / 0건 / 0건 | 각 0건 필수 |
| 자동 난이도 분화 (investDepth) | 일상형 18.66 vs 투자형 91.04 | 선택 기반 자동 분화 |
| 능동 허브 행동 다양성 | 34/34종 (판당 27.44회, 최다 `career_work_hard` 25.23%) | 미사용 0종 (최다 38% 이하 권장) |

## 최종 자산 구간 분포 및 노후 적자 요약

| 자산 구간 ID | 라벨 | 건수 | 비중 |
| --- | --- | ---: | ---: |
| `debt` | 부채 적자 구간 | 263 | 5.26% |
| `under_1eok` | 1억 원 미만 | 983 | 19.66% |
| `1_to_3eok` | 1억~3억 원 | 1113 | 22.26% |
| `3_to_6eok` | 3억~6억 원 | 1160 | 23.2% |
| `6_to_10eok` | 6억~10억 원 | 750 | 15% |
| `over_10eok` | 10억 원 이상 | 731 | 14.62% |

적자 결말 총 263건(5.26%) 가운데 60세 시점 흑자였다가 노후(61세+) 적자로 전환된 사례는 146건입니다.

## 10개 삶의 축 분포

| 삶의 축 ID | 라벨 | 건수 | 비중 |
| --- | --- | ---: | ---: |
| `ordinary_steady` | 평범한 일상 완주 | 523 | 10.46% |
| `family_warmth` | 가족과 시간 중심 | 730 | 14.6% |
| `home_roots` | 내 집과 정착 중심 | 530 | 10.6% |
| `career_craft` | 일과 실력 중심 | 482 | 9.64% |
| `compound_investor` | 장기 복리 투자 | 516 | 10.32% |
| `entrepreneur_builder` | 창업과 사업 도전 | 317 | 6.34% |
| `crisis_survivor` | 격변과 재기 돌파 | 528 | 10.56% |
| `minimal_freedom` | 소박한 자립과 여유 | 383 | 7.66% |
| `late_care_giver` | 돌봄과 책임의 삶 | 548 | 10.96% |
| `bio_longevity` | 초장수 바이오 시대 | 443 | 8.86% |

## 우선 개선 과제 TOP 5

발견된 주요 병목이 없습니다.

## 쏠림 선택지 상위 사건

선택지 82% 이상 쏠림 사건이 없습니다.

## 저엔트로피 사건 상위 목록 (정규화 엔트로피 0.75 미만)

정규화 엔트로피 0.75 미만 사건이 0건입니다.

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
| `arc_startup` | 340 | 340 | 100% | 173 | 167 | 50.88% |
| `arc_realestate` | 330 | 322 | 97.58% | 169 | 153 | 52.48% |
| `arc_global` | 312 | 303 | 97.12% | 107 | 196 | 35.31% |
| `arc_corporate` | 314 | 310 | 98.73% | 133 | 177 | 42.9% |
| `arc_leverage` | 618 | 593 | 95.95% | 235 | 358 | 39.63% |
| `arc_family_care` | 604 | 603 | 99.83% | 337 | 266 | 55.89% |
| `arc_side_business` | 344 | 335 | 97.38% | 108 | 227 | 32.24% |
| `arc_dividend_income` | 300 | 299 | 99.67% | 138 | 161 | 46.15% |
| `arc_career_pivot` | 365 | 364 | 99.73% | 139 | 225 | 38.19% |
| `arc_value_conviction` | 370 | 370 | 100% | 187 | 183 | 50.54% |

## 사각지대 미노출 및 희소 노출 사건

미노출 및 희소 노출 사건이 0건입니다.

## 출발 분위별 순자산 중앙값

| 출발 분위 | 60세 순자산 중앙값 (만 원) |
| --- | ---: |
| top5 | 75,010 |
| upper | 53,464 |
| middle | 36,618 |
| lower | 21,829 |
| bottom10 | 15,489 |

## 60개 결말 분포

| 결말 ID | 결말명 | 분류 | 건수 | 비중 |
| --- | --- | --- | ---: | ---: |
| `family_and_time_first` | 수익률보다 가족과 시간을 지켜낸 삶 | general | 270 | 5.4% |
| `thin_retirement_working_60s` | 예순에도 일을 놓지 못하는 얇은 노후 | general | 264 | 5.28% |
| `angel_network_patron` | 동료와 후배의 도전에 투자해 함께 큰 초기 투자자 | hidden | 237 | 4.74% |
| `arc_family_burden_thin_retire` | 가족을 먼저 챙기다 내 노후가 얇아진 가장 | general | 199 | 3.98% |
| `high_birth_slipped` | 유리한 출발선에서 방심으로 미끄러진 삶 | general | 195 | 3.9% |
| `inflation_eroded_saver` | 원금은 지켰지만 물가에 깎인 통장 | general | 155 | 3.1% |
| `arc_family_shield_balance` | 부모 간병과 가계를 함께 지켜낸 든든한 버팀목 | special | 146 | 2.92% |
| `quiet_millionaire_minimalist` | 소비 욕심을 비워 조용히 10억을 넘긴 미니멀리스트 | hidden | 136 | 2.72% |
| `debt_recovery_rebuilder` | 빚의 무게를 털어내고 다시 흑자 가계를 세운 재기 생활인 | general | 133 | 2.66% |
| `public_servant_steady` | 연금과 성실함으로 채운 공직자의 삶 | general | 128 | 2.56% |
| `three_crash_survivor` | 세 번의 폭락장을 견딘 생존자 | general | 127 | 2.54% |
| `arc_fomo_burnout_scar` | 남의 수익률에 흔들려 10년을 날린 추격매수자 | general | 120 | 2.4% |
| `genz_us_ai_builder` | 10대부터 미국주식과 AI 시대를 자란 세대 | special | 116 | 2.32% |
| `ordinary_salary_billion` | 평범한 월급으로 10억을 쌓은 직장인 | general | 114 | 2.28% |
| `multi_cycle_all_weather` | 주식 채권 금 현금으로 어떤 장세도 넘긴 올웨더 설계자 | hidden | 109 | 2.18% |
| `arc_contrarian_cycle_master` | 과열과 폭락을 정반대로 건넌 역발상 투자자 | hidden | 106 | 2.12% |
| `freelance_craft_veteran` | 조직 밖에서 내 이름값으로 평생을 버틴 독립 전문가 | general | 102 | 2.04% |
| `high_birth_steward` | 높은 출발선을 끝까지 지킨 관리자 | general | 96 | 1.92% |
| `suburb_commuter_pillar` | 왕복 세 시간 통근길에서 자산을 일군 가장 | special | 94 | 1.88% |
| `arc_startup_exit` | 지분을 현금으로 바꾼 엑시트 창업가 | hidden | 91 | 1.82% |
| `hometown_compound_freedom` | 고향을 지키며 복리로 자유를 산 사람 | special | 85 | 1.7% |
| `bottom_comeback_compound` | 하위 20%에서 복리로 운명을 뒤집은 사람 | hidden | 83 | 1.66% |
| `late_bloomer_40s` | 40대에 눈을 떠 노후를 바꾼 대기만성 | general | 80 | 1.6% |
| `arc_returnee_restart` | 해외 경력을 접고 한국에서 다시 쌓은 역이민자 | general | 78 | 1.56% |
| `career_salary_climber` | 연봉과 이직으로 정면 돌파한 커리어형 | general | 78 | 1.56% |
| `imf_survivor_builder` | IMF의 폐허를 건너 집과 계좌를 세운 세대 | special | 77 | 1.54% |
| `early_fire_quiet` | 조용히 자유를 산 파이어족 | hidden | 76 | 1.52% |
| `arc_startup_debt_closure` | 폐업 정리와 빚을 안고 돌아온 전직 대표 | general | 75 | 1.5% |
| `rural_return_homesteader` | 도시의 속도를 내려놓고 소도시에서 자급 노후를 꾸린 귀촌인 | special | 71 | 1.42% |
| `arc_conviction_tenbagger` | 긴 저평가를 견뎌내 텐배거를 쥔 발굴 투자자 | hidden | 70 | 1.4% |
| `debt_free_home_peace` | 대출 없는 내 집 한 채와 평온한 노후 | general | 70 | 1.4% |
| `phoenix_debt_comeback` | 마이너스 계좌의 바닥을 찍고 다시 일어난 오뚝이 | hidden | 69 | 1.38% |
| `gangnam_own_pace` | 강남의 비교 게임에서 자기 삶을 찾은 사람 | special | 67 | 1.34% |
| `arc_pivot_sunk_cost` | 전환의 수업료를 안고 일상을 다시 세운 도전자 | general | 66 | 1.32% |
| `arc_corporate_executive` | 조직의 끝까지 올라가 보상을 거머쥔 임원 | special | 65 | 1.3% |
| `arc_jeonse_trap_wipeout` | 역전세와 보증금 사고로 계좌를 비운 세대 | general | 65 | 1.3% |
| `stock_focus_renter` | 집 대신 주식에 집중해 복리를 키운 전략가 | general | 64 | 1.28% |
| `childhood_shareholder_50y` | 열 살 세뱃돈 1주로 시작한 50년 주주 | hidden | 59 | 1.18% |
| `arc_self_employed_squeeze` | 임대료와 인건비에 쫓겨 버텨낸 자영업자 | general | 50 | 1% |
| `safety_deposit_citizen` | 예적금으로 조용히 완주한 안전지향 시민 | general | 50 | 1% |
| `arc_second_act_master` | 마흔의 전환으로 두 번째 전성기를 연 전문가 | special | 48 | 0.96% |
| `arc_yield_trap_erosion` | 높은 분배율에 원금이 깎인 배당 투자자 | general | 45 | 0.9% |
| `arc_midlife_layoff_pivot` | 마흔의 희망퇴직 뒤 생계를 다시 짠 생존자 | general | 40 | 0.8% |
| `margin_night_bankrupt` | 본전 욕심에 10년을 돌아온 밤 | hidden | 40 | 0.8% |
| `yeonkkeul_wave_survivor` | 2021 영끌의 파도를 버텨낸 세대 | special | 40 | 0.8% |
| `health_cost_retirement` | 자산은 남았지만 건강을 많이 쓴 은퇴 | general | 36 | 0.72% |
| `scam_proof_defender` | 유혹과 사기를 걸러낸 냉철한 방어자 | general | 36 | 0.72% |
| `arc_reconstruction_jackpot` | 분담금의 겨울을 버텨 새 집을 쥔 재건축 승부사 | special | 35 | 0.7% |
| `solo_global_nomad` | 월세와 달러 자산으로 자유를 누린 글로벌 유목민 | hidden | 35 | 0.7% |
| `steady_ordinary_life` | 흔들리면서도 끝내 완주한 보통의 삶 | general | 35 | 0.7% |
| `knowledge_creator_author` | 글과 강의로 지식 자산을 남긴 생활 리서처 | general | 34 | 0.68% |
| `fulltime_trader_solitude` | 전업 투자자의 고독한 승부 | hidden | 33 | 0.66% |
| `regional_to_seoul_roots` | 지방에서 상경해 서울에 뿌리내린 사람 | special | 30 | 0.6% |
| `arc_global_dollar_settler` | 달러 연봉과 해외 복리로 국경을 넘은 정착자 | special | 29 | 0.58% |
| `arc_cashflow_architect` | 배당과 이자로 두 번째 월급을 세운 설계자 | special | 26 | 0.52% |
| `multi_home_rent_landlord` | 실거주 너머 임대 현금흐름까지 구축한 부동산 자산가 | special | 26 | 0.52% |
| `arc_solo_business_owner` | 월급 밖에서 자기 현금흐름을 세운 1인 사업가 | special | 25 | 0.5% |
| `arc_value_trap_lesson` | 싸 보였던 기업의 함정에서 분산의 값을 배운 주주 | general | 24 | 0.48% |
| `dividend_pension_retiree` | 배당과 연금이 흐르는 현금흐름 은퇴자 | general | 24 | 0.48% |
| `startup_game_changer` | 창업으로 인생의 판을 바꾼 승부사 | general | 23 | 0.46% |
