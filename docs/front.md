# Intelligence by Ravexcode — Roadmap Front

## Quién soy

Soy **Rafael Martinez, RavexCode**, desarrollador mexicano de **19 años**.

Desarrollo web es mi rama más fuerte, tanto back-end como front-end, con TypeScript como lenguaje principal. En front he trabajado con React y Next.js, y ahora elijo Angular para Intelligence porque necesito una estructura fija, tipada y escalable para una app que va a crecer de MVP a producto de equipo sin reescribirse.

## El proyecto

**Intelligence by Ravexcode** es un SaaS para desarrollar apps con AI: registrar issues, gestionar GitHub Workflows y gestionar repos, incluso cuando un proyecto tiene más de uno.

El front es la cara del producto principal. No es un panel bonito sobre una API desordenada: es donde un dev decide qué se construye, en qué orden y si está listo para salir. Si el front no deja ver el estado real de un issue, su workflow y su revisión, el sistema no sirve.

## Stack de Front

- **Angular** (TypeScript estricto, standalone components, signals)
- **Angular Router + HttpClient** contra la API Nest + Fastify
- **Design system propio de Intelligence, paleta v3 — Paper / Graphite / Crimson** (actualizado 2026-11-30, sustituye gris/blanco/rojo `#E10600`):
  - **Paper — canvas light:** 50 `#F3F1EC`, 100 `#EDEBE6`, 200 `#D9D7D2`, 300 `#BFBDB9`, 400 `#A3A19D`, 500 `#888681`, 600 `#6D6C67`, 700 `#54524E`, 800 `#3C3A36`, 900 `#252420`
  - **Graphite — ink dark:** 50 `#F8F7F4`, 100 `#ECEBE8`, 200 `#D9D7D4`, 300 `#BFBDBB`, 400 `#A3A19F`, 500 `#878683`, 600 `#6D6C69`, 700 `#535250`, 800 `#3B3A38`, 900 `#1F1E1C`
  - **Crimson — acento / danger:** 50 `#FEF4F3`, 100 `#FFE4E1`, 200 `#FFC8C3`, 300 `#FFA099`, 400 `#F17771`, 500 `#D95450`, 600 `#C23B3B`, 700 `#912727`, 800 `#6D1216`, 900 `#4A0107`
  - Dark: fondo Graphite 900 `#1F1E1C` / 800 `#3B3A38` / 700 `#535250`, texto Paper 50 `#F3F1EC` / 100 `#EDEBE6`
  - Light: fondo Paper 50 `#F3F1EC` / 100 `#EDEBE6` / 200 `#D9D7D2`, texto Graphite 900 `#1F1E1C` / 700 `#535250`
  - Acento Crimson 600 `#C23B3B` en ambos modos, brillante Crimson 400 `#F17771` en dark, oscuro Crimson 700 `#912727` en light
  - Headings en **Bevan** (400 only, Title Case, sin bold forzado)
  - Texto normal en **Fira Sans** (400 / 500 / 600 / 700)
  - Tokens fuente de verdad: `brand/tokens.css` y `BRAND-GUIDELINES.md` v3
- Sin tercer color, sin tercera fuente, nunca `#000000` puro

## Logo en el Front

- **Logo actual:** marca inclinada vectorizada — pieza mayor en Crimson 600 `#C23B3B` y paralelogramo en Crimson 200 `#FFC8C3`, fondo transparente. Sustituye al logo AI anterior.
- **Archivos:** SVG en `brand/logo/intelligence-logo.svg`, PNG large 4096×4096 transparente en `brand/logo/intelligence-logo-large.png`. Uso completo en `Intelligence — Logo y uso` (PDF).
- **En la app:** header compacto 22px, favicon y estados vacíos usan el SVG, nunca el PNG original sobre fondo negro. Fondo principal Graphite 900 `#1F1E1C` en dark y Paper 50 `#F3F1EC` en light. Tamaño mínimo 48px, espacio libre mínimo del ancho del paralelogramo por lado. No deformar, no girar, no recolorear fuera de Crimson.
- Accesibilidad desde el día uno: foco visible, contraste, navegación por teclado en tablas y revisiones

## Lo que esperamos del Front

