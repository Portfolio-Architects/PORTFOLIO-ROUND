import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

export const INVESTOR_LIFE_PLAY_PROSE_FILE_RE =
  /\/lib\/investor-life\/(?:open-ending|hub-actions-views|hub-actions-career-assets|hub-actions-relations-growth|result-builder|story-immersion|relationships|status-axes|appearance-evolution|cumulative-ledger|stage-reaction|engine-core|engine-core-helpers|engine-core-portfolio|engine-core-settle|engine-core-choice)\.ts$/;

export const PLAY_PROSE_FILE_NAMES = [
  'appearance-evolution.ts',
  'cumulative-ledger.ts',
  'engine-core.ts',
  'engine-core-choice.ts',
  'engine-core-helpers.ts',
  'engine-core-portfolio.ts',
  'engine-core-settle.ts',
  'hub-actions-career-assets.ts',
  'hub-actions-relations-growth.ts',
  'hub-actions-views.ts',
  'open-ending.ts',
  'relationships.ts',
  'result-builder.ts',
  'stage-reaction.ts',
  'status-axes.ts',
  'story-immersion.ts',
];

export const MIN_PLAY_PROSE_LENGTH = 6;
export const MIN_PLAY_TEMPLATE_SEGMENT_LENGTH = 8;
const HANGUL_SYLLABLE_RE = /[\uac00-\ud7a3]/g;
const SHARED_EVENT_STR_RE = /^[a-zA-Z0-9_]{5,40}$/;

function getPlainStringLiteralText(expr) {
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return expr.text;
  }
  return null;
}

