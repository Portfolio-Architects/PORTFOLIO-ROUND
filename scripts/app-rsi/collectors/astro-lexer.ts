import ts from 'typescript';
import {
  blankRangesPreservingNewlines,
  extractJsCommentRangesFromSf,
  findOpeningTagEnd,
  getScriptKindForPath,
  isDirectRenderSafeMarkdownHtmlCall,
  unwrapParens,
  type TextRange,
} from './source-lexer.js';

export interface AstroSections {
  frontmatterBody: string;
  scriptBodies: string[];
  markupOnly: string;
  templateComments: string[];
}

export interface SetHtmlAttribute {
  kind: 'expr' | 'string';
  value: string;
  line: number;
}

const HTML_VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

export function skipJsStringOrComment(source: string, pos: number): number {
  if (typeof source !== 'string' || !Number.isFinite(pos) || pos < 0 || pos >= source.length) {
    return Number.isFinite(pos) ? pos : 0;
  }
  const ch = source[pos];
  const next = source[pos + 1];
  if (ch === '/' && next === '/') {
    let i = pos + 2;
    while (i < source.length && source[i] !== '\n' && source[i] !== '\r') i += 1;
    return i;
  }
  if (ch === '/' && next === '*') {
    const end = source.indexOf('*/', pos + 2);
    return end >= 0 ? end + 2 : source.length;
  }
  if (ch === "'" || ch === '"') {
    let i = pos + 1;
    while (i < source.length) {
      const c = source[i]!;
      if (c === '\\') {
        i += 2;
        continue;
      }
      if (c === ch) return i + 1;
      if (c === '\n' || c === '\r') return i;
      i += 1;
    }
    return source.length;
  }
  if (ch === '`') {
    let i = pos + 1;
    while (i < source.length) {
      const c = source[i]!;
      if (c === '\\') {
        i += 2;
        continue;
      }
      if (c === '`') return i + 1;
      if (c === '$' && source[i + 1] === '{') {
        i += 2;
        let depth = 1;
        while (i < source.length && depth > 0) {
          const inner = source[i]!;
          if (
            inner === "'" ||
            inner === '"' ||
            inner === '`' ||
            (inner === '/' && (source[i + 1] === '/' || source[i + 1] === '*'))
          ) {
            i = skipJsStringOrComment(source, i);
            continue;
          }
          if (inner === '{') depth += 1;
          else if (inner === '}') depth -= 1;
          i += 1;
        }
        continue;
      }
      i += 1;
    }
    return source.length;
  }
  return pos;
}

function collectJsCommentsInTagExpressions(
  source: string,
  tagStart: number,
  tagEnd: number,
  blankRanges: TextRange[],
  templateComments: string[],
): void {
  let pos = tagStart;
  while (pos < tagEnd) {
    const ch = source[pos]!;
    if (ch === "'" || ch === '"') {
      const end = skipJsStringOrComment(source, pos);
      pos = end > pos ? Math.min(end, tagEnd) : pos + 1;
      continue;
    }
    if (ch === '{') {
      let depth = 1;
      pos += 1;
      while (pos < tagEnd && depth > 0) {
        const c = source[pos]!;
        if (c === '/' && (source[pos + 1] === '/' || source[pos + 1] === '*')) {
          const end = Math.min(skipJsStringOrComment(source, pos), tagEnd);
          templateComments.push(source.slice(pos, end));
          blankRanges.push({ pos, end });
          pos = end;
          continue;
        }
        if (c === "'" || c === '"' || c === '`') {
          const end = skipJsStringOrComment(source, pos);
          pos = end > pos ? Math.min(end, tagEnd) : pos + 1;
          continue;
        }
        if (c === '{') depth += 1;
        else if (c === '}') depth -= 1;
        pos += 1;
      }
      continue;
    }
    pos += 1;
  }
}

