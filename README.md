# Intelligence frontend

App web de Intelligence by Ravexcode. Preact 11, TypeScript estricto, Vite y Bun.

## Arranque

```bash
bun install
cp .env.example .env   # solo variables públicas
bun run dev            # contra la API de VITE_API_URL
bun run dev:mock       # con datos ficticios, sin API
```

La app queda en http://localhost:5173. Se detiene con `Ctrl+C`.

## Verificación

| Comando | Qué comprueba |
|---|---|
| `bun run typecheck` | Tipos |
| `bun run test` | Unitarias, integración y accesibilidad de componentes |
| `bun run build` | Build de producción en `dist/` |
| `bun run check:dist` | Presupuesto de bundle y filtración en `dist/` (tras el build) |
| `bun run test:e2e` | Flujos completos, axe, teclado y filtración en Chrome, con datos ficticios |

`test:e2e` usa el Google Chrome instalado y levanta su propio servidor en el puerto 5174.

## Despliegue

`vercel.json` fija instalación, build, rutas de la SPA y cabeceras de seguridad. El entorno debe definir:

- `VITE_API_URL`: URL pública de la API. Sin ella la app muestra "Configuración incompleta".
- `VITE_APP_ENV`: `staging` o `production`.

En el backend, `APP_ORIGIN` debe ser el origen exacto de la app.

## Documentación

- Requisitos: `PREPARATIONS.md`
- Plan, decisiones y pendientes: `docs/PLAN.md`
- Instrucciones para Claude Code: `CLAUDE.md`
