import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DividendTaxCalculator } from '../src/components/tools/DividendTaxCalculator.tsx';
import { TaxSavingAccountsCalculator } from '../src/components/tools/TaxSavingAccountsCalculator.tsx';
import { StrategyGapChart } from '../src/components/tools/TaxSavingStrategyGapChart.tsx';
import { ToolMobileStickyBar } from '../src/components/tools/ToolMobileStickyBar.tsx';
import { TOOL_NUMERIC_INPUT_CLASS, ToolHelpToggleButton } from '../src/components/tools/ToolSharedUi.tsx';
import { UsStockTaxCalculator } from '../src/components/tools/UsStockTaxCalculator.tsx';
import type { ToolRankingSnapshot } from '../src/lib/tools/ranking-stats.js';
import { simulateTaxSavingAccounts } from '../src/lib/tools/tax-saving-accounts.js';

const MOCK_US_RANKING: ToolRankingSnapshot = {
  toolId: 'us-stock-tax',
  requestedBand: 'gain_10m_50m',
  effectiveBand: 'gain_10m_50m',
  mode: 'baseline',
  totalToolSubmissions: 0,
  effectiveSampleCount: 0,
  liveThreshold: 100,
  bandFallbackToAll: false,
  strategies: [
    { strategyCode: 'tlh_split', label: '손익통산 + 분할 익절', sharePct: 48, count: 48 },
    { strategyCode: 'none', label: '전략 미적용', sharePct: 22, count: 22 },
  ],
  efficiencyBuckets: [],
};

