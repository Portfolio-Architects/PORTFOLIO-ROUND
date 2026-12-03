import type { EntityType, SectorCode } from '@second-order/shared';
import type { DbClient } from '../db.js';

export interface PublishedColumnSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  coverImageUrl: string;
  sectorCode: SectorCode;
  isPinned: boolean;
  publishedAt: string;
  companies: Array<{
    id: string;
    entityType: EntityType;
    market: 'US' | 'KR' | 'GLOBAL';
    ticker: string | null;
    tvSymbol: string | null;
    nameKo: string;
  }>;
}

export interface PublishedColumnDetail extends PublishedColumnSummary {
  bodyMarkdown: string;
}

export async function fetchPublishedColumns(
  db: DbClient,
  options: { sector?: string | null; query?: string | null } = {},
): Promise<PublishedColumnSummary[]> {
  const [colsRes, tagsRes] = await Promise.all([
    db
      .prepare(`
        SELECT id, slug, title, summary, cover_image_url, sector_code, is_pinned, published_at
        FROM columns
        WHERE status = 'published'
        ORDER BY is_pinned DESC, published_at DESC
      `)
      .all<Record<string, unknown>>(),
    db
      .prepare(`
        SELECT cc.column_id, c.id AS company_id, c.entity_type, c.market, c.ticker, c.tv_symbol, c.name_ko
        FROM column_companies cc
        JOIN companies c ON c.id = cc.company_id
      `)
      .all<Record<string, unknown>>(),
  ]);

  const tagsMap = new Map<string, PublishedColumnSummary['companies']>();
  for (const r of tagsRes.results ?? []) {
    const cid = String(r.column_id);
    if (!tagsMap.has(cid)) tagsMap.set(cid, []);
    tagsMap.get(cid)!.push({
      id: String(r.company_id),
      entityType: r.entity_type as EntityType,
      market: r.market as 'US' | 'KR' | 'GLOBAL',
      ticker: r.ticker ? String(r.ticker) : null,
      tvSymbol: r.tv_symbol ? String(r.tv_symbol) : null,
      nameKo: String(r.name_ko),
    });
  }

  let items: PublishedColumnSummary[] = (colsRes.results ?? []).map((r) => ({
    id: String(r.id),
    slug: String(r.slug),
    title: String(r.title),
    summary: String(r.summary),
    coverImageUrl: String(r.cover_image_url ?? ''),
    sectorCode: r.sector_code as SectorCode,
    isPinned: Number(r.is_pinned) === 1,
    publishedAt: String(r.published_at ?? ''),
    companies: tagsMap.get(String(r.id)) ?? [],
  }));

  if (options.sector) {
    items = items.filter((item) => item.sectorCode === options.sector);
  }
  const q = options.query?.trim().toLowerCase();
  if (q) {
    items = items.filter((item) => {
      const hay = [
        item.title,
        item.summary,
        ...item.companies.map((c) => `${c.nameKo} ${c.ticker ?? ''}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }

  return items;
}

export async function fetchPublishedColumnBySlug(
  db: DbClient,
  slug: string,
): Promise<PublishedColumnDetail | null> {
  const row = await db
    .prepare(`
      SELECT id, slug, title, summary, body_markdown, cover_image_url, sector_code, is_pinned, published_at
      FROM columns
      WHERE slug = ? AND status = 'published'
    `)
    .bind(slug)
    .first<Record<string, unknown>>();

  if (!row) return null;

  const tagsRes = await db
    .prepare(`
      SELECT c.id AS company_id, c.entity_type, c.market, c.ticker, c.tv_symbol, c.name_ko
      FROM column_companies cc
      JOIN companies c ON c.id = cc.company_id
      WHERE cc.column_id = ?
    `)
    .bind(row.id)
    .all<Record<string, unknown>>();

  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    summary: String(row.summary),
    bodyMarkdown: String(row.body_markdown),
    coverImageUrl: String(row.cover_image_url ?? ''),
    sectorCode: row.sector_code as SectorCode,
    isPinned: Number(row.is_pinned) === 1,
    publishedAt: String(row.published_at ?? ''),
    companies: (tagsRes.results ?? []).map((r) => ({
      id: String(r.company_id),
      entityType: r.entity_type as EntityType,
      market: r.market as 'US' | 'KR' | 'GLOBAL',
      ticker: r.ticker ? String(r.ticker) : null,
      tvSymbol: r.tv_symbol ? String(r.tv_symbol) : null,
      nameKo: String(r.name_ko),
    })),
  };
}
