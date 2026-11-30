# Plantilla de oneshot

Copia esto en el issue o en el prompt del agente. Un pedido completo = una pasada sin idas y vueltas.

```markdown
## Objetivo

<qué debe existir al terminar, en una frase>

## Criterios de aceptación

- [ ] <comportamiento observable 1>
- [ ] <comportamiento observable 2>
- [ ] Errores: <qué ve el usuario si falla X>

## Alcance

- database: <modelos/migraciones/RLS | no aplica>
- backend: <módulo en src/services/<nombre> + endpoints | no aplica>
- frontend: <service en src/app/services/<nombre> + página/feature | no aplica>
- Fuera de alcance: <lo que NO se toca>

## Contrato

- `METHOD /api/v1/<recurso>` → 200 `{...}` · 400 VALIDATION_FAILED · 404 NOT_FOUND
- Modelo: `<Model> { campo: tipo (límites) }`, dueño: `owner_id`

## Verificación

- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`
- `pnpm docker:up` → <pasos manuales>
```

## Cómo lo ejecuta el agente

1. Lee `AGENTS.md` de la raíz (y solo el de cada carpeta cuando trabaje dentro de ella).
2. Busca memoria previa en Engram del área.
3. Si falta algo crítico del contrato, pregunta **una** vez; si no, decide con los defaults del repo y lo anota.
4. Implementa por capas: `packages/database` → `apps/backend` → `apps/frontend`.
5. Corre la verificación completa y entrega un resumen: qué cambió, cómo se probó, riesgos.
6. Guarda en Engram lo no obvio; si es una regla nueva, actualiza el `AGENTS.md` correspondiente o crea un ADR.
