import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {
  compactEventModuleStructureAst,
  PACK_HELPER_IMPORT_ORDER,
} from './investor-life-event-compact-ast.mjs';
import {
  applySequentialCursorsAst,
  discoverPlayRuntimeProseFiles,
  INVESTOR_LIFE_PLAY_PROSE_FILE_RE,
  scanSequentialTextSites,
  transformPlayRuntimeProseAst,
} from './investor-life-event-cursor-ast.mjs';

export { INVESTOR_LIFE_PLAY_PROSE_FILE_RE, transformPlayRuntimeProseAst };

export const INVESTOR_LIFE_EVENT_FILE_RE =
  /\/lib\/investor-life\/(?:events-|opening-events-)[^/]+\.ts$/;

export const EVENT_COPY_RUNTIME_FILE_RE = /\/lib\/investor-life\/event-copy-runtime\.ts$/;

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
  'addChildhoodHabit',
]);

export const MIN_EXTRACTED_PROSE_LENGTH = 12;
export const MIN_CONDITIONAL_EXTRACTED_PROSE_LENGTH = 16;
const MAX_UTF2_CODEBOOK_SLOTS = 384;

/**
 * Lossless UTF-8 Hangul codebook encoder for externalized Korean narrative JSON.
 * Maps the most frequent BMP Hangul syllables (3 bytes in UTF-8) to unused 1-byte
 * JSON-safe ASCII and up to 256 unused 2-byte UTF-8 BMP code units, shrinking raw
 * JSON by ~43% and gzip payload by ~13% while staying 100% deterministic and exact.
 */
export function encodeEventCopyPayload(table) {
  const plainJson = JSON.stringify(table);
  if (!Array.isArray(table) || table.length < 32) {
    return plainJson;
  }

  const usedUnits = new Set();
  const hangulFreq = new Map();
  let hasNewline = false;
  for (const str of table) {
    if (typeof str !== 'string') return plainJson;
    for (let i = 0; i < str.length; i += 1) {
      const code = str.charCodeAt(i);
      if (code === 10) hasNewline = true;
      usedUnits.add(code);
      if (code >= 0xac00 && code <= 0xd7a3) {
        hangulFreq.set(code, (hangulFreq.get(code) ?? 0) + 1);
      }
    }
  }

  const keys = [];
  for (let cp = 0x21; cp <= 0x7e; cp += 1) {
    if (cp === 34 || cp === 92) continue;
    if (!usedUnits.has(cp)) keys.push(String.fromCharCode(cp));
  }
  let utf2Count = 0;
  for (let cp = 0x00a1; cp <= 0x07ff && utf2Count < MAX_UTF2_CODEBOOK_SLOTS; cp += 1) {
    if (cp === 0x00ad || (cp >= 0x0300 && cp <= 0x036f)) continue;
    if (!usedUnits.has(cp)) {
      keys.push(String.fromCharCode(cp));
      utf2Count += 1;
    }
  }

  const sortedHangul = [...hangulFreq.entries()]
    .filter(([, count]) => count >= 4)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0]);

  const mapSize = Math.min(keys.length, sortedHangul.length);
  if (mapSize === 0) return plainJson;

  const keyChars = keys.slice(0, mapSize);
  const valChars = sortedHangul.slice(0, mapSize).map(([code]) => String.fromCharCode(code));
  const encodeMap = new Map();
  for (let i = 0; i < mapSize; i += 1) {
    encodeMap.set(sortedHangul[i][0], keyChars[i]);
  }

  const encodeStr = (str) => {
    let out = '';
    for (let i = 0; i < str.length; i += 1) {
      const mapped = encodeMap.get(str.charCodeAt(i));
      out += mapped !== undefined ? mapped : str[i];
    }
    return out;
  };

  const payload = hasNewline
    ? { v: 1, k: keyChars.join(''), d: valChars.join(''), t: table.map(encodeStr) }
    : { v: 1, k: keyChars.join(''), d: valChars.join(''), t: table.map(encodeStr).join('\n') };
  const compactedJson = JSON.stringify(payload);
  return Buffer.byteLength(compactedJson, 'utf-8') < Buffer.byteLength(plainJson, 'utf-8')
    ? compactedJson
    : plainJson;
}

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

