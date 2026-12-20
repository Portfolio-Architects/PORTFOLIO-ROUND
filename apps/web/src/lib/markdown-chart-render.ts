import {
  escapeHtmlAttr,
  escapeHtmlText,
  formatChartNumber,
  renderChartFooterHtml,
  renderMixedMonoSvgText,
  resolveLogBarToneColor,
  sliceUtf16Safe,
  type ChartAxis,
  type ParsedChartSpec,
} from './markdown-chart-types.js';

const MAX_LINEAR_CHART_MAGNITUDE = 1e150;

function clampLinearValue(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(-MAX_LINEAR_CHART_MAGNITUDE, Math.min(MAX_LINEAR_CHART_MAGNITUDE, val));
}

export function renderBarChartHtml(spec: ParsedChartSpec): string {
  const points = Array.isArray(spec?.points)
    ? spec.points.filter((p) => p && typeof p === 'object' && Number.isFinite(p.value))
    : [];
  if (points.length === 0) return '';
  const values = points.map((p) => clampLinearValue(p.value));
  const minVal = Math.min(0, ...values);
  const maxVal = Math.max(0, ...values);
  const hasNegative = minVal < 0;
  const span = maxVal - minVal || 1;
  const zeroPct = hasNegative ? ((-minVal) / span) * 100 : 0;

  const rowsHtml = points
    .map((pt) => {
      const safeVal = clampLinearValue(pt.value);
      const isNeg = safeVal < 0;
      const pctWidth = hasNegative
        ? (Math.abs(safeVal) / span) * 100
        : maxVal > 0
          ? (Math.max(0, safeVal) / maxVal) * 100
          : 0;
      const minVisWidth = pt.value === 0 ? 0 : 1.5;
      let leftPct = 0;
      let barWidth = Math.max(minVisWidth, Math.min(100, pctWidth));
      if (hasNegative) {
        if (isNeg) {
          barWidth = Math.min(100, barWidth);
          leftPct = Math.max(0, zeroPct - barWidth);
          barWidth = Math.min(barWidth, 100 - leftPct);
        } else {
          leftPct = Math.min(100, Math.max(0, zeroPct));
          barWidth = Math.min(barWidth, Math.max(0, 100 - leftPct));
        }
      }
      const fillColor = pt.tone
        ? resolveLogBarToneColor(pt.tone)
        : isNeg
          ? 'var(--semantic-pressure)'
          : 'var(--sector-cobalt)';
      const formattedNum = pt.display ? pt.display : formatChartNumber(pt.value);
      const unitHtml = !pt.display && spec.unit ? ` <span>${escapeHtmlText(spec.unit)}</span>` : '';
      const ariaVal = pt.display || `${formatChartNumber(pt.value)}${spec.unit ? ` ${spec.unit}` : ''}`;

      return `<div class="editorial-bar-row">
        <div class="editorial-bar-meta">
          <span class="editorial-bar-label">${escapeHtmlText(pt.label)}</span>
          <span class="editorial-bar-value tabular-num">${pt.display ? renderMixedMonoHtmlText(pt.display) : `<span class="font-mono-num">${formattedNum}</span>${unitHtml}`}</span>
        </div>
        <div class="editorial-bar-track" role="img" aria-label="${escapeHtmlAttr(`${pt.label}: ${ariaVal}`)}">
          ${hasNegative ? `<span class="editorial-bar-zero" style="left:${zeroPct.toFixed(2)}%"></span>` : ''}
          <span class="editorial-bar-fill" style="left:${leftPct.toFixed(2)}%;width:${barWidth.toFixed(2)}%;background-color:${fillColor}"></span>
        </div>
      </div>`;
    })
    .join('');

  return `<figure class="editorial-chart" data-editorial-chart="bar">
    <figcaption class="editorial-chart-header">
      <div class="editorial-chart-title">${escapeHtmlText(spec.title || '데이터 비교 차트')}</div>
      ${spec.unit ? `<span class="editorial-chart-unit">단위: ${escapeHtmlText(spec.unit)}</span>` : ''}
    </figcaption>
    <div class="editorial-bar-list">${rowsHtml}</div>
    ${renderChartFooterHtml(spec)}
  </figure>`;
}

