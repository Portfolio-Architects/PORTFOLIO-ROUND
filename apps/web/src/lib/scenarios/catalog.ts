import { DEPENDENT_AND_FIFO_SCENARIOS } from '../../data/scenarios/dependent-and-fifo-scenarios.js';
import { ISA_AND_DIVIDEND_SCENARIOS } from '../../data/scenarios/isa-and-dividend-scenarios.js';
import { JAN2027_FILING_AND_DIVIDEND_SCENARIOS } from '../../data/scenarios/jan2027-filing-and-dividend-scenarios.js';
import { TAX_SAVING_AND_YEAREND_SCENARIOS } from '../../data/scenarios/tax-saving-and-yearend-scenarios.js';
import { US_ETF_COST_SCENARIOS } from '../../data/scenarios/us-etf-cost-scenarios.js';
import { US_STOCK_TAX_SCENARIOS } from '../../data/scenarios/us-stock-tax-scenarios.js';
import { buildBreadcrumbListNode } from '../seo/json-ld.js';
import type { ScenarioCategoryId, ScenarioCategoryMeta, UtilityScenario } from './types.js';

export const SCENARIO_CATEGORIES: readonly ScenarioCategoryMeta[] = [
  {
    id: 'us_stock_tax',
    label: '해외주식 양도세 구간별 절세',
    shortLabel: '해외주식 양도세',
    description: '수익 500만, 1,000만, 2,000만, 3,000만 원 구간별 5월 확정신고, 분할 익절, 손익통산과 배우자 증여 계산',
    primaryToolHref: '/tools/us-stock-tax',
    primaryToolLabel: '해외주식 양도소득세 계산기',
  },
  {
    id: 'acquisition_dependent',
    label: '취득가 산정과 연말정산 부양가족',
    shortLabel: '취득가와 부양가족',
    description: '선입선출과 이동평균 부분 매도 세금 차이, 자녀 180만·만 70세 부모님 160만 원 연말정산 탈락 손실',
    primaryToolHref: '/tools/dependent-1m-check',
    primaryToolLabel: '연말정산 부양가족 100만 원 판정기',
  },
  {
    id: 'us_etf_cost',
    label: '국내상장 미국 ETF 실부담비용 비교',
    shortLabel: '미국 ETF 실부담',
    description: 'S&P500, 나스닥100, 미국배당다우존스 운용사별 실부담비용률과 절세계좌 세후 격차',
    primaryToolHref: '/tools/us-etf-real-cost',
    primaryToolLabel: '국내상장 미국 ETF 실부담비용 비교기',
  },
  {
    id: 'productive_isa_dividend',
    label: '2027 생산적금융 ISA와 배당 건보료',
    shortLabel: '생산적금융 ISA와 배당',
    description: '청년형·국민성장형 ISA 중복 배분과 연 배당 1,200만·2,200만·2,500만 원 ISA 분산 건보료 경계선',
    primaryToolHref: '/tools/dividend-tax',
    primaryToolLabel: '배당소득세 건보료 계산기',
  },
  {
    id: 'tax_saving_accounts',
    label: '연금저축 IRP ISA 세액공제 전략',
    shortLabel: '절세계좌 세액공제',
    description: '연금저축 600만과 IRP 300만 세액공제, 총급여 8,000만 원 3계좌 조합, ISA 3년 만기 연금전환 비교',
    primaryToolHref: '/tools/tax-saving-accounts',
    primaryToolLabel: '절세계좌 조합 시뮬레이터',
  },
] as const;

const ALL_SCENARIOS: readonly UtilityScenario[] = [
  ...US_STOCK_TAX_SCENARIOS,
  ...DEPENDENT_AND_FIFO_SCENARIOS,
  ...US_ETF_COST_SCENARIOS,
  ...ISA_AND_DIVIDEND_SCENARIOS,
  ...TAX_SAVING_AND_YEAREND_SCENARIOS,
  ...JAN2027_FILING_AND_DIVIDEND_SCENARIOS,
];

