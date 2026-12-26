import type {
  GrowthExpansionBacklogItem,
  GrowthExpansionWave,
  RoadmapArticleSpec,
  StatuteFreshnessWarning,
} from './types.js';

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
    primaryHub: '/tools/dependent-1m-check',
    primaryKeyword: '해외주식 부양가족 100만원',
    requiresCompanySync: false,
  },
  {
    rank: 2,
    code: 'B3',
    batch: 'Batch 1',
    slug: 'korea-listed-us-etf-real-expense-ratio-comparison',
    sectorCode: 'other',
    primaryHub: '/tools/us-etf-real-cost',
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
    primaryHub: '/tools/productive-isa',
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

export interface PickNextRoadmapTargetOptions {
  /**
   * Include operator-owned Engine B (`/research`, `D*`) entries.
   * Defaults to `false` under Dual-Engine rules so automated AI growth loops
   * only target Engine A (`tools_faq` / calculator & investor-life) entries.
   */
  includeEngineB?: boolean;
}

export function isEngineARoadmapArticle(spec: RoadmapArticleSpec): boolean {
  return spec.primaryHub !== '/research' && !spec.code.trim().toUpperCase().startsWith('D');
}

export function pickNextRoadmapTarget(
  publishedSlugs: ReadonlySet<string>,
  draftSlugs: ReadonlySet<string>,
  options: PickNextRoadmapTargetOptions = {},
): RoadmapArticleSpec | null {
  const includeEngineB = options.includeEngineB === true;
  for (const item of EVERGREEN_ROADMAP_CATALOG) {
    if (!includeEngineB && !isEngineARoadmapArticle(item)) {
      continue;
    }
    if (!publishedSlugs.has(item.slug) && !draftSlugs.has(item.slug)) {
      return item;
    }
  }
  return null;
}

/**
 * Extensible v2 growth backlog for DAU 100 by 2027-03-31:
 * Q1 Wave 1 & Wave 2 calculators, programmatic long-tail scenario clusters,
 * seasonal Q1 keywords, and official `as_of` statute freshness watch items.
 */
export const GROWTH_EXPANSION_BACKLOG: readonly GrowthExpansionBacklogItem[] = [
  // Q1 Wave 1 Calculators (Immediate launch)
  {
    id: 'calc-us-etf-real-cost',
    wave: 'Q1_WAVE_1',
    category: 'calculator',
    title: '국내상장 미국 ETF 실부담비용과 세후수익률 비교기',
    targetPath: '/tools/us-etf-real-cost',
    primaryHub: '/tools/us-etf-real-cost',
    keywords: ['국내상장 S&P500 ETF 실부담비용', '나스닥100 ETF 수수료 비교', '미국배당다우존스 ETF 비교'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 90,
    officialSource: 'https://dis.kofia.or.kr/',
    seasonalWindow: '2027-01..2027-03',
  },
  {
    id: 'calc-productive-isa',
    wave: 'Q1_WAVE_1',
    category: 'calculator',
    title: '2027 생산적금융 ISA와 기존 중개형 ISA 중복 배분 비교기',
    targetPath: '/tools/productive-isa',
    primaryHub: '/tools/productive-isa',
    keywords: ['생산적금융 ISA 중복 가입', '청년형 생산적금융 ISA 소득공제', '중개형 ISA 미국 ETF 배분'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 90,
    officialSource: 'https://www.moef.go.kr/',
    seasonalWindow: '2027-01..2027-02',
  },
  {
    id: 'calc-dependent-1m-check',
    wave: 'Q1_WAVE_1',
    category: 'calculator',
    title: '연말정산 부양가족 해외주식 100만 원 소득 판정기',
    targetPath: '/tools/dependent-1m-check',
    primaryHub: '/tools/dependent-1m-check',
    keywords: ['해외주식 부양가족 100만원', '자녀 미국주식 연말정산 탈락', '부양가족 의료비 대학등록금 예외'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 120,
    officialSource: 'https://www.nts.go.kr/',
    seasonalWindow: '2027-01..2027-02',
  },
  // Q1 Wave 2 Calculators (Feb-Mar expansion)
  {
    id: 'calc-irp-severance-pension',
    wave: 'Q1_WAVE_2',
    category: 'calculator',
    title: '퇴직금 IRP 일시금과 연금수령 10년 21년 세금 비교기',
    targetPath: '/tools/tax-saving-accounts',
    primaryHub: '/tools/tax-saving-accounts',
    keywords: ['퇴직금 IRP 50% 감면 2026', '퇴직소득세 연금수령 계산기'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 180,
    officialSource: 'https://www.nts.go.kr/',
    seasonalWindow: '2027-02..2027-03',
  },
  {
    id: 'calc-national-pension-breakeven',
    wave: 'Q1_WAVE_2',
    category: 'calculator',
    title: '국민연금 조기수령과 정상 연기수령 손익분기 계산기',
    targetPath: '/investor-life',
    primaryHub: '/investor-life',
    keywords: ['국민연금 조기수령 손익분기', '2026 국민연금 보험료율 9.5%'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 180,
    officialSource: 'https://www.nps.or.kr/',
    seasonalWindow: '2027-02..2027-03',
  },
  {
    id: 'calc-spouse-gift-4m-simulator',
    wave: 'Q1_WAVE_2',
    category: 'calculator',
    title: '배우자와 자녀 해외주식 증여 절세 4개월 평균가 시뮬레이터',
    targetPath: '/tools/us-stock-tax',
    primaryHub: '/tools/us-stock-tax',
    keywords: ['배우자 해외주식 증여 6억', '해외주식 증여 1년 이월과세'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 180,
    officialSource: 'https://www.nts.go.kr/',
    seasonalWindow: '2027-03..2027-05',
  },
  // Programmatic Long-Tail Scenario Clusters
  {
    id: 'scenarios-us-stock-tax-bands',
    wave: 'Q1_WAVE_1',
    category: 'scenario_cluster',
    title: '해외주식 양도세 500만 1000만 3000만 구간과 선입선출 비교 시나리오',
    targetPath: '/tools/scenarios',
    primaryHub: '/tools/scenarios',
    keywords: ['해외주식 수익 1000만원 양도세', '해외주식 수익 3000만원 배우자 증여', '선입선출 이동평균 세금 차이'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 180,
    officialSource: 'https://www.nts.go.kr/',
  },
  {
    id: 'scenarios-etf-real-cost-1v1',
    wave: 'Q1_WAVE_1',
    category: 'scenario_cluster',
    title: 'S&P500 나스닥100 미국배당다우존스 5사 실부담비용 1대1 시나리오',
    targetPath: '/tools/scenarios',
    primaryHub: '/tools/scenarios',
    keywords: ['ACE TIGER KODEX S&P500 실부담비용', '나스닥100 ETF 5사 비교'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 90,
    officialSource: 'https://dis.kofia.or.kr/',
  },
  {
    id: 'scenarios-dividend-nhis-isa',
    wave: 'Q1_WAVE_1',
    category: 'scenario_cluster',
    title: '배당 1200만 2200만 건보료 피부양자와 생산적금융 ISA 배분 시나리오',
    targetPath: '/tools/scenarios',
    primaryHub: '/tools/dividend-tax',
    keywords: ['배당금 1000만원 건보료 피부양자', '직장인 배당 2000만원 보수외 건보료'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 180,
    officialSource: 'https://www.nhis.or.kr/',
  },
  // Seasonal Q1 Keywords
  {
    id: 'season-q1-year-end-tax-dependent',
    wave: 'Q1_WAVE_1',
    category: 'seasonal_keyword',
    title: '1월 2월 연말정산 간소화 부양가족 해외주식 100만 원 탈락 점검',
    targetPath: '/tools/dependent-1m-check',
    primaryHub: '/tools/dependent-1m-check',
    keywords: ['연말정산 배우자 해외주식 100만원', '연말정산 자녀 미국주식 기본공제 탈락'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 120,
    officialSource: 'https://www.nts.go.kr/',
    seasonalWindow: '2027-01..2027-02',
  },
  {
    id: 'season-q1-may-capital-gains-prep',
    wave: 'Q1_WAVE_2',
    category: 'seasonal_keyword',
    title: '3월 선제 5월 해외주식 양도세 홈택스 셀프신고와 무신고 가산세',
    targetPath: '/tools/us-stock-tax',
    primaryHub: '/tools/us-stock-tax',
    keywords: ['5월 해외주식 양도세 신고 기간', '해외주식 양도세 홈택스 위택스'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 180,
    officialSource: 'https://www.nts.go.kr/',
    seasonalWindow: '2027-03..2027-05',
  },
  // Statute & Official Disclosure Freshness Watch Items
  {
    id: 'watch-kofia-etf-real-expense',
    wave: 'ONGOING',
    category: 'statute_freshness',
    title: '금융투자협회 국내상장 미국 ETF 실부담비용률 최신 공시 대조',
    targetPath: '/tools/us-etf-real-cost',
    primaryHub: '/tools/us-etf-real-cost',
    keywords: ['금투협 실부담비용률 공시'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 90,
    officialSource: 'https://dis.kofia.or.kr/',
  },
  {
    id: 'watch-productive-isa-decree',
    wave: 'ONGOING',
    category: 'statute_freshness',
    title: '2027 생산적금융 ISA 시행령과 증권사 출시 요건 점검',
    targetPath: '/tools/productive-isa',
    primaryHub: '/tools/productive-isa',
    keywords: ['생산적금융 ISA 시행령'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 60,
    officialSource: 'https://www.moef.go.kr/',
  },
  {
    id: 'watch-nhis-dependent-threshold',
    wave: 'ONGOING',
    category: 'statute_freshness',
    title: '국민건강보험공단 피부양자와 보수외소득 2000만 원 기준 점검',
    targetPath: '/tools/dividend-tax',
    primaryHub: '/tools/dividend-tax',
    keywords: ['건강보험 피부양자 금융소득 1000만원'],
    asOfDate: '2026-12-25',
    maxFreshnessDays: 180,
    officialSource: 'https://www.nhis.or.kr/',
  },
] as const;

export function listExpansionBacklogByWave(
  wave: GrowthExpansionWave,
): readonly GrowthExpansionBacklogItem[] {
  return GROWTH_EXPANSION_BACKLOG.filter((item) => item.wave === wave);
}

export function findExpiredStatuteWatchItems(
  items: readonly GrowthExpansionBacklogItem[] = GROWTH_EXPANSION_BACKLOG,
  nowMs = Date.now(),
): StatuteFreshnessWarning[] {
  const warnings: StatuteFreshnessWarning[] = [];
  for (const item of items) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.asOfDate)) continue;
    const asOfMs = Date.parse(`${item.asOfDate}T00:00:00Z`);
    if (!Number.isFinite(asOfMs)) continue;
    const ageDays = Math.floor((nowMs - asOfMs) / 86_400_000);
    if (ageDays > item.maxFreshnessDays) {
      warnings.push({
        id: item.id,
        title: item.title,
        targetPath: item.targetPath,
        asOfDate: item.asOfDate,
        ageDays,
        maxFreshnessDays: item.maxFreshnessDays,
        officialSource: item.officialSource,
      });
    }
  }
  return warnings.sort(
    (a, b) => (b.ageDays - b.maxFreshnessDays) - (a.ageDays - a.maxFreshnessDays) || a.id.localeCompare(b.id),
  );
}
