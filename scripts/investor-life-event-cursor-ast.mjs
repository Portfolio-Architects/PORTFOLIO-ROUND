import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

export const INVESTOR_LIFE_PLAY_PROSE_FILE_RE =
  /\/lib\/investor-life\/(?:open-ending|hub-actions-views|hub-actions-career-assets|hub-actions-relations-growth|result-builder)\.ts$/;

export const PLAY_PROSE_FILE_NAMES = [
  'hub-actions-career-assets.ts',
  'hub-actions-relations-growth.ts',
  'hub-actions-views.ts',
  'open-ending.ts',
  'result-builder.ts',
];

export const MIN_PLAY_PROSE_LENGTH = 10;
export const MIN_PLAY_TEMPLATE_SEGMENT_LENGTH = 12;
const HANGUL_SYLLABLE_RE = /[\uac00-\ud7a3]/g;

function getPlainStringLiteralText(expr) {
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return expr.text;
  }
  return null;
}

function isIlTextCall(node) {
  return (
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === '__ilText' &&
    node.arguments.length === 1 &&
    ts.isNumericLiteral(node.arguments[0])
  );
}

function entersLazyScope(node) {
  if (
    ts.isFunctionLike(node) ||
    ts.isConditionalExpression(node) ||
    ts.isIfStatement(node) ||
    ts.isSwitchStatement(node) ||
    ts.isCaseClause(node) ||
    ts.isDefaultClause(node) ||
    ts.isTryStatement(node) ||
    ts.isCatchClause(node) ||
    ts.isForStatement(node) ||
    ts.isForInStatement(node) ||
    ts.isForOfStatement(node) ||
    ts.isWhileStatement(node) ||
    ts.isDoStatement(node) ||
    ts.isClassDeclaration(node) ||
    ts.isClassExpression(node)
  ) {
    return true;
  }
  if (ts.isBinaryExpression(node)) {
    const kind = node.operatorToken.kind;
    return (
      kind === ts.SyntaxKind.AmpersandAmpersandToken ||
      kind === ts.SyntaxKind.BarBarToken ||
      kind === ts.SyntaxKind.QuestionQuestionToken
    );
  }
  return false;
}

/**
 * Scans a post-Stage-2 event module AST in exact left-to-right runtime evaluation order
 * for sequential cursor replacement sites:
 * - `eager`: top-level `__ilText(idx)` calls executed unconditionally once at module init.
 * - `hoisted_fn`: top-level eagerly-created arrow functions containing `__ilText(idx)` calls
 *   whose strings can be captured once at module init via `((__ilS) => <fn>)(__ilN() | __ilK(n))`.
 * - `remaining`: any other `__ilText(idx)` calls (e.g. inside function declarations or branches).
 */
export function scanSequentialTextSites(code, filePath) {
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const sites = [];
  const remainingCalls = [];

  const collectCallsInSubtree = (root, acc) => {
    if (isIlTextCall(root)) {
      acc.push({
        node: root,
        start: root.getStart(sf),
        end: root.getEnd(),
        idx: Number(root.arguments[0].text),
      });
      return;
    }
    ts.forEachChild(root, (child) => collectCallsInSubtree(child, acc));
  };

  const visit = (node, isLazy) => {
    if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      return;
    }

    if (!isLazy && ts.isArrowFunction(node)) {
      const fnStart = node.getStart(sf);
      const fnEnd = node.getEnd();
      const fnText = code.slice(fnStart, fnEnd);
      const calls = [];
      collectCallsInSubtree(node.body, calls);
      if (calls.length > 0 && !fnText.includes('__ilV')) {
        sites.push({
          kind: 'hoisted_fn',
          start: fnStart,
          end: fnEnd,
          fnText,
          calls,
        });
        return;
      }
      for (const c of calls) remainingCalls.push(c);
      return;
    }

    if (isIlTextCall(node)) {
      const entry = {
        kind: 'eager',
        node,
        start: node.getStart(sf),
        end: node.getEnd(),
        idx: Number(node.arguments[0].text),
      };
      if (!isLazy) {
        sites.push(entry);
      } else {
        remainingCalls.push(entry);
      }
      return;
    }

    const nextLazy = isLazy || entersLazyScope(node);
    ts.forEachChild(node, (child) => visit(child, nextLazy));
  };

  visit(sf, false);
  return { sites, remainingCalls };
}

/**
 * Rewrites sequential `__ilText(idx)` calls in a post-Stage-2 event module into zero-arg
 * `__ilN()` and slice-hoisted `((__ilS) => <fn>)(__ilK(n))` calls bound to `cursorRange`.
 * Throws immediately if the runtime cursor position does not match `cursorRange.end`.
 */
