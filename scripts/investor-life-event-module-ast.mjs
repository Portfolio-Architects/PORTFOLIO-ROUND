import ts from 'typescript';
import {
  compactCursorChoicesAst,
  compactEventModuleStructureAst,
  PACK_HELPER_IMPORT_ORDER,
} from './investor-life-event-compact-ast.mjs';
import {
  applySequentialCursorsAst,
  compactEagerEventIdsAst,
} from './investor-life-event-cursor-ast.mjs';

export const EVENT_STRINGS_VIRTUAL_ID = '\0il-event-strings';

export const STRIPPED_EVENT_METADATA_PROPS = new Set(['detail', 'unlockLabel']);

export const EXTRACTABLE_EVENT_PROSE_PROPS = new Set([
  'title',
  'description',
  'label',
  'outcomeText',
  'successText',
  'calmText',
  'inflationErosionText',
  'noDebtText',
  'lowCashText',
  'thinCashText',
  'zeroCashText',
  'highDebtText',
  'overheatedText',
  'rippleLabel',
  'milestoneTag',
  'setCareerTitle',
  'addChildhoodHabit',
]);

export const MIN_EXTRACTED_PROSE_LENGTH = 6;
export const MIN_CONDITIONAL_EXTRACTED_PROSE_LENGTH = 11;

function getPropertyNameText(nameNode) {
  if (ts.isIdentifier(nameNode) || ts.isStringLiteral(nameNode)) {
    return nameNode.text;
  }
  return null;
}

function getPlainStringLiteralText(expr) {
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return expr.text;
  }
  return null;
}

function findPropertyRemovalEnd(code, sf, node) {
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    true,
    sf.languageVariant,
    code,
  );
  scanner.setTextPos(node.getEnd());
  if (scanner.scan() === ts.SyntaxKind.CommaToken) {
    return scanner.getTextPos();
  }
  return node.getEnd();
}

/**
 * Collects AST replacement edits for a single Investor-Life event module:
 * 1) Strips unused choice `detail` and `unlockLabel` metadata properties.
 * 2) Extracts long plain narrative prose string literals into a shared lookup table
 *    and replaces them with `__ilText(index)` calls.
 * 3) When `compactStructure: true` (production client builds), compacts repetitive
 *    event/choice/effect/statsDelta/scheduleEvent/setAllocation object shapes.
 */
