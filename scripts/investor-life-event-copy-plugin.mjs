import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  collectEligibleDioramaStrings,
  compactDioramaPaletteAst,
  DIORAMA_BIRTH_STRINGS_FILE_RE,
  DIORAMA_BIRTH_STRINGS_VIRTUAL_ID,
  DIORAMA_PALETTE_COMPACT_FILE_RE,
  DIORAMA_SHARED_STRINGS_FILE_RE,
  DIORAMA_STRINGS_VIRTUAL_ID,
} from './investor-life-diorama-compact.mjs';
import {
  collectEligibleEventStrings,
  compactEventModuleStructureAst,
  PACK_HELPER_IMPORT_ORDER,
} from './investor-life-event-compact-ast.mjs';
import { encodeEventCopyPayload } from './investor-life-event-copy-codec.mjs';
import {
  compactEagerEventIdsAst,
  discoverPlayRuntimeProseFiles,
  encodeCompactIdTable,
  INVESTOR_LIFE_PLAY_PROSE_FILE_RE,
  isExistingDir,
  isExistingFile,
  scanSequentialTextSites,
  transformPlayRuntimeProseAst,
} from './investor-life-event-cursor-ast.mjs';
import {
  EVENT_STRINGS_VIRTUAL_ID,
  EXTRACTABLE_EVENT_PROSE_PROPS,
  MIN_CONDITIONAL_EXTRACTED_PROSE_LENGTH,
  MIN_EXTRACTED_PROSE_LENGTH,
  STRIPPED_EVENT_METADATA_PROPS,
  transformEventModuleAst,
} from './investor-life-event-module-ast.mjs';

export {
  compactDioramaPaletteAst,
  DIORAMA_BIRTH_STRINGS_VIRTUAL_ID,
  DIORAMA_STRINGS_VIRTUAL_ID,
  encodeEventCopyPayload,
  EVENT_STRINGS_VIRTUAL_ID,
  EXTRACTABLE_EVENT_PROSE_PROPS,
  INVESTOR_LIFE_PLAY_PROSE_FILE_RE,
  MIN_CONDITIONAL_EXTRACTED_PROSE_LENGTH,
  MIN_EXTRACTED_PROSE_LENGTH,
  STRIPPED_EVENT_METADATA_PROPS,
  transformEventModuleAst,
  transformPlayRuntimeProseAst,
};

export const INVESTOR_LIFE_EVENT_FILE_RE =
  /\/lib\/investor-life\/(?:events-|opening-events-)[^/]+\.ts$/;

export const EVENT_COPY_RUNTIME_FILE_RE = /\/lib\/investor-life\/event-copy-runtime\.ts$/;
export const TUNING_RUNTIME_FILE_RE = /\/lib\/investor-life\/tuning-runtime\.ts$/;
export const GENERATED_EVENTS_RUNTIME_FILE_RE = /\/lib\/investor-life\/generated-events-runtime\.ts$/;
export const HUB_DECK_PROSE_FILE_RE = /\/lib\/investor-life\/hub-deck-decorations\.ts$/;
export const CHOICE_HELPERS_PROSE_FILE_RE = /\/lib\/investor-life\/choice-helpers\.ts$/;
const HUB_ACTIONS_STRUCT_COMPACT_RE =
  /\/lib\/investor-life\/hub-actions-(?:career-assets|relations-growth)\.ts$/;
export const MIN_HUB_DECK_PROSE_LENGTH = 8;

function normalizeAssetUrl(base, assetFileName) {
  const cleanBase = typeof base === 'string' && base.trim().length > 0 ? base.trim() : '/';
  const normalizedBase = cleanBase.endsWith('/') ? cleanBase : `${cleanBase}/`;
  const cleanAsset = typeof assetFileName === 'string' ? assetFileName.replace(/^\/+/, '') : '';
  return `${normalizedBase}${cleanAsset}`;
}

