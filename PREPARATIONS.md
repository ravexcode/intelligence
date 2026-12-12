# Intelligence by Ravexcode — Preparación del frontend

> **Sustituido el 10 de diciembre de 2026 por "Intelligence · Specs Front".** Este documento describe el prototipo de la app, que vive en la rama `feat/phases-2-4`. El alcance vigente de este repo está en `AGENTS.md`: solo el sitio público. El design system V3.2 sigue vigente.

## Quién soy

Soy **Rafael Martinez, RavexCode**, desarrollador mexicano de **19 años**. El desarrollo web es mi rama más fuerte, tanto en back-end como en front-end, con TypeScript como lenguaje principal.

## El proyecto

**Intelligence by Ravexcode** es un SaaS para desarrollar apps con inteligencia artificial (AI): registrar issues, gestionar GitHub Workflows y gestionar proyectos con uno o varios repositorios.

El frontend es el producto principal, la primera superficie en orden de prioridad, por delante de la extensión de Zed, los servicios MCP y el futuro plugin de VSCode. Es donde un dev decide qué se construye, en qué orden y si está listo para salir. Si el frontend no deja ver el estado real de un issue, su workflow y su revisión, el sistema no sirve.

Este documento deja el frontend listo para construir: estructura, entorno local, design system, rutas y vistas, componentes, estados, consumo de la API, autenticación en el cliente, accesibilidad, rendimiento, pruebas y puertas de revisión. Solo habla del frontend. La API ya existe como contrato: el frontend la consume, no la redefine.

## Cuándo está listo el frontend

El frontend se considera preparado cuando se cumplen todas estas condiciones a la vez:

- [ ] Se levanta en local en un solo paso y se conecta a la API sin configurar secretos en el cliente.
- [ ] Un usuario entra con GitHub, crea un proyecto, conecta un repo y crea un issue que aparece en la lista sin recargar.
- [ ] Un equipo completa el ciclo completo issue, workflow, revisión y merge solo desde la app web.
- [ ] Lo creado desde Zed o por un agente vía MCP se ve igual que lo creado en la web, con su origen visible.
- [ ] Ningún merge se puede aprobar desde la interfaz sin revisión registrada, y ningún rol ve acciones que la API no le autoriza.
- [ ] Ningún token, secreto ni dato sensible queda en código, en `localStorage`, en logs del cliente ni en mensajes de error visibles.
- [ ] Toda vista tiene estado de carga, estado vacío, estado de error y estado de éxito. No hay pantallas en blanco.
- [ ] La app pasa contraste AA, navegación completa por teclado y foco visible en tablas, listas y revisiones.

## Decisiones fijadas

| Área | Decisión |
|---|---|
| Lenguaje | TypeScript estricto en todo el frontend |
| Framework | **Solo Preact** — componentes funcionales, hooks y signals de Preact, sin ningún otro framework de frontend |
| Build | Vite con el preset de Preact, fijado en el repo |
| Routing y datos | Preact Router y `fetch` contra la API versionada, con una sola capa de datos por dominio |
| Design system | Propio de Intelligence, versión **V3.2** |
| Tipografía | Inter para todo el texto y Mono para datos y cifras tabulares |
| Color principal | Signal Red `#E10600` sobre Void `#010101` |
| Acabado | Liquid glass sobre fondo casi negro |
| Logo | Marca inclinada vectorizada, en sus tres superficies |
| Agente de código | Solo Claude Code escribe código |
| Revisiones | Codex controla las revisiones y bloquea el merge |

## Decisiones pendientes, sin inventar

Estas decisiones siguen abiertas y bloquean solo la parte que se indica. Todo lo demás se puede construir sin ellas.

