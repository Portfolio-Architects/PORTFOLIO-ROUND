import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { transform as esbuildTransform } from 'esbuild';
import { investorLifeEventCopyPlugin } from '../../scripts/investor-life-event-copy-plugin.mjs';

/**
 * React 19's react-dom/server.browser references MessageChannel at module init,
 * which throws in Cloudflare Workers (workerd). Aliasing to react-dom/server.edge
 * during production builds resolves this cleanly for Cloudflare Pages Functions.
 */
function react19CloudflareEdgeAlias() {
  return {
    name: 'react19-cloudflare-edge-alias',
    config(_config, env) {
      if (env.command === 'build') {
        return {
          resolve: {
            alias: {
              'react-dom/server': 'react-dom/server.edge',
            },
          },
        };
      }
      return {};
    },
  };
}

const SSR_PROD_EDITOR_STUB_PREFIX = '\0round-ssr-editor-stub:';
const SSR_PROD_EDITOR_TARGET_RE =
  /\/src\/(?:components\/(InlineCommentEditor|InlineCommentEditorUi|BriefingEditorModal|CompanyProfileEditorModal)|lib\/share\/(sector-flow-card-canvas|web-share)|lib\/tools\/(quick-share-runner))(?:\.(?:tsx|ts|jsx|js|mjs))?$/;

const SSR_PROD_EDITOR_STUBS = new Map([
  ['InlineCommentEditor', 'export function InlineCommentEditor() { return null; }\n'],
  [
    'InlineCommentEditorUi',
    [
      'export const INLINE_EDIT_TABS_TABLE = [];',
      "export const INLINE_COMPACT_INPUT_CLASS = '';",
      "export const INLINE_SELECT_CLASS = '';",
      "export const INLINE_LABEL_CLASS = '';",
      "export const INLINE_RAW_TEXTAREA_CLASS = '';",
      "export async function fetchEditorPreviewHtml() { return ''; }",
      'export function EditorSanitizedPreview() { return null; }',
      'export function InlineEditorTabsHeader() { return null; }',
      'export function InlineEditFooter() { return null; }',
      '',
    ].join('\n'),
  ],
  ['BriefingEditorModal', 'export default function BriefingEditorModal() { return null; }\n'],
  ['CompanyProfileEditorModal', 'export default function CompanyProfileEditorModal() { return null; }\n'],
  [
    'sector-flow-card-canvas',
    "export async function renderSectorFlowCardPngDataUrl() { return ''; }\n",
  ],
  [
    'web-share',
    [
      'export function isMobileNativeSharePreferred() { return false; }',
      "export async function shareTextOrCopy() { return 'failed'; }",
      'export function dataUrlToPngBlob() { return null; }',
      'export function downloadPngDataUrl() {}',
      "export async function shareImageOrDownload() { return 'failed'; }",
      "export const CANVAS_SANS_FONT = '';",
      "export const CANVAS_SERIF_FONT = '';",
      "export const CANVAS_MONO_FONT = '';",
      'export async function waitForCanvasFonts() {}',
      'export function drawRoundedRect() {}',
      'export function setFittedCanvasFont() { return 0; }',
      'export function drawRoundBrandHeader() {}',
      'export function drawHorizontalRule() {}',
      'export async function createEditorialCardCanvas() { return { canvas: null, ctx: null }; }',
      'export function drawEditorialCardFooter() {}',
      'export function wrapCanvasTextLines() { return []; }',
      '',
    ].join('\n'),
  ],
  [
    'quick-share-runner',
    [
      'export async function runQuickShareFromButton() {}',
      'export async function runPrivacyCopyFromButton() {}',
      '',
    ].join('\n'),
  ],
]);

/**
 * Replaces browser-only admin editor and share/canvas runtime modules with tiny
 * no-op stubs strictly during production SSR builds so Cloudflare Worker bundles
 * never ship dead editor UI or Canvas/WebShare/Clipboard runtime code.
 * Strictly inactive on client builds, `astro dev`, and Vitest.
 */
