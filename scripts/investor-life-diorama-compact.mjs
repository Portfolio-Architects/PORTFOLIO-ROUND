import ts from 'typescript';

export const DIORAMA_PALETTE_COMPACT_FILE_RE =
  /\/lib\/investor-life\/diorama-(?!types\.ts$|album\.ts$)[^/]+\.ts$/;

export const DIORAMA_SHARED_STRINGS_FILE_RE =
  /\/lib\/investor-life\/diorama-(?:character-poses|crowd-svg|habit-props-svg|svg-builder|room-props-svg|country-themes|stage-locations|fx-svg|venues-edu-lab|venues-finance|venues-life-future|venues-social|sky-lighting|venues-shared|venues-work|venues-life)\.ts$/;

export const DIORAMA_STRINGS_VIRTUAL_ID = '\0il-diorama-strings';

export const DIORAMA_PRIMITIVES_FILE_RE = /\/lib\/investor-life\/diorama-svg-primitives\.ts$/;

const SHARED_DIORAMA_STR_RE = /^[a-z][a-z0-9_]{3,28}$/;

function isEligibleDioramaSharedString(node) {
  if (!ts.isStringLiteral(node) || !SHARED_DIORAMA_STR_RE.test(node.text)) return false;
  const parent = node.parent;
  if (!parent) return false;
  if (
    ts.isImportDeclaration(parent) ||
    ts.isExportDeclaration(parent) ||
    ts.isExternalModuleReference(parent) ||
    ts.isLiteralTypeNode(parent) ||
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    (ts.isCallExpression(parent) &&
      ts.isIdentifier(parent.expression) &&
      Object.prototype.hasOwnProperty.call(SVG_FILL_ARG_IDX, parent.expression.text) &&
      parent.arguments[SVG_FILL_ARG_IDX[parent.expression.text]] === node &&
      node.text === 'none')
  ) {
    return false;
  }
  return true;
}