| Decisión pendiente | Qué bloquea | Qué se hace mientras tanto |
|---|---|---|
| Hosting del frontend en producción | El despliegue público y su dominio | Entornos local y de staging definidos por variables, sin proveedor asumido |
| Si V3.2 se barre a todos los archivos del repo | Que tokens, plantillas y logo compartidos queden en una sola versión | Este frontend nace ya en V3.2; no se mezclan valores v3 en componentes nuevos |
| Si los headings del PR #12 se quedan en Poppins o pasan a Inter | La tipografía definitiva de esa landing ya mergeada | En la app manda Inter según V3.2; la landing no se toca hasta que se decida |

## Requisitos previos

Instala y verifica antes de escribir la primera línea:

- [ ] Node.js en versión Long Term Support (LTS) vigente y un gestor de paquetes fijado en el repo, con su archivo de bloqueo versionado.
- [ ] Preact y Vite en las versiones fijadas en el repo, sin instalaciones globales improvisadas por dev. No se instala ningún otro framework de frontend.
- [ ] Git y acceso a la organización de GitHub donde viven los repos de Intelligence.
- [ ] La API de Intelligence levantada en local o un entorno de staging accesible, con su URL configurada por variable.
- [ ] Claude Code configurado en el repo, porque es el único agente que escribe código.
- [ ] Codex configurado como revisor, con capacidad de bloquear el merge ante hallazgos críticos.

Reglas desde el primer día:

- Nada de secretos en el frontend: ni en código, ni en variables de entorno del cliente, ni en el bundle. Todo lo que llega al navegador es público.
- Ningún dato real en fixtures, mocks ni tests. Solo datos ficticios.
- El frontend nunca accede directo a una base de datos ni a un servicio externo: todo pasa por la API.

## Entorno local en un paso

El objetivo es que cualquier dev levante el frontend completo con un comando y obtenga el mismo resultado.

- [ ] Comando único de arranque documentado en el `README` del repo de frontend, y comando único para detenerlo.
- [ ] La URL de la API se lee de configuración por entorno, nunca escrita a mano en un componente.
- [ ] Modo con datos ficticios locales para trabajar vistas y estados sin depender de la API en cada cambio.
- [ ] Prueba de humo local: la app carga, el login con GitHub inicia, la lista de proyectos responde y un issue ficticio se crea y se lista.

### Variables del cliente

El frontend solo tiene variables públicas. Si un valor no puede verse en el navegador, no va aquí.

| Grupo | Variables que deben existir |
|---|---|
| API | URL base de la API y su versión vigente |
| Auth | URL de inicio del flujo de GitHub OAuth que expone la API |
| Entorno | Nombre del entorno: local, staging o producción |
| Observabilidad | Destino público de errores del cliente, sin datos sensibles |

- [ ] La app falla de forma visible en desarrollo si falta la URL de la API, con un mensaje que nombra la variable y nunca imprime valores secretos, porque no tiene ninguno.
- [ ] Ninguna variable del cliente contiene una key, un token ni una credencial de un servicio.

## Estructura del proyecto

Estructura por dominio de producto, no por tipo de archivo. Cada dominio lleva sus rutas, sus vistas, sus componentes y sus pruebas. Los componentes compartidos viven en un solo lugar y no conocen ningún dominio.

```text
src/
  main.tsx                 Arranque de la app: render de Preact sobre el root
  app.tsx                  Componente raíz, rutas y layout general
  routes.tsx               Rutas raíz y carga perezosa por dominio con lazy
  core/                    Auth en el cliente, guardas de ruta, cliente fetch y manejo de errores de API
    api.ts                 Único wrapper de fetch: sesión, errores uniformes y cancelación
    auth.tsx               Contexto de sesión y hook useSession
  shared/                  Componentes, hooks y utilidades sin dominio
  design-system/           Tokens V3.2, primitivas y componentes base en Preact
  layout/                  Shell, header, navegación y logo
  auth/                    Inicio con GitHub, callback y cierre de sesión
  onboarding/              Primer proyecto y primer repo
  projects/                Lista de proyectos y detalle multi-repo
  issues/                  Lista, detalle, creación y filtros de issues
  workflows/               Lista de workflows, runs y detalle de run
  reviews/                 Puerta de merge: revisión, checks y decisión
  services/                Servicios conectados y su estado, solo lectura de estado
  activity/                Actividad reciente y audit trail visible
  settings/                Organización, proyecto, miembros y roles en la interfaz
  assets/
    logo/                  SVG del logo y favicon derivados de la marca vectorizada
  config.ts                Configuración pública por entorno, leída de variables de Vite
test/
  unit/                    Componentes Preact, hooks y capa de datos
  integration/             Vistas contra respuestas ficticias de la API
  e2e/                     Flujos completos en navegador
  accessibility/           Teclado, foco, contraste y lectores de pantalla
```

