import { describe, expect, it } from 'vitest';
import {
  BUBBLE_LENS_CX,
  BUBBLE_LENS_CY,
  BUBBLE_LENS_INNER_RADIUS,
  computeCircularBubbleLayout,
  formatBubbleSectorLabel,
  formatValuationBubbleSubLabel,
  resolveSectorBubbleTone,
  resolveValuationBubbleTone,
} from '../src/lib/sector-bubble-layout.js';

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
    expect(formatValuationBubbleSubLabel(25.46)).toBe('후행 25.5');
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
});
