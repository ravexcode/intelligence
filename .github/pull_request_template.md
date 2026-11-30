## Qué cambia y por qué

<!-- 1–3 frases. Enlaza el issue: Closes #123 -->

## Alcance

- [ ] `packages/database` (schema / migraciones / RLS / storage)
- [ ] `apps/backend` (servicios MSC / contrato API)
- [ ] `apps/frontend` (UI / services)
- [ ] Infra (Docker / CI)

## Verificación

- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm build`
- [ ] Migraciones nuevas habilitan RLS y tienen políticas
- [ ] El contrato API y los modelos del front están sincronizados
- [ ] Probado localmente con `pnpm docker:up` (si aplica)

## Riesgos / notas para el revisor

<!-- Migraciones destructivas, cambios de seguridad, flags, pasos manuales de deploy -->
