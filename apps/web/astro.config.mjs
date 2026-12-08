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
    plugins: [tailwindcss(), react19CloudflareEdgeAlias()],
    ssr: {
      external: ['node:sqlite', 'node:fs', 'node:path', 'node:url', 'node:crypto'],
    },
  },
});
