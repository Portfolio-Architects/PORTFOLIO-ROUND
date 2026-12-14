import ts from 'typescript';

const EFFECT_LONG_TO_SHORT = {
  statsDelta: 's',
  outcomeText: 'o',
  cashDeltaMan: 'c',
  addFlags: 'f',
  investDepthDelta: 'd',
  milestoneTag: 'm',
  windfallCashMan: 'w',
  livingCostDeltaMan: 'l',
  incomeDeltaMan: 'i',
  scheduleEvent: 'q',
  rippleLabel: 'r',
  incomeMultiplier: 'x',
  highRiskDeltaMan: 'h',
  setAllocation: 'a',
  setCareer: 'k',
  setCareerTitle: 't',
  pensionDeltaMan: 'p',
  debtDeltaMan: 'b',
  setHousing: 'u',
  startArcId: 'g',
  completeArcId: 'j',
  krStockDeltaMan: 'K',
  usStockDeltaMan: 'U',
  realEstateDeltaMan: 'R',
  removeFlags: 'F',
  addChildhoodHabit: 'H',
  relationshipDeltas: 'v',
  setRegion: 'e',
  buyHome: 'y',
  sellHome: 'V',
  bioAugmentDelta: 'n',
  chainNextEventId: 'N',
  incrementScamsDodged: 'D',
  triggerPassing: 'P',
  bioMaintenanceDeltaMan: 'B',
  debtForgiveMan: 'G',
};

const EVENT_LONG_TO_SHORT = {
  id: 'I',
  category: 'C',
  minAge: 'N',
  maxAge: 'X',
  priority: 'P',
  title: 'T',
  description: 'D',
  choices: 'H',
  condition: 'K',
  isScheduledOnly: 'S',
  onlyOnce: 'O',
  repeatable: 'R',
  minYear: 'Y',
  maxYear: 'M',
  isSpecial: 'Z',
  depthAffinity: 'A',
  isCrisisSubStep: 'B',
  isMortalityCrisis: 'L',
};

const CHOICE_EXTRA_LONG_TO_SHORT = {
  depthAffinity: 'd',
  condition: 'k',
  minAge: 'a',
  maxAge: 'x',
  isSpecial: 's',
};

const ROLL_OUTCOME_KEYS = new Set([
  'state',
  'eventId',
  'choiceId',
  'successProb',
  'ctx',
  'preview',
  'success',
  'failure',
]);

const PROB_LONG_TO_SHORT = {
  baseProb: 'b',
  state: 's',
  market: 'm',
  literacyWeight: 'l',
  careerWeight: 'c',
  healthWeight: 'h',
  tiesWeight: 't',
  creditWeight: 'r',
  regimeBonus: 'g',
  minProb: 'n',
  maxProb: 'x',
};

const INVEST_LONG_TO_SHORT = {
  state: 's',
  market: 'm',
  ctx: 'x',
  targetBucket: 'b',
  amountMan: 'a',
  minBufferMan: 'n',
  chaseRisk: 'c',
  setAllocation: 'l',
  pensionDeltaMan: 'p',
  statsDelta: 'd',
  addFlags: 'f',
  milestoneTag: 'g',
  successText: 't',
  zeroCashText: 'z',
  thinCashText: 'h',
  highDebtText: 'e',
  overheatedText: 'o',
};

const DEBT_REPAY_LONG_TO_SHORT = {
  state: 's',
  market: 'm',
  ctx: 'x',
  maxRepayMan: 'r',
  windfallCashMan: 'w',
  statsDelta: 'd',
  addFlags: 'f',
  removeFlags: 'F',
  milestoneTag: 'g',
  successText: 't',
  lowCashText: 'l',
  noDebtText: 'n',
};

const SAFE_DEFENSE_LONG_TO_SHORT = {
  state: 's',
  market: 'm',
  ctx: 'x',
  setAllocation: 'l',
  statsDelta: 'd',
  addFlags: 'f',
  milestoneTag: 'g',
  calmText: 'c',
  inflationErosionText: 'e',
};

export const PACK_HELPER_IMPORT_ORDER = [
  '__ilSd',
  '__ilSe',
  '__ilSa',
  '__ilFx',
  '__ilCh',
  '__ilEv',
  '__ilRo',
  '__ilCp',
  '__ilCi',
  '__ilDr',
  '__ilDf',
  '__ilBh',
  '__ilRd',
];

const REL_DELTA_LONG_TO_SHORT = {
  father: 'f',
  mother: 'm',
  partner: 'p',
  friend: 'r',
  mentor: 't',
  child: 'c',
};
const REL_DELTA_SHORT_KEYS = new Set(Object.values(REL_DELTA_LONG_TO_SHORT));
const BUY_HOME_KEYS = new Set(['priceMultiplier', 'ltvRatio']);