function findAstroFrontmatterClose(
  source: string,
  fmBodyStart: number,
): { fmBodyEnd: number; fmFullEnd: number } | null {
  let pos = fmBodyStart;
  while (pos <= source.length) {
    const atLineStart = pos === fmBodyStart || source[pos - 1] === '\n' || source[pos - 1] === '\r';
    if (atLineStart && source.startsWith('---', pos)) {
      let after = pos + 3;
      while (after < source.length && (source[after] === ' ' || source[after] === '\t')) {
        after += 1;
      }
      if (after === source.length || source[after] === '\n' || source[after] === '\r') {
        const lineEnd =
          source[after] === '\r' && source[after + 1] === '\n'
            ? after + 2
            : after < source.length
              ? after + 1
              : after;
        const bodyEnd =
          pos > fmBodyStart && (source[pos - 1] === '\n' || source[pos - 1] === '\r')
            ? source[pos - 1] === '\n' && source[pos - 2] === '\r'
              ? pos - 2
              : pos - 1
            : pos;
        return { fmBodyEnd: bodyEnd, fmFullEnd: lineEnd };
      }
    }
    if (pos >= source.length) break;
    const ch = source[pos]!;
    if (
      ch === "'" ||
      ch === '"' ||
      ch === '`' ||
      (ch === '/' && (source[pos + 1] === '/' || source[pos + 1] === '*'))
    ) {
      const skipped = skipJsStringOrComment(source, pos);
      pos = skipped > pos ? skipped : pos + 1;
      continue;
    }
    pos += 1;
  }
  return null;
}

function findClosingTagRespectingCode(
  source: string,
  openEnd: number,
  tagName: 'script' | 'style',
): { bodyEnd: number; fullEnd: number } {
  const closePattern = new RegExp(`^</${tagName}\\s*>`, 'i');
  let pos = openEnd;
  while (pos < source.length) {
    if (source[pos] === '<' && source[pos + 1] === '/') {
      const m = source.slice(pos, pos + tagName.length + 12).match(closePattern);
      if (m) {
        return { bodyEnd: pos, fullEnd: pos + m[0].length };
      }
    }
    const ch = source[pos]!;
    if (tagName === 'script') {
      if (
        ch === "'" ||
        ch === '"' ||
        ch === '`' ||
        (ch === '/' && (source[pos + 1] === '/' || source[pos + 1] === '*'))
      ) {
        const skipped = skipJsStringOrComment(source, pos);
        if (skipped > pos && skipped < source.length) {
          pos = skipped;
          continue;
        }
      }
    } else {
      if (ch === "'" || ch === '"' || (ch === '/' && source[pos + 1] === '*')) {
        const skipped = skipJsStringOrComment(source, pos);
        if (skipped > pos && skipped < source.length) {
          pos = skipped;
          continue;
        }
      }
    }
    pos += 1;
  }

  // Fallback for malformed/unclosed strings inside script/style
  const fallbackRe = new RegExp(`</${tagName}\\s*>`, 'gi');
  fallbackRe.lastIndex = openEnd;
  const fallbackMatch = fallbackRe.exec(source);
  if (fallbackMatch) {
    return {
      bodyEnd: fallbackMatch.index,
      fullEnd: fallbackMatch.index + fallbackMatch[0].length,
    };
  }
  return { bodyEnd: source.length, fullEnd: source.length };
}

function canStartJsxTagAfter(source: string, ltPos: number): boolean {
  let i = ltPos - 1;
  while (i >= 0 && /\s/.test(source[i]!)) i -= 1;
  if (i < 0) return true;
  const prev = source[i]!;
  if ('({[=?:,&|!;,+>'.includes(prev)) return true;
  if (/[A-Za-z0-9_$]/.test(prev)) {
    let start = i;
    while (start > 0 && /[A-Za-z0-9_$]/.test(source[start - 1]!)) start -= 1;
    const word = source.slice(start, i + 1);
    return (
      word === 'return' ||
      word === 'case' ||
      word === 'default' ||
      word === 'yield' ||
      word === 'await'
    );
  }
  return false;
}

