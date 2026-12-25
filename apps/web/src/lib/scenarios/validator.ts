import {
  computeNgramJaccardSimilarity,
  isApprovedOfficialSourceUrl,
  parseStrictCalendarIsoDate,
} from '../engine-a-publish-gate.js';
import {
  findForbiddenAiPhrases,
  hasDecorativePunctuation,
} from '../investor-life/quality-rules/constants.js';
import { getScenarioReadableText } from './catalog.js';
import type { UtilityScenario } from './types.js';

export const SCENARIO_OFFICIAL_SOURCE_HOSTS: readonly string[] = [
  'nts.go.kr',
  'law.go.kr',
  'dis.kofia.or.kr',
  'kofia.or.kr',
  'nhis.or.kr',
  'nps.or.kr',
  'moef.go.kr',
  'fsc.go.kr',
  'kostat.go.kr',
] as const;

export const SCENARIO_MIN_READABLE_CHARS = 1_200;
export const SCENARIO_MAX_PAIRWISE_JACCARD = 0.45;
export const SCENARIO_MIN_COMPARISON_ROWS = 3;
export const SCENARIO_MIN_CHECKPOINTS = 2;
export const SCENARIO_MIN_FAQS = 2;

export interface ScenarioValidationIssue {
  readonly slug: string;
  readonly rule:
    | 'unique_slug'
    | 'canonical_path'
    | 'readable_density'
    | 'pairwise_similarity'
    | 'official_source'
    | 'as_of_date'
    | 'comparison_table'
    | 'checkpoints'
    | 'faqs'
    | 'calculator_deeplink'
    | 'forbidden_ai_phrase'
    | 'raw_markdown'
    | 'decorative_punctuation'
    | 'sibling_reference';
  readonly message: string;
}

export interface ScenarioPairSimilarity {
  readonly slugA: string;
  readonly slugB: string;
  readonly jaccard: number;
}

export interface ScenarioCatalogValidationResult {
  readonly ok: boolean;
  readonly scenarioCount: number;
  readonly issues: readonly ScenarioValidationIssue[];
  readonly maxPairwiseJaccard: number;
  readonly highestSimilarityPair: ScenarioPairSimilarity | null;
  readonly charCountsBySlug: Readonly<Record<string, number>>;
}

function collectAllTextFields(scenario: UtilityScenario): string[] {
  return [
    scenario.title,
    scenario.seoTitle,
    scenario.summary,
    scenario.seoDescription,
    scenario.calculatorLabel,
    scenario.calculatorName,
    ...scenario.keyMetrics.flatMap((m) => [m.label, m.value, m.detail]),
    scenario.comparisonTable.caption,
    ...scenario.comparisonTable.headers,
    ...scenario.comparisonTable.rows.flat(),
    scenario.boundaryHeading,
    ...scenario.boundaryParagraphs,
    ...scenario.checkpoints.flatMap((c) => [c.title, c.detail]),
    ...scenario.faqs.flatMap((f) => [f.question, f.answer]),
    ...scenario.officialSources.flatMap((s) => [s.name, s.note]),
  ];
}

/**
 * Validates an individual utility scenario against density, official source,
 * structure, deep-link, and AGENTS.md writing/rendering safety gates.
 */
