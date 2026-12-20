import ts from 'typescript';
import { matchCursorBranchHelperIife } from './investor-life-play-prose-ast.mjs';
export {
  collectEligibleEventStrings,
  discoverPlayRuntimeProseFiles,
  encodeCompactIdTable,
  INVESTOR_LIFE_PLAY_PROSE_FILE_RE,
  isExistingDir,
  isExistingFile,
  MIN_PLAY_PROSE_LENGTH,
  MIN_PLAY_TEMPLATE_SEGMENT_LENGTH,
  PLAY_PROSE_FILE_NAMES,
  transformPlayRuntimeProseAst,
} from './investor-life-play-prose-ast.mjs';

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

function isStaticTitleDescEvCall(node) {
  return (
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === '__ilEv' &&
    (node.arguments.length === 8 || node.arguments.length === 9) &&
    isIlTextCall(node.arguments[5]) &&
    isIlTextCall(node.arguments[6]) &&
    ts.isArrayLiteralExpression(node.arguments[7])
  );
}

/**
 * Scans a post-Stage-2 event module AST in exact left-to-right runtime evaluation order
 * for sequential cursor replacement sites:
 * - `eager`: top-level `__ilText(idx)` calls executed unconditionally once at module init.
 * - `hoisted_fn`: top-level eagerly-created arrow functions containing `__ilText(idx)` calls
 *   whose strings can be captured once at module init via `((__ilV) => <fn>)(__ilN() | __ilK(n))`.
 * - `ev_pair`: top-level `__ilEv(..., __ilText(t), __ilText(d), [...])` title+desc pairs
 *   consumed inside `__ilEv` right after `choices` evaluate.
 * - `remaining`: any other `__ilText(idx)` calls (e.g. inside function declarations or branches).
 */
