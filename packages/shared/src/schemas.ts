import { z } from 'zod';
import { SECTOR_CODES, type SectorCode } from './sectors.js';

export const SectorCodeSchema = z.enum(SECTOR_CODES);

export const SignalTypeSchema = z.enum([
  'contrarian',
  'bottleneck',
  'capex_order',
  'regulation_policy',
]);
export type SignalType = z.infer<typeof SignalTypeSchema>;

export const MarketScopeSchema = z.enum(['US', 'KR', 'US_KR', 'GLOBAL']);
export type MarketScope = z.infer<typeof MarketScopeSchema>;

export const ThesisStatusSchema = z.enum(['watching', 'playing_out', 'revised', 'wrong', 'none']);
export type ThesisStatus = z.infer<typeof ThesisStatusSchema>;

export const CheckpointStatusSchema = z.enum(['ok', 'watch', 'broken']);
export type CheckpointStatus = z.infer<typeof CheckpointStatusSchema>;

export const EntityTypeSchema = z.enum(['listed_stock', 'contextual_entity']);
export type EntityType = z.infer<typeof EntityTypeSchema>;

export const CompanyMarketSchema = z.enum(['US', 'KR', 'GLOBAL']);
export type CompanyMarket = z.infer<typeof CompanyMarketSchema>;

export const ImpactDirectionSchema = z.enum(['benefit', 'pressure', 'watch']);
export type ImpactDirection = z.infer<typeof ImpactDirectionSchema>;

export const ContentStatusSchema = z.enum(['draft', 'published', 'archived']);
export type ContentStatus = z.infer<typeof ContentStatusSchema>;

export const SourceTypeSchema = z.enum([
  'us_rss',
  'kr_rss',
  'finnhub',
  'sec_edgar',
  'opendart',
  'manual',
]);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const TriggerPatternSchema = z.enum([
  'cost_pressure',
  'supply_bottleneck',
  'capex_order',
  'regulation_shift',
  'none',
]);
export type TriggerPattern = z.infer<typeof TriggerPatternSchema>;

export const HttpUrlSchema = z
  .string()
  .trim()
  .url('유효한 URL이어야 합니다.')
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'http 또는 https URL만 허용됩니다.' },
  );

export const OptionalHttpUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      return HttpUrlSchema.safeParse(val).success;
    },
    { message: '비워두거나 유효한 http/https URL이어야 합니다.' },
  );

export const SafeImageUrlSchema = z
  .string()
  .trim()
  .refine(
    (v) =>
      v === '' ||
      (v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\')) ||
      v.startsWith('https://') ||
      v.startsWith('http://'),
    { message: '올바른 이미지 URL이 아닙니다.' },
  );

export const CheckpointItemSchema = z.object({
  label: z.string().trim().min(1).max(200),
  status: CheckpointStatusSchema.default('watch'),
  note: z.string().trim().max(400).optional().default(''),
});
export type CheckpointItem = z.infer<typeof CheckpointItemSchema>;

export const FollowupLogItemSchema = z.object({
  date: z.string().trim().min(4).max(32),
  tag: z.string().trim().max(40).optional().default(''),
  note: z.string().trim().min(1).max(800),
});
export type FollowupLogItem = z.infer<typeof FollowupLogItemSchema>;

export const CompanyProfileRowSchema = z.object({
  label: z.string().trim().min(1).max(40),
  value: z.string().trim().min(1).max(300),
});
export type CompanyProfileRow = z.infer<typeof CompanyProfileRowSchema>;

export const CompanyProfileSchema = z.object({
  oneLiner: z.string().trim().max(260).optional().default(''),
  rows: z.array(CompanyProfileRowSchema).max(12).optional().default([]),
});
export type CompanyProfile = z.infer<typeof CompanyProfileSchema>;

export const ExtractedNumberSchema = z.object({
  label: z.string().trim().min(1).max(160),
  value: z.preprocess(
    (v) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : v),
    z.string().trim().min(1).max(80),
  ),
  unit: z.preprocess((v) => (v == null ? '' : v), z.string().trim().max(40).optional().default('')),
  context: z.preprocess(
    (v) => (v == null ? '' : v),
    z.string().trim().max(300).optional().default(''),
  ),
  verbatimQuote: z.string().trim().min(2).max(300),
});
export type ExtractedNumber = z.infer<typeof ExtractedNumberSchema>;