export function transformEventModuleAst(code, filePath, options = {}) {
  if (typeof code !== 'string' || typeof filePath !== 'string') {
    return {
      code: typeof code === 'string' ? code : '',
      changed: false,
      strippedCount: 0,
      extractedCount: 0,
      compactedCount: 0,
      hoistedFnCount: 0,
      eagerCursorCount: 0,
    };
  }
  const safeOptions = options && typeof options === 'object' ? options : {};
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const indexByText = safeOptions.indexByText ?? null;
  const table = safeOptions.table ?? null;
  const extractProse = safeOptions.extractProse ?? Boolean(indexByText || table);
  const compactStructure = Boolean(safeOptions.compactStructure);
  const minConditionalProseLength =
    typeof safeOptions.minConditionalProseLength === 'number' &&
    Number.isFinite(safeOptions.minConditionalProseLength) &&
    safeOptions.minConditionalProseLength >= 0
      ? safeOptions.minConditionalProseLength
      : MIN_CONDITIONAL_EXTRACTED_PROSE_LENGTH;

  const edits = [];
  let strippedCount = 0;
  let extractedCount = 0;

  const registerTextIndex = (literalText) => {
    let idx;
    if (indexByText && indexByText.has(literalText)) {
      idx = indexByText.get(literalText);
    } else if (table && indexByText) {
      idx = table.length;
      table.push(literalText);
      indexByText.set(literalText, idx);
    } else if (table) {
      idx = table.length;
      table.push(literalText);
    }
    return idx;
  };

  const registerProseEdit = (literalNode, literalText) => {
    const idx = registerTextIndex(literalText);
    if (typeof idx === 'number') {
      edits.push({
        start: literalNode.getStart(sf),
        end: literalNode.getEnd(),
        replacement: `__ilText(${idx})`,
      });
      extractedCount += 1;
    }
  };

  const isExtractableEventTemplateSeg = (segText) =>
    typeof segText === 'string' &&
    segText.length >= 12 &&
    !segText.includes('\n') &&
    !segText.includes('\r') &&
    (segText.match(/[\uac00-\ud7a3]/g)?.length ?? 0) >= 3;

  const visitTemplateProseExpr = (tplNode) => {
    if (!compactStructure || ts.isTaggedTemplateExpression(tplNode.parent)) return;
    if (isExtractableEventTemplateSeg(tplNode.head.text)) {
      const idx = registerTextIndex(tplNode.head.text);
      if (typeof idx === 'number') {
        edits.push({
          start: tplNode.head.getStart(sf) + 1,
          end: tplNode.head.getEnd() - 2,
          replacement: `\${__ilText(${idx})}`,
        });
        extractedCount += 1;
      }
    }
    for (const span of tplNode.templateSpans) {
      visitConditionalProseExpr(span.expression);
      const lit = span.literal;
      if (isExtractableEventTemplateSeg(lit.text)) {
        const idx = registerTextIndex(lit.text);
        if (typeof idx === 'number') {
          const tailTrim = ts.isTemplateTail(lit) ? 1 : 2;
          edits.push({
            start: lit.getStart(sf) + 1,
            end: lit.getEnd() - tailTrim,
            replacement: `\${__ilText(${idx})}`,
          });
          extractedCount += 1;
        }
      }
    }
  };

  const visitConditionalProseExpr = (expr) => {
    const literalText = getPlainStringLiteralText(expr);
    if (literalText !== null) {
      if (literalText.length >= minConditionalProseLength) {
        registerProseEdit(expr, literalText);
      }
      return;
    }
    if (ts.isTemplateExpression(expr)) {
      visitTemplateProseExpr(expr);
      return;
    }
    if (ts.isParenthesizedExpression(expr)) {
      visitConditionalProseExpr(expr.expression);
      return;
    }
    if (ts.isConditionalExpression(expr)) {
      visitConditionalProseExpr(expr.whenTrue);
      visitConditionalProseExpr(expr.whenFalse);
      return;
    }
    if (ts.isArrowFunction(expr) && !ts.isBlock(expr.body)) {
      visitConditionalProseExpr(expr.body);
    }
  };

  const visit = (node) => {
    if (
      extractProse &&
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      (node.expression.text === 'makeOpeningDescription' || node.expression.text === 'zeroCashOr')
    ) {
      const startIdx = node.expression.text === 'zeroCashOr' ? 1 : 0;
      for (let i = startIdx; i < node.arguments.length; i += 1) {
        const arg = node.arguments[i];
        const argText = getPlainStringLiteralText(arg);
        if (argText !== null && argText.length >= MIN_EXTRACTED_PROSE_LENGTH) {
          registerProseEdit(arg, argText);
        } else if (
          argText === null &&
          (ts.isTemplateExpression(arg) ||
            ts.isConditionalExpression(arg) ||
            ts.isParenthesizedExpression(arg) ||
            (ts.isArrowFunction(arg) && !ts.isBlock(arg.body)))
        ) {
          visitConditionalProseExpr(arg);
        }
      }
      return;
    }

    if (
      ts.isPropertyAssignment(node) &&
      node.parent &&
      ts.isObjectLiteralExpression(node.parent)
    ) {
      const propName = getPropertyNameText(node.name);
      // Skip extracting prose inside `preview` of `rollDeterministicOutcome` (omitted in client builds)
      if (
        propName === 'preview' &&
        node.parent.parent &&
        ts.isCallExpression(node.parent.parent) &&
        ts.isIdentifier(node.parent.parent.expression) &&
        node.parent.parent.expression.text === 'rollDeterministicOutcome'
      ) {
        return;
      }
      const literalText = getPlainStringLiteralText(node.initializer);

      if (propName && literalText !== null) {
        if (STRIPPED_EVENT_METADATA_PROPS.has(propName)) {
          const end = findPropertyRemovalEnd(code, sf, node);
          edits.push({ start: node.getStart(sf), end, replacement: '' });
          strippedCount += 1;
          return;
        }

        if (
          extractProse &&
          EXTRACTABLE_EVENT_PROSE_PROPS.has(propName) &&
          literalText.length >= MIN_EXTRACTED_PROSE_LENGTH
        ) {
          registerProseEdit(node.initializer, literalText);
          return;
        }
      } else if (
        propName &&
        extractProse &&
        EXTRACTABLE_EVENT_PROSE_PROPS.has(propName) &&
        (ts.isTemplateExpression(node.initializer) ||
          ts.isConditionalExpression(node.initializer) ||
          ts.isParenthesizedExpression(node.initializer) ||
          (ts.isArrowFunction(node.initializer) && !ts.isBlock(node.initializer.body)))
      ) {
        visitConditionalProseExpr(node.initializer);
        return;
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);

  let next = code;
  if (edits.length > 0) {
    edits.sort((a, b) => b.start - a.start || b.end - a.end);
    for (const edit of edits) {
      next = next.slice(0, edit.start) + edit.replacement + next.slice(edit.end);
    }
  }

  const cursorRange =
    safeOptions.cursorRange &&
    Number.isInteger(safeOptions.cursorRange.start) &&
    Number.isInteger(safeOptions.cursorRange.end) &&
    safeOptions.cursorRange.start >= 0 &&
    safeOptions.cursorRange.end > safeOptions.cursorRange.start
      ? safeOptions.cursorRange
      : null;
  const hasActiveCursor = Boolean(cursorRange && extractedCount > 0);
  const sharedStringsMap = safeOptions.sharedStringsMap ?? null;
  const sharedStringsImport = safeOptions.sharedStringsImport ?? EVENT_STRINGS_VIRTUAL_ID;
  const packHelpers = new Set();
  let compactedCount = 0;
  let usedSharedStrings = false;
  if (compactStructure) {
    const compacted = compactEventModuleStructureAst(next, filePath, {
      hoistSharedStrings: hasActiveCursor,
      sharedStringsMap,
      numericSharedStrings: Boolean(hasActiveCursor && sharedStringsMap),
      eventWeightOverrides: safeOptions.eventWeightOverrides ?? null,
      foldedWeightIds: safeOptions.foldedWeightIds ?? null,
    });
    next = compacted.code;
    compactedCount = compacted.compactedCount;
    usedSharedStrings = Boolean(compacted.usedSharedStrings);
    for (const h of compacted.usedHelpers) {
      packHelpers.add(h);
    }
  }

  let usesCursorNext = false;
  let usesCursorTake = false;
  let usesDirectText = extractedCount > 0;
  let hoistedFnCount = 0;
  let eagerCursorCount = 0;
  let usedIdCursor = false;
  const idRange =
    safeOptions.idRange &&
    Number.isInteger(safeOptions.idRange.start) &&
    Number.isInteger(safeOptions.idRange.end) &&
    safeOptions.idRange.start >= 0 &&
    safeOptions.idRange.end > safeOptions.idRange.start
      ? safeOptions.idRange
      : null;
  const expectedEventIds = Array.isArray(safeOptions.expectedEventIds)
    ? safeOptions.expectedEventIds
    : null;

  if (cursorRange && extractedCount > 0) {
    const cursorRes = applySequentialCursorsAst(next, filePath, cursorRange);
    next = cursorRes.code;
    usesCursorNext = cursorRes.usesCursorNext;
    usesCursorTake = cursorRes.usesCursorTake;
    usesDirectText = cursorRes.usesDirectText;
    hoistedFnCount = cursorRes.hoistedFnCount;
    eagerCursorCount = cursorRes.eagerCursorCount;
    if (compactStructure && usesCursorNext) {
      const choiceCompacted = compactCursorChoicesAst(next, filePath);
      if (choiceCompacted.changed) {
        next = choiceCompacted.code;
        for (const h of choiceCompacted.addedHelpers) packHelpers.add(h);
        if (!/\b__ilCh\(/.test(next)) packHelpers.delete('__ilCh');
        if (!/\b__ilFx\(/.test(next)) packHelpers.delete('__ilFx');
        if (!/\b__ilRo\(/.test(next)) packHelpers.delete('__ilRo');
      }
      if (!/\b__ilSd\(/.test(next)) packHelpers.delete('__ilSd');
      if (idRange && idRange.end > idRange.start) {
        const idRes = compactEagerEventIdsAst(next, filePath);
        if (idRes.changed) {
          const expectedLen = idRange.end - idRange.start;
          if (idRes.ids.length !== expectedLen) {
            throw new Error(
              `investor-life-event-copy-externalize: eager ID count mismatch in ${filePath} (expected ${expectedLen}, got ${idRes.ids.length})`,
            );
          }
          if (expectedEventIds) {
            for (let i = 0; i < expectedLen; i += 1) {
              if (idRes.ids[i] !== expectedEventIds[idRange.start + i]) {
                throw new Error(
                  `investor-life-event-copy-externalize: eager ID order mismatch in ${filePath} at #${i} (expected "${expectedEventIds[idRange.start + i]}", got "${idRes.ids[i]}")`,
                );
              }
            }
          }
          next = idRes.code;
          usedIdCursor = true;
        }
      }
    }
  }

  const usesCursor = usesCursorNext || usesCursorTake;
  const importLines = [];
  const runtimeImports = [];
  if (usesDirectText) runtimeImports.push('__ilText');
  if (usesCursor) runtimeImports.push('__ilCursor');
  if (runtimeImports.length > 0) {
    importLines.push(`import { ${runtimeImports.join(', ')} } from './event-copy-runtime.js';`);
  }
  if (usesCursor) {
    packHelpers.add('__ilUse');
    if (/\b__ilN\(/.test(next)) packHelpers.add('__ilN');
    if (/\b__ilK\(/.test(next)) packHelpers.add('__ilK');
  }
  if (packHelpers.size > 0) {
    const ordered = PACK_HELPER_IMPORT_ORDER.filter((name) => packHelpers.has(name));
    importLines.push(`import { ${ordered.join(', ')} } from './event-pack-helpers.js';`);
  }
  const virtualImports = [];
  if (usedSharedStrings) virtualImports.push('__ilS');
  if (usedIdCursor) virtualImports.push('__ilI');
  if (virtualImports.length > 0) {
    importLines.push(`import { ${virtualImports.join(', ')} } from ${JSON.stringify(sharedStringsImport)};`);
  }
  const preambleLines = [...importLines];
  if (usesCursor) {
    const strArg = usedSharedStrings ? ',__ilS' : '';
    preambleLines.push(
      usedIdCursor
        ? `__ilUse(__ilCursor(${cursorRange.start}),__ilI,${idRange.start}${strArg});`
        : usedSharedStrings
          ? `__ilUse(__ilCursor(${cursorRange.start}),0,0,__ilS);`
          : `__ilUse(__ilCursor(${cursorRange.start}));`,
    );
  }
  if (preambleLines.length > 0) {
    next = `${preambleLines.join('\n')}\n${next}`;
  }

  return {
    code: next,
    changed: next !== code,
    strippedCount,
    extractedCount,
    compactedCount,
    hoistedFnCount,
    eagerCursorCount,
  };
}
