import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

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
 * Choice `detail` and `unlockLabel` prose strings across `events-*.ts` (~95 KB raw / ~27 KB gzip)
 * are audited by Node static quality tests (`quality-rules.ts`) but are never
 * rendered in the browser UI or read by the runtime engine (rule-no-unlock-spoiler).
 * Replacing them during production builds keeps source files intact while cutting
 * dead bytes from browser event-pack chunks and the Cloudflare Worker bundle.
 */
function stripUnusedInvestorLifeChoiceDetail() {
  const EVENT_FILE_RE = /\/lib\/investor-life\/events-[^/]+\.ts(?:\?.*)?$/;
  const UNUSED_META_LINE_RE =
    /^[ \t]*(?:detail|unlockLabel):\s*(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"),?[ \t]*\r?\n/gm;
  return {
    name: 'strip-unused-investor-life-choice-detail',
    enforce: 'pre',
    transform(code, id) {
      const normalizedId = id.replace(/\\/g, '/');
      if (!EVENT_FILE_RE.test(normalizedId)) return null;
      const transformed = code.replace(UNUSED_META_LINE_RE, '');
      if (transformed === code) return null;
      return { code: transformed, map: null };
    },
  };
}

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
    plugins: [
      tailwindcss(),
      react19CloudflareEdgeAlias(),
      stripUnusedInvestorLifeChoiceDetail(),
    ],
    ssr: {
      external: ['node:sqlite', 'node:fs', 'node:path', 'node:url', 'node:crypto'],
    },
  },
});
