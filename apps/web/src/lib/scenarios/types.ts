export type ScenarioCategoryId =
  | 'us_stock_tax'
  | 'acquisition_dependent'
  | 'us_etf_cost'
  | 'productive_isa_dividend'
  | 'tax_saving_accounts';

export interface ScenarioCategoryMeta {
  readonly id: ScenarioCategoryId;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly primaryToolHref: string;
  readonly primaryToolLabel: string;
}

export interface ScenarioKeyMetric {
  readonly label: string;
  readonly value: string;
  readonly detail: string;
  readonly tone?: 'neutral' | 'accent' | 'benefit' | 'pressure';
}

export interface ScenarioComparisonTable {
  readonly caption: string;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface ScenarioCheckpoint {
  readonly title: string;
  readonly detail: string;
}

export interface ScenarioFaq {
  readonly question: string;
  readonly answer: string;
}

export interface ScenarioOfficialSource {
  readonly name: string;
  readonly url: string;
  readonly note: string;
}

export interface UtilityScenario {
  readonly slug: string;
  readonly canonicalPath: string;
  readonly category: ScenarioCategoryId;
  readonly title: string;
  readonly seoTitle: string;
  readonly summary: string;
  readonly seoDescription: string;
  readonly asOf: string;
  readonly calculatorHref: string;
  readonly calculatorLabel: string;
  readonly calculatorName: string;
  readonly keyMetrics: readonly ScenarioKeyMetric[];
  readonly comparisonTable: ScenarioComparisonTable;
  readonly boundaryHeading: string;
  readonly boundaryParagraphs: readonly string[];
  readonly checkpoints: readonly ScenarioCheckpoint[];
  readonly faqs: readonly ScenarioFaq[];
  readonly officialSources: readonly ScenarioOfficialSource[];
  readonly siblingSlugs: readonly string[];
  readonly relatedBriefingSlug?: string;
  readonly relatedBriefingTitle?: string;
}
