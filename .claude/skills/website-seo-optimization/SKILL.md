---
name: website-seo-optimization
description: SEO técnico y metadatos del frontend de Intelligence (P1). Úsala al tocar index.html, títulos de página, metadatos, favicon, robots o páginas públicas como /login.
---

# SEO técnico y metadatos

La app es una SPA privada tras login. El SEO aplica solo a superficies públicas (`/login`) y a metadatos generales. La landing vive en otro repo y no se toca.

## Reglas

- `index.html`: `lang="es"`, `charset`, `viewport`, `color-scheme: dark`, `theme-color` `#010101`, favicon SVG (`/favicon.svg`, logo modo graphite), `title` y `meta description` honestos (ver `marketing-copy-integrity`).
- Título por ruta: cada vista actualiza `document.title` con el hook `useDocumentTitle` de `@/shared` con formato `"<Vista> · Intelligence"`. Nunca incluir datos sensibles (nombre de issue privado sí es visible al usuario, pero no IDs internos).
- Rutas privadas: `<meta name="robots" content="noindex, nofollow">` en `index.html`. `public/robots.txt` con `Disallow: /` salvo decisión contraria.
- Open Graph mínimo (`og:title`, `og:description`, `og:image` SVG/PNG ligero de marca) solo si se decide indexar `/login`.
- Sin scripts de analítica de terceros sin decisión explícita.
