export interface SanitizeNumericOptions {
  allowDecimal: boolean;
}

export interface CommitNumericOptions {
  min: number;
  max: number;
  fallback: number;
  decimals?: number;
}

/**
 * Sanitizes raw text entered into a numeric text input.
 * Returns null if the raw string contains disallowed characters (e.g. letters, minus, double dots),
 * signaling callers to keep the previous draft unchanged.
 */
export function sanitizeNumericDraft(
  raw: string,
  options: SanitizeNumericOptions,
): string | null {
  const cleaned = raw.replace(/[,\s]/g, '');
  const pattern = options.allowDecimal ? /^\d*\.?\d*$/ : /^\d*$/;
  return pattern.test(cleaned) ? cleaned : null;
}

/**
 * Parses a sanitized numeric draft into a finite non-negative number,
 * or returns null for incomplete drafts such as "" or ".".
 */
export function parseNumericDraft(draft: string): number | null {
  const cleaned = draft.replace(/[,\s]/g, '');
  if (cleaned === '' || cleaned === '.') return null;
  const num = Number(cleaned);
  if (num === Number.POSITIVE_INFINITY) return Number.MAX_SAFE_INTEGER;
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

function roundToDecimals(value: number, decimals: number): number {
  if (decimals <= 0) return Math.round(value);
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Commits a numeric draft on blur by parsing, clamping to [min, max], optionally rounding,
 * and formatting back to a clean decimal string with no scientific notation.
 */
export function commitNumericDraft(
  draft: string,
  options: CommitNumericOptions,
): { value: number; text: string } {
  const parsed = parseNumericDraft(draft);
  const rawValue = parsed === null ? options.fallback : parsed;
  const clamped = Math.min(options.max, Math.max(options.min, rawValue));
  const rounded =
    options.decimals !== undefined ? roundToDecimals(clamped, options.decimals) : clamped;
  const bounded = Math.min(options.max, Math.max(options.min, rounded));
  const finalValue = Object.is(bounded, -0) ? 0 : bounded;
  return {
    value: finalValue,
    text: String(finalValue),
  };
}
