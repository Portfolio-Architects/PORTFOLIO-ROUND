import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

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
  'noDebtText',
  'thinCashText',
  'rippleLabel',
  'milestoneTag',
  'addChildhoodHabit',
]);

export const MIN_EXTRACTED_PROSE_LENGTH = 12;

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
 */
export function transformEventModuleAst(code, filePath, options = {}) {
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const indexByText = options.indexByText ?? null;
  const table = options.table ?? null;
  const extractProse = options.extractProse ?? Boolean(indexByText || table);

  const edits = [];
  let strippedCount = 0;
  let extractedCount = 0;

  const visit = (node) => {
    if (
      ts.isPropertyAssignment(node) &&
      node.parent &&
      ts.isObjectLiteralExpression(node.parent)
    ) {
      const propName = getPropertyNameText(node.name);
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
              start: node.initializer.getStart(sf),
              end: node.initializer.getEnd(),
              replacement: `__ilText(${idx})`,
            });
            extractedCount += 1;
            return;
          }
        }
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);

  if (edits.length === 0) {
    return { code, changed: false, strippedCount, extractedCount };
  }

  edits.sort((a, b) => b.start - a.start);
  let next = code;
  for (const edit of edits) {
    next = next.slice(0, edit.start) + edit.replacement + next.slice(edit.end);
  }

  if (extractedCount > 0) {
    next = `import { __ilText } from './event-copy-runtime.js';\n${next}`;
  }

  return {
    code: next,
    changed: next !== code,
    strippedCount,
    extractedCount,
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
  const table = [];
  const indexByText = new Map();
  let totalStripped = 0;
  let totalExtracted = 0;

  for (const filePath of files) {
    const src = fs.readFileSync(filePath, 'utf-8');
    const res = transformEventModuleAst(src, filePath, {
      table,
      indexByText,
      extractProse: true,
    });
    totalStripped += res.strippedCount;
    totalExtracted += res.extractedCount;
  }

  const jsonSource = JSON.stringify(table);
  const hash = crypto.createHash('sha256').update(jsonSource).digest('hex').slice(0, 8);
  const assetFileName = `_astro/event-copy.${hash}.json`;
  const assetUrl = `/${assetFileName}`;

  return {
    files,
    table,
    indexByText,
    jsonSource,
    hash,
    assetFileName,
    assetUrl,
    totalStripped,
    totalExtracted,
  };
}

/**
 * Vite plugin for production client builds:
 * 1) Strips unused choice `detail`/`unlockLabel` metadata across `events-*.ts` and `opening-events-*.ts`.
 * 2) Externalizes static narrative prose into `/_astro/event-copy.<hash>.json` (served directly
 *    from Cloudflare Pages CDN under existing `/_astro/*` exclusion, parsed via native `Response.json()`
 *    instead of JS AST/bytecode compilation).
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
