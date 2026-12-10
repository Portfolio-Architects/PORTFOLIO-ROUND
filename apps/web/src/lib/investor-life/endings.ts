import { BIRTH_TIER_META, formatKrwMan } from './birth.js';
import { composeOpenLifeEnding } from './open-ending.js';
import type {
  BirthTierId,
  ButterflyImpact,
  EndingDefinition,
  EndingId,
  LifeEndReason,
  LifeSimResult,
  LifeSimState,
} from './types.js';

export const INVESTOR_LIFE_ENDINGS: readonly EndingDefinition[] = [
  // =========================================================================
  // Hidden Endings (9)
  // =========================================================================
  {
    id: 'early_fire_quiet',
    category: 'hidden',
    categoryLabel: '히든',
    title: '조용히 자유를 산 파이어족',
    summary: '쉰둘이 되기 전에 순자산 10억과 금융자산 5억을 쌓고 스스로 은퇴 시계를 앞당겼습니다.',
    narrative:
      '화려한 소비 대신 높은 저축률과 꾸준한 복리에 집중해 남들보다 일찍 자유를 손에 쥐었습니다. 돈 자체보다 남은 인생의 시간을 먼저 사들인 드문 완주입니다.',
    unlockHint: '52세 이전 순자산 10억과 금융자산 5억 돌파 후 조기 은퇴 수락',
  },
  {
    id: 'bottom_comeback_compound',
    category: 'hidden',
    categoryLabel: '히든',
    title: '하위 20%에서 복리로 운명을 뒤집은 사람',
    summary: '지원 없는 하위 소득 출발선에서 끝내 10억 원대 자산을 일궈 냈습니다.',
    narrative:
      '출발선은 누구보다 뒤쪽이었지만 어린 시절 익힌 습관과 꺾이지 않는 소득 역량, 오랜 복리가 합쳐져 통계의 벽을 넘어섰습니다. 가장 극적인 역전 연대기입니다.',
    unlockHint: '부모 소득 하위 20% 출발 후 순자산 10억 이상 달성',
  },
  {
    id: 'childhood_shareholder_50y',
    category: 'hidden',
    categoryLabel: '히든',
    title: '열 살 세뱃돈 1주로 시작한 50년 주주',
    summary: '열 살 설날에 산 첫 주식의 감각을 예순까지 50년 동안 지켜냈습니다.',
    narrative:
      '어린 날의 작은 호기심이 평생의 자산 철학이 되었습니다. 수차례 폭락장과 유행 속에서도 기업 지분을 오래 품어 복리의 시간을 끝까지 누렸습니다.',
    unlockHint: '10세 세뱃돈 주식 매수 후 60세까지 주식 자산 4억 이상 유지',
  },
  {
    id: 'margin_night_bankrupt',
    category: 'hidden',
    categoryLabel: '히든',
    title: '본전 욕심에 10년을 돌아온 밤',
    summary: '과도한 빚과 레버리지의 무게를 견디지 못하고 순자산이 무너졌습니다.',
    narrative:
      '한 번의 큰 승부로 격차를 좁히려다 시장의 변동성에 계좌와 현금흐름이 동시에 꺾였습니다. 빚이 섞인 투자에서는 한 번의 실수가 수십 년의 시간을 지워 버립니다.',
    unlockHint: '레버리지나 부채 누적으로 순자산 마이너스 7천만 원 이하 도달',
  },
  {
    id: 'fulltime_trader_solitude',
    category: 'hidden',
    categoryLabel: '히든',
    title: '전업 투자자의 고독한 승부',
    summary: '월급이라는 안전벨트를 풀고 오롯이 시장과 마주해 끝까지 살아남았습니다.',
    narrative:
      '매일의 등락을 혼자 견뎌야 하는 고독한 길이었지만 철저한 현금 버퍼와 리스크 통제로 전업의 세계에서 완주했습니다. 아무나 흉내 낼 수 없는 승부입니다.',
    unlockHint: '전업 투자자 전환 후 순자산 2억 5천만 원 이상으로 완주',
  },
  {
    id: 'arc_startup_exit',
    category: 'hidden',
    categoryLabel: '히든',
    title: '지분을 현금으로 바꾼 엑시트 창업가',
    summary: '자금난과 확장 고비를 뚫고 끝내 지분 매각으로 큰 결실을 거뒀습니다.',
    narrative:
      '수년 동안 월급 없이 버티던 법인이 시장에서 가치를 인정받으며 매각 정산을 마쳤습니다. 불확실성의 터널을 버텨낸 대가가 평생의 자산으로 돌아왔습니다.',
    unlockHint: '창업 연작 아크를 성공적으로 완주하고 순자산 6억 이상 달성',
  },
  {
    id: 'arc_contrarian_cycle_master',
    category: 'hidden',
    categoryLabel: '히든',
    title: '과열과 폭락을 정반대로 건넌 역발상 투자자',
    summary: '초반 유혹을 딛고 군중이 두려워할 때 사서 과열기에 줄이는 원칙을 완성했습니다.',
    narrative:
      '남들 수익률에 흔들리던 시기를 스스로 끊어내고 현금 비중과 분할 매수 규칙을 세웠습니다. 시장을 맞히기보다 감정을 다스린 사람이 사이클을 이겼습니다.',
    unlockHint: '집중 투자 연작 아크에서 원칙 복귀로 완주 및 금융감각 64, 순자산 3억 8천만 원 이상',
  },
  {
    id: 'quiet_millionaire_minimalist',
    category: 'hidden',
    categoryLabel: '히든',
    title: '소비 욕심을 비워 조용히 10억을 넘긴 미니멀리스트',
    summary: '낮은 생활비 기준을 끝까지 지키며 금융자산 8억과 순자산 10억을 넘겼습니다.',
    narrative:
      '연봉이 올라도 생활비 눈높이를 올리지 않아 매년 남는 현금이 복리 계좌로 곧장 흘러들어갔습니다. 겉으로 드러나지 않지만 속이 가장 단단한 백만장자입니다.',
    unlockHint: '충동 소비 없이 낮은 연간 생활비 기준을 유지해 금융자산 8억과 순자산 10억 이상 달성',
  },
  {
    id: 'phoenix_debt_comeback',
    category: 'hidden',
    categoryLabel: '히든',
    title: '마이너스 계좌의 바닥을 찍고 다시 일어난 오뚝이',
    summary: '인생 중반 순자산 마이너스 2천만 원 아래로 추락했다가 3억 5천만 원 이상으로 일어섰습니다.',
    narrative:
      '빚 독촉과 손실의 겨울을 겪고도 포기하지 않고 지출과 소득을 처음부터 다시 짰습니다. 바닥을 딛고 올라온 경험이 남은 인생의 가장 단단한 자산이 되었습니다.',
    unlockHint: '인생 중반 순자산 마이너스 2천만 원 이하 경험 후 60세 순자산 3억 5천만 원 이상 회복',
  },
  {
    id: 'arc_conviction_tenbagger',
    category: 'hidden',
    categoryLabel: '히든',
    title: '긴 저평가를 견뎌내 텐배거를 쥔 발굴 투자자',
    summary: '직접 조사한 기업의 반토막 하락장을 끝까지 버텨내며 장기 집중 투자의 결실을 거뒀습니다.',
    narrative:
      '시장 소음이 가장 클 때도 실적과 사업 구조를 직접 점검하며 지분을 지켜냈습니다. 남들이 외면하던 구간을 견딘 인내가 인생의 자산 곡선을 크게 들어 올렸습니다.',
    unlockHint: '기업 발굴 연작 아크를 성공 완주하고 순자산 4억 5천만 원 이상 달성',
  },
  {
    id: 'multi_cycle_all_weather',
    category: 'hidden',
    categoryLabel: '히든',
    title: '주식 채권 금 현금으로 어떤 장세도 넘긴 올웨더 설계자',
    summary: '한 자산에 기대지 않는 사계절 분산 구조를 세워 호황과 침체를 모두 부드럽게 건넜습니다.',
    narrative:
      '물가 급등기에는 실물과 현금이, 경기 확장기에는 글로벌 주식이 계좌를 받쳐 주었습니다. 극단적인 대박 대신 무너지지 않는 구조를 완성한 전략가의 은퇴입니다.',
    unlockHint: '사계절 분산 선택과 폭락 2회 생존, 현금 1억 2천만 원, 국내주식 8천만 원, 미국주식 1억 5천만 원, 순자산 5억 5천만 원 이상 달성',
  },
  {
    id: 'angel_network_patron',
    category: 'hidden',
    categoryLabel: '히든',
    title: '동료와 후배의 도전에 투자해 함께 큰 초기 투자자',
    summary: '인맥과 실무 안목으로 유망한 초기 팀을 후원하며 사람과 자산을 함께 키웠습니다.',
    narrative:
      '혼자 앞만 보고 달리기보다 신뢰할 동료의 도전에 자본과 조언을 보탰습니다. 좋은 사람에게 걸었던 안목이 재무적 보상과 든든한 동반자로 돌아왔습니다.',
    unlockHint: '초기 팀 엔젤 투자나 후배 후원 분기를 거쳐 소득역량 68, 금융감각 65, 순자산 6억 2천만 원 이상 달성',
  },
  {
    id: 'solo_global_nomad',
    category: 'hidden',
    categoryLabel: '히든',
    title: '월세와 달러 자산으로 자유를 누린 글로벌 유목민',
    summary: '부동산에 묶이지 않고 해외 주식과 이동 자유를 택해 가볍고 넓은 50년을 살았습니다.',
    narrative:
      '한 도시에 큰 대출로 발이 묶이는 대신 유동성과 외화 자산을 최우선으로 챙겼습니다. 원하는 곳에서 일하고 쉬는 삶의 방식을 끝까지 지켜낸 자유로운 완주입니다.',
    unlockHint: '무주택 유지와 글로벌 유목 선택지, 미국주식 1억 5천만 원 및 순자산 2억 5천만 원 이상 달성',
  },

  // =========================================================================
  // Special Endings (16: Era/Region 7 + Multi-Chapter Arc Light 7 + Lifestyle 2)
  // =========================================================================
  {
    id: 'imf_survivor_builder',
    category: 'special',
    categoryLabel: '특수',
    title: 'IMF의 폐허를 건너 집과 계좌를 세운 세대',
    summary: '1997년 외환위기의 한파를 뚫고 내 집과 5억 원 이상 자산을 일궜습니다.',
    narrative:
      '은행과 기업이 흔들리던 겨울에 무너지지 않고 부채를 정리하며 버텼습니다. 가장 거센 위기를 몸으로 통과한 경험이 평생의 기준이 되었습니다.',
    unlockHint: '1979년 이전 출생 후 IMF 위기 통과, 자가 보유 및 순자산 5억 원 이상',
  },
  {
    id: 'regional_to_seoul_roots',
    category: 'special',
    categoryLabel: '특수',
    title: '지방에서 상경해 서울에 뿌리내린 사람',
    summary: '지방에서 빈손으로 올라와 좁은 자취방을 거쳐 서울에 당당히 자리 잡았습니다.',
    narrative:
      '높은 월세와 낯선 도시의 벽 앞에서 포기하지 않고 소득 역량을 키워 냈습니다. 고향을 떠난 날의 용기가 서울의 등기와 든든한 자산으로 돌아왔습니다.',
    unlockHint: '지방 중소도시나 광역시 출발 후 서울 상경 정착 및 자가 2억 8천만 원 또는 순자산 3억 8천만 원 이상',
  },
  {
    id: 'hometown_compound_freedom',
    category: 'special',
    categoryLabel: '특수',
    title: '고향을 지키며 복리로 자유를 산 사람',
    summary: '수도권 경쟁에 휩쓸리지 않고 낮은 주거비와 글로벌 복리로 금융자산 4억 4천만 원을 넘겼습니다.',
    narrative:
      '서울 집값에 월급을 쏟아붓는 대신 고향의 여유로운 생활비와 높은 저축률을 무기로 삼았습니다. 어디에 사느냐보다 얼마나 오래 모으느냐가 답이었습니다.',
    unlockHint: '지방 중소도시나 광역시 잔류 및 금융자산 4억 4천만 원, 순자산 2억 5천만 원 이상 달성',
  },
  {
    id: 'gangnam_own_pace',
    category: 'special',
    categoryLabel: '특수',
    title: '강남의 비교 게임에서 자기 삶을 찾은 사람',
    summary: '치열한 비교의 한가운데서 태어나 끝내 높은 행복과 건강을 지켜냈습니다.',
    narrative:
      '남의 성적과 아파트 평수로 줄 세우는 분위기 속에서 스스로의 속도를 찾아냈습니다. 자산 숫자만큼이나 흔들리지 않는 마음과 건강한 몸을 지킨 값진 완주입니다.',
    unlockHint: '서울 강남권 출생 후 행복 72 이상과 건강 68 이상 유지',
  },
  {
    id: 'yeonkkeul_wave_survivor',
    category: 'special',
    categoryLabel: '특수',
    title: '2021 영끌의 파도를 버텨낸 세대',
    summary: '저금리 끝자락에 집을 사고 이어진 고금리 쇼크를 끝까지 견뎌냈습니다.',
    narrative:
      '이자가 두 배 가까이 뛰며 밤잠을 설치던 시기를 허리띠를 졸라매며 버텨 냈습니다. 흔들리면서도 집을 지켜낸 인내가 은퇴 시점의 든든한 자산으로 남았습니다.',
    unlockHint: '1980~1998년생으로 2021 영끌 매수 후 자가 보유 또는 10년 이상 실거주 및 순자산 1억 5천만 원 이상 완주',
  },
  {
    id: 'genz_us_ai_builder',
    category: 'special',
    categoryLabel: '특수',
    title: '10대부터 미국주식과 AI 시대를 자란 세대',
    summary: '일찍부터 글로벌 시장에 눈을 떠 미국주식 중심으로 미래 사이클을 건넜습니다.',
    narrative:
      '국내 울타리를 넘어 세계 기술 기업의 주주로 성장했습니다. 10대 시절 열어 둔 해외 계좌가 수십 년의 기술 혁신을 고스란히 자산으로 옮겨 담았습니다.',
    unlockHint: '1995년 이후 출생 후 미국주식 자산 1억 8천만 원 이상 보유 완주',
  },
  {
    id: 'suburb_commuter_pillar',
    category: 'special',
    categoryLabel: '특수',
    title: '왕복 세 시간 통근길에서 자산을 일군 가장',
    summary: '매일의 긴 출퇴근을 버텨 내며 가족의 울타리와 4억 원대 자산을 세웠습니다.',
    narrative:
      '새벽 광역버스와 만원 전철을 오가면서도 가족의 저녁과 매달의 적립을 놓지 않았습니다. 요란하지 않지만 가장 묵직하고 존경스러운 보통 가장의 연대기입니다.',
    unlockHint: '수도권 출생 후 결혼 또는 자녀 부양과 함께 순자산 3억 6천만 원 이상 완주',
  },
  {
    id: 'arc_reconstruction_jackpot',
    category: 'special',
    categoryLabel: '특수',
    title: '분담금의 겨울을 버텨 새 집을 쥔 재건축 승부사',
    summary: '추가 분담금과 고금리 압박을 견뎌내고 끝내 새 아파트 입주와 자산 도약을 이뤘습니다.',
    narrative:
      '오래된 구축 단지에 들어간 뒤 수년간 공사 지연과 분담금 고지서를 감당해야 했습니다. 버틸 현금 여력을 미리 챙겨 둔 덕분에 입주와 함께 자산 체급이 한 단계 올라섰습니다.',
    unlockHint: '부동산 재건축 연작 아크를 성공적으로 완주하고 자가 또는 순자산 4억 2천만 원 이상 달성',
  },
  {
    id: 'arc_global_dollar_settler',
    category: 'special',
    categoryLabel: '특수',
    title: '달러 연봉과 해외 복리로 국경을 넘은 정착자',
    summary: '비자와 물가의 장벽을 넘어 해외 커리어와 외화 자산으로 은퇴 기반을 세웠습니다.',
    narrative:
      '낯선 언어와 빡빡한 비자 심사 속에서 여러 번 흔들렸지만 끝까지 현지에 뿌리를 내렸습니다. 원화 바깥에서 쌓은 달러 급여와 연금이 노후의 든든한 방패가 되었습니다.',
    unlockHint: '해외 커리어 연작 아크에서 정착 완주 및 순자산 4억 이상 달성',
  },
  {
    id: 'arc_corporate_executive',
    category: 'special',
    categoryLabel: '특수',
    title: '조직의 끝까지 올라가 보상을 거머쥔 임원',
    summary: '치열한 조직 개편과 검증을 통과해 임원 승진과 보상 패키지를 손에 넣었습니다.',
    narrative:
      '숱한 인사 태풍과 성과 압박 속에서도 실적으로 자리를 지켜내며 조직의 정상에 올랐습니다. 높은 책임의 대가로 받은 보상과 퇴직금이 노후 자산을 크게 끌어올렸습니다.',
    unlockHint: '사내 승진 연작 아크에서 임원 완주 및 순자산 3억 원 이상 달성',
  },
  {
    id: 'arc_family_shield_balance',
    category: 'special',
    categoryLabel: '특수',
    title: '부모 간병과 가계를 함께 지켜낸 든든한 버팀목',
    summary: '가족 돌봄의 무거운 시간을 지혜로운 분담과 원칙으로 건너며 노후와 행복을 함께 지켰습니다.',
    narrative:
      '부모님 병원비와 돌봄 부담 앞에서도 무리한 보증을 거절하고 가족 간 역할과 예산을 투명하게 나눴습니다. 사랑과 현실의 균형을 지켜낸 성숙한 완주입니다.',
    unlockHint: '가족 돌봄 연작 아크를 균형 있게 완주하고 행복 58 이상과 순자산 2억 8천만 원 이상 유지',
  },
  {
    id: 'arc_solo_business_owner',
    category: 'special',
    categoryLabel: '특수',
    title: '월급 밖에서 자기 현금흐름을 세운 1인 사업가',
    summary: '퇴근 후 작은 부업에서 출발해 독립 사업과 고정 고객을 일군 자립형 완주입니다.',
    narrative:
      '회사를 나오기 전에 현금흐름과 고객 기반을 차분히 검증한 덕분에 독립 뒤에도 흔들리지 않았습니다. 정년 없는 자기 일과 안정된 수익 구조가 60세 이후까지 이어집니다.',
    unlockHint: '부업 독립 연작 아크를 성공적으로 완주하고 순자산 3억 5천만 원 이상 달성',
  },
  {
    id: 'arc_cashflow_architect',
    category: 'special',
    categoryLabel: '특수',
    title: '배당과 이자로 두 번째 월급을 세운 설계자',
    summary: '고배당 함정을 피해 배당 성장과 절세 계좌를 쌓아 은퇴 뒤에도 매달 현금이 들어옵니다.',
    narrative:
      '당장 높아 보이는 분배율 대신 꾸준히 현금을 늘리는 구조를 차근차근 다듬었습니다. 원금을 깎아 쓰지 않고도 생활비가 돌아가는 두 번째 월급 통장을 완성했습니다.',
    unlockHint: '배당 현금흐름 연작 아크를 성공 완주하고 금융자산 3억 원 이상 달성',
  },
  {
    id: 'arc_second_act_master',
    category: 'special',
    categoryLabel: '특수',
    title: '마흔의 전환으로 두 번째 전성기를 연 전문가',
    summary: '중년의 경력 정체 앞에서 자격증과 전문 전환을 뚫어내며 정년 없는 실력을 갖췄습니다.',
    narrative:
      '늦었다고 멈추지 않고 야간 공부와 현장 전환의 고비를 버텨냈습니다. 마흔 넘어 새로 건 명함이 50대 후반 소득과 자존감을 탄탄히 지탱해 주었습니다.',
    unlockHint: '중년 커리어 전환 연작 아크를 성공 완주하고 순자산 3억 2천만 원 이상 달성',
  },
  {
    id: 'rural_return_homesteader',
    category: 'special',
    categoryLabel: '특수',
    title: '도시의 속도를 내려놓고 소도시에서 자급 노후를 꾸린 귀촌인',
    summary: '높은 도시 고정비에서 벗어나 지방 소도시에서 건강과 여유가 살아 있는 노후를 열었습니다.',
    narrative:
      '생활비를 낮춘 대신 맑은 공기와 여유로운 하루를 손에 넣었습니다. 화려한 외형보다 매일의 컨디션과 마음의 평온을 택한 담백한 선택이 빛을 발했습니다.',
    unlockHint: '지방 소도시 이주나 귀촌 분기를 거쳐 지방 정착, 건강 68, 행복 70 및 순자산 2억 8천만 원 이상 달성',
  },
  {
    id: 'multi_home_rent_landlord',
    category: 'special',
    categoryLabel: '특수',
    title: '실거주 너머 임대 현금흐름까지 구축한 부동산 자산가',
    summary: '실거주 주택과 별도로 수익형 임대와 세무 관리를 챙겨 안정적인 월세 기반을 세웠습니다.',
    narrative:
      '금리와 공실 변수를 꼼꼼히 따져 감당할 수 있는 범위에서 임대 자산을 늘렸습니다. 근로소득이 줄어드는 50대 후반에도 매달 들어오는 임대 수익이 든든한 버팀목이 되었습니다.',
    unlockHint: '임대 수익 부동산 분기를 거쳐 자가 보유 및 순자산 4억 6천만 원 이상 달성',
  },

  // =========================================================================
  // General Endings (31: Original 16 + Arc Shadow 10 + Reality/Lifestyle 5)
  // =========================================================================
  {
    id: 'health_cost_retirement',
    category: 'general',
    categoryLabel: '일반',
    title: '자산은 남았지만 건강을 많이 쓴 은퇴',
    summary: '앞만 보고 달리며 돈은 모았지만 정작 즐길 체력을 많이 소진했습니다.',
    narrative:
      '야근과 스트레스, 밤샘 시세 확인을 버티며 계좌를 채웠지만 몸의 경고등을 뒤늦게 봤습니다. 60세 이후의 가장 큰 수익률은 건강에서 나온다는 여운을 남깁니다.',
    unlockHint: '건강 위기 조기 종료 또는 건강 38 이하와 순자산 1억 5천만 원 이상 완주',
  },
  {
    id: 'startup_game_changer',
    category: 'general',
    categoryLabel: '일반',
    title: '창업으로 인생의 판을 바꾼 승부사',
    summary: '월급의 천장을 깨고 스스로 사업을 일으켜 큰 자산을 만들어 냈습니다.',
    narrative:
      '자금난과 불확실성을 정면으로 뚫고 자기 이름의 회사를 세웠습니다. 위험을 감수한 대가로 남들과 전혀 다른 자산 곡선을 그려 냈습니다.',
    unlockHint: '창업 도전 후 순자산 7억 5천만 원 이상 달성',
  },
  {
    id: 'high_birth_slipped',
    category: 'general',
    categoryLabel: '일반',
    title: '유리한 출발선에서 방심으로 미끄러진 삶',
    summary: '남들보다 앞선 자리에서 시작했지만 소비 습관과 방심으로 자산을 지키지 못했습니다.',
    narrative:
      '출발선이 아무리 유리해도 금융 감각과 지출 통제가 없으면 자산은 서서히 흘러내립니다. 모으는 것만큼 지키는 훈련이 어렵다는 사실을 몸으로 확인했습니다.',
    unlockHint: '상위 20% 출발선에서 순자산 2억 8천만 원 미만으로 종료',
  },
  {
    id: 'high_birth_steward',
    category: 'general',
    categoryLabel: '일반',
    title: '높은 출발선을 끝까지 지킨 관리자',
    summary: '유리한 환경에 안주하지 않고 절제와 분산으로 10억 원 이상을 지켰습니다.',
    narrative:
      '좋은 출발선을 당연하게 소비하지 않고 스스로 원칙을 세워 자산의 체급을 키워 냈습니다. 지키는 실력이야말로 진짜 자산가의 자격임을 보여 주었습니다.',
    unlockHint: '상위 20% 출발선에서 순자산 10억 이상 달성',
  },
  {
    id: 'arc_startup_debt_closure',
    category: 'general',
    categoryLabel: '일반',
    title: '폐업 정리와 빚을 안고 돌아온 전직 대표',
    summary: '사업의 꿈을 접고 남은 정리 비용과 대출을 갚아 가며 직장인의 자리로 돌아왔습니다.',
    narrative:
      '매출이 꺾인 시점에 손절을 미루다 남은 보증과 미지급금이 수년간 가계를 눌렀습니다. 비싼 수업료를 치렀지만 다시 일어서 끝까지 성실히 완주했습니다.',
    unlockHint: '창업 연작 아크에서 폐업 정리 후 순자산 6억 미만 완주',
  },
  {
    id: 'arc_jeonse_trap_wipeout',
    category: 'general',
    categoryLabel: '일반',
    title: '역전세와 보증금 사고로 계좌를 비운 세대',
    summary: '고금리와 역전세 충격 속에서 무리한 부동산 베팅의 대가를 뼈아프게 치렀습니다.',
    narrative:
      '전세 시세가 꺾이고 추가 분담금이 겹치며 모아 둔 금융자산이 급매 손실로 빠져나갔습니다. 레버리지가 역방향으로 돌 때 얼마나 빠르게 계좌가 마르는지 실감한 세월이었습니다.',
    unlockHint: '부동산 재건축 연작 아크에서 급매 손실 후 순자산 5억 5천만 원 미만 완주',
  },
  {
    id: 'arc_returnee_restart',
    category: 'general',
    categoryLabel: '일반',
    title: '해외 경력을 접고 한국에서 다시 쌓은 역이민자',
    summary: '비자와 현지 물가의 벽에 부딪혀 귀국한 뒤 국내 커리어와 자산을 새로 다졌습니다.',
    narrative:
      '해외 생활을 정리하고 돌아오는 과정에서 정착 비용과 경력 공백을 감수해야 했습니다. 화려한 해외 정착 대신 익숙한 땅에서 다시 일상을 세워 긴 세월을 걸어왔습니다.',
    unlockHint: '해외 커리어 연작 아크에서 귀국 재정착 후 순자산 7억 미만 완주',
  },
  {
    id: 'arc_midlife_layoff_pivot',
    category: 'general',
    categoryLabel: '일반',
    title: '마흔의 희망퇴직 뒤 생계를 다시 짠 생존자',
    summary: '조직 개편의 파도를 맞고 회사를 나온 뒤 낮아진 소득에 맞춰 삶을 다시 설계했습니다.',
    narrative:
      '평생 다닐 줄 알았던 직장에서 예상보다 빨리 내려와야 했지만 퇴직금과 지출 구조조정으로 버텨냈습니다. 직함보다 현금흐름 통제력이 생존을 가른다는 걸 배웠습니다.',
    unlockHint: '사내 승진 연작 아크에서 희망퇴직 전환 후 순자산 7억 미만 완주',
  },
  {
    id: 'arc_fomo_burnout_scar',
    category: 'general',
    categoryLabel: '일반',
    title: '남의 수익률에 흔들려 10년을 날린 추격매수자',
    summary: '고점 추격 매수와 물타기의 늪에서 큰 손실을 본 뒤 뒤늦게 시장을 정리했습니다.',
    narrative:
      '주변의 대박 소식에 마음이 급해져 대출과 집중 투자에 손을 댔다가 반토막의 겨울을 맞았습니다. 잃은 돈보다 복리가 멈춘 10년의 시간이 가장 큰 아쉬움으로 남았습니다.',
    unlockHint: '집중 투자 연작 아크에서 추격 매수 손실 후 순자산 5억 5천만 원 미만 완주',
  },
  {
    id: 'arc_family_burden_thin_retire',
    category: 'general',
    categoryLabel: '일반',
    title: '가족을 먼저 챙기다 내 노후가 얇아진 가장',
    summary: '부모 간병과 친인척 지원에 자산을 먼저 쓰느라 정작 본인 노후 준비가 얇아졌습니다.',
    narrative:
      '가족의 어려움을 외면하지 못해 비상금과 은퇴 자금을 먼저 꺼내 썼습니다. 마음의 도리는 다했지만 노후를 마주한 통장 잔고가 현실의 무게를 일깨워 줍니다.',
    unlockHint: '가족 돌봄 연작 아크에서 과부담 지원 후 순자산 5억 미만 완주',
  },
  {
    id: 'arc_self_employed_squeeze',
    category: 'general',
    categoryLabel: '일반',
    title: '임대료와 인건비에 쫓겨 버텨낸 자영업자',
    summary: '독립 매장을 열었지만 치솟는 고정비와 경기 침체 속에서 손실을 안고 마무리했습니다.',
    narrative:
      '월급쟁이 시절보다 더 긴 시간을 가게에 쏟아부었지만 권리금과 임대료 벽을 넘기 쉽지 않았습니다. 폐업 정리 뒤 남은 체력으로 다시 일상을 지켜냈습니다.',
    unlockHint: '부업 독립 연작 아크에서 사업 압박과 정리 후 순자산 6억 미만 완주',
  },
  {
    id: 'scam_proof_defender',
    category: 'general',
    categoryLabel: '일반',
    title: '유혹과 사기를 걸러낸 냉철한 방어자',
    summary: '리딩방과 비상장 사기, 전세 함정을 모두 간파하며 자산을 온전히 지켰습니다.',
    narrative:
      '높은 수익을 약속하는 달콤한 말마다 숫자와 공시로 검증했습니다. 큰돈을 버는 기술보다 치명적인 한 방을 피하는 눈이 평생의 승부를 갈랐습니다.',
    unlockHint: '사기 피해 0건, 사기 유혹 3회 이상 차단, 금융감각 72 이상',
  },
  {
    id: 'three_crash_survivor',
    category: 'general',
    categoryLabel: '일반',
    title: '세 번의 폭락장을 견딘 생존자',
    summary: '시장이 무너지는 공포를 세 차례 이상 통과하고도 계좌를 지켜냈습니다.',
    narrative:
      '모두가 주식을 던지던 날에도 원칙대로 자리를 지키거나 차분히 분할 매수했습니다. 폭락장을 버틸 줄 아는 사람만이 장기 우상향의 열매를 따냅니다.',
    unlockHint: '폭락장 3회 이상 통과 및 순자산 3억 6천만 원 이상 완주',
  },
  {
    id: 'dividend_pension_retiree',
    category: 'general',
    categoryLabel: '일반',
    title: '배당과 연금이 흐르는 현금흐름 은퇴자',
    summary: '연금저축과 배당 자산을 차곡차곡 쌓아 매달 월급 같은 현금흐름을 만들었습니다.',
    narrative:
      '은퇴 후 원금을 깨 쓰는 불안 대신 꼬박꼬박 들어오는 연금과 배당의 안전망을 구축했습니다. 절세계좌를 꾸준히 챙긴 습관이 노후의 여유로 돌아왔습니다.',
    unlockHint: '절세 연금 또는 배당 루틴 구축 및 금융자산 2억 6천만 원 이상',
  },
  {
    id: 'stock_focus_renter',
    category: 'general',
    categoryLabel: '일반',
    title: '집 대신 주식에 집중해 복리를 키운 전략가',
    summary: '부동산 대출에 묶이지 않고 유동성 높은 글로벌 주식에 집중해 큰 자산을 쌓았습니다.',
    narrative:
      '내 집 마련이라는 공식 대신 기업 지분의 복리에 자본을 집중했습니다. 무거운 이자 부담 없이 언제든 원하는 곳에서 살 수 있는 유연한 부를 만들었습니다.',
    unlockHint: '무주택 유지 상태에서 순자산 1억 원 및 국내외 주식 자산 2억 5천만 원 이상 달성',
  },
  {
    id: 'debt_free_home_peace',
    category: 'general',
    categoryLabel: '일반',
    title: '대출 없는 내 집 한 채와 평온한 노후',
    summary: '근저당과 대출 부담 없는 내 집과 편안한 마음으로 노후를 맞았습니다.',
    narrative:
      '화려한 대박은 없었지만 빚을 깔끔히 털어낸 내 집 한 채가 노후 주거 불안을 완전히 지웠습니다. 밤마다 편안히 잠들 수 있는 삶입니다.',
    unlockHint: '자가 보유, 대출 잔액 100만 원 이하, 행복 78 이상 완주',
  },
  {
    id: 'career_salary_climber',
    category: 'general',
    categoryLabel: '일반',
    title: '연봉과 이직으로 정면 돌파한 커리어형',
    summary: '압도적인 본업 실력과 과감한 이직으로 높은 소득 파이프라인을 만들었습니다.',
    narrative:
      '시장 수익률보다 내 몸값을 올리는 데 집중해 매년 두둑한 저축 여력을 만들어 냈습니다. 가장 확실한 첫 번째 자산은 언제나 자신의 실력이었습니다.',
    unlockHint: '소득역량 74 이상 또는 이직 도약과 함께 세후 연봉 5천 5백만 원 이상 또는 은퇴 후 순자산 2억 5천만 원 이상',
  },
  {
    id: 'public_servant_steady',
    category: 'general',
    categoryLabel: '일반',
    title: '연금과 성실함으로 채운 공직자의 삶',
    summary: '흔들리지 않는 고용 안정과 성실한 적립으로 조용히 풍요로운 노후를 열었습니다.',
    narrative:
      '남들의 화려한 성과급에 흔들리지 않고 정해진 급여와 든든한 연금을 중심에 두었습니다. 가늘고 길게 가는 힘이 얼마나 큰지 증명한 완주입니다.',
    unlockHint: '공무원 공기업 커리어로 은퇴 완주',
  },
  {
    id: 'late_bloomer_40s',
    category: 'general',
    categoryLabel: '일반',
    title: '40대에 눈을 떠 노후를 바꾼 대기만성',
    summary: '조금 늦게 출발했지만 마흔 이후 마음을 다잡고 노후 자산을 반전시켰습니다.',
    narrative:
      '20대와 30대의 시행착오를 탓하기보다 마흔에 지출과 투자를 새로 세팅했습니다. 늦었다고 생각한 순간이 평생에서 가장 빠른 날이었음을 보여 주었습니다.',
    unlockHint: '40대 재무 각성 후 순자산 2억 8천만 원 이상 완주',
  },
  {
    id: 'family_and_time_first',
    category: 'general',
    categoryLabel: '일반',
    title: '수익률보다 가족과 시간을 지켜낸 삶',
    summary: '계좌 숫자 경쟁에서 한 발 물러서 사랑하는 사람들과 풍성한 추억을 쌓았습니다.',
    narrative:
      '더 벌 수 있는 기회보다 가족과의 저녁과 주말 여행을 자주 택했습니다. 돌아본 앨범 속에 돈으로 환산할 수 없는 부가 가득합니다.',
    unlockHint: '결혼 또는 자녀와 함께 행복 84, 건강 70 이상으로 완주',
  },
  {
    id: 'ordinary_salary_billion',
    category: 'general',
    categoryLabel: '일반',
    title: '평범한 월급으로 10억을 쌓은 직장인',
    summary: '대박 종목이나 큰 행운 없이 성실한 월급과 장기 복리로 10억 고지에 올랐습니다.',
    narrative:
      '매달 월급날마다 묵묵히 이어 온 자동이체와 소비 절제가 30년 뒤 거대한 눈덩이가 되었습니다. 누구나 따라 할 수 있지만 아무나 끝까지 해내지 못하는 기록입니다.',
    unlockHint: '순자산 10억 원 이상 달성 후 완주',
  },
  {
    id: 'inflation_eroded_saver',
    category: 'general',
    categoryLabel: '일반',
    title: '원금은 지켰지만 물가에 깎인 통장',
    summary: '무주택 상태에서 예적금 위주로 원금을 지켰지만 물가 상승에 실질 순자산이 2억 2천만 원 미만에 머물렀습니다.',
    narrative:
      '손실 없는 안전한 길만 골라 걸었지만 수십 년간 누적된 물가 상승이 통장의 구매력을 조용히 갉아먹었습니다. 아무 위험도 지지 않는 선택에도 보이지 않는 대가가 따릅니다.',
    unlockHint: '무주택과 안전 예적금 성향 유지 후 순자산 2억 2천만 원 미만 완주',
  },
  {
    id: 'safety_deposit_citizen',
    category: 'general',
    categoryLabel: '일반',
    title: '예적금으로 조용히 완주한 안전지향 시민',
    summary: '단 한 번도 큰 변동성에 휘둘리지 않고 원금을 지키며 차분히 은퇴했습니다.',
    narrative:
      '높은 수익률 대신 마음의 평안을 선택했습니다. 물가 상승으로 자산 증식 속도는 느렸지만 원금을 잃어 잠 못 드는 밤 없이 평온하게 노후에 닿았습니다.',
    unlockHint: '순자산 0원 이상에서 예적금 비중 68% 이상 유지 완주',
  },
  {
    id: 'thin_retirement_working_60s',
    category: 'general',
    categoryLabel: '일반',
    title: '예순에도 일을 놓지 못하는 얇은 노후',
    summary: '파산은 피했지만 순자산 1억 2천 5백만 원 미만으로 노후를 맞아 은퇴 뒤에도 소일거리를 이어갑니다.',
    narrative:
      '큰 사고 없이 하루하루를 성실히 살아냈지만 높은 생활비와 낮은 투자 비중이 겹쳐 은퇴 자금이 넉넉히 쌓이지 못했습니다. 연금과 소일거리로 담담히 노후를 이어갑니다.',
    unlockHint: '파산 없이 완주했으나 순자산 1억 2천 5백만 원 미만',
  },
  {
    id: 'arc_yield_trap_erosion',
    category: 'general',
    categoryLabel: '일반',
    title: '높은 분배율에 원금이 깎인 배당 투자자',
    summary: '표면 배당률만 보고 들어간 고배당 상품과 공실 부담으로 원금이 서서히 줄어들었습니다.',
    narrative:
      '매달 통장에 찍히는 분배금에 안심하는 사이 기초 자산 가치와 세금 부담이 계좌를 갉아먹었습니다. 현금흐름도 원금 체력이 뒷받침돼야 오래간다는 교훈을 남겼습니다.',
    unlockHint: '배당 현금흐름 연작 아크에서 고배당 함정이나 축소 분기로 순자산 5억 5천만 원 미만 종료',
  },
  {
    id: 'arc_pivot_sunk_cost',
    category: 'general',
    categoryLabel: '일반',
    title: '전환의 수업료를 안고 일상을 다시 세운 도전자',
    summary: '중년 자격 시험과 직무 전환에서 긴 공백을 겪은 뒤 다시 현실적인 생계로 돌아왔습니다.',
    narrative:
      '수험 기간의 기회비용과 소득 공백이 적지 않았지만 도전해 보지 않고 남았을 후회는 털어냈습니다. 줄어든 자산을 담담히 받아들이고 남은 기간 지출을 다시 맞췄습니다.',
    unlockHint: '중년 커리어 전환 연작 아크에서 중도 복귀나 지연 분기로 순자산 6억 원 미만 종료',
  },
  {
    id: 'arc_value_trap_lesson',
    category: 'general',
    categoryLabel: '일반',
    title: '싸 보였던 기업의 함정에서 분산의 값을 배운 주주',
    summary: '저평가로 보였던 집중 종목이 장기 부진에 빠지며 개별 기업 리스크를 뼈저리게 체감했습니다.',
    narrative:
      '장부가치만 믿고 버틴 세월이 길어지면서 시장 평균 수익률을 따라잡기 어려워졌습니다. 뒤늦게 지수 분산으로 돌아온 뒤에는 한 종목에 과신하지 않는 기준이 남았습니다.',
    unlockHint: '기업 발굴 연작 아크에서 가치 함정 분기로 순자산 5억 5천만 원 미만 종료',
  },
  {
    id: 'freelance_craft_veteran',
    category: 'general',
    categoryLabel: '일반',
    title: '조직 밖에서 내 이름값으로 평생을 버틴 독립 전문가',
    summary: '회사 명함 없이 실력과 단골 고객만으로 비수기와 호황을 건너며 자산을 쌓았습니다.',
    narrative:
      '고정 월급이 없다는 불안을 비상금과 실무 경쟁력으로 메우며 긴 세월을 홀로 버텨냈습니다. 나이가 들어도 정년 통보 없이 원하는 만큼 일할 수 있는 자유가 남았습니다.',
    unlockHint: '프리랜서나 독립 전문가 경로로 순자산 2억 4천만 원 이상 완주',
  },
  {
    id: 'knowledge_creator_author',
    category: 'general',
    categoryLabel: '일반',
    title: '글과 강의로 지식 자산을 남긴 생활 리서처',
    summary: '꾸준히 기록한 분석 글과 강의 경험이 부수입과 신뢰로 쌓여 단단한 노후를 받쳤습니다.',
    narrative:
      '시장을 읽고 공부한 내용을 글과 강의로 정리하면서 스스로의 판단 기준도 함께 깊어졌습니다. 자본 수익과 지식 콘텐츠가 나란히 쌓인 차분한 은퇴입니다.',
    unlockHint: '글쓰기나 강의 기록 분기를 거치고 금융감각 56, 순자산 2억 원 이상 달성',
  },
  {
    id: 'debt_recovery_rebuilder',
    category: 'general',
    categoryLabel: '일반',
    title: '빚의 무게를 털어내고 다시 흑자 가계를 세운 재기 생활인',
    summary: '마이너스 구간을 건너며 부채를 털어내고 빚 없는 흑자 계좌로 노후에 도착했습니다.',
    narrative:
      '한때 빚과 이자에 쫓기던 시절이 있었지만 포기하지 않고 상환 우선순위를 지켜냈습니다. 거창한 부자는 아니어도 빚 독촉 없는 평온한 노후를 자기 힘으로 되찾았습니다.',
    unlockHint: '부채 상환 재기 경로 또는 순자산 마이너스 경험 후 기타 부채 300만 원 이하, 순자산 1억 5천만~3억 5천만 원 회복',
  },
  {
    id: 'steady_ordinary_life',
    category: 'general',
    categoryLabel: '일반',
    title: '흔들리면서도 끝내 완주한 보통의 삶',
    summary: '기쁜 해와 버거운 해를 고루 건너며 나만의 속도로 완주에 도착했습니다.',
    narrative:
      '완벽한 선택만 하지는 못했고 가끔은 흔들렸지만 포기하지 않고 긴 세월을 걸어냈습니다. 평범해 보이는 하루하루가 모여 가장 현실적인 한 사람의 역사가 되었습니다.',
    unlockHint: '파산 없이 끝까지 완주',
  },
];

