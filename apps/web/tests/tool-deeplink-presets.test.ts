import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEPENDENT_1M_CHECK_GUIDE } from '../src/data/tools/dependent-1m-check-guide.js';
import { PRODUCTIVE_ISA_GUIDE } from '../src/data/tools/productive-isa-guide.js';
import { US_ETF_REAL_COST_GUIDE } from '../src/data/tools/us-etf-real-cost-guide.js';
import { listPublishedScenarios } from '../src/lib/scenarios/catalog.js';
import { getInteractiveHubCard, INTERACTIVE_HUB_CARDS } from '../src/lib/seo/internal-links.js';
import { parseDependent1mCheckQuery } from '../src/lib/tools/dependent-1m-check.js';
import { parseDividendTaxQuery } from '../src/lib/tools/dividend-tax.js';
import { formatKrwKorean } from '../src/lib/tools/format-krw.js';
import { parseProductiveIsaQuery } from '../src/lib/tools/productive-isa.js';
import {
  computeInstantVerdict as computeInstantVerdictReexport,
  getCuratedBriefingHubOrder,
  getToolNextCheckLinks,
  listMappedBriefingHubPresetSlugs,
  parseTaxSavingAccountsPresetQuery,
  parseUsStockTaxPresetQuery,
  resolveBriefingHubDeepLink,
  resolveSocialLandingContext,
  type InstantVerdictTone,
  type SocialLandingToolId,
} from '../src/lib/tools/tool-deeplink-presets.js';
import { computeInstantVerdict } from '../src/lib/tools/tool-instant-verdict.js';
import { parseUsEtfRealCostQuery } from '../src/lib/tools/us-etf-real-cost.js';

