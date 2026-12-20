export interface SanitizeNumericOptions {
  allowDecimal: boolean;
}

export interface CommitNumericOptions {
  min: number;
  max: number;
  fallback: number;
  decimals?: number;
}

function normalizeNumericChars(raw: string): string {
  return raw
    .replace(/[\uFF10-\uFF19]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\uFF0E/g, '.')
    .replace(/\uFF0C/g, ',')
    .replace(/[,\s]/g, '');
}

/**
 * Sanitizes raw text entered into a numeric text input.
 * Normalizes full-width digits/dots/commas and strips ASCII commas/spaces.
 * Returns null if the raw string contains disallowed characters (e.g. letters, minus, double dots),
 * signaling callers to keep the previous draft unchanged.
 */
export function sanitizeNumericDraft(
  raw: string,
  options: SanitizeNumericOptions,
): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = normalizeNumericChars(raw);
  const pattern = options?.allowDecimal ? /^\d*\.?\d*$/ : /^\d*$/;
  return pattern.test(cleaned) ? cleaned : null;
}

/**
 * Parses a sanitized numeric draft into a finite non-negative number,
 * or returns null for incomplete or non-decimal drafts such as "", ".", "1e5", or "0x10".
 */
export function parseNumericDraft(draft: string): number | null {
  if (typeof draft !== 'string') return null;
  const cleaned = normalizeNumericChars(draft);
  if (cleaned === '' || cleaned === '.' || !/^\d*\.?\d*$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (num === Number.POSITIVE_INFINITY) return Number.MAX_SAFE_INTEGER;
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

function roundToDecimals(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const places = Number.isFinite(decimals) ? Math.min(12, Math.max(0, Math.floor(decimals))) : 0;
  let result: number;
  if (places === 0) {
    result = Math.round(value);
  } else {
    const plain = formatPlainDecimal(value);
    const shifted = Number(`${plain}e${places}`);
    if (Number.isFinite(shifted) && Math.abs(shifted) < Number.MAX_SAFE_INTEGER) {
      result = Number(`${Math.round(shifted)}e-${places}`);
    } else {
      const factor = 10 ** places;
      const prod = value * factor;
      result = Number.isFinite(prod) ? Math.round(prod) / factor : value;
    }
  }
  return result === 0 ? 0 : result;
}

/**
 * Formats a finite number as a plain decimal string without scientific notation or "-0".
 */
export function formatPlainDecimal(value: number, maxDecimals?: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded =
    maxDecimals !== undefined && Number.isFinite(maxDecimals)
      ? roundToDecimals(value, maxDecimals)
      : value;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  const raw = String(normalized);
  if (!/[eE]/.test(raw)) return raw;

  const sign = normalized < 0 ? '-' : '';
  const [mantissa = '0', expPart = '0'] = raw.replace(/^-/, '').toLowerCase().split('e');
  const exponent = Number.parseInt(expPart, 10);
  const [intPart = '0', fracPart = ''] = mantissa.split('.');
  const digits = `${intPart}${fracPart}`;
  const decimalPos = intPart.length + exponent;

  if (decimalPos <= 0) {
    return (
      `${sign}0.${'0'.repeat(-decimalPos)}${digits}`
        .replace(/(\.\d*?[1-9])0+$/, '$1')
        .replace(/\.0+$/, '') || '0'
    );
  }
  if (decimalPos >= digits.length) {
    return `${sign}${digits}${'0'.repeat(decimalPos - digits.length)}`;
  }
  return `${sign}${digits.slice(0, decimalPos)}.${digits.slice(decimalPos)}`
    .replace(/(\.\d*?[1-9])0+$/, '$1')
    .replace(/\.0+$/, '');
}

/**
 * Commits a numeric draft on blur by parsing, clamping to [min, max], optionally rounding,
 * and formatting back to a clean decimal string with no scientific notation.
 */
export function commitNumericDraft(
  draft: string,
  options: CommitNumericOptions,
): { value: number; text: string } {
  const safeMin = Number.isFinite(options?.min) ? options.min : 0;
  const safeMax = Number.isFinite(options?.max) ? options.max : safeMin;
  const low = Math.min(safeMin, safeMax);
  const high = Math.max(safeMin, safeMax);
  const safeFallback = Number.isFinite(options?.fallback) ? options.fallback : low;
  const parsed = parseNumericDraft(draft);
  const rawValue = parsed === null ? safeFallback : parsed;
  const clamped = Math.min(high, Math.max(low, rawValue));
  const rounded =
    options?.decimals !== undefined ? roundToDecimals(clamped, options.decimals) : clamped;
  const bounded = Math.min(high, Math.max(low, rounded));
  const finalValue = Object.is(bounded, -0) ? 0 : bounded;
  return {
    value: finalValue,
    text: formatPlainDecimal(finalValue, options?.decimals),
  };
}

export function toEfficiencyBucket(pct: number): number {
  const safe = Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0;
  return Math.min(100, Math.max(0, Math.round(safe / 10) * 10));
}