export function splitAstroFile(source: string): AstroSections {
  if (typeof source !== 'string') {
    return { frontmatterBody: '', scriptBodies: [], markupOnly: '', templateComments: [] };
  }
  const hasBom = source.startsWith('\uFEFF');
  const bodyStartOffset = hasBom ? 1 : 0;
  const blankRanges: TextRange[] = [];
  let frontmatterBody = '';
  let templateStart = bodyStartOffset;

  if (source.startsWith('---', bodyStartOffset)) {
    const afterOpen = bodyStartOffset + 3;
    const firstNewline = source.slice(afterOpen).match(/^[ \t]*(?:\r\n?|\n)/);
    if (firstNewline) {
      const fmBodyStart = afterOpen + firstNewline[0].length;
      const closeInfo = findAstroFrontmatterClose(source, fmBodyStart);
      if (closeInfo) {
        frontmatterBody = source.slice(fmBodyStart, closeInfo.fmBodyEnd);
        blankRanges.push({ pos: bodyStartOffset, end: closeInfo.fmFullEnd });
        templateStart = closeInfo.fmFullEnd;
      }
    }
  }

  // Single left-to-right state-machine pass over template body:
  // distinguishes HTML text/comments, paired <script>/<style> bodies (leaving opening tags
  // intact so set:html on paired <script>/<style> is still audited), and `{ ... }` JS
  // expressions (so JS comments are blanked and JS strings like `<!--` never swallow markup).
  const scriptBodies: string[] = [];
  const templateComments: string[] = [];

  type Frame =
    | { kind: 'html'; closeTag: string | null }
    | { kind: 'js_expr'; braceDepth: number };

  const stack: Frame[] = [{ kind: 'html', closeTag: null }];
  let pos = templateStart;

  while (pos < source.length) {
    const frame = stack[stack.length - 1]!;

    if (frame.kind === 'html') {
      if (source.startsWith('<!--', pos)) {
        const endIdx = source.indexOf('-->', pos + 4);
        if (endIdx >= 0) {
          const end = endIdx + 3;
          templateComments.push(source.slice(pos, end));
          blankRanges.push({ pos, end });
          pos = end;
        } else {
          pos += 4;
        }
        continue;
      }

      if (source[pos] === '{') {
        const commentOpen = source.slice(pos).match(/^\{\s*\/\*/);
        if (commentOpen) {
          const commentStart = pos + commentOpen[0].length - 2;
          const closeStar = source.indexOf('*/', commentStart + 2);
          if (closeStar >= 0) {
            const afterComment = source.slice(closeStar + 2).match(/^\s*\}/);
            if (afterComment) {
              const end = closeStar + 2 + afterComment[0].length;
              templateComments.push(source.slice(commentStart, closeStar + 2));
              blankRanges.push({ pos, end });
              pos = end;
              continue;
            }
          }
        }
        stack.push({ kind: 'js_expr', braceDepth: 1 });
        pos += 1;
        continue;
      }

      if (source[pos] === '<' && source[pos + 1] === '/') {
        const closeMatch = source
          .slice(pos, pos + 128)
          .match(/^<\/([A-Za-z][A-Za-z0-9:._-]*)?\s*>/);
        if (closeMatch) {
          const closedName = (closeMatch[1] ?? '').toLowerCase();
          pos += closeMatch[0].length;
          if (frame.closeTag !== null && closedName === frame.closeTag) {
            stack.pop();
          }
          continue;
        }
      }

      const specialMatch = source.slice(pos, pos + 10).match(/^<(script|style)(?=[\s/>])/i);
      if (specialMatch) {
        const tagName = specialMatch[1]!.toLowerCase() as 'script' | 'style';
        const openEnd = findOpeningTagEnd(source, pos + 1 + tagName.length);
        if (openEnd < 0) {
          pos += 1;
          continue;
        }
        collectJsCommentsInTagExpressions(source, pos, openEnd, blankRanges, templateComments);
        const openTag = source.slice(pos, openEnd);
        if (openTag.trimEnd().endsWith('/>')) {
          pos = openEnd;
          continue;
        }
        const { bodyEnd, fullEnd } = findClosingTagRespectingCode(source, openEnd, tagName);
        if (tagName === 'script') {
          scriptBodies.push(source.slice(openEnd, bodyEnd));
        }
        if (bodyEnd > openEnd) {
          blankRanges.push({ pos: openEnd, end: bodyEnd });
        }
        pos = fullEnd;
        continue;
      }

      const openTagMatch = source
        .slice(pos, pos + 128)
        .match(/^<([A-Za-z][A-Za-z0-9:._-]*)(?=[\s/>])/);
      if (openTagMatch) {
        const openEnd = findOpeningTagEnd(source, pos + 1 + openTagMatch[1]!.length);
        if (openEnd > pos) {
          collectJsCommentsInTagExpressions(source, pos, openEnd, blankRanges, templateComments);
          pos = openEnd;
          continue;
        }
      }

      pos += 1;
      continue;
    }

    // frame.kind === 'js_expr'
    const ch = source[pos]!;
    const next = source[pos + 1];

    if (ch === '/' && (next === '/' || next === '*')) {
      const end = skipJsStringOrComment(source, pos);
      templateComments.push(source.slice(pos, end));
      blankRanges.push({ pos, end });
      pos = end;
      continue;
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      const end = skipJsStringOrComment(source, pos);
      pos = end > pos ? end : pos + 1;
      continue;
    }

    if (ch === '{') {
      frame.braceDepth += 1;
      pos += 1;
      continue;
    }
    if (ch === '}') {
      frame.braceDepth -= 1;
      pos += 1;
      if (frame.braceDepth <= 0) {
        stack.pop();
      }
      continue;
    }

    if (ch === '<' && canStartJsxTagAfter(source, pos)) {
      if (source.startsWith('<>', pos)) {
        stack.push({ kind: 'html', closeTag: '' });
        pos += 2;
        continue;
      }
      const specialMatch = source.slice(pos, pos + 10).match(/^<(script|style)(?=[\s/>])/i);
      if (specialMatch) {
        const tagName = specialMatch[1]!.toLowerCase() as 'script' | 'style';
        const openEnd = findOpeningTagEnd(source, pos + 1 + tagName.length);
        if (openEnd > pos) {
          collectJsCommentsInTagExpressions(source, pos, openEnd, blankRanges, templateComments);
          const openTag = source.slice(pos, openEnd);
          if (openTag.trimEnd().endsWith('/>')) {
            pos = openEnd;
            continue;
          }
          const { bodyEnd, fullEnd } = findClosingTagRespectingCode(source, openEnd, tagName);
          if (tagName === 'script') {
            scriptBodies.push(source.slice(openEnd, bodyEnd));
          }
          if (bodyEnd > openEnd) {
            blankRanges.push({ pos: openEnd, end: bodyEnd });
          }
          pos = fullEnd;
          continue;
        }
      }
      const jsxTagMatch = source
        .slice(pos, pos + 128)
        .match(/^<([A-Za-z][A-Za-z0-9:._-]*)(?=[\s/>])/);
      if (jsxTagMatch) {
        const tagName = jsxTagMatch[1]!;
        const openEnd = findOpeningTagEnd(source, pos + 1 + tagName.length);
        if (openEnd > pos) {
          collectJsCommentsInTagExpressions(source, pos, openEnd, blankRanges, templateComments);
          const openTag = source.slice(pos, openEnd);
          pos = openEnd;
          if (!openTag.trimEnd().endsWith('/>') && !HTML_VOID_TAGS.has(tagName.toLowerCase())) {
            stack.push({ kind: 'html', closeTag: tagName.toLowerCase() });
          }
          continue;
        }
      }
    }

    pos += 1;
  }

  const markupOnly = blankRangesPreservingNewlines(source, blankRanges);

  return {
    frontmatterBody,
    scriptBodies,
    markupOnly,
    templateComments,
  };
}

