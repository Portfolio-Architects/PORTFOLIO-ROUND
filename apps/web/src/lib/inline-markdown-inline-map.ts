/**
 * Character-level plain-text <-> inline-markdown offset mapping and range balancing.
 */

import { normalizePlainForMatch } from './inline-markdown-blocks.js';

export interface InlineWrapperSpan {
  kind: 'underline' | 'strong' | 'del' | 'em' | 'code' | 'link';
  openStart: number;
  openEnd: number;
  closeStart: number;
  closeEnd: number;
  plainStart: number;
  plainEnd: number;
}

export interface InlinePlainMap {
  plain: string;
  charRawStart: number[];
  charRawEnd: number[];
  wrappers: InlineWrapperSpan[];
}

export interface TextRangeMatch {
  start: number;
  end: number;
  rawSlice: string;
  plainSlice: string;
}

const SYMMETRIC_WRAPPER_RULES: ReadonlyArray<{
  kind: 'underline' | 'strong' | 'del' | 'em';
  tokenLen: number;
  prefixCheck: (raw: string, i: number) => boolean;
  regex: RegExp;
}> = [
  {
    kind: 'underline',
    tokenLen: 2,
    prefixCheck: (raw, i) => raw[i] === '=' && raw[i + 1] === '=' && raw[i + 2] !== '=',
    regex: /^==(?=\S)((?:(?!==)[^\n])*?\S)==(?!=)/,
  },
  {
    kind: 'strong',
    tokenLen: 2,
    prefixCheck: (raw, i) => raw[i] === '*' && raw[i + 1] === '*' && raw[i + 2] !== '*',
    regex: /^\*\*(?=\S)((?:(?!\*\*)[^\n])*?\S)\*\*(?!\*)/,
  },
  {
    kind: 'del',
    tokenLen: 2,
    prefixCheck: (raw, i) => raw[i] === '~' && raw[i + 1] === '~' && raw[i + 2] !== '~',
    regex: /^~~(?=\S)((?:(?!~~)[\s\S])*?\S)~~(?!~)/,
  },
  {
    kind: 'em',
    tokenLen: 1,
    prefixCheck: (raw, i) => raw[i] === '*' && raw[i + 1] !== '*',
    regex: /^\*(?=\S)((?:(?!\*)[^\n])*?\S)\*(?!\*)/,
  },
];

/**
 * Builds a character-level map from rendered plain text back to raw inline markdown offsets.
 * Supports editorialMarked extensions: ==underline==, **bold**, ~~del~~, *em*, `code`, [label](url), <br>, and escapes.
 */
