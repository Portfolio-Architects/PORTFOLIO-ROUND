import type { HumanDilemmaIssue } from '../../apps/web/src/lib/investor-life/quality-rules.js';
import type { BirthTierId, LifeAxisId, LifeEventDefinition } from '../../apps/web/src/lib/investor-life/types.js';
import type { InvestorLifeTelemetrySummary } from '../../apps/web/src/lib/queries/investor-life-telemetry.js';
import {
  round2,
  type ArcBalanceRow,
  type BlindSpotEventReport,
  type ConditionalChoiceAlert,
  type DeadChoiceEventReport,
  type DiagnosisBottleneck,
  type EndingDistributionRow,
  type LowEntropyEventReport,
  type LowJsdEventReport,
  type SkewedEventReport,
} from './evaluator-types.js';

export interface DiagnosisBottlenecksInput {
  runs: number;
  activeEvents: readonly LifeEventDefinition[];
  invariantErrorCount: number;
  sampleInvariantErrors: readonly string[];
  skewedEvents: readonly SkewedEventReport[];
  deadChoiceEvents: readonly DeadChoiceEventReport[];
  zeroExposureEvents: readonly BlindSpotEventReport[];
  conditionalChoiceAlerts: readonly ConditionalChoiceAlert[];
  maxEndingShare: number;
  topEnding: EndingDistributionRow;
  debtWealthBandRate: number;
  debtWealthBandRatePct: number;
  seniorOnsetDebtCount: number;
  lifeAxisMaxShare: number;
  lifeAxisMinShare: number;
  lifeAxisMaxId: LifeAxisId;
  lifeAxisMinId: LifeAxisId;
  lifeAxisMaxSharePct: number;
  lifeAxisMinSharePct: number;
  avgChoiceNormalizedEntropy: number;
  lowEntropyEvents: readonly LowEntropyEventReport[];
  choiceContextMismatchCount: number;
  obviousDilemmaEvents: readonly HumanDilemmaIssue[];
  outcomeConsistencyErrorCount: number;
  outcomeAuditViolations: ReadonlyArray<{ eventId: string }>;
  ledgerConsistencyErrorCount: number;
  storyImmersionErrorCount: number;
  storyImmersionStaticViolations: ReadonlyArray<{ eventId: string }>;
  lowJsdEvents: readonly LowJsdEventReport[];
  rareExposureEvents: readonly BlindSpotEventReport[];
  healthyThreshold: number;
  hubUnusedActionIds: readonly string[];
  hubActionsCatalogSize: number;
  hubTopActionSharePct: number;
  hubTopActionId: string;
  evaluatedChoiceEvents: number;
  endingDistribution: readonly EndingDistributionRow[];
  tierMedianNetWorthMan: Record<BirthTierId, number>;
  over10EokRate: number;
  safetyFamilyBankruptcyRate: number;
  arcBalanceSummary: readonly ArcBalanceRow[];
  maxNonMilestoneExposureShare: number;
  age38Stat97PlusRate: number;
  tierMonotonicPairs: number;
  lowerTotal: number;
  lowerUpwardMobilityRate: number;
  liveEngagementIncluded: boolean;
  livePeakDropBucket: string | null;
  liveCompletionRatePct: number | null;
  liveTelemetry: InvestorLifeTelemetrySummary | null;
  liveVotes: number;
}

