import ts from 'typescript';

export const EFFECT_LONG_TO_SHORT = {
  statsDelta: 's', outcomeText: 'o', cashDeltaMan: 'c', addFlags: 'f', investDepthDelta: 'd',
  milestoneTag: 'm', windfallCashMan: 'w', livingCostDeltaMan: 'l', incomeDeltaMan: 'i',
  scheduleEvent: 'q', rippleLabel: 'r', incomeMultiplier: 'x', highRiskDeltaMan: 'h',
  setAllocation: 'a', setCareer: 'k', setCareerTitle: 't', pensionDeltaMan: 'p', debtDeltaMan: 'b',
  setHousing: 'u', startArcId: 'g', completeArcId: 'j', krStockDeltaMan: 'K', usStockDeltaMan: 'U',
  realEstateDeltaMan: 'R', removeFlags: 'F', addChildhoodHabit: 'H', relationshipDeltas: 'v',
  setRegion: 'e', buyHome: 'y', sellHome: 'V', bioAugmentDelta: 'n', chainNextEventId: 'N',
  incrementScamsDodged: 'D', triggerPassing: 'P', bioMaintenanceDeltaMan: 'B', debtForgiveMan: 'G',
};

export const EVENT_LONG_TO_SHORT = {
  id: 'I', category: 'C', minAge: 'N', maxAge: 'X', priority: 'P', title: 'T', description: 'D',
  choices: 'H', condition: 'K', isScheduledOnly: 'S', onlyOnce: 'O', repeatable: 'R', minYear: 'Y',
  maxYear: 'M', isSpecial: 'Z', depthAffinity: 'A', isCrisisSubStep: 'B', isMortalityCrisis: 'L',
  selectionWeight: 'W',
};

export const CHOICE_EXTRA_LONG_TO_SHORT = {
  depthAffinity: 'd', condition: 'k', minAge: 'a', maxAge: 'x', isSpecial: 's',
};

export const ROLL_OUTCOME_KEYS = new Set([
  'state', 'eventId', 'choiceId', 'successProb', 'ctx', 'preview', 'success', 'failure',
]);

const PROB_LONG_TO_SHORT = {
  baseProb: 'b', state: 's', market: 'm', literacyWeight: 'l', careerWeight: 'c', healthWeight: 'h',
  tiesWeight: 't', creditWeight: 'r', regimeBonus: 'g', minProb: 'n', maxProb: 'x',
};

const INVEST_LONG_TO_SHORT = {
  state: 's', market: 'm', ctx: 'x', targetBucket: 'b', amountMan: 'a', minBufferMan: 'n',
  chaseRisk: 'c', setAllocation: 'l', pensionDeltaMan: 'p', statsDelta: 'd', addFlags: 'f',
  milestoneTag: 'g', successText: 't', zeroCashText: 'z', thinCashText: 'h', highDebtText: 'e',
  overheatedText: 'o',
};

const DEBT_REPAY_LONG_TO_SHORT = {
  state: 's', market: 'm', ctx: 'x', maxRepayMan: 'r', windfallCashMan: 'w', statsDelta: 'd',
  addFlags: 'f', removeFlags: 'F', milestoneTag: 'g', successText: 't', lowCashText: 'l',
  noDebtText: 'n',
};

const SAFE_DEFENSE_LONG_TO_SHORT = {
  state: 's', market: 'm', ctx: 'x', setAllocation: 'l', statsDelta: 'd', addFlags: 'f',
  milestoneTag: 'g', calmText: 'c', inflationErosionText: 'e',
};

export const PACK_HELPER_IMPORT_ORDER = [
  '__ilSd', '__ilSe', '__ilSa', '__ilFx', '__ilCh', '__ilCk', '__ilCn', '__ilCf', '__ilEv', '__ilRo',
  '__ilRk', '__ilCp', '__ilCi', '__ilDr', '__ilDf', '__ilBh', '__ilRd', '__ilF', '__ilM', '__ilFo',
  '__ilUse', '__ilN', '__ilK', '__ilY', '__ilA', '__ilD',
];