function roundSsrProdEditorStub() {
  let isBuildCommand = false;
  let isSsrBuild = false;

  const isProdSsrContext = (pluginCtx, hookOptions) => {
    if (!isBuildCommand || !isSsrBuild) return false;
    if (pluginCtx?.environment && pluginCtx.environment.name === 'client') return false;
    if (hookOptions?.ssr === false) return false;
    return true;
  };

  const matchStubKey = (source, importer) => {
    if (typeof source !== 'string' || source.length === 0) return null;
    if (source.startsWith(SSR_PROD_EDITOR_STUB_PREFIX)) {
      const key = source.slice(SSR_PROD_EDITOR_STUB_PREFIX.length);
      return SSR_PROD_EDITOR_STUBS.has(key) ? key : null;
    }
    const cleanSource = source.split('?')[0].split('#')[0].replace(/\\/g, '/');
    let candidate;
    if (cleanSource.startsWith('.')) {
      if (typeof importer !== 'string' || importer.length === 0) return null;
      const cleanImporter = importer.split('?')[0].split('#')[0].replace(/\\/g, '/');
      candidate = path.resolve(path.dirname(cleanImporter), cleanSource).replace(/\\/g, '/');
    } else if (/^(?:[a-zA-Z]:)?\//.test(cleanSource)) {
      candidate = cleanSource;
    } else {
      return null;
    }
    const match = SSR_PROD_EDITOR_TARGET_RE.exec(candidate);
    return match ? (match[1] ?? match[2] ?? match[3] ?? null) : null;
  };

  return {
    name: 'round-ssr-prod-editor-stub',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      isBuildCommand = config.command === 'build' && config.isProduction !== false;
      isSsrBuild = Boolean(config.build?.ssr);
    },
    resolveId(source, importer, options) {
      if (!isProdSsrContext(this, options)) return null;
      const key = matchStubKey(source, importer);
      return key ? `${SSR_PROD_EDITOR_STUB_PREFIX}${key}` : null;
    },
    load(id, options) {
      if (!isProdSsrContext(this, options)) return null;
      const key = matchStubKey(id);
      return key ? (SSR_PROD_EDITOR_STUBS.get(key) ?? null) : null;
    },
  };
}

/**
 * Coalesces strictly co-loaded or strictly lazy browser chunks to eliminate
 * cross-chunk gzip fragmentation and extra HTTP waterfalls without ever
 * touching Cloudflare Worker SSR builds or pulling lazy code into eager routes.
 */