export const ComparisonTableRowSchema = z.object({
  companyName: z.string().trim().min(1).max(120),
  ticker: z.preprocess(
    (v) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : v),
    z.string().trim().nullable().optional().default(null),
  ),
  role: z.string().trim().min(1).max(160),
  impactDirection: ImpactDirectionSchema,
  evidence: z.string().trim().min(1).max(400),
});
export type ComparisonTableRow = z.infer<typeof ComparisonTableRowSchema>;

export const ComparisonTableDraftSchema = z.object({
  headers: z.array(z.string().trim().min(1).max(80)).min(2).max(6),
  rows: z.array(ComparisonTableRowSchema).max(12),
});
export type ComparisonTableDraft = z.infer<typeof ComparisonTableDraftSchema>;

export const ResearchPackVerifiedCompanySchema = z.object({
  companyId: z.string().trim().min(1),
  entityType: EntityTypeSchema,
  nameKo: z.string().trim().min(1),
  ticker: z.string().trim().nullable().optional().default(null),
  market: CompanyMarketSchema.optional().default('GLOBAL'),
  impactDirection: ImpactDirectionSchema,
  rationale: z.string().trim().max(500).optional().default(''),
});
export type ResearchPackVerifiedCompany = z.infer<typeof ResearchPackVerifiedCompanySchema>;

export const ResearchPackSchema = z.object({
  sourceReadMode: z.enum(['full_article', 'snippet_only']).optional().default('snippet_only'),
  sourceFactSummary: z.string().trim().max(1200).optional().default(''),
  factBullets: z.array(z.string().trim().min(1).max(400)).max(8).optional().default([]),
  draftCausalSummary: z
    .object({
      surfaceNews: z.string().trim().max(1200).optional().default(''),
      hiddenMechanism: z.string().trim().max(1500).optional().default(''),
      secondOrderImpact: z.string().trim().max(1500).optional().default(''),
      counterScenario: z.string().trim().max(1200).optional().default(''),
    })
    .optional(),
  extractedNumbers: z.array(ExtractedNumberSchema).max(12).optional().default([]),
  comparisonTableDraft: ComparisonTableDraftSchema.optional(),
  biasQuestions: z.array(z.string().trim().min(1).max(300)).max(5).optional().default([]),
  checkpointCandidates: z.array(z.string().trim().min(1).max(200)).max(5).optional().default([]),
  titleSuggestions: z.array(z.string().trim().min(1).max(160)).max(4).optional().default([]),
  verifiedCompanies: z.array(ResearchPackVerifiedCompanySchema).max(12).optional().default([]),
});
export type ResearchPack = z.infer<typeof ResearchPackSchema>;

export const ListedStockEntitySchema = z.object({
  entityType: z.literal('listed_stock'),
  market: CompanyMarketSchema,
  ticker: z.string().trim().min(1).max(16),
  tvSymbol: z.string().trim().regex(/^[A-Z0-9]+:[A-Z0-9._-]+$/),
  nameKo: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().max(120).optional().default(''),
  sectorCode: SectorCodeSchema.optional().default('other'),
});

export const ContextualEntitySchema = z.object({
  entityType: z.literal('contextual_entity'),
  market: z.literal('GLOBAL'),
  ticker: z.null(),
  tvSymbol: z.null(),
  nameKo: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().max(120).optional().default(''),
  sectorCode: SectorCodeSchema.optional().default('other'),
});

export const CompanyEntitySchema = z.discriminatedUnion('entityType', [
  ListedStockEntitySchema,
  ContextualEntitySchema,
]);
export type CompanyEntityInput = z.infer<typeof CompanyEntitySchema>;

export const AiCandidateCompanySchema = z.object({
  entityType: EntityTypeSchema,
  market: CompanyMarketSchema.optional().default('GLOBAL'),
  ticker: z.string().trim().nullable().optional().default(null),
  nameKo: z.string().trim().min(1),
  nameEn: z.string().trim().optional().default(''),
  impactDirection: ImpactDirectionSchema,
  rationale: z.string().trim().min(5).max(500),
});
export type AiCandidateCompany = z.infer<typeof AiCandidateCompanySchema>;

