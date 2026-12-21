import {
  countReadableChars,
  estimateReadingMinutes,
  extractExcerpt,
  isSectorCode,
  parseCheckpointsJson,
  parseCompanyProfileJson,
  parseFollowupLogsJson,
  type CheckpointItem,
  type CompanyProfile,
  type ContentStatus,
  type EntityType,
  type FollowupLogItem,
  type ImpactDirection,
  type MarketScope,
  type SectorCode,
  type SignalType,
  type ThesisStatus,
} from '@second-order/shared';

const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function normalizeSectorCode(raw: unknown): SectorCode {
  const s = typeof raw === 'string' ? raw.trim() : '';
  return isSectorCode(s) ? s : 'other';
}

function parseOptionalClampedInt(
  raw: unknown,
  min: number,
  max: number,
): number | null {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  if (typeof raw === 'string' && raw.trim() === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  return Math.min(max, Math.max(min, Math.round(num)));
}
import { sanitizeExternalHttpUrl, sanitizeSafeImageUrl, type DbClient } from '../db.js';
import { parseCompanyAliasesJson, type LinkableCompany } from '../company-autolink.js';
import { rankRelatedBriefingsForArticle } from '../seo/internal-links.js';
import type { FeedCompanyChip } from './feed.js';

export interface BriefingDetailCompanyEdge {
  edgeId: string;
  companyId: string;
  entityType: EntityType;
  market: 'US' | 'KR' | 'GLOBAL';
  ticker: string | null;
  tvSymbol: string | null;
  nameKo: string;
  nameEn: string;
  impactDirection: ImpactDirection;
  rationale: string;
}

export interface BriefingParentSummary {
  id: string;
  slug: string;
  title: string;
  sectorCode: SectorCode;
  publishedAt: string;
}

export interface BriefingFollowupSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  excerpt: string;
  thesisStatus: ThesisStatus;
  readingMinutes: number;
  publishedAt: string;
}

export interface BriefingDetailData {
  id: string;
  slug: string;
  status: ContentStatus;
  title: string;
  summary: string;
  excerpt: string;
  bodyMarkdown: string;
  coverImageUrl: string;
  sectorCode: SectorCode;
  signalType: SignalType;
  marketScope: MarketScope;
  thesisStatus: ThesisStatus;
  confidencePct: number | null;
  biasNote: string;
  baseScenario: string;
  checkpoints: CheckpointItem[];
  followupLogs: FollowupLogItem[];
  parentBriefing: BriefingParentSummary | null;
  followupBriefings: BriefingFollowupSummary[];
  latestFollowupDate: string | null;
  readableCharCount: number;
  readingMinutes: number;
  sourceName: string;
  sourceUrl: string;
  sourcePublishedAt: string;
  sourceFactSummary: string;
  surfaceNews: string;
  hiddenMechanism: string;
  secondOrderImpact: string;
  counterScenario: string;
  nonObviousScore: number;
  editorNote: string;
  publishedAt: string;
  updatedAt: string;
  issue: { id: string; slug: string; title: string; summary: string } | null;
  edges: BriefingDetailCompanyEdge[];
  companies: FeedCompanyChip[];
  relatedBriefings: Array<{
    id: string;
    slug: string;
    title: string;
    sectorCode: SectorCode;
    signalType: SignalType;
    thesisStatus: ThesisStatus;
    publishedAt: string;
  }>;
}