- [ ] Ningún dominio importa vistas de otro dominio: se comunica por rutas y por su capa de datos.
- [ ] Ninguna llamada a la API vive dentro de una vista: cada dominio tiene su capa de datos con hooks propios, y las vistas solo la consumen.
- [ ] Todo error de la API pasa por un único manejo central en el cliente, en el wrapper de `fetch` de `core/api.ts`, con el formato uniforme que la API devuelve.
- [ ] Cada ruta principal se carga de forma perezosa con `lazy` de Preact: la primera pantalla no descarga toda la app.
- [ ] Todo componente es una función de Preact. El estado local vive en hooks (`useState`, `useEffect`, `useMemo`) y el estado compartido entre vistas, en signals de Preact o en contexto, nunca en un store de otro framework.

## Design system V3.2

La fuente de verdad visual es la Brand Guidelines V3.2 y sus tokens. Ningún componente inventa un color, una fuente o un radio fuera de esta sección.

### Color

Ratio de uso: **52 · 24 · 14 · 10** — 52% Void, 24% Graphite 700, 14% Paper y 10% Signal Red.

| Token | Nombre | Valor | Uso en la app |
|---|---|---|---|
| `bg-0` | Void | `#010101` | Fondo base de la app |
| `bg-1` | Elevated | `#171615` | Panel elevado sobre el fondo |
| `accent` | Signal Red | `#E10600` | Acento principal, acción primaria, AA |
| `ink` | Paper | `#F3F1EC` | Texto principal sobre oscuro, AAA |
| `border` | — | `#242220` | Borde base de paneles y divisores |
| `border-strong` | — | `#3A3835` | Borde de controles y chips |
| `panel-base` | — | `#0B0A09` | Base sólida bajo el vidrio |

El fondo de página es un degradado lineal a 168° de `#080707` a `#010101` al 52% y a `#050303`, con resplandores radiales tenues en Signal Red. Texto secundario sobre oscuro: `#BFBDB9`. Texto atenuado y especificaciones: `#A3A19D`.

| Escala | Valores |
|---|---|
| Paper | 50 `#F3F1EC`, 100 `#EDEBE6`, 200 `#D9D7D2`, 300 `#BFBDB9`, 400 `#A3A19D`, 500 `#74726D`, 600 `#4F4D49`, 700 `#33312E`, 800 `#1A1917`, 900 `#010101` |
| Graphite | 50 `#F8F7F4`, 100 `#ECEBE8`, 200 `#D9D7D4`, 300 `#BFBDBB`, 400 `#A3A19F`, 500 `#74726E`, 600 `#4F4D4A`, 700 `#2E2C2A`, 800 `#171615`, 900 `#010101` |
| Crimson | 50 `#FEF3F2`, 100 `#FFE3DF`, 200 `#FFC8C3`, 300 `#FF8A80`, 400 `#FF4D42`, 500 `#E8261A`, 600 `#E10600`, 700 `#B00500`, 800 `#7A0300`, 900 `#4D0200` |

El paso Crimson 600, `#E10600`, es el acento. El paso 400, `#FF4D42`, es el rojo brillante para texto y detalles sobre fondos oscuros. El paso 200, `#FFC8C3`, es el rosa claro de la segunda pieza del logo. Nunca `#000000` puro y nunca un segundo color de acento.

