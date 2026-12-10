---
name: intelligence-design-system
description: Identidad visual V3.2 de Intelligence by Ravexcode (P0). Úsala antes de escribir CSS, crear o estilizar cualquier componente, usar el logo o elegir colores, tipografía, radios, espaciado o efectos liquid glass.
---

# Intelligence Design System V3.2

Ningún componente inventa un color, fuente, radio o sombra fuera de esta skill. Si falta un valor, usa el token más cercano y repórtalo. Nunca mezclar valores v3.

## Tokens (CSS custom properties en src/design-system/tokens.css)

Color base:
- `--bg-0` Void `#010101` (fondo). Nunca `#000000`.
- `--bg-1` Elevated `#171615`. `--panel-base` `#0B0A09`.
- `--accent` Signal Red `#E10600`. Único acento. Nunca un segundo color de acento.
- `--ink` Paper `#F3F1EC` (texto principal). `--ink-2` `#BFBDB9` (secundario). `--ink-3` `#A3A19D` (atenuado, eyebrow).
- `--border` `#242220`. `--border-strong` `#3A3835`.
- `--accent-text` `#FF4D42` (rojo para texto/detalles sobre oscuro, Crimson 400). `--logo-secondary` `#FFC8C3` (Crimson 200).

Escalas completas: Paper 50–900, Graphite 50–900, Crimson 50–900 (ver PREPARATIONS.md, sección Color). Exponer como `--paper-50`… `--crimson-900`.

Ratio de uso: 52% Void, 24% Graphite 700, 14% Paper, 10% Signal Red. Si una vista se ve roja, está fuera de marca.

Fondo de página: `linear-gradient(168deg, #080707 0%, #010101 52%, #050303 100%)` con resplandores radiales tenues en Signal Red (opacidad ≤ 0.08).

Estados semánticos: no hay verde/amarillo de marca. Éxito, aviso y fallo se distinguen con texto, icono y forma, con Paper, Graphite y Crimson. Fallo usa `--accent-text`.

## Tipografía

- `--font-sans`: Inter, fallback `system-ui, sans-serif`. Todo el texto.
- `--font-mono`: `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`. IDs, hashes, duraciones, cifras. Con `font-variant-numeric: tabular-nums`.
- Estilos (pt a px aprox.): Display H1 44pt/800/-0.04em; Section Heading 16pt/700/-0.03em; Interface Body 11.5pt/400/line-height 1.65; Meta 9pt/700/+0.18em mayúsculas en `#FF4D42`; Eyebrow 8.5pt/700/+0.22em mayúsculas en `#A3A19D`.
- Usa `rem` para que el zoom al 200% funcione.

## Liquid glass

- Panel: fondo degradado blanco muy tenue (`rgba(255,255,255,0.06)` a `rgba(255,255,255,0.02)`) con cierre en `rgba(225,6,0,0.04)`, sobre `--panel-base`.
- Borde: `1px solid rgba(255,255,255,0.16)`, con brillo superior (`inset 0 1px 0 rgba(255,255,255,0.12)`).
- Desenfoque: panel `blur(18px) saturate(1.5)`; superficie `blur(12px) saturate(1.4)`; botón `blur(10px) saturate(1.4)`.
- Con `prefers-reduced-transparency` o sin soporte de `backdrop-filter`: fondo sólido `--bg-1`.
- Con `prefers-reduced-motion`: sin animaciones ni transiciones.

## Radios y espaciado

- Radios: keycap 4px, button 8px, panel 12px, panel de vidrio 18px, pill/chip 999px.
- Espaciado base 4px: 4, 8, 16, 24, 32, 48. 24px entre bloques.

## Primitivas

- Botones en pastilla con brillo superior y sombra suave: Primary (degradado Signal Red, una sola por vista), Secondary (degradado blanco tenue), Ghost (degradado blanco mínimo). Estados: hover, foco visible, activo, deshabilitado, cargando (con `aria-busy`).
- Chips en pastilla: Hairline, Signal Red (activo), Dark Native, Liquid Glass. Base: fondo blanco 6%, borde blanco 16%, radio 999px.
- Foco: `outline: 2px solid var(--accent)` o `--border-strong` con `outline-offset: 2px`. Nunca `outline: none` sin reemplazo.

## Logo

Marca inclinada vectorizada: pieza principal + paralelogramo. Solo SVG en la app.

| Modo | Fondo | Principal | Secundaria |
|---|---|---|---|
| graphite | `#010101` | `#E10600` | `#FFC8C3` |
| crimson | `#E10600` | `#F3F1EC` | `#FFC8C3` |
| paper | `#F3F1EC` | `#E10600` | `#FF4D42` |

- Tamaño mínimo 48px. Espacio libre: el ancho del paralelogramo por lado.
- No deformar, girar ni recolorear fuera de los tres modos. Nunca sobre fotos.
- Si el SVG oficial no está en `src/assets/logo/`, usa un placeholder geométrico marcado con un comentario `TODO(brand): reemplazar por SVG oficial` y repórtalo.

## Brand DNA

Quiet 38%, Engineered 84%, Dark 16%, Sharp 82%. Una vista ruidosa, blanda o clara está fuera de marca.

## Contraste

AA mínimo verificado con los valores reales: `#F3F1EC`, `#BFBDB9`, `#A3A19D` sobre `#010101` y `#171615` pasan. `#E10600` sobre `#010101` no llega a 4.5:1 para texto pequeño: para texto rojo usa `#FF4D42`; `#E10600` solo como fondo de botón con texto `#F3F1EC` en tamaño ≥ 14px bold, o en elementos no textuales.