function sanitizeResilientStringArray(
  raw: unknown,
  maxCharLen: number,
  maxItems: number,
): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    out.push(trimmed.slice(0, maxCharLen));
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeResilientExtractedNumbers(raw: unknown): ExtractedNumber[] {
  if (!Array.isArray(raw)) return [];
  const out: ExtractedNumber[] = [];
  for (const item of raw) {
    const parsed = ExtractedNumberSchema.safeParse(item);
    if (parsed.success) {
      out.push(parsed.data);
      if (out.length >= 12) break;
    }
  }
  return out;
}

function sanitizeResilientComparisonTable(raw: unknown): ComparisonTableDraft | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as { headers?: unknown; rows?: unknown };
  const headers = sanitizeResilientStringArray(obj.headers, 80, 6);
  if (headers.length < 2) return undefined;
  const rows: ComparisonTableRow[] = [];
  if (Array.isArray(obj.rows)) {
    for (const r of obj.rows) {
      const parsed = ComparisonTableRowSchema.safeParse(r);
      if (parsed.success) {
        rows.push(parsed.data);
        if (rows.length >= 12) break;
      }
    }
  }
  return { headers, rows };
}

export const AiBriefingOutputSchema = z.object({
  title: z.string().trim().min(6).max(160),
  sectorCode: SectorCodeSchema,
  signalType: SignalTypeSchema,
  marketScope: MarketScopeSchema,
  sourceFactSummary: z.string().trim().min(10).max(800),
  surfaceNews: z.string().trim().min(10).max(800),
  hiddenMechanism: z.string().trim().min(10).max(1200),
  secondOrderImpact: z.string().trim().min(10).max(1200),
  counterScenario: z.string().trim().min(10).max(800),
  nonObviousScore: z.number().int().min(1).max(5),
  nonObviousReason: z.string().trim().min(5).max(500),
  issueNode: z.object({
    title: z.string().trim().min(4).max(140),
    summary: z.string().trim().min(8).max(600),
  }),
  companies: z.array(AiCandidateCompanySchema).min(1).max(10),
  // Research assistant outputs (never ghostwritten prose; isolated in research_pack_json).
  // Resiliently strips malformed LLM sub-entries / null optional fields instead of killing valid candidates.
  factBullets: z.preprocess(
    (v) => sanitizeResilientStringArray(v, 400, 8),
    z.array(z.string().trim().min(1).max(400)).max(8).optional().default([]),
  ),
  extractedNumbers: z.preprocess(
    (v) => sanitizeResilientExtractedNumbers(v),
    z.array(ExtractedNumberSchema).max(12).optional().default([]),
  ),
  comparisonTableDraft: z.preprocess(
    (v) => sanitizeResilientComparisonTable(v),
    ComparisonTableDraftSchema.optional(),
  ),
  biasQuestions: z.preprocess(
    (v) => sanitizeResilientStringArray(v, 300, 5),
    z.array(z.string().trim().min(1).max(300)).max(5).optional().default([]),
  ),
  checkpointCandidates: z.preprocess(
    (v) => sanitizeResilientStringArray(v, 200, 5),
    z.array(z.string().trim().min(1).max(200)).max(5).optional().default([]),
  ),
  titleSuggestions: z.preprocess(
    (v) => sanitizeResilientStringArray(v, 160, 4),
    z.array(z.string().trim().min(1).max(160)).max(4).optional().default([]),
  ),
});
export type AiBriefingOutput = z.infer<typeof AiBriefingOutputSchema>;