export function extractTopDiagnosisBottlenecks(input: DiagnosisBottlenecksInput): DiagnosisBottleneck[] {
  const {
    runs, activeEvents, invariantErrorCount, sampleInvariantErrors, skewedEvents, deadChoiceEvents,
    zeroExposureEvents, conditionalChoiceAlerts, maxEndingShare, topEnding, debtWealthBandRate,
    debtWealthBandRatePct, seniorOnsetDebtCount, lifeAxisMaxShare, lifeAxisMinShare, lifeAxisMaxId,
    lifeAxisMinId, lifeAxisMaxSharePct, lifeAxisMinSharePct, avgChoiceNormalizedEntropy, lowEntropyEvents,
    choiceContextMismatchCount, obviousDilemmaEvents, outcomeConsistencyErrorCount, outcomeAuditViolations,
    ledgerConsistencyErrorCount, storyImmersionErrorCount, storyImmersionStaticViolations, lowJsdEvents,
    rareExposureEvents, healthyThreshold, hubUnusedActionIds, hubActionsCatalogSize, hubTopActionSharePct,
    hubTopActionId, evaluatedChoiceEvents, endingDistribution, tierMedianNetWorthMan, over10EokRate,
    safetyFamilyBankruptcyRate, arcBalanceSummary, maxNonMilestoneExposureShare, age38Stat97PlusRate,
    tierMonotonicPairs, lowerTotal, lowerUpwardMobilityRate, liveEngagementIncluded, livePeakDropBucket,
    liveCompletionRatePct, liveTelemetry, liveVotes,
  } = input;
  // Extract TOP 5 priority bottlenecks
  const candidates: Array<Omit<DiagnosisBottleneck, 'rank'>> = [];

  if (invariantErrorCount > 0) {
    candidates.push({
      axis: 'economic_realism',
      severity: 100,
      targetId: 'engine_invariants',
      summary: `시뮬레이션 불변식 오류 ${invariantErrorCount}건 발생 (${sampleInvariantErrors[0] ?? ''})`,
      suggestedDirection: '엔진 잔고·중복 사건·배분 합계 불변식 즉시 복구',
    });
  }

  for (const sk of skewedEvents.slice(0, 3)) {
    candidates.push({
      axis: 'choice_dilemma',
      severity: Math.round(sk.dominantSharePct),
      targetId: sk.eventId,
      summary: `${sk.eventId} 선택지 ${sk.dominantChoiceId} 쏠림 ${sk.dominantSharePct}% (엔트로피 ${sk.normalizedEntropy})`,
      suggestedDirection: `사건 트레이드오프 재설계 또는 choiceStatOverrides로 비주류 선택지 보상을 보강해 가짜 딜레마 해소`,
    });
  }

  const skewedIdSet = new Set(skewedEvents.map((s) => s.eventId));
  for (const dc of deadChoiceEvents.filter((d) => !skewedIdSet.has(d.eventId)).slice(0, 3)) {
    candidates.push({
      axis: 'choice_dilemma',
      severity: Math.round(68 - dc.minUnconditionalSharePct * 4),
      targetId: dc.eventId,
      summary: `${dc.eventId} 상시 선택지 ${dc.deadChoiceIds.join(', ')} 선택률 ${dc.minUnconditionalSharePct}% (엔트로피 ${dc.normalizedEntropy})`,
      suggestedDirection: '지배당하는 허수아비 선택지에 현실적 트레이드오프 보상 또는 확률 유혹 분기 부여',
    });
  }

  if (zeroExposureEvents.length > 0) {
    const sampleIds = zeroExposureEvents.slice(0, 5).map((e) => e.eventId);
    candidates.push({
      axis: 'event_coverage',
      severity: Math.min(92, 60 + zeroExposureEvents.length * 2),
      targetId: sampleIds.join(', '),
      summary: `노출 0건 사각 사건 ${zeroExposureEvents.length}개 (${sampleIds.join(', ')})`,
      suggestedDirection: 'eventWeightOverrides 상향 또는 사각 구간 조건 완화·선언형 사건 보강',
    });
  }

  for (const ca of conditionalChoiceAlerts.slice(0, 2)) {
    candidates.push({
      axis: 'choice_dilemma',
      severity: ca.issue === 'never_visible' ? 72 : 62,
      targetId: `${ca.eventId}:${ca.choiceId}`,
      summary: `조건부 선택지 ${ca.eventId}:${ca.choiceId} 상태 이상 (${ca.issue}, 노출 ${ca.visibleCount}회 중 ${ca.conditionalPickRatePct}%)`,
      suggestedDirection: '해금 선택지가 100% 공짜 정답이거나 3% 미만 함정이 되지 않도록 트레이드오프 조정',
    });
  }

  if (maxEndingShare > 0.14) {
    candidates.push({
      axis: 'ending_diversity',
      severity: Math.round(55 + (maxEndingShare - 0.14) * 150),
      targetId: topEnding.endingId,
      summary: `단일 결말 ${topEnding.endingId}(${topEnding.title}) 비중 ${topEnding.sharePct}% 집중 (기준 14% 이하)`,
      suggestedDirection: '결말 분포 편중 완화를 위해 스탯 체감·소득 감쇠 또는 사건 가중치 분산',
    });
  }

  if (runs >= 500) {
    if (debtWealthBandRate > 0.11) {
      candidates.push({
        axis: 'economic_realism',
        severity: Math.min(94, Math.round(72 + (debtWealthBandRate - 0.11) * 180)),
        targetId: 'senior_debt_band_rate',
        summary: `최종 적자 결말(wealthBand=debt) 비율 ${debtWealthBandRatePct}% (권장 4~9%, 60세 흑자->노후 적자 ${seniorOnsetDebtCount}건)`,
        suggestedDirection:
          '노후 기초연금·소비 축소·무담보 적자 방지 및 바이오 시술 진입 조건을 정비해 60세 이후 비현실적 부채 누적 차단',
      });
    }
    if (lifeAxisMaxShare > 0.2 || lifeAxisMinShare < 0.04) {
      candidates.push({
        axis: 'ending_diversity',
        severity: Math.min(
          90,
          Math.round(
            68 +
              Math.max(0, lifeAxisMaxShare - 0.2) * 160 +
              Math.max(0, 0.04 - lifeAxisMinShare) * 200,
          ),
        ),
        targetId: lifeAxisMaxShare > 0.2 ? lifeAxisMaxId : lifeAxisMinId,
        summary: `개방형 생애축 편중 — 최대 ${lifeAxisMaxId} ${lifeAxisMaxSharePct}% (기준 18% 이하) / 최소 ${lifeAxisMinId} ${lifeAxisMinSharePct}% (기준 4.5% 이상)`,
        suggestedDirection:
          'open-ending.ts 생애축 가중치 중복 합산 제거 및 유입 사건 선택지 트레이드오프 균형화',
      });
    }
    if (avgChoiceNormalizedEntropy < 0.89) {
      const topLowIds = lowEntropyEvents.slice(0, 4).map((e) => e.eventId);
      candidates.push({
        axis: 'choice_dilemma',
        severity: Math.min(88, Math.round(66 + (0.89 - avgChoiceNormalizedEntropy) * 220)),
        targetId: topLowIds.join(', ') || 'choice_entropy',
        summary: `평균 선택지 엔트로피 ${round2(avgChoiceNormalizedEntropy)} (목표 0.90+, 0.75 미만 저엔트로피 ${lowEntropyEvents.length}건)`,
        suggestedDirection: `하위 저엔트로피 사건(${topLowIds.join(', ')})의 우위 선택지 기회비용 보강 및 비주류 선택지 균형 조정`,
      });
    }
    if (choiceContextMismatchCount > 0) {
      candidates.push({
        axis: 'choice_dilemma',
        severity: Math.min(92, 68 + Math.round(Math.log10(choiceContextMismatchCount + 1) * 10)),
        targetId: 'choice_context_mismatch',
        summary: `실행 중 상태-라벨 모순 선택지 노출 ${choiceContextMismatchCount}건 (무부채 상환·무주식 매도 등)`,
        suggestedDirection: '해당 선택지 라벨을 state 기반 동적 함수로 전환하고 무현금·무부채 분기 문구 정합성 확보',
      });
    }
    if (obviousDilemmaEvents.length > 0) {
      const ids = [...new Set(obviousDilemmaEvents.map((e) => e.eventId))].slice(0, 4);
      candidates.push({
        axis: 'choice_dilemma',
        severity: Math.min(88, 66 + obviousDilemmaEvents.length * 4),
        targetId: ids.join(', '),
        summary: `인간 상식 기준 뻔한 딜레마(일방 지배·함정·만장일치 정답) ${obviousDilemmaEvents.length}건 (${ids.join(', ')})`,
        suggestedDirection: '지배당하는 선택지의 현실 기회비용·보상을 보강하고 정답 쏠림 선택지에 체감 비용을 부여해 회색지대 딜레마 확보',
      });
    }
    if (outcomeConsistencyErrorCount > 0) {
      const ids = [...new Set(outcomeAuditViolations.map((v) => v.eventId))].slice(0, 4);
      candidates.push({
        axis: 'choice_dilemma',
        severity: Math.min(95, 74 + outcomeConsistencyErrorCount * 2),
        targetId: ids.join(', ') || 'outcome_text_consistency',
        summary: `결과 문구(outcomeText) 상태·수치 정합성 위반 ${outcomeConsistencyErrorCount}건 (${ids.join(', ')})`,
        suggestedDirection: '무현금 실패 분기·무부채 상환·무주식 매도 결과 문구를 실제 변동과 일치하게 분기 처리',
      });
    }
    if (ledgerConsistencyErrorCount > 0) {
      candidates.push({
        axis: 'economic_realism',
        severity: Math.min(96, 76 + ledgerConsistencyErrorCount * 3),
        targetId: 'cumulative_ledger_consistency',
        summary: `누적 장부·스킵 요약·파급 태그 정합성 위반 ${ledgerConsistencyErrorCount}건`,
        suggestedDirection: '누적 장부 보존 법칙과 연령·연금·시대 조건별 스킵 요약 및 파급 태그 규칙 보정',
      });
    }
    if (storyImmersionErrorCount > 0) {
      const ids = [...new Set(storyImmersionStaticViolations.map((v) => v.eventId))].slice(0, 4);
      candidates.push({
        axis: 'choice_dilemma',
        severity: Math.min(94, 72 + storyImmersionErrorCount * 3),
        targetId: ids.join(', ') || 'story_immersion_consistency',
        summary: `서사 몰입(인물·기억·복선·결과 비트) 정합성 위반 ${storyImmersionErrorCount}건`,
        suggestedDirection: '화자·조사·연령·시대·톤-헤드라인 불일치를 story-immersion.ts에서 제거',
      });
    }
    const severeLowJsd = lowJsdEvents.filter((e) => e.personaJsd < 0.16);
    if (severeLowJsd.length > 0) {
      const ids = severeLowJsd.slice(0, 4).map((e) => e.eventId);
      candidates.push({
        axis: 'choice_dilemma',
        severity: Math.min(76, 56 + severeLowJsd.length * 4),
        targetId: ids.join(', '),
        summary: `다중 페르소나 전략 분화 저하 사건(JSD < 0.16) ${severeLowJsd.length}건 (${ids.join(', ')})`,
        suggestedDirection: '선택지별 스탯·자산·리스크 축을 명확히 분리해 전략 페르소나별 의미 있는 선택 분화 확보',
      });
    }
    if (rareExposureEvents.length > 0) {
      const rareIds = rareExposureEvents.slice(0, 4).map((e) => e.eventId);
      candidates.push({
        axis: 'event_coverage',
        severity: Math.min(78, 56 + rareExposureEvents.length * 4),
        targetId: rareIds.join(', '),
        summary: `희소 노출 사건 ${rareExposureEvents.length}건 (${healthyThreshold}회 미만: ${rareIds.join(', ')})`,
        suggestedDirection: '희소 사건의 연령·연도 범위 및 우선순위·조건을 완화해 자연 노출 확보',
      });
    }
    if (runs >= 1000 && hubUnusedActionIds.length > 0) {
      candidates.push({
        axis: 'event_coverage',
        severity: Math.min(72, 52 + hubUnusedActionIds.length * 3),
        targetId: hubUnusedActionIds.slice(0, 4).join(', '),
        summary: `능동 허브 미사용 행동 ${hubUnusedActionIds.length}/${hubActionsCatalogSize}종 (${hubUnusedActionIds.slice(0, 4).join(', ')})`,
        suggestedDirection: '페르소나 허브 성향과 행동 효용을 정비해 전 허브 행동이 자연스럽게 선택되도록 균형화',
      });
    }
    if (runs >= 1000 && hubTopActionSharePct > 38) {
      candidates.push({
        axis: 'economic_realism',
        severity: Math.min(74, Math.round(54 + (hubTopActionSharePct - 38) * 1.5)),
        targetId: hubTopActionId || 'hub_action_concentration',
        summary: `능동 허브 단일 행동 ${hubTopActionId} 집중도 ${hubTopActionSharePct}% (권장 38% 이하)`,
        suggestedDirection: '반복 행동 체감 곡선 도입 및 허브 4축 행동 보상 다변화',
      });
    }
    if (runs >= 2000 && evaluatedChoiceEvents < activeEvents.length) {
      const missingEvalCount = activeEvents.length - evaluatedChoiceEvents;
      candidates.push({
        axis: 'event_coverage',
        severity: Math.min(72, 55 + missingEvalCount * 4),
        targetId: 'unevaluated_choice_events',
        summary: `전략 봇 표본 부족으로 선택지 딜레마 미평가 사건 ${missingEvalCount}건 (${evaluatedChoiceEvents}/${activeEvents.length})`,
        suggestedDirection: '미평가 사건의 조건·우선순위를 완화해 전략 봇 10회 이상 표본 확보',
      });
    }
    const lowReachEndings = endingDistribution.filter((e) => e.count > 0 && e.sharePct < 0.35);
    if (lowReachEndings.length > 0) {
      const sampleLow = lowReachEndings
        .slice(-4)
        .reverse()
        .map((e) => `${e.endingId}(${e.sharePct}%)`);
      candidates.push({
        axis: 'ending_diversity',
        severity: Math.min(76, 54 + lowReachEndings.length * 3),
        targetId: lowReachEndings
          .slice(-3)
          .reverse()
          .map((e) => e.endingId)
          .join(', '),
        summary: `하위 도달 결말 ${lowReachEndings.length}종 (< 0.35%: ${sampleLow.join(', ')})`,
        suggestedDirection: '은퇴 후 소득 초기화 등 v4.0 조건 충돌 해소 및 결말 판정 임계치 보정',
      });
    }
    if (tierMedianNetWorthMan.middle < 35000 || tierMedianNetWorthMan.middle > 42000) {
      candidates.push({
        axis: 'economic_realism',
        severity: 74,
        targetId: 'middle_median_net_worth',
        summary: `중위 출발 60세 순자산 중앙값 ${tierMedianNetWorthMan.middle.toLocaleString('en-US')}만 (권장 3.5~4.2억)`,
        suggestedDirection: '소득 감쇠·생활비·주거비 곡선을 조정해 중위 3.5~4.2억 기준선 유지',
      });
    }
    if (over10EokRate < 0.1 || over10EokRate > 0.15) {
      candidates.push({
        axis: 'economic_realism',
        severity: 70,
        targetId: 'over_10eok_rate',
        summary: `전체 10억 이상 달성률 ${round2(over10EokRate * 100)}% (권장 10~15%)`,
        suggestedDirection: '상위 복리 수익률과 고소득 감쇠 구간 균형 조정',
      });
    }
    if (safetyFamilyBankruptcyRate >= 0.06) {
      candidates.push({
        axis: 'economic_realism',
        severity: 85,
        targetId: 'safety_family_bankruptcy',
        summary: `안정 가족형 파산율 ${round2(safetyFamilyBankruptcyRate * 100)}% (기준 6% 미만)`,
        suggestedDirection: '주거비 DSR 안전장치 및 보수적 선택지 부채 함정 점검',
      });
    }
    for (const arc of arcBalanceSummary) {
      if (arc.entered >= 40 && arc.completionRatePct < 88) {
        candidates.push({
          axis: 'ending_diversity',
          severity: 66,
          targetId: `${arc.arcId}_completion`,
          summary: `연작 아크 ${arc.arcId} 완주율 저하 ${arc.completionRatePct}% (${arc.completed}/${arc.entered})`,
          suggestedDirection: '중도 파산·노령 지연으로 결말에 못 닿는 아크 부채 충격과 단계 간격 완화',
        });
      }
      if (arc.completed >= 40 && (arc.successRatePct < 28 || arc.successRatePct > 75)) {
        candidates.push({
          axis: 'ending_diversity',
          severity: 64,
          targetId: arc.arcId,
          summary: `연작 아크 ${arc.arcId} 성공률 편중 ${arc.successRatePct}% (${arc.successCount}/${arc.completed})`,
          suggestedDirection: '중간 단계 분기 난이도와 성공·실패 확률 보정으로 쌍둥이 결말 균형 확보',
        });
      }
    }
    if (maxNonMilestoneExposureShare > 0.65) {
      candidates.push({
        axis: 'event_coverage',
        severity: 62,
        targetId: 'non_milestone_overexposure',
        summary: `비고정 사건 최대 노출률 ${round2(maxNonMilestoneExposureShare * 100)}% (기준 65% 이하)`,
        suggestedDirection: '상위 과다 노출 일반 사건의 eventWeightOverrides 하향 분산',
      });
    }
  }

  const deadEndings = endingDistribution.filter((e) => e.count === 0);
  if (deadEndings.length > 0) {
    const sampleDead = deadEndings.slice(0, 4).map((e) => e.endingId);
    candidates.push({
      axis: 'ending_diversity',
      severity: Math.min(88, 52 + deadEndings.length * 4),
      targetId: sampleDead.join(', '),
      summary: `${runs}판 자연 플레이 미도달 결말 ${deadEndings.length}종 (${sampleDead.join(', ')})`,
      suggestedDirection: '해당 결말 연결 사건 가중치 상향 또는 선언형 분기 사건 추가',
    });
  }

  if (age38Stat97PlusRate > 0.05) {
    candidates.push({
      axis: 'economic_realism',
      severity: Math.round(65 + age38Stat97PlusRate * 80),
      targetId: 'stat_scaling_age38',
      summary: `38세 조기 스탯 97+ 포화 비율 ${(age38Stat97PlusRate * 100).toFixed(1)}%`,
      suggestedDirection: 'tuning.json statScaling 70+ 구간 계수 하향 조정',
    });
  }

  if (tierMonotonicPairs < 4) {
    candidates.push({
      axis: 'economic_realism',
      severity: 80,
      targetId: 'tier_monotonicity',
      summary: `출발 분위별 순자산 중앙값 단조성 ${tierMonotonicPairs}/4 구간 유지`,
      suggestedDirection: '소득 감쇠 및 출발 분위별 현금흐름 밸런스 재조정',
    });
  }

  if (lowerTotal > 0 && (lowerUpwardMobilityRate < 0.08 || lowerUpwardMobilityRate > 0.32)) {
    const pct = round2(lowerUpwardMobilityRate * 100);
    candidates.push({
      axis: 'economic_realism',
      severity: lowerUpwardMobilityRate < 0.08 ? 82 : 76,
      targetId: 'lower_upward_mobility',
      summary: `하위 출발층 5억 이상 달성 비율 ${pct}% (권장 범위 12~28%)`,
      suggestedDirection:
        lowerUpwardMobilityRate > 0.32
          ? '소득 감쇠·생활비·선택지 기회비용 강화로 현실적 난이도 조정'
          : '하위 출발층 역전 기회 사건 가중치 상향',
    });
  }

  if (liveEngagementIncluded && livePeakDropBucket) {
    candidates.push({
      axis: 'human_engagement',
      severity: 84,
      targetId: `funnel_${livePeakDropBucket}`,
      summary: `실유저 최다 이탈 구간 ${livePeakDropBucket}세 (전체 완주율 ${liveCompletionRatePct ?? 0}%)`,
      suggestedDirection: `${livePeakDropBucket}세 구간에 흥미로운 분기 사건 보강 및 반복 사건 비중 축소`,
    });
  }

  if (liveEngagementIncluded && liveTelemetry && liveVotes >= 10) {
    const byEnding = Array.isArray(liveTelemetry.reactions?.byEnding)
      ? liveTelemetry.reactions.byEnding
      : [];
    const predictableEndings = byEnding
      .filter(
        (e) =>
          Boolean(e) &&
          typeof e.endingId === 'string' &&
          typeof e.total === 'number' &&
          Number.isFinite(e.total) &&
          e.total >= 5 &&
          typeof e.predictable === 'number' &&
          Number.isFinite(e.predictable) &&
          e.predictable / e.total >= 0.45,
      )
      .sort(
        (a, b) =>
          b.predictable / b.total - a.predictable / a.total ||
          a.endingId.localeCompare(b.endingId),
      );
    if (predictableEndings[0]) {
      const pe = predictableEndings[0];
      candidates.push({
        axis: 'human_engagement',
        severity: 82,
        targetId: pe.endingId,
        summary: `엔딩 ${pe.endingId}의 뻔했다 반응 비율 ${((pe.predictable / pe.total) * 100).toFixed(1)}%`,
        suggestedDirection: '해당 결말 직전 중반 사건 다양성과 반전 선택지 보강',
      });
    }
  }

  const topBottlenecks: DiagnosisBottleneck[] = candidates
    .sort(
      (a, b) =>
        b.severity - a.severity ||
        a.axis.localeCompare(b.axis) ||
        a.targetId.localeCompare(b.targetId),
    )
    .slice(0, 5)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));
  return topBottlenecks;
}
