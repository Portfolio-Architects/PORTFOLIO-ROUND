import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  formatCompanyTickerBadge,
  formatListedMarketLabel,
  IngestCompanyItemSchema,
  isAdEnabled,
  isAdReviewScriptEnabled,
  isFeatureEnabled,
  isValidGa4MeasurementId,
  ListedStockEntitySchema,
  resolveSiteTexts,
} from '@second-order/shared';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  clipSearchQuery,
  loadSiteContext,
  sanitizeVerificationToken,
  setNoStoreHeaders,
  setPublicCacheHeaders,
} from '../src/lib/db.js';
import { resolveInvestorLifeHospitality } from '../src/lib/investor-life/red-day-hospitality.js';
import type { MarketPulseItem } from '../src/lib/market-pulse.js';
import {
  buildItemTooltip,
  directionKoLabel,
  directionTextClass,
  splitMarketPulseItems,
} from '../src/lib/market-pulse-client.js';

const WEB_SRC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

describe('Layout site_texts loader, sector overrides & cache headers (Task 9)', () => {
  it('loads D1 overrides over defaults and falls back safely when cleared to null', async () => {
    const db = createSeededTestD1();
    try {
      const initial = await loadSiteContext(db);
      expect(initial.texts['nav.tab_home']).toBe('라운드 홈');
      expect(initial.texts['nav.tab_life']).toBe('투자 인생');
      expect(initial.texts['brand.name']).toBe('라운드');
      expect(initial.texts['brand.subtitle']).toBe('시장 흐름부터 절세까지 한곳에서');
      expect(initial.texts['home.donut_watermark']).toBe('라운드 | 시장 흐름부터 절세까지 한곳에서');
      expect(initial.texts['footer.copyright']).toContain('라운드 (Round)');
      expect(isAdEnabled(initial.texts)).toBe(false);
      expect(isFeatureEnabled(initial.texts, 'features.enable_map')).toBe(false);
      expect(isFeatureEnabled(initial.texts, 'features.enable_company_pages')).toBe(true);
      expect(isFeatureEnabled(initial.texts, 'features.enable_columns_tab')).toBe(false);
      expect(initial.sectors).toHaveLength(9);

      await db
        .prepare("UPDATE site_texts SET custom_value = '밸류체인 관점 허브' WHERE key = 'nav.tab_home'")
        .run();
      await db
        .prepare(
          "INSERT INTO site_texts (key, tab_group, label, default_value, custom_value, value_type) VALUES ('nav.tab_life', 'brand', '투자 인생 탭 이름', '투자 인생', '생애 시뮬', 'text') ON CONFLICT(key) DO UPDATE SET custom_value = excluded.custom_value",
        )
        .run();
      await db.prepare("UPDATE site_texts SET custom_value = 'true' WHERE key = 'ads.enabled'").run();
      await db
        .prepare("UPDATE site_texts SET custom_value = 'true' WHERE key = 'features.enable_map'")
        .run();
      await db
        .prepare("UPDATE site_texts SET custom_value = 'G-NBZVEWQKMW' WHERE key = 'seo.ga4_measurement_id'")
        .run();
      await db
        .prepare("UPDATE sectors SET custom_label = 'AI·HBM 반도체' WHERE code = 'semiconductor_ai'")
        .run();

      const updated = await loadSiteContext(db);
      expect(updated.texts['nav.tab_home']).toBe('밸류체인 관점 허브');
      expect(updated.texts['nav.tab_life']).toBe('생애 시뮬');
      expect(updated.texts['seo.ga4_measurement_id']).toBe('G-NBZVEWQKMW');
      expect(isAdEnabled(updated.texts)).toBe(true);
      expect(isFeatureEnabled(updated.texts, 'features.enable_map')).toBe(true);
      expect(updated.sectors.find((s) => s.code === 'semiconductor_ai')?.displayLabel).toBe('AI·HBM 반도체');

      // Reset to defaults via null
      await db
        .prepare(
          "UPDATE site_texts SET custom_value = NULL WHERE key IN ('nav.tab_home', 'nav.tab_life', 'ads.enabled', 'features.enable_map', 'seo.ga4_measurement_id')",
        )
        .run();
      await db
        .prepare("UPDATE sectors SET custom_label = NULL WHERE code = 'semiconductor_ai'")
        .run();

      const restored = await loadSiteContext(db);
      expect(restored.texts['nav.tab_home']).toBe('라운드 홈');
      expect(restored.texts['nav.tab_life']).toBe('투자 인생');
      expect(restored.texts['seo.ga4_measurement_id']).toBe('');
      expect(isAdEnabled(restored.texts)).toBe(false);
      expect(isFeatureEnabled(restored.texts, 'features.enable_map')).toBe(false);
      expect(restored.sectors.find((s) => s.code === 'semiconductor_ai')?.displayLabel).toBe('반도체·AI');
    } finally {
      db.close();
    }
  });

  it('sets consistent public edge cache headers and private no-store headers', () => {
    const pub = new Headers();
    setPublicCacheHeaders(pub, { browserMaxAge: 0, edgeMaxAge: 300 });
    expect(pub.get('Cache-Control')).toContain('max-age=0, must-revalidate');
    expect(pub.get('Cache-Control')).toContain('s-maxage=300');
    expect(pub.get('CDN-Cache-Control')).toContain('max-age=300');

    const priv = new Headers();
    setNoStoreHeaders(priv);
    expect(priv.get('Cache-Control')).toContain('no-store');
    expect(priv.get('CDN-Cache-Control')).toBe('no-store');
  });

  it('enforces explicit canonicalPath, column JSON-LD/OG parity, accessible search labels, decorative SVG aria-hidden, and modifier-safe smart-back (RSI Cycle 82)', () => {
    const pagesDir = path.join(WEB_SRC_DIR, 'pages');
    const astroPages: string[] = [];
    const walk = (dir: string) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(full);
        else if (ent.name.endsWith('.astro')) astroPages.push(full);
      }
    };
    walk(pagesDir);
    expect(astroPages.length).toBeGreaterThanOrEqual(13);

    for (const pagePath of astroPages) {
      const src = fs.readFileSync(pagePath, 'utf8');
      if (src.includes('<BaseLayout')) {
        expect(src, `${path.relative(WEB_SRC_DIR, pagePath)} must pass canonicalPath`).toMatch(
          /\bcanonicalPath\s*=/,
        );
      }
    }

    const colDetail = fs.readFileSync(path.join(pagesDir, 'columns', '[slug].astro'), 'utf8');
    expect(colDetail).toContain('buildArticleJsonLd');
    expect(colDetail).toContain('ogImage=');
    expect(colDetail).toContain('jsonLd=');

    const colIndex = fs.readFileSync(path.join(pagesDir, 'columns', 'index.astro'), 'utf8');
    expect(colIndex).toContain('for="columns-search-input"');
    expect(colIndex).toContain('id="columns-search-input"');

    const scripts = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'components', 'BaseLayoutClientScripts.astro'),
      'utf8',
    );
    expect(scripts).toContain('e.metaKey || e.ctrlKey');
    expect(scripts).toContain('refUrl.href !== window.location.href');

    for (const rel of [
      path.join('layouts', 'BaseLayout.astro'),
      path.join('pages', 'briefings', '[slug].astro'),
      path.join('pages', 'columns', '[slug].astro'),
      path.join('pages', 'companies', '[market]', '[ticker].astro'),
      path.join('components', 'BriefingTocSidebar.astro'),
    ]) {
      const src = fs.readFileSync(path.join(WEB_SRC_DIR, rel), 'utf8');
      const svgs = src.match(/<svg\b[^>]*>/g) ?? [];
      expect(svgs.length).toBeGreaterThan(0);
      for (const svgTag of svgs) {
        expect(svgTag, `decorative SVG in ${rel} must set aria-hidden="true"`).toContain(
          'aria-hidden="true"',
        );
      }
    }
  });

  it('clips search queries without splitting UTF-16 surrogate pairs, validates verification meta tokens, and hardens hospitality & client inline scripts (RSI Cycle 89)', () => {
    const emojiAtBoundary = `${'a'.repeat(119)}🚀z`;
    const clipped = clipSearchQuery(emojiAtBoundary, 120);
    expect(clipped).toBe('a'.repeat(119));
    expect(clipped.isWellFormed()).toBe(true);
    expect(clipSearchQuery('짧은검색어', 120)).toBe('짧은검색어');
    expect(clipSearchQuery(null, 120)).toBe('');
    expect(clipSearchQuery(123 as unknown as string, 120)).toBe('');

    expect(sanitizeVerificationToken('  abc123_XYZ-token  ')).toBe('abc123_XYZ-token');
    expect(sanitizeVerificationToken('<meta name="naver" content="abc">')).toBe('');
    expect(sanitizeVerificationToken('token with space')).toBe('');
    expect(sanitizeVerificationToken('token\r\nInjected: 1')).toBe('');
    expect(sanitizeVerificationToken('a'.repeat(300))).toBe('');

    const tiedRedDayA = resolveInvestorLifeHospitality({
      items: [
        null as unknown as MarketPulseItem,
        {
          id: 'kospi',
          label: '코스피',
          value: 2400,
          change: -60,
          valueDisplay: '2,400',
          changePct: -2.5,
          changeDisplay: '-2.5%',
          direction: 'down',
          asOf: '2026-12-10',
          source: 'yahoo',
        },
        {
          id: 'sp500',
          label: 'S&P 500',
          value: 5800,
          change: -145,
          valueDisplay: '5,800',
          changePct: -2.5,
          changeDisplay: '-2.5%',
          direction: 'down',
          asOf: '2026-12-10',
          source: 'yahoo',
        },
      ],
      fetchedAt: '2026-12-10T22:00:00Z',
      stale: false,
    });
    expect(tiedRedDayA.isRedDay).toBe(true);
    expect(tiedRedDayA.triggeredIndexId).toBe('sp500');

    const scripts = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'components', 'BaseLayoutClientScripts.astro'),
      'utf8',
    );
    expect(scripts).toContain("btn.setAttribute('aria-pressed'");
    expect(scripts).toContain('window.clearTimeout(focusTimer)');
    expect(scripts).toContain("typeof window.requestAnimationFrame === 'function'");

    const pwaScript = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'components', 'PwaInstallScript.astro'),
      'utf8',
    );
    expect(pwaScript).toContain('var promptResult = promptEvent.prompt();');
    expect(pwaScript).toContain("typeof promptResult.catch === 'function'");

    // RSI Cycle 113: packages/shared nullish guards, lone-surrogate & traversal tvSymbol rejection
    expect(resolveSiteTexts(null as unknown as [])['brand.name']).toBe('라운드');
    expect(resolveSiteTexts([null as unknown as { key: string }])['brand.name']).toBe('라운드');
    expect(isAdEnabled(null as unknown as Record<string, string>)).toBe(false);
    expect(isAdReviewScriptEnabled(null as unknown as Record<string, string>)).toBe(false);
    expect(isFeatureEnabled(null as unknown as Record<string, string>, 'features.enable_map')).toBe(false);
    expect(isValidGa4MeasurementId(123 as unknown as string)).toBe(false);
    expect(formatCompanyTickerBadge(null as unknown as { market: 'US'; ticker: string })).toBe('GLOBAL ');
    expect(formatListedMarketLabel(null as unknown as { market: 'US' })).toBe('해외 상장사');
    expect(
      ListedStockEntitySchema.safeParse({
        entityType: 'listed_stock',
        market: 'US',
        ticker: 'AAPL',
        tvSymbol: 'NASDAQ:.',
        nameKo: '애플',
      }).success,
    ).toBe(false);
    expect(
      IngestCompanyItemSchema.safeParse({
        id: 'cmp-dot',
        entityType: 'listed_stock',
        market: 'US',
        ticker: 'AAPL',
        tvSymbol: 'NASDAQ:..',
        nameKo: '애플',
      }).success,
    ).toBe(false);
  });

  it('aligns 4-tab navigation, wide 1920px shell, and homepage hierarchy with market board first, calculators below, and investor-life fourth', () => {
    const baseLayout = fs.readFileSync(path.join(WEB_SRC_DIR, 'layouts', 'BaseLayout.astro'), 'utf8');
    const navMatch = baseLayout.match(/const navItems = \[([\s\S]*?)\] as const;/);
    expect(navMatch?.[1]).toBeTruthy();
    const navIds = Array.from((navMatch?.[1] ?? '').matchAll(/\{\s*id:\s*'(home|research|tools|life)'/g), (m) => m[1]);
    expect(navIds).toEqual(['home', 'tools', 'research', 'life']);
    expect(baseLayout).toContain('max-w-[1920px]');
    expect(baseLayout).not.toContain('max-w-[1400px]');
    expect(baseLayout).toContain('id="mobile-theme-toggle-btn"');
    expect(baseLayout).toContain('data-theme-toggle');

    const mastheadStart = baseLayout.indexOf('data-site-masthead');
    const mainStart = baseLayout.indexOf('<main');
    const mastheadSection = baseLayout.slice(mastheadStart, mainStart);
    expect(mastheadStart).toBeGreaterThan(-1);
    expect(mastheadSection).toContain('<MarketPulseStrip');
    expect(baseLayout).toContain("import MarketPulseStrip from '../components/MarketPulseStrip.astro';");
    expect(baseLayout).not.toContain('MarketPulseStrip.tsx');
    expect(baseLayout.split('\n').length).toBeLessThanOrEqual(785);

    const footerBlock = baseLayout.slice(baseLayout.indexOf('<footer'));
    const homeFooterIdx = footerBlock.indexOf('href="/"');
    const toolsFooterIdx = footerBlock.indexOf('href="/tools"');
    const researchFooterIdx = footerBlock.indexOf('href="/research"');
    const lifeFooterIdx = footerBlock.indexOf('href="/investor-life"');
    expect(homeFooterIdx).toBeGreaterThan(-1);
    expect(homeFooterIdx).toBeLessThan(toolsFooterIdx);
    expect(toolsFooterIdx).toBeLessThan(researchFooterIdx);
    expect(researchFooterIdx).toBeLessThan(lifeFooterIdx);

    const homePage = fs.readFileSync(path.join(WEB_SRC_DIR, 'pages', 'index.astro'), 'utf8');
    expect(homePage).toContain("const homeSeoTitle = '주식 절세 계산기와 미국 섹터 리서치';");
    expect(homePage).not.toContain('slot="masthead-metrics"');
    const baseLayoutIdx = homePage.indexOf('<BaseLayout');
    const dashboardIdx = homePage.indexOf('<HomeDashboard');
    const toolsSectionIdx = homePage.indexOf('data-testid="home-tools-section"');
    const quickScenariosIdx = homePage.indexOf('data-testid="home-quick-scenarios"');
    const lifeSectionIdx = homePage.indexOf('data-testid="home-investor-life-section"');
    expect(baseLayoutIdx).toBeGreaterThan(-1);
    expect(dashboardIdx).toBeGreaterThan(baseLayoutIdx);
    expect(toolsSectionIdx).toBeGreaterThan(dashboardIdx);
    expect(quickScenariosIdx).toBeGreaterThan(toolsSectionIdx);
    expect(lifeSectionIdx).toBeGreaterThan(quickScenariosIdx);
    expect(homePage.slice(baseLayoutIdx, dashboardIdx)).toContain('initialMarketPulse={initialMarketPulse}');
    expect(homePage.slice(dashboardIdx)).not.toContain('initialMarketPulse=');
    expect(homePage.slice(dashboardIdx)).toContain('initialUsdKrwRate=');
    expect(homePage).toContain('homeCalculators.slice(0, 3)');
    expect(homePage).toContain('homeCalculators.slice(3, 6)');
    expect(homePage).toContain('/tools/us-etf-real-cost');
    expect(homePage).toContain('/tools/productive-isa');
    expect(homePage).toContain('/tools/dependent-1m-check');
    expect(homePage).toContain('/tools/scenarios');

    const homeDashboard = fs.readFileSync(path.join(WEB_SRC_DIR, 'components', 'HomeDashboard.tsx'), 'utf8');
    expect(homeDashboard).not.toContain('<MarketPulseStrip');
    expect(homeDashboard).not.toContain('market-board-mobile-tabs');
    expect(homeDashboard).not.toContain('mobileBoardTab');
    expect(homeDashboard).not.toContain('hidden lg:flex');
    expect(homeDashboard).not.toContain('rounded-2xl');
    expect(homeDashboard).not.toContain('backdrop-blur');
    expect(homeDashboard).toContain('data-testid="home-market-board"');
    expect(homeDashboard).toContain("window.addEventListener('round:market-pulse'");
    expect(homeDashboard).toContain('grid-cols-1');
    expect(homeDashboard).toContain('lg:grid-cols-[minmax(0,41fr)_minmax(0,59fr)]');
    expect(homeDashboard).toContain('2xl:grid-cols-[minmax(620px,41fr)_minmax(0,59fr)]');
    expect(homeDashboard).toContain('border-t border-[var(--border-hairline)]');
    expect(homeDashboard).toContain('lg:border-t-0 lg:border-l');
    const donutIdx = homeDashboard.indexOf('<SignatureDonut');
    const trendIdx = homeDashboard.indexOf('<SectorTrendChart');
    expect(donutIdx).toBeGreaterThan(-1);
    expect(trendIdx).toBeGreaterThan(donutIdx);

    const pulseAstro = fs.readFileSync(path.join(WEB_SRC_DIR, 'components', 'MarketPulseStrip.astro'), 'utf8');
    expect(pulseAstro).toContain('data-testid="market-pulse-strip"');
    expect(pulseAstro).toContain('initMarketPulseStrip()');
    expect(pulseAstro).not.toContain('set:html');
    expect(pulseAstro).not.toContain('rounded-2xl');

    const pulseClient = fs.readFileSync(path.join(WEB_SRC_DIR, 'lib', 'market-pulse-client.ts'), 'utf8');
    expect(pulseClient).not.toContain('innerHTML');
    expect(pulseClient).not.toContain('backdrop-blur');
    expect(directionTextClass('up')).toBe('text-[var(--semantic-pressure)]');
    expect(directionTextClass('down')).toBe('text-[var(--sector-cobalt)]');
    expect(directionTextClass('flat')).toBe('text-[var(--ink-muted)]');
    expect(directionKoLabel('up')).toBe('상승');
    expect(directionKoLabel('down')).toBe('하락');
    expect(directionKoLabel('flat')).toBe('보합');
    const sampleItems: MarketPulseItem[] = [
      {
        id: 'sp500',
        label: 'S&P 500',
        value: 6000,
        change: 30,
        changePct: 0.5,
        valueDisplay: '6,000.00',
        changeDisplay: '+0.50%',
        direction: 'up',
        asOf: '2026-12-25T21:00:00.000Z',
        source: 'yahoo',
      },
      {
        id: 'usdkrw',
        label: '원/달러',
        value: 1445.5,
        change: -2.1,
        changePct: -0.15,
        valueDisplay: '1,445.5',
        changeDisplay: '-0.15%',
        direction: 'down',
        asOf: '2026-12-25T21:00:00.000Z',
        source: 'yahoo',
      },
    ];
    const split = splitMarketPulseItems(sampleItems);
    expect(split.fxItem?.id).toBe('usdkrw');
    expect(split.tickerItems.map((i) => i.id)).toEqual(['sp500']);
    expect(buildItemTooltip(sampleItems[1]!, sampleItems[1]!.asOf, false)).toContain('12.26 06:00 KST 기준 (지연 시세)');
    expect(buildItemTooltip(sampleItems[1]!, sampleItems[1]!.asOf, true)).toContain('최근 저장 시세');
  });

  it('enforces warm-stone 3-tier hairline tokens, continuous 1px grids, and zero rounded-2xl regressions on public reading/navigation surfaces', () => {
    const globalCss = fs.readFileSync(path.join(WEB_SRC_DIR, 'styles', 'global.css'), 'utf8');
    expect(globalCss).toContain('--border-hairline: #d8d3c6;');
    expect(globalCss).toContain('--border-strong: #bbb4a5;');
    expect(globalCss).toContain('--border-ink: #787268;');
    expect(globalCss).toContain('--border-hairline: #2e2b27;');
    expect(globalCss).toContain('--border-strong: #46423c;');
    expect(globalCss).toContain('--border-ink: #6f6960;');
    expect(globalCss).toContain('.round-hairline-grid-2');
    expect(globalCss).toContain('.round-hairline-grid-3');
    expect(globalCss).toContain('.round-hairline-cell');
    expect(globalCss).toMatch(/\.round-anchor-card\s*\{[^}]*border:\s*1px solid var\(--border-strong\);[^}]*border-radius:\s*6px;/s);

    const readingAndNavFiles = [
      path.join('pages', 'index.astro'),
      path.join('pages', 'research.astro'),
      path.join('components', 'ResearchArchive.tsx'),
      path.join('components', 'ResearchArchiveCard.tsx'),
      path.join('components', 'ResearchPerspectivesSection.tsx'),
      path.join('components', 'ResearchCompanyDirectory.tsx'),
      path.join('components', 'BriefingHeaderDeck.astro'),
      path.join('components', 'BriefingTocSidebar.astro'),
      path.join('components', 'BriefingSupplementalSections.astro'),
      path.join('pages', 'briefings', '[slug].astro'),
      path.join('pages', 'tools', 'index.astro'),
      path.join('components', 'tools', 'ToolCompletionStrip.astro'),
      path.join('pages', 'about.astro'),
    ];
    for (const rel of readingAndNavFiles) {
      const src = fs.readFileSync(path.join(WEB_SRC_DIR, rel), 'utf8');
      expect(src, `${rel} must use 1px continuous hairline surfaces instead of rounded-2xl`).not.toContain('rounded-2xl');
    }

    const tocSidebar = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'components', 'BriefingTocSidebar.astro'),
      'utf8',
    );
    expect(tocSidebar).toContain('round-toc-rail');
    expect(tocSidebar).not.toContain('round-anchor-card');
  });
});
