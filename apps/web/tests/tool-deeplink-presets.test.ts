import { describe, expect, it } from 'vitest';
import { getInteractiveHubCard, INTERACTIVE_HUB_CARDS } from '../src/lib/seo/internal-links.js';
import { parseDividendTaxQuery } from '../src/lib/tools/dividend-tax.js';
import {
  getCuratedBriefingHubOrder,
  listMappedBriefingHubPresetSlugs,
  parseTaxSavingAccountsPresetQuery,
  parseUsStockTaxPresetQuery,
  resolveBriefingHubDeepLink,
} from '../src/lib/tools/tool-deeplink-presets.js';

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
          }
        }
      }
      expect(mappedCount).toBeGreaterThanOrEqual(20);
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
