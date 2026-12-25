import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { FORBIDDEN_AI_PHRASES } from '../../../apps/web/src/lib/investor-life/quality-rules.js';
import { renderSafeMarkdown } from '../../../apps/web/src/lib/markdown.js';
import { resolveRepoRoot } from '../budgets.js';
import type {
  ApiEndpointAudit,
  EngineeringBudgets,
  PageContractAudit,
  StaticAudit,
} from '../types.js';
import {
  extractRealComments,
  extractSetHtmlAttributes,
  isSafeAstroSetHtmlExpr,
  splitAstroFile,
  stripAstroFrontmatterScriptsAndComments,
} from './astro-lexer.js';
import { auditSubDomainRsiAndSchemas } from './rsi-bridge.js';
import {
  blankRangesPreservingNewlines,
  countUnsafeDangerousInnerHtml,
  extractJsCommentRangesFromSf,
  extractJsLiteralRangesFromSf,
  extractOpeningTags,
  extractTsStringLiterals,
  getScriptKindForPath,
  stripJsCommentsAndStrings,
  stripTsxComments,
} from './source-lexer.js';

export {
  extractOpeningTags,
  extractRealComments,
  extractSetHtmlAttributes,
  extractTsStringLiterals,
  isSafeAstroSetHtmlExpr,
  stripAstroFrontmatterScriptsAndComments,
  stripJsCommentsAndStrings,
};

const SKIPPED_DIRS = new Set([
  'node_modules',
  'dist',
  '.astro',
  '.wrangler',
  '.git',
  'playwright-report',
  'test-results',
]);

const RECOMMENDED_SECURITY_HEADERS = [
  'x-content-type-options',
  'referrer-policy',
  'permissions-policy',
  'x-frame-options',
] as const;

const DYNAMIC_OR_GATED_PAGES = new Set([
  '/404',
  '/map',
  '/columns',
  '/columns/[slug]',
  '/companies/[market]/[ticker]',
  '/briefings/[slug]',
]);

function walkFiles(dir: string, exts: ReadonlySet<string>): string[] {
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
    if (SKIPPED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (entry.isFile() && exts.has(path.extname(entry.name).toLowerCase())) {
      results.push(full);
    }
  }
  return results;
}

function toPosixRel(repoRoot: string, fullPath: string): string {
  return path.relative(repoRoot, fullPath).replace(/\\/g, '/');
}

function pageFileToRoute(pagesDir: string, fullPath: string): string {
  const rel = path.relative(pagesDir, fullPath).replace(/\\/g, '/');
  const noExt = rel.replace(/\.(astro|ts|js)$/i, '');
  if (noExt === 'index') return '/';
  if (noExt.endsWith('/index')) return `/${noExt.slice(0, -'/index'.length)}`;
  return `/${noExt}`;
}

const HTTP_METHOD_NAMES = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'ALL']);
const MUTATING_HTTP_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE', 'ALL']);
const BODY_MUTATING_HTTP_METHODS = new Set(['POST', 'PUT', 'PATCH']);

const AUTH_OR_ORIGIN_GUARD_RE =
  /\bverifyBearerToken\b|\bisSameOriginMutation\b|\bisRequestEditorAuthenticated\b/;