export async function fetchBriefingBySlug(
  db: DbClient,
  slug: string,
  options: { includeDraft?: boolean } = {},
): Promise<BriefingDetailData | null> {
  if (typeof slug !== 'string') return null;
  const normalizedSlug = slug.trim();
  if (
    !normalizedSlug ||
    normalizedSlug.length > 200 ||
    /\p{Cc}/u.test(normalizedSlug) ||
    LONE_SURROGATE_RE.test(normalizedSlug)
  ) {
    return null;
  }

  const statusClause = options.includeDraft
    ? "status IN ('published', 'draft')"
    : "status = 'published'";

  const row = await db
    .prepare(`
      SELECT id, slug, status, title, sector_code, signal_type,
             COALESCE(region_scope, market_scope) AS market_scope,
             source_name, source_url, source_published_at, source_fact_summary,
             surface_news, hidden_mechanism, second_order_impact, counter_scenario,
             non_obvious_score, editor_note, published_at, updated_at,
             summary, body_markdown, cover_image_url, thesis_status,
             confidence_pct, bias_note, base_scenario, checkpoints_json, followup_logs_json,
             parent_briefing_id
      FROM briefings
      WHERE slug = ? AND ${statusClause}
    `)
    .bind(normalizedSlug)
    .first<Record<string, unknown>>();

  if (!row) return null;

  const rowId = String(row.id);
  const rawParentId = row.parent_briefing_id ? String(row.parent_briefing_id) : null;
  const parentBriefingId = rawParentId && rawParentId !== rowId ? rawParentId : null;

  const [edgesRes, tagsRes, relatedRes, parentRow, followupBriefingsRes] = await Promise.all([
    db
      .prepare(`
        SELECT e.id AS edge_id, e.impact_direction, e.rationale,
               i.id AS issue_id, i.slug AS issue_slug, i.title AS issue_title, i.summary AS issue_summary,
               c.id AS company_id, c.entity_type, c.market, c.ticker, c.tv_symbol, c.name_ko, c.name_en
        FROM issue_company_edges e
        JOIN issue_nodes i ON i.id = e.issue_id
        JOIN companies c ON c.id = e.company_id
        WHERE e.briefing_id = ?
          AND e.hidden_by_admin = 0
          AND i.hidden_by_admin = 0
          AND c.is_active = 1
        ORDER BY CASE e.impact_direction WHEN 'pressure' THEN 1 WHEN 'benefit' THEN 2 ELSE 3 END, e.id ASC
      `)
      .bind(row.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(`
        SELECT bc.impact_direction,
               c.id AS company_id, c.entity_type, c.market, c.ticker, c.tv_symbol, c.name_ko, c.name_en
        FROM briefing_companies bc
        JOIN companies c ON c.id = bc.company_id
        WHERE bc.briefing_id = ?
          AND c.is_active = 1
        ORDER BY CASE bc.impact_direction WHEN 'benefit' THEN 1 WHEN 'pressure' THEN 2 ELSE 3 END, c.id ASC
      `)
      .bind(row.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(`
        SELECT id, slug, title, summary, body_markdown, sector_code, signal_type,
               thesis_status, is_pinned, published_at
        FROM briefings
        WHERE status = 'published' AND id != ?
        ORDER BY CASE WHEN sector_code = ? THEN 0 ELSE 1 END, is_pinned DESC, published_at DESC, id DESC
        LIMIT 60
      `)
      .bind(row.id, row.sector_code)
      .all<Record<string, unknown>>(),
    parentBriefingId
      ? db
          .prepare(`
            SELECT id, slug, title, sector_code, published_at
            FROM briefings
            WHERE id = ? AND status = 'published'
            LIMIT 1
          `)
          .bind(parentBriefingId)
          .first<Record<string, unknown>>()
      : Promise.resolve(null),
    db
      .prepare(`
        SELECT id, slug, title, summary, body_markdown, second_order_impact, surface_news,
               thesis_status, published_at
        FROM briefings
        WHERE parent_briefing_id = ? AND id != ? AND status = 'published'
        ORDER BY published_at ASC, id ASC
        LIMIT 20
      `)
      .bind(row.id, row.id)
      .all<Record<string, unknown>>(),
  ]);

  const edgeRows = edgesRes.results ?? [];
  const firstIssue = edgeRows[0]
    ? {
        id: String(edgeRows[0].issue_id),
        slug: String(edgeRows[0].issue_slug),
        title: String(edgeRows[0].issue_title),
        summary: String(edgeRows[0].issue_summary ?? ''),
      }
    : null;

  const edges: BriefingDetailCompanyEdge[] = edgeRows.map((e) => ({
    edgeId: String(e.edge_id),
    companyId: String(e.company_id),
    entityType: e.entity_type as EntityType,
    market: e.market as 'US' | 'KR' | 'GLOBAL',
    ticker: e.ticker ? String(e.ticker) : null,
    tvSymbol: e.tv_symbol ? String(e.tv_symbol) : null,
    nameKo: String(e.name_ko),
    nameEn: String(e.name_en ?? ''),
    impactDirection: e.impact_direction as ImpactDirection,
    rationale: String(e.rationale ?? ''),
  }));

  const mergedCompanies = new Map<string, FeedCompanyChip>();
  for (const t of tagsRes.results ?? []) {
    const cid = String(t.company_id);
    mergedCompanies.set(cid, {
      id: cid,
      entityType: t.entity_type as EntityType,
      market: t.market as 'US' | 'KR' | 'GLOBAL',
      ticker: t.ticker ? String(t.ticker) : null,
      tvSymbol: t.tv_symbol ? String(t.tv_symbol) : null,
      nameKo: String(t.name_ko),
      nameEn: String(t.name_en ?? ''),
      impactDirection: t.impact_direction as ImpactDirection,
    });
  }
  for (const e of edges) {
    if (!mergedCompanies.has(e.companyId)) {
      mergedCompanies.set(e.companyId, {
        id: e.companyId,
        entityType: e.entityType,
        market: e.market,
        ticker: e.ticker,
        tvSymbol: e.tvSymbol,
        nameKo: e.nameKo,
        nameEn: e.nameEn,
        impactDirection: e.impactDirection,
        rationale: e.rationale,
      });
    } else if (!mergedCompanies.get(e.companyId)!.rationale && e.rationale) {
      mergedCompanies.get(e.companyId)!.rationale = e.rationale;
    }
  }

  const bodyMarkdown = String(row.body_markdown ?? '');
  const summary = String(row.summary ?? '');
  const surfaceNews = String(row.surface_news ?? '');
  const hiddenMechanism = String(row.hidden_mechanism ?? '');
  const secondOrderImpact = String(row.second_order_impact ?? '');
  const readableCharCount = countReadableChars(
    bodyMarkdown || `${surfaceNews} ${hiddenMechanism} ${secondOrderImpact}`,
  );
  const checkpoints = parseCheckpointsJson(row.checkpoints_json);
  const followupLogs = parseFollowupLogsJson(row.followup_logs_json);
  const parentBriefing: BriefingParentSummary | null = parentRow
    ? {
        id: String(parentRow.id),
        slug: String(parentRow.slug),
        title: String(parentRow.title),
        sectorCode: normalizeSectorCode(parentRow.sector_code),
        publishedAt: String(parentRow.published_at ?? ''),
      }
    : null;
  const followupBriefings: BriefingFollowupSummary[] = (followupBriefingsRes.results ?? []).map(
    (f) => {
      const fSummary = String(f.summary ?? '');
      const fBody = String(f.body_markdown ?? '');
      const fImpact = String(f.second_order_impact ?? '');
      const fSurface = String(f.surface_news ?? '');
      const fChars = countReadableChars(fBody || `${fSurface} ${fImpact}`);
      return {
        id: String(f.id),
        slug: String(f.slug),
        title: String(f.title),
        summary: fSummary,
        excerpt: extractExcerpt(fSummary, fBody, fImpact || fSurface, 160),
        thesisStatus: (f.thesis_status as ThesisStatus) || 'watching',
        readingMinutes: estimateReadingMinutes(fChars),
        publishedAt: String(f.published_at ?? ''),
      };
    },
  );

  let latestFollowupDate =
    followupLogs.length > 0
      ? followupLogs.reduce<string>((latest, entry) => {
          const entryDate = entry.date.slice(0, 10);
          return entryDate > latest ? entryDate : latest;
        }, followupLogs[0]!.date.slice(0, 10))
      : null;
  for (const fb of followupBriefings) {
    const fbDate = fb.publishedAt.slice(0, 10);
    if (fbDate && (!latestFollowupDate || fbDate > latestFollowupDate)) {
      latestFollowupDate = fbDate;
    }
  }

  const excludedRelatedIds = new Set<string>();
  if (parentBriefing) excludedRelatedIds.add(parentBriefing.id);
  for (const fb of followupBriefings) excludedRelatedIds.add(fb.id);

  const relatedCandidates = (relatedRes.results ?? [])
    .filter((r) => !excludedRelatedIds.has(String(r.id)))
    .map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      title: String(r.title),
      summary: String(r.summary ?? ''),
      bodyMarkdown: String(r.body_markdown ?? ''),
      sectorCode: normalizeSectorCode(r.sector_code),
      signalType: r.signal_type as SignalType,
      thesisStatus: (r.thesis_status as ThesisStatus) || 'watching',
      isPinned: Number(r.is_pinned) === 1,
      publishedAt: String(r.published_at ?? ''),
    }));

  const rankedRelated = rankRelatedBriefingsForArticle(
    {
      id: String(row.id),
      slug: String(row.slug),
      title: String(row.title),
      summary,
      bodyMarkdown,
      sectorCode: normalizeSectorCode(row.sector_code),
      publishedAt: String(row.published_at ?? ''),
    },
    relatedCandidates,
    4,
  );

  const status: ContentStatus =
    row.status === 'draft' || row.status === 'archived' || row.status === 'published'
      ? row.status
      : 'published';

  return {
    id: String(row.id),
    slug: String(row.slug),
    status,
    title: String(row.title),
    summary,
    excerpt: extractExcerpt(summary, bodyMarkdown, secondOrderImpact || surfaceNews, 180),
    bodyMarkdown,
    coverImageUrl: sanitizeSafeImageUrl(row.cover_image_url ? String(row.cover_image_url) : null) ?? '',
    sectorCode: normalizeSectorCode(row.sector_code),
    signalType: row.signal_type as SignalType,
    marketScope: (row.market_scope as MarketScope) || 'US_KR',
    thesisStatus: (row.thesis_status as ThesisStatus) || 'watching',
    confidencePct: parseOptionalClampedInt(row.confidence_pct, 0, 100),
    biasNote: String(row.bias_note ?? ''),
    baseScenario: String(row.base_scenario ?? ''),
    checkpoints,
    followupLogs,
    parentBriefing,
    followupBriefings,
    latestFollowupDate,
    readableCharCount,
    readingMinutes: estimateReadingMinutes(readableCharCount),
    sourceName: String(row.source_name ?? ''),
    sourceUrl: sanitizeExternalHttpUrl(row.source_url ? String(row.source_url) : null) ?? '',
    sourcePublishedAt: String(row.source_published_at ?? ''),
    sourceFactSummary: String(row.source_fact_summary ?? ''),
    surfaceNews,
    hiddenMechanism,
    secondOrderImpact,
    counterScenario: String(row.counter_scenario ?? ''),
    nonObviousScore: parseOptionalClampedInt(row.non_obvious_score, 1, 5) ?? 4,
    editorNote: String(row.editor_note ?? ''),
    publishedAt: String(row.published_at ?? ''),
    updatedAt: String(row.updated_at ?? row.published_at ?? ''),
    issue: firstIssue,
    edges,
    companies: Array.from(mergedCompanies.values()),
    relatedBriefings: rankedRelated.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      sectorCode: r.sectorCode,
      signalType: r.signalType,
      thesisStatus: r.thesisStatus,
      publishedAt: r.publishedAt,
    })),
  };
}

