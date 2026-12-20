export type ChartTone = 'primary' | 'muted' | 'teal' | 'watch' | 'pressure';
export type ChartAxis = 'left' | 'right';

export interface ParsedChartSeries {
  label: string;
  tone: ChartTone;
  axis?: ChartAxis;
}

export interface ParsedChartBaseline {
  value: number;
  label?: string;
}

export interface ParsedChartPoint {
  label: string;
  value: number;
  values?: Array<number | null>;
  badge?: string;
  sub?: string;
  display?: string;
  tone?: ChartTone;
  group?: string;
}

export interface ParsedLoopNode {
  title: string;
  desc: string;
  tag?: string;
  arrow?: string;
  tone: ChartTone;
  altDesc?: string;
  altTag?: string;
  altArrow?: string;
  altTone?: ChartTone;
}

export interface ParsedLoopExternal {
  label: string;
  desc: string;
  status?: string;
  altStatus?: string;
  arrow?: string;
  altArrow?: string;
}

export interface ParsedLoopSpec {
  modes?: [string, string];
  center?: string;
  altCenter?: string;
  altNote?: string;
  external?: ParsedLoopExternal;
  nodes: ParsedLoopNode[];
}

export interface ParsedStackedSegment {
  value: number;
  label: string;
  tone: ChartTone;
  display?: string;
}

export interface ParsedStackedColumn {
  label: string;
  segments: ParsedStackedSegment[];
  result?: string;
  tone?: ChartTone;
  sub?: string;
  dashed?: boolean;
}

export interface ParsedChartSpec {
  type: 'bar' | 'line' | 'multi-line' | 'log-bar' | 'loop' | 'stacked-bar';
  title: string;
  unit: string;
  unitRight?: string;
  note?: string;
  source: string;
  series?: ParsedChartSeries[];
  baseline?: ParsedChartBaseline;
  loop?: ParsedLoopSpec;
  stacked?: ParsedStackedColumn[];
  points: ParsedChartPoint[];
}

export const ALLOWED_CHART_TONES = new Set<ChartTone>(['primary', 'muted', 'teal', 'watch', 'pressure']);
export const DEFAULT_SERIES_TONES: readonly ChartTone[] = ['primary', 'pressure', 'teal', 'watch'];

export function escapeHtmlAttr(value: string): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeHtmlText(value: string): string {
  return escapeHtmlAttr(value);
}

/** Slices a string to at most `maxLen` UTF-16 code units without splitting a surrogate pair. */
export function sliceUtf16Safe(value: string, maxLen: number): string {
  if (typeof value !== 'string' || value.length === 0) return '';
  if (!Number.isFinite(maxLen)) return maxLen === Number.POSITIVE_INFINITY ? value : '';
  const safeMax = Math.floor(maxLen);
  if (safeMax <= 0) return '';
  if (value.length <= safeMax) return value;
  const sliced = value.slice(0, safeMax);
  const lastCode = sliced.charCodeAt(sliced.length - 1);
  return lastCode >= 0xd800 && lastCode <= 0xdbff ? sliced.slice(0, -1) : sliced;
}

export function sanitizeChartTone(tone: unknown, fallback: ChartTone = 'muted'): ChartTone {
  return typeof tone === 'string' && ALLOWED_CHART_TONES.has(tone as ChartTone)
    ? (tone as ChartTone)
    : fallback;
}

export function formatChartNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const normalized = Object.is(value, -0) ? 0 : value;
  if (Math.abs(normalized) >= 1e15) return normalized.toExponential(2);
  if (Number.isInteger(normalized)) return normalized.toLocaleString('en-US');
  const rounded = Number(normalized.toFixed(2));
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  return safe.toLocaleString('en-US', {
    maximumFractionDigits: 2,
  });
}

export function resolveLogBarToneColor(tone?: ChartTone): string {
  if (tone === 'muted') return 'var(--ink-muted)';
  if (tone === 'teal') return 'var(--semantic-benefit)';
  if (tone === 'pressure') return 'var(--semantic-pressure)';
  if (tone === 'watch') return 'var(--semantic-watch)';
  return 'var(--sector-cobalt)';
}

export function renderMixedMonoSvgText(rawText: string): string {
  if (typeof rawText !== 'string' || !rawText) return '';
  const parts = rawText.split(/(\d[\d.,+%-]*)/g);
  return parts
    .filter((part) => part.length > 0)
    .map((part) =>
      /^\d/.test(part)
        ? `<tspan class="font-mono-num">${escapeHtmlText(part)}</tspan>`
        : escapeHtmlText(part),
    )
    .join('');
}

export function renderChartFooterHtml(spec: Pick<ParsedChartSpec, 'note' | 'source'>): string {
  const footerBits: string[] = [];
  if (spec.note) footerBits.push(`<span>${escapeHtmlText(spec.note)}</span>`);
  if (spec.source) footerBits.push(`<span>출처: ${escapeHtmlText(spec.source)}</span>`);
  return footerBits.length > 0
    ? `<div class="editorial-chart-source editorial-chart-footer">${footerBits.join('')}</div>`
    : '';
}
