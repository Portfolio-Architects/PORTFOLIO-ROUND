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
  '/map',
  '/columns',
  '/columns/[slug]',
  '/companies/[market]/[ticker]',
  '/briefings/[slug]',
]);

function walkFiles(dir: string, exts: ReadonlySet<string>): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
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

function auditApiEndpoint(repoRoot: string, pagesDir: string, fullPath: string): ApiEndpointAudit {
  const rawSrc = fs.readFileSync(fullPath, 'utf-8');
  const sf = ts.createSourceFile(fullPath, rawSrc, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const src = blankRangesPreservingNewlines(rawSrc, extractJsCommentRangesFromSf(rawSrc, sf));
  const route = pageFileToRoute(pagesDir, fullPath);
  const filePath = toPosixRel(repoRoot, fullPath);

  const methodMatches = [
    ...src.matchAll(
      /export\s+(?:const|async\s+function|function)\s+(GET|POST|PUT|PATCH|DELETE|ALL)\b/g,
    ),
  ];
  const methods = [...new Set(methodMatches.map((m) => m[1]!))];
  const hasMutation = methods.some(
    (m) => m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE' || m === 'ALL',
  );

  const hasAuthOrOriginGuard =
    /\bverifyBearerToken\b|\bisSameOriginMutation\b|\bisRequestEditorAuthenticated\b/.test(src);
  const hasNoStoreOnMutation =
    !hasMutation || /\bsetNoStoreHeaders\b|Cache-Control['"]?\s*[:=]\s*['"][^'"]*no-store/i.test(src);
  const hasSchemaValidation =
    !hasMutation ||
    /\.safeParse\(|\.parse\(|ingestDraftsIntoD1|ingestCompaniesIntoD1|constantTimeStringEqual/.test(
      src,
    );

  const issues: string[] = [];
  if (hasMutation && !hasAuthOrOriginGuard) {
    issues.push(`Mutation handler (${methods.join(',')}) lacks auth or same-origin guard`);
  }
  if (hasMutation && !hasNoStoreOnMutation) {
    issues.push(`Mutation handler (${methods.join(',')}) lacks Cache-Control: no-store`);
  }
  if (hasMutation && !hasSchemaValidation) {
    issues.push(`Mutation handler (${methods.join(',')}) lacks explicit schema/payload validation`);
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
  if (!fs.existsSync(headersPath)) {
    return {
      headersFilePresent: false,
      hasGlobalSection: false,
      presentHeaders: [],
      missingRecommendedHeaders: [...RECOMMENDED_SECURITY_HEADERS],
    };
  }

  const raw = fs.readFileSync(headersPath, 'utf-8');
  const lines = raw.split(/\r?\n/);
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
      if (colonIdx > 0) {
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
  if (!fs.existsSync(migDir)) {
    return { count: 0, monotonic: true, issues: [] };
  }
  const files = fs
    .readdirSync(migDir)
    .filter((f) => f.endsWith('.sql'))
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
      if (/target\s*=\s*["']_blank["']/.test(tag) && !/noopener/i.test(tag)) {
        unsafeBlankTargets.push(`${rel}:${line}`);
      }
    }

    const lines = markup.split(/\r?\n/);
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

  // Static editorial guides audit: discover all *guide*.ts modules dynamically and inspect
  // extracted AST string/template literal contents (never comments or identifiers).
  const guideDirs = [
    path.join(webSrcDir, 'data', 'tools'),
    path.join(webSrcDir, 'data', 'investor-life'),
  ];
  const guideFiles = guideDirs
    .flatMap((dir) => walkFiles(dir, new Set(['.ts'])))
    .filter((fullPath) => /guide/i.test(path.basename(fullPath)))
    .sort();

  for (const guideFile of guideFiles) {
    const rel = toPosixRel(repoRoot, guideFile);
    const content = fs.readFileSync(guideFile, 'utf-8');
    const literals = extractTsStringLiterals(content, guideFile);
    const seenPhrases = new Set<string>();

    for (const block of literals) {
      if (block.text.includes('**') || block.text.includes('==')) {
        const rendered = renderSafeMarkdown(block.text).html;
        if (rendered.includes('**') || rendered.includes('==')) {
          rawMarkdownInGuides.push(`${rel}:${block.line}`);
        }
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
    const lineCount = content.split(/\r?\n/).length;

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
  oversizedFiles.sort((a, b) => b.lines - a.lines);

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
  const skipRe = /\b(?:it|test|describe)\.(?:skip|fixme|todo)\s*\(|\b(?:xit|xtest|xdescribe)\s*\(/g;
  const onlyRe = /\b(?:it|test|describe)\.only\s*\(|\b(?:fit|fdescribe)\s*\(/g;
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
