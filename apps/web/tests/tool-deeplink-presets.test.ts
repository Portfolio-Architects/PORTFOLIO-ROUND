import { describe, expect, it } from 'vitest';
import { getInteractiveHubCard, INTERACTIVE_HUB_CARDS } from '../src/lib/seo/internal-links.js';
import { parseDependent1mCheckQuery } from '../src/lib/tools/dependent-1m-check.js';
import { parseDividendTaxQuery } from '../src/lib/tools/dividend-tax.js';
import { parseProductiveIsaQuery } from '../src/lib/tools/productive-isa.js';
import {
  getCuratedBriefingHubOrder,
  listMappedBriefingHubPresetSlugs,
  parseTaxSavingAccountsPresetQuery,
  parseUsStockTaxPresetQuery,
  resolveBriefingHubDeepLink,
} from '../src/lib/tools/tool-deeplink-presets.js';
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
});
