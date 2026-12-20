import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import ts from 'typescript';
import { resolveRepoRoot } from '../budgets.js';
import type { BundleAudit, BundleFileMetric, EngineeringBudgets } from '../types.js';

const FORBIDDEN_WORKER_NODE_MODULES = new Set([
  'node:fs',
  'fs',
  'node:fs/promises',
  'fs/promises',
  'node:sqlite',
  'sqlite',
  'node:child_process',
  'child_process',
  'node:worker_threads',
  'worker_threads',
]);

const FORBIDDEN_WORKER_FS_IDENTIFIERS = new Set([
  'readFileSync',
  'writeFileSync',
  'appendFileSync',
  'readdirSync',
  'statSync',
  'lstatSync',
  'fstatSync',
  'statfsSync',
  'realpathSync',
  'readlinkSync',
  'existsSync',
  'accessSync',
  'mkdirSync',
  'mkdtempSync',
  'rmSync',
  'rmdirSync',
  'unlinkSync',
  'openSync',
  'copyFileSync',
  'renameSync',
]);

const FORBIDDEN_WORKER_CONSTRUCTORS = new Set(['DatabaseSync']);

const WORKER_NODE_LEAK_PRECHECK_RE =
  /\b(?:fs|sqlite|child_process|worker_threads|createRequire|getBuiltinModule|readFileSync|writeFileSync|appendFileSync|readdirSync|statSync|lstatSync|fstatSync|statfsSync|realpathSync|readlinkSync|existsSync|accessSync|mkdirSync|mkdtempSync|rmSync|rmdirSync|unlinkSync|openSync|copyFileSync|renameSync|DatabaseSync)\b|node:|import\s*\(|\b(?:__)?require(?:\$\$?)?\d*\s*\(/;

interface LeakScopeEnv {
  strings: Map<string, string>;
  requireAliases: Set<string>;
  createRequireAliases: Set<string>;
}

function cloneScopeEnv(env: LeakScopeEnv): LeakScopeEnv {
  return {
    strings: new Map(env.strings),
    requireAliases: new Set(env.requireAliases),
    createRequireAliases: new Set(env.createRequireAliases),
  };
}

function unwrapParens(expr: ts.Expression): ts.Expression {
  let current = expr;
  while (ts.isParenthesizedExpression(current)) {
    current = current.expression;
  }
  return current;
}

function extractStaticString(expr: ts.Expression, env: LeakScopeEnv): string | null {
  const unwrapped = unwrapParens(expr);
  if (ts.isStringLiteral(unwrapped) || ts.isNoSubstitutionTemplateLiteral(unwrapped)) {
    return unwrapped.text;
  }
  if (ts.isTemplateExpression(unwrapped)) {
    let out = unwrapped.head.text;
    for (const span of unwrapped.templateSpans) {
      const part = extractStaticString(span.expression, env);
      if (part === null) return null;
      out += part + span.literal.text;
    }
    return out;
  }
  if (ts.isBinaryExpression(unwrapped) && unwrapped.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = extractStaticString(unwrapped.left, env);
    const right = extractStaticString(unwrapped.right, env);
    if (left !== null && right !== null) {
      return left + right;
    }
  }
  if (ts.isIdentifier(unwrapped)) {
    return env.strings.get(unwrapped.text) ?? null;
  }
  return null;
}

function isCreateRequireCall(expr: ts.Expression, env: LeakScopeEnv): boolean {
  const unwrapped = unwrapParens(expr);
  if (!ts.isCallExpression(unwrapped)) return false;
  const callee = unwrapParens(unwrapped.expression);
  if (ts.isIdentifier(callee)) {
    return callee.text === 'createRequire' || env.createRequireAliases.has(callee.text);
  }
  if (ts.isPropertyAccessExpression(callee)) {
    return callee.name.text === 'createRequire';
  }
  if (ts.isElementAccessExpression(callee)) {
    return extractStaticString(callee.argumentExpression, env) === 'createRequire';
  }
  return false;
}

function isStandardRequireName(name: string): boolean {
  return (
    name === 'require' ||
    /^__require\d*$/.test(name) ||
    /^require\$\$?\d*$/.test(name)
  );
}

function resolveLoaderName(expr: ts.Expression, env: LeakScopeEnv): string | null {
  const unwrapped = unwrapParens(expr);
  if (ts.isIdentifier(unwrapped)) {
    if (unwrapped.text === 'getBuiltinModule') return 'getBuiltinModule';
    if (isStandardRequireName(unwrapped.text) || env.requireAliases.has(unwrapped.text)) {
      return unwrapped.text;
    }
    return null;
  }
  if (ts.isPropertyAccessExpression(unwrapped) && unwrapped.name.text === 'getBuiltinModule') {
    return 'getBuiltinModule';
  }
  if (
    ts.isElementAccessExpression(unwrapped) &&
    extractStaticString(unwrapped.argumentExpression, env) === 'getBuiltinModule'
  ) {
    return 'getBuiltinModule';
  }
  if (isCreateRequireCall(unwrapped, env)) {
    return 'createRequire()';
  }
  return null;
}

function isLexicalScopeNode(node: ts.Node): boolean {
  return (
    ts.isBlock(node) ||
    ts.isFunctionLike(node) ||
    ts.isForStatement(node) ||
    ts.isForInStatement(node) ||
    ts.isForOfStatement(node) ||
    ts.isCatchClause(node) ||
    ts.isModuleBlock(node)
  );
}

function clearBindingNames(name: ts.BindingName, env: LeakScopeEnv): void {
  if (ts.isIdentifier(name)) {
    env.strings.delete(name.text);
    env.requireAliases.delete(name.text);
    env.createRequireAliases.delete(name.text);
  } else if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) {
    for (const el of name.elements) {
      if (ts.isBindingElement(el)) {
        clearBindingNames(el.name, env);
      }
    }
  }
}

function isGetBuiltinModuleRef(expr: ts.Expression, env: LeakScopeEnv): boolean {
  const unwrapped = unwrapParens(expr);
  if (ts.isIdentifier(unwrapped)) {
    return unwrapped.text === 'getBuiltinModule' || env.requireAliases.has(unwrapped.text);
  }
  if (ts.isPropertyAccessExpression(unwrapped)) {
    return unwrapped.name.text === 'getBuiltinModule';
  }
  if (ts.isElementAccessExpression(unwrapped)) {
    return extractStaticString(unwrapped.argumentExpression, env) === 'getBuiltinModule';
  }
  return false;
}

function isCreateRequireRef(expr: ts.Expression, env: LeakScopeEnv): boolean {
  const unwrapped = unwrapParens(expr);
  if (ts.isIdentifier(unwrapped)) {
    return unwrapped.text === 'createRequire' || env.createRequireAliases.has(unwrapped.text);
  }
  if (ts.isPropertyAccessExpression(unwrapped)) {
    return unwrapped.name.text === 'createRequire';
  }
  if (ts.isElementAccessExpression(unwrapped)) {
    return extractStaticString(unwrapped.argumentExpression, env) === 'createRequire';
  }
  return false;
}

function isRequireAliasInit(expr: ts.Expression, env: LeakScopeEnv): boolean {
  if (isCreateRequireCall(expr, env)) return true;
  if (isGetBuiltinModuleRef(expr, env)) return true;
  const unwrapped = unwrapParens(expr);
  return (
    ts.isIdentifier(unwrapped) &&
    (isStandardRequireName(unwrapped.text) || env.requireAliases.has(unwrapped.text))
  );
}

function isDirectCalleeOfCallOrNew(node: ts.Node): boolean {
  let current: ts.Node = node;
  while (current.parent && ts.isParenthesizedExpression(current.parent)) {
    current = current.parent;
  }
  const parent = current.parent;
  return Boolean(
    parent &&
      ((ts.isCallExpression(parent) && parent.expression === current) ||
        (ts.isNewExpression(parent) && parent.expression === current)),
  );
}

/**
 * Inspects a compiled Cloudflare Worker JS/MJS/CJS artifact for forbidden Node-only
 * filesystem/sqlite/process imports or synchronous FS/SQLite calls that crash at
 * runtime in Cloudflare Pages Workers. Uses TypeScript's AST so comments and
 * unrelated string literals produce zero false positives.
 */
export function detectWorkerNodeBuiltinLeaks(relPosix: string, source: string): string[] {
  if (
    typeof relPosix !== 'string' ||
    typeof source !== 'string' ||
    !WORKER_NODE_LEAK_PRECHECK_RE.test(source)
  ) {
    return [];
  }

  const sf = ts.createSourceFile(relPosix, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const seen = new Set<string>();
  const leaks: string[] = [];

  const record = (node: ts.Node, detail: string) => {
    const dedupKey = `${relPosix}::${detail}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    leaks.push(`${relPosix}:${line} (${detail})`);
  };

  const visit = (node: ts.Node, env: LeakScopeEnv) => {
    const activeEnv = isLexicalScopeNode(node) ? cloneScopeEnv(env) : env;

    if (ts.isFunctionLike(node)) {
      for (const param of node.parameters) {
        clearBindingNames(param.name, activeEnv);
      }
    } else if (ts.isCatchClause(node) && node.variableDeclaration) {
      clearBindingNames(node.variableDeclaration.name, activeEnv);
    }

    if (ts.isImportDeclaration(node)) {
      if (node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
        const spec = node.moduleSpecifier.text.trim();
        if (FORBIDDEN_WORKER_NODE_MODULES.has(spec)) {
          record(node, `import "${spec}"`);
        }
        if (
          (spec === 'node:module' || spec === 'module') &&
          node.importClause?.namedBindings &&
          ts.isNamedImports(node.importClause.namedBindings)
        ) {
          for (const el of node.importClause.namedBindings.elements) {
            const importedName = (el.propertyName ?? el.name).text;
            if (importedName === 'createRequire') {
              activeEnv.createRequireAliases.add(el.name.text);
            }
          }
        }
      }
    } else if (ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
        const spec = node.moduleSpecifier.text.trim();
        if (FORBIDDEN_WORKER_NODE_MODULES.has(spec)) {
          record(node, `export from "${spec}"`);
        }
      }
    } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const varName = node.name.text;
      if (node.initializer) {
        const staticVal = extractStaticString(node.initializer, activeEnv);
        if (staticVal !== null) {
          activeEnv.strings.set(varName, staticVal);
        } else {
          activeEnv.strings.delete(varName);
        }
        if (isRequireAliasInit(node.initializer, activeEnv)) {
          activeEnv.requireAliases.add(varName);
        } else {
          activeEnv.requireAliases.delete(varName);
        }
        if (isCreateRequireRef(node.initializer, activeEnv)) {
          activeEnv.createRequireAliases.add(varName);
        } else {
          activeEnv.createRequireAliases.delete(varName);
        }
      } else {
        activeEnv.strings.delete(varName);
        activeEnv.requireAliases.delete(varName);
        activeEnv.createRequireAliases.delete(varName);
      }
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isIdentifier(node.left)
    ) {
      const varName = node.left.text;
      const staticVal = extractStaticString(node.right, activeEnv);
      if (staticVal !== null) {
        activeEnv.strings.set(varName, staticVal);
      } else {
        activeEnv.strings.delete(varName);
      }
      if (isRequireAliasInit(node.right, activeEnv)) {
        activeEnv.requireAliases.add(varName);
      } else {
        activeEnv.requireAliases.delete(varName);
      }
      if (isCreateRequireRef(node.right, activeEnv)) {
        activeEnv.createRequireAliases.add(varName);
      } else {
        activeEnv.createRequireAliases.delete(varName);
      }
    } else if (ts.isCallExpression(node)) {
      const expr = unwrapParens(node.expression);
      if (expr.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length >= 1) {
        const spec = extractStaticString(node.arguments[0]!, activeEnv)?.trim();
        if (spec && FORBIDDEN_WORKER_NODE_MODULES.has(spec)) {
          record(node, `dynamic import "${spec}"`);
        }
      } else if (node.arguments.length >= 1) {
        const loaderName = resolveLoaderName(expr, activeEnv);
        if (loaderName) {
          const spec = extractStaticString(node.arguments[0]!, activeEnv)?.trim();
          if (spec && FORBIDDEN_WORKER_NODE_MODULES.has(spec)) {
            record(node, `${loaderName}("${spec}")`);
          }
        }
      }

      if (ts.isIdentifier(expr) && FORBIDDEN_WORKER_FS_IDENTIFIERS.has(expr.text)) {
        record(node, `${expr.text}()`);
      } else if (
        ts.isPropertyAccessExpression(expr) &&
        FORBIDDEN_WORKER_FS_IDENTIFIERS.has(expr.name.text)
      ) {
        record(node, `${expr.name.text}()`);
      } else if (ts.isElementAccessExpression(expr)) {
        const prop = extractStaticString(expr.argumentExpression, activeEnv);
        if (prop && FORBIDDEN_WORKER_FS_IDENTIFIERS.has(prop)) {
          record(node, `${prop}()`);
        }
      }
    } else if (ts.isNewExpression(node)) {
      const expr = unwrapParens(node.expression);
      if (ts.isIdentifier(expr) && FORBIDDEN_WORKER_CONSTRUCTORS.has(expr.text)) {
        record(node, `new ${expr.text}()`);
      } else if (
        ts.isPropertyAccessExpression(expr) &&
        FORBIDDEN_WORKER_CONSTRUCTORS.has(expr.name.text)
      ) {
        record(node, `new ${expr.name.text}()`);
      } else if (ts.isElementAccessExpression(expr)) {
        const prop = extractStaticString(expr.argumentExpression, activeEnv);
        if (prop && FORBIDDEN_WORKER_CONSTRUCTORS.has(prop)) {
          record(node, `new ${prop}()`);
        }
      }
    } else if (ts.isPropertyAccessExpression(node) && !isDirectCalleeOfCallOrNew(node)) {
      if (
        FORBIDDEN_WORKER_FS_IDENTIFIERS.has(node.name.text) ||
        FORBIDDEN_WORKER_CONSTRUCTORS.has(node.name.text)
      ) {
        record(node, `${node.name.text}`);
      }
    } else if (ts.isElementAccessExpression(node) && !isDirectCalleeOfCallOrNew(node)) {
      const prop = extractStaticString(node.argumentExpression, activeEnv);
      if (
        prop &&
        (FORBIDDEN_WORKER_FS_IDENTIFIERS.has(prop) || FORBIDDEN_WORKER_CONSTRUCTORS.has(prop))
      ) {
        record(node, `${prop}`);
      }
    } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      let propName: string | null = null;
      if (!node.propertyName) {
        propName = ts.isIdentifier(node.name) ? node.name.text : null;
      } else if (ts.isIdentifier(node.propertyName) || ts.isStringLiteral(node.propertyName)) {
        propName = node.propertyName.text;
      } else if (ts.isComputedPropertyName(node.propertyName)) {
        propName = extractStaticString(node.propertyName.expression, activeEnv);
      }
      if (
        propName &&
        (FORBIDDEN_WORKER_FS_IDENTIFIERS.has(propName) ||
          FORBIDDEN_WORKER_CONSTRUCTORS.has(propName))
      ) {
        record(node, `destructured ${propName}`);
      }
      if (propName === 'createRequire' && ts.isIdentifier(node.name)) {
        activeEnv.createRequireAliases.add(node.name.text);
      } else if (propName === 'getBuiltinModule' && ts.isIdentifier(node.name)) {
        activeEnv.requireAliases.add(node.name.text);
      }
    }

    ts.forEachChild(node, (child) => visit(child, activeEnv));
  };

  visit(sf, {
    strings: new Map(),
    requireAliases: new Set(),
    createRequireAliases: new Set(),
  });
  return leaks;
}

function walkFiles(dir: string): string[] {
  try {
    if (!fs.statSync(dir).isDirectory()) return [];
  } catch {
    return [];
  }
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function classifyBundleFile(relPosix: string): BundleFileMetric['category'] {
  if (
    (relPosix === '_worker.js' || relPosix.startsWith('_worker.js/')) &&
    /\.(m?js|cjs)$/i.test(relPosix)
  ) {
    return 'worker_js';
  }
  if (relPosix.startsWith('_astro/') && /\.m?js$/i.test(relPosix)) {
    return 'client_js';
  }
  if (relPosix.startsWith('_astro/') && /\.css$/i.test(relPosix)) {
    return 'client_css';
  }
  if (relPosix.startsWith('_astro/') && /\.json$/i.test(relPosix)) {
    return 'client_data_json';
  }
  return 'static_asset';
}

export function bytesToKb(bytes: number): number {
  if (!Number.isFinite(bytes)) return 0;
  const rounded = Number((bytes / 1024).toFixed(1));
  return rounded === 0 ? 0 : rounded;
}

export function collectBundleAudit(
  budgets: EngineeringBudgets,
  options: { repoRoot?: string; distDir?: string } = {},
): BundleAudit {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const distDir = options.distDir ?? path.join(repoRoot, 'apps', 'web', 'dist');

  let distIsDir = false;
  try {
    distIsDir = fs.statSync(distDir).isDirectory();
  } catch {
    // Missing or inaccessible dist directory
  }
  if (!distIsDir) {
    return {
      available: false,
      distDir: path.relative(repoRoot, distDir).replace(/\\/g, '/') || 'apps/web/dist',
      totalClientJsRawBytes: 0,
      totalClientJsGzipBytes: 0,
      largestClientChunk: null,
      totalClientCssRawBytes: 0,
      totalClientCssGzipBytes: 0,
      totalClientDataJsonRawBytes: 0,
      totalClientDataJsonGzipBytes: 0,
      clientDataJsonCount: 0,
      topClientDataJsonAssets: [],
      totalWorkerRawBytes: 0,
      totalWorkerGzipBytes: 0,
      largestWorkerChunk: null,
      totalStaticAssetBytes: 0,
      clientJsCount: 0,
      clientCssCount: 0,
      workerChunkCount: 0,
      topClientJsChunks: [],
      topWorkerChunks: [],
      budgetBreaches: ['Build output directory (apps/web/dist) not found; run build first'],
      workerNodeBuiltinLeaks: [],
    };
  }

  const allFiles = walkFiles(distDir);
  const clientJs: BundleFileMetric[] = [];
  const clientCss: BundleFileMetric[] = [];
  const clientDataJson: BundleFileMetric[] = [];
  const workerJs: BundleFileMetric[] = [];
  const workerNodeBuiltinLeaks: string[] = [];
  let totalStaticAssetBytes = 0;

  for (const fullPath of allFiles) {
    const relPosix = path.relative(distDir, fullPath).replace(/\\/g, '/');
    const category = classifyBundleFile(relPosix);
    const buf = fs.readFileSync(fullPath);
    const rawBytes = buf.byteLength;

    if (category === 'static_asset') {
      totalStaticAssetBytes += rawBytes;
      continue;
    }

    const gzipBytes = zlib.gzipSync(buf, { level: 6 }).byteLength;
    const metric: BundleFileMetric = {
      path: relPosix,
      category,
      rawBytes,
      gzipBytes,
    };

    if (category === 'client_js') clientJs.push(metric);
    else if (category === 'client_css') clientCss.push(metric);
    else if (category === 'client_data_json') clientDataJson.push(metric);
    else {
      workerJs.push(metric);
      workerNodeBuiltinLeaks.push(...detectWorkerNodeBuiltinLeaks(relPosix, buf.toString('utf-8')));
    }
  }

  clientJs.sort((a, b) => b.gzipBytes - a.gzipBytes || b.rawBytes - a.rawBytes || a.path.localeCompare(b.path));
  clientCss.sort((a, b) => b.gzipBytes - a.gzipBytes || b.rawBytes - a.rawBytes || a.path.localeCompare(b.path));
  clientDataJson.sort((a, b) => b.gzipBytes - a.gzipBytes || b.rawBytes - a.rawBytes || a.path.localeCompare(b.path));
  workerJs.sort((a, b) => b.gzipBytes - a.gzipBytes || b.rawBytes - a.rawBytes || a.path.localeCompare(b.path));
  workerNodeBuiltinLeaks.sort();

  const totalClientJsRawBytes = clientJs.reduce((s, f) => s + f.rawBytes, 0);
  const totalClientJsGzipBytes = clientJs.reduce((s, f) => s + f.gzipBytes, 0);
  const totalClientCssRawBytes = clientCss.reduce((s, f) => s + f.rawBytes, 0);
  const totalClientCssGzipBytes = clientCss.reduce((s, f) => s + f.gzipBytes, 0);
  const totalClientDataJsonRawBytes = clientDataJson.reduce((s, f) => s + f.rawBytes, 0);
  const totalClientDataJsonGzipBytes = clientDataJson.reduce((s, f) => s + f.gzipBytes, 0);
  const totalWorkerRawBytes = workerJs.reduce((s, f) => s + f.rawBytes, 0);
  const totalWorkerGzipBytes = workerJs.reduce((s, f) => s + f.gzipBytes, 0);

  const largestClientChunk = clientJs[0] ?? null;
  const largestWorkerChunk = workerJs[0] ?? null;

  const budgetBreaches: string[] = [];
  const totalClientJsGzipKb = bytesToKb(totalClientJsGzipBytes);
  const largestClientChunkGzipKb = largestClientChunk ? bytesToKb(largestClientChunk.gzipBytes) : 0;
  const totalClientCssGzipKb = bytesToKb(totalClientCssGzipBytes);
  const totalClientDataJsonGzipKb = bytesToKb(totalClientDataJsonGzipBytes);
  const totalWorkerGzipKb = bytesToKb(totalWorkerGzipBytes);

  if (totalClientJsGzipKb > budgets.bundle.maxTotalClientJsGzipKb) {
    budgetBreaches.push(
      `Total client JS gzip ${totalClientJsGzipKb} KB exceeds budget ${budgets.bundle.maxTotalClientJsGzipKb} KB`,
    );
  }
  if (largestClientChunk && largestClientChunkGzipKb > budgets.bundle.maxSingleClientChunkGzipKb) {
    budgetBreaches.push(
      `Largest client chunk ${largestClientChunk.path} (${largestClientChunkGzipKb} KB gzip / ${bytesToKb(largestClientChunk.rawBytes)} KB raw) exceeds budget ${budgets.bundle.maxSingleClientChunkGzipKb} KB`,
    );
  }
  if (totalClientCssGzipKb > budgets.bundle.maxTotalClientCssGzipKb) {
    budgetBreaches.push(
      `Total client CSS gzip ${totalClientCssGzipKb} KB exceeds budget ${budgets.bundle.maxTotalClientCssGzipKb} KB`,
    );
  }
  if (
    typeof budgets.bundle.maxTotalClientDataJsonGzipKb === 'number' &&
    clientDataJson.length > 0 &&
    totalClientDataJsonGzipKb > budgets.bundle.maxTotalClientDataJsonGzipKb
  ) {
    budgetBreaches.push(
      `Externalized client data JSON gzip ${totalClientDataJsonGzipKb} KB exceeds budget ${budgets.bundle.maxTotalClientDataJsonGzipKb} KB`,
    );
  }
  if (totalWorkerGzipKb > budgets.bundle.maxWorkerBundleGzipKb) {
    budgetBreaches.push(
      `Worker server bundle gzip ${totalWorkerGzipKb} KB exceeds budget ${budgets.bundle.maxWorkerBundleGzipKb} KB`,
    );
  }

  return {
    available: true,
    distDir: path.relative(repoRoot, distDir).replace(/\\/g, '/') || 'apps/web/dist',
    totalClientJsRawBytes,
    totalClientJsGzipBytes,
    largestClientChunk,
    totalClientCssRawBytes,
    totalClientCssGzipBytes,
    totalClientDataJsonRawBytes,
    totalClientDataJsonGzipBytes,
    clientDataJsonCount: clientDataJson.length,
    topClientDataJsonAssets: clientDataJson.slice(0, 6),
    totalWorkerRawBytes,
    totalWorkerGzipBytes,
    largestWorkerChunk,
    totalStaticAssetBytes,
    clientJsCount: clientJs.length,
    clientCssCount: clientCss.length,
    workerChunkCount: workerJs.length,
    topClientJsChunks: clientJs.slice(0, 8),
    topWorkerChunks: workerJs.slice(0, 8),
    budgetBreaches,
    workerNodeBuiltinLeaks,
  };
}
