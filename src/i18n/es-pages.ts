// Spanish copy for marketing, legal and docs pages, keyed by the English source text.
// Server-only: islands use es-app.ts so this file never ships to the browser.
export const pagesEs: Record<string, string> = {
  "Intelligence home": "Inicio de Intelligence",
  "Back to home": "Volver al inicio",
  "Privacy": "Privacidad",
  "Docs": "Documentación",
  "Main": "Principal",
  "Open menu": "Abrir menú",
  "Close menu": "Cerrar menú",
  "Dashboard": "Panel",
  "Intelligence Labs. All rights reserved.": "Intelligence Labs. Todos los derechos reservados.",
  "Built with Astro + Preact": "Hecho con Astro + Preact",
  "Draw a workflow.": "Dibuja un workflow.",
  "Run it with AI agents.": "Ejecútalo con agentes de IA.",
  "Intelligence turns an Excalidraw diagram into a validated, versioned workflow, then runs it step by step with a budget you set and approvals you control.":
    "Intelligence convierte un diagrama de Excalidraw en un workflow validado y versionado, y lo ejecuta paso a paso con un presupuesto que tú fijas y aprobaciones que tú controlas.",
  "See how it works": "Ver cómo funciona",
  "Example run of a six-step workflow, paused at a human approval step":
    "Ejemplo de ejecución de un workflow de seis pasos, en pausa en un paso de aprobación humana",
  "Issue triage": "Clasificación de issues",
  "Approve the reply": "Aprobar la respuesta",
  "The agent drafted a reply to this issue. Nothing is posted until someone approves it.":
    "El agente redactó una respuesta a este issue. No se publica nada hasta que alguien la apruebe.",
  "Bring your own key for": "Usa tu propia clave con",
  "provider options": "proveedores",
  "Start with a drawing.": "Empieza con un dibujo.",
  "End with a graph that can run.": "Termina con un grafo que se puede ejecutar.",
  "Six node types.": "Seis tipos de nodo.",
  "Triggers, agents, conditions, HTTP calls, approvals and outputs.":
    "Disparadores, agentes, condiciones, llamadas HTTP, aprobaciones y salidas.",
  "Errors on the shape.": "Errores sobre la figura.",
  "Loose arrows, orphan nodes and cycles point to the element that caused them.":
    "Las flechas sueltas, los nodos huérfanos y los ciclos señalan el elemento que los causó.",
  "Version 3": "Versión 3",
  "New runs use this": "La usan las ejecuciones nuevas",
  "Version 2": "Versión 2",
  "Unchanged": "Sin cambios",
  "Version 1": "Versión 1",
  "Versions that stay put.": "Versiones que no cambian.",
  "Editing the drawing never changes a published version or a run in progress.":
    "Editar el dibujo nunca cambia una versión publicada ni una ejecución en curso.",
  "Follow every step.": "Sigue cada paso.",
  "Keep going after a restart.": "Continúa después de un reinicio.",
  "Server-sent events": "Eventos enviados por el servidor",
  "Live events, in order.": "Eventos en vivo, en orden.",
  "Reconnect or reload and the stream replays everything you missed before it goes live again.":
    "Reconecta o recarga: el flujo repite todo lo que te perdiste antes de volver al vivo.",
  "Step 1": "Paso 1",
  "Saved": "Guardado",
  "Step 2": "Paso 2",
  "Worker restarts": "El worker se reinicia",
  "Step 3": "Paso 3",
  "Resumes here": "Continúa aquí",
  "Step 4": "Paso 4",
  "Durable by design.": "Durable por diseño.",
  "Step state lives in Postgres, so finished steps are not repeated.":
    "El estado de los pasos vive en Postgres, así que los pasos terminados no se repiten.",
  "Agents do the work.": "Los agentes hacen el trabajo.",
  "You decide what goes through.": "Tú decides qué pasa.",
  "The run resumes": "La ejecución continúa",
  "The run stops": "La ejecución se detiene",
  "Human approval.": "Aprobación humana.",
  "A run can pause for as long as it needs without holding a worker. The decision records who made it and when.":
    "Una ejecución puede pausarse el tiempo necesario sin ocupar un worker. La decisión registra quién la tomó y cuándo.",
  "Run budget": "Presupuesto",
  "Next call could exceed it": "La próxima llamada podría excederlo",
  "A budget per run.": "Un presupuesto por ejecución.",
  "Estimated cost is checked before each model call. If the call does not fit, it is not made.":
    "El costo estimado se revisa antes de cada llamada al modelo. Si la llamada no cabe, no se hace.",
  "Encrypted keys": "Claves cifradas",
  "Provider keys and connection strings are stored under three layers of AES-256-GCM. The API only returns a masked hint.":
    "Las claves de proveedores y las cadenas de conexión se guardan bajo tres capas de AES-256-GCM. La API solo devuelve una pista enmascarada.",
  "Workspace roles": "Roles del workspace",
  "Owner, admin, member and viewer. Access is checked on every request, and viewers cannot edit or run workflows.":
    "Propietario, administrador, miembro y lector. El acceso se comprueba en cada solicitud, y los lectores no pueden editar ni ejecutar workflows.",
  "Guarded HTTP calls": "Llamadas HTTP protegidas",
  "HTTP nodes cannot reach private networks or cloud metadata. Every redirect is resolved and checked again.":
    "Los nodos HTTP no pueden llegar a redes privadas ni a metadatos de la nube. Cada redirección se resuelve y se comprueba de nuevo.",
  "Where it stands.": "En qué punto está.",
  "What is built, and what comes next.": "Qué está construido y qué sigue.",
  "Bring a diagram.": "Trae un diagrama.",
  "We will help you run it.": "Te ayudamos a ejecutarlo.",
  "Contact us": "Contáctanos",
  "404 · Page not found · Intelligence": "404 · Página no encontrada · Intelligence",
  "This page drifted outside the event horizon.":
    "Esta página se alejó del horizonte de sucesos.",
  "This page crossed the event horizon.": "Esta página cruzó el horizonte de sucesos.",
  "The route doesn't exist, moved, or was never published. Nothing escaped except this message.":
    "La ruta no existe, se movió o nunca se publicó. Nada escapó, salvo este mensaje.",
  "MCP docs": "Documentación MCP",
  "Pricing": "Precios",
  "500 · Internal error · Intelligence": "500 · Error interno · Intelligence",
  "Something failed inside the runtime.": "Algo falló dentro del motor.",
  "The engine hit an unexpected edge.": "El motor encontró un caso inesperado.",
  "A step failed outside its retry policy. The run is preserved, the logs are intact, and nothing was lost.":
    "Un paso falló fuera de su política de reintentos. La ejecución se conserva, los registros están intactos y no se perdió nada.",
  "code": "código",
  "run": "ejecución",
  "trace": "traza",
  "Inspect the run": "Revisar la ejecución",
  "Retry": "Reintentar",
  "If this keeps happening, open a run from the dashboard or contact support with the trace above.":
    "Si sigue ocurriendo, abre una ejecución desde el panel o contacta a soporte con la traza de arriba.",
  "About · Intelligence": "Acerca de · Intelligence",
  "Intelligence is a small team building a workflow and agent platform where humans keep the judgment.":
    "Intelligence es un equipo pequeño que construye una plataforma de workflows y agentes donde las personas conservan el criterio.",
  "Software that": "Software que",
  "thinks": "piensa",
  ", people who": ", personas que",
  "decide.": "deciden.",
  "We build the workspace between a diagram and a merged pull request: agents do the tedious part, people keep the judgment.":
    "Construimos el espacio entre un diagrama y un pull request integrado: los agentes hacen la parte tediosa y las personas conservan el criterio.",
  "Open roles": "Vacantes",
  "Most AI tools stop at a chat box. The work doesn't. It continues into a diagram, a run, a branch, a test, a review, a merge. We build for":
    "La mayoría de las herramientas de IA terminan en un chat. El trabajo no. Continúa en un diagrama, una ejecución, una rama, una prueba, una revisión, un merge. Construimos para",
  "that": "esa",
  "part.": "parte.",
  "Intelligence is the substrate: a canvas that compiles, a runtime that remembers, agents with explicit permissions, and a code path that ends in a pull request a person approves.":
    "Intelligence es la base: un lienzo que compila, un motor que recuerda, agentes con permisos explícitos y un camino de código que termina en un pull request aprobado por una persona.",
  "We are deliberately small and deliberately boring about the fundamentals: durable state, audit logs, budgets, least privilege. The magic should be in the interface, not in the guarantees.":
    "Somos pequeños y aburridos a propósito en lo fundamental: estado durable, auditoría, presupuestos, mínimo privilegio. La magia debe estar en la interfaz, no en las garantías.",
  "How we build.": "Cómo construimos.",
  "Small steps, in public.": "Pasos pequeños, en público.",
  "Come build the boring parts with us.": "Ven a construir las partes aburridas con nosotros.",
  "We hire for taste, rigor and kindness. Remote-first, async by default, one offsite a year.":
    "Contratamos por criterio, rigor y amabilidad. Remoto primero, asíncrono por defecto, un encuentro presencial al año.",
  "Say hello": "Saluda",
  "Don't see your role? Write anyway.": "¿No ves tu puesto? Escríbenos igual.",
  "The best way to understand it is to run it.": "La mejor forma de entenderlo es ejecutarlo.",
  "Free workspace, no credit card, and a real example workflow waiting inside.":
    "Workspace gratis, sin tarjeta de crédito y con un workflow de ejemplo real esperándote.",
  "See pricing": "Ver precios",
  "Pricing · Intelligence": "Precios · Intelligence",
  "Simple plans for solo builders, small teams and companies running agents in production.":
    "Planes simples para quienes construyen solos, equipos pequeños y empresas con agentes en producción.",
  "Start free, ship when it works, scale when it runs in production. Every plan includes the canvas, versioned agents and the MCP runtime.":
    "Empieza gratis, publica cuando funcione, escala cuando esté en producción. Todos los planes incluyen el lienzo, agentes versionados y el motor MCP.",
  "Runs are metered, seats are not.": "Se miden las ejecuciones, no los usuarios.",
  "A run is one workflow execution. Agent steps inside a run are billed as tokens at cost, with a hard budget you set per run and per workspace.":
    "Una ejecución es una corrida de un workflow. Los pasos de agente se cobran como tokens al costo, con un límite estricto que fijas por ejecución y por workspace.",
  "How metering works": "Cómo funciona la medición",
  "Everything, side by side.": "Todo, lado a lado.",
  "Questions, answered.": "Preguntas y respuestas.",
  "Can't find what you need? Read the": "¿No encuentras lo que necesitas? Lee la",
  "docs": "documentación",
  "or write to": "o escribe a",
  "Running agents across a company?": "¿Agentes en toda la empresa?",
  "SSO, audit logs, dedicated sandboxes, custom budgets and a named engineer. We'll model your usage before you commit.":
    "SSO, auditoría, sandboxes dedicados, presupuestos a medida y un ingeniero asignado. Modelamos tu uso antes de que te comprometas.",
  "About Intelligence": "Acerca de Intelligence",
  "MCP Docs · Intelligence": "Documentación MCP · Intelligence",
  "Connect your agents to the Intelligence MCP server: tools, resources, prompts, transports, errors and rate limits.":
    "Conecta tus agentes al servidor MCP de Intelligence: herramientas, recursos, prompts, transportes, errores y límites.",
  "Intelligence MCP server": "Servidor MCP de Intelligence",
  "One endpoint for workflows, runs, approvals, schemas and kanban. Connect any MCP-capable agent and give it exactly the scopes it needs.":
    "Un solo endpoint para workflows, ejecuciones, aprobaciones, esquemas y kanban. Conecta cualquier agente compatible con MCP y dale exactamente los alcances que necesita.",
  "Quickstart": "Inicio rápido",
  "Tool reference": "Referencia de herramientas",
  "Limits by plan": "Límites por plan",
  "On this page": "En esta página",
  "Test it locally with": "Pruébalo en local con",
  "Open quickstart": "Abrir inicio rápido",
  "Overview": "Resumen",
  "The Intelligence MCP server exposes the workspace over the":
    "El servidor MCP de Intelligence expone el workspace mediante el",
  ". It supports tools (actions), resources (readable context) and prompts (reusable instructions). Every call is scoped to a workspace and checked server-side; the UI hiding a button is never the security boundary.":
    ". Admite herramientas (acciones), recursos (contexto legible) y prompts (instrucciones reutilizables). Cada llamada se limita a un workspace y se comprueba en el servidor; ocultar un botón en la interfaz nunca es la barrera de seguridad.",
  "Tokens are workspace-scoped and least-privilege. An agent can read a run without being able to start one, and no agent can merge a pull request.":
    "Los tokens se limitan al workspace y al mínimo privilegio. Un agente puede leer una ejecución sin poder iniciarla, y ningún agente puede integrar un pull request.",
  "Protocol": "Protocolo",
  "Transport": "Transporte",
  "Auth": "Autenticación",
  "Region": "Región",
  "Create a token in": "Crea un token en",
  "Settings → Security": "Configuración → Seguridad",
  ", then connect with the SDK or raw JSON-RPC.":
    "y conéctate con el SDK o con JSON-RPC directo.",
  "Create a workspace token with the scopes you need.":
    "Crea un token del workspace con los alcances que necesitas.",
  "Initialize a session and call": "Inicializa una sesión y llama a",
  "Call a tool, then read the run with": "Llama a una herramienta y lee la ejecución con",
  "Authentication": "Autenticación",
  "Send an": "Envía el encabezado",
  "header on every request. Tokens are prefixed": "en cada solicitud. Los tokens empiezan con",
  "and shown once.": "y se muestran una sola vez.",
  "Scopes are comma-separated at creation:":
    "Los alcances se separan con comas al crear el token:",
  ". A token can belong to exactly one workspace.": ". Un token pertenece a un único workspace.",
  "Never ship a token in client-side code. For browser apps, proxy through your own server or an edge function and keep the token server-side.":
    "Nunca incluyas un token en código del cliente. En apps de navegador, usa tu propio servidor o una edge function como proxy y guarda el token en el servidor.",
  "Tools": "Herramientas",
  "Each tool validates its input with a JSON schema and returns structured content plus a text summary.":
    "Cada herramienta valida su entrada con un esquema JSON y devuelve contenido estructurado más un resumen en texto.",
  "Tool": "Herramienta",
  "Description": "Descripción",
  "Scope": "Alcance",
  "Example call": "Llamada de ejemplo",
  "Run-starting tools return":
    "Las herramientas que inician ejecuciones devuelven contenido de estilo",
  "-style content with a": "con un",
  ". Poll": ". Consulta",
  "or subscribe to the run event resource; do not block the agent on completion.":
    "o suscríbete al recurso de eventos de la ejecución; no bloquees al agente hasta que termine.",
  "Resources": "Recursos",
  "Resources are addressed by URI templates and are read-only. List them with":
    "Los recursos se direccionan con plantillas de URI y son de solo lectura. Lístalos con",
  "Prompts are reusable, parameterized instructions served by the workspace. They are not executed server-side; your client inserts them into the model context.":
    "Los prompts son instrucciones reutilizables y parametrizadas que sirve el workspace. No se ejecutan en el servidor; tu cliente los inserta en el contexto del modelo.",
  "Args:": "Argumentos:",
  ". Produces a plan with tasks, risks and acceptance criteria.":
    ". Produce un plan con tareas, riesgos y criterios de aceptación.",
  ". Reviews a diff against the repo's AGENTS.md.":
    ". Revisa un diff según el AGENTS.md del repositorio.",
  ". Drafts AGENTS.md from stack and commands.":
    ". Redacta AGENTS.md a partir del stack y los comandos.",
  "Transports": "Transportes",
  "is the default: a single": "es el predeterminado: un único endpoint",
  "endpoint that may answer with JSON or an SSE stream. Responses can be resumable with":
    "que puede responder con JSON o con un flujo SSE. Las respuestas se pueden reanudar con",
  "A legacy": "Hay un transporte",
  "transport is available at": "heredado disponible en",
  "for clients that have not migrated. It is deprecated and will be removed in the next major version.":
    "para clientes que no han migrado. Está obsoleto y se eliminará en la próxima versión mayor.",
  "Long-running calls stream progress notifications. Keep the connection open and handle":
    "Las llamadas largas envían notificaciones de progreso. Mantén la conexión abierta y maneja",
  "to show step status.": "para mostrar el estado de los pasos.",
  "Errors": "Errores",
  "JSON-RPC errors use standard codes. HTTP-level errors include a":
    "Los errores JSON-RPC usan códigos estándar. Los errores HTTP incluyen un",
  "in the body; include it in support requests.":
    "en el cuerpo; inclúyelo en las solicitudes de soporte.",
  "Code": "Código",
  "Meaning": "Significado",
  "Fix": "Solución",
  "Rate limits": "Límites de uso",
  "Limits are per token and per minute, returned in headers on every response.":
    "Los límites son por token y por minuto, y se devuelven en los encabezados de cada respuesta.",
  "requests / minute": "solicitudes / minuto",
  "live": "en vivo",
  "decrements per call": "baja con cada llamada",
  "seconds": "segundos",
  "on 429 only": "solo en 429",
  "Run-starting calls are additionally limited by your plan's concurrent runs. When a run cannot start, the call returns a":
    "Las llamadas que inician ejecuciones también se limitan por las ejecuciones simultáneas de tu plan. Si una ejecución no puede iniciar, la llamada devuelve",
  "with": "con",
  "and a suggested retry time.": "y un tiempo sugerido de reintento.",
  "Changelog": "Cambios",
  "Ready to connect?": "¿Listo para conectar?",
  "Create a token and run the quickstart against your workspace.":
    "Crea un token y prueba el inicio rápido con tu workspace.",
  "Create a token": "Crear un token",
  "Privacy Policy · Intelligence": "Política de privacidad · Intelligence",
  "How Intelligence collects, uses, shares, retains and protects data across the workflow canvas, AI agents, runs and MCP server.":
    "Cómo Intelligence recopila, usa, comparte, conserva y protege los datos en el lienzo de workflows, los agentes de IA, las ejecuciones y el servidor MCP.",
  "What Intelligence collects, why we collect it, who processes it, how long we keep it and the controls you have. This policy covers the Intelligence web app, the MCP server and the developer APIs.":
    "Qué recopila Intelligence, por qué, quién lo procesa, cuánto tiempo lo conservamos y qué controles tienes. Esta política cubre la app web de Intelligence, el servidor MCP y las API para desarrolladores.",
  "Last updated ·": "Última actualización ·",
  "Effective ·": "En vigor ·",
  "Security summary": "Resumen de seguridad",
  "Privacy or data request?": "¿Solicitud de privacidad o de datos?",
  "A note before you read.": "Antes de leer.",
  "This policy explains our practices in plain language. It is not legal advice and does not create rights beyond those in applicable law. Where a customer has signed a data-processing agreement with us, that agreement governs the processing it covers.":
    "Esta política explica nuestras prácticas en lenguaje sencillo. No es asesoría legal ni crea derechos más allá de los que establece la ley aplicable. Si un cliente firmó con nosotros un acuerdo de tratamiento de datos, ese acuerdo rige el tratamiento que cubre.",
  "Jose Rafael Martinez Bocaegra, located in Nuevo León, Mexico (“Intelligence”, “we”, “us”), builds developer tooling for agentic workflows. We collect the information needed to create your account, run your workflows, secure the platform and support you. We do not sell personal information, and we do not share it for cross-context behavioral advertising.":
    "Jose Rafael Martinez Bocaegra, ubicado en Nuevo León, México (“Intelligence”, “nosotros”), crea herramientas de desarrollo para workflows con agentes. Recopilamos la información necesaria para crear tu cuenta, ejecutar tus workflows, proteger la plataforma y darte soporte. No vendemos información personal ni la compartimos para publicidad conductual entre contextos.",
  "The short version: your code and prompts are yours. We process them to deliver the service. Model providers are bound by contract not to train on them. You can export or delete your data, and you can reach a human at":
    "En resumen: tu código y tus prompts son tuyos. Los procesamos para prestar el servicio. Los proveedores de modelos están obligados por contrato a no entrenar con ellos. Puedes exportar o eliminar tus datos, y puedes hablar con una persona en",
  "Scope and who we are": "Alcance y quiénes somos",
  "This policy applies to personal data processed when you visit subq.dev, create an account, use the workspace, call our APIs, connect an MCP client, or contact us. It does not apply to third-party websites or to repositories and services we integrate with.":
    "Esta política aplica a los datos personales tratados cuando visitas subq.dev, creas una cuenta, usas el workspace, llamas a nuestras API, conectas un cliente MCP o nos contactas. No aplica a sitios web de terceros ni a los repositorios y servicios con los que nos integramos.",
  "Jose Rafael Martinez Bocaegra, located in Nuevo León, Mexico, is the data controller for account and website data. For customer content processed on behalf of an organization, the organization is the controller and Intelligence is the processor. Our EU For privacy and data requests, contact":
    "Jose Rafael Martinez Bocaegra, ubicado en Nuevo León, México, es el responsable del tratamiento de los datos de cuenta y del sitio web. Para el contenido de clientes tratado en nombre de una organización, la organización es la responsable e Intelligence es el encargado. Para solicitudes de privacidad y de datos, contacta a",
  "Data we collect": "Datos que recopilamos",
  "Information you give us": "Información que nos das",
  "Account details:": "Datos de la cuenta:",
  "name, email address, avatar, organization name, role and authentication metadata.":
    "nombre, correo electrónico, avatar, nombre de la organización, rol y metadatos de autenticación.",
  "Billing details:": "Datos de facturación:",
  "plan, billing address, tax identifiers and the last four digits of a payment method. Card numbers are handled by our payment processor, not stored by us.":
    "plan, dirección de facturación, identificadores fiscales y los últimos cuatro dígitos de un método de pago. Los números de tarjeta los maneja nuestro procesador de pagos; nosotros no los almacenamos.",
  "Customer content:": "Contenido del cliente:",
  "workflow graphs, prompts, agent instructions, code, files, database schemas, board cards, comments, support messages and any other material you submit.":
    "grafos de workflows, prompts, instrucciones de agentes, código, archivos, esquemas de bases de datos, tarjetas de tableros, comentarios, mensajes de soporte y cualquier otro material que envíes.",
  "Integration data:": "Datos de integraciones:",
  "repository names, installation identifiers, branch names, pull-request metadata and OAuth tokens for services you connect.":
    "nombres de repositorios, identificadores de instalación, nombres de ramas, metadatos de pull requests y tokens OAuth de los servicios que conectas.",
  "Information collected automatically": "Información recopilada automáticamente",
  "Usage data:": "Datos de uso:",
  "pages viewed, features used, runs started, model and token counts, errors and performance timings.":
    "páginas vistas, funciones usadas, ejecuciones iniciadas, conteos de modelos y tokens, errores y tiempos de rendimiento.",
  "Device and log data:": "Datos de dispositivo y registros:",
  "IP address, user agent, browser and operating system, approximate region derived from IP, request timestamps, and audit events such as sign-ins and permission changes.":
    "dirección IP, agente de usuario, navegador y sistema operativo, región aproximada derivada de la IP, marcas de tiempo de solicitudes y eventos de auditoría como inicios de sesión y cambios de permisos.",
  "Cookie data:": "Datos de cookies:",
  "session identifiers, CSRF tokens, theme and workspace preferences. See":
    "identificadores de sesión, tokens CSRF, tema y preferencias del workspace. Consulta",
  "Cookies and tracking": "Cookies y rastreo",
  "Information from third parties": "Información de terceros",
  "If you sign in with GitHub or connect repositories, we receive your GitHub profile and installation metadata. If your organization uses SSO, your identity provider shares authentication assertions. Model providers return outputs and token usage, not new identity data about you.":
    "Si inicias sesión con GitHub o conectas repositorios, recibimos tu perfil de GitHub y los metadatos de instalación. Si tu organización usa SSO, tu proveedor de identidad comparte aserciones de autenticación. Los proveedores de modelos devuelven salidas y uso de tokens, no datos nuevos de identidad sobre ti.",
  "How we use data": "Cómo usamos los datos",
  "Provide the service: authenticate you, execute workflows, store runs, sync boards and deliver MCP tool calls.":
    "Prestar el servicio: autenticarte, ejecutar workflows, guardar ejecuciones, sincronizar tableros y entregar llamadas a herramientas MCP.",
  "Bill correctly: manage subscriptions, invoices, taxes, budgets and usage limits.":
    "Facturar correctamente: gestionar suscripciones, facturas, impuestos, presupuestos y límites de uso.",
  "Secure the platform: detect abuse, investigate incidents, enforce rate limits and maintain audit trails.":
    "Proteger la plataforma: detectar abusos, investigar incidentes, aplicar límites de uso y mantener registros de auditoría.",
  "Support you: answer tickets, debug issues and recover content when you ask.":
    "Darte soporte: responder tickets, depurar problemas y recuperar contenido cuando lo pidas.",
  "Improve the product: understand aggregate feature usage and fix defects. We do not use customer content to train models by default.":
    "Mejorar el producto: entender el uso agregado de funciones y corregir defectos. Por defecto no usamos el contenido de clientes para entrenar modelos.",
  "Comply with law: respond to valid legal process, sanctions screening and tax obligations.":
    "Cumplir la ley: responder a procesos legales válidos, verificación de sanciones y obligaciones fiscales.",
  "Communicate: send service notices, security alerts, and product updates you can opt out of.":
    "Comunicarnos: enviar avisos del servicio, alertas de seguridad y novedades del producto que puedes desactivar.",
  "AI processing": "Procesamiento con IA",
  "Intelligence uses large language models and other machine-learning systems to plan, generate, transform and evaluate workflow steps. When you run an agent, the prompt, relevant conversation context, tool definitions and the files or snippets you attach are sent to a model provider so it can produce a response.":
    "Intelligence usa modelos de lenguaje y otros sistemas de aprendizaje automático para planificar, generar, transformar y evaluar pasos de workflows. Cuando ejecutas un agente, el prompt, el contexto relevante de la conversación, las definiciones de herramientas y los archivos o fragmentos que adjuntas se envían a un proveedor de modelos para que produzca una respuesta.",
  "No training on customer content.": "Sin entrenamiento con contenido de clientes.",
  "We do not use customer content to train Intelligence models, and our model-provider agreements prohibit providers from training their models on inputs or outputs sent through the service.":
    "No usamos contenido de clientes para entrenar modelos de Intelligence, y nuestros acuerdos con proveedores de modelos les prohíben entrenar sus modelos con las entradas o salidas enviadas a través del servicio.",
  "Short-lived inference caches.": "Cachés de inferencia de corta duración.",
  "Providers may retain inputs for a limited period for abuse monitoring or legal compliance, typically 30 days or less, under their contractual terms.":
    "Los proveedores pueden conservar entradas por un período limitado para vigilar abusos o cumplir la ley, normalmente 30 días o menos, según sus términos contractuales.",
  "Run records.": "Registros de ejecuciones.",
  "Inputs, outputs, tool calls, timestamps and costs are stored in your workspace history according to your plan’s retention period so you can replay and audit runs.":
    "Las entradas, salidas, llamadas a herramientas, marcas de tiempo y costos se guardan en el historial de tu workspace según el período de retención de tu plan, para que puedas repetir y auditar ejecuciones.",
  "Human review.": "Revisión humana.",
  "We do not read customer content except when you ask for support, when investigating abuse or a security incident, or when required by law. Access is logged and restricted.":
    "No leemos contenido de clientes salvo cuando pides soporte, cuando investigamos abusos o un incidente de seguridad, o cuando la ley lo exige. El acceso se registra y está restringido.",
  "Opt-in feedback.": "Comentarios voluntarios.",
  "If you explicitly share an example with us to improve the product, we may use that example as described at the point of sharing.":
    "Si compartes explícitamente un ejemplo con nosotros para mejorar el producto, podemos usarlo como se describa al momento de compartirlo.",
  "Some organizations bring their own model provider keys. In that case, the provider’s terms and data-processing terms apply in addition to ours, and the provider may see the organization’s account identifiers.":
    "Algunas organizaciones usan sus propias claves de proveedores de modelos. En ese caso, los términos del proveedor y sus condiciones de tratamiento de datos aplican además de los nuestros, y el proveedor puede ver los identificadores de cuenta de la organización.",
  "Legal bases": "Bases legales",
  "Where GDPR or similar law applies, we rely on these legal bases:":
    "Cuando aplica el RGPD o una ley similar, nos apoyamos en estas bases legales:",
  "Contract:": "Contrato:",
  "processing needed to provide Intelligence to you or your organization.":
    "tratamiento necesario para prestarte Intelligence a ti o a tu organización.",
  "Legitimate interests:": "Intereses legítimos:",
  "securing the service, preventing abuse, improving features and communicating about the product, balanced against your rights.":
    "proteger el servicio, prevenir abusos, mejorar funciones y comunicarnos sobre el producto, en equilibrio con tus derechos.",
  "Consent:": "Consentimiento:",
  "optional marketing emails, non-essential cookies and any research program you choose to join.":
    "correos de marketing opcionales, cookies no esenciales y cualquier programa de investigación al que decidas unirte.",
  "Legal obligation:": "Obligación legal:",
  "tax, accounting, security and legal-request records.":
    "registros fiscales, contables, de seguridad y de solicitudes legales.",
  "You can withdraw consent at any time without affecting processing that happened before withdrawal.":
    "Puedes retirar tu consentimiento en cualquier momento sin afectar el tratamiento realizado antes del retiro.",
  "Sharing and subprocessors": "Con quién compartimos y subencargados",
  "We do not sell personal data. We share it only with:":
    "No vendemos datos personales. Solo los compartimos con:",
  "Service providers": "Proveedores de servicios",
  "that process data on our behalf under contracts with confidentiality, security and deletion obligations.":
    "que tratan datos en nuestro nombre bajo contratos con obligaciones de confidencialidad, seguridad y eliminación.",
  "for inference, as described above, without permission to train on the content.":
    "para inferencia, como se describe arriba, sin permiso para entrenar con el contenido.",
  "Your organization": "Tu organización",
  "and the people you invite, according to the roles and workspace settings an owner controls.":
    "y las personas que invites, según los roles y la configuración del workspace que controla un propietario.",
  "Integrations you enable": "Integraciones que actives",
  ", such as GitHub or Slack, when you choose to connect them.":
    ", como GitHub o Slack, cuando decidas conectarlas.",
  "Professional advisers and authorities": "Asesores profesionales y autoridades",
  "where required by law, to protect rights or safety, or in a merger, acquisition or asset sale subject to this policy.":
    "cuando lo exija la ley, para proteger derechos o la seguridad, o en una fusión, adquisición o venta de activos sujeta a esta política.",
  "Current subprocessors for the hosted service are listed below. We give customers 30 days’ notice (by email or in-product) before adding a subprocessor that processes customer content, and you can subscribe to updates at":
    "Los subencargados actuales del servicio alojado se listan abajo. Avisamos a los clientes con 30 días de antelación (por correo o en el producto) antes de agregar un subencargado que trate contenido de clientes, y puedes suscribirte a las novedades en",
  "Subprocessor": "Subencargado",
  "Purpose": "Finalidad",
  "Location": "Ubicación",
  "Data retention": "Conservación de datos",
  "We keep data only as long as needed for the purposes described above:":
    "Conservamos los datos solo el tiempo necesario para los fines descritos arriba:",
  "Retention": "Conservación",
  "Account and organization records": "Registros de cuenta y organización",
  "While active, plus 30 days after deletion":
    "Mientras estén activos, más 30 días tras la eliminación",
  "Run history and agent logs": "Historial de ejecuciones y registros de agentes",
  "7 days (Free), 90 days (Standard), unlimited (Scale) unless you delete sooner":
    "7 días (Free), 90 días (Standard), ilimitado (Scale), salvo que los elimines antes",
  "Deleted customer content": "Contenido de clientes eliminado",
  "Removed from live systems within 30 days; backup copies expire within 35 days":
    "Se borra de los sistemas activos en 30 días; las copias de seguridad vencen en 35 días",
  "Billing and tax records": "Registros de facturación e impuestos",
  "Up to 7 years where required by law": "Hasta 7 años cuando la ley lo exige",
  "Security and audit logs": "Registros de seguridad y auditoría",
  "12 months, or longer for an active investigation":
    "12 meses, o más si hay una investigación activa",
  "Support conversations": "Conversaciones de soporte",
  "24 months after the ticket closes": "24 meses después de cerrar el ticket",
  "Model-provider inference logs": "Registros de inferencia de proveedores de modelos",
  "Typically 30 days or less, under provider terms":
    "Normalmente 30 días o menos, según los términos del proveedor",
  "Legal holds, fraud prevention and dispute resolution may extend retention. When data is no longer needed it is deleted or irreversibly aggregated.":
    "Las retenciones legales, la prevención de fraude y la resolución de disputas pueden extender la conservación. Cuando los datos ya no se necesitan, se eliminan o se agregan de forma irreversible.",
  "Security": "Seguridad",
  "Security is a product requirement, not a paragraph. Our controls include:":
    "La seguridad es un requisito del producto, no un párrafo. Nuestros controles incluyen:",
  "TLS 1.2+ for data in transit and AES-256 encryption for data at rest in managed storage.":
    "TLS 1.2+ para datos en tránsito y cifrado AES-256 para datos en reposo en almacenamiento administrado.",
  "Hashed API tokens, scoped permissions, short-lived sessions and organization-level role checks.":
    "Tokens de API con hash, permisos con alcance, sesiones cortas y comprobación de roles por organización.",
  "Tenant isolation enforced at the application and database-query layers.":
    "Aislamiento entre clientes aplicado en la aplicación y en las consultas a la base de datos.",
  "Audit logging for sign-ins, token creation, permission changes and approval decisions.":
    "Auditoría de inicios de sesión, creación de tokens, cambios de permisos y decisiones de aprobación.",
  "Least-privilege access for staff, with mandatory multi-factor authentication and reviewed access.":
    "Acceso de mínimo privilegio para el personal, con autenticación multifactor obligatoria y accesos revisados.",
  "Secure development practices, dependency scanning, code review and periodic third-party penetration testing.":
    "Prácticas de desarrollo seguro, análisis de dependencias, revisión de código y pruebas de penetración periódicas de terceros.",
  "Documented incident response with customer notification where required by law or contract.":
    "Respuesta a incidentes documentada, con aviso a clientes cuando lo exija la ley o el contrato.",
  "No system is perfectly secure. We are pursuing SOC 2 Type II and do not claim SOC 2 certification today; current reports and security documentation can be requested at":
    "Ningún sistema es perfectamente seguro. Trabajamos para obtener SOC 2 Type II y hoy no afirmamos tener certificación SOC 2; los informes actuales y la documentación de seguridad se pueden solicitar en",
  ". If you find a vulnerability, please report it there with reproduction steps. We will acknowledge your report and keep you updated.":
    ". Si encuentras una vulnerabilidad, repórtala ahí con los pasos para reproducirla. Confirmaremos tu reporte y te mantendremos al tanto.",
  "International transfers": "Transferencias internacionales",
  "Intelligence is operated from Nuevo León, Mexico. Personal data may also be processed in other countries where service providers operate. Where we transfer personal data out of the EU, UK or Switzerland, we rely on the European Commission’s Standard Contractual Clauses, the UK Addendum and, where applicable, supplementary technical measures such as encryption and access controls.":
    "Intelligence opera desde Nuevo León, México. Los datos personales también pueden tratarse en otros países donde operan proveedores de servicios. Cuando transferimos datos personales fuera de la UE, el Reino Unido o Suiza, nos apoyamos en las Cláusulas Contractuales Tipo de la Comisión Europea, el Anexo del Reino Unido y, cuando corresponde, medidas técnicas complementarias como cifrado y controles de acceso.",
  "Your rights and choices": "Tus derechos y opciones",
  "Depending on where you live, you may have the right to access, correct, delete, export, restrict or object to processing of your personal data, and to withdraw consent. You can:":
    "Según dónde vivas, puedes tener derecho a acceder, corregir, eliminar, exportar, limitar u oponerte al tratamiento de tus datos personales, y a retirar tu consentimiento. Puedes:",
  "Update your profile and workspace settings directly in the product.":
    "Actualizar tu perfil y la configuración del workspace directamente en el producto.",
  "Export workspace data from settings, or request an export by email.":
    "Exportar datos del workspace desde la configuración o solicitar una exportación por correo.",
  "Opt out of product emails from the unsubscribe link, while still receiving security and billing notices.":
    "Cancelar los correos de producto con el enlace de baja, sin dejar de recibir avisos de seguridad y facturación.",
  "to exercise a right or authorize an agent to act for you.":
    "para ejercer un derecho o autorizar a un representante que actúe por ti.",
  "We respond within 30 days for most requests and within one month for GDPR requests, extendable where legally allowed. We may need to verify your identity first. If your data was submitted to an organization’s workspace, that organization is the controller; we will forward your request or explain how to contact them. You can also complain to your local supervisory authority, though we would appreciate the chance to resolve it first.":
    "Respondemos en 30 días para la mayoría de las solicitudes y en un mes para solicitudes del RGPD, con prórroga cuando la ley lo permite. Es posible que primero debamos verificar tu identidad. Si tus datos se enviaron al workspace de una organización, esa organización es la responsable; le reenviaremos tu solicitud o te explicaremos cómo contactarla. También puedes presentar una queja ante tu autoridad de control local, aunque agradeceríamos la oportunidad de resolverlo primero.",
  "We do not discriminate against you for exercising a privacy right. We do not sell personal data or use it for targeted advertising, so there is nothing to opt out of in that sense.":
    "No te discriminamos por ejercer un derecho de privacidad. No vendemos datos personales ni los usamos para publicidad dirigida, así que en ese sentido no hay nada de lo que excluirse.",
  "We use strictly necessary cookies for authentication, CSRF protection and session continuity. Preference cookies remember your theme and last workspace. We use privacy-preserving product analytics to understand aggregate usage; we do not use third-party advertising cookies or cross-site tracking pixels.":
    "Usamos cookies estrictamente necesarias para autenticación, protección CSRF y continuidad de la sesión. Las cookies de preferencias recuerdan tu tema y último workspace. Usamos analítica de producto que preserva la privacidad para entender el uso agregado; no usamos cookies publicitarias de terceros ni píxeles de rastreo entre sitios.",
  "You can clear or block cookies in your browser, but essential cookies are required to sign in. We honor Global Privacy Control signals where technically feasible.":
    "Puedes borrar o bloquear cookies en tu navegador, pero las cookies esenciales son necesarias para iniciar sesión. Respetamos las señales de Global Privacy Control cuando es técnicamente posible.",
  "Children": "Menores",
  "Intelligence is a developer product for people at least 18 years old. It is not directed to children, and we do not knowingly collect personal data from anyone under 16. If we learn that a child has created an account, we will delete the data. Contact":
    "Intelligence es un producto de desarrollo para personas de al menos 18 años. No está dirigido a menores y no recopilamos a sabiendas datos personales de personas menores de 16 años. Si sabemos que un menor creó una cuenta, eliminaremos los datos. Contacta a",
  "if you believe that has happened.": "si crees que eso ocurrió.",
  "Changes to this policy": "Cambios a esta política",
  "We may update this policy as our product or the law changes. For material changes we will email account owners or post a notice in the product at least 30 days before the change takes effect, unless a shorter period is required by law. The “Last updated” date at the top reflects the current version, and earlier versions are available on request.":
    "Podemos actualizar esta política cuando cambien el producto o la ley. Para cambios importantes, enviaremos un correo a los propietarios de cuentas o publicaremos un aviso en el producto al menos 30 días antes de que el cambio entre en vigor, salvo que la ley exija un plazo menor. La fecha de “Última actualización” de arriba refleja la versión actual, y las versiones anteriores están disponibles a solicitud.",
  "Contact": "Contacto",
  "Jose Rafael Martinez Bocaegra, located in Nuevo León, Mexico, is responsible for the processing described here. Reach us for privacy questions, data requests, subprocessor notices or security reports:":
    "Jose Rafael Martinez Bocaegra, ubicado en Nuevo León, México, es responsable del tratamiento descrito aquí. Escríbenos para preguntas de privacidad, solicitudes de datos, avisos de subencargados o reportes de seguridad:",
  "Data requests & privacy": "Solicitudes de datos y privacidad",
  "Security & disclosures": "Seguridad y divulgaciones",
  "DPAs & contracts": "Contratos y acuerdos de datos",
  "General questions": "Preguntas generales",
  "Terms of Service · Intelligence": "Términos del servicio · Intelligence",
  "The agreement that governs your use of Intelligence, the workflow canvas, AI agents, MCP server and developer platform.":
    "El acuerdo que rige tu uso de Intelligence, el lienzo de workflows, los agentes de IA, el servidor MCP y la plataforma para desarrolladores.",
  "Terms of Service": "Términos del servicio",
  "These terms form the agreement between you and Jose Rafael Martinez Bocaegra, located in Nuevo León, Mexico, for the Intelligence developer platform: the workflow canvas, versioned agents, runs, kanban, repository integrations, database tooling and the Intelligence MCP server.":
    "Estos términos forman el acuerdo entre tú y Jose Rafael Martinez Bocaegra, ubicado en Nuevo León, México, para la plataforma de desarrollo Intelligence: el lienzo de workflows, los agentes versionados, las ejecuciones, el kanban, las integraciones de repositorios, las herramientas de base de datos y el servidor MCP de Intelligence.",
  "Questions about this agreement?": "¿Preguntas sobre este acuerdo?",
  "This document is written for clarity, but it is not legal advice. If you are evaluating it for a company, procurement or a regulated workload, have your own counsel review it. Plain-language summaries are not part of the agreement.":
    "Este documento busca ser claro, pero no es asesoría legal. Si lo evalúas para una empresa, una compra o una carga de trabajo regulada, pide a tu propio asesor que lo revise. Los resúmenes en lenguaje sencillo no forman parte del acuerdo.",
  "Acceptance of terms": "Aceptación de los términos",
  "By creating an account, accessing subq.dev, using the hosted workspace, or connecting a client to the Intelligence MCP server, you agree to these Terms of Service (the":
    "Al crear una cuenta, acceder a subq.dev, usar el workspace alojado o conectar un cliente al servidor MCP de Intelligence, aceptas estos Términos del servicio (los",
  "“Terms”": "“Términos”",
  ") and to our": ") y nuestra",
  ". If you use Intelligence on behalf of an organization, you represent that you have authority to bind that organization, and “you” refers to both you and the organization.":
    ". Si usas Intelligence en nombre de una organización, declaras que tienes autoridad para obligarla, y “tú” se refiere tanto a ti como a la organización.",
  "If you do not agree to these Terms, do not use the service. If you are using Intelligence as an employee or contractor, your organization may have a separate written agreement with us. If that agreement conflicts with these Terms, the signed agreement controls for that organization.":
    "Si no aceptas estos Términos, no uses el servicio. Si usas Intelligence como empleado o contratista, tu organización puede tener un acuerdo escrito aparte con nosotros. Si ese acuerdo contradice estos Términos, el acuerdo firmado prevalece para esa organización.",
  "The Intelligence service": "El servicio de Intelligence",
  "Intelligence is a developer platform for designing agentic workflows on a canvas, configuring AI agents, executing runs, reviewing outputs, tracking work on shared boards, connecting source repositories and databases, and exposing tools to compatible MCP clients. We provide the service on a subscription or usage basis, as described on our":
    "Intelligence es una plataforma de desarrollo para diseñar workflows con agentes en un lienzo, configurar agentes de IA, ejecutar workflows, revisar salidas, dar seguimiento al trabajo en tableros compartidos, conectar repositorios y bases de datos, y exponer herramientas a clientes MCP compatibles. Prestamos el servicio por suscripción o por uso, como se describe en nuestra",
  "pricing page": "página de precios",
  "We may add, change or retire features over time. We will not materially reduce the core functionality of a paid plan during its current billing period. Some capabilities depend on third-party models, providers or integrations and may change as those providers do.":
    "Podemos agregar, cambiar o retirar funciones con el tiempo. No reduciremos de forma importante la funcionalidad principal de un plan de pago durante su período de facturación vigente. Algunas capacidades dependen de modelos, proveedores o integraciones de terceros y pueden cambiar cuando ellos cambien.",
  "Availability": "Disponibilidad",
  "We work to keep Intelligence available and reliable, but the service is not promised to be uninterrupted. Scheduled maintenance, provider incidents and security events may affect availability. Any uptime commitment for an enterprise plan is stated in that plan’s written order form or service-level agreement, not in these Terms.":
    "Trabajamos para mantener Intelligence disponible y confiable, pero no prometemos un servicio sin interrupciones. El mantenimiento programado, los incidentes de proveedores y los eventos de seguridad pueden afectar la disponibilidad. Cualquier compromiso de disponibilidad de un plan empresarial consta en su formulario de pedido o acuerdo de nivel de servicio por escrito, no en estos Términos.",
  "Accounts and eligibility": "Cuentas y elegibilidad",
  "You must be at least 18 years old, or the age of majority where you live, to create an account. You must provide accurate account information, keep it current, and maintain the security of your credentials, API tokens and connected repositories.":
    "Debes tener al menos 18 años, o la mayoría de edad donde vivas, para crear una cuenta. Debes dar información de cuenta correcta, mantenerla al día y proteger tus credenciales, tokens de API y repositorios conectados.",
  "You are responsible for activity that occurs under your account and tokens.":
    "Eres responsable de la actividad que ocurra con tu cuenta y tus tokens.",
  "Do not share an individual account; use organization seats for teammates.":
    "No compartas una cuenta individual; usa asientos de la organización para tus compañeros.",
  "Notify us promptly at": "Avísanos de inmediato en",
  "if you suspect unauthorized access.": "si sospechas un acceso no autorizado.",
  "We may require additional verification for accounts that appear automated, abusive or fraudulent.":
    "Podemos exigir verificación adicional para cuentas que parezcan automatizadas, abusivas o fraudulentas.",
  "Organizations and workspaces": "Organizaciones y workspaces",
  "An organization owner controls billing, membership and the workspace settings for an organization. Administrators can invite members, assign roles, connect integrations and access content created in the organization’s workspaces. If you join an organization, the owner or an administrator may be able to see, export, restrict or delete your content in that organization.":
    "El propietario de una organización controla la facturación, la membresía y la configuración del workspace. Los administradores pueden invitar miembros, asignar roles, conectar integraciones y acceder al contenido creado en los workspaces de la organización. Si te unes a una organización, el propietario o un administrador puede ver, exportar, restringir o eliminar tu contenido en esa organización.",
  "Seats are assigned to people, not to shared logins. You are responsible for removing access when a teammate leaves. Usage in a workspace is attributed to the organization that owns it, and the organization is responsible for the conduct of its members.":
    "Los asientos se asignan a personas, no a accesos compartidos. Eres responsable de retirar el acceso cuando un compañero se va. El uso de un workspace se atribuye a la organización que lo posee, y la organización es responsable de la conducta de sus miembros.",
  "Plans, fees and billing": "Planes, tarifas y facturación",
  "Paid plans are billed in advance in U.S. dollars, monthly or yearly, through our payment processor. Prices on the":
    "Los planes de pago se cobran por adelantado en dólares estadounidenses, de forma mensual o anual, mediante nuestro procesador de pagos. Los precios de la",
  "are shown per month; yearly plans display the discounted monthly equivalent and are charged for the full year at checkout.":
    "se muestran por mes; los planes anuales muestran el equivalente mensual con descuento y se cobran por el año completo al pagar.",
  "Auto-renewal.": "Renovación automática.",
  "Subscriptions renew automatically until cancelled. You can cancel from the billing settings in your workspace; access continues until the end of the paid period.":
    "Las suscripciones se renuevan automáticamente hasta que las canceles. Puedes cancelar desde la configuración de facturación de tu workspace; el acceso continúa hasta el final del período pagado.",
  "Refunds.": "Reembolsos.",
  "Fees are non-refundable except where required by law or expressly stated in a signed order form. We do not provide prorated refunds for partial periods or unused runs.":
    "Las tarifas no son reembolsables salvo cuando lo exija la ley o conste expresamente en un formulario de pedido firmado. No damos reembolsos prorrateados por períodos parciales ni por ejecuciones sin usar.",
  "Taxes.": "Impuestos.",
  "Prices on the pricing page include taxes. We don’t add taxes on top at checkout: Stripe charges the listed price.":
    "Los precios de la página de precios incluyen impuestos. No sumamos impuestos al pagar: Stripe cobra el precio publicado.",
  "Price changes.": "Cambios de precio.",
  "We may change prices with at least 30 days’ notice before your next renewal. Continuing the subscription after renewal means you accept the new price.":
    "Podemos cambiar los precios con al menos 30 días de aviso antes de tu próxima renovación. Continuar la suscripción después de la renovación significa que aceptas el nuevo precio.",
  "Overages and budgets.": "Excedentes y presupuestos.",
  "Where a plan includes usage limits, you can set budgets and alerts. Work may pause when a limit is reached unless you enable overage billing.":
    "Cuando un plan incluye límites de uso, puedes fijar presupuestos y alertas. El trabajo puede pausarse al llegar a un límite, salvo que actives el cobro de excedentes.",
  "Failed payments.": "Pagos fallidos.",
  "We may retry a failed charge, notify your billing contact and suspend paid features after a reasonable grace period.":
    "Podemos reintentar un cobro fallido, avisar a tu contacto de facturación y suspender funciones de pago tras un período de gracia razonable.",
  "Usage-based model charges are passed through at the rates shown in the workspace. If you bring your own model keys (BYOK), your provider bills you directly and their terms apply.":
    "Los cargos por uso de modelos se trasladan a las tarifas que se muestran en el workspace. Si usas tus propias claves de modelo (BYOK), tu proveedor te cobra directamente y aplican sus términos.",
  "Your content": "Tu contenido",
  "You own your content.": "Tu contenido es tuyo.",
  "As between you and Intelligence, you retain all rights in the workflow graphs, prompts, files, code, database schemas, agent instructions, board cards and other materials you submit to the service, and in the outputs generated for you from them (“Your Content”).":
    "Entre tú e Intelligence, conservas todos los derechos sobre los grafos de workflows, prompts, archivos, código, esquemas de bases de datos, instrucciones de agentes, tarjetas de tableros y demás materiales que envíes al servicio, y sobre las salidas generadas para ti a partir de ellos (“Tu Contenido”).",
  "You grant Intelligence a worldwide, non-exclusive, royalty-free license to host, store, copy, transmit, display and process Your Content as needed to provide, secure, support and improve the service, and as described in our":
    "Otorgas a Intelligence una licencia mundial, no exclusiva y libre de regalías para alojar, almacenar, copiar, transmitir, mostrar y procesar Tu Contenido según sea necesario para prestar, proteger, dar soporte y mejorar el servicio, y como se describe en nuestra",
  ". This license ends when Your Content is deleted, except for backups, legal records and content retained under a lawful basis.":
    ". Esta licencia termina cuando se elimina Tu Contenido, salvo copias de seguridad, registros legales y contenido conservado con una base legal.",
  "You are responsible for Your Content and for having the rights needed to submit it. Do not upload secrets you do not want processed, or content that violates the law or another person’s rights. We may remove content that violates these Terms or applicable law, but we are not obligated to review all content.":
    "Eres responsable de Tu Contenido y de tener los derechos necesarios para enviarlo. No subas secretos que no quieras procesar, ni contenido que infrinja la ley o los derechos de otra persona. Podemos retirar contenido que infrinja estos Términos o la ley aplicable, pero no estamos obligados a revisar todo el contenido.",
  "AI processing and outputs": "Procesamiento con IA y salidas",
  "Intelligence uses machine-learning models to plan, generate, transform, summarize, classify and execute parts of your workflows. Model providers process inputs under contract and are not permitted to train their models on your content. We do not use customer content to train Intelligence models unless you explicitly opt in to a research or feedback program.":
    "Intelligence usa modelos de aprendizaje automático para planificar, generar, transformar, resumir, clasificar y ejecutar partes de tus workflows. Los proveedores de modelos procesan entradas bajo contrato y no pueden entrenar sus modelos con tu contenido. No usamos contenido de clientes para entrenar modelos de Intelligence salvo que aceptes explícitamente participar en un programa de investigación o comentarios.",
  "AI outputs are probabilistic. They may be incomplete, inaccurate, biased or insecure, and generated code may not compile or may contain vulnerabilities. You are responsible for reviewing outputs before relying on them, particularly for security, legal, financial, medical or other high-impact decisions. Intelligence does not provide professional advice, and agent output is not a substitute for a qualified human.":
    "Las salidas de la IA son probabilísticas. Pueden ser incompletas, inexactas, sesgadas o inseguras, y el código generado puede no compilar o contener vulnerabilidades. Eres responsable de revisar las salidas antes de confiar en ellas, en especial para decisiones de seguridad, legales, financieras, médicas u otras de alto impacto. Intelligence no presta asesoría profesional, y la salida de un agente no sustituye a una persona calificada.",
  "Prompts and context may be sent to model providers to fulfill your request.":
    "Los prompts y el contexto pueden enviarse a proveedores de modelos para atender tu solicitud.",
  "Outputs may resemble material from other sources; we do not guarantee originality.":
    "Las salidas pueden parecerse a material de otras fuentes; no garantizamos originalidad.",
  "You must keep a human decision-maker in the loop for decisions that affect people’s rights, access or safety.":
    "Debes mantener a una persona a cargo de las decisiones que afecten los derechos, el acceso o la seguridad de las personas.",
  "Acceptable use": "Uso aceptable",
  "You may use Intelligence only for lawful purposes and in a way that does not harm the service, other customers or third parties. You agree not to:":
    "Solo puedes usar Intelligence para fines lícitos y sin dañar el servicio, a otros clientes ni a terceros. Aceptas no:",
  "Break the law, infringe intellectual property, or violate privacy or publicity rights.":
    "Infringir la ley, la propiedad intelectual ni los derechos de privacidad o de imagen.",
  "Upload malware, ransomware, credential stealers or code whose primary purpose is harm.":
    "Subir malware, ransomware, ladrones de credenciales o código cuyo fin principal sea causar daño.",
  "Attempt to access another tenant’s data, probe the service without authorization, or bypass rate limits and authentication.":
    "Intentar acceder a datos de otro cliente, sondear el servicio sin autorización ni eludir límites de uso y autenticación.",
  "Reverse engineer the service except where permitted by law, or resell it as a competing hosted product without a written agreement.":
    "Hacer ingeniería inversa del servicio, salvo cuando la ley lo permita, ni revenderlo como producto alojado competidor sin un acuerdo escrito.",
  "Mine cryptocurrency, run denial-of-service workloads, or use the sandbox for purposes unrelated to your workflow.":
    "Minar criptomonedas, ejecutar cargas de denegación de servicio ni usar el sandbox para fines ajenos a tu workflow.",
  "Send spam, generate deceptive content, impersonate a person or organization, or build systems intended to manipulate people.":
    "Enviar spam, generar contenido engañoso, suplantar a una persona u organización ni construir sistemas destinados a manipular personas.",
  "Make automated decisions about employment, housing, credit, education, healthcare or criminal justice without meaningful human review and required legal safeguards.":
    "Tomar decisiones automatizadas sobre empleo, vivienda, crédito, educación, salud o justicia penal sin una revisión humana significativa y las garantías legales exigidas.",
  "Use the service to develop weapons, violate export controls or sanctions, or facilitate serious harm.":
    "Usar el servicio para desarrollar armas, infringir controles de exportación o sanciones, ni facilitar daños graves.",
  "We may investigate and restrict usage that we reasonably believe violates this section. We may report unlawful activity to appropriate authorities.":
    "Podemos investigar y restringir el uso que razonablemente creamos que infringe esta sección. Podemos reportar actividades ilícitas a las autoridades competentes.",
  "Third-party services": "Servicios de terceros",
  "Intelligence connects to services such as GitHub, model providers, package registries and databases. When you enable an integration, you authorize us to exchange data with that provider on your behalf. Third-party services are governed by their own terms and privacy policies, not ours.":
    "Intelligence se conecta a servicios como GitHub, proveedores de modelos, registros de paquetes y bases de datos. Al activar una integración, nos autorizas a intercambiar datos con ese proveedor en tu nombre. Los servicios de terceros se rigen por sus propios términos y políticas de privacidad, no por los nuestros.",
  "We are not responsible for third-party services, including their availability, security practices or changes to their APIs. If a provider’s model or endpoint is retired, we may route the request to a comparable fallback configured in your workspace.":
    "No somos responsables de los servicios de terceros, incluida su disponibilidad, sus prácticas de seguridad o los cambios en sus API. Si se retira el modelo o endpoint de un proveedor, podemos dirigir la solicitud a una alternativa comparable configurada en tu workspace.",
  "Our intellectual property": "Nuestra propiedad intelectual",
  "Intelligence and its licensors own the service, the Intelligence name and marks, the visual design, the runtime, the documentation and all improvements to them. These Terms grant you a limited, non-exclusive, non-transferable right to use the service during your subscription; they do not transfer ownership.":
    "Intelligence y sus licenciantes son dueños del servicio, el nombre y las marcas de Intelligence, el diseño visual, el motor, la documentación y todas sus mejoras. Estos Términos te otorgan un derecho limitado, no exclusivo e intransferible de usar el servicio durante tu suscripción; no transfieren la propiedad.",
  "Intelligence may include open-source components. Those components remain under their respective licenses, which take precedence over these Terms for the component itself.":
    "Intelligence puede incluir componentes de código abierto. Esos componentes se mantienen bajo sus respectivas licencias, que prevalecen sobre estos Términos para el componente en sí.",
  "If you send us feedback or suggestions, you grant us a perpetual, royalty-free license to use them without obligation to you. We appreciate it, but we cannot promise attribution.":
    "Si nos envías comentarios o sugerencias, nos otorgas una licencia perpetua y libre de regalías para usarlos sin obligación hacia ti. Lo agradecemos, pero no podemos prometer atribución.",
  "Beta and preview features": "Funciones beta y preliminares",
  "Features labeled beta, preview, experimental or “coming soon” are offered as-is for evaluation. They may change, break or be removed without notice, may have weaker security or reliability guarantees, and should not be used for production workloads without your own assessment. Data created in a preview feature may not be migratable.":
    "Las funciones marcadas como beta, preliminares, experimentales o “próximamente” se ofrecen tal cual para evaluación. Pueden cambiar, fallar o eliminarse sin aviso, pueden tener garantías de seguridad o confiabilidad más débiles, y no deben usarse en producción sin tu propia evaluación. Es posible que los datos creados en una función preliminar no se puedan migrar.",
  "Suspension and termination": "Suspensión y terminación",
  "You may stop using Intelligence at any time and cancel your subscription from billing settings. We may suspend or terminate access immediately if you materially breach these Terms, if required by law, or if your use creates a security or operational risk. We may also terminate for convenience with 30 days’ notice.":
    "Puedes dejar de usar Intelligence en cualquier momento y cancelar tu suscripción desde la configuración de facturación. Podemos suspender o terminar el acceso de inmediato si incumples estos Términos de forma importante, si la ley lo exige o si tu uso crea un riesgo de seguridad u operativo. También podemos terminar por conveniencia con 30 días de aviso.",
  "After termination, you have 30 days to export Your Content unless we are required to retain it or it was already deleted. We may delete it after that period. Sections that by their nature should survive, including content ownership, disclaimers, liability, indemnity and governing law, survive termination.":
    "Tras la terminación, tienes 30 días para exportar Tu Contenido, salvo que debamos conservarlo o ya se haya eliminado. Podemos eliminarlo después de ese período. Las secciones que por su naturaleza deban subsistir, incluidas la titularidad del contenido, las exclusiones de garantías, la responsabilidad, la indemnización y la ley aplicable, subsisten tras la terminación.",
  "Disclaimers": "Exclusión de garantías",
  "THE SERVICE IS PROVIDED “AS IS” AND “AS AVAILABLE.” TO THE MAXIMUM EXTENT PERMITTED BY LAW, INTELLIGENCE DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, NON-INFRINGEMENT AND ANY WARRANTY THAT OUTPUTS WILL BE ACCURATE, COMPLETE, SECURE OR SUITABLE FOR YOUR USE. We do not warrant that the service will be uninterrupted or error-free, or that any defect will be corrected.":
    "EL SERVICIO SE PRESTA “TAL CUAL” Y “SEGÚN DISPONIBILIDAD”. EN LA MEDIDA MÁXIMA QUE PERMITA LA LEY, INTELLIGENCE RECHAZA TODA GARANTÍA, EXPRESA O IMPLÍCITA, INCLUIDAS LAS DE COMERCIABILIDAD, IDONEIDAD PARA UN FIN PARTICULAR, TITULARIDAD, NO INFRACCIÓN Y CUALQUIER GARANTÍA DE QUE LAS SALIDAS SERÁN EXACTAS, COMPLETAS, SEGURAS O ADECUADAS PARA TU USO. No garantizamos que el servicio sea ininterrumpido o libre de errores, ni que se corrija todo defecto.",
  "Some jurisdictions do not allow the exclusion of certain warranties, so part of this section may not apply to you.":
    "Algunas jurisdicciones no permiten excluir ciertas garantías, por lo que parte de esta sección puede no aplicarte.",
  "Limitation of liability": "Limitación de responsabilidad",
  "TO THE MAXIMUM EXTENT PERMITTED BY LAW, NEITHER PARTY WILL BE LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL OR PUNITIVE DAMAGES, OR FOR LOST PROFITS, REVENUE, DATA OR GOODWILL, EVEN IF ADVISED OF THE POSSIBILITY.":
    "EN LA MEDIDA MÁXIMA QUE PERMITA LA LEY, NINGUNA DE LAS PARTES SERÁ RESPONSABLE POR DAÑOS INDIRECTOS, INCIDENTALES, ESPECIALES, CONSECUENTES O PUNITIVOS, NI POR PÉRDIDA DE GANANCIAS, INGRESOS, DATOS O REPUTACIÓN COMERCIAL, AUNQUE SE LE HAYA ADVERTIDO DE LA POSIBILIDAD.",
  "INTELLIGENCE’S TOTAL LIABILITY FOR ALL CLAIMS RELATING TO THE SERVICE WILL NOT EXCEED THE GREATER OF (A) THE AMOUNT YOU PAID US IN THE 12 MONTHS BEFORE THE EVENT GIVING RISE TO THE CLAIM OR (B) US$100. These limits do not apply to fraud, willful misconduct, gross negligence, or liability that cannot be limited by law.":
    "LA RESPONSABILIDAD TOTAL DE INTELLIGENCE POR TODAS LAS RECLAMACIONES RELACIONADAS CON EL SERVICIO NO EXCEDERÁ EL MAYOR DE (A) EL MONTO QUE NOS PAGASTE EN LOS 12 MESES ANTERIORES AL HECHO QUE ORIGINA LA RECLAMACIÓN O (B) US$100. Estos límites no aplican a fraude, dolo, negligencia grave ni a responsabilidades que la ley no permita limitar.",
  "Indemnification": "Indemnización",
  "You will defend and indemnify Intelligence and its officers, employees and contractors against third-party claims, damages and reasonable legal fees arising from (a) Your Content, (b) your use of the service in violation of these Terms or law, or (c) your products or agent outputs. We will promptly notify you of a claim and reasonably cooperate at your expense. You may not settle a claim in a way that admits fault by us without our consent.":
    "Defenderás e indemnizarás a Intelligence y a sus directivos, empleados y contratistas frente a reclamaciones de terceros, daños y honorarios legales razonables que surjan de (a) Tu Contenido, (b) tu uso del servicio en infracción de estos Términos o de la ley, o (c) tus productos o las salidas de tus agentes. Te avisaremos pronto de una reclamación y cooperaremos razonablemente a tu costa. No puedes llegar a un acuerdo que admita culpa nuestra sin nuestro consentimiento.",
  "Governing law and disputes": "Ley aplicable y disputas",
  "These Terms are governed by the applicable laws of Nuevo León, Mexico. Before filing a claim, you agree to contact":
    "Estos Términos se rigen por las leyes aplicables de Nuevo León, México. Antes de presentar una reclamación, aceptas contactar a",
  "and attempt to resolve the dispute informally for at least 30 days. If that fails, disputes will be submitted to the competent courts in Nuevo León, Mexico, except that either party may seek relief in any court of competent jurisdiction for intellectual-property or injunctive matters.":
    "e intentar resolver la disputa de manera informal durante al menos 30 días. Si eso falla, las disputas se someterán a los tribunales competentes de Nuevo León, México, salvo que cualquiera de las partes puede acudir a cualquier tribunal competente en asuntos de propiedad intelectual o medidas cautelares.",
  "Nothing in this section prevents you from bringing a claim in a consumer-protection forum where mandatory local law gives you that right.":
    "Nada en esta sección te impide presentar una reclamación ante una instancia de protección al consumidor cuando la ley local obligatoria te dé ese derecho.",
  "Changes to these terms": "Cambios a estos términos",
  "We may update these Terms as the product evolves. If a change is material, we will provide notice by email or in the product at least 30 days before it takes effect, unless the change is required sooner by law or to address a security issue. Continuing to use Intelligence after the effective date means you accept the updated Terms. The “Last updated” date at the top always reflects the current version.":
    "Podemos actualizar estos Términos a medida que evolucione el producto. Si un cambio es importante, avisaremos por correo o en el producto al menos 30 días antes de que entre en vigor, salvo que la ley lo exija antes o sea para atender un problema de seguridad. Seguir usando Intelligence después de la fecha de vigencia significa que aceptas los Términos actualizados. La fecha de “Última actualización” de arriba siempre refleja la versión actual.",
  "Jose Rafael Martinez Bocaegra, located in Nuevo León, Mexico, is responsible for these Terms. Questions about security or a data-processing agreement can be sent to the addresses below. We aim to respond within five business days.":
    "Jose Rafael Martinez Bocaegra, ubicado en Nuevo León, México, es responsable de estos Términos. Las preguntas sobre seguridad o un acuerdo de tratamiento de datos se pueden enviar a las direcciones de abajo. Procuramos responder en cinco días hábiles.",
  "Contracts & terms": "Contratos y términos",
  "Privacy & data requests": "Privacidad y solicitudes de datos",
  "Vulnerability reports": "Reportes de vulnerabilidades",
  "Everything else": "Todo lo demás",
  "Draw a workflow. Run it with AI agents.": "Dibuja un workflow. Ejecútalo con agentes de IA.",
  "Turn an Excalidraw diagram into a validated, versioned workflow and run it with AI agents, budgets and human approvals.":
    "Convierte un diagrama de Excalidraw en un workflow validado y versionado, y ejecútalo con agentes de IA, presupuestos y aprobaciones humanas.",
  "Product": "Producto",
  "Roadmap": "Hoja de ruta",
  "About": "Acerca de",
  "MCP Docs": "Documentación MCP",
  "Agents": "Agentes",
  "Sign up": "Registrarse",
  "Repositories": "Repositorios",
  "Database ERD": "ERD de base de datos",
  "Steps per run": "Pasos por ejecución",
  "Attempts per step": "Intentos por paso",
  "Agent step timeout": "Tiempo límite de un agente",
  "10 minutes": "10 minutos",
  "HTTP step timeout": "Tiempo límite HTTP",
  "30 seconds": "30 segundos",
  "Workflow compiler": "Compilador de workflows",
  "Excalidraw scenes to validated graphs, with immutable versions.":
    "De escenas de Excalidraw a grafos validados, con versiones inmutables.",
  "Durable runs": "Ejecuciones durables",
  "Retries, timeouts, cancellation, live events and resume after a restart.":
    "Reintentos, tiempos límite, cancelación, eventos en vivo y reanudación tras un reinicio.",
  "Approvals and budgets": "Aprobaciones y presupuestos",
  "Human decisions and a spending limit for each run.":
    "Decisiones humanas y un límite de gasto por ejecución.",
  "Provider keys": "Claves de proveedores",
  "Your own credentials, encrypted and scoped to your user.":
    "Tus propias credenciales, cifradas y limitadas a tu usuario.",
  "In progress": "En progreso",
  "Planned": "Planeado",
  "Agent versions": "Versiones de agentes",
  "Tool permissions, saved test cases and side-by-side comparison.":
    "Permisos de herramientas, casos de prueba guardados y comparación lado a lado.",
  "GitHub and Kanban": "GitHub y Kanban",
  "Selected repositories, issues and boards shared by people and agents.":
    "Repositorios, issues y tableros seleccionados, compartidos por personas y agentes.",
  "Planner and Coder": "Planner y Coder",
  "From an issue to an approved plan, then to a pull request a person merges.":
    "De un issue a un plan aprobado, y luego a un pull request que integra una persona.",
  "Visual schema changes with a SQL preview and approved migrations.":
    "Cambios visuales de esquema con vista previa de SQL y migraciones aprobadas.",
  "Draw": "Dibuja",
  "Sketch shapes and arrows in Excalidraw.": "Traza figuras y flechas en Excalidraw.",
  "Validate": "Valida",
  "Compile the drawing into a typed graph.": "Compila el dibujo en un grafo tipado.",
  "Publish": "Publica",
  "Freeze the graph as a numbered version.": "Congela el grafo como una versión numerada.",
  "Run": "Ejecuta",
  "Execute the latest version on a worker.": "Corre la última versión en un worker.",
  "Start manually": "Iniciar manualmente",
  "Succeeded": "Completado",
  "Summarize the issue": "Resumir el issue",
  "Is it a bug?": "¿Es un bug?",
  "Waiting": "En espera",
  "Post the reply": "Publicar la respuesta",
  "People keep the judgment": "Las personas conservan el criterio",
  "Agents can plan, write and test. A human approves merges, destructive migrations and spend. That line does not move.":
    "Los agentes pueden planificar, escribir y probar. Una persona aprueba merges, migraciones destructivas y gasto. Esa línea no se mueve.",
  "Everything is replayable": "Todo se puede repetir",
  "A run is a sequence of durable events, not a log file. If it happened, you can inspect it, diff it and run it again.":
    "Una ejecución es una secuencia de eventos durables, no un archivo de log. Si ocurrió, puedes inspeccionarlo, compararlo y ejecutarlo de nuevo.",
  "The diagram is the source": "El diagrama es la fuente",
  "The canvas is not a picture of the workflow. It compiles into the graph that executes, with errors pinned to the shape that caused them.":
    "El lienzo no es una imagen del workflow. Se compila en el grafo que se ejecuta, con los errores marcados en la figura que los causó.",
  "Small tools, sharp edges": "Herramientas pequeñas y afiladas",
  "We prefer a narrow primitive that composes over a platform that does everything badly. MCP first, integrations second.":
    "Preferimos una primitiva acotada que se combina a una plataforma que hace todo mal. MCP primero, integraciones después.",
  "A whiteboard problem": "Un problema de pizarra",
  "Founders kept drawing agent flows that never made it to code. The first prototype compiled Excalidraw scenes into runnable graphs.":
    "Los fundadores dibujaban flujos de agentes que nunca llegaban al código. El primer prototipo compilaba escenas de Excalidraw en grafos ejecutables.",
  "The runtime": "El motor",
  "Durable steps, approvals and sandboxed coding agents. The first teams ran production workflows with a person on every merge.":
    "Pasos durables, aprobaciones y agentes de código en sandbox. Los primeros equipos ejecutaron workflows en producción con una persona en cada merge.",
  "One workspace: canvas, agents, runs, kanban, GitHub and database tooling, with the MCP server as the public edge.":
    "Un solo workspace: lienzo, agentes, ejecuciones, kanban, GitHub y herramientas de base de datos, con el servidor MCP como borde público.",
  "Next": "Sigue",
  "The protocol layer": "La capa de protocolo",
  "Marketplace nodes, cross-workspace agents and a fully open MCP surface. Small steps, in public.":
    "Nodos de marketplace, agentes entre workspaces y una superficie MCP totalmente abierta. Pasos pequeños, en público.",
  "Founding engineer, runtime": "Ingeniería fundadora, motor",
  "Remote · Europe": "Remoto · Europa",
  "Full-time": "Tiempo completo",
  "Product designer, developer tools": "Diseño de producto, herramientas de desarrollo",
  "Remote · Americas": "Remoto · América",
  "Developer advocate, MCP": "Relaciones con desarrolladores, MCP",
  "Remote": "Remoto",
  "Contract": "Por contrato",
  "What counts as a run?": "¿Qué cuenta como una ejecución?",
  "One execution of a published workflow version, from trigger to final output. Retries of a failed step stay inside the same run. Agent steps are billed as tokens at cost, on top of the run allowance.":
    "Una corrida de una versión publicada de un workflow, del disparador a la salida final. Los reintentos de un paso fallido quedan dentro de la misma ejecución. Los pasos de agente se cobran como tokens al costo, además de las ejecuciones incluidas.",
  "Can I bring my own model keys?": "¿Puedo usar mis propias claves de modelo?",
  "Yes. Standard and Scale support BYOK for any OpenAI-compatible provider, or you can use Intelligence credits. Keys are encrypted per workspace and never exposed to agents.":
    "Sí. Standard y Scale admiten BYOK con cualquier proveedor compatible con OpenAI, o puedes usar créditos de Intelligence. Las claves se cifran por workspace y nunca se exponen a los agentes.",
  "What happens when I hit the run limit?": "¿Qué pasa al llegar al límite de ejecuciones?",
  "Running workflows finish. New runs are rejected with a clear 429 until the cycle resets or you upgrade. You can set an alert at 80% so it never surprises you.":
    "Los workflows en curso terminan. Las ejecuciones nuevas se rechazan con un 429 claro hasta que se reinicie el ciclo o mejores tu plan. Puedes fijar una alerta al 80% para que no te sorprenda.",
  "Do agents get direct push access?": "¿Los agentes pueden hacer push directo?",
  "No. The Coder works in a sandbox on its own branch and opens a pull request. A person always decides the merge, on every plan.":
    "No. El Coder trabaja en un sandbox, en su propia rama, y abre un pull request. Una persona siempre decide el merge, en todos los planes.",
  "Can I self-host?": "¿Puedo alojarlo yo mismo?",
  "The MCP server and runner can be deployed in your own cloud on Scale. The managed control plane stays optional. Talk to us for the architecture.":
    "El servidor MCP y el runner se pueden desplegar en tu propia nube con Scale. El plano de control administrado es opcional. Escríbenos para ver la arquitectura.",
  "Is there a free trial of Standard?": "¿Hay prueba gratis de Standard?",
  "Yes, 14 days with the full feature set, no credit card. At the end you keep the Free plan unless you choose to upgrade.":
    "Sí, 14 días con todas las funciones y sin tarjeta de crédito. Al final conservas el plan Free, salvo que decidas mejorar.",
  "How is my data used for AI?": "¿Cómo se usan mis datos para IA?",
  "Your content is never used to train models. Runs, logs and repo data are retained per your workspace settings and can be deleted on request. See the privacy policy for subprocessors.":
    "Tu contenido nunca se usa para entrenar modelos. Las ejecuciones, los registros y los datos de repositorios se conservan según la configuración de tu workspace y se pueden eliminar a solicitud. Consulta los subencargados en la política de privacidad.",
  "What does support look like?": "¿Cómo es el soporte?",
  "Community Discord on Free, email on Standard, and a shared channel with priority routing on Scale. All plans get status updates and the same incident postmortems.":
    "Discord de la comunidad en Free, correo en Standard y un canal compartido con prioridad en Scale. Todos los planes reciben actualizaciones de estado y los mismos informes de incidentes.",
  "Unlimited": "Ilimitado",
  "Projects per workspace": "Proyectos por workspace",
  "Members": "Miembros",
  "Roles & permissions": "Roles y permisos",
  "Basic": "Básico",
  "Full": "Completo",
  "Full + SSO": "Completo + SSO",
  "Execution": "Ejecución",
  "Runs per month": "Ejecuciones por mes",
  "Concurrent runs": "Ejecuciones simultáneas",
  "Dedicated": "Dedicado",
  "Step-level traces": "Trazas por paso",
  "7 days": "7 días",
  "90 days": "90 días",
  "Agents & tools": "Agentes y herramientas",
  "Playground cases": "Casos de prueba",
  "MCP servers": "Servidores MCP",
  "Security & billing": "Seguridad y facturación",
  "Audit log": "Auditoría",
  "30 days": "30 días",
  "Credits": "Créditos",
  "Either": "Cualquiera",
  "Support": "Soporte",
  "Community": "Comunidad",
  "Priority": "Prioritario",
  "List workflows in a workspace with status and last version.":
    "Lista los workflows de un workspace con su estado y última versión.",
  "Fetch one workflow, its draft graph and published versions.":
    "Obtiene un workflow, su grafo borrador y sus versiones publicadas.",
  "Start a run for a published workflow version. Returns a run id.":
    "Inicia una ejecución de una versión publicada. Devuelve su id.",
  "Read a run with every step, cost, token count and event cursor.":
    "Lee una ejecución con cada paso, costo, tokens y cursor de eventos.",
  "Request cancellation. In-flight steps receive an abort signal.":
    "Solicita la cancelación. Los pasos en curso reciben una señal de aborto.",
  "List pending human approvals for the workspace.":
    "Lista las aprobaciones humanas pendientes del workspace.",
  "Approve or reject a pending checkpoint. Requires a reason.":
    "Aprueba o rechaza un punto de control pendiente. Requiere un motivo.",
  "Inspect a connected database schema (read-only SQL).":
    "Inspecciona el esquema de una base de datos conectada (SQL de solo lectura).",
  "Create a kanban card linked to an issue or run.":
    "Crea una tarjeta de kanban vinculada a un issue o una ejecución.",
  "Parse error": "Error de análisis",
  "The JSON body is not valid JSON-RPC.": "El cuerpo JSON no es JSON-RPC válido.",
  "Fix the payload.": "Corrige el contenido.",
  "Method not found": "Método no encontrado",
  "The MCP method does not exist.": "El método MCP no existe.",
  "Check the MCP version.": "Revisa la versión de MCP.",
  "Unauthorized": "No autorizado",
  "Missing or expired bearer token.": "Falta el token o ya venció.",
  "Refresh the token and retry.": "Renueva el token y reintenta.",
  "Forbidden": "Prohibido",
  "The token lacks the required scope.": "El token no tiene el alcance requerido.",
  "Request a narrower token or ask an admin.":
    "Pide un token con el alcance correcto o consulta a un administrador.",
  "Not found": "No encontrado",
  "The workspace, run or workflow does not exist for this token.":
    "El workspace, la ejecución o el workflow no existe para este token.",
  "Verify the id and workspace.": "Verifica el id y el workspace.",
  "Conflict": "Conflicto",
  "The run already finished or the approval was decided.":
    "La ejecución ya terminó o la aprobación ya se decidió.",
  "Re-read the resource.": "Vuelve a leer el recurso.",
  "Rate limited": "Límite alcanzado",
  "Too many requests in the window.": "Demasiadas solicitudes en la ventana.",
  "Honor Retry-After.": "Respeta Retry-After.",
  "Internal error": "Error interno",
  "Unexpected failure. The run state is preserved.":
    "Fallo inesperado. El estado de la ejecución se conserva.",
  "Retry with backoff; report the trace id.":
    "Reintenta con espera creciente; reporta el id de traza.",
  "Dec 2026": "Dic 2026",
  "Streamable HTTP transport is now the default. Added query_schema and create_card tools.":
    "Streamable HTTP es ahora el transporte predeterminado. Se agregaron las herramientas query_schema y create_card.",
  "Approval tools, resource templates and per-token scopes.":
    "Herramientas de aprobación, plantillas de recursos y alcances por token.",
  "Run event resources with cursor pagination. SSE fallback documented.":
    "Recursos de eventos de ejecución con paginación por cursor. Alternativa SSE documentada.",
  "First public MCP server: workflows, runs and usage resources.":
    "Primer servidor MCP público: recursos de workflows, ejecuciones y uso.",
  "December 12, 2026": "12 de diciembre de 2026",
  "Cloud hosting, storage and backups":
    "Alojamiento en la nube, almacenamiento y copias de seguridad",
  "United States, EU": "Estados Unidos, UE",
  "Web application hosting and edge delivery":
    "Alojamiento de la aplicación web y entrega en el borde",
  "United States": "Estados Unidos",
  "Managed PostgreSQL database": "Base de datos PostgreSQL administrada",
  "Payments, subscriptions and tax calculation": "Pagos, suscripciones y cálculo de impuestos",
  "United States, Ireland": "Estados Unidos, Irlanda",
  "Transactional email delivery": "Envío de correo transaccional",
  "Error monitoring and crash diagnostics": "Monitoreo de errores y diagnóstico de fallos",
  "Infrastructure metrics and application logs":
    "Métricas de infraestructura y registros de la aplicación",
  "Repository integration, only when you enable it":
    "Integración de repositorios, solo si la activas",
  "Workspace notifications, only when you enable it":
    "Notificaciones del workspace, solo si las activas",
  "Skip to content": "Ir al contenido",
  "Platform": "Plataforma",
  "Team": "Equipo",
  "Soon": "Pronto",
  "Issues": "Incidencias",
  "Kanban board": "Tablero Kanban",
  "GitHub issues of your repositories, ready to hand to an agent.":
    "Issues de GitHub de tus repositorios, listos para asignar a un agente.",
  "Create your first project and workflow.": "Crea tu primer proyecto y workflow.",
  "Workspace navigation": "Navegación del workspace",
  "Draw it. Run it. Stay in control.": "Dibújalo. Ejecútalo. Mantén el control.",
  "Your workflows, runs and approvals in one workspace.":
    "Tus workflows, ejecuciones y aprobaciones en un solo workspace.",
  "Example run.": "Ejecución de ejemplo.",
  "In development": "En desarrollo",
  "Coming soon": "Próximamente",
  "You can’t use this section yet. Workflows, runs and approvals already work.":
    "Esta sección aún no se puede usar. Los workflows, las ejecuciones y las aprobaciones ya funcionan.",
  "See the roadmap": "Ver la hoja de ruta",
  "You can’t use this section yet. It opens when its API is ready.":
    "Esta sección aún no se puede usar. Se abrirá cuando su API esté lista.",
  "GitHub repositories this workspace can read.": "Repositorios de GitHub que este workspace puede leer.",
  "From a drawing to a running workflow.": "De un dibujo a un workflow en marcha.",
  "Every run has a budget you set and approvals you decide.":
    "Cada ejecución tiene un presupuesto que fijas y aprobaciones que decides.",
  "Runs, tokens and model cost of the workspace.":
    "Ejecuciones, tokens y costo de modelos del workspace.",
  "Saved agents with versions, tool permissions and test cases.":
    "Agentes guardados con versiones, permisos de herramientas y casos de prueba.",
  "Boards shared by people and agents, linked to issues and pull requests.":
    "Tableros compartidos por personas y agentes, vinculados a issues y pull requests.",
  "GitHub repositories, branches and pull requests.":
    "Repositorios, ramas y pull requests de GitHub.",
  "Visual schema changes with a SQL preview.":
    "Cambios visuales de esquema con vista previa de SQL.",
  "Working today": "Ya funciona",
  "Edit steps, start runs, follow them and decide approvals in the browser.":
    "Edita pasos, inicia ejecuciones, síguelas y decide aprobaciones en el navegador.",
  "Canvas": "Lienzo",
  "Draw directly in the workspace. Today you edit steps or import an .excalidraw file.":
    "Dibuja directamente en el workspace. Hoy editas pasos o importas un archivo .excalidraw.",
  // Pricing (cloud computing seats)
  "Basic is free. Paid seats add cloud computing for the Coder, with one shared pool of sandbox minutes per workspace.":
    "Basic es gratis. Los asientos de pago añaden cómputo en la nube para el Coder, con una bolsa común de minutos de sandbox por workspace.",
  "The workspace is the same on every plan. Paid seats add cloud computing: a disposable sandbox where the Coder changes your code, runs the tests and opens a pull request.":
    "El workspace es el mismo en todos los planes. Los asientos de pago añaden cómputo en la nube: un sandbox desechable donde el Coder cambia tu código, ejecuta las pruebas y abre un pull request.",
  "No cloud computing": "Sin cómputo en la nube",
  "Workflows, agents, Kanban, GitHub, ERD, Planner and the MCP server": "Workflows, agentes, Kanban, GitHub, ERD, Planner y el servidor MCP",
  "Bring your own model key": "Usa tu propia llave de modelo",
  "{minutes} sandbox minutes per month into the workspace pool": "{minutes} minutos de sandbox al mes para la bolsa del workspace",
  "Sandbox of {vcpus} vCPU and {memory} GB": "Sandbox de {vcpus} vCPU y {memory} GB",
  "1 sandbox at a time": "1 sandbox a la vez",
  "{n} sandboxes at a time": "{n} sandboxes a la vez",
  "Everything in Basic": "Todo lo de Basic",
  "Includes ${usd} of AI credits a month (about 30% of the price), into the workspace pool":
    "Incluye ${usd} de créditos de IA al mes (cerca del 30% del precio), para la bolsa del workspace",
  "Billed monthly · taxes included": "Cobro mensual · impuestos incluidos",
  "AI credits included, then your key.": "Créditos de IA incluidos; después, tu llave.",
  "Every paid seat includes AI credits on Intelligence’s keys, pooled for the workspace and used first. When they run out, calls continue on your workspace or personal provider key if it serves that model, and that provider bills you directly; an owner or admin can turn this off. Without such a key, calls stop until the next period. Intelligence never charges overage. Basic always uses your own key.":
    "Cada asiento de pago incluye créditos de IA con las llaves de Intelligence, en una bolsa del workspace que se usa primero. Cuando se agotan, las llamadas siguen con la llave de proveedor del workspace o la tuya si sirve ese modelo, y ese proveedor te factura directamente; un owner o admin puede apagarlo. Sin esa llave, las llamadas se detienen hasta el siguiente periodo. Intelligence nunca cobra excedentes. Basic siempre usa tu propia llave.",
  "/ seat / mo": "/ asiento / mes",
  "Free": "Gratis",
  "One invoice, one pool, a hard cap.": "Una factura, una bolsa, un tope duro.",
  "Each member gets their own seat and plan. All included minutes go into one pool for the workspace, billed together on one monthly invoice by Stripe. When the pool runs out, new sandboxes stop until the next period. No overage, no team discount.":
    "Cada miembro tiene su propio asiento y plan. Todos los minutos incluidos van a una bolsa del workspace, cobrados juntos en una factura mensual de Stripe. Cuando la bolsa se agota, los sandboxes nuevos se detienen hasta el siguiente periodo. Sin cargos extra ni descuento por equipo.",
  "Side by side.": "Lado a lado.",
  "Cloud computing (per seat)": "Cómputo en la nube (por asiento)",
  "Price per month": "Precio al mes",
  "Sandbox minutes into the pool": "Minutos de sandbox para la bolsa",
  "Sandbox size": "Tamaño del sandbox",
  "Sandboxes at a time": "Sandboxes a la vez",
  "Workspace (every plan)": "Workspace (todos los planes)",
  "Workflows and runs": "Workflows y ejecuciones",
  "Agents and approvals": "Agentes y aprobaciones",
  "Kanban, GitHub and ERD": "Kanban, GitHub y ERD",
  "MCP server": "Servidor MCP",
  "Coder in a cloud sandbox": "Coder en un sandbox en la nube",
  "AI credits included (per seat, per month)": "Créditos de IA incluidos (por asiento, al mes)",
  "When AI credits run out": "Cuando se agotan los créditos de IA",
  "Your key, billed by your provider": "Tu llave, la factura tu proveedor",
  "Your own model key": "Tu propia llave de modelo",
  "Example: a team with {pro} Pro seat and {plus} Plus seats pays ${price} a month and shares {minutes} minutes.":
    "Ejemplo: un equipo con {pro} asiento Pro y {plus} asientos Plus paga ${price} al mes y comparte {minutes} minutos.",
  "Prices in U.S. dollars, taxes included: Stripe charges exactly the listed price.":
    "Precios en dólares estadounidenses, impuestos incluidos: Stripe cobra exactamente el precio publicado.",
  "Something missing? Write to": "¿Falta algo? Escribe a",
  "What is a minute?": "¿Qué es un minuto?",
  "Time a cloud sandbox exists, from creation to deletion, measured in seconds per Coder turn and rounded up. Idle time counts. It is not CPU time.":
    "El tiempo que existe un sandbox en la nube, desde que se crea hasta que se borra, medido en segundos por turno del Coder y redondeado hacia arriba. El tiempo inactivo cuenta. No es tiempo de CPU.",
  "How does a team share minutes?": "¿Cómo comparte minutos un equipo?",
  "Every seat adds its minutes to one pool for the workspace and billing period. Any member with a seat draws from it. Size and how many sandboxes run at once follow the seat of the member who starts the task.":
    "Cada asiento suma sus minutos a una bolsa del workspace por periodo de facturación. Cualquier miembro con asiento consume de ella. El tamaño y cuántos sandboxes corren a la vez siguen el asiento del miembro que inicia la tarea.",
  "What happens when the pool runs out?": "¿Qué pasa cuando se agota la bolsa?",
  "New sandboxes don’t start until the next billing period. A running turn reserved its time before it started, so it finishes within that reservation. There are no overage charges.":
    "No arrancan sandboxes nuevos hasta el siguiente periodo de facturación. Un turno en curso reservó su tiempo antes de empezar, así que termina dentro de esa reserva. No hay cargos extra.",
  "Can I add or remove seats during the month?": "¿Puedo añadir o quitar asientos durante el mes?",
  "The workspace owner can. Adding a seat is charged right away for the rest of the period and adds its minutes in the same proportion. Removing a seat has no refund and doesn’t reduce this period’s pool; the next invoice uses the new number.":
    "El owner del workspace puede. Añadir un asiento se cobra al momento por el resto del periodo y suma sus minutos en la misma proporción. Quitar un asiento no tiene reembolso ni reduce la bolsa de este periodo; la próxima factura usa la cantidad nueva.",
  "Who can buy and assign seats?": "¿Quién puede comprar y asignar asientos?",
  "Only the workspace owner opens Stripe Checkout and the billing portal. The owner or an admin assigns each seat to a member. Members without a seat can’t start cloud tasks.":
    "Solo el owner del workspace abre Stripe Checkout y el portal de facturación. El owner o un admin asigna cada asiento a un miembro. Los miembros sin asiento no pueden iniciar tareas en la nube.",
  "What if I cancel or a payment fails?": "¿Y si cancelo o falla un pago?",
  "Cancelling from the billing portal keeps cloud computing until the end of the paid period. If a payment fails, new sandboxes pause while Stripe retries; running ones finish. If every retry fails, cloud computing stops.":
    "Si cancelas desde el portal de facturación, conservas el cómputo en la nube hasta el final del periodo pagado. Si falla un pago, los sandboxes nuevos se pausan mientras Stripe reintenta; los que corren terminan. Si fallan todos los reintentos, el cómputo en la nube se detiene.",
  "Are AI credits included?": "¿Los créditos de IA están incluidos?",
  "Yes, on paid seats. Each seat includes AI credits on Intelligence’s keys, added to one pool for the workspace (Plus $6, Pro $12, Ultra $24, Max $48 a month) and used first. When the pool runs out, calls continue on your workspace or personal provider key if it serves that model; that provider bills you directly, not Intelligence. An owner or admin can turn that fallback off; then calls stop until the next period. Models the credits don’t cover always use your own key. Unused credits don’t carry over. Basic always needs your own key.":
    "Sí, en los asientos de pago. Cada asiento incluye créditos de IA con las llaves de Intelligence, que se suman a una bolsa del workspace (Plus $6, Pro $12, Ultra $24, Max $48 al mes) y se usan primero. Cuando la bolsa se agota, las llamadas siguen con la llave de proveedor del workspace o la tuya si sirve ese modelo; ese proveedor te factura directamente, no Intelligence. Un owner o admin puede apagar ese respaldo; entonces las llamadas se detienen hasta el siguiente periodo. Los modelos que los créditos no cubren siempre usan tu propia llave. Los créditos no usados no se acumulan. Basic siempre necesita tu propia llave.",
  "Are taxes included?": "¿Los impuestos están incluidos?",
  "Yes. Listed prices include taxes. Stripe charges exactly the price on this page; nothing is added at checkout.":
    "Sí. Los precios publicados incluyen impuestos. Stripe cobra exactamente el precio de esta página; no se suma nada al pagar.",
  "No. The Coder works in a sandbox, pushes to its own intelligence/ branch and opens a pull request. A person decides the merge.":
    "No. El Coder trabaja en un sandbox, empuja a su propia rama intelligence/ y abre un pull request. Una persona decide el merge.",
  "Is there a free trial or yearly billing?": "¿Hay prueba gratis o pago anual?",
  "No. Paid seats are billed monthly in U.S. dollars, taxes included. Basic is free and has no cloud computing.":
    "No. Los asientos de pago se cobran cada mes en dólares estadounidenses, impuestos incluidos. Basic es gratis y no tiene cómputo en la nube.",
  // Terms §05 (billing)
  "Paid seats are billed monthly in advance in U.S. dollars through our payment processor, Stripe. Prices on the":
    "Los asientos de pago se cobran por adelantado cada mes en dólares estadounidenses a través de nuestro procesador de pagos, Stripe. Los precios de la",
  "are per seat per month. There is no yearly billing.": "son por asiento y por mes. No hay pago anual.",
  "Fees are non-refundable except where required by law or expressly stated in a signed order form. Removing a seat during a period gives no refund, and unused sandbox minutes don’t carry over.":
    "Las tarifas no son reembolsables salvo cuando lo exija la ley o lo diga expresamente un pedido firmado. Quitar un asiento durante un periodo no da reembolso y los minutos de sandbox no usados no se acumulan.",
  "Hard cap.": "Tope duro.",
  "Cloud computing minutes have a hard cap per workspace and billing period. When they run out, new sandboxes stop until the next period. There is no overage billing.":
    "Los minutos de cómputo en la nube tienen un tope duro por workspace y periodo de facturación. Cuando se agotan, los sandboxes nuevos se detienen hasta el siguiente periodo. No hay cobro por excedente.",
  "Stripe may retry a failed charge and notify your billing contact. While a payment is overdue, new cloud sandboxes are paused; if every retry fails, paid features end.":
    "Stripe puede reintentar un cargo fallido y avisar a tu contacto de facturación. Mientras un pago está vencido, los sandboxes nuevos en la nube se pausan; si fallan todos los reintentos, las funciones de pago terminan.",
  "Paid seats include AI credits. Members with a paid seat use Intelligence’s model keys first, up to the monthly AI credits of the workspace’s seats shown on the pricing page. Credits have a hard stop per billing period, no overage billing, and unused credits don’t carry over. When they run out, model calls continue on your workspace’s or your own provider keys (BYOK) if one serves the model, unless an owner or admin turned that off; that usage is billed by the provider directly to you under its terms, and Intelligence doesn’t charge for it. Without a paid seat, a provider key is always required.":
    "Los asientos de pago incluyen créditos de IA. Los miembros con asiento de pago usan primero las llaves de modelos de Intelligence, hasta los créditos de IA mensuales de los asientos del workspace que muestra la página de precios. Los créditos tienen un tope duro por periodo de facturación, sin cobro por excedente, y lo no usado no se acumula. Cuando se agotan, las llamadas a modelos siguen con las llaves de proveedor del workspace o las tuyas (BYOK) si alguna sirve el modelo, salvo que un owner o admin lo haya apagado; ese uso lo factura el proveedor directamente a ti según sus términos, e Intelligence no lo cobra. Sin asiento de pago siempre se requiere una llave de proveedor.",
};
