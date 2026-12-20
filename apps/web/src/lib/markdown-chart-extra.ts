import {
  escapeHtmlAttr,
  escapeHtmlText,
  formatChartNumber,
  renderChartFooterHtml,
  renderMixedMonoSvgText,
  resolveLogBarToneColor,
  sanitizeChartTone,
  type ParsedChartSpec,
} from './markdown-chart-types.js';

function formatLogDecadeTickSvg(exp: number): string {
  if (exp === 3) return '<tspan class="font-mono-num">1</tspan>천';
  if (exp === 4) return '<tspan class="font-mono-num">1</tspan>만';
  if (exp === 5) return '<tspan class="font-mono-num">10</tspan>만';
  if (exp === 6) return '<tspan class="font-mono-num">100</tspan>만';
  if (exp === 7) return '<tspan class="font-mono-num">1,000</tspan>만';
  if (exp === 8) return '<tspan class="font-mono-num">1</tspan>억';
  if (exp < -2 || exp > 12) {
    return `<tspan class="font-mono-num">10^${exp}</tspan>`;
  }
  return `<tspan class="font-mono-num">${escapeHtmlText(formatChartNumber(10 ** exp))}</tspan>`;
}

export function renderLogBarChartHtml(spec: ParsedChartSpec): string {
  const points = Array.isArray(spec?.points)
    ? spec.points
        .filter((p) => p && typeof p === 'object' && Number.isFinite(p.value) && p.value > 0)
        .slice(0, 12)
    : [];
  if (points.length === 0) return '';
  const vals = points.map((p) => p.value);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);

  const rawMinExp = Math.max(-300, Math.min(306, Math.floor(Math.log10(minVal))));
  const minExp = minVal <= 10 ** rawMinExp * 1.05 ? rawMinExp - 1 : rawMinExp;
  const maxExp = Math.min(308, Math.max(minExp + 1, Math.ceil(Math.log10(maxVal))));
  const expSpan = Math.max(1, maxExp - minExp);

  const hasGroups = points.some((p) => Boolean(p.group));
  const width = 640;
  const height = 278;
  const padLeft = 62;
  const padRight = 22;
  const padTop = hasGroups ? 54 : 38;
  const plotBottom = 228;
  const plotW = width - padLeft - padRight;
  const plotH = plotBottom - padTop;

  const yForLog = (val: number) => {
    const exp = Math.log10(val);
    const ratio = Math.max(0.02, Math.min(1, (exp - minExp) / expSpan));
    return plotBottom - ratio * plotH;
  };

  const expStep = expSpan > 18 ? Math.ceil(expSpan / 10) : 1;
  const gridLinesSvg: string[] = [];
  for (let exp = minExp; exp <= maxExp; exp += expStep) {
    const y = (plotBottom - ((exp - minExp) / expSpan) * plotH).toFixed(1);
    const isBaseline = exp === minExp;
    gridLinesSvg.push(
      `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="${isBaseline ? 'var(--border-strong)' : 'var(--border-hairline)'}" stroke-width="${isBaseline ? '1.2' : '1'}"${isBaseline ? '' : ' stroke-dasharray="3 3"'} />`,
      `<text x="${padLeft - 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="11">${formatLogDecadeTickSvg(exp)}</text>`,
    );
  }

  const slotW = plotW / points.length;
  const barW = Math.min(76, Math.max(28, Math.floor(slotW * 0.42)));

  // Optional group headers and dashed dividers when points declare `group=...`
  const groupSvg: string[] = [];
  if (hasGroups) {
    let runStart = 0;
    while (runStart < points.length) {
      const grp = points[runStart]?.group ?? '';
      let runEnd = runStart;
      while (runEnd + 1 < points.length && (points[runEnd + 1]?.group ?? '') === grp) {
        runEnd++;
      }
      if (runStart > 0 && (grp || points[runStart - 1]?.group)) {
        const divX = (padLeft + runStart * slotW).toFixed(1);
        groupSvg.push(
          `<line x1="${divX}" y1="18" x2="${divX}" y2="${height - 10}" stroke="var(--border-hairline)" stroke-width="1" stroke-dasharray="4 4" />`,
        );
      }
      if (grp) {
        const centerX = (padLeft + ((runStart + runEnd + 1) / 2) * slotW).toFixed(1);
        groupSvg.push(
          `<text x="${centerX}" y="30" text-anchor="middle" fill="var(--ink-muted)" font-size="11" font-weight="600">${escapeHtmlText(grp)}</text>`,
        );
      }
      runStart = runEnd + 1;
    }
  }

  const barsSvg = points
    .map((pt, idx) => {
      const cx = padLeft + (idx + 0.5) * slotW;
      const barX = cx - barW / 2;
      const barTop = yForLog(pt.value);
      const barH = Math.max(6, plotBottom - barTop);
      const fillColor = resolveLogBarToneColor(pt.tone);
      const labelColor = pt.tone === 'muted' ? 'var(--ink-primary)' : fillColor;
      const displayStr = pt.display || formatChartNumber(pt.value);
      const maskW = Math.max(24, Math.min(slotW - 10, Math.max(76, displayStr.length * 8.5 + 18)));
      const labelY = Math.max(padTop - 4, barTop - 9);
      const maskY = labelY - 13;

      const badgeHtml =
        pt.badge && barH >= 34
          ? `<rect x="${(cx - Math.min(barW - 8, Math.max(46, pt.badge.length * 9 + 14)) / 2).toFixed(1)}" y="${(barTop + 11).toFixed(1)}" width="${Math.min(barW - 8, Math.max(46, pt.badge.length * 9 + 14)).toFixed(1)}" height="18" rx="3" fill="#ffffff" fill-opacity="0.2" />
             <text x="${cx.toFixed(1)}" y="${(barTop + 23.5).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700">${renderMixedMonoSvgText(pt.badge)}</text>`
          : '';

      const subColor = pt.tone === 'primary' ? 'var(--sector-cobalt)' : 'var(--ink-muted)';
      const subHtml = pt.sub
        ? `<text x="${cx.toFixed(1)}" y="264" text-anchor="middle" fill="${subColor}" font-size="11" font-weight="${pt.tone === 'primary' ? '600' : '500'}">${renderMixedMonoSvgText(pt.sub)}</text>`
        : '';

      return `<rect x="${barX.toFixed(1)}" y="${barTop.toFixed(1)}" width="${barW}" height="${barH.toFixed(1)}" rx="2" fill="${fillColor}" />
        <rect x="${(cx - maskW / 2).toFixed(1)}" y="${maskY.toFixed(1)}" width="${maskW.toFixed(1)}" height="18" rx="2" fill="var(--surface-content)" />
        <text x="${cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" fill="${labelColor}" font-size="12" font-weight="700">${renderMixedMonoSvgText(displayStr)}</text>
        ${badgeHtml}
        <text x="${cx.toFixed(1)}" y="248" text-anchor="middle" fill="var(--ink-primary)" font-size="12" font-weight="${pt.tone === 'muted' ? '600' : '700'}">${renderMixedMonoSvgText(pt.label)}</text>
        ${subHtml}`;
    })
    .join('');

  const ariaSummary = points
    .map((p) => `${p.label} ${p.display || formatChartNumber(p.value)}${spec.unit ? ` ${spec.unit}` : ''}`)
    .join(', ');

  return `<figure class="editorial-chart" data-editorial-chart="log-bar">
    <figcaption class="editorial-chart-header">
      <div class="editorial-chart-title">${escapeHtmlText(spec.title || '로그 스케일 비교 차트')}</div>
    </figcaption>
    <div class="editorial-line-wrap">
      <svg viewBox="0 0 ${width} ${height}" class="editorial-line-svg" role="img" aria-label="${escapeHtmlAttr(`${spec.title || '로그 스케일 비교 차트'}: ${ariaSummary}`)}">
        ${gridLinesSvg.join('')}
        ${groupSvg.join('')}
        ${barsSvg}
      </svg>
    </div>
    ${renderChartFooterHtml(spec)}
  </figure>`;
}

