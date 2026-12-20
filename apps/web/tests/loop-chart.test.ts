import { describe, expect, it } from 'vitest';
import { parseChartBlock, renderSafeMarkdown } from '../src/lib/markdown.js';
import {
  renderChartFallbackHtml,
  renderLogBarChartHtml,
  renderLoopChartHtml,
  renderStackedBarChartHtml,
} from '../src/lib/markdown-chart-extra.js';
import {
  renderBarChartHtml,
  renderLineChartHtml,
  renderMultiLineChartHtml,
} from '../src/lib/markdown-chart-render.js';
import {
  escapeHtmlAttr,
  formatChartNumber,
  renderMixedMonoSvgText,
  sliceUtf16Safe,
  type ChartTone,
} from '../src/lib/markdown-chart-types.js';

describe('editorial loop diagram (```chart type: loop)', () => {
  const sampleLoopBlock = `type: loop
title: AI 자금 순환 구조
center: 순환 | alt=역회전
modes: 지금 (투자 유입), 투자금이 줄면
external: 밖에서 들어오는 돈 | 일반 기업·소비자 AI 결제 | status=투자비 대비 부족 | alt_status=단독 지탱 시험대
1. 투자자 · 빅테크: 본업 현금 + 회사채 조달로 AI 기업 투자 | tag=자금 공급 | tone=primary | arrow=투자금 | alt_tag=지출 축소 | alt_desc=현금흐름 적자 부담으로 투자 조절 | alt_arrow=투자 감소 | alt_tone=pressure
2. AI 모델 기업: 오픈AI 연 450억 달러 소진 · 앤트로픽 매출 58% 연산비 | tag=현금 소진 | tone=watch | arrow=서버 사용료 | alt_tag=예산 긴축 | alt_desc=고비용 서버 사용 축소 | alt_arrow=사용료 축소 | alt_tone=pressure
3. 빅테크 클라우드: AWS·Azure·구글 클라우드 매출 계상 뒤 칩 재구매 | tag=매출 계상 | tone=primary | arrow=칩 구매 | alt_tag=성장 둔화 | alt_desc=클라우드 매출 둔화 → 설비투자 하향 | alt_arrow=발주 둔화 | alt_tone=pressure
4. 칩 공급사: 엔비디아·브로드컴·TSMC·HBM에 매출 집중 | tag=현금 선점 | tone=teal | arrow=서버 증설 · 재투자 | alt_tag=주문 조정 | alt_desc=빅테크 발주 둔화 시 공급망 영향 | alt_arrow=감가상각 누적 | alt_tone=watch
note: 투자금이 1→2→3→4로 돌며 매출과 칩 주문이 커진다. | alt=1번 자금이 줄면 2→3→4로 연쇄 둔화가 온다.`;

  it('parses a 4-node interactive loop chart with modes, external strip, and alt states', () => {
    const parsed = parseChartBlock(sampleLoopBlock);
    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('loop');
    expect(parsed?.loop?.modes).toEqual(['지금 (투자 유입)', '투자금이 줄면']);
    expect(parsed?.loop?.center).toBe('순환');
    expect(parsed?.loop?.altCenter).toBe('역회전');
    expect(parsed?.loop?.external).toEqual({
      label: '밖에서 들어오는 돈',
      desc: '일반 기업·소비자 AI 결제',
      status: '투자비 대비 부족',
      altStatus: '단독 지탱 시험대',
    });
    expect(parsed?.loop?.nodes).toHaveLength(4);
    expect(parsed?.loop?.nodes[0]?.altTone).toBe('pressure');
    expect(parsed?.loop?.altNote).toBe('1번 자금이 줄면 2→3→4로 연쇄 둔화가 온다.');
  });

  it('renders trusted loop markup with dual base/alt spans and escapes HTML safely', () => {
    const md = `\`\`\`chart\n${sampleLoopBlock}\n\`\`\``;
    const { html } = renderSafeMarkdown(md);
    expect(html).toContain('data-editorial-chart="loop"');
    expect(html).toContain('data-loop-interactive="true"');
    expect(html).toContain('data-loop-tab="base"');
    expect(html).toContain('data-loop-tab="alt"');
    expect(html).toContain('data-has-external="true"');
    expect(html).toContain('data-loop-area="ext"');
    expect(html).toContain('data-loop-area="aext"');
    expect(html).toContain('외부 유입');
    expect(html).toContain('class="loop-base"');
    expect(html).toContain('class="loop-alt"');
    expect(html).not.toContain('data-editorial-chart="fallback"');

    const xssMd = `\`\`\`chart
type: loop
title: <script>alert(1)</script>
1. A: <img src=x onerror=alert(1)> | tag=<b>t</b> | arrow=a
2. B: desc2 | arrow=b
3. C: desc3 | arrow=c
4. D: desc4 | arrow=d
\`\`\``;
    const xssOut = renderSafeMarkdown(xssMd).html;
    expect(xssOut).toContain('data-editorial-chart="loop"');
    expect(xssOut).not.toContain('<script>');
    expect(xssOut).not.toContain('<img');
  });

  it('falls back cleanly when fewer than 4 nodes are provided', () => {
    const badMd = `\`\`\`chart
type: loop
title: 부족한 노드
1. 하나: 설명
2. 둘: 설명
\`\`\``;
    const { html } = renderSafeMarkdown(badMd);
    expect(html).toContain('data-editorial-chart="fallback"');
  });

  it('guards all chart renderers against NaN, Infinity, empty/zero-total, and extreme decade edge cases (RSI Cycle 34)', () => {
    // 1. Bar chart filters non-finite values and returns empty string when none remain
    expect(
      renderBarChartHtml({
        type: 'bar',
        title: 'NaN Bar',
        unit: '',
        source: '',
        points: [{ label: 'A', value: Number.NaN }],
      }),
    ).toBe('');
    const barHtml = renderBarChartHtml({
      type: 'bar',
      title: 'Mixed Bar',
      unit: '%',
      source: '',
      points: [
        { label: 'Valid', value: 12 },
        { label: 'Bad', value: Number.POSITIVE_INFINITY },
      ],
    });
    expect(barHtml).toContain('data-editorial-chart="bar"');
    expect(barHtml).not.toContain('NaN');
    expect(barHtml).not.toContain('Infinity');

    // 2. Line chart handles empty/non-finite and constant identical-min-max series safely
    expect(
      renderLineChartHtml({
        type: 'line',
        title: 'Empty Line',
        unit: '',
        source: '',
        points: [{ label: 'Q1', value: Number.NaN }],
      }),
    ).toBe('');
    const flatLineHtml = renderLineChartHtml({
      type: 'line',
      title: 'Flat Line',
      unit: 'USD',
      source: '',
      points: [
        { label: 'Q1', value: 100 },
        { label: 'Q2', value: 100 },
      ],
    });
    expect(flatLineHtml).toContain('<polyline');
    expect(flatLineHtml).not.toContain('NaN');

    // 3. Multi-line chart handles all-null / non-finite series without Infinity/NaN SVG coordinates
    expect(
      renderMultiLineChartHtml({
        type: 'multi-line',
        title: 'All Null Multi',
        unit: '',
        source: '',
        series: [
          { label: 'S1', tone: 'primary' },
          { label: 'S2', tone: 'pressure' },
        ],
        points: [{ label: '2025', value: 0, values: [null, Number.NaN] }],
      }),
    ).toBe('');

    // 4. Log-bar chart rejects non-positive/NaN values and caps extreme 25-decade grid lines
    expect(
      renderLogBarChartHtml({
        type: 'log-bar',
        title: 'Zero Log',
        unit: '',
        source: '',
        points: [
          { label: 'Zero', value: 0 },
          { label: 'Neg', value: -50 },
          { label: 'Nan', value: Number.NaN },
        ],
      }),
    ).toBe('');
    const extremeLogHtml = renderLogBarChartHtml({
      type: 'log-bar',
      title: 'Extreme Span',
      unit: '',
      source: '',
      points: [
        { label: 'Tiny', value: 1e-4 },
        { label: 'Huge', value: 1e22 },
      ],
    });
    expect(extremeLogHtml).toContain('data-editorial-chart="log-bar"');
    expect(extremeLogHtml).not.toContain('NaN');
    expect(extremeLogHtml).not.toContain('Infinity');
    expect((extremeLogHtml.match(/<line /g) ?? []).length).toBeLessThanOrEqual(12);

    // 5. Stacked-bar chart prevents 0/0 -> flex: NaN when a column sums to 0 or contains non-finite values
    const stackedHtml = renderStackedBarChartHtml({
      type: 'stacked-bar',
      title: 'Zero Col Stacked',
      unit: '만 원',
      source: '',
      points: [],
      stacked: [
        {
          label: 'ZeroCol',
          segments: [
            { value: 0, label: 'A', tone: 'primary' },
            { value: Number.NaN, label: 'B', tone: 'muted' },
          ],
        },
        {
          label: 'NormalCol',
          segments: [{ value: 100, label: 'C', tone: 'teal' }],
        },
      ],
    });
    expect(stackedHtml).toContain('data-editorial-chart="stacked-bar"');
    expect(stackedHtml).not.toContain('NaN');
    expect(stackedHtml).not.toContain('Infinity');

    // 6. Multi-line chart with baseline + non-finite values in trailing points never emits NaN in SVG or aria-label (RSI Cycle 48)
    const multiWithBaselineAndNan = renderMultiLineChartHtml({
      type: 'multi-line',
      title: 'Mixed Multi',
      unit: '%',
      source: '',
      baseline: { value: 50, label: '기준 50%' },
      series: [
        { label: 'A', tone: 'primary' },
        { label: 'B', tone: 'pressure' },
      ],
      points: [
        { label: '2025', value: 45, values: [45, 55] },
        { label: '2026', value: 60, values: [60, Number.NaN] },
      ],
    });
    expect(multiWithBaselineAndNan).toContain('data-editorial-chart="multi-line"');
    expect(multiWithBaselineAndNan).not.toContain('NaN');
    expect(multiWithBaselineAndNan).not.toContain('Infinity');
  });

  it('prevents extreme-magnitude Infinity/NaN SVG coordinates, NaN baselines, -0 labels, log-bar 10^n ticks, stacked-bar tone XSS, and huge stacked blocks (RSI Cycle 62)', () => {
    expect(formatChartNumber(-0)).toBe('0');
    expect(formatChartNumber(-0.001)).toBe('0');

    // Extreme finite values [-1e308, 1e308] must never overflow span -> Infinity -> NaN
    for (const html of [
      renderBarChartHtml({
        type: 'bar',
        title: 'Extreme Bar',
        unit: '',
        source: '',
        points: [
          { label: 'Min', value: -1e308 },
          { label: 'Max', value: 1e308 },
        ],
      }),
      renderLineChartHtml({
        type: 'line',
        title: 'Extreme Line',
        unit: '',
        source: '',
        points: [
          { label: 'A', value: -1e308 },
          { label: 'B', value: 1e308 },
        ],
      }),
      renderMultiLineChartHtml({
        type: 'multi-line',
        title: 'Broken Baseline Multi',
        unit: '',
        source: '',
        baseline: { value: Number.NaN, label: '깨진 기준선' },
        series: [
          { label: 'S1', tone: 'primary' },
          { label: 'S2', tone: 'pressure' },
        ],
        points: [
          { label: 'T1', value: -1e308, values: [-1e308, 1e308] },
          { label: 'T2', value: 1e308, values: [1e308, -1e308] },
        ],
      }),
    ]) {
      expect(html).not.toBe('');
      expect(html).not.toContain('NaN');
      expect(html).not.toContain('Infinity');
    }

    // Sub-0.01 and >1e12 log-bar ticks render crisp 10^exp notation instead of bogus "0"
    const subDecimalLog = renderLogBarChartHtml({
      type: 'log-bar',
      title: 'Small Log',
      unit: '',
      source: '',
      points: [
        { label: 'Tiny', value: 1e-4 },
        { label: 'Small', value: 1e-2 },
      ],
    });
    expect(subDecimalLog).toContain('10^-5');
    expect(subDecimalLog).not.toContain('NaN');

    // Stacked-bar sanitizes unvalidated data-tone attributes and avoids Infinity/Infinity=NaN
    const xssStacked = renderStackedBarChartHtml({
      type: 'stacked-bar',
      title: 'Tone XSS',
      unit: '',
      source: '',
      points: [],
      stacked: [
        {
          label: 'Col1',
          tone: '" onmouseover="alert(1)' as ChartTone,
          result: '결과',
          segments: [
            { value: 1e308, label: 'A', tone: '"><script>1</script>' as ChartTone },
            { value: 1e308, label: 'B', tone: 'teal' },
          ],
        },
        {
          label: 'Col2',
          segments: [{ value: 1e308, label: 'C', tone: 'primary' }],
        },
      ],
    });
    expect(xssStacked).not.toContain('onmouseover');
    expect(xssStacked).not.toContain('<script>');
    expect(xssStacked).not.toContain('NaN');
    expect(xssStacked).toContain('data-tone="muted"');
    expect(xssStacked).toContain('data-tone="primary"');

    // parseChartBlock caps stacked-bar columns and segments at 8 each
    const manyStackedLines = Array.from({ length: 14 }, (_, c) => {
      const segs = Array.from({ length: 12 }, (_, s) => `${s + 1}/S${s}/primary`).join(' + ');
      return `Col${c}: ${segs}`;
    }).join('\n');
    const parsedCapped = parseChartBlock(`type: stacked-bar\ntitle: Capped\n${manyStackedLines}`);
    expect(parsedCapped?.stacked).toHaveLength(8);
    expect(parsedCapped?.stacked?.[0]?.segments).toHaveLength(8);

    // High-magnitude narrow-span multi-line series never emits duplicate ULP-collapsed Y ticks (RSI Cycle 74)
    const highMagMulti = renderMultiLineChartHtml({
      type: 'multi-line',
      title: 'High Mag',
      unit: '',
      source: '',
      series: [
        { label: 'S1', tone: 'primary' },
        { label: 'S2', tone: 'pressure' },
      ],
      points: [
        { label: 'T1', value: 1e16, values: [1e16, 1e16] },
        { label: 'T2', value: 1e16 + 4, values: [1e16 + 4, 1e16] },
      ],
    });
    expect(highMagMulti).not.toContain('NaN');
    const yTicks = [
      ...highMagMulti.matchAll(
        /<text x="[^"]+" y="[^"]+" text-anchor="end" fill="var\(--ink-muted\)" font-size="11" class="font-mono-num">([^<]+)<\/text>/g,
      ),
    ].map((m) => m[1]);
    expect(yTicks.length).toBeGreaterThanOrEqual(1);
    expect(yTicks.length).toBeLessThan(8);
  });

  it('truncates chart labels and metadata without splitting UTF-16 surrogate pairs (RSI Cycle 80)', () => {
    const emojiBoundary = `${'a'.repeat(11)}📈끝`;
    expect(sliceUtf16Safe(emojiBoundary, 12)).toBe('a'.repeat(11));
    expect(sliceUtf16Safe(emojiBoundary, 13)).toBe(`${'a'.repeat(11)}📈`);
    expect(sliceUtf16Safe(emojiBoundary, 0)).toBe('');

    const parsed = parseChartBlock(
      [
        'type: line',
        `title: ${'가'.repeat(139)}🚀초과`,
        `${emojiBoundary}: 10`,
        '2026: 20',
      ].join('\n'),
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.title.isWellFormed()).toBe(true);
    expect(parsed!.title).toBe('가'.repeat(139));

    const lineHtml = renderLineChartHtml(parsed!);
    expect(lineHtml.isWellFormed()).toBe(true);

    const multiHtml = renderMultiLineChartHtml({
      type: 'multi-line',
      title: 'Surrogate Test',
      unit: '%',
      source: '',
      series: [
        { label: 'A', tone: 'primary' },
        { label: 'B', tone: 'pressure' },
      ],
      points: [
        { label: emojiBoundary, value: 10, values: [10, 20] },
        { label: '2026', value: 15, values: [15, 25] },
      ],
    });
    expect(multiHtml.isWellFormed()).toBe(true);
  });

  it('guards non-string chart helpers, CR line endings, -0 normalization, formatted aria labels, and empty stacked columns (RSI Cycle 93)', () => {
    expect(escapeHtmlAttr(null as unknown as string)).toBe('');
    expect(renderMixedMonoSvgText(undefined as unknown as string)).toBe('');
    expect(sliceUtf16Safe(null as unknown as string, 5)).toBe('');
    expect(sliceUtf16Safe('abc', Number.NaN)).toBe('');
    expect(sliceUtf16Safe('abc', Number.POSITIVE_INFINITY)).toBe('abc');
    expect(sliceUtf16Safe('abc', Number.NEGATIVE_INFINITY)).toBe('');

    // Standalone \r line endings + -0 normalized to +0 in parseChartBlock
    const parsedCr = parseChartBlock('type: bar\rtitle: 음수영\rA: -0\rB: 1200');
    expect(parsedCr).not.toBeNull();
    expect(Object.is(parsedCr!.points[0]!.value, 0)).toBe(true);
    expect(parsedCr!.points[1]!.value).toBe(1200);

    // Bar & line aria-labels format numbers cleanly without -0
    const barAria = renderBarChartHtml({
      type: 'bar',
      title: 'Bar Aria',
      unit: '원',
      source: '',
      points: [
        { label: 'Zero', value: -0 },
        { label: 'Big', value: 1200 },
      ],
    });
    expect(barAria).toContain('aria-label="Zero: 0 원"');
    expect(barAria).toContain('aria-label="Big: 1,200 원"');
    expect(barAria).not.toContain('-0');

    const lineAria = renderLineChartHtml({
      type: 'line',
      title: 'Line Aria',
      unit: '%',
      source: '',
      points: [
        { label: 'Q1', value: -0 },
        { label: 'Q2', value: 1250.5 },
      ],
    });
    expect(lineAria).toContain('Q1 0 %, Q2 1,250.5 %');
    expect(lineAria).not.toContain('-0');

    // Stacked-bar filters out columns with empty or missing segments before checking length < 2
    expect(
      renderStackedBarChartHtml({
        type: 'stacked-bar',
        title: 'Sparse',
        unit: '',
        source: '',
        points: [],
        stacked: [
          { label: 'EmptyCol', segments: [] },
          { label: 'ValidCol', segments: [{ value: 10, label: 'A', tone: 'primary' }] },
        ],
      }),
    ).toBe('');

    // RSI Cycle 107: nullish specs, non-array points/series/stacked/nodes, malformed loop.modes, and non-string fallback body
    expect(renderBarChartHtml(null as unknown as Parameters<typeof renderBarChartHtml>[0])).toBe('');
    expect(renderLineChartHtml({ type: 'line', title: '', unit: '', source: '', points: null as unknown as [] })).toBe('');
    expect(
      renderMultiLineChartHtml({
        type: 'multi-line',
        title: '',
        unit: '',
        source: '',
        series: null as unknown as [],
        points: null as unknown as [],
      }),
    ).toBe('');
    expect(renderLogBarChartHtml({ type: 'log-bar', title: '', unit: '', source: '', points: [null as never] })).toBe('');
    expect(renderStackedBarChartHtml({ type: 'stacked-bar', title: '', unit: '', source: '', points: [], stacked: [null as never] })).toBe('');
    expect(
      renderLoopChartHtml({
        type: 'loop',
        title: 'Bad Modes',
        unit: '',
        source: '',
        points: [],
        loop: {
          modes: ['only-one'] as unknown as [string, string],
          nodes: [
            { title: '1', desc: 'a', tone: 'primary' },
            { title: '2', desc: 'b', tone: 'primary' },
            { title: '3', desc: 'c', tone: 'primary' },
            { title: '4', desc: 'd', tone: 'primary' },
          ],
        },
      }),
    ).not.toContain('data-loop-interactive="true"');
    expect(renderLoopChartHtml({ type: 'loop', title: '', unit: '', source: '', points: [], loop: { nodes: [null as never, null as never, null as never, null as never] } })).toContain('data-editorial-chart="fallback"');
    expect(renderChartFallbackHtml(null as unknown as string)).toContain('<pre><code></code></pre>');
  });
});
