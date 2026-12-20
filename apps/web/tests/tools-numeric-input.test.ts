import { describe, expect, it } from 'vitest';
import {
  commitNumericDraft,
  formatPlainDecimal,
  parseNumericDraft,
  sanitizeNumericDraft,
} from '../src/lib/tools/numeric-input.js';

describe('numeric-input helpers', () => {
  it('allows empty strings, integers, and comma-formatted pastes while rejecting invalid characters', () => {
    expect(sanitizeNumericDraft('', { allowDecimal: false })).toBe('');
    expect(sanitizeNumericDraft('1000', { allowDecimal: false })).toBe('1000');
    expect(sanitizeNumericDraft('1,250', { allowDecimal: false })).toBe('1250');
    expect(sanitizeNumericDraft(' 40,000 ', { allowDecimal: false })).toBe('40000');
    expect(sanitizeNumericDraft('12.5', { allowDecimal: false })).toBeNull();
    expect(sanitizeNumericDraft('-50', { allowDecimal: false })).toBeNull();
    expect(sanitizeNumericDraft('10a', { allowDecimal: false })).toBeNull();
    expect(sanitizeNumericDraft('1e5', { allowDecimal: false })).toBeNull();
  });

  it('preserves intermediate decimal drafts during key-by-key typing and Backspace', () => {
    expect(sanitizeNumericDraft('', { allowDecimal: true })).toBe('');
    expect(sanitizeNumericDraft('.', { allowDecimal: true })).toBe('.');
    expect(sanitizeNumericDraft('7.', { allowDecimal: true })).toBe('7.');
    expect(sanitizeNumericDraft('0.', { allowDecimal: true })).toBe('0.');
    expect(sanitizeNumericDraft('0.0', { allowDecimal: true })).toBe('0.0');
    expect(sanitizeNumericDraft('0.05', { allowDecimal: true })).toBe('0.05');
    expect(sanitizeNumericDraft('.5', { allowDecimal: true })).toBe('.5');
    expect(sanitizeNumericDraft('1,234.56', { allowDecimal: true })).toBe('1234.56');
    expect(sanitizeNumericDraft('12.3.4', { allowDecimal: true })).toBeNull();
    expect(sanitizeNumericDraft('-1.5', { allowDecimal: true })).toBeNull();
    expect(sanitizeNumericDraft('7.5%', { allowDecimal: true })).toBeNull();
  });

  it('returns null for incomplete drafts so live handlers do not snap back unexpectedly', () => {
    expect(parseNumericDraft('')).toBeNull();
    expect(parseNumericDraft('   ')).toBeNull();
    expect(parseNumericDraft('.')).toBeNull();
    expect(parseNumericDraft('0')).toBe(0);
    expect(parseNumericDraft('7.')).toBe(7);
    expect(parseNumericDraft('.5')).toBe(0.5);
    expect(parseNumericDraft('102.75')).toBe(102.75);
    expect(parseNumericDraft('1,500.25')).toBe(1500.25);
    expect(parseNumericDraft('9'.repeat(400))).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('commits, clamps, and formats cleanly on blur without scientific notation', () => {
    expect(
      commitNumericDraft('', { min: 0, max: 200_000, fallback: 0, decimals: 0 }),
    ).toEqual({ value: 0, text: '0' });

    expect(
      commitNumericDraft('250000', { min: 0, max: 200_000, fallback: 0, decimals: 0 }),
    ).toEqual({ value: 200_000, text: '200000' });

    expect(
      commitNumericDraft('', { min: 500, max: 3000, fallback: 1400, decimals: 0 }),
    ).toEqual({ value: 1400, text: '1400' });

    expect(
      commitNumericDraft('100', { min: 500, max: 3000, fallback: 1400, decimals: 0 }),
    ).toEqual({ value: 500, text: '500' });

    expect(
      commitNumericDraft('7.', { min: 0, max: 20, fallback: 0, decimals: 1 }),
    ).toEqual({ value: 7, text: '7' });

    expect(
      commitNumericDraft('.5', { min: 0, max: 10, fallback: 0, decimals: 1 }),
    ).toEqual({ value: 0.5, text: '0.5' });

    expect(
      commitNumericDraft('35.4', { min: 0, max: 20, fallback: 0, decimals: 1 }),
    ).toEqual({ value: 20, text: '20' });

    expect(
      commitNumericDraft('0.0000001', { min: 0, max: 10_000_000, fallback: 0, decimals: 6 }),
    ).toEqual({ value: 0, text: '0' });

    expect(
      commitNumericDraft('102.75', { min: 0, max: 100_000_000, fallback: 0, decimals: 6 }),
    ).toEqual({ value: 102.75, text: '102.75' });

    expect(
      commitNumericDraft('9'.repeat(400), { min: 0, max: 20, fallback: 0, decimals: 1 }),
    ).toEqual({ value: 20, text: '20' });
  });

  it('normalizes full-width digits/punctuation, rejects non-decimal JS literals, rounds decimals accurately, and never outputs scientific notation', () => {
    expect(sanitizeNumericDraft('\uFF11\uFF12\uFF13\uFF0E\uFF14', { allowDecimal: true })).toBe(
      '123.4',
    );
    expect(sanitizeNumericDraft('\uFF11\uFF0C\uFF12\uFF15\uFF10', { allowDecimal: false })).toBe(
      '1250',
    );

    expect(parseNumericDraft('0x10')).toBeNull();
    expect(parseNumericDraft('1e5')).toBeNull();
    expect(parseNumericDraft('Infinity')).toBeNull();
    expect(parseNumericDraft('+5')).toBeNull();

    // Decimal-safe rounding avoids 1.005 * 100 === 100.49999999999999 drift
    expect(
      commitNumericDraft('1.005', { min: 0, max: 100, fallback: 0, decimals: 2 }),
    ).toEqual({ value: 1.01, text: '1.01' });
    expect(
      commitNumericDraft('1.15', { min: 0, max: 20, fallback: 0, decimals: 1 }),
    ).toEqual({ value: 1.2, text: '1.2' });

    // Never outputs scientific notation even when decimals is omitted or >= 7
    expect(
      commitNumericDraft('0.0000001', { min: 0, max: 100, fallback: 0 }),
    ).toEqual({ value: 0.0000001, text: '0.0000001' });
    expect(
      commitNumericDraft('0.0000005', { min: 0, max: 100, fallback: 0, decimals: 7 }),
    ).toEqual({ value: 0.0000005, text: '0.0000005' });
    expect(formatPlainDecimal(1e-7)).toBe('0.0000001');
    expect(formatPlainDecimal(1e21)).toBe('1000000000000000000000');
    // Negative numbers rounding to zero must normalize to "0", never "-0"
    expect(formatPlainDecimal(-0.001, 2)).toBe('0');
    expect(formatPlainDecimal(-0, 2)).toBe('0');
    // Non-finite options and inverted min/max bounds never produce NaN
    expect(
      commitNumericDraft('', { min: 100, max: 50, fallback: Number.NaN, decimals: Number.NaN }),
    ).toEqual({ value: 50, text: '50' });
    expect(
      commitNumericDraft('75', { min: 100, max: 50, fallback: 60, decimals: 1 }),
    ).toEqual({ value: 75, text: '75' });
    // Extremely large decimals must cap safely instead of overflowing 10 ** decimals to Infinity/Infinity = NaN (RSI Cycle 57)
    expect(
      commitNumericDraft('12.345', { min: 0, max: 100, fallback: 0, decimals: 500 }),
    ).toEqual({ value: 12.345, text: '12.345' });
    expect(
      commitNumericDraft('99.12345678901234', { min: 0, max: 100, fallback: 0, decimals: 1000 }),
    ).toEqual({ value: 99.123456789012, text: '99.123456789012' });

    // Non-string runtime inputs never crash and return null / fallback safely (Cycle 103)
    expect(sanitizeNumericDraft(null as unknown as string, { allowDecimal: true })).toBeNull();
    expect(sanitizeNumericDraft(123 as unknown as string, { allowDecimal: false })).toBeNull();
    expect(parseNumericDraft(undefined as unknown as string)).toBeNull();
    expect(commitNumericDraft(null as unknown as string, { min: 0, max: 100, fallback: 25 })).toEqual({
      value: 25,
      text: '25',
    });

    // Nullish options never crash sanitizeNumericDraft or commitNumericDraft (RSI Cycle 111)
    expect(sanitizeNumericDraft('123', null as unknown as { allowDecimal: boolean })).toBe('123');
    expect(
      commitNumericDraft('42', null as unknown as { min: number; max: number; fallback: number }),
    ).toEqual({ value: 0, text: '0' });
  });
});
