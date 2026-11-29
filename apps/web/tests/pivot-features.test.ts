import { describe, expect, it } from 'vitest';
import type { APIContext } from 'astro';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { loadSiteContext } from '../src/lib/db.js';
import {
  computeAdSenseReadiness,
  createAdminBriefing,
  ingestDraftsIntoD1,
  updateSiteTextsAndSectors,
} from '../src/lib/admin-service.js';
import {
  decodeHtmlEntities,
  isSafeEmail,
  parseChartBlock,
  renderSafeMarkdown,
} from '../src/lib/markdown.js';
import {
  fetchListedCompanyDetail,
  fetchPublishedBriefingBySlug,
} from '../src/lib/queries/details.js';
import { GET as robotsGet } from '../src/pages/robots.txt.js';
import { GET as sitemapGet } from '../src/pages/sitemap.xml.js';
import { GET as rssGet } from '../src/pages/rss.xml.js';
import { GET as adsTxtGet } from '../src/pages/ads.txt.js';

function makeApiContext(db: ReturnType<typeof createSeededTestD1>, path: string): APIContext {
  return {
    url: new URL(`https://journal.example.com${path}`),
    request: new Request(`https://journal.example.com${path}`),
    locals: {
      runtime: {
        env: {
          DB: db as never,
          PUBLIC_SITE_URL: 'https://journal.example.com',
        },
      },
    } as unknown as App.Locals,
  } as unknown as APIContext;
}