function roundClientChunkCoalescing() {
  let isSsrBuild = false;
  return {
    name: 'round-client-chunk-coalescing',
    enforce: 'post',
    configResolved(config) {
      isSsrBuild = Boolean(config.build?.ssr);
    },
    outputOptions(options) {
      if (isSsrBuild || (this.environment && this.environment.name !== 'client')) {
        return options;
      }
      const prevManualChunks = options.manualChunks;
      return {
        ...options,
        manualChunks(id, meta) {
          if (typeof prevManualChunks === 'function') {
            const prev = prevManualChunks(id, meta);
            if (prev) return prev;
          }
          const clean = id.replace(/\\/g, '/');
          // 0. Tiny Vite preload helper kept outside react-core so zero-React progressive scripts never pull React
          if (clean.includes('vite/preload-helper')) {
            return 'vite-preload';
          }
          // 1. React runtime core + tiny cross-route editorial utilities (18/18 route importers already load react-core)
          if (
            clean.includes('/node_modules/react/') ||
            clean.includes('/node_modules/react-dom/') ||
            clean.includes('/node_modules/scheduler/') ||
            clean.includes('/node_modules/@astrojs/react/') ||
            clean.endsWith('/src/lib/analytics-events.ts') ||
            clean.endsWith('/src/lib/clipboard.ts') ||
            clean.endsWith('/src/lib/share/web-share.ts') ||
            clean.endsWith('/src/lib/share/share-codec-core.ts') ||
            clean.endsWith('/src/lib/tools/format-krw.ts') ||
            clean.endsWith('/src/components/AdSlotInline.tsx') ||
            clean.endsWith('/src/components/FeedCompanyLinks.tsx') ||
            clean.endsWith('/src/lib/feed-filter.ts') ||
            clean.includes('/packages/shared/dist/')
          ) {
            return 'react-core';
          }
          // 2. Editorial PNG card renderers (coalesced with home-dashboard; still ~63 KB << 90 KB cap)
          if (
            clean.endsWith('/src/lib/tools/share-card-canvas.ts') ||
            clean.endsWith('/src/lib/share/briefing-card-canvas.ts') ||
            clean.endsWith('/src/lib/share/sector-flow-card-canvas.ts')
          ) {
            return 'home-dashboard';
          }
          if (
            clean.endsWith('/src/lib/investor-life/share-card-canvas.ts') ||
            clean.endsWith('/src/lib/investor-life/share-card-chart-canvas.ts')
          ) {
            return 'investor-life-share-card';
          }
          // 3. Lazy admin editor suite (loaded strictly on ?edit=1 authenticated session or admin edit modal)
          if (
            clean.includes('/src/components/InlineComment') ||
            clean.includes('/src/components/inline-comment-editor-helpers') ||
            clean.includes('/src/components/InlineBlockEditors') ||
            clean.includes('/src/components/ChartInlineEditor') ||
            clean.includes('/src/components/TableInlineEditor') ||
            clean.includes('/src/components/BriefingEditor') ||
            clean.includes('/src/components/CompanyProfileEditorModal') ||
            clean.includes('/src/lib/inline-markdown-') ||
            clean.endsWith('/src/lib/selection-anchor.ts')
          ) {
            return 'editor-suite';
          }
          // 4a. Investor-Life initial birth shell (strictly birth-paint modules; excludes play/epilogue diorama & narrative)
          if (
            clean === '\0il-diorama-birth-strings' ||
            clean.endsWith('/src/lib/investor-life/event-copy-runtime.ts') ||
            clean.endsWith('/src/lib/investor-life/client-runtime.ts') ||
            clean.endsWith('/src/lib/investor-life/birth.ts') ||
            clean.endsWith('/src/lib/investor-life/birth-backdrop.ts') ||
            clean.endsWith('/src/lib/investor-life/birth-preview.ts') ||
            clean.endsWith('/src/lib/investor-life/archive-storage.ts') ||
            clean.endsWith('/src/lib/investor-life/legacy-v1-ending-titles.ts') ||
            clean.endsWith('/src/lib/investor-life/era-birth-helpers.ts') ||
            clean.endsWith('/src/lib/investor-life/scene-art-birth.ts') ||
            clean.endsWith('/src/lib/investor-life/avatar-birth-core.ts') ||
            clean.endsWith('/src/lib/investor-life/avatar-catalog.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-country.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-character-outfits.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-outfit-details.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-character-svg.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-defs-svg.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-nursery-svg.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-portrait-svg.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-face-svg.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-hair-svg.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-svg-primitives.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-types.ts') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeSim.tsx') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeBirthStage.tsx') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeAvatarMaker.tsx') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeArchiveDrawer.tsx') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeChallengeBanner.tsx') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeScenePlate.tsx') ||
            clean.endsWith('/src/components/investor-life/InvestorLifePortraitSvg.tsx') ||
            clean.endsWith('/src/components/investor-life/EpilogueErrorBoundary.tsx') ||
            clean.endsWith('/src/components/investor-life/useInvestorLifeLifecycleEffects.ts') ||
            clean.endsWith('/src/components/investor-life/investor-life-ui-helpers.ts')
          ) {
            return 'investor-life-birth';
          }
          // 4b. Investor-Life lazy diorama room & shared narrative helpers (loaded ONLY after Start click or Epilogue)
          if (
            clean === '\0il-diorama-strings' ||
            clean.endsWith('/src/lib/investor-life/avatar-diorama.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-regional-skyline.ts') ||
            clean.endsWith('/src/lib/investor-life/appearance-evolution.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-album.ts') ||
            clean.endsWith('/src/lib/investor-life/habit-traces.ts') ||
            clean.endsWith('/src/lib/investor-life/status-axes.ts') ||
            clean.endsWith('/src/lib/investor-life/era-context.ts') ||
            clean.endsWith('/src/lib/investor-life/scene-art.ts') ||
            clean.endsWith('/src/lib/investor-life/cumulative-ledger.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-room-defs-svg.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-character-poses.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-crowd-svg.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-habit-props-svg.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-svg-builder.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-room-props-svg.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-country-themes.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-stage-locations.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-fx-svg.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-venues-edu-lab.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-venues-finance.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-venues-life-future.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-venues-social.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-sky-lighting.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-venues-shared.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-venues-work.ts') ||
            clean.endsWith('/src/lib/investor-life/diorama-venues-life.ts') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeDioramaSvg.tsx') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeLedgerPanels.tsx')
          ) {
            return 'investor-life-stage-shared';
          }
          // 4c. Investor-Life play runtime helpers (loaded together on play start, never on initial birth paint)
          if (
            /\/src\/lib\/investor-life\/engine-core(?:-[^/]+)?\.ts$/.test(clean) ||
            clean.endsWith('/src/lib/investor-life/event-pack-helpers.ts') ||
            clean.endsWith('/src/lib/investor-life/event-pack-utils.ts') ||
            clean.endsWith('/src/lib/investor-life/relationships.ts') ||
            clean.endsWith('/src/lib/investor-life/story-immersion.ts') ||
            clean.endsWith('/src/lib/investor-life/play-runtime-entry.ts')
          ) {
            return 'play-runtime-entry';
          }
          // 4d. Investor-Life epilogue + growth album (loaded strictly lazily on age>=50 / completion; isolates EpilogueErrorBoundary)
          if (
            clean.endsWith('/src/components/investor-life/InvestorLifeEpilogueStage.tsx') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeEpilogueReviewGrid.tsx') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeGrowthAlbum.tsx') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeChart.tsx') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeEpilogueStats.tsx') ||
            clean.endsWith('/src/components/investor-life/InvestorLifeChallengeComparison.tsx') ||
            clean.endsWith('/src/components/investor-life/investor-life-chart-geometry.ts')
          ) {
            return 'investor-life-epilogue';
          }
          // 4e. Co-loaded Investor-Life event packs (always fetched together in Promise.all after event-copy loads)
          if (
            clean === '\0il-event-strings' ||
            clean.endsWith('/src/lib/investor-life/event-pack-early.ts') ||
            clean.endsWith('/src/lib/investor-life/event-pack-life.ts') ||
            /\/src\/lib\/investor-life\/(?:events-|opening-events-)[^/]+\.ts$/.test(clean)
          ) {
            return 'event-packs';
          }
          // 5. Editorial browse & reading islands (/, /research, /briefings/*, /companies/* share editorial chrome & charts; coalescing eliminates cross-route chunk fragmentation & HTTP waterfalls while staying ~60 KB << 90 KB cap)
          if (
            clean.endsWith('/src/components/HomeDashboard.tsx') ||
            clean.endsWith('/src/components/SignatureDonut.tsx') ||
            clean.endsWith('/src/components/SignatureDonutSummary.tsx') ||
            clean.endsWith('/src/components/SignatureDonutLegend.tsx') ||
            clean.endsWith('/src/components/SectorFlowBubbles.tsx') ||
            clean.endsWith('/src/components/SectorHoldingsBubbles.tsx') ||
            clean.endsWith('/src/components/SectorHoldingsLegend.tsx') ||
            clean.endsWith('/src/components/SectorHoldingsSummary.tsx') ||
            clean.endsWith('/src/components/CircularBubbleItem.tsx') ||
            clean.endsWith('/src/components/ProportionLegendList.tsx') ||
            clean.endsWith('/src/components/SectorBoardStatCells.tsx') ||
            clean.endsWith('/src/components/PerTermPopover.tsx') ||
            clean.endsWith('/src/components/useSectorHoldingsDrilldown.ts') ||
            clean.endsWith('/src/components/SectorTrendChart.tsx') ||
            clean.endsWith('/src/lib/sector-trend-shared.ts') ||
            clean.endsWith('/src/lib/sector-holdings-shared.ts') ||
            clean.endsWith('/src/components/UnifiedFeed.tsx') ||
            clean.endsWith('/src/components/share/SectorFlowShareBar.tsx') ||
            clean.endsWith('/src/components/ResearchArchive.tsx') ||
            clean.endsWith('/src/components/ResearchArchiveCard.tsx') ||
            clean.endsWith('/src/components/ResearchPerspectivesSection.tsx') ||
            clean.endsWith('/src/components/ResearchCompanyDirectory.tsx') ||
            clean.endsWith('/src/components/ConnectionFlowMap.tsx') ||
            clean.endsWith('/src/lib/article-reading-ux.ts') ||
            clean.endsWith('/src/lib/usd-krw-converter.ts') ||
            clean.endsWith('/src/lib/scenario-comparison.ts') ||
            clean.endsWith('/src/lib/stock-rsi-geometry.ts') ||
            clean.endsWith('/src/components/BriefingInlineEditor.tsx') ||
            clean.endsWith('/src/components/ScenarioFlipCard.tsx') ||
            clean.endsWith('/src/lib/stock-chart-client-cache.ts') ||
            clean.endsWith('/src/components/StockRsiChart.tsx') ||
            clean.endsWith('/src/components/CompanyWorkspace.tsx')
          ) {
            return 'home-dashboard';
          }
          // 6a. Lightweight zero-React progressive controller for SSR calculators (~3.5 KB gz)
          if (
            clean.endsWith('/src/lib/tools/q1-progressive-client.ts') ||
            clean.endsWith('/src/lib/tools/quick-share-runner.ts') ||
            clean.endsWith('/src/lib/tools/q1-share-dom.ts')
          ) {
            return 'q1-progressive';
          }
          // 6b. Calculator suite chunk (existing interactive /tools/* React islands + shared result/share shell)
          if (
            clean.includes('/src/components/tools/UsStock') ||
            clean.includes('/src/components/tools/TaxSaving') ||
            clean.endsWith('/src/components/tools/ToolMobileStickyBar.tsx') ||
            clean.endsWith('/src/components/tools/ToolQuickShareBar.tsx') ||
            clean.endsWith('/src/components/tools/ToolResultPanel.tsx') ||
            clean.endsWith('/src/components/tools/ToolSharedBenchmarkBanner.tsx') ||
            clean.endsWith('/src/components/tools/ToolSharedUi.tsx') ||
            clean.endsWith('/src/lib/tools/us-stock-tax.ts') ||
            clean.endsWith('/src/lib/tools/us-stock-tax-reverse.ts') ||
            clean.endsWith('/src/lib/tools/tax-saving-accounts.ts') ||
            clean.endsWith('/src/lib/tools/url-state.ts') ||
            clean.endsWith('/src/lib/tools/numeric-input.ts') ||
            clean.endsWith('/src/lib/tools/tool-client-helpers.ts') ||
            clean.endsWith('/src/lib/tools/ranking-stats.ts') ||
            clean.endsWith('/src/lib/tools/tool-progress.ts')
          ) {
            return 'tools-suite';
          }
          return undefined;
        },
        compact: true,
      };
    },
    async generateBundle(_options, bundle) {
      if (isSsrBuild || (this.environment && this.environment.name !== 'client')) {
        return;
      }
      await Promise.all(
        Object.values(bundle).map(async (item) => {
          if (item.type !== 'chunk' || !/\.(?:m?js|cjs)$/.test(item.fileName)) {
            return;
          }
          const res = await esbuildTransform(item.code, {
            loader: 'js',
            minifyWhitespace: true,
            minifySyntax: true,
            minifyIdentifiers: true,
            charset: 'utf8',
            legalComments: 'none',
            target: 'es2022',
            format: 'esm',
          });
          item.code = res.code;
        }),
      );
    },
  };
}

