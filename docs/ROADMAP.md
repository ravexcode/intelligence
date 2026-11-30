# Intelligence by Ravexcode — Roadmap General

## Quién soy

Soy **Rafael Martinez, RavexCode**, desarrollador mexicano de **19 años**.

Desarrollo web es mi rama más fuerte, tanto back-end como front-end, con TypeScript como lenguaje principal. Trabajo con React, Next.js y PostgreSQL, y mis proyectos públicos son Eclipze, Nex0 y CloudBook, en ravexcode.com.

No estoy construyendo Intelligence como un experimento. Lo estoy construyendo como mi producto: el sistema que yo mismo querría usar para desarrollar apps con AI sin perder el control entre la idea, el issue y el deploy.

## El proyecto

**Intelligence by Ravexcode** es un SaaS para desarrollar apps con AI.

El problema es simple: la AI ya escribe código rápido, pero los equipos envían desordenado. El código vive en un lugar, los issues en otro, los workflows en otro, y el deploy sale sin una revisión que se sostenga.

Intelligence ordena eso en un solo lugar:

- Registrar issues
- Gestionar GitHub Workflows
- Gestionar repos, incluso cuando un proyecto tiene más de uno
- Decidir qué se construye, en qué orden y si está listo para salir
- Que nada se mergee sin revisión humana

### Escala de superficies, en orden

1. **La app web — producto principal**
2. **IDE Zed — segundo lugar**, como extensión, no como fork de VSCode
3. **Servicios de MCP para agentes — tercer lugar**
4. **Plugins para VSCode — cuarto lugar**, solo si hay tracción

Venta primero, antes de construir el IDE. La app manda, lo demás son puertas de entrada al mismo sistema.

## Lo que esperamos

- Que un dev solo o un equipo de 2 a 10 personas pueda conectar su primer repo y en el mismo día tener issues gobernados, workflows visibles y una puerta de merge clara.
- Que los agentes de AI trabajen bajo las mismas reglas que las personas: mismos issues, mismos checks, mismo audit trail.
- Que la seguridad no sea un añadido: datos de usuario cifrados por campo, cada dato con su propia key, rotación sin fallas.
- Que el proyecto sea construible por un equipo pequeño, con un stack fijo y sin reescribir cada Q.

## Lo que vamos a lograr

Al 30 de junio de 2027, mediados de año, Intelligence debe estar en este estado:

- App web usable a diario por un equipo real, con proyectos multi-repo, issues unificados y aprobación antes de merge.
- Extensión de Zed funcionando: abrir un issue, ver su workflow y revisar el diff donde se codea.
- Servidor MCP v1 funcionando en Muse, ChatGPT y Claude Code, preparado a nivel de protocolo para X.
- Base de datos y API con cifrado por campo, auditoría completa y revisiones controladas por Codex.
- Decisión tomada sobre el plugin de VSCode con datos de Q3, no con intuición.

## Timeline — Q1 a Q4, enero a junio de 2027

El Q4 también termina a mediados de año. No es un plan de año calendario completo.

| Q | Fechas | Enfoque |
|---|---|---|
| Q1 | enero – mediados de febrero 2027 | Cimientos y MVP de la app |
| Q2 | mediados de febrero – fin de marzo 2027 | App completa para uso diario en equipo |
| Q3 | abril – mediados de mayo 2027 | Zed y MCP v1 sobre la misma API |
| Q4 | mediados de mayo – 30 de junio 2027 | Escala, confianza y decisión de VSCode |

Fecha límite del plan de software: **30 de junio de 2027**.

## Stack fijado

- **Back:** Nest con Fastify
- **Front:** Angular
- **Database:** PostgreSQL — Supabase o NeonDB en producción, mismo Postgres local con Docker Compose para pruebas en dispositivos de los devs
- **API:** apartado único `services` para todos los servicios conectados
- **Agentes de código:** solamente Claude Code, los repos van listos para él
- **Revisiones:** las controla Codex
- **Seguridad de la base de datos:** la cuidan Codex y Muse, verificando que no haya filtraciones de datos

## Cómo se trabaja en este repo

- Claude Code es el único agente que escribe código.
- Codex revisa y bloquea el merge ante hallazgos críticos.
- Cada Q tiene puerta de salida: si no se cumple, no se avanza al siguiente bloque fingiendo que sí.
- Documentos relacionados: `front.md`, `back.md`, `database.md` en esta misma carpeta, y los PDFs `Intelligence — Sistema, público y roadmap`, `Intelligence — Roadmap de software por Q` e `Intelligence — Requerimientos, datos y servicios`.
