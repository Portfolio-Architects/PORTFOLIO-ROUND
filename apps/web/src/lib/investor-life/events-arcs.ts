import {
  computeCalibratedSuccessProb,
  resolveContextualInvestEffect,
  rollDeterministicOutcome,
} from './choice-helpers.js';
import { deriveLifeCast, withParticle } from './story-immersion.js';
import type { LifeEventDefinition } from './types.js';

/**
 * 7 multi-chapter branching narrative arcs (26 events total, 3~4 stages each).
 * - Each Stage 1 checks `state.activeArcIds.length < 2` so a single run focuses deeply on 1~2 arcs.
 * - Stages 2~4 are `isScheduledOnly: true` and fire via `state.scheduledEvents` 2~6 years later.
 * - High-risk choices use deterministic state-modified probability rolls (`rollDeterministicOutcome`)
 *   with neutral preview effects to block bot clairvoyance.
 */
export const ARC_EVENTS: readonly LifeEventDefinition[] = [
  // =========================================================================
  // ARC 1: 창업과 사업 확장 (arc_startup) - 4 Stages
  // =========================================================================
  {
    id: 'arc_startup_s1_founding',
    category: 'career',
    minAge: 26,
    maxAge: 36,
    priority: 65,
    title: (_state, market) =>
      market.year < 1997
        ? '동료들과 독립 사업체 창업 제안'
        : market.year < 2010
          ? '동료들과 벤처 법인 공동창업 제안'
          : '동료들과 스타트업 공동창업 제안',
    description: (state, market) => {
      const cast = deriveLifeCast(state.profile);
      return market.year < 2010
        ? `오래 호흡을 맞춘 단짝 ${withParticle(cast.friendCall, 'waGwa')} 동료가 함께 사업체를 세우자고 찾아왔습니다. 월급을 내려놓고 지분으로 승부를 걸지 결정합니다.`
        : `오래 호흡을 맞춘 단짝 ${withParticle(cast.friendCall, 'waGwa')} 동료가 함께 스타트업을 세우자고 찾아왔습니다. 월급을 내려놓고 지분으로 승부를 걸지 결정합니다.`;
    },
    condition: (state) =>
      state.career !== 'student' &&
      state.career !== 'startup_founder' &&
      state.activeArcIds.length < 2 &&
      !state.activeArcIds.includes('arc_startup'),
    choices: [
      {
        id: 'arc_startup_cofound_bold',
        label: '종잣돈을 출자해 공동대표로 법인 설립하기',
        detail: '초기 자본과 급여를 걸고 높은 지분으로 창업 서사에 진입합니다.',
        effect: (_state, market) => ({
          setCareer: 'startup_founder',
          setCareerTitle:
            market.year < 1997
              ? '신설 사업체 공동대표'
              : market.year < 2010
                ? '벤처 법인 공동대표'
                : '스타트업 공동대표',
          cashDeltaMan: -1400,
          incomeMultiplier: 0.85,
          statsDelta: { career: 9, health: -4, happiness: 4 },
          addFlags: ['startup_founder', 'arc_startup_active', 'arc_startup_bold'],
          startArcId: 'arc_startup',
          scheduleEvent: {
            eventId: 'arc_startup_s2_crunch',
            arcId: 'arc_startup',
            delayYears: 3,
            windowYears: 6,
          },
          milestoneTag: '공동창업 법인 설립',
          outcomeText: '월급을 내려놓고 내 이름의 법인을 세웠습니다. 이제 매출과 현금흐름이 전부 내 몫입니다.',
        }),
      },
      {
        id: 'arc_startup_cofound_lean',
        label: '최소 자본으로 작게 시작해 초기 고객부터 검증하기',
        detail: '출자 부담은 줄이고 생존력을 높인 채 사업 서사를 엽니다.',
        effect: (_state, market) => ({
          setCareer: 'startup_founder',
          setCareerTitle: market.year < 2010 ? '소규모 사업체 대표' : '초기 창업 대표',
          cashDeltaMan: -800,
          incomeMultiplier: 0.88,
          statsDelta: { career: 7, literacy: 5, health: -3, happiness: 1 },
          addFlags: ['startup_founder', 'arc_startup_active', 'arc_startup_lean'],
          startArcId: 'arc_startup',
          scheduleEvent: {
            eventId: 'arc_startup_s2_crunch',
            arcId: 'arc_startup',
            delayYears: 3,
            windowYears: 6,
          },
          milestoneTag: '소자본 창업 출발',
          outcomeText: '사무실과 고정비를 최대한 줄여 첫 고객부터 확보하는 방식으로 사업을 열었습니다.',
        }),
      },
      {
        id: 'arc_startup_decline',
        label: '사업 리스크는 감당하기 어려워 현재 직장에 남기',
        detail: '창업 연작 대신 예측 가능한 월급과 체력을 지킵니다.',
        effect: {
          statsDelta: { health: 4, happiness: 4, literacy: 2 },
          outcomeText: '지분의 매력보다 흔들리지 않는 월급과 저녁 시간을 지키는 쪽을 택했습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_startup_s2_crunch',
    category: 'career',
    minAge: 28,
    maxAge: 46,
    priority: 10,
    isScheduledOnly: true,
    title: (_state, market) =>
      market.year < 2010 ? '창업 3년 차 자금난과 보증 갈림길' : '창업 3년 차 데스밸리와 자금 조달',
    description:
      '초기 고객은 생겼지만 인건비와 운영비가 빠르게 빠져나갑니다. 은행은 대표 개인 보증을 요구하고 외부 투자자는 큰 지분을 원합니다.',
    condition: (state) => state.flags.includes('arc_startup_active'),
    choices: [
      {
        id: 'arc_startup_personal_loan',
        label: '대표 개인 보증 대출을 일으켜 정면 돌파하기',
        detail: '지분은 지키지만 실패 시 개인 부채가 크게 늘어납니다.',
        effect: (state, market, ctx) => {
          const prob =
            0.38 +
            (state.stats.career - 55) * 0.008 +
            (market.regime === 'expansion' ? 0.12 : market.regime === 'crash' ? -0.14 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_startup_s2_crunch',
            choiceId: 'arc_startup_personal_loan',
            successProb: prob,
            ctx,
            preview: {
              debtDeltaMan: 1600,
              highRiskDeltaMan: 1000,
              incomeDeltaMan: 700,
              statsDelta: { career: 7, health: -5, happiness: 1 },
              scheduleEvent: {
                eventId: 'arc_startup_s3_inflection',
                arcId: 'arc_startup',
                delayYears: 3,
                windowYears: 6,
              },
            },
            success: {
              debtDeltaMan: 1600,
              highRiskDeltaMan: 1000,
              incomeDeltaMan: 1100,
              statsDelta: { career: 8, health: -5, happiness: 3 },
              addFlags: ['arc_startup_scaled'],
              scheduleEvent: {
                eventId: 'arc_startup_s3_inflection',
                arcId: 'arc_startup',
                delayYears: 3,
                windowYears: 6,
              },
              outcomeText: '고비를 버텨 내며 대형 거래처를 뚫었습니다. 지분을 지킨 채 매출이 뛰기 시작합니다.',
            },
            failure: {
              debtDeltaMan: 2600,
              cashDeltaMan: -700,
              statsDelta: { health: -8, happiness: -7, career: 2 },
              addFlags: ['arc_startup_distressed'],
              scheduleEvent: {
                eventId: 'arc_startup_s3_inflection',
                arcId: 'arc_startup',
                delayYears: 3,
                windowYears: 6,
              },
              outcomeText: '매출 회수가 밀리며 보증 대출 이자만 눈덩이처럼 불어났습니다.',
            },
          });
        },
      },
      {
        id: 'arc_startup_external_funding',
        label: (_state, market) =>
          market.year < 1997
            ? '지분을 나누고 외부 전략 투자 자금 유치하기'
            : '지분을 나누고 외부 벤처 투자 자금 유치하기',
        detail: '개인 보증은 피하지만 투자자의 성장 압박이 거세집니다.',
        effect: (state, market, ctx) => {
          const prob =
            0.44 +
            (state.stats.career - 55) * 0.006 +
            (state.stats.literacy - 55) * 0.005 +
            (market.regime === 'expansion' ? 0.1 : market.regime === 'rate_shock' ? -0.12 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_startup_s2_crunch',
            choiceId: 'arc_startup_external_funding',
            successProb: prob,
            ctx,
            preview: {
              incomeDeltaMan: 600,
              statsDelta: { career: 6, literacy: 4, health: -4 },
              scheduleEvent: {
                eventId: 'arc_startup_s3_inflection',
                arcId: 'arc_startup',
                delayYears: 3,
                windowYears: 6,
              },
            },
            success: {
              incomeDeltaMan: 950,
              statsDelta: { career: 8, literacy: 5, health: -4, happiness: 2 },
              addFlags: ['arc_startup_scaled'],
              scheduleEvent: {
                eventId: 'arc_startup_s3_inflection',
                arcId: 'arc_startup',
                delayYears: 3,
                windowYears: 6,
              },
              outcomeText: '탄탄한 지표를 인정받아 자금을 조달하고 본격적인 확장 궤도에 올라탔습니다.',
            },
            failure: {
              cashDeltaMan: -900,
              debtDeltaMan: 1300,
              statsDelta: { health: -6, happiness: -5, literacy: 3 },
              addFlags: ['arc_startup_distressed'],
              scheduleEvent: {
                eventId: 'arc_startup_s3_inflection',
                arcId: 'arc_startup',
                delayYears: 3,
                windowYears: 6,
              },
              outcomeText: '투자 심사가 막판에 무산되면서 운영비를 막기 위해 개인 자금까지 끌어 썼습니다.',
            },
          });
        },
      },
      {
        id: 'arc_startup_lean_pivot',
        label: '고정비를 절반으로 줄여 흑자 생존 구조로 전환하기',
        detail: '외형 확장은 포기하고 현금흐름 방어를 최우선합니다.',
        effect: (state, _market, ctx) => {
          const healthyPivot =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              (state.flags.includes('arc_startup_lean') || state.stats.literacy >= 60));
          return healthyPivot
            ? {
                incomeDeltaMan: 500,
                statsDelta: { literacy: 6, career: 4, health: -2, happiness: 1 },
                addFlags: ['arc_startup_scaled'],
                scheduleEvent: {
                  eventId: 'arc_startup_s3_inflection',
                  arcId: 'arc_startup',
                  delayYears: 3,
                  windowYears: 3,
                },
                outcomeText: '군살을 빠르게 덜어낸 덕분에 작은 규모지만 흑자가 나는 사업체로 자리 잡았습니다.',
              }
            : {
                cashDeltaMan: -900,
                statsDelta: { health: -5, happiness: -4, literacy: 4 },
                addFlags: ['arc_startup_distressed'],
                scheduleEvent: {
                  eventId: 'arc_startup_s3_inflection',
                  arcId: 'arc_startup',
                  delayYears: 2,
                  windowYears: 6,
                },
                outcomeText: '고정비를 줄이는 사이 핵심 고객까지 이탈해 버티는 시간이 길어졌습니다.',
              };
        },
      },
    ],
  },
  {
    id: 'arc_startup_s3_inflection',
    category: 'career',
    minAge: 30,
    maxAge: 52,
    priority: 10,
    isScheduledOnly: true,
    title: '사업 인수 타진과 구조조정의 갈림길',
    description:
      '수년간 이끌어 온 사업이 중대한 분기점에 섰습니다. 업계 중견기업에서 인수 의향을 타진해 왔지만 조건과 실적 검증이 까다롭습니다.',
    condition: (state) => state.flags.includes('arc_startup_active'),
    choices: [
      {
        id: 'arc_startup_negotiate_ma',
        label: '실적 지표를 다듬어 지분 매각 협상에 승부 걸기',
        detail: '성사되면 큰 현금을 쥐지만 결렬 시 시간과 비용을 잃습니다.',
        effect: (state, market, ctx) => {
          const scaled = state.flags.includes('arc_startup_scaled');
          const distressed = state.flags.includes('arc_startup_distressed');
          const prob =
            (scaled ? 0.62 : 0.34) -
            (distressed ? 0.2 : 0) +
            (market.regime === 'expansion' ? 0.1 : market.regime === 'crash' ? -0.15 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_startup_s3_inflection',
            choiceId: 'arc_startup_negotiate_ma',
            successProb: prob,
            ctx,
            preview: {
              windfallCashMan: 900,
              statsDelta: { career: 6, literacy: 9, happiness: 2, health: -2 },
              scheduleEvent: {
                eventId: 'arc_startup_s4_settlement',
                arcId: 'arc_startup',
                delayYears: 2,
                windowYears: 6,
              },
            },
            success: {
              windfallCashMan: 1200,
              statsDelta: { career: 7, literacy: 9, happiness: 5, health: -2 },
              addFlags: ['arc_startup_deal_ready'],
              scheduleEvent: {
                eventId: 'arc_startup_s4_settlement',
                arcId: 'arc_startup',
                delayYears: 2,
                windowYears: 6,
              },
              milestoneTag: '사업 지분 매각 합의',
              outcomeText: '실사 과정을 통과해 계약금과 함께 유리한 조건으로 인수 본계약 합의에 도달했습니다.',
            },
            failure: {
              cashDeltaMan: -1200,
              debtDeltaMan: 1800,
              statsDelta: { happiness: -6, health: -5, literacy: 3 },
              addFlags: ['arc_startup_insolvent'],
              scheduleEvent: {
                eventId: 'arc_startup_s4_settlement',
                arcId: 'arc_startup',
                delayYears: 2,
                windowYears: 6,
              },
              outcomeText: '실사 도중 매출 성장세가 꺾여 협상이 결렬되고 자금 압박이 깊어졌습니다.',
            },
          });
        },
      },
      {
        id: 'arc_startup_expand_bold',
        label: '인수 제안을 거절하고 대출로 사업 규모를 두 배 키우기',
        detail: '성공하면 더 큰 가치로 성장하지만 실패 시 부채 충격이 큽니다.',
        effect: (state, market, ctx) => {
          const prob =
            (state.flags.includes('arc_startup_scaled') ? 0.5 : 0.26) +
            (market.regime === 'expansion' ? 0.12 : market.regime === 'rate_shock' ? -0.15 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_startup_s3_inflection',
            choiceId: 'arc_startup_expand_bold',
            successProb: prob,
            ctx,
            preview: {
              incomeDeltaMan: 600,
              debtDeltaMan: 2000,
              highRiskDeltaMan: 1200,
              statsDelta: { career: 8, health: -5, happiness: 1 },
              scheduleEvent: {
                eventId: 'arc_startup_s4_settlement',
                arcId: 'arc_startup',
                delayYears: 2,
                windowYears: 6,
              },
            },
            success: {
              incomeDeltaMan: 1500,
              debtDeltaMan: 2000,
              highRiskDeltaMan: 2000,
              statsDelta: { career: 10, happiness: 4, health: -4 },
              addFlags: ['arc_startup_deal_ready'],
              scheduleEvent: {
                eventId: 'arc_startup_s4_settlement',
                arcId: 'arc_startup',
                delayYears: 2,
                windowYears: 6,
              },
              outcomeText: '과감한 확장이 시장 수요와 맞물리며 회사 몸값이 한 체급 더 뛰었습니다.',
            },
            failure: {
              cashDeltaMan: -1000,
              debtDeltaMan: 2200,
              statsDelta: { health: -7, happiness: -7 },
              addFlags: ['arc_startup_insolvent'],
              scheduleEvent: {
                eventId: 'arc_startup_s4_settlement',
                arcId: 'arc_startup',
                delayYears: 2,
                windowYears: 6,
              },
              outcomeText: '확장 직후 업황이 얼어붙어 고정비와 대출 이자를 감당하기 어려워졌습니다.',
            },
          });
        },
      },
      {
        id: 'arc_startup_wind_down',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '더 큰 빚이 쌓이기 전에 폐업 정리 절차를 밟기'
            : '더 큰 손실이 쌓이기 전에 폐업 정리 절차를 밟기',
        detail: '사업을 접고 현실적인 재취업과 채무 정리를 준비합니다.',
        effect: (state) => {
          const distressed = state.flags.includes('arc_startup_distressed');
          return {
            setCareer: 'sme_office',
            setCareerTitle: '경력직 실무 매니저',
            cashDeltaMan: -300,
            debtDeltaMan: distressed ? 1000 : 0,
            statsDelta: { health: 13, happiness: 11, literacy: 5 },
            addFlags: ['arc_startup_insolvent'],
            scheduleEvent: {
              eventId: 'arc_startup_s4_settlement',
              arcId: 'arc_startup',
              delayYears: 2,
              windowYears: 6,
            },
            outcomeText: '직원 급여와 거래처 대금을 정리하며 법인을 닫고 직장 복귀를 준비했습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'arc_startup_s4_settlement',
    category: 'career',
    minAge: 32,
    maxAge: 58,
    priority: 10,
    isScheduledOnly: true,
    title: '창업 여정의 최종 정산과 다음 삶',
    description:
      '수년간 청춘과 자금을 쏟아부은 사업의 최종 정산표가 책상 위에 놓였습니다. 남은 지분과 빚을 어떻게 마무리할지 결정합니다.',
    condition: (state) => state.flags.includes('arc_startup_active'),
    choices: [
      {
        id: 'arc_startup_close_exit',
        label: '지분 매각 대금을 정산하고 분산 자산으로 전환하기',
        detail: '성공한 사업이라면 큰 현금을 쥐고, 부실한 사업이라면 채무 정리로 이어집니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_startup_deal_ready') &&
              !state.flags.includes('arc_startup_insolvent'));
          return won
            ? {
                windfallCashMan: state.flags.includes('arc_startup_bold') ? 19000 : 14500,
                setCareer: 'freelancer',
                setCareerTitle: '엑시트 창업가',
                statsDelta: { literacy: 10, happiness: 4, health: 2 },
                addFlags: ['arc_startup_success'],
                removeFlags: ['arc_startup_active'],
                milestoneTag: '창업 지분 현금화 엑시트',
                outcomeText: '지분 매각 대금이 입금되며 수년간의 고생이 단단한 자산으로 결실을 맺었습니다.',
              }
            : {
                cashDeltaMan: -600,
                debtDeltaMan: 1300,
                setCareer: 'sme_office',
                setCareerTitle: '전직 창업자 직장인',
                incomeDeltaMan: 400,
                statsDelta: { literacy: 10, career: 2, happiness: -3, health: -1 },
                addFlags: ['arc_startup_fail'],
                removeFlags: ['arc_startup_active'],
                milestoneTag: '폐업 정산과 직장 복귀',
                outcomeText: '매각은 끝내 성사되지 않았고 남은 법인 채무를 떠안은 채 다시 월급을 받기 시작했습니다.',
              };
        },
      },
      {
        id: 'arc_startup_steady_operator',
        label: '외부 매각 욕심을 접고 작게 남긴 현금흐름만 챙기기',
        detail: '사업 규모를 줄여 수익 또는 잔여 부채를 차분히 정산합니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.flags.includes('arc_startup_deal_ready'));
          return won
            ? {
                windfallCashMan: 11000,
                incomeDeltaMan: 1400,
                statsDelta: { career: 10, literacy: 3, happiness: 4, health: -2 },
                addFlags: ['arc_startup_success'],
                removeFlags: ['arc_startup_active'],
                milestoneTag: '알짜 사업 정착',
                outcomeText: '핵심 지분 일부를 현금화하고 알짜 수익 사업을 남겨 안정적인 기반을 세웠습니다.',
              }
            : {
                debtDeltaMan: 1100,
                setCareer: 'freelancer',
                setCareerTitle: '재기 준비 프리랜서',
                incomeDeltaMan: 1100,
                statsDelta: { career: 9, literacy: 2, health: -2, happiness: -2 },
                addFlags: ['arc_startup_fail'],
                removeFlags: ['arc_startup_active'],
                outcomeText: '남은 거래처만 추려 혼자 일하며 폐업 과정에서 생긴 빚을 조금씩 갚아 나갑니다.',
              };
        },
      },
      {
        id: 'arc_startup_debt_workout',
        label: '미련을 털어내고 채무 상환 계획과 본업 복귀에 집중하기',
        detail: '실패의 상처를 정리하고 다시 월급 복리로 돌아옵니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.flags.includes('arc_startup_deal_ready'));
          return {
            setCareer: 'sme_office',
            setCareerTitle: '경력직 직장인',
            ...(won ? { windfallCashMan: 9500 } : { debtDeltaMan: 800 }),
            incomeDeltaMan: 500,
            statsDelta: won
              ? { health: 10, happiness: 10, literacy: 2 }
              : { health: 9, happiness: 7, literacy: 1 },
            addFlags: [won ? 'arc_startup_success' : 'arc_startup_fail'],
            removeFlags: ['arc_startup_active'],
            outcomeText: won
              ? '사업 지분을 깔끔히 정리하고 현금을 쥔 채 안정적인 일터로 돌아왔습니다.'
              : '폐업 뒤 남은 빚의 상환표를 세우고 다시 매달 월급을 모으는 삶으로 돌아왔습니다.',
          };
        },
      },
    ],
  },

  // =========================================================================
  // ARC 2: 부동산 갈아타기와 재건축 (arc_realestate) - 3 Stages
  // =========================================================================
  {
    id: 'arc_realestate_s1_entry',
    category: 'market',
    minAge: 28,
    maxAge: 40,
    priority: 64,
    title: '구축 재건축 단지와 전세 끼고 매입 갈림길',
    description:
      '입지가 좋은 낡은 구축 아파트의 재건축 추진 소식이 들립니다. 당장 몸테크와 자금 부담은 크지만 10년 뒤 신축이 될 수 있는 자리입니다.',
    condition: (state) =>
      state.career !== 'student' &&
      state.activeArcIds.length < 2 &&
      !state.activeArcIds.includes('arc_realestate'),
    choices: [
      {
        id: 'arc_re_enter_recon',
        label: '종잣돈을 모아 구축 재건축 단지 지분 매수에 뛰어들기',
        detail: '당장 현금 여력이 줄어들지만 재건축 완료 시 큰 자산 도약을 노립니다.',
        effect: (state) => {
          const cashPay = Math.min(state.cashMan, 1400);
          const loanNeed = Math.max(0, 1500 - cashPay);
          return {
            cashDeltaMan: -cashPay,
            debtDeltaMan: loanNeed + 800,
            statsDelta: { literacy: 8, career: 5, health: -3, happiness: 2 },
            addFlags: ['arc_realestate_active', 'arc_re_recon'],
            startArcId: 'arc_realestate',
            scheduleEvent: {
              eventId: 'arc_realestate_s2_shock',
              arcId: 'arc_realestate',
              delayYears: 3,
              windowYears: 3,
            },
            milestoneTag: '재건축 단지 진입',
            outcomeText: '낡은 배관과 좁은 주차장을 감수하고 입지 하나만 보고 재건축 단지에 발을 들였습니다.',
          };
        },
      },
      {
        id: 'arc_re_enter_gap',
        label: '세입자 전세 보증금을 끼고 적은 현금으로 매입하기',
        detail: '레버리지 효율은 높지만 역전세 시 보증금 반환 위험이 큽니다.',
        effect: (state) => {
          const cashPay = Math.min(state.cashMan, 1000);
          return {
            cashDeltaMan: -cashPay,
            debtDeltaMan: 1500,
            statsDelta: { literacy: 4, career: 2, happiness: 5, health: -3 },
            addFlags: ['arc_realestate_active', 'arc_re_gap'],
            startArcId: 'arc_realestate',
            scheduleEvent: {
              eventId: 'arc_realestate_s2_shock',
              arcId: 'arc_realestate',
              delayYears: 3,
              windowYears: 3,
            },
            milestoneTag: '전세 끼고 주택 매입',
            outcomeText: '전세 보증금을 지렛대 삼아 적은 자기자본으로 매수에 성공했습니다.',
          };
        },
      },
      {
        id: 'arc_re_skip',
        label: '분담금과 역전세 위험을 피해 유동성 자산 지키기',
        detail: '부동산 연작에 들어가지 않고 금융자산과 현금 버퍼를 유지합니다.',
        effect: {
          statsDelta: { literacy: 3, health: 8, happiness: 7 },
          outcomeText: '불확실한 공사 일정과 전세 위험에 묶이기보다 환금성 높은 자산 관리에 집중했습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_realestate_s2_shock',
    category: 'market',
    minAge: 30,
    maxAge: 48,
    priority: 10,
    isScheduledOnly: true,
    title: '금리 급등과 추가분담금 역전세 직격탄',
    description:
      '자재값과 대출 금리가 동시에 오르며 추가분담금 통지서와 전세 시세 하락이 한꺼번에 찾아왔습니다. 당장 목돈을 메워야 버틸 수 있습니다.',
    condition: (state) => state.flags.includes('arc_realestate_active'),
    choices: [
      {
        id: 'arc_re_pay_levy_hold',
        label: '생활비를 줄이고 현금을 총동원해 분담금과 차액 버티기',
        detail: '현금 여력이 충분하면 고비를 넘기지만, 부족하면 부채가 급증합니다.',
        effect: (state, market, ctx) => {
          const canHold =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.cashMan >= 550 &&
              market.loanRatePct < 8.8);
          return canHold
            ? {
                cashDeltaMan: -Math.min(state.cashMan, 950),
                livingCostDeltaMan: -120,
                statsDelta: { literacy: 9, career: 4, health: 0, happiness: 2 },
                addFlags: ['arc_re_held'],
                scheduleEvent: {
                  eventId: 'arc_realestate_s3_climax',
                  arcId: 'arc_realestate',
                  delayYears: 4,
                  windowYears: 3,
                },
                outcomeText: '미리 모아 둔 비상금으로 추가분담금 고비를 막아 내며 지분을 지켜냈습니다.',
              }
            : {
                cashDeltaMan: -Math.min(state.cashMan, 900),
                debtDeltaMan: 1500,
                livingCostDeltaMan: 100,
                statsDelta: { health: -3, happiness: -3, literacy: 4 },
                addFlags: ['arc_re_strained'],
                scheduleEvent: {
                  eventId: 'arc_realestate_s3_climax',
                  arcId: 'arc_realestate',
                  delayYears: 3,
                  windowYears: 3,
                },
                outcomeText: '현금 버퍼가 얇아 고금리 대출로 분담금을 메우며 이자 압박이 크게 불어났습니다.',
              };
        },
      },
      {
        id: 'arc_re_bridge_loan',
        label: '추가 대출로 보증금 차액을 돌려막고 시세 반등 기다리기',
        detail: '금리와 장세에 따라 반등 수혜와 보증금 사고가 크게 갈립니다.',
        effect: (state, market, ctx) => {
          const prob = computeCalibratedSuccessProb({
            baseProb: 0.44 + (state.flags.includes('arc_re_recon') ? 0.08 : -0.06),
            state,
            market,
            creditWeight: 0.6,
            regimeBonus: { expansion: 0.14, rate_shock: -0.16, crash: -0.16 },
          });
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_realestate_s2_shock',
            choiceId: 'arc_re_bridge_loan',
            successProb: prob,
            ctx,
            preview: {
              debtDeltaMan: 1400,
              statsDelta: { career: 4, literacy: 2, happiness: 1, health: -4 },
              scheduleEvent: {
                eventId: 'arc_realestate_s3_climax',
                arcId: 'arc_realestate',
                delayYears: 4,
                windowYears: 3,
              },
            },
            success: {
              debtDeltaMan: 1100,
              statsDelta: { career: 6, literacy: 5, health: -3, happiness: 4 },
              addFlags: ['arc_re_held'],
              scheduleEvent: {
                eventId: 'arc_realestate_s3_climax',
                arcId: 'arc_realestate',
                delayYears: 4,
                windowYears: 3,
              },
              outcomeText: '힘겹게 자금을 돌려막는 사이 사업 인가가 통과되며 대출 부담을 덜고 지분을 지켜냈습니다.',
            },
            failure: {
              cashDeltaMan: -1000,
              debtDeltaMan: 3000,
              statsDelta: { health: -6, happiness: -7, literacy: 2 },
              addFlags: ['arc_re_strained', 'arc_re_reverse_hit'],
              scheduleEvent: {
                eventId: 'arc_realestate_s3_climax',
                arcId: 'arc_realestate',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '세입자 반환 시기와 금리 급등이 겹치며 막대한 이자와 반환 빚을 떠안았습니다.',
            },
          });
        },
      },
      {
        id: 'arc_re_panic_dump',
        label: '현금흐름 압박을 끊고 급매로 매도 정리하기',
        detail: '추가 빚은 막지만 투자금 상당 부분을 잃고 나옵니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 850),
          livingCostDeltaMan: -180,
          statsDelta: { happiness: 5, health: 9, literacy: 4 },
          addFlags: ['arc_re_dumped'],
          scheduleEvent: {
            eventId: 'arc_realestate_s3_climax',
            arcId: 'arc_realestate',
            delayYears: 3,
            windowYears: 3,
          },
          outcomeText: '눈물을 머금고 급매로 정리해 더 큰 사고는 막았지만 계좌에 큰 상처가 남았습니다.',
        }),
      },
    ],
  },
  {
    id: 'arc_realestate_s3_climax',
    category: 'market',
    minAge: 33,
    maxAge: 56,
    priority: 10,
    isScheduledOnly: true,
    title: '새 아파트 준공 입주와 보증금 정산의 날',
    description:
      '길었던 재건축과 전세 시장의 겨울이 끝나고 최종 정산 시점이 돌아왔습니다. 그동안 버텨 온 방식이 자산표에 고스란히 찍힙니다.',
    condition: (state) => state.flags.includes('arc_realestate_active'),
    choices: [
      {
        id: 'arc_re_move_in_harvest',
        label: '준공 단지에 입주하거나 시세 차익을 자산으로 굳히기',
        detail: '고비를 넘겼다면 큰 자산 도약을, 역전세에 꺾였다면 쓰라린 정산을 맞습니다.',
        effect: (state, market, ctx) => {
          const dumped = state.flags.includes('arc_re_dumped');
          const held = state.flags.includes('arc_re_held') && !state.flags.includes('arc_re_reverse_hit');
          if (dumped && ctx?.forceOutcome !== 'success') {
            return {
              cashDeltaMan: -Math.min(state.cashMan, 500),
              statsDelta: { career: 3, happiness: -4, literacy: 5 },
              addFlags: ['arc_realestate_fail'],
              removeFlags: ['arc_realestate_active'],
              outcomeText: '급매로 넘긴 단지가 새 아파트로 올라가는 모습을 보며 자금 계획의 중요성을 새겼습니다.',
            };
          }
          const prob =
            (held ? 0.72 : 0.28) +
            (market.housingPct >= 3 ? 0.1 : market.housingPct <= -4 ? -0.14 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_realestate_s3_climax',
            choiceId: 'arc_re_move_in_harvest',
            successProb: prob,
            ctx,
            preview: held
              ? {
                  windfallCashMan: 6400,
                  statsDelta: { career: 7, happiness: 5, literacy: 1, health: -2 },
                  addFlags: ['arc_realestate_success'],
                  removeFlags: ['arc_realestate_active'],
                }
              : {
                  cashDeltaMan: -700,
                  debtDeltaMan: 900,
                  statsDelta: { career: 4, happiness: -5, literacy: 4 },
                  addFlags: ['arc_realestate_fail'],
                  removeFlags: ['arc_realestate_active'],
                },
            success: {
              windfallCashMan: 8400,
              statsDelta: { career: 8, happiness: 9, health: 2, literacy: 3 },
              addFlags: ['arc_realestate_success', 'bought_home'],
              removeFlags: ['arc_realestate_active'],
              milestoneTag: '재건축 준공 자산 도약',
              outcomeText: '분담금의 겨울을 끝까지 견딘 대가로 새 아파트 입주와 큰 시세 차익을 손에 쥐었습니다.',
            },
            failure: {
              cashDeltaMan: -2400,
              debtDeltaMan: 2600,
              statsDelta: { happiness: -9, health: -5, literacy: 4 },
              addFlags: ['arc_realestate_fail'],
              removeFlags: ['arc_realestate_active'],
              milestoneTag: '역전세 보증금 손실 정산',
              outcomeText: '역전세 반환 차액과 지연 비용이 눈덩이가 되어 계좌 상당 부분을 비우고 정리했습니다.',
            },
          });
        },
      },
      {
        id: 'arc_re_sell_before_keys',
        label: (state) =>
          state.mortgageDebtMan + state.otherDebtMan > 0
            ? '입주 직전 매도해 현금과 부채를 한 번에 정리하기'
            : '입주 직전 매도해 시세 차익을 현금으로 확정하기',
        detail: '변동성 노출을 끝내고 확정 정산합니다.',
        effect: (state, _market, ctx) => {
          const hasDebt = state.mortgageDebtMan + state.otherDebtMan > 0;
          const cleanWin =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_re_held') &&
              !state.flags.includes('arc_re_dumped') &&
              !state.flags.includes('arc_re_reverse_hit'));
          return cleanWin
            ? {
                windfallCashMan: 5600,
                statsDelta: { literacy: 12, happiness: 4, health: 3 },
                addFlags: ['arc_realestate_success'],
                removeFlags: ['arc_realestate_active'],
                milestoneTag: '재건축 입주권 매도 차익',
                outcomeText: hasDebt
                  ? '입주 전 깔끔하게 차익을 실현해 대출을 줄이고 금융자산 여력을 키웠습니다.'
                  : '입주 전 깔끔하게 차익을 실현해 금융자산 여력을 넉넉히 키웠습니다.',
              }
            : {
                cashDeltaMan: -Math.min(state.cashMan, 1000),
                debtDeltaMan: 700,
                statsDelta: { happiness: -2, health: 1, literacy: 10 },
                addFlags: ['arc_realestate_fail'],
                removeFlags: ['arc_realestate_active'],
                outcomeText: hasDebt
                  ? '손실을 확정 짓고 얽혀 있던 보증금과 대출 문제를 겨우 매듭지었습니다.'
                  : '손실을 확정 짓고 얽혀 있던 보증금 정산 문제를 겨우 매듭지었습니다.',
              };
        },
      },
      {
        id: 'arc_re_reset_rent',
        label: '부동산 레버리지를 완전히 접고 임대 주거로 복귀하기',
        detail: '더 이상의 이자 압박을 끊고 다시 현금흐름을 세웁니다.',
        effect: (state, _market, ctx) => {
          const salvage =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_re_held') &&
              !state.flags.includes('arc_re_reverse_hit'));
          return {
            ...(salvage ? { windfallCashMan: 2800 } : { cashDeltaMan: -Math.min(state.cashMan, 700) }),
            statsDelta: { health: 12, happiness: salvage ? 11 : 5, literacy: 3 },
            addFlags: [salvage ? 'arc_realestate_success' : 'arc_realestate_fail'],
            removeFlags: ['arc_realestate_active'],
            outcomeText: salvage
              ? '적당한 선에서 차익을 남기고 가벼운 주거 형태로 돌아와 여유를 찾았습니다.'
              : '역전세와 대출의 쓴맛을 본 뒤 무리한 부동산 승부를 영구히 접었습니다.',
          };
        },
      },
    ],
  },

  // =========================================================================
  // ARC 3: 해외 커리어와 글로벌 이주 (arc_global) - 4 Stages
  // =========================================================================
  {
    id: 'arc_global_s1_offer',
    category: 'career',
    minAge: 25,
    maxAge: 36,
    priority: 62,
    selectionWeight: 0.78,
    title: '해외 현지 법인 이직과 글로벌 파견 기회',
    description:
      '북미와 싱가포르 등 해외 거점 법인에서 경력직 채용과 장기 파견 제안이 왔습니다. 높은 달러 연봉이 매력적이지만 낯선 땅의 물가와 비자가 장벽입니다.',
    condition: (state) =>
      state.career !== 'student' &&
      state.activeArcIds.length < 2 &&
      !state.activeArcIds.includes('arc_global'),
    choices: [
      {
        id: 'arc_global_local_hire',
        label: '외국계 해외 현지 법인 정규직으로 직접 이주하기',
        detail: '초기 정착비 부담은 크지만 달러 연봉 천장이 크게 열립니다.',
        effect: {
          cashDeltaMan: -1600,
          incomeMultiplier: 1.16,
          statsDelta: { career: 8, health: -4, happiness: 2 },
          addFlags: ['arc_global_active', 'arc_global_local'],
          startArcId: 'arc_global',
          scheduleEvent: {
            eventId: 'arc_global_s2_visa',
            arcId: 'arc_global',
            delayYears: 3,
            windowYears: 3,
          },
          milestoneTag: '해외 현지 이직 출국',
          outcomeText: '이민 가방 두 개를 들고 출국했습니다. 언어와 물가가 낯설지만 급여 단위가 달라졌습니다.',
        },
      },
      {
        id: 'arc_global_expat_dispatch',
        label: '국내 본사 소속 해외 파견으로 3년 먼저 경험하기',
        detail: '주거 보조를 받으며 안전하게 해외 커리어 서사를 엽니다.',
        effect: {
          cashDeltaMan: -700,
          incomeMultiplier: 1.09,
          statsDelta: { career: 6, literacy: 4, health: -2 },
          addFlags: ['arc_global_active', 'arc_global_expat'],
          startArcId: 'arc_global',
          scheduleEvent: {
            eventId: 'arc_global_s2_visa',
            arcId: 'arc_global',
            delayYears: 3,
            windowYears: 3,
          },
          milestoneTag: '해외 법인 장기 파견',
          outcomeText: '회사 지원을 받으며 해외 법인에 자리를 잡아 글로벌 실무와 저축을 시작했습니다.',
        },
      },
      {
        id: 'arc_global_decline',
        label: '가족과 한국 생활 기반을 지키기 위해 제안을 고사하기',
        detail: '해외 연작을 열지 않고 국내 커리어와 일상을 유지합니다.',
        effect: {
          statsDelta: { happiness: 6, health: 5 },
          outcomeText: '낯선 해외 생활의 외로움 대신 익숙한 가족과 국내 기반을 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_global_s2_visa',
    category: 'career',
    minAge: 27,
    maxAge: 43,
    priority: 10,
    isScheduledOnly: true,
    title: '해외 비자 갱신과 높은 현지 물가의 벽',
    description:
      '해외 생활 3년 차가 되자 비자 연장 심사와 치솟는 현지 월세, 높은 세율이 현실로 다가옵니다. 현지 정착에 승부를 걸지 고민됩니다.',
    condition: (state) => state.flags.includes('arc_global_active'),
    choices: [
      {
        id: 'arc_global_push_pr',
        label: '변호사 비용을 들여 영주권과 장기 체류 비자 추진하기',
        detail: '통과하면 해외 정착의 길이 열리지만 심사 탈락 위험도 있습니다.',
        effect: (state, _market, ctx) => {
          const prob =
            0.46 +
            (state.stats.career - 55) * 0.008 +
            (state.flags.includes('arc_global_local') ? 0.08 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_global_s2_visa',
            choiceId: 'arc_global_push_pr',
            successProb: prob,
            ctx,
            preview: {
              cashDeltaMan: -1100,
              statsDelta: { career: 6, literacy: 4, health: -2 },
              scheduleEvent: {
                eventId: 'arc_global_s3_roots',
                arcId: 'arc_global',
                delayYears: 4,
                windowYears: 3,
              },
            },
            success: {
              cashDeltaMan: -1100,
              statsDelta: { career: 6, happiness: 5, literacy: 4 },
              addFlags: ['arc_global_visa_ok'],
              scheduleEvent: {
                eventId: 'arc_global_s3_roots',
                arcId: 'arc_global',
                delayYears: 4,
                windowYears: 3,
              },
              outcomeText: '긴 서류 심사 끝에 장기 체류 비자를 승인받아 현지 정착 발판을 굳혔습니다.',
            },
            failure: {
              cashDeltaMan: -1700,
              statsDelta: { happiness: -6, health: -4, career: 2 },
              addFlags: ['arc_global_visa_fail'],
              scheduleEvent: {
                eventId: 'arc_global_s3_roots',
                arcId: 'arc_global',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '이민 정책 강화로 비자 연장이 거절되며 비용만 쓰고 귀국을 고민하게 되었습니다.',
            },
          });
        },
      },
      {
        id: 'arc_global_frugal_fx',
        label: '외곽 소형 숙소로 옮겨 생활비를 줄이고 달러 자산 모으기',
        detail: '체력을 아껴 버티면 높은 저축률을 확보합니다.',
        effect: (state, market, ctx) => {
          const endured =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.stats.health >= 50);
          if (!endured) {
            return {
              cashDeltaMan: -700,
              statsDelta: { health: -7, happiness: -6 },
              addFlags: ['arc_global_visa_fail'],
              scheduleEvent: {
                eventId: 'arc_global_s3_roots',
                arcId: 'arc_global',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '무리한 절약과 긴 통근 끝에 건강이 흔들려 현지 생활을 이어가기 버거워졌습니다.',
            };
          }
          const investEff = resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 1000,
            minBufferMan: 600,
            statsDelta: { literacy: 6, health: -4, happiness: -2 },
            addFlags: ['arc_global_visa_ok', 'us_stock_believer'],
            successText:
              market.year < 2005
                ? '현지 주거비를 크게 아껴 외화 저축과 글로벌 자산 비중을 차곡차곡 늘렸습니다.'
                : '현지 주거비를 크게 아껴 달러와 미국 주식 적립 비중을 차곡차곡 늘렸습니다.',
            thinCashText:
              market.year < 2005
                ? '초기 정착 여력이 빠듯했지만 외곽 숙소로 생활비를 줄여 비자 유지와 소액 외화 적립을 이어 갔습니다.'
                : '초기 정착 여력이 빠듯했지만 외곽 숙소로 생활비를 줄여 비자 유지와 소액 달러 적립을 이어 갔습니다.',
          });
          return {
            ...investEff,
            addFlags: ['arc_global_visa_ok', 'us_stock_believer'],
            livingCostDeltaMan: -140,
            scheduleEvent: {
              eventId: 'arc_global_s3_roots',
              arcId: 'arc_global',
              delayYears: 4,
              windowYears: 3,
            },
          };
        },
      },
      {
        id: 'arc_global_homesick',
        label: '고립감과 높은 세금에 지쳐 한국 복귀 가능성 타진하기',
        detail: '정신 건강을 챙기며 귀국 쪽으로 마음을 기울입니다.',
        effect: {
          statsDelta: { happiness: 8, health: 7, career: -1 },
          addFlags: ['arc_global_visa_fail'],
          scheduleEvent: {
            eventId: 'arc_global_s3_roots',
            arcId: 'arc_global',
            delayYears: 3,
            windowYears: 3,
          },
          outcomeText: '연봉 숫자보다 가족과 말이 통하는 일상이 더 그리워지기 시작했습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_global_s3_roots',
    category: 'career',
    minAge: 30,
    maxAge: 50,
    priority: 10,
    isScheduledOnly: true,
    title: '해외 장기 정착과 한국 역이민 사이의 결정',
    description:
      '해외에서 보낸 시간이 7년에 가까워졌습니다. 현지에서 뿌리를 내릴지, 한국으로 돌아와 경력을 다시 이을지 결정할 시점입니다.',
    condition: (state) => state.flags.includes('arc_global_active'),
    choices: [
      {
        id: 'arc_global_settle_abroad',
        label: '현지 경력과 달러 연금 계좌를 굳혀 해외 정착 완성하기',
        detail: '비자와 실적이 받쳐 주면 큰 보상, 아니면 현지 감원 역풍을 맞습니다.',
        effect: (state, _market, ctx) => {
          const stable =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_global_visa_ok') &&
              !state.flags.includes('arc_global_visa_fail'));
          return stable
            ? {
                incomeMultiplier: 1.14,
                statsDelta: { literacy: 10, career: 4, happiness: 2 },
                addFlags: ['arc_global_settled'],
                scheduleEvent: {
                  eventId: 'arc_global_s4_verdict',
                  arcId: 'arc_global',
                  delayYears: 4,
                  windowYears: 3,
                },
                milestoneTag: '해외 현지 장기 정착',
                outcomeText: '현지 시니어 직급으로 올라서며 달러 연봉과 글로벌 복리 엔진이 본격 작동합니다.',
              }
            : {
                cashDeltaMan: -1400,
                incomeMultiplier: 0.86,
                statsDelta: { literacy: 5, happiness: -5, health: -4 },
                addFlags: ['arc_global_returning'],
                scheduleEvent: {
                  eventId: 'arc_global_s4_verdict',
                  arcId: 'arc_global',
                  delayYears: 3,
                  windowYears: 3,
                },
                outcomeText: '비자 문제와 현지 구조조정이 겹치면서 아쉽게 짐을 싸 귀국길에 올랐습니다.',
              };
        },
      },
      {
        id: 'arc_global_return_korea',
        label: '해외 경력을 정리하고 한국으로 역이민해 다시 자리 잡기',
        detail: '귀국 이사 비용과 국내 재적응 구간을 감수합니다.',
        effect: {
          cashDeltaMan: -1100,
          incomeMultiplier: 0.91,
          statsDelta: { happiness: 10, health: 9, career: -2 },
          addFlags: ['arc_global_returning'],
          scheduleEvent: {
            eventId: 'arc_global_s4_verdict',
            arcId: 'arc_global',
            delayYears: 3,
            windowYears: 3,
          },
          milestoneTag: '해외 경력 마치고 역이민',
          outcomeText: '그동안 쌓은 해외 경험을 안고 한국으로 돌아왔습니다. 국내 조직에 다시 맞춰야 합니다.',
        },
      },
      {
        id: 'arc_global_straddle_both',
        label: '한국 가족 지원과 해외 근무를 병행하며 양쪽 다 잡기',
        detail: '이중 지출이 크고 운과 체력에 따라 성패가 갈립니다.',
        effect: (state, _market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'arc_global_s3_roots',
            choiceId: 'arc_global_straddle_both',
            successProb: state.stats.health >= 55 && state.flags.includes('arc_global_visa_ok') ? 0.58 : 0.3,
            ctx,
            preview: {
              cashDeltaMan: -900,
              livingCostDeltaMan: 200,
              statsDelta: { career: 9, literacy: 2, health: -4 },
              scheduleEvent: {
                eventId: 'arc_global_s4_verdict',
                arcId: 'arc_global',
                delayYears: 3,
                windowYears: 3,
              },
            },
            success: {
              cashDeltaMan: -700,
              incomeMultiplier: 1.12,
              statsDelta: { career: 11, literacy: 3, happiness: 2, health: -3 },
              addFlags: ['arc_global_settled'],
              scheduleEvent: {
                eventId: 'arc_global_s4_verdict',
                arcId: 'arc_global',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '두 나라를 오가는 바쁜 일정 속에서도 글로벌 직급과 자산 기반을 지켜냈습니다.',
            },
            failure: {
              cashDeltaMan: -1600,
              livingCostDeltaMan: 250,
              statsDelta: { health: -6, happiness: -5 },
              addFlags: ['arc_global_returning'],
              scheduleEvent: {
                eventId: 'arc_global_s4_verdict',
                arcId: 'arc_global',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '양쪽 생활비와 항공비만 크게 나가고 피로가 쌓여 귀국을 결정했습니다.',
            },
          }),
      },
    ],
  },
  {
    id: 'arc_global_s4_verdict',
    category: 'career',
    minAge: 34,
    maxAge: 58,
    priority: 10,
    isScheduledOnly: true,
    title: '국경을 넘은 커리어의 결산',
    description:
      '해외 근무와 이주의 긴 여정이 한 단락을 맺었습니다. 그동안 쌓인 통화 분산 자산과 경력을 은퇴 설계에 연결합니다.',
    condition: (state) => state.flags.includes('arc_global_active'),
    choices: [
      {
        id: 'arc_global_finalize_dollar',
        label: '달러 자산과 글로벌 연금을 장기 복리 축으로 확정하기',
        detail: '해외 정착에 성공했다면 큰 보상을, 역이민했다면 재출발을 정리합니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_global_settled') &&
              !state.flags.includes('arc_global_returning'));
          return won
            ? {
                windfallCashMan: 4500,
                cashDeltaMan: -4500,
                usStockDeltaMan: 4500,
                statsDelta: { literacy: 7, happiness: 4, career: 3 },
                addFlags: ['arc_global_success', 'us_stock_believer'],
                removeFlags: ['arc_global_active'],
                milestoneTag: '글로벌 달러 복리 정착',
                outcomeText: '해외 연금과 달러 자산을 안정적으로 굴리며 국경을 넘은 자산가가 되었습니다.',
              }
            : {
                cashDeltaMan: -500,
                incomeDeltaMan: 350,
                statsDelta: { literacy: 5, happiness: 2 },
                addFlags: ['arc_global_fail'],
                removeFlags: ['arc_global_active'],
                milestoneTag: '역이민 후 한국 재정착',
                outcomeText: '해외 정착은 접었지만 낯선 곳에서 버틴 경험을 밑천 삼아 한국에서 다시 쌓아 갑니다.',
              };
        },
      },
      {
        id: 'arc_global_rebuild_home',
        label: '한국 인맥과 국내 일터를 중심으로 안정적인 노후 짜기',
        detail: '마음의 안정과 국내 기반을 다시 세웁니다.',
        effect: {
          incomeDeltaMan: 550,
          statsDelta: { happiness: 10, health: 8, career: 3 },
          addFlags: ['arc_global_fail'],
          removeFlags: ['arc_global_active'],
          outcomeText: '먼 길을 돌아온 끝에 내 가족과 언어가 있는 한국에서 단단한 일상을 다시 꾸렸습니다.',
        },
      },
      {
        id: 'arc_global_bridge_both',
        label: '국내외 협업 경험을 살려 글로벌 자문 커리어 이어가기',
        detail: '정착 기반과 금융 감각에 따라 성과가 갈립니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_global_settled') &&
              state.stats.literacy >= 58);
          return won
            ? {
                windfallCashMan: 2800,
                incomeDeltaMan: 700,
                statsDelta: { career: 8, literacy: 6, happiness: 4 },
                addFlags: ['arc_global_success'],
                removeFlags: ['arc_global_active'],
                outcomeText: '해외 경력과 통화 분산 감각이 맞물려 은퇴 전까지 든든한 자산 축이 되었습니다.',
              }
            : {
                incomeDeltaMan: 450,
                statsDelta: { career: 6, health: 4, happiness: 3 },
                addFlags: ['arc_global_fail'],
                removeFlags: ['arc_global_active'],
                outcomeText: '국내 시장에 다시 눈높이를 맞추느라 몇 해가 걸렸지만 차분히 일상을 회복했습니다.',
              };
        },
      },
    ],
  },

  // =========================================================================
  // ARC 4: 사내 라인과 임원 검증 (arc_corporate) - 4 Stages
  // =========================================================================
  {
    id: 'arc_corporate_s1_faction',
    category: 'career',
    minAge: 28,
    maxAge: 40,
    priority: 67,
    title: '핵심 전략 프로젝트와 사내 라인 선택',
    description:
      '회사에서 차기 경영진 후보를 키우는 핵심 신사업 본부가 꾸려졌습니다. 야근과 정치적 위험이 따르지만 임원 트랙의 관문입니다.',
    condition: (state) =>
      (state.career === 'conglomerate' || state.career === 'tech_it' || state.career === 'sme_office') &&
      state.activeArcIds.length < 2 &&
      !state.activeArcIds.includes('arc_corporate'),
    choices: [
      {
        id: 'arc_corp_join_line',
        label: '유력 임원 직속 신사업 태스크포스에 합류하기',
        detail: '승진 속도가 빨라지지만 라인이 흔들리면 함께 밀려날 위험이 있습니다.',
        effect: {
          incomeDeltaMan: 350,
          statsDelta: { career: 11, health: -5, happiness: -2 },
          addFlags: ['arc_corporate_active', 'arc_corp_line'],
          startArcId: 'arc_corporate',
          scheduleEvent: {
            eventId: 'arc_corporate_s2_reorg',
            arcId: 'arc_corporate',
            delayYears: 4,
            windowYears: 3,
          },
          milestoneTag: '핵심 임원 라인 합류',
          outcomeText: '밤낮없는 핵심 본부에 합류해 경영진과 가장 가까운 자리에서 실적을 쌓기 시작했습니다.',
        },
      },
      {
        id: 'arc_corp_revenue_unit',
        label: '줄 서기 대신 매출 숫자가 명확한 주력 사업부 맡기',
        detail: '정치 위험은 덜하지만 매 분기 실적 압박이 거셉니다.',
        effect: {
          statsDelta: { career: 5, literacy: 5, health: -2, happiness: 0 },
          addFlags: ['arc_corporate_active', 'arc_corp_merit'],
          startArcId: 'arc_corporate',
          scheduleEvent: {
            eventId: 'arc_corporate_s2_reorg',
            arcId: 'arc_corporate',
            delayYears: 4,
            windowYears: 3,
          },
          milestoneTag: '주력 사업부 승진 도전',
          outcomeText: '사내 정치보다 숫자로 말하겠다며 가장 치열한 매출 부서에 자원했습니다.',
        },
      },
      {
        id: 'arc_corp_stay_quiet',
        label: '임원 경쟁에서 빠져 정시 퇴근과 가정 지키기',
        detail: '임원 연작에 들어가지 않고 체력과 행복을 우선합니다.',
        effect: {
          statsDelta: { health: 8, happiness: 8 },
          outcomeText: '별을 다는 자리보다 오래 건강하게 다닐 수 있는 실무 자리를 택했습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_corporate_s2_reorg',
    category: 'career',
    minAge: 34,
    maxAge: 47,
    priority: 10,
    isScheduledOnly: true,
    title: '대규모 조직개편과 임원 후보 1차 검증',
    description:
      '대표이사 교체와 함께 대대적인 조직개편이 발표되었습니다. 어떤 사람은 본부장으로 발탁되고 어떤 사람은 한직이나 희망퇴직 대상에 오릅니다.',
    condition: (state) => state.flags.includes('arc_corporate_active'),
    choices: [
      {
        id: 'arc_corp_bet_sponsor',
        label: '함께 일해 온 임원 라인과 새 핵심 본부로 이동하기',
        detail: '라인이 살아남으면 크게 도약하지만 밀려나면 같이 타격을 입습니다.',
        effect: (state, _market, ctx) => {
          const prob =
            0.5 +
            (state.stats.career - 56) * 0.008 +
            (state.flags.includes('arc_corp_line') ? 0.08 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_corporate_s2_reorg',
            choiceId: 'arc_corp_bet_sponsor',
            successProb: prob,
            ctx,
            preview: {
              windfallCashMan: 400,
              incomeMultiplier: 1.12,
              statsDelta: { career: 8, happiness: 2, health: -3 },
              scheduleEvent: {
                eventId: 'arc_corporate_s3_vetting',
                arcId: 'arc_corporate',
                delayYears: 4,
                windowYears: 3,
              },
            },
            success: {
              windfallCashMan: 500,
              incomeMultiplier: 1.15,
              statsDelta: { career: 8, happiness: 3, health: -3 },
              addFlags: ['arc_corp_shortlist'],
              scheduleEvent: {
                eventId: 'arc_corporate_s3_vetting',
                arcId: 'arc_corporate',
                delayYears: 4,
                windowYears: 3,
              },
              outcomeText: '새 체제에서도 본부가 핵심으로 남으며 성과급과 함께 임원 후보 명단에 이름을 올렸습니다.',
            },
            failure: {
              incomeMultiplier: 0.9,
              statsDelta: { happiness: -7, health: -4, career: -2 },
              addFlags: ['arc_corp_sidelined'],
              scheduleEvent: {
                eventId: 'arc_corporate_s3_vetting',
                arcId: 'arc_corporate',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '밀어 주던 임원이 자리에서 물러나면서 조직개편 뒤 비핵심 보직으로 밀려났습니다.',
            },
          });
        },
      },
      {
        id: 'arc_corp_prove_merit',
        label: '라인과 무관하게 분기 매출과 원가 절감 실적으로 승부하기',
        detail: '소득 역량이 높으면 임원 후보에 오르지만 부족하면 평가에서 밀립니다.',
        effect: (state, _market, ctx) => {
          const strong =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.stats.career >= 58);
          return strong
            ? {
                incomeMultiplier: 1.09,
                statsDelta: { career: 6, literacy: 4, health: -3 },
                addFlags: ['arc_corp_shortlist'],
                scheduleEvent: {
                  eventId: 'arc_corporate_s3_vetting',
                  arcId: 'arc_corporate',
                  delayYears: 4,
                  windowYears: 3,
                },
                outcomeText: '누가 경영을 맡아도 부정할 수 없는 숫자를 만들어 1차 검증을 통과했습니다.',
              }
            : {
                incomeMultiplier: 0.94,
                statsDelta: { career: 2, happiness: -4, health: -2 },
                addFlags: ['arc_corp_sidelined'],
                scheduleEvent: {
                  eventId: 'arc_corporate_s3_vetting',
                  arcId: 'arc_corporate',
                  delayYears: 3,
                  windowYears: 3,
                },
                outcomeText: '실적이 기대치에 조금 못 미치며 차기 후보군에서 한 발 뒤로 밀렸습니다.',
              };
        },
      },
      {
        id: 'arc_corp_prep_planb',
        label: '사내 정치 피로감을 느끼고 외부 이직과 독립 대비 시작하기',
        detail: '임원 가능성과 승진 속도는 낮아지지만 중년 이후 생존 준비를 미리 합니다.',
        effect: {
          incomeMultiplier: 0.96,
          statsDelta: { literacy: 5, health: 4, happiness: 3 },
          addFlags: ['arc_corp_sidelined'],
          scheduleEvent: {
            eventId: 'arc_corporate_s3_vetting',
            arcId: 'arc_corporate',
            delayYears: 3,
            windowYears: 3,
          },
          outcomeText: '회사에 모든 걸 걸지 않기로 마음을 정하고 밖에서도 통할 역량을 다듬기 시작했습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_corporate_s3_vetting',
    category: 'career',
    minAge: 38,
    maxAge: 52,
    priority: 10,
    isScheduledOnly: true,
    title: (state) =>
      state.age < 40
        ? '임원 최종 등용과 조기 희망퇴직 권고'
        : state.age < 50
          ? '임원 최종 등용과 마흔의 희망퇴직 권고'
          : '임원 최종 등용과 50대 희망퇴직 권고',
    description:
      '연말 인사 발표를 앞두고 인사팀 면담 자리에 불려 갔습니다. 임원 승진 계약서와 희망퇴직 안내서가 같은 시기에 돌고 있습니다.',
    condition: (state) => state.flags.includes('arc_corporate_active'),
    choices: [
      {
        id: 'arc_corp_final_push',
        label: '체력과 주말을 걸고 최종 임원 심사 문턱 돌파하기',
        detail: '1차 후보에 올랐다면 가능성이 높지만, 탈락 시 퇴직 압박이 커집니다.',
        effect: (state, _market, ctx) => {
          const shortlisted =
            state.flags.includes('arc_corp_shortlist') && !state.flags.includes('arc_corp_sidelined');
          const prob = (shortlisted ? 0.68 : 0.28) + (state.stats.career >= 68 ? 0.1 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_corporate_s3_vetting',
            choiceId: 'arc_corp_final_push',
            successProb: prob,
            ctx,
            preview: {
              incomeMultiplier: 1.22,
              statsDelta: { career: 8, health: -6 },
              scheduleEvent: {
                eventId: 'arc_corporate_s4_landing',
                arcId: 'arc_corporate',
                delayYears: 4,
                windowYears: 3,
              },
            },
            success: {
              setCareerTitle: '기업 임원',
              incomeMultiplier: 1.28,
              statsDelta: { career: 9, health: -7, happiness: 4 },
              addFlags: ['arc_corp_promoted'],
              scheduleEvent: {
                eventId: 'arc_corporate_s4_landing',
                arcId: 'arc_corporate',
                delayYears: 4,
                windowYears: 3,
              },
              milestoneTag: '임원 최종 승진',
              outcomeText: '치열한 경쟁을 뚫고 임원 명함을 받았습니다. 보상도 책임도 두 배가 되었습니다.',
            },
            failure: {
              setCareer: 'freelancer',
              setCareerTitle: '희망퇴직 전환 준비자',
              windfallCashMan: 2600,
              incomeMultiplier: 0.72,
              statsDelta: { happiness: -7, health: -3, career: -2 },
              addFlags: ['arc_corp_laid_off'],
              scheduleEvent: {
                eventId: 'arc_corporate_s4_landing',
                arcId: 'arc_corporate',
                delayYears: 3,
                windowYears: 3,
              },
              milestoneTag:
                state.age < 40 ? '조기 희망퇴직' : state.age < 50 ? '마흔의 희망퇴직' : '50대 희망퇴직',
              outcomeText: '최종 명단에서 고배를 마시고 권고 퇴직 위로금을 받으며 회사를 나왔습니다.',
            },
          });
        },
      },
      {
        id: 'arc_corp_voluntary_exit',
        label: (state) =>
          state.age < 40
            ? '희망퇴직 위로금을 챙겨 일찍 새 생계 판 짜기'
            : state.age < 50
              ? '희망퇴직 위로금을 챙겨 마흔에 새 생계 판 짜기'
              : '희망퇴직 위로금을 챙겨 50대에 새 생계 판 짜기',
        detail: '위로금을 확보하지만 연봉이 크게 줄어 재설계가 필요합니다.',
        effect: {
          setCareer: 'freelancer',
          setCareerTitle: '독립 재취업 준비자',
          windfallCashMan: 2700,
          incomeMultiplier: 0.7,
          statsDelta: { health: 5, happiness: 1, literacy: 3 },
          addFlags: ['arc_corp_laid_off'],
          scheduleEvent: {
            eventId: 'arc_corporate_s4_landing',
            arcId: 'arc_corporate',
            delayYears: 3,
            windowYears: 3,
          },
          milestoneTag: '희망퇴직 선택과 독립',
          outcomeText: '버티다 밀려나기 전에 위로금을 받고 밖에서 새 생계를 짜기로 결단했습니다.',
        },
      },
      {
        id: 'arc_corp_advisor_track',
        label: '임원 경쟁을 내려놓고 실무 부장과 전문위원 자리 협의하기',
        detail: '사내 입지에 따라 안정 잔류와 조기 퇴직이 갈립니다.',
        effect: (state, _market, ctx) => {
          const canStay =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              (state.flags.includes('arc_corp_shortlist') || state.stats.career >= 66));
          return canStay
            ? {
                incomeMultiplier: 1.05,
                statsDelta: { health: 6, happiness: 6, career: 3 },
                addFlags: ['arc_corp_promoted'],
                scheduleEvent: {
                  eventId: 'arc_corporate_s4_landing',
                  arcId: 'arc_corporate',
                  delayYears: 4,
                  windowYears: 3,
                },
                outcomeText: '높은 평가를 발판으로 핵심 전문임원 대우를 받으며 스트레스까지 줄였습니다.',
              }
            : {
                setCareer: 'sme_office',
                setCareerTitle: '중소기업 재취업 부장',
                windfallCashMan: 2000,
                incomeMultiplier: 0.78,
                statsDelta: { health: 3, happiness: -3 },
                addFlags: ['arc_corp_laid_off'],
                scheduleEvent: {
                  eventId: 'arc_corporate_s4_landing',
                  arcId: 'arc_corporate',
                  delayYears: 3,
                  windowYears: 3,
                },
                outcomeText: '남을 자리가 좁아져 위로금을 받고 협력 중소기업으로 자리를 옮겼습니다.',
              };
        },
      },
    ],
  },
  {
    id: 'arc_corporate_s4_landing',
    category: 'career',
    minAge: 42,
    maxAge: 58,
    priority: 10,
    isScheduledOnly: true,
    title: '조직 커리어의 마지막 매듭',
    description:
      '치열했던 승진과 구조조정의 세월이 지나고 이제 은퇴 전 마지막 10년의 일터를 정리합니다.',
    condition: (state) => state.flags.includes('arc_corporate_active'),
    choices: [
      {
        id: 'arc_corp_lock_reward',
        label: '임원 성과 보상과 퇴직금 수령 구조를 확정하기',
        detail: '임원 등용에 성공했다면 큰 보상을, 퇴직했다면 재정착을 마칩니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_corp_promoted') &&
              !state.flags.includes('arc_corp_laid_off'));
          return won
            ? {
                windfallCashMan: 5000,
                statsDelta: { literacy: 8, career: 2, happiness: 2, health: -1 },
                addFlags: ['arc_corporate_success'],
                removeFlags: ['arc_corporate_active'],
                milestoneTag: '임원 보상 정산 완료',
                outcomeText: '조직의 끝까지 올라가 약속된 성과 보상과 퇴직금까지 온전히 거머쥐었습니다.',
              }
            : {
                incomeDeltaMan: 450,
                livingCostDeltaMan: -180,
                statsDelta: { literacy: 7, health: 2, happiness: 1 },
                addFlags: ['arc_corporate_fail'],
                removeFlags: ['arc_corporate_active'],
                milestoneTag: '퇴직 후 생계 재구축',
                outcomeText: '대기업 명함은 내려놓았지만 눈높이를 낮추고 새 일터에서 착실히 버텨냈습니다.',
              };
        },
      },
      {
        id: 'arc_corp_downshift_life',
        label: '고정비를 줄이고 부담 적은 현장 일자리로 오래 버티기',
        detail: '건강을 지키며 60세까지 무리 없이 완주합니다.',
        effect: {
          livingCostDeltaMan: -350,
          incomeDeltaMan: 380,
          statsDelta: { health: 12, happiness: 12, literacy: 3, career: -1 },
          addFlags: ['arc_corporate_fail'],
          removeFlags: ['arc_corporate_active'],
          outcomeText: '화려한 직함 대신 매달 꼬박꼬박 들어오는 소박한 급여와 평온한 저녁을 찾았습니다.',
        },
      },
      {
        id: 'arc_corp_network_advisory',
        label: '쌓아 온 업계 인맥으로 독립 자문과 계약직 일거리 열기',
        detail: '경력 기반에 따라 임원 완주 또는 생존 전환으로 귀결됩니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.flags.includes('arc_corp_promoted'));
          return won
            ? {
                windfallCashMan: 3400,
                incomeDeltaMan: 900,
                statsDelta: { career: 12, literacy: 4, health: -1, happiness: 2 },
                addFlags: ['arc_corporate_success'],
                removeFlags: ['arc_corporate_active'],
                outcomeText: '임원 경력을 살린 자문 계약이 이어지며 은퇴 직전까지 높은 현금흐름을 유지했습니다.',
              }
            : {
                incomeDeltaMan: 650,
                statsDelta: { career: 10, literacy: 2, health: -1, happiness: 1 },
                addFlags: ['arc_corporate_fail'],
                removeFlags: ['arc_corporate_active'],
                outcomeText: '희망퇴직의 충격을 딛고 예전 거래처 인맥으로 소중한 생계 기반을 다시 세웠습니다.',
              };
        },
      },
    ],
  },

  // =========================================================================
  // ARC 5: 집중 투자와 레버리지의 늪 (arc_leverage) - 4 Stages
  // =========================================================================
  {
    id: 'arc_leverage_s1_temptation',
    category: 'market',
    minAge: 24,
    maxAge: 38,
    priority: 60,
    title: (_state, market) =>
      market.year < 2011 ? '투자 모임의 집중 베팅 유혹' : '지인 투자방의 집중 베팅과 레버리지 유혹',
    description: (_state, market) =>
      market.year < 2011
        ? '주변 투자 모임에서 한두 종목에 집중 투자해 1년 만에 두 배를 벌었다는 이야기가 쏟아집니다. 천천히 모으는 분산 투자가 답답해집니다.'
        : '주변 투자방에서 레버리지와 집중 투자로 1년 만에 두 배를 벌었다는 인증이 쏟아집니다. 천천히 모으는 분산 투자가 답답해집니다.',
    condition: (state) =>
      state.career !== 'student' &&
      state.activeArcIds.length < 2 &&
      !state.activeArcIds.includes('arc_leverage'),
    choices: [
      {
        id: 'arc_lev_concentrate_bet',
        label: '여유 현금에 대출을 보태 확신 종목에 집중 베팅하기',
        detail: '변동성과 레버리지의 소용돌이 서사에 진입합니다.',
        effect: (state) => {
          const cashIn = Math.min(state.cashMan, 1400);
          return {
            cashDeltaMan: -cashIn,
            debtDeltaMan: 1600,
            highRiskDeltaMan: cashIn + 1600,
            statsDelta: { happiness: 4, career: 5, health: -2, literacy: 0 },
            addFlags: ['arc_leverage_active', 'arc_lev_concentrated', 'margin_addicted'],
            startArcId: 'arc_leverage',
            scheduleEvent: {
              eventId: 'arc_leverage_s2_whipsaw',
              arcId: 'arc_leverage',
              delayYears: 2,
              windowYears: 3,
            },
            milestoneTag: '집중 레버리지 진입',
            outcomeText: '분산 대신 한 방을 노리며 신용 자금을 섞어 집중 매수에 들어갔습니다.',
          };
        },
      },
      {
        id: 'arc_lev_contrarian_wait',
        label: '과열된 분위기를 경계하고 현금을 쥐어 역발상 기회 노리기',
        detail: '시장 과열과 폭락을 거꾸로 타는 역발상 서사를 엽니다.',
        effect: {
          setAllocation: { cashPct: 45, krStockPct: 20, usStockPct: 35, highRiskPct: 0 },
          statsDelta: { literacy: 10, career: 3, happiness: 3, health: 2 },
          addFlags: ['arc_leverage_active', 'arc_lev_contrarian'],
          startArcId: 'arc_leverage',
          scheduleEvent: {
            eventId: 'arc_leverage_s2_whipsaw',
            arcId: 'arc_leverage',
            delayYears: 3,
            windowYears: 3,
          },
          milestoneTag: '역발상 현금 대기',
          outcomeText: '모두가 흥분할 때 오히려 현금 비중을 늘리며 진짜 공포가 올 날을 기다리기 시작했습니다.',
        },
      },
      {
        id: 'arc_lev_ignore_dca',
        label: '남의 수익률은 보지 않고 기존 적립 계획만 지키기',
        detail: '집중 투자 연작에 들어가지 않고 평온함을 유지합니다.',
        effect: {
          statsDelta: { literacy: 5, health: 7, happiness: 6 },
          outcomeText: '화려한 수익 자랑을 닫아 두고 내가 감당할 수 있는 속도로만 계좌를 굴렸습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_leverage_s2_whipsaw',
    category: 'market',
    minAge: 26,
    maxAge: 45,
    priority: 10,
    isScheduledOnly: true,
    title: '초심자의 행운과 첫 반토막의 시험대',
    description:
      '집중 종목과 시장이 몇 달 사이 극단적으로 출렁였습니다. 수익이 났을 때의 자만과 손실이 났을 때의 공포가 한꺼번에 밀려옵니다.',
    condition: (state) => state.flags.includes('arc_leverage_active'),
    choices: [
      {
        id: 'arc_lev_press_bet',
        label: '변동성이 기회라며 비중을 한 번 더 크게 싣기',
        detail: '대박 아니면 반토막이 걸린 고위험 확률 승부수입니다.',
        effect: (state, market, ctx) => {
          const prob =
            0.48 +
            (market.regime === 'expansion' ? 0.14 : market.regime === 'crash' ? -0.14 : 0) +
            (state.stats.literacy >= 64 ? 0.08 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_leverage_s2_whipsaw',
            choiceId: 'arc_lev_press_bet',
            successProb: prob,
            ctx,
            preview: {
              highRiskDeltaMan: 1200,
              debtDeltaMan: 1200,
              statsDelta: { happiness: 2, health: -4 },
              scheduleEvent: {
                eventId: 'arc_leverage_s3_reckoning',
                arcId: 'arc_leverage',
                delayYears: 3,
                windowYears: 3,
              },
            },
            success: {
              windfallCashMan: 2600,
              cashDeltaMan: -2600,
              highRiskDeltaMan: 2600,
              statsDelta: { happiness: 6, health: -3, literacy: 2 },
              addFlags: ['arc_lev_big_gain'],
              scheduleEvent: {
                eventId: 'arc_leverage_s3_reckoning',
                arcId: 'arc_leverage',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '과감한 승부가 상승장과 맞물리며 단기간에 계좌가 크게 불어났습니다.',
            },
            failure: {
              highRiskDeltaMan: -Math.min(state.highRiskMan, 2600),
              debtDeltaMan: 2600,
              statsDelta: { happiness: -8, health: -6, literacy: 2 },
              addFlags: ['arc_lev_halved'],
              scheduleEvent: {
                eventId: 'arc_leverage_s3_reckoning',
                arcId: 'arc_leverage',
                delayYears: 2,
                windowYears: 3,
              },
              outcomeText: '추격 매수 직후 급락이 덮쳐 평가금이 반토막 나고 대출 이자만 남았습니다.',
            },
          });
        },
      },
      {
        id: 'arc_lev_contrarian_buy',
        label: '공포가 극에 달한 종목을 현금으로만 역발상 분할 매수하기',
        detail: '현금 버퍼와 금융감각이 받쳐 주면 반등을 잡지만, 얇으면 역풍을 맞습니다.',
        effect: (state, market, ctx) => {
          const ready =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              (state.flags.includes('arc_lev_contrarian') ||
                (state.cashMan >= 1200 && state.stats.literacy >= 54)));
          if (!ready) {
            return {
              cashDeltaMan: -Math.min(state.cashMan, 1000),
              debtDeltaMan: 1600,
              statsDelta: { happiness: -6, health: -4, literacy: 3 },
              addFlags: ['arc_lev_halved'],
              scheduleEvent: {
                eventId: 'arc_leverage_s3_reckoning',
                arcId: 'arc_leverage',
                delayYears: 2,
                windowYears: 3,
              },
              outcomeText: '현금 여력 없이 하락장에 뛰어들었다가 추가 하락을 견디지 못하고 흔들렸습니다.',
            };
          }
          const investEff = resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 1600,
            minBufferMan: 600,
            statsDelta: { literacy: 8, happiness: 3 },
            addFlags: ['arc_lev_contrarian_hit', 'crash_buyer'],
            successText: '모두가 던지는 공포 구간에 준비해 둔 현금으로 우량 자산을 싸게 담았습니다.',
            thinCashText: '가용 현금이 넉넉하진 않았지만 무리한 빚 대신 감당할 수 있는 소액만 공포 구간에 나눠 담았습니다.',
          });
          return {
            ...investEff,
            addFlags: ['arc_lev_contrarian_hit', 'crash_buyer'],
            scheduleEvent: {
              eventId: 'arc_leverage_s3_reckoning',
              arcId: 'arc_leverage',
              delayYears: 3,
              windowYears: 3,
            },
          };
        },
      },
      {
        id: 'arc_lev_cut_loss',
        label: '손실을 인정하고 고위험 비중을 절반 이상 덜어내기',
        detail: '큰 상처는 막지만 본전 아쉬움이 남습니다.',
        effect: (state) => {
          const trim = Math.round(state.highRiskMan * 0.55);
          const cashBack = Math.round(trim * 0.72);
          return {
            highRiskDeltaMan: -trim,
            cashDeltaMan: cashBack,
            removeFlags: ['margin_addicted'],
            addFlags: ['arc_lev_scarred'],
            statsDelta: { health: 4, literacy: 5, happiness: -3 },
            scheduleEvent: {
              eventId: 'arc_leverage_s3_reckoning',
              arcId: 'arc_leverage',
              delayYears: 3,
              windowYears: 3,
            },
            outcomeText:
              trim > 0
                ? '아픈 손절을 실행하며 다시는 빚을 섞어 투자하지 않기로 마음을 다잡았습니다.'
                : '고위험 보유 물량이 크지 않아 추가 진입을 멈추고 다시는 빚을 섞어 투자하지 않기로 마음을 다잡았습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'arc_leverage_s3_reckoning',
    category: 'market',
    minAge: 29,
    maxAge: 52,
    priority: 10,
    isScheduledOnly: true,
    title: '본전 심리 물타기와 역발상 익절의 기로',
    description:
      '한 번의 상승과 하락 사이클이 정점에 닿았습니다. 지금 탐욕을 끊고 나올지, 본전을 찾겠다며 한 번 더 들어갈지 결정해야 합니다.',
    condition: (state) => state.flags.includes('arc_leverage_active'),
    choices: [
      {
        id: 'arc_lev_take_contrarian_gain',
        label: '과열 신호를 보고 이익을 확정해 안전자산으로 옮기기',
        detail: '역발상 진입에 성공했다면 큰 수확, 쫓아다녔다면 뒤늦은 손실 정리가 됩니다.',
        effect: (state, _market, ctx) => {
          const mastered =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              (state.flags.includes('arc_lev_contrarian_hit') ||
                (state.flags.includes('arc_lev_big_gain') && state.stats.literacy >= 54)));
          return mastered
            ? {
                windfallCashMan: 6800,
                setAllocation: { cashPct: 35, krStockPct: 20, usStockPct: 45, highRiskPct: 0 },
                removeFlags: ['margin_addicted'],
                addFlags: ['arc_lev_mastered'],
                statsDelta: { literacy: 9, happiness: 8, health: 4 },
                scheduleEvent: {
                  eventId: 'arc_leverage_s4_aftermath',
                  arcId: 'arc_leverage',
                  delayYears: 3,
                  windowYears: 3,
                },
                milestoneTag: '사이클 역발상 익절',
                outcomeText: '남들이 환호할 때 조용히 이익을 현금화하며 한 사이클을 정반대로 건너냈습니다.',
              }
            : {
                cashDeltaMan: -1100,
                removeFlags: ['margin_addicted'],
                addFlags: ['arc_lev_fomo_lost'],
                statsDelta: { happiness: -5, literacy: 4 },
                scheduleEvent: {
                  eventId: 'arc_leverage_s4_aftermath',
                  arcId: 'arc_leverage',
                  delayYears: 3,
                  windowYears: 3,
                },
                outcomeText: '타이밍을 놓친 뒤 뒤늦게 정리하면서 잦은 매매의 비용을 뼈저리게 느꼈습니다.',
              };
        },
      },
      {
        id: 'arc_lev_double_down',
        label: '반등 타이밍을 노려 추가 대출로 비중을 더 싣기',
        detail: '낮은 확률로 대역전하지만 실패하면 10년 치 손실이 남습니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'arc_leverage_s3_reckoning',
            choiceId: 'arc_lev_double_down',
            successProb: market.regime === 'expansion' ? 0.44 : 0.28,
            ctx,
            preview: {
              debtDeltaMan: 2200,
              highRiskDeltaMan: 2000,
              statsDelta: { health: -6, happiness: -2 },
              scheduleEvent: {
                eventId: 'arc_leverage_s4_aftermath',
                arcId: 'arc_leverage',
                delayYears: 2,
                windowYears: 3,
              },
            },
            success: {
              windfallCashMan: 3500,
              highRiskDeltaMan: 2000,
              removeFlags: ['margin_addicted'],
              addFlags: ['arc_lev_mastered'],
              statsDelta: { happiness: 6, health: -4, literacy: 4 },
              scheduleEvent: {
                eventId: 'arc_leverage_s4_aftermath',
                arcId: 'arc_leverage',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '아슬아슬한 반등 구간에서 극적으로 탈출하며 손실을 만회하고 큰 수익을 남겼습니다.',
            },
            failure: {
              cashDeltaMan: -2200,
              debtDeltaMan: 4000,
              statsDelta: { health: -8, happiness: -10, literacy: 2 },
              addFlags: ['arc_lev_fomo_lost'],
              scheduleEvent: {
                eventId: 'arc_leverage_s4_aftermath',
                arcId: 'arc_leverage',
                delayYears: 2,
                windowYears: 3,
              },
              milestoneTag: '추격 매수 물타기 실패',
              outcomeText: '본전 욕심이 화를 불러 계좌와 체력을 동시에 소진하고 깊은 빚을 떠안았습니다.',
            },
          }),
      },
      {
        id: 'arc_lev_accept_scar',
        label: '집중 레버리지 전략을 접고 신용 계좌 영구 해지하기',
        detail: '더 이상의 파국을 막고 원칙으로 복귀합니다.',
        effect: {
          removeFlags: ['margin_addicted'],
          addFlags: ['arc_lev_fomo_lost'],
          statsDelta: { health: 8, literacy: 7, happiness: 3 },
          scheduleEvent: {
            eventId: 'arc_leverage_s4_aftermath',
            arcId: 'arc_leverage',
            delayYears: 3,
            windowYears: 3,
          },
          outcomeText: '남의 수익률을 쫓다 잃은 시간을 받아들이고 신용 약정을 완전히 해지했습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_leverage_s4_aftermath',
    category: 'market',
    minAge: 32,
    maxAge: 58,
    priority: 10,
    isScheduledOnly: true,
    title: '광풍과 폭락을 지난 뒤 계좌에 남은 교훈',
    description:
      '수년간의 극심한 변동성을 지나오며 내 투자 철학이 완전히 굳어졌습니다. 남은 세월의 계좌 운영 기준을 확정합니다.',
    condition: (state) => state.flags.includes('arc_leverage_active'),
    choices: [
      {
        id: 'arc_lev_codify_contrarian',
        label: '과열 때 덜고 공포 때 담는 역발상 원칙을 영구 규칙으로 굳히기',
        detail: '사이클을 이겨 냈다면 역발상 대가로, 흔들렸다면 상처의 기록으로 남습니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_lev_mastered') &&
              !state.flags.includes('arc_lev_fomo_lost'));
          return won
            ? {
                statsDelta: { literacy: 13, career: 6, happiness: 2 },
                addFlags: ['arc_leverage_success'],
                removeFlags: ['arc_leverage_active', 'margin_addicted'],
                milestoneTag: '역발상 사이클 정복',
                outcomeText: '군중의 반대편에 서는 훈련이 몸에 배며 시장을 다루는 눈이 완전히 달라졌습니다.',
              }
            : {
                statsDelta: { literacy: 9, career: 3, happiness: -2 },
                addFlags: ['arc_leverage_fail'],
                removeFlags: ['arc_leverage_active', 'margin_addicted'],
                outcomeText: '추격 매수로 날린 10년의 기억을 가슴에 새기고 다시는 빚을 섞지 않기로 했습니다.',
              };
        },
      },
      {
        id: 'arc_lev_heal_calm',
        label: '시세판 확인을 끊고 일상의 평온함을 되찾기',
        detail: '행복과 건강을 회복하며 소박한 분산으로 돌아옵니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.flags.includes('arc_lev_mastered'));
          return {
            setAllocation: { cashPct: 35, krStockPct: 20, usStockPct: 45, highRiskPct: 0 },
            statsDelta: { health: 13, happiness: 12, literacy: 0 },
            addFlags: [won ? 'arc_leverage_success' : 'arc_leverage_fail'],
            removeFlags: ['arc_leverage_active', 'margin_addicted'],
            outcomeText: won
              ? '역발상 사이클을 잘 마친 뒤 수익률 자랑에서 눈을 떼고 차분한 일상으로 돌아왔습니다.'
              : '수익률 자랑에서 눈을 떼고 나니 비로소 밤에 깊이 잠들 수 있게 되었습니다.',
          };
        },
      },
      {
        id: 'arc_lev_balanced_reset',
        label: '남은 자산을 표준 분산 배분으로 옮겨 장기전 마무리하기',
        detail: '그동안의 성패를 정리하고 안정적인 은퇴 구간으로 진입합니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.flags.includes('arc_lev_mastered'));
          return {
            setAllocation: { cashPct: 25, krStockPct: 20, usStockPct: 50, highRiskPct: 5 },
            livingCostDeltaMan: -200,
            statsDelta: { literacy: 7, career: 4, happiness: 5, health: 4 },
            addFlags: [won ? 'arc_leverage_success' : 'arc_leverage_fail'],
            removeFlags: ['arc_leverage_active', 'margin_addicted'],
            outcomeText: won
              ? '역발상 수익을 분산 자산에 옮겨 담아 은퇴 전까지 흔들리지 않을 방어막을 세웠습니다.'
              : '과열과 폭락의 수업료를 비싸게 치른 뒤 비로소 지수 분산의 가치를 받아들였습니다.',
          };
        },
      },
    ],
  },

  // =========================================================================
  // ARC 6: 가족 돌봄과 보증 갈림길 (arc_family_care) - 3 Stages
  // =========================================================================
  {
    id: 'arc_family_s1_request',
    category: 'life',
    minAge: 33,
    maxAge: 44,
    priority: 72,
    selectionWeight: 1.0,
    title: '부모님 장기 간병과 가족 지원의 무게',
    description:
      '연로하신 부모님이 장기 치료와 돌봄이 필요한 상태가 되셨습니다. 매달 병원비와 간병비, 가족 보증 요청까지 겹쳐 무거운 선택이 놓였습니다.',
    condition: (state) =>
      state.career !== 'student' &&
      state.activeArcIds.length < 2 &&
      !state.activeArcIds.includes('arc_family_care'),
    choices: [
      {
        id: 'arc_fam_structured_plan',
        label: '형제와 비용 분담표와 예산을 세워 체계적으로 돌봄 맡기',
        detail: '고정비는 늘지만 가계와 돌봄의 균형을 잡는 서사가 열립니다.',
        effect: {
          cashDeltaMan: -750,
          livingCostDeltaMan: 180,
          statsDelta: { happiness: 6, literacy: 7, health: -2 },
          addFlags: ['arc_family_active', 'arc_fam_structured'],
          startArcId: 'arc_family_care',
          scheduleEvent: {
            eventId: 'arc_family_s2_strain',
            arcId: 'arc_family_care',
            delayYears: 4,
            windowYears: 3,
          },
          milestoneTag: '부모님 장기 돌봄 시작',
          outcomeText: '감정적으로 떠안기 전에 가족 회의를 열어 매달 감당할 수 있는 분담 선을 정했습니다.',
        },
      },
      {
        id: 'arc_fam_shoulder_alone',
        label: '가족을 우선해 병원비와 채무 보증까지 직접 맡기',
        detail: '효도의 마음은 크지만 내 가계와 노후가 크게 흔들립니다.',
        effect: {
          cashDeltaMan: -1150,
          debtDeltaMan: 1400,
          livingCostDeltaMan: 280,
          statsDelta: { happiness: 13, career: 2, health: -4, literacy: -1 },
          addFlags: ['arc_family_active', 'arc_fam_overburdened'],
          startArcId: 'arc_family_care',
          scheduleEvent: {
            eventId: 'arc_family_s2_strain',
            arcId: 'arc_family_care',
            delayYears: 3,
            windowYears: 3,
          },
          milestoneTag: '가족 돌봄과 보증 부담',
          outcomeText: '가족이 먼저라는 마음으로 혼자 짐을 짊어졌지만 매달 통장이 빠르게 얇아집니다.',
        },
      },
      {
        id: 'arc_fam_strict_limit',
        label: '내 가계 한계를 솔직히 말하고 공적 요양 제도와 소액만 돕기',
        detail: '장기 돌봄 연작에 깊이 묶이지 않고 내 노후 선을 지킵니다.',
        effect: {
          cashDeltaMan: -300,
          statsDelta: { literacy: 5, career: 5, happiness: -3, health: 2 },
          outcomeText: '미안한 마음이 남았지만 나마저 무너지면 안 된다는 기준으로 지원 상한을 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_family_s2_strain',
    category: 'life',
    minAge: 36,
    maxAge: 52,
    priority: 10,
    isScheduledOnly: true,
    title: '길어지는 간병 비용과 커리어 단축 압박',
    description:
      '돌봄이 몇 해째 이어지면서 병원비와 연차 소진이 누적되었습니다. 회사 업무와 가족 돌봄 사이에서 체력과 저축이 동시에 깎여 갑니다.',
    condition: (state) => state.flags.includes('arc_family_active'),
    choices: [
      {
        id: 'arc_fam_use_public_care',
        label: '공적 요양 지원과 가족 순번제를 활용해 본업과 저축 지키기',
        detail: '초기에 체계를 세웠거나 금융감각이 높으면 버텨내지만, 아니면 비용이 새어 나갑니다.',
        effect: (state, _market, ctx) => {
          const balanced =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              (state.flags.includes('arc_fam_structured') || state.stats.literacy >= 56));
          return balanced
            ? {
                cashDeltaMan: -600,
                livingCostDeltaMan: -120,
                statsDelta: { literacy: 7, career: 4, health: 2, happiness: 4 },
                addFlags: ['arc_fam_balanced'],
                scheduleEvent: {
                  eventId: 'arc_family_s3_closure',
                  arcId: 'arc_family_care',
                  delayYears: 4,
                  windowYears: 3,
                },
                outcomeText: '공적 지원 제도와 가족 분담을 꼼꼼히 챙겨 본업과 노후 저축을 함께 지켜냈습니다.',
              }
            : {
                cashDeltaMan: -1300,
                statsDelta: { health: -4, happiness: -1, literacy: 4 },
                addFlags: ['arc_fam_drained'],
                scheduleEvent: {
                  eventId: 'arc_family_s3_closure',
                  arcId: 'arc_family_care',
                  delayYears: 4,
                  windowYears: 3,
                },
                outcomeText: '이미 늘어난 보증과 비용을 막느라 비상금이 바닥나고 체력도 크게 소진되었습니다.',
              };
        },
      },
      {
        id: 'arc_fam_reduce_work',
        label: (state) =>
          state.career === 'retired'
            ? '바깥 일정을 줄이고 직접 돌봄 시간을 늘리기'
            : '승진과 야근을 내려놓고 직접 돌봄 시간을 늘리기',
        detail: '연봉은 줄어들지만 사전 분담과 여유 자금이 있으면 가계 균형도 함께 지킬 수 있습니다.',
        effect: (state, _market, ctx) => {
          const prob =
            0.2 +
            (state.flags.includes('arc_fam_structured') ? 0.16 : 0) +
            (state.cashMan >= 6000 ? 0.08 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_family_s2_strain',
            choiceId: 'arc_fam_reduce_work',
            successProb: prob,
            ctx,
            preview: {
              incomeMultiplier: 0.9,
              statsDelta: { happiness: 8, health: 3, career: -4 },
              scheduleEvent: {
                eventId: 'arc_family_s3_closure',
                arcId: 'arc_family_care',
                delayYears: 4,
                windowYears: 3,
              },
            },
            success: {
              incomeMultiplier: 0.9,
              statsDelta: { happiness: 11, health: 4, career: -3 },
              addFlags: ['arc_fam_balanced'],
              scheduleEvent: {
                eventId: 'arc_family_s3_closure',
                arcId: 'arc_family_care',
                delayYears: 4,
                windowYears: 3,
              },
              outcomeText: '승진은 양보했지만 가족과 시간을 맞추고 지출을 정리해 가계 균형과 부모님 곁을 함께 지켜냈습니다.',
            },
            failure: {
              incomeMultiplier: 0.9,
              statsDelta: { happiness: 8, health: 3, career: -4 },
              addFlags: ['arc_fam_drained'],
              scheduleEvent: {
                eventId: 'arc_family_s3_closure',
                arcId: 'arc_family_care',
                delayYears: 4,
                windowYears: 3,
              },
              outcomeText: '직장 승진 기회는 놓쳤지만 부모님과 마주 앉아 손을 잡아 드린 시간이 남았습니다.',
            },
          });
        },
      },
      {
        id: 'arc_fam_drain_savings',
        label: '모아 둔 노후 자금을 깨서 전문 간병과 가족 빚을 전액 막기',
        detail: '본업과 체력은 지키지만 내 은퇴 계좌가 크게 비어 버립니다.',
        effect: {
          cashDeltaMan: -1800,
          debtDeltaMan: 700,
          statsDelta: { career: 7, health: 5, happiness: 6, literacy: 0 },
          addFlags: ['arc_fam_drained'],
          scheduleEvent: {
            eventId: 'arc_family_s3_closure',
            arcId: 'arc_family_care',
            delayYears: 4,
            windowYears: 3,
          },
          outcomeText: '가족의 급한 불은 모두 껐지만 내 노후를 위해 모아 둔 자산이 크게 줄어들었습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_family_s3_closure',
    category: 'life',
    minAge: 40,
    maxAge: 58,
    priority: 10,
    isScheduledOnly: true,
    title: '긴 돌봄을 마치고 돌아본 내 가계부',
    description:
      '수년간 이어졌던 가족 돌봄과 부양의 시간이 일단락되었습니다. 이제 줄어든 고정비와 남은 자산을 확인하며 내 노후를 정비합니다.',
    condition: (state) => state.flags.includes('arc_family_active'),
    choices: [
      {
        id: 'arc_fam_rebuild_harmony',
        label: '가족과 감사를 나누며 정상화된 가계 저축을 다시 채우기',
        detail: '균형 있게 버텼다면 든든한 기둥으로, 소진됐다면 얇아진 노후로 마무리됩니다.',
        effect: (state, _market, ctx) => {
          const balanced =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_fam_balanced') &&
              !state.flags.includes('arc_fam_drained'));
          return balanced
            ? {
                livingCostDeltaMan: -60,
                statsDelta: { happiness: 10, health: 7, literacy: 1 },
                addFlags: ['arc_family_success'],
                removeFlags: ['arc_family_active'],
                milestoneTag: '가족과 가계 동시 수호',
                outcomeText: '부모님 돌봄도, 내 가계의 기반도 끝까지 무너지지 않고 함께 지켜냈습니다.',
              }
            : {
                livingCostDeltaMan: -60,
                statsDelta: { happiness: 8, health: 5 },
                addFlags: ['arc_family_fail'],
                removeFlags: ['arc_family_active'],
                milestoneTag: '가족 부양 뒤 노후 재정비',
                outcomeText: '가족을 먼저 챙긴 데 후회는 없지만 내 은퇴 통장이 생각보다 많이 얇아졌습니다.',
              };
        },
      },
      {
        id: 'arc_fam_tighten_late',
        label: '얇아진 노후를 직시하고 남은 기간 생활비를 바짝 줄이기',
        detail: '고정비를 낮추고 현실적인 60세 은퇴를 준비합니다.',
        effect: (state, _market, ctx) => {
          const balanced =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_fam_balanced') &&
              !state.flags.includes('arc_fam_drained'));
          return {
            livingCostDeltaMan: -300,
            statsDelta: { literacy: 10, career: 5, health: 2, happiness: 3 },
            addFlags: [balanced ? 'arc_family_success' : 'arc_family_fail'],
            removeFlags: ['arc_family_active'],
            outcomeText: balanced
              ? '돌봄의 고비를 넘긴 뒤 생활비를 바짝 조여 노후 준비까지 안정 궤도에 올려놓았습니다.'
              : '지금부터라도 지출을 바짝 조여 남은 기간 노후 자금을 최대한 채워 넣습니다.',
          };
        },
      },
      {
        id: 'arc_fam_grateful_balance',
        label: '형제와 남은 상속과 정산을 원만히 마무리하고 본업에 집중하기',
        detail: '가계 체력과 분담 여부에 따라 결과가 갈립니다.',
        effect: (state, _market, ctx) => {
          const financial = state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const balanced =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_fam_balanced') &&
              financial >= 10000);
          return {
            livingCostDeltaMan: -180,
            incomeDeltaMan: 420,
            statsDelta: { career: 7, happiness: 6, health: 4, literacy: 3 },
            addFlags: [balanced ? 'arc_family_success' : 'arc_family_fail'],
            removeFlags: ['arc_family_active'],
            outcomeText: balanced
              ? '어려운 시기를 가족 모두가 힘을 모아 건너며 재정과 마음을 함께 지켜냈습니다.'
              : '가족을 지킨 보람을 안고 부족해진 노후 자금을 메울 현실 계획을 세웠습니다.',
          };
        },
      },
    ],
  },

  // =========================================================================
  // ARC 7: 부업과 1인 사업 독립 (arc_side_business) - 4 Stages
  // =========================================================================
  {
    id: 'arc_side_s1_seed',
    category: 'career',
    minAge: 27,
    maxAge: 40,
    priority: 64,
    title: (_state, market) =>
      market.year < 2003
        ? '퇴근 후 부업과 소규모 1인 장사 씨앗'
        : market.year < 2015
          ? '퇴근 후 인터넷 판매와 1인 사업 씨앗'
          : '퇴근 후 스마트스토어와 1인 사업 씨앗',
    description: (_state, market) =>
      market.year < 2003
        ? '월급만으로는 자산 불리기가 더뎌 보입니다. 퇴근 후 통신판매나 전문 강의, 동네 작은 가게로 자기 현금흐름을 만들어 볼지 고민됩니다.'
        : market.year < 2015
          ? '월급만으로는 자산 불리기가 더뎌 보입니다. 퇴근 후 인터넷 판매나 전문 콘텐츠, 작은 매장으로 자기 현금흐름을 만들어 볼지 고민됩니다.'
          : '월급만으로는 자산 불리기가 더뎌 보입니다. 퇴근 후 스마트스토어나 1인 미디어, 작은 매장으로 자기 현금흐름을 만들어 볼지 고민됩니다.',
    condition: (state) =>
      state.career !== 'student' &&
      state.career !== 'startup_founder' &&
      state.activeArcIds.length < 2 &&
      !state.activeArcIds.includes('arc_side_business'),
    choices: [
      {
        id: 'arc_side_lean_start',
        label: '보증금 부담 없이 소자본 1인 부업으로 퇴근 후 시작하기',
        detail: '체력 소모는 크지만 실패 비용을 낮춘 채 1인 사업 서사를 엽니다.',
        effect: {
          cashDeltaMan: -450,
          statsDelta: { career: 5, literacy: 4, health: -4 },
          addFlags: ['arc_side_active', 'arc_side_lean', 'side_hustler'],
          startArcId: 'arc_side_business',
          scheduleEvent: {
            eventId: 'arc_side_s2_conflict',
            arcId: 'arc_side_business',
            delayYears: 3,
            windowYears: 3,
          },
          milestoneTag: '소자본 1인 부업 출발',
          outcomeText: '큰돈을 들이지 않고 퇴근 후 두 시간씩 내 이름으로 된 첫 수익 파이프라인을 실험합니다.',
        },
      },
      {
        id: 'arc_side_rent_shop',
        label: '보증금과 인테리어를 투자해 소형 매장이나 작업실 열기',
        detail: '초기 투자와 임대료 부담이 크지만 본격적인 자영업 발판이 됩니다.',
        effect: (state) => {
          const cashPay = Math.min(state.cashMan, 1800);
          return {
            cashDeltaMan: -cashPay,
            debtDeltaMan: Math.max(800, 2400 - cashPay),
            statsDelta: { career: 4, happiness: 3, health: -5 },
            addFlags: ['arc_side_active', 'arc_side_shop', 'side_hustler'],
            startArcId: 'arc_side_business',
            scheduleEvent: {
              eventId: 'arc_side_s2_conflict',
              arcId: 'arc_side_business',
              delayYears: 3,
              windowYears: 3,
            },
            milestoneTag: '소형 매장 창업 시작',
            outcomeText: '동네 골목에 작은 간판을 걸고 손님을 맞기 시작했습니다. 이제 매달 임대료가 돌아갑니다.',
          };
        },
      },
      {
        id: 'arc_side_skip',
        label: '투잡 피로 대신 본업 성과와 휴식에 집중하기',
        detail: '1인 사업 연작에 들어가지 않고 체력을 지킵니다.',
        effect: {
          statsDelta: { health: 5, happiness: 5, career: 2 },
          outcomeText: '무리하게 두 마리 토끼를 쫓기보다 본업과 건강을 지키는 쪽을 택했습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_side_s2_conflict',
    category: 'career',
    minAge: 30,
    maxAge: 47,
    priority: 10,
    isScheduledOnly: true,
    title: '본업 충돌과 임대료 원가 압박의 벽',
    description:
      '부업과 사업이 3년 차에 접어들며 주문 처리와 본업 일정이 부딪히기 시작했습니다. 원가와 임대료 부담도 만만치 않습니다.',
    condition: (state) => state.flags.includes('arc_side_active'),
    choices: [
      {
        id: 'arc_side_systemize',
        label: '월급을 유지하면서 수익 구조를 자동화와 외주로 정리하기',
        detail: '준비도와 역량에 따라 안정적 수익원 확보와 피로 누적이 갈립니다.',
        effect: (state, _market, ctx) => {
          const prob =
            0.45 +
            (state.flags.includes('arc_side_lean') ? 0.12 : -0.04) +
            (state.stats.career - 55) * 0.006 +
            (state.stats.literacy - 55) * 0.005;
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_side_s2_conflict',
            choiceId: 'arc_side_systemize',
            successProb: prob,
            ctx,
            preview: {
              incomeDeltaMan: 360,
              statsDelta: { career: 4, literacy: 5, happiness: 1, health: -2 },
              scheduleEvent: {
                eventId: 'arc_side_s3_independence',
                arcId: 'arc_side_business',
                delayYears: 3,
                windowYears: 3,
              },
            },
            success: {
              incomeDeltaMan: 750,
              statsDelta: { career: 6, literacy: 6, happiness: 3, health: -2 },
              addFlags: ['arc_side_profitable'],
              scheduleEvent: {
                eventId: 'arc_side_s3_independence',
                arcId: 'arc_side_business',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '반복 업무를 정리해 본업을 지키면서도 매달 쏠쏠한 순이익이 남기 시작했습니다.',
            },
            failure: {
              cashDeltaMan: -650,
              statsDelta: { health: -6, happiness: -4, literacy: 3 },
              addFlags: ['arc_side_squeezed'],
              scheduleEvent: {
                eventId: 'arc_side_s3_independence',
                arcId: 'arc_side_business',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '마진이 기대보다 얇아 밤샘 작업에 비해 손에 쥐는 수익이 적었습니다.',
            },
          });
        },
      },
      {
        id: 'arc_side_quit_early',
        label: '직장을 그만두고 1인 사업과 매장에 전념하기',
        detail: '성공하면 소득 천장이 열리지만 실패하면 고정비 늪에 빠집니다.',
        effect: (state, market, ctx) => {
          const prob =
            0.42 +
            (state.stats.career - 58) * 0.007 +
            (market.regime === 'expansion' ? 0.1 : market.regime === 'crash' ? -0.14 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_side_s2_conflict',
            choiceId: 'arc_side_quit_early',
            successProb: prob,
            ctx,
            preview: {
              setCareer: 'freelancer',
              incomeDeltaMan: 460,
              statsDelta: { career: 6, happiness: 4, health: -3 },
              scheduleEvent: {
                eventId: 'arc_side_s3_independence',
                arcId: 'arc_side_business',
                delayYears: 3,
                windowYears: 3,
              },
            },
            success: {
              setCareer: 'freelancer',
              setCareerTitle: '독립 1인 사업가',
              incomeDeltaMan: 950,
              statsDelta: { career: 7, happiness: 6, health: -2 },
              addFlags: ['arc_side_profitable'],
              scheduleEvent: {
                eventId: 'arc_side_s3_independence',
                arcId: 'arc_side_business',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '온전히 집중하자 단골 고객이 빠르게 늘어 월급을 웃도는 수익이 찍히기 시작했습니다.',
            },
            failure: {
              setCareer: 'freelancer',
              setCareerTitle: '자영업 사장님',
              incomeMultiplier: 0.74,
              cashDeltaMan: -900,
              debtDeltaMan: 2200,
              statsDelta: { health: -7, happiness: -6 },
              addFlags: ['arc_side_squeezed'],
              scheduleEvent: {
                eventId: 'arc_side_s3_independence',
                arcId: 'arc_side_business',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '월급 안전망이 끊긴 직후 비수기가 찾아와 임대료와 대출 이자에 쫓기기 시작했습니다.',
            },
          });
        },
      },
      {
        id: 'arc_side_scale_down',
        label: '무리한 확장을 접고 본업 위주로 규모를 줄여 버티기',
        detail: '건강은 지키지만 사업 성장 동력이 약해집니다.',
        effect: {
          statsDelta: { health: 6, happiness: 6, literacy: 3 },
          addFlags: ['arc_side_squeezed'],
          scheduleEvent: {
            eventId: 'arc_side_s3_independence',
            arcId: 'arc_side_business',
            delayYears: 3,
            windowYears: 3,
          },
          outcomeText: '몸이 먼저라며 규모를 줄였더니 경쟁 가게들에 조금씩 자리를 내주게 되었습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_side_s3_independence',
    category: 'career',
    minAge: 33,
    maxAge: 52,
    priority: 10,
    isScheduledOnly: true,
    title: '독립 사업 정착과 자영업 압박의 분기점',
    description:
      '사업을 시작한 지 6년 차에 접어들었습니다. 단골과 브랜드로 독립 자리를 굳힐지, 오르는 임대료와 인건비를 어떻게 넘길지 정해야 합니다.',
    condition: (state) => state.flags.includes('arc_side_active'),
    choices: [
      {
        id: 'arc_side_go_solo',
        label: '고정 단골과 독자 상품을 앞세워 1인 사업 체제 완성하기',
        detail: '수익 구조가 탄탄하면 독립 성공, 얇으면 자영업 압박에 시달립니다.',
        effect: (state, _market, ctx) => {
          const profitable =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_side_profitable') &&
              !state.flags.includes('arc_side_squeezed'));
          return profitable
            ? {
                setCareer: 'freelancer',
                setCareerTitle: '독립 1인 사업가',
                incomeMultiplier: 1.16,
                statsDelta: { career: 7, happiness: 7, literacy: 4 },
                addFlags: ['arc_side_established'],
                scheduleEvent: {
                  eventId: 'arc_side_s4_harvest',
                  arcId: 'arc_side_business',
                  delayYears: 4,
                  windowYears: 3,
                },
                milestoneTag: '1인 사업 독립 정착',
                outcomeText: '고정비를 낮춘 1인 사업이 탄탄히 자리 잡아 시간과 소득을 함께 얻었습니다.',
              }
            : {
                setCareer: 'freelancer',
                setCareerTitle: '자영업 사장님',
                incomeMultiplier: 0.82,
                debtDeltaMan: 1500,
                statsDelta: { health: -5, happiness: -4 },
                addFlags: ['arc_side_trapped'],
                scheduleEvent: {
                  eventId: 'arc_side_s4_harvest',
                  arcId: 'arc_side_business',
                  delayYears: 3,
                  windowYears: 3,
                },
                outcomeText: '임대료와 원가 상승을 가격에 올리지 못해 쉴 틈 없이 일하고도 마진이 얇아졌습니다.',
              };
        },
      },
      {
        id: 'arc_side_expand_loan',
        label: '대출을 일으켜 2호점이나 직원 채용으로 확장 도전하기',
        detail: '성공하면 큰 사업으로 크지만 실패하면 인건비와 빚에 묶입니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'arc_side_s3_independence',
            choiceId: 'arc_side_expand_loan',
            successProb:
              (state.flags.includes('arc_side_profitable') ? 0.48 : 0.28) +
              (market.regime === 'expansion' ? 0.1 : -0.06),
            ctx,
            preview: {
              debtDeltaMan: 2000,
              incomeMultiplier: 1.15,
              statsDelta: { career: 6, health: -4 },
              scheduleEvent: {
                eventId: 'arc_side_s4_harvest',
                arcId: 'arc_side_business',
                delayYears: 3,
                windowYears: 3,
              },
            },
            success: {
              setCareer: 'freelancer',
              setCareerTitle: '성장 1인 사업가',
              incomeMultiplier: 1.22,
              debtDeltaMan: 1200,
              statsDelta: { career: 8, happiness: 5, health: -3 },
              addFlags: ['arc_side_established'],
              scheduleEvent: {
                eventId: 'arc_side_s4_harvest',
                arcId: 'arc_side_business',
                delayYears: 4,
                windowYears: 3,
              },
              outcomeText: '확장 투자가 적중해 안정적인 매출과 직원이 돌아가는 알짜 사업체가 되었습니다.',
            },
            failure: {
              cashDeltaMan: -1400,
              debtDeltaMan: 3200,
              statsDelta: { health: -7, happiness: -7 },
              addFlags: ['arc_side_trapped'],
              scheduleEvent: {
                eventId: 'arc_side_s4_harvest',
                arcId: 'arc_side_business',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '임대료와 인건비가 매출을 앞질러 매달 이자와 월세를 막는 데 급급해졌습니다.',
            },
          }),
      },
      {
        id: 'arc_side_close_return',
        label: '임대료 압박을 끊고 매장을 접어 직장인으로 복귀하기',
        detail: '권리금 손실을 감수하고 고정비 출혈을 멈춥니다.',
        effect: {
          cashDeltaMan: -1000,
          setCareer: 'sme_office',
          setCareerTitle: '복귀 경력 직장인',
          statsDelta: { health: 5, happiness: -2, literacy: 4 },
          addFlags: ['arc_side_trapped'],
          scheduleEvent: {
            eventId: 'arc_side_s4_harvest',
            arcId: 'arc_side_business',
            delayYears: 3,
            windowYears: 3,
          },
          outcomeText: '철거비와 보증금 정리를 마치고 다시 매달 월급이 들어오는 자리로 돌아왔습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_side_s4_harvest',
    category: 'career',
    minAge: 36,
    maxAge: 58,
    priority: 10,
    isScheduledOnly: true,
    title: '내 사업 현금흐름의 최종 성적표',
    description:
      '월급 밖에서 스스로 돈을 벌어 보겠다던 긴 도전이 결실을 맺을 때입니다. 남은 사업체와 계좌를 정리합니다.',
    condition: (state) => state.flags.includes('arc_side_active'),
    choices: [
      {
        id: 'arc_side_cement_owner',
        label: '자기 사업 현금흐름을 은퇴 자산 배분과 연결하기',
        detail: '독립 정착에 성공했다면 1인 사업가로, 쫓겼다면 버텨낸 자영업자로 마무리됩니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_side_established') &&
              !state.flags.includes('arc_side_trapped'));
          return won
            ? {
                windfallCashMan: 4000,
                incomeDeltaMan: 650,
                statsDelta: { career: 10, literacy: 4, health: -1, happiness: 3 },
                addFlags: ['arc_side_success'],
                removeFlags: ['arc_side_active'],
                milestoneTag: '1인 사업 현금흐름 완성',
                outcomeText: '월급에 기대지 않고 자기 이름으로 쌓은 현금흐름이 노후의 든든한 기둥이 되었습니다.',
              }
            : {
                cashDeltaMan: -400,
                incomeDeltaMan: 250,
                statsDelta: { career: 7, literacy: 3, health: -2 },
                addFlags: ['arc_side_fail'],
                removeFlags: ['arc_side_active'],
                milestoneTag: '자영업 고투 마무리',
                outcomeText: '임대료와 인건비에 쫓기면서도 끝까지 버텨냈지만 몸과 통장에 피로가 깊게 남았습니다.',
              };
        },
      },
      {
        id: 'arc_side_endure_shop',
        label: '마진이 얇아도 단골 손님과 내 일터를 끝까지 지키기',
        detail: '수익은 아쉽지만 스스로 버텨낸 자영업자의 길을 걷습니다.',
        effect: {
          incomeDeltaMan: 350,
          statsDelta: { happiness: 8, career: 6, health: 1 },
          addFlags: ['arc_side_fail'],
          removeFlags: ['arc_side_active'],
          outcomeText: '큰돈은 못 모았지만 내 손으로 일터를 지켜내며 버틴 세월이 묵직하게 남았습니다.',
        },
      },
      {
        id: 'arc_side_sell_goodwill',
        label: '사업 권리를 양도하고 노후 자산으로 전환하기',
        detail: '사업의 체급에 따라 권리금 수익과 정리 손실이 갈립니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.flags.includes('arc_side_established'));
          return won
            ? {
                windfallCashMan: 6400,
                statsDelta: { literacy: 9, health: 8, happiness: 6 },
                addFlags: ['arc_side_success'],
                removeFlags: ['arc_side_active'],
                outcomeText: '탄탄히 키운 사업 권리를 좋은 조건으로 넘기고 가벼운 몸으로 은퇴를 준비합니다.',
              }
            : {
                cashDeltaMan: -350,
                statsDelta: { literacy: 7, health: 7, happiness: 3 },
                addFlags: ['arc_side_fail'],
                removeFlags: ['arc_side_active'],
                outcomeText: '큰 차익은 없었지만 빚을 더 키우지 않고 정리한 것만으로도 다행이라 여겼습니다.',
              };
        },
      },
    ],
  },

  // =========================================================================
  // ARC 8: 배당과 현금흐름 파이프라인 설계 (arc_dividend_income) - 3 Stages
  // =========================================================================
  {
    id: 'arc_div_s1_blueprint',
    category: 'market',
    minAge: 29,
    maxAge: 42,
    priority: 64,
    title: '월급 외 배당과 현금흐름 계좌 설계',
    description: (_state, market) =>
      market.year < 2006
        ? '시세 차익만 노리는 투자가 피곤하게 느껴집니다. 배당주와 채권 이자, 수익형 자산으로 매달 현금이 들어오는 계좌를 따로 키울지 고민됩니다.'
        : '시세 차익만 노리는 투자가 피곤하게 느껴집니다. 배당주와 배당 ETF, 수익형 자산으로 매달 현금이 들어오는 계좌를 따로 키울지 고민됩니다.',
    condition: (state) =>
      state.career !== 'student' &&
      state.activeArcIds.length < 2 &&
      !state.activeArcIds.includes('arc_dividend_income'),
    choices: [
      {
        id: 'arc_div_start_growth',
        label: (_state, market) =>
          market.year < 2006
            ? '배당이 매년 늘어나는 대형 배당주 적립 계좌 열기'
            : '배당이 매년 늘어나는 배당 성장주와 ETF 적립 계좌 열기',
        detail: '초기 분배율은 낮지만 장기 배당 성장으로 현금흐름 아크를 엽니다.',
        effect: (state) => {
          const invest = Math.min(state.cashMan, 900);
          return {
            cashDeltaMan: -invest,
            usStockDeltaMan: Math.round(invest * 0.5),
            krStockDeltaMan: invest - Math.round(invest * 0.5),
            statsDelta: { literacy: 9, happiness: 4, health: 3 },
            addFlags: ['arc_dividend_active', 'arc_div_growth', 'dividend_builder'],
            startArcId: 'arc_dividend_income',
            scheduleEvent: {
              eventId: 'arc_div_s2_yield_trap',
              arcId: 'arc_dividend_income',
              delayYears: 4,
              windowYears: 3,
            },
            milestoneTag: '배당 성장 계좌 출발',
            outcomeText: '주가 등락보다 배당금 증가 추이를 기록하며 두 번째 월급 통장을 시작했습니다.',
          };
        },
      },
      {
        id: 'arc_div_start_high_yield',
        label: '당장 연 7%대 분배금이 나오는 고배당 종목과 채권 담기',
        detail: '초반 현금흐름 체감은 빠르지만 원금 변동과 세금 변수가 따릅니다.',
        effect: (state) => {
          const invest = Math.min(state.cashMan, 900);
          return {
            cashDeltaMan: -invest,
            krStockDeltaMan: invest,
            statsDelta: { happiness: 8, health: 4, career: 5, literacy: 4 },
            addFlags: ['arc_dividend_active', 'arc_div_yield', 'dividend_builder'],
            startArcId: 'arc_dividend_income',
            scheduleEvent: {
              eventId: 'arc_div_s2_yield_trap',
              arcId: 'arc_dividend_income',
              delayYears: 4,
              windowYears: 3,
            },
            milestoneTag: '고배당 현금흐름 계좌 시작',
            outcomeText: '분기마다 통장에 꽂히는 배당금을 보며 현금흐름 투자의 재미를 붙였습니다.',
          };
        },
      },
      {
        id: 'arc_div_skip_growth',
        label: '배당 계좌는 미루고 총수익 중심 성장주와 본업에 집중하기',
        detail: '배당 연작에 들어가지 않고 기존 전략과 체력을 유지합니다.',
        effect: {
          incomeDeltaMan: 260,
          statsDelta: { career: 8, health: 5, happiness: 4 },
          outcomeText: '당장 배당을 쪼개 받기보다 본업 소득과 시세 성장에 힘을 싣기로 했습니다.',
        },
      },
      {
        id: 'arc_div_tax_blueprint',
        label: (_state, market) =>
          market.year < 2016
            ? '비과세 저축과 한미 배당주 세후 수익표로 혼합 설계하기'
            : 'ISA 절세계좌와 한미 배당주 세후 수익표로 혼합 설계하기',
        detail: '숫자 감각 기질이나 금융감각 72 이상일 때 열리는 세후 설계 선택지입니다.',
        unlockLabel: '세후 배당 설계',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'number_sense' || state.stats.literacy >= 72,
        effect: (state) => {
          const invest = Math.min(state.cashMan, 1000);
          return {
            cashDeltaMan: -invest,
            usStockDeltaMan: Math.round(invest * 0.6),
            krStockDeltaMan: invest - Math.round(invest * 0.6),
            statsDelta: { literacy: 9, career: 4, happiness: 3, health: 0 },
            addFlags: ['arc_dividend_active', 'arc_div_growth', 'dividend_builder', 'pension_disciplined'],
            startArcId: 'arc_dividend_income',
            scheduleEvent: {
              eventId: 'arc_div_s2_yield_trap',
              arcId: 'arc_dividend_income',
              delayYears: 4,
              windowYears: 3,
            },
            milestoneTag: '절세 배당 파이프라인 설계',
            outcomeText: '세금과 금융소득 과세 구간까지 미리 계산해 세후 배당 재투자 구조를 짰습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'arc_div_s2_yield_trap',
    category: 'market',
    minAge: 33,
    maxAge: 52,
    priority: 10,
    isScheduledOnly: true,
    title: '배당 삭감과 원금 하락의 현금흐름 시험대',
    description:
      '배당 계좌를 키운 지 몇 년 만에 경기 둔화가 찾아왔습니다. 고배당 종목 일부가 배당을 줄였고 주가도 25% 넘게 밀렸습니다.',
    condition: (state) => state.flags.includes('arc_dividend_active'),
    choices: [
      {
        id: 'arc_div_rebalance_quality',
        label: (state) =>
          state.krStockMan + state.usStockMan + state.highRiskMan > 0
            ? '배당률이 높은 종목을 덜고 배당이 느는 성장주로 교체하기'
            : '배당 전략을 재점검해 배당 성장주로 새로 짜기',
        detail: '현금흐름 지속성을 점검하며 회복 기반을 다집니다.',
        effect: (state, _market, ctx) => {
          const prob =
            0.52 +
            (state.flags.includes('arc_div_growth') ? 0.12 : -0.06) +
            (state.stats.literacy - 55) * 0.006;
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_div_s2_yield_trap',
            choiceId: 'arc_div_rebalance_quality',
            successProb: prob,
            ctx,
            preview: {
              statsDelta: { literacy: 8, career: 2, happiness: 3, health: 0 },
              scheduleEvent: {
                eventId: 'arc_div_s3_paycheck',
                arcId: 'arc_dividend_income',
                delayYears: 4,
                windowYears: 4,
              },
            },
            success: {
              windfallCashMan: 600,
              statsDelta: { literacy: 8, career: 2, happiness: 5, health: 1 },
              addFlags: ['arc_div_resilient'],
              scheduleEvent: {
                eventId: 'arc_div_s3_paycheck',
                arcId: 'arc_dividend_income',
                delayYears: 4,
                windowYears: 4,
              },
              outcomeText: '배당 여력이 탄탄한 기업으로 갈아타자 이듬해부터 배당금과 원금이 함께 회복했습니다.',
            },
            failure: {
              cashDeltaMan: -550,
              statsDelta: { literacy: 3, happiness: -3, health: -2 },
              addFlags: ['arc_div_trap'],
              scheduleEvent: {
                eventId: 'arc_div_s3_paycheck',
                arcId: 'arc_dividend_income',
                delayYears: 4,
                windowYears: 4,
              },
              outcomeText: '교체 과정에서 매도 손실이 확정되며 예상보다 회복 속도가 더뎌졌습니다.',
            },
          });
        },
      },
      {
        id: 'arc_div_chase_double_digit',
        label: '줄어든 배당을 메우려고 분배율 10%대 고배당 상품으로 옮겨 타기',
        detail: '당장 배당은 늘지만 원금 잠식 위험이 크게 커집니다.',
        effect: (state, market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 900);
          const winGain = Math.round(invest * 0.35);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_div_s2_yield_trap',
            choiceId: 'arc_div_chase_double_digit',
            successProb: market.regime === 'expansion' ? 0.36 : 0.24,
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { happiness: 4, career: 2, health: -2 },
              scheduleEvent: {
                eventId: 'arc_div_s3_paycheck',
                arcId: 'arc_dividend_income',
                delayYears: 4,
                windowYears: 4,
              },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { happiness: 5, career: 2, literacy: 2 },
              addFlags: ['arc_div_resilient'],
              scheduleEvent: {
                eventId: 'arc_div_s3_paycheck',
                arcId: 'arc_dividend_income',
                delayYears: 4,
                windowYears: 4,
              },
              outcomeText:
                invest > 0
                  ? '시장 반등과 맞물려 높은 분배금을 받으면서도 원금을 방어해 냈습니다.'
                  : '추가 투입 여력이 적어 기존 보유분만 조정하며 고비를 넘겼습니다.',
            },
            failure: {
              cashDeltaMan: -invest,
              statsDelta: { happiness: -4, literacy: 2, health: -3 },
              addFlags: ['arc_div_trap'],
              scheduleEvent: {
                eventId: 'arc_div_s3_paycheck',
                arcId: 'arc_dividend_income',
                delayYears: 4,
                windowYears: 4,
              },
              outcomeText:
                invest > 0
                  ? '높은 분배금을 받는 사이 기초 자산 가격이 더 크게 빠져 제 살 깎아 먹기가 되었습니다.'
                  : '추가 투입 여력이 없어 지켜보다가 고배당 상품의 원금 잠식 사례를 눈으로 확인했습니다.',
            },
          });
        },
      },
      {
        id: 'arc_div_tax_shield_shift',
        label: (_state, market) =>
          market.year < 1994
            ? '이자 배당 세금을 줄이도록 장기 저축과 채권 비중으로 재정비하기'
            : market.year < 2016
              ? '이자 배당 세금을 줄이도록 연금저축과 채권 비중으로 재정비하기'
              : '금융소득 세금을 줄이도록 ISA와 연금저축 비중으로 재정비하기',
        detail: '세후 실수령 효율을 높여 장기 현금흐름을 방어합니다.',
        effect: (state, _market, ctx) => {
          const prob = 0.56 + (state.stats.literacy >= 60 ? 0.14 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_div_s2_yield_trap',
            choiceId: 'arc_div_tax_shield_shift',
            successProb: prob,
            ctx,
            preview: {
              statsDelta: { literacy: 8, health: 2, happiness: 2 },
              scheduleEvent: {
                eventId: 'arc_div_s3_paycheck',
                arcId: 'arc_dividend_income',
                delayYears: 4,
                windowYears: 4,
              },
            },
            success: {
              pensionDeltaMan: 180,
              statsDelta: { literacy: 8, health: 5, happiness: 5 },
              addFlags: ['arc_div_resilient', 'pension_disciplined'],
              scheduleEvent: {
                eventId: 'arc_div_s3_paycheck',
                arcId: 'arc_dividend_income',
                delayYears: 4,
                windowYears: 4,
              },
              outcomeText: '세금 누수를 막고 과세 이연 구조를 갖추며 배당 재투자 효율이 크게 살아났습니다.',
            },
            failure: {
              statsDelta: { literacy: 3, health: 3, happiness: 2 },
              addFlags: ['arc_div_trap'],
              scheduleEvent: {
                eventId: 'arc_div_s3_paycheck',
                arcId: 'arc_dividend_income',
                delayYears: 4,
                windowYears: 4,
              },
              outcomeText: '계좌 이전 시점이 늦어 세금 부담과 평가 손실을 동시에 떠안았습니다.',
            },
          });
        },
      },
      {
        id: 'arc_div_retreat_deposit',
        label: '배당주 비중을 줄이고 원금이 확실한 정기예금으로 축소하기',
        detail: '마음의 안정은 되찾지만 배당 파이프라인 체급이 줄어듭니다.',
        effect: {
          setAllocation: { cashPct: 55, krStockPct: 15, usStockPct: 30, highRiskPct: 0 },
          statsDelta: { health: 8, happiness: 8, literacy: 0 },
          addFlags: ['arc_div_trap', 'safety_first'],
          scheduleEvent: {
            eventId: 'arc_div_s3_paycheck',
            arcId: 'arc_dividend_income',
            delayYears: 4,
            windowYears: 4,
          },
          outcomeText: '배당 삭감 충격 이후 예적금 비중을 크게 늘리며 변동성에서 한 발 물러섰습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_div_s3_paycheck',
    category: 'market',
    minAge: 37,
    maxAge: 58,
    priority: 10,
    isScheduledOnly: true,
    title: '매달 들어오는 두 번째 월급의 결산',
    description:
      '수년간 다듬어 온 배당과 이자 계좌가 이제 은퇴 설계의 한 축이 되었습니다. 그동안 버텨 온 방식이 매달 통장 숫자로 드러납니다.',
    condition: (state) => state.flags.includes('arc_dividend_active'),
    choices: [
      {
        id: 'arc_div_finalize_paycheck',
        label: '배당과 이자 수령 일정을 은퇴 생활비 통장에 연결하기',
        detail: '배당 체력을 지켜냈다면 두 번째 월급 설계자로, 훼손됐다면 배당 함정 교훈으로 마감합니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_div_resilient') &&
              !state.flags.includes('arc_div_trap'));
          return won
            ? {
                windfallCashMan: 2200,
                setAllocation: { cashPct: 30, krStockPct: 35, usStockPct: 35, highRiskPct: 0 },
                statsDelta: { literacy: 7, happiness: 7, health: 6 },
                addFlags: ['arc_dividend_success', 'dividend_builder'],
                removeFlags: ['arc_dividend_active'],
                milestoneTag: '두 번째 월급 배당 계좌 완성',
                outcomeText: '원금을 지키면서 매달 들어오는 배당과 이자가 은퇴 생활비의 든든한 기반이 되었습니다.',
              }
            : {
                cashDeltaMan: -250,
                statsDelta: { literacy: 6, happiness: 4, health: 4 },
                addFlags: ['arc_dividend_fail'],
                removeFlags: ['arc_dividend_active'],
                milestoneTag: '고배당 원금 잠식 정리',
                outcomeText: '분배금은 들어왔지만 줄어든 원금과 세금 부담을 정리하며 배당 함정의 값을 치렀습니다.',
              };
        },
      },
      {
        id: 'arc_div_reinvest_all_end',
        label: '은퇴 전까지 분배금을 전액 재투자해 계좌 체급 더 키우기',
        detail: '기반이 탄탄하면 복리가 배가되고, 약하면 성과가 기대에 못 미칩니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.flags.includes('arc_div_resilient'));
          return won
            ? {
                windfallCashMan: 2800,
                setAllocation: { cashPct: 10, krStockPct: 20, usStockPct: 65, highRiskPct: 5 },
                statsDelta: { literacy: 10, career: 8, happiness: 3, health: -1 },
                addFlags: ['arc_dividend_success', 'dividend_builder'],
                removeFlags: ['arc_dividend_active'],
                outcomeText: '배당을 쓰지 않고 재투자한 세월이 쌓여 은퇴 직전 계좌가 눈에 띄게 커졌습니다.',
              }
            : {
                statsDelta: { literacy: 7, career: 5, happiness: 0, health: -1 },
                addFlags: ['arc_dividend_fail'],
                removeFlags: ['arc_dividend_active'],
                outcomeText: '재투자를 이어갔지만 초기에 깎인 원금 격차를 끝내 다 메우지는 못했습니다.',
              };
        },
      },
      {
        id: 'arc_div_spend_family_enjoy',
        label: '매 분기 배당금으로 가족 여행과 건강 관리비 충당하기',
        detail: '삶의 만족도와 체력을 우선 챙기며 배당 서사를 마무리합니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_div_resilient') &&
              state.stats.literacy >= 58);
          return {
            windfallCashMan: won ? 600 : 0,
            statsDelta: { happiness: won ? 11 : 7, health: won ? 8 : 5, literacy: 1 },
            addFlags: [won ? 'arc_dividend_success' : 'arc_dividend_fail'],
            removeFlags: ['arc_dividend_active'],
            outcomeText: won
              ? '배당이 가족의 여유와 건강을 받쳐 주는 선순환 구조를 만들었습니다.'
              : '배당을 생활비에 보태며 즐겁게 지냈지만 원금 규모는 생각보다 작게 남았습니다.',
          };
        },
      },
      {
        id: 'arc_div_sell_simplify',
        label: (state) =>
          state.krStockMan + state.usStockMan + state.highRiskMan > 0
            ? '고배당 종목을 정리하고 지수와 예금으로 단순화하기'
            : '배당 집중 계획을 접고 지수와 예금으로 단순화하기',
        detail: '배당 집중 전략을 접고 관리 부담을 줄입니다.',
        effect: {
          setAllocation: { cashPct: 45, krStockPct: 15, usStockPct: 40, highRiskPct: 0 },
          statsDelta: { health: 6, happiness: 4, literacy: 7 },
          addFlags: ['arc_dividend_fail'],
          removeFlags: ['arc_dividend_active'],
          outcomeText: '배당 종목 관리 스트레스를 내려놓고 단순한 분산 배분으로 노후를 정리했습니다.',
        },
      },
    ],
  },

  // =========================================================================
  // ARC 9: 중년 전문 자격과 제2 커리어 전환 (arc_career_pivot) - 3 Stages
  // =========================================================================
  {
    id: 'arc_pivot_s1_crossroad',
    category: 'career',
    minAge: 34,
    maxAge: 46,
    priority: 64,
    title: (state) =>
      state.age < 40
        ? '마흔 앞둔 전문 자격과 제2 커리어 도전'
        : '40대 전문 자격과 제2 커리어 도전',
    description:
      '지금 직무만으로는 50대 이후가 불안해집니다. 전문 자격증 시험을 준비하거나 완전히 다른 전문 분야로 갈아탈지 결정할 시기입니다.',
    condition: (state) =>
      state.career !== 'student' &&
      state.career !== 'professional' &&
      state.activeArcIds.length < 2 &&
      !state.activeArcIds.includes('arc_career_pivot'),
    choices: [
      {
        id: 'arc_pivot_night_study',
        label: '직장을 다니며 야간과 주말에 전문 자격 시험 준비하기',
        detail: '월급 안전망은 지키지만 체력 소모가 큰 장기전에 들어갑니다.',
        effect: {
          cashDeltaMan: -200,
          statsDelta: { career: 8, literacy: 8, health: -3, happiness: 2 },
          addFlags: ['arc_pivot_active', 'arc_pivot_study'],
          startArcId: 'arc_career_pivot',
          scheduleEvent: {
            eventId: 'arc_pivot_s2_exam_wall',
            arcId: 'arc_career_pivot',
            delayYears: 3,
            windowYears: 3,
          },
          milestoneTag: '중년 전문 자격 도전 시작',
          outcomeText: '퇴근 뒤 독서실에 앉아 하루 세 시간씩 낯선 법전과 기출 문제를 파고듭니다.',
        },
      },
      {
        id: 'arc_pivot_full_sabbatical',
        label: '비상금을 걸고 1년 휴직이나 퇴사 후 수험에 올인하기',
        detail: '합격 속도는 빠르지만 소득 공백과 생활비 부담이 큽니다.',
        effect: (state) => {
          const spend = Math.min(state.cashMan, 1100);
          return {
            cashDeltaMan: -spend,
            debtDeltaMan: spend < 750 ? 750 - spend : 0,
            incomeMultiplier: 0.91,
            statsDelta: { career: 11, literacy: 6, happiness: 3, health: -3 },
            addFlags: ['arc_pivot_active', 'arc_pivot_allin'],
            startArcId: 'arc_career_pivot',
            scheduleEvent: {
              eventId: 'arc_pivot_s2_exam_wall',
              arcId: 'arc_career_pivot',
              delayYears: 3,
              windowYears: 3,
            },
            milestoneTag: '배수진 제2 커리어 수험',
            outcomeText: '월급 통장을 멈추고 배수진을 쳤습니다. 이제 결과로 증명해야 하는 1년이 시작됩니다.',
          };
        },
      },
      {
        id: 'arc_pivot_stay_track',
        label: '새 시험 대신 기존 경력 연장과 가족 휴식 챙기기',
        detail: '커리어 전환 연작에 들어가지 않고 안정과 체력을 지킵니다.',
        effect: {
          livingCostDeltaMan: -60,
          statsDelta: { health: 7, happiness: 7, career: 2, literacy: 3 },
          outcomeText: '불확실한 수험 생활보다 지금 쌓아 온 경력과 일상을 지키는 쪽을 택했습니다.',
        },
      },
      {
        id: 'arc_pivot_adjacent_project',
        label: '기존 실무 경력을 살려 인접 전문 분야 전환 프로젝트 맡기',
        detail: '호기심 기질이나 소득역량 72 이상일 때 열리는 실전 전환 선택지입니다.',
        unlockLabel: '실전 직무 전환',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'curious' || state.stats.career >= 72,
        effect: {
          cashDeltaMan: -250,
          incomeDeltaMan: 260,
          statsDelta: { career: 9, literacy: 5, health: -1, happiness: 3 },
          addFlags: ['arc_pivot_active', 'arc_pivot_study'],
          startArcId: 'arc_career_pivot',
          scheduleEvent: {
            eventId: 'arc_pivot_s2_exam_wall',
            arcId: 'arc_career_pivot',
            delayYears: 3,
            windowYears: 3,
          },
          milestoneTag: '인접 전문 분야 전환 착수',
          outcomeText: '현장 경험을 발판 삼아 자격과 실무를 동시에 옮겨 타는 전환 계획을 실행합니다.',
        },
      },
    ],
  },
  {
    id: 'arc_pivot_s2_exam_wall',
    category: 'career',
    minAge: 37,
    maxAge: 52,
    priority: 10,
    isScheduledOnly: true,
    title: '불합격 통지와 경력 공백의 고비',
    description:
      '수년간 준비한 시험에서 간발의 차로 고배를 마셨거나 새 분야 정착이 예상보다 더딥니다. 한 번 더 밀어붙일지 여기서 접을지 갈림길에 섰습니다.',
    condition: (state) => state.flags.includes('arc_pivot_active'),
    choices: [
      {
        id: 'arc_pivot_retry_one_more',
        label: '약점 과목을 보완해 마지막 1년 재도전에 승부 걸기',
        detail: '역량과 집중도에 따라 최종 합격과 장기 수험 피로가 갈립니다.',
        effect: (state, _market, ctx) => {
          const prob =
            0.58 +
            (state.flags.includes('arc_pivot_allin') ? 0.12 : 0.05) +
            (state.stats.career - 58) * 0.007;
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_pivot_s2_exam_wall',
            choiceId: 'arc_pivot_retry_one_more',
            successProb: prob,
            ctx,
            preview: {
              statsDelta: { career: 8, health: -2, happiness: 2 },
              scheduleEvent: {
                eventId: 'arc_pivot_s3_second_act',
                arcId: 'arc_career_pivot',
                delayYears: 4,
                windowYears: 3,
              },
            },
            success: {
              setCareer: 'professional',
              setCareerTitle: '자격 전환 전문직',
              incomeDeltaMan: 1300,
              statsDelta: { career: 10, happiness: 8, health: -1 },
              addFlags: ['arc_pivot_cleared'],
              scheduleEvent: {
                eventId: 'arc_pivot_s3_second_act',
                arcId: 'arc_career_pivot',
                delayYears: 4,
                windowYears: 3,
              },
              milestoneTag: '중년 전문 자격 최종 합격',
              outcomeText: '마지막 재도전 끝에 합격자 명단에 이름을 올렸습니다. 정년 없는 새 명함이 열립니다.',
            },
            failure: {
              cashDeltaMan: -900,
              statsDelta: { health: -6, happiness: -5, career: 2 },
              addFlags: ['arc_pivot_stalled'],
              scheduleEvent: {
                eventId: 'arc_pivot_s3_second_act',
                arcId: 'arc_career_pivot',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '또 한 해가 지나며 수험 비용과 체력 소모가 한계에 다다랐습니다.',
            },
          });
        },
      },
      {
        id: 'arc_pivot_consulting_angle',
        label: '자격증 대신 공부한 지식으로 실무 자문과 강사 시장 뚫기',
        detail: '시험 문턱은 우회하고 실전 수요로 승부합니다.',
        effect: (state, _market, ctx) => {
          const prob = 0.56 + (state.stats.literacy - 55) * 0.006 + (state.stats.career - 55) * 0.005;
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_pivot_s2_exam_wall',
            choiceId: 'arc_pivot_consulting_angle',
            successProb: prob,
            ctx,
            preview: {
              statsDelta: { literacy: 6, career: 3, happiness: 1 },
              scheduleEvent: {
                eventId: 'arc_pivot_s3_second_act',
                arcId: 'arc_career_pivot',
                delayYears: 4,
                windowYears: 3,
              },
            },
            success: {
              setCareer: 'freelancer',
              setCareerTitle: '실무 자문 전문가',
              incomeDeltaMan: 850,
              statsDelta: { literacy: 7, career: 5, happiness: 4 },
              addFlags: ['arc_pivot_cleared', 'knowledge_author'],
              scheduleEvent: {
                eventId: 'arc_pivot_s3_second_act',
                arcId: 'arc_career_pivot',
                delayYears: 4,
                windowYears: 3,
              },
              outcomeText: '시험 공부로 다진 전문 지식을 실무 자문과 강의로 풀어내며 새 판로를 열었습니다.',
            },
            failure: {
              cashDeltaMan: -500,
              statsDelta: { literacy: 3, happiness: -2, career: 2 },
              addFlags: ['arc_pivot_stalled'],
              scheduleEvent: {
                eventId: 'arc_pivot_s3_second_act',
                arcId: 'arc_career_pivot',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '자격증 없이 외부 자문 시장을 뚫기에는 단가와 신뢰 벽이 생각보다 높았습니다.',
            },
          });
        },
      },
      {
        id: 'arc_pivot_network_partner',
        label: '스터디와 업계 선후배 인맥을 통해 공동 사무소 합류 타진하기',
        detail: '사교성과 경력이 뒷받침되면 실무 파트너로 도약합니다.',
        effect: (state, _market, ctx) => {
          const prob =
            0.56 +
            (state.profile.trait === 'social' ? 0.16 : 0) +
            (state.stats.happiness - 55) * 0.005;
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_pivot_s2_exam_wall',
            choiceId: 'arc_pivot_network_partner',
            successProb: prob,
            ctx,
            preview: {
              statsDelta: { happiness: 6, career: 5, health: 2 },
              scheduleEvent: {
                eventId: 'arc_pivot_s3_second_act',
                arcId: 'arc_career_pivot',
                delayYears: 4,
                windowYears: 3,
              },
            },
            success: {
              incomeDeltaMan: 900,
              statsDelta: { happiness: 8, career: 7, health: 3 },
              addFlags: ['arc_pivot_cleared'],
              scheduleEvent: {
                eventId: 'arc_pivot_s3_second_act',
                arcId: 'arc_career_pivot',
                delayYears: 4,
                windowYears: 3,
              },
              outcomeText: '함께 공부하던 동료들과 실무 파트너십을 꾸려 안정적으로 새 분야에 안착했습니다.',
            },
            failure: {
              cashDeltaMan: -600,
              statsDelta: { happiness: -2, health: -1, literacy: 2 },
              addFlags: ['arc_pivot_stalled'],
              scheduleEvent: {
                eventId: 'arc_pivot_s3_second_act',
                arcId: 'arc_career_pivot',
                delayYears: 3,
                windowYears: 3,
              },
              outcomeText: '공동 합류 조건이 맞지 않아 끝내 각자 길을 가게 되며 시간만 흘렀습니다.',
            },
          });
        },
      },
      {
        id: 'arc_pivot_return_work',
        label: '생계 부담을 줄이기 위해 수험을 접고 기존 업계로 복귀하기',
        detail: '더 이상의 소득 공백을 막고 건강과 가계 안정을 되찾습니다.',
        effect: {
          statsDelta: { health: 7, happiness: 5, literacy: 2 },
          addFlags: ['arc_pivot_stalled'],
          scheduleEvent: {
            eventId: 'arc_pivot_s3_second_act',
            arcId: 'arc_career_pivot',
            delayYears: 3,
            windowYears: 3,
          },
          outcomeText: '수험서를 덮고 다시 익숙한 일터로 돌아왔습니다. 마음은 가벼워졌지만 아쉬움이 남습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_pivot_s3_second_act',
    category: 'career',
    minAge: 41,
    maxAge: 58,
    priority: 10,
    isScheduledOnly: true,
    title: '새 명함과 인생 2막의 정착',
    description:
      '전문 자격과 커리어 전환의 긴 여정이 마무리에 닿았습니다. 정년 이후까지 이어 갈 일과 자산 구조를 확정합니다.',
    condition: (state) => state.flags.includes('arc_pivot_active'),
    choices: [
      {
        id: 'arc_pivot_cement_practice',
        label: '새 전문 역량과 고객 기반을 60대 이후까지 이어 가기',
        detail: '전환에 성공했다면 제2 전성기로, 지연됐다면 수업료 결산으로 마무리됩니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_pivot_cleared') &&
              !state.flags.includes('arc_pivot_stalled'));
          return won
            ? {
                windfallCashMan: 2600,
                incomeDeltaMan: 500,
                statsDelta: { career: 10, happiness: 7, literacy: 4 },
                addFlags: ['arc_pivot_success'],
                removeFlags: ['arc_pivot_active'],
                milestoneTag: '제2 커리어 전문가 정착',
                outcomeText: '중년의 전환 도전이 은퇴 앞까지 이어지는 단단한 전문 소득 기반이 되었습니다.',
              }
            : {
                cashDeltaMan: -400,
                statsDelta: { health: 2, happiness: 1, career: 3 },
                addFlags: ['arc_pivot_fail'],
                removeFlags: ['arc_pivot_active'],
                milestoneTag: '전환 수업료 정리',
                outcomeText: '원하던 자격 전환에는 닿지 못했지만 공백 기간의 지출을 정리하고 일상을 회복했습니다.',
              };
        },
      },
      {
        id: 'arc_pivot_teach_write',
        label: '전환 과정에서 쌓은 지식을 강의와 저술로 남겨 수익 다각화하기',
        detail: '합격 여부와 관계없이 지식 자산의 가치를 극대화합니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.flags.includes('arc_pivot_cleared'));
          return {
            windfallCashMan: won ? 1600 : 600,
            statsDelta: { literacy: 7, happiness: 6, career: 4 },
            addFlags: [won ? 'arc_pivot_success' : 'arc_pivot_fail', 'knowledge_author'],
            removeFlags: ['arc_pivot_active'],
            outcomeText: won
              ? '전문 실무와 강의를 병행하며 은퇴 뒤에도 끊기지 않는 일거리를 만들었습니다.'
              : '시험은 접었지만 공부한 내용을 글과 강의로 정리해 작은 부수입을 열었습니다.',
          };
        },
      },
      {
        id: 'arc_pivot_balanced_hours',
        label: '소득 욕심을 조절하고 주 4일 체제로 건강과 가정 챙기기',
        detail: '체력과 행복을 높이며 인생 2막을 마무리합니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_pivot_cleared') &&
              state.stats.career >= 50);
          return {
            livingCostDeltaMan: -100,
            statsDelta: { health: 10, happiness: 10, career: 3 },
            addFlags: [won ? 'arc_pivot_success' : 'arc_pivot_fail'],
            removeFlags: ['arc_pivot_active'],
            outcomeText: won
              ? '새 전문 자격 덕분에 일하는 날을 줄이고도 충분한 생활비와 여유를 함께 얻었습니다.'
              : '전환 욕심을 내려놓고 몸이 버틸 수 있는 속도로 남은 직장 생활을 정리했습니다.',
          };
        },
      },
      {
        id: 'arc_pivot_reset_expenses',
        label: '전환 도전을 완전히 접고 고정비 절감과 자산 운용에 집중하기',
        detail: '커리어 승부를 접고 금융자산 방어로 방향을 바꿉니다.',
        effect: {
          livingCostDeltaMan: -280,
          statsDelta: { literacy: 8, health: 3 },
          addFlags: ['arc_pivot_fail'],
          removeFlags: ['arc_pivot_active'],
          outcomeText: '일터 승부 대신 지출 통제와 투자 계좌 관리로 은퇴 전략을 단순화했습니다.',
        },
      },
    ],
  },

  // =========================================================================
  // ARC 10: 개별 기업 집중 발굴과 장기 주주 여정 (arc_value_conviction) - 3 Stages
  // =========================================================================
  {
    id: 'arc_val_s1_discovery',
    category: 'market',
    minAge: 26,
    maxAge: 42,
    priority: 64,
    title: '숨은 저평가 기업 발굴과 집중 투자 고민',
    description:
      '업황이 얼어붙은 산업 속에서 현금이 넉넉하고 수주가 늘어나는 중소형 기업 하나를 발견했습니다. 시장은 아직 관심이 없지만 내 계산으로는 크게 저평가돼 보입니다.',
    condition: (state) =>
      state.activeArcIds.length < 2 && !state.activeArcIds.includes('arc_value_conviction'),
    choices: [
      {
        id: 'arc_val_deep_bet',
        label: '사업보고서와 현장을 확인하고 자산 25%를 집중 매수하기',
        detail: '확신이 맞으면 인생의 승부처가 되지만 틀리면 큰 손실을 안습니다.',
        effect: (state) => {
          const invest = Math.min(state.cashMan, 1400);
          return {
            cashDeltaMan: -invest,
            krStockDeltaMan: invest,
            statsDelta: { literacy: 7, career: 4, happiness: 2 },
            addFlags: ['arc_value_active', 'arc_val_deep'],
            startArcId: 'arc_value_conviction',
            scheduleEvent: {
              eventId: 'arc_val_s2_drawdown',
              arcId: 'arc_value_conviction',
              delayYears: 4,
              windowYears: 3,
            },
            milestoneTag: '저평가 기업 집중 발굴',
            outcomeText: '주변에 말하지 않고 조용히 지분을 모으며 장기 기업 주주 여정을 시작했습니다.',
          };
        },
      },
      {
        id: 'arc_val_staged_entry',
        label: '실적 확인을 병행하며 15% 비중으로 나누어 진입하기',
        detail: '비중은 다소 작지만 변동성 충격을 줄인 채 기업 발굴 아크를 엽니다.',
        effect: (state) => {
          const invest = Math.min(state.cashMan, 800);
          return {
            cashDeltaMan: -invest,
            krStockDeltaMan: invest,
            statsDelta: { literacy: 7, health: 4, happiness: 4 },
            addFlags: ['arc_value_active', 'arc_val_staged'],
            startArcId: 'arc_value_conviction',
            scheduleEvent: {
              eventId: 'arc_val_s2_drawdown',
              arcId: 'arc_value_conviction',
              delayYears: 4,
              windowYears: 3,
            },
            milestoneTag: '분할 기업 발굴 진입',
            outcomeText: '분기 실적을 확인할 때마다 조금씩 수량을 늘리며 기업 변화를 추적합니다.',
          };
        },
      },
      {
        id: 'arc_val_skip_index',
        label: '개별 기업 집중 리스크를 피해 분산 배분과 본업 유지하기',
        detail: '기업 발굴 연작에 들어가지 않고 안정적인 분산 전략을 지킵니다.',
        effect: {
          statsDelta: { health: 4, happiness: 4, career: 2 },
          outcomeText: '한 기업에 신경을 쏟기보다 넓은 시장 분산과 본업에 집중하기로 했습니다.',
        },
      },
      {
        id: 'arc_val_supply_chain_basket',
        label: '경쟁사와 핵심 부품 공급망까지 비교해 3개 종목 묶음 매수하기',
        detail: '숫자 감각이나 경제 동아리, 열 살 주주 이력이 있을 때 열리는 심층 분석 선택지입니다.',
        unlockLabel: '공급망 비교 분석',
        isSpecial: true,
        condition: (state) =>
          state.profile.trait === 'number_sense' ||
          state.flags.includes('econ_club') ||
          state.flags.includes('childhood_shareholder'),
        effect: (state) => {
          const invest = Math.min(state.cashMan, 1200);
          return {
            cashDeltaMan: -invest,
            krStockDeltaMan: Math.round(invest * 0.6),
            usStockDeltaMan: invest - Math.round(invest * 0.6),
            statsDelta: { literacy: 9, career: 3, happiness: 2, health: -1 },
            addFlags: ['arc_value_active', 'arc_val_deep'],
            startArcId: 'arc_value_conviction',
            scheduleEvent: {
              eventId: 'arc_val_s2_drawdown',
              arcId: 'arc_value_conviction',
              delayYears: 4,
              windowYears: 3,
            },
            milestoneTag: '공급망 바스켓 집중 투자',
            outcomeText: '단일 기업 리스크를 줄이면서 업황 회복 수혜를 노리는 3종목 바스켓을 짰습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'arc_val_s2_drawdown',
    category: 'market',
    minAge: 30,
    maxAge: 51,
    priority: 10,
    isScheduledOnly: true,
    title: '핵심 보유 기업의 실적 부진과 주가 반토막',
    description:
      '공을 들여 발굴한 기업의 주가가 일시적 원가 상승과 수주 지연 소식에 40% 넘게 빠졌습니다. 저점 매수 기회인지 가치 함정인지 판단해야 합니다.',
    condition: (state) => state.flags.includes('arc_value_active'),
    choices: [
      {
        id: 'arc_val_add_conviction',
        label: '수주 잔고와 현금을 믿고 하락 구간에 추가 매수하기',
        detail: '실적이 반등하면 큰 수익으로 돌아오지만 함정이면 손실이 두 배가 됩니다.',
        effect: (state, market, ctx) => {
          const availableLiquid = state.cashMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1200);
          const winGain = Math.round(invest * 0.65);
          const prob =
            0.56 +
            (state.stats.literacy - 58) * 0.008 +
            (market.regime === 'crash' || market.regime === 'correction' ? 0.08 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_val_s2_drawdown',
            choiceId: 'arc_val_add_conviction',
            successProb: prob,
            ctx,
            preview: {
              cashDeltaMan: -invest,
              krStockDeltaMan: invest,
              statsDelta: { literacy: 5, health: -2 },
              scheduleEvent: {
                eventId: 'arc_val_s3_verdict',
                arcId: 'arc_value_conviction',
                delayYears: 4,
                windowYears: 4,
              },
            },
            success: {
              cashDeltaMan: -invest,
              krStockDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { literacy: 8, happiness: 7, health: -1 },
              addFlags: ['arc_val_tenbagger'],
              scheduleEvent: {
                eventId: 'arc_val_s3_verdict',
                arcId: 'arc_value_conviction',
                delayYears: 4,
                windowYears: 4,
              },
              milestoneTag: '반토막 구간 확신 매수 적중',
              outcomeText:
                invest > 0
                  ? '이듬해 원가가 안정되고 수주가 매출로 찍히며 주가가 매수가 대비 세 배 넘게 뛰어올랐습니다.'
                  : state.krStockMan + state.usStockMan + state.highRiskMan > 0
                    ? '추가 매수 자금은 없었지만 기존 물량을 끝까지 지켜내며 큰 반등을 맞았습니다.'
                    : '추가 투입할 여유 자금은 없었지만 실적 반등 흐름을 끝까지 추적하며 투자 안목을 키웠습니다.',
            },
            failure: {
              cashDeltaMan: -invest,
              statsDelta: { literacy: 3, happiness: -6, health: -4 },
              addFlags: ['arc_val_trap'],
              scheduleEvent: {
                eventId: 'arc_val_s3_verdict',
                arcId: 'arc_value_conviction',
                delayYears: 4,
                windowYears: 4,
              },
              outcomeText:
                invest > 0
                  ? '일시적 부진이 아니라 산업 구조 변화였습니다. 추가 매수 자금까지 함께 묶였습니다.'
                  : '일시적 부진이 아니라 산업 구조 변화였습니다. 추가 투입 현금은 없었지만 기존 물량의 회복이 더뎌졌습니다.',
            },
          });
        },
      },
      {
        id: 'arc_val_trim_half',
        label: '비중을 절반 줄여 리스크를 통제하고 나머지만 장기 보유하기',
        detail: '극단적인 손실은 막으면서 반등 여지는 남겨 둡니다.',
        effect: (state, _market, ctx) => {
          const prob = 0.58 + (state.flags.includes('arc_val_staged') ? 0.08 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_val_s2_drawdown',
            choiceId: 'arc_val_trim_half',
            successProb: prob,
            ctx,
            preview: {
              statsDelta: { literacy: 4, health: 3, happiness: 2 },
              scheduleEvent: {
                eventId: 'arc_val_s3_verdict',
                arcId: 'arc_value_conviction',
                delayYears: 4,
                windowYears: 4,
              },
            },
            success: {
              windfallCashMan: 900,
              statsDelta: { literacy: 5, health: 4, happiness: 5 },
              addFlags: ['arc_val_tenbagger'],
              scheduleEvent: {
                eventId: 'arc_val_s3_verdict',
                arcId: 'arc_value_conviction',
                delayYears: 4,
                windowYears: 4,
              },
              outcomeText: '비중을 줄여 심리적 여유를 찾은 덕분에 남은 절반으로 큰 상승 구간을 끝까지 누렸습니다.',
            },
            failure: {
              cashDeltaMan: -500,
              statsDelta: { literacy: 4, health: 3, happiness: 0 },
              addFlags: ['arc_val_trap'],
              scheduleEvent: {
                eventId: 'arc_val_s3_verdict',
                arcId: 'arc_value_conviction',
                delayYears: 4,
                windowYears: 4,
              },
              outcomeText: '절반을 덜어낸 덕에 파국은 피했지만 남은 물량도 끝내 본전을 회복하지 못했습니다.',
            },
          });
        },
      },
      {
        id: 'arc_val_check_governance',
        label: '주주총회와 공시를 직접 추적하며 경영진 대응을 검증하기',
        detail: '금융감각이 높으면 가치 훼손 여부를 가려내 반전 기회를 잡습니다.',
        effect: (state, _market, ctx) => {
          const prob = 0.56 + (state.stats.literacy - 55) * 0.009;
          return rollDeterministicOutcome({
            state,
            eventId: 'arc_val_s2_drawdown',
            choiceId: 'arc_val_check_governance',
            successProb: prob,
            ctx,
            preview: {
              statsDelta: { literacy: 6, career: 3, health: -2 },
              scheduleEvent: {
                eventId: 'arc_val_s3_verdict',
                arcId: 'arc_value_conviction',
                delayYears: 4,
                windowYears: 4,
              },
            },
            success: {
              windfallCashMan: 1100,
              statsDelta: { literacy: 8, career: 4, happiness: 4 },
              addFlags: ['arc_val_tenbagger', 'knowledge_author'],
              scheduleEvent: {
                eventId: 'arc_val_s3_verdict',
                arcId: 'arc_value_conviction',
                delayYears: 4,
                windowYears: 4,
              },
              outcomeText: '자사주 매입과 구조조정 공시를 확인하고 버텨내며 기업 재평가의 수혜를 고스란히 얻었습니다.',
            },
            failure: {
              cashDeltaMan: -600,
              statsDelta: { literacy: 6, career: 2, happiness: -2 },
              addFlags: ['arc_val_trap'],
              scheduleEvent: {
                eventId: 'arc_val_s3_verdict',
                arcId: 'arc_value_conviction',
                delayYears: 4,
                windowYears: 4,
              },
              outcomeText: '유상증자와 지배구조 악화 공시를 확인하고 뒤늦게 뼈아픈 가치 함정임을 인정했습니다.',
            },
          });
        },
      },
      {
        id: 'arc_val_exit_to_index',
        label: '가치 훼손을 인정하고 매도해 시장 지수 분산으로 되돌리기',
        detail: '개별주 집중의 미련을 접고 체력과 안정을 되찾습니다.',
        effect: {
          cashDeltaMan: -650,
          statsDelta: { health: 5, happiness: 4, literacy: 2 },
          addFlags: ['arc_val_trap'],
          scheduleEvent: {
            eventId: 'arc_val_s3_verdict',
            arcId: 'arc_value_conviction',
            delayYears: 4,
            windowYears: 4,
          },
          outcomeText: '손실을 확정 짓고 나왔지만 개별 종목 뉴스에 밤잠 설치던 피로는 단번에 사라졌습니다.',
        },
      },
    ],
  },
  {
    id: 'arc_val_s3_verdict',
    category: 'market',
    minAge: 35,
    maxAge: 58,
    priority: 10,
    isScheduledOnly: true,
    title: '긴 기다림 끝 기업 가치의 최종 성적표',
    description:
      '수년간 추적해 온 발굴 기업의 운명이 결판났습니다. 장기 집중 투자의 최종 수익과 교훈을 포트폴리오에 반영합니다.',
    condition: (state) => state.flags.includes('arc_value_active'),
    choices: [
      {
        id: 'arc_val_harvest_tenbagger',
        label: '장기 보유 지분을 분할 정리해 은퇴 핵심 자산으로 굳히기',
        detail: '기업 재평가에 성공했다면 텐배거 결실을, 함정이었다면 분산 교훈을 남깁니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_val_tenbagger') &&
              !state.flags.includes('arc_val_trap'));
          return won
            ? {
                windfallCashMan: 4600,
                statsDelta: { literacy: 8, happiness: 8, health: 4 },
                addFlags: ['arc_value_success'],
                removeFlags: ['arc_value_active'],
                milestoneTag: '장기 발굴 텐배거 수확',
                outcomeText: '남들이 외면하던 시절에 모아 둔 지분이 수년 만에 자산의 체급을 완전히 바꿨습니다.',
              }
            : {
                cashDeltaMan: -400,
                statsDelta: { literacy: 5, happiness: 0, health: 2 },
                addFlags: ['arc_value_fail'],
                removeFlags: ['arc_value_active'],
                milestoneTag: '가치 함정 정리와 분산 복귀',
                outcomeText: '싸 보였던 숫자 뒤에 숨은 산업 쇠퇴를 몸으로 겪고 넓은 분산 투자의 값을 새겼습니다.',
              };
        },
      },
      {
        id: 'arc_val_keep_core_stake',
        label: '핵심 지분 절반은 끝까지 남겨 배당과 장기 성장 이어가기',
        detail: '우승 기업이면 복리가 더 커지고, 부진 기업이면 기회비용이 남습니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.flags.includes('arc_val_tenbagger'));
          return won
            ? {
                windfallCashMan: 3400,
                statsDelta: { literacy: 7, career: 4, happiness: 6 },
                addFlags: ['arc_value_success', 'dividend_builder'],
                removeFlags: ['arc_value_active'],
                outcomeText: '투자 원금은 이미 회수한 채 남은 지분에서 매년 배당과 성장을 함께 누립니다.',
              }
            : {
                statsDelta: { literacy: 4, career: 2, happiness: -1 },
                addFlags: ['arc_value_fail'],
                removeFlags: ['arc_value_active'],
                outcomeText: '미련을 못 버리고 남겨 둔 지분이 오랜 기간 계좌의 수익률을 묶어 두었습니다.',
              };
        },
      },
      {
        id: 'arc_val_share_research_note',
        label: '수년간의 기업 분석 기록을 정리해 투자 분석 노트로 남기기',
        detail: '성패를 기록으로 남겨 금융감각과 지식 자산을 함께 키웁니다.',
        effect: (state, _market, ctx) => {
          const won =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.flags.includes('arc_val_tenbagger') &&
              state.stats.literacy >= 50);
          return {
            windfallCashMan: won ? 2800 : 500,
            statsDelta: { literacy: 9, happiness: 5, career: 3 },
            addFlags: [won ? 'arc_value_success' : 'arc_value_fail', 'knowledge_author'],
            removeFlags: ['arc_value_active'],
            outcomeText: won
              ? '성공한 기업 분석 기록을 글로 남기며 리서치 감각과 자산을 함께 수확했습니다.'
              : '실패의 원인을 조목조목 기록한 덕분에 이후 어떤 투자에서도 같은 실수를 반복하지 않았습니다.',
          };
        },
      },
      {
        id: 'arc_val_close_and_rest',
        label: '개별 종목 추적에서 완전히 손을 떼고 마음 편한 분산으로 전환하기',
        detail: '건강과 일상의 평온을 되찾으며 집중 투자 서사를 닫습니다.',
        effect: {
          setAllocation: { cashPct: 30, krStockPct: 20, usStockPct: 50, highRiskPct: 0 },
          statsDelta: { health: 5, happiness: 5, literacy: 2 },
          addFlags: ['arc_value_fail'],
          removeFlags: ['arc_value_active'],
          outcomeText: '개별 공시와 실적 발표에 일희일비하던 습관을 내려놓고 넓은 시장에 올라탔습니다.',
        },
      },
    ],
  },
];
