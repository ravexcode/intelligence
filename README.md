# Intelligence website

Sitio público de Intelligence by Ravexcode. Preact 11, TypeScript estricto, Vite y Bun.

## Arranque

```bash
bun install
bun run dev        # registro de interés cerrado, salvo que .env lo configure
bun run dev:mock   # formulario abierto, con respuestas simuladas
```

El sitio queda en http://localhost:5173. Se detiene con `Ctrl+C`.

En modo mock, un correo que empieza por `invalido`, `limite`, `caido` o `sinred` provoca ese error.

## Verificación

| Comando | Qué comprueba |
|---|---|
| `bun run lint` | Lint con Biome |
| `bun run typecheck` | Tipos |
| `bun run test` | Formulario, páginas y contenido |
| `bun run build` | Build de producción en `dist/`, con un HTML por página |
| `bun run check:dist` | Presupuesto de bundle y filtración en `dist/` (tras el build) |
| `bun run test:e2e` | Navegación, formulario, axe, filtración y regresión visual en Chrome |
| `bun run test:visual:update` | Regenera las capturas de referencia tras un cambio visual intencional |

`test:e2e` usa el Google Chrome instalado y levanta su propio servidor en el puerto 5174. Las capturas de referencia están en `test/e2e/__screenshots__`; revísalas antes de confirmarlas.

## Configuración

Todas las variables son públicas. Ver `.env.example`.

- `VITE_API_URL`: URL pública de la API.
- `VITE_INTEREST_PATH`: ruta que recibe el formulario. La API aún no la define. Si falta cualquiera de las dos, la página dice que el registro está cerrado y no pide datos.

`vercel.json` fija el build y las cabeceras de seguridad.

## Documentación

- Alcance y reglas de contenido: `AGENTS.md`
- Estado y pendientes: `docs/PLAN.md`
