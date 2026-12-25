import {
  PIPELINE_AXIS_LABELS,
  type EditorialStyleBenchmarkMetrics,
  type FeedbackLoopMetrics,
  type GoldenBenchmarkMetrics,
  type PipelineAxisScore,
  type PipelineBottleneck,
  type PipelineRsiBudgets,
  type PipelineScoreBreakdown,
  type PipelineShellChecksMetrics,
  type PrefilterBenchmarkMetrics,
  type TasteWiringMetrics,
} from './types.js';

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const rounded = Number(val.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

export function computePipelineScore(input: {
  budgets: PipelineRsiBudgets;
  golden: GoldenBenchmarkMetrics;
  prefilter: PrefilterBenchmarkMetrics;
  editorialStyle: EditorialStyleBenchmarkMetrics;
  tasteWiring: TasteWiringMetrics;
  feedbackLoop: FeedbackLoopMetrics;
  shellChecks: PipelineShellChecksMetrics;
}): PipelineScoreBreakdown {
  const { budgets, golden, prefilter, editorialStyle, tasteWiring, feedbackLoop, shellChecks } =
    input;
  const shellIncluded = shellChecks.status !== 'skipped';

  // Axis 1: Golden Benchmark & Hard Gates (25 pts)
  let goldenScore = (golden.accuracyPct / 100) * 25;
  if (!Number.isFinite(golden.publicIsolationViolations)) {
    goldenScore -= 10;
  } else if (golden.publicIsolationViolations > 0) {
    goldenScore -= Math.min(10, golden.publicIsolationViolations * 5);
  }
  goldenScore = round2(clamp(goldenScore, 0, 25));

  // Axis 2: Stage 2 Prefilter F1 & Trigger Pattern Classification (20 pts)
  const patternMismatchCount = prefilter.patternMismatchIds?.length ?? 0;
  const prefilterScore = round2(
    clamp((prefilter.f1Pct / 100) * 20 - Math.min(3, patternMismatchCount * 0.75), 0, 20),
  );

  // Axis 3: Editorial Style Guard (20 pts)
  let styleScore = (editorialStyle.recallPct / 100) * 15;
  styleScore += editorialStyle.titleSanitizerPassed ? 2 : 0;
  styleScore += clamp(3 - editorialStyle.falsePositives * 1.5, 0, 3);
  styleScore = round2(clamp(styleScore, 0, 20));

  // Axis 4: Prompt & Taste Wiring (20 pts)
  let wiringScore = 0;
  if (tasteWiring.agentsMdPresent) {
    wiringScore += tasteWiring.agentsMdTruncated ? 2 : 4;
  }
  if (tasteWiring.tasteProfilePresent && tasteWiring.tasteProfileValid) {
    wiringScore += tasteWiring.formattedProfileTruncated ? 2 : 4;
  }
  if (tasteWiring.stage2RerankTasteWired) wiringScore += 4;
  if (tasteWiring.stage3SystemPromptTasteWired) wiringScore += 4;
  if (tasteWiring.writingOnlyZeroUiLeak) wiringScore += 2;
  if (tasteWiring.promptWritingChoiceSharePct >= budgets.minWritingChoiceShareInPromptPct) {
    wiringScore += 2;
  } else {
    wiringScore += round2(
      (tasteWiring.promptWritingChoiceSharePct /
        Math.max(1, budgets.minWritingChoiceShareInPromptPct)) *
        2,
    );
  }
  wiringScore = round2(clamp(wiringScore, 0, 20));

  // Axis 5: Feedback Loop & Hygiene (10 pts)
  let feedbackScore = 0;
  if (feedbackLoop.stateSchemaValid) feedbackScore += 4;
  const choiceExcess =
    Number.isFinite(tasteWiring.choiceLogCount) && Number.isFinite(budgets.maxChoiceLogEntries)
      ? Math.max(0, tasteWiring.choiceLogCount - budgets.maxChoiceLogEntries)
      : Number.POSITIVE_INFINITY;
  feedbackScore += choiceExcess === 0 ? 3 : clamp(3 - choiceExcess * 0.25, 1, 3);
  if (Number.isFinite(feedbackLoop.pendingEditLogCount) && feedbackLoop.pendingEditLogCount === 0) {
    feedbackScore += 2;
  } else if (Number.isFinite(feedbackLoop.pendingEditLogCount)) {
    feedbackScore += clamp(2 - feedbackLoop.pendingEditLogCount * 0.25, 0.5, 2);
  } else {
    feedbackScore += 0.5;
  }
  feedbackScore += feedbackLoop.promotableHypothesisCount === 0 ? 1 : 0.5;
  if (typeof feedbackLoop.editLogMinerRecallPct === 'number') {
    if (!Number.isFinite(feedbackLoop.editLogMinerRecallPct)) {
      feedbackScore -= 1.5;
    } else if (feedbackLoop.editLogMinerRecallPct < 100) {
      feedbackScore -= Math.min(1.5, ((100 - feedbackLoop.editLogMinerRecallPct) / 100) * 2);
    }
  }
  if (typeof feedbackLoop.editLogMinerFalsePositives === 'number') {
    if (!Number.isFinite(feedbackLoop.editLogMinerFalsePositives)) {
      feedbackScore -= 1.5;
    } else if (feedbackLoop.editLogMinerFalsePositives > 0) {
      feedbackScore -= Math.min(1.5, feedbackLoop.editLogMinerFalsePositives * 0.75);
    }
  }
  feedbackScore = round2(clamp(feedbackScore, 0, 10));

  // Axis 6: Shell Checks (optional 5 pts)
  const shellMax = shellIncluded ? 5 : 0;
  let shellScore = 0;
  if (shellIncluded) {
    if (shellChecks.typecheckPassed) shellScore += 2;
    if (shellChecks.status === 'passed') shellScore += 3;
  }
  shellScore = round2(clamp(shellScore, 0, shellMax));

  const axes: PipelineAxisScore[] = [
    {
      id: 'golden_gates',
      label: PIPELINE_AXIS_LABELS.golden_gates,
      score: goldenScore,
      maxScore: 25,
      summary: `통과 ${golden.passedCases}/${golden.totalCases} (${golden.accuracyPct}%), 공개 격리 위반 ${golden.publicIsolationViolations}건`,
    },
    {
      id: 'prefilter_signal',
      label: PIPELINE_AXIS_LABELS.prefilter_signal,
      score: prefilterScore,
      maxScore: 20,
      summary: `정밀도 ${prefilter.precisionPct}%, 재현율 ${prefilter.recallPct}%, F1 ${prefilter.f1Pct}%${typeof prefilter.patternAccuracyPct === 'number' ? `, 패턴 분류 ${prefilter.patternAccuracyPct}%` : ''}`,
    },
    {
      id: 'editorial_style',
      label: PIPELINE_AXIS_LABELS.editorial_style,
      score: styleScore,
      maxScore: 20,
      summary: `위반 탐지 ${editorialStyle.detectedViolationProbes}/${editorialStyle.violationProbeCount} (${editorialStyle.recallPct}%), 오탐 ${editorialStyle.falsePositives}건`,
    },
    {
      id: 'taste_wiring',
      label: PIPELINE_AXIS_LABELS.taste_wiring,
      score: wiringScore,
      maxScore: 20,
      summary: `글쓰기 선택 비중 ${tasteWiring.promptWritingChoiceSharePct}%, 2단계 리랭커 ${tasteWiring.stage2RerankTasteWired ? '연동' : '미연동'}, 절단 ${tasteWiring.agentsMdTruncated || tasteWiring.formattedProfileTruncated ? '감지' : '없음'}`,
    },
    {
      id: 'feedback_loop',
      label: PIPELINE_AXIS_LABELS.feedback_loop,
      score: feedbackScore,
      maxScore: 10,
      summary: `미처리 수정 로그 ${feedbackLoop.pendingEditLogCount}건, 승격 대기 ${feedbackLoop.promotableHypothesisCount}건, 선택 로그 ${tasteWiring.choiceLogCount}/${budgets.maxChoiceLogEntries}건`,
    },
    ...(shellIncluded
      ? [
          {
            id: 'pipeline_tests' as const,
            label: PIPELINE_AXIS_LABELS.pipeline_tests,
            score: shellScore,
            maxScore: 5,
            summary: `타입체크 ${shellChecks.typecheckPassed ? '통과' : '실패'}, 테스트 ${shellChecks.testsPassed}통과/${shellChecks.testsFailed}실패`,
          },
        ]
      : []),
  ];

  const coreRawScore = round2(goldenScore + prefilterScore + styleScore + wiringScore + feedbackScore);
  const coreRawMaxScore = 95;
  const coreInProcessScore = round2((coreRawScore / coreRawMaxScore) * 100);

  const rawScore = round2(axes.reduce((sum, a) => sum + a.score, 0));
  const rawMaxScore = axes.reduce((sum, a) => sum + a.maxScore, 0);
  const totalScore = rawMaxScore > 0 ? round2((rawScore / rawMaxScore) * 100) : 0;

  return {
    totalScore,
    coreInProcessScore,
    rawScore,
    rawMaxScore,
    evaluationMode: shellIncluded ? 'full_with_shell' : 'in_process_fast',
    axes,
  };
}

export function extractPipelineBottlenecks(input: {
  budgets: PipelineRsiBudgets;
  golden: GoldenBenchmarkMetrics;
  prefilter: PrefilterBenchmarkMetrics;
  editorialStyle: EditorialStyleBenchmarkMetrics;
  tasteWiring: TasteWiringMetrics;
  feedbackLoop: FeedbackLoopMetrics;
  shellChecks: PipelineShellChecksMetrics;
}): PipelineBottleneck[] {
  const { budgets, golden, prefilter, editorialStyle, tasteWiring, feedbackLoop, shellChecks } =
    input;
  const items: Array<Omit<PipelineBottleneck, 'rank'>> = [];

  if (
    !Number.isFinite(golden.accuracyPct) ||
    golden.accuracyPct < budgets.minGoldenPassRatePct ||
    !Number.isFinite(golden.publicIsolationViolations) ||
    golden.publicIsolationViolations > 0
  ) {
    items.push({
      id: 'pipe_golden_regression',
      axis: 'golden_gates',
      severity: 'critical',
      impactScore: 98,
      title: '골든 벤치마크 또는 공개 필드 격리 불변식 실패',
      metric: `정확도 ${golden.accuracyPct}% (실패 ${golden.failedCaseIds.join(', ') || '없음'})`,
      evidence: `실패 케이스: ${golden.failedCaseIds.join(', ')}`,
      recommendedAction: 'packages/pipeline/src/ai/gates.ts 와 master/resolver.ts 검증 로직을 복구한다.',
      targetFiles: ['packages/pipeline/src/ai/gates.ts', 'packages/pipeline/src/master/resolver.ts'],
    });
  }

  if (!Number.isFinite(prefilter.f1Pct) || prefilter.f1Pct < budgets.minPrefilterF1Pct) {
    items.push({
      id: 'pipe_prefilter_f1_low',
      axis: 'prefilter_signal',
      severity: 'high',
      impactScore: 84,
      title: '2단계 비대칭 압력 프리필터 F1 기준 미달',
      metric: `F1 ${prefilter.f1Pct}% (목표 ${budgets.minPrefilterF1Pct}% 이상)`,
      evidence: `누락 신호 ${prefilter.missedPositiveIds.join(', ') || '없음'} / 노이즈 통과 ${prefilter.leakedNoiseIds.join(', ') || '없음'}`,
      recommendedAction: 'packages/pipeline/src/filter/prefilter.ts 정규식과 노이즈 제외 패턴을 보강한다.',
      targetFiles: ['packages/pipeline/src/filter/prefilter.ts'],
    });
  }

  if ((prefilter.patternMismatchIds?.length ?? 0) > 0) {
    items.push({
      id: 'pipe_prefilter_pattern_mismatch',
      axis: 'prefilter_signal',
      severity: 'medium',
      impactScore: 72,
      title: '2단계 프리필터 트리거 패턴 분류 불일치',
      metric: `패턴 정확도 ${prefilter.patternAccuracyPct ?? 0}% (불일치 ${prefilter.patternMismatchIds?.length ?? 0}건)`,
      evidence: prefilter.patternMismatchIds?.join(', ') ?? '',
      recommendedAction:
        'packages/pipeline/src/filter/prefilter.ts 의 4대 트리거 패턴 가중치와 정규식을 조정한다.',
      targetFiles: ['packages/pipeline/src/filter/prefilter.ts'],
    });
  }

  if (
    !Number.isFinite(editorialStyle.recallPct) ||
    editorialStyle.recallPct < budgets.minStyleGuardRecallPct ||
    !Number.isFinite(editorialStyle.falsePositives) ||
    editorialStyle.falsePositives > budgets.maxStyleFalsePositiveCount
  ) {
    items.push({
      id: 'pipe_editorial_style_guard_gap',
      axis: 'editorial_style',
      severity: 'high',
      impactScore: 82,
      title: 'AGENTS 문체 감사 탐지율 미달 또는 오탐 발생',
      metric: `탐지율 ${editorialStyle.recallPct}%, 오탐 ${editorialStyle.falsePositives}건`,
      evidence: `미탐지 ${editorialStyle.missedProbeIds.join(', ') || '없음'} / 오탐 ${editorialStyle.falsePositiveSampleIds.join(', ') || '없음'}`,
      recommendedAction: 'packages/pipeline/src/ai/editorial-style.ts 규칙 패턴의 정밀도와 재현율을 조정한다.',
      targetFiles: ['packages/pipeline/src/ai/editorial-style.ts', 'AGENTS.md'],
    });
  }

  if (!tasteWiring.tasteProfileValid || !feedbackLoop.stateSchemaValid) {
    items.push({
      id: 'pipe_taste_schema_invalid',
      axis: 'taste_wiring',
      severity: 'critical',
      impactScore: 95,
      title: '취향 프로필 또는 파이프라인 RSI 상태 JSON 스키마 오류',
      metric: `tasteProfile=${tasteWiring.tasteProfileValid}, state=${feedbackLoop.stateSchemaValid}`,
      evidence: 'editorial/taste-profile.json 또는 editorial/pipeline-rsi-state.json 파싱 실패',
      recommendedAction: '손상된 JSON 파일을 스키마 규격에 맞게 복구한다.',
      targetFiles: ['editorial/taste-profile.json', 'editorial/pipeline-rsi-state.json'],
    });
  }

  if (tasteWiring.agentsMdTruncated || tasteWiring.formattedProfileTruncated) {
    items.push({
      id: 'pipe_prompt_truncation_detected',
      axis: 'taste_wiring',
      severity: 'high',
      impactScore: 80,
      title: '프롬프트 주입 과정에서 AGENTS 또는 취향 프로필 절단 발생',
      metric: `AGENTS ${tasteWiring.agentsMdChars}/${tasteWiring.agentsMdMaxChars}자, 프로필 ${tasteWiring.formattedProfileChars}/${tasteWiring.formattedProfileMaxChars}자`,
      evidence: '문자 수 상한 초과로 뒷부분 규칙이나 선택 로그가 프롬프트에서 잘린다.',
      recommendedAction: 'npm run rsi:pipeline -- --compress-taste --apply 로 중복 선택 로그와 규칙을 압축한다.',
      targetFiles: ['AGENTS.md', 'editorial/taste-profile.json'],
    });
  } else if (
    tasteWiring.formattedProfileMaxChars > 0 &&
    tasteWiring.formattedProfileChars / tasteWiring.formattedProfileMaxChars > 0.8
  ) {
    const pct = round2((tasteWiring.formattedProfileChars / tasteWiring.formattedProfileMaxChars) * 100);
    items.push({
      id: 'pipe_taste_profile_headroom_low',
      axis: 'taste_wiring',
      severity: 'low',
      impactScore: 42,
      title: '취향 프로필 프롬프트 주입 길이가 상한의 80%를 초과함',
      metric: `프로필 ${tasteWiring.formattedProfileChars}/${tasteWiring.formattedProfileMaxChars}자 (${pct}%)`,
      evidence: '규칙·선택 로그 추가 시 8,000자 상한을 넘어 프롬프트 뒷부분이 절단될 위험이 높다.',
      recommendedAction:
        '규칙 문구를 압축하거나 npm run rsi:pipeline -- --compress-taste --apply 로 오래된 선택 로그를 정리한다.',
      targetFiles: ['editorial/taste-profile.json', 'packages/pipeline/src/ai/taste-profile.ts'],
    });
  }

  if (
    !Number.isFinite(tasteWiring.promptWritingChoiceSharePct) ||
    tasteWiring.promptWritingChoiceSharePct < budgets.minWritingChoiceShareInPromptPct ||
    !tasteWiring.writingOnlyZeroUiLeak
  ) {
    items.push({
      id: 'pipe_writing_choice_dilution',
      axis: 'taste_wiring',
      severity: 'medium',
      impactScore: 68,
      title: '글쓰기 프롬프트 내 UI 선택 로그 혼입 비중 과다',
      metric: `글쓰기 축 비중 ${tasteWiring.promptWritingChoiceSharePct}% (기준 ${budgets.minWritingChoiceShareInPromptPct}% 이상)`,
      evidence: `전체 선택 로그 ${tasteWiring.choiceLogCount}건 중 UI 축 ${tasteWiring.nonWritingChoiceCount}건`,
      recommendedAction:
        'packages/pipeline/src/ai/taste-profile.ts 의 글쓰기 축 우선 필터를 유지하고 --compress-taste 로 오래된 UI 선택 로그를 정리한다.',
      targetFiles: ['packages/pipeline/src/ai/taste-profile.ts', 'editorial/taste-profile.json'],
    });
  }

  if (!tasteWiring.stage2RerankTasteWired || !tasteWiring.stage3SystemPromptTasteWired) {
    items.push({
      id: 'pipe_stage_taste_unwired',
      axis: 'taste_wiring',
      severity: 'high',
      impactScore: 86,
      title: '2단계 리랭커 또는 3단계 추론 프롬프트 취향 신호 배선 누락',
      metric: `Stage2=${tasteWiring.stage2RerankTasteWired}, Stage3=${tasteWiring.stage3SystemPromptTasteWired}`,
      evidence: '운영자 발행/폐기 이력이나 수정 diff가 리랭커 또는 추론 프롬프트에 주입되지 않았다.',
      recommendedAction: 'packages/pipeline/src/filter/prefilter.ts 와 src/ai/prompts.ts 배선을 복구한다.',
      targetFiles: ['packages/pipeline/src/filter/prefilter.ts', 'packages/pipeline/src/ai/prompts.ts'],
    });
  }

  if (feedbackLoop.pendingEditLogCount > 0) {
    items.push({
      id: 'pipe_pending_edit_logs',
      axis: 'feedback_loop',
      severity: 'medium',
      impactScore: 62,
      title: 'briefing_edit_logs 미추출 운영자 수정 로그 누적',
      metric: `미처리 ${feedbackLoop.pendingEditLogCount}건 (후보 ${feedbackLoop.extractedChoiceCandidateCount}건)`,
      evidence: `추출 가능한 선택 로그 ${feedbackLoop.extractedChoiceCandidateCount}건, 가설 후보 ${feedbackLoop.extractedHypothesisCandidateCount}건`,
      recommendedAction:
        'npm run rsi:pipeline -- --extract-edits --local --apply 로 수정 diff를 editorial/taste-profile.json 에 반영한다.',
      targetFiles: ['editorial/taste-profile.json', 'editorial/pipeline-rsi-state.json'],
    });
  }

  if (feedbackLoop.promotableHypothesisCount > 0) {
    items.push({
      id: 'pipe_promotable_hypotheses_ready',
      axis: 'feedback_loop',
      severity: 'low',
      impactScore: 48,
      title: '승격 임계치에 도달한 글쓰기 가설 대기 중',
      metric: `${feedbackLoop.promotableHypothesisCount}건 (${feedbackLoop.promotableHypothesisIds.join(', ')})`,
      evidence: '관찰 횟수가 promotionThreshold 이상인 활성 가설 존재',
      recommendedAction:
        'npm run rsi:pipeline -- --promote --all-ready 로 검증된 가설을 confirmedRules 로 승격한다.',
      targetFiles: ['editorial/taste-profile.json'],
    });
  }

  if (
    (typeof feedbackLoop.editLogMinerRecallPct === 'number' &&
      (!Number.isFinite(feedbackLoop.editLogMinerRecallPct) ||
        feedbackLoop.editLogMinerRecallPct < 100)) ||
    (typeof feedbackLoop.editLogMinerFalsePositives === 'number' &&
      (!Number.isFinite(feedbackLoop.editLogMinerFalsePositives) ||
        feedbackLoop.editLogMinerFalsePositives > 0))
  ) {
    items.push({
      id: 'pipe_edit_miner_accuracy_gap',
      axis: 'feedback_loop',
      severity: 'high',
      impactScore: 76,
      title: '수정 로그 추출기 문체 패턴 탐지 공백 또는 오탐',
      metric: `탐지율 ${feedbackLoop.editLogMinerRecallPct ?? 0}%, 오탐 ${feedbackLoop.editLogMinerFalsePositives ?? 0}건`,
      evidence: `미탐지 ${feedbackLoop.editLogMinerMissedIds?.join(', ') || '없음'} / 오탐 ${feedbackLoop.editLogMinerFalsePositiveIds?.join(', ') || '없음'}`,
      recommendedAction:
        'scripts/pipeline-rsi/edit-patterns.ts 의 공용 AGENTS 패턴 매핑을 보강한다.',
      targetFiles: ['scripts/pipeline-rsi/edit-patterns.ts', 'packages/pipeline/src/ai/editorial-style.ts'],
    });
  }

  if (tasteWiring.needsCompression) {
    items.push({
      id: 'pipe_choice_log_compression_needed',
      axis: 'feedback_loop',
      severity: 'low',
      impactScore: 45,
      title: 'choiceLog 누적 상한 초과로 주기적 압축 필요',
      metric: `${tasteWiring.choiceLogCount}건 (권장 상한 ${budgets.maxChoiceLogEntries}건)`,
      evidence: `editorial/taste-profile.json 의 choiceLog 가 ${budgets.maxChoiceLogEntries}건을 초과했다.`,
      recommendedAction:
        'npm run rsi:pipeline -- --compress-taste --apply 로 오래된 선택 로그를 압축한다.',
      targetFiles: ['editorial/taste-profile.json'],
    });
  }

  if (shellChecks.status === 'failed') {
    items.push({
      id: 'pipe_shell_checks_failed',
      axis: 'pipeline_tests',
      severity: 'critical',
      impactScore: 96,
      title: 'packages/pipeline 타입체크 또는 단위 테스트 실패',
      metric: `typecheck=${shellChecks.typecheckPassed}, testsFailed=${shellChecks.testsFailed}`,
      evidence: shellChecks.errorExcerpt ?? 'packages/pipeline shell checks failed',
      recommendedAction: 'packages/pipeline 타입 오류와 실패한 테스트의 원인을 수정한다.',
      targetFiles: ['packages/pipeline/src', 'packages/pipeline/tests'],
    });
  }

  items.sort((a, b) => b.impactScore - a.impactScore || a.id.localeCompare(b.id));
  return items.slice(0, 10).map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}
