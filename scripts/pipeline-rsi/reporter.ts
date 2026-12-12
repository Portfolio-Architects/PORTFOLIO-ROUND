import fs from 'node:fs';
import path from 'node:path';
import { getPipelineReportsDir, resolveRepoRoot } from './state.js';
import {
  PIPELINE_AXIS_LABELS,
  PipelineHistorySchema,
  type PipelineDiagnosisReport,
  type PipelineHistoryEntry,
} from './types.js';

function escapeMdCell(value: string, maxLen = 200): string {
  const flat = value.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
  const clipped = flat.length > maxLen ? `${flat.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…` : flat;
  return clipped.replace(/\|/g, '\\|');
}

export function loadPipelineHistory(repoRoot = resolveRepoRoot()): PipelineHistoryEntry[] {
  const historyPath = path.join(getPipelineReportsDir(repoRoot), 'history.json');
  if (!fs.existsSync(historyPath)) return [];
  try {
    const parsed = PipelineHistorySchema.safeParse(
      JSON.parse(fs.readFileSync(historyPath, 'utf-8')),
    );
    return parsed.success ? parsed.data.entries : [];
  } catch {
    return [];
  }
}

export function createPipelineHistoryEntry(report: PipelineDiagnosisReport): PipelineHistoryEntry {
  return {
    id: `pipe-${report.generatedAt.replace(/[^0-9]/g, '').slice(0, 14)}`,
    timestamp: report.generatedAt,
    evaluationMode: report.score.evaluationMode,
    totalScore: report.score.totalScore,
    coreInProcessScore: report.score.coreInProcessScore,
    goldenAccuracyPct: report.golden.accuracyPct,
    prefilterF1Pct: report.prefilter.f1Pct,
    styleRecallPct: report.editorialStyle.recallPct,
    promptWritingChoiceSharePct: report.tasteWiring.promptWritingChoiceSharePct,
    pendingEditLogCount: report.feedbackLoop.pendingEditLogCount,
    bottleneckCount: report.topBottlenecks.length,
  };
}

