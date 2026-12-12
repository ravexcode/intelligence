---
name: website-seo-optimization
description: SEO técnico y metadatos del frontend de Intelligence (P1). Úsala al tocar index.html, títulos de página, metadatos, favicon, robots o páginas públicas.
---

# SEO técnico y metadatos

Todas las páginas del sitio son públicas e indexables.

## Reglas

- Título y descripción de cada página viven en `src/pages/meta.ts`. El build escribe un HTML por ruta con ellos y `404.html`, que el hosting sirve con estado 404. Una ruta nueva se añade ahí y en `src/routes.tsx`.
- Descripción propia por página, de 160 caracteres como máximo y honesta (ver `marketing-copy-integrity`).
- `index.html`: `lang="es"`, `charset`, `viewport`, `color-scheme: dark`, `theme-color` `#010101` y favicon SVG.
- Sin URL canónica ni `og:image` hasta que se confirme el dominio.
- Sin scripts de analítica de terceros sin decisión explícita.