describe('tool-deeplink-presets', () => {
  describe('parseUsStockTaxPresetQuery', () => {
    it('returns null when query has no recognized preset params or only scorecard share param', () => {
      expect(parseUsStockTaxPresetQuery(new URLSearchParams())).toBeNull();
      expect(parseUsStockTaxPresetQuery(new URLSearchParams('s=abc123&utm_source=naver'))).toBeNull();
      expect(parseUsStockTaxPresetQuery(new URLSearchParams('gain=-50&mode=evil&tlh=yes'))).toBeNull();
    });

    it('parses simple mode tax scenario params accurately', () => {
      const parsed = parseUsStockTaxPresetQuery(
        new URLSearchParams('gain=3000&loss=250&tlh=1&split=0&gift=1'),
      );
      expect(parsed).toEqual({
        grossGainMan: 3000,
        harvestableLossMan: 250,
        enableTlh: true,
        enableTwoYearSplit: false,
        enableSpouseGift: true,
      });
    });

    it('parses reverse planner dependent 100m preset and clamps bounds safely', () => {
      const parsed = parseUsStockTaxPresetQuery(
        new URLSearchParams('mode=reverse&limit=dependent_100m&intent=loss_offset&realized=150&buy=120.5&cur=80.25'),
      );
      expect(parsed).toEqual({
        mode: 'reverse',
        limitMode: 'dependent_100m',
        reverseIntent: 'loss_offset',
        realizedMan: 150,
        buyPriceUsd: 120.5,
        currentPriceUsd: 80.25,
      });

      const clamped = parseUsStockTaxPresetQuery(
        new URLSearchParams('gain=999999&buy=999999&cur=0'),
      );
      expect(clamped).toEqual({
        grossGainMan: 200_000,
        buyPriceUsd: 100_000,
      });
    });
  });

  describe('parseTaxSavingAccountsPresetQuery', () => {
    it('returns null when empty or unrelated share query', () => {
      expect(parseTaxSavingAccountsPresetQuery(new URLSearchParams())).toBeNull();
      expect(parseTaxSavingAccountsPresetQuery(new URLSearchParams('s=xyz789'))).toBeNull();
      expect(
        parseTaxSavingAccountsPresetQuery(
          new URLSearchParams('preset=crypto&monthly=-10&years=abc&strategy=bad'),
        ),
      ).toBeNull();
    });

    it('parses valid preset params and snaps monthly amount to slider 10-man steps', () => {
      const parsed = parseTaxSavingAccountsPresetQuery(
        new URLSearchParams(
          'preset=us_dividend&bracket=over_55m&monthly=75&years=20&withdraw=pension_55&strategy=combo_optimal',
        ),
      );
      expect(parsed).toEqual({
        presetId: 'us_dividend',
        salaryBracket: 'over_55m',
        monthlyMan: 80,
        horizonYears: 20,
        withdrawalMode: 'pension_55',
        selectedStrategy: 'combo_optimal',
      });

      const clamped = parseTaxSavingAccountsPresetQuery(
        new URLSearchParams('monthly=5&years=99'),
      );
      expect(clamped).toEqual({
        monthlyMan: 10,
        horizonYears: 30,
      });
    });
  });

  describe('resolveBriefingHubDeepLink', () => {
    it('round-trips every mapped briefing deep-link cleanly through its target calculator parser', () => {
      const mappedSlugs = listMappedBriefingHubPresetSlugs();
      expect(mappedSlugs.length).toBeGreaterThanOrEqual(15);

      let mappedCount = 0;
      for (const slug of mappedSlugs) {
        for (const hub of INTERACTIVE_HUB_CARDS) {
          const resolved = resolveBriefingHubDeepLink(slug, hub);
          if (!resolved.presetSummary) {
            expect(resolved.href).toBe(hub.href);
            continue;
          }
          mappedCount += 1;
          expect(resolved.presetSummary).not.toMatch(/[—:·'**]/);

          if (hub.id === 'investor-life') {
            expect(resolved.href).toBe('/investor-life');
            continue;
          }
          expect(resolved.href.startsWith(`${hub.href}?`)).toBe(true);

          const url = new URL(`https://roundfolio.net${resolved.href}`);
          if (hub.id === 'us-stock-tax') {
            expect(parseUsStockTaxPresetQuery(url.searchParams)).not.toBeNull();
          } else if (hub.id === 'tax-saving-accounts') {
            expect(parseTaxSavingAccountsPresetQuery(url.searchParams)).not.toBeNull();
          } else if (hub.id === 'dividend-tax') {
            expect(parseDividendTaxQuery(url.searchParams)).not.toBeNull();
          } else if (hub.id === 'us-etf-real-cost') {
            expect(parseUsEtfRealCostQuery(url.searchParams)).not.toBeNull();
          } else if (hub.id === 'productive-isa') {
            expect(parseProductiveIsaQuery(url.searchParams)).not.toBeNull();
          } else if (hub.id === 'dependent-1m-check') {
            expect(parseDependent1mCheckQuery(url.searchParams)).not.toBeNull();
          }
        }
      }
      expect(mappedCount).toBeGreaterThanOrEqual(24);
    });

    it('routes Page-1 Q1 Wave 1 briefings directly to pre-filled Q1 calculator deep-links', () => {
      expect(getCuratedBriefingHubOrder('korea-listed-us-etf-real-expense-ratio-comparison')).toEqual([
        'us-etf-real-cost',
        'tax-saving-accounts',
      ]);
      expect(getCuratedBriefingHubOrder('productive-finance-isa-vs-brokerage-isa-2027')).toEqual([
        'productive-isa',
        'tax-saving-accounts',
      ]);
      expect(getCuratedBriefingHubOrder('us-stock-dependent-1m-deduction-minor-gift')).toEqual([
        'dependent-1m-check',
        'us-stock-tax',
      ]);
      expect(getCuratedBriefingHubOrder('pension-isa-us-dividend-foreign-tax-credit-2026')).toEqual([
        'tax-saving-accounts',
        'us-etf-real-cost',
        'dividend-tax',
      ]);

      const etfLink = resolveBriefingHubDeepLink(
        'korea-listed-us-etf-real-expense-ratio-comparison',
        getInteractiveHubCard('us-etf-real-cost'),
      );
      expect(etfLink.href).toBe('/tools/us-etf-real-cost?index=sp500&monthly=50&years=15');
      expect(parseUsEtfRealCostQuery(new URL(`https://roundfolio.net${etfLink.href}`).searchParams)).toEqual({
        indexId: 'sp500',
        monthlyMan: 50,
        horizonYears: 15,
      });

      const pisaLink = resolveBriefingHubDeepLink(
        'productive-finance-isa-vs-brokerage-isa-2027',
        getInteractiveHubCard('productive-isa'),
      );
      expect(pisaLink.href).toBe('/tools/productive-isa?age=29&salary=5500&annual=2000&us_pct=60');
      expect(parseProductiveIsaQuery(new URL(`https://roundfolio.net${pisaLink.href}`).searchParams)).toEqual({
        age: 29,
        salaryMan: 5500,
        annualBudgetMan: 2000,
        usEtfSharePct: 60,
      });

      const depLink = resolveBriefingHubDeepLink(
        'us-stock-dependent-1m-deduction-minor-gift',
        getInteractiveHubCard('dependent-1m-check'),
      );
      expect(depLink.href).toBe('/tools/dependent-1m-check?rel=child&child_count=1&gain=180&loss=0&bracket=26.4');
      expect(parseDependent1mCheckQuery(new URL(`https://roundfolio.net${depLink.href}`).searchParams)).toEqual({
        relation: 'child',
        childCount: 1,
        gainMan: 180,
        lossMan: 0,
        marginalRatePct: 26.4,
      });
    });

    it('prioritizes investor-life first for all 4 C-axis briefings with clean canonical href', () => {
      const cAxisSlugs = [
        'korea-household-net-worth-2026-mean-vs-median',
        'korea-retirement-living-cost-354m-pension-gap-2026',
        'national-pension-2026-reform-early-vs-deferred-breakeven',
        'trinity-4-percent-rule-sequence-risk-cash-bucket',
      ];
      const lifeHub = getInteractiveHubCard('investor-life');
      for (const slug of cAxisSlugs) {
        const order = getCuratedBriefingHubOrder(slug);
        expect(order[0], slug).toBe('investor-life');
        expect(order.length).toBe(2);
        const resolved = resolveBriefingHubDeepLink(slug, lifeHub);
        expect(resolved.href).toBe('/investor-life');
        expect(resolved.presetSummary).toBeTruthy();
      }
    });

    it('preserves canonical hub href untouched for unmapped briefings', () => {
      const taxHub = getInteractiveHubCard('us-stock-tax');
      const resolved = resolveBriefingHubDeepLink('semco-apple-mlcc-price-negotiation', taxHub);
      expect(resolved).toEqual({
        href: '/tools/us-stock-tax',
        presetSummary: null,
      });
    });
  });

  describe('resolveSocialLandingContext & getToolNextCheckLinks (6 tax calculators)', () => {
    const ALL_TOOL_IDS: readonly SocialLandingToolId[] = [
      'us-stock-tax',
      'tax-saving-accounts',
      'dividend-tax',
      'us-etf-real-cost',
      'productive-isa',
      'dependent-1m-check',
    ];

    it('returns null on clean direct/organic visits and non-Threads benchmark links', () => {
      for (const toolId of ALL_TOOL_IDS) {
        expect(resolveSocialLandingContext({ toolId, searchParams: new URLSearchParams() })).toBeNull();
        expect(
          resolveSocialLandingContext({
            toolId,
            searchParams: new URLSearchParams('utm_source=google&utm_medium=organic'),
          }),
        ).toBeNull();
        expect(
          resolveSocialLandingContext({
            toolId,
            searchParams: new URLSearchParams('sh=1&g=S&d=100&st=tlh_split'),
            hasActivePreset: false,
            hasSharedBenchmark: true,
          }),
        ).toBeNull();
      }
      // Dividend privacy scorecard URL (`ins` + `ct` + `br` + `sh=1`) must not false-trigger as a preset
      expect(
        resolveSocialLandingContext({
          toolId: 'dividend-tax',
          searchParams: new URLSearchParams('sh=1&ins=employee&ct=1&cl=1&ld=0&tr=194&br=228&hd=0'),
        }),
      ).toBeNull();
    });

    it('detects Threads utm_source variants, Threads referer, and tool-specific preset queries cleanly', () => {
      const threadsPreset = resolveSocialLandingContext({
        toolId: 'us-stock-tax',
        searchParams: new URLSearchParams('utm_source=threads&gain=1000&loss=500&tlh=1'),
      });
      expect(threadsPreset).toMatchObject({
        isThreads: true,
        hasPreset: true,
        matchedByRefererOnly: false,
        leadLabel: '쓰레드 예시',
        resetHref: '/tools/us-stock-tax',
      });
      expect(threadsPreset?.message).toContain('수익 1,000만 원, 손실 500만 원');

      const threadsNetOnly = resolveSocialLandingContext({
        toolId: 'dividend-tax',
        searchParams: new URLSearchParams('utm_source=threads.net'),
      });
      expect(threadsNetOnly).toMatchObject({
        isThreads: true,
        hasPreset: false,
        matchedByRefererOnly: false,
        resetHref: null,
      });

      const threadsComOnly = resolveSocialLandingContext({
        toolId: 'productive-isa',
        searchParams: new URLSearchParams('utm_source=threads.com&age=29&salary=5500'),
      });
      expect(threadsComOnly?.isThreads).toBe(true);
      expect(threadsComOnly?.hasPreset).toBe(true);
      expect(threadsComOnly?.message).toContain('만 29세, 연봉 5,500만 원');
      expect(threadsComOnly?.resetHref).toBe('/tools/productive-isa');

      const refererOnly = resolveSocialLandingContext({
        toolId: 'dependent-1m-check',
        searchParams: new URLSearchParams(),
        referer: 'https://www.threads.net/@someone/post/abc',
      });
      expect(refererOnly).toMatchObject({
        isThreads: true,
        hasPreset: false,
        matchedByRefererOnly: true,
        resetHref: null,
      });

      const sharedPreset = resolveSocialLandingContext({
        toolId: 'us-etf-real-cost',
        searchParams: new URLSearchParams('index=sp500&monthly=50&years=15&sh=1'),
      });
      expect(sharedPreset).toMatchObject({
        isThreads: false,
        hasPreset: true,
        isSharedCondition: true,
        leadLabel: '공유된 조건',
        resetHref: '/tools/us-etf-real-cost',
      });
      expect(sharedPreset?.message).toContain('S&P500, 월 50만 원, 15년');

      const depPreset = resolveSocialLandingContext({
        toolId: 'dependent-1m-check',
        searchParams: new URLSearchParams('rel=child&gain=180'),
      });
      expect(depPreset?.message).toContain('자녀 해외주식 차익 180만 원');
      expect(depPreset?.resetHref).toBe('/tools/dependent-1m-check');
    });

    it('computes exact SSR instantVerdict for Threads live preset and all 6 calculators while returning null on clean visits', async () => {
      const { calculateSimpleUsStockTax } = await import('../src/lib/tools/us-stock-tax.js');
      const { simulateTaxSavingAccounts } = await import('../src/lib/tools/tax-saving-accounts.js');
      const { calculateDividendTax, DIVIDEND_PRESETS } = await import('../src/lib/tools/dividend-tax.js');
      const { calculateUsEtfRealCost } = await import('../src/lib/tools/us-etf-real-cost.js');
      const { calculateProductiveIsa } = await import('../src/lib/tools/productive-isa.js');
      const { calculateDependent1mCheck } = await import('../src/lib/tools/dependent-1m-check.js');

      // Real Threads mobile visit with ~180 chars of Meta tracking params
      const liveThreads = resolveSocialLandingContext({
        toolId: 'us-stock-tax',
        searchParams: new URLSearchParams(
          'gain=500&loss=250&tlh=1&split=0&gift=0&logging_media_id=406046955123456&logging_media_author_id=987654321&ranking_info_token=GCA3YjQ2NmQ4YWZkMTIzNDU2Nzg5MA',
        ),
        referer: 'https://l.threads.com/',
      });
      const exactUs = calculateSimpleUsStockTax({
        grossGainKrw: 5_000_000,
        harvestableLossKrw: 2_500_000,
        enableTlh: true,
        enableTwoYearSplit: false,
        enableSpouseGift: false,
      });
      expect(exactUs.finalOptimizedTaxKrw).toBe(0);
      expect(exactUs.taxSavedKrw).toBe(550_000);
      expect(liveThreads).toMatchObject({
        isThreads: true,
        hasPreset: true,
        leadLabel: '쓰레드 예시',
        instantVerdict: '예상 양도세 0원 · 55만 원 절세',
        instantVerdictTone: 'benefit',
      });

      // No-strategy taxable case and bare Threads visit with only Meta tracking junk
      const noStrategy = resolveSocialLandingContext({
        toolId: 'us-stock-tax',
        searchParams: new URLSearchParams('gain=1000&loss=0'),
      });
      expect(noStrategy?.instantVerdict).toBe('예상 양도세 165만 원');
      expect(noStrategy?.instantVerdictTone).toBe('default');

      const threadsMetaOnly = resolveSocialLandingContext({
        toolId: 'us-stock-tax',
        searchParams: new URLSearchParams('logging_media_id=406046955&ranking_info_token=GCA123&xmt=AQF'),
        referer: 'https://l.threads.com/',
      });
      expect(threadsMetaOnly).toMatchObject({
        isThreads: true,
        hasPreset: false,
        matchedByRefererOnly: true,
        instantVerdict: null,
      });

      // Clean visit with only Meta tracking params (no Threads referer, no preset) returns null
      expect(
        resolveSocialLandingContext({
          toolId: 'us-stock-tax',
          searchParams: new URLSearchParams('logging_media_id=406&fbclid=abc&xmt=1'),
        }),
      ).toBeNull();

      // Remaining 5 calculators: exact formula parity
      const accCtx = resolveSocialLandingContext({
        toolId: 'tax-saving-accounts',
        searchParams: new URLSearchParams('preset=sp500&monthly=50&years=15&strategy=combo_optimal'),
      });
      const accRes = simulateTaxSavingAccounts({
        salaryBracket: 'under_50m',
        monthlyContributionKrw: 500_000,
        horizonYears: 15,
        annualPriceReturnPct: 7.5,
        annualDividendYieldPct: 1.3,
        withdrawalMode: 'pension_55',
        reinvestTaxCredit: true,
        enableIsaToPensionTransfer: true,
        selectedStrategy: 'combo_optimal',
      });
      expect(accRes.selectedResult.vsDirectAdvantageKrw).toBeGreaterThan(0);
      expect(accCtx?.instantVerdict).toContain('연금·ISA 절세 조합 · 직투 대비 +');
      expect(accCtx?.instantVerdictTone).toBe('benefit');

      const divCtx = resolveSocialLandingContext({
        toolId: 'dividend-tax',
        searchParams: new URLSearchParams('kr=600&us=1600&int=0&other=0&ins=dependent'),
      });
      const divRes = calculateDividendTax({
        ...DIVIDEND_PRESETS[2]!.input,
        krDividendKrw: 6_000_000,
        usDividendKrw: 16_000_000,
        interestKrw: 0,
        otherTaxableIncomeKrw: 0,
        nhisStatus: 'dependent',
      });
      expect(divRes.nhisImpact.losesDependentStatus).toBe(true);
      expect(divCtx?.instantVerdict).toContain('피부양자 탈락 위험');
      expect(divCtx?.instantVerdictTone).toBe('pressure');

      const etfCtx = resolveSocialLandingContext({
        toolId: 'us-etf-real-cost',
        searchParams: new URLSearchParams('index=sp500&monthly=50&years=15'),
      });
      const etfRes = calculateUsEtfRealCost({
        indexId: 'sp500',
        monthlyMan: 50,
        horizonYears: 15,
        salaryBracket: 'under_50m',
      });
      expect(etfCtx?.instantVerdict).toContain(etfRes.selectedRow.name);
      expect(etfCtx?.instantVerdict).toContain(`${etfRes.selectedRow.realCostPct.toFixed(3)}%`);

      const pisaCtx = resolveSocialLandingContext({
        toolId: 'productive-isa',
        searchParams: new URLSearchParams('age=29&salary=5500&annual=2000&us_pct=60'),
      });
      const pisaRes = calculateProductiveIsa({
        age: 29,
        salaryMan: 5_500,
        militaryYears: 0,
        finTaxSubject: false,
        annualBudgetMan: 2_000,
        usEtfSharePct: 60,
        dividendYieldPct: 4.5,
        years: 5,
      });
      expect(pisaCtx?.instantVerdict).toContain(pisaRes.eligibility.tierLabel);

      const depCtx = resolveSocialLandingContext({
        toolId: 'dependent-1m-check',
        searchParams: new URLSearchParams('rel=child&child_count=1&gain=180&loss=0&bracket=26.4'),
      });
      const depRes = calculateDependent1mCheck({
        relation: 'child',
        childCount: 1,
        gainMan: 180,
        lossMan: 0,
        dividendMan: 0,
        otherIncomeMan: 0,
        marginalRatePct: 26.4,
        medicalMan: 0,
        tuitionMan: 0,
      });
      expect(depRes.isDisqualified).toBe(true);
      expect(depCtx?.instantVerdict).toContain('기본공제 탈락');
      expect(depCtx?.instantVerdictTone).toBe('pressure');
    });

    it('provides 2 distinct canonical next-tax-check links for every calculator with clean Korean labels', () => {
      for (const toolId of ALL_TOOL_IDS) {
        const links = getToolNextCheckLinks(toolId);
        expect(links).toHaveLength(2);
        const ids = links.map((l) => l.id);
        expect(new Set(ids).size).toBe(2);
        expect(ids).not.toContain(toolId);
        for (const link of links) {
          expect(link.href).toBe(`/tools/${link.id}`);
          expect(link.label).not.toMatch(/[—:·'‘’]|\*\*|==/);
        }
      }
      expect(getToolNextCheckLinks('us-stock-tax').map((l) => l.id)).toEqual([
        'dependent-1m-check',
        'tax-saving-accounts',
      ]);
      expect(getToolNextCheckLinks('dividend-tax').map((l) => l.id)).toEqual([
        'tax-saving-accounts',
        'productive-isa',
      ]);
    });

    it('wires pure-SSR ToolSocialLandingBanner across all 6 /tools/*.astro pages with clean OG metadata and zero prohibited UI classes', () => {
      const webRoot = path.resolve(import.meta.dirname, '..');
      const bannerSrc = fs.readFileSync(
        path.join(webRoot, 'src/components/tools/ToolSocialLandingBanner.astro'),
        'utf-8',
      );
      expect(bannerSrc).toContain('data-testid="tool-social-landing-banner"');
      expect(bannerSrc).toContain('data-testid="tool-social-landing-verdict"');
      expect(bannerSrc).toContain('data-testid="tool-next-tax-checks"');
      expect(bannerSrc).toContain('기본값 초기화');
      expect(bannerSrc).toContain('다음 절세 체크');
      expect(bannerSrc).not.toContain('<script');
      expect(bannerSrc).not.toContain('backdrop-blur');
      expect(bannerSrc).not.toContain('rounded-2xl');
      expect(bannerSrc).not.toMatch(/border-l-\[3px\]|border-l-4/);

      const presetsSrc = fs.readFileSync(
        path.join(webRoot, 'src/lib/tools/tool-deeplink-presets.ts'),
        'utf-8',
      );
      expect(presetsSrc.split(/\r?\n/).length).toBeLessThanOrEqual(620);

      const verdictSrc = fs.readFileSync(
        path.join(webRoot, 'src/lib/tools/tool-instant-verdict.ts'),
        'utf-8',
      );
      expect(verdictSrc.split(/\r?\n/).length).toBeLessThanOrEqual(350);
      expect(computeInstantVerdictReexport).toBe(computeInstantVerdict);

      // Verify ZERO client bundles or React islands import tool-instant-verdict.ts (0 KB Client JS)
      const collectTsxFiles = (dir: string): string[] => {
        const out: string[] = [];
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) out.push(...collectTsxFiles(full));
          else if (/\.(?:tsx|ts|mjs|js)$/.test(entry.name)) out.push(full);
        }
        return out;
      };
      const clientScanFiles = [
        ...collectTsxFiles(path.join(webRoot, 'src/components')),
        path.join(webRoot, 'src/lib/tools/q1-progressive-client.ts'),
        path.join(webRoot, 'src/lib/tools/q1-share-dom.ts'),
        path.join(webRoot, 'src/lib/tools/quick-share-runner.ts'),
        path.join(webRoot, 'src/lib/tools/share-card-canvas.ts'),
        path.join(webRoot, 'src/lib/tools/url-state.ts'),
      ];
      for (const file of clientScanFiles) {
        const src = fs.readFileSync(file, 'utf-8');
        expect(src, `${path.relative(webRoot, file)} must not import tool-instant-verdict`).not.toContain(
          'tool-instant-verdict',
        );
      }

      const astroCfg = fs.readFileSync(path.join(webRoot, 'astro.config.mjs'), 'utf-8');
      expect(astroCfg).toContain('/src/components/tools/ToolSocialLandingBanner.astro');

      for (const toolId of ALL_TOOL_IDS) {
        const pageSrc = fs.readFileSync(path.join(webRoot, `src/pages/tools/${toolId}.astro`), 'utf-8');
        expect(pageSrc.split(/\r?\n/).length, `${toolId}.astro line cap`).toBeLessThan(700);
        expect(pageSrc).toContain('ToolSocialLandingBanner');
        expect(pageSrc).toContain('resolveSocialLandingContext');
        expect(pageSrc).toContain('placement="top"');
        expect(pageSrc).toContain(`placement="next" toolId="${toolId}"`);
        expect(pageSrc).not.toContain('backdrop-blur');
        expect(pageSrc).not.toContain('rounded-2xl');
        expect(pageSrc).not.toMatch(/border-l-\[3px\]|border-l-4/);
      }

      // Verify Q1 guide SEO/OG titles & descriptions stay free of decorative punctuation
      for (const guide of [US_ETF_REAL_COST_GUIDE, PRODUCTIVE_ISA_GUIDE, DEPENDENT_1M_CHECK_GUIDE]) {
        expect(guide.seoTitle).not.toMatch(/[—:·'‘’]|\*\*|==/);
        expect(guide.seoDescription).not.toMatch(/[—:·'‘’]|\*\*|==/);
      }
    });

    it('produces verified SSR instantVerdict for all 20 programmatic scenarios including all Cycle 6 and Cycle 8 deep links', async () => {
      const { calculateDividendTax } = await import('../src/lib/tools/dividend-tax.js');
      const { simulateTaxSavingAccounts } = await import('../src/lib/tools/tax-saving-accounts.js');
      const scenarios = listPublishedScenarios();
      expect(scenarios).toHaveLength(20);

      const allowedTones: readonly InstantVerdictTone[] = ['benefit', 'pressure', 'default'];
      for (const s of scenarios) {
        const url = new URL(s.calculatorHref, 'https://roundfolio.net');
        const toolId = url.pathname.replace(/^\/tools\//, '') as SocialLandingToolId;
        expect(ALL_TOOL_IDS, s.slug).toContain(toolId);

        const direct = computeInstantVerdict(toolId, url.searchParams);
        const landing = resolveSocialLandingContext({ toolId, searchParams: url.searchParams });
        expect(direct, `${s.slug} direct verdict`).not.toBeNull();
        expect(direct!.text.trim().length, `${s.slug} non-empty verdict`).toBeGreaterThan(0);
        expect(landing?.instantVerdict, `${s.slug} landing verdict`).toBe(direct!.text);
        expect(landing?.instantVerdictTone, `${s.slug} tone`).toBe(direct!.tone);
        expect(allowedTones).toContain(direct!.tone);
        expect(direct!.text).not.toMatch(/[—:'‘’]|\*\*|==|촉발|역설적|공식이 깨졌다|신호탄/);
      }

      // Cycle 6 Scenario 13: tax-saving-pension-600-irp-300-refund
      const s13Url = new URL(
        scenarios.find((s) => s.slug === 'tax-saving-pension-600-irp-300-refund')!.calculatorHref,
        'https://roundfolio.net',
      );
      const s13Sim = simulateTaxSavingAccounts({
        salaryBracket: 'band_50m_55m',
        monthlyContributionKrw: 800_000,
        horizonYears: 15,
        annualPriceReturnPct: 7.5,
        annualDividendYieldPct: 1.3,
        withdrawalMode: 'pension_55',
        reinvestTaxCredit: true,
        enableIsaToPensionTransfer: true,
        selectedStrategy: 'pension_only',
      });
      const s13Verdict = computeInstantVerdict('tax-saving-accounts', s13Url.searchParams);
      expect(s13Verdict).toEqual({
        text: `연금저축·IRP 집중 · 직투 대비 +${formatKrwKorean(s13Sim.selectedResult.vsDirectAdvantageKrw)} (세후 ${formatKrwKorean(s13Sim.selectedResult.netAfterTaxKrw)})`,
        tone: 'benefit',
      });

      // Cycle 6 Scenario 14: tax-saving-isa-maturity-300m-transfer
      const s14Url = new URL(
        scenarios.find((s) => s.slug === 'tax-saving-isa-maturity-300m-transfer')!.calculatorHref,
        'https://roundfolio.net',
      );
      const s14Sim = simulateTaxSavingAccounts({
        salaryBracket: 'over_55m',
        monthlyContributionKrw: 1_500_000,
        horizonYears: 15,
        annualPriceReturnPct: 7.5,
        annualDividendYieldPct: 1.3,
        withdrawalMode: 'pension_55',
        reinvestTaxCredit: true,
        enableIsaToPensionTransfer: true,
        selectedStrategy: 'combo_optimal',
      });
      const s14Verdict = computeInstantVerdict('tax-saving-accounts', s14Url.searchParams);
      expect(s14Verdict).toEqual({
        text: `연금·ISA 절세 조합 · 직투 대비 +${formatKrwKorean(s14Sim.selectedResult.vsDirectAdvantageKrw)} (세후 ${formatKrwKorean(s14Sim.selectedResult.netAfterTaxKrw)})`,
        tone: 'benefit',
      });

      // Cycle 6 Scenario 15: us-stock-tax-loss-harvesting-rebuy
      const s15Url = new URL(
        scenarios.find((s) => s.slug === 'us-stock-tax-loss-harvesting-rebuy')!.calculatorHref,
        'https://roundfolio.net',
      );
      expect(computeInstantVerdict('us-stock-tax', s15Url.searchParams)).toEqual({
        text: '예상 양도세 0원 · 55만 원 절세',
        tone: 'benefit',
      });

      // Cycle 6 Scenario 16: us-stock-tax-spouse-gift-30m
      const s16Url = new URL(
        scenarios.find((s) => s.slug === 'us-stock-tax-spouse-gift-30m')!.calculatorHref,
        'https://roundfolio.net',
      );
      expect(computeInstantVerdict('us-stock-tax', s16Url.searchParams)).toEqual({
        text: '예상 양도세 0원 · 605만 원 절세 (증여 1년 보유)',
        tone: 'benefit',
      });

      // Cycle 8 Scenario 17: us-stock-tax-may-filing-20m
      const s17Url = new URL(
        scenarios.find((s) => s.slug === 'us-stock-tax-may-filing-20m')!.calculatorHref,
        'https://roundfolio.net',
      );
      expect(computeInstantVerdict('us-stock-tax', s17Url.searchParams)).toEqual({
        text: '예상 양도세 385만 원',
        tone: 'default',
      });

      // Cycle 8 Scenario 18: tax-saving-salary-80m-combo
      const s18Url = new URL(
        scenarios.find((s) => s.slug === 'tax-saving-salary-80m-combo')!.calculatorHref,
        'https://roundfolio.net',
      );
      expect(computeInstantVerdict('tax-saving-accounts', s18Url.searchParams)).toEqual({
        text: `연금·ISA 절세 조합 · 직투 대비 +${formatKrwKorean(s14Sim.selectedResult.vsDirectAdvantageKrw)} (세후 ${formatKrwKorean(s14Sim.selectedResult.netAfterTaxKrw)})`,
        tone: 'benefit',
      });

      // Cycle 8 Scenario 19: dependent-1m-parents-senior-cliff
      const s19Url = new URL(
        scenarios.find((s) => s.slug === 'dependent-1m-parents-senior-cliff')!.calculatorHref,
        'https://roundfolio.net',
      );
      expect(computeInstantVerdict('dependent-1m-check', s19Url.searchParams)).toEqual({
        text: '기본공제 탈락 · 추가 세부담 40만 원 (손실 60만 원 상계 시 유지)',
        tone: 'pressure',
      });

      // Cycle 8 Scenario 20: dividend-tax-25m-isa-split
      const s20Url = new URL(
        scenarios.find((s) => s.slug === 'dividend-tax-25m-isa-split')!.calculatorHref,
        'https://roundfolio.net',
      );
      const s20Res = calculateDividendTax({
        krDividendKrw: 12_000_000,
        usDividendKrw: 13_000_000,
        interestKrw: 0,
        krDividendIsGrossUpEligible: true,
        otherTaxableIncomeKrw: 54_000_000,
        nhisStatus: 'employee',
        otherNonSalaryIncomeKrw: 0,
        highPropertyDependent: false,
      });
      expect(computeInstantVerdict('dividend-tax', s20Url.searchParams)).toEqual({
        text: `세후 월 ${formatKrwKorean(s20Res.monthlyNetAfterAllKrw)} · 종합과세 대상 (추가 연 ${formatKrwKorean(s20Res.additionalTotalTaxKrw + s20Res.nhisImpact.annualTotalNhisKrw)})`,
        tone: 'pressure',
      });
    });

    it('covers boundary conditions and Week 4/5 Threads deep links across all 6 calculators', async () => {
      const { calculateDividendTax, DIVIDEND_PRESETS } = await import('../src/lib/tools/dividend-tax.js');
      const { calculateUsEtfRealCost } = await import('../src/lib/tools/us-etf-real-cost.js');
      const { calculateProductiveIsa } = await import('../src/lib/tools/productive-isa.js');

      // 1. us-stock-tax: tax-free band, precision null, and reverse planner scenarios
      expect(computeInstantVerdict('us-stock-tax', new URLSearchParams('gain=200&loss=0'))).toEqual({
        text: '예상 양도세 0원 · 비과세 구간',
        tone: 'benefit',
      });
      expect(computeInstantVerdict('us-stock-tax', new URLSearchParams('mode=precision'))).toBeNull();
      expect(
        computeInstantVerdict('us-stock-tax', new URLSearchParams('mode=reverse&limit=dependent_100m&intent=profit_cap&realized=0')),
      ).toEqual({ text: '부양가족 100만 원 한도 기준', tone: 'default' });
      expect(
        computeInstantVerdict('us-stock-tax', new URLSearchParams('mode=reverse&limit=basic_250m&realized=0&buy=100&cur=150')),
      ).toEqual({ text: '비과세 최대 35주', tone: 'benefit' });
      expect(
        computeInstantVerdict('us-stock-tax', new URLSearchParams('mode=reverse&limit=dependent_100m&realized=150&buy=120.5&cur=80.25')),
      ).toEqual({ text: '손절 필요 9주 · 50만 원 초과', tone: 'pressure' });
      expect(
        computeInstantVerdict('us-stock-tax', new URLSearchParams('mode=reverse&limit=basic_250m&realized=300&buy=100&cur=150')),
      ).toEqual({ text: '연 250만 비과세 50만 원 초과 · 손실 상계 필요', tone: 'pressure' });
      expect(
        computeInstantVerdict('us-stock-tax', new URLSearchParams('mode=reverse&limit=basic_250m&realized=100&buy=100&cur=70')),
      ).toEqual({ text: '연 250만 비과세 여유 150만 원 · 손절 불필요', tone: 'benefit' });

      // 2. tax-saving-accounts: direct_only & early_cancel penalty
      const directVerdict = computeInstantVerdict(
        'tax-saving-accounts',
        new URLSearchParams('preset=sp500&monthly=80&years=15&strategy=direct_only'),
      );
      expect(directVerdict?.tone).toBe('default');
      expect(directVerdict?.text).toContain('미국 직투 단독 · 세후');
      expect(directVerdict?.text).toContain('절세 조합 +');

      const earlyCancel = computeInstantVerdict(
        'tax-saving-accounts',
        new URLSearchParams('preset=sp500&bracket=over_55m&monthly=80&years=15&strategy=pension_only&withdraw=early_cancel'),
      );
      expect(earlyCancel?.text).toContain('중도해지');

      // 3. dividend-tax: under 2,000만 safe, 1,200만 dependent cliff, high-property hp=1, local, Week 4 employee > 2,000만, privacy share null
      expect(
        computeInstantVerdict('dividend-tax', new URLSearchParams('kr=600&us=600&int=0&other=2800&ins=employee')),
      ).toMatchObject({ tone: 'benefit' });
      expect(
        computeInstantVerdict('dividend-tax', new URLSearchParams('kr=600&us=600&int=0&other=0&ins=dependent')),
      ).toMatchObject({ text: expect.stringContaining('고재산 피부양자 1,000만 초과'), tone: 'default' });
      expect(
        computeInstantVerdict('dividend-tax', new URLSearchParams('kr=600&us=600&int=0&other=0&ins=dependent&hp=1')),
      ).toMatchObject({ text: expect.stringContaining('피부양자 탈락 위험'), tone: 'pressure' });
      expect(
        computeInstantVerdict('dividend-tax', new URLSearchParams('kr=600&us=600&int=0&other=0&ins=local')),
      ).toMatchObject({ text: expect.stringContaining('건보 연'), tone: 'pressure' });

      const w4DivParams = new URLSearchParams('kr=800&us=1000&int=400&other=5400&ins=employee&utm_source=threads&utm_medium=social');
      const w4DivRes = calculateDividendTax({
        ...DIVIDEND_PRESETS[2]!.input,
        krDividendKrw: 8_000_000,
        usDividendKrw: 10_000_000,
        interestKrw: 4_000_000,
        otherTaxableIncomeKrw: 54_000_000,
        nhisStatus: 'employee',
      });
      const w4DivCtx = resolveSocialLandingContext({ toolId: 'dividend-tax', searchParams: w4DivParams });
      expect(w4DivCtx?.isThreads).toBe(true);
      expect(w4DivCtx?.instantVerdictTone).toBe('pressure');
      expect(w4DivCtx?.instantVerdict).toBe(
        `세후 월 ${formatKrwKorean(w4DivRes.monthlyNetAfterAllKrw)} · 종합과세 대상 (추가 연 ${formatKrwKorean(w4DivRes.additionalTotalTaxKrw + w4DivRes.nhisImpact.annualTotalNhisKrw)})`,
      );
      expect(
        computeInstantVerdict('dividend-tax', new URLSearchParams('sh=1&ins=employee&ct=1&cl=1&ld=0&tr=194&br=228&hd=0')),
      ).toBeNull();

      // 4. us-etf-real-cost: S&P500 vs NASDAQ100 vs US Dividend + explicit provider
      const nqRes = calculateUsEtfRealCost({ indexId: 'nasdaq100', monthlyMan: 50, horizonYears: 15, salaryBracket: 'under_50m' });
      expect(computeInstantVerdict('us-etf-real-cost', new URLSearchParams('index=nasdaq100&monthly=50&years=15'))).toEqual({
        text: `${nqRes.selectedRow.name} 실부담 ${nqRes.selectedRow.realCostPct.toFixed(3)}% · 절세계좌 +${formatKrwKorean(nqRes.accountAdvantageKrw)}`,
        tone: 'benefit',
      });
      expect(
        computeInstantVerdict('us-etf-real-cost', new URLSearchParams('index=sp500&provider=sol&monthly=50&years=15'))?.text,
      ).toContain('SOL 미국S&P500 실부담 0.141%');

      // 5. productive-isa: youth, national_growth (general), 100% US ETF, and ineligible fin_tax=1
      const genIsa = calculateProductiveIsa({ age: 38, salaryMan: 7_000, annualBudgetMan: 2_000, usEtfSharePct: 80 });
      expect(
        computeInstantVerdict('productive-isa', new URLSearchParams('age=38&salary=7000&annual=2000&us_pct=80'))?.text,
      ).toContain(genIsa.eligibility.tierLabel);
      expect(
        computeInstantVerdict('productive-isa', new URLSearchParams('age=38&salary=7000&annual=2000&us_pct=100')),
      ).toEqual({ text: '국민성장형 생산적금융 ISA · 미국 ETF 100%는 기존 ISA 유지', tone: 'default' });
      expect(computeInstantVerdict('productive-isa', new URLSearchParams('fin_tax=1'))).toEqual({
        text: '가입 제한 (금융소득종합과세) · 연금저축·일반계좌 검토',
        tone: 'pressure',
      });

      // 6. dependent-1m-check: over 100만 (Week 4 spouse + non-stock unfixable) and under/exact 100만
      const w4Dep = resolveSocialLandingContext({
        toolId: 'dependent-1m-check',
        searchParams: new URLSearchParams('rel=spouse&gain=150&loss=0&bracket=26.4&utm_source=threads&utm_medium=social'),
      });
      expect(w4Dep).toMatchObject({
        isThreads: true,
        instantVerdict: '기본공제 탈락 · 추가 세부담 40만 원 (손실 50만 원 상계 시 유지)',
        instantVerdictTone: 'pressure',
      });
      expect(
        computeInstantVerdict('dependent-1m-check', new URLSearchParams('rel=parent&gain=0&other=150&bracket=26.4')),
      ).toEqual({ text: '기본공제 탈락 · 추가 세부담 40만 원 (손익통산 복구 불가)', tone: 'pressure' });
      expect(
        computeInstantVerdict('dependent-1m-check', new URLSearchParams('rel=spouse&gain=80&loss=0&div=800&bracket=26.4')),
      ).toEqual({ text: '기본공제 유지 · 100만 한도 여유 20만 원', tone: 'benefit' });
      expect(
        computeInstantVerdict('dependent-1m-check', new URLSearchParams('rel=child&gain=100&loss=0&bracket=26.4')),
      ).toEqual({ text: '기본공제 유지 · 100만 원 한도 도달 (추가 여유 0원)', tone: 'benefit' });
    });
  });
});