export function formatPipelineDiagnosisMarkdown(
  report: PipelineDiagnosisReport,
  history: readonly PipelineHistoryEntry[] = [],
): string {
  const lines: string[] = [
    '# 글생성 파이프라인 RSI 진단 리포트',
    '',
    `생성 시각 ${report.generatedAt} / 평가 모드 ${report.score.evaluationMode} / 종합 점수 **${report.score.totalScore}/100** (인프로세스 코어 ${report.score.coreInProcessScore}/100)`,
    '',
    '## 축별 건강도 요약',
    '',
    '| 축 | 점수 | 만점 | 핵심 계측 |',
    '| --- | ---: | ---: | --- |',
  ];

  for (const axis of report.score.axes) {
    lines.push(
      `| ${escapeMdCell(axis.label)} | ${axis.score} | ${axis.maxScore} | ${escapeMdCell(axis.summary)} |`,
    );
  }

  lines.push(
    '',
    '## 배선과 피드백 점검',
    '',
    '| 항목 | 수치 | 기준 |',
    '| --- | ---: | --- |',
    `| AGENTS 규칙 길이 | ${report.tasteWiring.agentsMdChars}자 | 상한 ${report.tasteWiring.agentsMdMaxChars}자 (${report.tasteWiring.agentsMdTruncated ? '절단 발생' : '정상'}) |`,
    `| 취향 프로필 주입 길이 | ${report.tasteWiring.formattedProfileChars}자 | 상한 ${report.tasteWiring.formattedProfileMaxChars}자 (${report.tasteWiring.formattedProfileTruncated ? '절단 발생' : '정상'}) |`,
    `| 프롬프트 내 글쓰기 축 비중 | ${report.tasteWiring.promptWritingChoiceSharePct}% | 하한 ${report.budgets.minWritingChoiceShareInPromptPct}% 이상 |`,
    `| writing_only UI 누출 차단 | ${report.tasteWiring.writingOnlyZeroUiLeak ? '정상' : '누출'} | 0건 필수 |`,
    `| 2단계 리랭커 취향 연동 | ${report.tasteWiring.stage2RerankTasteWired ? '연동됨' : '미연동'} | 발행·폐기·글쓰기 취향 주입 |`,
    `| 3단계 프롬프트 취향 연동 | ${report.tasteWiring.stage3SystemPromptTasteWired ? '연동됨' : '미연동'} | AGENTS·프로필·수정 diff 주입 |`,
    `| 미처리 수정 로그 | ${report.feedbackLoop.pendingEditLogCount}건 | 출처 ${report.feedbackLoop.editLogSource} |`,
    `| 승격 대기 가설 | ${report.feedbackLoop.promotableHypothesisCount}건 | 임계치 이상 자동 추출 |`,
    ...(typeof report.feedbackLoop.editLogMinerProbeCount === 'number'
      ? [
          `| 수정 로그 분류 정확도 | ${report.feedbackLoop.editLogMinerMatchedCount ?? 0}/${report.feedbackLoop.editLogMinerProbeCount} (${report.feedbackLoop.editLogMinerRecallPct ?? 0}%) | 오탐 ${report.feedbackLoop.editLogMinerFalsePositives ?? 0}건 (0건 필수) |`,
        ]
      : []),
  );

  lines.push('', '## 우선 개선 과제', '');
  if (report.topBottlenecks.length === 0) {
    lines.push('현재 기준선에서 발견된 파이프라인 병목이 없습니다.');
  } else {
    lines.push(
      '| 순위 | 축 | 심각도 | 과제 | 계측 | 권장 조치 |',
      '| ---: | --- | --- | --- | --- | --- |',
    );
    for (const b of report.topBottlenecks) {
      lines.push(
        `| ${b.rank} | ${escapeMdCell(PIPELINE_AXIS_LABELS[b.axis])} | ${b.severity} | ${escapeMdCell(b.title)} | ${escapeMdCell(b.metric)} | ${escapeMdCell(b.recommendedAction)} |`,
      );
    }
  }

  if (history.length > 0) {
    lines.push(
      '',
      '## 최근 누적 추이',
      '',
      '| 일시 | 모드 | 종합 점수 | 골든 | 프리필터 F1 | 문체 탐지 | 글쓰기 비중 | 병목 |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    );
    for (const h of history.slice(-10).reverse()) {
      lines.push(
        `| ${h.timestamp.slice(0, 16).replace('T', ' ')} | ${h.evaluationMode} | ${h.totalScore} | ${h.goldenAccuracyPct}% | ${h.prefilterF1Pct}% | ${h.styleRecallPct}% | ${h.promptWritingChoiceSharePct}% | ${h.bottleneckCount} |`,
      );
    }
  }

  lines.push('');
  return lines.join('\n');
}

export function writePipelineDiagnosisReports(
  report: PipelineDiagnosisReport,
  options: { repoRoot?: string; appendHistory?: boolean } = {},
): { jsonPath: string; mdPath: string; historyPath: string } {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const dir = getPipelineReportsDir(repoRoot);
  fs.mkdirSync(dir, { recursive: true });

  const historyPath = path.join(dir, 'history.json');
  const existing = loadPipelineHistory(repoRoot);
  const nextHistory =
    options.appendHistory === false
      ? existing
      : [...existing, createPipelineHistoryEntry(report)].slice(-90);

  if (options.appendHistory !== false) {
    fs.writeFileSync(
      historyPath,
      `${JSON.stringify({ version: 1, entries: nextHistory }, null, 2)}\n`,
      'utf-8',
    );
  }

  const jsonPath = path.join(dir, 'latest-diagnosis.json');
  const mdPath = path.join(dir, 'latest-diagnosis.md');
  fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
  fs.writeFileSync(mdPath, formatPipelineDiagnosisMarkdown(report, nextHistory), 'utf-8');

  return { jsonPath, mdPath, historyPath };
}
