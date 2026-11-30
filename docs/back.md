# Intelligence by Ravexcode — Roadmap Back

## Quién soy

Soy **Rafael Martinez, RavexCode**, desarrollador mexicano de **19 años**.

Desarrollo web es mi rama más fuerte, tanto back-end como front-end, con TypeScript como lenguaje principal. En back he trabajado con Node y PostgreSQL, y para Intelligence elijo Nest con Fastify porque necesito módulos claros, validación estricta y rendimiento sin perder el tipado de TypeScript.

## El proyecto

**Intelligence by Ravexcode** es un SaaS para desarrollar apps con AI: registrar issues, gestionar GitHub Workflows y gestionar repos, incluso cuando un proyecto tiene más de uno.

El back es el cerebro. El front, Zed, el MCP y el futuro plugin de VSCode son puertas de entrada; el back es la única verdad. Si dos superficies discrepan, manda el back.

## Stack de Back

- **NestJS con Fastify** (TypeScript estricto, módulos por dominio)
- **PostgreSQL** — Supabase o NeonDB en producción, mismo Postgres local con Docker Compose para dev
- **Auth:** GitHub OAuth + GitHub App, JWT de sesión corta, refresh con rotación
- **API REST** para el front + **MCP server** propio para agentes
- **Worker separado** para webhooks, colas y sincronización con GitHub
- **Apartado único `services`** dentro de la API para todos los servicios conectados

## Lo que esperamos del Back

- Que ningún agente ni ninguna superficie pueda saltarse la puerta de merge.
- Que cada dato de usuario esté cifrado por campo, incluso el correo, cada uno con su propia key, y que rotar no rompa nada.
- Que la API nunca guarde lo que no debe: secretos en claro, tokens sin cifrar, ni datos que no necesita.
- Que GitHub sea la fuente de verdad externa, pero Intelligence sea la fuente de verdad de decisión: qué se hace, quién lo aprueba y qué queda auditado.

## Apartado `services`

Toda integración vive bajo `/services`, con el mismo contrato:

- Credencial cifrada con su propia DEK, scopes mínimos, prueba de conexión, salud y webhooks firmados.
- Catálogo por etapa:
  - **Q1–Q2, obligatorio:** GitHub (App + OAuth + Webhooks), correo transaccional, storage, observabilidad
  - **Q3:** Slack / Discord para notificaciones, Stripe para billing
  - **Q4 y después, opcional:** GitLab, Linear / Jira, Notion, Google Workspace
- Ningún servicio se conecta directo desde el front. Todo pasa por el back y queda auditado.

## Roadmap por Q

### Q1 — enero a mediados de febrero 2027: cimientos y MVP

**Qué debemos conseguir:** API que crea un proyecto, conecta un repo y registra un issue real de GitHub.

- [ ] Proyecto Nest + Fastify, estructura por módulos, validación con DTOs, manejo de errores uniforme
- [ ] Auth GitHub OAuth + GitHub App, instalación por organización, scopes mínimos
- [ ] Modelos base: users, organizations, projects, repos, issues, workflows, workflow_runs, reviews, audit_logs
- [ ] Endpoints de issues: crear, listar, filtrar, ver, cambiar estado — con dueño y repo obligatorios
- [ ] Webhooks de GitHub verificados por firma, con reintento y sin perder eventos
- [ ] Cifrado por campo desde el día uno: envelope encryption AES-256-GCM, DEK por dato, KEK fuera de la base
- [ ] Puerta de salida Q1: crear un issue desde la API y verlo reflejado en GitHub y en la base, sin datos sensibles en claro

### Q2 — mediados de febrero a fin de marzo 2027: app completa y puerta de merge

**Qué debemos conseguir:** ningún merge sin revisión, ningún workflow invisible.

- [ ] Workflows: sincronizar runs, estados, duración y resultado desde GitHub Actions
- [ ] Puerta de merge: un PR / cambio no se marca listo sin revisión aprobada en Intelligence
- [ ] Roles y permisos: owner, developer, reviewer, viewer — por organización y por proyecto
- [ ] Auditoría completa: quién hizo qué, cuándo, desde qué superficie
- [ ] Rate limiting, idempotencia en webhooks y colas con reintento
- [ ] Puerta de salida Q2: un ciclo completo issue → workflow → revisión → merge solo con datos de la API, con audit trail íntegro

### Q3 — abril a mediados de mayo 2027: MCP v1 y Zed

**Qué debemos conseguir:** agentes y Zed usan la misma API y las mismas reglas que la web.

- [ ] MCP server propio: tools `list_issues`, `create_issue`, `get_workflow`, `run_workflow`, `request_review` — con scopes read / write / execute
- [ ] Auth por host MCP, con scopes y revocación por token
- [ ] Preparación para Muse, ChatGPT y Claude Code con el mismo servidor remoto
- [ ] Para X: preparado a nivel de protocolo, sin directorio público de MCP constatado — no cambiar nada cuando exista la vía
- [ ] Endpoints para la extensión de Zed: mismo contrato que el front, sin endpoints paralelos
- [ ] Puerta de salida Q3: un agente crea un issue vía MCP y ese issue pasa por la misma revisión que uno creado en web

### Q4 — mediados de mayo a 30 de junio 2027: escala y confianza

**Qué debemos conseguir:** back listo para más equipos, con seguridad verificada.

- [ ] Billing con Stripe bajo `services`, con webhooks firmados y reconciliación
- [ ] Rotación de keys en producción sin downtime: conviven KEK v1 y v2, cada registro lleva su `key_id`
- [ ] Pruebas de aislamiento entre organizaciones, escaneo de secretos y revisión de migraciones por Codex y Muse
- [ ] Restauración de respaldo verificada en local con Docker, no solo respaldada
- [ ] Decisión de VSCode: si se hace, es un cliente más del mismo back, sin lógica nueva en el plugin
- [ ] Puerta de salida Q4: rotación completa en staging sin fallas y un respaldo restaurado y verificado, antes del 30 de junio de 2027

## Lo que vamos a lograr con este Back

Al 30 de junio de 2027, el back de Intelligence es un sistema en el que se puede confiar con datos reales: cifrado por campo, rotación sin fallas, auditoría completa y una sola puerta de merge. Claude Code escribe el código, Codex controla las revisiones, y Codex y Muse cuidan la base de datos verificando que no haya filtraciones.

## Reglas de trabajo

- Solo Claude Code escribe código. Codex revisa.
- Nada de secretos en el repo: ni en código, ni en `.env` de ejemplo, ni en migraciones.
- Cada migración la revisan Codex y Muse antes de aplicarse.
- Un endpoint sin test de permisos no se mergea.