function normalizeAssetUrl(base, assetFileName) {
  const cleanBase = typeof base === 'string' && base.trim().length > 0 ? base.trim() : '/';
  const normalizedBase = cleanBase.endsWith('/') ? cleanBase : `${cleanBase}/`;
  return `${normalizedBase}${assetFileName.replace(/^\/+/, '')}`;
}

const RUNTIME_URL_PLACEHOLDER_RE = /(['"])__INVESTOR_LIFE_EVENT_COPY_URL__\1/;
const RUNTIME_COUNT_PLACEHOLDER_RE = /\/\*\s*__INVESTOR_LIFE_EVENT_COPY_COUNT__\s*\*\/\s*0\b/;

/**
 * Injects the resolved content-hashed asset URL and entry count into event-copy-runtime.ts.
 * Fails fast if placeholders cannot be matched during a build with extracted prose, preventing
 * silent shipment of a broken production runtime.
 */
export function injectEventCopyRuntimeManifest(code, manifest, base = '/') {
  if (!manifest || manifest.table.length === 0) {
    return { code, changed: false };
  }
  const resolvedUrl = normalizeAssetUrl(base, manifest.assetFileName);
  const hasUrlPlaceholder = RUNTIME_URL_PLACEHOLDER_RE.test(code);
  const hasCountPlaceholder = RUNTIME_COUNT_PLACEHOLDER_RE.test(code);
  if (!hasUrlPlaceholder || !hasCountPlaceholder) {
    throw new Error(
      `investor-life-event-copy-externalize: failed to inject manifest into event-copy-runtime.ts (urlPlaceholder=${hasUrlPlaceholder}, countPlaceholder=${hasCountPlaceholder})`,
    );
  }
  const next = code
    .replace(RUNTIME_URL_PLACEHOLDER_RE, JSON.stringify(resolvedUrl))
    .replace(RUNTIME_COUNT_PLACEHOLDER_RE, String(manifest.table.length));
  return { code: next, changed: next !== code };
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
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const indexByText = options.indexByText ?? null;
  const table = options.table ?? null;
  const extractProse = options.extractProse ?? Boolean(indexByText || table);
  const compactStructure = Boolean(options.compactStructure);
  const minConditionalProseLength =
    options.minConditionalProseLength ?? MIN_CONDITIONAL_EXTRACTED_PROSE_LENGTH;

  const edits = [];
  let strippedCount = 0;
  let extractedCount = 0;

  const registerProseEdit = (literalNode, literalText) => {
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

    if (typeof idx === 'number') {
      edits.push({
        start: literalNode.getStart(sf),
        end: literalNode.getEnd(),
        replacement: `__ilText(${idx})`,
      });
      extractedCount += 1;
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
      node.expression.text === 'makeOpeningDescription'
    ) {
      for (const arg of node.arguments) {
        const argText = getPlainStringLiteralText(arg);
        if (argText !== null && argText.length >= MIN_EXTRACTED_PROSE_LENGTH) {
          registerProseEdit(arg, argText);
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
        (ts.isConditionalExpression(node.initializer) ||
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
    edits.sort((a, b) => b.start - a.start);
    for (const edit of edits) {
      next = next.slice(0, edit.start) + edit.replacement + next.slice(edit.end);
    }
  }

  const packHelpers = new Set();
  let compactedCount = 0;
  if (compactStructure) {
    const compacted = compactEventModuleStructureAst(next, filePath);
    next = compacted.code;
    compactedCount = compacted.compactedCount;
    for (const h of compacted.usedHelpers) {
      packHelpers.add(h);
    }
  }

  const cursorRange = options.cursorRange ?? null;
  let usesCursorNext = false;
  let usesCursorTake = false;
  let usesDirectText = extractedCount > 0;
  let hoistedFnCount = 0;
  let eagerCursorCount = 0;

  if (cursorRange && extractedCount > 0) {
    const cursorRes = applySequentialCursorsAst(next, filePath, cursorRange);
    next = cursorRes.code;
    usesCursorNext = cursorRes.usesCursorNext;
    usesCursorTake = cursorRes.usesCursorTake;
    usesDirectText = cursorRes.usesDirectText;
    hoistedFnCount = cursorRes.hoistedFnCount;
    eagerCursorCount = cursorRes.eagerCursorCount;
  }

  const importLines = [];
  const runtimeImports = [];
  if (usesDirectText) runtimeImports.push('__ilText');
  if (usesCursorNext || usesCursorTake) runtimeImports.push('__ilCursor');
  if (runtimeImports.length > 0) {
    importLines.push(`import { ${runtimeImports.join(', ')} } from './event-copy-runtime.js';`);
  }
  if (packHelpers.size > 0) {
    const ordered = PACK_HELPER_IMPORT_ORDER.filter((name) => packHelpers.has(name));
    importLines.push(`import { ${ordered.join(', ')} } from './event-pack-helpers.js';`);
  }
  const preambleLines = [...importLines];
  if (usesCursorNext || usesCursorTake) {
    const binding =
      usesCursorNext && usesCursorTake
        ? '[__ilN, __ilK]'
        : usesCursorNext
          ? '[__ilN]'
          : '[, __ilK]';
    preambleLines.push(`const ${binding} = __ilCursor(${cursorRange.start});`);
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

export function discoverInvestorLifeEventFiles(investorLifeDir) {
  if (!fs.existsSync(investorLifeDir)) return [];
  return fs
    .readdirSync(investorLifeDir)
    .filter((name) => /^(?:events-|opening-events-)[^/]+\.ts$/.test(name))
    .sort()
    .map((name) => path.join(investorLifeDir, name));
}

/**
 * Deterministically builds the deduplicated prose lookup table and content hash
 * across all Investor-Life event modules before Rollup transforms individual files,
 * guaranteeing cache-coherent immutable hashes between `_astro/*.js` and
 * `_astro/event-copy.<hash>.json`.
 */
export function buildInvestorLifeEventCopyManifest(investorLifeDir) {
  const files = discoverInvestorLifeEventFiles(investorLifeDir);
  const playProseFiles = discoverPlayRuntimeProseFiles(investorLifeDir);
  const table = [];
  const indexByText = new Map();
  const fileCursorRanges = new Map();
  let totalStripped = 0;
  let totalExtracted = 0;

  const registerFinalText = (text) => {
    if (indexByText.has(text)) return false;
    const idx = table.length;
    table.push(text);
    indexByText.set(text, idx);
    return true;
  };

  for (const filePath of files) {
    const src = fs.readFileSync(filePath, 'utf-8');
    const localTable = [];
    const localIndex = new Map();
    const res = transformEventModuleAst(src, filePath, {
      table: localTable,
      indexByText: localIndex,
      extractProse: true,
      compactStructure: true,
    });
    totalStripped += res.strippedCount;
    totalExtracted += res.extractedCount;

    const { sites, remainingCalls } = scanSequentialTextSites(res.code, filePath);
    const cursorStart = table.length;
    for (const site of sites) {
      if (site.kind === 'eager') {
        registerFinalText(localTable[site.idx]);
      } else if (site.kind === 'hoisted_fn') {
        for (const call of site.calls) {
          registerFinalText(localTable[call.idx]);
        }
      }
    }
    const cursorEnd = table.length;
    fileCursorRanges.set(path.basename(filePath), { start: cursorStart, end: cursorEnd });

    for (const rem of remainingCalls) {
      registerFinalText(localTable[rem.idx]);
    }
    for (const text of localTable) {
      registerFinalText(text);
    }
  }

  let totalPlayProseExtracted = 0;
  for (const filePath of playProseFiles) {
    const src = fs.readFileSync(filePath, 'utf-8');
    const res = transformPlayRuntimeProseAst(src, filePath, {
      table,
      indexByText,
    });
    totalPlayProseExtracted += res.extractedCount;
    totalExtracted += res.extractedCount;
  }

  const jsonSource = encodeEventCopyPayload(table);
  const hash = crypto.createHash('sha256').update(jsonSource).digest('hex').slice(0, 8);
  const assetFileName = `_astro/event-copy.${hash}.json`;
  const assetUrl = `/${assetFileName}`;

  return {
    files,
    playProseFiles,
    fileCursorRanges,
    table,
    indexByText,
    jsonSource,
    hash,
    assetFileName,
    assetUrl,
    totalStripped,
    totalExtracted,
    totalPlayProseExtracted,
  };
}

/**
 * Vite plugin for production client builds:
 * 1) Strips unused choice `detail`/`unlockLabel` metadata across `events-*.ts` and `opening-events-*.ts`.
 * 2) Externalizes static narrative prose into `/_astro/event-copy.<hash>.json` (served directly
 *    from Cloudflare Pages CDN under existing `/_astro/*` exclusion, parsed via native `Response.json()`
 *    instead of JS AST/bytecode compilation).
 * 3) Compacts repetitive event/choice/effect schema literals into runtime expansion helpers.
 *
 * Strictly inactive in SSR builds, `astro dev`, Vitest, and Node CLI.
 */
export function investorLifeEventCopyPlugin(options = {}) {
  const explicitInvestorLifeDir = options.investorLifeDir ?? null;
  let resolvedInvestorLifeDir =
    explicitInvestorLifeDir ?? path.resolve(process.cwd(), 'src/lib/investor-life');
  let resolvedBase = '/';
  let isBuildCommand = false;
  let isConfigSsr = false;
  let manifest = null;

  const isSsrContext = (pluginCtx, transformOptions) => {
    if (transformOptions?.ssr) return true;
    if (pluginCtx?.environment && pluginCtx.environment.name !== 'client') return true;
    return isConfigSsr;
  };

  return {
    name: 'investor-life-event-copy-externalize',
    enforce: 'pre',
    configResolved(config) {
      isBuildCommand = config.command === 'build';
      isConfigSsr = Boolean(config.build?.ssr);
      resolvedBase = config.base || '/';
      if (!explicitInvestorLifeDir && config.root) {
        resolvedInvestorLifeDir = path.resolve(config.root, 'src/lib/investor-life');
      }
      if (!isBuildCommand) {
        manifest = null;
      }
    },
    buildStart() {
      if (!isBuildCommand || isSsrContext(this)) {
        return;
      }
      manifest = buildInvestorLifeEventCopyManifest(resolvedInvestorLifeDir);
    },
    transform(code, id, transformOptions) {
      if (!isBuildCommand || isSsrContext(this, transformOptions)) return null;
      if (!manifest) {
        manifest = buildInvestorLifeEventCopyManifest(resolvedInvestorLifeDir);
      }
      const cleanId = id.replace(/\\/g, '/').split('?')[0];

      if (EVENT_COPY_RUNTIME_FILE_RE.test(cleanId)) {
        const res = injectEventCopyRuntimeManifest(code, manifest, resolvedBase);
        if (!res.changed) return null;
        return { code: res.code, map: null };
      }

      if (INVESTOR_LIFE_EVENT_FILE_RE.test(cleanId)) {
        const res = transformEventModuleAst(code, cleanId, {
          indexByText: manifest.indexByText,
          extractProse: true,
          compactStructure: true,
          cursorRange: manifest.fileCursorRanges?.get(path.basename(cleanId)) ?? null,
        });
        if (!res.changed) return null;
        return { code: res.code, map: null };
      }

      if (INVESTOR_LIFE_PLAY_PROSE_FILE_RE.test(cleanId)) {
        const res = transformPlayRuntimeProseAst(code, cleanId, {
          indexByText: manifest.indexByText,
        });
        if (!res.changed) return null;
        return { code: res.code, map: null };
      }

      return null;
    },
    generateBundle() {
      if (!isBuildCommand || isSsrContext(this) || !manifest || manifest.table.length === 0) {
        return;
      }
      this.emitFile({
        type: 'asset',
        fileName: manifest.assetFileName,
        source: manifest.jsonSource,
      });
    },
  };
}
