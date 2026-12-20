import path from 'node:path';
import ts from 'typescript';

export interface TextRange {
  pos: number;
  end: number;
}

export interface CommentRange extends TextRange {
  text: string;
}

export function blankPreservingNewlines(text: string): string {
  if (typeof text !== 'string') return '';
  return text.replace(/[^\r\n]/g, ' ');
}

export function getScriptKindForPath(filePath: string): ts.ScriptKind {
  const ext = typeof filePath === 'string' ? path.extname(filePath).toLowerCase() : '';
  if (ext === '.tsx') return ts.ScriptKind.TSX;
  if (ext === '.jsx') return ts.ScriptKind.JSX;
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

export function blankRangesPreservingNewlines(source: string, ranges: readonly TextRange[]): string {
  if (typeof source !== 'string') return '';
  if (!Array.isArray(ranges) || ranges.length === 0) return source;
  const validRanges = ranges.filter(
    (r): r is TextRange =>
      Boolean(r) && typeof r.pos === 'number' && typeof r.end === 'number' && Number.isFinite(r.pos) && Number.isFinite(r.end),
  );
  if (validRanges.length === 0) return source;
  const sorted = [...validRanges].sort((a, b) => a.pos - b.pos || a.end - b.end);
  let out = '';
  let cursor = 0;
  for (const r of sorted) {
    const start = Math.max(cursor, r.pos);
    const end = Math.max(start, Math.min(source.length, r.end));
    if (start > cursor) {
      out += source.slice(cursor, start);
    }
    if (end > start) {
      out += blankPreservingNewlines(source.slice(start, end));
      cursor = end;
    }
  }
  if (cursor < source.length) {
    out += source.slice(cursor);
  }
  return out;
}

export function findOpeningTagEnd(source: string, tagStart: number): number {
  if (typeof source !== 'string') return -1;
  let pos = Math.max(0, Number.isFinite(tagStart) ? Math.floor(tagStart) : 0);
  let braceDepth = 0;
  let quote: '"' | "'" | '`' | null = null;
  const templateBraceStack: number[] = [];
  let escaped = false;

  while (pos < source.length) {
    const ch = source[pos]!;
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (quote === '`' && ch === '$' && source[pos + 1] === '{') {
        templateBraceStack.push(braceDepth);
        braceDepth += 1;
        quote = null;
        pos += 1;
      } else if (ch === quote) {
        quote = null;
      }
    } else if (braceDepth > 0 && ch === '/' && source[pos + 1] === '/') {
      while (pos < source.length && source[pos] !== '\n' && source[pos] !== '\r') pos += 1;
      continue;
    } else if (braceDepth > 0 && ch === '/' && source[pos + 1] === '*') {
      const end = source.indexOf('*/', pos + 2);
      pos = end >= 0 ? end + 2 : source.length;
      continue;
    } else if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    } else if (ch === '{') {
      braceDepth += 1;
    } else if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      if (
        templateBraceStack.length > 0 &&
        templateBraceStack[templateBraceStack.length - 1] === braceDepth
      ) {
        templateBraceStack.pop();
        quote = '`';
      }
    } else if (ch === '>' && braceDepth === 0) {
      return pos + 1;
    }
    pos += 1;
  }
  return -1;
}

/**
 * Extracts opening HTML/JSX tags (e.g. `<button ...>`, `<img ...>`, `<a ...>`) cleanly
 * while respecting quoted strings, `{ ... }` JSX expressions, and nested `${ ... }`
 * template literals so `=>` or `>` inside props never terminates tag scanning early.
 */