export const BriefingDraftPayloadSchema = z.object({
  slug: z.string().trim().min(3).max(160),
  title: z.string().trim().min(6).max(160),
  sectorCode: SectorCodeSchema,
  signalType: SignalTypeSchema,
  marketScope: MarketScopeSchema,
  sourceName: z.string().trim().min(1).max(120),
  sourceUrl: HttpUrlSchema,
  sourcePublishedAt: z.string().trim().min(4),
  // Isolated to '' by AI pipeline so unedited AI prose can never be accidentally published
  sourceFactSummary: z.string().trim().max(1000).optional().default(''),
  surfaceNews: z.string().trim().max(1000).optional().default(''),
  hiddenMechanism: z.string().trim().max(1500).optional().default(''),
  secondOrderImpact: z.string().trim().max(1500).optional().default(''),
  counterScenario: z.string().trim().max(1000).optional().default(''),
  nonObviousScore: z.number().int().min(1).max(5),
  editorNote: z.string().trim().max(1000).optional().default(''),
  researchPack: ResearchPackSchema.optional(),
  issueNode: z.object({
    slug: z.string().trim().min(3).max(160),
    title: z.string().trim().min(4).max(140),
    summary: z.string().trim().min(6).max(600),
  }),
  edges: z
    .array(
      z.object({
        companyId: z.string().trim().min(1),
        entityType: EntityTypeSchema,
        impactDirection: ImpactDirectionSchema,
        rationale: z.string().trim().min(5).max(500),
      }),
    )
    .min(1),
});
export type BriefingDraftPayload = z.infer<typeof BriefingDraftPayloadSchema>;

export const AdminBriefingCompanyTagSchema = z.object({
  companyId: z.string().trim().min(1),
  impactDirection: ImpactDirectionSchema.default('watch'),
});
export type AdminBriefingCompanyTag = z.infer<typeof AdminBriefingCompanyTagSchema>;

/**
 * 통합 글쓰기 스튜디오 저장/발행 스키마.
 * 필수 입력은 제목(title) · 섹터(sectorCode) · 본문(bodyMarkdown, 초안 저장 시 빈 문자열 허용)이며
 * 출처·요약·3줄 인과·편향·신호등·사후 복기·종목 태그는 모두 선택 입력이다.
 */
export const AdminBriefingMutationSchema = z.object({
  title: z.string().trim().min(2).max(180),
  sectorCode: SectorCodeSchema,
  bodyMarkdown: z.string().max(120_000).optional().default(''),
  summary: z.string().trim().max(600).optional().default(''),
  coverImageUrl: SafeImageUrlSchema.optional().default(''),
  signalType: SignalTypeSchema.optional().default('contrarian'),
  marketScope: MarketScopeSchema.optional().default('US_KR'),
  sourceName: z.string().trim().max(120).optional().default(''),
  sourceUrl: OptionalHttpUrlSchema.optional().default(''),
  sourcePublishedAt: z.string().trim().optional().default(''),
  sourceFactSummary: z.string().trim().max(1000).optional().default(''),
  surfaceNews: z.string().trim().max(1000).optional().default(''),
  hiddenMechanism: z.string().trim().max(1500).optional().default(''),
  secondOrderImpact: z.string().trim().max(1500).optional().default(''),
  counterScenario: z.string().trim().max(1000).optional().default(''),
  baseScenario: z.string().trim().max(1200).optional().default(''),
  thesisStatus: ThesisStatusSchema.optional().default('watching'),
  confidencePct: z.number().int().min(0).max(100).nullable().optional().default(null),
  biasNote: z.string().trim().max(600).optional().default(''),
  checkpoints: z.array(CheckpointItemSchema).max(10).optional().default([]),
  followupLogs: z.array(FollowupLogItemSchema).max(50).optional().default([]),
  nonObviousScore: z.number().int().min(1).max(5).optional().default(4),
  editorNote: z.string().trim().max(1000).optional().default(''),
  isPinned: z.boolean().optional().default(false),
  status: ContentStatusSchema.optional(),
  issueTitle: z.string().trim().max(140).optional(),
  issueSummary: z.string().trim().max(600).optional(),
  companyTags: z.array(AdminBriefingCompanyTagSchema).max(20).optional(),
  edges: z
    .array(
      z.object({
        companyId: z.string().trim().min(1),
        impactDirection: ImpactDirectionSchema,
        rationale: z.string().trim().min(3).max(500),
      }),
    )
    .optional(),
});
export type AdminBriefingMutation = z.infer<typeof AdminBriefingMutationSchema>;