const EFFECT_SHORT_KEYS = new Set(Object.values(EFFECT_LONG_TO_SHORT));
const EVENT_SHORT_KEYS = new Set(Object.values(EVENT_LONG_TO_SHORT));
const CHOICE_EXTRA_SHORT_KEYS = new Set(Object.values(CHOICE_EXTRA_LONG_TO_SHORT));
const PROB_SHORT_KEYS = new Set(Object.values(PROB_LONG_TO_SHORT));
const INVEST_SHORT_KEYS = new Set(Object.values(INVEST_LONG_TO_SHORT));
const DEBT_REPAY_SHORT_KEYS = new Set(Object.values(DEBT_REPAY_LONG_TO_SHORT));
const SAFE_DEFENSE_SHORT_KEYS = new Set(Object.values(SAFE_DEFENSE_LONG_TO_SHORT));

const COMPACT_HELPER_SPECS = {
  computeCalibratedSuccessProb: {
    map: PROB_LONG_TO_SHORT,
    shortKeys: PROB_SHORT_KEYS,
    helper: '__ilCp',
  },
  resolveContextualInvestEffect: {
    map: INVEST_LONG_TO_SHORT,
    shortKeys: INVEST_SHORT_KEYS,
    helper: '__ilCi',
  },
  resolveDebtRepayEffect: {
    map: DEBT_REPAY_LONG_TO_SHORT,
    shortKeys: DEBT_REPAY_SHORT_KEYS,
    helper: '__ilDr',
  },
  resolveSafeDefenseEffect: {
    map: SAFE_DEFENSE_LONG_TO_SHORT,
    shortKeys: SAFE_DEFENSE_SHORT_KEYS,
    helper: '__ilDf',
  },
};

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

function hasSafeCompactionKeys(entries, longToShort, shortKeySet) {
  for (const e of entries) {
    if (!hasOwn(longToShort, e.key) && shortKeySet.has(e.key)) {
      return false;
    }
  }
  return true;
}

const STATS_AXES = ['career', 'literacy', 'health', 'happiness'];
const STATS_AXES_SET = new Set(STATS_AXES);
const SCHEDULE_KEYS = new Set(['eventId', 'arcId', 'delayYears', 'windowYears']);
const ALLOC_KEYS = ['cashPct', 'krStockPct', 'usStockPct', 'highRiskPct'];
const ALLOC_KEYS_SET = new Set(ALLOC_KEYS);
const EFFECT_PROP_HOLDERS = new Set(['effect', 'preview', 'success', 'failure']);

function getPropertyNameText(nameNode) {
  if (ts.isIdentifier(nameNode) || ts.isStringLiteral(nameNode)) {
    return nameNode.text;
  }
  return null;
}

function getNonZeroNumericLiteralText(expr, sf, code) {
  if (ts.isNumericLiteral(expr)) {
    const val = Number(expr.text);
    return Number.isFinite(val) && val !== 0 ? code.slice(expr.getStart(sf), expr.getEnd()) : null;
  }
  if (
    ts.isPrefixUnaryExpression(expr) &&
    (expr.operator === ts.SyntaxKind.MinusToken || expr.operator === ts.SyntaxKind.PlusToken) &&
    ts.isNumericLiteral(expr.operand)
  ) {
    const val = Number(expr.operand.text);
    return Number.isFinite(val) && val !== 0 ? code.slice(expr.getStart(sf), expr.getEnd()) : null;
  }
  return null;
}

function extractPlainObjectEntries(objNode) {
  const entries = [];
  const seen = new Set();
  for (const prop of objNode.properties) {
    if (ts.isPropertyAssignment(prop)) {
      const key = getPropertyNameText(prop.name);
      if (!key || seen.has(key)) return null;
      seen.add(key);
      entries.push({ key, prop, valueNode: prop.initializer, isShorthand: false });
    } else if (ts.isShorthandPropertyAssignment(prop)) {
      const key = prop.name.text;
      if (seen.has(key)) return null;
      seen.add(key);
      entries.push({ key, prop, valueNode: prop.name, isShorthand: true });
    } else {
      return null;
    }
  }
  return entries;
}

function unwrapParens(node) {
  let cur = node;
  while (cur && ts.isParenthesizedExpression(cur)) {
    cur = cur.expression;
  }
  return cur;
}

function isInsideEffectContext(objNode) {
  let cur = objNode;
  while (cur.parent) {
    const p = cur.parent;
    if (ts.isParenthesizedExpression(p)) {
      cur = p;
      continue;
    }
    if (ts.isConditionalExpression(p) && (p.whenTrue === cur || p.whenFalse === cur)) {
      cur = p;
      continue;
    }
    if (ts.isPropertyAssignment(p) && p.initializer === cur) {
      const propName = getPropertyNameText(p.name);
      return Boolean(propName && EFFECT_PROP_HOLDERS.has(propName));
    }
    if (ts.isArrowFunction(p) && p.body === cur) {
      cur = p;
      continue;
    }
    if (ts.isReturnStatement(p) && p.expression === cur) {
      let fn = p.parent;
      while (fn && !ts.isFunctionLike(fn)) {
        fn = fn.parent;
      }
      if (fn && fn.parent && ts.isPropertyAssignment(fn.parent) && fn.parent.initializer === fn) {
        const propName = getPropertyNameText(fn.parent.name);
        return Boolean(propName && EFFECT_PROP_HOLDERS.has(propName));
      }
      return false;
    }
    return false;
  }
  return false;
}

