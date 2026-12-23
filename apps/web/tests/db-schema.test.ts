import { describe, expect, it } from 'vitest';
import { extractBriefingEditDiffs, parseStoredEditDiffsJson } from '../src/lib/edit-diff.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { escapeXml } from '../src/lib/xml.js';

describe('D1 database schema & seed integrity', () => {
  it('guarantees raw_items has NO full article body column at schema level', async () => {
    const db = createSeededTestD1();
    try {
      const info = await db.prepare('PRAGMA table_info(raw_items)').all<{ name: string }>();
      const colNames = info.results.map((c) => c.name.toLowerCase());
      expect(colNames).toContain('url_hash');
      expect(colNames).toContain('snippet');
      expect(colNames).not.toContain('body');
      expect(colNames).not.toContain('article_body');
      expect(colNames).not.toContain('full_text');
      expect(colNames).not.toContain('content');
      expect(colNames).not.toContain('html');
    } finally {
      db.close();
    }
  });

  it('seeds all 9 sectors (including macro_shift), default site_texts, dual-entity companies, briefings, columns, and graph edges', async () => {
    const db = createSeededTestD1();
    try {
      const sectors = await db
        .prepare('SELECT code, color_hex FROM sectors ORDER BY sort_order')
        .all<{ code: string; color_hex: string }>();
      expect(sectors.results).toHaveLength(9);
      expect(sectors.results.map((s) => s.color_hex)).toEqual([
        '#2B5CE6',
        '#C87D18',
        '#1E8A7A',
        '#475569',
        '#2A8C58',
        '#C95248',
        '#6B58B8',
        '#8C5A3C',
        '#8A94A6',
      ]);

      const briefingCols = await db
        .prepare('PRAGMA table_info(briefings)')
        .all<{ name: string }>();
      const bNames = briefingCols.results.map((c) => c.name);
      expect(bNames).toEqual(
        expect.arrayContaining([
          'summary',
          'body_markdown',
          'thesis_status',
          'confidence_pct',
          'bias_note',
          'base_scenario',
          'checkpoints_json',
          'followup_logs_json',
          'research_pack_json',
          'region_scope',
          'parent_briefing_id',
          'editorial_track',
        ]),
      );

      // Verify CHECK constraint rejects invalid editorial_track values
      await expect(
        db
          .prepare(
            "INSERT INTO briefings (id, slug, status, title, sector_code, editorial_track, signal_type, market_scope, source_name, source_url, source_fact_summary, surface_news, hidden_mechanism, second_order_impact, counter_scenario) VALUES ('bad-track', 'bad-track-slug', 'draft', '잘못된 트랙', 'other', 'invalid_track', 'contrarian', 'KR', '', '', '', '', '', '', '')",
          )
          .run(),
      ).rejects.toThrow();

      const tagRows = await db
        .prepare('SELECT COUNT(*) as cnt FROM briefing_companies')
        .first<{ cnt: number }>();
      expect(tagRows?.cnt).toBeGreaterThanOrEqual(10);

      const siteTexts = await db.prepare('SELECT COUNT(*) as cnt FROM site_texts').first<{ cnt: number }>();
      expect(siteTexts?.cnt).toBeGreaterThanOrEqual(20);

      const listed = await db
        .prepare("SELECT * FROM companies WHERE entity_type = 'listed_stock'")
        .all<{ id: string; market: string; ticker: string | null; tv_symbol: string | null }>();
      expect(listed.results.length).toBeGreaterThanOrEqual(10);
      for (const c of listed.results) {
        expect(['US', 'KR', 'GLOBAL']).toContain(c.market);
        expect(c.ticker).toBeTruthy();
        expect(c.tv_symbol).toMatch(/^[A-Z0-9]+:[A-Z0-9._-]+$/);
      }
      expect(listed.results.some((c) => c.id === 'ctx-murata' && c.tv_symbol === 'TSE:6981')).toBe(
        true,
      );

      const contextual = await db
        .prepare("SELECT * FROM companies WHERE entity_type = 'contextual_entity'")
        .all<{ market: string; ticker: string | null; tv_symbol: string | null }>();
      expect(contextual.results.length).toBeGreaterThanOrEqual(3);
      for (const c of contextual.results) {
        expect(c.market).toBe('GLOBAL');
        expect(c.ticker).toBeNull();
        expect(c.tv_symbol).toBeNull();
      }
    } finally {
      db.close();
    }
  });

  it('enforces dual-entity DB CHECK constraint against contextual entities with tickers', async () => {
    const db = createSeededTestD1();
    try {
      await expect(
        db
          .prepare(
            "INSERT INTO companies (id, entity_type, market, ticker, tv_symbol, name_ko) VALUES ('bad-ctx', 'contextual_entity', 'GLOBAL', 'FAKE', 'NASDAQ:FAKE', 'Bad')",
          )
          .run(),
      ).rejects.toThrow();
    } finally {
      db.close();
    }
  });

  it('matches unified published feed counts 100% with sector donut aggregation SQL (excluding drafts)', async () => {
    const db = createSeededTestD1();
    try {
      const unifiedFeedSql = `
        SELECT 'briefing' AS kind, id, sector_code, published_at
        FROM briefings
        WHERE status = 'published'
        UNION ALL
        SELECT 'column' AS kind, id, sector_code, published_at
        FROM columns
        WHERE status = 'published'
      `;
      const feedRows = await db.prepare(unifiedFeedSql).all<{ kind: string; id: string; sector_code: string }>();
      const donutRows = await db
        .prepare(
          `SELECT sector_code, COUNT(*) AS cnt FROM (${unifiedFeedSql}) GROUP BY sector_code`,
        )
        .all<{ sector_code: string; cnt: number }>();

      const totalFromDonut = donutRows.results.reduce((acc, r) => acc + r.cnt, 0);
      expect(totalFromDonut).toBe(feedRows.results.length);
      expect(feedRows.results.length).toBe(8); // 6 published briefings (incl. macro_shift) + 2 published columns (draft excluded)

      for (const slice of donutRows.results) {
        const filtered = feedRows.results.filter((row) => row.sector_code === slice.sector_code);
        expect(filtered.length).toBe(slice.cnt);
      }
    } finally {
      db.close();
    }
  });

  it('guards prototype column lookups & non-finite SQL values in LocalSqliteD1 and non-string inputs in xml/edit-diff (RSI Cycle 87)', async () => {
    const db = createSeededTestD1();
    try {
      const protoLookup = await db
        .prepare('SELECT COUNT(*) AS cnt FROM sectors')
        .first<unknown>('toString');
      expect(protoLookup).toBeNull();

      const nanBind = await db
        .prepare('SELECT ? AS val')
        .bind(Number.NaN)
        .first<{ val: unknown }>();
      expect(nanBind?.val).toBeNull();
    } finally {
      db.close();
    }

    expect(escapeXml(null as unknown as string)).toBe('');
    expect(parseStoredEditDiffsJson(123 as unknown as string)).toEqual([]);
    const diffs = extractBriefingEditDiffs(
      {
        title: null as unknown as string,
        summary: 'a\rb',
        bodyMarkdown: 'one\rtwo',
        sourceFactSummary: '',
        baseScenario: '',
        counterScenario: '',
        biasNote: '',
        editorNote: '',
      },
      {
        title: '새 제목',
        summary: 'a\nb',
        bodyMarkdown: 'one\ntwo',
        sourceFactSummary: '',
        baseScenario: '',
        counterScenario: '',
        biasNote: '',
        editorNote: '',
      },
    );
    expect(diffs.changedFields).toEqual(['title']);
  });
});