function renderMixedMonoHtmlText(rawText: string): string {
  if (typeof rawText !== 'string' || !rawText) return '';
  const parts = rawText.split(/(\d[\d.,~+%-]*)/g);
  return parts
    .filter((part) => part.length > 0)
    .map((part) =>
      /^\d/.test(part)
        ? `<span class="font-mono-num">${escapeHtmlText(part)}</span>`
        : escapeHtmlText(part),
    )
    .join('');
}

function computeNiceAxisBounds(rawMin: number, rawMax: number, desiredTicks = 4): {
  min: number;
  max: number;
  ticks: number[];
} {
  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
    return { min: 0, max: 10, ticks: [10, 5, 0] };
  }
  const lo = clampLinearValue(Math.min(rawMin, rawMax));
  const hi = clampLinearValue(Math.max(rawMin, rawMax));
  if (lo === hi) {
    const delta = Math.abs(lo) > 0 ? Math.abs(lo) * 0.15 : 10;
    const min = Math.floor(lo - delta);
    const max = Math.ceil(hi + delta);
    return { min, max, ticks: [max, (min + max) / 2, min] };
  }

  const rawSpan = hi - lo;
  const paddedMin = lo >= 0 ? Math.max(0, lo - rawSpan * 0.12) : lo - rawSpan * 0.12;
  const paddedMax = hi + rawSpan * 0.14;
  const approxStep = Math.max(1e-9, (paddedMax - paddedMin) / Math.max(2, desiredTicks));
  const magnitude = 10 ** Math.floor(Math.log10(approxStep));
  const norm = approxStep / magnitude;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceNorm * magnitude;

  const min = Math.floor(paddedMin / step) * step;
  const max = Math.ceil(paddedMax / step) * step;
  const ticks: number[] = [];
  for (let t = max; t >= min - step * 0.001; t -= step) {
    const rounded = Number(t.toFixed(6));
    const safeTick = Object.is(rounded, -0) ? 0 : rounded;
    if (ticks.length > 0 && ticks[ticks.length - 1] === safeTick) break;
    ticks.push(safeTick);
    if (ticks.length >= 8) break;
  }
  return { min, max, ticks };
}

function computeAlignedAxisBounds(
  rawMin: number,
  rawMax: number,
  intervals = 4,
): { min: number; max: number; ticks: number[] } {
  const safeIntervals =
    Number.isFinite(intervals) && intervals >= 1 ? Math.min(12, Math.floor(intervals)) : 4;
  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
    const fallbackTicks: number[] = [];
    for (let i = safeIntervals; i >= 0; i -= 1) fallbackTicks.push(i * 2.5);
    return { min: 0, max: safeIntervals * 2.5, ticks: fallbackTicks };
  }
  let lo = clampLinearValue(Math.min(rawMin, rawMax));
  let hi = clampLinearValue(Math.max(rawMin, rawMax));
  if (lo === hi) {
    const delta = Math.abs(lo) > 0 ? Math.abs(lo) * 0.2 : 10;
    lo -= delta;
    hi += delta;
  }

  const rawSpan = hi - lo;
  const paddedMin = lo >= 0 ? Math.max(0, lo - rawSpan * 0.12) : lo - rawSpan * 0.12;
  const paddedMax = hi + rawSpan * 0.08;
  const approxStep = Math.max(1e-9, (paddedMax - paddedMin) / Math.max(2, safeIntervals));
  const magnitude = 10 ** Math.floor(Math.log10(approxStep));
  const niceMultipliers = [1, 2, 2.5, 5, 10, 20, 25, 50];

  let step = approxStep;
  let min = Math.floor(paddedMin / step) * step;
  for (const mult of niceMultipliers) {
    const candStep = mult * magnitude;
    if (candStep < approxStep * 0.999) continue;
    const candMin = Math.floor(paddedMin / candStep) * candStep;
    const candMax = candMin + candStep * safeIntervals;
    if (candMax >= paddedMax - candStep * 0.001) {
      step = candStep;
      min = candMin;
      break;
    }
  }

  const max = min + step * safeIntervals;
  const ticks: number[] = [];
  for (let i = safeIntervals; i >= 0; i -= 1) {
    const rounded = Number((min + step * i).toFixed(6));
    ticks.push(Object.is(rounded, -0) ? 0 : rounded);
  }
  return { min, max, ticks };
}