export function validateSingleScenario(scenario: UtilityScenario): ScenarioValidationIssue[] {
  const issues: ScenarioValidationIssue[] = [];
  const slug = scenario.slug;

  const expectedCanonical = `/tools/scenarios/${slug}`;
  if (!slug || !/^[a-z0-9-]+$/.test(slug) || scenario.canonicalPath !== expectedCanonical) {
    issues.push({
      slug,
      rule: 'canonical_path',
      message: `canonicalPath("${scenario.canonicalPath}")가 "${expectedCanonical}"와 일치하지 않거나 유효하지 않은 slug입니다.`,
    });
  }

  const readableText = getScenarioReadableText(scenario);
  if (readableText.length < SCENARIO_MIN_READABLE_CHARS) {
    issues.push({
      slug,
      rule: 'readable_density',
      message: `가독 글자수 부족 (${readableText.length}자 < 최소 ${SCENARIO_MIN_READABLE_CHARS}자)`,
    });
  }

  const verifiedSources = scenario.officialSources.filter((src) =>
    isApprovedOfficialSourceUrl(src.url, SCENARIO_OFFICIAL_SOURCE_HOSTS),
  );
  if (verifiedSources.length === 0) {
    issues.push({
      slug,
      rule: 'official_source',
      message: '승인된 1차 공식 기관 출처 도메인 URL이 최소 1건 이상 필요합니다.',
    });
  }

  if (!parseStrictCalendarIsoDate(scenario.asOf)) {
    issues.push({
      slug,
      rule: 'as_of_date',
      message: `기준일 asOf("${scenario.asOf}")가 유효한 YYYY-MM-DD 날짜가 아닙니다.`,
    });
  }

  const colCount = scenario.comparisonTable.headers.length;
  if (colCount < 2 || scenario.comparisonTable.rows.length < SCENARIO_MIN_COMPARISON_ROWS) {
    issues.push({
      slug,
      rule: 'comparison_table',
      message: `비교표 행 부족 (${scenario.comparisonTable.rows.length}행 < 최소 ${SCENARIO_MIN_COMPARISON_ROWS}행)`,
    });
  } else {
    for (let r = 0; r < scenario.comparisonTable.rows.length; r += 1) {
      if (scenario.comparisonTable.rows[r]!.length !== colCount) {
        issues.push({
          slug,
          rule: 'comparison_table',
          message: `비교표 ${r + 1}번째 행의 열 개수(${scenario.comparisonTable.rows[r]!.length})가 헤더(${colCount})와 다릅니다.`,
        });
      }
    }
  }

  if (scenario.checkpoints.length < SCENARIO_MIN_CHECKPOINTS) {
    issues.push({
      slug,
      rule: 'checkpoints',
      message: `예외·주의 체크포인트 부족 (${scenario.checkpoints.length}개 < 최소 ${SCENARIO_MIN_CHECKPOINTS}개)`,
    });
  }

  if (scenario.faqs.length < SCENARIO_MIN_FAQS) {
    issues.push({
      slug,
      rule: 'faqs',
      message: `FAQ 항목 부족 (${scenario.faqs.length}개 < 최소 ${SCENARIO_MIN_FAQS}개)`,
    });
  }

  if (
    !scenario.calculatorHref.startsWith('/tools/') ||
    scenario.calculatorHref.includes('..') ||
    /\s/.test(scenario.calculatorHref)
  ) {
    issues.push({
      slug,
      rule: 'calculator_deeplink',
      message: `계산기 딥링크("${scenario.calculatorHref}")가 /tools/로 시작하는 안전한 경로가 아닙니다.`,
    });
  }

  const allText = collectAllTextFields(scenario).join('\n');
  const forbiddenHits = findForbiddenAiPhrases(allText);
  if (forbiddenHits.length > 0) {
    issues.push({
      slug,
      rule: 'forbidden_ai_phrase',
      message: `금지된 AI 상투어 감지: ${forbiddenHits.join(', ')}`,
    });
  }

  if (allText.includes('**') || allText.includes('==')) {
    issues.push({
      slug,
      rule: 'raw_markdown',
      message: '시나리오 텍스트에 원시 마크다운 강조 기호(**, ==)가 포함되어 있습니다.',
    });
  }

  const titleFields: Array<{ label: string; value: string }> = [
    { label: 'title', value: scenario.title },
    { label: 'seoTitle', value: scenario.seoTitle },
    { label: 'boundaryHeading', value: scenario.boundaryHeading },
    ...scenario.checkpoints.map((c, idx) => ({
      label: `checkpoints[${idx}].title`,
      value: c.title,
    })),
  ];
  for (const field of titleFields) {
    if (hasDecorativePunctuation(field.value)) {
      issues.push({
        slug,
        rule: 'decorative_punctuation',
        message: `${field.label}에 금지된 장식 기호(—, :, ·, 작은따옴표 강조)가 포함되었습니다: "${field.value}"`,
      });
    }
  }

  return issues;
}

/**
 * Validates the entire programmatic scenario catalog including unique slugs/paths,
 * sibling link integrity, and pairwise 3-gram Jaccard anti-doorway threshold (< 0.45).
 */
export function validateScenarioCatalog(
  scenarios: readonly UtilityScenario[],
): ScenarioCatalogValidationResult {
  const issues: ScenarioValidationIssue[] = [];
  const seenSlugs = new Set<string>();
  const seenPaths = new Set<string>();
  const charCountsBySlug: Record<string, number> = {};
  const readableBySlug = new Map<string, string>();

  for (const scenario of scenarios) {
    if (seenSlugs.has(scenario.slug)) {
      issues.push({
        slug: scenario.slug,
        rule: 'unique_slug',
        message: `중복된 slug: "${scenario.slug}"`,
      });
    }
    seenSlugs.add(scenario.slug);

    if (seenPaths.has(scenario.canonicalPath)) {
      issues.push({
        slug: scenario.slug,
        rule: 'canonical_path',
        message: `중복된 canonicalPath: "${scenario.canonicalPath}"`,
      });
    }
    seenPaths.add(scenario.canonicalPath);

    const readable = getScenarioReadableText(scenario);
    charCountsBySlug[scenario.slug] = readable.length;
    readableBySlug.set(scenario.slug, readable);

    issues.push(...validateSingleScenario(scenario));
  }

  for (const scenario of scenarios) {
    for (const sib of scenario.siblingSlugs) {
      if (sib === scenario.slug || !seenSlugs.has(sib)) {
        issues.push({
          slug: scenario.slug,
          rule: 'sibling_reference',
          message: `유효하지 않은 siblingSlug 참조: "${sib}"`,
        });
      }
    }
  }

  let maxPairwiseJaccard = 0;
  let highestSimilarityPair: ScenarioPairSimilarity | null = null;

  for (let i = 0; i < scenarios.length; i += 1) {
    for (let j = i + 1; j < scenarios.length; j += 1) {
      const a = scenarios[i]!;
      const b = scenarios[j]!;
      const textA = readableBySlug.get(a.slug) ?? '';
      const textB = readableBySlug.get(b.slug) ?? '';
      const jaccard = computeNgramJaccardSimilarity(textA, textB, 3);
      if (jaccard > maxPairwiseJaccard) {
        maxPairwiseJaccard = jaccard;
        highestSimilarityPair = {
          slugA: a.slug,
          slugB: b.slug,
          jaccard: Number(jaccard.toFixed(4)),
        };
      }
      if (jaccard >= SCENARIO_MAX_PAIRWISE_JACCARD) {
        issues.push({
          slug: a.slug,
          rule: 'pairwise_similarity',
          message: `"${a.slug}"와 "${b.slug}" 간 3-gram Jaccard 유사도 초과 (${jaccard.toFixed(3)} >= ${SCENARIO_MAX_PAIRWISE_JACCARD})`,
        });
      }
    }
  }

  return {
    ok: issues.length === 0,
    scenarioCount: scenarios.length,
    issues,
    maxPairwiseJaccard: Number(maxPairwiseJaccard.toFixed(4)),
    highestSimilarityPair,
    charCountsBySlug,
  };
}
