import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BUBBLE_LENS_CX,
  BUBBLE_LENS_CY,
  BUBBLE_LENS_INNER_RADIUS,
  buildRankedSectorRows,
  computeBreadthBarPcts,
  computeCircularBubbleLayout,
  findBestReturnSector,
  findSectorFlowExtremes,
  findSectorPeExtremes,
  formatBubbleSectorLabel,
  formatValuationBubbleSubLabel,
  resolveSectorBubbleTone,
  resolveShareShiftRows,
  resolveValuationBubbleTone,
  volumeActivityTextClass,
} from '../src/lib/sector-bubble-layout.js';
import type { SectorFlowItem } from '../src/lib/sector-flow.js';

describe('Circular Frame Bubble Map layout & return-intensity tone mapping', () => {
  it('maps sector returns to 7 editorial intensity levels cleanly', () => {
    expect(resolveSectorBubbleTone(-3.76, 'down')).toBe('dn3');
    expect(resolveSectorBubbleTone(-0.96, 'down')).toBe('dn2');
    expect(resolveSectorBubbleTone(-0.27, 'down')).toBe('dn1');
    expect(resolveSectorBubbleTone(0, 'flat')).toBe('flat');
    expect(resolveSectorBubbleTone(0.13, 'up')).toBe('up1');
    expect(resolveSectorBubbleTone(0.75, 'up')).toBe('up2');
    expect(resolveSectorBubbleTone(1.57, 'up')).toBe('up3');
  });

  it('packs 9 sectors deterministically inside the circular lens with zero overlaps across realistic, skewed, and equal weights', () => {
    const scenarios: Array<{ name: string; weights: number[] }> = [
      {
        name: '12.04 realistic 9-sector dollar volumes',
        weights: [2.97, 2.67, 2.64, 1.99, 1.9, 1.12, 1.04, 0.827, 0.82],
      },
      {
        name: 'extreme single-sector dominance',
        weights: [70, 6, 5, 4, 4, 3, 3, 3, 2],
      },
      {
        name: 'equal fallback weights',
        weights: [1, 1, 1, 1, 1, 1, 1, 1, 1],
      },
    ];

    for (const scenario of scenarios) {
      const inputs = scenario.weights.map((w, idx) => ({ id: `S${idx}`, weight: w }));
      const nodesA = computeCircularBubbleLayout(inputs);
      const nodesB = computeCircularBubbleLayout(inputs);

      // 100% deterministic
      expect(nodesA).toEqual(nodesB);
      expect(nodesA).toHaveLength(inputs.length);

      // Strictly inside the circular frame
      for (const node of nodesA) {
        expect(Number.isFinite(node.x)).toBe(true);
        expect(Number.isFinite(node.y)).toBe(true);
        expect(node.r).toBeGreaterThanOrEqual(24);
        const distFromCenter = Math.hypot(node.x - BUBBLE_LENS_CX, node.y - BUBBLE_LENS_CY);
        expect(
          distFromCenter + node.r,
          `${scenario.name} node ${node.id} exceeded lens boundary`,
        ).toBeLessThanOrEqual(BUBBLE_LENS_INNER_RADIUS + 0.5);
      }

      // Strictly non-overlapping pairwise
      for (let i = 0; i < nodesA.length; i += 1) {
        for (let j = i + 1; j < nodesA.length; j += 1) {
          const a = nodesA[i]!;
          const b = nodesA[j]!;
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          expect(
            dist,
            `${scenario.name} overlap between ${a.id} and ${b.id}`,
          ).toBeGreaterThanOrEqual(a.r + b.r + 1.5);
        }
      }

      // Largest weight gets strictly larger bubble than smallest weight (when weights differ)
      if (scenario.weights[0]! > scenario.weights[scenario.weights.length - 1]!) {
        expect(nodesA[0]!.r).toBeGreaterThan(nodesA[nodesA.length - 1]!.r);
      }
    }
  });

  it('shortens long sector labels only inside compact small bubbles', () => {
    expect(formatBubbleSectorLabel('플랫폼·통신', 29)).toBe('플랫폼');
    expect(formatBubbleSectorLabel('플랫폼·통신', 42)).toBe('플랫폼·통신');
    expect(formatBubbleSectorLabel('기술·반도체', 48)).toBe('기술·반도체');
  });

  it('maps sector PER relative to average to 7 valuation heatmap levels and packs 9 PER bubbles cleanly', () => {
    const avg = 17.44;
    expect(resolveValuationBubbleTone(22.91, avg)).toBe('up3');
    expect(resolveValuationBubbleTone(20.96, avg)).toBe('up2');
    expect(resolveValuationBubbleTone(18.18, avg)).toBe('up1');
    expect(resolveValuationBubbleTone(17.49, avg)).toBe('flat');
    expect(resolveValuationBubbleTone(16.3, avg)).toBe('dn1');
    expect(resolveValuationBubbleTone(14.65, avg)).toBe('dn2');
    expect(resolveValuationBubbleTone(9.99, avg)).toBe('dn3');
    expect(resolveValuationBubbleTone(null, avg)).toBe('flat');
    expect(formatValuationBubbleSubLabel(25.46)).toBe('FWD 25.5');
    expect(formatValuationBubbleSubLabel(null)).toBeNull();

    const perWeights = [22.91, 22.5, 20.96, 18.18, 17.49, 16.3, 14.65, 14.0, 9.99];
    const perNodes = computeCircularBubbleLayout(
      perWeights.map((weight, idx) => ({ id: `P${idx}`, weight })),
      { minR: 35, maxR: 48 },
    );

    expect(perNodes).toHaveLength(9);
    for (const node of perNodes) {
      expect(node.r).toBeGreaterThanOrEqual(34);
      const dist = Math.hypot(node.x - BUBBLE_LENS_CX, node.y - BUBBLE_LENS_CY);
      expect(dist + node.r).toBeLessThanOrEqual(BUBBLE_LENS_INNER_RADIUS + 0.5);
    }
    for (let i = 0; i < perNodes.length; i += 1) {
      for (let j = i + 1; j < perNodes.length; j += 1) {
        const a = perNodes[i]!;
        const b = perNodes[j]!;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r + 1.5);
      }
    }
  });

  it('ranks sector rows by dollar volume or PER and identifies flow/valuation extremes', () => {
    const makeItem = (
      ticker: string,
      dollarVolume: number,
      returnPct: number,
      forwardPe: number,
    ): SectorFlowItem => ({
      ticker,
      label: ticker,
      colorHex: '#000',
      sectorCode: 'semiconductor_ai',
      price: 100,
      priceDisplay: '$100.00',
      asOf: '2026-12-01',
      periods: {
        '1d': {
          returnPct,
          returnDisplay: `${returnPct >= 0 ? '+' : ''}${returnPct.toFixed(2)}%`,
          direction: returnPct > 0 ? 'up' : returnPct < 0 ? 'down' : 'flat',
          dollarVolume,
          dollarVolumeDisplay: `$${dollarVolume}`,
          sharePct: 10,
        },
        '1w': {
          returnPct,
          returnDisplay: `${returnPct}%`,
          direction: 'flat',
          dollarVolume,
          dollarVolumeDisplay: `$${dollarVolume}`,
          sharePct: 10,
        },
        '1m': {
          returnPct,
          returnDisplay: `${returnPct}%`,
          direction: 'flat',
          dollarVolume,
          dollarVolumeDisplay: `$${dollarVolume}`,
          sharePct: 10,
        },
      },
      valuation: {
        forwardPe,
        trailingPe: forwardPe + 2,
        forwardPeDisplay: `${forwardPe.toFixed(1)}x`,
        trailingPeDisplay: `${(forwardPe + 2).toFixed(1)}x`,
        asOfDate: '2026-12-01',
      },
    });

    const flowByTicker = new Map<string, SectorFlowItem>([
      ['XLK', makeItem('XLK', 5_000_000, 2.4, 28.5)],
      ['XLF', makeItem('XLF', 8_000_000, -1.3, 14.2)],
      ['XLE', makeItem('XLE', 3_000_000, 0.8, 12.1)],
    ]);

    const flowRows = buildRankedSectorRows({
      flowByTicker,
      marketPeriod: '1d',
      reportCountBySector: new Map(),
      hasLiveItems: true,
      viewMode: 'flow',
    });
    expect(flowRows[0]?.ticker).toBe('XLF');
    expect(flowRows[1]?.ticker).toBe('XLK');
    const flowExtremes = findSectorFlowExtremes(flowRows, true);
    expect(flowExtremes.topGainer?.ticker).toBe('XLK');
    expect(flowExtremes.topLoser?.ticker).toBe('XLF');

    const perRows = buildRankedSectorRows({
      flowByTicker,
      marketPeriod: '1d',
      reportCountBySector: new Map(),
      hasLiveItems: true,
      viewMode: 'per',
    });
    expect(perRows[0]?.ticker).toBe('XLK');
    const peExtremes = findSectorPeExtremes(perRows, true);
    expect(peExtremes.highestPeRow?.ticker).toBe('XLK');
    expect(peExtremes.lowestPeRow?.ticker).toBe('XLE');
    expect(peExtremes.maxPrimaryPe).toBe(30.5);
  });

  it('hardens bubble layout options and NaN forwardPe/volume sorting (RSI Cycle 43)', () => {
    const nodes = computeCircularBubbleLayout(
      [
        { id: 'XLK', weight: Number.NaN },
        { id: 'XLF', weight: 100 },
        { id: 'XLE', weight: -50 },
      ],
      {
        cx: Number.NaN,
        cy: Number.POSITIVE_INFINITY,
        innerRadius: -10,
        inset: 999,
        minR: 60,
        maxR: 20,
      },
    );
    expect(nodes).toHaveLength(3);
    for (const n of nodes) {
      expect(Number.isFinite(n.x)).toBe(true);
      expect(Number.isFinite(n.y)).toBe(true);
      expect(Number.isFinite(n.r) && n.r > 0).toBe(true);
    }

    const nanPeItem: SectorFlowItem = {
      ticker: 'XLK',
      label: '기술',
      colorHex: '#2B5CE6',
      sectorCode: 'semiconductor_ai',
      price: 100,
      priceDisplay: '$100.00',
      asOf: '2026-12-01',
      periods: {
        '1d': {
          returnPct: Number.NaN,
          returnDisplay: '0.0%',
          direction: 'flat',
          dollarVolume: Number.NaN,
          dollarVolumeDisplay: '$0',
          sharePct: 0,
        },
        '1w': {
          returnPct: 0,
          returnDisplay: '0.0%',
          direction: 'flat',
          dollarVolume: 0,
          dollarVolumeDisplay: '$0',
          sharePct: 0,
        },
        '1m': {
          returnPct: 0,
          returnDisplay: '0.0%',
          direction: 'flat',
          dollarVolume: 0,
          dollarVolumeDisplay: '$0',
          sharePct: 0,
        },
      },
      valuation: {
        forwardPe: Number.NaN,
        trailingPe: 21.5,
        forwardPeDisplay: null,
        trailingPeDisplay: '21.5x',
        asOfDate: '2026-12-01',
      },
    };
    const perRows = buildRankedSectorRows({
      flowByTicker: new Map([['XLK', nanPeItem]]),
      marketPeriod: '1d',
      reportCountBySector: new Map(),
      hasLiveItems: true,
      viewMode: 'per',
    });
    expect(perRows[0]?.ticker).toBe('XLK');
    const extremes = findSectorPeExtremes(perRows, true);
    expect(extremes.highestPeRow?.ticker).toBe('XLK');
    expect(extremes.maxPrimaryPe).toBe(21.5);

    // Small container innerRadius must scale radii inside usableR instead of clamping at hardcoded 25px (RSI Cycle 61)
    const compactNodes = computeCircularBubbleLayout(
      [
        { id: 'XLK', weight: 100 },
        { id: 'XLF', weight: 100 },
        { id: 'XLE', weight: 100 },
        { id: 'XLV', weight: 100 },
      ],
      { innerRadius: 20, inset: 2, minR: 5, maxR: 15 },
    );
    expect(compactNodes).toHaveLength(4);
    for (const n of compactNodes) {
      expect(n.r).toBeLessThanOrEqual(18);
    }

    // Extreme finite weights (1e308) scale without overflowing totalWeight to Infinity (RSI Cycle 81)
    const extremeNodes = computeCircularBubbleLayout([
      { id: 'XLK', weight: 1e308 },
      { id: 'XLF', weight: 1e308 },
      { id: 'XLE', weight: 5e307 },
    ]);
    expect(extremeNodes).toHaveLength(3);
    expect(extremeNodes[0]!.r).toBeGreaterThan(extremeNodes[2]!.r);
    expect(Math.abs(extremeNodes[0]!.r - extremeNodes[1]!.r)).toBeLessThanOrEqual(0.2);

    // Cycle 105: non-array & nullish item guards + zero -0 coordinate normalization
    expect(computeCircularBubbleLayout(null as unknown as never)).toEqual([]);
    const originNodes = computeCircularBubbleLayout([{ id: 'XLK', weight: 100 }], {
      cx: 0,
      cy: 0,
      innerRadius: 60,
    });
    expect(originNodes).toHaveLength(1);
    expect(Object.is(originNodes[0]!.x, -0)).toBe(false);
    expect(Object.is(originNodes[0]!.y, -0)).toBe(false);
    expect(findSectorPeExtremes(null as unknown as never, true).maxPrimaryPe).toBe(0);
  });

  it('resolves return leader with all-down defense fallback, share shifts, breadth bar, and volume activity tone', () => {
    const makeItem = (
      ticker: string,
      dollarVolume: number,
      returnPct: number,
      shareDeltaPp?: number,
    ): SectorFlowItem => ({
      ticker,
      label: ticker,
      colorHex: '#000',
      sectorCode: 'semiconductor_ai',
      price: 100,
      priceDisplay: '$100.00',
      asOf: '2026-12-24',
      periods: {
        '1d': {
          returnPct,
          returnDisplay: `${returnPct > 0 ? '+' : ''}${returnPct.toFixed(2)}%`,
          direction: returnPct > 0 ? 'up' : returnPct < 0 ? 'down' : 'flat',
          dollarVolume,
          dollarVolumeDisplay: `$${dollarVolume}`,
          sharePct: 10,
          ...(shareDeltaPp !== undefined ? { shareDeltaPp } : {}),
        },
        '1w': { returnPct: 0, returnDisplay: '0.00%', direction: 'flat', dollarVolume, dollarVolumeDisplay: `$${dollarVolume}`, sharePct: 10 },
        '1m': { returnPct: 0, returnDisplay: '0.00%', direction: 'flat', dollarVolume, dollarVolumeDisplay: `$${dollarVolume}`, sharePct: 10 },
      },
    });

    // Mixed day: positive return leader (isDefense = false)
    const mixedRows = buildRankedSectorRows({
      flowByTicker: new Map([
        ['XLK', makeItem('XLK', 5_000_000, 1.4, 2.5)],
        ['XLE', makeItem('XLE', 8_000_000, -0.8, 3.2)],
        ['XLV', makeItem('XLV', 4_000_000, -1.9, -2.1)],
      ]),
      marketPeriod: '1d',
      reportCountBySector: new Map(),
      hasLiveItems: true,
      viewMode: 'flow',
    });
    const mixedLeader = findBestReturnSector(mixedRows, true);
    expect(mixedLeader.row?.ticker).toBe('XLK');
    expect(mixedLeader.isDefense).toBe(false);

    // All-down day: least-declining sector selected as defense leader (isDefense = true)
    const allDownRows = buildRankedSectorRows({
      flowByTicker: new Map([
        ['XLK', makeItem('XLK', 9_000_000, -2.4)],
        ['XLU', makeItem('XLU', 3_000_000, -0.18)],
        ['XLF', makeItem('XLF', 6_000_000, -1.25)],
      ]),
      marketPeriod: '1d',
      reportCountBySector: new Map(),
      hasLiveItems: true,
      viewMode: 'flow',
    });
    const defenseLeader = findBestReturnSector(allDownRows, true);
    expect(defenseLeader.row?.ticker).toBe('XLU');
    expect(defenseLeader.isDefense).toBe(true);

    // All-flat day tie-breaking prefers higher dollar volume (rankedRows order)
    const allFlatRows = buildRankedSectorRows({
      flowByTicker: new Map([
        ['XLF', makeItem('XLF', 9_000_000, 0)],
        ['XLB', makeItem('XLB', 2_000_000, 0)],
      ]),
      marketPeriod: '1d',
      reportCountBySector: new Map(),
      hasLiveItems: true,
      viewMode: 'flow',
    });
    const flatLeader = findBestReturnSector(allFlatRows, true);
    expect(flatLeader.row?.ticker).toBe('XLF');
    expect(flatLeader.isDefense).toBe(true);

    // Guards for no live flow / invalid inputs
    expect(findBestReturnSector(mixedRows, false)).toEqual({ row: null, isDefense: false });
    expect(findBestReturnSector([], true)).toEqual({ row: null, isDefense: false });

    // Share shift matching + null/unknown ticker safety
    const matched = resolveShareShiftRows(mixedRows, {
      topShareGain: {
        ticker: 'XLE',
        label: '에너지',
        colorHex: '#C87D18',
        sectorCode: 'power_energy',
        deltaPp: 3.2,
        deltaDisplay: '+3.2%p',
      },
      topShareLoss: {
        ticker: 'XLV',
        label: '바이오·헬스',
        colorHex: '#1E8A7A',
        sectorCode: 'bio_health',
        deltaPp: -2.1,
        deltaDisplay: '-2.1%p',
      },
    });
    expect(matched.shareGain?.row.ticker).toBe('XLE');
    expect(matched.shareGain?.deltaDisplay).toBe('+3.2%p');
    expect(matched.shareLoss?.row.ticker).toBe('XLV');
    expect(matched.shareLoss?.deltaDisplay).toBe('-2.1%p');
    expect(resolveShareShiftRows(mixedRows, null)).toEqual({ shareGain: null, shareLoss: null });
    expect(
      resolveShareShiftRows(mixedRows, {
        topShareGain: {
          ticker: 'UNKNOWN',
          label: '미등록',
          colorHex: '#000',
          sectorCode: 'macro_shift',
          deltaPp: 1.0,
          deltaDisplay: '+1.0%p',
        },
        topShareLoss: null,
      }),
    ).toEqual({ shareGain: null, shareLoss: null });

    // Breadth bar percentage calculation & edge cases
    expect(computeBreadthBarPcts(9, 0, 0)).toEqual({ upPct: 100, flatPct: 0, downPct: 0, total: 9 });
    const mixedBreadth = computeBreadthBarPcts(6, 1, 2);
    expect(mixedBreadth.total).toBe(9);
    expect(mixedBreadth.upPct).toBeCloseTo(66.666, 2);
    expect(mixedBreadth.flatPct).toBeCloseTo(11.111, 2);
    expect(mixedBreadth.downPct).toBeCloseTo(22.222, 2);
    expect(computeBreadthBarPcts(0, 0, 0)).toEqual({ upPct: 0, flatPct: 0, downPct: 0, total: 0 });
    expect(computeBreadthBarPcts(-3, Number.NaN, 0)).toEqual({
      upPct: 0,
      flatPct: 0,
      downPct: 0,
      total: 0,
    });

    // Volume activity text class thresholds
    expect(volumeActivityTextClass(15)).toBe('text-[var(--accent-ink)]');
    expect(volumeActivityTextClass(0)).toBe('text-[var(--ink-secondary)]');
    expect(volumeActivityTextClass(-39.1)).toBe('text-[var(--ink-muted)]');
    expect(volumeActivityTextClass(undefined)).toBe('text-[var(--ink-muted)]');
  });

  it('enforces a proportional 6:4 bubble-map-to-legend grid ratio in SignatureDonut within line budget', () => {
    const donutPath = fileURLToPath(
      new URL('../src/components/SignatureDonut.tsx', import.meta.url),
    );
    const donutSrc = readFileSync(donutPath, 'utf-8');
    const lineCount = donutSrc.split(/\r?\n/).length;

    expect(lineCount).toBeLessThanOrEqual(800);
    expect(donutSrc).toContain('grid grid-cols-1 items-center gap-5');
    expect(donutSrc).toContain('@[480px]:grid-cols-[minmax(0,58fr)_minmax(0,42fr)]');
    expect(donutSrc).toContain('@[480px]:gap-4');
    expect(donutSrc).toContain('@[520px]:grid-cols-[minmax(0,60fr)_minmax(0,40fr)]');
    expect(donutSrc).toContain('@[520px]:gap-5');
    expect(donutSrc).toContain('@[640px]:grid-cols-[minmax(0,6fr)_minmax(0,4fr)]');
    expect(donutSrc).toContain('@[640px]:gap-6');
    expect(donutSrc).toContain('aspect-square w-full max-w-[308px] min-w-0');
    expect(donutSrc).toContain('className="block h-full w-full overflow-visible"');
    expect(donutSrc).toContain('className="lg:mt-auto"');
    expect(donutSrc).not.toContain('@[640px]:grid-cols-[316px_minmax(268px,308px)]');
    expect(donutSrc).not.toContain('@[640px]:justify-between');

    const legendPath = fileURLToPath(
      new URL('../src/components/ProportionLegendList.tsx', import.meta.url),
    );
    const legendSrc = readFileSync(legendPath, 'utf-8');
    expect(legendSrc).toContain('min-w-0');
    expect(legendSrc).toContain('whitespace-nowrap');
    expect(legendSrc).toContain('truncate');
  });
});