/**
 * Coalesces non-React SSR server library & data modules (`market-sector-server`) and
 * non-investor-life SSR tool/editorial components (`tools-ssr-shared`) into acyclic Worker
 * chunks and applies esbuild minification with keepNames: true (preserving function and
 * class names for Cloudflare Worker stack traces) to keep Worker bundle size within budget.
 */
function roundWorkerChunkCoalescing() {
  let isSsrBuild = false;
  return {
    name: 'round-worker-chunk-coalescing',
    enforce: 'post',
    configResolved(config) {
      isSsrBuild = Boolean(config.build?.ssr);
    },
    outputOptions(options) {
      if (this.environment?.name === 'client' || (!isSsrBuild && !this.environment)) {
        return options;
      }
      const prevManualChunks = options.manualChunks;
      return {
        ...options,
        manualChunks(id, meta) {
          if (typeof prevManualChunks === 'function') {
            const prev = prevManualChunks(id, meta);
            if (prev) return prev;
          }
          const clean = id.split('?')[0].replace(/\\/g, '/');
          if (
            clean.startsWith('\0') ||
            id.includes('?astro&type=') ||
            clean.includes('/node_modules/') ||
            SSR_PROD_EDITOR_TARGET_RE.test(clean) ||
            clean.includes('/src/lib/investor-life/') ||
            clean.includes('/src/data/investor-life/') ||
            clean.includes('/src/components/investor-life/')
          ) {
            return undefined;
          }
          if (
            clean.includes('/src/lib/') ||
            clean.includes('/src/data/tools/') ||
            clean.includes('/src/data/scenarios/')
          ) {
            return 'market-sector-server';
          }
          // Coalesce all non-investor-life tool & editorial SSR components into one acyclic
          // Worker chunk (explicit shared-tool paths kept for static contract assertions).
          if (
            clean.endsWith('/src/components/tools/ToolCompanionDiscovery.astro') ||
            clean.endsWith('/src/components/tools/ToolCompletionStrip.astro') ||
            clean.endsWith('/src/components/tools/ToolSocialLandingBanner.astro') ||
            clean.endsWith('/src/components/tools/ToolYearEndDeadlineStrip.astro') ||
            clean.endsWith('/src/components/tools/ToolSharedBenchmarkBanner.tsx') ||
            clean.endsWith('/src/components/tools/ToolMobileStickyBar.tsx') ||
            clean.endsWith('/src/components/tools/ToolQuickShareBar.tsx') ||
            clean.endsWith('/src/components/tools/ToolResultPanel.tsx') ||
            clean.endsWith('/src/components/tools/ToolSharedUi.tsx') ||
            clean.endsWith('/src/components/tools/Q1ToolFields.tsx') ||
            clean.endsWith('/src/components/tools/Q1ProgressiveScript.astro') ||
            clean.includes('/src/components/tools/') ||
            clean.includes('/src/components/')
          ) {
            return 'tools-ssr-shared';
          }
          return undefined;
        },
      };
    },
    async generateBundle(_options, bundle) {
      if (this.environment?.name === 'client' || (!isSsrBuild && !this.environment)) {
        return;
      }
      await Promise.all(
        Object.values(bundle).map(async (item) => {
          if (item.type !== 'chunk' || !/\.(?:m?js|cjs)$/.test(item.fileName)) {
            return;
          }
          const res = await esbuildTransform(item.code, {
            loader: 'js',
            minifyWhitespace: true,
            minifySyntax: true,
            minifyIdentifiers: true,
            keepNames: true,
            charset: 'utf8',
            legalComments: 'none',
            target: 'es2022',
            format: 'esm',
          });
          item.code = res.code;
        }),
      );
    },
  };
}

const investorLifeDir = fileURLToPath(new URL('./src/lib/investor-life', import.meta.url));

export default defineConfig({
  output: 'server',
  devToolbar: {
    enabled: false,
  },
  adapter: cloudflare({
    platformProxy: {
      enabled: true,
    },
    imageService: 'passthrough',
  }),
  integrations: [react()],
  vite: {
    ...(process.env.VITE_CACHE_DIR ? { cacheDir: process.env.VITE_CACHE_DIR } : {}),
    esbuild: {
      charset: 'utf8',
      legalComments: 'none',
    },
    build: {
      target: 'es2022',
    },
    plugins: [
      tailwindcss(),
      react19CloudflareEdgeAlias(),
      roundSsrProdEditorStub(),
      roundClientChunkCoalescing(),
      roundWorkerChunkCoalescing(),
      investorLifeEventCopyPlugin({ investorLifeDir }),
    ],
    ssr: {
      external: ['node:sqlite', 'node:fs', 'node:path', 'node:url', 'node:crypto'],
    },
  },
});