export function extractOpeningTags(
  source: string,
  tagName: string,
): Array<{ tag: string; line: number; contentAfter: string }> {
  if (typeof source !== 'string' || typeof tagName !== 'string' || !tagName) return [];
  const results: Array<{ tag: string; line: number; contentAfter: string }> = [];
  const needle = `<${tagName}`;
  let idx = 0;

  while (idx < source.length) {
    const start = source.indexOf(needle, idx);
    if (start < 0) break;
    const nextChar = source[start + needle.length] ?? '';
    if (!/[\s/>]/.test(nextChar)) {
      idx = start + needle.length;
      continue;
    }

    const end = findOpeningTagEnd(source, start + needle.length);
    if (end < 0) {
      idx = start + needle.length;
      continue;
    }
    const line = source.slice(0, start).split(/\r\n?|\n/).length;
    const tag = source.slice(start, end);
    const contentAfter = source.slice(end, end + 120);
    results.push({ tag, line, contentAfter });
    idx = end;
  }
  return results;
}

/**
 * Extracts exact real JS/TS/JSX comment ranges from a parsed TypeScript AST by scanning
 * only leaf-token leading trivia (which excludes strings, template literals, regexes, and JSX text).
 */
export function extractJsCommentRangesFromSf(source: string, sf: ts.SourceFile): CommentRange[] {
  const ranges: CommentRange[] = [];
  const commentRe = /\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g;
  const visit = (node: ts.Node) => {
    const children = node.getChildren(sf);
    if (children.length === 0) {
      if (
        node.kind !== ts.SyntaxKind.JsxText &&
        node.kind !== ts.SyntaxKind.JsxTextAllWhiteSpaces
      ) {
        const start = node.getStart(sf);
        if (start > node.pos) {
          const trivia = source.slice(node.pos, start);
          for (const m of trivia.matchAll(commentRe)) {
            const pos = node.pos + (m.index ?? 0);
            ranges.push({ pos, end: pos + m[0].length, text: m[0] });
          }
        }
      }
      return;
    }
    for (const child of children) {
      visit(child);
    }
  };
  visit(sf);
  return ranges;
}

/**
 * Collects string/template/regex/JSX-text literal ranges from a TypeScript AST so
 * code-only checks (like `console.log(` or `it.skip(`) never match inside comments or literals.
 */
