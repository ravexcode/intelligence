import { Button } from "@/design-system";
import { CTA } from "@/layout/SiteLayout";
import "@/pages/pages.css";
import "@/pages/roadmap/roadmap.css";

type Stage = "En desarrollo" | "Por diseñar" | "Por definir";

/** Order and status only. A date appears here when it is confirmed, never before. */
const STEPS: { name: string; text: string; stage: Stage }[] = [
  { name: "Sitio público", text: "Presentar el proyecto y registrar el interés de quien quiera seguirlo.", stage: "En desarrollo" },
  { name: "API", text: "La base que compartirán todas las partes: proyectos, permisos, revisiones y auditoría.", stage: "En desarrollo" },
  { name: "Producto web", text: "Las pantallas para el trabajo del equipo, sus flujos y sus definiciones.", stage: "Por diseñar" },
  { name: "App", text: "El editor de código basado en Zed.", stage: "Por definir" },
  { name: "Integraciones", text: "Los plugins de VSCode y la conexión con otras herramientas.", stage: "Por definir" },
];

export function RoadmapPage(_props: { path?: string }) {
  return (
    <div class="page">
      <div class="page__intro">
        <h1>Qué construimos, y en qué orden.</h1>
        <p class="page__lead">
          Este es el estado real del proyecto. No publicamos fechas porque ninguna está confirmada, y el orden puede cambiar.
        </p>
      </div>
      <ol class="rows roadmap">
        {STEPS.map(({ name, text, stage }) => (
          <li key={name} class={stage === "En desarrollo" ? "roadmap__step--active" : undefined}>
            <h2>{name}</h2>
            <div>
              <p class="roadmap__stage">{stage}</p>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div class="page__actions">
        <Button href={CTA.href} variant="primary" size="lg">
          {CTA.label}
        </Button>
      </div>
    </div>
  );
}