export function extractSetHtmlAttributes(markup: string): SetHtmlAttribute[] {
  if (typeof markup !== 'string') return [];
  const results: SetHtmlAttribute[] = [];
  const attrRe = /\bset:html\s*=\s*/g;
  let match: RegExpExecArray | null;

  while ((match = attrRe.exec(markup)) !== null) {
    const attrPos = match.index;
    const valStart = attrPos + match[0].length;
    const ch = markup[valStart];
    const line = markup.slice(0, attrPos).split(/\r\n?|\n/).length;

    if (ch === '{') {
      let pos = valStart + 1;
      let depth = 1;
      while (pos < markup.length && depth > 0) {
        const c = markup[pos]!;
        if (
          c === "'" ||
          c === '"' ||
          c === '`' ||
          (c === '/' && (markup[pos + 1] === '/' || markup[pos + 1] === '*'))
        ) {
          const skipped = skipJsStringOrComment(markup, pos);
          pos = skipped > pos ? skipped : pos + 1;
          continue;
        }
        if (c === '{') depth += 1;
        else if (c === '}') depth -= 1;
        pos += 1;
      }
      const value = markup.slice(valStart + 1, Math.max(valStart + 1, pos - 1)).trim();
      results.push({ kind: 'expr', value, line });
      attrRe.lastIndex = pos;
    } else if (ch === '"' || ch === "'") {
      let pos = valStart + 1;
      while (pos < markup.length && markup[pos] !== ch) {
        if (markup[pos] === '\\') pos += 2;
        else pos += 1;
      }
      const value = markup.slice(valStart + 1, pos);
      results.push({ kind: 'string', value, line });
      attrRe.lastIndex = Math.min(markup.length, pos + 1);
    }
  }

  return results;
}