export const AdminColumnMutationSchema = z.object({
  title: z.string().trim().min(3).max(180),
  slug: z.string().trim().min(2).max(160).optional(),
  summary: z.string().trim().min(5).max(500),
  bodyMarkdown: z.string().trim().min(10).max(100_000),
  coverImageUrl: SafeImageUrlSchema.optional().default(''),
  sectorCode: SectorCodeSchema,
  status: ContentStatusSchema.optional().default('draft'),
  isPinned: z.boolean().optional().default(false),
  companyIds: z.array(z.string().trim().min(1)).max(20).optional().default([]),
});
export type AdminColumnMutation = z.infer<typeof AdminColumnMutationSchema>;

export const IngestDraftsRequestSchema = z
  .object({
    drafts: z.array(BriefingDraftPayloadSchema).max(30).default([]),
    rawItems: z
      .array(
        z.object({
          id: z.string().trim().min(1),
          urlHash: z.string().trim().min(8),
          sourceType: SourceTypeSchema,
          sourceName: z.string().trim().min(1),
          url: HttpUrlSchema,
          title: z.string().trim().min(1),
          snippet: z.string().max(2000).optional().default(''),
          publishedAt: z.string().trim().min(4),
          filterStatus: z.enum(['collected', 'filtered_out', 'passed', 'drafted']),
          triggerPattern: TriggerPatternSchema.optional().default('none'),
        }),
      )
      .max(500)
      .optional()
      .default([]),
  })
  .refine((data) => data.drafts.length > 0 || data.rawItems.length > 0, {
    message: 'drafts 또는 rawItems 중 하나 이상이 필요합니다.',
  });
export type IngestDraftsRequest = z.infer<typeof IngestDraftsRequestSchema>;

export const IngestCompanyItemSchema = z
  .object({
    id: z.string().trim().min(1),
    entityType: EntityTypeSchema,
    market: CompanyMarketSchema,
    ticker: z.string().trim().nullable(),
    tvSymbol: z.string().trim().nullable(),
    nameKo: z.string().trim().min(1),
    nameEn: z.string().trim().optional().default(''),
    aliases: z.array(z.string().trim().min(1)).optional().default([]),
    sectorCode: SectorCodeSchema.optional().default('other'),
    isActive: z.boolean().optional().default(true),
  })
  .superRefine((c, ctx) => {
    if (c.entityType === 'listed_stock') {
      if (!c.ticker) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ticker'],
          message: 'listed_stock requires non-null ticker',
        });
      }
      if (!c.tvSymbol || !/^[A-Z0-9]+:[A-Z0-9._-]+$/.test(c.tvSymbol)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['tvSymbol'],
          message: 'listed_stock requires valid TradingView symbol (e.g., NASDAQ:MU, KRX:005930, TSE:6981)',
        });
      }
    }
  });

export const IngestCompaniesRequestSchema = z.object({
  companies: z.array(IngestCompanyItemSchema).min(1).max(5000),
});
export type IngestCompaniesRequest = z.infer<typeof IngestCompaniesRequestSchema>;

export const SIGNAL_TYPE_LABELS: Record<SignalType, string> = {
  contrarian: '역발상',
  bottleneck: '공급 병목',
  capex_order: '설비·수주',
  regulation_policy: '규제·반사이익',
};

export const IMPACT_DIRECTION_LABELS: Record<ImpactDirection, string> = {
  benefit: '2차 수혜',
  pressure: '원가부담·피해',
  watch: '관찰',
};

export const MARKET_SCOPE_LABELS: Record<MarketScope, string> = {
  US: '미국',
  KR: '한국',
  US_KR: '미국·한국',
  GLOBAL: '거시·글로벌',
};

export const THESIS_STATUS_LABELS: Record<ThesisStatus, string> = {
  watching: '관찰 중',
  playing_out: '적중·진행 중',
  revised: '수정됨',
  wrong: '빗나감(복기)',
  none: '상태 없음',
};

export const CHECKPOINT_STATUS_LABELS: Record<CheckpointStatus, string> = {
  ok: '양호',
  watch: '경계',
  broken: '위험',
};