const RUNTIME_URL_PLACEHOLDER_RE = /(['"])__INVESTOR_LIFE_EVENT_COPY_URL__\1/;
const RUNTIME_COUNT_PLACEHOLDER_RE = /\/\*\s*__INVESTOR_LIFE_EVENT_COPY_COUNT__\s*\*\/\s*0\b/;
const TUNING_IMPORT_RE = /^import\s+rawTuning\s+from\s+['"][^'"]+tuning\.json['"];?\s*\r?\n/m;
const TUNING_EXPR_RE = /rawTuning\s+as\s+unknown\s+as\s+InvestorLifeTuningConfig/;

export function transformTuningRuntimeSource(code, prunedTuningConfig) {
  if (typeof code !== 'string' || !prunedTuningConfig) return { code: typeof code === 'string' ? code : '', changed: false };
  if (!TUNING_IMPORT_RE.test(code) || !TUNING_EXPR_RE.test(code)) {
    throw new Error('investor-life-event-copy-externalize: failed to locate rawTuning binding in tuning-runtime.ts');
  }
  const next = code
    .replace(TUNING_IMPORT_RE, '')
    .replace(
      TUNING_EXPR_RE,
      () => `${JSON.stringify(prunedTuningConfig)} as unknown as InvestorLifeTuningConfig`,
    );
  return { code: next, changed: next !== code };
}

/**
 * Injects the resolved content-hashed asset URL and entry count into event-copy-runtime.ts.
 * Fails fast if placeholders cannot be matched during a build with extracted prose, preventing
 * silent shipment of a broken production runtime.
 */
export function injectEventCopyRuntimeManifest(code, manifest, base = '/') {
  if (typeof code !== 'string' || !manifest || !Array.isArray(manifest.table) || manifest.table.length === 0) {
    return { code: typeof code === 'string' ? code : '', changed: false };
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
    .replace(RUNTIME_URL_PLACEHOLDER_RE, () => JSON.stringify(resolvedUrl))
    .replace(RUNTIME_COUNT_PLACEHOLDER_RE, () => String(manifest.table.length));
  return { code: next, changed: next !== code };
}

function escapeRegexCharClass(chars) {
  return String(chars).replace(/[\\\]^/-]/g, '\\$&');
}

export function discoverInvestorLifeEventFiles(investorLifeDir) {
  if (!isExistingDir(investorLifeDir)) return [];
  return fs
    .readdirSync(investorLifeDir)
    .filter((name) => /^(?:events-|opening-events-)[^/]+\.ts$/.test(name))
    .sort()
    .map((name) => path.join(investorLifeDir, name))
    .filter((fp) => isExistingFile(fp));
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
  const eventIds = [];
  const fileIdRanges = new Map();
  const fileBaseOffsets = new Map();
  const eventStrCounts = new Map();
  let totalStripped = 0;
  let totalExtracted = 0;

  const registerFinalText = (text) => {
    if (indexByText.has(text)) return false;
    const idx = table.length;
    table.push(text);
    indexByText.set(text, idx);
    return true;
  };

  const hasDir = typeof investorLifeDir === 'string' && investorLifeDir.length > 0;
  const dataDir = hasDir ? path.resolve(investorLifeDir, '../../data/investor-life') : '';
  const readJsonIfExists = (name) => {
    if (!dataDir) return null;
    const p = path.join(dataDir, name);
    return isExistingFile(p) ? JSON.parse(fs.readFileSync(p, 'utf-8')) : null;
  };
  const rawTuning = readJsonIfExists('tuning.json');
  const eventWeightOverrides =
    rawTuning?.eventWeightOverrides && typeof rawTuning.eventWeightOverrides === 'object'
      ? rawTuning.eventWeightOverrides
      : null;
  const foldedWeightIds = new Set();
  const rawGen = readJsonIfExists('generated-events.json');
  const isGeneratedEventsEmpty = Array.isArray(rawGen) && rawGen.length === 0;

  for (const filePath of files) {
    const src = fs.readFileSync(filePath, 'utf-8');
    const localTable = [];
    const localIndex = new Map();
    const res = transformEventModuleAst(src, filePath, {
      table: localTable,
      indexByText: localIndex,
      extractProse: true,
      compactStructure: true,
      eventWeightOverrides,
      foldedWeightIds,
    });
    totalStripped += res.strippedCount;
    totalExtracted += res.extractedCount;
    collectEligibleEventStrings(res.code, filePath, eventStrCounts);

    const { sites, remainingCalls } = scanSequentialTextSites(res.code, filePath);
    const cursorStart = table.length;
    for (const site of sites) {
      if (site.kind === 'eager') {
        registerFinalText(localTable[site.idx]);
      } else if (site.kind === 'ev_pair') {
        const tText = localTable[site.title.idx];
        const dText = localTable[site.desc.idx];
        if (!indexByText.has(tText) && !indexByText.has(dText) && tText !== dText) {
          registerFinalText(tText);
          registerFinalText(dText);
        } else {
          remainingCalls.push(site.title, site.desc);
        }
      } else if (site.kind === 'hoisted_fn') {
        for (const call of site.calls) {
          registerFinalText(localTable[call.idx]);
        }
      }
    }
    const cursorEnd = table.length;
    fileCursorRanges.set(path.basename(filePath), { start: cursorStart, end: cursorEnd });

    const idScan = compactEagerEventIdsAst(res.code, filePath, { emitEdits: false });
    const idStart = eventIds.length;
    for (const idStr of idScan.ids) {
      eventIds.push(idStr);
    }
    fileIdRanges.set(path.basename(filePath), { start: idStart, end: eventIds.length });

    for (const rem of remainingCalls) {
      registerFinalText(localTable[rem.idx]);
    }
    for (const text of localTable) {
      registerFinalText(text);
    }
  }

  const registerExtraProse = (filePath, minLength) => {
    if (!isExistingFile(filePath)) return 0;
    fileBaseOffsets.set(path.basename(filePath), table.length);
    const res = transformPlayRuntimeProseAst(fs.readFileSync(filePath, 'utf-8'), filePath, {
      table,
      indexByText,
      ...(minLength !== undefined ? { minLength } : {}),
    });
    totalExtracted += res.extractedCount;
    return res.extractedCount;
  };
  let totalPlayProseExtracted = 0;
  for (const filePath of playProseFiles) totalPlayProseExtracted += registerExtraProse(filePath);
  if (hasDir) {
    registerExtraProse(path.join(investorLifeDir, 'hub-deck-decorations.ts'), MIN_HUB_DECK_PROSE_LENGTH);
    registerExtraProse(path.join(investorLifeDir, 'choice-helpers.ts'));
  }

  const eventStrings = [...eventStrCounts.entries()]
    .filter(([str, cnt]) => cnt >= 3 && cnt * (str.length - 4) > str.length + 4)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([str]) => str);
  const eventStringsMap = new Map(eventStrings.map((str, i) => [str, i]));

  const dioramaStrCounts = new Map();
  const dioramaBirthStrCounts = new Map();
  if (isExistingDir(investorLifeDir)) {
    for (const name of fs.readdirSync(investorLifeDir).sort()) {
      const fp = path.join(investorLifeDir, name);
      if (!isExistingFile(fp)) continue;
      const cleanFp = fp.replace(/\\/g, '/');
      if (DIORAMA_SHARED_STRINGS_FILE_RE.test(cleanFp)) {
        collectEligibleDioramaStrings(fs.readFileSync(fp, 'utf-8'), fp, dioramaStrCounts);
      } else if (DIORAMA_BIRTH_STRINGS_FILE_RE.test(cleanFp)) {
        collectEligibleDioramaStrings(fs.readFileSync(fp, 'utf-8'), fp, dioramaBirthStrCounts);
      }
    }
  }
  const rankSharedStrings = (countsMap) =>
    [...countsMap.entries()]
      .filter(([str, cnt]) => cnt >= 3 && cnt * (str.length - 4) > str.length + 4)
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .map(([str]) => str);
  const dioramaStrings = rankSharedStrings(dioramaStrCounts);
  const dioramaStringsMap = new Map(dioramaStrings.map((str, i) => [str, i]));
  const dioramaBirthStrings = rankSharedStrings(dioramaBirthStrCounts);
  const dioramaBirthStringsMap = new Map(dioramaBirthStrings.map((str, i) => [str, i]));

  const jsonSource = encodeEventCopyPayload(table);
  const hash = crypto.createHash('sha256').update(jsonSource).digest('hex').slice(0, 8);
  const assetFileName = `_astro/event-copy.${hash}.json`;
  const assetUrl = `/${assetFileName}`;

  let prunedTuningConfig = null;
  if (rawTuning && foldedWeightIds.size > 0) {
    const remainingOverrides = {};
    for (const [k, v] of Object.entries(eventWeightOverrides ?? {})) {
      if (!foldedWeightIds.has(k)) {
        remainingOverrides[k] = v;
      }
    }
    prunedTuningConfig = {
      ...rawTuning,
      eventWeightOverrides: remainingOverrides,
    };
  }

  return {
    files,
    playProseFiles,
    fileCursorRanges,
    fileIdRanges,
    eventIds,
    fileBaseOffsets,
    eventStrings,
    eventStringsMap,
    dioramaStrings,
    dioramaStringsMap,
    dioramaBirthStrings,
    dioramaBirthStringsMap,
    eventWeightOverrides,
    foldedWeightIds,
    prunedTuningConfig,
    isGeneratedEventsEmpty,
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
  const safeOptions = options && typeof options === 'object' ? options : {};
  const explicitInvestorLifeDir = safeOptions.investorLifeDir ?? null;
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
    resolveId(id) {
      if (
        id === EVENT_STRINGS_VIRTUAL_ID ||
        id === DIORAMA_STRINGS_VIRTUAL_ID ||
        id === DIORAMA_BIRTH_STRINGS_VIRTUAL_ID
      ) {
        return id;
      }
      return null;
    },
    load(id) {
      if (id === DIORAMA_STRINGS_VIRTUAL_ID) {
        if (!manifest) {
          manifest = buildInvestorLifeEventCopyManifest(resolvedInvestorLifeDir);
        }
        return manifest.dioramaStrings.length === 0
          ? 'export const __ilDs = [];'
          : `export const __ilDs = ${JSON.stringify(manifest.dioramaStrings.join(' '))}.split(' ');`;
      }
      if (id === DIORAMA_BIRTH_STRINGS_VIRTUAL_ID) {
        if (!manifest) {
          manifest = buildInvestorLifeEventCopyManifest(resolvedInvestorLifeDir);
        }
        return manifest.dioramaBirthStrings.length === 0
          ? 'export const __ilDb = [];'
          : `export const __ilDb = ${JSON.stringify(manifest.dioramaBirthStrings.join(' '))}.split(' ');`;
      }
      if (id === EVENT_STRINGS_VIRTUAL_ID) {
        if (!manifest) {
          manifest = buildInvestorLifeEventCopyManifest(resolvedInvestorLifeDir);
        }
        const { encoded, encodedExtra, dict, codes } = encodeCompactIdTable(
          manifest.eventIds,
          manifest.eventStrings,
        );
        if (dict.length === 0) {
          const sExpr =
            manifest.eventStrings.length === 0
              ? '[]'
              : `${JSON.stringify(manifest.eventStrings.join(' '))}.split(' ')`;
          const iExpr =
            manifest.eventIds.length === 0
              ? '[]'
              : `${JSON.stringify(manifest.eventIds.join(' '))}.split(' ')`;
          return `export const __ilS = ${sExpr};\nexport const __ilI = ${iExpr};`;
        }
        const sExpr =
          manifest.eventStrings.length === 0 ? '[]' : `__u(${JSON.stringify(encodedExtra)})`;
        const iExpr = manifest.eventIds.length === 0 ? '[]' : `__u(${JSON.stringify(encoded)})`;
        const codeClass = escapeRegexCharClass(codes);
        return `const __d = ${JSON.stringify(dict.join(' '))}.split(' ');\nconst __u = (s) => s.replace(/[${codeClass}]/g, (c) => __d[${JSON.stringify(codes)}.indexOf(c)]).split(' ');\nexport const __ilS = ${sExpr};\nexport const __ilI = ${iExpr};`;
      }
      return null;
    },
    transform(code, id, transformOptions) {
      if (!isBuildCommand || isSsrContext(this, transformOptions) || typeof code !== 'string' || typeof id !== 'string') return null;
      if (!manifest) {
        manifest = buildInvestorLifeEventCopyManifest(resolvedInvestorLifeDir);
      }
      const cleanId = id.replace(/\\/g, '/').split('?')[0];

      if (EVENT_COPY_RUNTIME_FILE_RE.test(cleanId)) {
        const res = injectEventCopyRuntimeManifest(code, manifest, resolvedBase);
        if (!res.changed) return null;
        return { code: res.code, map: null };
      }

      if (TUNING_RUNTIME_FILE_RE.test(cleanId) && manifest.prunedTuningConfig) {
        const res = transformTuningRuntimeSource(code, manifest.prunedTuningConfig);
        return res.changed ? { code: res.code, map: null } : null;
      }
      if (GENERATED_EVENTS_RUNTIME_FILE_RE.test(cleanId) && manifest.isGeneratedEventsEmpty) {
        return { code: 'export const GENERATED_LIFE_EVENTS = [];\n', map: null };
      }

      if (INVESTOR_LIFE_EVENT_FILE_RE.test(cleanId)) {
        const baseName = path.basename(cleanId);
        const res = transformEventModuleAst(code, cleanId, {
          indexByText: manifest.indexByText,
          extractProse: true,
          compactStructure: true,
          cursorRange: manifest.fileCursorRanges?.get(baseName) ?? null,
          idRange: manifest.fileIdRanges?.get(baseName) ?? null,
          expectedEventIds: manifest.eventIds,
          sharedStringsMap: manifest.eventStringsMap,
          eventWeightOverrides: manifest.eventWeightOverrides,
        });
        if (!res.changed) return null;
        return { code: res.code, map: null };
      }

      if (INVESTOR_LIFE_PLAY_PROSE_FILE_RE.test(cleanId)) {
        const res = transformPlayRuntimeProseAst(code, cleanId, {
          indexByText: manifest.indexByText,
          baseOffset: manifest.fileBaseOffsets?.get(path.basename(cleanId)),
        });
        let nextCode = res.code;
        let changed = res.changed;
        if (HUB_ACTIONS_STRUCT_COMPACT_RE.test(cleanId)) {
          const structRes = compactEventModuleStructureAst(nextCode, cleanId, {
            hoistSharedStrings: true,
          });
          if (structRes.usedHelpers.size > 0) {
            const ordered = PACK_HELPER_IMPORT_ORDER.filter((name) => structRes.usedHelpers.has(name));
            nextCode = `import { ${ordered.join(', ')} } from './event-pack-helpers.js';\n${structRes.code}`;
            changed = true;
          }
        }
        if (DIORAMA_SHARED_STRINGS_FILE_RE.test(cleanId)) {
          const dioRes = compactDioramaPaletteAst(nextCode, cleanId, {
            compactPalette: DIORAMA_PALETTE_COMPACT_FILE_RE.test(cleanId),
            sharedStringsMap: manifest.dioramaStringsMap,
            sharedStringsVirtualId: DIORAMA_STRINGS_VIRTUAL_ID,
          });
          if (dioRes.changed) {
            nextCode = dioRes.code;
            changed = true;
          }
        }
        if (!changed) return null;
        return { code: nextCode, map: null };
      }

      if (
        DIORAMA_PALETTE_COMPACT_FILE_RE.test(cleanId) ||
        DIORAMA_SHARED_STRINGS_FILE_RE.test(cleanId) ||
        DIORAMA_BIRTH_STRINGS_FILE_RE.test(cleanId)
      ) {
        const isStageShared = DIORAMA_SHARED_STRINGS_FILE_RE.test(cleanId);
        const isBirthShared = DIORAMA_BIRTH_STRINGS_FILE_RE.test(cleanId);
        const res = compactDioramaPaletteAst(code, cleanId, {
          compactPalette: DIORAMA_PALETTE_COMPACT_FILE_RE.test(cleanId),
          sharedStringsMap: isStageShared
            ? manifest.dioramaStringsMap
            : isBirthShared
              ? manifest.dioramaBirthStringsMap
              : null,
          sharedStringsVirtualId: isBirthShared
            ? DIORAMA_BIRTH_STRINGS_VIRTUAL_ID
            : DIORAMA_STRINGS_VIRTUAL_ID,
        });
        if (!res.changed) return null;
        return { code: res.code, map: null };
      }

      if (HUB_DECK_PROSE_FILE_RE.test(cleanId)) {
        const res = transformPlayRuntimeProseAst(code, cleanId, {
          indexByText: manifest.indexByText,
          minLength: MIN_HUB_DECK_PROSE_LENGTH,
          baseOffset: manifest.fileBaseOffsets?.get(path.basename(cleanId)),
        });
        if (!res.changed) return null;
        return { code: res.code, map: null };
      }

      if (CHOICE_HELPERS_PROSE_FILE_RE.test(cleanId)) {
        const res = transformPlayRuntimeProseAst(code, cleanId, {
          indexByText: manifest.indexByText,
          baseOffset: manifest.fileBaseOffsets?.get(path.basename(cleanId)),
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