export async function fetchPublishedBriefingBySlug(
  db: DbClient,
  slug: string,
): Promise<BriefingDetailData | null> {
  return fetchBriefingBySlug(db, slug, { includeDraft: false });
}

export interface CompanyDetailData {
  id: string;
  market: 'US' | 'KR' | 'GLOBAL';
  ticker: string;
  tvSymbol: string;
  nameKo: string;
  nameEn: string;
  sectorCode: SectorCode;
  profile: CompanyProfile | null;
  briefingTimeline: Array<{
    briefingId: string;
    slug: string;
    title: string;
    sectorCode: SectorCode;
    signalType: SignalType;
    impactDirection: ImpactDirection;
    rationale: string;
    sourceName: string;
    sourceUrl: string;
    publishedAt: string;
  }>;
  connectedIssues: Array<{
    issueId: string;
    slug: string;
    title: string;
    sectorCode: SectorCode;
    impactDirection: ImpactDirection;
    rationale: string;
  }>;
  relatedColumns: Array<{
    id: string;
    slug: string;
    title: string;
    summary: string;
    sectorCode: SectorCode;
    publishedAt: string;
  }>;
}

/**
 * Fetches ONLY verified listed_stock companies (US, KR, or curated GLOBAL exchanges).
 * Never returns contextual_entity (prevents TradingView widget or stock detail exposure for unlisted entities).
 * Unions both issue_company_edges and briefing_companies so integrated reports automatically appear when enabled.
 */
