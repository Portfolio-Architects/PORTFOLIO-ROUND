import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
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

/**
 * Coalesces strictly co-loaded or strictly lazy browser chunks to eliminate
 * cross-chunk gzip fragmentation and extra HTTP waterfalls without ever
 * touching Cloudflare Worker SSR builds or pulling lazy code into eager routes.
 */
function roundClientChunkCoalescing() {
  let isSsrBuild = false;
  return {
    name: 'round-client-chunk-coalescing',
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
          // 1. React runtime core + tiny cross-route editorial utilities (18/18 route importers already load react-core)
          if (
            clean.includes('/node_modules/react/') ||
            clean.includes('/node_modules/react-dom/') ||
            clean.includes('/node_modules/scheduler/') ||
            clean.includes('/node_modules/@astrojs/react/') ||
            clean.includes('vite/preload-helper') ||
            clean.endsWith('/src/lib/analytics-events.ts') ||
            clean.endsWith('/src/lib/clipboard.ts') ||
            clean.endsWith('/src/lib/share/share-codec-core.ts') ||
            clean.endsWith('/src/lib/tools/format-krw.ts') ||
            clean.endsWith('/src/components/AdSlotInline.tsx') ||
            clean.endsWith('/src/components/FeedCompanyLinks.tsx') ||
            clean.endsWith('/src/lib/feed-filter.ts') ||
            clean.includes('/packages/shared/dist/')
          ) {
            return 'react-core';
          }
          // 2. Strictly lazy editorial share & PNG card renderers (zero investor-life deps, loaded ONLY on Share click)
          if (
            clean.endsWith('/src/lib/share/web-share.ts') ||
            clean.endsWith('/src/lib/tools/share-card-canvas.ts') ||
            clean.endsWith('/src/lib/share/briefing-card-canvas.ts') ||
            clean.endsWith('/src/lib/share/sector-flow-card-canvas.ts')
          ) {
            return 'share-cards';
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
          // 5a. Editorial browse islands (/, /research, /connections share top-nav & feed UI; coalescing eliminates 2 fragmented chunks & cuts ~2.1 KiB gzip)
          if (
            clean.endsWith('/src/components/HomeDashboard.tsx') ||
            clean.endsWith('/src/components/SignatureDonut.tsx') ||
            clean.endsWith('/src/components/SignatureDonutSummary.tsx') ||
            clean.endsWith('/src/components/SignatureDonutLegend.tsx') ||
            clean.endsWith('/src/components/SectorFlowBubbles.tsx') ||
            clean.endsWith('/src/components/SectorHoldingsBubbles.tsx') ||
            clean.endsWith('/src/components/SectorHoldingsLegend.tsx') ||
            clean.endsWith('/src/components/SectorHoldingsSummary.tsx') ||
            clean.endsWith('/src/components/useSectorHoldingsDrilldown.ts') ||
            clean.endsWith('/src/components/SectorTrendChart.tsx') ||
            clean.endsWith('/src/lib/sector-trend-shared.ts') ||
            clean.endsWith('/src/lib/sector-holdings-shared.ts') ||
            clean.endsWith('/src/components/MarketPulseStrip.tsx') ||
            clean.endsWith('/src/components/ResearchArchive.tsx') ||
            clean.endsWith('/src/components/ConnectionFlowMap.tsx')
          ) {
            return 'home-dashboard';
          }
          // 5b. Article reading + stock chart + company workspace (briefing-reading & CompanyWorkspace already statically import stock-chart; eliminates 2 chunks & HTTP waterfall on /briefings/* and /companies/*)
          if (
            clean.endsWith('/src/lib/article-reading-ux.ts') ||
            clean.endsWith('/src/components/BriefingInlineEditor.tsx') ||
            clean.endsWith('/src/components/ScenarioFlipCard.tsx') ||
            clean.endsWith('/src/lib/stock-chart-client-cache.ts') ||
            clean.endsWith('/src/components/StockRsiChart.tsx') ||
            clean.endsWith('/src/components/CompanyWorkspace.tsx')
          ) {
            return 'briefing-reading';
          }
          // 6. Calculator suite chunk (/tools/us-stock-tax & /tools/tax-saving-accounts + shared result shell)
          if (
            clean.includes('/src/components/tools/UsStock') ||
            clean.includes('/src/components/tools/TaxSaving') ||
            clean.endsWith('/src/components/tools/ToolResultPanel.tsx') ||
            clean.endsWith('/src/components/tools/ToolSharedBenchmarkBanner.tsx') ||
            clean.endsWith('/src/components/tools/ToolSharedUi.tsx') ||
            clean.endsWith('/src/lib/tools/us-stock-tax.ts') ||
            clean.endsWith('/src/lib/tools/us-stock-tax-reverse.ts') ||
            clean.endsWith('/src/lib/tools/tax-saving-accounts.ts') ||
            clean.endsWith('/src/lib/tools/numeric-input.ts') ||
            clean.endsWith('/src/lib/tools/ranking-stats.ts') ||
            clean.endsWith('/src/lib/tools/tool-progress.ts')
          ) {
            return 'tools-suite';
          }
          return undefined;
        },
      };
    },
  };
}

/**
 * Coalesces strictly co-loaded market/sector server helper chunks in the
 * Cloudflare Worker SSR build to avoid cross-chunk gzip fragmentation.
 */
function roundWorkerChunkCoalescing() {
  let isSsrBuild = false;
  return {
    name: 'round-worker-chunk-coalescing',
    configResolved(config) {
      isSsrBuild = Boolean(config.build?.ssr);
    },
    outputOptions(options) {
      if (!isSsrBuild && (!this.environment || this.environment.name === 'client')) {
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
          if (
            clean.includes('/src/lib/sector-') ||
            clean.endsWith('/src/lib/yahoo-session.ts') ||
            clean.endsWith('/src/lib/market-pulse.ts') ||
            clean.endsWith('/src/lib/bounded-fetch.ts') ||
            clean.endsWith('/src/lib/stock-chart.ts')
          ) {
            return 'market-sector-server';
          }
          return undefined;
        },
      };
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
    build: {
      target: 'es2022',
    },
    plugins: [
      tailwindcss(),
      react19CloudflareEdgeAlias(),
      roundClientChunkCoalescing(),
      roundWorkerChunkCoalescing(),
      investorLifeEventCopyPlugin({ investorLifeDir }),
    ],
    ssr: {
      external: ['node:sqlite', 'node:fs', 'node:path', 'node:url', 'node:crypto'],
    },
  },
});