describe('Calculators Desktop & Mobile UX Upgrade', () => {
  it('ToolMobileStickyBar renders grade badge or status tone, explicit button type, and zero prohibited styles', () => {
    const withGrade = renderToStaticMarkup(
      React.createElement(ToolMobileStickyBar, {
        label: '예상 양도세',
        value: '165만 원',
        grade: 'D',
        secondaryText: '0원 절감',
      }),
    );

    expect(withGrade).toContain('data-testid="tool-mobile-sticky-bar"');
    expect(withGrade).toContain('data-testid="mobile-sticky-grade"');
    expect(withGrade).toContain('data-grade="D"');
    expect(withGrade).toContain('type="button"');
    expect(withGrade).toContain('min-h-[36px]');
    expect(withGrade).toContain('bottom-[calc(53px+env(safe-area-inset-bottom,0px))]');
    expect(withGrade).toContain('lg:hidden');
    expect(withGrade).not.toContain('backdrop-blur');
    expect(withGrade).not.toContain('shadow-');
    expect(withGrade).not.toContain('rounded-2xl');

    const withToneOnly = renderToStaticMarkup(
      React.createElement(ToolMobileStickyBar, {
        label: '실효 부담',
        value: '18.4%',
        tone: 'pressure',
        secondaryText: '추가 180만 원',
      }),
    );
    expect(withToneOnly).not.toContain('data-testid="mobile-sticky-grade"');
    expect(withToneOnly).toContain('18.4%');
    expect(withToneOnly).toContain('추가 180만 원');
  });

  it('UsStockTaxCalculator uses round-tool-workspace vs sticky round-anchor-card, visible ranking tracks, and mobile sticky bar except in reverse mode', () => {
    const simpleHtml = renderToStaticMarkup(
      React.createElement(UsStockTaxCalculator, {
        initialUsdKrwRate: 1400,
        initialRanking: MOCK_US_RANKING,
        shareUrl: 'https://roundfolio.net/tools/us-stock-tax',
      }),
    );

    expect(simpleHtml).toContain('round-tool-workspace');
    expect(simpleHtml).toContain('id="tool-result-section"');
    expect(simpleHtml).toContain('lg:sticky lg:top-20');
    expect(simpleHtml).toContain('bg-[var(--border-hairline)]');
    expect(simpleHtml).toContain('data-testid="tool-mobile-sticky-bar"');
    expect(simpleHtml).toContain('text-[16px]');
    expect(simpleHtml).not.toContain('backdrop-blur');

    const reverseHtml = renderToStaticMarkup(
      React.createElement(UsStockTaxCalculator, {
        initialUsdKrwRate: 1400,
        initialRanking: MOCK_US_RANKING,
        shareUrl: 'https://roundfolio.net/tools/us-stock-tax',
        isReverseShareLanding: true,
      }),
    );

    expect(reverseHtml).toContain('round-tool-workspace');
    expect(reverseHtml).not.toContain('data-testid="tool-result-panel"');
    expect(reverseHtml).not.toContain('data-testid="tool-mobile-sticky-bar"');
  });

  it('TaxSavingAccountsCalculator and StrategyGapChart apply workspace contrast, sticky result, mobile sticky bar, and scrollable legible chart SVG', () => {
    const html = renderToStaticMarkup(React.createElement(TaxSavingAccountsCalculator));

    expect(html).toContain('round-tool-workspace');
    expect(html).toContain('id="tool-result-section"');
    expect(html).toContain('lg:sticky lg:top-20');
    expect(html).toContain('data-testid="tool-mobile-sticky-bar"');
    expect(html).toContain('overflow-x-auto');
    expect(html).toContain('min-w-[460px] sm:min-w-0');

    const sim = simulateTaxSavingAccounts({
      salaryBracket: 'under_50m',
      monthlyContributionKrw: 1_000_000,
      horizonYears: 15,
      annualPriceReturnPct: 7.5,
      annualDividendYieldPct: 1.3,
      withdrawalMode: 'pension_55',
      reinvestTaxCredit: true,
      enableIsaToPensionTransfer: true,
      selectedStrategy: 'combo_optimal',
    });
    const chartHtml = renderToStaticMarkup(
      React.createElement(StrategyGapChart, {
        strategies: sim.strategies,
        horizonYears: 15,
        selectedStrategy: 'combo_optimal',
      }),
    );
    expect(chartHtml).toContain('font-size="12"');
    expect(chartHtml).toContain('stroke="var(--surface-content)"');
  });

  it('DividendTaxCalculator uses SSR-progressive form in round-tool-workspace, sticky result aside, visible gauge tracks, 16px numeric inputs, and quick share actions', () => {
    const html = renderToStaticMarkup(React.createElement(DividendTaxCalculator));

    expect(html).toContain('round-tool-workspace');
    expect(html).toContain('data-q1-form="1"');
    expect(html).toContain('<aside id="tool-result-section" data-testid="dividend-tax-result"');
    expect(html).toContain('lg:sticky lg:top-20');
    expect(html).toContain('rounded-full bg-[var(--border-hairline)]');
    expect(html).not.toContain('rounded-full bg-[var(--surface-recessed)]');
    expect(html).toContain('text-[16px]');
    expect(html).toContain('data-testid="copy-dividend-summary"');
    expect(html).toContain('data-testid="quick-share-link-btn"');
    expect(html).not.toContain('backdrop-blur');
  });

  it('TOOL_NUMERIC_INPUT_CLASS prevents iOS auto-zoom and ToolHelpToggleButton keeps 40px hit target with compact visual circle', () => {
    expect(TOOL_NUMERIC_INPUT_CLASS).toContain('text-[16px]');
    expect(TOOL_NUMERIC_INPUT_CLASS).toContain('sm:text-sm');

    const helpHtml = renderToStaticMarkup(
      React.createElement(ToolHelpToggleButton, {
        label: '설명 보기',
        open: false,
        onToggle: () => {},
      }),
    );
    expect(helpHtml).toContain('type="button"');
    expect(helpHtml).toContain('h-10 w-10');
    expect(helpHtml).toContain('h-[22px] w-[22px]');
    expect(helpHtml).toContain('>?<');
  });
});
