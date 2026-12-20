import {
  ALLOWED_CHART_TONES,
  DEFAULT_SERIES_TONES,
  sliceUtf16Safe,
  type ChartAxis,
  type ChartTone,
  type ParsedChartBaseline,
  type ParsedChartPoint,
  type ParsedChartSeries,
  type ParsedChartSpec,
  type ParsedLoopExternal,
  type ParsedLoopNode,
  type ParsedStackedColumn,
  type ParsedStackedSegment,
} from './markdown-chart-types.js';

function parseNumericToken(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').replace(/%$/, '').trim();
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return num === 0 ? 0 : num;
}

function parseSeriesHeader(rawVal: string): ParsedChartSeries[] {
  const entries = rawVal
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .slice(0, 4);

  const parsed: ParsedChartSeries[] = [];
  entries.forEach((entry, idx) => {
    const segs = entry.split('|').map((s) => s.trim());
    const label = sliceUtf16Safe(segs[0] ?? '', 40);
    if (!label) return;
    let tone: ChartTone = DEFAULT_SERIES_TONES[idx % DEFAULT_SERIES_TONES.length] ?? 'primary';
    let axis: ChartAxis | undefined;
    for (const seg of segs.slice(1)) {
      const eqIdx = seg.indexOf('=');
      if (eqIdx <= 0) continue;
      const k = seg.slice(0, eqIdx).trim().toLowerCase();
      const v = seg.slice(eqIdx + 1).trim().toLowerCase();
      if (k === 'tone' && ALLOWED_CHART_TONES.has(v as ChartTone)) {
        tone = v as ChartTone;
      } else if (k === 'axis' && (v === 'right' || v === 'r')) {
        axis = 'right';
      }
    }
    parsed.push(axis ? { label, tone, axis } : { label, tone });
  });

  return parsed;
}

function parseBaselineHeader(rawVal: string): ParsedChartBaseline | undefined {
  const segs = rawVal.split('|').map((s) => s.trim());
  const val = parseNumericToken(segs[0] ?? '');
  if (val === null) return undefined;
  let label: string | undefined;
  for (const seg of segs.slice(1)) {
    const eqIdx = seg.indexOf('=');
    if (eqIdx <= 0) continue;
    const k = seg.slice(0, eqIdx).trim().toLowerCase();
    const v = seg.slice(eqIdx + 1).trim();
    if (k === 'label' && v) {
      label = sliceUtf16Safe(v, 40);
    }
  }
  return { value: val, label };
}

/**
 * Parses a fenced ```chart block into a validated chart spec.
 * Supports `type: bar | line | multi-line | log-bar | loop | stacked-bar` (declaring `series:` with 2+ items on `type: line` upgrades to `multi-line`).
 * Returns null if the block is malformed or contains zero valid points/nodes.
 */
