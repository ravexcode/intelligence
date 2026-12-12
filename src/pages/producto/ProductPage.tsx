import { Button } from "@/design-system";
import { CTA } from "@/layout/SiteLayout";
import "@/pages/pages.css";

const PARTS = [
  {
    name: "Website",
    text: "El lugar del equipo: proyectos, flujos armados a mano, revisiones y definiciones. También mostrará qué agentes están conectados y qué permisos tienen.",
    state: "Hoy solo existe este sitio público.",
  },
  {
    name: "App",
    text: "Un editor de código basado en Zed, conectado al mismo trabajo que ve el resto del equipo.",
    state: "Todavía no existe.",
  },
  {
    name: "Integraciones",
    text: "La conexión con herramientas que el equipo ya usa, como plugins para VSCode. La conexión con ChatGPT está por definir.",
    state: "Todavía no existen.",
  },
];

const RULES = [
  ["Una sola fuente de verdad", "Las tres partes hablarán con la misma API, con los mismos permisos."],
  ["Las credenciales se quedan en el servidor", "Quien use Intelligence recibirá resultados, no las llaves de los servicios conectados."],
  ["Una persona decide", "Los agentes podrán participar, pero un merge necesitará aprobación humana registrada."],
] as const;

export function ProductPage(_props: { path?: string }) {
  return (
    <div class="page">
      <div class="page__intro">
        <h1>Tres partes, un mismo trabajo.</h1>
        <p class="page__lead">
          Cuando un equipo desarrolla con IA, el código avanza en el editor, las tareas en otra herramienta y las decisiones en un chat.
          Intelligence parte de la idea contraria: que todo eso comparta una base.
        </p>
      </div>

      <section aria-labelledby="parts">
        <h2 id="parts">Las partes</h2>
        <div class="rows">
          {PARTS.map(({ name, text, state }) => (
            <div key={name}>
              <h3>{name}</h3>
              <div>
                <p>{text}</p>
                <p>
                  <strong>{state}</strong>
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="rules">
        <h2 id="rules">Las reglas del diseño</h2>
        <dl class="rows">
          {RULES.map(([name, text]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div class="page__actions">
        <Button href={CTA.href} variant="primary" size="lg">
          {CTA.label}
        </Button>
        <a href="/roadmap">Ver el orden de construcción</a>
      </div>
    </div>
  );
}