const SCENARIO_BY_SLUG = new Map<string, UtilityScenario>(
  ALL_SCENARIOS.map((scenario) => [scenario.slug, scenario]),
);

const CATEGORY_BY_ID = new Map<ScenarioCategoryId, ScenarioCategoryMeta>(
  SCENARIO_CATEGORIES.map((meta) => [meta.id, meta]),
);

/**
 * Returns all published programmatic utility scenario pages in canonical display order.
 * Designed for direct wiring into `sitemap.xml.ts`, `llms.txt.ts`, and `/tools/scenarios`.
 */
export function listPublishedScenarios(): readonly UtilityScenario[] {
  return ALL_SCENARIOS;
}

/**
 * Looks up a published scenario by URL slug (returns `null` when unknown).
 */
export function getScenarioBySlug(slug: string): UtilityScenario | null {
  if (typeof slug !== 'string') return null;
  const normalized = slug.trim();
  if (!normalized) return null;
  return SCENARIO_BY_SLUG.get(normalized) ?? null;
}

export function listScenariosByCategory(category: ScenarioCategoryId): readonly UtilityScenario[] {
  return ALL_SCENARIOS.filter((scenario) => scenario.category === category);
}

export function getScenarioCategoryMeta(category: ScenarioCategoryId): ScenarioCategoryMeta {
  return CATEGORY_BY_ID.get(category) ?? SCENARIO_CATEGORIES[0]!;
}

export function getSiblingScenarios(scenario: UtilityScenario): readonly UtilityScenario[] {
  const out: UtilityScenario[] = [];
  for (const slug of scenario.siblingSlugs) {
    if (slug === scenario.slug) continue;
    const found = SCENARIO_BY_SLUG.get(slug);
    if (found) out.push(found);
  }
  return out;
}

export function getScenarioCatalogLastModified(): string {
  let latest = '2026-12-25';
  for (const scenario of ALL_SCENARIOS) {
    if (scenario.asOf > latest) latest = scenario.asOf;
  }
  return latest;
}

/**
 * Flattens all user-visible prose, table cells, checkpoints, and FAQs of a scenario
 * into normalized plain text for density and pairwise Jaccard uniqueness checks.
 */
export function getScenarioReadableText(scenario: UtilityScenario): string {
  const parts: string[] = [
    scenario.title,
    scenario.summary,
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
  return parts
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds combined `WebPage` + `FAQPage` + `BreadcrumbList` JSON-LD graph for a scenario page.
 * FAQs are synced 1:1 with the visible `<details>` items rendered on `/tools/scenarios/[slug]`.
 */
export function buildScenarioPageJsonLd(params: {
  siteOrigin: string;
  scenario: UtilityScenario;
  brandName?: string;
}): Record<string, unknown> {
  const origin = params.siteOrigin.replace(/\/+$/, '') || 'https://roundfolio.net';
  const brandName = params.brandName || '라운드';
  const { scenario } = params;
  const pageUrl = `${origin}${scenario.canonicalPath}`;

  const graph: Array<Record<string, unknown>> = [
    {
      '@type': 'WebPage',
      '@id': `${pageUrl}#webpage`,
      url: pageUrl,
      name: scenario.seoTitle,
      description: scenario.seoDescription,
      inLanguage: 'ko-KR',
      dateModified: scenario.asOf,
      isPartOf: {
        '@type': 'WebSite',
        '@id': `${origin}/#website`,
        name: brandName,
        url: `${origin}/`,
      },
      publisher: {
        '@type': 'Organization',
        '@id': `${origin}/#organization`,
        name: brandName,
        url: `${origin}/`,
      },
    },
    {
      '@type': 'FAQPage',
      '@id': `${pageUrl}#faq`,
      mainEntity: scenario.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    },
    buildBreadcrumbListNode(origin, [
      { name: '홈', path: '/' },
      { name: '투자 계산기', path: '/tools' },
      { name: '상황별 계산 시나리오', path: '/tools/scenarios' },
      { name: scenario.title, path: scenario.canonicalPath },
    ]),
  ];

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}
