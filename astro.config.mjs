// @ts-check
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';

// https://astro.build/config
export default defineConfig({
  site: 'https://subq.dev',
  integrations: [preact()],
  server: { port: 4321, host: true },
  vite: {
    build: {
      target: 'es2022',
    },
  },
});