export async function fetchListedCompanyDetail(
  db: DbClient,
  marketRaw: string,
  tickerRaw: string,
): Promise<CompanyDetailData | null> {
  if (typeof marketRaw !== 'string' || typeof tickerRaw !== 'string') return null;
  const market = marketRaw.trim().toUpperCase();
  const ticker = tickerRaw.trim().toUpperCase();
  if (
    (market !== 'US' && market !== 'KR' && market !== 'GLOBAL') ||
    !ticker ||
    ticker.length > 40 ||
    ticker === '.' ||
    ticker === '..' ||
    /[\p{Cc}\s/\\]/u.test(ticker) ||
    LONE_SURROGATE_RE.test(ticker)
  ) {
    return null;
  }

  // Use UNION ALL on exact uppercase columns so SQLite hits idx_companies_market_ticker
  // and idx_companies_tv_symbol directly (~1-2 rows read instead of full-scanning ~7,700 rows).
  const company = await db
    .prepare(`
      SELECT id, entity_type, market, ticker, tv_symbol, name_ko, name_en, sector_code, profile_json
      FROM companies
      WHERE entity_type = 'listed_stock'
        AND market = ?
        AND ticker = ?
        AND is_active = 1
      UNION ALL
      SELECT id, entity_type, market, ticker, tv_symbol, name_ko, name_en, sector_code, profile_json
      FROM companies
      WHERE entity_type = 'listed_stock'
        AND market = ?
        AND tv_symbol = ?
        AND ticker != ?
        AND is_active = 1
      LIMIT 1
    `)
    .bind(market, ticker, market, ticker, ticker)
    .first<Record<string, unknown>>();

  if (!company || !company.tv_symbol || !company.ticker) return null;

  const [edgeBriefingsRes, taggedBriefingsRes, issuesRes, columnsRes] = await Promise.all([
    db
      .prepare(`
        SELECT DISTINCT b.id AS briefing_id, b.slug, b.title, b.sector_code, b.signal_type,
               b.source_name, b.source_url, b.published_at,
               e.impact_direction, e.rationale
        FROM issue_company_edges e
        JOIN briefings b ON b.id = e.briefing_id
        JOIN issue_nodes i ON i.id = e.issue_id
        WHERE e.company_id = ?
          AND b.status = 'published'
          AND e.hidden_by_admin = 0
          AND i.hidden_by_admin = 0
        ORDER BY b.published_at DESC
      `)
      .bind(company.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(`
        SELECT b.id AS briefing_id, b.slug, b.title, b.sector_code, b.signal_type,
               b.source_name, b.source_url, b.published_at, b.summary, b.second_order_impact,
               bc.impact_direction
        FROM briefing_companies bc
        JOIN briefings b ON b.id = bc.briefing_id
        WHERE bc.company_id = ?
          AND b.status = 'published'
        ORDER BY b.published_at DESC
      `)
      .bind(company.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(`
        SELECT DISTINCT i.id AS issue_id, i.slug, i.title, i.sector_code,
               e.impact_direction, e.rationale
        FROM issue_company_edges e
        JOIN issue_nodes i ON i.id = e.issue_id
        LEFT JOIN briefings b ON b.id = e.briefing_id
        WHERE e.company_id = ?
          AND e.hidden_by_admin = 0
          AND i.hidden_by_admin = 0
          AND (
            (e.briefing_id IS NOT NULL AND b.status = 'published')
            OR
            (e.briefing_id IS NULL AND e.is_manual = 1)
          )
        ORDER BY e.created_at DESC, i.id ASC
      `)
      .bind(company.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(`
        SELECT c.id, c.slug, c.title, c.summary, c.sector_code, c.published_at
        FROM column_companies cc
        JOIN columns c ON c.id = cc.column_id
        WHERE cc.company_id = ? AND c.status = 'published'
        ORDER BY c.published_at DESC, c.id ASC
      `)
      .bind(company.id)
      .all<Record<string, unknown>>(),
  ]);

  const timelineMap = new Map<string, CompanyDetailData['briefingTimeline'][number]>();
  for (const r of edgeBriefingsRes.results ?? []) {
    const bid = String(r.briefing_id);
    timelineMap.set(bid, {
      briefingId: bid,
      slug: String(r.slug),
      title: String(r.title),
      sectorCode: normalizeSectorCode(r.sector_code),
      signalType: r.signal_type as SignalType,
      impactDirection: r.impact_direction as ImpactDirection,
      rationale: String(r.rationale ?? ''),
      sourceName: String(r.source_name ?? ''),
      sourceUrl: sanitizeExternalHttpUrl(r.source_url ? String(r.source_url) : null) ?? '',
      publishedAt: String(r.published_at ?? ''),
    });
  }
  for (const r of taggedBriefingsRes.results ?? []) {
    const bid = String(r.briefing_id);
    if (!timelineMap.has(bid)) {
      timelineMap.set(bid, {
        briefingId: bid,
        slug: String(r.slug),
        title: String(r.title),
        sectorCode: normalizeSectorCode(r.sector_code),
        signalType: r.signal_type as SignalType,
        impactDirection: r.impact_direction as ImpactDirection,
        rationale: String(r.summary || r.second_order_impact || ''),
        sourceName: String(r.source_name ?? ''),
        sourceUrl: sanitizeExternalHttpUrl(r.source_url ? String(r.source_url) : null) ?? '',
        publishedAt: String(r.published_at ?? ''),
      });
    }
  }

  const briefingTimeline = Array.from(timelineMap.values()).sort(
    (a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug),
  );

  const seenIssueIds = new Set<string>();
  const connectedIssues: CompanyDetailData['connectedIssues'] = [];
  for (const r of issuesRes.results ?? []) {
    const issueId = String(r.issue_id);
    if (seenIssueIds.has(issueId)) continue;
    seenIssueIds.add(issueId);
    connectedIssues.push({
      issueId,
      slug: String(r.slug),
      title: String(r.title),
      sectorCode: normalizeSectorCode(r.sector_code),
      impactDirection: r.impact_direction as ImpactDirection,
      rationale: String(r.rationale ?? ''),
    });
  }

  return {
    id: String(company.id),
    market: company.market as 'US' | 'KR' | 'GLOBAL',
    ticker: String(company.ticker),
    tvSymbol: String(company.tv_symbol),
    nameKo: String(company.name_ko),
    nameEn: String(company.name_en ?? ''),
    sectorCode: normalizeSectorCode(company.sector_code),
    profile: parseCompanyProfileJson(company.profile_json),
    briefingTimeline,
    connectedIssues,
    relatedColumns: (columnsRes.results ?? []).map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      title: String(r.title),
      summary: String(r.summary ?? ''),
      sectorCode: normalizeSectorCode(r.sector_code),
      publishedAt: String(r.published_at ?? ''),
    })),
  };
}

