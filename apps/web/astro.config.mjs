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
 * Choice `detail` prose strings across `events-*.ts` (~93 KB raw / ~26 KB gzip)
 * are audited by Node static quality tests (`quality-rules.ts`) but are never
 * rendered in the browser UI or read by the runtime engine. Replacing them with
 * empty strings during client builds keeps source files intact while cutting
 * dead bytes from browser event-pack chunks.
 */
function stripUnusedInvestorLifeChoiceDetail() {
  const EVENT_FILE_RE = /\/lib\/investor-life\/events-[^/]+\.ts(?:\?.*)?$/;
  const DETAIL_LINE_RE = /^([ \t]*detail:\s*)(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")(,?[ \t]*)$/gm;
  return {
    name: 'strip-unused-investor-life-choice-detail',
    enforce: 'pre',
    transform(code, id, options) {
      if (options?.ssr) return null;
      const normalizedId = id.replace(/\\/g, '/');
      if (!EVENT_FILE_RE.test(normalizedId)) return null;
      const transformed = code.replace(DETAIL_LINE_RE, "$1''$2");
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
