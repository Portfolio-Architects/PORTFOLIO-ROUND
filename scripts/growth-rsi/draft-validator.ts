import {
  ADSENSE_RECOMMENDED_MIN_CHARS,
  countReadableChars,
  hasMarkdownTableOrChart,
  IngestEditorialDraftRequestSchema,
} from '@second-order/shared';
import { parseChartBlock } from '../../apps/web/src/lib/markdown-chart-parser.js';
import { renderSafeMarkdown } from '../../apps/web/src/lib/markdown.js';
import { selectContextualHubsForBriefing } from '../../apps/web/src/lib/seo/internal-links.js';
import {
  auditEditorialStyle,
  hasAbstractTwistTransition,
  hasClicheOrReportJargon,
  hasCommaNewsletterFormula,
  hasDecorativePunctuation,
  hasFirstPersonMemoirOpener,
  hasPreviewOrTranslationSlop,
  hasRedundantStatPadding,
  hasSoliloquyOrSummaryConnector,
} from '../../packages/pipeline/src/ai/editorial-style.js';
import { findRoadmapSpecBySlug } from './roadmap-catalog.js';
import type { DraftValidationIssue, DraftValidationResult } from './types.js';

const DANGLING_BULLET_RE = /^[ \t]*[-*+][ \t]+.+[가-힣]+(?:는지|은지|인지)\.?$/;

