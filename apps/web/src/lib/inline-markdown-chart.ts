/**
 * Structured locating, parsing, and serialization for editorial ```chart DSL blocks.
 */

import {
  normalizePlainForMatch,
  parseMarkdownBlocks,
  splitLineSpans,
} from './inline-markdown-blocks.js';

export type ChartRoleHint =
  | 'title'
  | 'unit'
  | 'note'
  | 'source'
  | 'bar-label'
  | 'bar-value'
  | 'legend'
  | 'loop-node-title'
  | 'loop-node-desc'
  | 'loop-tag'
  | 'loop-arrow'
  | 'loop-external'
  | 'loop-tab'
  | 'loop-center'
  | 'svg-text'
  | 'unknown';

export interface ChartSelectionInput {
  chartIndex: number;
  selectedText: string;
  roleHint?: ChartRoleHint;
  loopMode?: 'base' | 'alt';
}

export interface ChartSelectionLocateResult {
  matched: boolean;
  chartBlockStart: number;
  chartBlockEnd: number;
  chartBodyStart: number;
  chartBodyEnd: number;
  chartRawBody: string;
  rangeStart?: number;
  rangeEnd?: number;
  rawSlice?: string;
  fallbackToBlockEditor: boolean;
}

export type EditableChartType = 'bar' | 'line' | 'multi-line' | 'log-bar' | 'loop';
export type EditableChartTone = 'primary' | 'muted' | 'teal' | 'watch' | 'pressure';

export interface EditableChartPointRow {
  label: string;
  value: string;
  values?: string[];
  display?: string;
  badge?: string;
  sub?: string;
  tone?: EditableChartTone | '';
  group?: string;
}

export type EditableChartAxis = 'left' | 'right';

export interface EditableChartSeriesRow {
  label: string;
  tone: EditableChartTone;
  axis?: EditableChartAxis;
}

export interface EditableLoopNodeRow {
  title: string;
  desc: string;
  tag: string;
  arrow: string;
  tone: EditableChartTone;
  altDesc: string;
  altTag: string;
  altArrow: string;
  altTone: EditableChartTone | '';
}

export interface EditableChartDraft {
  type: EditableChartType;
  title: string;
  unit: string;
  unitRight: string;
  note: string;
  altNote: string;
  source: string;
  baselineValue: string;
  baselineLabel: string;
  series: EditableChartSeriesRow[];
  points: EditableChartPointRow[];
  modes: [string, string];
  center: string;
  altCenter: string;
  externalLabel: string;
  externalDesc: string;
  externalStatus: string;
  externalAltStatus: string;
  externalArrow?: string;
  externalAltArrow?: string;
  loopNodes: EditableLoopNodeRow[];
}

const VALID_TONES = new Set<EditableChartTone>(['primary', 'muted', 'teal', 'watch', 'pressure']);

const META_KEY_FOR_HINT: Partial<Record<ChartRoleHint, string>> = {
  title: 'title',
  unit: 'unit',
  source: 'source',
  note: 'note',
  legend: 'series',
  'loop-tab': 'modes',
  'loop-center': 'center',
  'loop-external': 'external',
};

const CHART_META_KEYS = new Set([
  'type',
  'title',
  'unit',
  'unit_left',
  'left_unit',
  'unit_right',
  'right_unit',
  'note',
  'source',
  'series',
  'baseline',
  'modes',
  'center',
  'external',
]);

function parsePipeKeyValueField(rawVal: string, secondaryKey: string): { primary: string; secondary: string } {
  const segs = rawVal.split('|').map((s) => s.trim());
  let secondary = '';
  for (const seg of segs.slice(1)) {
    const eq = seg.indexOf('=');
    if (eq > 0 && seg.slice(0, eq).trim().toLowerCase() === secondaryKey) {
      secondary = seg.slice(eq + 1).trim();
    }
  }
  return { primary: segs[0] ?? '', secondary };
}

/**
 * Locates a text selection inside a ```chart block (by chartIndex + DOM role hint).
 * Falls back cleanly to block-editor mode when the selection maps to computed SVG axes or is ambiguous.
 */