### Tipografía

Familias: **Inter** para todo el texto y **Mono** para datos, identificadores, hashes, duraciones y cifras tabulares.

| Estilo | Tamaño | Peso | Tracking | Uso |
|---|---|---:|---|---|
| Display H1 | 44pt | 800 | -0.04em | Titular de vista principal |
| Section Heading | 16pt | 700 | -0.03em | Encabezado de sección |
| Interface Body | 11.5pt | 400 | — | Texto de interfaz, interlineado 1.65 |
| Meta | 9pt | 700 | +0.18em | Etiquetas en `#FF4D42`, en mayúsculas |
| Eyebrow | 8.5pt | 700 | +0.22em | Etiqueta de sección, en `#A3A19D` |

### Liquid glass, radios y espaciado

Los paneles son vidrio translúcido sobre el fondo casi negro: degradado blanco muy tenue, borde luminoso arriba y desenfoque del fondo.

| Token | Valor |
|---|---|
| Fondo del panel | Degradado blanco tenue con cierre en Signal Red al 4% |
| Borde del panel | `1px solid rgba(255, 255, 255, 0.16)` |
| Radio del panel de vidrio | `18px` |
| Desenfoque del panel | `blur(18px) saturate(1.5)` |
| Desenfoque de superficie | `blur(12px) saturate(1.4)` |
| Desenfoque de botón | `blur(10px) saturate(1.4)` |

| Radio | Uso |
|---|---:|
| 4px | Keycap |
| 8px | Button |
| 12px | Panel |
| 18px | Panel de vidrio |
| 999px | Pill y chip |

Espaciado con base **4px**: 4, 8, 16, 24, 32 y 48. El paso de 24px es el espaciado de referencia entre bloques.

Brand DNA que la interfaz debe sostener: Quiet 38%, Engineered 84%, Dark 16% y Sharp 82%. Si una vista se ve ruidosa, blanda o clara, está fuera de marca.

### Logo en la app

La marca es la inclinada vectorizada: pieza principal en Signal Red `#E10600` y paralelogramo en Crimson 200 `#FFC8C3`, sobre fondo transparente. Sustituye al logo AI anterior.

| Modo | Fondo | Pieza principal | Pieza secundaria |
|---|---|---|---|
| Graphite | `#010101` | `#E10600` | `#FFC8C3` |
| Crimson | `#E10600` | `#F3F1EC` | `#FFC8C3` |
| Paper | `#F3F1EC` | `#E10600` | `#FF4D42` |

- [ ] En la app se usa el SVG vectorizado, nunca el PNG original sobre fondo negro. El PNG large de 4096×4096 transparente es solo para usos fuera de la app.
- [ ] Header compacto, favicon y estados vacíos usan el mismo SVG, con el modo que corresponde a su fondo.
- [ ] Tamaño mínimo en pantalla: 48px. Espacio libre mínimo: el ancho del paralelogramo por cada lado.
- [ ] No deformar, no girar, no recolorear fuera de las tres superficies y no poner sobre fotos ni degradados ajenos a la marca.

### Primitivas de interfaz

Botones en pastilla, con brillo superior y sombra suave:

| Botón | Fondo | Uso |
|---|---|---|
| Primary | Degradado rojo de Signal Red | Una sola acción principal por vista |
| Secondary | Degradado blanco tenue | Acción alternativa visible |
| Ghost | Degradado blanco mínimo | Acción terciaria o de toolbar |

Chips en pastilla: Hairline, Signal Red para el activo, Dark Native y Liquid Glass. Chip base con fondo blanco al 6%, borde blanco al 16% y radio `999px`.

Componentes base que el design system entrega antes que cualquier vista:

- [ ] Button Primary, Secondary y Ghost, con sus estados hover, foco, activo, deshabilitado y cargando.
- [ ] Panel de vidrio, panel elevado, tarjeta y divisor.
- [ ] Input, textarea, select, checkbox, switch y buscador, con etiqueta visible y error asociado.
- [ ] Tabla con orden, selección por teclado y cifras en Mono.
- [ ] Badge de estado para issue, workflow y revisión, y chip de origen.
- [ ] Modal, menú, toast y confirmación destructiva.
- [ ] Skeleton de carga, estado vacío y bloque de error reutilizables por todas las vistas.

## Rutas y vistas

Cada vista es una ruta propia con su URL. Nada importante vive solo dentro de un modal o de un estado sin dirección.

| Ruta | Vista | Qué resuelve |
|---|---|---|
| `/login` | Entrada con GitHub | Iniciar el flujo de GitHub OAuth y explicar por qué se piden esos scopes |
| `/onboarding` | Primer proyecto | Crear el primer proyecto, conectar el primer repo y llegar al primer issue |
| `/projects` | Proyectos | Listar proyectos de la organización, con su actividad y su estado |
| `/projects/:id` | Proyecto | Multi-repo en una sola vista: repos, issues, workflows y actividad del proyecto |
| `/projects/:id/issues` | Issues | Listar, filtrar por repo, estado y responsable, buscar y crear |
| `/projects/:id/issues/:issueId` | Issue | Descripción, repo, workflow asociado, revisión, comentarios y audit trail |
| `/projects/:id/workflows` | Workflows | Lista de workflows y runs por repo, con estado y duración |
| `/projects/:id/workflows/:runId` | Run | Detalle del run, pasos, duración, resultado y enlace al run en GitHub |
| `/projects/:id/reviews` | Revisiones | Cola de revisión: qué espera decisión y quién debe decidir |
| `/projects/:id/reviews/:reviewId` | Puerta de merge | Diff resumido, checks, comentarios y decisión Aprobar o Rechazar |
| `/projects/:id/services` | Servicios | Servicios conectados, su salud y sus scopes visibles, sin credenciales |
| `/projects/:id/activity` | Actividad | Actividad reciente y audit trail por proyecto |
| `/settings` | Ajustes | Organización, miembros, roles en la interfaz y sesión |

### Reglas de cada vista

- [ ] En 30 segundos se entiende el estado del proyecto: qué issues están abiertos, qué workflow corre y qué espera revisión.
- [ ] Multi-repo se siente como un solo proyecto: filtros por repo dentro de la misma lista, nunca apps separadas por repo.
- [ ] Cada issue y cada revisión muestran su origen con chip: web, Zed, MCP o agente. Lo creado fuera de la web se ve igual que lo creado en la web.
- [ ] La vista de issue enlaza siempre a su workflow y a su revisión. Ninguna de las tres vive aislada.
- [ ] La puerta de merge muestra checks y comentarios antes del botón de decisión. Aprobar sin ver el estado no es un camino válido en la interfaz.
- [ ] Búsqueda y filtros se pueden guardar por proyecto, y la URL refleja el filtro activo para poder compartirla.
- [ ] Listas largas con paginación de la API y virtualización en el cliente: la interfaz nunca se bloquea con un run largo o una lista grande.

## Estados que toda vista debe tener

Cada componente nuevo nace con estos estados. Una vista sin alguno de ellos no pasa revisión.

| Estado | Comportamiento |
|---|---|
| Cargando | Skeleton con la forma final de la vista, sin saltos de layout |
| Vacío | Logo en marca, una frase directa y la acción para salir del vacío |
| Error de API | Mensaje sin datos internos, código legible y acción de reintento |
| Sin permisos | Explica qué rol se necesita, sin mostrar datos que la API no entregó |
| Sesión expirada | Avisa, conserva el trabajo en curso en memoria de la vista y vuelve a entrar sin perderlo al regresar |
| Éxito | Confirmación breve y el dato nuevo visible en su lista, sin recargar la página |

- [ ] Ningún error del cliente muestra una traza, una URL interna, un token ni el cuerpo crudo de una respuesta fallida.
- [ ] Todo formulario conserva lo escrito ante un error de envío y marca el campo exacto que falló.
- [ ] Toda acción destructiva pide confirmación y explica qué se pierde.