export const EVENT_CAT_TO_CODE = { youth: 0, career: 1, market: 2, life: 3, everyday: 4 };
export const DEPTH_AFFINITY_TO_CODE = { everyday: 0, practical: 1, deep: 2 };
export const REL_DELTA_LONG_TO_SHORT = {
  father: 'f', mother: 'm', partner: 'p', friend: 'r', mentor: 't', child: 'c',
};
export const REL_DELTA_SHORT_KEYS = new Set(Object.values(REL_DELTA_LONG_TO_SHORT));
export const BUY_HOME_KEYS = new Set(['priceMultiplier', 'ltvRatio']);

export const EFFECT_SHORT_KEYS = new Set(Object.values(EFFECT_LONG_TO_SHORT));
export const EVENT_SHORT_KEYS = new Set([...Object.values(EVENT_LONG_TO_SHORT), 'e']);
export const CHOICE_EXTRA_SHORT_KEYS = new Set([...Object.values(CHOICE_EXTRA_LONG_TO_SHORT), 'E']);

const PROB_SHORT_KEYS = new Set(Object.values(PROB_LONG_TO_SHORT));
const INVEST_SHORT_KEYS = new Set(Object.values(INVEST_LONG_TO_SHORT));
const DEBT_REPAY_SHORT_KEYS = new Set(Object.values(DEBT_REPAY_LONG_TO_SHORT));
const SAFE_DEFENSE_SHORT_KEYS = new Set(Object.values(SAFE_DEFENSE_LONG_TO_SHORT));

export const COMPACT_HELPER_SPECS = {
  computeCalibratedSuccessProb: {
    map: PROB_LONG_TO_SHORT,
    shortKeys: PROB_SHORT_KEYS,
    helper: '__ilCp',
    posKeys: ['state', 'market'],
  },
  resolveContextualInvestEffect: {
    map: INVEST_LONG_TO_SHORT,
    shortKeys: INVEST_SHORT_KEYS,
    helper: '__ilCi',
    posKeys: ['state', 'market', 'ctx'],
  },
  resolveDebtRepayEffect: {
    map: DEBT_REPAY_LONG_TO_SHORT,
    shortKeys: DEBT_REPAY_SHORT_KEYS,
    helper: '__ilDr',
    posKeys: ['state', 'market', 'ctx'],
  },
  resolveSafeDefenseEffect: {
    map: SAFE_DEFENSE_LONG_TO_SHORT,
    shortKeys: SAFE_DEFENSE_SHORT_KEYS,
    helper: '__ilDf',
    posKeys: ['state', 'market', 'ctx'],
  },
};

export const STATS_AXES = ['career', 'literacy', 'health', 'happiness'];
export const STATS_AXES_SET = new Set(STATS_AXES);
export const SCHEDULE_KEYS = new Set(['eventId', 'arcId', 'delayYears', 'windowYears']);
export const ALLOC_KEYS = ['cashPct', 'krStockPct', 'usStockPct', 'highRiskPct'];
export const ALLOC_KEYS_SET = new Set(ALLOC_KEYS);
const EFFECT_PROP_HOLDERS = new Set(['effect', 'preview', 'success', 'failure']);
export const EFFECT_STR_INDEX_KEYS = new Set([
  'setCareer',
  'setRegion',
  'setHousing',
  'startArcId',
  'completeArcId',
  'chainNextEventId',
  'triggerPassing',
]);
export const HELPER_STR_INDEX_KEYS = new Set(['targetBucket']);
export const FLAG_ARR_KEYS = new Set(['addFlags', 'removeFlags']);

export function unwrapSdCallToArray(valStr) {
  if (typeof valStr !== 'string') return '';
  return valStr.startsWith('__ilSd(') && valStr.endsWith(')') ? `[${valStr.slice(7, -1)}]` : valStr;
}

