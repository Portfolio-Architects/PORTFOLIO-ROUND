import { describe, expect, it } from 'vitest';
import {
  buildCompanyProfileHref,
  linkCompaniesInHtml,
  type LinkableCompany,
} from '../src/lib/company-autolink.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { renderSafeMarkdown } from '../src/lib/markdown.js';
import {
  fetchLinkableCompanies,
  fetchListedCompanyDetail,
} from '../src/lib/queries/details.js';

const SAMPLE_COMPANIES: LinkableCompany[] = [
  {
    id: 'us-amzn',
    market: 'US',
    ticker: 'AMZN',
    tvSymbol: 'NASDAQ:AMZN',
    nameKo: '아마존',
    nameEn: 'Amazon.com',
    aliases: ['Amazon', 'AWS'],
    priority: 2,
  },
  {
    id: 'us-googl',
    market: 'US',
    ticker: 'GOOGL',
    tvSymbol: 'NASDAQ:GOOGL',
    nameKo: '알파벳',
    nameEn: 'Alphabet',
    aliases: ['구글', 'Google'],
    priority: 2,
  },
  {
    id: 'us-msft',
    market: 'US',
    ticker: 'MSFT',
    tvSymbol: 'NASDAQ:MSFT',
    nameKo: '마이크로소프트',
    nameEn: 'Microsoft',
    aliases: ['MS', '마소', 'Microsoft'],
    priority: 2,
  },
  {
    id: 'us-meta',
    market: 'US',
    ticker: 'META',
    tvSymbol: 'NASDAQ:META',
    nameKo: '메타 플랫폼스',
    nameEn: 'Meta Platforms',
    aliases: ['메타', '페이스북'],
    priority: 2,
  },
  {
    id: 'us-nvda',
    market: 'US',
    ticker: 'NVDA',
    tvSymbol: 'NASDAQ:NVDA',
    nameKo: '엔비디아',
    nameEn: 'NVIDIA',
    aliases: ['Nvidia', '엔비디아'],
    priority: 2,
  },
  {
    id: 'us-avgo',
    market: 'US',
    ticker: 'AVGO',
    tvSymbol: 'NASDAQ:AVGO',
    nameKo: '브로드컴',
    nameEn: 'Broadcom',
    aliases: ['Broadcom'],
    priority: 2,
  },
  {
    id: 'us-tsm',
    market: 'US',
    ticker: 'TSM',
    tvSymbol: 'NYSE:TSM',
    nameKo: 'TSMC',
    nameEn: 'Taiwan Semiconductor Manufacturing',
    aliases: ['대만반도체', 'TSMC ADR'],
    priority: 2,
  },
  {
    id: 'kr-000660',
    market: 'KR',
    ticker: '000660',
    tvSymbol: 'KRX:000660',
    nameKo: 'SK하이닉스',
    nameEn: 'SK hynix',
    aliases: ['하이닉스', '하닉', 'SK Hynix'],
    priority: 2,
  },
  {
    id: 'kr-005930',
    market: 'KR',
    ticker: '005930',
    tvSymbol: 'KRX:005930',
    nameKo: '삼성전자',
    nameEn: 'Samsung Electronics',
    aliases: ['삼전', 'Samsung', '삼성'],
    priority: 1,
  },
  {
    id: 'kr-009150',
    market: 'KR',
    ticker: '009150',
    tvSymbol: 'KRX:009150',
    nameKo: '삼성전기',
    nameEn: 'Samsung Electro-Mechanics',
    aliases: ['삼성전기', 'SEMCO'],
    priority: 1,
  },
  {
    id: 'ctx-murata',
    market: 'GLOBAL',
    ticker: '6981',
    tvSymbol: 'TSE:6981',
    nameKo: '무라타 제작소',
    nameEn: 'Murata Manufacturing',
    aliases: ['무라타', '무라타제작소', 'Murata'],
    priority: 1,
  },
  {
    id: 'global-twse-2327',
    market: 'GLOBAL',
    ticker: '2327',
    tvSymbol: 'TWSE:2327',
    nameKo: '야게오',
    nameEn: 'Yageo Corporation',
    aliases: ['야게오', 'Yageo'],
    priority: 1,
  },
  {
    id: 'us-aapl',
    market: 'US',
    ticker: 'AAPL',
    tvSymbol: 'NASDAQ:AAPL',
    nameKo: '애플',
    nameEn: 'Apple',
    aliases: ['애플', 'Apple'],
    priority: 1,
  },
  {
    id: 'us-dell',
    market: 'US',
    ticker: 'DELL',
    tvSymbol: 'NYSE:DELL',
    nameKo: '델 테크놀로지스',
    nameEn: 'Dell Technologies',
    aliases: ['델', 'Dell'],
    priority: 1,
  },
  {
    id: 'us-lly',
    market: 'US',
    ticker: 'LLY',
    tvSymbol: 'NYSE:LLY',
    nameKo: '일라이 릴리',
    nameEn: 'Eli Lilly',
    aliases: ['릴리', 'Eli Lilly'],
    priority: 1,
  },
  {
    id: 'kr-000270',
    market: 'KR',
    ticker: '000270',
    tvSymbol: 'KRX:000270',
    nameKo: '기아',
    nameEn: 'Kia',
    aliases: ['기아', '기아차', 'Kia'],
    priority: 1,
  },
  {
    id: 'kr-005380',
    market: 'KR',
    ticker: '005380',
    tvSymbol: 'KRX:005380',
    nameKo: '현대자동차',
    nameEn: 'Hyundai Motor',
    aliases: ['현대차'],
    priority: 1,
  },
  {
    id: 'us-tm',
    market: 'US',
    ticker: 'TM',
    tvSymbol: 'NYSE:TM',
    nameKo: '토요타 자동차',
    nameEn: 'Toyota Motor',
    aliases: ['토요타', '도요타', 'Toyota', 'Toyota Motor'],
    priority: 1,
  },
  {
    id: 'ctx-tel',
    market: 'GLOBAL',
    ticker: '8035',
    tvSymbol: 'TSE:8035',
    nameKo: '도쿄일렉트론',
    nameEn: 'Tokyo Electron',
    aliases: ['TEL'],
    priority: 1,
  },
  {
    id: 'ctx-catl',
    market: 'GLOBAL',
    ticker: '300750',
    tvSymbol: 'SZSE:300750',
    nameKo: 'CATL',
    nameEn: 'Contemporary Amperex Technology',
    aliases: ['닝더스다이'],
    priority: 1,
  },
];