## Consumo de la API desde el frontend

El frontend es un cliente más de la misma API versionada que usan Zed y MCP. No hay endpoints especiales para la web.

- **Una sola capa de datos por dominio.** Un único wrapper de `fetch` en `core/api.ts` para sesión y errores, hooks de datos por dominio sobre ese wrapper, y ningún `fetch` suelto dentro de una vista.
- **Paginación siempre.** Toda lista pide página y límite, muestra total y nunca asume que recibió todo.
- **Errores uniformes.** La interfaz lee el código legible por máquina y muestra su mensaje propio, nunca el texto interno del servidor.
- **Reintentos con límite.** Solo en lecturas y ante fallos de red, con espera creciente. Una creación no se reintenta en silencio: puede duplicar.
- **Cancelación al salir.** Cambiar de ruta cancela las peticiones de la vista anterior.
- **Sin datos internos en pantalla.** Si la API no lo devuelve para la interfaz, el frontend no lo reconstruye: ni identificadores internos de cifrado, ni índices, ni credenciales de servicios. En la vista de servicios se ve nombre, estado y scopes, jamás la credencial.
- **Fechas y duraciones** en la zona horaria del usuario, con duraciones y hashes en Mono.

## Autenticación y permisos en el cliente

### Sesión

- [ ] La entrada es con GitHub OAuth iniciado desde el frontend y completado por la API. El frontend no guarda credenciales de GitHub.
- [ ] La sesión viaja en cookie segura con `httpOnly`. El frontend nunca guarda un token de sesión en `localStorage` ni en `sessionStorage`.
- [ ] Ante un `401`, la app intenta renovar la sesión una sola vez por la vía que la API define y, si falla, lleva a `/login` conservando la ruta de regreso.
- [ ] El cierre de sesión llama a la API, limpia el estado en memoria y deja la app en `/login`. Un token revocado no vuelve a funcionar aunque quede en una pestaña abierta.
- [ ] Ninguna vista protegida se renderiza antes de confirmar la sesión: primero guarda de ruta, después contenido.

### Roles visibles en la interfaz

| Rol | Lo que la interfaz le muestra |
|---|---|
| Owner | Organización, proyecto, billing y servicios |
| Developer | Crear y editar issues, ver workflows y repos de sus proyectos |
| Reviewer | Revisar y decidir en la puerta de merge |
| Viewer | Solo lectura en sus proyectos |

- [ ] La interfaz oculta o deshabilita lo que el rol no puede hacer, con la razón visible cuando aporta: la interfaz enseña el permiso, no solo lo bloquea.
- [ ] Ocultar un botón nunca es la seguridad. La API comprueba el rol en cada endpoint y el frontend asume que una respuesta `403` puede llegar aunque la interfaz haya mostrado la acción.
- [ ] Cambiar de organización limpia listas, filtros y caché del cliente: ningún dato de una organización se queda visible en otra.

## Seguridad en el cliente

- [ ] Ningún secreto, token o dato cifrado se escribe en código, en logs de consola, en errores visibles ni en herramientas de analítica.
- [ ] Nada de registrar en consola el contenido de un issue, un comentario o una respuesta de la API durante el desarrollo que llegue a producción.
- [ ] Todo contenido que viene de GitHub o de un usuario se renderiza escapado. HTML de terceros solo con saneamiento explícito y revisado.
- [ ] Enlaces externos con `rel` seguro y apertura en pestaña nueva solo cuando el destino es GitHub.
- [ ] Cabeceras y política de contenido se verifican en el entorno desplegado, no solo en local.
- [ ] Dependencias auditadas en cada cambio, con bloqueo ante vulnerabilidades críticas, igual que en el resto de los repos.

## Accesibilidad

La accesibilidad es puerta de salida desde Q1, no una mejora de Q4.