export function matchForceOutcomeBinary(node, emitNode) {
  if (!ts.isBinaryExpression(node) || node.operatorToken.kind !== ts.SyntaxKind.BarBarToken) return null;
  const left = unwrapParens(node.left);
  const right = unwrapParens(node.right);
  const matchForceCmp = (expr, opKind) => {
    if (!ts.isBinaryExpression(expr) || expr.operatorToken.kind !== opKind) return null;
    const lhs = unwrapParens(expr.left);
    const rhs = unwrapParens(expr.right);
    if (
      ts.isPropertyAccessExpression(lhs) &&
      lhs.questionDotToken &&
      ts.isIdentifier(lhs.expression) &&
      lhs.name.text === 'forceOutcome' &&
      ts.isStringLiteral(rhs) &&
      (rhs.text === 'success' || rhs.text === 'failure')
    ) {
      return { ctxIdent: lhs.expression.text, target: rhs.text };
    }
    return null;
  };
  const mLeft = matchForceCmp(left, ts.SyntaxKind.EqualsEqualsEqualsToken);
  if (!mLeft || !ts.isBinaryExpression(right) || right.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken) {
    return null;
  }
  const terms = [];
  const collectAnd = (expr) => {
    const u = unwrapParens(expr);
    if (ts.isBinaryExpression(u) && u.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      collectAnd(u.left);
      collectAnd(u.right);
    } else {
      terms.push(u);
    }
  };
  collectAnd(right);
  const mFirst = terms.length >= 2 ? matchForceCmp(terms[0], ts.SyntaxKind.ExclamationEqualsEqualsToken) : null;
  if (!mFirst || mFirst.ctxIdent !== mLeft.ctxIdent || mFirst.target === mLeft.target) return null;
  const condText = terms
    .slice(1)
    .map((t) => {
      const s = emitNode(t);
      return ts.isBinaryExpression(t) &&
        (t.operatorToken.kind === ts.SyntaxKind.BarBarToken || t.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
        ? `(${s})`
        : s;
    })
    .join('&&');
  return mLeft.target === 'success'
    ? `__ilFo(${mLeft.ctxIdent},${condText})`
    : `__ilFo(${mLeft.ctxIdent},${condText},1)`;
}

export const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

export function hasSafeCompactionKeys(entries, longToShort, shortKeySet) {
  if (!Array.isArray(entries)) return false;
  for (const e of entries) {
    if (!hasOwn(longToShort, e.key) && shortKeySet.has(e.key)) {
      return false;
    }
  }
  return true;
}

export function getPropertyNameText(nameNode) {
  if (ts.isIdentifier(nameNode) || ts.isStringLiteral(nameNode)) {
    return nameNode.text;
  }
  return null;
}

export function getNumericLiteralArgText(expr, sf, code) {
  if (ts.isNumericLiteral(expr)) {
    const val = Number(expr.text);
    if (!Number.isFinite(val)) return null;
    return val === 0 ? '""' : code.slice(expr.getStart(sf), expr.getEnd());
  }
  if (
    ts.isPrefixUnaryExpression(expr) &&
    (expr.operator === ts.SyntaxKind.MinusToken || expr.operator === ts.SyntaxKind.PlusToken) &&
    ts.isNumericLiteral(expr.operand)
  ) {
    const val = Number(expr.operand.text);
    if (!Number.isFinite(val)) return null;
    return val === 0 ? '""' : code.slice(expr.getStart(sf), expr.getEnd());
  }
  return null;
}

export function getNonZeroNumericLiteralText(expr, sf, code) {
  const res = getNumericLiteralArgText(expr, sf, code);
  return res && res !== '""' ? res : null;
}

export function extractPlainObjectEntries(objNode) {
  if (!objNode || !Array.isArray(objNode.properties)) return null;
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

export function unwrapParens(node) {
  let cur = node;
  while (cur && ts.isParenthesizedExpression(cur)) {
    cur = cur.expression;
  }
  return cur;
}

export function isInsideEffectContext(objNode) {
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
    if (
      ts.isCallExpression(p) &&
      ts.isIdentifier(p.expression) &&
      p.expression.text === 'hubRes' &&
      p.arguments[3] === cur
    ) {
      return true;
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

export function isChoiceObjectInChoicesArray(objNode) {
  const parent = objNode.parent;
  if (!parent || !ts.isArrayLiteralExpression(parent)) return false;
  const gp = parent.parent;
  if (!gp || !ts.isPropertyAssignment(gp) || gp.initializer !== parent) return false;
  return getPropertyNameText(gp.name) === 'choices';
}

export function isNamedPropertyObject(objNode, expectedPropName) {
  let cur = objNode;
  while (cur.parent) {
    const p = cur.parent;
    if (ts.isParenthesizedExpression(p) || (ts.isConditionalExpression(p) && (p.whenTrue === cur || p.whenFalse === cur))) {
      cur = p;
      continue;
    }
    if (ts.isPropertyAssignment(p) && p.initializer === cur) {
      return getPropertyNameText(p.name) === expectedPropName;
    }
    return false;
  }
  return false;
}