export function renderMultiLineChartHtml(spec: ParsedChartSpec): string {
  const seriesList = Array.isArray(spec?.series)
    ? spec.series.filter((s) => Boolean(s && typeof s === 'object'))
    : [];
  const points = Array.isArray(spec?.points)
    ? spec.points.filter((p) => Boolean(p && typeof p === 'object'))
    : [];
  if (seriesList.length === 0 || points.length === 0) return '';
  const rawSeriesMeta = seriesList.map((s) => ({
    label: s.label,
    color: resolveLogBarToneColor(s.tone),
    axis: (s.axis === 'right' ? 'right' : 'left') as ChartAxis,
  }));

  const leftVals: number[] = [];
  const rightVals: number[] = [];
  for (const pt of points) {
    rawSeriesMeta.forEach((meta, sIdx) => {
      const v = pt.values?.[sIdx] ?? null;
      if (v === null || !Number.isFinite(v)) return;
      if (meta.axis === 'right') rightVals.push(v);
      else leftVals.push(v);
    });
  }

  const isDualAxis = leftVals.length > 0 && rightVals.length > 0;
  const seriesMeta = isDualAxis
    ? rawSeriesMeta
    : rawSeriesMeta.map((m) => ({ ...m, axis: 'left' as ChartAxis }));

  const primaryLeftVals = isDualAxis ? leftVals : [...leftVals, ...rightVals];
  if (spec.baseline && Number.isFinite(spec.baseline.value)) {
    primaryLeftVals.push(spec.baseline.value);
  }
  if (primaryLeftVals.length === 0 || points.length === 0) return '';

  const leftBounds = isDualAxis
    ? computeAlignedAxisBounds(Math.min(...primaryLeftVals), Math.max(...primaryLeftVals), 4)
    : computeNiceAxisBounds(Math.min(...primaryLeftVals), Math.max(...primaryLeftVals), 5);
  const rightBounds = isDualAxis
    ? computeAlignedAxisBounds(Math.min(...rightVals), Math.max(...rightVals), 4)
    : null;

  const { min: leftMin, max: leftMax, ticks: leftTicks } = leftBounds;
  const rawLeftRange = leftMax - leftMin;
  const leftRange = Number.isFinite(rawLeftRange) && rawLeftRange > 0 ? rawLeftRange : 1;
  const rightMin = rightBounds?.min ?? 0;
  const rawRightRange = rightBounds ? rightBounds.max - rightBounds.min : 1;
  const rightRange = Number.isFinite(rawRightRange) && rawRightRange > 0 ? rawRightRange : 1;

  const maxLeftTickChars = Math.max(...leftTicks.map((t) => formatChartNumber(t).length));
  const maxRightTickChars = rightBounds
    ? Math.max(...rightBounds.ticks.map((t) => formatChartNumber(t).length))
    : 0;

  const leftSeriesCount = seriesMeta.filter((m) => m.axis === 'left').length;
  const rightSeriesCount = seriesMeta.filter((m) => m.axis === 'right').length;
  const leftAxisColor =
    isDualAxis && leftSeriesCount === 1
      ? (seriesMeta.find((m) => m.axis === 'left')?.color ?? 'var(--ink-muted)')
      : 'var(--ink-muted)';
  const rightAxisColor =
    isDualAxis && rightSeriesCount === 1
      ? (seriesMeta.find((m) => m.axis === 'right')?.color ?? 'var(--ink-muted)')
      : 'var(--ink-muted)';

  const hasAxisUnits = Boolean(spec.unit || (isDualAxis && spec.unitRight));
  const width = 640;
  const height = hasAxisUnits ? 284 : 276;
  const padLeft = Math.min(92, Math.max(46, Math.ceil(maxLeftTickChars * 7.5 + 14)));
  const padRight = isDualAxis
    ? Math.min(92, Math.max(46, Math.ceil(maxRightTickChars * 7.5 + 14)))
    : 34;
  const padTop = hasAxisUnits ? 36 : 30;
  const padBottom = 40;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yForLeft = (v: number) =>
    padTop + plotH - ((clampLinearValue(v) - leftMin) / leftRange) * plotH;
  const yForRight = (v: number) =>
    padTop + plotH - ((clampLinearValue(v) - rightMin) / rightRange) * plotH;
  const yForSeries = (sIdx: number, v: number) =>
    isDualAxis && seriesMeta[sIdx]?.axis === 'right' ? yForRight(v) : yForLeft(v);
  const xFor = (idx: number) =>
    points.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (points.length - 1)) * plotW;

  const axisUnitsSvg = [
    spec.unit
      ? `<text x="${padLeft}" y="15" text-anchor="start" fill="${leftAxisColor}" font-size="10.5" font-weight="600" data-axis-unit="left">${renderMixedMonoSvgText(spec.unit)}</text>`
      : '',
    isDualAxis && spec.unitRight
      ? `<text x="${width - padRight}" y="15" text-anchor="end" fill="${rightAxisColor}" font-size="10.5" font-weight="600" data-axis-unit="right">${renderMixedMonoSvgText(spec.unitRight)}</text>`
      : '',
  ].join('');

  const safeBaselineVal =
    spec.baseline && Number.isFinite(spec.baseline.value)
      ? clampLinearValue(spec.baseline.value)
      : null;

  const gridSvg = leftTicks
    .map((tick, tIdx) => {
      const y = yForLeft(tick).toFixed(1);
      const isBaselineTick = safeBaselineVal !== null && Math.abs(tick - safeBaselineVal) < 1e-6;
      const rightTickVal = rightBounds?.ticks[tIdx];
      const rightTickSvg =
        isDualAxis && rightTickVal !== undefined
          ? `<text x="${width - padRight + 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="start" fill="${rightAxisColor}" font-size="11" class="font-mono-num" data-y-tick="right">${escapeHtmlText(formatChartNumber(rightTickVal))}</text>`
          : '';
      return `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="${isBaselineTick ? 'var(--border-strong)' : 'var(--border-hairline)'}" stroke-width="1"${isBaselineTick ? ' stroke-dasharray="4 3"' : ''} />
        <text x="${padLeft - 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" fill="${leftAxisColor}" font-size="11" class="font-mono-num"${isDualAxis ? ' data-y-tick="left"' : ''}>${escapeHtmlText(formatChartNumber(tick))}</text>${rightTickSvg}`;
    })
    .join('');

  let baselineSvg = '';
  if (safeBaselineVal !== null && spec.baseline) {
    const by = yForLeft(safeBaselineVal);
    const alreadyDrawnAsTick = leftTicks.some((t) => Math.abs(t - safeBaselineVal) < 1e-6);
    const lineEl = alreadyDrawnAsTick
      ? ''
      : `<line x1="${padLeft}" y1="${by.toFixed(1)}" x2="${width - padRight}" y2="${by.toFixed(1)}" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="4 3" />`;
    if (typeof spec.baseline.label === 'string' && spec.baseline.label) {
      const labelY = Math.max(padTop - 8, by - 7);
      // Only move baseline label off the right edge if right-side points sit right in the label's vertical band [labelY-12, by+4]
      const rightEdgePoints = points.slice(Math.max(0, points.length - 2));
      const rightBlocked = rightEdgePoints.some((pt) =>
        (pt.values ?? []).some((v, sIdx) => {
          if (v === null || !Number.isFinite(v)) return false;
          const py = yForSeries(sIdx, v);
          return py >= labelY - 14 && py <= by + 6;
        }),
      );
      const baseLabelX = rightBlocked ? padLeft + 6 : width - padRight;
      const baseLabelAnchor = rightBlocked ? 'start' : 'end';
      const estW = Math.max(54, spec.baseline.label.length * 8.5 + 10);
      const rectX = rightBlocked ? baseLabelX - 3 : baseLabelX - estW + 3;
      const maskEl = `<rect x="${rectX.toFixed(1)}" y="${(labelY - 11).toFixed(1)}" width="${estW.toFixed(1)}" height="14" rx="2" fill="var(--surface-content)" fill-opacity="0.92" />`;
      const labelEl = `<text x="${baseLabelX}" y="${labelY.toFixed(1)}" text-anchor="${baseLabelAnchor}" fill="var(--ink-muted)" font-size="10.5">${renderMixedMonoSvgText(spec.baseline.label)}</text>`;
      baselineSvg = `${lineEl}${maskEl}${labelEl}`;
    } else {
      baselineSvg = lineEl;
    }
  }

  // Draw polylines (breaking cleanly on null values)
  const polylinesSvg = seriesMeta
    .map((meta, sIdx) => {
      const segments: Array<Array<{ x: number; y: number }>> = [];
      let current: Array<{ x: number; y: number }> = [];
      points.forEach((pt, pIdx) => {
        const val = pt.values?.[sIdx] ?? null;
        if (val === null || !Number.isFinite(val)) {
          if (current.length > 0) {
            segments.push(current);
            current = [];
          }
        } else {
          current.push({ x: xFor(pIdx), y: yForSeries(sIdx, val) });
        }
      });
      if (current.length > 0) segments.push(current);

      return segments
        .filter((seg) => seg.length > 1)
        .map(
          (seg) =>
            `<polyline fill="none" stroke="${meta.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${seg.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')}" />`,
        )
        .join('');
    })
    .join('');

  // Find first & last valid index for each series
  const lastValidIdx = seriesMeta.map((_, sIdx) => {
    for (let i = points.length - 1; i >= 0; i--) {
      const v = points[i]?.values?.[sIdx] ?? null;
      if (v !== null && Number.isFinite(v)) return i;
    }
    return -1;
  });
  const firstValidIdx = seriesMeta.map((_, sIdx) => {
    for (let i = 0; i < points.length; i++) {
      const v = points[i]?.values?.[sIdx] ?? null;
      if (v !== null && Number.isFinite(v)) return i;
    }
    return -1;
  });

  const showAllPointLabels = seriesMeta.length === 2 && points.length <= 9;
  const dotsAndLabelsSvg: string[] = [];

  points.forEach((pt, pIdx) => {
    const cx = xFor(pIdx);
    const activeEntries: Array<{ sIdx: number; val: number; y: number; color: string; isLast: boolean; isFirst: boolean }> = [];
    seriesMeta.forEach((meta, sIdx) => {
      const val = pt.values?.[sIdx] ?? null;
      if (val === null || !Number.isFinite(val)) return;
      const isLast = pIdx === lastValidIdx[sIdx];
      const isFirst = pIdx === firstValidIdx[sIdx];
      const cy = yForSeries(sIdx, val);
      dotsAndLabelsSvg.push(
        isLast
          ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.4" fill="${meta.color}" stroke="var(--surface-content)" stroke-width="1.8" />`
          : `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="var(--surface-content)" stroke="${meta.color}" stroke-width="2.1" />`,
      );
      if (showAllPointLabels || isFirst || isLast) {
        activeEntries.push({ sIdx, val, y: cy, color: meta.color, isLast, isFirst });
      }
    });

    if (activeEntries.length > 0) {
      // Sort top-to-bottom (smaller y = visually higher) so upper line labels go above dot and lower go below
      activeEntries.sort((a, b) => a.y - b.y || a.sIdx - b.sIdx);
      const placedYs: number[] = [];
      const xAnchor =
        points.length > 1
          ? pIdx === 0
            ? 'start'
            : pIdx === points.length - 1
              ? 'end'
              : 'middle'
          : 'middle';

      activeEntries.forEach((entry, rank) => {
        const preferAbove = activeEntries.length === 1 ? true : rank === 0;
        let labelY = preferAbove ? entry.y - 9 : entry.y + 15;
        labelY = Math.max(hasAxisUnits ? 27 : 14, Math.min(padTop + plotH - 3, labelY));
        for (const prevY of placedYs) {
          if (Math.abs(labelY - prevY) < 14) {
            labelY = Math.min(padTop + plotH - 3, prevY + 14);
          }
        }
        placedYs.push(labelY);
        const textFill = entry.isLast ? entry.color : 'var(--ink-secondary)';
        const fontWeight = entry.isLast ? '700' : '500';
        const fontSize = entry.isLast ? '11.5' : '10.5';
        const valText = formatChartNumber(entry.val);
        const maskW = Math.max(28, valText.length * 6.8 + 6);
        const maskX =
          xAnchor === 'start' ? cx - 2 : xAnchor === 'end' ? cx - maskW + 2 : cx - maskW / 2;
        dotsAndLabelsSvg.push(
          `<rect x="${maskX.toFixed(1)}" y="${(labelY - 10.5).toFixed(1)}" width="${maskW.toFixed(1)}" height="13" rx="2" fill="var(--surface-content)" fill-opacity="0.9" />
          <text x="${cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="${xAnchor}" fill="${textFill}" font-size="${fontSize}" font-weight="${fontWeight}" class="font-mono-num">${escapeHtmlText(valText)}</text>`,
        );
      });
    }

    const showXLabel =
      points.length <= 9 || pIdx === 0 || pIdx === points.length - 1 || pIdx % Math.ceil(points.length / 6) === 0;
    if (showXLabel) {
      const shortLabel = sliceUtf16Safe(pt.label, 12);
      const xAnchor =
        points.length > 1 && shortLabel.length > 4
          ? pIdx === 0
            ? 'start'
            : pIdx === points.length - 1
              ? 'end'
              : 'middle'
          : 'middle';
      dotsAndLabelsSvg.push(
        `<text x="${cx.toFixed(1)}" y="${height - 14}" text-anchor="${xAnchor}" fill="var(--ink-secondary)" font-size="11">${renderMixedMonoSvgText(shortLabel)}</text>`,
      );
    }
  });

  const legendHtml = `<div class="editorial-chart-legend" aria-label="범례">${seriesMeta
    .map((meta) => {
      const axisSuffix = isDualAxis
        ? ` <span class="editorial-chart-axis-tag">(${meta.axis === 'right' ? '우' : '좌'})</span>`
        : '';
      return `<span class="editorial-chart-legend-item"><span class="editorial-chart-legend-swatch" style="background-color:${meta.color}"></span><span>${escapeHtmlText(meta.label)}${axisSuffix}</span></span>`;
    })
    .join('')}</div>`;

  const ariaSummary = points
    .map((pt) => {
      const pairText = seriesMeta
        .map((m, idx) => {
          const v = pt.values?.[idx] ?? null;
          if (v === null || !Number.isFinite(v)) return null;
          const unitStr = isDualAxis
            ? m.axis === 'right'
              ? spec.unitRight
              : spec.unit
            : spec.unit;
          return `${m.label} ${formatChartNumber(v)}${unitStr ? ` ${unitStr}` : ''}`;
        })
        .filter(Boolean)
        .join(' / ');
      return `${pt.label}: ${pairText}`;
    })
    .join(', ');

  return `<figure class="editorial-chart" data-editorial-chart="multi-line"${isDualAxis ? ' data-dual-axis="true"' : ''}>
    <figcaption class="editorial-chart-header">
      <div class="editorial-chart-title">${escapeHtmlText(spec.title || '시계열 비교 차트')}</div>
      ${legendHtml}
    </figcaption>
    <div class="editorial-line-wrap">
      <svg viewBox="0 0 ${width} ${height}" class="editorial-line-svg" role="img" aria-label="${escapeHtmlAttr(`${spec.title || '시계열 비교 차트'}: ${ariaSummary}`)}">
        ${axisUnitsSvg}
        ${gridSvg}
        ${baselineSvg}
        ${polylinesSvg}
        ${dotsAndLabelsSvg.join('')}
      </svg>
    </div>
    ${renderChartFooterHtml(spec)}
  </figure>`;
}

