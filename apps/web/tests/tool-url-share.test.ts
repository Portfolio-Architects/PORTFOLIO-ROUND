import fs from 'node:fs';
import path from 'node:path';
import type { FC, ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import {
  buildTaxSavingAccountsShareUrl,
  buildUsStockTaxShareUrl,
} from '../src/lib/share/share-codec-core.js';
import {
  parseTaxSavingAccountsShare,
  parseUsStockTaxShare,
} from '../src/lib/share/share-og.js';
import {
  buildDependent1mCheckConditionUrl,
  buildDependent1mCheckShareCardPayload,
  buildDependent1mCheckSummary,
  calculateDependent1mCheck,
  parseDependent1mCheckQuery,
} from '../src/lib/tools/dependent-1m-check.js';
import {
  buildDividendTaxShareUrl,
  calculateDividendTax,
  DIVIDEND_PRESETS,
  parseDividendTaxQuery,
  parseDividendTaxShare,
} from '../src/lib/tools/dividend-tax.js';
import {
  buildProductiveIsaConditionUrl,
  buildProductiveIsaShareCardPayload,
  buildProductiveIsaSummary,
  calculateProductiveIsa,
  parseProductiveIsaQuery,
} from '../src/lib/tools/productive-isa.js';
import {
  parseTaxSavingAccountsPresetQuery,
  parseUsStockTaxPresetQuery,
} from '../src/lib/tools/tool-deeplink-presets.js';
import {
  buildDividendTaxConditionSummary,
  buildDividendTaxConditionUrl,
  buildDividendTaxShareCardPayload,
  buildTaxSavingAccountsConditionSummary,
  buildTaxSavingAccountsConditionUrl,
  buildUsStockTaxConditionShareConfig,
  buildUsStockTaxConditionUrl,
} from '../src/lib/tools/url-state.js';
import {
  buildUsEtfRealCostConditionUrl,
  buildUsEtfRealCostShareCardPayload,
  buildUsEtfRealCostSummary,
  calculateUsEtfRealCost,
  parseUsEtfRealCostQuery,
} from '../src/lib/tools/us-etf-real-cost.js';

const ORIGIN = 'https://roundfolio.net';

describe('Condition-preserving URL serialization, restoration & 1-click share payloads (6 calculators)', () => {
  it('round-trips /tools/us-stock-tax condition URL with sh=1 without colliding with scorecard links', () => {
    const urlStr = buildUsStockTaxConditionUrl(ORIGIN, {
      gainMan: 2_400,
      lossMan: 600,
      tlh: true,
      split: true,
      gift: false,
    });
    const url = new URL(urlStr);
    expect(url.pathname).toBe('/tools/us-stock-tax');
    expect(url.searchParams.get('sh')).toBe('1');
    expect(parseUsStockTaxShare(url.searchParams)).toBeNull();
    expect(parseUsStockTaxPresetQuery(url.searchParams)).toEqual({
      grossGainMan: 2_400,
      harvestableLossMan: 600,
      enableTlh: true,
      enableTwoYearSplit: true,
      enableSpouseGift: false,
    });

    // Existing scorecard share link stays 100% intact
    const scorecardUrl = new URL(
      buildUsStockTaxShareUrl(ORIGIN, {
        grade: 'S',
        defenseRatePct: 100,
        strategyCode: 'tlh_split',
        topPercentile: 10,
      }),
    );
    expect(parseUsStockTaxShare(scorecardUrl.searchParams)).not.toBeNull();
    expect(parseUsStockTaxPresetQuery(scorecardUrl.searchParams)).toBeNull();

    const cfg = buildUsStockTaxConditionShareConfig({
      origin: ORIGIN,
      gainMan: 2_400,
      lossMan: 600,
      tlh: true,
      split: true,
      gift: false,
      naiveTaxKrw: 4_730_000,
      finalTaxKrw: 2_860_000,
      taxSavedKrw: 1_870_000,
      defenseRatePct: 40,
      strategyLabel: '손익통산 + 2년 분할',
    });
    expect(cfg.conditionUrl).toBe(urlStr);
    expect(cfg.summaryText).toContain('2,400만 원');
    expect(cfg.summaryText).toContain(urlStr);
  });

  it('round-trips /tools/tax-saving-accounts condition URL with sh=1 without colliding with scorecard links', () => {
    const urlStr = buildTaxSavingAccountsConditionUrl(ORIGIN, {
      preset: 'nasdaq100',
      bracket: 'over_55m',
      monthlyMan: 120,
      years: 20,
      strategy: 'combo_optimal',
      withdraw: 'pension_55',
    });
    const url = new URL(urlStr);
    expect(url.pathname).toBe('/tools/tax-saving-accounts');
    expect(url.searchParams.get('sh')).toBe('1');
    expect(parseTaxSavingAccountsShare(url.searchParams)).toBeNull();
    expect(parseTaxSavingAccountsPresetQuery(url.searchParams)).toEqual({
      presetId: 'nasdaq100',
      salaryBracket: 'over_55m',
      monthlyMan: 120,
      horizonYears: 20,
      selectedStrategy: 'combo_optimal',
      withdrawalMode: 'pension_55',
    });

    // Existing scorecard share link stays 100% intact
    const scorecardUrl = new URL(
      buildTaxSavingAccountsShareUrl(ORIGIN, {
        grade: 'S',
        strategyCode: 'combo_optimal',
        vsDirectPct: 24,
        horizonYears: 15,
        presetId: 'sp500',
        topPercentile: 8,
      }),
    );
    expect(parseTaxSavingAccountsShare(scorecardUrl.searchParams)).not.toBeNull();
    expect(parseTaxSavingAccountsPresetQuery(scorecardUrl.searchParams)).toBeNull();

    const summary = buildTaxSavingAccountsConditionSummary({
      presetLabel: '나스닥100',
      bracketLabel: '5,500만 초과',
      monthlyMan: 120,
      years: 20,
      strategyLabel: '연금·ISA 절세 조합',
      selectedNetKrw: 820_000_000,
      directNetKrw: 700_000_000,
      diffKrw: 120_000_000,
      conditionUrl: urlStr,
    });
    expect(summary).toContain('월 120만 원');
    expect(summary).toContain(urlStr);
  });

  it('round-trips /tools/dividend-tax condition URL + summary + PNG ShareCardPayload', () => {
    const presetInput = DIVIDEND_PRESETS[2]!.input;
    const result = calculateDividendTax(presetInput);
    const urlStr = buildDividendTaxConditionUrl(ORIGIN, presetInput);
    const url = new URL(urlStr);
    expect(url.pathname).toBe('/tools/dividend-tax');
    expect(url.searchParams.get('sh')).toBe('1');
    expect(parseDividendTaxShare(url.searchParams)).toBeNull();
    expect(parseDividendTaxQuery(url.searchParams)).toEqual({
      krDividendKrw: presetInput.krDividendKrw,
      usDividendKrw: presetInput.usDividendKrw,
      interestKrw: presetInput.interestKrw,
      otherTaxableIncomeKrw: presetInput.otherTaxableIncomeKrw,
      nhisStatus: presetInput.nhisStatus,
    });

    // Privacy-safe share link stays 100% intact
    const privacyUrl = new URL(buildDividendTaxShareUrl(ORIGIN, result));
    expect(parseDividendTaxShare(privacyUrl.searchParams)).not.toBeNull();

    const summary = buildDividendTaxConditionSummary(result, urlStr);
    expect(summary).toContain('세후 월 실수령');
    expect(summary).toContain(urlStr);

    const card = buildDividendTaxShareCardPayload(result, urlStr);
    expect(card.toolTitle).toBe('배당소득세 건보료 계산기');
    expect(card.metrics).toHaveLength(3);
    expect(card.shareUrl).toBe(urlStr);
  });

  it('round-trips condition URLs, summaries, and PNG payloads for all 3 new Q1 Wave 1 calculators', () => {
    // 1. us-etf-real-cost
    const etfRes = calculateUsEtfRealCost({
      indexId: 'nasdaq100',
      monthlyMan: 100,
      horizonYears: 20,
      salaryBracket: 'over_55m',
      providerId: 'tiger',
    });
    const etfUrl = new URL(buildUsEtfRealCostConditionUrl(ORIGIN, etfRes.input));
    expect(etfUrl.searchParams.get('sh')).toBe('1');
    expect(parseUsEtfRealCostQuery(etfUrl.searchParams)).toEqual(etfRes.input);
    expect(buildUsEtfRealCostSummary(etfRes, etfUrl.toString())).toContain('TIGER 미국나스닥100');
    expect(buildUsEtfRealCostShareCardPayload(etfRes, etfUrl.toString()).metrics).toHaveLength(3);

    // 2. productive-isa
    const pisaRes = calculateProductiveIsa({
      age: 35,
      salaryMan: 6_500,
      militaryYears: 2,
      finTaxSubject: false,
      annualBudgetMan: 3_000,
      usEtfSharePct: 55,
      dividendYieldPct: 4.5,
      years: 7,
    });
    const pisaUrl = new URL(buildProductiveIsaConditionUrl(ORIGIN, pisaRes.input));
    expect(pisaUrl.searchParams.get('sh')).toBe('1');
    expect(parseProductiveIsaQuery(pisaUrl.searchParams)).toEqual(pisaRes.input);
    expect(buildProductiveIsaSummary(pisaRes, pisaUrl.toString())).toContain('청년형');
    expect(buildProductiveIsaShareCardPayload(pisaRes, pisaUrl.toString()).metrics).toHaveLength(3);

    // 3. dependent-1m-check
    const depRes = calculateDependent1mCheck({
      relation: 'child',
      childCount: 2,
      gainMan: 210,
      lossMan: 30,
      dividendMan: 500,
      otherIncomeMan: 0,
      marginalRatePct: 26.4,
      medicalMan: 120,
      tuitionMan: 600,
    });
    const depUrl = new URL(buildDependent1mCheckConditionUrl(ORIGIN, depRes.input));
    expect(depUrl.searchParams.get('sh')).toBe('1');
    expect(parseDependent1mCheckQuery(depUrl.searchParams)).toEqual(depRes.input);
    expect(buildDependent1mCheckSummary(depRes, depUrl.toString())).toContain('기본공제 탈락');
    expect(buildDependent1mCheckShareCardPayload(depRes, depUrl.toString()).metrics).toHaveLength(3);
  });

  it('ensures existing Astro pages do not discard condition query params when sh=1 is present', () => {
    const pagesDir = path.resolve(import.meta.dirname, '../src/pages/tools');
    const usStockAstro = fs.readFileSync(path.join(pagesDir, 'us-stock-tax.astro'), 'utf-8');
    const accountsAstro = fs.readFileSync(path.join(pagesDir, 'tax-saving-accounts.astro'), 'utf-8');
    const dividendAstro = fs.readFileSync(path.join(pagesDir, 'dividend-tax.astro'), 'utf-8');

    expect(usStockAstro).toContain('hasSharedCondition');
    expect(usStockAstro).not.toMatch(/isExplicitShareParam\s*\?\s*isReverseShareLanding[\s\S]*?:\s*null\s*:\s*parseUsStockTaxPresetQuery/);
    expect(accountsAstro).toContain('hasSharedCondition');
    expect(accountsAstro).not.toContain("initialSharedBenchmark || Astro.url.searchParams.get('sh') === '1'");
    expect(dividendAstro).toContain('hasSharedParams={hasSharedParams}');
  });

  it('supports comma-formatted numeric form GET params and Q1 SSR progressive-enhancement markers', async () => {
    const [{ createElement }, { renderToStaticMarkup }, { UsEtfRealCostCalculator }, { ProductiveIsaCalculator }, { Dependent1mCheckCalculator }, q1Client, urlState] =
      await Promise.all([
        import('react'),
        import('react-dom/server'),
        import('../src/components/tools/UsEtfRealCostCalculator.js'),
        import('../src/components/tools/ProductiveIsaCalculator.js'),
        import('../src/components/tools/Dependent1mCheckCalculator.js'),
        import('../src/lib/tools/q1-progressive-client.js'),
        import('../src/lib/tools/url-state.js'),
      ]);

    expect(urlState.parseBoundedInt('5,000', 0, 30_000)).toBe(5_000);
    expect(urlState.parseBoundedInt('1,200,000', 0, 2_000_000)).toBe(1_200_000);
    expect(urlState.parseBoundedInt('5,00', 0, 30_000)).toBeUndefined();
    expect(urlState.parseBoundedInt('abc', 0, 30_000)).toBeUndefined();

    expect(q1Client.formatRangeTemplate('연 {val}만 원', 2400)).toBe('연 2,400만 원');
    expect(q1Client.formatRangeTemplate('미국 {val}% · 국내 {inv100}%', 60)).toBe('미국 60% · 국내 40%');
    expect(q1Client.formatRangeTemplate('연 {val1}%', 4.5)).toBe('연 4.5%');
    expect(q1Client.parseNumericFieldValue('1,800만', 10, 500)).toBe(500);
    expect(q1Client.parseNumericFieldValue('', 0, 500)).toBe(0);

    const renderQ1 = <P extends Record<string, unknown>>(
      Comp: (props?: P) => ReactElement,
      props: P,
    ) => renderToStaticMarkup(createElement(Comp as FC<P>, props));

    const etfHtml = renderQ1(UsEtfRealCostCalculator, { shareUrl: `${ORIGIN}/tools/us-etf-real-cost` });
    expect(etfHtml).toContain('data-q1-tool-root="us-etf-real-cost"');
    expect(etfHtml).toContain('action="/tools/us-etf-real-cost"');
    expect(etfHtml).toContain('name="monthly"');
    expect(etfHtml).toContain('name="years"');
    expect(etfHtml).toContain('data-q1-share-bar="1"');
    expect(etfHtml).toContain('data-q1-sync="result-aside"');

    const pisaHtml = renderQ1(ProductiveIsaCalculator, { shareUrl: `${ORIGIN}/tools/productive-isa` });
    expect(pisaHtml).toContain('data-q1-tool-root="productive-isa"');
    expect(pisaHtml).toContain('action="/tools/productive-isa"');
    expect(pisaHtml).toContain('name="age"');
    expect(pisaHtml).toContain('name="fin_tax"');
    expect(pisaHtml).toContain('data-q1-share-bar="1"');

    const depHtml = renderQ1(Dependent1mCheckCalculator, { shareUrl: `${ORIGIN}/tools/dependent-1m-check` });
    expect(depHtml).toContain('data-q1-tool-root="dependent-1m-check"');
    expect(depHtml).toContain('action="/tools/dependent-1m-check"');
    expect(depHtml).toContain('name="gain"');
    expect(depHtml).toContain('name="bracket"');
    expect(depHtml).toContain('data-q1-share-bar="1"');

    const pagesDir = path.resolve(import.meta.dirname, '../src/pages/tools');
    for (const file of ['us-etf-real-cost.astro', 'productive-isa.astro', 'dependent-1m-check.astro']) {
      const src = fs.readFileSync(path.join(pagesDir, file), 'utf-8');
      expect(src).toContain('<Q1ProgressiveScript />');
      expect(src).not.toContain('client:load');
    }
  });

  it('formats crisp 2-3 line Threads-ready share summaries without raw markdown and mentions Threads in ToolQuickShareBar hint', async () => {
    const urlState = await import('../src/lib/tools/url-state.js');
    const clean = urlState.buildShareSummary({
      headline: '**해외주식 예상 양도세 165만 원**',
      detail: '==수익 1,000만 원== 기준',
      conditionUrl: `${ORIGIN}/tools/us-stock-tax?gain=1000&sh=1`,
    });
    const cleanLines = clean.split('\n');
    expect(cleanLines).toHaveLength(3);
    expect(cleanLines[0]).toBe('해외주식 예상 양도세 165만 원');
    expect(cleanLines[1]).toBe('수익 1,000만 원 기준');
    expect(cleanLines[2]).toBe(`${ORIGIN}/tools/us-stock-tax?gain=1000&sh=1`);
    expect(clean).not.toContain('**');
    expect(clean).not.toContain('==');

    const noUrl = urlState.buildShareSummary({
      headline: '세후 월 실수령 143만 원',
      detail: '연 금융소득 2,200만 원 피부양자 기준',
      conditionUrl: `${ORIGIN}/tools/dividend-tax?sh=1`,
      includeUrl: false,
    });
    expect(noUrl.split('\n')).toHaveLength(2);
    expect(noUrl).not.toContain('https://');

    const usTaxCfg = urlState.buildUsStockTaxConditionShareConfig({
      origin: ORIGIN,
      gainMan: 1_000,
      lossMan: 0,
      tlh: false,
      split: false,
      gift: false,
      naiveTaxKrw: 1_650_000,
      finalTaxKrw: 1_650_000,
      taxSavedKrw: 0,
      defenseRatePct: 0,
      strategyLabel: '기본 공제',
    });
    const usLines = usTaxCfg.summaryText.split('\n');
    expect(usLines).toHaveLength(3);
    expect(usLines[2]).toBe(usTaxCfg.conditionUrl);
    expect(usTaxCfg.summaryText).not.toContain('**');

    const accSummary = urlState.buildTaxSavingAccountsConditionSummary({
      presetLabel: 'S&P500',
      bracketLabel: '5,500만 이하',
      monthlyMan: 50,
      years: 15,
      strategyLabel: '연금·ISA 절세 조합',
      selectedNetKrw: 185_000_000,
      directNetKrw: 168_000_000,
      diffKrw: 17_000_000,
      conditionUrl: `${ORIGIN}/tools/tax-saving-accounts?sh=1`,
    });
    expect(accSummary.split('\n')).toHaveLength(3);
    expect(accSummary.split('\n')[2]).toBe(`${ORIGIN}/tools/tax-saving-accounts?sh=1`);
    expect(accSummary).not.toContain('**');

    const divResult = calculateDividendTax(DIVIDEND_PRESETS[2]!.input);
    const divUrl = urlState.buildDividendTaxConditionUrl(ORIGIN, DIVIDEND_PRESETS[2]!.input);
    const divSummary = urlState.buildDividendTaxConditionSummary(divResult, divUrl);
    expect(divSummary.split('\n')).toHaveLength(3);
    expect(divSummary.split('\n')[2]).toBe(divUrl);
    expect(divSummary).not.toContain('**');

    const shareBarSrc = fs.readFileSync(
      path.resolve(import.meta.dirname, '../src/components/tools/ToolQuickShareBar.tsx'),
      'utf-8',
    );
    expect(shareBarSrc).toContain('쓰레드·블로그·카페에 바로 붙여넣을 수 있습니다');

    const resultPanelSrc = fs.readFileSync(
      path.resolve(import.meta.dirname, '../src/components/tools/ToolResultPanel.tsx'),
      'utf-8',
    );
    expect(resultPanelSrc).toContain('<ToolQuickShareBar');
    expect(resultPanelSrc).not.toMatch(/<ToolQuickShareBar[\s\S]*?hint=/);
  });

  it('strips Meta/Threads and UTM tracking parameters cleanly while preserving genuine calculator state', async () => {
    const [urlState, q1Client] = await Promise.all([
      import('../src/lib/tools/url-state.js'),
      import('../src/lib/tools/q1-progressive-client.js'),
    ]);

    const rawParams = new URLSearchParams(
      'gain=500&loss=250&tlh=1&split=0&gift=0&logging_media_id=406046955&logging_media_author_id=98765&ranking_info_token=GCA3YjQ2NmQ&xmt=AQF1&slof=1&fbclid=fb123&igshid=ig1&igsh=ig2&utm_source=threads&utm_medium=social&utm_campaign=yearend&utm_content=post1&utm_term=tax',
    );
    const cleanedParams = urlState.stripSocialTrackingParams(rawParams);
    expect(cleanedParams.toString()).toBe('gain=500&loss=250&tlh=1&split=0&gift=0');
    // Non-mutating on input
    expect(rawParams.has('logging_media_id')).toBe(true);

    // keepUtm preserves utm_* for GA4 while removing Meta/Threads junk
    const keepUtmParams = urlState.stripSocialTrackingParams(rawParams, { keepUtm: true });
    expect(keepUtmParams.get('gain')).toBe('500');
    expect(keepUtmParams.get('utm_source')).toBe('threads');
    expect(keepUtmParams.has('logging_media_id')).toBe(false);
    expect(keepUtmParams.has('ranking_info_token')).toBe(false);
    expect(keepUtmParams.has('fbclid')).toBe(false);

    // Full URL, relative path, and URL object variants
    expect(
      urlState.stripSocialTrackingParams(
        `${ORIGIN}/tools/us-stock-tax?gain=500&loss=250&tlh=1&logging_media_id=406&ranking_info_token=GCA#tool-result-section`,
      ),
    ).toBe(`${ORIGIN}/tools/us-stock-tax?gain=500&loss=250&tlh=1#tool-result-section`);
    expect(
      urlState.stripSocialTrackingParams('/tools/us-stock-tax?fbclid=abc&xmt=1&utm_source=threads#faq'),
    ).toBe('/tools/us-stock-tax#faq');
    const urlObj = new URL(`${ORIGIN}/tools/productive-isa?salary=5500&logging_media_author_id=99&igsh=xyz`);
    expect(urlState.stripSocialTrackingParams(urlObj).toString()).toBe(
      `${ORIGIN}/tools/productive-isa?salary=5500`,
    );
    expect(urlObj.searchParams.has('igsh')).toBe(true);

    // buildConditionShareUrl never leaks social tracking params
    const built = urlState.buildConditionShareUrl(ORIGIN, '/tools/us-stock-tax', [
      ['gain', 500],
      ['loss', 250],
      ['tlh', true],
      ['logging_media_id', '406'],
      ['ranking_info_token', 'GCA'],
      ['fbclid', 'fb123'],
      ['utm_source', 'threads'],
    ]);
    expect(built).toBe(`${ORIGIN}/tools/us-stock-tax?gain=500&loss=250&tlh=1&sh=1`);

    // Q1 client search & sync path stripping
    const q1Clean = q1Client.stripQ1MetaTrackingSearch(
      '?kr=600&us=1600&utm_source=threads&logging_media_id=406&logging_media_author_id=9&ranking_info_token=GCA&xmt=1&slof=1&fbclid=fb&igshid=ig',
    );
    expect(q1Clean).toEqual({ search: '?kr=600&us=1600&utm_source=threads', stripped: true });
    expect(q1Client.stripQ1MetaTrackingSearch('?kr=600&us=1600')).toEqual({
      search: '?kr=600&us=1600',
      stripped: false,
    });
    const syncPaths = q1Client.buildQ1SyncPaths(
      '/tools/dividend-tax',
      new URLSearchParams('kr=600&logging_media_id=406&ranking_info_token=GCA'),
    );
    expect(syncPaths.historyPath).toBe('/tools/dividend-tax?kr=600');
    expect(syncPaths.fetchPath).toBe('/tools/dividend-tax?kr=600&_q1sync=1');

    // Browser history.replaceState helper cleans Meta tracking junk safely
    const prevWindow = globalThis.window;
    const replaced: string[] = [];
    try {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: {
          location: {
            pathname: '/tools/us-stock-tax',
            search: '?gain=500&loss=250&tlh=1&logging_media_id=406&ranking_info_token=GCA&utm_source=threads',
            hash: '#result',
          },
          history: {
            replaceState: (_state: unknown, _title: string, nextUrl: string) => {
              replaced.push(nextUrl);
            },
          },
        },
      });
      expect(urlState.cleanBrowserTrackingParams()).toBe(true);
      expect(replaced).toEqual(['/tools/us-stock-tax?gain=500&loss=250&tlh=1&utm_source=threads#result']);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: prevWindow,
      });
    }
  });

  it('renders ToolMobileStickyBar with 1-tap summary copy button and 360px-safe hairline mobile layout', async () => {
    const [{ createElement }, { renderToStaticMarkup }, { ToolMobileStickyBar }] = await Promise.all([
      import('react'),
      import('react-dom/server'),
      import('../src/components/tools/ToolMobileStickyBar.js'),
    ]);

    const html = renderToStaticMarkup(
      createElement(ToolMobileStickyBar, {
        label: '예상 양도세',
        value: '0원',
        grade: 'S',
        tone: 'benefit',
        secondaryText: '55만 원 절감',
      }),
    );

    expect(html).toContain('data-testid="tool-mobile-sticky-bar"');
    expect(html).toContain('data-testid="tool-mobile-sticky-share"');
    expect(html).toContain('요약 복사');
    expect(html).toContain('data-testid="tool-mobile-sticky-jump"');
    expect(html).toContain('결과 보기');
    expect(html).toContain('lg:hidden');
    expect(html).toContain('min-h-[36px]');
    expect(html).toContain('whitespace-nowrap');
    expect(html).toContain('flex-col');
    expect(html).toContain('sm:flex-row');
    expect(html).not.toContain('backdrop-blur');
    expect(html).not.toContain('rounded-2xl');

    const stickySrc = fs.readFileSync(
      path.resolve(import.meta.dirname, '../src/components/tools/ToolMobileStickyBar.tsx'),
      'utf-8',
    );
    expect(stickySrc).toContain('quick-share-summary-btn');
    expect(stickySrc).toContain('tool-quick-share-copy-summary-');
    expect(stickySrc).toContain('cleanBrowserTrackingParams');
    expect(stickySrc).toContain('복사됨');
    expect(stickySrc).toContain('1800');
  });
});