export function parseChartBlock(rawBody: string): ParsedChartSpec | null {
  if (typeof rawBody !== 'string') return null;
  const lines = rawBody
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  let type: 'bar' | 'line' | 'multi-line' | 'log-bar' | 'loop' | 'stacked-bar' = 'bar';
  let title = '';
  let unit = '';
  let unitRight = '';
  let note = '';
  let rawNote = '';
  let source = '';
  let series: ParsedChartSeries[] | undefined;
  let baseline: ParsedChartBaseline | undefined;
  let loopModesRaw = '';
  let loopCenterRaw = '';
  let loopExternalRaw = '';
  const rawDataLines: Array<{ label: string; rawVal: string; colonUsed: boolean }> = [];

  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    const pipeIdx = line.indexOf('|');
    const sepIdx = colonIdx > 0 ? colonIdx : pipeIdx > 0 ? pipeIdx : -1;
    if (sepIdx <= 0) continue;

    const rawKey = line.slice(0, sepIdx).trim();
    const rawVal = line.slice(sepIdx + 1).trim();
    const keyLower = rawKey.toLowerCase();

    if (keyLower === 'type') {
      const v = rawVal.toLowerCase();
      if (
        v === 'bar' ||
        v === 'line' ||
        v === 'multi-line' ||
        v === 'log-bar' ||
        v === 'loop' ||
        v === 'stacked-bar'
      ) {
        type = v;
      } else {
        return null;
      }
      continue;
    }
    if (keyLower === 'title') {
      title = sliceUtf16Safe(rawVal, 140);
      continue;
    }
    if (keyLower === 'unit' || keyLower === 'unit_left' || keyLower === 'left_unit') {
      unit = sliceUtf16Safe(rawVal, 32);
      continue;
    }
    if (keyLower === 'unit_right' || keyLower === 'right_unit') {
      unitRight = sliceUtf16Safe(rawVal, 32);
      continue;
    }
    if (keyLower === 'note') {
      rawNote = sliceUtf16Safe(rawVal, 440);
      note = sliceUtf16Safe(rawVal, 220);
      continue;
    }
    if (keyLower === 'source') {
      source = sliceUtf16Safe(rawVal, 180);
      continue;
    }
    if (keyLower === 'series') {
      const parsedSeries = parseSeriesHeader(rawVal);
      if (parsedSeries.length >= 2) {
        series = parsedSeries;
      }
      continue;
    }
    if (keyLower === 'baseline') {
      baseline = parseBaselineHeader(rawVal);
      continue;
    }
    if (keyLower === 'modes') {
      loopModesRaw = sliceUtf16Safe(rawVal, 120);
      continue;
    }
    if (keyLower === 'center') {
      loopCenterRaw = sliceUtf16Safe(rawVal, 100);
      continue;
    }
    if (keyLower === 'external') {
      loopExternalRaw = sliceUtf16Safe(rawVal, 260);
      continue;
    }

    rawDataLines.push({ label: sliceUtf16Safe(rawKey, 80), rawVal, colonUsed: colonIdx > 0 });
  }

  if (type === 'loop') {
    const nodes: ParsedLoopNode[] = [];
    for (const row of rawDataLines) {
      if (!row.colonUsed) continue;
      const segments = row.rawVal.split('|').map((s) => s.trim());
      const desc = sliceUtf16Safe(segments[0] ?? '', 140);
      if (!row.label || !desc) continue;

      const node: ParsedLoopNode = {
        title: sliceUtf16Safe(row.label, 48),
        desc,
        tone: 'primary',
      };

      for (const seg of segments.slice(1)) {
        const eqIdx = seg.indexOf('=');
        if (eqIdx <= 0) continue;
        const k = seg.slice(0, eqIdx).trim().toLowerCase();
        const v = seg.slice(eqIdx + 1).trim();
        if (!v) continue;
        if (k === 'tag') node.tag = sliceUtf16Safe(v, 28);
        else if (k === 'arrow') node.arrow = sliceUtf16Safe(v, 32);
        else if (k === 'tone' && ALLOWED_CHART_TONES.has(v.toLowerCase() as ChartTone)) {
          node.tone = v.toLowerCase() as ChartTone;
        } else if (k === 'alt_desc') node.altDesc = sliceUtf16Safe(v, 140);
        else if (k === 'alt_tag') node.altTag = sliceUtf16Safe(v, 28);
        else if (k === 'alt_arrow') node.altArrow = sliceUtf16Safe(v, 32);
        else if (k === 'alt_tone' && ALLOWED_CHART_TONES.has(v.toLowerCase() as ChartTone)) {
          node.altTone = v.toLowerCase() as ChartTone;
        }
      }

      nodes.push(node);
      if (nodes.length === 4) break;
    }

    if (nodes.length !== 4) return null;

    let modes: [string, string] | undefined;
    if (loopModesRaw) {
      const parts = loopModesRaw
        .split(/[,|]/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
      if (parts.length >= 2) {
        modes = [sliceUtf16Safe(parts[0]!, 32), sliceUtf16Safe(parts[1]!, 32)];
      }
    }

    let center: string | undefined;
    let altCenter: string | undefined;
    if (loopCenterRaw) {
      const segs = loopCenterRaw.split('|').map((s) => s.trim());
      if (segs[0]) center = sliceUtf16Safe(segs[0], 20);
      for (const seg of segs.slice(1)) {
        const eqIdx = seg.indexOf('=');
        if (eqIdx <= 0) continue;
        const k = seg.slice(0, eqIdx).trim().toLowerCase();
        const v = seg.slice(eqIdx + 1).trim();
        if (k === 'alt' && v) altCenter = sliceUtf16Safe(v, 20);
      }
    }

    let external: ParsedLoopExternal | undefined;
    if (loopExternalRaw) {
      const segs = loopExternalRaw.split('|').map((s) => s.trim());
      const extLabel = sliceUtf16Safe(segs[0] ?? '', 40);
      const positionalDesc: string[] = [];
      let status: string | undefined;
      let altStatus: string | undefined;
      let arrow: string | undefined;
      let altArrow: string | undefined;
      for (const seg of segs.slice(1)) {
        const eqIdx = seg.indexOf('=');
        if (eqIdx > 0) {
          const k = seg.slice(0, eqIdx).trim().toLowerCase();
          const v = seg.slice(eqIdx + 1).trim();
          if (k === 'status' && v) status = sliceUtf16Safe(v, 36);
          else if (k === 'alt_status' && v) altStatus = sliceUtf16Safe(v, 36);
          else if (k === 'arrow' && v) arrow = sliceUtf16Safe(v, 32);
          else if (k === 'alt_arrow' && v) altArrow = sliceUtf16Safe(v, 32);
        } else if (seg) {
          positionalDesc.push(seg);
        }
      }
      if (extLabel) {
        external = {
          label: extLabel,
          desc: sliceUtf16Safe(positionalDesc.join(' · '), 100),
          status,
          altStatus,
          ...(arrow ? { arrow } : {}),
          ...(altArrow ? { altArrow } : {}),
        };
      }
    }

    let baseNote = note;
    let altNote: string | undefined;
    if (rawNote) {
      const segs = rawNote.split('|').map((s) => s.trim());
      baseNote = sliceUtf16Safe(segs[0] ?? '', 220);
      for (const seg of segs.slice(1)) {
        const eqIdx = seg.indexOf('=');
        if (eqIdx <= 0) continue;
        const k = seg.slice(0, eqIdx).trim().toLowerCase();
        const v = seg.slice(eqIdx + 1).trim();
        if (k === 'alt' && v) altNote = sliceUtf16Safe(v, 220);
      }
    }

    return {
      type: 'loop',
      title,
      unit: '',
      note: baseNote || undefined,
      source,
      loop: {
        modes,
        center,
        altCenter,
        altNote,
        external,
        nodes,
      },
      points: [],
    };
  }

  if (type === 'stacked-bar') {
    const columns: ParsedStackedColumn[] = [];
    for (const row of rawDataLines) {
      if (!row.colonUsed) continue;
      const parts = row.rawVal.split('|').map((s) => s.trim());
      const segPart = parts[0] ?? '';
      if (!row.label || !segPart) continue;

      const segments: ParsedStackedSegment[] = [];
      for (const rawSeg of segPart.split('+').map((s) => s.trim())) {
        if (!rawSeg) continue;
        const fields = rawSeg.split('/').map((s) => s.trim());
        const num = parseNumericToken(fields[0] ?? '');
        if (num === null || num <= 0) continue;
        const segLabel = sliceUtf16Safe(fields[1] ?? '', 32);
        const rawTone = (fields[2] ?? 'muted').toLowerCase();
        const segTone: ChartTone = ALLOWED_CHART_TONES.has(rawTone as ChartTone)
          ? (rawTone as ChartTone)
          : 'muted';
        const segDisplay = fields[3] ? sliceUtf16Safe(fields[3], 24) : undefined;
        segments.push({
          value: num,
          label: segLabel,
          tone: segTone,
          ...(segDisplay ? { display: segDisplay } : {}),
        });
        if (segments.length >= 8) break;
      }
      if (segments.length === 0) continue;

      let result: string | undefined;
      let colTone: ChartTone | undefined;
      let sub: string | undefined;
      let dashed = false;
      for (const meta of parts.slice(1)) {
        const eqIdx = meta.indexOf('=');
        if (eqIdx <= 0) continue;
        const k = meta.slice(0, eqIdx).trim().toLowerCase();
        const v = meta.slice(eqIdx + 1).trim();
        if (k === 'result' && v) result = sliceUtf16Safe(v, 32);
        else if (k === 'tone' && ALLOWED_CHART_TONES.has(v.toLowerCase() as ChartTone)) {
          colTone = v.toLowerCase() as ChartTone;
        } else if (k === 'sub' && v) sub = sliceUtf16Safe(v, 48);
        else if (k === 'dashed' && v.toLowerCase() === 'true') dashed = true;
      }

      columns.push({
        label: sliceUtf16Safe(row.label, 36),
        segments,
        ...(result ? { result } : {}),
        ...(colTone ? { tone: colTone } : {}),
        ...(sub ? { sub } : {}),
        ...(dashed ? { dashed } : {}),
      });
      if (columns.length >= 8) break;
    }

    if (columns.length < 2) return null;

    return {
      type: 'stacked-bar',
      title,
      unit,
      note: note || undefined,
      source,
      stacked: columns,
      points: [],
    };
  }

  if (type === 'line' && series && series.length >= 2) {
    type = 'multi-line';
  }

  if (type === 'multi-line') {
    if (!series || series.length < 2) return null;
    const expectedLen = series.length;
    const points: ParsedChartPoint[] = [];

    for (const row of rawDataLines) {
      let valueTokens: string[];
      if (row.rawVal.includes('|')) {
        valueTokens = row.rawVal.split('|').map((t) => t.trim());
      } else {
        const commaTokens = row.rawVal.split(',').map((t) => t.trim());
        const isSimpleCommaList =
          commaTokens.length === expectedLen &&
          commaTokens.every((t) => /^(?:[+-]?\d+(?:\.\d+)?%?|null|-)$/i.test(t));
        if (!isSimpleCommaList) continue;
        valueTokens = commaTokens;
      }

      const parsedVals: Array<number | null> = [];
      for (let i = 0; i < expectedLen; i++) {
        const tok = valueTokens[i] ?? '';
        if (!tok || tok === '-' || tok.toLowerCase() === 'null') {
          parsedVals.push(null);
        } else {
          const num = parseNumericToken(tok);
          parsedVals.push(num);
        }
      }

      const firstValid = parsedVals.find((v): v is number => v !== null);
      if (firstValid === undefined) continue;
      points.push({
        label: row.label,
        value: firstValid,
        values: parsedVals,
      });
    }

    if (points.length === 0) return null;
    const activeSeriesCount = series.filter((_, sIdx) =>
      points.some((p) => (p.values?.[sIdx] ?? null) !== null),
    ).length;
    if (activeSeriesCount < 2) return null;
    if (points.length > 24) points.length = 24;

    return {
      type: 'multi-line',
      title,
      unit,
      ...(unitRight ? { unitRight } : {}),
      note: note || undefined,
      source,
      series,
      baseline,
      points,
    };
  }

  const points: ParsedChartPoint[] = [];
  for (const row of rawDataLines) {
    const segments = row.colonUsed ? row.rawVal.split('|').map((s) => s.trim()) : [row.rawVal];
    const parsedNum = parseNumericToken(segments[0] ?? '');
    if (parsedNum === null) continue;

    const point: ParsedChartPoint = {
      label: row.label,
      value: parsedNum,
    };

    for (const seg of segments.slice(1)) {
      const eqIdx = seg.indexOf('=');
      if (eqIdx <= 0) continue;
      const k = seg.slice(0, eqIdx).trim().toLowerCase();
      const v = seg.slice(eqIdx + 1).trim();
      if (!v) continue;
      if (k === 'badge') point.badge = sliceUtf16Safe(v, 28);
      else if (k === 'sub') point.sub = sliceUtf16Safe(v, 48);
      else if (k === 'display') point.display = sliceUtf16Safe(v, 36);
      else if (k === 'group') point.group = sliceUtf16Safe(v, 40);
      else if (k === 'tone' && ALLOWED_CHART_TONES.has(v.toLowerCase() as ChartTone)) {
        point.tone = v.toLowerCase() as ChartTone;
      }
    }

    points.push(point);
  }

  const validPoints = type === 'log-bar' ? points.filter((p) => p.value > 0) : points;
  if (validPoints.length === 0) return null;
  if (validPoints.length > 24) {
    validPoints.length = 24;
  }

  return { type, title, unit, note: note || undefined, source, baseline, points: validPoints };
}
