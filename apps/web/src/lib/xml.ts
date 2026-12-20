/**
 * Escapes XML 1.0 text/attribute values and strips illegal control, non-character,
 * and unpaired UTF-16 surrogate code points (preserving valid surrogate pairs).
 */
export function escapeXml(value: string): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/[\p{Cc}\uFFFE\uFFFF]/gu, (ch) =>
      ch === '\t' || ch === '\n' || ch === '\r' ? ch : '',
    )
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
