---
name: preact-accessibility
description: Accesibilidad WCAG 2.2 AA en componentes y vistas Preact de Intelligence (P1, puerta de salida desde Q1). Úsala al crear componentes interactivos, tablas, listas, modales, menús, formularios o la puerta de merge, y al escribir pruebas de accesibilidad.
---

# Accesibilidad en Preact

## Obligatorio

- HTML semántico primero: `button`, `a`, `nav`, `main`, `header`, `table`, `ul`. ARIA solo cuando HTML no alcance.
- Un `main` por vista con `h1` propio. Jerarquía de headings sin saltos.
- Foco visible en todo elemento interactivo (`:focus-visible` con `--accent` o `--border-strong`). Nunca eliminarlo.
- Orden de foco igual al orden visual. Sin `tabindex` positivo.
- Enlace "Saltar al contenido" en el AppShell.
- Todo control con nombre accesible. Botones de solo icono con `aria-label`. Iconos decorativos con `aria-hidden="true"`.
- Contraste AA con tokens reales (ver `intelligence-design-system`, sección Contraste).
- Zoom 200% sin scroll horizontal en vistas principales. Unidades `rem`.
- `prefers-reduced-motion`: sin animaciones ni transiciones.

## Patrones

- Modal: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, foco atrapado, Escape cierra, foco vuelve al disparador. Preferir `<dialog>` nativo con `showModal()`.
- Menú: botón con `aria-haspopup="menu"` y `aria-expanded`; flechas mueven foco; Escape cierra.
- Tabla: `<table>` con `<caption>` o `aria-label`, `<th scope>`, orden con `aria-sort` en botones dentro de `th`. Selección por teclado con flechas y Espacio si es seleccionable (roving tabindex).
- Lista de issues y cola de revisión: navegable con Tab o flechas, cada fila con enlace principal.
- Toast: región `role="status"` (`aria-live="polite"`); errores críticos `role="alert"`.
- Carga: contenedor con `aria-busy="true"`; anunciar fin si cambia el contenido principal.
- Formularios: ver `public-form-engineering` (errores enlazados y anunciados).
- Cambio de ruta: mover foco al `h1` de la vista nueva y actualizar `document.title`.

## Pruebas

En `test/accessibility/`: con Testing Library, consulta por rol y nombre (`getByRole("button", { name: ... })`). Si una consulta por rol falla, el componente no es accesible. Probar teclado con `@testing-library/user-event` (Tab, Enter, Escape, flechas). Verificar contraste de pares de tokens con una función de ratio WCAG en una prueba unitaria.