describe('company-autolink', () => {
  it('links Big Tech company names in prose and tables while keeping Korean particles outside the anchor', () => {
    const md = [
      '미국 빅테크 4사(아마존, 알파벳, 마이크로소프트, 메타) 가운데 3곳의 **잉여현금흐름이 마이너스**로 돌아섰다.',
      '',
      '아마존은 -424억 달러, 알파벳(-91억 달러)과 메타(-21억 달러)도 마이너스다. 엔비디아는 1,076억 달러, 브로드컴도 217억 달러다. TSMC와 SK하이닉스, 아마존·알파벳·마이크로소프트는 유리하다.',
      '',
      '| 기업명 | 2026년 설비투자 |',
      '|---|---|',
      '| 아마존 (AMZN) | 약 2,200억 달러 |',
      '| 알파벳 (GOOGL) | 1,950~2,050억 달러 |',
      '| 마이크로소프트 (MSFT) | 약 1,750~1,900억 달러 |',
      '| 메타 (META) | 1,350~1,450억 달러 |',
    ].join('\n');

    const { html } = renderSafeMarkdown(md, { linkableCompanies: SAMPLE_COMPANIES });

    expect(html).toContain('<a href="/companies/us/AMZN" class="company-inline-link" data-company-inline-link="NASDAQ:AMZN"');
    expect(html).toContain('>아마존</a>은');
    expect(html).toContain('<a href="/companies/us/GOOGL" class="company-inline-link" data-company-inline-link="NASDAQ:GOOGL"');
    expect(html).toContain('>알파벳</a>(-91억 달러)과');
    expect(html).toContain('<a href="/companies/us/MSFT" class="company-inline-link" data-company-inline-link="NASDAQ:MSFT"');
    expect(html).toContain('>마이크로소프트</a>는');
    expect(html).toContain('<a href="/companies/us/META" class="company-inline-link" data-company-inline-link="NASDAQ:META"');
    expect(html).toContain('>메타</a>(-21억 달러)도');
    expect(html).toContain('<a href="/companies/us/NVDA"');
    expect(html).toContain('>엔비디아</a>는');
    expect(html).toContain('<a href="/companies/us/AVGO"');
    expect(html).toContain('>브로드컴</a>도');
    expect(html).toContain('<a href="/companies/us/TSM"');
    expect(html).toContain('>TSMC</a>와');
    expect(html).toContain('<a href="/companies/kr/000660"');
    expect(html).toContain('>SK하이닉스</a>');
    // Table cells keep ticker badge unlinked next to linked company name
    expect(html).toContain('>아마존</a> (AMZN)');
    expect(html).toContain('>메타</a> (META)');
  });

  it('prefers longest matching full company name and preserves bold/underline wrappers', () => {
    const md = [
      '==**삼성전기가 창사 이래 처음으로 MLCC 가격 인하 요구를 거절**==했다.',
      '',
      '글로벌 1위 **무라타**와 무라타 제작소, **대만 야게오나 중국 업체**, 토요타 자동차와 **토요타**가 움직이고 현대차와 기아는 대응한다.',
    ].join('\n');

    const { html } = renderSafeMarkdown(md, { linkableCompanies: SAMPLE_COMPANIES });

    expect(html).toContain('<u><strong><a href="/companies/kr/009150"');
    expect(html).toContain('>삼성전기</a>가');
    expect(html).toContain('<strong><a href="/companies/global/6981"');
    expect(html).toContain('>무라타 제작소</a>');
    expect(html).toContain('>야게오</a>나');
    expect(html).toContain('>토요타 자동차</a>와');
    expect(html).toContain('>현대차</a>와');
    expect(html).toContain('>기아</a>는');
  });

  it('blocks Korean compound-word, 1-char alias, conglomerate, and case-sensitive acronym false positives', () => {
    const md = [
      'AI 모델 기업과 메타버스, 메타인지, 애플리케이션, 알파벳순, 기아대책, 아마존강, 릴리즈 일정이 논의됐다.',
      '',
      '삼성 계열과 현대 사회의 응답 속도는 4112 ms이며 INTEL 장비와 TEL: 02-000-0000 안내는 링크되지 않아야 한다.',
    ].join('\n');

    const { html } = renderSafeMarkdown(md, { linkableCompanies: SAMPLE_COMPANIES });

    expect(html).not.toContain('<a ');
    expect(html).not.toContain('company-inline-link');
  });

  it('never injects links inside headings, existing anchors, code blocks, or chart blocks', () => {
    const md = [
      '## 애플이 아마존과 알파벳을 보는 시선',
      '',
      '이미 연결된 [아마존 공식 링크](https://example.com)와 인라인 `알파벳` 코드는 건드리지 않는다.',
      '',
      '```',
      '아마존 알파벳 마이크로소프트 메타',
      '```',
      '',
      '```chart',
      'type: bar',
      'title: 아마존과 알파벳 설비투자 비교',
      'source: 아마존·알파벳·MS·메타 공시',
      '아마존: 2200',
      '알파벳: 2000',
      '```',
      '',
      '본문 문단의 아마존만 링크된다.',
    ].join('\n');

    const { html } = renderSafeMarkdown(md, { linkableCompanies: SAMPLE_COMPANIES });

    // Heading untouched
    expect(html).toMatch(/<h2[^>]*>애플이 아마존과 알파벳을 보는 시선<\/h2>/);
    // Existing link not nested
    expect(html).not.toMatch(/<a[^>]*>[^<]*<a /);
    expect(html).toContain('href="https://example.com"');
    // Code blocks untouched
    expect(html).toContain('<code>알파벳</code>');
    expect(html).toContain('<pre><code>아마존 알파벳 마이크로소프트 메타\n</code></pre>');
    // Chart figure untouched
    expect(html).toContain('<div class="editorial-chart-title">아마존과 알파벳 설비투자 비교</div>');
    // Final paragraph IS linked
    expect(html).toMatch(/<p>본문 문단의 <a href="\/companies\/us\/AMZN"[^>]*>아마존<\/a>만 링크된다\.<\/p>/);
  });

  it('handles HTML entities safely without splitting them and preserves stray < characters', () => {
    const html = '<p>아마존 &amp; 알파벳&#39;s 투자 (1 < 2)</p>';
    const out = linkCompaniesInHtml(html, SAMPLE_COMPANIES);
    expect(out).toContain('>아마존</a> &amp; <a href="/companies/us/GOOGL"');
    expect(out).toContain('>알파벳</a>&#39;s');
    expect(out).toContain('(1 < 2)');
  });

  it('fetches only verified listed_stock companies from D1, excludes contextual_entity, and every generated link resolves', async () => {
    const db = createSeededTestD1();
    try {
      const companies = await fetchLinkableCompanies(db);
      expect(companies.length).toBeGreaterThan(10);

      // Must NEVER include unlisted contextual entities like OpenAI or Anthropic
      expect(companies.some((c) => c.id === 'ctx-openai' || c.nameKo === 'OpenAI')).toBe(false);
      expect(companies.some((c) => c.id === 'ctx-anthropic' || c.nameKo === 'Anthropic')).toBe(false);

      // Verify a sample of returned companies across US, KR, GLOBAL resolve to valid company detail pages
      const sampleTargets = companies.filter((c) =>
        ['NASDAQ:MU', 'KRX:005930', 'TSE:6981', 'NASDAQ:NVDA', 'NYSE:DELL'].includes(c.tvSymbol),
      );
      expect(sampleTargets.length).toBeGreaterThanOrEqual(4);
      for (const comp of sampleTargets) {
        const detail = await fetchListedCompanyDetail(db, comp.market, comp.ticker);
        expect(detail, `${comp.tvSymbol} must resolve to a valid company detail page`).not.toBeNull();
        expect(detail?.tvSymbol).toBe(comp.tvSymbol);
      }

      // OpenAI / Anthropic mentions in prose must remain unlinked
      const { html } = renderSafeMarkdown(
        '엔비디아와 삼성전자, 무라타는 상장사지만 OpenAI와 앤트로픽은 비상장이다.',
        { linkableCompanies: companies },
      );
      expect(html).toContain('<a href="/companies/us/NVDA"');
      expect(html).toContain('<a href="/companies/kr/005930"');
      expect(html).toContain('<a href="/companies/global/6981"');
      expect(html).not.toMatch(/<a[^>]*>(?:OpenAI|앤트로픽)<\/a>/);
    } finally {
      db.close();
    }
  });

  it('fetches linkable companies with briefing priority in a single SQL query and supports static markdown memoization', async () => {
    const db = createSeededTestD1();
    try {
      const targetBriefing = await db
        .prepare("SELECT id FROM briefings WHERE slug = 'dell-ai-server-margin-squeeze-memory-pricing-power' LIMIT 1")
        .first<{ id: string }>();
      expect(targetBriefing).not.toBeNull();

      let prepareCount = 0;
      const countingDb = {
        prepare(sql: string) {
          prepareCount += 1;
          return db.prepare(sql);
        },
        batch: db.batch.bind(db),
        exec: db.exec.bind(db),
      };

      const linked = await fetchLinkableCompanies(countingDb, { briefingId: targetBriefing!.id });
      expect(prepareCount).toBe(1);
      expect(linked.some((c) => c.priority === 2)).toBe(true);
      expect(linked.some((c) => c.priority === 1)).toBe(true);

      const sampleGuide = '## 절세 가이드\n\n핵심 기준은 **250만 원** 공제다.';
      const uncached = renderSafeMarkdown(sampleGuide);
      const cachedFirst = renderSafeMarkdown(sampleGuide, { cacheStatic: true });
      const cachedSecond = renderSafeMarkdown(sampleGuide, { cacheStatic: true });
      expect(cachedFirst).toEqual(uncached);
      expect(cachedSecond).toBe(cachedFirst);
    } finally {
      db.close();
    }
  });

  it('does not inject links inside HTML attributes containing `>` and tolerates NaN priority (RSI Cycle 45)', () => {
    const htmlWithGtAttr =
      '<p><span title="50% > 아마존 실적" data-x=\'a > 엔비디아\'>아마존과 엔비디아</span></p>';
    const companiesWithNan = SAMPLE_COMPANIES.map((c) =>
      c.id === 'us-amzn' ? { ...c, priority: Number.NaN } : c,
    );
    const linked = linkCompaniesInHtml(htmlWithGtAttr, companiesWithNan);
    expect(linked).toContain('title="50% > 아마존 실적"');
    expect(linked).toContain("data-x='a > 엔비디아'");
    expect(linked).toContain('>아마존</a>과 ');
    expect(linked).toContain('>엔비디아</a></span>');
  });

  it('blocks path-traversal tickers, skips unclosed HTML comments, and freezes static markdown cache entries (RSI Cycle 59)', () => {
    const poisonedCompanies: LinkableCompany[] = [
      {
        id: 'bad-dotdot',
        market: 'US',
        ticker: '..',
        tvSymbol: 'NASDAQ:BAD',
        nameKo: '악성기업',
        priority: 2,
      },
      {
        id: 'bad-slash',
        market: 'US',
        ticker: 'A/B',
        tvSymbol: 'NASDAQ:SLASH',
        nameKo: '슬래시기업',
        priority: 2,
      },
      ...SAMPLE_COMPANIES,
    ];
    const linked = linkCompaniesInHtml(
      '<p>악성기업과 슬래시기업 그리고 아마존<!-- 미닫힘 주석 아마존',
      poisonedCompanies,
    );
    expect(linked).not.toContain('/companies/us/..');
    expect(linked).not.toContain('A%2FB');
    expect(linked).toContain('그리고 <a href="/companies/us/AMZN"');
    expect(linked).toContain('<!-- 미닫힘 주석 아마존');
    expect(linked).not.toContain('<!-- 미닫힘 주석 <a');

    const frozen = renderSafeMarkdown('## 고정 캐시 점검\n\n본문이다.', { cacheStatic: true });
    expect(Object.isFrozen(frozen)).toBe(true);
    expect(Object.isFrozen(frozen.toc)).toBe(true);
    expect(Object.isFrozen(frozen.toc[0])).toBe(true);

    // Non-string alias entries do not crash and equal-priority primary terms keep deterministic first-winner tie-break (RSI Cycle 74)
    const tieCompanies: LinkableCompany[] = [
      {
        id: 'first-co',
        market: 'US',
        ticker: 'FIRST',
        tvSymbol: 'NASDAQ:FIRST',
        nameKo: '알파칩',
        aliases: [null as unknown as string, 123 as unknown as string, '알파칩별칭'],
        priority: 1,
      },
      {
        id: 'second-co',
        market: 'US',
        ticker: 'SECOND',
        tvSymbol: 'NASDAQ:SECOND',
        nameKo: '알파칩',
        priority: 1,
      },
    ];
    const tieHtml = linkCompaniesInHtml('<p>알파칩과 알파칩별칭이 있다.</p>', tieCompanies);
    expect(tieHtml).toContain('/companies/us/FIRST');
    expect(tieHtml).not.toContain('/companies/us/SECOND');

    // RSI Cycle 86: non-string html input returns empty string cleanly
    expect(linkCompaniesInHtml(null as unknown as string, SAMPLE_COMPANIES)).toBe('');

    // RSI Cycle 95: lone-surrogate tickers never throw URIError, non-string fields skip cleanly,
    // and non-void HTML5 tags like <a/> stay open (no nested <a>), while foreign <svg/> self-closes
    const malformedCompanies: LinkableCompany[] = [
      {
        id: 'bad-surrogate',
        market: 'US',
        ticker: 'NV\uD800DA',
        tvSymbol: 'NASDAQ:NVDA',
        nameKo: '깨진티커기업',
        priority: 2,
      },
      {
        id: 'bad-types',
        market: 'US',
        ticker: 123 as unknown as string,
        tvSymbol: 'NASDAQ:NUM',
        nameKo: '숫자티커',
        priority: 2,
      },
      ...SAMPLE_COMPANIES,
    ];
    const htmlWithSelfCloseTrap = '<a href="/x"/>아마존</a><p><svg/>아마존은</p>';
    const linkedTrap = linkCompaniesInHtml(htmlWithSelfCloseTrap, malformedCompanies);
    expect(linkedTrap).toContain('<a href="/x"/>아마존</a>');
    expect(linkedTrap).not.toMatch(/<a href="\/x"\/>[^<]*<a /);
    expect(linkedTrap).toContain('<p><svg/><a href="/companies/us/AMZN"');

    // RSI Cycle 107: multi-surrogate tickers never throw URIError, invalid markets fall back to global,
    // and padded nameKo/tvSymbol values are trimmed cleanly in emitted anchor attributes
    expect(buildCompanyProfileHref('US', 'AA\uD800PL\uDC00_OK')).toBe('/companies/us/AAPL_OK');
    expect(buildCompanyProfileHref('../evil' as 'US', 'NVDA')).toBe('/companies/global/NVDA');
    expect(buildCompanyProfileHref('  kr  ' as 'KR', ' 005930 ')).toBe('/companies/kr/005930');
    const paddedCompany: LinkableCompany[] = [
      {
        id: 'padded-1',
        market: 'US',
        ticker: ' NVDA ',
        tvSymbol: '  NASDAQ:NVDA  ',
        nameKo: '  엔비디아  ',
        priority: 2,
      },
    ];
    const paddedHtml = linkCompaniesInHtml('<p>엔비디아는 성장한다.</p>', paddedCompany);
    expect(paddedHtml).toContain('data-company-inline-link="NASDAQ:NVDA"');
    expect(paddedHtml).toContain('title="엔비디아 (NASDAQ:NVDA) 기업 소개 보기"');
  });

  it('uses covering partial indexes and PK/unique indexes for fetchLinkableCompanies and fetchListedCompanyDetail without scanning bulk US stocks', async () => {
    const db = createSeededTestD1();
    try {
      // Seed 500 bulk untranslated US stocks (name_ko = name_en) simulating SEC EDGAR universe
      db.raw.exec('BEGIN');
      const insertBulk = db.raw.prepare(
        "INSERT INTO companies (id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code, is_active) VALUES (?, 'listed_stock', 'US', ?, ?, ?, ?, '[]', 'other', 1)",
      );
      for (let i = 0; i < 500; i += 1) {
        const tk = `BULK${String(i).padStart(4, '0')}`;
        insertBulk.run(`us-bulk-${i}`, tk, `NYSE:${tk}`, `Bulk Corp ${i}`, `Bulk Corp ${i}`);
      }
      db.raw.exec('COMMIT');

      // Attach one untranslated US stock to the seeded Dell briefing to verify priority=2 inclusion
      const targetBriefing = await db
        .prepare("SELECT id FROM briefings WHERE slug = 'dell-ai-server-margin-squeeze-memory-pricing-power' LIMIT 1")
        .first<{ id: string }>();
      expect(targetBriefing).not.toBeNull();
      await db
        .prepare("INSERT INTO briefing_companies (briefing_id, company_id, impact_direction) VALUES (?, 'us-bulk-0', 'watch')")
        .bind(targetBriefing!.id)
        .run();

      const capturedPlans: Array<{ sql: string; details: string[] }> = [];
      const inspectingDb = {
        prepare(sql: string) {
          const stmt = db.prepare(sql);
          const recordPlan = (params: unknown[]) => {
            if (!sql.trim().toUpperCase().startsWith('SELECT') && !sql.trim().toUpperCase().startsWith('WITH')) {
              return;
            }
            const planRows = db.raw
              .prepare(`EXPLAIN QUERY PLAN ${sql}`)
              .all(...(params as Array<string | number | null>)) as Array<{ detail: string }>;
            capturedPlans.push({ sql, details: planRows.map((r) => r.detail) });
          };
          const wrapStmt = (inner: ReturnType<typeof db.prepare>, bound: unknown[]) => ({
            bind(...values: unknown[]) {
              return wrapStmt(inner.bind(...values), values);
            },
            first<T = Record<string, unknown>>(colName?: string) {
              recordPlan(bound);
              return inner.first<T>(colName);
            },
            all<T = Record<string, unknown>>() {
              recordPlan(bound);
              return inner.all<T>();
            },
            run() {
              return inner.run();
            },
          });
          return wrapStmt(stmt, []);
        },
        batch: db.batch.bind(db),
        exec: db.exec.bind(db),
      };

      // 1. Catalog-only autolink query: excludes bulk untranslated US rows and uses covering partial indexes
      const catalogOnly = await fetchLinkableCompanies(inspectingDb);
      expect(catalogOnly.some((c) => c.id === 'us-bulk-0')).toBe(false);
      expect(catalogOnly.some((c) => c.id === 'us-bulk-1')).toBe(false);

      // 2. Briefing-scoped autolink query: includes explicitly attached untranslated US stock at priority=2
      const withBriefing = await fetchLinkableCompanies(inspectingDb, { briefingId: targetBriefing!.id });
      const attachedBulk = withBriefing.find((c) => c.id === 'us-bulk-0');
      expect(attachedBulk?.priority).toBe(2);
      expect(withBriefing.some((c) => c.id === 'us-bulk-1')).toBe(false);

      // 3. Company detail lookup by ticker and by tv_symbol (case-insensitive input)
      const byTicker = await fetchListedCompanyDetail(inspectingDb, 'us', 'bulk0000');
      expect(byTicker?.id).toBe('us-bulk-0');
      const byTvSymbol = await fetchListedCompanyDetail(inspectingDb, 'global', 'tse:6981');
      expect(byTvSymbol?.id).toBe('ctx-murata');
      const missing = await fetchListedCompanyDetail(inspectingDb, 'us', 'DOESNOTEXIST');
      expect(missing).toBeNull();

      // Verify ZERO queries touched companies via full table scan or non-selective idx_companies_entity_type
      const companyPlans = capturedPlans.filter((p) => p.sql.includes('FROM companies'));
      expect(companyPlans.length).toBeGreaterThanOrEqual(5);
      for (const plan of companyPlans) {
        const joined = plan.details.join('\n');
        expect(joined, `Unexpected full table scan on companies:\n${joined}`).not.toMatch(/\bSCAN (?:companies|c)\b/);
        expect(joined, `Unexpected non-selective entity_type index scan:\n${joined}`).not.toContain(
          'idx_companies_entity_type',
        );
      }

      // Specifically confirm covering partial indexes were selected for fetchLinkableCompanies
      const autolinkPlanText = companyPlans[0]!.details.join('\n');
      expect(autolinkPlanText).toContain('COVERING INDEX idx_companies_autolink_non_us');
      expect(autolinkPlanText).toContain('COVERING INDEX idx_companies_autolink_us_ko');

      // Specifically confirm unique indexes were selected for fetchListedCompanyDetail
      const detailPlanText = companyPlans[2]!.details.join('\n');
      expect(detailPlanText).toContain('idx_companies_market_ticker');
      expect(detailPlanText).toContain('idx_companies_tv_symbol');
    } finally {
      db.close();
    }
  });
});