- Que cualquier dev entienda en 30 segundos en qué estado está su proyecto: qué issues están abiertos, qué workflow corre, qué espera revisión.
- Que la revisión antes de merge sea imposible de saltar por accidente.
- Que multi-repo no se sienta como varias apps pegadas: un proyecto, varios repos, una sola vista.
- Que el front nunca muestre un dato sensible en claro que el back cifra: si la API lo entrega cifrado, el front no lo descifra en el cliente para loguearlo ni para guardarlo en localStorage.

## Roadmap por Q

### Q1 — enero a mediados de febrero 2027: cimientos y MVP

**Qué debemos conseguir:** app usable con un repo real conectado.

- [ ] Proyecto Angular creado, con routing, auth con GitHub OAuth y layout dark/light invertido
- [ ] Design system base: tokens Paper / Graphite / Crimson v3, Bevan + Fira Sans, componentes Button, Card, Table, Badge, Modal
- [ ] Componente Logo con el SVG vectorizado (`brand/logo/intelligence-logo.svg`), favicon y header, en dark y en light, con tamaño mínimo y espacio libre según la guía de logo
- [ ] Vista de proyecto: lista de repos conectados
- [ ] Vista de issues: crear, listar, filtrar por repo, estado y responsable
- [ ] Vista de issue individual: descripción, repo, workflow asociado, estado
- [ ] Estados vacíos y de error en cada vista, sin pantallas en blanco
- [ ] Puerta de salida Q1: crear un issue desde el front, verlo en la lista y abrirlo sin recargar

### Q2 — mediados de febrero a fin de marzo 2027: app completa para uso diario

**Qué debemos conseguir:** un equipo de 2 a 10 personas puede trabajar a diario sin salir de la app.

- [ ] Workflows visibles: lista de runs por repo, estado, duración, enlace al run en GitHub
- [ ] Puerta de merge: vista de revisión con diff resumido, checks, comentarios y botón Aprobar / Rechazar
- [ ] Roles y permisos en UI: quién puede crear, quién puede aprobar, quién solo ve
- [ ] Búsqueda y filtros guardados por proyecto
- [ ] Notificaciones y actividad reciente por proyecto
- [ ] Rendimiento: listas virtualizadas, carga por página, sin bloquear la UI en runs largos
- [ ] Puerta de salida Q2: un equipo completa un ciclo issue → workflow → revisión → merge solo desde la app

### Q3 — abril a mediados de mayo 2027: Zed y MCP, el front no se rompe

**Qué debemos conseguir:** lo que se hace en Zed y por MCP se ve igual en la web.

- [ ] Misma vista de issues y revisiones para lo creado por MCP o desde Zed
- [ ] Indicador de origen en cada issue y cada revisión: web, Zed, MCP, agente
- [ ] Audit trail visible por issue: quién hizo qué, cuándo, desde dónde
- [ ] Mejora de accesibilidad y de estados de carga en revisiones largas
- [ ] Puerta de salida Q3: un issue creado por un agente vía MCP aparece en el front con su origen y su revisión, sin datos distintos

### Q4 — mediados de mayo a 30 de junio 2027: escala y confianza

**Qué debemos conseguir:** front listo para más equipos, sin deuda que bloquee.

- [ ] Endurecimiento: manejo de errores de API, reintentos, sesiones expiradas sin perder el trabajo
- [ ] Onboarding guiado para el primer proyecto y primer repo
- [ ] Métricas de uso en UI solo para el admin del proyecto, sin exponer datos de otros proyectos
- [ ] Decisión de VSCode con datos de Q3: si se hace plugin, el front web sigue siendo la fuente de verdad
- [ ] Puerta de salida Q4: un equipo nuevo se registra, conecta su repo y llega a su primer merge revisado sin ayuda, antes del 30 de junio de 2027

## Lo que vamos a lograr con este Front

Al 30 de junio de 2027, el front de Intelligence es la herramienta diaria de un equipo que construye con AI, no una demo. Se ve en Paper / Graphite / Crimson en dark y en light, con el logo vectorizado en el header y el favicon, se lee con Bevan y Fira Sans, y nunca deja pasar un merge sin revisión.

## Reglas de trabajo

- Solo Claude Code escribe código en este repo. Codex controla las revisiones.
- Ningún secreto, token o dato cifrado en el front: ni en código, ni en localStorage, ni en logs.
- Cada componente nuevo nace con su estado vacío, su estado de error y su estado de carga.