export const ENDING_BY_ID: Record<EndingId, EndingDefinition> = Object.fromEntries(
  INVESTOR_LIFE_ENDINGS.map((e) => [e.id, e]),
) as Record<EndingId, EndingDefinition>;

export const ENDING_IDS: readonly EndingId[] = INVESTOR_LIFE_ENDINGS.map((e) => e.id);

export function isEndingId(value: string | null | undefined): value is EndingId {
  return Boolean(value && value in ENDING_BY_ID);
}

export function evaluateLifeEnding(state: LifeSimState, endReason: LifeEndReason): EndingDefinition {
  const financialAssetsMan = state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
  const homeEquityMan = state.homeValueMan - state.mortgageDebtMan;
  const netWorthMan = financialAssetsMan + homeEquityMan - state.otherDebtMan;
  const stocksMan = state.krStockMan + state.usStockMan;
  const hasFlag = (f: string) => state.flags.includes(f);
  const { birthYear, birthRegion, birthTier } = state.profile;
  const isRegionalStart = birthRegion === 'regional_metro' || birthRegion === 'rural_town';
  const isRegionalNow =
    state.currentRegion === 'regional_metro' || state.currentRegion === 'rural_town';
  const isSeoulNow =
    state.currentRegion === 'seoul_gangnam' || state.currentRegion === 'seoul_other';

  // 1. Critical / Hidden outcomes (13 hidden + health/debt guarded cleanly)
  if (hasFlag('bankrupted') || netWorthMan <= -7000) {
    return ENDING_BY_ID.margin_night_bankrupt;
  }
  if (hasFlag('early_fire_accepted') && netWorthMan >= 35000) {
    return ENDING_BY_ID.early_fire_quiet;
  }
  if (
    ((endReason === 'health_passing' || state.stats.health <= 38) && netWorthMan >= 15000)
  ) {
    return ENDING_BY_ID.health_cost_retirement;
  }
  if (state.lowestNetWorthMan <= -2000 && netWorthMan >= 35000) {
    return ENDING_BY_ID.phoenix_debt_comeback;
  }
  if ((birthTier === 'lower' || birthTier === 'bottom10') && netWorthMan >= 100000) {
    return ENDING_BY_ID.bottom_comeback_compound;
  }
  if (
    state.annualLivingCostMan <= 1740 &&
    !hasFlag('impulse_spender') &&
    financialAssetsMan >= 80000 &&
    netWorthMan >= 100000
  ) {
    return ENDING_BY_ID.quiet_millionaire_minimalist;
  }
  if (hasFlag('arc_startup_success') && netWorthMan >= 60000) {
    return ENDING_BY_ID.arc_startup_exit;
  }
  if (hasFlag('arc_leverage_success') && state.stats.literacy >= 64 && netWorthMan >= 38000) {
    return ENDING_BY_ID.arc_contrarian_cycle_master;
  }
  if (hasFlag('arc_value_success') && netWorthMan >= 45000) {
    return ENDING_BY_ID.arc_conviction_tenbagger;
  }
  if (
    hasFlag('all_weather_builder') &&
    state.crashesSurvived >= 2 &&
    state.cashMan >= 12000 &&
    state.krStockMan >= 8000 &&
    state.usStockMan >= 15000 &&
    netWorthMan >= 55000 &&
    netWorthMan < 100000
  ) {
    return ENDING_BY_ID.multi_cycle_all_weather;
  }
  if (
    hasFlag('angel_backer') &&
    state.stats.career >= 68 &&
    state.stats.literacy >= 65 &&
    netWorthMan >= 62000 &&
    netWorthMan < 100000
  ) {
    return ENDING_BY_ID.angel_network_patron;
  }
  if (
    hasFlag('global_nomad_track') &&
    state.housing !== 'owner' &&
    !hasFlag('married') &&
    state.usStockMan >= 15000 &&
    netWorthMan >= 25000 &&
    netWorthMan < 100000
  ) {
    return ENDING_BY_ID.solo_global_nomad;
  }
  if (hasFlag('childhood_shareholder') && state.age >= 58 && stocksMan >= 40000 && netWorthMan >= 20000) {
    return ENDING_BY_ID.childhood_shareholder_50y;
  }
  if ((state.career === 'fulltime_trader' || hasFlag('fulltime_trader')) && netWorthMan >= 25000) {
    return ENDING_BY_ID.fulltime_trader_solitude;
  }

  // 2. Era & Region Specific Cohort Special Endings that require narrow birth-year windows
  if (
    birthYear >= 1980 &&
    birthYear <= 1998 &&
    hasFlag('yeonkkeul_buyer') &&
    (state.housing === 'owner' || state.homeOwnedYears >= 10) &&
    netWorthMan >= 15000
  ) {
    return ENDING_BY_ID.yeonkkeul_wave_survivor;
  }

  // 3. Multi-Chapter Arc Light Special Endings (5)
  if (
    hasFlag('arc_realestate_success') &&
    ((state.housing === 'owner' && netWorthMan >= 15000) || netWorthMan >= 42000)
  ) {
    return ENDING_BY_ID.arc_reconstruction_jackpot;
  }
  if (hasFlag('arc_global_success') && netWorthMan >= 40000) {
    return ENDING_BY_ID.arc_global_dollar_settler;
  }
  if (hasFlag('arc_corporate_success') && netWorthMan >= 30000) {
    return ENDING_BY_ID.arc_corporate_executive;
  }
  if (hasFlag('arc_family_success') && state.stats.happiness >= 58 && netWorthMan >= 28000) {
    return ENDING_BY_ID.arc_family_shield_balance;
  }
  if (hasFlag('arc_side_success') && netWorthMan >= 35000) {
    return ENDING_BY_ID.arc_solo_business_owner;
  }
  if (hasFlag('arc_dividend_success') && financialAssetsMan >= 30000 && netWorthMan >= 15000) {
    return ENDING_BY_ID.arc_cashflow_architect;
  }
  if (hasFlag('arc_pivot_success') && netWorthMan >= 32000) {
    return ENDING_BY_ID.arc_second_act_master;
  }
  if (hasFlag('rental_landlord') && state.housing === 'owner' && netWorthMan >= 46000 && netWorthMan < 100000) {
    return ENDING_BY_ID.multi_home_rent_landlord;
  }

  // 4. Billion-Won Career, Startup & Stewardship Milestones (never buried by 4~5억 regional endings)
  if ((state.career === 'startup_founder' || hasFlag('startup_founder')) && netWorthMan >= 75000) {
    return ENDING_BY_ID.startup_game_changer;
  }
  if ((birthTier === 'top5' || birthTier === 'upper') && netWorthMan >= 100000) {
    return ENDING_BY_ID.high_birth_steward;
  }
  if (netWorthMan >= 100000) {
    return ENDING_BY_ID.ordinary_salary_billion;
  }

  // 5. Remaining Era & Region Special Endings (7)
  if (
    hasFlag('rural_homestead') &&
    state.currentRegion === 'rural_town' &&
    state.stats.health >= 68 &&
    state.stats.happiness >= 70 &&
    netWorthMan >= 28000
  ) {
    return ENDING_BY_ID.rural_return_homesteader;
  }
  if (birthYear <= 1979 && hasFlag('survived_imf') && state.housing === 'owner' && netWorthMan >= 50000) {
    return ENDING_BY_ID.imf_survivor_builder;
  }
  if (
    isRegionalStart &&
    isSeoulNow &&
    ((state.housing === 'owner' && netWorthMan >= 28000) || netWorthMan >= 38000)
  ) {
    return ENDING_BY_ID.regional_to_seoul_roots;
  }
  if (isRegionalStart && isRegionalNow && financialAssetsMan >= 44000 && netWorthMan >= 25000) {
    return ENDING_BY_ID.hometown_compound_freedom;
  }
  if (
    birthRegion === 'seoul_gangnam' &&
    state.stats.happiness >= 72 &&
    state.stats.health >= 68 &&
    netWorthMan >= 0
  ) {
    return ENDING_BY_ID.gangnam_own_pace;
  }
  if (
    birthYear >= 1995 &&
    (hasFlag('childhood_shareholder') || hasFlag('us_stock_believer')) &&
    state.usStockMan >= 18000 &&
    netWorthMan >= 0
  ) {
    return ENDING_BY_ID.genz_us_ai_builder;
  }
  if (
    birthRegion === 'metro_suburb' &&
    (hasFlag('married') || hasFlag('has_child')) &&
    netWorthMan >= 36000
  ) {
    return ENDING_BY_ID.suburb_commuter_pillar;
  }

  // 4. Multi-Chapter Arc Shadow Endings (7) — distinct narrative closure for arc setbacks
  if (hasFlag('arc_startup_fail') && netWorthMan < 60000) {
    return ENDING_BY_ID.arc_startup_debt_closure;
  }
  if (hasFlag('arc_realestate_fail') && netWorthMan < 55000) {
    return ENDING_BY_ID.arc_jeonse_trap_wipeout;
  }
  if (hasFlag('arc_global_fail') && netWorthMan < 70000) {
    return ENDING_BY_ID.arc_returnee_restart;
  }
  if (hasFlag('arc_corporate_fail') && netWorthMan < 70000) {
    return ENDING_BY_ID.arc_midlife_layoff_pivot;
  }
  if (hasFlag('arc_leverage_fail') && netWorthMan < 55000) {
    return ENDING_BY_ID.arc_fomo_burnout_scar;
  }
  if (hasFlag('arc_family_fail') && netWorthMan < 50000) {
    return ENDING_BY_ID.arc_family_burden_thin_retire;
  }
  if (hasFlag('arc_side_fail') && netWorthMan < 60000) {
    return ENDING_BY_ID.arc_self_employed_squeeze;
  }
  if (hasFlag('arc_dividend_fail') && netWorthMan < 55000) {
    return ENDING_BY_ID.arc_yield_trap_erosion;
  }
  if (hasFlag('arc_pivot_fail') && netWorthMan < 60000) {
    return ENDING_BY_ID.arc_pivot_sunk_cost;
  }
  if (hasFlag('arc_value_fail') && netWorthMan < 55000) {
    return ENDING_BY_ID.arc_value_trap_lesson;
  }

  // 6. General Endings ordered from distinct career/wealth milestones to realistic survival outcomes
  if ((birthTier === 'top5' || birthTier === 'upper') && netWorthMan < 28000) {
    return ENDING_BY_ID.high_birth_slipped;
  }
  if (state.scamsDodged >= 3 && !hasFlag('scam_victim') && state.stats.literacy >= 72 && netWorthMan >= 0) {
    return ENDING_BY_ID.scam_proof_defender;
  }
  if (hasFlag('late_awakening') && netWorthMan >= 28000) {
    return ENDING_BY_ID.late_bloomer_40s;
  }
  if (
    state.housing !== 'owner' &&
    netWorthMan >= 10000 &&
    (stocksMan >= 25000 || (hasFlag('no_home_stock_focus') && stocksMan >= 15000))
  ) {
    return ENDING_BY_ID.stock_focus_renter;
  }
  if (state.crashesSurvived >= 3 && netWorthMan >= 36000) {
    return ENDING_BY_ID.three_crash_survivor;
  }
  if (
    (hasFlag('dividend_builder') || hasFlag('pension_disciplined')) &&
    financialAssetsMan >= 26000 &&
    netWorthMan >= 10000
  ) {
    return ENDING_BY_ID.dividend_pension_retiree;
  }
  if (hasFlag('knowledge_author') && state.stats.literacy >= 56 && netWorthMan >= 20000) {
    return ENDING_BY_ID.knowledge_creator_author;
  }
  if (
    netWorthMan >= 0 &&
    (state.stats.career >= 74 || hasFlag('job_hopper')) &&
    (state.annualIncomeMan >= 5500 ||
      (state.age >= 65 && state.stats.career >= 74 && netWorthMan >= 25000))
  ) {
    return ENDING_BY_ID.career_salary_climber;
  }
  if ((state.career === 'freelancer' || hasFlag('freelance_veteran')) && netWorthMan >= 24000) {
    return ENDING_BY_ID.freelance_craft_veteran;
  }
  if (
    (hasFlag('debt_rebuilder') || state.lowestNetWorthMan <= -500) &&
    state.otherDebtMan <= 300 &&
    netWorthMan >= 15000 &&
    netWorthMan < 35000
  ) {
    return ENDING_BY_ID.debt_recovery_rebuilder;
  }
  if (
    state.housing === 'owner' &&
    state.mortgageDebtMan <= 100 &&
    state.otherDebtMan <= 100 &&
    state.stats.happiness >= 78 &&
    state.stats.health >= 65 &&
    netWorthMan >= 0
  ) {
    return ENDING_BY_ID.debt_free_home_peace;
  }
  if (
    state.housing !== 'owner' &&
    netWorthMan >= 0 &&
    netWorthMan < 22000 &&
    (state.allocation.cashPct >= 50 ||
      (financialAssetsMan > 0 && state.cashMan / financialAssetsMan >= 0.55) ||
      hasFlag('safety_first'))
  ) {
    return ENDING_BY_ID.inflation_eroded_saver;
  }
  if (
    netWorthMan >= 0 &&
    (state.allocation.cashPct >= 68 ||
      (financialAssetsMan > 0 && state.cashMan / financialAssetsMan >= 0.72))
  ) {
    return ENDING_BY_ID.safety_deposit_citizen;
  }
  if (netWorthMan >= 0 && (state.career === 'public_servant' || hasFlag('public_track'))) {
    return ENDING_BY_ID.public_servant_steady;
  }
  if (
    netWorthMan >= 0 &&
    state.stats.happiness >= 84 &&
    state.stats.health >= 70 &&
    (hasFlag('married') || hasFlag('has_child'))
  ) {
    return ENDING_BY_ID.family_and_time_first;
  }
  if (netWorthMan < 12500) {
    return ENDING_BY_ID.thin_retirement_working_60s;
  }

  return ENDING_BY_ID.steady_ordinary_life;
}