export function collectEligibleDioramaStrings(code, filePath, countsMap) {
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const visit = (node) => {
    if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      return;
    }
    if (isEligibleDioramaSharedString(node)) {
      countsMap.set(node.text, (countsMap.get(node.text) ?? 0) + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

const SVG_PATH_D_RE = /^M [0-9eE.+\-, MLCQTSHVZmlcqtshvz]+$/;
const SVG_PATH_TPL_SEG_RE = /^[0-9eE.+\-, MLCQTSHVZAmlcqtshvza]*$/;

export function compactSvgPathWhitespace(d) {
  return d
    .replace(/\s*([MLCQTSHVZmlcqtshvz])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/ -/g, '-')
    .trim();
}

function compactSvgTemplateSegment(seg, isHead, isTail) {
  let s = seg
    .replace(/\s*([MLCQTSHVZmlcqtshvz])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/ -/g, '-');
  if (isHead) s = s.trimStart();
  if (isTail) s = s.trimEnd();
  return s;
}

export const DIORAMA_PALETTE_KEYS = [
  'ink',
  'faceInk',
  'inkSoft',
  'wall',
  'wallAlt',
  'floor',
  'floorLine',
  'rug',
  'skyClear',
  'skySunset',
  'skyStorm',
  'skyBio',
  'skyNight',
  'skylineFar',
  'skylineNear',
  'skin',
  'hairDark',
  'hairJet',
  'hairChestnut',
  'hairAsh',
  'hairMid',
  'hairSilver',
  'hairBio',
  'coral',
  'coralSoft',
  'sage',
  'sageSoft',
  'slate',
  'slateSoft',
  'ochre',
  'ochreSoft',
  'lamp',
  'paperWhite',
  'cardSurface',
  'windowFrame',
];

const SHORT_CODES = 'abcdefghijklmnopqrstuvwxyzABCDEFGHI';

export const DIORAMA_PALETTE_KEY_TO_SHORT = Object.fromEntries(
  DIORAMA_PALETTE_KEYS.map((k, i) => [k, SHORT_CODES[i]]),
);

const PALETTE_CSS_OVERRIDES = { paperWhite: 'paper' };

const PALETTE_CSS_NAMES_CSV = DIORAMA_PALETTE_KEYS.map(
  (k) => PALETTE_CSS_OVERRIDES[k] ?? k.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`),
).join(',');

const PALETTE_IDENTIFIERS = new Set(['p', 'palette']);
const SVG_FILL_ARG_IDX = { P: 1, svgPath: 1, R: 4, svgRect: 4, C: 3, svgCirc: 3, E: 4, svgEll: 4 };

/**
 * Lossless production-client AST compaction for internal DioramaPalette property keys.
 * Maps the 32 long semantic token names (cardSurface, windowFrame, ochreSoft, ...)
 * to consistent 1-char keys across all diorama-* modules so gzip compresses uniformly
 * without harming TypeScript readability or touching SSR/Vitest/dev builds.
 */
export function compactDioramaPaletteAst(code, filePath, options = {}) {
  const clean = filePath.replace(/\\/g, '/');
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const edits = [];
  const sharedStringsMap = options.sharedStringsMap ?? null;
  let usedSharedStrings = false;

  if (DIORAMA_PRIMITIVES_FILE_RE.test(clean)) {
    // 1. Compact property keys inside DIORAMA_LIGHT_PALETTE object literal & verify 1:1 key order with DIORAMA_PALETTE_KEYS
    // 2. Replace DIORAMA_CSS_PALETTE initializer so CSS var names stay derived from original semantic names
    let foundLightKeys = null;
    for (const stmt of sf.statements) {
      if (!ts.isVariableStatement(stmt)) continue;
      for (const decl of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name) || !decl.initializer) continue;
        if (decl.name.text === 'DIORAMA_LIGHT_PALETTE' && ts.isObjectLiteralExpression(decl.initializer)) {
          foundLightKeys = [];
          for (const prop of decl.initializer.properties) {
            if (!ts.isPropertyAssignment(prop) || !ts.isIdentifier(prop.name)) {
              throw new Error(
                `compactDioramaPaletteAst: unsupported property inside DIORAMA_LIGHT_PALETTE in ${filePath}`,
              );
            }
            const keyName = prop.name.text;
            foundLightKeys.push(keyName);
            const mapped = DIORAMA_PALETTE_KEY_TO_SHORT[keyName];
            if (!mapped) {
              throw new Error(
                `compactDioramaPaletteAst: unmapped DioramaPalette key "${keyName}" in ${filePath}`,
              );
            }
            edits.push({
              start: prop.name.getStart(sf),
              end: prop.name.getEnd(),
              replacement: mapped,
            });
          }
        } else if (decl.name.text === 'DIORAMA_CSS_PALETTE') {
          edits.push({
            start: decl.initializer.getStart(sf),
            end: decl.initializer.getEnd(),
            replacement: `((n: string[]) => Object.fromEntries(Object.entries(DIORAMA_LIGHT_PALETTE).map(([k, v], i) => [k, \`var(--il-dio-\${n[i]}, \${v})\`])))(${JSON.stringify(PALETTE_CSS_NAMES_CSV)}.split(',')) as unknown as Readonly<DioramaPalette>`,
          });
        }
      }
    }
    if (
      !foundLightKeys ||
      foundLightKeys.length !== DIORAMA_PALETTE_KEYS.length ||
      foundLightKeys.some((k, i) => k !== DIORAMA_PALETTE_KEYS[i])
    ) {
      throw new Error(
        `compactDioramaPaletteAst: DIORAMA_LIGHT_PALETTE keys drifted from DIORAMA_PALETTE_KEYS in ${filePath}`,
      );
    }
  } else {
    // 1. Replace p.<paletteKey> and palette.<paletteKey> property accesses across diorama-* modules
    // 2. Fail fast on computed p[key], destructuring { ... } = p, or unmapped palette property accesses
    // 3. Compact static SVG path d="M ..." whitespace around command letters (W3C SVG lossless)
    const visit = (node) => {
      if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
        return;
      }
      if (
        ts.isElementAccessExpression(node) &&
        ts.isIdentifier(node.expression) &&
        PALETTE_IDENTIFIERS.has(node.expression.text)
      ) {
        throw new Error(
          `compactDioramaPaletteAst: computed palette access "${code.slice(node.getStart(sf), node.getEnd())}" is unsupported in ${filePath}`,
        );
      }
      if (
        ts.isVariableDeclaration(node) &&
        ts.isObjectBindingPattern(node.name) &&
        node.initializer &&
        ts.isIdentifier(node.initializer) &&
        PALETTE_IDENTIFIERS.has(node.initializer.text)
      ) {
        throw new Error(
          `compactDioramaPaletteAst: destructuring palette "${node.initializer.text}" is unsupported in ${filePath}`,
        );
      }
      if (
        ts.isPropertyAccessExpression(node) &&
        ts.isIdentifier(node.expression) &&
        PALETTE_IDENTIFIERS.has(node.expression.text)
      ) {
        const mapped = DIORAMA_PALETTE_KEY_TO_SHORT[node.name.text];
        if (!mapped) {
          throw new Error(
            `compactDioramaPaletteAst: unmapped palette property "${node.expression.text}.${node.name.text}" in ${filePath}`,
          );
        }
        edits.push({
          start: node.name.getStart(sf),
          end: node.name.getEnd(),
          replacement: mapped,
        });
      } else if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        Object.prototype.hasOwnProperty.call(SVG_FILL_ARG_IDX, node.expression.text)
      ) {
        const fillIdx = SVG_FILL_ARG_IDX[node.expression.text];
        const fillArg = node.arguments[fillIdx];
        if (fillArg && ts.isStringLiteral(fillArg) && fillArg.text === 'none') {
          edits.push({
            start: fillArg.getStart(sf),
            end: fillArg.getEnd(),
            replacement: '0',
          });
        }
      } else if (
        ts.isStringLiteral(node) &&
        SVG_PATH_D_RE.test(node.text) &&
        node.parent &&
        !ts.isImportDeclaration(node.parent) &&
        !ts.isExportDeclaration(node.parent) &&
        !ts.isLiteralTypeNode(node.parent)
      ) {
        const compacted = compactSvgPathWhitespace(node.text);
        if (compacted.length < node.text.length) {
          edits.push({
            start: node.getStart(sf),
            end: node.getEnd(),
            replacement: JSON.stringify(compacted),
          });
        }
      } else if (
        ts.isTemplateExpression(node) &&
        !ts.isTaggedTemplateExpression(node.parent) &&
        node.head.text.startsWith('M ') &&
        SVG_PATH_TPL_SEG_RE.test(node.head.text) &&
        node.templateSpans.every((sp) => SVG_PATH_TPL_SEG_RE.test(sp.literal.text))
      ) {
        const headComp = compactSvgTemplateSegment(node.head.text, true, false);
        if (headComp !== node.head.text) {
          edits.push({
            start: node.head.getStart(sf) + 1,
            end: node.head.getEnd() - 2,
            replacement: headComp,
          });
        }
        for (const sp of node.templateSpans) {
          const isTail = ts.isTemplateTail(sp.literal);
          const segComp = compactSvgTemplateSegment(sp.literal.text, false, isTail);
          if (segComp !== sp.literal.text) {
            edits.push({
              start: sp.literal.getStart(sf) + 1,
              end: sp.literal.getEnd() - (isTail ? 1 : 2),
              replacement: segComp,
            });
          }
        }
      } else if (
        sharedStringsMap &&
        isEligibleDioramaSharedString(node) &&
        sharedStringsMap.has(node.text)
      ) {
        usedSharedStrings = true;
        edits.push({
          start: node.getStart(sf),
          end: node.getEnd(),
          replacement: `__ilDs[${sharedStringsMap.get(node.text)}]`,
        });
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }

  if (edits.length === 0) return { code, changed: false, count: 0 };
  edits.sort((a, b) => b.start - a.start);
  let next = code;
  for (const e of edits) {
    next = next.slice(0, e.start) + e.replacement + next.slice(e.end);
  }
  if (usedSharedStrings) {
    next = `import { __ilDs } from '${DIORAMA_STRINGS_VIRTUAL_ID}';\n${next}`;
  }
  return { code: next, changed: next !== code, count: edits.length };
}