const NO_STORE_GUARD_RE = /\bsetNoStoreHeaders\b|Cache-Control['"]?\s*[:=]\s*['"][^'"]*no-store/i;
const SCHEMA_VALIDATION_RE =
  /\.safeParse\(|\.parse\(|ingestDraftsIntoD1|ingestCompaniesIntoD1|constantTimeStringEqual/;

function hasExportModifier(node: ts.Node): boolean {
  return Boolean(
    ts.canHaveModifiers(node) &&
      ts.getModifiers(node)?.some((mod) => mod.kind === ts.SyntaxKind.ExportKeyword),
  );
}

function collectApiHandlersFromAst(
  src: string,
  sf: ts.SourceFile,
): { methods: string[]; handlerSlices: Map<string, string> } {
  const localDecls = new Map<string, string>();
  const exportedHandlers = new Map<string, string>();

  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name) {
      const name = stmt.name.text;
      const slice = src.slice(stmt.getStart(sf), stmt.getEnd());
      localDecls.set(name, slice);
      if (hasExportModifier(stmt) && HTTP_METHOD_NAMES.has(name)) {
        exportedHandlers.set(name, slice);
      }
    } else if (ts.isVariableStatement(stmt)) {
      const isExp = hasExportModifier(stmt);
      for (const decl of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name)) continue;
        const name = decl.name.text;
        const slice = src.slice(decl.getStart(sf), decl.getEnd());
        localDecls.set(name, slice);
        if (isExp && HTTP_METHOD_NAMES.has(name)) {
          exportedHandlers.set(name, slice);
        }
      }
    } else if (
      ts.isExportDeclaration(stmt) &&
      stmt.exportClause &&
      ts.isNamedExports(stmt.exportClause)
    ) {
      for (const spec of stmt.exportClause.elements) {
        const exportedName = spec.name.text;
        if (!HTTP_METHOD_NAMES.has(exportedName)) continue;
        if (stmt.moduleSpecifier) {
          // Re-exported from another module (e.g. `export { POST } from './impl.js'`):
          // register with empty slice so it cannot silently vanish from mutation API audits.
          exportedHandlers.set(exportedName, '');
        } else {
          const localName = (spec.propertyName ?? spec.name).text;
          exportedHandlers.set(exportedName, localDecls.get(localName) ?? '');
        }
      }
    }
  }

  const escapeIdentRegex = (ident: string) => ident.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const helperPatterns = new Map<string, RegExp>();
  for (const helperName of localDecls.keys()) {
    if (HTTP_METHOD_NAMES.has(helperName)) continue;
    helperPatterns.set(
      helperName,
      new RegExp(`(?<![A-Za-z0-9_$])${escapeIdentRegex(helperName)}(?![A-Za-z0-9_$])`),
    );
  }

  // Expand up to 5 hops of local helper calls in the same file
  const expanded = new Map<string, string>();
  for (const [method, bodySlice] of exportedHandlers.entries()) {
    const parts = [bodySlice];
    const visited = new Set<string>([method]);
    let frontier = [bodySlice];
    for (let depth = 0; depth < 5 && frontier.length > 0; depth += 1) {
      const nextFrontier: string[] = [];
      for (const chunk of frontier) {
        for (const [helperName, helperRe] of helperPatterns.entries()) {
          if (visited.has(helperName)) continue;
          if (helperRe.test(chunk)) {
            visited.add(helperName);
            const helperSlice = localDecls.get(helperName) ?? '';
            if (helperSlice) {
              parts.push(helperSlice);
              nextFrontier.push(helperSlice);
            }
          }
        }
      }
      frontier = nextFrontier;
    }
    expanded.set(method, parts.join('\n'));
  }

  return { methods: [...exportedHandlers.keys()], handlerSlices: expanded };
}