export function estimateSameTierPercentile(birthTier: BirthTierId, netWorthMan: number): number {
  const baseline = BIRTH_TIER_META[birthTier].baselineNetWorth60Man;
  if (netWorthMan <= 0) return 96;
  const ratio = netWorthMan / Math.max(10000, baseline);
  // Smooth log-logistic percentile mapping: ratio=1.0 -> ~50%, ratio=2.0 -> ~15%, ratio=3.0 -> ~5%, ratio=0.4 -> ~84%
  const raw = 100 / (1 + Math.pow(Math.max(0.05, ratio), 2.15));
  return Math.max(1, Math.min(99, Math.round(raw)));
}

export function buildButterflyReport(state: LifeSimState): ButterflyImpact[] {
  const childhoodImpacts: ButterflyImpact[] = [];
  const arcImpacts: ButterflyImpact[] = [];
  const hasFlag = (f: string) => state.flags.includes(f);
  const { birthYear } = state.profile;

  if (hasFlag('childhood_shareholder')) {
    childhoodImpacts.push({
      habit: '열 살 세뱃돈 주식 첫 매수',
      impact: '어린 나이에 주가 변동을 직접 겪어 하락장에서도 덜 흔들리는 장기 보유 감각으로 이어졌습니다.',
    });
  }
  if (hasFlag('econ_club')) {
    childhoodImpacts.push({
      habit: '고등학교 경제 금융 동아리 활동',
      impact:
        birthYear < 1982 || state.year < 2011
          ? '재무제표와 금리를 읽는 눈이 일찍 열려 성인기 고수익 사기와 비상장 함정을 걸러내는 밑거름이 되었습니다.'
          : '재무제표와 금리를 읽는 눈이 일찍 열려 성인기 리딩방과 비상장 사기를 걸러내는 밑거름이 되었습니다.',
    });
  }
  if (hasFlag('resell_hustler')) {
    childhoodImpacts.push({
      habit:
        birthYear < 1990 || state.year < 2008
          ? '10대 물건 거래와 시세 감각 경험'
          : '10대 중고거래 리셀 경험',
      impact:
        birthYear < 1990 || state.year < 2008
          ? '가격과 마진을 계산하는 실전 감각이 쌓여 20~30대 유통 부업과 협상 역량으로 연결되었습니다.'
          : '가격과 마진을 계산하는 실전 감각이 쌓여 20~30대 커머스 부업과 협상 역량으로 연결되었습니다.',
    });
  }
  if (hasFlag('allowance_ledger')) {
    childhoodImpacts.push({
      habit: '어린 시절 선저축과 용돈 관리',
      impact: '월급이 들어오면 먼저 저축하고 남은 돈으로 생활하는 습관이 평생의 저축률을 지켜 주었습니다.',
    });
  }
  if (hasFlag('vocational_early_start')) {
    childhoodImpacts.push({
      habit:
        birthYear < 1995 || state.year < 2010
          ? '실업계고 실무 기술 트랙 선택'
          : '특성화고 실무 기술 트랙 선택',
      impact: '학자금 빚 없이 또래보다 4년 먼저 월급을 받기 시작해 초기 복리 구간을 앞당겼습니다.',
    });
  }
  if (hasFlag('top_university')) {
    childhoodImpacts.push({
      habit: '10대 후반 꾸준한 학습 역량 축적',
      impact: '20대 첫 직장 선택에서 대기업과 고소득 전문직 트랙의 문이 넓게 열렸습니다.',
    });
  }
  if (hasFlag('teen_part_time')) {
    childhoodImpacts.push({
      habit: '청소년기 주말 아르바이트 경험',
      impact: '노동 시간과 시급의 가치를 체감해 불필요한 할부와 충동 소비를 줄이는 기준이 생겼습니다.',
    });
  }
  if (hasFlag('impulse_spender')) {
    childhoodImpacts.push({
      habit: '어린 시절의 즉흥 소비 습관',
      impact: '당장의 행복감은 높았지만 성인이 된 뒤 생활비 눈높이를 낮추는 데 적지 않은 노력이 필요했습니다.',
    });
  }

  // Multi-chapter arc turning points (prioritized alongside childhood habits so completed arcs are never truncated)
  if (hasFlag('arc_startup_success') || hasFlag('arc_startup_fail')) {
    arcImpacts.push({
      habit: '공동창업과 자금난 분기',
      impact: hasFlag('arc_startup_success')
        ? '초기 자금난을 현금흐름 통제로 버텨낸 판단이 지분 매각과 큰 자산 도약으로 이어졌습니다.'
        : '매출 하락기에 보증과 비용을 줄이지 못해 폐업 정리 뒤 오랜 상환기를 지나야 했습니다.',
    });
  }
  if (hasFlag('arc_realestate_success') || hasFlag('arc_realestate_fail')) {
    arcImpacts.push({
      habit: '재건축과 분담금 분기',
      impact: hasFlag('arc_realestate_success')
        ? '금리 급등기와 분담금 고지서를 현금 여력으로 견뎌내며 새 아파트 입주까지 완주했습니다.'
        : '역전세와 분담금 압박이 겹친 해에 급매 손실을 겪으며 부동산 레버리지의 무게를 체감했습니다.',
    });
  }
  if (hasFlag('arc_global_success') || hasFlag('arc_global_fail')) {
    arcImpacts.push({
      habit: '해외 커리어와 외화 정착 분기',
      impact: hasFlag('arc_global_success')
        ? '비자와 현지 물가 고비를 넘겨 달러 급여와 해외 자산으로 국경 밖 복리 구조를 세웠습니다.'
        : '해외 경력을 접고 귀국하는 과정에서 비용과 공백을 겪었지만 국내에서 다시 기반을 다졌습니다.',
    });
  }
  if (hasFlag('arc_corporate_success') || hasFlag('arc_corporate_fail')) {
    arcImpacts.push({
      habit: '사내 라인과 조직 개편 분기',
      impact: hasFlag('arc_corporate_success')
        ? '조직 개편의 파도를 실적으로 넘기며 임원 승진과 보상 패키지까지 도달했습니다.'
        : '마흔의 희망퇴직 이후 줄어든 현금흐름에 맞춰 지출과 생계를 새로 짜야 했습니다.',
    });
  }
  if (hasFlag('arc_leverage_success') || hasFlag('arc_leverage_fail')) {
    arcImpacts.push({
      habit: '집중 투자와 레버리지 유혹 분기',
      impact: hasFlag('arc_leverage_success')
        ? '과열기의 추격 매수를 끊어내고 현금 비중과 역발상 분할 매수 원칙을 끝까지 지켰습니다.'
        : '남의 수익률을 쫓아 레버리지와 물타기에 발을 들였다가 복리의 시간을 크게 잃었습니다.',
    });
  }
  if (hasFlag('arc_family_success') || hasFlag('arc_family_fail')) {
    arcImpacts.push({
      habit: '가족 돌봄과 보증 갈림길',
      impact: hasFlag('arc_family_success')
        ? '무리한 보증을 거절하고 가족 간 돌봄 비용을 투명하게 나눠 노후와 가족을 함께 지켰습니다.'
        : '가족 지원에 본인 은퇴 자금을 먼저 쓰느라 예순을 앞둔 노후 준비가 얇아졌습니다.',
    });
  }
  if (hasFlag('arc_side_success') || hasFlag('arc_side_fail')) {
    arcImpacts.push({
      habit: '부업 검증과 1인 사업 독립 분기',
      impact: hasFlag('arc_side_success')
        ? '퇴근 뒤 검증한 고객 기반을 안고 독립해 월급 밖에서 꾸준한 현금흐름을 세웠습니다.'
        : '고정비와 임대료 부담을 안고 확장했다가 사업 정리 비용을 감당해야 했습니다.',
    });
  }
  if (hasFlag('arc_dividend_success') || hasFlag('arc_dividend_fail')) {
    arcImpacts.push({
      habit: '배당 현금흐름 파이프라인 설계 분기',
      impact: hasFlag('arc_dividend_success')
        ? '분배율 함정을 피하고 배당 성장과 절세 계좌를 쌓아 두 번째 월급 구조를 완성했습니다.'
        : '높은 분배율에 끌려 들어간 상품의 원금 하락으로 배당 전략의 한계를 체감했습니다.',
    });
  }
  if (hasFlag('arc_pivot_success') || hasFlag('arc_pivot_fail')) {
    arcImpacts.push({
      habit: '마흔의 전문 자격과 제2 커리어 전환 분기',
      impact: hasFlag('arc_pivot_success')
        ? '수험과 전환의 고비를 끝까지 넘겨 마흔 이후에도 오래 일할 전문 기반을 세웠습니다.'
        : '자격 전환 과정에서 소득 공백을 겪은 뒤 현실적인 생계 구조로 재정비했습니다.',
    });
  }
  if (hasFlag('arc_value_success') || hasFlag('arc_value_fail')) {
    arcImpacts.push({
      habit: '개별 저평가 기업 집중 발굴 분기',
      impact: hasFlag('arc_value_success')
        ? '실적과 사업 구조를 믿고 반토막 하락 구간을 버텨내며 큰 장기 수익을 거뒀습니다.'
        : '저평가로 보였던 기업이 장기 부진에 빠지면서 분산 투자 기준을 다시 세웠습니다.',
    });
  }

  const familyImpacts: ButterflyImpact[] = [];
  if (hasFlag('twilight_divorce')) {
    familyImpacts.push({
      habit: state.year >= 1991 ? '노년기 황혼 이혼과 자산 분할' : '노년기 황혼 이혼과 살림 정리',
      impact: '은퇴 이후 자산과 노후 살림을 나누며 남은 생애를 홀로 다시 설계하는 큰 변곡점이 되었습니다.',
    });
  } else if (hasFlag('jolhon_living')) {
    familyImpacts.push({
      habit: state.year >= 2015 ? '은퇴 이후 졸혼과 별거 선택' : '은퇴 이후 노년 별거 선택',
      impact: '자산을 쪼개지 않고 각자의 공간을 확보해 노년의 정서와 가계를 함께 지켰습니다.',
    });
  } else if (hasFlag('remarried')) {
    familyImpacts.push({
      habit: '이혼 이후 재혼과 가계 재편',
      impact: '중년의 살림 분할 충격을 딛고 새 동반자와 가계를 다시 세우며 현금흐름을 회복했습니다.',
    });
  } else if (hasFlag('divorced')) {
    familyImpacts.push({
      habit: state.year >= 1991 ? '중년 이혼과 재산 분할' : '중년 이혼과 살림 정리',
      impact: hasFlag('has_child')
        ? state.year >= 1995
          ? '공동 자산 분할과 양육 부담을 안고 한부모로 생활비와 자산을 다시 일으켜야 했습니다.'
          : '살림 정리와 양육 부담을 안고 홀로 아이를 키우며 가계를 다시 일으켜야 했습니다.'
        : state.year >= 1995
          ? '공동 자산 분할 뒤 1인 가계 구조에 맞춰 지출과 자산 전략을 전면 재정비했습니다.'
          : '살림 정리 뒤 홀로 사는 구조에 맞춰 지출과 저축 계획을 전면 재정비했습니다.',
    });
  } else if (hasFlag('dink_couple') && hasFlag('married') && !hasFlag('has_child')) {
    familyImpacts.push({
      habit: state.year >= 2000 ? '자녀 없는 딩크 가계 선택' : '자녀 없는 부부 중심 가계 선택',
      impact: '양육비 대신 맞벌이 저축 여력을 장기 자산에 집중해 자산 곡선의 기울기를 끌어올렸습니다.',
    });
  } else if (hasFlag('cohabiting_partner') && !hasFlag('married')) {
    familyImpacts.push({
      habit: state.year >= 2000 ? '동거 공동체와 생활비 분담 선택' : '가까운 인연과의 공동 살림 선택',
      impact: '법적 혼인 대신 생활 공간과 지출을 나누며 정서적 안정과 낮은 고정비를 함께 지켰습니다.',
    });
  } else if (hasFlag('single_by_choice') && !hasFlag('married')) {
    familyImpacts.push({
      habit: state.year >= 1995 ? '비혼 1인 가구 자립 선택' : '홀로서기 자립 선택',
      impact: '낮은 고정비와 높은 기동력을 유지하며 혼자 힘으로 주거와 노후 기반을 쌓았습니다.',
    });
  }

  const familySlots = familyImpacts.length > 0 ? 1 : 0;
  const maxArcSlots = Math.min(arcImpacts.length, Math.max(1, 3 - familySlots));
  const maxChildhoodSlots = Math.max(1, 4 - maxArcSlots - familySlots);
  const combined = [
    ...childhoodImpacts.slice(0, maxChildhoodSlots),
    ...arcImpacts.slice(0, maxArcSlots),
    ...familyImpacts.slice(0, familySlots),
  ].slice(0, 4);
  const impacts = combined;

  if (impacts.length === 0) {
    impacts.push({
      habit: '10대 시절의 균형 잡힌 일상과 휴식',
      impact: '과도한 경쟁에 지치지 않고 기초 체력과 평온한 성격을 지켜 50년 장기전을 완주하는 밑거름이 되었습니다.',
    });
  }

  return impacts;
}