export function locateChartSelection(
  bodyMarkdown: string,
  input: ChartSelectionInput,
): ChartSelectionLocateResult | null {
  const blocks = parseMarkdownBlocks(bodyMarkdown);
  const chartBlock = blocks.find((b) => b.kind === 'chart' && b.chartIndex === input.chartIndex);
  if (
    !chartBlock ||
    chartBlock.chartBodyStart === undefined ||
    chartBlock.chartBodyEnd === undefined ||
    chartBlock.chartRawBody === undefined
  ) {
    return null;
  }

  const baseResult: ChartSelectionLocateResult = {
    matched: false,
    chartBlockStart: chartBlock.start,
    chartBlockEnd: chartBlock.end,
    chartBodyStart: chartBlock.chartBodyStart,
    chartBodyEnd: chartBlock.chartBodyEnd,
    chartRawBody: chartBlock.chartRawBody,
    fallbackToBlockEditor: true,
  };

  let needle = normalizePlainForMatch(input.selectedText);
  if (!needle) return baseResult;

  if (input.roleHint === 'unit') {
    needle = needle.replace(/^단위:\s*/, '').trim();
  } else if (input.roleHint === 'source') {
    needle = needle.replace(/^출처:\s*/, '').trim();
  }
  if (!needle) return baseResult;

  const bodyAbsStart = chartBlock.chartBodyStart;
  const lines = splitLineSpans(chartBlock.chartRawBody);

  const findInSegment = (segText: string, segAbsStart: number): { start: number; end: number } | null => {
    const idx = segText.indexOf(needle);
    if (idx !== -1) {
      return { start: segAbsStart + idx, end: segAbsStart + idx + needle.length };
    }
    const deComma = needle.replace(/,/g, '');
    if (deComma !== needle) {
      const numIdx = segText.indexOf(deComma);
      if (numIdx !== -1) {
        return { start: segAbsStart + numIdx, end: segAbsStart + numIdx + deComma.length };
      }
    }
    return null;
  };

  const makeMatch = (start: number, end: number): ChartSelectionLocateResult => ({
    ...baseResult,
    matched: true,
    rangeStart: start,
    rangeEnd: end,
    rawSlice: bodyMarkdown.slice(start, end),
    fallbackToBlockEditor: false,
  });

  const hint = input.roleHint ?? 'unknown';
  const isAlt = input.loopMode === 'alt';

  const targetMetaKey = META_KEY_FOR_HINT[hint];
  if (targetMetaKey) {
    for (const ln of lines) {
      const colonIdx = ln.text.indexOf(':');
      if (colonIdx <= 0) continue;
      const lineKey = ln.text.slice(0, colonIdx).trim().toLowerCase();
      const matchesMetaKey =
        targetMetaKey === 'unit'
          ? lineKey === 'unit' ||
            lineKey === 'unit_left' ||
            lineKey === 'left_unit' ||
            lineKey === 'unit_right' ||
            lineKey === 'right_unit'
          : lineKey === targetMetaKey;
      if (!matchesMetaKey) continue;
      const valStart = colonIdx + 1;
      const valText = ln.text.slice(valStart);
      if ((targetMetaKey === 'note' || targetMetaKey === 'center') && isAlt) {
        const altMatch = /\|\s*alt\s*=\s*(.*)$/i.exec(valText);
        if (altMatch) {
          const altRel = valText.indexOf(altMatch[1]!, altMatch.index);
          const hit = findInSegment(altMatch[1]!, bodyAbsStart + ln.start + valStart + altRel);
          if (hit) return makeMatch(hit.start, hit.end);
        }
      }
      const hit = findInSegment(valText, bodyAbsStart + ln.start + valStart);
      if (hit) return makeMatch(hit.start, hit.end);
    }
  }

  const dataLineHits: Array<{ start: number; end: number; priority: number }> = [];

  for (const ln of lines) {
    const trimmed = ln.text.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const colonIdx = ln.text.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = ln.text.slice(0, colonIdx).trim();
    if (CHART_META_KEYS.has(key.toLowerCase())) continue;

    if (hint === 'bar-label' || hint === 'loop-node-title') {
      const hit = findInSegment(ln.text.slice(0, colonIdx), bodyAbsStart + ln.start);
      if (hit) dataLineHits.push({ ...hit, priority: 10 });
      continue;
    }

    const valPart = ln.text.slice(colonIdx + 1);
    const valAbsStart = bodyAbsStart + ln.start + colonIdx + 1;

    if (hint === 'bar-value') {
      const dispMatch = /display\s*=\s*([^|]+)/i.exec(valPart);
      if (dispMatch) {
        const dispValStart = dispMatch.index + dispMatch[0].indexOf(dispMatch[1]!);
        const hit = findInSegment(dispMatch[1]!, valAbsStart + dispValStart);
        if (hit) {
          dataLineHits.push({ ...hit, priority: 10 });
          continue;
        }
      }
      const firstPipe = valPart.indexOf('|');
      const primaryVal = firstPipe === -1 ? valPart : valPart.slice(0, firstPipe);
      const hit = findInSegment(primaryVal, valAbsStart);
      if (hit) dataLineHits.push({ ...hit, priority: 10 });
      continue;
    }

    if (hint === 'loop-node-desc' || hint === 'loop-tag' || hint === 'loop-arrow') {
      const fieldPattern =
        hint === 'loop-node-desc'
          ? isAlt
            ? /alt_desc\s*=\s*([^|]+)/i
            : null
          : hint === 'loop-tag'
            ? isAlt
              ? /alt_tag\s*=\s*([^|]+)/i
              : /(?:^|\|)\s*tag\s*=\s*([^|]+)/i
            : isAlt
              ? /alt_arrow\s*=\s*([^|]+)/i
              : /(?:^|\|)\s*arrow\s*=\s*([^|]+)/i;

      if (fieldPattern) {
        const m = fieldPattern.exec(valPart);
        if (m && m[1]) {
          const relStart = m.index + m[0].indexOf(m[1]);
          const hit = findInSegment(m[1], valAbsStart + relStart);
          if (hit) {
            dataLineHits.push({ ...hit, priority: 10 });
            continue;
          }
        }
      } else if (hint === 'loop-node-desc' && !isAlt) {
        const firstPipe = valPart.indexOf('|');
        const descPart = firstPipe === -1 ? valPart : valPart.slice(0, firstPipe);
        const hit = findInSegment(descPart, valAbsStart);
        if (hit) {
          dataLineHits.push({ ...hit, priority: 10 });
          continue;
        }
      }
    }

    const anyHit = findInSegment(ln.text, bodyAbsStart + ln.start);
    if (anyHit) {
      dataLineHits.push({ ...anyHit, priority: 1 });
    }
  }

  if (dataLineHits.length === 1) {
    return makeMatch(dataLineHits[0]!.start, dataLineHits[0]!.end);
  }
  const highPriority = dataLineHits.filter((h) => h.priority >= 10);
  if (highPriority.length === 1) {
    return makeMatch(highPriority[0]!.start, highPriority[0]!.end);
  }

  if (hint === 'svg-text' || hint === 'unknown') {
    const allMatches: Array<{ start: number; end: number }> = [];
    for (const ln of lines) {
      const hit = findInSegment(ln.text, bodyAbsStart + ln.start);
      if (hit) allMatches.push(hit);
    }
    if (allMatches.length === 1) {
      return makeMatch(allMatches[0]!.start, allMatches[0]!.end);
    }
  }

  return baseResult;
}

