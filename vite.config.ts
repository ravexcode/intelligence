import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import preact from "@preact/preset-vite";
import { fileURLToPath, URL } from "node:url";

import { metaFor, NOT_FOUND, PAGES, type PageMeta } from "./src/pages/meta.ts";

const MARK = "<!--page-meta-->";

function metaTags({ title, description }: PageMeta): string {
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="es_MX" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
  ].join("\n    ");
}

/**
 * One HTML file per public page, each with its own title and description, plus
 * 404.html, which the host serves with a real 404 status.
 */
function pageHtml(): Plugin {
  return {
    name: "page-html",
    enforce: "post",
    transformIndexHtml: {
      order: "post",
      // The build keeps the mark until every page has its own copy.
      handler: (html, ctx) => (ctx.server ? html.replace(MARK, metaTags(metaFor(ctx.originalUrl ?? "/"))) : html),
    },
    generateBundle(_options, bundle) {
      const index = bundle["index.html"];
      if (index?.type !== "asset") return;
      const template = String(index.source);
      if (!template.includes(MARK)) this.error("index.html has no page-meta mark");
      index.source = template.replace(MARK, metaTags(PAGES["/"]));
      for (const [path, meta] of Object.entries(PAGES)) {
        if (path !== "/") this.emitFile({ type: "asset", fileName: `${path.slice(1)}.html`, source: template.replace(MARK, metaTags(meta)) });
      }
      const notFound = `${metaTags(NOT_FOUND)}\n    <meta name="robots" content="noindex" />`;
      this.emitFile({ type: "asset", fileName: "404.html", source: template.replace(MARK, notFound) });
    },
  };
}

export default defineConfig({
  plugins: [preact(), pageHtml()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { port: 5173, strictPort: true },
  build: { sourcemap: false, target: "es2022" },
  test: {
    environment: "happy-dom",
    globals: true,
    include: ["test/**/*.test.{ts,tsx}"],
    setupFiles: ["test/setup.ts"],
  },
});
