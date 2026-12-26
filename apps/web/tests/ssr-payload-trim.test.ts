import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import vm from 'node:vm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  CORE_PUBLIC_ROUTES,
  countScenarioCardsInHtml,
  CYCLE8_SCENARIO_ROUTE,
  EXPECTED_PUBLISHED_SCENARIO_COUNT,
  extractScenarioSlugsFromSitemap,
} from '../../../scripts/growth-rsi/prod-growth-probe.js';
import { ScenarioFlipCard } from '../src/components/ScenarioFlipCard.tsx';
import { StockRsiChart } from '../src/components/StockRsiChart.tsx';
import { alignPostPublishSeries } from '../src/lib/scenario-comparison.js';
import { SECTOR_FLOW_SPECS } from '../src/lib/sector-flow-shared.js';
import { finalizeSectorHoldingsSnapshot, getSectorHoldingSpecs } from '../src/lib/sector-holdings-catalog.js';
import { buildRankedHoldingRows, type SectorHoldingItem } from '../src/lib/sector-holdings-shared.js';
import {
  computeTrendChartGeometry,
  pickDefaultVisibleTrendTickers,
  sliceTrendWindow,
  trimSectorTrendForSsr,
  type SectorTrendSnapshot,
} from '../src/lib/sector-trend-shared.js';

const WEB_SRC_DIR = fileURLToPath(new URL('../src', import.meta.url));
const WEB_ROOT = path.resolve(WEB_SRC_DIR, '..');
const REPO_ROOT = path.resolve(WEB_ROOT, '../..');

function buildMockFullTrendSnapshot(days = 260): SectorTrendSnapshot {
  const dates = Array.from({ length: days }, (_, idx) => {
    const d = new Date(Date.UTC(2026, 0, 1 + idx));
    return d.toISOString().slice(0, 10);
  });
  const series = SECTOR_FLOW_SPECS.map((spec, sIdx) => ({
    ticker: spec.ticker,
    label: spec.label,
    colorHex: spec.colorHex,
    sectorCode: spec.sectorCode,
    closes: dates.map((_, i) => Number((100 + sIdx * 5 + i * (0.2 + sIdx * 0.03)).toFixed(2))),
    dollarVolumes: dates.map((_, i) => (10 - sIdx) * 100_000_000 + i * 1_000_000),
    sharePct5d: dates.map(() => Number((100 / SECTOR_FLOW_SPECS.length).toFixed(2))),
  }));
  return {
    dates,
    series,
    benchmark: {
      ticker: 'SPY',
      label: 'S&P 500',
      closes: dates.map((_, i) => Number((500 + i * 0.4).toFixed(2))),
    },
    interval: '1d',
    perHistory: {
      dates: dates.slice(-10),
      minDatesForTab: 5,
      ready: true,
      byTicker: Object.fromEntries(
        SECTOR_FLOW_SPECS.map((s) => [s.ticker, { trailingPe: Array(10).fill(20), forwardPe: Array(10).fill(18) }]),
      ),
    },
    fetchedAt: '2026-12-25T00:00:00.000Z',
    stale: false,
  };
}

