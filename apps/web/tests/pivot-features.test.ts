import { describe, expect, it } from 'vitest';
import type { APIContext } from 'astro';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { ingestDraftsIntoD1 } from '../src/lib/ingest-service.js';
import {
  decodeHtmlEntities,
  isSafeEmail,
  parseChartBlock,
  renderSafeMarkdown,
} from '../src/lib/markdown.js';
import {
  buildLetterSpacingSteps,
  countOrphanContentChars,
  DEFAULT_ORPHAN_OPTIONS,
} from '../src/lib/orphan-tighten.js';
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

describe('Editorial AdSense Pivot: Inline Charts, XSS Safety, Macro Essays & Crawler Endpoints', () => {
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

  it('renders vertical log-bar charts with 10x decade ticks, group dividers, zero mono Hangul, XSS escaping, and safe fallback on non-positive values', () => {
    const md = [
      '```chart',
      'type: log-bar',
      'title: 서버 유형별 MLCC 탑재량 비교',
      'unit: 개',
      'note: 세로축은 10배 단위 로그 스케일입니다.',
      'source: 업계 보도 정리',
      '일반 서버 1대: 2,200 | sub=기준 (1배) | display=약 2,200 | tone=muted | group=서버 1대 기준',
      '최신 AI 서버 1대: 28,000 | badge=약 13배 | sub=고용량 MLCC 집중 | display=약 28,000+ | tone=primary | group=서버 1대 기준',
      'AI 서버 랙 1대: 600,000 | badge=랙 최대치 | sub=서버 여러 대 묶음 | display=최대 600,000 | tone=teal | group=서버 랙 1대 (묶음)',
      '```',
      '',
      '```chart',
      'type: log-bar',
      'title: 비양수 폴백 테스트',
      '영: 0',
      '음수: -10',
      '```',
      '',
      '```chart',
      'type: log-bar',
      'title: <script>alert(1)</script>',
      'note: " onclick="alert(2)',
      'A: 100 | badge=<b>xss</b> | group=<svg onload=alert(3)> | tone=javascript:evil',
      '```',
    ].join('\n');

    const { html } = renderSafeMarkdown(md);
    expect(html).toContain('data-editorial-chart="log-bar"');
    expect(html).not.toContain('editorial-chart-unit');
    expect(html).not.toContain('로그 스케일 (눈금당 10배');
    expect(html).toContain('>1</tspan>천');
    expect(html).toContain('>1</tspan>만');
    expect(html).toContain('>10</tspan>만');
    expect(html).toContain('>100</tspan>만');
    expect(html).toContain('서버 1대 기준');
    expect(html).toContain('서버 랙 1대 (묶음)');
    expect(html).toContain('data-editorial-chart="fallback"');

    // No Korean text may ever appear inside a font-mono-num tspan
    const monoSpans = Array.from(html.matchAll(/<tspan class="font-mono-num">([^<]*)<\/tspan>/g), (m) => m[1] ?? '');
    expect(monoSpans.length).toBeGreaterThan(0);
    for (const spanText of monoSpans) {
      expect(/[가-힣]/.test(spanText)).toBe(false);
    }

    // XSS payloads in log-bar metadata are escaped and invalid tone falls back cleanly
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain('javascript:evil');
    const htmlWithoutQuotedAttrVals = html.replace(/="[^"]*"/g, '=""');
    expect(htmlWithoutQuotedAttrVals).not.toMatch(/<[^>]*\son[a-z]+\s*=/i);
  });

  it('renders multi-line time-series comparison charts (series, baseline, pipe/comma values, missing points, XSS safety) and bar display/tone options', () => {
    const md = [
      '```chart',
      'type: bar',
      'title: 한·미·일 기준금리 비교 (2026년 12월 초)',
      'note: 미국은 연방기금금리 목표 범위 기준입니다.',
      'source: 한국은행·연준·일본은행',
      '미국 (연준): 4.00 | display=3.75~4.00% | tone=muted',
      '한국 (한국은행): 3.25 | display=3.25% | tone=primary',
      '일본 (일본은행): 1.25 | display=1.25% | tone=pressure',
      '```',
      '',
      '```chart',
      'type: line',
      'title: 한·일 실질실효환율 추이 (2020년=100)',
      'series: 한국 원화 | tone=primary, 일본 엔화 | tone=pressure',
      'baseline: 100 | label=2020년 기준',
      'note: 2026년 10월 격차 28.24p는 1994년 집계 이후 최대치입니다.',
      'source: 국제결제은행(BIS)',
      '2020.12: 103.28 | 97.15',
      '2021.12: 98.24 | 87.73',
      '2022.12: 96.72 | 78.18',
      '2023.12: 97.99 | 74.01',
      '2024.12: 91.37 | 72.40',
      '2025.12: 86.50 | 68.42',
      '2026.06: 83.04 | 65.50',
      '2026.10: 95.05 | 66.81',
      '```',
      '',
      '```chart',
      'type: multi-line',
      'title: 쉼표·결측치 및 XSS 테스트',
      'series: <b>A</b> | tone=teal, <script>B</script> | tone=javascript:bad',
      'baseline: 50 | label=" onclick="alert(1)',
      '2024: 40, 60',
      '2025: -, 55',
      '2026: 70, 50',
      '```',
      '',
      '```chart',
      'type: multi-line',
      'title: 시리즈 누락 폴백',
      '2025: 10 | 20',
      '```',
    ].join('\n');

    const { html } = renderSafeMarkdown(md);
    expect(html).toContain('data-editorial-chart="bar"');
    expect(html).toContain('3.75~4.00%');
    expect(html).toContain('data-editorial-chart="multi-line"');
    expect(html).toContain('editorial-chart-legend');
    expect(html).toContain('한국 원화');
    expect(html).toContain('일본 엔화');
    expect(html).toContain('95.05');
    expect(html).toContain('66.81');
    expect(html).toContain('>2020</tspan>년 기준');
    expect(html).toContain('data-editorial-chart="fallback"');

    // No redundant pill capsule on multi-line or unit-less bar charts
    expect(html).not.toContain('editorial-chart-unit');

    // XSS payloads escaped cleanly
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain('javascript:bad');
    const htmlWithoutQuotedAttrVals = html.replace(/="[^"]*"/g, '=""');
    expect(htmlWithoutQuotedAttrVals).not.toMatch(/<[^>]*\son[a-z]+\s*=/i);

    // No Hangul inside font-mono-num spans/tspans
    const monoMatches = Array.from(
      html.matchAll(/<(?:span|tspan) class="font-mono-num">([^<]*)<\/(?:span|tspan)>/g),
      (m) => m[1] ?? '',
    );
    expect(monoMatches.length).toBeGreaterThan(0);
    for (const txt of monoMatches) {
      expect(/[가-힣]/.test(txt)).toBe(false);
    }
  });

  it('renders dual-axis multi-line charts with aligned left/right Y-axes, axis units, legend (좌)/(우), and safe single-axis fallback', () => {
    const dualMd = [
      '```chart',
      'type: multi-line',
      'title: 빅테크 설비투자 vs 클라우드 성장률',
      'unit: 억 달러',
      'unit_right: %',
      'series: 빅테크 4사 설비투자 | tone=primary, 클라우드 성장률 | tone=pressure | axis=right',
      'source: 공시 정리',
      '2023년: 1500 | 22',
      '2024년: 2450 | 25',
      '2025년: 4100 | 27',
      '2026년 전망: 7400 | 60',
      '```',
      '',
      '```chart',
      'type: multi-line',
      'title: 전부 우측 축 폴백 및 XSS',
      'unit_right: <script>%</script>',
      'series: A | axis=right, B | axis=right',
      '2025: 10 | 20',
      '2026: 15 | 25',
      '```',
    ].join('\n');

    const parsedDual = parseChartBlock(dualMd.split('```chart\n')[1]!.split('\n```')[0]!);
    expect(parsedDual).not.toBeNull();
    expect(parsedDual?.unit).toBe('억 달러');
    expect(parsedDual?.unitRight).toBe('%');
    expect(parsedDual?.series?.[0]?.axis).toBeUndefined();
    expect(parsedDual?.series?.[1]?.axis).toBe('right');

    const { html } = renderSafeMarkdown(dualMd);
    expect(html).toContain('data-editorial-chart="multi-line" data-dual-axis="true"');
    expect(html).toContain('data-axis-unit="left"');
    expect(html).toContain('data-axis-unit="right"');
    expect(html).toContain('억 달러');
    expect(html).toContain('(좌)');
    expect(html).toContain('(우)');
    expect(html).toContain('data-y-tick="left"');
    expect(html).toContain('data-y-tick="right"');

    // Left and right Y-axis ticks must align 1:1 on the exact same count
    const leftTicks = html.match(/data-y-tick="left"/g) ?? [];
    const rightTicks = html.match(/data-y-tick="right"/g) ?? [];
    expect(leftTicks.length).toBeGreaterThanOrEqual(4);
    expect(rightTicks.length).toBe(leftTicks.length);

    // No NaN / Infinity in SVG coordinates (including all-right fallback chart)
    expect(html).not.toContain('NaN');
    expect(html).not.toContain('Infinity');

    // No redundant pill capsule & strict XSS escaping
    expect(html).not.toContain('editorial-chart-unit');
    expect(html).not.toMatch(/<script/i);

    // No Hangul inside font-mono-num spans/tspans
    const monoMatches = Array.from(
      html.matchAll(/<(?:span|tspan) class="font-mono-num">([^<]*)<\/(?:span|tspan)>/g),
      (m) => m[1] ?? '',
    );
    expect(monoMatches.length).toBeGreaterThan(0);
    for (const txt of monoMatches) {
      expect(/[가-힣]/.test(txt)).toBe(false);
    }
  });

  it('preserves Korean single-tilde numeric ranges without triggering GFM strikethrough while keeping explicit ~~del~~ working', () => {
    const md = [
      '평상시 8~12주이던 MLCC 납기는 최근 품목별로 20~32주, 길게는 40주 이상까지 밀렸다.',
      '범용 제품은 25~30%, AI 서버용 고부가 제품은 10~20%대 가격 인상 보도도 이어지고 있다.',
      '명시적 ~~취소선~~ 과 ~~X~~ 는 그대로 동작한다.',
    ].join('\n\n');

    const { html } = renderSafeMarkdown(md);
    expect(html).toContain('8~12주이던 MLCC 납기는 최근 품목별로 20~32주');
    expect(html).toContain('범용 제품은 25~30%, AI 서버용 고부가 제품은 10~20%대');
    expect(html).not.toContain('<del>12주');
    expect(html).not.toContain('<del>30%');
    expect(html).toContain('<del>취소선</del>');
    expect(html).toContain('<del>X</del>');
  });

  it('renders Korean bold spans ending in punctuation before particles without leaking raw ** asterisks', () => {
    const md = [
      '11월 한국은 **반도체 수출(629억 8,000만 달러, 전체의 51.8%)**이 급증하며 **무역흑자 486억 1,000만 달러**를 쌓았다.',
      '10월 두 나라 격차는 **28.24포인트(1994년 집계 이후 최대)**로 벌어졌고, **51.8%**가 반도체다.',
      '코드 안의 `**원본유지**`는 그대로 둔다.',
    ].join('\n\n');

    const { html } = renderSafeMarkdown(md);
    expect(html).toContain('<strong>반도체 수출(629억 8,000만 달러, 전체의 51.8%)</strong>이');
    expect(html).toContain('<strong>무역흑자 486억 1,000만 달러</strong>를');
    expect(html).toContain('<strong>28.24포인트(1994년 집계 이후 최대)</strong>로');
    expect(html).toContain('<strong>51.8%</strong>가');
    expect(html).toContain('<code>**원본유지**</code>');

    const htmlWithoutCode = html.replace(/<code>[\s\S]*?<\/code>/g, '');
    expect(htmlWithoutCode).not.toContain('**');
  });

  it('renders ==underline== syntax and nested bold+underline cleanly while stripping unsafe attributes on <u>', () => {
    const md = [
      '==**삼성전기가 창사 이래 처음으로 MLCC 가격 인하 요구를 거절했다**==는 내용이었다.',
      '==범용 제품은 25~30%, AI 서버용 고부가 제품은 10~20%대 가격 인상== 보도도 이어지고 있다.',
      '당분간은 ==**장기공급계약(LTA)**==이 핵심이다. <u onclick="alert(1)">안전밑줄</u>',
      '기준은 2020년=100 이며 `==원본유지==` 는 유지한다.',
    ].join('\n\n');

    const { html } = renderSafeMarkdown(md);
    expect(html).toContain(
      '<u><strong>삼성전기가 창사 이래 처음으로 MLCC 가격 인하 요구를 거절했다</strong></u>는',
    );
    expect(html).toContain(
      '<u>범용 제품은 25~30%, AI 서버용 고부가 제품은 10~20%대 가격 인상</u>',
    );
    expect(html).toContain('<u><strong>장기공급계약(LTA)</strong></u>이');
    expect(html).toContain('<u>안전밑줄</u>');
    expect(html).not.toContain('onclick');
    expect(html).toContain('2020년=100');
    expect(html).toContain('<code>==원본유지==</code>');

    const htmlWithoutCode = html.replace(/<code>[\s\S]*?<\/code>/g, '');
    expect(htmlWithoutCode).not.toContain('==');
    expect(htmlWithoutCode).not.toContain('**');
  });

  it('builds bounded letter-spacing tightening steps for 1~5 char Korean orphan prevention', () => {
    expect(DEFAULT_ORPHAN_OPTIONS.maxOrphanChars).toBe(5);
    const steps = buildLetterSpacingSteps();
    expect(steps[0]).toBe(-0.014);
    expect(steps[steps.length - 1]).toBe(-0.048);
    expect(steps.every((s) => s <= -0.014 && s >= -0.048)).toBe(true);
    expect(buildLetterSpacingSteps({ stepEm: 0.01 })).toEqual([]);
    expect(buildLetterSpacingSteps({ stepEm: Number.NaN })).toEqual([]);
    expect(buildLetterSpacingSteps({ stepEm: -1e-12 })).toEqual([]);
    expect(buildLetterSpacingSteps({ startLetterSpacingEm: Number.NaN })).toEqual([]);
    expect(countOrphanContentChars('다.')).toBe(1);
    expect(countOrphanContentChars('내용이었다.')).toBe(5);
    expect(countOrphanContentChars('찾아봤다.')).toBe(4);
    expect(countOrphanContentChars('.')).toBe(1);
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
            title: '오라클 클라우드 증설 비정규 ID 리맵 테스트',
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

  it('supports minimal macro_shift GLOBAL articles and lightweight briefing_companies tags unioned into company detail', async () => {
    const db = createSeededTestD1();
    try {
      const nowIso = '2026-11-29T00:00:00.000Z';

      // 1. Minimal pure macro essay (0 stocks, empty sourceUrl, empty 3-step summary)
      await db
        .prepare(`
          INSERT INTO briefings (
            id, slug, status, title, sector_code, signal_type, market_scope, region_scope,
            source_name, source_url, source_published_at, source_fact_summary,
            surface_news, hidden_mechanism, second_order_impact, counter_scenario,
            non_obvious_score, editor_note, is_pinned, created_by, published_at, created_at, updated_at,
            summary, body_markdown, cover_image_url, thesis_status, confidence_pct,
            bias_note, base_scenario, checkpoints_json, followup_logs_json, research_pack_json
          ) VALUES (
            'brf-macro-direct-01', 'macro-automation-capex-flow', 'published',
            '인구 구조 변화와 자동화 자본재 흐름', 'macro_shift', 'contrarian', 'US_KR', 'GLOBAL',
            '', '', '', '', '', '', '', '경기 침체 시 설비투자 집행이 이연된다.',
            4, '', 0, 'editor', ?, ?, ?,
            '', '## 거시 흐름\n\n종목 태그와 출처 URL 없이도 자유롭게 발행됩니다.', '', 'watching', 65,
            '자동화 낙관 편향 주의', '노동력 부족이 자동화 설비투자를 가속한다.',
            ?, ?, '{}'
          )
        `)
        .bind(
          nowIso,
          nowIso,
          nowIso,
          JSON.stringify([{ label: '제조업 임금 상승률', status: 'ok', note: '추세 지속' }]),
          JSON.stringify([{ date: '2026-11-29', tag: '초기 기록', note: '첫 관찰 시작' }]),
        )
        .run();

      const macroDetail = await fetchPublishedBriefingBySlug(db, 'macro-automation-capex-flow');
      expect(macroDetail).not.toBeNull();
      expect(macroDetail?.marketScope).toBe('GLOBAL');
      expect(macroDetail?.sourceUrl).toBe('');
      expect(macroDetail?.companies).toHaveLength(0);
      expect(macroDetail?.checkpoints).toHaveLength(1);
      expect(macroDetail?.followupLogs).toHaveLength(1);

      // 2. Lightweight briefing_companies tag WITHOUT issue_company_edges MUST appear in fetchListedCompanyDetail union
      await db
        .prepare(`
          INSERT INTO briefings (
            id, slug, status, title, sector_code, signal_type, market_scope, region_scope,
            source_name, source_url, source_published_at, source_fact_summary,
            surface_news, hidden_mechanism, second_order_impact, counter_scenario,
            non_obvious_score, editor_note, is_pinned, created_by, published_at, created_at, updated_at,
            summary, body_markdown, cover_image_url, thesis_status, confidence_pct,
            bias_note, base_scenario, checkpoints_json, followup_logs_json, research_pack_json
          ) VALUES (
            'brf-tag-nvda-01', 'nvda-blackwell-power-density-tag-test', 'published',
            '엔비디아 블랙웰 전력 밀도 종목 태그 테스트', 'semiconductor_ai', 'contrarian', 'US', 'US',
            '', '', '', '', '', '', '', '',
            4, '', 0, 'editor', ?, ?, ?,
            'briefing_companies 조인 테이블만 사용한 종목 태그 테스트 요약.', '## 본문\n\n엔비디아 전력 밀도 분석 본문입니다.', '', 'watching', NULL,
            '', '', '[]', '[]', '{}'
          )
        `)
        .bind(nowIso, nowIso, nowIso)
        .run();

      await db
        .prepare(
          "INSERT INTO briefing_companies (briefing_id, company_id, impact_direction) VALUES ('brf-tag-nvda-01', 'us-nvda', 'benefit')",
        )
        .run();

      const nvdaDetail = await fetchListedCompanyDetail(db, 'US', 'NVDA');
      expect(nvdaDetail).not.toBeNull();
      expect(
        nvdaDetail?.briefingTimeline.some((b) => b.slug === 'nvda-blackwell-power-density-tag-test'),
      ).toBe(true);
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

  it('validates contact emails strictly before allowing mailto links', () => {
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
  });

  it('serves /robots.txt, /sitemap.xml (respecting feature toggles), /rss.xml, and /ads.txt (404 when empty)', async () => {
    const db = createSeededTestD1();
    try {
      // 1. /robots.txt
      const robotsRes = await robotsGet(makeApiContext(db, '/robots.txt'));
      expect(robotsRes.status).toBe(200);
      const robotsText = await robotsRes.text();
      expect(robotsText).not.toContain('/admin/');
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
      await db
        .prepare(
          "UPDATE site_texts SET custom_value = 'true' WHERE key IN ('features.enable_map', 'features.enable_columns_tab')",
        )
        .run();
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

      await db
        .prepare(
          "UPDATE site_texts SET custom_value = 'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0' WHERE key = 'ads.ads_txt'",
        )
        .run();
      const adsFilledRes = await adsTxtGet(makeApiContext(db, '/ads.txt'));
      expect(adsFilledRes.status).toBe(200);
      expect(adsFilledRes.headers.get('content-type')).toContain('text/plain');
      expect(await adsFilledRes.text()).toContain('pub-1234567890123456');
    } finally {
      db.close();
    }
  });
});