describe('Editorial AdSense Pivot: Inline Charts, XSS Safety, Macro Essays, Readiness & Crawler Endpoints', () => {
  it('renders bar & line ```chart blocks (including negatives, decimals, flat series, single point) and falls back safely on malformed blocks', () => {
    const md = [
      '## 비교표와 인라인 그래프',
      '',
      '| 기업명 | 변동률 | 비고 |',
      '|---|---|---|',
      '| 삼성전자 | +18.5% | 서버 D램 |',
      '| 델 | -4.2% | 마진 압박 |',
      '',
      '```chart',
      'type: bar',
      'title: 영업이익률 변화 비교',
      'unit: %p',
      'source: 운영자 정리',
      '메모리 3사: 12.5',
      '서버 OEM: -3.2',
      '기준선: 0',
      '```',
      '',
      '```chart',
      'type: line',
      'title: 리드타임 추이',
      'unit: 개월',
      'source: 업계 자료',
      '2022: 18',
      '2023: 1,250',
      '2024: 1,250',
      '```',
      '',
      '```chart',
      'type: line',
      'title: 단일 포인트 테스트',
      '2025: 42',
      '```',
      '',
      '```chart',
      'type: invalid_type',
      'title: 잘못된 차트',
      'A: 10',
      '```',
    ].join('\n');

    const { html, toc } = renderSafeMarkdown(md);
    expect(toc).toHaveLength(1);
    expect(html).toContain('class="editorial-table-wrap"');
    expect(html).toContain('data-editorial-chart="bar"');
    expect(html).toContain('data-editorial-chart="line"');
    expect(html).toContain('data-editorial-chart="fallback"');
    expect(html).toContain('editorial-bar-zero'); // Negative bar triggers zero axis
    expect(html).toContain('1,250'); // Comma-formatted number parsed cleanly
    expect(parseChartBlock('type: bar\nno numbers here')).toBeNull();
  });

  it('prevents XSS inside ```chart blocks while continuing to strip raw <svg>/<script> in markdown', () => {
    const attackMd = [
      '<svg onload="alert(1)"><script>alert(2)</script></svg>',
      '',
      '```chart',
      'type: bar',
      'title: <script>alert("title")</script>안전 제목',
      'unit: <img src=x onerror=alert(3)>',
      'source: " onclick="alert(4)',
      '<b>레이블</b>: 50',
      '```',
    ].join('\n');

    const { html } = renderSafeMarkdown(attackMd);
    // Raw dangerous tags outside chart are stripped completely
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<svg/i);
    expect(html).not.toMatch(/<img\b/i);
    // Strip properly double-quoted attribute values before checking for any real event-handler attribute
    const htmlWithoutQuotedAttrVals = html.replace(/="[^"]*"/g, '=""');
    expect(htmlWithoutQuotedAttrVals).not.toMatch(/<[^>]*\son[a-z]+\s*=/i);
    expect(html).toContain('&lt;script&gt;alert(&quot;title&quot;)&lt;/script&gt;');
    expect(html).toContain('&quot; onclick=&quot;alert(4)');
    expect(html).toContain('data-editorial-chart="bar"');
  });

  it('preserves special regex replacement sequences ($`, $$) inside charts and clamps extreme negative bars strictly within [0%, 100%]', () => {
    const md = [
      '## 앞선 헤더',
      '',
      '```chart',
      'type: bar',
      'title: 단가 $` 테스트 $$100 비교',
      'source: SEC 10-K ($$25 기준)',
      '소폭 음수: -0.01',
      '대형 양수: 1000',
      '```',
      '',
      '```chart',
      'type: line',
      'title: 백만 단위 추이',
      '2024년 1분기: 1,250,000',
      '2025년 4분기: 1,500,000',
      '```',
    ].join('\n');

    const { html } = renderSafeMarkdown(md);
    // $` must NEVER duplicate preceding HTML, and $$ must remain literal $$100
    expect(html.match(/앞선 헤더/g) ?? []).toHaveLength(1);
    expect(html).toContain('$$100');
    expect(html).toContain('$$25');

    // Every bar left/width must stay strictly inside [0%, 100%]
    const leftMatches = Array.from(html.matchAll(/left:(-?\d+(?:\.\d+)?)%/g), (m) => Number(m[1]));
    expect(leftMatches.length).toBeGreaterThan(0);
    for (const left of leftMatches) {
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left).toBeLessThanOrEqual(100);
    }
    // Line chart adjusts SVG padLeft dynamically for large numbers (x1 > 56)
    expect(html).toContain('1,500,000');
  });

  it('remaps pre-existing non-canonical (market, ticker) company IDs in ingestDraftsIntoD1 for both edges and researchPack.verifiedCompanies', async () => {
    const db = createSeededTestD1();
    try {
      await db
        .prepare(
          `INSERT INTO companies (id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code, is_active)
           VALUES ('manual-orcl', 'listed_stock', 'US', 'ORCL', 'NYSE:ORCL', '오라클', 'Oracle', '[]', 'semiconductor_ai', 1)`,
        )
        .run();

      const res = await ingestDraftsIntoD1(db, {
        drafts: [
          {
            slug: 'oracle-cloud-ai-remap-test',
            title: '오라클 클라우드 증설 — 비정규 companyId 리맵 테스트',
            sectorCode: 'semiconductor_ai',
            signalType: 'capex_order',
            marketScope: 'US',
            sourceName: 'Reuters',
            sourceUrl: 'https://www.reuters.com/technology/oracle-remap-test',
            sourcePublishedAt: '2026-11-29T00:00:00Z',
            nonObviousScore: 4,
            researchPack: {
              sourceReadMode: 'full_article',
              sourceFactSummary: '오라클 AI 클라우드 증설 보도.',
              factBullets: ['클라우드 설비 투자 확대'],
              extractedNumbers: [],
              biasQuestions: ['질문 1'],
              checkpointCandidates: ['체크포인트 1'],
              titleSuggestions: ['제목 1'],
              verifiedCompanies: [
                {
                  companyId: 'us-orcl',
                  entityType: 'listed_stock',
                  nameKo: '오라클',
                  ticker: 'ORCL',
                  market: 'US',
                  impactDirection: 'benefit',
                  rationale: 'AI 클라우드 인프라 수주 확대.',
                },
              ],
            },
            issueNode: {
              slug: 'oracle-ai-cloud-capex',
              title: '오라클 AI 클라우드 증설',
              summary: '대규모 데이터센터 증설.',
            },
            edges: [
              {
                companyId: 'us-orcl',
                entityType: 'listed_stock',
                impactDirection: 'benefit',
                rationale: 'AI 클라우드 인프라 수주 확대.',
              },
            ],
          },
        ],
      });

      expect(res.savedBriefings).toBe(1);
      expect(res.upsertedEdges).toBe(1);

      const saved = await db
        .prepare("SELECT id, research_pack_json FROM briefings WHERE slug = 'oracle-cloud-ai-remap-test'")
        .first<{ id: string; research_pack_json: string }>();
      expect(saved).not.toBeNull();
      const pack = JSON.parse(saved?.research_pack_json ?? '{}');
      expect(pack.verifiedCompanies?.[0]?.companyId).toBe('manual-orcl');

      const edge = await db
        .prepare('SELECT company_id FROM issue_company_edges WHERE briefing_id = ?')
        .bind(saved!.id)
        .first<{ company_id: string }>();
      expect(edge?.company_id).toBe('manual-orcl');
    } finally {
      db.close();
    }
  });

  it('supports minimal 3-field pure macro_shift GLOBAL articles and lightweight briefing_companies tags unioned into company detail', async () => {
    const db = createSeededTestD1();
    try {
      // 1. Minimal 3-field pure macro essay (0 stocks, empty sourceUrl, empty 3-step summary)
      const macroCreated = await createAdminBriefing(db, {
        title: '인구 구조 변화 — 자동화 자본재의 장기 흐름',
        sectorCode: 'macro_shift',
        marketScope: 'GLOBAL',
        bodyMarkdown: '## 거시 흐름\n\n종목 태그와 출처 URL 없이도 자유롭게 발행됩니다.',
        thesisStatus: 'watching',
        confidencePct: 65,
        biasNote: '자동화 낙관 편향 주의',
        baseScenario: '노동력 부족이 자동화 설비투자를 가속한다.',
        counterScenario: '경기 침체 시 설비투자 집행이 이연된다.',
        checkpoints: [{ label: '제조업 임금 상승률', status: 'ok', note: '추세 지속' }],
        followupLogs: [{ date: '2026-11-29', tag: '초기 기록', note: '첫 관찰 시작' }],
        status: 'published',
      });

      const macroDetail = await fetchPublishedBriefingBySlug(db, macroCreated.slug);
      expect(macroDetail).not.toBeNull();
      expect(macroDetail?.marketScope).toBe('GLOBAL');
      expect(macroDetail?.sourceUrl).toBe('');
      expect(macroDetail?.companies).toHaveLength(0);
      expect(macroDetail?.checkpoints).toHaveLength(1);
      expect(macroDetail?.followupLogs).toHaveLength(1);

      // 2. Lightweight briefing_companies tag WITHOUT issue_company_edges MUST appear in fetchListedCompanyDetail union
      const taggedReport = await createAdminBriefing(db, {
        title: '엔비디아 블랙웰 전력 밀도 — 가벼운 종목 태그 연동 테스트',
        sectorCode: 'semiconductor_ai',
        marketScope: 'US',
        summary: 'briefing_companies 조인 테이블만 사용한 종목 태그 테스트 요약.',
        bodyMarkdown: '## 본문\n\n엔비디아 전력 밀도 분석 본문입니다.',
        companyTags: [{ companyId: 'us-nvda', impactDirection: 'benefit' }],
        status: 'published',
      });

      const nvdaDetail = await fetchListedCompanyDetail(db, 'US', 'NVDA');
      expect(nvdaDetail).not.toBeNull();
      expect(nvdaDetail?.briefingTimeline.some((b) => b.slug === taggedReport.slug)).toBe(true);
    } finally {
      db.close();
    }
  });

  it('decodes HTML entities cleanly for TOC headings and heading IDs without double-decoding', () => {
    const md = [
      "## 1. 왜 '델 마진 하락' 악재에서 메모리 3사를 봐야 하는가",
      '',
      '### R&D 투자 & "AI 서버" 공급망 (1 < 2 > 0)',
      '',
      "## 3. 세상의 방향성에 대한 내 관점: 조립보다 '병목'이 돈을 가져간다",
      '',
      '### 리터럴 `&quot;` &amp; 숫자 엔티티 &#x27;확인&#8212;테스트',
      '',
      '## <script>alert(1)</script> 안전한 제목 &apos;단일&apos;',
    ].join('\n');

    const { html, toc } = renderSafeMarkdown(md);
    expect(toc).toHaveLength(5);

    expect(toc[0]?.text).toBe("1. 왜 '델 마진 하락' 악재에서 메모리 3사를 봐야 하는가");
    expect(toc[0]?.text).not.toContain('&#39;');
    expect(toc[0]?.id).toBe('1-왜-델-마진-하락-악재에서-메모리-3사를-봐야-하는가');
    expect(toc[0]?.id).not.toContain('39');
    expect(html).toContain(`id="${toc[0]!.id}"`);

    expect(toc[1]?.level).toBe(3);
    expect(toc[1]?.text).toBe('R&D 투자 & "AI 서버" 공급망 (1 < 2 > 0)');
    expect(toc[1]?.id).not.toContain('amp');
    expect(toc[1]?.id).not.toContain('quot');
    expect(toc[1]?.id).not.toContain('lt');

    expect(toc[2]?.text).toBe("3. 세상의 방향성에 대한 내 관점: 조립보다 '병목'이 돈을 가져간다");
    expect(toc[2]?.id).not.toContain('39');

    // Single-pass decoding: inline code `&quot;` must remain literal `&quot;` instead of double-decoding to `"`
    expect(toc[3]?.text).toBe("리터럴 &quot; & 숫자 엔티티 '확인—테스트");

    // Raw script tag inside heading is stripped while entity text is decoded safely
    expect(html).not.toMatch(/<script/i);
    expect(toc[4]?.text).toBe("안전한 제목 '단일'");

    // Surrogate & out-of-range numeric entities never throw; Object.prototype keys stay literal
    expect(decodeHtmlEntities('A &#xD800; &#99999999; &unknown; &constructor; &toString; B')).toBe(
      'A &#xD800; &#99999999; &unknown; &constructor; &toString; B',
    );

    // Common editorial named entities & case-sensitive arrows decode cleanly in TOC & slugs
    const editorial = renderSafeMarkdown(
      [
        '## A &mdash; B &middot; C &copy; 2026 &hellip; &lsquo;quote&rsquo; &rarr; &rArr; m&sup2;',
        '',
        '## Foo',
        '',
        '## Foo 2',
        '',
        '## Foo',
        '',
        '## 팁',
        '',
        '## 팁',
        '',
        '## 줄바꿈<br>제목 &nbsp; 테스트',
        '',
        '## <span></span>',
      ].join('\n'),
    );
    expect(editorial.toc[0]?.text).toBe('A — B · C © 2026 … ‘quote’ → ⇒ m²');
    expect(editorial.toc[0]?.id).toBe('a-b-c-2026-quote-m2');
    // Duplicate heading ID collisions are globally prevented (no two headings share `foo-2`)
    expect(editorial.toc.slice(1, 4).map((h) => h.id)).toEqual(['foo', 'foo-2', 'foo-3']);
    // 1-char headings get deterministic IDs (never Date.now() timestamps)
    expect(editorial.toc.slice(4, 6).map((h) => h.id)).toEqual(['팁', '팁-2']);
    // <br> and &nbsp; normalize to clean single spaces instead of gluing words together
    expect(editorial.toc[6]?.text).toBe('줄바꿈 제목 테스트');
    expect(editorial.toc[6]?.id).toBe('줄바꿈-제목-테스트');
    // Empty heading is omitted from TOC and does not emit an unused id attribute
    expect(editorial.toc).toHaveLength(7);
    expect(new Set(editorial.toc.map((h) => h.id)).size).toBe(editorial.toc.length);
  });

  it('validates contact emails strictly before allowing mailto links', async () => {
    const validEmails = [
      'editor@example.com',
      'Editor+News@Example.COM',
      'first.last+news@sub.domain.co.kr',
      'a@b.kr',
      'info@example.xn--3e0b707e',
      'Editor@Example.XN--3E0B707E',
    ];
    for (const email of validEmails) {
      expect(isSafeEmail(email), `expected valid: ${email}`).toBe(true);
    }

    const unsafeOrInvalid = [
      '',
      'not-an-email',
      'user@localhost',
      'editor@example.com?subject=inject&body=evil',
      'editor@example.com,victim@example.com',
      'editor@example.com\nBcc:evil@example.com',
      'javascript:alert(1)',
      '<script>@example.com',
      '"quoted"@example.com',
      'a..b@example.com',
      '.a@example.com',
      'a.@example.com',
      'a@-example.com',
      'a@example-.com',
      'a@127.0.0.1',
      'a@b.c',
      '  editor@example.com  ',
    ];
    for (const bad of unsafeOrInvalid) {
      expect(isSafeEmail(bad), `expected invalid: ${bad}`).toBe(false);
    }

    // AdSense readiness also rejects malformed contact emails
    const db = createSeededTestD1();
    try {
      await updateSiteTextsAndSectors(db, {
        texts: { 'about.contact_email': 'editor@example.com?subject=hack' },
      });
      const ctx = await loadSiteContext(db);
      const readiness = await computeAdSenseReadiness(db, ctx.texts);
      expect(readiness.infra.hasContactEmail).toBe(false);
    } finally {
      db.close();
    }
  });

  it('computes live AdSense readiness metrics accurately from D1', async () => {
    const db = createSeededTestD1();
    try {
      const { texts } = await loadSiteContext(db);
      const readiness = await computeAdSenseReadiness(db, texts);
      expect(readiness.publishedCount).toBe(6);
      expect(readiness.qualifiedLongFormCount).toBe(6);
      expect(readiness.withVisualsCount).toBe(6);
      expect(readiness.targetPostCount).toBe(20);
      expect(readiness.thinPagesHidden).toBe(true);
      expect(readiness.infra.hasAboutBody).toBe(true);
      expect(readiness.infra.hasDisclaimer).toBe(true);
      expect(readiness.infra.hasContactEmail).toBe(false);

      // Turning on enable_map flips thinPagesHidden to false
      await updateSiteTextsAndSectors(db, {
        texts: { 'features.enable_map': 'true', 'about.contact_email': 'editor@example.com' },
      });
      const updatedCtx = await loadSiteContext(db);
      const updatedReadiness = await computeAdSenseReadiness(db, updatedCtx.texts);
      expect(updatedReadiness.thinPagesHidden).toBe(false);
      expect(updatedReadiness.enabledThinPages).toContain('연결 지도(/map)');
      expect(updatedReadiness.infra.hasContactEmail).toBe(true);
    } finally {
      db.close();
    }
  });

  it('serves /robots.txt, /sitemap.xml (respecting feature toggles), /rss.xml, and /ads.txt (404 when empty)', async () => {
    const db = createSeededTestD1();
    try {
      // 1. /robots.txt
      const robotsRes = await robotsGet(makeApiContext(db, '/robots.txt'));
      expect(robotsRes.status).toBe(200);
      const robotsText = await robotsRes.text();
      expect(robotsText).toContain('Disallow: /admin/');
      expect(robotsText).toContain('Disallow: /api/');
      expect(robotsText).toContain('Sitemap: https://journal.example.com/sitemap.xml');

      // 2. /sitemap.xml with default toggles OFF -> excludes /map, /columns, drafts
      const sitemapOffRes = await sitemapGet(makeApiContext(db, '/sitemap.xml'));
      expect(sitemapOffRes.status).toBe(200);
      const sitemapOff = await sitemapOffRes.text();
      expect(sitemapOff).toContain('<loc>https://journal.example.com/</loc>');
      expect(sitemapOff).toContain('<loc>https://journal.example.com/about</loc>');
      expect(sitemapOff).toContain('<loc>https://journal.example.com/privacy</loc>');
      expect(sitemapOff).toContain('/briefings/dell-ai-server-margin-squeeze-memory-pricing-power');
      expect(sitemapOff).not.toContain('/briefings/ai-rack-tdp-surge-liquid-cooling-supply-chain'); // draft excluded!
      expect(sitemapOff).not.toContain('<loc>https://journal.example.com/map</loc>');
      expect(sitemapOff).not.toContain('<loc>https://journal.example.com/columns</loc>');

      // Enable map & columns -> sitemap dynamically includes them
      await updateSiteTextsAndSectors(db, {
        texts: { 'features.enable_map': 'true', 'features.enable_columns_tab': 'true' },
      });
      const sitemapOn = await (await sitemapGet(makeApiContext(db, '/sitemap.xml'))).text();
      expect(sitemapOn).toContain('<loc>https://journal.example.com/map</loc>');
      expect(sitemapOn).toContain('<loc>https://journal.example.com/columns</loc>');

      // 3. /rss.xml
      const rssRes = await rssGet(makeApiContext(db, '/rss.xml'));
      expect(rssRes.status).toBe(200);
      expect(rssRes.headers.get('content-type')).toContain('application/rss+xml');
      const rssXml = await rssRes.text();
      expect(rssXml).toContain('<rss version="2.0"');
      expect(rssXml).toContain('dell-ai-server-margin-squeeze-memory-pricing-power');
      expect(rssXml).not.toContain('ai-rack-tdp-surge-liquid-cooling-supply-chain');

      // 4. /ads.txt -> 404 when empty, 200 text/plain when configured
      const adsEmptyRes = await adsTxtGet(makeApiContext(db, '/ads.txt'));
      expect(adsEmptyRes.status).toBe(404);

      await updateSiteTextsAndSectors(db, {
        texts: { 'ads.ads_txt': 'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0' },
      });
      const adsFilledRes = await adsTxtGet(makeApiContext(db, '/ads.txt'));
      expect(adsFilledRes.status).toBe(200);
      expect(adsFilledRes.headers.get('content-type')).toContain('text/plain');
      expect(await adsFilledRes.text()).toContain('pub-1234567890123456');
    } finally {
      db.close();
    }
  });
});
