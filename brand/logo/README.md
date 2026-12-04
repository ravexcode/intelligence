# Logo de Intelligence

Esta carpeta debe contener los archivos oficiales del logo (ver `docs/front.md` → "Logo en el Front"):

| Archivo                       | Uso                                                           |
| ----------------------------- | ------------------------------------------------------------- |
| `intelligence-logo.svg`       | Header (22px), favicon, estados vacíos. **Requerido.**        |
| `intelligence-logo-large.png` | 4096×4096 transparente, solo para materiales fuera de la app. |

Reglas: marca inclinada con la pieza mayor en Crimson 600 `#C23B3B` y el paralelogramo en Crimson 200 `#FFC8C3`,
fondo transparente; tamaño mínimo 48px; espacio libre mínimo del ancho del paralelogramo por lado; no deformar,
girar ni recolorear fuera de Crimson.

`intelligence-logo.svg` es el archivo oficial: el componente `apps/frontend/src/app/ui/logo` lo usa (se copia a
`/brand/logo/` en el build) y, si faltara, muestra solo el wordmark "Intelligence" en Poppins (no se dibuja un logo
inventado). También es el favicon (`apps/frontend/src/index.html`), donde no aplica el mínimo de 48px;
`apps/frontend/public/favicon.ico` se genera desde él y hay que regenerarlo si cambia:
`convert -background none -density 96 brand/logo/intelligence-logo.svg -define icon:auto-resize=48,32,16 apps/frontend/public/favicon.ico`.

`intelligence-logo-large.png` aún no está en el repo.

También falta `BRAND-GUIDELINES.md` v3 en la raíz del repo; `brand/tokens.css` ya refleja la paleta de `docs/front.md`.
