---
name: liquid-glass-design
description: Principios y técnica de liquid glass para la web, basados en liquidglassdesign.com y adaptados a Intelligence V3.2 (P1). Úsala al decidir qué capa lleva vidrio, al implementar paneles, header, toolbars, modales o menús de vidrio, al evaluar refracción con SVG o WebGL, o al revisar legibilidad y rendimiento del vidrio.
---

# Liquid glass en la web

Fuente de principios: https://liquidglassdesign.com/ (guía "What is Liquid Glass", revisada el 3 de agosto de 2026, y sus páginas de recursos). El sitio no publica valores numéricos ni código: **los valores concretos salen de `intelligence-design-system` (V3.2), que siempre manda**. Carga esa skill junto con esta.

## Qué es

- Liquid glass es un material, no un color ni un filtro. Refracta lo que hay detrás como una lente, tiene brillos especulares y adapta tinte y sombra a lo que pasa debajo.
- Glassmorphism (2020) solo desenfoca el fondo y es estático. Liquid glass real refracta y se simula por frame.
- Prueba rápida de refracción real: las líneas rectas que pasan detrás del panel se curvan en los bordes. `backdrop-filter: blur()` no hace eso. No llames "refracción" a un blur.

## Dónde va el vidrio

- El vidrio pertenece a la capa que flota sobre el contenido: header, barras de herramientas, tabs, menús, popovers, modales y toasts.
- Restricción: una o dos capas de vidrio por pantalla. Vidrio sobre vidrio sobre vidrio "se lee como demo". Nunca anidar paneles de vidrio translúcidos.
- El texto largo (descripción de un issue, diff, comentarios, tablas densas) no se lee sobre vidrio translúcido.

### Adaptación a Intelligence

V3.2 define paneles de vidrio en toda la app. Para cumplir ambos:

| Capa | Tratamiento |
|---|---|
| Chrome flotante (header, menú, modal, toast, toolbar) | Vidrio completo: degradado blanco tenue + `blur(18px) saturate(1.5)` + borde `rgba(255,255,255,0.16)` + brillo superior |
| Paneles de contenido (listas, detalle, puerta de merge) | Vidrio de superficie sobre `--panel-base` casi opaco: `blur(12px) saturate(1.4)`; el texto se apoya en un fondo sólido efectivo |
| Texto largo y tablas | Sin vidrio translúcido: `--bg-1` o `--panel-base` sólido dentro del panel |
| Botones | Brillo de vidrio con `blur(10px) saturate(1.4)`, siempre sobre fondo ya resuelto |

## Niveles de implementación (de menor a mayor fidelidad)

1. **CSS (por defecto en Intelligence).** Las cuatro propiedades del glassmorphism: `backdrop-filter: blur() saturate()`, fondo semitransparente, borde de baja opacidad y sombra; más un borde luminoso superior (`inset 0 1px 0 rgba(255,255,255,0.12)`) como brillo especular. Sin refracción.
2. **Filtros SVG.** `feDisplacementMap` alimentado por un degradado o mapa para doblar el fondo en los bordes. Solo como mejora progresiva: `backdrop-filter: url(#filtro)` funciona en navegadores Chromium y no en Safari ni Firefox. Detecta soporte y vuelve al nivel 1. Nunca en listas ni en elementos repetidos.
3. **WebGL / shaders.** Refracción, dispersión cromática, Fresnel y brillos. Fuera de alcance de la app: añade peso y coste por frame. Solo con decisión explícita y presupuesto de bundle aprobado.
4. **Componentes de framework.** Las librerías listadas en el sitio son de React, Vue o Flutter. **No se usan aquí**: el frontend es solo Preact. Cualquier técnica se reimplementa en CSS/SVG propio.

## Legibilidad y accesibilidad

- Mide el contraste contra el fondo más cargado sobre el que el vidrio puede quedar, no contra un fondo liso. En Intelligence: Paper `#F3F1EC` sobre la mezcla más clara posible del panel, incluidos los resplandores Signal Red.
- `prefers-reduced-transparency: reduce` es un caso principal, no un borde: fondo sólido `--bg-1`, sin `backdrop-filter`.
- `prefers-contrast: more`: borde `--border-strong`, fondo sólido y texto `--ink`.
- `prefers-reduced-motion: reduce`: sin brillos animados, sin morph ni transiciones de vidrio.
- Sin soporte de `backdrop-filter` (`@supports not (backdrop-filter: blur(1px))`): fondo sólido equivalente.
- El foco visible nunca depende del vidrio: outline `--accent` o `--border-strong` por encima.

## Rendimiento

- `backdrop-filter` es caro en composición. Limita la cantidad de superficies con blur visibles a la vez y su área.
- Agrupa: un solo contenedor de vidrio para un grupo de controles en lugar de vidrio por control.
- Nada de blur en filas de tabla, items de lista virtualizada ni skeletons.
- No animes `backdrop-filter`. Anima solo `opacity` y `transform`, y solo sin `prefers-reduced-motion`.
- Cero coste en reposo: ningún efecto con `requestAnimationFrame` continuo.

## Hacer y no hacer

Hacer:
- Vidrio en chrome flotante y en una o dos capas.
- Contraste medido sobre el peor fondo.
- Fallbacks de transparencia reducida, contraste alto y sin soporte.

No hacer:
- Texto largo sobre vidrio translúcido.
- Vidrio anidado.
- Presentar un blur como refracción.
- Importar librerías de liquid glass de React, Vue o Flutter.
- Inventar valores: blur, saturación, radios y bordes salen de V3.2.

## Verificación

- Prueba visual en Chromium, Safari y Firefox: el nivel 1 se ve igual; el nivel 2 solo mejora en Chromium.
- Prueba con `prefers-reduced-transparency` y `prefers-contrast` emulados en DevTools.
- Revisa que ninguna vista tenga más de dos capas de vidrio superpuestas.
