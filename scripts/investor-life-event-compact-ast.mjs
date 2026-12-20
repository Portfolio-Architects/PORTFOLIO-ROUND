import ts from 'typescript';
import {
  ALLOC_KEYS,
  ALLOC_KEYS_SET,
  BUY_HOME_KEYS,
  CHOICE_EXTRA_LONG_TO_SHORT,
  CHOICE_EXTRA_SHORT_KEYS,
  COMPACT_HELPER_SPECS,
  DEPTH_AFFINITY_TO_CODE,
  EFFECT_LONG_TO_SHORT,
  EFFECT_SHORT_KEYS,
  EFFECT_STR_INDEX_KEYS,
  EVENT_CAT_TO_CODE,
  EVENT_LONG_TO_SHORT,
  EVENT_SHORT_KEYS,
  extractPlainObjectEntries,
  FLAG_ARR_KEYS,
  getNonZeroNumericLiteralText,
  getNumericLiteralArgText,
  getPropertyNameText,
  hasOwn,
  hasSafeCompactionKeys,
  HELPER_STR_INDEX_KEYS,
  isChoiceObjectInChoicesArray,
  isInsideEffectContext,
  isNamedPropertyObject,
  matchForceOutcomeBinary,
  PACK_HELPER_IMPORT_ORDER,
  REL_DELTA_LONG_TO_SHORT,
  REL_DELTA_SHORT_KEYS,
  ROLL_OUTCOME_KEYS,
  SCHEDULE_KEYS,
  STATS_AXES,
  STATS_AXES_SET,
  unwrapParens,
  unwrapSdCallToArray,
} from './investor-life-event-compact-maps.mjs';
export { PACK_HELPER_IMPORT_ORDER };
export { compactCursorChoicesAst } from './investor-life-event-cursor-ast.mjs';
export { collectEligibleEventStrings } from './investor-life-play-prose-ast.mjs';

/**
 * Stage 2 structural AST compaction for production client builds.
 * Rewrites repetitive LifeEvent/Choice/Effect/statsDelta/scheduleEvent/setAllocation
 * object literals and event helper calls into compact helper calls without changing runtime semantics.
 */