/**
 * Parses raw ```chart body into an editable structured draft for all 5 chart types.
 */
export function parseChartBlockForEditor(rawBody: string): EditableChartDraft {
  const draft: EditableChartDraft = {
    type: 'bar',
    title: '',
    unit: '',
    unitRight: '',
    note: '',
    altNote: '',
    source: '',
    baselineValue: '',
    baselineLabel: '',
    series: [],
    points: [],
    modes: ['기본 흐름', '전환 시'],
    center: '',
    altCenter: '',
    externalLabel: '',
    externalDesc: '',
    externalStatus: '',
    externalAltStatus: '',
    loopNodes: [],
  };

  const lines = (typeof rawBody === 'string' ? rawBody : '')
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const dataRows: Array<{ label: string; rawVal: string }> = [];

  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim();
    const keyLower = key.toLowerCase();

    if (keyLower === 'type') {
      const t = val.toLowerCase();
      if (t === 'bar' || t === 'line' || t === 'multi-line' || t === 'log-bar' || t === 'loop') {
        draft.type = t;
      }
      continue;
    }
    if (keyLower === 'title') {
      draft.title = val;
      continue;
    }
    if (keyLower === 'unit' || keyLower === 'unit_left' || keyLower === 'left_unit') {
      draft.unit = val;
      continue;
    }
    if (keyLower === 'unit_right' || keyLower === 'right_unit') {
      draft.unitRight = val;
      continue;
    }
    if (keyLower === 'source') {
      draft.source = val;
      continue;
    }
    if (keyLower === 'note') {
      const parsed = parsePipeKeyValueField(val, 'alt');
      draft.note = parsed.primary;
      if (parsed.secondary) draft.altNote = parsed.secondary;
      continue;
    }
    if (keyLower === 'baseline') {
      const parsed = parsePipeKeyValueField(val, 'label');
      draft.baselineValue = parsed.primary;
      if (parsed.secondary) draft.baselineLabel = parsed.secondary;
      continue;
    }
    if (keyLower === 'series') {
      const defaultTones: EditableChartTone[] = ['primary', 'pressure', 'teal', 'watch'];
      draft.series = val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
        .map((entry, idx) => {
          const segs = entry.split('|').map((p) => p.trim());
          let tone: EditableChartTone = defaultTones[idx % defaultTones.length]!;
          let axis: EditableChartAxis = 'left';
          for (const seg of segs.slice(1)) {
            const eq = seg.indexOf('=');
            if (eq <= 0) continue;
            const k = seg.slice(0, eq).trim().toLowerCase();
            const v = seg.slice(eq + 1).trim().toLowerCase();
            if (k === 'tone') {
              const cand = v as EditableChartTone;
              if (VALID_TONES.has(cand)) tone = cand;
            } else if (k === 'axis' && (v === 'right' || v === 'r')) {
              axis = 'right';
            }
          }
          return { label: segs[0] ?? '', tone, axis };
        });
      continue;
    }
    if (keyLower === 'modes') {
      const parts = val
        .split(/[,|]/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length >= 2) {
        draft.modes = [parts[0]!, parts[1]!];
      }
      continue;
    }
    if (keyLower === 'center') {
      const parsed = parsePipeKeyValueField(val, 'alt');
      draft.center = parsed.primary;
      if (parsed.secondary) draft.altCenter = parsed.secondary;
      continue;
    }
    if (keyLower === 'external') {
      const segs = val.split('|').map((s) => s.trim());
      draft.externalLabel = segs[0] ?? '';
      const descParts: string[] = [];
      for (const seg of segs.slice(1)) {
        const eq = seg.indexOf('=');
        if (eq > 0) {
          const k = seg.slice(0, eq).trim().toLowerCase();
          const v = seg.slice(eq + 1).trim();
          if (k === 'status') draft.externalStatus = v;
          else if (k === 'alt_status') draft.externalAltStatus = v;
          else if (k === 'arrow') draft.externalArrow = v;
          else if (k === 'alt_arrow') draft.externalAltArrow = v;
        } else if (seg) {
          descParts.push(seg);
        }
      }
      draft.externalDesc = descParts.join(' · ');
      continue;
    }

    dataRows.push({ label: key, rawVal: val });
  }

  if (draft.type === 'line' && draft.series.length >= 2) {
    draft.type = 'multi-line';
  }

  if (draft.type === 'loop') {
    draft.loopNodes = dataRows.slice(0, 4).map((row) => {
      const segs = row.rawVal.split('|').map((s) => s.trim());
      const node: EditableLoopNodeRow = {
        title: row.label,
        desc: segs[0] ?? '',
        tag: '',
        arrow: '',
        tone: 'primary',
        altDesc: '',
        altTag: '',
        altArrow: '',
        altTone: '',
      };
      for (const seg of segs.slice(1)) {
        const eq = seg.indexOf('=');
        if (eq <= 0) continue;
        const k = seg.slice(0, eq).trim().toLowerCase();
        const v = seg.slice(eq + 1).trim();
        if (k === 'tag') node.tag = v;
        else if (k === 'arrow') node.arrow = v;
        else if (k === 'tone' && VALID_TONES.has(v.toLowerCase() as EditableChartTone)) {
          node.tone = v.toLowerCase() as EditableChartTone;
        } else if (k === 'alt_desc') node.altDesc = v;
        else if (k === 'alt_tag') node.altTag = v;
        else if (k === 'alt_arrow') node.altArrow = v;
        else if (k === 'alt_tone' && VALID_TONES.has(v.toLowerCase() as EditableChartTone)) {
          node.altTone = v.toLowerCase() as EditableChartTone;
        }
      }
      return node;
    });
  } else if (draft.type === 'multi-line') {
    const seriesLen = Math.max(2, draft.series.length);
    draft.points = dataRows.map((row) => {
      const tokens = row.rawVal.includes('|')
        ? row.rawVal.split('|').map((t) => t.trim())
        : row.rawVal.split(',').map((t) => t.trim());
      return {
        label: row.label,
        value: tokens[0] ?? '',
        values: Array.from({ length: seriesLen }, (_, idx) => tokens[idx] ?? '-'),
      };
    });
  } else {
    draft.points = dataRows.map((row) => {
      const segs = row.rawVal.split('|').map((s) => s.trim());
      const pt: EditableChartPointRow = {
        label: row.label,
        value: segs[0] ?? '',
        display: '',
        badge: '',
        sub: '',
        tone: '',
        group: '',
      };
      for (const seg of segs.slice(1)) {
        const eq = seg.indexOf('=');
        if (eq <= 0) continue;
        const k = seg.slice(0, eq).trim().toLowerCase();
        const v = seg.slice(eq + 1).trim();
        if (k === 'display') pt.display = v;
        else if (k === 'badge') pt.badge = v;
        else if (k === 'sub') pt.sub = v;
        else if (k === 'group') pt.group = v;
        else if (k === 'tone' && VALID_TONES.has(v.toLowerCase() as EditableChartTone)) {
          pt.tone = v.toLowerCase() as EditableChartTone;
        }
      }
      return pt;
    });
  }

  return draft;
}