export function buildInlinePlainMap(raw: string): InlinePlainMap {
  let plain = '';
  const charRawStart: number[] = [];
  const charRawEnd: number[] = [];
  const wrappers: InlineWrapperSpan[] = [];

  const pushChar = (ch: string, rStart: number, rEnd: number) => {
    plain += ch;
    charRawStart.push(rStart);
    charRawEnd.push(rEnd);
  };

  const scan = (startIdx: number, endIdx: number) => {
    let i = startIdx;
    while (i < endIdx) {
      const slice = raw.slice(i, endIdx);

      // Strip leading blockquote marker after newline inside multi-line blockquote
      if (i > startIdx && raw[i - 1] === '\n') {
        const bqPrefix = /^[ \t]*>[ \t]?/.exec(slice);
        if (bqPrefix) {
          i += bqPrefix[0].length;
          continue;
        }
      }

      // 1. Escaped character (e.g. \|, \*, \\)
      if (raw[i] === '\\' && i + 1 < endIdx && /[\\`*_{}[\]()#+\-.!|~=]/.test(raw[i + 1]!)) {
        pushChar(raw[i + 1]!, i, i + 2);
        i += 2;
        continue;
      }

      // 2. HTML <br> / <br/>
      const brMatch = /^<br\s*\/?>/i.exec(slice);
      if (brMatch) {
        pushChar(' ', i, i + brMatch[0].length);
        i += brMatch[0].length;
        continue;
      }

      // 3. Inline code `...`
      if (raw[i] === '`') {
        const closeIdx = raw.indexOf('`', i + 1);
        if (closeIdx !== -1 && closeIdx < endIdx && !raw.slice(i + 1, closeIdx).includes('\n')) {
          const pStart = plain.length;
          for (let k = i + 1; k < closeIdx; k += 1) {
            pushChar(raw[k]!, k, k + 1);
          }
          wrappers.push({
            kind: 'code',
            openStart: i,
            openEnd: i + 1,
            closeStart: closeIdx,
            closeEnd: closeIdx + 1,
            plainStart: pStart,
            plainEnd: plain.length,
          });
          i = closeIdx + 1;
          continue;
        }
      }

      // 4. Image ![alt](url) -> skip alt text from rendered textContent
      if (raw[i] === '!' && raw[i + 1] === '[') {
        const imgMatch = /^!\[[^\]]*\]\([^)]*\)/.exec(slice);
        if (imgMatch) {
          i += imgMatch[0].length;
          continue;
        }
      }

      // 5. Link [label](url)
      if (raw[i] === '[') {
        const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)/.exec(slice);
        if (linkMatch) {
          const labelStart = i + 1;
          const labelEnd = labelStart + linkMatch[1]!.length;
          const fullEnd = i + linkMatch[0].length;
          const pStart = plain.length;
          scan(labelStart, labelEnd);
          wrappers.push({
            kind: 'link',
            openStart: i,
            openEnd: labelStart,
            closeStart: labelEnd,
            closeEnd: fullEnd,
            plainStart: pStart,
            plainEnd: plain.length,
          });
          i = fullEnd;
          continue;
        }
      }

      // 6–9. Symmetric emphasis wrappers (==underline==, **strong**, ~~del~~, *em*)
      let matchedWrapper = false;
      for (const rule of SYMMETRIC_WRAPPER_RULES) {
        if (!rule.prefixCheck(raw, i)) continue;
        const m = rule.regex.exec(slice);
        if (!m) continue;
        const innerStart = i + rule.tokenLen;
        const innerEnd = innerStart + (m[1]?.length ?? 0);
        const fullEnd = i + m[0].length;
        const pStart = plain.length;
        scan(innerStart, innerEnd);
        wrappers.push({
          kind: rule.kind,
          openStart: i,
          openEnd: innerStart,
          closeStart: innerEnd,
          closeEnd: fullEnd,
          plainStart: pStart,
          plainEnd: plain.length,
        });
        i = fullEnd;
        matchedWrapper = true;
        break;
      }
      if (matchedWrapper) continue;

      // 10. Newlines inside paragraph/blockquote become space for plain comparison
      if (raw[i] === '\r' && raw[i + 1] === '\n') {
        pushChar(' ', i, i + 2);
        i += 2;
        continue;
      }
      if (raw[i] === '\n') {
        pushChar(' ', i, i + 1);
        i += 1;
        continue;
      }

      pushChar(raw[i]!, i, i + 1);
      i += 1;
    }
  };

  scan(0, raw.length);
  return { plain, charRawStart, charRawEnd, wrappers };
}

/**
 * Aligns a selection range from a DOM string (where whitespace / <br> may slightly differ)
 * to exact indices inside `map.plain`.
 */