- [ ] Contraste AA en todo texto y control sobre Void y sobre paneles de vidrio, verificado con los tokens V3.2 reales, no con aproximaciones.
- [ ] Foco visible en cada elemento interactivo, con borde `border-strong` o Signal Red, nunca eliminado por estilo.
- [ ] Navegación completa por teclado en tablas, listas de issues, cola de revisión y puerta de merge, en el mismo orden que el orden visual.
- [ ] Cada control con etiqueta asociada y cada icono con nombre accesible. Ningún botón es solo un glifo.
- [ ] Errores de formulario anunciados y enlazados a su campo, no solo marcados en rojo.
- [ ] Movimiento reducido respetado: sin animaciones de vidrio ni transiciones cuando el sistema pide `prefers-reduced-motion`.
- [ ] La app se usa completa a 200% de zoom sin scroll horizontal en las vistas principales.

## Rendimiento

- [ ] Carga perezosa por ruta y presupuesto de bundle por ruta fijado en el repo, aprovechando el peso mínimo de Preact: un cambio que lo supera bloquea el merge hasta justificarse.
- [ ] Listas virtualizadas a partir del umbral definido por dominio, y skeletons que reservan el tamaño final para que nada salte al cargar.
- [ ] El logo y los assets de marca en SVG. Ninguna imagen pesada en la primera pantalla.
- [ ] Métricas de uso en la interfaz solo para el admin del proyecto, agregadas y sin exponer datos de otros proyectos.

## Pruebas obligatorias

| Tipo | Qué cubre |
|---|---|
| Unitarias | Componentes base de Preact, hooks, guardas de ruta y capa de datos por dominio |
| De integración | Cada vista contra respuestas ficticias de la API, con sus seis estados |
| End to end (E2E) | Entrar con GitHub, crear proyecto, conectar repo, crear issue y completar revisión y merge |
| De permisos en la interfaz | Cada rol ve solo sus acciones, y un `403` de la API se muestra sin romper la vista |
| De aislamiento en la interfaz | Cambiar de organización no deja visible ningún dato de la anterior |
| De accesibilidad | Teclado, foco, contraste y nombres accesibles en cada vista principal |
| Visual | Cada componente base y cada vista contra el design system V3.2, en Graphite y en Paper |
| De filtración en el cliente | Buscar tokens, secretos y datos sensibles en bundle, logs y almacenamiento del navegador debe dar cero |

- [ ] Las pruebas de accesibilidad, permisos y filtración corren en cada cambio, no solo antes de un despliegue.
- [ ] Un fallo en accesibilidad, aislamiento en la interfaz o filtración bloquea el merge igual que un fallo funcional.

## Seguridad y puertas de revisión

- [ ] Solo Claude Code escribe código en este repo. El repo queda listo para él, con instrucciones de proyecto claras.
- [ ] Codex revisa todo cambio y bloquea el merge ante hallazgos críticos.
- [ ] Codex y Muse verifican que ningún cambio nuevo guarde un secreto en el cliente, muestre un dato que la API no autorizó o deje una vista sin sus estados.
- [ ] Integración continua con lint, typecheck, pruebas y build: ningún paso en rojo llega a la rama principal.
- [ ] Ningún componente nuevo se mergea sin su estado vacío, su estado de error y su estado de carga.

## Orden de implementación

La secuencia sigue los Q del roadmap de software, que terminan a mediados de año: la fecha límite es el **30 de junio de 2027**.

### Fase 1 — Cimientos y MVP, alineada a Q1

- [ ] Proyecto solo en Preact con TypeScript estricto y Vite, con rutas perezosas, capa de datos por dominio y manejo central de errores de API.
- [ ] Design system V3.2 aplicado: tokens, Inter y Mono, paneles de vidrio, botones en pastilla, chips y componentes base.
- [ ] Componente de logo con el SVG vectorizado, favicon y header, en los modos Graphite, Crimson y Paper.
- [ ] Entrada con GitHub, layout principal y guarda de sesión sin tokens en el navegador.
- [ ] Vista de proyecto con repos conectados y vista de issues con crear, listar y filtrar por repo, estado y responsable.
- [ ] Puerta de salida: crear un issue desde el frontend, verlo en la lista y abrirlo sin recargar.