export function renderLineChartHtml(spec: ParsedChartSpec): string {
  const points = Array.isArray(spec?.points)
    ? spec.points.filter((p) => p && typeof p === 'object' && Number.isFinite(p.value))
    : [];
  if (points.length === 0) return '';
  const vals = points.map((p) => clampLinearValue(p.value));
  let minVal = Math.min(...vals);
  let maxVal = Math.max(...vals);

  if (minVal === maxVal) {
    const delta = Math.abs(minVal) > 0 ? Math.abs(minVal) * 0.2 : 1;
    minVal -= delta;
    maxVal += delta;
  } else {
    const margin = (maxVal - minVal) * 0.12;
    minVal = minVal >= 0 ? Math.max(0, minVal - margin) : minVal - margin;
    maxVal = maxVal + margin;
  }

  const range = maxVal - minVal || 1;
  const yTicks = [maxVal, minVal + range / 2, minVal];
  const maxTickChars = Math.max(...yTicks.map((t) => formatChartNumber(t).length));

  const width = 600;
  const height = 230;
  const padLeft = Math.min(110, Math.max(56, Math.ceil(maxTickChars * 7.5 + 16)));
  const padRight = 36;
  const padTop = 26;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yFor = (v: number) => padTop + plotH - ((clampLinearValue(v) - minVal) / range) * plotH;
  const xFor = (idx: number) =>
    points.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (points.length - 1)) * plotW;

  const gridSvg = yTicks
    .map((tick) => {
      const y = yFor(tick).toFixed(1);
      return `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="var(--border-hairline)" stroke-width="1" />
        <text x="${padLeft - 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="11" class="font-mono-num">${escapeHtmlText(formatChartNumber(tick))}</text>`;
    })
    .join('');

  const zeroLineSvg =
    minVal < 0 && maxVal > 0
      ? `<line x1="${padLeft}" y1="${yFor(0).toFixed(1)}" x2="${width - padRight}" y2="${yFor(0).toFixed(1)}" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="4 3" />`
      : '';

  const coords = points.map((pt, idx) => ({
    x: xFor(idx),
    y: yFor(pt.value),
    pt,
  }));

  const polylineSvg =
    coords.length > 1
      ? `<polyline fill="none" stroke="var(--sector-cobalt)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')}" />`
      : '';

  const pointsSvg = coords
    .map((c, idx) => {
      const showLabel =
        coords.length <= 8 || idx === 0 || idx === coords.length - 1 || idx % Math.ceil(coords.length / 6) === 0;
      const valLabelY = Math.max(14, c.y - 9);
      const shortLabel = sliceUtf16Safe(c.pt.label, 12);
      const xAnchor =
        coords.length > 1 && shortLabel.length > 4
          ? idx === 0
            ? 'start'
            : idx === coords.length - 1
              ? 'end'
              : 'middle'
          : 'middle';
      return `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="var(--surface-content)" stroke="var(--sector-cobalt)" stroke-width="2.2" />
        ${coords.length <= 10 ? `<text x="${c.x.toFixed(1)}" y="${valLabelY.toFixed(1)}" text-anchor="${xAnchor}" fill="var(--ink-primary)" font-size="11" font-weight="600" class="font-mono-num">${escapeHtmlText(formatChartNumber(c.pt.value))}</text>` : ''}
        ${showLabel ? `<text x="${c.x.toFixed(1)}" y="${height - 14}" text-anchor="${xAnchor}" fill="var(--ink-secondary)" font-size="11">${escapeHtmlText(shortLabel)}</text>` : ''}`;
    })
    .join('');

  const ariaSummary = points
    .map((p) => `${p.label} ${formatChartNumber(p.value)}${spec.unit ? ` ${spec.unit}` : ''}`)
    .join(', ');

  return `<figure class="editorial-chart" data-editorial-chart="line">
    <figcaption class="editorial-chart-header">
      <div class="editorial-chart-title">${escapeHtmlText(spec.title || '추이 선 그래프')}</div>
      ${spec.unit ? `<span class="editorial-chart-unit">단위: ${escapeHtmlText(spec.unit)}</span>` : ''}
    </figcaption>
    <div class="editorial-line-wrap">
      <svg viewBox="0 0 ${width} ${height}" class="editorial-line-svg" role="img" aria-label="${escapeHtmlAttr(`${spec.title || '추이 선 그래프'}: ${ariaSummary}`)}">
        ${gridSvg}
        ${zeroLineSvg}
        ${polylineSvg}
        ${pointsSvg}
      </svg>
    </div>
    ${renderChartFooterHtml(spec)}
  </figure>`;
}