export function extractJsLiteralRangesFromSf(sf: ts.SourceFile): TextRange[] {
  const ranges: TextRange[] = [];
  const visit = (node: ts.Node) => {
    if (
      node.kind === ts.SyntaxKind.StringLiteral ||
      node.kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral ||
      node.kind === ts.SyntaxKind.RegularExpressionLiteral ||
      node.kind === ts.SyntaxKind.TemplateHead ||
      node.kind === ts.SyntaxKind.TemplateMiddle ||
      node.kind === ts.SyntaxKind.TemplateTail ||
      node.kind === ts.SyntaxKind.JsxText
    ) {
      ranges.push({ pos: node.getStart(sf), end: node.end });
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return ranges;
}

/**
 * AST-backed JS/TS/TSX comment & literal stripper.
 * Handles regex literals, nested template literals, and quotes inside comments safely.
 */
export function stripJsCommentsAndStrings(source: string, filePath = 'code.tsx'): string {
  if (typeof source !== 'string') return '';
  const kind = getScriptKindForPath(filePath);
  const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, kind);
  const ranges: TextRange[] = [
    ...extractJsCommentRangesFromSf(source, sf),
    ...extractJsLiteralRangesFromSf(sf),
  ];
  return blankRangesPreservingNewlines(source, ranges);
}

export function unwrapParens(expr: ts.Expression): ts.Expression {
  let cur = expr;
  while (ts.isParenthesizedExpression(cur)) {
    cur = cur.expression;
  }
  return cur;
}

export function isDirectRenderSafeMarkdownHtmlCall(expr: ts.Expression): boolean {
  const node = unwrapParens(expr);
  if (!ts.isPropertyAccessExpression(node) || node.name.text !== 'html') {
    return false;
  }
  const target = unwrapParens(node.expression);
  return (
    ts.isCallExpression(target) &&
    ts.isIdentifier(target.expression) &&
    target.expression.text === 'renderSafeMarkdown'
  );
}

export function stripTsxComments(source: string): string {
  if (typeof source !== 'string') return '';
  const sf = ts.createSourceFile('component.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const ranges = extractJsCommentRangesFromSf(source, sf);
  return blankRangesPreservingNewlines(source, ranges);
}

/**
 * Extracts string and template literal contents from a TypeScript guide module via AST,
 * ignoring comments, identifiers, and import/export module specifiers.
 */
export function extractTsStringLiterals(
  source: string,
  filePath = 'guide.ts',
): Array<{ text: string; rawChunks: string[]; line: number }> {
  if (typeof source !== 'string') return [];
  const safePath = typeof filePath === 'string' && filePath.trim() ? filePath : 'guide.ts';
  const sf = ts.createSourceFile(safePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const results: Array<{ text: string; rawChunks: string[]; line: number }> = [];
  const visit = (node: ts.Node) => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier
    ) {
      return;
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
      results.push({ text: node.text, rawChunks: [node.text], line });
      return;
    }
    if (ts.isTemplateExpression(node)) {
      const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
      const rawChunks = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)];
      // Use a benign Korean token placeholder for ${...} so paired **${x}** renders cleanly
      const text = node.head.text + node.templateSpans.map((s) => `값${s.literal.text}`).join('');
      results.push({ text, rawChunks, line });
      for (const span of node.templateSpans) {
        visit(span.expression);
      }
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return results;
}

function getPropertyKeyName(name: ts.PropertyName, sf: ts.SourceFile): string | null {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name)) {
    return name.text;
  }
  return name.getText(sf).replace(/^['"]|['"]$/g, '');
}

function isSafeDangerousInnerHtmlObject(
  expr: ts.Expression | undefined,
  sf: ts.SourceFile,
  usesSafeMarkdownRenderer: boolean,
  hasEditorBriefingEndpoint: boolean,
): boolean {
  if (!expr) return false;
  const unwrapped = unwrapParens(expr);
  if (!ts.isObjectLiteralExpression(unwrapped)) return false;

  let htmlExpr: ts.Expression | null = null;
  for (const prop of unwrapped.properties) {
    if (ts.isPropertyAssignment(prop) && getPropertyKeyName(prop.name, sf) === '__html') {
      htmlExpr = unwrapParens(prop.initializer);
    } else if (ts.isShorthandPropertyAssignment(prop) && prop.name.text === '__html') {
      htmlExpr = prop.name;
    }
  }
  if (!htmlExpr) return false;
  if (isDirectRenderSafeMarkdownHtmlCall(htmlExpr)) {
    return true;
  }
  if (
    ts.isIdentifier(htmlExpr) &&
    /^(?:previewHtml|bodyHtml|safeHtml|rendered\w*)$/.test(htmlExpr.text) &&
    (usesSafeMarkdownRenderer || hasEditorBriefingEndpoint)
  ) {
    return true;
  }
  return false;
}

export function countUnsafeDangerousInnerHtml(
  sf: ts.SourceFile,
  usesSafeMarkdownRenderer: boolean,
  hasEditorBriefingEndpoint: boolean,
): number {
  let unsafeCount = 0;
  const visit = (node: ts.Node) => {
    if (ts.isJsxAttribute(node) && node.name.getText(sf) === 'dangerouslySetInnerHTML') {
      const expr =
        node.initializer && ts.isJsxExpression(node.initializer)
          ? node.initializer.expression
          : undefined;
      if (
        !isSafeDangerousInnerHtmlObject(
          expr,
          sf,
          usesSafeMarkdownRenderer,
          hasEditorBriefingEndpoint,
        )
      ) {
        unsafeCount += 1;
      }
    } else if (
      ts.isPropertyAssignment(node) &&
      getPropertyKeyName(node.name, sf) === 'dangerouslySetInnerHTML'
    ) {
      if (
        !isSafeDangerousInnerHtmlObject(
          node.initializer,
          sf,
          usesSafeMarkdownRenderer,
          hasEditorBriefingEndpoint,
        )
      ) {
        unsafeCount += 1;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return unsafeCount;
}