/**
 * Serializes a structured chart draft back into clean ```chart DSL lines (body only, without fences).
 */
export function serializeChartBlockFromEditor(draft: EditableChartDraft): string {
  const clean = (v?: string): string =>
    (typeof v === 'string' ? v : '')
      .replace(/\r\n|\r|\n/g, ' ')
      .replace(/`{3,}/g, "'''")
      .trim();
  const cleanPipeVal = (v?: string): string => clean(v).replace(/\|/g, '/').trim();
  const cleanRowLabel = (v?: string): string => {
    const base = cleanPipeVal(v).replace(/:/g, ' ').replace(/^#+/, '').trim();
    return base && CHART_META_KEYS.has(base.toLowerCase()) ? `${base} 항목` : base;
  };
  const cleanSeriesLabel = (v?: string): string => cleanPipeVal(v).replace(/,/g, ' ').trim();
  const safeType: EditableChartType =
    draft.type === 'bar' ||
    draft.type === 'line' ||
    draft.type === 'multi-line' ||
    draft.type === 'log-bar' ||
    draft.type === 'loop'
      ? draft.type
      : 'bar';
  const safeSeries = Array.isArray(draft.series) ? draft.series : [];
  const safePoints = Array.isArray(draft.points) ? draft.points : [];
  const safeLoopNodes = Array.isArray(draft.loopNodes) ? draft.loopNodes : [];
  const safeModes = Array.isArray(draft.modes) ? draft.modes : ['', ''];
  const out: string[] = [];
  out.push(`type: ${safeType}`);
  if (clean(draft.title)) out.push(`title: ${clean(draft.title)}`);
  if (safeType !== 'loop' && clean(draft.unit)) out.push(`unit: ${clean(draft.unit)}`);
  if (safeType === 'multi-line' && clean(draft.unitRight)) {
    out.push(`unit_right: ${clean(draft.unitRight)}`);
  }

  if (safeType === 'multi-line' && safeSeries.length >= 2) {
    const seriesStr = safeSeries
      .map(
        (s) =>
          `${cleanSeriesLabel(s.label)} | tone=${VALID_TONES.has(s.tone) ? s.tone : 'primary'}${s.axis === 'right' ? ' | axis=right' : ''}`,
      )
      .join(', ');
    out.push(`series: ${seriesStr}`);
  }

  if (cleanPipeVal(draft.baselineValue)) {
    const bLine = cleanPipeVal(draft.baselineLabel)
      ? `${cleanPipeVal(draft.baselineValue)} | label=${cleanPipeVal(draft.baselineLabel)}`
      : cleanPipeVal(draft.baselineValue);
    out.push(`baseline: ${bLine}`);
  }

  if (safeType === 'loop') {
    if (cleanPipeVal(draft.center) || cleanPipeVal(draft.altCenter)) {
      const cLine = cleanPipeVal(draft.altCenter)
        ? `${cleanPipeVal(draft.center) || '순환'} | alt=${cleanPipeVal(draft.altCenter)}`
        : cleanPipeVal(draft.center);
      out.push(`center: ${cLine}`);
    }
    if (cleanSeriesLabel(safeModes[0]) && cleanSeriesLabel(safeModes[1])) {
      out.push(`modes: ${cleanSeriesLabel(safeModes[0])}, ${cleanSeriesLabel(safeModes[1])}`);
    }
    if (cleanPipeVal(draft.externalLabel)) {
      const extParts = [cleanPipeVal(draft.externalLabel)];
      if (cleanPipeVal(draft.externalDesc)) extParts.push(cleanPipeVal(draft.externalDesc));
      if (cleanPipeVal(draft.externalStatus)) extParts.push(`status=${cleanPipeVal(draft.externalStatus)}`);
      if (cleanPipeVal(draft.externalAltStatus)) {
        extParts.push(`alt_status=${cleanPipeVal(draft.externalAltStatus)}`);
      }
      if (cleanPipeVal(draft.externalArrow)) extParts.push(`arrow=${cleanPipeVal(draft.externalArrow)}`);
      if (cleanPipeVal(draft.externalAltArrow)) {
        extParts.push(`alt_arrow=${cleanPipeVal(draft.externalAltArrow)}`);
      }
      out.push(`external: ${extParts.join(' | ')}`);
    }
    for (const node of safeLoopNodes) {
      if (!cleanRowLabel(node.title) || !cleanPipeVal(node.desc)) continue;
      const parts = [cleanPipeVal(node.desc)];
      if (cleanPipeVal(node.tag)) parts.push(`tag=${cleanPipeVal(node.tag)}`);
      if (VALID_TONES.has(node.tone)) parts.push(`tone=${node.tone}`);
      if (cleanPipeVal(node.arrow)) parts.push(`arrow=${cleanPipeVal(node.arrow)}`);
      if (cleanPipeVal(node.altTag)) parts.push(`alt_tag=${cleanPipeVal(node.altTag)}`);
      if (cleanPipeVal(node.altDesc)) parts.push(`alt_desc=${cleanPipeVal(node.altDesc)}`);
      if (cleanPipeVal(node.altArrow)) parts.push(`alt_arrow=${cleanPipeVal(node.altArrow)}`);
      if (node.altTone && VALID_TONES.has(node.altTone)) parts.push(`alt_tone=${node.altTone}`);
      out.push(`${cleanRowLabel(node.title)}: ${parts.join(' | ')}`);
    }
  } else if (safeType === 'multi-line') {
    for (const pt of safePoints) {
      if (!cleanRowLabel(pt.label)) continue;
      const vals = (Array.isArray(pt.values) ? pt.values : [pt.value]).map((v) => cleanPipeVal(v) || '-');
      out.push(`${cleanRowLabel(pt.label)}: ${vals.join(' | ')}`);
    }
  } else {
    for (const pt of safePoints) {
      if (!cleanRowLabel(pt.label) || !cleanPipeVal(pt.value)) continue;
      const parts = [cleanPipeVal(pt.value)];
      if (cleanPipeVal(pt.badge)) parts.push(`badge=${cleanPipeVal(pt.badge)}`);
      if (cleanPipeVal(pt.sub)) parts.push(`sub=${cleanPipeVal(pt.sub)}`);
      if (cleanPipeVal(pt.display)) parts.push(`display=${cleanPipeVal(pt.display)}`);
      if (pt.tone && VALID_TONES.has(pt.tone)) parts.push(`tone=${pt.tone}`);
      if (cleanPipeVal(pt.group)) parts.push(`group=${cleanPipeVal(pt.group)}`);
      out.push(`${cleanRowLabel(pt.label)}: ${parts.join(' | ')}`);
    }
  }

  if (cleanPipeVal(draft.note) || cleanPipeVal(draft.altNote)) {
    const noteLine =
      safeType === 'loop' && cleanPipeVal(draft.altNote)
        ? `${cleanPipeVal(draft.note)} | alt=${cleanPipeVal(draft.altNote)}`
        : cleanPipeVal(draft.note);
    if (noteLine) out.push(`note: ${noteLine}`);
  }
  if (clean(draft.source)) out.push(`source: ${clean(draft.source)}`);

  return out.join('\n');
}