export function renderStackedBarChartHtml(spec: ParsedChartSpec): string {
  const columns = Array.isArray(spec?.stacked)
    ? spec.stacked
        .filter((col) => col && typeof col === 'object' && Array.isArray(col.segments))
        .map((col) => ({
          ...col,
          segments: col.segments.filter((seg) => Boolean(seg && typeof seg === 'object')),
        }))
        .filter((col) => col.segments.length > 0)
    : [];
  if (columns.length < 2) return '';

  const safeSegVal = (value: number): number =>
    Number.isFinite(value) && value > 0 ? Math.min(1e150, value) : 0;

  const maxTotal = Math.max(
    1,
    ...columns.map((col) => col.segments.reduce((acc, seg) => acc + safeSegVal(seg.value), 0)),
  );

  const unitSuffix = spec.unit ? (spec.unit === '만 원' ? '만' : ` ${spec.unit}`) : '';

  const colsHtml = columns
    .map((col) => {
      const colTotal = col.segments.reduce((acc, seg) => acc + safeSegVal(seg.value), 0);
      const barPct = Math.max(18, Math.round((colTotal / maxTotal) * 100));

      const segsHtml = col.segments
        .map((seg, segIdx) => {
          const val = safeSegVal(seg.value);
          const sharePct =
            colTotal > 0
              ? Math.max(14, (val / colTotal) * 100)
              : Math.max(14, 100 / Math.max(1, col.segments.length));
          const valText = seg.display || `${formatChartNumber(val)}${unitSuffix}`;
          const subLine =
            col.segments.length === 1 && segIdx === 0 && col.sub
              ? `<span class="editorial-stack-seg-sub">${escapeHtmlText(col.sub)}</span>`
              : '';
          return `<div class="editorial-stack-seg" data-tone="${sanitizeChartTone(seg.tone, 'muted')}"${col.dashed ? ' data-dashed="true"' : ''} style="flex: ${sharePct.toFixed(2)} 1 0%;">
            ${seg.label ? `<span class="editorial-stack-seg-label">${escapeHtmlText(seg.label)}</span>` : ''}
            <span class="editorial-stack-seg-val tabular-num">${escapeHtmlText(valText)}</span>
            ${subLine}
          </div>`;
        })
        .join('');

      const resultHtml = col.result
        ? `<div class="editorial-stack-result tabular-num" data-tone="${sanitizeChartTone(col.tone, 'primary')}">${escapeHtmlText(col.result)}</div>`
        : '';

      return `<div class="editorial-stack-col">
        ${resultHtml}
        <div class="editorial-stack-track">
          <div class="editorial-stack-bar" style="height: ${barPct}%;">
            ${segsHtml}
          </div>
        </div>
        <div class="editorial-stack-label">${escapeHtmlText(col.label)}</div>
      </div>`;
    })
    .join('');

  return `<figure class="editorial-chart" data-editorial-chart="stacked-bar">
    <figcaption class="editorial-chart-header">
      <div class="editorial-chart-title">${escapeHtmlText(spec.title || '항목 비교 도식')}</div>
    </figcaption>
    <div class="editorial-stack-grid" style="--stack-cols: ${columns.length};">
      ${colsHtml}
    </div>
    ${renderChartFooterHtml(spec)}
  </figure>`;
}