function auditApiEndpoint(repoRoot: string, pagesDir: string, fullPath: string): ApiEndpointAudit {
  const rawSrc = fs.readFileSync(fullPath, 'utf-8');
  const sf = ts.createSourceFile(fullPath, rawSrc, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const src = blankRangesPreservingNewlines(rawSrc, extractJsCommentRangesFromSf(rawSrc, sf));
  const route = pageFileToRoute(pagesDir, fullPath);
  const filePath = toPosixRel(repoRoot, fullPath);

  const { methods, handlerSlices } = collectApiHandlersFromAst(src, sf);
  const mutatingMethods = methods.filter((m) => MUTATING_HTTP_METHODS.has(m));
  const hasMutation = mutatingMethods.length > 0;

  const unguardedMethods = mutatingMethods.filter(
    (m) => !AUTH_OR_ORIGIN_GUARD_RE.test(handlerSlices.get(m) ?? ''),
  );
  const missingNoStoreMethods = mutatingMethods.filter(
    (m) => !NO_STORE_GUARD_RE.test(handlerSlices.get(m) ?? ''),
  );
  const bodyMutatingMethods = mutatingMethods.filter((m) => BODY_MUTATING_HTTP_METHODS.has(m));

  const unvalidatedBodyMethods = bodyMutatingMethods.filter(
    (m) => !SCHEMA_VALIDATION_RE.test(handlerSlices.get(m) ?? ''),
  );

  const hasAuthOrOriginGuard = !hasMutation || unguardedMethods.length === 0;
  const hasNoStoreOnMutation = !hasMutation || missingNoStoreMethods.length === 0;
  const hasSchemaValidation = bodyMutatingMethods.length === 0 || unvalidatedBodyMethods.length === 0;

  const issues: string[] = [];
  if (hasMutation && !hasAuthOrOriginGuard) {
    issues.push(`Mutation handler (${unguardedMethods.join(',')}) lacks auth or same-origin guard`);
  }
  if (hasMutation && !hasNoStoreOnMutation) {
    issues.push(`Mutation handler (${missingNoStoreMethods.join(',')}) lacks Cache-Control: no-store`);
  }
  if (hasMutation && !hasSchemaValidation) {
    issues.push(
      `Mutation handler (${unvalidatedBodyMethods.join(',')}) lacks explicit schema/payload validation`,
    );
  }

  return {
    route,
    filePath,
    methods,
    hasMutation,
    hasAuthOrOriginGuard,
    hasNoStoreOnMutation,
    hasSchemaValidation,
    issues,
  };
}

function auditPublicPage(
  repoRoot: string,
  pagesDir: string,
  fullPath: string,
  sitemapSource: string,
): PageContractAudit {
  const src = fs.readFileSync(fullPath, 'utf-8');
  const route = pageFileToRoute(pagesDir, fullPath);
  const filePath = toPosixRel(repoRoot, fullPath);
  const markup = stripAstroFrontmatterScriptsAndComments(src);
  const baseLayoutTag = extractOpeningTags(markup, 'BaseLayout')[0]?.tag ?? '';

  const usesBaseLayout = baseLayoutTag.length > 0;
  const hasTitle = route === '/' || /\btitle\s*=/.test(baseLayoutTag);
  const hasDescription = /\bdescription\s*=/.test(baseLayoutTag);
  const hasCanonicalPath = route === '/' || /\bcanonicalPath\s*=/.test(baseLayoutTag);
  const hasJsonLd = /\bjsonLd\s*=/.test(baseLayoutTag) || /application\/ld\+json/.test(markup);
  const hasNoindex = /\b(?:robots|robotsContent)\s*=\s*["'{][^"'}]*noindex|\bnoindex\b/i.test(
    baseLayoutTag,
  );
  const isDynamicOrGated = DYNAMIC_OR_GATED_PAGES.has(route) || route.includes('[');
  const inSitemap =
    isDynamicOrGated ||
    sitemapSource.includes(`'${route}'`) ||
    sitemapSource.includes(`\`\${siteOrigin}${route}\``) ||
    (route === '/' && sitemapSource.includes('${siteOrigin}/'));

  const issues: string[] = [];
  if (!usesBaseLayout) {
    issues.push('Page does not use BaseLayout');
  }
  if (usesBaseLayout && !hasTitle) {
    issues.push('Missing title prop on BaseLayout');
  }
  if (usesBaseLayout && !hasDescription) {
    issues.push('Missing description prop on BaseLayout');
  }
  if (!isDynamicOrGated && !inSitemap) {
    issues.push(`Static public page ${route} not listed in sitemap.xml.ts`);
  }

  return {
    route,
    filePath,
    usesBaseLayout,
    hasTitle,
    hasDescription,
    hasCanonicalPath,
    hasJsonLd,
    hasNoindex,
    inSitemap,
    issues,
  };
}

function auditSecurityHeaders(repoRoot: string): StaticAudit['securityHeaders'] {
  const headersPath = path.join(repoRoot, 'apps', 'web', 'public', '_headers');
  let isRegularFile = false;
  try {
    isRegularFile = fs.statSync(headersPath).isFile();
  } catch {
    // Missing or inaccessible _headers file
  }
  if (!isRegularFile) {
    return {
      headersFilePresent: false,
      hasGlobalSection: false,
      presentHeaders: [],
      missingRecommendedHeaders: [...RECOMMENDED_SECURITY_HEADERS],
    };
  }

  const raw = fs.readFileSync(headersPath, 'utf-8');
  const lines = raw.split(/\r\n?|\n/);
  let inGlobal = false;
  let hasGlobalSection = false;
  const globalHeaderNames = new Set<string>();

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const isIndented = /^\s+/.test(rawLine);
    if (!isIndented) {
      inGlobal = trimmed === '/*';
      if (inGlobal) hasGlobalSection = true;
      continue;
    }
    if (inGlobal) {
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx > 0 && trimmed.slice(colonIdx + 1).trim().length > 0) {
        globalHeaderNames.add(trimmed.slice(0, colonIdx).trim().toLowerCase());
      }
    }
  }

  const presentHeaders = RECOMMENDED_SECURITY_HEADERS.filter((h) => globalHeaderNames.has(h));
  const missingRecommendedHeaders = RECOMMENDED_SECURITY_HEADERS.filter(
    (h) => !globalHeaderNames.has(h),
  );

  return {
    headersFilePresent: true,
    hasGlobalSection,
    presentHeaders,
    missingRecommendedHeaders,
  };
}

