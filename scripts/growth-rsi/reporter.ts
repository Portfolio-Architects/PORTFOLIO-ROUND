import fs from 'node:fs';
import path from 'node:path';
import type { GrowthHistoryEntry, GrowthReport } from './types.js';

export function getGrowthReportsDir(repoRoot: string): string {
  return path.join(repoRoot, 'editorial', 'growth-reports');
}

export function loadGrowthHistory(repoRoot: string): GrowthHistoryEntry[] {
  const historyPath = path.join(getGrowthReportsDir(repoRoot), 'history.json');
  if (!fs.existsSync(historyPath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(historyPath, 'utf-8')) as unknown;
    return Array.isArray(parsed) ? (parsed as GrowthHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function createGrowthHistoryEntry(report: GrowthReport): GrowthHistoryEntry {
  const dau = report.dauObjective;
  return {
    timestamp: report.generatedAt,
    commitSha: report.git.commitSha,
    leadingScore: report.leading.totalScore,
    laggingScore: report.lagging.totalScore,
    publishedCount: report.leading.publishedCount,
    draftPendingCount: report.leading.draftPendingCount,
    gscImpressions: report.lagging.rawKpis.gscImpressions,
    gscClicks: report.lagging.rawKpis.gscClicks,
    ga4KoreaUsers: report.lagging.rawKpis.ga4KoreaUsers,
    topBottleneckId: report.nextAction?.id ?? null,
    topBottleneckPriority: report.nextAction?.priority ?? null,
    ...(dau
      ? {
          dau7dAvg: dau.currentKoreaHuman7dAvgDau,
          naverSearchSessions: dau.channels.naverSearch.sessions,
          outreachSessions: dau.channels.externalOutreach.totalSessions,
          threadsSessions: dau.channels.externalOutreach.threadsSessions,
          toolInteractionEvents: dau.channels.toolAndShare.toolEvents,
          shareEvents: dau.channels.toolAndShare.shareEvents,
        }
      : {}),
  };
}

function fmtSigned(delta: number | null): string {
  if (delta === null || !Number.isFinite(delta)) return 'N/A';
  if (delta > 0) return `+${delta}`;
  return String(delta);
}

function fmtPct(ratio: number | null): string {
  if (ratio === null || !Number.isFinite(ratio)) return 'N/A';
  return `${(ratio * 100).toFixed(2)}%`;
}

function escapeMdCell(value: string): string {
  return value.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
}

export function formatGrowthReportMarkdown(report: GrowthReport): string {
  const lines: string[] = [];
  lines.push('# 라운드 통합 성장 RSI 진단 리포트');
  lines.push('');
  lines.push(`- **생성 시각:** ${report.generatedAt}`);
  lines.push(`- **대상 URL:** ${report.prodUrl} (${report.offline ? '오프라인' : '라이브'} · 최근 ${report.days}일)`);
  lines.push(`- **Git:** \`${report.git.branch ?? 'unknown'}\` @ \`${report.git.commitSha ?? 'unknown'}\`${report.git.dirty ? ' (dirty)' : ''}`);
  lines.push('');

  let secNum = 1;
  if (report.dauObjective) {
    const dau = report.dauObjective;
    const currentLabel =
      dau.currentKoreaHuman7dAvgDau !== null
        ? `**${dau.currentKoreaHuman7dAvgDau}명/일** (${dau.progressPct}%)`
        : '미측정 (unavailable)';
    lines.push(`## ${secNum}. DAU 100 북극성 대시보드 (${dau.deadlineDate} 마감)`);
    secNum += 1;
    lines.push('');
    lines.push(
      `- **현재 7일 평균 한국 실유저 DAU:** ${currentLabel} / 목표 **${dau.targetDau}명/일** (잔여 **D-${dau.daysRemaining}**, 현재 단계 \`${dau.currentMilestone.id}\`)`,
    );
    lines.push('');
    lines.push('### 분기 마일스톤 진도');
    lines.push('');
    lines.push('| 단계 | 목표일 | 목표 DAU | 상태 | 잔여 격차 |');
    lines.push('|---|---|---:|---|---:|');
    for (const m of dau.milestones) {
      const gapText = m.gap !== null ? `${m.gap}명/일` : 'N/A';
      lines.push(
        `| ${escapeMdCell(m.label)} | ${m.targetDate} | ${m.targetDau}명 | ${m.status} | ${gapText} |`,
      );
    }
    lines.push('');
    lines.push('### 4채널 유입 분해');
    lines.push('');
    lines.push('| 채널 | 핵심 지표 | 세부 현황 |');
    lines.push('|---|---|---|');
    const gscCh = dau.channels.googleSearch;
    const naverCh = dau.channels.naverSearch;
    const outCh = dau.channels.externalOutreach;
    const toolCh = dau.channels.toolAndShare;
    lines.push(
      `| 구글 검색 (GSC) | 노출 ${gscCh.impressions ?? 'N/A'} · 클릭 ${gscCh.clicks ?? 'N/A'} | CTR ${fmtPct(gscCh.ctr)} · 1페이지 ${gscCh.pageOneUrls ?? 'N/A'}개 · 6~25위 ${gscCh.strikingDistanceUrls ?? 'N/A'}개 |`,
    );
    lines.push(
      `| 네이버 검색 | 세션 ${naverCh.sessions ?? 'N/A'} · 유저 ${naverCh.activeUsers ?? 'N/A'} | PC ${naverCh.pcSessions ?? 'N/A'} · 모바일 ${naverCh.mobileSessions ?? 'N/A'} · 참여 ${naverCh.engagedSessions ?? 'N/A'} |`,
    );
    lines.push(
      `| 외부 유입 (네이버 블로그, 카페, Threads) | 총 세션 ${outCh.totalSessions ?? 'N/A'} · 참여 ${outCh.totalEngagedSessions ?? 'N/A'} | 블로그 ${outCh.bridgeBlogSessions ?? 'N/A'} · 카페 ${outCh.stockCafeSessions ?? 'N/A'} · 스레드 ${outCh.threadsSessions ?? 'N/A'} · 기타 ${outCh.otherExternalSessions ?? 'N/A'} (실행 로그 ${outCh.loggedPacksCount}건 / 공유 ${outCh.loggedSharesCount}건) |`,
    );
    lines.push(
      `| 도구 사용과 공유 | 도구 ${toolCh.toolEvents ?? 'N/A'}건 · 공유 ${toolCh.shareEvents ?? 'N/A'}건 | 라이브 핵심 허브 ${toolCh.liveHubCount}/${toolCh.targetHubCount}개 · 전체 이벤트 ${toolCh.totalCustomEvents ?? 'N/A'}건 |`,
    );
    lines.push('');
  }

  lines.push(`## ${secNum}. 2층 목적함수 요약`);
  secNum += 1;
  lines.push('');
  lines.push('| 계층 | 점수 | 핵심 지표 | 직전 대비 |');
  lines.push('|---|---:|---|---|');
  lines.push(
    `| **Layer 1 선행 준비도** | **${report.leading.totalScore} / 100** | 발행 ${report.leading.publishedCount}/${report.leading.targetPublishedCount}편 · 초안 대기 ${report.leading.draftPendingCount}편 | ${report.deltaFromPrevious ? fmtSigned(report.deltaFromPrevious.leadingScoreDelta) : '기준선'} |`,
  );
  const laggingScoreLabel =
    report.lagging.totalScore !== null
      ? `**${report.lagging.totalScore} / 100** (${report.lagging.status})`
      : `unavailable (${report.lagging.message ?? '미수집'})`;
  const laggingKpiSummary =
    report.lagging.status !== 'unavailable'
      ? `GSC 노출 ${report.lagging.rawKpis.gscImpressions ?? 'N/A'} · 클릭 ${report.lagging.rawKpis.gscClicks ?? 'N/A'} · KR 유저 ${report.lagging.rawKpis.ga4KoreaUsers ?? 'N/A'}명`
      : 'GSC·GA4 미수집';
  lines.push(
    `| **Layer 2 후행 실측 (${report.days}일)** | ${laggingScoreLabel} | ${laggingKpiSummary} | ${report.deltaFromPrevious ? fmtSigned(report.deltaFromPrevious.laggingScoreDelta) : '기준선'} |`,
  );
  lines.push('');

  lines.push(`## ${secNum}. Layer 1 선행 준비도 세부 점수`);
  secNum += 1;
  lines.push('');
  lines.push('| 축 | 점수 | 세부 요약 |');
  lines.push('|---|---:|---|');
  for (const axis of report.leading.axes) {
    lines.push(`| ${escapeMdCell(axis.label)} | ${axis.score} / ${axis.maxScore} | ${escapeMdCell(axis.summary)} |`);
  }
  lines.push('');

  lines.push('### Batch별 로드맵 진도');
  lines.push('');
  lines.push('| 단계 | 발행 완료 | 초안 대기 | 총 목표 |');
  lines.push('|---|---:|---:|---:|');
  for (const batch of ['Batch 1', 'Batch 2', 'Batch 3'] as const) {
    const bp = report.leading.batchProgress[batch];
    lines.push(`| ${batch} | ${bp.published} | ${bp.draft} | ${bp.total} |`);
  }
  lines.push('');

  lines.push('### 애드센스 준비도 게이트 (5개 × 5점)');
  lines.push('');
  lines.push('| 항목 | 상태 | 상세 |');
  lines.push('|---|---|---|');
  for (const gate of report.leading.adsenseGates) {
    const statusLabel =
      gate.status === 'pass' ? 'PASS' : gate.status === 'pre_20_pending' ? 'PRE-20 PENDING (0점)' : 'FAIL (0점)';
    lines.push(`| ${escapeMdCell(gate.label)} | ${statusLabel} | ${escapeMdCell(gate.detail)} |`);
  }
  lines.push('');

  lines.push(`## ${secNum}. Layer 2 후행 실측 성장 (GSC와 GA4)`);
  secNum += 1;
  lines.push('');
  if (report.lagging.status === 'unavailable') {
    lines.push(`- 상태: \`unavailable\` (${report.lagging.message ?? '자격증명 또는 오프라인 모드'})`);
  } else {
    lines.push(
      `- **GSC (${report.days}일):** 노출 ${report.lagging.rawKpis.gscImpressions ?? 'N/A'} · 클릭 ${report.lagging.rawKpis.gscClicks ?? 'N/A'} · CTR ${fmtPct(report.lagging.rawKpis.gscCtr)} · 평균 순위 ${report.lagging.rawKpis.gscPosition ?? 'N/A'} · 노출 URL ${report.lagging.rawKpis.activeGscPages ?? 'N/A'}개`,
    );
    lines.push(
      `- **GA4 (${report.days}일):** 한국 실유저 ${report.lagging.rawKpis.ga4KoreaUsers ?? 'N/A'}명 · 오가닉 참여 세션 ${report.lagging.rawKpis.ga4OrganicEngagedSessions ?? 'N/A'} · 커스텀 이벤트 ${report.lagging.rawKpis.ga4CustomEvents ?? 'N/A'}건`,
    );
    lines.push('');
    lines.push('| 지표 | 로그 점수 | 실측 |');
    lines.push('|---|---:|---|');
    for (const axis of report.lagging.axes) {
      lines.push(`| ${escapeMdCell(axis.label)} | ${axis.score} / ${axis.maxScore} | ${escapeMdCell(axis.summary)} |`);
    }
  }
  lines.push('');

  lines.push(`## ${secNum}. 최우선 병목 Top 3 및 다음 실행 액션`);
  secNum += 1;
  lines.push('');
  if (report.topBottlenecks.length === 0) {
    lines.push('- 감지된 병목 없음.');
  } else {
    for (const [idx, b] of report.topBottlenecks.entries()) {
      lines.push(`### ${idx + 1}. [${b.priority}] ${b.title}`);
      lines.push(`- **근거:** ${b.evidence}`);
      lines.push(`- **실행 액션:** ${b.action}`);
      if (b.previewPath) {
        lines.push(`- **미리보기 경로:** \`${report.prodUrl}${b.previewPath}\``);
      }
      if (b.command) {
        lines.push(`- **명령:** \`${b.command}\``);
      }
      lines.push('');
    }
  }

  const mat = report.adsenseMaturation;
  lines.push(`## ${secNum}. 애드센스 1차 심사 Go/No-Go 판정`);
  secNum += 1;
  lines.push('');
  lines.push(
    `- **종합 판정:** **${mat.verdict} (${mat.passedCount}/${mat.totalCount})** · 목표 신청 창 \`${mat.targetReviewWindow}\``,
  );
  if (mat.state.reviewWindowDeferredReason) {
    lines.push(`- **심사 창 유예 사유:** ${mat.state.reviewWindowDeferredReason}`);
  }
  lines.push(
    `- **숙성 기록:** site: 확인 ${mat.state.siteQueryCheckedAt ?? '미기록'} (${mat.state.siteQueryIndexedUrls}개) · GSC 제출 배치 ${mat.state.gscSubmittedBatches.length}건 · 네이버 제출 ${mat.state.naverSubmittedAt ?? '미기록'} · 자연 공유 ${mat.state.naturalShareLogs.length}회 · 바깥작업 실행 ${mat.state.outreachPackLogs?.length ?? 0}회`,
  );
  lines.push('');
  lines.push('| 게이트 | 상태 | 현재 실측 | 통과 기준 |');
  lines.push('|---|---|---|---|');
  for (const gate of mat.gates) {
    lines.push(
      `| ${escapeMdCell(gate.label)} | ${gate.passed ? 'PASS' : 'PENDING'} | ${escapeMdCell(gate.current)} | ${escapeMdCell(gate.target)} |`,
    );
  }
  lines.push('');

  if (report.nextRoadmapTarget) {
    const t = report.nextRoadmapTarget;
    lines.push(`## ${secNum}. 다음 미착수 로드맵 후보`);
    secNum += 1;
    lines.push('');
    lines.push(
      `- **#${t.rank} (${t.code} · ${t.batch}):** \`${t.slug}\` · 섹터 \`${t.sectorCode}\` · 허브 \`${t.primaryHub}\` · 메인 키워드 \`${t.primaryKeyword}\``,
    );
    lines.push('');
  }

  if (report.prodProbe.draftBriefings.length > 0) {
    lines.push(`## ${secNum}. 검수 대기 초안 목록`);
    secNum += 1;
    lines.push('');
    lines.push('| 슬러그 | 제목 | 트랙 | 가독 글자수 | 수정 시각 |');
    lines.push('|---|---|---|---:|---|');
    for (const d of report.prodProbe.draftBriefings) {
      lines.push(
        `| \`${escapeMdCell(d.slug)}\` | ${escapeMdCell(d.title)} | ${escapeMdCell(d.editorialTrack ?? 'engine_b')} | ${d.readableCharCount}자 | ${escapeMdCell(d.updatedAt)} |`,
      );
    }
    lines.push('');
  }

  if (report.prodProbe.publishedAudits.length > 0) {
    lines.push(`## ${secNum}. 실서버 발행 브리핑 감사`);
    lines.push('');
    lines.push('| 슬러그 | 가독 글자수 | 1,500자+ | Article+Img | 문맥 허브 | 마크다운 누출 |');
    lines.push('|---|---:|---|---|---|---|');
    for (const a of report.prodProbe.publishedAudits) {
      lines.push(
        `| \`${a.slug}\` | ${a.readableCharCount}자 | ${a.meets1500Chars ? 'PASS' : 'SHORT'} | ${a.hasArticleJsonLd && a.hasArticleImage ? 'PASS' : 'FAIL'} | ${a.hasContextualHubs ? 'PASS' : 'FAIL'} | ${a.hasRawMarkdownLeak ? a.rawMarkdownMatches.join(',') : '0'} |`,
      );
    }
    lines.push('');
  }

  return `${lines.join('\n').trim()}\n`;
}

export function writeGrowthReports(
  repoRoot: string,
  report: GrowthReport,
): { jsonPath: string; mdPath: string; historyPath: string } {
  const dir = getGrowthReportsDir(repoRoot);
  fs.mkdirSync(dir, { recursive: true });
  const jsonPath = path.join(dir, 'latest-report.json');
  const mdPath = path.join(dir, 'latest-report.md');
  const historyPath = path.join(dir, 'history.json');

  const history = loadGrowthHistory(repoRoot);
  history.push(createGrowthHistoryEntry(report));
  const boundedHistory = history.slice(-120);

  fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
  fs.writeFileSync(mdPath, formatGrowthReportMarkdown(report), 'utf-8');
  fs.writeFileSync(historyPath, `${JSON.stringify(boundedHistory, null, 2)}\n`, 'utf-8');

  return { jsonPath, mdPath, historyPath };
}

export function formatGrowthConsoleSummary(report: GrowthReport): string {
  const lines: string[] = [];
  lines.push('=== Round Growth Objective RSI v2 ===');
  if (report.dauObjective) {
    const dau = report.dauObjective;
    const dauVal =
      dau.currentKoreaHuman7dAvgDau !== null
        ? `${dau.currentKoreaHuman7dAvgDau}/${dau.targetDau} (${dau.progressPct}%)`
        : `unavailable/${dau.targetDau}`;
    lines.push(
      `North Star DAU 100: ${dauVal} | D-${dau.daysRemaining} (${dau.deadlineDate}) | Next ${dau.currentMilestone.id} (${dau.currentMilestone.targetDau}/day by ${dau.currentMilestone.targetDate})`,
    );
    lines.push(
      `4-Channel Split:    GSC ${dau.channels.googleSearch.clicks ?? 0} clicks | Naver ${dau.channels.naverSearch.sessions ?? 0} sess | Outreach ${dau.channels.externalOutreach.totalSessions ?? 0} sess (blog ${dau.channels.externalOutreach.bridgeBlogSessions ?? 0} / cafe ${dau.channels.externalOutreach.stockCafeSessions ?? 0} / threads ${dau.channels.externalOutreach.threadsSessions ?? 0}) | Tool/Share ${dau.channels.toolAndShare.toolEvents ?? 0}/${dau.channels.toolAndShare.shareEvents ?? 0}`,
    );
  }
  lines.push(
    `Layer 1 (Leading):  ${report.leading.totalScore}/100 | Published ${report.leading.publishedCount}/${report.leading.targetPublishedCount} | Draft Pending ${report.leading.draftPendingCount}`,
  );
  if (report.lagging.status === 'unavailable') {
    lines.push(`Layer 2 (Lagging):  unavailable (${report.lagging.message ?? 'offline'})`);
  } else {
    lines.push(
      `Layer 2 (Lagging):  ${report.lagging.totalScore}/100 (${report.days}d) | GSC ${report.lagging.rawKpis.gscImpressions ?? 0} imp / ${report.lagging.rawKpis.gscClicks ?? 0} clicks | GA4 KR ${report.lagging.rawKpis.ga4KoreaUsers ?? 0} users`,
    );
  }
  lines.push(
    `Engineering Guard:  ${report.engineeringGuard.passed ? 'PASS' : 'FAIL'} (app-rsi ${report.engineeringGuard.totalScore ?? 'N/A'}, client ${report.engineeringGuard.clientJsGzipKb ?? 'N/A'}KB, worker ${report.engineeringGuard.workerGzipKb ?? 'N/A'}KB)`,
  );
  lines.push(
    `AdSense Go/No-Go:   ${report.adsenseMaturation.verdict} (${report.adsenseMaturation.passedCount}/${report.adsenseMaturation.totalCount}) | Window ${report.adsenseMaturation.targetReviewWindow}`,
  );
  if (report.topBottlenecks.length > 0) {
    lines.push('Top Bottlenecks:');
    for (const [idx, b] of report.topBottlenecks.entries()) {
      lines.push(`  ${idx + 1}. [${b.priority}] ${b.title} | ${b.evidence}`);
      lines.push(`     -> ${b.action}`);
    }
  }
  if (report.nextRoadmapTarget) {
    const t = report.nextRoadmapTarget;
    lines.push(`Next Roadmap Target: #${t.rank} ${t.code} (${t.batch}) ${t.slug} [${t.primaryHub}]`);
  }
  return lines.join('\n');
}
