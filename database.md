# Intelligence by Ravexcode — Roadmap Database

## Quién soy

Soy **Rafael Martinez, RavexCode**, desarrollador mexicano de **19 años**.

Desarrollo web es mi rama más fuerte, tanto back-end como front-end, con TypeScript y PostgreSQL como base. Para Intelligence la base de datos no es un detalle: es donde viven los datos de los usuarios, y mi decisión es cifrar lo más posible, incluso los correos, cada dato con su propia key.

## El proyecto

**Intelligence by Ravexcode** es un SaaS para desarrollar apps con AI: registrar issues, gestionar GitHub Workflows y gestionar repos, incluso cuando un proyecto tiene más de uno.

La base de datos es la que tiene que sostener la confianza. Si la base filtra datos, no importa que el front se vea bien ni que el back tenga buena arquitectura. Por eso este roadmap va antes que cualquier optimización: primero cifrado, aislamiento y respaldos verificados.

## Stack de Database

- **PostgreSQL** en todos los entornos, misma versión en local y en nube
- **Producción:** Supabase o NeonDB — decisión pendiente, sin inventar, con el mismo esquema y las mismas migraciones en ambos
- **Local:** mismo Postgres con **Docker Compose** para pruebas en dispositivos de los devs, con seed solo de datos ficticios
- **Migraciones:** versionadas, revisadas por Codex y Muse antes de aplicarse, nunca editadas a mano en producción
- **Acceso:** solo el back (Nest + Fastify) toca la base. Ni el front, ni Zed, ni el MCP tocan Postgres directo.

## Lo que esperamos de la Database

- Que ningún dato sensible esté en claro en la base: ni correos, ni nombres completos si son sensibles, ni tokens, ni credenciales de servicios.
- Que rotar una key no rompa la lectura de los datos viejos ni deje registros huérfanos.
- Que un usuario de una organización nunca pueda ver datos de otra, ni por bug, ni por query mal hecha, ni por un índice.
- Que un respaldo sirva de verdad: restaurado y verificado, no solo creado.

## Modelo de datos — tablas base

- `users` — identidad, correo cifrado + índice ciego, auth provider
- `organizations` — tenant, dueño, plan
- `organization_members` — usuario, organización, rol
- `projects` — proyecto, organización, descripción
- `repos` — repo, proyecto, provider (GitHub), instalación, default branch
- `issues` — issue, proyecto, repo, título, estado, responsable, origen (web / Zed / MCP / agente)
- `workflows` — workflow, repo, definición
- `workflow_runs` — run, workflow, estado, duración, resultado
- `reviews` — revisión, issue, revisor, decisión, comentario
- `services` — servicio conectado, proyecto, credencial cifrada, scopes, salud
- `mcp_tokens` — token MCP, host, scopes, revocación
- `audit_logs` — append-only: quién, qué, cuándo, desde dónde
- `encryption_keys` — `key_id`, versión, algoritmo, estado, creada / retirada — nunca la key en claro

Lo que la API nunca guarda: secretos en claro, contraseñas en claro (solo hash Argon2id), ni datos que el producto no necesita.

## Cifrado — cada dato con su propia key

- **Envelope encryption, AES-256-GCM:** cada dato sensible tiene su propia DEK. La DEK se cifra con la KEK y solo se guarda cifrada.
- **Correo:** cifrado por campo + índice ciego con HMAC para buscar por correo sin descifrarlo. El HMAC usa una key distinta a la de cifrado.
- **Contraseñas:** no se cifran, se hashean con Argon2id.
- **Credenciales de `services`:** cada una con su propia DEK, scopes mínimos, y revocables por separado.
- **Rotación sin fallas, por versiones:** conviven KEK v1 y v2. Cada registro lleva su `key_id`. La migración re-envuelve las DEK en segundo plano. La versión vieja se destruye solo cuando ya no queda ningún registro en ella. Nunca se sustituye una key en sitio.

## Roadmap por Q

### Q1 — enero a mediados de febrero 2027: cimientos

**Qué debemos conseguir:** Postgres local y en nube con el mismo esquema, y el primer dato sensible cifrado de punta a punta.

- [ ] Docker Compose local: Postgres, volumen, migraciones automáticas, seed ficticio, comando `up` en un paso
- [ ] Migraciones iniciales: users, organizations, projects, repos, issues, audit_logs, encryption_keys
- [ ] Cifrado por campo para correo y tokens desde la primera migración, no como parche
- [ ] Índices ciegos para correo, con key separada
- [ ] Row Level Security por organización activada desde Q1, no después
- [ ] Puerta de salida Q1: levantar local con Docker, crear un usuario y verificar que su correo no está en claro en la base

### Q2 — mediados de febrero a fin de marzo 2027: aislamiento y auditoría

**Qué debemos conseguir:** que sea imposible leer datos de otra organización por error.

- [ ] Tablas de workflows, workflow_runs, reviews y services, con claves foráneas y borrado controlado
- [ ] Pruebas de aislamiento: cada query de tenant pasa un test que intenta leer otra organización y debe fallar
- [ ] `audit_logs` append-only, sin update ni delete por aplicación
- [ ] Respaldo automático diario + prueba de restauración en local
- [ ] Puerta de salida Q2: un test de aislamiento y una restauración verificada, documentados

### Q3 — abril a mediados de mayo 2027: MCP y servicios

**Qué debemos conseguir:** que los servicios y los tokens MCP no sean una vía de filtración.

- [ ] Tabla `services` con credencial cifrada por servicio y por proyecto
- [ ] Tabla `mcp_tokens` con scopes, expiración y revocación inmediata
- [ ] Rotación de prueba en staging: KEK v1 → v2 sin downtime y sin registros huérfanos
- [ ] Escaneo de secretos en migraciones y seeds antes de cada deploy
- [ ] Puerta de salida Q3: rotar en staging y seguir leyendo todos los datos viejos con su `key_id` original

### Q4 — mediados de mayo a 30 de junio 2027: confianza verificada

**Qué debemos conseguir:** base lista para datos reales, con pruebas, no con promesas.

- [ ] Decisión Supabase vs NeonDB cerrada con criterios: precio, latencia, backups y control de keys
- [ ] Rotación en producción ensayada, con rollback documentado
- [ ] Restauración de respaldo verificada en un entorno limpio, con tiempo medido
- [ ] Revisión de seguridad por Codex y Muse: migraciones, RLS, aislamiento, secretos y logs
- [ ] Puerta de salida Q4: informe de seguridad con rotación, aislamiento y restauración verificados, antes del 30 de junio de 2027

## Lo que vamos a lograr con esta Database

Al 30 de junio de 2027, la base de Intelligence guarda datos de usuarios reales con cifrado por campo, rotación sin fallas, aislamiento entre organizaciones y respaldos que sí se han restaurado. Codex y Muse son los guardianes nombrados de esta base, y cada cambio pasa por ellos antes de llegar a producción.

## Reglas de trabajo

- Solo Claude Code escribe código y migraciones. Codex las revisa.
- Ningún dato real en local, en seeds ni en tests. Solo datos ficticios.
- Ninguna key en claro en el repo, en la base ni en los logs.
- Una migración sin rollback probado no se aplica.