function auditMigrations(repoRoot: string): StaticAudit['migrations'] {
  const migDir = path.join(repoRoot, 'apps', 'web', 'migrations');
  try {
    if (!fs.statSync(migDir).isDirectory()) {
      return { count: 0, monotonic: true, issues: [] };
    }
  } catch {
    return { count: 0, monotonic: true, issues: [] };
  }
  const files = fs
    .readdirSync(migDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort();
  const issues: string[] = [];
  const seenNumbers = new Set<number>();
  let expected = 1;

  for (const file of files) {
    const m = file.match(/^(\d{4})_[a-z0-9_]+\.sql$/);
    if (!m) {
      issues.push(`Invalid migration filename format: ${file}`);
      continue;
    }
    const num = Number.parseInt(m[1]!, 10);
    if (seenNumbers.has(num)) {
      issues.push(`Duplicate migration prefix ${m[1]} in ${file}`);
    }
    seenNumbers.add(num);
    if (num !== expected) {
      issues.push(
        `Non-sequential migration ${file} (expected prefix ${String(expected).padStart(4, '0')})`,
      );
      expected = num + 1;
    } else {
      expected += 1;
    }
  }

  return {
    count: files.length,
    monotonic: issues.length === 0,
    issues,
  };
}

export function collectStaticAudit(
  budgets: EngineeringBudgets,
  options: { repoRoot?: string } = {},
): StaticAudit {
  const repoRoot = options.repoRoot ?? resolveRepoRoot();
  const webSrcDir = path.join(repoRoot, 'apps', 'web', 'src');
  const pagesDir = path.join(webSrcDir, 'pages');
  const apiDir = path.join(pagesDir, 'api');
  const sitemapPath = path.join(pagesDir, 'sitemap.xml.ts');
  const sitemapSource = fs.existsSync(sitemapPath) ? fs.readFileSync(sitemapPath, 'utf-8') : '';

  // 1. Route & API inventory
  const astroPages = walkFiles(pagesDir, new Set(['.astro'])).sort();
  const publicPages = astroPages.map((p) => auditPublicPage(repoRoot, pagesDir, p, sitemapSource));

  const apiFiles = walkFiles(apiDir, new Set(['.ts'])).sort();
  const apiEndpoints = apiFiles.map((p) => auditApiEndpoint(repoRoot, pagesDir, p));

  const unguardedMutationApis = apiEndpoints
    .filter((a) => a.hasMutation && !a.hasAuthOrOriginGuard)
    .map((a) => a.route);
  const missingNoStoreMutationApis = apiEndpoints
    .filter((a) => a.hasMutation && !a.hasNoStoreOnMutation)
    .map((a) => a.route);
  const missingSeoPages = publicPages
    .filter((p) => p.issues.length > 0)
    .map((p) => `${p.route} (${p.issues.join('; ')})`);

  // 2. Security headers
  const securityHeaders = auditSecurityHeaders(repoRoot);

  // 3. A11y & Warm Editorial / GEMINI.md / AGENTS.md audit
  const imagesMissingAlt: string[] = [];
  const buttonsMissingType: string[] = [];
  const unsafeBlankTargets: string[] = [];
  const aiSlopCallouts: string[] = [];
  const glassmorphismViolations: string[] = [];
  const monoHangulViolations: string[] = [];
  const rawMarkdownInGuides: string[] = [];
  const guideWritingViolations: string[] = [];

  const uiFiles = walkFiles(webSrcDir, new Set(['.astro', '.tsx']));
  for (const file of uiFiles) {
    const rel = toPosixRel(repoRoot, file);
    const raw = fs.readFileSync(file, 'utf-8');
    const markup = file.endsWith('.astro')
      ? stripAstroFrontmatterScriptsAndComments(raw)
      : stripTsxComments(raw);

    for (const { tag, line } of extractOpeningTags(markup, 'img')) {
      if (!/\balt\s*=|\{\.\.\./.test(tag)) {
        imagesMissingAlt.push(`${rel}:${line}`);
      }
    }
    for (const { tag, line } of extractOpeningTags(markup, 'button')) {
      if (!/\btype\s*=|\{\.\.\./.test(tag)) {
        buttonsMissingType.push(`${rel}:${line}`);
      }
    }
    for (const { tag, line } of extractOpeningTags(markup, 'a')) {
      if (
        /\btarget\s*=\s*(?:\{\s*)?["']_blank["']/i.test(tag) &&
        !/\brel\s*=\s*(?:\{\s*)?["'`][^"'`]*\bnoopener\b/i.test(tag)
      ) {
        unsafeBlankTargets.push(`${rel}:${line}`);
      }
    }

    const lines = markup.split(/\r\n?|\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const lineText = lines[i]!;
      const lineNum = i + 1;
      if (/\bborder-l-\[3px\]|\bborder-l-4\b/.test(lineText) && /rounded|bg-/.test(lineText)) {
        aiSlopCallouts.push(`${rel}:${lineNum}`);
      }
      if (/\bbackdrop-blur(?:-[a-z0-9[\]]+)?\b/.test(lineText)) {
        glassmorphismViolations.push(`${rel}:${lineNum}`);
      }
      if (
        /font-mono(?!-num)\b/.test(lineText) &&
        />[^<{]*[가-힣][^<{]*</.test(lineText)
      ) {
        monoHangulViolations.push(`${rel}:${lineNum}`);
      }
    }
  }

  // Static editorial guides & utility scenarios audit: discover all *guide*.ts modules and
  // data/scenarios/*.ts modules dynamically and inspect extracted AST string/template literal
  // contents (never comments or identifiers).
  const guideDirs = [
    path.join(webSrcDir, 'data', 'tools'),
    path.join(webSrcDir, 'data', 'investor-life'),
  ];
  const scenariosDir = path.join(webSrcDir, 'data', 'scenarios');
  const guideFiles = [
    ...guideDirs
      .flatMap((dir) => walkFiles(dir, new Set(['.ts'])))
      .filter((fullPath) => /guide/i.test(path.basename(fullPath))),
    ...walkFiles(scenariosDir, new Set(['.ts'])),
  ].sort();

  for (const guideFile of guideFiles) {
    const rel = toPosixRel(repoRoot, guideFile);
    const content = fs.readFileSync(guideFile, 'utf-8');
    const literals = extractTsStringLiterals(content, guideFile);
    const seenPhrases = new Set<string>();

    const isPlainTextScenario = rel.startsWith('apps/web/src/data/scenarios/');
    for (const block of literals) {
      if (block.text.includes('**') || block.text.includes('==')) {
        const leaked = isPlainTextScenario || /\*\*|==/.test(renderSafeMarkdown(block.text).html);
        if (leaked) rawMarkdownInGuides.push(`${rel}:${block.line}`);
      }
      const chunkText = block.rawChunks.join('\n');
      for (const phrase of FORBIDDEN_AI_PHRASES) {
        if (!seenPhrases.has(phrase) && chunkText.includes(phrase)) {
          seenPhrases.add(phrase);
          guideWritingViolations.push(`${rel}: forbidden phrase "${phrase}"`);
        }
      }
    }
  }

  // 4. Code hygiene & Anti-Goodhart counters
  const codeRoots = [
    webSrcDir,
    path.join(repoRoot, 'packages', 'shared', 'src'),
    path.join(repoRoot, 'packages', 'pipeline', 'src'),
    path.join(repoRoot, 'scripts'),
  ];
  const sourceFiles = codeRoots.flatMap((dir) =>
    walkFiles(dir, new Set(['.ts', '.tsx', '.astro', '.mjs', '.js'])),
  );

  let tsIgnoreCount = 0;
  let tsExpectErrorCount = 0;
  let eslintDisableCount = 0;
  let todoCount = 0;
  let consoleLogInSrcCount = 0;
  let rawSetHtmlCount = 0;
  const oversizedFiles: Array<{ filePath: string; lines: number }> = [];

  const tsIgnoreRe = /(?:\/\/+|\/\*+)\s*@ts-(?:ignore|nocheck)\b/g;
  const tsExpectErrorRe = /(?:\/\/+|\/\*+)\s*@ts-expect-error\b/g;
  const eslintDisableRe = /(?:\/\/+|\/\*+)\s*eslint-disable(?:-next-line|-line)?\b/g;
  const todoRe = /(?:(?:\/\/+|\/\*+|<!--)\s*|(?:^|\r?\n)[ \t]*\*+[ \t]*)(?:TODO|FIXME)\b/gi;

  for (const file of sourceFiles) {
    const rel = toPosixRel(repoRoot, file);
    const content = fs.readFileSync(file, 'utf-8');
    const lineCount = content.split(/\r\n?|\n/).length;

    if (file.endsWith('.astro')) {
      const sections = splitAstroFile(content);
      const fmSf = sections.frontmatterBody
        ? ts.createSourceFile(
            `${file}.frontmatter.ts`,
            sections.frontmatterBody,
            ts.ScriptTarget.Latest,
            true,
            ts.ScriptKind.TS,
          )
        : null;
      const fmComments = fmSf
        ? extractJsCommentRangesFromSf(sections.frontmatterBody, fmSf)
        : [];
      const scriptData = sections.scriptBodies.map((body, idx) => {
        const scriptSf = ts.createSourceFile(
          `${file}.script${idx}.ts`,
          body,
          ts.ScriptTarget.Latest,
          true,
          ts.ScriptKind.TS,
        );
        return {
          body,
          sf: scriptSf,
          comments: extractJsCommentRangesFromSf(body, scriptSf),
        };
      });

      const realComments = [
        ...fmComments.map((r) => r.text),
        ...scriptData.flatMap((s) => s.comments.map((r) => r.text)),
        ...sections.templateComments,
      ];
      for (const commentText of realComments) {
        tsIgnoreCount += (commentText.match(tsIgnoreRe) ?? []).length;
        tsExpectErrorCount += (commentText.match(tsExpectErrorRe) ?? []).length;
        eslintDisableCount += (commentText.match(eslintDisableRe) ?? []).length;
        todoCount += (commentText.match(todoRe) ?? []).length;
      }

      if (rel.startsWith('apps/web/src/')) {
        const fmCodeNoCommentsOrStrings =
          fmSf && sections.frontmatterBody
            ? blankRangesPreservingNewlines(sections.frontmatterBody, [
                ...fmComments,
                ...extractJsLiteralRangesFromSf(fmSf),
              ])
            : '';
        const scriptsCodeNoCommentsOrStrings = scriptData
          .map((s) =>
            blankRangesPreservingNewlines(s.body, [
              ...s.comments,
              ...extractJsLiteralRangesFromSf(s.sf),
            ]),
          )
          .join('\n');
        const astroCodeForLogScan = `${fmCodeNoCommentsOrStrings}\n${scriptsCodeNoCommentsOrStrings}`;
        consoleLogInSrcCount += (astroCodeForLogScan.match(/\bconsole\.log\s*\(/g) ?? []).length;

        const fmNoComments = fmSf
          ? blankRangesPreservingNewlines(sections.frontmatterBody, fmComments)
          : '';
        const usesSafeMarkdownRenderer = /\brenderSafeMarkdown\s*\(/.test(
          `${fmNoComments}\n${sections.markupOnly}`,
        );
        const setHtmlAttrs = extractSetHtmlAttributes(sections.markupOnly);
        for (const attr of setHtmlAttrs) {
          if (attr.kind === 'string') {
            if (attr.value.trim().length > 0) {
              rawSetHtmlCount += 1;
            }
            continue;
          }
          if (!isSafeAstroSetHtmlExpr(attr.value, usesSafeMarkdownRenderer)) {
            rawSetHtmlCount += 1;
          }
        }
      }
    } else {
      const kind = getScriptKindForPath(file);
      const sf = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, kind);
      const commentRanges = extractJsCommentRangesFromSf(content, sf);

      for (const r of commentRanges) {
        tsIgnoreCount += (r.text.match(tsIgnoreRe) ?? []).length;
        tsExpectErrorCount += (r.text.match(tsExpectErrorRe) ?? []).length;
        eslintDisableCount += (r.text.match(eslintDisableRe) ?? []).length;
        todoCount += (r.text.match(todoRe) ?? []).length;
      }

      if (rel.startsWith('apps/web/src/')) {
        const codeNoCommentsOrStrings = blankRangesPreservingNewlines(content, [
          ...commentRanges,
          ...extractJsLiteralRangesFromSf(sf),
        ]);
        consoleLogInSrcCount += (codeNoCommentsOrStrings.match(/\bconsole\.log\s*\(/g) ?? []).length;

        const codeNoComments = blankRangesPreservingNewlines(content, commentRanges);
        const usesSafeMarkdownRenderer = /\brenderSafeMarkdown\s*\(/.test(codeNoComments);
        const hasEditorBriefingEndpoint = codeNoComments.includes('/api/editor/briefing');
        rawSetHtmlCount += countUnsafeDangerousInnerHtml(
          sf,
          usesSafeMarkdownRenderer,
          hasEditorBriefingEndpoint,
        );
      }
    }

    if (lineCount > budgets.codeQuality.oversizedFileLineThreshold) {
      oversizedFiles.push({ filePath: rel, lines: lineCount });
    }
  }
  oversizedFiles.sort((a, b) => b.lines - a.lines || a.filePath.localeCompare(b.filePath));

  // Test file Anti-Goodhart scan (skipped / focused tests)
  const testRoots = [
    path.join(repoRoot, 'apps', 'web', 'tests'),
    path.join(repoRoot, 'apps', 'web', 'e2e'),
    path.join(repoRoot, 'packages', 'shared', 'tests'),
    path.join(repoRoot, 'packages', 'pipeline', 'tests'),
  ];
  const testFiles = testRoots.flatMap((dir) => walkFiles(dir, new Set(['.ts', '.tsx'])));
  let skippedTestCount = 0;
  let focusedTestCount = 0;
  const skipRe =
    /\b(?:it|test|describe)(?:\.(?:concurrent|sequential))?\.(?:skip|skipIf|fixme|todo|fails)(?:\.each)?\s*\(|\b(?:xit|xtest|xdescribe)\s*\(/g;
  const onlyRe =
    /\b(?:it|test|describe)(?:\.(?:concurrent|sequential))?\.only(?:\.each)?\s*\(|\b(?:fit|fdescribe)\s*\(/g;
  for (const file of testFiles) {
    const content = fs.readFileSync(file, 'utf-8');
    // AST-backed comment & literal stripping handles regex literals, nested templates, and quotes inside comments
    const stripped = stripJsCommentsAndStrings(content, file);
    skippedTestCount += (stripped.match(skipRe) ?? []).length;
    focusedTestCount += (stripped.match(onlyRe) ?? []).length;
  }

  // 5. Migrations
  const migrations = auditMigrations(repoRoot);

  // 6. Sub-domain RSI & Editorial JSON schemas
  const { subDomainRsi, editorialSchemasValid, editorialSchemaErrors } =
    auditSubDomainRsiAndSchemas(repoRoot, budgets);

  return {
    routeInventory: {
      publicPages,
      apiEndpoints,
      unguardedMutationApis,
      missingNoStoreMutationApis,
      missingSeoPages,
    },
    securityHeaders,
    a11yAndDesign: {
      imagesMissingAlt: imagesMissingAlt.slice(0, 20),
      buttonsMissingType: buttonsMissingType.slice(0, 20),
      unsafeBlankTargets: unsafeBlankTargets.slice(0, 20),
      aiSlopCallouts: aiSlopCallouts.slice(0, 20),
      glassmorphismViolations: glassmorphismViolations.slice(0, 20),
      monoHangulViolations: monoHangulViolations.slice(0, 20),
      rawMarkdownInGuides: rawMarkdownInGuides.slice(0, 20),
      guideWritingViolations: guideWritingViolations.slice(0, 20),
    },
    codeHygiene: {
      sourceFileCount: sourceFiles.length,
      tsIgnoreCount,
      tsExpectErrorCount,
      eslintDisableCount,
      totalSuppressions: tsIgnoreCount + tsExpectErrorCount + eslintDisableCount,
      skippedTestCount,
      focusedTestCount,
      todoCount,
      consoleLogInSrcCount,
      rawSetHtmlCount,
      oversizedFiles,
    },
    migrations,
    subDomainRsi,
    editorialSchemasValid,
    editorialSchemaErrors,
  };
}