export function applySequentialCursorsAst(code, filePath, cursorRange) {
  if (!cursorRange || cursorRange.end <= cursorRange.start) {
    return {
      code,
      usesCursorNext: false,
      usesCursorTake: false,
      usesDirectText: /\b__ilText\s*\(/.test(code),
      hoistedFnCount: 0,
      eagerCursorCount: 0,
    };
  }

  const { sites } = scanSequentialTextSites(code, filePath);
  let cursor = cursorRange.start;
  let usesCursorNext = false;
  let usesCursorTake = false;
  let hoistedFnCount = 0;
  let eagerCursorCount = 0;
  const edits = [];

  for (const site of sites) {
    if (site.kind === 'eager') {
      if (site.idx === cursor && cursor < cursorRange.end) {
        edits.push({ start: site.start, end: site.end, replacement: '__ilN()' });
        cursor += 1;
        usesCursorNext = true;
        eagerCursorCount += 1;
      }
      continue;
    }

    if (site.kind === 'hoisted_fn') {
      const localSlotByIdx = new Map();
      let freshCount = 0;
      const callPlans = [];

      for (const call of site.calls) {
        if (localSlotByIdx.has(call.idx)) {
          callPlans.push({ call, slot: localSlotByIdx.get(call.idx) });
        } else if (call.idx === cursor && cursor < cursorRange.end) {
          const slot = freshCount;
          localSlotByIdx.set(call.idx, slot);
          callPlans.push({ call, slot });
          freshCount += 1;
          cursor += 1;
        } else {
          callPlans.push({ call, slot: -1 });
        }
      }

      if (freshCount === 0) continue;

      let rewrittenFn = site.fnText;
      const descending = [...callPlans].sort((a, b) => b.call.start - a.call.start);
      for (const plan of descending) {
        if (plan.slot < 0) continue;
        const relStart = plan.call.start - site.start;
        const relEnd = plan.call.end - site.start;
        const expr = freshCount === 1 ? '__ilV' : `__ilV[${plan.slot}]`;
        rewrittenFn = rewrittenFn.slice(0, relStart) + expr + rewrittenFn.slice(relEnd);
      }

      const wrapper =
        freshCount === 1
          ? `((__ilV)=>${rewrittenFn})(__ilN())`
          : `((__ilV)=>${rewrittenFn})(__ilK(${freshCount}))`;

      if (freshCount === 1) {
        usesCursorNext = true;
      } else {
        usesCursorTake = true;
      }
      hoistedFnCount += 1;
      edits.push({ start: site.start, end: site.end, replacement: wrapper });
    }
  }

  if (cursor !== cursorRange.end) {
    throw new Error(
      `investor-life-event-copy-externalize: sequential cursor mismatch in ${filePath} (expected ${cursorRange.end}, reached ${cursor})`,
    );
  }

  let next = code;
  if (edits.length > 0) {
    edits.sort((a, b) => b.start - a.start);
    for (const edit of edits) {
      next = next.slice(0, edit.start) + edit.replacement + next.slice(edit.end);
    }
  }

  return {
    code: next,
    usesCursorNext,
    usesCursorTake,
    usesDirectText: /\b__ilText\s*\(/.test(next),
    hoistedFnCount,
    eagerCursorCount,
  };
}

function isUnsafeStringPosition(node) {
  const parent = node.parent;
  if (!parent) return true;
  if (
    ts.isImportDeclaration(parent) ||
    ts.isExportDeclaration(parent) ||
    ts.isExternalModuleReference(parent) ||
    ts.isLiteralTypeNode(parent) ||
    ts.isCaseClause(parent) ||
    ts.isPropertySignature(parent) ||
    ts.isJsxAttribute(parent)
  ) {
    return true;
  }
  if (ts.isPropertyAssignment(parent) && parent.name === node) return true;
  if (ts.isComputedPropertyName(parent)) return true;
  if (ts.isBinaryExpression(parent)) {
    const k = parent.operatorToken.kind;
    if (
      k === ts.SyntaxKind.EqualsEqualsEqualsToken ||
      k === ts.SyntaxKind.ExclamationEqualsEqualsToken ||
      k === ts.SyntaxKind.EqualsEqualsToken ||
      k === ts.SyntaxKind.ExclamationEqualsToken
    ) {
      return true;
    }
  }
  if (ts.isCallExpression(parent) && ts.isPropertyAccessExpression(parent.expression)) {
    const method = parent.expression.name.text;
    if (
      method === 'includes' ||
      method === 'startsWith' ||
      method === 'endsWith' ||
      method === 'indexOf' ||
      method === 'get' ||
      method === 'has' ||
      method === 'delete'
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Extracts static Korean narrative string literals strictly inside function bodies of
 * cold-path Investor-Life play-runtime modules (`open-ending.ts`, `hub-actions-*.ts`).
 * Never touches module-top-level constants so parallel chunk evaluation never reads the
 * external copy table before `ensureEventCopyLoaded()` completes.
 */
export function transformPlayRuntimeProseAst(code, filePath, options = {}) {
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const table = options.table ?? null;
  const indexByText = options.indexByText ?? null;
  const minLength = options.minLength ?? MIN_PLAY_PROSE_LENGTH;
  const minTemplateSegLength = options.minTemplateSegLength ?? MIN_PLAY_TEMPLATE_SEGMENT_LENGTH;
  const baseOffset = typeof options.baseOffset === 'number' ? options.baseOffset : null;
  const edits = [];
  let extractedCount = 0;
  let usesOffset = false;

  const lookupIndex = (text) => {
    if (indexByText && indexByText.has(text)) {
      return indexByText.get(text);
    }
    if (table && indexByText) {
      const idx = table.length;
      table.push(text);
      indexByText.set(text, idx);
      return idx;
    }
    if (table) {
      const idx = table.length;
      table.push(text);
      return idx;
    }
    return undefined;
  };

  const formatCall = (idx) => {
    if (baseOffset !== null && idx >= baseOffset) {
      usesOffset = true;
      return `__ilO(${idx - baseOffset})`;
    }
    return `__ilText(${idx})`;
  };

  const isExtractableKorean = (text, threshold) =>
    typeof text === 'string' &&
    text.length >= threshold &&
    !text.includes('\n') &&
    (text.match(HANGUL_SYLLABLE_RE)?.length ?? 0) >= 3;

  const visit = (node, insideFunction) => {
    if (
      ts.isTypeNode(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isImportDeclaration(node)
    ) {
      return;
    }

    if (insideFunction) {
      const text = getPlainStringLiteralText(node);
      if (text !== null && isExtractableKorean(text, minLength) && !isUnsafeStringPosition(node)) {
        const idx = lookupIndex(text);
        if (typeof idx === 'number') {
          edits.push({
            start: node.getStart(sf),
            end: node.getEnd(),
            replacement: formatCall(idx),
          });
          extractedCount += 1;
        }
        return;
      }

      if (
        ts.isTemplateExpression(node) &&
        !ts.isTaggedTemplateExpression(node.parent) &&
        !isUnsafeStringPosition(node)
      ) {
        const headText = node.head.text;
        if (isExtractableKorean(headText, minTemplateSegLength)) {
          const idx = lookupIndex(headText);
          if (typeof idx === 'number') {
            edits.push({
              start: node.head.getStart(sf) + 1,
              end: node.head.getEnd() - 2,
              replacement: `\${${formatCall(idx)}}`,
            });
            extractedCount += 1;
          }
        }
        for (const span of node.templateSpans) {
          visit(span.expression, true);
          const lit = span.literal;
          const segText = lit.text;
          if (isExtractableKorean(segText, minTemplateSegLength)) {
            const idx = lookupIndex(segText);
            if (typeof idx === 'number') {
              const tailTrim = ts.isTemplateTail(lit) ? 1 : 2;
              edits.push({
                start: lit.getStart(sf) + 1,
                end: lit.getEnd() - tailTrim,
                replacement: `\${${formatCall(idx)}}`,
              });
              extractedCount += 1;
            }
          }
        }
        return;
      }
    }

    // Never treat an eager module-init IIFE (`(() => ...)()`) as a deferred function body
    if (!insideFunction && ts.isCallExpression(node)) {
      let callee = node.expression;
      while (ts.isParenthesizedExpression(callee)) {
        callee = callee.expression;
      }
      if (ts.isFunctionLike(callee)) {
        return;
      }
    }

    const nextInside = insideFunction || ts.isFunctionLike(node);
    ts.forEachChild(node, (child) => visit(child, nextInside));
  };

  visit(sf, false);

  if (edits.length === 0) {
    return { code, changed: false, extractedCount: 0 };
  }

  let next = code;
  edits.sort((a, b) => b.start - a.start);
  for (const edit of edits) {
    next = next.slice(0, edit.start) + edit.replacement + next.slice(edit.end);
  }
  const preamble = usesOffset
    ? `import { __ilText } from './event-copy-runtime.js';\nconst __ilO = (i: number) => __ilText(${baseOffset} + i);\n`
    : `import { __ilText } from './event-copy-runtime.js';\n`;
  next = `${preamble}${next}`;

  return {
    code: next,
    changed: next !== code,
    extractedCount,
  };
}

export function discoverPlayRuntimeProseFiles(investorLifeDir) {
  if (!fs.existsSync(investorLifeDir)) return [];
  return PLAY_PROSE_FILE_NAMES.map((name) => path.join(investorLifeDir, name)).filter((fp) =>
    fs.existsSync(fp),
  );
}