function renderDualLoopSpan(baseText: string, altText?: string): string {
  if (!altText || altText === baseText) {
    return escapeHtmlText(baseText);
  }
  return `<span class="loop-base">${escapeHtmlText(baseText)}</span><span class="loop-alt">${escapeHtmlText(altText)}</span>`;
}

function renderLoopArrowSvg(dir: 'right' | 'down' | 'left' | 'up', dashed = false): string {
  const dashAttr = dashed ? ' stroke-dasharray="2.5 2.5"' : '';
  if (dir === 'right') {
    return `<svg class="editorial-loop-svg-desktop" width="26" height="14" viewBox="0 0 26 14" fill="none" aria-hidden="true"><path d="M2 7H23M23 7L17.5 2.5M23 7L17.5 11.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/></svg>`;
  }
  if (dir === 'left') {
    return `<svg class="editorial-loop-svg-desktop" width="26" height="14" viewBox="0 0 26 14" fill="none" aria-hidden="true"><path d="M24 7H3M3 7L8.5 2.5M3 7L8.5 11.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/></svg>`;
  }
  if (dir === 'up') {
    return `<svg class="editorial-loop-svg-desktop" width="14" height="20" viewBox="0 0 14 20" fill="none" aria-hidden="true"><path d="M7 18V3M7 3L2.8 7.5M7 3L11.2 7.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/></svg>`;
  }
  return `<svg class="editorial-loop-svg-desktop" width="14" height="20" viewBox="0 0 14 20" fill="none" aria-hidden="true"><path d="M7 2V17M7 17L2.8 12.5M7 17L11.2 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/></svg>`;
}