export function buildLifeSimResult(state: LifeSimState, endReason: LifeEndReason): LifeSimResult {
  const ending = evaluateLifeEnding(state, endReason);
  const openEnding = composeOpenLifeEnding(state, endReason);
  const finalFinancialAssetsMan =
    state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
  const finalHomeEquityMan = state.homeValueMan - state.mortgageDebtMan;
  const finalDebtMan = state.mortgageDebtMan + state.otherDebtMan;
  const finalNetWorthMan = finalFinancialAssetsMan + finalHomeEquityMan - state.otherDebtMan;
  const peakNetWorthMan = state.netWorthHistory.reduce(
    (max, pt) => Math.max(max, pt.netWorthMan),
    finalNetWorthMan,
  );
  const sameTierBaselineMan = BIRTH_TIER_META[state.profile.birthTier].baselineNetWorth60Man;
  const estimatedTopPercentile = estimateSameTierPercentile(
    state.profile.birthTier,
    finalNetWorthMan,
  );

  const diffMan = finalNetWorthMan - sameTierBaselineMan;
  const peerComparisonLine =
    diffMan >= 0
      ? `같은 출발선(${BIRTH_TIER_META[state.profile.birthTier].shortLabel}) 평균 대비 ${formatKrwMan(diffMan)} 더 쌓아 상위 ${estimatedTopPercentile}% 구간에 도달했습니다.`
      : `같은 출발선(${BIRTH_TIER_META[state.profile.birthTier].shortLabel}) 평균보다 ${formatKrwMan(Math.abs(diffMan))} 낮은 상위 ${estimatedTopPercentile}% 구간으로 마무리했습니다.`;

  const keyMilestones = state.chronicle.filter((c) => c.isMilestone).slice(0, 8);

  return {
    ending,
    openEnding,
    endReason,
    finalAge: state.age,
    finalYear: state.year,
    turnCount: state.turnCount,
    investDepth: state.investDepth,
    bioAugmentLevel: state.bioAugmentLevel,
    finalNetWorthMan,
    peakNetWorthMan,
    finalFinancialAssetsMan,
    finalHomeEquityMan,
    finalDebtMan,
    sameTierBaselineMan,
    estimatedTopPercentile,
    peerComparisonLine,
    butterflyEffects: buildButterflyReport(state),
    keyMilestones,
    ledger: state.ledger,
  };
}
