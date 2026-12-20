import fs from 'node:fs';
import path from 'node:path';
import { BIRTH_TIER_IDS } from '../../apps/web/src/lib/investor-life/birth.js';
import { INVESTOR_LIFE_ENDINGS } from '../../apps/web/src/lib/investor-life/endings.js';
import { LIFE_AXIS_IDS, LIFE_AXIS_LABELS, WEALTH_BAND_IDS, WEALTH_BAND_LABELS } from '../../apps/web/src/lib/investor-life/era-context.js';
import { resolveRepoRoot, writeFileAtomicUtf8 } from './taste.js';
import { round2, type DiagnosisReport } from './evaluator-types.js';

function escapeMdCell(value: string): string {
  const safeVal = typeof value === 'string' ? value : String(value ?? '');
  return safeVal.replace(/\r\n?|\n+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
}

export function formatDiagnosisMarkdown(report: DiagnosisReport): string {
  const lines: string[] = [];
  lines.push('# 투자 인생 시뮬레이션 진단 리포트');
  lines.push('');
  lines.push(
    `생성 시각 ${report.generatedAt} / 시뮬레이션 ${report.runs.toLocaleString('en-US')}판 / 전체 사건 ${report.eventPoolSize}종 / 신호 모드 ${report.liveTelemetryMode === 'blended' ? `하이브리드 (실유저 ${report.liveRuns}판, 가중치 ${report.fitness.liveWeight})` : '봇 단독'}`,
  );
  lines.push('');

  lines.push('## 시뮬레이션 건강도 점수');
  lines.push('');
  lines.push('| 항목 | 점수 | 만점 | 핵심 수치 |');
  lines.push('| --- | ---: | ---: | --- |');
  lines.push(`| 종합 건강도 | **${report.fitness.totalScore}** | 100 | ${report.fitness.liveEngagementIncluded ? '5축 합산' : '4축 85점 기준 100점 정규화'} |`);
  lines.push(`| 선택지 딜레마 | ${report.fitness.choiceDilemmaScore} | 25 | 평균 엔트로피 ${report.metrics.avgChoiceNormalizedEntropy}, 전략 분화 JSD ${report.metrics.avgChoicePersonaJsd}, 쏠림 ${report.metrics.skewedEventCount}건, 저엔트로피(<0.75) ${report.metrics.lowEntropyEventCount}건, 저분화(JSD<0.25) ${report.metrics.lowJsdEventCount}건, 사문화 ${report.metrics.deadChoiceEventCount}건, 해금 경보 ${report.metrics.conditionalChoiceAlertCount}건, 상태모순 ${report.metrics.choiceContextMismatchCount}건, 상식뻔함 ${report.metrics.obviousDilemmaEventCount}건 |`);
  lines.push(`| 사건 노출 커버리지 | ${report.fitness.eventCoverageScore} | 20 | 노출 ${report.metrics.exposedEventCount}/${report.eventPoolSize}종, 미노출 ${report.metrics.zeroExposureEventCount}종, 희소 ${report.rareExposureEvents.length}종, 비고정 최대 노출 ${report.metrics.maxNonMilestoneExposurePct}% |`);
  lines.push(`| 결말 다양성 | ${report.fitness.endingDiversityScore} | 20 | 자연 도달 ${report.metrics.reachedEndingsCount}/${INVESTOR_LIFE_ENDINGS.length}종, 최대 비중 ${report.metrics.maxEndingSharePct}% (${report.metrics.maxEndingId}), 생애축 엔트로피 ${report.metrics.lifeAxisNormalizedEntropy} (최대 ${report.metrics.lifeAxisMaxSharePct}% / 최소 ${report.metrics.lifeAxisMinSharePct}%) |`);
  lines.push(`| 경제 현실성 | ${report.fitness.economicRealismScore} | 20 | 중위 중앙값 ${report.metrics.middleMedianNetWorthMan.toLocaleString('en-US')}만, 10억+ ${report.metrics.over10EokRatePct}%, 하위층 5억+ ${report.metrics.lowerUpwardMobilityRatePct}%, 적자 결말 ${report.metrics.debtWealthBandRatePct}%, 안정형 파산 ${report.metrics.safetyFamilyBankruptcyRatePct}%, 38세 97+ ${report.metrics.age38Stat97PlusRatePct}%, 단조성 ${report.metrics.tierMonotonicPairs}/4, 아크 진입 ${report.metrics.arcEntryRatePct}%/완료 ${report.metrics.arcCompletionRatePct}%, 오류 ${report.metrics.invariantErrorCount}건 |`);
  lines.push(
    `| 실유저 참여도 | ${report.fitness.humanEngagementScore ?? '대기'} | 15 | ${report.fitness.liveEngagementIncluded ? `완주율 ${report.metrics.liveCompletionRatePct ?? 0}%, 긍정 반응 ${report.metrics.livePositiveReactionRatePct ?? 0}%` : `실유저 ${report.liveRuns}판 (20판 미만 미반영)`} |`,
  );
  lines.push('');

  lines.push('## v4.0 250년 생애·수명·몰입 지표');
  lines.push('');
  lines.push('| 지표 | 수치 | 비고 |');
  lines.push('| --- | --- | --- |');
  lines.push(`| 평균 진행 스텝 | ${report.metrics.avgTurns}회 (최소 ${report.metrics.minTurns}, 최대 ${report.metrics.maxTurns}) | 능동 허브 행동, 시간 경과, 돌발 사건 합산 기준 |`);
  lines.push(`| 평균 수명 (60세 은퇴 제외) | 전체 ${report.metrics.avgLifespanAll}세 | 1900~1964 ${report.metrics.avgLifespanPre1965}세 / 1965~2005 ${report.metrics.avgLifespanModern}세 / 2006~2026 ${report.metrics.avgLifespanFuture}세 |`);
  lines.push(`| 60세 은퇴 정산 / 100세+ 장수 | ${report.metrics.retired60RatePct}% / ${report.metrics.cyberLongevityRatePct}% | 선택 은퇴 및 먼 미래 생체 연장 |`);
  lines.push(`| 노후 적자 결말 (` + '`wealthBand=debt`' + `) | ${report.metrics.debtWealthBandRatePct}% (60세 흑자->노후 적자 ${report.metrics.seniorOnsetDebtCount}건) | 권장 4% ~ 9% |`);
  lines.push(`| 개방형 생애축 편중 | 최대 ${report.metrics.lifeAxisMaxSharePct}% / 최소 ${report.metrics.lifeAxisMinSharePct}% (정규화 엔트로피 ${report.metrics.lifeAxisNormalizedEntropy}) | 목표 최대 18% 이하, 최소 4.5% 이상 |`);
  lines.push(`| 열린 결말 고유 제목 / 모순 오류 | ${report.metrics.uniqueOpenEndingTitles}종 / ${report.metrics.openEndingConsistencyErrors}건 | 0건 필수 |`);
  lines.push(`| 결과 문구 / 누적 장부 / 서사 몰입 감사 | ${report.metrics.outcomeConsistencyErrorCount}건 / ${report.metrics.ledgerConsistencyErrorCount}건 / ${report.metrics.storyImmersionErrorCount}건 | 각 0건 필수 |`);
  lines.push(`| 자동 난이도 분화 (investDepth) | 일상형 ${report.metrics.everydayAvgInvestDepth} vs 투자형 ${report.metrics.investorAvgInvestDepth} | 선택 기반 자동 분화 |`);
  lines.push(`| 능동 허브 행동 다양성 | ${report.metrics.hubActionsUsedDistinct}/${report.metrics.hubActionsCatalogSize}종 (판당 ${report.metrics.hubActionsPerRun}회, 최다 \`${report.metrics.hubTopActionId}\` ${report.metrics.hubTopActionSharePct}%) | 미사용 ${report.metrics.hubUnusedActionIds.length}종 (최다 38% 이하 권장) |`);
  lines.push('');

  lines.push('## 최종 자산 구간 분포 및 노후 적자 요약');
  lines.push('');
  lines.push('| 자산 구간 ID | 라벨 | 건수 | 비중 |');
  lines.push('| --- | --- | ---: | ---: |');
  for (const bandId of WEALTH_BAND_IDS) {
    const cnt = report.metrics.wealthBandCounts[bandId] ?? 0;
    const pct = report.runs > 0 ? round2((cnt / report.runs) * 100) : 0;
    lines.push(`| \`${bandId}\` | ${WEALTH_BAND_LABELS[bandId]} | ${cnt} | ${pct}% |`);
  }
  lines.push('');
  lines.push(
    `적자 결말 총 ${report.metrics.wealthBandCounts.debt ?? 0}건(${report.metrics.debtWealthBandRatePct}%) 가운데 60세 시점 흑자였다가 노후(61세+) 적자로 전환된 사례는 ${report.metrics.seniorOnsetDebtCount}건입니다.`,
  );
  lines.push('');

  lines.push('## 10개 삶의 축 분포');
  lines.push('');
  lines.push('| 삶의 축 ID | 라벨 | 건수 | 비중 |');
  lines.push('| --- | --- | ---: | ---: |');
  for (const axisId of LIFE_AXIS_IDS) {
    const cnt = report.metrics.lifeAxisCounts[axisId] ?? 0;
    const pct = report.runs > 0 ? round2((cnt / report.runs) * 100) : 0;
    lines.push(`| \`${axisId}\` | ${LIFE_AXIS_LABELS[axisId]} | ${cnt} | ${pct}% |`);
  }
  lines.push('');

  lines.push('## 우선 개선 과제 TOP 5');
  lines.push('');
  if (report.topBottlenecks.length === 0) {
    lines.push('발견된 주요 병목이 없습니다.');
  } else {
    lines.push('| 순위 | 축 | 대상 | 진단 요약 | 개선 방향 |');
    lines.push('| ---: | --- | --- | --- | --- |');
    for (const b of report.topBottlenecks) {
      lines.push(
        `| ${b.rank} | ${b.axis} | \`${escapeMdCell(b.targetId)}\` | ${escapeMdCell(b.summary)} | ${escapeMdCell(b.suggestedDirection)} |`,
      );
    }
  }
  lines.push('');

  lines.push('## 쏠림 선택지 상위 사건');
  lines.push('');
  if (report.skewedEvents.length === 0) {
    lines.push('선택지 82% 이상 쏠림 사건이 없습니다.');
  } else {
    lines.push('| 사건 ID | 나이 | 지배 선택지 | 비중 | 엔트로피 | 표본 수 |');
    lines.push('| --- | --- | --- | ---: | ---: | ---: |');
    for (const sk of report.skewedEvents.slice(0, 12)) {
      lines.push(
        `| \`${sk.eventId}\` | ${sk.minAge}~${sk.maxAge}세 | \`${sk.dominantChoiceId}\` | ${sk.dominantSharePct}% | ${sk.normalizedEntropy} | ${sk.totalPicks} |`,
      );
    }
  }
  lines.push('');

  lines.push('## 저엔트로피 사건 상위 목록 (정규화 엔트로피 0.75 미만)');
  lines.push('');
  if (report.lowEntropyEvents.length === 0) {
    lines.push('정규화 엔트로피 0.75 미만 사건이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 분류 | 나이 | 지배 선택지 | 비중 | 엔트로피 | 표본 수 |');
    lines.push('| --- | --- | --- | --- | ---: | ---: | ---: |');
    for (const le of report.lowEntropyEvents.slice(0, 20)) {
      lines.push(
        `| \`${le.eventId}\` | ${le.category} | ${le.minAge}~${le.maxAge}세 | \`${le.dominantChoiceId}\` | ${le.dominantSharePct}% | ${le.normalizedEntropy} | ${le.totalPicks} |`,
      );
    }
  }
  lines.push('');

  lines.push('## 전략 분화 저하 사건 상위 목록 (다중 페르소나 JSD 0.25 미만)');
  lines.push('');
  if (report.lowJsdEvents.length === 0) {
    lines.push('다중 페르소나 JSD 0.25 미만 사건이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 분류 | 나이 | 활성 페르소나 | JSD | 엔트로피 | 표본 수 |');
    lines.push('| --- | --- | --- | ---: | ---: | ---: | ---: |');
    for (const lj of report.lowJsdEvents.slice(0, 20)) {
      lines.push(
        `| \`${lj.eventId}\` | ${lj.category} | ${lj.minAge}~${lj.maxAge}세 | ${lj.activePersonas} | ${lj.personaJsd} | ${lj.normalizedEntropy} | ${lj.totalPicks} |`,
      );
    }
  }
  lines.push('');

  lines.push('## 인간 상식 기준 뻔한 딜레마 진단');
  lines.push('');
  if (report.obviousDilemmaEvents.length === 0) {
    lines.push('인간 상식 기준 일방 지배·함정·만장일치 정답 사건이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 유형 | 대상 선택지 | 진단 내용 |');
    lines.push('| --- | --- | --- | --- |');
    for (const ob of report.obviousDilemmaEvents.slice(0, 20)) {
      lines.push(`| \`${escapeMdCell(ob.eventId)}\` | ${ob.kind} | \`${escapeMdCell(ob.choiceId)}\` | ${escapeMdCell(ob.detail)} |`);
    }
  }
  lines.push('');

  lines.push('## 결과 문구·누적 장부·서사 몰입 메타 감사');
  lines.push('');
  lines.push('| 감사 영역 | 위반 건수 | 기준 |');
  lines.push('| --- | ---: | --- |');
  lines.push(`| 결과 문구 정합성 (\`outcomeText\`) | ${report.metrics.outcomeConsistencyErrorCount} | 0건 |`);
  lines.push(`| 누적 장부·스킵 요약·파급 태그 | ${report.metrics.ledgerConsistencyErrorCount} | 0건 |`);
  lines.push(`| 서사 몰입 (인물·기억·복선·결과 비트) | ${report.metrics.storyImmersionErrorCount} | 0건 |`);
  lines.push('');

  lines.push('## 사문화 선택지 상위 사건 (상시 선택지 2% 미만)');
  lines.push('');
  if (report.deadChoiceEvents.length === 0) {
    lines.push('상시 선택지 2% 미만 사문화 사건이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 나이 | 사문화 선택지 | 최소 비중 | 엔트로피 | 표본 수 |');
    lines.push('| --- | --- | --- | ---: | ---: | ---: |');
    for (const dc of report.deadChoiceEvents.slice(0, 12)) {
      lines.push(
        `| \`${dc.eventId}\` | ${dc.minAge}~${dc.maxAge}세 | \`${dc.deadChoiceIds.join(', ')}\` | ${dc.minUnconditionalSharePct}% | ${dc.normalizedEntropy} | ${dc.totalPicks} |`,
      );
    }
  }
  lines.push('');

  lines.push('## 조건부 해금 선택지 경보');
  lines.push('');
  if (report.conditionalChoiceAlerts.length === 0) {
    lines.push('조건부 해금 선택지 이상 항목이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 선택지 ID | 상태 | 노출 수 | 선택률 |');
    lines.push('| --- | --- | --- | ---: | ---: |');
    for (const ca of report.conditionalChoiceAlerts) {
      lines.push(
        `| \`${ca.eventId}\` | \`${ca.choiceId}\` | ${ca.issue} | ${ca.visibleCount} | ${ca.conditionalPickRatePct}% |`,
      );
    }
  }
  lines.push('');

  lines.push('## 10개 멀티챕터 연작 아크 균형');
  lines.push('');
  lines.push('| 아크 ID | 진입 | 완주 | 완주율 | 성공 | 실패 | 성공률 |');
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const arc of report.arcBalanceSummary) {
    lines.push(
      `| \`${arc.arcId}\` | ${arc.entered} | ${arc.completed} | ${arc.completionRatePct}% | ${arc.successCount} | ${arc.failCount} | ${arc.successRatePct}% |`,
    );
  }
  lines.push('');

  lines.push('## 사각지대 미노출 및 희소 노출 사건');
  lines.push('');
  if (report.zeroExposureEvents.length === 0 && report.rareExposureEvents.length === 0) {
    lines.push('미노출 및 희소 노출 사건이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 분류 | 나이 | 우선순위 | 노출 수 |');
    lines.push('| --- | --- | --- | ---: | ---: |');
    for (const ev of [...report.zeroExposureEvents, ...report.rareExposureEvents].slice(0, 20)) {
      lines.push(
        `| \`${ev.eventId}\` | ${ev.category} | ${ev.minAge}~${ev.maxAge}세 | ${ev.priority} | ${ev.exposures} |`,
      );
    }
  }
  lines.push('');

  lines.push('## 출발 분위별 순자산 중앙값');
  lines.push('');
  lines.push('| 출발 분위 | 60세 순자산 중앙값 (만 원) |');
  lines.push('| --- | ---: |');
  for (const tier of BIRTH_TIER_IDS) {
    lines.push(`| ${tier} | ${report.metrics.tierMedianNetWorthMan[tier].toLocaleString('en-US')} |`);
  }
  lines.push('');

  lines.push(`## ${INVESTOR_LIFE_ENDINGS.length}개 결말 분포`);
  lines.push('');
  lines.push('| 결말 ID | 결말명 | 분류 | 건수 | 비중 |');
  lines.push('| --- | --- | --- | ---: | ---: |');
  for (const row of report.endingDistribution) {
    lines.push(`| \`${row.endingId}\` | ${escapeMdCell(row.title)} | ${row.category} | ${row.count} | ${row.sharePct}% |`);
  }
  lines.push('');

  return lines.join('\n');
}

export function writeDiagnosisReports(
  report: DiagnosisReport,
  repoRoot = resolveRepoRoot(),
): { jsonPath: string; mdPath: string } {
  const reportsDir = path.join(repoRoot, 'editorial', 'investor-life-reports');
  fs.mkdirSync(reportsDir, { recursive: true });
  const jsonPath = path.join(reportsDir, 'latest-diagnosis.json');
  const mdPath = path.join(reportsDir, 'latest-diagnosis.md');
  writeFileAtomicUtf8(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
  writeFileAtomicUtf8(mdPath, formatDiagnosisMarkdown(report));
  return { jsonPath, mdPath };
}