function renderLoopMobileArrowSvg(isReturn = false): string {
  if (isReturn) {
    return `<svg class="editorial-loop-svg-mobile" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.35-3.42M13 2.5v2.7h-2.7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  return `<svg class="editorial-loop-svg-mobile" width="14" height="18" viewBox="0 0 14 18" fill="none" aria-hidden="true"><path d="M7 2V15M7 15L3 11M7 15L11 11" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

export function renderLoopChartHtml(spec: ParsedChartSpec): string {
  const loop = spec?.loop;
  if (
    !loop ||
    !Array.isArray(loop.nodes) ||
    loop.nodes.length !== 4 ||
    loop.nodes.some((n) => !n || typeof n !== 'object')
  ) {
    return renderChartFallbackHtml('');
  }

  const validModes =
    Array.isArray(loop.modes) &&
    loop.modes.length >= 2 &&
    typeof loop.modes[0] === 'string' &&
    typeof loop.modes[1] === 'string'
      ? loop.modes
      : null;
  const hasModes = Boolean(validModes);
  const tabsHtml = validModes
    ? `<div class="editorial-loop-tabs" role="tablist" aria-label="시나리오 전환">
        <button type="button" class="editorial-loop-tab" role="tab" aria-selected="true" data-loop-tab="base">${escapeHtmlText(validModes[0])}</button>
        <button type="button" class="editorial-loop-tab" role="tab" aria-selected="false" data-loop-tab="alt">${escapeHtmlText(validModes[1])}</button>
      </div>`
    : '';

  const hasExternal = Boolean(loop.external);
  const externalHtml = loop.external
    ? `<div class="editorial-loop-external" data-loop-area="ext">
        <div class="editorial-loop-external-head">
          <span class="editorial-loop-external-title">
            <span class="editorial-loop-dot" aria-hidden="true"></span>
            <span class="editorial-loop-external-label">${escapeHtmlText(loop.external.label)}</span>
          </span>
          ${
            loop.external.status
              ? `<span class="editorial-loop-external-status">${renderDualLoopSpan(loop.external.status, loop.external.altStatus)}</span>`
              : ''
          }
        </div>
        ${loop.external.desc ? `<p class="editorial-loop-external-desc">${escapeHtmlText(loop.external.desc)}</p>` : ''}
      </div>
      <div class="editorial-loop-arrow is-external" data-loop-area="aext">
        <span class="editorial-loop-arrow-label">${renderDualLoopSpan(loop.external.arrow || '외부 유입', loop.external.altArrow)}</span>
        <svg class="editorial-loop-svg-external" width="14" height="22" viewBox="0 0 14 22" fill="none" aria-hidden="true">
          <path d="M7 2V18.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-dasharray="2.5 2.5"/>
          <path d="M2.8 14L7 19L11.2 14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>`
    : '';

  const areaConfig: ReadonlyArray<{
    nodeArea: string;
    arrowArea: string;
    desktopDir: 'right' | 'down' | 'left' | 'up';
    dashed?: boolean;
    isReturn?: boolean;
  }> = [
    { nodeArea: 'n1', arrowArea: 'a12', desktopDir: 'right' },
    { nodeArea: 'n2', arrowArea: 'a23', desktopDir: 'down' },
    { nodeArea: 'n3', arrowArea: 'a34', desktopDir: 'left' },
    { nodeArea: 'n4', arrowArea: 'a41', desktopDir: 'up', dashed: true, isReturn: true },
  ];

  const itemsHtml = loop.nodes
    .map((node, idx) => {
      const cfg = areaConfig[idx]!;
      const baseColor = resolveLogBarToneColor(node.tone);
      const altColor = resolveLogBarToneColor(node.altTone ?? node.tone);
      const tagHtml =
        node.tag || node.altTag
          ? `<span class="editorial-loop-tag">${renderDualLoopSpan(node.tag ?? '', node.altTag)}</span>`
          : '';
      const nodeHtml = `<div class="editorial-loop-node" data-loop-area="${cfg.nodeArea}" style="--loop-base-tone:${baseColor};--loop-alt-tone:${altColor}">
        <div class="editorial-loop-node-head">
          <span class="editorial-loop-node-title">${escapeHtmlText(node.title)}</span>
          ${tagHtml}
        </div>
        <p class="editorial-loop-node-desc">${renderDualLoopSpan(node.desc, node.altDesc)}</p>
      </div>`;

      const arrowLabelHtml =
        node.arrow || node.altArrow
          ? `<span class="editorial-loop-arrow-label">${renderDualLoopSpan(node.arrow ?? '', node.altArrow)}</span>`
          : '';
      const arrowHtml = `<div class="editorial-loop-arrow${cfg.isReturn ? ' is-return' : ''}" data-loop-area="${cfg.arrowArea}" style="--loop-base-tone:${cfg.isReturn ? 'var(--ink-muted)' : baseColor};--loop-alt-tone:${altColor}">
        ${arrowLabelHtml}
        ${renderLoopArrowSvg(cfg.desktopDir, Boolean(cfg.dashed))}
        ${renderLoopMobileArrowSvg(Boolean(cfg.isReturn))}
      </div>`;

      return `${nodeHtml}${arrowHtml}`;
    })
    .join('');

  const centerHtml =
    loop.center || loop.altCenter
      ? `<div class="editorial-loop-center" data-loop-area="center" aria-hidden="true">${renderDualLoopSpan(loop.center ?? '순환', loop.altCenter)}</div>`
      : '<div class="editorial-loop-center" data-loop-area="center" aria-hidden="true">순환</div>';

  const footerBits: string[] = [];
  if (spec.note || loop.altNote) {
    footerBits.push(
      `<span class="editorial-loop-summary">${renderDualLoopSpan(spec.note ?? '', loop.altNote)}</span>`,
    );
  }
  if (spec.source) {
    footerBits.push(`<span>출처: ${escapeHtmlText(spec.source)}</span>`);
  }
  const footerHtml =
    footerBits.length > 0
      ? `<div class="editorial-chart-source editorial-chart-footer">${footerBits.join('')}</div>`
      : '';

  return `<figure class="editorial-chart editorial-loop-chart" data-editorial-chart="loop" data-loop-mode="base"${hasModes ? ' data-loop-interactive="true"' : ''}>
    <figcaption class="editorial-chart-header">
      <div class="editorial-chart-title">${escapeHtmlText(spec.title || '순환 흐름도')}</div>
      ${tabsHtml}
    </figcaption>
    <div class="editorial-loop-grid"${hasExternal ? ' data-has-external="true"' : ''}>
      ${externalHtml}
      ${itemsHtml}
      ${centerHtml}
    </div>
    ${footerHtml}
  </figure>`;
}

export function renderChartFallbackHtml(rawBody: string): string {
  const safeBody = typeof rawBody === 'string' ? rawBody.trim() : '';
  return `<div class="editorial-chart-fallback" data-editorial-chart="fallback">
    <div class="editorial-chart-fallback-title">차트 블록 형식을 확인할 수 없어 원본 텍스트로 표시합니다</div>
    <pre><code>${escapeHtmlText(safeBody)}</code></pre>
  </div>`;
}