/**
 * Formats ASCII-only exchange + ticker badge for monospace UI chips
 * (e.g., KR -> 'KRX 009150', US -> 'US AAPL', GLOBAL + 'TSE:6981' -> 'TSE 6981').
 */
export function formatCompanyTickerBadge(company: {
  market: CompanyMarket;
  ticker: string;
  tvSymbol?: string | null;
}): string {
  const ticker = company.ticker.trim();
  if (company.market === 'KR') return `KRX ${ticker}`;
  if (company.market === 'US') return `US ${ticker}`;
  const exchange = company.tvSymbol?.includes(':')
    ? company.tvSymbol.split(':')[0]?.trim().toUpperCase()
    : '';
  return `${exchange || 'GLOBAL'} ${ticker}`;
}

export function formatListedMarketLabel(company: {
  market: CompanyMarket;
  tvSymbol?: string | null;
}): string {
  if (company.market === 'KR') return '한국 상장사';
  if (company.market === 'US') return '미국 상장사';
  const exchange = company.tvSymbol?.includes(':')
    ? company.tvSymbol.split(':')[0]?.trim().toUpperCase()
    : '';
  switch (exchange) {
    case 'TSE':
    case 'TYO':
      return '일본 상장사';
    case 'TWSE':
    case 'TPEX':
      return '대만 상장사';
    case 'HKEX':
      return '홍콩 상장사';
    case 'SZSE':
    case 'SSE':
      return '중국 상장사';
    case 'EURONEXT':
    case 'EPA':
    case 'XETR':
    case 'LSE':
      return '유럽 상장사';
    case 'TADAWUL':
      return '사우디 상장사';
    default:
      return '해외 상장사';
  }
}

export function parseCheckpointsJson(raw: unknown): CheckpointItem[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    const res = z.array(CheckpointItemSchema).safeParse(parsed);
    return res.success ? res.data : [];
  } catch {
    return [];
  }
}

export function parseFollowupLogsJson(raw: unknown): FollowupLogItem[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    const res = z.array(FollowupLogItemSchema).safeParse(parsed);
    return res.success ? res.data : [];
  } catch {
    return [];
  }
}

export function parseCompanyProfileJson(raw: unknown): CompanyProfile | null {
  if (typeof raw !== 'string' || !raw.trim() || raw.trim() === '{}') return null;
  try {
    const parsed = JSON.parse(raw);
    const res = CompanyProfileSchema.safeParse(parsed);
    if (!res.success) return null;
    if (!res.data.oneLiner && res.data.rows.length === 0) return null;
    return res.data;
  } catch {
    return null;
  }
}

export function parseResearchPackJson(raw: unknown): ResearchPack | null {
  if (typeof raw !== 'string' || !raw.trim() || raw.trim() === '{}') return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Object.keys(parsed).length === 0) return null;
    const res = ResearchPackSchema.safeParse(parsed);
    return res.success ? res.data : null;
  } catch {
    return null;
  }
}

export function slugify(input: string, fallbackPrefix = 'item'): string {
  const cleaned = input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 72);

  return cleaned.length >= 2 ? cleaned : `${fallbackPrefix}-${Date.now().toString(36)}`;
}

export interface SectorCountItem {
  sectorCode: SectorCode;
}

export interface DonutSliceCount {
  sectorCode: SectorCode;
  count: number;
  ratio: number;
}

/**
 * 도넛 차트와 우측 통합 피드가 100% 동일한 항목 목록에서 집계되도록 보장하는 단일 순수 함수.
 */
export function aggregateSectorCounts(items: readonly SectorCountItem[]): {
  total: number;
  bySector: Map<SectorCode, DonutSliceCount>;
} {
  const counts = new Map<SectorCode, number>();
  for (const code of SECTOR_CODES) {
    counts.set(code, 0);
  }
  for (const item of items) {
    const code = SECTOR_CODES.includes(item.sectorCode) ? item.sectorCode : 'other';
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  const total = items.length;
  const bySector = new Map<SectorCode, DonutSliceCount>();
  for (const code of SECTOR_CODES) {
    const count = counts.get(code) ?? 0;
    bySector.set(code, {
      sectorCode: code,
      count,
      ratio: total > 0 ? count / total : 0,
    });
  }
  return { total, bySector };
}