describe('Cycle 2 SSR payload trim, server-only holdings parity, and CWV head contracts', () => {
  it('trimSectorTrendForSsr slashes payload size while preserving exact default 3m return chart geometry and ticker selection', () => {
    const full = buildMockFullTrendSnapshot(260);
    const trimmed = trimSectorTrendForSsr(full);
    expect(trimmed).not.toBeNull();
    expect(trimmed!.ssrTrimmed).toBe(true);
    expect(trimmed!.dates).toHaveLength(63);
    expect(trimmed!.perHistory?.ready).toBe(true);
    expect(Object.keys(trimmed!.perHistory?.byTicker ?? {})).toHaveLength(0);
    expect(trimmed!.series.every((s) => s.dollarVolumes.length === 0 && s.sharePct5d.length === 0)).toBe(true);

    const fullJsonBytes = Buffer.byteLength(JSON.stringify(full), 'utf8');
    const trimmedJsonBytes = Buffer.byteLength(JSON.stringify(trimmed), 'utf8');
    expect(trimmedJsonBytes).toBeLessThan(fullJsonBytes * 0.25);

    const fullWin = sliceTrendWindow(full, '3m', 'return');
    const trimWin = sliceTrendWindow(trimmed, '3m', 'return');
    expect(trimWin.dates).toEqual(fullWin.dates);
    expect(trimWin.benchmarkValues).toEqual(fullWin.benchmarkValues);
    expect(pickDefaultVisibleTrendTickers(trimWin, 'return')).toEqual(
      pickDefaultVisibleTrendTickers(fullWin, 'return'),
    );

    const defaultTickers = pickDefaultVisibleTrendTickers(fullWin, 'return');
    const fullGeo = computeTrendChartGeometry({
      windowData: fullWin,
      visibleTickers: defaultTickers,
      width: 560,
      height: 280,
    });
    const trimGeo = computeTrendChartGeometry({
      windowData: trimWin,
      visibleTickers: defaultTickers,
      width: 560,
      height: 280,
    });
    expect(trimGeo?.seriesPaths).toEqual(fullGeo?.seriesPaths);
    expect(trimGeo?.benchmarkPath).toBe(fullGeo?.benchmarkPath);
    expect(trimSectorTrendForSsr(null)).toBeNull();
  });

  it('ScenarioFlipCard renders SVG immediately from server-precomputed initialAligned without needing initialPoints', () => {
    const aligned = alignPostPublishSeries(
      [
        {
          tvSymbol: 'NASDAQ:NVDA',
          nameKo: '엔비디아',
          impactDirection: 'benefit',
          points: [
            { date: '2026-12-01', close: 100 },
            { date: '2026-12-10', close: 112 },
          ],
        },
        {
          tvSymbol: 'NYSE:TM',
          nameKo: '토요타',
          impactDirection: 'pressure',
          points: [
            { date: '2026-12-01', close: 200 },
            { date: '2026-12-10', close: 192 },
          ],
        },
      ],
      '2026-12-01',
    );
    expect(aligned).not.toBeNull();
    const html = renderToStaticMarkup(
      createElement(ScenarioFlipCard, {
        baseScenario: '기본 시나리오 설명',
        counterScenario: '반대 시나리오 설명',
        initialAligned: aligned,
      }),
    );
    expect(html).toContain('data-testid="scenario-comparison-visual"');
    expect(html).toContain('<svg');
    expect(html).toContain('+12.0%');
    expect(html).toContain('-4.0%');
  });

  it('StockRsiChart renders fixed-height 0-CLS loading skeleton when initialSnapshot is omitted', () => {
    const html = renderToStaticMarkup(
      createElement(StockRsiChart, {
        tvSymbol: 'NASDAQ:NVDA',
        companyName: '엔비디아',
        compact: true,
      }),
    );
    expect(html).toContain('data-testid="stock-rsi-chart"');
    expect(html).toContain('role="status"');
    expect(html).toContain('height:313px');
  });

  it('finalizeSectorHoldingsSnapshot attaches curated legendLabel so client buildRankedHoldingRows works without bundling the 77-stock catalog', () => {
    const xlfSpecs = getSectorHoldingSpecs('XLF');
    const brkSpec = xlfSpecs.find((s) => s.ticker === 'BRK.B')!;
    const rawItem: SectorHoldingItem = {
      ticker: brkSpec.ticker,
      label: brkSpec.label,
      shortLabel: brkSpec.shortLabel,
      nameEn: brkSpec.nameEn,
      tvSymbol: brkSpec.tvSymbol,
      price: 450,
      priceDisplay: '$450.00',
      asOf: '2026-12-24',
      marketCap: 1_050_000_000_000,
      marketCapDisplay: '$1.05T',
      marketCapSharePct: 100,
      periods: {
        '1d': { returnPct: 1.2, returnDisplay: '+1.2%', direction: 'up', dollarVolume: 1e9, dollarVolumeDisplay: '$1.0B' },
        '1w': { returnPct: 2.4, returnDisplay: '+2.4%', direction: 'up', dollarVolume: 5e9, dollarVolumeDisplay: '$5.0B' },
        '1m': { returnPct: 4.0, returnDisplay: '+4.0%', direction: 'up', dollarVolume: 2e10, dollarVolumeDisplay: '$20.0B' },
      },
    };
    const snap = finalizeSectorHoldingsSnapshot('XLF', [rawItem], '2026-12-25T00:00:00.000Z', false);
    expect(snap.items[0]?.legendLabel).toBe('버크셔');

    const rows = buildRankedHoldingRows({
      sectorTicker: 'XLF',
      itemsByTicker: new Map(snap.items.map((i) => [i.ticker, i])),
      marketPeriod: '1d',
      viewMode: 'flow',
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.legendLabel).toBe('버크셔');
  });

  it('preserves CWV head/image/containment contracts across BaseLayout, global.css, and hero image components', () => {
    const baseLayout = fs.readFileSync(path.join(WEB_SRC_DIR, 'layouts', 'BaseLayout.astro'), 'utf8');
    expect(baseLayout).toContain("const searchFormAction = normalizedPath === '/' ? '/' : '/research';");
    expect(baseLayout).toContain('href="https://cdn.jsdelivr.net"');
    expect(baseLayout).toContain('href="https://fonts.googleapis.com"');
    expect(baseLayout).toContain('media="print"');
    expect(baseLayout).toContain("onload=\"this.setAttribute('media','all')\"");
    expect(baseLayout).toContain('<noscript>');

    const globalCss = fs.readFileSync(path.join(WEB_SRC_DIR, 'styles', 'global.css'), 'utf8');
    expect(globalCss).toContain('font-size-adjust: from-font;');
    expect(globalCss).toContain('.round-deferred-section');
    expect(globalCss).toContain('.round-deferred-section--tall');
    expect(globalCss).toContain('content-visibility: auto;');

    const researchHero = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'components', 'ResearchPerspectivesSection.tsx'),
      'utf8',
    );
    expect(researchHero).toContain('fetchPriority="high"');
    expect(researchHero).toContain('decoding="async"');

    const columnSlug = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'pages', 'columns', '[slug].astro'),
      'utf8',
    );
    expect(columnSlug).toContain('fetchpriority="high"');
    expect(columnSlug).toContain('decoding="async"');
  });

  it('keeps charset: utf8 and post-stitch esbuild minification across client and worker bundles in astro.config.mjs', () => {
    const astroCfg = fs.readFileSync(path.join(WEB_ROOT, 'astro.config.mjs'), 'utf8');
    const utf8Matches = astroCfg.match(/charset:\s*'utf8'/g) ?? [];
    expect(utf8Matches.length).toBeGreaterThanOrEqual(3);
    expect(astroCfg).toContain("name: 'round-client-chunk-coalescing'");
    expect(astroCfg).toContain('compact: true');
    expect(astroCfg).toContain("name: 'round-worker-chunk-coalescing'");
    expect(astroCfg.split(/\r?\n/).length).toBeLessThanOrEqual(600);
  });

  it('stubs browser-only share/canvas modules strictly in production SSR and coalesces ToolYearEndDeadlineStrip into tools-ssr-shared', () => {
    const astroCfg = fs.readFileSync(path.join(WEB_ROOT, 'astro.config.mjs'), 'utf8');

    // 1. ToolYearEndDeadlineStrip.astro coalesces into tools-ssr-shared inside roundWorkerChunkCoalescing
    const workerCoalescingIdx = astroCfg.indexOf('function roundWorkerChunkCoalescing()');
    expect(workerCoalescingIdx).toBeGreaterThan(-1);
    const workerBlock = astroCfg.slice(workerCoalescingIdx);
    const toolsSsrSharedMatch = /if\s*\(([^{}]+)\)\s*\{\s*return 'tools-ssr-shared';\s*\}/.exec(workerBlock);
    expect(toolsSsrSharedMatch).not.toBeNull();
    expect(toolsSsrSharedMatch![1]).toContain("clean.endsWith('/src/components/tools/ToolYearEndDeadlineStrip.astro')");

    // 2. Evaluate roundSsrProdEditorStub in isolation and verify 100% export parity for browser-only share/canvas stubs
    type StubPlugin = {
      name: string;
      apply?: string;
      enforce?: string;
      configResolved: (config: { command: string; isProduction?: boolean; build?: { ssr?: boolean } }) => void;
      resolveId: (
        this: { environment?: { name: string } },
        source: string,
        importer?: string,
        options?: { ssr?: boolean },
      ) => string | null;
      load: (
        this: { environment?: { name: string } },
        id: string,
        options?: { ssr?: boolean },
      ) => string | null;
    };

    const stubStart = astroCfg.indexOf('const SSR_PROD_EDITOR_STUB_PREFIX =');
    const stubEnd = astroCfg.indexOf('function roundClientChunkCoalescing()');
    expect(stubStart).toBeGreaterThan(-1);
    expect(stubEnd).toBeGreaterThan(stubStart);
    const roundSsrProdEditorStub = vm.runInNewContext(
      `${astroCfg.slice(stubStart, stubEnd)}\nroundSsrProdEditorStub;`,
      { path },
    ) as () => StubPlugin;

    const plugin = roundSsrProdEditorStub();
    expect(plugin.name).toBe('round-ssr-prod-editor-stub');
    const ssrCtx = { environment: { name: 'ssr' } };
    const clientCtx = { environment: { name: 'client' } };

    plugin.configResolved({ command: 'build', isProduction: true, build: { ssr: true } });

    const browserOnlySpecs = [
      {
        name: 'sector-flow-card-canvas',
        specifier: '../../lib/share/sector-flow-card-canvas.js',
        importer: path.join(WEB_ROOT, 'src/components/share/SectorFlowShareBar.tsx'),
        file: 'src/lib/share/sector-flow-card-canvas.ts',
      },
      {
        name: 'web-share',
        specifier: '../../lib/share/web-share.js',
        importer: path.join(WEB_ROOT, 'src/components/tools/ToolSharedUi.tsx'),
        file: 'src/lib/share/web-share.ts',
      },
      {
        name: 'quick-share-runner',
        specifier: '../../lib/tools/quick-share-runner.js',
        importer: path.join(WEB_ROOT, 'src/components/tools/ToolQuickShareBar.tsx'),
        file: 'src/lib/tools/quick-share-runner.ts',
      },
    ] as const;

    const collectRuntimeExports = (src: string): string[] => {
      const names: string[] = [];
      for (const m of src.matchAll(
        /^export\s+(?:default\s+)?(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/gm,
      )) {
        names.push(m[0].includes('export default ') ? 'default' : m[1]!);
      }
      return names.sort();
    };

    for (const spec of browserOnlySpecs) {
      const resolved = plugin.resolveId.call(ssrCtx, spec.specifier, spec.importer, { ssr: true });
      expect(resolved).toBe(`\0round-ssr-editor-stub:${spec.name}`);
      expect(plugin.resolveId.call(ssrCtx, `${spec.specifier}?used`, spec.importer, { ssr: true })).toBe(resolved);

      const absPath = path.join(WEB_ROOT, spec.file);
      expect(plugin.resolveId.call(ssrCtx, absPath, undefined, { ssr: true })).toBe(resolved);

      const stubCode = plugin.load.call(ssrCtx, resolved!, { ssr: true });
      expect(stubCode).not.toBeNull();
      expect(stubCode).not.toMatch(/\bimport\b/);
      expect(plugin.load.call(ssrCtx, absPath, { ssr: true })).toBe(stubCode);

      const realSrc = fs.readFileSync(absPath, 'utf8');
      expect(collectRuntimeExports(stubCode!)).toEqual(collectRuntimeExports(realSrc));

      // Defense-in-depth: client env or options.ssr=false never stubs
      expect(plugin.resolveId.call(clientCtx, spec.specifier, spec.importer, { ssr: true })).toBeNull();
      expect(plugin.resolveId.call(ssrCtx, spec.specifier, spec.importer, { ssr: false })).toBeNull();
      expect(plugin.load.call(clientCtx, resolved!, { ssr: true })).toBeNull();
      expect(plugin.load.call(ssrCtx, resolved!, { ssr: false })).toBeNull();
    }

    // Server-used or text-helper share modules MUST NOT be stubbed
    const naverImporter = path.join(WEB_ROOT, 'src/lib/editorial/naver-entry-kit.ts');
    const resultPanelImporter = path.join(WEB_ROOT, 'src/components/tools/ToolResultPanel.tsx');
    expect(plugin.resolveId.call(ssrCtx, '../share/briefing-card-canvas.js', naverImporter, { ssr: true })).toBeNull();
    expect(plugin.resolveId.call(ssrCtx, '../../lib/tools/share-card-canvas.js', resultPanelImporter, { ssr: true })).toBeNull();

    // Inactive on client build, astro dev (serve), and non-production builds
    for (const cfg of [
      { command: 'build', isProduction: true, build: { ssr: false } },
      { command: 'serve', isProduction: false, build: { ssr: true } },
      { command: 'build', isProduction: false, build: { ssr: true } },
    ]) {
      plugin.configResolved(cfg);
      for (const spec of browserOnlySpecs) {
        expect(plugin.resolveId.call(ssrCtx, spec.specifier, spec.importer, { ssr: true })).toBeNull();
        expect(plugin.load.call(ssrCtx, `\0round-ssr-editor-stub:${spec.name}`, { ssr: true })).toBeNull();
      }
    }
  });

  it('coalesces all non-investor-life tool and editorial SSR components into tools-ssr-shared while keeping investor-life, stubs, layouts, and client builds isolated', () => {
    const astroCfg = fs.readFileSync(path.join(WEB_ROOT, 'astro.config.mjs'), 'utf8');
    expect(astroCfg).not.toContain('BriefingSupplementalSections.astro');

    type CoalesceOutputOptions = {
      manualChunks?: (id: string, meta?: unknown) => string | undefined;
    };
    type CoalescePlugin = {
      name: string;
      configResolved: (config: { build?: { ssr?: boolean } }) => void;
      outputOptions: (
        this: { environment?: { name: string } },
        options: CoalesceOutputOptions,
      ) => CoalesceOutputOptions;
    };

    const startIdx = astroCfg.indexOf('const SSR_PROD_EDITOR_STUB_PREFIX =');
    const endIdx = astroCfg.indexOf('const investorLifeDir =');
    expect(startIdx).toBeGreaterThan(-1);
    expect(endIdx).toBeGreaterThan(startIdx);

    const { roundClientChunkCoalescing, roundWorkerChunkCoalescing } = vm.runInNewContext(
      `${astroCfg.slice(startIdx, endIdx)}\n({ roundClientChunkCoalescing, roundWorkerChunkCoalescing });`,
      { path, esbuildTransform: async (code: string) => ({ code }) },
    ) as {
      roundClientChunkCoalescing: () => CoalescePlugin;
      roundWorkerChunkCoalescing: () => CoalescePlugin;
    };

    const workerPlugin = roundWorkerChunkCoalescing();
    const clientPlugin = roundClientChunkCoalescing();
    const ssrCtx = { environment: { name: 'ssr' } };
    const clientCtx = { environment: { name: 'client' } };
    const baseOpts: CoalesceOutputOptions = {};

    // 1. Client builds MUST stay 100% untouched by roundWorkerChunkCoalescing
    workerPlugin.configResolved({ build: { ssr: false } });
    expect(workerPlugin.outputOptions.call({}, baseOpts)).toBe(baseOpts);
    expect(workerPlugin.outputOptions.call(clientCtx, baseOpts)).toBe(baseOpts);
    workerPlugin.configResolved({ build: { ssr: true } });
    expect(workerPlugin.outputOptions.call(clientCtx, baseOpts)).toBe(baseOpts);

    // Client chunk coalescing MUST stay untouched on SSR builds and never emit Worker chunk names
    clientPlugin.configResolved({ build: { ssr: true } });
    expect(clientPlugin.outputOptions.call(ssrCtx, baseOpts)).toBe(baseOpts);
    clientPlugin.configResolved({ build: { ssr: false } });
    const clientManualChunks = clientPlugin.outputOptions.call(clientCtx, baseOpts).manualChunks;
    expect(typeof clientManualChunks).toBe('function');
    expect(clientManualChunks!('/repo/apps/web/src/components/HomeDashboard.tsx')).toBe('home-dashboard');
    expect(clientManualChunks!('/repo/apps/web/src/components/tools/UsStockTaxCalculator.tsx')).toBe('tools-suite');
    const clientSection = astroCfg.slice(
      astroCfg.indexOf('function roundClientChunkCoalescing()'),
      astroCfg.indexOf('function roundWorkerChunkCoalescing()'),
    );
    expect(clientSection).not.toContain("return 'tools-ssr-shared'");
    expect(clientSection).not.toContain("return 'market-sector-server'");

    // 2. SSR Worker build coalescing rules
    workerPlugin.configResolved({ build: { ssr: true } });
    const prevManualChunks = (id: string) => (id.includes('astro/dist/runtime/server/') ? 'astro/server' : undefined);
    const ssrOpts = workerPlugin.outputOptions.call(ssrCtx, { manualChunks: prevManualChunks });
    const manualChunks = ssrOpts.manualChunks;
    expect(typeof manualChunks).toBe('function');

    // Preserves upstream Astro/Rollup manualChunks decisions
    expect(manualChunks!('/repo/node_modules/astro/dist/runtime/server/index.js')).toBe('astro/server');

    // All 6 calculator shells, tool sub-components, and non-investor-life editorial components -> tools-ssr-shared
    const coalescedToToolsSsrShared = [
      '/repo/apps/web/src/components/tools/UsStockTaxCalculator.tsx',
      '/repo/apps/web/src/components/tools/TaxSavingAccountsCalculator.tsx',
      '/repo/apps/web/src/components/tools/DividendTaxCalculator.tsx',
      '/repo/apps/web/src/components/tools/Dependent1mCheckCalculator.tsx',
      '/repo/apps/web/src/components/tools/ProductiveIsaCalculator.tsx',
      '/repo/apps/web/src/components/tools/UsEtfRealCostCalculator.tsx',
      '/repo/apps/web/src/components/tools/UsStockPrecisionFlow.tsx',
      '/repo/apps/web/src/components/tools/TaxSavingStrategyGapChart.tsx',
      '/repo/apps/web/src/components/tools/ToolYearEndDeadlineStrip.astro?used',
      'C:\\repo\\apps\\web\\src\\components\\tools\\DividendTaxResultAside.tsx',
      '/repo/apps/web/src/components/HomeDashboard.tsx',
      '/repo/apps/web/src/components/SignatureDonut.tsx',
      '/repo/apps/web/src/components/SectorFlowBubbles.tsx',
      '/repo/apps/web/src/components/SectorHoldingsBubbles.tsx',
      '/repo/apps/web/src/components/SectorTrendChart.tsx',
      '/repo/apps/web/src/components/UnifiedFeed.tsx',
      '/repo/apps/web/src/components/ResearchArchive.tsx',
      '/repo/apps/web/src/components/BriefingHeaderDeck.astro',
      '/repo/apps/web/src/components/BriefingSupplementalSections.astro',
      '/repo/apps/web/src/components/BriefingContextLinksSection.astro',
      '/repo/apps/web/src/components/CompanyWorkspace.tsx',
      '/repo/apps/web/src/components/ConnectionFlowMap.tsx',
      '/repo/apps/web/src/components/StockRsiChart.tsx',
      '/repo/apps/web/src/components/AdSlot.astro',
      '/repo/apps/web/src/components/AdSlotInline.tsx',
      '/repo/apps/web/src/components/share/BriefingShareBar.astro',
      '/repo/apps/web/src/components/MarketPulseStrip.astro',
    ];
    for (const id of coalescedToToolsSsrShared) {
      expect(manualChunks!(id), `Expected tools-ssr-shared for ${id}`).toBe('tools-ssr-shared');
    }

    // Non-investor-life server libs & tool/scenario data -> market-sector-server
    for (const id of [
      '/repo/apps/web/src/lib/db.ts',
      '/repo/apps/web/src/lib/tools/us-stock-tax.ts',
      '/repo/apps/web/src/data/tools/us-stock-tax-guide.ts',
      '/repo/apps/web/src/data/scenarios/us-stock-tax-scenarios.ts',
    ]) {
      expect(manualChunks!(id), `Expected market-sector-server for ${id}`).toBe('market-sector-server');
    }

    // Strict exclusions: investor-life, virtual stubs, raw stub targets, Astro style/script sub-modules, layouts, pages, node_modules
    const excludedIds = [
      '/repo/apps/web/src/lib/investor-life/birth.ts',
      '/repo/apps/web/src/data/investor-life/archive-guide.ts',
      '/repo/apps/web/src/components/investor-life/InvestorLifeSim.tsx',
      '/repo/apps/web/src/components/investor-life/InvestorLifeBirthStage.tsx',
      '\0round-ssr-editor-stub:InlineCommentEditor',
      '\0round-ssr-editor-stub:BriefingEditorModal',
      '\0round-ssr-editor-stub:CompanyProfileEditorModal',
      '\0round-ssr-editor-stub:web-share',
      '\0round-ssr-editor-stub:quick-share-runner',
      '\0round-ssr-editor-stub:sector-flow-card-canvas',
      '\0vite/preload-helper.js',
      '/repo/apps/web/src/components/InlineCommentEditor.tsx',
      '/repo/apps/web/src/components/BriefingEditorModal.tsx',
      '/repo/apps/web/src/components/CompanyProfileEditorModal.tsx',
      '/repo/apps/web/src/lib/share/web-share.ts',
      '/repo/apps/web/src/lib/tools/quick-share-runner.ts',
      '/repo/apps/web/src/lib/share/sector-flow-card-canvas.ts',
      '/repo/apps/web/src/components/MarketPulseStrip.astro?astro&type=style&index=0&lang.css',
      '/repo/apps/web/src/components/MarketPulseStrip.astro?astro&type=script&index=0&lang.ts',
      '/repo/apps/web/src/components/tools/Q1ProgressiveScript.astro?astro&type=script&index=0&lang.ts',
      '/repo/apps/web/src/layouts/BaseLayout.astro',
      '/repo/apps/web/src/pages/index.astro',
      '/repo/apps/web/src/pages/tools/us-stock-tax.astro',
      '/repo/apps/web/src/pages/investor-life.astro',
      '/repo/node_modules/react/jsx-runtime.js',
      '/repo/node_modules/fake-pkg/src/components/Widget.js',
    ];
    for (const id of excludedIds) {
      expect(manualChunks!(id), `Expected undefined (excluded) for ${id}`).toBeUndefined();
    }

    // 3. Static acyclic dependency check (guarantees zero circular Worker chunk warnings)
    const walkSourceFiles = (dir: string, skipInvestorLife: boolean): string[] => {
      const files: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (skipInvestorLife && entry.name === 'investor-life') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          files.push(...walkSourceFiles(full, skipInvestorLife));
        } else if (/\.(?:ts|tsx|astro|js|mjs)$/.test(entry.name)) {
          files.push(full);
        }
      }
      return files;
    };

    const libAndDataFiles = [
      ...walkSourceFiles(path.join(WEB_SRC_DIR, 'lib'), true),
      ...walkSourceFiles(path.join(WEB_SRC_DIR, 'data'), true),
    ];
    for (const file of libAndDataFiles) {
      const src = fs.readFileSync(file, 'utf8');
      expect(src, `${path.relative(WEB_ROOT, file)} must not import components/layouts`).not.toMatch(
        /(?:from|import\()\s*['"][^'"]*(?:components|layouts)\//,
      );
    }

    const nonInvestorLifeComponents = walkSourceFiles(path.join(WEB_SRC_DIR, 'components'), true);
    for (const file of nonInvestorLifeComponents) {
      const src = fs.readFileSync(file, 'utf8');
      expect(src, `${path.relative(WEB_ROOT, file)} must not import layouts/pages/investor-life`).not.toMatch(
        /(?:from|import\()\s*['"][^'"]*(?:layouts|pages|investor-life)\//,
      );
    }
  });

  it('verifies Cycle 8 production probe parity (20 scenarios, new scenario route, deadline strips, Threads 1-tap copy)', async () => {
    expect(CYCLE8_SCENARIO_ROUTE).toBe('/tools/scenarios/us-stock-tax-may-filing-20m');
    expect(EXPECTED_PUBLISHED_SCENARIO_COUNT).toBe(20);
    expect(CORE_PUBLIC_ROUTES).toContain(CYCLE8_SCENARIO_ROUTE);

    const sampleCardsHtml = Array.from(
      { length: 20 },
      (_, idx) => `<article data-scenario-card="scenario-${idx + 1}"></article>`,
    ).join('');
    expect(countScenarioCardsInHtml(`${sampleCardsHtml}<article data-scenario-card="scenario-1"></article>`)).toBe(20);

    const sampleSitemap = `<urlset><url><loc>https://roundfolio.net/tools/scenarios</loc></url>${Array.from(
      { length: 20 },
      (_, idx) => `<url><loc>https://roundfolio.net/tools/scenarios/scenario-${idx + 1}</loc></url>`,
    ).join('')}</urlset>`;
    expect(extractScenarioSlugsFromSitemap(sampleSitemap)).toHaveLength(20);

    const execFileAsync = promisify(execFile);
    const smokeScriptPath = path.join(REPO_ROOT, 'scripts', 'smoke-prod.mjs');
    let simulateRegression = false;
    const requestedUrls = new Set<string>();

    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      const pathname = reqUrl.pathname;
      requestedUrls.add(`${pathname}${reqUrl.search}`);
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const origin = `http://127.0.0.1:${port}`;

      if (pathname === '/robots.txt') {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('User-agent: *\nAllow: /\n');
        return;
      }
      if (pathname === '/sitemap.xml') {
        const locs = [
          '/',
          '/investor-life',
          '/tools',
          '/tools/us-stock-tax',
          '/tools/tax-saving-accounts',
          '/tools/dividend-tax',
          '/tools/us-etf-real-cost',
          '/tools/productive-isa',
          '/tools/dependent-1m-check',
          '/tools/scenarios',
          '/tools/scenarios/us-stock-tax-gain-5m',
          CYCLE8_SCENARIO_ROUTE,
          '/research',
        ];
        res.writeHead(200, { 'Content-Type': 'application/xml' });
        res.end(
          `<?xml version="1.0" encoding="UTF-8"?><urlset>${locs
            .map((p) => `<url><loc>${origin}${p}</loc><lastmod>2026-12-26T00:00:00.000Z</lastmod></url>`)
            .join('')}</urlset>`,
        );
        return;
      }
      if (pathname === '/rss.xml') {
        res.writeHead(200, { 'Content-Type': 'application/rss+xml' });
        res.end('<rss><channel><lastBuildDate>Sat, 26 Dec 2026 00:00:00 GMT</lastBuildDate></channel></rss>');
        return;
      }
      if (pathname === '/api/sector-flow') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            fetchedAt: new Date().toISOString(),
            stale: false,
            items: Array.from({ length: 9 }, (_, i) => ({ code: `s${i}`, valuation: { forwardPe: 20, trailingPe: 24 } })),
          }),
        );
        return;
      }
      if (pathname === '/api/market-pulse') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            fetchedAt: new Date().toISOString(),
            stale: false,
            items: Array.from({ length: 10 }, (_, i) => ({ id: `m${i}` })),
          }),
        );
        return;
      }
      if (pathname.startsWith('/api/ingest/')) {
        res.writeHead(401, { 'Cache-Control': 'no-store' });
        res.end('Unauthorized');
        return;
      }
      if (
        pathname === '/companies/global/openai' ||
        pathname.startsWith('/admin') ||
        pathname.startsWith('/api/admin') ||
        pathname === '/ads.txt' ||
        (simulateRegression && pathname === CYCLE8_SCENARIO_ROUTE)
      ) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }

      const canonical = pathname === '/' ? `${origin}/` : `${origin}${pathname}`;
      let body: string;
      if (pathname === '/') {
        body = '<div class="signature-donut"></div>';
      } else if (pathname === '/tools/scenarios') {
        const count = simulateRegression ? 16 : 20;
        body = `<main><div data-testid="tools-scenarios-index">${Array.from(
          { length: count },
          (_, i) => `<article data-scenario-card="s-${i + 1}"></article>`,
        ).join('')}</div></main>`;
      } else if (pathname === '/tools/dependent-1m-check' || pathname === '/tools/dividend-tax') {
        const strip = simulateRegression ? '' : '<aside data-testid="tool-yearend-deadline-strip"></aside>';
        body = `<main><div data-tool-page-id="${pathname.slice('/tools/'.length)}">${strip}</div></main>`;
      } else if (pathname === '/tools/us-stock-tax' && reqUrl.searchParams.get('utm_source') === 'threads') {
        const copyBtn = simulateRegression ? '' : '<button data-testid="tool-social-landing-copy">요약 복사</button>';
        body = `<main><div data-tool-page-id="us-stock-tax"><div data-testid="tool-social-landing-banner">${copyBtn}</div></div></main>`;
      } else {
        body = '<main></main>';
      }

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        `<!doctype html><html><head><link rel="canonical" href="${canonical}" /><script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","url":"${canonical}"}</script></head><body>${body}</body></html>`,
      );
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      const passRun = await execFileAsync(process.execPath, [smokeScriptPath, '--url', baseUrl], {
        cwd: REPO_ROOT,
      });
      expect(passRun.stdout).toContain('11 core SEO routes verified (200 + canonical + JSON-LD)');
      expect(passRun.stdout).toContain('scenarios=20/20');
      expect(passRun.stdout).toContain('threads-copy=ok');
      expect(passRun.stdout).toContain('Smoke summary: 10/10 passed.');
      expect(requestedUrls.has(CYCLE8_SCENARIO_ROUTE)).toBe(true);
      expect(requestedUrls.has('/tools/us-stock-tax?utm_source=threads&gain=1000&loss=500&tlh=1&split=1')).toBe(true);

      simulateRegression = true;
      let failedCode: number | string | null = null;
      let failedStderr = '';
      try {
        await execFileAsync(process.execPath, [smokeScriptPath, '--url', baseUrl], { cwd: REPO_ROOT });
      } catch (err: unknown) {
        const execErr = err as { code?: number | string; stderr?: string };
        failedCode = execErr.code ?? null;
        failedStderr = execErr.stderr ?? '';
      }
      expect(failedCode).toBe(1);
      expect(failedStderr).toContain('/tools/scenarios listed 16/20 scenarios');
      expect(failedStderr).toContain(`${CYCLE8_SCENARIO_ROUTE} expected 200, got 404`);
      expect(failedStderr).toContain('Threads preset deep link missing tool-social-landing-copy');
      if (Date.now() < Date.parse('2027-02-01T00:00:00+09:00')) {
        expect(failedStderr).toContain('/tools/dependent-1m-check missing active tool-yearend-deadline-strip');
      }
      if (Date.now() < Date.parse('2027-01-01T00:00:00+09:00')) {
        expect(failedStderr).toContain('/tools/dividend-tax missing active tool-yearend-deadline-strip');
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
