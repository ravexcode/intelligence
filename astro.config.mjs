// @ts-check
import { readdirSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';

/**
 * Serves every page in Spanish under `/es` from the same file. Pages read the
 * locale from the URL with `useI18n(Astro.url)`.
 * @returns {import('astro').AstroIntegration}
 */
const spanishRoutes = () => ({
  name: 'spanish-routes',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      for (const file of readdirSync('./src/pages', { recursive: true, encoding: 'utf8' })) {
        if (!file.endsWith('.astro')) continue;
        const page = file.replaceAll('\\', '/');
        const route = page.replace(/\.astro$/, '').replace(/(^|\/)index$/, '');
        injectRoute({ pattern: route ? `/es/${route}` : '/es', entrypoint: `./src/pages/${page}` });
      }
    },
  },
});

// https://astro.build/config
export default defineConfig({
  site: 'https://subq.dev',
  integrations: [preact(), spanishRoutes()],
  server: { port: 4321, host: true },
  vite: {
    build: {
      target: 'es2022',
    },
  },
});
