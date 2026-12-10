---
name: website-performance
description: Rendimiento de carga y bundle del frontend de Intelligence (P1). Úsala al añadir rutas, dependencias, imágenes, listas largas o al revisar el tamaño del build.
---

# Rendimiento

## Reglas

- Carga perezosa por ruta: cada vista de dominio es un chunk aparte vía import dinámico. La primera pantalla (`/login`) no descarga dominios.
- Presupuesto inicial (gzip): entrada ≤ 30 KB JS, cada chunk de ruta ≤ 25 KB JS, CSS total ≤ 20 KB. Superarlo bloquea el merge hasta justificarlo. Revisar con la salida de `bunx vite build`.
- Ninguna dependencia nueva sin justificar peso. Preferir API nativa del navegador (`Intl`, `<dialog>`, `IntersectionObserver`, `AbortController`).
- Logo y marca solo en SVG inline o archivo SVG. Ninguna imagen pesada en la primera pantalla.
- Fuentes: Inter y Mono con `font-display: swap`; preferir fuentes del sistema como fallback y no bloquear el render. Si se autoalojan, solo pesos usados (400, 700, 800) en woff2 y subset latino.
- Skeletons reservan el tamaño final (CLS ≈ 0).
- Listas virtualizadas desde ~200 filas con un componente propio en `@/shared` (ventana por scroll), sin librería externa.
- `backdrop-filter` es caro: limitarlo a paneles y header; no anidar vidrio dentro de vidrio.
- Evitar renders en cascada: signals para estado compartido de alta frecuencia; `useMemo` para derivados caros.
- Cancelar peticiones al salir de la ruta (AbortController) y deduplicar queries iguales en vuelo.

## Verificación

Tras cambios: `bunx vite build` y comparar tamaños gzip con el presupuesto. Reportar el tamaño del chunk tocado.