function extractMarkdownParts(markdown: string): {
  headings: Array<{ level: number; text: string }>;
  tableHeaders: string[];
  tableCount: number;
  chartBlocks: string[];
  proseParagraphs: string[];
  danglingBullets: string[];
} {
  const lines = markdown.split(/\r\n?|\n/);
  const headings: Array<{ level: number; text: string }> = [];
  const tableHeaders: string[] = [];
  const chartBlocks: string[] = [];
  const proseParagraphs: string[] = [];
  const danglingBullets: string[] = [];
  let tableCount = 0;

  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let inChart = false;
  let currentChartLines: string[] = [];
  let currentPara: string[] = [];

  const flushPara = () => {
    if (currentPara.length > 0) {
      proseParagraphs.push(currentPara.join(' ').trim());
      currentPara = [];
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (!inFence) {
      const open = line.match(/^[ \t]{0,3}(`{3,}|~{3,})([^\r\n]*)$/);
      if (open) {
        flushPara();
        inFence = true;
        fenceChar = open[1]![0]!;
        fenceLen = open[1]!.length;
        inChart = fenceChar === '`' && fenceLen === 3 && /^[ \t]*chart[ \t]*$/i.test(open[2] ?? '');
        currentChartLines = [];
        continue;
      }
    } else {
      const closeRe = fenceChar === '`' ? /^[ \t]{0,3}(`{3,})[ \t]*$/ : /^[ \t]{0,3}(~{3,})[ \t]*$/;
      const close = line.match(closeRe);
      if (close && close[1]!.length >= fenceLen) {
        if (inChart) chartBlocks.push(currentChartLines.join('\n'));
        inFence = false;
        inChart = false;
        currentChartLines = [];
      } else if (inChart) {
        currentChartLines.push(line);
      }
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushPara();
      headings.push({ level: headingMatch[1]!.length, text: headingMatch[2]!.trim() });
      continue;
    }

    // Detect GFM table header row followed by separator row
    const nextLine = (lines[i + 1] ?? '').trim();
    if (
      trimmed.includes('|') &&
      /^\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(nextLine)
    ) {
      flushPara();
      tableCount += 1;
      const cells = trimmed
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      tableHeaders.push(...cells);
      i += 1;
      while (i + 1 < lines.length && lines[i + 1]!.trim().includes('|')) {
        i += 1;
      }
      continue;
    }

    if (DANGLING_BULLET_RE.test(line)) {
      danglingBullets.push(trimmed);
    }

    currentPara.push(trimmed);
  }
  flushPara();

  return { headings, tableHeaders, tableCount, chartBlocks, proseParagraphs, danglingBullets };
}

function stripValidInlineMarkdownForStyleScan(text: string): string {
  return text
    .replace(/==\*\*([^*\r\n]+)\*\*==/g, '$1')
    .replace(/\*\*([^*\r\n]+)\*\*/g, '$1')
    .replace(/==([^=\r\n]+)==/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
}

function stripRenderedHtmlForLeakCheck(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateEditorialDraft(rawDraft: unknown): DraftValidationResult {
  const issues: DraftValidationIssue[] = [];

  // Gate 1: Schema validation
  const parsed = IngestEditorialDraftRequestSchema.safeParse(rawDraft);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const p = issue.path.length ? `${issue.path.join('.')}: ` : '';
      issues.push({
        gate: 'schema',
        severity: 'error',
        message: `스키마 검증 실패 (${p}${issue.message})`,
      });
    }
    return {
      ok: false,
      slug:
        rawDraft && typeof rawDraft === 'object' && typeof (rawDraft as { slug?: unknown }).slug === 'string'
          ? String((rawDraft as { slug?: unknown }).slug)
          : '',
      title:
        rawDraft && typeof rawDraft === 'object' && typeof (rawDraft as { title?: unknown }).title === 'string'
          ? String((rawDraft as { title?: unknown }).title)
          : '',
      readableCharCount: 0,
      chartCount: 0,
      tableCount: 0,
      matchedHubs: [],
      expectedHub: null,
      stylePenalty: 0,
      highSeverityStyleCount: 0,
      issues,
    };
  }

  const data = parsed.data;
  const readableCharCount = countReadableChars(data.bodyMarkdown);
  const parts = extractMarkdownParts(data.bodyMarkdown);

  // Gate 2: Density (>= 1,500 readable chars)
  if (readableCharCount < ADSENSE_RECOMMENDED_MIN_CHARS) {
    issues.push({
      gate: 'density',
      severity: 'error',
      message: `가독 글자수 부족 (${readableCharCount}자 < 최소 ${ADSENSE_RECOMMENDED_MIN_CHARS}자)`,
    });
  }

  // Gate 3: AGENTS.md editorial style audit (title, metadata, headings, prose paragraphs, table headers)
  const styleAudit = auditEditorialStyle({
    title: data.title,
    issueSummary: data.summary,
    sourceFactSummary: data.sourceFactSummary,
    surfaceNews: data.surfaceNews,
    hiddenMechanism: data.hiddenMechanism,
    secondOrderImpact: data.secondOrderImpact,
    counterScenario: data.counterScenario,
    checkpointCandidates: data.checkpoints
      .flatMap((c) => [c.label, c.note ?? ''])
      .filter((s) => s.trim().length > 0),
    tableHeaders: parts.tableHeaders,
  });

  let stylePenalty = styleAudit.penalty;
  let highSeverityStyleCount = styleAudit.highSeverityCount;

  for (const v of styleAudit.violations) {
    issues.push({
      gate: 'style',
      severity: v.severity === 'high' ? 'error' : 'warning',
      message: `[${v.field}] ${v.message}`,
      detail: v.excerpt,
    });
  }

  for (const [idx, headingObj] of parts.headings.entries()) {
    const heading = headingObj.text;
    if (headingObj.level === 1) {
      highSeverityStyleCount += 1;
      stylePenalty += 3;
      issues.push({
        gate: 'style',
        severity: 'error',
        message: `[heading[${idx}]] 본문에 H1(#) 사용 금지 (문서 제목과 H1 중복되므로 ## 소제목 사용 필요)`,
        detail: heading,
      });
    }
    if (hasDecorativePunctuation(heading)) {
      highSeverityStyleCount += 1;
      stylePenalty += 3;
      issues.push({
        gate: 'style',
        severity: 'error',
        message: `[heading[${idx}]] 소제목에 금지된 장식 기호(—, :, ·, 작은따옴표 강조) 포함`,
        detail: heading,
      });
    }
    if (hasCommaNewsletterFormula(heading) || hasPreviewOrTranslationSlop(heading) || hasClicheOrReportJargon(heading)) {
      highSeverityStyleCount += 1;
      stylePenalty += 3;
      issues.push({
        gate: 'style',
        severity: 'error',
        message: `[heading[${idx}]] 소제목에 AI 기사·칼럼 상투어 또는 예고체 감지`,
        detail: heading,
      });
    }
  }

  for (const [idx, rawPara] of parts.proseParagraphs.entries()) {
    const clean = stripValidInlineMarkdownForStyleScan(rawPara);
    if (hasPreviewOrTranslationSlop(clean)) {
      highSeverityStyleCount += 1;
      stylePenalty += 3;
      issues.push({
        gate: 'style',
        severity: 'error',
        message: `[body[${idx}]] 목차 예고체 또는 영어 번역투 표현 감지`,
        detail: clean.slice(0, 80),
      });
    }
    if (hasClicheOrReportJargon(clean)) {
      highSeverityStyleCount += 1;
      stylePenalty += 3;
      issues.push({
        gate: 'style',
        severity: 'error',
        message: `[body[${idx}]] 거창한 칼럼 상투어·보고서 어투·억지 구어체 감지`,
        detail: clean.slice(0, 80),
      });
    }
    if (hasSoliloquyOrSummaryConnector(clean)) {
      highSeverityStyleCount += 1;
      stylePenalty += 3;
      issues.push({
        gate: 'style',
        severity: 'error',
        message: `[body[${idx}]] 마무리 독백 어미 또는 첫머리 요약 접속사 감지`,
        detail: clean.slice(0, 80),
      });
    }
    if (hasAbstractTwistTransition(clean)) {
      stylePenalty += 2;
      issues.push({
        gate: 'style',
        severity: 'warning',
        message: `[body[${idx}]] 추상적 반전 전환문 감지`,
        detail: clean.slice(0, 80),
      });
    }
    if (hasRedundantStatPadding(clean)) {
      stylePenalty += 2;
      issues.push({
        gate: 'style',
        severity: 'warning',
        message: `[body[${idx}]] 도입 쿠션·겹말·은유 감지`,
        detail: clean.slice(0, 80),
      });
    }
    if (idx === 0 && hasFirstPersonMemoirOpener(clean)) {
      highSeverityStyleCount += 1;
      stylePenalty += 3;
      issues.push({
        gate: 'style',
        severity: 'error',
        message: '[body[0]] 1인칭 감상·회고 도입부 감지',
        detail: clean.slice(0, 80),
      });
    }
  }

  for (const bullet of parts.danglingBullets) {
    highSeverityStyleCount += 1;
    stylePenalty += 3;
    issues.push({
      gate: 'style',
      severity: 'error',
      message: '본문에 미완결 점검 불릿(~는지) 포함 (checkpoints 배열로 분리 필요)',
      detail: bullet.slice(0, 80),
    });
  }

  // Gate 4: Markdown rendering, chart DSL parsing, and raw markdown leak check
  for (const [idx, chartBody] of parts.chartBlocks.entries()) {
    const parsedChart = parseChartBlock(chartBody);
    if (!parsedChart) {
      issues.push({
        gate: 'markdown_chart',
        severity: 'error',
        message: `차트 블록 #${idx + 1} 파싱 실패 (유효하지 않은 chart DSL)`,
        detail: chartBody.split(/\r?\n/)[0]?.slice(0, 80),
      });
    }
  }
  const rendered = renderSafeMarkdown(data.bodyMarkdown);
  if (rendered.html.includes('data-editorial-chart="fallback"')) {
    issues.push({
      gate: 'markdown_chart',
      severity: 'error',
      message: '렌더링 결과에 차트 폴백(fallback) 블록이 포함됨',
    });
  }
  const renderedVisibleText = stripRenderedHtmlForLeakCheck(rendered.html);
  for (const token of ['**', '==', '~~']) {
    if (renderedVisibleText.includes(token)) {
      issues.push({
        gate: 'markdown_chart',
        severity: 'error',
        message: `렌더링된 본문 HTML에 원시 마크다운 기호(${token}) 누출 감지`,
      });
    }
  }

  // Gate 5: Contextual internal link hub matching (evaluate written copy keywords independent of static slug presets)
  const matchedHubs = selectContextualHubsForBriefing(
    {
      slug: '',
      title: data.title,
      summary: data.summary,
      bodyMarkdown: data.bodyMarkdown,
      sectorCode: data.sectorCode,
      marketScope: data.marketScope,
      publishedAt: '',
    },
    2,
  ).map((hub) => hub.href);

  const roadmapSpec = findRoadmapSpecBySlug(data.slug);
  const expectedHub = roadmapSpec ? roadmapSpec.primaryHub : null;
  if (expectedHub && expectedHub !== '/research' && !matchedHubs.includes(expectedHub)) {
    issues.push({
      gate: 'internal_links',
      severity: 'error',
      message: `목표 허브(${expectedHub})가 문맥형 내부링크에 매칭되지 않음 (현재: ${matchedHubs.join(', ')})`,
    });
  }

  const structFlags = hasMarkdownTableOrChart(data.bodyMarkdown);
  const hasErrors = issues.some((i) => i.severity === 'error');
  return {
    ok: !hasErrors,
    slug: data.slug,
    title: data.title,
    readableCharCount,
    chartCount: parts.chartBlocks.length,
    tableCount: parts.tableCount || (structFlags.hasTable ? 1 : 0),
    matchedHubs,
    expectedHub,
    stylePenalty,
    highSeverityStyleCount,
    issues,
  };
}