export function stripAstroFrontmatterScriptsAndComments(source: string): string {
  return splitAstroFile(source).markupOnly;
}

/**
 * Extracts ONLY real comment strings from any `.ts`, `.tsx`, `.js`, `.mjs`, or `.astro` file,
 * never matching comment-like text inside string/template/regex literals or JSX text.
 */
export function extractRealComments(filePath: string, content: string): string[] {
  if (typeof filePath !== 'string' || typeof content !== 'string') return [];
  if (filePath.endsWith('.astro')) {
    const sections = splitAstroFile(content);
    const comments: string[] = [];
    if (sections.frontmatterBody) {
      const fmSf = ts.createSourceFile(
        `${filePath}.frontmatter.ts`,
        sections.frontmatterBody,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TS,
      );
      comments.push(
        ...extractJsCommentRangesFromSf(sections.frontmatterBody, fmSf).map((r) => r.text),
      );
    }
    for (let i = 0; i < sections.scriptBodies.length; i += 1) {
      const scriptBody = sections.scriptBodies[i]!;
      const scriptSf = ts.createSourceFile(
        `${filePath}.script${i}.ts`,
        scriptBody,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TS,
      );
      comments.push(...extractJsCommentRangesFromSf(scriptBody, scriptSf).map((r) => r.text));
    }
    comments.push(...sections.templateComments);
    return comments;
  }

  const kind = getScriptKindForPath(filePath);
  const sf = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, kind);
  return extractJsCommentRangesFromSf(content, sf).map((r) => r.text);
}

export function isSafeAstroSetHtmlExpr(
  exprText: string,
  usesSafeMarkdownRenderer: boolean,
): boolean {
  if (typeof exprText !== 'string' || !exprText.trim()) return false;
  const wrapped = `(${exprText});`;
  const sf = ts.createSourceFile(
    'set-html.ts',
    wrapped,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const stmt = sf.statements[0];
  if (!stmt || !ts.isExpressionStatement(stmt) || sf.statements.length !== 1) {
    return false;
  }
  const node = unwrapParens(stmt.expression);
  if (ts.isIdentifier(node)) {
    if (/^(?:safeJsonLd|ga4BootstrapScript)$/.test(node.text)) {
      return true;
    }
    if (usesSafeMarkdownRenderer && /^(?:html|bodyHtml|rendered\w*)$/.test(node.text)) {
      return true;
    }
    return false;
  }
  if (isDirectRenderSafeMarkdownHtmlCall(node)) {
    return true;
  }
  if (
    usesSafeMarkdownRenderer &&
    ts.isPropertyAccessExpression(node) &&
    node.name.text === 'html' &&
    ts.isIdentifier(node.expression)
  ) {
    return true;
  }
  return false;
}