function isChoiceObjectInChoicesArray(objNode) {
  const parent = objNode.parent;
  if (!parent || !ts.isArrayLiteralExpression(parent)) return false;
  const gp = parent.parent;
  if (!gp || !ts.isPropertyAssignment(gp) || gp.initializer !== parent) return false;
  return getPropertyNameText(gp.name) === 'choices';
}

function isNamedPropertyObject(objNode, expectedPropName) {
  const parent = objNode.parent;
  if (!parent || !ts.isPropertyAssignment(parent) || parent.initializer !== objNode) return false;
  return getPropertyNameText(parent.name) === expectedPropName;
}

/**
 * Stage 2 structural AST compaction for production client builds.
 * Rewrites repetitive LifeEvent/Choice/Effect/statsDelta/scheduleEvent/setAllocation
 * object literals and event helper calls into compact helper calls without changing runtime semantics.
 */
export function compactEventModuleStructureAst(code, filePath) {
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const usedHelpers = new Set();
  let compactedCount = 0;

  const formatPropKey = (key) => (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key) ? key : JSON.stringify(key));

  const emitRawSlice = (node) => code.slice(node.getStart(sf), node.getEnd());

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
      let allNonZeroNum = true;
      for (const e of entries) {
        const numText = getNonZeroNumericLiteralText(e.valueNode, sf, code);
        if (!numText) {
          allNonZeroNum = false;
          break;
        }
        vals[STATS_AXES.indexOf(e.key)] = numText;
      }
      if (allNonZeroNum) {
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
        const ev = emitNode(byKey.get('eventId').valueNode);
        const arc = byKey.has('arcId') ? emitNode(byKey.get('arcId').valueNode) : 'void 0';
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
        const idStr = emitNode(byKey.get('id').valueNode);
        const labelStr = emitNode(byKey.get('label').valueNode);
        const effectStr = emitNode(byKey.get('effect').valueNode);
        const extras = entries.filter((e) => e.key !== 'id' && e.key !== 'label' && e.key !== 'effect');
        if (hasSafeCompactionKeys(extras, CHOICE_EXTRA_LONG_TO_SHORT, CHOICE_EXTRA_SHORT_KEYS)) {
          usedHelpers.add('__ilCh');
          compactedCount += 1;
          if (extras.length === 0) {
            return `__ilCh(${idStr},${labelStr},${effectStr})`;
          }
          const extraStr = extras
            .map((e) => {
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
        const coreArgs = [
          emitNode(idNode),
          emitNode(byKey.get('category').valueNode),
          emitNode(byKey.get('minAge').valueNode),
          emitNode(byKey.get('maxAge').valueNode),
          emitNode(byKey.get('priority').valueNode),
          emitNode(byKey.get('title').valueNode),
          emitNode(byKey.get('description').valueNode),
          emitNode(byKey.get('choices').valueNode),
        ];
        const extras = entries.filter((e) => !coreKeys.has(e.key));
        usedHelpers.add('__ilEv');
        compactedCount += 1;
        if (extras.length === 0) {
          return `__ilEv(${coreArgs.join(',')})`;
        }
        const extraParts = extras.map((e) => {
          const mapped = hasOwn(EVENT_LONG_TO_SHORT, e.key) ? EVENT_LONG_TO_SHORT[e.key] : e.key;
          return `${formatPropKey(mapped)}:${emitNode(e.valueNode)}`;
        });
        return `__ilEv(${coreArgs.join(',')},{${extraParts.join(',')}})`;
      }
      const parts = entries.map((e) => {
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
        mappedCount >= 2 &&
        !keySet.has('choices') &&
        !keySet.has('eventId') &&
        hasSafeCompactionKeys(entries, EFFECT_LONG_TO_SHORT, EFFECT_SHORT_KEYS)
      ) {
        const parts = entries.map((e) => {
          const mapped = hasOwn(EFFECT_LONG_TO_SHORT, e.key) ? EFFECT_LONG_TO_SHORT[e.key] : e.key;
          return `${formatPropKey(mapped)}:${emitNode(e.valueNode)}`;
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
          const evArg = emitNode(byKey.get('eventId').valueNode);
          const chArg = emitNode(byKey.get('choiceId').valueNode);
          const probArg = emitNode(byKey.get('successProb').valueNode);
          const ctxArg = byKey.has('ctx') ? emitNode(byKey.get('ctx').valueNode) : 'void 0';
          const okArg = emitNode(byKey.get('success').valueNode);
          const failArg = emitNode(byKey.get('failure').valueNode);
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
          const parts = entries.map((e) => {
            const mapped = hasOwn(spec.map, e.key) ? spec.map[e.key] : e.key;
            return `${formatPropKey(mapped)}:${emitNode(e.valueNode)}`;
          });
          usedHelpers.add(spec.helper);
          compactedCount += 1;
          return `${spec.helper}({${parts.join(',')}})`;
        }
      }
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
  return {
    code: out,
    usedHelpers,
    compactedCount,
  };
}
