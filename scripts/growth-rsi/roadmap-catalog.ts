import type { RoadmapArticleSpec } from './types.js';

/**
 * Canonical 20-article evergreen SEO roadmap catalog mirrored from
 * `docs/evergreen-seo-roadmap.md` (#1 ~ #20, Batch 1 -> Batch 2 -> Batch 3).
 */
export const EVERGREEN_ROADMAP_CATALOG: readonly RoadmapArticleSpec[] = [
  // Batch 1 (#1 ~ #7)
  {
    rank: 1,
    code: 'A1',
    batch: 'Batch 1',
    slug: 'us-stock-dependent-1m-deduction-minor-gift',
    sectorCode: 'other',
    primaryHub: '/tools/us-stock-tax',
    primaryKeyword: '해외주식 부양가족 100만원',
    requiresCompanySync: false,
  },
  {
    rank: 2,
    code: 'B3',
    batch: 'Batch 1',
    slug: 'korea-listed-us-etf-real-expense-ratio-comparison',
    sectorCode: 'other',
    primaryHub: '/tools/tax-saving-accounts',
    primaryKeyword: '미국 S&P500 ETF 실부담비용 비교',
    requiresCompanySync: false,
  },
  {
    rank: 3,
    code: 'B1',
    batch: 'Batch 1',
    slug: 'pension-isa-us-dividend-foreign-tax-credit-2026',
    sectorCode: 'other',
    primaryHub: '/tools/tax-saving-accounts',
    primaryKeyword: '연금저축 외국납부세액공제 2026',
    requiresCompanySync: false,
  },
  {
    rank: 4,
    code: 'C1',
    batch: 'Batch 1',
    slug: 'korea-household-net-worth-2026-mean-vs-median',
    sectorCode: 'other',
    primaryHub: '/investor-life',
    primaryKeyword: '2026년 연령대별 평균 순자산',
    requiresCompanySync: false,
  },
  {
    rank: 5,
    code: 'A2',
    batch: 'Batch 1',
    slug: 'us-stock-tax-fifo-vs-moving-average-brokers',
    sectorCode: 'other',
    primaryHub: '/tools/us-stock-tax',
    primaryKeyword: '해외주식 양도세 선입선출 이동평균',
    requiresCompanySync: false,
  },
  {
    rank: 6,
    code: 'C2',
    batch: 'Batch 1',
    slug: 'korea-retirement-living-cost-354m-pension-gap-2026',
    sectorCode: 'other',
    primaryHub: '/investor-life',
    primaryKeyword: '부부 은퇴 적정생활비 2026',
    requiresCompanySync: false,
  },
  {
    rank: 7,
    code: 'D1',
    batch: 'Batch 1',
    slug: 'ai-power-grid-transformer-hd-hyundai-ge-vernova-vertiv',
    sectorCode: 'power_energy',
    primaryHub: '/research',
    primaryKeyword: 'AI 전력망 관련주 비교',
    requiresCompanySync: false,
  },
  // Batch 2 (#8 ~ #15)
  {
    rank: 8,
    code: 'A3',
    batch: 'Batch 2',
    slug: 'us-stock-tax-hometax-self-filing-late-penalty',
    sectorCode: 'other',
    primaryHub: '/tools/us-stock-tax',
    primaryKeyword: '해외주식 양도소득세 홈택스 신고',
    requiresCompanySync: false,
  },
  {
    rank: 9,
    code: 'B2',
    batch: 'Batch 2',
    slug: 'productive-finance-isa-vs-brokerage-isa-2027',
    sectorCode: 'other',
    primaryHub: '/tools/tax-saving-accounts',
    primaryKeyword: '생산적금융 ISA 중개형 ISA 차이',
    requiresCompanySync: false,
  },
  {
    rank: 10,
    code: 'B4',
    batch: 'Batch 2',
    slug: 'pension-savings-600-vs-irp-300-tax-credit-order',
    sectorCode: 'other',
    primaryHub: '/tools/tax-saving-accounts',
    primaryKeyword: '연금저축 IRP 차이',
    requiresCompanySync: false,
  },
  {
    rank: 11,
    code: 'B5',
    batch: 'Batch 2',
    slug: 'private-pension-15m-limit-withdrawal-order-55',
    sectorCode: 'other',
    primaryHub: '/tools/tax-saving-accounts',
    primaryKeyword: '사적연금 분리과세 1500만원',
    requiresCompanySync: false,
  },
  {
    rank: 12,
    code: 'A5',
    batch: 'Batch 2',
    slug: 'us-stock-dividend-vs-capital-gain-health-insurance',
    sectorCode: 'other',
    primaryHub: '/tools/us-stock-tax',
    primaryKeyword: '해외주식 배당금 건강보험료 피부양자',
    requiresCompanySync: false,
  },
  {
    rank: 13,
    code: 'C3',
    batch: 'Batch 2',
    slug: 'national-pension-2026-reform-early-vs-deferred-breakeven',
    sectorCode: 'other',
    primaryHub: '/investor-life',
    primaryKeyword: '국민연금 조기수령 연기수령 손익분기',
    requiresCompanySync: false,
  },
  {
    rank: 14,
    code: 'D2',
    batch: 'Batch 2',
    slug: 'eli-lilly-vs-novo-nordisk-glp1-oral-pill-race',
    sectorCode: 'bio_health',
    primaryHub: '/research',
    primaryKeyword: '일라이 릴리 노보 노디스크 비교',
    requiresCompanySync: false,
  },
  {
    rank: 15,
    code: 'C4',
    batch: 'Batch 2',
    slug: 'trinity-4-percent-rule-sequence-risk-cash-bucket',
    sectorCode: 'other',
    primaryHub: '/investor-life',
    primaryKeyword: '은퇴 4% 룰 함정',
    requiresCompanySync: false,
  },
  // Batch 3 (#16 ~ #20)
  {
    rank: 16,
    code: 'A4',
    batch: 'Batch 3',
    slug: 'spouse-us-stock-gift-4month-average-tax-guide',
    sectorCode: 'other',
    primaryHub: '/tools/us-stock-tax',
    primaryKeyword: '배우자 해외주식 증여 방법',
    requiresCompanySync: false,
  },
  {
    rank: 17,
    code: 'B6',
    batch: 'Batch 3',
    slug: 'irp-severance-pension-tax-50-percent-reduction-2026',
    sectorCode: 'other',
    primaryHub: '/tools/tax-saving-accounts',
    primaryKeyword: '퇴직금 IRP 퇴직소득세 50% 감면',
    requiresCompanySync: false,
  },
  {
    rank: 18,
    code: 'D3',
    batch: 'Batch 3',
    slug: 'tsmc-asml-samsung-foundry-high-na-euv-gap',
    sectorCode: 'semiconductor_ai',
    primaryHub: '/research',
    primaryKeyword: 'TSMC 삼성전자 파운드리 점유율',
    requiresCompanySync: false,
  },
  {
    rank: 19,
    code: 'D4',
    batch: 'Batch 3',
    slug: 'korea-defense-backlog-us-navy-mro-comparison',
    sectorCode: 'defense_shipbuilding',
    primaryHub: '/research',
    primaryKeyword: 'K방산 수주잔고 비교',
    requiresCompanySync: true,
  },
  {
    rank: 20,
    code: 'D5',
    batch: 'Batch 3',
    slug: 'ev-slowdown-lges-ess-hyundai-toyota-hybrid',
    sectorCode: 'mobility_battery',
    primaryHub: '/research',
    primaryKeyword: 'LG에너지솔루션 ESS 전환',
    requiresCompanySync: false,
  },
] as const;

export function findRoadmapSpecBySlug(slug: string): RoadmapArticleSpec | null {
  const normalized = slug.trim();
  return EVERGREEN_ROADMAP_CATALOG.find((item) => item.slug === normalized) ?? null;
}

export function pickNextRoadmapTarget(
  publishedSlugs: ReadonlySet<string>,
  draftSlugs: ReadonlySet<string>,
): RoadmapArticleSpec | null {
  for (const item of EVERGREEN_ROADMAP_CATALOG) {
    if (!publishedSlugs.has(item.slug) && !draftSlugs.has(item.slug)) {
      return item;
    }
  }
  return null;
}