/**
 * Fetches active verified `listed_stock` companies eligible for automatic in-prose linking.
 * Includes all curated Korean/global-named listed stocks plus any listed stocks explicitly
 * attached to the target briefing or column (which receive priority=2 over catalog priority=1).
 * Strictly excludes `contextual_entity` rows that do not have `/companies/...` pages.
 */
export async function fetchLinkableCompanies(
  db: DbClient,
  options: { briefingId?: string; columnId?: string } = {},
): Promise<LinkableCompany[]> {
  try {
    const prioritySelects: string[] = [];
    const priorityParams: unknown[] = [];

    if (options.briefingId) {
      prioritySelects.push(
        'SELECT company_id FROM briefing_companies WHERE briefing_id = ?',
        `SELECT e.company_id
         FROM issue_company_edges e
         JOIN issue_nodes i ON i.id = e.issue_id
         WHERE e.briefing_id = ? AND e.hidden_by_admin = 0 AND i.hidden_by_admin = 0`,
      );
      priorityParams.push(options.briefingId, options.briefingId);
    }

    if (options.columnId) {
      prioritySelects.push('SELECT company_id FROM column_companies WHERE column_id = ?');
      priorityParams.push(options.columnId);
    }

    // Disjoint covering partial-index branches read only ~66 curated rows instead of scanning ~7,700 bulk US rows.
    const catalogUnionSql = `
      SELECT c.id, c.market, c.ticker, c.tv_symbol, c.name_ko, c.name_en, c.aliases_json, 1 AS link_priority
      FROM companies c
      WHERE c.entity_type = 'listed_stock'
        AND c.is_active = 1
        AND c.market IN ('KR', 'GLOBAL')
        AND c.ticker IS NOT NULL
        AND c.tv_symbol IS NOT NULL
        AND TRIM(c.ticker) != ''
        AND TRIM(c.tv_symbol) != ''
      UNION ALL
      SELECT c.id, c.market, c.ticker, c.tv_symbol, c.name_ko, c.name_en, c.aliases_json, 1 AS link_priority
      FROM companies c
      WHERE c.entity_type = 'listed_stock'
        AND c.is_active = 1
        AND c.market = 'US'
        AND c.name_ko != c.name_en
        AND c.ticker IS NOT NULL
        AND c.tv_symbol IS NOT NULL
        AND TRIM(c.ticker) != ''
        AND TRIM(c.tv_symbol) != ''
    `;

    // Single SQL round-trip: computes both inclusion and article-attached priority=2 using indexed lookups only.
    const query =
      prioritySelects.length > 0
        ? `
          WITH priority_ids(company_id) AS (
            ${prioritySelects.join('\n            UNION\n            ')}
          ),
          candidates AS (
            ${catalogUnionSql}
            UNION ALL
            SELECT c.id, c.market, c.ticker, c.tv_symbol, c.name_ko, c.name_en, c.aliases_json, 2 AS link_priority
            FROM priority_ids p
            CROSS JOIN companies c ON c.id = p.company_id
            WHERE c.entity_type = 'listed_stock'
              AND c.is_active = 1
              AND c.ticker IS NOT NULL
              AND c.tv_symbol IS NOT NULL
              AND TRIM(c.ticker) != ''
              AND TRIM(c.tv_symbol) != ''
          )
          SELECT id, market, ticker, tv_symbol, name_ko, name_en, aliases_json,
                 MAX(link_priority) AS link_priority
          FROM candidates
          GROUP BY id
          ORDER BY id ASC
        `
        : `
          SELECT id, market, ticker, tv_symbol, name_ko, name_en, aliases_json, link_priority
          FROM (
            ${catalogUnionSql}
          )
          ORDER BY id ASC
        `;

    const stmt = db.prepare(query);
    const res =
      priorityParams.length > 0
        ? await stmt.bind(...priorityParams).all<Record<string, unknown>>()
        : await stmt.all<Record<string, unknown>>();

    const results: LinkableCompany[] = [];
    for (const row of res.results ?? []) {
      const market = String(row.market ?? '').toUpperCase();
      if (market !== 'US' && market !== 'KR' && market !== 'GLOBAL') continue;
      const ticker = String(row.ticker ?? '').trim();
      const tvSymbol = String(row.tv_symbol ?? '').trim();
      const nameKo = String(row.name_ko ?? '').trim();
      if (!ticker || !tvSymbol || !nameKo) continue;

      results.push({
        id: String(row.id),
        market,
        ticker,
        tvSymbol,
        nameKo,
        nameEn: String(row.name_en ?? '').trim(),
        aliases: parseCompanyAliasesJson(row.aliases_json),
        priority: Number(row.link_priority) === 2 ? 2 : 1,
      });
    }

    return results;
  } catch {
    return [];
  }
}