export function scanSequentialTextSites(code, filePath) {
  if (typeof code !== 'string' || typeof filePath !== 'string') return { sites: [], remainingCalls: [] };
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

    if (!isLazy && isStaticTitleDescEvCall(node)) {
      const args = node.arguments;
      const extraCalls = [];
      if (args[8]) collectCallsInSubtree(args[8], extraCalls);
      if (extraCalls.length === 0) {
        for (let i = 0; i < 5; i += 1) visit(args[i], false);
        visit(args[7], false);
        if (args[8]) visit(args[8], false);
        sites.push({
          kind: 'ev_pair',
          title: {
            node: args[5],
            start: args[5].getStart(sf),
            end: args[5].getEnd(),
            idx: Number(args[5].arguments[0].text),
          },
          desc: {
            node: args[6],
            start: args[6].getStart(sf),
            end: args[6].getEnd(),
            idx: Number(args[6].arguments[0].text),
          },
        });
        return;
      }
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
 * `__ilN()` and slice-hoisted `((__ilV) => <fn>)(__ilK(n))` calls bound to `cursorRange`.
 * Throws immediately if the runtime cursor position does not match `cursorRange.end`.
 */
export function applySequentialCursorsAst(code, filePath, cursorRange) {
  const safeCode = typeof code === 'string' ? code : '';
  const validRange =
    cursorRange &&
    Number.isInteger(cursorRange.start) &&
    Number.isInteger(cursorRange.end) &&
    cursorRange.start >= 0 &&
    cursorRange.end > cursorRange.start;
  if (typeof code !== 'string' || typeof filePath !== 'string' || !validRange) {
    return {
      code: safeCode,
      usesCursorNext: false,
      usesCursorTake: false,
      usesDirectText: typeof code === 'string' && /\b__ilText\s*\(/.test(code),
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

    if (site.kind === 'ev_pair') {
      if (
        site.title.idx === cursor &&
        site.desc.idx === cursor + 1 &&
        cursor + 1 < cursorRange.end
      ) {
        edits.push({ start: site.title.start, end: site.title.end, replacement: '__ilN()' });
        edits.push({ start: site.desc.start, end: site.desc.end, replacement: '__ilN()' });
        cursor += 2;
        usesCursorNext = true;
        eagerCursorCount += 2;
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
      const descending = [...callPlans].sort(
        (a, b) => b.call.start - a.call.start || b.call.end - a.call.end,
      );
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
    edits.sort((a, b) => b.start - a.start || b.end - a.end);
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

function getCursorPropNameText(nameNode) {
  if (ts.isIdentifier(nameNode) || ts.isStringLiteral(nameNode)) {
    return nameNode.text;
  }
  return null;
}

function isCursorCall(node, name) {
  return (
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === name &&
    (name === '__ilN' ? node.arguments.length === 0 : true)
  );
}

function subtreeHasCursorCall(root) {
  let found = false;
  const walk = (n) => {
    if (found) return;
    if (
      ts.isCallExpression(n) &&
      ts.isIdentifier(n.expression) &&
      (n.expression.text === '__ilN' || n.expression.text === '__ilK')
    ) {
      found = true;
      return;
    }
    ts.forEachChild(n, walk);
  };
  walk(root);
  return found;
}

/**
 * Post-cursor pass collapsing sequential `__ilCh(id, __ilN(), ...)` choices into
 * `__ilCk(id, compactEffect[, cursorKeys][, extra])`, `__ilCf(id, count, fn[, extra])`,
 * and `__ilCn(id, effect[, extra])` strictly when inner expressions contain zero
 * unexpected `__ilN`/`__ilK` calls, preserving exact cursor order.
 */
export function compactCursorChoicesAst(code, filePath) {
  if (typeof code !== 'string' || typeof filePath !== 'string') {
    return { code: typeof code === 'string' ? code : '', changed: false, addedHelpers: new Set() };
  }
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const edits = [];
  const addedHelpers = new Set();

  const visit = (node) => {
    const branchHelper = matchCursorBranchHelperIife(node);
    if (branchHelper) {
      edits.push({
        start: node.getStart(sf),
        end: node.getEnd(),
        replacement: `${branchHelper.helper}(${branchHelper.args.join(',')})`,
      });
      addedHelpers.add(branchHelper.helper);
      return;
    }
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === '__ilEv' &&
      (node.arguments.length === 8 || node.arguments.length === 9) &&
      isCursorCall(node.arguments[5], '__ilN') &&
      isCursorCall(node.arguments[6], '__ilN') &&
      ts.isArrayLiteralExpression(node.arguments[7]) &&
      !subtreeHasCursorCall(node.arguments[0]) &&
      !subtreeHasCursorCall(node.arguments[1]) &&
      !subtreeHasCursorCall(node.arguments[2]) &&
      !subtreeHasCursorCall(node.arguments[3]) &&
      !subtreeHasCursorCall(node.arguments[4]) &&
      (!node.arguments[8] || !subtreeHasCursorCall(node.arguments[8]))
    ) {
      edits.push({
        start: node.arguments[4].getEnd(),
        end: node.arguments[6].getEnd(),
        replacement: '',
      });
    }
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === '__ilCh' &&
      (node.arguments.length === 3 || node.arguments.length === 4)
    ) {
      const [idArg, labelArg, effArg, extraArg] = node.arguments;
      if (
        isCursorCall(labelArg, '__ilN') &&
        !subtreeHasCursorCall(idArg) &&
        (!extraArg || !subtreeHasCursorCall(extraArg))
      ) {
        // Case 1: __ilCh(id, __ilN(), __ilFx({ ..., k: __ilN(), ... })[, extra])
        if (
          ts.isCallExpression(effArg) &&
          ts.isIdentifier(effArg.expression) &&
          effArg.expression.text === '__ilFx' &&
          effArg.arguments.length === 1 &&
          ts.isObjectLiteralExpression(effArg.arguments[0])
        ) {
          const obj = effArg.arguments[0];
          const keptProps = [];
          const cursorKeys = [];
          let safe = true;
          for (const pr of obj.properties) {
            if (ts.isPropertyAssignment(pr)) {
              const key = getCursorPropNameText(pr.name);
              if (key && key.length === 1 && isCursorCall(pr.initializer, '__ilN')) {
                cursorKeys.push(key);
                continue;
              }
            }
            if (subtreeHasCursorCall(pr)) {
              safe = false;
              break;
            }
            keptProps.push(pr);
          }
          if (safe && cursorKeys.length >= 1) {
            const keptText = keptProps
              .map((pr) => code.slice(pr.getStart(sf), pr.getEnd()))
              .join(',');
            const idText = code.slice(idArg.getStart(sf), idArg.getEnd());
            const keysStr = cursorKeys.join('');
            const keysArg = keysStr === 'o' ? '' : `,${JSON.stringify(keysStr)}`;
            const extraText = extraArg ? `,${code.slice(extraArg.getStart(sf), extraArg.getEnd())}` : '';
            edits.push({
              start: node.getStart(sf),
              end: node.getEnd(),
              replacement: `__ilCk(${idText},{${keptText}}${keysArg}${extraText})`,
            });
            addedHelpers.add('__ilCk');
            return;
          }
        }
        // Case 2: __ilCh(id, __ilN(), ((__ilV)=>fn)(__ilN() | __ilK(n))[, extra]) -> __ilCf(id, n, (__ilV)=>fn[, extra])
        if (
          ts.isCallExpression(effArg) &&
          effArg.arguments.length === 1 &&
          ts.isParenthesizedExpression(effArg.expression) &&
          ts.isArrowFunction(effArg.expression.expression) &&
          !subtreeHasCursorCall(effArg.expression.expression)
        ) {
          const curArg = effArg.arguments[0];
          const count = isCursorCall(curArg, '__ilN')
            ? 1
            : isCursorCall(curArg, '__ilK') &&
                curArg.arguments.length === 1 &&
                ts.isNumericLiteral(curArg.arguments[0])
              ? Number(curArg.arguments[0].text)
              : 0;
          if (Number.isInteger(count) && count >= 1) {
            const idText = code.slice(idArg.getStart(sf), idArg.getEnd());
            const fnText = code.slice(
              effArg.expression.expression.getStart(sf),
              effArg.expression.expression.getEnd(),
            );
            const extraText = extraArg ? `,${code.slice(extraArg.getStart(sf), extraArg.getEnd())}` : '';
            edits.push({
              start: node.getStart(sf),
              end: node.getEnd(),
              replacement: `__ilCf(${idText},${count},${fnText}${extraText})`,
            });
            addedHelpers.add('__ilCf');
            return;
          }
        }
        // Case 3: __ilCh(id, __ilN(), effect[, extra]) when effect has zero cursor calls
        if (!subtreeHasCursorCall(effArg)) {
          const idText = code.slice(idArg.getStart(sf), idArg.getEnd());
          const effText = code.slice(effArg.getStart(sf), effArg.getEnd());
          const extraText = extraArg ? `,${code.slice(extraArg.getStart(sf), extraArg.getEnd())}` : '';
          edits.push({
            start: node.getStart(sf),
            end: node.getEnd(),
            replacement: `__ilCn(${idText},${effText}${extraText})`,
          });
          addedHelpers.add('__ilCn');
          return;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  if (edits.length === 0) return { code, changed: false, addedHelpers };
  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  let next = code;
  for (const e of edits) {
    next = next.slice(0, e.start) + e.replacement + next.slice(e.end);
  }
  return { code: next, changed: true, addedHelpers };
}

const SAFE_EVENT_ID_RE = /^[A-Za-z0-9_:-]+$/;

/**
 * Post-cursor pass lifting eager top-level event & choice ID literals out of
 * `__ilEv`, `__ilCh`, `__ilCk`, `__ilCn`, and `__ilCf` calls in exact JS post-order
 * (arguments evaluated left-to-right before the enclosing call executes) into a
 * contiguous chunk-local string table (`__ilI`) so DEFLATE compresses all ~1,500
 * snake_case IDs together inside a single 32KB window with zero runtime semantics change.
 */
export function compactEagerEventIdsAst(code, filePath, options = {}) {
  if (typeof code !== 'string' || typeof filePath !== 'string') {
    return { code: typeof code === 'string' ? code : '', changed: false, ids: [] };
  }
  const safeOptions = options && typeof options === 'object' ? options : {};
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const ids = [];
  const edits = [];
  const emitEdits = safeOptions.emitEdits !== false;

  const visit = (node, isLazy) => {
    if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      return;
    }

    if (
      !isLazy &&
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.arguments.length >= 2
    ) {
      const fn = node.expression.text;
      const arg0 = node.arguments[0];
      const arg1 = node.arguments[1];
      const idText =
        (ts.isStringLiteral(arg0) || ts.isNoSubstitutionTemplateLiteral(arg0)) &&
        SAFE_EVENT_ID_RE.test(arg0.text)
          ? arg0.text
          : null;

      let mode = null;
      if (idText !== null) {
        if (fn === '__ilEv' && node.arguments.length >= 6 && ts.isNumericLiteral(arg1)) {
          mode = 'drop';
        } else if (fn === '__ilCk' && ts.isObjectLiteralExpression(arg1)) {
          mode = 'drop';
        } else if (fn === '__ilCf' && ts.isNumericLiteral(arg1)) {
          mode = arg1.text === '1' && node.arguments[2] && ts.isArrowFunction(node.arguments[2]) ? 'drop2' : 'drop';
        } else if (
          fn === '__ilCn' &&
          !ts.isStringLiteral(arg1) &&
          !ts.isNoSubstitutionTemplateLiteral(arg1)
        ) {
          mode = 'drop';
        } else if (fn === '__ilCh' && node.arguments.length === 3) {
          mode = 'drop';
        } else if (fn === '__ilCh' && node.arguments.length === 4) {
          mode = 'zero';
        }
      }

      if (mode) {
        // Visit arguments in left-to-right JS runtime evaluation order BEFORE this call executes
        for (const a of node.arguments) {
          visit(a, false);
        }
        ids.push(idText);
        if (emitEdits) {
          if (mode === 'drop2') {
            edits.push({ start: arg0.getStart(sf), end: node.arguments[2].getStart(sf), replacement: '' });
          } else if (mode === 'drop') {
            edits.push({ start: arg0.getStart(sf), end: arg1.getStart(sf), replacement: '' });
          } else {
            edits.push({ start: arg0.getStart(sf), end: arg0.getEnd(), replacement: '0' });
          }
        }
        return;
      }
    }

    const nextLazy = isLazy || entersLazyScope(node);
    ts.forEachChild(node, (child) => visit(child, nextLazy));
  };

  visit(sf, false);

  if (!emitEdits || edits.length === 0) {
    return { code, changed: false, ids };
  }
  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  let next = code;
  for (const e of edits) {
    next = next.slice(0, e.start) + e.replacement + next.slice(e.end);
  }
  return { code: next, changed: true, ids };
}