function getPropNameText(nameNode) {
  if (ts.isIdentifier(nameNode) || ts.isStringLiteral(nameNode)) {
    return nameNode.text;
  }
  return null;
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
  if (typeof code !== 'string' || typeof filePath !== 'string') {
    return { code: typeof code === 'string' ? code : '', changed: false, extractedCount: 0 };
  }
  const opt = options && typeof options === 'object' ? options : {};
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const table = opt.table ?? null;
  const indexByText = opt.indexByText ?? null;
  const minLength =
    typeof opt.minLength === 'number' && Number.isFinite(opt.minLength) && opt.minLength >= 0
      ? opt.minLength
      : MIN_PLAY_PROSE_LENGTH;
  const minTemplateSegLength =
    typeof opt.minTemplateSegLength === 'number' &&
    Number.isFinite(opt.minTemplateSegLength) &&
    opt.minTemplateSegLength >= 0
      ? opt.minTemplateSegLength
      : MIN_PLAY_TEMPLATE_SEGMENT_LENGTH;
  const baseOffset =
    typeof opt.baseOffset === 'number' && Number.isInteger(opt.baseOffset) && opt.baseOffset >= 0
      ? opt.baseOffset
      : null;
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
    !text.includes('\r') &&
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
  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  for (const edit of edits) {
    next = next.slice(0, edit.start) + edit.replacement + next.slice(edit.end);
  }
  let usesPair = false;
  let usesPairTrue = false;
  let usesTriple = false;
  let usesCond = false;
  if (usesOffset) {
    next = next.replace(
      /\[\s*__ilO\((\d+)\)\s*,\s*__ilO\((\d+)\)\s*(?:,\s*(?:(true)|__ilO\((\d+)\))\s*)?\]/g,
      (full, aStr, bStr, isTrue, cStr) => {
        const a = Number(aStr);
        const b = Number(bStr);
        if (b !== a + 1) return full;
        if (cStr !== undefined) {
          if (Number(cStr) !== a + 2) return full;
          usesTriple = true;
          return `__ilT(${a})`;
        }
        if (isTrue) {
          usesPairTrue = true;
          return `__ilPt(${a})`;
        }
        usesPair = true;
        return `__ilP(${a})`;
      },
    );
    const sf2 = ts.createSourceFile(filePath, next, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const condEdits = [];
    const getIlOIdx = (expr) => {
      let e = expr;
      while (ts.isParenthesizedExpression(e)) e = e.expression;
      if (
        ts.isCallExpression(e) &&
        ts.isIdentifier(e.expression) &&
        e.expression.text === '__ilO' &&
        e.arguments.length === 1 &&
        ts.isNumericLiteral(e.arguments[0])
      ) {
        return Number(e.arguments[0].text);
      }
      return null;
    };
    const visitCond = (node) => {
      if (ts.isConditionalExpression(node)) {
        const a = getIlOIdx(node.whenTrue);
        const b = getIlOIdx(node.whenFalse);
        if (a !== null && b === a + 1) {
          const condText = next.slice(node.condition.getStart(sf2), node.condition.getEnd());
          if (!condText.includes('__ilO(')) {
            usesCond = true;
            condEdits.push({
              start: node.getStart(sf2),
              end: node.getEnd(),
              replacement: `__ilC(${condText},${a})`,
            });
            return;
          }
        }
      }
      ts.forEachChild(node, visitCond);
    };
    visitCond(sf2);
    if (condEdits.length > 0) {
      condEdits.sort((a, b) => b.start - a.start || b.end - a.end);
      for (const e of condEdits) {
        next = next.slice(0, e.start) + e.replacement + next.slice(e.end);
      }
    }
  }
  const extraDefs = [
    usesOffset ? `const __ilO = (i: number) => __ilText(${baseOffset} + i);` : '',
    usesCond ? `const __ilC = (c: unknown, i: number) => __ilO(c ? i : i + 1);` : '',
    usesPair ? `const __ilP = (i: number): [string, string] => [__ilO(i), __ilO(i + 1)];` : '',
    usesPairTrue ? `const __ilPt = (i: number): [string, string, true] => [__ilO(i), __ilO(i + 1), true];` : '',
    usesTriple
      ? `const __ilT = (i: number): [string, string, string] => [__ilO(i), __ilO(i + 1), __ilO(i + 2)];`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
  const preamble = extraDefs
    ? `import { __ilText } from './event-copy-runtime.js';\n${extraDefs}\n`
    : `import { __ilText } from './event-copy-runtime.js';\n`;
  next = `${preamble}${next}`;

  return {
    code: next,
    changed: next !== code,
    extractedCount,
  };
}

export function isExistingDir(dirPath) {
  if (typeof dirPath !== 'string' || !dirPath || dirPath.includes('\0')) return false;
  try {
    return fs.statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

export function isExistingFile(filePath) {
  if (typeof filePath !== 'string' || !filePath || filePath.includes('\0')) return false;
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

export function discoverPlayRuntimeProseFiles(investorLifeDir) {
  if (!isExistingDir(investorLifeDir)) return [];
  return PLAY_PROSE_FILE_NAMES.map((name) => path.join(investorLifeDir, name)).filter((fp) =>
    isExistingFile(fp),
  );
}

/**
 * Scans compacted event module source for eligible repeated identifier-like string literals
 * to populate the chunk-local event-packs string table (`\0il-event-strings`).
 */
export function collectEligibleEventStrings(code, filePath, countsMap) {
  if (typeof code !== 'string' || typeof filePath !== 'string' || !(countsMap instanceof Map)) return;
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const visit = (node) => {
    if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      return;
    }
    if (
      ts.isStringLiteral(node) &&
      SHARED_EVENT_STR_RE.test(node.text) &&
      node.parent &&
      !ts.isImportDeclaration(node.parent) &&
      !ts.isExportDeclaration(node.parent) &&
      !ts.isExternalModuleReference(node.parent) &&
      !ts.isLiteralTypeNode(node.parent) &&
      !ts.isCaseClause(node.parent) &&
      !(ts.isPropertyAssignment(node.parent) && node.parent.name === node) &&
      !(
        ts.isPropertyAssignment(node.parent) &&
        node.parent.initializer === node &&
        getPropNameText(node.parent.name) === 'id'
      ) &&
      !(
        ts.isCallExpression(node.parent) &&
        ts.isIdentifier(node.parent.expression) &&
        (node.parent.expression.text === '__ilEv' || node.parent.expression.text === '__ilCh') &&
        node.parent.arguments[0] === node
      )
    ) {
      countsMap.set(node.text, (countsMap.get(node.text) ?? 0) + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

const ID_DICT_CODES = "!#$%&'()*+,.;<=>?@[]^`{|}~";

/**
 * Compresses the joined snake_case `__ilI` (and optional `__ilS`) tables using a single-pass
 * non-overlapping 1-byte ASCII token dictionary (strictly outside `[A-Za-z0-9_:- ]`) for lossless decoding.
 * @param {readonly string[]} ids
 * @param {readonly string[] | null} [extraStrings]
 */
export function encodeCompactIdTable(ids, extraStrings = null) {
  const rawExtra = Array.isArray(extraStrings)
    ? extraStrings.filter((s) => typeof s === 'string').join(' ')
    : null;
  if (!Array.isArray(ids)) return { encoded: '', encodedExtra: rawExtra, dict: [], codes: '' };
  const raw = ids.filter((s) => typeof s === 'string').join(' ');
  const corpus = rawExtra ? `${raw} ${rawExtra}` : raw;
  const availableCodes = [...ID_DICT_CODES].filter((c) => !corpus.includes(c));
  const tokenCounts = new Map();
  for (const m of corpus.matchAll(/[A-Za-z0-9]{3,}_|_[A-Za-z0-9]{3,}/g)) {
    const tok = m[0];
    tokenCounts.set(tok, (tokenCounts.get(tok) ?? 0) + 1);
  }
  const ranked = [...tokenCounts.entries()]
    .map(([tok, cnt]) => ({ tok, gain: cnt * (tok.length - 1) - (tok.length + 2) }))
    .filter((item) => item.gain > 8)
    .sort((a, b) => b.gain - a.gain || (a.tok < b.tok ? -1 : a.tok > b.tok ? 1 : 0));

  let encoded = raw;
  let encodedExtra = rawExtra;
  const dict = [];
  const usedCodes = [];
  for (const item of ranked) {
    if (dict.length >= availableCodes.length) break;
    const tok = item.tok;
    const countIn = (str) => {
      let c = 0;
      let pos = 0;
      while ((pos = str.indexOf(tok, pos)) !== -1) {
        c += 1;
        pos += tok.length;
      }
      return c;
    };
    const count = countIn(encoded) + (encodedExtra ? countIn(encodedExtra) : 0);
    if (count * (tok.length - 1) <= tok.length + 2) continue;
    const codeChar = availableCodes[dict.length];
    dict.push(tok);
    usedCodes.push(codeChar);
    encoded = encoded.split(tok).join(codeChar);
    if (encodedExtra !== null) encodedExtra = encodedExtra.split(tok).join(codeChar);
  }
  return { encoded, encodedExtra, dict, codes: usedCodes.join('') };
}

/**
 * Matches cursor-hoisted threshold ternary chains for `__ilY`, `__ilA`, and `__ilD` compaction:
 * - `((__ilV)=>(_s,m)=>m.year<1990?__ilV[0]:m.year>=2056?__ilV[1]:__ilV[2])(__ilK(3))` -> `__ilY(1990,-2056)`
 * - `((__ilV)=>(s)=>s.age<50?__ilV[0]:__ilV[1])(__ilK(2))` -> `__ilA(50)`
 * - `((__ilV)=>(s)=>s.otherDebtMan+s.mortgageDebtMan>0?__ilV[0]:__ilV[1])(__ilK(2))` -> `__ilD()`
 */
export function matchCursorBranchHelperIife(node) {
  if (
    !node ||
    typeof node !== 'object' ||
    !ts.isCallExpression(node) ||
    node.arguments.length !== 1 ||
    !ts.isParenthesizedExpression(node.expression) ||
    !ts.isArrowFunction(node.expression.expression)
  ) return null;
  const curArg = node.arguments[0];
  if (
    !ts.isCallExpression(curArg) ||
    !ts.isIdentifier(curArg.expression) ||
    curArg.expression.text !== '__ilK' ||
    curArg.arguments.length !== 1 ||
    !ts.isNumericLiteral(curArg.arguments[0])
  ) {
    return null;
  }
  const count = Number(curArg.arguments[0].text);
  if (!Number.isInteger(count) || count < 2) return null;

  const outerFn = node.expression.expression;
  if (outerFn.parameters.length !== 1 || !ts.isIdentifier(outerFn.parameters[0].name)) return null;
  const vName = outerFn.parameters[0].name.text;
  let inner = outerFn.body;
  while (ts.isParenthesizedExpression(inner)) inner = inner.expression;
  if (!ts.isArrowFunction(inner)) return null;

  const unwrap = (e) => {
    let x = e;
    while (ts.isParenthesizedExpression(x)) x = x.expression;
    return x;
  };
  const isSlotAccess = (expr, idx) => {
    const e = unwrap(expr);
    return (
      ts.isElementAccessExpression(e) &&
      ts.isIdentifier(e.expression) &&
      e.expression.text === vName &&
      e.argumentExpression &&
      ts.isNumericLiteral(e.argumentExpression) &&
      Number(e.argumentExpression.text) === idx
    );
  };
  const isPropOf = (expr, objName, propName) =>
    ts.isPropertyAccessExpression(expr) &&
    !expr.questionDotToken &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === objName &&
    expr.name.text === propName;

  const matchChain = (objName, propName) => {
    const args = [];
    let cur = inner.body;
    for (let i = 0; i < count - 1; i += 1) {
      cur = unwrap(cur);
      if (!ts.isConditionalExpression(cur)) return null;
      const cond = unwrap(cur.condition);
      if (
        !ts.isBinaryExpression(cond) ||
        !isPropOf(cond.left, objName, propName) ||
        !ts.isNumericLiteral(cond.right)
      ) {
        return null;
      }
      const op = cond.operatorToken.kind;
      const numVal = Number(cond.right.text);
      if (!Number.isFinite(numVal)) return null;
      if (op === ts.SyntaxKind.LessThanToken && numVal > 0) {
        args.push(String(numVal));
      } else if (op === ts.SyntaxKind.GreaterThanEqualsToken && numVal > 0) {
        args.push(`-${numVal}`);
      } else {
        return null;
      }
      if (!isSlotAccess(cur.whenTrue, i)) return null;
      cur = cur.whenFalse;
    }
    if (!isSlotAccess(cur, count - 1)) return null;
    return args;
  };

  if (inner.parameters.length === 2 && ts.isIdentifier(inner.parameters[1].name)) {
    const yArgs = matchChain(inner.parameters[1].name.text, 'year');
    if (yArgs) return { helper: '__ilY', args: yArgs };
  }

  if (
    (inner.parameters.length === 1 || inner.parameters.length === 2) &&
    ts.isIdentifier(inner.parameters[0].name)
  ) {
    const sName = inner.parameters[0].name.text;
    const aArgs = matchChain(sName, 'age');
    if (aArgs) return { helper: '__ilA', args: aArgs };

    if (count === 2) {
      const root = unwrap(inner.body);
      if (
        ts.isConditionalExpression(root) &&
        isSlotAccess(root.whenTrue, 0) &&
        isSlotAccess(root.whenFalse, 1)
      ) {
        const cond = unwrap(root.condition);
        if (
          ts.isBinaryExpression(cond) &&
          cond.operatorToken.kind === ts.SyntaxKind.GreaterThanToken &&
          ts.isNumericLiteral(cond.right)
        ) {
          const lhs = unwrap(cond.left);
          if (
            ts.isBinaryExpression(lhs) &&
            lhs.operatorToken.kind === ts.SyntaxKind.PlusToken &&
            ((isPropOf(lhs.left, sName, 'otherDebtMan') && isPropOf(lhs.right, sName, 'mortgageDebtMan')) ||
              (isPropOf(lhs.left, sName, 'mortgageDebtMan') && isPropOf(lhs.right, sName, 'otherDebtMan')))
          ) {
            const minDebt = Number(cond.right.text);
            if (!Number.isFinite(minDebt)) return null;
            return { helper: '__ilD', args: minDebt === 0 ? [] : [String(minDebt)] };
          }
        }
      }
    }
  }
  return null;
}

export function matchYearBranchCursorIife(node) {
  const m = matchCursorBranchHelperIife(node);
  return m && m.helper === '__ilY' ? m.args : null;
}