### Fase 2 — App completa para uso diario, alineada a Q2

- [ ] Workflows y runs visibles por repo, con estado, duración y enlace al run en GitHub.
- [ ] Puerta de merge completa: diff resumido, checks, comentarios y decisión Aprobar o Rechazar.
- [ ] Roles reflejados en la interfaz, búsqueda, filtros guardados por proyecto y actividad reciente.
- [ ] Listas virtualizadas y paginación en todas las vistas de trabajo diario.
- [ ] Puerta de salida: un equipo completa un ciclo issue, workflow, revisión y merge solo desde la app.

### Fase 3 — Zed y MCP visibles, alineada a Q3

- [ ] Chip de origen en cada issue y cada revisión: web, Zed, MCP y agente.
- [ ] Audit trail visible por issue, con quién hizo qué, cuándo y desde dónde.
- [ ] Accesibilidad reforzada y estados de carga pulidos en revisiones largas.
- [ ] Puerta de salida: un issue creado por un agente vía MCP aparece en el frontend con su origen y su revisión, sin datos distintos.

### Fase 4 — Escala y confianza, alineada a Q4

- [ ] Endurecimiento: errores de API, reintentos, sesiones expiradas sin perder el trabajo y cambio de organización sin restos.
- [ ] Onboarding guiado para el primer proyecto y el primer repo.
- [ ] Métricas de uso solo para el admin del proyecto y decisión de VSCode con datos de Q3, sin mover la fuente de verdad fuera de la web.
- [ ] Puerta de salida: un equipo nuevo se registra, conecta su repo y llega a su primer merge revisado sin ayuda, antes del 30 de junio de 2027.

## Checklist final de preparación

- [ ] Frontend solo en Preact: ningún otro framework de frontend en dependencias, componentes ni build.
- [ ] Entorno local en un paso, con la API configurada por variable pública y modo de datos ficticios.
- [ ] Estructura por dominio, con capa de datos separada de las vistas y errores de API centralizados.
- [ ] Tokens V3.2 aplicados sin valores v3 mezclados: Signal Red `#E10600`, Void `#010101`, Inter y Mono.
- [ ] Logo SVG en header, favicon y estados vacíos, con tamaño mínimo y espacio libre respetados.
- [ ] Componentes base completos, con botones Primary, Secondary y Ghost, chips, tabla y modal.
- [ ] Rutas propias para proyecto, issues, workflows, revisiones, servicios, actividad y ajustes.
- [ ] Seis estados presentes en cada vista: carga, vacío, error, sin permisos, sesión expirada y éxito.
- [ ] Sesión en cookie `httpOnly`, sin tokens en almacenamiento del navegador y sin secretos en el bundle.
- [ ] Roles reflejados en la interfaz y respuestas `403` manejadas sin romper ninguna vista.
- [ ] Contraste AA, teclado completo y foco visible verificados en las vistas principales.
- [ ] Pruebas unitarias, de integración, E2E, de accesibilidad, visuales y de filtración en verde.
- [ ] Codex revisando y bloqueando, y Claude Code como único agente que escribe código.

## Lo que se logra con este frontend

Con esta preparación, el frontend de Intelligence queda listo para ser el producto: una app web solo en Preact, ligera y sin ningún otro framework de frontend, que se ve en V3.2, con Void, Signal Red y liquid glass, el logo inclinado en su sitio y una lectura clara de issues, workflows y revisiones en menos de 30 segundos. Multi-repo se trabaja como un solo proyecto, lo que entra por Zed o por MCP se ve igual que lo que entra por la web, y ningún merge se aprueba sin revisión. Sobre esta base, las demás superficies se suman como puertas de entrada, sin mover el centro fuera de la web.

