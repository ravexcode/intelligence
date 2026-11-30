# Logo de Intelligence

Esta carpeta debe contener los archivos oficiales del logo (ver `docs/front.md` → "Logo en el Front"):

| Archivo                       | Uso                                                           |
| ----------------------------- | ------------------------------------------------------------- |
| `intelligence-logo.svg`       | Header (22px), favicon, estados vacíos. **Requerido.**        |
| `intelligence-logo-large.png` | 4096×4096 transparente, solo para materiales fuera de la app. |

Reglas: marca inclinada con la pieza mayor en Crimson 600 `#C23B3B` y el paralelogramo en Crimson 200 `#FFC8C3`,
fondo transparente; tamaño mínimo 48px; espacio libre mínimo del ancho del paralelogramo por lado; no deformar,
girar ni recolorear fuera de Crimson.

**Los archivos aún no están en el repo.** Mientras falte `intelligence-logo.svg`, el componente
`apps/frontend/src/app/ui/logo` muestra solo el wordmark "Intelligence" en Bevan (no se dibuja un logo inventado).
Al añadir el SVG aquí, el front lo usa automáticamente (se copia a `/brand/logo/` en el build).

También falta `BRAND-GUIDELINES.md` v3 en la raíz del repo; `brand/tokens.css` ya refleja la paleta de `docs/front.md`.