export function alignRangeToPlainMap(
  mapPlain: string,
  domBlockText: string,
  domStart: number,
  domEnd: number,
  selectedText: string,
): { plainStart: number; plainEnd: number } | null {
  const safeStart = Math.max(0, Math.min(domBlockText.length, domStart));
  const safeEnd = Math.max(safeStart, Math.min(domBlockText.length, domEnd));
  if (safeEnd <= safeStart && !selectedText.trim()) return null;

  const buildNorm = (str: string) => {
    let norm = '';
    const origStart: number[] = [];
    const origEnd: number[] = [];
    let i = 0;
    while (i < str.length) {
      if (/[\s\u00a0]/.test(str[i]!)) {
        const wsStart = i;
        while (i < str.length && /[\s\u00a0]/.test(str[i]!)) i += 1;
        if (norm.length > 0 && i < str.length) {
          norm += ' ';
          origStart.push(wsStart);
          origEnd.push(i);
        }
      } else {
        norm += str[i]!;
        origStart.push(i);
        origEnd.push(i + 1);
        i += 1;
      }
    }
    return { norm, origStart, origEnd };
  };

  const domNorm = buildNorm(domBlockText);
  const mapNorm = buildNorm(mapPlain);

  // Fast exact normalized match (common 99% path)
  if (domNorm.norm === mapNorm.norm && domNorm.norm.length > 0) {
    let nStart = domNorm.origStart.findIndex((_, idx) => domNorm.origEnd[idx]! > safeStart);
    if (nStart === -1) nStart = 0;
    let nEnd = domNorm.norm.length;
    for (let idx = domNorm.norm.length - 1; idx >= 0; idx -= 1) {
      if (domNorm.origStart[idx]! < safeEnd) {
        nEnd = idx + 1;
        break;
      }
    }
    if (nEnd > nStart) {
      return {
        plainStart: mapNorm.origStart[nStart]!,
        plainEnd: mapNorm.origEnd[nEnd - 1]!,
      };
    }
  }

  // Fallback: locate normalized `selectedText` closest to the relative offset ratio
  const normSelected = normalizePlainForMatch(selectedText);
  if (!normSelected) return null;

  const targetRatio = domBlockText.length > 0 ? safeStart / domBlockText.length : 0;
  const expectedNormIdx = Math.round(targetRatio * mapNorm.norm.length);

  let bestIdx = -1;
  let bestDist = Infinity;
  let searchFrom = 0;
  while (searchFrom <= mapNorm.norm.length) {
    const found = mapNorm.norm.indexOf(normSelected, searchFrom);
    if (found === -1) break;
    const dist = Math.abs(found - expectedNormIdx);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = found;
    }
    searchFrom = found + 1;
  }

  if (bestIdx === -1) return null;
  const endNormIdx = bestIdx + normSelected.length;
  return {
    plainStart: mapNorm.origStart[bestIdx]!,
    plainEnd: mapNorm.origEnd[endNormIdx - 1]!,
  };
}

/**
 * Maps a plain-text range `[plainStart, plainEnd)` in `rawMarkdown` to a balanced raw markdown range.
 * - Strictly inside a wrapper (`**foo bar**` -> selecting `foo`): keeps wrapper untouched.
 * - Exact wrapper match (`**foo bar**` -> selecting `foo bar`): includes `**...**` so user can edit/remove emphasis.
 * - Partial crossing of wrapper boundary: safely expands to include the full wrapper so unbalanced `**` / `==` never leak.
 */
export function mapPlainRangeToMarkdownRange(
  rawMarkdown: string,
  plainStart: number,
  plainEnd: number,
): TextRangeMatch | null {
  const map = buildInlinePlainMap(rawMarkdown);
  if (map.plain.length === 0) return null;

  let pStart = Math.max(0, Math.min(map.plain.length, plainStart));
  let pEnd = Math.max(pStart, Math.min(map.plain.length, plainEnd));

  while (pStart < pEnd && /\s/.test(map.plain[pStart]!)) pStart += 1;
  while (pEnd > pStart && /\s/.test(map.plain[pEnd - 1]!)) pEnd -= 1;
  if (pEnd <= pStart) return null;

  let rawStart = map.charRawStart[pStart]!;
  let rawEnd = map.charRawEnd[pEnd - 1]!;

  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const w of map.wrappers) {
      if (w.plainEnd <= w.plainStart) continue;

      const completelyOutside = w.plainEnd <= pStart || w.plainStart >= pEnd;
      const partialStrictlyInside =
        w.plainStart <= pStart &&
        pEnd <= w.plainEnd &&
        !(w.plainStart === pStart && w.plainEnd === pEnd);

      if (!completelyOutside && !partialStrictlyInside) {
        const nextRawStart = Math.min(rawStart, w.openStart);
        const nextRawEnd = Math.max(rawEnd, w.closeEnd);
        const nextPStart = Math.min(pStart, w.plainStart);
        const nextPEnd = Math.max(pEnd, w.plainEnd);
        if (
          nextRawStart !== rawStart ||
          nextRawEnd !== rawEnd ||
          nextPStart !== pStart ||
          nextPEnd !== pEnd
        ) {
          rawStart = nextRawStart;
          rawEnd = nextRawEnd;
          pStart = nextPStart;
          pEnd = nextPEnd;
          expanded = true;
        }
      }
    }
  }

  return {
    start: rawStart,
    end: rawEnd,
    rawSlice: rawMarkdown.slice(rawStart, rawEnd),
    plainSlice: map.plain.slice(pStart, pEnd),
  };
}