export function compactEventModuleStructureAst(code, filePath, options = {}) {
  if (typeof code !== 'string' || typeof filePath !== 'string') {
    return {
      code: typeof code === 'string' ? code : '',
      usedHelpers: new Set(),
      usedSharedStrings: false,
      compactedCount: 0,
    };
  }
  const safeOptions = options && typeof options === 'object' ? options : {};
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const usedHelpers = new Set();
  const hoistSharedStrings = Boolean(safeOptions.hoistSharedStrings);
  const sharedStringsMap = safeOptions.sharedStringsMap ?? null;
  const numericSharedStrings = Boolean(safeOptions.numericSharedStrings && sharedStringsMap);
  const eventWeightOverrides = safeOptions.eventWeightOverrides ?? null;
  const foldedWeightIds = safeOptions.foldedWeightIds ?? null;
  let usedSharedStrings = false;
  let compactedCount = 0;
  let enclosingEvId = null;
  let enclosingChId = null;

  const formatPropKey = (key) => (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key) ? key : JSON.stringify(key));
  const emitRawSlice = (node) => code.slice(node.getStart(sf), node.getEnd());
  const emitStrOrIdx = (n) => {
    if (numericSharedStrings && ts.isStringLiteral(n) && sharedStringsMap.has(n.text)) {
      usedSharedStrings = true;
      return String(sharedStringsMap.get(n.text));
    }
    return emitNode(n);
  };
  const emitFlagsVal = (n) => {
    if (!hoistSharedStrings || !ts.isArrayLiteralExpression(n)) return emitNode(n);
    if (n.elements.length === 1 && ts.isStringLiteral(n.elements[0])) return emitStrOrIdx(n.elements[0]);
    if (numericSharedStrings && n.elements.length > 1 && n.elements.every((el) => !ts.isSpreadElement(el))) {
      return `[${n.elements.map((el) => emitStrOrIdx(el)).join(',')}]`;
    }
    return emitNode(n);
  };

  const emitDefault = (node) => {
    const start = node.getStart(sf);
    const end = node.getEnd();
    const children = [];
    ts.forEachChild(node, (child) => {
      children.push(child);
    });
    if (children.length === 0) return code.slice(start, end);

    let out = '';
    let cursor = start;
    let anyChanged = false;
    for (const child of children) {
      const cStart = child.getStart(sf);
      const cEnd = child.getEnd();
      if (cStart < cursor || cEnd > end) continue;
      const orig = code.slice(cStart, cEnd);
      const next = emitNode(child);
      if (next !== orig) anyChanged = true;
      out += code.slice(cursor, cStart) + next;
      cursor = cEnd;
    }
    if (!anyChanged) return code.slice(start, end);
    return out + code.slice(cursor, end);
  };

  const emitObjectLiteral = (node) => {
    const entries = extractPlainObjectEntries(node);
    if (!entries || entries.length === 0) return emitDefault(node);

    // 1. statsDelta: { career, literacy, health, happiness } -> __ilSd(c, l, h, p)
    if (
      isNamedPropertyObject(node, 'statsDelta') &&
      entries.every((e) => STATS_AXES_SET.has(e.key))
    ) {
      const vals = [null, null, null, null];
      let allNum = true;
      for (const e of entries) {
        const numText = hoistSharedStrings
          ? getNumericLiteralArgText(e.valueNode, sf, code)
          : getNonZeroNumericLiteralText(e.valueNode, sf, code);
        if (!numText) {
          allNum = false;
          break;
        }
        vals[STATS_AXES.indexOf(e.key)] = numText;
      }
      if (allNum) {
        let lastIdx = 3;
        while (lastIdx >= 0 && vals[lastIdx] === null) lastIdx -= 1;
        const args = vals.slice(0, lastIdx + 1).map((v) => v ?? '0');
        usedHelpers.add('__ilSd');
        compactedCount += 1;
        return `__ilSd(${args.join(',')})`;
      }
    }

    // 2. scheduleEvent: { eventId, arcId?, delayYears, windowYears } -> __ilSe(...)
    if (
      isNamedPropertyObject(node, 'scheduleEvent') &&
      entries.every((e) => SCHEDULE_KEYS.has(e.key))
    ) {
      const byKey = new Map(entries.map((e) => [e.key, e]));
      if (byKey.has('eventId') && byKey.has('delayYears') && byKey.has('windowYears')) {
        const ev = emitStrOrIdx(byKey.get('eventId').valueNode);
        const arc = byKey.has('arcId') ? emitStrOrIdx(byKey.get('arcId').valueNode) : 'void 0';
        const delay = emitNode(byKey.get('delayYears').valueNode);
        const win = emitNode(byKey.get('windowYears').valueNode);
        usedHelpers.add('__ilSe');
        compactedCount += 1;
        return `__ilSe(${ev},${arc},${delay},${win})`;
      }
    }

    // 3. setAllocation: { cashPct, krStockPct, usStockPct, highRiskPct } -> __ilSa(...)
    if (
      isNamedPropertyObject(node, 'setAllocation') &&
      entries.length === 4 &&
      entries.every((e) => ALLOC_KEYS_SET.has(e.key))
    ) {
      const byKey = new Map(entries.map((e) => [e.key, e]));
      const args = ALLOC_KEYS.map((k) => emitNode(byKey.get(k).valueNode));
      usedHelpers.add('__ilSa');
      compactedCount += 1;
      return `__ilSa(${args.join(',')})`;
    }

    // 3b. buyHome: { priceMultiplier, ltvRatio } -> __ilBh(p, l)
    if (
      isNamedPropertyObject(node, 'buyHome') &&
      entries.length === 2 &&
      entries.every((e) => BUY_HOME_KEYS.has(e.key))
    ) {
      const byKey = new Map(entries.map((e) => [e.key, e]));
      usedHelpers.add('__ilBh');
      compactedCount += 1;
      return `__ilBh(${emitNode(byKey.get('priceMultiplier').valueNode)},${emitNode(byKey.get('ltvRatio').valueNode)})`;
    }

    // 3c. relationshipDeltas: { father, mother, ... } -> __ilRd({ f, m, ... })
    if (
      isNamedPropertyObject(node, 'relationshipDeltas') &&
      entries.length >= 1 &&
      entries.every((e) => hasOwn(REL_DELTA_LONG_TO_SHORT, e.key)) &&
      hasSafeCompactionKeys(entries, REL_DELTA_LONG_TO_SHORT, REL_DELTA_SHORT_KEYS)
    ) {
      const parts = entries.map(
        (e) => `${REL_DELTA_LONG_TO_SHORT[e.key]}:${emitNode(e.valueNode)}`,
      );
      usedHelpers.add('__ilRd');
      compactedCount += 1;
      return `__ilRd({${parts.join(',')}})`;
    }

    // 4. Choice literal inside choices: [...] -> __ilCh(id, label, effect[, extra])
    if (isChoiceObjectInChoicesArray(node)) {
      const byKey = new Map(entries.map((e) => [e.key, e]));
      if (byKey.has('id') && byKey.has('label') && byKey.has('effect')) {
        const idNode = byKey.get('id').valueNode;
        const idLit =
          ts.isStringLiteral(idNode) || ts.isNoSubstitutionTemplateLiteral(idNode)
            ? idNode.text
            : null;
        const idStr = emitNode(idNode);
        const labelStr = emitNode(byKey.get('label').valueNode);
        const prevChId = enclosingChId;
        enclosingChId = idLit;
        const effectStr = emitNode(byKey.get('effect').valueNode);
        enclosingChId = prevChId;
        const extras = entries.filter((e) => e.key !== 'id' && e.key !== 'label' && e.key !== 'effect');
        if (hasSafeCompactionKeys(extras, CHOICE_EXTRA_LONG_TO_SHORT, CHOICE_EXTRA_SHORT_KEYS)) {
          usedHelpers.add('__ilCh');
          compactedCount += 1;
          if (extras.length === 0) {
            return `__ilCh(${idStr},${labelStr},${effectStr})`;
          }
          const extraStr = extras
            .map((e) => {
              if (
                e.key === 'depthAffinity' &&
                (ts.isStringLiteral(e.valueNode) || ts.isNoSubstitutionTemplateLiteral(e.valueNode)) &&
                hasOwn(DEPTH_AFFINITY_TO_CODE, e.valueNode.text)
              ) {
                return `E:${DEPTH_AFFINITY_TO_CODE[e.valueNode.text]}`;
              }
              const mapped = hasOwn(CHOICE_EXTRA_LONG_TO_SHORT, e.key)
                ? CHOICE_EXTRA_LONG_TO_SHORT[e.key]
                : e.key;
              return `${formatPropKey(mapped)}:${emitNode(e.valueNode)}`;
            })
            .join(',');
          return `__ilCh(${idStr},${labelStr},${effectStr},{${extraStr}})`;
        }
      }
    }

    // 5. Top-level LifeEventDefinition literal -> positional __ilEv(id,cat,minAge,maxAge,priority,title,desc,choices[,extra])
    const keySet = new Set(entries.map((e) => e.key));
    if (
      keySet.has('id') &&
      keySet.has('category') &&
      keySet.has('title') &&
      keySet.has('description') &&
      keySet.has('choices') &&
      hasSafeCompactionKeys(entries, EVENT_LONG_TO_SHORT, EVENT_SHORT_KEYS)
    ) {
      const byKey = new Map(entries.map((e) => [e.key, e]));
      const idNode = byKey.get('id').valueNode;
      if (
        (ts.isStringLiteral(idNode) || ts.isNoSubstitutionTemplateLiteral(idNode)) &&
        byKey.has('minAge') &&
        byKey.has('maxAge') &&
        byKey.has('priority')
      ) {
        const coreKeys = new Set([
          'id',
          'category',
          'minAge',
          'maxAge',
          'priority',
          'title',
          'description',
          'choices',
        ]);
        const catNode = byKey.get('category').valueNode;
        const catLit =
          ts.isStringLiteral(catNode) || ts.isNoSubstitutionTemplateLiteral(catNode)
            ? catNode.text
            : null;
        const catArg =
          catLit && hasOwn(EVENT_CAT_TO_CODE, catLit)
            ? String(EVENT_CAT_TO_CODE[catLit])
            : emitNode(catNode);
        const prevEvId = enclosingEvId;
        enclosingEvId = idNode.text;
        const coreArgs = [
          emitRawSlice(idNode),
          catArg,
          emitNode(byKey.get('minAge').valueNode),
          emitNode(byKey.get('maxAge').valueNode),
          emitNode(byKey.get('priority').valueNode),
          emitNode(byKey.get('title').valueNode),
          emitNode(byKey.get('description').valueNode),
          emitNode(byKey.get('choices').valueNode),
        ];
        enclosingEvId = prevEvId;
        const extras = entries.filter((e) => !coreKeys.has(e.key));
        const overrideWeight =
          eventWeightOverrides && hasOwn(eventWeightOverrides, idNode.text)
            ? eventWeightOverrides[idNode.text]
            : undefined;
        let injectedWeightExpr = null;
        let weightOverrideEntry = null;
        if (typeof overrideWeight === 'number' && Number.isFinite(overrideWeight)) {
          const safeOverride = overrideWeight === 0 ? 0 : overrideWeight;
          const existingW = extras.find((e) => e.key === 'selectionWeight');
          if (!existingW) {
            injectedWeightExpr = String(safeOverride);
            if (foldedWeightIds) foldedWeightIds.add(idNode.text);
          } else if (ts.isNumericLiteral(existingW.valueNode)) {
            const combined = Number(existingW.valueNode.text) * safeOverride;
            if (Number.isFinite(combined)) {
              weightOverrideEntry = {
                entry: existingW,
                expr: String(combined === 0 ? 0 : combined),
              };
              if (foldedWeightIds) foldedWeightIds.add(idNode.text);
            }
          }
        }
        usedHelpers.add('__ilEv');
        compactedCount += 1;
        if (extras.length === 0 && injectedWeightExpr === null) {
          return `__ilEv(${coreArgs.join(',')})`;
        }
        const extraParts = extras.map((e) => {
          if (weightOverrideEntry && e === weightOverrideEntry.entry) {
            return `W:${weightOverrideEntry.expr}`;
          }
          if (
            e.key === 'depthAffinity' &&
            (ts.isStringLiteral(e.valueNode) || ts.isNoSubstitutionTemplateLiteral(e.valueNode)) &&
            hasOwn(DEPTH_AFFINITY_TO_CODE, e.valueNode.text)
          ) {
            return `e:${DEPTH_AFFINITY_TO_CODE[e.valueNode.text]}`;
          }
          const mapped = hasOwn(EVENT_LONG_TO_SHORT, e.key) ? EVENT_LONG_TO_SHORT[e.key] : e.key;
          return `${formatPropKey(mapped)}:${emitNode(e.valueNode)}`;
        });
        if (injectedWeightExpr !== null) {
          extraParts.push(`W:${injectedWeightExpr}`);
        }
        return `__ilEv(${coreArgs.join(',')},{${extraParts.join(',')}})`;
      }
      const parts = entries.map((e) => {
        if (
          e.key === 'depthAffinity' &&
          (ts.isStringLiteral(e.valueNode) || ts.isNoSubstitutionTemplateLiteral(e.valueNode)) &&
          hasOwn(DEPTH_AFFINITY_TO_CODE, e.valueNode.text)
        ) {
          return `e:${DEPTH_AFFINITY_TO_CODE[e.valueNode.text]}`;
        }
        const mapped = hasOwn(EVENT_LONG_TO_SHORT, e.key) ? EVENT_LONG_TO_SHORT[e.key] : e.key;
        return `${formatPropKey(mapped)}:${emitNode(e.valueNode)}`;
      });
      usedHelpers.add('__ilEv');
      compactedCount += 1;
      return `__ilEv({${parts.join(',')}})`;
    }

    // 6. EventChoiceEffect literal -> __ilFx({ s, o, c, ... })
    if (isInsideEffectContext(node)) {
      const mappedCount = entries.filter((e) => hasOwn(EFFECT_LONG_TO_SHORT, e.key)).length;
      if (
        mappedCount >= (hoistSharedStrings ? 1 : 2) &&
        !keySet.has('choices') &&
        !keySet.has('eventId') &&
        hasSafeCompactionKeys(entries, EFFECT_LONG_TO_SHORT, EFFECT_SHORT_KEYS)
      ) {
        const parts = entries.map((e) => {
          const mapped = hasOwn(EFFECT_LONG_TO_SHORT, e.key) ? EFFECT_LONG_TO_SHORT[e.key] : e.key;
          const val = FLAG_ARR_KEYS.has(e.key)
            ? emitFlagsVal(e.valueNode)
            : EFFECT_STR_INDEX_KEYS.has(e.key)
              ? emitStrOrIdx(e.valueNode)
              : e.key === 'statsDelta' && hoistSharedStrings
                ? unwrapSdCallToArray(emitNode(e.valueNode))
                : emitNode(e.valueNode);
          return `${formatPropKey(mapped)}:${val}`;
        });
        usedHelpers.add('__ilFx');
        compactedCount += 1;
        return `__ilFx({${parts.join(',')}})`;
      }
    }

    return emitDefault(node);
  };

  const emitNode = (node) => {
    if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      return emitRawSlice(node);
    }
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'rollDeterministicOutcome' &&
      node.arguments.length === 1 &&
      ts.isObjectLiteralExpression(node.arguments[0])
    ) {
      const entries = extractPlainObjectEntries(node.arguments[0]);
      if (entries && entries.every((e) => ROLL_OUTCOME_KEYS.has(e.key))) {
        const byKey = new Map(entries.map((e) => [e.key, e]));
        if (
          byKey.has('state') &&
          byKey.has('eventId') &&
          byKey.has('choiceId') &&
          byKey.has('successProb') &&
          byKey.has('success') &&
          byKey.has('failure')
        ) {
          const sArg = emitNode(byKey.get('state').valueNode);
          const evNode = byKey.get('eventId').valueNode;
          const chNode = byKey.get('choiceId').valueNode;
          const evLit =
            ts.isStringLiteral(evNode) || ts.isNoSubstitutionTemplateLiteral(evNode)
              ? evNode.text
              : null;
          const chLit =
            ts.isStringLiteral(chNode) || ts.isNoSubstitutionTemplateLiteral(chNode)
              ? chNode.text
              : null;
          const probArg = emitNode(byKey.get('successProb').valueNode);
          const ctxArg = byKey.has('ctx') ? emitNode(byKey.get('ctx').valueNode) : 'void 0';
          const okValNode = byKey.get('success').valueNode;
          const failValNode = byKey.get('failure').valueNode;
          const okArg = emitNode(okValNode);
          const failArg = emitNode(failValNode);
          const matchesEnclosing =
            hoistSharedStrings &&
            enclosingEvId !== null &&
            enclosingChId !== null &&
            evLit === enclosingEvId &&
            chLit === enclosingChId;
          const unwrapFx = (node, s) =>
            ts.isObjectLiteralExpression(unwrapParens(node)) &&
            s.startsWith('__ilFx({') &&
            s.endsWith('})')
              ? s.slice(7, -1)
              : null;
          const okInner = matchesEnclosing ? unwrapFx(okValNode, okArg) : null;
          const failInner = matchesEnclosing ? unwrapFx(failValNode, failArg) : null;
          if (okInner !== null && failInner !== null) {
            usedHelpers.add('__ilRk');
            compactedCount += 1;
            return `__ilRk(${sArg},${probArg},${ctxArg === 'void 0' ? '0' : ctxArg},${okInner},${failInner})`;
          }
          const evArg = matchesEnclosing ? '0' : emitNode(evNode);
          const chArg = matchesEnclosing ? '0' : emitNode(chNode);
          usedHelpers.add('__ilRo');
          compactedCount += 1;
          return `__ilRo(${sArg},${evArg},${chArg},${probArg},${ctxArg},${okArg},${failArg})`;
        }
      }
    }
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      hasOwn(COMPACT_HELPER_SPECS, node.expression.text) &&
      node.arguments.length === 1 &&
      ts.isObjectLiteralExpression(node.arguments[0])
    ) {
      const entries = extractPlainObjectEntries(node.arguments[0]);
      if (entries && entries.length >= 2) {
        const spec = COMPACT_HELPER_SPECS[node.expression.text];
        if (hasSafeCompactionKeys(entries, spec.map, spec.shortKeys)) {
          usedHelpers.add(spec.helper);
          compactedCount += 1;
          const byKey = new Map(entries.map((e) => [e.key, e]));
          if (hoistSharedStrings && spec.posKeys && spec.posKeys.every((k) => byKey.has(k))) {
            const posSet = new Set(spec.posKeys);
            const posArgs = spec.posKeys.map((k) => emitNode(byKey.get(k).valueNode));
            const rest = entries
              .filter((e) => !posSet.has(e.key))
              .map((e) => {
                const val = FLAG_ARR_KEYS.has(e.key)
                  ? emitFlagsVal(e.valueNode)
                  : HELPER_STR_INDEX_KEYS.has(e.key)
                    ? emitStrOrIdx(e.valueNode)
                    : e.key === 'statsDelta'
                      ? unwrapSdCallToArray(emitNode(e.valueNode))
                      : emitNode(e.valueNode);
                return `${formatPropKey(hasOwn(spec.map, e.key) ? spec.map[e.key] : e.key)}:${val}`;
              });
            return `${spec.helper}(${posArgs.join(',')},{${rest.join(',')}})`;
          }
          const parts = entries.map((e) => {
            const mapped = hasOwn(spec.map, e.key) ? spec.map[e.key] : e.key;
            return `${formatPropKey(mapped)}:${emitNode(e.valueNode)}`;
          });
          return `${spec.helper}({${parts.join(',')}})`;
        }
      }
    }
    // 7. Production-client micro-helpers (gated on hoistSharedStrings):
    //    - s.flags.includes(f) -> __ilF(s, f)
    //    - Math.min(s.cashMan, n) -> __ilM(s, n)
    //    - ctx?.forceOutcome === 'success' || (ctx?.forceOutcome !== 'failure' && cond) -> __ilFo(ctx, cond[, 1])
    if (hoistSharedStrings) {
      if (
        ts.isCallExpression(node) &&
        !node.questionDotToken &&
        node.arguments.length === 1 &&
        ts.isPropertyAccessExpression(node.expression) &&
        !node.expression.questionDotToken &&
        node.expression.name.text === 'includes' &&
        ts.isPropertyAccessExpression(node.expression.expression) &&
        !node.expression.expression.questionDotToken &&
        node.expression.expression.name.text === 'flags'
      ) {
        usedHelpers.add('__ilF');
        compactedCount += 1;
        return `__ilF(${emitNode(node.expression.expression.expression)},${emitStrOrIdx(node.arguments[0])})`;
      }
      if (
        ts.isCallExpression(node) &&
        !node.questionDotToken &&
        node.arguments.length === 2 &&
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === 'Math' &&
        node.expression.name.text === 'min' &&
        ts.isPropertyAccessExpression(node.arguments[0]) &&
        !node.arguments[0].questionDotToken &&
        node.arguments[0].name.text === 'cashMan'
      ) {
        usedHelpers.add('__ilM');
        compactedCount += 1;
        return `__ilM(${emitNode(node.arguments[0].expression)},${emitNode(node.arguments[1])})`;
      }
      const forceExpr = matchForceOutcomeBinary(node, emitNode);
      if (forceExpr) {
        usedHelpers.add('__ilFo');
        compactedCount += 1;
        return forceExpr;
      }
    }
    if (
      sharedStringsMap &&
      ts.isStringLiteral(node) &&
      sharedStringsMap.has(node.text) &&
      node.parent &&
      !ts.isImportDeclaration(node.parent) &&
      !ts.isExportDeclaration(node.parent) &&
      !ts.isExternalModuleReference(node.parent) &&
      !ts.isLiteralTypeNode(node.parent) &&
      !ts.isCaseClause(node.parent) &&
      !(ts.isPropertyAssignment(node.parent) && node.parent.name === node) &&
      !(ts.isPropertyAssignment(node.parent) && node.parent.initializer === node && getPropertyNameText(node.parent.name) === 'id')
    ) {
      usedSharedStrings = true;
      return `__ilS[${sharedStringsMap.get(node.text)}]`;
    }
    if (ts.isObjectLiteralExpression(node)) {
      return emitObjectLiteral(node);
    }
    if (
      ts.isParenthesizedExpression(node) &&
      ts.isArrowFunction(node.parent) &&
      node.parent.body === node &&
      ts.isObjectLiteralExpression(unwrapParens(node.expression))
    ) {
      const inner = emitNode(node.expression);
      if (inner.startsWith('__ilFx(')) return inner;
      return `(${inner})`;
    }
    return emitDefault(node);
  };

  const out = emitDefault(sf);
  if (!/\b__ilSd\(/.test(out)) usedHelpers.delete('__ilSd');
  return {
    code: out,
    usedHelpers,
    usedSharedStrings,
    compactedCount,
  };
}
