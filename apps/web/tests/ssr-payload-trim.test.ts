import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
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
    const astroCfg = fs.readFileSync(path.join(WEB_SRC_DIR, '..', 'astro.config.mjs'), 'utf8');
    const utf8Matches = astroCfg.match(/charset:\s*'utf8'/g) ?? [];
    expect(utf8Matches.length).toBeGreaterThanOrEqual(3);
    expect(astroCfg).toContain("name: 'round-client-chunk-coalescing'");
    expect(astroCfg).toContain('compact: true');
    expect(astroCfg).toContain("name: 'round-worker-chunk-coalescing'");
  });
});
